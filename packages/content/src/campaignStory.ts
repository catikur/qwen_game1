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
      'Tek şehir dar geliyor. Holding limana, sanayiye ve başkente açılıyor; kahve, silikon ve deri bundan sonra senin hattından geçecek, turist senin otelinde kalacak.',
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
      'Yönetim kurulu anahtarları sana verdi: dört küçük şube, hiç mağazası olmayan elektronik için Ar-Ge ve pazarlama ofisleri, bir yığın borç. Nova Holding hisselerin dörtte birinden fazlasını çoktan toplamış; şirketi elinden almadan ayağa kaldırmalısın.',
    won: 'Şirket kurtuldu; yönetim kurulu anahtarları sende bırakıyor.',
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
    won: 'Konsorsiyuma karşı zafer senin; şirket kimsenin ganimeti olmadı.',
    lost: 'Zafer bu kez gelmedi; konsorsiyumun gölgesi şirketin üstünde.',
  },
  {
    id: 'chain',
    opening:
      'Yeni bir şehirde yeniden başlıyorsun. Elektroniğin rafları Meridyen\'de ve çip piyasadan geliyor: silikondan rafa kendi zincirini kuran, rafın da sahibi olur.',
    won: 'Zincir senin: silikondan rafa telefon artık senin işin.',
    lost: 'Zincir hedefe ulaşmadı; çipin fiyatını hâlâ piyasa belirliyor.',
  },
  {
    id: 'haulage',
    opening:
      'Önceki yönetimin fiyat savaşı Meridyen ve Nova\'da kin bıraktı. Kavga yerine kamyon: rakiplerin malını sen taşırsan hem kazanırsın hem barışırsın.',
    won: 'Kamyonların rakiplerin rafını dolduruyor; eski düşmanlar artık müşterin.',
    lost: 'Kamyonlar hedefe yetişemedi; barış başka bahara kaldı.',
  },
  {
    id: 'conquest',
    opening:
      'Büyük şehir sekiz şirketin elinde ve en büyüğü Firuze Grup: az ama çok kârlı mağaza, hiç bozulmayan marj. Belediye ruhsatları dondurdu; şehirde tek şirket kalana kadar devralacaksın.',
    won: 'Büyük şehirde tek şirket kaldı: sen. Firuze\'nin tabelaları iniyor.',
    lost: 'Büyük şehir direndi; devralınacak şirketler hâlâ ayakta.',
  },
  {
    id: 'sponsor',
    opening:
      'Belediye arka arkaya iki proje ihalesine çıkıyor ve Meridyen ile Nova en az senin kadar istekli. Projeye adını veren, o bölgede kalıcı söz sahibi oluyor.',
    won: 'İki proje de senin adını taşıyor.',
    lost: 'Projelerin ikisi birden senin adını taşımıyor.',
  },
  {
    id: 'renewal',
    opening:
      'Şehirde boş arsa az ve pahalı, Meridyen de değerde bir adım önde. Belediye eski yapılar için dönüşüm ihalesine çıkıyor: kazanan, mahalleyi yeniden kuruyor.',
    won: 'Eski mahalle senin projenle yükseliyor.',
    lost: 'Hedef bu kez tutmadı; arsa yine dar.',
  },
  {
    id: 'blackout',
    opening:
      'Doğalgazda tıkanma geliyor: bir ay sonra şebeke fiyatı ikiye katlanacak. Nova ve Meridyen\'in binaları şebekeye bağlı; santralini zamanında kuran, kışı rakiplerin faturasıyla geçirir.',
    won: 'Kriz senin santralinin işine yaradı; rakiplerin faturası sana aktı.',
    lost: 'Kış şirketi üşüttü; bahar başka bir başlangıç.',
  },
  {
    id: 'coffee',
    opening:
      'Holding ilk kez iki şehir arasında yol açıyor. Liman kentinde kahve ucuz, sanayi kentinde pahalı; fark büyük ama kârlı bir yolu rakipler bir ay içinde kopyalıyor.',
    won: 'Hatlar kârını verdi; fark erimeden kazancını aldın.',
    lost: 'Hatların kârı bu kez hedefe yetmedi.',
  },
  {
    id: 'supplier',
    opening:
      'Sanayi kentinde silikon ve deri bol, başkent her hammaddeyi pahalıya alıyor; Meridyen burada da karşında. Malı başkente sen taşıyacaksın; banka temkinli, kamyonları kendi kârınla büyüteceksin.',
    won: 'Başkentin rafları senin hattından doluyor.',
    lost: 'Başkent tedarikçisini başka yerde buldu.',
  },
  {
    id: 'summer',
    opening:
      'Liman kentinde yaz geliyor. Elinde bir butik otel, bir restoran ve bir kafe var; Meridyen de kârlı gördüğü yere otel açabilir. Turist mevsimle, havayla ve şehrin çekiciliğiyle geliyor.',
    won: 'Oteller doldu; liman kenti seni konuşuyor.',
    lost: 'Turist bu yaz başka otelleri seçti.',
  },
  {
    id: 'fair',
    opening:
      'Başkentte fuar mevsimi. Şehrin büyük oteli senin ama tek başına yetmiyor; Meridyen ve Veri Sanayi de kârlı gördükleri yere otel açabilir.',
    won: 'Fuarın konukları senin otellerinde kaldı.',
    lost: 'Fuar geldi geçti; konuklar başka otellerde kaldı.',
  },
  {
    id: 'outbreak',
    opening:
      'Salgın duyuruldu; üç hafta sonra şehirde. Şehrin tek hastanesi senin, Meridyen ise değerde bir adım önde: bakılmayan hasta yalnız sağlığı değil, yeme-içmeyi ve perakendeyi de düşürüyor.',
    won: 'Şehir salgında senin kapına geldi; hastalar bakımını buldu.',
    lost: 'Salgın şehri yordu; hastaneler yetmedi.',
  },
  {
    id: 'clinics',
    opening:
      'Büyük şehrin sağlığı rakiplerin kliniklerine dağılmış ve en güçlüsü yine Firuze Grup. Kasan küçük, üç kliniğin var: kliniği olmayan mahallede hasta bekliyor.',
    won: 'Mahallelerin hastası senin kliniklerinde bakımını buldu.',
    lost: 'Bakılan hasta hedefe yetmedi; mahalleler hâlâ bekliyor.',
  },
  {
    id: 'holding',
    opening:
      'Son durak: holding ikinci şehre açılıyor. Kurucu şehir uzakta kendi kendine yaşıyor, sen yeni şehirde sıfırdan başlıyorsun; rakipler orada da büyüyor ve baskın yapıyor.',
    won: 'İki şehirde zafer: batmak üzere olan şirket artık bir holding.',
    lost: 'Holding iki şehre birden yetişemedi; son durağı yeniden denemek senin elinde.',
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
