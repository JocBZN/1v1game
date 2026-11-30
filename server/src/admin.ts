/**
 * Private stats dashboard at /admin (login form, password = ADMIN_TOKEN; Basic auth also works).
 * Disabled (404) when ADMIN_TOKEN is not set. JSON version at /admin/stats.json.
 * The page reloads itself every 10 s (no inline script, so the CSP stays strict).
 * "Today" means since midnight in Romania (Europe/Bucharest).
 */
import crypto from 'node:crypto';
import express from 'express';
import { db } from './db';
import { liveGameState, onlineCount, onlineHistory, onlineUserIds } from './socket';
import { FREE_DAILY_DUELS, utcDay } from './premium';

const DAY = 86_400_000;
const TZ = 'Europe/Bucharest';

function q<T>(sql: string, ...params: unknown[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}
function one<T>(sql: string, ...params: unknown[]): T {
  return db.prepare(sql).get(...params) as T;
}

/** Offset (ms) of Romania from UTC at `t` (handles summer time). */
function tzOffset(t: number): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(t))
    .reduce<Record<string, string>>((a, p) => ((a[p.type] = p.value), a), {});
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(t / 1000) * 1000;
}
/** Local (Romania) day key and the timestamp of local midnight. */
const localDay = (t: number) => new Date(t + tzOffset(t)).toISOString().slice(0, 10);
function localMidnight(t: number): number {
  const off = tzOffset(t);
  const d = new Date(t + off);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - off;
}
const localHour = (t: number) => new Date(t + tzOffset(t)).getUTCHours();

export function computeStats(now = Date.now()) {
  const since30 = localMidnight(now) - 29 * DAY;
  const today = localMidnight(now);

  // ---------------- live
  const ids = onlineUserIds();
  const state = liveGameState();
  const onlineRows = ids.length
    ? q<{ id: number; nickname: string; is_guest: number; premium: number; rating: number | null }>(
        `SELECT u.id, u.nickname, u.is_guest, u.premium, r.rating FROM users u
         LEFT JOIN ratings r ON r.user_id = u.id AND r.track = 'general'
         WHERE u.id IN (${ids.slice(0, 200).map(() => '?').join(',')})`,
        ...ids.slice(0, 200),
      )
    : [];
  const order = { duel: 0, searching: 1, room: 2, home: 3 } as const;
  const onlineList = onlineRows
    .map((u) => ({
      nickname: u.nickname, guest: !!u.is_guest, premium: !!u.premium,
      rating: u.rating === null ? null : Math.round(u.rating), status: state?.status(u.id) ?? 'home',
    }))
    .sort((a, b) => order[a.status] - order[b.status] || a.nickname.localeCompare(b.nickname));
  const hist = onlineHistory();
  const peak24 = hist.reduce((m, h) => Math.max(m, h.n), 0);

  // ---------------- today
  const n = (sql: string, ...p: unknown[]) => one<{ n: number }>(sql, ...p).n ?? 0;
  const visitors = n('SELECT COUNT(*) AS n FROM users WHERE last_seen >= ?', today);
  const newVisitors = n('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', today);
  const returning = n('SELECT COUNT(*) AS n FROM users WHERE last_seen >= ? AND created_at < ?', today, today);
  const playersToday = n(
    `SELECT COUNT(DISTINCT p.user_id) AS n FROM duel_players p JOIN duels d ON d.id = p.duel_id WHERE p.kind = 'human' AND d.created_at >= ?`, today);
  const duelsToday = n('SELECT COUNT(*) AS n FROM duels WHERE created_at >= ?', today);
  const accountsToday = n('SELECT COUNT(*) AS n FROM users WHERE is_guest = 0 AND created_at >= ?', today);
  const premiumToday = one<{ n: number; cents: number | null }>(
    "SELECT COUNT(*) AS n, SUM(total_cents) AS cents FROM purchases WHERE status = 'paid' AND created_at >= ?", today);
  const limitHits = n('SELECT COUNT(*) AS n FROM daily_duels WHERE day = ? AND n >= ?', utcDay(now), FREE_DAILY_DUELS);
  const gamesToday = q<{ domain: string; n: number }>(
    'SELECT value AS domain, COUNT(*) AS n FROM duels, json_each(duels.domains) WHERE duels.created_at >= ? GROUP BY value ORDER BY n DESC', today);
  const hours = Array.from({ length: 24 }, (_, h) => ({ h, duels: 0 }));
  for (const r of q<{ created_at: number }>('SELECT created_at FROM duels WHERE created_at >= ?', today)) hours[localHour(r.created_at)].duels++;
  const topToday = q<{ nickname: string; wins: number; played: number }>(
    `SELECT u.nickname, SUM(p.result = 'W') AS wins, COUNT(*) AS played
     FROM duel_players p JOIN duels d ON d.id = p.duel_id JOIN users u ON u.id = p.user_id
     WHERE p.kind = 'human' AND d.created_at >= ? GROUP BY p.user_id ORDER BY played DESC, wins DESC LIMIT 10`, today);

  // ---------------- totals
  const totals = one<{ users: number; registered: number; guests: number; duels: number; rounds: number; premium: number }>(`
    SELECT (SELECT COUNT(*) FROM users) AS users,
           (SELECT COUNT(*) FROM users WHERE is_guest = 0) AS registered,
           (SELECT COUNT(*) FROM users WHERE is_guest = 1) AS guests,
           (SELECT COUNT(*) FROM duels) AS duels,
           (SELECT COUNT(*) FROM round_recordings) AS rounds,
           (SELECT COUNT(*) FROM users WHERE premium = 1) AS premium`);
  const revenueCents = n("SELECT SUM(total_cents) AS n FROM purchases WHERE status = 'paid'");
  const refunds = n("SELECT COUNT(*) AS n FROM purchases WHERE status = 'refunded'");
  const forfeits = n('SELECT COUNT(*) AS n FROM duels WHERE forfeit = 1');
  const neverPlayed = n('SELECT COUNT(*) AS n FROM users u WHERE NOT EXISTS (SELECT 1 FROM duel_players p WHERE p.user_id = u.id)');
  const avgDuels = one<{ v: number | null }>(
    `SELECT AVG(c) AS v FROM (SELECT COUNT(*) AS c FROM duel_players WHERE kind = 'human' GROUP BY user_id)`).v;
  const activeSince = (ts: number) =>
    n(`SELECT COUNT(DISTINCT p.user_id) AS n FROM duel_players p JOIN duels d ON d.id = p.duel_id WHERE p.kind = 'human' AND d.created_at >= ?`, ts);
  const seenSince = (ts: number) => n('SELECT COUNT(*) AS n FROM users WHERE last_seen >= ?', ts);

  // Opponent mix: what each human played against.
  const mix = q<{ kind: string; n: number }>(`
    SELECT o.kind AS kind, COUNT(*) AS n
    FROM duel_players me JOIN duel_players o ON o.duel_id = me.duel_id AND o.slot <> me.slot
    WHERE me.kind = 'human' GROUP BY o.kind`);

  // ---------------- per day, last 30 days (Romania days)
  const days: Record<string, { newPlayers: number; duels: number; active: number; revenue: number }> = {};
  for (let t = since30; t <= now; t += DAY) days[localDay(t + 3_600_000)] = { newPlayers: 0, duels: 0, active: 0, revenue: 0 };
  for (const r of q<{ created_at: number }>('SELECT created_at FROM users WHERE created_at >= ?', since30)) {
    const k = localDay(r.created_at);
    if (days[k]) days[k].newPlayers++;
  }
  for (const r of q<{ created_at: number }>('SELECT created_at FROM duels WHERE created_at >= ?', since30)) {
    const k = localDay(r.created_at);
    if (days[k]) days[k].duels++;
  }
  for (const r of q<{ created_at: number; total_cents: number | null }>("SELECT created_at, total_cents FROM purchases WHERE status = 'paid' AND created_at >= ?", since30)) {
    const k = localDay(r.created_at);
    if (days[k]) days[k].revenue += (r.total_cents ?? 0) / 100;
  }
  const activeByDay = new Map<string, Set<number>>();
  for (const r of q<{ user_id: number; created_at: number }>(
    `SELECT p.user_id, d.created_at FROM duel_players p JOIN duels d ON d.id = p.duel_id WHERE p.kind = 'human' AND d.created_at >= ?`, since30)) {
    const k = localDay(r.created_at);
    if (!activeByDay.has(k)) activeByDay.set(k, new Set());
    activeByDay.get(k)!.add(r.user_id);
  }
  for (const [k, s] of activeByDay) if (days[k]) days[k].active = s.size;

  const topics = q<{ domain: string; n: number }>(
    'SELECT value AS domain, COUNT(*) AS n FROM duels, json_each(duels.domains) WHERE duels.created_at >= ? GROUP BY value ORDER BY n DESC', since30);

  // Retention: of players who started at least N days ago, how many played again N+ days later.
  const retention = (d: number) => {
    const r = one<{ cohort: number; back: number }>(
      `SELECT COUNT(*) AS cohort,
              SUM(EXISTS (SELECT 1 FROM duel_players p JOIN duels x ON x.id = p.duel_id
                          WHERE p.user_id = u.id AND x.created_at >= u.created_at + ?)) AS back
       FROM users u WHERE u.created_at <= ?`, d * DAY, now - d * DAY);
    return { cohort: r.cohort, returned: r.back ?? 0, pct: r.cohort ? Math.round((100 * (r.back ?? 0)) / r.cohort) : null };
  };

  return {
    generatedAt: new Date(now).toISOString(),
    live: {
      online: onlineCount(), duels: state?.duels ?? 0, playersInDuels: state?.playersInDuels ?? 0, searching: state?.searching ?? 0,
      modes: state?.modes ?? {}, peak24, users: onlineList,
      history: hist.map((h) => ({ t: h.t, n: h.n })),
    },
    today: {
      visitors, newVisitors, returning, players: playersToday, duels: duelsToday, accounts: accountsToday,
      premium: premiumToday.n ?? 0, revenue: (premiumToday.cents ?? 0) / 100, limitHits,
      games: Object.fromEntries(gamesToday.map((g) => [g.domain, g.n])), hours, top: topToday,
    },
    totals: {
      ...totals, revenue: revenueCents / 100, refunds, forfeits, neverPlayed,
      avgDuelsPerPlayer: avgDuels ? Math.round(avgDuels * 10) / 10 : 0,
    },
    active: { dau: activeSince(now - DAY), wau: activeSince(now - 7 * DAY), mau: activeSince(now - 30 * DAY), seen7: seenSince(now - 7 * DAY), seen30: seenSince(now - 30 * DAY) },
    retention: { d1: retention(1), d7: retention(7), d30: retention(30) },
    opponents: Object.fromEntries(mix.map((m) => [m.kind, m.n])),
    topics: Object.fromEntries(topics.map((t) => [t.domain, t.n])),
    days: Object.entries(days).map(([day, v]) => ({ day, ...v })),
  };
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

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Bar chart (SVG). */
function bars(rows: { label: string; v: number }[], color: string, fmt = (v: number) => String(v)): string {
  const max = Math.max(1, ...rows.map((r) => r.v));
  const w = 600;
  const h = 110;
  const bw = w / Math.max(1, rows.length);
  return `<svg viewBox="0 0 ${w} ${h + 18}" width="100%" role="img">${rows
    .map((r, i) => {
      const bh = Math.max(r.v > 0 ? 3 : 0, Math.round((r.v / max) * h));
      return `<rect x="${i * bw + 2}" y="${h - bh}" width="${Math.max(1, bw - 4)}" height="${bh}" rx="3" fill="${color}"><title>${esc(r.label)}: ${fmt(r.v)}</title></rect>`;
    })
    .join('')}<text x="0" y="${h + 14}" font-size="11" fill="#7b7790">${esc(rows[0]?.label ?? '')}</text><text x="${w}" y="${h + 14}" font-size="11" fill="#7b7790" text-anchor="end">${esc(rows.at(-1)?.label ?? '')}</text></svg>`;
}

/** Line chart of players online over the last 24 h. */
function line(points: { t: number; n: number }[]): string {
  if (points.length < 2) return '<div class="muted">Collecting data (one point a minute since the last deploy)…</div>';
  const w = 600;
  const h = 110;
  const t0 = points[0].t;
  const t1 = points.at(-1)!.t;
  const max = Math.max(1, ...points.map((p) => p.n));
  const xy = points.map((p) => `${((p.t - t0) / Math.max(1, t1 - t0)) * w},${h - (p.n / max) * h}`);
  const hhmm = (t: number) => new Date(t + tzOffset(t)).toISOString().slice(11, 16);
  return `<svg viewBox="0 0 ${w} ${h + 18}" width="100%" role="img">
<polygon points="0,${h} ${xy.join(' ')} ${w},${h}" fill="#00b9be" fill-opacity=".18"/>
<polyline points="${xy.join(' ')}" fill="none" stroke="#15788c" stroke-width="2.5" stroke-linejoin="round"/>
<text x="0" y="${h + 14}" font-size="11" fill="#7b7790">${hhmm(t0)}</text><text x="${w}" y="${h + 14}" font-size="11" fill="#7b7790" text-anchor="end">${hhmm(t1)} · max ${max}</text></svg>`;
}

function page(s: ReturnType<typeof computeStats>): string {
  const tile = (label: string, value: string | number, sub = '', accent = '') =>
    `<div class="t${accent ? ' ' + accent : ''}"><div class="l">${label}</div><div class="v">${value}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  const pct = (r: { pct: number | null }) => (r.pct === null ? '—' : `${r.pct}%`);
  const money = (v: number) => `$${v.toFixed(2)}`;
  const opp = s.opponents as Record<string, number>;
  const oppTotal = Object.values(opp).reduce((a, b) => a + b, 0) || 1;
  const list = (obj: Record<string, number>, color: string) => {
    const entries = Object.entries(obj);
    if (!entries.length) return '<div class="muted">Nothing yet.</div>';
    const max = Math.max(1, ...entries.map(([, v]) => v));
    return entries.map(([k, v]) => `<div class="row"><span>${esc(k)}</span><div class="bar" style="width:${Math.round((v / max) * 60)}%;background:${color}"></div><span class="muted">${v}</span></div>`).join('');
  };
  const statusLabel = { duel: 'in a duel', searching: 'searching', room: 'friend room', home: 'on the site' } as const;
  const users = s.live.users
    .map((u) => `<tr><td>${esc(u.nickname)}${u.premium ? ' <b class="pro">PRO</b>' : ''}</td><td>${u.guest ? 'guest' : 'account'}</td><td>${u.rating ?? '—'}</td><td><span class="st ${u.status}">${statusLabel[u.status]}</span></td></tr>`)
    .join('');
  const modes = Object.entries(s.live.modes).map(([k, v]) => `${v} ${k}`).join(' · ') || 'none';
  const t = s.today;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="10"><meta name="robots" content="noindex"><title>1v1game · live stats</title>
<style>body{margin:0;background:#ffeecc;color:#46425e;font:15px/1.5 Inter,system-ui,sans-serif}main{max-width:1000px;margin:0 auto;padding:24px 16px 48px}
h1{font-size:26px;letter-spacing:-.02em;margin:0}h2{font-size:12px;text-transform:uppercase;letter-spacing:.1em;color:#7b7790;margin:28px 0 10px}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.t,.c{background:#fff8e6;border-radius:20px;padding:14px;box-shadow:0 10px 30px -22px rgba(70,66,94,.5)}
.t.hot{background:#15788c;color:#ffeecc}.t.hot .l,.t.hot .s{color:#d2f0ef}.t.money{background:#46425e;color:#ffeecc}.t.money .l,.t.money .s{color:#c9c5d8}
.l{font-size:12px;color:#7b7790}.v{font-size:30px;font-weight:800;letter-spacing:-.02em;line-height:1.1}.s{font-size:12px;color:#7b7790}
.row{display:flex;align-items:center;gap:10px;margin:6px 0}.row span:first-child{width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bar{height:9px;border-radius:5px}
.two{display:grid;grid-template-columns:1fr;gap:10px}@media(min-width:760px){.two{grid-template-columns:1fr 1fr}}
table{width:100%;border-collapse:collapse;font-size:14px}td{padding:6px 8px;border-top:1px solid #ecd9b4}tr:first-child td{border-top:0}
.st{border-radius:99px;padding:2px 8px;font-size:12px;font-weight:600}.st.duel{background:#ff6973;color:#fff}.st.searching{background:#ffb0a3}.st.room{background:#d2f0ef}.st.home{background:#ecd9b4}
.pro{background:#46425e;color:#ffeecc;border-radius:99px;padding:1px 6px;font-size:10px}.muted{color:#7b7790;font-size:13px}.dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#00b9be;margin-right:6px;box-shadow:0 0 0 4px rgba(0,185,190,.25)}</style></head><body><main>
<h1><span class="dot"></span>1v1game · live stats</h1><div class="muted">Updated ${esc(s.generatedAt.slice(11, 19))} UTC · refreshes every 10 s · "today" = since midnight in Romania</div>

<h2>Live right now</h2><div class="g">
${tile('Online now', s.live.online, `peak 24 h: ${s.live.peak24}`, 'hot')}${tile('In a duel', s.live.playersInDuels, `${s.live.duels} duels: ${esc(modes)}`)}${tile('Searching', s.live.searching)}${tile('On the site', Math.max(0, s.live.online - s.live.playersInDuels - s.live.searching))}</div>
<div class="two" style="margin-top:10px"><div class="c"><div class="l" style="margin-bottom:6px">Players online, last 24 h</div>${line(s.live.history)}</div>
<div class="c" style="max-height:260px;overflow:auto"><div class="l" style="margin-bottom:6px">Who is online</div>${users ? `<table>${users}</table>` : '<div class="muted">Nobody right now.</div>'}</div></div>

<h2>Today</h2><div class="g">
${tile('Visitors', t.visitors, `${t.newVisitors} new · ${t.returning} returning`, 'hot')}${tile('Players', t.players, 'played at least one duel')}${tile('Duels', t.duels)}${tile('New accounts', t.accounts)}${tile('Premium sold', t.premium, money(t.revenue), 'money')}${tile('Hit the daily limit', t.limitHits, `used all ${FREE_DAILY_DUELS} free duels`)}</div>
<div class="two" style="margin-top:10px"><div class="c"><div class="l" style="margin-bottom:6px">Duels per hour (Romania time)</div>${bars(t.hours.map((h) => ({ label: `${String(h.h).padStart(2, '0')}:00`, v: h.duels })), '#ff6973')}</div>
<div class="c"><div class="l" style="margin-bottom:6px">Games played today</div>${list(t.games, '#ffb0a3')}</div></div>
<div class="c" style="margin-top:10px"><div class="l" style="margin-bottom:6px">Most active players today</div>${t.top.length ? `<table>${t.top.map((p) => `<tr><td>${esc(p.nickname)}</td><td>${p.played} duels</td><td>${p.wins} wins</td></tr>`).join('')}</table>` : '<div class="muted">No duels yet today.</div>'}</div>

<h2>Players</h2><div class="g">
${tile('Played today', s.active.dau)}${tile('Played 7 days', s.active.wau, `visited: ${s.active.seen7}`)}${tile('Played 30 days', s.active.mau, `visited: ${s.active.seen30}`)}${tile('Day 1 return', pct(s.retention.d1), `${s.retention.d1.returned} of ${s.retention.d1.cohort}`)}${tile('Day 7 return', pct(s.retention.d7), `${s.retention.d7.returned} of ${s.retention.d7.cohort}`)}${tile('Day 30 return', pct(s.retention.d30), `${s.retention.d30.returned} of ${s.retention.d30.cohort}`)}</div>

<h2>All time</h2><div class="g">
${tile('Players', s.totals.users)}${tile('Accounts', s.totals.registered, `${s.totals.users ? Math.round((100 * s.totals.registered) / s.totals.users) : 0}% of players`)}${tile('Premium', s.totals.premium, `${money(s.totals.revenue)} · ${s.totals.refunds} refunds`, 'money')}${tile('Duels', s.totals.duels)}${tile('Rounds recorded', s.totals.rounds)}${tile('Duels per player', s.totals.avgDuelsPerPlayer)}${tile('Never played', s.totals.neverPlayed)}${tile('Forfeits', s.totals.forfeits)}</div>

<h2>Last 30 days</h2><div class="two">
<div class="c"><div class="l" style="margin-bottom:6px">Players per day</div>${bars(s.days.map((d) => ({ label: d.day, v: d.active })), '#00b9be')}</div>
<div class="c"><div class="l" style="margin-bottom:6px">New players per day</div>${bars(s.days.map((d) => ({ label: d.day, v: d.newPlayers })), '#15788c')}</div>
<div class="c"><div class="l" style="margin-bottom:6px">Duels per day</div>${bars(s.days.map((d) => ({ label: d.day, v: d.duels })), '#ff6973')}</div>
<div class="c"><div class="l" style="margin-bottom:6px">Premium revenue per day</div>${bars(s.days.map((d) => ({ label: d.day, v: d.revenue })), '#46425e', money)}</div>
<div class="c"><div class="l" style="margin-bottom:6px">Games played (30 days)</div>${list(s.topics as Record<string, number>, '#ffb0a3')}</div>
<div class="c"><div class="l" style="margin-bottom:6px">Opponents</div>${['human', 'ghost', 'bot'].map((k) => `<div class="row"><span>${k}</span><div class="bar" style="width:${Math.round(((opp[k] ?? 0) / oppTotal) * 60)}%;background:#15788c"></div><span class="muted">${opp[k] ?? 0}</span></div>`).join('')}</div>
</div>
<p class="muted">Raw data: <a href="/admin/stats.json">/admin/stats.json</a></p>
</main></body></html>`;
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
  app.get('/admin', guard, (_req, res) => res.type('html').send(page(computeStats())));
  app.get('/admin/stats.json', guard, (_req, res) => res.json(computeStats()));
}
