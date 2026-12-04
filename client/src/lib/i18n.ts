/**
 * Page translation: the game is written in English; a player can switch the whole page (menus,
 * buttons, questions, answers, notes) to another language.
 *
 * How: /i18n/<lang>.json holds English → translated text for every UI string and every piece of game
 * content (generated: UI by hand, content by machine translation, country names from CLDR). A
 * MutationObserver rewrites text nodes and a few attributes as React renders them, keeping the
 * English original so it can switch back or re-render. Two players in one duel each see their own
 * language: the server only ever sends English.
 *
 * Lookup order for a text: exact match → same text with its numbers replaced by # (UI strings like
 * "Round 2 of 3") → patterns with {x} for names and other inserted words ("Waiting for {x}…").
 */

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'pt', name: 'Português' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'it', name: 'Italiano' },
  { code: 'ro', name: 'Română' },
  { code: 'pl', name: 'Polski' },
  { code: 'tr', name: 'Türkçe' },
] as const;
export type Lang = (typeof LANGUAGES)[number]['code'];

/** Set by vite.config.ts: a hash of the dictionaries. */
declare const __I18N_VERSION__: string;

const KEY = 'duel.lang';
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'] as const;
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);

interface Dict {
  exact: Record<string, string>;
  /** [English with {x} and/or #, translation with the same markers in any order of {x}] */
  patterns: [string, string][];
}

let lang: Lang = readLang();
let dict: Dict | null = null;
let compiled: { re: RegExp; to: string; marks: string[] }[] = [];
const listeners = new Set<(l: Lang) => void>();

/** English originals of the text nodes and attributes we changed. */
const orig = new WeakMap<Node, string>();
const lastSet = new WeakMap<Node, string>();
const origAttr = new WeakMap<Element, Record<string, string>>();

function readLang(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v && LANGUAGES.some((l) => l.code === v)) return v as Lang;
  } catch {
    /* private mode */
  }
  return phoneLang();
}

/** First visit: the phone's (browser's) language if the game has it, English otherwise. */
export function phoneLang(prefs: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language]): Lang {
  for (const p of prefs) {
    const code = p?.toLowerCase().split(/[-_]/)[0];
    const hit = LANGUAGES.find((l) => l.code === code);
    if (hit) return hit.code;
  }
  return 'en';
}

export const currentLang = () => lang;
export function onLangChange(fn: (l: Lang) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const NUM = /\d+(?:[.,]\d+)*/g;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compile(d: Dict) {
  compiled = d.patterns.map(([from, to]) => {
    const marks: string[] = [];
    const src = escapeRe(from).replace(/\\\{x\\\}|#/g, (m) => {
      marks.push(m === '#' ? '#' : 'x');
      return m === '#' ? '(\\d+(?:[.,]\\d+)*)' : '(.+?)';
    });
    return { re: new RegExp(`^${src}$`), to, marks };
  });
}

/** Translate one English string (null if there is no translation). */
export function translate(text: string): string | null {
  if (!dict || lang === 'en') return null;
  const s = norm(text);
  if (!s || !/[A-Za-z]/.test(s)) return null;
  const hit = dict.exact[s];
  if (hit) return hit;
  // Numbers as placeholders: "Round 2 of 3" → "Round # of #".
  const nums = s.match(NUM);
  if (nums) {
    const t = dict.exact[s.replace(NUM, '#')];
    if (t) {
      let i = 0;
      return t.replace(/#/g, () => nums[i++] ?? '#');
    }
  }
  // "flags." (lower case, full stop, as in the rolling home title) → look up "Flags".
  const bare = s.replace(/[.!…:]+$/, '');
  if (bare !== s) {
    const t = translate(bare);
    if (t) return t + s.slice(bare.length);
  }
  if (/^[a-z]/.test(s)) {
    const t = dict.exact[s[0].toUpperCase() + s.slice(1)];
    if (t) return t[0].toLocaleLowerCase(lang) + t.slice(1);
  }
  for (const p of compiled) {
    const m = s.match(p.re);
    if (!m) continue;
    const parts = m.slice(1);
    const xs = parts.filter((_, i) => p.marks[i] === 'x').map((x) => translate(x) ?? x);
    const ns = parts.filter((_, i) => p.marks[i] === '#');
    let xi = 0;
    let ni = 0;
    return p.to.replace(/\{x\}|#/g, (mk) => (mk === '#' ? ns[ni++] ?? '' : xs[xi++] ?? ''));
  }
  missing?.add(s);
  return null;
}

/** Texts with no translation, collected only when localStorage['duel.i18n.debug'] is set (window.__i18nMissing). */
const missing: Set<string> | null = (() => {
  try {
    if (typeof window === 'undefined' || !localStorage.getItem('duel.i18n.debug')) return null;
    const m = new Set<string>();
    (window as unknown as { __i18nMissing: Set<string> }).__i18nMissing = m;
    return m;
  } catch {
    return null;
  }
})();

// ------------------------------------------------------------------ DOM rewriting

function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.hasAttribute('data-no-translate') || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

function originalOf(node: Text): string {
  const cur = node.nodeValue ?? '';
  // React (or anything else) wrote a new value since our last change: that is the new original.
  if (lastSet.get(node) !== cur) {
    orig.set(node, cur);
    lastSet.delete(node);
  }
  return orig.get(node) ?? cur;
}

function setText(node: Text, value: string) {
  if (node.nodeValue !== value) node.nodeValue = value;
  lastSet.set(node, value);
}

/** Keep the spaces around a text node's content when swapping it. */
function withSpaces(original: string, translated: string) {
  const lead = original.match(/^\s*/)![0];
  const trail = original.match(/\s*$/)![0];
  return lead + translated + trail;
}

function processTextNode(node: Text) {
  const parent = node.parentElement;
  if (!parent || skipped(parent)) return;
  // Several text nodes side by side (JSX "Round {n} of 3"): translate them as one sentence.
  const kids = [...parent.childNodes];
  const allText = kids.length > 1 && kids.every((k) => k.nodeType === Node.TEXT_NODE);
  if (allText) {
    const texts = kids as Text[];
    const originals = texts.map(originalOf);
    const whole = originals.join('');
    const t = lang === 'en' ? null : translate(whole);
    texts.forEach((k, i) => setText(k, t === null ? originals[i] : i === 0 ? withSpaces(whole, t) : ''));
    return;
  }
  const o = originalOf(node);
  const t = lang === 'en' ? null : translate(o);
  setText(node, t === null ? o : withSpaces(o, t));
}

function processAttrs(el: Element) {
  // Inputs keep their typed text, but their placeholder / title are translated.
  if (el.closest('[data-no-translate]')) return;
  let saved = origAttr.get(el);
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (cur === null) continue;
    if (!saved) origAttr.set(el, (saved = {}));
    // A value we did not write is a new English original.
    if (saved[`t:${a}`] !== cur) saved[a] = cur;
    const o = saved[a];
    const t = lang === 'en' ? null : translate(o);
    const v = t ?? o;
    saved[`t:${a}`] = v;
    if (cur !== v) el.setAttribute(a, v);
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return processTextNode(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (skipped(el)) return;
  processAttrs(el);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) processTextNode(n as Text);
    else processAttrs(n as Element);
  }
}

let observer: MutationObserver | null = null;
let busy = false;
function observe() {
  if (observer) return;
  observer = new MutationObserver((muts) => {
    if (busy) return;
    busy = true;
    try {
      for (const m of muts) {
        if (m.type === 'characterData') processTextNode(m.target as Text);
        else if (m.type === 'attributes') processAttrs(m.target as Element);
        else m.addedNodes.forEach(walk);
      }
    } finally {
      busy = false;
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}

function retitle() {
  const el = document.querySelector('title');
  if (el?.firstChild) processTextNode(el.firstChild as Text);
}

async function loadDict(l: Lang): Promise<Dict | null> {
  if (l === 'en') return null;
  const r = await fetch(`/i18n/${l}.json?v=${__I18N_VERSION__}`, { cache: 'force-cache' });
  if (!r.ok) throw new Error(`i18n ${l}: ${r.status}`);
  return (await r.json()) as Dict;
}

/** Switch the page language (a choice made in the picker is remembered on this device). */
export async function setLang(l: Lang, remember = true) {
  const d = await loadDict(l);
  lang = l;
  dict = d;
  if (d) compile(d);
  if (remember) {
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* private mode */
    }
  }
  document.documentElement.lang = l;
  busy = true;
  try {
    walk(document.body);
    retitle();
  } finally {
    busy = false;
  }
  listeners.forEach((f) => f(l));
}

/** Start translating (call once at start-up). */
export function initI18n() {
  observe();
  // The phone's language is not stored, so it follows the phone until the player picks one.
  if (lang !== 'en') void setLang(lang, false).catch(() => setLang('en', false));
}
