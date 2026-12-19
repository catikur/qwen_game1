# CapitalForge — Steam mağaza sayfası

Steamworks'te "Store Page Admin" altındaki alanlara olduğu gibi
yapıştırılacak metinler (Tur 70), üç dilde. Uzun açıklama Steam'in
biçimlendirmesiyle (`[h2]`, `[list]`); kısa açıklama 300 karakterin
altında (sayı parantez içinde). Görseller `docs/steam/`, nasıl
üretildikleri ve yüklendikleri `docs/STEAM.md`de.

Tur 110'da bugünkü oyunla güncellendi (dokuz kategori, 43 bina, 27 ürün,
konaklama ve sağlık, altı bölümlük kampanya). Metindeki sayıları, kategori
listesini, kampanyanın ilk ve son senaryosunu ve karakter sayılarını
`apps/web/test/storeText.test.ts` oyunun içeriğiyle karşılaştırıyor: oyun
büyüyüp metin geride kalırsa test kırmızı.

Kapsüllerde oyunun adından başka yazı yok: Steam kapsülde slogan, ödül
ya da puan istemiyor.

## Künye

| Alan | Değer |
|---|---|
| Ad | CapitalForge |
| Tür (Genre) | Simulation, Strategy, Indie, Free to Play |
| Geliştirici ve yayıncı | Conforcus |
| Destek | info@conforcus.com |
| Fiyat | Ücretsiz; reklam ve satın alma yok |
| Özellikler (Categories) | Single-player, Steam Achievements |
| Diller | Türkçe, English, Deutsch (arayüz); seslendirme ve altyazı yok, oyunda konuşma yok |

**Önerilen etiketler** (Steam en fazla 20 alıyor; önemliden aza):

```
City Builder, Economy, Management, Simulation, Strategy, Capitalism, Trading, Resource Management, Building, Singleplayer, Free to Play, Casual, Indie, Colorful, 3D, Real-Time with Pause, Level Editor, Replay Value, Stylized
```

## Türkçe

**Kısa açıklama** (236)

```
Yaşayan bir şehirde şirket kur: boş parselleri bul, tedarik zincirini kendin kur, rakiplerini borsada devral. Enerji, lojistik, gayrimenkul, mevsimler ve seni unutmayan rakipler — serbest şehirde, on yedi senaryoda ya da haftalık ligde.
```

**Oyun hakkında**

```
Şehrin çoğu zaten kurulmuş. Sen boş parselleri bulup büyüyeceksin — ya da birinin işini satın alacaksın.

[h2]Şehri oku[/h2]
[list]
[*]Merceklerle talebi, fırsatı, arsa değerini ve rekabeti haritada gör.
[*]Dokuz mahalle tipi, dokuz kategori: market, yeme-içme, perakende, elektronik, hizmet, konut, ofis, konaklama, sağlık.
[*]Her yatırımın tahmini önünde: kaça mal olur, ne kazandırır, kaç günde geri döner.
[/list]

[h2]Zincirini kur[/h2]
[list]
[*]43 bina, 27 ürün. Kahve bahçesinden kafeye, pamuk tarlasından butiğe.
[*]Zincir kartı darboğazı gösteriyor: hangi halka sende, hangisini pazardan alıyorsun, marjını en çok ne yükseltir.
[*]Nakliye terminali ve taşıma sözleşmeleri; santraller, enerji fiyatı ve enerji krizi; konut ve ofis projeleri, kira, doluluk ve kentsel dönüşüm.
[*]Oteller şehre gelen ziyaretçiyi, klinik ve hastaneler hastayı karşılıyor; salgında bakılmayan her hasta şehrin düşüşünü derinleştiriyor.
[/list]

[h2]Rakibini geç[/h2]
[list]
[*]Sekiz rakip profili, her birinin CEO'su, mizacı ve hafızası: ittifakı da husumeti de unutmuyorlar.
[*]Borsada hisse topla, halka arz et, rakibini devral; baskına karşı kendi hisseni koru, sana karşı kurulan konsorsiyumu dağıt.
[*]Meclis önergelerinde lobi yap, arsa ihalelerine gir, şehir projelerine sponsor ol.
[/list]

[h2]Şehir yaşıyor[/h2]
[list]
[*]Krizler, dönemler, karar kartları; kategorilerde eğilim, ürünlerde moda.
[*]Dört mevsim ve hava: kar, yağmur, sis; gündüz trafik, gece pencere ışıkları.
[*]Sendika, kredi notu, aylık görev panosu ve şehirde beliren fırsatlar.
[/list]

[h2]Kendi yolunu seç[/h2]
[list]
[*]Serbest şehir: Rahat, Dengeli ya da Acımasız; dört ek kuralla daha da zor. Holding kur: üç şehri birden yönet, yeni şehrin türünü seç (liman kenti, sanayi kenti, başkent), şehirler arası hatla mal taşı.
[*]On yedi senaryo, her biri üç yıldızlı, altı bölümlük bir kampanyada: Kurtarma'dan Üç şehrin holdingi'ne. Her bölümün bir hikâyesi var; önceki senaryonun yıldızları sermaye olarak taşınabiliyor, bedeli bir rakibin husumeti.
[*]Haftalık Tohum Ligi: herkes aynı şehirde, aynı kurallarla. Günün koşusu, haftanın kuralı, liderin hayalet eğrisi ve davetli arkadaş ligleri.
[*]36 rozetli kariyer; her rozet bir Steam başarımı.
[/list]

[h2]Kendin yap[/h2]
[list]
[*]Senaryo editörü: şehri, kuralları, hedefleri ve yıldızları sen belirle; bir kodla ya da dosyayla paylaş.
[*]Koşunun özeti tek görselde: şehir kartını kaydet, paylaş.
[/list]

[h2]Bilgisayarında[/h2]
[list]
[*]Kayıtlar dosyada, oyun bağlantı olmadan oynanıyor; lig için internet gerekiyor.
[*]Türkçe, İngilizce ve Almanca.
[*]Metin boyutu, renk körlüğüne uygun palet, hareketi azaltma, ayrı ses düzeyleri ve klavyeyle tam kullanım.
[/list]
```

## English

**Short description** (249)

```
Build a company in a living city: find empty plots, grow your own supply chain and take over your rivals on the stock market. Energy, logistics, real estate, seasons and rivals who remember — in a free city, seventeen scenarios or the weekly league.
```

**About this game**

```
Most of the city is already built. You will grow by finding the empty plots — or by buying someone else's business.

[h2]Read the city[/h2]
[list]
[*]Lenses show demand, opportunity, land value and competition on the map.
[*]Nine kinds of district, nine categories: grocery, dining, retail, electronics, services, housing, office, lodging, health.
[*]Every investment shows its estimate up front: what it costs, what it earns, how many days until it pays back.
[/list]

[h2]Build your chain[/h2]
[list]
[*]43 buildings, 27 goods. From coffee plantation to cafe, from cotton field to boutique.
[*]The chain card shows the bottleneck: which link you own, which you buy from the market, what lifts your margin most.
[*]A freight terminal and haulage contracts; power plants, the energy price and the energy crisis; housing and office projects, rent, occupancy and urban renewal.
[*]Hotels take in the city's visitors, clinics and hospitals its patients; in an epidemic every untreated patient deepens the city's fall.
[/list]

[h2]Beat your rivals[/h2]
[list]
[*]Eight rival profiles, each with a CEO, a temperament and a memory: they remember alliances and grudges alike.
[*]Gather shares on the stock market, go public, take over a rival; defend your own shares against a raid and break up the consortium formed against you.
[*]Lobby on council motions, bid in land auctions, sponsor city projects.
[/list]

[h2]A city that lives[/h2]
[list]
[*]Crises, eras and decision cards; trends in categories, fads in goods.
[*]Four seasons and weather: snow, rain, fog; traffic by day, lit windows at night.
[*]Unions, credit ratings, a monthly quest board and deals that pop up in the city.
[/list]

[h2]Choose your way[/h2]
[list]
[*]Free city: Relaxed, Balanced or Ruthless; four extra rules make it harder still. Found a holding: run three cities at once, choose each new city's type (port city, industrial city, capital) and move goods on trade lines between them.
[*]Seventeen scenarios with three stars each in a campaign of six chapters, from Rescue to Holding of Three Cities. Every chapter tells a story; the stars of the previous scenario can carry over as capital, at the price of a rival's grudge.
[*]The weekly Seed League: everyone in the same city, under the same rules. The daily run, the rule of the week, the leader's ghost curve and invite-only friend leagues.
[*]A career with 36 badges; every badge is a Steam achievement.
[/list]

[h2]Make your own[/h2]
[list]
[*]Scenario editor: set the city, the rules, the goals and the stars yourself; share it as a code or a file.
[*]Your run in one picture: save and share the city card.
[/list]

[h2]On your computer[/h2]
[list]
[*]Saves are files and the game plays without a connection; the league needs the internet.
[*]English, Turkish and German.
[*]Text size, a colour-blind friendly palette, reduced motion, separate volume levels and full keyboard use.
[/list]
```

## Deutsch

**Kurzbeschreibung** (295)

```
Gründe ein Unternehmen in einer lebendigen Stadt: Finde freie Grundstücke, bau deine eigene Lieferkette auf und übernimm deine Rivalen an der Börse. Energie, Logistik, Immobilien, Jahreszeiten und Rivalen, die nichts vergessen – in der freien Stadt, in siebzehn Szenarien oder in der Wochenliga.
```

**Über das Spiel**

```
Der größte Teil der Stadt ist schon gebaut. Du wächst, indem du die freien Grundstücke findest – oder das Geschäft eines anderen kaufst.

[h2]Lies die Stadt[/h2]
[list]
[*]Kartenansichten zeigen Nachfrage, Gelegenheiten, Bodenwert und Konkurrenz.
[*]Neun Arten von Vierteln, neun Kategorien: Lebensmittel, Gastronomie, Einzelhandel, Elektronik, Dienstleistungen, Wohnen, Büro, Beherbergung, Gesundheit.
[*]Jede Investition zeigt vorab ihre Schätzung: was sie kostet, was sie einbringt, nach wie vielen Tagen sie sich auszahlt.
[/list]

[h2]Bau deine Kette[/h2]
[list]
[*]43 Gebäude, 27 Waren. Von der Kaffeeplantage zum Café, vom Baumwollfeld zur Boutique.
[*]Die Kettenkarte zeigt den Engpass: welches Glied dir gehört, was du am Markt kaufst, was deine Marge am meisten hebt.
[*]Ein Frachtterminal und Transportverträge; Kraftwerke, der Strompreis und die Energiekrise; Wohn- und Büroprojekte, Miete, Auslastung und Stadterneuerung.
[*]Hotels nehmen die Besucher der Stadt auf, Kliniken und Krankenhäuser ihre Patienten; in einer Epidemie vertieft jeder unversorgte Patient den Einbruch der Stadt.
[/list]

[h2]Schlag deine Rivalen[/h2]
[list]
[*]Acht Rivalenprofile, jedes mit eigenem CEO, Temperament und Gedächtnis: Bündnisse vergessen sie so wenig wie Feindschaften.
[*]Sammle Aktien an der Börse, geh an die Börse, übernimm einen Rivalen; verteidige deine eigenen Aktien gegen einen Übernahmeangriff und sprenge das Konsortium, das sich gegen dich bildet.
[*]Betreibe Lobbyarbeit im Stadtrat, biete bei Grundstücksauktionen, sponsere Stadtprojekte.
[/list]

[h2]Eine Stadt, die lebt[/h2]
[list]
[*]Krisen, Epochen und Entscheidungskarten; Trends in den Kategorien, Moden bei den Waren.
[*]Vier Jahreszeiten und Wetter: Schnee, Regen, Nebel; tagsüber Verkehr, nachts erleuchtete Fenster.
[*]Gewerkschaften, Bonitätsnoten, ein monatliches Aufgabenbrett und Gelegenheiten, die in der Stadt auftauchen.
[/list]

[h2]Wähle deinen Weg[/h2]
[list]
[*]Freie Stadt: Entspannt, Ausgewogen oder Gnadenlos; vier Zusatzregeln machen es noch schwerer. Gründe eine Holding: Führe drei Städte zugleich, wähle den Typ jeder neuen Stadt (Hafenstadt, Industriestadt, Hauptstadt) und bring Waren auf Handelslinien von Stadt zu Stadt.
[*]Siebzehn Szenarien mit je drei Sternen in einer Kampagne aus sechs Kapiteln, von Rettung bis Holding der drei Städte. Jedes Kapitel erzählt eine Geschichte; die Sterne des vorigen Szenarios lassen sich als Kapital mitnehmen, um den Preis der Feindschaft eines Rivalen.
[*]Die wöchentliche Seed-Liga: alle in derselben Stadt, nach denselben Regeln. Die Tagespartie, die Regel der Woche, der „Geist“ des Spitzenreiters und private Ligen mit Freunden.
[*]Eine Karriere mit 36 Abzeichen; jedes Abzeichen ist eine Steam-Errungenschaft.
[/list]

[h2]Bau dein eigenes[/h2]
[list]
[*]Szenario-Editor: Stadt, Regeln, Ziele und Sterne bestimmst du; teile es als Code oder Datei.
[*]Dein Spiel in einem Bild: Speichere und teile die Stadtkarte.
[/list]

[h2]Auf deinem Computer[/h2]
[list]
[*]Spielstände sind Dateien, das Spiel läuft ohne Verbindung; für die Liga brauchst du Internet.
[*]Deutsch, Englisch und Türkisch.
[*]Textgröße, farbenblindfreundliche Palette, reduzierte Bewegung, getrennte Lautstärken und volle Tastaturbedienung.
[/list]
```

## Sistem gereksinimleri

Oyun bir web görünümünde çalışıyor (Tauri): Windows'ta Microsoft Edge
WebView2, macOS'ta WebKit, Linux'ta WebKitGTK. Şehir WebGL 2 ile çiziliyor.
Değerler tahmin: oyun orta sınıf telefonda da akıcı (Tur 65), alt sınır
bu yüzden düşük; eski bir bilgisayarda denenmedi. Steamworks'e İngilizce
giriliyor.

| | En az (Minimum) | Önerilen (Recommended) |
|---|---|---|
| Windows | Windows 10 64-bit, Microsoft Edge WebView2 Runtime | Windows 11 |
| macOS | macOS 12 Monterey, Apple Silicon ya da Intel | macOS 14 Sonoma |
| Linux / SteamOS | Ubuntu 22.04 ya da eşdeğeri, WebKitGTK 4.1 (`libwebkit2gtk-4.1-0`) | Ubuntu 24.04 |
| İşlemci | 2 GHz, iki çekirdek | 4 çekirdek |
| Bellek | 4 GB RAM | 8 GB RAM |
| Ekran kartı | WebGL 2 destekleyen herhangi bir kart (Intel HD 5000 ya da üstü) | Intel Iris Xe, GeForce GTX 1050, Radeon RX 560 |
| Disk | 200 MB | 200 MB |
| Ağ | Lig için internet bağlantısı | — |

Steamworks'e girilecek "Additional Notes" (üç dil):

```
TR: Oyun bağlantı olmadan oynanıyor; Tohum Ligi için internet gerekiyor.
EN: Plays offline; the Seed League needs an internet connection.
DE: Spielbar ohne Verbindung; für die Seed-Liga ist eine Internetverbindung nötig.
```

## Yapay zekâ beyanı

Steamworks'ün içerik anketi (Content Survey) oyunun geliştirilmesinde
yapay zekâ kullanıldıysa bunu soruyor ve mağaza sayfasında gösteriyor.
CapitalForge'un kodu, metinleri ve çevirileri (Almanca dahil) yapay zekâ
destekli bir kodlama yardımcısıyla yazıldı; şehir grafikleri ve müzik
koddan üretiliyor (prosedürel), hazır görsel ya da ses kullanılmadı.
Oyun çalışırken yapay zekâ içerik üretmiyor. Anketteki karar ve son
metin yayıncının; önerilen İngilizce metin:

```
The game's code, in-game text and translations were written with the help of AI tools. City graphics and music are generated procedurally by the game's own code. The game does not generate any content with AI while you play.
```
