import { localizeList } from './localize';
import type { CategoryId } from './types';

/**
 * Geç oyun giderleri ve krizler (Tur 37a).
 *
 * ÖLÇÜM. Uzun koşu (`packages/core/test/longrun.ts`, üç tohum, 1440 gün)
 * büyümenin üstel değil DOĞRUSAL olduğunu gösterdi: arsa ~720. günde
 * bitiyor, bina sayısı 140–160'ta duruyor, kâr günde ~0,3–0,5 M ₺ kasada
 * birikiyor. 1440. günde servetin %94'ü nakit. Kartopunun sorunu hız değil
 * BOŞLUK: büyüdükçe hiçbir şey zorlaşmıyor, birikene harcanacak yer yok.
 * Rakipler aynı kasayla geri geliyor (oran 2,1 → 1,1).
 *
 * İki fren, ikisi de herkese (rakiplere de) aynı:
 *   - YÖNETİM YÜKÜ: büyük şirket pahalı yönetilir. Belli bir binadan
 *     sonra her bina bakım ve ücreti biraz daha artırıyor.
 *   - SERVET VERGİSİ: kademeli, şirket özkaynağı üzerinden. Kasada
 *     yatan para erir; parayı işe koyan (büyüme, hisse, yeni şehir) daha
 *     az kaybeder.
 *
 * Emlak vergisi denendi ve bırakıldı: geç oyunda mülk servetin yalnızca
 * ~%6'sı, vergisi kâra göre gürültü düzeyinde kalıyordu.
 */
export const LATE_COSTS = {
  /** Bu kadar binaya kadar yönetim yükü yok. */
  overheadFreeBuildings: 30,
  /** Sonraki her bina için bakım ve ücrete eklenen oran. */
  overheadPerBuilding: 0.004,
  /** Yönetim yükünün tavanı (+%60). */
  overheadCap: 0.6,
  /** Servet vergisi dilimleri — özkaynağın `from` üstü kısmına yıllık oran. */
  wealthBrackets: [
    { from: 25_000_000, rate: 0.01 },
    { from: 100_000_000, rate: 0.02 },
    { from: 300_000_000, rate: 0.03 },
  ],
} as const;

/**
 * Devralma bir karar (Tur 132).
 *
 * ÖLÇÜM. Devralınan binalar oyuncunun yönetim yüküne biniyordu: Nova
 * Holding'in günde 59–111 bin ₺'lik kârı 30 günde 1–40 bine iniyor, yük
 * oyuncunun kendi binalarını da pahalılaştırıyordu. Oyuncunun da yapacağı
 * bir şey yoktu. Artık devralınan şirket bir birim; üç yolun da yeri var
 * (DURUM, Tur 132): küçük ya da erken alınanı katmak, büyük ya da geç
 * alınanı kendi adıyla yaşatmak kazandırıyor, satış zafere az kala.
 */
export const TAKEOVER = {
  /** Kendi adıyla süren birimin ayrı yönetimi: bakım ve ücrete eklenen oran. */
  officeRate: 0.1,
  /** Birleştirme gideri: birimin defter değerinin oranı. */
  mergeCostRatio: 0.1,
  /** Katılan birimin ciro payı başına kalıcı alış indirimi. */
  discountPerShare: 0.4,
  /** Alış indiriminin toplam tavanı. */
  discountCap: 0.12,
  /** Parça parça satışta borsanın biçtiği değerin ele geçen kısmı. */
  partsRatio: 0.85,
} as const;

/**
 * Kriz (Tur 37a): dönemlerden sert, olaylardan uzun.
 *
 * Mevcut "Durgunluk" olayı 30 gün sürüyordu ve dönemlerin etkisi ±%8–12;
 * nakit ve borç kararı hiçbir zaman sınanmıyordu. Kriz bir AY ÖNCEDEN
 * haber veriyor — hazırlanmak oyunun parçası: nakit biriktiren ucuzlayan
 * arsadan alır, sabit faize bağlanan şoktan korunur, kredili hesapla
 * yaşayan sıkışır.
 */
export interface CrisisDef {
  id: string;
  title: string;
  /** Uyarı haberi (kriz başlamadan `CRISIS_TIMING.warningDays` önce). */
  warningTitle: string;
  warningBody: string;
  /** Başlangıç haberi. */
  body: string;
  endTitle: string;
  endBody: string;
  weight: number;
  /**
   * Krizin meclis önergesi (Tur 102): kriz sürerken açılan oturuma bu
   * kategori için üçüncü bir önerge geliyor. Kategorinin şehirdeki boşluğu
   * (salgında bakım görmeyen hasta payı) `taxBelowGap`'in altındaysa kriz
   * kârına vergi, değilse teşvik. Metni `CRISIS_MOTION_TEXT`'te.
   */
  motion?: { category: CategoryId; taxBelowGap: number };
  /** Süre aralığı (gün) — zar bu aralıktan seçiyor. */
  durationDays: readonly [number, number];
  effects: {
    /** Bütün tüketici kategorilerinin talebine çarpan. */
    demand?: number;
    /** Taban faize eklenen yıllık puan: kredili hesap ve yeni krediler. */
    rateDelta?: number;
    /** Arsa değerine günlük çarpan (olaylardaki gibi). */
    landValueDrift?: number;
    /** İnşaat maliyetine çarpan. */
    buildCost?: number;
    /** Şebeke enerji fiyatına çarpan (Tur 57). */
    energyPrice?: number;
    /** Kategori başına talep çarpanı (Tur 102, salgın). */
    categoryDemand?: Partial<Record<CategoryId, number>>;
    /**
     * Şehrin sağlığı (Tur 102): bakım görmeyen hastaların payı `u` iken
     * kategorinin talebi ayrıca ×(1 − u · kayıp). Hastası bakılan şehrin
     * lokantası ve mağazası salgını daha az hissediyor.
     */
    untreatedLoss?: Partial<Record<CategoryId, number>>;
  };
}

export const CRISES: CrisisDef[] = [
  {
    id: 'deep_recession',
    title: 'Durgunluk',
    warningTitle: 'Ekonomistler durgunluk uyarısı veriyor',
    warningBody:
      'Siparişler yavaşlıyor; bir ay içinde talep düşebilir. Kasada nakit tutan, ucuzlayan arsadan ve inşaattan yararlanır.',
    body: 'Talep %16 düştü, arsa fiyatları geriliyor ve inşaat %15 ucuzladı. Nakdi olan için alım zamanı.',
    endTitle: 'Durgunluk sona erdi',
    endBody: 'Talep toparlanıyor, inşaat maliyetleri eski düzeyine döndü.',
    weight: 1,
    durationDays: [100, 150],
    effects: { demand: 0.84, landValueDrift: -0.0022, buildCost: 0.85, energyPrice: 0.85 },
  },
  {
    id: 'rate_shock',
    title: 'Faiz şoku',
    warningTitle: 'Merkez bankası faiz artışının sinyalini verdi',
    warningBody:
      'Bir ay içinde faizler sert yükselebilir. Vadeli kredi şimdi alınırsa faizi sabit kalır; kredili hesap pahalanacak.',
    body: 'Taban faiz 6 puan arttı: kredili hesap ve yeni krediler pahalı. Mevcut vadeli krediler sabit faizli. Talep hafifçe geriledi.',
    endTitle: 'Faizler normale döndü',
    endBody: 'Taban faiz eski düzeyine indi.',
    weight: 1,
    durationDays: [110, 160],
    effects: { rateDelta: 0.06, demand: 0.95, landValueDrift: -0.0012 },
  },
  // Tur 57: şebeke fiyatı iki katına çıkıyor. Bir ay önceden haber veriyor:
  // santral kuran ya da yakıtını sabitleyen şoku kâra çeviriyor.
  {
    id: 'energy_shock',
    title: 'Enerji krizi',
    warningTitle: 'Doğalgaz arzında tıkanma bekleniyor',
    warningBody:
      'Bir ay içinde enerji fiyatı sert yükselebilir. Santrali olan, yakıtını şimdi sabitlerse şoku kâra çevirir; şebekeye bağlı olanın faturası kabaracak.',
    body: 'Şebeke fiyatı iki katına çıktı: her binanın enerji faturası kabardı. Kendi santrali olan ve yakıtını sabitleyen korunuyor. Talep hafifçe geriledi.',
    endTitle: 'Enerji fiyatı normale döndü',
    endBody: 'Doğalgaz arzı toparlandı, şebeke fiyatı eski düzeyinde.',
    weight: 1,
    durationDays: [90, 130],
    effects: { energyPrice: 2, demand: 0.97 },
  },
  /*
   * Tur 102: salgın. Hasta sayısı sıçrıyor, insanlar evde kalıyor:
   * yeme-içme ve perakende düşüyor, düşüşün bir kısmı şehrin sağlığına
   * bağlı (`untreatedLoss`). Kliniği ve hastanesi olan hem kazanıyor hem
   * şehrin lokantalarını koruyor. Ağırlığı sıfır: öbür üçünün arasından
   * değil, kendi zarıyla çıkıyor (`CRISIS_TIMING.epidemicChance`), böylece
   * salgın görmeyen tohumlarda kriz takvimi ve türü eskisi.
   */
  {
    id: 'epidemic',
    title: 'Salgın',
    warningTitle: 'Sağlık müdürlüğü salgın uyarısı yaptı',
    warningBody:
      'Bir ay içinde hasta sayısı sıçrayabilir. Kliniği ve hastanesi olan kazanır; hastalar bakım görmezse lokantalar ve mağazalar daha çok boşalır.',
    body: 'Hasta sayısı %50 arttı, insanlar evde kalıyor: yeme-içme ve perakende düştü. Bakım görmeyen hasta çoğaldıkça düşüş derinleşiyor.',
    endTitle: 'Salgın geride kaldı',
    endBody: 'Hasta sayısı normale döndü; lokantalar ve mağazalar yeniden doluyor.',
    weight: 0,
    motion: { category: 'health', taxBelowGap: 0.4 },
    durationDays: [70, 100],
    effects: {
      categoryDemand: { health: 1.5, dining: 0.95, retail: 0.97 },
      untreatedLoss: { dining: 0.25, retail: 0.12 },
      landValueDrift: -0.0006,
    },
  },
];

export const CRISIS_BY_ID: Record<string, CrisisDef> = Object.fromEntries(CRISES.map((crisis) => [crisis.id, crisis]));

/**
 * Kriz takvimi. İlk uyarı 320–440. gün arasında (oyun ancak orada
 * büyüyor), sonra her krizin bitişinden 300–480 gün sonra yeni bir uyarı.
 * 1440 günlük bir oyunda iki-üç kriz.
 */
export const CRISIS_TIMING = {
  firstDay: 320,
  firstSpread: 120,
  gapDays: [300, 480] as const,
  warningDays: 30,
  /** Her kriz sırasında salgının olasılığı (Tur 102); kalanında üç ekonomik krizden biri. */
  epidemicChance: 0.25,
} as const;

localizeList(CRISES, 'crisis', ['title', 'warningTitle', 'warningBody', 'body', 'endTitle', 'endBody']);
