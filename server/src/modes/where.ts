/**
 * "Guess the country": a photo taken somewhere in the world (2000 or later), and 4 countries to pick from.
 *
 * Data (server/data/where-photos.json): for every country, up to 24 photos of its towns, streets,
 * buildings and landscapes. Each comes from a Wikidata place with that country (P17) and its own
 * photo (P18), and the Commons file was checked: dated 2000 or later, free licence, author named.
 * The photo is served through /api/photo so its file name (usually the place's name) stays hidden.
 */
import fs from 'node:fs';
import { dataFile } from '../paths';
import { imagePath, onImageLookup, prefetchImages } from '../images';
import { simulateChoiceBot, validateChoice, type ChoiceItem } from './choice';
import { loadCountries, type Country } from './flags';
import { choiceHint } from './hints';
import { sumScore, type GameMode, type RoundContent } from './types';

interface Photo {
  img: string;
  /** what the photo shows, e.g. "Bran Castle" */
  place: string;
  year: number;
  /** credit: author · licence */
  c: string;
  /** Commons file page */
  u: string;
}

export interface WhereItem extends ChoiceItem {
  code: string;
  img: string;
  place: string;
  credit: { text: string; url: string };
}
export type WhereContent = RoundContent<WhereItem>;

export const WHERE_ITEMS = 5;
export const WHERE_ITEM_MS = 30_000;
const FEEDBACK_MS = 2_200;
const RARE_PER_ROUND = 2;
/** Well-known countries are easier. */
const EASY = new Set(['RO', 'FR', 'DE', 'IT', 'ES', 'GB', 'US', 'JP', 'CN', 'BR', 'GR', 'TR', 'EG', 'IN', 'AU', 'RU', 'MX', 'CA', 'NL', 'CH']);

let data: Record<string, Photo[]> | null = null;
export function wherePhotos(): Record<string, Photo[]> {
  if (!data) {
    data = (JSON.parse(fs.readFileSync(dataFile('where-photos.json'), 'utf8')) as { countries: Record<string, Photo[]> }).countries;
    for (const list of Object.values(data)) for (const p of list) imagePath(p.img);
  }
  return data;
}
onImageLookup(wherePhotos);

export const whereMode: GameMode<WhereContent> = {
  id: 'where',
  name: 'Guess the country',
  itemTimeLimit: WHERE_ITEM_MS,
  feedbackDelay: FEEDBACK_MS,
  timeLimit: WHERE_ITEMS * (WHERE_ITEM_MS + FEEDBACK_MS) + 1_000,

  generateRound(rng) {
    const photos = wherePhotos();
    const all = loadCountries().filter((c) => photos[c.code]?.length);
    // A few lesser-known countries per round, the rest well-known enough to be fair.
    const rare = rng.int(0, RARE_PER_ROUND);
    const picks: Country[] = rng.shuffle([
      ...rng.shuffle(all.filter((c) => c.rare)).slice(0, rare),
      ...rng.shuffle(all.filter((c) => !c.rare)).slice(0, WHERE_ITEMS - rare),
    ]);
    const items = picks.map((c): WhereItem => {
      const p = rng.pick(photos[c.code]);
      // Wrong options from the same region: a street in Lisbon vs Madrid, not vs Tokyo.
      const same = all.filter((x) => x.region === c.region && x.code !== c.code);
      const pool = same.length >= 3 ? same : all.filter((x) => x.code !== c.code);
      const options = rng.shuffle([c.name, ...rng.shuffle(pool).slice(0, 3).map((x) => x.name)]);
      const stars = EASY.has(c.code) ? 2 : c.rare ? 5 : 3;
      return {
        code: c.code, options, answer: options.indexOf(c.name), difficulty: 2, stars,
        img: p.img, place: p.place, credit: { text: p.c, url: p.u },
      };
    });
    prefetchImages(items.map((i) => i.img));
    return { items };
  },

  publicItem(content, index) {
    const it = content.items[index];
    const next = content.items[index + 1];
    return {
      kind: 'choice', q: 'Which country is this?', img: imagePath(it.img), next: next ? imagePath(next.img) : null,
      options: it.options, stars: it.stars ?? 3, index, total: content.items.length,
    };
  },

  hint(content, index) {
    return choiceHint(content.items[index], index);
  },

  validateAnswer(content, index, answer, ctx) {
    const it = content.items[index];
    const r = validateChoice(it, answer, ctx.elapsedMs, this.itemTimeLimit!);
    return { ...r, feedback: { ...r.feedback, credit: it.credit, place: it.place } };
  },

  timeoutFeedback(content, index) {
    const it = content.items[index];
    return { correctIndex: it.answer, chosen: null, credit: it.credit, place: it.place };
  },

  scoreRound: sumScore,

  simulateBot(content, rating, rng) {
    return simulateChoiceBot(content, rating, rng, this.itemTimeLimit!, this.feedbackDelay, 15_000); // bots keep the pace they had with the old, shorter timer
  },
};
