# CapitalForge — tanıtım paketi

Oyunun bir mağazaya, bir oyun sitesine ya da bir duyuruya gireceği her şey
burada (Tur 50). Metinler iki dilde; karakter sayıları parantez içinde.
Steam'in mağaza sayfası (üç dil, Almanca dahil) `docs/steam/MAGAZA.md`de
(Tur 70); sayılar ve kareler orada da aynı.
Kareler gerçek oyundan, `tools/tanitim/` ile yeniden üretiliyor (aşağıda).
Metinler Tur 110'da bugünkü oyunla güncellendi; sayılarını
`apps/web/test/storeText.test.ts` sınıyor. Kareler Tur 70'ten (Tur 112'de
yenileniyor).

Web'in vitrini (Tur 111), yani oyunun tanıtım sayfası, aynı karelerden
yapılıyor: `https://catikur.github.io/qwen_game1/tanitim/` (Türkçe),
`…/tanitim/en/`, `…/tanitim/de/`. Metni `apps/web/vitrin/content.mjs`'te,
testi `apps/web/test/vitrin.test.ts`'te (aşağıda, "Yeniden üretmek").

## Künye

| Alan | Değer |
|---|---|
| Ad | CapitalForge |
| Uzun ad | CapitalForge — Şehir Ekonomisi · CapitalForge — City Economy |
| Tür | Şehir ekonomisi, işletme ve strateji · City economy, management and strategy |
| Oynanış | Tarayıcıda açılıyor; cihaza kurulabiliyor, bağlantı olmadan da oynanıyor |
| Diller | Türkçe, English, Deutsch |
| Adres | https://catikur.github.io/qwen_game1/ |
| Yayıncı | Conforcus |
| Destek | info@conforcus.com |
| Telif | © 2026 Conforcus |
| Fiyat | Ücretsiz; reklam ve satın alma yok |
| Hesap ve veri | Hesap yok; kayıtlar ve ayarlar oyuncunun tarayıcısında kalıyor. Tohum Ligi'ne gönderilen koşu (şirket adı, CEO, koşu kodu) herkese açık tabloda; bunun için tarayıcıya anonim bir lig anahtarı kaydediliyor, oyunun lig panelinden siliniyor (Tur 51) |

## Türkçe

**Tek satır** (76)

```
Yaşayan bir şehirde şirket kur, tedarik zincirini büyüt, rakiplerini devral.
```

**Kısa açıklama** (161)

```
Boş parseli bul, ilk dükkânını aç, zincirini kendin kur. Rakipler de büyüyor: borsada hisseni toplayan, meclisi lehine çeviren, krizde ayakta kalan şehri alıyor.
```

**Açıklama**

```
Şehrin çoğu zaten kurulmuş. Sen boş parselleri bulup büyüyeceksin — ya da birinin işini satın alacaksın.

ŞEHRİ OKU
• Merceklerle talebi, fırsatı, arsa değerini ve rekabeti haritada gör.
• Dokuz mahalle tipi, dokuz kategori: market, yeme-içme, perakende, elektronik, hizmet, konut, ofis, konaklama, sağlık.
• Her yatırımın tahmini önünde: kaça mal olur, ne kazandırır, kaç günde geri döner.

ZİNCİRİNİ KUR
• 43 bina, 27 ürün. Kahve bahçesinden kafeye, pamuk tarlasından butiğe.
• Zincir kartı darboğazı gösteriyor: hangi halka sende, hangisini pazardan alıyorsun, marjını en çok ne yükseltir.
• Ar-Ge, pazarlama ve fiyatla kendi kategorinde öne geç.
• Oteller şehre gelen ziyaretçiyi, klinik ve hastaneler hastayı karşılıyor; salgında bakılmayan her hasta şehrin düşüşünü derinleştiriyor.

RAKİBİNİ GEÇ
• Sekiz rakip profili, her birinin CEO'su ve kendi hikâyesi.
• Borsada hisse topla, halka arz et, rakibini devral; baskına karşı kendi hisseni koru.
• Meclis önergelerinde lobi yap, arsa ihalelerine gir, şehir projelerine sponsor ol.

ŞEHİR YAŞIYOR
• Krizler, dönemler, karar kartları; kategorilerde eğilim, ürünlerde moda, mevsimler.
• Sendika, kredi notu, sözleşmeler, aylık görev panosu ve şehirde beliren fırsatlar.
• Gündüz trafik, gece pencere ışıkları; müzik şehirle birlikte dönüyor.

KENDİ YOLUNU SEÇ
• Serbest şehir: Rahat, Dengeli ya da Acımasız; dört ek kuralla daha da zor.
• Holding kur: üç şehri birden yönet, şehirler arası hatla mal taşı.
• On yedi senaryo, altı bölümlük bir kampanyada: Kurtarma'dan Üç şehrin holdingi'ne, üç yıldızla.
• Haftalık Tohum Ligi: herkes aynı şehirde, aynı kurallarla.
• 36 rozetli kariyer: her koşu bir öncekinin üstüne.

HER YERDE
• Tarayıcıda açılıyor; telefona ve bilgisayara kurulabiliyor, bağlantı olmadan da oynanıyor.
• Türkçe, İngilizce ve Almanca.
• Metin boyutu, renk körlüğüne uygun palet, hareketi azaltma, ayrı ses düzeyleri ve klavyeyle tam kullanım.
```

**Anahtar kelimeler**

```
şehir, ekonomi, işletme, tycoon, strateji, borsa, holding, tedarik zinciri, simülasyon, tarayıcı oyunu
```

## English

**One line** (80)

```
Build a company in a living city, grow your supply chain, take over your rivals.
```

**Short description** (166)

```
Find an empty plot, open your first shop, build your own chain. Rivals grow too: whoever gathers the shares, sways the council and survives the crisis takes the city.
```

**Description**

```
Most of the city is already built. You will grow by finding the empty plots — or by buying someone else's business.

READ THE CITY
• Lenses show demand, opportunity, land value and competition on the map.
• Nine kinds of district, nine categories: grocery, dining, retail, electronics, services, housing, office, lodging, health.
• Every investment shows its estimate up front: what it costs, what it earns, how many days until it pays back.

BUILD YOUR CHAIN
• 43 buildings, 27 goods. From coffee plantation to cafe, from cotton field to boutique.
• The chain card shows the bottleneck: which link you own, which you buy from the market, what lifts your margin most.
• Pull ahead in your category with R&D, marketing and price.
• Hotels take in the city's visitors, clinics and hospitals its patients; in an epidemic every untreated patient deepens the city's fall.

BEAT YOUR RIVALS
• Eight rival profiles, each with a CEO and a story of its own.
• Gather shares on the stock market, go public, take over a rival; defend your own shares against a raid.
• Lobby on council motions, bid in land auctions, sponsor city projects.

A CITY THAT LIVES
• Crises, eras and decision cards; trends in categories, fads in goods, seasons.
• Unions, credit ratings, contracts, a monthly quest board and deals that pop up in the city.
• Traffic by day, lit windows at night; the music turns with the city.

CHOOSE YOUR WAY
• Free city: Relaxed, Balanced or Ruthless; four extra rules make it harder still.
• Found a holding: run three cities at once and move goods on trade lines between them.
• Seventeen scenarios in a campaign of six chapters, from Rescue to Holding of Three Cities, with three stars each.
• The weekly Seed League: everyone in the same city, under the same rules.
• A career with 36 badges: every run builds on the last.

PLAY ANYWHERE
• Opens in the browser; installs on phone and computer, and plays without a connection.
• English, Turkish and German.
• Text size, a colour-blind friendly palette, reduced motion, separate volume levels and full keyboard use.
```

**Keywords**

```
city, economy, business, tycoon, strategy, stock market, holding, supply chain, simulation, browser game
```

## Kareler

`kareler/` altında, üç dilde aynı sahneler (`tr`, `en`, `de`; Almanca Tur
70'te). Masaüstü 1920×1080, telefon 1170×2532 (390×844 noktada, 3×
yoğunluk). JPEG.

| Dosya | Türkçe başlık | English caption | Deutsche Bildunterschrift |
|---|---|---|---|
| `<dil>-masaustu-1-kurulum` | Şirketini kur, CEO'nu seç | Found your company, pick your CEO | Gründe dein Unternehmen, wähle deinen CEO |
| `<dil>-masaustu-2-sehir` | Şehrin 516. günü: 370'ten fazla bina | Day 516: more than 370 buildings | Tag 516: mehr als 370 Gebäude |
| `<dil>-masaustu-3-gece` | Gece pencereler yanıyor | At night the windows light up | Nachts gehen die Fenster an |
| `<dil>-masaustu-4-zincir` | Zincirini kur, darboğazı bul | Build your chain, find the bottleneck | Bau deine Kette, finde den Engpass |
| `<dil>-masaustu-5-borsa` | Hisse topla, rakibini devral | Gather shares, take over a rival | Sammle Aktien, übernimm einen Rivalen |
| `<dil>-masaustu-6-karar` | Her karar bir bahis | Every decision is a bet | Jede Entscheidung ist eine Wette |
| `<dil>-telefon-1-sehir` | Cebindeki şehir | A city in your pocket | Eine Stadt für die Hosentasche |
| `<dil>-telefon-2-gece` | Gece de büyüyor | It grows at night too | Sie wächst auch nachts |
| `<dil>-telefon-3-zincir` | Zincir tek dokunuşta | Your chain, one tap away | Deine Kette, nur einen Tipp entfernt |
| `<dil>-telefon-4-karar` | Karar senin | Your call | Du entscheidest |

Mağazaya göre seçim:
- Oyun siteleri (itch.io ve benzeri): masaüstü 2, 4, 3, 5, 6.
- Telefon mağazası ya da sosyal medya: telefon 1, 3, 4, 2.
- Kapak: masaüstü 3 (gece) ya da 2.
- Steam: masaüstü 2–6 (en az beş oynanış karesi; `docs/STEAM.md`).

## Yeniden üretmek

```
pnpm build
node tools/run-node-script.mjs tools/tanitim/sehir.ts /tmp/sehir
node tools/tanitim/kareler.mjs /tmp/sehir docs/tanitim/kareler   # tek dil: … docs/tanitim/kareler de
```

`sehir.ts` oyunun denge vekiliyle (`packages/core/test/proxy.ts`) 516 gün
oynuyor (Tur 70'e kadar 420; mevsimlerle o gün kışın sonuna düştü, 516.
gün bu tohumda açık bir yaz başı): zincir kartının önerdiği hamle, fırsat merceğinin gösterdiği
mağaza, baskına karşı savunma. Sabit tohum, şehir hep aynı. `kareler.mjs`
bu durumu oyuna kayıt yükler gibi veriyor (`engine.replaceState`), gün
saatini ve pencereleri ayarlayıp kareyi alıyor. Arayüz değiştikçe yeniden
koşulmalı; tohum ve gün değişmedikçe şehir aynı kalıyor.

Kareler değişince vitrinin dosyaları da yeniden üretilmeli:

```
node tools/tanitim/vitrin.mjs
```

Bu komut altı kareyi (`masaustu-2…6`, `telefon-1`) üç dilde WebP'ye
çeviriyor (`apps/web/vitrin/kareler/`). Her dilin paylaşım kartını
(1200×630, `apps/web/vitrin/paylasim-<dil>.jpg`) gece karesinin üstüne
oyunun yazı tipiyle çiziyor. ffmpeg ve Playwright gerekiyor.
