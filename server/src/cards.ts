/**
 * Share pictures, drawn as SVG and rendered to PNG on the server (one look for every app):
 *  - a duel link's card: wide for chat previews (og:image), tall for Stories / sending as a photo;
 *  - the daily challenge result: score, place, streak and a spoiler-free grid of answers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { SERVER_ROOT } from './paths';
import { DOMAIN_NAMES, isDomain, type DomainId } from './domains';
import type { RoundRecording } from './duel/Duel';

const FONT_DIR = path.join(SERVER_ROOT, 'assets', 'fonts');
const FONTS = ['Inter-Medium.ttf', 'Inter-Bold.ttf', 'Inter-ExtraBold.ttf', 'BricolageGrotesque-ExtraBold.ttf']
  .map((f) => path.join(FONT_DIR, f))
  .filter((f) => fs.existsSync(f));

const C = {
  cream: '#ffeecc', slate: '#46425e', red: '#ff6973', teal: '#15788c', cyan: '#00b9be', peach: '#ffb0a3',
  soft: '#fff7e6', line: '#e6d9bf', muted: '#8a8499',
};
/** Same accent per game as in the app. */
const GAME_COLOR: Record<DomainId, string> = {
  trivia: C.peach, chess: C.cyan, flags: C.slate, cube: C.peach, split: C.red, color: C.cyan, golf: C.slate, timeline: C.red,
  opinion: C.peach, year: C.cyan, price: C.slate, followers: C.red, globe: C.cyan, photo: C.peach, vehicles: C.slate, where: C.red,
};
const onColor = (bg: string) => (bg === C.slate || bg === C.red || bg === C.teal ? '#ffffff' : C.slate);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const DISPLAY = `font-family="Bricolage Grotesque" font-weight="800"`;
const SANS = (w: 500 | 700 | 800) => `font-family="Inter" font-weight="${w}"`;
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
/** Font size that keeps `text` within `width` (rough average glyph width per font). */
const fit = (text: string, width: number, max: number, perChar = 0.56) => Math.min(max, Math.floor(width / Math.max(1, text.length * perChar)));

function shapes(w: number, h: number): string {
  // The app's soft floating shapes, in the corners.
  return `<circle cx="${w * 0.06}" cy="${h * 0.1}" r="${h * 0.16}" fill="#cfe6cf" opacity="0.7"/>
<rect x="${w * 0.84}" y="${h * 0.04}" width="${h * 0.2}" height="${h * 0.2}" rx="${h * 0.05}" fill="${C.peach}" opacity="0.45" transform="rotate(12 ${w * 0.9} ${h * 0.12})"/>
<circle cx="${w * 0.95}" cy="${h * 0.92}" r="${h * 0.13}" fill="${C.peach}" opacity="0.35"/>
<rect x="${w * 0.02}" y="${h * 0.8}" width="${h * 0.14}" height="${h * 0.14}" rx="${h * 0.035}" fill="#b9d6c0" opacity="0.55" transform="rotate(-14 ${w * 0.08} ${h * 0.87})"/>`;
}

const logo = (x: number, y: number, size: number, anchor = 'start') =>
  `<text x="${x}" y="${y}" ${DISPLAY} font-size="${size}" text-anchor="${anchor}" fill="${C.slate}">1v1<tspan fill="${C.red}">game</tspan></text>`;

function gameChip(d: DomainId, x: number, y: number, w: number, h: number, size: number): string {
  const bg = GAME_COLOR[d] ?? C.slate;
  const name = DOMAIN_NAMES[d] ?? d;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2.6}" fill="${bg}"/>
<text x="${x + w / 2}" y="${y + h / 2 + size * 0.36}" ${SANS(800)} font-size="${fit(name, w - 30, size, 0.6)}" text-anchor="middle" fill="${onColor(bg)}">${esc(name)}</text>`;
}

export interface ChallengeCard {
  by: string;
  total: number;
  domains: string[];
}

/** 1200×630: the picture chats show under a /vs/ link. */
export function challengeWideSvg(c: ChallengeCard): string {
  const W = 1200, H = 630;
  const games = c.domains.filter(isDomain);
  const by = `${c.by} scored`;
  const chips = games.map((d, i) => gameChip(d, 790, 170 + i * 104, 330, 80, 30)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${C.cream}"/>${shapes(W, H)}
${logo(80, 104, 54)}
<rect x="60" y="140" width="680" height="400" rx="44" fill="${C.slate}"/>
<text x="110" y="210" ${SANS(800)} font-size="24" letter-spacing="4" fill="${C.cream}" opacity="0.7">CHALLENGE</text>
<text x="110" y="270" ${DISPLAY} font-size="${fit(by, 580, 50, 0.55)}" fill="${C.cream}">${esc(by)}</text>
<text x="104" y="400" ${DISPLAY} font-size="${fit(fmt(c.total), 560, 150, 0.6)}" fill="${C.red}">${fmt(c.total)}</text>
<text x="110" y="470" ${SANS(700)} font-size="34" fill="${C.cream}">points. Can you beat it?</text>
<text x="955" y="146" ${SANS(800)} font-size="22" letter-spacing="3" text-anchor="middle" fill="${C.muted}">SAME ${games.length} GAMES</text>
${chips}
<rect x="790" y="${170 + games.length * 104 + 6}" width="330" height="64" rx="32" fill="${C.red}"/>
<text x="955" y="${170 + games.length * 104 + 47}" ${SANS(800)} font-size="23" text-anchor="middle" fill="#fff">One try · free · no sign-up</text>
<text x="${W - 70}" y="${H - 40}" ${SANS(700)} font-size="28" text-anchor="end" fill="${C.slate}">1v1game.net</text>
</svg>`;
}

/** 1080×1920: the same card for Stories, TikTok or sending as a photo. */
export function challengeTallSvg(c: ChallengeCard): string {
  const W = 1080, H = 1920;
  const games = c.domains.filter(isDomain);
  const chips = games.map((d, i) => gameChip(d, 150, 1060 + i * 150, 780, 118, 46)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${C.cream}"/>${shapes(W, H)}
${logo(W / 2, 230, 96, 'middle')}
<rect x="80" y="330" width="920" height="620" rx="64" fill="${C.slate}"/>
<text x="${W / 2}" y="430" ${SANS(800)} font-size="34" letter-spacing="6" text-anchor="middle" fill="${C.cream}" opacity="0.7">CHALLENGE</text>
<text x="${W / 2}" y="530" ${DISPLAY} font-size="${fit(c.by, 820, 84, 0.55)}" text-anchor="middle" fill="${C.cream}">${esc(c.by)}</text>
<text x="${W / 2}" y="600" ${SANS(700)} font-size="40" text-anchor="middle" fill="${C.cream}" opacity="0.85">scored</text>
<text x="${W / 2}" y="790" ${DISPLAY} font-size="${fit(fmt(c.total), 820, 210, 0.6)}" text-anchor="middle" fill="${C.red}">${fmt(c.total)}</text>
<text x="${W / 2}" y="880" ${SANS(700)} font-size="44" text-anchor="middle" fill="${C.cream}">points. Can you beat it?</text>
<text x="${W / 2}" y="1025" ${SANS(800)} font-size="32" letter-spacing="4" text-anchor="middle" fill="${C.muted}">SAME ${games.length} GAMES, SAME QUESTIONS</text>
${chips}
<rect x="150" y="${1060 + games.length * 150 + 40}" width="780" height="120" rx="60" fill="${C.red}"/>
<text x="${W / 2}" y="${1060 + games.length * 150 + 118}" ${SANS(800)} font-size="46" text-anchor="middle" fill="#fff">Play free on 1v1game.net</text>
<text x="${W / 2}" y="${H - 120}" ${SANS(700)} font-size="36" text-anchor="middle" fill="${C.slate}" opacity="0.8">One try · no sign-up · link in the message</text>
</svg>`;
}

/** One letter per question: g = right, y = some points, x = nothing. */
export type DailyGrid = { domain: DomainId; cells: string }[];

/** The spoiler-free answer grid of one recorded round. */
export function gridOfRound(rec: RoundRecording | undefined, items: number): string {
  let s = '';
  for (let i = 0; i < items; i++) {
    const evs = rec?.events.filter((e) => e.item === i) ?? [];
    const right = evs.some((e) => e.done && e.correct);
    const pts = evs.reduce((n, e) => n + e.points, 0);
    s += right ? 'g' : pts > 0 ? 'y' : 'x';
  }
  return s;
}

export interface DailyCard {
  day: string;
  score: number;
  rank: number | null;
  players: number;
  streak: number;
  grid: DailyGrid;
}

const CELL = { g: C.teal, y: C.peach, x: C.line } as Record<string, string>;

/** 1080×1920 daily result: score, place, streak and the grid (no answers given away). */
export function dailyTallSvg(d: DailyCard): string {
  const W = 1080, H = 1920;
  const date = new Date(d.day + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const rows = d.grid.map((r, i) => {
    const y = 1000 + i * 190;
    const n = r.cells.length || 1;
    const size = Math.min(100, Math.floor((820 - (n - 1) * 18) / n));
    const total = n * size + (n - 1) * 18;
    const x0 = (W - total) / 2;
    const cells = [...r.cells].map((c, k) => `<rect x="${x0 + k * (size + 18)}" y="${y + 40}" width="${size}" height="${size}" rx="${size * 0.22}" fill="${CELL[c] ?? C.line}"/>`).join('');
    return `<text x="${W / 2}" y="${y + 20}" ${SANS(800)} font-size="34" text-anchor="middle" fill="${C.slate}">${esc(DOMAIN_NAMES[r.domain] ?? r.domain)}</text>${cells}`;
  }).join('');
  const place = d.rank ? `#${d.rank} of ${fmt(d.players)}` : `${fmt(d.players)} played`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${C.cream}"/>${shapes(W, H)}
${logo(W / 2, 200, 96, 'middle')}
<rect x="80" y="290" width="920" height="600" rx="64" fill="${C.slate}"/>
<text x="${W / 2}" y="390" ${SANS(800)} font-size="36" letter-spacing="6" text-anchor="middle" fill="${C.cream}" opacity="0.7">DAILY DUEL · ${esc(date.toUpperCase())}</text>
<text x="${W / 2}" y="590" ${DISPLAY} font-size="${fit(fmt(d.score), 820, 220, 0.6)}" text-anchor="middle" fill="${C.red}">${fmt(d.score)}</text>
<text x="${W / 2}" y="670" ${SANS(700)} font-size="44" text-anchor="middle" fill="${C.cream}">points</text>
<text x="${W / 2}" y="790" ${SANS(800)} font-size="52" text-anchor="middle" fill="${C.cream}">${esc(place)}${d.streak > 1 ? ` · ${d.streak}-day streak` : ''}</text>
${rows}
<rect x="150" y="${H - 300}" width="780" height="120" rx="60" fill="${C.red}"/>
<text x="${W / 2}" y="${H - 222}" ${SANS(800)} font-size="46" text-anchor="middle" fill="#fff">Your turn on 1v1game.net</text>
<text x="${W / 2}" y="${H - 100}" ${SANS(700)} font-size="34" text-anchor="middle" fill="${C.slate}" opacity="0.8">A new daily challenge every day</text>
</svg>`;
}

/** Recently rendered PNGs (cards don't change once made). */
const cache = new Map<string, Buffer>();
export function renderPng(key: string, svg: string): Buffer {
  const hit = cache.get(key);
  if (hit) return hit;
  const png = new Resvg(svg, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' } }).render().asPng();
  cache.set(key, png);
  if (cache.size > 300) cache.delete(cache.keys().next().value!);
  return png;
}

