import { SCENES } from './scenes';
/**
 * Premium: one payment of $6.99 (Stripe, see payments.ts) unlocks, forever:
 *  - unlimited ranked duels (free accounts get FREE_DAILY_DUELS a day; friend duels and practice never count)
 *  - the premium characters and the avatar borders (frames)
 *  - no ads, a coloured name with a PRO badge, victory effects, detailed stats
 *
 * Shared with the client (catalogue and limits), so keep this file free of server-only imports.
 */

export const PREMIUM_PRICE = '$6.99';
export const FREE_DAILY_DUELS = 5;

/** The day a duel counts towards, in UTC (the limit resets at 00:00 UTC). */
export const utcDay = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
/** When today's free duels come back. */
export const nextUtcMidnight = (t = Date.now()) => {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
};

export interface Frame {
  id: string;
  name: string;
  /** true = needs Premium */
  premium: boolean;
}

/** Avatar borders. Drawn by the client (`client/src/components/Frame.tsx`). */
export const FRAMES: Frame[] = [
  { id: 'none', name: 'No border', premium: false },
  { id: 'prism', name: 'Holo prism', premium: true },
  { id: 'comet', name: 'Golden comet', premium: true },
  { id: 'gold', name: 'Gold', premium: true },
  { id: 'sunset', name: 'Sunset', premium: true },
  { id: 'ocean', name: 'Ocean spin', premium: true },
  { id: 'neon', name: 'Neon pulse', premium: true },
  { id: 'dashes', name: 'Orbit dashes', premium: true },
  { id: 'sparkle', name: 'Sparkles', premium: true },
  { id: 'flame', name: 'Flame', premium: true },
];
const FRAME_BY_ID = new Map(FRAMES.map((f) => [f.id, f]));
export const getFrame = (id: unknown): Frame | undefined => (typeof id === 'string' ? FRAME_BY_ID.get(id) : undefined);

export interface Background {
  id: string;
  name: string;
  /** true = needs Premium */
  premium: boolean;
  /** CSS `background` for the page behind the game */
  css: string;
  /** an illustrated scene (scenes.ts): the app adds a light, see-through column behind its content */
  scene?: boolean;
  /** inline SVG markup for an animated scene (the page draws it inline so only the moving parts repaint) */
  svg?: string;
}

/** Page backgrounds; 'default' is the normal cream page. Drawn by the client (App.tsx paints the body). */
// ---------- PRO name colours ----------
// A Premium player picks 1 to 3 colours for their name (3 = a gradient). Stored as "#rrggbb,#rrggbb".
export const MAX_NAME_COLORS = 3;
const HEX = /^#[0-9a-f]{6}$/;
/** Validated, normalised list (lowercase #rrggbb), or null if the input is not a valid 1–3 colour list. */
export function cleanNameColors(input: unknown): string[] | null {
  if (!Array.isArray(input) || input.length < 1 || input.length > MAX_NAME_COLORS) return null;
  const out = input.map((c) => (typeof c === 'string' ? c.trim().toLowerCase() : ''));
  return out.every((c) => HEX.test(c)) ? out : null;
}
/** What others see: the stored colours while Premium is active, otherwise nothing. */
export function nameColors(raw: string | null | undefined, premium: unknown): string[] | null {
  if (!premium || !raw) return null;
  return cleanNameColors(raw.split(','));
}

/** Plain colours and the grid are free for everyone; the illustrated scenes come with Premium. */
export const BACKGROUNDS: Background[] = [
  { id: 'default', name: 'Classic', premium: false, css: '#ffeecc' },
  { id: 'peach', name: 'Peach', premium: false, css: 'linear-gradient(160deg, #ffe1cf 0%, #ffc9b8 100%)' },
  { id: 'mint', name: 'Mint', premium: false, css: 'linear-gradient(160deg, #e3f7ec 0%, #bfe9d6 100%)' },
  { id: 'sky', name: 'Sky', premium: false, css: 'linear-gradient(180deg, #dff1ff 0%, #bcdcf5 100%)' },
  { id: 'lavender', name: 'Lavender', premium: false, css: 'linear-gradient(160deg, #efe6ff 0%, #d9c9f7 100%)' },
  { id: 'sunset', name: 'Sunset', premium: false, css: 'linear-gradient(170deg, #ffe7b3 0%, #ffc4a8 55%, #f7b2c4 100%)' },
  { id: 'aurora', name: 'Aurora', premium: false, css: 'linear-gradient(135deg, #d4f5ef 0%, #e2e0ff 50%, #ffe0ec 100%)' },
  { id: 'lagoon', name: 'Lagoon', premium: false, css: 'linear-gradient(160deg, #d2f0ef 0%, #a9e2e4 100%)' },
  { id: 'grid', name: 'Grid paper', premium: false, css: 'linear-gradient(#46425e12 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, #46425e12 1px, transparent 1px) 0 0 / 28px 28px, #fff7e8' },
  ...SCENES.map((sc) => ({ ...sc, premium: true, scene: true })),
];
const BG_BY_ID = new Map(BACKGROUNDS.map((b) => [b.id, b]));
export const getBackground = (id: unknown): Background | undefined => (typeof id === 'string' ? BG_BY_ID.get(id) : undefined);
