import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID, CATEGORIES, NPC_PROFILES, REAL_ESTATE, TOURISM, TOURISM_EVENTS } from '@capital/content';
import type { CategoryId, CityTypeId } from '@capital/content';
import { GameEngine } from '../src/engine';
import { createNewGame } from '../src/worldgen';
import { build, buyTile } from '../src/actions';
import { isDistrictOpen, isPurchasable } from '../src/systems/city';
import { accessWeight, estimateInvestment, runMarketTick } from '../src/systems/market';
import { notePathSources } from '../src/systems/paths';
import { setRent } from '../src/systems/realestate';
import { resetDailyLedgers } from '../src/systems/supply';
import {
  absorbableRooms,
  cityRooms,
  crowding,
  hotelAttraction,
  hotelDay,
  hotelOccupancy,
  hotelOutlook,
  roomPrice,
  roomRateOf,
  tourismDemand,
  yearlyDemand,
} from '../src/systems/tourism';
import { activeFad, seasonOf } from '../src/systems/living';
import { shelfReach } from '../src/systems/demand';
import { generateMotions, interestOf } from '../src/systems/council';
import { tryHotelMove } from '../src/systems/npc';
import { activeTourismEvents, eventStartRange, guestDemand, runTourismTick, tourismEventWindow, upcomingTourismEvents } from '../src/systems/tourism';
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

/**
 * Defterin turizmi (bağımsız hesap): oyuncunun otellerinin kârı ve
 * mağazalarının kârlı gündeki misafir payı — eriştiği bölgelerin talep ×
 * erişim ağırlığıyla, her bölgede misafirin talepteki oranı.
 */
function expectedTourism(state: GameState): number {
  const guests = new Map<number, number>();
  for (const b of Object.values(state.buildings)) {
    const def = BUILDING_BY_ID[b.defId];
    if (def?.role === 'hotel') guests.set(b.districtId, (guests.get(b.districtId) ?? 0) + def.capacity * b.last.capacityUsed);
  }
  const share = (districtId: number, category: CategoryId): number => {
    const count = guests.get(districtId) ?? 0;
    const demand = state.districts[districtId]!.demand[category] ?? 0;
    return count > 0 && demand > 0 ? Math.min(1, (guestDemand(count)[category] ?? 0) / demand) : 0;
  };
  let total = 0;
  for (const b of Object.values(state.buildings)) {
    if (b.companyId !== state.playerCompanyId) continue;
    const def = BUILDING_BY_ID[b.defId]!;
    if (def.role === 'hotel') total += b.last.profit;
    if (def.role !== 'outlet' || b.last.profit <= 0) continue;
    let weighted = 0;
    let sum = 0;
    const fad = activeFad(state)?.goodId ?? null;
    for (const d of state.districts) {
      const w = (d.demand[def.category] ?? 0) * shelfReach(d.archetype, def.category, b.stocked, fad) * accessWeight(state, d.id, b.districtId);
      if (w <= 0) continue;
      weighted += w * share(d.id, def.category);
      sum += w;
    }
    if (sum > 0) total += b.last.profit * (weighted / sum);
  }
  return total;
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
    // Otel talepten önce planlanıyor (Tur 93): ağırlanabilen, kiralıkların o gün büyüttüğü nüfustan önce.
    state.time.day += 1;
    resetDailyLedgers(state);
    const demand = tourismDemand(state);
    const raw = demand.index * hotelAttraction(state, def, building.tileId, building.districtId) - crowding(def.capacity, absorbableRooms(state));
    runMarketTick(state);
    const occupancy = hotelOccupancy(raw, 1);
    assert.ok(Math.abs(building.last.capacityUsed - occupancy) < 1e-12, `doluluk ${building.last.capacityUsed} ≠ ${occupancy}`);
    assert.ok(Math.abs(building.last.revenue - def.capacity * occupancy * CATEGORIES.lodging.basePrice) < 1e-6, `ciro ${building.last.revenue} ≠ ${def.capacity * occupancy * CATEGORIES.lodging.basePrice}`);
    assert.ok(building.last.cogs > 0 && building.last.wages > 0, `gider ${building.last.cogs} ${building.last.wages}`);
    delete state.sources;
    notePathSources(state);
    assert.notEqual(building.last.profit, 0);
    const tourism = (of: GameState): number => of.sources?.tourism ?? 0;
    assert.ok(Math.abs(tourism(state) - expectedTourism(state)) < 1e-6, `${tourism(state)} ≠ ${expectedTourism(state)}`);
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

describe('turistin şehri (Tur 93)', () => {
  test('misafir otelin bölgesinde harcıyor: dolu oda × kişi başı, yeme-içme, perakende, hizmet; otelsiz bölgede talep aynı', () => {
    const state = fresh();
    const twin = JSON.parse(JSON.stringify(state)) as GameState;
    const id = hotelAt(state, 'boutique_hotel');
    const hotel = state.buildings[id]!;
    // İkizde otel yok, parsel de aynı alınmış olsun diye parsel olduğu gibi kalıyor.
    marketDay(state);
    marketDay(twin);
    const guests = BUILDING_BY_ID.boutique_hotel!.capacity * hotel.last.capacityUsed;
    const extra = guestDemand(guests);
    const here = state.districts[hotel.districtId]!;
    const there = twin.districts[hotel.districtId]!;
    for (const category of ['dining', 'retail', 'services'] as const) {
      assert.ok(Math.abs(here.demand[category] - there.demand[category] - (extra[category] ?? 0)) < 1e-6, `${category}: ${here.demand[category] - there.demand[category]} ≠ ${extra[category]}`);
    }
    assert.equal(here.demand.grocery, there.demand.grocery);
    for (const district of state.districts) {
      if (district.id === hotel.districtId) continue;
      assert.equal(district.demand.dining, twin.districts[district.id]!.demand.dining, district.name);
    }
  });

  test('kâr defteri: oyuncunun otelli bölgedeki mağazasında misafirin payı turizmin (yalnız kârlı günde)', () => {
    const state = fresh();
    const hotelId = hotelAt(state, 'boutique_hotel');
    const hotel = state.buildings[hotelId]!;
    const me = state.playerCompanyId;
    const plot = state.map.tiles.find((t) => t.districtId === hotel.districtId && isPurchasable(t) && !t.structureId && !t.buildingId && !t.ownerId)!;
    assert.ok(buyTile(state, me, plot.id).ok);
    assert.ok(build(state, me, plot.id, 'restaurant').ok);
    const shop = state.buildings[state.map.tiles[plot.id]!.buildingId!]!;
    marketDay(state);
    delete state.sources;
    notePathSources(state);
    const district = state.districts[hotel.districtId]!;
    const guests = BUILDING_BY_ID.boutique_hotel!.capacity * hotel.last.capacityUsed;
    const share = Math.min(1, (guestDemand(guests).dining ?? 0) / district.demand.dining);
    assert.ok(share > 0 && shop.last.profit > 0, `pay ${share}, kâr ${shop.last.profit}`);
    const tourism = (of: GameState): number => of.sources?.tourism ?? 0;
    assert.ok(Math.abs(tourism(state) - expectedTourism(state)) < 1e-6, `${tourism(state)} ≠ ${expectedTourism(state)}`);
  });

  test('kâr defteri: misafirin payı mağazanın eriştiği bölgelerin talebiyle ağırlıklı — otelsiz komşu bölgedeki restoran da pay alıyor (Codex #123)', () => {
    const state = fresh();
    const hotelId = hotelAt(state, 'boutique_hotel');
    const hotel = state.buildings[hotelId]!;
    const me = state.playerCompanyId;
    const hotelDistricts = new Set(Object.values(state.buildings).filter((b) => BUILDING_BY_ID[b.defId]?.role === 'hotel').map((b) => b.districtId));
    const plot = state.map.tiles.find(
      (t) =>
        !hotelDistricts.has(t.districtId) &&
        accessWeight(state, t.districtId, hotel.districtId) > 0 &&
        isDistrictOpen(state, t.districtId) &&
        isPurchasable(t) && !t.structureId && !t.buildingId && !t.ownerId,
    )!;
    assert.ok(plot, 'komşu bölgede parsel yok');
    assert.ok(buyTile(state, me, plot.id).ok);
    assert.ok(build(state, me, plot.id, 'restaurant').ok);
    const shop = state.buildings[state.map.tiles[plot.id]!.buildingId!]!;
    marketDay(state);
    delete state.sources;
    notePathSources(state);
    const district = state.districts[hotel.districtId]!;
    const guests = BUILDING_BY_ID.boutique_hotel!.capacity * hotel.last.capacityUsed;
    const local = Math.min(1, (guestDemand(guests).dining ?? 0) / district.demand.dining);
    let weighted = 0;
    let total = 0;
    for (const d of state.districts) {
      const w = d.demand.dining * accessWeight(state, d.id, shop.districtId);
      if (w <= 0) continue;
      weighted += w * (d.id === hotel.districtId ? local : 0);
      total += w;
    }
    const share = weighted / total;
    assert.ok(share > 0 && shop.last.profit > 0, `pay ${share}, kâr ${shop.last.profit}`);
    const tourism = (of: GameState): number => of.sources?.tourism ?? 0;
    assert.ok(Math.abs(tourism(state) - expectedTourism(state)) < 1e-6, `${tourism(state)} ≠ ${expectedTourism(state)}`);
  });

  test('takvim: festival her yaz, fuar her sonbahar, kayıp sezon bazı yazlar; durumsuz, türüne göre', () => {
    const [festival, fair, lost] = ['festival', 'fair', 'lost_season'].map((id) => TOURISM_EVENTS.find((def) => def.id === id)!);
    let lostYears = 0;
    for (let year = 0; year < 60; year++) {
      const f = tourismEventWindow(7, festival!, year)!;
      assert.equal(seasonOf(f.start).id, 'summer');
      assert.equal(seasonOf(f.end - 1).id, 'summer');
      assert.equal(f.end - f.start, festival!.days);
      assert.deepEqual(tourismEventWindow(7, festival!, year), f, 'aynı tohum aynı takvim');
      const a = tourismEventWindow(7, fair!, year)!;
      assert.equal(seasonOf(a.start).id, 'autumn');
      if (tourismEventWindow(7, lost!, year)) lostYears++;
    }
    assert.ok(lostYears >= 4 && lostYears <= 24, `kayıp sezon ${lostYears}/60 yıl`);
    // Festivalin ortasında limanda talep festival çarpanıyla; sanayide festival yok.
    const state = fresh();
    const window = tourismEventWindow(state.meta.seed, festival!, 1)!;
    state.time.day = window.start + 3;
    state.cityType = 'port';
    assert.ok(activeTourismEvents(state).some((def) => def.id === 'festival'));
    const demand = tourismDemand(state);
    assert.ok(Math.abs(demand.index - TOURISM.base * demand.factors.cityType * demand.factors.season * demand.factors.weather * demand.factors.event) < 1e-12);
    assert.ok(demand.factors.event >= festival!.factor - 1e-12);
    state.cityType = 'industrial';
    assert.ok(!activeTourismEvents(state).some((def) => def.id === 'festival'));
    state.cityType = 'port';
    state.flags.randomEvents = false;
    assert.deepEqual(activeTourismEvents(state), []);
  });

  test('otelin masası: gelirin önizlemesi meclisin konaklama vergisi ya da teşvikiyle, defterdeki gibi (Codex #123)', () => {
    const state = fresh();
    state.policies = [];
    const id = hotelAt(state, 'boutique_hotel');
    const plain = hotelOutlook(state, id)!;
    const plainCheap = hotelOutlook(state, id, 0.9)!;
    state.policies = [{ kind: 'category_tax', category: 'lodging', rate: 0.08, untilDay: state.time.day + 100, title: 'vergi' }];
    const taxed = hotelOutlook(state, id)!;
    const taxedCheap = hotelOutlook(state, id, 0.9)!;
    assert.ok(plain.revenueAtTarget > 0);
    assert.ok(Math.abs(taxed.revenueAtTarget - plain.revenueAtTarget * 0.92) < 1e-6, `${taxed.revenueAtTarget} ≠ ${plain.revenueAtTarget * 0.92}`);
    assert.ok(Math.abs(taxedCheap.revenueAtTarget - plainCheap.revenueAtTarget * 0.92) < 1e-6);
    // Doluluk ve fiyat aynı: vergi cirodan.
    assert.equal(taxed.target, plain.target);
    assert.equal(taxed.price, plain.price);
    // Masanın söylediği, pazar adımının deftere yazdığı (talep aynı gün).
    runMarketTick(state);
    assert.ok(Math.abs(state.buildings[id]!.last.revenue - taxed.revenueAtTarget) < 1e-6, `${state.buildings[id]!.last.revenue} ≠ ${taxed.revenueAtTarget}`);
    // Teşvikte ×1,05 (pazar adımından sonraki tabanla).
    state.policies = [];
    const base = hotelOutlook(state, id)!.revenueAtTarget;
    state.policies = [{ kind: 'category_relief', category: 'lodging', rate: 0.05, untilDay: state.time.day + 100, title: 'teşvik' }];
    assert.ok(Math.abs(hotelOutlook(state, id)!.revenueAtTarget - base * 1.05) < 1e-6);
  });

  test('yapı menüsü: meclisin konaklama vergisi ya da teşviki otelin tahmininde de (Codex #123)', () => {
    const state = fresh();
    state.policies = [];
    hotelAt(state, 'boutique_hotel');
    const tileId = freePlot(state, 'boutique_hotel');
    const districtId = state.map.tiles[tileId]!.districtId;
    const plain = estimateInvestment(state, districtId, 'boutique_hotel', state.playerCompanyId, tileId)!;
    state.policies = [{ kind: 'category_tax', category: 'lodging', rate: 0.08, untilDay: state.time.day + 100, title: 'vergi' }];
    const taxed = estimateInvestment(state, districtId, 'boutique_hotel', state.playerCompanyId, tileId)!;
    assert.ok(Math.abs(taxed.revenue - plain.revenue * 0.92) < 1e-6, `${taxed.revenue} ≠ ${plain.revenue * 0.92}`);
    // Öbür otelin kaybı da vergili ciroyla (bağımsız hesap): ciro × 0,92 − gider.
    const def = BUILDING_BY_ID.boutique_hotel!;
    const all = Object.values(state.buildings);
    const today = cityRooms(all);
    const demand = yearlyDemand(state);
    let lostRevenue = 0;
    let lostCogs = 0;
    for (const b of all) {
      const d = BUILDING_BY_ID[b.defId]!;
      if (b.companyId !== state.playerCompanyId || d.role !== 'hotel') continue;
      const before = hotelDay(state, d, b.tileId, b.districtId, today, roomRateOf(b), demand);
      const after = hotelDay(state, d, b.tileId, b.districtId, today + def.capacity, roomRateOf(b), demand);
      lostRevenue += before.revenue - after.revenue;
      lostCogs += before.cogs - after.cogs;
    }
    assert.ok(lostRevenue > 0);
    assert.ok(Math.abs(plain.cannibalized - (lostRevenue - lostCogs)) < 1e-6);
    assert.ok(Math.abs(taxed.cannibalized - (lostRevenue * 0.92 - lostCogs)) < 1e-6, `${taxed.cannibalized}`);
    assert.ok(taxed.dailyProfit < plain.dailyProfit);
    state.policies = [{ kind: 'category_relief', category: 'lodging', rate: 0.05, untilDay: state.time.day + 100, title: 'teşvik' }];
    const relief = estimateInvestment(state, districtId, 'boutique_hotel', state.playerCompanyId, tileId)!;
    assert.ok(Math.abs(relief.revenue - plain.revenue * 1.05) < 1e-6);
    assert.ok(relief.dailyProfit > plain.dailyProfit);
  });

  test('olayın başlangıcı mevsimin ilk gününden son gününü de kapsayan son başlangıca kadar (Bugbot #123)', () => {
    // Mevsim 100–191 (92 gün), olay 12 gün: son başlangıç 180, pencere 180–191.
    assert.deepEqual(eventStartRange(100, 191, 12), { min: 100, max: 180 });
    // Olay mevsimden uzunsa başlangıç mevsimin ilk günü.
    assert.deepEqual(eventStartRange(100, 105, 12), { min: 100, max: 100 });
  });

  test('olay başlarken haber yalnız oyuncunun oteli varsa', () => {
    const state = fresh();
    const festival = TOURISM_EVENTS.find((def) => def.id === 'festival')!;
    state.cityType = undefined;
    state.time.day = tourismEventWindow(state.meta.seed, festival, 1)!.start;
    const announced = () => state.news.some((item) => item.title.includes(festival.name));
    assert.equal(announced(), false);
    runTourismTick(state);
    assert.equal(announced(), false, 'otelsiz oyuncuya haber yok');
    hotelAt(state, 'boutique_hotel');
    runTourismTick(state);
    assert.ok(announced());
  });

  test('meclis: konaklama vergisi otelin cirosundan düşüyor; konaklama önergesi yalnız şehirde otel varken', () => {
    const state = fresh();
    state.policies = [];
    const twin = JSON.parse(JSON.stringify(state)) as GameState;
    const id = hotelAt(state, 'boutique_hotel');
    hotelAt(twin, 'boutique_hotel');
    const twinId = Object.keys(twin.buildings).find((key) => twin.buildings[key]!.defId === 'boutique_hotel')!;
    state.policies = [{ kind: 'category_tax', category: 'lodging', rate: 0.08, untilDay: state.time.day + 100, title: 'vergi' }];
    marketDay(state);
    marketDay(twin);
    assert.ok(Math.abs(state.buildings[id]!.last.revenue - twin.buildings[twinId]!.last.revenue * 0.92) < 1e-6);
    // Önergeler: 400 günde otelsiz şehirde konaklama hiç, otelli şehirde en az bir kez.
    const plain = fresh();
    const withHotel = fresh();
    hotelAt(withHotel, 'boutique_hotel');
    let plainLodging = 0;
    let hotelLodging = 0;
    for (let day = 200; day < 600; day++) {
      plain.time.day = day;
      withHotel.time.day = day;
      plainLodging += generateMotions(plain).filter((motion) => motion.category === 'lodging').length;
      hotelLodging += generateMotions(withHotel).filter((motion) => motion.category === 'lodging').length;
    }
    assert.equal(plainLodging, 0);
    assert.ok(hotelLodging > 0, `${hotelLodging}`);
  });

  test('meclis: konaklama önergesinde çıkar otel odalarının payından; oteli olan karşı (vergi) ya da lehte (teşvik), olmayan nötr (Codex #123)', () => {
    const state = fresh();
    hotelAt(state, 'boutique_hotel');
    const player = state.companies[state.playerCompanyId]!;
    const rival = Object.values(state.companies).find((company) => !company.isPlayer)!;
    const motion = (kind: 'category_tax' | 'category_relief') =>
      ({ id: 'm', kind, title: '', summary: '', category: 'lodging', baseSupport: 0.5, lobby: {} }) as Parameters<typeof interestOf>[2];
    assert.ok(interestOf(state, player, motion('category_tax')) < 0, 'otelci vergiye karşı');
    assert.ok(interestOf(state, player, motion('category_relief')) > 0, 'otelci teşvike lehte');
    assert.equal(Math.abs(interestOf(state, rival, motion('category_tax'))), 0, 'oteli olmayan nötr');
  });

  test('rakip oteli: oyuncunun oteli yokken hiçbir şey yapmıyor (zar ve nakit aynı); varken bir otel, ikincisini kurmuyor', () => {
    const state = fresh();
    const rival = Object.values(state.companies).find((company) => !company.isPlayer && NPC_PROFILES.some((profile) => profile.id === company.id))!;
    const profile = NPC_PROFILES.find((p) => p.id === rival.id)!;
    rival.cash += 30_000_000;
    rival.netWorth += 30_000_000;
    const rng = JSON.stringify(state.rng);
    const cash = rival.cash;
    assert.equal(tryHotelMove(state, profile, rival.cash), false);
    assert.equal(JSON.stringify(state.rng), rng);
    assert.equal(rival.cash, cash);
    hotelAt(state, 'boutique_hotel');
    assert.equal(tryHotelMove(state, profile, rival.cash), true);
    const rivalHotels = () => Object.values(state.buildings).filter((b) => b.companyId === rival.id && BUILDING_BY_ID[b.defId]?.role === 'hotel').length;
    assert.equal(rivalHotels(), TOURISM.rivalHotels);
    assert.equal(tryHotelMove(state, profile, rival.cash), false);
    assert.equal(rivalHotels(), TOURISM.rivalHotels);
  });
});

describe('turizmin takvimi önden (Tur 94)', () => {
  test('gelecek olaylar: süren ve başlayacak pencereler, başlangıca göre; takvimin kendisiyle aynı; olaysız şehirde yok', () => {
    const state = fresh(grown(5, 'port'));
    const today = state.time.day;
    const until = today + 400;
    const list = upcomingTourismEvents(state, until);
    // Bağımsız hesap: her yılın her olayının penceresi, liman kentinin olayları.
    const expected: string[] = [];
    for (let year = Math.floor(today / 365); year * 365 < until; year++) {
      for (const def of TOURISM_EVENTS) {
        if (!def.cityTypes.includes('port')) continue;
        const window = tourismEventWindow(state.meta.seed, def, year);
        if (window && window.end > today && window.start < until) expected.push(`${def.id}@${window.start}`);
      }
    }
    assert.ok(expected.length > 0);
    assert.deepEqual(list.map((e) => `${e.def.id}@${e.start}`).sort(), expected.sort());
    for (let i = 1; i < list.length; i++) assert.ok(list[i - 1]!.start <= list[i]!.start, 'başlangıca göre');
    assert.ok(list.every((e) => e.def.cityTypes.includes('port') && e.end - e.start === e.def.days));
    // Süren olay da listede (başlangıcı bugünden önce olsa da).
    const first = list[0]!;
    state.time.day = first.start + 1;
    assert.ok(upcomingTourismEvents(state, until).some((e) => e.def.id === first.def.id && e.start === first.start));
    state.flags.randomEvents = false;
    assert.deepEqual(upcomingTourismEvents(state, until), []);
  });
});
