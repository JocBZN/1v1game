import { describe, expect, it } from 'vitest';
import { createRng } from '../src/rng';
import { freshRound, itemKeys, overlap } from '../src/freshness';
import { getMode } from '../src/modes';
import type { DomainId } from '../src/domains';

describe('same game, other questions', () => {
  it('finds one key per question in every question game', () => {
    const rng = createRng(1);
    for (const d of ['trivia', 'flags', 'chess', 'timeline', 'opinion', 'year', 'price', 'followers', 'globe', 'photo', 'vehicles', 'split'] as DomainId[]) {
      const c = getMode(d).generateRound(rng);
      expect(itemKeys(d, c).length, d).toBeGreaterThan(0);
    }
  });

  it('a new round avoids the questions a player already had', () => {
    for (const d of ['trivia', 'flags', 'photo', 'vehicles', 'opinion', 'price'] as DomainId[]) {
      const rng = createRng(7);
      // the player has seen several rounds of this game
      const seen = new Set<string>();
      for (let i = 0; i < 6; i++) for (const k of itemKeys(d, getMode(d).generateRound(rng))) seen.add(k);
      let fresh = 0;
      let plain = 0;
      for (let i = 0; i < 30; i++) {
        fresh += overlap(d, freshRound(d, rng, seen), seen);
        plain += overlap(d, getMode(d).generateRound(rng), seen);
      }
      expect(fresh, d).toBeLessThanOrEqual(plain);
      // flags have only 194 answers (and favour well-known ones): fewer repeats, not none
      if (d !== 'flags') expect(fresh, d).toBeLessThanOrEqual(2);
    }
  });
});
