/**
 * Visitors counted by IP for /admin: how many different people (distinct IPs), how many visits
 * (every connection, reconnects included) and which countries they come from.
 * The IP itself is never stored: only a salted hash and the country (offline GeoLite2 lookup).
 */
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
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
