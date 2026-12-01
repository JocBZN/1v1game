/**
 * Visitors counted by IP for /admin: how many different people (distinct IPs), how many visits
 * (every connection, reconnects included) and which countries they come from.
 * The IP itself is never stored: only a salted hash and the country (offline GeoLite2 lookup).
 */
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { geoBounds, geoCentroid, geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import { db } from './db';

const require = createRequire(import.meta.url);
const geoip = require('geoip-country') as { lookup(ip: string): { country: string } | null };

db.exec(`
CREATE TABLE IF NOT EXISTS visitors (
  ip_hash TEXT PRIMARY KEY,
  country TEXT NOT NULL,
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS visitor_days (
  day TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  country TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, ip_hash)
);
`);

for (const col of ['lat REAL', 'lon REAL']) {
  try {
    db.exec(`ALTER TABLE visitors ADD COLUMN ${col}`);
  } catch {
    /* already there */
  }
}

/** Country shapes by ISO alpha-2 (loaded on first use). */
let shapes: Map<string, GeoJSON.Feature> | null = null;
function countryShape(code: string): GeoJSON.Feature | undefined {
  if (!shapes) {
    const iso = require('i18n-iso-countries') as { numericToAlpha2(n: string): string | undefined };
    const topo = require('world-atlas/countries-50m.json') as Topology;
    const fc = feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection;
    shapes = new Map();
    for (const f of fc.features) {
      const a2 = iso.numericToAlpha2(String(f.id ?? ''));
      if (a2) shapes.set(a2, f);
    }
  }
  return shapes.get(code);
}

/**
 * Where to draw a person on the map: a random spot inside their country (we only know the
 * country, never the city), stable once stored.
 */
export function spotIn(code: string, rnd = Math.random): [number, number] | null {
  const f = countryShape(code);
  if (!f) return null;
  const [[w, sth], [e, n]] = geoBounds(f);
  const east = e < w ? e + 360 : e;
  for (let i = 0; i < 300; i++) {
    const lon = w + rnd() * (east - w);
    const p: [number, number] = [lon > 180 ? lon - 360 : lon, sth + rnd() * (n - sth)];
    if (geoContains(f, p)) return p;
  }
  return geoCentroid(f) as [number, number];
}

const setSpot = db.prepare('UPDATE visitors SET lon = ?, lat = ? WHERE ip_hash = ?');
/** Gives every visitor without a map spot one (cheap: only new rows). */
export function fillSpots() {
  const rows = db.prepare("SELECT ip_hash, country FROM visitors WHERE lat IS NULL AND country <> '??' LIMIT 5000").all() as { ip_hash: string; country: string }[];
  for (const r of rows) {
    const p = spotIn(r.country);
    if (p) setSpot.run(p[0], p[1], r.ip_hash);
  }
}

const SALT = process.env.IP_SALT ?? process.env.JWT_SECRET ?? '1v1game-visitors';

/** Day key in Romania time (YYYY-MM-DD). */
export const roDay = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' });

/** The visitor's IP behind Railway's proxy. */
export function clientIp(headers: Record<string, string | string[] | undefined>, fallback = ''): string {
  const xff = headers['x-forwarded-for'];
  const first = (Array.isArray(xff) ? xff[0] : xff)?.split(',')[0]?.trim();
  return (first || fallback).replace(/^::ffff:/, '');
}

export function countryOf(ip: string): string {
  try {
    return geoip.lookup(ip)?.country ?? '??';
  } catch {
    return '??';
  }
}

const hashIp = (ip: string) => crypto.createHash('sha256').update(SALT + ip).digest('hex').slice(0, 32);

const upsertVisitor = db.prepare(`
  INSERT INTO visitors (ip_hash, country, first_seen, last_seen, visits) VALUES (?, ?, ?, ?, 1)
  ON CONFLICT(ip_hash) DO UPDATE SET last_seen = excluded.last_seen, country = excluded.country, visits = visits + 1`);
const upsertDay = db.prepare(`
  INSERT INTO visitor_days (day, ip_hash, country, visits) VALUES (?, ?, ?, 1)
  ON CONFLICT(day, ip_hash) DO UPDATE SET visits = visits + 1`);

/** Counts one visit (a socket connection) and returns who it was. */
export function recordVisit(ip: string, now = Date.now()): { ipHash: string; country: string } {
  const ipHash = hashIp(ip || 'unknown');
  const country = countryOf(ip);
  upsertVisitor.run(ipHash, country, now, now);
  upsertDay.run(roDay(now), ipHash, country);
  return { ipHash, country };
}
