import { describe, expect, it } from 'vitest';
import { challengeTallSvg, challengeWideSvg, dailyTallSvg, gridOfRound, renderPng } from '../src/cards';

const isPng = (b: Buffer) => b.subarray(1, 4).toString() === 'PNG';
const size = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];

describe('share cards', () => {
  it('renders a duel link card wide (chat previews) and tall (Stories)', () => {
    const c = { by: 'Ana <script>', total: 2450, domains: ['trivia', 'globe', 'split'] };
    expect(challengeWideSvg(c)).toContain('Ana &lt;script&gt;');
    const wide = renderPng('t:w', challengeWideSvg(c));
    const tall = renderPng('t:t', challengeTallSvg(c));
    expect(isPng(wide) && isPng(tall)).toBe(true);
    expect(size(wide)).toEqual([1200, 630]);
    expect(size(tall)).toEqual([1080, 1920]);
  });

  it('renders the daily result', () => {
    const png = renderPng('t:d', dailyTallSvg({ day: '2026-12-04', score: 2340, rank: 12, players: 340, streak: 5, grid: [{ domain: 'trivia', cells: 'ggyxg' }] }));
    expect(size(png)).toEqual([1080, 1920]);
  });

  it('turns a round into a spoiler-free grid: right, some points, nothing', () => {
    const rec = {
      domain: 'trivia' as const, content: { items: [] } as never, score: 0, durationMs: 1,
      events: [
        { t: 1, item: 0, points: 900, correct: true, done: true },
        { t: 2, item: 1, points: 300, correct: false, done: true },
        { t: 3, item: 2, points: 0, correct: false, done: true },
      ],
    };
    expect(gridOfRound(rec, 4)).toBe('gyxx');
    expect(gridOfRound(undefined, 3)).toBe('xxx');
  });
});
