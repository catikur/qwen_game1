/**
 * Lite 2'nin denge ölçümü (docs/LITE-2-TASARIMI.md §8): `pnpm lite2:balance`.
 *
 * Robotlar yüzlerce şehri oynuyor, tablo basılıyor; hedefin dışında kalan her
 * satır çıkış kodunu 1 yapıyor. İşler çekirdeklere bölünüyor (worker_threads);
 * sonuç bölünmeye bağlı değil, tohumlar sabit.
 *
 * `--seeds=tune`: ayar yaparken kullanılan tohumlar. Bayraksız koşu başka
 * tohumlarla ölçüyor: sayılar ayarlandıkları şehirleri ezberlemiş olmasın.
 */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { FAMILY_IDS, FIRST_CITY, MASTER_IDS, MAX_MASTERS, RIVAL_IDS, RULE_IDS, SPECIAL_IDS, SPECS, describeCity, own, specReady, stream, type FamilyId, type MasterId, type Move, type RivalId, type RuleId, type Setup, type ShopId } from '../src/index';
import { TRICKS, playCity, type RobotName } from './robots';

interface Row {
  group: string;
  robot: RobotName;
  city: number;
  /** Oyuncunun kaçıncı şehri. */
  no: number;
  stars: number;
  value: number;
  rival: number;
  main: FamilyId | null;
  hands: number;
  dead: number;
  picks: number;
  days: number[];
  rule?: RuleId;
  who: RivalId;
  /** `uzmanlık`: dükkânın birinci yolunun ikincisine oranı (değer ÷ rakip), aynı şehirde. */
  paths?: [ShopId, number][];
}
interface Job {
  group: string;
  robot: RobotName;
  city: number;
  setup: Setup;
  /** Aynı şehrin kaçıncı oyuncusu (ilk şehir herkese aynı). */
  player?: number;
}

const TUNE = process.argv.includes('--seeds=tune');
const SEED = TUNE ? 100_000 : 900_000;
const POOL = { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] };
const PLANS: RobotName[] = ['planner', ...FAMILY_IDS];
const PLAYERS: RobotName[] = ['novice', 'average', 'planner'];
/** Plan karşılaştırmasının şehirleri. Bir aile sekiz şehrin üçünde destede: 400 şehirde ~150 kez, payın gürültüsü ±4 puan. */
const CITIES = 400;
/** İlk on şehrin her birinden ve sonrasından kaç tane. */
const PEOPLE = 80;
/** Her belediye kuralından kaç şehir: az şehirle iki kuralın farkı gürültüde kayboluyor. Rakiplerin farkı da bunlardan. */
const PER_RULE = 130;
/** Uzmanlıkların iki yolunun da oynandığı şehirler. */
const PATHS = 170;

function jobs(): Job[] {
  const out: Job[] = [];
  const add = (group: string, robots: readonly RobotName[], cities: number, no: number, only?: MasterId[]): void => {
    for (let n = 0; n < cities; n++) {
      const city = no * 1_000 + n;
      const seed = SEED + n * 17 + no * 7919;
      // Ustalar üç şehirde bir geliyor (holding Tur 126'da; hız §4.5'ten).
      const masters: MasterId[] = only ?? stream(seed, 'offers', no).shuffle(MASTER_IDS).slice(0, Math.min(MAX_MASTERS, Math.floor(no / 3)));
      const deck = describeCity(seed, POOL).families as readonly string[];
      for (const robot of robots) {
        if ((FAMILY_IDS as readonly string[]).includes(robot) && !deck.includes(robot)) continue;
        out.push({ group, robot, city, setup: { kind: 'town', seed, no, pool: POOL, masters, rules: 1, fixedHands: false, edition: 2 } });
      }
    }
  };
  add('planlar', PLANS, CITIES, 1);
  for (let n = 0; n < PEOPLE; n++) for (const robot of PLAYERS) out.push({ group: 'ilk şehir', robot, city: n, setup: FIRST_CITY, player: SEED + n });
  add('mahalle', ['neighbour'], PEOPLE, 1);
  for (let no = 1; no <= 10; no++) add('ilk on şehir', PLAYERS, PEOPLE, no);
  add('sonrası', [...PLAYERS, ...TRICKS.filter((robot) => robot !== 'planner')], PEOPLE * 2, 20);
  add('ustasız', ['planner'], PEOPLE, 5, []);
  // Emlakçı'nın verdiği taşımaları yalnız taşıyan robot kullanıyor.
  for (const master of MASTER_IDS) add(`usta ${master}`, [master === 'estate' ? 'mover' : 'planner'], PEOPLE, 5, [master]);
  add('taşıyan', ['mover'], PEOPLE, 5, []);
  add('uzmanlık', ['planner'], PATHS, 6);
  const found = new Map<string, number>(RULE_IDS.map((rule) => [rule, 0]));
  for (let n = 0; [...found.values()].some((x) => x < PER_RULE); n++) {
    const seed = SEED + 50_000 + n * 31;
    const rule = describeCity(seed, POOL, 1, 'town', 2).rules[0]!;
    if (found.get(rule)! >= PER_RULE) continue;
    found.set(rule, found.get(rule)! + 1);
    const masters = stream(seed, 'offers', 10).shuffle(MASTER_IDS).slice(0, MAX_MASTERS);
    out.push({ group: `kural ${rule}`, robot: 'planner', city: n, setup: { kind: 'town', seed, no: 10, pool: POOL, masters, rules: 1, fixedHands: false, edition: 2 } });
  }
  return out;
}

/** Şehirde uzmanlaşan her dükkân için iki yol da sonuna kadar oynanıyor; öbür kararlar robotun. */
function pathsOf(setup: Setup): [ShopId, number][] {
  const grown = new Set<ShopId>();
  playCity(setup, 'planner', (g) => g.tiles.forEach((tile, i) => specReady(g, i) && grown.add(own(tile)!.k as ShopId)));
  const play = (k: ShopId, n: 0 | 1): number => {
    const p = playCity(setup, 'planner', undefined, undefined, (g): Move | null => {
      const i = g.phase === 'paper' ? -1 : g.tiles.findIndex((tile, j) => own(tile)?.k === k && specReady(g, j));
      return i < 0 ? null : ['spec', i, n];
    });
    return p.value / Math.max(1, p.rival);
  };
  return [...grown].map((k) => [k, play(k, 0) / play(k, 1)]);
}

function run(job: Job): Row {
  const p = playCity(job.setup, job.robot, undefined, job.player);
  return { rule: p.game.city.rules[0], who: p.game.city.rival, ...(job.group === 'uzmanlık' ? { paths: pathsOf(job.setup) } : {}), group: job.group, robot: job.robot, city: job.city, no: job.setup.no, stars: p.stars, value: p.value, rival: p.rival, main: p.mainFamily, hands: p.hands, dead: p.dead, picks: p.picks, days: p.days };
}

const median = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? NaN;
const mean = (list: number[]): number => list.reduce((sum, x) => sum + x, 0) / list.length;
const pct = (x: number): string => `%${(x * 100).toFixed(x < 0.02 ? 2 : 0)}`;

function report(rows: Row[], seconds: number): number {
  const of = (group: string, robot: RobotName): Row[] => rows.filter((r) => r.group === group && r.robot === robot);
  const failed: string[] = [];
  const check = (name: string, ok: boolean, text: string): void => {
    console.log(`${ok ? '✔' : '✖'} ${name}: ${text}`);
    if (!ok) failed.push(name);
  };

  console.log(`Lite 2 dengesi · ${rows.length} şehir · ${seconds.toFixed(0)} sn${TUNE ? ' · ayar tohumları' : ''}\n`);
  console.log('grup                  robot      değer     rakip   yıldız 1/2/3 %   kart   gelir, güne göre');
  for (const key of new Set(rows.map((r) => `${r.group}|${r.robot}`))) {
    const [group, robot] = key.split('|') as [string, RobotName];
    const list = of(group, robot);
    const stars = [1, 2, 3].map((s) => Math.round((list.filter((r) => r.stars === s).length / list.length) * 100)).join('/');
    const days = list[0]!.days.map((_, d) => Math.round(median(list.map((r) => r.days[d]!)))).join(' ');
    console.log(`${group.padEnd(21)} ${robot.padEnd(9)} ${String(Math.round(median(list.map((r) => r.value)))).padStart(7)} ${String(Math.round(median(list.map((r) => r.rival)))).padStart(8)}   ${stars.padEnd(14)} ${mean(list.map((r) => r.picks)).toFixed(1).padStart(5)}   ${days}`);
  }
  console.log('');

  // 1. Ailelerin planı ile planlayan: aynı şehirde oranları.
  const planner = new Map(of('planlar', 'planner').map((r) => [r.city, r]));
  const strength = new Map<string, number>([['planner', 1]]);
  for (const family of FAMILY_IDS) strength.set(family, median(of('planlar', family).map((r) => r.value / planner.get(r.city)!.value)));
  const powers = [...strength.values()];
  const spread = 1 - Math.min(...powers) / Math.max(...powers);
  check('planların farkı', spread <= 0.25, `${pct(spread)} (en çok %25) · ${[...strength].map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`);

  // 2. Kazanan planın ana ailesi.
  const wins = new Map<FamilyId, number>(FAMILY_IDS.map((f) => [f, 0]));
  const seen = new Map<FamilyId, number>(FAMILY_IDS.map((f) => [f, 0]));
  for (const city of planner.keys()) {
    const plans = rows.filter((r) => r.group === 'planlar' && r.city === city);
    for (const r of plans) if (r.robot !== 'planner') seen.set(r.robot as FamilyId, seen.get(r.robot as FamilyId)! + 1);
    const best = plans.reduce((a, b) => (b.value > a.value ? b : a));
    if (best.main) wins.set(best.main, wins.get(best.main)! + 1);
  }
  for (const family of FAMILY_IDS) {
    const share = wins.get(family)! / seen.get(family)!;
    check(`${family} kazanan plan`, share >= 0.2 && share <= 0.5, `destede olduğu ${seen.get(family)} şehrin ${pct(share)}'i (%20–50)`);
  }

  // 3. Oynanamayan el.
  const smart = rows.filter((r) => r.robot !== 'novice' && r.robot !== 'average');
  const dead = smart.reduce((sum, r) => sum + r.dead, 0) / smart.reduce((sum, r) => sum + r.hands, 0);
  check('oynanamayan el', dead < 0.01, `${pct(dead)} (%1'in altı)`);

  // 4. İlk şehir öğretiyor, elemiyor: acemi çoğunlukla kazanıyor, düşünen hep üç yıldız alıyor.
  const share = (list: Row[], stars: number): number => list.filter((r) => r.stars >= stars).length / list.length;
  const first = PLAYERS.map((robot) => [share(of('ilk şehir', robot), 2), share(of('ilk şehir', robot), 3)] as const);
  check('ilk şehir, yeni başlayan', first[0]![0] >= 0.6 && first[0]![1] <= 0.6, `${pct(first[0]![0])} iki yıldız ve üstü (en az %60), ${pct(first[0]![1])} üç yıldız (en çok %60)`);
  check('ilk şehir, iyi oyuncu', first[2]![1] === 1, `${pct(first[2]![1])} üç yıldız (hepsi)`);

  // Yeni başlayan ilk üç şehirde.
  const novice = share(of('ilk on şehir', 'novice').filter((r) => r.no <= 3), 2);
  check('yeni başlayan, ilk üç şehir', novice >= 0.25, `${pct(novice)} iki yıldız ve üstü (en az %25)`);

  // 5. İlk onluk ve sonrası.
  const three = { good: share(of('ilk on şehir', 'planner'), 3), usual: share(of('ilk on şehir', 'average'), 3), later: share(of('sonrası', 'planner'), 3) };
  check('iyi oyuncu, 1–10. şehir', three.good <= 0.75, `${pct(three.good)} üç yıldız (en çok %75)`);
  check('orta oyuncu, 1–10. şehir', three.usual >= 0.15 && three.usual <= 0.45, `${pct(three.usual)} üç yıldız (%15–45)`);
  check('iyi oyuncu, sonrası', three.later <= 0.75, `${pct(three.later)} üç yıldız (en çok %75)`);
  // Kestirmeler: hep aynı düğmeye basmak iyi oyunun yerini tutmamalı.
  for (const robot of TRICKS) {
    if (robot === 'planner') continue;
    const won = share(of('sonrası', robot), 3);
    check(`kestirme: ${robot}`, won <= 0.75, `${pct(won)} üç yıldız (en çok %75)`);
  }
  // Orta oyuncunun sonraki onluklardaki payı uzmanlıkları, sermayeyi ve açılımları bekliyor (Tur 125–126).
  console.log(`· orta oyuncu, sonrası: ${pct(share(of('sonrası', 'average'), 3))} üç yıldız (hedef %15–45, Tur 126'da denetlenecek)`);
  console.log(`· üç yıldız, 1.–10. şehir: ${PLAYERS.map((robot) => `${robot} ${Array.from({ length: 10 }, (_, i) => Math.round(share(of('ilk on şehir', robot).filter((r) => r.no === i + 1), 3) * 100)).join(' ')}`).join(' · ')}`);

  // 6. Hiçbir kural bedava yıldız değil, hiçbir usta yük değil.
  const ease = RULE_IDS.map((rule) => [rule, share(of(`kural ${rule}`, 'planner'), 3)] as const);
  const gap = Math.max(...ease.map(([, x]) => x)) - Math.min(...ease.map(([, x]) => x));
  check('kuralların kolaylık farkı', gap <= 0.3, `${Math.round(gap * 100)} puan (en çok 30) · ${ease.map(([rule, x]) => `${rule} ${Math.round(x * 100)}`).join(', ')}`);
  const towns = rows.filter((r) => r.group.startsWith('kural '));
  const met = RIVAL_IDS.map((who) => [who, share(towns.filter((r) => r.who === who), 3)] as const);
  const apart = Math.max(...met.map(([, x]) => x)) - Math.min(...met.map(([, x]) => x));
  check('rakiplerin kolaylık farkı', apart <= 0.3, `${Math.round(apart * 100)} puan (en çok 30) · ${met.map(([who, x]) => `${who} ${Math.round(x * 100)}`).join(', ')}`);

  // Her uzmanlığın iyi olduğu şehirler var: seçim gerçek.
  for (const [k, [first, second]] of Object.entries(SPECS) as [ShopId, readonly [string, string]][]) {
    const pairs = rows.flatMap((r) => (r.paths ?? []).filter(([shop]) => shop === k).map(([, x]) => x));
    const won = pairs.filter((x) => x > 1).length / pairs.length;
    const lost = pairs.filter((x) => x < 1).length / pairs.length;
    check(`uzmanlık: ${k}`, won >= 0.2 && lost >= 0.2, `${pairs.length} şehirde ${first} ${pct(won)}, ${second} ${pct(lost)} daha iyi (ikisi de en az %20) · ortalama ${mean(pairs).toFixed(2)}`);
  }
  // Emlakçı kendi robotuyla: taşıyan ustasıza oranla.
  const base = (master: MasterId): RobotName => (master === 'estate' ? 'mover' : 'planner');
  const alone = new Map([...of('ustasız', 'planner'), ...of('taşıyan', 'mover')].map((r) => [`${r.robot}${r.city}`, r]));
  // Emlakçı'nın iki fazla taşıması robotun elinde ölçülebilir bir şey katmıyor (1,00): alt sınır gürültüye pay bırakıyor.
  // Ustanın katkısı üç yıldız ölçüsüyle: değer ÷ rakip, aynı şehirde ustasız hâline oranla.
  const help = MASTER_IDS.map((master) => [master, mean(of(`usta ${master}`, base(master)).map((r) => r.value / r.rival / (alone.get(`${r.robot}${r.city}`)!.value / alone.get(`${r.robot}${r.city}`)!.rival)))] as const);
  check('ustaların katkısı', help.every(([, x]) => x >= 0.98 && x <= 1.35), `ustasıza oranla 0,98–1,35 · ${help.map(([master, x]) => `${master} ${x.toFixed(2)}`).join(', ')}`);

  // 7. Şehrin uzunluğu.
  const cards = [...planner.values()].map((r) => r.picks);
  check('kart sayısı', mean(cards) >= 18 && mean(cards) <= 47, `ortalama ${mean(cards).toFixed(1)} (18–47), en az ${Math.min(...cards)}, en çok ${Math.max(...cards)}`);

  if (failed.length) console.log(`\n${failed.length} denetim hedefin dışında: ${failed.join(', ')}`);
  return failed.length;
}

if (isMainThread) {
  const started = Date.now();
  const all = jobs();
  const workers = Math.max(1, Math.min(4, availableParallelism()));
  const parts = await Promise.all(
    Array.from({ length: workers }, (_, part) =>
      new Promise<Row[]>((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { part, workers }, argv: process.argv.slice(2) });
        worker.once('message', resolve);
        worker.once('error', reject);
        worker.once('exit', (code) => code !== 0 && reject(new Error(`ölçüm süreci ${code} ile bitti`)));
      }),
    ),
  );
  const rows = parts.flat();
  if (rows.length !== all.length) throw new Error(`${all.length} şehirden ${rows.length} tanesi ölçüldü`);
  const order = new Map(all.map((job, i) => [`${job.group}|${job.robot}|${job.city}`, i]));
  rows.sort((a, b) => order.get(`${a.group}|${a.robot}|${a.city}`)! - order.get(`${b.group}|${b.robot}|${b.city}`)!);
  process.exitCode = report(rows, (Date.now() - started) / 1000) > 0 ? 1 : 0;
} else {
  const { part, workers } = workerData as { part: number; workers: number };
  parentPort!.postMessage(jobs().filter((_, i) => i % workers === part).map(run));
}
