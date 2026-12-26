/**
 * İki paketin ayarları: mağazadaki uygulamanın yerine geçecek kimlik, tek
 * sürüm, istenen izinler, ekran yönü, gizlilik bildirimi ve simgeler.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
// @ts-expect-error — düz JS modülü (CI onu derlemeden koşuyor).
import { look } from '../ci/scene.mjs';

const APP = 'apps/lite2-app';
const read = (path: string): string => readFileSync(join(APP, path), 'utf8');
const json = <T>(path: string): T => JSON.parse(read(path)) as T;
const all = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((m) => m[1]!);
/** Bütün eşleşmeler aynı değer (Debug ve Release). */
const same = (text: string, pattern: RegExp, value: string): void => {
  const found = all(text, pattern);
  assert.ok(found.length > 0, String(pattern));
  assert.deepEqual([...new Set(found)], [value], String(pattern));
};
/** plist'te anahtarın ardındaki değer: `<string>…`, `<false/>`, `<array>…`. */
const plist = (text: string, key: string): string => {
  const rest = text.split(`<key>${key}</key>`)[1];
  assert.ok(rest, `${key} yok`);
  return /^\s*(<array>[\s\S]*?<\/array>|<dict>[\s\S]*?<\/dict>|<string>[^<]*<\/string>|<(?:true|false)\/>)/.exec(rest)![1]!;
};
const strings = (text: string): string[] => all(text, /<string>([^<]*)<\/string>/g);

const pack = json<{ version: string; dependencies: Record<string, string> }>('package.json');
const gradle = read('android/app/build.gradle');
const manifest = read('android/app/src/main/AndroidManifest.xml');
const project = read('ios/App/App.xcodeproj/project.pbxproj');
const info = read('ios/App/App/Info.plist');

test('kimlik ve ad iki mağazada bugünküyle aynı', () => {
  const config = json<{ appId: string; appName: string; webDir: string }>('capacitor.config.json');
  assert.deepEqual([config.appId, config.appName, config.webDir], ['com.catikur.capitalforgelite', 'CapitalForge Lite', 'www']);
  assert.match(gradle, /applicationId "com\.catikur\.capitalforgelite"/);
  assert.match(read('android/app/src/main/res/values/strings.xml'), /<string name="app_name">CapitalForge Lite<\/string>/);
  same(project, /PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g, 'com.catikur.capitalforgelite');
  same(project, /DEVELOPMENT_TEAM = ([^;]+);/g, '77J92PA5Q9');
  assert.equal(plist(info, 'CFBundleDisplayName'), '<string>CapitalForge Lite</string>');
});

test('açılışta Play Hizmetleri\'ne bağlanılmıyor', () => {
  // AndroidX'in emoji yazı tipi oradan geliyor. O sırada Play Hizmetleri kendini yenilerse sistem oyunu da kapatıyor.
  const startup = /<provider[^>]*androidx\.startup\.InitializationProvider[\s\S]*?<\/provider>/.exec(manifest)?.[0] ?? '';
  assert.match(startup, /tools:node="merge"/);
  assert.match(startup, /<meta-data\s+android:name="androidx\.emoji2\.text\.EmojiCompatInitializer"\s+tools:node="remove" \/>/);
});

test('sürüm tek yerde: package.json; yapı numarası bugünkü Android paketinden büyük', () => {
  assert.equal(pack.version, '0.8.0');
  assert.match(gradle, /versionName pack\.version/);
  assert.match(gradle, /versionCode 3\b/);
  same(project, /MARKETING_VERSION = ([^;]+);/g, pack.version);
  // iPhone'da yapı numarası sürüm başına; bugünkü paket 0.7.0 (7).
  same(project, /CURRENT_PROJECT_VERSION = ([^;]+);/g, '3');
});

test('Capacitor ve eklentiler web paketindekiyle aynı sürümde', () => {
  const web = (JSON.parse(readFileSync('apps/lite2-web/package.json', 'utf8')) as typeof pack).dependencies;
  for (const [name, version] of Object.entries(web)) if (name.startsWith('@capacitor/')) assert.equal(pack.dependencies[name], version, name);
  assert.equal(pack.dependencies['@capacitor/android'], pack.dependencies['@capacitor/ios']);
});

test('Android deneme paketi bugünkü Lite’ın yanına kuruluyor, adı ayrı', () => {
  assert.match(gradle, /debug \{\s*(?:\/\/[^\n]*\n\s*)*applicationIdSuffix "\.deneme"/);
  assert.match(read('android/app/src/debug/res/values/strings.xml'), /<string name="app_name">Lite 2 deneme<\/string>/);
});

test('Android izinleri: ağ, titreşim, bildirim; kesin alarm izni yok', () => {
  const mine = all(manifest, /<uses-permission android:name="android\.permission\.(\w+)" \/>/g);
  const dropped = all(manifest, /<uses-permission android:name="android\.permission\.(\w+)" tools:node="remove" \/>/g);
  const plugins = Object.keys(pack.dependencies).filter((name) => !/\/(core|ios)$/.test(name));
  const theirs = plugins.flatMap((name) => {
    const dir = name.endsWith('/android') ? 'capacitor' : 'android';
    return all(readFileSync(join(APP, 'node_modules', name, dir, 'src/main/AndroidManifest.xml'), 'utf8'), /<uses-permission android:name="android\.permission\.(\w+)"/g);
  });
  assert.deepEqual([...new Set([...mine, ...theirs])].filter((one) => !dropped.includes(one)).sort(), ['INTERNET', 'POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED', 'VIBRATE', 'WAKE_LOCK']);
});

test('iPhone: üç dil, iPhone dikey, iPad dört yön, bugünkü en eski sürüm', () => {
  assert.deepEqual(strings(plist(info, 'CFBundleLocalizations')).sort(), ['de', 'en', 'tr']);
  assert.equal(plist(info, 'ITSAppUsesNonExemptEncryption'), '<false/>');
  assert.deepEqual(strings(plist(info, 'UISupportedInterfaceOrientations')), ['UIInterfaceOrientationPortrait']);
  assert.equal(strings(plist(info, 'UISupportedInterfaceOrientations~ipad')).length, 4);
  same(project, /TARGETED_DEVICE_FAMILY = "([^"]+)";/g, '1,2');
  same(project, /IPHONEOS_DEPLOYMENT_TARGET = ([^;]+);/g, '17.0');
});

test('gizlilik bildirimi pakette: izleme yok, UserDefaults nedeni yazılı', () => {
  const privacy = read('ios/App/App/PrivacyInfo.xcprivacy');
  assert.equal(plist(privacy, 'NSPrivacyTracking'), '<false/>');
  assert.match(privacy, /NSPrivacyAccessedAPICategoryUserDefaults<\/string>\s*<key>NSPrivacyAccessedAPITypeReasons<\/key>\s*<array>\s*<string>CA92\.1<\/string>/);
  assert.equal(all(project, /(PrivacyInfo\.xcprivacy in Resources) \*\/,/g).length, 1, 'projeye eklenmemiş');
});

/** PNG'nin eni, boyu ve saydamlığı var mı. */
function png(path: string): { size: string; alpha: boolean } {
  const file = readFileSync(join(APP, path));
  assert.equal(file.toString('latin1', 1, 4), 'PNG', path);
  return { size: `${file.readUInt32BE(16)}×${file.readUInt32BE(20)}`, alpha: [4, 6].includes(file[25]!) };
}
test('simgeler: iPhone’unki tek ve saydamsız, Android’inkiler her yoğunlukta', () => {
  const icons = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
  const [{ filename }] = json<{ images: [{ filename: string }] }>(`${icons}/Contents.json`).images;
  assert.deepEqual(png(`${icons}/${filename}`), { size: '1024×1024', alpha: false });
  const res = 'android/app/src/main/res';
  for (const [density, scale] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]] as const) {
    const square = (n: number): string => `${n * scale}×${n * scale}`;
    for (const name of ['ic_launcher', 'ic_launcher_round']) assert.equal(png(`${res}/mipmap-${density}/${name}.png`).size, square(48));
    for (const name of ['background', 'foreground', 'monochrome']) assert.equal(png(`${res}/mipmap-${density}/ic_launcher_${name}.png`).size, square(108));
    assert.deepEqual(png(`${res}/drawable-${density}/ic_stat_shop.png`), { size: square(24), alpha: true });
  }
  assert.equal(json<{ plugins: { LocalNotifications: { smallIcon: string } } }>('capacitor.config.json').plugins.LocalNotifications.smallIcon, 'ic_stat_shop');
});

/** Tek renkli bantlardan PNG; satırlar sırayla 0–4. süzgeçle. */
function picture(width: number, height: number, color: (y: number, x: number) => number[]): Buffer {
  const bands = color(0, 0).length;
  const rows: number[] = [];
  let above = new Array<number>(width * bands).fill(0);
  for (let y = 0; y < height; y++) {
    const row = Array.from({ length: width }, (_, x) => color(y, x)).flat();
    const kind = y % 5;
    rows.push(kind);
    row.forEach((value, x) => {
      const [a, b, c] = [x < bands ? 0 : row[x - bands]!, above[x]!, x < bands ? 0 : above[x - bands]!];
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][kind]!;
      rows.push((value - guess) & 255);
    });
    above = row;
  }
  const chunk = (type: string, data: Buffer): Buffer => Buffer.concat([Buffer.from(Uint32Array.of(data.length).buffer).swap32(), Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, bands === 4 ? 6 : 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from(rows))), chunk('IEND', Buffer.alloc(0))]);
}
test('CI’ın kare denetimi: boş gök ve sahnesiz panel geçmiyor, şehir ve kartlar geçiyor', () => {
  const [sky, grass, paper, dusk] = [[190, 230, 255], [138, 214, 108], [252, 253, 255], [100, 153, 50]];
  const shot = (parts: number[][], alpha = false) => look(picture(60, 90, (y) => [...parts[Math.floor((y / 90) * parts.length)]!, ...(alpha ? [255] : [])]));
  assert.deepEqual(shot([sky!, sky!, sky!]), { scene: false, panel: false, light: false });
  assert.deepEqual(shot([sky!, sky!, paper!]), { scene: false, panel: true, light: false });
  assert.deepEqual(shot([sky!, grass!, grass!], true), { scene: true, panel: false, light: true });
  assert.deepEqual(shot([sky!, grass!, paper!], true), { scene: true, panel: true, light: true });
  // Gölge karşılaştırması çalışmayan ekran kartında şehrin tamamı gölgede kalıyordu.
  assert.deepEqual(shot([sky!, dusk!, paper!], true), { scene: true, panel: true, light: false });
  // iPad: panel ortada, ekranın yarısı kadar geniş ve altta kısa bir şerit.
  assert.deepEqual(look(picture(100, 130, (y, x) => (y > 107 && x > 24 && x < 76 ? paper! : grass!))), { scene: true, panel: true, light: true });
});

test('kabuğun şablonundan kalan resim ve örnek test yok', () => {
  const files = readdirSync(APP, { recursive: true, encoding: 'utf8' }).filter((path) => !/node_modules|(^|\/)(www|public|build|assets)(\/|$)/.test(path));
  assert.deepEqual(files.filter((path) => /splash.*\.png$|Example\w+Test\.java$/i.test(path)), []);
});
