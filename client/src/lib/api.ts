export type RatingTrack = 'general' | 'trivia' | 'chess' | 'flags' | 'cube' | 'split' | 'color' | 'golf' | 'timeline' | 'opinion' | 'year' | 'price' | 'followers' | 'globe' | 'photo' | 'vehicles' | 'where';

export interface TrackStats {
  rating: number;
  rd: number;
  wins: number;
  losses: number;
  draws: number;
  games: number;
}

export interface League {
  id: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legend';
  name: string;
  min: number;
}

export interface Me {
  user: { id: number; nickname: string; guest: boolean; avatar?: string | null; premium?: boolean; frame?: string | null; /** PRO name colours (1–3) */ colors?: string[] | null; /** Premium page background id (null = normal) */ bg?: string | null; /** ISO country code for the country leaderboard (from the IP, changeable) */ country?: string | null };
  ratings: Record<RatingTrack, TrackStats>;
  /** duels finished so far (the first ones skip the ban menu and the pop-ups) */
  duels?: number;
  league: League;
  /** Ranked duels today; limit null = Premium (unlimited). */
  daily?: { used: number; limit: number | null; resetsAt: number };
}

/** Public settings from the server: Premium price, ads. */
export interface PublicConfig {
  premium: { price: string; enabled: boolean; freeDailyDuels: number };
  ads: { client: string; slots: { home: string | null; result: string | null }; h5?: { test: boolean } | null } | null;
}

const TOKEN_KEY = 'duel.token';

/**
 * The token lives in localStorage (as requested), but each tab may override it in sessionStorage so
 * two tabs of the same browser can play as two different players ("Switch player").
 */
export function getToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string) {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* storage unavailable */
  }
}

/** Forget the identity for this tab only (other tabs keep theirs). */
export function forgetTabIdentity() {
  try {
    sessionStorage.setItem(TOKEN_KEY, '');
  } catch {
    /* ignore */
  }
}

/** Log out on this device. */
export function clearToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body?.error ?? 'error');
  return body as T;
}

export const api = {
  guest: () => request<Me & { token: string }>('/guest', { method: 'POST', body: '{}' }),
  register: (nickname: string, password: string) =>
    request<Me & { token: string; upgraded: boolean }>('/register', { method: 'POST', body: JSON.stringify({ nickname, password }) }),
  login: (nickname: string, password: string) =>
    request<Me & { token: string }>('/login', { method: 'POST', body: JSON.stringify({ nickname, password }) }),
  me: () => request<Me>('/me'),
  leaderboard: (track: RatingTrack, country?: string | null) =>
    request<LeaderboardResponse>(`/leaderboard/${track}${country ? `?country=${encodeURIComponent(country)}` : ''}`),
  countries: () => request<{ countries: { code: string; name: string }[] }>('/countries'),
  setCountry: (country: string) => request<Me>('/country', { method: 'POST', body: JSON.stringify({ country }) }),
  profile: (id: number | 'me') => request<ProfileResponse>(`/profile/${id}`),
  icons: () => request<IconState>('/icons'),
  buyIcon: (id: string) => request<IconState>(`/icons/${encodeURIComponent(id)}/buy`, { method: 'POST', body: '{}' }),
  selectIcon: (id: string) => request<IconState>(`/icons/${encodeURIComponent(id)}/select`, { method: 'POST', body: '{}' }),
  clearIcon: () => request<IconState>('/icons/selected', { method: 'DELETE' }),
  config: () => request<PublicConfig>('/config'),
  rewardDuel: () => request<{ ok: true; used: number }>('/ads/reward', { method: 'POST', body: '{}' }),
  checkout: () => request<{ url: string }>('/premium/checkout'),
  setFrame: (id: string) => request<Me>(`/frame/${encodeURIComponent(id)}`, { method: 'POST', body: '{}' }),
  setNameColors: (colors: string[] | null) => request<Me>('/name-colors', { method: 'POST', body: JSON.stringify({ colors }) }),
  setBackground: (id: string) => request<Me>(`/background/${encodeURIComponent(id)}`, { method: 'POST', body: '{}' }),
  challenge: (code: string) => request<ChallengeInfo>(`/challenge/${encodeURIComponent(code)}`),
  challengeInbox: () => request<{ items: ChallengeInboxItem[] }>('/challenges/inbox'),
  pushKey: () => request<{ key: string; subscribed: boolean }>('/push'),
  pushSubscribe: (subscription: PushSubscriptionJSON, lang: string, where: string) =>
    request<{ ok: true }>('/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription, lang, where }) }),
  challengeSeen: () => request<{ ok: true }>('/challenges/seen', { method: 'POST', body: '{}' }),
  changePassword: (current: string, next: string) =>
    request<Me & { token: string }>('/password', { method: 'POST', body: JSON.stringify({ current, next }) }),
};

/** Why a duel link can't be played (ok = it can). */
export type ChallengeStatus = 'ok' | 'not_found' | 'expired' | 'own' | 'played' | 'seen';

/** A friend's duel link, before playing it. */
export interface ChallengeInfo {
  status: ChallengeStatus;
  challenge: { code: string; by: string; domains: string[]; total: number; roundWins: number } | null;
}

/** Someone played your duel (result from your side). */
export interface ChallengeInboxItem {
  code: string;
  player: string;
  result: 'win' | 'loss' | 'draw';
  you: number;
  them: number;
  youRounds: number;
  themRounds: number;
  at: number;
}

/** Coins, icons the player may use (free ones included) and the one in use. */
export interface IconState {
  coins: number;
  owned: string[];
  selected: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  nickname: string;
  avatar?: string | null;
  premium?: boolean;
  colors?: string[] | null;
  frame?: string | null;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  games: number;
  league: League['id'];
}

export interface LeaderboardResponse {
  track: RatingTrack;
  country?: string | null;
  rows: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  guest: boolean;
}

export interface RecentDuel {
  id: number;
  createdAt: number;
  domains: string[];
  rounds: { domain: string; mine: number; theirs: number }[];
  forfeit: boolean;
  result: 'W' | 'L' | 'D';
  roundsWon: number;
  oppRoundsWon: number;
  totalScore: number;
  oppTotalScore: number;
  ratingBefore: number;
  ratingAfter: number;
  opponent: string;
  opponentAsync: boolean;
}

export interface ProfileResponse extends Me {
  recent: RecentDuel[];
  /** overall leaderboard position (other players' profiles) */
  rank?: number | null;
}
