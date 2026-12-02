import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** The owner's rule: the bottom of the home page holds only the language button, Select game and Privacy. */
describe('home page footer', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../../client/index.html'), 'utf8');
  const footer = html.match(/<section class="seo" id="about">([\s\S]*?)<\/section>/)?.[1] ?? '';

  it('has the language button, Select game and Privacy', () => {
    expect(footer).toContain('id="lang-root"');
    expect(footer).toContain('href="/#/select-game"');
    expect(footer).toContain('href="/privacy"');
  });

  it('has no other links', () => {
    const links = [...footer.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    expect(links.sort()).toEqual(['/#/select-game', '/privacy']);
  });
});
