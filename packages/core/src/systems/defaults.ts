import { CONSUMER_CATEGORIES, GOODS } from '@capital/content';
import type { CategoryId, GoodDef } from '@capital/content';
import type { CompanyState, GameState } from '../types';

/*
 * Boş sözlükler ve referans fiyatlar (Tur 46'da `supply.ts` ve `focus.ts`'ten
 * ayrıldı): yeni oyun da, kayıt taşıma (`@capital/persistence`) da kullanıyor.
 * Kayıt okuma açılışın ilk işi; pazarın ve odak sisteminin geri kalanını
 * taşımasın.
 */

/** Ürün kimliği → 0 sözlüğü. */
export function zeroByGood(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const good of GOODS) out[good.id] = 0;
  return out;
}

/** Spot fiyatları referans değerleriyle tohumlar (yeni oyun ve migration). */
export function seedSpotPrices(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const good of GOODS) out[good.id] = good.basePrice;
  return out;
}

/** Kategori → 0 sözlüğü. */
export function zeroByCategoryRecord(): Record<CategoryId, number> {
  const out = {} as Record<CategoryId, number>;
  for (const category of CONSUMER_CATEGORIES) out[category] = 0;
  return out;
}

/**
 * Tüketici malının deposuz taban maliyeti: girdinin harmanlanmış maliyeti
 * artı perakende işleme. Üretim adımı her gün bunu yazıyor; zincir kartı
 * perakende payını ondan düşüp depo indirimiyle yeniden ekliyor.
 */
export function consumerUnitCost(company: CompanyState, good: GoodDef): number {
  const inputCost = good.inputGoodId ? (company.unitCost[good.inputGoodId] ?? 0) : 0;
  return inputCost + good.retailCost;
}

/**
 * Kayıt açılınca tüketici mallarının maliyeti bugünün içeriğiyle (Cursor
 * Bugbot #130). Kayıt, üretim adımının yazdığı maliyeti taşıyor; içerik
 * değişince (Tur 98b: ayakkabının raf maliyeti 7,5 → 5,5) eski kaydın
 * maliyeti ilk üretim adımına kadar eski kalıyordu ve zincir kartı farkı
 * maliyete ekliyordu. Hammadde ve ara mallar kayıttaki gibi kalıyor: onlar
 * şirketin kendi üretiminden ve spot fiyattan, içerikten değil. Burada,
 * `supply.ts`'te değil: kayıt okuma açılışın ilk işi, pazarı taşımasın.
 */
export function refreshConsumerUnitCosts(state: GameState): void {
  for (const good of GOODS) {
    if (good.tier !== 'consumer') continue;
    for (const company of Object.values(state.companies)) {
      // Bozuk kayıtta şirketin yerinde null olabiliyor: açılış hata fırlatmasın (Tur 75).
      if (company?.unitCost) company.unitCost[good.id] = consumerUnitCost(company, good);
    }
  }
}
