# CapitalForge Lite — Android

Web sürümü (`apps/lite-web`) Capacitor kabuğunda: arayüz ve oyun aynı kod,
lig sunucusu aynı (iPhone, iPad, tarayıcı ve Android bir arada). Yerel
parçalar: titreşim, yerel bildirimler (kasa doldu, meclis, rakip), geri tuşu,
uygulama simgesi ve açılış ekranı. Tasarım: `docs/LITE-TASARIMI.md` §15.

## Telefona kurmak (deneme)

1. GitHub → **Actions → Lite Android** → son koşu → **lite-android-packages**
   çıktısını indir, içindeki `app-debug.apk`'yı telefona at.
2. Telefonda dosyaya dokun; "bilinmeyen kaynaklar" sorulursa izin ver.

Ya da Android Studio ile:

```sh
pnpm install
pnpm --filter @capital/lite-android sync   # web paketi + Android'e kopya
pnpm --filter @capital/lite-android open   # Android Studio'da aç, ▶︎
```

## Play Store'a yükleme

**Bir kez:**

1. [Google Play Console](https://play.google.com/console) geliştirici hesabı
   (tek sefer 25 $). Şirket hesabı için D-U-N-S numarası isteniyor.
2. **Yükleme anahtarı** (upload key) üret ve sakla:

   ```sh
   keytool -genkeypair -v -keystore capitalforge-upload.jks -alias upload \
     -keyalg RSA -keysize 2048 -validity 10000
   ```

   Dosyayı ve şifreleri güvenli bir yerde tut; kaybolursa Play Console'dan
   anahtar sıfırlama isteniyor.
3. GitHub deposuna dört sır ekle (**Settings → Secrets and variables → Actions**):
   - `ANDROID_KEYSTORE_BASE64`: `base64 -i capitalforge-upload.jks` çıktısı;
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`upload`), `ANDROID_KEY_PASSWORD`.

   Sırlar yoksa CI imzasız AAB üretiyor; Android Studio'da
   **Build → Generate Signed Bundle** ile de imzalanabiliyor.
4. Play Console → **Create app**: ad *CapitalForge Lite*, varsayılan dil
   Türkçe, oyun, ücretsiz. **Play App Signing** açık (varsayılan).

**Her yüklemede:**

1. `android/app/build.gradle`'da `versionCode`'u bir artır (`versionName`
   iOS ile aynı: `ios-lite/App/project.yml`).
2. CI'nin **lite-android-packages** çıktısındaki `app-release.aab`'yi Play
   Console → **Testing → Internal testing → Create release**'e yükle.

**İlk oyuncular (kapalı test, Tur 88):**

1. Play Console → **Testing → Closed testing → Create track** (ör. "İlk
   oyuncular"). **Testers**: e-posta listesi ya da bir Google Grubu.
2. İç testteki sürümü **Promote release** ile bu kanala taşı ya da aynı AAB'yi
   yükle. Sürüm notunu "ne denensin" notuyla değiştir
   (`ios-lite/store/README.md` → "Test sürümü", üç dil, Tur 113). İlk kapalı
   test sürümü Google'ın incelemesinden geçiyor (birkaç saat ile birkaç
   gün).
3. Kanalın **katılım bağlantısını** (opt-in URL) oyunculara gönder; katılan
   Play Store'dan kuruyor.
4. Kişisel geliştirici hesabında üretime çıkmak için Play, kapalı testte en
   az 12 kişinin 14 gün boyunca katılmış kalmasını istiyor (kuruluş
   hesabında bu koşul yok). Sayaç Play Console'un **Dashboard**'unda.
5. Oyuncular sorunu oyunun içinden bildiriyor: **Ayarlar → Sorun bildir**
   (e-posta sürüm, yapı numarası (`versionCode`, Tur 113), cihaz ve hesap
   kimliğinin ilk 8 hanesiyle hazır açılıyor; `apps/lite-web/src/report.ts`).
   Play'in kendi geri bildirimi kanalın **Feedback** bölümünde. Düzeltilecek
   sorun depoya **Oyuncu bildirimi (Lite)** şablonuyla (`docs/YAYIN.md` §9).

**CI'dan tek düğme (Tur 89):** **Actions → Lite gönderim → Run workflow**,
mağaza olarak Android, iOS ya da ikisi. İş AAB'yi imzalıyor ve iç test
kanalına koyuyor; sürüm notları `ios-lite/store/README.md`'den üç dilde
(`tools/play-upload.mjs`, üçüncü taraf eylem yok). `main`'e birleşme bir şey
göndermiyor. Sırlar yoksa adım "atlandı" deyip yeşil bitiyor.

1. Bir kez, Google Cloud Console'da (Play Console'un bağlı olduğu proje):
   - **APIs & Services → Library → Google Play Android Developer API**'yi aç;
   - **IAM & Admin → Service Accounts → Create** (ör. "capitalforge-play");
     **Keys → Add key → JSON**, dosyayı indir.
2. Bir kez, Play Console → **Users and permissions → Invite new users**:
   servis hesabının e-postası; CapitalForge Lite için **Release apps to
   testing tracks** izni.
3. Bir kez, ilk AAB'yi Play Console'dan elle yükle (yukarıdaki "Her
   yüklemede"). Play Developer API yeni uygulamanın ilk paketini kabul
   etmiyor.
4. Bir kez, depoya sır: `PLAY_SERVICE_ACCOUNT_JSON` (JSON dosyasının
   tamamı). Yükleme anahtarının dört sırrı (yukarıda) da gerekli: Play
   imzasız paketi almıyor.
5. Her gönderimde sürüm kodu `build.gradle`'daki `versionCode` × 1000 ve koşu
   sayısı (ör. 2007); depoya yazılmıyor. Sonra elle yüklenecekse
   `versionCode`'u bundan büyük yap. Uygulama Play'de hiç yayımlanmadıysa
   Play yalnız taslak kabul ediyor: **Play sürümünün durumu: draft** seç,
   sürümü Play Console'da elle başlat.

## Mağaza bilgileri

Metinler `ios-lite/store/README.md`'de, üç dilde: ad, kısa açıklama için
alt başlık ve anahtar kelimeler iOS ile ortak; tam açıklama Play'in kendi
metni ("Google Play: tam açıklama", Tur 113: Game Center ve iPhone satırları
yerine Android'inkiler). Play Console →
mağaza girişi: varsayılan dil Türkçe (tr-TR), çeviriler English (United
States) (en-US) ve Deutsch (de-DE); her dilin görselleri `store-shots.mjs`
çıktısının `<dil>/` dizininde. Play'e özgü:

| Alan | Değer |
|---|---|
| Uygulama simgesi | `store/icon-512.png` (512 × 512) |
| Öne çıkan görsel | `store/feature-graphic.png` (1024 × 500) |
| Ekran görüntüleri | `android-<n>.png` (1080 × 1920, başlıklı, üç dilde): Actions → **Lite mağaza görselleri** çıktısı `lite-store-images` (`ios-lite/store/README.md`); tablet için `tablet-mid.png` (1024 × 1366) |
| Sürüm notu | `ios-lite/store/README.md` → Sürüm notları (üç dil, en çok 500 karakter) |
| Kategori | Oyun → Simülasyon |
| Gizlilik politikası | https://catikur.github.io/qwen_game1/lite/privacy.html |
| Hesap silme bağlantısı (Data safety → Data deletion) | https://catikur.github.io/qwen_game1/lite/delete-account.html |
| İletişim | info@conforcus.com |
| Reklam | Yok |

**Veri güvenliği (Data safety)** soruları (Tur 85'ten beri App Store'un
gizlilik yanıtlarıyla aynı sınıflar; karşılıkları `ios-lite/store/README.md`'deki
tabloda):

- Veri toplanıyor mu? **Evet.** Paylaşılıyor mu? **Hayır.**
- **Uygulama etkinliği → Uygulama etkileşimleri** (oyun hamleleri, oyun
  kaydı, haftalık puan): uygulama işlevi ve sahtekârlığı önleme; **zorunlu**
  (kayıt sunucuda tutuluyor ve sunucu oyunu oynatıp doğruluyor).
- **Uygulama etkinliği → Diğer kullanıcı içeriği** (seçilen şirket ve özel
  lig adları): uygulama işlevi; **isteğe bağlı** (yalnızca ligde görünmek
  için).
- **Kişisel bilgiler → Kullanıcı kimlikleri** (rastgele hesap kimliği):
  uygulama işlevi; zorunlu.
- Konum, cihaz kimliği, reklam kimliği: **toplanmıyor.** IP adresi
  saklanmıyor; kayıt ucunun saatlik sınırı için IP'nin saatle karıştırılmış
  özeti en çok iki saat bir sayaçta duruyor (kötüye kullanımı önleme, Tur 82).
  Play bunu geçici işleme sayıyor mu, yanıtta kullanıcı karar veriyor; App
  Store'da da aynı yanıt verilmeli.
- Aktarımda şifreli: **Evet** (HTTPS). Silme isteği: **Evet**, uygulamada
  Lig → Hesabı sil (sunucudaki kayıt dahil her şey hemen siliniyor);
  uygulamaya erişemeyen için e-postayla (silme bağlantısı yukarıda). Adsız
  hesap 180 gün girilmezse kendiliğinden siliniyor.

**İçerik derecelendirmesi (IARC):** şiddet, korku, kumar, cinsellik yok;
kullanıcılar arası etkileşim yalnızca şirket ve lig adları (küfür
süzgecinden geçiyor), sohbet yok. Beklenen: PEGI 3 / Herkes.

**Hedef kitle:** 13 yaş ve üstü (çocuklara yönelik değil).

## Simgeler

`node apps/lite-android/tools/make-icons.mjs`: uyarlanabilir simge (ışınlar
arka planda, sikke ön planda, Android 13 tek renkli), yuvarlak simge,
bildirim simgesi, açılış ekranı ve mağaza görselleri; iOS simgesinin
SVG'sinden (`ios-lite/App/tools/icon.svg`).
