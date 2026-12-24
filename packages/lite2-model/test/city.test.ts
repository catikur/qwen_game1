import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, CHAINS, FAMILY_IDS, NEWS, NEWS_IDS, SPECIAL_IDS, cityOffers, describeCity, neighbours, type City, type Pool } from '../src/index';

const POOL: Pool = { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] };
const CITIES: City[] = Array.from({ length: 500 }, (_, seed) => describeCity(seed + 1, POOL));

test('deste: 12 farklı bina, üç ailenin dokuzu ve üç özel', () => {
  for (const city of CITIES) {
    assert.equal(new Set(city.deck).size, 12);
    assert.equal(city.families.length, 3);
    assert.deepEqual(city.deck.filter((k) => BUILDINGS[k].family).sort(), city.families.flatMap((f) => [...CHAINS[f]]).sort());
    assert.equal(city.deck.filter((k) => BUILDINGS[k].role === 'special').length, 3);
    assert.ok(city.families.includes(city.common) && city.families.includes(city.rare) && city.common !== city.rare);
  }
});

test('üç aile ve üç özel binalı oyuncuda deste hep onlar', () => {
  const pool: Pool = { families: ['bread', 'coffee', 'fashion'], specials: ['house', 'park', 'turbine'] };
  for (let seed = 0; seed < 50; seed++) {
    const city = describeCity(seed, pool);
    assert.deepEqual([...city.families].sort(), ['bread', 'coffee', 'fashion']);
    assert.deepEqual([...city.specials].sort(), ['house', 'park', 'turbine']);
  }
});

test('su 2–4 karo, bitişik ve kenarda', () => {
  for (const city of CITIES) {
    const water = city.land.flatMap((land, i) => (land === 'water' ? [i] : []));
    assert.ok(water.length >= 2 && water.length <= 4, `su ${water.length}`);
    const reach = new Set([water[0]!]);
    for (const i of reach) for (const j of neighbours(i, city.size)) if (water.includes(j)) reach.add(j);
    assert.equal(reach.size, water.length, 'su bitişik değil');
    for (const i of water) assert.ok(neighbours(i, city.size).length < 4, 'su kenarda değil');
  }
});

test('meydan her şehirde var; destenin ham maddesinin toprağı da', () => {
  const soil = { wheat: 'fertile', cotton: 'fertile', coffeefarm: 'hill', ranch: 'grove', silicon: 'hill', solar: 'fertile', mine: 'hill', alloy: 'road' } as const;
  for (const city of CITIES) {
    assert.ok(city.land.includes('plaza'));
    for (const [raw, land] of Object.entries(soil)) if (city.deck.includes(raw as keyof typeof soil)) assert.ok(city.land.includes(land), `${raw} için ${land} yok`);
    assert.ok(city.land.filter((land) => land === null).length >= 8, 'boş düz arsa az');
  }
});

test('aynı tohum aynı şehir; kural sayısı 2 ise iki farklı kural', () => {
  assert.deepEqual(describeCity(42, POOL), describeCity(42, POOL));
  for (let seed = 0; seed < 50; seed++) assert.equal(new Set(describeCity(seed, POOL, 2).rules).size, 2);
  assert.deepEqual({ ...describeCity(9, POOL, 2), rules: [] }, { ...describeCity(9, POOL, 1), rules: [] }, 'kural sayısı şehrin gerisini değiştirmiyor');
});

test('sekiz aileden 56 ayrı üçlü çıkıyor, her aile şehirlerin %30–45\'inde', () => {
  assert.equal(new Set(CITIES.map((c) => [...c.families].sort().join())).size, 56);
  for (const f of FAMILY_IDS) {
    const share = CITIES.filter((c) => c.families.includes(f)).length / CITIES.length;
    assert.ok(share > 0.3 && share < 0.45, `${f} ${share}`);
  }
});

test('üç adayın rakibi, kuralı ve adı farklı', () => {
  for (let seed = 0; seed < 200; seed++) {
    const offers = cityOffers(seed, POOL);
    assert.equal(offers.length, 3);
    for (const key of ['rival', 'name'] as const) assert.equal(new Set(offers.map((c) => c[key])).size, 3, key);
    assert.equal(new Set(offers.map((c) => c.rules[0])).size, 3);
    for (const offer of offers) assert.deepEqual(offer, describeCity(offer.seed, POOL), 'aday kendi tohumundan yeniden kuruluyor');
  }
});

test('her destede en az sekiz haber çıkabiliyor', () => {
  for (const city of CITIES) {
    const open = NEWS_IDS.filter((id) => NEWS[id].needs.length === 0 || NEWS[id].needs.some((k) => city.deck.includes(k)));
    assert.ok(open.length >= 8, `${open.length}`);
  }
});

test('neighbours: köşede 2, kenarda 3, içeride 4; satır taşmıyor', () => {
  assert.deepEqual([...neighbours(0, 5)].sort((a, b) => a - b), [1, 5]);
  assert.deepEqual([...neighbours(4, 5)].sort((a, b) => a - b), [3, 9]);
  assert.equal(neighbours(2, 5).length, 3);
  assert.deepEqual([...neighbours(12, 5)].sort((a, b) => a - b), [7, 11, 13, 17]);
});

test('oyuncunun açtıklarının sırası şehri değiştirmiyor', () => {
  for (let seed = 0; seed < 200; seed++) assert.deepEqual(describeCity(seed, { families: [...POOL.families].reverse(), specials: [...POOL.specials].reverse() }), describeCity(seed, POOL));
});
