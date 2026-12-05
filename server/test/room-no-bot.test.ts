import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// In-memory database: must be set before db.ts is imported.
process.env.DB_PATH = ':memory:';
let gameMod: typeof import('../src/game');
let auth: typeof import('../src/auth');

beforeAll(async () => {
  gameMod = await import('../src/game');
  auth = await import('../src/auth');
});

describe('private rooms never get a bot', () => {
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    vi.useFakeTimers();
    const sent: { room: string; event: string; data: any }[] = [];
    const io = { to: (room: string) => ({ emit: (event: string, data: any) => sent.push({ room, event, data }) }) };
    return { sent, game: new gameMod.GameServer(io as never) };
  };
  const found = (sent: { room: string; event: string }[], id: number) => sent.some((s) => s.room === 'user:' + id && s.event === 'duel:found');

  it('a host waiting for a friend stays in the room, with no bot, however long the friend takes', () => {
    const { sent, game } = setup();
    const host = auth.createGuest();
    game.createRoom(host);
    // even if a stray "Play" reaches the server while the room is open
    game.joinQueue(host);
    vi.advanceTimersByTime(60_000);
    expect(found(sent, host.id)).toBe(false);
    expect(game.rooms.roomOf(host.id)).toBeTruthy();
    expect(sent.some((s) => s.room === 'user:' + host.id && s.event === 'queue:left')).toBe(true);
  });

  it('opening a room while searching cancels the search: no bot afterwards', () => {
    const { sent, game } = setup();
    const host = auth.createGuest();
    game.joinQueue(host);
    vi.advanceTimersByTime(500);
    game.createRoom(host);
    vi.advanceTimersByTime(60_000);
    expect(found(sent, host.id)).toBe(false);
  });

  it('the friend joins late: the duel is the two of them', () => {
    const { sent, game } = setup();
    const host = auth.createGuest();
    const friend = auth.createGuest();
    game.createRoom(host);
    vi.advanceTimersByTime(30_000);
    const code = game.rooms.roomOf(host.id)!.code;
    game.joinRoom(friend, code);
    const f = sent.find((s) => s.room === 'user:' + host.id && s.event === 'duel:found');
    expect(f?.data.opponent.name).toBe(friend.nickname);
  });

  it('after leaving the room, Play works as usual', () => {
    const { sent, game } = setup();
    const p = auth.createGuest();
    game.createRoom(p);
    game.leaveRoom(p);
    game.joinQueue(p);
    vi.advanceTimersByTime(20_000);
    expect(found(sent, p.id)).toBe(true);
  });
});
