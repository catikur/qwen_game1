import { ACHIEVEMENTS } from '@capital/content';
import type { AchievementDef } from '@capital/content';
import { achievementStatuses, careerTotals, isRunScoped, runFacts, runKeyOf, runPaths, runValue, victoryCeos } from '@capital/core';
import type { AchievementStatus, CareerInput, CareerTotals, GameState, RunFacts, RunWin } from '@capital/core';
import { bestStars } from './scenarioBest';

/**
 * Kariyer deposu (Tur 41): koşuların özeti ve açılan rozetler, bu cihazda.
 *
 * Kullanıcı "cihazda saklanır, lig dokunulmaz"ı seçti. Rozet kuralları
 * çekirdekte (`packages/core/src/career.ts`); burada koşular arası hafıza
 * var. Aynı koşu yeniden görülünce sayaçlar ve değer en yükseğinde
 * kalıyor: eski bir kayıttan dönmek kazanılmışı geri almıyor. Açılan rozet
 * kalıcı; açıldığı an, koşu ve gün saklanıyor.
 *
 * Depo kapalıysa (gizli sekme) her şey oturum boyunca bellekte.
 */
const STORAGE_KEY = 'capitalforge.career.v1';
/** Saklanan koşu sayısı; eskiler toplamlara katlanıyor. */
export const MAX_CAREER_RUNS = 100;
/**
 * Arşivde bütün özetiyle tutulan budanmış koşu sayısı (Codex #70): depo
 * sınırlı kalsın. Daha eskisi yalnız toplamlarda ve koşu rozetlerinin en
 * iyisinde kalıyor.
 */
export const MAX_FOLDED_RUNS = 200;
/** Olaysız günlerde depoya en sık yazma aralığı. */
const WRITE_EVERY_MS = 10_000;

export interface CareerRun extends RunFacts {
  firstSeenIso: string;
  lastSeenIso: string;
}

export interface UnlockRecord {
  at: string;
  runKey?: string;
  companyName?: string;
  day?: number;
}

/** Budanan koşulardan kalan: toplamlar, zafer CEO'ları ve özet sayılar. */
export interface CareerArchive {
  totals: Partial<CareerTotals>;
  victoryCeos: string[];
  /** Budanan koşuların zafer yolları (Tur 61); eski arşivde yok. */
  victoryPaths?: string[];
  runs: number;
  victories: number;
  bestWorth: number;
  /**
   * Budanan koşular, bütün özetleriyle (Codex #70): o koşunun kaydı yeniden
   * yüklenirse katkısı arşivden düşülüp koşu listeye geri dönüyor; yoksa yeni
   * koşu sanılıp iki kez sayılırdı. Geri gelen koşu budanmadan önceki
   * özetiyle birleşiyor: eski kayıt zaferi, devralmayı, halka arzı geri almıyor.
   */
  folded?: Record<string, CareerRun>;
  /**
   * `MAX_FOLDED_RUNS`ten eski koşuların koşu rozeti en iyileri (rozet
   * kimliği → değer): özet silinince ilerleme düşmesin. O koşunun kaydı
   * geri gelirse yeni koşu sayılıyor; sınırın bedeli bu.
   */
  best?: Record<string, number>;
}

interface CareerFile {
  version: 1;
  /** En son görülen başta. */
  runs: CareerRun[];
  unlocked: Record<string, UnlockRecord>;
  archived?: CareerArchive;
}

let memory: CareerFile = { version: 1, runs: [], unlocked: {} };
let loaded = false;
let lastWrite = 0;
let revision = 0;
const listeners = new Set<() => void>();

function read(): CareerFile {
  if (loaded) return memory;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<CareerFile>) : null;
    if (parsed && Array.isArray(parsed.runs) && parsed.unlocked && typeof parsed.unlocked === 'object') {
      memory = { version: 1, runs: parsed.runs, unlocked: parsed.unlocked, ...(parsed.archived ? { archived: parsed.archived } : {}) };
    }
  } catch {
    // Depo kapalı ya da bozuk: oturum boyunca bellekte.
  }
  return memory;
}

function commit(next: CareerFile, persist: boolean): void {
  memory = next;
  loaded = true;
  revision++;
  if (persist) {
    lastWrite = Date.now();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Kaydedilemedi: bellekteki kopya oturum boyunca geçerli.
    }
  }
  listeners.forEach((listener) => listener());
}

/** Depo değişince (koşu, rozet) haber; `useSyncExternalStore` için. */
export function subscribeCareer(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function careerRevision(): number {
  return revision;
}

/** Erken ilan edilip tam hedefe varan zafer (Tur 137) ilan günüyle tanınıyor: şehir iki kez kazanılmış görünmesin. */
function winKey(win: RunWin): string {
  return `${win.declaredDay ?? win.day}:${win.citySize}`;
}

/** Aynı koşunun iki görünümü: sayaçlar ve değer en yükseğinde, durum en yenisinden. */
export function mergeRun(previous: CareerRun | undefined, next: RunFacts, nowIso: string): CareerRun {
  if (!previous) return { ...next, firstSeenIso: nowIso, lastSeenIso: nowIso };
  const wins = new Map(previous.wins.map((win) => [winKey(win), win]));
  for (const win of next.wins) {
    // Tam zafere dönmüş ilan, o günden kalma eski kayıt açılınca geri alınmıyor.
    if (win.declared && wins.get(winKey(win))?.declaredDay !== undefined) continue;
    wins.set(winKey(win), win);
  }
  const counters = { ...next.counters };
  for (const key of Object.keys(counters) as (keyof typeof counters)[]) counters[key] = Math.max(counters[key], previous.counters[key] ?? 0);
  // Yollar zaferlerden bağımsız birleşiyor: aynı gün ve boyutta kazanan iki
  // şehrin zaferi tek kayda düşse de iki yol kalıyor (Tur 61, Codex #91).
  const paths = [...new Set([...runPaths(previous), ...runPaths(next)])];
  const stars = Math.max(previous.scenario?.stars ?? 0, next.scenario?.stars ?? 0);
  const outcome = previous.scenario?.outcome === 'won' || next.scenario?.outcome === 'won' ? 'won' : (next.scenario?.outcome ?? previous.scenario?.outcome);
  // Alınan miras (Tur 108) kalıcı: koşunun bir görünümünde varsa birleşende de.
  const legacy = Boolean(previous.scenario?.legacy || next.scenario?.legacy);
  return {
    ...next,
    worth: Math.max(previous.worth, next.worth),
    companyWorth: Math.max(previous.companyWorth ?? 0, next.companyWorth),
    cities: Math.max(previous.cities, next.cities),
    wins: [...wins.values()],
    ...(paths.length > 0 ? { paths } : {}),
    closedWins: Math.max(previous.closedWins, next.closedWins),
    holdingComplete: previous.holdingComplete || next.holdingComplete,
    monopoly: previous.monopoly || next.monopoly,
    acquisitions: Math.max(previous.acquisitions, next.acquisitions),
    ipo: previous.ipo || next.ipo,
    sponsored: Math.max(previous.sponsored, next.sponsored),
    bubbles: Math.max(previous.bubbles, next.bubbles),
    quests: Math.max(previous.quests, next.quests),
    counters,
    ...(previous.league === 'finished' ? { league: 'finished' as const } : {}),
    ...(next.scenario || previous.scenario ? { scenario: { ...(outcome ? { outcome } : {}), stars, ...(legacy ? { legacy: true } : {}) } } : {}),
    firstSeenIso: previous.firstSeenIso,
    lastSeenIso: nowIso,
  };
}

function isVictorious(run: RunFacts): boolean {
  return run.mode !== 'scenario' && run.wins.length + run.closedWins > 0;
}

/** Eski koşuyu toplamlara katlar: kariyer rozetleri ve özet sayılar budanınca düşmesin. */
function fold(archive: CareerArchive | undefined, run: CareerRun): CareerArchive {
  const base: CareerArchive = archive ?? { totals: {}, victoryCeos: [], runs: 0, victories: 0, bestWorth: 0 };
  const own = careerTotals({ runs: [run], scenarioStars: {} });
  const totals = { ...base.totals };
  for (const key of Object.keys(own) as (keyof CareerTotals)[]) totals[key] = (totals[key] ?? 0) + own[key];
  const ceos = new Set(base.victoryCeos);
  if (isVictorious(run) && run.ceoId) ceos.add(run.ceoId);
  const paths = new Set(base.victoryPaths ?? []);
  if (run.mode !== 'scenario') for (const path of runPaths(run)) paths.add(path);
  // Ekleme sırası korunuyor: ilk anahtar en eski budanan koşu.
  const folded = { ...base.folded, [run.key]: run };
  let best = base.best;
  for (const key of Object.keys(folded).slice(0, Math.max(0, Object.keys(folded).length - MAX_FOLDED_RUNS))) {
    best = withBest(best, folded[key]!);
    delete folded[key];
  }
  return {
    totals,
    victoryCeos: [...ceos],
    ...(paths.size > 0 ? { victoryPaths: [...paths] } : {}),
    runs: base.runs + 1,
    victories: base.victories + (isVictorious(run) ? 1 : 0),
    bestWorth: Math.max(base.bestWorth, run.mode === 'scenario' ? 0 : run.worth),
    folded,
    ...(best ? { best } : {}),
  };
}

/** Özeti silinen koşunun koşu rozeti değerleri en iyilere katılıyor. */
function withBest(best: Record<string, number> | undefined, run: RunFacts): Record<string, number> {
  const next = { ...best };
  for (const def of ACHIEVEMENTS) {
    if (!isRunScoped(def)) continue;
    const value = runValue(def, run);
    if (value > (next[def.id] ?? 0)) next[def.id] = value;
  }
  return next;
}

/**
 * Budanmış koşu geri geldi: katkısı arşivden düşülüyor. En yüksek değer ve
 * zafer CEO'ları ve yolları birleşim gibi davranıyor (aynı koşu iki kez artırmıyor),
 * onlara dokunulmuyor.
 */
function unfold(archive: CareerArchive, key: string): { archive: CareerArchive; run: CareerRun } | null {
  const run = archive.folded?.[key];
  if (!run) return null;
  // Katlarken eklenenin aynısı: aynı koşudan yeniden hesaplanıyor.
  const own = careerTotals({ runs: [run], scenarioStars: {} });
  const totals = { ...archive.totals };
  for (const name of Object.keys(own) as (keyof CareerTotals)[]) totals[name] = (totals[name] ?? 0) - own[name];
  const rest = { ...archive.folded };
  delete rest[key];
  return {
    archive: { ...archive, totals, runs: archive.runs - 1, victories: archive.victories - (isVictorious(run) ? 1 : 0), folded: rest },
    run,
  };
}

function inputOf(file: CareerFile): CareerInput {
  return {
    runs: file.runs,
    scenarioStars: bestStars(),
    ...(file.archived
      ? {
          archived: {
            totals: file.archived.totals,
            victoryCeos: file.archived.victoryCeos,
            ...(file.archived.victoryPaths ? { victoryPaths: file.archived.victoryPaths } : {}),
            runs: Object.values(file.archived.folded ?? {}),
            ...(file.archived.best ? { best: file.archived.best } : {}),
          },
        }
      : {}),
  };
}

/** Yeni açılan rozetleri kaydeder; açılış bağlamı: rozeti açan koşu (koşu rozeti) ya da şimdiki koşu. */
function unlock(file: CareerFile, statuses: AchievementStatus[], nowIso: string, current?: RunFacts): AchievementDef[] {
  const opened: AchievementDef[] = [];
  for (const status of statuses) {
    if (!status.done || file.unlocked[status.def.id]) continue;
    const run = file.runs.find((r) => r.key === (status.runKey ?? current?.key));
    file.unlocked[status.def.id] = {
      at: nowIso,
      ...(run ? { runKey: run.key, companyName: run.companyName, day: run.day } : {}),
    };
    opened.push(status.def);
  }
  return opened;
}

/**
 * Oynanan koşuyu kaydeder ve bu çağrıda açılan rozetleri döndürür.
 * Depoya rozet açılınca, koşunun sonucu değişince ya da en az
 * `WRITE_EVERY_MS` arayla yazılıyor; arada bellekte.
 */
export function observeCareer(state: GameState, nowIso = new Date().toISOString()): AchievementDef[] {
  // Paketten gelen senaryo (Tur 67) kariyere girmiyor: kuralı ve kurulumu
  // oyuncunun elinde, rozet (ve Steam başarımı) orada kazanılmış sayılmaz.
  if (state.scenario?.pack) return [];
  const file = read();
  const facts = runFacts(state);
  const index = file.runs.findIndex((run) => run.key === facts.key);
  const back = index < 0 && file.archived ? unfold(file.archived, facts.key) : null;
  // Budanmış koşu geri geldiyse budanmadan önceki özetiyle birleşiyor.
  const previous = index >= 0 ? file.runs[index] : back?.run;
  let archived = back ? back.archive : file.archived;
  const merged = mergeRun(previous, facts, nowIso);
  const runs = [merged, ...file.runs.filter((_, i) => i !== index)];
  while (runs.length > MAX_CAREER_RUNS) archived = fold(archived, runs.pop()!);
  const next: CareerFile = { version: 1, runs, unlocked: { ...file.unlocked }, ...(archived ? { archived } : {}) };
  const opened = unlock(next, achievementStatuses(inputOf(next)), nowIso, facts);
  const outcome = (run: CareerRun | undefined) =>
    run ? `${run.lost}:${run.wins.map((win) => `${win.day}${win.declared ? '?' : ''}`).join()}:${run.cities}:${run.league ?? ''}:${run.scenario?.outcome ?? ''}` : '';
  const eventful = opened.length > 0 || !previous || outcome(previous) !== outcome(merged);
  commit(next, eventful || Date.now() - lastWrite >= WRITE_EVERY_MS);
  return opened;
}

/** Oyun dışından (kurulum ekranı): senaryo yıldızları ve toplamlar yeni rozet açtı mı? */
export function syncCareer(nowIso = new Date().toISOString()): AchievementDef[] {
  const file = read();
  const next: CareerFile = { ...file, unlocked: { ...file.unlocked } };
  const opened = unlock(next, achievementStatuses(inputOf(next)), nowIso);
  if (opened.length) commit(next, true);
  return opened;
}

export interface CareerSummary {
  statuses: AchievementStatus[];
  unlocked: Readonly<Record<string, UnlockRecord>>;
  runs: readonly CareerRun[];
  runCount: number;
  victories: number;
  bestWorth: number;
  scenarioStars: number;
  ceos: number;
}

export function careerSummary(): CareerSummary {
  const file = read();
  const input = inputOf(file);
  const archived = file.archived;
  const own = file.runs.filter((run) => run.mode !== 'scenario');
  return {
    statuses: achievementStatuses(input),
    unlocked: file.unlocked,
    runs: file.runs,
    runCount: file.runs.length + (archived?.runs ?? 0),
    victories: file.runs.filter(isVictorious).length + (archived?.victories ?? 0),
    bestWorth: Math.max(archived?.bestWorth ?? 0, ...own.map((run) => run.worth)),
    scenarioStars: Object.values(input.scenarioStars).reduce((sum, stars) => sum + stars, 0),
    ceos: victoryCeos(input).length,
  };
}

/** Açılmış rozetlerin kimlikleri (Tur 70: masaüstü sürümü bunları Steam'e bildiriyor). */
export function careerUnlockedIds(): string[] {
  return Object.keys(read().unlocked);
}

/** Bu koşuda açılan rozetler (sonuç ekranları). */
export function unlockedInRun(state: GameState): AchievementDef[] {
  const key = runKeyOf(state);
  const unlocked = read().unlocked;
  return ACHIEVEMENTS.filter((def) => unlocked[def.id]?.runKey === key);
}

/** Yalnız testler: bellekteki depoyu sıfırlar. */
export function resetCareerForTests(): void {
  memory = { version: 1, runs: [], unlocked: {} };
  loaded = true;
  lastWrite = 0;
  revision++;
}

/** Yalnız testler: depodaki koşu ve arşivlenmiş özet sayısı. */
export function careerStoreSizeForTests(): { runs: number; folded: number } {
  const file = read();
  return { runs: file.runs.length, folded: Object.keys(file.archived?.folded ?? {}).length };
}
