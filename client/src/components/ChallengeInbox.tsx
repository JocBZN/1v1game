import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Swords, X } from 'lucide-react';
import { api, type ChallengeInboxItem } from '../lib/api';
import { useDuel } from '../state/duel';
import { track } from '../lib/analytics';

/** Home card: friends who played your duel links since you last looked, with a rematch. */
export function ChallengeInbox({ connected }: { connected: boolean }) {
  const duel = useDuel();
  const [items, setItems] = useState<ChallengeInboxItem[]>([]);

  useEffect(() => {
    api.challengeInbox().then((r) => setItems(r.items)).catch(() => {});
  }, []);

  const top = items[0];
  const dismiss = () => {
    setItems([]);
    void api.challengeSeen().catch(() => {});
  };

  return (
    <AnimatePresence>
      {top && (
        <motion.div
          key="inbox"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, height: 0 }}
          className="relative rounded-3xl bg-slate p-4 text-cream shadow-[0_14px_30px_-14px_rgb(70_66_94/0.8)]"
        >
          <button onClick={() => { track('challenge_inbox_close'); dismiss(); }} aria-label="Close" className="absolute right-3 top-3 rounded-full p-1 opacity-60 hover:opacity-100">
            <X size={16} />
          </button>
          <div className="flex items-center gap-2 pr-6 text-xs font-bold uppercase tracking-[0.14em] opacity-70">
            <Swords size={14} /> Your duel was played
          </div>
          <div className="mt-1.5 font-display text-xl font-bold leading-tight">
            {top.result === 'loss'
              ? <><span className="text-red">{top.player}</span> beat you {top.themRounds}–{top.youRounds}</>
              : top.result === 'win'
                ? <>You beat <span className="text-teal">{top.player}</span> {top.youRounds}–{top.themRounds}</>
                : <><span className="text-teal">{top.player}</span> drew with you</>}
          </div>
          <div className="mt-0.5 text-xs opacity-75">
            {top.them.toLocaleString('en-US')} vs your {top.you.toLocaleString('en-US')} points
            {items.length > 1 && ` · ${items.length - 1} more played your duels`}
          </div>
          <motion.button
            whileTap={{ scale: 0.97 }}
            disabled={!connected}
            onClick={() => {
              track('challenge_rematch', { result: top.result });
              dismiss();
              duel.newChallenge();
            }}
            className="mt-3 w-full rounded-2xl bg-red py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            {top.result === 'loss' ? 'Rematch: send a new duel' : 'Send another duel'}
          </motion.button>
          <p className="mt-1.5 text-center text-[11px] opacity-60">3 new games, no rating, then you get a link for {top.player}</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
