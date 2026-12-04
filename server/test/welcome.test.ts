import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// In-memory database: must be set before db.ts is imported.
process.env.DB_PATH = ':memory:';
let mmod: typeof import('../src/matchmaking');
let ghost: typeof import('../src/ghost');
let fresh: typeof import('../src/freshness');
let rngm: typeof import('../src/rng');
let gameMod: typeof import('../src/game');
let auth: typeof import('../src/auth');

beforeAll(async () => {
  mmod = await import('../src/matchmaking');
  ghost = await import('../src/ghost');
  fresh = await import('../src/freshness');
  rngm = await import('../src/rng');
  gameMod = await import('../src/game');
  auth = await import('../src/auth');
});

describe('welcome duels (a new player’s first 3)', () => {
  it('a brand-new player gets the bot after their own short wait, others keep the normal one', () => {
    let t = 0;
    const bots: number[] = [];
    const mm = new mmod.Matchmaker(() => {}, (a) => bots.push(a.userId), { botAfterMs: () => 15_000, now: () => t });
    mm.join(1, 1500, 2000);
    mm.join(2, 3000);
    t = 2000;
    mm.tick();
    expect(bots).toEqual([1]);
    t = 14_000;
    mm.tick();
    expect(bots).toEqual([1]);
  });

  it('a live player searching at that moment still beats the bot', () => {
    const pairs: [number, number][] = [];
    const mm = new mmod.Matchmaker((a, b) => pairs.push([a.userId, b.userId]), () => {}, { botAfterMs: () => 15_000, now: () => 0 });
    mm.join(5, 1500);
    mm.join(6, 1500, 2000);
    expect(pairs).toEqual([[5, 6]]);
  });

  it('help shrinks over the first 3 duels, then stops', () => {
    expect(ghost.welcomeLevel(0)!.strength).toBeLessThan(ghost.welcomeLevel(1)!.strength);
    expect(ghost.welcomeLevel(1)!.strength).toBeLessThan(ghost.welcomeLevel(2)!.strength);
    expect(ghost.welcomeLevel(3)).toBeNull();
  });

  it('welcome rounds have easier questions on average', () => {
    const avg = (welcome: boolean) => {
      const rng = rngm.createRng(7);
      let sum = 0;
      for (let i = 0; i < 40; i++) {
        const c = welcome ? fresh.easyRound('trivia', rng, new Set(), 12) : fresh.freshRound('trivia', rng, new Set());
        sum += fresh.roundStars(c);
      }
      return sum / 40;
    };
    expect(avg(true)).toBeLessThan(avg(false) - 0.3);
  });

  it('the welcome bot is weaker but shows a rating close to the player', () => {
    const score = (welcome: boolean) => {
      let total = 0;
      for (let s = 1; s <= 30; s++) {
        const { opponent, plans } = ghost.buildBotDuel(1500, rngm.createRng(s), ['trivia', 'flags', 'opinion'], new Set(), welcome ? ghost.welcomeLevel(0) : null);
        expect(Math.abs(opponent.ratings!.general.rating - 1500)).toBeLessThanOrEqual(60);
        for (const p of plans) for (const e of p.scripts[1]!.events) total += e.points ?? 0;
      }
      return total;
    };
    expect(score(true)).toBeLessThan(score(false) * 0.75);
  });

  describe('in the game server', () => {
    afterEach(() => vi.useRealTimers());
    it('a new player’s first Play: a bot after 2 s, only clear-answer games', () => {
      vi.useFakeTimers();
      const sent: { room: string; event: string; data: any }[] = [];
      const io = { to: (room: string) => ({ emit: (event: string, data: any) => sent.push({ room, event, data }) }) };
      const game = new gameMod.GameServer(io as never);
      const newbie = auth.createGuest();
      game.joinQueue(newbie);
      vi.advanceTimersByTime(1500);
      expect(sent.some((s) => s.event === 'duel:found')).toBe(false);
      vi.advanceTimersByTime(1000);
      const found = sent.find((s) => s.room === 'user:' + newbie.id && s.event === 'duel:found');
      expect(found).toBeTruthy();
      const plans = (game as any).duels.get(newbie.id).plans as { domain: string }[];
      expect(plans.every((p) => gameMod.FIRST_DUEL_GAMES.includes(p.domain))).toBe(true);
    });
  });
});
