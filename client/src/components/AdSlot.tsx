import { useEffect, useRef, useState } from 'react';
import type { Me } from '../lib/api';
import { useConfig } from '../lib/config';
import { cn } from '../lib/cn';

/**
 * One AdSense display unit (responsive banner, never video). Rules:
 *  - only on calm screens (home, results), never during a duel
 *  - never for Premium players
 *  - its space is reserved up front so the page doesn't jump when the ad arrives
 * Nothing renders until ADSENSE_CLIENT and the slot id are set on the server.
 */
let scriptAdded = false;
function loadAdSense(client: string) {
  if (scriptAdded) return;
  scriptAdded = true;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  s.crossOrigin = 'anonymous';
  document.head.appendChild(s);
}

/** The phone and PC layouts both exist in the page (one hidden by CSS): only the visible one gets an ad. */
function useLayout(): 'phone' | 'pc' {
  const q = '(min-width: 1024px)';
  const [pc, setPc] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setPc(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return pc ? 'pc' : 'phone';
}

export function AdSlot({ me, where, layout, className }: { me: Me; where: 'home' | 'result'; layout: 'phone' | 'pc'; className?: string }) {
  const current = useLayout();
  const cfg = useConfig();
  const ref = useRef<HTMLModElement>(null);
  const client = cfg?.ads?.client;
  const slot = cfg?.ads?.slots[where];
  const show = !!client && !!slot && !me.user.premium && current === layout;

  useEffect(() => {
    if (!show || !ref.current || ref.current.dataset.adsbygoogleStatus || ref.current.offsetWidth === 0) return;
    loadAdSense(client!);
    try {
      ((window as unknown as { adsbygoogle?: unknown[] }).adsbygoogle ||= []).push({});
    } catch {
      /* blocked by an ad blocker: fine */
    }
  }, [show, client, slot]);

  if (!show) return null;
  return (
    <aside className={cn('w-full overflow-hidden rounded-3xl bg-surface/60 p-2', className)} aria-label="Advertisement">
      <div className="mb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-muted/70">Advertisement</div>
      <ins
        ref={ref}
        className="adsbygoogle block min-h-[100px] w-full"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={slot!}
        data-ad-format="horizontal"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
