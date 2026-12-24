# Lite 2 · Tur 122: kurallar ve robotlar — yapım planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lite 2'nin bir şehrini baştan sona oynatan, ekranı bilmeyen kural paketi ve onu her PR'da ölçen robotlar.

**Architecture:** Yeni paket `packages/lite2-model`. Rastgelelik durumsuz: her zar `(tohum, sıra adı, gün, an, kaçıncı)` ile bulunuyor, oyuncunun hamlesi zarları kaydırmıyor. Oyun tek yönlü bir durum makinesi: `apply(game, move)` yeni durumu döndürüyor; kayıt, kurulum ile hamle listesi.

**Tech Stack:** TypeScript 5.9, `node:test`, esbuild (deponun koşucuları). Yeni bağımlılık yok.

**Spec:** `docs/LITE-2-TASARIMI.md` (§4.1–4.4, §4.6'nın adillik kuralı, §6, §8, §9 satır 122)

## Global Constraints

- "Kurallar ekrandan ayrı, tek paket. Zaman ve rastgelelik dışarıdan gelir": pakette `Math.random`, `Date`, DOM, metin yok; oyuncuya görünen her şey kod adı.
- Sonuç her motorda aynı: `**`, `Math.pow`, `Math.log*`, `Math.exp`, `Math.sin` yok; yalnız `+ − × ÷`, `Math.floor/round/min/max/imul`.
- Bugünkü Lite'a (`packages/lite-model`, `lite-league`, `apps/lite-web`, `ios-lite`) dokunulmuyor; iz `1.715b431c8dd229da` ve ana oyunun izi `40aa1c17a47b417d` aynı kalıyor.
- Deste 12 çeşit: üç aile (9) ve üç özel bina. Seviye en çok üç. Tahta 5×5, altı gün.
- Marj: pazardan %20, işlemesi yanında %55, tam zincir %85. "Yanında" dört komşu.
- Yıldız: geçemeyen 1, rakibi geçen 2, ikiye katlayan 3. Değer = kasa + 60 saatlik gelir.
- Robot ölçümü yaklaşık bir dakikada biter ve CI'da koşar.

## Review Focus

1. Tahta dolu, elde konabilecek kart yok → oyuncu geçebilir, şehir sonuna kadar gider (Task 4).
2. Bozuk ya da kötü niyetli hamle listesi (NaN, kesirli, sınır dışı, biten şehirde hamle) → sırası ve nedeniyle geri çevrilir, hata fırlatmaz (Task 5).
3. Ayakkabıcının stoğu: boşken satış, iki kez satış, taşınan bina, şehrin sonunda satılmamış stok → para ne kaybolur ne iki kez gelir (Task 4).
4. Kasa yetmiyor → hamle olmaz, kasa hiçbir yoldan eksiye inmez (Task 4).
5. Rakibin kuracağı yer kalmamış ya da bayraklı arsaya bina taşınmış → gece sorunsuz geçer (Task 4).

## Dosyalar

| Dosya | İşi |
|---|---|
| `packages/lite2-model/package.json`, `tsconfig.json`, `src/index.ts` | paket (`@capital/lite2-model`), `lite-model` ile aynı düzen |
| `src/rng.ts` | adlı, durumsuz rastgelelik sıraları |
| `src/content.ts` | binalar, arazi, kural, rakip, usta, plan, haber: sayılar ve kod adları |
| `src/city.ts` | tohumdan şehir: arazi, deste, kural, rakip; üç aday |
| `src/income.ts` | bir karonun ve şehrin geliri, nedenleriyle |
| `src/game.ts` | durum, hamleler, gün döngüsü, rakip, önizleme, sonuç |
| `src/journal.ts` | hamle denetimi ve baştan oynatma |
| `test/robots.ts` | robotlar (yalnız `src`'nin dışa açtıklarıyla oynar) |
| `test/balance.ts`, `tools/lite2-balance.mjs` | §8 ölçümü, dört süreçte; tutmayan hedefte çıkış kodu 1 |

---

### Task 1: Paket ve rastgelelik sıraları

**Files:** Create: `packages/lite2-model/{package.json,tsconfig.json,src/index.ts,src/rng.ts}`, `packages/lite2-model/test/rng.test.ts`. Modify: `package.json` (`typecheck`), `pnpm-lock.yaml`.

**Interfaces — Produces:**
```ts
export type StreamName = 'land' | 'deck' | 'hand' | 'color' | 'fashion' | 'news' | 'rival' | 'plans' | 'masters' | 'offers';
export interface Rng { next(): number; int(n: number): number; pick<T>(list: readonly T[]): T; shuffle<T>(list: readonly T[]): T[]; weighted<T>(list: readonly T[], weight: (x: T) => number): T }
export function stream(seed: number, name: StreamName, ...index: number[]): Rng;
```

- [ ] **1. Test (kırmızı):** `aynı tohum, ad ve sıra aynı zarı verir`; `sıralar birbirini etkilemez` (bir sıradan 100 zar çekmek ötekinin ilk zarını değiştirmez); `(gün 1, an 2) ile (gün 2, an 1) farklı`; `next() 0 ≤ x < 1 ve 10.000 zarın ortalaması 0,48–0,52`; `shuffle aynı öğeleri korur, girdiyi değiştirmez`.
- [ ] **2.** `node tools/run-tests.mjs lite2-model` → "bulunamadı/tanımsız" ile kırmızı.
- [ ] **3. Uygula:** tohum, ad ve sıra FNV-1a ile 32 bite iniyor, mulberry32 oradan başlıyor.
- [ ] **4.** Testler ve `pnpm typecheck` yeşil; `pnpm install --frozen-lockfile` temiz. Commit.

### Task 2: İçerik ve şehir

**Files:** Create: `src/content.ts`, `src/city.ts`, `test/city.test.ts`.

**Interfaces — Produces:**
```ts
export type FamilyId = 'bread' | 'coffee' | 'fashion' | 'leather';
export type SpecialId = 'house' | 'park' | 'turbine' | 'market';
export type BuildingId = 'wheat'|'mill'|'bakery'|'coffeefarm'|'roast'|'cafe'|'cotton'|'textile'|'boutique'|'ranch'|'tannery'|'shoe' | SpecialId;
export type LandId = 'water' | 'plaza' | 'fertile' | 'hill' | 'grove' | 'road';
export const BUILDINGS: Record<BuildingId, { family: FamilyId | null; role: 'raw'|'process'|'shop'|'special'; base: number; price: number }>;
export const CHAINS: Record<FamilyId, readonly [BuildingId, BuildingId, BuildingId]>;
export interface Pool { families: FamilyId[]; specials: SpecialId[] }
export interface City { seed: number; name: number; size: number; days: number; land: (LandId | null)[]; families: FamilyId[]; common: FamilyId; rare: FamilyId; specials: SpecialId[]; deck: BuildingId[]; rules: RuleId[]; rival: RivalId }
export function describeCity(seed: number, pool: Pool, ruleCount?: 1 | 2): City;
export function cityOffers(seed: number, pool: Pool, ruleCount?: 1 | 2): City[];
export function neighbours(i: number, size: number): number[];
```
Kararlar: deneme sayıları başlangıç; Moda'ya `cotton`, Deri'ye `ranch → tannery → shoe`. Bereketli toprak buğday ve pamuğu, tepe kahveyi, koru besi çiftliğini ×2,5 yapıyor; koruda park, tepede türbin iki kat. Meydandaki dükkân +%60, anayoldaki +%35. Pazar Yeri yanındaki her farklı dükkân türü için kendisi kazanıyor. Altı kural, üç rakip, sekiz usta (`cobbler` yeni), beş plan ve on iki haber denemeden.

- [ ] **1. Test (kırmızı):** 500 tohumda `deste 12 farklı bina, üç ailenin dokuzu ve üç özel`; `su 2–4 karo, bitişik ve kenarda`; `meydan her şehirde var`; `aynı tohum aynı şehir`; `dört aileden dört ayrı üçlü çıkıyor, her aile şehirlerin %65–85'inde`; `üç adayın rakibi, kuralı ve adı farklı`; `neighbours köşede 2, kenarda 3, içeride 4`.
- [ ] **2–4.** Kırmızı gör, uygula, yeşil gör, commit.

### Task 3: Gelir

**Files:** Create: `src/income.ts`, `test/income.test.ts`. (Durumun tipi burada, Task 4 onu kullanıyor.)

**Interfaces — Consumes:** Task 2. **Produces:**
```ts
export interface OwnTile { k: BuildingId; l: 1 | 2 | 3; color?: 0 | 1 | 2; stock?: number; since?: number }
export interface RivalTile { rival: true; copy: BuildingId | null; rate: number }
export type Tile = OwnTile | RivalTile;
export interface Live { id: NewsId; ready: boolean; tile: number }
export interface Board { city: City; tiles: readonly (Tile | null)[]; masters: readonly MasterId[]; day: number; live: Live | null; boost: PlanId | null }
export interface Reason { code: ReasonCode; how: 'margin' | 'add' | 'times'; value: number }
export interface TileIncome { rate: number; stocked: boolean; chain: 0 | 1 | 2; links: number[]; reasons: Reason[] }
export function tileIncome(b: Board, i: number, when?: 'now' | 'calm'): TileIncome;   // calm: haber, moda ve el ilanı yok
export function cityIncome(b: Board, when?: 'now' | 'calm'): { cash: number; stock: number; total: number; rates: number[] };
export function supplyOf(b: Board, i: number): number[];                              // [işleme, ham]
```
Kararlar: Butik günün rengindeyse ×2,2, değilse ×0,8, `calm`'da ×1. Ayakkabıcının geliri `stocked`: kasaya değil stoğa. Değirmenin yanındaki kafe +%20 (un).

- [ ] **1. Test (kırmızı), elle kurulmuş tahtalarla:** `yalnız fırın marjı .2, değirmenle .55, tarlasıyla .85, organize sanayide 1.1`; `aynı dükkân çoğalınca −%13, serbest pazarda düşmez`; `Deniz'in binası yanındaki dükkânı −%30`; `butik doğru renkte 2,2/0,8 kat fazla`; `ayakkabıcı stocked, cityIncome.cash'e girmez, total'e girer`; `grev marjı .2'ye indirir, hazırlıklıya dokunmaz`; `pazar yeri iki farklı dükkânla bir dükkândakinin iki katı`; `rate hiçbir tahtada eksi ya da NaN değil` (300 rastgele tahta); `reasons boş değil ve her kod listede`.
- [ ] **2–4.** Kırmızı gör, uygula, yeşil gör, commit.

### Task 4: Oyun

**Files:** Create: `src/game.ts`, `test/game.test.ts`.

**Interfaces — Consumes:** Task 1–3. **Produces:**
```ts
export interface Setup { seed: number; no: number; pool: Pool; masters: MasterId[]; rules: 1 | 2; fixedHands: boolean }
export interface Card { k: BuildingId; color?: 0 | 1 | 2 }
export type Phase = 'paper' | 'card' | 'done' | 'night' | 'end';
export interface Game extends Board { setup: Setup; phase: Phase; part: 0 | 1 | 2; cash: number; hand: Card[]; deals: number; extra: number; freshLeft: number; movesLeft: number; placed: number; paper: { ids: NewsId[]; ready: NewsId | null; truth: NewsId; fake: NewsId | null }; plans: PlanId[]; rival: { cash: number; next: number | null } }
export type Move =
  | ['ready', number] | ['place', number, number] | ['pass'] | ['extra'] | ['fresh']
  | ['move', number, number] | ['buyout', number] | ['sell', number] | ['next'] | ['sleep', number];
export type Refusal = 'phase' | 'cash' | 'tile' | 'card' | 'limit' | 'empty';
export function newGame(setup: Setup): Game;
export function apply(game: Game, move: Move): { ok: true; game: Game; events: GameEvent[] } | { ok: false; reason: Refusal };
export function preview(game: Game, card: number, tile: number): { cost: number; delta: number; own: TileIncome; others: number[] } | null;
export function cardPrice(game: Game, k: BuildingId, level: number): number;
export function handAt(setup: Setup, city: City, day: number, part: number, deal: number, size: number): Card[]; // düzeltmesiz sıra
export function stockWorth(game: Game, tile: number): number;
export function result(game: Game): { value: number; rival: number; stars: 1 | 2 | 3 };
```
Kararlar:
- `next` geliri yazıp bir sonraki ana geçiyor; öğlen haber gerçek oluyor; akşamdan sonra `night`. `sleep` geceyi ve rakibi işletiyor.
- El: `(gün, an, kaçıncı dağıtım)` sırasından destenin karışık dizilişi, ilk üçü el. Holdingde iki düzeltme: hiçbiri uymuyorsa sonuncunun yerine dizilişteki ilk uyan, hiçbiri alınamıyorsa ilk alınabilen. `fixedHands`'te düzeltme yok.
- Stok: `rate × saat` birikiyor; satış çarpanı bekleme gününe göre 1 / 1,25 / 1,5 / 1,75 (en çok üç gün), `school` haberinde ayrıca ×2 (hazırsan ×3). Şehir bitince kalan stok kendi çarpanıyla satılıyor.
- Butik kartı renkle geliyor; aynı dükkâna konunca rengi yeni kartınki oluyor.
- `apply` girdiyi değiştirmiyor.

- [ ] **1. Test (kırmızı):** `yeni şehir: gazete, 190 ₺, 1. gün sabah`; `altı gün sonunda phase 'end'` (yalnız ready/pass/next/sleep ile, 50 tohum); `el: ilk elde dükkân, tedarikçisi ve özel bina`; `ortadaki ellerde en az biri uyar ve alınabilir` (holding, 200 tohum); `fixedHands: iki ayrı oyuncu her günün her anında aynı eli, haberi ve gece planlarını görür` (200 tohum, %100); `aynı an içinde yenileme ötekinin sonraki elini değiştirmez`; `yıldız sınırları 1/2/3`; `önizlemenin delta'sı koyduktan sonraki calm farkına eşit`; `apply girdiyi değiştirmez` (derin dondurulmuş durumla).
- [ ] **2. Test (Review Focus):** `tahta dolu ve hepsi 3. seviyeyken pass ile sona varılır`; `boş stok 'empty', ikinci satış 'empty'`; `taşınan ayakkabıcının stoğu ve günü kalır`; `satılmamış stok sonda değere giriyor`; `kasa 0'ken place/extra/fresh/buyout 'cash'`; `500 rastgele oyunda kasa hiç eksi değil`; `bayraklı arsaya taşınan binadan sonra gece geçer, rakip başka yere kurar`; `boş arsa kalmayınca rakip kurmaz`.
- [ ] **3–5.** Kırmızı gör, uygula, yeşil gör, commit.

### Task 5: Kayıt ve baştan oynatma

**Files:** Create: `src/journal.ts`, `test/journal.test.ts`.

**Interfaces — Consumes:** Task 4. **Produces:**
```ts
export const JOURNAL = { maxMoves: 600 };
export function validMove(x: unknown): x is Move;
export function validSetup(x: unknown): x is Setup;
export function replay(setup: Setup, moves: readonly unknown[]): { ok: true; game: Game } | { ok: false; at: number; reason: Refusal | 'shape' | 'long'; game: Game };
```

- [ ] **1. Test (kırmızı):** `200 rastgele oyun: hamlelerden oynatılan durum ötekiyle birebir aynı`; `JSON'dan geçen günlük de aynı`; `bozuk hamleler ('place',NaN,2), ('place',0.5,2), ('move',-1,3), ['uçur'], null, biten şehirde 'next' → ok:false, doğru sıra, hata fırlatmaz`; `601 hamle 'long'`; `validSetup: boş aile, dört usta, bilinmeyen ad, kesirli tohum reddedilir`; `örnek oyunun özeti GOLDEN ile aynı` (kural değişince bilerek güncellenir; mesajı bunu söylüyor).
- [ ] **2–4.** Kırmızı gör, uygula, yeşil gör, commit.

### Task 6: Robotlar, ölçüm ve denge

**Files:** Create: `test/robots.ts`, `test/balance.ts`, `tools/lite2-balance.mjs`. Modify: `package.json` (`lite2:balance`), `.github/workflows/ci.yml` (`check` işine "Lite 2 dengesi" adımı), `src/content.ts` (sayılar).

**Interfaces — Consumes:** yalnız `src/index.ts`. **Produces:**
```ts
export type RobotName = 'novice' | 'average' | 'planner' | 'bread' | 'coffee' | 'fashion' | 'leather' | 'neighbour';
export function playCity(setup: Setup, robot: RobotName): { game: Game; stars: 1|2|3; value: number; rival: number; mainFamily: FamilyId | null; hands: number; dead: number; picks: number };
```
`novice` gördüğü 2, `average` 5 seçenekten iyisini alıyor; `planner` bütün seçenekleri tartıyor; aile robotları `planner` gibi ama kendi ailesine öncelik veriyor; `neighbour` özel binalara.

**Ölçülenler ve geçme sınırı** (§8):

| Denetim | Sınır |
|---|---|
| Dört ailenin planları ve `planner`: ortanca değerin en iyisiyle en kötüsü | en çok %25 fark (her aile planı kendi destede olduğu şehirlerde, `planner`'a oranla) |
| Kazanan planın ana ailesi, destede olduğu şehirlerde | her aile %20–50 |
| Akıllı robotta oynanamayan el | < %1 |
| `novice`, 1.–3. şehir | en az %25 iki yıldız ve üstü |
| `planner`, 1. ve 5. şehir (ustasız ve üç ustayla) | en çok %75 üç yıldız |
| Bir şehirde kart | ortalama 18–47 |

- [ ] **1.** Robotları ve tabloyu yaz; `node tools/lite2-balance.mjs` çalışsın, bugünkü sayılarla hangi hedefin tutmadığını göstersin.
- [ ] **2.** Yalnız `src/content.ts`'deki sayıları değiştirerek hedefleri tuttur; her değişikliğin nedenini satırında tek cümleyle yaz. Ayar tohumları ile son ölçümün tohumları ayrı (ezber olmasın).
- [ ] **3.** Kasten bozulan bir sayıyla (`BUILDINGS.shoe.base` × 3) betiğin kırmızı verdiğini gör, geri al.
- [ ] **4.** `pnpm lite2:balance`'ı CI'a ekle; süre ≤ 90 sn. GOLDEN'ı güncelle. Commit.

### Task 7: Belgeler ve PR

**Files:** Modify: `docs/DURUM.md` (Tur 122), `docs/YOL-HARITASI.md`, `docs/LITE-2-TASARIMI.md` (§4.3'te denemeden farklar, ölçülen sayılar), `README.md` (paket listesi varsa).

- [ ] **1.** Bütün denetimler: `pnpm typecheck`, `pnpm test`, `pnpm lite2:balance`, ana oyunun izi.
- [ ] **2.** Yeni bir okuyucuya bütün dalı incelet (superpowers:requesting-code-review), gerçek bulguları önce kırmızı testle düzelt.
- [ ] **3.** PR'ı aç, Codex ve CI'ı izle.
