# CapitalForge Lite · iPhone ve Android paketi (Lite 2)

`apps/lite2-web`'in aynısı, Capacitor kabuğunda: oyun, arayüz ve üç dil tek
kod (docs/LITE-2-TASARIMI.md §3.2). Burada yalnız iki proje, simgeler ve
CI'ın betikleri var. Telefona özgü olan her şey
`apps/lite2-web/src/shell.ts`'in arkasında: geri tuşu, kaydın yedeği,
iPhone'un titreşimi, üç yerel bildirim. Web yapımında o dosya yok.

Kimlik iki mağazada bugünkü Lite'ınki (`com.catikur.capitalforgelite`): geçişte
(Tur 130) onun yeni sürümü olacak. O zamana kadar mağazaya gönderilmiyor,
paketin ligi de kapalı.

## Komutlar

```sh
pnpm install
pnpm --filter @capital/lite2-app sync    # web paketi (www/) + iki projeye kopya
pnpm --filter @capital/lite2-app icons   # simgeler, oyundaki fırın modelinden
npx cap open android                     # bu dizinde; iPhone için: ios
```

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
  onun kaydı duruyor ama yeni oyun okumuyor.

## Sürüm

- `package.json` → `version`: Android oradan okuyor. iPhone'unki
  `ios/App/App.xcodeproj/project.pbxproj` → `MARKETING_VERSION`;
  `test/app.test.ts` ikisini eşitliyor.
- Her Play yüklemesinde `android/app/build.gradle` → `versionCode`, her App
  Store yüklemesinde `CURRENT_PROJECT_VERSION` artıyor.

## CI

`.github/workflows/lite2-app.yml`: APK ve AAB; Android 14 ve 16 emülatöründe
ve iPhone ile iPad simülatöründe üç dilde ilk açılış (`ci/android.sh`,
`ci/ios.sh`), arka plana geçince kaydın yedeği, Android'de geri tuşu ve
ayrılınca kurulan bildirim; App Store arşiviyle aynı derleme, imzasız.
Android betiği önce emülatörün sakinleşmesini bekliyor ve Play Hizmetleri'ni
kapatıyor; nedenleri `ci/android.sh`'de. Betikler önce oyunun ilk çizimden sonra konsola yazdığı `lite2:hazır <dil>`
satırını, sonra karede şehrin ve kartların görünmesini bekliyor
(`ci/scene.mjs`). `ci/eval.mjs` deneme paketinin açık sayfasında bir ifade
çalıştırıyor; emülatörde bir şeye bakmak için de işe yarıyor.
