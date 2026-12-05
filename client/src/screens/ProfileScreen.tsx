import { useEffect, useState } from 'react';
import { Crown, Flame, LogOut, TrendingDown, TrendingUp } from 'lucide-react';
import { api, type Me, type ProfileResponse } from '../lib/api';
import { DOMAINS, DOMAIN_LIST, type DomainId } from '../lib/domains';
import { AsyncTag, Avatar, LeagueBadge, PageHeader, Screen, TopicIcon } from '../components/ui';
import { SignupPrompt } from '../components/SignupPrompt';
import { CountryCard, IconButton, IconPicker, PasswordCard } from '../components/ProfileSettings';
import { PlayerName } from '../components/Frame';

function timeAgo(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

function winRate(w: number, l: number, d: number) {
  const n = w + l + d;
  return n ? Math.round((100 * (w + d / 2)) / n) : null;
}

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="py-1">
      <div className="font-display text-3xl font-bold tabular-nums tracking-tight">{value}</div>
      <div className="label mt-0.5">{label}</div>
    </div>
  );
}

export function ProfileScreen({ me, onBack, onSignup, onLogin, onLogout, onMeChange }: {
  me: Me;
  onMeChange: (me: Me) => void;
  onBack: () => void;
  onSignup: () => void;
  onLogin: () => void;
  onLogout: () => void;
}) {
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [picking, setPicking] = useState(false);
  const [p, setP] = useState<ProfileResponse | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api.profile('me').then(setP).catch(() => setError(true));
  }, []);

  const data = p ?? { ...me, recent: [] };
  return (
    <Screen className="pb-6">
      <PageHeader title="Profile" onBack={onBack} />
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

      <section className="card mt-4 p-5 animate-rise">
        <div className="flex items-center gap-4">
          <IconButton me={me} onOpen={() => setPicking(true)} />
          <div className="min-w-0">
            <PlayerName name={data.user.nickname} premium={data.user.premium} colors={me.user.colors} className="truncate text-xl font-semibold" />
            <div className="mt-0.5">
              <LeagueBadge league={data.league.id} />
            </div>
          </div>
        </div>
        <StatGrid data={data} />
      </section>

      {me.user.guest && (
        <div className="mt-3">
          <SignupPrompt
            where="profile"
            title="Your progress isn’t saved yet"
            text="As a guest, your rating and history live only in this browser. Create a free account to keep them and play on any device."
            onSignup={onSignup}
            onLogin={onLogin}
          />
        </div>
      )}

      {!me.user.guest && (
        <>
          <h2 className="label mt-7 mb-2">Account</h2>
          <div className="space-y-2">
            <CountryCard me={me} onChanged={onMeChange} />
            <PasswordCard onChanged={onMeChange} />
          </div>
        </>
      )}

      {!me.user.guest && <DetailedStats data={data} premium={!!me.user.premium} />}

      <TopicRatings data={data} />
      <RecentDuels recent={p?.recent ?? null} error={error} empty="No duels yet. Hit Play." />

      {!me.user.guest && (
        <div className="mt-8 flex justify-center">
          {confirmLogout ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-muted">Log out on this device?</span>
              <button className="font-semibold text-red" onClick={onLogout}>Log out</button>
              <button className="font-semibold text-muted" onClick={() => setConfirmLogout(false)}>Cancel</button>
            </div>
          ) : (
            <button className="btn btn-ghost text-sm" onClick={() => setConfirmLogout(true)}>
              <LogOut size={15} strokeWidth={2.5} /> Log out
            </button>
          )}
        </div>
      )}
    </Screen>
  );
}

type ProfileData = Pick<Me, 'ratings'> & { recent?: ProfileResponse['recent'] };

/** Rating, W/L and win rate: the top of a profile. */
export function StatGrid({ data }: { data: ProfileData }) {
  const g = data.ratings.general;
  const wr = winRate(g.wins, g.losses, g.draws);
  return (
    <div className="mt-5 grid grid-cols-3 divide-x divide-line text-center">
      <Stat value={g.rating} label="Rating" />
      <Stat
        value={
          <>
            <span className="text-cyan-strong">{g.wins}</span>
            <span className="text-line-strong">/</span>
            <span className="text-red">{g.losses}</span>
          </>
        }
        label={`W / L${g.draws ? ` · ${g.draws}D` : ''}`}
      />
      <Stat value={wr === null ? '—' : `${wr}%`} label="Win rate" />
    </div>
  );
}

/** Rating and record in every game. */
export function TopicRatings({ data }: { data: ProfileData }) {
  return (
    <>
      <h2 className="label mt-7 mb-2">By topic</h2>
      <div className="card divide-y divide-line">
        {DOMAIN_LIST.map((d) => {
          const r = data.ratings[d.id];
          return (
            <div key={d.id} className="flex items-center gap-3 px-4 py-3">
              <TopicIcon domain={d.id} size={34} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{d.name}</div>
                <div className="text-xs text-muted">
                  {r.games ? `${r.wins}W · ${r.losses}L${r.draws ? ` · ${r.draws}D` : ''} (rounds)` : 'not played yet'}
                </div>
              </div>
              <div className="text-lg font-semibold tabular-nums">{r.rating}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** The last duels with their result and rating change. */
export function RecentDuels({ recent, error, empty }: { recent: ProfileResponse['recent'] | null; error: boolean; empty: string }) {
  return (
    <>
      <h2 className="label mt-7 mb-2">Recent duels</h2>
      {error && <p className="text-sm text-red">Couldn’t load the history.</p>}
      {!recent && !error && <p className="text-sm text-muted">Loading…</p>}
      {recent && recent.length === 0 && <p className="card p-4 text-center text-sm text-muted">{empty}</p>}
      {recent && recent.length > 0 && (
        <div className="card divide-y divide-line">
          {recent.map((d) => {
            const delta = Math.round(d.ratingAfter) - Math.round(d.ratingBefore);
            const res = d.result === 'W' ? 'bg-cyan-soft text-cyan-strong' : d.result === 'L' ? 'bg-red-soft text-red-strong' : 'bg-orange-soft text-orange-strong';
            return (
              <div key={d.id} className="flex items-center gap-3 px-4 py-3">
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${res}`}>{d.result}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-medium">vs {d.opponent}</span>
                    {d.opponentAsync && <AsyncTag />}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-muted">
                    {d.rounds.map((r, i) => (
                      <span key={i} title={DOMAINS[r.domain as DomainId]?.name} className={r.mine > r.theirs ? 'opacity-100' : 'opacity-35'}>
                        {DOMAINS[r.domain as DomainId] && <TopicIcon domain={r.domain as DomainId} size={18} />}
                      </span>
                    ))}
                    <span className="ml-1">
                      {d.roundsWon}–{d.oppRoundsWon}
                      {d.forfeit ? ' · forfeit' : ''} · {timeAgo(d.createdAt)}
                    </span>
                  </div>
                </div>
                <div className={`text-sm font-semibold tabular-nums ${delta > 0 ? 'text-cyan-strong' : delta < 0 ? 'text-red' : 'text-muted'}`}>
                  {delta > 0 ? `+${delta}` : delta === 0 ? '±0' : delta}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Premium: win rate, streak, best and weakest game, win rate per game. Others see a blurred preview. */
export function DetailedStats({ data, premium, mine = true }: { data: ProfileData; premium: boolean; mine?: boolean }) {
  const g = data.ratings.general;
  const winRate = g.games ? Math.round((g.wins / g.games) * 100) : 0;
  let streak = 0;
  const recent = data.recent ?? [];
  const first = recent[0]?.result;
  if (first === 'W' || first === 'L') for (const d of recent) { if (d.result !== first) break; streak++; }
  const games = DOMAIN_LIST.map((d) => {
    const r = data.ratings[d.id];
    const played = r.wins + r.losses + r.draws;
    return { d, played, rate: played ? r.wins / played : 0 };
  }).filter((x) => x.played > 0);
  const ranked = games.filter((x) => x.played >= 3).sort((a, b) => b.rate - a.rate);
  const best = ranked[0];
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : undefined;

  const body = (
    <div className="card p-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div><div className="font-display text-2xl font-bold tabular-nums">{winRate}%</div><div className="label">Win rate</div></div>
        <div><div className="font-display text-2xl font-bold tabular-nums">{g.games}</div><div className="label">Duels</div></div>
        <div>
          <div className={`flex items-center justify-center gap-1 font-display text-2xl font-bold tabular-nums ${first === 'W' ? 'text-teal' : first === 'L' ? 'text-red' : ''}`}>
            {streak > 1 && <Flame size={18} />}{streak}{first === 'W' ? 'W' : first === 'L' ? 'L' : ''}
          </div>
          <div className="label">Streak</div>
        </div>
      </div>
      {(best || worst) && (
        <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
          {best && <div className="flex items-center gap-2 rounded-2xl bg-cyan-soft p-2.5 text-teal"><TrendingUp size={16} /> Best: <b className="truncate">{best.d.name}</b></div>}
          {worst && <div className="flex items-center gap-2 rounded-2xl bg-red-soft p-2.5 text-red-strong"><TrendingDown size={16} /> Weakest: <b className="truncate">{worst.d.name}</b></div>}
        </div>
      )}
      {games.length > 0 && (
        <ul className="mt-4 space-y-2">
          {games.sort((a, b) => b.played - a.played).map(({ d, played, rate }) => (
            <li key={d.id} className="flex items-center gap-2 text-xs">
              <TopicIcon domain={d.id} size={22} />
              <span className="w-24 truncate font-medium sm:w-32">{d.name}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-sunken">
                <span className="block h-full rounded-full" style={{ width: `${Math.round(rate * 100)}%`, background: d.base }} />
              </span>
              <span className="w-16 text-right tabular-nums text-muted">{Math.round(rate * 100)}% · {played}</span>
            </li>
          ))}
        </ul>
      )}
      {games.length === 0 && <p className="mt-3 text-center text-xs text-muted">{mine ? 'Play a few duels to see your stats here.' : 'No duels played yet.'}</p>}
    </div>
  );

  return (
    <>
      <h2 className="label mt-7 mb-2 flex items-center gap-1.5">Detailed stats {!premium && <Crown size={12} />}</h2>
      {premium ? body : (
        <button type="button" onClick={() => { location.hash = '/premium'; }} className="relative block w-full text-left" aria-label="Detailed stats come with Premium">
          <div className="pointer-events-none select-none blur-[5px]" aria-hidden>{body}</div>
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-3xl">
            <span className="flex items-center gap-1.5 rounded-full bg-slate px-4 py-2 text-sm font-bold text-cream"><Crown size={14} /> Premium</span>
            <span className="text-xs font-medium text-text">Win rate per game, streaks, best game</span>
          </span>
        </button>
      )}
    </>
  );
}
