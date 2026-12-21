# CapitalForge Lite — iOS

CapitalForge'un idle mobil sürümü. Felsefe ana oyunla aynı: tedarik zinciri,
rakip, sermaye, holding. Oyun mantığı `Kit/` paketinde, uygulama `App/`
klasöründe (SwiftUI, iOS 17+). Tasarım ve denge: [`docs/LITE-TASARIMI.md`](../docs/LITE-TASARIMI.md).

## iPhone'da çalıştırmak (Mac + Xcode)

1. **Xcode'u kur.** App Store'dan Xcode 26 ya da daha yenisini kur ve bir kez
   açıp ek bileşenlerin kurulmasını bekle. App Store Connect 28 Nisan 2026'dan
   beri yalnızca iOS 26 SDK'sıyla (Xcode 26) derlenen yüklemeyi kabul ediyor;
   CI'ın cihaz derlemesi Xcode 26.3 ile.
2. **Depoyu Mac'e indir.**

   ```sh
   git clone https://github.com/catikur/qwen_game1.git
   cd qwen_game1
   ```

3. **Projeyi oluştur ve aç.**

   ```sh
   ./ios-lite/xcode.sh
   ```

   Betik:
   - XcodeGen yoksa Homebrew ile kuruyor (`brew install xcodegen`);
   - `ios-lite/App/project.yml`'den `CapitalForgeLite.xcodeproj`'u üretiyor;
   - Xcode'da açıyor.

   Homebrew yoksa önce <https://brew.sh> adresindeki tek satırı çalıştır.
4. **İmza.**
   - Xcode'da sol üstte **CapitalForgeLite** projesini seç.
   - **Signing & Capabilities** sekmesinde **Team** ücretli ekip olarak hazır
     geliyor (`DEVELOPMENT_TEAM`). Ücretsiz Apple kimliğiyle denemek için
     "Personal Team" seç.
   - Paket kimliği başka biriyle çakışırsa **Bundle Identifier**'ın sonuna bir ek
     yaz, örneğin `com.catikur.capitalforgelite.atilla`.
5. **iPhone'u bağla.**
   - Kabloyla bağla, telefonda "Bu bilgisayara güven" de.
   - Xcode'un üst çubuğunda hedef olarak iPhone'unu seç.
   - iOS 16 ve sonrasında **Ayarlar → Gizlilik ve Güvenlik → Geliştirici Modu**'nu
     aç (telefon yeniden başlar).
6. **▶︎ (Run).** İlk kurulumda telefon geliştiriciye güvenmeni isteyebilir:
   **Ayarlar → Genel → VPN ve Cihaz Yönetimi → (Apple kimliğin) → Güven**.

Ücretsiz Apple kimliğiyle yapılan imza 7 gün geçerli. Süre dolunca uygulama
açılmaz; Xcode'dan yeniden ▶︎ demek yeter, kayıt telefonda kalır.

**Bildirimler** (isteğe bağlı): oyun bir kez soruyor, ya da başlıktaki dişliden
**Ayarlar → Bildirimler**. Kasa dolunca, meclis toplanınca ve rakip seni geçince
haber veriyor. Hepsi yerel bildirim; sunucu ya da hesap yok.

## App Store'a yükleme (TestFlight)

Ücretli Apple Developer Program üyeliği gerekiyor. Xcode, App Store'daki en
son sürüm olmalı: App Store Connect eski SDK ile derlenen yüklemeyi kabul
etmiyor. CI'daki "cihaz derlemesi (App Store)" işi aynı derlemeyi imzasız
yapıyor; orası yeşilse Mac'te yalnızca imza kalıyor.

**Bir kez:**

1. **Xcode'a giriş:** **Xcode → Settings → Accounts → +** → Apple ID. Listede
   ekibin (Team) "Personal Team" değil, şirket ya da kendi adınla görünmeli.
2. **Team ID:** `project.yml`'de `DEVELOPMENT_TEAM` (`77J92PA5Q9`); proje
   her üretildiğinde ekip hazır geliyor. Ekip değişirse
   [developer.apple.com/account](https://developer.apple.com/account) →
   **Membership details** → **Team ID**.
3. **Paket kimliğini kaydet:** projeyi aç (`./ios-lite/xcode.sh`), bir kez
   iPhone'a ya da "Any iOS Device"a derle. Xcode
   `com.catikur.capitalforgelite` kimliğini hesabına kaydediyor.
4. **App Store Connect kaydı:** [appstoreconnect.apple.com](https://appstoreconnect.apple.com)
   → **Apps → + → New App**:
   - Platform **iOS**;
   - Name **CapitalForge Lite** (alınmışsa başka bir ad; sonra değişebilir);
   - Primary Language **Turkish**;
   - Bundle ID `com.catikur.capitalforgelite`;
   - SKU `capitalforge-lite`;
   - User Access **Full Access**.

**Her yüklemede:**

1. `git pull`, sonra `./ios-lite/xcode.sh`.
2. **CapitalForgeLite** hedefi → **Signing & Capabilities**'ta ekip zaten
   seçili (Automatically manage signing açık). Kırmızı uyarı varsa **Try
   Again**.
3. Üst çubukta hedef: **Any iOS Device (arm64)** (simülatör seçiliyken
   arşiv menüsü gri).
4. **Product → Archive.** Bitince **Organizer** açılıyor.
5. **Distribute App → App Store Connect → Distribute**. Xcode imzayı,
   sertifikayı ve profili kendisi hazırlıyor.
6. App Store Connect → uygulama → **TestFlight**: yükleme 10–30 dakikada
   işleniyor. Şifreleme sorusu çıkmıyor (Info.plist'te yanıtlı).
7. **Internal Testing → +** grup kur, kendini ekle. iPhone'a **TestFlight**
   uygulamasını kur; davetten yükle.

**İlk oyuncular (dış test, Tur 88):**

1. TestFlight → **Test Information**: geri bildirim e-postası
   `info@conforcus.com`, gizlilik politikası adresi, **Beta App Description**
   için tanıtım metni. Yapının **What to Test**'i "ne denensin" notu
   (`store/README.md` → "Test sürümü", üç dil, Tur 113); sürüm notu değil.
2. **External Testing → +** grup kur (ör. "İlk oyuncular"), yapıyı ekle.
   Bir sürümün ilk dış yapısı Beta App Review'dan geçiyor (çoğunlukla bir
   gün); aynı sürümün sonraki yapıları çoğunlukla beklemeden.
3. Oyuncuları e-postayla davet et ya da **Public Link** aç (en çok 10.000
   kişi). Davetli iPhone'a TestFlight'ı kurup bağlantıdan yüklüyor.
4. Lig TestFlight yapısında da çalışıyor: App Attest TestFlight'ı kabul
   ediyor, puan lige gidiyor.
5. Sorunlar iki yoldan geliyor: oyunda **Ayarlar → Sorun bildir** (e-posta
   sürüm, yapı, cihaz ve hesap kimliğinin ilk 8 hanesiyle hazır açılıyor;
   `App/Sources/Report.swift`) ya da TestFlight'ın ekran görüntüsüyle geri
   bildirimi (App Store Connect → TestFlight → **Feedback**). Düzeltilecek
   sorun depoya **Oyuncu bildirimi (Lite)** şablonuyla, kişisel bilgisiz
   (`docs/YAYIN.md` §9, Tur 113).

Aynı yapı numarasıyla (`CFBundleVersion`, `project.yml`) ikinci kez yükleme
reddediliyor; her sürümde artıyor.

**CI'dan tek düğme (Tur 89):** Mac'siz yükleme. **Actions → Lite gönderim →
Run workflow**, mağaza olarak iOS, Android ya da ikisi. `main`'e birleşme bir
şey göndermiyor. Sırlar yoksa iOS adımı "atlandı" deyip yeşil bitiyor.

1. Bir kez, App Store Connect → **Users and Access → Integrations → App Store
   Connect API → Team Keys → Generate API Key**: ad "CapitalForge CI",
   erişim **Admin** (Xcode'un bulut imzası dağıtım sertifikasını ve profili
   kendisi hazırlıyor). `.p8` dosyasını indir; yalnız bir kez iniyor.
2. Bir kez, depoya üç sır (**Settings → Secrets and variables → Actions →
   Repository secrets**):
   - `APP_STORE_CONNECT_KEY_ID`: anahtarın Key ID'si;
   - `APP_STORE_CONNECT_ISSUER_ID`: sayfanın üstündeki Issuer ID;
   - `APP_STORE_CONNECT_KEY_P8`: `.p8` dosyasının tamamı (BEGIN ve END
     satırlarıyla).
3. Her gönderimde iş arşivliyor, otomatik imzalıyor ve App Store Connect'e
   yüklüyor (`ci/ExportOptions.plist`). Güvenlik: her sır yalnız onu
   kullanan adımda; XcodeGen sabit bir commit'ten kaynaktan derleniyor
   (`ci/xcodegen.sh`'de `TAG` ve `COMMIT`; yükseltirken ikisi birlikte, yeni
   etiketin commit'iyle). Sıfırdan gelen Mac'te otomatik imza her koşuda
   yeni bir Apple Development sertifikası açabiliyor: iş arşivden önce
   listeyi alıyor, iş bitince yalnız bu arada API'nin açtıklarını
   ("Created via API") iptal ediyor (`ci/asc-certs.mjs`). Mac'indeki ve
   Distribution sertifikalarına dokunmuyor. Yapı numarası `project.yml`'deki
   sayı ve koşu sayısı ("7.12"); depoya yazılmıyor, sonraki sürümün elle
   yüklenen yapısı ("8") yine büyük. Yapı 10–30 dakikada TestFlight'ta;
   dış test grubuna ekleme elle ya da grubun otomatik dağıtımıyla.

**Mağazaya göndermeden önce** (TestFlight için gerekmiyor):
- **App Privacy** soruları (`Resources/PrivacyInfo.xcprivacy` ve Play'in veri
  güvenliğiyle aynı; tablo `store/README.md`'de):
  - toplanan veri: **User ID** (rastgele hesap kimliği), **Other User Content**
    (şirket ve özel lig adları) ve **Gameplay Content** (kayıt, haftalık puan);
  - üçü de **App Functionality**, **Linked to user: Yes**, **Tracking: No**;
  - başka veri yok, reklam yok.
- **Privacy Policy URL** (zorunlu).
- Ekran görüntüleri: 6,9" iPhone ve 13" iPad, üç dilde başlıklı: Actions →
  **Lite mağaza görselleri** (`store/README.md`).
- Sürüm notu: `store/README.md` → Sürüm notları (üç dil).
- Kategori (Games → Simulation), yaş derecelendirmesi, açıklama.

**Sık takılanlar:**
- *"No profiles for 'com.catikur.capitalforgelite'"*: Xcode'da ücretli ekibin
  hesabı açık değil (Settings → Accounts). Giriş yap, **Try Again**.
- *"Bundle identifier is not available"*: kimlik başka bir hesapta kayıtlı;
  `project.yml`'de `PRODUCT_BUNDLE_IDENTIFIER`'ı değiştir.
- *Organizer'da arşiv yok*: hedef simülatördü; **Any iOS Device** seç, yeniden
  **Archive**.

## Geliştirme

| Ne | Komut | Nerede |
|---|---|---|
| Oyun modeli testleri (Swift) | `cd ios-lite/Kit && swift test` | Mac |
| Uygulamayı simülatörde açmak | `./ios-lite/xcode.sh`, sonra bir iPhone ya da iPad simülatörü seç ve ▶︎ | Mac |
| Denge raporu (TypeScript modeli) | `pnpm lite:balance` | her yerde |
| Swift'e altın değerleri yeniden yazmak | `pnpm lite:fixtures` | her yerde |
| Uygulama simgesini yeniden üretmek | `node ios-lite/App/tools/make-icon.mjs` (Playwright gerekir) | her yerde |

Denge `packages/lite-model` içinde TypeScript'te ayarlanıyor; Swift modeli
(`Kit/Sources/CapitalForgeLiteKit/Model.swift`) aynı formüllerin çevirisi.

- Bir sayıyı değiştirdiysen **iki dosyada da** değiştir:
  - `packages/lite-model/src/content.ts`;
  - `ios-lite/Kit/Sources/CapitalForgeLiteKit/Content.swift`.
- Ardından `pnpm lite:fixtures` çalıştır.
- Eşitlik testleri (`FixtureTests`) iki model ayrışırsa kırmızı yanıyor.

CI (`.github/workflows/ios-lite.yml`) her değişiklikte macOS'ta şunları yapıyor:
- `swift test`;
- uygulamayı simülatör için derliyor;
- senaryo ekran görüntülerini `ios-lite-shots` dalına yazıyor.

Simülatörde senaryo açmak için uygulamayı
`-liteScenario start|early|mid|late|council|ipo|listed|city2|islands|skyline|desert|snow` argümanıyla başlat.
Xcode'da: **Product → Scheme → Edit Scheme → Run → Arguments**.

- Senaryo modunda kayıt okunmuyor ve yazılmıyor, ses kapalı, oyun saati donuk.
- Ek argümanlar:
  - `-liteOffline <sn>`: "yokken kazandın" penceresi;
  - `-liteSettings`: Ayarlar açık;
  - `-liteScroll market`: liste borsa kartına kaymış;
  - `-liteLandscape`: iPad yatay açılıyor;
  - `-liteIsland <1-3>`: şehir o adanın sayfasında (L7);
  - `-liteMap`: holding haritası açık;
  - `-liteLeague`: lig örnek veriyle (ağ yok), `-liteLeagueSheet` lig penceresi
    açık, `-liteLeaguePrivate` özel ligler, `-liteLeagueStars` yıldız tablosu sekmesi;
  - `-liteDeal order|vip|investor`: şehirde fırsat balonu; `-liteDealCaught`
    yakalanmış hali (uçuş donuk).

Uygulama iPad'de de çalışıyor (L6): yatayda solda şehir, sağda kartlar;
dikeyde üstte şehir, altta iki sütun kart. Split View'in dar penceresinde
telefon düzenine dönüyor. Klavyede 1/2/3 toplu alım, K kampanya.

## Online lig (L8)

İki parça:
- **Haftalık lig ve özel ligler:** kendi sunucumuz (`packages/lite-league`,
  Cloudflare Workers + D1).
- **Genel tablo:** Game Center.

Lig sunucusu kurulu ve uygulama ona bağlı. Game Center L9a'dan beri açık
(`LiteGameCenter: true` ve yetkisi `App/project.yml`'de); genel tablonun App
Store Connect'te bir kez kurulması gerekiyor (aşağıda, "Game Center").

### Lig sunucusu (Cloudflare, ücretsiz katman)

**Kurulu:** Worker `https://capitalforge-lite-league.catikur.workers.dev`
(D1 bağlaması `DB`, pazartesi cron'u açık), veritabanı `capitalforge-lite-league`
(D1, Doğu Avrupa; kimlik `wrangler.toml`'de). Uygulama bu adrese bağlı
(`project.yml` → `LiteLeagueURL`). Her PR'da ve `main`'de "Canlı sunucu
denetimi" işi hesap açıyor, ligi okuyor ve hesabı siliyor. Sunucu eski
sürümdeyse uyarı veriyor. Tur 71'den beri sunucunun simülasyon izini
(`/v1/seed/sim`) de depodakiyle karşılaştırıyor: `main`'de fark varsa iş
kırmızı. O zaman aşağıdaki A'nın 1. ve 3. adımı ya da B'nin 3. adımı.

Kod değişince sunucuyu güncellemek için aşağıdaki A ya da B.

**A · Panelden yapıştır (API anahtarı gerekmez):**

1. `pnpm lite:league-bundle` →
   `packages/lite-league/dist/capitalforge-lite-league.js` (tek dosya).
2. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages →
   Create → Start with Hello World!**:
   - ad: `capitalforge-lite-league`;
   - **Deploy**.
3. **Edit code**: içindekini sil, dosyanın tamamını yapıştır, **Deploy**.
4. Worker'ın **Settings → Bindings → Add → D1 database**:
   - değişken adı `DB`;
   - veritabanı `capitalforge-lite-league`;
   - **Add binding**.
5. İsteğe bağlı: **Settings → Trigger events → Add → Cron**, `5 0 * * 1`
   (pazartesi bölüm değişimi; yapılmazsa ilk istekte yapılıyor).
6. Worker'ın adresi (`https://capitalforge-lite-league.<alt-alan>.workers.dev`)
   `ios-lite/App/project.yml`'de `LiteLeagueURL`'ye yazılıyor.

Kod değiştikçe 1 ve 3 tekrarlanıyor.

**B · CI'den dağıtım (elle başlatılan, isteğe bağlı her `main` değişikliğinde):**

1. **My Profile → API Tokens → Create Token** aç:
   - **Edit Cloudflare Workers** şablonunu seç;
   - **Account → D1 → Edit** iznini ekle.
2. Depoya iki sır ekle (**Settings → Secrets and variables → Actions →
   Secrets → Repository secrets → New repository secret**; Variables sekmesi
   ya da bir Environment değil, iş akışı oradakileri görmüyor):
   - `CLOUDFLARE_API_TOKEN`: 1. adımdaki anahtar;
   - `CLOUDFLARE_ACCOUNT_ID`: Workers & Pages sayfasının sağındaki **Account ID**.
3. **Actions → Lite lig sunucusu → Run workflow**. İş, var olan veritabanını adından
   buluyor.
4. İsteğe bağlı: `main`'e her birleşmede dağıtım için depo değişkeni
   `LITE_LEAGUE_AUTODEPLOY` = `true` (**Settings → Secrets and variables →
   Actions → Variables**). Varsayılan kapalı: canlıya geçiş senin kararın
   (Tur 51, Codex #80). Sırlar olsa da değişken yoksa birleşme yalnız denetimi
   koşturuyor, dağıtmıyor.

### İşletme: sunucunun gözü (Tur 87)

**Günlük denetim.** "Lite lig sunucusu" iş akışı her gün 06:17 UTC'de canlı
sunucuya yalnız okuyarak bakıyor (Tur 86): sağlık, simülasyonun ve Lite
modelinin izi, Tur 87'den beri haftalık geçiş ve dünün beklenmedik hataları.
Kırmızıysa GitHub iş akışının hatasını e-postayla bildiriyor. Sağlık ucu
(`GET /v1/health`) herkese açık:

- `rollover`: son haftalık geçişin haftası. Pazartesi 00:05 UTC'nin cron'u
  geçen haftayı kapatıyor, cron kaçarsa hesaplı ilk istek. Haftanın ilk
  saatinden sonra geçen hafta değilse denetim kırmızı.
- `errors`: beklenmedik hataların (HTTP 500) sayısı, `{yesterday, today}`
  (UTC). Günlük denetimde dünkü her hata kırmızı; birleşmede ve elle koşuda
  uyarı. `null`: hata tablosu yok, şema uygulanmamış.

**Hata sayacı.** Sunucu beklenmedik hatayı D1'deki `server_errors`
tablosunda sayıyor (`packages/lite-league/src/watch.ts`): gün, uç ve hata
türü. Kişisel veri yok: uçların değişken parçaları (lig kodu, hafta, koşu
kodu) `:x`; hata metninden tırnak içi, kimlik ve jeton gibi uzun dizgiler ve
sayılar ayıklanıyor. IP, ad, hesap kimliği yazılmıyor; gizlilik metni bu
yüzden değişmedi. 30 günden eski satırlar haftalık temizlikte siliniyor.
Cloudflare'ın Workers Logs'u kapalı (kullanıcının kararı, Tur 87):
Cloudflare'ın satırlara kendi istek bilgilerini ekleyip eklemediği
belgelerinde açık değil.
Hatanın ayrıntısı (yığın) yalnız canlı izlemede: panelde Worker'ın **Logs →
Real-time logs** sekmesi ya da `npx wrangler tail capitalforge-lite-league`.

Workers Logs'u açmak istersen `packages/lite-league/wrangler.toml`'e:

```toml
[observability]
enabled = true

[observability.logs]
invocation_logs = false
```

Kayıtlar 7 gün tutuluyor (Workers Paid'in payında). Açarsan gizlilik
sayfasına (`apps/lite-web/public/privacy.html`, üç dil) bir cümle ekle.

**Denetim kırmızıysa.**

1. **Geçiş gecikti:** Worker'ın **Settings → Trigger events**'inde
   `5 0 * * 1` var mı bak, yoksa ekle. Oyuncunun ilk isteği geçişi zaten
   yapıyor; kırmızı, cron'un çalışmadığını ve o günden beri kimsenin
   gelmediğini söylüyor.
2. **Dün hata oldu:** D1 konsolunda `packages/lite-league/ops.sql`'in
   "Sunucu hataları" sorgusu hangi uçta, hangi türde, kaç kez olduğunu
   gösteriyor. Tek seferlik `D1_ERROR: Network connection lost` gibi geçici
   bir hata kendiliğinden geçer. Aynı uç her gün hata veriyorsa ayrıntısı
   canlı izlemede; düzeltmesi kodda.
3. **Sağlık ucu okunamadı:** sunucu düşmüş. Cloudflare'ın durum sayfasına ve
   Worker'ın panelindeki hata oranına bak.

**İşletmecinin sorguları.** `packages/lite-league/ops.sql`: sunucu hataları,
haftalık geçişler, platforma göre hesaplar, yeni hesaplar, bu haftanın ligi
ve en yüksek puanları, reddedilen gönderimler, Tohum Ligi, son kurulan
ligler, ad arama. Her ifade tek satırda: konsola birini yapıştır, çalıştır.
Okuma bölümündekiler hiçbir şeyi değiştirmiyor. Sorgular
`test/ops.test.ts`'te bugünkü şemada deneniyor; şema değişince onlar da.

**Uygunsuz ad.** Süzgeç (`packages/lite-league/src/names.ts`) her adı
kayıtta denetliyor; kaçan olursa (bildirim info@conforcus.com'a ya da
tabloda görülür):

1. `ops.sql`'in arama sorgusuyla satırı bul (oyuncu adı, Tohum Ligi şirket
   adı ya da son kurulan ligler).
2. Düzeltme bölümündeki ifadeyle düzelt, yer tutucuya bulduğun kimliği ya da
   kodu yaz. Oyuncu adı "Oyuncu" ve kimliğin ilk dört hanesi, lig adı "Lig"
   ve kodu oluyor; ikisi de süzgeçten geçiyor, oyuncu ve lig yerinde
   kalıyor. Tohum Ligi'nde koşunun satırı siliniyor (koşu kodu adı da
   taşıyor).
3. Sözcüğü süzgece ekle (`BLOCKED_WORDS` ya da `BLOCKED_ROOTS`, testi
   `test/app.test.ts`), sunucuyu dağıt. Aynı ad bir daha giremiyor.

Ağır durumda hesap, e-postayla silme isteğindeki gibi siliniyor (aşağıda,
"E-postayla hesap silme isteği", 2. adım).

### Game Center (ücretli Apple Developer üyeliği)

1. [developer.apple.com/programs](https://developer.apple.com/programs/enroll/)
   adresinden Apple Developer Program'a katıl (yılda 99 $).
2. Xcode'da **Signing & Capabilities → Team** olarak ücretli takımı seç.
3. [App Store Connect](https://appstoreconnect.apple.com)'te uygulamayı oluştur:
   **Apps → + → New App**, Bundle ID `com.catikur.capitalforgelite`.
4. Uygulamanın sayfasında **Services → Game Center → Leaderboards → +** ile bir
   tablo ekle:
   - tür: **Classic**;
   - **Leaderboard ID**: `cf.lite.stars`;
   - ad: "Holding Yıldızı";
   - puan biçimi: Integer;
   - sıralama: High to Low.
5. Uygulamada Game Center yetkisi (entitlement) ve `LiteGameCenter: true`
   açık (`App/project.yml`). Bu sürümden sonra şehir satıldıkça yıldız genel tabloya yazılıyor;
   lig penceresinde "Game Center genel tablosu" düğmesi çıkıyor.

### Hile payı

- Sunucu her gönderimi kendi saatiyle kaydediyor; telefonun saatini ileri
  almak işe yaramıyor.
- Aynı TS modeliyle (`packages/lite-model/src/league.ts`) iki şeyi denetliyor:
  - bildirilen seviyelerin maliyeti şehirde kazanılanla uyumlu mu;
  - puan artışı o seviyelerle en iyi koşullarda kazanılabilecek olanı aşıyor
    mu.
- **App Attest** (Apple): puan yalnızca gerçek uygulamadan, gerçek bir Apple
  cihazından kabul ediliyor.
  - Cihaz başına bir kez: uygulama anahtar üretiyor, sunucunun tek seferlik
    challenge'ıyla Apple'a kanıtlatıyor; sunucu sertifika zincirini Apple'ın
    App Attest köküne, uygulama kimliğini (`77J92PA5Q9.com.catikur.capitalforgelite`)
    ve anahtarı doğruluyor (`packages/lite-league/src/attest.ts`).
  - Her gönderimde: isteğin tam gövdesi üstüne imza ve artan sayaç. Gövdeyi
    değiştirmek ya da eski bir isteği yeniden göndermek işe yaramıyor.
  - Bir anahtar tek hesaba bağlı; yeni kurulumda yeni anahtar eskisinin yerini
    alıyor.
  - Anahtar üretilir üretilmez saklanıyor (Apple'ın kuralı). Apple'a ya da
    sunucuya ulaşılamazsa sonraki turda aynı anahtar ve aynı challenge ile
    yeniden deneniyor (challenge 30 dakika geçerli); sunucu kanıtı reddederse
    anahtar atılıyor.
  - Simülatörde App Attest yok: orada puan gönderilmiyor (lig penceresinde not).
  - Geliştirme (Xcode) ve dağıtım (TestFlight, App Store) anahtarlarının ikisi
    de kabul; uygulama kategorisi (TestFlight, App Store, geliştirme) dışındaki
    imzalar (ad hoc, kurumsal) reddediliyor.
- Reddedilen gönderimler ve doğrulama hataları `rejects` tablosunda duruyor
  (`attest:…`, `assertion:…`).
- **Adlar** herkese görünüyor: şirket ve lig adlarında küfür süzgeci var
  (Türkçe ve İngilizce, rakamlı yazım dahil; `offensiveName`). Reddedilen ad
  için uygulama "Bu ad kullanılamıyor" diyor.

## Web ve cihazlar arası (L10)

Aynı oyunun web sürümü `apps/lite-web` (tasarım: `docs/LITE-TASARIMI.md` §15).
GitHub Pages'te <https://catikur.github.io/qwen_game1/lite/>; aynı lig sunucusu,
aynı haftalık lig ve özel ligler.

- **Hile payı (web, Android):** cihaz kanıtı yok. Oyun sunucuda: istemci
  hamlelerini günlük olarak gönderiyor, sunucu aynı modeli oynatıyor; süre
  sunucunun saatinden. İleri alınan saat ve elle şişirilen kasa geri alınıyor.
- **iPhone ve iPad:** her gönderimde kaydını da App Attest onayıyla yüklüyor
  (`POST /v1/save`). Öne gelince başka cihaz ilerlemişse o duruma geçiyor.
- **Başka cihazda oyna:** Lig → "Başka cihazda oyna" → **Kod al**. Öbür cihazda
  aynı kart → kodu gir → **Buraya al**. Kod 10 dakika geçerli, bir kez
  kullanılıyor; iki cihaz da aynı hesapla oynamayı sürdürüyor.
- **Yıldız tablosu:** Lig → **Yıldız**: bütün platformların holding yıldızı
  (dünya ilk 50 ve özel lig arkadaşları). Game Center yalnızca Apple'da.

| Ne | Komut |
|---|---|
| Web sürümünü yerelde açmak | `pnpm lite:league-local` (yerel lig, 8788) ve `VITE_LEAGUE_URL=http://127.0.0.1:8788 pnpm lite:web` |
| Web paketi | `pnpm lite:web-build` → `apps/lite-web/dist` |
| Uçtan uca test ve kareler | `pnpm lite:web-e2e` (Playwright; kareler `apps/lite-web/shots`) |

Senaryo kareleri: adrese `?scenario=<ad>` (iOS ile aynı adlar); ek
parametreler `lang=tr|en`, `theme=day|night`, `sheet=settings|league|map`,
`league` (örnek lig), `private`, `stars`, `deal=order|vip|investor`, `caught`,
`offline=<sn>`, `island=<n>`, `scroll=market|holding|league`.

**Sunucuyu güncellerken (L10):** yeni tablolar (`tokens`, `saves`, `profiles`,
`links`) `schema.sql`'de; uzak veritabanına bir kez uygulanmalı (CI'nin
dağıtım işi ya da D1 konsolunda `d1-console.sql`, aşağıda). `TURNSTILE_SECRET`
sırrını şimdilik **tanımlama**: sunucu tarafı hazır ama web ve Android
istemcisinde doğrulama kutusu henüz yok; sır tanımlanırsa yeni web ve Android
hesapları açılamaz (bot sorunu çıkarsa istemci tarafı eklenecek).

**Sunucuyu güncellerken (Tur 51–53, ana oyunun Tohum Ligi):** GitHub
Pages'teki CapitalForge de lig tablosunu bu sunucudan okuyor (`src/seed.ts`).
Canlı sunucu bu sürüme gelene kadar oyun kendi yerel tablosuyla açılıyor; bir
şey bozulmuyor. Tur 52'den beri sunucu her koşuyu gönderimde yeniden
oynatıyor: tabloya yalnız doğrulanmış skor giriyor.

Açmak için (sıra önemli):

1. **Workers Paid** (aylık 5 $): Cloudflare panelinde **Workers & Pages →
   Plans**. Tekrar koşu başına ~1,5–2 sn CPU harcıyor; ücretsiz katmanın
   istek başına sınırı 10 ms. Ücretsiz katmanda gönderimler CPU sınırına
   takılır (oyun bunu geçici hata sayıp koşuyu bekletiyor); Lite etkilenmiyor.
   Ücretli planın varsayılan sınırı (istek başına 30 sn) yetiyor, ayar gerekmiyor.
2. Şema. **Storage & Databases → D1 → capitalforge-lite-league →
   Console**: `packages/lite-league/d1-console.sql`'in satırlarını yapıştır,
   çalıştır. `schema.sql`'i olduğu gibi yapıştırma: açıklamalarındaki `;` ve
   kesme işaretleri ("Lite'ın") konsolun ifadeleri ayırmasını bozuyor, şema
   hata veriyor. Konsol dosyası aynı ifadeler, açıklamasız ve her ifade tek
   satırda. Toplu yapıştırma hata verirse satır satır. Her tablo `IF NOT
   EXISTS`: var olanlar ve içlerindeki veri (Lite'ın oyuncuları, kayıtları)
   değişmiyor, tekrar çalıştırmak zarar vermiyor. Doğrulanmış koşular
   `seed_verified`'da. Kontrol: `SELECT name FROM sqlite_master WHERE type =
   'table' AND name LIKE 'seed_%' ORDER BY name;` beş tablo
   (`seed_gaps`, `seed_league_members`, `seed_leagues`, `seed_limits`,
   `seed_verified`).
3. Kod. `pnpm lite:league-bundle` → paketi paneldeki Worker kodunun yerine
   yapıştır, **Deploy** (A'nın 1. ve 3. adımı). Paket ana oyunun motorunu da
   taşıyor (~700 KB, sıkıştırılmış ~185 KB; ücretli sınır 10 MB). Yeni kod
   sağlık ucunda hemen `"seed":1`, `"verify":1` ve `"daily":1` diyor ve oyun sunucu
   tablosuna geçiyor; tablolar yoksa istekleri düşerdi (Codex #80). Oyun
   `"verify":1` demeyen sunucuyu (Tur 51'inki) kullanmıyor: o koşuyu
   doğrulamadan eski tabloya yazıyor, yeni kod gelince görünmez olurdu
   (Codex #81).
4. Denetim: `/v1/health` cevabında `"seed":1`, `"verify":1` ve (Tur 53'ten
   beri) `"daily":1`. Pages'teki oyun sonraki açılışta lig sunucusunun
   tablosuna geçiyor.
5. Yalnız Tur 51 canlıya gittiyse (gitmedi): yeni Worker çalışırken konsolda
   `DROP TABLE IF EXISTS seed_runs;`. O tabloda sunucunun doğrulamadığı
   koşular var; yeni kod onu okumuyor. Şema Worker'dan önce uygulandığı için
   2. adımda silinmiyor: eski Worker yeni kod gelene kadar onunla çalışsın
   (Codex #81).

**Tur 53 (haftanın kuralı ve günün koşusu):** şema değişmedi, günün
koşuları da `seed_verified`'da. Yalnız 3. adım (kod). Oyun `"daily":1`
demeyen sunucuyu (Tur 52'ninki: günün koşusunun ucu ve haftanın kuralı yok)
eski sayıp yerel tabloyla açılıyor; yeni kod gelince sunucuya dönüyor.

**Tur 55 (davetli ligler ve arkadaş tablosu):** iki yeni tablo
(`seed_leagues`, `seed_league_members`, `schema.sql`'in son bölümü). Sıra yine
şema, kod:

1. D1 konsolunda `d1-console.sql` (yukarıdaki 2. adım), ya da yalnız bu üç
   satır (her tablo `IF NOT EXISTS`, var olanlar değişmiyor):

   ```sql
   CREATE TABLE IF NOT EXISTS seed_leagues (code TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS seed_league_members (code TEXT NOT NULL, player_id TEXT NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY (code, player_id));
   CREATE INDEX IF NOT EXISTS seed_league_members_by_player ON seed_league_members (player_id);
   ```

2. Kod: 3. adım (paketi yapıştır, Deploy).
3. Denetim: `/v1/health` cevabında `"friends":1`.

Kod şemadan önce giderse bir şey bozulmuyor: sağlık ucu `"friends":0` diyor,
oyun arkadaş liglerini göstermiyor, genel tablo ve Lite eskisi gibi; hesap
silme ve haftalık temizlik yeni tabloları yoksa atlıyor.

**Tur 82 (sunucunun sözleşmesi):** şema değişmedi; yalnız kod (3. adım ya da
Actions → Lite lig sunucusu → Run workflow). Yeni kod:

- `/v1/health`'te `"lite":"<sürüm>.<iz>"` (Lite modelinin izi). Modele bağlı
  uçlar (`/v1/sync`, `/v1/save`, `/v1/reports`, `/v1/link/claim`) istemcinin
  izini karşılaştırıyor; farklıysa 409 `model`. İzini söylemeyen eski istemci
  sürüm 1 sayılıyor. Modele dokunan değişiklikte sıra: `docs/YAYIN.md` §4.
- App Attest: hesabın en yeni dört cihaz anahtarı geçerli (kodla aynı hesabı
  paylaşan iki iPhone birbirininkini düşürmüyor).
- `POST /v1/players`: IP başına saatte 10 hesap (ana oyunun kayıt ucu gibi)
  ve yalnız oyunun kökenleri. Paylaşılan ağda (okul, operatör NAT'ı) 11.
  hesap sonraki saate kalıyor; web ve Android oyunu cihazda sürdürüp sonra
  açıyor, ilk gün sunucuda yine sayılıyor.
- Haftalık temizlik 180 gündür girilmeyen adsız Lite hesaplarını siliyor
  (`profiles.at`; ana oyunun anonim hesapları hariç).

**E-postayla hesap silme isteği** (uygulamaya erişemeyen oyuncu; Play'in web
bağlantısı kuralı, sayfası `apps/lite-web/public/delete-account.html`).
Conforcus elle yürütüyor, en geç 30 günde yanıt. Sahipliğin kanıtı hesap
kimliğinin ilk 8 hanesi: uygulama onu Lig penceresinde, hesabın satırında
gösteriyor. Şirket adı herkese açık, tek başına kanıt değil (Codex #112).
Kimlik herkese açık bir yerde göründüyse (issue, forum, ekran görüntüsü) kanıt sayılmaz:
silmeden önce oyuncudan uygulamanın gösterdiği tam kimliği ya da silmenin
uygulamadan yapılmasını iste (Cursor #145). Kimlik bu yüzden depoya,
oyuncu bildirimine de yazılmıyor.

1. D1 konsolunda (**Storage & Databases → D1 → capitalforge-lite-league →
   Console**) hesabı e-postadaki kimlikle bul:

   ```sql
   SELECT p.id, p.name, p.created_at, f.platform, f.at FROM players p LEFT JOIN profiles f ON f.player_id = p.id WHERE p.id LIKE '1a2b3c4d%';
   ```

   Tek satır gelmeli; ad (varsa) ve cihaz (`platform`) e-postayla uyuşmalı.
   Kimlik yoksa, satır gelmiyorsa ya da uyuşmuyorsa silme: kimliğin Lig
   penceresinde nerede göründüğünü yazıp yeniden iste. Kimliği bulamayan
   oyuncuya: hesap başka cihaza taşındıysa oradan silebilir; adsız hesap
   180 gün sonra kendiliğinden siliniyor.
2. Sil (yalnız oyuncu satırı):

   ```sql
   DELETE FROM players WHERE id = 'kimlik';
   ```

   Hesap hemen kapanıyor: anahtarı geçmiyor, hiçbir tabloda görünmüyor.
   Öbür satırları (kayıt, puanlar, lig üyelikleri, anahtarlar) pazartesi
   cron'unun haftalık temizliği siliyor; kurduğu dolu ligin kuruculuğu en
   eski üyeye geçiyor. Bu yordam `test/contract.test.ts`'te deneniyor.
3. Oyuncuya yanıt ver. Silinen veri D1'in geri yükleme geçmişinde (Time
   Travel) 30 gün daha duruyor; gizlilik metni ve silme sayfası bunu söylüyor.

**Şema değişince:** `schema.sql`'i düzenle, sonra `pnpm lite:d1-sql` konsol
dosyasını yeniden üretiyor. `test/consoleSql.test.ts` ikisinin eşit olduğunu,
konsol dosyasının açıklamasız ve ASCII olduğunu, satır satır (iki kez de)
çalıştırılınca şemanın aynısını kurduğunu ve Lite'ın eski veritabanındaki
veriye dokunmadığını denetliyor.

**Canlı durum (2026-10-23):** şema uygulandı. Veritabanından okundu (yalnız
`SELECT`): beş `seed_*` tablosu ve üç dizin şemayla birebir, Lite'ın
tabloları ve verisi yerinde (3 oyuncu, kayıt, haftalık puanlar). Worker kodu
aynı gün dağıtıldı.

**Tur 56 (lojistik: nakliye terminali ve taşıma sözleşmeleri):** şema
değişmedi, simülasyon değişti (yeni bina, taşıma ücreti). Yalnız 3. adım
(kod): `pnpm lite:league-bundle`, paketi yapıştır, Deploy. Sağlık ucu
değişmiyor. Paket yapıştırılana kadar Tur 56'dan sonra oynanan koşular
"sunucu bu sürümü henüz tanımıyor" diye bekliyor (aşağıda), Lite etkilenmiyor.

**Tur 57 (enerji: santraller, şebeke fiyatı, enerji krizi):** şema
değişmedi, simülasyon değişti (iki santral, enerji faturası, yeni kriz,
yakıt sabitleme komutu). Yine yalnız 3. adım: `pnpm lite:league-bundle`,
paketi yapıştır, Deploy. Sağlık ucu değişmiyor, Lite etkilenmiyor.

**Tur 58 (gayrimenkul: proje, kira, kentsel dönüşüm):** şema değişmedi,
simülasyon değişti (iki proje, kira ve doluluk, dönüşüm hakkı, iki yeni
komut). Yine yalnız 3. adım: `pnpm lite:league-bundle`, paketi yapıştır,
Deploy. Sağlık ucu değişmiyor, Lite etkilenmiyor.

**Tur 59 (Rakipler 2.0: hafıza, husumet ve ittifak):** şema değişmedi,
simülasyon değişti (ilişki puanı, rakiplerin tepkileri, uzlaşma komutu).
Yine yalnız 3. adım: `pnpm lite:league-bundle`, paketi yapıştır, Deploy.
Sağlık ucu değişmiyor, Lite etkilenmiyor.

**Tur 60 (senaryo paketi II):** şema değişmedi, simülasyon değişti (kinli
rakip taşıma teklifi getirmiyor; senaryolar ligde yok). Yine yalnız 3.
adım: `pnpm lite:league-bundle`, paketi yapıştır, Deploy. Sağlık ucu
değişmiyor, Lite etkilenmiyor.

**Tur 61 (değerlendirme: şirketin yolu):** şema da simülasyon da değişmedi.
Kârın kaynağını sayan defter yalnız okuyor; lig izi Tur 60'la aynı
(`a5ded51fb01e62a5`). Worker'a dokunmak gerekmiyor: Tur 56–60 için yapılacak
tek dağıtım Tur 61'i de kapsıyor. Lite etkilenmiyor.

**Tur 62–70:** şema da simülasyon da değişmedi (iz Tur 60'tan beri
`a5ded51fb01e62a5`). Tur 66 masaüstü sürümünün kökenlerini ekledi
(`tauri://localhost`, `http(s)://tauri.localhost`): masaüstü oyun lige ancak
Worker güncellenince bağlanıyor.

**Tur 71 (canlı denetimde simülasyon sürümü):** şema ve simülasyon
değişmedi. Yeni uç `GET /v1/seed/sim`, sunucunun simülasyon izi (IP başına
saatte 30; iz soğuk kopyada ~0,5 sn CPU). "Canlı
sunucu denetimi" artık dağıtımdan sonra koşuyor ve bu izi depodakiyle
karşılaştırıyor: `main`'de fark ya da ucu olmayan eski sunucu iş akışını
kırmızıya çeviriyor, PR'da uyarı. Tur 56–70 boyunca canlı sunucu Tur 55'te
kaldı ve denetim fark etmedi; bu yüzden. B'nin dağıtım işi de düzeldi:
wrangler'dan önce bağımlılıklar kuruluyor. Çekirdek içeriği paket adıyla
alıyor, kurulumsuz paketleme onu çözemiyordu; B bugüne kadar hiç dağıtmadı.
Tur 56–71 için tek dağıtım yetiyor.

**Tur 92 (turizm: otel ve ziyaretçi):** D1 şeması değişmedi (oyunun kayıt
şeması v10, sunucuyu ilgilendirmiyor), simülasyon değişti: iki otel, yeni
kategori, lig parmak izinde turizm yoklaması. Yalnız 3. adım (ya da B'nin
**Run workflow**'u). Dağıtılmazsa eski sunucu oteli tanımıyor: otelli koşu
"sunucu bu sürümü henüz tanımıyor" diye bekliyor, canlı denetim kırmızı.
Lite etkilenmiyor.

**Tur 93 (turistin şehri):** şemalar değişmedi, simülasyon değişti
(misafirin harcaması, turizmin takvimi, rakip oteli, meclisin konaklama
önergesi; parmak izinde yoklaması). Yalnız 3. adım. Lite etkilenmiyor.

**Sürüm uyumu.** Sunucu koşuyu yalnız kendi simülasyon sürümüyle
yargılayabiliyor. Pages'teki oyun her `main` birleşmesinde kendiliğinden
güncelleniyor, Worker elle. Oyunun simülasyonunu değiştiren bir birleşmeden
sonra (çekirdek ya da içerik; "Lite lig sunucusu" iş akışı bu dosyalarda
koşuyor) 3. adımı tekrarla. O zamana kadar yeni koşular "sunucu bu sürümü
henüz tanımıyor" diye bekliyor, dağıtılınca kendiliğinden gidiyor.

B kuruluysa 2. ve 3. adımı **Run workflow** ile CI yapıyor; `main`'e
birleşmek kendiliğinden dağıtmıyor (B'nin 4. adımındaki değişken açılmadıkça).
Unutulursa canlı denetim söylüyor (Tur 71): simülasyonu değiştiren
birleşmeden sonra "Lite lig sunucusu" iş akışı kırmızı.

