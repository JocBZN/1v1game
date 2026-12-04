/**
 * Web push: the one notification the game sends is "a friend played your duel" (see game.ts).
 * Players opt in from the result screen when they send a duel link. The VAPID keys come from
 * VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY, or are made once and kept in the database.
 */
import { generateVAPIDKeys, sendNotification, type PushSubscription } from 'web-push';
import { db } from './db';

db.exec(`
CREATE TABLE IF NOT EXISTS app_keys (
  name  TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint   TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  lang       TEXT NOT NULL DEFAULT 'en',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs(user_id);
`);

const SUBJECT = 'https://1v1game.net';

let keys: { publicKey: string; privateKey: string } | null = null;
function vapid() {
  if (keys) return keys;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    keys = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    return keys;
  }
  const get = db.prepare('SELECT value FROM app_keys WHERE name = ?');
  const pub = get.get('vapid_public') as { value: string } | undefined;
  const priv = get.get('vapid_private') as { value: string } | undefined;
  if (pub && priv) keys = { publicKey: pub.value, privateKey: priv.value };
  else {
    const k = generateVAPIDKeys();
    const put = db.prepare('INSERT OR REPLACE INTO app_keys (name, value) VALUES (?, ?)');
    db.transaction(() => {
      put.run('vapid_public', k.publicKey);
      put.run('vapid_private', k.privateKey);
    })();
    keys = k;
  }
  return keys;
}

/** The key browsers need to subscribe. */
export const pushPublicKey = () => vapid().publicKey;

/** Only the browsers' own push services: a subscription can't make the server call anything else. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /^web\.push\.apple\.com$/, /(^|\.)push\.apple\.com$/];
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

export const LANGS = ['en', 'es', 'pt', 'fr', 'de', 'it', 'ro', 'pl', 'tr'] as const;
type Lang = (typeof LANGS)[number];

/** A browser's subscription, checked: null when it isn't one. */
export function cleanSubscription(body: unknown): { endpoint: string; p256dh: string; auth: string } | null {
  const b = body as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (!b || typeof b.endpoint !== 'string' || b.endpoint.length > 1000) return null;
  let url: URL;
  try {
    url = new URL(b.endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.some((h) => h.test(url.hostname))) return null;
  const p256dh = b.keys?.p256dh, auth = b.keys?.auth;
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100 || !B64URL.test(p256dh) || !B64URL.test(auth)) return null;
  return { endpoint: b.endpoint, p256dh, auth };
}

const MAX_PER_USER = 10;
export function saveSubscription(userId: number, sub: { endpoint: string; p256dh: string; auth: string }, lang: unknown, now = Date.now()) {
  const l: Lang = (LANGS as readonly string[]).includes(lang as string) ? (lang as Lang) : 'en';
  db.transaction(() => {
    db.prepare(`INSERT INTO push_subs (endpoint, user_id, p256dh, auth, lang, created_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang`).run(sub.endpoint, userId, sub.p256dh, sub.auth, l, now);
    // a few devices each; the oldest go first
    db.prepare(`DELETE FROM push_subs WHERE user_id = ? AND endpoint NOT IN (SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?)`).run(userId, userId, MAX_PER_USER);
  })();
}

export const deleteSubscription = (userId: number, endpoint: string) => void db.prepare('DELETE FROM push_subs WHERE user_id = ? AND endpoint = ?').run(userId, endpoint);
export const hasSubscription = (userId: number) => !!db.prepare('SELECT 1 FROM push_subs WHERE user_id = ? LIMIT 1').get(userId);

/** "Ana played your duel" in the player's language; a/b are rounds (sender, friend). */
const TEXT: Record<Lang, { title: string; win: string; loss: string; draw: string; tap: string }> = {
  en: { title: '{name} played your duel', win: 'You won {a}–{b}.', loss: '{name} beat you {b}–{a}.', draw: 'It’s a draw, {a}–{b}.', tap: 'Tap for a rematch.' },
  es: { title: '{name} jugó tu duelo', win: 'Ganaste {a}–{b}.', loss: '{name} te ganó {b}–{a}.', draw: 'Empate, {a}–{b}.', tap: 'Toca para la revancha.' },
  pt: { title: '{name} jogou o teu duelo', win: 'Ganhaste {a}–{b}.', loss: '{name} ganhou-te {b}–{a}.', draw: 'Empate, {a}–{b}.', tap: 'Toca para a desforra.' },
  fr: { title: '{name} a joué ton duel', win: 'Tu as gagné {a}–{b}.', loss: '{name} t’a battu {b}–{a}.', draw: 'Égalité, {a}–{b}.', tap: 'Touche pour la revanche.' },
  de: { title: '{name} hat dein Duell gespielt', win: 'Du hast {a}–{b} gewonnen.', loss: '{name} hat dich {b}–{a} geschlagen.', draw: 'Unentschieden, {a}–{b}.', tap: 'Tippe für die Revanche.' },
  it: { title: '{name} ha giocato il tuo duello', win: 'Hai vinto {a}–{b}.', loss: '{name} ti ha battuto {b}–{a}.', draw: 'Pareggio, {a}–{b}.', tap: 'Tocca per la rivincita.' },
  ro: { title: '{name} ți-a jucat duelul', win: 'Ai câștigat cu {a}–{b}.', loss: '{name} te-a învins cu {b}–{a}.', draw: 'Egal, {a}–{b}.', tap: 'Apasă pentru revanșă.' },
  pl: { title: '{name} zagrał(a) twój pojedynek', win: 'Wygrałeś(-aś) {a}–{b}.', loss: '{name} pokonał(a) cię {b}–{a}.', draw: 'Remis, {a}–{b}.', tap: 'Dotknij, by się odegrać.' },
  tr: { title: '{name} düellonu oynadı', win: '{a}–{b} kazandın.', loss: '{name} seni {b}–{a} yendi.', draw: 'Berabere, {a}–{b}.', tap: 'Rövanş için dokun.' },
};

export function duelPlayedMessage(lang: string, name: string, result: 'win' | 'loss' | 'draw', a: number, b: number) {
  const t = TEXT[(LANGS as readonly string[]).includes(lang) ? (lang as Lang) : 'en'];
  const fill = (s: string) => s.split('{name}').join(name).split('{a}').join(String(a)).split('{b}').join(String(b));
  return { title: fill(t.title), body: `${fill(t[result])} ${t.tap}` };
}

/** Sender used by notifyDuelPlayed; tests swap it out. */
export let deliver = (sub: PushSubscription, payload: string) => sendNotification(sub, payload, {
  vapidDetails: { subject: SUBJECT, ...vapid() },
  TTL: 24 * 3600,
  urgency: 'normal',
});
export const setDeliver = (fn: typeof deliver) => void (deliver = fn);

/** Someone finished your duel link: tell each of your devices (in the background, errors only logged). */
export function notifyDuelPlayed(ownerId: number, playerName: string, result: 'win' | 'loss' | 'draw', ownerRounds: number, playerRounds: number) {
  const subs = db.prepare('SELECT endpoint, p256dh, auth, lang FROM push_subs WHERE user_id = ?').all(ownerId) as { endpoint: string; p256dh: string; auth: string; lang: string }[];
  for (const s of subs) {
    const msg = duelPlayedMessage(s.lang, playerName, result, ownerRounds, playerRounds);
    const payload = JSON.stringify({ ...msg, url: '/', tag: 'duel-played' });
    Promise.resolve()
      .then(() => deliver({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload))
      .catch((e: { statusCode?: number }) => {
        // gone for good: the browser dropped the subscription
        if (e?.statusCode === 404 || e?.statusCode === 410) db.prepare('DELETE FROM push_subs WHERE endpoint = ?').run(s.endpoint);
        else console.warn('[push]', e?.statusCode ?? e);
      });
  }
}
