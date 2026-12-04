/**
 * "Beat my exact duel": every finished duel can be sent as a link (/vs/<code>). Whoever opens it plays
 * the same rounds, same questions, against a replay of the sender's answers with their original timing.
 * Unrated, outside the daily limit, one try per person, links last CHALLENGE_TTL_MS.
 */
import crypto from 'node:crypto';
import { db, getUserById } from './db';
import { isDomain, type DomainId } from './domains';
import type { Script } from './duel/Duel';
import type { RoundContent } from './modes/types';

export const CHALLENGE_TTL_MS = 30 * 86_400_000;

db.exec(`
CREATE TABLE IF NOT EXISTS challenges (
  code TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  -- the challenge these questions first came from (itself for a new duel): nobody plays the same questions twice
  root TEXT NOT NULL,
  source TEXT NOT NULL,
  rounds TEXT NOT NULL,
  total INTEGER NOT NULL,
  round_wins INTEGER NOT NULL,
  rating REAL NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS challenges_user ON challenges(user_id);
CREATE INDEX IF NOT EXISTS challenges_root ON challenges(root);
CREATE TABLE IF NOT EXISTS challenge_plays (
  code TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  root TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  -- from the player's side: W = beat the sender
  result TEXT,
  player_total INTEGER,
  owner_total INTEGER,
  player_rounds INTEGER,
  owner_rounds INTEGER,
  -- the sender saw (or closed) the card on their home screen
  seen INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (code, user_id)
);
CREATE INDEX IF NOT EXISTS challenge_plays_root ON challenge_plays(root, user_id);
`);

/** One round of a challenge: the questions and the sender's answers. */
export interface ChallengeRound {
  domain: DomainId;
  content: RoundContent;
  script: Script;
  score: number;
}

export interface Challenge {
  code: string;
  userId: number;
  root: string;
  source: string;
  rounds: ChallengeRound[];
  total: number;
  roundWins: number;
  rating: number;
  createdAt: number;
}

interface ChallengeRow {
  code: string; user_id: number; root: string; source: string; rounds: string;
  total: number; round_wins: number; rating: number; created_at: number;
}

// No 0/O/1/I/L: codes get read out loud and typed.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;

export function normalizeChallengeCode(raw: unknown): string | null {
  const c = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return CODE_RE.test(c) ? c : null;
}

function newCode(): string {
  for (;;) {
    let c = '';
    for (let i = 0; i < 6; i++) c += ALPHABET[crypto.randomInt(ALPHABET.length)];
    if (!stmtGet.get(c)) return c;
  }
}

const stmtInsert = db.prepare(`INSERT INTO challenges (code, user_id, root, source, rounds, total, round_wins, rating, created_at)
  VALUES (@code, @user_id, @root, @source, @rounds, @total, @round_wins, @rating, @created_at)`);
const stmtGet = db.prepare('SELECT * FROM challenges WHERE code = ?');

export function createChallenge(c: { userId: number; root?: string | null; source: string; rounds: ChallengeRound[]; total: number; roundWins: number; rating: number; now?: number }): string {
  const code = newCode();
  stmtInsert.run({
    code,
    user_id: c.userId,
    root: c.root ?? code,
    source: c.source,
    rounds: JSON.stringify(c.rounds),
    total: Math.round(c.total),
    round_wins: c.roundWins,
    rating: c.rating,
    created_at: c.now ?? Date.now(),
  });
  return code;
}

export function getChallenge(code: string): Challenge | null {
  const r = stmtGet.get(code) as ChallengeRow | undefined;
  if (!r) return null;
  return {
    code: r.code, userId: r.user_id, root: r.root, source: r.source, rounds: JSON.parse(r.rounds),
    total: r.total, roundWins: r.round_wins, rating: r.rating, createdAt: r.created_at,
  };
}

export type ChallengeStatus = 'ok' | 'not_found' | 'expired' | 'own' | 'played' | 'seen';

const stmtPlayed = db.prepare('SELECT 1 FROM challenge_plays WHERE code = ? AND user_id = ?');
const stmtSeenRoot = db.prepare(`SELECT 1 FROM challenges WHERE root = ? AND user_id = ?
  UNION ALL SELECT 1 FROM challenge_plays WHERE root = ? AND user_id = ? LIMIT 1`);

/** Can this user play this challenge right now? */
export function challengeStatus(c: Challenge | null, userId: number, now = Date.now()): ChallengeStatus {
  if (!c) return 'not_found';
  if (now - c.createdAt > CHALLENGE_TTL_MS) return 'expired';
  if (c.userId === userId) return 'own';
  if (stmtPlayed.get(c.code, userId)) return 'played';
  // Already had these questions (sent or played a duel with the same rounds).
  if (stmtSeenRoot.get(c.root, userId, c.root, userId)) return 'seen';
  return 'ok';
}

const stmtStart = db.prepare('INSERT OR IGNORE INTO challenge_plays (code, user_id, root, started_at) VALUES (?, ?, ?, ?)');
/** Uses up the one try (a forfeit still counts). Returns false if it was already used. */
export function startChallengePlay(c: Challenge, userId: number, now = Date.now()): boolean {
  return stmtStart.run(c.code, userId, c.root, now).changes > 0;
}

const stmtFinish = db.prepare(`UPDATE challenge_plays SET finished_at = @at, result = @result, player_total = @pt, owner_total = @ot,
  player_rounds = @pr, owner_rounds = @or WHERE code = @code AND user_id = @user`);
export function finishChallengePlay(code: string, userId: number, r: { result: 'W' | 'L' | 'D'; playerTotal: number; ownerTotal: number; playerRounds: number; ownerRounds: number }, now = Date.now()) {
  stmtFinish.run({ at: now, result: r.result, pt: Math.round(r.playerTotal), ot: Math.round(r.ownerTotal), pr: r.playerRounds, or: r.ownerRounds, code, user: userId });
}

export interface InboxItem {
  code: string;
  player: string;
  /** from the sender's side */
  result: 'win' | 'loss' | 'draw';
  you: number;
  them: number;
  youRounds: number;
  themRounds: number;
  at: number;
}

const stmtInbox = db.prepare(`SELECT p.code, p.user_id, p.result, p.player_total, p.owner_total, p.player_rounds, p.owner_rounds, p.finished_at
  FROM challenge_plays p JOIN challenges c ON c.code = p.code
  WHERE c.user_id = ? AND p.finished_at IS NOT NULL AND p.seen = 0 AND p.finished_at > ?
  ORDER BY p.finished_at DESC LIMIT 5`);

/** Friends who played your duels since you last looked (newest first). */
export function challengeInbox(userId: number, now = Date.now()): InboxItem[] {
  const rows = stmtInbox.all(userId, now - CHALLENGE_TTL_MS) as {
    code: string; user_id: number; result: string; player_total: number; owner_total: number;
    player_rounds: number; owner_rounds: number; finished_at: number;
  }[];
  return rows.map((r) => ({
    code: r.code,
    player: getUserById(r.user_id)?.nickname ?? 'A friend',
    result: r.result === 'W' ? 'loss' : r.result === 'L' ? 'win' : 'draw',
    you: r.owner_total,
    them: r.player_total,
    youRounds: r.owner_rounds,
    themRounds: r.player_rounds,
    at: r.finished_at,
  }));
}

const stmtMarkSeen = db.prepare(`UPDATE challenge_plays SET seen = 1
  WHERE seen = 0 AND finished_at IS NOT NULL AND code IN (SELECT code FROM challenges WHERE user_id = ?)`);
export function markInboxSeen(userId: number) {
  stmtMarkSeen.run(userId);
}

const stmtPrunePlays = db.prepare('DELETE FROM challenge_plays WHERE code IN (SELECT code FROM challenges WHERE created_at < ?)');
const stmtPrune = db.prepare('DELETE FROM challenges WHERE created_at < ?');
/** Expired links (and their results) are deleted. */
export function pruneChallenges(now = Date.now()): number {
  const before = now - CHALLENGE_TTL_MS;
  return db.transaction(() => {
    stmtPrunePlays.run(before);
    return stmtPrune.run(before).changes;
  })();
}

/** What the landing page shows before playing. */
export function challengePreview(c: Challenge) {
  const u = getUserById(c.userId);
  return {
    code: c.code,
    by: u?.nickname ?? 'A friend',
    domains: c.rounds.map((r) => r.domain).filter(isDomain),
    total: c.total,
    roundWins: c.roundWins,
  };
}
