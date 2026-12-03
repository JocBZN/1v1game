/**
 * Contact form: messages from /contact are kept in the database and listed at /admin/messages,
 * so no email address has to be published on the site.
 */
import express from 'express';
import { db } from './db';

db.exec(`CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  topic TEXT NOT NULL,
  name TEXT NOT NULL,
  reply_to TEXT NOT NULL,
  message TEXT NOT NULL
)`);

export const TOPICS = ['General question', 'Bug report', 'Wrong question or answer', 'Account or data deletion', 'Premium or payment', 'Advertising or business', 'Other'];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/** At most 5 messages per IP per hour. */
const recent = new Map<string, number[]>();
function allowed(ip: string): boolean {
  const now = Date.now();
  const list = (recent.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (list.length >= 5) return false;
  list.push(now);
  recent.set(ip, list);
  if (recent.size > 5000) recent.clear();
  return true;
}

export function mountContact(app: express.Express) {
  app.post('/contact', express.urlencoded({ extended: false, limit: '16kb' }), (req, res) => {
    const b = req.body ?? {};
    // "website" is a hidden field: people leave it empty, spam bots fill it in.
    if (clip(b.website, 10)) return res.redirect(303, '/contact?sent=1');
    const message = clip(b.message, 4000);
    if (message.length < 5) return res.redirect(303, '/contact?error=empty');
    if (!allowed(req.ip ?? '')) return res.redirect(303, '/contact?error=limit');
    const topic = TOPICS.includes(clip(b.topic, 60)) ? clip(b.topic, 60) : 'Other';
    db.prepare('INSERT INTO contact_messages (created_at, topic, name, reply_to, message) VALUES (?, ?, ?, ?, ?)')
      .run(Date.now(), topic, clip(b.name, 80), clip(b.reply_to, 200), message);
    res.redirect(303, '/contact?sent=1');
  });
}

/** The admin list (the route itself is guarded in admin.ts). */
export function messagesHtml(): string {
  const rows = db.prepare('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 300').all() as {
    id: number; created_at: number; topic: string; name: string; reply_to: string; message: string;
  }[];
  const items = rows.map((m) => `<article><header><b>${esc(m.topic)}</b><span>${new Date(m.created_at).toLocaleString('ro-RO', { timeZone: 'Europe/Bucharest' })}</span></header>
<p class="who">${esc(m.name || 'fără nume')}${m.reply_to ? ` · ${esc(m.reply_to)}` : ''}</p><p>${esc(m.message).replace(/\n/g, '<br>')}</p></article>`).join('');
  return `<!doctype html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Mesaje | 1v1game</title><style>body{font-family:system-ui,sans-serif;background:#f4f4f7;color:#14151a;margin:0;padding:24px}main{max-width:760px;margin:0 auto}
a{color:#6366f1}article{background:#fff;border-radius:14px;padding:16px 18px;margin:12px 0;box-shadow:0 1px 3px #0001}header{display:flex;justify-content:space-between;gap:12px}
header span,.who{color:#8a8d99;font-size:14px}p{margin:8px 0 0;line-height:1.5;white-space:normal;overflow-wrap:anywhere}</style></head>
<body><main><p><a href="/admin">← statistici</a></p><h1>Mesaje de contact (${rows.length})</h1>${items || '<p>Niciun mesaj încă.</p>'}</main></body></html>`;
}
