/** Pages'in paketi (tools/pages-check.mjs): `/lite/`'te ligli yeni oyun, `/lite2/`'de yalnız yönlendirme. Yayın birleşmeyle kendiliğinden çıkıyor; yanlış paket ondan önce düşmeli. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

let root = process.cwd();
while (!existsSync(join(root, 'pnpm-workspace.yaml'))) root = dirname(root);
const ADDRESS = join(root, 'packages/lite-league/address.txt');
const address = readFileSync(ADDRESS, 'utf8').trim();
const PAGES = ['privacy.html', 'support.html', 'delete-account.html'];

/** Doğru paketin küçüğü. */
function site(): string {
  const dir = mkdtempSync(join(tmpdir(), 'pages-'));
  const put = (path: string, text: string): void => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  // Ana oyun depo adının altına derleniyor (`--base`), Lite göreli yollarla.
  put('index.html', '<title>CapitalForge</title><script src="/qwen_game1/assets/index-b2.js"></script><meta content="https://ornek/kart.jpg"><link rel="canonical" href="https://ornek/">');
  put('assets/index-b2.js', 'oyun');
  put('tanitim/index.html', '<a href="../lite/">');
  put('lite/index.html', '<title>Şehri sen kur · CapitalForge Lite</title><script src="./assets/index-a1.js"></script><link rel="icon" href="icon.png">');
  put('lite/assets/index-a1.js', `start("${address}")`);
  put('lite/icon.png', 'png');
  put('lite/sw.js', 'const CACHE = `cf-lite2:${HOME}`;');
  for (const page of PAGES) put(`lite/${page}`, page);
  cpSync(join(root, 'apps/lite2-web/moved'), join(dir, 'lite2'), { recursive: true });
  return dir;
}
const check = (dir: string, league = ADDRESS): { status: number | null; stderr: string } => spawnSync(process.execPath, [join(root, 'tools/pages-check.mjs'), dir, league], { cwd: root, encoding: 'utf8' });

test('doğru paket geçiyor', () => {
  const { status, stderr } = check(site());
  assert.equal(status, 0, stderr);
});

const BROKEN: [string, RegExp, (dir: string) => void][] = [
  ['oyun ligsiz derlenmiş', /lig sunucusunun adresi/, (dir) => writeFileSync(join(dir, 'lite/assets/index-a1.js'), 'start("")')],
  ['eski oyun /lite/\'te kalmış', /eski Lite/, (dir) => writeFileSync(join(dir, 'lite/sw.js'), "const CACHE = 'cf-lite-v1';")],
  ['sayfanın andığı dosya yok', /icon\.png/, (dir) => rmSync(join(dir, 'lite/icon.png'))],
  ['Lite kökten yol istiyor: Pages\'te 404', /\/icon\.png/, (dir) => writeFileSync(join(dir, 'lite/index.html'), readFileSync(join(dir, 'lite/index.html'), 'utf8').replace('"icon.png"', '"/icon.png"'))],
  ['ana oyunun dosyası yok', /assets\/index-b2\.js/, (dir) => rmSync(join(dir, 'assets/index-b2.js'))],
  ['gizlilik sayfası yok', /privacy\.html/, (dir) => rmSync(join(dir, 'lite/privacy.html'))],
  ['/lite2/\'de hâlâ oyun', /lite2/, (dir) => (rmSync(join(dir, 'lite2'), { recursive: true }), cpSync(join(dir, 'lite'), join(dir, 'lite2'), { recursive: true }))],
  ['/lite2/ hiç yok', /lite2/, (dir) => rmSync(join(dir, 'lite2'), { recursive: true })],
  ['ana oyun yok', /index\.html/, (dir) => rmSync(join(dir, 'index.html'))],
];
for (const [name, says, spoil] of BROKEN)
  test(`düşüyor: ${name}`, () => {
    const dir = site();
    spoil(dir);
    const { status, stderr } = check(dir);
    assert.equal(status, 1, 'denetim geçti');
    assert.match(stderr, says);
  });

test('adres dosyası boşsa ligsiz oyun geçmiyor', () => {
  const dir = site();
  writeFileSync(join(dir, 'lite/assets/index-a1.js'), 'start("")');
  writeFileSync(join(dir, 'bos.txt'), '\n');
  const { status, stderr } = check(dir, join(dir, 'bos.txt'));
  assert.equal(status, 1, 'denetim geçti');
  assert.match(stderr, /lig sunucusunun adresi/);
});

test('iş akışı: denetim yayımlanan klasörde ve yüklemeden önce; eski oyun derlenmiyor', () => {
  const flow = readFileSync(join(root, '.github/workflows/pages.yml'), 'utf8');
  assert.match(flow, /node tools\/pages-check\.mjs apps\/web\/dist packages\/lite-league\/address\.txt\n[\s\S]*upload-pages-artifact@v4\n\s+with:\n\s+path: apps\/web\/dist\n/);
  assert.doesNotMatch(flow, /@capital\/lite-web|apps\/lite-web/);
});
