/**
 * The play streak: any finished duel or the daily challenge on a day (Romania days, like the daily)
 * keeps it alive. Every 7 days in a row pays STREAK_REWARD_COINS, and the first time also unlocks the
 * STREAK_ICON profile icon, which can't be bought.
 */
import { addCoins, db } from './db';
import { STREAK_ICON } from './icons';
import { roDay } from './visitors';

export const STREAK_DAYS = 7;
export const STREAK_REWARD_COINS = 100;
export { STREAK_ICON };

db.exec(`
CREATE TABLE IF NOT EXISTS play_days (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  PRIMARY KEY (user_id, day)
);
-- one row per reward paid: the streak it belongs to (its first day) and the length it reached
CREATE TABLE IF NOT EXISTS streak_rewards (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start   TEXT NOT NULL,
  days    INTEGER NOT NULL,
  at      INTEGER NOT NULL,
  PRIMARY KEY (user_id, start, days)
);
`);

// First start with this table: fill it from the daily challenge and the last 60 days of duels,
// so nobody loses the streak they already had.
if (!(db.prepare('SELECT 1 FROM play_days LIMIT 1').get())) {
  db.transaction(() => {
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'daily_results'").get()) {
      db.exec('INSERT OR IGNORE INTO play_days (user_id, day) SELECT user_id, day FROM daily_results');
    }
    const ins = db.prepare('INSERT OR IGNORE INTO play_days (user_id, day) VALUES (?, ?)');
    const rows = db.prepare(`SELECT p.user_id, d.created_at FROM duel_players p JOIN duels d ON d.id = p.duel_id
      WHERE p.kind = 'human' AND p.user_id IS NOT NULL AND d.created_at > ?`).all(Date.now() - 60 * 86_400_000) as { user_id: number; created_at: number }[];
    for (const r of rows) ins.run(r.user_id, roDay(r.created_at));
  })();
}

const stmtMark = db.prepare('INSERT OR IGNORE INTO play_days (user_id, day) VALUES (?, ?)');
/** Played something today: the streak goes on. */
export const markPlayed = (userId: number, day = roDay(Date.now())) => void stmtMark.run(userId, day);

export const prevDay = (day: string) => new Date(Date.parse(day + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10);

export interface Streak {
  current: number;
  best: number;
  playedToday: boolean;
  /** first day of the current streak (null without one) */
  start: string | null;
  /** days still to play for the next reward */
  toReward: number;
}

const stmtDays = db.prepare('SELECT day FROM play_days WHERE user_id = ? ORDER BY day DESC');
/** Current streak (alive if the last played day is today or yesterday) and best ever. */
export function streakOf(userId: number, day = roDay(Date.now())): Streak {
  const days = (stmtDays.all(userId) as { day: string }[]).map((r) => r.day);
  const set = new Set(days);
  const playedToday = set.has(day);
  let current = 0;
  let d = playedToday ? day : prevDay(day);
  let start: string | null = null;
  while (set.has(d)) {
    current++;
    start = d;
    d = prevDay(d);
  }
  let best = 0;
  let run = 0;
  let last: string | null = null;
  for (const x of [...days].reverse()) {
    run = last !== null && prevDay(x) === last ? run + 1 : 1;
    best = Math.max(best, run);
    last = x;
  }
  return { current, best: Math.max(best, current), playedToday, start, toReward: STREAK_DAYS - (current % STREAK_DAYS) };
}

export interface StreakReward {
  days: number;
  coins: number;
  /** the icon, the first time only */
  icon: string | null;
}

const stmtPaid = db.prepare('SELECT COUNT(*) AS n FROM streak_rewards WHERE user_id = ? AND start = ?');
const stmtPay = db.prepare('INSERT OR IGNORE INTO streak_rewards (user_id, start, days, at) VALUES (?, ?, ?, ?)');
const stmtHasIcon = db.prepare('SELECT 1 FROM user_icons WHERE user_id = ? AND icon_id = ?');
const stmtGiveIcon = db.prepare('INSERT OR IGNORE INTO user_icons (user_id, icon_id, bought_at) VALUES (?, ?, ?)');

/**
 * Pays what the current streak has earned and not been paid yet (7, 14, 21… days), once each.
 * Called after every game, so a reward missed one day (e.g. the daily left half-way) comes with the next game.
 */
export const claimStreakReward = db.transaction((userId: number, day = roDay(Date.now()), now = Date.now()): StreakReward | null => {
  const s = streakOf(userId, day);
  if (!s.start || s.current < STREAK_DAYS) return null;
  const earned = Math.floor(s.current / STREAK_DAYS);
  const paid = (stmtPaid.get(userId, s.start) as { n: number }).n;
  if (paid >= earned) return null;
  let coins = 0;
  for (let k = paid + 1; k <= earned; k++) {
    if (stmtPay.run(userId, s.start, k * STREAK_DAYS, now).changes) coins += STREAK_REWARD_COINS;
  }
  if (!coins) return null;
  addCoins(userId, coins);
  let icon: string | null = null;
  if (!stmtHasIcon.get(userId, STREAK_ICON)) {
    stmtGiveIcon.run(userId, STREAK_ICON, now);
    icon = STREAK_ICON;
  }
  return { days: earned * STREAK_DAYS, coins, icon };
});
