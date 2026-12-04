import { Suspense, useEffect, useRef, useState } from 'react';
import { Flag, Lightbulb } from 'lucide-react';
import { SoundToggle } from '../components/SoundToggle';
import { DOMAINS } from '../lib/domains';
import { MODE_COMPONENTS } from '../modes/registry';
import { useDuel, useHint } from '../state/duel';
import { AsyncTag, Avatar, SecondsLeft, TopicIcon, useAnimatedNumber, useNow } from '../components/ui';
import { FloatingShapes, VsBubble } from '../components/Fun';
import { PlayerName } from '../components/Frame';

function LiveScore({ name, avatar, frame, premium, colors, score, side, async: isAsync, sub }: { name: string; avatar?: string | null; frame?: string | null; premium?: boolean; colors?: string[] | null; score: number; side: 'me' | 'foe'; async?: boolean; sub?: string }) {
  const shown = useAnimatedNumber(score);
  const prev = useRef(score);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    if (score > prev.current) setBump((b) => b + 1);
    prev.current = score;
  }, [score]);
  const color = side === 'me' ? 'text-me' : 'text-red';
  return (
    <div
      className={`flex min-w-0 flex-1 items-center gap-2 rounded-3xl p-2.5 ${side === 'foe' ? 'flex-row-reverse bg-slate pr-2.5 text-right text-cream' : 'bg-surface/90 shadow-[0_10px_30px_-18px_rgb(70_66_94/0.5)]'}`}
    >
      <Avatar name={name} icon={avatar} frame={frame} size={34} ring={side === 'me' ? 'var(--color-teal)' : 'var(--color-red)'} />
      <div className="min-w-0">
        <div className={`truncate text-xs font-medium ${side === 'foe' ? 'opacity-70' : 'text-muted'}`}><PlayerName name={name} premium={premium} colors={colors} onDark={side === 'foe'} /></div>
        <div key={bump} className={`font-display text-3xl font-bold tabular-nums leading-tight tracking-tight ${color} ${bump ? 'animate-score' : ''}`}>{shown}</div>
        {(sub || isAsync) && (
          <div className={`flex items-center gap-1 text-[10px] font-medium ${side === 'foe' ? 'justify-end opacity-70' : 'text-muted'}`}>
            {isAsync && <AsyncTag />}
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}

export function RoundScreen() {
  const { state, answer, forfeit, askHint } = useDuel();
  const hintTaken = useHint(state.item);
  const { found, round, item, feedback, scores, waiting } = state;
  const [confirmQuit, setConfirmQuit] = useState(false);
  if (!found || !round) return null;
  const meta = DOMAINS[round.domain];
  const Mode = MODE_COMPONENTS[round.domain];

  const oppSub = scores.opponentFinished
    ? 'finished'
    : scores.itemCount > 1 && scores.itemCount <= 20
      ? `${Math.min(scores.opponentProgress + 1, scores.itemCount)}/${scores.itemCount}`
      : undefined;

  return (
    <div className="relative h-full w-full">
    <FloatingShapes calm />
    <div className="relative mx-auto flex h-full w-full max-w-md flex-col px-4 pt-3 safe-bottom lg:max-w-2xl">
      {/* Live scoreboard */}
      <div>
        <div className="flex items-center gap-2">
          <LiveScore name={found.you.name} avatar={found.you.avatar} frame={found.you.frame} premium={found.you.premium} colors={found.you.colors} score={scores.you} side="me" />
          {!found.opponent.solo && <div className="relative z-10 shrink-0"><VsBubble size={46} still>
            <span className="mt-0.5 text-[11px] tabular-nums opacity-90">{state.roundWins[0]}:{state.roundWins[1]}</span>
          </VsBubble></div>}
          {!found.opponent.solo && <LiveScore name={found.opponent.name} avatar={found.opponent.avatar} frame={found.opponent.frame} premium={found.opponent.premium} colors={found.opponent.colors} score={scores.opponent} side="foe" async={found.opponent.async} sub={oppSub} />}
        </div>
        <div className="mt-2.5 flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3" style={{ background: meta.soft }} title={meta.name}>
          <TopicIcon domain={round.domain} size={26} solid />
          <span className="hidden text-xs font-bold sm:inline" style={{ color: meta.color }}>{meta.name} · round {round.index + 1}/{found.rounds || 3}</span>
          <RoundBar endsAt={round.endsAt} totalMs={round.timeLimit} color={meta.base} />
          <SecondsLeft endsAt={round.endsAt} className="w-9 text-right text-xs font-bold" />
        </div>
      </div>

      {!state.opponentConnected && !found.opponent.solo && (
        <div className="mt-2 rounded-xl bg-orange-soft px-3 py-2 text-center text-xs font-medium text-orange-strong">
          Your opponent disconnected… if they’re not back in 15s, you win.
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pt-3">
        {Mode ? (
          <Suspense fallback={<div className="m-auto text-muted">Loading…</div>}>
            <Mode item={item} feedback={feedback} onAnswer={answer} waiting={waiting} />
          </Suspense>
        ) : (
          <div className="m-auto text-muted">Unknown mode.</div>
        )}
      </div>

      <div className="relative z-10 flex shrink-0 items-center gap-2 pb-[max(4px,env(safe-area-inset-bottom))] pt-2">
        <SoundToggle className="h-11 w-11 shrink-0" />
        {HINT_GAMES.has(round.domain) && !confirmQuit && (() => {
          const fbNow = feedback && item && feedback.item === item.item && feedback.round === item.round;
          const off = !item || waiting || !!fbNow;
          return (
            <button
              onClick={askHint}
              disabled={off || !!hintTaken}
              className={`btn h-11 gap-1.5 rounded-full px-4 text-sm font-bold transition ${hintTaken ? 'bg-amber-100 text-amber-700' : 'bg-surface text-slate shadow-[0_6px_16px_-10px_rgb(70_66_94/0.6)] hover:bg-white'} disabled:opacity-60`}
              title="Get a hint: this question scores half"
            >
              <Lightbulb size={16} strokeWidth={2.4} className={hintTaken ? 'fill-amber-300' : ''} />
              {hintTaken ? 'Hint used' : <>Hint <span className="text-xs font-semibold text-muted">½ pts</span></>}
            </button>
          );
        })()}
        {confirmQuit ? (
          <div className="flex flex-1 items-center gap-2">
            <span className="hidden text-sm font-semibold text-text min-[380px]:inline">Give up?</span>
            <button
              className="btn h-11 flex-1 rounded-full bg-red px-3 text-sm font-bold text-cream hover:brightness-95"
              onClick={forfeit}
            >
              <Flag size={16} strokeWidth={2.5} /> Forfeit
            </button>
            <button className="btn btn-secondary h-11 flex-1 rounded-full px-3 text-sm font-bold" onClick={() => setConfirmQuit(false)}>
              Keep playing
            </button>
          </div>
        ) : (
          <button
            className="btn ml-auto h-11 gap-1.5 rounded-full border-2 border-red/70 bg-surface px-5 text-sm font-bold text-red hover:bg-red-soft"
            onClick={() => setConfirmQuit(true)}
          >
            <Flag size={16} strokeWidth={2.5} /> Forfeit
          </button>
        )}
      </div>
    </div>
    </div>
  );
}

/** Games that have hints (the server decides what the hint is). */
const HINT_GAMES = new Set<string>(['trivia', 'flags', 'where', 'vehicles', 'year', 'price', 'followers', 'opinion', 'photo', 'globe', 'timeline', 'chess']);

/** Round timer in the game's colour; turns coral in the last 20 %. */
function RoundBar({ endsAt, totalMs, color }: { endsAt: number; totalMs: number; color: string }) {
  const now = useNow();
  const pct = totalMs > 0 ? Math.max(0, Math.min(1, (endsAt - now) / totalMs)) : 0;
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/60">
      <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${pct * 100}%`, background: pct < 0.2 ? '#ff6973' : color }} />
    </div>
  );
}
