import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { capture } from './analytics';
import { getPurchase, getUserById, recordPurchase } from './db';

/**
 * Premium is sold through Stripe (Managed Payments: Stripe is the merchant of record and handles VAT,
 * fraud and disputes). Lemon Squeezy, the first choice, closed to new stores. Set on Railway:
 *  - STRIPE_PAYMENT_LINK   the Payment Link for "1v1game Premium" ($6.99, one-time), e.g. https://buy.stripe.com/abc123
 *                          (after payment it should redirect to https://1v1game.net/?premium=thanks#/premium)
 *  - STRIPE_WEBHOOK_SECRET the signing secret (whsec_…) of the webhook https://1v1game.net/api/webhooks/stripe
 *                          with the events checkout.session.completed, checkout.session.async_payment_succeeded,
 *                          charge.refunded
 */

export const checkoutEnabled = () => !!process.env.STRIPE_PAYMENT_LINK && !!process.env.STRIPE_WEBHOOK_SECRET;

/** Buy link for one account: Stripe carries `client_reference_id` into the completed checkout session. */
export function checkoutUrl(userId: number): string | null {
  const base = process.env.STRIPE_PAYMENT_LINK;
  if (!base) return null;
  const u = new URL(base);
  u.searchParams.set('client_reference_id', `u${userId}`);
  return u.toString();
}

/**
 * Stripe's `Stripe-Signature: t=<unix>,v1=<hex>[,v1=…]` = HMAC-SHA256(secret, "<t>.<raw body>").
 * Rejects signatures older than `toleranceSec` (replays).
 */
export function validStripeSignature(raw: Buffer, header: string | undefined, secret: string, now = Date.now(), toleranceSec = 300): boolean {
  if (!header) return false;
  const parts = header.split(',').map((p) => p.split('=') as [string, string]);
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!Number.isFinite(t) || !sigs.length || Math.abs(now / 1000 - t) > toleranceSec) return false;
  const want = Buffer.from(crypto.createHmac('sha256', secret).update(`${t}.`).update(raw).digest('hex'));
  return sigs.some((s) => {
    const got = Buffer.from(s);
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  });
}

interface StripeEvent {
  type?: string;
  data?: { object?: Record<string, unknown> };
}

type Order = { orderId: string; userId: number; status: 'paid' | 'refunded'; provider: string; totalCents: number | null; currency: string | null; email: string | null };

/** What a verified Stripe event means for us (pure apart from the refund lookup, so it can be tested). */
export function interpretStripeEvent(ev: StripeEvent, lookup: (orderId: string) => { user_id: number } | undefined = getPurchase): Order | null {
  const o = ev.data?.object ?? {};
  if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
    if (o.payment_status !== 'paid') return null; // async methods (bank debits) confirm later
    const ref = String(o.client_reference_id ?? '');
    const userId = Number(ref.replace(/^u/, ''));
    if (!/^u\d+$/.test(ref) || !Number.isInteger(userId) || userId <= 0) return null;
    const key = String(o.payment_intent ?? o.id ?? '');
    if (!key) return null;
    const details = o.customer_details as { email?: string } | undefined;
    return {
      orderId: `st_${key}`, userId, status: 'paid', provider: 'stripe',
      totalCents: typeof o.amount_total === 'number' ? o.amount_total : null,
      currency: typeof o.currency === 'string' ? o.currency : null,
      email: details?.email ?? null,
    };
  }
  if (ev.type === 'charge.refunded') {
    // Only a full refund takes Premium away.
    if (typeof o.amount === 'number' && typeof o.amount_refunded === 'number' && o.amount_refunded < o.amount) return null;
    const key = String(o.payment_intent ?? '');
    const p = key ? lookup(`st_${key}`) : undefined;
    if (!p) return null;
    return { orderId: `st_${key}`, userId: p.user_id, status: 'refunded', provider: 'stripe', totalCents: null, currency: null, email: null };
  }
  return null;
}

/** POST /api/webhooks/stripe, mounted with express.raw() so the signature can be checked. */
export function stripeWebhook(req: Request, res: Response) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const raw = req.body as Buffer;
  if (!secret || !Buffer.isBuffer(raw)) return res.status(503).json({ error: 'not_configured' });
  if (!validStripeSignature(raw, req.header('stripe-signature'), secret)) return res.status(400).json({ error: 'bad_signature' });
  let ev: StripeEvent;
  try {
    ev = JSON.parse(raw.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'bad_json' });
  }
  const order = interpretStripeEvent(ev);
  // Anything we don't act on is still acknowledged, or Stripe keeps retrying it.
  if (!order) return res.json({ received: true, ignored: true });
  if (!getUserById(order.userId)) return res.json({ received: true, ignored: 'unknown_user' });
  recordPurchase(order);
  capture(order.userId, order.status === 'paid' ? 'premium_bought' : 'premium_refunded', { total_cents: order.totalCents, currency: order.currency });
  res.json({ received: true });
}
