/** Holding (docs/LITE-2-TASARIMI.md §4.5): harita, kâr payı, açılımlar, ustalar, dönüş olayı, adaylar. Saat hep dışarıdan. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVENTS,
  EVENT_IDS,
  FAMILY_IDS,
  FIRST_CITY,
  HOLDING,
  MASTER_IDS,
  OPENING_IDS,
  SHOP_MASTER,
  SPECIAL_IDS,
  answer,
  cityOf,
  collect,
  comeBack,
  dividend,
  eventGain,
  hire,
  hires,
  inherit,
  lookOf,
  newHolding,
  nextCities,
  openUp,
  openings,
  own,
  pastCapital,
  pending,
  poolOf,
  rateOf,
  readHolding,
  readLook,
  saleCapital,
  sellCity,
  sizeOf,
  slots,
  startCity,
  suggestTeam,
  touch,
  validSetup,
  type CitySize,
  type Holding,
  type MasterId,
  type OpeningId,
  type Sold,
} from '../src/index';
import { randomGame, setup } from './play';

const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 25, 9);
const ROOT = 77;
const sold = (stars: Sold['stars'] = 2, size: CitySize = 'town', no = 1): Sold => ({ no, name: no % 12, value: 5000, rival: 3000, stars, size, look: '' });
/** `cities` şehir satmış, T0'da kâr payını yeni toplamış holding. */
const owning = (...cities: Sold[]): Holding => ({ ...newHolding(T0), cities });
const rich = (h: Holding = newHolding(T0)): Holding => ({ ...h, capital: 1e6 });
/** Kilidi açılanlardan başlayarak hepsini açar. */
function openAll(h: Holding, until = OPENING_IDS.length): Holding {
  let next = h;
  while (next.opened.length < until) next = openUp(next, openings(next).find((o) => o.state === 'ready')!.id)!;
  return next;
}

describe('satış', () => {
  test('sermaye ve saatlik kâr payı yıldızla ve büyüklükle artıyor', () => {
    for (const size of ['town', 'city', 'metro'] as const) {
      assert.ok(saleCapital(size, 1) < saleCapital(size, 2) && saleCapital(size, 2) < saleCapital(size, 3));
      assert.ok(dividend(sold(1, size)) > 0 && dividend(sold(1, size)) < dividend(sold(2, size)) && dividend(sold(2, size)) < dividend(sold(3, size)));
    }
    for (const stars of [1, 2, 3] as const) {
      assert.ok(saleCapital('town', stars) < saleCapital('city', stars) && saleCapital('city', stars) < saleCapital('metro', stars));
      assert.ok(dividend(sold(stars, 'town')) < dividend(sold(stars, 'city')) && dividend(sold(stars, 'city')) < dividend(sold(stars, 'metro')));
    }
    // Büyüklük bir seçim: kaybedilen büyük şehir kusursuz kasabadan az, kazanılanı belirgin çok veriyor.
    for (const size of ['city', 'metro'] as const) assert.ok(saleCapital(size, 1) < saleCapital('town', 3), size);
    assert.ok(saleCapital('city', 3) > 1.3 * saleCapital('town', 3) && saleCapital('metro', 3) > 1.6 * saleCapital('town', 3));
    assert.equal(rateOf(owning(sold(1), sold(3, 'metro'))), dividend(sold(1)) + dividend(sold(3, 'metro')));
  });

  test('biten şehir haritaya giriyor: adı, değeri, yıldızı, büyüklüğü ve görünüşü; bir usta borcu doğuyor', () => {
    for (const over of [{}, { rules: 2 }, { kind: 'metro' }] as const) {
      const { game } = randomGame(setup(8, { ...over, no: 4, pool: poolOf(openAll(rich(), 6)), edition: 3 }), 2);
      const h = sellCity(newHolding(T0), game, T0 + HOUR);
      const city = h.cities[0]!;
      assert.deepEqual([city.no, city.name, city.size], [4, game.city.name, sizeOf(game.setup)]);
      assert.ok(Number.isInteger(city.value) && Number.isInteger(city.rival));
      assert.deepEqual([h.capital, h.owed, h.cities.length], [saleCapital(city.size, city.stars), 1, 1]);
      assert.deepEqual(readLook(city.look, game.city.size).map((tile) => (tile && typeof tile === 'object' ? { k: tile.k, l: tile.l } : tile)), game.tiles.map((tile, i) => {
        const mine = own(tile);
        return mine ? { k: mine.k, l: mine.l } : tile ? 'rival' : game.city.land[i] === 'water' ? 'water' : null;
      }));
    }
  });

  test('ilk şehrin satışı, tek yıldızla bile, dördüncü aileyi açmaya yetiyor', () => {
    const { game } = randomGame(FIRST_CITY, 3);
    const h = sellCity(newHolding(T0), game, T0);
    const poorest = { ...h, capital: saleCapital('town', 1) };
    for (const family of FAMILY_IDS.slice(3)) assert.ok(openUp(poorest, family), family);
  });

  test('bozuk görünüş boş dönüyor, ekranı düşürmüyor', () => {
    assert.deepEqual(readLook('', 5), []);
    assert.deepEqual(readLook('a1', 5), []);
    assert.deepEqual(readLook('?'.repeat(25), 5), []);
    assert.equal(readLook('.'.repeat(36), 6).length, 36);
    assert.ok(lookOf(randomGame(FIRST_CITY, 3).game).length <= 50);
  });
});

describe('kâr payı', () => {
  const h = owning(sold(2), sold(3, 'city'));
  const rate = rateOf(h);

  test('gerçek saatle birikiyor, 24 saatte doluyor ve orada duruyor', () => {
    assert.deepEqual(pending(h, T0), { amount: 0, full: 0 });
    assert.deepEqual(pending(h, T0 + 10 * HOUR), { amount: Math.floor(10 * rate), full: 10 / 24 });
    for (const hours of [24, 25, 300]) assert.deepEqual(pending(h, T0 + hours * HOUR), { amount: 24 * rate, full: 1 });
  });

  test('toplanınca sermayeye geçiyor, sayaç baştan; hemen ardından bir daha toplanamıyor', () => {
    const now = T0 + 5 * HOUR;
    const next = collect(h, now);
    assert.equal(next.capital, Math.floor(5 * rate));
    assert.equal(pending(next, now).amount, 0);
    assert.equal(collect(next, now).capital, next.capital);
    assert.equal(pending(next, now + 24 * HOUR).amount, 24 * rate);
  });

  test('sık toplayan küsuratını yitirmiyor', () => {
    let next = h;
    for (let n = 1; n <= 24 * 60; n++) next = collect(next, T0 + n * 60_000);
    assert.ok(Math.abs(next.capital - 24 * rate) <= 1, `${next.capital} · ${24 * rate}`);
  });

  test('yeni satış geçmişe dönük kazandırmıyor; satıştan sonra yeni hızla sürüyor', () => {
    const { game } = randomGame(FIRST_CITY, 3);
    const later = sellCity(h, game, T0 + 10 * HOUR);
    assert.equal(pending(later, T0 + 10 * HOUR).amount, Math.floor(10 * rate));
    assert.equal(pending(later, T0 + 12 * HOUR).amount, Math.floor(10 * rate + 2 * rateOf(later)));
    assert.equal(pending(later, T0 + 90 * HOUR).amount, Math.floor(10 * rate + 14 * rateOf(later)), 'sınır son toplamadan 24 saat');
  });

  test('saat geri alınırsa ne kazanç ne kayıp; ileri alınıp düzeltilince sayaç donup kalmıyor', () => {
    const back = touch({ ...h, stored: 0 }, T0 + 6 * HOUR);
    assert.equal(pending(back, T0 + 2 * HOUR).amount, Math.floor(6 * rate), 'biriken duruyor');
    const fixed = touch(back, T0 - 500 * HOUR);
    assert.equal(pending(fixed, T0 - 500 * HOUR).amount, Math.floor(6 * rate));
    assert.equal(pending(fixed, T0 - 497 * HOUR).amount, Math.floor(9 * rate));
    assert.equal(pending(fixed, T0 - 400 * HOUR).amount, 24 * rate);
    for (const now of [0, T0 - HOUR, T0 + 1e13]) {
      const { amount, full } = pending(back, now);
      assert.ok(Number.isFinite(amount) && amount >= 0 && amount <= 24 * rate && full >= 0 && full <= 1, `${now}`);
    }
  });
});

describe('açılımlar', () => {
  test('21 açılım: beş aile, beş özel bina, sekiz uzmanlık, büyükşehir, iki usta yeri', () => {
    const list = openings(newHolding(T0));
    assert.equal(list.length, 21);
    assert.deepEqual(list.map((o) => o.id), [...OPENING_IDS]);
    const pool = poolOf(newHolding(T0));
    assert.deepEqual(pool, { families: ['bread', 'coffee', 'fashion'], specials: ['house', 'park', 'turbine'], specs: [] });
    const all = poolOf(openAll(rich()));
    assert.deepEqual([[...all.families].sort(), [...all.specials].sort(), [...all.specs!].sort()], [[...FAMILY_IDS].sort(), [...SPECIAL_IDS].sort(), [...FAMILY_IDS].sort()]);
  });

  test('her açılım sonrakini pahalandırıyor; parası düşüyor, sermaye eksiye inmiyor', () => {
    let h = rich();
    const price = (id: OpeningId): number => openings(h).find((o) => o.id === id)!.price;
    let last = price('aviation');
    for (const id of ['tech', 'market', 'spec-bread', 'slot2', 'metro'] as const) {
      const cost = price(id);
      const next = openUp(h, id)!;
      assert.equal(next.capital, h.capital - cost);
      h = next;
      assert.ok(price('aviation') > last && Number.isInteger(price('aviation')));
      last = price('aviation');
    }
    const poor = { ...h, capital: last - 1 };
    assert.equal(openings(poor).find((o) => o.id === 'aviation')!.state, 'poor');
    assert.equal(openUp(poor, 'aviation'), null);
    assert.equal(openUp({ ...h, capital: last }, 'aviation')!.capital, 0);
    assert.equal(openUp(h, 'tech'), null, 'açık olan bir daha alınmıyor');
  });

  test('kapalı ailenin uzmanlığı, ikincisiz üçüncü usta yeri ve üç aileyle büyükşehir kilitli; neyi beklediği belli', () => {
    const h = rich();
    const of = (g: Holding, id: OpeningId): [string, unknown] => {
      const { state, needs } = openings(g).find((o) => o.id === id)!;
      return [state, needs];
    };
    assert.deepEqual(of(h, 'spec-auto'), ['locked', 'auto']);
    assert.deepEqual(of(h, 'spec-bread'), ['ready', undefined]);
    assert.deepEqual(of(h, 'slot3'), ['locked', 'slot2']);
    assert.deepEqual(of(h, 'metro'), ['locked', 'family']);
    for (const id of ['spec-auto', 'slot3', 'metro'] as const) assert.equal(openUp(h, id), null);
    const more = openUp(openUp(h, 'auto')!, 'slot2')!;
    for (const id of ['spec-auto', 'slot3', 'metro'] as const) assert.deepEqual(of(more, id), ['ready', undefined]);
    assert.deepEqual([slots(h), slots(more), slots(openUp(more, 'slot3')!)], [1, 2, 3]);
  });
});

describe('ustalar', () => {
  test('her satışın sonunda sahip olmadığın üç ustadan biri; ailesi kapalı usta çıkmıyor; aynı teklif yenilemeyle değişmiyor', () => {
    for (let root = 0; root < 200; root++) {
      const h = { ...owning(sold()), owed: 1, masters: ['baker'] as MasterId[] };
      const offer = hires(h, root);
      assert.equal(new Set(offer).size, 3);
      assert.deepEqual(hires(h, root), offer);
      for (const id of offer) assert.ok(!['baker', 'cobbler', 'coder', 'electrician', 'mechanic', 'pilot'].includes(id), id);
      const next = hire(h, root, offer[1]!)!;
      assert.deepEqual([next.masters, next.owed], [['baker', offer[1]], 0]);
      assert.deepEqual(hires(next, root), []);
      assert.equal(hire(next, root, offer[0]!), null, 'borç bitince seçim yok');
      assert.equal(hire(h, root, 'pilot'), null, 'teklifte olmayan');
    }
  });

  test('on altısı da toplanabiliyor; sonrasında boş teklif çıkmıyor ve borç oyunu kilitlemiyor', () => {
    let h: Holding = openAll(rich());
    for (let n = 0; n < 16; n++) {
      h = { ...h, owed: 1 };
      const offer = hires(h, 5);
      assert.equal(offer.length, Math.min(3, 16 - n));
      h = hire(h, 5, offer[0]!)!;
    }
    assert.deepEqual([...h.masters].sort(), [...MASTER_IDS].sort());
    assert.deepEqual(hires({ ...h, owed: 3 }, 5), []);
  });

  test('takım: yalnız eldeki ustalardan, yer sayısı kadar; önerilen bu destede işi olandan başlıyor', () => {
    const h = openUp(rich({ ...newHolding(T0), masters: ['cobbler', 'accountant', 'baker', 'barista'] }), 'slot2')!;
    const next = nextCities(h, ROOT)[0]!;
    assert.equal(startCity(h, next, ['baker', 'barista', 'accountant']), null, 'iki yer var');
    assert.equal(startCity(h, next, ['pilot']), null);
    assert.equal(startCity(h, next, ['baker', 'baker']), null);
    const team = suggestTeam(h, cityOf(next));
    assert.equal(team.length, 2);
    const city = cityOf(next);
    assert.ok(!team.includes('cobbler') || city.deck.includes('shoe'), 'destede olmayan dükkânın ustası öne geçmiyor');
    const started = startCity(h, next, team)!;
    assert.deepEqual(started.setup.masters, team);
    assert.ok(validSetup(started.setup));
    assert.ok(Object.values(SHOP_MASTER).length === 8);
  });
});

describe('sen yokken', () => {
  const h = owning(sold(2), sold(3, 'town', 2));

  test('dört saatten uzun ayrılıkta bir olay; kısa ayrılıkta, satılmış şehir yokken ya da bekleyen olay varken yenisi yok', () => {
    assert.equal(comeBack(h, ROOT, T0 + 4 * HOUR - 1).event, null);
    const back = comeBack(h, ROOT, T0 + 4 * HOUR);
    assert.ok(back.event && back.event.city < 2 && EVENT_IDS.includes(back.event.id));
    assert.equal(comeBack(newHolding(T0), ROOT, T0 + 99 * HOUR).event, null);
    const again = comeBack(back, ROOT, T0 + 40 * HOUR);
    assert.deepEqual([again.event, again.events], [back.event, back.events], 'cevaplanana dek aynısı');
    assert.equal(comeBack(comeBack(h, ROOT, T0 + HOUR), ROOT, T0 + 4.5 * HOUR).event, null, 'araya giren uğrama ayrılığı bölüyor');
    assert.equal(comeBack(h, ROOT, T0 - 90 * HOUR).event, null, 'geri alınmış saat olay getirmiyor');
  });

  test('iki seçenek: sermaye ya da sıradaki şehre yardım; ikisi birden değil, ikinci kez değil', () => {
    const back = comeBack(h, ROOT, T0 + 9 * HOUR);
    const gain = eventGain(back);
    assert.ok(Number.isInteger(gain) && gain > 0);
    const cash = answer(back, 0)!;
    assert.deepEqual([cash.capital, cash.help, cash.event], [back.capital + gain, null, null]);
    const helped = answer(back, 1)!;
    assert.deepEqual([helped.capital, helped.help, helped.event], [back.capital, EVENTS[back.event!.id], null]);
    assert.equal(answer(cash, 0), null);
  });

  test('sekiz olay sırayla dönüyor, aynısı art arda gelmiyor', () => {
    let now = T0;
    let next = h;
    const seen: string[] = [];
    for (let n = 0; n < 40; n++) {
      now += 5 * HOUR;
      next = comeBack(next, ROOT, now);
      seen.push(next.event!.id);
      next = answer(next, 0)!;
    }
    assert.equal(new Set(seen.slice(0, 8)).size, 8);
    seen.forEach((id, n) => assert.ok(!n || id !== seen[n - 1], `${n}: ${id}`));
  });

  test('yardım başlanan ilk şehre gidiyor ve tükeniyor', () => {
    const helped: Holding = { ...h, help: 'flyers' };
    const { holding, setup: first } = startCity(helped, nextCities(helped, ROOT)[0]!, [])!;
    assert.deepEqual([first.help, holding.help], ['flyers', null]);
    assert.equal(startCity(holding, nextCities(holding, ROOT)[0]!, [])!.setup.help, undefined);
  });
});

describe('sıradaki şehir', () => {
  const after = (n: number, over: Partial<Holding> = {}): Holding => ({ ...newHolding(T0), cities: Array.from({ length: n }, (_, i) => ({ ...sold(2, 'town', i + 1), name: i % 40 })), ...over });
  const kinds = (h: Holding): CitySize[] => nextCities(h, ROOT).map(sizeOf);

  test('üç aday: önce kasabalar, üçüncü satıştan sonra şehir, açılınca büyükşehir', () => {
    for (const n of [0, 1, 2]) assert.deepEqual(kinds(after(n)), ['town', 'town', 'town']);
    for (const n of [3, 4, 30]) assert.deepEqual([...new Set(kinds(after(n)))].sort(), ['city', 'town']);
    const big = after(5, { opened: ['tech', 'metro'] });
    assert.deepEqual(kinds(big).sort(), ['city', 'metro', 'town']);
    for (const n of [1, 2]) assert.deepEqual(kinds(after(n, { opened: ['tech', 'metro'] })), ['town', 'town', 'metro'], 'parası verilen büyükşehir hemen adaylarda');
  });

  test('adayların adı, rakibi ve ilk kuralı farklı; adı haritadaki son şehirlerde yok; kurulumu geçerli', () => {
    for (let root = 0; root < 60; root++) {
      for (const n of [0, 3, 12, 55]) {
        const h = after(n, n > 3 ? { opened: ['tech', 'metro', 'spec-tech', 'market'] } : {});
        const next = nextCities(h, root);
        assert.deepEqual(nextCities(h, root), next);
        const cities = next.map(cityOf);
        for (const key of ['name', 'rival'] as const) assert.equal(new Set(cities.map((c) => c[key])).size, 3, key);
        assert.equal(new Set(cities.map((c) => c.rules[0])).size, 3);
        const late = h.cities.slice(-20).map((c) => c.name);
        for (const city of cities) assert.ok(!late.includes(city.name));
        for (const s of next) assert.ok(validSetup(s) && s.no === n + 1 && s.edition === 3);
      }
    }
  });

  test('en son açılan bina ya da uzmanlık en az bir adayın destesinde', () => {
    for (let root = 0; root < 60; root++) {
      const base: OpeningId[] = ['leather', 'tech', 'energy', 'auto', 'market', 'depot', 'billboard', 'harbor'];
      for (const last of ['aviation', 'cityhall', 'spec-leather'] as const) {
        const cities = nextCities(after(9, { opened: [...base, last] }), root).map(cityOf);
        const wanted = last === 'spec-leather' ? 'leather' : last;
        assert.ok(cities.some((c) => (c.families as string[]).includes(wanted) || (c.specials as string[]).includes(wanted)), `${root} ${last}`);
      }
    }
  });
});

describe('eski oyundan gelen holding', () => {
  test('bir kez sermaye: yıldıza göre 500 ile 2.000 arası', () => {
    const h = inherit(newHolding(T0), 37)!;
    assert.deepEqual([h.past, h.capital], [37, 870]);
    assert.deepEqual([0, 146, 5000].map(pastCapital), [500, 1960, 2000]);
    // Öbür cihazın eski kaydında daha çok yıldız varmış: yalnız farkı.
    assert.deepEqual([inherit(h, 90)!.past, inherit(h, 90)!.capital, inherit({ ...h, capital: 5 }, 5000)!.capital], [90, 1400, 1135]);
    assert.deepEqual([inherit(h, 37), inherit(h, 5)], [null, null]);
    assert.equal(inherit(owning(sold()), 37)!.cities.length, 1);
  });

  test('haritada saatte 2 kâr payı; ilk satışla başlıyor, geçmişi yok', () => {
    const { game } = randomGame(FIRST_CITY, 3);
    const h = inherit(newHolding(T0), 37)!;
    const later = touch(h, T0 + 10 * HOUR);
    assert.deepEqual([rateOf(later), pending(later, T0 + 20 * HOUR).amount, later.stored], [0, 0, 0]);
    const next = sellCity(later, game, T0 + 20 * HOUR);
    assert.equal(pending(next, T0 + 20 * HOUR).amount, 0);
    assert.equal(rateOf(next), dividend(next.cities[0]!) + 2);
    assert.equal(pending(next, T0 + 30 * HOUR).amount, 10 * rateOf(next));
  });

  test('adayları, usta tekliflerini ve dönüş olayını değiştirmiyor', () => {
    const h = { ...owning(sold(), sold(3)), owed: 1 };
    const old = inherit(h, 37)!;
    assert.deepEqual(nextCities(old, ROOT), nextCities(h, ROOT));
    assert.deepEqual(hires(old, ROOT), hires(h, ROOT));
    assert.deepEqual(comeBack(old, ROOT, T0 + 9 * HOUR).event, comeBack(h, ROOT, T0 + 9 * HOUR).event);
  });

  test('kayıttan: yoksa ya da bozuksa null', () => {
    const read = (past: unknown) => readHolding(JSON.parse(JSON.stringify({ ...newHolding(T0), past })), T0).past;
    assert.deepEqual([undefined, null, -1, 1.5, 'x', 0, 37].map(read), [null, null, null, null, null, 0, 37]);
  });
});

describe('kayıttan okuma', () => {
  test('kendi yazdığını aynen okuyor', () => {
    const { game } = randomGame(FIRST_CITY, 3);
    const h = comeBack(sellCity(openAll(rich(), 5), game, T0), ROOT, T0 + 9 * HOUR);
    assert.deepEqual(readHolding(JSON.parse(JSON.stringify(h)), T0 + 9 * HOUR), h);
  });

  test('bozuk alan başlangıç değerine dönüyor, sağlam satışlar ve açılımlar duruyor', () => {
    const bad = {
      capital: -5, opened: ['tech', 'yok', 'tech', 'spec-tech'], masters: ['baker', 3, 'baker', 'pilot'], owed: 1.5,
      cities: [sold(2), { ...sold(2), stars: 4 }, null, { ...sold(3), size: 'dev' }, { ...sold(1), look: 9 }],
      stored: Infinity, since: 'dün', at: null, seen: NaN, event: { id: 'cold', city: 0 }, events: -1, help: 'shift',
    };
    const h = readHolding(bad, T0);
    assert.deepEqual([h.capital, h.opened, h.masters, h.owed], [0, ['tech', 'spec-tech'], ['baker', 'pilot'], 0]);
    assert.equal(h.cities.length, 1);
    assert.deepEqual([h.stored, h.since, h.at, h.seen, h.event, h.events, h.help], [0, T0, T0, T0, null, 0, null]);
    for (const x of [null, 7, 'x', [], {}]) assert.deepEqual(readHolding(x, T0), newHolding(T0));
  });

  test('koşulu sağlanmamış açılım atılıyor: ailesiz uzmanlık, dört ailesiz büyükşehir, ikincisiz üçüncü usta yeri', () => {
    const opened = (list: string[]): string[] => readHolding({ ...owning(sold(3)), opened: list }, T0).opened;
    assert.deepEqual(opened(['spec-tech']), []);
    assert.deepEqual(opened(['spec-tech', 'tech', 'slot3', 'metro']), ['tech', 'metro']);
    const all = openAll(rich(), OPENING_IDS.length).opened;
    assert.deepEqual(opened(all), all, 'oyunda açılan her sıra geçerli');
  });

  test('hiçbir holding aday aramasını sonsuza götürmüyor', () => {
    const h: Holding = { ...owning(sold(3)), opened: ['spec-tech'] };
    assert.equal(nextCities(h, ROOT).length, 3);
  });

  test('saat alanları ne olursa olsun sayı sonlu ve 24 saatle sınırlı', () => {
    for (const time of [0, -1e15, T0 + 1e14, 8.64e15]) {
      const h = readHolding({ ...owning(sold(3)), since: time, at: time, seen: time, stored: 1e9 }, T0);
      const { amount, full } = pending(touch(h, T0), T0 + HOUR);
      assert.ok(amount >= 0 && amount <= HOLDING.hours * rateOf(h) && full >= 0 && full <= 1, `${time}: ${amount}`);
    }
  });
});
