/**
 * Lists every piece of game content shown to players (questions, options, notes), for translation.
 * Output: JSON { content: string[], countries: { [english name]: ISO code } }.
 * Run: npx tsx scripts/i18n-collect.ts > content.json
 */
import fs from 'node:fs';
import { dataFile } from '../src/paths';
import { opinionQuestions, followerQuestions, yearQuestions, priceQuestions } from '../src/modes/estimate-data';
import { EVENTS } from '../src/modes/timeline';
import { vehicleData } from '../src/modes/vehicles';
import { loadCountries } from '../src/modes/flags';

const out = new Set<string>();
const add = (s: unknown) => {
  if (typeof s === 'string' && /[a-z]{2}/i.test(s)) out.add(s.trim());
};
for (const q of JSON.parse(fs.readFileSync(dataFile('questions.json'), 'utf8')) as { q: string; correct: string; wrong: string[] }[]) {
  add(q.q);
  add(q.correct);
  q.wrong.forEach(add);
}
for (const q of [...opinionQuestions(), ...followerQuestions(), ...yearQuestions(), ...priceQuestions()]) {
  add(q.q);
  add(q.note);
}
for (const e of EVENTS) add(e.label);
const v = vehicleData();
for (const r of v.items) if (r.k === 'type') add(r.l);
for (const p of v.prices) {
  add(p.q);
  add(p.n);
}
const countries: Record<string, string> = {};
for (const c of loadCountries()) countries[c.name] = c.code;
// Country names are translated from their ISO code (CLDR), not by machine translation.
for (const n of Object.keys(countries)) out.delete(n);
process.stdout.write(JSON.stringify({ content: [...out], countries }));
