import { useCallback, useEffect, useState } from 'react';
import { getToken } from './api';
import type { DomainId } from './domains';

export interface DailyRow { rank: number; name: string; score: number; won: boolean; premium: boolean; colors?: string[] | null; frame: string | null; avatar: string | null; you: boolean }

export interface DailyState {
  day: string;
  domains: DomainId[];
  resetsAt: number;
  played: { score: number; won: boolean; finished: boolean; rank: number | null; /** spoiler-free answers: g right, y some points, x nothing */ grid?: { domain: string; cells: string }[] | null } | null;
  streak: { current: number; best: number; playedToday: boolean; toReward?: number };
  players: number;
  leaderboard: DailyRow[];
  you: DailyRow | null;
}

export async function fetchDaily(): Promise<DailyState> {
  const token = getToken();
  const res = await fetch('/api/daily', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error('daily');
  return res.json();
}

/** Today's challenge; refetches on demand (e.g. after playing). */
export function useDaily() {
  const [daily, setDaily] = useState<DailyState | null>(null);
  const reload = useCallback(() => {
    fetchDaily().then(setDaily).catch(() => {});
  }, []);
  useEffect(() => {
    reload();
    const t = setInterval(reload, 60_000);
    return () => clearInterval(t);
  }, [reload]);
  return { daily, reload };
}

/** "5h 12m" until the next challenge. */
export function untilReset(at: number, now = Date.now()): string {
  const ms = Math.max(0, at - now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
