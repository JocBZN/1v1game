import { describe, expect, it } from 'vitest';
import { COINS, coinsFor } from '../src/game';

describe('coins per duel', () => {
  it('3 for a win, 1 for a loss, 2 for a draw', () => {
    expect(COINS).toEqual({ win: 3, loss: 1, draw: 2 });
    expect(coinsFor(0, { winner: 0, forfeitSlot: null })).toBe(3);
    expect(coinsFor(1, { winner: 0, forfeitSlot: null })).toBe(1);
    expect(coinsFor(0, { winner: null, forfeitSlot: null })).toBe(2);
  });
  it('nothing for the player who forfeits (no farming by quitting), the opponent still wins 3', () => {
    expect(coinsFor(0, { winner: 1, forfeitSlot: 0 })).toBe(0);
    expect(coinsFor(1, { winner: 1, forfeitSlot: 0 })).toBe(3);
  });
});
