/**
 * Private stats dashboard at /admin (login form, password = ADMIN_TOKEN; Basic auth also works).
 * People are counted by IP (salted hash, see visitors.ts): "people" = distinct IPs,
 * "visits" = every connection, reconnects included. The page polls /admin/stats.json every 5 s
 * through /admin/app.js (a same-origin script, so the CSP stays strict). Days are Romania days.
 */
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import express from 'express';
import { geoNaturalEarth1, geoPath, geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import { db } from './db';
import { liveGameState, liveVisitors, onlineHistory, onlineUserIds } from './socket';
import { roDay } from './visitors';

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

/** Local midnight in Romania as a timestamp. */
function roMidnight(now: number): number {
  const day = roDay(now);
  for (let h = -3; h <= 3; h++) {
    const t = Date.parse(`${day}T00:00:00Z`) - h * 3_600_000;
    if (roDay(t) === day && roDay(t - 1) !== day) return t;
  }
  return Date.parse(`${day}T00:00:00Z`) - 2 * 3_600_000;
}

export function computeStats(now = Date.now()) {
  const today = roDay(now);
  const midnight = roMidnight(now);
  const live = liveGameState();
  const visitorsNow = liveVisitors();

  const ids = onlineUserIds().slice(0, 200);
  const status = { duel: 0, searching: 1, room: 2, home: 3 } as const;
  const online = ids.length
    ? q<{ id: number; nickname: string; is_guest: number; premium: number }>(
        `SELECT id, nickname, is_guest, premium FROM users WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids,
      )
        .map((u) => ({ name: u.nickname, guest: !!u.is_guest, premium: !!u.premium, status: live?.status(u.id) ?? 'home' }))
        .sort((a, b) => status[a.status] - status[b.status] || a.name.localeCompare(b.name))
    : [];

  const countries = q<{ country: string; people: number }>(
    'SELECT country, COUNT(*) AS people FROM visitors GROUP BY country ORDER BY people DESC',
  ).map((c) => ({ code: c.country, name: countryName(c.country), people: c.people, now: visitorsNow.countries[c.country] ?? 0 }));

  const days: { day: string; people: number }[] = [];
  const perDay = new Map(q<{ day: string; people: number }>(
    'SELECT day, COUNT(*) AS people FROM visitor_days WHERE day >= ? GROUP BY day', roDay(now - 29 * DAY),
  ).map((r) => [r.day, r.people]));
  for (let i = 29; i >= 0; i--) {
    const d = roDay(now - i * DAY);
    if (!days.some((x) => x.day === d)) days.push({ day: d, people: perDay.get(d) ?? 0 });
  }

  return {
    at: now,
    now: {
      people: visitorsNow.people,
      tabs: online.length,
      inDuel: live?.playersInDuels ?? 0,
      searching: live?.searching ?? 0,
      duels: live?.duels ?? 0,
    },
    today: {
      people: n('SELECT COUNT(*) AS n FROM visitor_days WHERE day = ?', today),
      newPeople: n('SELECT COUNT(*) AS n FROM visitors WHERE first_seen >= ?', midnight),
      visits: n('SELECT SUM(visits) AS n FROM visitor_days WHERE day = ?', today),
      duels: n('SELECT COUNT(*) AS n FROM duels WHERE created_at >= ?', midnight),
      players: n(`SELECT COUNT(DISTINCT p.user_id) AS n FROM duel_players p JOIN duels d ON d.id = p.duel_id WHERE p.kind = 'human' AND d.created_at >= ?`, midnight),
    },
    ever: {
      people: n('SELECT COUNT(*) AS n FROM visitors'),
      visits: n('SELECT SUM(visits) AS n FROM visitors'),
      countries: countries.filter((c) => c.code !== '??').length,
      accounts: n('SELECT COUNT(*) AS n FROM users WHERE is_guest = 0'),
      duels: n('SELECT COUNT(*) AS n FROM duels'),
      premium: n('SELECT COUNT(*) AS n FROM users WHERE premium = 1'),
      revenue: n("SELECT SUM(total_cents) AS n FROM purchases WHERE status = 'paid'") / 100,
      since: n('SELECT MIN(first_seen) AS n FROM visitors') || null,
    },
    countries,
    days,
    history: onlineHistory().slice(-24 * 60).map((h) => h.n),
    online,
  };
}

// ---------------------------------------------------------------- world map (built once)
let mapSvg: string | null = null;
function worldMap(): string {
  if (mapSvg) return mapSvg;
  const topo = require('world-atlas/countries-110m.json') as Topology;
  const fc = feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection;
  fc.features = fc.features.filter((f) => f.id !== '010'); // no Antarctica
  const proj = geoNaturalEarth1().fitSize([960, 470], fc);
  const path = geoPath(proj);
  const parts: string[] = [];
  const dots: string[] = [];
  for (const f of fc.features) {
    const code = isoCountries.numericToAlpha2(String(f.id ?? '')) ?? '';
    const d = path(f);
    if (!d) continue;
    parts.push(`<path data-c="${code}" d="${d.replace(/(\.\d)\d+/g, '$1')}"><title>${countryName(code || '??')}</title></path>`);
    const [x, y] = proj(geoCentroid(f)) ?? [0, 0];
    if (code) dots.push(`<circle class="ping" data-p="${code}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>`);
  }
  mapSvg = `<svg class="map" viewBox="0 0 960 470" role="img" aria-label="Harta vizitatorilor">${parts.join('')}${dots.join('')}</svg>`;
  return mapSvg;
}

// ---------------------------------------------------------------- page
const CSS = `
:root{--ink:#46425e;--teal:#15788c;--aqua:#00b9be;--cream:#ffeecc;--peach:#ffb0a3;--coral:#ff6973;--mute:#8c88a0}
*{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--ink);font:15px/1.45 Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:980px;margin:0 auto;padding:40px 20px 64px}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:36px}
.brand{font-weight:800;letter-spacing:-.02em}.clock{color:var(--mute);font-size:13px;font-variant-numeric:tabular-nums}
.hero{display:flex;align-items:flex-end;gap:18px;flex-wrap:wrap;margin-bottom:44px}
.hero .big{font-size:clamp(72px,16vw,132px);font-weight:800;line-height:.85;letter-spacing:-.05em;font-variant-numeric:tabular-nums}
.hero .cap{padding-bottom:10px}.hero .cap b{display:block;font-size:18px}.hero .cap span{color:var(--mute);font-size:14px}
.live{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--coral);margin-right:8px;animation:pulse 1.6s infinite}
@keyframes pulse{0%{box-shadow:0 0 0 0 rgba(255,105,115,.55)}100%{box-shadow:0 0 0 12px rgba(255,105,115,0)}}
.label{font-size:12px;text-transform:uppercase;letter-spacing:.12em;color:var(--mute);margin:0 0 14px}
.row{display:grid;grid-template-columns:repeat(2,1fr);gap:28px 20px;margin-bottom:48px}@media(min-width:720px){.row{grid-template-columns:repeat(4,1fr)}.row.six{grid-template-columns:repeat(3,1fr)}}
.stat .v{font-size:34px;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1}
.stat .k{color:var(--mute);font-size:13px;margin-top:6px}
.fade{opacity:0;transform:translateY(10px);animation:in .7s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes in{to{opacity:1;transform:none}}
.map{width:100%;height:auto;display:block}.map path{fill:#f3dfb8;stroke:var(--cream);stroke-width:.6;transition:fill .8s}
.map path:hover{fill:var(--peach)}
.map .ping{fill:var(--coral);opacity:0;transform-box:fill-box;transform-origin:center}
.map .ping.on{opacity:1;animation:ping 1.8s infinite}
@keyframes ping{0%{transform:scale(.6);opacity:1}100%{transform:scale(2.6);opacity:0}}
.mapwrap{margin:0 -8px 18px}
.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:6px 24px;margin-bottom:48px}
.li{display:flex;align-items:center;gap:10px;font-size:14px;padding:6px 0;border-bottom:1px solid #f0dcb4}
.li .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.li .ct{font-weight:700;font-variant-numeric:tabular-nums}
.li .now{color:var(--coral);font-size:12px;font-weight:700}
.bars{display:flex;align-items:flex-end;gap:4px;height:90px;margin-bottom:6px}
.bars i{flex:1;background:var(--aqua);border-radius:4px 4px 2px 2px;min-height:2px;transform-origin:bottom;animation:grow .9s cubic-bezier(.2,.8,.2,1) backwards;transition:height .6s}
.bars i:last-child{background:var(--teal)}
@keyframes grow{from{transform:scaleY(0)}}
.axis{display:flex;justify-content:space-between;color:var(--mute);font-size:12px;margin-bottom:48px}
.spark{width:100%;height:70px;display:block;margin-bottom:48px}
.who{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:48px}
.chip{border-radius:99px;padding:6px 12px;font-size:13px;background:#fff6e2;animation:in .5s forwards;opacity:0}
.chip.duel{background:var(--coral);color:#fff}.chip.searching{background:var(--peach)}.chip.room{background:#cdeeee}
.chip b{font-size:10px;margin-left:6px;opacity:.8}
.muted{color:var(--mute);font-size:14px}
.split{display:grid;grid-template-columns:1fr;gap:0 40px}@media(min-width:820px){.split{grid-template-columns:1fr 1fr}}
`;

function page(): string {
  return `<!doctype html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>1v1game · statistici</title><style>${CSS}</style></head><body><main>
<div class="top fade"><div class="brand">1v1game</div><div class="clock" id="clock"></div></div>

<section class="hero fade"><div class="big" data-k="now.people">0</div>
<div class="cap"><b><span class="live"></span>oameni online acum</b><span id="nowsub"></span></div></section>

<p class="label fade">Azi</p>
<div class="row fade" style="animation-delay:.08s">
<div class="stat"><div class="v" data-k="today.people">0</div><div class="k">oameni diferiți</div></div>
<div class="stat"><div class="v" data-k="today.newPeople">0</div><div class="k">noi azi</div></div>
<div class="stat"><div class="v" data-k="today.visits">0</div><div class="k">intrări (cu reconectări)</div></div>
<div class="stat"><div class="v" data-k="today.duels">0</div><div class="k">meciuri</div></div>
</div>

<p class="label fade">De la început</p>
<div class="row six fade" style="animation-delay:.16s">
<div class="stat"><div class="v" data-k="ever.people">0</div><div class="k">oameni diferiți (IP)</div></div>
<div class="stat"><div class="v" data-k="ever.visits">0</div><div class="k">intrări în total</div></div>
<div class="stat"><div class="v" data-k="ever.countries">0</div><div class="k">țări</div></div>
<div class="stat"><div class="v" data-k="ever.duels">0</div><div class="k">meciuri</div></div>
<div class="stat"><div class="v" data-k="ever.accounts">0</div><div class="k">conturi</div></div>
<div class="stat"><div class="v" data-k="ever.revenue" data-money="1">0</div><div class="k" id="premsub">Premium</div></div>
</div>

<p class="label fade">Hartă</p>
<div class="mapwrap fade" style="animation-delay:.24s">${worldMap()}</div>
<div class="list" id="countries"></div>

<div class="split">
<div><p class="label">Oameni pe zi · 30 de zile</p><div class="bars" id="days"></div><div class="axis"><span id="d0"></span><span>azi</span></div></div>
<div><p class="label">Online · ultimele 24 h</p><svg class="spark" id="spark" viewBox="0 0 300 70" preserveAspectRatio="none"></svg></div>
</div>

<p class="label">Cine e pe site acum</p><div class="who" id="who"></div>
<p class="muted" id="since"></p>
</main><script src="/admin/app.js"></script></body></html>`;
}

/** Same-origin script: polls the stats and animates the changes. */
const APP_JS = `(() => {
const $ = (s) => document.querySelector(s);
const fmt = (v, money) => money ? '$' + v.toFixed(2) : Math.round(v).toLocaleString('ro-RO');
const get = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
const shown = new Map();
function tween(el, to) {
  const money = !!el.dataset.money;
  const from = shown.get(el) ?? 0;
  shown.set(el, to);
  if (from === to) { el.textContent = fmt(to, money); return; }
  const t0 = performance.now(), dur = 900;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(from + (to - from) * e, money);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const statusTxt = { duel: 'în meci', searching: 'caută', room: 'cameră', home: '' };
let first = true;
function render(s) {
  document.querySelectorAll('[data-k]').forEach((el) => tween(el, Number(get(s, el.dataset.k)) || 0));
  $('#nowsub').textContent = s.now.inDuel + ' în meci · ' + s.now.searching + ' caută · ' + s.now.duels + ' meciuri în curs';
  $('#premsub').textContent = 'încasat · ' + s.ever.premium + ' Premium';
  // map: shade by people ever, ping where someone is online now
  const max = Math.max(1, ...s.countries.map((c) => c.people));
  const by = new Map(s.countries.map((c) => [c.code, c]));
  document.querySelectorAll('.map path').forEach((p) => {
    const c = by.get(p.dataset.c);
    if (!c) { p.style.fill = ''; return; }
    const k = 0.25 + 0.75 * Math.sqrt(c.people / max);
    p.style.fill = 'rgba(21,120,140,' + k.toFixed(2) + ')';
    p.querySelector('title').textContent = c.name + ': ' + c.people + (c.now ? ' (' + c.now + ' acum)' : '');
  });
  document.querySelectorAll('.map .ping').forEach((d) => d.classList.toggle('on', !!(by.get(d.dataset.p)?.now)));
  $('#countries').innerHTML = s.countries.slice(0, 24).map((c) =>
    '<div class="li"><span class="nm">' + esc(c.name) + '</span>' + (c.now ? '<span class="now">' + c.now + ' acum</span>' : '') + '<span class="ct">' + c.people + '</span></div>').join('')
    || '<div class="muted">Încă nu sunt date: se adună de la primul vizitator.</div>';
  // days
  const dm = Math.max(1, ...s.days.map((d) => d.people));
  const bars = $('#days');
  if (first || bars.children.length !== s.days.length) {
    bars.innerHTML = s.days.map((d, i) => '<i style="animation-delay:' + (i * 18) + 'ms" title="' + d.day + ': ' + d.people + '"></i>').join('');
  }
  [...bars.children].forEach((b, i) => { b.style.height = Math.max(2, (s.days[i].people / dm) * 100) + '%'; b.title = s.days[i].day + ': ' + s.days[i].people; });
  $('#d0').textContent = s.days[0]?.day.slice(5) ?? '';
  // 24 h sparkline
  const h = s.history;
  if (h.length > 1) {
    const hm = Math.max(1, ...h);
    const pts = h.map((v, i) => (i / (h.length - 1) * 300).toFixed(1) + ',' + (66 - v / hm * 60).toFixed(1)).join(' ');
    $('#spark').innerHTML = '<polygon points="0,70 ' + pts + ' 300,70" fill="#00b9be" fill-opacity=".18"/><polyline points="' + pts + '" fill="none" stroke="#15788c" stroke-width="2" vector-effect="non-scaling-stroke"/>';
  } else $('#spark').innerHTML = '<text x="0" y="40" font-size="12" fill="#8c88a0">Se adună (un punct pe minut)…</text>';
  // who is online
  $('#who').innerHTML = s.online.map((u, i) => '<span class="chip ' + u.status + '" style="animation-delay:' + (first ? i * 25 : 0) + 'ms">' + esc(u.name) +
    (statusTxt[u.status] ? ' · ' + statusTxt[u.status] : '') + (u.premium ? '<b>PRO</b>' : '') + '</span>').join('') || '<span class="muted">Nimeni acum.</span>';
  $('#since').textContent = s.ever.since ? 'Oamenii (IP) se numără de pe ' + new Date(s.ever.since).toLocaleDateString('ro-RO') + '.' : '';
  first = false;
}
async function load() {
  try {
    const r = await fetch('/admin/stats.json', { cache: 'no-store' });
    if (r.status === 401) return location.reload();
    render(await r.json());
  } catch {}
}
setInterval(() => { $('#clock').textContent = new Date().toLocaleTimeString('ro-RO'); }, 1000);
load();
setInterval(load, 5000);
})();`;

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
  app.get('/admin', guard, (_req, res) => res.type('html').send(page()));
  app.get('/admin/app.js', guard, (_req, res) => res.type('application/javascript').send(APP_JS));
  app.get('/admin/stats.json', guard, (_req, res) => res.json(computeStats()));
}
