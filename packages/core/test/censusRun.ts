/**
 * İçerik sayımı (Tur 91) — oyunun içeriğinden ne oynanıyor.
 *
 * `bench` bir termometre, bu da öyle: geçip kalmayı değil sayıyı
 * raporluyor. Soru Faz 10'un sorusu: yeni içerik nereye? Beş yol vekili
 * (Tur 61, `pathStrategy`) her şehirde zafere kadar oynuyor; sonunda:
 *
 *   - hangi binalar kuruldu, hangileri hiçbir vekilde kurulmadı;
 *   - kâr hangi kaynaktan (perakende, kira, enerji, nakliye);
 *   - tüketici kategorilerinin payı (mağaza sayısıyla);
 *   - geç oyunun tekrarı: koşunun son üçte birinde kurulan binaların kaçı
 *     daha önce kurulmuş türlerden, kaç yeni tür geldi ve hangileri (Tur 104).
 *
 * Sayım vekilin ne kurduğunu söylüyor, oyunun ne önerdiğini değil: temel
 * vekil hastane, otel ve proje kurmuyor. Menüye uyan oyuncu ve kararın
 * ağırlığı `pnpm late`'te (Tur 131).
 *
 * Çalıştırma: `pnpm census` (yaklaşık iki dakika); giriş `census.ts`.
 */
import { BUILDINGS, BUILDING_BY_ID, CATEGORIES } from '@capital/content';
import { GameEngine, createNewGame } from '../src/index';
import type { GameState } from '../src/types';
import { pathStrategy, type PathProxy } from './proxy';

export const SEEDS = [1, 7, 42];
export const PATHS: PathProxy[] = ['retail', 'takeover', 'realestate', 'tourism', 'health', 'energy', 'freight'];
export const MAX_DAYS = 1400;

export interface Run {
  path: PathProxy;
  seed: number;
  day: number;
  won: boolean;
  /** Oyuncunun kurduğu binalar (türüne göre); devralınanlar ve günün içinde gelenler hariç. */
  built: Map<string, number>;
  /** Koşunun son üçte birinde kurulanlar: tekrar eden tür ve yeni tür sayısı. */
  late: { total: number; repeat: number; newTypes: number; /** İlk kez geç oyunda kurulan türler (Tur 104). */ types: string[] };
  sources: Record<string, number>;
}

export function play(path: PathProxy, seed: number, maxDays = MAX_DAYS): Run {
  const engine = new GameEngine(createNewGame({ seed, companyName: 'Sayım AŞ' }));
  const state: GameState = engine.getState();
  const me = state.playerCompanyId;
  const firstSeen = new Map<string, number>();
  const builtAt: Array<{ defId: string; day: number }> = [];
  const known = new Set(Object.keys(state.buildings));
  for (let day = 1; day <= maxDays && !state.victory && !state.gameOver; day++) {
    pathStrategy(engine, path);
    // Oyuncunun kurdukları vekilin komutlarıyla, günden önce. Günün içinde
    // gelen yeni kimlikler (rakibin kurduğu, devralmayla oyuncuya geçen)
    // oyuncunun kurduğu değil (Bugbot #121).
    for (const [id, building] of Object.entries(state.buildings)) {
      if (known.has(id)) continue;
      known.add(id);
      if (building.companyId !== me) continue;
      builtAt.push({ defId: building.defId, day: state.time.day });
      if (!firstSeen.has(building.defId)) firstSeen.set(building.defId, state.time.day);
    }
    engine.runDay();
    for (const id of Object.keys(state.buildings)) known.add(id);
  }
  const end = state.time.day;
  const lateFrom = Math.floor((end * 2) / 3);
  const late = builtAt.filter((entry) => entry.day >= lateFrom);
  const built = new Map<string, number>();
  for (const entry of builtAt) built.set(entry.defId, (built.get(entry.defId) ?? 0) + 1);
  const lateTypes = [...new Set(late.filter((entry) => (firstSeen.get(entry.defId) ?? 0) >= lateFrom).map((entry) => entry.defId))].sort();
  return {
    path,
    seed,
    day: end,
    won: Boolean(state.victory) && !state.gameOver,
    built,
    late: {
      total: late.length,
      repeat: late.filter((entry) => (firstSeen.get(entry.defId) ?? Infinity) < lateFrom).length,
      newTypes: lateTypes.length,
      types: lateTypes,
    },
    sources: { ...(state.sources ?? {}) },
  };
}

const pct = (value: number, total: number): string => (total > 0 ? `%${Math.round((value / total) * 100)}` : '—');
const head = (title: string): void => console.log(`\n\x1b[1m${title}\x1b[0m`);

export function census(seeds = SEEDS, paths = PATHS): Run[] {
  const runs: Run[] = [];
  for (const path of paths) for (const seed of seeds) runs.push(play(path, seed));
  return runs;
}

export function report(runs: Run[]): void {
  head(`Koşular (${runs.length}: ${PATHS.length} yol × ${SEEDS.length} şehir, en çok ${MAX_DAYS} gün)`);
  for (const path of PATHS) {
    const mine = runs.filter((run) => run.path === path);
    const days = mine.map((run) => (run.won ? `${run.day}` : `${run.day}✗`)).join(' · ');
    const total = (run: Run) => [...run.built.values()].reduce((sum, count) => sum + count, 0);
    console.log(`  ${path.padEnd(11)} zafer günü ${days}   kurulan bina ${mine.map(total).join(' · ')}`);
  }

  head('Kârın kaynağı (bütün koşuların toplamı)');
  const sources: Record<string, number> = {};
  for (const run of runs) for (const [source, value] of Object.entries(run.sources)) sources[source] = (sources[source] ?? 0) + value;
  const sourceTotal = Object.values(sources).reduce((sum, value) => sum + Math.max(0, value), 0);
  for (const [source, value] of Object.entries(sources).sort((a, b) => b[1] - a[1])) console.log(`  ${source.padEnd(11)} ${pct(Math.max(0, value), sourceTotal)}`);

  head('Binalar: kaç koşuda ve toplam kaç kez kuruldu (rol sırasıyla)');
  const roles = [...new Set(BUILDINGS.map((def) => def.role))];
  const never: string[] = [];
  for (const role of roles) {
    const defs = BUILDINGS.filter((def) => def.role === role);
    const cells = defs.map((def) => {
      const inRuns = runs.filter((run) => (run.built.get(def.id) ?? 0) > 0).length;
      const count = runs.reduce((sum, run) => sum + (run.built.get(def.id) ?? 0), 0);
      if (inRuns === 0) never.push(`${def.id} (${role})`);
      return `${def.id} ${inRuns}/${runs.length}·${count}`;
    });
    console.log(`  ${role.padEnd(10)} ${cells.join('  ')}`);
  }
  console.log(`  hiç kurulmayan: ${never.length ? never.join(', ') : 'yok'}`);

  head('Tüketici kategorileri: mağaza sayısının payı (outlet)');
  const outlets: Record<string, number> = {};
  for (const run of runs) {
    for (const [defId, count] of run.built) {
      const def = BUILDING_BY_ID[defId];
      if (def?.role === 'outlet') outlets[def.category] = (outlets[def.category] ?? 0) + count;
    }
  }
  const outletTotal = Object.values(outlets).reduce((sum, value) => sum + value, 0);
  for (const category of Object.values(CATEGORIES)) console.log(`  ${category.id.padEnd(12)} ${pct(outlets[category.id] ?? 0, outletTotal)}`);

  head('Geç oyunun tekrarı (koşunun son üçte biri)');
  for (const path of PATHS) {
    const mine = runs.filter((run) => run.path === path);
    const total = mine.reduce((sum, run) => sum + run.late.total, 0);
    const repeat = mine.reduce((sum, run) => sum + run.late.repeat, 0);
    const fresh = mine.map((run) => run.late.newTypes).join(' · ');
    console.log(`  ${path.padEnd(11)} kurulan ${total}, daha önce kurulmuş türden ${pct(repeat, total)}; yeni tür ${fresh}`);
  }
  // Hangi türler geç oyunda ilk kez kuruluyor (Tur 104): koşu sayısıyla.
  const lateTypes = new Map<string, number>();
  for (const run of runs) for (const defId of run.late.types) lateTypes.set(defId, (lateTypes.get(defId) ?? 0) + 1);
  const listed = [...lateTypes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([defId, count]) => `${defId} ${count}`);
  console.log(`  geç oyunda ilk kez kurulan (koşu): ${listed.length ? listed.join(' · ') : 'yok'}`);
}
