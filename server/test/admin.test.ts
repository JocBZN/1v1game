import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';
process.env.ADMIN_TOKEN = 'admin-test-pass';

let base = '';
let server: import('node:http').Server;

beforeAll(async () => {
  const auth = await import('../src/auth');
  const db = await import('../src/db');
  const g = auth.createGuest();
  db.touchLastSeen(g.id);
  const { mountAdmin } = await import('../src/admin');
  const app = express();
  mountAdmin(app);
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

const basic = (pass: string) => ({ authorization: 'Basic ' + Buffer.from('admin:' + pass).toString('base64') });

describe('/admin stats dashboard', () => {
  it('asks for the password', async () => {
    expect((await fetch(base + '/admin')).status).toBe(401);
    expect((await fetch(base + '/admin', { headers: basic('wrong') })).status).toBe(401);
  });

  it('logs in with the form and remembers it in a cookie', async () => {
    const login = (p: string) => fetch(base + '/admin/login', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'password=' + encodeURIComponent(p) });
    expect((await login('nope')).headers.get('location')).toBe('/admin?wrong=1');
    const ok = await login(' admin-test-pass ');
    expect(ok.headers.get('location')).toBe('/admin');
    const cookie = ok.headers.get('set-cookie')!.split(';')[0];
    expect(cookie).not.toContain('admin-test-pass');
    const page = await fetch(base + '/admin', { headers: { cookie } });
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('Live right now');
  });

  it('renders the page and the JSON with every section', async () => {
    const page = await fetch(base + '/admin', { headers: basic('admin-test-pass') });
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('Live right now');
    expect(html).toContain('http-equiv="refresh"');
    const s = (await (await fetch(base + '/admin/stats.json', { headers: basic('admin-test-pass') })).json()) as any;
    expect(s.today.visitors).toBe(1);
    expect(s.today.newVisitors).toBe(1);
    expect(s.today.hours).toHaveLength(24);
    expect(s.days.length).toBeGreaterThanOrEqual(29);
    expect(s.live).toHaveProperty('online');
  });
});
