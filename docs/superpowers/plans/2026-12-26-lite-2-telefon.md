# Tur 129: Lite 2 telefonda Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lite 2'nin aynı kodu iPhone ve Android paketi olarak CI'da derleniyor; oyun üç dilde, izinle üç bildirimle ve erişilebilir.

**Architecture:** Bütün iş `apps/lite2-web`'de; yeni `apps/lite2-app` yalnız Capacitor kabuğu (`android/`, `ios/`). Yazılar üç sözlük (`tr.ts`, `en.ts`, `de.ts`), etkin olan `text/index.ts`'in canlı bağı. Telefona özgü her şey `src/shell.ts`'in arkasında; web yapımında `__LITE2_SHELL__` boş, o dosya pakete girmiyor.

**Tech Stack:** TypeScript 5.9, React 19, Vite 7, Capacitor 8.5.2 (bugünkü `apps/lite-android` ile aynı sürüm), node:test, Playwright, GitHub Actions (ubuntu + macos-15).

**Spec:** `docs/LITE-2-TASARIMI.md` (§3.2 K1, §5, §6, §7, §9, §10)

## Global Constraints

- "Üç dil: Türkçe, İngilizce, Almanca." Türkçe metin bu turda değişmez.
- "Bugünkü ayarların hepsi kalır: metin boyu, renk körlüğüne uygun palet, hareketi azalt, dört ses düzeyi, titreşim. Renge dayanan her şeyin … bir de şekli olur."
- "Bildirimler yerel, izinle, en çok üç çeşit: kâr payı doldu, haftanın şehri bitiyor, bugünkü hakkın duruyor."
- "ilk açılış yazı tipleriyle en çok 500 KB" (bugün 313 KB). Web yapımında kabuk kodu yok, lig kapalı.
- "oyun paketin içinde, çevrimdışı çalışıyor, titreşim ve bildirim yerel."
- "Kişisel veri eklenmez; ölçüm ya da izleme kodu konmaz."
- Model paketleri (`lite2-model`, `lite-model`, `core`) değişmez; izler aynı: `40aa1c17a47b417d`, `1.715b431c8dd229da`, `1.9f2b70d595b6f1db`.
- Uygulama kimliği iki mağazada bugünküyle aynı: `com.catikur.capitalforgelite`, ad `CapitalForge Lite`; Apple ekibi `77J92PA5Q9`. Paketler mağazaya gönderilmez (Tur 130).
- Paketin ligi de kapalı (`VITE_LITE2_LEAGUE` boş); lig bildirimleri yazılır, veri yokken kurulmaz.
- Kod, test adı ve belgeler Türkçe; yorumlar kısa.

## Review Focus

1. Türkçe oynanmış eski kayıt, telefonu İngilizce olan oyuncuda açılınca: dil kendiliğinden değişmemeli (Türkçe kalır). → İş 1
2. Almanca metin, 360 px genişlik ve "En büyük" yazı boyu birlikte: hiçbir düğme taşmaz, kart notu kesilmez. → İş 4
3. Bildirim izni reddedilince: ayar açık görünüp hiç bildirim gelmemesi olmaz; kapalı kalır ve nedeni yazar. → İş 7
4. iPhone yer açarken web deposunu silerse: holding yedekten geri gelir, daha yeni web kaydının üstüne eski yedek yazılmaz. → İş 6
5. Gece dolan sayaç ya da saat dilimi uçları (Tokyo, Los Angeles): 21.00–09.00 arası bildirim yok, hakkın günü bittikten sonra "hakkın duruyor" denmez. → İş 7

---

### Task 1: Dilin çekirdeği

**Files:**
- Create: `apps/lite2-web/src/text/index.ts`
- Modify: `apps/lite2-web/src/text/format.ts`, `text/tr.ts`, `src/session.ts`, `src/main.tsx`, `src/App.tsx`, `src/league/*.tsx`, `src/league/view.ts` (modül düzeyindeki `const T = tr.league` kalkıyor), `tr`/`format` içeren bütün import'lar
- Test: `apps/lite2-web/test/lang.test.ts`, `test/text.test.ts`, `test/session.test.ts`

**Interfaces:**
- Produces:
  - `format.ts`: `type Lang = 'tr' | 'en' | 'de'`; `interface Format { money(x): string; count(x): string; signed(x): string; percent(x): string; pct(x): string; times(x): string; until(at: number, now: number): string }`; `formatOf(lang: Lang): Format`
  - `tr.ts`: `export const turkish` (bugünkü sözlük) ve `export type Text` (dizeler `string`e genişletilmiş, işlevlerin parametreleri ve demetlerin boyu aynı)
  - `text/index.ts`: `export let tr: Text`; `setLang(lang: Lang): void`; `lang(): Lang`; `deviceLang(list?: readonly string[]): Lang`; `money, count, signed, percent, times, until` (etkin dille); `TEXTS: Record<Lang, Text>`
  - `Settings.lang: Lang | null` (null: cihazın dili)

- [ ] **Step 1: Testleri yaz** (`lang.test.ts`)

```ts
test('sayılar üç dilde', () => {
  const [t, e, d] = (['tr', 'en', 'de'] as const).map(formatOf);
  assert.deepEqual([t, e, d].map((f) => plain(f.money(12_340))), ['12,3 B ₺', '₺12.3K', '12,3 Tsd. ₺']);
  assert.deepEqual([t, e, d].map((f) => plain(f.money(-1_254_000))), ['−1,25 M ₺', '−₺1.25M', '−1,25 Mio. ₺']);
  assert.deepEqual([t, e, d].map((f) => plain(f.percent(0.25))), ['+%25', '+25%', '+25 %']);
  assert.deepEqual([t, e, d].map((f) => plain(f.pct(0.55))), ['%55', '55%', '55 %']);
  assert.deepEqual([t, e, d].map((f) => f.times(2.5)), ['×2,5', '×2.5', '×2,5']);
});
test('cihazın dili: Türkçe, Almanca, öbürleri İngilizce', () => {
  assert.deepEqual([['tr-TR'], ['de-AT'], ['fr-FR', 'tr'], []].map(deviceLang), ['tr', 'de', 'en', 'en']);
});
test('dil değişince etkin sözlük ve sayılar birlikte değişiyor', …) // setLang('en') → tr.menu ve money; sonunda setLang('tr')
```
  `session.test.ts`: `'dil: yeni oyuncuda cihazınki, dilsiz eski kayıtta Türkçe, seçilen dil saklanıyor'` — boş diskte `settings.lang === null`; `settings` alanı olup `lang`'ı olmayan kayıtta `'tr'`; `set({ lang: 'de' })` sonrası yeniden açınca `'de'`; geçersiz değer `'xx'` → `'tr'`.
- [ ] **Step 2:** `node tools/run-tests.mjs lite2-web` → yeni testler kırmızı (`formatOf` yok).
- [ ] **Step 3: Uygula.** `money` birimleri: tr `B`/`M`, en `K`/`M`, de `Tsd.`/`Mio.`; İngilizcede ₺ önde. `until`: en "today 5:00 PM / tonight 3:00 AM / tomorrow 5:00 PM", de "heute 17:00 / heute Nacht 03:00 / morgen 17:00". `en`/`de` sözlükleri bu işte yok: `TEXTS` geçici olarak üçünde de `turkish` (İş 2 ve 3 değiştiriyor). `App` ayar değişince `setLang(settings.lang ?? deviceLang(navigator.languages))` çağırıyor, ilk çizimden önce `main.tsx`'te de; `<html lang>` ve `document.title` dile uyuyor.
- [ ] **Step 4:** `node tools/run-tests.mjs lite2-web` yeşil; `node_modules/.bin/tsc -p apps/lite2-web --noEmit` 0.
- [ ] **Step 5:** Commit "Lite 2: yazılar ve sayılar dile bağlı".

### Task 2: İngilizce

**Files:** Create `apps/lite2-web/src/text/en.ts`; Modify `text/index.ts`; Test `apps/lite2-web/test/text.test.ts`

**Interfaces:** Consumes `Text`, `formatOf`. Produces `export const english: Text`.

- [ ] **Step 1: `text.test.ts`'i dillere aç.** `for (const lang of LANGS)` içinde: her içeriğin adı ve notu dolu, adlar ayrı; notlar modelin sayısını o dilin biçimiyle söylüyor (`formatOf(lang)`); kart adı ≤ 15, kart notu ≤ 46 (de: 52), usta notu ≤ 70 (de: 80), uzmanlık notu ≤ 82 (de: 95) harf; `rivalNight` altı ayrı cümle; işlevlerin hepsi örnek değerle çağrılınca `undefined|NaN|[object` yok. Türkçeye özgü birebir cümle denetimleri Türkçede kalıyor. Yeni test `'<lang>: çevrilmemiş yazı yok'`: `en`/`de` sözlüğünün hiçbir dizesi Türkçedekiyle aynı değil (izinli: `city`, rakip adları, `Park`, sayı-yalnız dizeler) ve şehir/rakip adı dışında `ğ ı ş İ` yok.
- [ ] **Step 2:** kırmızı: İngilizce sözlük Türkçeyle aynı.
- [ ] **Step 3:** `en.ts`'i yaz. Terimler sabit: capital, holding, master (usta), chain, plot (arsa), shop, workshop (işleme), specialisation, "The {city} Post". Oyuncuya "you". Yer ve rakip adları çevrilmez.
- [ ] **Step 4:** testler ve tsc yeşil. **Step 5:** Commit "Lite 2 İngilizce".

### Task 3: Almanca

**Files:** Create `apps/lite2-web/src/text/de.ts`; Modify `text/index.ts`; Test: Task 2'nin dilli testleri.

**Interfaces:** Produces `export const german: Text`.

- [ ] **Step 1:** `LANGS`'a `de` ekle → kırmızı. **Step 2:** `de.ts`'i yaz: oyuncuya "du"; terimler Kapital, Holding, Meister, Kette, Bauplatz, Laden, Betrieb, Spezialisierung, "{city}-Post". **Step 3:** testler ve tsc yeşil. **Step 4:** Commit "Lite 2 Almanca".

### Task 4: Dil seçimi ve sığan ekranlar

**Files:** Modify `apps/lite2-web/src/Sheets.tsx` (Menü), `src/style.css`, `tools/lite2-web-e2e.mjs`, `public/manifest.webmanifest`

**Interfaces:** Consumes `Settings.lang`. Produces menüde `[data-choice="lang"]` düğmeleri `Türkçe`, `English`, `Deutsch` (her dilde kendi adıyla, `lang` özniteliğiyle).

- [ ] **Step 1: Tarayıcı sahneleri.** `dil-en` (390×844) ve `dil-de` (360×640, yazı boyu "En büyük"): cihaz dili o dil olan tarayıcıda yeni oyuncu; ilk şehir, gazete, plan, satış, holdingin dört sekmesi, usta seçimi, yatırım, menü `audit`'ten geçiyor; ekranda Türkçeye özgü harf yok (şehir ve rakip adları dışında). `dil-secimi`: Türkçe eski kayıt İngilizce tarayıcıda Türkçe açılıyor; menüden Deutsch seçince sayfa yenilenmeden bütün yazılar ve `<html lang>` değişiyor, yenileyince duruyor.
- [ ] **Step 2:** kırmızı: menüde dil yok / taşan yazılar. **Step 3:** seçimi ekle, taşan yerleri `style.css`'te onar (gerekirse sözlükte kısalt). **Step 4:** `node tools/lite2-web-e2e.mjs --only=dil` yeşil; Türkçe kareler değişmedi (`--only=ilk-sehir` denetimleri yeşil). **Step 5:** Commit.

### Task 5: Erişilebilirlik

**Files:** Modify `src/style.css`, `src/session.ts` (`Settings.palette: boolean`), `src/Sheets.tsx`, `src/Holding.tsx` (sekmeler), `src/App.tsx`, `src/scene/stage.ts` (bayrak ve rakip rengi gerekiyorsa); Test `apps/lite2-web/test/contrast.test.ts`, `test/session.test.ts`, e2e `erisim`

**Interfaces:** Produces `Settings.palette`, `:root[data-palette='1']` renkleri (iyi mavi, kötü turuncu; gece karşılıkları), metin anahtarı `palette`.

- [ ] **Step 1: Testler.** `contrast.test.ts` `style.css`'in renk değişkenlerini okuyor: gündüz/gece × iki palet, `--ink --soft --good --bad` çiftleri `--page` ve `--fill` üstünde ≥ 4.5; iki paletin `--good` ve `--bad`'i kırmızı-yeşil körlüğü benzetiminde (Viénot 1999, protan ve deutan) palet açıkken ΔE ≥ 20. e2e `erisim`: holding sekmelerinde sağ/sol ok, Home, End odak ve seçimi taşıyor, sekme listesinde tek Tab durağı; palet seçimi `data-palette`'i değiştiriyor ve yenileyince duruyor; menüdeki her seçenek kümesinin erişilebilir adı var.
- [ ] **Step 2:** kırmızı. **Step 3:** uygula. **Step 4:** yeşil. **Step 5:** Commit "Lite 2: renk körlüğü paleti, ok tuşları, karşıtlık denetimi".

### Task 6: Telefon kabuğunun köprüsü

**Files:** Create `apps/lite2-web/src/shell.ts`, `src/keep.ts`; Modify `src/main.tsx`, `src/sound.ts`, `src/Sheets.tsx` (Sheet'in Escape'i), `src/league/index.ts` (platform), `src/env.d.ts`, `vite.config.ts`, `package.json`; Test `apps/lite2-web/test/keep.test.ts`, e2e `kabuk`

**Interfaces:**
- Produces:
  - `keep.ts` (saf): `interface Vault { get(key): Promise<string | null>; set(key, text): Promise<void>; remove(key): Promise<void> }`; `restore(store: Storage, vault: Vault, keys: readonly string[]): Promise<void>` (yalnız depoda olmayan anahtar geri geliyor; hata yutuluyor); `class Keeper { constructor(store, vault, keys); save(): Promise<void> }` (yalnız değişen anahtarı yazıyor; silinen anahtarı yedekten de siliyor)
  - `shell.ts`: `interface Shell { platform: 'ios' | 'android'; vault: Vault; buzz(sound: Sound): void; onBack(close: () => boolean): void; onState(fn: (active: boolean) => void): void; notices: { state(): Promise<'granted' | 'denied' | 'prompt'>; ask(): Promise<boolean>; set(list: Notice[]): Promise<void> } }`; `openShell(): Promise<Shell | null>`
  - derleme değişkeni `VITE_LITE2_SHELL` → `__LITE2_SHELL__: boolean`
  - `sound.ts`: `setBuzzer(fn: (sound: Sound) => void): void`, `canBuzz()` kabukta true
- [ ] **Step 1: Testler.** `keep.test.ts`: `'web kaydı duruyorsa yedek dokunmuyor'`, `'web kaydı gitmişse yedek geri geliyor'`, `'yedek okunamazsa oyun yine açılıyor'`, `'değişmeyen anahtar yeniden yazılmıyor, silinen yedekten de siliniyor'`. e2e `kabuk` (kabuk yapımı, `window.Capacitor` köprüsü sahte): geri tuşu olayı açık sayfayı kapatıyor; kapatılamayan sayfada (gazete) ve boş ekranda `App.minimizeApp` çağrılıyor; `localStorage` silinip yenilenince holding geri geliyor; hizmet çalışanı kurulmuyor. `web` yapımı: pakette `@capacitor` yok, ilk açılış ≤ 500 KB.
- [ ] **Step 2:** kırmızı. **Step 3:** uygula. Android'de titreşim `navigator.vibrate` kalıbıyla, iOS'ta `Haptics` (build/news Medium, grow/link Light, chain/sold Success, rival/refuse Warning). Yedek: arka plana geçerken ve son yazmadan 2 sn sonra. Geri tuşu en üstteki `.sheet`e iptal edilebilir Escape gönderiyor; `preventDefault` edildiyse kapandı. **Step 4:** yeşil. **Step 5:** Commit "Lite 2: telefon kabuğunun köprüsü".

### Task 7: Bildirimler

**Files:** Create `apps/lite2-web/src/notices.ts`; Modify `src/session.ts` (`Settings.notices: boolean | null`), `src/Sheets.tsx`, `src/Holding.tsx`, `src/App.tsx`, üç sözlük; Test `apps/lite2-web/test/notices.test.ts`, e2e `kabuk`

**Interfaces:**
- Consumes `Shell.notices`. Produces `type NoticeId = 'meter' | 'day' | 'week'`; `interface Notice { id: NoticeId; at: number; title: string; body: string }`; `noticePlan(facts: { holding: Holding; league: { endsAt: number; dayEndsAt: number; played: boolean } | null }, now: number, zone?: string): Notice[]` (saf; `zone` yalnız test için, yoksa cihazınki).
- Kurallar: `meter` = sayaç dolunca (`since + HOLDING.hours` saat), sessiz saate düşerse ileri 09.00'a. `day` = kullanılmamış hakkın gününün bitiminden 8 saat önce, sessiz saate düşerse geri 21.00'e; bugünkü hak kullanılmışsa yarınınki. `week` = haftanın bitiminden 12 saat önce, aynı geri kuralı; o gün `day` kurulmuyor. Sessiz saat 21.00–09.00. 30 dakikadan yakın bildirim kurulmuyor.
- [ ] **Step 1: Testler.** `'sayaç gece dolarsa sabah dokuzda'`, `'şehir satılmamışsa ve dolmuş sayaçta bildirim yok'`, `'hakkın bildirimi gününden sonra kurulmuyor'` (Europe/Istanbul, Europe/Berlin, America/Los_Angeles, Asia/Tokyo; `at < dayEndsAt` ve yerel saat 09–21), `'son gün yalnız haftanınki'`, `'lig yokken yalnız sayaç'`, `'en çok üç, kimlikler ayrı, üç dilde dolu'`. e2e `kabuk`: holdingde bir kez "Sermaye dolunca haber verelim mi?" soruluyor; "Haber ver" izin istiyor, izin verilince arka plana geçerken bir bildirim kuruluyor, dönünce siliniyor; izin verilmezse ayar kapalı ve menüde "Telefonunun ayarlarından izin ver" yazıyor.
- [ ] **Step 2:** kırmızı. **Step 3:** uygula. **Step 4:** yeşil; web yapımında ayar ve soru yok. **Step 5:** Commit "Lite 2: üç yerel bildirim".

### Task 8: İki paketin projesi

**Files:** Create `apps/lite2-app/` (`package.json`, `capacitor.config.json`, `android/`, `ios/`, `tools/make-icons.mjs`, `README.md`, `test/app.test.ts`), `.gitignore`

**Interfaces:** Produces `pnpm --filter @capital/lite2-app sync` (web yapımı `VITE_LITE2_SHELL=1` ile `www/`'ye, sonra `cap sync`); sürüm `0.8.0` tek yerde (`package.json`), `versionCode`/yapı 3.

- [ ] **Step 1: `app.test.ts`:** iki projenin kimliği ve adı Global Constraints'teki gibi; `versionName`, `MARKETING_VERSION` ve `package.json` sürümü aynı; Android debug paketi `.deneme` ekli (bugünkü Lite'ın yanına kuruluyor); iOS'ta `CFBundleLocalizations` tr/en/de, `ITSAppUsesNonExemptEncryption` false, iPhone dikey, iPad dört yön; `PrivacyInfo.xcprivacy`'de UserDefaults nedeni `CA92.1` ve izleme false; Android izinleri yalnız INTERNET, VIBRATE, POST_NOTIFICATIONS (ve eklentininkiler: RECEIVE_BOOT_COMPLETED, WAKE_LOCK); simge dosyaları var ve boyları doğru.
- [ ] **Step 2:** kırmızı. **Step 3:** `cap add android`, `cap add ios --packagemanager SPM`; elle ayarlar; simgeler Lite 2'nin kendi simgesinden (`apps/lite2-web/public/icon-512.png`'nin kaynağı). **Step 4:** `sync` 0, test yeşil. **Step 5:** Commit "Lite 2'nin iPhone ve Android projesi".

### Task 9: CI ve kareler

**Files:** Create `.github/workflows/lite2-app.yml`, `apps/lite2-app/ci/*.sh`; Modify `apps/lite2-web/src/main.tsx` (kabukta ilk kare çizilince `console.info('lite2:hazır')`)

**Interfaces:** Produces çıktılar `lite2-android-packages` (APK, AAB), `lite2-android-shots`, `lite2-ios-shots`.

- [ ] **Step 1:** Android işi: `sync`, `assembleDebug bundleRelease` (imza sırları varsa imzalı), emülatör API 34 ve 36'da üç dilde aç, `lite2:hazır`'ı en çok 120 sn bekle, kare al; gelmezse kırmızı. **Step 2:** iOS işi (macos-15): `sync`, `xcodebuild` simülatör derlemesi (imzasız), iPhone ve iPad'de üç dilde aç, aynı bekleyiş, kare. **Step 3:** `on:` yolları `apps/lite2-web/**`, `apps/lite2-app/**`, `packages/lite2-model/src/**`, iş akışı; her iki iş ≤ 45 dk. **Step 4:** PR'da iki iş yeşil, kareler indirilip bakıldı: çizim var, güvenli alan doğru, dil doğru. **Step 5:** Commit.

### Task 10: Belgeler ve birleşme

- [ ] `docs/DURUM.md` (Tur 129), `docs/LITE-2-TASARIMI.md` (§6 bildirim kuralları), `docs/YAYIN.md` (Lite 2 paketleri: deneme APK'sı, mağazaya gönderim Tur 130), `apps/lite2-app/README.md`.
- [ ] Bitiş denetimleri: `pnpm -s typecheck`, `node tools/run-tests.mjs`, `pnpm lite2:balance`, bütün Lite 2 sahneleri, `tools/lite-web-e2e.mjs`. Hepsi 0.
- [ ] Bağımsız inceleme, tek düzeltme geçişi, PR.
