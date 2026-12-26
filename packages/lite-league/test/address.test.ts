/**
 * Canlı lig sunucusunun adresi tek dosyada: `packages/lite-league/address.txt`.
 * Yayın, masaüstü, paketler ve günlük denetim oradan okuyor; yerel derleme ve
 * testler canlı sunucuya gitmiyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  const users = flows.filter(([, text]) => /\$\([^()\n]*lite-league\/address\.txt/.test(text)).map(([name]) => name).sort();
  assert.deepEqual(users, ['desktop.yml', 'lite-league.yml', 'lite2-app.yml', 'pages.yml']);
});

test('dosya boşsa ya da adres https değilse okuyan komut düşüyor: hiçbir paket sessizce ligsiz çıkmıyor', () => {
  const reads = ['package.json', ...readdirSync('.github/workflows').map((name) => `../../.github/workflows/${name}`)]
    .map((path) => read(join('apps/lite2-app', path)))
    .flatMap((text) => [...text.matchAll(/\$\(([^()\n]*lite-league\/address\.txt"?)\)/g)].map((m) => m[1]!.replaceAll('\\"', '"')));
  assert.ok(reads.length >= 9, `${reads.length} okuma`);
  const file = join(mkdtempSync(join(tmpdir(), 'adres-')), 'address.txt');
  const run = (command: string, text: string) => {
    writeFileSync(file, text);
    return spawnSync('sh', ['-c', `X=$(${command.replace(/\S*lite-league\/address\.txt"?/, `'${file}'`)}) && printf %s "$X"`], { encoding: 'utf8' });
  };
  for (const command of new Set(reads)) {
    assert.deepEqual([run(command, `${address}\n`).status, run(command, `${address}\n`).stdout], [0, address], command);
    for (const bad of ['', '\n', 'http://ornek\n']) assert.notEqual(run(command, bad).status, 0, `${command}: ${JSON.stringify(bad)}`);
  }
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
  assert.equal(scripts['sync:store'], "LEAGUE=$(grep -m1 ^https:// ../../packages/lite-league/address.txt) && VITE_LITE2_LEAGUE=$LEAGUE pnpm sync");
});
