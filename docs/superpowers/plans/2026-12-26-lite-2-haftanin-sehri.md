# Tur 128 · Lite 2'nin haftanın şehri ve sunucusu — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Herkesin aynı şehri oynadığı haftalık lig, puanı hamleleri oynatarak bulan sunucu ve holdingin cihazlar arası eşitlemesi; `/lite2/`'nin ligi Tur 130'a kadar oyunculara kapalı.

**Architecture:** Haftanın şehri hafta adından türeyen bir `Setup` (elenmiş tohum tablosu pakette). Holding eylemleri zamanlı bir günlük: aynı `applyOps` cihazda ve sunucuda çalışıyor, sunucu günlüğü kendi durumunun üstüne kendi saatiyle uyguluyor; bu yüzden "bayat" hatası yok, yalnız gönderim kimliğiyle tekrar koruması var. Sunucu bugünkü Worker'da `/v2/…` uçları (`src/city.ts`), ayrı tablolarda; hesap, ad, bölüm ve özel ligler ortak. İki kilit: istemcide derleme değişkeni, sunucuda `LITE2_LEAGUE` ayarı.

**Tech Stack:** TypeScript 5.9 strict, React 19, Cloudflare Workers + D1 (testte `node:sqlite`), node:test, Playwright.

**Spec:** `docs/LITE-2-TASARIMI.md` §4.6 (haftanın şehri), §6 (yapının kuralları), §7 (geçişe kadar kapalı), §4.5'in açık sorusu, §9 satır 127–128.

## Global Constraints

- Ana oyunun izi `40aa1c17a47b417d`, Lite'ın izi `1.715b431c8dd229da`, Lite 2 şehirlerinin izleri `f8768e8837d5e902`, `7a986a5b729a938d`, `905ab05a730dd810` aynı kalır. Bugünkü Lite'ın sözleşmesi (`/v1/…`) değişmez: var olan sunucu testleri dokunulmadan yeşil.
- Haftanın şehri: 5×5, altı gün, iki kural, sekiz aile + sekiz özel bina + bütün uzmanlıklar açık, haftanın üç ustası, eller sabit; herkese aynı arazi, kural, rakip, el ve haber; yedi hakta aynı.
- Lig, holdingde üçüncü satıştan sonra ve ad verince açılır. Günde bir hak (UTC), haftada en çok yedi. En iyi satış değeri; eşitlikte önce yapan önde. Bitirilen her hak holdinge 2.000 sermaye; yıldız, usta, harita yok. Gün bitince yarım hak yanar.
- Bölümler, 30 kişilik gruplar, ilk beş çıkar, son beş düşer, 10'dan küçük grupta kimse düşmez, özel ligler: sayılar `LEAGUE`'den.
- Puan sunucunun oynattığı hamlelerden; istemcinin söylediği sayı hiç kullanılmaz. Yıldız tablosu yalnız sunucunun oynattığı ve kendi önerdiği şehirlerden.
- Sermaye ayrışırsa sunucununki geçerli; açılmış şey geri alınmaz, oynanmış şehir silinmez, sermaye ≥ 0.
- Kural değişince haftanın şehri başladığı baskıyla biter: haftanın baskısı `WEEK_EDITIONS`'ta hafta hafta yazılı. Model izi farklıysa istek durur, günlük cihazda saklı kalır.
- Pages'teki paket ligi içermez (sekme yok, istek yok); sunucuda `LITE2_LEAGUE` açık değilse `/v2/…` 503 `closed`. Canlı D1'e yazılmaz, dağıtım kullanıcının onayıyla, testler canlı sunucuya gitmez.
- Şema uygulanmamış veritabanında bugünkü Lite çalışır (hesap silme ve haftalık temizlik yeni tabloları yoksa atlar). İstek başına en çok 50 sorgu.
- Kişisel veri eklenmez: hesap numarası, isteğe bağlı ad, oyun kaydı. Ölçüm ve izleme yok.
- İlk açılış ≤ 500 KB; lig sayfası ayrı parçada yüklenir. Yazılar Türkçe, `tr.ts`'te; sayfalar 360×640'ta taşmaz, düğmeler ≥ 44 px.

## Review Focus

1. Şehir bitti, gönderirken bağlantı koptu ya da yanıt kayboldu: yeniden gönderince hak yanmaz, sermaye iki kez gelmez, sonuç gün bitene kadar saklanır. → Task 5, 7
2. Oynarken gece yarısı (UTC) geçti: açık bir yazı çıkar, yeni günün hakkı açılır, holding ve holdingdeki yarım şehir yerinde durur. → Task 5, 6
3. İki cihaz ya da iki sekme aynı anda eşitliyor: hiçbir satış kaybolmaz, hiçbiri iki kez sayılmaz. → Task 4, 7
4. Sunucu oyundan eski ya da yeni: oyun çevrimdışı sürer, günlük durur, sunucu yetişince gider. → Task 4, 7
5. Hesap öbür cihazda silindi (401): cihazdaki holding durur, yeni sessiz hesap açılır, şehir ve sermaye kaybolmaz. → Task 7

---

### Task 1: Haftanın şehri (model)

**Files:** Create `packages/lite2-model/src/week.ts`, `src/weeks.ts` (üretilen tablo), `test/week.test.ts`, `test/screen.ts`, `test/write-weeks.ts`; Modify `src/index.ts`, `src/rng.ts` (`'week'`), `package.json` kökü (`lite2:weeks`).

**Interfaces — Produces:**
```ts
export const WEEK = { no: 40, prize: 2000, unlock: 3, masters: 3 } as const;
/** İlk hafta (dahil) → o haftadan başlayan baskı. */
export const WEEK_EDITIONS: readonly (readonly [string, Edition])[];
export function weekCity(week: string): Setup;        // '2027-W01' → kurulum
export function weekSetup(week: string, skip: number): Setup; // üretici ve test için
// weeks.ts
export const SCREENED_UNTIL: string;                  // son elenmiş hafta
export const WEEK_SKIPS: Readonly<Record<string, number>>; // 0 olmayanlar
// test/screen.ts
export function playable(setup: Setup): boolean; // novice, average, planner, mover: her birinde en çok 1 ölü el
```
Ustalar `stream(…, 'week', …)`'ten, yalnız bu şehirde işi olanlardan (ailesi destede ya da genel).

- [ ] Testler: `weekCity` aynı haftaya aynı, ardışık iki haftaya farklı tohum veriyor; `validSetup`; kurulumun alanları Global Constraints'teki gibi (`kind 'town'`, `rules 2`, `fixedHands`, `edition 3`, 8/8/8, üç farklı usta, hepsinin işi var); iki farklı oyun biçimi (rastgele iki oyun) aynı elleri ve haberleri görüyor (ilk günün üç eli ve her günün gazetesi eşit); tablodan eşit aralıklı 8 hafta `playable`, `WEEK_SKIPS`'teki bir haftanın atlanan tohumu `playable` değil; tablo `weekId(Date.now()) + 26 hafta`yı kapsıyor, dışındaki hafta da geçerli kurulum veriyor; tanınmayan hafta adı fırlatıyor.
- [ ] Kırmızı → uygulama → `pnpm lite2:weeks` 2026-W53'ten 156 hafta üretir → yeşil → commit.

### Task 2: Holdingin günlüğü (model)

**Files:** Create `packages/lite2-model/src/ops.ts`, `test/ops.test.ts`; Modify `src/holding.ts` (`buyHelp`), `src/content.ts` (`HOLDING.help = 2500`), `src/index.ts`, `test/holding.test.ts`.

**Interfaces — Produces:**
```ts
export type HoldingOp =
  | ['collect', number] | ['open', number, OpeningId] | ['hire', number, MasterId]
  | ['back', number] | ['answer', number, 0 | 1] | ['help', number, HelpId]
  | ['start', number]                       // bekleyen yardım şehre gitti
  | ['sell', number, Setup, Move[]];        // ikinci alan hep eylemin saati (ms)
export function validOp(x: unknown): x is HoldingOp;
export interface Sale { at: number; stars: 1|2|3; offered: boolean }
export function applyOps(h: Holding, root: number, ops: readonly HoldingOp[], shift: number, now: number): { holding: Holding; sales: Sale[]; skipped: number };
export function offered(h: Holding, root: number, setup: Setup): boolean;
export function shiftHolding(h: Holding, by: number): Holding;
export function buyHelp(h: Holding, id: HelpId): Holding | null; // 21 açılım bitince, bekleyen yardım yokken, 2.500 sermaye
```
`applyOps`: eylemin sunucudaki anı `clamp(at + shift, h.at, now)`; açma parası yetmese de açar (sermaye ≥ 0), kilitliyse atlar; var olan ustayı atlar (seçim hakkı durur), üç adaydan olması gerekmez; `back` olay koşulu tutmazsa yalnız `touch`; `sell` hamleleri baştan oynatır, bitmemiş ya da bozuksa atlar. `offered`: şehir `FIRST_CITY` (hiç satış yokken) ya da `nextCities({...h, opened: opened.slice(0, k)}, root)`'tan biri (herhangi `k`), ustaları sende ve en çok `slots(h)`.

- [ ] Testler: kariyer robotunun 12 günlük eylemleri (katı işlevlerle cihazda, `applyOps` ile sunucuda) aynı holdingi veriyor (`stored` 1e-6 yakınlıkta); cihaz saati 3 gün ileriyken kaydırmayla yine aynı; saati eylemler arasında ileri alıp duran oyuncu sunucuda yalnız geçen süre kadar kazanıyor; parası yetmeyen açma açılıyor, sermaye 0; iki cihazın günlükleri art arda: iki satış da haritada, aynı usta bir kez, ikinci seçim hakkı duruyor; bitmemiş, bozuk ve tekrar gönderilen şehir (`offered` ikinci kez `false`); uydurma tohum, fazla usta, açılmamış havuz `offered` değil; açılım şehrin ortasında yapıldıysa şehir yine `offered`; `validOp` bozukları tanıyor (NaN saat, bilinmeyen ad, 601 hamle); `buyHelp` koşulları.
- [ ] Kırmızı → uygulama → yeşil → commit.

### Task 3: Modelin izi

**Files:** Create `packages/lite2-model/src/version.ts`, `test/fingerprint.ts`, `test/version.test.ts`; Modify `src/index.ts`, `packages/lite-league/src/app.ts` (`/v1/health`'e `lite2`), `scripts/{simCheck,sim-check}.ts`, `test/simCheck.test.ts`, `.github/workflows/lite-league.yml` (iki yol listesine `packages/lite2-model/src/**`).

**Interfaces — Produces:** `LITE2_MODEL: { version: 1; fingerprint: string }`, `lite2ModelId(model?): string` (`1.<16 hane>`); `cityReport(live: string | undefined, local: string, strict: boolean): { line: string; code: number }`.

- [ ] Testler: iz `LITE2_MODEL` ile aynı (üç baskının oyunları, sekiz hafta, holding sabitleri ve örnek bir günlük özetin içinde); yayımlanmış sürümler listesi; canlı sunucuda `lite2` yoksa bilgi satırı ve kod 0 (katı kipte de), farklıysa katı kipte kod 1; `deploy.test` yeşil.
- [ ] Kırmızı → uygulama → yeşil → commit.

### Task 4: Sunucu: kilit, hesap ve holding eşitlemesi

**Files:** Create `packages/lite-league/src/city.ts`, `test/citySync.test.ts`; Modify `src/app.ts`, `src/worker.ts`, `src/saves.ts` (`touchSeen`), `schema.sql`, `wrangler.toml` (`[vars] LITE2_LEAGUE = "0"`), `test/local-server.ts` (açık), `d1-console.sql` (üretilir).

**Interfaces — Consumes:** Task 1–3. **Produces:**
```ts
// Options
city?: { open: boolean; model?: Lite2ModelId };   // worker: env.LITE2_LEAGUE === '1'
export async function cityRoute(route: string, request: Request, db: Db, me: Player | null, platform: Platform | null, now: number, options: Options): Promise<Response>;
```
```sql
city_holdings(player_id PK, version, state, root, stars, sold, last_sale, prize, draft, batches, at)  -- stars'a indeks
city_runs(player_id, day, week, started_at, value, at, stamp, moves, PK(player_id, day))
city_scores(player_id, week, score, at, PK(player_id, week))
city_groups(week, player_id, division, group_no, PK(week, player_id))  -- groups'un indeksiyle
city_rollovers(week PK, at)
```
Uçlar (hepsinde `model`; uyuşmazlık 409 `model` `{reason, model}` bugünkü kuralla):
- `POST /v2/players {platform, turnstile?, model}` → 201 `{id, token, name: ''}`; eski Lite kaydı açmaz, IP sınırı ortak.
- `POST /v2/sync {model, now, batch, ops, draft?, start?: {holding, root}}` → `{now, state, root, stars, sold, draft?}`. Kaydı olmayan hesap `start` ister, yoksa 409 `start`; kaydı varsa `start` yok sayılır. Gövde ≤ 1 MB, `ops` ≤ 200. Aynı `batch` ikinci kez uygulanmaz (son 16). Sürüm kilidi tutmazsa üç kez yeniden, sonra 409 `busy`.
- `POST /v2/link` → `{code, expiresAt}` · `POST /v2/link/claim {code, platform, model}` → `{id, token, name}`.
- Yıldıza sayılan satış: `offered` ve önceki sayılandan en az 60 sn sonra.

- [ ] Testler: kapalıyken `/v2/…` 503 `closed`, sağlıkta `city: 0`; eski şemalı veritabanında bugünkü Lite'ın hesap silmesi ve haftalık geçişi çalışıyor; kayıt → `start` → eşitleme → aynı holding; yanıtı kaybolan gönderim aynı kimlikle tekrar: durum bir kez değişmiş; aynı hesaptan aynı anda iki farklı gönderim (araya giren yazım): ikisinin satışı da haritada; istemcinin saati 5 saat ileri; yıldız yalnız `offered` şehirden, 60 sn içindeki ikinci satış haritada ama sayılmıyor; eski ve yeni sunucu 409 `model`, durum aynı; `draft` kodla alınan cihaza geçiyor; eski Lite hesabı (kaydı `saves`'te) `start`la giriyor, adı ve bölümü duruyor; hesap silinince beş tabloda satır kalmıyor; eşitleyen adsız hesap 180 günden sonra silinmiyor, eşitlemeyen siliniyor; 1 MB'tan büyük gövde 413, bozuk `ops` 400 `ops`.
- [ ] Kırmızı → uygulama → `pnpm lite:d1-sql` → yeşil → commit.

### Task 5: Sunucu: haklar, lig, özel ligler, yıldızlar

**Files:** Create `packages/lite-league/src/boards.ts` (gruplar, sıralama, geçiş, yıldızlar: iki oyunun ortak kodu, `app.ts`'ten taşınır), `test/cityLeague.test.ts`; Modify `src/city.ts`, `src/app.ts`.

**Interfaces — Produces:**
```ts
export interface Board { groups: 'groups' | 'city_groups'; scores: 'reports' | 'city_scores'; tie: string; rollovers: 'rollovers' | 'city_rollovers' }
export const LITE: Board; export const CITY: Board;
joinGroup(db, board, me, week) · standings(db, board, me, now) · rollover(db, board, now) · starsBoard(db, me, table: 'profiles' | 'city_holdings') · myLeagues(db, board, me, now)
```
- `GET /v2/league` → `standings` + `{now, dayEndsAt, sold, best: number | null, today: 'free' | 'open' | 'done', used: number}`
- `POST /v2/runs {model, week}` → 201/200 `{week, day, endsAt, now}`; ad yok 409 `unnamed`, satış < 3 403 `locked`, başka hafta 409 `week {week}`, bugünkü bitmiş 409 `used {next}`. Yarım hak aynı gün yeniden başlatılınca aynı satır. Grup ilk hakta.
- `POST /v2/runs/finish {model, week, day, moves}` → `{value, best, better: boolean, prize: 2000, rank}`; gün geçmiş 409 `day`, başlatılmamış 409 `run`, oynatma tutmaz ya da şehir bitmemiş 422 `moves`; aynı hamlelerle tekrar aynı yanıt, başka hamlelerle 409 `used`.
- `GET /v2/leagues` → özel liglerim, puanlar `city_scores`'tan (kurma, katılma, ayrılma `/v1/leagues…`) · `GET /v2/stars`.

- [ ] Testler: robotun oynadığı şehrin değeri tabloda, istemcinin eklediği `value` alanı yok sayılıyor; ikinci gün daha düşük değer en iyiyi değiştirmiyor, daha yüksek değiştiriyor; eşit değerde önce bitiren önde; aynı bitirişin tekrarı ve eş zamanlı ikisi: tek satır, `prize` bir kez, eşitlemede 2.000 geliyor; 23:59'da başlayıp 00:01'de bitirmek 409 `day`, yeni gün açık; pazar gecesi başlayan hak yeni haftada bitmiyor; hafta dönümü: 12 kişilik grupta ilk beş çıkıyor, son beş iniyor, bugünkü Lite'ın geçişiyle birbirine karışmıyor (ikisi de bir kez); özel ligde iki oyunun puanı ayrı; yıldız tablosu; 4 haftadan eski hakların hamleleri siliniyor; hiçbir istek 50 sorguyu geçmiyor (sayaçlı `Db`).
- [ ] Kırmızı → uygulama (önce taşıma: var olan testler yeşil) → yeşil → commit.

### Task 6: Oturum: günlük ve haftanın hakkı

**Files:** Create `apps/lite2-web/src/link.ts`, `test/link.test.ts`, `test/eski-kayit-126.json` (Tur 126 kodunun ürettiği gerçek kayıt); Modify `src/session.ts`, `test/session.test.ts`.

**Interfaces — Consumes:** `HoldingOp`, `applyOps`, `shiftHolding`, `weekCity`. **Produces:** kayıt `v: 5` + `link`, `run`, `seat`.
```ts
interface Link { id: string; ops: HoldingOp[]; batch: { id: string; count: number } | null }
interface Run { week: string; day: string; ends: number /* cihaz saati */; moves: Move[]; sent: boolean }
session.link: Link | null · session.run: Run | null · session.seat: 'holding' | 'run'
session.join(id: string): void            // hesabın günlüğü başlıyor
session.outbox(): { batch: string; ops: HoldingOp[]; draft: {setup, moves} | null; start?: {holding, root} } | null
session.settle(batch: string, reply: { now: number; state: Holding; root: number; draft?: … }, adopt?: boolean): void
session.part(): void                      // hesap gitti: holding duruyor, günlük siliniyor
session.startRun(run: Omit<Run, 'moves' | 'sent'>): void · session.sit(seat): void · session.sentRun() · session.dropRun(): void
session.buyHelp(id: HelpId): boolean
```
Bağ yokken günlük tutulmaz. `outbox` en çok 150 eylem ve 400 KB alır, `batch`'i yanıt gelene kadar değiştirmez. `settle` sunucunun durumunu cihaz saatine kaydırır, bekleyen günlüğü üstüne uygular.

- [ ] Testler: Tur 126'nın kaydı aynı şehir, sermaye ve yıldızla açılıyor, 5 diye yazılıyor; bağ yokken yirmi eylem kayda günlük eklemiyor; her holding eylemi (satış, aç, topla, usta, olay, dönüş, yardım, şehre başlama) tek kayıt yazımında hem holdinge hem günlüğe giriyor; `settle` gönderim sırasında yapılan eylemi koruyor; yanıt gelmeden yenilenen sayfa aynı `batch`'i veriyor; haftanın hakkı oynanırken holdingdeki yarım şehir ve `game` değişmiyor, `sit` ile gidip geliniyor; hak bitince haritaya ve sermayeye bir şey yazılmıyor; `run`'ın günü geçtiyse `play` `{ok:false, reason:'day'}` ve `dropRun` sonrası holding yerinde; `restart` ve `skip` haktayken etkisiz; bozuk `link`/`run` atılıyor, holding duruyor.
- [ ] Kırmızı → uygulama → yeşil → commit.

### Task 7: İstemci: sunucuyla konuşma

**Files:** Create `apps/lite2-web/src/league/api.ts`, `src/league/sync.ts`, `test/sync.test.ts` (gerçek `handle` + bellek veritabanı).

**Interfaces — Produces:**
```ts
class Api { constructor(url: string, store: Keys, fetcher?: typeof fetch); account: { id; token; name } | null; call<T>(method, path, body?): Promise<T> } // Fail {kind: 'offline'|'client'|'server'|'auth'|'busy'|'refused'; code; extra}
class Sync {
  constructor(api: Api, session: Session, clock: () => number, timer: Timer)
  state: { busy: boolean; trouble: 'offline'|'client'|'server'|null; league: League | null; leagues; stars }
  push(): Promise<void>        // hesap yoksa açar, günlüğü boşaltır
  refresh(): Promise<void>     // GET /v2/league
  begin(): Promise<Fail | null> · finish(): Promise<Fail | null>
  rename(name) · create(name) · enter(code) · leave(code) · code() · claim(code) · erase()
}
```
Hesap `cf-lite2-account` anahtarında. Bekleme: 4, 15, 60 sn, sonra 5 dakikada bir ve `online`/görünür olunca.

- [ ] Testler: ilk `push` hesabı açıp holdingi yüklüyor, ikinci şehirden sonra yalnız günlük gidiyor; bitirişin yanıtı kaybolunca `finish` tekrar gönderiyor: hak tek, 2.000 bir kez; ağ yokken biten hak bağlanınca gidiyor, gün bitmişse `day` ile düşüyor; sunucu eskiyken (`server`) günlük duruyor, yetişince gidiyor; oyun eskiyken `client`; 401: holding duruyor, yeni hesap, şehirler `start`la gidiyor; iki oturum (iki cihaz, kodla) sırayla ve iç içe eşitliyor: iki cihazda da bütün satışlar; `claim` cihazdaki holdingin yerine sunucununkini koyuyor, yarım şehir geliyor; `erase` sonrası holding cihazda, hesap yok.
- [ ] Kırmızı → uygulama → yeşil → commit.

### Task 8: Ekran: Lig sekmesi ve haftanın şehri

**Files:** Create `apps/lite2-web/src/league/League.tsx`, `src/league/RunSale.tsx`, `src/league/index.ts` (yüklenen parça); Modify `App.tsx`, `Holding.tsx`, `Sheets.tsx`, `main.tsx`, `vite.config.ts` (`__LITE2_LEAGUE__` ← `VITE_LITE2_LEAGUE`, varsayılan `''`), `style.css`, `text/tr.ts`; Test `test/{league,text}.test.ts`.

**Interfaces — Consumes:** Task 6–7. **Produces:** sekme `league` (yalnız adres varsa); sayfanın durumları: kilitli (3 satıştan önce) · ad · hazır (şehir kartı: arazi, kurallar, rakip, üç usta, aileler zincirleriyle ve özel binalar notlarıyla) · sürüyor · bugünkü bitti · bağlantı yok · sürüm farkı. Altında grubum, özel liglerim, yıldızlar, hesap (ad, taşıma kodu, kodu gir, hesabı sil). Haktayken menüde "baştan başla" ve "atla" yok, "Lige dön" var. Yatırım sekmesinde 21 açılım bitince beş yardım 2.500 sermayeye.

Metinler (aynen): "Lig, üçüncü şehrini satınca açılır." · "Herkes aynı şehri oynuyor: aynı arazi, aynı kartlar, aynı haberler." · "Günde bir hakkın var. En iyi satışın sayılır." · "Hakkın bugün {saat}'e kadar sürer." · "Gün bitti, bu hak yandı. Yeni hakkın hazır." · "Sonucun gönderilemedi. Bağlanınca gider; {saat}'e kadar vaktin var." · "Oyunun yeni sürümü hazır. Sayfayı yenile." · "Lig sunucusu güncelleniyor. Oynadıkların cihazında duruyor."

- [ ] Testler: her durum için gösterilen yazı ve düğme (sayfa durumu saf bir işlevden: `leagueView(sync.state, session, now)`); her hata kodunun metni var; adres boşken sekme listesi bugünkü dördü; yardım satırları yalnız 21 açılımdan sonra.
- [ ] Uygulama → 360×640, 390×844, 820×1180 kareleri gözle → commit.

### Task 9: Tarayıcı

**Files:** Modify `tools/lite2-web-e2e.mjs`, `apps/lite2-web/test/saves.ts` (üç şehir satılmış kayıt).

- [ ] Sahneler: `lig` (yerel sunucu, ligli ikinci derleme, aynı kökende `/lig` vekili: ad ver → haftanın şehrini dokunarak bitir → sonuç grupta, sermaye +2.000 → yenilemede bugünkü hak bitmiş → özel lig kur, ikinci tarayıcı kodla katılıyor → taşıma koduyla ikinci cihaz aynı holdingi açıyor), `lig-kopuk` (bitirirken sunucu kapalı, açılınca gidiyor), `lig-kapali` (Pages'teki derleme: sekme yok, istek yok). Bütün sayfalar `audit`ten geçiyor.
- [ ] Bütün sahneler yeşil; koşunun süresi bugünkünün 1,3 katını geçmiyor → commit.

### Task 10: Belgeler

- [ ] `docs/LITE-2-TASARIMI.md` (§4.6'ya "Tur 128'in netleştirdikleri", §4.5'in açık sorusunun yanıtı, §9 satır 127: kullanıcı oynadı ve "devam" dedi, 26 Aralık; başka oyuncunun oynadığı doğrulanmadı), `docs/YOL-HARITASI.md`, `docs/DURUM.md` (tur sayısı, Tur 127 ve 128 bölümleri), `docs/YAYIN.md` (sunucunun `LITE2_LEAGUE` anahtarı, dağıtım sırası), `ios-lite/README.md`'de gerekiyorsa yeni tablo notu → commit.

## Bitiş

`pnpm -s typecheck`, `node tools/run-tests.mjs`, `pnpm lite2:balance`, `node tools/lite2-web-e2e.mjs`, `node tools/lite-web-e2e.mjs` yeşil; `pnpm lite:league-bundle` paketleniyor; ardından tek bağımsız inceleme.
