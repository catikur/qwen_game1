// Pages'in paketi yayından önce; geçiş gününden (Tur 130b) beri .github/workflows/pages.yml'de:
// node tools/pages-check.mjs <klasör> <lig adresinin dosyası>
//
// Birleşen her değişiklik kendiliğinden yayımlanıyor. Ligsiz derlenmiş oyun da eksik sayfa da
// hatasız açılıyor; oyuncudan önce burada görülmeli.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [site, address] = process.argv.slice(2);
if (!site || !address) {
  console.error('kullanım: node tools/pages-check.mjs <klasör> <lig adresinin dosyası>');
  process.exit(2);
}
const wrong = [];
const check = (good, says) => void (good || wrong.push(says));
const read = (path) => (existsSync(join(site, path)) ? readFileSync(join(site, path), 'utf8') : '');
/** Sayfanın andığı dosyalar; dış adresler değil. */
const refs = (path) => [...read(path).matchAll(/(?:src|href)="(?!data:|https?:|mailto:|#)([^"]+)"/g)].map(([, to]) => to);
const list = (path) => (existsSync(join(site, path)) ? readdirSync(join(site, path)) : []);

for (const path of ['index.html', 'tanitim/index.html', 'lite/index.html', 'lite/privacy.html', 'lite/support.html', 'lite/delete-account.html']) check(read(path), `${path} yok`);
// Ana oyun depo adının altına derleniyor (`--base`): yolun ilk parçası o ad. Lite'ınkiler göreli; kökten yol Pages'te 404.
for (const to of refs('index.html')) check(existsSync(join(site, to.replace(/^\/[^/]+\//, ''))), `index.html'in andığı ${to} yok`);
for (const to of refs('lite/index.html')) check(!to.startsWith('/') && existsSync(join(site, 'lite', to)), `lite/index.html'in andığı ${to} yok`);
check(read('lite/sw.js').includes('cf-lite2:'), 'lite/ yeni oyun değil: çalışanı (sw.js) eski Lite\'ın');
const league = readFileSync(address, 'utf8').trim();
check(/^https:\/\//.test(league) && list('lite/assets').some((name) => name.endsWith('.js') && read(`lite/assets/${name}`).includes(league)), `lite/ ligsiz: pakette lig sunucusunun adresi (${league}) yok`);
check(list('lite2').join() === 'index.html' && read('lite2/index.html').includes('../lite/'), 'lite2/ yalnız yönlendirme sayfası olmalı');

if (wrong.length) {
  console.error(wrong.map((says) => `✖ ${says}`).join('\n'));
  process.exit(1);
}
console.log('✔ Pages paketi: /lite/ ligli, /lite2/ oraya yönleniyor');
