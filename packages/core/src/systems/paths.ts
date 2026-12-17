import { BUILDING_BY_ID, PATHS, PATH_BY_ID, PATH_SOURCES } from '@capital/content';
import type { CategoryId, PathDef, PathId, PathSource } from '@capital/content';
import type { BuildingInstance, GameState } from '../types';
import { guestDemand } from './tourism';
import { outletAccess } from './market';
import { shelfReach } from './demand';
import { activeFad } from './living';

/**
 * Şirketin yolu (Tur 61): kârın kaynağı ve zafere giden iş kolu.
 *
 * Şehrin gününün sonunda (`simulateCityDay`, hedef adımından önce)
 * oyuncunun binalarının günlük kârı kaynağına göre toplanıyor
 * (`state.sources`). Kendi santralinden enerji alan binanın tasarrufu o
 * binanın kârında duruyor (faturası yok); tasarruf santralin işi olduğu
 * için enerjiye yazılıyor, binanın kaynağından düşülüyor. Terminal kendi
 * mağazalarına depo; nakliyenin kârı rakiplerden topladığı ücret. Simülasyon
 * defteri okumuyor; zar atmıyor, hiçbir şeyi değiştirmiyor (lig izi aynı).
 */
export function sourceOf(building: BuildingInstance): PathSource {
  const def = BUILDING_BY_ID[building.defId];
  switch (def?.role) {
    case 'rental':
      return 'realestate';
    case 'hotel':
      return 'tourism';
    case 'energy':
      return 'energy';
    case 'logistics':
      // Filolu terminal rakiplere taşıyor (Tur 56); filosuz depo zincirin parçası.
      return (def.fleet ?? 0) > 0 ? 'freight' : 'retail';
    case 'outlet':
      // Klinik ve hastane (Tur 101): sağlığın kârı.
      return def.category === 'health' ? 'health' : 'retail';
    default:
      return 'retail';
  }
}

/**
 * Misafirin payı (Tur 93): otelli bölgede kategorinin talebinin misafirden
 * gelen oranı. Gün sonunda: otellerin defteri (dolu oda) ve bölgenin
 * talebi (misafirinki dahil) henüz silinmedi. Otel yoksa boş.
 */
function guestShares(state: GameState): Map<number, Partial<Record<CategoryId, number>>> {
  const guests = new Map<number, number>();
  for (const building of Object.values(state.buildings)) {
    const def = BUILDING_BY_ID[building.defId];
    if (def?.role !== 'hotel') continue;
    guests.set(building.districtId, (guests.get(building.districtId) ?? 0) + def.capacity * building.last.capacityUsed);
  }
  const shares = new Map<number, Partial<Record<CategoryId, number>>>();
  for (const [districtId, count] of guests) {
    const district = state.districts[districtId];
    if (!district || count <= 0) continue;
    const share: Partial<Record<CategoryId, number>> = {};
    for (const [category, units] of Object.entries(guestDemand(count)) as Array<[CategoryId, number]>) {
      const demand = district.demand[category] ?? 0;
      if (demand > 0) share[category] = Math.min(1, units / demand);
    }
    shares.set(districtId, share);
  }
  return shares;
}

/**
 * Mağazanın eriştiği bölgelerde misafirin payı, pazarın ağırlığıyla: talep ×
 * rafın erişimi (bölgenin halkının raftaki mallara düşen payı) × erişim
 * (Bugbot #123). Rafı dar mağaza, rafına uymayan bölgeden az pay alıyor.
 */
function servedGuestShare(
  state: GameState,
  tourists: Map<number, Partial<Record<CategoryId, number>>>,
  building: BuildingInstance,
  category: CategoryId,
  fadGoodId: string | null,
): number {
  let weighted = 0;
  let total = 0;
  for (const district of state.districts) {
    const weight =
      (district.demand[category] ?? 0) *
      shelfReach(district.archetype, category, building.stocked, fadGoodId) *
      outletAccess(state, district.id, building.districtId, BUILDING_BY_ID[building.defId]?.wideReach);
    if (weight <= 0) continue;
    weighted += weight * (tourists.get(district.id)?.[category] ?? 0);
    total += weight;
  }
  return total > 0 ? weighted / total : 0;
}

export function notePathSources(state: GameState): void {
  const playerId = state.playerCompanyId;
  if (!state.companies[playerId]) return;
  let sources = state.sources;
  let tourists: Map<number, Partial<Record<CategoryId, number>>> | null = null;
  let fadGoodId: string | null = null;
  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== playerId) continue;
    let profit = building.last.profit;
    const power = building.last.power;
    let saved = 0;
    if (power && power.saved > 0 && state.buildings[power.plantId]?.companyId === playerId) saved = power.saved;
    if (profit === 0 && saved === 0) continue;
    sources ??= state.sources = {};
    const source = sourceOf(building);
    if (saved > 0 && source !== 'energy') {
      profit -= saved;
      sources.energy = (sources.energy ?? 0) + saved;
    }
    if (source === 'freight') {
      // Terminal kendi mağazalarına depo da: bakımı ve ücretleri zincirin.
      // Rakibe taşımanın ek gideri yok; nakliyenin kârı topladığı ücret.
      // Şehirler arası hattın cirosu ve ödemesi (Tur 77) ücret değil, zincirin.
      const fees = building.last.revenue - (building.last.lineRevenue ?? 0);
      sources.freight = (sources.freight ?? 0) + fees;
      sources.retail = (sources.retail ?? 0) + profit - fees;
      continue;
    }
    // Mağazanın kârında misafirin payı turizmin (Tur 93): turist otelin
    // bölgesinde yiyor, alışveriş yapıyor. Yalnız kârlı günde; zarar mağazanın.
    // Mağaza komşu bölgelere de satıyor: pay, eriştiği bölgelerin talebiyle
    // (pazarın kapasiteyi böldüğü ağırlık: talep × raf × erişim) ağırlıklı
    // (Codex ve Bugbot #123).
    const def = BUILDING_BY_ID[building.defId];
    if (def?.role === 'outlet' && profit > 0) {
      if (!tourists) {
        tourists = guestShares(state);
        fadGoodId = activeFad(state)?.goodId ?? null;
      }
      const share = tourists.size > 0 ? servedGuestShare(state, tourists, building, def.category, fadGoodId) : 0;
      if (share > 0) {
        const part = profit * share;
        sources.tourism = (sources.tourism ?? 0) + part;
        profit -= part;
      }
    }
    sources[source] = (sources[source] ?? 0) + profit;
  }
}

export interface CompanyPath {
  path: PathDef;
  /** Kaynakların kâr eden kaynaklar içindeki payı (0..1, toplamı 1); toplam kâr artıda değilse hepsi 0. */
  shares: Record<PathSource, number>;
  /** Kaynakların koşu boyunca topladığı kâr. */
  totals: Record<PathSource, number>;
  acquisitions: number;
}

/** Yol eşiğini geçiyor mu (perakendenin eşiği yok). */
export function pathReached(def: PathDef, shares: Record<PathSource, number>, acquisitions: number): boolean {
  if (def.source && def.share) return shares[def.source] >= def.share;
  if (def.acquisitions) return acquisitions >= def.acquisitions;
  return false;
}

/** Şirketin bugüne kadarki yolu: eşiğini geçen ilk yol (listenin sırası), hiçbiri değilse perakende. */
export function companyPath(state: GameState): CompanyPath {
  const totals = Object.fromEntries(PATH_SOURCES.map((source) => [source, state.sources?.[source] ?? 0])) as Record<PathSource, number>;
  // Pay, kâr eden kaynakların toplamından: zarar eden kaynak varken de 0..1,
  // toplamı 1 (Codex #91). Toplam kâr eksideyse henüz yol yok, paylar sıfır.
  const sum = PATH_SOURCES.reduce((total, source) => total + totals[source], 0);
  const gains = PATH_SOURCES.reduce((total, source) => total + Math.max(0, totals[source]), 0);
  const shares = Object.fromEntries(PATH_SOURCES.map((source) => [source, sum > 0 ? Math.max(0, totals[source]) / gains : 0])) as Record<PathSource, number>;
  const acquisitions = state.companies[state.playerCompanyId]?.acquisitions ?? 0;
  const id: PathId = PATHS.find((def) => pathReached(def, shares, acquisitions))?.id ?? 'retail';
  return { path: PATH_BY_ID[id], shares, totals, acquisitions };
}
