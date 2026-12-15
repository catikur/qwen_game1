/**
 * Ölü binaların teşhisi (Tur 96) — `pnpm census`'ın "hiç kurulmayan"
 * satırının nedeni.
 *
 * `census` hangi binanın kurulmadığını sayıyor; bu araç nedenini:
 *
 *   - Zincir: zincirli her tüketici malı için kaç mağaza onu rafında
 *     tutuyor, zincir kartı günde kaç birim görüyor, önerdiği hamle
 *     (bina, geri ödeme, "erken" ya da "ertelendi") ya da hamle yoksa
 *     gerekçesi. Perakende vekili 200, 400 ve 600. günde.
 *   - Destek binaları ve kiralıklar: açık ve imarın izin verdiği bölgeler
 *     arasında en iyi tahmini (dolaylı binada katkı) ve aynı bölgede
 *     yapı menüsünün en iyi seçimi.
 *   - Dolaylı binanın tahmini gerçek mi: oyunun kontrollü projeksiyonu
 *     (`projectBuilding`), iki kopya, rakipler donuk; günlük kâr farkı.
 *
 * Termometre: geçip kalmıyor, sayıyı söylüyor. Çalıştırma: `pnpm deadweight`.
 */
import { BUILDING_BY_ID, GOODS } from '@capital/content';
import { GameEngine, chainCards, createNewGame, isDistrictOpen, projectBuilding, rankedBuildOptions } from '../src/index';
import type { GameState } from '../src/types';
import { pathStrategy } from './proxy';

/** Zincirli tüketici malları: hammadde → ara mal → raf. */
export const CHAIN_GOODS = GOODS.filter((good) => good.tier === 'consumer' && good.inputGoodId).map((good) => good.id);

/** Kiralık ve destek binaları: önerideki yerleri. */
export const SUPPORT_BUILDINGS = ['warehouse', 'research_center', 'marketing_office', 'residence', 'apartment', 'housing_estate', 'office_tower'];

export interface ChainRow {
  goodId: string;
  /** Malı rafında tutan oyuncu mağazası. */
  stocked: number;
  /** Zincir kartının günlük birimi (kart yoksa 0). */
  units: number;
  /** Önerilen hamle ya da yoksa gerekçe. */
  move: { defId: string; paybackDays: number; premature: boolean; deferred: boolean } | null;
  blocked: string | null;
}

/** Oyuncunun zincir kartları, zincirli her mal için (kartı olmayan mal da satırda). */
export function chainDiagnosis(state: GameState): ChainRow[] {
  const me = state.playerCompanyId;
  const stocked = new Map<string, number>();
  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== me || BUILDING_BY_ID[building.defId]?.role !== 'outlet') continue;
    for (const goodId of building.stocked ?? []) stocked.set(goodId, (stocked.get(goodId) ?? 0) + 1);
  }
  const cards = new Map(chainCards(state, me).map((card) => [card.goodId, card]));
  return CHAIN_GOODS.map((goodId) => {
    const card = cards.get(goodId);
    const move = card?.move;
    return {
      goodId,
      stocked: stocked.get(goodId) ?? 0,
      units: card?.unitsPerDay ?? 0,
      move: move ? { defId: move.defId, paybackDays: move.paybackDays, premature: Boolean(move.premature), deferred: Boolean(move.deferred) } : null,
      blocked: card?.blocked ?? null,
    };
  });
}

export interface SupportRow {
  defId: string;
  /** En iyi tahminin bölgesi (arketip); yoksa kilitli ya da imar yok. */
  archetype: string | null;
  /** Doğrudan binada günlük kâr, dolaylıda katkı. */
  daily: number;
  paybackDays: number;
  /** Aynı bölgede yapı menüsünün en iyi seçimi ve günlük kârı. */
  bestPick: { defId: string; daily: number } | null;
}

/** Destek binaları ve kiralıklar: açık, imarı tutan bölgelerin en iyi tahmini. */
export function supportDiagnosis(state: GameState, defIds: readonly string[] = SUPPORT_BUILDINGS): SupportRow[] {
  const rows = new Map<string, SupportRow>(defIds.map((defId) => [defId, { defId, archetype: null, daily: -Infinity, paybackDays: Infinity, bestPick: null }]));
  for (const district of state.districts) {
    if (!isDistrictOpen(state, district.id)) continue;
    const ranked = rankedBuildOptions(state, district.id);
    const best = ranked.find((row) => row.bestPick);
    for (const option of ranked) {
      const row = rows.get(option.def.id);
      if (!row || !option.unlocked || option.zoning) continue;
      const direct = option.estimate?.direct ?? false;
      const daily = direct ? option.estimate!.dailyProfit : (option.indirect?.dailyProfit ?? -Infinity);
      const paybackDays = direct ? option.estimate!.paybackDays : (option.indirect?.paybackDays ?? Infinity);
      if (daily <= row.daily) continue;
      row.archetype = district.archetype;
      row.daily = daily;
      row.paybackDays = paybackDays;
      row.bestPick = best ? { defId: best.def.id, daily: best.estimate?.dailyProfit ?? 0 } : null;
    }
  }
  return [...rows.values()];
}

export interface Trial {
  defId: string;
  archetype: string;
  /** Denemenin parseli (tahminin en yüksek olduğu bölgede boş parsel). */
  tileId: number;
  /** Denemenin süresi: istenen gün, ama en az ısınma artı 10 gün (Bugbot #126). */
  days: number;
  /** Yapı menüsünün tahmini (günlük katkı). */
  estimate: number;
  /** Projeksiyonun son 10 gününde günlük kâr farkı (binanın gideri ve ücreti düşülmüş). */
  real: number;
}

/**
 * Dolaylı binanın tahmini gerçek mi: tahmini en yüksek bölgenin bir boş
 * parselinde oyunun kendi kontrollü projeksiyonu (`projectBuilding`):
 * şehrin iki kopyası `days` gün yaşıyor, birinde bina kurulu. Rakiplerin
 * yeni hamlesi, parsel ihalesi, kart, balon ve görev iki kolda da donuk;
 * parsel iki kolda da oyuncunun, nakit eşit. Fark yalnız binanın kendisi
 * (Codex #126: serbest kopyalarda rakipler başka yere kurup farka giriyordu).
 */
export function indirectTrial(state: GameState, defId: string, days: number): Trial | null {
  let best: { districtId: number; tileId: number; estimate: number; ramp: number } | null = null;
  for (const district of state.districts) {
    if (!isDistrictOpen(state, district.id)) continue;
    const tile = state.map.tiles.find((t) => t.districtId === district.id && t.kind === 'plot' && !t.ownerId && !t.buildingId && !t.structureId);
    if (!tile) continue;
    const row = rankedBuildOptions(state, district.id, tile.id).find((option) => option.def.id === defId);
    if (!row || row.zoning || !row.unlocked || !row.indirect) continue;
    if (!best || row.indirect.dailyProfit > best.estimate) {
      best = { districtId: district.id, tileId: tile.id, estimate: row.indirect.dailyProfit, ramp: row.indirect.rampDays };
    }
  }
  if (!best) return null;
  // Tahmin oturmuş katkıyı söylüyor: araştırma ~92, pazarlama ~66 günde
  // oturuyor. Son 10 gün ısınmanın dışında kalsın (Bugbot #126).
  const window = Math.max(days, Math.ceil(best.ramp) + 10);
  const projection = projectBuilding(state, state.playerCompanyId, defId, best.tileId, window);
  if (!projection) return null;
  return { defId, archetype: state.districts[best.districtId]!.archetype, tileId: best.tileId, days: window, estimate: best.estimate, real: projection.finalProfit };
}

export const SEEDS = [1, 7, 42];
export const CHECKPOINTS = [200, 400, 600];

export interface Snapshot {
  seed: number;
  day: number;
  chain: ChainRow[];
  support: SupportRow[];
  trials: Trial[];
}

/** Perakende vekili zafere kadar; denetim günlerinde teşhis (denemeler yalnız 400. günde). */
export function deadweight(seeds = SEEDS, checkpoints = CHECKPOINTS, trialDays = 60): Snapshot[] {
  const out: Snapshot[] = [];
  for (const seed of seeds) {
    const engine = new GameEngine(createNewGame({ seed, companyName: 'Teşhis AŞ' }));
    const state = engine.getState();
    const last = Math.max(...checkpoints);
    for (let day = 1; day <= last && !state.victory && !state.gameOver; day++) {
      pathStrategy(engine, 'retail');
      engine.runDay();
      if (!checkpoints.includes(day)) continue;
      const trials = day === 400 ? ['warehouse', 'research_center', 'marketing_office'].map((defId) => indirectTrial(state, defId, trialDays)).filter((t): t is Trial => t !== null) : [];
      out.push({ seed, day, chain: chainDiagnosis(state), support: supportDiagnosis(state), trials });
    }
  }
  return out;
}

const round = (value: number): string => (Number.isFinite(value) ? `${Math.round(value)}` : '—');

export function report(snapshots: Snapshot[]): void {
  console.log('\n\x1b[1mZincir: raf, kartın birimi, önerilen hamle (perakende vekili)\x1b[0m');
  for (const snap of snapshots) {
    console.log(`  tohum ${snap.seed}, gün ${snap.day}`);
    for (const row of snap.chain) {
      const move = row.move
        ? `${row.move.defId} · geri ödeme ${round(row.move.paybackDays)}${row.move.premature ? ' · erken' : ''}${row.move.deferred ? ' · ertelendi' : ''}`
        : `hamle yok${row.blocked ? `: ${row.blocked}` : ''}`;
      console.log(`    ${row.goodId.padEnd(17)} raf ${String(row.stocked).padStart(3)} · ${round(row.units).padStart(6)} birim/gün · ${move}`);
    }
  }
  console.log('\n\x1b[1mDestek binaları ve kiralıklar: en iyi tahmin ve bölgenin en iyi seçimi\x1b[0m');
  for (const snap of snapshots) {
    console.log(`  tohum ${snap.seed}, gün ${snap.day}`);
    for (const row of snap.support) {
      const where = row.archetype ? `${row.archetype}: ${round(row.daily)}/gün, geri ödeme ${round(row.paybackDays)}` : 'kilitli ya da imar yok';
      console.log(`    ${row.defId.padEnd(17)} ${where}${row.bestPick ? ` · en iyi seçim ${row.bestPick.defId} ${round(row.bestPick.daily)}/gün` : ''}`);
    }
  }
  console.log('\n\x1b[1mDolaylı binanın tahmini ve gerçek etkisi (400. gün, projeksiyon: iki kopya, rakipler donuk)\x1b[0m');
  for (const snap of snapshots) {
    for (const trial of snap.trials) console.log(`  tohum ${snap.seed} · ${trial.defId.padEnd(17)} ${trial.archetype}: tahmin ${round(trial.estimate)}/gün · gerçek ${round(trial.real)}/gün (${trial.days} gün)`);
  }
}
