import { useEffect, useState } from 'react';
import { api, type PublicConfig } from './api';

/** Public server settings (Premium price, ads), fetched once per page load. */
let cached: PublicConfig | null = null;
let pending: Promise<PublicConfig> | null = null;

export function loadConfig(): Promise<PublicConfig> {
  if (cached) return Promise.resolve(cached);
  pending ??= api.config().then((c) => (cached = c)).catch(() => {
    pending = null;
    return { premium: { price: '$6.99', enabled: false, freeDailyDuels: 5 }, ads: null };
  });
  return pending;
}

export function useConfig(): PublicConfig | null {
  const [c, setC] = useState<PublicConfig | null>(cached);
  useEffect(() => {
    if (!cached) void loadConfig().then(setC);
  }, []);
  return c;
}

/** "in 5 h 12 min" until a timestamp. */
export function untilText(t: number): string {
  const min = Math.max(1, Math.round((t - Date.now()) / 60_000));
  const h = Math.floor(min / 60);
  return h > 0 ? `${h} h ${min % 60} min` : `${min} min`;
}
