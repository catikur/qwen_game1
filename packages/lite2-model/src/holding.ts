/**
 * Holding (docs/LITE-2-TASARIMI.md §4.5): satılan şehirlerin haritası, gerçek
 * saatle biriken kâr payı, sermayeyle açılanlar, ustalar ve dönüş olayı.
 *
 * Hepsi saf: durum ve şu anki saat (`now`, ms) giriyor, yeni durum çıkıyor.
 * Saat ve kayıt ekranın işi; ligde sunucu aynı kodu kendi saatiyle çalıştıracak.
 */
import {
  BUILDING_IDS,
  CITY_NAMES,
  CITY_PLAN,
  CITY_SIZES,
  EVENTS,
  EVENT_IDS,
  FAMILY_IDS,
  HELP_IDS,
  HOLDING,
  MASTER_IDS,
  MAX_MASTERS,
  OPENING_IDS,
  SHOP_MASTER,
  CHAINS,
  SPECIAL_IDS,
  START_FAMILIES,
  START_SPECIALS,
  type BuildingId,
  type CitySize,
  type EventId,
  type FamilyId,
  type HelpId,
  type Level,
  type MasterId,
  type OpeningId,
  type OpeningKind,
  type SpecialId,
} from './content';
import type { City, Pool } from './city';
import { cityOf, result, sizeOf, type Game, type Setup } from './game';
import { own } from './income';
import { stream } from './rng';

const HOUR = 3_600_000;

/** Haritadaki şehir. */
export interface Sold {
  no: number;
  /** Şehir adının sırası. */
  name: number;
  value: number;
  rival: number;
  stars: 1 | 2 | 3;
  size: CitySize;
  /** Satıldığı günkü tahtası (`lookOf`); Tur 126'dan önce satılanda boş. */
  look: string;
}
export interface Holding {
  /** Tam sayı, eksiye düşmüyor. */
  capital: number;
  /** Açılış sırasıyla. */
  opened: OpeningId[];
  masters: MasterId[];
  /** Seçilmeyi bekleyen usta sayısı: her satış bir tane. */
  owed: number;
  cities: Sold[];
  /** `at` anına kadar birikip toplanmamış kâr payı. */
  stored: number;
  /** Son toplama: 24 saat buradan sayılıyor. */
  since: number;
  at: number;
  /** Oyuncunun son görüldüğü an. */
  seen: number;
  event: { id: EventId; city: number } | null;
  /** Şimdiye kadar gelen olay sayısı. */
  events: number;
  /** Sıradaki şehre gidecek yardım. */
  help: HelpId | null;
  /** Eski oyundaki holdingin yıldızı (docs/LITE-2-TASARIMI.md §7); gelmediyse null. */
  past: number | null;
}

export function newHolding(now: number): Holding {
  return { capital: 0, opened: [], masters: [], owed: 0, cities: [], stored: 0, since: now, at: now, seen: now, event: null, events: 0, help: null, past: null };
}

// ------------------------------------------------------------------ kâr payı
export const saleCapital = (size: CitySize, stars: 1 | 2 | 3): number => HOLDING.sale[size][stars - 1]!;
/** Şehrin saatlik kâr payı. */
export const dividend = (city: Pick<Sold, 'size' | 'stars'>): number => HOLDING.dividend[city.size][city.stars - 1]!;
/** Eski oyundan gelen anı da ilk satışla ödemeye başlıyor. */
export const rateOf = (h: Holding): number => (h.cities.length ? h.cities.reduce((sum, city) => sum + dividend(city), h.past === null ? 0 : HOLDING.past.hourly) : 0);

/** `now`a kadar birikenin küsuratlı hâli: son toplamadan sonraki 24 saatin geçen kısmı. */
function grown(h: Holding, now: number): number {
  const end = h.since + HOLDING.hours * HOUR;
  const hours = Math.max(0, Math.min(now, end) - h.at) / HOUR;
  return Math.min(h.stored + hours * rateOf(h), HOLDING.hours * rateOf(h));
}

/** Toplanabilecek sermaye ve sayacın doluluğu (0–1). */
export function pending(h: Holding, now: number): { amount: number; full: number } {
  if (!h.cities.length) return { amount: 0, full: 0 };
  return { amount: Math.floor(grown(h, now) + 1e-6), full: Math.max(0, Math.min(1, (Math.max(now, h.at) - h.since) / (HOLDING.hours * HOUR))) };
}

/**
 * Oyuncu burada: birikeni işliyor. Cihazın saati geri alınmışsa sayaçlar o kadar
 * geri kayıyor; biriken duruyor, kazanç da kayıp da yok.
 */
export function touch(h: Holding, now: number): Holding {
  const back = Math.max(0, h.at - now);
  return { ...h, stored: grown(h, now), since: h.since - back, at: now, seen: now };
}

export function collect(h: Holding, now: number): Holding {
  const next = touch(h, now);
  const { amount } = pending(next, now);
  if (amount < 1) return next;
  return { ...next, capital: next.capital + amount, stored: Math.max(0, next.stored - amount), since: now };
}

// ------------------------------------------------------------------ satış
/** Büyüklüğün tahtası: bir kenarı kaç karo. */
export const boardOf = (size: CitySize): number => CITY_PLAN[size === 'metro' ? 'metro' : 'town'].size;

const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
export type LookTile = { k: BuildingId; l: Level } | 'water' | 'rival' | null;

/** Tahtanın kısa yazısı: haritadaki küçük resim için. Bina harfi ve seviyesi, `~` su, `#` rakip, `.` boş. */
export function lookOf(g: Game): string {
  return g.tiles.map((tile, i) => {
    const mine = own(tile);
    return mine ? `${LETTERS[BUILDING_IDS.indexOf(mine.k)]}${mine.l}` : tile ? '#' : g.city.land[i] === 'water' ? '~' : '.';
  }).join('');
}

/** Boyu tutmayan ya da tanınmayan yazı: boş liste. */
export function readLook(look: string, size: number): LookTile[] {
  const parts = look.match(/[a-zA-Z][1-3]|[.~#]/g) ?? [];
  if (parts.length !== size * size || parts.join('') !== look) return [];
  const out = parts.map((part): LookTile | undefined => {
    if (part.length === 1) return part === '~' ? 'water' : part === '#' ? 'rival' : null;
    const k = BUILDING_IDS[LETTERS.indexOf(part[0]!)];
    return k && { k, l: Number(part[1]) as Level };
  });
  return out.includes(undefined) ? [] : (out as LookTile[]);
}

/** Biten şehir haritaya: sermayesi hemen, kâr payı bu andan sonra. */
export function sellCity(h: Holding, game: Game, now: number): Holding {
  const { value, rival, stars } = result(game);
  const size = sizeOf(game.setup);
  const city: Sold = { no: game.setup.no, name: game.city.name, value: Math.round(value), rival: Math.round(rival), stars, size, look: lookOf(game) };
  const next = touch(h, now);
  // İlk şehir: 24 saat, gelir başlayınca saysın.
  const since = h.cities.length ? next.since : now;
  return { ...next, since, capital: next.capital + saleCapital(size, stars), owed: next.owed + 1, cities: [...next.cities, city] };
}

// ------------------------------------------------------------------ eski oyundan
/** Eski yıldızların başlangıç sermayesi. */
export const pastCapital = (stars: number): number => Math.min(HOLDING.past.max, HOLDING.past.base + HOLDING.past.star * stars);

/** Eski holding bir kez geliyor. Cihazların eski kayıtları farklı olabilir: sonra gelen daha yıldızlıysa farkını ekliyor, değilse null. */
export function inherit(h: Holding, stars: number): Holding | null {
  if (h.past !== null && stars <= h.past) return null;
  return { ...h, past: stars, capital: h.capital + pastCapital(stars) - (h.past === null ? 0 : pastCapital(h.past)) };
}

// ------------------------------------------------------------------ açılımlar
export interface Opening {
  id: OpeningId;
  kind: OpeningKind;
  /** Uzmanlığın ailesi ya da açılan ailenin kendisi. */
  family?: FamilyId;
  price: number;
  /** `ready` alınabilir · `poor` sermaye yetmiyor · `locked` önce `needs`. */
  state: 'open' | 'ready' | 'poor' | 'locked';
  needs?: OpeningId | 'family';
}

function describeOpening(id: OpeningId): { kind: OpeningKind; family?: FamilyId } {
  if (id.startsWith('spec-')) return { kind: 'spec', family: id.slice(5) as FamilyId };
  if (id === 'metro') return { kind: 'metro' };
  if (id === 'slot2' || id === 'slot3') return { kind: 'slot' };
  return (FAMILY_IDS as readonly string[]).includes(id) ? { kind: 'family', family: id as FamilyId } : { kind: 'special' };
}

/** Oyuncunun desteye giren her şeyi. */
export function poolOf(h: Holding): Pool {
  const list = h.opened.map((id) => ({ id, ...describeOpening(id) }));
  return {
    families: [...START_FAMILIES, ...list.filter((o) => o.kind === 'family').map((o) => o.family!)],
    specials: [...START_SPECIALS, ...list.filter((o) => o.kind === 'special').map((o) => o.id as SpecialId)],
    specs: list.filter((o) => o.kind === 'spec').map((o) => o.family!),
  };
}

export const slots = (h: Holding): 1 | 2 | 3 => (h.opened.includes('slot3') ? 3 : h.opened.includes('slot2') ? 2 : 1);

function needsOf(h: Holding, id: OpeningId, families: readonly FamilyId[]): OpeningId | 'family' | undefined {
  const { kind, family } = describeOpening(id);
  if (kind === 'spec' && !families.includes(family!)) return family as OpeningId;
  if (id === 'slot3' && !h.opened.includes('slot2')) return 'slot2';
  if (kind === 'metro' && families.length < CITY_PLAN.metro.families) return 'family';
  return undefined;
}

export function openings(h: Holding): Opening[] {
  const { families } = poolOf(h);
  const { first, step, round, kind: weight } = HOLDING.price;
  return OPENING_IDS.map((id) => {
    const what = describeOpening(id);
    const price = Math.round(((first + step * h.opened.length) * weight[what.kind]) / round) * round;
    const needs = needsOf(h, id, families);
    return { id, ...what, price, state: h.opened.includes(id) ? 'open' : needs ? 'locked' : h.capital >= price ? 'ready' : 'poor', ...(needs ? { needs } : {}) };
  });
}

/** Alınamıyorsa null. */
export function openUp(h: Holding, id: OpeningId): Holding | null {
  const one = openings(h).find((o) => o.id === id);
  return one?.state === 'ready' ? { ...h, capital: h.capital - one.price, opened: [...h.opened, id] } : null;
}

// ------------------------------------------------------------------ ustalar
/** Ustanın ailesi; genel ustada yok. */
export function masterFamily(id: MasterId): FamilyId | undefined {
  return FAMILY_IDS.find((family) => SHOP_MASTER[CHAINS[family][2]] === id);
}

/** Seçilmeyi bekleyen usta varsa üç aday: sende olmayan, ailesi açık olan. Yenilemeyle değişmiyor. */
export function hires(h: Holding, root: number): MasterId[] {
  if (h.owed < 1) return [];
  const { families } = poolOf(h);
  const open = MASTER_IDS.filter((id) => !h.masters.includes(id) && (!masterFamily(id) || families.includes(masterFamily(id)!)));
  return stream(root, 'hire', h.masters.length).shuffle(open).slice(0, 3);
}

export function hire(h: Holding, root: number, id: MasterId): Holding | null {
  return hires(h, root).includes(id) ? { ...h, owed: h.owed - 1, masters: [...h.masters, id] } : null;
}

/** Şehre götürülecekler için öneri: destede dükkânı olan ustalar, sonra genel olanlar; yeni gelen önde. */
export function suggestTeam(h: Holding, city: City): MasterId[] {
  const rank = (id: MasterId): number => (!masterFamily(id) ? 1 : city.families.includes(masterFamily(id)!) ? 0 : 2);
  return [...h.masters].reverse().sort((a, b) => rank(a) - rank(b)).slice(0, slots(h));
}

// ------------------------------------------------------------------ sen yokken
/** Oyuncu geri geldi: birikeni işliyor, ayrılık uzunsa satılmış şehirlerinden birinden bir olay getiriyor. */
export function comeBack(h: Holding, root: number, now: number): Holding {
  const next = touch(h, now);
  if (h.event || !h.cities.length || now - h.seen < HOLDING.away * HOUR) return next;
  const round = Math.floor(h.events / EVENT_IDS.length);
  const order = (n: number): EventId[] => stream(root, 'event', n).shuffle(EVENT_IDS);
  const list = order(round);
  // Yeni sıranın ilki, bitenin sonuncusu olmasın.
  if (round && list[0] === order(round - 1).at(-1)) [list[0], list[1]] = [list[1]!, list[0]!];
  const city = stream(root, 'event', round, h.events).int(h.cities.length);
  return { ...next, event: { id: list[h.events % EVENT_IDS.length]!, city }, events: h.events + 1 };
}

/** Olayın birinci seçeneğinin sermayesi. */
export const eventGain = (h: Holding): number => Math.max(HOLDING.event.min, Math.round(rateOf(h) * HOLDING.event.hours));

/** 0: sermaye. 1: sıradaki şehre yardım (bekleyen yardımın yerine). */
export function answer(h: Holding, n: 0 | 1): Holding | null {
  if (!h.event) return null;
  return n === 0 ? { ...h, event: null, capital: h.capital + eventGain(h) } : { ...h, event: null, help: EVENTS[h.event.id] };
}

/** Açılacak yol kalmayınca sermaye sıradaki şehre yardım alıyor; bekleyen yardım varken ikincisi yok. */
export const canBuyHelp = (h: Holding): boolean => h.opened.length === OPENING_IDS.length && !h.help;

export function buyHelp(h: Holding, id: HelpId): Holding | null {
  return canBuyHelp(h) && h.capital >= HOLDING.help ? { ...h, capital: h.capital - HOLDING.help, help: id } : null;
}

// ------------------------------------------------------------------ sıradaki şehir
/** Oyunda görülen holdinglerde birkaç deneme yetiyor. */
const OFFER_TRIES = 1000;

/** Üç aday: adı, rakibi, ilk kuralı farklı; en son açılan bina ya da uzmanlık en az birinde. Yenilemeyle değişmiyor. */
export function nextCities(h: Holding, root: number): Setup[] {
  const no = h.cities.length + 1;
  const pool = poolOf(h);
  const rng = stream(root, 'offers', no);
  const second: CitySize = h.cities.length < HOLDING.cityAfter ? 'town' : 'city';
  const sizes: CitySize[] = ['town', second, h.opened.includes('metro') ? 'metro' : second];
  const fresh = h.opened.map(describeOpening).map((o, i) => o.family ?? (o.kind === 'special' ? h.opened[i]! : null)).filter(Boolean).at(-1) as FamilyId | SpecialId | undefined;
  const late = h.cities.slice(-HOLDING.names).map((city) => city.name);
  const out: { setup: Setup; city: City }[] = [];
  for (let tries = 0; out.length < sizes.length; tries++) {
    const size = sizes[out.length]!;
    const setup: Setup = { kind: size === 'metro' ? 'metro' : 'town', seed: rng.int(0x7fffffff), no, pool, masters: [], rules: size === 'town' ? 1 : 2, fixedHands: false, edition: 3 };
    const city = cityOf(setup);
    // Uydurulmuş bir holdingin koşulları hiç tutmayabilir: sunucu orada kalmasın.
    const strict = tries < OFFER_TRIES;
    if (strict && (late.includes(city.name) || out.some((o) => o.city.rival === city.rival || o.city.name === city.name || o.city.rules[0] === city.rules[0]))) continue;
    if (strict && fresh && out.length === sizes.length - 1 && ![...out.map((o) => o.city), city].some((c) => ([...c.families, ...c.specials] as string[]).includes(fresh))) continue;
    out.push({ setup, city });
  }
  return out.map((o) => o.setup);
}

/** Seçilen şehre ustalar ve bekleyen yardımla başlamak. Takım olmuyorsa null. */
export function startCity(h: Holding, setup: Setup, masters: readonly MasterId[]): { holding: Holding; setup: Setup } | null {
  if (masters.length > Math.min(MAX_MASTERS, slots(h)) || new Set(masters).size !== masters.length || !masters.every((id) => h.masters.includes(id))) return null;
  return { holding: { ...h, help: null }, setup: { ...setup, masters: [...masters], ...(h.help ? { help: h.help } : {}) } };
}

// ------------------------------------------------------------------ kayıttan
const int = (x: unknown, min: number, max: number): x is number => Number.isInteger(x) && (x as number) >= min && (x as number) <= max;
const record = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const known = <T extends string>(x: unknown, all: readonly T[]): T[] => (Array.isArray(x) ? [...new Set(x.filter((id): id is T => all.includes(id as T)))] : []);
/** Eski oyunda görülebilecek en çok yıldızın çok üstü. */
export const MAX_PAST = 1e9;
/** Tarihin gösterebildiği en uzak an. */
const FAR = 8.64e15;

function readSold(x: unknown): Sold | null {
  const { no, name, value, rival, stars, size, look } = record(x);
  if (!int(no, 1, 1e6) || !int(name, 0, CITY_NAMES - 1) || !Number.isFinite(value) || !Number.isFinite(rival) || !int(stars, 1, 3)) return null;
  if (!CITY_SIZES.includes(size as CitySize) || typeof look !== 'string') return null;
  return { no, name, value: value as number, rival: rival as number, stars: stars as Sold['stars'], size: size as CitySize, look };
}

/** Kayıttaki holding: bozuk alan başlangıç değerine dönüyor, sağlamlar duruyor. */
export function readHolding(x: unknown, now: number): Holding {
  const { capital, opened, masters, owed, cities, stored, since, at, seen, event, events, help, past } = record(x);
  const time = (t: unknown): number => (Number.isFinite(t) && Math.abs(t as number) <= FAR ? (t as number) : now);
  const h: Holding = {
    capital: int(capital, 0, Number.MAX_SAFE_INTEGER) ? capital : 0,
    opened: [],
    masters: known(masters, MASTER_IDS),
    owed: int(owed, 0, 1e6) ? owed : 0,
    cities: Array.isArray(cities) ? cities.flatMap((city) => readSold(city) ?? []) : [],
    stored: Number.isFinite(stored) && (stored as number) >= 0 ? (stored as number) : 0,
    since: time(since),
    at: time(at),
    seen: time(seen),
    event: null,
    events: int(events, 0, 1e9) ? events : 0,
    help: HELP_IDS.includes(help as HelpId) ? (help as HelpId) : null,
    past: int(past, 0, MAX_PAST) ? past : null,
  };
  // Sırayla yeniden: koşulu sağlanmamış açılım (ailesiz uzmanlık) oyunda olamaz.
  for (const one of known(opened, OPENING_IDS)) if (!needsOf(h, one, poolOf(h).families)) h.opened.push(one);
  const { id, city } = record(event);
  if (EVENT_IDS.includes(id as EventId) && int(city, 0, h.cities.length - 1)) h.event = { id: id as EventId, city };
  return h;
}
