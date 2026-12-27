import { BUILDING_BY_ID, STRUCTURE_BY_ID, TAKEOVER, TRADED_GOODS, formatPercent, localizeDecimal } from '@capital/content';
import type { BuildingDef } from '@capital/content';
import { formatMoney } from '../format';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { pushNews } from '../news';
import type { BuildingInstance, CommandResult, CompanyState, GameState, Tile } from '../types';
import { boostMultiplier } from './cards';
import { BUILDING_BOOK_RATIO } from './city';
import { overheadFor, recountBuildings } from './economy';
import { confidenceFor } from './equity';
import { collectEventModifiers } from './events';
import { SURPLUS_HAIRCUT, goodFlows } from './supply';

/**
 * Devralınan şirketin kararı (Tur 132).
 *
 * Devralma bir ödüldü, sonrası yoktu: binalar oyuncunun rengine dönüyor,
 * oyun bir şey sormuyordu. Artık devralınan şirket oyuncunun içinde bir BİRİM
 * ve üç yolu var:
 *
 *   - KENDİ ADIYLA SÜRSÜN (varsayılan): adı ve rengi kalıyor, bedeli yok.
 *     Binaları eskisi gibi oyuncunun yönetim yüküne sayılıyor.
 *   - ŞİRKETE KATILSIN: bir defalık gider, karşılığında bütün mağazalarda
 *     kalıcı alış indirimi. Günlerle dönen bir yatırım.
 *   - PARÇA PARÇA SATILSIN: borsanın biçtiği değerin %85'i bugün kasada,
 *     kalan binaların yönetim yükü hafif.
 *
 * Süre yok: karar vermeyen oyuncu bir şey kaybetmiyor. Yaşatılan birim sonra
 * da katılıp satılabiliyor; öbür ikisinin dönüşü yok.
 */

/** Oyuncunun kendi adıyla süren bir birimi. */
export interface TakeoverUnit {
  /** Devralınan şirketin eski kimliği. */
  id: string;
  name: string;
  color: string;
  /** Devralındığı gün. */
  day: number;
  /** Oyuncu "kendi adıyla sürsün" dedi. */
  decided: boolean;
  buildings: number;
}

/** Üç yolun bugünkü defterle tahmini. Kârlar günlük ve ₺. */
export interface TakeoverOptions {
  buildings: number;
  /** Binalarının defteri ve oyuncunun öbür binalarıyla paylaştığı malın değeri (`sharedSupply`). */
  keep: { profit: number };
  merge: {
    /** Birimin kârı + bütün mağazalardaki alış indiriminin kazancı. */
    profit: number;
    /** Bir defalık birleştirme gideri. */
    cost: number;
    /** Eklenecek kalıcı alış indirimi (0..1). */
    discount: number;
    affordable: boolean;
  };
  sell: {
    /** Kasaya giren (kredilere giden düşülmüş). */
    cash: number;
    /** Satılan arsaların kapattığı kredi. */
    loans: number;
    /** Yönetim yükü hafifleyince kalan binaların günlük tasarrufu. */
    relief: number;
  };
}

function unitBuildings(state: GameState, unitId: string): BuildingInstance[] {
  return Object.values(state.buildings).filter((building) => building.companyId === state.playerCompanyId && building.unit === unitId);
}

/** Oyuncunun birimleri, devralma sırasıyla. Binası kalmayan birim yok sayılıyor. */
export function takeoverUnits(state: GameState): TakeoverUnit[] {
  const units = state.companies[state.playerCompanyId]?.units;
  if (!units) return [];
  return Object.entries(units)
    .map(([id, unit]) => ({ id, name: unit.name, color: unit.color, day: unit.day, decided: unit.decided === true, buildings: unitBuildings(state, id).length }))
    .filter((unit) => unit.buildings > 0)
    .sort((a, b) => a.day - b.day || (a.id < b.id ? -1 : 1));
}

/** Katılan şirketlerin kalıcı alış indirimi, satılan malın maliyetine çarpan. */
export function purchaseMultiplier(state: GameState, companyId: string): number {
  return 1 - (state.companies[companyId]?.purchaseDiscount ?? 0);
}

/** Alış indirimi yazıyla: "%12", "%4,3". */
export function discountLabel(discount: number): string {
  return formatPercent(localizeDecimal(String(Math.round(discount * 1000) / 10)));
}

const bookOf = (tile: Tile, def: BuildingDef | undefined): number => tile.landValue + (def?.cost ?? 0) * BUILDING_BOOK_RATIO;

interface Lot {
  building: BuildingInstance;
  tile: Tile;
  def: BuildingDef | undefined;
  book: number;
}

function lotsOf(state: GameState, buildings: readonly BuildingInstance[]): Lot[] {
  return buildings.map((building) => {
    const tile = state.map.tiles[building.tileId]!;
    const def = BUILDING_BY_ID[building.defId];
    return { building, tile, def, book: bookOf(tile, def) };
  });
}

/**
 * Parça satışta defterin katı: borsanın aynı getiriye biçtiği güven, %15
 * eksiğiyle. Getiri 30 günlük eğilimden; tek iyi günü bekleyip satmak yok.
 */
function partsMultiple(lots: readonly Lot[]): number {
  const book = lots.reduce((sum, lot) => sum + lot.book, 0);
  const profit = lots.reduce((sum, lot) => sum + (lot.building.profitTrend ?? lot.building.last.profit), 0);
  return TAKEOVER.partsRatio * confidenceFor(profit / Math.max(1, book));
}

/** Satılan arsaların parasından kredilere gidecek kısım: rehinli arsa önce kendi kredisini kapatıyor. */
function owedBy(company: CompanyState, lots: readonly Lot[], multiple: number): number {
  const left = new Map((company.credit?.loans ?? []).map((loan) => [loan.id, loan.balance]));
  let owed = 0;
  for (const lot of lots) {
    let rest = lot.book * multiple;
    for (const loan of company.credit?.loans ?? []) {
      if (!loan.collateral?.includes(lot.tile.id)) continue;
      const pay = Math.min(rest, left.get(loan.id)!);
      left.set(loan.id, left.get(loan.id)! - pay);
      rest -= pay;
      owed += pay;
    }
  }
  return owed;
}

/** Bir malın bir gününde binaların bir kısmı: ürettiği, rafının ve tesislerinin istediği. */
interface GoodSide {
  made: number;
  shelf: number;
  input: number;
}

/**
 * Birimin öbür binalarla paylaştığı malın günlük değeri (Codex #169).
 *
 * Şirket içi mal akışı deftere yazılmıyor: oyuncunun mağazalarını besleyen
 * fabrika kendi defterinde zararda, onun malını satan mağaza olduğundan
 * kârlı. Birim satılınca kalanlar eksiği pazardan alıyor, fazlayı pazara
 * satıyor. Değer, satışla şirketin pazardaki hesabının değişeni; birimin
 * defterinde zaten yazanı düşülüyor.
 *
 * Bugünkü fiyatla; şehirler arası hattın getirdiği mal sayılmıyor.
 */
function sharedSupply(state: GameState, player: CompanyState, unitId: string, fresh: boolean): number {
  const cost = collectEventModifiers(state).costMultiplier;
  const rate = boostMultiplier(state, player.id, 'cogs') * purchaseMultiplier(state, player.id);
  const flows = (unit: boolean, shop: boolean): ReturnType<typeof goodFlows> =>
    goodFlows(state, player.id, (building, def) => (building.unit === unitId) === unit && (def.role === 'outlet') === shop);
  const [unitShops, unitRest, ownShops, ownRest] = [flows(true, true), flows(true, false), flows(false, true), flows(false, false)];

  let value = 0;
  for (const good of TRADED_GOODS) {
    const spot = state.market.spot[good.id] ?? good.basePrice;
    const side = (shops: typeof unitShops, rest: typeof unitShops): GoodSide => ({
      made: rest.produced[good.id] ?? 0,
      shelf: shops.consumed[good.id] ?? 0,
      input: rest.consumed[good.id] ?? 0,
    });
    const unit = side(unitShops, unitRest);
    const own = side(ownShops, ownRest);
    const all: GoodSide = { made: unit.made + own.made, shelf: unit.shelf + own.shelf, input: unit.input + own.input };
    // `pool`un pazardaki hesabından `part`ın payı: eksik pazardan alınıyor, fazla pazara satılıyor.
    const booked = (part: GoodSide, pool: GoodSide): number => {
      const need = pool.shelf + pool.input;
      if (need > pool.made) return -(1 - pool.made / need) * (part.shelf * rate + part.input) * cost * spot;
      return pool.made > 0 ? (pool.made - need) * (part.made / pool.made) * spot * SURPLUS_HAIRCUT : 0;
    };
    // Devralındığı gün iki şirketin havuzu ayrıydı: birimin defteri yalnız kendi malını biliyor.
    value += booked(all, all) - booked(own, own) - booked(unit, fresh ? unit : all);
  }
  return value;
}

export function takeoverOptions(state: GameState, unitId: string): TakeoverOptions | null {
  const player = state.companies[state.playerCompanyId];
  const unit = player?.units?.[unitId];
  const mine = unitBuildings(state, unitId);
  if (!player || !unit || mine.length === 0) return null;

  let revenue = 0;
  let cogs = 0;
  let cost = 0;
  let others = 0;
  let othersCost = 0;
  let allRevenue = 0;
  let shopCogs = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== player.id) continue;
    const { last } = building;
    allRevenue += last.revenue;
    // Alış indirimi yalnız rafta: mağazanın sattığı malda.
    if (BUILDING_BY_ID[building.defId]?.role === 'outlet') shopCogs += last.cogs;
    if (building.unit === unitId) {
      revenue += last.revenue;
      cogs += last.cogs;
      cost += last.upkeep + last.wages;
    } else {
      others++;
      othersCost += last.upkeep + last.wages;
    }
  }

  // Devralındığı günün defterini iki şirket ayrı yazdı: herkes kendi büyüklüğünün yüküyle.
  const fresh = unit.day === state.time.day;
  const load = 1 + overheadFor(state, others + mine.length);
  const alone = 1 + overheadFor(state, others);
  const running = fresh ? (cost * load) / (1 + overheadFor(state, mine.length)) : cost;
  const profit = revenue - cogs - running + sharedSupply(state, player, unitId, fresh);
  const before = player.purchaseDiscount ?? 0;
  const after = Math.min(TAKEOVER.discountCap, before + (TAKEOVER.discountPerShare * revenue) / Math.max(1, allRevenue));
  // Ekranda %0 yazacak fark yok sayılıyor: kart ve haber olmayan ucuzluğu söylemesin.
  const discount = after - before >= 0.0005 ? after - before : 0;

  const lots = lotsOf(state, mine);
  const book = lots.reduce((sum, lot) => sum + lot.book, 0);
  const mergeCost = book * TAKEOVER.mergeCostRatio;
  const multiple = partsMultiple(lots);
  const loans = owedBy(player, lots, multiple);

  return {
    buildings: mine.length,
    keep: { profit },
    merge: {
      profit: profit + (discount * shopCogs) / (1 - before),
      cost: mergeCost,
      discount,
      affordable: player.cash >= mergeCost,
    },
    sell: { cash: book * multiple - loans, loans, relief: (othersCost * (load - alone)) / (fresh ? alone : load) },
  };
}

/** Satılan binanın yerine şehrin kendi yapısı: dükkân, fabrika, depo ya da apartman. */
function structureFor(def: BuildingDef | undefined): string {
  if (def?.role === 'outlet') return 'old_shopfront';
  if (def?.role === 'process' || def?.role === 'energy') return 'factory_shed';
  if (def?.role === 'extract' || def?.role === 'logistics') return 'warehouse_old';
  return 'apartment_block';
}

function sellUnit(state: GameState, player: CompanyState, lots: readonly Lot[]): void {
  const multiple = partsMultiple(lots);
  for (const { building, tile, def, book } of lots) {
    let rest = book * multiple;
    for (const loan of player.credit?.loans ?? []) {
      const at = loan.collateral?.indexOf(tile.id) ?? -1;
      if (at < 0) continue;
      loan.collateral!.splice(at, 1);
      const pay = Math.min(rest, loan.balance);
      loan.balance -= pay;
      player.debt -= pay;
      rest -= pay;
    }
    player.cash += rest;
    delete state.buildings[building.id];
    tile.buildingId = null;
    tile.ownerId = null;
    // Dönüşüm hakkı (Tur 58) el değiştiren parselde düşüyor.
    delete tile.renewal;
    const structure = STRUCTURE_BY_ID[structureFor(def)]!;
    tile.structureId = structure.id;
    // Komşu dükkânlar aynı boyda dizilmesin; zar atılmıyor (iz ve tekrar).
    tile.structureHeight = structure.minHeight + ((structure.maxHeight - structure.minHeight) * ((tile.id * 37) % 100)) / 100;
  }
  if (player.credit) player.credit.loans = player.credit.loans.filter((loan) => loan.balance > 0.5);
}

/** Oyuncunun kararı (`SETTLE_TAKEOVER`). */
export function settleTakeover(state: GameState, companyId: string, unitId: string, choice: 'keep' | 'merge' | 'sell'): CommandResult {
  const player = state.companies[companyId];
  const unit = player?.units?.[unitId];
  const options = takeoverOptions(state, unitId);
  if (!player || !unit || !options) return { ok: false, reason: tc('core.takeover.unitMissing') };

  const mine = unitBuildings(state, unitId);
  switch (choice) {
    case 'keep':
      unit.decided = true;
      return { ok: true };

    case 'merge':
      if (!options.merge.affordable) {
        return { ok: false, reason: tc('core.takeover.mergeNoCash', { name: unit.name, cost: formatMoney(options.merge.cost) }) };
      }
      player.cash -= options.merge.cost;
      player.purchaseDiscount = (player.purchaseDiscount ?? 0) + options.merge.discount;
      for (const building of mine) delete building.unit;
      pushNews(
        state,
        'good',
        tc('core.takeover.mergedTitle', { name: unit.name, player: player.name }),
        options.merge.discount > 0
          ? tc('core.takeover.mergedBody', { buildings: mine.length, discount: discountLabel(options.merge.discount) })
          : tc('core.takeover.mergedFlat', { buildings: mine.length }),
      );
      break;

    case 'sell':
      sellUnit(state, player, lotsOf(state, mine));
      // Yönetim yükü ekranda da bugün hafiflesin.
      recountBuildings(state);
      pushNews(
        state,
        'good',
        tc('core.takeover.soldTitle', { name: unit.name }),
        tc('core.takeover.soldBody', { buildings: mine.length, amount: formatMoney(options.sell.cash) }),
      );
      break;

    default:
      return { ok: false, reason: tc('core.takeover.unknownChoice') };
  }

  delete player.units![unitId];
  if (Object.keys(player.units!).length === 0) delete player.units;
  return { ok: true };
}
