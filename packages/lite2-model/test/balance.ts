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
import { CITY_SIZES, FAMILY_IDS, FIRST_CITY, MASTER_IDS, MAX_MASTERS, OPENING_IDS, RIVAL_IDS, RULE_IDS, SPECIAL_IDS, SPECS, cityOf, masterFamily, own, specReady, stream, type FamilyId, type MasterId, type Move, type RivalId, type RuleId, type CitySize, type Setup, type ShopId } from '../src/index';
import { playCareer, type Career } from './career';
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
  rules: RuleId[];
  who: RivalId;
  /** `uzmanlık`: dükkânın birinci yolunun ikincisine oranı (değer ÷ rakip), aynı şehirde. */
  paths?: [ShopId, number][];
  /** `usta`: değer ÷ rakibin, aynı şehrin ustasız hâline oranı. */
  help?: number;
}
interface Job {
  group: string;
  robot: RobotName;
  city: number;
  setup: Setup;
  /** Aynı şehrin kaçıncı oyuncusu (ilk şehir herkese aynı). */
  player?: number;
}
interface Life {
  robot: RobotName;
  /** Hep bu boyda şehir seçen; yoksa yıldızına göre seçiyor. */
  always?: CitySize;
  career: Career;
}

const TUNE = process.argv.includes('--seeds=tune');
const SEED = TUNE ? 100_000 : 900_000;
const POOL = { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] };
const PLANS: RobotName[] = ['planner', ...FAMILY_IDS];
const PLAYERS: RobotName[] = ['novice', 'average', 'planner'];
/** Kaçıncı şehir: bütün kurallar, rakipler, haberler ve planlar çıkmış. */
const LATE = 33;
/** Plan karşılaştırmasının şehirleri. Bir aile sekiz şehrin üçünde destede: 400 şehirde ~150 kez, payın gürültüsü ±4 puan. */
const CITIES = 400;
/** İlk şehri kaç kişi oynuyor; yeni başlayanın ilk üç şehri de onlardan. */
const PEOPLE = 80;
/** Kırk günlük kariyerler, robot başına. */
const LIVES = 32;
/** Bunların kaçı bir de hep kasaba seçerek oynanıyor. */
const TOWN_LIVES = 16;
const DAYS = 40;
/** Her usta kaç şehirde ustasız hâliyle karşılaştırılıyor. */
const PER_MASTER = 60;
/** Her belediye kuralından kaç şehir: az şehirle iki kuralın farkı gürültüde kayboluyor. Rakiplerin farkı da bunlardan. */
const PER_RULE = 100;
/** Uzmanlıkların iki yolunun da oynandığı şehirler. */
const PATHS = 170;

function jobs(): Job[] {
  const out: Job[] = [];
  /** Bütün içeriğin çıktığı günlerden bir şehir; üç rastgele usta. */
  const late = (seed: number, over: Partial<Setup> = {}): Setup => ({ kind: 'town', seed, no: LATE, pool: POOL, masters: stream(seed, 'offers', LATE).shuffle(MASTER_IDS).slice(0, MAX_MASTERS), rules: 2, fixedHands: false, edition: 3, ...over });
  const add = (group: string, robots: readonly RobotName[], cities: number, from: number, over: Partial<Setup> = {}): void => {
    for (let n = 0; n < cities; n++) {
      const setup = late(SEED + n * 17 + from * 7919, over);
      const deck = cityOf(setup).families as readonly string[];
      for (const robot of robots) {
        if ((FAMILY_IDS as readonly string[]).includes(robot) && !deck.includes(robot)) continue;
        out.push({ group, robot, city: from * 1_000 + n, setup });
      }
    }
  };
  add('planlar', PLANS, CITIES, 1, { rules: 1, masters: [] });
  for (let n = 0; n < PEOPLE; n++) for (const robot of PLAYERS) out.push({ group: 'ilk şehir', robot, city: n, setup: FIRST_CITY, player: SEED + n });
  add('mahalle', ['neighbour'], PEOPLE, 1);
  add('kestirme', TRICKS, 120, 20);
  // Ustanın dükkânı destede olan şehirler; emlakçının ucuz satın almasını yalnız satın alan robot kullanıyor.
  for (const [m, master] of MASTER_IDS.entries()) {
    const family = masterFamily(master);
    for (let n = 0, taken = 0; taken < PER_MASTER; n++) {
      const setup = late(SEED + 30_000 + m * 1_000 + n, { masters: [master] });
      if (family && !cityOf(setup).families.includes(family)) continue;
      out.push({ group: `usta ${master}`, robot: master === 'estate' ? 'buyer' : 'planner', city: n, setup });
      taken += 1;
    }
  }
  add('uzmanlık', ['planner'], PATHS, 6);
  // Şehirde iki kural var: ikisine de sayılıyor.
  const found = new Map<string, number>(RULE_IDS.map((rule) => [rule, 0]));
  for (let n = 0; [...found.values()].some((x) => x < PER_RULE); n++) {
    const setup = late(SEED + 50_000 + n * 31);
    const { rules } = cityOf(setup);
    if (rules.every((rule) => found.get(rule)! >= PER_RULE)) continue;
    for (const rule of rules) found.set(rule, found.get(rule)! + 1);
    out.push({ group: 'kurallar', robot: 'planner', city: n, setup });
  }
  return out;
}

/** Kariyerler: günde bir şehir. Yeni başlayanın yalnız ilk üç şehrine bakılıyor. */
const lives = (): { robot: RobotName; seed: number; days: number; always?: CitySize }[] => [
  ...(['average', 'planner'] as const).flatMap((robot) => Array.from({ length: LIVES }, (_, n) => ({ robot, seed: SEED + 70_000 + n * 101, days: DAYS }))),
  ...Array.from({ length: TOWN_LIVES }, (_, n) => ({ robot: 'planner' as const, seed: SEED + 70_000 + n * 101, days: DAYS, always: 'town' as const })),
  ...Array.from({ length: PEOPLE }, (_, n) => ({ robot: 'novice' as const, seed: SEED + 80_000 + n * 101, days: 4 })),
];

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
  const alone = job.group.startsWith('usta ') ? playCity({ ...job.setup, masters: [] }, job.robot, undefined, job.player) : null;
  // Rakibin hiç kuramadığı şehir ortalamayı tek başına belirlemesin: üstünlük en çok on kat sayılıyor.
  const lead = ({ value, rival }: { value: number; rival: number }): number => Math.min(10, value / Math.max(1, rival));
  return { rules: p.game.city.rules, ...(alone ? { help: lead(p) / lead(alone) } : {}), who: p.game.city.rival, ...(job.group === 'uzmanlık' ? { paths: pathsOf(job.setup) } : {}), group: job.group, robot: job.robot, city: job.city, no: job.setup.no, stars: p.stars, value: p.value, rival: p.rival, main: p.mainFamily, hands: p.hands, dead: p.dead, picks: p.picks, days: p.days };
}

const median = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? NaN;
const mean = (list: number[]): number => list.reduce((sum, x) => sum + x, 0) / list.length;
const pct = (x: number): string => `%${(x * 100).toFixed(x < 0.02 ? 2 : 0)}`;

function report(rows: Row[], people: Life[], seconds: number): number {
  const of = (group: string, robot: RobotName): Row[] => rows.filter((r) => r.group === group && r.robot === robot);
  const failed: string[] = [];
  const check = (name: string, ok: boolean, text: string): void => {
    console.log(`${ok ? '✔' : '✖'} ${name}: ${text}`);
    if (!ok) failed.push(name);
  };

  console.log(`Lite 2 dengesi · ${rows.length + people.reduce((sum, p) => sum + p.career.cities.length, 0)} şehir · ${seconds.toFixed(0)} sn${TUNE ? ' · ayar tohumları' : ''}\n`);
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
  const share = (list: readonly { stars: number }[], stars: number): number => list.filter((r) => r.stars >= stars).length / list.length;
  const first = PLAYERS.map((robot) => [share(of('ilk şehir', robot), 2), share(of('ilk şehir', robot), 3)] as const);
  check('ilk şehir, yeni başlayan', first[0]![0] >= 0.6 && first[0]![1] <= 0.6, `${pct(first[0]![0])} iki yıldız ve üstü (en az %60), ${pct(first[0]![1])} üç yıldız (en çok %60)`);
  check('ilk şehir, iyi oyuncu', first[2]![1] === 1, `${pct(first[2]![1])} üç yıldız (hepsi)`);

  // 5. Kariyerler: günde bir şehir oynayıp iki üç kez giren oyuncu, kırk gün.
  const of40 = (robot: RobotName, always?: CitySize): Career[] => people.filter((p) => p.robot === robot && p.always === always).map((p) => p.career);
  const novice = share(of40('novice').flatMap((c) => c.cities.slice(1, 4)), 2);
  check('yeni başlayan, 2.–4. şehir', novice >= 0.25, `${pct(novice)} iki yıldız ve üstü (en az %25)`);
  for (const [robot, who, low, high] of [['planner', 'iyi oyuncu', 0, 0.75], ['average', 'orta oyuncu', 0.15, 0.45]] as const) {
    const list = of40(robot);
    const decades = [0, 1, 2, 3].map((d) => list.flatMap((c) => c.cities.slice(d * 10, d * 10 + 10)));
    const won = decades.map((cities) => share(cities, 3));
    check(`${who}, 1–40. şehir`, won.every((x) => x >= low && x <= high), `onluk onluk üç yıldız ${won.map(pct).join(' ')} (${low ? `%${low * 100}–${high * 100}` : `en çok %${high * 100}`}) · boyları ${decades.map((cities) => CITY_SIZES.map((size) => Math.round((cities.filter((c) => c.size === size).length / cities.length) * 100)).join('/')).join(' ')}`);
    const by = (days: number): number => mean(list.map((c) => c.openings.filter((day) => day <= days).length));
    check(`${who}, açılımların hızı`, by(28) / 4 >= 4 && by(28) / 4 <= 5.2, `ilk dört hafta haftada ${(by(28) / 4).toFixed(1)} (4–5, en çok 5,2) · 7. gün ${by(7).toFixed(1)}, 14. gün ${by(14).toFixed(1)}, 28. gün ${by(28).toFixed(1)}`);
    const last = mean(list.map((c) => c.openings[OPENING_IDS.length - 1] ?? DAYS + 1));
    check(`${who}, son açılım`, last >= 28 && last <= 36, `${last.toFixed(1)}. gün (28–36)`);
    const idle = mean(list.map((c) => c.idle / c.earned));
    check(`${who}, yokken birikenin payı`, idle >= 0.3 && idle <= 0.5, `${pct(idle)} (%30–50)`);
    const fresh = Array.from({ length: 8 }, (_, hour) => mean(list.map((c) => c.fresh[hour] ?? 0)));
    check(`${who}, oyun saati başına yeni şey`, fresh.every((x) => x >= 6), `${fresh.map((x) => x.toFixed(0)).join(' ')} (her saatte en az 6)`);
  }
  // Büyüklük gerçek bir seçim: hep kasaba yıldızı kolay getiriyor ama yeni yolları belirgin geciktiriyor.
  const lastOf = (list: Career[]): number => mean(list.map((c) => c.openings[OPENING_IDS.length - 1] ?? DAYS + 1));
  const towns40 = of40('planner', 'town');
  const late = lastOf(towns40) / lastOf(of40('planner').slice(0, towns40.length));
  check('iyi oyuncu, hep kasaba', late >= 1.12, `son açılım ${lastOf(towns40).toFixed(1)}. gün, ${pct(late - 1)} geç (en az %12) · ${pct(share(towns40.flatMap((c) => c.cities), 3))} üç yıldız`);
  // Kestirmeler: hep aynı düğmeye basmak iyi oyunun yerini tutmamalı.
  for (const robot of TRICKS) {
    const won = share(of('kestirme', robot), 3);
    check(`kestirme: ${robot}`, won <= 0.75, `${pct(won)} üç yıldız (en çok %75)`);
  }

  // 6. Hiçbir kural bedava yıldız değil, hiçbir usta yük değil.
  const towns = rows.filter((r) => r.group === 'kurallar');
  const ease = RULE_IDS.map((rule) => [rule, share(towns.filter((r) => r.rules.includes(rule)), 3)] as const);
  const gap = Math.max(...ease.map(([, x]) => x)) - Math.min(...ease.map(([, x]) => x));
  check('kuralların kolaylık farkı', gap <= 0.3, `${Math.round(gap * 100)} puan (en çok 30) · ${ease.map(([rule, x]) => `${rule} ${Math.round(x * 100)}`).join(', ')}`);
  const met = RIVAL_IDS.map((who) => [who, share(towns.filter((r) => r.who === who), 3)] as const);
  const apart = Math.max(...met.map(([, x]) => x)) - Math.min(...met.map(([, x]) => x));
  check('rakiplerin kolaylık farkı', apart <= 0.3, `${Math.round(apart * 100)} puan (en çok 30) · ${met.map(([who, x]) => `${who} ${Math.round(x * 100)}`).join(', ')}`);

  // Her uzmanlığın iyi olduğu şehirler var: seçim gerçek.
  for (const [k, [one, two]] of Object.entries(SPECS) as [ShopId, readonly [string, string]][]) {
    const pairs = rows.flatMap((r) => (r.paths ?? []).filter(([shop]) => shop === k).map(([, x]) => x));
    const won = pairs.filter((x) => x > 1).length / pairs.length;
    const lost = pairs.filter((x) => x < 1).length / pairs.length;
    // Elli şehirde payın gürültüsü ±6 puan: hedefin bir standart hata altı sayılmıyor (bin şehirlik ölçüm DURUM'da).
    const enough = (x: number): boolean => x + Math.sqrt((x * (1 - x)) / pairs.length) >= 0.2;
    check(`uzmanlık: ${k}`, enough(won) && enough(lost), `${pairs.length} şehirde ${one} ${pct(won)}, ${two} ${pct(lost)} daha iyi (ikisi de %20 dolayında ya da üstünde) · ortalama ${mean(pairs).toFixed(2)}`);
  }
  // Ustanın katkısı üç yıldız ölçüsüyle: değer ÷ rakip, aynı şehirde ustasız hâline oranla.
  const help = MASTER_IDS.map((master) => [master, mean(rows.filter((r) => r.group === `usta ${master}`).map((r) => r.help!))] as const);
  check('emlakçı satın alana yarıyor', help.find(([master]) => master === 'estate')![1] > 1, `ustasıza oranla ${help.find(([master]) => master === 'estate')![1].toFixed(2)} (1'in üstünde)`);
  check('ustaların katkısı', help.every(([, x]) => x >= 0.98 && x <= 1.35), `ustasıza oranla 0,98–1,35 · ${help.map(([master, x]) => `${master} ${x.toFixed(2)}`).join(', ')}`);

  // 7. Şehrin uzunluğu.
  const cards = [...planner.values()].map((r) => r.picks);
  check('kart sayısı', mean(cards) >= 18 && mean(cards) <= 47, `ortalama ${mean(cards).toFixed(1)} (18–47), en az ${Math.min(...cards)}, en çok ${Math.max(...cards)}`);

  if (failed.length) console.log(`\n${failed.length} denetim hedefin dışında: ${failed.join(', ')}`);
  return failed.length;
}

interface Part {
  rows: Row[];
  people: Life[];
}

if (isMainThread) {
  const started = Date.now();
  const all = jobs();
  const workers = Math.max(1, Math.min(4, availableParallelism()));
  const parts = await Promise.all(
    Array.from({ length: workers }, (_, part) =>
      new Promise<Part>((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { part, workers }, argv: process.argv.slice(2) });
        worker.once('message', resolve);
        worker.once('error', reject);
        worker.once('exit', (code) => code !== 0 && reject(new Error(`ölçüm süreci ${code} ile bitti`)));
      }),
    ),
  );
  const rows = parts.flatMap((part) => part.rows);
  const people = parts.flatMap((part) => part.people);
  if (rows.length !== all.length || people.length !== lives().length) throw new Error(`${all.length} şehir ve ${lives().length} kariyerden ${rows.length} ve ${people.length} tanesi ölçüldü`);
  const order = new Map(all.map((job, i) => [`${job.group}|${job.robot}|${job.city}`, i]));
  rows.sort((a, b) => order.get(`${a.group}|${a.robot}|${a.city}`)! - order.get(`${b.group}|${b.robot}|${b.city}`)!);
  process.exitCode = report(rows, people, (Date.now() - started) / 1000) > 0 ? 1 : 0;
} else {
  const { part, workers } = workerData as { part: number; workers: number };
  const mine = <T>(list: T[]): T[] => list.filter((_, i) => i % workers === part);
  const people = mine(lives()).map(({ robot, seed, days, always }) => ({ robot, always, career: playCareer(robot, seed, days, always) }));
  parentPort!.postMessage({ rows: mine(jobs()).map(run), people } satisfies Part);
}
