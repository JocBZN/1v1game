import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, Flame } from 'lucide-react';
import type { DailyState } from '../lib/daily';
import { untilReset } from '../lib/daily';
import { useNow } from './ui';

/** The streak flame with its number; flickers while the streak is alive. */
export function StreakFlame({ n, size = 22, alive = true }: { n: number; size?: number; alive?: boolean }) {
  const still = useReducedMotion();
  const on = n > 0 && alive;
  return (
    <span className="inline-flex items-center gap-1 font-display font-bold tabular-nums" style={{ fontSize: size * 0.9 }}>
      <motion.span
        className="inline-flex"
        animate={on && !still ? { scale: [1, 1.12, 0.96, 1.08, 1], rotate: [0, -4, 3, -2, 0] } : undefined}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        style={{ color: on ? '#ff6973' : '#b9b4c6' }}
      >
        <Flame size={size} fill={on ? '#ffb0a3' : 'none'} strokeWidth={2.4} />
      </motion.span>
      <span style={{ color: on ? '#ff6973' : '#7b7790' }}>{n}</span>
    </span>
  );
}

/** Home card: today's challenge, the streak and a way in. */
export function DailyCard({ daily, onOpen }: { daily: DailyState | null; onOpen: () => void; big?: boolean }) {
  useNow(30_000);
  const still = useReducedMotion();
  if (!daily) return <div className="h-[64px] animate-pulse rounded-2xl bg-surface/70" />;
  const done = !!daily.played;
  const s = daily.streak;
  const atRisk = !s.playedToday && s.current > 0;
  return (
    <motion.button
      onClick={onOpen}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.97 }}
      className={`relative flex h-16 w-full items-center gap-3 overflow-hidden rounded-2xl px-3 text-left shadow-[0_12px_28px_-18px_rgb(70_66_94/0.6)] ${done ? 'bg-surface/90' : 'bg-slate text-cream'}`}
    >
      {!done && !still && (
        <motion.span
          aria-hidden
          className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-red/25 blur-2xl"
          animate={{ scale: [1, 1.25, 1], opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 3, repeat: Infinity }}
        />
      )}
      <span className={`relative flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl px-1.5 ${done ? 'bg-cyan-soft' : 'bg-cream/10'}`}>
        <StreakFlame n={s.current} size={18} alive={s.current > 0} />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-bold">
          Daily challenge
          {done && <Check size={14} strokeWidth={3} className="text-teal" />}
        </span>
        <span className={`block truncate text-xs ${done ? 'text-muted' : 'opacity-75'}`}>
          {done
            ? `#${daily.played!.rank ?? '–'} of ${daily.players} today · next in ${untilReset(daily.resetsAt)}`
            : atRisk
              ? `Play today to keep your ${s.current}-day streak`
              : 'Same 3 games for everyone today'}
        </span>
      </span>
      <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${done ? 'bg-sunken text-slate' : 'bg-red text-white'}`}>
        <ArrowRight size={17} strokeWidth={2.5} />
      </span>
    </motion.button>
  );
}
