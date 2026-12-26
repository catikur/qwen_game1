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

## Play Store

Bu paket mağazaya gitmiyor: Play'e giden `apps/lite2-app` (Tur 130c). Hesap,
yükleme anahtarı, sırlar, kapalı test ve gönderim: `apps/lite2-app/README.md`.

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

## Simgeler

`node apps/lite-android/tools/make-icons.mjs`: uyarlanabilir simge (ışınlar
arka planda, sikke ön planda, Android 13 tek renkli), yuvarlak simge,
bildirim simgesi, açılış ekranı ve mağaza görselleri; iOS simgesinin
SVG'sinden (`ios-lite/App/tools/icon.svg`).
