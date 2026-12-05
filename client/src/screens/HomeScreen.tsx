import { useEffect, useState } from 'react';
import { SoundToggle } from '../components/SoundToggle';
import { LanguagePicker } from '../components/LanguagePicker';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Crown, Download, LogIn, Pencil, Trophy, UserPlus, Users } from 'lucide-react';
import type { Route } from '../App';
import type { Me } from '../lib/api';
import { MATCH_DOMAINS } from '../lib/domains';
import { LEAGUE_META, leagueProgress } from '../lib/leagues';
import { useInstallPrompt } from '../lib/pwa';
import { Avatar, LeagueIcon, TopicIcon, useAnimatedNumber } from '../components/ui';
import { MysteryAvatar, VsBubble } from '../components/Fun';

import { HomeBackdrop } from '../components/HomeBackdrop';
import { track } from '../lib/analytics';
import { AdSlot } from '../components/AdSlot';
import { PlayerName, framedSize } from '../components/Frame';
import { DailyCard } from '../components/Daily';
import { ChallengeInbox } from '../components/ChallengeInbox';
import { IconPicker } from '../components/ProfileSettings';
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

/**
 * You vs the unknown opponent. Tap your side to open your profile; the avatar itself (pencil on hover,
 * a small badge on touch screens) opens the icon, style and background picker right here.
 */
function FaceOff({ me, onProfile, onMeChange }: { me: Me; onProfile: () => void; onMeChange: (me: Me) => void }) {
  const g = me.ratings.general;
  const league = LEAGUE_META[me.league.id];
  const prog = leagueProgress(g.rating);
  const rating = useAnimatedNumber(g.rating, 900);
  const still = useReducedMotion();
  const [picking, setPicking] = useState(false);
  const canEdit = !me.user.guest;
  return (
    <div className="relative flex items-stretch">
      {picking && (
        <IconPicker
          me={me}
          onClose={() => setPicking(false)}
          onChange={(avatar) => onMeChange({ ...me, user: { ...me.user, avatar } })}
          onFrame={(frame) => onMeChange({ ...me, user: { ...me.user, frame } })}
          onBackground={(m) => onMeChange(m)}
          onNameColors={(m) => onMeChange(m)}
        />
      )}
      <motion.div whileHover={{ y: -2 }} className="relative flex min-w-0 flex-1 basis-0">
      <motion.button
        onClick={onProfile}
        whileTap={{ scale: 0.97 }}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-3xl bg-surface/80 py-3 pl-3 pr-7 text-left shadow-[0_10px_30px_-18px_rgb(70_66_94/0.5)] backdrop-blur"
        aria-label="Open your profile"
      >
        <Avatar name={me.user.nickname} icon={me.user.avatar} frame={me.user.frame} size={38} ring={league.color} />
        <div className="min-w-0 flex-1">
          {/* a long name ends in "…" instead of running into the edge */}
          <div className="truncate text-xs font-semibold text-muted" title={me.user.nickname}>
            <PlayerName name={me.user.nickname} premium={me.user.premium} colors={me.user.colors} badge={false} className="max-w-full" />
          </div>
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
      {canEdit && (
        <button
          type="button"
          onClick={() => { track('home_edit_avatar'); setPicking(true); }}
          // exactly over the avatar, whatever its border adds round it
          className="group/edit absolute left-3 top-1/2 -translate-y-1/2 rounded-full"
          style={{ width: framedSize(38, me.user.frame), height: framedSize(38, me.user.frame) }}
          aria-label="Edit your icon and background"
          title="Edit your icon and background"
        >
          {/* mouse: the pencil appears over the avatar on hover */}
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate/60 text-cream opacity-0 transition group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100 [@media(hover:none)]:hidden">
            <Pencil size={15} strokeWidth={2.5} />
          </span>
          {/* touch screens have no hover: a small badge instead */}
          <span className="absolute -bottom-1 -right-1 hidden h-[18px] w-[18px] items-center justify-center rounded-full bg-teal text-cream shadow ring-2 ring-[var(--color-surface)] [@media(hover:none)]:flex">
            <Pencil size={9} strokeWidth={3} />
          </span>
        </button>
      )}
      </motion.div>

      <div className="relative z-10 -mx-5 flex shrink-0 items-center"><VsBubble /></div>

      {/* same outer box as your card, so both halves are exactly as wide (padding goes on the inside) */}
      <div className="flex min-w-0 flex-1 basis-0">
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5 rounded-3xl bg-slate py-3 pl-7 pr-3 text-cream">
          <div className="min-w-0 text-right">
            <div className="truncate text-sm font-bold">Opponent</div>
            <div className="truncate text-[11px] opacity-70">press Play</div>
          </div>
          <MysteryAvatar size={38} />
        </div>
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

/** Each game's own page (rules, tips, FAQ): the tiles link there, so search engines find them from the home page. */
const GAME_PAGE: Record<string, string> = {
  trivia: '/trivia', chess: '/chess-puzzles', flags: '/flag-quiz', cube: '/rubiks-cube', split: '/split-the-shape', color: '/color-game',
  golf: '/mini-golf', timeline: '/timeline-game', opinion: '/estimation-game', year: '/guess-the-year', price: '/price-guessing-game',
  followers: '/followers-game', globe: '/map-quiz', photo: '/history-photo-quiz', vehicles: '/car-quiz', where: '/guess-the-country',
};

/** Soft square per game, each a link to that game's page; then a link to the quizzes with answers. */
function GameTiles({ pc }: { pc?: boolean }) {
  return (
    <>
    <ul className={pc ? 'grid grid-cols-4 gap-2.5' : 'grid grid-cols-3 gap-3'}>
      {MATCH_DOMAINS.map((d, i) => (
        <motion.li
          key={d.id}
          initial={{ opacity: 0, y: 14, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.15 + i * 0.04, type: 'spring', stiffness: 260, damping: 20 }}
        >
          <motion.a
            href={GAME_PAGE[d.id] ?? '/1v1-games'}
            onClick={() => track('home_game_page', { domain: d.id })}
            whileHover={{ y: -4, rotate: i % 2 ? 1.5 : -1.5 }}
            className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-3xl p-1.5 text-center"
            style={{ background: d.soft }}
          >
            <TopicIcon domain={d.id} size={pc ? 30 : 36} solid />
            <span className={`line-clamp-2 font-bold leading-tight ${pc ? 'text-[11.5px]' : 'text-[12.5px]'}`} style={{ color: d.color }}>{d.name}</span>
          </motion.a>
        </motion.li>
      ))}
    </ul>
    <a href="/quiz" className="mt-2.5 flex items-center justify-end gap-1 px-0.5 text-xs font-semibold text-muted hover:text-text">
      Quizzes with answers <ArrowRight size={13} strokeWidth={2.5} />
    </a>
    </>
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

export function HomeScreen({ me, daily: challenge, onPlay, onNavigate, onMeChange, connected }: {
  me: Me;
  onMeChange: (me: Me) => void;
  daily: DailyState | null;
  onPlay: () => void;
  onNavigate: (to: Route) => void;
  connected: boolean;
}) {
  const { canInstall, install } = useInstallPrompt();
  const guest = me.user.guest;

  const account = (
    <div className="flex items-center gap-1.5">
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
        <span className="font-semibold">{`${left} of ${daily!.limit} free duels left today`}</span>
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
          className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-surface px-3 text-sm font-bold ring-1 ring-line/70 transition-colors hover:bg-sunken disabled:opacity-50"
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

  const legal = (
    <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
      {[['/about', 'About'], ['/contact', 'Contact'], ['/privacy', 'Privacy'], ['/terms', 'Terms']].map(([h, t]) => (
        <a key={h} href={h} className="hover:underline">{t}</a>
      ))}
    </nav>
  );

  const enter = (i: number) => ({
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: i * 0.07, type: 'spring' as const, stiffness: 260, damping: 24 },
  });

  return (
    <div className="relative min-h-full w-full">

      <HomeBackdrop />

      {/* ---------- phone / tablet ---------- */}
      <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col gap-5 px-4 pb-8 pt-4 safe-bottom sm:px-6 md:max-w-xl lg:hidden">
        <motion.header {...enter(0)} className="flex items-center justify-between">
          <span className="font-display text-xl font-bold tracking-tight"><span data-no-translate>1v1<span className="text-red">game</span></span></span>
          <div className="flex items-center gap-1.5">
            {account}
            <LanguagePicker compact />
            <SoundToggle />
          </div>
        </motion.header>
        <motion.div {...enter(1)}><RollingTitle /></motion.div>
        <motion.section {...enter(2)} className="flex flex-col gap-3">
          <FaceOff me={me} onProfile={() => onNavigate('profile')} onMeChange={onMeChange} />
          <ChallengeInbox connected={connected} />
          <PlayButton onPlay={onPlay} connected={connected} />
          <DailyCard daily={challenge} onOpen={() => onNavigate('daily')} />
          {premiumLine}
        </motion.section>
        <motion.section {...enter(4)}>
          <Section title={`${MATCH_DOMAINS.length} games`} hint="3 random ones each duel" />
          <GameTiles />
        </motion.section>
        <motion.section {...enter(5)}>
          <Section title="More" />
          {secondary}
        </motion.section>
        {guestLine}
        {install_}
        <AdSlot me={me} where="home" layout="phone" />
        {legal}
      </div>

      {/* ---------- PC: one big square ---------- */}
      <div className="home-lg relative hidden min-h-full flex-col items-center justify-center gap-5 p-8 lg:flex">
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 24 }}
          className="relative grid aspect-square w-[max(820px,min(94vw,92vh,1060px))] grid-cols-[minmax(0,1fr)_minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)] gap-x-10 gap-y-7 overflow-hidden rounded-[2.5rem] border border-white/60 bg-surface/75 p-10 shadow-[0_40px_80px_-40px_rgb(70_66_94/0.45),inset_0_1px_0_#fff] backdrop-blur-xl"
        >
          {/* mute, in the square's top-right corner */}
          <div className="absolute right-6 top-6 z-10 flex items-center gap-1"><LanguagePicker compact /><SoundToggle /></div>
          {/* row 1: logo and the rolling title right under it */}
          <div className="flex flex-col gap-3">
            <header className="flex items-center justify-between">
              <span className="font-display text-2xl font-bold tracking-tight"><span data-no-translate>1v1<span className="text-red">game</span></span></span>
              {account}
            </header>
            <RollingTitle big />
          </div>
          <div />
          {/* row 2: who you are, who you face, play | the games, both starting at the same height */}
          <div className="flex flex-col gap-3">
            <FaceOff me={me} onProfile={() => onNavigate('profile')} onMeChange={onMeChange} />
            <ChallengeInbox connected={connected} />
            <PlayButton onPlay={onPlay} connected={connected} big />
            <DailyCard daily={challenge} onOpen={() => onNavigate('daily')} big />
            {premiumLine}
          </div>
          <section className="-mt-7">
            <Section title={`${MATCH_DOMAINS.length} games`} hint="3 random ones each duel" />
            <GameTiles pc />
          </section>
          {/* row 3: the rest, at the bottom of the square */}
          <div className="flex flex-col justify-end gap-3">
            {guestLine}
            {install_}
          </div>
          <section className="flex flex-col justify-end">{secondary}</section>
        </motion.div>
        <AdSlot me={me} where="home" layout="pc" className="w-[max(820px,min(94vw,92vh,1060px))]" />
        {legal}
      </div>
    </div>
  );
}
