/**
 * Tur 85: mağaza paketi. iOS ve Android aynı sürümde; sürüm notu üç dilde ve
 * Play'in sınırında; gizlilik yanıtları iki mağazada aynı sınıflarda; mağaza
 * görsellerinin her başlığı üç dilde ve karesi CI'da çekiliyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { IPAD, LANGS, PHONE, PLAY } from '../../../ios-lite/App/tools/store-captions.mjs';

/** Depo kökü (testler /tmp'de tek parça koşuyor; yol cwd'den). */
function repo(path: string): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  return join(dir, path);
}

const read = (path: string) => readFileSync(repo(path), 'utf8');
const storeReadme = read('ios-lite/store/README.md');
const androidReadme = read('apps/lite-android/README.md');

/** README'nin bir bölümü: başlığından bir sonraki `## `'a kadar. */
function section(text: string, heading: string): string {
  const start = text.indexOf(`## ${heading}`);
  assert.ok(start >= 0, `bölüm yok: ${heading}`);
  const end = text.indexOf('\n## ', start + 3);
  return text.slice(start, end < 0 ? undefined : end);
}

function iosVersion(): { name: string; build: string } {
  const yml = read('ios-lite/App/project.yml');
  return {
    name: /CFBundleShortVersionString:\s*"([^"]+)"/.exec(yml)![1]!,
    build: /CFBundleVersion:\s*"([^"]+)"/.exec(yml)![1]!,
  };
}

test('iOS ve Android aynı sürümde; yapı numaraları tam sayı', () => {
  const gradle = read('apps/lite-android/android/app/build.gradle');
  const android = { name: /versionName "([^"]+)"/.exec(gradle)![1]!, code: /versionCode (\d+)/.exec(gradle)?.[1] };
  const ios = iosVersion();
  assert.match(ios.name, /^\d+\.\d+\.\d+$/);
  assert.equal(android.name, ios.name, 'Android versionName iOS ile aynı olmalı');
  assert.match(ios.build, /^\d+$/, 'CFBundleVersion tam sayı');
  assert.ok(android.code && Number(android.code) >= 1, 'versionCode tam sayı');
});

test('Sürüm notu üç dilde, sürümle başlıyor, Play\'in 500 karakterine sığıyor', () => {
  const notes = section(storeReadme, "Sürüm notları (What's New / Release notes)");
  const version = iosVersion().name;
  for (const title of ['Türkçe', 'English', 'Deutsch']) {
    const block = new RegExp(`\\*\\*${title}\\*\\* \\((\\d+)\\)\\s*\`\`\`\\n([\\s\\S]*?)\\n\`\`\``).exec(notes);
    assert.ok(block, `${title} sürüm notu yok`);
    const text = block[2]!;
    assert.ok(text.startsWith(version), `${title}: not ${version} ile başlamıyor`);
    assert.equal(Number(block[1]), text.length, `${title}: parantezdeki sayı metnin uzunluğu değil`);
    assert.ok(text.length <= 500, `${title}: ${text.length} karakter (Play en çok 500)`);
  }
});

/** Gizlilik bildirimindeki her sınıfın iki mağazadaki adı. */
const PRIVACY: Record<string, [appStore: string, play: string]> = {
  UserID: ['User ID', 'Kullanıcı kimlikleri'],
  OtherUserContent: ['Other User Content', 'Diğer kullanıcı içeriği'],
  GameplayContent: ['Gameplay Content', 'Uygulama etkileşimleri'],
};

test('Gizlilik: iOS bildirimi, App Store yanıtı ve Play\'in veri güvenliği aynı sınıflarda', () => {
  const manifest = read('ios-lite/App/Resources/PrivacyInfo.xcprivacy');
  const types = [...manifest.matchAll(/<string>NSPrivacyCollectedDataType(?!Purpose)(\w+)<\/string>/g)].map((match) => match[1]!);
  assert.deepEqual([...types].sort(), Object.keys(PRIVACY).sort(), 'PrivacyInfo.xcprivacy sınıfları');
  assert.doesNotMatch(manifest, /<key>NSPrivacyTracking<\/key>\s*<true\/>/);
  const table = section(storeReadme, 'Uygulama gizliliği (App Privacy) ve veri güvenliği (Data safety)');
  const playAnswers = androidReadme.slice(androidReadme.indexOf('**Veri güvenliği (Data safety)**'));
  for (const [type, [appStore, play]] of Object.entries(PRIVACY)) {
    assert.ok(table.includes(`**${appStore}**`) && table.includes(`**${play}**`), `mağaza tablosunda ${type} satırı`);
    assert.ok(playAnswers.toLowerCase().includes(play.toLowerCase()), `Play yanıtlarında "${play}" (${type})`);
  }
});

test('Mağaza görselleri: her başlık üç dilde ve iki satıra sığıyor', () => {
  assert.deepEqual(LANGS, ['tr', 'en', 'de']);
  for (const [name, specs] of Object.entries({ PHONE, PLAY, IPAD })) {
    assert.ok(specs.length >= 4, `${name}: en az dört görsel`);
    for (const spec of specs) {
      for (const lang of LANGS) {
        const caption = (spec as Record<string, string>)[lang];
        assert.ok(caption, `${name} ${spec.shot}: ${lang} başlığı yok`);
        assert.ok(caption.length <= 40, `${name} ${spec.shot} ${lang}: "${caption}" (${caption.length} > 40)`);
      }
    }
  }
});

test('Mağaza görselleri: her başlığın karesi CI\'da üç dilde çekiliyor', () => {
  const ios = read('ios-lite/App/ci/screenshots.sh');
  const iphoneShots = new Set([...ios.matchAll(/^(?:WAIT=\d+ )?shot ([\w-]+) /gm)].map((match) => match[1]!));
  for (const lang of LANGS) for (const spec of PHONE) assert.ok(iphoneShots.has(`${lang}-${spec.shot}`), `iOS karesi yok: ${lang}-${spec.shot}`);
  // 13" iPad: mağaza döngüsü her dili ve her kareyi çekiyor.
  assert.match(ios, new RegExp(`for lang in ${LANGS.join(' ')}; do`));
  for (const spec of IPAD) assert.match(ios, new RegExp(`shot "store-ipad-\\$lang-${spec.shot}"`), `iPad karesi yok: ${spec.shot}`);
  // Play: web sürümünün `play-<dil>-<ad>` kareleri.
  const e2e = read('tools/lite-web-e2e.mjs');
  const play = /\.\.\.\[([^\]]+)\]\.flatMap\(\(lang\) => \[([^\]]+)\]\.map/.exec(e2e);
  assert.ok(play, 'lite-web-e2e.mjs: play kareleri bulunamadı');
  const quoted = (list: string) => [...list.matchAll(/'([\w-]+)'/g)].map((match) => match[1]!);
  assert.deepEqual(quoted(play[1]!), LANGS, 'Play karelerinin dilleri');
  for (const spec of PLAY) assert.ok(quoted(play[2]!).includes(spec.shot), `Play karesi yok: ${spec.shot}`);
  // CI'ın mağaza işi eksik karede kırmızı.
  assert.match(read('.github/workflows/lite-store.yml'), /store-shots\.mjs --strict/);
});
