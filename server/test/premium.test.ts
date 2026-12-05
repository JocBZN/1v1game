import crypto from 'node:crypto';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// In-memory database: must be set before db.ts is imported.
process.env.DB_PATH = ':memory:';
process.env.STRIPE_PAYMENT_LINK = 'https://buy.stripe.com/test_abc';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';

let auth: typeof import('../src/auth');
let db: typeof import('../src/db');
let base = '';
let server: import('node:http').Server;

beforeAll(async () => {
  auth = await import('../src/auth');
  db = await import('../src/db');
  const { createApi } = await import('../src/api');
  const { stripeWebhook } = await import('../src/payments');
  const app = express();
  app.post('/api/webhooks/stripe', express.raw({ type: '*/*' }), stripeWebhook);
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

/** Signed exactly like Stripe does: HMAC-SHA256(secret, "<t>.<body>"). */
function webhook(body: unknown, secret = 'whsec_test', t = Math.floor(Date.now() / 1000)) {
  const raw = JSON.stringify(body);
  const sig = crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
  return fetch(base + '/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${sig}` }, body: raw });
}
const paid = (userId: number, pi = 'pi_1001') => ({
  type: 'checkout.session.completed',
  data: { object: { id: 'cs_test_1', client_reference_id: `u${userId}`, payment_status: 'paid', payment_intent: pi, amount_total: 699, currency: 'usd', customer_details: { email: 'buyer@example.com' } } },
});
const refund = (pi = 'pi_1001') => ({ type: 'charge.refunded', data: { object: { payment_intent: pi, amount: 699, amount_refunded: 699 } } });

describe('premium', () => {
  it('free accounts see 5 duels a day in /me; the checkout link carries the user id', async () => {
    const u = account('BuyerOne');
    const me = await (await get('/me', u.token)).json() as any;
    expect(me.user.premium).toBe(false);
    expect(me.daily).toMatchObject({ used: 0, limit: 5 });
    const { url } = await (await get('/premium/checkout', u.token)).json() as any;
    expect(new URL(url).searchParams.get('client_reference_id')).toBe(`u${u.id}`);
  });

  it('guests must sign up before buying', async () => {
    const g = auth.createGuest();
    expect((await get('/premium/checkout', g.token)).status).toBe(403);
  });

  it('a signed checkout.session.completed turns Premium on; bad or old signatures are rejected; a full refund turns it off', async () => {
    const u = account('BuyerTwo');
    expect((await webhook(paid(u.id), 'wrong')).status).toBe(400);
    expect((await webhook(paid(u.id), 'whsec_test', Math.floor(Date.now() / 1000) - 3600)).status).toBe(400);
    expect(db.getUserById(u.id)!.premium).toBe(0);

    expect((await webhook(paid(u.id))).status).toBe(200);
    expect((await webhook(paid(u.id))).status).toBe(200); // retried delivery: harmless
    const me = await (await get('/me', u.token)).json() as any;
    expect(me.user.premium).toBe(true);
    expect(me.daily.limit).toBeNull();

    await webhook(refund());
    expect(db.getUserById(u.id)!.premium).toBe(0);
  });

  it('premium characters and borders need Premium', async () => {
    const u = account('BuyerThree');
    expect((await post('/icons/char-fox/select', u.token)).status).toBe(402);
    expect((await post('/frame/gold', u.token)).status).toBe(402);
    expect((await post('/frame/none', u.token)).status).toBe(200);
    db.setPremium(u.id, true);
    expect((await post('/icons/char-fox/select', u.token)).status).toBe(200);
    const me = await (await post('/frame/gold', u.token)).json() as any;
    expect(me.user).toMatchObject({ avatar: 'char-fox', frame: 'gold', premium: true });
  });

  it('Premium is given by hand only to the existing account named exactly Honduras', async () => {
    const res = await fetch(`${base}/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: 'Honduras', password: 'secret123' }) });
    const fresh = (await res.json()) as any;
    expect(fresh.user.premium).toBe(false); // a new sign-up never gets it
    const cutoff = db.COMPED_PREMIUM.createdBefore;
    db.COMPED_PREMIUM.createdBefore = 0; // as if this account were made after the cutoff
    db.grantCompedPremium();
    expect(db.getUserById(fresh.user.id)!.premium).toBe(0); // created after the cutoff
    const old = account('Guatemala');
    db.grantCompedPremium();
    expect(db.getUserById(old.id)!.premium).toBe(0);
    db.COMPED_PREMIUM.createdBefore = Date.now() + 1000; // the real, older Honduras account
    db.grantCompedPremium();
    expect(db.getUserById(fresh.user.id)!.premium).toBe(1);
    db.COMPED_PREMIUM.createdBefore = cutoff;
  });

  it('PRO name colours: Premium only, 1 to 3 valid colours, shown only while Premium', async () => {
    const u = account('Rainbowed');
    const send = (colors: unknown) => fetch(`${base}/name-colors`, { method: 'POST', headers: { authorization: `Bearer ${u.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ colors }) });
    expect((await send(['#ff0000'])).status).toBe(402);
    db.setPremium(u.id, true);
    expect((await send([])).status).toBe(400);
    expect((await send(['#ff0000', '#00ff00', '#0000ff', '#ffffff'])).status).toBe(400);
    expect((await send(['red'])).status).toBe(400);
    let me = await (await send(['#FF0000', '#00ff00'])).json() as any;
    expect(me.user.colors).toEqual(['#ff0000', '#00ff00']);
    const board = await (await get('/leaderboard/general', u.token)).json() as any;
    expect(board).toBeTruthy();
    db.setPremium(u.id, false);
    me = await (await get('/me', u.token)).json() as any;
    expect(me.user.colors).toBeNull();
    db.setPremium(u.id, true);
    me = await (await send(null)).json() as any;
    expect(me.user.colors).toBeNull();
  });

  it('plain backgrounds are free for everyone and stay after Premium ends', async () => {
    const u = account('Plain');
    let me = await (await post('/background/grid', u.token)).json() as any;
    expect(me.user.bg).toBe('grid');
    me = await (await post('/background/sunset', u.token)).json() as any;
    expect(me.user.bg).toBe('sunset');
    db.setPremium(u.id, true);
    await post('/background/lagoon', u.token);
    db.setPremium(u.id, false);
    me = await (await get('/me', u.token)).json() as any;
    expect(me.user.bg).toBe('lagoon');
  });

  it('illustrated scenes need Premium and only show for Premium players', async () => {
    const u = account('Painter');
    expect((await post('/background/space', u.token)).status).toBe(402);
    expect((await post('/background/nope', u.token)).status).toBe(404);
    expect((await post('/background/default', u.token)).status).toBe(200);
    db.setPremium(u.id, true);
    let me = await (await post('/background/space', u.token)).json() as any;
    expect(me.user.bg).toBe('space');
    db.setPremium(u.id, false);
    me = await (await get('/me', u.token)).json() as any;
    expect(me.user.bg).toBeNull(); // lapsed Premium: back to the classic page
    db.setPremium(u.id, true);
    me = await (await post('/background/default', u.token)).json() as any;
    expect(me.user.bg).toBeNull();
  });

  it('counts ranked duels per UTC day', async () => {
    const u = account('Counter');
    const { utcDay } = await import('../src/premium');
    for (let i = 0; i < 5; i++) db.countDailyDuel(u.id, utcDay());
    expect(db.dailyDuels(u.id, utcDay())).toBe(5);
    expect(db.dailyDuels(u.id, '2000-01-01')).toBe(0);
  });
});
