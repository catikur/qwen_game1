/**
 * Sunucunun kurulumu, dağıtımı ve işletmesi kendi klasöründe (`packages/lite-league/README.md`):
 * eski iPhone uygulamasının klasörü depodan kalkınca (Tur 130d) yordamlar onunla gitmesin.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (path: string): string => readFileSync(path, 'utf8');
const README = 'packages/lite-league/README.md';

test('sunucuyu anlatan her yer kendi README’sine bakıyor, eski iPhone klasörüne değil', () => {
  const files = [
    '.github/workflows/lite-league.yml',
    '.github/ISSUE_TEMPLATE/oyuncu-bildirimi.yml',
    'docs/YAYIN.md',
    'packages/lite-league/ops.sql',
    ...['scripts', 'src'].flatMap((dir) => readdirSync(`packages/lite-league/${dir}`).map((name) => `packages/lite-league/${dir}/${name}`)),
  ];
  for (const path of files) assert.doesNotMatch(read(path), /ios-lite\/README/, path);
  for (const path of files.slice(0, 4)) assert.ok(read(path).includes(README), path);
});

test('README: dağıtımın iki yolu, işletme, uygunsuz ad, hesap silme, şema', () => {
  const readme = read(README);
  const titles = [...readme.matchAll(/^##+ (.+)$/gm)].map((m) => m[1]);
  for (const title of ['Dağıtım', 'İşletme: sunucunun gözü', 'E-postayla hesap silme isteği', 'Şema değişince', 'Sürüm uyumu']) assert.ok(titles.includes(title), title);
  assert.match(readme, /`TURNSTILE_SECRET`[^.]*tanımlama/);
  assert.match(readme, /DELETE FROM players WHERE id = 'kimlik';/);
  // Yordamın adını verdiği dosyalar ve komutlar yerinde.
  const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
  for (const [, name] of readme.matchAll(/`pnpm (lite:[\w-]+)`/g)) assert.ok(scripts[name!], name);
  const paths = [...readme.matchAll(/`((?:packages|apps|docs|\.github)\/[\w./-]+\.\w+)`/g)].map((m) => m[1]!).filter((path) => !path.includes('/dist/'));
  assert.ok(paths.length >= 8, `${paths.length} dosya`);
  for (const path of paths) assert.ok(read(path).length > 0, path);
});
