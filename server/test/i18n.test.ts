import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SERVER_ROOT } from '../src/paths';

const DIR = path.resolve(SERVER_ROOT, '..', 'client', 'public', 'i18n');
const LANGS = ['es', 'pt', 'fr', 'de', 'it', 'ro', 'pl', 'tr'];

describe('translations', () => {
  for (const l of LANGS) {
    it(`${l}: menus, game names, countries and most questions are translated`, () => {
      const d = JSON.parse(fs.readFileSync(path.join(DIR, `${l}.json`), 'utf8')) as { exact: Record<string, string>; patterns: [string, string][] };
      for (const k of ['Play', 'Lock in', 'Forfeit', 'Leaderboard', 'Flags', 'Vehicles', 'Photo year', 'Round # of #', 'Germany', 'When was this photo taken?']) {
        expect(d.exact[k], `${l}: ${k}`).toBeTruthy();
      }
      expect(Object.keys(d.exact).length).toBeGreaterThan(6000);
      for (const [from, to] of d.patterns) {
        // a pattern keeps its markers
        expect((to.match(/\{x\}/g) ?? []).length, from).toBe((from.match(/\{x\}/g) ?? []).length);
        expect((to.match(/#/g) ?? []).length, from).toBe((from.match(/#/g) ?? []).length);
      }
      // a translation never loses a number of the original
      for (const [k, v] of Object.entries(d.exact)) {
        const nums = (s: string) => (s.match(/\d+/g) ?? []).sort().join(',');
        if (!k.includes('#')) expect(nums(v), k).toBe(nums(k));
      }
    });
  }
});
