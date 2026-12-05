import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { api, type ProfileResponse } from '../lib/api';
import { Avatar, LeagueBadge } from './ui';
import { PlayerName } from './Frame';
import { FlagImage } from './Flag';
import { countryName } from '../lib/countries';
import { DetailedStats, RecentDuels, StatGrid, TopicRatings } from '../screens/ProfileScreen';

/**
 * Another player's profile, opened from the leaderboard or the end of a duel: the same stats
 * their own Profile page shows. Detailed stats are open to Premium viewers, whatever the other player has.
 */
export function PlayerProfileSheet({ userId, viewerPremium, onClose }: { userId: number; viewerPremium: boolean; onClose: () => void }) {
  const [p, setP] = useState<ProfileResponse | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    api.profile(userId).then((r) => alive && setP(r)).catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [userId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // portalled: a parent with a transform (the result screen's animations) would trap a fixed overlay
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full max-w-md flex-col rounded-t-3xl bg-bg text-text shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={p ? `${p.user.nickname}’s profile` : 'Player profile'}
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-3 sm:px-5">
          <span className="flex-1 font-display text-lg font-bold">Profile</span>
          <button type="button" onClick={onClose} className="btn btn-ghost h-9 w-9 shrink-0 p-0" aria-label="Close"><X size={18} /></button>
        </header>
        <div className="overflow-y-auto px-4 pb-6 sm:px-5">
          {error && <p className="py-10 text-center text-sm text-muted">This profile isn’t available.</p>}
          {!p && !error && <p className="py-10 text-center text-sm text-muted">Loading…</p>}
          {p && (
            <>
              <section className="card mt-4 p-5">
                <div className="flex items-center gap-4">
                  <Avatar name={p.user.nickname} icon={p.user.avatar} frame={p.user.frame} size={64} />
                  <div className="min-w-0">
                    <PlayerName name={p.user.nickname} premium={p.user.premium} colors={p.user.colors} className="truncate text-xl font-semibold" />
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-muted">
                      <LeagueBadge league={p.league.id} />
                      {p.rank ? <span>#{p.rank} overall</span> : null}
                      {p.user.country && (
                        <span className="inline-flex items-center gap-1">
                          <FlagImage flag={p.user.country} alt="" className="h-3.5 w-auto rounded-[3px]" />
                          {countryName(p.user.country)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <StatGrid data={p} />
              </section>
              <DetailedStats data={p} premium={viewerPremium} mine={false} />
              <TopicRatings data={p} />
              <RecentDuels recent={p.recent} error={false} empty="No duels yet." />
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
