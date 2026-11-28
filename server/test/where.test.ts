import { describe, expect, it } from 'vitest';
import { createRng } from '../src/rng';
import { whereMode, wherePhotos, WHERE_ITEMS } from '../src/modes/where';
import { loadCountries } from '../src/modes/flags';

describe('guess the country', () => {
  it('has up to 20 photos (2000 or later) for nearly every country', () => {
    const data = wherePhotos();
    const codes = loadCountries().map((c) => c.code);
    expect(codes.filter((c) => data[c]?.length).length).toBeGreaterThanOrEqual(190);
    expect(Object.values(data).filter((l) => l.length >= 20).length).toBeGreaterThanOrEqual(160);
    for (const list of Object.values(data)) {
      for (const p of list) {
        expect(p.year).toBeGreaterThanOrEqual(2000);
        expect(p.img.startsWith('https://upload.wikimedia.org/wikipedia/commons/thumb/')).toBe(true);
        expect(p.c.length).toBeGreaterThan(1);
      }
    }
  });

  it('rounds of 5 photos from 5 countries, 4 distinct options with the right one', () => {
    for (let s = 0; s < 200; s++) {
      const { items } = whereMode.generateRound(createRng(s));
      expect(items).toHaveLength(WHERE_ITEMS);
      expect(new Set(items.map((i) => i.code)).size).toBe(WHERE_ITEMS);
      for (const it of items) {
        expect(new Set(it.options).size).toBe(4);
        expect(it.options[it.answer]).toBe(loadCountries().find((c) => c.code === it.code)!.name);
      }
    }
  });

  it('never sends the country or the file name before answering', () => {
    const content = whereMode.generateRound(createRng(4));
    const pub = JSON.stringify(whereMode.publicItem(content, 0));
    expect(pub).not.toContain('wikimedia');
    expect(pub).not.toContain('"answer"');
    expect(pub).not.toContain(content.items[0].place);
  });
});
