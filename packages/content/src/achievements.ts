import { SCENARIOS } from './scenarios';
import type { ScenarioId } from './scenarios';
import { localizeList } from './localize';
import type { CitySizeId } from './districts';
import type { DifficultyId } from './difficulty';

/**
 * Kariyer rozetleri (Tur 41).
 *
 * Hedef merdiveni bir koşunun içinde yön veriyor; rozetler koşuların
 * üstünde duruyor: oyunun her köşesini (devralma, kriz, konsorsiyum,
 * meclis, holding, senaryo, lig) en az bir kez yaşatmak ve zor olanı
 * (Acımasız'da zafer, 500. günden önce zafer, tekel) ölçülebilir kılmak.
 *
 * Ödül yok — merdivendeki gerekçeyle aynı: rozet dengeyi oynatmıyor.
 * Rozetler bu cihazda saklanıyor (`packages/ui/src/career.ts`); lig ve
 * senaryo tablolarına dokunmuyor.
 *
 * İki kapsam var. Koşu rozeti tek bir koşuda kazanılıyor (holding'in
 * bütün şehirleri bir koşu). Kariyer rozeti (`total`, senaryo, CEO)
 * bütün koşuların toplamından geliyor.
 *
 * Senaryo kendi yıldızlarını veriyor; büyüme ve zafer rozetleri senaryoda
 * sayılmıyor (`freePlayOnly`): kurulum hazır servet ve şehir veriyor.
 * Rekabet ve şehir rozetleri her oyunda sayılıyor; senaryo onların sahnesini
 * kuruyor, işi oyuncu yapıyor. Sayaçlar devir gününden başlıyor.
 *
 * Eşikler ölçümden (`pnpm longrun`, üç tohum, Dengeli): vekil 625–730.
 * günde kazanıyor, 1.440. günde ~300 M ₺'de. Çeyrek milyar uzun oyunun
 * rozeti; yarım milyar holding'in toplamıyla; Yıldırım vekilin en iyisinden
 * %20 hızlı.
 */
export type AchievementGroup = 'growth' | 'victory' | 'rivalry' | 'city' | 'career';

export type AchievementKind =
  /** Koşunun değeri (holding'in toplamı) ≥ hedef. */
  | 'worth'
  /** Tek bir şehirdeki şirketin değeri ≥ hedef. */
  | 'companyWorth'
  /** Bir şehirde zafer; `victory` süzgeciyle. */
  | 'victory'
  /** Bir şehirde hiç rakip kalmadı. */
  | 'monopoly'
  /** Koşuda devralınan şirket ≥ hedef. */
  | 'acquisitions'
  /** Halka arz. */
  | 'ipo'
  /** Holding'in açtığı şehir ≥ hedef. */
  | 'cities'
  /** Holding hedefleri tamam: üç şehirde zafer. */
  | 'holding'
  /** Bitmiş bir şehir projesinin ana sponsoru. */
  | 'sponsor'
  /** Koşunun sayacı (`feat`) ≥ hedef. */
  | 'feat'
  /** Bütün koşuların toplamı (`total`) ≥ hedef. */
  | 'total'
  /** Her senaryoda en az bir yıldız. */
  | 'scenarioEvery'
  /** Senaryo yıldızlarının toplamı ≥ hedef. */
  | 'scenarioStars'
  /** Zafer kazanılan farklı CEO ≥ hedef. */
  | 'ceoVictories'
  /** Zafer kazanılan farklı yol ≥ hedef (Tur 61, `PATHS`). */
  | 'pathVictories'
  /** Kampanyada mirası alınan senaryoda zafer (Tur 108; koşu rozeti). */
  | 'legacyWin'
  /** Bütün senaryoları üç yıldızlı kampanya bölümü ≥ hedef (Tur 108). */
  | 'chapterStars'
  /** Tek bir senaryoda (`scenario`) en az bir yıldız (Tur 108). */
  | 'scenarioWon';

/** Koşu sayaçları — çekirdeğin `RunFeats` alanları. */
export type AchievementFeat =
  | 'crisesWeathered'
  | 'crisesGrown'
  | 'consortiumsBroken'
  | 'raidsRepelled'
  | 'nights'
  | 'fullHouses'
  | 'patients'
  | 'epidemicsCared';

/** Koşuların toplamı. */
export type AchievementTotal = 'motionsWon' | 'contractsDone' | 'auctionsWon' | 'bubbles' | 'quests' | 'leagueRuns';

export interface AchievementDef {
  id: string;
  group: AchievementGroup;
  title: string;
  /** Nasıl kazanılır. */
  hint: string;
  kind: AchievementKind;
  target: number;
  feat?: AchievementFeat;
  total?: AchievementTotal;
  /**
   * Zafer süzgeci: en geç gün (şehrin kendi takvimi), en az zorluk, şehir
   * boyutu, en az kaç ek kural (Tur 45; koşunun kuralları bütün şehirlerinde aynı).
   */
  victory?: { maxDay?: number; minDifficulty?: DifficultyId; citySize?: CitySizeId; minModifiers?: number };
  /** Senaryoda sayılmıyor. */
  freePlayOnly?: boolean;
  /** `scenarioWon` rozetinin senaryosu (Tur 108). */
  scenario?: ScenarioId;
}

export const ACHIEVEMENT_GROUPS: AchievementGroup[] = ['growth', 'victory', 'rivalry', 'city', 'career'];

export const ACHIEVEMENTS: AchievementDef[] = [
  // ---- Büyüme
  {
    id: 'public_company',
    group: 'growth',
    title: 'Borsada',
    hint: 'Şirketini halka arz et.',
    kind: 'ipo',
    target: 1,
    // Kurtarma'da halka arz açık ve öneriliyor; büyüme rozeti senaryoda sayılmıyor (Codex #70).
    freePlayOnly: true,
  },
  {
    id: 'quarter_billion',
    group: 'growth',
    title: 'Çeyrek milyar',
    hint: "Şirketinin değerini 250 M ₺'ye çıkar.",
    kind: 'companyWorth',
    target: 250_000_000,
    freePlayOnly: true,
  },
  {
    id: 'half_billion',
    group: 'growth',
    title: 'Yarım milyar',
    hint: "Holding'in toplam değerini 500 M ₺'ye çıkar: bütün şehirler ve kasa.",
    kind: 'worth',
    target: 500_000_000,
    freePlayOnly: true,
  },
  {
    id: 'second_city',
    group: 'growth',
    title: 'İkinci şehir',
    hint: 'Holding kur: başka bir şehirde de şirket aç.',
    kind: 'cities',
    target: 2,
    freePlayOnly: true,
  },
  {
    id: 'empire',
    group: 'growth',
    title: 'İmparatorluk',
    hint: "Holding'in üç şehrinde zafer kazan.",
    kind: 'holding',
    target: 1,
    freePlayOnly: true,
  },
  // ---- Zafer
  {
    id: 'first_victory',
    group: 'victory',
    title: 'Şehrin sahibi',
    hint: 'Bir şehirde zafer kazan: zorluğun hedef değeri ve birincilik ya da bütün rakipleri devralmak. Erken zafer de sayılır.',
    kind: 'victory',
    target: 1,
    victory: {},
    freePlayOnly: true,
  },
  {
    id: 'blitz',
    group: 'victory',
    title: 'Yıldırım',
    hint: "Dengeli ya da Acımasız'da, şehrin 500. gününden önce tam hedefle zafer kazan.",
    kind: 'victory',
    target: 1,
    victory: { maxDay: 500, minDifficulty: 'normal' },
    freePlayOnly: true,
  },
  {
    id: 'hard_victory',
    group: 'victory',
    title: 'Zor yoldan',
    hint: "Acımasız'da zafer kazan.",
    kind: 'victory',
    target: 1,
    victory: { minDifficulty: 'hard' },
    freePlayOnly: true,
  },
  {
    id: 'big_city',
    group: 'victory',
    title: 'Büyük şehrin sahibi',
    hint: 'Büyük şehirde zafer kazan.',
    kind: 'victory',
    target: 1,
    victory: { citySize: 'large' },
    freePlayOnly: true,
  },
  {
    id: 'house_rules',
    group: 'victory',
    title: 'Kendi kuralların',
    hint: "Dengeli ya da Acımasız'da, en az iki ek kuralla zafer kazan.",
    kind: 'victory',
    target: 1,
    victory: { minDifficulty: 'normal', minModifiers: 2 },
    freePlayOnly: true,
  },
  {
    id: 'all_rules',
    group: 'victory',
    title: 'Dört kural birden',
    hint: "Dengeli ya da Acımasız'da, dört ek kuralın hepsi açıkken zafer kazan.",
    kind: 'victory',
    target: 1,
    victory: { minDifficulty: 'normal', minModifiers: 4 },
    freePlayOnly: true,
  },
  {
    id: 'three_ceos',
    group: 'victory',
    title: 'Üç CEO',
    hint: 'Üç farklı CEO ile zafer kazan.',
    kind: 'ceoVictories',
    target: 3,
    freePlayOnly: true,
  },
  {
    // Faz 3'ün ölçüsü (Tur 61): her koşu farklı bir şirket.
    id: 'three_paths',
    group: 'victory',
    title: 'Üç yol',
    hint: 'Üç farklı yoldan zafer kazan: perakende, devralma, gayrimenkul, enerji ya da nakliye.',
    kind: 'pathVictories',
    target: 3,
    freePlayOnly: true,
  },
  // ---- Rekabet
  {
    id: 'first_takeover',
    group: 'rivalry',
    title: 'İlk devralma',
    hint: 'Bir rakibin hisselerinin yarısından fazlasını topla: şirketi senin olur.',
    kind: 'acquisitions',
    target: 1,
  },
  {
    id: 'serial_acquirer',
    group: 'rivalry',
    title: 'Seri alıcı',
    hint: 'Tek bir koşuda beş şirket devral.',
    kind: 'acquisitions',
    target: 5,
  },
  {
    id: 'monopoly',
    group: 'rivalry',
    title: 'Tekel',
    hint: 'Bir şehirde tek şirket kal: bütün rakipleri devral.',
    kind: 'monopoly',
    target: 1,
  },
  {
    id: 'shield',
    group: 'rivalry',
    title: 'Kalkan',
    hint: "Hisselerinin %25'ini toplayan bir baskıncıyı %10'un altına geri it.",
    kind: 'feat',
    feat: 'raidsRepelled',
    target: 1,
  },
  {
    id: 'consortium_broken',
    group: 'rivalry',
    title: 'Konsorsiyumu dağıt',
    hint: 'Sana karşı kurulan rakip ortaklığını dağıt: değerinle, yatırımınla ya da kalkanla.',
    kind: 'feat',
    feat: 'consortiumsBroken',
    target: 1,
  },
  // ---- Şehir
  {
    id: 'weathered',
    group: 'city',
    title: 'Fırtınayı atlat',
    hint: 'Bir krizi ayakta bitir.',
    kind: 'feat',
    feat: 'crisesWeathered',
    target: 1,
  },
  {
    id: 'storm_grower',
    group: 'city',
    title: 'Fırtınada büyü',
    hint: 'Bir krizi, başladığı günden daha değerli bitir.',
    kind: 'feat',
    feat: 'crisesGrown',
    target: 1,
  },
  {
    id: 'city_sponsor',
    group: 'city',
    title: 'Şehrin sponsoru',
    hint: 'Bir şehir projesinin ana sponsoru ol.',
    kind: 'sponsor',
    target: 1,
  },
  {
    id: 'council_voice',
    group: 'city',
    title: 'Meclisin sesi',
    hint: 'Lobi yaptığın taraf beş oylamada kazansın (bütün koşular).',
    kind: 'total',
    total: 'motionsWon',
    target: 5,
  },
  {
    id: 'trusted_contractor',
    group: 'city',
    title: 'Belediyenin güvendiği',
    hint: 'Beş belediye sözleşmesi teslim et (bütün koşular).',
    kind: 'total',
    total: 'contractsDone',
    target: 5,
  },
  {
    id: 'auctioneer',
    group: 'city',
    title: 'Açık artırma',
    hint: 'On parsel ihalesi kazan (bütün koşular).',
    kind: 'total',
    total: 'auctionsWon',
    target: 10,
  },
  {
    id: 'bubble_hunter',
    group: 'city',
    title: 'Balon avcısı',
    hint: 'Elli fırsat balonu yakala (bütün koşular).',
    kind: 'total',
    total: 'bubbles',
    target: 50,
  },
  {
    id: 'quest_master',
    group: 'city',
    title: 'Görev adamı',
    hint: 'Yirmi beş aylık görev tamamla (bütün koşular).',
    kind: 'total',
    total: 'quests',
    target: 25,
  },
  // Turizm (Tur 94): otellerin gecesi, koşunun sayacından. Senaryoda da
  // sayılıyor (şehir rozeti): Liman kentinde yaz ve Başkentte fuar sahnesi.
  {
    id: 'hotelier',
    group: 'city',
    title: 'Otelci',
    hint: 'Bir koşuda otellerinde 25.000 geceleme sağla.',
    kind: 'feat',
    feat: 'nights',
    target: 25_000,
  },
  {
    id: 'full_house',
    group: 'city',
    title: 'Kapalı gişe',
    hint: 'Bir şehirdeki en az üç otelinin hepsi aynı gece tam dolsun.',
    kind: 'feat',
    feat: 'fullHouses',
    target: 1,
  },
  // Sağlık (Tur 103): klinik ve hastanelerin hastası, koşunun sayacından.
  // Senaryoda da sayılıyor (şehir rozeti): Salgın kapıda ve Mahalle
  // klinikleri sahnesi. Eşikler denge testinin "Senaryolar VII" bölümünde.
  {
    id: 'healer',
    group: 'city',
    title: 'Şifa yurdu',
    hint: 'Bir koşuda klinik ve hastanelerinde 200.000 hastaya bak.',
    kind: 'feat',
    feat: 'patients',
    target: 200_000,
  },
  {
    id: 'epidemic_care',
    group: 'city',
    title: 'Salgında ayakta',
    hint: 'Bir salgını, şehrin hastalarının ortalama en az %75\'ine bakılarak atlat.',
    kind: 'feat',
    feat: 'epidemicsCared',
    target: 1,
  },
  // ---- Kariyer
  {
    id: 'scenario_tour',
    group: 'career',
    title: 'Senaryo turu',
    hint: 'Her senaryodan en az bir yıldız al.',
    kind: 'scenarioEvery',
    target: 1,
  },
  {
    id: 'scenario_perfect',
    group: 'career',
    title: 'Kusursuz',
    hint: 'Senaryoların bütün yıldızlarını topla.',
    kind: 'scenarioStars',
    // Her senaryonun üç yıldızı (Tur 60: on senaryo, Tur 79: on iki, Tur 94: on dört, Tur 103: on altı, Tur 108: on yedi). Kazanılmış rozet kayıtta kalıyor.
    target: SCENARIOS.length * 3,
  },
  // Tur 108: kampanyanın rozetleri. Kampanyanın tamamı "Senaryo turu"yla aynı
  // (her senaryodan bir yıldız); bunlar mirası, bölümün ustalığını ve finali sayıyor.
  {
    id: 'campaign_heir',
    group: 'career',
    title: 'Mirasçı',
    hint: 'Kampanyada önceki senaryonun mirasını al ve senaryoyu kazan.',
    kind: 'legacyWin',
    target: 1,
  },
  {
    id: 'chapter_master',
    group: 'career',
    title: 'Bölümün ustası',
    hint: 'Kampanyanın bir bölümünde bütün senaryoları üç yıldızla bitir.',
    kind: 'chapterStars',
    target: 1,
  },
  {
    id: 'three_city_holding',
    group: 'career',
    title: 'Üç şehrin holdingi',
    hint: 'Kampanyanın finalini kazan: üç şehirde de zafer.',
    kind: 'scenarioWon',
    scenario: 'finale',
    target: 1,
  },
  {
    id: 'league_player',
    group: 'career',
    title: 'Ligde',
    hint: "Tohum Ligi'nde bir haftayı sonuna kadar oyna.",
    kind: 'total',
    total: 'leagueRuns',
    target: 1,
  },
];

export const ACHIEVEMENT_BY_ID: Record<string, AchievementDef> = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

// Metin alanları etkin dile bağlı; Türkçe yedek nesnenin kendi metni.
localizeList(ACHIEVEMENTS, 'achievement', ['title', 'hint']);
