import { runKeyOf } from '@capital/core';
import type { GameState } from '@capital/core';

/**
 * Kampanyadan kurulan koşular (Tur 105): koşunun kimliği (`runKeyOf`,
 * kariyerin tanıdığı kuruluş anı ve tohum). Menüye dönen oyuncu açık koşu
 * buradan kurulduysa kampanyaya, değilse senaryo listesine düşüyor (Tur 39).
 *
 * Cursor #137: işaret önce son kurulum tıklamasındaydı. Kampanyadan bir
 * senaryo başlatıp listeden başlatılmış başka bir senaryonun kaydını açan
 * oyuncu da kampanyaya düşüyordu. Artık işaret koşunun kendisinde; sonuç
 * ekranından kurulan sıradaki ya da baştan oynanan kampanya senaryosu
 * işareti taşıyor. Sayfa açık kaldıkça: yenilenen sayfa listeye düşüyor.
 *
 * Cursor #137 (ikinci): işaret önce etkin şehrin `meta.createdAtIso`sundaydı.
 * "Holding: iki şehir" ikinci şehirde başlıyor; kurucu şehre geçen oyuncunun
 * etkin şehri başka bir an taşıyordu. Koşunun kimliği şehirden şehre aynı.
 */
const runs = new Set<string>();

export function markCampaignRun(state: GameState): void {
  runs.add(runKeyOf(state));
}

export function isCampaignRun(state: GameState | null | undefined): boolean {
  return state != null && runs.has(runKeyOf(state));
}
