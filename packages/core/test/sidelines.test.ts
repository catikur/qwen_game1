import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BUILDING_BY_ID, GOOD_BY_ID } from '@capital/content';
import { createNewGame } from '../src/index';
import type { BuildingInstance } from '../src/types';
import { producerValue } from './sidelinesRun';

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
});
