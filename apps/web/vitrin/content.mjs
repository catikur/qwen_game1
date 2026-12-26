/*
 * Web'in vitrini (Tur 111): oyunun tanıtım sayfası, üç dilde.
 *
 * Sayfa oyunun paketiyle birlikte çıkıyor (`plugin.mjs`), oyunun yanında:
 * Pages'te `https://catikur.github.io/qwen_game1/tanitim/` (Türkçe),
 * `…/tanitim/en/`, `…/tanitim/de/`. Durağan HTML ve CSS; betik yok, oyunun
 * açılış paketine ve hizmet çalışanının önbelleğine girmiyor.
 *
 * Metinler burada, tek yerde. Sayılar (`FACTS`), kategori adları, zorlukların
 * adları ve kampanyanın ilk ve son senaryosu oyunun içeriğiyle testte
 * karşılaştırılıyor (`apps/web/test/vitrin.test.ts`): oyun büyüyünce sayfa
 * geride kalırsa test kırmızı.
 *
 * Kareler `docs/tanitim/kareler/`den küçültülüyor; paylaşım kartı oyunun
 * yazı tipleriyle çiziliyor: `node tools/tanitim/vitrin.mjs`.
 */

/** Oyunun yayındaki adresi. Paylaşım önizlemesi ve dil eşleri tam adres istiyor. */
export const SITE = 'https://catikur.github.io/qwen_game1/';

/** Sayfanın paketteki klasörü; Türkçe kökte, öbür diller alt klasörde. */
export const DIR = 'tanitim/';

export const LANGS = /** @type {const} */ (['tr', 'en', 'de']);

/**
 * Mağaza bağlantıları. Açılınca buraya yazılıyor; sayfa "Yakında" yerine
 * bağlantıyı kendiliğinden gösteriyor. Yalnız https.
 *
 * - steam: `https://store.steampowered.com/app/<uygulama kimliği>/`
 * - appStore: `https://apps.apple.com/app/id<kimlik>`
 * - googlePlay: `https://play.google.com/store/apps/details?id=<paket>`
 */
export const STORE_LINKS = {
  steam: null,
  appStore: null,
  googlePlay: null,
};

/** Şeritteki sayılar; testte oyunun içeriğiyle karşılaştırılıyor. */
export const FACTS = {
  buildings: 43,
  goods: 27,
  categories: 9,
  rivals: 8,
  scenarios: 17,
  badges: 36,
};

/**
 * Kareler: `docs/tanitim/kareler/<dil>-<kaynak>.jpg` → `kareler/<dil>-<ad>.webp`.
 * Boyutlar çıktınınki (sayfa `width`/`height` olarak yazıyor, yerleşim kaymıyor).
 */
export const SHOTS = {
  gece: { source: 'masaustu-3-gece', width: 1280, height: 720 },
  sehir: { source: 'masaustu-2-sehir', width: 1280, height: 720 },
  zincir: { source: 'masaustu-4-zincir', width: 1280, height: 720 },
  borsa: { source: 'masaustu-5-borsa', width: 1280, height: 720 },
  karar: { source: 'masaustu-6-karar', width: 1280, height: 720 },
  telefon: { source: 'telefon-1-sehir', width: 585, height: 1266 },
};

/** Paylaşım kartı (Open Graph): 1200 × 630, dil başına. */
export const CARD = { width: 1200, height: 630, shot: 'gece' };

export const TEXT = {
  tr: {
    locale: 'tr_TR',
    name: 'Türkçe',
    title: 'CapitalForge — Şehir Ekonomisi',
    description:
      'Tarayıcıda açılan 3B şehir ekonomisi: boş parseli bul, zincirini kur, rakiplerini devral. Ücretsiz; Türkçe, İngilizce ve Almanca.',
    langNav: 'Dil',
    eyebrow: 'Şehir ekonomisi · tarayıcıda, ücretsiz',
    headline: 'Yaşayan bir şehirde şirket kur, tedarik zincirini büyüt, rakiplerini devral.',
    lede: 'Boş parseli bul, ilk dükkânını aç, zincirini kendin kur. Rakipler de büyüyor: borsada hisseni toplayan, meclisi lehine çeviren, krizde ayakta kalan şehri alıyor.',
    play: 'Tarayıcıda oyna',
    lite: 'CapitalForge Lite',
    fine: 'Kurulum yok, hesap yok, reklam yok. Telefona ve bilgisayara kurulabiliyor, bağlantı olmadan da oynanıyor.',
    card: 'Yaşayan bir şehirde şirket kur, rakiplerini devral.',
    factsLabel: 'Oyunda neler var',
    facts: { buildings: 'bina', goods: 'ürün', categories: 'kategori', rivals: 'rakip şirket', scenarios: 'senaryo', badges: 'rozet' },
    shots: {
      gece: { caption: 'Gece pencereler yanıyor', alt: 'Gece şehir: pencereler yanıyor; üst barda nakit, günlük kâr ve şirket değeri.' },
      sehir: { caption: 'Şehrin 516. günü: 390\'dan fazla bina', alt: 'Gündüz kalabalık bir şehir; solda yatırımlar listesi, altta şehir haberleri.' },
      zincir: { caption: 'Zincirini kur, darboğazı bul', alt: 'Tedarik zinciri paneli: her ürünün halkaları, darboğazlar ve önerilen hamle.' },
      borsa: { caption: 'Hisse topla, rakibini devral', alt: 'Borsa paneli: kendi hissen, halka arz ve rakip şirketlere devralma emri.' },
      karar: { caption: 'Her karar bir bahis', alt: 'Şehrin üstünde bir karar kartı: iki seçenek ve her birinin bedeli.' },
      telefon: { caption: 'Cebindeki şehir', alt: 'Telefonda oyun: şehir, üst bar ve alt rıhtım.' },
    },
    features: [
      {
        shot: 'sehir',
        title: 'Şehri oku',
        body: 'Şehrin çoğu zaten kurulmuş. Mercekler talebi, fırsatı, arsa değerini ve rekabeti haritada gösteriyor; her yatırımın tahmini önünde: kaça mal olur, ne kazandırır, kaç günde geri döner.',
      },
      {
        shot: 'zincir',
        title: 'Zincirini kur',
        body: 'Kahve bahçesinden kafeye, pamuk tarlasından butiğe. Zincir kartı darboğazı gösteriyor: hangi halka sende, hangisini pazardan alıyorsun, marjını en çok ne yükseltir. Oteller şehre gelen ziyaretçiyi, klinik ve hastaneler hastayı karşılıyor.',
      },
      {
        shot: 'borsa',
        title: 'Rakibini geç',
        body: 'Her rakibin bir CEO\'su, mizacı ve hafızası var. Borsada hisse topla, halka arz et, rakibini devral; baskına karşı kendi hisseni koru. Meclis önergelerinde lobi yap, arsa ihalelerine gir, şehir projelerine sponsor ol.',
      },
      {
        shot: 'karar',
        title: 'Şehir yaşıyor',
        body: 'Krizler, salgınlar ve karar kartları; kategorilerde eğilim, ürünlerde moda, mevsimler ve hava. Gündüz trafik, gece pencere ışıkları; müzik şehirle birlikte dönüyor.',
      },
    ],
    categoriesLabel: 'Kategoriler',
    categories: ['Market', 'Yeme-İçme', 'Perakende', 'Elektronik', 'Hizmet', 'Konut', 'Ofis', 'Konaklama', 'Sağlık'],
    waysTitle: 'Kendi yolunu seç',
    ways: {
      free: { title: 'Serbest şehir', body: 'Rahat, Dengeli ya da Acımasız; ek kurallarla daha da zor. Şehrin türünü de sen seçiyorsun.' },
      holding: { title: 'Holding', body: 'Üç şehri birden yönet, yeni şehrin türünü seç: liman kenti, sanayi kenti ya da başkent. Şehirler arası hatla mal taşı.' },
      campaign: { title: 'Kampanya', body: 'Kurtarma\'dan Üç şehrin holdingi\'ne bölüm bölüm bir hikâye; her senaryoda üç yıldız; önceki senaryonun yıldızları sermaye olarak taşınabiliyor.' },
      league: { title: 'Tohum Ligi', body: 'Her hafta herkes aynı şehirde, aynı kurallarla. Günün koşusu ve arkadaşlarınla özel ligler.' },
      career: { title: 'Kariyer', body: 'Rozetler ve koşu geçmişi: her koşu bir öncekinin üstüne.' },
      editor: { title: 'Kendi senaryon', body: 'Senaryo editöründe şehri, kuralları ve hedefleri sen belirle; kodla ya da dosyayla paylaş.' },
    },
    whereTitle: 'Nerede oynanır',
    where: {
      browser: { title: 'Tarayıcıda', body: 'Bilgisayarda ve telefonda, şimdi. Ana ekrana eklenince uygulama gibi açılıyor, bağlantı olmadan da oynanıyor.' },
      steam: { title: 'Steam', body: 'Windows, macOS, Linux ve Steam Deck; başarımlar, Workshop ve skor tabloları.', action: 'Steam\'de aç' },
      lite: {
        title: 'CapitalForge Lite',
        body: 'Üç karttan birini seç, arsasını bul, zincirini kur. Şehri sat, sıradakine geç: sattıkların sen yokken de kazanıyor. Haftanın şehri herkese aynı.',
        web: 'Tarayıcıda oyna',
        appStore: 'App Store',
        googlePlay: 'Google Play',
      },
    },
    soon: 'Yakında',
    access: 'Türkçe, İngilizce ve Almanca. Metin boyutu, renk körlüğüne uygun palet, hareketi azaltma, ayrı ses düzeyleri; klavyeyle ve oyun kumandasıyla tam kullanım.',
    support: 'Destek',
  },

  en: {
    locale: 'en_US',
    name: 'English',
    title: 'CapitalForge — City Economy',
    description:
      'A 3D city economy that opens in your browser: find an empty plot, build your chain, take over your rivals. Free; in English, Turkish and German.',
    langNav: 'Language',
    eyebrow: 'City economy · in your browser, free',
    headline: 'Build a company in a living city, grow your supply chain, take over your rivals.',
    lede: 'Find an empty plot, open your first shop, build your own chain. Rivals grow too: whoever gathers the shares, sways the council and survives the crisis takes the city.',
    play: 'Play in your browser',
    lite: 'CapitalForge Lite',
    fine: 'No install, no account, no ads. Installs on phone and computer, and plays without a connection.',
    card: 'Build a company in a living city. Take over your rivals.',
    factsLabel: 'What is in the game',
    facts: { buildings: 'buildings', goods: 'goods', categories: 'categories', rivals: 'rival companies', scenarios: 'scenarios', badges: 'badges' },
    shots: {
      gece: { caption: 'At night the windows light up', alt: 'The city at night: lit windows; cash, daily profit and company value in the top bar.' },
      sehir: { caption: 'Day 516: more than 390 buildings', alt: 'A busy city by day; the investments list on the left, city news below.' },
      zincir: { caption: 'Build your chain, find the bottleneck', alt: 'The supply chain panel: the links of each product, its bottlenecks and the suggested move.' },
      borsa: { caption: 'Gather shares, take over a rival', alt: 'The stock market panel: your own shares, going public and takeover orders on rival companies.' },
      karar: { caption: 'Every decision is a bet', alt: 'A decision card over the city: two choices and what each one costs.' },
      telefon: { caption: 'A city in your pocket', alt: 'The game on a phone: the city, the top bar and the dock.' },
    },
    features: [
      {
        shot: 'sehir',
        title: 'Read the city',
        body: 'Most of the city is already built. Lenses show demand, opportunity, land value and competition on the map; every investment shows its estimate up front: what it costs, what it earns, how many days until it pays back.',
      },
      {
        shot: 'zincir',
        title: 'Build your chain',
        body: 'From coffee plantation to cafe, from cotton field to boutique. The chain card shows the bottleneck: which link you own, which you buy from the market, what lifts your margin most. Hotels take in the city’s visitors, clinics and hospitals its patients.',
      },
      {
        shot: 'borsa',
        title: 'Beat your rivals',
        body: 'Every rival has a CEO, a temper and a memory. Gather shares on the stock market, go public, take over a rival; defend your own shares against a raid. Lobby on council motions, bid in land auctions, sponsor city projects.',
      },
      {
        shot: 'karar',
        title: 'A city that lives',
        body: 'Crises, epidemics and decision cards; trends in categories, fads in goods, seasons and weather. Traffic by day, lit windows at night; the music turns with the city.',
      },
    ],
    categoriesLabel: 'Categories',
    categories: ['Grocery', 'Dining', 'Retail', 'Electronics', 'Services', 'Housing', 'Office', 'Lodging', 'Health'],
    waysTitle: 'Choose your way',
    ways: {
      free: { title: 'Free city', body: 'Relaxed, Balanced or Ruthless; extra rules make it harder still. You choose the kind of city too.' },
      holding: { title: 'Holding', body: 'Run three cities at once and choose the kind of each new one: port city, industrial city or capital. Move goods on trade lines between them.' },
      campaign: { title: 'Campaign', body: 'From Rescue to Holding of Three Cities, a story told chapter by chapter; three stars in every scenario, and the stars of the last one can be carried over as capital.' },
      league: { title: 'Seed League', body: 'Every week everyone plays the same city under the same rules. The daily run and private leagues with friends.' },
      career: { title: 'Career', body: 'Badges and a history of your runs: every run builds on the last.' },
      editor: { title: 'Your own scenario', body: 'In the scenario editor you set the city, the rules and the goals; share it as a code or a file.' },
    },
    whereTitle: 'Where to play',
    where: {
      browser: { title: 'In your browser', body: 'On computer and phone, right now. Add it to your home screen and it opens like an app, even without a connection.' },
      steam: { title: 'Steam', body: 'Windows, macOS, Linux and Steam Deck; achievements, Workshop and leaderboards.', action: 'Open on Steam' },
      lite: {
        title: 'CapitalForge Lite',
        body: 'Pick one of three cards, find its plot, build your chain. Sell the city and start the next: sold cities keep earning while you\'re away. The city of the week is the same for everyone.',
        web: 'Play in your browser',
        appStore: 'App Store',
        googlePlay: 'Google Play',
      },
    },
    soon: 'Coming soon',
    access: 'English, Turkish and German. Text size, a colour-blind friendly palette, reduced motion, separate volume levels; full keyboard and controller play.',
    support: 'Support',
  },

  de: {
    locale: 'de_DE',
    name: 'Deutsch',
    title: 'CapitalForge — Stadtwirtschaft',
    description:
      'Eine 3D-Stadtwirtschaft, die im Browser läuft: Finde ein freies Grundstück, bau deine Kette auf, übernimm deine Rivalen. Kostenlos; auf Deutsch, Englisch und Türkisch.',
    langNav: 'Sprache',
    eyebrow: 'Stadtwirtschaft · im Browser, kostenlos',
    headline: 'Gründe ein Unternehmen in einer lebendigen Stadt, bau deine Lieferkette aus, übernimm deine Rivalen.',
    lede: 'Finde ein freies Grundstück, eröffne deinen ersten Laden, bau deine eigene Kette. Auch die Rivalen wachsen: Wer die Aktien sammelt, den Stadtrat auf seine Seite zieht und die Krise übersteht, bekommt die Stadt.',
    play: 'Im Browser spielen',
    lite: 'CapitalForge Lite',
    fine: 'Keine Installation, kein Konto, keine Werbung. Lässt sich auf Handy und Computer installieren und läuft auch ohne Verbindung.',
    card: 'Gründe ein Unternehmen in einer lebendigen Stadt. Übernimm deine Rivalen.',
    factsLabel: 'Was im Spiel steckt',
    facts: { buildings: 'Gebäude', goods: 'Waren', categories: 'Kategorien', rivals: 'Rivalen', scenarios: 'Szenarien', badges: 'Abzeichen' },
    shots: {
      gece: { caption: 'Nachts gehen die Fenster an', alt: 'Die Stadt bei Nacht: erleuchtete Fenster; oben Kasse, Tagesgewinn und Unternehmenswert.' },
      sehir: { caption: 'Tag 516: mehr als 390 Gebäude', alt: 'Eine belebte Stadt bei Tag; links die Liste der Investitionen, unten die Stadtnachrichten.' },
      zincir: { caption: 'Bau deine Kette, finde den Engpass', alt: 'Das Lieferketten-Panel: die Glieder jeder Ware, ihre Engpässe und der empfohlene Zug.' },
      borsa: { caption: 'Sammle Aktien, übernimm einen Rivalen', alt: 'Das Börsen-Panel: deine eigenen Aktien, der Börsengang und Übernahmeaufträge für Rivalen.' },
      karar: { caption: 'Jede Entscheidung ist eine Wette', alt: 'Eine Entscheidungskarte über der Stadt: zwei Möglichkeiten und was jede kostet.' },
      telefon: { caption: 'Eine Stadt für die Hosentasche', alt: 'Das Spiel auf dem Handy: die Stadt, die obere Leiste und die untere Leiste.' },
    },
    features: [
      {
        shot: 'sehir',
        title: 'Lies die Stadt',
        body: 'Der größte Teil der Stadt ist schon gebaut. Kartenansichten zeigen Nachfrage, Gelegenheiten, Bodenwert und Konkurrenz; jede Investition zeigt vorab ihre Schätzung: was sie kostet, was sie einbringt, nach wie vielen Tagen sie sich auszahlt.',
      },
      {
        shot: 'zincir',
        title: 'Bau deine Kette',
        body: 'Von der Kaffeeplantage zum Café, vom Baumwollfeld zur Boutique. Die Kettenkarte zeigt den Engpass: welches Glied dir gehört, was du am Markt kaufst, was deine Marge am meisten hebt. Hotels nehmen die Besucher der Stadt auf, Kliniken und Krankenhäuser ihre Patienten.',
      },
      {
        shot: 'borsa',
        title: 'Schlag deine Rivalen',
        body: 'Jeder Rivale hat einen CEO, ein Temperament und ein Gedächtnis. Sammle Aktien an der Börse, geh an die Börse, übernimm einen Rivalen; verteidige deine eigenen Aktien gegen einen Übernahmeangriff. Betreibe Lobbyarbeit im Stadtrat, biete bei Grundstücksauktionen, sponsere Stadtprojekte.',
      },
      {
        shot: 'karar',
        title: 'Eine Stadt, die lebt',
        body: 'Krisen, Epidemien und Entscheidungskarten; Trends in den Kategorien, Moden bei den Waren, Jahreszeiten und Wetter. Tagsüber Verkehr, nachts erleuchtete Fenster; die Musik dreht sich mit der Stadt.',
      },
    ],
    categoriesLabel: 'Kategorien',
    categories: ['Lebensmittel', 'Gastronomie', 'Einzelhandel', 'Elektronik', 'Dienstleistungen', 'Wohnen', 'Büro', 'Beherbergung', 'Gesundheit'],
    waysTitle: 'Wähle deinen Weg',
    ways: {
      free: { title: 'Freie Stadt', body: 'Entspannt, Ausgewogen oder Gnadenlos; Zusatzregeln machen es noch schwerer. Auch den Typ der Stadt wählst du.' },
      holding: { title: 'Holding', body: 'Führe drei Städte zugleich und wähle den Typ jeder neuen Stadt: Hafenstadt, Industriestadt oder Hauptstadt. Bring Waren auf Handelslinien von Stadt zu Stadt.' },
      campaign: { title: 'Kampagne', body: 'Von Rettung bis Holding der drei Städte, eine Geschichte Kapitel für Kapitel; drei Sterne in jedem Szenario; die Sterne des vorigen Szenarios lassen sich als Kapital mitnehmen.' },
      league: { title: 'Seed-Liga', body: 'Jede Woche alle in derselben Stadt, nach denselben Regeln. Die Tagespartie und private Ligen mit Freunden.' },
      career: { title: 'Karriere', body: 'Abzeichen und die Geschichte deiner Partien: Jede Partie baut auf der letzten auf.' },
      editor: { title: 'Dein eigenes Szenario', body: 'Im Szenario-Editor bestimmst du Stadt, Regeln und Ziele; teile es als Code oder Datei.' },
    },
    whereTitle: 'Wo du spielst',
    where: {
      browser: { title: 'Im Browser', body: 'Auf Computer und Handy, sofort. Auf dem Startbildschirm öffnet es sich wie eine App, auch ohne Verbindung.' },
      steam: { title: 'Steam', body: 'Windows, macOS, Linux und Steam Deck; Errungenschaften, Workshop und Bestenlisten.', action: 'Auf Steam öffnen' },
      lite: {
        title: 'CapitalForge Lite',
        body: 'Wähl eine von drei Karten, finde ihren Bauplatz, bau deine Kette. Verkauf die Stadt und beginn die nächste: Verkaufte Städte verdienen weiter, auch wenn du weg bist. Die Stadt der Woche ist für alle dieselbe.',
        web: 'Im Browser spielen',
        appStore: 'App Store',
        googlePlay: 'Google Play',
      },
    },
    soon: 'Demnächst',
    access: 'Deutsch, Englisch und Türkisch. Textgröße, farbenblindfreundliche Palette, reduzierte Bewegung, getrennte Lautstärken; volle Bedienung mit Tastatur und Controller.',
    support: 'Support',
  },
};
