import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import { addCoins, countDailyDuel, dailyDuels, duelsPlayed, pruneDailyDuels, db, getQuestionStats, getRating, getRatings, getRecentResults, getUserById, recordQuestionAnswer, saveDuel, saveRating, type DuelPlayerRecord, type User } from './db';
import { RATING_TRACKS, isDomain, type DomainId, type RatingTrack } from './domains';
import { Duel, type DuelSummary, type RatingSnap, type RoundPlan, type RoundRecording, type Slot, type SlotInit } from './duel/Duel';
import { challengeStatus, createChallenge, finishChallengePlay, getChallenge, normalizeChallengeCode, pruneChallenges, startChallengePlay, type ChallengeRound } from './challenges';
import { computeRatingUpdates } from './duel/results';
import { buildBotDuel, buildGhostDuel, recordRound, welcomeLevel } from './ghost';
import { claimStreakReward, markPlayed, type StreakReward } from './streak';
import { notifyDuelPlayed } from './push';
import { freshRound, seenBy, seenByAll } from './freshness';

/** Recorded ("async") opponents are on hold: Play gives a live player or a bot. ASYNC_OPPONENTS=1 brings them back. */
const ASYNC_OPPONENTS = process.env.ASYNC_OPPONENTS === '1';
/** Search time before a bot: none when the site is quiet (3 people or fewer), 7 s when more are online. */
/** Search for a real person for 15 s before handing out a bot (GHOST_AFTER_MS overrides, e.g. in tests). */
/** A brand-new player's first duel: how long to look for a live person before the bot. */
export const FIRST_DUEL_WAIT_MS = 2000;
/** A player's very first duel only uses games with a clear right answer (no chess, cube or estimates). */
export const FIRST_DUEL_GAMES: readonly string[] = ['trivia', 'flags', 'where', 'globe', 'color', 'golf', 'timeline', 'vehicles'];
export const searchTimeMs = () => (process.env.GHOST_AFTER_MS ? Number(process.env.GHOST_AFTER_MS) : 15_000);
import { leagueFor } from './leagues';
import { gridOfRound, type DailyGrid } from './cards';
import { capture } from './analytics';
import { Matchmaker, type QueueEntry } from './matchmaking';
import { availableDomains, getMode, pickDomains } from './modes';
import { createRng, type Rng } from './rng';
import { FREE_DAILY_DUELS, nameColors, nextUtcMidnight, utcDay } from './premium';
import { starsFromRate } from './modes/scoring';
import { setLiveStars, type TriviaContent } from './modes/trivia';

/** Recompute each trivia question's live star difficulty from real answer rates. */
function refreshLiveStars() {
  const m = new Map<string, number>();
  for (const s of getQuestionStats()) {
    const st = starsFromRate(s.seen, s.correct);
    if (st !== null) m.set(s.qid, st);
  }
  setLiveStars(m);
}
import { Rooms } from './rooms';
import { dailyPlan, finishAttempt, hasPlayed, leaderboard, startAttempt, streakOf, today as dailyToday } from './daily';

function snapshot(userId: number): Record<RatingTrack, RatingSnap> {
  const rows = getRatings(userId);
  const out = {} as Record<RatingTrack, RatingSnap>;
  for (const t of RATING_TRACKS) out[t] = { rating: rows[t].rating, rd: rows[t].rd, vol: rows[t].vol };
  return out;
}

/** How a duel came about, for analytics. */
interface DuelMeta {
  /** challenge = playing a friend's exact duel from a link; challenge_new = a fresh unrated duel made to be sent */
  mode: 'live' | 'ghost' | 'bot' | 'friend' | 'practice' | 'daily' | 'challenge' | 'challenge_new';
  /** ms each human spent in the queue (ranked duels) */
  waitMs?: Record<number, number>;
}

type DuelExtra = {
  friendly?: boolean;
  /** Paid by this game: 7 (14, 21…) days in a row. */
  streakReward?: StreakReward;
  /** Practice duel against a bot on one chosen game. */
  practice?: DomainId;
  ratingChanges?: Record<string, { before: number; after: number }>;
  league?: { before: string; after: string };
  ratingFactors?: { streak: number };
  /** Coins earned in this duel (see COINS). */
  coins?: number;
  /** Daily challenge result: score, place and streak. */
  daily?: { day: string; score: number; rank: number | null; players: number; streak: number; best: number; grid: DailyGrid };
  /** This duel as a link others can play (code null when it can't be replayed, e.g. a forfeit); vs = whose duel you just played. */
  challenge?: { code: string | null; vs?: string; fresh?: boolean };
} | null;

/**
 * Coins for a finished ranked duel or daily challenge: 3 for a win, 1 for a loss (2 for a draw).
 * Nothing for friend rooms and practice (they could be farmed), nor for the player who forfeits.
 */
export const COINS = { win: 3, loss: 1, draw: 2 } as const;
export function coinsFor(slot: Slot, summary: Pick<DuelSummary, 'winner' | 'forfeitSlot'>): number {
  if (summary.forfeitSlot === slot) return 0;
  return summary.winner === null ? COINS.draw : summary.winner === slot ? COINS.win : COINS.loss;
}

/** Games left out of normal matches; they only come up in private rooms. */
export const PRIVATE_ONLY: readonly DomainId[] = ['cube'];
/** Chance that a private-room duel includes the Rubik's Cube (when the host allows it). */
export const CUBE_ROOM_CHANCE = 0.01;

/**
 * A private room's three games: from the host's list, with the Rubik's Cube only rarely
 * (1% of duels) unless it is the only game left on.
 */
export function friendDomains(rng: Rng, allowed?: readonly DomainId[]): DomainId[] {
  const list = allowed?.length ? [...allowed] : availableDomains();
  const others = list.filter((d) => !PRIVATE_ONLY.includes(d));
  if (!others.length) return pickDomains(rng, 3, list);
  const picks = pickDomains(rng, 3, others);
  if (list.includes('cube') && rng.chance(CUBE_ROOM_CHANCE)) picks[rng.int(0, picks.length - 1)] = 'cube';
  return picks;
}

/** Orchestrates queue → duel → results. */
export class GameServer {
  private mm: Matchmaker;
  /** Active duel per user (humans only). */
  private duels = new Map<number, Duel>();
  /** Kind of each running duel (live dashboard). */
  private duelModes = new WeakMap<Duel, DuelMeta['mode']>();
  readonly rooms: Rooms;

  constructor(private io: Server) {
    this.rooms = new Rooms({
      emit: (userId, event, data) => this.emit(userId, event, data),
      nameOf: (userId) => getUserById(userId)?.nickname ?? 'Player',
      startDuel: (hostId, guestId, onEnd, allowed) => this.startFriendDuel(hostId, guestId, onEnd, allowed),
    });
    setInterval(() => this.rooms.sweep(), 10_000).unref();
    this.mm = new Matchmaker(
      (a, b) => this.startHumanDuel(a, b),
      (a) => this.startGhostDuel(a),
      { botAfterMs: searchTimeMs },
    );
    this.mm.start();
    refreshLiveStars();
    setInterval(refreshLiveStars, 10 * 60_000).unref();
    // Daily duel counters older than yesterday are no longer needed.
    setInterval(() => pruneDailyDuels(utcDay(Date.now() - 2 * 86_400_000)), 60 * 60_000).unref();
    // Challenge links last 30 days.
    setInterval(() => pruneChallenges(), 60 * 60_000).unref();
  }

  private emit(userId: number, event: string, data?: unknown) {
    this.io.to(`user:${userId}`).emit(event, data);
  }

  /** Returns false when the user has no duel in progress (the client may hold a stale one, e.g. after a server restart). */
  onConnect(user: User): boolean {
    const duel = this.duels.get(user.id);
    if (duel) duel.reconnected(user.id);
    this.rooms.online(user.id);
    return !!duel;
  }

  onDisconnect(user: User) {
    if (this.mm.has(user.id)) capture(user.id, 'queue_abandoned', { reason: 'disconnect' });
    if (this.duels.has(user.id)) capture(user.id, 'duel_disconnected');
    this.mm.leave(user.id);
    this.duels.get(user.id)?.disconnected(user.id);
    this.rooms.offline(user.id);
  }

  /** Game each queued player banned for their next duel (null = no ban). */
  private bans = new Map<number, DomainId | null>();

  /** What everyone is doing right now (for /admin). */
  liveState() {
    const running = new Set(this.duels.values());
    const modes: Record<string, number> = {};
    for (const d of running) {
      const m = this.duelModes.get(d) ?? 'live';
      modes[m] = (modes[m] ?? 0) + 1;
    }
    const status = (userId: number): 'duel' | 'searching' | 'room' | 'home' =>
      this.duels.has(userId) ? 'duel' : this.mm.has(userId) ? 'searching' : this.rooms.roomOf(userId) ? 'room' : 'home';
    return { duels: running.size, playersInDuels: this.duels.size, searching: this.mm.size, modes, status };
  }

  joinQueue(user: User, ban?: unknown) {
    this.bans.set(user.id, isDomain(ban) ? ban : null);
    if (this.duels.has(user.id)) {
      this.duels.get(user.id)!.reconnected(user.id);
      return;
    }
    // Free accounts get FREE_DAILY_DUELS ranked duels a day; Premium is unlimited.
    const fresh = getUserById(user.id);
    const used = dailyDuels(user.id, utcDay());
    if (!fresh?.premium && used >= FREE_DAILY_DUELS) {
      capture(user.id, 'daily_limit_hit', { used, is_guest: !!user.is_guest });
      this.emit(user.id, 'queue:limit', { used, limit: FREE_DAILY_DUELS, resetsAt: nextUtcMidnight() });
      return;
    }
    // In a private room: never a random opponent, never a bot. The room stays; this tab gets it back.
    if (this.rooms.roomOf(user.id)) {
      this.mm.leave(user.id);
      this.emit(user.id, 'queue:left');
      this.rooms.sync(user.id);
      return;
    }
    const rating = getRatings(user.id).general.rating;
    const wasQueued = this.mm.has(user.id);
    // A brand-new player isn't kept waiting: a live player if one is searching right now, a bot in 2 s.
    const entry = this.mm.join(user.id, rating, duelsPlayed(user.id) === 0 ? FIRST_DUEL_WAIT_MS : undefined);
    if (!wasQueued) capture(user.id, 'queue_joined', { rating: Math.round(rating), queue_size: this.mm.size, is_guest: !!user.is_guest });
    if (this.mm.has(user.id)) this.emit(user.id, 'queue:joined', { since: entry.joinedAt });
  }

  leaveQueue(user: User) {
    if (this.mm.leave(user.id)) {
      capture(user.id, 'queue_abandoned', { reason: 'cancel' });
      this.emit(user.id, 'queue:left');
    }
  }

  hint(user: User, payload: unknown) {
    this.duels.get(user.id)?.hint(user.id, payload);
  }

  answer(user: User, payload: unknown) {
    this.duels.get(user.id)?.answer(user.id, payload);
  }

  createRoom(user: User) {
    if (this.duels.has(user.id)) return this.duels.get(user.id)!.reconnected(user.id);
    this.mm.leave(user.id);
    this.rooms.create(user.id);
  }

  joinRoom(user: User, code: unknown) {
    if (this.duels.has(user.id)) return this.duels.get(user.id)!.reconnected(user.id);
    this.mm.leave(user.id);
    const r = this.rooms.join(user.id, code);
    if (!r.ok) this.emit(user.id, 'room:error', { error: r.error });
  }

  rematch(user: User) {
    if (!this.duels.has(user.id)) this.rooms.rematch(user.id);
  }

  roomSettings(user: User, payload: unknown) {
    const list = (payload as { allowed?: unknown })?.allowed;
    if (Array.isArray(list)) this.rooms.setAllowed(user.id, list.filter(isDomain));
  }

  leaveRoom(user: User) {
    this.rooms.leave(user.id);
  }

  /** "Select game": a duel against a bot where every round is the chosen game. Never rated. */
  practice(user: User, domain: unknown) {
    if (this.duels.has(user.id)) return this.duels.get(user.id)!.reconnected(user.id);
    if (!isDomain(domain) || !availableDomains().includes(domain)) return this.emit(user.id, 'duel:none');
    this.mm.leave(user.id);
    this.rooms.leave(user.id);
    const rng = createRng();
    const me = this.humanSlot(user.id);
    const { opponent, plans } = buildBotDuel(me.ratings.general.rating, rng, [domain, domain, domain], seenBy(user.id));
    this.launch([me, opponent], plans, { mode: 'practice' }, { rated: false, practice: domain });
  }

  /** Daily challenge: same games and questions for everyone, once a day, never rated. */
  daily(user: User) {
    if (this.duels.has(user.id)) return this.duels.get(user.id)!.reconnected(user.id);
    const day = dailyToday();
    if (hasPlayed(user.id, day) || !startAttempt(user.id, day)) return this.emit(user.id, 'daily:done');
    this.mm.leave(user.id);
    this.rooms.leave(user.id);
    const { opponent, plans } = dailyPlan(day);
    const me = this.humanSlot(user.id);
    this.launch([me, opponent], plans, { mode: 'daily' }, {
      rated: false,
      daily: (summary, recs) => {
        const grid: DailyGrid = plans.map((p, i) => ({ domain: p.domain, cells: gridOfRound(recs.get(i), p.content.items.length) }));
        finishAttempt(user.id, day, summary.totals[0], summary.winner === 0, grid);
        const lb = leaderboard(day, user.id, 1);
        const st = streakOf(user.id, day);
        return { day, score: summary.totals[0], rank: lb.you?.rank ?? null, players: lb.players, streak: st.current, best: st.best, grid };
      },
    });
  }

  /** Play a friend's exact duel from a /vs/<code> link: one try, unrated, outside the daily limit. */
  challenge(user: User, raw: unknown) {
    if (this.duels.has(user.id)) return this.duels.get(user.id)!.reconnected(user.id);
    const code = normalizeChallengeCode(raw);
    const c = code ? getChallenge(code) : null;
    let status = challengeStatus(c, user.id);
    // A game whose question format changed since can't be replayed.
    if (status === 'ok' && c!.rounds.some((r) => !isDomain(r.domain) || getMode(r.domain).acceptsContent?.(r.content) === false)) status = 'expired';
    if (status === 'ok' && !startChallengePlay(c!, user.id)) status = 'played';
    if (status !== 'ok' || !c) {
      capture(user.id, 'challenge_refused', { code, reason: status });
      return this.emit(user.id, 'challenge:error', { error: status });
    }
    this.mm.leave(user.id);
    this.rooms.leave(user.id);
    const owner = getUserById(c.userId);
    const ratings = Object.fromEntries(RATING_TRACKS.map((t) => [t, { rating: c.rating, rd: 60, vol: 0.06 }])) as Record<RatingTrack, RatingSnap>;
    const opponent: SlotInit = {
      kind: 'ghost', userId: c.userId, name: owner?.nickname ?? 'Your friend', ratings,
      avatar: owner?.avatar_icon ?? null, frame: owner?.avatar_frame ?? null, premium: !!owner?.premium,
      colors: nameColors(owner?.name_colors, owner?.premium),
    };
    const plans: RoundPlan[] = c.rounds.map((r) => ({ domain: r.domain, content: r.content, scripts: [null, r.script] }));
    capture(user.id, 'challenge_started', { code: c.code, by: c.userId, source: c.source, is_guest: !!user.is_guest });
    this.launch([this.humanSlot(user.id), opponent], plans, { mode: 'challenge' }, {
      rated: false,
      challenge: { root: c.root, vs: opponent.name },
      onEnd: (summary) => {
        const result = summary.winner === null ? 'D' : summary.winner === 0 ? 'W' : 'L';
        finishChallengePlay(c.code, user.id, {
          result, playerTotal: summary.totals[0], ownerTotal: summary.totals[1],
          playerRounds: summary.roundWins[0], ownerRounds: summary.roundWins[1],
        });
        capture(user.id, 'challenge_finished', { code: c.code, by: c.userId, result, forfeit: summary.forfeitSlot !== null });
        // the sender hears about it on their phone, if they asked to
        try {
          notifyDuelPlayed(c.userId, user.nickname, result === 'W' ? 'loss' : result === 'L' ? 'win' : 'draw', summary.roundWins[1], summary.roundWins[0]);
        } catch (e) {
          console.warn('[push]', e);
        }
      },
    });
  }

  /** "Rematch" from a challenge result: 3 new random games against a bot, unrated, to send as a new link. */
  newChallenge(user: User) {
    if (this.duels.has(user.id)) return this.duels.get(user.id)!.reconnected(user.id);
    this.mm.leave(user.id);
    this.rooms.leave(user.id);
    const rng = createRng();
    const me = this.humanSlot(user.id);
    const { opponent, plans } = buildBotDuel(me.ratings.general.rating, rng, pickDomains(rng, 3, this.allowedFor(user.id)), seenBy(user.id));
    capture(user.id, 'challenge_new_started');
    this.launch([me, opponent], plans, { mode: 'challenge_new' }, { rated: false });
  }

  forfeit(user: User) {
    const duel = this.duels.get(user.id);
    if (duel) capture(user.id, 'duel_forfeit_clicked');
    if (duel) duel.forfeit(user.id);
    else this.emit(user.id, 'duel:none');
  }

  private humanSlot(userId: number): SlotInit {
    const u = getUserById(userId)!;
    return { kind: 'human', userId, name: u.nickname, avatar: u.avatar_icon ?? null, frame: u.avatar_frame ?? null, premium: !!u.premium, colors: nameColors(u.name_colors, u.premium), ratings: snapshot(userId) };
  }

  /** Persist ratings + duel; returns the per-slot extra payload for `duel:end`. */
  private finalize(slots: [SlotInit, SlotInit], summary: DuelSummary, rated: boolean): [unknown, unknown] {
    const extras: [unknown, unknown] = [null, null];
    const records: DuelPlayerRecord[] = [];

    const tx = db.transaction(() => {
      for (const slot of [0, 1] as Slot[]) {
        const s = slots[slot];
        const result: 'W' | 'L' | 'D' = summary.winner === null ? 'D' : summary.winner === slot ? 'W' : 'L';
        const changes: Record<string, { before: number; after: number }> = {};
        let generalAfter = s.ratings.general.rating;

        if (!rated) {
          // Friendly duel: no rating change for anyone.
          extras[slot] = { friendly: true };
        } else if (s.kind === 'human' && s.userId !== null) {
          const updates = computeRatingUpdates(slots, slot, summary, {
            recent: getRecentResults(s.userId),
            general: getRating(s.userId, 'general'),
          });
          for (const [track, u] of Object.entries(updates) as [RatingTrack, NonNullable<(typeof updates)[RatingTrack]>][]) {
            const row = getRating(s.userId, track);
            saveRating({
              ...row,
              rating: u.after.rating, rd: u.after.rd, vol: u.after.vol,
              wins: row.wins + u.wins, losses: row.losses + u.losses, draws: row.draws + u.draws,
              games: row.games + u.wins + u.losses + u.draws,
            });
            changes[track] = { before: Math.round(u.before.rating), after: Math.round(u.after.rating) };
          }
          generalAfter = updates.general!.after.rating;
          extras[slot] = {
            ratingChanges: changes,
            ratingFactors: updates.general!.factors,
            league: { before: leagueFor(s.ratings.general.rating).id, after: leagueFor(generalAfter).id },
          };
        }

        records.push({
          slot,
          userId: s.kind === 'human' ? s.userId : null,
          kind: s.kind,
          name: s.name,
          result,
          roundsWon: summary.roundWins[slot],
          totalScore: summary.totals[slot],
          ratingBefore: s.ratings.general.rating,
          ratingAfter: generalAfter,
          changes,
        });
      }
      saveDuel(summary.rounds.map((r) => r.domain), summary.rounds, summary.forfeitSlot !== null, records);
    });
    tx();
    return extras;
  }

  /**
   * One human's finished duel as a replayable challenge: every round played, with their answers.
   * None for forfeits, the daily challenge, or a round they scored in but that wasn't recorded (disconnect).
   */
  private saveChallenge(slots: [SlotInit, SlotInit], slot: Slot, plans: RoundPlan[], summary: DuelSummary, recs: Map<number, RoundRecording>, source: DuelMeta['mode'], root: string | null): string | null {
    const s = slots[slot];
    if (s.kind !== 'human' || s.userId === null || summary.forfeitSlot !== null || summary.rounds.length < 2) return null;
    const rounds: ChallengeRound[] = [];
    for (let i = 0; i < summary.rounds.length; i++) {
      const rec = recs.get(i);
      if (rec) rounds.push({ domain: rec.domain, content: rec.content, script: { events: rec.events, durationMs: Math.round(rec.durationMs) }, score: rec.score });
      else if (summary.rounds[i].scores[slot] === 0 && plans[i]) rounds.push({ domain: plans[i].domain, content: plans[i].content, script: { events: [], durationMs: 0 }, score: 0 });
      else return null;
    }
    const code = createChallenge({
      userId: s.userId, root, source, rounds,
      total: summary.totals[slot], roundWins: summary.roundWins[slot], rating: s.ratings.general.rating,
    });
    capture(s.userId, 'challenge_created', { code, source, reply: !!root });
    return code;
  }

  private launch(slots: [SlotInit, SlotInit], plans: RoundPlan[], meta: DuelMeta, opts: { rated?: boolean; practice?: DomainId; daily?: (s: DuelSummary, recs: Map<number, RoundRecording>) => NonNullable<DuelExtra>['daily']; onEnd?: (s: DuelSummary) => void; challenge?: { root: string; vs: string } } = {}) {
    const rated = opts.rated ?? true;
    const id = crypto.randomUUID();
    // Real registered players (humans and ghosts of them) can be tapped to open their profile.
    for (const s of slots) if (s.kind !== 'bot' && s.userId !== null && s.profileId === undefined) s.profileId = getUserById(s.userId)?.is_guest === 0 ? s.userId : null;
    const humans = slots.filter((s) => s.kind === 'human').map((s) => s.userId!);
    const startedAt = Date.now();
    const domains = plans.map((p) => p.domain);
    /** Each human's recorded rounds by index, to save the duel as a challenge link at the end. */
    const recs: [Map<number, RoundRecording>, Map<number, RoundRecording>] = [new Map(), new Map()];
    // Every ranked duel counts towards the free daily limit (friend duels and practice are never rated).
    if (rated) for (const uid of humans) countDailyDuel(uid, utcDay(startedAt));
    for (const slot of [0, 1] as Slot[]) {
      const s = slots[slot];
      if (s.kind !== 'human' || s.userId === null) continue;
      const o = slots[1 - slot];
      capture(s.userId, 'duel_started', {
        duel_id: id,
        mode: meta.mode,
        opponent_kind: o.kind,
        rated,
        wait_ms: meta.waitMs?.[s.userId],
        rating: Math.round(s.ratings.general.rating),
        opponent_rating: Math.round(o.ratings.general.rating),
        rating_gap: Math.round(o.ratings.general.rating - s.ratings.general.rating),
        domains,
      });
    }
    const duel: Duel = new Duel(id, slots, plans, {
      emit: (userId, event, data) => this.emit(userId, event, data),
      onRoundRecorded: (slot, rec) => {
        const s = slots[slot];
        if (s.kind === 'human' && s.userId !== null) {
          capture(s.userId, 'round_played', {
            duel_id: id,
            mode: meta.mode,
            domain: rec.domain,
            score: rec.score,
            duration_ms: rec.durationMs,
            answers: rec.events.filter((e) => (e as { done?: boolean }).done).length,
          });
          recordRound(s.userId, s.ratings, rec);
          recs[slot].set(rec.index ?? recs[slot].size, rec);
          if (rec.domain === 'trivia') {
            const items = (rec.content as TriviaContent).items;
            for (const ev of rec.events) if (ev.done && items[ev.item]) recordQuestionAnswer(items[ev.item].qid, ev.correct);
          }
        }
      },
      onFinish: (summary) => {
        try {
          const extras = this.finalize(slots, summary, rated);
          if (rated || meta.mode === 'daily') {
            for (const slot of [0, 1] as Slot[]) {
              const s = slots[slot];
              if (s.kind !== 'human' || s.userId === null) continue;
              const n = coinsFor(slot, summary);
              if (!n) continue;
              addCoins(s.userId, n);
              extras[slot] = { ...((extras[slot] as NonNullable<DuelExtra>) ?? {}), coins: n };
            }
          }
          // any finished game keeps the play streak going; a week of it pays a reward
          for (const slot of [0, 1] as Slot[]) {
            const s = slots[slot];
            if (s.kind !== 'human' || s.userId === null) continue;
            try {
              markPlayed(s.userId);
              const reward = claimStreakReward(s.userId);
              if (reward) {
                extras[slot] = { ...((extras[slot] as NonNullable<DuelExtra>) ?? {}), streakReward: reward };
                capture(s.userId, 'streak_reward', { days: reward.days, coins: reward.coins, icon: reward.icon });
              }
            } catch (e) {
              console.error('[streak]', e);
            }
          }
          if (opts.practice) for (const e of extras as DuelExtra[]) if (e) e.practice = opts.practice;
          if (meta.mode !== 'daily') {
            for (const slot of [0, 1] as Slot[]) {
              if (slots[slot].kind !== 'human') continue;
              let code: string | null = null;
              try {
                code = this.saveChallenge(slots, slot, plans, summary, recs[slot], meta.mode, opts.challenge?.root ?? null);
              } catch (e) {
                console.error('[challenge] save failed', e);
              }
              extras[slot] = {
                ...((extras[slot] as NonNullable<DuelExtra>) ?? {}),
                challenge: { code, vs: opts.challenge?.vs, fresh: meta.mode === 'challenge_new' || undefined },
              };
            }
          }
          if (opts.daily) {
            const d = opts.daily(summary, recs[0]);
            const e = (extras[0] ?? {}) as NonNullable<DuelExtra>;
            e.daily = d;
            extras[0] = e;
          }
          try {
            this.trackFinish(id, slots, summary, extras as [DuelExtra, DuelExtra], meta, Date.now() - startedAt);
          } catch (e) {
            console.warn('[posthog] duel_finished', e);
          }
          return extras;
        } finally {
          opts.onEnd?.(summary);
        }
      },
      onClosed: () => {
        for (const u of humans) if (this.duels.get(u) === duel) this.duels.delete(u);
      },
    });
    for (const u of humans) this.duels.set(u, duel);
    this.duelModes.set(duel, meta.mode);
    duel.start();
    return duel;
  }

  /** One `duel_finished` per human, plus person properties (rating, league, games) for cohorts. */
  private trackFinish(id: string, slots: [SlotInit, SlotInit], summary: DuelSummary, extras: [DuelExtra, DuelExtra], meta: DuelMeta, durationMs: number) {
    for (const slot of [0, 1] as Slot[]) {
      const s = slots[slot];
      if (s.kind !== 'human' || s.userId === null) continue;
      const other = (1 - slot) as Slot;
      const result = summary.winner === null ? 'draw' : summary.winner === slot ? 'win' : 'loss';
      const x = extras[slot];
      const g = x?.ratingChanges?.general;
      const user = getUserById(s.userId);
      const general = getRating(s.userId, 'general');
      capture(s.userId, 'duel_finished', {
        duel_id: id,
        mode: meta.mode,
        opponent_kind: slots[other].kind,
        result,
        forfeit: summary.forfeitSlot === null ? 'none' : summary.forfeitSlot === slot ? 'self' : 'opponent',
        rounds_won: summary.roundWins[slot],
        rounds_lost: summary.roundWins[other],
        score: summary.totals[slot],
        opponent_score: summary.totals[other],
        duration_ms: durationMs,
        domains: summary.rounds.map((r) => r.domain),
        rounds: summary.rounds.map((r) => ({ domain: r.domain, score: r.scores[slot], opponent: r.scores[other], won: r.winner === slot })),
        rating_before: g?.before,
        rating_after: g?.after,
        rating_delta: g ? g.after - g.before : undefined,
        league_before: x?.league?.before,
        league_after: x?.league?.after,
        promoted: x?.league ? x.league.before !== x.league.after && (g?.after ?? 0) > (g?.before ?? 0) : undefined,
        streak: x?.ratingFactors?.streak,
        $set: {
          nickname: user?.nickname,
          is_guest: !!user?.is_guest,
          rating: Math.round(general.rating),
          league: leagueFor(general.rating).id,
          games: general.games,
          wins: general.wins,
          losses: general.losses,
          last_duel_at: new Date().toISOString(),
        },
        $set_once: { first_duel_at: new Date().toISOString() },
      });
      // Per-game outcome, for "which games do players win / lose" breakdowns.
      for (const r of summary.rounds) {
        capture(s.userId, 'round_result', {
          duel_id: id,
          mode: meta.mode,
          domain: r.domain,
          score: r.scores[slot],
          opponent_score: r.scores[other],
          outcome: r.winner === null ? 'tie' : r.winner === slot ? 'won' : 'lost',
        });
      }
    }
  }

  /** Every game except the ones these players banned. */
  private allowedFor(...userIds: number[]): DomainId[] {
    const banned = new Set(userIds.map((u) => this.bans.get(u)).filter((d): d is DomainId => !!d));
    return availableDomains().filter((d) => !banned.has(d) && !PRIVATE_ONLY.includes(d));
  }

  private startHumanDuel(a: QueueEntry, b: QueueEntry) {
    const rng = createRng();
    const seen = seenByAll(a.userId, b.userId);
    const plans: RoundPlan[] = pickDomains(rng, 3, this.allowedFor(a.userId, b.userId)).map((domain) => ({
      domain,
      content: freshRound(domain, rng, seen),
      scripts: [null, null],
    }));
    const now = Date.now();
    this.launch([this.humanSlot(a.userId), this.humanSlot(b.userId)], plans, {
      mode: 'live',
      waitMs: { [a.userId]: now - a.joinedAt, [b.userId]: now - b.joinedAt },
    });
  }

  /** Private room: two friends, same rounds as a normal duel, no rating change. */
  private startFriendDuel(hostId: number, guestId: number, onEnd: (winner: 0 | 1 | null) => void, allowed?: readonly DomainId[]) {
    const rng = createRng();
    const seen = seenByAll(hostId, guestId);
    const plans: RoundPlan[] = friendDomains(rng, allowed).map((domain) => ({
      domain,
      content: freshRound(domain, rng, seen),
      scripts: [null, null],
    }));
    this.launch([this.humanSlot(hostId), this.humanSlot(guestId)], plans, { mode: 'friend' }, {
      rated: false,
      onEnd: (summary) => onEnd(summary.winner),
    });
  }

  /**
   * Nobody live in time: a bot. Replaying a real player's recorded rounds (ghost / "async") is on hold
   * and only used when ASYNC_OPPONENTS=1.
   */
  private startGhostDuel(a: QueueEntry) {
    // Someone who has since opened a private room waits for their friend, not a bot.
    if (this.rooms.roomOf(a.userId)) return this.emit(a.userId, 'queue:left');
    const rng = createRng();
    const me = this.humanSlot(a.userId);
    const myGeneral = me.ratings.general.rating;
    let built: ReturnType<typeof buildGhostDuel> = null;
    // The first duels of a new player: a weaker bot, easier questions, only clear-answer games in the very first.
    const played = duelsPlayed(a.userId);
    const welcome = welcomeLevel(played);
    if (ASYNC_OPPONENTS && !welcome) try {
      built = buildGhostDuel(a.userId, myGeneral, rng, new Set(availableDomains().filter((d) => !this.allowedFor(a.userId).includes(d))));
    } catch (e) {
      console.error('[ghost] failed, falling back to bot', e);
    }
    const allowed = this.allowedFor(a.userId);
    const firstAllowed = allowed.filter((d) => FIRST_DUEL_GAMES.includes(d));
    const domains = pickDomains(rng, 3, played === 0 && firstAllowed.length >= 3 ? firstAllowed : allowed);
    const { opponent, plans } = built ?? buildBotDuel(myGeneral, rng, domains, seenBy(a.userId), welcome);
    if (welcome) capture(a.userId, 'welcome_duel', { duels_played: played });
    if (opponent.kind === 'ghost' && opponent.userId !== null) {
      const g = getUserById(opponent.userId);
      opponent.avatar = g?.avatar_icon ?? null;
      opponent.frame = g?.avatar_frame ?? null;
      opponent.premium = !!g?.premium;
      opponent.colors = nameColors(g?.name_colors, g?.premium);
    }
    this.launch([me, opponent], plans, { mode: opponent.kind === 'ghost' ? 'ghost' : 'bot', waitMs: { [a.userId]: Date.now() - a.joinedAt } });
  }
}
