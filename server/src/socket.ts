import type http from 'node:http';
import { Server, type Socket } from 'socket.io';
import { authenticate } from './auth';
import { touchLastSeen, type User } from './db';
import { clientIp, recordVisit } from './visitors';
import { GameServer } from './game';
import { capture, posthogEnabled } from './analytics';

let online = () => 0;
let onlineIds = (): number[] => [];
let live: (() => ReturnType<GameServer['liveState']>) | null = null;
/** Players with at least one open tab right now. */
export const onlineCount = () => online();
/** Their user ids. */
export const onlineUserIds = () => onlineIds();
/** Duels, queue and what each online player is doing (null before the server starts). */
export const liveGameState = () => live?.() ?? null;

/** Players online, sampled every minute for the last 24 h (in memory: resets on deploy). */
const history: { t: number; n: number }[] = [];
export const onlineHistory = () => history;

/** Who is connected right now, by IP: distinct people and their countries. */
let visitorsNow = (): { people: number; countries: Record<string, number>; hashes: Set<string> } => ({ people: 0, countries: {}, hashes: new Set() });
export const liveVisitors = () => visitorsNow();

export function attachSockets(server: http.Server) {
  const io = new Server(server, { cors: { origin: '*' }, // Phones on mobile data lag now and then: don't drop them after 5 s of silence.
    pingInterval: 10_000, pingTimeout: 20_000, perMessageDeflate: false });
  const game = new GameServer(io);

  /**
   * All open sockets per user. Several tabs of the same account may be connected (e.g. a tab that is
   * about to switch to another nickname); only the tab that presses "Play" keeps playing — the
   * others are told the account is in use elsewhere and disconnected.
   */
  const sockets = new Map<number, Set<Socket>>();
  online = () => sockets.size;
  const seen = new Map<Socket, { ipHash: string; country: string }>();
  visitorsNow = () => {
    const people = new Map<string, string>();
    for (const v of seen.values()) people.set(v.ipHash, v.country);
    const countries: Record<string, number> = {};
    for (const c of people.values()) countries[c] = (countries[c] ?? 0) + 1;
    return { people: people.size, countries, hashes: new Set(people.keys()) };
  };
  onlineIds = () => [...sockets.keys()];
  live = () => game.liveState();
  const sample = () => {
    history.push({ t: Date.now(), n: sockets.size });
    while (history.length > 24 * 60) history.shift();
  };
  sample();
  setInterval(sample, 60_000).unref();
  // Concurrent players over time (a chart of "players online" in PostHog).
  if (posthogEnabled()) {
    setInterval(() => capture('server', 'players_online', { online: sockets.size, $process_person_profile: false }), 5 * 60_000).unref();
  }

  io.use((socket, next) => {
    const user = authenticate(socket.handshake.auth?.token);
    if (!user) return next(new Error('unauthorized'));
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user: User = socket.data.user;
    let set = sockets.get(user.id);
    if (!set) sockets.set(user.id, (set = new Set()));
    set.add(socket);
    socket.join(`user:${user.id}`);
    touchLastSeen(user.id);
    try {
      seen.set(socket, recordVisit(clientIp(socket.handshake.headers, socket.handshake.address)));
    } catch {
      /* stats must never break a connection */
    }

    // No duel on the server → tell this tab, so it drops any stale duel screen (e.g. after a restart).
    if (!game.onConnect(user)) socket.emit('duel:none');

    /** Only the tab that starts something keeps playing; the account's other tabs are closed. */
    const takeOver = () => {
      for (const other of sockets.get(user.id) ?? []) {
        if (other.id === socket.id) continue;
        other.emit('session:replaced');
        other.disconnect(true);
      }
    };
    socket.on('queue:join', (payload) => {
      takeOver();
      game.joinQueue(user, payload?.ban);
    });
    socket.on('room:create', () => {
      takeOver();
      game.createRoom(user);
    });
    socket.on('room:join', (payload) => {
      takeOver();
      game.joinRoom(user, payload?.code);
    });
    socket.on('daily:start', () => game.daily(user));
    socket.on('challenge:play', (payload) => {
      takeOver();
      game.challenge(user, payload?.code);
    });
    socket.on('challenge:new', () => {
      takeOver();
      game.newChallenge(user);
    });
    socket.on('practice:start', (payload) => {
      takeOver();
      game.practice(user, payload?.domain);
    });
    socket.on('room:rematch', () => game.rematch(user));
    socket.on('room:leave', () => game.leaveRoom(user));
    socket.on('room:settings', (payload) => game.roomSettings(user, payload));
    socket.on('queue:leave', () => game.leaveQueue(user));
    socket.on('round:answer', (payload) => game.answer(user, payload));
    socket.on('round:hint', (payload) => game.hint(user, payload));
    socket.on('duel:forfeit', () => game.forfeit(user));

    socket.on('disconnect', () => {
      seen.delete(socket);
      const s = sockets.get(user.id);
      s?.delete(socket);
      if (s && s.size > 0) return; // another tab of this user is still here
      sockets.delete(user.id);
      game.onDisconnect(user);
    });
  });

  return io;
}
