import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Crown, Flame, Gift, Play, Share2, Trophy } from 'lucide-react';
import { dailyShareText, prepareCard, shareWithCard, type ShareCard } from '../lib/share';
import { track } from '../lib/analytics';
import { currentLang } from '../lib/i18n';
import type { Me } from '../lib/api';
import { DOMAINS } from '../lib/domains';
import { untilReset, type DailyState } from '../lib/daily';
import { Avatar, PageHeader, TopicIcon, useNow } from '../components/ui';
import { FloatingShapes } from '../components/Fun';
import { StreakFlame } from '../components/Daily';
import { PlayerName } from '../components/Frame';

/** The last 7 days as dots: lit when the streak covers them. */
function Week({ streak, playedToday }: { streak: number; playedToday: boolean }) {
  // the run ends today when played, otherwise yesterday
  const endOffset = playedToday ? 0 : 1;
  return (
    <div className="flex justify-between gap-1.5">
      {Array.from({ length: 7 }, (_, i) => {
        const daysAgo = 6 - i;
        const lit = daysAgo >= endOffset && daysAgo < endOffset + streak;
        const isToday = daysAgo === 0;
        const d = new Date(Date.now() - daysAgo * 86_400_000);
        return (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.15 + i * 0.06, type: 'spring', stiffness: 300, damping: 18 }}
              className={`flex h-9 w-9 items-center justify-center rounded-full ${lit ? 'bg-red text-white' : isToday ? 'border-2 border-dashed border-red/60 text-red' : 'bg-sunken text-muted'}`}
            >
              <Flame size={16} fill={lit ? '#ffb0a3' : 'none'} />
            </motion.div>
            <span className={`text-[10px] font-semibold ${isToday ? 'text-text' : 'text-muted'}`}>
              {isToday ? 'today' : d.toLocaleDateString(currentLang(), { weekday: 'short' })}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function DailyScreen({ me, daily, connected, onPlay, onBack }: {
  me: Me;
  daily: DailyState | null;
  connected: boolean;
  onPlay: () => void;
  onBack: () => void;
}) {
  useNow(30_000);
  const [shared, setShared] = useState('');
  const finished = !!daily?.played?.finished;
  const card: ShareCard | null = finished && daily ? { src: `/api/daily/card.png?d=${daily.day}`, auth: true, name: `1v1game-daily-${daily.day}.png` } : null;
  useEffect(() => {
    void prepareCard(card);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.src]);
  if (!daily) return <div className="flex h-full items-center justify-center text-muted">Loading…</div>;
  const shareResult = async () => {
    const p = daily.played!;
    track('daily_share', { where: 'daily_screen' });
    const text = dailyShareText({ day: daily.day, score: p.score, rank: p.rank, players: daily.players, streak: daily.streak.current, grid: p.grid });
    const r = await shareWithCard(text, `${location.origin}/?ref=daily`, card);
    if (r === 'copied') setShared('Copied. Paste it in a chat.');
  };
  const done = !!daily.played;
  const s = daily.streak;
  return (
    <div className="relative min-h-full w-full">
      <FloatingShapes />
      <div className="relative mx-auto flex w-full max-w-xl flex-col gap-5 px-4 pb-10 pt-4 safe-bottom sm:px-6">
        <PageHeader title="Daily challenge" onBack={onBack} />

        {/* streak */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl bg-surface/90 p-5 shadow-[0_14px_30px_-18px_rgb(70_66_94/0.5)]"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">Your streak</div>
              <div className="mt-1 flex items-baseline gap-2">
                <StreakFlame n={s.current} size={34} alive={s.current > 0} />
                <span className="text-sm text-muted">{s.current === 1 ? 'day' : 'days'}</span>
              </div>
            </div>
            <div className="text-right text-xs text-muted">
              best<div className="font-display text-xl font-bold text-text">{s.best}</div>
            </div>
          </div>
          <div className="mt-4"><Week streak={s.current} playedToday={s.playedToday} /></div>
          <p className="mt-3 text-xs text-muted">
            {s.playedToday
              ? `Done for today. Come back tomorrow to make it ${s.current + 1}.`
              : s.current > 0
                ? `Play any game today or your ${s.current}-day streak resets at midnight.`
                : 'Play any game every day to build a streak.'}
          </p>
          {s.toReward !== undefined && (
            <p className="mt-2 flex items-center gap-1.5 rounded-2xl bg-orange-soft px-3 py-2 text-xs font-semibold text-orange-strong">
              <Gift size={14} strokeWidth={2.4} className="shrink-0" />
              {s.toReward === 1 ? 'One more day for 100 coins' : `${s.toReward} more days for 100 coins`}
            </p>
          )}
        </motion.section>

        {/* today's games + play */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="rounded-3xl bg-slate p-5 text-cream shadow-[0_14px_30px_-14px_rgb(70_66_94/0.8)]"
        >
          <div className="flex items-baseline justify-between">
            <span className="font-display text-xl font-bold">Today’s games</span>
            <span className="text-xs opacity-70">new in {untilReset(daily.resetsAt)}</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {daily.domains.map((d, i) => (
              <motion.div
                key={d}
                initial={{ opacity: 0, y: 10, rotate: i % 2 ? 4 : -4 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ delay: 0.2 + i * 0.08, type: 'spring', stiffness: 260, damping: 18 }}
                className="flex flex-col items-center gap-1.5 rounded-2xl bg-cream/10 p-3 text-center"
              >
                <TopicIcon domain={d} size={34} solid />
                <span className="text-xs font-semibold leading-tight">{DOMAINS[d].name}</span>
              </motion.div>
            ))}
          </div>
          <p className="mt-3 text-xs opacity-75">No opponent: just you, the same 3 games and questions as everyone, against the clock. One try a day, no rating at stake: your score against the world.</p>
          {done ? (
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-cream/10 px-4 py-3">
              <span className="text-sm">Your score</span>
              <span className="font-display text-2xl font-bold tabular-nums">{daily.played!.score}</span>
              <span className="text-sm">#{daily.played!.rank ?? '–'} <span className="opacity-60">of {daily.players}</span></span>
            </div>
          ) : (
            <motion.button
              onClick={onPlay}
              disabled={!connected}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-red py-4 font-display text-xl font-bold text-white shadow-[0_12px_26px_-12px_#ff6973] disabled:opacity-60"
            >
              <Play size={20} fill="currentColor" /> {connected ? 'Play today’s challenge' : 'Connecting…'}
            </motion.button>
          )}
          {done && finished && (
            <button
              type="button"
              onClick={() => void shareResult()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-red py-3 text-sm font-bold text-white"
            >
              <Share2 size={16} /> {shared || 'Share your result'}
            </button>
          )}
        </motion.section>

        {/* leaderboard */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16 }}
          className="rounded-3xl bg-surface/90 p-4 shadow-[0_14px_30px_-18px_rgb(70_66_94/0.5)]"
        >
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="flex items-center gap-2 font-display text-lg font-bold"><Trophy size={18} /> Today’s leaderboard</span>
            <span className="text-xs text-muted">{daily.players} played</span>
          </div>
          {daily.leaderboard.length === 0 ? (
            <p className="px-1 py-6 text-center text-sm text-muted">Nobody has finished today’s challenge yet. Be first.</p>
          ) : (
            <ol className="flex flex-col">
              {daily.leaderboard.map((r, i) => (
                <motion.li
                  key={r.rank}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.25 + i * 0.03 }}
                  className={`flex items-center gap-3 rounded-2xl px-2 py-2 ${r.you ? 'bg-cyan-soft' : ''}`}
                >
                  <span className={`w-7 text-center font-display font-bold ${r.rank <= 3 ? 'text-red' : 'text-muted'}`}>
                    {r.rank === 1 ? <Crown size={16} className="mx-auto" /> : r.rank}
                  </span>
                  <Avatar name={r.name} icon={r.avatar} frame={r.frame} size={30} />
                  <PlayerName name={r.name} premium={r.premium} colors={r.colors} className="min-w-0 flex-1 truncate text-sm font-semibold" />
                  <span className="font-display font-bold tabular-nums">{r.score}</span>
                </motion.li>
              ))}
            </ol>
          )}
          {daily.you && !daily.leaderboard.some((r) => r.you) && (
            <div className="mt-1 flex items-center gap-3 rounded-2xl bg-cyan-soft px-2 py-2">
              <span className="w-7 text-center font-display font-bold text-muted">{daily.you.rank}</span>
              <Avatar name={me.user.nickname} icon={me.user.avatar} frame={me.user.frame} size={30} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{me.user.nickname}</span>
              <span className="font-display font-bold tabular-nums">{daily.you.score}</span>
            </div>
          )}
        </motion.section>
      </div>
    </div>
  );
}
