import { useEffect, useState } from 'react';

const AD_SCRIPT = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';

/** A bait element with the class names blockers' cosmetic filters hide. */
function baitHidden(): Promise<boolean> {
  return new Promise((resolve) => {
    const b = document.createElement('div');
    b.className = 'adsbox ad-banner ad-placeholder pub_300x250 textads banner-ads';
    b.setAttribute('aria-hidden', 'true');
    b.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:300px;height:250px;pointer-events:none';
    b.innerHTML = '&nbsp;';
    document.body.appendChild(b);
    setTimeout(() => {
      const cs = getComputedStyle(b);
      const hidden = b.offsetHeight === 0 || cs.display === 'none' || cs.visibility === 'hidden';
      b.remove();
      resolve(hidden);
    }, 250);
  });
}

/** Blockers cancel the request to Google's ad script; a normal browser gets an opaque response. */
async function scriptBlocked(): Promise<boolean> {
  const once = () => fetch(AD_SCRIPT, { mode: 'no-cors', cache: 'no-store' }).then(() => false, () => true);
  if (!(await once())) return false;
  // one retry so a flaky network isn't taken for a blocker
  await new Promise((r) => setTimeout(r, 1500));
  return navigator.onLine !== false && (await once());
}

export async function detectAdBlock(): Promise<boolean> {
  const [bait, script] = await Promise.all([baitHidden(), scriptBlocked()]);
  return bait || script;
}

export function useAdBlock(enabled: boolean): boolean {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!enabled) return setBlocked(false);
    let on = true;
    void detectAdBlock().then((b) => on && setBlocked(b));
    return () => { on = false; };
  }, [enabled]);
  return blocked;
}

export type BrowserKind = 'brave' | 'firefox' | 'safari' | 'edge' | 'chrome' | 'phone';
export function browserKind(): BrowserKind {
  const ua = navigator.userAgent;
  if ((navigator as unknown as { brave?: unknown }).brave) return 'brave';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Edg\//.test(ua)) return 'edge';
  if (/Android|iPhone|iPad/.test(ua)) return /CriOS|Chrome/.test(ua) && /Android/.test(ua) ? 'phone' : /iPhone|iPad/.test(ua) ? 'safari' : 'phone';
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return 'safari';
  return 'chrome';
}
