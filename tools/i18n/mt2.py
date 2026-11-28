"""English → 8 languages, with sentence splitting, proper-noun passthrough and quality checks.
Step 1 (slow, cached): translate unique sentence segments → seg/<lang>.json
Step 2: assemble each string, validate, fall back to English when a translation looks wrong → final/<lang>.json"""
import ctranslate2, sentencepiece as spm, glob, json, os, re, sys, time

PKG = os.path.expanduser('~/.local/share/argos-translate/packages')
LANGS = ['ro', 'es', 'pt', 'fr', 'de', 'it', 'pl', 'tr']
SPLIT = re.compile(r'(?<=[.!?])\s+(?=[A-Z“"(])')
SMALL = {'a', 'an', 'the', 'of', 'and', 'in', 'on', 'at', 'to', 'for', 'de', 'la', 'le', 'du', 'van', 'von', 'da', 'di', 'del', 'y', '&'}


def pkg_dir(code):
    for d in glob.glob(f'{PKG}/*'):
        if d.endswith(f'en_{code}') or f'en_{code}-' in d:
            return d
    raise SystemExit(f'no model for {code}')


def clean(t):
    t = t.replace('▁', ' ')
    return re.sub(r'\s+', ' ', t).strip()


def proper_noun(s):
    """Short names (people, places, titles) stay as they are: 'Mount Everest', 'Cusco', 'The Incas'."""
    words = re.findall(r"[A-Za-zÀ-ÿ’'.-]+", s)
    if not words or len(words) > 5 or s.endswith('?'):
        return False
    return all(w[0].isupper() or w.lower() in SMALL or not w[0].isalpha() for w in words)


def segments(s):
    return [p for p in SPLIT.split(s) if p]


def nums(s):
    return sorted(re.findall(r'\d+', s))


def ok(src, tr):
    if not tr:
        return False
    r = len(tr) / max(1, len(src))
    if len(src) > 12 and not (0.55 <= r <= 2.3):
        return False
    if nums(src) != nums(tr):
        return False
    if src.rstrip().endswith('?') != tr.rstrip().endswith('?'):
        return False
    if re.search(r'(\b\w+\b)(?:\s+\1\b){2,}', tr):  # "Lock in Lock in Lock"
        return False
    return True


def ro_fix(t):
    return t.replace('ş', 'ș').replace('ţ', 'ț').replace('Ş', 'Ș').replace('Ţ', 'Ț')


def step1(src, code):
    os.makedirs('seg', exist_ok=True)
    f = f'seg/{code}.json'
    done = json.load(open(f)) if os.path.exists(f) else {}
    segs = sorted({g for s in src if not proper_noun(s) for g in segments(s)} - set(done))
    if not segs:
        return done
    d = pkg_dir(code)
    tr = ctranslate2.Translator(f'{d}/model', device='cpu', inter_threads=1, intra_threads=4)
    if os.path.exists(f'{d}/sentencepiece.model'):
        sp0 = spm.SentencePieceProcessor(model_file=f'{d}/sentencepiece.model')
        enc = lambda xs: sp0.encode(xs, out_type=str)
        dec = lambda toks: sp0.decode(toks)
    else:  # BPE packages (Polish)
        from argostranslate.tokenizer import BPETokenizer
        bt = BPETokenizer(f'{d}/bpe.model', 'en', code)
        enc = lambda xs: [bt.encode(x) for x in xs]
        dec = lambda toks: bt.decode(toks)
    t0 = time.time()
    for i in range(0, len(segs), 960):
        part = segs[i:i + 960]
        for j in range(0, len(part), 48):
            chunk = part[j:j + 48]
            res = tr.translate_batch(enc(chunk), beam_size=4, max_decoding_length=256, repetition_penalty=1.2)
            for s, r in zip(chunk, res):
                done[s] = clean(dec(r.hypotheses[0]))
        json.dump(done, open(f, 'w'), ensure_ascii=False)
        print(code, i + len(part), '/', len(segs), f'{time.time() - t0:.0f}s', flush=True)
    return done


# Titles of films, games, songs, albums and series stay as they are; only the label in brackets is translated.
KINDS = {  # ro, es, pt, fr, de, it, pl, tr
    'film': ['film', 'película', 'filme', 'film', 'Film', 'film', 'film', 'film'],
    'video game': ['joc video', 'videojuego', 'videojogo', 'jeu vidéo', 'Videospiel', 'videogioco', 'gra wideo', 'video oyunu'],
    'song': ['cântec', 'canción', 'canção', 'chanson', 'Lied', 'canzone', 'piosenka', 'şarkı'],
    'album': ['album', 'álbum', 'álbum', 'album', 'Album', 'album', 'album', 'albüm'],
    'TV series: first episode': ['serial TV: primul episod', 'serie de TV: primer episodio', 'série de TV: primeiro episódio', 'série TV : premier épisode', 'TV-Serie: erste Folge', 'serie TV: primo episodio', 'serial TV: pierwszy odcinek', 'TV dizisi: ilk bölüm'],
    'film, original': ['film, originalul', 'película, la original', 'filme, o original', 'film, l’original', 'Film, das Original', 'film, l’originale', 'film, oryginał', 'film, orijinali'],
    'film, Disney': ['film, Disney', 'película, Disney', 'filme, Disney', 'film, Disney', 'Film, Disney', 'film, Disney', 'film, Disney', 'film, Disney'],
    'film, animated': ['film de animație', 'película de animación', 'filme de animação', 'film d’animation', 'Animationsfilm', 'film d’animazione', 'film animowany', 'animasyon filmi'],
    'film, Pixar': ['film, Pixar', 'película, Pixar', 'filme, Pixar', 'film, Pixar', 'Film, Pixar', 'film, Pixar', 'film, Pixar', 'film, Pixar'],
}
ORDER = ['ro', 'es', 'pt', 'fr', 'de', 'it', 'pl', 'tr']
TITLE = re.compile(r'^(.*) \((' + '|'.join(re.escape(k) for k in KINDS) + r')\)$')


def step2(src, code, seg):
    os.makedirs('final', exist_ok=True)
    out, bad = {}, 0
    for s in src:
        m = TITLE.match(s)
        if m:
            title = m.group(1)
            if m.group(2) in ('song', 'album'):
                title = title.replace(' by ', ' – ')  # "“Africa” by Toto" → "“Africa” – Toto"
            out[s] = f'{title} ({KINDS[m.group(2)][ORDER.index(code)]})'
            continue
        if proper_noun(s):
            continue  # stays English
        parts = [seg.get(g) for g in segments(s)]
        if any(p is None for p in parts):
            continue
        t = ' '.join(parts)
        if code == 'ro':
            t = ro_fix(t)
        if ok(s, t) and all(ok(g, p) for g, p in zip(segments(s), parts)):
            out[s] = t
        else:
            bad += 1
    json.dump(out, open(f'final/{code}.json', 'w'), ensure_ascii=False)
    print(code, 'translated', len(out), 'rejected', bad, 'kept English (names)', sum(1 for s in src if proper_noun(s)), flush=True)


if __name__ == '__main__':
    src = json.load(open(sys.argv[1]))
    for code in (sys.argv[2].split(',') if len(sys.argv) > 2 else LANGS):
        step2(src, code, step1(src, code))
