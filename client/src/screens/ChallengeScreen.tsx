import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Home, Play, Swords } from 'lucide-react';
import { api, type ChallengeInfo, type ChallengeStatus } from '../lib/api';
import { DOMAINS, type DomainId } from '../lib/domains';
import { TopicIcon } from '../components/ui';
import { FloatingShapes } from '../components/Fun';
import { track } from '../lib/analytics';

const WHY: Record<Exclude<ChallengeStatus, 'ok'>, { title: string; text: string }> = {
  not_found: { title: 'This duel link doesn’t exist', text: 'Check the link, or play a normal duel instead.' },
  expired: { title: 'This challenge has expired', text: 'Duel links last 30 days. Ask your friend for a new one, or play a normal duel.' },
  own: { title: 'This is your own duel', text: 'Send the link to a friend: they play the same games and questions and try to beat your score.' },
  played: { title: 'You already played this duel', text: 'Each challenge is one try. Send your own duel back to take revenge.' },
  seen: { title: 'You already know these questions', text: 'You played a duel with exactly these questions, so it wouldn’t be fair. Play a normal duel instead.' },
};

/** Landing for a friend's "beat my exact duel" link (/vs/<code>). */
export function ChallengeScreen({ code, socketError, connected, onPlay, onHome }: {
  code: string;
  /** set when the server refused the start (e.g. played in another tab meanwhile) */
  socketError: Exclude<ChallengeStatus, 'ok'> | null;
  connected: boolean;
  onPlay: () => void;
  onHome: () => void;
}) {
  const [info, setInfo] = useState<ChallengeInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    api.challenge(code).then(setInfo).catch(() => setFailed(true));
  }, [code]);
  useEffect(() => {
    if (socketError) setStarting(false);
  }, [socketError]);

  if (failed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="text-lg font-semibold">Couldn’t load this duel</div>
        <button className="btn btn-secondary px-6 py-2.5" onClick={onHome}>Go to the game</button>
      </div>
    );
  }
  if (!info) return <div className="flex h-full items-center justify-center text-muted">Loading the duel…</div>;

  const status: ChallengeStatus = socketError ?? info.status;
  const c = info.challenge;
  const domains = (c?.domains ?? []) as DomainId[];

  return (
    <div className="relative min-h-full w-full">
      <FloatingShapes />
      <div className="relative mx-auto flex min-h-full w-full max-w-xl flex-col justify-center gap-5 px-4 py-8 safe-bottom sm:px-6">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="text-center">
          <span className="font-display text-xl font-bold tracking-tight"><span data-no-translate>1v1<span className="text-red">game</span></span></span>
        </motion.div>

        {status === 'ok' && c ? (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 }}
            className="rounded-3xl bg-slate p-6 text-cream shadow-[0_14px_30px_-14px_rgb(70_66_94/0.8)]"
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] opacity-70">
              <Swords size={14} /> Challenge
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight">
              <span className="text-red">{c.by}</span> challenges you to beat their duel
            </h1>
            <div className={`mt-5 grid gap-2 ${domains.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {domains.map((d, i) => (
                <motion.div
                  key={`${d}-${i}`}
                  initial={{ opacity: 0, y: 10, rotate: i % 2 ? 4 : -4 }}
                  animate={{ opacity: 1, y: 0, rotate: 0 }}
                  transition={{ delay: 0.2 + i * 0.08, type: 'spring', stiffness: 260, damping: 18 }}
                  className="flex flex-col items-center gap-1.5 rounded-2xl bg-cream/10 p-3 text-center"
                >
                  <TopicIcon domain={d} size={34} solid />
                  <span className="text-xs font-semibold leading-tight">{DOMAINS[d]?.name ?? d}</span>
                </motion.div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-cream/10 px-4 py-3">
              <span className="text-sm opacity-80">Score to beat</span>
              <span className="font-display text-3xl font-bold tabular-nums">{c.total.toLocaleString('en-US')}</span>
            </div>
            <ul className="mt-4 grid gap-1 text-xs opacity-80">
              <li>Same games, same questions, in the same order.</li>
              <li>You see their score live, as they played it.</li>
              <li>One try. No rating at stake, doesn’t count toward your daily duels.</li>
            </ul>
            <motion.button
              onClick={() => {
                track('challenge_play_click', { code });
                setStarting(true);
                onPlay();
              }}
              disabled={!connected || starting}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-red py-4 font-display text-xl font-bold text-white shadow-[0_12px_26px_-12px_#ff6973] disabled:opacity-60"
            >
              <Play size={20} fill="currentColor" /> {!connected ? 'Connecting…' : starting ? 'Starting…' : 'Accept the challenge'}
            </motion.button>
          </motion.section>
        ) : (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl bg-surface/90 p-6 text-center shadow-[0_14px_30px_-18px_rgb(70_66_94/0.5)]"
          >
            <div className="font-display text-2xl font-bold">{WHY[status as Exclude<ChallengeStatus, 'ok'>].title}</div>
            <p className="mt-2 text-sm text-muted">{WHY[status as Exclude<ChallengeStatus, 'ok'>].text}</p>
          </motion.section>
        )}

        <button onClick={onHome} className="btn btn-ghost mx-auto h-10 px-4 text-sm">
          <Home size={15} /> {status === 'ok' ? 'Not now, take me to the game' : 'Go to the game'}
        </button>
      </div>
    </div>
  );
}
