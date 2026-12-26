/**
 * Lite 2 modelinin izi (Tur 128). Sunucu şehri ve holdingi kendi modeliyle
 * oynatıyor; cihazdaki model başkaysa istek duruyor, günlük cihazda bekliyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LITE2_MODEL, lite2ModelId } from '../src/index';
import { lite2Fingerprint } from './fingerprint';

/** Yayımlanmış her sürümün izi. Lig açıldıktan sonra eski satır değişmez, yenisi eklenir. */
const RELEASED: Record<number, string> = {
  1: '86b12cba5780a740',
};

test('Lite 2 modelinin izi LITE2_MODEL ile aynı (model değiştiyse sürüm artmalı)', () => {
  const fingerprint = lite2Fingerprint();
  assert.equal(
    fingerprint,
    LITE2_MODEL.fingerprint,
    [
      `kural, hafta ya da holding değişti (iz ${fingerprint}). Sırayla:`,
      `1) packages/lite2-model/src/version.ts: version ${LITE2_MODEL.version + 1}, fingerprint '${fingerprint}' (sunucu hiç dağıtılmadıysa sürüm aynı kalabilir)`,
      '2) bu dosyadaki RELEASED listesine yeni satır',
      '3) dağıtım: önce sunucu, sonra oyun (docs/YAYIN.md §4)',
    ].join('\n'),
  );
});

test('sürümler 1\'den başlayıp birer artıyor, sonuncusu LITE2_MODEL', () => {
  const versions = Object.keys(RELEASED).map(Number);
  assert.deepEqual(versions, versions.map((_, index) => index + 1));
  assert.equal(Math.max(...versions), LITE2_MODEL.version);
  assert.equal(RELEASED[LITE2_MODEL.version], LITE2_MODEL.fingerprint);
  assert.equal(new Set(Object.values(RELEASED)).size, versions.length);
});

test('istekteki biçim: <sürüm>.<16 onaltılık hane>', () => {
  assert.match(lite2ModelId(), /^[1-9]\d{0,5}\.[0-9a-f]{16}$/);
  assert.equal(lite2ModelId({ version: 7, fingerprint: '0123456789abcdef' }), '7.0123456789abcdef');
});
