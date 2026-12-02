import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, BarChart3, Ban, Check, Crown, Infinity as InfinityIcon, Lock, PartyPopper, Sparkles, UserRound, Wallpaper } from 'lucide-react';
import { BACKGROUNDS } from '../../../server/src/premium';
import { api, ApiError, type Me } from '../lib/api';
import { useConfig } from '../lib/config';
import { track } from '../lib/analytics';
import { Avatar } from '../components/ui';
import { FloatingShapes } from '../components/Fun';
import { PlayerName } from '../components/Frame';

const CHARS = ['char-fox', 'char-robot', 'char-ninja', 'char-astro', 'char-dragon', 'char-alien'];
const FRAMES = ['gold', 'ocean', 'flame', 'sparkle'];

const PERKS = [
  { icon: InfinityIcon, title: 'Unlimited duels', text: 'Play ranked 1v1 as much as you want. Free accounts get 5 a day.' },
  { icon: UserRound, title: '20 characters', text: 'Fox, Robot, Ninja, Genius, Witch, Gym bro and more, only for Premium.' },
  { icon: Sparkles, title: '8 animated borders', text: 'Gold, Ocean spin, Flame, Sparkles… around your avatar in every duel.' },
  {
    icon: Wallpaper,
    title: `${BACKGROUNDS.filter((b) => b.premium).length} backgrounds`,
    text: 'Change the background behind the whole site: Space, Desert night with comets, Northern lights, Cozy cabin and more.',
  },
  { icon: Crown, title: 'PRO name', text: 'A PRO badge and a name in colours you pick (up to 3, as a gradient) that opponents and the leaderboard see.' },
  { icon: PartyPopper, title: 'Victory effects', text: 'A bigger celebration every time you win.' },
  { icon: BarChart3, title: 'Detailed stats', text: 'Win rate and record for every game in your profile.' },
  { icon: Ban, title: 'No ads', text: 'The site stays completely ad-free for you.' },
];

export function PremiumScreen({ me, onBack, onSignup }: { me: Me; onBack: () => void; onSignup: () => void }) {
  const cfg = useConfig();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const premium = !!me.user.premium;
  const price = cfg?.premium.price ?? '$6.99';
  const enabled = cfg?.premium.enabled ?? false;
  // Back from the payment page, waiting for Lemon Squeezy's confirmation.
  const activating = !premium && new URLSearchParams(location.search).get('premium') === 'thanks';

  async function buy() {
    if (me.user.guest) return onSignup();
    setBusy(true);
    setError(null);
    track('premium_checkout_click');
    try {
      const { url } = await api.checkout();
      window.location.href = url;
    } catch (e) {
      setBusy(false);
      setError(e instanceof ApiError && e.code === 'not_configured' ? 'Payments open very soon.' : 'Could not open the payment page. Try again.');
    }
  }

  return (
    <div className="relative min-h-full w-full">
      <FloatingShapes />
      <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col gap-5 px-4 pb-10 pt-4 safe-bottom sm:px-6 lg:max-w-3xl">
        <header className="flex items-center gap-2">
          <button onClick={onBack} className="btn btn-secondary h-10 w-10 rounded-full p-0" aria-label="Back"><ArrowLeft size={18} /></button>
          <span className="font-display text-xl font-bold">Premium</span>
        </header>

        {/* hero: your avatar cycling through what you unlock */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-[2rem] bg-slate p-6 text-cream lg:p-8"
        >
          <div className="flex flex-wrap items-center gap-3">
            {CHARS.map((c, i) => (
              <motion.span key={c} initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.1 + i * 0.07, type: 'spring', stiffness: 260, damping: 16 }}>
                <Avatar name={me.user.nickname} icon={c} frame={FRAMES[i % FRAMES.length]} size={i === 0 ? 56 : 44} />
              </motion.span>
            ))}
          </div>
          <h1 className="mt-5 font-display text-4xl font-bold leading-tight tracking-tight lg:text-5xl">
            Play without limits.
          </h1>
          <p className="mt-2 max-w-md text-sm opacity-80">
            One payment of <b className="text-cream">{price}</b>, yours forever. No subscription.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-cream/10 px-3 py-1.5 text-sm">
            <PlayerName name={me.user.nickname} premium colors={me.user.colors} onDark className="font-bold" />
            <span className="opacity-70">is how others will see you</span>
          </div>
        </motion.div>

        <ul className="grid gap-2.5 sm:grid-cols-2">
          {PERKS.map((p, i) => (
            <motion.li
              key={p.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.05 }}
              className="flex items-start gap-3 rounded-3xl bg-surface/85 p-4 shadow-[0_10px_30px_-20px_rgb(70_66_94/0.5)]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-cyan-soft text-teal"><p.icon size={19} /></span>
              <span>
                <span className="block text-sm font-bold">{p.title}</span>
                <span className="block text-xs text-muted">{p.text}</span>
              </span>
            </motion.li>
          ))}
        </ul>

        <div className="sticky bottom-3 z-10 mt-auto">
          {activating ? (
            <div className="flex items-center justify-center gap-2 rounded-3xl bg-slate px-5 py-4 font-bold text-cream">
              <Sparkles size={20} className="animate-pulse" /> Payment received, activating your Premium…
            </div>
          ) : premium ? (
            <div className="flex items-center justify-center gap-2 rounded-3xl bg-teal px-5 py-4 font-bold text-cream">
              <Check size={20} /> You have Premium. Thank you!
            </div>
          ) : (
            <motion.button
              onClick={buy}
              disabled={busy || (!enabled && !me.user.guest)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className="w-full rounded-3xl bg-red px-5 py-4 text-center font-display text-xl font-bold text-white shadow-[0_14px_30px_-14px_#ff6973] disabled:opacity-60"
            >
              {busy ? 'Opening the payment page…' : me.user.guest ? 'Create a free account to buy' : enabled ? `Get Premium · ${price}` : 'Coming very soon'}
            </motion.button>
          )}
          {error && <p className="mt-2 text-center text-sm font-medium text-red">{error}</p>}
          {!premium && (
            <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
              <Lock size={12} /> Secure payment by Stripe. Card, Apple Pay, Google Pay.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
