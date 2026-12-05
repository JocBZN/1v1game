import { capture } from './analytics';
import express, { type Request, type Response, type NextFunction } from 'express';
import { authenticate, changePassword, createGuest, login, register } from './auth';
import { duelsPlayed, fillUserCountry, setUserCountry, touchLastSeen, getLeaderboard, getRank, getRatings, getRecentDuels, getUserById, type User, buyIcon, getCoins, ownedIcons, ownsIcon, setAvatarIcon, dailyDuels, setAvatarFrame, setAppBackground, setNameColors, grantRewardedDuel } from './db';
import { FREE_DAILY_DUELS, PREMIUM_PRICE, cleanNameColors, getBackground, getFrame, nameColors, nextUtcMidnight, utcDay } from './premium';
import { checkoutEnabled, checkoutUrl } from './payments';
import { PROFILE_ICONS, getProfileIcon } from './icons';
import { RATING_TRACKS, isRatingTrack, type RatingTrack } from './domains';
import { leagueFor } from './leagues';
import { loadCountries } from './modes/flags';
import { clientIp, countryOf } from './visitors';
import { dailyState } from './daily';
import { cleanSubscription, deleteSubscription, hasSubscription, pushPublicKey, saveSubscription } from './push';
import { dailyTallSvg, renderPng } from './cards';
import { challengeInbox, challengePreview, challengeStatus, getChallenge, markInboxSeen, normalizeChallengeCode } from './challenges';

type AuthedRequest = Request & { user?: User };


function bearer(req: Request): string | undefined {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7) : undefined;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = authenticate(bearer(req));
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  req.user = user;
  next();
}

export function publicRatings(userId: number) {
  const rows = getRatings(userId);
  const out = {} as Record<RatingTrack, { rating: number; rd: number; wins: number; losses: number; draws: number; games: number }>;
  for (const t of RATING_TRACKS) {
    const r = rows[t];
    out[t] = { rating: Math.round(r.rating), rd: Math.round(r.rd), wins: r.wins, losses: r.losses, draws: r.draws, games: r.games };
  }
  return out;
}

const isCountry = (cc: string) => /^[A-Z]{2}$/.test(cc) && loadCountries().some((c) => c.code === cc);

function me(user: User) {
  const ratings = publicRatings(user.id);
  return {
    user: {
      id: user.id, nickname: user.nickname, guest: !!user.is_guest, avatar: user.avatar_icon ?? null,
      premium: !!user.premium, frame: user.avatar_frame ?? null,
      colors: nameColors(user.name_colors, user.premium),
      // free backgrounds always show; a Premium one only while Premium lasts
      bg: user.premium || getBackground(user.app_bg)?.premium === false ? user.app_bg ?? null : null,
      country: user.country ?? null,
    },
    ratings,
    league: leagueFor(ratings.general.rating),
    // Duels finished so far: the first ones start at once (no ban menu) and without pop-ups.
    duels: duelsPlayed(user.id),
    // Free accounts: ranked duels left today (Premium: unlimited).
    daily: { used: dailyDuels(user.id, utcDay()), limit: user.premium ? null : FREE_DAILY_DUELS, resetsAt: nextUtcMidnight() },
  };
}

/** Simple fixed-window limiter per client IP (in memory: fine for a single server). */
export function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = req.ip ?? 'unknown';
    let h = hits.get(ip);
    if (!h || now >= h.resetAt) {
      if (hits.size > 10_000) for (const [k, v] of hits) if (now >= v.resetAt) hits.delete(k);
      h = { n: 0, resetAt: now + windowMs };
      hits.set(ip, h);
    }
    if (++h.n > max) return res.status(429).json({ error: 'rate_limited' });
    next();
  };
}

export function createApi() {
  const api = express.Router();
  api.use(express.json({ limit: '10kb' }));

  // Instant guest account (play first, sign up later).
  api.post('/guest', rateLimit(30, 10 * 60_000), (_req, res) => {
    const user = createGuest();
    res.json({ token: user.token, ...me(user) });
  });

  // Create an account; a guest caller is upgraded in place (keeps rating and history).
  api.post('/register', rateLimit(10, 10 * 60_000), (req, res) => {
    const current = authenticate(bearer(req));
    const r = register(req.body?.nickname, req.body?.password, current);
    if (!r.ok) return res.status(400).json({ error: r.error });
    capture(r.user.id, 'signed_up', {
      from_guest: r.upgraded,
      games_as_guest: r.upgraded ? getRatings(r.user.id).general.games : 0,
      $set: { nickname: r.user.nickname, is_guest: false },
      $set_once: { signed_up_at: new Date().toISOString() },
    });
    res.json({ token: r.user.token, upgraded: r.upgraded, ...me(r.user) });
  });

  api.post('/login', rateLimit(20, 10 * 60_000), (req, res) => {
    const r = login(req.body?.nickname, req.body?.password);
    if (!r.ok) return res.status(401).json({ error: r.error });
    capture(r.user.id, 'logged_in', { $set: { nickname: r.user.nickname, is_guest: false } });
    res.json({ token: r.user.token, ...me(r.user) });
  });

  api.get('/config', (_req, res) => {
    const client = process.env.ADSENSE_CLIENT || null;
    res.json({
      premium: { price: PREMIUM_PRICE, enabled: checkoutEnabled(), freeDailyDuels: FREE_DAILY_DUELS },
      ads: client
        ? {
            client,
            slots: { home: process.env.ADSENSE_SLOT_HOME || null, result: process.env.ADSENSE_SLOT_RESULT || null },
            // H5 Games Ads (interstitials between duels, rewarded ads for an extra duel): set ADSENSE_H5=on once
            // AdSense has approved the site for games, or ADSENSE_H5=test to see Google's test ads.
            h5: process.env.ADSENSE_H5 === 'on' || process.env.ADSENSE_H5 === 'test' ? { test: process.env.ADSENSE_H5 === 'test' } : null,
          }
        : null,
    });
  });

  // Rewarded ad watched: one more free ranked duel today (at most REWARDED_PER_DAY a day).
  api.post('/ads/reward', requireAuth, rateLimit(10, 60 * 60_000), (req: AuthedRequest, res) => {
    const user = getUserById(req.user!.id);
    if (!user || user.premium) return res.status(400).json({ error: 'not needed' });
    const r = grantRewardedDuel(user.id, utcDay());
    if (!r.ok) return res.status(429).json({ error: 'limit' });
    capture(user.id, 'rewarded_ad_duel', { today: r.count });
    res.json({ ok: true, used: dailyDuels(user.id, utcDay()) });
  });

  // A friend's duel link (/vs/<code>): who sent it, the games, their score, and whether you can still play it.
  api.get('/challenge/:code', requireAuth, (req: AuthedRequest, res) => {
    const code = normalizeChallengeCode(req.params.code);
    const c = code ? getChallenge(code) : null;
    const status = challengeStatus(c, req.user!.id);
    capture(req.user!.id, 'challenge_opened', { code, status, by: c?.userId });
    res.json({ status, challenge: c ? challengePreview(c) : null });
  });
  // Web push ("a friend played your duel"): the key to subscribe with, then save or drop this browser.
  api.get('/push', requireAuth, (req: AuthedRequest, res) => res.json({ key: pushPublicKey(), subscribed: hasSubscription(req.user!.id) }));
  api.post('/push/subscribe', rateLimit(20, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    const sub = cleanSubscription(req.body?.subscription);
    if (!sub) return res.status(400).json({ error: 'bad_subscription' });
    saveSubscription(req.user!.id, sub, req.body?.lang);
    capture(req.user!.id, 'push_subscribed', { where: typeof req.body?.where === 'string' ? req.body.where.slice(0, 20) : undefined });
    res.json({ ok: true });
  });
  api.post('/push/unsubscribe', rateLimit(20, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    if (typeof req.body?.endpoint === 'string') deleteSubscription(req.user!.id, req.body.endpoint);
    res.json({ ok: true });
  });
  // Friends who played your duels since you last looked; POST /seen clears them.
  api.get('/challenges/inbox', requireAuth, (req: AuthedRequest, res) => res.json({ items: challengeInbox(req.user!.id) }));
  api.post('/challenges/seen', requireAuth, (req: AuthedRequest, res) => {
    markInboxSeen(req.user!.id);
    res.json({ ok: true });
  });

  // Today's daily result as a picture to share (only once finished).
  api.get('/daily/card.png', requireAuth, (req: AuthedRequest, res) => {
    const st = dailyState(req.user!.id);
    const p = st.played;
    if (!p?.finished) return res.status(404).json({ error: 'not played' });
    const card = { day: st.day, score: p.score, rank: p.rank, players: st.players, streak: st.streak.current, grid: p.grid ?? [] };
    const png = renderPng('daily:' + JSON.stringify(card), dailyTallSvg(card));
    res.setHeader('Cache-Control', 'private, no-cache');
    res.type('png').send(png);
  });

  // Daily challenge: today's games, your result and streak, the day's leaderboard.
  api.get('/daily', requireAuth, (req: AuthedRequest, res) => res.json(dailyState(req.user!.id)));

  api.get('/me', requireAuth, (req: AuthedRequest, res) => {
    touchLastSeen(req.user!.id);
    let user = req.user!;
    if (!user.country) {
      // First visit: the country leaderboard starts with the country the IP points to.
      const cc = countryOf(clientIp(req.headers, req.ip ?? ''));
      if (isCountry(cc)) {
        fillUserCountry(user.id, cc);
        user = getUserById(user.id) ?? user;
      }
    }
    res.json(me(user));
  });

  // Countries a player can pick in Profile (the flag game's list).
  api.get('/countries', (_req, res) => {
    res.json({ countries: loadCountries().map((c) => ({ code: c.code, name: c.name })) });
  });

  api.post('/country', rateLimit(30, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    const cc = typeof req.body?.country === 'string' ? req.body.country.toUpperCase() : '';
    if (!isCountry(cc)) return res.status(400).json({ error: 'bad_country' });
    setUserCountry(req.user!.id, cc);
    res.json(me(getUserById(req.user!.id)!));
  });

  api.get('/leaderboard/:track', requireAuth, (req: AuthedRequest, res) => {
    const track = req.params.track;
    if (!isRatingTrack(track)) return res.status(400).json({ error: 'bad_track' });
    // ?country=RO: only players from that country (the "your country" tab).
    const rawCountry = typeof req.query.country === 'string' ? req.query.country.toUpperCase() : '';
    const country = rawCountry && isCountry(rawCountry) ? rawCountry : null;
    if (rawCountry && !country) return res.status(400).json({ error: 'bad_country' });
    const rows = getLeaderboard(track, 100, country).map((r, i) => ({
      rank: i + 1,
      userId: r.user_id,
      nickname: r.nickname,
      avatar: r.avatar_icon ?? null,
      premium: !!r.premium,
      colors: nameColors(r.name_colors, r.premium),
      frame: r.avatar_frame ?? null,
      rating: Math.round(r.rating),
      wins: r.wins,
      losses: r.losses,
      draws: r.draws,
      games: r.games,
      league: leagueFor(r.rating).id,
    }));
    const mine = getRatings(req.user!.id)[track];
    // Guests are never ranked: they see the board and an invitation to sign up.
    const myEntry = mine.games > 0 && !req.user!.is_guest && (!country || req.user!.country === country)
      ? {
          rank: getRank(track, mine.rating, country),
          userId: req.user!.id,
          nickname: req.user!.nickname,
          avatar: req.user!.avatar_icon ?? null,
          premium: !!req.user!.premium,
          colors: nameColors(req.user!.name_colors, req.user!.premium),
          frame: req.user!.avatar_frame ?? null,
          rating: Math.round(mine.rating),
          wins: mine.wins, losses: mine.losses, draws: mine.draws, games: mine.games,
          league: leagueFor(mine.rating).id,
        }
      : null;
    res.json({ track, country, rows, me: myEntry, guest: !!req.user!.is_guest });
  });

  // ---- profile icons (registered accounts) ----
  const iconState = (user: User) => {
    const owned = new Set(ownedIcons(user.id));
    const fresh = getUserById(user.id);
    for (const i of PROFILE_ICONS) {
      if (i.tier === 'premium' ? !!fresh?.premium : i.tier !== 'streak' && i.price === 0) owned.add(i.id);
    }
    return { coins: getCoins(user.id), owned: [...owned], selected: getUserById(user.id)?.avatar_icon ?? null };
  };

  api.get('/icons', requireAuth, (req: AuthedRequest, res) => {
    res.json(iconState(req.user!));
  });

  api.post('/icons/:id/buy', rateLimit(60, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    if (req.user!.is_guest) return res.status(403).json({ error: 'not_registered' });
    const icon = getProfileIcon(req.params.id);
    if (!icon) return res.status(404).json({ error: 'not_found' });
    if (icon.tier === 'premium') return res.status(402).json({ error: 'premium_required', ...iconState(req.user!) });
    if (icon.tier === 'streak') return res.status(403).json({ error: 'streak_reward', ...iconState(req.user!) });
    const r = icon.price === 0 ? 'owned' : buyIcon(req.user!.id, icon.id, icon.price);
    if (r === 'not_enough_coins') return res.status(402).json({ error: r, ...iconState(req.user!) });
    res.json(iconState(req.user!));
  });

  api.post('/icons/:id/select', rateLimit(60, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    if (req.user!.is_guest) return res.status(403).json({ error: 'not_registered' });
    const icon = getProfileIcon(req.params.id);
    if (!icon) return res.status(404).json({ error: 'not_found' });
    if (icon.tier === 'premium' && !req.user!.premium) return res.status(402).json({ error: 'premium_required' });
    if ((icon.price > 0 || icon.tier === 'streak') && !ownsIcon(req.user!.id, icon.id)) return res.status(402).json({ error: 'not_owned' });
    setAvatarIcon(req.user!.id, icon.id);
    res.json(iconState(req.user!));
  });

  api.delete('/icons/selected', requireAuth, (req: AuthedRequest, res) => {
    setAvatarIcon(req.user!.id, null);
    res.json(iconState(req.user!));
  });

  // ---- avatar border (frame) ----
  api.post('/frame/:id', rateLimit(60, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    if (req.user!.is_guest) return res.status(403).json({ error: 'not_registered' });
    const frame = getFrame(req.params.id);
    if (!frame) return res.status(404).json({ error: 'not_found' });
    if (frame.premium && !req.user!.premium) return res.status(402).json({ error: 'premium_required' });
    setAvatarFrame(req.user!.id, frame.id === 'none' ? null : frame.id);
    res.json(me(getUserById(req.user!.id)!));
  });

  // ---- page background (Premium) ----
  // PRO name colours: 1–3 colours (Premium), or { colors: null } for the default PRO gradient.
  api.post('/name-colors', rateLimit(60, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    if (!req.user!.premium) return res.status(402).json({ error: 'premium_required' });
    const raw = req.body?.colors;
    const colors = raw === null ? null : cleanNameColors(raw);
    if (raw !== null && !colors) return res.status(400).json({ error: 'bad_colors' });
    setNameColors(req.user!.id, colors);
    res.json(me(getUserById(req.user!.id)!));
  });

  api.post('/background/:id', rateLimit(60, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    const bg = getBackground(req.params.id);
    if (!bg) return res.status(404).json({ error: 'not_found' });
    if (bg.premium && !req.user!.premium) return res.status(402).json({ error: 'premium_required' });
    setAppBackground(req.user!.id, bg.id === 'default' ? null : bg.id);
    res.json(me(getUserById(req.user!.id)!));
  });

  // ---- Premium checkout ----
  api.get('/premium/checkout', rateLimit(30, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    // Premium belongs to an account: a guest must sign up first so it can't be lost with the browser.
    if (req.user!.is_guest) return res.status(403).json({ error: 'not_registered' });
    if (req.user!.premium) return res.status(409).json({ error: 'already_premium' });
    const url = checkoutUrl(req.user!.id);
    if (!url || !checkoutEnabled()) return res.status(503).json({ error: 'not_configured' });
    res.json({ url });
  });

  // ---- password ----
  api.post('/password', rateLimit(10, 10 * 60_000), requireAuth, (req: AuthedRequest, res) => {
    const r = changePassword(req.user!, req.body?.current, req.body?.next);
    if (!r.ok) return res.status(r.error === 'bad_credentials' ? 401 : 400).json({ error: r.error });
    res.json({ token: r.user.token, ...me(r.user) });
  });

  api.get('/profile/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = req.params.id === 'me' ? req.user!.id : Number(req.params.id);
    const user = Number.isInteger(id) ? getUserById(id) : undefined;
    if (!user) return res.status(404).json({ error: 'not_found' });
    if (user.id === req.user!.id) return res.json({ ...me(user), recent: getRecentDuels(user.id, 10) });
    // Someone else: what their own profile shows (no account settings); guests have no public profile.
    if (user.is_guest) return res.status(404).json({ error: 'not_found' });
    const ratings = publicRatings(user.id);
    res.json({
      user: {
        id: user.id, nickname: user.nickname, guest: false, avatar: user.avatar_icon ?? null,
        premium: !!user.premium, frame: user.avatar_frame ?? null,
        colors: nameColors(user.name_colors, user.premium), bg: null, country: user.country ?? null,
      },
      ratings,
      league: leagueFor(ratings.general.rating),
      rank: ratings.general.games > 0 ? getRank('general', ratings.general.rating, null) : null,
      recent: getRecentDuels(user.id, 10),
    });
  });

  return api;
}
