import { localizeList } from './localize';
import type { ScenarioId } from './scenarios';

/**
 * Kampanya (Tur 105, Faz 13): on altı senaryo beş bölüme dizili, şehirden
 * şehre bir yolculuk.
 *
 * Bölümün senaryoları serbest sırayla oynanıyor; bir bölümün kilidi
 * öncekinde toplanan yıldızla açılıyor. Eşik önceki bölümün senaryo
 * sayısı: her senaryodan ortalama bir yıldız. Oyuncu takıldığı senaryoyu
 * atlayıp öbüründe üç yıldızla eşiği geçebilir; kampanya bir senaryoda
 * kilitlenip kalmıyor.
 *
 * İlerleme ayrı bir kayıt değil: senaryoların cihazdaki en iyi yıldızı
 * (`capitalforge.scenarios.v1`, Tur 39). Kampanyadan önce kazanılan
 * senaryo kampanyada da sayılıyor; kayıt şeması değişmiyor.
 *
 * Sıra kullanıcının Faz 10 sonundaki isteğinden: kurtarma ve kriz →
 * zincir ve rekabet → şehrin yapısı (belediye, arsa, enerji) → ticaret ve
 * turizm → sağlık ve holding. Bölüm içinde kolaydan zora; holding (iki
 * şehir) kampanyanın sonunda.
 */
export type CampaignChapterId = 'turnaround' | 'rivalry' | 'city' | 'trade' | 'health';

export interface CampaignChapterDef {
  id: CampaignChapterId;
  name: string;
  /** Bölümün tek cümlelik konusu (hikâye Tur 106'da). */
  blurb: string;
  scenarios: readonly ScenarioId[];
}

export const CAMPAIGN_CHAPTERS: CampaignChapterDef[] = [
  {
    id: 'turnaround',
    name: 'Kurtarma ve kriz',
    blurb: 'Batan bir şirketi ayağa kaldır, durgunluğu atlat, birleşen rakiplere karşı dur.',
    scenarios: ['rescue', 'crisis', 'consortium'],
  },
  {
    id: 'rivalry',
    name: 'Zincir ve rekabet',
    blurb: 'Zinciri kur, rakiplerin malını taşı, sonra büyük şehirde hepsini devral.',
    scenarios: ['chain', 'haulage', 'conquest'],
  },
  {
    id: 'city',
    name: 'Şehrin yapısı',
    blurb: 'Belediyenin projelerine adını ver, eski yapıları dönüştür, karanlık kışta şehre enerji sat.',
    scenarios: ['sponsor', 'renewal', 'blackout'],
  },
  {
    id: 'trade',
    name: 'Ticaret ve turizm',
    blurb: 'Şehirleri ticaret hattıyla bağla, sonra limanın yazını ve başkentin fuarını doldur.',
    scenarios: ['coffee', 'supplier', 'summer', 'fair'],
  },
  {
    id: 'health',
    name: 'Sağlık ve holding',
    blurb: 'Salgında şehrin hastanesi ol, mahalleleri klinikle ör, sonunda iki şehirde zafer.',
    scenarios: ['outbreak', 'clinics', 'holding'],
  },
];

export const CAMPAIGN_CHAPTER_BY_ID: Record<CampaignChapterId, CampaignChapterDef> = Object.fromEntries(
  CAMPAIGN_CHAPTERS.map((chapter) => [chapter.id, chapter]),
) as Record<CampaignChapterId, CampaignChapterDef>;

/** Senaryonun kampanyadaki bölümü; kampanyada olmayan (paket) senaryoda yok. */
export function campaignChapterOf(scenarioId: string): CampaignChapterDef | undefined {
  return CAMPAIGN_CHAPTERS.find((chapter) => (chapter.scenarios as readonly string[]).includes(scenarioId));
}

localizeList(CAMPAIGN_CHAPTERS, 'campaign', ['name', 'blurb']);
