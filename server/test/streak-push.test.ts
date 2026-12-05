import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// In-memory database: must be set before db.ts is imported.
process.env.DB_PATH = ':memory:';
let auth: typeof import('../src/auth');
let streak: typeof import('../src/streak');
let push: typeof import('../src/push');
let db: typeof import('../src/db');
let gameMod: typeof import('../src/game');
let base = '';
let server: import('node:http').Server;

beforeAll(async () => {
  auth = await import('../src/auth');
  streak = await import('../src/streak');
  push = await import('../src/push');
  db = await import('../src/db');
  gameMod = await import('../src/game');
  const { createApi } = await import('../src/api');
  const app = express();
  app.use('/api', createApi());
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => server.close());

const days = (from: string, n: number) => {
  const out: string[] = [];
  let t = Date.parse(from + 'T12:00:00Z');
  for (let i = 0; i < n; i++, t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};

describe('play streak', () => {
  it('any day with a game counts; a missed day starts over', () => {
    const u = auth.createGuest();
    for (const d of days('2026-03-01', 3)) streak.markPlayed(u.id, d);
    expect(streak.streakOf(u.id, '2026-03-03')).toMatchObject({ current: 3, playedToday: true, start: '2026-03-01', toReward: 4 });
    // yesterday still counts until today ends
    expect(streak.streakOf(u.id, '2026-03-04')).toMatchObject({ current: 3, playedToday: false });
    expect(streak.streakOf(u.id, '2026-03-05').current).toBe(0);
    expect(streak.streakOf(u.id, '2026-03-05').best).toBe(3);
  });

  it('7 days pay 100 coins and the streak icon once; 14 days pay coins again', () => {
    const u = auth.createGuest();
    const ds = days('2026-04-01', 14);
    for (const d of ds.slice(0, 6)) streak.markPlayed(u.id, d);
    expect(streak.claimStreakReward(u.id, ds[5])).toBeNull();
    streak.markPlayed(u.id, ds[6]);
    const coins0 = db.getCoins(u.id);
    expect(streak.claimStreakReward(u.id, ds[6])).toEqual({ days: 7, coins: 100, icon: streak.STREAK_ICON });
    expect(db.getCoins(u.id)).toBe(coins0 + 100);
    expect(db.ownsIcon(u.id, streak.STREAK_ICON)).toBe(true);
    expect(streak.claimStreakReward(u.id, ds[6])).toBeNull();
    for (const d of ds.slice(7, 14)) streak.markPlayed(u.id, d);
    expect(streak.claimStreakReward(u.id, ds[13])).toEqual({ days: 14, coins: 100, icon: null });
  });

  it('a reward not collected on the day comes with the next game', () => {
    const u = auth.createGuest();
    const ds = days('2026-05-01', 8);
    for (const d of ds) streak.markPlayed(u.id, d);
    expect(streak.claimStreakReward(u.id, ds[7])).toEqual({ days: 7, coins: 100, icon: streak.STREAK_ICON });
  });

  it('the streak icon can’t be bought, only used once earned', async () => {
    const g = auth.createGuest();
    const r = auth.register('StreakFan', 'secret123', g);
    if (!r.ok) throw new Error(r.error);
    const u = r.user;
    db.addCoins(u.id, 5000);
    const post = (p: string) => fetch(base + p, { method: 'POST', body: '{}', headers: { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json' } });
    expect((await post(`/icons/${streak.STREAK_ICON}/buy`)).status).toBe(403);
    expect((await post(`/icons/${streak.STREAK_ICON}/select`)).status).toBe(402);
    for (const d of days('2026-06-01', 7)) streak.markPlayed(u.id, d);
    streak.claimStreakReward(u.id, '2026-06-07');
    expect((await post(`/icons/${streak.STREAK_ICON}/select`)).status).toBe(200);
  });

  describe('in the game server', () => {
    afterEach(() => vi.useRealTimers());
    it('finishing any game marks today', () => {
      vi.useFakeTimers();
      const io = { to: () => ({ emit: () => {} }) };
      const game = new gameMod.GameServer(io as never);
      const u = auth.createGuest();
      game.practice(u, 'color');
      game.forfeit(u);
      vi.advanceTimersByTime(5000);
      expect(streak.streakOf(u.id).playedToday).toBe(true);
    });
  });
});

describe('push: a friend played your duel', () => {
  const sub = (endpoint: string) => ({ endpoint, keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' } });

  it('only the browsers’ own push services are accepted', () => {
    expect(push.cleanSubscription(sub('https://fcm.googleapis.com/fcm/send/abc'))).not.toBeNull();
    expect(push.cleanSubscription(sub('https://updates.push.services.mozilla.com/wpush/v2/abc'))).not.toBeNull();
    expect(push.cleanSubscription(sub('https://web.push.apple.com/abc'))).not.toBeNull();
    expect(push.cleanSubscription(sub('https://evil.example.com/abc'))).toBeNull();
    expect(push.cleanSubscription(sub('http://fcm.googleapis.com/abc'))).toBeNull();
    expect(push.cleanSubscription(sub('https://fcm.googleapis.com.evil.com/abc'))).toBeNull();
    expect(push.cleanSubscription({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a b', auth: 'x' } })).toBeNull();
  });

  it('the message is in the player’s language', () => {
    expect(push.duelPlayedMessage('ro', 'Ana', 'loss', 1, 2)).toEqual({ title: 'Ana ți-a jucat duelul', body: 'Ana te-a învins cu 2–1. Apasă pentru revanșă.' });
    expect(push.duelPlayedMessage('xx', 'Ana', 'win', 2, 0).title).toBe('Ana played your duel');
  });

  it('subscribe over the API, get notified when the link is played, drop gone subscriptions', async () => {
    const owner = auth.createGuest();
    const key = (await (await fetch(base + '/push', { headers: { Authorization: `Bearer ${owner.token}` } })).json()) as any;
    expect(key.key).toMatch(/^[A-Za-z0-9_-]{80,}$/);
    expect(key.subscribed).toBe(false);
    const res = await fetch(base + '/push/subscribe', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: sub('https://fcm.googleapis.com/fcm/send/owner1'), lang: 'de' }),
    });
    expect(res.status).toBe(200);
    expect(push.hasSubscription(owner.id)).toBe(true);

    const sent: { endpoint: string; payload: any }[] = [];
    push.setDeliver(async (s, payload) => {
      sent.push({ endpoint: s.endpoint, payload: JSON.parse(payload) });
      return { statusCode: 201, body: '', headers: {} };
    });
    push.notifyDuelPlayed(owner.id, 'Bob', 'win', 2, 1);
    await new Promise((r) => setTimeout(r, 10));
    expect(sent).toEqual([{ endpoint: 'https://fcm.googleapis.com/fcm/send/owner1', payload: { title: 'Bob hat dein Duell gespielt', body: 'Du hast 2–1 gewonnen. Tippe für die Revanche.', url: '/', tag: 'duel-played' } }]);

    push.setDeliver(async () => {
      throw Object.assign(new Error('gone'), { statusCode: 410 });
    });
    push.notifyDuelPlayed(owner.id, 'Bob', 'win', 2, 1);
    await new Promise((r) => setTimeout(r, 10));
    expect(push.hasSubscription(owner.id)).toBe(false);
  });

  it('a bad subscription is refused', async () => {
    const u = auth.createGuest();
    const res = await fetch(base + '/push/subscribe', {
      method: 'POST',
      headers: { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: sub('https://169.254.169.254/latest') }),
    });
    expect(res.status).toBe(400);
  });
});
