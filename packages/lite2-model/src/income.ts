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
  LEVEL_RATE,
  MARGIN,
  NEWS,
  RULE_EFFECT,
  SHOP_MASTER,
  SOIL,
  SUPPORT_LAND,
  type BuildingId,
  type Level,
  type MasterId,
  type NewsId,
  type PlanId,
} from './content';
import { neighbours, type City } from './city';
import { stream } from './rng';

export type Color = 0 | 1 | 2;
export interface OwnTile {
  k: BuildingId;
  l: Level;
  /** Butik: kartın rengi. */
  color?: Color;
  /** Ayakkabıcı: satılmamış mal (₺, kat uygulanmadan) ve birikmeye başladığı gün. */
  stock?: number;
  since?: number;
}
export interface RivalTile {
  rival: true;
  /** Aras'ın kopyaladığı dükkân. */
  copy: BuildingId | null;
  rate: number;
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
  'otherShop', 'flour', 'color', 'crowd', 'guild', 'marketKinds', 'denizBoard', 'master', 'flyers', 'news',
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];
export interface Reason {
  code: ReasonCode;
  how: 'margin' | 'add' | 'times';
  value: number;
}
export interface TileIncome {
  rate: number;
  /** Kasaya değil stoğa giriyor (ayakkabıcı). */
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

/** O gün moda olan renk. */
export function fashionColor(seed: number, day: number): Color {
  return stream(seed, 'fashion', day).int(COLORS) as Color;
}

/** Dükkânın kendi zinciri: [işleme] ya da [işleme, ham] karoları; yoksa boş. */
export function supplyOf(b: Board, i: number): number[] {
  const shop = own(b.tiles[i]);
  const def = shop && BUILDINGS[shop.k];
  if (!def || def.role !== 'shop' || !def.family) return [];
  const [raw, process] = CHAINS[def.family];
  let best: number[] = [];
  let bestLevel = 0;
  for (const j of neighbours(i, b.city.size)) {
    const maker = own(b.tiles[j]);
    if (maker?.k !== process) continue;
    const field = neighbours(j, b.city.size).find((h) => own(b.tiles[h])?.k === raw);
    const chain = field === undefined ? [j] : [j, field];
    if (chain.length > best.length || (chain.length === best.length && maker.l > bestLevel)) {
      best = chain;
      bestLevel = maker.l;
    }
  }
  return best;
}

/** Şehirde kurulu farklı dükkân türleri. */
function shopKinds(b: Board): Set<BuildingId> {
  const kinds = new Set<BuildingId>();
  for (const tile of b.tiles) {
    const t = own(tile);
    if (t && BUILDINGS[t.k].role === 'shop') kinds.add(t.k);
  }
  return kinds;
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
  if (shop) {
    const supply = supplyOf(b, i);
    chain = supply.length as 0 | 1 | 2;
    for (const j of supply) links.add(j);
    const struck = live?.id === 'strike' && !live.ready;
    const margin = struck || chain === 0 ? MARGIN.bought : chain === 1 ? MARGIN.partial : b.city.rules.includes('industrial') ? MARGIN.industrial : MARGIN.full;
    rate *= margin;
    reasons.push({ code: struck && chain > 0 ? 'strike' : chain === 0 ? 'marginBought' : chain === 1 ? 'marginPartial' : 'marginFull', how: 'margin', value: margin });
    const maker = own(b.tiles[supply[0] ?? -1]);
    if (maker && maker.l > 1) plus('delivery', EFFECT.delivery * (maker.l - 1));
    if (land === 'plaza') plus('plaza', EFFECT.plaza);
    if (land === 'road') plus('road', EFFECT.road);
    if (b.city.rules.includes('guild')) {
      const others = shopKinds(b).size - 1;
      if (others > 0) plus('guild', EFFECT.guild * others);
    }
    const same = b.tiles.filter((o) => o && ('rival' in o ? o.copy === t.k : o.k === t.k)).length - 1;
    // Açık pazar cezayı kaldırmıyor, yarıya indiriyor: kaldırdığında tek dükkânı çoğaltmak yetiyordu.
    if (same > 0) by('crowd', 1 - Math.min(EFFECT.crowdMax, EFFECT.crowd * same) * (b.city.rules.includes('openmarket') ? RULE_EFFECT.openCrowd : 1));
    if (when === 'now' && b.boost === 'flyers') plus('flyers', EFFECT.flyers);
    const master = SHOP_MASTER[t.k];
    if (master && b.masters.includes(master)) plus('master', EFFECT.master);
    if (t.k === 'boutique' && when === 'now') by('color', t.color === fashionColor(b.city.seed, b.day) ? FASHION.match : FASHION.miss);
  }
  if (SOIL[t.k] && land === SOIL[t.k]) by('soil', EFFECT.soil);

  let shore = false;
  let park = false;
  let wind = false;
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
    const grow = (1 + EFFECT.supportLevel * (tile.l - 1)) * (SUPPORT_LAND[tile.k] && b.city.land[j] === SUPPORT_LAND[tile.k] ? 2 : 1);
    if (tile.k === 'house' && shop) plus('house', (t.k === 'bakery' ? EFFECT.houseBakery : EFFECT.houseShop) * grow);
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
    if (t.k === 'cafe' && tile.k === 'mill') plus('flour', EFFECT.cafeFlour);
    if (reasons.length > before || (t.k === 'market' && otherShop)) links.add(j);
  }
  if (shore && (t.k === 'cafe' || t.k === 'house')) plus('shore', EFFECT.shore);
  if (t.k === 'market') by('marketKinds', kindsNear.size);

  const hit = (id: NewsId, touched: boolean): void => {
    const factor = touched ? news(id) : null;
    if (factor !== null) by('news', factor);
  };
  hit('cold', t.k === 'cafe');
  hit('fashionweek', t.k === 'boutique');
  hit('harvest', chain === 2);
  hit('festival', shop && park);
  hit('tourists', shore);
  hit('storm', wind);
  hit('critic', live?.tile === i);
  hit('strike', shop && !!live?.ready);
  if (live?.id === 'flour' && t.k === 'bakery') {
    if (chain > 0) hit('flour', true);
    else if (!live.ready) by('news', 0);
  }
  return { rate: rate * Math.max(0.2, 1 + add) * times, stocked: t.k === 'shoe', chain, links: [...links], reasons };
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
