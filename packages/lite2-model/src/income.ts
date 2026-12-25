/**
 * Gelir: bir karonun saatlik geliri, nedenleriyle (docs/LITE-2-TASARIMI.md §4.3).
 * Ekran nedenleri oyuncunun diline çeviriyor; robotlar ve sunucu yalnız sayıya bakıyor.
 */
import {
  BUILDINGS,
  CHAINS,
  COLORS,
  EFFECT,
  FASHION,
  GOODS,
  LEVEL_RATE,
  MARGIN,
  NEWS,
  RULE_EFFECT,
  SHOP_MASTER,
  SHOP_NEWS,
  SOIL,
  SPEC_EFFECT,
  STOCK_NEWS,
  SUPPORT_LAND,
  WHOLESALE,
  WHOLESALE_LONG,
  type BuildingId,
  type Level,
  type MasterId,
  type NewsId,
  type PlanId,
  type SpecId,
} from './content';
import { neighbours, tileDistance, type City } from './city';
import { stream } from './rng';

export type Color = 0 | 1 | 2;
export interface OwnTile {
  k: BuildingId;
  l: Level;
  /** Butik: kartın rengi. */
  color?: Color;
  /** Ayakkabıcı ve oto bayi: satılmamış mal (₺, kat uygulanmadan) ve birikmeye başladığı gün. */
  stock?: number;
  since?: number;
  /** Üçüncü seviyede seçilen uzmanlık. */
  spec?: SpecId;
}
export interface RivalTile {
  rival: true;
  /** Aras'ın kopyaladığı dükkân. */
  copy: BuildingId | null;
  rate: number;
  /** Ela'nın senden alırken ödediği (₺). */
  paid?: number;
}
export type Tile = OwnTile | RivalTile;
export interface Live {
  id: NewsId;
  ready: boolean;
  /** `critic`: yazarın geldiği dükkân; öbürlerinde −1. */
  tile: number;
}
/** Gelirin baktığı her şey. */
export interface Board {
  city: City;
  tiles: readonly (Tile | null)[];
  masters: readonly MasterId[];
  day: number;
  live: Live | null;
  /** Dün gece seçilen ve bugün süren plan. */
  boost: PlanId | null;
}

export const REASON_CODES = [
  'marginBought', 'marginPartial', 'marginFull', 'strike', 'delivery', 'plaza', 'road', 'soil', 'shore', 'house', 'park', 'turbine',
  'otherShop', 'flour', 'goods', 'depot', 'power', 'billboard', 'harbor', 'processKinds', 'shopKinds', 'color', 'crowd', 'guild', 'marketKinds', 'denizBoard', 'master', 'flyers', 'news', 'seaside', 'terrace', 'workshops', 'spec', 'specNear',
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];
export interface Reason {
  code: ReasonCode;
  how: 'margin' | 'add' | 'times';
  value: number;
}
export interface TileIncome {
  rate: number;
  /** Kasaya değil stoğa giriyor (ayakkabıcı, oto bayi). */
  stocked: boolean;
  /** 0 pazardan, 1 işlemesi yanında, 2 tam zincir. */
  chain: 0 | 1 | 2;
  /** Katkı veren komşu karolar. */
  links: number[];
  reasons: Reason[];
}

const NONE: TileIncome = { rate: 0, stocked: false, chain: 0, links: [], reasons: [] };

export function own(tile: Tile | null | undefined): OwnTile | null {
  return tile && !('rival' in tile) ? tile : null;
}

/** Kazandığı kasaya değil stoğa mı giriyor. Spor ayakkabı beklemeden satıyor. */
export const stocks = (t: OwnTile): boolean => !!STOCK_NEWS[t.k] && t.spec !== 'sport';
/** Bekleyen malın gün gün katı. Değerlenen yalnız ayakkabı; oto bayi zaten her akşam satıyor. */
export const wholesaleOf = (t: OwnTile): readonly number[] => (t.k !== 'shoe' ? [1] : t.spec === 'bespoke' ? WHOLESALE_LONG : WHOLESALE);

/** O gün moda olan renk. */
export function fashionColor(seed: number, day: number): Color {
  return stream(seed, 'fashion', day).int(COLORS) as Color;
}

/** Destek binasının seviyesi etkisini büyütüyor. */
const support = (l: Level): number => 1 + EFFECT.supportLevel * (l - 1);

/** Malın gelebileceği yollar: komşulardan doğrudan (`over` −1), komşu bir deponun üstünden onun öbür komşularından. */
function ways(b: Board, i: number): { at: number; over: number }[] {
  const near = neighbours(i, b.city.size);
  const out = near.map((at) => ({ at, over: -1 }));
  for (const over of near) {
    if (own(b.tiles[over])?.k !== 'depot') continue;
    for (const at of neighbours(over, b.city.size)) if (at !== i && !near.includes(at)) out.push({ at, over });
  }
  return out;
}

interface Route {
  chain: number[];
  depots: number[];
  /** Malın yolu: her adım iki komşu karo; arada depo varsa iki adım. */
  legs: [number, number][];
}
/** Tedarikçinin ve üstünden geçilen depoların dükkâna kattığı. İki depolu zincir iki kat kazanmıyor: en büyüğü sayılıyor. */
const deliveryOf = (b: Board, maker: number): number => EFFECT.delivery * ((own(b.tiles[maker])?.l ?? 1) - 1);
const depotOf = (b: Board, depots: number[]): number => (depots.length ? EFFECT.depot * support(Math.max(...depots.map((j) => own(b.tiles[j])!.l)) as Level) : 0);

/**
 * Malın yolu: en uzun zincir, aynı uzunlukta olanlardan dükkâna en çok
 * kazandıran. Yalnız tedarikçinin seviyesine baksaydı ikinci bir değirmen
 * kurmak ya da büyütmek, elektrikli olandan malı kesip dükkânı küçültürdü.
 */
function route(b: Board, i: number): Route {
  const shop = own(b.tiles[i]);
  const def = shop && BUILDINGS[shop.k];
  let best: Route = { chain: [], depots: [], legs: [] };
  if (!def || def.role !== 'shop' || !def.family) return best;
  const [raw, process] = CHAINS[def.family];
  const from = (to: number, k: BuildingId) => ways(b, to).filter(({ at }) => own(b.tiles[at])?.k === k);
  const haul = (at: number, over: number, to: number): [number, number][] => (over < 0 ? [[at, to]] : [[at, over], [over, to]]);
  let bestGain = 0;
  for (const maker of from(i, process)) {
    const fields = from(maker.at, raw);
    for (const field of fields.length ? fields : [null]) {
      const chain = field ? [maker.at, field.at] : [maker.at];
      const depots = [...new Set([maker.over, field?.over ?? -1])].filter((j) => j >= 0);
      const gain = deliveryOf(b, maker.at) + depotOf(b, depots) + (powerOf(b, maker.at)?.value ?? 0);
      if (chain.length < best.chain.length || (chain.length === best.chain.length && gain <= bestGain + 1e-9)) continue;
      best = { chain, depots, legs: [...haul(maker.at, maker.over, i), ...(field ? haul(field.at, field.over, maker.at) : [])] };
      bestGain = gain;
    }
  }
  return best;
}
/** Dükkânın kendi zinciri: [işleme] ya da [işleme, ham] karoları; yoksa boş. */
export const supplyOf = (b: Board, i: number): number[] => route(b, i).chain;
/** Dükkâna gelen malın adımları, dükkândan geriye doğru. */
export const haulsOf = (b: Board, i: number): [number, number][] => route(b, i).legs;

/** Şehirde kurulu farklı dükkân ya da işleme türleri. */
function kindsOf(b: Board, role: 'shop' | 'process'): Set<BuildingId> {
  const kinds = new Set<BuildingId>();
  for (const tile of b.tiles) {
    const t = own(tile);
    if (t && BUILDINGS[t.k].role === role) kinds.add(t.k);
  }
  return kinds;
}

/** İşlemeye yetişen en güçlü şebeke; yoksa null. Şebekeler birbirini hızlandırmıyor. */
function powerOf(b: Board, i: number): { grid: number; value: number } | null {
  const t = own(b.tiles[i]);
  if (!t || t.k === 'grid' || BUILDINGS[t.k].role !== 'process') return null;
  let best: { grid: number; value: number } | null = null;
  b.tiles.forEach((tile, j) => {
    const grid = own(tile);
    if (grid?.k !== 'grid' || tileDistance(i, j, b.city.size) > EFFECT.powerReach) return;
    const value = EFFECT.power * support(grid.l);
    if (!best || value > best.value) best = { grid: j, value };
  });
  return best;
}

/**
 * Şebekenin yanındaki Evler müşteri göndermiyor. `k` binası `i` arsasındaysa bu
 * kural orada geçiyor mu ve binanın payı ne: susan ev, susturan şebeke ya da
 * müşterisiz kalan dükkân. Ekran nedenini bununla söylüyor.
 */
export function silence(b: Board, k: BuildingId, i: number): 'house' | 'grid' | 'shop' | null {
  const beside = (j: number, what: BuildingId): boolean => neighbours(j, b.city.size).some((h) => own(b.tiles[h])?.k === what);
  if (k === 'house') return beside(i, 'grid') ? 'house' : null;
  if (k === 'grid') return beside(i, 'house') ? 'grid' : null;
  return BUILDINGS[k].role === 'shop' && neighbours(i, b.city.size).some((j) => own(b.tiles[j])?.k === 'house' && beside(j, 'grid')) ? 'shop' : null;
}

/** `now`: şu an; `calm`: haber, günün rengi ve el ilanı yokken (satış değeri ve önizleme buna bakıyor). */
export function tileIncome(b: Board, i: number, when: 'now' | 'calm' = 'now'): TileIncome {
  const t = own(b.tiles[i]);
  if (!t) return NONE;
  const def = BUILDINGS[t.k];
  const shop = def.role === 'shop';
  const land = b.city.land[i] ?? null;
  const near = neighbours(i, b.city.size);
  const live = when === 'now' ? b.live : null;
  const reasons: Reason[] = [];
  const links = new Set<number>();
  let add = 0;
  let times = 1;
  const plus = (code: ReasonCode, value: number): void => {
    add += value;
    reasons.push({ code, how: 'add', value });
  };
  const by = (code: ReasonCode, value: number): void => {
    times *= value;
    reasons.push({ code, how: 'times', value });
  };
  const news = (id: NewsId): number | null => (live?.id === id ? NEWS[id].times![live.ready ? 1 : 0] : null);

  let rate = def.base * LEVEL_RATE[t.l];
  let chain: 0 | 1 | 2 = 0;
  /** Dükkânın işlemesi; işlemenin kendisi. */
  let maker = i;
  /** Dükkânın malı depodan geçiyor; panosu onu görüyor; limanı ona müşteri getiriyor. */
  let stored = false;
  let seen = false;
  let ships = false;
  if (shop) {
    const { chain: supply, depots } = route(b, i);
    chain = supply.length as 0 | 1 | 2;
    for (const j of supply) links.add(j);
    const struck = live?.id === 'strike' && !live.ready;
    const margin = struck || chain === 0 ? MARGIN.bought : chain === 1 ? MARGIN.partial : b.city.rules.includes('industrial') ? MARGIN.industrial : MARGIN.full;
    rate *= margin;
    reasons.push({ code: struck && chain > 0 ? 'strike' : chain === 0 ? 'marginBought' : chain === 1 ? 'marginPartial' : 'marginFull', how: 'margin', value: margin });
    maker = supply[0] ?? -1;
    const delivery = deliveryOf(b, maker);
    if (delivery) plus('delivery', delivery);
    stored = depots.length > 0;
    if (stored) plus('depot', depotOf(b, depots));
    for (const j of depots) links.add(j);
    if (land === 'plaza') plus('plaza', EFFECT.plaza);
    if (land === 'road') plus('road', EFFECT.road);
    if (b.city.rules.includes('guild')) {
      const others = kindsOf(b, 'shop').size - 1;
      if (others > 0) plus('guild', EFFECT.guild * others);
    }
    const same = b.tiles.filter((o) => o && ('rival' in o ? o.copy === t.k : o.k === t.k)).length - 1;
    // Açık pazar cezayı kaldırmıyor, yarıya indiriyor: kaldırdığında tek dükkânı çoğaltmak yetiyordu.
    if (same > 0) by('crowd', 1 - Math.min(EFFECT.crowdMax, EFFECT.crowd * same) * (b.city.rules.includes('openmarket') ? RULE_EFFECT.openCrowd : 1));
    if (t.k === 'dealer') {
      const others = [...kindsOf(b, 'process')].filter((k) => k !== CHAINS.auto[1]).length;
      if (others > 0) plus('processKinds', (t.spec === 'gallery' ? SPEC_EFFECT.gallery : EFFECT.dealerKinds) * others);
      const customers = b.tiles.filter((o) => own(o) && own(o)!.k !== 'dealer' && BUILDINGS[own(o)!.k].role === 'shop').length;
      if (t.spec === 'fleet' && customers > 0) plus('spec', SPEC_EFFECT.fleet * customers);
    }
    if (t.k === 'airline') {
      const others = kindsOf(b, 'shop').size - 1;
      if (others > 0) plus('shopKinds', (t.spec === 'charter' ? SPEC_EFFECT.charter : EFFECT.airlineKinds) * others);
    }
    b.tiles.forEach((tile, j) => {
      const at = own(tile);
      const poster = at?.k === 'billboard' && (j % b.city.size === i % b.city.size || Math.floor(j / b.city.size) === Math.floor(i / b.city.size));
      if (poster) seen = true;
      if (at?.k === 'harbor') ships = true;
      if (poster || at?.k === 'harbor') {
        plus(at!.k as 'billboard' | 'harbor', EFFECT[at!.k as 'billboard' | 'harbor'] * support(at!.l));
        links.add(j);
      }
      // Uzmanlaşmış dükkânın uzaktan etkisi; kendi ailesini büyütmüyor.
      if (at && at.k !== t.k && (at.spec === 'hub' || (at.spec === 'takeaway' && tileDistance(i, j, b.city.size) <= SPEC_EFFECT.takeawayReach))) {
        plus('specNear', SPEC_EFFECT[at.spec]);
        links.add(j);
      }
      if (t.spec === 'greenpower' && (at?.k === 'solar' || at?.k === 'turbine')) {
        plus('spec', SPEC_EFFECT.greenpower);
        links.add(j);
      }
    });
    if (when === 'now' && b.boost === 'flyers') plus('flyers', EFFECT.flyers);
    const master = SHOP_MASTER[t.k];
    if (master && b.masters.includes(master)) plus('master', EFFECT.master);
    if (t.spec === 'palace' && chain === 2) by('spec', SPEC_EFFECT.palace);
    if (t.spec === 'sport') by('spec', SPEC_EFFECT.sport);
    if (t.spec === 'online') plus('spec', SPEC_EFFECT.online);
    if (t.spec === 'basics') by('spec', SPEC_EFFECT.basics);
    else if (t.k === 'boutique' && when === 'now') {
      const match = t.color === fashionColor(b.city.seed, b.day);
      if (t.spec === 'couture' && match) by('spec', SPEC_EFFECT.couture);
      else by('color', match ? FASHION.match : FASHION.miss);
    }
  }
  if (SOIL[t.k] && land === SOIL[t.k]) by('soil', EFFECT.soil);
  if ((def.role === 'raw' || def.role === 'process') && b.city.rules.includes('workshops')) by('workshops', RULE_EFFECT.workshops);
  // Elektrik: işlemenin kendisi ve ondan mal alan dükkân.
  const power = powerOf(b, maker);
  if (power) {
    plus('power', power.value);
    links.add(power.grid);
  }

  let shore = false;
  let park = false;
  let wind = false;
  let home = false;
  let hall = false;
  const kindsNear = new Set<BuildingId>();
  for (const j of near) {
    if (b.city.land[j] === 'water') shore = true;
    const tile = b.tiles[j];
    if (!tile) continue;
    if ('rival' in tile) {
      if (shop && b.city.rival === 'deniz') plus('denizBoard', EFFECT.denizBoard);
      continue;
    }
    const before = reasons.length;
    const grow = support(tile.l) * (SUPPORT_LAND[tile.k] && b.city.land[j] === SUPPORT_LAND[tile.k] ? 2 : 1);
    if (tile.k === 'house' && shop && !silence(b, 'house', j)) {
      home = true;
      plus('house', (t.k === 'bakery' ? EFFECT.houseBakery : EFFECT.houseShop) * grow * (b.city.rules.includes('housing') ? RULE_EFFECT.housing : 1));
    }
    if (tile.k === 'cityhall') hall = true;
    if (tile.k === 'park' && (shop || t.k === 'house')) {
      park = true;
      const base = t.k === 'house' ? EFFECT.parkHouse : t.k === 'boutique' ? EFFECT.parkBoutique : EFFECT.parkShop;
      plus('park', base * grow * (b.city.rules.includes('green') ? RULE_EFFECT.greenPark : 1));
    }
    if (tile.k === 'turbine' && t.k !== 'turbine' && t.k !== 'park') {
      wind = true;
      plus('turbine', EFFECT.turbine * grow);
    }
    const otherShop = BUILDINGS[tile.k].role === 'shop';
    if (otherShop) kindsNear.add(tile.k);
    if (t.k === 'cafe' && otherShop && tile.k !== 'cafe') plus('otherShop', EFFECT.cafeOtherShop);
    if (t.spec === 'library' && otherShop && tile.k !== 'cafe') plus('spec', SPEC_EFFECT.library);
    if (tile.spec === 'local' && shop && t.k !== tile.k) plus('specNear', SPEC_EFFECT.local);
    if (tile.spec === 'charger') plus('specNear', SPEC_EFFECT.charger);
    if (t.k === 'cafe' && tile.k === 'mill') plus('flour', EFFECT.cafeFlour);
    if (GOODS[t.k]?.includes(tile.k)) plus('goods', EFFECT.goods);
    if (shop && b.city.rules.includes('terrace')) plus('terrace', EFFECT.terrace);
    if (reasons.length > before || (t.k === 'market' && otherShop)) links.add(j);
  }
  if (shore && (t.k === 'cafe' || t.k === 'house')) plus('shore', EFFECT.shore);
  if (shore && shop && b.city.rules.includes('seaside')) plus('seaside', EFFECT.seaside);
  if (t.k === 'market') by('marketKinds', kindsNear.size);

  const hit = (id: NewsId, touched: boolean): void => {
    const factor = touched ? news(id) : null;
    if (factor !== null) by('news', factor);
  };
  if (live) hit(live.id, SHOP_NEWS[live.id] === t.k);
  hit('harvest', chain === 2);
  hit('festival', shop && park);
  hit('tourists', shore);
  hit('storm', wind);
  hit('critic', live?.tile === i);
  hit('strike', shop && !!live?.ready);
  // Stoklamayan ayakkabıcı haberi satarken değil o an görüyor.
  hit('school', t.spec === 'sport');
  hit('movein', home);
  hit('stockup', stored);
  hit('campaign', seen);
  hit('cruise', ships);
  hit('concert', hall);
  hit('smallshops', shop && t.l === 1);
  hit('parade', shop && (land === 'plaza' || land === 'road'));
  if (live?.id === 'flour' && t.k === 'bakery') {
    if (chain > 0) hit('flour', true);
    else if (!live.ready) by('news', 0);
  }
  return { rate: rate * Math.max(0.2, 1 + add) * times, stocked: stocks(t), chain, links: [...links], reasons };
}

export function cityIncome(b: Board, when: 'now' | 'calm' = 'now'): { cash: number; stock: number; total: number; rates: number[] } {
  let cash = 0;
  let stock = 0;
  const rates = b.tiles.map((_, i) => {
    const one = tileIncome(b, i, when);
    if (one.stocked) stock += one.rate;
    else cash += one.rate;
    return one.rate;
  });
  return { cash, stock, total: cash + stock, rates };
}
