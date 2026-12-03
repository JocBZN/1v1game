import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Clock, Crown, Target, Tv, Users, X } from 'lucide-react';
import { api } from '../lib/api';
import { rewarded } from '../lib/h5ads';
import { track } from '../lib/analytics';
import type { DailyLimit } from '../state/duel';
import { untilText, useConfig } from '../lib/config';

/** Shown when a free account has used today's ranked duels. */
export function LimitSheet({ limit, onClose, onPremium, onFriend, onPractice, onExtraDuel }: {
  limit: DailyLimit;
  onClose: () => void;
  onPremium: () => void;
  onFriend: () => void;
  onPractice: () => void;
  /** A rewarded ad was watched and the server gave back one duel. */
  onExtraDuel: () => void;
}) {
  const cfg = useConfig();
  const price = cfg?.premium.price ?? '$6.99';
  // Rewarded ad: only offered if Google has one ready; watching it to the end gives one more duel today.
  const [show, setShow] = useState<(() => void) | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    void rewarded('extra_duel', (fn) => live && setShow(() => fn)).then(async (watched) => {
      if (!live) return;
      setShow(null);
      if (!watched) return;
      try {
        await api.rewardDuel();
        track('rewarded_ad_duel');
        onExtraDuel();
      } catch {
        setMsg('That’s all the extra duels for today.');
      }
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate/40 p-3 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="relative w-full max-w-sm rounded-[2rem] bg-surface p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="limit-title"
      >
        <button onClick={onClose} className="absolute right-4 top-4 text-muted hover:text-text" aria-label="Close"><X size={20} /></button>
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-soft text-orange-strong"><Clock size={22} /></div>
        <h2 id="limit-title" className="mt-3 font-display text-2xl font-bold">That’s your {limit.limit} free duels for today</h2>
        <p className="mt-1 text-sm text-muted">New free duels in {untilText(limit.resetsAt)}.</p>

        <button onClick={onPremium} className="mt-5 flex w-full items-center justify-between rounded-3xl bg-red px-5 py-4 text-left text-white shadow-[0_14px_30px_-14px_#ff6973]">
          <span>
            <span className="block font-display text-lg font-bold">Play unlimited</span>
            <span className="block text-xs opacity-85">Premium · {price} once, forever</span>
          </span>
          <Crown size={22} />
        </button>

        {show && (
          <button onClick={() => { track('rewarded_ad_start'); show(); }} className="mt-2.5 flex w-full items-center justify-between rounded-3xl bg-teal px-5 py-3.5 text-left text-cream">
            <span>
              <span className="block font-display text-base font-bold">Watch a short ad</span>
              <span className="block text-xs opacity-85">and play one more duel now</span>
            </span>
            <Tv size={20} />
          </button>
        )}
        {msg && <p className="mt-2 text-center text-xs text-muted">{msg}</p>}

        <div className="mt-3 grid grid-cols-2 gap-2.5 text-sm">
          <button onClick={onFriend} className="flex flex-col items-center gap-1 rounded-2xl bg-sunken/60 px-3 py-3 font-semibold">
            <Users size={18} /> Play a friend
            <span className="text-[11px] font-medium text-muted">always free</span>
          </button>
          <button onClick={onPractice} className="flex flex-col items-center gap-1 rounded-2xl bg-sunken/60 px-3 py-3 font-semibold">
            <Target size={18} /> Practice a game
            <span className="text-[11px] font-medium text-muted">always free</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
