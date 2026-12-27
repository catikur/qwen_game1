/**
 * Geç oyunun ölçümü (Tur 131): `pnpm late` (giriş `late.ts`, testi var).
 *
 * `census` bir vekilin ne kurduğunu sayıyor. Bu araç kararın AĞIRLIĞINI
 * ölçüyor: oyuncu bir şeyi yapmazsa zafer kaç gün gecikiyor? Menüye uyan
 * aynı oyuncu (`menuStrategy`, beş günde bir bina) aynı şehirleri farklı
 * planlarla oynuyor:
 *
 *   - `build`: baştan sona kuruyor (kıyasın tabanı);
 *   - `many`: aynı günlerde her bölgede bir bina;
 *   - `daily` (Tur 134): her gün bütün bölgelere bakıp en iyi binayı kuruyor;
 *   - `pause`: iki gün arasında bina yok (60 günlük aralar ve son üçte bir);
 *   - `shares`: bir günden sonra bina yerine rakip hissesi;
 *   - `advice` (Tur 132): kuruyor, Gündem'in önerdiği rakibi de alıyor;
 *     devraldığını hep yaşatıyor, katıyor, satıyor ya da tahmine bakıyor;
 *   - `slow` (Tur 133): bir günden sonra ayda bir bina;
 *   - `manager` (Tur 134): teklif gelince inşaatı müdüre bırakıyor, zincir
 *     kartına kendisi uyuyor;
 *   - `shop`: sayımın eski perakende vekili (hastane, otel ve proje yok).
 *
 * Kaybedilen koşu (baskınla devralınan şirket) zafer günü sayılmıyor:
 * gecikme yalnız iki planın da kazandığı şehirlerden, kayıplar ayrı.
 */
import { BUILDING_BY_ID, MANAGER_RULES } from '@capital/content';
import type { WorkId } from '@capital/content';
import { GameEngine, createNewGame, getPlayer } from '../src/index';
import { chaseLeader, defendAgainstRaids, followChainAdvice, followTakeoverAdvice, hireManager, investInWorks, menuPicks, menuStrategy, pathStrategy, settleUnits, takeoverStrategy } from './proxy';
import type { ManagerRule, SettlePolicy, WorksPolicy } from './proxy';

export const SEEDS = [1, 7, 42];
export const MAX_DAYS = 1400;
/** Beş günde bir hamle; son üçte birin başı (zafer ortalama 580. gün). */
const EVERY = 5;
export const LATE_FROM = 385;
/** Yavaşlayan oyuncu (`slow`) `from`dan sonra ayda bir bina kuruyor. */
const SLOW_EVERY = 30;
export const SLOW_FROM = 200;

export interface Plan {
  id: 'build' | 'many' | 'daily' | 'pause' | 'slow' | 'shares' | 'advice' | 'shop';
  /** `advice`: devralınan şirkete ne yapıyor (Tur 132). */
  settle?: SettlePolicy;
  /** Büyük işler (Tur 133); yoksa hiç yapmıyor. */
  works?: WorksPolicy;
  /** İnşaat müdürü (Tur 134); yoksa hep elle. */
  manager?: ManagerRule;
  from?: number;
  to?: number;
}

export const PLANS: Array<{ name: string; plan: Plan }> = [
  { name: 'menüye uyuyor, beş günde bir bina', plan: { id: 'build' } },
  { name: 'aynı günlerde her bölgede bir bina', plan: { id: 'many' } },
  { name: 'her gün bir bina', plan: { id: 'daily' } },
  { name: '60–120. günlerde bina yok', plan: { id: 'pause', from: 60, to: 120 } },
  { name: '180–240. günlerde bina yok', plan: { id: 'pause', from: 180, to: 240 } },
  { name: '300–360. günlerde bina yok', plan: { id: 'pause', from: 300, to: 360 } },
  { name: '420–480. günlerde bina yok', plan: { id: 'pause', from: 420, to: 480 } },
  { name: `${LATE_FROM}. günden sonra bina yok`, plan: { id: 'pause', from: LATE_FROM, to: Infinity } },
  { name: `${LATE_FROM}. günden sonra bina yerine rakip hissesi`, plan: { id: 'shares', from: LATE_FROM } },
  { name: 'öneriye uyup rakip alıyor, devraldığını yaşatıyor', plan: { id: 'advice', settle: 'keep' } },
  { name: 'öneriye uyup rakip alıyor, şirkete katıyor', plan: { id: 'advice', settle: 'merge' } },
  { name: 'öneriye uyup rakip alıyor, parça parça satıyor', plan: { id: 'advice', settle: 'sell' } },
  { name: 'öneriye uyup rakip alıyor, tahmine göre seçiyor', plan: { id: 'advice', settle: 'estimate' } },
  { name: 'büyük işleri kartın rakamına göre seçiyor', plan: { id: 'build', works: 'forecast' } },
  { name: 'büyük işler: inşaat şirketi, sonra kule', plan: { id: 'build', works: ['builder', 'tower'] } },
  { name: 'büyük işler: mağaza yenileme, sonra kule', plan: { id: 'build', works: ['stores', 'tower'] } },
  { name: `${SLOW_FROM}. günden sonra ayda bir bina`, plan: { id: 'slow', from: SLOW_FROM } },
  { name: `${SLOW_FROM}. günden sonra ayda bir bina, büyük işler kartla`, plan: { id: 'slow', from: SLOW_FROM, works: 'forecast' } },
  { name: `${SLOW_FROM}. günden sonra ayda bir bina, mağaza yenileme ve kule`, plan: { id: 'slow', from: SLOW_FROM, works: ['stores', 'tower'] } },
  { name: 'otuz binadan sonra inşaat müdürü', plan: { id: 'build', manager: MANAGER_RULES.start } },
  { name: 'inşaat müdürü, büyük işler kartla', plan: { id: 'build', works: 'forecast', manager: MANAGER_RULES.start } },
  { name: `inşaat müdürü, net değerin %${MANAGER_RULES.keeps.at(-1)! * 100}'si kasada`, plan: { id: 'build', manager: { ...MANAGER_RULES.start, keep: MANAGER_RULES.keeps.at(-1)! } } },
  { name: 'sayımın eski perakende vekili', plan: { id: 'shop' } },
];

export interface Sample {
  day: number;
  /** Menünün en iyi seçiminin tahmini kârı / şirketin o günkü kârı. */
  weight: number;
  /** Nakit / o seçimin bedeli. */
  reach: number;
  /** Nakit / net değer. */
  cashShare: number;
  /** Menünün en iyisi yeme-içme olan bölgelerin payı. */
  dining: number;
}

export interface LateRun {
  plan: string;
  seed: number;
  day: number;
  won: boolean;
  builds: Array<{ day: number; defId: string }>;
  /** Yaptığı büyük işler ve başladığı günler. */
  works: Array<{ id: WorkId; day: number }>;
  /** Devraldığı rakip sayısı. */
  acquisitions: number;
  samples: Sample[];
}

const isDining = (defId: string): boolean => BUILDING_BY_ID[defId]?.role === 'outlet' && BUILDING_BY_ID[defId]?.category === 'dining';

function act(engine: GameEngine, plan: Plan): void {
  const day = engine.getState().time.day;
  if (plan.id === 'shop') return pathStrategy(engine, 'retail');
  const away = day >= (plan.from ?? Infinity) && day < (plan.to ?? Infinity);
  if (plan.manager && hireManager(engine, plan.manager)) {
    if (day % EVERY === 0) followChainAdvice(engine);
  } else if (day % (plan.id === 'daily' ? 1 : EVERY) === 0) {
    if (!away || (plan.id === 'slow' && day % SLOW_EVERY === 0)) menuStrategy(engine, plan.id === 'many' ? Infinity : 1);
    else if (plan.id === 'shares') takeoverStrategy(engine);
  }
  if (plan.works) investInWorks(engine, plan.works);
  if (plan.id === 'advice') {
    settleUnits(engine, plan.settle ?? 'keep');
    followTakeoverAdvice(engine);
  }
  if (day % 3 === 0) defendAgainstRaids(engine);
  if (day % EVERY === 0) chaseLeader(engine);
}

export function play(plan: Plan, seed: number, maxDays = MAX_DAYS): LateRun {
  const engine = new GameEngine(createNewGame({ seed, companyName: 'Geç Oyun AŞ' }));
  const state = engine.getState();
  const me = getPlayer(state);
  const builds: LateRun['builds'] = [];
  const samples: Sample[] = [];
  const known = new Set(Object.keys(state.buildings));
  for (let i = 1; i <= maxDays && !state.victory && !state.gameOver; i++) {
    const day = state.time.day;
    // Ölçü yalnız kıyasın iki tabanında: menü taraması pahalı.
    if (day % 30 === 0 && (plan.id === 'build' || plan.id === 'shop') && me.today.profit > 0) {
      const picks = menuPicks(state);
      const top = picks[0];
      if (top) {
        samples.push({
          day,
          weight: top.dailyProfit / me.today.profit,
          reach: me.cash / top.cost,
          cashShare: me.cash / me.netWorth,
          dining: picks.filter((pick) => isDining(pick.defId)).length / picks.length,
        });
      }
    }
    act(engine, plan);
    // Oyuncunun kurdukları komutlardan sonra, günden önce: günün içinde
    // gelen (rakibin kurduğu, devralınan) bina oyuncunun kurduğu değil.
    for (const [id, building] of Object.entries(state.buildings)) {
      if (known.has(id)) continue;
      known.add(id);
      if (building.companyId === me.id) builds.push({ day, defId: building.defId });
    }
    engine.runDay();
    // Müdür (Tur 134) günün içinde kuruyor.
    const built = me.manager?.recent[0];
    if (built?.day === state.time.day) builds.push({ day: built.day, defId: built.defId });
    for (const id of Object.keys(state.buildings)) known.add(id);
  }
  return { plan: plan.id, seed, day: state.time.day, won: Boolean(state.victory) && !state.gameOver, builds, works: (me.works ?? []).map(({ id, startedDay }) => ({ id, day: startedDay })), acquisitions: me.acquisitions ?? 0, samples };
}

/** Etkin tür sayısı (Shannon): kurulanlar eşit dağılsaydı aynı çeşidi kaç tür verirdi. */
export function effectiveTypes(defIds: readonly string[]): number {
  if (defIds.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const defId of defIds) counts.set(defId, (counts.get(defId) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) entropy -= (count / defIds.length) * Math.log(count / defIds.length);
  return Math.exp(entropy);
}

/** Planın tabana göre gecikmesi: iki planın da kazandığı şehirlerin ortalaması, kayıplar ayrı. */
export function compare(base: readonly LateRun[], other: readonly LateRun[]): { delay: number | null; lost: number; cities: number } {
  const delays: number[] = [];
  for (const run of other) {
    const match = base.find((entry) => entry.seed === run.seed);
    if (run.won && match?.won) delays.push(run.day - match.day);
  }
  return {
    delay: delays.length ? delays.reduce((sum, value) => sum + value, 0) / delays.length : null,
    lost: other.filter((run) => !run.won).length,
    cities: other.length,
  };
}

const mean = (values: readonly number[]): number => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);
const pct = (value: number): string => `%${(value * 100).toFixed(value < 0.1 ? 1 : 0)}`;

/** `results[i]`, `PLANS[i]`in koşuları. */
export function report(results: readonly LateRun[][]): void {
  const base = results[0]!;
  console.log('\n\x1b[1mBir şeyi yapmamak zaferi kaç gün geciktiriyor\x1b[0m');
  PLANS.forEach(({ name }, index) => {
    const runs = results[index]!;
    const { delay, lost } = compare(base, runs);
    const days = runs.map((run) => (run.won ? `${run.day}` : `${run.day}✗`)).join(' · ');
    const builds = Math.round(mean(runs.map((run) => run.builds.length)));
    const effect = index === 0 ? 'taban' : delay === null ? '—' : `${delay >= 0 ? '+' : '−'}${Math.abs(Math.round(delay))} gün`;
    console.log(`  ${name.padEnd(48)} ${effect.padStart(9)}  kayıp ${lost}/${runs.length}  bina ${String(builds).padStart(3)}  devralma ${mean(runs.map((run) => run.acquisitions)).toFixed(1)}  zafer ${days}`);
  });

  for (const index of [0, PLANS.length - 1]) {
    console.log(`\n\x1b[1mKoşunun üçte birleri: ${PLANS[index]!.name}\x1b[0m`);
    for (let part = 0; part < 3; part++) {
      const inPart = (run: LateRun, day: number) => day >= (run.day * part) / 3 && day < (run.day * (part + 1)) / 3;
      const runs = results[index]!;
      const built = runs.map((run) => run.builds.filter((build) => inPart(run, build.day)).map((build) => build.defId));
      const samples = runs.flatMap((run) => run.samples.filter((sample) => inPart(run, sample.day)));
      const of = (key: keyof Sample) => mean(samples.map((sample) => sample[key]));
      console.log(
        `  ${part + 1}. üçte bir: ${Math.round(mean(built.map((ids) => ids.length)))} bina, etkin tür ${mean(built.map(effectiveTypes)).toFixed(1)}, yeme-içme ${pct(mean(built.map((ids) => ids.filter(isDining).length / Math.max(1, ids.length))))}` +
          ` · menüde yeme-içme ${pct(of('dining'))} · en iyi binanın kârdaki payı ${pct(of('weight'))}, nakit/bedel ×${of('reach').toFixed(1)}, nakdin net değerdeki payı ${pct(of('cashShare'))}`,
      );
    }
  }
}
