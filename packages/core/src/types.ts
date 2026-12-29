import type { BubbleKind, CardBoostTarget, CategoryId, CitySizeId, CityTypeId, CreditRating, DifficultyId, DistrictArchetypeId, LoanKind, ModifierId, MotionKind, NpcProfileDef, Pack, PathId, PathSource, ProjectId, QuestKind, RelationEventKind, RuleOverrides, UnionResponse, WagePolicy, WorkId } from '@capital/content';
import type { RngState } from './rng';

/**
 * Oyun durumu.
 *
 * KURAL: Bu ağacın içinde fonksiyon, Map, Set veya class örneği bulunamaz.
 * State doğrudan `JSON.stringify` ile kaydedilebilir olmalıdır; davranış
 * içerik tanımlarında (`@capital/content`) ve sistem fonksiyonlarında durur,
 * state'te sadece kimlik ve sayı taşınır.
 */

export const SCHEMA_VERSION = 11;

/**
 * Bir karenin şehirdeki rolü.
 *
 * `road` ve `civic` hiçbir zaman satılmaz; `plot` satılabilir ama üzerinde
 * mevcut bir yapı varsa önce sahibinden primli devralınmalıdır. Gerçek
 * şehirlerdeki "istediğin yeri alamazsın" kısıtı bu ayrımdan doğuyor.
 */
export type TileKind = 'road' | 'plot' | 'civic';

export type GameSpeed = 0 | 1 | 2 | 3;

/** Her hız kademesinde bir oyun gününün gerçek süresi (ms). */
export const SPEED_MS: Record<Exclude<GameSpeed, 0>, number> = {
  1: 2600,
  2: 1200,
  3: 480,
};

export interface Tile {
  id: number;
  x: number;
  y: number;
  districtId: number;
  kind: TileKind;
  /** Sahip şirket kimliği; null = sahipsiz. */
  ownerId: string | null;
  /** Üzerindeki bina örneğinin kimliği (oyuncu/rakip yapısı). */
  buildingId: string | null;
  /** Şehrin mevcut yapısı (oyuna ait değil); doluysa parsel satılık değildir. */
  structureId: string | null;
  /** Mevcut yapının görsel yüksekliği. */
  structureHeight: number;
  /** Arsanın güncel değeri. Satış fiyatı bunun üzerinden hesaplanır. */
  landValue: number;
  /**
   * Dönüşüm hakkı (Tur 58): parsel belediyenin kentsel dönüşüm ihalesinden
   * alındı, eski yapısı yıkıldı. Üstüne kurulan proje imar artışıyla büyük,
   * hak sahipleri yeni binada. İlk kurulan bina hakkı kullanıyor (proje
   * değilse hak düşüyor); parsel satılınca da düşüyor. Eski kayıtta yok.
   */
  renewal?: { day: number; structureId: string };
}

export interface DistrictState {
  id: number;
  name: string;
  archetype: DistrictArchetypeId;
  /** Tile sınırları (dahil). */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  population: number;
  incomeLevel: number;
  /**
   * Bölgenin imara açıldığı gün. Bu günden ÖNCE parsel alınamaz, bina
   * kurulamaz, ihale açılmaz — bölge düşük nüfuslu bir köy olarak yaşar.
   *
   * Seçime bağlı alan: yokluğu "baştan açık" demek. Eski kayıtlarda alan
   * yok ve o kayıtların bütün bölgeleri açık kalmalı — şema sürümü
   * değişmiyor (NewsItem.companyId ile aynı gerekçe). Takvim GÜN tabanlı
   * ve tohumdan geliyor; şirket kararları açılışı ne hızlandırır ne
   * geciktirir. Bu bilinçli: eşli deneylerin iki kolu aynı günlerde aynı
   * bölgeleri görür.
   */
  opensOnDay?: number;
  /** Günlük talep (birim), son tick'te hesaplanan. */
  demand: Record<CategoryId, number>;
  /** Karşılanamayan talep oranı 0..1 — NPC ve oyuncu için ana sinyal. */
  unmet: Record<CategoryId, number>;
  /**
   * Rafı kısıtlı binası olan kategorilerde (Tur 101: sağlık) ürün başına
   * karşılanamayan talep oranı. Klinik tedavi yapamaz: hastanesiz şehirde
   * tedavinin boş talebi kliniğin fiyatını şişirmesin, rakibi kliniğe
   * çağırmasın (`shelfUnmet`). Yokluğu (eski kayıt, ilk gün) kategorinin
   * oranı demek.
   */
  unmetGoods?: Record<string, number>;
  /** Bölgedeki ortalama fiyat / taban fiyat oranı. */
  priceIndex: Record<CategoryId, number>;
  /** Bu bölgede kaç rakip outlet var (kategori bazlı). */
  outletCount: Record<CategoryId, number>;
  /** Meclisin geçirdiği metro hattı sayısı — nüfus tavanını büyütür. */
  infrastructure?: number;
  /**
   * İşgücü piyasası: bölgenin ücret endeksi (1 = gevşek piyasa). İş/nüfus
   * oranından türeyen hedefe 30 günlük ortalamayla yürür. Yokluğu 1.
   */
  wageIndex?: number;
}

export interface BuildingLedger {
  unitsSold: number;
  capacityUsed: number;
  revenue: number;
  cogs: number;
  upkeep: number;
  wages: number;
  profit: number;
  /** Bulunduğu district+kategoride aldığı pazar payı 0..1. */
  share: number;
  /** Üretim üniteleri: bugün ürettiği birim. */
  producedUnits: number;
  /** Üretim üniteleri: pazara satılan fazla üretim. */
  soldToMarket: number;
  /**
   * Taşıma sözleşmesindeki mağaza: bugün terminale ödediği ücret (Tur 56;
   * mal maliyetinin içinde). Sözleşmesiz mağazada yok.
   */
  freight?: number;
  /**
   * Enerjisini bir santralden alan bina (Tur 57): hangi santral, bugün
   * santrale ödediği fatura (sahibinin binasında 0) ve şebekeye göre
   * kazancı. Şebekeye bağlı binada yok.
   */
  power?: { plantId: string; bill: number; saved: number };
  /**
   * Santral (Tur 57): bugünkü gücü (MWh), sahibinin ve rakiplerin
   * binalarına verdiği, sahibinin binalarına şebeke fiyatıyla kazandırdığı.
   * Rakiplere satış cirosunda, yakıt mal maliyetinde. `homesMwh` ve
   * `homesSold` (Tur 117): menzildeki evlere verdiği ve o satışın cirodaki
   * tutarı; eski kayıttaki günde yok.
   */
  plant?: { capacity: number; ownMwh: number; rivalMwh: number; buildings: number; saved: number; homesMwh?: number; homesSold?: number };
  /** Üretim ünitesi (Tur 77): bugün şehirler arası hatta yüklenen birim (fazladan, cirosu fazla fiyatıyla). */
  exported?: number;
  /**
   * Terminal (Tur 77): hattın bugünkü cirosu — varan malın pazara satılan
   * fazlası ve fazlanın yetmediği yükün bedeli. Taşıma ücreti değil: kârın
   * kaynağı zincir (`notePathSources`).
   */
  lineRevenue?: number;
}

export interface BuildingInstance {
  id: string;
  defId: string;
  tileId: number;
  districtId: number;
  companyId: string;
  /** Oyuncunun kendi adıyla süren birimi (Tur 132): devralınan şirketin eski kimliği. */
  unit?: string;
  /** Devralınıp şirkete katıldı (Tur 133): oyuncunun kendi kurduğu bina değil. */
  acquired?: true;
  /** Taban fiyata uygulanan çarpan. */
  priceMultiplier: number;
  /** Açıkken motor fiyatı kendi ayarlar (casual mod). */
  autoPrice: boolean;
  builtDay: number;
  /**
   * Outlet: raflarındaki tüketici ürünleri. Kapasite bu ürünler arasında
   * çekicilik oranında paylaşılır. Üretim ünitelerinde boştur — onların
   * çıktısı bina tanımından gelir.
   */
  stocked: string[];
  /**
   * `research` / `marketing`: hangi kategoriye çalıştığı. Diğer rollerde
   * null.
   *
   * Bina tanımındaki `category` bu iki rol için anlamsız — menüde nerede
   * göründüğünü belirlemekten başka işi yok. Asıl karar bu alanda ve
   * oyuncu istediği zaman değiştirebiliyor.
   */
  focus: CategoryId | null;
  last: BuildingLedger;
  /**
   * Outlet: dünkü satış, ürün başına (Tur 21). Üretim adımı tüketimi bundan
   * okuyor. Yokluğu (eski kayıt, yeni mağaza): kapasite rafa eşit bölünür.
   */
  soldByGood?: Record<string, number>;
  /**
   * Outlet (Tur 99): dün mağazaya gelip kapasite yüzünden geri dönen
   * müşterinin payı, 0..1 — pazarın ilk geçişte ona ayırdığı talebin
   * satılamayan kısmı. Ar-Ge ve pazarlama primi bölge doymuş olsa da
   * bununla fiyata dönüyor. Yokluğu (eski kayıt, yeni mağaza): 0.
   */
  excess?: number;
  /**
   * Günlük kârın 30 günlük üstel ortalaması.
   *
   * Tek günün defteri gürültülü (olay, dönem, rakip açılışı); "bu şube
   * zarar ediyor mu" sorusunun cevabı eğilimde. Eski kayıtlarda yok —
   * ilk gün o günün kârıyla başlıyor.
   */
  profitTrend?: number;
  /** Terminal (Tur 56): bütün sözleşmelerinden bugüne kadar topladığı ücret. */
  freightEarned?: number;
  /**
   * Terminal (Tur 77): bu terminalden çıkan şehirler arası hatların tuttuğu
   * kamyon. Hatlar holding'de; uzaktaki şehrin taşıma adımı holding'i
   * görmüyor, filonun dolu kısmını buradan okuyor (`fleetUsed`).
   */
  lineTrucks?: number;
  /** Santral (Tur 57): kurulduğundan beri rakiplere satış, kendi binalarına kazanç, yakıt; evlere satış (Tur 117) ayrı. */
  energyTotals?: { sold: number; saved: number; fuel: number; homes?: number };
  /**
   * Kiralık (Tur 58): kira seviyesi, piyasa kirasının katı. Yokluğu 1
   * (piyasa); yalnız oyuncu ayarlıyor.
   */
  rent?: number;
  /**
   * Proje (Tur 58): açılış günü, dönüşüm parselinde mi ve açıldıysa bugünkü
   * doluluk (kiralık birimlerin dolu payı). Doluluk yoksa inşaat sürüyor.
   */
  development?: Development;
}

/** Geliştiricinin projesi (Tur 58). */
export interface Development {
  opensOnDay: number;
  /** Kentsel dönüşüm parselinde: imar artışı ve hak sahipleri. */
  renewal?: boolean;
  /** Kiralık birimlerin dolu payı; inşaat sürerken yok. */
  occupancy?: number;
}

/** Oyuncunun belediyeye dönüşüm başvurusu (Tur 58): sıradaki ihale bu parsel. */
export interface RenewalRequest {
  tileId: number;
  day: number;
  /** Ödenen başvuru bedeli; geri dönmüyor. */
  fee: number;
}

export interface CompanyLedger {
  revenue: number;
  cogs: number;
  /** Bakım — yönetim yükü dahil (Tur 37a). */
  upkeep: number;
  /** Ücret — yönetim yükü dahil (Tur 37a). */
  wages: number;
  interest: number;
  /** Servet vergisi (Tur 37a). Eski kayıtta alan yok: sıfır demek. */
  tax?: number;
  profit: number;
}

/** Rakibin kapattığı şube — aynı yere aynı hatayı tekrar etmesin diye. */
export interface PrunedBranch {
  districtId: number;
  defId: string;
  day: number;
}

export interface CompanyState {
  id: string;
  name: string;
  isPlayer: boolean;
  /** NPC ise hangi profilden geldiği. */
  profileId: string | null;
  /** Oyuncu ise seçtiği CEO; etkileri içerik tanımından okunur. */
  ceoId: string | null;
  color: string;
  cash: number;
  debt: number;
  /** Kategori bazlı marka gücü 0..1; pazar payında çarpan. */
  brand: Record<CategoryId, number>;
  /**
   * Kategori bazlı birikmiş Ar-Ge kalite primi 0..0,30.
   *
   * Atanmış Ar-Ge merkezlerinin belirlediği tavana doğru yavaşça ilerler,
   * merkez yıkılınca aynı hızla geri erir. Çekicilik formülünde
   * `def.quality` üstüne TOPLAMSAL girer — sıfırken ekonomi Tur 1 ile
   * birebir aynı kalır.
   */
  research: Record<CategoryId, number>;
  /**
   * Şirket kimliği → elindeki hisse adedi (toplam 10.000).
   *
   * Kendi hisseleri burada TUTULMAZ; serbest dolaşım
   * `10.000 − başkalarının elindeki` olarak türetilir. Hiç hisse
   * almamış bir şirkette bu sözlük boştur ve net değer formülü Tur 3'teki
   * haline birebir indirgenir.
   */
  shares: Record<string, number>;
  netWorth: number;
  /** Kategori bazlı şehir geneli pazar payı 0..1. */
  marketShare: Record<CategoryId, number>;
  today: CompanyLedger;
  /** Son 90 günün net değeri — grafikler için. */
  netWorthHistory: number[];
  /**
   * Ürün → ihtiyacının kendi üretiminden karşılanan oranı 0..1.
   * Zincir kartındaki "Sende / Darboğaz / Pazardan" durumu buradan okunur.
   */
  supplyRatio: Record<string, number>;
  /**
   * Ürün → bir birimin şirkete harmanlanmış maliyeti.
   * Kendi ürettiğin oran kadar kendi maliyetin, kalanı spot fiyat.
   * Tüketici ürünlerinde perakende işleme maliyeti de dahildir.
   */
  unitCost: Record<string, number>;
  /** Rakip: son kapattığı şubeler (hafıza penceresi kadar). */
  pruned?: PrunedBranch[];
  /** Devraldığı şirket sayısı (hedef merdiveni okur). */
  acquisitions?: number;
  /**
   * Oyuncu (Tur 132): kendi adıyla süren devralınmış şirketler, eski kimliğiyle.
   * Binaları `BuildingInstance.unit` taşıyor; binası kalmayan kayıt okunmuyor
   * (`takeoverUnits`).
   */
  units?: Record<string, CompanyUnit>;
  /** Oyuncu (Tur 132): katılan şirketlerden gelen kalıcı alış indirimi, 0..`TAKEOVER.discountCap`. */
  purchaseDiscount?: number;
  /** Oyuncu (Tur 133): başlanan büyük işler, sırasıyla. */
  works?: CompanyWork[];
  /** Oyuncu (Tur 133): şimdiye kadar açılan büyük iş hakkı. Değer gerileyince geri alınmıyor. */
  workRights?: number;
  /** Oyuncu (Tur 134): inşaat müdürü ve kuralı; şirket ilk kez otuz binaya varınca teklif ediliyor. */
  manager?: BuildManager;
  /** Kurucu kilidi: bu güne kadar hisseleri başkası alamaz (yeni gelen). */
  lockedUntilDay?: number;
  /**
   * Oyuncu için daha uzun kurucu kilidi (Tur 45). Aç gözlü rakipler kurucu
   * rakiplerin kilidini baskın gününe çekiyor; oyuncunun alımı kademenin
   * asıl gününü bekliyor, kural oyuncuya erken devralma vermesin (Codex #74).
   */
  playerLockedUntilDay?: number;
  /**
   * Toplam hisse adedi. Yokluğu 10.000 (Tur 4'ten beri sabit); sermaye
   * artırımı büyütüyor. Fiyat, dolaşım, kontrol eşiği ve temettü buna göre.
   */
  shareCount?: number;
  /**
   * İhraçla dışarıdaki yatırımcılara geçen hisse. Kurucu payı
   * `1 − investorShares / shareCount`; net değer şirket değerinin bu payı.
   * Rakiplerin borsadaki alım-satımı bu sayıyı değiştirmiyor (Tur 4'ten
   * beri rakibin elindeki pay net değerden düşmüyor). Yalnızca ihraç
   * büyütüyor; Tur 28'den beri geri alım da serbest hisseden yapılıyor,
   * yatırımcı payı kalıcı. Devralmada yatırımcı nakde çevriliyor.
   */
  investorShares?: number;
  /**
   * Hazinedeki kendi hissesinin defterdeki bedeli (Tur 116): geri alımda
   * ödenen toplam, hazineden satışta ortalama maliyetle düşüyor. Net değere
   * ve defter değerine giriyor: geri alım nakdi hisseye çeviriyor, değeri
   * yakmıyor. Eski kayıtta yok: hazine eskisi gibi sıfır sayılıyor.
   */
  treasuryCost?: number;
  /** Son ihracın günü (soğuma) ve ihraç sayısı (ilki halka arz). */
  lastIssueDay?: number;
  issues?: number;
  /** İşgücü: ücret politikası, sendika baskısı, sözleşme, grev. Yokluğu "piyasa ücreti, sendika sessiz". */
  labor?: LaborState;
  /** Rakip: oyuncuya karşı ilişki ve hafıza (Tur 59). Yokluğu "tarafsız, hatırladığı bir şey yok". */
  relation?: RelationState;
  /** Karar kartlarından gelen süreli çarpanlar (Tur 37b; yalnızca oyuncu). */
  boosts?: CardBoost[];
  /**
   * Banka ilişkisi: krediler, not, ihtar. Yokluğu "kredisi yok, not A".
   *
   * `debt` TOPLAM borç olarak kalıyor (net değer, devralma, arayüz onu
   * okuyor); kredili hesap bakiyesi `debt − Σ kredi bakiyesi` olarak
   * türetiliyor. Eski kayıtlarda kredi listesi yok, yani bütün borç
   * kredili hesap sayılır — şema sürümü sabit.
   */
  credit?: CreditState;
  /**
   * Bugünkü hisse alımları (şirket → adet). Günlük tavan buradan sayılır;
   * gün değişince sıfırlanır. Tur 20'ye kadar oyuncunun alımına tavan yoktu.
   */
  purchases?: { day: number; counts: Record<string, number> };
  /** Süren devralma emirleri. */
  orders?: TakeoverOrder[];
  /** Rakibin oyuncuya karşı geri alıma başladığını en son haber yaptığı gün. */
  defenseNewsDay?: number;
}

/** Şirketin yaptığı büyük iş (Tur 133). */
export interface CompanyWork {
  id: WorkId;
  startedDay: number;
  /** Etkinin başladığı gün. */
  readyDay: number;
  /** Ödenen bedel; `BUILDING_BOOK_RATIO` kadarı defterde. */
  cost: number;
}

/** Müdürün kurduğu bina (Tur 134). */
export interface ManagerBuild {
  day: number;
  defId: string;
  districtId: number;
  tileId: number;
  /** Arsa, yapı ve müdürün ücreti. */
  cost: number;
}

/** İnşaat müdürü (Tur 134): oyuncunun kuralı ve müdürün defteri. */
export interface BuildManager {
  /** Teklifin geldiği gün. */
  sinceDay: number;
  /** Oyuncu bir kural seçti mi; seçince teklif gündemden kalkıyor. */
  seen?: true;
  on: boolean;
  /** Bina en geç bu kadar günde kendini ödesin. */
  payback: number;
  /** Kasada kalacak para, şirketin net değerinin payı. */
  keep: number;
  /** Bugüne kadar kurduğu bina ve harcadığı. */
  built: number;
  spent: number;
  /** Bu ay; ay başındaki özet haber okuyup sıfırlıyor. */
  month: { built: number; spent: number };
  /** Son kurdukları, en yenisi başta. */
  recent: ManagerBuild[];
}

/** Devralınıp kendi adıyla süren şirketin künyesi (Tur 132). */
export interface CompanyUnit {
  name: string;
  color: string;
  /** Devralındığı gün. */
  day: number;
  /** Oyuncu "kendi adıyla sürsün" dedi; soru yeniden gelmiyor. */
  decided?: true;
}

/**
 * Devralma emri: her gün günlük tavan kadar hisse alır, kontrol eşiği
 * geçilince devralma gerçekleşir. Hedef adet saklanmıyor, her gün o
 * günkü hisse adedinden hesaplanıyor (hedef bu arada ihraç edebilir).
 */
export interface TakeoverOrder {
  issuerId: string;
  placedDay: number;
  /** Kasada işletme payından artan nakit yok; alım olunca silinir. */
  waitingCash?: boolean;
  /** Nakit beklemesi haber oldu mu (emir başına bir kez). */
  warned?: boolean;
}

export interface LoanState {
  id: string;
  kind: LoanKind;
  principal: number;
  /** Kalan anapara. */
  balance: number;
  /** Yıllık faiz. */
  rate: number;
  termDays: number;
  startDay: number;
  /** Günlük sabit taksit (anapara + faiz). */
  payment: number;
  /** Teminatlı kredide rehinli parseller. */
  collateral?: number[];
}

export interface CreditState {
  loans: LoanState[];
  rating: CreditRating;
  /** Son ~90 günde kredili hesapta geçen gün (üstel sayaç). */
  overdraftDays: number;
  /** Kredili hesap limit üstünde geçen gün — ihtar süresi. */
  arrearsDays?: number;
  /** Son haciz günü (not bir süre D kalır). */
  lastDefaultDay?: number;
  defaults?: number;
  loanSeq?: number;
  /** Son kredi başvurusunun günü (soğuma). */
  lastLoanDay?: number;
  /** Bugün kesilen dosya masrafı — pazar adımı faize ekler, sonra sıfırlanır. */
  feeToday?: number;
}

/**
 * Şirketin işgücü durumu.
 *
 * `agreement` imzalanmış toplu sözleşmelerin birikmiş zammı: her kabul
 * edilen talep onu `(1 + oran)` ile çarpar ve geri dönmez. Zam tek
 * başına hafif; birikerek büyümesi oyunu değiştiren kısım.
 */
export interface LaborState {
  policy: WagePolicy;
  /** Politikanın son değiştiği gün (soğuma ve güven buradan sayılır); yokluğu "hiç değişmedi". */
  policyDay?: number;
  /** Sendika baskısı 0..1; 1'e ulaşınca talep masaya gelir. */
  pressure: number;
  /** Birikmiş toplu sözleşme çarpanı (≥ 1). */
  agreement: number;
  /** Masadaki talep. */
  demand?: UnionDemand;
  /** Süren grev. */
  strike?: { startedDay: number; endsOnDay: number; raise: number };
  /** Son cevap ve günü — sertlik hafızası. */
  lastResponse?: { kind: UnionResponse; day: number };
  /** Toplam grev günü (istatistik ve test). */
  strikeDays?: number;
}

export interface UnionDemand {
  raise: number;
  offeredDay: number;
  deadlineDay: number;
}

/**
 * Şehir geneli spot pazar.
 *
 * Sahip olmadığın her halkayı buradan alırsın; fazla ürettiğini buraya
 * satarsın. Fiyat, şirketlerin yarattığı arz fazlasıyla hareket eder —
 * kimse üretmiyorsa referans fiyattadır, herkes üretiyorsa çöker.
 */
export interface MarketState {
  /** Ürün → güncel spot fiyat. */
  spot: Record<string, number>;
  /** Ürün → dünkü şehir geneli üretim. */
  produced: Record<string, number>;
  /** Ürün → dünkü şehir geneli tüketim. */
  consumed: Record<string, number>;
  /**
   * Ürün → şehrin taban işlem hacmi. Fazla üretimin fiyatı ne kadar
   * kırdığı buna göre ölçeklenir; harita büyüdükçe kendi kendine büyür.
   */
  reference: Record<string, number>;
  /**
   * Binaların akışı (`goodFlows`, bütün şirketler), günün sonunda (Codex
   * #110): pazarın kaydının binalardan gelen kısmı. Hat formunun tahmini gün
   * arasında kurulan, yıkılan ya da sahibi değişen binanın farkını bununla
   * buluyor; simülasyon okumuyor. Yeni şehirde boş: pazarın kaydı boş. Eski
   * kayıtta (1.5 öncesi) kayıt açılınca bugünkü binalardan (`GameEngine`).
   */
  buildingFlows?: { produced: Record<string, number>; consumed: Record<string, number> };
}

export interface ActiveEvent {
  defId: string;
  startedDay: number;
  remainingDays: number;
}

export type NewsTone = 'good' | 'bad' | 'neutral' | 'rival';

export interface NewsItem {
  id: number;
  day: number;
  tone: NewsTone;
  title: string;
  body: string;
  /** Haberin yüzü — rakip hamlelerinde o şirketin portresi gösterilir. */
  companyId?: string;
  /**
   * Haberin yeri — tıklanınca kamera oraya uçar. Kare bölgeden önce
   * gelir (daha kesin); ikisi de yoksa haber bir yere bağlı değildir.
   */
  tileId?: number;
  districtId?: number;
  /**
   * Özet haberin anahtarı ve sayımı (Tur 38): rakiplerin haftalık
   * genişleme özeti. Seçime bağlı; eski kayıtlarda yok.
   */
  group?: string;
  tally?: Record<string, number>;
}

/**
 * Sözleşme — belediyeden gelen süreli hedef.
 *
 * `build`: belirli bölgeye belirli kategoride N outlet (kabulden sonra
 * kurulanlar sayılır). `share`: bir kategoride şehir payını hedefe çıkar.
 * Teklif ve aktif hâl aynı biçimi taşır; kabul yalnızca `acceptedDay` ve
 * `deadlineDay`i gerçek değerlerine çeker.
 */
export interface ContractState {
  kind: 'build' | 'share';
  title: string;
  districtId: number;
  category: CategoryId;
  targetCount: number;
  targetShare: number;
  durationDays: number;
  reward: number;
  penalty: number;
  offeredDay: number;
  acceptedDay: number;
  deadlineDay: number;
}

/**
 * Taşıma sözleşmesi (Tur 56): bir rakip, mağazalarının dağıtımını oyuncunun
 * terminaline veriyor. Teklif ve sözleşme aynı biçim; kabul `acceptedDay`
 * ile `endDay`i doldurur.
 */
export interface FreightDeal {
  id: string;
  /** Müşteri: mağazaları taşınan rakip. */
  companyId: string;
  /** Oyuncunun terminali (bina kimliği). */
  terminalId: string;
  /** Taşınan mağazalar; her biri filodan bir kamyon. */
  outletIds: string[];
  durationDays: number;
  offeredDay: number;
  /** Teklifteki günlük ücret tahmini (dünkü satıştan). Cayma bedeli de bundan. */
  estimate: number;
  /**
   * Ücretin perakende maliyetine oranı (terminalin payı × `FREIGHT_SHARE`).
   * Mağaza düşünce tahmin kalanlardan bununla yeniden; terminal yıkılmış
   * olsa da (Codex #86).
   */
  rate: number;
  acceptedDay?: number;
  endDay?: number;
  /** Bugünkü ücret: pazar adımı yazıyor. */
  lastFee?: number;
  /** Kabulden beri toplanan ücret. */
  earned?: number;
}

export interface FreightState {
  offers: FreightDeal[];
  contracts: FreightDeal[];
  /** Teklif kimliği sayacı (`state.nextId`e dokunmasın: bina kimlikleri kaymasın). */
  nextId: number;
  /** Son teklifin geldiği ya da kabul edildiği gün; soğuma buradan. */
  lastOfferDay: number;
  /** Teklifi reddeden rakip ve günü: bir süre yeniden teklif getirmiyor. */
  declined: Record<string, number>;
  /** Bütün sözleşmelerden toplanan ücret (koşunun özeti için). */
  earnedTotal: number;
}

/**
 * Yakıt sabitleme (Tur 57): şirketin doğalgaz santralleri `untilDay`e
 * kadar yakıtı `price` endeksiyle alıyor (şebeke fiyatı ne olursa olsun).
 */
export interface FuelLock {
  price: number;
  fromDay: number;
  untilDay: number;
}

export interface EnergyState {
  /** Şirket → süren yakıt sabitlemesi. */
  fuelLocks: Record<string, FuelLock>;
}

/** Sistemleri kademeli açmak için — plandaki feature flag katmanı. */
export interface FeatureFlags {
  npcCompetition: boolean;
  randomEvents: boolean;
  manualPricing: boolean;
  landValueDrift: boolean;
  /** Belediye periyodik olarak parsel ihalesine çıkarsın mı. */
  landAuctions: boolean;
  /**
   * Dönemler (makro iklim). SEÇİME BAĞLI ve yokluğu AÇIK demek: eski
   * kayıtlarda alan yok ve o kayıtlar dönemleri almalı — kapalı başlasa
   * özellik eski oyunculara hiç ulaşmazdı. `randomEvents`ten ayrı bir
   * bayrak olması ölçüm zorunluluğu: zincir A/B deneyi kısa olayları
   * AÇIK (zincirin sigorta değeri onların üstüne kurulu) ama dönemleri
   * KAPALI tutmak zorunda — tek bayrak olsaydı ikisi ayrılamazdı.
   */
  eras?: boolean;
  /**
   * Düşmanca hisse baskınları. `eras` ile aynı sözleşme: yokluğu AÇIK
   * demek. Ayrı bayrak olması yine ölçüm zorunluluğu — zincir A/B'si ve
   * doktrin ayrışması gibi eşli deneyler, kollar arasında YAPISAL
   * ayrışma yaratan tek sistemi (NPC-NPC devralmaları) kapatabilmeli;
   * kalan her şey açık kalıyor.
   */
  raids?: boolean;
  /**
   * Yeni rakip girişi (boşalan koltuğa katalogdan yeni şirket). Aynı
   * sözleşme: yokluğu AÇIK. Rakip kadrosunu sabit tutması gereken
   * deneyler kapatabilsin.
   */
  rivalEntry?: boolean;
  /** Belediye meclisi. Aynı sözleşme: yokluğu AÇIK. */
  council?: boolean;
  /**
   * İşgücü piyasası, ücret politikası ve sendika. Aynı sözleşme: yokluğu
   * AÇIK. Kapalıyken ücret Tur 17'deki formüle birebir döner.
   */
  labor?: boolean;
  /**
   * Banka ürünleri (vadeli kredi, teminat, not, haciz). Aynı sözleşme:
   * yokluğu AÇIK. Kapalıyken yalnızca eski otomatik kredi hattı çalışır
   * (%8 faiz) — ama borç artık kasaya para girdikçe kapanıyor.
   */
  credit?: boolean;
  /**
   * Sermaye artırımı (halka arz). Aynı sözleşme: yokluğu AÇIK. Eşli
   * deneylerde rakip ihracı kollar arasında yapısal ayrışma yaratır.
   */
  issuance?: boolean;
  /**
   * Geç oyun giderleri: yönetim yükü ve servet vergisi (Tur 37a). Aynı
   * sözleşme: yokluğu AÇIK. Laboratuvar koşuları (500 M ₺ kasa, tek
   * değişken) kapatıyor: vergi kasanın büyüklüğünü ölçerdi, stratejiyi değil.
   */
  lateCosts?: boolean;
  /**
   * Krizler: durgunluk ve faiz şoku (Tur 37a). Aynı sözleşme: yokluğu AÇIK;
   * `randomEvents` kapalıyken de çalışmıyor (laboratuvar ikisini birlikte
   * kapatıyor).
   */
  crises?: boolean;
  /**
   * Karar kartları (Tur 37b). Aynı sözleşme: yokluğu AÇIK; `randomEvents`
   * kapalıyken de çalışmıyor — laboratuvar olaylarla birlikte kapatıyor.
   */
  cards?: boolean;
  /**
   * Rakip hikâyeleri: CEO sözleri ve rakip kampanyaları (Tur 37b). Aynı
   * sözleşme: yokluğu AÇIK. `npcCompetition` kapalıyken yeni söz ve
   * kampanya yok; süren kampanya süresini dolduruyor.
   */
  rivalStories?: boolean;
  /**
   * Rakiplerin oyuncuya karşı hafızası ve tepkileri (Tur 59). Yokluğu AÇIK.
   * Kapalıyken olay kaydedilmiyor, husumet ve ittifak yok.
   */
  rivalRelations?: boolean;
  /** Fırsat balonları (Tur 37c). Aynı sözleşme: yokluğu AÇIK. */
  bubbles?: boolean;
  /** Görev panosu (Tur 37c). Aynı sözleşme: yokluğu AÇIK. */
  quests?: boolean;
  /**
   * Canlı pazar: kategori eğilimleri, mevsimler, ürün modaları (Tur 37d).
   * Yokluğu AÇIK; `randomEvents` kapalıyken (laboratuvar) de çalışmıyor.
   */
  livingMarket?: boolean;
  /**
   * Şehir projeleri: belediyenin dev projesine katkı yarışı (Tur 37d).
   * Yokluğu AÇIK; `randomEvents` kapalıyken (laboratuvar) de çalışmıyor.
   */
  cityProjects?: boolean;
  /**
   * Rakip konsorsiyumu: öndeki pasif oyuncuya ortak baskın (Tur 37d-3).
   * Yokluğu AÇIK; baskınlar ya da rakipler kapalıyken, laboratuvarda da
   * çalışmıyor.
   */
  consortium?: boolean;
  /**
   * Son perde: en güçlü rakibin kuşatması (Tur 136). Yokluğu AÇIK;
   * baskınlar ya da rakipler kapalıyken, laboratuvarda da başlamıyor.
   */
  siege?: boolean;
}

/** Masadaki karar kartı (Tur 37b). */
export interface CardState {
  defId: string;
  offeredDay: number;
  /** Bu günü geçerse `fallback` seçeneği uygulanır. */
  deadlineDay: number;
  /** Kartın tutarı (₺) — teklif gününde sabitleniyor; gösterilen bedel ödenen bedel. */
  amount: number;
  /** Kartın kategorisi (kategoriye özel kartlarda). */
  category?: CategoryId;
  /** Kartın rakip yüzü (rakipli kartlarda). */
  rivalId?: string;
  /**
   * Teklif günündeki rakip ve CEO adı. Rakip kart masadayken devralınırsa
   * şirket listeden düşüyor; metin yine de dolu kalsın (Codex #62).
   */
  rivalName?: string;
  ceoName?: string;
}

/** Kart seçiminden gelen süreli çarpan (Tur 37b). */
export interface CardBoost {
  target: CardBoostTarget;
  multiplier: number;
  /** Bu gün dahil geçerli. */
  untilDay: number;
  /** Yalnızca bu kategoride; yoksa bütün şirket. */
  category?: CategoryId;
  /** Kaynak kart (gösterim için). */
  cardId: string;
}

/** Şehrin üstündeki fırsat balonu (Tur 37c). */
export interface BubbleState {
  kind: BubbleKind;
  /** Balonun durduğu parsel (mağaza, merkez ya da indirimli arsa). */
  tileId: number;
  offeredDay: number;
  /** Bu gün dahil yakalanabilir. */
  untilDay: number;
  /** Nakit ödülde tutar, arsada indirimli bedel (₺) — çıktığı gün sabit. */
  amount: number;
  /** Bağlandığı mağazanın kategorisi (süreli çekicilikte). */
  category?: CategoryId;
  /**
   * Bağlandığı bina (mağaza ya da merkez): aynı kareye yıkılıp yeniden
   * kurulan bina eskisinin siparişini almasın (Codex #63). Eski kayıtta yok.
   */
  buildingId?: string;
}

/** Panodaki bir görev (Tur 37c). */
export interface QuestState {
  defId: QuestKind;
  /** Pano kurulurken okunan değer (sayaç görevlerinde fark buradan). */
  base: number;
  /** Ulaşılacak değer — panoda yazan. */
  target: number;
  /** Ödül (₺), pano kurulurken sabit. */
  reward: number;
  category?: CategoryId;
  rivalId?: string;
  /** Rakip devralınırsa satır yine okunsun. */
  rivalName?: string;
  /** Tamamlandığı gün. */
  doneDay?: number;
  /** Ödül alındı mı — tamamlanan görevin ödülü dokununca kasaya giriyor. */
  claimed?: boolean;
}

/** Ayın görev panosu (Tur 37c). */
export interface QuestBoard {
  startDay: number;
  /** Bir sonraki ayın ilk günü: pano o gün yenileniyor. */
  endDay: number;
  items: QuestState[];
}

/** Süren şehir projesi (Tur 37d). */
export interface ProjectState {
  defId: ProjectId;
  districtId: number;
  /** Şantiyenin ve simge yapının karesi. */
  tileId: number;
  openedDay: number;
  /** Katkı penceresi bu gün kapanıyor; sponsor belli oluyor, inşaat başlıyor. */
  closesDay: number;
  /** İnşaat bu gün bitiyor; etki başlıyor. */
  doneDay: number;
  phase: 'funding' | 'building';
  /** Şirket → toplam katkı (₺). */
  contributions: Record<string, number>;
  sponsorId?: string;
  /** Sponsor devralınsa da ad okunsun. */
  sponsorName?: string;
  /** Sitenin proje öncesi hâli (kayıtta dursun; bilgi için). */
  previousStructureId: string | null;
}

/** Bitmiş şehir projesi: bölgeye kalıcı etkisi buradan okunuyor. */
/**
 * Rakip konsorsiyumu (Tur 37d-3). Hisseler önderin hesabına toplanıyor;
 * üyeler alımın bedelini kasalarından paylaşıyor.
 */
export interface ConsortiumState {
  leaderId: string;
  memberIds: string[];
  /** Görünen adlar: üye oyundan çıksa da haber ve çip okunur kalsın. */
  names: string[];
  formedDay: number;
  /** Alımın başladığı gün (duyuru + savunma penceresi). */
  startsDay: number;
  /** Önderin kuruluş günündeki payı: konsorsiyumun topladığı bunun üstü. */
  baseShares: number;
}

export interface CompletedProject {
  defId: ProjectId;
  districtId: number;
  tileId: number;
  doneDay: number;
  sponsorId?: string;
  sponsorName?: string;
}

/** En güçlü rakibin kuşatması (Tur 136). Şehir başına bir kez; bitince kayıtta kalıyor. */
export interface SiegeState {
  rivalId: string;
  /** Rakip oyundan çıksa da haber ve kart okunur kalsın. */
  name: string;
  formedDay: number;
  /** İlk alımın günü. */
  startsDay: number;
  /** Kredinin günü: rakip buraya kadar kontrolü alamazsa çekiliyor. */
  endsDay: number;
  /** Bankanın rehinindeki hisseler; rakibin `shares` tablosunda da sayılı. */
  shares: number;
  /** Alımlara giden kredi (₺). */
  loan: number;
  /** Kalkan talimatı: her gün gereken kadar geri alım. */
  shield?: true;
  /** %40 uyarısında oyun durdu. */
  warned?: true;
  /** Oyuncu başka şehirde, bu şehir bugününü yaşıyor: kuşatanla alışveriş duruyor. */
  away?: true;
  /** Dayanan oyuncuya rakibin savunmasız kaldığı son gün (hariç). */
  openUntil?: number;
  over?: { day: number; how: 'held' | 'gone' | 'victory' };
}

/** Rakip kampanyası (Tur 37b): bir rakibin oyuncunun kategorisine süreli saldırısı. */
export interface CampaignState {
  companyId: string;
  category: CategoryId;
  startDay: number;
  endDay: number;
  /** Başlangıçta oyuncunun kategori payı — sonuç buna göre. */
  playerShare: number;
  /** Husumetli rakibin rövanşı (Tur 59): oyuncuya hesap soruyor. */
  revenge?: boolean;
  /** Rövanşın fiyat çarpanı: oyuncunun en ucuz mağazasının altında (başlangıçta sabitleniyor). */
  cut?: number;
}

/** Rakibin hafızasındaki bir olay (Tur 59): ne, ne zaman, puana etkisi. */
export interface RelationMemory {
  day: number;
  kind: RelationEventKind;
  delta: number;
}

/** Rakibin oyuncuya karşı ilişkisi (Tur 59). */
export interface RelationState {
  /** −100..100: eksi husumet, artı ittifak. */
  score: number;
  /** Süren duruş ve başladığı gün; eşiklerin arasında yok. */
  stance?: 'hostile' | 'allied';
  since?: number;
  /** Son olaylar, en yeni başta. */
  memory: RelationMemory[];
  /** Son uzlaşma günü. */
  amendsDay?: number;
}

/** Kriz (Tur 37a): önce uyarı, sonra kriz. */
export interface CrisisState {
  defId: string;
  phase: 'warning' | 'active';
  /** Krizin başladığı (başlayacağı) gün. */
  activeDay: number;
  /** Krizin bittiği gün. */
  endDay: number;
}

/**
 * Açık parsel ihalesi.
 *
 * Bugüne kadar parsel alımı "ilk gelen alır"dı ve bu, arazi rekabetini
 * fiilen yok ediyordu: rakip haftada bir karar veriyor, oyuncu istediği
 * an alabiliyordu. İhale araziyi gerçekten çekişmeli hale getiriyor.
 *
 * Açık artırma seçildi (kapalı zarf değil) çünkü kapalı zarf oyuncuya
 * GERİ BİLDİRİM vermez: kaybettiğinde neden kaybettiğini bilmez. Açık
 * artırma rakibin değerlemesini öğretiyor — bir sayı tablosu vermeden
 * rakibin kafasının içini göstermenin en ucuz yolu.
 */
export interface AuctionState {
  tileId: number;
  /** Bu günün sonunda ihale kapanır. */
  endsOnDay: number;
  /** Taban fiyat; kimse geçmezse parsel normal satışa döner. */
  reserve: number;
  /** Şu anki en yüksek teklif. */
  bid: number;
  bidderId: string | null;
  /** Kaç kez artırıldı — oyuncuya çekişmenin sertliğini gösterir. */
  rounds: number;
  /** Teklif veren rakipler (Tur 59): oyuncu kazanırsa geçtiği rakipler. */
  bidders?: string[];
}

export interface GameMeta {
  schemaVersion: number;
  contentVersion: number;
  gameVersion: string;
  seed: number;
  createdAtIso: string;
  playTimeMs: number;
}

export interface GameTime {
  /** Oyun başından bu yana geçen gün. 0 = kuruluş günü. */
  day: number;
  speed: GameSpeed;
  /** Bir sonraki güne kalan gerçek süre (ms). */
  accumulatorMs: number;
}

export interface MapState {
  width: number;
  height: number;
  tiles: Tile[];
}

export interface GameState {
  meta: GameMeta;
  time: GameTime;
  rng: RngState;
  map: MapState;
  districts: DistrictState[];
  companies: Record<string, CompanyState>;
  playerCompanyId: string;
  buildings: Record<string, BuildingInstance>;
  market: MarketState;
  activeEvents: ActiveEvent[];
  news: NewsItem[];
  nextId: number;
  /** Haber kimliği sayacı (bina kimliklerinden ayrı). */
  newsSeq?: number;
  /**
   * Oyun sonu — düşmanca devralma oyuncuyu yuttuğunda dolar.
   *
   * Seçime bağlı alan: eski kayıtlarda yokluğu "oyun sürüyor" demek,
   * yani şema sürümü değişmiyor (NewsItem.companyId ile aynı gerekçe).
   * Şirket SİLİNMİYOR — arayüz her karede oyuncuyu okumaya devam ediyor;
   * silmek her paneli "şirket bulunamadı" hatasına düşürürdü. Bunun
   * yerine motor bu alan doluyken günü ilerletmeyi bırakıyor.
   */
  gameOver?: { day: number; byCompanyId: string };
  /**
   * Aktif dönem — şehrin makro iklimi (`ERAS` kataloğundan).
   *
   * Seçime bağlı: eski kayıtlarda yokluğu "henüz dönem başlamadı" demek,
   * ilk tick doğal olarak başlatır. Şema sürümü değişmiyor.
   */
  era?: { defId: string; startedDay: number; remainingDays: number };
  /** Süren ya da duyurulmuş kriz (Tur 37a). */
  crisis?: CrisisState;
  /** Bir sonraki kriz uyarısının günü; yoksa ilk krizin takvimi kurulur. */
  nextCrisisDay?: number;
  /** Masadaki karar kartı (Tur 37b). */
  card?: CardState;
  /** Bir sonraki kartın günü; yoksa ilk kartın takvimi kurulur. */
  nextCardDay?: number;
  /** Son kartlar (en yenisi başta) — aynı kart üst üste gelmesin. */
  recentCards?: string[];
  /** Süren rakip kampanyası (Tur 37b). */
  campaign?: CampaignState;
  /** Bir sonraki kampanyanın günü. */
  nextCampaignDay?: number;
  /** Son kampanyanın bittiği gün (Tur 59): husumetli rakibin rövanşı bundan en az 90 gün sonra. */
  campaignEndedDay?: number;
  /** Rakip sözlerinin son günü (`şirket|an`) — sık anlarda aynı söz tekrar etmesin. */
  quoteDays?: Record<string, number>;
  /** Şehrin üstündeki fırsat balonu (Tur 37c). */
  bubble?: BubbleState;
  /** Bir sonraki balonun günü; yoksa ilk balonun takvimi kurulur. */
  nextBubbleDay?: number;
  /** Bu şehirde çıkan ve yakalanan balon sayısı (ipucu ve görev için). */
  bubblesShown?: number;
  bubblesCaught?: number;
  /** Ayın görev panosu (Tur 37c). */
  quests?: QuestBoard;
  /** Tamamlanan görev sayısı (bütün oyun). */
  questsDone?: number;
  /** Süren şehir projesi (Tur 37d). */
  project?: ProjectState;
  /** Bir sonraki projenin açılış günü; yoksa ilk projenin takvimi kurulur. */
  nextProjectDay?: number;
  /** Bitmiş şehir projeleri. */
  cityProjects?: CompletedProject[];
  /** Oyuncuya karşı kurulan rakip konsorsiyumu (Tur 37d-3). */
  consortium?: ConsortiumState;
  /** En güçlü rakibin kuşatması (Tur 136). */
  siege?: SiegeState;
  /** Dağılan konsorsiyumdan sonra yenisinin en erken günü. */
  nextConsortiumDay?: number;
  /**
   * Masadaki sözleşme teklifi ve aktif sözleşme. Üçü de seçime bağlı:
   * eski kayıtlarda yoklukları "teklif yok" demek, şema sürümü sabit.
   */
  contractOffer?: ContractState;
  contract?: ContractState;
  /** Son teklifin kapandığı gün — soğuma süresi buradan sayılır. */
  lastContractDay?: number;
  /**
   * Taşıma sözleşmeleri (Tur 56): oyuncunun terminallerinin rakip
   * mağazalarına yaptığı dağıtım. Seçime bağlı: eski kayıtta yokluğu
   * "terminal yok, teklif yok" demek, şema sürümü sabit.
   */
  freight?: FreightState;
  /** Enerji (Tur 57): yakıt sabitlemeleri. Seçime bağlı; eski kayıtta yok. */
  energy?: EnergyState;
  /**
   * Şehirler arası hat (Tur 77): yoldaki mal ve günün yükleri. Hatların
   * kendisi holding'de; bu alan şehrin payı. Hattı olmayan şehirde yok.
   */
  trade?: CityTrade;
  /** Oyuncunun bekleyen dönüşüm başvurusu (Tur 58). Seçime bağlı; eski kayıtta yok. */
  renewalRequest?: RenewalRequest;
  flags: FeatureFlags;
  /** Açık ihale; yoksa null. */
  auction: AuctionState | null;
  /**
   * Zorluk kademesi. Yokluğu "Dengeli" demek — eski kayıtlar oyunun
   * tasarlandığı hâliyle devam eder, şema sürümü sabit.
   */
  difficulty?: DifficultyId;
  /**
   * Zorluk değiştiricileri (Tur 45), katalog sırasıyla. Yokluğu "kural yok"
   * demek; yalnız serbest oyunda, holding'in şehirleri devralıyor. Şema
   * sürümü sabit.
   */
  modifiers?: ModifierId[];
  /**
   * Kuralların ayarları (Tur 67): paketten gelen senaryonun kuralı hazır
   * kuralın değerlerini değiştiriyor. Yokluğu hazır değerler demek.
   */
  ruleOverrides?: RuleOverrides;
  /** Hedef merdiveni: hedef kimliği → tamamlandığı gün. */
  goals?: Record<string, number>;
  /** Sahneye çıkmış bütün rakip kimlikleri (devralınanlar dahil). */
  rivalHistory?: string[];
  /**
   * Katalog bittikten sonra üretilen rakip profilleri, giriş sırasıyla
   * (Tur 22). Yokluğu "üretilmiş rakip yok" demek; şema sürümü sabit.
   */
  extraProfiles?: NpcProfileDef[];
  /** Kuruluştaki rakip sayısı — yeni girişler bu kadar koltuğu doldurur. */
  rivalSlots?: number;
  /**
   * Rakibin karar gününde kurabileceği en fazla mağaza (Tur 21). Yokluğu 1:
   * standart şehir. Büyük şehirde 2 — sekiz rakip haftada birer mağazayla
   * üç kat parseli dolduramıyordu.
   */
  rivalTempo?: number;
  /** Şehir boyutu (Tur 21). Yokluğu standart 3×3. */
  citySize?: CitySizeId;
  /**
   * Şehrin türü (Tur 76): liman, sanayi ya da başkent. Yokluğu dengeli:
   * eski kayıtların şehirleri, Tohum Ligi ve ticaret senaryoları (Tur 79)
   * dışındaki senaryolar.
   */
  cityType?: CityTypeId;
  /** Son yeni rakip girişinin günü. */
  lastEntryDay?: number;
  /** Rakip koltuğunun boşaldığı gün (giriş bu günden 45 gün sonra). */
  rivalVacancyDay?: number;
  /** Tohum Ligi koşusu; yoksa serbest oyun. */
  league?: LeagueState;
  /** Lig koşusunda oyuncunun komut günlüğü: [gün, komut]. */
  commandLog?: LoggedCommand[];
  /** Senaryo (Tur 39); yoksa serbest oyun ya da lig. */
  scenario?: ScenarioState;
  /** Belediye meclisi: oturum takvimi, açık önergeler, geçmiş. */
  council?: CouncilState;
  /** Meclisin yürürlükteki kararları (vergi, teşvik, ruhsat). */
  policies?: PolicyState[];
  /**
   * Zafer — `gameOver`un ikizi ama bir SON değil: oyuncu serbest oyuna
   * devam edebilir. `dismissed` ekranın bir kez görüldüğünü tutar.
   */
  victory?: {
    day: number;
    kind: VictoryKind;
    /** Erken ilan edilip sonra tam hedefe varılan zaferin ilan günü (Tur 137). */
    declaredDay?: number;
    dismissed?: boolean;
    /** Zafer gününde şirketin yolu (Tur 61, `companyPath`); eski kayıtta yok. */
    path?: PathId;
    /**
     * Zafer günü kârın kaynaklarının payı ve devralınan rakip: zafer ekranı
     * bunları çiziyor. Uzaktaki şehir zaferden sonra da yaşıyor, defter
     * değişiyor; ekran yolu açıklayan günü göstermeli (Codex #91).
     */
    shares?: Record<PathSource, number>;
    acquisitions?: number;
  };
  /** Zaferi ilan etme hakkının kazanıldığı gün (Tur 137, `systems/claim.ts`). */
  claimDay?: number;
  /** Şehrin adı (Tur 22). Yalnızca holding kurulunca veriliyor. */
  cityName?: string;
  /**
   * Holding kasası ile bu şehir arasında net aktarılan sermaye (Tur 22).
   * Zafer bu şehirde YARATILAN değerle ölçülüyor: net değer eksi bu.
   * Yokluğu 0 — kurucu şehir.
   */
  importedCapital?: number;
  /** Holding: bekleyen şehirler ve kasa (Tur 22). Yokluğu tek şehirli oyun. */
  holding?: HoldingState;
  /**
   * Şehir uzaktayken yerel müdürün talimatı (Tur 32). Şehrin kendi
   * durumunda: geçişlerde şehirle birlikte gidip geliyor, şehir oynanırken
   * okunmuyor. Yokluğu varsayılan: kârın yarısı kasaya, savunma kapalı.
   */
  remote?: CityDirective;
  /**
   * Bu şehirde yaşanan dikkate değer anların sayacı (Tur 41). Kariyer
   * rozetleri okuyor, simülasyon okumuyor: o anlar durumda iz bırakmadan
   * bitiyor (kriz siliniyor, konsorsiyum dağılıyor), sayaç olmadan sonradan
   * görülemezdi. Yokluğu "hiçbiri yaşanmadı" demek; şema sürümü sabit.
   */
  feats?: RunFeats;
  /**
   * Oyuncunun binalarının koşu boyunca kârı, kaynağına göre (Tur 61,
   * `systems/paths.ts`): şirketin yolu bundan okunuyor. Simülasyon okumuyor.
   * Yokluğu "henüz kâr yok" demek (eski kayıt da); şema sürümü sabit.
   */
  sources?: Partial<Record<PathSource, number>>;
}

/** Şehrin sayaçları (Tur 41); hepsi seçime bağlı, yokluğu 0. */
export interface RunFeats {
  /** Oyuncu ayaktayken biten kriz. */
  crisesWeathered?: number;
  /** Başladığı günden değerli bitirilen kriz. */
  crisesGrown?: number;
  /** Süren krizin başladığı gün oyuncunun net değeri. */
  crisisWorth?: number;
  /** Oyuncunun direnişiyle dağılan konsorsiyum (üyeleri dağılan sayılmıyor). */
  consortiumsBroken?: number;
  /** %25'i geçip %10'un altına geri itilen baskın. */
  raidsRepelled?: number;
  /** Süren baskının ulaştığı en yüksek eşik (0..3); baskın %10'un altına inince sıfırlanıyor. */
  raidPeak?: number;
  /** Teslim edilen belediye sözleşmesi. */
  contractsDone?: number;
  /** Oyuncunun lobi yaptığı tarafın kazandığı meclis oylaması. */
  motionsWon?: number;
  /** Oyuncunun kazandığı parsel ihalesi. */
  auctionsWon?: number;
  /** Gün sonlarının en yüksek holding değeri: bir karede birkaç gün geçebiliyor. */
  peakWorth?: number;
  /** Bu şehirdeki şirketin gün sonlarındaki en yüksek değeri (Çeyrek milyar). */
  peakCompanyWorth?: number;
  /** Oyuncunun sponsor olarak bitirdiği şehir projesi: devralma sponsorluğu sonradan devredebiliyor. */
  projectsSponsored?: number;
  /** Oyuncunun otellerinin gecelemesi (Tur 94): her gün dolu odalar, tam sayıya yuvarlı. */
  nights?: number;
  /** Kapalı gişe (Tur 94): şehirdeki en az üç otelin hepsinin tam dolu olduğu gece. */
  fullHouses?: number;
  /** Klinik ve hastanelerin hastası (Tur 103): her gün muayene ve tedavi, tam sayıya yuvarlı. */
  patients?: number;
  /** Şehrin hastalarının ortalama en az %75'ine bakılarak atlatılan salgın (Tur 103). */
  epidemicsCared?: number;
  /** Süren salgının günlerinde şehrin bakım payının toplamı ve gün sayısı (Tur 103); salgın bitince siliniyor. */
  epidemicCare?: number;
  epidemicDays?: number;
}

/** Uzaktaki şehrin kârından holding kasasına akan pay (Tur 32). */
export type RemotePayout = 'keep' | 'half' | 'all';

export interface CityDirective {
  payout: RemotePayout;
  /** Açıkken yerel müdür baskına karşı serbest hisseden geri alım yapıyor. */
  defend: boolean;
}

/** Oynanmayan, bekleyen bir şehir. */
export interface DormantCity {
  /**
   * Şehrin tam durumu; kendi `holding` alanı yok. Tur 30'dan beri yaşıyor:
   * oynanan şehirle aynı gün ilerliyor.
   */
  state: GameState;
  /** Günlük kâr eğilimi (oyuncunun bina kâr ortalamaları); her gün güncel. */
  trend: number;
  /** Dünkü kâr payı: şehrin kasasından holding kasasına (Tur 30). */
  lastDividend?: number;
  /** Baskın uyarısının son eşiği (0..3); oynanan şehre haber bir kez düşsün. */
  raidStage?: number;
  /** Dün yerel müdürün savunmada geri aldığı hisse ve ödediği (Tur 32). */
  lastDefense?: { shares: number; cost: number };
}

export interface HoldingState {
  /** Kurucu şehrin tohumu: yeni şehirlerin tohumu ve adı buradan türüyor. */
  foundingSeed: number;
  /** Kurucu dahil açılmış şehir sayısı. */
  opened: number;
  /** Holding kasası: bekleyen şehirlerin kâr payı burada birikiyor. */
  treasury: number;
  dormant: DormantCity[];
  /** Kapatılan (kaybedilmiş) şehirlerde daha önce kazanılmış zafer sayısı (Tur 32). */
  closedWins?: number;
  /** Holding hedeflerinin son basamağı — üç şehirde zafer — tamamlandığı gün (Tur 32). */
  completedDay?: number;
  /**
   * Kurucu şehrin kuruluş anı (Tur 41): holding'in her şehri kendi
   * `meta.createdAtIso`sunu taşıyor, kariyer koşuyu bununla tanıyor.
   * Yokluğu (eski kayıt) şehirlerin en erkeni.
   */
  foundedAtIso?: string;
  /** Kurucu şehrin boyutu (Tur 41): kurucu şehir kapatılınca yazılıyor; yokluğu kurucu şehrinki. */
  foundedCitySize?: CitySizeId;
  /** Kurucu şehrin türü (Tur 76): boyutu gibi, kurucu şehir kapatılınca yazılıyor. */
  foundedCityType?: CityTypeId;
  /** Kapatılan şehirlerin kariyer payı (Tur 41): şehir listeden çıkınca sayaçları kaybolmasın. */
  closedTally?: CityTally;
  /** Kapatılan şehirlerdeki zaferlerin yolları (Tur 61): "Üç yol" kayıttan okunuyor (Codex #91). */
  closedPaths?: PathId[];
  /** Şehirler arası hatlar (Tur 77), açılış sırasıyla. Yokluğu "hat yok". */
  lines?: TradeLine[];
  /** Hat kimliği sayacı. */
  nextLineId?: number;
  /** Rakiplerin hatları (Tur 78): oyuncunun kârlı yolunu kopyalayanlar. Yokluğu "rakip hattı yok". */
  rivalLines?: RivalLine[];
  /** Rakip hattı kimliği sayacı. */
  nextRivalLineId?: number;
}

/**
 * Şehirler arası hat (Tur 77): bir şehrin terminalinden öbür şehrin
 * terminaline, tek bir mal. Şehirler tohumlarıyla (`meta.seed`) anılıyor:
 * oynanan şehir değişince dizinler kayıyor, tohum kaymıyor.
 */
export interface TradeLine {
  id: string;
  from: number;
  to: number;
  fromTerminalId: string;
  toTerminalId: string;
  goodId: string;
  trucks: number;
  /** İki şehrin arası (gün): şehir çiftinden, iki yönde aynı. */
  transitDays: number;
  /**
   * Fazla yetmezse eksiği çıkış şehrinin pazarından al (Tur 78): hat
   * üretimsiz de çalışıyor, mal pazarın fiyatıyla. Yokluğu yalnız fazla.
   */
  buy?: boolean;
  /**
   * Bugünkü sefer: yüklenen birim (pazardan alınanı dahil), malın ve
   * nakliyenin bedeli; yük eksikse sebebi.
   */
  last?: { units: number; goods: number; freight: number; bought?: number; short?: 'surplus' | 'cash' };
  /** Açıldığından beri: yüklenen birim, malın ve nakliyenin bedeli. */
  shipped?: number;
  goodsPaid?: number;
  freightPaid?: number;
  /** Yolun pazara satışta kârlı geçen ardışık günleri (Tur 78): rakip bunu görüp kopyalıyor. */
  profitableDays?: number;
}

/**
 * Rakibin hattı (Tur 78): oyuncunun kârlı yolunu kopyalayan, varış
 * şehrinin bir rakibi. Malı çıkış şehrinin pazarından alıp varış şehrinin
 * pazarına satıyor: varışta fazla büyüyor, fiyat düşüyor, fark daralıyor.
 * Terminali yok, kamyonları soyut; yolu bitince her gün aynı akış.
 */
export interface RivalLine {
  id: string;
  from: number;
  to: number;
  goodId: string;
  /** Varış şehrindeki rakip şirket. */
  companyId: string;
  trucks: number;
  transitDays: number;
  /** Açıldığı gün (oynanan şehrin takvimi; holding'in şehirleri aynı günde). */
  openedDay: number;
  /** Kamyon sayısını gözden geçireceği gün. */
  reviewDay: number;
  /** Bugünkü akış: birim ve birim kâr. */
  last?: { units: number; margin: number };
}

/** Çıkış şehrinde bugünkü yük: havuzdan fazla olarak düşüyor, bedeli üreticilerin cirosu. */
export interface TradeLoad {
  lineId: string;
  goodId: string;
  units: number;
  /** Birim bedeli: çıkış şehrinde fazlanın pazar fiyatı. */
  unitPrice: number;
  terminalId: string;
}

/** Varış şehrinin bugünkü ödemesi: malın ve nakliyenin bedeli, terminalin mal maliyetinde. */
export interface TradePayment {
  lineId: string;
  terminalId: string;
  amount: number;
}

/** Yoldaki mal: varış şehrinin bilançosunda, malın bedeliyle. */
export interface Shipment {
  lineId: string;
  goodId: string;
  units: number;
  /** Malın birim bedeli (çıkışta fazlanın fiyatı): bilançodaki değeri. */
  unitPrice: number;
  /** Nakliye dahil birim maliyeti: varınca havuza bu maliyetle giriyor. */
  unitCost: number;
  /** Varışa kalan gün; 0 olan sefer bugün havuza giriyor. */
  daysLeft: number;
  terminalId: string;
}

export interface CityTrade {
  /** Yoldaki mal (bu şehre gelen). */
  inbound: Shipment[];
  /** Günün yükleri ve ödemeleri: sabah planlanıyor, üretim adımı defterlere yazıp siliyor. */
  loads?: TradeLoad[];
  payments?: TradePayment[];
  /** Bugün varan, hat başına (birim). */
  arrived?: Record<string, number>;
  /**
   * Bugün bu şehrin pazarından hatlara alınan (Tur 78), mal başına birim:
   * oyuncunun pazardan alımı ve rakip hatlarının yükü. Şehrin tüketimine
   * giriyor; sabah yazılıyor (gün içinde eksik kalan yükün alışını üretim
   * adımı ekliyor), spot fiyat adımı siliyor.
   */
  marketOut?: Record<string, number>;
  /**
   * Gün içinde (grev) fazlası yetmeyen yükün pazardan alınanı, hat başına
   * (Codex #108): birim ve bedelinin hattın ödediği fazla fiyatını aşan
   * kısmı (`cost`, Codex #109). Üretim adımı yazıyor, bütün şehirler
   * yaşadıktan sonra hattın satırına (`last.bought`, `last.goods`) geçip
   * siliniyor.
   */
  fallback?: Record<string, { units: number; cost: number }>;
  /** Bugün rakip hatlarıyla bu şehrin pazarına giren, mal başına birim (şehrin üretimine). */
  marketIn?: Record<string, number>;
  /** Rakiplerin bugünkü hat defteri: ciro ve mal maliyeti, şirket başına. */
  rivalBooks?: Array<{ companyId: string; revenue: number; cogs: number }>;
}

/** Bir şehrin koşuya kattığı (Tur 41); hepsi seçime bağlı, yokluğu 0. */
export interface CityTally {
  /** Şirketin en yüksek değeri; toplanmıyor, en büyüğü alınıyor. */
  companyWorth?: number;
  /** Rakipsiz kaldı ya da tekelle kazandı. */
  monopoly?: boolean;
  acquisitions?: number;
  ipo?: boolean;
  sponsored?: number;
  bubbles?: number;
  quests?: number;
  feats?: RunFeats;
}

/** Meclis önergesi — açıkken lobi toplar, oylanınca sonucu taşır. */
export interface MotionState {
  id: string;
  kind: MotionKind;
  title: string;
  summary: string;
  districtId?: number;
  category?: CategoryId;
  /** Meclisin kendi eğilimi 0..1 — lobisiz destek. */
  baseSupport: number;
  /** Şirket → imzalı lobi harcaması (+ lehte, − aleyhte). */
  lobby: Record<string, number>;
  /**
   * Rakip → oyuncunun bağışına tepkiyle yaptığı bağış (Tur 59; işaretsiz,
   * `lobby` içinde de sayılı). Oylamadaki hafıza olayı bunu saymıyor: tepki
   * kendi kendini besleyip husumeti derinleştirmesin.
   */
  reactions?: Record<string, number>;
  /** Oylandıysa: sonuç ve destek. */
  result?: { passed: boolean; support: number; day: number };
}

export interface CouncilState {
  nextSessionDay: number;
  session: { openedDay: number; voteDay: number; motions: MotionState[] } | null;
  /** Son oylanan önergeler (en yeni başta). */
  history: MotionState[];
}

export interface PolicyState {
  kind: 'category_tax' | 'category_relief' | 'permit_relief';
  category?: CategoryId;
  rate: number;
  untilDay: number;
  title: string;
}

/** Tohum Ligi — herkesin aynı şehirde oynadığı haftalık koşu. */
export interface LeagueState {
  weekId: string;
  endDay: number;
  /** Net değer örnekleri (her `LEAGUE_SAMPLE_DAYS` günde bir) — hayalet eğrisi. */
  curve: number[];
  finishedDay?: number;
  score?: number;
  outcome?: 'finished' | 'lost';
  /** Sonuç ekranı görüldü mü. */
  resultSeen?: boolean;
}

/**
 * Senaryo koşusu (Tur 39). Tanım içerikte (`SCENARIOS`); burada yalnızca
 * koşunun takvimi ve sonucu.
 */
export interface ScenarioState {
  id: string;
  /**
   * Paketten gelen senaryonun tek senaryoluk paketi (Tur 67): kayıt paket
   * yüklü olmayan cihazda da açılsın. Hazır senaryoda yok.
   */
  pack?: Pack;
  /** Oyuncunun sahneye çıktığı gün (ön tarihin sonu). */
  startDay: number;
  /** Süre bu günün sonunda doluyor. */
  endDay: number;
  /** Kurtarma: hisseleri toplamış baskıncı. */
  rivalId?: string;
  /** Açılış ekranı görüldü mü (oyun duraklamış başlıyor). */
  briefSeen?: boolean;
  finishedDay?: number;
  outcome?: 'won' | 'lost';
  /** 0–3; kaybedilen koşuda 0. */
  stars?: number;
  /** Yıldızın ölçüsü: hedefe ulaşılan gün sayısı ya da bitişteki öndelik oranı. */
  score?: number;
  /** Kaybedilen koşunun nedeni (sonuç ekranı ve haber). */
  lostReason?: ScenarioLostReason;
  /** Şehrin sponsoru: senaryoda katkı penceresi kapanan projelerin açılış günleri. */
  closedProjects?: number[];
  /** Şehrin sponsoru: oyuncunun sponsor olduğu proje sayısı. */
  sponsored?: number;
  /** Şehrin sponsoru: oyuncunun izin verilen sıranın dışına düştüğü gün (geri dönünce siliniyor). */
  outOfRankDay?: number;
  /** Büyük şehir fethi: devirdeki rakip sayısı (ilerleme "devralınan / başta"). */
  rivalsAtStart?: number;
  /** Karanlık kış (Tur 60): senaryo boyunca santrallerin rakiplere sattığı elektrik (₺). */
  powerSold?: number;
  /** Ticaret (Tur 79): senaryo boyunca hatların kârı (₺); zarar eden gün düşürüyor. */
  tradeProfit?: number;
  /** Turizm (Tur 94): senaryo boyunca otellerin gecelemesi (dolu oda × gece). */
  nights?: number;
  /** Sağlık (Tur 103): senaryo boyunca klinik ve hastanelerin hastası (muayene ve tedavi). */
  patients?: number;
  /**
   * Taşınan miras (Tur 107): kampanyadan kurulan koşuda önceki senaryonun
   * yıldızıyla açılış ekranında sunulan kasa payı ve bedeli olan rakibin
   * husumeti. `claimed`: oyuncu aldı (açılış ekranı kapanınca teklif
   * kalkıyor). Eski kayıtta ve listeden kurulan koşuda yok.
   */
  legacy?: ScenarioLegacy;
  /** Sonuç ekranı görüldü mü. */
  resultSeen?: boolean;
}

export interface ScenarioLegacy {
  /** Mirasın geldiği senaryo (kampanyanın sırasında önceki). */
  from: string;
  /** O senaryonun en iyi yıldızı (1..3). */
  stars: number;
  /** Kasaya eklenen (₺). */
  cash: number;
  /** Bedeli: husumetli başlayan rakip. */
  rivalId: string;
  claimed?: boolean;
}

/**
 * `takeover`: devralındı · `time`: süre doldu · `rank`: sıralamada izin
 * verilenin altına düştü · `project`: bir projenin sponsorluğunu rakip kaptı ·
 * `city`: holding'in uzaktaki bir şehri kaybedildi.
 */
export type ScenarioLostReason = 'takeover' | 'time' | 'rank' | 'project' | 'city';

/** Günlükteki tek kayıt: komutun verildiği gün ve komutun kendisi. */
export type LoggedCommand = [number, GameCommand];

/** Zafer yolu: değer + birincilik ya da bütün rakipleri devralmak. */
/** `declared`: tam hedef beklenmeden ilan edildi (Tur 137). */
export type VictoryKind = 'tycoon' | 'monopoly' | 'declared';

/** UI'nin çekirdeğe gönderdiği tek yönlü niyet bildirimleri. */
export type GameCommand =
  | { type: 'SET_SPEED'; speed: GameSpeed }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'BUY_TILE'; tileId: number }
  /** Mevcut yapıyı sahibinden primli devralıp yıkar. */
  | { type: 'BUYOUT_TILE'; tileId: number }
  | { type: 'SELL_TILE'; tileId: number }
  | { type: 'BUILD'; tileId: number; defId: string }
  | { type: 'DEMOLISH'; tileId: number }
  | { type: 'SET_PRICE_MULTIPLIER'; buildingId: string; multiplier: number }
  | { type: 'SET_AUTO_PRICE'; buildingId: string; auto: boolean }
  /** Bir outlet'in raflarındaki ürünleri değiştirir. */
  | { type: 'SET_STOCK'; buildingId: string; goodIds: string[] }
  /** Bir Ar-Ge merkezinin veya pazarlama ofisinin çalıştığı kategoriyi değiştirir. */
  | { type: 'SET_FOCUS'; buildingId: string; category: CategoryId }
  /** Açık ihaleye teklif verir. */
  | { type: 'PLACE_BID'; amount: number }
  /** Bir rakibin hisselerini alır. */
  | { type: 'BUY_SHARES'; companyId: string; count: number }
  /** Elindeki hisseleri satar. */
  | { type: 'SELL_SHARES'; companyId: string; count: number }
  | { type: 'RENAME_COMPANY'; name: string }
  | { type: 'ACCEPT_CONTRACT' }
  | { type: 'DECLINE_CONTRACT' }
  /** Doğalgaz santrallerinin yakıtını sabitler (Tur 57). */
  | { type: 'LOCK_FUEL' }
  /** Kiralığın kira seviyesi, piyasa kirasının katı (Tur 58). */
  | { type: 'SET_RENT'; buildingId: string; rent: number }
  /** Belediyeye bir şehir yapısı için kentsel dönüşüm başvurusu (Tur 58). */
  | { type: 'REQUEST_RENEWAL'; tileId: number }
  /** Rakibin CEO'suna uzlaşma jesti: vakfına bağış (Tur 59). */
  | { type: 'MAKE_AMENDS'; companyId: string }
  /** Masadaki taşıma teklifini kabul eder (Tur 56). */
  | { type: 'ACCEPT_FREIGHT'; offerId: string }
  /** Masadaki taşıma teklifini reddeder. */
  | { type: 'DECLINE_FREIGHT'; offerId: string }
  /** Süren taşıma sözleşmesini cayma bedeliyle bitirir. */
  | { type: 'CANCEL_FREIGHT'; contractId: string }
  | { type: 'SET_FLAG'; flag: keyof FeatureFlags; value: boolean }
  /** Kazanılan hakla zaferi tam hedeften önce ilan eder (Tur 137). */
  | { type: 'DECLARE_VICTORY' }
  /** Zafer ekranını kapatıp serbest oyuna devam eder. */
  | { type: 'DISMISS_VICTORY' }
  /** Lig sonuç ekranını kapatır. */
  | { type: 'DISMISS_LEAGUE' }
  /** Senaryonun açılış ekranını kapatıp takvimi başlatır ya da sonuç ekranını kapatır (Tur 39). */
  | { type: 'DISMISS_SCENARIO'; screen: 'brief' | 'result' }
  /** Kampanyanın mirasını alır: kasaya pay, bedeli rakibin husumeti (Tur 107; yalnız açılış ekranında). */
  | { type: 'CLAIM_LEGACY' }
  /** Açık bir meclis önergesine lobi bağışı. */
  | { type: 'LOBBY'; motionId: string; side: 'for' | 'against'; amount: number }
  /** Şirket geneli ücret politikası. */
  | { type: 'SET_WAGE_POLICY'; policy: WagePolicy }
  /** Masadaki sendika talebine cevap. */
  | { type: 'RESPOND_UNION'; response: UnionResponse }
  /** Masadaki karar kartında bir seçenek (Tur 37b). */
  | { type: 'CHOOSE_CARD'; choiceId: string }
  /** Devralınan şirket ne olacak (Tur 132): kendi adıyla sürsün, katılsın ya da parça parça satılsın. */
  | { type: 'SETTLE_TAKEOVER'; unitId: string; choice: 'keep' | 'merge' | 'sell' }
  /** Büyük işlerden birine başla (Tur 133). */
  | { type: 'START_WORK'; workId: WorkId }
  /** İnşaat müdürünün kuralı (Tur 134); `keep` net değerin payı. */
  | { type: 'SET_MANAGER'; on: boolean; payback: number; keep: number }
  /** Kuşatmada kalkan talimatı (Tur 136): açıkken her gün gereken kadar geri alım. */
  | { type: 'SET_SHIELD'; on: boolean }
  /** Şehrin üstündeki fırsat balonunu yakala (Tur 37c). */
  | { type: 'CLAIM_BUBBLE' }
  /** Panodaki tamamlanmış görevin ödülünü al (Tur 37c). */
  | { type: 'CLAIM_QUEST'; index: number }
  /** Süren şehir projesine katkı ver (Tur 37d). */
  | { type: 'CONTRIBUTE_PROJECT'; amount: number }
  /** Bankadan kredi: vadeli ya da arsa teminatlı. */
  | { type: 'TAKE_LOAN'; kind: LoanKind; amount: number; termDays: number }
  /** Bir krediyi kalan anaparasıyla erken kapatır. */
  | { type: 'REPAY_LOAN'; loanId: string }
  /** Yeni hisse ihraç eder (ilki halka arz). */
  | { type: 'ISSUE_SHARES'; count: number }
  /** Bir rakip için devralma emri verir (her gün tavan kadar alım). */
  | { type: 'PLACE_TAKEOVER_ORDER'; companyId: string }
  /** Süren devralma emrini iptal eder. */
  | { type: 'CANCEL_TAKEOVER_ORDER'; companyId: string }
  /** Zafer kazanılan şehirden yeni bir şehre açılır (Tur 22). */
  | { type: 'OPEN_CITY'; citySize: CitySizeId; capital: number; cityType?: CityTypeId }
  /** Bekleyen bir şehre geçer; bu şehir bekler. */
  | { type: 'SWITCH_CITY'; index: number }
  /**
   * Holding kasası ile bir şehir arasında para: artı kasadan şehre, eksi
   * şehirden kasaya. `index` verilirse uzaktaki şehir (Tur 32), yoksa oynanan.
   */
  | { type: 'HOLDING_TRANSFER'; amount: number; index?: number }
  /** Uzaktaki şehrin talimatı: kâr payı ve savunma (Tur 32). */
  | { type: 'SET_CITY_DIRECTIVE'; index: number; payout?: RemotePayout; defend?: boolean }
  /** Kaybedilmiş bir şehri holding'den çıkarır; yeri boşalıyor (Tur 32). */
  | { type: 'CLOSE_CITY'; index: number }
  /** İki şehrin terminallerini tek bir malla bağlar (Tur 77); şehirler tohumlarıyla. */
  | { type: 'OPEN_LINE'; from: number; to: number; goodId: string; trucks: number; buy?: boolean }
  /** Hattın kamyon sayısı. */
  | { type: 'SET_LINE_TRUCKS'; lineId: string; trucks: number }
  /** Hat fazla yetmezse eksiği çıkış şehrinin pazarından alsın mı (Tur 78). */
  | { type: 'SET_LINE_BUY'; lineId: string; buy: boolean }
  /** Hattı kapatır; yoldaki mal yine varıyor. */
  | { type: 'CLOSE_LINE'; lineId: string };

/** Komut reddedildiğinde UI'ye dönen açıklama. */
export interface CommandResult {
  ok: boolean;
  reason?: string;
}
