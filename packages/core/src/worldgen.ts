import {
  CATEGORY_LIST,
  CONTENT_VERSION,
  DISTRICT_ARCHETYPES,
  DISTRICT_FABRIC,
  DISTRICT_LAYOUT,
  GOODS,
  GOOD_BY_ID,
  NPC_PROFILES,
  STRUCTURE_BY_ID,
  getCeoModifiers,
  difficultyWith,
  rulesWith,
  getCitySize,
  getCityType,
  getDifficulty,
  hasModifier,
  isCityTypeId,
  normalizeModifiers,
  rootStructureOf,
} from '@capital/content';
import type { CategoryId, CitySizeId, CityTypeId, DifficultyId, DistrictArchetypeId, ModifierId, RuleOverrides } from '@capital/content';
import { tc } from './i18n';
import './i18n/gameTr';
import { createRng, nextRange, pickWeighted } from './rng';
import { leagueLength, leagueRule, leagueSeed } from './systems/league';
import { referenceVolumes, seedSpotPrices, zeroByGood } from './systems/supply';
import { zeroByCategory } from './systems/demand';
import { grantStartingLoan } from './systems/credit';
import { rivalRoster, scaleSpotPrices } from './systems/cityType';
import { SCHEMA_VERSION } from './types';
import type { CompanyState, DistrictState, GameState, MarketState, Tile, TileKind } from './types';

export const GAME_VERSION = '1.13.0';

/**
 * Bir bölgenin kenar uzunluğu (kare).
 *
 * Haritanın genişliği burada DEĞİL, `createNewGame`'in aldığı
 * yerleşimden çıkar; çalışma anında tek doğru kaynak `state.map.width`.
 * Eskiden burada duran `MAP_WIDTH`/`MAP_HEIGHT`/`DISTRICT_COLS` sabitleri
 * silindi: yerleşim argüman olduktan sonra artık hiçbir şeyi
 * belirlemiyorlardı, yalnızca belirliyormuş gibi duruyorlardı.
 */
export const DISTRICT_SIZE = 10;

/**
 * Her 5 karede bir sokak; aralarda 4x4'lük yapı adaları kalır.
 *
 * Bu sayı bölge sayısından daha belirleyici. Bir bölge eklemek hem arzı
 * hem talebi büyüttüğü için abonman oranını yerinde bırakır; adayı
 * büyütmek ise nüfusu sabit tutarken parsel üretir. Ölçüm
 * `land-experiment.ts` içinde.
 */
export const BLOCK_SIZE = 5;

export const PLAYER_COMPANY_ID = 'player';
export const STARTING_CASH = 250_000;

/**
 * Kademeli imar takvimi: köşe bölgeler bu günlerde sırayla açılır.
 *
 * Arazi kıtlığını YENİLEMEK için var. Tur 8'in ölçümü şehrin ilk yılda
 * dolduğunu göstermişti; sonrasında arazi oyunu (ihale, devralma,
 * spekülasyon) sönüyordu. Haritayı baştan büyütmek çözüm değil — büyük
 * harita ilk günden bol arsa demek, kıtlık hiç yaşanmıyor. Kademeli
 * açılış ikisini birden veriyor: erken oyun DAR bir şehirde sıkışıyor,
 * her açılış günü yeni bir arsa koşusu başlatıyor.
 *
 * ~130 gün arayla: ihale dönemi 30 gün olduğuna göre her açılış arasında
 * 4 ihale yaşanıyor — açılışlar ritmi boğmuyor, noktalıyor.
 */
export const DISTRICT_UNLOCK_DAYS = [130, 260, 390, 520];

/** Kilitli bölge köy olarak başlar: nüfusun bu oranı. */
export const LOCKED_POPULATION_RATIO = 0.32;

/** Kilitli bölgede mevcut yapı dokusunun korunma olasılığı (seyrekleştirme). */
const LOCKED_FABRIC_KEEP = 0.22;

/** Kilitli bölgede arsa ucuz başlar; açılış bir fırsat penceresi olmalı. */
const LOCKED_LAND_DISCOUNT = 0.55;

/**
 * Kuruluş yoğunluğu: şehir ÇEKİRDEKTEN DIŞA kuruluyor.
 *
 * Eskiden doku haritanın her yerine aynı olasılıkla dağılıyordu ve şehir
 * daha ilk karede bitmiş bir dekor gibi duruyordu — oyuncunun geldiği
 * gün her şey zaten yapılmıştı. Şimdi merkez dolu, çevre boş: gerçek
 * şehirler gibi bir çekirdek ve etrafında henüz yapılaşmamış arazi.
 *
 * Kıtlık kaybolmuyor, YER DEĞİŞTİRİYOR. Gün 0'da bol olan arazi zamanla
 * `runCityGrowthTick` tarafından yenip azalıyor; yani "şimdi almazsam
 * yarın üstüne bina dikilir ve primli devralmam gerekir" baskısı
 * doğuyor. Statik kıtlık yerine ilerleyen kıtlık.
 */
const SEED_DENSITY_EDGE = 0.28;
const SEED_DENSITY_CORE = 0.62;

/**
 * Kuruluşta yükseklik, aralığın yalnızca alt diliminden seçilir.
 *
 * "Apartmanlar gökdelenler çok önce az katlı olsun" isteğinin karşılığı:
 * bir yapı en alçak hâliyle doğuyor ve kat sayısını yıllar içinde
 * kazanıyor.
 */
const SEED_HEIGHT_BAND = 0.25;

export { estimateBaselineDemand, zeroByCategory } from './systems/demand';

function brandRecord(value: number): Record<CategoryId, number> {
  const out = {} as Record<CategoryId, number>;
  for (const cat of CATEGORY_LIST) out[cat.id] = value;
  return out;
}

export function makeCompany(
  id: string,
  name: string,
  isPlayer: boolean,
  color: string,
  cash: number,
  profileId: string | null,
  ceoId: string | null,
  startingBrand: number,
): CompanyState {
  return {
    id,
    name,
    isPlayer,
    profileId,
    ceoId,
    color,
    cash,
    debt: 0,
    brand: brandRecord(startingBrand),
    research: brandRecord(0),
    shares: {},
    netWorth: cash,
    marketShare: zeroByCategory(),
    today: { revenue: 0, cogs: 0, upkeep: 0, wages: 0, interest: 0, profit: 0 },
    netWorthHistory: [cash],
    supplyRatio: zeroByGood(),
    unitCost: seedSpotPrices(),
  };
}

function makeMarket(districts: DistrictState[], cityType: CityTypeId | undefined): MarketState {
  return {
    spot: scaleSpotPrices(seedSpotPrices(), cityType),
    produced: zeroByGood(),
    consumed: zeroByGood(),
    reference: referenceVolumes(districts),
    // Pazarın kaydı boş, binalardan gelen kısmı da (Codex #110): ilk günden
    // önce kurulan bina hat formunun tahminine fark olarak giriyor.
    buildingFlows: { produced: {}, consumed: {} },
  };
}

/** Sokak mı? Şehir ızgarasının değişmez kuralı. */
export function isRoad(x: number, y: number): boolean {
  return x % BLOCK_SIZE === 0 || y % BLOCK_SIZE === 0;
}

export interface NewGameOptions {
  seed?: number;
  companyName?: string;
  ceoId?: string | null;
  npcCount?: number;
  /**
   * Bölge yerleşimi. Varsayılan `DISTRICT_LAYOUT`.
   *
   * Parametre olmasının sebebi ölçüm: "haritayı büyütmek işe yarıyor mu"
   * sorusu ancak farklı yerleşimler yan yana koşulabilirse
   * cevaplanabilir (`land-experiment.ts`, `constraint.ts`). Harita boyutu
   * zaten yerleşimden türetiliyordu; burada sabit yerine argüman oluyor.
   */
  layout?: DistrictArchetypeId[][];
  /**
   * Şehir boyutu (Tur 21). `layout` verilmişse o kazanır (ölçüm
   * düzenekleri). Varsayılan standart 3×3; lig koşusu her zaman standart.
   */
  citySize?: CitySizeId;
  /**
   * Şehrin türü (Tur 76): bölge dizilişi, hammadde fiyatları, rakip kadrosu
   * ve kural. `layout` verilmişse dizilişte o kazanır. Lig koşusu her zaman
   * dengeli; dengeli kayda alan yazılmıyor.
   */
  cityType?: CityTypeId;
  /**
   * Kademeli imar takvimi. Varsayılan AÇIK (oyunun kendisi).
   *
   * `false` yalnızca laboratuvar senaryoları için: kilit, doku
   * seyrekleştirme ve arsa iskontosu tamamen atlanır, rng tüketimi dahil
   * ESKİ şehirle birebir aynı dünya üretilir. Zincir kalibrasyonu gibi
   * "Tur 1 dengesiyle kimlik" iddiası taşıyan ölçümler ancak böyle bir
   * sabit zeminde anlamlı — imar takvimi o ölçümlerin konusu değil,
   * gürültüsü olurdu.
   */
  districtUnlocks?: boolean;
  /** Zorluk kademesi; varsayılan Dengeli (alan state'e yazılmaz). */
  difficulty?: DifficultyId;
  /**
   * Zorluk değiştiricileri (Tur 45). Lig koşusunda yok sayılır: herkes
   * aynı kurallarla, haftanın kuralı kimlikten (Tur 53). Senaryo kurulumu
   * bu seçeneği hiç vermiyor.
   */
  modifiers?: readonly ModifierId[];
  /** Kuralların ayarları (Tur 67): yalnız paketten gelen senaryonun kurulumu veriyor. */
  ruleOverrides?: RuleOverrides;
  /**
   * Tohum Ligi koşusu: tohum haftadan türer, zorluk Dengeli'ye sabitlenir
   * ve oyuncunun komutları günlüğe yazılır. Verilen `seed`/`difficulty`/
   * `modifiers` yok sayılır — herkes aynı şehirde oynamalı. Tur 53: haftanın
   * kuralı kimlikten (`leagueRule`); kimlik gün de olabiliyor (günün
   * koşusu, 90 gün).
   */
  league?: { weekId: string };
  /**
   * Holding'in yeni şehri (Tur 22): oyuncunun başlangıç nakdi (aktarılan
   * sermaye), taşınan marka bilinirliği ve rakip kadrosunun katalogdaki
   * kayması — ikinci şehir aynı dört rakiple başlamasın.
   */
  startingCash?: number;
  startingBrand?: number;
  rivalOffset?: number;
}

/** Haritanın taşıyabileceği rakip sayısı (parsel / 126, en az 4, katalog tavanı). */
export function rivalSlotsFor(plotCapacity: number): number {
  return Math.min(NPC_PROFILES.length, Math.max(4, Math.round(plotCapacity / 126)));
}

/** Lig koşusunun kuralları: haftanın kuralı ya da hiçbiri. */
function leagueModifiers(id: string): ModifierId[] {
  const rule = leagueRule(id);
  return rule ? [rule] : [];
}

export function createNewGame(input: NewGameOptions = {}): GameState {
  const options: NewGameOptions = input.league
    ? { ...input, seed: leagueSeed(input.league.weekId), difficulty: 'normal', modifiers: leagueModifiers(input.league.weekId) }
    : input;
  const modifiers = normalizeModifiers(options.modifiers);
  // Lig koşusunda ayar yok: herkes hazır kurallarla (Tur 67).
  const ruleOverrides = input.league ? undefined : options.ruleOverrides;
  const values = rulesWith(ruleOverrides);
  const rules = difficultyWith(options.difficulty, modifiers, values.hungryRivals);
  // Kıt arsa (Tur 45): kilitli bölgeler daha geç imara açılıyor.
  const unlockScale = hasModifier(modifiers, 'scarce_land') ? values.scarceLand.unlockDelay : 1;
  const unlockDay = (day: number): number => Math.round(day * unlockScale);
  const seed = options.seed ?? Math.floor(Math.random() * 2 ** 31);
  const rng = createRng(seed);
  const ceoId = options.ceoId ?? null;
  const ceo = getCeoModifiers(ceoId);

  // Şehrin türü (Tur 76): ligde yok sayılıyor, herkes dengeli şehirde.
  const cityType = !input.league && isCityTypeId(options.cityType) && options.cityType !== 'balanced' ? options.cityType : undefined;
  const typeDef = getCityType(cityType);
  const rule = typeDef.rule;
  const layout =
    options.layout ?? (input.league ? DISTRICT_LAYOUT : cityType ? typeDef.layouts[getCitySize(options.citySize).id] : getCitySize(options.citySize).layout);
  const cols = layout[0]!.length;
  const rows = layout.length;
  const mapWidth = cols * DISTRICT_SIZE;
  const mapHeight = rows * DISTRICT_SIZE;

  // ---- District'ler ----
  const districts: DistrictState[] = [];
  for (let dy = 0; dy < rows; dy++) {
    for (let dx = 0; dx < cols; dx++) {
      const archetypeId = layout[dy]![dx]!;
      const archetype = DISTRICT_ARCHETYPES[archetypeId];
      const id = dy * cols + dx;

      districts.push({
        id,
        name: archetype.name,
        archetype: archetypeId,
        x0: dx * DISTRICT_SIZE,
        y0: dy * DISTRICT_SIZE,
        x1: dx * DISTRICT_SIZE + DISTRICT_SIZE - 1,
        y1: dy * DISTRICT_SIZE + DISTRICT_SIZE - 1,
        population: Math.round(archetype.population * nextRange(rng, 0.9, 1.1)),
        // Türün geliri (Tur 76): başkent varlıklı, sanayi kenti işçi şehri.
        incomeLevel: rule.income === undefined ? archetype.incomeLevel : Math.min(1, Math.max(0.05, archetype.incomeLevel + rule.income)),
        demand: zeroByCategory(),
        unmet: zeroByCategory(),
        priceIndex: zeroByCategory(),
        outletCount: zeroByCategory(),
      });
    }
  }

  // ---- Kademeli imar: köşe bölgeler kilitli başlar ----
  //
  // Köşeler seçildi çünkü şehrin çekirdeği (merkez + kenar ortaları)
  // bitişik bir oyun alanı olarak kalıyor; köşe açılışı her seferinde
  // haritanın yeni bir ucunu oyuna katıyor. 3×3'ten küçük yerleşimlerde
  // kilit yok — çekirdek zaten oyun alanının tamamı.
  const lockedDistricts = new Set<number>();
  if ((options.districtUnlocks ?? true) && rows >= 5 && cols >= 5) {
    /*
     * BÜYÜK ŞEHİR: dış halkanın tamamı kilitli, dört dalgada açılır (Tur 21).
     *
     * Köşeleri kilitlemek 5×5'te yetmiyordu: 21 bölge açık başlıyor ve
     * erken oyunda talebin %38'i karşılanmıyordu (Tur 13) — sekiz rakip
     * bile o kadar araziyi dolduramıyor. Halka kilitliyken oyun 3×3'lük bir
     * çekirdekte sekiz rakiple kalabalık başlıyor ve her dalga haritanın
     * dört yeni bölgesini açıyor; arazi kıtlığı dört kez yenileniyor.
     * Sıra tohumdan: her şehirde farklı bölgeler önce açılır.
     */
    const ring: number[] = [];
    for (let dy = 0; dy < rows; dy++) {
      for (let dx = 0; dx < cols; dx++) {
        if (dy === 0 || dy === rows - 1 || dx === 0 || dx === cols - 1) ring.push(dy * cols + dx);
      }
    }
    for (let i = ring.length - 1; i > 0; i--) {
      const j = Math.floor(nextRange(rng, 0, i + 1));
      [ring[i], ring[j]] = [ring[j]!, ring[i]!];
    }
    const perWave = Math.ceil(ring.length / DISTRICT_UNLOCK_DAYS.length);
    ring.forEach((districtId, index) => {
      districts[districtId]!.opensOnDay = unlockDay(DISTRICT_UNLOCK_DAYS[Math.floor(index / perWave)]!);
      lockedDistricts.add(districtId);
    });
  } else if ((options.districtUnlocks ?? true) && rows >= 3 && cols >= 3) {
    const corners = [0, cols - 1, (rows - 1) * cols, rows * cols - 1];
    // Açılış sırası tohumdan: her şehirde farklı bir köşe önce açılır.
    for (let i = corners.length - 1; i > 0; i--) {
      const j = Math.floor(nextRange(rng, 0, i + 1));
      [corners[i], corners[j]] = [corners[j]!, corners[i]!];
    }
    corners.forEach((districtId, index) => {
      districts[districtId]!.opensOnDay = unlockDay(DISTRICT_UNLOCK_DAYS[index]!);
      lockedDistricts.add(districtId);
    });
  }

  // ---- Parseller ve şehir dokusu ----
  const tiles: Tile[] = [];
  const centerX = (mapWidth - 1) / 2;
  const centerY = (mapHeight - 1) / 2;
  const maxDistance = centerX + centerY;

  for (let y = 0; y < mapHeight; y++) {
    for (let x = 0; x < mapWidth; x++) {
      const districtId = Math.floor(y / DISTRICT_SIZE) * cols + Math.floor(x / DISTRICT_SIZE);
      const district = districts[districtId]!;
      const archetype = DISTRICT_ARCHETYPES[district.archetype];

      const road = isRoad(x, y);
      let kind: TileKind = road ? 'road' : 'plot';
      let structureId: string | null = null;
      let structureHeight = 0;

      // Merkeze yakınlık hem dokuyu hem arsa değerini besliyor; bu yüzden
      // ikisinden de ÖNCE hesaplanıyor.
      const distance = Math.abs(x - centerX) + Math.abs(y - centerY);
      const centrality = 1 - distance / maxDistance;

      if (!road) {
        const fabric = DISTRICT_FABRIC[district.archetype] ?? [{ structureId: null, weight: 1 }];
        const choice = pickWeighted(rng, fabric, (entry) => entry.weight);
        // Doku tablosu şehrin OLGUN hâlini tarif ediyor; kuruluşta her
        // seçim zincirin atasına iniyor. Merkezde rezidans yerine sıra
        // evler, sanayide fabrika yerine bostan doğuyor.
        structureId = choice.structureId ? rootStructureOf(choice.structureId) : null;

        // Çekirdekten dışa: kenarda parsellerin çoğu henüz boş.
        const seedDensity =
          SEED_DENSITY_EDGE + (SEED_DENSITY_CORE - SEED_DENSITY_EDGE) * Math.pow(centrality, 1.2);
        if (structureId && nextRange(rng, 0, 1) > seedDensity) structureId = null;

        // Kilitli bölge köy dokusuyla başlar: mevcut yapıların çoğu yok.
        // Açılış gününde oyuncuyu bekleyen şey dolu bir mahalle değil,
        // kurulmayı bekleyen boş arazi olmalı.
        if (structureId && lockedDistricts.has(districtId) && nextRange(rng, 0, 1) > LOCKED_FABRIC_KEEP) {
          structureId = null;
        }

        if (structureId) {
          const def = STRUCTURE_BY_ID[structureId];
          if (def) {
            // Alt dilimden: kat sayısı sonradan kazanılacak.
            structureHeight = nextRange(
              rng,
              def.minHeight,
              def.minHeight + (def.maxHeight - def.minHeight) * SEED_HEIGHT_BAND,
            );
            // Kamu yapıları hiçbir fiyata satılmaz; parsel değil civic olur.
            if (def.buyoutMultiplier === null) kind = 'civic';
          } else {
            structureId = null;
          }
        }
      }

      // Arsa değeri: district tabanı + merkeze yakınlık primi + gürültü.
      // İmarsız arazi iskontolu: açılış günü bir fırsat penceresi olmalı,
      // erken giren ucuza kapatmalı. Değer sonra `runLandValueTick`in
      // gelişme takibiyle kendiliğinden şehir seviyesine tırmanıyor.
      const landValue =
        archetype.baseLandValue *
        (0.72 + 0.55 * centrality) *
        nextRange(rng, 0.88, 1.12) *
        (lockedDistricts.has(districtId) ? LOCKED_LAND_DISCOUNT : 1) *
        (rule.landValue ?? 1);

      tiles.push({
        id: y * mapWidth + x,
        x,
        y,
        districtId,
        kind,
        ownerId: null,
        buildingId: null,
        structureId,
        structureHeight,
        landValue: Math.round(landValue),
      });
    }
  }

  // Pazar referansı ŞEHRİN NİHAİ ölçeğinden okunur: kilitli köşeler
  // açılıp büyüyecek. Referans köy nüfusundan hesaplansaydı geç oyunda
  // spot fiyat arz fazlasına aşırı duyarlı hale gelirdi — bu yüzden
  // nüfus indirimi referanstan SONRA uygulanıyor.
  const market = makeMarket(districts, cityType);
  for (const districtId of lockedDistricts) {
    const district = districts[districtId]!;
    district.population = Math.round(district.population * LOCKED_POPULATION_RATIO);
  }

  // ---- Şirketler ----
  const companies: Record<string, CompanyState> = {};
  companies[PLAYER_COMPANY_ID] = makeCompany(
    PLAYER_COMPANY_ID,
    options.companyName?.trim() || tc('core.worldgen.defaultCompanyName'),
    true,
    '#4cc9f0',
    options.startingCash ?? Math.round(STARTING_CASH * ceo.startingCash * rules.startingCashMultiplier),
    null,
    ceoId,
    Math.max(ceo.startingBrand, options.startingBrand ?? 0),
  );

  /*
   * RAKİP SAYISI HARİTAYLA ÖLÇEKLENİYOR.
   *
   * Tur 8'de 5×5 yerleşim denendi ve ertelendi: 2,7 kat büyük şehirde
   * 360. günde boş talep %13'ten %53'e fırlıyordu. Tek değişkenli deney
   * sorunun harita değil İNŞAATÇI SAYISI olduğunu gösterdi — bot
   * temposu artırılınca açık %13'e geri iniyordu.
   *
   * Ölçüt parsel: rakip sayısı haritanın kaç bina alabileceğine bağlı,
   * kaç bölgesi olduğuna değil. Bölge sayısına bağlasaydık bölgeleri
   * küçültüp çoğaltmak sahte bir rakip enflasyonu yaratırdı.
   *
   * 3×3 (504 parsel) → 4 rakip, yani bugünkü denge birebir korunuyor.
   * 5×5 (1377 parsel) → 8, listenin tavanı.
   */
  const plotCapacity = tiles.filter((tile) => tile.kind === 'plot').length;
  const npcCount = Math.min(options.npcCount ?? rivalSlotsFor(plotCapacity), NPC_PROFILES.length);
  const offset = options.rivalOffset ?? 0;
  // Kadro türden (Tur 76): önce türün rakipleri; dengeli şehirde katalog sırası.
  const roster = rivalRoster(cityType);
  for (let i = 0; i < npcCount; i++) {
    const profile = roster[(i + offset) % roster.length]!;
    companies[profile.id] = makeCompany(
      profile.id,
      profile.name,
      false,
      profile.color,
      profile.startingCash,
      profile.id,
      null,
      0.12,
    );
    /*
     * Kurucu kilidi baskın ısınması kadar (Tur 19): rakipler oyuncunun
     * hissesini o güne kadar toplayamıyor, oyuncu da onlarınkini. Kilit
     * yokken hiçbir şirket ilk gün kendini savunamıyordu; en ucuzunu alan
     * bir vekil Kilit Market'i 5. günde devralıp tekel zaferine 130–235.
     * günde ulaşıyordu. Sonradan gelen rakiplerin kilidi zaten vardı.
     *
     * Aç gözlü rakiplerde kilit rakip alıcılar için kısalıyor, oyuncu için
     * kademenin gününde kalıyor (Codex #74). Kilidi herkese uzatmak ölçümde
     * baskınların hepsini oyuncuya yığdı: yavaş vekil 735. yerine 246.
     * günde düştü.
     */
    const founder = companies[profile.id]!;
    founder.lockedUntilDay = rules.raidWarmupDays;
    const playerLock = getDifficulty(options.difficulty).raidWarmupDays;
    if (playerLock > rules.raidWarmupDays) founder.playerLockedUntilDay = playerLock;
  }

  // Şirketlerin ilk birim maliyeti de şehrin fiyatından (Tur 76).
  if (cityType) for (const company of Object.values(companies)) scaleSpotPrices(company.unitCost, cityType);

  const state: GameState = {
    meta: {
      schemaVersion: SCHEMA_VERSION,
      contentVersion: CONTENT_VERSION,
      gameVersion: GAME_VERSION,
      seed,
      createdAtIso: new Date().toISOString(),
      playTimeMs: 0,
    },
    time: { day: 0, speed: 1, accumulatorMs: 0 },
    rng,
    map: { width: mapWidth, height: mapHeight, tiles },
    districts,
    companies,
    playerCompanyId: PLAYER_COMPANY_ID,
    buildings: {},
    market,
    activeEvents: [],
    news: [
      {
        id: 1,
        day: 0,
        tone: 'neutral',
        title: tc('core.worldgen.foundedTitle'),
        body: tc('core.worldgen.foundedBody'),
      },
    ],
    nextId: 2,
    newsSeq: 1,
    flags: {
      npcCompetition: true,
      randomEvents: true,
      manualPricing: false,
      landValueDrift: true,
      landAuctions: true,
    },
    auction: null,
    // Sahneye çıkmış her rakip — devralınıp silinse bile adı tekrar
    // kullanılmasın diye (yeni rakip girişi buradan seçiyor).
    rivalHistory: Object.keys(companies).filter((id) => id !== PLAYER_COMPANY_ID),
    rivalSlots: npcCount,
    ...(rows >= 5 && cols >= 5 ? { rivalTempo: 2 } : {}),
    ...(!options.layout && !input.league && options.citySize && options.citySize !== 'standard' ? { citySize: options.citySize } : {}),
    // Dengeli şehir alan taşımaz (Tur 76): yokluğu dengeli demek.
    ...(cityType ? { cityType } : {}),
    ...(options.league
      ? {
          league: { weekId: options.league.weekId, endDay: leagueLength(options.league.weekId), curve: [Math.round(companies[PLAYER_COMPANY_ID]!.cash)] },
          commandLog: [],
        }
      : {}),
    // Dengeli kayıt alanı taşımaz: yokluğu zaten Dengeli demek.
    ...(options.difficulty && options.difficulty !== 'normal' ? { difficulty: options.difficulty } : {}),
    ...(modifiers.length > 0 ? { modifiers } : {}),
    ...(ruleOverrides ? { ruleOverrides } : {}),
  };
  // Sıkı banka (Tur 45): sermayenin yarısı bankadan, yalnız kurucu şehirde.
  if (!options.startingCash) grantStartingLoan(state);
  return state;
}
