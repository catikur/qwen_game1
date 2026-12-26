/**
 * Canlı lig sunucusunun adresi tek dosyada: `packages/lite-league/address.txt`.
 * Yayın, masaüstü, paketler ve günlük denetim oradan okuyor; yerel derleme ve
 * testler canlı sunucuya gitmiyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { allowedOrigin } from '../src/http';

const read = (path: string): string => readFileSync(path, 'utf8');
const FILE = 'packages/lite-league/address.txt';
const address = read(FILE).trim();

test('adres tek satır, https, sonunda çizgi yok; iPhone Lite’ınkiyle aynı', () => {
  assert.match(address, /^https:\/\/[a-z0-9.-]+[a-z0-9]$/);
  assert.equal(address, /LiteLeagueURL:\s*"([^"]*)"/.exec(read('ios-lite/App/project.yml'))?.[1]);
});

test('Windows makinesinde de satır sonu \\n: masaüstü paketinin adresine \\r girmiyor', () => {
  assert.match(read('.gitattributes'), /^packages\/lite-league\/address\.txt text eol=lf$/m);
});

test('iş akışları adresi yalnız bu dosyadan okuyor; dosya yoksa adım düşüyor', () => {
  const flows = readdirSync('.github/workflows').map((name) => [name, read(`.github/workflows/${name}`)] as const);
  for (const [name, text] of flows) {
    assert.doesNotMatch(text, /sed -n [^\n]*LiteLeagueURL/, name);
    assert.ok(!text.includes(address), `${name}: adres elle yazılmış`);
    // `export X=$(cat …)` dosya yokken de 0 dönüyor.
    assert.doesNotMatch(text, /export \w+=[$"]+\(/, name);
  }
  const users = flows.filter(([, text]) => text.includes(FILE)).map(([name]) => name).sort();
  assert.deepEqual(users, ['desktop.yml', 'lite-league.yml', 'pages.yml']);
});

test('telefon paketinin iki kökeni sunucunun izin listesinde', () => {
  for (const origin of ['capacitor://localhost', 'https://localhost']) assert.equal(allowedOrigin(origin), origin);
  assert.equal(allowedOrigin('https://localhost.example.com'), null);
});

test('mağaza paketi ligli, denemeninki ligsiz', () => {
  const { scripts } = JSON.parse(read('apps/lite2-app/package.json')) as { scripts: Record<string, string> };
  assert.doesNotMatch(scripts.build!, /LEAGUE/);
  assert.doesNotMatch(scripts.sync!, /LEAGUE/);
  // Dosya yoksa `&&`'de duruyor; adres doğrudan `pnpm`'in önünde okunsa paket sessizce ligsiz çıkardı.
  assert.equal(scripts['sync:store'], 'LEAGUE=$(cat ../../packages/lite-league/address.txt) && VITE_LITE2_LEAGUE=$LEAGUE pnpm sync');
});
