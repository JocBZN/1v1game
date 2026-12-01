import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Crown, Heart, RotateCw, ShieldOff } from 'lucide-react';
import { browserKind, detectAdBlock, type BrowserKind } from '../lib/adblock';

const STEPS: Record<BrowserKind, { name: string; steps: string[] }> = {
  chrome: { name: 'Chrome', steps: ['Click your ad blocker’s icon next to the address bar (the puzzle piece if you can’t see it)', 'Choose “Pause on this site” or “Don’t run on pages on this domain”', 'Tap the button below'] },
  edge: { name: 'Edge', steps: ['Click your ad blocker’s icon next to the address bar', 'Choose to allow or pause it on this site', 'Tap the button below'] },
  firefox: { name: 'Firefox', steps: ['Click your ad blocker’s icon in the toolbar', 'Turn it off for this site', 'If the shield in the address bar is on, click it and turn off Enhanced Tracking Protection here', 'Tap the button below'] },
  brave: { name: 'Brave', steps: ['Click the lion icon in the address bar', 'Switch Shields off for this site', 'Tap the button below'] },
  safari: { name: 'Safari', steps: ['Tap “aA” (or the puzzle icon) in the address bar', 'Turn off content blockers for this website', 'Tap the button below'] },
  phone: { name: 'your phone', steps: ['Open your browser’s menu or your ad-block app', 'Allow ads on this site (or pause blocking)', 'Tap the button below'] },
};

/** Friendly full-screen ask: ads keep the game free, so turn the blocker off (or go Premium). */
export function AdBlockGate({ onPremium }: { onPremium: () => void }) {
  const still = useReducedMotion();
  const kind = browserKind();
  const info = STEPS[kind];
  const [state, setState] = useState<'idle' | 'checking' | 'still'>('idle');

  const recheck = async () => {
    setState('checking');
    // most blockers only stop once the page reloads
    if (!(await detectAdBlock())) return location.reload();
    setState('still');
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate/45 p-3 backdrop-blur-md sm:items-center" role="dialog" aria-modal="true" aria-labelledby="ab-title">
      <motion.div
        initial={{ y: 40, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 240, damping: 24 }}
        className="relative w-full max-w-sm overflow-hidden rounded-[2rem] bg-surface p-6 shadow-2xl"
      >
        <span aria-hidden className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-red/15 blur-2xl" />
        <motion.div
          className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-red text-white shadow-[0_12px_26px_-12px_#ff6973]"
          animate={still ? undefined : { rotate: [0, -6, 6, -3, 0] }}
          transition={{ duration: 1.4, delay: 0.5, repeat: Infinity, repeatDelay: 3 }}
        >
          <Heart size={26} fill="currentColor" />
        </motion.div>

        <h2 id="ab-title" className="relative mt-4 font-display text-2xl font-bold leading-tight">Hey, mind switching off your ad blocker?</h2>
        <p className="relative mt-2 text-sm leading-relaxed text-muted">
          1v1game is free thanks to a couple of small banners. No pop-ups, no videos, and never during a duel. Promise.
        </p>

        <div className="relative mt-5 rounded-3xl bg-sunken/60 p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
            <ShieldOff size={14} /> How to, in {info.name}
          </div>
          <ol className="space-y-2">
            {info.steps.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate text-[11px] font-bold text-cream">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </div>

        {state === 'still' && (
          <p className="relative mt-3 rounded-2xl bg-orange-soft px-3 py-2 text-xs font-semibold text-orange-strong">
            Still seeing a blocker. Make sure it’s off for this site, then try again.
          </p>
        )}

        <button
          onClick={recheck}
          disabled={state === 'checking'}
          className="relative mt-5 flex w-full items-center justify-center gap-2 rounded-3xl bg-red px-5 py-4 font-display text-lg font-bold text-white shadow-[0_14px_30px_-14px_#ff6973] disabled:opacity-70"
        >
          <motion.span animate={state === 'checking' ? { rotate: 360 } : { rotate: 0 }} transition={state === 'checking' ? { duration: 0.8, repeat: Infinity, ease: 'linear' } : { duration: 0 }} className="inline-flex">
            <RotateCw size={19} />
          </motion.span>
          {state === 'checking' ? 'Checking…' : 'I turned it off, let’s play'}
        </button>
        <button onClick={onPremium} className="relative mt-2.5 flex w-full items-center justify-center gap-2 rounded-3xl px-5 py-3 text-sm font-semibold text-muted hover:text-text">
          <Crown size={16} /> Or go Premium: no ads at all
        </button>
      </motion.div>
    </div>
  );
}
