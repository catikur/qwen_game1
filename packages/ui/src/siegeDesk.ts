import { useSyncExternalStore } from 'react';
import { siegePhase } from '@capital/core';
import type { GameState } from '@capital/core';
import { useTakeoverBanner } from './MomentLayers';
import { deskBusy } from './cardDesk';
import { useGame, useGameState } from './useGame';

/**
 * Kuşatma kartının açık/kapalı durumu (Tur 136); kartın kendisi SiegeCard'da.
 *
 * Şirketi kaybettirebilen tek perde: kart öbür kartlardan önce geliyor.
 * "Sonra" ile gündem çipine iniyor; rakip %40'a varınca ve dayanan
 * oyuncunun penceresi açılınca yeniden kendiliğinden geliyor.
 */

let closed: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function setClosed(next: ReadonlySet<string>): void {
  closed = next;
  for (const listener of listeners) listener();
}

/** Oyun kimliği, kuşatma ve evresi: her evrede bir kez kendiliğinden açılıyor. */
function keyOf(state: GameState): string {
  const { siege } = state;
  return `${state.meta.seed}:${state.meta.createdAtIso}:${siege?.formedDay}:${siege?.over ? 'open' : siege?.warned ? 'close' : 'declared'}`;
}

/** Kartı aç (gündem çipi, Borsa). */
export function askSiege(state: GameState): void {
  const next = new Set(closed);
  next.delete(keyOf(state));
  setClosed(next);
}

/** Kartı çipine indir: "Sonra" ya da oyuncu başka bir kartı açtı. */
export function minimizeSiegeCard(state: GameState): void {
  if (siegePhase(state) !== null) setClosed(new Set([...closed, keyOf(state)]));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readClosed = (): ReadonlySet<string> => closed;

/** Kuşatma kartı ekranda mı; öbür kartlar onu bekliyor. */
export function useSiegeCardOpen(): boolean {
  const state = useGameState();
  const { view } = useGame();
  const minimized = useSyncExternalStore(subscribe, readClosed, readClosed);
  // Devralma bandı telefonda kartın başlığının üstüne geliyor: önce o.
  const banner = useTakeoverBanner();
  return siegePhase(state) !== null && !minimized.has(keyOf(state)) && !banner && !deskBusy(view);
}
