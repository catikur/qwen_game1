import { BUILDING_BY_ID } from '@capital/content';
import type { GameState } from '../types';
import { activeCrisis, untreatedShare } from './economy';
import { outletCapacity } from './works';

/**
 * Sağlığın günü (Tur 103): bir şirketin klinik ve hastanelerinin bugünkü
 * hastası — muayene ve tedavi, pazar adımının defterinden (`last`). Senaryonun
 * hasta hedefi, Şifa yurdu rozeti ve hedef paneli buradan okuyor.
 * Simülasyon okumuyor.
 *
 * Hastane tedavi de yapan sağlık mağazası (raf listesi yok ya da tedavi
 * var); klinik yalnız muayene (`BuildingDef.goods`). `beds` günlük bakabildiği
 * hasta: binaların kapasitesi.
 */
export interface HealthToday {
  clinics: number;
  hospitals: number;
  beds: number;
  patients: number;
}

export function healthToday(state: GameState, companyId: string = state.playerCompanyId): HealthToday {
  const today: HealthToday = { clinics: 0, hospitals: 0, beds: 0, patients: 0 };
  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== companyId) continue;
    const def = BUILDING_BY_ID[building.defId];
    if (def?.role !== 'outlet' || def.category !== 'health') continue;
    if (!def.goods || def.goods.includes('treatment')) today.hospitals++;
    else today.clinics++;
    today.beds += outletCapacity(state, companyId, def);
    today.patients += building.last.unitsSold;
  }
  return today;
}

/**
 * Süren salgında şehrin bakım payı: bakılmayan hasta payının tersi (Tur 102'nin
 * `untreatedShare`'i). Salgın yoksa (uyarıda da) `null`. Salgın, bakılmayan
 * hastanın yeme-içmeyi düşürdüğü kriz (`effects.untreatedLoss`): gündemin
 * etiketiyle aynı ölçü.
 */
export function epidemicCareToday(state: GameState): number | null {
  if (!activeCrisis(state)?.effects.untreatedLoss) return null;
  return 1 - untreatedShare(state);
}
