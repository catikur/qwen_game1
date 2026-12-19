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
      'Sıra şehrin en kırılgan yerinde: sağlığında. Salgın, mahalle klinikleri ve iki şehirlik bir holding; Meridyen ve Firuze\'nin karşısında.',
  },
  {
    id: 'finale',
    prologue:
      'Yolculuğun sonu. Batmak üzere olan şirketi devraldığın gün Nova Holding hisselerini topluyordu; şimdi holdingin üç şehri var ve Nova sanayi kentinde seni bekliyor. Liman, sanayi ve başkent: üçünde de zafer.',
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
    won: 'Kriz bittiğinde şehrin en değerlisi sendin.',
    lost: 'Kriz hedefi bu kez tutmadı; yeniden denemek senin elinde.',
  },
  {
    id: 'consortium',
    opening:
      'Şirketin şehrin açık ara en değerlisi, ama kasada bekleyen para rakipleri cesaretlendiriyor. Nova Holding ile Meridyen Grup ilk kez güç birliği yaptı: savunma penceresi kapanınca hisselerini birlikte toplayacaklar.',
    won: 'Konsorsiyuma karşı zafer senin; şirket kimsenin ganimeti olmadı.',
    lost: 'Zafer bu kez gelmedi; konsorsiyuma karşı yeniden denemek senin elinde.',
  },
  {
    id: 'chain',
    opening:
      'Yeni bir şehirde yeniden başlıyorsun. Elektroniğin rafları Meridyen\'de ve çip piyasadan geliyor: silikondan rafa kendi zincirini kuran, rafın da sahibi olur.',
    won: 'Zincir senin: silikondan rafa telefon artık senin işin.',
    lost: 'Zincir bu kez hedefe ulaşmadı; yeniden kurmak senin elinde.',
  },
  {
    id: 'haulage',
    opening:
      'Önceki yönetimin fiyat savaşı Meridyen ve Nova\'da kin bıraktı. Kavga yerine kamyon: rakiplerin malını sen taşırsan hem kazanırsın hem barışırsın.',
    won: 'Kamyonların rakiplerin rafını dolduruyor; rakipler artık müşterin.',
    lost: 'Kamyonlar bu kez hedefe yetişemedi; yol yine açık.',
  },
  {
    id: 'conquest',
    opening:
      'Büyük şehir sekiz şirketin elinde ve en büyüğü Firuze Grup: az ama çok kârlı mağaza, hiç bozulmayan marj. Belediye ruhsatları dondurdu; şehirde tek şirket kalana kadar devralacaksın.',
    won: 'Büyük şehirde tek şirket kaldı: sen.',
    lost: 'Büyük şehir direndi; devralınacak şirketler hâlâ ayakta.',
  },
  {
    id: 'sponsor',
    opening:
      'Belediye arka arkaya iki proje ihalesine çıkıyor ve Meridyen ile Nova en az senin kadar istekli. Projeye adını veren, o bölgede kalıcı söz sahibi oluyor.',
    won: 'İki proje de senin adını taşıyor.',
    lost: 'Sponsorluk bu kez hedefe ulaşmadı; yeniden denemek senin elinde.',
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
    won: 'Santrallerin rakiplere hedefteki elektriği sattı; faturaları sana aktı.',
    lost: 'Elektrik satışın bu kez hedefe yetişemedi; yeniden denemek senin elinde.',
  },
  {
    id: 'coffee',
    opening:
      'Holding ilk kez iki şehir arasında yol açıyor. Liman kentinde kahve ucuz, sanayi kentinde pahalı; fark büyük ama kârlı bir yolu rakipler bir ay içinde kopyalıyor.',
    won: 'Hatların kârı hedefe ulaştı; iki şehir arasındaki ilk yolun hesabı tuttu.',
    lost: 'Hatların kârı bu kez hedefe yetmedi.',
  },
  {
    id: 'supplier',
    opening:
      'Sanayi kentinde silikon ve deri bol, başkent her hammaddeyi pahalıya alıyor; Meridyen burada da karşında. Malı başkente sen taşıyacaksın; banka temkinli, kamyonları kendi kârınla büyüteceksin.',
    won: 'Başkente açılan hatların kârı hedefe ulaştı.',
    lost: 'Hatların kârı bu kez hedefe yetmedi; yeniden denemek senin elinde.',
  },
  {
    id: 'summer',
    opening:
      'Liman kentinde yaz geliyor. Elinde bir butik otel, bir restoran ve bir kafe var; Meridyen de kârlı gördüğü yere otel açabilir. Turist mevsimle, havayla ve şehrin çekiciliğiyle geliyor.',
    won: 'Otellerin geceleme hedefini buldu; liman kenti seni konuşuyor.',
    lost: 'Geceleme bu yaz hedefe yetmedi.',
  },
  {
    id: 'fair',
    opening:
      'Başkentte fuar mevsimi. Şehrin büyük oteli senin ama tek başına yetmiyor; Meridyen ve Veri Sanayi de kârlı gördükleri yere otel açabilir.',
    won: 'Otellerin fuar mevsiminde geceleme hedefini buldu.',
    lost: 'Geceleme bu kez hedefe yetmedi.',
  },
  {
    id: 'outbreak',
    opening:
      'Salgın duyuruldu; üç hafta sonra şehirde. Şehrin tek hastanesi senin, Meridyen ise değerde bir adım önde: bakılmayan hasta yalnız sağlığı değil, yeme-içmeyi ve perakendeyi de düşürüyor.',
    won: 'Hedefteki hastaya baktın; şehir bunu unutmayacak.',
    lost: 'Bakılan hasta bu kez hedefe yetmedi.',
  },
  {
    id: 'clinics',
    opening:
      'Büyük şehrin sağlığı rakiplerin kliniklerine dağılmış ve en güçlüsü yine Firuze Grup. Kasan küçük, üç kliniğin var: kliniği olmayan mahallede hasta bekliyor.',
    won: 'Mahallelerin hedefteki hastasına baktın.',
    lost: 'Bakılan hasta bu kez hedefe yetmedi; yeniden denemek senin elinde.',
  },
  {
    id: 'holding',
    opening:
      'Holding ikinci şehre açılıyor. Kurucu şehir uzakta kendi kendine yaşıyor, sen yeni şehirde sıfırdan başlıyorsun; rakipler orada da büyüyor ve baskın yapıyor.',
    won: 'İki şehirde zafer: batmak üzere olan şirket artık bir holding.',
    lost: 'Holding bu kez iki şehre birden yetişemedi; bu durağı yeniden denemek senin elinde.',
  },
  {
    id: 'finale',
    opening:
      'Holding aynı gün iki şehre açılıyor: limana ve sanayi kentine. Başkent uzakta kendi kendine yaşıyor, limandaki şirketin yalnız kasası var. Sen sanayi kentinde başlıyorsun; Nova Holding de orada.',
    won: 'Üç şehirde zafer. Dört şubeyle başlayan yolculuk limanda, sanayide ve başkentte kazanan bir holdingde bitti.',
    lost: 'Holding bu kez üç şehre birden yetişemedi; finali yeniden denemek senin elinde.',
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
