import { useEffect, useRef } from 'react';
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

export function AdSlot({ me, where, className }: { me: Me; where: 'home' | 'result'; className?: string }) {
  const cfg = useConfig();
  const ref = useRef<HTMLModElement>(null);
  const client = cfg?.ads?.client;
  const slot = cfg?.ads?.slots[where];
  const show = !!client && !!slot && !me.user.premium;

  useEffect(() => {
    if (!show || !ref.current || ref.current.dataset.adsbygoogleStatus) return;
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
