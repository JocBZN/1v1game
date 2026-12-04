/**
 * Daily challenge: the same three games with the same questions for everyone, played solo against
 * the clock, once a day (Romania days). Scores go on a daily leaderboard; playing on consecutive days
 * builds a streak.
 */
import { nameColors } from './premium';
import crypto from 'node:crypto';
import { db } from './db';
import type { DomainId } from './domains';
import type { RoundPlan, SlotInit } from './duel/Duel';
import { availableDomains, getMode, pickDomains } from './modes';
import { RATING_TRACKS } from './domains';
import { createRng } from './rng';
import { roDay } from './visitors';
import type { DailyGrid } from './cards';

db.exec(`
CREATE TABLE IF NOT EXISTS daily_results (
  day         TEXT NOT NULL,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score       INTEGER NOT NULL DEFAULT 0,
  won         INTEGER NOT NULL DEFAULT 0,
  finished    INTEGER NOT NULL DEFAULT 0,
  started_at  INTEGER NOT NULL,
  PRIMARY KEY (day, user_id)
);
CREATE INDEX IF NOT EXISTS daily_results_score ON daily_results(day, finished, score DESC);
`);
// Spoiler-free answer grid for sharing (JSON DailyGrid), added later.
if (!(db.prepare('PRAGMA table_info(daily_results)').all() as { name: string }[]).some((c) => c.name === 'grid')) {
  db.exec('ALTER TABLE daily_results ADD COLUMN grid TEXT');
}

/** Games that never come up in the daily challenge (the Rubik's Cube is for private rooms only). */
const EXCLUDED: readonly DomainId[] = ['cube'];
export const DAILY_BOT_RATING = 1550;
export const DAILY_BOT_NAME = 'Solo';

export const today = (now = Date.now()) => roDay(now);

/** Next Romania midnight, for the "new challenge in…" countdown. */
export function nextDailyReset(now = Date.now()): number {
  const d = today(now);
  let t = now + 60_000;
  // step forward in 15-minute jumps, then refine: cheap and DST-safe
  while (today(t) === d) t += 15 * 60_000;
  let lo = t - 15 * 60_000, hi = t;
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (today(mid) === d) lo = mid;
    else hi = mid;
  }
  return hi;
}

const seedOf = (day: string) => crypto.createHash('sha256').update('daily:' + day).digest().readUInt32LE(0);

/** The day's games and questions: identical for every player. */
export function dailyPlan(day: string): { opponent: SlotInit; plans: RoundPlan[]; domains: DomainId[] } {
  const rng = createRng(seedOf(day));
  const pool = availableDomains().filter((d) => !EXCLUDED.includes(d)).sort();
  const domains = pickDomains(rng, 3, pool);
  const plans = domains.map((domain) => {
    const mode = getMode(domain);
    const content = mode.generateRound(rng);
    // nobody on the other side: an empty slot that is done from the start, so each round ends when you finish
    return { domain, content, scripts: [null, null] as RoundPlan['scripts'] };
  });
  const snap = { rating: DAILY_BOT_RATING, rd: 120, vol: 0.06 };
  const ratings = Object.fromEntries(RATING_TRACKS.map((t) => [t, { ...snap }])) as SlotInit['ratings'];
  return { opponent: { kind: 'bot', userId: null, name: DAILY_BOT_NAME, solo: true, ratings }, plans, domains };
}

export function hasPlayed(userId: number, day = today()): boolean {
  return !!db.prepare('SELECT 1 FROM daily_results WHERE day = ? AND user_id = ?').get(day, userId);
}

/** The attempt counts from the start: leaving half-way still uses today's go. */
export function startAttempt(userId: number, day = today(), now = Date.now()): boolean {
  return db.prepare('INSERT OR IGNORE INTO daily_results (day, user_id, started_at) VALUES (?, ?, ?)').run(day, userId, now).changes === 1;
}

export function finishAttempt(userId: number, day: string, score: number, won: boolean, grid?: DailyGrid) {
  db.prepare('UPDATE daily_results SET score = ?, won = ?, finished = 1, grid = ? WHERE day = ? AND user_id = ?').run(score, won ? 1 : 0, grid ? JSON.stringify(grid) : null, day, userId);
}

const prevDay = (day: string) => {
  const t = Date.parse(day + 'T12:00:00Z') - 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
};

/** Current streak (alive if the last played day is today or yesterday) and best ever. */
export function streakOf(userId: number, day = today()): { current: number; best: number; playedToday: boolean } {
  const days = (db.prepare('SELECT day FROM daily_results WHERE user_id = ? ORDER BY day DESC').all(userId) as { day: string }[]).map((r) => r.day);
  const set = new Set(days);
  const playedToday = set.has(day);
  let current = 0;
  let d = playedToday ? day : prevDay(day);
  while (set.has(d)) {
    current++;
    d = prevDay(d);
  }
  // best: longest run in the history
  let best = 0;
  let run = 0;
  let last: string | null = null;
  for (const x of [...days].reverse()) {
    run = last !== null && prevDay(x) === last ? run + 1 : 1;
    best = Math.max(best, run);
    last = x;
  }
  return { current, best: Math.max(best, current), playedToday };
}

export interface DailyRow { rank: number; name: string; score: number; won: boolean; premium: boolean; colors: string[] | null; frame: string | null; avatar: string | null; you: boolean }

export function leaderboard(day = today(), viewerId?: number, limit = 20): { rows: DailyRow[]; players: number; you: DailyRow | null } {
  const all = db.prepare(`
    SELECT r.user_id, r.score, r.won, u.nickname, u.premium, u.avatar_frame, u.avatar_icon, u.name_colors
    FROM daily_results r JOIN users u ON u.id = r.user_id
    WHERE r.day = ? AND r.finished = 1 ORDER BY r.score DESC, r.started_at ASC`).all(day) as {
    user_id: number; score: number; won: number; nickname: string; premium: number; avatar_frame: string | null; avatar_icon: string | null; name_colors: string | null;
  }[];
  const rows = all.map((r, i) => ({
    rank: i + 1, name: r.nickname, score: r.score, won: !!r.won, premium: !!r.premium, colors: nameColors(r.name_colors, r.premium), frame: r.avatar_frame, avatar: r.avatar_icon, you: r.user_id === viewerId,
  }));
  return { rows: rows.slice(0, limit), players: rows.length, you: rows.find((r) => r.you) ?? null };
}

/** Everything the home card and the daily screen need. */
export function dailyState(userId: number, now = Date.now()) {
  const day = today(now);
  const lb = leaderboard(day, userId);
  const mine = db.prepare('SELECT score, won, finished, grid FROM daily_results WHERE day = ? AND user_id = ?').get(day, userId) as
    | { score: number; won: number; finished: number; grid: string | null }
    | undefined;
  return {
    day,
    domains: dailyPlan(day).domains,
    resetsAt: nextDailyReset(now),
    played: mine ? { score: mine.score, won: !!mine.won, finished: !!mine.finished, rank: lb.you?.rank ?? null, grid: mine.grid ? (JSON.parse(mine.grid) as DailyGrid) : null } : null,
    streak: streakOf(userId, day),
    players: lb.players,
    leaderboard: lb.rows,
    you: lb.you,
  };
}
