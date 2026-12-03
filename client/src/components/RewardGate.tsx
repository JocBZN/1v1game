import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Tv, Users } from 'lucide-react';
import { rewarded } from '../lib/h5ads';
import { track } from '../lib/analytics';

/** Friend games played today on this device; every 3rd one comes after a short rewarded ad. */
const KEY = 'duel.friendGames';
export function nextFriendGameNeedsAd(): boolean {
  const day = new Date().toISOString().slice(0, 10);
  let n = 0;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { day: string; n: number } | null;
    if (v?.day === day) n = v.n;
    localStorage.setItem(KEY, JSON.stringify({ day, n: n + 1 }));
  } catch {
    /* storage off: no ad */
  }
  return (n + 1) % 3 === 0;
}

/**
 * Asks for a rewarded ad before the next friend game. If Google has no ad ready within a few
 * seconds (no fill, ad blocker, not approved yet), the game simply goes on: nobody is ever stuck.
 */
export function RewardGate({ onDone }: { onDone: () => void }) {
  const [show, setShow] = useState<(() => void) | null>(null);
  useEffect(() => {
    let live = true;
    let finished = false;
    const finish = () => { if (live && !finished) { finished = true; onDone(); } };
    const t = setTimeout(() => { if (!show) finish(); }, 4000);
    void rewarded('friend_game', (fn) => { clearTimeout(t); if (live) setShow(() => fn); }).then((watched) => {
      if (watched) track('rewarded_ad_friend');
      finish();
    });
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate/40 p-3 backdrop-blur-sm sm:items-center">
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="w-full max-w-sm rounded-[2rem] bg-surface p-6 text-center shadow-2xl"
        role="dialog"
        aria-modal="true"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal/15 text-teal"><Users size={22} /></div>
        <h2 className="mt-3 font-display text-2xl font-bold">Keep playing with your friend</h2>
        <p className="mt-1 text-sm text-muted">{show ? 'Watch a short ad and the next game starts right after. Friend games stay free.' : 'Getting the next game ready…'}</p>
        {show && (
          <button onClick={() => { track('rewarded_ad_start', { where: 'friend' }); show(); }} className="mt-5 flex w-full items-center justify-center gap-2 rounded-3xl bg-teal px-5 py-3.5 font-display text-lg font-bold text-cream">
            <Tv size={20} /> Watch and play
          </button>
        )}
      </motion.div>
    </div>
  );
}
