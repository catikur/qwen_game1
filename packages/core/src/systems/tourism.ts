import { BUILDING_BY_ID, CATEGORIES, REAL_ESTATE, SEASONS, SEASON_WEATHER, TOURISM } from '@capital/content';
import type { BuildingDef, CityTypeId, SeasonId, WeatherId } from '@capital/content';
import type { BuildingInstance, GameState } from '../types';
import { cityTypeOf } from './cityType';
import { cityWeather } from './weather';

/**
 * Otel ve ziyaretçi (Tur 92): turizmin talebi, otelin çekiciliği ve doluluğu.
 *
 *   doluluk = talep × çekicilik − kalabalık − fiyat   (%10–%100)
 *
 * Talep şehrin türünden, mevsiminden (şehrin türüne göre) ve havasından.
 * Hava ve mevsim tohumdan ve günden hesaplanıyor: zar yok, durum yok. Otelin
 * durumu yalnız oda fiyatı (`building.rent`, kira komutu). Doluluk her gün
 * yeniden: ziyaretçi bir gece kalıyor, kiracı gibi taşınmıyor.
 */

export function isHotel(def: BuildingDef | undefined): boolean {
  return def?.role === 'hotel';
}

export interface TourismDemand {
  /** Talep: taban × şehrin türü × mevsim × hava. */
  index: number;
  cityType: CityTypeId;
  season: SeasonId;
  weather: WeatherId;
  /** Çarpanlar (arayüz için). */
  factors: { cityType: number; season: number; weather: number };
}

/** Şehrin bugünkü turizm talebi. */
export function tourismDemand(state: GameState): TourismDemand {
  const cityType = cityTypeOf(state).id;
  const { weather, season } = cityWeather(state);
  const factors = {
    cityType: TOURISM.cityType[cityType] ?? 1,
    season: TOURISM.season[cityType]?.[season.id] ?? 1,
    weather: TOURISM.weather[weather.id] ?? 1,
  };
  return {
    index: TOURISM.base * factors.cityType * factors.season * factors.weather,
    cityType,
    season: season.id,
    weather: weather.id,
    factors,
  };
}

/**
 * Yılın ortalama talebi: dört mevsimin ortalaması, her mevsimde havanın
 * beklenen çarpanı (mevsimin hava ağırlıklarıyla). Yapı menüsünün tahmini
 * bununla: yazın kurulan otel kışı da yaşıyor. Mevsim ve hava alanları
 * bugünün (arayüz).
 */
export function yearlyDemand(state: GameState): TourismDemand {
  const today = tourismDemand(state);
  let season = 0;
  let weighted = 0;
  for (const def of SEASONS) {
    const weights = SEASON_WEATHER[def.id];
    let sum = 0;
    let weather = 0;
    for (const [id, weight] of Object.entries(weights) as Array<[WeatherId, number]>) {
      sum += weight;
      weather += weight * (TOURISM.weather[id] ?? 1);
    }
    const factor = TOURISM.season[today.cityType]?.[def.id] ?? 1;
    season += factor / SEASONS.length;
    weighted += (factor * (sum > 0 ? weather / sum : 1)) / SEASONS.length;
  }
  const factors = { cityType: today.factors.cityType, season, weather: season > 0 ? weighted / season : 1 };
  return { ...today, index: TOURISM.base * factors.cityType * weighted, factors };
}

/**
 * Otelin çekiciliği: kalitesi, bölgesi ve menzilindeki mağazalar (kimin
 * olursa olsun). Henüz kurulmamış otel için de (yapı menüsü): parsel ve tanım.
 */
export function hotelAttraction(state: GameState, def: BuildingDef, tileId: number, districtId: number): number {
  const tile = state.map.tiles[tileId];
  let nearby = 0;
  if (tile) {
    for (const other of Object.values(state.buildings)) {
      const weight = TOURISM.attraction[other.defId];
      if (!weight) continue;
      const at = state.map.tiles[other.tileId];
      if (!at || Math.abs(at.x - tile.x) + Math.abs(at.y - tile.y) > def.radius) continue;
      nearby += weight;
    }
  }
  const archetype = state.districts[districtId]?.archetype;
  const district = (archetype && TOURISM.district[archetype]) || 1;
  return (0.8 + def.quality * TOURISM.qualityWeight) * district * (1 + Math.min(TOURISM.attractionCap, nearby));
}

/**
 * Şehrin ağırlayabileceği oda: nüfusun payı, taban ve şehrin bütün
 * çekiciliği (sinema, restoran, kafe; kimin olursa olsun). Şehir doldukça büyüyor.
 */
export function absorbableRooms(state: GameState): number {
  let population = 0;
  for (const district of state.districts) population += district.population;
  let attraction = 0;
  for (const building of Object.values(state.buildings)) attraction += TOURISM.attraction[building.defId] ?? 0;
  return population * TOURISM.roomsPerCapita + TOURISM.roomsBase + attraction * TOURISM.roomsPerAttraction;
}

/** Şehirdeki bütün otel odaları. */
export function cityRooms(buildings: Iterable<BuildingInstance>): number {
  let rooms = 0;
  for (const building of buildings) {
    const def = BUILDING_BY_ID[building.defId];
    if (isHotel(def)) rooms += def!.capacity;
  }
  return rooms;
}

/**
 * Kalabalığın doluluktan düşürdüğü: odalar ağırlanabilene oranla, sınırsız.
 * Odalar ağırlanabilenin iki katına varınca en iyi gün de tabana iniyor:
 * şehrin turizmi oda sayısıyla değil ziyaretçiyle büyüyor.
 */
export function crowding(rooms: number, absorbable: number): number {
  return TOURISM.crowding * (rooms / Math.max(1, absorbable));
}

/** Doluluk: fiyat kaydırıyor, sonra taban ile %100 arası. Fiyat 1'de kaydırma yok. */
export function hotelOccupancy(raw: number, rate: number): number {
  const shifted = rate === 1 ? raw : raw - TOURISM.elasticity * (rate - 1);
  return Math.max(TOURISM.floor, Math.min(1, shifted));
}

/** Oda fiyatı seviyesi (kira komutu); yokluğu piyasa fiyatı. */
export function roomRateOf(building: BuildingInstance): number {
  return building.rent ?? 1;
}

/** Odanın bir gecesi: kategorinin piyasa fiyatı × seviye. */
export function roomPrice(rate: number): number {
  return CATEGORIES.lodging.basePrice * rate;
}

export interface HotelDay {
  occupancy: number;
  /** Talep × çekicilik − kalabalık: fiyat kaydırmadan, kırpılmadan (1'i aşarsa oda yetmiyor). */
  raw: number;
  revenue: number;
  cogs: number;
}

/** Bir otelin bugünü, verilen şehir odasıyla ve fiyatla (pazar adımı, tahmin, arayüz aynı hesap). */
export function hotelDay(
  state: GameState,
  def: BuildingDef,
  tileId: number,
  districtId: number,
  rooms: number,
  rate: number,
  demand: TourismDemand = tourismDemand(state),
  costMultiplier = 1,
): HotelDay {
  const raw = demand.index * hotelAttraction(state, def, tileId, districtId) - crowding(rooms, absorbableRooms(state));
  const occupancy = hotelOccupancy(raw, rate);
  const revenue = def.capacity * occupancy * roomPrice(rate);
  return { occupancy, raw, revenue, cogs: revenue * CATEGORIES.lodging.costRatio * costMultiplier };
}

/**
 * Pazar adımı (kiralıklardan sonra): her otelin doluluğu ve defteri. Rakip
 * otel yok (Tur 93); oyuncunun otelleri şehrin ziyaretçisini paylaşıyor.
 */
export function runHotels(state: GameState, buildings: BuildingInstance[], costMultiplier: number): void {
  let hotels: BuildingInstance[] | null = null;
  for (const building of buildings) {
    if (!isHotel(BUILDING_BY_ID[building.defId])) continue;
    (hotels ??= []).push(building);
  }
  if (!hotels) return;
  const demand = tourismDemand(state);
  const rooms = cityRooms(hotels);
  for (const building of hotels) {
    const def = BUILDING_BY_ID[building.defId]!;
    const company = state.companies[building.companyId];
    if (!company) continue;
    const day = hotelDay(state, def, building.tileId, building.districtId, rooms, roomRateOf(building), demand, costMultiplier);
    building.last.unitsSold = def.capacity * day.occupancy;
    building.last.capacityUsed = day.occupancy;
    building.last.revenue = day.revenue;
    building.last.cogs = day.cogs;
    building.last.profit += day.revenue - day.cogs;
    building.last.share = day.occupancy;
    company.today.revenue += day.revenue;
    company.today.cogs += day.cogs;
  }
}

export interface HotelOutlook {
  rooms: number;
  rate: number;
  /** Odanın bir gecesi bu fiyatla. */
  price: number;
  /** Bugünkü doluluk (dünün defteri: son pazar adımı). */
  occupancy: number;
  /** Bu fiyatla bugünkü talepte doluluk ve gelir. */
  target: number;
  revenueAtTarget: number;
  /** Fiyatsız ham doluluk: 1'i aşarsa oda yetmiyor, fiyat kazandırır. */
  raw: number;
  demand: TourismDemand;
  attraction: number;
  /** Şehirdeki otel odaları ve ağırlanabilen. */
  cityRooms: number;
  absorbable: number;
}

/** Otelin masası (arayüz): bugünkü talep, çekicilik, verilen fiyatla doluluk. */
export function hotelOutlook(state: GameState, buildingId: string, rate?: number): HotelOutlook | null {
  const building = state.buildings[buildingId];
  const def = building ? BUILDING_BY_ID[building.defId] : undefined;
  if (!building || !def || !isHotel(def)) return null;
  const level = rate ?? roomRateOf(building);
  const demand = tourismDemand(state);
  const rooms = cityRooms(Object.values(state.buildings));
  const day = hotelDay(state, def, building.tileId, building.districtId, rooms, level, demand);
  return {
    rooms: def.capacity,
    rate: level,
    price: roomPrice(level),
    occupancy: building.last.capacityUsed,
    target: day.occupancy,
    revenueAtTarget: day.revenue,
    raw: day.raw,
    demand,
    attraction: hotelAttraction(state, def, building.tileId, building.districtId),
    cityRooms: rooms,
    absorbable: absorbableRooms(state),
  };
}

/** Oda fiyatının sınırları: kiranınkiler (aynı komut). */
export const ROOM_RATE = REAL_ESTATE.rent;
