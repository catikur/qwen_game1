/** Seçim: hangi kart, hangi arsa. Dokunuşun ne anlama geldiği burada; ekran yalnız çiziyor. */
import { canPlace, cardPrice, own, preview, type Game, type Move } from '@capital/lite2-model';

export interface Pick {
  /** Eldeki kartın sırası. */
  card: number | null;
  /** Kartın önizlendiği arsa. */
  tile: number | null;
  /** Bilgisi açık arsa (kart seçili değilken). */
  info: number | null;
  /** Taşınan binanın arsası. */
  moving: number | null;
}
export const NOTHING: Pick = { card: null, tile: null, info: null, moving: null };

export interface Tapped {
  pick: Pick;
  move?: Move;
  refused?: 'cash' | 'tile';
}
/** `open` kurulabilir, `grow` büyütülebilir, `chosen` seçilen, `helps`/`hurts` seçilen yerin etkilediği binalar. */
export type Mark = 'open' | 'grow' | 'chosen' | 'helps' | 'hurts';

export function tapCard(g: Game, p: Pick, card: number): Pick {
  if (g.phase !== 'card' || !g.hand[card] || p.card === card) return NOTHING;
  return { ...NOTHING, card };
}

export function tapTile(g: Game, p: Pick, tile: number | null): Tapped {
  if (tile === null) return { pick: p.card !== null ? { ...NOTHING, card: p.card } : NOTHING };
  if (p.moving !== null) {
    if (tile === p.moving) return { pick: NOTHING };
    if (g.tiles[tile] || g.city.land[tile] === 'water') return { pick: p, refused: 'tile' };
    return { pick: NOTHING, move: ['move', p.moving, tile] };
  }
  const card = p.card === null || g.phase !== 'card' ? undefined : g.hand[p.card];
  if (card && canPlace(g, card.k, tile)) {
    if (p.tile !== tile) return { pick: { ...NOTHING, card: p.card, tile } };
    if (cardPrice(g, card.k, own(g.tiles[tile])?.l ?? 0) > g.cash) return { pick: p, refused: 'cash' };
    return { pick: NOTHING, move: ['place', p.card!, tile] };
  }
  return { pick: p.info === tile ? NOTHING : { ...NOTHING, info: tile } };
}

/**
 * Parmak binanın gövdesine değdi: binayı mı istiyor, arkasındaki arsayı mı? Uzun
 * binanın damı arkadaki arsanın üstüne düşüyor. Kart seçiliyken yalnız kartın
 * büyütebildiği bina tutuluyor; taşırken yalnız arsalar.
 */
export function solid(g: Game, p: Pick, tile: number): boolean {
  if (p.moving !== null) return false;
  const card = p.card === null || g.phase !== 'card' ? undefined : g.hand[p.card];
  return !card || (!!own(g.tiles[tile]) && canPlace(g, card.k, tile));
}

/** Tahtadaki işaretler. Boş arsaların hepsi aynı: hangisinin iyi olduğunu oyuncu buluyor (§4.1). */
export function marks(g: Game, p: Pick): [number, Mark][] {
  const out = new Map<number, Mark>();
  const card = p.card === null || g.phase !== 'card' ? undefined : g.hand[p.card];
  if (p.moving !== null) {
    g.tiles.forEach((tile, i) => {
      if (!tile && g.city.land[i] !== 'water') out.set(i, 'open');
    });
    out.set(p.moving, 'chosen');
  } else if (card) {
    g.tiles.forEach((tile, i) => {
      if (canPlace(g, card.k, i)) out.set(i, tile ? 'grow' : 'open');
    });
    const seen = p.tile === null ? null : preview(g, p.card!, p.tile);
    for (const j of seen?.own.links ?? []) out.set(j, 'helps');
    for (const { tile, delta } of seen?.others ?? []) out.set(tile, delta > 0 ? 'helps' : 'hurts');
    if (p.tile !== null) out.set(p.tile, 'chosen');
  }
  if (p.info !== null) out.set(p.info, 'chosen');
  return [...out];
}
