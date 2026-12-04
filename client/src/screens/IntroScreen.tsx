import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Timer } from 'lucide-react';
import { DOMAINS, DOMAIN_LIST, type DomainId } from '../lib/domains';
import type { Found } from '../state/duel';
import { AsyncTag, Avatar, LeagueBadge, Screen, TopicIcon } from '../components/ui';
import { FloatingShapes, VsBubble } from '../components/Fun';
import { PlayerName } from '../components/Frame';
import { play } from '../lib/sound';

const CELL = 104;
const SPINS = 5;
const SPIN_MS = 2300;

/** CSS cubic-bezier(x1, y1, x2, y2): when (in 0..1 of the duration) the reel passes each game. */
function tickTimes(cells: number, x1: number, y1: number, x2: number, y2: number): number[] {
  const bez = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  const out: number[] = [];
  let passed = 0;
  for (let i = 1; i <= 2000; i++) {
    const s = i / 2000;
    const at = bez(x1, x2, s);
    while (passed < cells && bez(y1, y2, s) * cells >= passed + 0.5) {
      passed++;
      // at full speed the games fly past: keep the ticks at least 55 ms apart, a soft purr, not a buzz
      if (!out.length || (at - out[out.length - 1]) * SPIN_MS >= 55) out.push(at);
    }
  }
  return out;
}

function Reel({ domain }: { domain: DomainId }) {
  const strip = Array.from({ length: SPINS + 1 }, () => DOMAIN_LIST).flat();
  const target = SPINS * DOMAIN_LIST.length + DOMAIN_LIST.findIndex((d) => d.id === domain);
  const [offset, setOffset] = useState(0);
  const [landed, setLanded] = useState(false);

  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setOffset(target * CELL)));
    const t = setTimeout(() => {
      setLanded(true);
      play('reelLand');
    }, SPIN_MS + 50);
    // a very soft tick each time a game passes the window, in step with the reel slowing down
    const ticks = tickTimes(target, 0.12, 0.7, 0.18, 1.02).map((at) => setTimeout(() => play('reelTick'), at * SPIN_MS + 32));
    return () => {
      cancelAnimationFrame(r);
      clearTimeout(t);
      ticks.forEach(clearTimeout);
    };
  }, [target]);

  const m = DOMAINS[domain];
  return (
    <motion.div
      animate={landed ? { scale: [1, 1.04, 1] } : {}}
      transition={{ duration: 0.35 }}
      className="relative w-full overflow-hidden rounded-3xl bg-surface/90 shadow-[0_14px_34px_-18px_rgb(70_66_94/0.55)] transition-[background-color,box-shadow] duration-300"
      style={{
        height: CELL,
        background: landed ? m.soft : undefined,
        boxShadow: landed ? `0 0 0 4px ${m.base}55, 0 18px 40px -18px ${m.base}` : undefined,
      }}
    >
      <div
        style={{
          transform: `translateY(${-offset}px)`,
          transition: offset ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.7, 0.18, 1.02)` : 'none',
        }}
      >
        {strip.map((d, i) => (
          <div key={i} className="flex items-center justify-center gap-4 px-6" style={{ height: CELL }}>
            <TopicIcon domain={d.id} size={58} solid />
            <div className="font-display text-2xl font-bold tracking-tight">{d.name}</div>
          </div>
        ))}
      </div>

    </motion.div>
  );
}

function Fighter({ name, avatar, frame, premium, colors, league, side }: { name: string; avatar?: string | null; frame?: string | null; premium?: boolean; colors?: string[] | null; league: Found['you']['league']; side: 'me' | 'foe' }) {
  return (
    <motion.div
      initial={{ x: side === 'me' ? -60 : 60, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 220, damping: 20 }}
      className={`flex min-w-0 flex-1 flex-col items-center gap-2 rounded-3xl px-3 py-4 ${side === 'me' ? 'bg-surface/85 shadow-[0_10px_30px_-18px_rgb(70_66_94/0.5)]' : 'bg-slate text-cream'}`}
    >
      <Avatar name={name} icon={avatar} frame={frame} size={60} ring={side === 'me' ? 'var(--color-teal)' : 'var(--color-red)'} />
      <PlayerName name={name} premium={premium} colors={colors} onDark={side === 'foe'} className="max-w-full truncate font-display text-lg font-bold" />
      <span className={side === 'foe' ? 'rounded-full bg-cream/90' : ''}><LeagueBadge league={league} small /></span>
    </motion.div>
  );
}

export function VsHeader({ found, roundWins }: { found: Found; roundWins: [number, number] }) {
  if (found.opponent.solo) {
    // daily challenge: just you, against the clock
    return (
      <div className="mx-auto flex w-full max-w-xs flex-col items-center gap-3">
        <Fighter name={found.you.name} avatar={found.you.avatar} frame={found.you.frame} premium={found.you.premium} colors={found.you.colors} league={found.you.league} side="me" />
        <span className="flex items-center gap-1.5 rounded-full bg-slate px-3 py-1 text-xs font-bold text-cream"><Timer size={13} /> Solo · against the clock</span>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 sm:gap-3">
      <Fighter name={found.you.name} avatar={found.you.avatar} frame={found.you.frame} premium={found.you.premium} colors={found.you.colors} league={found.you.league} side="me" />
      <motion.div
        initial={{ scale: 2.2, opacity: 0, rotate: -12 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 14, delay: 0.15 }}
        className="relative z-10 flex shrink-0 flex-col items-center"
      >
        <VsBubble size={64} gold={!!found.you.premium}>
          <span className="mt-1 text-[13px] tabular-nums opacity-90">{roundWins[0]}:{roundWins[1]}</span>
        </VsBubble>
      </motion.div>
      <Fighter name={found.opponent.name} avatar={found.opponent.avatar} frame={found.opponent.frame} premium={found.opponent.premium} colors={found.opponent.colors} league={found.opponent.league} side="foe" />
    </div>
  );
}

export function FoundScreen({ found }: { found: Found }) {
  return (
    <Screen className="relative justify-center lg:max-w-2xl">
      <FloatingShapes />
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 16 }}
        className="relative text-center font-display text-3xl font-bold tracking-tight text-teal lg:text-4xl"
      >
        {found.opponent.solo ? 'Daily challenge' : 'Opponent found'}
      </motion.div>
      <div className="relative mt-7">
        <VsHeader found={found} roundWins={[0, 0]} />
      </div>
      {found.opponent.async && (
        <div className="mt-3 flex justify-end pr-6">
          <AsyncTag />
        </div>
      )}
    </Screen>
  );
}

export function IntroScreen({ found, index, domain, roundWins }: { found: Found; index: number; domain: DomainId; roundWins: [number, number] }) {
  const meta = DOMAINS[domain];
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReveal(true), SPIN_MS + 100);
    return () => clearTimeout(t);
  }, [index]);

  return (
    <Screen className="relative justify-center lg:max-w-2xl">
      <FloatingShapes />
      <div className="relative"><VsHeader found={found} roundWins={roundWins} /></div>
      <div className="relative mt-10 text-center font-display text-lg font-bold text-muted">Round {index + 1} of {found.rounds || 3}</div>
      <div className="relative mt-3">
        <Reel key={index} domain={domain} />
      </div>
      <div className="relative mt-5 h-14 text-center">
        {reveal && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="font-display text-xl font-bold" style={{ color: meta.color }}>
              {meta.name}
            </div>
          </motion.div>
        )}
      </div>
    </Screen>
  );
}
