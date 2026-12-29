import { SCHEMA_VERSION, refreshConsumerUnitCosts, seedSpotPrices, zeroByCategoryRecord, zeroByGood } from '@capital/core';
import type { GameState } from '@capital/core';
import { BUILDING_BY_ID, GOODS, GOOD_BY_ID, defaultGoodFor } from '@capital/content';
import { BUG_REPORT_KIND } from './format';
import type { LoadOutcome } from './format';

/*
 * Kaydı açmak: göçler, doğrulama, içe aktarma (Tur 138'de `index.ts`'ten
 * ayrıldı). Göçler bütün bina ve ürün tablolarını okuyor; açılış bunları
 * yalnız açılacak bir kayıt varsa indiriyor (`loadGame`).
 */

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

/** Ham kaydı bugünün biçimine taşır, doğrular. */
export function openState(raw: Record<string, unknown>): LoadOutcome {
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
  return openState(candidate);
}
