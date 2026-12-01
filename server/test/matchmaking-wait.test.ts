import { describe, expect, it } from 'vitest';
import { Matchmaker } from '../src/matchmaking';

describe('search time before a bot', () => {
  it('quiet site (wait 0): the bot comes at once', () => {
    let t = 0;
    const bots: number[] = [];
    const mm = new Matchmaker(() => {}, (a) => bots.push(a.userId), { botAfterMs: () => 0, now: () => t });
    mm.join(1, 1500);
    expect(bots).toEqual([1]);
  });

  it('two people with very different ratings still meet within a few seconds', () => {
    let t = 0;
    const pairs: [number, number][] = [];
    const mm = new Matchmaker((a, b) => pairs.push([a.userId, b.userId]), () => {}, { botAfterMs: () => 15_000, now: () => t });
    mm.join(1, 800);
    mm.join(2, 2400);
    expect(pairs).toEqual([]);
    t = 4_000;
    mm.tick();
    expect(pairs).toEqual([[1, 2]]);
  });

  it('busy site (wait 7 s): searches for a person first, then a bot', () => {
    let t = 0;
    const bots: number[] = [];
    const pairs: [number, number][] = [];
    const mm = new Matchmaker((a, b) => pairs.push([a.userId, b.userId]), (a) => bots.push(a.userId), { botAfterMs: () => 7_000, now: () => t });
    mm.join(1, 1500);
    t = 6_900;
    mm.tick();
    expect(bots).toEqual([]);
    t = 7_000;
    mm.tick();
    expect(bots).toEqual([1]);
    // two people searching at the same time play each other
    mm.join(2, 1500);
    mm.join(3, 1520);
    expect(pairs).toEqual([[2, 3]]);
  });
});
