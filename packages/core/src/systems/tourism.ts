import { BUILDING_BY_ID, CATEGORIES, REAL_ESTATE, SEASONS, SEASON_WEATHER, TOURISM, TOURISM_EVENTS } from '@capital/content';
import type { BuildingDef, CategoryId, CityTypeId, SeasonId, TourismEventDef, WeatherId } from '@capital/content';
import { createRng, nextFloat } from '../rng';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { pushNews } from '../news';
import { seasonOf } from './living';
import type { BuildingInstance, GameState } from '../types';
import { cityTypeOf } from './cityType';
import { cityWeather } from './weather';
import { categoryRevenueRate } from './council';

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
  /** Talep: taban × şehrin türü × mevsim × hava × süren turizm olayı. */
  index: number;
  cityType: CityTypeId;
  season: SeasonId;
  weather: WeatherId;
  /** Süren turizm olayları (Tur 93; festival, fuar, kayıp sezon). */
  events: TourismEventDef[];
  /** Çarpanlar (arayüz için). */
  factors: { cityType: number; season: number; weather: number; event: number };
}

/** Şehrin bugünkü turizm talebi. */
export function tourismDemand(state: GameState): TourismDemand {
  const cityType = cityTypeOf(state).id;
  const { weather, season } = cityWeather(state);
  const events = activeTourismEvents(state);
  const factors = {
    cityType: TOURISM.cityType[cityType] ?? 1,
    season: TOURISM.season[cityType]?.[season.id] ?? 1,
    weather: TOURISM.weather[weather.id] ?? 1,
    event: events.reduce((product, def) => product * def.factor, 1),
  };
  return {
    index: TOURISM.base * factors.cityType * factors.season * factors.weather * factors.event,
    cityType,
    season: season.id,
    weather: weather.id,
    events,
    factors,
  };
}

// ------------------------------------------------------------ takvim (Tur 93)

const YEAR_DAYS = 365;
const EVENT_SALT = 0x5be0cd19;
const seasonSpans = new Map<string, [number, number] | null>();

/** Yılın içinde mevsimin ilk ve son günü (kış dışındaki mevsimler yılın içinde bitişik). */
function seasonSpan(year: number, season: SeasonId): [number, number] | null {
  const key = `${year}:${season}`;
  if (seasonSpans.has(key)) return seasonSpans.get(key)!;
  let first = -1;
  let last = -1;
  for (let day = year * YEAR_DAYS; day < (year + 1) * YEAR_DAYS; day++) {
    if (seasonOf(day).id !== season) continue;
    if (first < 0) first = day;
    last = day;
  }
  const span: [number, number] | null = first < 0 ? null : [first, last];
  seasonSpans.set(key, span);
  return span;
}

/**
 * Olayın başlayabileceği günler: mevsimin ilk gününden, mevsimin son gününü
 * de kapsayan son başlangıca kadar (ikisi de dahil; Bugbot #123). Olay
 * mevsimden uzunsa yalnız ilk gün.
 */
export function eventStartRange(first: number, last: number, days: number): { min: number; max: number } {
  return { min: first, max: Math.max(first, last - days + 1) };
}

/**
 * Olayın o yılki penceresi: mevsimin içinde, tohumdan ve yıldan. Şansı olan
 * olay o yıl gelmeyebilir. Durumsuz; `state.rng` çekilmiyor.
 */
export function tourismEventWindow(seed: number, def: TourismEventDef, year: number): { start: number; end: number } | null {
  const index = TOURISM_EVENTS.indexOf(def);
  const die = createRng(((seed ^ EVENT_SALT) ^ Math.imul(year * 16 + index + 1, 0x9e3779b1)) >>> 0);
  const roll = nextFloat(die);
  if (def.chance !== undefined && roll >= def.chance) return null;
  const span = seasonSpan(year, def.season);
  if (!span) return null;
  const range = eventStartRange(span[0], span[1], def.days);
  const start = range.min + Math.floor(nextFloat(die) * (range.max - range.min + 1));
  return { start, end: start + def.days };
}

/** Bugün süren turizm olayları (şehrin türüne göre). Rastgele olaylar kapalıysa yok. */
export function activeTourismEvents(state: GameState): TourismEventDef[] {
  if (state.flags.randomEvents === false) return [];
  const day = state.time.day;
  const year = Math.floor(day / YEAR_DAYS);
  const cityType = cityTypeOf(state).id;
  const out: TourismEventDef[] = [];
  for (const def of TOURISM_EVENTS) {
    if (!def.cityTypes.includes(cityType)) continue;
    const window = tourismEventWindow(state.meta.seed, def, year);
    if (window && day >= window.start && day < window.end) out.push(def);
  }
  return out;
}

/**
 * Bugünden `untilDay`e (hariç) kadar süren ya da başlayacak turizm olayları,
 * başlangıca göre (Tur 94: senaryonun açılışı ve hedef paneli). Takvim
 * durumsuz: tohum ve yıldan. Rastgele olaylar kapalıysa yok.
 */
export function upcomingTourismEvents(state: GameState, untilDay: number): Array<{ def: TourismEventDef; start: number; end: number }> {
  if (state.flags.randomEvents === false) return [];
  const today = state.time.day;
  const cityType = cityTypeOf(state).id;
  const out: Array<{ def: TourismEventDef; start: number; end: number }> = [];
  for (let year = Math.floor(today / YEAR_DAYS); year * YEAR_DAYS < untilDay; year++) {
    for (const def of TOURISM_EVENTS) {
      if (!def.cityTypes.includes(cityType)) continue;
      const window = tourismEventWindow(state.meta.seed, def, year);
      if (window && window.end > today && window.start < untilDay) out.push({ def, ...window });
    }
  }
  return out.sort((a, b) => a.start - b.start || TOURISM_EVENTS.indexOf(a.def) - TOURISM_EVENTS.indexOf(b.def));
}

/** Bugün başlayan turizm olayları (haber için). */
export function startingTourismEvents(state: GameState): Array<{ def: TourismEventDef; days: number }> {
  if (state.flags.randomEvents === false) return [];
  const day = state.time.day;
  const year = Math.floor(day / YEAR_DAYS);
  const cityType = cityTypeOf(state).id;
  const out: Array<{ def: TourismEventDef; days: number }> = [];
  for (const def of TOURISM_EVENTS) {
    if (!def.cityTypes.includes(cityType)) continue;
    const window = tourismEventWindow(state.meta.seed, def, year);
    if (window && window.start === day) out.push({ def, days: window.end - window.start });
  }
  return out;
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
  // Olaylar yılın birkaç haftası: ortalamaya katılmıyor.
  const factors = { cityType: today.factors.cityType, season, weather: season > 0 ? weighted / season : 1, event: 1 };
  return { ...today, events: [], index: TOURISM.base * factors.cityType * weighted, factors };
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

/** Pazar adımının otel günü (Tur 93: talepten önce planlanıyor, misafirler mağazalara harcıyor). */
export interface HotelPlan {
  building: BuildingInstance;
  day: HotelDay;
}

/**
 * Otellerin bugünü, pazarın talep adımından önce: doluluk mağazaların
 * satışına bağlı değil (talep, çekicilik, kalabalık, fiyat). Otel yoksa boş.
 */
export function planHotels(state: GameState, buildings: BuildingInstance[], costMultiplier: number): HotelPlan[] {
  const hotels: BuildingInstance[] = [];
  for (const building of buildings) if (isHotel(BUILDING_BY_ID[building.defId])) hotels.push(building);
  if (hotels.length === 0) return [];
  const demand = tourismDemand(state);
  const rooms = cityRooms(hotels);
  const plans: HotelPlan[] = [];
  for (const building of hotels) {
    if (!state.companies[building.companyId]) continue;
    const def = BUILDING_BY_ID[building.defId]!;
    plans.push({ building, day: hotelDay(state, def, building.tileId, building.districtId, rooms, roomRateOf(building), demand, costMultiplier) });
  }
  return plans;
}

/** Bölge → bu gece oteldeki misafir (dolu oda). */
export function hotelGuests(plans: HotelPlan[]): Map<number, number> {
  const guests = new Map<number, number>();
  for (const { building, day } of plans) {
    const def = BUILDING_BY_ID[building.defId]!;
    guests.set(building.districtId, (guests.get(building.districtId) ?? 0) + def.capacity * day.occupancy);
  }
  return guests;
}

/** Misafirlerin bölgeye getirdiği talep (birim, kategoriye göre). */
export function guestDemand(guests: number): Partial<Record<CategoryId, number>> {
  const out: Partial<Record<CategoryId, number>> = {};
  for (const [category, perGuest] of Object.entries(TOURISM.guestSpend) as Array<[CategoryId, number]>) out[category] = guests * perGuest;
  return out;
}

/**
 * Pazar adımı (kiralıklardan sonra): otellerin defteri. Meclisin konaklama
 * vergisi ya da teşviki (Tur 93) ciroya, mağazalardaki gibi.
 */
export function applyHotels(state: GameState, plans: HotelPlan[], revenueRate = 0): void {
  for (const { building, day } of plans) {
    const def = BUILDING_BY_ID[building.defId]!;
    const company = state.companies[building.companyId]!;
    const revenue = day.revenue * (1 + revenueRate);
    building.last.unitsSold = def.capacity * day.occupancy;
    building.last.capacityUsed = day.occupancy;
    building.last.revenue = revenue;
    building.last.cogs = day.cogs;
    building.last.profit += revenue - day.cogs;
    building.last.share = day.occupancy;
    company.today.revenue += revenue;
    company.today.cogs += day.cogs;
  }
}

/**
 * Şirketin bu şehirdeki otellerinin bugünkü gecelemesi (Tur 94): dolu oda,
 * pazar adımının defterinden (`last.unitsSold`); otel sayısı ve tam dolu
 * olanlar.
 */
export function hotelNightsToday(state: GameState, companyId: string = state.playerCompanyId): { nights: number; hotels: number; full: number } {
  let nights = 0;
  let hotels = 0;
  let full = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== companyId || !isHotel(BUILDING_BY_ID[building.defId])) continue;
    hotels++;
    nights += building.last.unitsSold;
    if (building.last.capacityUsed >= 1 - 1e-9) full++;
  }
  return { nights, hotels, full };
}

export interface HotelOutlook {
  rooms: number;
  rate: number;
  /** Odanın bir gecesi bu fiyatla. */
  price: number;
  /** Bugünkü doluluk (dünün defteri: son pazar adımı). */
  occupancy: number;
  /** Bu fiyatla bugünkü talepte doluluk ve gelir (meclisin konaklama oranıyla). */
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
  // Meclisin konaklama vergisi ya da teşviki (Codex #123): masanın geliri
  // pazar adımının deftere yazdığıyla (`applyHotels`) aynı.
  const lift = 1 + (state.policies?.length ? categoryRevenueRate(state, 'lodging') : 0);
  return {
    rooms: def.capacity,
    rate: level,
    price: roomPrice(level),
    occupancy: building.last.capacityUsed,
    target: day.occupancy,
    revenueAtTarget: day.revenue * lift,
    raw: day.raw,
    demand,
    attraction: hotelAttraction(state, def, building.tileId, building.districtId),
    cityRooms: rooms,
    absorbable: absorbableRooms(state),
  };
}

/** Oda fiyatının sınırları: kiranınkiler (aynı komut). */
export const ROOM_RATE = REAL_ESTATE.rent;

/**
 * Günlük adım (Tur 93): turizm olayı başlarken haber — yalnız oyuncunun
 * oteli varsa (otelsiz oyuncu için gürültü). Durum değiştirmiyor.
 */
export function runTourismTick(state: GameState): void {
  const starting = startingTourismEvents(state);
  if (starting.length === 0) return;
  const hasHotel = Object.values(state.buildings).some((b) => b.companyId === state.playerCompanyId && isHotel(BUILDING_BY_ID[b.defId]));
  if (!hasHotel) return;
  for (const { def, days } of starting) {
    pushNews(state, def.factor >= 1 ? 'good' : 'bad', tc('core.tourism.eventTitle', { name: def.name, days }), def.body);
  }
}

/** Şehirde otel var mı (meclisin konaklama önergesi, rakip oteli). */
export function cityHasHotel(state: GameState, companyId?: string): boolean {
  for (const building of Object.values(state.buildings)) {
    if (companyId !== undefined && building.companyId !== companyId) continue;
    if (isHotel(BUILDING_BY_ID[building.defId])) return true;
  }
  return false;
}
