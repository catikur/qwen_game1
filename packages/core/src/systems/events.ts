import { CONSUMER_CATEGORIES, ERAS, ERA_BY_ID, EVENTS, EVENT_BY_ID, SECTOR_EVENTS } from '@capital/content';
import type { CategoryId } from '@capital/content';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { createRng, nextFloat, pickWeighted } from '../rng';
import { pushNews } from '../news';
import type { GameState } from '../types';
import { activeCrisis, untreatedShare } from './economy';
import { activeFad, livingDemand, livingEnabled } from './living';
import { projectDistrictDemand } from './projects';

export interface EventModifiers {
  demand: Record<CategoryId, number>;
  /** Sadece belirli arketipe uygulanan çarpanlar. */
  archetypeDemand: Array<{ archetype: string; multipliers: Partial<Record<CategoryId, number>> }>;
  /** Sadece belirli bölgeye uygulanan çarpanlar (şehir projeleri, Tur 37d). */
  districtDemand: Array<{ districtId: number; multipliers: Partial<Record<CategoryId, number>> }>;
  /** Ürün → spot fiyat çarpanı. Zinciri olan oyuncu bundan etkilenmez. */
  goodPrice: Record<string, number>;
  costMultiplier: number;
  landValueDrift: number;
}

/**
 * Aktif olayların birleşik etkisi.
 *
 * Hem pazar hem tedarik adımı bunu okur; olayların nereye dokunduğu tek
 * yerde toplansın diye olay sisteminde durur.
 */
export function collectEventModifiers(state: GameState): EventModifiers {
  const demand = {} as Record<CategoryId, number>;

  const mods: EventModifiers = {
    demand,
    archetypeDemand: [],
    // Bitmiş şehir projeleri (Tur 37d): bölgeye ve komşulara kalıcı talep.
    districtDemand: projectDistrictDemand(state),
    goodPrice: {},
    costMultiplier: 1,
    landValueDrift: 0,
  };

  /*
   * Dönem, olaylarla AYNI boru hattından geçer: ikisi de birer çarpan
   * kaynağı ve pazarın tek bir "birleşik etki" görmesi gerekiyor. Ayrı
   * bir uygulama noktası, "dönem × olay hangi sırayla çarpılır" gibi
   * cevabı olmayan bir soru doğururdu.
   */
  const sources: Array<{ defId: string }> = [...state.activeEvents];
  if (state.era) sources.push({ defId: state.era.defId });

  for (const active of sources) {
    const def = EVENT_BY_ID[active.defId] ?? ERA_BY_ID[active.defId];
    if (!def) continue;

    if (def.effects.costMultiplier) mods.costMultiplier *= def.effects.costMultiplier;
    if (def.effects.landValueDrift) mods.landValueDrift += def.effects.landValueDrift;

    if (def.effects.goodPriceMultiplier) {
      for (const [goodId, mult] of Object.entries(def.effects.goodPriceMultiplier)) {
        mods.goodPrice[goodId] = (mods.goodPrice[goodId] ?? 1) * mult;
      }
    }

    if (def.effects.demandMultiplier) {
      if (def.effects.districtArchetype) {
        mods.archetypeDemand.push({
          archetype: def.effects.districtArchetype,
          multipliers: def.effects.demandMultiplier,
        });
      } else {
        for (const [cat, mult] of Object.entries(def.effects.demandMultiplier)) {
          const key = cat as CategoryId;
          mods.demand[key] = (mods.demand[key] ?? 1) * (mult as number);
        }
      }
    }
  }

  // Canlı pazar (Tur 37d): eğilim × mevsim × moda, aynı boru hattından.
  if (livingEnabled(state)) {
    const fad = activeFad(state);
    for (const category of CONSUMER_CATEGORIES) {
      mods.demand[category] = (mods.demand[category] ?? 1) * livingDemand(state, category, fad);
    }
  }

  // Kriz (Tur 37a) aynı boru hattından: bütün kategorilere talep çarpanı ve arsa kayması.
  const crisis = activeCrisis(state);
  if (crisis) {
    if (crisis.effects.demand !== undefined) {
      for (const category of CONSUMER_CATEGORIES) mods.demand[category] = (mods.demand[category] ?? 1) * crisis.effects.demand;
    }
    if (crisis.effects.landValueDrift) mods.landValueDrift += crisis.effects.landValueDrift;
    // Salgın (Tur 102): kategori başına çarpan; kaybın bir kısmı şehrin sağlığına bağlı.
    const { categoryDemand, untreatedLoss } = crisis.effects;
    if (categoryDemand || untreatedLoss) {
      const untreated = untreatedLoss ? untreatedShare(state) : 0;
      for (const category of CONSUMER_CATEGORIES) {
        const multiplier = (categoryDemand?.[category] ?? 1) * (1 - (untreatedLoss?.[category] ?? 0) * untreated);
        if (multiplier !== 1) mods.demand[category] = (mods.demand[category] ?? 1) * multiplier;
      }
    }
  }

  return mods;
}

const MAX_CONCURRENT = 2;
/** Günlük olay tetikleme olasılığı. */
const DAILY_CHANCE = 0.035;
/** İlk olay bu günden önce çıkmaz — oyuncu önce oturmalı. */
const GRACE_DAYS = 12;

export function runEventTick(state: GameState): void {
  // Süresi dolanları kapat.
  for (let i = state.activeEvents.length - 1; i >= 0; i--) {
    const active = state.activeEvents[i]!;
    active.remainingDays -= 1;
    if (active.remainingDays > 0) continue;

    const def = EVENT_BY_ID[active.defId];
    state.activeEvents.splice(i, 1);
    if (def) pushNews(state, 'neutral', tc('core.events.endedTitle', { title: def.title }), tc('core.events.endedBody'));
  }

  if (!state.flags.randomEvents) return;
  if (state.time.day < GRACE_DAYS) return;
  scheduleCityEvent(state);
  scheduleSectorEvent(state);
}

const CITY_IDS = new Set(EVENTS.map((e) => e.id));
const SECTOR_IDS = new Set(SECTOR_EVENTS.map((e) => e.id));

function activeIn(state: GameState, ids: Set<string>): number {
  let count = 0;
  for (const active of state.activeEvents) if (ids.has(active.defId)) count++;
  return count;
}

/** Şehir takvimi: büyük ekonomik olaylar. Tur 27'den önceki takvimin birebir aynısı. */
function scheduleCityEvent(state: GameState): void {
  // Sınır yalnızca şehir olaylarını sayıyor: sektör olayı açıkken şehrin
  // krizi ertelenseydi kriz takvimi yine kayardı (Tur 27).
  if (activeIn(state, CITY_IDS) >= MAX_CONCURRENT) return;

  /*
   * OLAY TAKVİMİ DE DIŞSAL — dönemlerle aynı ilke, sonuna kadar.
   *
   * Olaylar paylaşılan rng'den zamanlanırken, aynı tohumla açılan iki
   * koşu farklı kararlar verdiği anda farklı GÜNLERDE farklı krizler
   * yaşıyordu. Zincir A/B'si bunun ilk kurbanıydı: dönemler dışsal zara
   * alındıktan sonra bile tohum 1'de kollardan biri kuyruk penceresinde
   * fazladan bir kriz yiyor ve kıyas devriliyordu (2/3, −%11'lik sapma).
   *
   * "Çip Krizi" kimin ne kurduğuna bakmaz. Aynı tohum aynı fırtına
   * takvimini vermeli — böylece eşli deneylerde tek fark gerçekten
   * verilen KARAR oluyor, şansın o kolda nasıl aktığı değil.
   */
  const dice = createRng((state.meta.seed ^ (state.time.day * 918273645)) >>> 0);
  if (nextFloat(dice) > DAILY_CHANCE) return;

  const available = EVENTS.filter((e) => !state.activeEvents.some((a) => a.defId === e.id));
  if (available.length === 0) return;

  const def = pickWeighted(dice, available, (e) => e.weight);
  state.activeEvents.push({
    defId: def.id,
    startedDay: state.time.day,
    remainingDays: def.durationDays,
  });
  pushNews(state, def.tone, def.title, def.body);
}

/** Sektör takviminde aynı anda en fazla bu kadar olay. */
const SECTOR_MAX_CONCURRENT = 1;
/** Sektör olayının günlük olasılığı (ortalama ~15 gün sürüyor; 900 günde ~16 olay, günlerin ~%29unda biri açık). */
const SECTOR_DAILY_CHANCE = 0.025;

/**
 * Sektör takvimi (Tur 27): kategoriye ya da bölge türüne dokunan kısa
 * haberler. Kendi zarı var — şehir takviminin zarını paylaşsaydı her
 * sektör olayı bir şehir olayının yerini alırdı. Aynı ilke: zar tohumdan
 * ve günden, kimin ne kurduğundan bağımsız.
 */
function scheduleSectorEvent(state: GameState): void {
  if (activeIn(state, SECTOR_IDS) >= SECTOR_MAX_CONCURRENT) return;
  const dice = createRng(((state.meta.seed ^ 0x5bd1e995) ^ Math.imul(state.time.day, 2654435761)) >>> 0);
  if (nextFloat(dice) > SECTOR_DAILY_CHANCE) return;

  const available = SECTOR_EVENTS.filter((e) => !state.activeEvents.some((a) => a.defId === e.id));
  if (available.length === 0) return;

  const def = pickWeighted(dice, available, (e) => e.weight);
  state.activeEvents.push({
    defId: def.id,
    startedDay: state.time.day,
    remainingDays: def.durationDays,
  });
  pushNews(state, def.tone, def.title, def.body);
}

/** İlk dönem bu günden önce başlamaz — erken oyun nötr zeminde otursun. */
const ERA_START_DAY = 60;

/** Kapanış uyarısının verildiği kalan gün sayısı. */
const ERA_CLOSING_NOTICE_DAYS = 20;

/**
 * Dönem zamanlayıcısı.
 *
 * Olay zamanlayıcısından iki farkı var ve ikisi de bilinçli:
 *
 * - RASTGELE DEĞİL SIRALI ÇALIŞIR: her zaman tam bir dönem aktiftir,
 *   biten dönemin yerine hemen yenisi gelir. Şehrin iklimsiz bir günü
 *   olmaz — "dönemsiz aralık" diye bir üçüncü durum, hem dengeyi hem
 *   anlatımı bulanıklaştırırdı.
 *
 * - AYNI DÖNEM ÜST ÜSTE GELMEZ: mevsimlerin işi değişim; iki kez üst
 *   üste gelen İstikrar, hiç gelmemiş gibi hissettirir.
 *
 * Kapanmadan 20 gün önce haber düşer: dönem sonu bir plan penceresi —
 * "enflasyon bitiyor, zincire yatırmayı bekle" gibi kararların yeri.
 */
/**
 * Dönem seçimi PAYLAŞILAN rng'den DEĞİL, tohum+güne bağlı yerel bir
 * zardan yapılır — iklim dışsaldır.
 *
 * İlk sürüm `state.rng` kullanıyordu ve zincir A/B deneyini bozdu: aynı
 * tohumla açılan iki kol, farklı kararlar verdikçe rng akışları ayrışıyor
 * ve İKLİMLERİ de ayrışıyordu — biri kuyruk penceresini Genişleme'de,
 * öteki Sıkılaşma'da ölçüyordu. 60 günlük kâr kıyası ±%10'luk mevsim
 * farkının altında kayboldu (3/3 tohum → 1/3'e düştü).
 *
 * Hava durumu şirket kararlarına bağlı olmamalı; aynı tohum aynı iklim
 * takvimini vermeli — kim ne kurarsa kursun.
 */
function pickEra(state: GameState, excludeId: string | null): (typeof ERAS)[number] {
  const dice = createRng((state.meta.seed ^ (state.time.day * 2654435761)) >>> 0);
  const candidates = excludeId ? ERAS.filter((e) => e.id !== excludeId) : ERAS;
  return pickWeighted(dice, candidates, (e) => e.weight);
}

export function runEraTick(state: GameState): void {
  // `=== false` bilinçli: alan yoksa (eski kayıt) dönemler AÇIK.
  if (state.flags.eras === false) return;

  if (!state.era) {
    if (state.time.day < ERA_START_DAY) return;
    const def = pickEra(state, null);
    state.era = { defId: def.id, startedDay: state.time.day, remainingDays: def.durationDays };
    pushNews(state, def.tone, def.title, def.body);
    return;
  }

  state.era.remainingDays -= 1;

  if (state.era.remainingDays === ERA_CLOSING_NOTICE_DAYS) {
    const def = ERA_BY_ID[state.era.defId];
    if (def) {
      pushNews(
        state,
        'neutral',
        tc('core.events.eraClosingTitle', { title: def.title }),
        tc('core.events.eraClosingBody', { days: ERA_CLOSING_NOTICE_DAYS }),
      );
    }
    return;
  }

  if (state.era.remainingDays > 0) return;

  const def = pickEra(state, state.era.defId);
  state.era = { defId: def.id, startedDay: state.time.day, remainingDays: def.durationDays };
  pushNews(state, def.tone, def.title, def.body);
}

