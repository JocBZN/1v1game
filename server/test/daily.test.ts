import { beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

let daily: typeof import('../src/daily');
let auth: typeof import('../src/auth');

beforeAll(async () => {
  auth = await import('../src/auth');
  daily = await import('../src/daily');
});

describe('daily challenge', () => {
  it('gives everyone the same games and questions, a new set each day', () => {
    const a = daily.dailyPlan('2026-12-01');
    const b = daily.dailyPlan('2026-12-01');
    const c = daily.dailyPlan('2026-12-02');
    expect(a.domains).toHaveLength(3);
    expect(a.domains).not.toContain('cube');
    expect(JSON.stringify(a.plans.map((p) => p.content))).toBe(JSON.stringify(b.plans.map((p) => p.content)));
    expect(JSON.stringify(a.plans.map((p) => p.content))).not.toBe(JSON.stringify(c.plans.map((p) => p.content)));
  });

  it('allows one attempt a day and ranks finished scores', () => {
    const u1 = auth.createGuest().id;
    const u2 = auth.createGuest().id;
    const day = '2026-12-01';
    expect(daily.startAttempt(u1, day)).toBe(true);
    expect(daily.startAttempt(u1, day)).toBe(false);
    expect(daily.hasPlayed(u1, day)).toBe(true);
    daily.startAttempt(u2, day);
    daily.finishAttempt(u1, day, 1200, true);
    daily.finishAttempt(u2, day, 1800, false);
    const lb = daily.leaderboard(day, u1);
    expect(lb.rows.map((r) => r.score)).toEqual([1800, 1200]);
    expect(lb.you?.rank).toBe(2);
  });

  it('counts consecutive days as a streak, kept alive until the day is missed', () => {
    const u = auth.createGuest().id;
    for (const d of ['2026-11-25', '2026-11-26', '2026-11-28', '2026-11-29', '2026-11-30']) daily.startAttempt(u, d);
    expect(daily.streakOf(u, '2026-11-30')).toMatchObject({ current: 3, best: 3, playedToday: true });
    // next day, not played yet: the streak is still alive
    expect(daily.streakOf(u, '2026-12-01')).toMatchObject({ current: 3, best: 3, playedToday: false });
    // a day missed: gone
    expect(daily.streakOf(u, '2026-12-02').current).toBe(0);
  });

  it('knows when the next challenge starts', () => {
    const now = Date.parse('2026-12-01T10:00:00Z');
    const next = daily.nextDailyReset(now);
    expect(daily.today(next)).toBe('2026-12-02');
    expect(daily.today(next - 2000)).toBe('2026-12-01');
  });
});
