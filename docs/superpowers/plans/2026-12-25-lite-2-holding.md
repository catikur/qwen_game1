# Tur 126 · Lite 2'nin holdingi — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Satılan şehirler haritada kalıp gerçek saatle sermaye kazandırıyor; sermaye yeni oynama yolları açıyor, her satışta bir usta geliyor, büyükşehir oynanıyor.

**Architecture:** Holding `packages/lite2-model/src/holding.ts`'te saf işlevler: durum + `now` girer, yeni durum çıkar (Tur 128'de sunucu aynı kodu kendi saatiyle çalıştıracak). Şehir kuralları üçüncü baskıyla genişliyor; başlanmış şehirler kendi baskısıyla bitiyor. Ekran oturumdan (`session.ts`) okuyor; saat oturuma dışarıdan veriliyor.

**Tech Stack:** TypeScript 5.9 strict, React 19, three.js, node:test, Playwright.

**Spec:** `docs/LITE-2-TASARIMI.md` §4.5 (holding), §4.4 (rakibin büyümesi), §8 (hedefler), §9 satır 126.

## Global Constraints

- Yalnız `/lite2/` değişir: ana oyunun izi `40aa1c17a47b417d`, Lite'ın izi `1.715b431c8dd229da` aynı kalır. Dağıtım gerekmez.
- Baskısız ve 2. baskı şehirlerin izi değişmez: `f8768e8837d5e902`, `7a986a5b729a938d`.
- Sermaye tam sayı, eksiye düşmez, ₺'den ayrı görünür. Açılmış bir şey geri alınmaz.
- Birikme en çok 24 saat; 4 saatten uzun ayrılıkta bir olay. Saat geri alınırsa kazanç yok, kayıp da yok.
- Başlangıç: Ekmek, Kahve, Moda; Evler, Park, Türbin; bir usta yeri. 21 açılım: 5 aile, 5 özel bina, 8 uzmanlık, büyükşehir, 2 usta yeri.
- İlk satış (tek yıldızla bile) bir aileyi açmaya yeter.
- 16 usta; her satışın sonunda üçünden biri kalıcı; şehre en çok üçü.
- Kasaba 5×5, 6 gün, 1 kural · Şehir 5×5, 6 gün, 2 kural, üçüncü satıştan sonra · Büyükşehir 6×6, 8 gün, 2 kural, açılınca.
- Hız: günde bir şehir oynayıp 2–3 kez giren oyuncu haftada 4–5 açılım; 21'i 4–5 haftada; sermayenin %30–50'si yokken.
- §8: 1.–40. şehrin hiçbir onluğunda iyi robot %75'ten çok, orta robot %15–45 dışında üç yıldız almıyor; ilk sekiz oyun saatinin her birinde en az 6 yeni şey.
- İlk açılış en çok 500 KB; sahnede en çok 200 çizim çağrısı, 250 bin üçgen; `pnpm lite2:balance` yerelde en çok ~90 sn.
- Yazılar Türkçe, `tr.ts`'te; oyuncunun gördüğü sayı modelden gelir. Sayfalar 360×640'ta taşmaz.

## Review Focus

1. Tur 125'te üç şehir satmış ve şehrin ortasındaki oyuncu: şehir aynı kasayla sürer, satışları haritada, karşılığı sermaye hazır.
2. Cihaz saati ileri/geri alınır ya da `since` gelecekte: sayı eksi, NaN ya da sonsuz olmaz.
3. Öbür sekmede toplanmış kâr payı burada ikinci kez toplanamaz.
4. Satışla sayfanın kapanması arasında: satış kaydedilmiş, usta seçimi yeniden açılınca duruyor.
5. Bütün ustalar ya da açılımlar bitmiş: boş seçim sayfası açılmaz, oyun sürer.

---

### Task 1: Şehrin üçüncü baskısı

**Files:** Modify `packages/lite2-model/src/{content,city,game,income,journal}.ts`; Test `packages/lite2-model/test/{masters,metro,journal}.test.ts`.

**Interfaces — Produces:**
- `Edition = 1 | 2 | 3`; `Setup.edition?: 2 | 3`; `EDITIONS[e].names`, `.growth {first, step, max}`; `rivalGrowth(no, edition?)`.
- `CityKind` + `'metro'`; `CITY_PLAN[kind].size`.
- `Pool.specs?: FamilyId[]` (yoksa hepsi açık). `Setup.help?: HelpId`, `HELP_IDS = ['scout','flyers','wholesale','tip','training']`: ilk günün `boost`'u.
- `MASTER_IDS` sona ekleme: `coder, electrician, mechanic, pilot, foreman, trader, nightowl, lawyer`.

- [ ] Testler: 6×6 büyükşehir 8 günde bitiyor, kıyı ve toprak tahtada; açılmamış ailenin dükkânı 3. seviyede `specReady` değil; her usta etkisini ve yalnız onu yapıyor (dükkân ustaları ×, `foreman` ham+işleme, `trader` ilk ek kart 0 ₺, `nightowl` gece, `lawyer` bayrak senin binanın yanına düşmüyor, `estate` 3. baskıda satın alma ucuz); yardım yalnız ilk gün; `validSetup` yeni alanları denetliyor; 1. ve 2. baskının izi aynı, 3.'nün izi sabit.
- [ ] Kırmızı → uygulama → yeşil → commit.

### Task 2: Holding

**Files:** Create `packages/lite2-model/src/holding.ts`, `packages/lite2-model/test/holding.test.ts`; Modify `index.ts`, `rng.ts` (`'hire' | 'event'`).

**Interfaces — Produces:**
```ts
type CitySize = 'town' | 'city' | 'metro';
interface Sold { no: number; name: number; value: number; rival: number; stars: 1|2|3; size: CitySize; look: string }
interface Holding { capital: number; opened: OpeningId[]; masters: MasterId[]; cities: Sold[]; stored: number; since: number; at: number; seen: number; hire: MasterId[]; event: { id: EventId; city: number } | null; events: number; help: HelpId | null }
newHolding(now): Holding · validHolding(x): x is Holding
saleCapital(size, stars): number · dividend(city): number /* saatte */ · rateOf(h): number
pending(h, now): { amount: number; full: number /* 0–1 */ }
sellCity(h, root, game, now): Holding · collect(h, now): Holding
openings(h): { id; price; state: 'open'|'ready'|'poor'|'locked' }[] · openUp(h, id): Holding | null
hire(h, n): Holding | null · slots(h): 1|2|3
touch(h, now): Holding /* görüldü */ · comeBack(h, root, now): Holding /* ≥4 sa: olay */ · answer(h, n: 0|1): Holding | null
poolOf(h): Pool · nextCities(h, root): Setup[] · cityOf(setup): City
lookOf(game): string · readLook(look, size): (LookTile | null)[]
```
- [ ] Testler: Global Constraints'teki her sayı; Review Focus 2 ve 5; yeni satış geçmişe dönük kazandırmıyor; bütün açılımlar sırayla alınabiliyor, uzmanlık ailesiz ve üçüncü yer ikincisiz kilitli; adayların boyu, adı (haritadakilerden farklı) ve kuralı; `lookOf`/`readLook` gidiş dönüş.
- [ ] Kırmızı → uygulama → yeşil → commit.

### Task 3: Kariyer robotu ve ayar

**Files:** Create `packages/lite2-model/test/career.ts`; Modify `test/balance.ts`, `test/robots.ts`, `src/content.ts` (sayılar).

**Interfaces — Produces:** `playCareer(robot, seed, days): { openings: number[] /* gün */; idle: number /* pay */; stars: number[]; fresh: number[] /* oyun saati başına yeni şey */ }`.

- [ ] Ölçüm: günde bir şehir, 09–14–21'de giriş, açılımı parası yettikçe; 40 şehir. Denetimler: haftada 4–5 açılım (ilk dört haftanın ortalaması), 21'in bitişi 28–35. gün, yokken payı %30–50, onluklarda yıldız bandı, saat başına ≥6 yeni şey, ustaların katkısı 0,98–1,35 (`estate` `buyer` robotuyla >1).
- [ ] Ayar tohumlarında ayarla, denetim tohumlarında doğrula → commit.

### Task 4: Oturum ve kayıt

**Files:** Modify `apps/lite2-web/src/session.ts`, `main.tsx`; Test `apps/lite2-web/test/session.test.ts`, `test/eski-kayit-125.json` (Tur 125 kodunun ürettiği gerçek kayıt).

**Interfaces — Produces:** `new Session(disk, root, clock)`; `VERSION = 4`, `EDITION = 3`; `holding`, `offers(): Setup[]`, `open(setup, masters)`, `collect()`, `openUp(id)`, `hire(n)`, `answer(n)`, `back()` (dönüş), `touch()`.

- [ ] Testler: Review Focus 1, 3, 4; eski kaydın satışları haritada ve sermayesi hazır; bozuk holding atılıyor, satışlar duruyor; açık kalmış eski sekme yeniyi ezmiyor.
- [ ] Kırmızı → uygulama → yeşil → commit.

### Task 5: Ekran

**Files:** Create `apps/lite2-web/src/{Holding.tsx,mini.tsx}`; Modify `App.tsx, Sheets.tsx, icons.tsx, style.css, text/tr.ts`; Test `apps/lite2-web/test/{holding,text}.test.ts`.

**Interfaces — Consumes:** Task 4. **Produces:** `HoldingPage` (sermaye ve toplama; sekmeler: Sıradaki şehir, Harita, Yeni yollar, Ustalar), `Prepare` (seçilen şehre usta ve yardım), `Hire`, `Back` (dönüş: kâr payı ve olay), `MiniCity` (satılan şehrin izometrik küçük resmi).

- [ ] Testler: önce sayfaların gösterdiği (fiyat, neden kilitli, kazanç, ustanın bu destede işi olup olmadığı), her açılım/usta/olay/yardım için metin var ve sayısı modelden.
- [ ] Uygulama → 360×640 ve 820×1180 kareleri gözle → commit.

### Task 6: Büyükşehrin sahnesi ve tarayıcı

**Files:** Modify `apps/lite2-web/src/scene/stage.ts` (gerekirse), `apps/lite2-web/test/saves.ts`, `tools/lite2-web-e2e.mjs`.

- [ ] Sahneler: `holding` (satış → usta → aile açma → hazırlık → yeni şehir; yenilemede duruyor), `donus` (saat 5 ve 30 saat ileri: kâr payı 24 saatte doluyor, olay bir kez), `buyuksehir` (6×6 dokunarak bir gün; çizim ≤200, üçgen ≤250 bin).
- [ ] Commit.

### Task 7: Belgeler

- [ ] `docs/DURUM.md` (Tur 126 bölümü, tur sayısı), `docs/YOL-HARITASI.md` (Tur 125 → #157, Tur 126 "bu PR"), `docs/LITE-2-TASARIMI.md` (netleşen sayılar) → commit.

## Bitiş

`pnpm -s typecheck`, `pnpm test`, `pnpm lite2:balance`, `node tools/lite2-web-e2e.mjs`, `node tools/lite-web-e2e.mjs` yeşil; ardından tek bağımsız inceleme.
