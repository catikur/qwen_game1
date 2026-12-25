/**
 * Gösteri sırası: bir hamlenin sahnede ne göstereceği. Kuralı yeniden
 * hesaplamıyor, hamleden önceki ve sonraki durumu karşılaştırıyor; böylece
 * ekranda görünen ile kasaya giren her zaman aynı.
 */
import { BUILDINGS, haulsOf, own, rivalTileRate, stepGain, supplyOf, type BuildingId, type FamilyId, type Game, type Move, type NewsId, type SpecId } from '@capital/lite2-model';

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
  /** Rakibin gece kurdukları: arsa ve bayraklı mıydı. Boş: kurmak istedi, kuramadı. */
  | { t: 'rival'; built: [number, boolean][] }
  /** Bina Ela'ya satıldı. */
  | { t: 'dealt'; i: number; k: BuildingId; cash: number }
  | { t: 'special'; i: number; spec: SpecId }
  | { t: 'sold' };

export function lightOf(g: Game): Light {
  return g.phase === 'night' || g.phase === 'end' ? 'night' : (['morning', 'noon', 'evening'] as const)[g.part];
}

/** Rakibin bu gece kuracağı arsalar. Oyuncu birini kaptıysa bayrağı kalkıyor; model niyeti geceye kadar saklıyor. */
export const flagsOf = (g: Game): number[] => (g.phase === 'end' ? [] : g.rival.next.filter((i) => !g.tiles[i]));

/** Ela'nın bugün almak istediği bina; yalnız satılabilirken. */
export const offerAt = (g: Game): number | null => (g.phase === 'paper' || g.phase === 'card' || g.phase === 'done' ? (g.rival.offer?.tile ?? null) : null);

/** Aracın gideceği komşular: tarladan işlemeye, işlemeden dükkâna; arada depo varsa ona uğruyor. */
export function links(g: Game): { from: number; to: number; family: FamilyId }[] {
  const out = new Map<string, { from: number; to: number; family: FamilyId }>();
  g.tiles.forEach((tile, shop) => {
    for (const [from, to] of haulsOf(g, shop)) out.set(`${from}-${to}`, { from, to, family: BUILDINGS[own(tile)!.k].family! });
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

/** Kasaya giren para, onu kazanan binalara bölünmüş; rakipten alınan pay onun binalarının üstünde. */
function earned(before: Game, move: Move, after: Game): Cue {
  const night = move[0] === 'sleep';
  const plan = night ? (before.plans[move[1] as number] ?? null) : null;
  const { hours, tiles, total } = stepGain(before, plan);
  const taken = total - tiles.reduce((sum, [, x]) => sum + x, 0);
  const rates = plan === 'poach' ? before.tiles.flatMap((tile, i): [number, number][] => (tile && 'rival' in tile ? [[i, rivalTileRate(before, i)]] : [])) : [];
  const all = rates.reduce((sum, [, x]) => sum + x, 0);
  return { t: 'earn', night, hours, total: after.cash - before.cash, tiles: [...tiles, ...rates.map(([i, x]): [number, number] => [i, (taken * x) / all])] };
}
/** Haber bu hamleyle gerçek oldu: öğlen, erken baskıda sabah. */
const turned = (before: Game, after: Game): Cue[] => (after.live && !before.live ? [{ t: 'news', id: after.live.id, ready: after.live.ready }] : []);

export function cues(before: Game, move: Move, after: Game): Cue[] {
  const flags = before.rival.next;
  const claimed = (i: number): Cue[] => (flags.includes(i) && !before.tiles[i] ? [{ t: 'claimed' }] : []);
  switch (move[0]) {
    case 'ready':
      return turned(before, after);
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
    case 'deal': {
      const i = before.rival.offer!.tile;
      return [{ t: 'dealt', i, k: own(before.tiles[i])!.k, cash: after.cash - before.cash }];
    }
    case 'spec':
      return [{ t: 'special', i: move[1], spec: own(after.tiles[move[1]])!.spec! }];
    case 'next':
      return [earned(before, move, after), { t: 'light', to: lightOf(after) }, ...turned(before, after)];
    case 'sleep': {
      const out: Cue[] = [earned(before, move, after)];
      if (flags.length) out.push({ t: 'rival', built: after.tiles.flatMap((tile, i): [number, boolean][] => (tile && 'rival' in tile && !before.tiles[i] ? [[i, flags.includes(i)]] : [])) });
      return [...out, after.phase === 'end' ? { t: 'sold' } : { t: 'light', to: 'morning' }];
    }
    default:
      return [];
  }
}
