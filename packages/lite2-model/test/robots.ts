/**
 * Robotlar: dengeyi ölçen oyuncular (docs/LITE-2-TASARIMI.md §8). Kuralları
 * yalnız paketin dışa açtıklarıyla görüyorlar; ekranın gördüğünden fazlasını
 * (gazetenin doğrusu, gelecek eller) kullanmıyorlar.
 */
import {
  BUILDINGS,
  CHAINS,
  EDITIONS,
  FASHION,
  NEWS,
  NEWS_ODDS,
  NIGHT_HOURS,
  PART_HOURS,
  PLAN_EFFECT,
  RIVAL,
  SALE_HOURS,
  SPEC_EFFECT,
  apply,
  buyoutCost,
  canMove,
  canPlace,
  cardPrice,
  cityIncome,
  extraCost,
  freshCost,
  specPreview,
  specReady,
  specsOf,
  rivalRate,
  nightHours,
  tileIncome,
  levelAfter,
  neighbours,
  newGame,
  own,
  result,
  stockWorth,
  stream,
  type BuildingId,
  type FamilyId,
  type Game,
  type Move,
  type PlanId,
  type Rng,
  type Setup,
  type SpecId,
} from '../src/index';

export type RobotName = 'novice' | 'average' | 'planner' | 'buyer' | 'guard' | 'poach' | 'training' | 'tip' | 'blocker' | 'mover' | 'neighbour' | FamilyId;
export interface Played {
  game: Game;
  stars: 1 | 2 | 3;
  value: number;
  rival: number;
  /** Gelirin en çok geldiği aile; dükkânsız şehirde null. */
  mainFamily: FamilyId | null;
  /** Dağıtılan el, ve içinde kurulabilen (yeri ve parası olan) kart bulunmayan el. */
  hands: number;
  dead: number;
  picks: number;
  /** Her günün sonunda saatlik sakin gelir. */
  days: number[];
}

interface Option {
  card: number;
  tile: number;
  k: BuildingId;
  cost: number;
}

function options(g: Game): Option[] {
  return g.hand.flatMap(({ k }, card) =>
    g.tiles.flatMap((tile, i) => {
      if (!canPlace(g, k, i)) return [];
      const cost = cardPrice(g, k, own(tile)?.l ?? 0);
      return cost <= g.cash ? [{ card, tile: i, k, cost }] : [];
    }),
  );
}

/** Kart konunca sakin gelirin yenisi. */
function incomeWith(g: Game, o: Option): number {
  const tiles = [...g.tiles];
  tiles[o.tile] = { k: o.k, l: levelAfter(g.hand[o.card]!, own(tiles[o.tile])?.l ?? 0) };
  return cityIncome({ ...g, tiles }, 'calm').total;
}

/** Zincirin yarınki değeri: bugün gelir getirmeyen ama yer açan yerleşim. */
function potential(g: Game, o: Option, income: number, focus: FamilyId | 'special' | null): number {
  const near = neighbours(o.tile, g.city.size);
  const free = near.filter((j) => !g.tiles[j] && g.city.land[j] !== 'water').length;
  const has = (k: BuildingId): boolean => near.some((j) => own(g.tiles[j])?.k === k);
  const { role, family } = BUILDINGS[o.k];
  const base = (income * 0.06 + 14) * ((g.city.days - g.day) / g.city.days);
  let value = 0;
  if (role === 'shop') value += Math.min(free, 2) * base * 0.6;
  if (role === 'process') value += (has(CHAINS[family!][0]) ? 1 : 0.4) * Math.min(free, 3) * base;
  if (role === 'raw' && has(CHAINS[family!][1])) value += base * 1.2;
  if (role === 'special') value += free * base * 0.35;
  if (focus && (focus === 'special' ? role === 'special' : family === focus)) value += base * 3;
  return value;
}

/** Düşünen robotların kartı: gelir + yarının yeri; parasını çıkarmayan kart geçiliyor. */
function bestOption(g: Game, list: Option[], focus: FamilyId | 'special' | null): Option | null {
  const income = cityIncome(g, 'calm').total;
  const left = hoursLeft(g);
  let best: Option | null = null;
  let bestScore = 0;
  for (const o of list) {
    const score = incomeWith(g, o) - income + potential(g, o, income, focus);
    if (score > bestScore && score * left > o.cost) {
      bestScore = score;
      best = o;
    }
  }
  return best;
}

/** `planner` gibi oynayıp tek bir kestirmeyi deneyenler: hiçbiri belirgin daha iyi çıkmamalı. */
export const TRICKS: readonly RobotName[] = ['planner', 'buyer', 'guard', 'poach', 'training', 'tip', 'blocker'];

/** Bugün başından satışa kadar kaç saatlik gelir kaldı. */
const hoursLeft = (g: Game): number => SALE_HOURS + (g.city.days - g.day) * (3 * PART_HOURS + NIGHT_HOURS);

/** Gece planının kaba değeri (₺). Rakibin kaybı iki kat sayılıyor: üç yıldız onun iki katını istiyor. */
function planWorth(g: Game, plan: PlanId): number {
  const { cash } = cityIncome(g);
  if (plan === 'poach') return 3 * rivalRate(g) * nightHours(g) * PLAN_EFFECT.poach;
  if (plan === 'training') return cityIncome(g, 'calm').total * hoursLeft(g) * 0.06;
  if (plan === 'tip') return cash * 1.5;
  if (plan === 'shift') return cash * NIGHT_HOURS * 0.5;
  if (plan === 'wholesale') return 0.3 * Math.min(g.cash + cash * NIGHT_HOURS, 600 * g.landPrice);
  if (plan === 'flyers') return cash * (3 * PART_HOURS + NIGHT_HOURS) * 0.13;
  if (plan === 'scout') return cash * 2;
  if (g.live?.id === 'crunch') return 0;
  // Bayraklı arsada kuracağı ile başka yerde kuracağının farkı, sona kadar.
  const full = RIVAL.base * RIVAL.power[g.city.rival] * EDITIONS[g.setup.edition ?? 1].rival;
  return g.rival.next.reduce((sum, flag) => {
    const at = (rate: number): number => buyoutCost({ ...g, live: null, tiles: g.tiles.map((tile, i) => (i === flag ? { rival: true, copy: null, rate } : tile)) }, flag) / RIVAL.buyout;
    return sum + 2 * (at(full * (g.city.land[flag] === 'plaza' ? RIVAL.plaza : 1)) - at(full * RIVAL.displaced));
  }, 0);
}

/** Uzmanlığın kaba değeri (₺): sakin gelirin farkı sona kadar; önizlemenin göstermediği (moda, stok, hediye kart) ayrıca. */
function specWorth(g: Game, i: number, n: 0 | 1): number {
  const { rate } = tileIncome(g, i, 'calm');
  const open = hoursLeft(g) - SALE_HOURS;
  const extra: Partial<Record<SpecId, number>> = {
    couture: (rate * (SPEC_EFFECT.couture - FASHION.match) * open) / 3,
    basics: -rate * ((FASHION.match + 2 * FASHION.miss) / 3 - 1) * open,
    bespoke: rate * open * 0.1 * Math.max(0, g.city.days - g.day - 2),
    sport: -rate * open * 0.15 * (g.city.days - g.day),
    lab: cityIncome(g, 'calm').total * hoursLeft(g) * 0.04 * (g.city.days - g.day),
  };
  return specPreview(g, i, n).delta * hoursLeft(g) + (extra[specsOf(g, i)[n]!] ?? 0);
}

/** Ela'nın teklifi: para bugün daha değerli; binanın kendisi ve rakibin kazanacağı sona kadar. */
function dealWorth(g: Game): number {
  const { tile, price } = g.rival.offer!;
  const without = cityIncome({ ...g, tiles: g.tiles.map((t, i) => (i === tile ? null : t)) }, 'calm').total;
  const lost = (cityIncome(g, 'calm').total - without) * hoursLeft(g);
  const sold = apply({ ...g, live: null }, ['deal']);
  const theirs = sold.ok ? (2 * buyoutCost({ ...sold.game, tiles: sold.game.tiles.map((t) => (t && 'rival' in t ? { ...t, paid: 0 } : t)) }, tile)) / RIVAL.buyout : 0;
  return price * (1 + 0.15 * (g.city.days - g.day)) - lost - theirs;
}

/** Taşıyan robot: sakin geliri en az yirmide bir artıran en iyi yer değişikliği. */
function betterSpot(g: Game): Move | null {
  if (g.moves < 1) return null;
  let top = cityIncome(g, 'calm').total * 1.05;
  let best: Move | null = null;
  g.tiles.forEach((tile, from) => {
    if (!own(tile)) return;
    g.tiles.forEach((_, to) => {
      if (!canMove(g, from, to)) return;
      const tiles = [...g.tiles];
      tiles[to] = tile;
      tiles[from] = null;
      const next = cityIncome({ ...g, tiles }, 'calm').total;
      if (next > top) [top, best] = [next, ['move', from, to]];
    });
  });
  return best;
}

function needsMet(g: Game, id: Game['paper']['ids'][number]): boolean {
  const { needs } = NEWS[id];
  return needs.length === 0 || needs.some((k) => g.tiles.some((tile) => own(tile)?.k === k));
}

function decide(g: Game, robot: RobotName, rng: Rng): Move {
  const smart = robot !== 'novice' && robot !== 'average';
  const focus = robot === 'neighbour' ? 'special' : !smart || robot === 'mover' || TRICKS.includes(robot) ? null : (robot as FamilyId);
  if (g.phase === 'paper') {
    if (!smart) return ['ready', rng.int(2)];
    const worth = g.paper.ids.map((id, n) => (id === g.paper.fake ? 0 : NEWS_ODDS[n]!) * (needsMet(g, id) ? 1 : 0.2));
    return ['ready', worth.indexOf(Math.max(...worth))];
  }
  // Ayakkabı: herkes haberinde satıyor. İlk üç günün parası kartlara gerek; sonrası bekletiliyor.
  const stocked = g.tiles.findIndex((tile, i) => own(tile)?.k === 'shoe' && stockWorth(g, i) > 0);
  if (stocked >= 0 && (g.live?.id === 'school' || (smart ? g.day <= 3 : rng.next() < 0.5))) return ['sell', stocked];
  const grown = g.tiles.findIndex((_, i) => specReady(g, i));
  if (grown >= 0) return ['spec', grown, smart ? (specWorth(g, grown, 0) >= specWorth(g, grown, 1) ? 0 : 1) : rng.int(2)];
  if (g.rival.offer && g.phase !== 'night' && (smart ? dealWorth(g) > 0 : rng.next() < 0.1)) return ['deal'];
  if (g.phase === 'night') {
    if (!g.plans.length) return ['sleep', 0];
    if (!smart) return ['sleep', rng.int(g.plans.length)];
    if (g.plans.includes(robot as PlanId)) return ['sleep', g.plans.indexOf(robot as PlanId)];
    const worth = g.plans.map((plan) => planWorth(g, plan));
    return ['sleep', worth.indexOf(Math.max(...worth))];
  }
  if (g.phase === 'card') {
    const list = options(g);
    if (smart) {
      const best = bestOption(g, list, focus);
      if (best) return ['place', best.card, best.tile];
      return freshCost(g) === 0 ? ['fresh'] : ['pass'];
    }
    if (!list.length) return ['pass'];
    // Sıradan oyuncu gördüğü birkaç seçenekten iyisini alıyor.
    const seen = Array.from({ length: robot === 'novice' ? 2 : 5 }, () => rng.pick(list));
    const best = seen.map((o) => [incomeWith(g, o), o] as const).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
    return ['place', best.card, best.tile];
  }
  if (robot === 'buyer') {
    const tile = buyoutForStars(g);
    if (tile !== null) return ['buyout', tile];
  }
  if (robot === 'mover') {
    const move = betterSpot(g);
    if (move) return move;
  }
  if (robot === 'blocker') {
    const move = blockerMove(g);
    if (move) return move;
  }
  const cost = extraCost(g);
  if (smart ? g.extra < 5 && cost + 1.5 * cardPrice(g, 'bakery', 0) < g.cash : g.extra <= g.part && cost * 2 < g.cash) return ['extra'];
  return ['next'];
}


/**
 * Satın alan robot: `planner` gibi oynuyor, son akşam kasasıyla rakibin
 * binalarını topluyor. Satın alma ucuzsa üç yıldızın en kolay yolu bu olurdu.
 */
function buyoutForStars(g: Game): number | null {
  if (g.day < g.city.days || g.part < 2 || result(g).stars === 3) return null;
  const costs = g.tiles.flatMap((tile, i) => (tile && 'rival' in tile ? [[buyoutCost(g, i), i] as const] : [])).filter(([cost]) => cost <= g.cash);
  return costs.sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
}

/** Engelleyen robot: akşam, geliri en az azaltan binasını bayraklı arsaya taşıyor. */
function blockerMove(g: Game): Move | null {
  const flag = g.rival.next.find((i) => !g.tiles[i]);
  if (g.part < 2 || g.moves < 1 || flag === undefined) return null;
  const income = cityIncome(g, 'calm').total;
  let best: Move | null = null;
  let bestIncome = income * 0.99;
  g.tiles.forEach((tile, i) => {
    if (!own(tile) || !canMove(g, i, flag)) return;
    const tiles = [...g.tiles];
    tiles[flag] = tile;
    tiles[i] = null;
    const next = cityIncome({ ...g, tiles }, 'calm').total;
    if (next >= bestIncome) {
      bestIncome = next;
      best = ['move', i, flag];
    }
  });
  return best;
}

export function mainFamily(g: Game): FamilyId | null {
  const { rates } = cityIncome(g, 'calm');
  const sums = new Map<FamilyId, number>();
  g.tiles.forEach((tile, i) => {
    const family = own(tile) && BUILDINGS[own(tile)!.k].family;
    if (family) sums.set(family, (sums.get(family) ?? 0) + rates[i]!);
  });
  return [...sums].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * `see` her hamleden önceki durumu görüyor (yalnız ölçüm için); `player` aynı şehirde
 * başka bir oyuncu; `force` bir hamleyi robotun yerine seçiyor (iki yolu karşılaştırmak için).
 */
export function playCity(setup: Setup, robot: RobotName, see: (g: Game) => void = () => {}, player = 77, force: (g: Game) => Move | null = () => null): Played {
  const rng = stream(setup.seed, 'masters', player);
  let g = newGame(setup);
  let hands = 0;
  let dead = 0;
  let picks = 0;
  let deal = '';
  const days: number[] = [];
  while (g.phase !== 'end') {
    const key = `${g.day}.${g.part}.${g.deals}`;
    if (g.phase === 'card' && key !== deal) {
      deal = key;
      hands += 1;
      if (options(g).length === 0) dead += 1;
    }
    see(g);
    const move = force(g) ?? decide(g, robot, rng);
    const next = apply(g, move);
    if (!next.ok) throw new Error(`${robot} olmayacak hamle yaptı: ${JSON.stringify(move)} → ${next.reason} (tohum ${setup.seed}, ${g.day}. gün)`);
    if (move[0] === 'place') picks += 1;
    if (move[0] === 'sleep') days.push(cityIncome(g, 'calm').total);
    g = next.game;
  }
  return { game: g, ...result(g), mainFamily: mainFamily(g), hands, dead, picks, days };
}
