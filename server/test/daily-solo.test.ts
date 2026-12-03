import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Duel, type SlotInit } from '../src/duel/Duel';
import { RATING_TRACKS } from '../src/domains';
import { colorMode } from '../src/modes/color';
import { createRng } from '../src/rng';

const ratings = Object.fromEntries(RATING_TRACKS.map((t) => [t, { rating: 1500, rd: 100, vol: 0.06 }])) as SlotInit['ratings'];

describe('daily challenge played alone', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('plays all 3 games, even after winning the first 2', () => {
    const plans = [1, 2, 3].map((seed) => ({ domain: 'color' as const, content: colorMode.generateRound(createRng(seed)), scripts: [null, null] as [null, null] }));
    const sent: [string, any][] = [];
    let finished = false;
    const duel = new Duel(
      'daily',
      [{ kind: 'human', userId: 1, name: 'me', ratings }, { kind: 'bot', userId: null, name: 'Solo', solo: true, ratings }],
      plans,
      { emit: (_u, e, d) => sent.push([e, d]), onRoundRecorded: () => {}, onFinish: () => ((finished = true), [null, null]), onClosed: () => {} },
      { now: () => Date.now() },
    );
    duel.start();
    for (let r = 0; r < 3; r++) {
      vi.advanceTimersByTime(4_100); // intro
      plans[r].content.items.forEach((item, i) => {
        duel.answer(1, { round: r, item: i, answer: item.rgb });
        vi.advanceTimersByTime(3_000);
      });
      vi.advanceTimersByTime(6_000); // round result
    }
    const ends = sent.filter(([e]) => e === 'round:end').map(([, d]) => d);
    expect(ends.map((d) => d.index)).toEqual([0, 1, 2]);
    expect(ends.map((d) => d.last)).toEqual([false, false, true]);
    expect(finished).toBe(true);
  });
});
