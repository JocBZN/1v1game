"""Merge hand UI translations, machine-translated content/UI and CLDR country names into client/public/i18n/<lang>.json."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from ui_hand import H, LANGS

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'client', 'public', 'i18n')
os.makedirs(OUT, exist_ok=True)
norm = lambda s: re.sub(r'\s+', ' ', s).strip()
countries = json.load(open('countries.json'))
for li, code in enumerate(LANGS):
    exact, patterns = {}, []
    for f in ('final/%s.json' % code, 'final_ui/%s.json' % code):
        if os.path.exists(f):
            for k, v in json.load(open(f)).items():
                exact[norm(k)] = v
    exact.update({norm(k): v for k, v in countries[code].items()})
    for en, trs in H.items():
        if '{x}' in en:
            patterns.append([en, trs[li]])
        else:
            exact[norm(en)] = trs[li]  # hand translations win
    # drop no-op entries
    exact = {k: v for k, v in exact.items() if v and v != k}
    json.dump({'exact': exact, 'patterns': patterns}, open(f'{OUT}/{code}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(code, len(exact), len(patterns), os.path.getsize(f'{OUT}/{code}.json') // 1024, 'KB')
