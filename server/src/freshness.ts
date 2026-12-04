/**
 * "Same game, other questions": a player who meets a bot or a recorded opponent again should get
 * the same kind of game but questions they have not seen. Every round a person plays is stored
 * (round_recordings); from their recent rounds we keep the set of questions (trivia ids, question
 * texts, photos, flags, puzzles …) they have already had, and new rounds are drawn to avoid them.
 */
import { getRecentContent } from './db';
import type { DomainId } from './domains';
import { getMode } from './modes';
import type { RoundContent } from './modes/types';
import type { Rng } from './rng';

/** Fields that identify a question, most specific first. */
const ID_FIELDS = ['qid', 'img', 'code', 'fen', 'puzzleId', 'id', 'q', 'name', 'label', 'shape', 'rgb'] as const;

/** One key per question of a round, e.g. "trivia:geo12", "photo:https://…jpg", "flags:RO". */
export function itemKeys(domain: string, content: unknown): string[] {
  const items = (content as { items?: unknown[] } | null)?.items;
  if (!Array.isArray(items)) return [];
  const keys: string[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const o = it as Record<string, unknown>;
    const f = ID_FIELDS.find((k) => typeof o[k] === 'string' || typeof o[k] === 'number');
    if (f) keys.push(`${domain}:${String(o[f])}`);
    // timeline items hold several events
    else if (Array.isArray(o.events)) for (const e of o.events) if (e && typeof e === 'object' && 'label' in e) keys.push(`${domain}:${String((e as { label: unknown }).label)}`);
  }
  return keys;
}

const CACHE_MS = 10 * 60_000;
const cache = new Map<number, { at: number; keys: Set<string> }>();

/** Questions this player has had recently (cached for a few minutes, updated as they play). */
export function seenBy(userId: number | null | undefined): Set<string> {
  if (userId === null || userId === undefined) return new Set();
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.keys;
  const keys = new Set<string>();
  for (const r of getRecentContent(userId)) {
    try {
      for (const k of itemKeys(r.domain, JSON.parse(r.content))) keys.add(k);
    } catch {
      /* old or odd row */
    }
  }
  cache.set(userId, { at: Date.now(), keys });
  return keys;
}

/** Remember the questions of a round just played. */
export function noteSeen(userId: number, domain: string, content: unknown) {
  const s = cache.get(userId);
  if (s) for (const k of itemKeys(domain, content)) s.keys.add(k);
}

export const overlap = (domain: string, content: unknown, seen: ReadonlySet<string>) =>
  seen.size ? itemKeys(domain, content).filter((k) => seen.has(k)).length : 0;

/** A new round of `domain` with as few already-seen questions as possible (a few draws, best one kept). */
export function freshRound(domain: DomainId, rng: Rng, seen: ReadonlySet<string>, tries = 12): RoundContent {
  const mode = getMode(domain);
  let best = mode.generateRound(rng);
  let bestN = overlap(domain, best, seen);
  for (let i = 1; i < tries && bestN > 0; i++) {
    const c = mode.generateRound(rng);
    const n = overlap(domain, c, seen);
    if (n < bestN) {
      best = c;
      bestN = n;
    }
  }
  return best;
}

/** How hard a round is on average (item stars, 1–5; 3 when a game has no stars). */
export function roundStars(content: RoundContent): number {
  const items = (content as { items?: unknown[] }).items ?? [];
  const stars = items.map((it) => {
    const s = it as { stars?: number; difficulty?: number; rare?: boolean };
    return s.stars ?? ({ 1: 2, 2: 3, 3: 4 } as Record<number, number>)[s.difficulty ?? 0] ?? (s.rare === true ? 4 : s.rare === false ? 2 : 3);
  });
  return stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : 3;
}

/** A fresh round that is also on the easy side: the easiest of `tries` fresh candidates (welcome duels). */
export function easyRound(domain: DomainId, rng: Rng, seen: ReadonlySet<string>, tries: number): RoundContent {
  let best = freshRound(domain, rng, seen);
  let bestKey = overlap(domain, best, seen) * 10 + roundStars(best);
  for (let i = 1; i < tries; i++) {
    const c = freshRound(domain, rng, seen);
    const key = overlap(domain, c, seen) * 10 + roundStars(c);
    if (key < bestKey) {
      best = c;
      bestKey = key;
    }
  }
  return best;
}

/** Union of what several players have seen (a live or friend duel). */
export function seenByAll(...userIds: number[]): Set<string> {
  const out = new Set<string>();
  for (const u of userIds) for (const k of seenBy(u)) out.add(k);
  return out;
}
