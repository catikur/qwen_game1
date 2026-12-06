import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID, CATEGORIES, REAL_ESTATE, TOURISM } from '@capital/content';
import type { CityTypeId } from '@capital/content';
import { GameEngine } from '../src/engine';
import { createNewGame } from '../src/worldgen';
import { build, buyTile } from '../src/actions';
import { isDistrictOpen, isPurchasable } from '../src/systems/city';
import { estimateInvestment, runMarketTick } from '../src/systems/market';
import { notePathSources } from '../src/systems/paths';
import { setRent } from '../src/systems/realestate';
import { resetDailyLedgers } from '../src/systems/supply';
import {
  absorbableRooms,
  crowding,
  hotelAttraction,
  hotelOccupancy,
  hotelOutlook,
  roomPrice,
  tourismDemand,
  yearlyDemand,
} from '../src/systems/tourism';
import { seasonOf } from '../src/systems/living';
import { playerStrategy } from './proxy';
import type { GameState } from '../src/types';

/** Büyümüş bir şehir: vekil 150 gün. */
function grown(seed = 1, cityType?: CityTypeId): GameState {
  const engine = new GameEngine(createNewGame({ seed, companyName: 'Otel AŞ', ...(cityType ? { cityType } : {}) }));
  for (let day = 1; day <= 150; day++) {
    if (day % 7 === 1) playerStrategy(engine);
    engine.runDay();
  }
  return engine.getState();
}

const base = grown();
const fresh = (source: GameState = base): GameState => {
  const state = JSON.parse(JSON.stringify(source)) as GameState;
  state.activeEvents = [];
  state.era = undefined;
  state.crisis = undefined;
  const me = state.companies[state.playerCompanyId]!;
  me.cash += 40_000_000;
  me.netWorth += 40_000_000;
  return state;
};

/** Otele izinli, en kalabalık bölgedeki boş parsel. */
function freePlot(state: GameState, defId: string, avoid: number[] = []): number {
  const def = BUILDING_BY_ID[defId]!;
  let best: { id: number; population: number } | null = null;
  for (const tile of state.map.tiles) {
    if (!isPurchasable(tile) || tile.structureId || tile.buildingId || avoid.includes(tile.id)) continue;
    if (!isDistrictOpen(state, tile.districtId)) continue;
    const district = state.districts[tile.districtId]!;
    if (def.zones && !def.zones.includes(district.archetype)) continue;
    if (!best || district.population > best.population) best = { id: tile.id, population: district.population };
  }
  assert.ok(best, `${defId} için parsel yok`);
  return best.id;
}

function hotelAt(state: GameState, defId: string, avoid: number[] = []): string {
  const me = state.playerCompanyId;
  const tileId = freePlot(state, defId, avoid);
  assert.ok(buyTile(state, me, tileId).ok);
  const result = build(state, me, tileId, defId);
  assert.ok(result.ok, result.ok ? '' : result.reason);
  return state.map.tiles[tileId]!.buildingId!;
}

function marketDay(state: GameState): void {
  state.time.day += 1;
  resetDailyLedgers(state);
  runMarketTick(state);
}

/** Verilen mevsimin bir günü (yılın günü 0 = 1 Ocak). */
function daysIn(season: 'winter' | 'summer'): number[] {
  const out: number[] = [];
  for (let day = 365; day < 365 * 2; day++) if (seasonOf(day).id === season) out.push(day);
  return out;
}

describe('otel ve ziyaretçi (Tur 92)', () => {
  test('talep: şehrin türü × mevsim × hava; liman yazın kışın iki katından çok, başkent düz', () => {
    const at = (cityType: CityTypeId | undefined, day: number) => {
      const state = fresh();
      state.cityType = cityType;
      state.time.day = day;
      return tourismDemand(state);
    };
    const one = at(undefined, 200);
    assert.ok(Math.abs(one.index - TOURISM.base * one.factors.cityType * one.factors.season * one.factors.weather) < 1e-12);
    assert.equal(one.factors.weather, TOURISM.weather[one.weather]);
    const mean = (cityType: CityTypeId, season: 'winter' | 'summer') => {
      const days = daysIn(season);
      return days.reduce((sum, day) => sum + at(cityType, day).index, 0) / days.length;
    };
    assert.ok(mean('port', 'summer') > mean('port', 'winter') * 2, `liman yaz ${mean('port', 'summer')} kış ${mean('port', 'winter')}`);
    const capital = mean('capital', 'summer') / mean('capital', 'winter');
    assert.ok(capital > 0.8 && capital < 1.3, `başkent ${capital}`);
    assert.ok(at('industrial', 200).factors.cityType < at('capital', 200).factors.cityType);
  });

  test('yılın talebi günden bağımsız: yapı menüsünün tahmini kışın ve yazın aynı', () => {
    const state = fresh();
    const tileId = freePlot(state, 'boutique_hotel');
    const districtId = state.map.tiles[tileId]!.districtId;
    const estimate = (day: number) => {
      state.time.day = day;
      return estimateInvestment(state, districtId, 'boutique_hotel', state.playerCompanyId, tileId)!;
    };
    const winter = estimate(daysIn('winter')[10]!);
    const summer = estimate(daysIn('summer')[10]!);
    assert.ok(winter.direct && Number.isFinite(winter.paybackDays));
    assert.equal(winter.utilisation, summer.utilisation);
    assert.ok(Math.abs(yearlyDemand(state).index - TOURISM.base) < 0.15, `${yearlyDemand(state).index}`);
  });

  test('pazar adımı: doluluk talep × çekicilik − kalabalık − fiyat; ciro oda × doluluk × gece; kâr turizmin', () => {
    const state = fresh();
    const id = hotelAt(state, 'boutique_hotel');
    const building = state.buildings[id]!;
    const def = BUILDING_BY_ID.boutique_hotel!;
    marketDay(state);
    const demand = tourismDemand(state);
    const raw = demand.index * hotelAttraction(state, def, building.tileId, building.districtId) - crowding(def.capacity, absorbableRooms(state));
    const occupancy = hotelOccupancy(raw, 1);
    assert.ok(Math.abs(building.last.capacityUsed - occupancy) < 1e-12);
    assert.ok(Math.abs(building.last.revenue - def.capacity * occupancy * CATEGORIES.lodging.basePrice) < 1e-6);
    assert.ok(building.last.cogs > 0 && building.last.wages > 0);
    delete state.sources;
    notePathSources(state);
    assert.notEqual(building.last.profit, 0);
    const tourism = (of: GameState): number => of.sources?.tourism ?? 0;
    assert.ok(Math.abs(tourism(state) - building.last.profit) < 1e-6);
  });

  test('yapı menüsü: yeni otelin tahmini oyuncunun öbür otellerinin kalabalıktan kaybını düşüyor (Codex #122)', () => {
    const state = fresh();
    const first = hotelAt(state, 'boutique_hotel');
    const hotel = state.buildings[first]!;
    const def = BUILDING_BY_ID.boutique_hotel!;
    const tileId = freePlot(state, 'boutique_hotel', [hotel.tileId]);
    const districtId = state.map.tiles[tileId]!.districtId;
    const estimate = estimateInvestment(state, districtId, 'boutique_hotel', state.playerCompanyId, tileId)!;
    // Birinci otelin yılın talebinde günlük brüt kârı: bugünkü odalarla ve ikinci otel eklenince.
    const demand = yearlyDemand(state);
    const absorbable = absorbableRooms(state);
    const gross = (rooms: number) => {
      const raw = demand.index * hotelAttraction(state, def, hotel.tileId, hotel.districtId) - crowding(rooms, absorbable);
      const revenue = def.capacity * hotelOccupancy(raw, 1) * roomPrice(1);
      return revenue * (1 - CATEGORIES.lodging.costRatio);
    };
    const lost = gross(def.capacity) - gross(def.capacity * 2);
    assert.ok(lost > 0, `kayıp ${lost}`);
    assert.ok(Math.abs(estimate.cannibalized - lost) < 1e-6, `${estimate.cannibalized} ≠ ${lost}`);
    assert.ok(Math.abs(estimate.dailyProfit - (estimate.revenue - estimate.cogs - estimate.fixedCosts - lost)) < 1e-6);
  });

  test('kalabalık: ikinci otel ilkinin doluluğunu düşürüyor; çekicilik: yakındaki sinema artırıyor', () => {
    const state = fresh();
    const first = hotelAt(state, 'boutique_hotel');
    const before = hotelOutlook(state, first)!;
    const second = hotelAt(state, 'boutique_hotel', [state.buildings[first]!.tileId]);
    assert.ok(second);
    const after = hotelOutlook(state, first)!;
    assert.ok(after.raw < before.raw, `${after.raw} < ${before.raw}`);
    assert.equal(after.cityRooms, before.cityRooms + BUILDING_BY_ID.boutique_hotel!.capacity);

    // Menzile bir sinema: çekicilik artıyor, en çok tavan kadar.
    const def = BUILDING_BY_ID.boutique_hotel!;
    const hotel = state.buildings[first]!;
    const plain = hotelAttraction(state, def, hotel.tileId, hotel.districtId);
    const template = Object.values(state.buildings).find((b) => b.id !== first && b.id !== second)!;
    state.buildings['cinema-near'] = { ...template, id: 'cinema-near', defId: 'cinema', tileId: hotel.tileId };
    const near = hotelAttraction(state, def, hotel.tileId, hotel.districtId);
    assert.ok(near > plain, `${near} > ${plain}`);
    for (let i = 0; i < 20; i++) state.buildings[`cinema-${i}`] = { ...template, id: `cinema-${i}`, defId: 'cinema', tileId: hotel.tileId };
    const capped = hotelAttraction(state, def, hotel.tileId, hotel.districtId);
    const district = TOURISM.district[state.districts[hotel.districtId]!.archetype] ?? 1;
    assert.ok(Math.abs(capped - (0.8 + def.quality * TOURISM.qualityWeight) * district * (1 + TOURISM.attractionCap)) < 1e-9);
  });

  test('oda fiyatı kira komutuyla: sınırlı, doluluğu düşürüyor; talep odaları aşınca pahalı oda kazandırıyor', () => {
    const state = fresh();
    const id = hotelAt(state, 'boutique_hotel');
    assert.ok(setRent(state, state.playerCompanyId, id, 9).ok);
    assert.equal(state.buildings[id]!.rent, REAL_ESTATE.rent.max);
    assert.ok(setRent(state, state.playerCompanyId, id, 1).ok);
    assert.equal(state.buildings[id]!.rent, undefined);
    const cheap = hotelOutlook(state, id, 0.9)!;
    const dear = hotelOutlook(state, id, 1.2)!;
    assert.ok(dear.target <= cheap.target);
    assert.equal(dear.price, roomPrice(1.2));
    // Ham doluluk 1'i aşınca (yaz zirvesi) fiyat artışı ciroyu büyütüyor; %40'ta küçültüyor.
    const revenue = (raw: number, rate: number) => hotelOccupancy(raw, rate) * rate;
    assert.ok(revenue(1.2, 1.2) > revenue(1.2, 1));
    assert.ok(revenue(0.4, 1.2) < revenue(0.4, 1));
    // Mağazada kira komutu reddediliyor.
    const shop = Object.values(state.buildings).find((b) => b.companyId === state.playerCompanyId && BUILDING_BY_ID[b.defId]?.role === 'outlet')!;
    assert.equal(setRent(state, state.playerCompanyId, shop.id, 1.1).ok, false);
  });

  test('otel geç açılıyor: kilit net değerde; rakiplerin seçtiği roller arasında yok', () => {
    const state = JSON.parse(JSON.stringify(base)) as GameState;
    const me = state.companies[state.playerCompanyId]!;
    me.cash += 20_000_000;
    me.netWorth = BUILDING_BY_ID.boutique_hotel!.unlockNetWorth - 1;
    const tileId = freePlot(state, 'boutique_hotel');
    assert.ok(buyTile(state, me.id, tileId).ok);
    assert.equal(build(state, me.id, tileId, 'boutique_hotel').ok, false);
    me.netWorth = BUILDING_BY_ID.boutique_hotel!.unlockNetWorth;
    assert.ok(build(state, me.id, tileId, 'boutique_hotel').ok);
    assert.ok(BUILDING_BY_ID.grand_hotel!.unlockNetWorth > BUILDING_BY_ID.boutique_hotel!.unlockNetWorth);
  });
});
