/**
 * Hints: one per item, asked for by the player, paid for with points. Taking a hint halves
 * whatever that item scores (see Duel.answer). Each helper is deterministic for an item, so
 * asking twice (or after a reconnect) gives the same hint.
 */
export const HINT_FACTOR = 0.5;

/** Small stable hash of a few numbers/strings, for picking "random" but repeatable details. */
function seed(...parts: (string | number)[]): number {
  let h = 2166136261;
  for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Multiple choice: take away two wrong options (50/50). */
export function choiceHint(item: { options: string[]; answer: number }, index: number): Record<string, unknown> | null {
  if (!Array.isArray(item.options) || typeof item.answer !== 'number' || item.options.length < 3) return null;
  const wrong = item.options.map((_, i) => i).filter((i) => i !== item.answer);
  const keep = wrong[Math.floor(seed(index, item.options.join()) * wrong.length)];
  return { remove: wrong.filter((i) => i !== keep) };
}

/** Number questions: a range that holds the answer (not centred on it). */
export function rangeHint(input: { kind: 'year' | 'log'; min: number; max: number }, answer: number, index: number): Record<string, unknown> {
  const f = 0.2 + seed(index, answer) * 0.6; // where the answer sits inside the range
  if (input.kind === 'year') {
    const width = Math.max(20, Math.round((2026 - answer) * 0.12 + 20));
    const low = Math.max(input.min, Math.round(answer - width * f));
    return { low, high: Math.min(input.max, low + width) };
  }
  const span = 5; // the range covers ×5
  const low = Math.max(input.min, answer / span ** f);
  return { low: +low.toPrecision(2), high: +Math.min(input.max, low * span).toPrecision(2) };
}

/** A point within ~500 km of the target, for "it's somewhere in this circle" hints. */
export function nearbyPoint(lon: number, lat: number, salt: number): [number, number] {
  const r = seed(salt, lon, lat);
  const bearing = r * Math.PI * 2;
  const d = (150 + r * 350) / 6371; // angular distance
  const φ1 = (lat * Math.PI) / 180, λ1 = (lon * Math.PI) / 180;
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(d) + Math.cos(φ1) * Math.sin(d) * Math.cos(bearing));
  const λ2 = λ1 + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(φ1), Math.cos(d) - Math.sin(φ1) * Math.sin(φ2));
  return [((((λ2 * 180) / Math.PI) + 540) % 360) - 180, (φ2 * 180) / Math.PI];
}
