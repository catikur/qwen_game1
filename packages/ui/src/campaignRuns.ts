/**
 * Kampanyadan kurulan koşular (Tur 105): koşunun kuruluş anı
 * (`meta.createdAtIso`). Menüye dönen oyuncu açık koşu buradan kurulduysa
 * kampanyaya, değilse senaryo listesine düşüyor (Tur 39).
 *
 * Cursor #137: işaret önce son kurulum tıklamasındaydı. Kampanyadan bir
 * senaryo başlatıp listeden başlatılmış başka bir senaryonun kaydını açan
 * oyuncu da kampanyaya düşüyordu. Artık işaret koşunun kendisinde; sonuç
 * ekranından kurulan sıradaki ya da baştan oynanan kampanya senaryosu
 * işareti taşıyor. Sayfa açık kaldıkça: yenilenen sayfa listeye düşüyor.
 */
const runs = new Set<string>();

export function markCampaignRun(createdAtIso: string): void {
  runs.add(createdAtIso);
}

export function isCampaignRun(createdAtIso: string | undefined): boolean {
  return createdAtIso !== undefined && runs.has(createdAtIso);
}
