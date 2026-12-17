import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID, CATEGORIES, REAL_ESTATE } from '@capital/content';
import { createNewGame } from '../src/worldgen';
import { build, buyTile } from '../src/actions';
import { isPurchasable } from '../src/systems/city';
import { estimateInvestment, runMarketTick } from '../src/systems/market';
import { luxuryDemand, rentalOutlook } from '../src/systems/realestate';
import { resetDailyLedgers } from '../src/systems/supply';
import type { BuildingInstance, GameState } from '../src/types';

/*
 * Lüks kira (Tur 100). Rezidansın kalitesi kiraya hiç girmiyordu: birim
 * başına apartmandan pahalı, geri ödemesi rakibin ve vekilin sınırının
 * üstünde, hiç kurulmuyordu. Zengin bölgede kiracı primi ödüyor; zengin
 * kiracı bölgenin kiracı tabanının bir payı, rezidanslar onu paylaşıyor.
 */

const BASE = CATEGORIES.housing.basePrice;

/** Rakipsiz, olaysız, bütün bölgeleri açık bir şehir; oyuncunun kasası dolu. */
function city(): GameState {
  const state = createNewGame({ seed: 1, companyName: 'Rezidans AŞ', districtUnlocks: false });
  state.flags.npcCompetition = false;
  state.flags.randomEvents = false;
  const me = state.companies[state.playerCompanyId]!;
  me.cash = 50_000_000;
  me.netWorth = 50_000_000;
  return state;
}

function district(state: GameState, archetype: string) {
  const found = state.districts.find((d) => d.archetype === archetype);
  assert.ok(found, `${archetype} bölgesi yok`);
  return found;
}

/** Bölgenin boş, yapısız parselinde bina kurar. */
function place(state: GameState, districtId: number, defId: string): BuildingInstance {
  const tile = state.map.tiles.find(
    (t) => t.districtId === districtId && isPurchasable(t) && !t.structureId && !t.buildingId && !t.ownerId,
  );
  assert.ok(tile, `bölge ${districtId}: boş parsel yok`);
  const me = state.playerCompanyId;
  assert.ok(buyTile(state, me, tile.id).ok);
  assert.ok(build(state, me, tile.id, defId).ok);
  return state.buildings[tile.buildingId!]!;
}

function marketDay(state: GameState): void {
  resetDailyLedgers(state);
  runMarketTick(state);
}

/** Dolu birim başına günlük kira. */
function unitRent(building: BuildingInstance): number {
  return building.last.revenue / building.last.unitsSold;
}

/**
 * Konutun kiracısı aynı gün bölgenin nüfusunu büyütüyor (Tur 25): aynı
 * bölgede sonra hesaplanan kiralık biraz daha büyük bir zengin kiracıyı
 * görüyor. Karşılaştırmalar bu kadar payla.
 */
function near(actual: number, expected: number, label: string): void {
  assert.ok(Math.abs(actual - expected) <= expected * 1e-3, `${label}: ${actual}, beklenen ${expected}`);
}

const PREMIUM = (incomeLevel: number) => BUILDING_BY_ID.residence!.luxury! * (incomeLevel - REAL_ESTATE.luxury.pivot);

describe('lüks kira: rezidans zengin bölgede kiracı primi alıyor (Tur 100)', () => {
  test('lüks konutta rezidansın kirası primli, öğrenci bölgesinde piyasa kirası', () => {
    const state = city();
    const lux = district(state, 'lux_residential');
    const student = district(state, 'student');
    const rich = place(state, lux.id, 'residence');
    const poor = place(state, student.id, 'residence');
    const share = Math.min(1, luxuryDemand(lux) / BUILDING_BY_ID.residence!.capacity);
    marketDay(state);
    assert.ok(PREMIUM(lux.incomeLevel) > 0.3, `prim ${PREMIUM(lux.incomeLevel)}`);
    assert.ok(share > 0.5, `zengin kiracının payı ${share}`);
    near(unitRent(rich), BASE * (1 + PREMIUM(lux.incomeLevel) * share), 'lüks konutta birim kira');
    assert.ok(Math.abs(unitRent(poor) - BASE) < 1e-9, `öğrenci bölgesinde birim kira ${unitRent(poor)}`);
  });

  test('apartmanın ve konut sitesinin primi yok', () => {
    const state = city();
    const lux = district(state, 'lux_residential');
    const apartment = place(state, lux.id, 'apartment');
    marketDay(state);
    assert.equal(BUILDING_BY_ID.apartment!.luxury, undefined);
    assert.equal(BUILDING_BY_ID.housing_estate!.luxury, undefined);
    assert.ok(Math.abs(unitRent(apartment) - BASE) < 1e-6, `apartmanın birim kirası ${unitRent(apartment)}`);
  });

  test('zengin kiracı sınırlı: ikinci rezidans primi paylaştırıyor, birim kira düşüyor ama piyasanın üstünde kalıyor', () => {
    const state = city();
    const lux = district(state, 'lux_residential');
    const first = place(state, lux.id, 'residence');
    marketDay(state);
    const alone = unitRent(first);
    const second = place(state, lux.id, 'residence');
    const units = 2 * BUILDING_BY_ID.residence!.capacity;
    const demand = luxuryDemand(lux);
    assert.ok(demand < units, `zengin kiracı ${demand}, birim ${units}`);
    marketDay(state);
    near(unitRent(first), BASE * (1 + (PREMIUM(lux.incomeLevel) * demand) / units), 'paylaşılan birim kira');
    near(unitRent(second), unitRent(first), 'ikinci rezidansın birim kirası');
    assert.ok(unitRent(first) < alone * 0.95 && unitRent(first) > BASE * 1.05, `tek ${alone}, iki ${unitRent(first)}`);
  });

  test('yapı menüsünün tahmini ve kira paneli defterle aynı: primi ve paylaşımı sayıyor', () => {
    const state = city();
    const lux = district(state, 'lux_residential');
    place(state, lux.id, 'residence');
    marketDay(state);
    // İkinci rezidansın tahmini kendi birimlerini de zengin kiracıya ortak sayıyor.
    const estimate = estimateInvestment(state, lux.id, 'residence', state.playerCompanyId)!;
    const second = place(state, lux.id, 'residence');
    marketDay(state);
    near(second.last.revenue, estimate.revenue, 'defter (tahmine karşı)');
    const outlook = rentalOutlook(state, second.id)!;
    near(outlook.rentAtTarget, second.last.revenue, 'kira paneli (deftere karşı)');
  });
});
