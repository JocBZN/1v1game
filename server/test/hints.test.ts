import { describe, expect, it } from 'vitest';
import { choiceHint, nearbyPoint, rangeHint } from '../src/modes/hints';
import { geoDistance } from 'd3-geo';

describe('hints', () => {
  it('50/50 removes two wrong options and never the answer', () => {
    for (let answer = 0; answer < 4; answer++) {
      for (let i = 0; i < 20; i++) {
        const h = choiceHint({ options: ['a', 'b', 'c', 'd'], answer }, i)!;
        const removed = h.remove as number[];
        expect(removed).toHaveLength(2);
        expect(removed).not.toContain(answer);
        expect(new Set(removed).size).toBe(2);
      }
    }
  });

  it('the same item always gets the same hint', () => {
    expect(choiceHint({ options: ['a', 'b', 'c', 'd'], answer: 2 }, 3)).toEqual(choiceHint({ options: ['a', 'b', 'c', 'd'], answer: 2 }, 3));
  });

  it('number ranges hold the answer', () => {
    for (const answer of [-2500, -44, 1066, 1969, 2024]) {
      for (let i = 0; i < 10; i++) {
        const h = rangeHint({ kind: 'year', min: -3000, max: 2026 }, answer, i) as { low: number; high: number };
        expect(h.low).toBeLessThanOrEqual(answer);
        expect(h.high).toBeGreaterThanOrEqual(answer);
      }
    }
    for (const answer of [3.5, 1200, 4.2e6, 7.9e9]) {
      for (let i = 0; i < 10; i++) {
        const h = rangeHint({ kind: 'log', min: 0.1, max: 1e12 }, answer, i) as { low: number; high: number };
        expect(h.low).toBeLessThanOrEqual(answer * 1.01);
        expect(h.high).toBeGreaterThanOrEqual(answer * 0.99);
      }
    }
  });

  it('the globe circle centre stays within 500 km of the country', () => {
    for (let i = 0; i < 20; i++) {
      const p = nearbyPoint(26, 46, i);
      expect(geoDistance(p, [26, 46]) * 6371).toBeLessThan(510);
    }
  });
});
