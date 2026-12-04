import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { SERVER_ROOT } from './paths';
import { RATING_TRACKS, type DomainId, type RatingTrack } from './domains';

import { CONTENT_VERSION, DEFAULT_RATING, DEFAULT_RD, DEFAULT_VOL } from './constants';
export { DEFAULT_RATING, DEFAULT_RD, DEFAULT_VOL };

const dbPath = process.env.DB_PATH ?? path.join(SERVER_ROOT, 'db', 'duel.sqlite');
if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname    TEXT NOT NULL UNIQUE COLLATE NOCASE,
  token       TEXT NOT NULL UNIQUE,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ratings (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  track    TEXT NOT NULL,           -- 'general' | domain id
  rating   REAL NOT NULL,
  rd       REAL NOT NULL,
  vol      REAL NOT NULL,
  wins     INTEGER NOT NULL DEFAULT 0,
  losses   INTEGER NOT NULL DEFAULT 0,
  draws    INTEGER NOT NULL DEFAULT 0,
  games    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, track)
);
CREATE INDEX IF NOT EXISTS idx_ratings_track ON ratings(track, rating DESC);

CREATE TABLE IF NOT EXISTS duels (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  INTEGER NOT NULL,
  domains     TEXT NOT NULL,        -- JSON array of domain ids actually played
  rounds      TEXT NOT NULL,        -- JSON: [{domain, scores:[a,b]}]
  forfeit     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS duel_players (
  duel_id        INTEGER NOT NULL REFERENCES duels(id) ON DELETE CASCADE,
  slot           INTEGER NOT NULL,  -- 0 | 1
  user_id        INTEGER REFERENCES users(id) ON DELETE SET NULL, -- null for bots
  kind           TEXT NOT NULL,     -- 'human' | 'ghost' | 'bot'
  name           TEXT NOT NULL,
  result         TEXT NOT NULL,     -- 'W' | 'L' | 'D'
  rounds_won     INTEGER NOT NULL,
  total_score    INTEGER NOT NULL,
  rating_before  REAL NOT NULL,
  rating_after   REAL NOT NULL,
  changes        TEXT NOT NULL,     -- JSON: {track: {before, after}}
  PRIMARY KEY (duel_id, slot)
);
CREATE INDEX IF NOT EXISTS idx_duel_players_user ON duel_players(user_id, duel_id DESC);

-- Every round a real human plays is recorded so it can be replayed as a ghost.
CREATE TABLE IF NOT EXISTS round_recordings (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  domain          TEXT NOT NULL,
  content_key     TEXT NOT NULL,    -- hash of the round content
  content         TEXT NOT NULL,    -- JSON, full server-side content (incl. answers)
  events          TEXT NOT NULL,    -- JSON: [{t, item, points, correct, done}]
  score           INTEGER NOT NULL,
  duration_ms     INTEGER NOT NULL,
  rating          REAL NOT NULL,    -- domain rating snapshot
  rd              REAL NOT NULL,
  general_rating  REAL NOT NULL,    -- general rating snapshot
  general_rd      REAL NOT NULL,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rec_domain ON round_recordings(domain, general_rating);
CREATE INDEX IF NOT EXISTS idx_rec_user ON round_recordings(user_id, domain);

-- How often real players get each trivia question right (drives the live 1–5 star difficulty).
CREATE TABLE IF NOT EXISTS question_stats (
  qid      TEXT PRIMARY KEY,
  seen     INTEGER NOT NULL DEFAULT 0,
  correct  INTEGER NOT NULL DEFAULT 0
);
`);

const stmtQStat = db.prepare(`
  INSERT INTO question_stats (qid, seen, correct) VALUES (?, 1, ?)
  ON CONFLICT(qid) DO UPDATE SET seen = seen + 1, correct = correct + excluded.correct`);
export function recordQuestionAnswer(qid: string, correct: boolean) {
  stmtQStat.run(qid, correct ? 1 : 0);
}
/** The user's latest duel results, newest first ('W' | 'L' | 'D'). Used for win/loss streaks. */
export function getRecentResults(userId: number, limit = 10): ('W' | 'L' | 'D')[] {
  const rows = db.prepare(`
    SELECT me.result FROM duel_players me JOIN duels d ON d.id = me.duel_id
    WHERE me.user_id = ? ORDER BY d.created_at DESC LIMIT ?`).all(userId, limit) as { result: 'W' | 'L' | 'D' }[];
  return rows.map((r) => r.result);
}
const stmtQStats = db.prepare('SELECT qid, seen, correct FROM question_stats');
export function getQuestionStats(): { qid: string; seen: number; correct: number }[] {
  return stmtQStats.all() as { qid: string; seen: number; correct: number }[];
}

// ---------- migrations (add columns to databases created by older versions) ----------
function addColumn(table: string, column: string, ddl: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}
// Content version of each recording (rows from before this column count as version 1).
addColumn('round_recordings', 'content_version', 'INTEGER NOT NULL DEFAULT 1');
// Guests play without an account; registered players have a password. Older nickname-only
// accounts (no password, not guests) keep working and can set a password by registering.
addColumn('users', 'is_guest', 'INTEGER NOT NULL DEFAULT 0');
addColumn('users', 'pass_hash', 'TEXT');
// Profile icon (see icons.ts) and coins to buy icons with; null icon = the letter avatar.
addColumn('users', 'avatar_icon', 'TEXT');
addColumn('users', 'coins', 'INTEGER NOT NULL DEFAULT 0');
// Premium (one payment, forever) and the avatar border it unlocks.
addColumn('users', 'premium', 'INTEGER NOT NULL DEFAULT 0');
addColumn('users', 'premium_at', 'INTEGER');
addColumn('users', 'avatar_frame', 'TEXT');
// Page background chosen by a Premium player (see BACKGROUNDS in premium.ts); null = the normal one.
addColumn('users', 'app_bg', 'TEXT');
addColumn('users', 'name_colors', 'TEXT');
db.exec("UPDATE users SET app_bg = NULL WHERE app_bg = 'dots'"); // Confetti background was removed
// Last time the app was open (for "visitors today" in /admin, not only players).
addColumn('users', 'last_seen', 'INTEGER');
// Country (ISO 3166 alpha-2) for the country leaderboard: guessed from the IP once, changeable in Profile.
addColumn('users', 'country', 'TEXT');
db.exec(`
CREATE TABLE IF NOT EXISTS purchases (
  order_id    TEXT PRIMARY KEY,           -- st_<payment intent> (webhooks can arrive twice)
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider    TEXT NOT NULL,
  status      TEXT NOT NULL,              -- 'paid' | 'refunded'
  total_cents INTEGER,
  currency    TEXT,
  email       TEXT,
  created_at  INTEGER NOT NULL
);
-- Ranked duels started per UTC day (free accounts are limited).
CREATE TABLE IF NOT EXISTS daily_duels (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day      TEXT NOT NULL,
  n        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
`);
db.exec(`
CREATE TABLE IF NOT EXISTS user_icons (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  icon_id  TEXT NOT NULL,
  bought_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, icon_id)
);`);
// The legendary "rainbow" icon became "fist": anyone who owned or used it keeps it under the new id.
db.exec(`UPDATE OR IGNORE user_icons SET icon_id = 'fist' WHERE icon_id = 'rainbow';
DELETE FROM user_icons WHERE icon_id = 'rainbow';
UPDATE users SET avatar_icon = 'fist' WHERE avatar_icon = 'rainbow';`);

// ---------- users ----------

export interface User {
  id: number;
  nickname: string;
  token: string;
  created_at: number;
  is_guest: number;
  pass_hash: string | null;
  avatar_icon?: string | null;
  coins?: number;
  premium?: number;
  premium_at?: number | null;
  avatar_frame?: string | null;
  name_colors?: string | null;
  app_bg?: string | null;
  country?: string | null;
}

const stmtInsertUser = db.prepare('INSERT INTO users (nickname, token, created_at, is_guest, pass_hash) VALUES (?, ?, ?, ?, ?)');
const stmtInsertRating = db.prepare(
  'INSERT OR IGNORE INTO ratings (user_id, track, rating, rd, vol) VALUES (?, ?, ?, ?, ?)',
);

export const createUser = db.transaction(
  (nickname: string, token: string, opts: { guest?: boolean; passHash?: string | null } = {}): User => {
    const now = Date.now();
    const isGuest = opts.guest ? 1 : 0;
    const passHash = opts.passHash ?? null;
    const info = stmtInsertUser.run(nickname, token, now, isGuest, passHash);
    const id = Number(info.lastInsertRowid);
    for (const t of RATING_TRACKS) stmtInsertRating.run(id, t, DEFAULT_RATING, DEFAULT_RD, DEFAULT_VOL);
    return { id, nickname, token, created_at: now, is_guest: isGuest, pass_hash: passHash };
  },
);

const stmtPruneGuests = db.prepare(`
  DELETE FROM users
  WHERE is_guest = 1 AND created_at < ?
    AND NOT EXISTS (SELECT 1 FROM duel_players dp WHERE dp.user_id = users.id)
    AND NOT EXISTS (SELECT 1 FROM round_recordings rr WHERE rr.user_id = users.id)`);
/** Deletes guest accounts created before `before` that never played (ratings cascade). Returns the count. */
export function pruneIdleGuests(before: number): number {
  return stmtPruneGuests.run(before).changes;
}

const stmtUpgradeUser = db.prepare('UPDATE users SET nickname = ?, pass_hash = ?, is_guest = 0 WHERE id = ?');
/** Guest (or legacy nickname-only account) → registered account; keeps id, token, ratings and history. */
export function upgradeUser(id: number, nickname: string, passHash: string) {
  stmtUpgradeUser.run(nickname, passHash, id);
}

const stmtUserByToken = db.prepare('SELECT * FROM users WHERE token = ?');
const stmtUserById = db.prepare('SELECT * FROM users WHERE id = ?');
const stmtUserByNick = db.prepare('SELECT * FROM users WHERE nickname = ?');

export const getUserByToken = (token: string) => stmtUserByToken.get(token) as User | undefined;
export const getUserById = (id: number) => stmtUserById.get(id) as User | undefined;
export const getUserByNickname = (nick: string) => stmtUserByNick.get(nick) as User | undefined;

// ---------- profile icons + password ----------

const stmtOwnedIcons = db.prepare('SELECT icon_id FROM user_icons WHERE user_id = ? ORDER BY bought_at');
const stmtHasIcon = db.prepare('SELECT 1 FROM user_icons WHERE user_id = ? AND icon_id = ?');
const stmtAddIcon = db.prepare('INSERT OR IGNORE INTO user_icons (user_id, icon_id, bought_at) VALUES (?, ?, ?)');
const stmtSpend = db.prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?');
const stmtCoins = db.prepare('SELECT coins FROM users WHERE id = ?');
const stmtSetIcon = db.prepare('UPDATE users SET avatar_icon = ? WHERE id = ?');
const stmtAddCoins = db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?');

export const ownedIcons = (userId: number) => (stmtOwnedIcons.all(userId) as { icon_id: string }[]).map((r) => r.icon_id);
export const ownsIcon = (userId: number, iconId: string) => !!stmtHasIcon.get(userId, iconId);
export const getCoins = (userId: number) => ((stmtCoins.get(userId) as { coins: number } | undefined)?.coins ?? 0);
export const setAvatarIcon = (userId: number, iconId: string | null) => void stmtSetIcon.run(iconId, userId);
/** For the future coin rewards (and tests). */
export const addCoins = (userId: number, amount: number) => void stmtAddCoins.run(amount, userId);

/** Pay `price` coins and own the icon, atomically. */
export const buyIcon = db.transaction((userId: number, iconId: string, price: number): 'ok' | 'owned' | 'not_enough_coins' => {
  if (ownsIcon(userId, iconId)) return 'owned';
  if (price > 0 && stmtSpend.run(price, userId, price).changes === 0) return 'not_enough_coins';
  stmtAddIcon.run(userId, iconId, Date.now());
  return 'ok';
});

const stmtSetPassword = db.prepare('UPDATE users SET pass_hash = ?, token = ? WHERE id = ?');
/** New password and a new session token (other devices are signed out). */
export function setPassword(userId: number, passHash: string, token: string) {
  stmtSetPassword.run(passHash, token, userId);
}

// ---------- premium ----------

const stmtSetPremium = db.prepare('UPDATE users SET premium = ?, premium_at = ? WHERE id = ?');
const stmtSetFrame = db.prepare('UPDATE users SET avatar_frame = ? WHERE id = ?');
const stmtSetBg = db.prepare('UPDATE users SET app_bg = ? WHERE id = ?');
const stmtSetNameColors = db.prepare('UPDATE users SET name_colors = ? WHERE id = ?');
export const setNameColors = (userId: number, colors: string[] | null) => void stmtSetNameColors.run(colors ? colors.join(',') : null, userId);
export const setAppBackground = (userId: number, bg: string | null) => void stmtSetBg.run(bg, userId);

// Premium given by hand (no purchase): only the account that already exists with exactly this
// nickname (same capitals), created before the cutoff, so a new account can never pick it up.
export const COMPED_PREMIUM = { nickname: 'Honduras', createdBefore: Date.UTC(2026, 11, 2, 21) };
const stmtComp = db.prepare('UPDATE users SET premium = 1, premium_at = COALESCE(premium_at, ?) WHERE nickname = ? COLLATE BINARY AND is_guest = 0 AND created_at < ? AND premium = 0');
/** More accounts given Premium by hand, same rules. */
export const MORE_COMPED = [{ nickname: 'Slobozaur', createdBefore: Date.UTC(2026, 11, 3, 8, 45) }];
export function grantCompedPremium() {
  stmtComp.run(Date.now(), COMPED_PREMIUM.nickname, COMPED_PREMIUM.createdBefore);
  for (const c of MORE_COMPED) stmtComp.run(Date.now(), c.nickname, c.createdBefore);
}
grantCompedPremium();
const stmtPurchase = db.prepare(`
  INSERT INTO purchases (order_id, user_id, provider, status, total_cents, currency, email, created_at)
  VALUES (@order_id, @user_id, @provider, @status, @total_cents, @currency, @email, @created_at)
  ON CONFLICT(order_id) DO UPDATE SET status = excluded.status`);
const stmtPaidOrders = db.prepare("SELECT COUNT(*) AS n FROM purchases WHERE user_id = ? AND status = 'paid'");
const stmtDailyGet = db.prepare('SELECT n FROM daily_duels WHERE user_id = ? AND day = ?');
const stmtDailyInc = db.prepare(`
  INSERT INTO daily_duels (user_id, day, n) VALUES (?, ?, 1)
  ON CONFLICT(user_id, day) DO UPDATE SET n = n + 1`);
const stmtDailyPrune = db.prepare('DELETE FROM daily_duels WHERE day < ?');

/** Rewarded ads: each one watched gives back one free ranked duel, up to REWARDED_PER_DAY a day. */
export const REWARDED_PER_DAY = 3;
db.exec('CREATE TABLE IF NOT EXISTS ad_rewards (user_id INTEGER NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day))');
const stmtRewardGet = db.prepare('SELECT n FROM ad_rewards WHERE user_id = ? AND day = ?');
const stmtRewardInc = db.prepare('INSERT INTO ad_rewards (user_id, day, n) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET n = n + 1');
const stmtDailyDec = db.prepare('UPDATE daily_duels SET n = MAX(0, n - 1) WHERE user_id = ? AND day = ?');
export const grantRewardedDuel = db.transaction((userId: number, day: string): { ok: boolean; count: number } => {
  const n = (stmtRewardGet.get(userId, day) as { n: number } | undefined)?.n ?? 0;
  if (n >= REWARDED_PER_DAY) return { ok: false, count: n };
  stmtRewardInc.run(userId, day);
  stmtDailyDec.run(userId, day);
  return { ok: true, count: n + 1 };
});

const stmtGetPurchase = db.prepare('SELECT user_id, status FROM purchases WHERE order_id = ?');
export const getPurchase = (orderId: string) => stmtGetPurchase.get(orderId) as { user_id: number; status: string } | undefined;

const stmtSeen = db.prepare('UPDATE users SET last_seen = ? WHERE id = ?');
const lastWrite = new Map<number, number>();
/** Marks the user as seen now (written at most once a minute per user). */
export function touchLastSeen(userId: number, now = Date.now()) {
  if (now - (lastWrite.get(userId) ?? 0) < 60_000) return;
  lastWrite.set(userId, now);
  if (lastWrite.size > 50_000) lastWrite.clear();
  stmtSeen.run(now, userId);
}

export const setAvatarFrame = (userId: number, frame: string | null) => void stmtSetFrame.run(frame, userId);

/** Record an order and turn Premium on (paid) or off (refunded, unless another paid order exists). */
export const recordPurchase = db.transaction((p: {
  orderId: string; userId: number; provider: string; status: 'paid' | 'refunded';
  totalCents?: number | null; currency?: string | null; email?: string | null;
}) => {
  stmtPurchase.run({
    order_id: p.orderId, user_id: p.userId, provider: p.provider, status: p.status,
    total_cents: p.totalCents ?? null, currency: p.currency ?? null, email: p.email ?? null, created_at: Date.now(),
  });
  const paid = (stmtPaidOrders.get(p.userId) as { n: number }).n > 0;
  stmtSetPremium.run(paid ? 1 : 0, paid ? Date.now() : null, p.userId);
});

/** For tests and manual grants. */
export const setPremium = (userId: number, on: boolean) => void stmtSetPremium.run(on ? 1 : 0, on ? Date.now() : null, userId);

const stmtDuelCount = db.prepare("SELECT COUNT(*) AS n FROM duel_players WHERE user_id = ? AND kind = 'human'");
/** Duels this player has finished (any mode): the first few are the welcome duels. */
export const duelsPlayed = (userId: number) => (stmtDuelCount.get(userId) as { n: number }).n;
export const dailyDuels = (userId: number, day: string) => ((stmtDailyGet.get(userId, day) as { n: number } | undefined)?.n ?? 0);
export const countDailyDuel = (userId: number, day: string) => void stmtDailyInc.run(userId, day);
/** Old counters are useless after a day; keep the table small. */
export const pruneDailyDuels = (beforeDay: string) => stmtDailyPrune.run(beforeDay).changes;

// ---------- ratings ----------

export interface RatingRow {
  user_id: number;
  track: RatingTrack;
  rating: number;
  rd: number;
  vol: number;
  wins: number;
  losses: number;
  draws: number;
  games: number;
}

const stmtRatings = db.prepare('SELECT * FROM ratings WHERE user_id = ?');
const stmtRating = db.prepare('SELECT * FROM ratings WHERE user_id = ? AND track = ?');

export function getRatings(userId: number): Record<RatingTrack, RatingRow> {
  const rows = stmtRatings.all(userId) as RatingRow[];
  const out = {} as Record<RatingTrack, RatingRow>;
  for (const t of RATING_TRACKS) {
    out[t] = rows.find((r) => r.track === t) ?? {
      user_id: userId, track: t, rating: DEFAULT_RATING, rd: DEFAULT_RD, vol: DEFAULT_VOL,
      wins: 0, losses: 0, draws: 0, games: 0,
    };
  }
  return out;
}

export function getRating(userId: number, track: RatingTrack): RatingRow {
  const row = stmtRating.get(userId, track) as RatingRow | undefined;
  return row ?? {
    user_id: userId, track, rating: DEFAULT_RATING, rd: DEFAULT_RD, vol: DEFAULT_VOL,
    wins: 0, losses: 0, draws: 0, games: 0,
  };
}

const stmtUpsertRating = db.prepare(`
  INSERT INTO ratings (user_id, track, rating, rd, vol, wins, losses, draws, games)
  VALUES (@user_id, @track, @rating, @rd, @vol, @wins, @losses, @draws, @games)
  ON CONFLICT(user_id, track) DO UPDATE SET
    rating = excluded.rating, rd = excluded.rd, vol = excluded.vol,
    wins = excluded.wins, losses = excluded.losses, draws = excluded.draws, games = excluded.games
`);

export function saveRating(row: RatingRow) {
  stmtUpsertRating.run(row);
}

// ---------- leaderboard ----------

export interface LeaderboardRow {
  user_id: number;
  nickname: string;
  avatar_icon: string | null;
  premium: number;
  avatar_frame: string | null;
  name_colors: string | null;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  games: number;
}

const stmtTop = db.prepare(`
  SELECT r.user_id, u.nickname, u.avatar_icon, u.premium, u.avatar_frame, u.name_colors, r.rating, r.wins, r.losses, r.draws, r.games
  FROM ratings r JOIN users u ON u.id = r.user_id
  WHERE r.track = ? AND r.games > 0 AND u.is_guest = 0
  ORDER BY r.rating DESC, r.games DESC, u.id ASC
  LIMIT ?
`);
const stmtRank = db.prepare(`
  SELECT COUNT(*) + 1 AS rank FROM ratings r JOIN users u ON u.id = r.user_id
  WHERE r.track = ? AND r.games > 0 AND r.rating > ? AND u.is_guest = 0
`);
const stmtTopCountry = db.prepare(`
  SELECT r.user_id, u.nickname, u.avatar_icon, u.premium, u.avatar_frame, u.name_colors, r.rating, r.wins, r.losses, r.draws, r.games
  FROM ratings r JOIN users u ON u.id = r.user_id
  WHERE r.track = ? AND r.games > 0 AND u.is_guest = 0 AND u.country = ?
  ORDER BY r.rating DESC, r.games DESC, u.id ASC
  LIMIT ?
`);
const stmtRankCountry = db.prepare(`
  SELECT COUNT(*) + 1 AS rank FROM ratings r JOIN users u ON u.id = r.user_id
  WHERE r.track = ? AND r.games > 0 AND r.rating > ? AND u.is_guest = 0 AND u.country = ?
`);

/** The top players of a track, worldwide or (with a country code) in one country. */
export function getLeaderboard(track: RatingTrack, limit = 100, country?: string | null): LeaderboardRow[] {
  return (country ? stmtTopCountry.all(track, country, limit) : stmtTop.all(track, limit)) as LeaderboardRow[];
}

export function getRank(track: RatingTrack, rating: number, country?: string | null): number {
  return ((country ? stmtRankCountry.get(track, rating, country) : stmtRank.get(track, rating)) as { rank: number }).rank;
}

const stmtFillCountry = db.prepare('UPDATE users SET country = ? WHERE id = ? AND country IS NULL');
const stmtSetCountry = db.prepare('UPDATE users SET country = ? WHERE id = ?');
/** First visit: the country the IP points to (never overwrites one already set). */
export function fillUserCountry(userId: number, country: string) {
  if (/^[A-Z]{2}$/.test(country)) stmtFillCountry.run(country, userId);
}
/** Chosen in Profile. */
export function setUserCountry(userId: number, country: string) {
  stmtSetCountry.run(country, userId);
}

// ---------- duels ----------

export interface DuelPlayerRecord {
  slot: 0 | 1;
  userId: number | null;
  kind: 'human' | 'ghost' | 'bot';
  name: string;
  result: 'W' | 'L' | 'D';
  roundsWon: number;
  totalScore: number;
  ratingBefore: number;
  ratingAfter: number;
  changes: Record<string, { before: number; after: number }>;
}

const stmtInsertDuel = db.prepare('INSERT INTO duels (created_at, domains, rounds, forfeit) VALUES (?, ?, ?, ?)');
const stmtInsertDuelPlayer = db.prepare(`
  INSERT INTO duel_players (duel_id, slot, user_id, kind, name, result, rounds_won, total_score, rating_before, rating_after, changes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

export const saveDuel = db.transaction(
  (domains: DomainId[], rounds: { domain: DomainId; scores: [number, number] }[], forfeit: boolean, players: DuelPlayerRecord[]) => {
    const info = stmtInsertDuel.run(Date.now(), JSON.stringify(domains), JSON.stringify(rounds), forfeit ? 1 : 0);
    const duelId = Number(info.lastInsertRowid);
    for (const p of players) {
      stmtInsertDuelPlayer.run(
        duelId, p.slot, p.userId, p.kind, p.name, p.result, p.roundsWon, p.totalScore,
        p.ratingBefore, p.ratingAfter, JSON.stringify(p.changes),
      );
    }
    return duelId;
  },
);

const stmtRecentDuels = db.prepare(`
  SELECT d.id, d.created_at, d.domains, d.rounds, d.forfeit,
         me.slot AS my_slot, me.result, me.rounds_won, me.total_score, me.rating_before, me.rating_after, me.changes,
         op.name AS opp_name, op.kind AS opp_kind, op.rounds_won AS opp_rounds_won, op.total_score AS opp_total_score
  FROM duel_players me
  JOIN duels d ON d.id = me.duel_id
  JOIN duel_players op ON op.duel_id = me.duel_id AND op.slot <> me.slot
  WHERE me.user_id = ?
  ORDER BY d.id DESC
  LIMIT ?
`);

export function getRecentDuels(userId: number, limit = 10) {
  const rows = stmtRecentDuels.all(userId, limit) as any[];
  return rows.map((r) => ({
    id: r.id as number,
    createdAt: r.created_at as number,
    domains: JSON.parse(r.domains) as DomainId[],
    rounds: (JSON.parse(r.rounds) as { domain: DomainId; scores: [number, number] }[]).map((x) => ({
      domain: x.domain,
      mine: x.scores[r.my_slot],
      theirs: x.scores[1 - r.my_slot],
    })),
    forfeit: !!r.forfeit,
    result: r.result as 'W' | 'L' | 'D',
    roundsWon: r.rounds_won as number,
    oppRoundsWon: r.opp_rounds_won as number,
    totalScore: r.total_score as number,
    oppTotalScore: r.opp_total_score as number,
    ratingBefore: r.rating_before as number,
    ratingAfter: r.rating_after as number,
    opponent: r.opp_name as string,
    opponentAsync: r.opp_kind !== 'human',
  }));
}

// ---------- round recordings ----------

export interface RecordingRow {
  id: number;
  user_id: number;
  domain: DomainId;
  content_key: string;
  content: string;
  events: string;
  score: number;
  duration_ms: number;
  rating: number;
  rd: number;
  general_rating: number;
  general_rd: number;
  created_at: number;
}

const stmtInsertRecording = db.prepare(`
  INSERT INTO round_recordings (user_id, domain, content_key, content, events, score, duration_ms, rating, rd, general_rating, general_rd, created_at, content_version)
  VALUES (@user_id, @domain, @content_key, @content, @events, @score, @duration_ms, @rating, @rd, @general_rating, @general_rd, @created_at, ${CONTENT_VERSION})
`);

export function saveRecording(r: Omit<RecordingRow, 'id'>) {
  stmtInsertRecording.run(r);
}

/** Ghost candidates: other users with current-version recordings (the caller sorts them by rating). */
const stmtGhostCandidates = db.prepare(`
  SELECT rr.user_id, u.nickname, MAX(rr.id) AS last_id
  FROM round_recordings rr JOIN users u ON u.id = rr.user_id
  WHERE rr.user_id <> ? AND rr.content_version = ${CONTENT_VERSION}
  GROUP BY rr.user_id
`);

export function getGhostCandidates(excludeUserId: number) {
  return stmtGhostCandidates.all(excludeUserId) as { user_id: number; nickname: string; last_id: number }[];
}

const stmtRecordingById = db.prepare('SELECT * FROM round_recordings WHERE id = ?');
export const getRecordingById = (id: number) => stmtRecordingById.get(id) as RecordingRow | undefined;

/** Recordings of `ghostUserId` in `domain` whose content `viewerId` has not already played. */
const stmtGhostRecordings = db.prepare(`
  SELECT * FROM round_recordings
  WHERE user_id = ? AND domain = ? AND content_version = ${CONTENT_VERSION}
    AND content_key NOT IN (SELECT content_key FROM round_recordings WHERE user_id = ?)
  ORDER BY id DESC
  LIMIT 20
`);

export function getGhostRecordings(ghostUserId: number, domain: DomainId, viewerId: number) {
  return stmtGhostRecordings.all(ghostUserId, domain, viewerId) as RecordingRow[];
}

/** A player's most recent rounds (domain + content), to avoid giving them the same questions again. */
const stmtRecentContent = db.prepare('SELECT domain, content FROM round_recordings WHERE user_id = ? ORDER BY id DESC LIMIT ?');
export function getRecentContent(userId: number, limit = 300) {
  return stmtRecentContent.all(userId, limit) as { domain: string; content: string }[];
}
