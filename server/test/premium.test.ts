import crypto from 'node:crypto';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// In-memory database: must be set before db.ts is imported.
process.env.DB_PATH = ':memory:';
process.env.LEMON_CHECKOUT_URL = 'https://shop.example/buy/abc';
process.env.LEMON_WEBHOOK_SECRET = 'whsec_test';

let auth: typeof import('../src/auth');
let db: typeof import('../src/db');
let base = '';
let server: import('node:http').Server;

beforeAll(async () => {
  auth = await import('../src/auth');
  db = await import('../src/db');
  const { createApi } = await import('../src/api');
  const { lemonWebhook } = await import('../src/payments');
  const app = express();
  app.post('/api/webhooks/lemonsqueezy', express.raw({ type: '*/*' }), lemonWebhook);
  app.use('/api', createApi());
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => server.close());

function account(nick: string) {
  const g = auth.createGuest();
  const r = auth.register(nick, 'secret123', g);
  if (!r.ok) throw new Error(r.error);
  return r.user;
}
const get = (path: string, token: string) => fetch(base + path, { headers: { authorization: `Bearer ${token}` } });
const post = (path: string, token: string) => fetch(base + path, { method: 'POST', headers: { authorization: `Bearer ${token}` } });

function webhook(body: unknown, secret = 'whsec_test') {
  const raw = JSON.stringify(body);
  const sig = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  return fetch(base + '/webhooks/lemonsqueezy', { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': sig }, body: raw });
}
const order = (event: string, userId: number, status = 'paid', id = '1001') => ({
  meta: { event_name: event, custom_data: { user_id: String(userId) } },
  data: { id, type: 'orders', attributes: { status, total: 699, currency: 'USD', user_email: 'buyer@example.com' } },
});

describe('premium', () => {
  it('free accounts see 5 duels a day in /me; the checkout link carries the user id', async () => {
    const u = account('BuyerOne');
    const me = await (await get('/me', u.token)).json() as any;
    expect(me.user.premium).toBe(false);
    expect(me.daily).toMatchObject({ used: 0, limit: 5 });
    const { url } = await (await get('/premium/checkout', u.token)).json() as any;
    expect(new URL(url).searchParams.get('checkout[custom][user_id]')).toBe(String(u.id));
  });

  it('guests must sign up before buying', async () => {
    const g = auth.createGuest();
    expect((await get('/premium/checkout', g.token)).status).toBe(403);
  });

  it('a signed order_created webhook turns Premium on; a bad signature is rejected; a refund turns it off', async () => {
    const u = account('BuyerTwo');
    expect((await webhook(order('order_created', u.id), 'wrong')).status).toBe(401);
    expect(db.getUserById(u.id)!.premium).toBe(0);

    expect((await webhook(order('order_created', u.id))).status).toBe(200);
    expect((await webhook(order('order_created', u.id))).status).toBe(200); // retried delivery: harmless
    const me = await (await get('/me', u.token)).json() as any;
    expect(me.user.premium).toBe(true);
    expect(me.daily.limit).toBeNull();

    await webhook(order('order_refunded', u.id, 'refunded'));
    expect(db.getUserById(u.id)!.premium).toBe(0);
  });

  it('premium characters and borders need Premium', async () => {
    const u = account('BuyerThree');
    expect((await post('/icons/char-fox/select', u.token)).status).toBe(402);
    expect((await post('/frame/gold', u.token)).status).toBe(402);
    expect((await post('/frame/league', u.token)).status).toBe(200);
    db.setPremium(u.id, true);
    expect((await post('/icons/char-fox/select', u.token)).status).toBe(200);
    const me = await (await post('/frame/gold', u.token)).json() as any;
    expect(me.user).toMatchObject({ avatar: 'char-fox', frame: 'gold', premium: true });
  });

  it('counts ranked duels per UTC day', async () => {
    const u = account('Counter');
    const { utcDay } = await import('../src/premium');
    for (let i = 0; i < 5; i++) db.countDailyDuel(u.id, utcDay());
    expect(db.dailyDuels(u.id, utcDay())).toBe(5);
    expect(db.dailyDuels(u.id, '2000-01-01')).toBe(0);
  });
});
