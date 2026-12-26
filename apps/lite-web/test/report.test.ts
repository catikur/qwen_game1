/**
 * Tur 88: Sorun bildir. E-posta hazır bir iletiyle açılıyor: konu ve gövde
 * oyuncunun dilinde, içinde sürüm, platform, dil, hesap kimliğinin yalnız
 * ilk 8 hanesi ve Lite modelinin izi. iOS'un iletisi aynı satırlarda; üç
 * sürümün Ayarlar'ında satır var; destek sayfası düğmenin adını her dilde
 * doğru söylüyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { modelId } from '@capital/lite-model';
import { SUPPORT_EMAIL, platformLabel, reportBody, reportMail } from '../src/report';
import { parseSwiftTable, SWIFT_LANGS } from '../src/swiftL10n';

/** Depo kökü (testler /tmp'de tek parça koşuyor; yol cwd'den). */
function repo(path: string): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  return join(dir, path);
}

const read = (path: string) => readFileSync(repo(path), 'utf8');
const swift = read('ios-lite/App/Sources/L10n.swift');
const tables = Object.fromEntries(SWIFT_LANGS.map((lang) => [lang, parseSwiftTable(swift, lang)]));
const ACCOUNT = '0f3c9a1b-2d4e-4f5a-8b6c-7d8e9f0a1b2c';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

function decode(mail: string): { to: string; subject: string; body: string } {
  const match = /^mailto:([^?]+)\?subject=([^&]*)&body=([^&]*)$/.exec(mail);
  assert.ok(match, mail);
  return { to: match[1]!, subject: decodeURIComponent(match[2]!), body: decodeURIComponent(match[3]!) };
}

test('Sorun bildir: e-posta üç dilde, bilgiler hazır, hesap kimliğinin yalnız ilk 8 hanesi', () => {
  for (const lang of SWIFT_LANGS) {
    const t = (key: string) => tables[lang]![key] ?? assert.fail(`${lang}: ${key} yok`);
    const mail = decode(reportMail({ version: '0.7.0', platform: platformLabel(ANDROID_UA, true), account: ACCOUNT, lang, t }));
    assert.equal(mail.to, SUPPORT_EMAIL);
    assert.equal(SUPPORT_EMAIL, 'info@conforcus.com');
    assert.equal(mail.subject, t('report.subject'));
    assert.deepEqual(mail.body.split('\r\n'), [
      t('report.prompt'),
      '',
      '',
      '—',
      'CapitalForge Lite 0.7.0 · Android 14 · app',
      `${t('report.lang')}: ${lang} · ${t('report.account')}: 0f3c9a1b · Model: ${modelId()}`,
    ]);
    assert.ok(!mail.body.includes(ACCOUNT), 'tam kimlik iletide');
    // Hesap yoksa (lige bağlanmamış) "yok".
    assert.match(reportBody({ version: '0.7.0', platform: 'web', account: null, lang, t }), new RegExp(`${t('report.account')}: ${t('report.noAccount')} · `));
  }
});

test('Tur 113: Android uygulamasında yapı numarası da iletide (iOS gibi); web\'de yok', () => {
  const t = (key: string) => tables.tr![key] ?? assert.fail(`tr: ${key} yok`);
  // Kapalı testte aynı sürümün birden çok yapısı oluyor (versionCode = build.gradle × 1000 + koşu).
  const app = reportBody({ version: '0.7.0', build: '2007', platform: platformLabel(ANDROID_UA, true), account: ACCOUNT, lang: 'tr', t });
  assert.equal(app.split('\n')[4], 'CapitalForge Lite 0.7.0 (2007) · Android 14 · app');
  const web = reportBody({ version: '0.7.0', build: null, platform: platformLabel(ANDROID_UA, false), account: ACCOUNT, lang: 'tr', t });
  assert.equal(web.split('\n')[4], 'CapitalForge Lite 0.7.0 · web · Android 14');
  // Ayarlar'daki satır yapıyı uygulamanın kendisinden alıyor (Capacitor App.getInfo().build).
  const sheets = read('apps/lite-web/src/sheets.tsx');
  assert.match(sheets, /build: appBuild,/);
  assert.match(sheets, /const appBuild = useAppBuild\(\);/);
  const native = read('apps/lite-web/src/native.ts');
  assert.match(native, /export async function nativeBuild\(\): Promise<string \| null> \{\n {2}if \(!isNative\) return null;/);
  assert.match(native, /return \(await App\.getInfo\(\)\)\.build \|\| null;/);
});

test('Tur 113: oyuncu bildirimi şablonu iletinin satırlarıyla; depo herkese açık, kişisel bilgi ve hesap kimliği yok', () => {
  const form = read('.github/ISSUE_TEMPLATE/oyuncu-bildirimi.yml');
  assert.match(form, /\*\*Depo herkese açık\.\*\*/);
  // Alanlar: sürüm ve yapı, kanal, cihaz, model ve sorunun özeti. Oyuncunun e-postası, adı, şirket adı
  // ve hesap kimliği için alan yok (liste tam bu).
  const ids = [...form.matchAll(/^ {4}id: ([\w-]+)$/gm)].map((match) => match[1]);
  assert.deepEqual(ids, ['surum', 'kanal', 'cihaz', 'model', 'ne-oldu', 'adimlar']);
  // Cursor (#145): hesap kimliğinin ilk 8 hanesi e-postayla silmede sahipliğin kanıtı
  // (packages/lite-league/README.md). Şablon iletinin "Hesap" satırını her dildeki adıyla anıp yazılmamasını
  // söylüyor; örnek bir kimlik de içermiyor.
  for (const lang of SWIFT_LANGS) {
    assert.ok(form.includes(`"${tables[lang]!['report.account']}"`), `${lang}: report.account şablonda yok`);
  }
  assert.match(form, /satırını yazma/);
  assert.doesNotMatch(form, /\b[0-9a-f]{8}\b/, 'şablonda kimliğe benzeyen örnek');
  assert.ok(form.includes(SUPPORT_EMAIL));
  // Silme yordamı herkese açık yerde görünen kimliği kanıt saymıyor.
  assert.match(read('packages/lite-league/README.md'), /Kimlik herkese açık bir yerde göründüyse \(issue, forum, ekran görüntüsü\) kanıt sayılmaz/);
});

test('Platform: işletim sistemi ve sürümü, telefonun modeli ve tarayıcının kimliği yok', () => {
  assert.equal(platformLabel(ANDROID_UA, true), 'Android 14 · app');
  assert.equal(platformLabel(ANDROID_UA, false), 'web · Android 14');
  assert.equal(platformLabel(IPHONE_UA, false), 'web · iOS 17.4');
  assert.equal(platformLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', false), 'web · macOS');
  assert.equal(platformLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0', false), 'web · Windows');
  assert.equal(platformLabel('Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0', false), 'web · Linux');
  assert.doesNotMatch(platformLabel(ANDROID_UA, true), /Pixel|Chrome|Build/);
});

/** Chrome'un kısaltılmış kimliği: her Android "10; K" (Bugbot #118). */
const REDUCED_UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
/** iPad'in Safari'si kendini Mac diye tanıtıyor (Bugbot #118). */
const IPAD_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';

test('Platform: Chrome\'un dondurduğu "Android 10" sürüm sayılmıyor; iPad Safari\'si Mac değil', () => {
  assert.equal(platformLabel(REDUCED_UA, false), 'web · Android');
  assert.equal(platformLabel(REDUCED_UA, false, { platformVersion: '15.0.0' }), 'web · Android 15');
  assert.equal(platformLabel(REDUCED_UA, true), 'Android · app');
  assert.equal(platformLabel(REDUCED_UA, true, { platformVersion: '16.0.0' }), 'Android 16 · app');
  // Kısaltılmamış kimlikte bile gerçek sürüm önce.
  assert.equal(platformLabel(ANDROID_UA, true, { platformVersion: '15.0.0' }), 'Android 15 · app');
  assert.equal(platformLabel(IPAD_UA, false, { touchPoints: 5 }), 'web · iOS/iPadOS (Safari 17.4)');
  assert.equal(platformLabel(IPAD_UA, false, { touchPoints: 0 }), 'web · macOS');
  assert.equal(platformLabel(IPAD_UA, false), 'web · macOS');
});

/** Uygulamanın WebView'ı da kısaltıyor: "Android 10; K; wv" (Bugbot #118, ikinci tur). */
const WEBVIEW_REDUCED_UA = 'Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';

test('Platform: WebView\'ın kısalttığı kimlik ve çok parçalı Android sürümleri', () => {
  assert.equal(platformLabel(WEBVIEW_REDUCED_UA, true), 'Android · app');
  assert.equal(platformLabel(WEBVIEW_REDUCED_UA, true, { platformVersion: '14.0.0' }), 'Android 14 · app');
  // minSdk 24: Android 7 ve 8'in "8.1.0" gibi sürümleri Linux sayılmıyor.
  assert.equal(platformLabel('Mozilla/5.0 (Linux; Android 8.1.0; Nexus 5X Build/OPM7) AppleWebKit/537.36 Chrome/90.0 Mobile Safari/537.36', false), 'web · Android 8');
  assert.equal(platformLabel('Mozilla/5.0 (Linux; Android 7.1.1; Moto G Build/NPJS) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/80.0 Mobile Safari/537.36', true), 'Android 7 · app');
  assert.equal(platformLabel('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', false), 'web · Android 13');
  // Gerçek Android 10 (kısaltılmamış, model adlı) yine 10.
  assert.equal(platformLabel('Mozilla/5.0 (Linux; Android 10; SM-G973F) AppleWebKit/537.36 Chrome/90.0 Mobile Safari/537.36', false), 'web · Android 10');
});

test('iOS: aynı ileti (satırlar, ilk 8 hane, modelin izi) ve Ayarlar\'da satır', () => {
  const report = read('ios-lite/App/Sources/Report.swift');
  assert.match(report, /static let email = "info@conforcus\.com"/);
  assert.match(report, /L10n\.t\("report\.prompt"\),\s*"",\s*"",\s*"—",/);
  assert.match(report, /"CapitalForge Lite \\\(version\) \(\\\(build\)\) · \\\(device\)"/);
  assert.match(report, /"\\\(L10n\.t\("report\.lang"\)\): \\\(L10n\.lang\.rawValue\) · \\\(L10n\.t\("report\.account"\)\): \\\(id\) · Model: \\\(LiteLeague\.modelId\)"/);
  assert.match(report, /account\.map \{ String\(\$0\.prefix\(8\)\) \} \?\? L10n\.t\("report\.noAccount"\)/);
  assert.match(report, /URLQueryItem\(name: "subject", value: L10n\.t\("report\.subject"\)\)/);
  const settings = read('ios-lite/App/Sources/Views/L4Views.swift');
  assert.match(settings, /link\(L10n\.t\("settings\.report"\), "envelope\.fill", .*ProblemReport\.url\(account: store\.league\.account\?\.id\)\)/);
  assert.match(settings, /L10n\.t\("settings\.report\.body", ProblemReport\.email\)/);
  const web = read('apps/lite-web/src/sheets.tsx');
  assert.match(web, /title=\{t\('settings\.report'\)\}/);
  assert.match(web, /platform: platformLabel\(navigator\.userAgent, isNative, \{ touchPoints: navigator\.maxTouchPoints, platformVersion \}\)/);
  assert.match(web, /account: store\.league\.account\?\.id \?\? null,/);
  assert.match(web, /getHighEntropyValues\?\.\(\['platformVersion'\]\)/);
});

test('Destek sayfası her dilde düğmenin adını ve adresi söylüyor', () => {
  const page = read('apps/lite-web/public/support.html');
  const sections = { tr: page.slice(page.indexOf('id="tr"'), page.indexOf('id="en"')), en: page.slice(page.indexOf('id="en"'), page.indexOf('id="de"')), de: page.slice(page.indexOf('id="de"')) };
  for (const lang of SWIFT_LANGS) {
    const section = sections[lang];
    assert.ok(section.includes(tables[lang]!['settings.report']!), `${lang}: "${tables[lang]!['settings.report']}" yok`);
    assert.ok(section.includes(SUPPORT_EMAIL), `${lang}: adres yok`);
  }
});
