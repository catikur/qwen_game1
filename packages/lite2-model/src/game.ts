/**
 * Bir şehrin altı günü (docs/LITE-2-TASARIMI.md §4.1). Durum tek yönlü ilerliyor:
 *
 *   paper → (card → done) × 3 → night → paper … → end
 *
 * İlk şehirde gazete, rakip ve gece planı sırayla açılıyor (CITY_PLAN): gazete
 * yokken gün `card` ile başlıyor, plan yokken gecenin tek seçeneği düz gece.
 *
 * `apply` yeni bir durum döndürüyor, girdiye dokunmuyor. Zarların hepsi adlı
 * sıralardan (rng.ts): bir hamle sonraki eli, haberi, planı değiştirmiyor.
 */
import {
  BUILDINGS,
  CITY_PLAN,
  COLORS,
  EDITIONS,
  EXTRA_CARD,
  FRESH_PRICE,
  LAND_PRICE,
  LAST_NIGHT_PLANS,
  LEVEL_PRICE,
  MASTER_EFFECT,
  MAX_LEVEL,
  NEWS,
  NEWS_IDS,
  NEWS_ODDS,
  NIGHT_HOURS,
  PART_HOURS,
  PLAN_EFFECT,
  PLAN_IDS,
  RIVAL,
  RIVAL_SIZE,
  RULE_EFFECT,
  SALE_HOURS,
  SPECS,
  SPEC_EFFECT,
  START_CASH,
  STOCK_NEWS,
  UNIQUE,
  arrived,
  rivalBuilds,
  rivalGrowth,
  CHAINS,
  type BuildingId,
  type CityKind,
  type CitySize,
  type Edition,
  type HelpId,
  type Level,
  type MasterId,
  type NewsId,
  type PlanId,
  type RivalId,
  type ShopId,
  type SpecId,
} from './content';
import { canStand, describeCity, neighbours, type City, type Pool } from './city';
import { cityIncome, own, stocks, tileIncome, wholesaleOf, type Board, type Color, type OwnTile, type Reason, type RivalTile, type Tile, type TileIncome } from './income';
import { stream } from './rng';

export interface Setup {
  kind: CityKind;
  seed: number;
  /** Oyuncunun kaçıncı şehri: rakip buna göre sertleşiyor. */
  no: number;
  pool: Pool;
  masters: MasterId[];
  rules: 1 | 2;
  /** Haftanın şehri: el oyuncunun binasına göre düzeltilmiyor. */
  fixedHands: boolean;
  /** Holdingin olayından gelen yardım: o gece planı dün seçilmiş gibi, ilk gün. */
  help?: HelpId;
  /** İçeriğin baskısı (`EDITIONS`); yazmıyorsa ilki: Tur 125'ten önce başlanmış şehir. */
  edition?: 2 | 3;
}
const editionOf = (setup: Setup): Edition => setup.edition ?? 1;
/** Kurulumun büyüklüğü: iki kurallı kasaba tahtası "şehir". */
export const sizeOf = (setup: Setup): CitySize => (setup.kind === 'metro' ? 'metro' : setup.kind === 'town' && setup.rules === 2 ? 'city' : 'town');
/** Rakibin boş bir arsaya kurduğu binanın saatlik geliri: kendi gücü, şehrin türü, baskısı ve büyüklüğü. */
export function rivalStrength(setup: Setup, rival: RivalId): number {
  const edition = editionOf(setup);
  const book = EDITIONS[edition].rival;
  return RIVAL.base * RIVAL.power[rival] * CITY_PLAN[setup.kind].rival * book.all * (book[rival] ?? 1) * (edition >= 3 ? RIVAL_SIZE[sizeOf(setup)] : 1);
}
/** Kurulumun şehri. */
export const cityOf = (setup: Setup): City => describeCity(setup.seed, setup.pool, setup.rules, setup.kind, editionOf(setup), setup.no);

/**
 * Herkesin ilk şehri. Tohum elle seçildi: ilk el Fırın, Değirmen ve Evler;
 * meydanın yanında değirmene, onun yanında bereketli toprağa yer var. Yani ilk
 * günün dersi (tarla → değirmen → meydandaki fırın) bu haritada kurulabiliyor.
 */
export const FIRST_CITY: Setup = { kind: 'first', seed: 1694, no: 1, pool: { families: ['bread', 'coffee'], specials: ['house'] }, masters: [], rules: 1, fixedHands: false };

export interface Card {
  k: BuildingId;
  color?: Color;
  /** Elektronikçinin hediyesi: iki seviye birden, tek seviyenin fiyatına. */
  up?: true;
}
/** `card`: el açık. `done`: bu anın kartı oynandı ya da geçildi. */
export type Phase = 'paper' | 'card' | 'done' | 'night' | 'end';
export interface Paper {
  ids: NewsId[];
  /** Gerçek çıkacak başlık. Ekran öğlene kadar göstermemeli. */
  truth: NewsId;
  /** Gazeteci ustanın üstünü çizdiği başlık. */
  fake: NewsId | null;
  ready: NewsId | null;
}
export interface Game extends Board {
  setup: Setup;
  tiles: (Tile | null)[];
  phase: Phase;
  part: 0 | 1 | 2;
  cash: number;
  /** Bu sabahki arsa fiyatı: birinci günün kaç katı. */
  landPrice: number;
  hand: Card[];
  /** Bu anda kaç kez el dağıtıldı (0: ilki). */
  deals: number;
  /** Bugün alınan ek kart, yenileme ve kalan taşıma. */
  extra: number;
  fresh: number;
  moves: number;
  /** Bugün kullanılan hediye kart. */
  gifted: number;
  paper: Paper;
  plans: PlanId[];
  /** `next`: bu gece kuracağı arsalar. `offer`: Ela'nın bugün almak istediği binan ve peşin fiyatı. */
  rival: { cash: number; next: number[]; offer: { tile: number; price: number } | null };
}

export type Move =
  | ['ready', number]
  | ['place', number, number]
  | ['pass']
  | ['extra']
  | ['fresh']
  | ['move', number, number]
  | ['buyout', number]
  | ['deal']
  | ['sell', number]
  | ['spec', number, number]
  | ['next']
  | ['sleep', number];
/** `phase` sırası değil · `cash` para yetmiyor · `tile` o karoya olmaz · `card` öyle bir seçenek yok · `limit` hakkı bitti · `empty` satılacak mal ya da teklif yok. */
export type Refusal = 'phase' | 'cash' | 'tile' | 'card' | 'limit' | 'empty';
export type Outcome = { ok: true; game: Game } | { ok: false; reason: Refusal };

// ------------------------------------------------------------------ zarlar
/** Rakip o gece bir şey kuruyor mu. */
const building = (city: City, day: number): boolean => day >= CITY_PLAN[city.kind].opens.rival && rivalBuilds(city.rival, day, city.days) > 0;

/** `tipped`: dün gece muhabirle konuşuldu; bir yanlış başlık çizili geliyor. */
function drawPaper(setup: Setup, city: City, day: number, tipped: boolean): Paper {
  // Bir haber üst üste iki gün çıkmasın: tek günler destenin bir yarısından, çiftler öbüründen.
  const open = NEWS_IDS.slice(0, EDITIONS[editionOf(setup)].news).filter((id) => arrived(id, setup.no, editionOf(setup)) && (NEWS[id].needs.length === 0 || NEWS[id].needs.some((k) => city.deck.includes(k))));
  // Rakibin kurmayacağı gece onun kasasından söz edilmiyor (ilk şehrin ikinci günü, Can'ın ilk iki gecesi).
  const early = !building(city, day);
  const half = stream(setup.seed, 'news').shuffle(open).filter((id, i) => i % 2 === day % 2 && !(early && id === 'crunch'));
  const rng = stream(setup.seed, 'news', day);
  const ids = rng.shuffle(half).slice(0, NEWS_ODDS.length);
  const truth = rng.weighted(ids, (id) => NEWS_ODDS[ids.indexOf(id)]!);
  const fake = tipped || setup.masters.includes('journalist') ? rng.pick(ids.filter((id) => id !== truth)) : null;
  return { ids, truth, fake, ready: null };
}

function drawPlans(setup: Setup, city: City, day: number): PlanId[] {
  const book = PLAN_IDS.slice(0, EDITIONS[editionOf(setup)].plans).filter((id) => arrived(id, setup.no, editionOf(setup)));
  const idle = (id: PlanId): boolean =>
    (id === 'guard' && !building(city, day)) ||
    (id === 'poach' && !Array.from({ length: day - 1 }, (_, n) => n + 1).some((d) => building(city, d))) ||
    (id === 'tip' && setup.masters.includes('journalist'));
  const open = (day === city.days ? LAST_NIGHT_PLANS : PLAN_IDS).filter((id) => book.includes(id) && !idle(id));
  return stream(setup.seed, 'plans', day).shuffle(open).slice(0, 3);
}

/** Destenin o dağıtımdaki dizilişi: öndeki aile daha sık, seyrek aile daha az öne geliyor. */
function deckOrder(city: City, day: number, part: number, deal: number): Card[] {
  const rng = stream(city.seed, 'hand', day, part, deal);
  const color = stream(city.seed, 'color', day, part, deal).int(COLORS) as Color;
  const left = [...city.deck];
  const out: Card[] = [];
  while (left.length) {
    const k = rng.weighted(left, (id) => (BUILDINGS[id].family === city.common ? 4 : BUILDINGS[id].family === city.rare ? 2 : BUILDINGS[id].family ? 3 : 2));
    left.splice(left.indexOf(k), 1);
    out.push(k === 'boutique' ? { k, color } : { k });
  }
  return out;
}

/** Düzeltmesiz el: haftanın şehrinde herkes bunu görüyor. */
export function handAt(city: City, day: number, part: number, deal: number, size: number): Card[] {
  const order = deckOrder(city, day, part, deal);
  // Oyunun ilk eli her zaman bir hikâye anlatıyor: dükkân, tedarikçisi ve bir özel bina.
  if (day === 1 && part === 0 && deal === 0) {
    const [, process, shop] = CHAINS[city.common];
    const find = (k: BuildingId): Card => order.find((card) => card.k === k)!;
    return [find(shop), find(process), order.find((card) => BUILDINGS[card.k].role === 'special')!];
  }
  return order.slice(0, size);
}

// ------------------------------------------------------------------ yer ve fiyat
const has = (g: Game, k: BuildingId): boolean => g.tiles.some((tile) => own(tile)?.k === k);

export function canPlace(g: Game, k: BuildingId, i: number): boolean {
  if (!Number.isInteger(i) || i < 0 || i >= g.tiles.length || g.city.land[i] === 'water') return false;
  const tile = g.tiles[i];
  if (!tile) return canStand(g.city, k, i) && !(UNIQUE.includes(k) && has(g, k));
  const mine = own(tile);
  return !!mine && mine.k === k && mine.l < MAX_LEVEL;
}

/** Bina o arsaya taşınabilir mi (hak ayrı). */
export function canMove(g: Game, from: number, to: number): boolean {
  const mine = own(g.tiles[from]);
  return !!mine && g.tiles[to] === null && canStand(g.city, mine.k, to);
}

/** Kart konunca binanın seviyesi; `old` bugünkü (boş arsa 0). */
export function levelAfter(card: Card, old: number): Level {
  return Math.min(MAX_LEVEL, old + (card.up ? 2 : 1)) as Level;
}

/** Güncel kart fiyatı; `level` binanın bugünkü seviyesi (boş arsa 0). */
export function cardPrice(g: Game, k: BuildingId, level: number): number {
  let price = BUILDINGS[k].price * g.landPrice * LEVEL_PRICE[level]!;
  if (g.city.rules.includes('vertical') && level > 0) price *= RULE_EFFECT.verticalUpgrade;
  if (g.masters.includes('accountant')) price *= MASTER_EFFECT.accountantPrice;
  if (g.masters.includes('foreman') && ['raw', 'process'].includes(BUILDINGS[k].role)) price *= MASTER_EFFECT.foremanPrice;
  if (g.live?.id === 'subsidy') price *= NEWS.subsidy.times![g.live.ready ? 1 : 0];
  if (g.boost === 'wholesale') price *= PLAN_EFFECT.wholesalePrice;
  return Math.round(price);
}

/** Aynı gün her ek kart öncekinin iki katı; simsar ilkini ucuza getiriyor. */
export function extraCost(g: Game): number {
  let price = EXTRA_CARD.price * g.landPrice;
  for (let n = 0; n < g.extra; n++) price *= EXTRA_CARD.growth;
  if (g.extra === 0 && g.masters.includes('trader')) price *= MASTER_EFFECT.traderPrice;
  if (g.city.rules.includes('fair')) price *= RULE_EFFECT.fair;
  return Math.round(price);
}

/** Günde bir yenileme bedava, sonrakiler ek kart gibi giderek pahalı. */
export function freshCost(g: Game): number {
  if (g.fresh === 0) return 0;
  let price = FRESH_PRICE * g.landPrice;
  for (let n = 1; n < g.fresh; n++) price *= EXTRA_CARD.growth;
  return Math.round(price);
}

/** Kart kurulu bir şeye uyuyor mu: seviye atlatıyor ya da zincirin eksik halkası. */
export function fits(g: Game, k: BuildingId): boolean {
  if (g.tiles.some((tile, i) => own(tile)?.k === k && canPlace(g, k, i))) return true;
  const family = BUILDINGS[k].family;
  if (!family || !g.tiles.some((tile, i) => !tile && canPlace(g, k, i))) return false;
  return !has(g, k) && CHAINS[family].some((id) => id !== k && has(g, id));
}

function dealHand(g: Game): void {
  const size = g.boost === 'scout' ? PLAN_EFFECT.scoutCards : 3;
  g.hand = handAt(g.city, g.day, g.part, g.deals, size);
  if (!g.setup.fixedHands) mendHand(g, size);
  giveGift(g);
}

/** Bugün kaç hediye kart oynanabilir: elektronikçi varsa bir (laboratuvarsa iki), eğitimden sonraki gün bir tane daha. */
function giftsToday(g: Game): number {
  const lab = g.tiles.some((tile) => own(tile)?.spec === 'lab');
  return (lab ? SPEC_EFFECT.lab : has(g, 'electronics') ? 1 : 0) + (g.boost === 'training' ? 1 : 0);
}

/** Hediye hakkı varken elde bir kart hediyeli: iki seviyeye yeri olanlardan biri. */
function giveGift(g: Game): void {
  if (g.gifted >= giftsToday(g)) return;
  const roomy = g.hand.flatMap((card, n) => (g.tiles.some((tile, i) => canPlace(g, card.k, i) && (own(tile)?.l ?? 0) < MAX_LEVEL - 1) ? [n] : []));
  if (!roomy.length) return;
  const lucky = stream(g.city.seed, 'gift', g.day, g.part, g.deals).pick(roomy);
  g.hand = g.hand.map((card, n) => (n === lucky ? { ...card, up: true } : card));
}

function mendHand(g: Game, size: number): void {
  // Holdingde iki kural (§4.2): elde en az bir kart uyuyor, en az biri alınabiliyor.
  const spots = (k: BuildingId): number[] => g.tiles.flatMap((_, i) => (canPlace(g, k, i) ? [i] : []));
  const placeable = deckOrder(g.city, g.day, g.part, g.deals).filter((card) => spots(card.k).length > 0);
  const payable = (card: Card): boolean => spots(card.k).some((i) => cardPrice(g, card.k, own(g.tiles[i])?.l ?? 0) <= g.cash);
  const suits = (card: Card): boolean => fits(g, card.k);
  const inHand = (card: Card): boolean => g.hand.some((h) => h.k === card.k);
  g.hand = g.hand.filter((card) => spots(card.k).length > 0);
  for (const card of placeable) if (g.hand.length < size && !inHand(card)) g.hand.push(card);
  /** Elde kurala uyan yoksa, dizilişte uyan ilk kart son sıraya geçiyor; `keep` öbür kuralın kartını koruyor. */
  const ensure = (rule: (card: Card) => boolean, keep: (card: Card) => boolean): void => {
    if (g.hand.some(rule)) return;
    const card = placeable.find(rule);
    if (!card) return;
    let at = g.hand.length - 1;
    if (g.hand.filter(keep).length === 1 && keep(g.hand[at]!) && !keep(card)) at -= 1;
    g.hand[at] = card;
  };
  ensure(suits, () => false);
  const both = placeable.find((card) => suits(card) && payable(card));
  if (!g.hand.some(payable) && both) g.hand[g.hand.length - 1] = both;
  else ensure(payable, suits);
}

// ------------------------------------------------------------------ akış
const NO_PAPER: Paper = { ids: [], truth: NEWS_IDS[0], fake: null, ready: null };

function startDay(g: Game): void {
  const { opens } = CITY_PLAN[g.city.kind];
  g.part = 0;
  g.hand = [];
  g.deals = 0;
  g.extra = 0;
  g.fresh = 0;
  g.moves = (g.masters.includes('estate') ? MASTER_EFFECT.estateMoves : 1) + g.tiles.reduce((sum, tile) => sum + (own(tile)?.k === 'cityhall' ? own(tile)!.l : 0), 0);
  g.gifted = 0;
  g.live = null;
  // Onda bire yuvarlı: ekrandaki sayı ile hesap aynı olsun.
  // İlk gün hep 1: mimarın hazır binaları ilk dükkânı pahalandırmasın.
  const income = g.day === 1 ? 0 : cityIncome(g, 'calm').total;
  g.landPrice = Math.max(g.landPrice, Math.round(10 + (income * 10) / (LAND_PRICE.income + income / LAND_PRICE.ease)) / 10);
  g.paper = g.day < opens.paper ? NO_PAPER : drawPaper(g.setup, g.city, g.day, g.boost === 'tip');
  g.plans = g.day < opens.plans ? [] : drawPlans(g.setup, g.city, g.day);
  g.phase = g.paper.ids.length ? 'paper' : 'card';
  g.rival = { ...g.rival, next: g.day < opens.rival ? [] : chooseSites(g), offer: makeOffer(g) };
  if (g.phase === 'card') dealHand(g);
}

export function newGame(setup: Setup): Game {
  const city = cityOf(setup);
  const g: Game = {
    setup,
    city,
    tiles: Array(city.size * city.size).fill(null),
    masters: setup.masters,
    day: 1,
    live: null,
    boost: setup.help ?? null,
    phase: 'paper',
    part: 0,
    cash: START_CASH,
    landPrice: 1,
    hand: [],
    deals: 0,
    extra: 0,
    fresh: 0,
    moves: 1,
    gifted: 0,
    paper: NO_PAPER,
    plans: [],
    rival: { cash: 0, next: [], offer: null },
  };
  if (setup.masters.includes('architect')) {
    // Eski mahalle: ilk elin zincirine yarayan hazır binalar.
    const [raw, process] = CHAINS[city.common];
    const spots = stream(setup.seed, 'masters').shuffle(g.tiles.flatMap((_, i) => (city.land[i] ? [] : [i])));
    // Liman yalnız kıyıda durur, bu arsalar rastgele: yerine öbür özel bina.
    const old: BuildingId[] = [process, raw, city.specials.find((k) => k !== 'harbor')!];
    old.slice(0, MASTER_EFFECT.architectBuildings).forEach((k, i) => (g.tiles[spots[i]!] = { k, l: 1 }));
  }
  startDay(g);
  return g;
}

/** Stoktaki malın bugünkü toptan değeri. */
export function stockWorth(g: Game, i: number): number {
  const tile = own(g.tiles[i]);
  if (!tile?.stock) return 0;
  const steps = wholesaleOf(tile);
  const waited = Math.min(steps.length - 1, g.day - (tile.since ?? g.day));
  const news = g.live?.id === STOCK_NEWS[tile.k] ? NEWS[g.live!.id].times![g.live!.ready ? 1 : 0] : 1;
  return tile.stock * steps[waited]! * news;
}

/**
 * Zamanı ilerletmenin kasaya getireceği, kazandıran binalara bölünmüş: çeyrek
 * gün ya da `plan` seçilirse gece. Stoklayan dükkân yalnız malı satıldığında
 * sayılıyor: oto bayi akşam bitince, şehrin son gecesi hepsi.
 */
export function stepGain(g: Game, plan: PlanId | null = null): { hours: number; total: number; tiles: [number, number][] } {
  const night = g.phase === 'night';
  const hours = night ? myNight(g) : PART_HOURS;
  const times = night && plan === 'shift' ? PLAN_EFFECT.shift : 1;
  const after: Game = { ...g, tiles: [...g.tiles] };
  earn(after, hours, times);
  const { rates } = cityIncome(g);
  const tiles = g.tiles.flatMap((tile, i): [number, number][] => {
    const t = own(tile);
    if (!t) return [];
    const sold = night ? g.day >= g.city.days : g.part === 2 && t.k === 'dealer';
    const gain = (stocks(t) ? 0 : rates[i]! * hours * times) + (sold ? stockWorth(after, i) : 0);
    return gain > 0 ? [[i, gain]] : [];
  });
  const poached = night && plan === 'poach' ? poach(g) : 0;
  return { hours, total: tiles.reduce((sum, [, x]) => sum + x, 0) + poached, tiles };
}

function sellStock(g: Game, i: number): void {
  g.cash += stockWorth(g, i);
  g.tiles[i] = { ...(g.tiles[i] as OwnTile), stock: 0, since: g.day };
}

/** Gelirin saatlerini işletiyor: nakit kasaya, stoklayan dükkânınki stoğa. */
function earn(g: Game, hours: number, times = 1): void {
  const { cash, rates } = cityIncome(g);
  g.cash += cash * hours * times;
  g.tiles.forEach((tile, i) => {
    const t = own(tile);
    if (t && stocks(t)) g.tiles[i] = { ...t, stock: (t.stock ?? 0) + rates[i]! * hours * times, since: t.stock ? t.since! : g.day };
  });
}

/** Rakibin binalarının o güne kadarki büyümesi. */
function rivalGrown(g: Game, day: number): number {
  let growth = 1;
  const daily = rivalGrowth(g.setup.no, editionOf(g.setup)) ** CITY_PLAN[g.city.kind].pace;
  for (let d = 1; d < day; d++) growth *= daily;
  return growth;
}

const rivalAt = (g: Game, i: number): RivalTile | null => {
  const tile = g.tiles[i];
  return tile && 'rival' in tile ? tile : null;
};
/** Selin'in yan yana binaları birbirini güçlendiriyor. */
const pairs = (g: Game, i: number): RivalTile[] => (g.city.rival === 'selin' ? neighbours(i, g.city.size).flatMap((j) => rivalAt(g, j) ?? []) : []);
/** Binanın büyümeden önceki saatlik geliri. */
const rivalBase = (g: Game, i: number): number => (rivalAt(g, i)?.rate ?? 0) * (1 + RIVAL.pair * pairs(g, i).length);

/** Rakibin bir binasının bugünkü saatlik geliri. */
export const rivalTileRate = (g: Game, i: number): number => rivalGrown(g, g.day) * rivalBase(g, i);

/** Rakibin saatlik geliri: binaları her gün büyüyor. */
export function rivalRate(g: Game): number {
  return rivalGrown(g, g.day) * g.tiles.reduce((sum, _, i) => sum + rivalBase(g, i), 0);
}

export const nightHours = (g: Game): number => NIGHT_HOURS * (g.city.rules.includes('nightlife') ? RULE_EFFECT.nightlife : 1);
/** Senin gecen: gececi usta uzatıyor. */
const myNight = (g: Game): number => nightHours(g) * (g.masters.includes('nightowl') ? MASTER_EFFECT.nightowl : 1);
/** `poach` planı bu gece rakipten kaç lira getirir. */
const poach = (g: Game): number => rivalRate(g) * nightHours(g) * PLAN_EFFECT.poach;

/**
 * Rakibin binasını satın alıp yıkmanın bedeli: binanın ona şehrin sonuna kadar
 * getireceği (satış değeriyle) × `RIVAL.buyout`. Yalnız o günkü gelire baksaydı
 * erken satın almak neredeyse bedava yıldız olurdu. Senden aldığını ödediğinden
 * ucuza vermiyor: satıp geri almak bedava paraydı.
 */
export function buyoutCost(g: Game, i: number): number {
  const tile = rivalAt(g, i);
  if (!tile) return 0;
  // Bina gidince komşularının ondan aldığı pay da gidiyor.
  const lost = rivalBase(g, i) + pairs(g, i).reduce((sum, near) => sum + near.rate * RIVAL.pair, 0);
  const today = (g.phase === 'night' ? 0 : (3 - g.part) * PART_HOURS) + nightHours(g);
  let worth = today * rivalGrown(g, g.day) + SALE_HOURS * rivalGrown(g, g.city.days);
  for (let day = g.day + 1; day <= g.city.days; day++) worth += (3 * PART_HOURS + nightHours(g)) * rivalGrown(g, day);
  const half = (g.live?.id === 'crunch' && g.live.ready ? NEWS.crunch.times![1] : 1) * (g.masters.includes('estate') && editionOf(g.setup) >= 3 ? MASTER_EFFECT.estateBuyout : 1);
  return Math.max(tile.paid ?? 0, Math.round(lost * worth * RIVAL.buyout * half));
}

/** Bu gece hiçbir işe yaramayacak plan: bekçinin koruyacağı boş bayraklı arsa ya da müşterisi çekilecek bina yok. */
export const idlePlan = (g: Game, id: PlanId): boolean =>
  (id === 'guard' && (g.live?.id === 'crunch' || g.rival.next.every((flag) => !!g.tiles[flag]))) || (id === 'poach' && rivalRate(g) <= 0);

/** Başlıkların gerçek olma olasılığı. Biri çizilince onunki kalanlara kendi oranlarında dağılıyor. */
export function paperOdds({ ids, fake }: Paper): number[] {
  const odds = ids.map((id, n): number => (id === fake ? 0 : NEWS_ODDS[n]!));
  const all = odds.reduce((sum, x) => sum + x, 0);
  return fake ? odds.map((x) => x / all) : odds;
}

/** Binanın sakin günde şehre kattığı saatlik gelir. */
function worthOf(g: Game, i: number): number {
  return cityIncome(g, 'calm').total - cityIncome({ ...g, tiles: g.tiles.map((tile, j) => (j === i ? null : tile)) }, 'calm').total;
}

/** Ela çift günlerin sabahı bir binana talip: fiyatı, binanın bugünkü geliriyle satışa kadar getireceğinin katı (`RIVAL.offer`). */
function makeOffer(g: Game): Game['rival']['offer'] {
  if (g.city.rival !== 'ela' || g.day % 2) return null;
  const wanted = g.tiles.flatMap((tile, i) => (own(tile) && !UNIQUE.includes(own(tile)!.k) && worthOf(g, i) >= 1 ? [i] : []));
  if (!wanted.length) return null;
  const rng = stream(g.city.seed, 'offer', g.day);
  const tile = rng.pick(wanted);
  const left = g.city.days - g.day;
  const hours = 3 * PART_HOURS * (left + 1) + nightHours(g) * (left + 1) + SALE_HOURS;
  return { tile, price: Math.round(worthOf(g, tile) * hours * (RIVAL.offer.min + (RIVAL.offer.max - RIVAL.offer.min) * rng.next())) };
}

/** Rakibin bir binası; Aras en iyi dükkânını kopyalıyor. */
function rivalTile(g: Game, i: number, power = 1): RivalTile {
  const tile: RivalTile = { rival: true, copy: null, rate: rivalStrength(g.setup, g.city.rival) * power * (g.city.land[i] === 'plaza' ? RIVAL.plaza : 1) };
  if (g.city.rival === 'aras') {
    const shops = g.tiles.flatMap((t) => (own(t) && BUILDINGS[own(t)!.k].role === 'shop' ? [own(t)!] : []));
    tile.copy = shops.length ? shops.reduce((a, b) => (b.l > a.l ? b : a)).k : null;
  }
  return tile;
}

/** Bu gece kuracağı arsalar: sabahtan bayrakla belli. İkincisini seçerken birincisi kurulmuş sayılıyor. */
function chooseSites(g: Game): number[] {
  const out: number[] = [];
  const tiles = [...g.tiles];
  for (let n = rivalBuilds(g.city.rival, g.day, g.city.days); n > 0; n--) {
    const site = chooseSite({ ...g, tiles });
    if (site === null) break;
    tiles[site] = rivalTile(g, site);
    out.push(site);
  }
  return out;
}

/** Rakibin en beğendiği boş arsa; `closed` olanlara bakmıyor. Yer yoksa null. */
function chooseSite(g: Game, closed: readonly number[] = []): number | null {
  const shops = g.tiles.flatMap((tile, i) => (own(tile) && BUILDINGS[own(tile)!.k].role === 'shop' ? [i] : []));
  if (g.masters.includes('lawyer')) {
    // Avukat: binalarının yanı kapalı; başka boş yer kalmadıysa oraya da kuruyor.
    const barred = [...new Set([...closed, ...g.tiles.flatMap((tile, i) => (own(tile) ? neighbours(i, g.city.size) : []))])];
    const free = g.tiles.some((tile, i) => !tile && !barred.includes(i) && g.city.land[i] !== 'water');
    if (free) closed = barred;
  }
  let best: number | null = null;
  let bestScore = -Infinity;
  g.tiles.forEach((tile, i) => {
    if (tile || closed.includes(i) || g.city.land[i] === 'water') return;
    // Arsanın kendi zarı: başka arsanın dolması puanını değiştirmiyor.
    let score = stream(g.city.seed, 'rival', g.day, i).next() * 2 + (g.city.land[i] === 'plaza' ? 6 : 0);
    score += pairs(g, i).length * 3;
    for (const j of neighbours(i, g.city.size)) {
      const at = own(g.tiles[j]);
      if (!at) continue;
      if (g.city.rival === 'deniz' && shops.includes(j)) score += at.l * (at.k === 'boutique' ? 6 : 5);
      if (g.city.rival === 'kemal') score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

function buildRival(g: Game, guarded: boolean): void {
  for (const flag of g.rival.next) {
    // Bayraklı arsa bekçili ya da dolu: başka yere, daha küçük kuruyor.
    const shut = guarded || !!g.tiles[flag];
    const site = shut ? chooseSite(g, g.rival.next) : flag;
    if (site !== null) g.tiles[site] = rivalTile(g, site, shut ? RIVAL.displaced : 1);
  }
}

function night(g: Game, plan: PlanId | null): void {
  earn(g, myNight(g), plan === 'shift' ? PLAN_EFFECT.shift : 1);
  const taken = plan === 'poach' ? poach(g) : 0;
  g.cash += taken;
  g.rival = { ...g.rival, cash: g.rival.cash + rivalRate(g) * nightHours(g) - taken };
  if (g.live?.id !== 'crunch') buildRival(g, plan === 'guard');
  if (g.day >= g.city.days) {
    // Satış günü: kalan mal da toptancıya gidiyor.
    g.tiles.forEach((_, i) => {
      if (stockWorth(g, i) > 0) sellStock(g, i);
    });
    g.live = null;
    g.boost = null;
    g.hand = [];
    g.phase = 'end';
    return;
  }
  g.boost = plan;
  g.day += 1;
  startDay(g);
}

const refuse = (reason: Refusal): Outcome => ({ ok: false, reason });

export function apply(game: Game, move: Move): Outcome {
  const g: Game = { ...game, tiles: [...game.tiles] };
  const done: Outcome = { ok: true, game: g };
  const playing = g.phase === 'card' || g.phase === 'done';
  switch (move[0]) {
    case 'ready': {
      if (g.phase !== 'paper') return refuse('phase');
      const id = g.paper.ids[move[1]];
      if (!id) return refuse('card');
      g.paper = { ...g.paper, ready: id };
      if (g.city.rules.includes('earlynews')) turnOut(g);
      g.phase = 'card';
      dealHand(g);
      return done;
    }
    case 'place': {
      if (g.phase !== 'card') return refuse('phase');
      const card = g.hand[move[1]];
      const i = move[2];
      if (!card) return refuse('card');
      if (!canPlace(g, card.k, i)) return refuse('tile');
      const old = own(g.tiles[i]);
      const cost = cardPrice(g, card.k, old?.l ?? 0);
      if (cost > g.cash) return refuse('cash');
      g.cash -= cost;
      const l = levelAfter(card, old?.l ?? 0);
      g.tiles[i] = { ...(old ?? {}), k: card.k, l, ...(card.color === undefined ? {} : { color: card.color }) };
      if (card.up) g.gifted += 1;
      // Belediye'nin taşıma hakkı kurulduğu gün başlıyor.
      if (card.k === 'cityhall') g.moves += l - (old?.l ?? 0);
      g.phase = 'done';
      return done;
    }
    case 'pass':
      if (g.phase !== 'card') return refuse('phase');
      g.phase = 'done';
      return done;
    case 'extra': {
      if (g.phase !== 'done') return refuse('phase');
      const cost = extraCost(g);
      if (cost > g.cash) return refuse('cash');
      g.cash -= cost;
      g.extra += 1;
      g.deals += 1;
      g.phase = 'card';
      dealHand(g);
      return done;
    }
    case 'fresh': {
      if (g.phase !== 'card') return refuse('phase');
      const cost = freshCost(g);
      if (cost > g.cash) return refuse('cash');
      g.cash -= cost;
      g.fresh += 1;
      g.deals += 1;
      dealHand(g);
      return done;
    }
    case 'move': {
      if (!playing) return refuse('phase');
      const [, from, to] = move;
      if (!canMove(g, from, to)) return refuse('tile');
      if (g.moves < 1) return refuse('limit');
      g.moves -= 1;
      g.tiles[to] = g.tiles[from]!;
      g.tiles[from] = null;
      // Eleştirmen dükkânı övdü, arsayı değil.
      if (g.live?.tile === from) g.live = { ...g.live, tile: to };
      if (g.rival.offer?.tile === from) g.rival = { ...g.rival, offer: { ...g.rival.offer, tile: to } };
      return done;
    }
    case 'buyout': {
      if (!playing) return refuse('phase');
      const tile = g.tiles[move[1]];
      if (!tile || !('rival' in tile)) return refuse('tile');
      const cost = buyoutCost(g, move[1]);
      if (cost > g.cash) return refuse('cash');
      g.cash -= cost;
      g.tiles[move[1]] = null;
      return done;
    }
    case 'deal': {
      if (!playing) return refuse('phase');
      const { offer } = g.rival;
      if (!offer) return refuse('empty');
      // Birikmiş mal seninle kalıyor: bina onsuz el değiştiriyor.
      g.cash += offer.price + stockWorth(g, offer.tile);
      g.tiles[offer.tile] = null;
      g.tiles[offer.tile] = { ...rivalTile(g, offer.tile, RIVAL.offer.rate), paid: offer.price };
      g.rival = { ...g.rival, offer: null };
      return done;
    }
    case 'spec': {
      if (!playing && g.phase !== 'night') return refuse('phase');
      const [, i, n] = move;
      if (!specReady(g, i)) return refuse('tile');
      const spec = specsOf(g, i)[n];
      if (!spec) return refuse('card');
      g.tiles[i] = { ...own(g.tiles[i])!, spec };
      return done;
    }
    case 'sell':
      if (!playing && g.phase !== 'night') return refuse('phase');
      if (own(g.tiles[move[1]])?.k === 'dealer') return refuse('tile');
      if (stockWorth(g, move[1]) <= 0) return refuse('empty');
      sellStock(g, move[1]);
      return done;
    case 'next': {
      if (g.phase !== 'done') return refuse('phase');
      earn(g, PART_HOURS);
      g.rival = { ...g.rival, cash: g.rival.cash + rivalRate(g) * PART_HOURS };
      if (g.part === 2) {
        // Oto bayi gün boyu biriktirdiğini akşam kapanırken toplu satıyor.
        g.tiles.forEach((tile, i) => {
          if (own(tile)?.k === 'dealer') sellStock(g, i);
        });
        g.phase = 'night';
        g.hand = [];
        return done;
      }
      g.part = (g.part + 1) as 1 | 2;
      // Erken baskıda haber sabahtan belli; yalnız dükkânı bulamayan yazar öğlen bir daha bakıyor.
      if (g.part === 1 && (!g.live || (g.live.id === 'critic' && g.live.tile < 0))) turnOut(g);
      g.deals = 0;
      g.phase = 'card';
      dealHand(g);
      return done;
    }
    case 'sleep': {
      if (g.phase !== 'night') return refuse('phase');
      const plan = g.plans[move[1]];
      if (!plan && (g.plans.length || move[1] !== 0)) return refuse('card');
      night(g, plan ?? null);
      return done;
    }
  }
}

/** Öğlen (erken baskıda sabah): üç başlıktan biri gerçek oluyor. */
function turnOut(g: Game): void {
  if (!g.paper.ids.length) return;
  const id = g.paper.truth;
  let tile = -1;
  if (id === 'critic') {
    // Yemek yazarı en çok kazanan dükkâna geliyor.
    let best = 0;
    g.tiles.forEach((t, i) => {
      if (!own(t) || BUILDINGS[own(t)!.k].role !== 'shop') return;
      const { rate } = tileIncome(g, i);
      if (rate > best) {
        best = rate;
        tile = i;
      }
    });
  }
  g.live = { id, ready: g.paper.ready === id, tile };
}

/** Binanın seçebileceği iki uzmanlık; dükkân değilse boş. */
export const specsOf = (g: Game, i: number): readonly SpecId[] => SPECS[own(g.tiles[i])?.k as ShopId] ?? [];

/** Bu şehirde o dükkân üçüncü seviyede uzmanlaşıyor: baskıda var ve ailesininki açılmış. */
export function specOpen({ setup }: Pick<Game, 'setup'>, k: BuildingId): boolean {
  const { specs } = setup.pool;
  return EDITIONS[editionOf(setup)].specs && k in SPECS && (!specs || specs.includes(BUILDINGS[k].family!));
}

/** Bu dükkân uzmanlığını şimdi seçebilir: üçüncü seviyede ve daha seçmemiş. */
export function specReady(g: Game, i: number): boolean {
  const mine = own(g.tiles[i]);
  return !!mine && mine.l >= MAX_LEVEL && !mine.spec && specOpen(g, mine.k);
}

/** Uzmanlık seçilince şehrin saatlik geliri ne kadar değişir: sakin günde ve bugün. */
export function specPreview(g: Game, i: number, n: 0 | 1): { delta: number; today: number } {
  const next: Board = { ...g, tiles: g.tiles.map((tile, j) => (j === i ? { ...own(tile)!, spec: specsOf(g, i)[n]! } : tile)) };
  return { delta: cityIncome(next, 'calm').total - cityIncome(g, 'calm').total, today: cityIncome(next).total - cityIncome(g).total };
}

export interface Change {
  /** Sakin günün gelirine kattığı: şehrin değeri buna bakıyor. */
  delta: number;
  own: TileIncome;
  others: { tile: number; delta: number }[];
  /** Bugünkü geliri ne kadar değiştiriyor ve sakin günden farkının nedenleri (haber, moda, el ilanı). */
  today: { delta: number; reasons: Reason[] };
}
export interface Preview extends Change {
  cost: number;
  /** Kart konunca binanın seviyesi (hediye kart iki seviye). */
  level: Level;
}
/** Kartı koymadan önce: bedeli, gelirin farkı ve hangi binanın saatlik gelirini ne kadar değiştirdiği. Koyulamıyorsa null. */
export function preview(g: Game, card: number, i: number): Preview | null {
  const picked = g.hand[card];
  if (g.phase !== 'card' || !picked || !canPlace(g, picked.k, i)) return null;
  const old = own(g.tiles[i]);
  const tiles = [...g.tiles];
  const level = levelAfter(picked, old?.l ?? 0);
  tiles[i] = { ...(old ?? {}), k: picked.k, l: level, ...(picked.color === undefined ? {} : { color: picked.color }) };
  const next: Board = { ...g, tiles };
  return { cost: cardPrice(g, picked.k, old?.l ?? 0), level, ...change(g, next, i) };
}

/** İki tahtanın farkı; `i` konan ya da taşınan binanın yeni yeri, `from` eskisi. */
function change(g: Game, next: Board, i: number, from = i): Change {
  const before = cityIncome(g, 'calm');
  const after = cityIncome(next, 'calm');
  const others = after.rates.flatMap((rate, j) => (j !== i && j !== from && Math.abs(rate - before.rates[j]!) > 1e-9 ? [{ tile: j, delta: rate - before.rates[j]! }] : []));
  const calm = tileIncome(next, i, 'calm');
  const reasons = tileIncome(next, i).reasons.filter((r) => !calm.reasons.some((c) => c.code === r.code && c.value === r.value));
  const today = { delta: cityIncome(next).total - cityIncome(g).total, reasons };
  return { delta: after.total - before.total, own: calm, others, today };
}

/** Binayı taşımadan önce: gelirin farkı. Taşıma hakkına bakmıyor; oraya taşınamıyorsa null. */
export function movePreview(g: Game, from: number, to: number): Change | null {
  if (!canMove(g, from, to)) return null;
  const tiles = [...g.tiles];
  tiles[to] = tiles[from]!;
  tiles[from] = null;
  const live = g.live?.tile === from ? { ...g.live, tile: to } : g.live;
  return change(g, { ...g, tiles, live }, to, from);
}

/** Ela'nın teklifi kabul edilirse: kasaya girecek para (birikmiş malıyla) ve şehrin sakin günde yitireceği gelir. */
export function dealPreview(g: Game): { tile: number; cash: number; delta: number } | null {
  const { offer } = g.rival;
  if (!offer) return null;
  const tiles = g.tiles.map((tile, i) => (i === offer.tile ? rivalTile(g, i, RIVAL.offer.rate) : tile));
  return { tile: offer.tile, cash: offer.price + stockWorth(g, offer.tile), delta: cityIncome({ ...g, tiles }, 'calm').total - cityIncome(g, 'calm').total };
}

/** Değer: kasa + sakin günün gelirinden `SALE_HOURS` saat; rakibinki de aynı ölçüyle. */
export function result(g: Game): { value: number; rival: number; stars: 1 | 2 | 3 } {
  const stock = g.tiles.reduce((sum, _, i) => sum + stockWorth({ ...g, live: null }, i), 0);
  const value = g.cash + stock + cityIncome(g, 'calm').total * SALE_HOURS;
  const rival = g.rival.cash + rivalRate(g) * SALE_HOURS;
  return { value, rival, stars: value >= rival * 2 ? 3 : value > rival ? 2 : 1 };
}
