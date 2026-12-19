import { localizeList } from './localize';
import type { ScenarioId } from './scenarios';

/**
 * Kampanya (Tur 105, Faz 13): on altı senaryo beş bölüme dizili, şehirden
 * şehre bir yolculuk; Tur 108'den beri altıncı bölümün finaliyle on yedi.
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
 * şehir) beşinci bölümün sonunda. Altıncı bölüm (Tur 108) kampanyanın
 * finali: Üç şehrin holdingi, şehrin üç türünde.
 */
export type CampaignChapterId = 'turnaround' | 'rivalry' | 'city' | 'trade' | 'health' | 'finale';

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
  {
    id: 'finale',
    name: 'Final',
    blurb: 'Holding limana ve sanayi kentine birden açılıyor: başkentle birlikte üç şehirde zafer.',
    scenarios: ['finale'],
  },
];

export const CAMPAIGN_CHAPTER_BY_ID: Record<CampaignChapterId, CampaignChapterDef> = Object.fromEntries(
  CAMPAIGN_CHAPTERS.map((chapter) => [chapter.id, chapter]),
) as Record<CampaignChapterId, CampaignChapterDef>;

/** Senaryonun kampanyadaki bölümü; kampanyada olmayan (paket) senaryoda yok. */
export function campaignChapterOf(scenarioId: string): CampaignChapterDef | undefined {
  return CAMPAIGN_CHAPTERS.find((chapter) => (chapter.scenarios as readonly string[]).includes(scenarioId));
}

/**
 * Taşınan miras (Tur 107): kampanyadan kurulan senaryoda, kampanyanın
 * sırasında önceki senaryonun en iyi yıldızı kadar pay. Oyuncu açılış
 * ekranında mirası alırsa kasası yıldız başına bu payla büyüyor; bedeli
 * şehrin en değerli rakibinin husumeti ("Sen o Kurtarma'yı çeviren
 * şirketsin"). Almazsa senaryo eskisi gibi başlıyor. Miras bedava değil:
 * husumetli rakip fiyat savaşı açıyor, ihalede inadına artırıyor, lobide
 * karşı çıkıyor, taşıma teklifi getirmiyor (Rakipler 2.0).
 */
export const CAMPAIGN_LEGACY: { readonly cashPerStar: number; readonly skip: readonly string[] } = {
  /** Önceki senaryonun yıldızı başına kasanın payı (üç yıldızda %15). */
  cashPerStar: 0.05,
  /**
   * Mirasın sunulmadığı senaryolar: bedeli kazanmayı kapatıyor. Kentsel
   * dönüşümde hedef dönüşüm ihalelerinde; husumetli rakip onları inadına
   * artırıp kazanıyor, proje 235. günün baskınına yetişmiyor. Ölçüm (Tur
   * 107): ihaleye kararlı geliştirici yalnız husumetle dört, beş ve altı
   * günlük tempoda da devralınıyor, yalnız nakitle üçünde de kazanıyor.
   */
  skip: ['renewal'],
};

localizeList(CAMPAIGN_CHAPTERS, 'campaign', ['name', 'blurb']);
