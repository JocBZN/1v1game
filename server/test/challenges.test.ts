import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.DB_PATH = ':memory:';

let ch: typeof import('../src/challenges');
let auth: typeof import('../src/auth');
let gameMod: typeof import('../src/game');
let colorMode: typeof import('../src/modes/color').colorMode;

beforeAll(async () => {
  auth = await import('../src/auth');
  ch = await import('../src/challenges');
  gameMod = await import('../src/game');
  colorMode = (await import('../src/modes/color')).colorMode;
});

const round = (score = 500) => ({
  domain: 'color' as const,
  content: { items: [] } as never,
  script: { events: [], durationMs: 1000 },
  score,
});

describe('challenge links', () => {
  it('makes short readable codes', () => {
    const u = auth.createGuest().id;
    const code = ch.createChallenge({ userId: u, source: 'live', rounds: [round(), round()], total: 1000, roundWins: 2, rating: 1500 });
    expect(code).toMatch(ch.CODE_RE);
    expect(ch.normalizeChallengeCode(code.toLowerCase())).toBe(code);
    expect(ch.normalizeChallengeCode('ABC10O')).toBeNull();
  });

  it('one try per person, never your own, never the same questions twice, gone after 30 days', () => {
    const owner = auth.createGuest().id;
    const friend = auth.createGuest().id;
    const other = auth.createGuest().id;
    const code = ch.createChallenge({ userId: owner, source: 'live', rounds: [round(), round()], total: 1000, roundWins: 2, rating: 1500 });
    const c = ch.getChallenge(code)!;
    expect(ch.challengeStatus(c, owner)).toBe('own');
    expect(ch.challengeStatus(c, friend)).toBe('ok');
    expect(ch.startChallengePlay(c, friend)).toBe(true);
    expect(ch.startChallengePlay(c, friend)).toBe(false);
    expect(ch.challengeStatus(c, friend)).toBe('played');

    // The friend forwards their own run of the same questions: the original sender can't play it…
    const reply = ch.createChallenge({ userId: friend, root: c.root, source: 'challenge', rounds: [round(), round()], total: 900, roundWins: 1, rating: 1500 });
    expect(ch.challengeStatus(ch.getChallenge(reply), owner)).toBe('seen');
    // …but someone new can.
    expect(ch.challengeStatus(ch.getChallenge(reply), other)).toBe('ok');

    expect(ch.challengeStatus(c, other, c.createdAt + ch.CHALLENGE_TTL_MS + 1)).toBe('expired');
    expect(ch.challengeStatus(null, other)).toBe('not_found');
  });

  it('tells the sender who played their duel, until they have seen it', () => {
    const owner = auth.createGuest().id;
    const friend = auth.createGuest().id;
    const code = ch.createChallenge({ userId: owner, source: 'live', rounds: [round(), round()], total: 1000, roundWins: 2, rating: 1500 });
    ch.startChallengePlay(ch.getChallenge(code)!, friend);
    expect(ch.challengeInbox(owner)).toEqual([]); // not finished yet
    ch.finishChallengePlay(code, friend, { result: 'W', playerTotal: 1200, ownerTotal: 1000, playerRounds: 2, ownerRounds: 1 });
    const [item] = ch.challengeInbox(owner);
    expect(item).toMatchObject({ code, result: 'loss', you: 1000, them: 1200, youRounds: 1, themRounds: 2 });
    ch.markInboxSeen(owner);
    expect(ch.challengeInbox(owner)).toEqual([]);
  });

  it('deletes expired links and their results', () => {
    const owner = auth.createGuest().id;
    const old = Date.now() - ch.CHALLENGE_TTL_MS - 1000;
    const code = ch.createChallenge({ userId: owner, source: 'live', rounds: [round(), round()], total: 1, roundWins: 2, rating: 1500, now: old });
    expect(ch.pruneChallenges()).toBeGreaterThanOrEqual(1);
    expect(ch.getChallenge(code)).toBeNull();
  });
});

describe('playing a challenge end to end', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('replays the sender’s exact rounds and answers, unrated, once', () => {
    const sent: { room: string; event: string; data: any }[] = [];
    const io = { to: (room: string) => ({ emit: (event: string, data: any) => sent.push({ room, event, data }) }) };
    const game = new gameMod.GameServer(io as never);
    const alice = auth.createGuest();
    const bob = auth.createGuest();

    // Alice plays a practice duel of "Guess the color" and answers everything perfectly.
    const playAll = (user: typeof alice) => {
      for (let guard = 0; guard < 400; guard++) {
        const end = sent.find((s) => s.room === `user:${user.id}` && s.event === 'duel:end');
        if (end) return end.data;
        const items = sent.filter((s) => s.room === `user:${user.id}` && s.event === 'round:item');
        const last = items.at(-1);
        if (last && !(last as any).answered) {
          (last as any).answered = true;
          const plan = (game as any).duels.get(user.id)?.plans[last.data.round];
          if (plan) game.answer(user, { round: last.data.round, item: last.data.item, answer: plan.content.items[last.data.item].rgb });
        }
        vi.advanceTimersByTime(500);
      }
      throw new Error('duel never ended');
    };
    game.practice(alice, 'color');
    const aliceEnd = playAll(alice);
    const code = aliceEnd.challenge?.code as string;
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    const c = ch.getChallenge(code)!;
    expect(c.rounds.every((r) => r.domain === 'color')).toBe(true);
    expect(c.total).toBe(aliceEnd.totals[0]);

    // Bob opens the link: same questions, Alice as the opponent.
    game.challenge(bob, code);
    const found = sent.find((s) => s.room === `user:${bob.id}` && s.event === 'duel:found');
    expect(found?.data.opponent.name).toBe(alice.nickname);
    const bobPlans = (game as any).duels.get(bob.id).plans;
    expect(JSON.stringify(bobPlans.map((p: any) => p.content))).toBe(JSON.stringify(c.rounds.map((r) => r.content)));
    const bobEnd = playAll(bob);
    expect(bobEnd.friendly).toBe(true);
    expect(bobEnd.ratingChanges).toBeUndefined();
    expect(bobEnd.challenge.vs).toBe(alice.nickname);
    // Alice's replayed score is her real score.
    expect(bobEnd.totals[1]).toBe(aliceEnd.totals[0]);
    // Alice sees it on her home screen.
    expect(ch.challengeInbox(alice.id)[0]?.player).toBe(bob.nickname);

    // A second try is refused.
    game.challenge(bob, code);
    expect(sent.filter((s) => s.room === `user:${bob.id}` && s.event === 'challenge:error').at(-1)?.data.error).toBe('played');
    // Alice can't play Bob's run of her own questions.
    game.challenge(alice, bobEnd.challenge.code);
    expect(sent.filter((s) => s.room === `user:${alice.id}` && s.event === 'challenge:error').at(-1)?.data.error).toBe('seen');
    void colorMode;
  });
});
