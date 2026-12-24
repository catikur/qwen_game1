/**
 * Gösteri sırası: bir hamlenin sahnede ne göstereceği. Kuralı yeniden
 * hesaplamıyor, hamleden önceki ve sonraki durumu karşılaştırıyor; böylece
 * ekranda görünen ile kasaya giren her zaman aynı.
 */
import { BUILDINGS, CITY_PLAN, PART_HOURS, PLAN_EFFECT, STOCK_NEWS, cityIncome, nightHours, own, stockWorth, supplyOf, type FamilyId, type Game, type Move, type NewsId } from '@capital/lite2-model';

export type Light = 'morning' | 'noon' | 'evening' | 'night';
export type Cue =
  | { t: 'tile'; i: number; how: 'drop' | 'grow' | 'gone' }
  | { t: 'moved'; from: number; to: number }
  /** Dükkân malını artık kendi binalarından alıyor: `supply` [işleme] ya da [işleme, tarla]. */
  | { t: 'linked'; shop: number; supply: number[]; full: boolean }
  /** Rakibin bayraklı arsası kapıldı. */
  | { t: 'claimed' }
  | { t: 'earn'; night: boolean; hours: number; total: number; tiles: [number, number][] }
  | { t: 'light'; to: Light }
  | { t: 'news'; id: NewsId; ready: boolean }
  | { t: 'rival'; i: number | null; why: 'flag' | 'elsewhere' | 'none' }
  | { t: 'sold' };

export function lightOf(g: Game): Light {
  return g.phase === 'night' || g.phase === 'end' ? 'night' : (['morning', 'noon', 'evening'] as const)[g.part];
}

/** Rakibin bu gece kuracağı arsa. Oyuncu orayı kaptıysa bayrak kalkıyor; model niyeti geceye kadar saklıyor. */
export const flagOf = (g: Game): number | null => (g.phase === 'end' || g.rival.next === null || g.tiles[g.rival.next] ? null : g.rival.next);

/** Aracın gideceği komşular: tarladan işlemeye, işlemeden dükkâna. */
export function links(g: Game): { from: number; to: number; family: FamilyId }[] {
  const out = new Map<string, { from: number; to: number; family: FamilyId }>();
  g.tiles.forEach((tile, shop) => {
    const [process, raw] = supplyOf(g, shop);
    if (process === undefined) return;
    const family = BUILDINGS[own(tile)!.k].family!;
    out.set(`${process}-${shop}`, { from: process, to: shop, family });
    if (raw !== undefined) out.set(`${raw}-${process}`, { from: raw, to: process, family });
  });
  return [...out.values()];
}

/** `was`: dükkânın hamleden önceki yeri (taşındıysa eskisi). */
function linked(before: Game, after: Game, was: (shop: number) => number): Cue[] {
  return after.tiles.flatMap((_, shop) => {
    const supply = supplyOf(after, shop);
    return supply.length > supplyOf(before, was(shop)).length ? [{ t: 'linked' as const, shop, supply, full: supply.length === 2 }] : [];
  });
}

/** Kasaya giren para, onu kazanan binalara bölünmüş. */
function earned(before: Game, move: Move, after: Game): Cue {
  const night = move[0] === 'sleep';
  const hours = night ? nightHours(before) : PART_HOURS;
  const total = after.cash - before.cash;
  const { rates } = cityIncome(before);
  const times = night && before.plans[move[1] as number] === 'shift' ? PLAN_EFFECT.shift : 1;
  const tiles: [number, number][] = [];
  rates.forEach((rate, i) => {
    if (rate > 0 && !STOCK_NEWS[own(before.tiles[i])!.k]) tiles.push([i, rate * hours * times]);
  });
  // Kalan para stoktan: akşam oto bayi satıyor, son gece ayakkabıcının deposu da.
  const rest = total - tiles.reduce((sum, [, x]) => sum + x, 0);
  if (rest > 1e-6) {
    const stores = rates.flatMap((rate, i) => (own(before.tiles[i]) && STOCK_NEWS[own(before.tiles[i])!.k] && (night || own(before.tiles[i])!.k === 'dealer') ? [[i, stockWorth(before, i) + rate * hours] as [number, number]] : []));
    const worth = stores.reduce((sum, [, x]) => sum + x, 0);
    for (const [i, x] of stores) if (x > 0) tiles.push([i, (rest * x) / worth]);
  }
  return { t: 'earn', night, hours, total, tiles };
}

export function cues(before: Game, move: Move, after: Game): Cue[] {
  const flag = before.rival.next;
  const claimed = (i: number): Cue[] => (i === flag && !before.tiles[i] ? [{ t: 'claimed' }] : []);
  switch (move[0]) {
    case 'place': {
      const i = move[2];
      return [{ t: 'tile', i, how: before.tiles[i] ? 'grow' : 'drop' }, ...linked(before, after, (shop) => shop), ...claimed(i)];
    }
    case 'move': {
      const [, from, to] = move;
      return [{ t: 'moved', from, to }, ...linked(before, after, (shop) => (shop === to ? from : shop)), ...claimed(to)];
    }
    case 'buyout':
      return [{ t: 'tile', i: move[1], how: 'gone' }];
    case 'next': {
      const out = [earned(before, move, after), { t: 'light', to: lightOf(after) } as const];
      return after.live && !before.live ? [...out, { t: 'news', id: after.live.id, ready: after.live.ready }] : out;
    }
    case 'sleep': {
      const out: Cue[] = [earned(before, move, after)];
      if (before.day >= CITY_PLAN[before.city.kind].opens.rival) {
        const i = after.tiles.findIndex((tile, j) => tile && 'rival' in tile && !before.tiles[j]);
        out.push(i < 0 ? { t: 'rival', i: null, why: 'none' } : { t: 'rival', i, why: i === flag ? 'flag' : 'elsewhere' });
      }
      return [...out, after.phase === 'end' ? { t: 'sold' } : { t: 'light', to: 'morning' }];
    }
    default:
      return [];
  }
}
