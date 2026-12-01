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
  { id: 'league', name: 'League colour', premium: false },
  { id: 'gold', name: 'Gold', premium: true },
  { id: 'sunset', name: 'Sunset', premium: true },
  { id: 'ocean', name: 'Ocean spin', premium: true },
  { id: 'neon', name: 'Neon pulse', premium: true },
  { id: 'dashes', name: 'Orbit dashes', premium: true },
  { id: 'double', name: 'Double ring', premium: true },
  { id: 'sparkle', name: 'Sparkles', premium: true },
  { id: 'flame', name: 'Flame', premium: true },
];
const FRAME_BY_ID = new Map(FRAMES.map((f) => [f.id, f]));
export const getFrame = (id: unknown): Frame | undefined => (typeof id === 'string' ? FRAME_BY_ID.get(id) : undefined);
