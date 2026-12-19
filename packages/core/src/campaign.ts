import { CAMPAIGN_CHAPTERS, CAMPAIGN_LEGACY } from '@capital/content';
import type { CampaignChapterDef, CampaignChapterId } from '@capital/content';

/**
 * Kampanyanın ilerlemesi (Tur 105): senaryoların en iyi yıldızlarından
 * bölümlerin durumu. Saf: depo arayüzde (`scenarioBest.ts`), burada
 * yalnızca "bu yıldızlarla hangi bölüm açık, sırada ne var".
 */

/** Senaryo başına en çok yıldız. */
export const CAMPAIGN_MAX_STARS = 3;

export interface CampaignChapterStatus {
  def: CampaignChapterDef;
  /** Bölümdeki sırası (0'dan). */
  index: number;
  /** Bölümün senaryolarından toplanan yıldız. */
  stars: number;
  maxStars: number;
  /** En az bir yıldızla kazanılan senaryo sayısı. */
  won: number;
  unlocked: boolean;
  /** Kilidi açan eşik: önceki bölümde bu kadar yıldız (ilk bölümde 0). */
  need: number;
}

export interface CampaignProgress {
  chapters: CampaignChapterStatus[];
  /** Kampanyanın toplam yıldızı ve en çoğu. */
  stars: number;
  maxStars: number;
  /** Açık son bölüm. */
  current: CampaignChapterId;
  /**
   * Sıradaki senaryo: açık bölümlerde, sırayla, henüz kazanılmamış ilki.
   * Hepsi kazanıldıysa üç yıldızı eksik ilki; o da yoksa yok (kampanya tam).
   */
  next?: string;
  /** Açık bölümlerin hepsi kazanıldı ve son bölüm de açık: kampanya bitti. */
  complete: boolean;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** Bölümün numarası: "I", "II"… (kurulum ekranı ve sonuç ekranı). */
export function campaignChapterNumber(index: number): string {
  return ROMAN[index] ?? String(index + 1);
}

/** Bölümün kilidini açan yıldız: önceki bölümün senaryo sayısı (her senaryodan ortalama bir yıldız). */
export function campaignUnlockStars(index: number): number {
  return index === 0 ? 0 : CAMPAIGN_CHAPTERS[index - 1]!.scenarios.length;
}

/** Senaryoların en iyi yıldızlarından (kimlik → 0..3) kampanyanın durumu. */
export function campaignProgress(stars: Readonly<Record<string, number>>): CampaignProgress {
  const starsOf = (id: string) => Math.max(0, Math.min(CAMPAIGN_MAX_STARS, Math.floor(stars[id] ?? 0)));
  const chapters: CampaignChapterStatus[] = [];
  let open = true;
  for (const [index, def] of CAMPAIGN_CHAPTERS.entries()) {
    const need = campaignUnlockStars(index);
    const previous = chapters[index - 1];
    // Bir bölüm, önceki açık ve eşiği geçmişse açık: kilit zincir gibi.
    open = index === 0 || (open && previous !== undefined && previous.stars >= need);
    const own = def.scenarios.map(starsOf);
    chapters.push({
      def,
      index,
      stars: own.reduce((sum, value) => sum + value, 0),
      maxStars: def.scenarios.length * CAMPAIGN_MAX_STARS,
      won: own.filter((value) => value > 0).length,
      unlocked: open,
      need,
    });
  }
  const unlocked = chapters.filter((chapter) => chapter.unlocked);
  const ids = unlocked.flatMap((chapter) => [...chapter.def.scenarios]);
  const next = ids.find((id) => starsOf(id) === 0) ?? ids.find((id) => starsOf(id) < CAMPAIGN_MAX_STARS);
  const last = chapters[chapters.length - 1]!;
  return {
    chapters,
    stars: chapters.reduce((sum, chapter) => sum + chapter.stars, 0),
    maxStars: chapters.reduce((sum, chapter) => sum + chapter.maxStars, 0),
    current: unlocked[unlocked.length - 1]!.def.id,
    ...(next ? { next } : {}),
    complete: last.unlocked && chapters.every((chapter) => chapter.won === chapter.def.scenarios.length),
  };
}

/** İki durum arasında yeni açılan bölümler (sonuç ekranı: "Bölüm II açıldı"). */
export function campaignUnlockedBetween(before: CampaignProgress, after: CampaignProgress): CampaignChapterStatus[] {
  return after.chapters.filter((chapter) => chapter.unlocked && !before.chapters[chapter.index]?.unlocked);
}

/** Sonuç ekranının kampanya haberi: bu sonuçla açılan bölümler ve kampanyanın bu sonuçla bitip bitmediği. */
export interface CampaignNews {
  unlocked: CampaignChapterStatus[];
  /** Kampanya bu sonuçla tamamlandı (önceden tam değildi); yeniden kazanmak haberi tekrarlamıyor. */
  complete: boolean;
}

/** İki durum arasındaki haber (Tur 105; bitişin saf hâli Tur 109). */
export function campaignNewsBetween(before: CampaignProgress, after: CampaignProgress): CampaignNews {
  return { unlocked: campaignUnlockedBetween(before, after), complete: after.complete && !before.complete };
}

/** Kampanyanın senaryoları sırayla: bölümler art arda. */
export function campaignOrder(): string[] {
  return CAMPAIGN_CHAPTERS.flatMap((chapter) => [...chapter.scenarios] as string[]);
}

/** Mirasın kaynağı: kampanyanın sırasında önceki senaryo ve en iyi yıldızı (1..3). */
export interface CampaignLegacySource {
  from: string;
  stars: number;
}

/**
 * Taşınan miras (Tur 107): kampanyanın sırasında önceki senaryo (bölüm
 * sınırında önceki bölümün sonuncusu) en az bir yıldızla kazanıldıysa
 * onun en iyi yıldızı. Kampanyanın ilk senaryosunda, kampanyada olmayan
 * senaryoda, önceki senaryo kazanılmadıysa ve bedeli kazanmayı kapatan
 * senaryoda (`CAMPAIGN_LEGACY.skip`) miras yok. Köprü cümlesiyle (Tur 106)
 * aynı önceki senaryo.
 */
export function campaignLegacyFor(stars: Readonly<Record<string, number>>, id: string): CampaignLegacySource | null {
  const order = campaignOrder();
  const at = order.indexOf(id);
  // Bedeli kazanmayı kapatan senaryoda miras yok (`CAMPAIGN_LEGACY.skip`).
  if (at <= 0 || CAMPAIGN_LEGACY.skip.includes(id)) return null;
  const from = order[at - 1]!;
  const best = Math.max(0, Math.min(CAMPAIGN_MAX_STARS, Math.floor(stars[from] ?? 0)));
  return best > 0 ? { from, stars: best } : null;
}
