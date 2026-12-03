/**
 * AdSense H5 Games Ads (Ad Placement API): full-screen ads between duels and opt-in rewarded ads.
 * Only on when the server sends ads.h5 (ADSENSE_H5=on|test), never for Premium players and never
 * during a round. If Google has no ad, or an ad blocker is on, every call simply finishes with no ad.
 */
import { loadConfig } from './config';
import { isMuted } from './sound';

type Placement = Record<string, unknown>;
type W = Window & { adsbygoogle?: unknown[]; adBreak?: (o: Placement) => void; adConfig?: (o: Placement) => void };
const w = window as W;

let ready: Promise<boolean> | null = null;

function init(): Promise<boolean> {
  ready ??= loadConfig().then((cfg) => {
    const ads = cfg.ads;
    if (!ads?.h5) return false;
    w.adsbygoogle = w.adsbygoogle || [];
    w.adBreak = w.adConfig = (o: Placement) => { w.adsbygoogle!.push(o); };
    // The same script as the banners; the attributes are only read if it is not loaded yet.
    if (!document.querySelector('script[src*="adsbygoogle.js"]')) {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ads.client)}`;
      s.crossOrigin = 'anonymous';
      s.dataset.adFrequencyHint = '120s'; // at most one interstitial every 2 minutes
      if (ads.h5.test) s.dataset.adbreakTest = 'on';
      document.head.appendChild(s);
    }
    w.adConfig!({ preloadAdBreaks: 'on', sound: isMuted() ? 'off' : 'on' });
    return true;
  });
  return ready;
}

/** Start loading early (home screen), so the first ad break is ready in time. */
export function warmUpAds(premium: boolean) {
  if (!premium) void init();
}

/** A full-screen ad at a natural pause (e.g. before the next duel). Resolves when the game may continue. */
export async function interstitial(name: string, premium: boolean): Promise<void> {
  if (premium || !(await init())) return;
  await new Promise<void>((done) => {
    const t = setTimeout(done, 15_000); // never let the game hang on an ad
    w.adBreak!({ type: 'next', name, adBreakDone: () => { clearTimeout(t); done(); } });
  });
}

/**
 * Asks Google for a rewarded ad. Calls onAvailable(show) if one is ready: call show() when the player
 * chooses to watch it. Resolves true only if the ad was watched to the end.
 */
export async function rewarded(name: string, onAvailable: (show: () => void) => void): Promise<boolean> {
  if (!(await init())) return false;
  return new Promise<boolean>((done) => {
    let viewed = false;
    w.adBreak!({
      type: 'reward',
      name,
      beforeReward: (showAdFn: () => void) => onAvailable(showAdFn),
      adViewed: () => { viewed = true; },
      adDismissed: () => { viewed = false; },
      adBreakDone: () => done(viewed),
    });
  });
}
