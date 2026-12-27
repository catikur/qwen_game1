import { withBuildingIndex } from './buildingIndex';
import { hasRule, ruleValues } from './rules';
import {
  BUILDING_BY_ID,
  COUNCIL,
  DISTRICT_ARCHETYPES,
  STRUCTURE_BY_ID,
  getCeoModifiers,
} from '@capital/content';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { pushNews } from '../news';
import { ownerFraction, portfolioValue, treasuryBook } from './equity';
import { staffedJobs } from './labor';
import { cityLandScale } from './cityType';
import { worksBook } from './works';
import type { GameState } from '../types';

/**
 * Bölge imara açık mı?
 *
 * Tek doğru kaynak: `opensOnDay` alanı yoksa bölge baştan açıktır (eski
 * kayıtlar böyle okunur), varsa güne bakılır. Satın alma, inşaat, ihale
 * ve NPC taraması hep BU fonksiyondan geçer — kilit kuralı iki yerde
 * yazılsaydı biri eninde sonunda unutulurdu.
 */
export function isDistrictOpen(state: GameState, districtId: number): boolean {
  const district = state.districts[districtId];
  if (!district) return false;
  return district.opensOnDay === undefined || state.time.day >= district.opensOnDay;
}

/** Açılışın kaç gün önceden duyurulacağı. */
const UNLOCK_NOTICE_DAYS = 30;

/**
 * İmar takvimi haberleri.
 *
 * İki haber var: 30 gün önceden duyuru (nakit biriktir, plan yap) ve
 * açılış günü. Duyurusuz açılış bir fırsat değil bir sürpriz olurdu —
 * arsa koşusunu kazanmak hazırlanana ait olmalı.
 */
export function runDistrictUnlockTick(state: GameState): void {
  for (const district of state.districts) {
    if (district.opensOnDay === undefined) continue;

    if (state.time.day === district.opensOnDay - UNLOCK_NOTICE_DAYS) {
      pushNews(
        state,
        'neutral',
        tc('core.city.planTitle', { district: district.name }),
        tc('core.city.planBody', { district: district.name, days: UNLOCK_NOTICE_DAYS }),
        { districtId: district.id },
      );
    }

    if (state.time.day === district.opensOnDay) {
      pushNews(
        state,
        'good',
        tc('core.city.openedTitle', { district: district.name }),
        tc('core.city.openedBody'),
        { districtId: district.id },
      );
    }
  }
}

/** Sahip olunan arsanın satılabileceği oran (alım-satım sürtünmesi). */
export const LAND_SELL_RATIO = 0.85;
/** Binanın net değere katkısı (amortisman). */
export const BUILDING_BOOK_RATIO = 0.65;

/**
 * Arsa değeri dinamikleri.
 *
 * Bir arsanın değeri çevresindeki gelişmeyle birlikte artar. Bu, oyuna
 * gayrimenkul katmanını katan şey: doğru bölgeyi erken alan oyuncu, hiçbir
 * şey inşa etmeden de kazanır.
 */
export function runLandValueTick(state: GameState, eventDrift: number): void {
  if (!state.flags.landValueDrift) return;

  const { width, height, tiles } = state.map;
  const landScale = cityLandScale(state);

  for (const tile of tiles) {
    const district = state.districts[tile.districtId];
    if (!district) continue;
    const archetype = DISTRICT_ARCHETYPES[district.archetype];

    // 3x3 komşulukta ne kadar gelişme var? Park ve meydan komşuluğu
    // gerçek şehirlerde olduğu gibi arsayı ayrıca değerlendirir.
    let developed = 0;
    let neighbors = 0;
    let amenity = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = tile.x + dx;
        const ny = tile.y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        neighbors++;
        const neighbor = tiles[ny * width + nx];
        if (!neighbor) continue;
        if (neighbor.buildingId || neighbor.structureId) developed++;
        if (neighbor.kind === 'civic') amenity++;
      }
    }

    const developmentRatio = neighbors > 0 ? developed / neighbors : 0;
    const amenityBonus = neighbors > 0 ? (amenity / neighbors) * 0.25 : 0;
    // Nüfus arttıkça taban değer de yükselir.
    const populationFactor = district.population / Math.max(1, archetype.population);
    // Meclisin metro hattı hedefi kalıcı olarak yükseltiyor; tek seferlik
    // artış hedefe yazılmasaydı sürüklenme onu birkaç ayda silerdi.
    const metro = 1 + COUNCIL.infrastructureLandBoost * (district.infrastructure ?? 0);
    // Başkentte arsa pahalı kalıyor (Tur 76): hedef de türün çarpanıyla.
    const target =
      archetype.baseLandValue *
      metro *
      (0.7 + 0.55 * developmentRatio + amenityBonus + 0.35 * (populationFactor - 1)) *
      landScale;

    // Hedefe yavaş yaklaş, üstüne olayların sürüklemesini ekle.
    tile.landValue += (target - tile.landValue) * 0.004 + tile.landValue * eventDrift;
    tile.landValue = Math.max(200, tile.landValue);
  }
}

/**
 * Şehir büyümesi.
 *
 * Nüfus yavaşça artar ve istihdam yaratan bölgelerde daha hızlı artar.
 * Bu olmadan toplam talep sabit kalıyor, pazar bir yıl içinde doyuyor ve
 * oyunun geç safhasında yapacak bir şey kalmıyordu.
 */
const BASE_GROWTH_PER_DAY = 0.0002;
const JOB_GROWTH_FACTOR = 0.00004;

export function runPopulationTick(state: GameState): void {
  const jobsByDistrict = new Map<number, number>();
  for (const building of Object.values(state.buildings)) {
    const def = BUILDING_BY_ID[building.defId];
    if (!def) continue;
    // YALNIZCA TEMEL İSTİHDAM nüfus çeker.
    //
    // Perakende istihdamı nüfusu çekmez, nüfusu TAKİP eder: bir mahalleye
    // süpermarket açılması oraya yeni sakin getirmez, oradaki sakinlere
    // hizmet eder. Üretim, ofis, lojistik ve Ar-Ge ise gerçekten dışarıdan
    // insan çeker — şehir ekonomisinde buna "temel/temel olmayan istihdam"
    // ayrımı deniyor.
    //
    // Bu ayrım olmadan oyunun en temel döngüsü kısır bir hale geliyordu:
    // açtığın dükkân istihdam yaratıyor, istihdam nüfusu, nüfus da o
    // dükkânın hizmet ettiği talebi büyütüyordu. Yani DÜKKÂN KENDİ
    // MÜŞTERİSİNİ ÜRETİYORDU. Ölçüm: talebe orantılı 30 süpermarketle
    // 200 günde nüfus %93 artıyor, mağazalar %100 dolu çalışıyor ve
    // talebin %57'si karşılanamıyor — kapasite asla yetişemiyor.
    //
    // Kapasite yetişemeyince de çekicilik formülünün (kalite, marka,
    // fiyat) hiçbir değişkeni bir işe yaramıyor: herkes zaten satabildiği
    // kadarını satıyor. Aynı kurulum temel istihdam modeliyle %69 doluluk
    // veriyor — yani müşteriyi artık gerçekten REKABET belirliyor.
    if (def.role === 'outlet') continue;
    jobsByDistrict.set(building.districtId, (jobsByDistrict.get(building.districtId) ?? 0) + staffedJobs(building, def));
  }

  for (const district of state.districts) {
    const archetype = DISTRICT_ARCHETYPES[district.archetype];
    // Meclisin geçirdiği her metro hattı tavanı büyütür.
    const ceiling = archetype.population * 2.6 * (1 + COUNCIL.infrastructurePopulationBoost * (district.infrastructure ?? 0));
    if (district.population >= ceiling) continue;

    // Yeni açılan bölgeye göç rampası: köy (%32) şehir tabanına ~95
    // günde tırmanır. Normal büyüme (%0,02/gün) burada işe yaramazdı —
    // taban için 5.700 gün gerekirdi ve açılış hiç "açılış" gibi
    // hissettirmezdi. Rampa tabana varınca kendiliğinden normale döner.
    if (
      district.opensOnDay !== undefined &&
      state.time.day >= district.opensOnDay &&
      district.population < archetype.population
    ) {
      district.population = Math.min(archetype.population, district.population * 1.012);
      continue;
    }

    const jobs = jobsByDistrict.get(district.id) ?? 0;
    const growth = BASE_GROWTH_PER_DAY + jobs * JOB_GROWTH_FACTOR;
    district.population = Math.min(ceiling, district.population * (1 + growth));
  }
}

/**
 * Bir parselin şirkete göre fiyatı.
 *
 * Boş parsel arsa değerine alınır; üzerinde mevcut yapı varsa sahibinden
 * çıkarma primi uygulanır (yapı tipine göre 1,7x–3,6x). CEO'nun arsa
 * pazarlığı da buraya girer.
 */
export function tilePrice(state: GameState, tileId: number, companyId?: string): number {
  const tile = state.map.tiles[tileId];
  if (!tile) return 0;

  let price = tile.landValue;
  if (tile.structureId) {
    const structure = STRUCTURE_BY_ID[tile.structureId];
    if (!structure || structure.buyoutMultiplier === null) return 0;
    price *= structure.buyoutMultiplier;
  }

  const company = companyId ? state.companies[companyId] : undefined;
  price *= getCeoModifiers(company?.ceoId ?? null).landCost;
  // Kıt arsa kuralı (Tur 45): satın alma fiyatı herkese; arsanın defter değeri aynı.
  if (hasRule(state, 'scarce_land')) price *= ruleValues(state).scarceLand.priceMultiplier;

  return Math.round(price);
}

/** Parsel satın alınabilir mi? Yol ve kamu alanları hiçbir koşulda satılmaz. */
export function isPurchasable(tile: { kind: string; ownerId: string | null }): boolean {
  return tile.kind === 'plot' && tile.ownerId === null;
}

export function recomputeNetWorth(state: GameState): void {
  // Net değer adımı arsa ve bina değiştirmiyor: portföydeki her hisse
  // fiyatı aynı defter taramasını paylaşsın (Tur 21 hız düzeltmesi).
  withBuildingIndex(state, () => netWorthStep(state));
}

/**
 * Net değer formülü: kasa + arsa + bina defteri − borç + portföy + hazinedeki
 * kendi hissesinin bedeli (Tur 116) + büyük işlerin defteri (Tur 133), kurucu payıyla. Günlük adım ve
 * `netWorthNow` aynı formülü kullanıyor.
 */
function worthOf(state: GameState, company: GameState['companies'][string], assets: number): number {
  return (company.cash + assets - company.debt + portfolioValue(state, company.id) + treasuryBook(company) + worksBook(company)) * ownerFraction(company);
}

/**
 * Yoldaki mal (Tur 77): bu şehre gelen hatların seferleri, malın bedeliyle.
 * Varış şehrinin varlığı — bedeli ödendi, havuza henüz girmedi; nakliye gider.
 */
export function inTransitValue(state: GameState): number {
  let value = 0;
  for (const shipment of state.trade?.inbound ?? []) value += shipment.units * shipment.unitPrice;
  return value;
}

/**
 * Bir şirketin ŞU ANKİ net değeri, kayda yazmadan: kayıtlı değeri ve net
 * değer geçmişini değiştirmiyor. Gün arasında (komuttan sonra) güncel
 * değere bakmak için; kayıtlı değeri ertesi günün rakip kararları okuyor,
 * o değişmemeli (Codex #63).
 */
export function netWorthNow(state: GameState, companyId: string): number {
  const company = state.companies[companyId];
  if (!company) return 0;
  let assets = 0;
  for (const tile of state.map.tiles) if (tile.ownerId === companyId) assets += tile.landValue;
  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== companyId) continue;
    const def = BUILDING_BY_ID[building.defId];
    if (def) assets += def.cost * BUILDING_BOOK_RATIO;
  }
  if (companyId === state.playerCompanyId) assets += inTransitValue(state);
  return worthOf(state, company, assets);
}

function netWorthStep(state: GameState): void {
  const assets: Record<string, number> = {};
  for (const id of Object.keys(state.companies)) assets[id] = 0;

  for (const tile of state.map.tiles) {
    if (tile.ownerId && assets[tile.ownerId] !== undefined) {
      assets[tile.ownerId]! += tile.landValue;
    }
  }

  for (const building of Object.values(state.buildings)) {
    const def = BUILDING_BY_ID[building.defId];
    if (!def) continue;
    if (assets[building.companyId] !== undefined) {
      assets[building.companyId]! += def.cost * BUILDING_BOOK_RATIO;
    }
  }
  if (state.trade && assets[state.playerCompanyId] !== undefined) assets[state.playerCompanyId]! += inTransitValue(state);

  for (const company of Object.values(state.companies)) {
    // Portföy değeri de net değere girer: başka bir şirketin %20'sine
    // sahipsen onun büyümesi seni de büyütür. Hiç hisse almamış şirkette
    // `portfolioValue` sıfır döner ve formül Tur 3'teki haline birebir
    // indirgenir — denge kimliği bu sayede korunuyor.
    //
    // Sermaye artırımı yapmış şirkette değerin yatırımcı payı düşer
    // (Tur 19): net değer, şirketin KURUCUYA düşen kısmı.
    company.netWorth = worthOf(state, company, assets[company.id] ?? 0);
    company.netWorthHistory.push(Math.round(company.netWorth));
    if (company.netWorthHistory.length > 120) company.netWorthHistory.shift();
  }
}
