# Tur 130b: Geçiş günü — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kullanıcının seçtiği pazartesi tek birleşmeyle `/lite/` yeni oyunu ligiyle açıyor, `/lite2/` oraya götürüyor; Faz 16'nın raporu yazılıyor.

**Architecture:** Kod hazır (Tur 128–130c); bu tur yayının paketini değiştiriyor. `pages.yml` yeni oyunu ligin adresiyle `/lite/`'e, tek sayfalık bir yönlendirmeyi `/lite2/`'ye koyuyor. Eski Lite'ın kodu depoda kalıyor (geri dönüş ve 130d).

**Tech Stack:** GitHub Actions, Vite, hizmet çalışanı, Playwright sahneleri, node:test.

**Bölünme (uygularken karar verildi):** birleşen her değişiklik yayımlandığı için canlıya
dokunmayan parçalar (İş 2, İş 3'ün denetimi, İş 4'ün gizlilik bölümü) önden ayrı bir PR'la giriyor.
Seçilen günün PR'ında anahtar kalıyor: `pages.yml`, adlar, vitrin, Faz 16 raporu.

**Spec:** `docs/LITE-2-TASARIMI.md` §7, §9; işletme sırası `docs/YAYIN.md` §4.

## Global Constraints

- Bu PR **yalnız kullanıcının seçtiği pazartesi, sunucu onayla dağıtıldıktan sonra** birleşiyor. Birleşmesi Pages'i kendiliğinden yayımlıyor.
- Sunucunun günü (`packages/lite-league/wrangler.toml` → `LITE2_LEAGUE`) bu PR'da **değil**: önceki hafta ayrı bir PR'la giriyor, onayla dağıtılıyor.
- Ana oyunun ve modellerin izi değişmiyor: `40aa1c17a47b417d`, Lite `1.715b431c8dd229da`, Lite 2 `1.048c9208f8878fea`.
- Eski kayıt (`lite.*` anahtarları) okunuyor, yazılmıyor. `apps/lite-web`, `apps/lite-android`, `ios-lite/` duruyor.
- Canlı sunucuya sınamadan istek yok. Üç dil: Türkçe, İngilizce, Almanca.
- Ligin adresi yalnız `packages/lite-league/address.txt`'ten; boşsa iş kırmızı.

## Review Focus

1. `/lite2/`'yi ana ekrana eklemiş ya da çalışanı kurulu oyuncu: yönlendirme döngüye girmez, çalışan kalkar, **ana oyunun çalışanına dokunulmaz** (`/lite2/` onun kapsamının altında). → İş 2
2. `/lite2/`'de yarım şehri olan oyuncu onu `/lite/`'te kaldığı yerden bulur. → İş 2
3. Geri dönüş: `/lite/`'te yeni oyunu açmış tarayıcı, eski Lite geri konunca eski oyunu açar; iki kayıt da durur. → İş 2
4. Yanlış paket: adres boşsa, yeni oyun ligsizse ya da `/lite2/`'ye oyun konduysa Pages işi yayından önce kırmızı. → İş 3
5. Eski iPhone uygulamasının açtığı gizlilik sayfası onun yaptıklarını da (Game Center, App Attest) anlatır. → İş 4

---

### İş 1: Oyunun adı ve sayfası

**Files:** Modify `apps/lite2-web/index.html`, `apps/lite2-web/public/manifest.webmanifest`, `apps/lite2-web/src/main.tsx`; Test `apps/lite2-web/test/pages.test.ts`

- [ ] Kırmızı: `oyunun sayfası: adı CapitalForge Lite, aramaya açık, açıklaması var` — `index.html`'de `noindex` yok, `<title>Şehri sen kur · CapitalForge Lite</title>`, `meta description` 50–160 harf; manifest `name` "CapitalForge Lite", `short_name` eski Lite'ınkiyle aynı; `src/`, `index.html`, `public/`'te "Lite 2" yalnız yorumda.
- [ ] Yeşil, commit.

### İş 2: `/lite2/` yeni adrese götürüyor; geri dönüş

**Files:** Create `apps/lite2-web/moved/index.html`; Modify `tools/lite2-web-e2e.mjs` (`serve` aynı kökende ikinci adres; sahneler `tasindi`, `geri-donus`)

**Interfaces:** Produces `apps/lite2-web/moved/` (yalnız `index.html`; çalışan dosyası yok, olan kaydı sayfa siliyor).

- [ ] Kırmızı, sahne `tasindi`: ligsiz deneme `/lite2/`'de, çalışanı kurulu, yarım şehir; kökte başka bir çalışan (ana oyununki). Sonra `/lite2/` → `moved`, `/lite/` → ligli yapım. `/lite2/?a=1#b` açılınca adres `/lite/?a=1#b`, şehir kaldığı yerden; `/lite2/`'nin çalışanı yok, kökün çalışanı duruyor; ikinci açılış da aynı. Betiksiz tarayıcıda da gidiyor.
- [ ] Sahne `geri-donus`: `/lite/`'te yeni oyun oynandıktan sonra aynı adrese eski Lite'ın yapımı konuyor; sayfa eski oyun, iki kaydın anahtarları duruyor.
- [ ] Yeşil, commit.

### İş 3: Yayının paketi

**Files:** Modify `.github/workflows/pages.yml`; Test `packages/lite-league/test/address.test.ts` (ya da `apps/lite2-web/test/pages.test.ts`)

- [ ] Kırmızı: iş akışının metni — `/lite/`'e `lite2-web/dist`, `VITE_LITE2_LEAGUE` dosyadan, `/lite2/`'ye `moved`; yayından önce "Paketin denetimi" adımı. Denetimin betiği sahte klasörlerle koşuyor: doğru paket geçiyor; ligsiz oyun, `/lite2/`'de oyun, eksik gizlilik sayfası düşüyor.
- [ ] Yeşil, commit.

### İş 4: Metinler

**Files:** Modify `apps/web/vitrin/content.mjs` (`where.lite.body` üç dil), `README.md`, `apps/lite2-web/public/privacy.html`; Test `apps/web/test/vitrin.test.ts`, `apps/lite2-web/test/pages.test.ts`

- [ ] Kırmızı: gizlilik sayfasında üç dilde "Eski iPhone uygulaması" bölümü (Game Center, App Attest); vitrinin Lite metni yeni oyunu anlatıyor (üç kart).
- [ ] Yeşil, commit.

### İş 5: Belgeler ve Faz 16 raporu

**Files:** `docs/DURUM.md` (Tur 130b, Faz 16 raporu), `docs/YOL-HARITASI.md`, `docs/YAYIN.md`, `docs/LITE-2-TASARIMI.md`

- [ ] Rapor: hedefler ve ölçüler, ne tuttu, ne açık kaldı, sıradaki seçenekler. Yalnız ölçülmüş olan yazılıyor.

### İş 6: Bütün koşular, bağımsız inceleme, PR (taslak; birleşmesi seçilen günde)
