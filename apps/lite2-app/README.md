# CapitalForge Lite · iPhone ve Android paketi (Lite 2)

`apps/lite2-web`'in aynısı, Capacitor kabuğunda: oyun, arayüz ve üç dil tek
kod (docs/LITE-2-TASARIMI.md §3.2). Burada yalnız iki proje, simgeler ve
CI'ın betikleri var. Telefona özgü olan her şey
`apps/lite2-web/src/shell.ts`'in arkasında: geri tuşu, kaydın yedeği,
iPhone'un titreşimi, üç yerel bildirim. Web yapımında o dosya yok.

Kimlik iki mağazada Lite'ın kimliği (`com.catikur.capitalforgelite`): iki
mağazaya da bu paket gidiyor. Metinler, görseller ve mağaza sorularının
yanıtları `store/README.md`'de.

## Komutlar

```sh
pnpm install
pnpm --filter @capital/lite2-app sync        # web paketi (www/) + iki projeye kopya
pnpm --filter @capital/lite2-app sync:store  # aynısı, canlı lig sunucusuna bağlı
pnpm --filter @capital/lite2-app icons       # simgeler, oyundaki fırın modelinden
npx cap open android                         # bu dizinde; iPhone için: ios
```

Denerken `sync`: ligsiz, canlı sunucuya hiç bağlanmıyor. Mağazaya giden paket
`sync:store`; sunucunun adresi `packages/lite-league/address.txt`'te.

`www/` ve projelerin içindeki kopyası depoda değil; `sync` her seferinde
yeniden yazıyor. `capacitor.settings.gradle`, `capacitor.build.gradle` ve
`CapApp-SPM/Package.swift` de onun çıktısı ama depoda: CI farkı görürse
kırmızı.

## Telefonda denemek

- **Android:** GitHub → Actions → **Lite 2 paketleri** → son koşu →
  **lite2-android-packages** → `app-debug.apk`. Adı "Lite 2 deneme", kimliği
  `.deneme` ekli: mağazadaki Lite'ın yanına kuruluyor, onun kaydına
  dokunmuyor.
- **iPhone:** Mac'te `pnpm install`, `sync`, `npx cap open ios`; hedef
  telefon, ▶︎. Kimlik aynı olduğu için telefondaki Lite'ın **yerine** kuruluyor;
  onun kaydı duruyor ama yeni oyun okumuyor. İlk kurulumda telefon Geliştirici
  Modu'nu istiyor (**Ayarlar → Gizlilik ve Güvenlik**). Ücretsiz Apple
  kimliğiyle kurulan uygulama 7 gün açılıyor.

## Mağazaya göndermek

**Actions → Lite gönderim → Run workflow**: mağaza iPhone, Android ya da ikisi.
iPhone'da TestFlight'a, Android'de Play'in iç test kanalına gidiyor; oyuncuya
açmak mağazanın kendi sayfasından, elle. `main`'e birleşme bir şey
göndermiyor. Bir mağazanın sırlarından biri bile eksikse o iş "atlandı" deyip
yeşil bitiyor; hiçbir şey gitmiyor. Lig açılmadan (`docs/YAYIN.md` §4, "Geçişin
sırası") gönderilen sürümde Lig sekmesi "sunucu güncelleniyor" diyor.

Sırlar depoda: **Settings → Secrets and variables → Actions → Repository
secrets**. Hiçbirini sohbete yapıştırma.

### iPhone: bir kez

1. Ücretli Apple Developer Program üyeliği. Ekip projede yazılı
   (`DEVELOPMENT_TEAM`, `77J92PA5Q9`).
2. [appstoreconnect.apple.com](https://appstoreconnect.apple.com) → **Apps → +
   → New App**: platform iOS, ad **CapitalForge Lite**, ana dil Turkish, Bundle
   ID `com.catikur.capitalforgelite`, SKU `capitalforge-lite`, Full Access.
   Bundle ID listede yoksa önce
   [developer.apple.com/account](https://developer.apple.com/account) →
   **Identifiers → +** ile kaydet; ek yetenek (capability) gerekmiyor.
3. **Users and Access → Integrations → App Store Connect API → Team Keys →
   Generate API Key**: ad "CapitalForge CI", erişim **Admin** (Xcode dağıtım
   sertifikasını ve profili bu anahtarla kendisi hazırlıyor). `.p8` dosyası
   yalnız bir kez iniyor.
4. Üç sır:
   - `APP_STORE_CONNECT_KEY_ID`: anahtarın Key ID'si;
   - `APP_STORE_CONNECT_ISSUER_ID`: sayfanın üstündeki Issuer ID;
   - `APP_STORE_CONNECT_KEY_P8`: `.p8` dosyasının tamamı (BEGIN ve END
     satırlarıyla).

### Android: bir kez

1. [Google Play Console](https://play.google.com/console) hesabı (tek sefer
   25 $; şirket hesabı D-U-N-S numarası istiyor) → **Create app**: ad
   *CapitalForge Lite*, varsayılan dil Türkçe, oyun, ücretsiz. **Play App
   Signing** açık kalsın.
2. Yükleme anahtarı; dosyayı ve şifreleri güvenli bir yerde sakla, kaybolursa
   Play Console'dan sıfırlama isteniyor:

   ```sh
   keytool -genkeypair -v -keystore capitalforge-upload.jks -alias upload \
     -keyalg RSA -keysize 2048 -validity 10000
   ```

3. Dört sır: `ANDROID_KEYSTORE_BASE64` (`base64 -i capitalforge-upload.jks`
   çıktısı), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`upload`),
   `ANDROID_KEY_PASSWORD`.
4. İlk paket elle: Play'in API'si yeni uygulamanın ilk paketini almıyor.
   Actions → **Lite 2 paketleri** → son koşu → **lite2-android-packages** →
   `app-release.aab` (üçüncü adımdan sonraki bir koşudan, yoksa imzasız) → Play
   Console → **Testing → Internal testing → Create release**.
5. Google Cloud Console'da: **APIs & Services → Library → Google Play Android
   Developer API**'yi aç; **IAM & Admin → Service Accounts → Create** (ör.
   "capitalforge-play"), sonra **Keys → Add key → JSON**.
6. Play Console → **Users and permissions → Invite new users**: servis
   hesabının e-postası, CapitalForge Lite için **Release apps to testing
   tracks** izni.
7. Son sır: `PLAY_SERVICE_ACCOUNT_JSON` (JSON dosyasının tamamı).

Uygulama Play'de hiç yayımlanmadıysa Play yalnız taslak kabul ediyor: iş
akışında **Play sürümünün durumu: draft** seç, sürümü Play Console'da başlat.

### Mağaza sayfası (testten sonra, incelemeden önce)

Hepsi `store/README.md`'den: ad ve açıklamalar, gizlilik yanıtları, yaş
derecelendirmesi, inceleme notları, görseller. Play'in Data safety formundaki
hesap silme bağlantısı aynı dosyanın başındaki tabloda.

### İlk oyuncular

- **TestFlight:** Test Information'a geri bildirim e-postası
  (info@conforcus.com), gizlilik adresi ve tanıtım metni; yapının **What to
  Test**'i `store/README.md` → "Test sürümü". **External Testing → +** grup kur,
  yapıyı ekle, oyuncuları e-postayla ya da **Public Link** ile çağır. Bir
  sürümün ilk dış yapısı Apple'ın kısa incelemesinden geçiyor.
- **Play:** **Closed testing → Create track**, oyuncular e-posta listesi ya da
  Google Grubu; iç testteki sürümü **Promote release** ile taşı, notunu "Test
  sürümü" ile değiştir, katılım bağlantısını gönder. Kişisel geliştirici
  hesabında üretime çıkmak için Play 12 kişinin 14 gün katılmış kalmasını
  istiyor; şirket hesabında bu koşul yok.
- Oyuncu sorunu oyundan bildiriyor: **Menü → Sorun bildir**. Yolu
  `docs/YAYIN.md` §9'da.

### Mac'ten elle göndermek

`pnpm install`, `pnpm --filter @capital/lite2-app sync:store`, bu dizinde
`npx cap open ios`; hedef **Any iOS Device (arm64)**, **Product → Archive**,
**Distribute App → App Store Connect**. Xcode, App Store'daki son sürüm olmalı.

## Sürüm

- `package.json` → `version`: Android oradan okuyor. iPhone'unki
  `ios/App/App.xcodeproj/project.pbxproj` → `MARKETING_VERSION`;
  `test/app.test.ts` ikisini eşitliyor.
- Sürüm notu `store/README.md` → "Sürüm notları", üç dilde; ilk satırı sürüm.
- Yapı numarası "Lite gönderim"de kendiliğinden büyüyor, depoya yazılmıyor:
  Android'de `android/app/build.gradle`'daki `versionCode` × 1000 + koşu sayısı
  (3012), iPhone'da `CURRENT_PROJECT_VERSION` ve koşu sayısı (3.12). Elle
  yüklenecekse Play'de son gönderilenden büyük bir sayı, iPhone'da bir sonraki
  tam sayı (4). Oyuncunun sorun bildirisinde ikisi de yazıyor.
- iPhone'un tek dış Swift paketi `Package.resolved`'daki revizyonda kilitli.
  Capacitor yükselince dosyadaki sürüm ve revizyon da değişmeli:
  `git ls-remote https://github.com/ionic-team/capacitor-swift-pm refs/tags/<sürüm>`.

## CI

`.github/workflows/lite2-app.yml`: deneme APK'sı ve mağazaya gidecek AAB (yalnız
o canlı lige bağlı ve hiç açılmıyor); Android 14 ve 16 emülatöründe
ve iPhone ile iPad simülatöründe üç dilde ilk açılış (`ci/android.sh`,
`ci/ios.sh`), arka plana geçince kaydın yedeği, Android'de geri tuşu ve
ayrılınca kurulan bildirim; App Store arşiviyle aynı derleme, imzasız.
Android betiği önce emülatörün sakinleşmesini bekliyor ve Play Hizmetleri'ni
kapatıyor; nedenleri `ci/android.sh`'de. Betikler önce oyunun ilk çizimden
sonra konsola yazdığı `lite2:hazır <dil>` satırını, sonra karede şehrin ve kartların görünmesini bekliyor
(`ci/scene.mjs`). `ci/eval.mjs` deneme paketinin açık sayfasında bir ifade
çalıştırıyor; emülatörde bir şeye bakmak için de işe yarıyor.

`.github/workflows/lite-release.yml` ("Lite gönderim") aynı yapımı imzalayıp
gönderiyor. Güvenliği: her sır yalnız onu kullanan adımda; bağımlılıklar ve
oyunun yapımı anahtar diske yazılmadan önce; Play'e yükleme üçüncü taraf
eylemsiz (`release/play.mjs`). GitHub'ın Mac'i her koşuda sıfırdan geldiği için
Xcode her seferinde yeni bir Development sertifikası açabiliyor: iş, arşivden
önce listeyi alıyor, bitince yalnız bu arada API'nin açtıklarını iptal ediyor
(`release/asc-certs.mjs`). Mac'indeki ve Distribution sertifikalarına
dokunmuyor.
