# Yayın listesi

CapitalForge'un üç kanalı var, üçü de ücretsiz (bugün hangisinin yayında
olduğu aşağıda, "Bugün: kanalların durumu"):

- **Tarayıcı**: GitHub Pages. `main`'e her birleşmede kendiliğinden.
- **Masaüstü**: Windows, macOS, Linux. Kurulum paketleri GitHub
  Actions'tan, Steam depoları SteamPipe'la.
- **Lig sunucusu**: Cloudflare Workers ve D1. Tohum Ligi'nin tabloları,
  davetli ligler, sunucuda doğrulama.

CapitalForge Lite (iOS, Android, web) aynı sunucuyu kullanıyor; mağazalara
gönderimi §9'da.

Bu sayfa bir sürümü yayına çıkarmanın sırası. Ayrıntılar başka
belgelerde, bağlantıları adımlarda: masaüstü `docs/MASAUSTU.md`, Steam
`docs/STEAM.md`. İlk tam sürüm 1.0.0 (Tur 74), ilk yaması 1.0.1 (Tur 75),
ilk küçük sürümü 1.1.0 (Tur 76: şehrin türü, kayıt şeması v7); 1.2.0
(Tur 77: şehirler arası hat, şema v8); 1.3.0 (Tur 78: ticaretin fiyatı,
şema v9); 1.4.0 (Tur 79: ticaretle zafer, şema aynı); 1.5.0 (Tur 80:
hat formunun tahmini, daha hafif açılış, şema aynı); 1.6.0 (Tur 92: otel
ve ziyaretçi, şema v10); 1.7.0 (Tur 93: turistin şehri, şema aynı); 1.8.0
(Tur 94: senaryo paketi III, şema aynı); 1.8.1 (Tur 95: yapı menüsünün
önerisi imara bakıyor); 1.9.0 (Tur 97: yapı menüsü depoyu öneriyor);
1.10.0 (Tur 98b: ayakkabı zinciri kâr ediyor, deri 27); 1.11.0 (Tur 99:
Ar-Ge ve pazarlama dolu mağazada fiyata dönüyor, yapı menüsü öneriyor);
1.12.0 (Tur 100: zengin bölgede rezidansın lüks kirası); 1.13.0 (Tur 101:
sağlık kategorisi, hastane ve sağlık yolu, şema v11); 1.14.0 (Tur 102:
salgın ve şehrin sağlığı, meclisin salgın önergesi, şema aynı); 1.15.0
(Tur 103: senaryo paketi IV, hasta hedefi, iki sağlık rozeti, şema aynı);
1.16.0 (Tur 104: yapı menüsünün dürüst tahmini, girişten sonraki fiyat ve
kendi şubelerine etkisi, şema aynı); 1.17.0 (Tur 105: kampanya, şema
aynı); 1.18.0 (Tur 106: kampanyanın hikâyesi); 1.19.0 (Tur 107: taşınan
miras); 1.20.0 (Tur 108: kampanyanın finali, üç şehrin holdingi, 36
başarım). Tur 105–108'de simülasyon aynı: lig sunucusunun dağıtılması
gerekmedi. 1.21.0 (Tur 116: hazinedeki hisse net değere ödenen bedelle
giriyor, şema aynı; sunucu 22 Aralık'ta dağıtıldı); 1.22.0 (Tur 117:
şehrin evleri santralden alıyor, şema aynı; lig izi `40aa1c17a47b417d`,
sunucu 22 Aralık'ta dağıtıldı); 1.23.0 (Tur 118: önündeki rakibi geçmenin
yolu Gündem'de ve Hedefler'de); simülasyon aynı, dağıtım gerekmiyor.
1.24.0 (Tur 132: devralınan şirket yaşıyor, katılıyor ya da satılıyor,
şema aynı; lig izi `81f07f6815d9cb0a`, sunucu 27 Aralık'ta dağıtıldı).
1.25.0 (Tur 133: büyük yatırım, üç işten ikisi, şema aynı; lig izi
`7c065841c3a1ea5b`, sunucu 27 Aralık'ta dağıtıldı). 1.26.0 (Tur 134: inşaat
müdürü, şema aynı; lig izi `350d3dd06e7e011a`, sunucu 27 Aralık'ta dağıtıldı).
1.27.0 (Tur 136: kuşatma, şema aynı; lig izi `3f45c67d2801111f`, sunucu 27 Aralık'ta dağıtıldı).
1.28.0 (Tur 137: erken zafer, şema aynı; lig izi aynı, dağıtım gerekmiyor).
1.28.1 (Tur 138: inmeyen dosyada duran kayıt korunuyor, daha hafif açılış; şema ve lig izi aynı).
1.28.2 (Tur 139: karar kartı gündemin altında, hava simgesi portrenin köşesinde; şema ve lig izi aynı).

## Bugün: kanalların durumu (Tur 110, Tur 114'te yeniden ölçüldü)

19 Aralık 2026'da ölçüldü, 21 Aralık'ta (Tur 114) yeniden: iş akışlarının
son koşuları, canlı adresler, depodaki malzemenin tarihi. Sırlar GitHub'da okunamıyor; girilip
girilmediğini iş akışının günlüğü söylüyor.

| Kanal | Bugün | Depoda hazır | Eksik |
|---|---|---|---|
| Tarayıcı (Pages) | Yayında, 1.20.0. CapitalForge Lite `/lite/`'te (0.8.0, Tur 130b'den beri yeni oyun) | Her birleşmede kendiliğinden çıkıyor. Tur 111'den beri tanıtım sayfası üç dilde: `/tanitim/` (Türkçe), `/tanitim/en/`, `/tanitim/de/`, her dilin paylaşım önizlemesiyle; oyunun kendi sayfası da önizleniyor | Steam ve mağaza bağlantıları açılınca `apps/web/vitrin/content.mjs` → `STORE_LINKS`'e yazılacak (bugün "Yakında") |
| Lig sunucusu | Ayakta, 28 Aralık'ta dağıtıldı: simülasyon izi ana dalla aynı (`3f45c67d2801111f`), iki Lite modeli aynı, hata yok; yeni lig 4 Ocak'ta açılıyor (`opens`) | Dağıtım tek düğme (§4) | Haftalık görev pazartesi yerine pazara kuruluydu; 28 Aralık'ta düzeltilip dağıtıldı. İlk pazartesisi 4 Ocak (geçiş ilk kimlikli istekte de yapılıyor, veri doğru) |
| Masaüstü ve Steam | Yayında değil. GitHub'da sürüm ve etiket yok, Steamworks'te uygulama kimliği yok | Paketler ve üç Steam deposu CI'da. Tur 74'ten (1.0.0) beri ilk kez Tur 110'da 1.20.0 ile koştu; Steam depoları kırıktı, düzeltildi (aşağıda). Tur 114'te yeniden koştu: üç depo tar'la, yükleme işinin içerik denetimi temiz, ~12 dk. 36 başarımın tablosu ve simgeleri güncel. Mağaza metni üç dilde, Tur 110'dan beri oyunun sayılarıyla testli. Mağaza görselleri, sekiz ekran karesi ve tanıtım videosunun taslağı Tur 112'de bugünkü oyunla. SteamPipe yüklemesi CI'da (Actions → Masaüstü → "Steam'e yükle") | Uygulama ve depo kimlikleri (`docs/steam/steampipe/kimlik.json`), yükleme hesabının iki sırrı. Videonun sesi ve kurgusu. macOS imzasız (Apple sırları girilmemiş). Linux ve Steam Deck denenmedi |
| Lite · iPhone | Mağazada değil. "Lite gönderim" hiç çalıştırılmadı | Tur 130c'den beri yeni oyun (`apps/lite2-app`, 0.8.0): mağaza metni, sürüm ve test notu, gizlilik ve yaş yanıtları üç dilde, sayıları modele testle bağlı. 6,9" iPhone ve 13" iPad görselleri CI'da. Cihaz derlemesi her değişiklikte, imzasız | App Store Connect kaydı ve üç sır (§9) |
| Lite · Android | Mağazada değil | Aynı oyun ve metin; Play telefonu ve öne çıkan görsel üç dilde. AAB'nin imzası ve Play'in iç test kanalına yükleme CI'da | Play Console kaydı, ilk paketin elle yüklenmesi ve beş sır (§9) |

**Tur 110'un masaüstü koşusu** (Actions → Masaüstü, `main`, 1.20.0):
kurulum paketleri üç işletim sisteminde çıktı (macOS imzasız), üç Steam
deposu düştü: "libsteam_api.so bulunamadı" (Windows'ta `steam_api64.dll`,
macOS'ta `libsteam_api.dylib`).
- *Neden:* CI'ın Rust'ı 1.100.1. Cargo derleme betiğinin çıktısını yeni bir
  klasör düzenine koyuyor: `build/steamworks-sys/<iz>/out`. Rust 1.97'de
  `build/steamworks-sys-<iz>/out`'tu ve `tools/steam-depot.mjs` yalnız
  bunu tanıyordu (ikisi de yerelde derlenip görüldü).
- *Neden fark edilmedi:* depo adımı yalnız elle çalıştırılan iş akışında.
  Tur 74'ten (29 Ekim) beri hiç koşmamıştı.
- *Düzeltme (Tur 110):* arama iki düzeni de tanıyor, birden çok derleme
  varsa en yenisini alıyor (`tools/steam-library.mjs`, testi
  `apps/web/test/steamDepot.test.ts`). Linux'un Steam deposu artık her PR
  ve `main` koşusunda da derleniyor ve oyunun kütüphaneyi kendi yanında
  bulduğu sınanıyor.
- *Düzeltmeyle* (Tur 110'un dalında, Rust 1.100.1): dört iş de yeşil. Üç
  Steam deposu çıktı, içerikleri `docs/STEAM.md` → "Depolar" tablosundaki
  gibi: Windows 5,5 MB, macOS 6,5 MB, Linux 3,8 MB (sıkıştırılmış). macOS
  hâlâ imzasız.

Paketler 14 gün saklanıyor. Steam'e yüklenecek derleme o günün
koşusundan alınmalı.

### Senin yapacakların, sırasıyla

Önce ücretsiz ve beklemekte olan, sonra takvimi en uzun süren:

1. **Lig sunucusu** 28 Aralık'ta dağıtıldı (haftalık görevin günü
   düzeldi). Simülasyonu değiştiren bir sonraki tur yine onay isteyecek.
   4 Ocak'ın ya da sonraki bir pazartesinin günlük denetimi kırmızıysa Cloudflare → Workers →
   capitalforge-lite-league → Settings → Trigger events'te `5 0 * * MON`
   var mı bak.
2. **Steamworks hesabı ve uygulama kimliği** (`docs/STEAM.md` adım 1–2;
   oyun başına 100 $, geri dönmüyor). Takvimi en uzun adım bu: mağaza
   sayfası en az iki hafta "Coming Soon" kalmadan oyun yayımlanamıyor,
   inceleme birkaç iş günü. Uygulama kimliğini bana söylemen yeter, kodda
   sır değil.
3. **Steamworks'e girilecekler** (adım 3–9): başarımlar (tablo ve simgeler
   hazır), mağaza sayfası (metin, görseller ve kareler hazır; videonun
   taslağı `docs/tanitim/README.md` → "Tanıtım videosu"), yapay zekâ
   beyanı, depolar, Steam Input, Workshop.
4. **Yükleme hesabı** (adım 10): yalnız yükleme izni olan ayrı bir Steam
   hesabı. Kimlikleri `kimlik.json`'a, hesabın adını ve `config.vdf`'ini
   GitHub'ın sırlarına (`STEAM_USERNAME`, `STEAM_CONFIG_VDF`) girince
   yükleme tek düğme: Actions → Masaüstü → Run workflow → "Steam'e
   yükle". Girmezsen yükleme kendi hesabınla, elle (adım 11).
5. **Apple Developer Program** (yıllık 99 $). Hem macOS imzası (§5, altı
   sır) hem Lite'ın iPhone'u: App Store Connect'te uygulamanın kaydı ve
   üç sır (`apps/lite2-app/README.md`, "Mağazaya göndermek").
6. **Google Play Console** (bir kez 25 $; şirket hesabına D-U-N-S
   numarası). Lite'ın kaydı, yükleme anahtarı, ilk paketin elle
   yüklenmesi ve beş sır (aynı README).
7. Sırlar girince **Actions → Lite gönderim** (ya da bana söyle):
   TestFlight ve Play'in iç test kanalı. İlk oyunculara giden not ve
   geri bildirimin yolu §9'da (Tur 113).

## 1. Sürüm numarası

Sürüm tek bir sayı, `büyük.küçük.yama`:

- **Yama**: düzeltme, yeni içerik yok.
- **Küçük**: yeni içerik ya da özellik. Eski kayıtlar açılıyor.
- **Büyük**: oyunun kuralları ya da kayıtların biçimi oyuncunun fark
  edeceği kadar değişti.

Kayıt şemasının ayrı bir sürümü var (`SCHEMA_VERSION`, eski kayıtları
`packages/persistence` taşıyor). Lig sunucusu da sürüme değil simülasyonun
parmak izine bakıyor (`packages/core/src/league.ts`). Yani sürüm numarasını
yükseltmek ne kayıtları ne ligi bozuyor.

Şema yükselince (1.1.0'da v7, 1.2.0'da v8, 1.3.0'da v9; 1.4.0 ve 1.5.0'da aynı; 1.6.0'da v10; 1.7.0, 1.8.0, 1.8.1, 1.9.0, 1.10.0, 1.11.0 ve 1.12.0'da aynı; 1.13.0'da v11; 1.14.0, 1.15.0 ve 1.16.0'da aynı) yeni sürüm eski kayıtları taşıyarak açıyor.
Eski sürüm yeni kaydı açmıyor ama ezmiyor da (Tur 75): oyuncu Steam'in
beta dalından geri dönse de kaydı kalıyor. Simülasyonun parmak izi
değişmediyse (1.1.0'dan 1.5.0'a dek değişmedi) lig sunucusunu dağıtmak gerekmiyor;
1.6.0'da (otel) ve 1.7.0'da (turistin şehri) değişti, sunucu da dağıtılmalı;
1.8.0'da (senaryo paketi III), 1.8.1'de ve 1.9.0'da aynı; 1.10.0'da
(deri fiyatı), 1.11.0'da (dolu mağazanın primi), 1.12.0'da (lüks kira),
1.13.0'da (sağlık) ve 1.14.0'da (salgın) değişti, sunucu da dağıtılmalı;
1.15.0'da (senaryo paketi IV) aynı; 1.16.0'da (yapı menüsünün tahmini)
değişti, sunucu da dağıtılmalı.

Adımlar:

1. `node tools/set-version.mjs 1.0.1`. Sürüm yedi dosyada duruyor:
   - depo kökü, `apps/web` ve `apps/desktop` paketleri;
   - çekirdeğin `GAME_VERSION`'ı (kaydın künyesine yazılıyor);
   - Tauri'nin yapılandırması (işletim sisteminin gördüğü sürüm);
   - Rust paketi ve onun kilit dosyası.

   Araç yedisini birlikte değiştiriyor. Oyundaki sürüm
   `apps/web/package.json`'dan derlemeye giriyor (`__CF_VERSION__`).
2. Değişiklik günlüğüne girdi: `packages/ui/src/changelog.ts` başına.
   - Sürüm, yayın günü (YYYY-AA-GG) ve maddeler.
   - Maddeler üç dilde (Türkçe, İngilizce, Almanca), aynı sırada ve aynı
     sayıda.
   - Oyuncunun gözünden yaz: ne değişti, nerede bulunur.

   Oyun Ayarlar → Sürüm → "Yenilikler"de bunu gösteriyor. Eski sürümden
   gelen oyuncuya Ayarlar düğmesinde nokta ve Ayarlar'ın başında duyuru
   çıkıyor; "Yenilikler" açılınca kalkıyor.
3. `pnpm test`. `apps/web/test/version.test.ts` iki şeyi sınıyor:
   yedi dosyanın aynı sürümde olduğunu ve günlüğün en yeni girdisinin bu
   sürüm olduğunu. Diller arasında madde sayısının tuttuğunu da.

## 2. Denetimler

Hepsi yerelde ve CI'da koşuyor. Yayından önce `main`'in son koşusu yeşil
olmalı.

| Ne | Komut |
|---|---|
| Tip denetimi | `pnpm -s typecheck` |
| Birim testleri | `pnpm test` |
| Almanca sözlük | `node tools/i18n-check.mjs de` (0 hata) |
| Paket bütçesi | `pnpm bundle:check` (derleyip bütçeyi sınıyor) |
| Denge | `pnpm balance` (bantlar `docs/DURUM.md` → "Kalibrasyon bantları") |
| Tarayıcıda oynanış | `pnpm playtest` (derleyip bütün bölümler) |
| Masaüstü kabuğu | `apps/desktop/src-tauri`'da `cargo test --locked`, `cargo test --locked --features steam`, iki derlemede `cargo clippy --all-targets` |
| Gerçek pencerede | `node tools/desktop-e2e.mjs` (Linux, WebKitGTK) |

Tarayıcı testinin bütünü her PR'da ve `main`'de koşuyor, altı makinede
(`--shard=K/6`, Tur 138). Tek bölüm: `node tools/playtest.mjs "Şehir kartı"`. Denge sınavı `pnpm balance`: bantların
dışına çıkan koşu CI'ı kırmızıya çeviriyor. `pnpm bench` yalnız ölçüyor,
sınamıyor.

## 3. Tarayıcı (GitHub Pages)

- `main`'e birleşince `.github/workflows/pages.yml` yayımlıyor. Elle de
  çalıştırılabiliyor: Actions → Pages → Run workflow.
- Kurulu oyuncu yeni sürümü "Oyunun yeni sürümü hazır" bildirimiyle
  alıyor (hizmet çalışanı, Tur 48). Yenileyince oyun kaydediliyor ve yeni
  sürümle açılıyor.

## 4. Lig sunucusu (Cloudflare)

- `.github/workflows/lite-league.yml` dağıtıyor. İki sır gerekiyor,
  Settings → Secrets and variables → Actions → **Repository secrets**'e
  (Variables'a ya da bir Environment'a girilen sırrı iş görmüyor):
  - `CLOUDFLARE_API_TOKEN`: Workers ve D1'e yazma izni olan bir anahtar.
  - `CLOUDFLARE_ACCOUNT_ID`.
- `main`'e birleşmek kendiliğinden dağıtmıyor. Dağıtım elle: Actions →
  Lite lig sunucusu → Run workflow. Her birleşmede dağıtsın istenirse depo
  değişkeni `LITE_LEAGUE_AUTODEPLOY=true` (Variables'a). Sırlar yokken ya da
  kapı kapalıyken dağıtım adımı atlanıyor, testler yine koşuyor.
- Dağıtım D1 veritabanını yoksa açıyor, şemayı her seferinde uyguluyor
  (`IF NOT EXISTS`: var olan tablolara dokunmuyor), sonra Worker'ı
  yüklüyor.
- Sunucunun simülasyon izi `GET /v1/seed/sim`'de (Tur 71). Oyununkiyle
  aynı olmalı; değilse sunucu eski kodla koşuyor ve yeni sürümün
  koşularını reddediyor. İş akışı dağıtımdan sonra izi depodakiyle
  karşılaştırıyor (`packages/lite-league/scripts/simCheck.ts`): `main`'de
  fark iş akışını kırmızıya çeviriyor. Sunucu dağıtılmadıkça bu kırmızı
  kalıyor; düzeltmesi dağıtmak.
- Tur 86'dan beri aynı iş her gün 06:17 UTC'de de koşuyor: sağlık ve iki
  iz, yalnız okuyarak (hesap açmıyor, dağıtmıyor). Kırmızıysa sunucu düşmüş
  ya da eski kodla kalmış; GitHub iş akışının hatasını e-postayla bildiriyor.
- Tur 87'den beri günlük iş haftalık geçişe ve dünün beklenmedik
  hatalarına da bakıyor (sağlık ucunun `rollover` ve `errors` alanları).
  Geçiş gecikti ya da dün 500 olduysa kırmızı. Hatalar D1'de kişisel
  verisiz bir sayaçta; ayrıntı ve uygunsuz adın düzeltilmesi işletmecinin
  sorgularında (`packages/lite-league/ops.sql`). Ne yapılacağı
  `packages/lite-league/README.md`'de, "İşletme: sunucunun gözü".
- Lite modelinin izi `GET /v1/health`'in `lite` alanında (Tur 82,
  `packages/lite-model/src/version.ts`). Aynı adım onu da depodakiyle
  karşılaştırıyor; `main`'de fark ya da alanın yokluğu (Tur 82'den eski
  sunucu) kırmızı.
- **Lite modeline dokunan değişiklikte sıra: önce sunucu, sonra web ve
  Android, en son iOS.** İstemci her istekte modelinin izini söylüyor;
  sunucu farklıysa 409 `model` dönüyor:
  - Sunucu yeni, istemci eski (`client`): web "Yeni sürüm var · sayfayı
    yenile" şeridini gösteriyor, Android ve iOS "uygulamayı güncelle"
    diyor. İlerleme cihazda saklı, güncelleyince eşitleniyor. iOS
    mağazada yayımlanana dek eski iOS'un lig gönderimi bu mesajla bekliyor.
  - Sunucu eski, istemci yeni (`server`): istemci "Sunucu güncelleniyor"
    diyor, günlüğü saklayıp dakikada bir yeniden deniyor.
  - Pages her birleşmede kendiliğinden çıkıyor: sunucu elle dağıtılıyorsa
    birleşmeden hemen sonra dağıt (ya da `LITE_LEAGUE_AUTODEPLOY=true`).
  - Modelin sürümü `version.ts`'te bir artıyor; `version.test.ts` izi
    denetliyor ve ne yapılacağını adım adım söylüyor.
- **Yeni Lite'ın ligi (Tur 128) iki anahtarla açılıyor:**
  - Sunucuda `packages/lite-league/wrangler.toml` → `LITE2_LEAGUE`. `"0"`: kapalı,
    `/v2/…` uçları 503 `closed` dönüyor. Bir pazartesi (`"2027-01-04"`): o gün
    00:00 UTC'ye kadar kapalı, sonra kendiliğinden açık. Sağlıktaki `opens` alanı
    günü, `city` alanı açık mı (1) kapalı mı (0) olduğunu söylüyor. Pazartesi olmayan ya da okunamayan
    değer kapalı sayılıyor.
  - Oyunda derlemenin `VITE_LITE2_LEAGUE` değişkeni: sunucunun adresi. Pages'te
    `packages/lite-league/address.txt`'ten geliyor. Boşken (yerel derleme) Lig sekmesi
    yok, sunucuya istek gitmiyor, ligin dosyası pakete girmiyor.
  - **Geçişin sırası** (gün seçildi: 4 Ocak 2027 Pazartesi):
    1. Önceki hafta: günü `LITE2_LEAGUE`'e yaz, birleştir, sunucuyu **onayla** dağıt
       (Actions → Lite lig sunucusu; 26 Aralık'ta yapıldı). Şema yeni `city_…` tablolarını kendisi
       ekliyor. `GET /v1/health`'te `opens` günü göstermeli, `city` 0 olmalı.
    2. O pazartesi 00:00 UTC: sunucu açılıyor. Eski ligin son haftası kapanıyor,
       bölümler son kez ondan değişiyor.
    3. Aynı gün, önce bak: `GET /v1/health`'te `city` 1 olmalı. 0 iken birleşirse oyun
       açılıyor ama Lig sekmesi "Lig sunucusu güncelleniyor" diyor. Gizlilik sayfasının
       tarihini o güne getir (`apps/lite2-web/public/privacy.html`), sonra 130b'yi birleştir:
       Pages `/lite/`'e yeni oyunu ligin adresiyle koyuyor, `/lite2/` oraya yönleniyor;
       paket yayından önce denetleniyor (`tools/pages-check.mjs`). Pazartesi 00:00 ile
       birleşme arasında eski oyun çalışıyor ama puanı artık bölüm değiştirmiyor.
    4. Bak: `/lite/` yeni oyunu açıyor, eski kayıtlı tarayıcıda karşılama geliyor,
       denetim yeşil (`lite2` izi depodakiyle aynı).
    5. `/lite2/`'yi ana ekrana eklemiş olan `/lite/`'i yeniden eklemeli: eski simge ağ
       yokken artık açılmıyor. iPhone'da yeni simge eskisinin kaydını görmezse holding
       taşıma koduyla geliyor: eski simgeden aç, "Kod al" (gerçek iPhone'da denenmedi).
  - **Geri dönüş** (90 gün): Pages yalnız `main`'den çıkıyor, eski bir işleme elle
    yayımlanamıyor. Bu yüzden `main`'de 130b'yi geri alan (`git revert`) bir PR birleşiyor;
    130d de birleştiyse önce o geri alınıyor (eski Lite'ın kodu onunla gitti). Aynı PR'da
    `LITE2_LEAGUE` `"0"`, sonra sunucu onayla dağıtılıyor. Eski kayıt cihazda ve
    sunucuda olduğu gibi duruyor; bölümleri yine eski lig değiştiriyor. Yeni oyunun
    kaydı da silinmiyor, ayrı anahtarda bekliyor. Tarayıcıdaki hâli testli
    (`tools/lite2-web-e2e.mjs`, `geri-donus`: eski oyunun gerçek çalışanı, sayfası kısa bir
    örnek); gerçek eski yapımla da bir kez elle denendi.
  - Lite 2 bot denetimini (Turnstile) bilmiyor. Sunucuda `TURNSTILE_SECRET` varsa web
    ve Android'de yeni Lite 2 hesabı açılmıyor; bugün boş, lig açıkken de boş kalmalı.
  - Lite 2'nin model izi sağlığın `lite2` alanında (`packages/lite2-model/src/version.ts`).
    Lig kapalıyken fark yalnız bilgi satırı, açıkken denetimi kırmızıya çeviriyor.
    Lite 2'nin kurallarına dokunan değişiklikte sıra yine önce sunucu.
- Yerelde: `pnpm lite:league-local`, sonra `VITE_LITE2_LEAGUE=http://127.0.0.1:8788
  pnpm lite2:web`.
- Sunucu tarayıcı isteklerini yalnız oyunun kökenlerinden kabul ediyor:
  Pages adresi ve masaüstü penceresinin kökeni
  (`packages/lite-league/src/http.ts`). Oyun başka bir adrese taşınırsa
  o liste de güncellenmeli.

## 5. Masaüstü

- **Paketler**: Actions → Masaüstü → Run workflow
  (`.github/workflows/desktop.yml`). Üç işletim sistemi için ayrı ayrı:
  - kurulum paketleri: Windows MSI ve NSIS, macOS `.app` ve DMG, Linux
    deb, rpm ve AppImage;
  - Steam depoları: `steam-depot-Windows`, `steam-depot-macOS`,
    `steam-depot-Linux`.

  macOS'un Steam deposu evrensel (Apple Silicon ve Intel). Kurulum paketi
  koşucunun mimarisinde (Apple Silicon).
- **İmza**:
  - *macOS*: Apple Developer Program (yıllık 99 $; şirket adına D-U-N-S
    numarası). İmzasız uygulamayı Gatekeeper, internetten inince
    açtırmıyor; Steam'den inende çoğu zaman açılıyor ama önerilmiyor.
    Depoya altı sır:

    | Sır | Ne |
    |---|---|
    | `APPLE_CERTIFICATE` | "Developer ID Application" sertifikasının `.p12` dosyası, base64 |
    | `APPLE_CERTIFICATE_PASSWORD` | `.p12`'nin parolası |
    | `APPLE_SIGNING_IDENTITY` | `Developer ID Application: Conforcus (TEAMID)` |
    | `APPLE_ID` | geliştirici hesabının e-postası |
    | `APPLE_PASSWORD` | uygulamaya özel parola (appleid.apple.com) |
    | `APPLE_TEAM_ID` | 10 karakterlik takım kimliği |

    Sırlar girince paket iş akışı macOS'ta imzalıyor ve noter onayına
    gönderiyor (`tools/apple-signing.sh` bunları Tauri'ye aktarıyor).
    Sırlar takım takım gidiyor: ilk üçü imza için, son üçü noter onayı
    için (yalnız imza tamsa). Eksik bir takım hiç aktarılmıyor; yarım
    takım paketi düşürürdü. Sırlar yokken ya da eksikken paket imzasız
    (ya da imzalı ama onaysız) çıkıyor; iş akışının günlüğü eksiklerin
    adını yazıyor. Sırlar iş akışında yalnız macOS'un iki paket adımına
    veriliyor; bağımlılıkların kurulum betikleri onları görmüyor.
  - *Windows*: isteğe bağlı. Steam'den kurulan oyunda SmartScreen
    uyarısı çıkmıyor. Kurulum paketi Steam dışında da dağıtılacaksa
    kod imzalama sertifikası gerekiyor: OV ya da EV sertifika, ya da Azure
    Trusted Signing. O zaman Tauri'nin `bundle.windows` imza ayarı eklenecek;
    bugün yok.
  - *Linux*: imza yok.
- **Steam'e yükleme**: `docs/STEAM.md` → "Senin yapacakların", adım 10–11.
  Derlemeyi önce bir test dalına (`beta`) al, Steam'den kurup dene,
  sonra `default`'a.
- **Kayıt biçimi değişen sürüm betadayken**: betayı deneyen oyuncunun
  otomatik kaydı yeni biçime geçiyor ve Steam Cloud onu öteki
  bilgisayarlarına da taşıyor. Eski sürüm o kaydı açamıyor (Tur 75):
  açılışta kurulum ekranında söylüyor, üstüne yazmıyor; oyuncu yeni
  oyununu başka bir slota kaydedebiliyor. Kayıt biçimini (`SCHEMA_VERSION`) değiştiren
  derlemeyi betada kısa tut, `default`'a geçince eski sürümdekiler de
  güncelleniyor.

## 6. Steam'de yayın

Steamworks'teki adımlar `docs/STEAM.md`'de, sırasıyla. Yayından önce
hepsi bitmiş olmalı: başarımlar, mağaza sayfası, depolar, Steam Input,
Workshop, Steam Cloud. Değişiklikler Steamworks'te "Publish" denmeden
oyuna yansımıyor.

- Steam hem mağaza sayfasını hem derlemeyi inceliyor; birkaç iş günü
  sürüyor.
- Mağaza sayfası en az iki hafta "Coming Soon" olarak açık kalmadan oyun
  yayımlanamıyor. Yayın tarihini buna göre seç.
- Workshop'un görünürlüğü yayından önce yalnız geliştiriciler ve test
  hesapları; yayında herkese açık.

## 7. Yayın günü

1. `main` yeşil, Pages güncel, lig sunucusunun izi tutuyor.
2. Masaüstü paketleri bu sürümün koşusundan; Steam derlemesi `default`
   dalında.
3. GitHub'da sürüm: etiket `v1.0.0`, notlar değişiklik günlüğünün
   maddeleri, kurulum paketleri ekte.
4. Steam'de "Release".

## 8. Hata raporları

Oyuncu hatayı oyunun içinden bildiriyor: Ayarlar → Sürüm → "Hata bildir".
Rapor tek bir JSON dosyası. Oyun onu hiçbir yere göndermiyor: oyuncu
dosyayı kaydedip **info@conforcus.com** adresine e-postayla yolluyor.

Raporda (`packages/ui/src/bugReport.ts`):

- `kind: "capitalforge-bug-report"`, `format: 1`, oluşturulma zamanı;
- sürüm ve türü (`web`, `desktop`, `steam`);
- dil, tarayıcı, ekran ve pencere ölçüsü, ekran kartının adı;
- ayarlar;
- oyuncunun notu;
- son 60 uyarı ve hata (konsol, yakalanmamış hatalar). Oyuncu çıkarabiliyor.
- Kayıt, en sonda: oyun açıksa o anki durum, değilse son otomatik kayıt.
  Oyuncu bunu da çıkarabiliyor.

Kaydı açmak için oyunda Kayıtlar → "JSON içe aktar" → rapor dosyası:
oyun raporun içindeki kaydı açıyor (Tur 75). Kaydı çıkarılmış rapor
açılmıyor, oyun nedenini söylüyor. Kaydın biçimi dışa aktarılan kayıtla
aynı; ayrı dosya olarak da alınabiliyor:
`jq '.save' rapor.json > kayit.json`.

## 9. Lite: iOS ve Android

Lite'ın web sürümü Pages'le ana oyunla birlikte çıkıyor. Mağaza sürümleri
tek düğmeyle (Tur 89): **Actions → Lite gönderim → Run workflow**, mağaza
iPhone, Android ya da ikisi. `main`'e birleşme bir şey göndermiyor. Tur 130c'den
beri giden paket yeni oyun: `apps/lite2-app`, canlı lige bağlı yapımla.

1. Sürüm: `apps/lite2-app/package.json` → `version`; iPhone'unki
   `project.pbxproj` → `MARKETING_VERSION` (`test/app.test.ts` eşitliyor).
   Sürüm notu `apps/lite2-app/store/README.md`'de, üç dilde.
2. Gönderim: iPhone arşivi otomatik imzayla TestFlight'a, Android AAB'si
   Play'in iç test kanalına. Yapı numarası her gönderimde kendiliğinden
   büyüyor, depoya yazılmıyor.
3. Sırlar yoksa o mağazanın adımı "atlandı" deyip yeşil bitiyor. Hesaplar,
   sırlar ve ilk paket: `apps/lite2-app/README.md` → "Mağazaya göndermek".
   Her sır yalnız onu kullanan adımda; iPhone koşusunun açtığı Development
   sertifikaları iş bitince geri alınıyor.
4. İlk oyuncular: TestFlight dış testi ve Play kapalı testi (aynı README).
   Onlara giden not "ne denensin", sürüm notu değil: `store/README.md` →
   "Test sürümü", üç dilde. Önce §4'teki geçiş: ondan önce dağıtılan test
   sürümünde Lig sekmesi "sunucu güncelleniyor" diyor, oynananlar cihazda bekliyor.
5. Geri bildirimin yolu (Tur 88, 113):
   - Oyuncu sorunu oyundan bildiriyor: **Menü → Sorun bildir**. E-posta
     sürüm ve yapı numarası, sistem, dil, hesap kimliğinin ilk 8 hanesi ve
     modelin iziyle hazır açılıyor; info@conforcus.com'a geliyor.
     TestFlight'ın ve Play'in kendi geri bildirimi de var (README'ler).
   - Yanıt oyuncuya e-postayla. Düzeltilecek sorun depoya
     **Issues → New issue → Oyuncu bildirimi (Lite)** şablonuyla giriyor.
     Depo herkese açık. Şablonda sürüm ve yapı, kanal, cihaz, model ve
     sorunun özeti var. E-posta adresi, ad, iletinin tamamı ve hesap
     kimliği yazılmıyor: kimliğin ilk 8 hanesi e-postayla silmede
     sahipliğin kanıtı (Cursor #145).
   - Hesabı bulmak gerekirse iletideki ilk 8 haneyle, e-posta kutusunda
     kalarak: `packages/lite-league/README.md` → "E-postayla hesap silme isteği"ndeki
     salt okunur sorgu. Silme isteği oyundaki **Lig → Hesap ve cihazlar** ya da
     `delete-account.html`'in yolu; kimliğin ilk 8 hanesi de orada. Sayfalar
     (gizlilik, destek, hesap silme) `apps/lite2-web/public`'te, bağları yalnız
     ligli yapımın menüsünde. Eski Lite'ta aynı yol **Ayarlar → Sorun bildir**.
6. Lite modeline dokunan sürümde sıra §4'teki gibi: önce sunucu, sonra
   web ve Android, en son iOS.
7. Telefonda denemek için, mağazasız: **Actions → Lite 2 paketleri** → son koşu →
   `lite2-android-packages` → `app-debug.apk`. "Lite 2 deneme" adıyla mağazadaki
   Lite'ın yanına kuruluyor, canlı lige bağlanmıyor. iPhone için Mac gerekiyor.
   Aynı çıktıdaki `app-release.aab` mağaza paketi: Play'in elle istediği ilk paket.
