/**
 * Oyuncunun gördüğü bütün yazılar. Sayılar modelden geliyor: bir denge sayısı
 * değişince notu da değişiyor. İngilizcesi `en.ts`, Almancası `de.ts`: aynı tip, etkin olanı `index.ts` seçiyor.
 */
import {
  CHAINS,
  CITY_PLAN,
  EFFECT,
  FASHION,
  HOLDING,
  MARGIN,
  MASTER_EFFECT,
  NEWS,
  PLAN_EFFECT,
  RIVAL,
  RULE_EFFECT,
  SALE_HOURS,
  SPECS,
  SPEC_EFFECT,
  WEEK,
  WHOLESALE_LONG,
  type BuildingId,
  type CitySize,
  type EventId,
  type FamilyId,
  type HelpId,
  type LandId,
  type MasterId,
  type NewsId,
  type OpeningId,
  type PlanId,
  type Reason,
  type RivalId,
  type RuleId,
  type ShopId,
  type SpecId,
  type SpecialId,
} from '@capital/lite2-model';
import { formatOf } from './format';

const { count, money, pct, percent: add, signed, times } = formatOf('tr');
const news = (id: NewsId, ready: 0 | 1): string => times(NEWS[id].times![ready]);

const building: Record<BuildingId, { name: string; note: string }> = {
  wheat: { name: 'Buğday Tarlası', note: `Değirmene buğday. Bereketli toprakta ${times(EFFECT.soil)}.` },
  mill: { name: 'Değirmen', note: 'Yanındaki Fırın’a un verir.' },
  bakery: { name: 'Fırın', note: `Yanındaki Evler ${add(EFFECT.houseBakery)} müşteri getirir.` },
  coffeefarm: { name: 'Kahve Bahçesi', note: `Kavurmaya çekirdek. Tepede ${times(EFFECT.soil)}.` },
  roast: { name: 'Kavurma', note: 'Yanındaki Kafe’ye kahve verir.' },
  cafe: { name: 'Kafe', note: `Yanındaki her başka dükkân ${add(EFFECT.cafeOtherShop)}.` },
  cotton: { name: 'Pamuk Tarlası', note: `Tekstile pamuk. Bereketli toprakta ${times(EFFECT.soil)}.` },
  textile: { name: 'Tekstil', note: 'Yanındaki Butik’e kumaş verir.' },
  boutique: { name: 'Butik', note: `Rengi günün modasıysa ${times(FASHION.match)} satar.` },
  ranch: { name: 'Besi Çiftliği', note: `Tabakhaneye deri. Koruda ${times(EFFECT.soil)}.` },
  tannery: { name: 'Tabakhane', note: 'Yanındaki Ayakkabıcı’ya deri verir.' },
  shoe: { name: 'Ayakkabıcı', note: 'Mal biriktirir, bekledikçe pahalıya satılır.' },
  house: { name: 'Evler', note: `Yanındaki dükkânlara ${add(EFFECT.houseShop)} müşteri.` },
  park: { name: 'Park', note: `Yanındaki dükkânlar ${add(EFFECT.parkShop)}, Evler ${add(EFFECT.parkHouse)}.` },
  turbine: { name: 'Rüzgâr Türbini', note: `Yanındaki her bina ${add(EFFECT.turbine)}. Tepede iki kat.` },
  market: { name: 'Pazar Yeri', note: 'Yanındaki her dükkân çeşidinden kazanır.' },
  silicon: { name: 'Silisyum Ocağı', note: `Çip Fabrikası’na silisyum. Tepede ${times(EFFECT.soil)}.` },
  chipfab: { name: 'Çip Fabrikası', note: 'Yanındaki Elektronikçi’ye çip verir.' },
  electronics: { name: 'Elektronikçi', note: 'Her gün bir kartın iki seviye birden kurulur.' },
  solar: { name: 'Güneş Tarlası', note: `Şebekeye güç. Bereketli toprakta ${times(EFFECT.soil)}.` },
  grid: { name: 'Şebeke', note: `İki karoya kadar işlemeye ${add(EFFECT.power)}. Evler istemez.` },
  powershop: { name: 'Enerji Satışı', note: 'Elektriği yanındaki Şebeke’den alır.' },
  mine: { name: 'Maden', note: `Parça Fabrikası’na metal. Tepede ${times(EFFECT.soil)}.` },
  parts: { name: 'Parça Fabrikası', note: 'Yanındaki Oto Bayi’ye parça verir.' },
  dealer: { name: 'Oto Bayi', note: `Akşam toplu satar. Her başka işleme ${add(EFFECT.dealerKinds)}.` },
  alloy: { name: 'Alaşım Tesisi', note: `Montaj Hattı’na alaşım. Anayolda ${times(EFFECT.soil)}.` },
  assembly: { name: 'Montaj Hattı', note: 'Yanındaki Havayolu’na uçak verir.' },
  airline: { name: 'Havayolu', note: `Şehirde tek. Her dükkân çeşidi ${add(EFFECT.airlineKinds)}.` },
  depot: { name: 'Depo', note: 'Ona değen binalar zincirde komşu sayılır.' },
  billboard: { name: 'Reklam Panosu', note: `Aynı sıra ve sütundaki dükkânlara ${add(EFFECT.billboard)}.` },
  harbor: { name: 'Liman', note: `Yalnız kıyıya. Bütün dükkânlara ${add(EFFECT.harbor)}.` },
  cityhall: { name: 'Belediye', note: 'Şehirde tek. Günde bir taşıma hakkı daha.' },
};

const land: Record<LandId, { name: string; note: string }> = {
  water: { name: 'Kıyı', note: `Buraya bina kurulmaz. Yanındaki Kafe ve Evler ${add(EFFECT.shore)} kazanır.` },
  plaza: { name: 'Meydan', note: `Buraya kurulan dükkân ${add(EFFECT.plaza)} kazanır.` },
  fertile: { name: 'Bereketli toprak', note: `Buğday, Pamuk ve Güneş Tarlası burada ${times(EFFECT.soil)} kazanır.` },
  hill: { name: 'Tepe', note: `Kahve Bahçesi, Maden ve Silisyum Ocağı burada ${times(EFFECT.soil)} kazanır. Rüzgâr Türbini iki kat etkili olur.` },
  grove: { name: 'Koru', note: `Besi Çiftliği burada ${times(EFFECT.soil)} kazanır. Park iki kat etkili olur.` },
  road: { name: 'Anayol', note: `Buraya kurulan dükkân ${add(EFFECT.road)}, Alaşım Tesisi ${times(EFFECT.soil)} kazanır.` },
};

const rule: Record<RuleId, { name: string; note: string }> = {
  vertical: { name: 'Dikey şehir', note: `Bina büyütmek ${pct(1 - RULE_EFFECT.verticalUpgrade)} ucuz.` },
  green: { name: 'Yeşil belediye', note: 'Park iki kat etkili.' },
  guild: { name: 'Esnaf odası', note: `Şehirdeki her başka dükkân çeşidi, bütün dükkânlara ${add(EFFECT.guild)}.` },
  industrial: { name: 'Organize sanayi', note: `Tarlasına kadar kendi zinciri olan dükkânın marjı ${pct(MARGIN.full)} yerine ${pct(MARGIN.industrial)}.` },
  nightlife: { name: 'Gece hayatı', note: `Gece ${add(RULE_EFFECT.nightlife - 1)} uzun sürer: herkes daha çok kazanır.` },
  openmarket: { name: 'Açık pazar', note: 'Aynı dükkândan çok kurunca müşteri yarı yarıya az bölünür.' },
  housing: { name: 'Konut hamlesi', note: 'Evler iki kat müşteri gönderir.' },
  seaside: { name: 'Sahil düzenlemesi', note: `Kıyıdaki her dükkân ${add(EFFECT.seaside)} kazanır.` },
  workshops: { name: 'Atölye teşviki', note: `Tarlalar ve işlemeler kendileri ${times(RULE_EFFECT.workshops)} kazanır.` },
  terrace: { name: 'Çarşı düzeni', note: `Dükkâna, yanındaki her binan ${add(EFFECT.terrace)} kazandırır.` },
  fair: { name: 'Panayır', note: `Ek kart çekmek ${pct(1 - RULE_EFFECT.fair)} ucuz.` },
  earlynews: { name: 'Erken baskı', note: 'Gazetenin haberi öğleni beklemez, sabahtan gerçek olur.' },
};

const rival: Record<RivalId, { name: string; job: string; note: string }> = {
  kemal: { name: 'Kemal Doruk', job: 'müteahhit', note: 'Meydanı ve binalarının yanındaki arsaları kapar.' },
  deniz: { name: 'Deniz Yalın', job: 'pazarlamacı', note: `Dükkânının yanına kurar, müşterini çalar: ${add(EFFECT.denizBoard)}.` },
  aras: { name: 'Aras Tunç', job: 'operasyon mühendisi', note: 'En büyük dükkânını kopyalar, müşterin bölünür.' },
  selin: { name: 'Selin Aktaş', job: 'bakkal çırağı', note: `Ucuz ve çok kurar. Yan yana binaları birbirine ${add(RIVAL.pair)} katar.` },
  ela: { name: 'Ela Berk', job: 'finansçı', note: 'İki gecede bir kurar. Öbür günler bir binanı satın almak ister.' },
  can: { name: 'Can Oral', job: 'girişimci', note: 'İlk iki gece kurmaz, son iki gece ikişer kurar. Binaları çok kazanır.' },
};

const newsText: Record<NewsId, { name: string; plain: string; ready: string }> = {
  cold: { name: 'Hava birden soğudu', plain: `Kafeler ${news('cold', 0)}`, ready: `Kafeler ${news('cold', 1)}` },
  school: { name: 'Okullar açılıyor', plain: `Ayakkabı ${news('school', 0)} değerli`, ready: `Ayakkabı ${news('school', 1)} değerli` },
  fashionweek: { name: 'Moda haftası bu şehirde', plain: `Butikler ${news('fashionweek', 0)}`, ready: `Butikler ${news('fashionweek', 1)}` },
  flour: { name: 'Una zam geldi', plain: `Kendi unu olan Fırın ${news('flour', 0)}, olmayan satamıyor`, ready: `Kendi unu olan Fırın ${news('flour', 1)}, olmayan etkilenmiyor` },
  harvest: { name: 'Bereketli hasat', plain: `Tarlasına kadar kendi zinciri olan dükkân ${news('harvest', 0)}`, ready: `Tarlasına kadar kendi zinciri olan dükkân ${news('harvest', 1)}` },
  festival: { name: 'Parkta festival', plain: `Park yanındaki dükkânlar ${news('festival', 0)}`, ready: `Park yanındaki dükkânlar ${news('festival', 1)}` },
  tourists: { name: 'Kıyıya turist otobüsleri', plain: `Su kenarındaki binalar ${news('tourists', 0)}`, ready: `Su kenarındaki binalar ${news('tourists', 1)}` },
  storm: { name: 'Fırtına geliyor', plain: `Rüzgâr Türbini’nin yanındakiler ${news('storm', 0)}`, ready: `Rüzgâr Türbini’nin yanındakiler ${news('storm', 1)}` },
  critic: { name: 'Ünlü yazar şehre geldi', plain: `En çok kazanan dükkânın ${news('critic', 0)}`, ready: `En çok kazanan dükkânın ${news('critic', 1)}` },
  subsidy: { name: 'Belediye teşvik veriyor', plain: 'Gün sonuna kadar kartlar yarı fiyatına', ready: `Gün sonuna kadar kartlar ${pct(1 - NEWS.subsidy.times![1])} ucuz` },
  strike: { name: 'Kamyoncular grevde', plain: `Mal gitmiyor: her dükkân pazardan alıyor (marj ${pct(MARGIN.bought)})`, ready: `Etkilenmiyorsun, dükkânların ${add(NEWS.strike.times![1] - 1)}` },
  crunch: { name: 'Rakibin kasası sıkıştı', plain: 'Rakip bu gece kuramıyor', ready: 'Rakip bu gece kuramıyor, binaları yarı fiyatına' },
  launch: { name: 'Yeni telefon çıktı', plain: `Elektronikçiler ${news('launch', 0)}`, ready: `Elektronikçiler ${news('launch', 1)}` },
  heatwave: { name: 'Sıcak dalgası, klimalar açık', plain: `Enerji Satışı ${news('heatwave', 0)}`, ready: `Enerji Satışı ${news('heatwave', 1)}` },
  autoshow: { name: 'Otomobil fuarı açılıyor', plain: `Oto Bayi bu akşam ${news('autoshow', 0)} satar`, ready: `Oto Bayi bu akşam ${news('autoshow', 1)} satar` },
  holiday: { name: 'Bayram tatili, uçaklar dolu', plain: `Havayolu ${news('holiday', 0)}`, ready: `Havayolu ${news('holiday', 1)}` },
  movein: { name: 'Mahalleye yeni komşular', plain: `Evler’in yanındaki dükkânlar ${news('movein', 0)}`, ready: `Evler’in yanındaki dükkânlar ${news('movein', 1)}` },
  bazaar: { name: 'Büyük pazar kuruluyor', plain: `Pazar Yeri ${news('bazaar', 0)}`, ready: `Pazar Yeri ${news('bazaar', 1)}` },
  stockup: { name: 'Herkes stok yapıyor', plain: `Malı Depo’dan geçen dükkânlar ${news('stockup', 0)}`, ready: `Malı Depo’dan geçen dükkânlar ${news('stockup', 1)}` },
  campaign: { name: 'Herkes reklamları konuşuyor', plain: `Reklam Panosu’nun gördüğü dükkânlar ${news('campaign', 0)}`, ready: `Reklam Panosu’nun gördüğü dükkânlar ${news('campaign', 1)}` },
  cruise: { name: 'Yolcu gemisi yanaşıyor', plain: `Liman’ın varsa bütün dükkânlar ${news('cruise', 0)}`, ready: `Liman’ın varsa bütün dükkânlar ${news('cruise', 1)}` },
  concert: { name: 'Belediye önünde konser', plain: `Belediye’nin yanındaki binalar ${news('concert', 0)}`, ready: `Belediye’nin yanındaki binalar ${news('concert', 1)}` },
  smallshops: { name: 'Küçük esnaf günü', plain: `1. seviye dükkânlar ${news('smallshops', 0)}`, ready: `1. seviye dükkânlar ${news('smallshops', 1)}` },
  parade: { name: 'Bayram geçidi', plain: `Meydandaki ve Anayoldaki dükkânlar ${news('parade', 0)}`, ready: `Meydandaki ve Anayoldaki dükkânlar ${news('parade', 1)}` },
};

const plan: Record<PlanId, { name: string; note: string }> = {
  shift: { name: 'Gece vardiyası', note: `Bu gece ${add(PLAN_EFFECT.shift - 1)} kazanırsın.` },
  guard: { name: 'Arsa bekçisi', note: `Bayraklı arsa korunur. Rakip başka yere, ${pct(1 - RIVAL.displaced)} küçük kurar.` },
  scout: { name: 'Pazar araştırması', note: `Yarın her elde üç yerine ${PLAN_EFFECT.scoutCards === 5 ? 'beş' : PLAN_EFFECT.scoutCards} kart.` },
  flyers: { name: 'El ilanı', note: `Yarın bütün dükkânlar ${add(EFFECT.flyers)}.` },
  wholesale: { name: 'Toptancıyla anlaşma', note: `Yarın kartlar ${pct(1 - PLAN_EFFECT.wholesalePrice)} ucuz.` },
  tip: { name: 'Muhabir dostu', note: 'Yarının gazetesinde yanlış başlıklardan biri çizili gelir.' },
  training: { name: 'Eğitim gecesi', note: 'Yarın bir hediye kartın daha olur: iki seviye birden kurulur.' },
  poach: { name: 'Rakibin müşterileri', note: `Rakibin bu gece kazandığının ${pct(PLAN_EFFECT.poach)} kadarı sana geçer.` },
};

const spec: Record<SpecId, { name: string; note: string }> = {
  palace: { name: 'Saray fırını', note: `Zinciri tarlasına kadar seninse ${times(SPEC_EFFECT.palace)} kazanır.` },
  local: { name: 'Mahalle fırını', note: `Yanındaki başka dükkânlara ${add(SPEC_EFFECT.local)} müşteri getirir.` },
  library: { name: 'Kitaplı kafe', note: `Yanındaki her başka dükkândan ${add(SPEC_EFFECT.library)} daha alır.` },
  takeaway: { name: 'Paket servis', note: `${SPEC_EFFECT.takeawayReach} arsa uzağa kadar başka dükkânlara ${add(SPEC_EFFECT.takeaway)} kazandırır.` },
  couture: { name: 'Terzihane', note: `Rengi günün modasıysa ${times(FASHION.match)} yerine ${times(SPEC_EFFECT.couture)} satar. Şehir satılırken moda sayılmaz.` },
  basics: { name: 'Günlük giyim', note: `Renge bakmaz, her gün ${times(SPEC_EFFECT.basics)} satar. Şehir satılırken de sayılır.` },
  bespoke: { name: 'Ismarlama', note: `Malı ${WHOLESALE_LONG.length - 1} güne kadar değerlenir, en çok ${times(WHOLESALE_LONG.at(-1)!)}.` },
  sport: { name: 'Spor ayakkabı', note: `Mal biriktirmez. Her saat nakit satar ve ${times(SPEC_EFFECT.sport)} kazanır.` },
  lab: { name: 'Laboratuvar', note: `Günde bir yerine ${SPEC_EFFECT.lab} hediye kart verir.` },
  online: { name: 'İnternet satışı', note: `Her zaman ${add(SPEC_EFFECT.online)} kazanır.` },
  greenpower: { name: 'Yeşil elektrik', note: `Şehirdeki her Güneş Tarlası ve Rüzgâr Türbini ${add(SPEC_EFFECT.greenpower)} kazandırır.` },
  charger: { name: 'Şarj istasyonu', note: `Yanındaki her binana ${add(SPEC_EFFECT.charger)} kazandırır.` },
  gallery: { name: 'Büyük galeri', note: `Her başka işleme türü ${add(EFFECT.dealerKinds)} yerine ${add(SPEC_EFFECT.gallery)} kazandırır.` },
  fleet: { name: 'Filo satışı', note: `Şehirdeki her başka dükkânın ${add(SPEC_EFFECT.fleet)} kazandırır.` },
  hub: { name: 'Aktarma merkezi', note: `Şehirdeki bütün başka dükkânlara ${add(SPEC_EFFECT.hub)} kazandırır.` },
  charter: { name: 'Kiralık uçak', note: `Her başka dükkân türü ${add(EFFECT.airlineKinds)} yerine ${add(SPEC_EFFECT.charter)} kazandırır.` },
};

function reason({ code, how, value }: Reason): string {
  switch (code) {
    case 'marginBought': return `Malı pazardan: marj ${pct(value)}`;
    case 'marginPartial': return `Malı kendi binandan: marj ${pct(value)}`;
    case 'marginFull': return `Zincir tamam: marj ${pct(value)}`;
    case 'strike': return `Grev, malı pazardan: marj ${pct(value)}`;
    case 'delivery': return `Büyük tedarikçi ${add(value)}`;
    case 'plaza': return `Meydan ${add(value)}`;
    case 'road': return `Anayol ${add(value)}`;
    case 'soil': return `Sevdiği toprak ${times(value)}`;
    case 'shore': return `Kıyı ${add(value)}`;
    case 'house': return `Evler ${add(value)}`;
    case 'park': return `Park ${add(value)}`;
    case 'turbine': return `Rüzgâr Türbini ${add(value)}`;
    case 'otherShop': return `Komşu dükkân ${add(value)}`;
    case 'flour': return `Değirmenin unu ${add(value)}`;
    case 'goods': return `Komşu ailenin malı ${add(value)}`;
    case 'depot': return `Depodan gelen mal ${add(value)}`;
    case 'power': return `Şebekenin elektriği ${add(value)}`;
    case 'billboard': return `Reklam Panosu ${add(value)}`;
    case 'harbor': return `Liman ${add(value)}`;
    case 'processKinds': return `Şehirdeki başka işlemeler ${add(value)}`;
    case 'shopKinds': return `Şehirdeki başka dükkânlar ${add(value)}`;
    case 'color': return value >= 1 ? `Günün rengi ${times(value)}` : `Bugün başka renk moda ${times(value)}`;
    case 'crowd': return `Müşteri bölünüyor ${add(value - 1)}`;
    case 'guild': return `Esnaf odası ${add(value)}`;
    case 'marketKinds': return value ? `Yanındaki ${value} çeşit dükkân ${times(value)}` : 'Yanında dükkân yok';
    case 'denizBoard': return `Deniz’in binası ${add(value)}`;
    case 'master': return `Usta ${add(value)}`;
    case 'flyers': return `El ilanı ${add(value)}`;
    case 'seaside': return `Sahil düzenlemesi ${add(value)}`;
    case 'terrace': return `Çarşı düzeni ${add(value)}`;
    case 'workshops': return `Atölye teşviki ${times(value)}`;
    case 'spec': return `Uzmanlığı ${how === 'times' ? times(value) : add(value)}`;
    case 'specNear': return `Uzman komşu ${add(value)}`;
    case 'news': return value ? `Haber ${times(value)}` : 'Haber: bugün satamıyor';
  }
}

const family: Record<FamilyId, string> = { bread: 'Ekmek', coffee: 'Kahve', fashion: 'Moda', leather: 'Deri', tech: 'Teknoloji', energy: 'Enerji', auto: 'Otomotiv', aviation: 'Havacılık' };

const master: Record<MasterId, { name: string; note: string }> = {
  baker: { name: 'Usta fırıncı', note: `Fırınlar ${pct(EFFECT.master)} fazla kazanır.` },
  barista: { name: 'Kahve ustası', note: `Kafeler ${pct(EFFECT.master)} fazla kazanır.` },
  tailor: { name: 'Terzi', note: `Butikler ${pct(EFFECT.master)} fazla kazanır.` },
  cobbler: { name: 'Kunduracı', note: `Ayakkabıcılar ${pct(EFFECT.master)} fazla kazanır.` },
  coder: { name: 'Yazılımcı', note: `Elektronikçiler ${pct(EFFECT.master)} fazla kazanır.` },
  electrician: { name: 'Elektrikçi', note: `Enerji Satışı ${pct(EFFECT.master)} fazla kazanır.` },
  mechanic: { name: 'Oto ustası', note: `Oto Bayi ${pct(EFFECT.master)} fazla kazanır.` },
  pilot: { name: 'Kaptan pilot', note: `Havayolu ${pct(EFFECT.master)} fazla kazanır.` },
  architect: { name: 'Mimar', note: `Şehre ${MASTER_EFFECT.architectBuildings} hazır binayla başlarsın.` },
  estate: { name: 'Emlakçı', note: `Günde ${MASTER_EFFECT.estateMoves} bina taşırsın. Rakibin binaları ${pct(1 - MASTER_EFFECT.estateBuyout)} ucuz.` },
  accountant: { name: 'Muhasebeci', note: `Bütün kartlar ${pct(1 - MASTER_EFFECT.accountantPrice)} ucuz.` },
  journalist: { name: 'Muhabir', note: 'Her sabah yanlış başlıklardan biri çizili gelir.' },
  foreman: { name: 'Şantiye şefi', note: `Dükkânlara mal veren binaların kartları ${pct(1 - MASTER_EFFECT.foremanPrice)} ucuz.` },
  trader: { name: 'Simsar', note: `Her gün çektiğin ilk ek kart ${pct(1 - MASTER_EFFECT.traderPrice)} ucuz.` },
  nightowl: { name: 'Gece müdürü', note: `Geceleri ${pct(MASTER_EFFECT.nightowl - 1)} fazla kazanırsın. Rakibinki değişmez.` },
  lawyer: { name: 'Avukat', note: 'Başka boş arsa varken rakip bayrağını binalarının yanına dikemez.' },
};

const size: Record<CitySize, { name: string; rival: string }> = {
  town: { name: 'Kasaba', rival: 'rakibi yumuşak' },
  city: { name: 'Şehir', rival: 'rakibi çetin' },
  metro: { name: 'Büyükşehir', rival: 'rakibi çetin' },
};

/** Bir şehre giden yardım yalnız ilk gün sürüyor: o şehrin menüsünde bugünün, öncesinde sıradakinin sözü. */
const helpOf = (first: string, paper: string): Record<HelpId, string> => ({
  scout: `${first} her elde ${PLAN_EFFECT.scoutCards === 5 ? 'beş' : PLAN_EFFECT.scoutCards} kart`,
  flyers: `${first} bütün dükkânlar ${add(EFFECT.flyers)}`,
  wholesale: `${first} kartlar ${pct(1 - PLAN_EFFECT.wholesalePrice)} ucuz`,
  tip: `${paper} yanlış başlıklardan biri çizili`,
  training: `${first} bir hediye kart: iki seviye birden kurulur`,
});
const help = helpOf('Sıradaki şehrin ilk günü', 'Sıradaki şehrin ilk gazetesinde');
const helpToday = helpOf('Bugün', 'Bugünün gazetesinde');

const event: Record<EventId, { name: string; text: string; take: string; help: string }> = {
  newspaper: { name: 'gazeteci dostun', text: 'Şehrin gazetesi yıllık reklamını senden aldı. Muhabiri de sana bir iyilik borçlu.', take: 'Reklam parasını al', help: 'İyiliği iste' },
  wholesaler: { name: 'toptancının hediyesi', text: 'Toptancı bu yılın en iyi müşterisini seçti: sen.', take: 'Primi al', help: 'İndirim iste' },
  graduates: { name: 'çıraklar usta oldu', text: 'Dükkânlarında yetişen çıraklar belgelerini aldı.', take: 'Kursun kârını al', help: 'Birini yanına al' },
  printer: { name: 'matbaada fazla ilan', text: 'Matbaa sipariş ettiğinden çok ilan basmış.', take: 'İlanları sat', help: 'İlanları götür' },
  surveyor: { name: 'yeni haritalar', text: 'Kadastrocu komşu şehirlerin haritasını çıkarmış.', take: 'Haritayı sat', help: 'Haritayı sakla' },
  festival: { name: 'meydanda festival', text: 'Bu yılın festivali senin kurduğun meydandaydı.', take: 'Stant kirasını al', help: 'Afişleri götür' },
  harvest: { name: 'bol hasat', text: 'Tarlalar bu yıl iki kat verdi, depolar doldu.', take: 'Fazlasını sat', help: 'Ucuz mal ayır' },
  architects: { name: 'mimarlar toplandı', text: 'Mimarlar odası yeni şehir için çizdiklerini sana gösterdi.', take: 'Danışmanlık ücretini al', help: 'Çizimleri al' },
};

const SLOT = ['', 'bir', 'iki', 'üç'];
const familyOpening = (id: FamilyId): { name: string; note: string } => ({ name: family[id], note: `${CHAINS[id].map((k) => building[k].name).join(', ')} ve ustası.` });
const specOpening = (id: FamilyId): { name: string; note: string } => {
  const shop = CHAINS[id][2];
  return { name: `${building[shop].name} uzmanlığı`, note: `3. seviyede seçersin: ${SPECS[shop as ShopId].map((one) => spec[one as SpecId].name).join(' ya da ')}.` };
};
const specialOpening = (id: SpecialId): { name: string; note: string } => building[id];
const opening: Record<OpeningId, { name: string; note: string }> = {
  leather: familyOpening('leather'), tech: familyOpening('tech'), energy: familyOpening('energy'), auto: familyOpening('auto'), aviation: familyOpening('aviation'),
  market: specialOpening('market'), depot: specialOpening('depot'), billboard: specialOpening('billboard'), harbor: specialOpening('harbor'), cityhall: specialOpening('cityhall'),
  'spec-bread': specOpening('bread'), 'spec-coffee': specOpening('coffee'), 'spec-fashion': specOpening('fashion'), 'spec-leather': specOpening('leather'),
  'spec-tech': specOpening('tech'), 'spec-energy': specOpening('energy'), 'spec-auto': specOpening('auto'), 'spec-aviation': specOpening('aviation'),
  metro: { name: 'Büyükşehir', note: `Adaylardan biri ${CITY_PLAN.metro.size}×${CITY_PLAN.metro.size} arsalık şehir olur: ${CITY_PLAN.metro.days} gün, iki kural, kazanırsan çok sermaye.` },
  slot2: { name: 'İkinci usta yeri', note: `Şehre ${SLOT[2]} usta götürürsün.` },
  slot3: { name: 'Üçüncü usta yeri', note: `Şehre ${SLOT[3]} usta götürürsün.` },
};
const CITIES = [
  'Kıyıköy', 'Tepebaşı', 'Ovacık', 'Gülpınar', 'Limanönü', 'Çınaraltı', 'Yelkenli', 'Bağlarbaşı', 'Kumluca', 'Harmanlı', 'Taşköprü', 'Akpınar',
  'Zeytinli', 'Karaçam', 'Yeşilova', 'Kavaklı', 'Çamlıbel', 'Değirmendere', 'Akçakıyı', 'Güneşli', 'Pınarbaşı', 'Söğütlü', 'Kayabaşı', 'Fenerköy',
  'Elmalık', 'Mercanköy', 'Sarıkum', 'Alacahöyük', 'Çiçekdağı', 'Yaylapınar', 'Narlıdere', 'Kestanelik', 'İncirli', 'Göksu', 'Turunçova', 'Balıkova',
  'Rüzgârlı', 'Derebağ', 'Menekşe', 'Uzunköprü',
] as const;

export const turkish = {
  building,
  land,
  rule,
  rival,
  news: newsText,
  plan,
  spec,
  reason,
  family,
  master,
  size,
  help,
  helpToday,
  event,
  opening,
  /** Butik’in renkleri; her birinin kendi şekli var. */
  color: [
    { name: 'kırmızı', shape: 'yuvarlak' },
    { name: 'mavi', shape: 'kare' },
    { name: 'sarı', shape: 'üçgen' },
  ],
  city: CITIES,
  part: ['Sabah', 'Öğle', 'Akşam'],
  night: 'Gece',

  title: 'Şehri sen kur',
  loading: 'Şehir hazırlanıyor…',
  noScene: 'Bu cihazda üç boyutlu çizim açılamadı. Tarayıcını güncelleyip yeniden dene.',
  lostScene: 'Çizim durdu, geri geliyor…',
  trouble: {
    disk: 'Bu tarayıcı kayıt tutmuyor: sayfayı kapatınca şehir silinir.',
    newer: 'Oyunun yeni sürümü açılmış. Sayfayı yenile; bu pencerede oynadıkların kaydedilmiyor.',
  },
  otherTab: 'Oyun başka bir sekmede ilerlemiş. Kaldığı yerden sürüyor.',

  perHour: (x: number) => `saatte ${money(x)}`,
  dayOf: (city: string, day: number, days: number) => `${city} · ${day}.\u00a0gün\u00a0/\u00a0${days}`,
  share: (x: number) => `Sen %${x}`,
  shareLabel: (x: number, name: string) => `Şehrin saatlik gelirinin yüzde ${x} kadarı sende, kalanı ${name} adlı rakipte`,
  shareEmpty: 'Şehir kimin olacak?',
  fashionToday: (color: string) => `Bugün moda: ${color}`,
  fashionTomorrow: (color: string) => `Yarın moda: ${color}`,
  menu: 'Menü',
  /** Menünün altındaki bağlar ve hazır e-posta (report.ts). */
  report: { open: 'Sorun bildir', subject: 'CapitalForge Lite: sorun', prompt: 'Ne yaptın, ne oldu, ne bekliyordun?', lang: 'Dil', account: 'Hesap', none: 'yok' },
  support: 'Destek',
  privacy: 'Gizlilik',

  pickCard: 'Bir kart seç',
  tapLot: 'Arsaya dokun',
  chooseSpot: (name: string) => `${name} nereye taşınsın?`,
  chooseSpotNote: 'Bir arsaya dokun, farkını gör.',
  grows: 'Büyütür',
  fits: 'Uyar',
  /** Elektronikçinin ya da eğitim gecesinin hediyesi. */
  gift: '2 seviye',
  giftNote: 'Hediye kart: iki seviye birden, tek seviyenin fiyatına.',
  free: 'bugün bedava',
  fresh: 'Kartları değiştir',
  pass: 'Bu turu geç',
  passNote: 'parayı biriktir',
  extra: 'Bir kart daha çek',
  extraNote: (cost: string) => `${cost} + kartın fiyatı`,
  toNoon: 'Öğlene geç',
  toEvening: 'Akşama geç',
  toNight: 'Geceye geç',
  toMorning: 'Sabaha geç',
  toSale: 'Şehri sat',
  hoursGain: (hours: number, gain: number) => `${hours} saatte ${signed(gain)}`,
  tonight: 'Gece oldu. Şehir sen uyurken de çalışır.',

  perHourGain: (x: number) => `${signed(x)} / saat`,
  /** Önizlemenin büyük sayısı sakin günün; haber ve moda bugünü değiştiriyorsa. */
  todayGain: (x: number) => `Normal günde böyle, bugün ${signed(x)}`,
  price: (x: number) => `Fiyatı ${money(x)}`,
  level: (l: number) => `${l}. seviye`,
  build: 'Buraya kur',
  grow: 'Büyüt',
  poor: 'Paran yetmiyor',
  noLot: 'Yeri yok',
  cancel: 'Vazgeç',
  close: 'Kapat',
  grabFlag: 'Rakibin istediği arsa',
  emptyLot: 'Boş arsa',
  emptyLotNote: 'Buraya bir bina kurabilirsin.',
  flagNote: (name: string) => `${name} bu gece buraya kurmak istiyor.`,
  rivalBuilding: 'Rakibin binası',
  rivalCopy: (name: string) => `${name} dükkânının kopyası`,
  buyout: 'Satın al ve yık',
  buyoutNote: (cost: string) => `${cost} · arsa boşalır`,
  move: 'Taşı',
  moveHere: 'Buraya taşı',
  moveNote: (left: number) => (left > 1 ? `bugün ${left} kez bedava` : left ? 'bugün bedava' : 'bugün taşıdın'),
  rivalEarns: (rate: string) => `Geliri ${rate}.`,
  stockHour: (x: number) => `saatte ${money(x)} mal`,
  stock: (worth: string, rate: number) => `Depoda ${worth} değerinde ayakkabı${rate > 1 ? ` (${times(rate)})` : ''}`,
  stockWait: (rate: number) => `Yarına kadar beklersen ${times(rate)}`,
  stockFull: 'Fiyat en yüksek yerinde',
  sell: 'Toptan sat',
  evening: (worth: string) => `Biriken ${worth}, akşam satılır`,
  /** Şebekenin yanındaki Evler: evin, şebekenin ve dükkânın yanında. */
  silence: {
    house: 'Yanında Şebeke var: müşteri göndermez',
    grid: 'Yanındaki Evler müşteri göndermez',
    shop: 'Yanındaki Evler Şebeke yüzünden müşteri göndermiyor',
  },
  noIncome: 'Kendisi para kazanmaz.',

  /** Üçüncü seviyenin seçimi. */
  specTitle: (name: string) => `${name}: hangi yoldan büyüsün?`,
  specNote: 'Üçüncü seviyeye çıktı. İki yoldan birini seç: bedava, geri dönüşü yok.',
  specNow: (delta: number) => `Şimdi ${signed(delta)} / saat`,
  specDays: (delta: number, today: number) => `Normal günde ${signed(delta)}, bugün ${signed(today)} / saat`,
  specToday: (delta: number) => `Bugün ${signed(delta)} / saat`,
  specLater: 'Geliri hemen değişmez',
  specSoon: 'Kurunca uzmanlık seçersin',
  specialise: 'Uzmanlaştır',
  specialiseNote: 'bedava',
  later: 'Sonra',
  specLast: 'Son gece: şehir satılmadan seçebileceğin son an. Bedava, geri dönüşü yok.',
  specSkip: 'Seçmeden geç',

  /** Ela’nın teklifi. */
  offer: (name: string, price: string) => `${name} bu bina için ${price} veriyor. Bugün geçerli.`,
  offerLoss: (loss: number) => (loss >= 0.5 ? `Satarsan bina onun olur, gelirin saatte ${money(loss)} düşer.` : 'Satarsan bina onun olur.'),
  offerPaper: (name: string, building: string, price: string) => `${name} ${building} binanı ${price} karşılığında almak istiyor. Binanın başında tabelası duruyor.`,
  accept: 'Binayı sat',
  paid: 'Bu binayı senden aldı: ödediğinden ucuza geri vermez.',

  paper: (city: string) => `${city} Postası`,
  dayNo: (day: number) => `${day}. gün`,
  paperNote: 'Üç başlıktan yalnız biri öğlen gerçek olur. Birine hazırlan: çıkarsa etkisi büyür.',
  paperEarly: 'Üç başlıktan yalnız biri doğru ve hemen gerçek olur. Birine hazırlan: çıkarsa etkisi büyür.',
  odds: ['güçlü söylenti', 'söylenti', 'zayıf söylenti'],
  oddsLabel: (chance: number, tag: string) => `%${Math.round(chance * 100)} · ${tag}`,
  oddsFalse: 'doğru değil',
  ifReady: 'Hazırlanırsan:',
  ready: 'Hazırdın',
  nightResult: (gain: number) => `Gece kazancın ${signed(gain)}`,
  /** Rakibin gecesi: bayraklı arsalara ve onları alamayınca başka yere kurduğu bina sayısı. */
  rivalNight: (name: string, flagged: number, elsewhere: number) =>
    !flagged && !elsewhere ? `${name} bu gece kuramadı.`
    : !elsewhere ? `${name} bayrak diktiği ${flagged > 1 ? 'iki arsaya da' : 'arsaya'} kurdu.`
    : flagged ? `${name} bayraklı arsanın birine kurdu, öbürünü alamayınca başka yere küçük kurdu.`
    : `${name} istediği ${elsewhere > 1 ? 'arsaları alamadı, başka yerlere' : 'arsayı alamadı, başka yere'} küçük kurdu.`,

  /** Bu gece işi olmayan planın notu (`idlePlan`). */
  idlePlan: { guard: 'Bu gece işi yok: rakip bayrak diktiği arsaya kuramıyor.', poach: 'Bu gece işi yok: rakibin binası yok.' } as Partial<Record<PlanId, string>>,
  planTitle: 'Bu gece için bir plan',
  planNote: 'Sen yokken şehir çalışmaya devam eder. Hiçbir plan para kaybettirmez.',

  sold: (city: string) => `${city} satıldı`,
  stars: (n: number) => `${n} yıldız`,
  saleText: (stars: 1 | 2 | 3, name: string) =>
    stars === 3 ? `${name} çok geride kaldı.` : stars === 2 ? `${name} geride kaldı. Üç yıldız için onun iki katı değer gerek.` : `${name} bu kez öne geçti. Sıradaki şehirde yine karşındasın.`,
  yourCity: 'Senin şehrin',
  saleHow: `Değer: kasan ve ${SALE_HOURS} saatlik gelirin.`,
  bestShop: (name: string, level: number) => `En iyisi: ${name}, ${level}. seviye`,
  cards: (n: number) => `${n} bina`,
  chains: (n: number) => `${n} tam zincir`,
  saleCapital: (hourly: number) => `sermaye. Haritanda saatte ${hourly} daha kazandırır.`,

  chooseCity: 'Sıradaki şehri seç',
  chooseCityNote: 'Arazi, kural, rakip ve kartlar her şehirde başka. Çetin rakibin şehri, kazanırsan daha çok sermaye verir.',
  cityFamilies: (list: string[]) => `Aileler: ${list.join(', ')}`,
  citySpecials: (list: string[]) => `Özel binalar: ${list.join(', ')}`,
  mapLabel: 'Şehrin arazisi',
  cityNo: (n: number) => `${n}. şehir`,
  days: (n: number) => `${n} gün`,
  saleRange: (low: number, high: number) => `Satışı ${count(low)}–${count(high)} sermaye`,

  /** Şehirler arası. */
  holding: 'Holding',
  toHolding: 'Holdinge git',
  backToCity: 'Şehre dön',
  citiesSold: (n: number) => `${n} şehir`,
  tabs: { next: 'Sıradaki', atlas: 'Harita', invest: 'Yatırım', masters: 'Ustalar', league: 'Lig' },
  capital: 'Sermaye',
  collect: 'Topla',
  collected: (n: number) => `+${count(n)} sermaye`,
  hourly: (n: number) => `saatte ${count(n)}`,
  meterNote: `${HOLDING.hours} saatte dolar`,
  fullMeter: 'Doldu, artık birikmiyor',
  plus: (n: number) => `+${count(n)}`,

  atlasNote: (n: number) => `Sattığın şehirler sen yokken de kazanır: saatte ${count(n)} sermaye.`,
  miniLabel: 'Şehrin satıldığı günkü hâli',
  miniPlain: 'Sattığın şehir',

  investNote: 'Sermaye yeni oynama yolları açar. Her açılım sonrakini biraz pahalandırır.',
  investLater: 'Açtıkların sıradaki şehirden başlayarak geçerli.',
  investHint: 'Sermayen yeni bir şey açmaya yetiyor',
  groups: { family: 'Aileler', special: 'Özel binalar', rest: 'Büyükşehir ve usta yerleri', spec: 'Uzmanlıklar' },
  openUp: 'Aç',
  openLabel: (name: string, price: number) => `${name}: ${count(price)} sermayeye aç`,
  opened: 'Açık',
  openedNow: (name: string, inCity: boolean) => `${name} açıldı${inCity ? ', sıradaki şehirden geçerli' : ''}`,
  missing: (n: number) => `${count(n)} eksik`,
  needs: (id: OpeningId | 'family') => (id === 'family' ? `Önce ${CITY_PLAN.metro.families}. aile` : `Önce ${opening[id].name}`),
  readyLabel: (n: number) => `${n} tanesi alınabilir`,

  mastersCount: (n: number, all: number) => `${all} ustadan ${n} tanesi seninle.`,
  teamSize: (n: number) => `Her şehre en çok ${SLOT[n]} usta gider.`,
  hireTitle: 'Bir usta seç',
  hireNote: 'Seçtiğin usta kalıcı olur. Hangi şehre gideceğine sen karar verirsin.',
  hireMore: (n: number) => `${n} seçim var`,
  hired: (name: string) => `${name} artık seninle`,
  team: 'Şehre götüreceğin ustalar',
  yourTeam: 'Ustaların',
  teamCount: (n: number, max: number) => `${n} / ${max}`,
  idleMaster: 'Bu şehirde işi yok: dükkânı destede değil.',
  helpTitle: 'Yardımın hazır.',
  helpUsed: 'Yardımın:',
  helpTwice: 'Muhabir bunu zaten her sabah yapıyor.',
  start: 'Başla',
  otherCity: 'Başka şehir seç',

  /** Eski oyundan gelen oyuncu: ilk açılıştaki sayfa ve haritadaki anı. */
  moved: {
    title: 'Lite baştan kuruldu',
    text: 'Artık şehri sen kuruyorsun: kartını seç, arsaya kur, zinciri tamamla, şehri sat.',
    account: 'Lig hesabın, bölümün ve özel liglerin yerinde.',
    stars: (n: number) => `Eski holdingin ${count(n)} yıldızıyla haritanda.`,
    city: 'Eski şehrin haritanda.',
    pays: (n: number) => `Sattığın şehirlerle birlikte saatte ${count(n)} sermaye kazandırır.`,
    capital: 'başlangıç sermayesi. Holdinginde yeni yollar açar.',
    first: 'İlk şehrini kur',
    on: 'Devam et',
  },
  past: 'İlk holding',

  welcome: 'Tekrar hoş geldin',
  whileAway: 'sermaye birikti. Seçince senin olur.',
  capitalNow: 'Hemen sermayene eklenir.',
  helpTag: 'yardım',
  helpReplaced: 'Bekleyen yardımının yerine geçer.',
  helpShop: 'Sıradaki şehre yardım',
  helpShopNote: 'Açacak yol kalmadı. Sermayen artık sıradaki şehrin ilk gününe yardım alır, şehir başına bir tane.',
  helpBuyLabel: (name: string) => `${name} yardımını ${count(HOLDING.help)} sermayeye al`,
  helpBuy: 'Al',
  helpBought: 'Hazır',

  /** Haftanın şehri ve ligi. */
  league: {
    title: 'Haftanın şehri',
    locked: 'Lig, üçüncü şehrini satınca açılır.',
    lockedLeft: (n: number) => (n === 1 ? 'Bir şehir kaldı.' : `${n} şehir kaldı.`),
    same: 'Herkes aynı şehri oynuyor: aynı arazi, aynı kartlar, aynı haberler.',
    once: 'Günde bir hakkın var. En iyi satışın sayılır.',
    elsewhere: 'Bugünkü hakkını başka cihazında başlatmışsın. Buradan baştan oynayabilirsin.',
    prize: `Bitirdiğin her hak ${count(WEEK.prize)} sermaye getirir.`,
    runs: (when: string) => `Hakkın ${when} kadar sürer.`,
    sending: 'Sonucun gönderiliyor…',
    unsent: (when: string) => `Sonucun gönderilemedi. Bağlanınca gider; ${when} kadar vaktin var.`,
    done: (hours: number) => `Bugünkü hakkını kullandın. Yenisine ${hours} saat var.`,
    loading: 'Lig açılıyor…',
    offline: 'Lig sunucusuna ulaşılamıyor. Oynadıkların cihazında duruyor.',
    client: 'Oyunun yeni sürümü hazır. Sayfayı yenile.',
    server: 'Lig sunucusu güncelleniyor. Oynadıkların cihazında duruyor.',
    late: 'Gün bitti, sonucun gönderilememişti. Bağlanınca sayılıp sayılmadığını göreceksin.',
    lost: {
      day: 'Gün bitti, bu hak yandı. Yeni hakkın hazır.',
      used: 'Bugünkü hakkını başka cihazında bitirmişsin. Buradaki sayılmadı.',
      moves: 'Sunucu bu oynanışı sayamadı. Hakkını yeniden oynayabilirsin.',
      account: 'Hesabın silinmiş, bugünkü hakkın onunla gitti. Şehirlerin bu cihazda duruyor.',
    },
    fail: {
      offline: 'Lig sunucusuna ulaşılamıyor. Bağlanınca yeniden dene.',
      client: 'Oyunun yeni sürümü hazır. Sayfayı yenile.',
      server: 'Lig sunucusu güncelleniyor. Biraz sonra yeniden dene.',
      auth: 'Hesabın bulunamadı. Yeniden dene.',
      busy: 'Sunucu şu an yoğun. Biraz sonra yeniden dene.',
      refused: {
        name: 'Ad 3 ile 16 harf arasında olsun; harf, rakam ve boşluk kullan.',
        'name-blocked': 'Bu ad olmaz, başka bir ad seç.',
        code: 'Bu kod tutmadı. Süresi dolmuş ya da yanlış yazılmış olabilir.',
        full: 'Bu lig dolu.',
        limit: 'Daha fazla özel lige giremezsin. Önce birinden ayrıl.',
        used: 'Bugünkü hakkını kullanmışsın.',
        locked: 'Lig, üçüncü şehrini satınca açılır.',
        unnamed: 'Önce tabloda görünecek adını yaz.',
        save: 'Oyunun daha sunucuya gitmedi. Yeniden dene.',
        moves: 'Sunucu bu oynanışı sayamadı.',
        day: 'Gün bitti, bu hak yandı.',
        run: 'Bu hak sunucuda bulunamadı.',
      },
      other: 'Olmadı. Yeniden dene.',
    },
    play: 'Bugünkü hakkını oyna',
    resume: 'Devam et',
    retry: 'Yeniden dene',
    reload: 'Sayfayı yenile',
    back: 'Lige dön',

    masters: 'Haftanın ustaları',
    inside: 'Ustalar, aileler ve özel binalar',
    families: 'Aileler',
    specials: 'Özel binalar',

    nameLabel: 'Tabloda görünecek adın',
    nameGo: 'Lige gir',
    nameSaved: (name: string) => `Tabloda adın: ${name}`,

    division: ['Bronz lig', 'Gümüş lig', 'Altın lig', 'Elmas lig'],
    weekLeft: (days: number) => (days <= 1 ? 'son gün' : `${days} gün kaldı`),
    best: (value: string) => `Bu haftaki en iyi satışın ${value}.`,
    noGroup: 'Haftanın şehrine başlayınca bir gruba girersin.',
    ups: (n: number) => `Hafta bitince ilk ${n} bir üst lige çıkar.`,
    downs: (n: number) => `Son ${n} bir alt lige iner.`,
    up: 'üst lige çıkıyor',
    down: 'alt lige iniyor',
    all: (n: number) => `Hepsini göster (${n})`,
    you: 'sen',
    none: 'daha satmadı',

    clubs: 'Özel liglerim',
    noLeagues: 'Arkadaşlarınla aynı tabloda yarış: bir lig kur, kodunu gönder.',
    create: 'Yeni lig',
    createLabel: 'Ligin adı',
    createGo: 'Kur',
    enterLabel: 'Arkadaşının kodu',
    enterGo: 'Katıl',
    code: 'Kod',
    copy: 'Kodu kopyala',
    copied: 'Kod kopyalandı',
    leave: 'Ayrıl',
    leaveSure: 'Emin misin?',

    stars: 'En çok yıldız',
    starsMine: (rank: number, stars: number) => `Senin yerin ${rank}., ${stars} yıldızla.`,

    account: 'Hesap ve cihazlar',
    id: (id: string) => `Hesap kimliği: ${id}`,
    rename: 'Adını değiştir',
    renameGo: 'Kaydet',
    move: 'Oyununu başka cihaza taşı',
    moveNote: 'Kod al, öbür cihazda gir. İki cihaz da aynı holdingi oynar.',
    moveGo: 'Kod al',
    moveCode: 'Öbür cihazda bu kodu gir. 10 dakika geçerli.',
    claimLabel: 'Öbür cihazdan aldığın kod',
    claimGo: 'Getir',
    claimSure: 'Emin misin? Bu cihazdaki holding gider, yerine öbür cihazdaki gelir.',
    claimYes: 'Evet, getir',
    claimed: 'Holdingin bu cihazda',
    bring: 'Oyununu başka cihazdan getir',
    bringNote: 'Öbür cihazda Lig sekmesindeki “Hesap ve cihazlar” bölümünden kod al, buraya yaz.',
    erase: 'Hesabını sil',
    eraseNote: 'Lig sonuçların, özel liglerin ve sunucudaki kaydın silinir. Holdingin bu cihazda kalır.',
    eraseSure: 'Emin misin? Geri dönüşü yok',
    erased: 'Hesabın silindi',

    record: 'Haftanın en iyi satışın!',
    notRecord: (value: string) => `Bu haftaki en iyin ${value}, o sayılıyor.`,
    rank: (n: number) => `Grubunda ${n}. sıradasın.`,
    earned: 'sermaye holdingine geçti.',
    counted: 'Sonucun tabloda.',
  },

  sound: 'Ses',
  soundLevels: ['Kapalı', 'Kısık', 'Orta', 'Yüksek'],
  language: 'Dil',
  notice: {
    meter: 'Sermaye sayacın doldu',
    meterBody: (x: number) => `${count(x)} sermaye seni bekliyor. Toplayana kadar artmıyor.`,
    day: 'Bir hakkın seni bekliyor',
    dayBody: 'Haftanın şehri için hakkın hazır. Oynamazsan yanıyor.',
    week: 'Haftanın şehri bitiyor',
    weekBody: 'Son hakkınla grubundaki yerini yükseltebilirsin.',
    setting: 'Bildirimler',
    ask: 'Sermaye sayacı dolunca haber verelim mi?',
    yes: 'Haber ver',
    no: 'Gerek yok',
    on: 'Tamam, haber vereceğiz.',
    denied: 'Bildirimler kapalı. Telefonunun ayarlarından izin ver.',
  },
  textSize: 'Yazı boyu',
  textSizes: ['Normal', 'Büyük', 'En büyük'],
  palette: 'Renk körlüğüne uygun renkler',
  calm: 'Hareketi azalt',
  buzz: 'Titreşim',
  on: 'Açık',
  off: 'Kapalı',
  restart: 'Bu şehre baştan başla',
  restartSure: 'Emin misin? Bu şehirdeki binaların silinir',
  skip: 'İlk şehri atla',
  skipSure: 'Emin misin? İlk şehir ve dersleri kapanır',
  skipShort: 'Atla',
  skipAsk: 'Emin misin? İlk şehir ve dersleri kapanır.',
  skipYes: 'Evet, atla',
  back: 'Oyuna dön',

  say: {
    hours: (hours: number, gain: number) => `${hours} saat geçti: ${signed(gain)}`,
    night: (gain: number) => `Gece boyunca ${signed(gain)}`,
    linked: (shop: string) => `${shop} artık malı kendi binandan alıyor`,
    full: (shop: string) => `Zincir tamam! ${shop} tarlasından tezgâhına senin`,
    claimed: 'Rakibin istediği arsayı kaptın',
    bought: 'Rakibin binası yıkıldı, arsa boş',
    dealt: (building: string, cash: number) => `${building} satıldı: ${signed(cash)}`,
    special: (building: string, spec: string) => `${building} artık uzman: ${spec}`,
    refused: { cash: 'Paran yetmiyor', tile: 'Buraya olmaz', shore: 'Yalnız kıyıya kurulur', only: 'Şehirde bir tane olur: kurulu olanı büyüt' },
    news: (name: string, effect: string) => `${name}! ${effect}`,
  },

  tile: {
    row: (row: number, column: number) => `${row}. sıra, ${column}. arsa`,
    mine: (name: string, level: number, rate: string) => `${name}, ${level}. seviye, ${rate}`,
    rival: 'rakibin binası',
    flag: 'rakip bu gece buraya kuracak',
    offer: (price: string) => `rakip ${price} teklif ediyor`,
    spec: (name: string) => `uzmanlığı ${name}`,
    empty: 'boş',
  },
  board: 'Şehir tahtası',
  cardLabel: (name: string, price: string, note: string) => `${name}, ${price}. ${note}`,

  lesson: {
    pickCard: 'Bir kart seç, sonra bir arsaya dokun.',
    neighbour: 'Değirmen Fırın’a un verir. Fırın’ın yanındaki arsalardan birine kur.',
    chain: 'Yan yana binalar birbirini besler. Kartı bırakmadan kazancını görürsün.',
    noon: 'Şehir çalışırken para birikir. Yeni kart için zamanı ilerlet.',
    paper: 'Bugünden sonra her sabah gazete var. Birine hazırlan, öğlen çıkarsa daha çok kazanırsın.',
    flag: 'Kırmızı bayrak: rakip bu gece oraya kuracak. İstersen o arsayı önce sen kap.',
    plan: 'Son gün! Bu gece bir plan seçersin, sonra şehir satılır.',
  },
} as const;

/** Sözlüğün şekli: dizeler serbest, işlevlerin parametreleri ve listelerin boyu Türkçedekiyle aynı. */
type Wide<T> = T extends string ? string : T extends (...args: infer A) => infer R ? (...args: A) => Wide<R> : T extends object ? { readonly [K in keyof T]: Wide<T[K]> } : T;
export type Text = Wide<typeof turkish>;
