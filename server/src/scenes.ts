/**
 * Illustrated Premium page backgrounds, drawn here as SVG text so the client and the server share them.
 *
 * Art direction: one family of minimalist posters. Each scene is a few flat, carefully chosen colors,
 * layered silhouettes for depth (atmospheric perspective), one focal element, lots of empty space and a
 * fine film grain. No outlines, no clip-art props. Every scene is 1600×1000 and fills the screen with
 * "slice"; the focal art sits at the sides (the app puts a light column behind its content in the
 * middle) and phones show the left side, so the left third always holds something.
 */

const W = 1600;
const H = 1000;

/** Small seeded random generator, so every scene is drawn the same way every time. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const n1 = (v: number) => Math.round(v * 10) / 10;

/** Smooth 1-D value noise in [0, 1]. */
function noise(seed: number) {
  const rnd = rng(seed);
  const v = Array.from({ length: 256 }, rnd);
  return (x: number) => {
    const i = Math.floor(x), f = x - i, t = (1 - Math.cos(f * Math.PI)) / 2;
    return v[i & 255] * (1 - t) + v[(i + 1) & 255] * t;
  };
}

/**
 * A filled silhouette from the left edge to the right edge, closed at the bottom.
 * `ridged` folds the noise into sharp peaks (mountains); otherwise it rolls (hills, forest lines).
 */
function ridge(seed: number, base: number, amp: number, scale: number, ridged = false, fill = '#000', extra = '') {
  const a = noise(seed), b = noise(seed + 101), c = noise(seed + 202);
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += 8) {
    let v = a(x / scale) * 0.62 + b((x / scale) * 2.1) * 0.27 + c((x / scale) * 4.7) * 0.11;
    if (ridged) v = Math.pow(1 - Math.abs(2 * v - 1), 1.6);
    d += ` L${x} ${n1(base - amp * v)}`;
  }
  return `<path d="${d} L${W} ${H}Z" fill="${fill}"${extra}/>`;
}

/** Film grain over the whole scene: the detail that makes flat color feel printed, not generated. */
const GRAIN_DEF = `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .9 0"/></filter>`;
const grain = (opacity: number) => `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="${opacity}" style="mix-blend-mode:overlay"/>`;

function svg(defs: string, body: string, grainOpacity = 0.35): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${GRAIN_DEF}${defs}</defs>${body}${grain(grainOpacity)}</svg>`;
}
const css = (s: string, fallback: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}") center / cover no-repeat, ${fallback}`;

/** Dust of stars: many tiny, a few brighter ones with a soft halo. */
function starfield(seed: number, n: number, area = { x: 0, y: 0, w: W, h: H }, color = '#fff') {
  const rnd = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = n1(area.x + rnd() * area.w), y = n1(area.y + rnd() * area.h), big = rnd() > 0.94;
    const r = big ? 1.3 + rnd() * 0.9 : 0.35 + rnd() * 0.8;
    if (big) out += `<circle cx="${x}" cy="${y}" r="${n1(r * 4)}" fill="${color}" opacity=".08"/>`;
    out += `<circle cx="${x}" cy="${y}" r="${n1(r)}" fill="${color}" opacity="${n1(0.35 + rnd() * 0.6)}"/>`;
  }
  return out;
}

/** A slender conifer silhouette: a stack of three narrowing tiers. */
function conifer(x: number, base: number, h: number, fill: string) {
  const w = h * 0.36;
  const tier = (top: number, bottom: number, half: number) => `M${n1(x)} ${n1(base - top)} L${n1(x + half)} ${n1(base - bottom)} L${n1(x - half)} ${n1(base - bottom)}Z`;
  return `<path d="${tier(h, h * 0.52, w * 0.36)} ${tier(h * 0.78, h * 0.28, w * 0.44)} ${tier(h * 0.55, h * 0.06, w * 0.5)}" fill="${fill}"/>` +
    `<rect x="${n1(x - h * 0.018)}" y="${n1(base - h * 0.08)}" width="${n1(h * 0.036)}" height="${n1(h * 0.08)}" fill="${fill}"/>`;
}
function forest(seed: number, x0: number, x1: number, base: number, hMin: number, hMax: number, fill: string, gap = 26) {
  const rnd = rng(seed);
  let out = '';
  for (let x = x0; x < x1; x += gap * (0.6 + rnd() * 0.8)) out += conifer(x, base + rnd() * 10, hMin + rnd() * (hMax - hMin), fill);
  return out;
}

// ─────────────────────────────────────────────── Medieval: a castle on a cliff against a low golden sun

/** One round tower with a conical roof, a finial and a pennant; lit arrow-slit windows. */
function tower(cx: number, top: number, base: number, w: number, roofH: number, ink: string, lit: string, windows: number[] = []) {
  const half = w / 2;
  let t = `<rect x="${cx - half}" y="${top}" width="${w}" height="${base - top}" fill="${ink}"/>`;
  t += `<rect x="${cx - half - 4}" y="${top - 6}" width="${w + 8}" height="8" fill="${ink}"/>`;
  t += `<path d="M${cx - half - 8} ${top - 5} L${cx} ${top - roofH} L${cx + half + 8} ${top - 5}Z" fill="${ink}"/>`;
  t += `<line x1="${cx}" y1="${top - roofH}" x2="${cx}" y2="${top - roofH - 34}" stroke="${ink}" stroke-width="2.5"/>`;
  t += `<path d="M${cx + 1} ${top - roofH - 34} q14 3 26 0 q-12 6 -26 10Z" fill="${ink}"/>`;
  for (const y of windows) t += `<rect x="${cx - 3}" y="${y}" width="6" height="16" rx="3" fill="${lit}"/>`;
  return t;
}
/** Crenellated wall segment. */
function wall(x0: number, x1: number, top: number, base: number, ink: string, m = 12) {
  let d = `M${x0} ${base} V${top} H${x1} V${base}Z`;
  for (let x = x0; x + m <= x1 + 0.1; x += m * 2) d += ` M${x} ${top} v-${m} h${m} v${m}Z`;
  return `<path d="${d}" fill="${ink}"/>`;
}

const medieval = svg(
  `<linearGradient id="m-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f3346"/><stop offset=".42" stop-color="#6b5260"/><stop offset=".72" stop-color="#d08a62"/><stop offset="1" stop-color="#f4c98f"/></linearGradient>` +
    `<radialGradient id="m-sun"><stop offset=".3" stop-color="#ffe6b0" stop-opacity=".55"/><stop offset="1" stop-color="#ffe6b0" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="m-fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6d3a4" stop-opacity="0"/><stop offset=".5" stop-color="#f6d3a4" stop-opacity=".45"/><stop offset="1" stop-color="#f6d3a4" stop-opacity="0"/></linearGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#m-sky)"/>` +
    starfield(11, 50, { x: 0, y: 0, w: W, h: 260 }, '#f6e7c6') +
    `<circle cx="1330" cy="560" r="300" fill="url(#m-sun)"/><circle cx="1330" cy="560" r="96" fill="#fbe3b2"/>` +
    // a few birds heading home
    `<g fill="none" stroke="#3b2c38" stroke-width="2.4" stroke-linecap="round"><path d="M1180 360 q9 -8 18 0 q9 -8 18 0"/><path d="M1232 330 q7 -6 14 0 q7 -6 14 0"/><path d="M1268 372 q6 -5 12 0 q6 -5 12 0"/><path d="M1150 395 q5 -4 10 0 q5 -4 10 0"/></g>` +
    ridge(3, 690, 150, 420, true, '#b07a6c') +
    `<rect y="600" width="${W}" height="160" fill="url(#m-fog)"/>` +
    ridge(5, 800, 110, 380, false, '#7a5361') +
    `<rect y="720" width="${W}" height="120" fill="url(#m-fog)" opacity=".7"/>` +
    ridge(8, 920, 70, 300, false, '#4a3442') +
    // the cliff and its castle (the left third, so phones see all of it)
    `<path d="M0 ${H} V640 H352 C372 660 368 700 398 730 C430 764 418 812 452 850 C478 880 470 940 500 ${H}Z" fill="#2a1f2c"/>` +
    `<path d="M352 640 C372 660 368 700 398 730 L380 760 C360 730 350 690 340 664Z M398 730 C430 764 418 812 452 850 L436 870 C410 836 414 790 386 756Z" fill="#3a2b3a"/>` +
    wall(18, 340, 560, 641, '#2a1f2c') +
    `<rect x="110" y="470" width="104" height="171" fill="#2a1f2c"/>` + wall(106, 218, 470, 472, '#2a1f2c', 13) +
    tower(40, 500, 641, 40, 78, '#2a1f2c', '#ffd48a', [560]) +
    tower(250, 380, 641, 54, 128, '#2a1f2c', '#ffd48a', [430, 520]) +
    tower(322, 520, 641, 36, 66, '#2a1f2c', '#ffd48a', [570]) +
    `<rect x="150" y="520" width="8" height="20" rx="4" fill="#ffd48a"/><rect x="170" y="520" width="8" height="20" rx="4" fill="#ffd48a" opacity=".7"/>` +
    `<path d="M150 641 V605 a12 12 0 0 1 24 0 V641Z" fill="#2a1f2c" stroke="#3a2b3a" stroke-width="2"/>`,
  0.3,
);

// ─────────────────────────────────────────────── Poker table: felt, two cards, a stack of chips

const SPADE = 'M0 -46 C10 -30 46 -8 46 18 C46 36 30 46 14 40 C8 37 4 33 2 29 C4 40 9 50 18 56 H-18 C-9 50 -4 40 -2 29 C-4 33 -8 37 -14 40 C-30 46 -46 36 -46 18 C-46 -8 -10 -30 0 -46Z';
const HEART = 'M0 46 C-12 30 -46 10 -46 -14 C-46 -34 -30 -46 -16 -46 C-6 -46 -1 -38 0 -32 C1 -38 6 -46 16 -46 C30 -46 46 -34 46 -14 C46 10 12 30 0 46Z';

function playingCard(x: number, y: number, rot: number, suit: string, ink: string) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">` +
    `<rect x="-128" y="-176" width="256" height="352" rx="20" fill="#000" opacity=".22" transform="translate(10 14)"/>` +
    `<rect x="-128" y="-176" width="256" height="352" rx="20" fill="#f4efe4"/>` +
    `<rect x="-114" y="-162" width="228" height="324" rx="12" fill="none" stroke="${ink}" stroke-opacity=".12" stroke-width="2"/>` +
    `<path d="${suit}" fill="${ink}" transform="scale(1.35)"/>` +
    `<path d="${suit}" fill="${ink}" transform="translate(-94 -128) scale(.32)"/>` +
    `<path d="${suit}" fill="${ink}" transform="translate(94 128) rotate(180) scale(.32)"/></g>`;
}
function chip(x: number, y: number, r: number, face: string, edge: string) {
  return `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#000" opacity=".22" transform="translate(6 9)"/>` +
    `<circle r="${r}" fill="${face}"/><circle r="${r - 3}" fill="none" stroke="${edge}" stroke-width="${n1(r * 0.2)}" stroke-dasharray="${n1(r * 0.42)} ${n1(r * 0.42)}"/>` +
    `<circle r="${n1(r * 0.62)}" fill="none" stroke="${edge}" stroke-opacity=".55" stroke-width="2"/><circle r="${n1(r * 0.5)}" fill="${face}"/></g>`;
}

const poker = svg(
  `<radialGradient id="p-felt" cx=".5" cy=".5" r=".72"><stop offset="0" stop-color="#22694c"/><stop offset=".7" stop-color="#174d38"/><stop offset="1" stop-color="#0d3324"/></radialGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#p-felt)"/>` +
    `<rect x="70" y="70" width="${W - 140}" height="${H - 140}" rx="430" fill="none" stroke="#d8b46a" stroke-opacity=".35" stroke-width="2"/>` +
    `<rect x="86" y="86" width="${W - 172}" height="${H - 172}" rx="414" fill="none" stroke="#d8b46a" stroke-opacity=".18" stroke-width="1"/>` +
    playingCard(170, 820, -16, SPADE, '#1c1f24') + playingCard(330, 800, 7, HEART, '#b5333c') +
    chip(1330, 170, 74, '#b5333c', '#f4efe4') + chip(1475, 250, 62, '#1c1f24', '#d8b46a') + chip(1395, 330, 52, '#f4efe4', '#174d38'),
  0.32,
);

// ─────────────────────────────────────────────── Royal red: gold medallions and vermilion on oxblood

const GOLD = '#d4ad62', VERM = '#e0442e';

/** A star polygon: n points alternating between radius ro and ri. */
function starPoly(n: number, ro: number, ri: number, rot = -Math.PI / 2) {
  let d = '';
  for (let k = 0; k < n * 2; k++) {
    const a = rot + (k * Math.PI) / n, r = k % 2 ? ri : ro;
    d += `${k ? 'L' : 'M'}${n1(r * Math.cos(a))} ${n1(r * Math.sin(a))}`;
  }
  return d + 'Z';
}

/** A side medallion: ringed octagram with a vermilion heart, on a beaded vertical axis.
 *  Every element keeps its own clear gap, so nothing runs into anything else. */
function medallion(x: number, y: number) {
  let g = '';
  g += `<circle r="112" fill="none" stroke="${GOLD}" stroke-width="2"/><circle r="102" fill="none" stroke="${GOLD}" stroke-opacity=".35" stroke-width="1"/>`;
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2, r1 = 120, r2 = k % 2 ? 126 : 134;
    g += `<line x1="${n1(r1 * Math.cos(a))}" y1="${n1(r1 * Math.sin(a))}" x2="${n1(r2 * Math.cos(a))}" y2="${n1(r2 * Math.sin(a))}" stroke="${GOLD}" stroke-opacity=".7" stroke-width="1.4"/>`;
  }
  g += `<path d="${starPoly(8, 88, 64, -Math.PI / 2)}" fill="none" stroke="${GOLD}" stroke-width="2"/>`;
  g += `<path d="${starPoly(8, 50, 38, -Math.PI / 2 + Math.PI / 8)}" fill="${VERM}"/>`;
  g += `<circle r="22" fill="none" stroke="${GOLD}" stroke-width="1.6"/><circle r="9" fill="${GOLD}"/>`;
  // the axis: hairline segments broken around each bead
  const beads = [-300, -200, 200, 300];
  const gap = (v: number) => (beads.includes(v) ? 14 : 0);
  for (const [a, b] of [[-372, -300], [-300, -200], [-200, -146], [146, 200], [200, 300], [300, 372]])
    g += `<line x1="0" y1="${a + gap(a)}" x2="0" y2="${b - gap(b)}" stroke="${GOLD}" stroke-opacity=".55" stroke-width="1.2"/>`;
  for (const b of beads) g += `<path d="M0 ${b - 8} L8 ${b} L0 ${b + 8} L-8 ${b}Z" fill="${Math.abs(b) === 200 ? VERM : GOLD}"/>`;
  for (const e of [-372, 372]) g += `<path d="${starPoly(4, 16, 5)}" transform="translate(0 ${e + Math.sign(e) * 22})" fill="${GOLD}"/>`;
  return `<g transform="translate(${x} ${y})">${g}</g>`;
}

/** Double frame with concave corners; a small four-point star sits in each corner, clear of the lines. */
function royalFrame() {
  const corner = (o: number, r: number) => {
    const L = 44, x0 = o, x1 = W - o, y0 = o, y1 = H - o;
    // where an arc of radius r centred on the frame's corner point meets this line
    const d = n1(Math.sqrt(r * r - (o - L) ** 2));
    return `M${L + d} ${y0} H${W - L - d} A${r} ${r} 0 0 0 ${x1} ${L + d} V${H - L - d} A${r} ${r} 0 0 0 ${W - L - d} ${y1} ` +
      `H${L + d} A${r} ${r} 0 0 0 ${x0} ${H - L - d} V${L + d} A${r} ${r} 0 0 0 ${L + d} ${y0}Z`;
  };
  let f = `<path d="${corner(44, 40)}" fill="none" stroke="${GOLD}" stroke-opacity=".7" stroke-width="1.8"/>`;
  f += `<path d="${corner(58, 56)}" fill="none" stroke="${VERM}" stroke-opacity=".55" stroke-width="1.2"/>`;
  for (const [cx, cy] of [[44, 44], [W - 44, 44], [44, H - 44], [W - 44, H - 44]])
    f += `<g transform="translate(${cx} ${cy})"><path d="${starPoly(4, 20, 6, Math.PI / 4 - Math.PI / 2)}" fill="${GOLD}"/><circle r="3" fill="${VERM}"/></g>`;
  return f;
}

const royal = svg(
  `<radialGradient id="r-bg" cx=".5" cy=".45" r=".85"><stop offset="0" stop-color="#951d2b"/><stop offset=".6" stop-color="#651021"/><stop offset="1" stop-color="#3a0812"/></radialGradient>` +
    `<pattern id="r-lat" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M24 4 L44 24 L24 44 L4 24Z" fill="none" stroke="${GOLD}" stroke-opacity=".07" stroke-width="1"/><circle cx="0" cy="0" r="1.6" fill="${GOLD}" fill-opacity=".14"/><circle cx="48" cy="0" r="1.6" fill="${GOLD}" fill-opacity=".14"/><circle cx="0" cy="48" r="1.6" fill="${GOLD}" fill-opacity=".14"/><circle cx="48" cy="48" r="1.6" fill="${GOLD}" fill-opacity=".14"/></pattern>` +
    `<radialGradient id="r-halo"><stop offset="0" stop-color="${VERM}" stop-opacity=".28"/><stop offset="1" stop-color="${VERM}" stop-opacity="0"/></radialGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#r-bg)"/><rect width="${W}" height="${H}" fill="url(#r-lat)"/>` +
    `<circle cx="200" cy="500" r="230" fill="url(#r-halo)"/><circle cx="${W - 200}" cy="500" r="230" fill="url(#r-halo)"/>` +
    royalFrame() + medallion(200, 500) + medallion(W - 200, 500),
  0.3,
);

// ─────────────────────────────────────────────── Space (animated): turning planets, an orbiting moon

/**
 * A planet that turns: wavy cloud bands and storms slide across a clipped disc (two tiles side by side,
 * so the loop is seamless), under a fixed light-and-shadow layer that makes it read as a sphere.
 */
function turningPlanet(id: string, r: number, base: string, bands: [number, number, string][], spots: [number, number, number, number, string][], spin: string) {
  const T = Math.round(r * 2.6); // one full turn of surface
  const wave = (y: number, amp: number, n: number, ph: number, x0: number) => {
    let d = '';
    for (let x = 0; x <= T; x += T / 48) d += ` L${n1(x0 + x)} ${n1(y + amp * Math.sin((2 * Math.PI * n * x) / T + ph))}`;
    return d;
  };
  let surface = `<rect x="0" y="${-r}" width="${2 * T}" height="${2 * r}" fill="${base}"/>`;
  bands.forEach(([y0, y1, color], i) => {
    for (const x0 of [0, T]) {
      const top = wave(y0 * r, r * 0.035, 2 + (i % 3), i * 1.7, x0);
      const bottom = wave(y1 * r, r * 0.03, 3 + (i % 2), i * 2.3 + 1, x0).split(' L').slice(1).reverse().map((p) => 'L' + p).join(' ');
      surface += `<path d="M${top.slice(2)} ${bottom}Z" fill="${color}"/>`;
    }
  });
  for (const [x, y, rx, ry, color] of spots) for (const x0 of [0, T]) surface += `<ellipse cx="${n1(x0 + x * T)}" cy="${n1(y * r)}" rx="${n1(rx * r)}" ry="${n1(ry * r)}" fill="${color}"/>`;
  return `<clipPath id="${id}-disc"><circle r="${r}"/></clipPath>` +
    `<g clip-path="url(#${id}-disc)"><circle r="${r}" fill="${base}"/><g class="${spin}" style="transform-origin:0 0"><g transform="translate(${-r} 0)">${surface}</g></g>` +
    `<circle r="${r}" fill="url(#${id}-shade)"/></g>` +
    `<circle r="${r}" fill="none" stroke="url(#${id}-rim)" stroke-width="${n1(r * 0.03)}"/>`;
}
const shade = (id: string, lit: string) =>
  `<radialGradient id="${id}-shade" cx=".68" cy=".26" r=".95"><stop offset="0" stop-color="${lit}" stop-opacity=".38"/><stop offset=".32" stop-color="${lit}" stop-opacity="0"/><stop offset=".62" stop-color="#0a0618" stop-opacity=".35"/><stop offset="1" stop-color="#05030d" stop-opacity=".92"/></radialGradient>` +
  `<linearGradient id="${id}-rim" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lit}" stop-opacity=".7"/><stop offset=".5" stop-color="${lit}" stop-opacity=".08"/><stop offset="1" stop-color="${lit}" stop-opacity="0"/></linearGradient>`;

const BIG = { x: 250, y: 930, r: 400, tilt: -14 };
const ORBIT = { rx: 640, ry: 170 };
function moonBody() {
  return `<circle r="34" fill="url(#sp-moon)"/><circle cx="-9" cy="-6" r="6" fill="#000" opacity=".12"/><circle cx="10" cy="9" r="4" fill="#000" opacity=".1"/>`;
}
/** The moon on its tilted orbit; `front` keeps only the half of the orbit in front of the planet. */
function orbitingMoon(front: boolean) {
  const sy = ORBIT.ry / ORBIT.rx;
  return `<g transform="translate(${BIG.x} ${BIG.y}) rotate(${BIG.tilt}) scale(1 ${n1(sy * 1000) / 1000})"${front ? ' clip-path="url(#sp-front)"' : ''}>` +
    `<g class="orbit"><g transform="translate(${ORBIT.rx} 0)"><g class="counter"><g transform="scale(1 ${n1((1 / sy) * 1000) / 1000})">${moonBody()}</g></g></g></g></g>`;
}

const space = animatedSvg(
  `<linearGradient id="sp-bg" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#0d1030"/><stop offset="1" stop-color="#05060f"/></linearGradient>` +
    `<radialGradient id="sp-neb" cx=".72" cy=".3" r=".55"><stop offset="0" stop-color="#4a3a8c" stop-opacity=".38"/><stop offset="1" stop-color="#4a3a8c" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="sp-neb2" cx=".2" cy=".2" r=".4"><stop offset="0" stop-color="#2a6f9c" stop-opacity=".22"/><stop offset="1" stop-color="#2a6f9c" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="sp-moon" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#e6e4f2"/><stop offset=".55" stop-color="#9a97b8"/><stop offset="1" stop-color="#2a2846"/></radialGradient>` +
    `<radialGradient id="sp-glow"><stop offset=".6" stop-color="#ff9e7a" stop-opacity=".16"/><stop offset="1" stop-color="#ff9e7a" stop-opacity="0"/></radialGradient>` +
    `<clipPath id="sp-front"><rect x="-3000" y="0" width="6000" height="3000"/></clipPath>` +
    `<linearGradient id="sp-tail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></linearGradient>` +
    shade('big', '#ffd9b8') + shade('blue', '#d8f4ff'),
  `.tw{animation:tw ease-in-out infinite}@keyframes tw{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.15;transform:scale(.55)}}` +
    `.spin-big{animation:spinBig 90s linear infinite}@keyframes spinBig{to{transform:translateX(-${Math.round(400 * 2.6)}px)}}` +
    `.spin-blue{animation:spinBlue 40s linear infinite}@keyframes spinBlue{to{transform:translateX(-${Math.round(70 * 2.6)}px)}}` +
    `.orbit{animation:orbit 36s linear infinite}.counter{animation:counter 36s linear infinite}` +
    `@keyframes orbit{from{transform:rotate(0deg)}to{transform:rotate(-360deg)}}@keyframes counter{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}` +
    `.float{animation:float 14s ease-in-out infinite}@keyframes float{0%,100%{transform:translate(0,0)}50%{transform:translate(-14px,12px)}}` +
    `.shoot{opacity:0;animation:shoot 16s linear infinite}@keyframes shoot{0%{opacity:0;transform:translate(0,0)}1%{opacity:1}6%{opacity:.9}8%{opacity:0;transform:translate(-520px,220px)}100%{opacity:0;transform:translate(-520px,220px)}}`,
  `<rect width="${W}" height="${H}" fill="url(#sp-bg)"/><rect width="${W}" height="${H}" fill="url(#sp-neb)"/><rect width="${W}" height="${H}" fill="url(#sp-neb2)"/>` +
    starfield(17, 380) +
    twinkles(19, 60, { x: 0, y: 0, w: W, h: H }, '#ffffff') +
    `<g class="shoot" style="animation-delay:3s"><g transform="translate(1620 60) rotate(157)"><path d="M-220 0 L0 -1.8 L0 1.8Z" fill="url(#sp-tail)"/><circle r="2.8" fill="#fff"/></g></g>` +
    // far blue planet, turning and drifting a little
    `<g class="float"><g transform="translate(1330 230)">` +
    `<circle r="96" fill="url(#sp-glow)" opacity=".5"/>` +
    turningPlanet('blue', 70, '#3d7fd6', [[-0.75, -0.5, '#6fb7f0'], [-0.2, 0.05, '#2b5fb4'], [0.3, 0.55, '#8fd0f5'], [0.7, 0.9, '#2b5fb4']], [[0.3, 0.15, 0.1, 0.06, '#e8f7ff']], 'spin-blue') +
    `</g></g>` +
    // the moon behind the planet, the ringed planet, then the moon in front
    orbitingMoon(false) +
    `<g transform="translate(${BIG.x} ${BIG.y}) rotate(${BIG.tilt})"><ellipse rx="610" ry="92" fill="none" stroke="#f0c9a6" stroke-opacity=".3" stroke-width="3"/></g>` +
    `<circle cx="${BIG.x}" cy="${BIG.y}" r="470" fill="url(#sp-glow)"/>` +
    `<g transform="translate(${BIG.x} ${BIG.y}) rotate(${BIG.tilt})">` +
    turningPlanet('big', 400, '#c8605a',
      [[-0.92, -0.74, '#e98a5c'], [-0.6, -0.42, '#a8455a'], [-0.3, -0.1, '#f2b083'], [0.02, 0.2, '#b8505a'], [0.32, 0.5, '#e0805e'], [0.62, 0.8, '#8a3550']],
      [[0.22, -0.2, 0.09, 0.05, '#f7c9a0'], [0.71, 0.4, 0.06, 0.035, '#7a2c46']], 'spin-big') +
    `</g>` +
    `<g transform="translate(${BIG.x} ${BIG.y}) rotate(${BIG.tilt})" clip-path="url(#sp-front)"><ellipse rx="610" ry="92" fill="none" stroke="#f0c9a6" stroke-opacity=".8" stroke-width="3"/><ellipse rx="575" ry="84" fill="none" stroke="#f0c9a6" stroke-opacity=".3" stroke-width="1.5"/></g>` +
    orbitingMoon(true),
);

// ─────────────────────────────────────────────── Cozy cabin: a lit window in the woods at blue hour

function cabinHouse(x: number, base: number, s: number) {
  const body = '#1b1726', warm = '#ffc56f';
  return `<g transform="translate(${x} ${base}) scale(${s})">` +
    `<g class="lamp-halo"><circle cx="-6" cy="-80" r="230" fill="url(#c-glow)"/>` +
    `<ellipse cx="-6" cy="10" rx="190" ry="26" fill="url(#c-glow)"/></g>` +
    `<path d="M-130 0 V-110 L0 -230 L130 -110 V0Z" fill="${body}"/>` +
    `<rect x="62" y="-236" width="28" height="100" fill="${body}"/><rect x="57" y="-244" width="38" height="10" rx="2" fill="${body}"/>` +
    `<g class="lamp"><rect x="-40" y="-120" width="64" height="74" rx="4" fill="${warm}"/><rect x="-40" y="-120" width="64" height="74" rx="4" fill="#ff9f43" opacity=".35" class="lamp-warm"/></g>` +
    `<path d="M-8 -120 V-46 M-40 -84 H24" stroke="${body}" stroke-width="5"/>` +
    `<rect x="54" y="-82" width="40" height="82" rx="3" fill="#2c2438"/></g>`;
}

/** Soft puffs rising from the chimney, each on its own delay so the smoke never stops. */
function smoke(x: number, y: number) {
  let out = '';
  for (let i = 0; i < 12; i++) out += `<circle class="puff" cx="${x}" cy="${y}" r="30" fill="url(#c-smoke)" style="animation-delay:${-i * 0.75}s;transform-origin:${x}px ${y}px"/>`;
  return out;
}

const CABIN_X = 185, CABIN_BASE = 905, CABIN_S = 0.92;
const cabin = animatedSvg(
  `<linearGradient id="c-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2140"/><stop offset=".55" stop-color="#3d3a63"/><stop offset=".9" stop-color="#8a5f78"/><stop offset="1" stop-color="#b47a78"/></linearGradient>` +
    `<radialGradient id="c-glow"><stop offset="0" stop-color="#ffc56f" stop-opacity=".32"/><stop offset=".45" stop-color="#ffc56f" stop-opacity=".1"/><stop offset="1" stop-color="#ffc56f" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="c-smoke"><stop offset="0" stop-color="#d9cce2" stop-opacity=".4"/><stop offset="1" stop-color="#d9cce2" stop-opacity="0"/></radialGradient>`,
  `.tw{animation:tw ease-in-out infinite}@keyframes tw{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.2;transform:scale(.6)}}` +
    // a fire inside: the window breathes and flickers, never in a regular beat
    `.lamp{animation:lamp 4.7s infinite}.lamp-warm{animation:warm 3.1s ease-in-out infinite}.lamp-halo{animation:halo 4.7s infinite}` +
    `@keyframes lamp{0%,100%{opacity:1}9%{opacity:.86}14%{opacity:.98}31%{opacity:.9}46%{opacity:1}63%{opacity:.82}69%{opacity:.96}84%{opacity:.9}}` +
    `@keyframes warm{0%,100%{opacity:.1}50%{opacity:.55}}` +
    `@keyframes halo{0%,100%{opacity:1}9%{opacity:.7}14%{opacity:.95}31%{opacity:.8}46%{opacity:1}63%{opacity:.62}69%{opacity:.9}84%{opacity:.78}}` +
    `.puff{opacity:0;animation:puff 9s linear infinite}` +
    `@keyframes puff{0%{opacity:0;transform:translate(0,0) scale(.4)}12%{opacity:.6}70%{opacity:.2}100%{opacity:0;transform:translate(70px,-330px) scale(3)}}`,
  `<rect width="${W}" height="${H}" fill="url(#c-sky)"/>` +
    starfield(23, 110, { x: 0, y: 0, w: W, h: 520 }, '#f2e6d8') +
    twinkles(27, 30, { x: 0, y: 0, w: W, h: 480 }, '#fff4e0') +
    `<path d="M1286 196 A54 54 0 1 0 1338 262 A44 44 0 1 1 1286 196Z" fill="#f2e6d8"/>` +
    ridge(31, 760, 90, 600, false, '#4b4062') +
    forest(5, -10, W + 20, 790, 70, 120, '#3a3150', 22) +
    ridge(37, 880, 60, 500, false, '#272037') +
    smoke(CABIN_X + 76 * CABIN_S, CABIN_BASE - 240 * CABIN_S) +
    forest(9, -20, 60, 900, 200, 300, '#1b1726', 40) +
    forest(12, 1150, W + 30, 905, 180, 320, '#1b1726', 46) +
    cabinHouse(CABIN_X, CABIN_BASE, CABIN_S) +
    `<path d="M0 ${H} V930 Q500 905 900 930 T${W} 920 V${H}Z" fill="#1b1726"/>`,
);

// ─────────────────────────────────────────────── Winter: icy ridges, a low pale sun

const winter = svg(
  `<linearGradient id="w-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9d9e8"/><stop offset=".7" stop-color="#eef2f6"/><stop offset="1" stop-color="#f7f4ef"/></linearGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#w-sky)"/>` +
    `<circle cx="1230" cy="360" r="150" fill="#fff" opacity=".35"/><circle cx="1230" cy="360" r="74" fill="#fffaf2"/>` +
    ridge(41, 640, 300, 380, true, '#b4c7da') +
    ridge(43, 720, 240, 330, true, '#97afc7') +
    ridge(47, 820, 160, 420, false, '#d9e3ec') +
    forest(14, 0, 420, 835, 50, 90, '#6f8aa6', 20) + forest(16, 1180, W, 830, 50, 95, '#6f8aa6', 20) +
    ridge(53, 925, 70, 520, false, '#f4f6f9') +
    forest(18, -10, 210, 940, 150, 230, '#4f6a86', 38) + forest(21, 1400, W + 30, 945, 140, 240, '#4f6a86', 40),
  0.22,
);

// ─────────────────────────────────────────────── Christmas: baubles hanging from the top, deep pine

function bauble(x: number, len: number, r: number, color: string, shade: string, gold: string) {
  return `<line x1="${x}" y1="0" x2="${x}" y2="${len}" stroke="${gold}" stroke-opacity=".7" stroke-width="1.5"/>` +
    `<rect x="${n1(x - r * 0.22)}" y="${len}" width="${n1(r * 0.44)}" height="${n1(r * 0.3)}" rx="2" fill="${gold}"/>` +
    `<circle cx="${x}" cy="${n1(len + r * 0.3 + r)}" r="${r}" fill="${color}"/>` +
    `<circle cx="${x}" cy="${n1(len + r * 0.3 + r)}" r="${r}" fill="url(#x-shade-${shade})"/>` +
    `<ellipse cx="${n1(x - r * 0.38)}" cy="${n1(len + r * 0.3 + r * 0.6)}" rx="${n1(r * 0.18)}" ry="${n1(r * 0.28)}" fill="#fff" opacity=".35" transform="rotate(30 ${n1(x - r * 0.38)} ${n1(len + r * 0.3 + r * 0.6)})"/>`;
}

const christmas = svg(
  `<radialGradient id="x-bg" cx=".5" cy=".4" r=".85"><stop offset="0" stop-color="#1d4a3a"/><stop offset="1" stop-color="#0c241c"/></radialGradient>` +
    `<radialGradient id="x-shade-a" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#x-bg)"/>` +
    starfield(29, 70, { x: 0, y: 0, w: W, h: H }, '#e8c77e') +
    bauble(90, 180, 46, '#b3262f', 'a', '#d9b56c') + bauble(205, 90, 30, '#d9b56c', 'a', '#d9b56c') + bauble(300, 260, 38, '#efe6d2', 'a', '#d9b56c') +
    bauble(395, 130, 24, '#b3262f', 'a', '#d9b56c') +
    bauble(1200, 150, 28, '#efe6d2', 'a', '#d9b56c') + bauble(1300, 240, 44, '#b3262f', 'a', '#d9b56c') + bauble(1420, 110, 34, '#d9b56c', 'a', '#d9b56c') +
    bauble(1520, 300, 40, '#b3262f', 'a', '#d9b56c') +
    // a single minimal tree in the lower left
    `<g transform="translate(230 960)"><path d="M0 -380 L120 -150 H70 L150 0 H-150 L-70 -150 H-120Z" fill="#2a6b50"/>` +
    `<path d="M0 -380 L120 -150 H70 L150 0 H0Z" fill="#000" opacity=".14"/>` +
    [[-30, -300], [25, -250], [-55, -200], [40, -120], [-15, -160], [-90, -60], [10, -80], [85, -40], [-40, -30], [55, -190]].map(([lx, ly]) => `<circle cx="${lx}" cy="${ly}" r="9" fill="#e8c77e" opacity=".18"/><circle cx="${lx}" cy="${ly}" r="3.2" fill="#f3d58f"/>`).join('') +
    `<path d="M0 -426 l9 22 h23 l-18 14 l7 22 l-21 -13 l-21 13 l7 -22 l-18 -14 h23Z" fill="#e8c77e"/></g>` +
    `<path d="M0 ${H} V962 H${W} V${H}Z" fill="#0a1d17"/>`,
  0.3,
);

// ─────────────────────────────────────────────── Summer peaks: a Swiss travel poster

const summer = svg(
  `<linearGradient id="u-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9d7e2"/><stop offset=".65" stop-color="#e6efe0"/><stop offset="1" stop-color="#f8ecd2"/></linearGradient>` +
    `<linearGradient id="u-lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dbcc0"/><stop offset="1" stop-color="#4f9aa3"/></linearGradient>`,
  `<rect width="${W}" height="${H}" fill="url(#u-sky)"/>` +
    `<circle cx="1250" cy="250" r="96" fill="#f8d98a"/>` +
    ridge(61, 600, 340, 360, true, '#9ec3c9') +
    ridge(67, 700, 230, 300, true, '#77a9a6') +
    ridge(71, 790, 120, 460, false, '#5a9383') +
    forest(24, 0, 460, 800, 40, 80, '#3f7765', 18) + forest(26, 1120, W, 800, 40, 80, '#3f7765', 18) +
    `<rect y="840" width="${W}" height="70" fill="url(#u-lake)"/>` +
    `<path d="M120 862 H300 M520 880 H640 M980 868 H1140 M1300 888 H1420" stroke="#e8f4f2" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>` +
    ridge(77, 925, 40, 520, false, '#2f6553') +
    forest(31, -10, 260, 935, 140, 230, '#24503f', 34) + forest(33, 1380, W + 30, 935, 140, 240, '#24503f', 36),
  0.22,
);

// ─────────────────────────────────────────────── animated scenes (drawn inline, so only the moving parts repaint)

/** Plain SVG (no grain filter: it would be redrawn every frame) with its own looping CSS animations. */
function animatedSvg(defs: string, style: string, body: string): string {
  const calm = '@media (prefers-reduced-motion: reduce){*{animation:none!important}}';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs><style>${style}${calm}</style>${body}</svg>`;
}

/** Stars that twinkle, each on its own rhythm. */
function twinkles(seed: number, n: number, area: { x: number; y: number; w: number; h: number }, color: string) {
  const rnd = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = n1(area.x + rnd() * area.w), y = n1(area.y + rnd() * area.h), r = n1(0.9 + rnd() * 1.4);
    const dur = n1(2.4 + rnd() * 3.6), delay = n1(-rnd() * 6);
    out += `<g class="tw" style="animation-duration:${dur}s;animation-delay:${delay}s;transform-origin:${x}px ${y}px">` +
      `<circle cx="${x}" cy="${y}" r="${n1(r * 3.5)}" fill="${color}" opacity=".12"/><circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>` +
      (r > 1.9 ? `<path d="M${x - r * 5} ${y} H${x + r * 5} M${x} ${y - r * 5} V${y + r * 5}" stroke="${color}" stroke-opacity=".35" stroke-width=".8"/>` : '') +
      `</g>`;
  }
  return out;
}

// Desert at night: dunes under a Milky Way, twinkling stars, a comet every 10 seconds.
const desertNight = animatedSvg(
  `<linearGradient id="dn-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0e26"/><stop offset=".55" stop-color="#1d1d45"/><stop offset=".85" stop-color="#4a3659"/><stop offset="1" stop-color="#7a5265"/></linearGradient>` +
    `<radialGradient id="dn-way"><stop offset="0" stop-color="#b9b3ff" stop-opacity=".16"/><stop offset=".6" stop-color="#9c8fe0" stop-opacity=".07"/><stop offset="1" stop-color="#9c8fe0" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="dn-glow"><stop offset="0" stop-color="#f4e9d0" stop-opacity=".16"/><stop offset="1" stop-color="#f4e9d0" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="dn-core"><stop offset="0" stop-color="#fff0e0" stop-opacity=".14"/><stop offset="1" stop-color="#fff0e0" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="dn-d1" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6e4e5e"/><stop offset="1" stop-color="#4a3450"/></linearGradient>` +
    `<linearGradient id="dn-d2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4b3347"/><stop offset="1" stop-color="#2f2138"/></linearGradient>` +
    `<linearGradient id="dn-d3" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2c1f2e"/><stop offset="1" stop-color="#1a1220"/></linearGradient>` +
    `<linearGradient id="dn-tail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></linearGradient>`,
  `.tw{animation:tw ease-in-out infinite}@keyframes tw{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.15;transform:scale(.6)}}` +
    `.comet{opacity:0;animation:comet 20s linear infinite}` +
    `@keyframes comet{0%{opacity:0;transform:translate(0,0)}1%{opacity:1}7%{opacity:.9}9%{opacity:0;transform:translate(-480px,200px)}100%{opacity:0;transform:translate(-480px,200px)}}`,
  `<rect width="${W}" height="${H}" fill="url(#dn-sky)"/>` +
    `<ellipse cx="800" cy="330" rx="1050" ry="150" fill="url(#dn-way)" transform="rotate(-24 800 330)"/>` +
    `<ellipse cx="760" cy="350" rx="700" ry="60" fill="url(#dn-core)" transform="rotate(-24 800 330)"/>` +
    starfield(51, 380, { x: 0, y: 0, w: W, h: 760 }, '#e9e6ff') +
    twinkles(53, 46, { x: 0, y: 0, w: W, h: 700 }, '#fff7e2') +
    `<g class="comet"><g transform="translate(1640 70) rotate(157)"><path d="M-260 0 L0 -2.2 L0 2.2Z" fill="url(#dn-tail)"/><circle r="3.4" fill="#fff"/><circle r="10" fill="#fff" opacity=".18"/></g></g>` +
    `<g class="comet" style="animation-delay:10s"><g transform="translate(600 50) rotate(157)"><path d="M-200 0 L0 -1.8 L0 1.8Z" fill="url(#dn-tail)"/><circle r="2.8" fill="#fff"/><circle r="8" fill="#fff" opacity=".18"/></g></g>` +
    `<circle cx="1380" cy="210" r="150" fill="url(#dn-glow)"/><path d="M1356 160 A50 50 0 1 0 1404 222 A40 40 0 1 1 1356 160Z" fill="#f4e9d0"/>` +
    `<path d="M0 760 C220 700 380 720 560 770 C700 808 820 760 980 730 C1160 696 1360 740 1600 700 V${H} H0Z" fill="url(#dn-d1)"/>` +
    `<path d="M0 850 C160 800 300 790 470 830 C650 872 760 860 900 830 C1080 792 1260 800 1600 860 V${H} H0Z" fill="url(#dn-d2)"/>` +
    `<path d="M-20 930 C200 870 420 880 620 940 C760 980 900 960 1040 920 C1220 868 1420 880 1620 930 V${H} H-20Z" fill="url(#dn-d3)"/>` +
    // the ridge of the near dune catches the moon
    `<path d="M-20 930 C200 870 420 880 620 940" fill="none" stroke="#c99a8a" stroke-opacity=".35" stroke-width="2"/>`,
);

// Northern lights: green and violet curtains drifting over a dark ridge, mirrored in a still lake.
function auroraCurtains(id: string) {
  return `<g class="a1"><path d="M-100 330 C200 230 420 380 700 290 C960 210 1200 330 1700 250 L1700 620 C1200 700 960 560 700 640 C420 720 200 580 -100 660Z" fill="url(#${id}-g1)"/></g>` +
    `<g class="a2"><path d="M-100 420 C260 320 520 470 820 380 C1100 300 1330 420 1700 360 L1700 640 C1330 700 1100 600 820 660 C520 720 260 620 -100 680Z" fill="url(#${id}-g2)"/></g>` +
    `<g class="a3"><path d="M-100 300 C180 230 420 300 700 250 C960 200 1220 280 1700 220 L1700 520 C1220 580 960 480 700 540 C420 600 180 500 -100 560Z" fill="url(#${id}-g3)"/></g>`;
}
const auroraGrad = (id: string) =>
  `<linearGradient id="${id}-g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ff2b0" stop-opacity="0"/><stop offset=".55" stop-color="#4fe3a6" stop-opacity=".55"/><stop offset="1" stop-color="#2bb4a0" stop-opacity="0"/></linearGradient>` +
  `<linearGradient id="${id}-g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a77bff" stop-opacity="0"/><stop offset=".5" stop-color="#8f6bff" stop-opacity=".38"/><stop offset="1" stop-color="#4fe3a6" stop-opacity="0"/></linearGradient>` +
  `<linearGradient id="${id}-g3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8ffe6" stop-opacity="0"/><stop offset=".6" stop-color="#7cf5c4" stop-opacity=".32"/><stop offset="1" stop-color="#7cf5c4" stop-opacity="0"/></linearGradient>`;

/** Faint, irregular vertical rays: what makes a band of light read as an aurora curtain. */
function rays(seed: number) {
  const rnd = rng(seed);
  let out = '';
  for (let x = 0; x < 420; x += 4 + rnd() * 14) out += `<rect x="${n1(x)}" width="${n1(1 + rnd() * 5)}" height="1000" fill="#fff" fill-opacity="${n1(0.2 + rnd() * 0.3)}"/>`;
  return out;
}

const aurora = animatedSvg(
  `<linearGradient id="au-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060b1c"/><stop offset=".7" stop-color="#0f1d33"/><stop offset="1" stop-color="#173040"/></linearGradient>` +
    auroraGrad('au') +
    `<pattern id="au-ray" width="420" height="1000" patternUnits="userSpaceOnUse"><rect width="420" height="1000" fill="#fff" fill-opacity=".72"/>${rays(71)}</pattern>` +
    `<mask id="au-rays"><rect x="-200" width="2000" height="${H}" fill="url(#au-ray)"/></mask>` +
    `<clipPath id="au-lake"><rect y="840" width="${W}" height="${H - 840}"/></clipPath>`,
  `.a1{animation:a1 14s ease-in-out infinite alternate}.a2{animation:a2 19s ease-in-out infinite alternate}.a3{animation:a3 11s ease-in-out infinite alternate}` +
    `.a1,.a2,.a3{transform-box:view-box;transform-origin:800px 640px}` +
    `@keyframes a1{0%{transform:translateX(-60px) scaleY(.9);opacity:.75}100%{transform:translateX(80px) scaleY(1.12);opacity:1}}` +
    `@keyframes a2{0%{transform:translateX(90px) scaleY(1.1) skewX(-4deg);opacity:.5}100%{transform:translateX(-70px) scaleY(.92) skewX(4deg);opacity:.95}}` +
    `@keyframes a3{0%{transform:translateX(-40px) scaleY(.85);opacity:.25}100%{transform:translateX(60px) scaleY(1.15);opacity:.8}}` +
    `.tw{animation:tw ease-in-out infinite}@keyframes tw{0%,100%{opacity:1}50%{opacity:.2}}`,
  `<rect width="${W}" height="${H}" fill="url(#au-sky)"/>` +
    starfield(61, 300, { x: 0, y: 0, w: W, h: 800 }, '#dfe9ff') +
    twinkles(63, 26, { x: 0, y: 0, w: W, h: 600 }, '#ffffff') +
    `<g mask="url(#au-rays)">${auroraCurtains('au')}</g>` +
    ridge(67, 800, 210, 360, true, '#0d1a26') +
    forest(41, -10, W + 20, 846, 40, 80, '#08121b', 16) +
    `<rect y="840" width="${W}" height="${H - 840}" fill="#0b1824"/>` +
    // the lake mirrors the sky, softer
    `<g clip-path="url(#au-lake)" opacity=".35"><g transform="translate(0 1680) scale(1 -1)">${auroraCurtains('au')}</g></g>` +
    `<path d="M140 880 H360 M620 905 H760 M1010 888 H1230 M1340 915 H1470" stroke="#8fe9c8" stroke-opacity=".18" stroke-width="2" stroke-linecap="round"/>`,
);

export interface Scene { id: string; name: string; css: string; /** inline SVG for animated scenes */ svg?: string }

/** Inline version for the page: only used for animated scenes, so their animations stay cheap. */
const animated = (id: string, name: string, markup: string, fallback: string): Scene => ({ id, name, css: css(markup, fallback), svg: markup });

export const SCENES: Scene[] = [
  animated('desert-night', 'Desert night', desertNight, '#1d1d45'),
  animated('aurora', 'Northern lights', aurora, '#0f1d33'),
  { id: 'medieval', name: 'Medieval', css: css(medieval, '#6b5260') },
  { id: 'poker', name: 'Poker table', css: css(poker, '#174d38') },
  { id: 'royal', name: 'Royal red', css: css(royal, '#5f0f1e') },
  animated('space', 'Space', space, '#0b0d26'),
  animated('cabin', 'Cozy cabin', cabin, '#3d3a63'),
  { id: 'winter', name: 'Winter', css: css(winter, '#dfe7ef') },
  { id: 'christmas', name: 'Christmas', css: css(christmas, '#163b2e') },
  { id: 'summer', name: 'Summer peaks', css: css(summer, '#cfe5e2') },
];
