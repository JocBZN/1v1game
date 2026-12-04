import { getToken } from './api';

/** A picture to send along with a share (rendered by the server). */
export interface ShareCard {
  src: string;
  /** /api routes need the player's token */
  auth?: boolean;
  name: string;
}

const files = new Map<string, Promise<File | null>>();

/**
 * Starts downloading the share picture ahead of time: phones only open the share sheet right after
 * a tap, so the file must already be here when the button is pressed.
 */
export function prepareCard(card: ShareCard | null): Promise<File | null> {
  if (!card) return Promise.resolve(null);
  let p = files.get(card.src);
  if (!p) {
    const token = getToken();
    p = fetch(card.src, { headers: card.auth && token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => (b ? new File([b], card.name, { type: 'image/png' }) : null))
      .catch(() => null);
    files.set(card.src, p);
  }
  return p;
}

/**
 * Share text and link: with the picture where the phone can send files (WhatsApp, Instagram, TikTok),
 * the plain share sheet otherwise, the clipboard on computers.
 */
export async function shareWithCard(text: string, url: string, card: ShareCard | null): Promise<'shared' | 'copied' | 'cancelled'> {
  const full = `${text}\n${url}`;
  try {
    const file = card && typeof navigator.canShare === 'function' ? await prepareCard(card) : null;
    if (file && navigator.canShare({ files: [file] })) {
      // The link goes in the text: many apps drop the separate url field when a file is attached.
      await navigator.share({ files: [file], text: full });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title: '1v1game', text, url });
      return 'shared';
    }
    await navigator.clipboard.writeText(full);
    return 'copied';
  } catch {
    return 'cancelled'; // share sheet closed
  }
}

/** The daily grid as coloured squares for the message (outside the app, where emoji are fine). */
export function gridText(grid: { domain: string; cells: string }[]): string {
  const sq: Record<string, string> = { g: '\u{1F7E9}', y: '\u{1F7E8}', x: '⬜' };
  return grid.map((r) => [...r.cells].map((c) => sq[c] ?? sq.x).join('')).join('\n');
}

/** "Daily Duel · 4 Dec", score, place, streak and the grid. */
export function dailyShareText(d: { day: string; score: number; rank: number | null; players: number; streak: number; grid?: { domain: string; cells: string }[] | null }): string {
  const date = new Date(d.day + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const place = d.rank ? ` · #${d.rank} of ${d.players}` : '';
  const streak = d.streak > 1 ? ` · ${d.streak}-day streak` : '';
  const grid = d.grid?.length ? `\n${gridText(d.grid)}` : '';
  return `Daily Duel · ${date}\n${d.score.toLocaleString('en-US')} points${place}${streak}${grid}\nSame questions for you, can you beat me?`;
}
