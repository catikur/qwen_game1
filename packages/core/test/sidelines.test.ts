import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BUILDING_BY_ID, GOOD_BY_ID } from '@capital/content';
import { createNewGame } from '../src/index';
import type { BuildingInstance } from '../src/types';
import { producerValue, topRival } from './sidelinesRun';

describe('yan iş kollarının ölçümü (Tur 115)', () => {
  test('rakip üreticinin değeri kendi zincirine verdiği malı da sayıyor (Codex #147)', () => {
    const state = createNewGame({ seed: 1, companyName: 'Ölçüm AŞ' });
    const def = BUILDING_BY_ID['coffee_estate']!;
    const good = def.outputGoodId!;
    const building = (defId: string, producedUnits: number): BuildingInstance => ({
      id: defId,
      defId,
      tileId: 0,
      districtId: state.map.tiles[0]!.districtId,
      companyId: 'rakip',
      priceMultiplier: 1,
      autoPrice: true,
      builtDay: 1,
      stocked: [],
      focus: null,
      last: { unitsSold: 0, capacityUsed: 0, revenue: 0, cogs: 0, upkeep: 0, wages: 0, profit: 0, share: 0, producedUnits, soldToMarket: 0 },
    });
    // Bütün üretimini kendi kavurmahanesine veren ünite: pazara satış yok, ciro 0.
    const producer = building(def.id, 10);
    const spot = state.market.spot[good] ?? GOOD_BY_ID[good]!.basePrice;
    assert.ok(spot > 0);
    assert.equal(producerValue(state, producer), 10 * spot);
    // Üretmeyen bina (mağaza) sayılmıyor.
    const outlet = building('cafe', 0);
    assert.equal(producerValue(state, outlet), 0);
  });

  test('en büyük rakip zaferin ölçüsüyle, net değerle seçiliyor ve oranlanıyor (Tur 119)', () => {
    const state = createNewGame({ seed: 1, companyName: 'Ölçüm AŞ' });
    const player = state.companies[state.playerCompanyId]!;
    const [leader, issuer] = Object.values(state.companies).filter((company) => !company.isPlayer);
    for (const company of Object.values(state.companies)) company.netWorth = 1;
    player.netWorth = 100;
    leader!.netWorth = 90;
    // Savunmada hisse çıkaran rakip: şirket değeri 160, kurucunun payı 80.
    issuer!.netWorth = 80;
    issuer!.shareCount = 2000;
    issuer!.investorShares = 1000;
    assert.deepEqual(topRival(state), { name: leader!.name, ratio: 0.9 });
  });
});
