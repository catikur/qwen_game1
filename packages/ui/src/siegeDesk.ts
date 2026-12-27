import { useSyncExternalStore } from 'react';
import { siegePhase } from '@capital/core';
import type { GameState, SiegeState } from '@capital/core';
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

/**
 * Kartın indirildiği evre, kuşatmanın kendi nesnesiyle: eski bir kayda
 * dönülüp kuşatma yeniden ilan edilince oyun kartsız durmasın.
 */
const closed = new WeakMap<SiegeState, string>();
let version = 0;
const listeners = new Set<() => void>();

function changed(): void {
  version++;
  for (const listener of listeners) listener();
}

/** Kuşatmanın evresi: her evrede bir kez kendiliğinden açılıyor. */
const stageOf = (siege: SiegeState): string => (siege.over ? 'open' : siege.warned ? 'close' : 'declared');

/** Kartı aç (gündem çipi, Borsa). */
export function askSiege({ siege }: GameState): void {
  if (siege) closed.delete(siege);
  changed();
}

/** Kartı çipine indir: "Sonra" ya da oyuncu başka bir kartı açtı. */
export function minimizeSiegeCard(state: GameState): void {
  if (siegePhase(state) === null) return;
  closed.set(state.siege!, stageOf(state.siege!));
  changed();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readVersion = (): number => version;

/** Kuşatma kartı ekranda mı; öbür kartlar onu bekliyor. */
export function useSiegeCardOpen(): boolean {
  const state = useGameState();
  const { view } = useGame();
  useSyncExternalStore(subscribe, readVersion, readVersion);
  // Devralma bandı telefonda kartın başlığının üstüne geliyor: önce o.
  const banner = useTakeoverBanner();
  const { siege } = state;
  return siegePhase(state) !== null && closed.get(siege!) !== stageOf(siege!) && !banner && !deskBusy(view);
}
