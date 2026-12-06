import type { CityTypeId } from './cityTypes';
import type { SeasonId } from './living';
import type { DistrictArchetypeId } from './types';
import type { WeatherId } from './weather';

/**
 * Turizm ve konaklama (Tur 92, Faz 10).
 *
 * Tur 91'in sayımı: kârın %91'i perakendeden, geç oyunda kurulanların
 * %83–100'ü önceden kurulmuş türlerden. Otel geç açılan, pahalı bir bina;
 * kârı kendi kaynağı (turizm) ve doluluğu şehrin halkına değil
 * ziyaretçisine bağlı:
 *
 *   doluluk = talep × çekicilik − kalabalık − fiyat
 *
 *   - Talep: şehrin türü × mevsimi (şehrin türüne göre) × hava. Liman kenti
 *     yazın dolu kışın boş; başkentin iş seyahati yıl boyu düz. Hava (Tur 62)
 *     ilk kez simülasyonda: durumsuz (tohum ve gün), zar çekmiyor.
 *   - Çekicilik: otelin kalitesi, bölgesi ve menzilindeki sinema, restoran,
 *     kafe, büyük mağaza ve spor salonu (kimin olursa olsun: şehrin
 *     çekiciliği; `attraction`, otelin masası listeyi buradan alıyor).
 *   - Kalabalık: şehirdeki bütün otel odaları, şehrin ağırlayabileceğine
 *     oranla. İkinci otel ilkinin doluluğunu düşürüyor.
 *   - Fiyat: oda fiyatı (kira komutu, `SET_RENT`) %10 pahalıysa doluluk
 *     `elasticity`nin onda biri kadar düşük. Talep odaları aşınca (yaz) fiyat
 *     kazandırıyor, kışın kaybettiriyor.
 *
 * Rakipler otel kurmuyor (Tur 93'te); eski binaların hesabı aynı.
 */
export const TOURISM = {
  /** Talebin tabanı (Dengeli şehir, nötr mevsim, bulutlu hava). */
  base: 0.7,
  /** Şehrin türü: liman kenti tatil, başkent iş seyahati, sanayi kenti az. */
  cityType: { balanced: 1, port: 1.2, capital: 1.15, industrial: 0.7 } as Record<CityTypeId, number>,
  /**
   * Mevsim, şehrin türüne göre. Liman yazın, başkent yıl boyu (fuar ve
   * kongre ilkbahar ve sonbaharda). Her satırın ortalaması ~1.
   */
  season: {
    balanced: { winter: 0.8, spring: 1.05, summer: 1.2, autumn: 0.95 },
    port: { winter: 0.65, spring: 1.0, summer: 1.4, autumn: 0.95 },
    capital: { winter: 0.9, spring: 1.08, summer: 0.95, autumn: 1.07 },
    industrial: { winter: 0.9, spring: 1.02, summer: 1.05, autumn: 1.03 },
  } as Record<CityTypeId, Record<SeasonId, number>>,
  /** Hava: açık gün dolduruyor, fırtına ve kar boşaltıyor. */
  weather: { clear: 1.05, cloudy: 1, fog: 0.95, rain: 0.9, snow: 0.85, storm: 0.7 } as Record<WeatherId, number>,
  /** Bölgenin kendi çekiciliği (çarpan); verilmeyen 1. */
  district: { tourism: 1.2, downtown: 1.1, port: 1.05, lux_residential: 1.05 } as Partial<Record<DistrictArchetypeId, number>>,
  /**
   * Menzildeki mağazaların çekiciliği (bina başına, toplam en çok `attractionCap`).
   * Sinema akşamı, restoran ve kafe günü dolduruyor.
   */
  attraction: { cinema: 0.06, restaurant: 0.04, cafe: 0.02, gym: 0.01, department_store: 0.03 } as Record<string, number>,
  attractionCap: 0.3,
  /** Otelin kalitesi: çekicilik `0.8 + quality × qualityWeight`. */
  qualityWeight: 0.3,
  /**
   * Şehrin ağırlayabileceği oda: nüfusun bu payı artı taban. Odalar buna
   * yaklaştıkça doluluk `crowding` kadar düşüyor (rakip kiralığın baskısı gibi).
   */
  roomsPerCapita: 0.008,
  roomsBase: 40,
  /**
   * Şehrin çekiciliği de ziyaretçi getiriyor: şehirdeki bütün sinema,
   * restoran, kafe, büyük mağaza ve spor salonlarının ağırlıklarının toplamı (sınırsız) bu
   * kadar oda. Şehir doldukça turizm büyüyor; geç oyunda yeni otel yeri.
   */
  roomsPerAttraction: 70,
  crowding: 0.4,
  /**
   * Oda fiyatının doluluğa etkisi (kiranın `elasticity`si gibi): fiyat %10
   * pahalıysa doluluk 6,5 puan düşük. Gelirin en yükseği ham doluluk %65
   * iken piyasa fiyatında; yaz zirvesinde (%100) ×1,25, kışın (%40) ×0,8.
   */
  elasticity: 0.65,
  /** Doluluğun tabanı: kötü günde de birkaç misafir. */
  floor: 0.1,
} as const;
