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

### Lig sunucusu

Kurulumu, dağıtımı, işletmesi ve hesap silme yordamı:
[`packages/lite-league/README.md`](../packages/lite-league/README.md).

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

Sunucuyu güncellemek, şema, sürüm uyumu ve e-postayla hesap silme isteği:
[`packages/lite-league/README.md`](../packages/lite-league/README.md).
