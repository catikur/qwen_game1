import { BUILDING_BY_ID, STRUCTURE_BY_ID, TAKEOVER, formatPercent, localizeDecimal } from '@capital/content';
import type { BuildingDef } from '@capital/content';
import { formatMoney } from '../format';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { pushNews } from '../news';
import type { BuildingInstance, CommandResult, CompanyState, GameState, Tile } from '../types';
import { BUILDING_BOOK_RATIO } from './city';
import { recountBuildings } from './economy';
import { confidenceFor } from './equity';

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

/** Kararın bugünkü bedeli ve karşılığı, ₺. Günlük kârlar ayrı: `takeoverOptions`. */
export interface TakeoverTerms {
  buildings: number;
  merge: {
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

/** Üç yolun bugünkü şartları; komutun kullandığı hesap. */
export function takeoverTerms(state: GameState, unitId: string): TakeoverTerms | null {
  const player = state.companies[state.playerCompanyId];
  const mine = unitBuildings(state, unitId);
  if (!player?.units?.[unitId] || mine.length === 0) return null;

  let revenue = 0;
  let allRevenue = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== player.id) continue;
    allRevenue += building.last.revenue;
    if (building.unit === unitId) revenue += building.last.revenue;
  }
  const before = player.purchaseDiscount ?? 0;
  const after = Math.min(TAKEOVER.discountCap, before + (TAKEOVER.discountPerShare * revenue) / Math.max(1, allRevenue));

  const lots = lotsOf(state, mine);
  const book = lots.reduce((sum, lot) => sum + lot.book, 0);
  const cost = book * TAKEOVER.mergeCostRatio;
  const multiple = partsMultiple(lots);
  const loans = owedBy(player, lots, multiple);
  return {
    buildings: mine.length,
    // Ekranda %0 yazacak fark yok sayılıyor: kart ve haber olmayan ucuzluğu söylemesin.
    merge: { cost, discount: after - before >= 0.0005 ? after - before : 0, affordable: player.cash >= cost },
    sell: { cash: book * multiple - loans, loans },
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
  const terms = takeoverTerms(state, unitId);
  if (!player || !unit || !terms) return { ok: false, reason: tc('core.takeover.unitMissing') };

  const mine = unitBuildings(state, unitId);
  switch (choice) {
    case 'keep':
      unit.decided = true;
      return { ok: true };

    case 'merge':
      if (!terms.merge.affordable) {
        return { ok: false, reason: tc('core.takeover.mergeNoCash', { name: unit.name, cost: formatMoney(terms.merge.cost) }) };
      }
      player.cash -= terms.merge.cost;
      player.purchaseDiscount = (player.purchaseDiscount ?? 0) + terms.merge.discount;
      for (const building of mine) {
        delete building.unit;
        building.acquired = true;
      }
      pushNews(
        state,
        'good',
        tc('core.takeover.mergedTitle', { name: unit.name, player: player.name }),
        terms.merge.discount > 0
          ? tc('core.takeover.mergedBody', { buildings: mine.length, discount: discountLabel(terms.merge.discount) })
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
        tc('core.takeover.soldBody', { buildings: mine.length, amount: formatMoney(terms.sell.cash) }),
      );
      break;

    default:
      return { ok: false, reason: tc('core.takeover.unknownChoice') };
  }

  delete player.units![unitId];
  if (Object.keys(player.units!).length === 0) delete player.units;
  return { ok: true };
}
