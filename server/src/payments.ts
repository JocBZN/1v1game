import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { capture } from './analytics';
import { getUserById, recordPurchase } from './db';

/**
 * Premium is sold through Lemon Squeezy (merchant of record: it charges the buyer, handles EU VAT and
 * pays out). Set on Railway:
 *  - LEMON_CHECKOUT_URL  the product's "Share" buy link, e.g. https://1v1game.lemonsqueezy.com/buy/<uuid>
 *  - LEMON_WEBHOOK_SECRET the signing secret of the webhook pointed at https://1v1game.net/api/webhooks/lemonsqueezy
 *                        (events: order_created, order_refunded)
 *  - LEMON_VARIANT_ID    optional: only orders for this variant count
 */

export const checkoutEnabled = () => !!process.env.LEMON_CHECKOUT_URL && !!process.env.LEMON_WEBHOOK_SECRET;

/** Buy link for one account: the user id travels with the order and comes back in the webhook. */
export function checkoutUrl(userId: number, email?: string): string | null {
  const base = process.env.LEMON_CHECKOUT_URL;
  if (!base) return null;
  const u = new URL(base);
  u.searchParams.set('checkout[custom][user_id]', String(userId));
  if (email) u.searchParams.set('checkout[email]', email);
  return u.toString();
}

/** Constant-time check of Lemon Squeezy's X-Signature (hex HMAC-SHA256 of the raw body). */
export function validSignature(raw: Buffer, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const want = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const a = Buffer.from(want, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

interface LemonOrderEvent {
  meta?: { event_name?: string; custom_data?: { user_id?: string | number } };
  data?: {
    id?: string;
    type?: string;
    attributes?: {
      status?: string;
      total?: number;
      currency?: string;
      user_email?: string;
      first_order_item?: { variant_id?: number | string };
    };
  };
}

/** What a verified webhook body means for us (pure, so it can be tested). */
export function interpretOrderEvent(ev: LemonOrderEvent, variantId = process.env.LEMON_VARIANT_ID) {
  const name = ev.meta?.event_name;
  const userId = Number(ev.meta?.custom_data?.user_id);
  const a = ev.data?.attributes;
  if (ev.data?.type !== 'orders' || !ev.data.id || !Number.isInteger(userId) || userId <= 0 || !a) return null;
  if (variantId && String(a.first_order_item?.variant_id ?? '') !== String(variantId)) return null;
  let status: 'paid' | 'refunded' | null = null;
  if (name === 'order_created' && a.status === 'paid') status = 'paid';
  if (name === 'order_refunded' || a.status === 'refunded') status = 'refunded';
  if (!status) return null;
  return {
    orderId: `ls_${ev.data.id}`, userId, status, provider: 'lemonsqueezy',
    totalCents: typeof a.total === 'number' ? a.total : null, currency: a.currency ?? null, email: a.user_email ?? null,
  };
}

/** POST /api/webhooks/lemonsqueezy, mounted with express.raw() so the signature can be checked. */
export function lemonWebhook(req: Request, res: Response) {
  const secret = process.env.LEMON_WEBHOOK_SECRET;
  const raw = req.body as Buffer;
  if (!secret || !Buffer.isBuffer(raw)) return res.status(503).json({ error: 'not_configured' });
  if (!validSignature(raw, req.header('x-signature'), secret)) return res.status(401).json({ error: 'bad_signature' });
  let ev: LemonOrderEvent;
  try {
    ev = JSON.parse(raw.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'bad_json' });
  }
  const order = interpretOrderEvent(ev);
  // Anything we don't act on is still acknowledged, or Lemon Squeezy keeps retrying it.
  if (!order) return res.json({ ok: true, ignored: true });
  if (!getUserById(order.userId)) return res.json({ ok: true, ignored: 'unknown_user' });
  recordPurchase(order);
  capture(order.userId, order.status === 'paid' ? 'premium_bought' : 'premium_refunded', { total_cents: order.totalCents, currency: order.currency });
  res.json({ ok: true });
}
