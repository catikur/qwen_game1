/**
 * Oyuncunun gördüğü bütün yazılar. Sayılar modelden geliyor: bir denge sayısı
 * değişince notu da değişiyor. İngilizce ve Almanca (Tur 129) aynı tipe yazılacak.
 */
import {
  EFFECT,
  FASHION,
  MARGIN,
  NEWS,
  PLAN_EFFECT,
  RIVAL,
  RULE_EFFECT,
  SALE_HOURS,
  type BuildingId,
  type FamilyId,
  type LandId,
  type NewsId,
  type PlanId,
  type Reason,
  type RivalId,
  type RuleId,
} from '@capital/lite2-model';
import { money, percent, signed, times } from './format';

const pct = (x: number): string => `%${Math.round(Math.abs(x) * 100)}`;
const add = percent;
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
};

const rival: Record<RivalId, { name: string; job: string; note: string }> = {
  kemal: { name: 'Kemal Doruk', job: 'müteahhit', note: 'Meydanı ve binalarının yanındaki arsaları kapar.' },
  deniz: { name: 'Deniz Yalın', job: 'pazarlamacı', note: `Dükkânının yanına kurar, müşterini çalar: ${add(EFFECT.denizBoard)}.` },
  aras: { name: 'Aras Tunç', job: 'operasyon mühendisi', note: 'En büyük dükkânını kopyalar, müşterin bölünür.' },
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
};

const plan: Record<PlanId, { name: string; note: string }> = {
  shift: { name: 'Gece vardiyası', note: `Bu gece ${add(PLAN_EFFECT.shift - 1)} kazanırsın.` },
  guard: { name: 'Arsa bekçisi', note: `Bayraklı arsa korunur. Rakip başka yere, ${pct(1 - RIVAL.displaced)} küçük kurar.` },
  scout: { name: 'Pazar araştırması', note: `Yarın her elde üç yerine ${PLAN_EFFECT.scoutCards === 5 ? 'beş' : PLAN_EFFECT.scoutCards} kart.` },
  flyers: { name: 'El ilanı', note: `Yarın bütün dükkânlar ${add(EFFECT.flyers)}.` },
  wholesale: { name: 'Toptancıyla anlaşma', note: `Yarın kartlar ${pct(1 - PLAN_EFFECT.wholesalePrice)} ucuz.` },
};

function reason({ code, value }: Reason): string {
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
    case 'news': return value ? `Haber ${times(value)}` : 'Haber: bugün satamıyor';
  }
}

const family: Record<FamilyId, string> = { bread: 'Ekmek', coffee: 'Kahve', fashion: 'Moda', leather: 'Deri', tech: 'Teknoloji', energy: 'Enerji', auto: 'Otomotiv', aviation: 'Havacılık' };

export const tr = {
  building,
  land,
  rule,
  rival,
  news: newsText,
  plan,
  reason,
  family,
  /** Butik’in renkleri; her birinin kendi şekli var. */
  color: [
    { name: 'kırmızı', shape: 'yuvarlak' },
    { name: 'mavi', shape: 'kare' },
    { name: 'sarı', shape: 'üçgen' },
  ],
  city: ['Kıyıköy', 'Tepebaşı', 'Ovacık', 'Gülpınar', 'Limanönü', 'Çınaraltı', 'Yelkenli', 'Bağlarbaşı', 'Kumluca', 'Harmanlı', 'Taşköprü', 'Akpınar'],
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
  dayOf: (city: string, day: number, days: number) => `${city} · ${day}. gün / ${days}`,
  share: (x: number) => `Sen %${x}`,
  shareLabel: (x: number, name: string) => `Şehrin saatlik gelirinin yüzde ${x} kadarı sende, kalanı ${name} adlı rakipte`,
  shareEmpty: 'Şehir kimin olacak?',
  fashionToday: (color: string) => `Bugün moda: ${color}`,
  fashionTomorrow: (color: string) => `Yarın moda: ${color}`,
  menu: 'Menü',

  pickCard: 'Bir kart seç',
  tapLot: 'Arsaya dokun',
  chooseSpot: (name: string) => `${name} nereye taşınsın?`,
  grows: 'Büyütür',
  fits: 'Uyar',
  /** Elektronikçinin hediyesi. */
  gift: '2 seviye',
  giftNote: 'Elektronikçi’nin hediyesi: iki seviye birden, tek seviyenin fiyatına.',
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

  paper: (city: string) => `${city} Postası`,
  dayNo: (day: number) => `${day}. gün`,
  paperNote: 'Üç başlıktan yalnız biri öğlen gerçek olur. Birine hazırlan: çıkarsa etkisi büyür.',
  odds: ['güçlü söylenti', 'söylenti', 'zayıf söylenti'],
  oddsLabel: (chance: number, tag: string) => `%${Math.round(chance * 100)} · ${tag}`,
  ifReady: 'Hazırlanırsan:',
  ready: 'Hazırdın',
  nightResult: (gain: number) => `Gece kazancın ${signed(gain)}`,
  rivalNight: {
    flag: (name: string) => `${name} bayrak diktiği arsaya kurdu.`,
    elsewhere: (name: string) => `${name} istediği arsayı alamadı, başka yere küçük kurdu.`,
    none: (name: string) => `${name} bu gece kuramadı.`,
  },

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
  nextCity: 'Sıradaki şehir',

  chooseCity: 'Sıradaki şehri seç',
  chooseCityNote: 'Arazi, kural, rakip ve kartlar her şehirde başka. Rakip her şehirde biraz güçlenir.',
  cityFamilies: (list: string[]) => `Aileler: ${list.join(', ')}`,
  citySpecials: (list: string[]) => `Özel binalar: ${list.join(', ')}`,
  mapLabel: 'Şehrin arazisi',
  cityNo: (n: number) => `${n}. şehir`,
  soldCount: (n: number, best: string) => `Sattığın şehir: ${n}. En değerlisi ${best}.`,

  sound: 'Ses',
  soundLevels: ['Kapalı', 'Kısık', 'Orta', 'Yüksek'],
  textSize: 'Yazı boyu',
  textSizes: ['Normal', 'Büyük', 'En büyük'],
  calm: 'Hareketi azalt',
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
    refused: { cash: 'Paran yetmiyor', tile: 'Buraya olmaz', shore: 'Yalnız kıyıya kurulur', only: 'Şehirde bir tane olur: kurulu olanı büyüt' },
    news: (name: string, effect: string) => `${name}! ${effect}`,
  },

  tile: {
    row: (row: number, column: number) => `${row}. sıra, ${column}. arsa`,
    mine: (name: string, level: number, rate: string) => `${name}, ${level}. seviye, ${rate}`,
    rival: 'rakibin binası',
    flag: 'rakip bu gece buraya kuracak',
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

export type Text = typeof tr;
