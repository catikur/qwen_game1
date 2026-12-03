import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LITE_MODEL, modelId } from '../src/index';
import { modelFingerprint } from './fingerprint';
import { FIXTURE_PATH, repoRoot } from './fixture-path';

/*
 * Lite modelinin izi (Tur 82). Sunucu ile istemci aynı modeli çalıştırmazsa
 * web/Android'in günlüğü başka sonuç verir, iOS'un raporu başka kuralla
 * sınanır. İstemci her istekte izini söylüyor; sunucu uyuşmazlıkta 409 dönüyor.
 *
 * Yayımlanmış her sürümün izi aşağıda. ESKİ SATIR DEĞİŞMEZ: model değişince
 * yeni sürüm ekleniyor (eski istemci "güncelle", yeni istemci eski sunucuda
 * "sunucu güncelleniyor" diyebilsin diye sürüm hep artıyor).
 */
const RELEASED: Record<number, string> = {
  1: '715b431c8dd229da',
};

test('Lite modelinin izi LITE_MODEL ile aynı (model değiştiyse sürüm artmalı)', () => {
  const fingerprint = modelFingerprint();
  assert.equal(
    fingerprint,
    LITE_MODEL.fingerprint,
    [
      `model, içerik ya da eşitleme değişti (iz ${fingerprint}). Sırayla:`,
      `1) packages/lite-model/src/version.ts: version ${LITE_MODEL.version + 1}, fingerprint '${fingerprint}'`,
      `2) bu dosyadaki RELEASED'e ${LITE_MODEL.version + 1}: '${fingerprint}' satırı (eskiler değişmez)`,
      '3) node tools/run-node-script.mjs packages/lite-model/test/write-fixtures.ts',
      '4) ios-lite/Kit/Sources/CapitalForgeLiteKit/League.swift: LiteLeague.modelVersion ve modelFingerprint',
      '5) dağıtım: önce sunucu, sonra web/Android, en son iOS (docs/YAYIN.md §4)',
    ].join('\n'),
  );
});

test('yayımlanmış sürümler: 1\'den başlayıp birer artıyor, sonuncusu LITE_MODEL, izler farklı', () => {
  const versions = Object.keys(RELEASED).map(Number);
  assert.deepEqual(
    versions,
    versions.map((_, index) => index + 1),
  );
  assert.equal(RELEASED[LITE_MODEL.version], LITE_MODEL.fingerprint, 'LITE_MODEL yayımlanmış sürümlerin sonuncusu değil');
  assert.equal(Math.max(...versions), LITE_MODEL.version);
  assert.equal(new Set(Object.values(RELEASED)).size, versions.length, 'iki sürümün izi aynı');
});

test('istemcinin istekte söylediği biçim: <sürüm>.<16 onaltılık hane>', () => {
  assert.match(modelId(), /^[1-9]\d{0,5}\.[0-9a-f]{16}$/);
  assert.equal(modelId({ version: 7, fingerprint: '0123456789abcdef' }), '7.0123456789abcdef');
});

test('iOS uygulamasının sabiti aynı iz (Swift testi macOS\'ta; bu, Linux\'ta hemen söylüyor)', () => {
  const swift = readFileSync(join(repoRoot(), 'ios-lite/Kit/Sources/CapitalForgeLiteKit/League.swift'), 'utf8');
  const version = /public static let modelVersion = (\d+)/.exec(swift)?.[1];
  const fingerprint = /public static let modelFingerprint = "([0-9a-f]{16})"/.exec(swift)?.[1];
  assert.equal(Number(version), LITE_MODEL.version, 'LiteLeague.modelVersion');
  assert.equal(fingerprint, LITE_MODEL.fingerprint, 'LiteLeague.modelFingerprint');
  const fixtures = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as { model: unknown };
  assert.deepEqual(fixtures.model, { version: LITE_MODEL.version, fingerprint: LITE_MODEL.fingerprint }, 'fikstürün model alanı (write-fixtures.ts)');
});
