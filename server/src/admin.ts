/**
 * Private stats dashboard at /admin (login form, password = ADMIN_TOKEN; Basic auth also works).
 * People are counted by IP (salted hash, see visitors.ts): "people" = distinct IPs,
 * "visits" = every connection, reconnects included. A three.js globe shows every person ever
 * (a spot inside their country). The page is static; /admin/app.js (same origin, strict CSP)
 * polls /admin/stats.json every 5 s and animates the changes. Days are Romania days.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import express from 'express';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import { messagesHtml } from './contact';
import { db } from './db';
import { liveGameState, liveVisitors, onlineHistory, onlineUserIds } from './socket';
import { FREE_DAILY_DUELS, utcDay } from './premium';
import { fillSpots, roDay } from './visitors';

const require = createRequire(import.meta.url);
const isoCountries = require('i18n-iso-countries') as {
  registerLocale(l: unknown): void;
  numericToAlpha2(n: string): string | undefined;
  getName(code: string, lang: string): string | undefined;
};
isoCountries.registerLocale(require('i18n-iso-countries/langs/ro.json'));
const countryName = (c: string) => (c === '??' ? 'Necunoscut' : isoCountries.getName(c, 'ro') ?? c);

const DAY = 86_400_000;
const q = <T>(sql: string, ...p: unknown[]) => db.prepare(sql).all(...p) as T[];
const n = (sql: string, ...p: unknown[]) => ((db.prepare(sql).get(...p) as { n: number | null }).n ?? 0);
const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Local midnight in Romania as a timestamp. */
function roMidnight(now: number): number {
  const day = roDay(now);
  for (let h = -3; h <= 3; h++) {
    const t = Date.parse(`${day}T00:00:00Z`) - h * 3_600_000;
    if (roDay(t) === day && roDay(t - 1) !== day) return t;
  }
  return Date.parse(`${day}T00:00:00Z`) - 2 * 3_600_000;
}
const roHour = (t: number) => Number(new Date(t).toLocaleString('en-GB', { timeZone: 'Europe/Bucharest', hour: '2-digit', hour12: false })) % 24;

const HUMAN_SINCE = `SELECT COUNT(DISTINCT p.user_id) AS n FROM duel_players p JOIN duels d ON d.id = p.duel_id WHERE p.kind = 'human' AND d.created_at >= ?`;

export function computeStats(now = Date.now()) {
  const today = roDay(now);
  const midnight = roMidnight(now);
  const since30 = roMidnight(now - 29 * DAY);
  const live = liveGameState();
  const vNow = liveVisitors();

  // ---------------- live
  const ids = onlineUserIds().slice(0, 300);
  const order = { duel: 0, searching: 1, room: 2, home: 3 } as const;
  const online = ids.length
    ? q<{ id: number; nickname: string; is_guest: number; premium: number }>(
        `SELECT id, nickname, is_guest, premium FROM users WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids,
      )
        .map((u) => ({ name: u.nickname, guest: !!u.is_guest, premium: !!u.premium, status: live?.status(u.id) ?? 'home' }))
        .sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name))
    : [];
  const hist = onlineHistory().slice(-24 * 60);

  // ---------------- people (IP)
  const everPeople = n('SELECT COUNT(*) AS n FROM visitors');
  const everVisits = n('SELECT SUM(visits) AS n FROM visitors');
  const todayPeople = n('SELECT COUNT(*) AS n FROM visitor_days WHERE day = ?', today);
  const todayNew = n('SELECT COUNT(*) AS n FROM visitors WHERE first_seen >= ?', midnight);
  const todayVisits = n('SELECT SUM(visits) AS n FROM visitor_days WHERE day = ?', today);
  const yesterdayPeople = n('SELECT COUNT(*) AS n FROM visitor_days WHERE day = ?', roDay(now - DAY));
  const people7 = n('SELECT COUNT(DISTINCT ip_hash) AS n FROM visitor_days WHERE day >= ?', roDay(now - 6 * DAY));
  const people30 = n('SELECT COUNT(DISTINCT ip_hash) AS n FROM visitor_days WHERE day >= ?', roDay(now - 29 * DAY));
  const returningPeople = n('SELECT COUNT(*) AS n FROM visitors WHERE last_seen - first_seen > ?', DAY / 2);
  const multiDay = n('SELECT COUNT(*) AS n FROM (SELECT ip_hash FROM visitor_days GROUP BY ip_hash HAVING COUNT(*) > 1)');

  const countries = q<{ country: string; people: number; visits: number }>(
    'SELECT country, COUNT(*) AS people, SUM(visits) AS visits FROM visitors GROUP BY country ORDER BY people DESC',
  ).map((c) => ({ code: c.country, name: countryName(c.country), people: c.people, visits: c.visits, now: vNow.countries[c.country] ?? 0 }));
  const countriesToday = n("SELECT COUNT(DISTINCT country) AS n FROM visitor_days WHERE day = ? AND country <> '??'", today);

  // ---------------- game today
  const duelsToday = n('SELECT COUNT(*) AS n FROM duels WHERE created_at >= ?', midnight);
  const playersToday = n(HUMAN_SINCE, midnight);
  const hours = Array.from({ length: 24 }, () => 0);
  for (const r of q<{ created_at: number }>('SELECT created_at FROM duels WHERE created_at >= ?', midnight)) hours[roHour(r.created_at)]++;
  const gamesToday = q<{ k: string; v: number }>(
    'SELECT value AS k, COUNT(*) AS v FROM duels, json_each(duels.domains) WHERE duels.created_at >= ? GROUP BY value ORDER BY v DESC', midnight);
  const topToday = q<{ name: string; played: number; wins: number }>(
    `SELECT u.nickname AS name, COUNT(*) AS played, SUM(p.result = 'W') AS wins
     FROM duel_players p JOIN duels d ON d.id = p.duel_id JOIN users u ON u.id = p.user_id
     WHERE p.kind = 'human' AND d.created_at >= ? GROUP BY p.user_id ORDER BY played DESC, wins DESC LIMIT 8`, midnight);

  // ---------------- all time
  const users = n('SELECT COUNT(*) AS n FROM users');
  const accounts = n('SELECT COUNT(*) AS n FROM users WHERE is_guest = 0');
  const duels = n('SELECT COUNT(*) AS n FROM duels');
  const rounds = n('SELECT COUNT(*) AS n FROM round_recordings');
  const players = n(`SELECT COUNT(DISTINCT user_id) AS n FROM duel_players WHERE kind = 'human'`);
  const forfeits = n('SELECT COUNT(*) AS n FROM duels WHERE forfeit = 1');
  const pvp = n(`SELECT COUNT(*) AS n FROM duels d WHERE (SELECT COUNT(*) FROM duel_players p WHERE p.duel_id = d.id AND p.kind = 'human') = 2`);
  const avgRoundSec = n('SELECT AVG(duration_ms) AS n FROM round_recordings') / 1000;
  const humanResults = q<{ result: string; c: number }>(`SELECT result, COUNT(*) AS c FROM duel_players WHERE kind = 'human' GROUP BY result`);
  const res = Object.fromEntries(humanResults.map((r) => [r.result, r.c])) as Record<string, number>;
  const resTotal = (res.W ?? 0) + (res.L ?? 0) + (res.D ?? 0);
  const premium = n('SELECT COUNT(*) AS n FROM users WHERE premium = 1');
  const revenue = n("SELECT SUM(total_cents) AS n FROM purchases WHERE status = 'paid'") / 100;
  const revenueToday = n("SELECT SUM(total_cents) AS n FROM purchases WHERE status = 'paid' AND created_at >= ?", midnight) / 100;
  const premiumToday = n("SELECT COUNT(*) AS n FROM purchases WHERE status = 'paid' AND created_at >= ?", midnight);
  const refunds = n("SELECT COUNT(*) AS n FROM purchases WHERE status = 'refunded'");
  const neverPlayed = n('SELECT COUNT(*) AS n FROM users u WHERE NOT EXISTS (SELECT 1 FROM duel_players p WHERE p.user_id = u.id)');
  const avgDuels = n(`SELECT AVG(c) AS n FROM (SELECT COUNT(*) AS c FROM duel_players WHERE kind = 'human' GROUP BY user_id)`);
  const topRating = q<{ name: string; rating: number }>(
    `SELECT u.nickname AS name, ROUND(r.rating) AS rating FROM ratings r JOIN users u ON u.id = r.user_id WHERE r.track = 'general' ORDER BY r.rating DESC LIMIT 5`);
  const opp = Object.fromEntries(q<{ kind: string; c: number }>(`
    SELECT o.kind AS kind, COUNT(*) AS c FROM duel_players me JOIN duel_players o ON o.duel_id = me.duel_id AND o.slot <> me.slot
    WHERE me.kind = 'human' GROUP BY o.kind`).map((r) => [r.kind, r.c])) as Record<string, number>;
  const games30 = q<{ k: string; v: number }>(
    'SELECT value AS k, COUNT(*) AS v FROM duels, json_each(duels.domains) WHERE duels.created_at >= ? GROUP BY value ORDER BY v DESC', since30);

  const dau = n(HUMAN_SINCE, now - DAY);
  const mau = n(HUMAN_SINCE, now - 30 * DAY);
  const retention = (d: number) => {
    const r = db.prepare(
      `SELECT COUNT(*) AS cohort, SUM(EXISTS (SELECT 1 FROM duel_players p JOIN duels x ON x.id = p.duel_id
         WHERE p.user_id = u.id AND x.created_at >= u.created_at + ?)) AS back FROM users u WHERE u.created_at <= ?`,
    ).get(d * DAY, now - d * DAY) as { cohort: number; back: number | null };
    return { pct: pct(r.back ?? 0, r.cohort), of: r.cohort };
  };

  // ---------------- per day (30)
  const dayKeys: string[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = roDay(now - i * DAY);
    if (!dayKeys.includes(d)) dayKeys.push(d);
  }
  const series = () => Object.fromEntries(dayKeys.map((d) => [d, 0])) as Record<string, number>;
  const peopleDay = series();
  for (const r of q<{ day: string; c: number }>('SELECT day, COUNT(*) AS c FROM visitor_days WHERE day >= ? GROUP BY day', dayKeys[0])) if (r.day in peopleDay) peopleDay[r.day] = r.c;
  const duelsDay = series();
  for (const r of q<{ created_at: number }>('SELECT created_at FROM duels WHERE created_at >= ?', since30)) {
    const d = roDay(r.created_at);
    if (d in duelsDay) duelsDay[d]++;
  }
  const newDay = series();
  for (const r of q<{ first_seen: number }>('SELECT first_seen FROM visitors WHERE first_seen >= ?', since30)) {
    const d = roDay(r.first_seen);
    if (d in newDay) newDay[d]++;
  }
  const moneyDay = series();
  for (const r of q<{ created_at: number; c: number | null }>("SELECT created_at, total_cents AS c FROM purchases WHERE status = 'paid' AND created_at >= ?", since30)) {
    const d = roDay(r.created_at);
    if (d in moneyDay) moneyDay[d] += (r.c ?? 0) / 100;
  }
  const toArr = (o: Record<string, number>) => dayKeys.map((d) => o[d]);

  return {
    at: now,
    since: n('SELECT MIN(first_seen) AS n FROM visitors') || null,
    live: {
      people: vNow.people,
      accounts: online.length,
      inDuel: live?.playersInDuels ?? 0,
      searching: live?.searching ?? 0,
      duels: live?.duels ?? 0,
      peak24: hist.reduce((m, h) => Math.max(m, h.n), 0),
      modes: live?.modes ?? {},
    },
    today: {
      people: todayPeople, newPeople: todayNew, returning: Math.max(0, todayPeople - todayNew), visits: todayVisits,
      visitsPer: todayPeople ? round1(todayVisits / todayPeople) : 0, vsYesterday: yesterdayPeople,
      countries: countriesToday, duels: duelsToday, players: playersToday, playRate: pct(playersToday, todayPeople),
      duelsPer: playersToday ? round1(duelsToday / playersToday) : 0,
      accounts: n('SELECT COUNT(*) AS n FROM users WHERE is_guest = 0 AND created_at >= ?', midnight),
      premium: premiumToday, revenue: revenueToday,
      limitHits: n('SELECT COUNT(*) AS n FROM daily_duels WHERE day = ? AND n >= ?', utcDay(now), FREE_DAILY_DUELS),
    },
    ever: {
      people: everPeople, visits: everVisits, visitsPer: everPeople ? round1(everVisits / everPeople) : 0,
      returning: pct(returningPeople, everPeople), multiDay, countries: countries.filter((c) => c.code !== '??').length,
      people7, people30,
      users, accounts, accountRate: pct(accounts, users), players, neverPlayed,
      duels, pvp, pvpRate: pct(pvp, duels), rounds, forfeits, avgDuels: round1(avgDuels), avgRoundSec: round1(avgRoundSec),
      winRate: pct(res.W ?? 0, resTotal),
      premium, premiumRate: pct(premium, accounts), revenue, refunds,
      dau, wau: n(HUMAN_SINCE, now - 7 * DAY), mau, stickiness: pct(dau, mau),
      d1: retention(1), d7: retention(7), d30: retention(30),
    },
    opponents: { human: opp.human ?? 0, ghost: opp.ghost ?? 0, bot: opp.bot ?? 0 },
    games: { today: gamesToday, d30: games30 },
    hours,
    top: { today: topToday, rating: topRating },
    days: { keys: dayKeys, people: toArr(peopleDay), duels: toArr(duelsDay), newPeople: toArr(newDay), money: toArr(moneyDay) },
    history: hist.map((h) => h.n),
    countries,
    online,
  };
}

// ---------------------------------------------------------------- globe data
let shapeCache: { code: string; name: string; rings: number[][] }[] | null = null;
/** Country outlines for the globe overlay: rings as flat [lon, lat, lon, lat, …] (1:50m, rounded). */
function countryShapes() {
  if (shapeCache) return shapeCache;
  const topo = require('world-atlas/countries-50m.json') as Topology;
  const fc = feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection;
  shapeCache = [];
  for (const f of fc.features) {
    const code = isoCountries.numericToAlpha2(String(f.id ?? '')) ?? '';
    if (!code || !f.geometry) continue;
    const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    const rings: number[][] = [];
    for (const poly of polys) for (const ring of poly) rings.push(ring.flatMap(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]));
    shapeCache.push({ code, name: countryName(code), rings });
  }
  return shapeCache;
}

function globeData(now = Date.now()) {
  fillSpots();
  const online = liveVisitors().hashes;
  const rows = q<{ ip_hash: string; lat: number; lon: number; last_seen: number }>('SELECT ip_hash, lat, lon, last_seen FROM visitors WHERE lat IS NOT NULL');
  // [lat, lon, state] — state 2 = online now, 1 = here in the last 48 h, 0 = earlier
  const people = rows.map((r) => [round1(r.lat), round1(r.lon), online.has(r.ip_hash) ? 2 : r.last_seen >= now - 2 * DAY ? 1 : 0]);
  // per country: online now, people in the last 48 h, people ever
  const stats: Record<string, { now: number; h48: number; ever: number }> = {};
  for (const r of q<{ country: string; ever: number; h48: number }>(
    'SELECT country, COUNT(*) AS ever, SUM(last_seen >= ?) AS h48 FROM visitors GROUP BY country', now - 2 * DAY,
  )) stats[r.country] = { now: 0, h48: r.h48 ?? 0, ever: r.ever };
  for (const [c, k] of Object.entries(liveVisitors().countries)) (stats[c] ??= { now: 0, h48: 0, ever: 0 }).now = k;
  return { people, stats };
}

// ---------------------------------------------------------------- page
const CSS = `
:root{--bg:#eef2f8;--ink:#101218;--mute:#7c8291;--line:rgba(16,18,24,.07);--mint:#10b981;--pink:#ef4444;--violet:#6366f1;--amber:#f59e0b;
--glass:rgba(255,255,255,.58);--glass-b:rgba(255,255,255,.75);--shadow:0 20px 50px -24px rgba(30,45,80,.35)}
*{box-sizing:border-box}html{background:var(--bg)}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 Inter,ui-sans-serif,system-ui,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden}
.glass{background:var(--glass);border:1px solid var(--glass-b);border-radius:22px;box-shadow:var(--shadow);-webkit-backdrop-filter:blur(18px) saturate(1.5);backdrop-filter:blur(18px) saturate(1.5)}
.stage{position:relative;height:100vh;height:100svh;min-height:560px;overflow:hidden;background:radial-gradient(60% 60% at 50% 48%,#ffffff 0%,#eef2f8 62%,#dde5f1 100%)}
#globe{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:pan-y}
#globe:active{cursor:grabbing}
.float{position:absolute;z-index:2;opacity:0;transform:translateY(16px) scale(.98);animation:rise .9s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes rise{to{opacity:1;transform:none}}
.bar{left:50%;top:16px;width:min(760px,calc(100% - 40px));transform:translate(-50%,16px);display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 8px 8px 10px;border-radius:999px;font-size:12px;color:var(--mute);animation:rise2 .9s .05s cubic-bezier(.2,.8,.2,1) forwards}
.brand{display:flex;align-items:center;gap:10px}
.logo{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,#ff5a5f,#f59e0b);color:#fff;font-weight:800;font-size:11.5px;letter-spacing:-.02em;box-shadow:0 6px 16px -6px rgba(239,68,68,.6)}
.brand b{display:block;color:var(--ink);font-size:14.5px;letter-spacing:-.01em;line-height:1.1}.brand small{font-size:11px;color:var(--mute)}
.pills{display:flex;gap:6px;align-items:center}
.pill{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;background:rgba(255,255,255,.7);border:1px solid rgba(16,18,24,.06);font-variant-numeric:tabular-nums;white-space:nowrap}
.pill b{color:var(--ink)}.pill.live{background:#101218;color:#cfd3dc;border:0}.pill.live b{color:#fff}.pill.live .dot{margin-right:0}
.hero{left:20px;top:92px;padding:20px 24px 20px;min-width:240px;animation-delay:.25s;pointer-events:none;overflow:hidden}
.hero:before{content:"";position:absolute;right:-40px;top:-40px;width:140px;height:140px;border-radius:50%;background:radial-gradient(circle,rgba(239,68,68,.28),transparent 70%)}
.hero .k{font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--pink);font-weight:700;display:flex;align-items:center}
.hero .n{margin-top:6px;font-size:clamp(56px,9vw,100px);font-weight:800;line-height:.9;letter-spacing:-.05em;font-variant-numeric:tabular-nums;background:linear-gradient(180deg,#101218,#4b5060);-webkit-background-clip:text;background-clip:text;color:transparent}
.hero .t{margin-top:8px;font-weight:600}.hero .sub{color:var(--mute);font-size:12.5px;margin-top:2px;max-width:260px}
.side{right:20px;top:92px;padding:10px;width:250px;animation-delay:.4s;pointer-events:none;display:grid;grid-template-columns:1fr 1fr;gap:8px}
.side .it{position:relative;padding:12px 12px 10px;border-radius:16px;background:rgba(255,255,255,.62);border:1px solid rgba(255,255,255,.9);overflow:hidden}
.side .it:before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--c)}
.side .it.wide{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;background:linear-gradient(120deg,rgba(99,102,241,.14),rgba(255,255,255,.6))}
.side .it span{display:block;color:var(--mute);font-size:11px;letter-spacing:.02em}
.side .it b{display:block;margin-top:2px;font-size:22px;font-variant-numeric:tabular-nums;letter-spacing:-.03em;color:var(--ink)}
.heat{display:inline-block;width:70px;height:8px;border-radius:99px;background:linear-gradient(90deg,#fff3b0,#fdba74,#f97316,#c2410c,#7c2d12);vertical-align:middle;margin:0 6px}
.legend{left:50%;bottom:22px;transform:translate(-50%,16px);display:flex;gap:18px;align-items:center;padding:10px 18px;font-size:12px;color:var(--mute);white-space:nowrap;animation:rise2 .9s .55s cubic-bezier(.2,.8,.2,1) forwards;pointer-events:none}
@keyframes rise2{to{opacity:1;transform:translate(-50%,0)}}
.scroll{position:absolute;z-index:2;left:50%;bottom:78px;transform:translateX(-50%);color:var(--mute);font-size:11px;letter-spacing:.14em;text-transform:uppercase;animation:bob 2s ease-in-out infinite;pointer-events:none}
@keyframes bob{50%{transform:translate(-50%,6px)}}
@media(max-width:760px){.hero{top:78px;left:12px;padding:14px 16px}.side{display:none}.legend{bottom:14px;font-size:11px;gap:10px;padding:8px 12px}.bar{width:calc(100% - 24px)}.brand small,#barToday{display:none}.scroll{display:none}}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:middle}
.dot.pink{background:var(--pink);box-shadow:0 0 0 0 rgba(239,68,68,.55);animation:pulse 1.6s infinite}
.dot.white{background:#fff;border:1px solid #c3c8d4}
@keyframes pulse{to{box-shadow:0 0 0 10px rgba(239,68,68,0)}}
main{max-width:1160px;margin:0 auto;padding:12px 20px 80px}
h2{font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--mute);margin:56px 4px 16px}
.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
@media(min-width:760px){.grid{grid-template-columns:repeat(4,1fr)}}
.s{background:var(--glass);border:1px solid var(--glass-b);border-radius:20px;padding:16px 18px;box-shadow:0 10px 30px -22px rgba(30,45,80,.4);opacity:0;transform:translateY(14px);transition:opacity .7s,transform .7s cubic-bezier(.2,.8,.2,1),box-shadow .3s}
.s.in{opacity:1;transform:none}.s:hover{box-shadow:0 18px 40px -22px rgba(30,45,80,.5);transform:translateY(-2px)}
.s .v{font-size:30px;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1}
.s .k{margin-top:8px;font-size:13px;font-weight:600}.s .e{color:var(--mute);font-size:11.5px;margin-top:2px;line-height:1.35}
.s .v.mint{color:var(--mint)}.s .v.pink{color:var(--pink)}.s .v.amber{color:var(--amber)}.s .v.violet{color:var(--violet)}
.charts{display:grid;grid-template-columns:1fr;gap:12px}@media(min-width:760px){.charts{grid-template-columns:1fr 1fr}}
.ch{background:var(--glass);border:1px solid var(--glass-b);border-radius:20px;padding:18px;box-shadow:0 10px 30px -22px rgba(30,45,80,.4)}
.rows .ch,.rows>div>.ch{background:none;border:0;box-shadow:none;padding:0 0 6px}
.ch .k{font-size:13px;font-weight:600}.ch .e{color:var(--mute);font-size:11.5px;margin:2px 0 12px}
.bars{display:flex;align-items:flex-end;gap:3px;height:90px}
.bars i{position:relative;flex:1;border-radius:4px 4px 2px 2px;min-height:2px;transform:scaleY(0);transform-origin:bottom;transition:transform .9s cubic-bezier(.2,.8,.2,1),height .6s}
.bars.in i{transform:scaleY(1)}
.bars i:hover::after{content:attr(data-t);position:absolute;bottom:100%;left:50%;transform:translateX(-50%);white-space:nowrap;background:var(--ink);color:#fff;font-size:11px;padding:3px 7px;border-radius:6px;margin-bottom:6px;font-style:normal}
.axis{display:flex;justify-content:space-between;color:var(--mute);font-size:11px;margin-top:6px}
.rows{display:grid;grid-template-columns:1fr;gap:12px}@media(min-width:760px){.rows{grid-template-columns:1fr 1fr}}
.rows>div,.rows>.r:first-child{background:var(--glass);border:1px solid var(--glass-b);border-radius:20px;padding:14px 18px;box-shadow:0 10px 30px -22px rgba(30,45,80,.4)}
#countries,#opp{display:block;background:var(--glass);border:1px solid var(--glass-b);border-radius:20px;padding:6px 18px;box-shadow:0 10px 30px -22px rgba(30,45,80,.4);columns:2 280px;column-gap:40px}
#countries .r,#opp .r{break-inside:avoid;background:none;border-radius:0;box-shadow:none}
.r{display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid var(--line);font-size:13px}
.r .nm{width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.r .tr{flex:1;height:5px;border-radius:3px;background:var(--line);overflow:hidden}
.r .tr i{display:block;height:100%;width:0;border-radius:3px;transition:width 1s cubic-bezier(.2,.8,.2,1)}
.r .ct{min-width:46px;text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.r .now{color:var(--pink);font-size:11px}
.who{display:flex;flex-wrap:wrap;gap:8px}
.chip{background:var(--glass);border:1px solid var(--glass-b);border-radius:99px;padding:6px 12px;font-size:12.5px;box-shadow:0 6px 16px -12px rgba(30,45,80,.5)}
.chip.duel{color:var(--pink)}.chip.searching{color:var(--amber)}.chip.room{color:var(--violet)}
.chip b{font-size:9.5px;margin-left:6px;color:var(--mint)}
.note{color:var(--mute);font-size:12px;margin-top:40px;text-align:center}
.spark{width:100%;height:90px;display:block}
/* ---- panels (v2) ---- */
main{max-width:1180px;padding:28px 20px 90px}
.kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;margin-top:-64px;position:relative;z-index:3}
@media(min-width:900px){.kpis{grid-template-columns:repeat(4,1fr)}}
.kpi{position:relative;overflow:hidden;border-radius:24px;padding:18px 18px 0;background:#fff;box-shadow:0 1px 0 rgba(16,18,24,.04),0 24px 50px -30px rgba(30,45,80,.45);opacity:0;transform:translateY(18px);animation:rise .8s cubic-bezier(.2,.8,.2,1) forwards}
.kpi:nth-child(2){animation-delay:.08s}.kpi:nth-child(3){animation-delay:.16s}.kpi:nth-child(4){animation-delay:.24s}
.kpi .lab{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:var(--mute)}
.kpi .ico{width:22px;height:22px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;color:#fff}
.kpi .val{font-size:36px;font-weight:800;letter-spacing:-.04em;line-height:1.1;margin-top:8px;font-variant-numeric:tabular-nums}
.kpi .sub{font-size:12px;color:var(--mute);margin-top:2px;min-height:18px}
.kpi .sub b{font-weight:700}.kpi .up{color:#10b981}.kpi .down{color:#ef4444}
.kpi svg{display:block;width:calc(100% + 36px);height:54px;margin:10px -18px 0}
.panels{display:grid;grid-template-columns:1fr;gap:14px;margin-top:14px}
@media(min-width:900px){.panels{grid-template-columns:1fr 1fr}.panel.wide{grid-column:1/-1}}
.panel{background:#fff;border-radius:24px;box-shadow:0 1px 0 rgba(16,18,24,.04),0 24px 50px -32px rgba(30,45,80,.4);overflow:hidden;opacity:0;transform:translateY(16px);transition:opacity .7s,transform .7s cubic-bezier(.2,.8,.2,1)}
.panel.in{opacity:1;transform:none}
.ph{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:18px 20px 4px}
.ph h3{margin:0;font-size:15px;font-weight:700;letter-spacing:-.01em}.ph span{font-size:12px;color:var(--mute)}
.pgrid{display:grid;grid-template-columns:repeat(2,1fr)}
@media(min-width:640px){.pgrid{grid-template-columns:repeat(3,1fr)}.panel.wide .pgrid{grid-template-columns:repeat(5,1fr)}}
.st{padding:14px 20px 16px;border-top:1px solid var(--line);position:relative;transition:background .2s}
.st:hover{background:#f7f9fc}
.st .v{font-size:24px;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1.1}
.st .k{font-size:12.5px;font-weight:600;margin-top:4px}
.st .e{font-size:11px;color:var(--mute);line-height:1.35;margin-top:1px}
.st .v.mint{color:var(--mint)}.st .v.pink{color:var(--pink)}.st .v.amber{color:var(--amber)}.st .v.violet{color:var(--violet)}
.pbody{padding:8px 20px 18px}
.tabs{display:flex;gap:4px;padding:0 20px;margin-top:8px;flex-wrap:wrap}
.tab{border:0;background:#f1f3f8;color:var(--mute);font:inherit;font-size:12px;font-weight:600;padding:6px 12px;border-radius:99px;cursor:pointer;transition:background .2s,color .2s}
.tab.on{background:var(--ink);color:#fff}
.bigbars{display:flex;align-items:flex-end;gap:4px;height:160px;margin-top:8px}
.bigbars i{position:relative;flex:1;border-radius:6px 6px 2px 2px;min-height:3px;transform-origin:bottom;transition:height .6s cubic-bezier(.2,.8,.2,1),background .3s}
.bigbars i:hover::after{content:attr(data-t);position:absolute;bottom:100%;left:50%;transform:translateX(-50%);white-space:nowrap;background:var(--ink);color:#fff;font-size:11px;padding:3px 7px;border-radius:6px;margin-bottom:6px;font-style:normal}
.panel .r{padding:10px 0}.panel .r:first-child{border-top:0}
.panel #countries,.panel #opp{background:none;border:0;box-shadow:none;padding:0;columns:2 260px}
.panel .who{padding:4px 0 2px}
h2{display:none}
.stage .legend{bottom:84px}.stage .scroll{display:none}
`;

const page = () => `<!doctype html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="theme-color" content="#eef2f8"><title>1v1game · statistici</title><style>${CSS}</style></head><body>
<section class="stage"><canvas id="globe"></canvas>
<div class="float glass bar"><div class="brand"><span class="logo">1v1</span><div><b>1v1game</b><small>statistici live</small></div></div><div class="pills"><span class="pill live"><span class="dot pink"></span><b id="barLive">0</b> online</span><span class="pill" id="barToday"></span><span class="pill" id="clock"></span><a class="pill" href="/admin/messages" style="color:inherit;text-decoration:none">mesaje</a></div></div>
<div class="float glass hero"><div class="k"><span class="dot pink"></span>acum</div><div class="n" data-k="live.people">0</div><div class="t">oameni online acum</div><div class="sub" id="livesub"></div></div>
<div class="float glass side" id="side"></div>
<div class="float glass legend"><span><span class="dot pink"></span>online acum</span><span>câți au intrat: puțini<span class="heat"></span>mulți</span><span id="dotsN"></span></div>
<div class="scroll">derulează pentru toate cifrele ↓</div>
</section>
<main><div class="kpis" id="kpis"></div><div class="panels" id="sections"></div><p class="note" id="note"></p></main>
<script type="module" src="/admin/app.js"></script></body></html>`;

function appJs(): string {
  return fs.readFileSync(new URL('./admin-app.js', import.meta.url), 'utf8');
}

const sha = (v: string) => crypto.createHash('sha256').update(v).digest();
/** Cookie value: a hash of the token, so the token itself never sits in the browser. */
const sessionValue = (token: string) => crypto.createHmac('sha256', token.trim()).update('1v1game-admin').digest('hex');
const COOKIE = 'admin_session';

function cookie(req: express.Request, name: string): string {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return '';
}

function authorized(req: express.Request): boolean {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return false;
  const c = cookie(req, COOKIE);
  if (c && crypto.timingSafeEqual(sha(c), sha(sessionValue(token)))) return true;
  // Basic auth still works (scripts, curl): the token in either field.
  const h = req.headers.authorization ?? '';
  if (!h.startsWith('Basic ')) return false;
  const raw = Buffer.from(h.slice(6), 'base64').toString('utf8');
  const i = raw.indexOf(':');
  const b = sha(token.trim());
  return [raw.slice(i + 1).trim(), raw.slice(0, Math.max(0, i)).trim()].some((p) => crypto.timingSafeEqual(sha(p), b));
}

const loginPage = (wrong: boolean) => `<!doctype html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>1v1game · admin</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#ffeecc;color:#46425e;font:16px/1.5 Inter,system-ui,sans-serif}form{background:#fff8e6;padding:28px;border-radius:24px;width:min(340px,90vw);box-shadow:0 20px 50px -30px rgba(70,66,94,.6)}
h1{margin:0 0 16px;font-size:22px}input{box-sizing:border-box;width:100%;padding:12px 14px;border-radius:14px;border:2px solid #ecd9b4;font:inherit;background:#fff}button{margin-top:12px;width:100%;padding:12px;border:0;border-radius:14px;background:#15788c;color:#ffeecc;font:inherit;font-weight:700;cursor:pointer}.e{color:#ff6973;font-size:14px;margin-top:8px}</style></head>
<body><form method="post" action="/admin/login"><h1>Statistici 1v1game</h1><input type="password" name="password" placeholder="Parola" autofocus autocomplete="current-password">${wrong ? '<div class="e">Parolă greșită</div>' : ''}<button type="submit">Intră</button></form></body></html>`;

function guard(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!process.env.ADMIN_TOKEN) return res.status(404).send('Not found');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (!authorized(req)) {
    if (req.path.endsWith('.json')) return res.status(401).json({ error: 'unauthorized' });
    return res.status(401).type('html').send(loginPage(req.query.wrong === '1'));
  }
  next();
}


export function mountAdmin(app: express.Express) {
  app.post('/admin/login', express.urlencoded({ extended: false, limit: '2kb' }), (req, res) => {
    const token = process.env.ADMIN_TOKEN;
    if (!token) return res.status(404).send('Not found');
    const pass = String(req.body?.password ?? '').trim();
    if (!crypto.timingSafeEqual(sha(pass), sha(token.trim()))) return res.redirect(303, '/admin?wrong=1');
    res.cookie(COOKIE, sessionValue(token), { httpOnly: true, secure: req.secure, sameSite: 'strict', path: '/admin', maxAge: 90 * 86_400_000 });
    res.redirect(303, '/admin');
  });
  const threeDir = require.resolve('three').replace(/[^\\/]+$/, ''); // .../three/build/
  const vendor = (file: string) => (_req: express.Request, res: express.Response) => {
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.type('application/javascript').sendFile(threeDir + file);
  };
  app.get('/admin', guard, (_req, res) => res.type('html').send(page()));
  app.get('/admin/app.js', guard, (_req, res) => res.type('application/javascript').send(appJs()));
  app.get('/admin/vendor/three.module.js', guard, vendor('three.module.js'));
  app.get('/admin/vendor/three.core.js', guard, vendor('three.core.js'));
  app.get('/admin/messages', guard, (_req, res) => res.type('html').send(messagesHtml()));
  app.get('/admin/stats.json', guard, (_req, res) => res.json(computeStats()));
  app.get('/admin/globe.json', guard, (_req, res) => res.json(globeData()));
  app.get('/admin/shapes.json', guard, (_req, res) => {
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.json(countryShapes());
  });
}
