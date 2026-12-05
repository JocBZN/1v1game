import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import { mountAdmin } from './admin';
import { mountContact } from './contact';
import { flush as flushAnalytics, mountPosthogProxy } from './analytics';
import { createApi } from './api';
import { stripeWebhook } from './payments';
import { db } from './db';
import { SERVER_ROOT } from './paths';
import { contentSecurityPolicy, mountSecurity } from './security';
import { DEPLOYED_AT, makeIndexRenderer, mountSeo, publicUrl } from './seo';
import { flagRegionPage, mountQuizPages, quizPaths } from './seo-quiz';
import { FLAG_REGION_PAGES } from './seo-quiz-content';
import { mountSitemaps } from './sitemaps';
import { mountSeoPack } from './seo-pack';
import { pruneIdleGuests } from './db';
import { normalizeCode } from './rooms';
import { challengePreview, getChallenge, normalizeChallengeCode } from './challenges';
import { DOMAIN_NAMES } from './domains';
import { challengeTallSvg, challengeWideSvg, renderPng } from './cards';
import { attachSockets } from './socket';
import { serveImage, warmImageCache } from './images';
import './modes/photos';
import './modes/vehicles';
import './modes/where';

const PORT = Number(process.env.PORT ?? 3001);
/** Built client (`npm run build`). In production the server hosts it, so everything is on one origin. */
const CLIENT_DIST = process.env.CLIENT_DIST ?? path.resolve(SERVER_ROOT, '..', 'client', 'dist');

const app = express();
// Behind the host's proxy: use X-Forwarded-For for the client IP (rate limits).
app.set('trust proxy', 1);
app.disable('x-powered-by');
mountSecurity(app);
// Same-origin app: no cross-origin API access needed in production.
if (process.env.NODE_ENV !== 'production') app.use(cors());
app.get('/health', (_req, res) => res.json({ ok: true }));
// Browser analytics go through our domain (see analytics.ts).
mountPosthogProxy(app);
app.get('/api/photo/:id', (req, res) => void serveImage(req, res));
// Stripe signs the raw body, so this route must see it before the API's JSON parser.
app.post('/api/webhooks/stripe', express.raw({ type: '*/*', limit: '512kb' }), stripeWebhook);
// AdSense: ads.txt names the publisher allowed to sell ads on this domain.
app.get('/ads.txt', (_req, res) => {
  const pub = (process.env.ADSENSE_CLIENT ?? '').replace(/^ca-/, '');
  if (!pub) return res.status(404).type('text/plain').send('');
  res.type('text/plain').send(`google.com, ${pub}, DIRECT, f08c47fec0942fa0
`);
});
app.use('/api', createApi());
mountAdmin(app);
mountContact(app);
// Generated multilingual pages first: they own /es/, /quiz/space/, /flag-quiz/north-america/ …
// The mental math game was retired: send old links and search traffic to the games hub.
app.get(['/mental-math', '/mental-math/'], (_req, res) => res.redirect(301, '/1v1-games'));
mountSeoPack(app);
mountQuizPages(app);
mountSeo(app, quizPaths);
mountSitemaps(app, {
  base: publicUrl,
  lastmod: DEPLOYED_AT,
  serverPages: () => FLAG_REGION_PAGES.map((r) => ({ path: `/flag-quiz/${r.id}`, html: flagRegionPage(r.id) })),
});

if (fs.existsSync(path.join(CLIENT_DIST, 'index.html'))) {
  const renderIndex = makeIndexRenderer(CLIENT_DIST);
  const sendIndex = (_req: express.Request, res: express.Response) => {
    const { html, inlineScriptHash } = renderIndex();
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Content-Security-Policy', contentSecurityPolicy([inlineScriptHash]));
    res.type('html').send(html);
  };
  app.get('/', sendIndex);
  // Private room links (/c/K7QX2): the app opens the room; never indexed, but with a link preview.
  app.get('/c/:code', (req, res) => {
    const code = normalizeCode(req.params.code);
    if (!code) return res.redirect(302, '/');
    const { html, inlineScriptHash } = renderIndex();
    const title = `Join my 1v1 duel · room ${code}`;
    const desc = 'Your friend challenged you to a 1v1 quiz duel: 3 rounds, best of three. Free in the browser, no sign-up.';
    const page = html
      .replace(/<meta name="robots" content="[^"]*"\s*\/?>/, '<meta name="robots" content="noindex, nofollow" />')
      .replace(/(<meta property="og:title" content=")[^"]*/, `$1${title}`)
      .replace(/(<meta property="og:description" content=")[^"]*/, `$1${desc}`)
      .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${title}`)
      .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${desc}`);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Security-Policy', contentSecurityPolicy([inlineScriptHash]));
    res.type('html').send(page);
  });
  // "Beat my exact duel" links (/vs/K7QX2M): the app plays the challenge; never indexed, with a preview for chats.
  app.get('/vs/:code', (req, res) => {
    const code = normalizeChallengeCode(req.params.code);
    const c = code ? getChallenge(code) : null;
    if (!c) return res.redirect(302, '/');
    const p = challengePreview(c);
    const { html, inlineScriptHash } = renderIndex();
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const games = p.domains.map((d) => DOMAIN_NAMES[d] ?? d).join(', ');
    const title = esc(`${p.by} challenges you: beat ${p.total.toLocaleString('en-US')} points`);
    const desc = esc(`Same ${p.domains.length} games, same questions: ${games}. One try, free in the browser, no sign-up.`);
    const page = html
      .replace(/<meta name="robots" content="[^"]*"\s*\/?>/, '<meta name="robots" content="noindex, nofollow" />')
      .replace(/(<meta property="og:title" content=")[^"]*/, `$1${title}`)
      .replace(/(<meta property="og:description" content=")[^"]*/, `$1${desc}`)
      .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${title}`)
      .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${desc}`)
      .replace(/(<meta property="og:image" content=")[^"]*/, `$1${publicUrl()}/card/vs/${p.code}.png`)
      .replace(/(<meta name="twitter:image" content=")[^"]*/, `$1${publicUrl()}/card/vs/${p.code}.png`)
      .replace(/(<meta property="og:image:alt" content=")[^"]*/, `$1${title}`);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Security-Policy', contentSecurityPolicy([inlineScriptHash]));
    res.type('html').send(page);
  });
  // The duel link's picture: /card/vs/K7QX2M.png (wide, for chat previews) or K7QX2M-tall.png (Stories, sharing as a photo).
  app.get('/card/vs/:file', (req, res) => {
    const m = /^([A-Za-z0-9]{6})(-tall)?\.png$/.exec(req.params.file);
    const code = m ? normalizeChallengeCode(m[1]) : null;
    const c = code ? getChallenge(code) : null;
    if (!c) return res.status(404).send('Not found');
    const p = challengePreview(c);
    const tall = !!m![2];
    const png = renderPng(`vs:${p.code}:${tall ? 't' : 'w'}`, tall ? challengeTallSvg(p) : challengeWideSvg(p));
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.type('png').send(png);
  });
  // Hashed assets can be cached forever; the rest (icons, manifest, service worker) briefly.
  app.use('/assets', express.static(path.join(CLIENT_DIST, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(
    express.static(CLIENT_DIST, {
      index: false,
      maxAge: '1h',
      setHeaders: (res, file) => {
        if (file.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache');
      },
    }),
  );
  // Anything else that isn't a file or an API route gets the app (it uses #hash routes), but as a
  // real 404 + noindex: an unknown URL answering 200 with the home page is a soft 404 for Google.
  app.get('/{*page}', (req, res) => {
    if (path.extname(req.path)) return res.status(404).send('Not found');
    res.status(404).setHeader('X-Robots-Tag', 'noindex');
    sendIndex(req, res);
  });
  console.log(`[duel] serving client from ${CLIENT_DIST}`);
}

const server = http.createServer(app);
attachSockets(server);

server.listen(PORT, () => {
  console.log(`[duel] server on http://localhost:${PORT}`);
  // Fill the picture cache in the background (the disk cache starts empty after each deploy).
  // Off by default: Commons throttles bulk downloads from cloud servers. WARM_IMAGES=1 turns it on.
  if (process.env.NODE_ENV === 'production' && process.env.WARM_IMAGES === '1') warmImageCache();
});

// Every visit without a token (crawlers included, now that robots.txt allows /api/guest) creates a
// guest. Guests that never played anything are removed after two days.
const GUEST_TTL_MS = 2 * 24 * 3600 * 1000;
const prune = () => {
  const n = pruneIdleGuests(Date.now() - GUEST_TTL_MS);
  if (n) console.log(`[duel] removed ${n} idle guest accounts`);
};
prune();
setInterval(prune, 6 * 3600 * 1000).unref();

// Hosts stop the old instance with SIGTERM on every deploy: close cleanly so SQLite is checkpointed.
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sig, async () => {
    console.log(`[duel] ${sig}, shutting down`);
    server.close();
    await flushAnalytics(); // send queued analytics events (bounded by its 10 s timeout)
    db.close();
    process.exit(0);
  });
}
