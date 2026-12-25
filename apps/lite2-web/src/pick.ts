/** Seçim: hangi kart, hangi arsa. Dokunuşun ne anlama geldiği burada; ekran yalnız çiziyor. */
import { UNIQUE, canMove, canPlace, canStand, cardPrice, levelAfter, movePreview, own, preview, specReady, type BuildingId, type Change, type Color, type Game, type Level, type Move, type SpecId } from '@capital/lite2-model';

export interface Pick {
  /** Eldeki kartın sırası. */
  card: number | null;
  /** Kartın ya da taşınan binanın önizlendiği arsa. */
  tile: number | null;
  /** Bilgisi açık arsa (kart seçili değilken). */
  info: number | null;
  /** Taşınan binanın arsası. */
  moving: number | null;
}
export const NOTHING: Pick = { card: null, tile: null, info: null, moving: null };

/** Neden olmadı: para, dolu arsa, yalnız kıyıya kurulan bina, şehirde tek olan bina. */
export type Refusal = 'cash' | 'tile' | 'shore' | 'only';
export interface Tapped {
  pick: Pick;
  move?: Move;
  refused?: Refusal;
}
/** `open` kurulabilir, `grow` büyütülebilir, `chosen` seçilen, `helps`/`hurts` seçilen yerin etkilediği binalar. */
export type Mark = 'open' | 'grow' | 'chosen' | 'helps' | 'hurts';

/** Binanın görünüşü: eldeki kart ya da tahtadaki bina. */
export interface Look {
  k: BuildingId;
  color?: Color;
  spec?: SpecId;
}

export function tapCard(g: Game, p: Pick, card: number): Pick {
  if (g.phase !== 'card' || !g.hand[card] || p.card === card) return NOTHING;
  return { ...NOTHING, card };
}

/** Bina bu boş arsaya neden kurulamıyor. */
export function whyNot(g: Game, k: BuildingId, tile: number): Refusal {
  if (g.tiles[tile] || g.city.land[tile] === 'water') return 'tile';
  if (!canStand(g.city, k, tile)) return 'shore';
  return UNIQUE.includes(k) ? 'only' : 'tile';
}

export function tapTile(g: Game, p: Pick, tile: number | null): Tapped {
  if (tile === null) return { pick: p.card !== null ? { ...NOTHING, card: p.card } : NOTHING };
  if (p.moving !== null) {
    if (tile === p.moving) return { pick: NOTHING };
    if (!canMove(g, p.moving, tile)) return { pick: p, refused: whyNot(g, own(g.tiles[p.moving])!.k, tile) };
    if (p.tile !== tile) return { pick: { ...NOTHING, moving: p.moving, tile } };
    return { pick: NOTHING, move: ['move', p.moving, tile] };
  }
  const card = p.card === null || g.phase !== 'card' ? undefined : g.hand[p.card];
  if (card && canPlace(g, card.k, tile)) {
    if (p.tile !== tile) return { pick: { ...NOTHING, card: p.card, tile } };
    if (cardPrice(g, card.k, own(g.tiles[tile])?.l ?? 0) > g.cash) return { pick: p, refused: 'cash' };
    return { pick: NOTHING, move: ['place', p.card!, tile] };
  }
  // Boş arsa kart seçiliyken kendini değil, kartın neden olmadığını anlatıyor.
  if (card && !g.tiles[tile] && g.city.land[tile] !== 'water') return { pick: p, refused: whyNot(g, card.k, tile) };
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

/** Seçilen arsada beliren bina: kart konunca olacağı seviyede ya da taşınan binanın kendisi. */
export function ghostOf(g: Game, p: Pick): { card: Look; tile: number; level: Level } | null {
  const moving = p.moving === null || p.tile === null ? null : own(g.tiles[p.moving]);
  if (moving) return { card: moving, tile: p.tile!, level: moving.l };
  const card = p.card === null || p.tile === null ? undefined : g.hand[p.card];
  return card ? { card, tile: p.tile!, level: levelAfter(card, own(g.tiles[p.tile!])?.l ?? 0) } : null;
}

/** Tahtadaki işaretler. Boş arsaların hepsi aynı: hangisinin iyi olduğunu oyuncu buluyor (§4.1). */
export function marks(g: Game, p: Pick): [number, Mark][] {
  const out = new Map<number, Mark>();
  const card = p.card === null || g.phase !== 'card' ? undefined : g.hand[p.card];
  const touch = (seen: Change | null): void => {
    for (const j of seen?.own.links ?? []) out.set(j, 'helps');
    for (const { tile, delta } of seen?.others ?? []) out.set(tile, delta > 0 ? 'helps' : 'hurts');
    if (p.tile !== null) out.set(p.tile, 'chosen');
  };
  if (p.moving !== null) {
    g.tiles.forEach((_, i) => {
      if (canMove(g, p.moving!, i)) out.set(i, 'open');
    });
    if (p.tile !== null) touch(movePreview(g, p.moving, p.tile));
    out.set(p.moving, 'chosen');
  } else if (card) {
    g.tiles.forEach((tile, i) => {
      if (canPlace(g, card.k, i)) out.set(i, tile ? 'grow' : 'open');
    });
    touch(p.tile === null ? null : preview(g, p.card!, p.tile));
  }
  if (p.info !== null) out.set(p.info, 'chosen');
  return [...out];
}

/**
 * Uzmanlığı şimdi sorulacak dükkân: oyuncunun açtığı. Son gece seçmediği varsa
 * bir kez daha soruluyor (`passed`: "seçmeden geç" dedi): sabahı yok, şehir satılıyor.
 */
export function askSpec(g: Game, opened: number | null, passed: boolean): number | null {
  if (g.phase === 'card' || g.phase === 'done') return opened !== null && specReady(g, opened) ? opened : null;
  if (g.phase !== 'night' || g.day < g.city.days || passed) return null;
  const waiting = g.tiles.findIndex((_, i) => specReady(g, i));
  return waiting < 0 ? null : waiting;
}
