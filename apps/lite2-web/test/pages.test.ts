/** Gizlilik, destek ve hesap silme sayfaları: üç dil, doğru adres, sunucunun gerçek süreleri, oyundaki düğmelerin gerçek adları. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { LANGS, TEXTS, type Lang } from '../src/text';

let root = process.cwd();
while (!existsSync(join(root, 'pnpm-workspace.yaml'))) root = dirname(root);
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const PUBLIC = 'apps/lite2-web/public';
const PAGES = ['privacy', 'support', 'delete-account'] as const;
const pages = Object.fromEntries(PAGES.map((name) => [name, read(`${PUBLIC}/${name}.html`)])) as Record<(typeof PAGES)[number], string>;
/** Sayfanın bir dildeki bölümü, etiketsiz. */
const part = (name: (typeof PAGES)[number], lang: Lang): string => {
  const [, found] = new RegExp(`id="${lang}"([\\s\\S]*?)(?:<section id="|<footer)`).exec(pages[name]) ?? [];
  assert.ok(found, `${name}: ${lang} bölümü yok`);
  return found.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
};
const number = (path: string, name: string): string => {
  const [, found] = new RegExp(`const ${name} = (\\d+)`).exec(read(path)) ?? [];
  assert.ok(found, `${name} yok`);
  return found;
};

test('üç sayfa da üç dilde, destek adresiyle; bu oyunda olmayan bir şey yok', () => {
  for (const name of PAGES) {
    for (const lang of LANGS) assert.ok(part(name, lang).includes('info@conforcus.com'), `${name} ${lang}: adres`);
    assert.doesNotMatch(pages[name], /App Attest|Game Center|gmail|\bTODO\b/i, name);
    for (const [, mail] of pages[name].matchAll(/mailto:([^"?]+)/g)) assert.equal(mail, 'info@conforcus.com');
  }
});

test('bağlar var olan dosyalara ve bölümlere', () => {
  for (const name of PAGES)
    for (const [, href] of pages[name].matchAll(/(?:href|src)="(?!https:|mailto:)([^"]+)"/g)) {
      const [file, anchor] = href!.split('#');
      if (file) assert.ok(existsSync(join(root, PUBLIC, file)), `${name}: ${href}`);
      if (anchor) assert.ok((file ? read(`${PUBLIC}/${file}`) : pages[name]).includes(`id="${anchor}"`), `${name}: ${href}`);
    }
});

test('süreler sunucununkiyle aynı', () => {
  const src = 'packages/lite-league/src';
  const runs = number(`${src}/city.ts`, 'RUN_DAYS');
  const unnamed = number(`${src}/app.ts`, 'UNNAMED_RETENTION_DAYS');
  const accounts = number(`${src}/accounts.ts`, 'PLAYERS_PER_HOUR');
  const days: Record<Lang, (n: string) => string> = { tr: (n) => `${n} gün`, en: (n) => `${n} days`, de: (n) => `${n} Tage` };
  const made: Record<Lang, string> = { tr: `en çok ${accounts} hesap`, en: `at most ${accounts} accounts`, de: `höchstens ${accounts} Konten` };
  for (const lang of LANGS) {
    const text = part('privacy', lang);
    for (const say of [days[lang](runs), days[lang](unnamed), days[lang]('30'), made[lang]]) assert.ok(text.includes(say), `${lang}: ${say}`);
    assert.ok(part('delete-account', lang).includes(days[lang](unnamed)), `${lang}: silme sayfası`);
  }
});

test('sayfalar düğmelerin oyundaki adlarını söylüyor', () => {
  for (const lang of LANGS) {
    const { tabs, menu, report, league } = TEXTS[lang];
    const has = (name: (typeof PAGES)[number], ...words: string[]): void => words.forEach((word) => assert.ok(part(name, lang).toLowerCase().includes(word.toLowerCase()), `${name} ${lang}: ${word}`));
    has('privacy', tabs.league, league.account, league.erase, menu, report.open);
    has('support', tabs.league, league.account, league.moveGo, league.claimLabel, league.bring, league.erase, menu, report.open);
    has('delete-account', tabs.league, league.account, league.erase, menu, league.id('…').replace(/\W*…$/, ''));
  }
});
