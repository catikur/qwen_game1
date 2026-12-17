import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID } from '@capital/content';
import { build, buyTile, purchaseBlocker } from '../src/actions';
import { runMarketTick } from '../src/systems/market';
import { resetDailyLedgers, runProductionTick } from '../src/systems/supply';
import { createNewGame } from '../src/worldgen';
import type { BuildingInstance, GameState } from '../src/types';

/**
 * Dolu mağazanın primi (Tur 99).
 *
 * Ar-Ge ve pazarlamanın fiyat primi bölgenin boş talebiyle çarpılıyordu;
 * yayılan oyuncu boşluğu kendisi doldurunca iki bina kâra pek dokunmuyordu,
 * kalabalık bölgede de fiyat tabanda kalıp primi yutuyordu. Artık mağaza
 * dün geri çevirdiği müşteriyi kaydediyor (`excess`); müşteri geri çeviren
 * mağazada Ar-Ge ve pazarlamanın primi rekabetin fiyatının üstüne biniyor,
 * geri çevrilen müşterinin yarı ağırlığıyla.
 */

function cafeCity(): { state: GameState; cafe: BuildingInstance } {
  const state = createNewGame({ seed: 11 });
  state.flags.npcCompetition = false;
  const player = state.companies.player!;
  player.cash = 50_000_000;
  player.netWorth = 50_000_000;
  const district = state.districts.find((d) => d.archetype === 'mid_residential')!;
  const tile = state.map.tiles.find(
    (t) => t.districtId === district.id && t.kind === 'plot' && !t.structureId && !t.buildingId && !purchaseBlocker(state, t.id),
  )!;
  assert.equal(buyTile(state, 'player', tile.id).ok, true);
  assert.equal(build(state, 'player', tile.id, 'cafe').ok, true);
  const cafe = Object.values(state.buildings).find((b) => b.companyId === 'player' && b.defId === 'cafe')!;
  return { state, cafe };
}

function marketDay(state: GameState): void {
  resetDailyLedgers(state);
  runProductionTick(state);
  runMarketTick(state);
}

/**
 * Doymuş ve kalabalık bölge: boş talep yok, altı mağaza (rekabet fiyatı
 * tabanda). Kafe dün müşterisinin %40'ını geri çevirmiş.
 */
function saturated(state: GameState, cafe: BuildingInstance, research: number, excess: number, unmet = 0, outlets = 6): number {
  const copy = structuredClone(state);
  const building = copy.buildings[cafe.id]!;
  const district = copy.districts[building.districtId]!;
  district.unmet.dining = unmet;
  district.outletCount.dining = outlets;
  building.priceMultiplier = 0.95;
  building.excess = excess;
  copy.companies.player!.research.dining = research;
  runMarketTick(copy);
  return building.priceMultiplier;
}

describe('dolu mağazanın primi (Tur 99)', () => {
  test('mağaza geri çevirdiği müşteriyi kaydediyor: dolu kafede pay sıfırdan büyük, boş kapasitede sıfır', () => {
    const { state, cafe } = cafeCity();
    for (let day = 0; day < 3; day++) marketDay(state);
    assert.ok(BUILDING_BY_ID[cafe.defId]!.capacity > 0);
    assert.ok(cafe.last.capacityUsed > 0.99, `kafe dolu: %${Math.round(cafe.last.capacityUsed * 100)}`);
    assert.ok(typeof cafe.excess === 'number' && cafe.excess > 0 && cafe.excess < 1, `geri çevrilen pay: ${cafe.excess}`);
    // Kapasitesini dolduramayan mağaza kimseyi geri çevirmiyor.
    const roomy = structuredClone(state);
    for (const district of roomy.districts) district.population = Math.round(district.population / 200);
    marketDay(roomy);
    const big = roomy.buildings[cafe.id]!;
    assert.ok(big.last.capacityUsed < 0.99, `kapasite boş: %${Math.round(big.last.capacityUsed * 100)}`);
    assert.equal(big.excess, 0);
  });

  test('Ar-Ge primi dolu mağazada fiyata dönüyor, bölge doymuş ve kalabalık olsa da', () => {
    const { state, cafe } = cafeCity();
    marketDay(state);
    const without = saturated(state, cafe, 0, 0.4);
    const withResearch = saturated(state, cafe, 0.2, 0.4);
    assert.equal(without, 0.95, 'Ar-Ge yoksa rekabetin fiyatı tabanda');
    // Hedef 0,95 × (1 + 0,4 × 0,5 × 0,5 × 0,2 × 1,8) = 0,95 × 1,036; bir günde farkın çeyreği.
    assert.ok(Math.abs(withResearch - (0.95 + (0.95 * 1.036 - 0.95) * 0.25)) < 1e-9, `fiyat ${withResearch}`);
  });

  test('geri dönen müşteri yoksa Ar-Ge de doymuş bölgede prim getirmiyor', () => {
    const { state, cafe } = cafeCity();
    marketDay(state);
    assert.equal(saturated(state, cafe, 0.2, 0), 0.95);
  });

  test("müşteri geri çevirmeyen mağazada Ar-Ge'nin primi Tur 21'deki gibi bölgenin boş talebiyle", () => {
    const { state, cafe } = cafeCity();
    marketDay(state);
    // Boş talep %30, iki rakip: hedef (1 + 0,3 × 0,5 × (1 + 0,2 × 1,8)) × 0,96.
    const target = (1 + 0.3 * 0.5 * (1 + 0.2 * 1.8)) * 0.96;
    const price = saturated(state, cafe, 0.2, 0, 0.3, 2);
    assert.ok(Math.abs(price - (0.95 + (target - 0.95) * 0.25)) < 1e-9, `fiyat ${price}`);
    // Boş talep geri çevrilen müşteriden büyükken eski fiyat zaten üstte.
    assert.equal(saturated(state, cafe, 0.2, 0.1, 0.3, 2), price);
  });

  test("Ar-Ge'si ve pazarlaması olmayan şirkette geri dönen müşteri fiyatı değiştirmiyor (Tur 21'in formülü)", () => {
    const { state, cafe } = cafeCity();
    marketDay(state);
    assert.equal(saturated(state, cafe, 0, 0.4), saturated(state, cafe, 0, 0));
  });
});
