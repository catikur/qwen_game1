/**
 * Lite 2'nin içeriği: binalar, arazi, kurallar, rakipler, ustalar, gece planları,
 * haberler (docs/LITE-2-TASARIMI.md §4). Yalnız kod adları ve sayılar; oyuncunun
 * okuduğu metin ekranın işi. Denge sayılarının hepsi burada: ayar yalnız bu
 * dosyayı değiştirir, sonucu `pnpm lite2:balance` ölçer.
 */
/**
 * İçeriğin baskısı: hangi listeden kaç tane oynanıyor. Başlanmış bir şehir
 * kurulduğu baskıyla bitiyor; yoksa yeni bir rakip ya da haber, aynı tohumda
 * eskilerin yerini alır ve kaydın hamleleri tutmazdı. 1: Tur 123–124, 2: Tur 125,
 * 3: Tur 126 (holding). `rival`: rakiplerin binalarının katı; uzmanlıklar şehri
 * zenginleştirdiği için ikinci baskıda daha güçlü (üçüncüde `RIVAL_SIZE`e bölünüyor).
 */
export type Edition = 1 | 2 | 3;
export const EDITIONS: Record<Edition, { names: number; rivals: number; rules: number; news: number; plans: number; specs: boolean; rival: Partial<Record<RivalId, number>> & { all: number } }> = {
  1: { names: 12, rivals: 3, rules: 6, news: 16, plans: 5, specs: false, rival: { all: 1 } },
  2: { names: 12, rivals: 6, rules: 12, news: 24, plans: 8, specs: true, rival: { all: 1.14 } },
  3: { names: 40, rivals: 6, rules: 12, news: 24, plans: 8, specs: true, rival: { all: 1, selin: 0.95, ela: 1.08, can: 1.03 } },
};

/** Sıra kayıtlı şehirleri tutuyor: yenisi sona ekleniyor. */
export const FAMILY_IDS = ['bread', 'coffee', 'fashion', 'leather', 'tech', 'energy', 'auto', 'aviation'] as const;
export type FamilyId = (typeof FAMILY_IDS)[number];
export const SPECIAL_IDS = ['house', 'park', 'turbine', 'market', 'depot', 'billboard', 'harbor', 'cityhall'] as const;
export type SpecialId = (typeof SPECIAL_IDS)[number];

/** Ailenin zinciri: ham → işleme → dükkân. */
export const CHAINS = {
  bread: ['wheat', 'mill', 'bakery'],
  coffee: ['coffeefarm', 'roast', 'cafe'],
  fashion: ['cotton', 'textile', 'boutique'],
  leather: ['ranch', 'tannery', 'shoe'],
  tech: ['silicon', 'chipfab', 'electronics'],
  energy: ['solar', 'grid', 'powershop'],
  auto: ['mine', 'parts', 'dealer'],
  aviation: ['alloy', 'assembly', 'airline'],
} as const satisfies Record<FamilyId, readonly [string, string, string]>;
export type ChainBuildingId = (typeof CHAINS)[FamilyId][number];
export type ShopId = (typeof CHAINS)[FamilyId][2];
export type BuildingId = ChainBuildingId | SpecialId;

export interface BuildingDef {
  family: FamilyId | null;
  role: 'raw' | 'process' | 'shop' | 'special';
  /** Birinci seviyenin saatlik geliri (₺). */
  base: number;
  /** Birinci günün kart fiyatı (₺). */
  price: number;
}

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  wheat: { family: 'bread', role: 'raw', base: 9, price: 45 },
  mill: { family: 'bread', role: 'process', base: 12, price: 60 },
  bakery: { family: 'bread', role: 'shop', base: 106, price: 80 },
  coffeefarm: { family: 'coffee', role: 'raw', base: 12, price: 60 },
  roast: { family: 'coffee', role: 'process', base: 16, price: 75 },
  cafe: { family: 'coffee', role: 'shop', base: 105, price: 100 },
  cotton: { family: 'fashion', role: 'raw', base: 11, price: 55 },
  textile: { family: 'fashion', role: 'process', base: 15, price: 75 },
  boutique: { family: 'fashion', role: 'shop', base: 103, price: 105 },
  ranch: { family: 'leather', role: 'raw', base: 12, price: 60 },
  tannery: { family: 'leather', role: 'process', base: 15, price: 75 },
  shoe: { family: 'leather', role: 'shop', base: 90, price: 95 },
  silicon: { family: 'tech', role: 'raw', base: 12, price: 60 },
  chipfab: { family: 'tech', role: 'process', base: 16, price: 80 },
  electronics: { family: 'tech', role: 'shop', base: 100, price: 110 },
  solar: { family: 'energy', role: 'raw', base: 12, price: 60 },
  grid: { family: 'energy', role: 'process', base: 16, price: 80 },
  powershop: { family: 'energy', role: 'shop', base: 124, price: 105 },
  mine: { family: 'auto', role: 'raw', base: 12, price: 60 },
  parts: { family: 'auto', role: 'process', base: 16, price: 80 },
  dealer: { family: 'auto', role: 'shop', base: 95, price: 110 },
  alloy: { family: 'aviation', role: 'raw', base: 14, price: 70 },
  assembly: { family: 'aviation', role: 'process', base: 20, price: 95 },
  airline: { family: 'aviation', role: 'shop', base: 125, price: 175 },
  house: { family: null, role: 'special', base: 24, price: 70 },
  park: { family: null, role: 'special', base: 0, price: 60 },
  turbine: { family: null, role: 'special', base: 15, price: 85 },
  market: { family: null, role: 'special', base: 30, price: 85 },
  depot: { family: null, role: 'special', base: 15, price: 70 },
  billboard: { family: null, role: 'special', base: 0, price: 75 },
  harbor: { family: null, role: 'special', base: 20, price: 95 },
  cityhall: { family: null, role: 'special', base: 30, price: 90 },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];
/** Şehirde bir tane olabilenler. */
export const UNIQUE: readonly BuildingId[] = ['airline', 'cityhall'];
/** Başka ailenin malından da kazanan dükkânlar; mal yanındaki binadan geliyor. (Kafenin unu: `EFFECT.cafeFlour`.) */
export const GOODS: Partial<Record<BuildingId, readonly BuildingId[]>> = {
  dealer: ['textile', 'tannery', 'chipfab'],
  airline: ['chipfab', 'roast'],
  cafe: ['airline'],
  boutique: ['airline'],
};

export type Level = 1 | 2 | 3;
export const MAX_LEVEL = 3;
/** Seviyenin gelir katı; 0. yer boş. */
export const LEVEL_RATE = [0, 1, 2.2, 4.2] as const;

// ------------------------------------------------------------------ gelir
/** Dükkânın marjı: pazardan, işlemesi yanında, tarlasına kadar kendi zinciri. */
export const MARGIN = { bought: 0.2, partial: 0.55, full: 0.85, industrial: 1 } as const;
export const EFFECT = {
  /** Tedarikçinin birinciden sonraki her seviyesi. */
  delivery: 0.2,
  /** Aynı dükkândan her fazlası (en çok `crowdMax`). */
  crowd: 0.13,
  crowdMax: 0.45,
  /** Destek binasının birinciden sonraki her seviyesi etkisini bu kadar büyütüyor. */
  supportLevel: 0.5,
  houseShop: 0.25,
  houseBakery: 0.4,
  parkShop: 0.25,
  parkBoutique: 0.4,
  parkHouse: 0.5,
  turbine: 0.25,
  cafeOtherShop: 0.3,
  /** Un: değirmenin yanındaki kafenin pastası. */
  cafeFlour: 0.2,
  /** Komşu ailenin malı (`GOODS`). */
  goods: 0.2,
  /** Malı deponun üstünden gelen dükkân. */
  depot: 0.15,
  /** Şebekenin `powerReach` karo içindeki başka işlemeler ve onlardan mal alan dükkân. */
  power: 0.25,
  powerReach: 2,
  /** Aynı sıradaki ya da sütundaki dükkân. */
  billboard: 0.2,
  /** Şehirdeki bütün dükkânlar. */
  harbor: 0.1,
  /** Oto bayi: şehirdeki her başka işleme türü. Havayolu: her başka dükkân türü. */
  dealerKinds: 0.2,
  airlineKinds: 0.35,
  shore: 0.4,
  plaza: 0.6,
  road: 0.35,
  /** Ham maddenin kendi toprağı. */
  soil: 2.5,
  guild: 0.08,
  denizBoard: -0.3,
  master: 0.3,
  flyers: 0.25,
  /** Belediye kuralı: kıyıdaki dükkân, dükkâna komşu her kendi binan. */
  seaside: 0.55,
  terrace: 0.13,
} as const;
/**
 * Üçüncü seviyeye çıkan dükkân iki yoldan birini seçiyor: bir kez, bedava, geri
 * dönüşü yok. Birincisi çoğunlukla dükkânın kendi kazancı, ikincisi yeri ve
 * komşuları; hangisinin iyi olduğu şehre bağlı (`pnpm lite2:balance` ölçüyor).
 */
export const SPECS = {
  bakery: ['palace', 'local'],
  cafe: ['library', 'takeaway'],
  boutique: ['couture', 'basics'],
  shoe: ['bespoke', 'sport'],
  electronics: ['lab', 'online'],
  powershop: ['greenpower', 'charger'],
  dealer: ['gallery', 'fleet'],
  airline: ['hub', 'charter'],
} as const satisfies Record<ShopId, readonly [string, string]>;
export type SpecId = (typeof SPECS)[ShopId][number];
export const SPEC_EFFECT = {
  /** Tam zincirken katı. */
  palace: 1.3,
  /** Yanındaki her başka dükkâna. */
  local: 0.3,
  /** Her komşu dükkândan, kafenin kendi payına ek. */
  library: 0.3,
  /** İki karoya kadar her başka dükkâna. */
  takeaway: 0.12,
  takeawayReach: 2,
  /** Moda gününün katı; satış değerine girmiyor: o renge bakmıyor. */
  couture: 3.2,
  /** Her günün katı, renge bakmadan; satışta da. */
  basics: 1.3,
  /** Beklemeden, her saat nakit; katı. */
  sport: 1.4,
  /** Günde kaç hediye kart. */
  lab: 2,
  online: 0.5,
  /** Şehirdeki her Güneş Tarlası ve Türbin'den. */
  greenpower: 0.13,
  /** Yanındaki her binana. */
  charger: 0.3,
  gallery: 0.4,
  /** Şehirdeki her başka dükkândan (çeşit değil, sayı). */
  fleet: 0.15,
  /** Şehirdeki her başka dükkâna. */
  hub: 0.12,
  charter: 0.55,
} as const;

/** Butik: kartın rengi günün rengiyse / değilse. */
export const FASHION = { match: 2.2, miss: 0.8 } as const;
export const COLORS = 3;
/** Ayakkabıcı: bekleyen günlere göre toptan fiyatın katı (en çok üç gün). */
export const WHOLESALE = [1, 1.25, 1.5, 1.75] as const;
/** Ismarlama ayakkabı: beş güne kadar. */
export const WHOLESALE_LONG = [...WHOLESALE, 2.1, 2.5] as const;

// ------------------------------------------------------------------ arazi
export type LandId = 'water' | 'plaza' | 'fertile' | 'hill' | 'grove' | 'road';
/** Ham maddenin sevdiği toprak. */
export const SOIL: Partial<Record<BuildingId, LandId>> = { wheat: 'fertile', cotton: 'fertile', coffeefarm: 'hill', ranch: 'grove', silicon: 'hill', solar: 'fertile', mine: 'hill', alloy: 'road' };
/** Bu toprakta etkisi iki kat olan özel binalar. */
export const SUPPORT_LAND: Partial<Record<BuildingId, LandId>> = { turbine: 'hill', park: 'grove' };

// ------------------------------------------------------------------ şehir
export const PART_HOURS = 4;
export const NIGHT_HOURS = 12;
/** Satışta gelirin kaç saati sayılıyor. */
export const SALE_HOURS = 60;
export const START_CASH = 190;
/** Şehir adlarının sayısı (adlar ekranda); baskının kaçından seçtiği `EDITIONS.names`. */
export const CITY_NAMES = 40;
/** `first`: oyunu öğreten ilk şehir (§4.7). `town`: kasaba, iki kuralla şehir. `metro`: büyükşehir. */
export const CITY_KINDS = ['first', 'town', 'metro'] as const;
export type CityKind = (typeof CITY_KINDS)[number];
/**
 * Şehrin günü, destesi ve neyin kaçıncı gün açıldığı: gazete sabah, rakip o
 * gece, gece planı akşam. `rival`: rakibin binalarının katı. İlk şehirde yalnız
 * iki gece kurduğu için büyük kuruyor; bir kat olsaydı rastgele oynayan bile hep
 * üç yıldız alıyordu, yıldızın ne istediği öğrenilmiyordu. `pace`: binalarının
 * günlük büyümesinin üssü; sekiz günde altı günlük kadar büyüyor.
 */
export const CITY_PLAN: Record<CityKind, { size: number; days: number; families: number; specials: number; opens: { paper: number; rival: number; plans: number }; rival: number; pace: number }> = {
  first: { size: 5, days: 4, families: 2, specials: 1, opens: { paper: 2, rival: 3, plans: 4 }, rival: 2.2, pace: 1 },
  town: { size: 5, days: 6, families: 3, specials: 3, opens: { paper: 1, rival: 1, plans: 1 }, rival: 1, pace: 1 },
  metro: { size: 6, days: 8, families: 4, specials: 3, opens: { paper: 1, rival: 1, plans: 1 }, rival: 1, pace: 5 / 7 },
};
/** Haritadaki şehrin büyüklüğü: kasaba bir kuralla, şehir iki kuralla, büyükşehir 6×6. */
export const CITY_SIZES = ['town', 'city', 'metro'] as const;
export type CitySize = (typeof CITY_SIZES)[number];
/**
 * Üçüncü baskıda rakibin binalarının katı: büyük şehrin rakibi daha dişli,
 * sermayesi daha çok. Üç adaydan hangisinin sana göre olduğunu sen seçiyorsun.
 */
export const RIVAL_SIZE: Record<CitySize, number> = { town: 0.74, city: 1.35, metro: 1.33 };

export const RULE_IDS = ['vertical', 'green', 'guild', 'industrial', 'nightlife', 'openmarket', 'housing', 'seaside', 'workshops', 'terrace', 'fair', 'earlynews'] as const;
export type RuleId = (typeof RULE_IDS)[number];
/** Kuralların sayıları; öbürleri EFFECT ve MARGIN'de. */
export const RULE_EFFECT = { verticalUpgrade: 0.65, greenPark: 2, nightlife: 1.4, openCrowd: 0.5, housing: 2, workshops: 3, fair: 0.6 } as const;
/** Destede bu bina yoksa kural işe yaramıyor; ikinci baskıda o şehre çıkmıyor. */
export const RULE_NEEDS: Partial<Record<RuleId, BuildingId>> = { green: 'park', housing: 'house' };

export const RIVAL_IDS = ['kemal', 'deniz', 'aras', 'selin', 'ela', 'can'] as const;
export type RivalId = (typeof RIVAL_IDS)[number];
/**
 * Rakibin bir binasının saatlik geliri: taban × güç. `displaced`: bayraklı
 * arsası kapanınca kurduğu binanın payı. `buyout`: satın almanın bedeli, binanın
 * rakibe daha getireceğinin katı. `pair`: Selin'in binasına yanındaki her öbür
 * binasının kattığı. `offer`: Ela'nın teklifi, binanın sana daha getireceğinin katı; `rate`: aldığı
 * binanın kendi kurduklarına oranı.
 */
export const RIVAL = { base: 80, power: { kemal: 1, deniz: 0.92, aras: 0.94, selin: 0.52, ela: 1.8, can: 1.65 }, plaza: 1.5, displaced: 0.9, buyout: 1.5, pair: 0.35, offer: { min: 1, max: 2.4, rate: 0.2 } } as const;
/**
 * Binalarının günlük büyümesi: ilk şehirde yumuşak, her şehirde biraz daha sert.
 * Oyuncunun oyununa bakmıyor. İlk iki baskı beşinci şehirde duruyor; üçüncüsü
 * (`steps`: kaçıncı şehirde kaç, arası doğru çizgi) açılımlar bitene kadar
 * sürüyor: oyuncu da ustalarla ve yeni ailelerle güçleniyor.
 */
export const RIVAL_GROWTH = { first: 1.05, step: 0.08, max: 1.36, steps: [[1, 1.16], [3, 1.32], [12, 1.32], [32, 1.34]] as readonly (readonly [number, number])[] } as const;

/** Rakip o gece kaç bina kuruyor. Selin ucuz ve çok, Ela seyrek, Can geç ama son iki gece ikişer. */
export function rivalBuilds(rival: RivalId, day: number, days: number): 0 | 1 | 2 {
  if (rival === 'selin') return day % 2 ? 2 : 1;
  if (rival === 'ela') return day % 2 ? 1 : 0;
  if (rival === 'can') return day <= 2 ? 0 : day > days - 2 ? 2 : 1;
  return 1;
}

export function rivalGrowth(no: number, edition: Edition = 1): number {
  if (edition < 3) return Math.min(RIVAL_GROWTH.max, RIVAL_GROWTH.first + RIVAL_GROWTH.step * (no - 1));
  const { steps } = RIVAL_GROWTH;
  const next = steps.findIndex(([at]) => at > no);
  if (next < 0) return steps.at(-1)![1];
  const [[a, low], [b, high]] = [steps[next - 1]!, steps[next]!];
  return low + ((high - low) * (no - a)) / (b - a);
}

/** İlk sekizi Tur 122'den; `coder`den başlayarak Tur 126. */
export const MASTER_IDS = ['baker', 'barista', 'tailor', 'cobbler', 'architect', 'estate', 'accountant', 'journalist', 'coder', 'electrician', 'mechanic', 'pilot', 'foreman', 'trader', 'nightowl', 'lawyer'] as const;
export type MasterId = (typeof MASTER_IDS)[number];
export const MAX_MASTERS = 3;
/** Ailenin ustası: kendi dükkânına `EFFECT.master`. Öbür sekizi ailesiz. */
export const SHOP_MASTER: Partial<Record<BuildingId, MasterId>> = { bakery: 'baker', cafe: 'barista', boutique: 'tailor', shoe: 'cobbler', electronics: 'coder', powershop: 'electrician', dealer: 'mechanic', airline: 'pilot' };
export const MASTER_EFFECT = {
  architectBuildings: 3,
  estateMoves: 3,
  /** Rakibin binasını satın almanın katı (üçüncü baskıda). */
  estateBuyout: 0.6,
  accountantPrice: 0.85,
  /** Ham madde ve işleme kartlarının katı. */
  foremanPrice: 0.6,
  /** Günün ilk ek kartının katı. */
  traderPrice: 0.4,
  /** Gecenin kaç katı kadar kazanılıyor; rakibin gecesi uzamıyor. */
  nightowl: 1.25,
} as const;

export const PLAN_IDS = ['shift', 'guard', 'scout', 'flyers', 'wholesale', 'tip', 'training', 'poach'] as const;
export type PlanId = (typeof PLAN_IDS)[number];
/**
 * Son gece sunulanlar: öbürleri yalnız ertesi güne yarıyor.
 *
 * `guard` rakibi durdurmuyor, bayraklı arsayı koruyor: rakip başka yere, biraz
 * küçük kuruyor. Tamamen durdurduğunda her gece seçilecek tek doğru plandı
 * (iyi robot %66 yerine %99 üç yıldız alıyordu).
 */
export const LAST_NIGHT_PLANS: readonly PlanId[] = ['shift', 'guard', 'poach'];
/** `poach`: rakibin o geceki kazancından sana geçen pay. */
export const PLAN_EFFECT = { shift: 1.5, scoutCards: 5, wholesalePrice: 0.7, poach: 0.5 } as const;

/** Sıradaki şehre başlangıç yardımı (holdingin olaylarından): bu planın ertesi güne verdiği, ilk gün. */
export const HELP_IDS = ['scout', 'flyers', 'wholesale', 'tip', 'training'] as const satisfies readonly PlanId[];
export type HelpId = (typeof HELP_IDS)[number];

// ------------------------------------------------------------------ gazete
export const NEWS_IDS = ['cold', 'school', 'fashionweek', 'flour', 'harvest', 'festival', 'tourists', 'storm', 'critic', 'subsidy', 'strike', 'crunch', 'launch', 'heatwave', 'autoshow', 'holiday', 'movein', 'bazaar', 'stockup', 'campaign', 'cruise', 'concert', 'smallshops', 'parade'] as const;
export type NewsId = (typeof NEWS_IDS)[number];
export interface NewsDef {
  /** Destede bunlardan biri yoksa haber çıkmıyor. */
  needs: readonly BuildingId[];
  /** Gelir katı: [hazırlıksız, hazırlıklı]. Gelire dokunmayanlarda yok. */
  times?: readonly [number, number];
}
export const NEWS: Record<NewsId, NewsDef> = {
  cold: { needs: ['cafe'], times: [2, 3] },
  school: { needs: ['shoe'], times: [2, 3] },
  fashionweek: { needs: ['boutique'], times: [2, 3] },
  // Kendi unu olan fırın kazanır, olmayan durur (hazırlıklıysa etkilenmez).
  flour: { needs: ['bakery'], times: [2, 3] },
  harvest: { needs: [], times: [1.8, 2.6] },
  festival: { needs: ['park'], times: [1.8, 2.6] },
  tourists: { needs: [], times: [2, 3] },
  storm: { needs: ['turbine'], times: [1.8, 2.6] },
  critic: { needs: [], times: [2, 3] },
  // Kart fiyatının katı.
  subsidy: { needs: [], times: [0.5, 0.25] },
  // Mal gitmiyor: herkes pazardan alıyor; hazırlıklı dükkân ×1,25.
  strike: { needs: [], times: [1, 1.25] },
  // Rakip o gece kuramıyor; hazırlıklıysan binaları yarı fiyatına.
  crunch: { needs: [], times: [1, 0.5] },
  launch: { needs: ['electronics'], times: [2, 3] },
  heatwave: { needs: ['powershop'], times: [2, 3] },
  // O akşamki toplu satışın katı.
  autoshow: { needs: ['dealer'], times: [2, 3] },
  holiday: { needs: ['airline'], times: [2, 3] },
  movein: { needs: ['house'], times: [1.8, 2.6] },
  bazaar: { needs: ['market'], times: [3, 4.5] },
  stockup: { needs: ['depot'], times: [2, 3] },
  campaign: { needs: ['billboard'], times: [1.8, 2.6] },
  cruise: { needs: ['harbor'], times: [1.4, 1.8] },
  concert: { needs: ['cityhall'], times: [2, 3] },
  smallshops: { needs: [], times: [2, 3] },
  parade: { needs: [], times: [1.8, 2.6] },
};
/** Yalnız bir binayı ilgilendiren haberler; stoklayanlarınki (`STOCK_NEWS`) satarken sayılıyor. */
export const SHOP_NEWS: Partial<Record<NewsId, BuildingId>> = { cold: 'cafe', fashionweek: 'boutique', launch: 'electronics', heatwave: 'powershop', holiday: 'airline', bazaar: 'market' };
/** Kazandığı kasaya değil stoğa giren dükkânlar ve malın değerini artıran haber. Ayakkabı istenince, oto bayi her akşam satıyor. */
export const STOCK_NEWS: Partial<Record<BuildingId, NewsId>> = { shoe: 'school', dealer: 'autoshow' };
/** Üç başlığın doğru çıkma olasılığı. */
export const NEWS_ODDS = [0.5, 0.3, 0.2] as const;

// ------------------------------------------------------------------ fiyat
/**
 * Arsa fiyatı her sabah belli oluyor: şehir zenginleştikçe pahalanıyor, hiç
 * ucuzlamıyor. Kat = 1 + gelir / (`income` + gelir / `ease`).
 *
 * Denemede fiyat takvimden geliyordu: yavaş başlayan oyuncuyu eziyor (3. günden
 * sonra geliri büyümüyordu), iyi oynayana ise para hiç dert olmuyordu. Böyle
 * kasa her ustalıkta kart fiyatının 3–10 katı kalıyor. `ease` son günlerde
 * kartın hâlâ almaya değmesi için: onsuz iyi oyuncu 6. gün kart almıyordu.
 */
export const LAND_PRICE = { income: 40, ease: 100 } as const;
/** Kartın kat fiyatı, binanın bugünkü seviyesine göre: boş arsa, ikinci kat, üçüncü kat. */
export const LEVEL_PRICE = [1, 2, 3.5] as const;
/** Ek kart: aynı gün her seferinde iki katı. */
export const EXTRA_CARD = { price: 60, growth: 2 } as const;
export const FRESH_PRICE = 22;

/**
 * Üçüncü baskıda sonradan çıkanlar ve kaçıncı şehirden: yeni şeyler ilk
 * günlere yığılmasın, otuzuncu şehirde de bir ilk olsun (§4.5, §8).
 */
export const ARRIVALS: Partial<Record<RuleId | RivalId | NewsId | PlanId, number>> = {
  industrial: 4, housing: 7, seaside: 11, fair: 16, terrace: 21, workshops: 26, earlynews: 31,
  selin: 5, ela: 13, can: 25,
  crunch: 4, smallshops: 33, parade: 32, subsidy: 31,
  tip: 6, poach: 31, training: 32,
};
export const arrived = (id: RuleId | RivalId | NewsId | PlanId, no: number, edition: Edition): boolean => edition < 3 || no >= (ARRIVALS[id] ?? 1);

// ------------------------------------------------------------------ holding
/** Oyuncunun ilk destesi; kalanı sermayeyle açılıyor. */
export const START_FAMILIES = ['bread', 'coffee', 'fashion'] as const satisfies readonly FamilyId[];
export const START_SPECIALS = ['house', 'park', 'turbine'] as const satisfies readonly SpecialId[];
/** Sermayenin açtıkları: beş aile, beş özel bina, sekiz ailenin uzmanlığı, büyükşehir, iki usta yeri. */
export const OPENING_IDS = [
  'leather', 'tech', 'energy', 'auto', 'aviation',
  'market', 'depot', 'billboard', 'harbor', 'cityhall',
  'spec-bread', 'spec-coffee', 'spec-fashion', 'spec-leather', 'spec-tech', 'spec-energy', 'spec-auto', 'spec-aviation',
  'metro', 'slot2', 'slot3',
] as const satisfies readonly (FamilyId | SpecialId | `spec-${FamilyId}` | 'metro' | 'slot2' | 'slot3')[];
export type OpeningId = (typeof OPENING_IDS)[number];
export type OpeningKind = 'family' | 'special' | 'spec' | 'metro' | 'slot';
export const HOLDING = {
  /**
   * Satılan şehrin sermayesi, yıldıza göre. Aralık büyüklükle açılıyor: kasaba
   * güvenli ama az veriyor, büyük şehir kaybedilince kusursuz kasabadan az.
   */
  sale: { town: [1300, 1600, 1700], city: [1450, 2050, 2350], metro: [1500, 2350, 2800] },
  /** Haritadaki şehrin saatlik kâr payı, yıldıza göre. */
  dividend: { town: [2, 3, 4], city: [3, 4, 5], metro: [4, 5, 7] },
  /** Kâr payı son toplamadan sonra en çok bu kadar saat birikiyor. */
  hours: 24,
  /** Bu kadar saatten uzun ayrılıkta bir olay geliyor. */
  away: 4,
  /** Olayın sermayesi: kaç saatlik kâr payı, en az. */
  event: { hours: 1.5, min: 100 },
  /** Açılımın fiyatı: (ilk + açılmış olan sayısı × adım) × türün katı, `round`a yuvarlı. */
  price: { first: 1000, step: 455, round: 50, kind: { family: 1.2, special: 0.7, spec: 0.8, metro: 1.4, slot: 1.1 } as Record<OpeningKind, number> },
  /** Bütün yollar açılınca sermayenin yeri: sıradaki şehre bir yardım. */
  help: 2500,
  /** Eski oyundan gelen: bir kez sermaye (taban + yıldız × `star`, en çok `max`) ve haritadaki anının saatlik kâr payı. */
  past: { base: 500, star: 10, max: 2000, hourly: 2 },
  /** Kaçıncı satıştan sonra iki kurallı şehir çıkıyor. */
  cityAfter: 3,
  /** Son bu kadar şehrin adı yeni adaylarda çıkmıyor. */
  names: 20,
} as const;
/** Dönüş olayları ve seçilince sıradaki şehre verdikleri yardım. */
export const EVENTS = { newspaper: 'tip', wholesaler: 'wholesale', graduates: 'training', printer: 'flyers', surveyor: 'scout', festival: 'flyers', harvest: 'wholesale', architects: 'scout' } as const satisfies Record<string, HelpId>;
export type EventId = keyof typeof EVENTS;
export const EVENT_IDS = Object.keys(EVENTS) as EventId[];
