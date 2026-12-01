import { lazy, Suspense, useEffect, useState } from 'react';
import { SoundToggle } from '../components/SoundToggle';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Crown, Download, LogIn, Trophy, UserPlus, Users } from 'lucide-react';
import type { Route } from '../App';
import type { Me } from '../lib/api';
import { MATCH_DOMAINS } from '../lib/domains';
import type { DomainId } from '../lib/domains';
import { LEAGUE_META, leagueProgress } from '../lib/leagues';
import { useInstallPrompt } from '../lib/pwa';
import { Avatar, LeagueIcon, TopicIcon, useAnimatedNumber } from '../components/ui';
import { FloatingShapes, MysteryAvatar, VsBubble } from '../components/Fun';

const StoryScene = lazy(() => import('../components/StoryScene'));
import { track } from '../lib/analytics';
import { AdSlot } from '../components/AdSlot';
import { PlayerName } from '../components/Frame';
import { DailyCard } from '../components/Daily';
import type { DailyState } from '../lib/daily';

/** "Beat one person at ___" with the game name rolling. */
function RollingTitle({ big }: { big?: boolean }) {
  const [i, setI] = useState(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (still) return;
    const t = setInterval(() => setI((n) => (n + 1) % MATCH_DOMAINS.length), 1800);
    return () => clearInterval(t);
  }, [still]);
  const d = MATCH_DOMAINS[i];
  return (
    <h1 className={`font-display font-bold leading-[1.05] tracking-tight ${big ? 'text-[2.4rem]' : 'text-[2.15rem]'}`}>
      Beat one person at
      <span className="relative block h-[1.15em] overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={d.id}
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '-100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
            className="absolute left-0 whitespace-nowrap"
            style={{ color: d.color }}
          >
            {d.name.toLowerCase()}.
          </motion.span>
        </AnimatePresence>
      </span>
    </h1>
  );
}

/** You vs the unknown opponent. Tap your side to open your profile. */
function FaceOff({ me, onProfile }: { me: Me; onProfile: () => void }) {
  const g = me.ratings.general;
  const league = LEAGUE_META[me.league.id];
  const prog = leagueProgress(g.rating);
  const rating = useAnimatedNumber(g.rating, 900);
  const still = useReducedMotion();
  return (
    <div className="relative flex items-center gap-3">
      <motion.button
        onClick={onProfile}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.97 }}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-3xl bg-surface/80 p-3 text-left shadow-[0_10px_30px_-18px_rgb(70_66_94/0.5)] backdrop-blur"
        aria-label="Open your profile"
      >
        <Avatar name={me.user.nickname} icon={me.user.avatar} frame={me.user.frame} size={40} ring={league.color} />
        <div className="min-w-0 flex-1">
          <PlayerName name={me.user.nickname} premium={me.user.premium} badge={false} className="truncate text-xs font-semibold text-muted" />
          <div className="font-display text-2xl font-bold tabular-nums leading-none">{rating}</div>
          <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold" style={{ color: league.color }}>
            <LeagueIcon league={me.league.id} size={12} /> {league.name}
            {!prog.next && <Crown size={11} />}
          </div>
          {prog.next && (
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-sunken" title={`${prog.toGo} points to ${LEAGUE_META[prog.next].name}`}>
              <motion.div className="h-full rounded-full" style={{ background: league.color }} initial={{ width: 0 }} animate={{ width: `${prog.pct * 100}%` }} transition={{ duration: 1, delay: 0.3 }} />
            </div>
          )}
        </div>
      </motion.button>

      <div className="relative z-10 shrink-0"><VsBubble /></div>

      <div className="flex flex-1 items-center justify-end gap-3 rounded-3xl bg-slate p-3 text-cream">
        <div className="min-w-0 text-right">
          <div className="text-sm font-bold">Opponent</div>
          <div className="text-[11px] opacity-70">press Play</div>
        </div>
        <MysteryAvatar size={40} />
      </div>
    </div>
  );
}

function PlayButton({ onPlay, connected, big }: { onPlay: () => void; connected: boolean; big?: boolean }) {
  const still = useReducedMotion();
  return (
    <motion.button
      onClick={onPlay}
      disabled={!connected}
      whileHover={connected ? { scale: 1.02 } : undefined}
      whileTap={connected ? { scale: 0.97 } : undefined}
      className={`group relative w-full overflow-hidden rounded-3xl bg-teal text-left text-cream shadow-[0_14px_30px_-14px_#15788c] disabled:opacity-60 ${big ? 'px-7 py-6' : 'px-6 py-5'}`}
    >
      {!still && connected && (
        <motion.span
          aria-hidden
          className="absolute inset-y-0 w-1/3 -skew-x-12 bg-white/15"
          initial={{ left: '-40%' }}
          animate={{ left: '130%' }}
          transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.8, ease: 'easeInOut' }}
        />
      )}
      <span className="relative flex items-center justify-between gap-3">
        <span>
          <span className={`block font-display font-bold tracking-tight ${big ? 'text-4xl' : 'text-3xl'}`}>{connected ? 'Play' : 'Connecting…'}</span>
          <span className="block text-sm font-medium opacity-80">3 random games · best of 3</span>
        </span>
        <motion.span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-cream text-teal"
          animate={still ? undefined : { x: [0, 5, 0] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <ArrowRight size={24} strokeWidth={2.5} />
        </motion.span>
      </span>
    </motion.button>
  );
}

/** Soft square per game; tap one to practise it alone. */
function GameTiles({ onPick, disabled }: { onPick: (d: DomainId) => void; disabled?: boolean }) {
  return (
    <ul className="grid grid-cols-3 gap-3">
      {MATCH_DOMAINS.map((d, i) => (
        <motion.li
          key={d.id}
          initial={{ opacity: 0, y: 14, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.15 + i * 0.04, type: 'spring', stiffness: 260, damping: 20 }}
        >
          <motion.button
            onClick={() => onPick(d.id)}
            disabled={disabled}
            whileHover={{ y: -4, rotate: i % 2 ? 1.5 : -1.5 }}
            whileTap={{ scale: 0.95 }}
            title={`Practise ${d.name}`}
            className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-3xl p-2 text-center shadow-[0_12px_26px_-18px_rgb(70_66_94/0.6)] disabled:opacity-60"
            style={{ background: d.soft }}
          >
            <TopicIcon domain={d.id} size={36} solid />
            <span className="line-clamp-2 text-[12.5px] font-bold leading-tight" style={{ color: d.color }}>{d.name}</span>
          </motion.button>
        </motion.li>
      ))}
    </ul>
  );
}

/** A quiet section heading: what this block is for, with an optional hint on the right. */
function Section({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3 px-0.5">
      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{title}</span>
      {hint && <span className="truncate text-xs text-muted">{hint}</span>}
    </div>
  );
}

export function HomeScreen({ me, daily: challenge, onPlay, onNavigate, onPractice, connected }: {
  onPractice: (d: DomainId) => void;
  me: Me;
  daily: DailyState | null;
  onPlay: () => void;
  onNavigate: (to: Route) => void;
  connected: boolean;
}) {
  const { canInstall, install } = useInstallPrompt();
  const guest = me.user.guest;

  const account = (
    <div className="flex items-center gap-1.5">
      <SoundToggle />
      {guest && (
        <>
          <button onClick={() => onNavigate('login')} className="btn btn-ghost h-9 px-2 text-sm"><LogIn size={15} /> Log in</button>
          <button onClick={() => onNavigate('signup')} className="btn btn-primary h-9 rounded-full px-3.5 text-sm"><UserPlus size={15} /> Sign up</button>
        </>
      )}
    </div>
  );

  // Free duels left today, or the Premium badge.
  const daily = me.daily;
  const left = daily && daily.limit !== null ? Math.max(0, daily.limit - daily.used) : null;
  const premiumLine = me.user.premium ? (
    <button onClick={() => onNavigate('premium')} className="flex items-center justify-center gap-2 rounded-full bg-slate px-4 py-2 text-xs font-bold text-cream">
      <Crown size={13} /> Premium · unlimited duels
    </button>
  ) : left !== null ? (
    <button
      onClick={() => onNavigate('premium')}
      className="flex items-center justify-between gap-3 rounded-full bg-surface/85 py-1.5 pl-4 pr-1.5 text-left text-xs shadow-[0_10px_30px_-20px_rgb(70_66_94/0.5)]"
    >
      <span className="flex items-center gap-2">
        <span className="flex gap-1" aria-hidden>
          {Array.from({ length: daily!.limit! }, (_, i) => (
            <span key={i} className={`h-2 w-2 rounded-full ${i < left ? 'bg-teal' : 'bg-line'}`} />
          ))}
        </span>
        <span className="font-semibold">{left} of {daily!.limit} free duels left today</span>
      </span>
      <span className="flex items-center gap-1 rounded-full bg-red px-3 py-1.5 font-bold text-white"><Crown size={12} /> Unlimited</span>
    </button>
  ) : null;

  const secondary = (
    <div className="grid grid-cols-2 gap-3">
      {[
        { to: 'friend' as Route, icon: Users, label: 'Play a friend', color: '#ffb0a3', off: !connected },
        { to: 'leaderboard' as Route, icon: Trophy, label: 'Leaderboard', color: '#00b9be', off: false },
      ].map((b) => (
        <motion.button
          key={b.label}
          onClick={() => onNavigate(b.to)}
          disabled={b.off}
          whileHover={{ y: -3 }}
          whileTap={{ scale: 0.96 }}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-surface/80 px-3 text-sm font-bold shadow-[0_10px_30px_-20px_rgb(70_66_94/0.5)] backdrop-blur disabled:opacity-50"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: b.color }}>
            <b.icon size={15} className="text-slate" />
          </span>
          <span className="truncate">{b.label}</span>
        </motion.button>
      ))}
    </div>
  );

  const guestLine = guest && (
    <button
      onClick={() => {
        track('signup_cta', { where: 'home' });
        onNavigate('signup');
      }}
      className="text-left text-xs text-muted transition-colors hover:text-text"
    >
      Playing as a guest. <span className="font-semibold text-teal underline-offset-2 hover:underline">Make a free account</span> to keep your rating.
    </button>
  );

  const install_ = canInstall && (
    <button onClick={install} className="btn btn-ghost h-8 justify-start px-0 text-xs"><Download size={14} /> Install the app</button>
  );

  const steps = (
    <div className="flex items-center justify-between gap-2 text-center text-[11px] font-semibold text-muted">
      {['Match in seconds', 'Win 2 of 3 rounds', 'Climb the leagues'].map((s, i) => (
        <motion.span
          key={s}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 + i * 0.12 }}
          className="flex flex-1 flex-col items-center gap-1"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate font-display text-xs text-cream">{i + 1}</span>
          {s}
        </motion.span>
      ))}
    </div>
  );

  const enter = (i: number) => ({
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: i * 0.07, type: 'spring' as const, stiffness: 260, damping: 24 },
  });

  return (
    <div className="relative min-h-full w-full">
      <FloatingShapes />
      <Suspense fallback={null}><StoryScene /></Suspense>

      {/* ---------- phone / tablet ---------- */}
      <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col gap-5 px-4 pb-8 pt-4 safe-bottom sm:px-6 md:max-w-xl lg:hidden">
        <motion.header {...enter(0)} className="flex items-center justify-between">
          <span className="font-display text-xl font-bold tracking-tight">1v1<span className="text-red">game</span></span>
          {account}
        </motion.header>
        <motion.div {...enter(1)}><RollingTitle /></motion.div>
        <motion.section {...enter(2)} className="flex flex-col gap-3">
          <FaceOff me={me} onProfile={() => onNavigate('profile')} />
          <PlayButton onPlay={onPlay} connected={connected} />
          {premiumLine}
        </motion.section>
        <motion.section {...enter(3)}>
          <Section title="Today" />
          <DailyCard daily={challenge} onOpen={() => onNavigate('daily')} />
        </motion.section>
        <motion.section {...enter(4)}>
          <Section title="Practice a game" hint={`${MATCH_DOMAINS.length} games · no rating`} />
          <GameTiles onPick={onPractice} disabled={!connected} />
        </motion.section>
        <motion.section {...enter(5)}>
          <Section title="More" />
          {secondary}
        </motion.section>
        {guestLine}
        {install_}
        <AdSlot me={me} where="home" layout="phone" />
      </div>

      {/* ---------- PC: one big square ---------- */}
      <div className="relative hidden min-h-full flex-col items-center justify-center gap-5 p-8 lg:flex">
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 24 }}
          className="grid aspect-square w-[max(820px,min(94vw,92vh,1060px))] grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-10 overflow-hidden rounded-[2.5rem] border border-white/60 bg-surface/75 p-10 shadow-[0_40px_80px_-40px_rgb(70_66_94/0.45),inset_0_1px_0_#fff] backdrop-blur-xl"
        >
          {/* left: who you are, who you face, play */}
          <div className="flex min-h-0 flex-col gap-4 [&>*]:shrink-0">
            <header className="flex items-center justify-between">
              <span className="font-display text-2xl font-bold tracking-tight">1v1<span className="text-red">game</span></span>
              {account}
            </header>
            <div className="my-auto flex flex-col gap-7">
              <RollingTitle big />
              <div className="flex flex-col gap-3">
                <FaceOff me={me} onProfile={() => onNavigate('profile')} />
                <PlayButton onPlay={onPlay} connected={connected} big />
                {premiumLine}
              </div>
            </div>
            {guestLine}
            {install_}
          </div>
          {/* right: today, the games, the rest */}
          <div className="flex min-h-0 flex-col gap-5">
            <section className="shrink-0">
              <Section title="Today" />
              <DailyCard daily={challenge} onOpen={() => onNavigate('daily')} big />
            </section>
            <section className="flex min-h-0 flex-1 flex-col">
              <Section title="Practice a game" hint={`${MATCH_DOMAINS.length} games · no rating`} />
              {/* Only the games scroll: the square itself stays put. */}
              <div className="game-scroll -mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3 pt-1 [mask-image:linear-gradient(180deg,#000_calc(100%-28px),transparent)]">
                <GameTiles onPick={onPractice} disabled={!connected} />
              </div>
            </section>
            <section className="shrink-0">{secondary}</section>
          </div>
        </motion.div>
        <AdSlot me={me} where="home" layout="pc" className="w-[max(820px,min(94vw,92vh,1060px))]" />
      </div>
    </div>
  );
}
