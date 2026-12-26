/**
 * Bugünkü Lite'ın iOS CI'ı Xcode projesini sabit sürümlü bir araçla üretiyor.
 * Gönderim Tur 130c'den beri yeni pakette (`apps/lite2-app/test/release.test.ts`),
 * orada XcodeGen yok.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');

test('XcodeGen sabit commit\'ten, bağımlılıkları kilitli; Homebrew yok (Cursor #119)', () => {
  const script = read('ios-lite/App/ci/xcodegen.sh');
  assert.match(script, /^TAG=\d+\.\d+\.\d+$/m);
  assert.match(script, /^COMMIT=[0-9a-f]{40}$/m);
  assert.match(script, /if \[ "\$ACTUAL" != "\$COMMIT" \]; then[\s\S]*?exit 1/);
  assert.equal(script.match(/swift build -c release --force-resolved-versions /g)?.length, 2, 'derleme ve yol, ikisi de kilitli');
  const ci = read('.github/workflows/ios-lite.yml');
  const device = ci.slice(ci.indexOf('name: Uygulama · cihaz derlemesi (App Store)'));
  assert.ok(device.includes('XCODEGEN=$(bash ios-lite/App/ci/xcodegen.sh)'));
  // Bugbot #119: betiğin hatası adımı kırmızıya çeviriyor (echo içindeki $(…) yutmuyor).
  const body = device.slice(0, device.indexOf('name: Proje'));
  assert.ok(body.includes('set -euo pipefail\n          XCODEGEN=$(bash ios-lite/App/ci/xcodegen.sh)\n'), 'atama kendi satırında, set -e altında');
  assert.ok(body.includes('test -x "$XCODEGEN"'), 'yol denetleniyor');
  assert.ok(!body.includes('echo "XCODEGEN=$(bash'), 'echo içinde $(…) yok');
  assert.ok(device.includes('"$XCODEGEN" generate'));
  assert.ok(!device.slice(0, device.indexOf('Paket denetimi')).includes('brew install xcodegen'));
});
