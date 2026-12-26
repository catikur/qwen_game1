import type { BuildingInstance, GameState } from './types';

/** `a` merkez olmaya `b`den yakın mı: önce kendi binası, sonra eskisi, sonra kimliği küçük olan. */
function before(a: BuildingInstance, b: BuildingInstance): boolean {
  if (!a.unit !== !b.unit) return !a.unit;
  return a.builtDay < b.builtDay || (a.builtDay === b.builtDay && a.id < b.id);
}

/**
 * Genel merkez — imparatorluğun adresi.
 *
 * Oyun raporu: *"kurduğum imparatorluk benim gibi olmalı."* Şirketin bir
 * adı vardı ama bir YERİ yoktu: ilk açtığın dükkân sıradan bir kutuydu,
 * haritada hiçbir bina "burası benim merkezim" demiyordu.
 *
 * SAKLANMIYOR, TÜRETİLİYOR. Şema alanı açmak, migration yazmak ve bina
 * yıkıldığında ortada kalan bir kimliği temizlemek gerekirdi. Oysa kural
 * tek cümlede duruyor: **en eski binan merkezindir.** Bu kural kendini
 * onarıyor da — merkezi yıkarsan bir sonraki en eski bina merkez olur,
 * yani şirket taşınır. Gerçek bir şirketin yapacağı şey de bu.
 *
 * Eşitlik durumunda kimlik sırasına bakılıyor: aynı günde kurulan iki
 * bina arasında sabit bir seçim olmazsa merkez her karede yer değiştirir
 * ve haritada titreşen bir işaret olurdu.
 *
 * Devralınıp kendi adıyla süren binalar (Tur 132) en sona kalıyor: devralma
 * günü merkez rakibin eski dükkânına taşınmasın.
 */
export function headquarters(state: GameState, companyId: string): BuildingInstance | null {
  let best: BuildingInstance | null = null;

  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== companyId) continue;
    if (!best || before(building, best)) best = building;
  }

  return best;
}
