// Browser script for /admin (served as /admin/app.js). Plain ES module, no build step.
import * as THREE from '/admin/vendor/three.module.js';

const $ = (s) => document.querySelector(s);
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

// ------------------------------------------------------------------ globe (satellite)
const canvas = $('#globe');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 0, 4.6);
const world = new THREE.Group();
world.rotation.x = 0.3;
world.rotation.y = -1.9; // Europe facing us at the start
scene.add(world);

const R = 1.35;
const toVec = (lat, lon, r = R) => {
  const phi = ((90 - lat) * Math.PI) / 180;
  const th = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
};

// NASA Blue Marble (public domain), served with CORS by unpkg.
const EARTH = 'https://unpkg.com/three-globe@2.31.0/example/img/earth-blue-marble.jpg';
const earthMat = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 8, specular: 0x223344 });
world.add(new THREE.Mesh(new THREE.SphereGeometry(R, 96, 96), earthMat));
scene.add(new THREE.AmbientLight(0xffffff, 2.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(-3, 2, 4);
scene.add(sun);

// soft blue atmosphere around the edge
const rim = new THREE.Mesh(
  new THREE.SphereGeometry(R * 1.12, 64, 64),
  new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, depthWrite: false,
    uniforms: { c: { value: new THREE.Color(0x6fb6ff) } },
    vertexShader: 'varying vec3 n; varying vec3 v; void main(){ n = normalize(normalMatrix*normal); vec4 p = modelViewMatrix*vec4(position,1.); v = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'uniform vec3 c; varying vec3 n; varying vec3 v; void main(){ float f = pow(clamp(-dot(n, v), 0., 1.), 3.); gl_FragColor = vec4(c, f*.7); }',
  }),
);
scene.add(rim);

function radial(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const whiteDot = radial([[0, 'rgba(255,255,255,1)'], [0.32, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
const redDot = radial([[0, 'rgba(255,40,40,1)'], [0.32, 'rgba(255,40,40,1)'], [0.45, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']]);
const soft = radial([[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);

// 2 = online now (red), 1 = here in the last 48 h (white)
const layers = { white: null, red: null, halo: null };
let intro = 0;
let ready = 0;

function pointsFrom(list, size, map, color = 0xffffff) {
  const pos = new Float32Array(list.length * 3);
  list.forEach(([lat, lon], i) => toVec(lat, lon, R * 1.004).toArray(pos, i * 3));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size, map, color, transparent: true, depthWrite: false, sizeAttenuation: true, opacity: 0 }));
}

async function loadGlobe() {
  try {
    const d = await (await fetch('/admin/globe.json', { cache: 'no-store' })).json();
    const g1 = [], g2 = [];
    for (const [lat, lon, s] of d.people) (s === 2 ? g2 : s === 1 ? g1 : []).push([lat, lon]);
    for (const k of Object.keys(layers)) if (layers[k]) { world.remove(layers[k]); layers[k].geometry.dispose(); }
    layers.white = pointsFrom(g1, 0.075, whiteDot);
    layers.halo = pointsFrom(g2, 0.3, soft, 0xff2a2a);
    layers.red = pointsFrom(g2, 0.095, redDot);
    world.add(layers.white, layers.halo, layers.red);
    countryStats = d.stats ?? {};
    drawOverlay();
    $('#dotsN').textContent = 'dă hover pe o țară';
  } catch {}
}

new THREE.TextureLoader().load(EARTH, (tex) => {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  earthMat.map = tex;
  earthMat.needsUpdate = true;
  ready = performance.now();
}, undefined, () => (ready = performance.now()));

// drag to spin, auto-rotate otherwise
let vel = 0.0012, dragging = false, lastX = 0, lastY = 0, idle = 0;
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

// ------------------------------------------------------------------ countries: coloured areas + hover
// An equirectangular canvas laid over the globe: red = someone online now, white = someone in the
// last 48 h. A second, hidden canvas paints each country in its own colour so hover can tell which
// country is under the pointer.
const OW = 4096, OH = 2048;
const overlay = document.createElement('canvas');
overlay.width = OW; overlay.height = OH;
const octx = overlay.getContext('2d');
const pick = document.createElement('canvas');
pick.width = 2048; pick.height = 1024;
const pctx = pick.getContext('2d', { willReadFrequently: true });
const overlayTex = new THREE.CanvasTexture(overlay);
overlayTex.colorSpace = THREE.SRGBColorSpace;
overlayTex.anisotropy = 8;
const overlayMesh = new THREE.Mesh(
  new THREE.SphereGeometry(R * 1.002, 96, 96),
  new THREE.MeshBasicMaterial({ map: overlayTex, transparent: true, depthWrite: false }),
);
world.add(overlayMesh);

let shapes = [];
let countryStats = {};
let hovered = '';
const byId = new Map();

function tracePath(ctx, rings, w, h) {
  ctx.beginPath();
  for (const r of rings) {
    for (let i = 0; i < r.length; i += 2) {
      const x = ((r[i] + 180) / 360) * w, y = ((90 - r[i + 1]) / 180) * h;
      if (i === 0 || Math.abs(r[i] - r[i - 2]) > 180) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
}

function drawOverlay() {
  octx.clearRect(0, 0, OW, OH);
  const max = Math.max(1, ...Object.values(countryStats).map((s) => s.ever || 0));
  for (const c of shapes) {
    const st = countryStats[c.code];
    const ever = st?.ever || 0, live = st?.now > 0, hov = c.code === hovered;
    if (!ever && !live && !hov) continue;
    tracePath(octx, c.rings, OW, OH);
    octx.lineJoin = 'round';
    if (ever) {
      // heat: log scale so one big country doesn't wash out the rest
      const t = max > 1 ? Math.log(1 + ever) / Math.log(1 + max) : 1;
      octx.fillStyle = heat(t, hov ? 0.85 : 0.68);
      octx.fill('evenodd');
    } else {
      octx.fillStyle = 'rgba(255,255,255,.3)';
      octx.fill('evenodd');
    }
    if (live) {
      octx.lineWidth = hov ? 9 : 7;
      octx.strokeStyle = 'rgba(255,40,40,.35)';
      octx.stroke();
      octx.lineWidth = hov ? 3.5 : 2.6;
      octx.strokeStyle = '#ff2a2a';
      octx.stroke();
    } else {
      octx.lineWidth = hov ? 3.5 : 1.4;
      octx.strokeStyle = hov ? '#fff' : 'rgba(255,255,255,.7)';
      octx.stroke();
    }
  }
  overlayTex.needsUpdate = true;
}

const HEAT = [[255, 243, 176], [253, 186, 116], [249, 115, 22], [194, 65, 12], [124, 45, 18]];
function heat(t, a) {
  const x = Math.min(1, Math.max(0, t)) * (HEAT.length - 1), i = Math.min(HEAT.length - 2, Math.floor(x)), f = x - i;
  const c = HEAT[i].map((v, k) => Math.round(v + (HEAT[i + 1][k] - v) * f));
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

function drawPick() {
  pctx.clearRect(0, 0, 2048, 1024);
  shapes.forEach((c, i) => {
    const id = i + 1;
    byId.set(id, c);
    tracePath(pctx, c.rings, 2048, 1024);
    pctx.fillStyle = `rgb(${id & 255},${(id >> 8) & 255},1)`;
    pctx.fill('evenodd');
  });
}

async function loadShapes() {
  try {
    shapes = await (await fetch('/admin/shapes.json')).json();
    drawPick();
    drawOverlay();
  } catch {}
}

// tooltip
const tip = document.createElement('div');
tip.style.cssText = 'position:fixed;z-index:10;pointer-events:none;background:#14151a;color:#fff;border-radius:12px;padding:10px 12px;font-size:12.5px;line-height:1.5;box-shadow:0 12px 30px -12px rgba(0,0,0,.45);opacity:0;transform:translateY(4px);transition:opacity .15s,transform .15s;min-width:150px';
document.body.appendChild(tip);

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function countryAt(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(overlayMesh, false)[0];
  if (!hit?.uv) return null;
  const px = pctx.getImageData(Math.floor(hit.uv.x * 2047), Math.floor((1 - hit.uv.y) * 1023), 1, 1).data;
  if (px[2] !== 1 || px[3] < 255) return null; // ocean or an anti-aliased edge
  return byId.get(px[0] + (px[1] << 8)) ?? null;
}
canvas.addEventListener('pointermove', (e) => {
  if (dragging || e.pointerType === 'touch') return;
  const c = countryAt(e);
  const code = c?.code ?? '';
  if (code !== hovered) { hovered = code; drawOverlay(); }
  canvas.style.cursor = c ? 'pointer' : 'grab';
  if (!c) { tip.style.opacity = '0'; return; }
  const st = countryStats[c.code] ?? { now: 0, h48: 0, ever: 0 };
  tip.innerHTML = `<b style="font-size:14px">${esc(c.name)}</b><br>`
    + `<span style="color:#ff6b6b">●</span> ${num(st.now)} online acum<br>`
    + `<span style="color:#fff">●</span> ${num(st.h48)} în ultimele 48 h<br>`
    + `<span style="color:#8a8d99">${num(st.ever)} oameni de la început</span>`;
  tip.style.left = Math.min(innerWidth - 190, e.clientX + 16) + 'px';
  tip.style.top = e.clientY + 16 + 'px';
  tip.style.opacity = '1';
  tip.style.transform = 'none';
});
canvas.addEventListener('pointerleave', () => { tip.style.opacity = '0'; if (hovered) { hovered = ''; drawOverlay(); } });
// tap on phones: show the country for a moment
canvas.addEventListener('click', (e) => {
  if (e.pointerType !== 'touch' && matchMedia('(hover:hover)').matches) return;
  const c = countryAt(e);
  hovered = c?.code ?? '';
  drawOverlay();
});


function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // a full-screen globe: closer on phones so it fills the width
  // globe diameter = 74% of the shorter side
  camera.position.z = (R / ((w < 760 ? 0.94 : 0.74) * Math.tan((17.5 * Math.PI) / 180))) * Math.max(1, h / w);
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (!ready) world.scale.setScalar(0.8), rim.scale.setScalar(0.8);
  else if (intro < 1) {
    intro = Math.min(1, (t - ready) / 1600);
    const e = 1 - Math.pow(1 - intro, 3);
    world.scale.setScalar(0.8 + 0.2 * e);
    rim.scale.setScalar(0.8 + 0.2 * e);
  }
  const fade = Math.max(0, (intro - 0.4) / 0.6);
  if (layers.white) layers.white.material.opacity = fade * 0.95;
  if (layers.red) layers.red.material.opacity = fade;
  if (layers.halo) {
    const k = (t % 1600) / 1600; // expanding red ping
    layers.halo.material.size = 0.12 + 0.38 * k;
    layers.halo.material.opacity = fade * 0.75 * (1 - k);
  }
  if (!dragging && !hovered) {
    idle += dt;
    vel += (0.0012 - vel) * Math.min(1, dt * (idle > 1.5 ? 1.2 : 0.4));
    world.rotation.y += vel;
  }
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

const PANEL_INFO = {
  'Acum': 'ce se întâmplă în secunda asta',
  'Azi': 'de la miezul nopții, ora României',
  'De la început': 'oameni = IP-uri diferite',
  'Joc': 'toate meciurile terminate',
  'Fidelitate': 'câți se întorc',
  'Bani': 'Premium prin Stripe',
};
let trendKey = 'people';
const TRENDS = [
  ['people', 'Oameni', '#10b981'],
  ['newPeople', 'Noi', '#f59e0b'],
  ['duels', 'Meciuri', '#ef4444'],
  ['money', 'Încasări', '#6366f1'],
];
let lastStats = null;

function buildSections() {
  $('#kpis').innerHTML = [
    ['live.people', 'Online acum', '#ef4444', '●'],
    ['today.people', 'Oameni azi', '#10b981', '↗'],
    ['today.duels', 'Meciuri azi', '#f59e0b', '⚔'],
    ['ever.revenue', 'Încasat total', '#6366f1', '$'],
  ].map(([k, label, c, ic]) => `<div class="kpi"><div class="lab"><span class="ico" style="background:${c}">${ic}</span>${label}</div>
    <div class="val" data-kpi="${k}">0</div><div class="sub" id="sub-${k.replace('.', '-')}"></div><svg id="sp-${k.replace('.', '-')}" viewBox="0 0 300 54" preserveAspectRatio="none"></svg></div>`).join('');

  let html = '';
  const ordered = [...SECTIONS].sort((x, y) => (y[0] === 'Azi') - (x[0] === 'Azi'));
  for (const [title, stats] of ordered) {
    const wide = title === 'Azi' ? ' wide' : '';
    html += `<section class="panel${wide}"><div class="ph"><h3>${title}</h3><span>${PANEL_INFO[title] ?? ''}</span></div><div class="pgrid">` + stats.map((st) =>
      `<div class="st"><div class="v ${st.c ?? ''}" data-s="${st.key}">0</div><div class="k">${st.label}</div><div class="e">${st.explain}</div></div>`).join('') + '</div></section>';
  }
  html += `<section class="panel wide"><div class="ph"><h3>Tendințe · 30 de zile</h3><span id="trend-hint">trece cu mouse-ul peste bare</span></div>
    <div class="tabs">${TRENDS.map(([k, l]) => `<button class="tab${k === trendKey ? ' on' : ''}" data-trend="${k}">${l}</button>`).join('')}</div>
    <div class="pbody"><div class="bigbars" id="c-trend"></div><div class="axis"><span id="a-trend"></span><span>azi</span></div></div></section>
  <section class="panel"><div class="ph"><h3>Meciuri azi, pe ore</h3><span>ora României · negru = ora asta</span></div><div class="pbody"><div class="bars" id="c-hours"></div><div class="axis"><span>00</span><span>12</span><span>23</span></div></div></section>
  <section class="panel"><div class="ph"><h3>Online, ultimele 24 h</h3><span>un punct pe minut</span></div><div class="pbody"><svg class="spark" id="spark" viewBox="0 0 300 86" preserveAspectRatio="none"></svg></div></section>
  <section class="panel wide"><div class="ph"><h3>Țări</h3><span>oameni · intrări</span></div><div class="pbody"><div id="countries"></div></div></section>
  <section class="panel"><div class="ph"><h3>Jocuri azi</h3><span>de câte ori s-a jucat</span></div><div class="pbody" id="g-today"></div></section>
  <section class="panel"><div class="ph"><h3>Jocuri, 30 de zile</h3><span>cele mai jucate</span></div><div class="pbody" id="g-30"></div></section>
  <section class="panel"><div class="ph"><h3>Cei mai activi azi</h3><span>meciuri · victorii</span></div><div class="pbody" id="top-today"></div></section>
  <section class="panel"><div class="ph"><h3>Cel mai mare rating</h3><span>rating general</span></div><div class="pbody" id="top-rating"></div></section>
  <section class="panel"><div class="ph"><h3>Adversari</h3><span>contra cui joacă oamenii</span></div><div class="pbody"><div id="opp"></div></div></section>
  <section class="panel"><div class="ph"><h3>Pe site acum</h3><span>cine și ce face</span></div><div class="pbody"><div class="who" id="who"></div></div></section>`;
  $('#sections').innerHTML = html;
  document.querySelectorAll('[data-trend]').forEach((btn) => btn.addEventListener('click', () => {
    trendKey = btn.dataset.trend;
    document.querySelectorAll('[data-trend]').forEach((x) => x.classList.toggle('on', x === btn));
    if (lastStats) drawTrend(lastStats);
  }));
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold: 0.08 });
  document.querySelectorAll('.panel, .bars').forEach((el, i) => { el.style.transitionDelay = (i % 2) * 80 + 'ms'; io.observe(el); });
}

function sparkPath(vals, color) {
  if (!vals || vals.length < 2) return '';
  const m = Math.max(1, ...vals);
  const pts = vals.map((v, i) => ((i / (vals.length - 1)) * 300).toFixed(1) + ',' + (50 - (v / m) * 44).toFixed(1)).join(' ');
  const id = 'g' + color.slice(1);
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><polygon points="0,54 ${pts} 300,54" fill="url(#${id})"/><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`;
}
function delta(now, before) {
  if (!before) return now ? '<b class="up">nou</b> față de ieri' : 'nimic ieri';
  const d = Math.round(((now - before) / before) * 100);
  return `<b class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d}%</b> față de ieri`;
}
function drawKpis(s) {
  document.querySelectorAll('[data-kpi]').forEach((el) => tween(el, Number(get(s, el.dataset.kpi)) || 0, el.dataset.kpi === 'ever.revenue' ? money : (v) => num(v)));
  const d = s.days;
  const yIdx = d.keys.length - 2;
  $('#sub-live-people').innerHTML = `${s.live.inDuel} în meci · vârf 24 h: ${num(s.live.peak24)}`;
  $('#sub-today-people').innerHTML = delta(s.today.people, d.people[yIdx]);
  $('#sub-today-duels').innerHTML = delta(s.today.duels, d.duels[yIdx]);
  $('#sub-ever-revenue').innerHTML = `${num(s.ever.premium)} Premium · azi ${money(s.today.revenue)}`;
  $('#sp-live-people').innerHTML = sparkPath(s.history.length > 1 ? s.history : [0, 0], '#ef4444');
  $('#sp-today-people').innerHTML = sparkPath(d.people, '#10b981');
  $('#sp-today-duels').innerHTML = sparkPath(d.duels, '#f59e0b');
  $('#sp-ever-revenue').innerHTML = sparkPath(d.money.reduce((acc, v, i) => (acc.push((acc[i - 1] ?? 0) + v), acc), []), '#6366f1');
}
function drawTrend(s) {
  const t = TRENDS.find((x) => x[0] === trendKey);
  const vals = s.days[trendKey];
  const L = s.days.keys.map((x) => x.slice(8) + '.' + x.slice(5, 7));
  const el = $('#c-trend');
  const max = Math.max(1, ...vals);
  if (el.children.length !== vals.length) el.innerHTML = vals.map(() => '<i></i>').join('');
  [...el.children].forEach((bar, i) => {
    bar.style.height = Math.max(2, (vals[i] / max) * 100) + '%';
    bar.style.background = i === vals.length - 1 ? '#14151a' : t[2];
    bar.dataset.t = `${L[i]}: ${trendKey === 'money' ? money(vals[i]) : num(vals[i])}`;
  });
  $('#a-trend').textContent = L[0];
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
const grown = new WeakSet();
function rows(el, list, color, total) {
  const first = !grown.has(el);
  grown.add(el);
  const max = Math.max(1, ...list.map((x) => x.v));
  el.innerHTML = list.length
    ? list.map((x) => `<div class="r"><span class="nm">${esc(x.k)}${x.now ? ` <span class="now">· ${x.now} acum</span>` : ''}</span><span class="tr"><i style="background:${color}${first ? '' : `;width:${(x.v / max) * 100}%;transition:none`}" data-w="${(x.v / max) * 100}"></i></span><span class="ct">${x.label ?? num(x.v)}</span></div>`).join('')
    : '<div class="r"><span class="nm" style="color:var(--mute)">Încă nimic</span></div>';
  if (first) requestAnimationFrame(() => el.querySelectorAll('.tr i').forEach((i) => (i.style.width = i.dataset.w + '%')));
}

const statusTxt = { duel: 'în meci', searching: 'caută', room: 'cameră', home: '' };
function render(s) {
  document.querySelectorAll('[data-k]').forEach((el) => tween(el, Number(get(s, el.dataset.k)) || 0, (v) => num(v)));
  for (const [, stats] of SECTIONS) for (const st of stats) {
    const el = document.querySelector(`[data-s="${st.key}"]`);
    if (el) tween(el, Number(get(s, st.key)) || 0, st.f ?? ((v) => num(v)));
  }
  // duels by opponent type (bots are never counted as people online)
  const MODE_TXT = { live: 'om vs om', bot: 'vs bot', ghost: 'vs fantomă', friend: 'cu prieteni', practice: 'antrenament vs bot', daily: 'provocarea zilei' };
  const modes = Object.entries(s.live.modes).map(([k, v]) => `${v} ${v === 1 ? 'meci' : 'meciuri'} ${MODE_TXT[k] ?? k}`).join(', ');
  $('#livesub').textContent = `${s.live.inDuel} oameni în meci · ${s.live.searching} caută` + (modes ? ` · ${modes}` : '');
  $('#side').innerHTML = [['oameni azi', s.today.people, '#ef4444'], ['de la început', s.ever.people, '#10b981'], ['țări', s.ever.countries, '#f97316'], ['meciuri azi', s.today.duels, '#0ea5e9'], ['încasat total', null, '#6366f1']]
    .map(([k, v, c]) => `<div class="it${v === null ? ' wide' : ''}" style="--c:${c}"><span>${k}</span><b>${v === null ? money(s.ever.revenue) : num(v)}</b></div>`).join('');
  $('#barLive').textContent = num(s.live.people);
  $('#barToday').innerHTML = `<b>${num(s.today.people)}</b> azi`;

  const L = s.days.keys.map((d) => d.slice(8) + '.' + d.slice(5, 7));
  const last = (c) => (i) => (i === L.length - 1 ? '#14151a' : c);
  lastStats = s;
  drawKpis(s);
  drawTrend(s);
  const hourNow = Number(new Date().toLocaleString('en-GB', { timeZone: 'Europe/Bucharest', hour: '2-digit', hour12: false })) % 24;
  bars($('#c-hours'), s.hours, (i) => (i === hourNow ? '#14151a' : '#ef4444'), s.hours.map((_, i) => String(i).padStart(2, '0') + ':00'));

  const h = s.history;
  if (h.length > 1) {
    const hm = Math.max(1, ...h);
    const pts = h.map((v, i) => ((i / (h.length - 1)) * 300).toFixed(1) + ',' + (82 - (v / hm) * 76).toFixed(1)).join(' ');
    $('#spark').innerHTML = `<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10b981" stop-opacity=".35"/><stop offset="1" stop-color="#10b981" stop-opacity="0"/></linearGradient></defs><polygon points="0,86 ${pts} 300,86" fill="url(#sg)"/><polyline points="${pts}" fill="none" stroke="#10b981" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  } else $('#spark').innerHTML = '<text x="0" y="46" font-size="11" fill="#8a8d99">Se adună, un punct pe minut…</text>';

  rows($('#countries'), s.countries.slice(0, 30).map((c) => ({ k: c.name, v: c.people, now: c.now, label: `${num(c.people)} <span style="color:var(--mute);font-weight:400">· ${num(c.visits)} intrări</span>` })), '#10b981');
  rows($('#g-today'), s.games.today.map((g) => ({ k: g.k, v: g.v })), '#ef4444');
  rows($('#g-30'), s.games.d30.map((g) => ({ k: g.k, v: g.v })), '#6366f1');
  const ot = s.opponents.human + s.opponents.ghost + s.opponents.bot || 1;
  rows($('#opp'), [
    { k: 'om live', v: s.opponents.human, label: p((100 * s.opponents.human) / ot) },
    { k: 'fantomă (runde reale înregistrate)', v: s.opponents.ghost, label: p((100 * s.opponents.ghost) / ot) },
    { k: 'bot', v: s.opponents.bot, label: p((100 * s.opponents.bot) / ot) },
  ], '#f59e0b');
  rows($('#top-today'), s.top.today.map((t) => ({ k: t.name, v: t.played, label: `${t.played} · ${t.wins}` })), '#10b981');
  rows($('#top-rating'), s.top.rating.map((t) => ({ k: t.name, v: t.rating, label: num(t.rating) })), '#6366f1');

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
loadShapes().then(loadGlobe);
setInterval(load, 5000);
setInterval(loadGlobe, 30000);
setInterval(() => ($('#clock').textContent = new Date().toLocaleTimeString('ro-RO')), 1000);
