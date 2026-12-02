import { useEffect, useState, type FormEvent } from 'react';
import { Check, CircleDollarSign as Coin, Crown, KeyRound, Lock, Pencil, X } from 'lucide-react';
import { BACKGROUNDS, FRAMES } from '../../../server/src/premium';
import { api, ApiError, setToken, type IconState, type Me } from '../lib/api';
import { IconAvatar, PROFILE_ICONS, TIER_COLORS, TIER_LABEL, TIER_PRICE, getProfileIcon, type IconTier } from '../lib/icons';
import { updateSocketToken } from '../lib/socket';
import { Avatar } from './ui';

/** Current icon with an edit badge; opens the icon picker. */
export function IconButton({ me, onOpen }: { me: Me; onOpen: () => void }) {
  if (me.user.guest) return <Avatar name={me.user.nickname} icon={me.user.avatar} frame={me.user.frame} size={56} />;
  return (
    <button type="button" onClick={onOpen} className="group relative block shrink-0 rounded-full" aria-label="Choose a profile icon" title="Choose an icon">
      <Avatar name={me.user.nickname} icon={me.user.avatar} frame={me.user.frame} size={72} />
      <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-teal text-cream shadow ring-2 ring-[var(--color-bg)] transition group-hover:scale-110">
        <Pencil size={13} strokeWidth={2.4} />
      </span>
    </button>
  );
}

const TIERS: IconTier[] = ['premium', 'free', 'common', 'rare', 'epic', 'legendary'];

/** Rarity colour for small text on cream (the bright cyan is too light there, so it uses teal-ish). */
const tierText = (t: IconTier) => (t === 'common' ? '#0a8f94' : t === 'legendary' || t === 'premium' ? '#d94a55' : TIER_COLORS[t].bg);
const tierDot = (t: IconTier) => (t === 'legendary' || t === 'premium' ? 'linear-gradient(135deg, #15788c, #00b9be, #ff6973)' : TIER_COLORS[t].bg);

function Coins({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${className}`}>
      <Coin size={14} strokeWidth={2.4} className="text-orange-strong" /> {n.toLocaleString('en')}
    </span>
  );
}

/** Pick a profile icon: free ones and bought ones can be used, the rest cost coins. */
export function IconPicker({ me, onChange, onFrame, onBackground, onClose }: { me: Me; onChange: (icon: string | null) => void; onFrame?: (frame: string | null) => void; onBackground?: (me: Me) => void; onClose: () => void }) {
  const [tab, setTab] = useState<'icon' | 'bg'>('icon');
  const [state, setState] = useState<IconState | null>(null);
  const [chosen, setChosen] = useState<string | null>(me.user.avatar ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.icons().then(setState).catch(() => setError('Couldn’t load the icons.'));
  }, []);

  const owned = new Set(state?.owned ?? []);
  const pick = chosen ? getProfileIcon(chosen) : undefined;
  const canUse = !!pick && owned.has(pick.id);
  const inUse = (me.user.avatar ?? null) === chosen;

  const act = async (fn: () => Promise<IconState>, after?: (s: IconState) => void) => {
    setBusy(true);
    setError(null);
    try {
      const s = await fn();
      setState(s);
      after?.(s);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'not_enough_coins') setError('Not enough coins yet.');
      else setError('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full max-w-md flex-col rounded-t-3xl bg-bg shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Choose a profile icon"
      >
        <header className="flex items-center gap-3 border-b border-line px-5 py-4">
          {/* two tabs: the profile icon, and the page background (Premium) */}
          <div className="flex flex-1 gap-1 rounded-full bg-sunken p-1" role="tablist">
            {([['icon', 'Profile icon'], ['bg', 'Background']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold transition ${tab === id ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text'}`}
              >
                {id === 'bg' && <Crown size={13} />} {label}
              </button>
            ))}
          </div>
          {state && <Coins n={state.coins} className="rounded-full bg-orange-soft px-3 py-1 text-sm text-orange-strong" />}
          <button type="button" onClick={onClose} className="btn btn-ghost h-9 w-9 p-0" aria-label="Close"><X size={18} /></button>
        </header>

        {tab === 'bg' ? (
          <BackgroundPicker me={me} onBackground={onBackground} />
        ) : (
        <>
        <div className="flex-1 overflow-y-auto px-5 pb-4">
          {!state && !error && <p className="py-10 text-center text-sm text-muted">Loading…</p>}
          {state && TIERS.map((tier) => (
            <section key={tier} className="mt-4">
              <h3 className="label mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5" style={{ color: tierText(tier) }}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: tierDot(tier) }} />
                  {TIER_LABEL[tier]}
                </span>
                {TIER_PRICE[tier] > 0 && <Coins n={TIER_PRICE[tier]} className="text-xs text-muted" />}
                {tier === 'premium' && !me.user.premium && <span className="flex items-center gap-1 text-xs text-muted"><Crown size={12} /> with Premium</span>}
              </h3>
              <div className="grid grid-cols-5 gap-2.5">
                {PROFILE_ICONS.filter((i) => i.tier === tier).map((i) => {
                  const has = owned.has(i.id);
                  const sel = chosen === i.id;
                  return (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => setChosen(i.id)}
                      className={`relative flex flex-col items-center gap-1 rounded-2xl p-1.5 transition ${sel ? 'bg-surface ring-2 ring-teal' : 'hover:bg-surface'}`}
                      title={i.name}
                    >
                      <Avatar name={me.user.nickname} icon={i.id} size={48} />
                      {!has && (
                        <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-surface text-muted shadow-sm">
                          <Lock size={11} strokeWidth={2.6} />
                        </span>
                      )}
                      {me.user.avatar === i.id && (
                        <span className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-teal text-cream shadow-sm">
                          <Check size={12} strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          {state && !me.user.guest && <FramePicker me={me} onFrame={onFrame} />}
        </div>

        <footer className="border-t border-line px-5 py-4 safe-bottom">
          {pick ? (
            <div className="flex items-center gap-3">
              <Avatar name={me.user.nickname} icon={pick.id} size={44} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{pick.name}</div>
                <div className="text-xs font-semibold" style={{ color: tierText(pick.tier) }}>{TIER_LABEL[pick.tier]}{canUse ? (pick.price ? ' · owned' : '') : ''}</div>
              </div>
              {canUse ? (
                <button
                  type="button"
                  disabled={busy || inUse}
                  onClick={() => void act(() => api.selectIcon(pick.id), () => onChange(pick.id))}
                  className="btn btn-primary px-5 py-3"
                >
                  {inUse ? 'In use' : 'Use'}
                </button>
              ) : pick.tier === 'premium' ? (
                <button type="button" onClick={() => { location.hash = '/premium'; }} className="btn px-4 py-3 bg-red text-white">
                  <Crown size={15} /> Get Premium
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || !state || state.coins < pick.price}
                  onClick={() => void act(() => api.buyIcon(pick.id))}
                  className="btn btn-accent px-4 py-3"
                >
                  Buy · <Coins n={pick.price} />
                </button>
              )}
            </div>
          ) : (
            <p className="text-center text-sm text-muted">Tap an icon to see it.</p>
          )}
          {pick && !canUse && pick.tier !== 'premium' && state && state.coins < pick.price && (
            <p className="mt-2 text-xs text-muted">You have {state.coins} coins. Win a duel for 3 coins, lose one for 1.</p>
          )}
          {error && <p className="mt-2 text-sm font-medium text-red">{error}</p>}
          {me.user.avatar && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(() => api.clearIcon(), () => { setChosen(null); onChange(null); })}
              className="mt-3 w-full text-center text-xs text-muted underline-offset-2 hover:underline"
            >
              Use my letter instead
            </button>
          )}
        </footer>
        </>
        )}
      </div>
    </div>
  );
}

const PASSWORD_ERRORS: Record<string, string> = {
  bad_credentials: 'Your current password is wrong.',
  weak_password: 'The new password needs at least 6 characters.',
  same_password: 'The new password is the same as the old one.',
  not_registered: 'Create an account first.',
  rate_limited: 'Too many tries. Wait a few minutes.',
};

const inputCls =
  'w-full rounded-2xl border border-line bg-surface px-4 py-3 text-base font-medium outline-none transition placeholder:text-muted/50 focus:border-cyan focus:ring-4 focus:ring-cyan-soft';

/** Change password: current + new (twice). Other devices are signed out afterwards. */
export function PasswordCard({ onChanged }: { onChanged: (me: Me) => void }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (next !== again) return setError('The two new passwords don’t match.');
    setBusy(true);
    try {
      const { token, ...m } = await api.changePassword(current, next);
      setToken(token);
      updateSocketToken(token);
      setCurrent('');
      setNext('');
      setAgain('');
      setDone(true);
      setOpen(false);
      onChanged(m);
    } catch (err) {
      setError(PASSWORD_ERRORS[err instanceof ApiError ? err.code : ''] ?? 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div className="card flex items-center gap-3 px-4 py-3">
        <KeyRound size={18} className="text-muted" />
        <span className="flex-1 text-sm">{done ? 'Password changed. Other devices were signed out.' : 'Password'}</span>
        <button type="button" onClick={() => { setOpen(true); setDone(false); }} className="btn btn-secondary px-3.5 py-2 text-sm">
          Change
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <div className="flex items-center gap-2 font-semibold"><KeyRound size={18} /> Change password</div>
      <input type="password" autoComplete="current-password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputCls} />
      <input type="password" autoComplete="new-password" placeholder="New password (at least 6 characters)" value={next} onChange={(e) => setNext(e.target.value)} className={inputCls} />
      <input type="password" autoComplete="new-password" placeholder="New password again" value={again} onChange={(e) => setAgain(e.target.value)} className={inputCls} />
      {error && <p className="text-sm font-medium text-red animate-shake">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => { setOpen(false); setError(null); }} className="btn btn-secondary py-3">Cancel</button>
        <button type="submit" disabled={busy || !current || next.length < 6 || !again} className="btn btn-primary py-3">
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
      <p className="text-xs text-muted">You stay logged in here. Other phones and computers will need the new password.</p>
    </form>
  );
}

/** Avatar borders: two free, the rest with Premium. */
function FramePicker({ me, onFrame }: { me: Me; onFrame?: (frame: string | null) => void }) {
  const [current, setCurrent] = useState<string>(me.user.frame ?? 'none');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choose = async (id: string, locked: boolean) => {
    if (locked) {
      location.hash = '/premium';
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const m = await api.setFrame(id);
      setCurrent(m.user.frame ?? 'none');
      onFrame?.(m.user.frame ?? null);
    } catch {
      setError('Couldn’t change the border.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mt-6">
      <h3 className="label mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5" style={{ color: '#d94a55' }}>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: 'linear-gradient(135deg, #15788c, #00b9be, #ff6973)' }} />
          Borders
        </span>
        {!me.user.premium && <span className="flex items-center gap-1 text-xs text-muted"><Crown size={12} /> 8 with Premium</span>}
      </h3>
      <div className="grid grid-cols-5 gap-2.5">
        {FRAMES.map((fr) => {
          const locked = fr.premium && !me.user.premium;
          const sel = current === fr.id;
          return (
            <button
              key={fr.id}
              type="button"
              disabled={busy}
              onClick={() => void choose(fr.id, locked)}
              className={`relative flex flex-col items-center gap-1 rounded-2xl p-1.5 transition ${sel ? 'bg-surface ring-2 ring-teal' : 'hover:bg-surface'}`}
              title={fr.name}
            >
              <Avatar name={me.user.nickname} icon={me.user.avatar} frame={fr.id === 'none' ? null : fr.id} ring="#15788c" size={38} />
              <span className="max-w-full truncate text-[10px] font-medium text-muted">{fr.name}</span>
              {locked && (
                <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-surface text-muted shadow-sm">
                  <Lock size={11} strokeWidth={2.6} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {error && <p className="mt-2 text-sm font-medium text-red">{error}</p>}
    </section>
  );
}

/** Premium: the page background behind the whole site. Free players see them locked. */
function BackgroundPicker({ me, onBackground }: { me: Me; onBackground?: (me: Me) => void }) {
  const [current, setCurrent] = useState<string>(me.user.bg ?? 'default');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const premium = !!me.user.premium;
  const choose = async (id: string, locked: boolean) => {
    if (locked) {
      location.hash = '/premium';
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const m = await api.setBackground(id);
      setCurrent(m.user.bg ?? 'default');
      onBackground?.(m);
    } catch {
      setError('Couldn’t change the background.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex-1 overflow-y-auto px-5 pb-6">
      <p className="mt-4 text-sm text-muted">
        {premium ? 'Pick the background behind the whole game.' : 'Backgrounds come with Premium.'}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {BACKGROUNDS.map((b) => {
          const locked = b.premium && !premium;
          const sel = current === b.id;
          return (
            <button
              key={b.id}
              type="button"
              disabled={busy}
              onClick={() => void choose(b.id, locked)}
              className={`relative flex flex-col items-center gap-1.5 rounded-2xl p-1.5 transition ${sel ? 'bg-surface ring-2 ring-teal' : 'hover:bg-surface'}`}
              title={b.name}
            >
              <span className="block aspect-[4/3] w-full rounded-xl border border-line" style={{ background: b.css }} />
              <span className="max-w-full truncate text-xs font-semibold">{b.name}</span>
              {locked && (
                <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-surface text-muted shadow-sm">
                  <Lock size={11} strokeWidth={2.6} />
                </span>
              )}
              {sel && (
                <span className="absolute left-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-teal text-cream shadow-sm">
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {!premium && (
        <button type="button" onClick={() => { location.hash = '/premium'; }} className="btn mt-5 w-full bg-red py-3 text-white">
          <Crown size={15} /> Get Premium
        </button>
      )}
      {error && <p className="mt-2 text-sm font-medium text-red">{error}</p>}
    </div>
  );
}
