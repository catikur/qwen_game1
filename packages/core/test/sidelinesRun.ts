/**
 * Yan iş kollarının ölçümü (Tur 115): `pnpm sidelines` (giriş `sidelines.ts`).
 *
 * Faz 15'in açık tasarım kalemleri (DURUM §4.10, §4.12) bugünkü
 * simülasyonla. `census` gibi bir termometre: geçip kalmayı değil sayıyı
 * raporluyor. Yol vekilleri (`pathStrategy`) dengeli şehirde ve liman
 * kentinde zafere kadar (en çok 1400 gün) oynuyor; her koşudan:
 *
 *   - kârın kaynağı (perakende, kira, sağlık, turizm, enerji, nakliye);
 *   - santraller: gücün ne kadarı kullanılıyor (kendi ve rakip binaları),
 *     boşta kalan MWh ve taban fiyatla değeri (seçenek a'nın pazarı);
 *   - terminaller: filonun doluluğu, toplanan ücret ve menzildeki rakip
 *     üretim ünitelerinin günlük malının değeri (seçenek b'nin pazarı);
 *   - sonda en büyük rakip ve net değerinin oyuncununkine oranı (§4.12);
 *   - baskın: en büyük baskıncının oyuncunun hissesindeki payı ve
 *     oyuncunun geri alıp hazinede tuttuğu hisse. Hazinedeki hisse Tur
 *     116'dan beri net değere bedeliyle giriyor (`treasuryBook`). Baskın
 *     kaybın nedeni değil sonucu (Tur 118).
 *
 * Ayrıca serbest şehrin Acımasız'ı: perakende vekili sekiz tohumda.
 */
import { BUILDING_BY_ID, ENERGY, GOOD_BY_ID, type CityTypeId } from '@capital/content';
import { GameEngine, createNewGame } from '../src/index';
import { sharesHeld, sharesOutstanding } from '../src/systems/equity';
import { fleetUsed } from '../src/systems/freight';
import type { BuildingInstance, GameState } from '../src/types';
import { pathStrategy, type PathProxy } from './proxy';

export const SEEDS = [1, 7, 42];
export const HARD_SEEDS = [1, 2, 3, 4, 5, 6, 7, 42];
const MAX_DAYS = 1400;
const FLEET = 16;

export interface Run {
  path: PathProxy;
  city: CityTypeId;
  seed: number;
  day: number;
  won: boolean;
  sources: Record<string, number>;
  plants: number;
  /** Santral-günleri üzerinden kullanılan güç / güç. */
  plantUse: number;
  /** Boşta kalan MWh'nin taban fiyatla değeri ve kârın toplamına oranı. */
  idleValue: number;
  terminals: number;
  fleetUse: number;
  feeEarned: number;
  /**
   * Sonda: terminallerin menzilindeki rakip üretim ünitelerinin sayısı ve
   * günlük ürettiği malın spot fiyatla değeri (kendi zincirine verdiği
   * dahil; Codex #147), bugünkü ücret.
   */
  rivalProducers: number;
  rivalProducerValue: number;
  feeToday: number;
  /** Sonda en değerli rakip ve oyuncuya oranı. */
  rival: string;
  rivalRatio: number;
  /** Sonda: en büyük baskıncının oyuncunun hissesindeki payı ve hazinedeki hisse payı. */
  raider: number;
  treasury: number;
}

function distance(state: GameState, a: number, b: number): number {
  const ta = state.map.tiles[a]!;
  const tb = state.map.tiles[b]!;
  return Math.abs(ta.x - tb.x) + Math.abs(ta.y - tb.y);
}

/**
 * Üretim ünitesinin günlük ürettiği malın değeri: üretilen birim × malın
 * spot fiyatı. Ciro değil: iç transfer (kendi zincirine verdiği mal)
 * defterlere yazılmıyor, ciroda yalnız pazara satılan fazla var (Codex #147).
 */
export function producerValue(state: GameState, building: BuildingInstance): number {
  const good = BUILDING_BY_ID[building.defId]?.outputGoodId;
  if (!good) return 0;
  const spot = state.market.spot[good] ?? GOOD_BY_ID[good]?.basePrice ?? 0;
  return (building.last.producedUnits ?? 0) * spot;
}

/**
 * En büyük rakip ve oyuncuya oranı, zaferin ölçüsüyle: net değer (Tur 119).
 * Şirket değeri (`companyValue`) hisse çıkaran rakipte şişiyor: net değer
 * kurucunun payı, şirket değeri hisselerin tamamı. Vekil liderin hissesini
 * almaya başlayınca (Tur 118) kazanılan koşu ×1,95 görünüyordu.
 */
export function topRival(state: GameState): { name: string; ratio: number } | null {
  const mine = state.companies[state.playerCompanyId]!;
  const top = Object.values(state.companies)
    .filter((company) => company.id !== mine.id)
    .sort((a, b) => b.netWorth - a.netWorth)[0];
  return top ? { name: top.name, ratio: top.netWorth / mine.netWorth } : null;
}

export function play(path: PathProxy, city: CityTypeId, seed: number, difficulty?: 'hard'): Run {
  const engine = new GameEngine(createNewGame({ seed, companyName: 'Ölçüm AŞ', cityType: city, ...(difficulty ? { difficulty } : {}) }));
  const state = engine.getState();
  const me = state.playerCompanyId;
  let capacity = 0;
  let used = 0;
  let fleetDays = 0;
  let fleetFilled = 0;
  for (let day = 1; day <= MAX_DAYS && !state.victory && !state.gameOver; day++) {
    pathStrategy(engine, path);
    engine.runDay();
    for (const building of Object.values(state.buildings)) {
      if (building.companyId !== me) continue;
      const plant = building.last.plant;
      if (plant) {
        capacity += plant.capacity;
        used += plant.ownMwh + plant.rivalMwh + (plant.homesMwh ?? 0);
      }
      if (building.defId === 'freight_terminal') {
        fleetDays += FLEET;
        fleetFilled += fleetUsed(state, building.id);
      }
    }
  }
  const sources = { ...(state.sources ?? {}) } as Record<string, number>;
  const total = Object.values(sources).reduce((sum, value) => sum + Math.max(0, value), 0) || 1;
  const terminals = Object.values(state.buildings).filter((b) => b.companyId === me && b.defId === 'freight_terminal');
  let rivalProducers = 0;
  let rivalProducerValue = 0;
  const counted = new Set<string>();
  for (const terminal of terminals) {
    const radius = BUILDING_BY_ID[terminal.defId]!.radius ?? 0;
    for (const building of Object.values(state.buildings)) {
      if (building.companyId === me || counted.has(building.id)) continue;
      const role = BUILDING_BY_ID[building.defId]?.role;
      if (role !== 'extract' && role !== 'process') continue;
      if (distance(state, terminal.tileId, building.tileId) > radius) continue;
      counted.add(building.id);
      rivalProducers += 1;
      rivalProducerValue += producerValue(state, building);
    }
  }
  const mine = state.companies[me]!;
  const rivals = Object.values(state.companies).filter((company) => company.id !== me);
  const top = topRival(state);
  return {
    path,
    city,
    seed,
    day: state.time.day,
    won: Boolean(state.victory) && !state.gameOver,
    sources: Object.fromEntries(Object.entries(sources).map(([key, value]) => [key, value / total])),
    plants: Object.values(state.buildings).filter((b) => b.companyId === me && b.last.plant).length,
    plantUse: capacity > 0 ? used / capacity : 0,
    idleValue: ((capacity - used) * ENERGY.unitPrice) / total,
    terminals: terminals.length,
    fleetUse: fleetDays > 0 ? fleetFilled / fleetDays : 0,
    feeEarned: terminals.reduce((sum, terminal) => sum + (terminal.freightEarned ?? 0), 0) / total,
    rivalProducers,
    rivalProducerValue,
    feeToday: terminals.reduce((sum, terminal) => sum + terminal.last.revenue, 0),
    rival: top?.name ?? '—',
    rivalRatio: top?.ratio ?? 0,
    raider: Math.max(0, ...rivals.map((company) => sharesHeld(state, company.id, me))) / sharesOutstanding(state, me),
    treasury: (mine.shares[me] ?? 0) / sharesOutstanding(state, me),
  };
}
