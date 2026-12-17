import { SCHEMA_VERSION, refreshConsumerUnitCosts, seedSpotPrices, zeroByCategoryRecord, zeroByGood } from '@capital/core';
import type { GameState } from '@capital/core';
import { BUILDING_BY_ID, GOODS, GOOD_BY_ID, defaultGoodFor } from '@capital/content';

/**
 * Kalıcılık katmanı.
 *
 * Önceki projede save sistemi oyunu kırmıştı: state içinde fonksiyon
 * taşındığı için JSON onları sessizce atıyordu. Burada bu sınıf mimari
 * olarak engelleniyor — `GameState` yalnızca veri taşır — ve üstüne
 * şu güvenceler ekleniyor:
 *   - şema sürümü ve migration zinciri,
 *   - her slot için okunabilir metadata,
 *   - bozuk kayıtta sessizce yeni oyuna düşme yerine NET hata,
 *   - JSON dışa/içe aktarma.
 */

const DB_NAME = 'capital-game';
const DB_VERSION = 1;
const STORE = 'saves';
const LS_PREFIX = 'capital-game:save:';

export const AUTOSAVE_SLOT = 0;
export const MAX_SLOTS = 6;

export interface SaveMeta {
  slot: number;
  name: string;
  companyName: string;
  day: number;
  netWorth: number;
  updatedAtIso: string;
  schemaVersion: number;
  gameVersion: string;
  playTimeMs: number;
}

export interface SaveRecord {
  meta: SaveMeta;
  state: GameState;
}

/**
 * Kaydın neden açılmadığı (Tur 75). Arayüz bunu oyuncunun dilinde söylüyor
 * (`app.load.problem.*`); `reason` geliştiricinin Türkçe açıklaması (günlük,
 * testler). İngilizce ve Almanca oyunda da Türkçe gerekçe görünüyordu.
 */
export type LoadProblem = 'notJson' | 'noVersion' | 'newer' | 'noMigration' | 'broken' | 'unreadable' | 'empty' | 'reportWithoutSave';

export type LoadOutcome =
  | { ok: true; state: GameState; migratedFrom?: number }
  | { ok: false; problem: LoadProblem; reason: string; version?: number };

/** Hata raporunun türü (`packages/ui/src/bugReport.ts`): içe aktarma raporun içindeki kaydı açıyor. */
export const BUG_REPORT_KIND = 'capitalforge-bug-report';

/**
 * Şema göçleri. Anahtar = kaynağın sürümü, değer = bir üst sürüme taşıyan
 * fonksiyon. Yeni bir alan eklendiğinde buraya bir adım eklenir; eski
 * kayıtlar kaybolmaz.
 */
const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  /**
   * v1 → v2: parsel sistemi ve CEO seçimi eklendi.
   *
   * Eski şehirlerde sokak ızgarası ve mevcut yapı dokusu yoktu. Kaydı
   * yeniden üretmek ilerlemeyi silerdi; bunun yerine her kareyi boş parsel
   * sayıyoruz. Eski şehir yolsuz görünmeye devam eder ama oynanır kalır.
   */
  1: (raw) => {
    const tiles = (raw['map'] as { tiles?: Array<Record<string, unknown>> } | undefined)?.tiles;
    if (Array.isArray(tiles)) {
      for (const tile of tiles) {
        tile['kind'] = 'plot';
        tile['structureId'] = null;
        tile['structureHeight'] = 0;
      }
    }

    const companies = raw['companies'] as Record<string, Record<string, unknown>> | undefined;
    if (companies) {
      for (const company of Object.values(companies)) {
        if (company['ceoId'] === undefined) company['ceoId'] = null;
      }
    }
    return raw;
  },

  /**
   * v2 → v3: tedarik zinciri eklendi.
   *
   * Eski kayıtlarda ürün, spot pazar ve raf kavramı yoktu. Hiçbiri
   * ilerlemeyi etkilemiyor, hepsi türetilebilir:
   *   - her outlet kategorisinin varsayılan ürününü rafına alır,
   *   - spot fiyatlar referans değerleriyle başlar (yani eski kayıt
   *     "hiç üretimi olmayan oyuncu" olarak devam eder — ekonomisi
   *     birebir aynı kalır),
   *   - referans hacimler bölgelerin nüfusundan yeniden türetilir,
   *   - eski `factory` binası artık kumaş üreten dokuma fabrikasıdır.
   */
  2: (raw) => {
    const buildings = raw['buildings'] as Record<string, Record<string, unknown>> | undefined;
    if (buildings) {
      for (const building of Object.values(buildings)) {
        if (building['defId'] === 'factory') building['defId'] = 'textile_mill';

        const def = BUILDING_BY_ID[String(building['defId'])];
        const good = def?.role === 'outlet' ? defaultGoodFor(def.category) : null;
        building['stocked'] = good ? [good] : [];

        const ledger = building['last'] as Record<string, unknown> | undefined;
        if (ledger) {
          ledger['producedUnits'] = 0;
          ledger['soldToMarket'] = 0;
        }
      }
    }

    const companies = raw['companies'] as Record<string, Record<string, unknown>> | undefined;
    if (companies) {
      for (const company of Object.values(companies)) {
        company['supplyRatio'] = zeroByGood();
        company['unitCost'] = seedSpotPrices();
      }
    }

    raw['market'] = {
      spot: seedSpotPrices(),
      produced: zeroByGood(),
      consumed: zeroByGood(),
      reference: legacyReferenceVolumes(raw),
    };

    return raw;
  },

  /**
   * v3 → v4: rekabet kolları eklendi.
   *
   * Ar-Ge primi ve odak alanı, eski kayıtta karşılığı olmayan iki yeni
   * alan. İkisi de SIFIRDAN başlıyor ve bu bilinçli: Ar-Ge primi
   * toplamsal, tabanı sıfır olduğu için eski kayıt "hiç Ar-Ge yapmamış
   * oyuncu" olarak devam ediyor ve ekonomisi birebir aynı kalıyor —
   * v2 → v3 göçünde spot fiyatlar için kurduğumuz mantığın aynısı.
   */
  3: (raw) => {
    const companies = raw['companies'] as Record<string, Record<string, unknown>> | undefined;
    if (companies) {
      for (const company of Object.values(companies)) {
        company['research'] = zeroByCategoryRecord();
      }
    }

    const buildings = raw['buildings'] as Record<string, Record<string, unknown>> | undefined;
    if (buildings) {
      for (const building of Object.values(buildings)) building['focus'] = null;
    }

    return raw;
  },

  /**
   * v4 → v5: parsel ihalesi eklendi.
   *
   * Eski kayıtta açık ihale olamaz; `auction: null` ile başlıyorlar ve
   * bir sonraki periyotta ilk ihale kendiliğinden açılıyor. Bayrak
   * varsayılan olarak açık — mekanik yeni oyunla eski kayıtta aynı
   * davransın.
   */
  4: (raw) => {
    raw['auction'] = null;
    const flags = raw['flags'] as Record<string, unknown> | undefined;
    if (flags && flags['landAuctions'] === undefined) flags['landAuctions'] = true;
    return raw;
  },

  /**
   * v5 → v6: borsa eklendi.
   *
   * Eski kayıtta hisse portföyü olamaz; boş sözlükle başlıyorlar. Portföy
   * değeri net değere TOPLAMSAL girdiği ve boşken sıfır olduğu için eski
   * kaydın ekonomisi birebir aynı kalıyor — v3 → v4 göçündeki Ar-Ge primi
   * için kurduğumuz mantığın aynısı.
   */
  5: (raw) => {
    const companies = raw['companies'] as Record<string, Record<string, unknown>> | undefined;
    if (companies) {
      for (const company of Object.values(companies)) company['shares'] = {};
    }
    return raw;
  },

  /**
   * v6 → v7: şehrin türü (Tur 76).
   *
   * Eski kaydın şehri dengeli: alan yok, yokluğu dengeli demek; taşınacak
   * bir şey yok. Sürüm yine de artıyor: türlü şehrin kaydını (limanın
   * fiyatları, sanayinin kuralı) tür bilmeyen eski sürüm dengeli diye
   * oynamasın. Tur 75'ten beri eski sürüm yeni biçimi açmıyor, üstüne de
   * yazmıyor.
   */
  6: (raw) => raw,

  /**
   * v7 → v8: şehirler arası hat (Tur 77).
   *
   * Eski kayıtta hat yok: holding'in `lines`ı, şehrin yoldaki malı
   * (`trade`) ve terminalin hatlara ayırdığı kamyon (`lineTrucks`) yok,
   * yoklukları "hat yok" demek. Sürüm yine de artıyor: hatlı kaydı hat
   * bilmeyen eski sürüm açsaydı yoldaki mal (bedeli ödenmiş) ve hatlar
   * sessizce kaybolurdu.
   */
  7: (raw) => raw,

  /**
   * v8 → v9: ticaretin fiyatı (Tur 78).
   *
   * Eski kayıtta hat yalnız fazlayı taşıyor (`buy` yok), rakip hattı
   * (`rivalLines`) yok; yoklukları bugünkü davranış. Sürüm yine de artıyor:
   * rakip hattı bilmeyen eski sürüm kaydı açsaydı rakiplerin hatları ve
   * pazardan alan hatların ayarı sessizce kaybolurdu.
   */
  8: (raw) => raw,

  /**
   * v9 → v10: turizm ve konaklama (Tur 92).
   *
   * Yeni kategori (konaklama) bölgenin ve şirketin kategori sözlüklerine,
   * yeni kâr kaynağı (turizm) zaferin paylarına giriyor. Eski kayıtta otel
   * yok: konaklamanın sayıları ofisinkilerin aynısı (ikisi de tüketici
   * kategorisi değil, halkın talebi yok), payı sıfır. Sürüm yine de artıyor:
   * oteli bilmeyen eski sürüm otelli kaydı açsaydı binanın tanımını
   * bulamazdı.
   */
  9: (raw) => {
    const districts = raw['districts'] as Array<Record<string, Record<string, number> | undefined>> | undefined;
    for (const district of districts ?? []) {
      for (const key of ['demand', 'unmet', 'priceIndex', 'outletCount']) {
        const record = district[key];
        if (record && record['lodging'] === undefined) record['lodging'] = record['office'] ?? 0;
      }
    }
    const companies = raw['companies'] as Record<string, Record<string, Record<string, number> | undefined>> | undefined;
    for (const company of Object.values(companies ?? {})) {
      for (const [key, fallback] of [['brand', 'office'], ['research', null], ['marketShare', null]] as const) {
        const record = company[key];
        if (record && record['lodging'] === undefined) record['lodging'] = fallback ? (record[fallback] ?? 0) : 0;
      }
    }
    const shares = (raw['victory'] as { shares?: Record<string, number> } | undefined)?.shares;
    if (shares && shares['tourism'] === undefined) shares['tourism'] = 0;
    return raw;
  },

  /**
   * v10 → v11: sağlık (Tur 101).
   *
   * Sağlık Kliniği hizmetten yeni sağlık kategorisine taşındı, rafındaki
   * "Hizmet" malı "Muayene" oldu (tedavi yalnızca hastanede: eski kayıtta
   * hastane yok). Eski kaydın klinikleri taşınıyor: raf ve
   * satış defteri yeni mala, bölgenin klinik sayısı sağlığa. Şirketin hizmetteki
   * markası ve Ar-Ge'si kliniği de taşıyordu: sağlık ikisini hizmetten alıyor.
   * Bölgenin boş talebi ve fiyat endeksi hizmetinki; talebi ve pazar payı ilk
   * günde yeniden hesaplanıyor. Yeni kâr kaynağı (sağlık) zaferin paylarına 0.
   * Sürüm yine de artıyor: hastaneyi bilmeyen eski sürüm hastaneli kaydı
   * açsaydı binanın tanımını bulamazdı.
   */
  10: (raw) => {
    const buildings = raw['buildings'] as Record<string, Record<string, unknown> | null> | undefined;
    const clinics = new Map<number, number>();
    for (const building of Object.values(buildings ?? {})) {
      if (!building || building['defId'] !== 'clinic') continue;
      const stocked = building['stocked'];
      if (Array.isArray(stocked)) building['stocked'] = stocked.map((id) => (id === 'service' ? 'care' : id));
      const sold = building['soldByGood'] as Record<string, number> | undefined;
      if (sold && sold['service'] !== undefined) {
        sold['care'] = (sold['care'] ?? 0) + sold['service'];
        delete sold['service'];
      }
      const districtId = building['districtId'];
      if (typeof districtId === 'number') clinics.set(districtId, (clinics.get(districtId) ?? 0) + 1);
    }
    const districts = raw['districts'] as Array<Record<string, unknown> & { id?: number }> | undefined;
    for (const [index, district] of (districts ?? []).entries()) {
      const id = typeof district['id'] === 'number' ? district['id'] : index;
      for (const key of ['demand', 'unmet', 'priceIndex', 'outletCount']) {
        const record = district[key] as Record<string, number> | undefined;
        if (!record || record['health'] !== undefined) continue;
        if (key === 'outletCount') {
          const count = clinics.get(id) ?? 0;
          record['health'] = count;
          record['services'] = Math.max(0, (record['services'] ?? 0) - count);
        } else {
          record['health'] = key === 'demand' ? 0 : (record['services'] ?? (key === 'priceIndex' ? 1 : 0));
        }
      }
    }
    const companies = raw['companies'] as Record<string, Record<string, Record<string, number> | undefined> | null> | undefined;
    for (const company of Object.values(companies ?? {})) {
      if (!company) continue;
      for (const [key, fallback] of [['brand', 'services'], ['research', 'services'], ['marketShare', null]] as const) {
        const record = company[key];
        if (record && record['health'] === undefined) record['health'] = fallback ? (record[fallback] ?? 0) : 0;
      }
      const supply = company['supplyRatio'];
      for (const good of ['care', 'treatment']) if (supply && supply[good] === undefined) supply[good] = 0;
    }
    const market = raw['market'] as Record<string, Record<string, number> | undefined> | undefined;
    for (const key of ['spot', 'produced', 'consumed']) {
      const record = market?.[key];
      for (const good of ['care', 'treatment']) if (record && record[good] === undefined) record[good] = 0;
    }
    const shares = (raw['victory'] as { shares?: Record<string, number> } | undefined)?.shares;
    if (shares && shares['health'] === undefined) shares['health'] = 0;
    return raw;
  },
};

/**
 * v2 kaydından spot pazar referans hacimlerini türetir.
 *
 * `worldgen` bunu talep modelinden hesaplıyor; burada kaydın kendi
 * nüfusundan kaba bir karşılığını üretiyoruz. Referans yalnızca fazla
 * üretimin fiyatı ne kadar kırdığını ölçekler, bu yüzden yaklaşık olması
 * yeterli — ve göç anında hiç üretim olmadığı için etkisi sıfırdır.
 */
function legacyReferenceVolumes(raw: Record<string, unknown>): Record<string, number> {
  const districts = (raw['districts'] as Array<{ population?: number }> | undefined) ?? [];
  let population = 0;
  for (const district of districts) population += district.population ?? 0;

  const reference = zeroByGood();
  for (const good of GOODS) {
    if (good.tier !== 'consumer' || !good.category) continue;

    // Kategorinin kişi başı talebi içerikte; burada kaba bir taban yeter.
    const cityDemand = population * 0.15 * good.demandShare;
    let current = GOOD_BY_ID[good.inputGoodId ?? ''];
    while (current) {
      reference[current.id] = (reference[current.id] ?? 0) + cityDemand;
      current = GOOD_BY_ID[current.inputGoodId ?? ''];
    }
  }
  return reference;
}

function migrate(raw: Record<string, unknown>): LoadOutcome {
  const meta = raw['meta'] as { schemaVersion?: number } | undefined;
  let version = meta?.schemaVersion;

  if (typeof version !== 'number') {
    return { ok: false, problem: 'noVersion', reason: 'Kayıt sürümü okunamadı — dosya bozuk görünüyor.' };
  }
  if (version > SCHEMA_VERSION) {
    return {
      ok: false,
      problem: 'newer',
      version,
      reason: `Bu kayıt oyunun daha yeni bir sürümünden (v${version}). Oyunu güncelleyin.`,
    };
  }

  const from = version;
  let current = raw;
  while (version < SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) {
      return { ok: false, problem: 'noMigration', version, reason: `v${version} kaydını taşıyacak bir göç adımı yok.` };
    }
    // Bozuk eski kayıt adımı düşürebiliyor (şirketin yerinde null gibi): açılış
    // ve içe aktarma hata fırlatmasın, kaydın bozuk olduğunu söylesin (Tur 75).
    try {
      current = step(current);
    } catch (error) {
      return { ok: false, problem: 'broken', reason: `Kayıt eksik veya bozuk: v${version} göçü düştü (${(error as Error).message}).` };
    }
    version += 1;
    (current['meta'] as { schemaVersion: number }).schemaVersion = version;
  }

  /*
   * Holding'in bekleyen şehirleri de (Codex #106): her biri kendi künyesiyle
   * tam bir şehir. Göç yalnız oynanan şehri taşıyınca bekleyen şehir eski
   * sürümde kalıyordu; ona geçilip kaydedilince kayıt eski sürümün kaydı diye
   * yazılıyor, eski sürüm onu açıp üstüne yazabiliyordu. Her bekleyen şehir
   * kendi sürümünden bugüne; bu sürümden yeni bir şehir varsa kayıt açılmıyor.
   */
  for (const city of dormantStates(current)) {
    const cityMeta = city.state['meta'] as { schemaVersion?: number } | undefined;
    let cityVersion = typeof cityMeta?.schemaVersion === 'number' ? cityMeta.schemaVersion : from;
    if (cityVersion > SCHEMA_VERSION) {
      return {
        ok: false,
        problem: 'newer',
        version: cityVersion,
        reason: `Bu kayıt oyunun daha yeni bir sürümünden (v${cityVersion}). Oyunu güncelleyin.`,
      };
    }
    while (cityVersion < SCHEMA_VERSION) {
      const step = MIGRATIONS[cityVersion];
      if (!step) {
        return { ok: false, problem: 'noMigration', version: cityVersion, reason: `v${cityVersion} kaydını taşıyacak bir göç adımı yok.` };
      }
      try {
        city.state = step(city.state);
      } catch (error) {
        return { ok: false, problem: 'broken', reason: `Kayıt eksik veya bozuk: v${cityVersion} göçü düştü (${(error as Error).message}).` };
      }
      cityVersion += 1;
      const meta = city.state['meta'] as { schemaVersion?: number } | undefined;
      if (meta) meta.schemaVersion = cityVersion;
    }
  }

  const validation = validate(current);
  if (!validation.ok) return validation;

  // Tüketici mallarının maliyeti bugünün içeriğiyle (Cursor Bugbot #130): oynanan şehir ve bekleyen şehirler.
  refreshConsumerUnitCosts(current as unknown as GameState);
  for (const city of dormantStates(current)) {
    if (city.state['companies'] && typeof city.state['companies'] === 'object') refreshConsumerUnitCosts(city.state as unknown as GameState);
  }

  return from < SCHEMA_VERSION
    ? { ok: true, state: current as unknown as GameState, migratedFrom: from }
    : { ok: true, state: current as unknown as GameState };
}

/** Holding'in bekleyen şehirlerinin durumları (kayıtta `holding.dormant[*].state`). */
function dormantStates(raw: Record<string, unknown>): Array<{ state: Record<string, unknown> }> {
  const dormant = (raw['holding'] as { dormant?: unknown } | undefined)?.dormant;
  if (!Array.isArray(dormant)) return [];
  return dormant.filter(
    (city): city is { state: Record<string, unknown> } =>
      Boolean(city) && typeof city === 'object' && Boolean((city as { state?: unknown }).state) && typeof (city as { state?: unknown }).state === 'object',
  );
}

/** Yükleme öncesi yapısal doğrulama — çöp veri motora girmesin. */
function validate(raw: Record<string, unknown>): LoadOutcome {
  const state = raw as unknown as GameState;
  const problems: string[] = [];

  if (!state.map || !Array.isArray(state.map.tiles)) problems.push('harita');
  else if (state.map.tiles.length !== state.map.width * state.map.height) problems.push('harita boyutu');
  if (!Array.isArray(state.districts) || state.districts.length === 0) problems.push('bölgeler');
  if (!state.companies || !state.companies[state.playerCompanyId]) problems.push('oyuncu şirketi');
  if (!state.time || typeof state.time.day !== 'number') problems.push('zaman');
  if (!state.buildings || typeof state.buildings !== 'object') problems.push('binalar');

  if (problems.length > 0) {
    return { ok: false, problem: 'broken', reason: `Kayıt eksik veya bozuk: ${problems.join(', ')}.` };
  }
  return { ok: true, state };
}

export function buildMeta(state: GameState, slot: number, name: string): SaveMeta {
  const player = state.companies[state.playerCompanyId]!;
  return {
    slot,
    name,
    companyName: player.name,
    day: state.time.day,
    netWorth: Math.round(player.netWorth),
    updatedAtIso: new Date().toISOString(),
    schemaVersion: state.meta.schemaVersion,
    gameVersion: state.meta.gameVersion,
    playTimeMs: state.meta.playTimeMs,
  };
}

// ------------------------------------------------------------- Depolar

/**
 * Kaydın yazıldığı yer (Tur 66).
 *
 * Tarayıcıda IndexedDB, olmazsa yerel depolama, o da olmazsa bellek.
 * Masaüstü sürümü (`apps/desktop`) açılışta kendi deposunu veriyor: her
 * slot bir dosya, oyuncu kaydını görüp yedekleyebiliyor, Steam Cloud
 * eşitleyebiliyor. Kaydın biçimi ve göçler iki yerde de aynı; depo yalnız
 * kaydı taşıyor.
 */
/**
 * Yazmadan hemen önce slotta duran kayda bakan denetim; hata atarsa depo
 * yazmıyor (Tur 75). Okunamayan kayıt `undefined`: kurtarılacak bir şey yok.
 */
export type SaveGuard = (existing: SaveRecord | undefined) => void;

export interface SaveBackend {
  /**
   * `guard` varsa depo onu slotta duran kayıtla, yazmadan hemen önce
   * çağırıyor. Tarayıcıda okuma, denetim ve yazma tek IndexedDB işleminde:
   * başka sekme arada yazamıyor (Codex #105).
   */
  put(record: SaveRecord, guard?: SaveGuard): Promise<void>;
  get(slot: number): Promise<SaveRecord | undefined>;
  /** Yalnız künyeler: listeyi açmak bütün şehirleri okumasın. */
  list(): Promise<SaveMeta[]>;
  remove(slot: number): Promise<void>;
}

let installed: SaveBackend | null = null;

/** Masaüstü kabuğu açılışta çağırıyor; `null` tarayıcının deposuna döner. */
export function setSaveBackend(backend: SaveBackend | null): void {
  installed = backend;
}

function backend(): SaveBackend {
  return installed ?? browserBackend;
}

// ---------------------------------------------------------------- IndexedDB

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    // `indexedDB.open` gizli sekmede ve bölümlenmiş (partitioned) bir
    // çerçevede SENKRON SecurityError atar — onerror'a hiç gelmez. Bu
    // yüzden çağrının kendisi de sarmalanmalı, yoksa açılıştaki
    // `loadGame` yakalanmamış bir reddetmeye düşer ve oyun boot olmaz.
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      console.warn('IndexedDB açılamadı, yerel depolamaya düşülüyor.', error);
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'meta.slot' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      console.warn('IndexedDB açılamadı, yerel depolamaya düşülüyor.', request.error);
      resolve(null);
    };
  });

  return dbPromise;
}

// ------------------------------------------------------- Yerel depolama

/**
 * `localStorage` da her ortamda yok: gizli sekme kotayı sıfırlar,
 * bölümlenmiş çerçevede erişimin kendisi hata atar. İkisi de olmadığında
 * kayıt sessizce ölmesin diye bellek içi son bir kademe var — o oturum
 * boyunca kaydet/yükle çalışır, sekme kapanınca gider.
 */
const memoryStore = new Map<string, string>();
let localStorageOk: boolean | null = null;

function hasLocalStorage(): boolean {
  if (localStorageOk !== null) return localStorageOk;
  try {
    const probe = LS_PREFIX + 'probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    localStorageOk = true;
  } catch {
    console.warn('Yerel depolama kullanılamıyor; kayıtlar yalnızca bu oturumda tutulacak.');
    localStorageOk = false;
  }
  return localStorageOk;
}

function storeWrite(key: string, value: string): void {
  if (hasLocalStorage()) {
    try {
      localStorage.setItem(key, value);
      return;
    } catch {
      // kota doldu — bellek kademesine düş
      localStorageOk = false;
    }
  }
  memoryStore.set(key, value);
}

function storeRead(key: string): string | null {
  if (hasLocalStorage()) return localStorage.getItem(key);
  return memoryStore.get(key) ?? null;
}

function storeRemove(key: string): void {
  if (hasLocalStorage()) localStorage.removeItem(key);
  else memoryStore.delete(key);
}

function tx<T>(db: IDBDatabase, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = run(transaction.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// ----------------------------------------------------- Tarayıcının deposu

const browserBackend: SaveBackend = {
  async put(record, guard) {
    const db = await openDb();
    if (db) {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite');
        const store = transaction.objectStore(STORE);
        let refused: unknown = null;
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(refused ?? transaction.error);
        if (!guard) {
          store.put(record);
          return;
        }
        const read = store.get(record.meta.slot);
        read.onsuccess = () => {
          try {
            guard(read.result as SaveRecord | undefined);
          } catch (error) {
            refused = error;
            transaction.abort();
            return;
          }
          store.put(record);
        };
        // Okunamayan kayıt: işlem düşmesin, üstüne yazılsın.
        read.onerror = (event) => {
          event.preventDefault();
          guard(undefined);
          store.put(record);
        };
      });
      return;
    }
    const key = LS_PREFIX + record.meta.slot;
    if (guard) {
      let existing: SaveRecord | undefined;
      try {
        const raw = storeRead(key);
        existing = raw ? (JSON.parse(raw) as SaveRecord) : undefined;
      } catch {
        existing = undefined;
      }
      guard(existing);
    }
    storeWrite(key, JSON.stringify(record));
  },

  async get(slot) {
    const db = await openDb();
    if (db) return tx<SaveRecord | undefined>(db, 'readonly', (store) => store.get(slot) as IDBRequest<SaveRecord | undefined>);
    const raw = storeRead(LS_PREFIX + slot);
    return raw ? (JSON.parse(raw) as SaveRecord) : undefined;
  },

  async list() {
    const db = await openDb();
    let records: SaveRecord[] = [];
    if (db) {
      records = await tx<SaveRecord[]>(db, 'readonly', (store) => store.getAll() as IDBRequest<SaveRecord[]>);
    } else {
      for (let slot = 0; slot < MAX_SLOTS; slot++) {
        const raw = storeRead(LS_PREFIX + slot);
        if (!raw) continue;
        try {
          records.push(JSON.parse(raw) as SaveRecord);
        } catch {
          /* bozuk kaydı listeye alma */
        }
      }
    }
    return records.map((record) => record.meta);
  },

  async remove(slot) {
    const db = await openDb();
    if (db) await tx(db, 'readwrite', (store) => store.delete(slot));
    else storeRemove(LS_PREFIX + slot);
  },
};

// ------------------------------------------------------------- Genel API

/**
 * Slotta oyunun daha yeni bir sürümünün kaydı var; üstüne yazılmadı (Tur 75).
 *
 * Steam Cloud kaydı cihazlar arasında taşıyor. Steam'in beta dalındaki ya da
 * güncellenmiş öbür cihazdaki oyunun kaydı bu sürüme gelince bu sürüm onu
 * açamıyor (`newer`). Yeni oyunun otomatik kaydı onun üstüne yazıyordu;
 * eşitlenince ilerleme iki cihazda birden gidiyordu. Tarayıcıda da: yeni
 * sürüm başka bir sekmede açılıp yazarken eski sürümün sekmesi açık kalabiliyor.
 */
export class NewerSaveError extends Error {
  constructor(
    readonly slot: number,
    readonly schemaVersion: number,
  ) {
    super(`Slot ${slot}: oyunun daha yeni bir sürümünün kaydı var (v${schemaVersion}), üstüne yazılmadı.`);
    this.name = 'NewerSaveError';
  }
}

function savedSchemaVersion(record: SaveRecord | undefined): number | undefined {
  const version = record?.state?.meta?.schemaVersion ?? record?.meta?.schemaVersion;
  return typeof version === 'number' ? version : undefined;
}

export async function saveGame(state: GameState, slot: number, name?: string): Promise<SaveMeta> {
  const meta = buildMeta(state, slot, name ?? (slot === AUTOSAVE_SLOT ? 'Otomatik kayıt' : `Kayıt ${slot}`));
  // Her yazışta, yazmanın içinde (Codex #105): yeni sürümün sekmesi ya da Steam
  // Cloud oturum sürerken yazmış olabilir.
  await backend().put({ meta, state }, (existing) => {
    const version = savedSchemaVersion(existing);
    if (version !== undefined && version > SCHEMA_VERSION) throw new NewerSaveError(slot, version);
  });
  return meta;
}

export async function listSaves(): Promise<SaveMeta[]> {
  const metas = await backend().list();
  return metas.filter(Boolean).sort((a, b) => a.slot - b.slot);
}

export async function loadGame(slot: number): Promise<LoadOutcome> {
  let record: SaveRecord | undefined;
  try {
    record = await backend().get(slot);
  } catch (error) {
    return { ok: false, problem: 'unreadable', reason: `Kayıt okunamadı: ${(error as Error).message}` };
  }

  if (!record?.state) return { ok: false, problem: 'empty', reason: 'Bu slotta kayıt yok.' };
  return migrate(record.state as unknown as Record<string, unknown>);
}

export async function deleteSave(slot: number): Promise<void> {
  await backend().remove(slot);
}

export function exportToJson(state: GameState): string {
  return JSON.stringify({ meta: buildMeta(state, -1, 'Dışa aktarım'), state }, null, 2);
}

export function importFromJson(text: string): LoadOutcome {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'notJson', reason: 'Dosya geçerli JSON değil.' };
  }

  let record = (parsed && typeof parsed === 'object' ? parsed : {}) as { state?: unknown; kind?: unknown; save?: unknown };
  // Hata raporu da içe aktarılıyor (Tur 75): raporun kaydı dışa aktarılanla aynı
  // biçimde. Raporun kendisi "dosya bozuk" diye reddediliyordu.
  if (record.kind === BUG_REPORT_KIND) {
    if (!record.save || typeof record.save !== 'object') {
      return { ok: false, problem: 'reportWithoutSave', reason: 'Bu hata raporunda kayıt yok.' };
    }
    record = record.save as { state?: unknown };
  }
  const candidate = (record.state ?? record) as Record<string, unknown>;
  return migrate(candidate);
}
