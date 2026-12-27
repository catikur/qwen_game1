import { localizeList } from './localize';

/**
 * Büyük yatırım (Tur 133): büyüyen şirketin üç büyük işi.
 *
 * Tur 131'in teşhisi: son üçte birde kurulan bina oyunun sonucunu
 * değiştirmiyor, nakit onun bedelinin 45 katına çıkıyor. "Daha büyük bir
 * bina" yetmiyordu: iş erken gelmeli ve kârdan başka bir şey vermeliydi.
 *
 * Üç işin hiçbiri kendi başına kazanmıyor; oyuncunun bundan sonra yaptığını
 * değiştiriyor. Merkez çok binayı taşıtıyor, inşaat şirketi çok kurmayı
 * ucuzlatıyor, yenileme kurmadan büyütüyor. Oyun boyunca iki hak var:
 * üçüncüsünden vazgeçiliyor.
 *
 * ÖLÇÜM (DURUM, Tur 133). Bedelsiz deneyde zaferi oynatan üç şey bunlardı;
 * kalite, hızlı hisse alımı, baskın kalkanı ve grevsizlik gürültü
 * düzeyinde kaldı. Bedeliyle: çok kuran merkezle, rakip alan inşaatla, az
 * kuran yenilemeyle öne geçiyor; tarzına uymayan iş az kuranı 26 gün
 * geciktiriyor. İkinci hak eşiğin 0,4'ündeyken bir şey katmıyordu.
 */
export type WorkId = 'tower' | 'builder' | 'stores';

export interface WorkDef {
  id: WorkId;
  name: string;
  /** Ne değişiyor, bir cümle. */
  effect: string;
}

export const WORKS: WorkDef[] = [
  { id: 'tower', name: 'Genel Merkez Kulesi', effect: 'Yönetim yükü kalkar: bu şehirde kaç binan olursa olsun bakım ve ücret artmaz.' },
  { id: 'builder', name: 'İnşaat Şirketi', effect: 'Kendi ekibinle kurarsın: bu şehirde her yeni bina %20 ucuz.' },
  { id: 'stores', name: 'Mağaza Yenileme', effect: 'Bu şehirdeki bütün mağazaların %15 daha çok müşteriye bakar; lokanta, klinik ve hastane dahil.' },
];

export const WORK_BY_ID: ReadonlyMap<string, WorkDef> = new Map(WORKS.map((work) => [work.id, work]));

export const WORKS_RULES = {
  /**
   * Haklar sırayla. `at`: şehirde yaratılan değer zafer eşiğinin bu payına
   * varınca açılıyor; `cost`: işin bedeli, yine eşiğin payı (Dengeli'de
   * 10 ve 25 milyonda, 1,5 ve 3 milyona).
   */
  rights: [
    { at: 0.1, cost: 0.015 },
    { at: 0.25, cost: 0.03 },
  ],
  /** İnşaatın süresi (gün); etki bitince. */
  buildDays: 30,
  /** İnşaat şirketi: oyuncunun yapı bedeline çarpan. */
  buildCost: 0.8,
  /** Mağaza yenileme: mağaza kapasitesine çarpan. */
  capacity: 1.15,
  /** Kartın tahmini: oyuncunun kurma hızı bu kadar günden. */
  paceDays: 60,
  /** Kartın tahmini: seçimden sonraki bu kadar günde getirdiği (inşaat dahil). */
  horizonDays: 200,
} as const;

localizeList(WORKS, 'work', ['name', 'effect']);
