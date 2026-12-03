import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** The owner's rule: the bottom of the home page holds only the language button and Select game, with no bar of its own. */
describe('home page footer', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../../client/index.html'), 'utf8');
  const footer = html.match(/<section class="seo" id="about">([\s\S]*?)<\/section>/)?.[1] ?? '';

  it('has the language button and Select game', () => {
    expect(footer).toContain('id="lang-root"');
    expect(footer).toContain('href="/#/select-game"');
  });

  it('sits on the page background (no separate bar)', () => {
    const css = html.match(/\.seo \{([^}]*)\}/)?.[1] ?? '';
    expect(css).toContain('background: transparent');
    expect(css).not.toContain('border-top');
  });

  it('has no other links', () => {
    const links = [...footer.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    expect(links.sort()).toEqual(['/#/select-game']);
  });
});
