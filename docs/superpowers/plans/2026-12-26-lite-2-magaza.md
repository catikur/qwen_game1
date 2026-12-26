# Tur 130c: Lite 2'nin mağaza hazırlığı Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Lite gönderim" düğmesi iki mağazanın test kanalına yeni oyunu, ligiyle ve üç dilde kendi metni ve görselleriyle gönderebiliyor; düğmeye basmak kullanıcının.

**Architecture:** Mağazayla ilgili her şey eski paketlerden (`ios-lite/`, `apps/lite-android/`) `apps/lite2-app/`'e taşınıyor: metin, başlıklar, Play yükleyicisi, sertifika betiği. Lig adresi tek satırlık ortak bir dosyaya çıkıyor; bütün iş akışları oradan okuyor. CI'ın emülatörde açtığı paket ligsiz kalıyor, ligli yapım yalnız gönderimde. Telefondaki yedek artık yalnız silinen kaydı değil, web deposunun kaçırdığı son hamleleri de geri getiriyor.

**Tech Stack:** TypeScript 5.9, Capacitor 8.5, Playwright 1.56, GitHub Actions, node:test.

**Spec:** `docs/LITE-2-TASARIMI.md` (§3.2, §6, §7, §9 satır 130c)

## Global Constraints

- Mağazaya yükleme, canlı sunucuya yazma ve dağıtım yok. Gönderim iş akışı bu PR'da çalıştırılmıyor.
- Testler ve CI canlı lig sunucusuna istek atmıyor: emülatörde ve simülatörde açılan paket ligsiz.
- Kimlik iki mağazada `com.catikur.capitalforgelite`, ad `CapitalForge Lite`; destek info@conforcus.com, yayıncı Conforcus. Kullanıcının kişisel adresi hiçbir yere girmiyor.
- Sınırlar: ad ve alt başlık 30, tanıtım 170, anahtar kelimeler 100, sürüm notu 500, tam açıklama 4000 karakter.
- Görsel boyları: iPhone 1290 × 2796, iPad 2064 × 2752, Play telefonu 1080 × 1920; saydamlık yok.
- Üç dil: Türkçe, İngilizce (ABD), Almanca. Almanca'da kişilerin cinsiyeti yazmıyor.
- Sırlar yalnız onları kullanan adımda; bağımlılık kurulurken anahtar diskte değil (Cursor #119'un kuralı).
- `ios-lite/`, `apps/lite-android/`, `apps/lite-web/` bu PR'da silinmiyor (130d).
- İzler aynı: `40aa1c17a47b417d`, `1.715b431c8dd229da`, `1.048c9208f8878fea`.

## Review Focus

1. Saati geri alınmış telefon: yedek "daha yeni" sanılıp ilerlemiş kayıt ezilmez. → İş 1
2. Oyuncu hesabından çıkmış ya da holdingi sunucudan değişmiş (`root` başka): yedek eski holdingi geri getirmez. → İş 1
3. Lig adresi dosyası boş ya da yok: Pages ve gönderim sessizce ligsiz çıkmaz, iş kırmızı olur. → İş 2
4. Mağaza metni oyunda olmayanı vaat etmez (bina, aile, rakip, grup sayıları modelden). → İş 4
5. Gönderim sırları yokken iş "atlandı" deyip yeşil biter; yarısı varken yarım yükleme yapmaz. → İş 6

---

### Task 1: Yedek daha yeniyse o

**Files:** Modify `apps/lite2-web/src/keep.ts`, `src/main.tsx`; Test `apps/lite2-web/test/keep.test.ts`

**Interfaces:** Produces `restore(shelf, vault, keys, wait?)` imzası aynı; yeni kural: iki kaydın `root`'u aynıysa ve yedekte daha çok ilerleme varsa yalnız ilk anahtar (oyunun kaydı) yedekten geliyor. İlerleme: satılmış şehir sayısı, eşitse `holding.at`.

- [ ] Kırmızı testler: aynı `root`, yedek daha geç → kayıt yedekten, hesap anahtarı yerinde; `root` başka → dokunmuyor; yedek daha geç ama şehir sayısı az → dokunmuyor; yedek okunamadı → bugünkü davranış
- [ ] `restore` içinde uygula; `main.tsx`'te yedek arka plana geçerken `touch`'tan sonra hemen yazılıyor (bugün öyle; test edilen sıra bozulmasın)
- [ ] `node tools/run-tests.mjs lite2-web` yeşil; işle

### Task 2: Lig adresi tek dosyada, pakette lig

**Files:** Create `packages/lite-league/address.txt`, `tools/league-address.mjs`; Modify `pages.yml`, `desktop.yml`, `lite-league.yml`, `apps/lite-web/vite.config.ts`, `apps/lite2-app/package.json`; Test `packages/lite-league/test/address.test.ts`

**Interfaces:** Produces `node tools/league-address.mjs` → adresi yazıyor; dosya boş ya da `https://` değilse çıkış 1. `pnpm --filter @capital/lite2-app sync:store` → ligli paket.

- [ ] Kırmızı test: dosyadaki adres `ios-lite/App/project.yml`'dekiyle aynı (130d'ye kadar); hiçbir iş akışında `LiteLeagueURL` okuyan `sed` kalmadı; boş dosyada araç 1 dönüyor
- [ ] Araç, dosya, iş akışları, `sync:store`; ligli paketin çıktısında `league` parçası var, `sync`'inkinde yok (yerelde iki yapım, CI'da `sync:store` yalnız derleniyor, açılmıyor)
- [ ] iPhone'un kökeni `capacitor://localhost`, Android'inki `https://localhost`: sunucunun izin listesinde, testle
- [ ] İşle

### Task 3: Paketin eksikleri

**Files:** Modify `apps/lite2-web/src/{shell,report,Help,main}.ts(x)`, `src/text/*.ts`, `apps/lite2-app/android/app/src/main/AndroidManifest.xml`, `res/xml/locales_config.xml`; Test `report.test.ts`, `apps/lite2-app/test/app.test.ts`

**Interfaces:** `Shell.build: string` (App.getInfo: "0.8.0 (3)"); `reportMail({ …, build: string | null })`.

- [ ] Kırmızı testler: sorun bildir iletisinde paketin yapı numarası, web'de yok; Android'in uygulama başına dil listesi `tr, en, de`; bildirim kanalının adı oyunun dilinde
- [ ] Uygula; emülatör betiği kanal adını `dumpsys notification`'dan okuyor
- [ ] İşle

### Task 4: Mağaza metni

**Files:** Create `apps/lite2-app/store/README.md`; Test `apps/lite2-app/test/store.test.ts`

- [ ] Kırmızı test: sınırlar; üç dilde aynı sayıda madde; sayılar modelden (32 bina, 8 aile, 8 özel bina, 6 rakip, 12 kural, 24 haber, 30 kişilik grup, ilk 5); düğme adları `TEXTS`'ten; Play metninde Apple'ın, App Store metninde Google'ın adı yok; eski oyunun kalkmış sözleri (borsa, meclis, Genel Müdür, adalar, App Attest, Game Center) yok
- [ ] Metin: alt başlık, tanıtım, anahtar kelimeler, açıklama, sürüm notu 0.8.0, test sürümü notu, yaş ve gizlilik yanıtları, inceleme notu. "Yalnız web sitesi" itirazına yanıt: oyun paketin içinde, çevrimdışı oynanıyor
- [ ] İşle

### Task 5: Mağaza görselleri

**Files:** Modify `tools/lite2-web-e2e.mjs` (sahne `magaza`), `.github/workflows/lite-store.yml`; Create `apps/lite2-app/store/captions.mjs`, `apps/lite2-app/store/images.mjs` (eski `store-shots.mjs`'ten); Test `apps/lite2-app/test/store.test.ts`

**Interfaces:** Sahne kareleri `magaza-<dil>-<cihaz>-<ad>.png`; adlar: `sehir`, `kart`, `zincir`, `rakip`, `holding`, `lig`.

- [ ] Kırmızı test: her başlık üç dilde ve en çok 38 harf, her karenin sahnede karşılığı var
- [ ] Sahne: üç dil × (iPhone, iPad, Play telefonu); lig karesi yerel sahte sunucudan
- [ ] Görselleri üret, gözle bak (taşan başlık, kesik kart, boş gök); iş akışı artık `ios-lite-shots` dalına bakmıyor
- [ ] İşle

### Task 6: Gönderim yeni pakete

**Files:** Modify `.github/workflows/lite-release.yml`, `apps/lite2-app/README.md`; Create `apps/lite2-app/release/{play.mjs,play-upload.mjs,ExportOptions.plist,asc-certs.mjs,asc-certs-run.mjs}`; Test `apps/lite2-app/test/release.test.ts`

- [ ] Kırmızı test: iş akışı `apps/lite2-app`'i derliyor, `ios-lite` ve `lite-android` geçmiyor; `sync:store` anahtardan önce; yapı numarası eskisinden büyük (Android `3 × 1000 + koşu`, iPhone `3.<koşu>` ve sürüm 0.8.0); sürüm notu yeni README'den
- [ ] Uygula. iPhone: `xcodebuild -project ios/App/App.xcodeproj -scheme App`, XcodeGen yok
- [ ] Deneme: iPhone arşivi CI'da imzasız derleniyor (bugünkü cihaz derlemesi); Android'de `bundleRelease` ligli paketle
- [ ] İşle

### Task 7: Belgeler, inceleme, PR

- [ ] `docs/YAYIN.md` mağaza bölümü, `docs/DURUM.md`, `docs/YOL-HARITASI.md`; tasarım §6'nın yedek maddesi yeni kuralla
- [ ] Tam koşu: birim, tip, denge, iki tarayıcı testi; bağımsız inceleme; PR
