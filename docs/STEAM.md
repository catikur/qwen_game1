# Steam

> Tur 70'te yazıldı, Tur 73'te Workshop ve skor tabloları eklendi; Tur
> 112'de görseller bugünkü oyunla yenilendi, tanıtım videosunun malzemesi
> ve CI'dan SteamPipe yüklemesi geldi.
> Masaüstü sürümünün kendisi `docs/MASAUSTU.md`de; bu belge onun Steam'e
> çıkışı: oyunun içindeki Steam bağlantısı, Steamworks'e girilecek her şey
> ve yükleme.

## Oyunda ne var

- **Başarımlar.** Kariyerin 36 rozeti Steam başarımı (Tur 94'te turizmin
  iki rozetiyle: Otelci, Kapalı gişe; Tur 103'te sağlığın iki rozetiyle:
  Şifa yurdu, Salgında ayakta; Tur 108'de kampanyanın üç rozetiyle:
  Mirasçı, Bölümün ustası, Üç şehrin holdingi). Rozet açılınca
  (`packages/ui/src/career.ts`) sayfa API adını kabuğa bildiriyor
  (`apps/web/src/desktop/steam.ts`), kabuk Steamworks'te açıyor
  (`apps/desktop/src-tauri/src/steam.rs`). Ad tablosu
  `packages/content/src/steam.ts` (`STEAM_ACHIEVEMENTS`): açık yazılı, rozet
  kimliğinden türetilmiyor; Steamworks'teki ad değişirse oyuncunun açtığı
  başarım kaybolur. Açılışta bütün açık rozetler bir kez gidiyor: web
  sürümünde ya da Steam kapalıyken kazanılan rozet de yetişiyor. Paket
  senaryoları (kendi senaryoların) kariyere ve başarıma sayılmıyor.
- **Bağlantı isteğe bağlı.** Steam bağlantısı `steam` özelliğiyle
  derleniyor (`cargo`/`tauri build --features steam`). Özellik kapalıysa,
  Steam istemcisi açık değilse ya da oyun Steam'den açılmadıysa oyun aynı;
  yalnız başarım gitmiyor (günlükte bir satır). Steamworks oyuncunun
  istatistiklerini açılıştan biraz sonra indiriyor; o zamana kadar açma
  istekleri kuyrukta bekliyor (`Queue`, birim testli). Steam'e yazma
  (`StoreStats`) başarısız olursa ~10 sn'de bir yeniden deneniyor.
- **Kumanda ve ekran klavyesi (Tur 72).** Oyun kumandayı kendisi okuyor
  (tarayıcının Gamepad API'si, standart düzen); Steam Input'un sanal
  kumandası da bir Xbox kumandası gibi geliyor. Düğme yazıları kumandaya
  göre: Xbox ve Steam Deck'te A B X Y, PlayStation'da ✕ ○ □ △; Steam
  Input'suz bağlanan Nintendo kumandasında konumuna göre B A Y X (eylemler
  bütün kumandalarda konuma göre: alttaki seçiyor, sağdaki geri). Kumandayla
  bir yazı alanı seçilince (şirket adı, davet kodu) Steam'in ekran klavyesi
  alanı örtmeden açılıyor (`ShowFloatingGamepadTextInput`; Steam Deck'te ve
  Büyük Resim kipinde). Steam yoksa oyuncu kendi klavyesiyle yazıyor.
  Düğmelerin işi `docs/MASAUSTU.md` → "Kumanda ve yalnız klavye".
- **Workshop (Tur 73).** Senaryo paketleri (`docs/ICERIK-PAKETI.md`)
  Workshop'ta paylaşılıyor.
  - *Abone olunan paket.* Öğeyi Steam indiriyor; kabuk kurulu öğelerin
    klasöründeki `*.json` dosyalarını okuyor (öğe başına en çok 4, her
    biri en çok 64 KB; `apps/desktop/src-tauri/src/workshop.rs`). Sayfa
    her paketi doğrulayıp "Kendi senaryoların" rafına koyuyor
    (`packages/ui/src/packStore.ts`): "Workshop: <paket>" künyesiyle, salt
    okunur, en çok 40 paket. Bozuk dosya atlanıyor. Aynı kimlikte
    oyuncunun kendi paketi varsa o geçiyor. İnmekte olan öğeler rafta
    sayılıyor; güncellemesi inen öğe de (Steam bitirene kadar klasörüne
    dokunulmuyor). Raf açılınca, pencereye dönünce ve inen öğe varken beş
    saniyede bir liste tazeleniyor. Steam'de bir Workshop sayfası
    açıldıktan sonra da üç dakika: Steam katmanı pencerenin odağını çoğu
    zaman almıyor, katmanda abone olunan öğe yoklamayla geliyor. Abonelik
    Steam'de bırakılınca paket raftan gidiyor.
  - *Yükleme.* Oyuncu kendi paketini rafın "Workshop'a yükle" düğmesiyle
    yayımlıyor (onaylı). Öğe herkese açık, "Scenario" etiketli, içeriği
    tek bir `pack.json`; açıklaması paketin senaryoları. Başlık ve
    açıklama Steamworks'ün bayt sınırlarına kısaltılıyor (UTF-8; başlık
    128, açıklama 7999 bayt, sondaki sıfırın yeri ayrı); NUL karakteri
    atılıyor, kabuk NUL'lu isteği öğe açmadan reddediyor. Öğenin kimliği
    cihazda, Steam hesabına göre saklanıyor (`capitalforge.workshop.v1`):
    sonraki yükleme aynı öğeyi güncelliyor; aynı bilgisayardaki başka bir
    hesap kendi öğesini açıyor. Öğe Steam'de silindiyse yenisi açılıyor. Öğe açılıp
    paket gidemezse de kimlik saklanıyor, yeniden deneme o öğeye gidiyor.
    Workshop sözleşmesini kabul etmemiş oyuncunun öğesini Steam gizli
    tutuyor; oyun bunu söylüyor ve sözleşmeyi açıyor.
  - *Steam'de açmak.* Öğenin sayfası, oyunun Workshop'u ve sözleşme
    Steam katmanında açılıyor. Katman oyuna tutunmadıysa (pencere bir
    WebView, katman her sistemde tutunamıyor) Steam'in kendi tarayıcısında
    (`steam://openurl/…`).
- **Skor tabloları (Tur 73).** Tohum Ligi'nin her haftasının ve gününün
  Steam'de bir tablosu var: `CF_SEED_2026-W44`, `CF_DAILY_2026-10-29`
  (`leaderboard.rs`). Tabloyu ilk gönderen açıyor (`FindOrCreateLeaderboard`;
  azalan, sayı).
  - Lig koşusu gönderilince puan Steam'in tablosuna da gidiyor. Puan
    şirketin net değeri; 32 bite sığmayan kırpılıyor. Tabloda en iyisi
    kalıyor (`KeepBest`); sonuç ekranında Steam'deki sırası yazıyor.
  - Lig panelinde "Steam arkadaşların": o tablodaki Steam arkadaşları,
    dakikada bir tazeleniyor.
  - Steam'in tablosu koşuyu doğrulamıyor, puanı istemci yazıyor. Asıl
    sıralama lig sunucusunun doğrulanmış tablosu; Steam'inki yanında
    arkadaş kıyası. Kapanmış lig, tekrarı tutmayan ve kopya koşu Steam'e
    gitmiyor.
- **Tek pencere.** İkinci kopya açılmıyor, açık pencere öne geliyor
  (`tauri-plugin-single-instance`); iki pencere aynı kayda yazamıyor.
- **Kayıtlar Steam Cloud'a hazır.** Dosyada, kökleri sabit; Auto-Cloud
  ayarı `docs/MASAUSTU.md` → "Steam Cloud".

## Senin yapacakların

Sırası önemli; ilk ikisi olmadan gerisi açılmıyor.

Bugün (Tur 112): depoda uygulama kimliği yok, yani adım 1–2 bekliyor;
ondan sonrakiler onlara bağlı. Görseller, kareler, tanıtım videosunun
malzemesi ve CI'dan yükleme hazır. Kanalların hepsinin durumu ve senin
adımların tek sırada: `docs/YAYIN.md` → "Bugün: kanalların durumu".

1. **Steamworks hesabı** (partner.steamgames.com): Conforcus adına iş
   ortağı hesabı; şirket bilgileri, vergi formu (ABD dışı şirket:
   W-8BEN-E), banka ve kimlik doğrulaması.
2. **Steam Direct ücreti**: oyun başına 100 $. Ücretsiz oyunda da
   ödeniyor ve geri dönmüyor (iade 1.000 $ satıştan sonra). Ödenince
   **uygulama kimliği** (App ID) geliyor. Bana kimliği söylemen yeter;
   kodda sır değil.
3. **Başarımlar** (Steamworks → Stats & Achievements → Achievements):
   `docs/steam/basarimlar.csv`teki 36 satırın her biri için "New
   Achievement":
   - API Name: `api_name` sütunu (`CF_…`), aynen.
   - Display Name ve Description: `name_english`/`desc_english`; dil
     seçicisinden Turkish ve German için `_turkish` ve `_german` sütunları.
   - Achieved icon: `docs/steam/basarim/<API>.jpg`; Unachieved icon:
     `docs/steam/basarim/<API>_kilitli.jpg` (256 × 256).
   - Hidden: hayır (rozetler oyunda da görünüyor).
   - Sonunda sayfanın üstündeki "Publish": Steamworks değişikliği
     yayımlanmadan oyuna görünmüyor.
4. **Mağaza sayfası** (Store Page Admin): metinler ve sistem
   gereksinimleri `docs/steam/MAGAZA.md`de, üç dilde, yapıştırmaya hazır.
   Görseller (Graphical Assets):

   | Steamworks'teki ad | Dosya | Ölçü |
   |---|---|---|
   | Header Capsule | `docs/steam/magaza/header.jpg` | 920 × 430 |
   | Small Capsule | `docs/steam/magaza/small.jpg` | 462 × 174 |
   | Main Capsule | `docs/steam/magaza/main.jpg` | 1232 × 706 |
   | Vertical Capsule | `docs/steam/magaza/vertical.jpg` | 748 × 896 |
   | Screenshots (en az 5) | `docs/tanitim/kareler/<dil>-masaustu-2…9.jpg` | 1920 × 1080 |
   | Trailers | `node tools/tanitim/video.mjs` → `fragman-taslak-<dil>.mp4` (aşağıda) | 1920 × 1080 |
   | Library Capsule | `docs/steam/kutuphane/library.jpg` | 600 × 900 |
   | Library Header | `docs/steam/magaza/header.jpg` (aynısı) | 920 × 430 |
   | Library Hero | `docs/steam/kutuphane/hero.jpg` | 3840 × 1240 |
   | Library Logo | `docs/steam/kutuphane/logo.png` (saydam) | 1280 geniş |
   | Community / App Icon | `docs/steam/simge/app-184.jpg` | 184 × 184 |
   | Shortcut Icon | `docs/steam/simge/shortcut-256.png` | 256 × 256 |
   | Client Icon (Windows) | `apps/desktop/src-tauri/icons/icon.ico` | — |

   Ekran görüntüleri dil başına: İngilizcesi varsayılan, Türkçe ve Almanca
   sayfaya kendi dillerindeki kareler. `1-kurulum` menü ekranı; Steam
   oynanışı gösteren kare istiyor, onu sona koy ya da koyma.

   Görseller ve kareler Tur 112'de bugünkü oyunla yenilendi: şehrin 516.
   gününde oyuncunun otelleri ve hastaneleri var, 7–9 numaralı kareler
   otel, hastane ve holding (iki şehir, aralarında hatlar). Sıra önerisi:
   2 (şehir), 9 (holding), 4 (zincir), 7 (otel), 3 (gece), 5 (borsa),
   8 (hastane), 6 (karar). Metin güncel (Tur 110), sayıları oyunun
   içeriğiyle bir test sınıyor (`apps/web/test/storeText.test.ts`).

   Tanıtım videosu (Trailers): depoda değil (~30 MB); malzemesini
   `tools/tanitim/video.mjs` gerçek oyundan kare kare çekiyor (aşağıda,
   "Malzemeyi yeniden üretmek"). Arayüzsüz şehir klipleri (gündüz turu,
   sokak, akşamdan geceye, liman kenti), arayüzlü iki klip (zincir, borsa)
   ve hepsini geçişlerle birleştiren ~33 saniyelik bir taslak, sonunda
   logo. Ses yok; Steam sessiz videoyu da kabul ediyor ama müzikli bir
   kurgu daha iyi durur. Taslağı olduğu gibi yükleyebilir ya da klipleri
   bir kurgu programında yeniden dizebilirsin.
5. **Yapay zekâ beyanı** (Content Survey): önerilen metin
   `docs/steam/MAGAZA.md` → "Yapay zekâ beyanı". Kod, metinler ve çeviriler
   yapay zekâ yardımıyla yazıldı; beyan etmek gerekiyor.
6. **Depolar ve başlatma** (Steamworks → Installation, SteamPipe):
   - Üç depo: Windows, macOS, Linux (Steamworks → SteamPipe → Depots;
     ilki hazır, uygulama kimliği + 1). Her depoya kendi işletim sistemi.
   - Launch Options: Windows `capitalforge.exe`, macOS
     `CapitalForge.app`, Linux `capitalforge` (her biri kendi işletim
     sistemiyle).
   - Windows: Installation → General → Install Script:
     `installscript_win.vdf` (WebView2, aşağıda).
   - Steam Cloud: `docs/MASAUSTU.md` → "Steam Cloud" tablosu.
7. **Steam Input** (Steamworks → Application → Steam Input):
   - Steam Input Default Configuration: "Gamepad" şablonu. Steam Deck için
     "Gamepad with Mouse Trackpad": sağ dokunmatik yüzey fare oluyor.
   - PlayStation kumandaları: "oyun kendisi destekliyor" (Steam Input
     kapalı). Steam Input açıkken Steam oyuna Xbox kumandası veriyor, oyun
     DualSense'i tanıyamıyor ve düğme yazıları A B X Y kalıyor.
   - Xbox ve öbür kumandalar: varsayılan.
8. **Workshop** (Steamworks → Workshop):
   - General: "Enable ISteamUGC for file transfer" açık.
   - Tags: `Scenario` etiketi; oyun her öğeye onu koyuyor.
   - Visibility: yayından önce Workshop'u yalnız geliştiriciler ve test
     hesapları görüyor; yayında herkese açık.
   - Sonunda "Publish".
9. **Skor tabloları**: elle tablo açmak gerekmiyor, oyun her haftanın ve
   günün tablosunu kendisi açıyor. Steamworks → Stats & Achievements →
   Leaderboards'ta görünüyorlar. Bir tabloyu "trusted" yapma: o zaman
   yalnız sunucudan yazılabiliyor, oyunun puanı gitmiyor.
10. **Kimlikler ve yükleme hesabı** (Tur 112):
   - Uygulama ve üç deponun kimliğini bana söyle;
     `docs/steam/steampipe/kimlik.json`'a ben yazarım (sır değiller).
   - Yükleme hesabı: yalnız yükleme izni olan ayrı bir Steam hesabı
     (Steamworks → Users & Permissions: yalnız "Edit App Metadata" ve
     "Publish App Changes To Steam" bu uygulamada). Kendi hesabını CI'a
     verme.
   - O hesapla bir kez kendi bilgisayarında giriş: Valve'ın steamcmd'si
     (Steamworks SDK'sında ya da `developer.valvesoftware.com` → SteamCMD),
     `steamcmd +login <hesap> +quit`, parola ve Steam Guard kodu. Giriş
     steamcmd'nin klasöründe `config/config.vdf`'ye yazılıyor; parolayı
     bundan sonra istemiyor.
   - GitHub → depo → Settings → Secrets and variables → Actions → New
     repository secret: `STEAM_USERNAME` (hesabın adı) ve
     `STEAM_CONFIG_VDF` (`config.vdf`'nin base64'ü: macOS/Linux'ta
     `base64 -i config/config.vdf`, Windows'ta PowerShell
     `[Convert]::ToBase64String([IO.File]::ReadAllBytes("config\config.vdf"))`).
     Sırları bana sohbette verme; yalnız GitHub'a.
   - Steam bu girişi zamanla düşürüyor; yükleme "Login Failure" derse aynı
     adımlarla `STEAM_CONFIG_VDF`'yi yenile.
11. **Yükleme**: GitHub → Actions → Masaüstü → Run workflow,
   "Steam'e yükle" işaretli. İstersen "dal" alanına bir test dalı
   (`beta`; önce Steamworks → SteamPipe → Builds'te aç); boşsa derleme
   hiçbir dala çıkmıyor. Akış:
   - *Denetim* (bir dakika): kimlikler tam mı, iki sır var mı. Biri
     eksikse burada kırmızı, paketler beklenmeden.
   - *Paketler* (~1 saat): üç işletim sisteminde derleme, Steam depoları.
   - *Steam'e yükleme*: depolar `content/<os>`'a, yükleme betiği
     şablondan (`tools/steam-build.mjs`: kimlikler, sürüm ve iz; içerik
     eksikse duruyor), Valve'ın steamcmd'siyle yükleme.
   - steamcmd'nin paketi açılmadan önce iş akışındaki özetle
     (`STEAMCMD_SHA256`) denetleniyor. Valve paketi değiştirirse adım
     "FAILED" diye duruyor. Yeni özet:
     `curl -fsSL https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz | sha256sum`.
     steamcmd ilk açılışta kendini Valve'ın kanalından güncelliyor; o
     güncellemenin özeti önceden bilinemiyor (her CI'da böyle). Yükleme
     adımında sır dosyaya yazılınca ortamdan çıkıyor ve program
     `steamcmd.sh`'sız çalışıyor: oturum diskteyken ikinci bir güncelleme
     (42) yüklemeyi durduruyor.
   - Steamworks → SteamPipe → Builds: yüklenen derlemeyi `default` dalına
     sen al; Steam bunu betikten yaptırmıyor.

   Elle yüklemek istersen: paketlerden `steam-depot-<OS>` içindeki
   `steam-depot.tar`ı Steamworks SDK'sının `tools/ContentBuilder/`
   klasöründe `content/windows`, `content/macos`, `content/linux`'a aç
   (`tar -xf`; tar çalıştırılabilir izni koruyor, zip korumuyordu).
   Betik: `node tools/steam-build.mjs <content> <scripts>` (kimlikler
   `kimlik.json`'da olmalı) ya da `docs/steam/steampipe/app_build.vdf`'te
   `UYGULAMA` ve `DEPO_…` yerine sayılar. Sonra
   `steamcmd +login <hesap> +run_app_build <app_build.vdf'nin tam yolu> +quit`.
12. **İnceleme**: Steam hem mağaza sayfasını hem derlemeyi inceliyor (birkaç
   iş günü). Mağaza sayfası "Coming Soon" olarak en az iki hafta açık
   kalmadan oyun yayımlanamıyor; yayın tarihini buna göre seç.
13. **macOS imzası** (isteğe bağlı, önerilir): Apple Developer Program
    (yıllık 99 $). Sırlar ve ayrıntı `docs/MASAUSTU.md` → "Steam'e
    hazırlık". Steam'den inen dosyalarda karantina işareti olmadığı için
    Gatekeeper imzasız uygulamayı genellikle durdurmuyor; yine de imzasız
    sürümü bir Mac'te Steam'den kurup açarak dene.

## Depolar

Steam kurulum paketi istemiyor, klasör istiyor. CI'daki "Steam deposu"
adımı (`.github/workflows/desktop.yml`, elle çalıştırılan paket işinde)
oyunu `steam` özelliğiyle derleyip klasörü `tools/steam-depot.mjs` ile
hazırlıyor. Linux'unki Tur 110'dan beri her PR ve `main` koşusunda da
(Rust 1.100'de Steamworks kütüphanesinin klasörü değişmişti, adım yalnız
elle koştuğu için Tur 74'ten Tur 110'a dek kırık kaldı; ayrıntı
`docs/YAYIN.md` → "Bugün"):

| Depo | İçerik |
|---|---|
| Windows | `capitalforge.exe`, `steam_api64.dll`, `installscript_win.vdf`, `_CommonRedist/WebView2/MicrosoftEdgeWebview2Setup.exe` |
| macOS | `CapitalForge.app` (evrensel: Apple Silicon ve Intel), içinde `Contents/MacOS/libsteam_api.dylib` |
| Linux | `capitalforge`, `libsteam_api.so` |

Tur 112'den beri her deponun paketi (`steam-depot-<OS>`) içinde tek bir
`steam-depot.tar`: GitHub'ın paketi zip ve zip çalıştırılabilir izni
kaybediyor; izinsiz yüklenen Linux ve macOS oyunu Steam'den açılmazdı.
Yükleme betiği (`tools/steam-build.mjs`) içeriği de denetliyor: tablodaki
dosyalardan biri eksikse ya da oyunun izni yoksa yükleme başlamıyor.

Steamworks'ün kütüphanesi (`steam_api64.dll` / `libsteam_api.so` /
`libsteam_api.dylib`) `steamworks` paketiyle geliyor (Steamworks SDK'sının
Valve'ın dağıtılmasına izin verdiği dosyaları; macOS'unki evrensel); oyun
onu kendi yanında arıyor (Linux'ta rpath `$ORIGIN`, macOS'ta
`@executable_path`, `apps/desktop/src-tauri/build.rs`).

**WebView2 (Windows).** Oyun Edge'in WebView2'siyle çalışıyor; Windows
11'de ve güncel Windows 10'da kurulu. Olmayan makine için depoda
Microsoft'un önyükleyicisi (~2 MB) ve Steam'in kurulum betiği
(`docs/steam/steampipe/installscript_win.vdf`): Steam oyunu ilk açmadan
önce önyükleyiciyi bir kez çalıştırıyor; WebView2 zaten varsa bir şey
yapmadan çıkıyor. Sabit sürümlü WebView2'yi depoya koymak (~180 MB) da bir
yol; gerek görmedim.

**Linux ve Steam Deck.** Linux deposu sistemin WebKitGTK 4.1'ini kullanıyor
(`libwebkit2gtk-4.1-0`; Ubuntu 22.04 ve sonrası). Steam'in Linux çalışma
ortamında (Steam Runtime) WebKitGTK yok, SteamOS'ta kurulu olup olmadığı
denenmedi. Bu yüzden ilk sürümde Linux'u "deneysel" say: Steam Deck'te
kurup aç; açılmazsa iki yol var: WebKitGTK'yi içinde taşıyan AppImage'i
depoya koymak (Tauri zaten üretiyor; `libsteam_api.so` içine girmeli) ya da
Deck'i Windows sürümüyle Proton'a bırakmak (WebView2 Proton'da sorunlu
olabilir). "Steam Deck Verified" için Valve'ın kendi testi var; ondan önce
Deck'te denemek gerekiyor.

Verified ölçüsünden bugün hazır olanlar (Tur 71): varsayılan çözünürlük
Deck'in ekranı (1280 × 800, oyun pencereye uyuyor, taşma yok); okunabilirlik
(Steam `SteamDeck=1` verince metin ilk açılışta "çok büyük", en küçük yazı
13 piksel; Valve'ın alt sınırı 9, önerisi 12); başlatıcı yok, oyun doğrudan
açılıyor. Tur 72'de girdi ölçüleri de: oyunun bütün işleri kumandayla
yapılıyor, ekranda kumandanın düğme ipuçları var (Deck'te A B X Y), yazı
alanında Steam'in ekran klavyesi açılıyor. Kalan: Deck'in kendisinde
denemek.

## Geliştirirken

Steam istemcisi açıkken, Steam'den açmadan denemek için:

```sh
cd apps/desktop/src-tauri
CAPITALFORGE_STEAM_APPID=<uygulama kimliği> cargo run --features steam
```

Kimlik verilmezse Steamworks çalışma dizinindeki `steam_appid.txt`'ye
bakıyor. Bağlanırsa günlükte bir şey yazmıyor; bağlanamazsa "Steam
başarımları kapalı: …" (sayfanın konsolu). Steamworks'te tanımlı olmayan
API adı ~60 sn denenip düşüyor ("Steam başarımı açılamadı (Steamworks'te
tanımlı mı?)"); Steamworks'e girilen adlar tabloyla aynı olmalı.

Başarımı sıfırlamak: Steam istemcisinin konsolunda (`steam://open/console`)
`reset_all_stats <uygulama kimliği>`.

Workshop'u denemek (Tur 73): yayından önce Workshop'u yalnız geliştirici
hesapları görüyor, bu yüzden bir geliştirici hesabıyla:

1. Kendi senaryolarından birini rafta seç, "Workshop'a yükle".
2. Sözleşme uyarısı çıkarsa "Sözleşmeyi aç", kabul et.
3. "Steam'de aç" ile öğenin sayfasına git, abone ol.
4. Pencereye dön: öğe inince rafta "Workshop: <paket>" künyesiyle.
   Kendi paketinle aynı kimlikte olduğu için önce kendi paketini kaldır.
5. Bir lig koşusunu bitirip gönder. Puan Steam'in tablosunda; lig
   panelinde "Steam arkadaşların".

Tabloyu sıfırlamak: Steamworks → Leaderboards → tablonun satırları.

## Malzemeyi yeniden üretmek

```sh
pnpm build
node tools/run-node-script.mjs tools/tanitim/sehir.ts /tmp/sehir
node tools/run-node-script.mjs tools/steam/basarimlar.ts docs/steam
node tools/steam/gorseller.mjs /tmp/sehir docs/steam
node tools/tanitim/kareler.mjs /tmp/sehir docs/tanitim/kareler
node tools/tanitim/vitrin.mjs
node tools/tanitim/video.mjs /tmp/sehir /tmp/video en,tr,de
```

- `basarimlar.ts`: `basarimlar.csv` (API adı, grup, üç dilde ad ve
  açıklama; oyunun kendi sözlüklerinden). Çevrilmemiş ya da boş alan
  varsa duruyor.
- `gorseller.mjs`: başarım simgeleri (grubun rengi, rozetin çizimi,
  kilitli hali gri), mağaza ve kütüphane kapsülleri, logo, simgeler. Şehir
  tanıtım karelerinin şehri (516. gün, yaz başı, açık hava), arayüz gizli;
  logo uygulama simgesi (`tools/app-icon.mjs`) ve Fredoka. Rozet eklenince
  `GLYPHS`'e çizimi girmeli; yoksa araç duruyor.
- `kareler.mjs`: ekran görüntüleri, üç dilde (`docs/tanitim/README.md`).
  `vitrin.mjs` aynı karelerden web'in vitrininin görsellerini yapıyor.
- `sehir.ts` (Tur 112): denge vekili otel ve sağlık vekilleriyle oynuyor;
  516. günde oyuncunun oteli ve hastanesi yoksa, holding zafere varıp
  ikinci şehre açılamazsa ya da hat kurulmazsa araç duruyor.
- `video.mjs` (Tur 112): tanıtım videosunun klipleri ve taslağı
  (`docs/tanitim/README.md` → "Tanıtım videosu"). Sayfanın saati
  Playwright'ın sahte saati: yazılımsal GPU'da bir kare saniyeyi aşsa da
  video akıcı. Üç dil ~1 saat; `--kisa` her klibi bir saniyeye indiriyor.

Yeni rozet: `packages/content/src/achievements.ts`'e rozet,
`packages/content/src/steam.ts`'e yeni bir API adı (test eksik ad
bırakmıyor), `gorseller.mjs`'e çizim; Steamworks'e başarım. Var olan bir
API adını değiştirme.

## Testler

- `apps/web/test/desktop.test.ts` → "Steam başarımları (Tur 70)": tablo
  tam, adlar tekil ve Steamworks'ün biçiminde; açılışta ve her değişiklikte
  bildirim, bilinmeyen rozet atlanıyor; Steam yokken hiçbir şey gitmiyor;
  giden istek düşerse sonraki değişiklikte yeniden; kumanda yazı alanını
  seçince ekran klavyesi alanın yerinde, fiziksel pikselde isteniyor
  (Tur 72), çok satırlı alanda çok satırlı klavye; Steam yokken istenmiyor.
  Workshop ve skor tablosunun köprüleri kabuğun komutlarına, kabuğun
  adlarıyla bağlı (Tur 73); ligin hangi sonucu Steam'e gidiyor; kabuğun
  sekiz Steam komutu kayıtlı.
- `packages/ui/test/packs.test.ts` → "Workshop paketleri (Tur 73)": raf
  abone olunan paketleri gösteriyor, bozuk dosya ve sınırı aşan atlanıyor;
  aynı liste bir şey değiştirmiyor, değişmeyen öğe aynı nesne; aynı
  kimlikte oyuncunun paketi geçiyor ve kaldırınca Workshop sürümü geri
  geliyor; eski liste yenisini ezmiyor; Workshop paketinde kaldırma ve
  yükleme yok, kendi paketinde yükleme yalnız Steam açıkken.
- `cargo test` ve `cargo test --features steam`: kuyruk istatistikler
  inene kadar bekliyor, açılan ad yeniden girmiyor, tanımsız ad sınırda
  düşüyor, yazılamayan başarım aralıkla yeniden yazılıyor; Steam'siz
  derlemede durum "kapalı", ekran klavyesi yok. Tur 73: klasördeki
  paketler sırayla, büyük ve başka dosya atlanıyor; yükleme isteği
  Steamworks'ün sınırlarında; açılan sayfa yalnız Workshop, sözleşme ya da
  öğe; tablo adı yalnız ligin hafta ve gün kimliğinden; net değer tablonun
  puanına kırpılıyor; Steam'siz derlemede Workshop ve tablo yok.
- `apps/web/test/steamDepot.test.ts` (Tur 110): Steamworks kütüphanesi
  Cargo'nun iki klasör düzeninde de bulunuyor (Rust 1.97 ve 1.100),
  Windows ve macOS adıyla, macOS'ta mimarinin klasöründe; birden çok
  derlemede en yenisi; başka paketin klasörü sayılmıyor.
- `apps/web/test/steamPipe.test.ts` (Tur 112): yükleme betiği şablondan
  doğru (uygulama, üç depo kendi klasörüyle, sürüm ve iz, dal; `default`
  reddediliyor; şablonun yer tutucusu kaybolursa duruyor); kimlikler eksik
  ya da tekil değilse yükleme yok; deponun içeriği eksikse ya da oyunun
  çalıştırılabilir izni kaybolmuşsa duruyor; iş akışında yükleme yalnız
  elle ve işaretliyken, sırlar yalnız yükleme adımında, depolar tar'la.
- `apps/web/test/storeText.test.ts` (Tur 110): mağaza sayfasının ve tanıtım
  paketinin sayıları, kategori listesi ve kampanyanın ilk ve son senaryosu
  oyunun içeriğiyle aynı; karakter sayıları doğru, kısa açıklama 300'ün
  altında.
- `tools/desktop-e2e.mjs` → "Steam ve tek pencere": derlenmiş oyunda
  Steam komutları yanıt veriyor (Workshop ve tablo komutları da); ikinci
  kopya açılmıyor, ilk pencere yerinde.
- `tools/playtest.mjs` → "Steam: Workshop ve skor tabloları": masaüstü
  paketi sahte bir kabukla (Steam açık) tarayıcıda. Workshop paketi rafta,
  "Steam'de aç", yükleme ve güncelleme, sözleşme; lig panelinde Steam
  arkadaşları; gönderilen koşunun puanı Steam'in tablosunda, sonuç
  ekranında sırası.
