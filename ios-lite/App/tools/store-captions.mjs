// CapitalForge Lite — mağaza görsellerinin başlıkları, üç dilde (Tur 85).
// `store-shots.mjs` kullanıyor; `apps/lite-web/test/store.test.ts` her başlığın
// üç dilde olduğunu ve karesinin CI'da çekildiğini denetliyor.

/** Mağaza dilleri: App Store ve Play'in Türkçe, İngilizce (ABD) ve Almanca girişleri. */
export const LANGS = ['tr', 'en', 'de'];

/** Sıra mağazadaki sıra: ilk üçü en çok görülen. */
export const PHONE = [
  { shot: 'mid', tr: 'Zincirini kur, darboğazı büyüt', en: 'Build your chain, grow the bottleneck', de: 'Bau deine Kette, stärk den Engpass' },
  { shot: 'deal', tr: 'Şehirde fırsatları yakala', en: 'Catch deals in the city', de: 'Schnapp dir Angebote in der Stadt' },
  { shot: 'islands', tr: 'Adalara yayıl, kuleler yükselt', en: 'Expand to islands, raise towers', de: 'Erobere Inseln, bau Türme' },
  { shot: 'listed', tr: 'Halka arz et, borsada yüksel', en: 'Go public, climb the market', de: 'Geh an die Börse, lass den Kurs steigen' },
  { shot: 'league', tr: 'Haftalık ligde yarış', en: 'Race in the weekly league', de: 'Tritt in der Wochenliga an' },
  { shot: 'map', tr: 'Şehri sat, holdingini büyüt', en: 'Sell the city, grow your holding', de: 'Verkauf die Stadt, bau deine Holding aus' },
];
/** Play Store (L11): telefon 1080 × 1920; kareler web sürümünden (`play-<dil>-<ad>.png`). */
export const PLAY = [
  { shot: 'mid', tr: 'Zincirini kur, darboğazı büyüt', en: 'Build your chain, grow the bottleneck', de: 'Bau deine Kette, stärk den Engpass' },
  { shot: 'deal', tr: 'Şehirde fırsatları yakala', en: 'Catch deals in the city', de: 'Schnapp dir Angebote in der Stadt' },
  { shot: 'islands', tr: 'Adalara yayıl, kuleler yükselt', en: 'Expand to islands, raise towers', de: 'Erobere Inseln, bau Türme' },
  { shot: 'league', tr: 'iPhone, Android, tarayıcı: aynı lig', en: 'iPhone, Android, browser: one league', de: 'iPhone, Android, Browser: eine Liga' },
];
export const IPAD = [
  { shot: 'mid', tr: 'Zincirini kur, darboğazı büyüt', en: 'Build your chain, grow the bottleneck', de: 'Bau deine Kette, stärk den Engpass' },
  { shot: 'deal', tr: 'Şehirde fırsatları yakala', en: 'Catch deals in the city', de: 'Schnapp dir Angebote in der Stadt' },
  { shot: 'islands', tr: 'Adalara yayıl, kuleler yükselt', en: 'Expand to islands, raise towers', de: 'Erobere Inseln, bau Türme' },
  { shot: 'league', tr: 'Haftalık ligde yarış', en: 'Race in the weekly league', de: 'Tritt in der Wochenliga an' },
];
