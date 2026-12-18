import type { CampaignChapterId } from './campaign';
import { localizeList } from './localize';
import type { ScenarioId } from './scenarios';

/**
 * Kampanyanın hikâyesi (Tur 106): bölüm aralarında kısa anlatı.
 *
 * Kampanyadan kurulan koşuda senaryonun açılış ekranı bölümün girişini
 * (bölümün ilk senaryosunda), önceki senaryonun sonucuna göre değişen bir
 * cümleyi (çerçevesi oyunun sözlüğünde, `hud.story.bridge*`) ve senaryonun
 * kendi anlatısını gösteriyor; sonuç ekranı kazanılan ya da kaybedilen
 * senaryonun kapanışını ve bu sonuçla açılan bölümün girişini.
 *
 * Rakiplerin süren hikâyesi senaryoların gerçek kadrosundan: her
 * senaryonun ön tarihi sabit tohumla oynanıyor, anlatının adını andığı
 * rakip o şehirde var (Tur 106'da ölçüldü). Nova Holding saldırgan,
 * Meridyen Grup zengin mahallelerin sabırlı rakibi, Firuze Grup büyük
 * şehrin devi.
 *
 * Anlatı sonuçtan bağımsız yazılı: oyuncu senaryoları serbest sırayla
 * oynuyor, önceki senaryoyu kaybetmiş ya da atlamış olabilir. Sonuca göre
 * değişen yalnız köprü cümlesi.
 *
 * Metinler açılış paketinde değil: bu modülü yalnız oyun ekranının
 * senaryo pencereleri okuyor (paket bütçesinin denetimi).
 */
export interface CampaignStoryDef {
  id: ScenarioId;
  /** Açılış ekranında, senaryonun kendi metninden önce. */
  opening: string;
  /** Sonuç ekranında, kazanılınca. */
  won: string;
  /** Sonuç ekranında, kaybedilince. */
  lost: string;
}

export interface CampaignChapterStoryDef {
  id: CampaignChapterId;
  /** Bölümün girişi: bölümün ilk senaryosunun açılışında ve bölüm açılınca. */
  prologue: string;
}

export const CAMPAIGN_CHAPTER_STORIES: CampaignChapterStoryDef[] = [
  {
    id: 'turnaround',
    prologue:
      'Her şey batmak üzere olan bir şirketle başlıyor. Nova Holding hisselerini topluyor, Meridyen Grup zengin mahallelerde sırasını bekliyor; önce ayakta kalmayı öğreneceksin.',
  },
  {
    id: 'rivalry',
    prologue:
      'Ayakta kalan şirket artık büyümek istiyor. Bu bölümde zinciri kuracak, rakiplerin malını taşıyacak, sonunda büyük şehirde Firuze Grup\'un karşısına çıkacaksın.',
  },
  {
    id: 'city',
    prologue:
      'Rakiplerini tanıyorsun; şimdi sıra şehrin kendisinde. Belediyenin projeleri, eski mahallelerin dönüşümü ve uzun bir kış: şehri kim kurarsa söz onun.',
  },
  {
    id: 'trade',
    prologue:
      'Tek şehir dar geliyor. Holding limana, sanayiye ve başkente açılıyor; kahve, silikon ve turist bundan sonra senin hattından geçecek.',
  },
  {
    id: 'health',
    prologue:
      'Son bölüm şehrin en kırılgan yerinde: sağlığında. Salgın, mahalle klinikleri ve iki şehirlik bir holding; Meridyen ve Firuze\'nin karşısında son kez.',
  },
];

export const CAMPAIGN_STORIES: CampaignStoryDef[] = [
  {
    id: 'rescue',
    opening:
      'Yönetim kurulu anahtarları sana verdi: dört şube, mağazası olmayan iki Ar-Ge merkezi ve bir yığın borç. Nova Holding hisselerin dörtte birini çoktan toplamış; şirketi elinden almadan ayağa kaldırmalısın.',
    won: 'Şirket kurtuldu; Nova Holding baskını şimdilik erteledi.',
    lost: 'Şirket bu kez kurtulmadı; yönetim kurulu sana bir şans daha vermeye hazır.',
  },
  {
    id: 'crisis',
    opening:
      'Yatırımcılar sana yeni bir şirket kurdurdu: kasa dolu, bina yok. Ama ekonomistler durgunluk diyor ve Nova ile Meridyen\'in zincirleri çoktan kurulu.',
    won: 'Durgunluğu ayakta atlattın; krizde temkinli olan kazandı.',
    lost: 'Durgunluk şirketi yordu; kriz geçince yeniden denemek senin elinde.',
  },
  {
    id: 'consortium',
    opening:
      'Şirketin şehrin açık ara en değerlisi, ama kasada bekleyen para rakipleri cesaretlendiriyor. Nova Holding ile Meridyen Grup ilk kez güç birliği yaptı: savunma penceresi kapanınca hisselerini birlikte toplayacaklar.',
    won: 'Konsorsiyum dağıldı; Nova ile Meridyen yine birbirinin rakibi.',
    lost: 'Konsorsiyum şirketi aldı; Nova ile Meridyen ganimeti paylaşıyor.',
  },
  {
    id: 'chain',
    opening:
      'Yeni bir şehirde yeniden başlıyorsun. Elektroniği Nova ile Meridyen paylaşıyor ve ikisi de çipi piyasadan alıyor: silikondan rafa kendi zincirini kuran, rafın da sahibi olur.',
    won: 'Zincir senin; rakipler artık çipin fiyatını senden öğreniyor.',
    lost: 'Zincir yarım kaldı; çip hâlâ piyasadan geliyor.',
  },
  {
    id: 'haulage',
    opening:
      'Önceki yönetimin fiyat savaşı Meridyen ve Nova\'da kin bıraktı. Kavga yerine kamyon: rakiplerin malını sen taşırsan hem kazanırsın hem barışırsın.',
    won: 'Kamyonların her bölgede; eski düşmanlar artık müşterin.',
    lost: 'Rakipler malını kendi taşımayı seçti; kin sürüyor.',
  },
  {
    id: 'conquest',
    opening:
      'Büyük şehir sekiz şirketin elinde ve en büyüğü Firuze Grup: az ama çok kârlı mağaza, hiç bozulmayan marj. Belediye ruhsatları dondurdu; şehirde tek şirket kalana kadar devralacaksın.',
    won: 'Büyük şehirde tek şirket kaldı: sen. Firuze\'nin tabelaları iniyor.',
    lost: 'Büyük şehir direndi; Firuze Grup hâlâ ayakta.',
  },
  {
    id: 'sponsor',
    opening:
      'Belediye arka arkaya iki proje ihalesine çıkıyor ve Meridyen ile Nova en az senin kadar istekli. Projeye adını veren, o bölgede kalıcı söz sahibi oluyor.',
    won: 'İki proje de senin adını taşıyor.',
    lost: 'Projelerin tabelasında başka bir ad var.',
  },
  {
    id: 'renewal',
    opening:
      'Şehirde boş arsa kalmadı ve Meridyen bir adım önde. Belediye eski yapılar için dönüşüm ihalesine çıkıyor: kazanan, mahalleyi yeniden kuruyor.',
    won: 'Eski mahalle senin projenle yükseliyor.',
    lost: 'Dönüşüm başkasının oldu; arsa yine dar.',
  },
  {
    id: 'blackout',
    opening:
      'Doğalgazda tıkanma geliyor: bir ay sonra şebeke fiyatı ikiye katlanacak. Nova ve Meridyen\'in binaları şebekeye bağlı; santralini zamanında kuran, kışı rakiplerin faturasıyla geçirir.',
    won: 'Kış bitti; şehrin ışıkları senin santralinden yandı.',
    lost: 'Kış şirketi üşüttü; bahar başka bir başlangıç.',
  },
  {
    id: 'coffee',
    opening:
      'Holding ilk kez iki şehir arasında yol açıyor. Liman kentinde kahve ucuz, sanayi kentinde pahalı; fark büyük ama kârlı bir yolu rakipler bir ay içinde kopyalıyor.',
    won: 'Kahve yolu kârını verdi; rakipler geldiğinde sen bir sonraki yoldaydın.',
    lost: 'Kahve yolu kalabalıklaştı; fark eridi.',
  },
  {
    id: 'supplier',
    opening:
      'Başkent her hammaddeyi pahalıya alıyor ve Meridyen de oraya göz koydu. Sanayinin silikonunu ve derisini başkente sen taşıyacaksın; banka temkinli, kamyonları kendi kârınla büyüteceksin.',
    won: 'Başkentin rafları senin hattından doluyor.',
    lost: 'Başkent tedarikçisini başka yerde buldu.',
  },
  {
    id: 'summer',
    opening:
      'Liman kentinde yaz geliyor. Elinde bir butik otel, bir restoran ve bir kafe var; Meridyen ise zengin konukların peşinde. Turist mevsimle, havayla ve şehrin çekiciliğiyle geliyor.',
    won: 'Yaz bitti; oteller doldu, liman kenti seni konuşuyor.',
    lost: 'Turist bu yaz başka otelleri seçti.',
  },
  {
    id: 'fair',
    opening:
      'Başkentte fuar mevsimi. Şehrin büyük oteli senin ama tek başına yetmiyor; Meridyen ve Veri Sanayi de yatak sayıyor.',
    won: 'Fuar boyunca başkentin yatağı sendeydi.',
    lost: 'Fuar geldi geçti; konuklar başka otellerde kaldı.',
  },
  {
    id: 'outbreak',
    opening:
      'Salgın duyuruldu; üç hafta sonra şehirde. Şehrin tek hastanesi senin, Meridyen ise değerde bir adım önde: bakılmayan hasta yalnız sağlığı değil, yeme-içmeyi ve perakendeyi de düşürüyor.',
    won: 'Salgın geçti; şehir hastanesini hatırlayacak.',
    lost: 'Salgın şehri yordu; hastaneler yetmedi.',
  },
  {
    id: 'clinics',
    opening:
      'Büyük şehrin sağlığı rakiplerin kliniklerine dağılmış ve en güçlüsü yine Firuze Grup. Kasan küçük, üç kliniğin var: kliniği olmayan mahallede hasta bekliyor.',
    won: 'Her mahallenin bir kliniği var; çoğunun tabelasında senin adın.',
    lost: 'Mahallelerin çoğu hâlâ kliniksiz.',
  },
  {
    id: 'holding',
    opening:
      'Son durak: holding ikinci şehre açılıyor. Kurucu şehir uzakta kendi kendine yaşıyor, sen yeni şehirde sıfırdan başlıyorsun; rakipler orada da büyüyor ve baskın yapıyor.',
    won: 'İki şehirde zafer: batmak üzere olan şirket artık bir holding.',
    lost: 'Holding iki şehre yetişemedi; kurucu şehir hâlâ ayakta.',
  },
];

export const CAMPAIGN_STORY_BY_ID: Readonly<Partial<Record<string, CampaignStoryDef>>> = Object.fromEntries(
  CAMPAIGN_STORIES.map((story) => [story.id, story]),
);

export const CAMPAIGN_CHAPTER_STORY_BY_ID: Readonly<Partial<Record<string, CampaignChapterStoryDef>>> = Object.fromEntries(
  CAMPAIGN_CHAPTER_STORIES.map((story) => [story.id, story]),
);

localizeList(CAMPAIGN_STORIES, 'story', ['opening', 'won', 'lost']);
localizeList(CAMPAIGN_CHAPTER_STORIES, 'chapterStory', ['prologue']);
