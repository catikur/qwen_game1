/** İlk şehrin dersleri (docs/LITE-2-TASARIMI.md §4.7): her gün bir yenilik, bir kez, arsanın üstünde gösterilerek. */
import { neighbours, own, type Game } from '@capital/lite2-model';
import { tr } from './text/tr';

export interface Lesson {
  id: keyof typeof tr.lesson;
  text: string;
  /** Tahtada yanıp sönen arsalar. */
  tiles: number[];
}

const say = (id: Lesson['id'], tiles: number[] = []): Lesson => ({ id, text: tr.lesson[id], tiles });

/** Fırın var, değirmen elde ama yanında değil: Fırın’ın boş komşuları. */
function besideBakery(g: Game): number[] {
  if (!g.hand.some((card) => card.k === 'mill')) return [];
  return g.tiles.flatMap((tile, i) => {
    if (own(tile)?.k !== 'bakery') return [];
    const near = neighbours(i, g.city.size);
    return near.some((j) => own(g.tiles[j])?.k === 'mill') ? [] : near.filter((j) => !g.tiles[j] && g.city.land[j] !== 'water');
  });
}

export function lesson(g: Game): Lesson | null {
  if (g.city.kind !== 'first' || g.phase === 'night' || g.phase === 'end') return null;
  if (g.day === 1) {
    if (g.part === 0) return g.phase === 'card' ? say('pickCard') : say('noon');
    if (g.phase !== 'card') return null;
    const spots = besideBakery(g);
    if (spots.length) return say('neighbour', spots);
    return g.part === 1 ? say('chain') : null;
  }
  if (g.phase === 'paper') return g.day === 2 ? say('paper') : null;
  if (g.part !== 0 || g.phase !== 'card') return null;
  if (g.day === 3 && g.rival.next.length) return say('flag', [...g.rival.next]);
  return g.day === g.city.days ? say('plan') : null;
}
