import { beforeAll, describe, expect, it } from 'vitest';

// In-memory database: must be set before db.ts is imported.
process.env.DB_PATH = ':memory:';
let auth: typeof import('../src/auth');
let dbm: typeof import('../src/db');

beforeAll(async () => {
  dbm = await import('../src/db');
  auth = await import('../src/auth');
});

function player(name: string, rating: number) {
  const g = auth.createGuest();
  const r = auth.register(name, 'secret123', g);
  if (!r.ok) throw new Error('register failed');
  dbm.saveRating({ ...dbm.getRating(g.id, 'general'), rating, games: 3, wins: 3 });
  return g.id;
}

describe('country leaderboard', () => {
  it('fills the country from the IP once and never overwrites it', () => {
    const id = player('Ana_ro', 1700);
    dbm.fillUserCountry(id, 'RO');
    dbm.fillUserCountry(id, 'DE');
    expect(dbm.getUserById(id)!.country).toBe('RO');
    dbm.fillUserCountry(player('Unknown_1', 1500), '??');
    expect(dbm.getUserById(id)!.country).toBe('RO');
  });

  it('lists and ranks only the players of one country', () => {
    const ro2 = player('Bogdan_ro', 1600);
    const de = player('Hans_de', 1900);
    dbm.fillUserCountry(ro2, 'RO');
    dbm.fillUserCountry(de, 'DE');
    const ro = dbm.getLeaderboard('general', 100, 'RO').map((r) => r.nickname);
    expect(ro).toEqual(['Ana_ro', 'Bogdan_ro']);
    expect(dbm.getLeaderboard('general', 100, 'DE').map((r) => r.nickname)).toEqual(['Hans_de']);
    expect(dbm.getLeaderboard('general', 100).length).toBeGreaterThanOrEqual(4);
    expect(dbm.getRank('general', 1600, 'RO')).toBe(2);
    expect(dbm.getRank('general', 1600)).toBeGreaterThan(2);
  });

  it('lets the player change it in Profile', () => {
    const id = player('Mover_1', 1650);
    dbm.fillUserCountry(id, 'RO');
    dbm.setUserCountry(id, 'ES');
    expect(dbm.getUserById(id)!.country).toBe('ES');
    expect(dbm.getLeaderboard('general', 100, 'ES').map((r) => r.nickname)).toEqual(['Mover_1']);
  });
});
