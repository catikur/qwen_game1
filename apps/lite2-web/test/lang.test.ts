/** Dil: sayıların üç dilde yazılışı, cihazın dili, etkin sözlük. */
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGS, formatOf, type Lang } from '../src/text/format';
import { deviceLang, lang, money, percent, setLang, tr, until } from '../src/text';

const plain = (text: string): string => text.replaceAll('\u00a0', ' ').replaceAll('\u202f', ' ');
const each = (read: (lang: Lang) => string): string[] => LANGS.map((one) => plain(read(one)));

afterEach(() => setLang('tr'));

describe('sayılar üç dilde', () => {
  test('para: birim dilin kısaltması, İngilizcede ₺ önde', () => {
    assert.deepEqual(LANGS, ['tr', 'en', 'de']);
    const cases: [number, string[]][] = [
      [0, ['0 ₺', '₺0', '0 ₺']],
      [9_999, ['9.999 ₺', '₺9,999', '9.999 ₺']],
      [12_340, ['12,3 B ₺', '₺12.3K', '12,3 Tsd. ₺']],
      [262_400, ['262 B ₺', '₺262K', '262 Tsd. ₺']],
      [-1_254_000, ['−1,25 M ₺', '−₺1.25M', '−1,25 Mio. ₺']],
    ];
    for (const [x, texts] of cases) assert.deepEqual(each((one) => formatOf(one).money(x)), texts, String(x));
    assert.deepEqual(each((one) => formatOf(one).signed(396)), ['+396 ₺', '+₺396', '+396 ₺']);
    assert.deepEqual(each((one) => formatOf(one).count(23_450)), ['23.450', '23,450', '23.450']);
  });

  test('yüzde ve kat', () => {
    assert.deepEqual(each((one) => formatOf(one).percent(0.25)), ['+%25', '+25%', '+25 %']);
    assert.deepEqual(each((one) => formatOf(one).percent(-0.13)), ['−%13', '−13%', '−13 %']);
    assert.deepEqual(each((one) => formatOf(one).pct(0.55)), ['%55', '55%', '55 %']);
    assert.deepEqual(each((one) => formatOf(one).times(2.5)), ['×2,5', '×2.5', '×2,5']);
  });

  test('saat: bugün, bu gece, yarın', () => {
    const now = new Date(2027, 0, 5, 14, 0).getTime();
    const at = (day: number, h: number): number => new Date(2027, 0, day, h, 0).getTime();
    assert.deepEqual(each((one) => formatOf(one).until(at(5, 17), now)), ['bugün 17:00’ye', '5:00 PM today', 'heute 17:00 Uhr']);
    assert.deepEqual(each((one) => formatOf(one).until(at(6, 3), now)), ['bu gece 03:00’e', '3:00 AM tonight', 'heute Nacht 03:00 Uhr']);
    assert.deepEqual(each((one) => formatOf(one).until(at(6, 17), now)), ['yarın 17:00’ye', '5:00 PM tomorrow', 'morgen 17:00 Uhr']);
    assert.deepEqual(each((one) => formatOf(one).until(at(6, 12), now)), ['yarın 12:00’ye', '12:00 PM tomorrow', 'morgen 12:00 Uhr']);
  });
});

test('cihazın dili: Türkçe, Almanca, öbürleri İngilizce', () => {
  assert.deepEqual([['tr-TR'], ['de-AT', 'en'], ['fr-FR', 'tr'], ['DE'], []].map(deviceLang), ['tr', 'de', 'en', 'de', 'en']);
});

test('dil değişince sözlük ve sayılar birlikte değişiyor', () => {
  assert.deepEqual([lang(), tr.menu, plain(money(12_340)), percent(0.25)], ['tr', 'Menü', '12,3 B ₺', '+%25']);
  setLang('en');
  assert.deepEqual([lang(), plain(money(12_340)), percent(0.25)], ['en', '₺12.3K', '+25%']);
  assert.match(until(Date.now() + 1, Date.now()), /AM|PM/);
});

test('sayısı bir olan cümleler', () => {
  const say = (n: number): string[] => LANGS.map((one) => (setLang(one), plain(tr.mastersCount(n, 16))));
  assert.deepEqual(say(1), ['16 ustadan 1 tanesi seninle.', '1 of 16 masters is with you.', '1 von 16 Meistern ist bei dir.']);
  assert.deepEqual(say(3), ['16 ustadan 3 tanesi seninle.', '3 of 16 masters are with you.', '3 von 16 Meistern sind bei dir.']);
});

test('hakkın haberi "bugün oynamadın" demiyor: gün UTC’de dönüyor, Los Angeles’ta öğleden sonra', () => {
  for (const one of LANGS) {
    setLang(one);
    assert.doesNotMatch(`${tr.notice.day} ${tr.notice.dayBody}`, /bugün|today|heute/i, one);
  }
});
