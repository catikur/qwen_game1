/** Yeni açılan panelin dokunuşa kapalı ilk anı: art arda dokunuş görülmeyen bir kararı vermiyor. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUIET, Quiet } from '../src/quiet';

/** `gaps`: dokunuşların arası. Sayfa sıfırda açılıyor; hangi dokunuşlar geçti. */
function taps(kind: keyof typeof QUIET, first: number, gaps: number[]): boolean[] {
  let now = 0;
  const quiet = new Quiet(() => now);
  quiet.open(kind);
  now = first;
  return [quiet.down(now), ...gaps.map((gap) => ((now += gap), quiet.down(now)))];
}

test('çift dokunuşun ikincisi yeni panelin düğmesine basmıyor', () => {
  assert.deepEqual(taps('panel', 120, []), [false]);
  assert.deepEqual(taps('panel', 250, []), [false]);
  assert.deepEqual(taps('panel', QUIET.panel, []), [true]);
});

test('sayfada (gazete, gece, satış) bekleyiş daha uzun', () => {
  assert.ok(QUIET.sheet > QUIET.panel);
  assert.deepEqual(taps('sheet', QUIET.panel, []), [false]);
  assert.deepEqual(taps('sheet', QUIET.sheet, []), [true]);
});

test('gösteriyi hızlandırmak için durmadan dokunan, durana kadar hiçbir şey seçmiyor', () => {
  assert.deepEqual(taps('sheet', 100, Array(12).fill(230)), Array(13).fill(false));
  // Durup bakınca ilk dokunuşu geçiyor.
  assert.deepEqual(taps('sheet', 100, [230, 230, 230, 700]), [false, false, false, false, true]);
});

test('sakin dokunan beklemiyor: geçen dokunuş yeni bir bekleyiş başlatmıyor', () => {
  assert.deepEqual(taps('panel', 400, [120, 90]), [true, true, true]);
});

test('reddedilen dokunuşun tıklaması yutuluyor; klavyenin ve ekran okuyucununki geçiyor', () => {
  let now = 0;
  const quiet = new Quiet(() => now);
  quiet.open('panel');
  now = 100;
  quiet.down(now);
  assert.equal(quiet.click(0, now), true, 'klavye');
  assert.equal(quiet.click(1, now), false);
  assert.equal(quiet.click(1, now + 1100), true, 'parmağın inişini bildirmeyen ekran okuyucu kilitli kalmıyor');
});

test('ağır karede geç işlenen dokunuş kendi anına göre: panel açılmadan dokunulmuştu', () => {
  let now = 1000;
  const quiet = new Quiet(() => now);
  quiet.open('panel');
  now = 1900;
  assert.equal(quiet.down(980), false, 'panelden önce dokunulmuş, 900 ms sonra işleniyor');
  assert.equal(quiet.down(1880), true);
});

test('parmak ekrandayken açılan panele o dokunuş geçmiyor', () => {
  let now = 1000;
  const quiet = new Quiet(() => now);
  assert.equal(quiet.down(now), true, 'panel yokken inen parmak');
  assert.equal(quiet.down(now + 20), true, 'ikincisi de');
  now += 60;
  quiet.open('sheet');
  assert.equal(quiet.click(1, now), false, 'kalkışı yeni sayfaya düşüyor');
  assert.equal(quiet.click(1, now), false, 'ikincininki de');
  assert.equal(quiet.click(0, now), true, 'klavye beklemiyor');
  now += 700;
  quiet.down(now);
  assert.equal(quiet.click(1, now), true, 'sonraki dokunuş seçiyor');
});
