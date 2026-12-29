import type { ViewState } from './useGame';

/*
 * Oyuncu başka bir işin ortasındayken kart çekiliyor: panel açıkken,
 * arsa seçiliyken (telefonda alttaki "Satın al" düğmesini örterdi) ya
 * da yerleştirme modunda. Gündem çipi geri sayımı taşımaya devam ediyor;
 * iş bitince kart kendiliğinden geri geliyor.
 */
export function deskBusy(view: ViewState): boolean {
  return view.openPanel !== 'none' || view.selectedTileId !== null || view.ghostDefId !== null;
}
