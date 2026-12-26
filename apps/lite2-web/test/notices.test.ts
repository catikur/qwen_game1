/** Bildirimler: ne zaman, kaç tane. Gece kimse uyandırılmıyor, geçmiş bir hak için haber gelmiyor. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLDING, newHolding, pending, type Holding, type Sold } from '@capital/lite2-model';
import { noticePlan, type Notice } from '../src/notices';
import { LANGS, setLang } from '../src/text';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ZONES = ['Europe/Istanbul', 'Europe/Berlin', 'America/Los_Angeles', 'Asia/Tokyo', 'Asia/Kolkata', 'Pacific/Auckland'];
const at = (iso: string): number => Date.parse(iso);
/** Bölgedeki saat, dakika olarak. */
const minutes = (ms: number, zone: string): number => {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).format(ms).split(':').map(Number);
  return h! * 60 + m!;
};
const city: Sold = { no: 1, name: 3, value: 5000, rival: 3000, stars: 2, size: 'town', look: '' };
const holding = (since: number, over: Partial<Holding> = {}): Holding => ({ ...newHolding(since), cities: [city, city, city], ...over });
const ids = (list: Notice[]): string => list.map((n) => n.id).join();
const only = (list: Notice[], id: Notice['id']): Notice => {
  const found = list.filter((n) => n.id === id);
  assert.equal(found.length, 1, `${id}: ${found.length} tane`);
  return found[0]!;
};
/** 2027-W02: pazartesi 11 Ocak'ta başlıyor, 18 Ocak 00.00'da (UTC) bitiyor. */
const WEEK_END = at('2027-01-18T00:00:00Z');
const league = (now: number, played = false) => ({ endsAt: WEEK_END, dayEndsAt: Math.floor(now / DAY) * DAY + DAY, played });

describe('sayaç', () => {
  test('dolduğu an haber veriyor, birikeni söylüyor', () => {
    const since = at('2027-01-12T09:00:00Z');
    const h = holding(since);
    const [notice, ...rest] = noticePlan({ holding: h, league: null }, since + HOUR, 'Europe/Istanbul');
    assert.equal(rest.length, 0, 'lig yokken yalnız sayaç');
    assert.deepEqual([notice!.id, notice!.at], ['meter', since + HOLDING.hours * HOUR]);
    assert.ok(notice!.body.includes(String(pending(h, notice!.at).amount)), notice!.body);
  });

  test('sayaç gece dolarsa sabah dokuzda', () => {
    for (const zone of ZONES)
      for (let h = 0; h < 24; h++) {
        const since = at('2027-01-12T00:00:00Z') + h * HOUR + 7 * 60_000;
        const full = since + HOLDING.hours * HOUR;
        const notice = only(noticePlan({ holding: holding(since), league: null }, since + HOUR, zone), 'meter');
        const [due, got] = [minutes(full, zone), minutes(notice.at, zone)];
        if (due >= 540 && due <= 1200) assert.equal(notice.at, full, zone);
        else assert.ok(got === 540 && notice.at > full && notice.at - full <= 13 * HOUR, `${zone}: ${due} dk → ${got} dk`);
      }
  });

  test('yaz saatine geçilen gecede de dokuzda', () => {
    // Berlin 28 Mart 2027 02.00'de ileri, 31 Ekim 2027 03.00'te geri alıyor.
    for (const full of ['2027-03-27T22:30:00Z', '2027-10-30T21:30:00Z']) {
      const since = at(full) - HOLDING.hours * HOUR;
      assert.equal(minutes(only(noticePlan({ holding: holding(since), league: null }, since + HOUR, 'Europe/Berlin'), 'meter').at, 'Europe/Berlin'), 540, full);
    }
  });

  test('şehir satılmamışsa, sayaç dolmuşsa ya da dolmasına yarım saat yoksa bildirim yok', () => {
    const now = at('2027-01-12T12:00:00Z');
    const full = HOLDING.hours * HOUR;
    for (const [what, h] of [['satış yok', holding(now, { cities: [] })], ['dolmuş', holding(now - full - 1)], ['dolmak üzere', holding(now - full + 20 * 60_000)]] as const)
      assert.deepEqual(noticePlan({ holding: h, league: null }, now, 'Europe/Istanbul'), [], what);
  });
});

describe('haftanın şehri', () => {
  const empty = holding(0, { cities: [] });

  test('hakkın bildirimi gününden sonra kurulmuyor, gece gelmiyor', () => {
    for (const zone of ZONES)
      for (let now = at('2027-01-11T00:10:00Z'); now < WEEK_END; now += 3 * HOUR)
        for (const played of [false, true]) {
          const facts = league(now, played);
          for (const notice of noticePlan({ holding: empty, league: facts }, now, zone)) {
            const m = minutes(notice.at, zone);
            const what = `${zone} ${new Date(now).toISOString()} ${notice.id} ${new Date(notice.at).toISOString()}`;
            // Android bildirimi bir saate kadar geciktirebiliyor: dokuzdan önce gelsin diye son kurma saati sekiz.
            assert.ok(m >= 540 && m <= 1200, `${what}: gece`);
            assert.ok(notice.at >= now + 30 * 60_000, `${what}: hemen`);
            assert.ok(notice.at < WEEK_END, `${what}: hafta bitmiş`);
            // Haber geldiği günün hakkı duruyor: bugün oynandıysa bugün gelmiyor.
            if (played) assert.ok(notice.at >= facts.dayEndsAt, `${what}: bugünkü hak kullanıldı`);
          }
        }
  });

  test('İstanbul: hak bugün duruyorsa akşam yedide, kullanıldıysa ertesi akşam', () => {
    const now = at('2027-01-12T08:00:00Z');
    const plan = (played: boolean): Notice[] => noticePlan({ holding: empty, league: league(now, played) }, now, 'Europe/Istanbul');
    assert.equal(only(plan(false), 'day').at, at('2027-01-12T16:00:00Z'));
    assert.equal(only(plan(true), 'day').at, at('2027-01-13T16:00:00Z'));
    // Akşam yediden sonra çıkan oyuncuya bugün için geç: yarınınki.
    const late = at('2027-01-12T18:00:00Z');
    assert.equal(only(noticePlan({ holding: empty, league: league(late) }, late, 'Europe/Istanbul'), 'day').at, at('2027-01-13T16:00:00Z'));
    assert.equal(only(plan(false), 'week').at, at('2027-01-17T12:00:00Z'), 'hafta: bitmesine on iki saat kala');
  });

  test('son gün yalnız haftanınki; o da oynandıysa hiçbiri', () => {
    const now = at('2027-01-17T06:30:00Z');
    assert.equal(ids(noticePlan({ holding: empty, league: league(now) }, now, 'Europe/Istanbul')), 'week');
    assert.equal(ids(noticePlan({ holding: empty, league: league(now, true) }, now, 'Europe/Istanbul')), '');
    // Cumartesi oynandı: pazarın hakkını haftanınki söylüyor.
    const saturday = at('2027-01-16T08:00:00Z');
    assert.equal(ids(noticePlan({ holding: empty, league: league(saturday, true) }, saturday, 'Europe/Istanbul')), 'week');
  });

  test('dünden kalan tabloyla: gün dönmüşse hak yine var, hafta bitmişse bildirim yok', () => {
    const now = at('2027-01-13T08:00:00Z');
    const old = league(at('2027-01-12T08:00:00Z'), true);
    assert.equal(only(noticePlan({ holding: empty, league: old }, now, 'Europe/Istanbul'), 'day').at, at('2027-01-13T16:00:00Z'));
    assert.deepEqual(noticePlan({ holding: empty, league: old }, WEEK_END + HOUR, 'Europe/Istanbul'), []);
  });
});

test('en çok üç, kimlikler ayrı, üç dilde dolu', () => {
  const now = at('2027-01-12T08:00:00Z');
  const seen = new Set<string>();
  for (const lang of LANGS) {
    setLang(lang);
    const plan = noticePlan({ holding: holding(now), league: league(now) }, now, 'Europe/Istanbul');
    assert.deepEqual(plan.map((n) => n.id).sort(), ['day', 'meter', 'week']);
    for (const { title, body } of plan) {
      assert.ok(title && body && !/undefined|NaN/.test(title + body));
      // Kilit ekranında kesilmesin.
      assert.ok(title.length <= 40 && body.length <= 110, `${lang}: ${title} | ${body}`);
      seen.add(title);
    }
  }
  setLang('tr');
  assert.equal(seen.size, 9, 'üç dilde ayrı başlıklar');
});
