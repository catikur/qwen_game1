import { LATE_COSTS } from './economy';
import type { DistrictArchetypeId } from './types';

/**
 * İnşaat müdürü (Tur 134): rutin inşaatın devri.
 *
 * Tur 131'in teşhisi: orta oyundan sonra kurulan kırk binanın hiçbiri tek
 * başına sonucu değiştirmiyor, ama her biri üç dokunuş istiyor. Müdür her gün
 * bir bölgeye bakıp menünün en kazançlı binasını kuruyor; oyuncu iki sayı
 * söylüyor, üretim, devralma ve büyük yatırım onda kalıyor.
 *
 * ÖLÇÜM (sekiz şehir; DURUM, Tur 134). "Ne kursun", "hangi hızda" ve "en
 * hızlı dönen" kuralda yok: üçü de tuzaktı (yalnız kira kuran 96 gün geç
 * kazandı). Kasada kalacak para gerçek bir karar: beş günde bir kendisi
 * kurana göre %10 zaferi 60 gün öne alıyor, %50 34 gün geciktiriyor ama para
 * elde duruyor. Dönüş süresi de öyle: 300 günlük kuralla şirket 300. günde 200
 * günlüğün %13 gerisinde, 800. günde %12 önünde. Her gün bütün bölgelere bakan
 * oyuncu işi devredince ~30 gün kaybediyor: müdür dikkatli elin değil, ara sıra
 * bakanın yerine.
 */
export const MANAGER_RULES = {
  /** Teklifin geldiği büyüklük: yönetim yükünün başladığı bina sayısı. */
  buildings: LATE_COSTS.overheadFreeBuildings,
  /** Müdürün ücreti: yapı bedelinin payı. Elle kuran bunu ödemiyor. */
  fee: 0.1,
  /** Kural: bina en geç kaç günde kendini ödesin. */
  paybacks: [120, 200, 300],
  /**
   * Kural: kasada kalacak para, şirketin net değerinin payı. Sabit tutar
   * denendi: otuz binaya erken varan küçük şirkette müdür, kasa o tutarı
   * görene kadar hiç kurmuyordu (zafer beş günde bir kuran elden 30 gün geç).
   */
  keeps: [0.05, 0.1, 0.25, 0.5],
  /** Teklif geldiğindeki kural. */
  start: { payback: 200, keep: 0.1 },
  /** Üretimin kurulabildiği bölgeler oyuncunun: müdür arsalarına dokunmuyor. */
  skip: ['industrial', 'port'] as readonly DistrictArchetypeId[],
  /** Panelde görünen son binalar. */
  recent: 5,
  /** Teklifin gündemde kaldığı süre (gün); oyuncu bir kural seçince kalkıyor. */
  offerDays: 20,
} as const;
