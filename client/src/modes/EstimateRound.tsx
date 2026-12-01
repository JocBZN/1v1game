import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { ModeProps } from './types';
import { useHint } from '../state/duel';
import { ItemHeader, WaitingNote, currentFeedback } from './ItemHeader';
import { SecondsLeft, TimerBar } from '../components/ui';
import { playSlide } from '../lib/sound';

type Input = { kind: 'log'; min: number; max: number; prefix?: string } | { kind: 'year'; min: number; max: number };
interface EstimateData {
  q: string;
  unit: string;
  input: Input;
  seconds: number;
  index: number;
  total: number;
  /** photo year game: the picture to date */
  img?: string;
  /** the next item's picture, loaded ahead */
  next?: string | null;
}

const GRACE_MS = 700;
const WORDS: [number, string][] = [[1e18, 'quintillion'], [1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];

/** 2_500_000 → "2.5 million", 1234 → "1,234", 0.4 → "0.40". */
export function formatBig(n: number): string {
  if (n >= 1e21) return n.toExponential(1).replace('e+', ' × 10^');
  for (const [v, w] of WORDS) if (n >= v * 10 || (v >= 1e6 && n >= v)) return `${+(n / v).toPrecision(3)} ${w}`;
  if (n >= 100) return Math.round(n).toLocaleString('en-US');
  return n >= 1 ? `${+n.toPrecision(3)}` : n.toFixed(2);
}

/** "2.5m", "3k", "1.2 billion", "1e6", "1,200" → number. */
function parseBig(s: string): number | null {
  const t = s.trim().toLowerCase().replace(/[,$\s]/g, '');
  const m = t.match(/^(\d*\.?\d+(?:e\d+)?)(k|thousand|m|mil|million|b|bn|billion|t|trillion|quadrillion|quintillion)?$/);
  if (!m) return null;
  const mult: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mil: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, t: 1e12, trillion: 1e12, quadrillion: 1e15, quintillion: 1e18 };
  const n = parseFloat(m[1]) * (m[2] ? mult[m[2]] : 1);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Year slider: 0..1000. For ranges reaching into antiquity it is cubic, so recent years get most of
 * the travel (BC years are negative); a modern-only range (e.g. photos, 1830 onwards) is linear.
 */
const YEAR_STEPS = 1000;
const noZero = (y: number) => (y === 0 ? 1 : y);
const linear = (min: number) => min >= 1000;
function yearAt(pos: number, min: number, max: number) {
  if (linear(min)) return Math.round(min + ((max - min) * pos) / YEAR_STEPS);
  return noZero(Math.round(max - (max - min) * (1 - pos / YEAR_STEPS) ** 3));
}
function posOf(year: number, min: number, max: number) {
  if (linear(min)) return Math.round(((Math.max(min, Math.min(max, year)) - min) / (max - min)) * YEAR_STEPS);
  const f = 1 - Math.cbrt(Math.max(0, Math.min(1, (max - year) / (max - min))));
  return Math.round(f * YEAR_STEPS);
}
export const formatYear = (y: number) => (y < 0 ? `${-y} BC` : String(y));
/** "44 BC", "44bc", "-44", "1066", "79 AD" → year (negative for BC), or null. */
function parseYear(raw: string): number | null {
  const m = raw.trim().toLowerCase().match(/^(-?)\s*(\d{1,4})\s*(bc|bce|î\.?hr\.?|ad|ce|d\.?hr\.?)?$/);
  if (!m) return null;
  const n = Number(m[2]);
  if (!n) return null;
  return m[1] === '-' || (m[3] && /^(bc|bce|î)/.test(m[3])) ? -n : n;
}

export function EstimateRound({ item, feedback, onAnswer, waiting }: ModeProps<EstimateData>) {
  const input = item?.data.input;
  const start = (inp?: Input) => (!inp ? 0 : inp.kind === 'year' ? yearAt(YEAR_STEPS / 2, inp.min, inp.max) : Math.sqrt(inp.min * inp.max));
  const [value, setValue] = useState(() => start(input));
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  /** No number is shown (or sent) until the player moves the slider or types. */
  const [touched, setTouched] = useState(false);
  /** BC pressed before any year was chosen: applies to the next typed year. */
  const [bcPending, setBcPending] = useState(false);
  const touchedRef = useRef(false);
  const touch = () => {
    touchedRef.current = true;
    setTouched(true);
  };
  const valueRef = useRef(value);
  valueRef.current = value;
  const sentRef = useRef(false);

  useEffect(() => {
    const v = start(item?.data.input);
    setValue(v);
    setText(item?.data.input.kind === 'log' ? '' : '');
    setSent(false);
    sentRef.current = false;
    setTouched(false);
    setBcPending(false);
    touchedRef.current = false;
    if (!item?.endsAt) return;
    const t = setTimeout(() => submit(), Math.max(0, item.endsAt - GRACE_MS - performance.now()));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.round, item?.item]);

  function submit() {
    if (sentRef.current) return;
    sentRef.current = true;
    setSent(true);
    // Nothing chosen when time ran out: send no number (0 points) rather than the slider's start.
    onAnswer(touchedRef.current ? valueRef.current : null);
  }

  const hint = useHint(item);
  usePreload(item?.data.next);
  if (waiting) return <WaitingNote />;
  if (!item || !input) return <div className="m-auto text-muted">…</div>;
  const fb = currentFeedback(item, feedback);
  const locked = sent || !!fb;
  const shownEnd = item.endsAt ? item.endsAt - GRACE_MS : null;
  const prefix = input.kind === 'log' ? input.prefix ?? '' : '';
  /** In the guess card: just the number (the question already says what it counts). */
  const showNum = (n: number) => (input.kind === 'year' ? formatYear(Math.round(n)) : `${prefix}${formatBig(n)}`);

  const answer = typeof fb?.answer === 'number' ? (fb.answer as number) : null;
  const guess = typeof fb?.guess === 'number' ? (fb.guess as number) : null;
  let off = '';
  if (answer !== null && guess !== null) {
    if (input.kind === 'year') off = guess === answer ? 'Exact year' : `${Math.abs(guess - answer)} year${Math.abs(guess - answer) === 1 ? '' : 's'} off`;
    else {
      const r = Math.max(guess / answer, answer / guess);
      off = r < 1.05 ? 'Spot on' : `${r < 10 ? r.toFixed(1) : Math.round(r)}× ${guess > answer ? 'too high' : 'too low'}`;
    }
  }

  const bcOn = touched ? value < 0 : bcPending;
  const logMin = input.kind === 'log' ? Math.log10(input.min) : 0;
  const logMax = input.kind === 'log' ? Math.log10(input.max) : 0;

  const shown = fb && guess !== null ? showNum(guess) : touched ? showNum(value) : null;
  const field = 'h-12 min-w-0 rounded-2xl border border-line bg-surface/90 px-4 text-center text-base font-medium outline-none transition placeholder:text-muted/60 focus:border-cyan focus:ring-4 focus:ring-cyan-soft disabled:opacity-60';
  const isYear = input.kind === 'year';
  const earlier = () => { touch(); setValue((v) => Math.max(input.min, noZero(v - 1 === 0 ? -1 : v - 1))); setText(''); };
  const later = () => { touch(); setValue((v) => Math.min(input.max, v + 1 === 0 ? 1 : v + 1)); setText(''); };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <ItemHeader item={item} fb={fb} hideTimer />
      {!fb && shownEnd && (
        <div className="-mt-2">
          <div className="mb-1 flex justify-end"><SecondsLeft endsAt={shownEnd} className="text-sm font-bold" tick /></div>
          <TimerBar endsAt={shownEnd} totalMs={item.data.seconds * 1000} />
        </div>
      )}

      {item.data.img && <Photo src={item.data.img} className="min-h-28 max-h-[42vh] flex-1" />}
      <h2 className={`text-center font-semibold tracking-tight ${item.data.img ? 'text-base' : 'mt-2 text-2xl leading-snug'}`}>{item.data.q}</h2>

      {/* the number: your guess while you choose, then your guess next to the answer */}
      <motion.div className="mx-auto w-full max-w-md rounded-3xl bg-surface/80 px-4 py-5 text-center shadow-[0_12px_30px_-22px_rgb(70_66_94/0.6)]">
        {answer === null ? (
          <>
            <div className="label">Your guess</div>
            {/* Updated in place while dragging (a new animated element per value lagged); only the
                first number pops in. */}
            <div className="flex min-h-16 items-center justify-center py-1">
              {shown === null ? (
                <span className="font-display text-4xl font-bold text-muted/40">?</span>
              ) : (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                  className="break-words font-display text-[2.6rem] font-bold leading-tight tabular-nums tracking-tight will-change-transform sm:text-5xl"
                >
                  {shown}
                </motion.span>
              )}
            </div>
            {!touched && !hint && <div className="text-xs text-muted">Slide or type your answer</div>}
            {hint && typeof hint.low === 'number' && (
              <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mx-auto mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
                Hint: between {showNum(hint.low)} and {showNum(hint.high)}
              </motion.div>
            )}
          </>
        ) : (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-2 items-center gap-x-3 gap-y-1.5">
            <div className="min-w-0">
              <div className="label">You</div>
              <div className="break-words font-display text-3xl font-bold leading-tight tabular-nums">{guess !== null ? showNum(guess) : '–'}</div>
            </div>
            <div className="min-w-0 border-l border-line pl-3">
              <div className="label">Answer</div>
              <div className="break-words font-display text-3xl font-bold leading-tight tabular-nums text-teal">{showNum(answer)}</div>
            </div>
            {off && <div className="col-span-2 text-sm font-semibold text-muted">{off}</div>}
            {typeof fb?.note === 'string' && <div className="col-span-2 text-xs text-muted">{fb.note as string}</div>}
            {isCredit(fb?.credit) && (
              <a href={fb.credit.url} target="_blank" rel="noopener" className="col-span-2 block truncate text-[11px] text-muted/80 underline-offset-2 hover:underline">
                Photo: {fb.credit.text} · Wikimedia Commons
              </a>
            )}
          </motion.div>
        )}
      </motion.div>

      {/* controls and the button stay together at the bottom, never on top of each other */}
      <div className="mt-auto flex flex-col gap-3 pt-1">
        <AnimatePresence initial={false}>
          {!fb && (
            <motion.div key="controls" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="flex flex-col gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  {isYear && <button className="btn btn-secondary h-11 w-11 shrink-0 rounded-full p-0" disabled={locked} onClick={earlier} aria-label="One year earlier"><Minus size={18} /></button>}
                  {input.kind === 'year' ? (
                    <input
                      type="range" min={0} max={YEAR_STEPS} step={1} value={posOf(value, input.min, input.max)} disabled={locked}
                      onChange={(e) => { touch(); playSlide(Number(e.target.value) / YEAR_STEPS); setValue(yearAt(Number(e.target.value), input.min, input.max)); setText(''); }}
                      className="color-slider h-3 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-sunken"
                    />
                  ) : (
                    <input
                      type="range" min={logMin} max={logMax} step={0.01} value={Math.log10(value)} disabled={locked}
                      onChange={(e) => { touch(); playSlide((Number(e.target.value) - logMin) / (logMax - logMin)); setValue(+(10 ** Number(e.target.value)).toPrecision(2)); setText(''); }}
                      className="color-slider h-3 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-sunken"
                    />
                  )}
                  {isYear && <button className="btn btn-secondary h-11 w-11 shrink-0 rounded-full p-0" disabled={locked} onClick={later} aria-label="One year later"><Plus size={18} /></button>}
                </div>
                <div className={`mt-1.5 flex justify-between text-[11px] text-muted ${isYear ? 'px-14' : ''}`}>
                  <span>{isYear ? formatYear(input.min) : prefix + formatBig(input.min)}</span>
                  <span>{isYear ? formatYear(input.max) : prefix + formatBig(input.max)}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  inputMode={isYear ? 'numeric' : 'decimal'}
                  placeholder={isYear ? (input.min > 0 ? 'or type it: 1975' : 'or type it: 1066, 44 BC') : 'or type it: 2.5m, 40k, 3 billion'}
                  value={text}
                  disabled={locked}
                  onChange={(e) => {
                    setText(e.target.value);
                    if (input.kind === 'year') {
                      const y = parseYear(e.target.value);
                      if (y !== null) {
                        touch();
                        setValue(Math.max(input.min, Math.min(input.max, bcOn && !/[a-z-]/i.test(e.target.value) ? -y : y)));
                      }
                    } else {
                      const n = parseBig(e.target.value);
                      if (n !== null) { touch(); setValue(n); }
                    }
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && submit()}
                  className={`${field} flex-1`}
                />
                {isYear && input.min < 0 && (
                  <button
                    type="button"
                    disabled={locked}
                    aria-pressed={bcOn}
                    onClick={() => {
                      if (!touched) return setBcPending((x) => !x);
                      setValue((v) => Math.max(input.min, Math.min(input.max, -v)));
                    }}
                    className={`h-12 shrink-0 rounded-2xl border px-4 text-sm font-bold transition ${bcOn ? 'border-teal bg-teal text-cream' : 'border-line bg-surface text-muted'}`}
                    title="Before Christ"
                  >
                    BC
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <button onClick={submit} disabled={locked || !touched} className="btn btn-primary w-full py-3.5">
          {fb ? `+${fb.points}` : sent ? 'Checking…' : 'Lock in'}
        </button>
      </div>
    </div>
  );
}

export const isCredit = (x: unknown): x is { text: string; url: string } =>
  !!x && typeof x === 'object' && typeof (x as { text?: unknown }).text === 'string' && typeof (x as { url?: unknown }).url === 'string';

/** The photo to date: fits the screen whatever its shape; a soft placeholder while it loads. */
export function Photo({ src, className = 'h-[27vh] min-h-40 sm:h-[38vh]' }: { src: string; className?: string }) {
  const [full, setFull] = useState(false);
  // Tries in turn: the thumbnail, then the original file (?alt=1), then the thumbnail once more after
  // a pause (Wikimedia sometimes refuses a request it serves fine a second later).
  const tries = [src, `${src}?alt=1`, `${src}?retry=1`];
  // State belongs to one photo: a cached picture can load before an effect would reset it, so
  // keep which src it is for instead of resetting.
  const [st, setSt] = useState({ src, attempt: 0, loadedUrl: '', failed: false });
  const cur = st.src === src ? st : { src, attempt: 0, loadedUrl: '', failed: false };
  const url = tries[cur.attempt];
  const loaded = cur.loadedUrl === url;
  const failed = cur.failed;
  useEffect(() => setFull(false), [src]);
  const onLoad = () => setSt({ ...cur, loadedUrl: url });
  const onError = () => {
    if (cur.attempt + 1 >= tries.length) return setSt({ ...cur, failed: true });
    const next = { ...cur, attempt: cur.attempt + 1 };
    setTimeout(() => setSt((s) => (s.src === src && s.attempt === cur.attempt ? next : s)), cur.attempt === 0 ? 0 : 1_500);
    if (st.src !== src) setSt(cur);
  };
  // Already in the browser cache: complete before React saw a load event.
  const imgRef = (el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth > 0 && !loaded) queueMicrotask(onLoad);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => !failed && setFull(true)}
        aria-label="Show the photo full screen"
        className={`group relative mt-3 flex w-full items-center justify-center overflow-hidden rounded-2xl bg-sunken ${failed ? 'cursor-default' : 'cursor-zoom-in'} ${className}`}
      >
        {!loaded && !failed && <div className="absolute inset-0 animate-pulse bg-sunken" />}
        {failed ? (
          <span className="text-sm text-muted">The photo didn’t load. Take your best guess.</span>
        ) : (
          <img
            key={url}
            ref={imgRef}
            src={url}
            alt="A photo to date"
            referrerPolicy="no-referrer"
            fetchPriority="high"
            decoding="async"
            draggable={false}
            onLoad={onLoad}
            onError={onError}
            className={`max-h-full max-w-full select-none object-contain transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          />
        )}
        {loaded && (
          <span className="pointer-events-none absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-slate/60 text-cream opacity-80 transition group-hover:opacity-100">
            <Maximize2 size={15} strokeWidth={2.4} />
          </span>
        )}
      </button>
      {full && <FullScreenPhoto src={src} shown={url} onClose={() => setFull(false)} />}
    </>
  );
}

/** The photo over the whole screen (sharper 960 px version once it arrives); the X button or Esc closes it. */
function FullScreenPhoto({ src, shown, onClose }: { src: string; shown: string; onClose: () => void }) {
  const [big, setBig] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 animate-[fade-in_150ms_ease-out]" style={{ background: 'rgb(12 11 18)' }} role="dialog" aria-label="Photo, full screen" onClick={onClose}>
      {/* the small picture is already loaded: show it at once, swap in the large one when it's ready */}
      <img src={shown} alt="" onClick={(e) => e.stopPropagation()} className={`absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] select-none object-contain ${big ? 'opacity-0' : ''}`} draggable={false} />
      <img
        src={`${src}?size=large`}
        alt="A photo to date, full screen"
        referrerPolicy="no-referrer"
        draggable={false}
        onLoad={() => setBig(true)}
        onClick={(e) => e.stopPropagation()}
        className={`relative h-full w-full select-none object-contain transition-opacity duration-200 ${big ? 'opacity-100' : 'opacity-0'}`}
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Close full screen"
        className="absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25"
        style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <X size={24} strokeWidth={2.5} />
      </button>
    </div>,
    document.body,
  );
}

/** Start downloading a picture before it is shown (the next item's photo). */
export function usePreload(src: string | null | undefined) {
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
  }, [src]);
}
