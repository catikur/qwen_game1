/** Tohumdan şehir: arazi, deste, belediye kuralı, rakip (docs/LITE-2-TASARIMI.md §4.2). */
import {
  CHAINS,
  CITY_PLAN,
  EDITIONS,
  FAMILY_IDS,
  RIVAL_IDS,
  RULE_IDS,
  RULE_NEEDS,
  SOIL,
  SPECIAL_IDS,
  SUPPORT_LAND,
  arrived,
  type BuildingId,
  type CityKind,
  type Edition,
  type FamilyId,
  type LandId,
  type RivalId,
  type RuleId,
  type SpecialId,
} from './content';
import { stream } from './rng';

/** Oyuncunun açtıkları: desteler bunlardan kuruluyor. */
export interface Pool {
  families: FamilyId[];
  specials: SpecialId[];
  /** Uzmanlığı açılmış aileler; yazmıyorsa (Tur 126'dan önceki kurulum) hepsi. */
  specs?: FamilyId[];
}

export interface City {
  kind: CityKind;
  seed: number;
  /** Şehir adının sırası (adlar ekranda). */
  name: number;
  size: number;
  days: number;
  land: (LandId | null)[];
  families: FamilyId[];
  /** Destede öne çıkan ve seyrek kalan aile. */
  common: FamilyId;
  rare: FamilyId;
  specials: SpecialId[];
  deck: BuildingId[];
  rules: RuleId[];
  rival: RivalId;
}

export function neighbours(i: number, size: number): number[] {
  const x = i % size;
  const out: number[] = [];
  if (i >= size) out.push(i - size);
  if (x < size - 1) out.push(i + 1);
  if (i < size * (size - 1)) out.push(i + size);
  if (x > 0) out.push(i - 1);
  return out;
}

/** İki karo arası: kaç komşu adım. */
export function tileDistance(a: number, b: number, size: number): number {
  return Math.abs((a % size) - (b % size)) + Math.abs(Math.floor(a / size) - Math.floor(b / size));
}

/** Bu bina bu arsada durabilir mi: su değil, Liman ise suyun yanı. */
export function canStand(city: Pick<City, 'land' | 'size'>, k: BuildingId, i: number): boolean {
  if (city.land[i] === 'water') return false;
  return k !== 'harbor' || neighbours(i, city.size).some((j) => city.land[j] === 'water');
}

function drawLand(seed: number, deck: readonly BuildingId[], size: number): (LandId | null)[] {
  const rng = stream(seed, 'land');
  const land: (LandId | null)[] = Array(size * size).fill(null);
  // Kıyı: bir kenar boyunca bitişik 2–4 karo.
  const length = 2 + rng.int(3);
  const edge = rng.int(4);
  const start = rng.int(size - length + 1);
  for (let t = start; t < start + length; t++) land[[t, t * size + size - 1, size * (size - 1) + t, t * size][edge]!] = 'water';
  const open = rng.shuffle(land.flatMap((value, i) => (value ? [] : [i])));
  // Yalnız destenin işine yarayan toprak: ölü karo olmasın.
  const kinds: LandId[] = ['plaza', 'road'];
  for (const k of deck) {
    const wanted = SOIL[k] ?? SUPPORT_LAND[k];
    if (wanted && !kinds.includes(wanted)) kinds.push(wanted);
  }
  // Büyükşehirde her topraktan bir karo fazla.
  for (const kind of kinds) for (let n = size - 4 + rng.int(2); n > 0; n--) land[open.pop()!] = kind;
  return land;
}

/** `ruleCount` ilk şehirde sayılmıyor: orada belediye kuralı yok. `no`: oyuncunun kaçıncı şehri (`ARRIVALS`). */
export function describeCity(seed: number, pool: Pool, ruleCount: 1 | 2 = 1, kind: CityKind = 'town', edition: Edition = 1, no = Infinity): City {
  const plan = CITY_PLAN[kind];
  const rng = stream(seed, 'deck');
  // Açılış sırası karışmasın: aynı tohum ve aynı açılanlar her zaman aynı şehir.
  const families = rng.shuffle(FAMILY_IDS.filter((id) => pool.families.includes(id))).slice(0, plan.families);
  // Havayolu bir tane olabiliyor ve pahalı: öne çıkan aile o olursa ilk el alınamaz.
  if (families[0] === 'aviation') families.push(families.shift()!);
  const specials = rng.shuffle(SPECIAL_IDS.filter((id) => pool.specials.includes(id))).slice(0, plan.specials);
  const deck: BuildingId[] = [...families.flatMap((f) => [...CHAINS[f]]), ...specials];
  const book = EDITIONS[edition];
  const here = (id: RuleId | RivalId): boolean => arrived(id, no, edition);
  const useful = (id: RuleId): boolean => edition === 1 || !RULE_NEEDS[id] || deck.includes(RULE_NEEDS[id]!);
  return {
    kind,
    seed,
    name: rng.int(book.names),
    size: plan.size,
    days: plan.days,
    land: drawLand(seed, deck, plan.size),
    families,
    common: families[0]!,
    rare: families[families.length - 1]!,
    specials,
    deck,
    rival: rng.pick(RIVAL_IDS.slice(0, book.rivals).filter(here)),
    rules: rng.shuffle(RULE_IDS.slice(0, book.rules).filter((id) => here(id) && useful(id))).slice(0, kind === 'first' ? 0 : ruleCount),
  };
}

/** Üç aday: rakibi, kuralı ve adı farklı. */
export function cityOffers(seed: number, pool: Pool, ruleCount: 1 | 2 = 1, edition: Edition = 1): City[] {
  const rng = stream(seed, 'offers');
  const out: City[] = [];
  while (out.length < 3) {
    const city = describeCity(rng.int(0x7fffffff), pool, ruleCount, 'town', edition);
    if (out.every((o) => o.rival !== city.rival && o.name !== city.name && o.rules[0] !== city.rules[0])) out.push(city);
  }
  return out;
}
