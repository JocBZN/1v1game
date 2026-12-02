/**
 * Illustrated Premium page backgrounds (flat SVG scenes, drawn here as text so the client and the
 * server share them). Each is 1600×1000 and fills the screen with "slice"; the art sits mostly at
 * the sides, top and bottom because the app puts a light, see-through column behind its content.
 */

const W = 1600;
const H = 1000;

/** Tiny seeded random generator, so stars and snow land in the same places every time. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const r1 = (n: number) => Math.round(n * 10) / 10;

function svg(defs: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`;
}
const uri = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
/** CSS for the `background` shorthand: the scene, centered and covering, over a fallback color. */
const css = (s: string, fallback: string) => `${uri(s)} center / cover no-repeat, ${fallback}`;

function stars(seed: number, n: number, color: string, maxR = 2.2, area = { x: 0, y: 0, w: W, h: H }) {
  const rnd = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = area.x + rnd() * area.w, y = area.y + rnd() * area.h, r = 0.5 + rnd() * maxR;
    out += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${color}" opacity="${r1(0.35 + rnd() * 0.65)}"/>`;
  }
  return out;
}

function snow(seed: number, n: number, color = '#fff') {
  return stars(seed, n, color, 3.4);
}

function pine(x: number, y: number, s: number, green: string, snowy = false) {
  // y is the base of the trunk; s scales the tree (s=1 → 150px tall)
  const t = (dx: number, dy: number) => `${r1(x + dx * s)},${r1(y + dy * s)}`;
  let p = `<rect x="${r1(x - 7 * s)}" y="${r1(y - 18 * s)}" width="${r1(14 * s)}" height="${r1(18 * s)}" fill="#6b4a32"/>`;
  p += `<polygon points="${t(-55, -18)} ${t(0, -80)} ${t(55, -18)}" fill="${green}"/>`;
  p += `<polygon points="${t(-44, -55)} ${t(0, -118)} ${t(44, -55)}" fill="${green}"/>`;
  p += `<polygon points="${t(-32, -92)} ${t(0, -150)} ${t(32, -92)}" fill="${green}"/>`;
  if (snowy) {
    p += `<polygon points="${t(-16, -128)} ${t(0, -150)} ${t(16, -128)} ${t(6, -124)} ${t(0, -130)} ${t(-7, -123)}" fill="#fff"/>`;
    p += `<path d="M${t(-44, -55)} Q${t(-22, -66)} ${t(0, -58)} Q${t(22, -66)} ${t(44, -55)} L${t(30, -70)} L${t(-30, -70)}Z" fill="#fff" opacity=".9"/>`;
    p += `<path d="M${t(-55, -18)} Q${t(-26, -30)} ${t(0, -22)} Q${t(26, -30)} ${t(55, -18)} L${t(40, -34)} L${t(-40, -34)}Z" fill="#fff" opacity=".9"/>`;
  }
  return p;
}

// ---------------------------------------------------------------- medieval

function castle(x: number, base: number, s: number, flip = false) {
  const stone = '#8d8aa6', dark = '#6f6b8c', roof = '#b8434e';
  const g = (inner: string) => `<g transform="translate(${x} ${base}) scale(${flip ? -s : s} ${s})">${inner}</g>`;
  let c = '';
  // keep wall
  c += `<rect x="-160" y="-230" width="320" height="230" fill="${stone}"/>`;
  for (let i = 0; i < 8; i++) c += `<rect x="${-160 + i * 42}" y="-252" width="24" height="24" fill="${stone}"/>`;
  // towers
  for (const tx of [-200, 150]) {
    c += `<rect x="${tx}" y="-360" width="70" height="360" fill="${dark}"/>`;
    c += `<polygon points="${tx - 12},-360 ${tx + 35},-450 ${tx + 82},-360" fill="${roof}"/>`;
    c += `<line x1="${tx + 35}" y1="-450" x2="${tx + 35}" y2="-500" stroke="#4a4560" stroke-width="4"/>`;
    c += `<polygon points="${tx + 37},-500 ${tx + 80},-488 ${tx + 37},-476" fill="#f2c14e"/>`;
    c += `<rect x="${tx + 25}" y="-300" width="20" height="34" rx="10" fill="#3d3953"/>`;
    c += `<rect x="${tx + 25}" y="-180" width="20" height="34" rx="10" fill="#f6d27a"/>`;
  }
  // central tower
  c += `<rect x="-55" y="-420" width="110" height="200" fill="${stone}"/>`;
  c += `<polygon points="-72,-420 0,-540 72,-420" fill="${roof}"/>`;
  c += `<line x1="0" y1="-540" x2="0" y2="-600" stroke="#4a4560" stroke-width="5"/>`;
  c += `<polygon points="2,-600 62,-584 2,-568" fill="#3f6fd1"/>`;
  c += `<rect x="-16" y="-370" width="32" height="50" rx="16" fill="#f6d27a"/>`;
  // gate
  c += `<path d="M-50 0 V-90 A50 50 0 0 1 50 -90 V0Z" fill="#4a3426"/>`;
  for (let i = -40; i <= 40; i += 20) c += `<line x1="${i}" y1="-130" x2="${i}" y2="0" stroke="#2d2019" stroke-width="5"/>`;
  // stones
  for (let i = 0; i < 14; i++) c += `<rect x="${-150 + (i % 7) * 44 + (i > 6 ? 20 : 0)}" y="${i > 6 ? -60 : -150}" width="30" height="10" rx="3" fill="${dark}" opacity=".5"/>`;
  return g(c);
}

function banner(x: number, y: number, color: string, emblem: string) {
  return `<g transform="translate(${x} ${y})"><rect x="-4" y="-10" width="98" height="10" rx="5" fill="#7a5a3c"/>` +
    `<path d="M0 0 H90 V150 L45 125 L0 150Z" fill="${color}"/><path d="M8 8 H82 V138 L45 116 L8 138Z" fill="none" stroke="#f2c14e" stroke-width="3"/>` +
    `<text x="45" y="85" text-anchor="middle" font-size="46" font-family="serif" fill="#f2c14e">${emblem}</text></g>`;
}

const medieval = svg(
  `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b6fa8"/><stop offset=".55" stop-color="#f0b98a"/><stop offset="1" stop-color="#f7d9a8"/></linearGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
    `<circle cx="1330" cy="250" r="70" fill="#ffe7a8" opacity=".9"/>` +
    `<path d="M0 760 Q200 690 420 730 T860 720 T1280 700 T1600 730 V1000 H0Z" fill="#7f9b6a"/>` +
    `<path d="M0 820 Q260 780 520 810 T1060 800 T1600 790 V1000 H0Z" fill="#5f7d52"/>` +
    castle(260, 820, 0.95) +
    castle(1370, 810, 0.8, true) +
    banner(620, 40, '#b8434e', '♛') + banner(890, 40, '#3f6fd1', '⚜') +
    `<path d="M0 1000 V900 Q400 870 800 900 T1600 900 V1000Z" fill="#a08a6e"/>` +
    Array.from({ length: 22 }, (_, i) => `<rect x="${i * 76}" y="${915 + (i % 2) * 30}" width="60" height="24" rx="6" fill="#8a7559"/>`).join(''),
);

// ---------------------------------------------------------------- poker table

function chip(x: number, y: number, color: string) {
  return `<g transform="translate(${x} ${y})"><ellipse rx="34" ry="13" cy="8" fill="#0006"/><ellipse rx="34" ry="13" fill="${color}"/>` +
    `<ellipse rx="22" ry="8" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="6 6"/><ellipse rx="34" ry="13" fill="none" stroke="#0003" stroke-width="2"/></g>`;
}
function chipStack(x: number, y: number, color: string, n: number) {
  let s = '';
  for (let i = 0; i < n; i++) s += chip(x, y - i * 9, color);
  return s;
}
function card(x: number, y: number, rot: number, rank: string, suit: string, red: boolean) {
  const c = red ? '#d4344a' : '#26243a';
  return `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-58" y="-82" width="116" height="164" rx="12" fill="#0005" transform="translate(5 7)"/>` +
    `<rect x="-58" y="-82" width="116" height="164" rx="12" fill="#fffdf6" stroke="#d8d2c4" stroke-width="2"/>` +
    `<text x="-44" y="-50" font-size="28" font-weight="700" font-family="Georgia,serif" fill="${c}">${rank}</text>` +
    `<text x="0" y="22" text-anchor="middle" font-size="66" font-family="serif" fill="${c}">${suit}</text></g>`;
}

const poker = svg(
  `<radialGradient id="felt" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="#2f9a62"/><stop offset=".7" stop-color="#1c7449"/><stop offset="1" stop-color="#0f4f31"/></radialGradient>` +
    `<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4f2b"/><stop offset="1" stop-color="#5a3018"/></linearGradient>` +
    `<pattern id="suits" width="160" height="160" patternUnits="userSpaceOnUse"><text x="30" y="60" font-size="40" fill="#ffffff10">♠</text><text x="110" y="140" font-size="40" fill="#ffffff10">♥</text><text x="110" y="60" font-size="40" fill="#ffffff10">♦</text><text x="30" y="140" font-size="40" fill="#ffffff10">♣</text></pattern>`,
  `<rect width="${W}" height="${H}" fill="url(#wood)"/>` +
    `<rect x="60" y="60" width="${W - 120}" height="${H - 120}" rx="420" fill="#3d2112"/>` +
    `<rect x="78" y="78" width="${W - 156}" height="${H - 156}" rx="400" fill="url(#felt)"/>` +
    `<rect x="78" y="78" width="${W - 156}" height="${H - 156}" rx="400" fill="url(#suits)"/>` +
    `<rect x="190" y="190" width="${W - 380}" height="${H - 380}" rx="300" fill="none" stroke="#f2d27a55" stroke-width="4"/>` +
    card(250, 330, -14, 'A', '♠', false) + card(330, 345, 9, 'K', '♥', true) +
    card(1300, 660, 12, 'Q', '♦', true) + card(1385, 640, -8, 'J', '♣', false) +
    chipStack(230, 700, '#d4344a', 5) + chipStack(320, 760, '#2f5fc2', 3) + chipStack(150, 780, '#f2c14e', 4) +
    chipStack(1350, 300, '#26243a', 4) + chipStack(1445, 350, '#d4344a', 6) + chipStack(1260, 250, '#f2c14e', 2) +
    `<g transform="translate(1440 820) rotate(-20)"><rect x="-38" y="-38" width="76" height="76" rx="14" fill="#fffdf6"/><circle r="8" fill="#26243a"/><circle cx="-20" cy="-20" r="8" fill="#26243a"/><circle cx="20" cy="20" r="8" fill="#26243a"/></g>`,
);

// ---------------------------------------------------------------- royal red

function flourish(x: number, y: number, sx: number, sy: number) {
  return `<g transform="translate(${x} ${y}) scale(${sx} ${sy})" fill="none" stroke="#e9c46a" stroke-width="5" stroke-linecap="round">` +
    `<path d="M0 0 C80 0 120 40 120 100 C120 150 80 170 55 150 C35 134 45 105 70 108"/>` +
    `<path d="M0 0 C0 80 40 120 100 120 C150 120 170 80 150 55 C134 35 105 45 108 70"/>` +
    `<path d="M20 20 C90 30 100 60 130 40" opacity=".7"/><circle cx="12" cy="12" r="10" fill="#e9c46a"/>` +
    `<circle cx="160" cy="20" r="5" fill="#fff3d6" stroke="none"/><circle cx="20" cy="160" r="5" fill="#fff3d6" stroke="none"/></g>`;
}
function crown(x: number, y: number, s: number) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-60 30 L-70 -40 L-30 -5 L0 -55 L30 -5 L70 -40 L60 30Z" fill="#e9c46a" stroke="#b8862f" stroke-width="4"/>` +
    `<rect x="-62" y="28" width="124" height="20" rx="5" fill="#d9ad4f"/><circle cx="0" cy="-58" r="8" fill="#fff3d6"/><circle cx="-70" cy="-43" r="7" fill="#fff3d6"/><circle cx="70" cy="-43" r="7" fill="#fff3d6"/>` +
    `<circle cx="0" cy="38" r="7" fill="#c21d3a"/><circle cx="-35" cy="38" r="6" fill="#2f5fc2"/><circle cx="35" cy="38" r="6" fill="#2f5fc2"/></g>`;
}
function rose(x: number, y: number, s: number) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 40 Q-5 90 -20 140" stroke="#2e6b3f" stroke-width="7" fill="none"/>` +
    `<path d="M-8 90 Q-50 70 -60 95 Q-30 110 -8 90" fill="#3d8a52"/><path d="M8 75 Q50 55 62 80 Q30 95 8 75" fill="#3d8a52"/>` +
    `<circle r="42" fill="#c41e3e"/><circle cx="-4" cy="-3" r="31" fill="#e0314f"/><circle cx="2" cy="-6" r="20" fill="#c41e3e"/><circle cx="-1" cy="-8" r="10" fill="#a5122e"/>` +
    `<path d="M-30 -18 A34 34 0 0 1 22 -30 M28 -10 A30 30 0 0 1 -6 26 M-16 12 A18 18 0 0 1 -14 -20" stroke="#ff8197" stroke-width="4" fill="none" stroke-linecap="round"/></g>`;
}

const royal = svg(
  `<radialGradient id="rg" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="#c81d3c"/><stop offset=".6" stop-color="#8e0f27"/><stop offset="1" stop-color="#4f0614"/></radialGradient>` +
    `<pattern id="damask" width="120" height="120" patternUnits="userSpaceOnUse"><path d="M60 10 Q78 40 60 60 Q42 40 60 10Z M60 110 Q78 80 60 60 Q42 80 60 110Z M10 60 Q40 42 60 60 Q40 78 10 60Z M110 60 Q80 42 60 60 Q80 78 110 60Z" fill="#ffffff0d"/><circle cx="0" cy="0" r="6" fill="#e9c46a22"/><circle cx="120" cy="0" r="6" fill="#e9c46a22"/><circle cx="0" cy="120" r="6" fill="#e9c46a22"/><circle cx="120" cy="120" r="6" fill="#e9c46a22"/></pattern>`,
  `<rect width="${W}" height="${H}" fill="url(#rg)"/><rect width="${W}" height="${H}" fill="url(#damask)"/>` +
    `<rect x="36" y="36" width="${W - 72}" height="${H - 72}" fill="none" stroke="#e9c46a" stroke-width="6"/>` +
    `<rect x="52" y="52" width="${W - 104}" height="${H - 104}" fill="none" stroke="#e9c46a88" stroke-width="2"/>` +
    flourish(60, 60, 1.3, 1.3) + flourish(W - 60, 60, -1.3, 1.3) + flourish(60, H - 60, 1.3, -1.3) + flourish(W - 60, H - 60, -1.3, -1.3) +
    crown(260, 500, 1.4) + crown(1340, 500, 1.4) +
    rose(220, 760, 1) + rose(300, 820, 0.8) + rose(1380, 760, 1) + rose(1300, 820, 0.8) +
    Array.from({ length: 30 }, (_, i) => `<circle cx="${100 + i * 48.3}" cy="110" r="7" fill="#fff3d6" stroke="#e9c46a" stroke-width="2"/>`).join('') +
    stars(41, 40, '#ffe39a', 2.4),
);

// ---------------------------------------------------------------- space

const space = svg(
  `<linearGradient id="sp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#140f35"/><stop offset=".55" stop-color="#241a5c"/><stop offset="1" stop-color="#0b1a3d"/></linearGradient>` +
    `<radialGradient id="neb1"><stop offset="0" stop-color="#c04bd6" stop-opacity=".55"/><stop offset="1" stop-color="#c04bd6" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="neb2"><stop offset="0" stop-color="#2fc4d6" stop-opacity=".45"/><stop offset="1" stop-color="#2fc4d6" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="pl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb36b"/><stop offset="1" stop-color="#d9496a"/></linearGradient>` +
    `<linearGradient id="pl2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fe3ff"/><stop offset="1" stop-color="#3a64d6"/></linearGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#sp)"/>` +
    `<ellipse cx="300" cy="300" rx="420" ry="260" fill="url(#neb1)"/><ellipse cx="1300" cy="760" rx="460" ry="280" fill="url(#neb2)"/>` +
    stars(7, 260, '#fff', 2) + stars(9, 30, '#ffe7a8', 3) +
    // ringed planet
    `<g transform="translate(1310 260)"><ellipse rx="190" ry="44" fill="none" stroke="#ffd9a8" stroke-width="14" opacity=".55" transform="rotate(-18)"/>` +
    `<circle r="120" fill="url(#pl)"/><path d="M-110 -30 Q0 -10 112 -50" stroke="#ffffff33" stroke-width="16" fill="none"/><path d="M-118 30 Q0 50 116 10" stroke="#00000022" stroke-width="18" fill="none"/>` +
    `<path d="M-180 60 A190 44 -18 0 0 175 -60" fill="none" stroke="#ffd9a8" stroke-width="14" opacity=".9" transform="rotate(0)"/></g>` +
    // small planet and moon
    `<circle cx="240" cy="760" r="80" fill="url(#pl2)"/><circle cx="215" cy="735" r="16" fill="#ffffff33"/><circle cx="270" cy="790" r="10" fill="#00000022"/>` +
    `<circle cx="420" cy="180" r="34" fill="#e8e4f5"/><circle cx="410" cy="172" r="7" fill="#c9c3e0"/><circle cx="432" cy="192" r="5" fill="#c9c3e0"/>` +
    // rocket
    `<g transform="translate(1420 760) rotate(35)"><path d="M0 -90 Q36 -40 30 40 H-30 Q-36 -40 0 -90Z" fill="#f5f2ff"/><circle cy="-20" r="14" fill="#3a64d6" stroke="#9aa6d6" stroke-width="5"/>` +
    `<path d="M-30 10 L-55 60 L-30 45Z M30 10 L55 60 L30 45Z" fill="#ff6b6b"/><path d="M-18 40 Q0 110 18 40Z" fill="#ffb347"/><path d="M-9 40 Q0 80 9 40Z" fill="#fff1a8"/></g>` +
    // shooting star
    `<path d="M620 110 L820 40" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/><circle cx="820" cy="40" r="5" fill="#fff"/>`,
);

// ---------------------------------------------------------------- cozy cabin

const cabin = svg(
  `<linearGradient id="win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f2a5a"/><stop offset="1" stop-color="#3d4f8f"/></linearGradient>` +
    `<radialGradient id="glow" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#ffb347" stop-opacity=".55"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>`,
  `<rect width="${W}" height="${H}" fill="#9a6440"/>` +
    Array.from({ length: 14 }, (_, i) => `<rect x="0" y="${i * 72}" width="${W}" height="70" fill="${i % 2 ? '#a86d45' : '#93603d'}"/><line x1="0" y1="${i * 72 + 70}" x2="${W}" y2="${i * 72 + 70}" stroke="#6e4428" stroke-width="3"/>` +
      `<circle cx="${(i * 377) % W}" cy="${i * 72 + 35}" r="6" fill="#7a4c2e" opacity=".6"/>`).join('') +
    // window with a snowy night
    `<g transform="translate(150 170)"><rect x="-14" y="-14" width="328" height="388" rx="10" fill="#5a3820"/><rect width="300" height="360" fill="url(#win)"/>` +
    stars(3, 20, '#fff', 1.8, { x: 0, y: 0, w: 300, h: 200 }) +
    `<circle cx="225" cy="70" r="28" fill="#fff3c4"/><path d="M0 260 Q80 220 150 250 T300 240 V360 H0Z" fill="#e9f1ff"/>` +
    pine(70, 300, 0.7, '#2e5e4e', true) + pine(230, 310, 0.55, '#2e5e4e', true) +
    `<rect x="143" width="14" height="360" fill="#5a3820"/><rect y="173" width="300" height="14" fill="#5a3820"/>` +
    `<rect x="-30" y="370" width="360" height="26" rx="6" fill="#6e4428"/><circle cx="40" cy="352" r="18" fill="#d9463e"/><rect x="34" y="320" width="12" height="20" fill="#3d8a52"/></g>` +
    // fireplace
    `<g transform="translate(1200 420)"><rect x="-40" y="-30" width="380" height="40" rx="8" fill="#6e4428"/>` +
    `<rect x="0" y="10" width="300" height="420" fill="#8d8aa6"/>` +
    Array.from({ length: 12 }, (_, i) => `<rect x="${(i % 4) * 75 + (Math.floor(i / 4) % 2 ? 0 : 20)}" y="${30 + Math.floor(i / 4) * 40}" width="55" height="28" rx="5" fill="#a19eb8"/>`).join('') +
    `<path d="M50 430 V230 A100 100 0 0 1 250 230 V430Z" fill="#2b1d17"/><ellipse cx="150" cy="330" rx="140" ry="120" fill="url(#glow)"/>` +
    `<rect x="85" y="400" width="130" height="18" rx="8" fill="#6b4a32"/><rect x="100" y="388" width="100" height="16" rx="8" fill="#7d5639" transform="rotate(-8 150 396)"/>` +
    `<path d="M110 400 Q100 340 135 300 Q130 345 150 350 Q150 300 175 270 Q170 330 195 345 Q205 375 190 400Z" fill="#ff8a3d"/>` +
    `<path d="M128 400 Q125 360 148 335 Q148 368 162 372 Q172 352 178 348 Q185 380 172 400Z" fill="#ffd166"/>` +
    `<rect x="40" y="-90" width="30" height="60" rx="6" fill="#f3e6c8"/><path d="M55 -90 Q50 -110 58 -118 Q62 -104 55 -90" fill="#ffb347"/>` +
    `<rect x="230" y="-80" width="70" height="50" rx="6" fill="#3d8a52"/><path d="M265 -80 Q240 -120 265 -140 Q290 -120 265 -80" fill="#4fa868"/></g>` +
    // string lights
    `<path d="M0 40 Q200 110 400 50 T800 50 T1200 50 T1600 40" fill="none" stroke="#3d2618" stroke-width="3"/>` +
    Array.from({ length: 16 }, (_, i) => { const x = 50 + i * 100; const y = 45 + 34 * Math.abs(Math.sin((x / 400) * Math.PI)); return `<circle cx="${x}" cy="${r1(y + 14)}" r="16" fill="#ffd166" opacity=".25"/><circle cx="${x}" cy="${r1(y + 14)}" r="8" fill="${['#ffd166', '#ff8a5c', '#ffe9a8'][i % 3]}"/>`; }).join('') +
    // rug
    `<ellipse cx="800" cy="990" rx="700" ry="120" fill="#b8434e"/><ellipse cx="800" cy="990" rx="620" ry="90" fill="none" stroke="#f2c14e" stroke-width="8" stroke-dasharray="26 14"/>`,
);

// ---------------------------------------------------------------- winter

const winter = svg(
  `<linearGradient id="ws" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9cdf0"/><stop offset="1" stop-color="#e6f2fc"/></linearGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#ws)"/>` +
    `<circle cx="1250" cy="170" r="60" fill="#fffaf0" opacity=".9"/>` +
    `<path d="M0 640 L220 330 L330 470 L520 260 L760 600 L960 380 L1140 560 L1330 300 L1600 620 V1000 H0Z" fill="#8fb1d6"/>` +
    `<path d="M220 330 L260 386 L235 372 L205 400 L180 386Z M520 260 L575 338 L540 322 L505 352 L470 330Z M960 380 L1005 444 L975 430 L945 452 L920 436Z M1330 300 L1390 384 L1350 366 L1312 396 L1280 372Z" fill="#fff"/>` +
    `<path d="M0 760 Q300 660 640 740 T1250 720 T1600 700 V1000 H0Z" fill="#f4f8ff"/>` +
    pine(120, 820, 1.2, '#2f6b5a', true) + pine(260, 790, 0.9, '#3a7a66', true) + pine(400, 830, 0.7, '#2f6b5a', true) +
    pine(1260, 810, 1.1, '#2f6b5a', true) + pine(1420, 840, 1.35, '#3a7a66', true) + pine(1540, 800, 0.8, '#2f6b5a', true) +
    `<path d="M0 900 Q400 850 800 890 T1600 880 V1000 H0Z" fill="#fff"/>` +
    // snowman
    `<g transform="translate(1100 870)"><circle r="56" fill="#fff" stroke="#d6e4f5" stroke-width="3"/><circle cy="-80" r="40" fill="#fff" stroke="#d6e4f5" stroke-width="3"/>` +
    `<circle cx="-13" cy="-88" r="4" fill="#2b2d42"/><circle cx="13" cy="-88" r="4" fill="#2b2d42"/><path d="M0 -78 L30 -72 L0 -70Z" fill="#ff8c42"/>` +
    `<rect x="-34" y="-128" width="68" height="10" rx="3" fill="#2b2d42"/><rect x="-22" y="-160" width="44" height="34" rx="4" fill="#2b2d42"/>` +
    `<path d="M-38 -48 Q0 -34 38 -48 L42 -36 Q0 -22 -42 -36Z" fill="#d9463e"/><path d="M26 -40 L36 0 L22 0Z" fill="#d9463e"/></g>` +
    snow(13, 180),
);

// ---------------------------------------------------------------- christmas

function ornament(x: number, y: number, c: string, r = 13) {
  return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="${c}"/><circle cx="${r1(x - r / 3)}" cy="${r1(y - r / 3)}" r="${r / 3.2}" fill="#ffffff88"/>`;
}
function gift(x: number, y: number, w: number, h: number, c: string, ribbon: string) {
  return `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" rx="6" fill="${c}"/><rect x="${-w / 2 - 6}" y="${-h - 6}" width="${w + 12}" height="24" rx="6" fill="${c}" stroke="#0002" stroke-width="2"/>` +
    `<rect x="-9" y="${-h - 6}" width="18" height="${h + 6}" fill="${ribbon}"/><path d="M0 ${-h - 6} C-40 ${-h - 50} -50 ${-h - 10} 0 ${-h - 6} C50 ${-h - 10} 40 ${-h - 50} 0 ${-h - 6}Z" fill="${ribbon}"/></g>`;
}
function xmasTree(x: number, base: number, s: number) {
  let t = `<g transform="translate(${x} ${base}) scale(${s})"><rect x="-22" y="-60" width="44" height="60" fill="#6b4a32"/>`;
  t += `<polygon points="-190,-60 0,-260 190,-60" fill="#1f7a4d"/><polygon points="-150,-200 0,-380 150,-200" fill="#23895a"/><polygon points="-110,-330 0,-480 110,-330" fill="#2a9a66"/>`;
  t += `<path d="M-160 -100 Q0 -50 150 -130" stroke="#f2c14e" stroke-width="7" fill="none"/><path d="M-120 -240 Q0 -190 120 -260" stroke="#f2c14e" stroke-width="7" fill="none"/><path d="M-80 -360 Q0 -330 80 -380" stroke="#f2c14e" stroke-width="6" fill="none"/>`;
  const balls: [number, number, string][] = [[-120, -90, '#d9463e'], [-40, -80, '#3f6fd1'], [60, -105, '#f2c14e'], [130, -80, '#d9463e'], [-90, -230, '#f2c14e'], [10, -220, '#d9463e'], [90, -240, '#3f6fd1'], [-50, -350, '#3f6fd1'], [40, -360, '#d9463e'], [-10, -420, '#f2c14e']];
  for (const [bx, by, c] of balls) t += ornament(bx, by, c, 15);
  t += `<path d="M0 -540 L14 -505 L52 -505 L22 -482 L33 -446 L0 -468 L-33 -446 L-22 -482 L-52 -505 L-14 -505Z" fill="#ffd24d" stroke="#e9a91f" stroke-width="3"/></g>`;
  return t;
}

const christmas = svg(
  `<linearGradient id="xs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2f5e"/><stop offset="1" stop-color="#3b4f8c"/></linearGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#xs)"/>` + stars(23, 70, '#fff', 1.6, { x: 0, y: 0, w: W, h: 500 }) +
    `<circle cx="1180" cy="150" r="54" fill="#fff6d6"/>` +
    `<path d="M0 780 Q400 700 800 760 T1600 740 V1000 H0Z" fill="#eef4ff"/>` +
    // house with lit windows on the right
    `<g transform="translate(1370 800)"><rect x="-150" y="-190" width="300" height="190" fill="#b8434e"/><polygon points="-180,-180 0,-320 180,-180" fill="#4a3426"/>` +
    `<path d="M-185 -178 L0 -322 L185 -178" fill="none" stroke="#fff" stroke-width="14" stroke-linejoin="round"/>` +
    `<rect x="-110" y="-140" width="60" height="60" fill="#ffd166"/><rect x="50" y="-140" width="60" height="60" fill="#ffd166"/><rect x="-28" y="-100" width="56" height="100" fill="#5a3820"/>` +
    `<circle cx="0" cy="-130" r="26" fill="none" stroke="#2a9a66" stroke-width="10"/><circle cx="0" cy="-106" r="6" fill="#d9463e"/></g>` +
    xmasTree(270, 840, 1.05) +
    gift(130, 880, 90, 70, '#d9463e', '#f2c14e') + gift(420, 890, 110, 80, '#3f6fd1', '#fff') + gift(330, 905, 70, 55, '#f2c14e', '#d9463e') +
    gift(1170, 890, 90, 70, '#2a9a66', '#d9463e') +
    `<path d="M0 930 Q400 880 800 920 T1600 910 V1000 H0Z" fill="#fff"/>` +
    // garland with lights along the top
    `<path d="M-20 30 Q200 140 400 40 T800 40 T1200 40 T1620 30" fill="none" stroke="#1f7a4d" stroke-width="22" stroke-linecap="round"/>` +
    Array.from({ length: 16 }, (_, i) => { const x = 50 + i * 100; const y = 35 + 52 * Math.abs(Math.sin((x / 400) * Math.PI)); return ornament(x, y + 18, ['#d9463e', '#f2c14e', '#3f6fd1', '#ff8ab0'][i % 4], 11); }).join('') +
    snow(29, 140),
);

// ---------------------------------------------------------------- summer mountains

function flower(x: number, y: number, c: string) {
  return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 26}" stroke="#3d8a52" stroke-width="3"/>` +
    [0, 72, 144, 216, 288].map((a) => `<circle cx="${r1(x + 8 * Math.cos((a * Math.PI) / 180))}" cy="${r1(y + 8 * Math.sin((a * Math.PI) / 180))}" r="7" fill="${c}"/>`).join('') +
    `<circle cx="${x}" cy="${y}" r="5" fill="#ffd166"/>`;
}

const summer = svg(
  `<linearGradient id="ss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc6f2"/><stop offset="1" stop-color="#d9f1ff"/></linearGradient>` +
    `<linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5bb8d9"/><stop offset="1" stop-color="#3a8fbf"/></linearGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#ss)"/>` +
    `<circle cx="1300" cy="170" r="110" fill="#ffe27a" opacity=".35"/><circle cx="1300" cy="170" r="72" fill="#ffd84d"/>` +
    `<g fill="#fff" opacity=".95"><ellipse cx="300" cy="160" rx="110" ry="34"/><ellipse cx="360" cy="135" rx="70" ry="40"/><ellipse cx="900" cy="110" rx="90" ry="26"/><ellipse cx="950" cy="92" rx="55" ry="32"/></g>` +
    `<path d="M0 600 L240 300 L380 440 L560 240 L800 560 L1000 330 L1180 500 L1380 280 L1600 560 V1000 H0Z" fill="#7d93b8"/>` +
    `<path d="M240 300 L280 350 L252 342 L226 360 L205 345Z M560 240 L610 306 L578 294 L548 316 L520 298Z M1380 280 L1428 344 L1396 330 L1366 352 L1340 334Z" fill="#fff"/>` +
    `<path d="M0 700 Q260 560 520 650 T1060 620 T1600 640 V1000 H0Z" fill="#6cbf6a"/>` +
    `<path d="M0 780 Q300 700 640 760 T1260 740 T1600 760 V1000 H0Z" fill="#58a958"/>` +
    `<ellipse cx="800" cy="860" rx="420" ry="70" fill="url(#lake)"/><path d="M560 850 H700 M860 870 H1000 M700 885 H820" stroke="#ffffff88" stroke-width="5" stroke-linecap="round"/>` +
    pine(100, 860, 1.3, '#2f7a45') + pine(230, 830, 1, '#3a8a50') + pine(340, 880, 0.8, '#2f7a45') +
    pine(1300, 850, 1.1, '#2f7a45') + pine(1450, 880, 1.4, '#3a8a50') + pine(1560, 840, 0.9, '#2f7a45') +
    `<path d="M0 930 Q400 890 800 920 T1600 915 V1000 H0Z" fill="#4c9a4f"/>` +
    flower(470, 920, '#ff7aa8') + flower(530, 945, '#fff') + flower(1100, 930, '#ffd166') + flower(1160, 950, '#ff7aa8') + flower(1220, 925, '#b48cff') + flower(420, 960, '#ffd166') +
    `<path d="M640 230 q12 -12 24 0 q12 -12 24 0" stroke="#2b2d42" stroke-width="3" fill="none"/><path d="M720 270 q9 -9 18 0 q9 -9 18 0" stroke="#2b2d42" stroke-width="3" fill="none"/>`,
);

export interface Scene { id: string; name: string; css: string }

export const SCENES: Scene[] = [
  { id: 'medieval', name: 'Medieval', css: css(medieval, '#d9b48a') },
  { id: 'poker', name: 'Poker table', css: css(poker, '#1c7449') },
  { id: 'royal', name: 'Royal red', css: css(royal, '#8e0f27') },
  { id: 'space', name: 'Space', css: css(space, '#1a1446') },
  { id: 'cabin', name: 'Cozy cabin', css: css(cabin, '#9a6440') },
  { id: 'winter', name: 'Winter', css: css(winter, '#dbeaf8') },
  { id: 'christmas', name: 'Christmas', css: css(christmas, '#2a3c72') },
  { id: 'summer', name: 'Summer peaks', css: css(summer, '#9fd6f5') },
];
