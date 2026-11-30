// Browser script for /admin (served as /admin/app.js). Plain ES module, no build step.
import * as THREE from '/admin/vendor/three.module.js';

const $ = (s) => document.querySelector(s);
const C = { mint: 0x5ef2c7, pink: 0xff5fa2, amber: 0xffc56b, land: 0x4a5190, violet: 0x8b7bff };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (v, d = 0) => Number(v || 0).toLocaleString('ro-RO', { maximumFractionDigits: d, minimumFractionDigits: d });

// ------------------------------------------------------------------ number tweening
const shown = new WeakMap();
function tween(el, to, fmt) {
  const from = shown.get(el) ?? 0;
  shown.set(el, to);
  if (from === to) return void (el.textContent = fmt(to));
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 1100);
    el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - k, 4)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ------------------------------------------------------------------ globe
const canvas = $('#globe');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 0, 5.2);
const world = new THREE.Group();
world.rotation.x = 0.35;
scene.add(world);

const R = 1.35;
const toVec = (lat, lon, r = R) => {
  const phi = ((90 - lat) * Math.PI) / 180;
  const th = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
};

// dark core + atmosphere rim (fresnel)
world.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.995, 64, 64), new THREE.MeshBasicMaterial({ color: 0x0b0d1c })));
const rim = new THREE.Mesh(
  new THREE.SphereGeometry(R * 1.18, 64, 64),
  new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { c: { value: new THREE.Color(C.violet) } },
    vertexShader: 'varying vec3 n; varying vec3 v; void main(){ n = normalize(normalMatrix*normal); vec4 p = modelViewMatrix*vec4(position,1.); v = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'uniform vec3 c; varying vec3 n; varying vec3 v; void main(){ float f = pow(clamp(-dot(n, v), 0., 1.), 2.5); gl_FragColor = vec4(c, f*.55); }',
  }),
);
scene.add(rim);

// soft round sprite for points
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,.9)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const sprite = dotTexture();

let landPts = null;
const people = { 0: null, 1: null, 2: null };
let intro = 0;
let ready = false; // the intro starts once the globe data is in

function pointsFrom(list, color, size, r) {
  const pos = new Float32Array(list.length * 3);
  list.forEach(([lat, lon], i) => toVec(lat, lon, r).toArray(pos, i * 3));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color, size, map: sprite, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: 0 });
  return new THREE.Points(g, m);
}

async function loadGlobe() {
  try {
    const d = await (await fetch('/admin/globe.json', { cache: 'no-store' })).json();
    if (!landPts) {
      const l = [];
      for (let i = 0; i < d.land.length; i += 2) l.push([d.land[i], d.land[i + 1]]);
      landPts = pointsFrom(l, C.land, 0.042, R);
      landPts.material.blending = THREE.NormalBlending;
      world.add(landPts);
      ready = performance.now();
    }
    const groups = { 0: [], 1: [], 2: [] };
    // tiny jitter so people in one spot spread a little
    for (const [lat, lon, s] of d.people) groups[s].push([lat, lon]);
    for (const s of [0, 1, 2]) {
      if (people[s]) { world.remove(people[s]); people[s].geometry.dispose(); }
      people[s] = pointsFrom(groups[s], s === 2 ? C.pink : s === 1 ? C.amber : C.mint, s === 2 ? 0.13 : 0.09, R * 1.006);
      people[s].material.opacity = intro >= 1 ? 1 : 0;
      world.add(people[s]);
    }
    $('#dotsN').textContent = `${num(d.people.length)} puncte = câte un om (IP), pus la întâmplare în țara lui`;
  } catch {}
}

// drag to spin, auto-rotate otherwise
let vel = 0.0016, dragging = false, lastX = 0, lastY = 0, idle = 0;
canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  world.rotation.y += dx * 0.006;
  world.rotation.x = Math.max(-1.2, Math.min(1.2, world.rotation.x + dy * 0.004));
  vel = dx * 0.0008;
  idle = 0;
});
canvas.addEventListener('pointerup', () => (dragging = false));
canvas.addEventListener('pointercancel', () => (dragging = false));

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep the globe a bit to the right on wide screens, centred on phones
  camera.setViewOffset(w, h, w > 820 ? -w * 0.12 : 0, w > 820 ? 0 : -h * 0.06, w, h);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (!ready) world.scale.setScalar(0.7), rim.scale.setScalar(0.7);
  else if (intro < 1) {
    intro = Math.min(1, (t - ready) / 1600);
    const e = 1 - Math.pow(1 - intro, 3);
    world.scale.setScalar(0.7 + 0.3 * e);
    rim.scale.setScalar(0.7 + 0.3 * e);
    if (landPts) landPts.material.opacity = e * 0.9;
    for (const s of [0, 1, 2]) if (people[s]) people[s].material.opacity = Math.max(0, (intro - 0.4) / 0.6);
  }
  if (!dragging) {
    idle += dt;
    vel += (0.0016 - vel) * Math.min(1, dt * (idle > 1.5 ? 1.2 : 0.4));
    world.rotation.y += vel;
  }
  if (people[2]) people[2].material.size = 0.1 + 0.05 * Math.sin(t / 260);
  if (people[1]) people[1].material.opacity = intro >= 1 ? 0.75 + 0.25 * Math.sin(t / 700) : people[1].material.opacity;
  renderer.render(scene, camera);
});

// ------------------------------------------------------------------ sections
const money = (v) => '$' + num(v, 2);
const p = (v) => num(v, 1) + '%';
const STAT = (key, label, explain, opts = {}) => ({ key, label, explain, ...opts });
const SECTIONS = [
  ['Acum', [
    STAT('live.people', 'oameni online', 'IP-uri diferite conectate în secunda asta', { c: 'pink' }),
    STAT('live.accounts', 'profiluri conectate', 'conturi + guest cu tab deschis (un om poate avea doar unul)'),
    STAT('live.inDuel', 'în meci', 'jucători care joacă un duel chiar acum', { c: 'pink' }),
    STAT('live.searching', 'caută adversar', 'au apăsat Play și așteaptă (max 15 s, apoi bot)', { c: 'amber' }),
    STAT('live.duels', 'meciuri în curs', 'dueluri care rulează acum, contra oricui'),
    STAT('live.peak24', 'vârf 24 h', 'cei mai mulți conectați deodată în ultimele 24 h (de la ultimul deploy)'),
  ]],
  ['Azi', [
    STAT('today.people', 'oameni', 'IP-uri diferite care au intrat azi (ora României)', { c: 'mint' }),
    STAT('today.newPeople', 'oameni noi', 'au intrat azi pentru prima dată', { c: 'amber' }),
    STAT('today.returning', 'reveniți', 'au mai fost și înainte de azi'),
    STAT('today.vsYesterday', 'ieri', 'oameni diferiți ieri, ca să compari'),
    STAT('today.visits', 'intrări', 'toate conectările, cu reconectări și refresh-uri'),
    STAT('today.visitsPer', 'intrări / om', 'de câte ori a intrat în medie fiecare om azi', { f: (v) => num(v, 1) }),
    STAT('today.countries', 'țări', 'din câte țări diferite au intrat azi'),
    STAT('today.players', 'au jucat', 'oameni (profiluri) care au jucat cel puțin un meci azi', { c: 'mint' }),
    STAT('today.playRate', 'joacă din cei care intră', 'cât la sută din vizitatorii de azi au jucat', { f: p }),
    STAT('today.duels', 'meciuri', 'dueluri jucate azi, contra oricui'),
    STAT('today.duelsPer', 'meciuri / jucător', 'câte meciuri a jucat în medie un jucător azi', { f: (v) => num(v, 1) }),
    STAT('today.accounts', 'conturi noi', 'și-au făcut cont cu parolă azi'),
    STAT('today.limitHits', 'au atins limita', `au folosit toate meciurile gratuite pe azi`, { c: 'amber' }),
    STAT('today.premium', 'Premium vândute', 'plăți reușite azi', { c: 'violet' }),
    STAT('today.revenue', 'încasat azi', 'bani din Premium azi (înainte de comisionul Stripe)', { c: 'violet', f: money }),
  ]],
  ['De la început', [
    STAT('ever.people', 'oameni diferiți', 'IP-uri unice de când numărăm (un IP = un om)', { c: 'mint' }),
    STAT('ever.visits', 'intrări în total', 'toate conectările, cu reconectări'),
    STAT('ever.visitsPer', 'intrări / om', 'de câte ori vine în medie un om', { f: (v) => num(v, 1) }),
    STAT('ever.multiDay', 'au revenit altă zi', 'oameni văzuți în cel puțin 2 zile diferite'),
    STAT('ever.people7', 'oameni 7 zile', 'IP-uri diferite în ultima săptămână'),
    STAT('ever.people30', 'oameni 30 de zile', 'IP-uri diferite în ultima lună'),
    STAT('ever.countries', 'țări', 'din câte țări a venit cineva vreodată'),
    STAT('ever.users', 'profiluri', 'toate profilurile de joc, inclusiv guest'),
    STAT('ever.accounts', 'conturi', 'profiluri cu nume și parolă'),
    STAT('ever.accountRate', 'își fac cont', 'cât la sută din profiluri au cont', { f: p }),
    STAT('ever.players', 'au jucat', 'profiluri care au jucat cel puțin un meci'),
    STAT('ever.neverPlayed', 'n-au jucat', 'profiluri care n-au terminat niciun meci'),
  ]],
  ['Joc', [
    STAT('ever.duels', 'meciuri', 'toate duelurile terminate', { c: 'mint' }),
    STAT('ever.pvp', 'om contra om', 'meciuri între doi oameni reali, live'),
    STAT('ever.pvpRate', 'meciuri cu oameni', 'cât la sută din meciuri au fost contra unui om', { f: p }),
    STAT('ever.rounds', 'runde', 'runde jucate și salvate (pentru fantome)'),
    STAT('ever.avgDuels', 'meciuri / jucător', 'câte meciuri joacă în medie un jucător', { f: (v) => num(v, 1) }),
    STAT('ever.avgRoundSec', 'secunde / rundă', 'cât durează în medie o rundă', { f: (v) => num(v, 1) }),
    STAT('ever.winRate', 'victorii oameni', 'cât la sută din meciuri le câștigă oamenii (vs boți/fantome)', { f: p }),
    STAT('ever.forfeits', 'abandonuri', 'meciuri părăsite înainte de final'),
  ]],
  ['Fidelitate', [
    STAT('ever.dau', 'jucători 24 h', 'au jucat în ultimele 24 de ore', { c: 'mint' }),
    STAT('ever.wau', 'jucători 7 zile', 'au jucat în ultima săptămână'),
    STAT('ever.mau', 'jucători 30 zile', 'au jucat în ultima lună'),
    STAT('ever.stickiness', 'lipiciozitate', 'jucători zilnici / lunari: peste 20% e foarte bine', { f: p }),
    STAT('ever.d1.pct', 'revin după o zi', 'din profilurile vechi de 1+ zi, câți au mai jucat după prima zi', { f: p }),
    STAT('ever.d7.pct', 'revin după 7 zile', 'au mai jucat la 7+ zile după ce au intrat prima dată', { f: p }),
    STAT('ever.d30.pct', 'revin după 30 zile', 'au mai jucat la 30+ zile după prima intrare', { f: p }),
    STAT('ever.returning', 'oameni care revin', 'IP-uri văzute din nou la peste 12 h după prima vizită', { f: p }),
  ]],
  ['Bani', [
    STAT('ever.premium', 'Premium', 'conturi care au cumpărat Premium', { c: 'violet' }),
    STAT('ever.revenue', 'încasat total', 'toate plățile reușite, înainte de comision', { c: 'violet', f: money }),
    STAT('ever.premiumRate', 'cumpără', 'cât la sută din conturi au luat Premium', { f: p }),
    STAT('ever.refunds', 'rambursări', 'plăți returnate'),
  ]],
];
const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);

function buildSections() {
  const root = $('#sections');
  let html = '';
  for (const [title, stats] of SECTIONS) {
    html += `<h2>${title}</h2><div class="grid">` + stats.map((s) =>
      `<div class="s"><div class="v ${s.c ?? ''}" data-s="${s.key}">0</div><div class="k">${s.label}</div><div class="e">${s.explain}</div></div>`).join('') + '</div>';
  }
  html += `<h2>Pe zile · 30 de zile</h2><div class="charts">
    ${chart('people', 'Oameni pe zi', 'IP-uri diferite în fiecare zi')}
    ${chart('newPeople', 'Oameni noi pe zi', 'prima vizită în ziua aia')}
    ${chart('duels', 'Meciuri pe zi', 'dueluri terminate în fiecare zi')}
    ${chart('money', 'Încasări pe zi', 'bani din Premium, în dolari')}
    <div class="ch"><div class="k">Meciuri azi, pe ore</div><div class="e">ora României · bara albă = ora asta</div><div class="bars" id="c-hours"></div><div class="axis"><span>00</span><span>12</span><span>23</span></div></div>
    <div class="ch"><div class="k">Online, ultimele 24 h</div><div class="e">câți erau conectați, un punct pe minut</div><svg class="spark" id="spark" viewBox="0 0 300 86" preserveAspectRatio="none"></svg></div>
  </div>
  <h2>Țări</h2><div class="rows" id="countries"></div>
  <h2>Jocuri</h2><div class="rows"><div><div class="ch"><div class="k">Azi</div><div class="e">de câte ori s-a jucat fiecare joc azi</div></div><div id="g-today"></div></div><div><div class="ch"><div class="k">30 de zile</div><div class="e">cele mai jucate jocuri</div></div><div id="g-30"></div></div></div>
  <h2>Adversari</h2><div class="rows" id="opp"></div>
  <h2>Jucători</h2><div class="rows"><div><div class="ch"><div class="k">Cei mai activi azi</div><div class="e">meciuri jucate · victorii</div></div><div id="top-today"></div></div><div><div class="ch"><div class="k">Cel mai mare rating</div><div class="e">ratingul general</div></div><div id="top-rating"></div></div></div>
  <h2>Pe site acum</h2><div class="who" id="who"></div>`;
  root.innerHTML = html;
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold: 0.15 });
  document.querySelectorAll('.s, .bars').forEach((el, i) => { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
}
function chart(id, k, e) {
  return `<div class="ch"><div class="k">${k}</div><div class="e">${e}</div><div class="bars" id="c-${id}"></div><div class="axis"><span id="a-${id}"></span><span>azi</span></div></div>`;
}
function bars(el, values, color, labels, fmt = (v) => num(v)) {
  const max = Math.max(1, ...values);
  if (el.children.length !== values.length) el.innerHTML = values.map(() => '<i></i>').join('');
  [...el.children].forEach((b, i) => {
    b.style.height = Math.max(2, (values[i] / max) * 100) + '%';
    b.style.background = color(i);
    b.dataset.t = `${labels[i]}: ${fmt(values[i])}`;
    b.style.transitionDelay = i * 15 + 'ms';
  });
}
function rows(el, list, color, total) {
  const max = Math.max(1, ...list.map((x) => x.v));
  el.innerHTML = list.length
    ? list.map((x) => `<div class="r"><span class="nm">${esc(x.k)}${x.now ? ` <span class="now">· ${x.now} acum</span>` : ''}</span><span class="tr"><i style="background:${color}" data-w="${(x.v / max) * 100}"></i></span><span class="ct">${x.label ?? num(x.v)}</span></div>`).join('')
    : '<div class="r"><span class="nm" style="color:var(--mute)">Încă nimic</span></div>';
  requestAnimationFrame(() => el.querySelectorAll('.tr i').forEach((i) => (i.style.width = i.dataset.w + '%')));
}

const statusTxt = { duel: 'în meci', searching: 'caută', room: 'cameră', home: '' };
function render(s) {
  document.querySelectorAll('[data-k]').forEach((el) => tween(el, Number(get(s, el.dataset.k)) || 0, (v) => num(v)));
  for (const [, stats] of SECTIONS) for (const st of stats) {
    const el = document.querySelector(`[data-s="${st.key}"]`);
    if (el) tween(el, Number(get(s, st.key)) || 0, st.f ?? ((v) => num(v)));
  }
  const modes = Object.entries(s.live.modes).map(([k, v]) => `${v} ${k}`).join(', ');
  $('#livesub').textContent = `${s.live.inDuel} în meci · ${s.live.searching} caută` + (modes ? ` · ${modes}` : '');
  $('#side').innerHTML = `azi<b>${num(s.today.people)}</b><br>de la început<b>${num(s.ever.people)}</b><br>țări<b>${num(s.ever.countries)}</b><br>meciuri azi<b>${num(s.today.duels)}</b>`;

  const L = s.days.keys.map((d) => d.slice(8) + '.' + d.slice(5, 7));
  const last = (c) => (i) => (i === L.length - 1 ? '#ffffff' : c);
  bars($('#c-people'), s.days.people, last('#5ef2c7'), L);
  bars($('#c-newPeople'), s.days.newPeople, last('#ffc56b'), L);
  bars($('#c-duels'), s.days.duels, last('#ff5fa2'), L);
  bars($('#c-money'), s.days.money, last('#8b7bff'), L, money);
  for (const id of ['people', 'newPeople', 'duels', 'money']) $('#a-' + id).textContent = L[0];
  const hourNow = Number(new Date().toLocaleString('en-GB', { timeZone: 'Europe/Bucharest', hour: '2-digit', hour12: false })) % 24;
  bars($('#c-hours'), s.hours, (i) => (i === hourNow ? '#ffffff' : '#ff5fa2'), s.hours.map((_, i) => String(i).padStart(2, '0') + ':00'));

  const h = s.history;
  if (h.length > 1) {
    const hm = Math.max(1, ...h);
    const pts = h.map((v, i) => ((i / (h.length - 1)) * 300).toFixed(1) + ',' + (82 - (v / hm) * 76).toFixed(1)).join(' ');
    $('#spark').innerHTML = `<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ef2c7" stop-opacity=".35"/><stop offset="1" stop-color="#5ef2c7" stop-opacity="0"/></linearGradient></defs><polygon points="0,86 ${pts} 300,86" fill="url(#sg)"/><polyline points="${pts}" fill="none" stroke="#5ef2c7" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  } else $('#spark').innerHTML = '<text x="0" y="46" font-size="11" fill="#6f7394">Se adună, un punct pe minut…</text>';

  rows($('#countries'), s.countries.slice(0, 30).map((c) => ({ k: c.name, v: c.people, now: c.now, label: `${num(c.people)} <span style="color:var(--mute);font-weight:400">· ${num(c.visits)} intrări</span>` })), '#5ef2c7');
  rows($('#g-today'), s.games.today.map((g) => ({ k: g.k, v: g.v })), '#ff5fa2');
  rows($('#g-30'), s.games.d30.map((g) => ({ k: g.k, v: g.v })), '#8b7bff');
  const ot = s.opponents.human + s.opponents.ghost + s.opponents.bot || 1;
  rows($('#opp'), [
    { k: 'om live', v: s.opponents.human, label: p((100 * s.opponents.human) / ot) },
    { k: 'fantomă (runde reale înregistrate)', v: s.opponents.ghost, label: p((100 * s.opponents.ghost) / ot) },
    { k: 'bot', v: s.opponents.bot, label: p((100 * s.opponents.bot) / ot) },
  ], '#ffc56b');
  rows($('#top-today'), s.top.today.map((t) => ({ k: t.name, v: t.played, label: `${t.played} · ${t.wins}` })), '#5ef2c7');
  rows($('#top-rating'), s.top.rating.map((t) => ({ k: t.name, v: t.rating, label: num(t.rating) })), '#8b7bff');

  $('#who').innerHTML = s.online.map((u) => `<span class="chip ${u.status}">${esc(u.name)}${statusTxt[u.status] ? ' · ' + statusTxt[u.status] : ''}${u.premium ? '<b>PRO</b>' : ''}</span>`).join('') || '<span style="color:var(--mute)">Nimeni acum.</span>';
  $('#note').textContent = (s.since ? `Oamenii (IP) se numără de pe ${new Date(s.since).toLocaleDateString('ro-RO')}. ` : '') + 'Se actualizează singur la 5 secunde.';
}

async function load() {
  try {
    const r = await fetch('/admin/stats.json', { cache: 'no-store' });
    if (r.status === 401) return location.reload();
    render(await r.json());
  } catch {}
}
buildSections();
load();
loadGlobe();
setInterval(load, 5000);
setInterval(loadGlobe, 30000);
setInterval(() => ($('#clock').textContent = new Date().toLocaleTimeString('ro-RO')), 1000);
