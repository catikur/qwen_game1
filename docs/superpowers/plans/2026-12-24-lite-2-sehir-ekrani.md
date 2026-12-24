# Lite 2 · Tur 123: şehir ekranı — yapım planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lite 2'nin bir şehri `/lite2/` adresinde, üç boyutlu sahnede, dokunarak baştan sona oynanıyor; ilk şehir oyunu öğretiyor.

**Architecture:** Yeni uygulama `apps/lite2-web`. Kurallar `@capital/lite2-model`'de kalıyor; uygulamanın karar veren parçaları (oturum, seçim, gösteri, ders, metin) DOM bilmeyen saf modüller ve Node'da sınanıyor. Sahne (three.js) komut alıyor, kural bilmiyor; paneller React.

**Tech Stack:** TypeScript 5.9, React 19, three 0.185 (ikisi depoda var), Vite 7, `node:test`, Playwright (CI'da 1.56.1).

**Spec:** `docs/LITE-2-TASARIMI.md` (§4.1–4.4, §4.7, §5, §6 bütçe ve kayıt, §7 adres, §9 satır 123)

## Global Constraints

- Şehir ekranın en az yarısı. Yakınlaştırma yok; kamera sabit açı, yana kaydırınca biraz döner.
- "Hiçbir arsa 'en iyi' diye işaretlenmiyor."
- "Renge dayanan her şeyin (Butik'in rengi, rakibin bayrağı) bir de şekli olur."
- "Ekranda hareket yokken sahne çizilmez, pil için."
- İlk açılış yazı tipleriyle en çok 500 KB (sıkıştırılmış). Sahnede en çok 200 çizim çağrısı ve 250 bin üçgen.
- İnternet şart değil. Kayıt = kurulum + hamleler; her hamle anında kaydediliyor.
- İlk şehir dört gün, iki aile, bir özel bina; metin en çok iki kısa cümle; "Atla" var.
- Metinlerin hepsi `src/text/tr.ts`'te (İngilizce ve Almanca Tur 129'da aynı tipe yazılacak). Oyuncuya kod adı, iç terim görünmüyor.
- `apps/lite-web`, `packages/lite-model`, `ios-lite` değişmiyor; ana oyunun izi `40aa1c17a47b417d`, Lite'ınki `1.715b431c8dd229da`, Lite 2'nin altın değeri `f8768e8837d5e902` aynı kalıyor.
- Testler canlı sunucuya gitmiyor; bu uygulama hiçbir sunucuya istek atmıyor.

## Kapsam dışı

Usta seçimi, sermaye ve harita (126); ses paketi, titreşim, uzmanlık (125); öbür dört aile (124); renk körü paleti ve iki dil (129). Geçici çözüm: ilk şehirden sonra dört aile ve dört özel binanın hepsi açık sayılıyor, sıradaki şehir üç aday arasından seçiliyor.

## Review Focus

1. Animasyon sürerken art arda dokunuş, iki parmak, sürüklerken ekran dönmesi → tek hamle işleniyor, sonra ekran kendine geliyor (Task 5, 9).
2. Sayfa gösterinin ortasında kapanıyor ya da yenileniyor → son hamle kayıtlı, ekran doğru yerden açılıyor (Task 2, 9).
3. Bozuk, eski kurallı ya da yazılamayan kayıt (özel pencere, dolu depo) → oyun açılıyor; oynanabilen hamleler korunuyor (Task 2).
4. Aynı oyun iki sekmede → biri ötekinin hamlesini ezmiyor (Task 2, 9).
5. Üç boyutlu çizim yok ya da oyun sürerken bağlam kayboluyor → anlaşılır mesaj, geri gelince şehir yerinde (Task 6, 9).

## Dosyalar

| Dosya | İşi |
|---|---|
| `packages/lite2-model/src/{content,city,game,journal}.ts` | şehir türü `first` ve açılış takvimi |
| `apps/lite2-web/{package.json,tsconfig.json,vite.config.ts,index.html}`, `public/` | uygulama, yazı tipleri (woff2), simge, manifest, `sw.js` |
| `src/session.ts` | kayıt, hamle, şehirden şehre geçiş |
| `src/pick.ts` | seçim: kart, arsa, bilgi, taşıma; arsaların işaretleri |
| `src/cues.ts` | iki durumun farkından gösteri sırası |
| `src/lesson.ts` | ilk şehrin dersleri |
| `src/text/tr.ts`, `src/text/format.ts` | metinler; para, yüzde |
| `src/scene/{bake,shapes,buildings,ground}.ts` | geometri (WebGL'siz, Node'da ölçülebilir) |
| `src/scene/stage.ts` | çizici, kamera, ışık, işaret, efekt, dokunuş |
| `src/show.ts` | gösteri sırasını sahnede oynatır |
| `src/{App,Header,Panel,Sheets,Board}.tsx`, `src/style.css`, `src/sound.ts` | ekran |
| `tools/lite2-web-e2e.mjs` | üç ekran boyunda dokunarak bütün şehir; bütçeler; kareler |

---

### Task 1: Kural paketinde ilk şehir

**Files:** Modify: `packages/lite2-model/src/{content,city,game,journal}.ts`, `test/{play,balance}.ts`. Test: `packages/lite2-model/test/first.test.ts`.

**Interfaces — Produces:**
```ts
export const CITY_KINDS = ['first', 'town'] as const; export type CityKind = (typeof CITY_KINDS)[number];
/** Neyin kaçıncı günde açıldığı. */
export const CITY_PLAN: Record<CityKind, { days: number; families: number; specials: number; opens: { paper: number; rival: number; plans: number } }>;
//   first: 4 gün, 2 aile, 1 özel, { paper: 2, rival: 3, plans: 4 } · town: 6, 3, 3, { 1, 1, 1 }
interface Setup { kind: CityKind; … }     interface City { kind: CityKind; opens: …; … }
export const FIRST_CITY: Setup;           // sabit tohum; herkesin ilk şehri aynı
```

- [ ] **1. Test (kırmızı):** `ilk şehir dört gün, yedi çeşit kart, kuralsız`; `1. gün gazete yok: oyun kartla açılıyor`, `2. gün gazeteyle`; `rakip 3. günün sabahına kadar bayrak dikmiyor, ilk binası 3. gece`; `1–3. gece plan yok: ['sleep', 0] düz gece, plan etkisi yok`, `4. gece iki plan`; `FIRST_CITY'de ilk el Fırın, Değirmen, Evler; rakip Kemal`; `validSetup ilk şehirde tam iki aile ve bir özel ister, kasabada üç`; `ilk şehir baştan oynatılınca aynı`.
- [ ] **2.** `node tools/run-tests.mjs lite2-model` → yeni testler kırmızı.
- [ ] **3. Uygula.** `startDay`: gazete kapalıysa doğrudan `card` ve el; `turnOut` gazete yoksa hiçbir şey; `chooseSite` rakip açılmadıysa null; `sleep` planlar boşken yalnız 0'ı kabul eder. Tohum: ilk eli, rakibi ve arazisi istenen gibi olan ilk tohum (`$S` altında aranıp sabitleniyor).
- [ ] **4. Denge:** `balance.ts`'e `ilk şehir` grubu: 80 oyuncu (robotun zarı `player`), `novice` ≥%60 iki yıldız ve üstü, `planner` ≥%80 üç yıldız. Tutmazsa rakibin ilk şehirdeki gücü ayarlanıyor.
- [ ] **5.** Birim + `pnpm lite2:balance` yeşil, GOLDEN aynı. Commit.

### Task 2: Uygulama iskeleti ve oturum

**Files:** Create: `apps/lite2-web/{package.json,tsconfig.json,vite.config.ts,index.html,src/main.tsx,src/session.ts}`, `apps/lite2-web/test/session.test.ts`. Modify: kök `package.json` (`typecheck`, `lite2:web`, `lite2:web-build`), `pnpm-lock.yaml`.

**Interfaces — Produces:**
```ts
export interface Disk { read(): string | null; write(text: string): boolean }
export interface Sold { no: number; name: number; value: number; rival: number; stars: 1 | 2 | 3 }
export interface Settings { sound: 0 | 1 | 2 | 3; text: 0 | 1 | 2; calm: boolean }
export class Session {
  constructor(disk: Disk, root: () => number);
  readonly game: Game | null;               // null: sıradaki şehir seçiliyor
  readonly sold: readonly Sold[]; readonly settings: Settings; readonly no: number;
  play(move: Move): { ok: true; before: Game; after: Game } | { ok: false; reason: Refusal };
  offers(): City[]; open(city: City): void; skip(): void; leave(): void; restart(): void;
  set(patch: Partial<Settings>): void;
  reload(): void;                           // başka sekme yazdı
  subscribe(fn: () => void): () => void;
}
```

- [ ] **1. Test (kırmızı):** `ilk açılış ilk şehir`; `hamle anında diske yazılıyor, yeni oturum aynı yerden`; `şehir satılınca bir kez kaydediliyor, yeniden açılınca iki kez değil`; `Atla: üç aday, 1. şehir`; `ilk şehirden sonra no 2 ve adaylar dört aileden`; `adaylar yenilemeyle değişmiyor`; `bozuk JSON, yanlış sürüm, geçersiz kurulum → ilk şehir`; `ortasında geçersiz hamle olan günlük → ondan öncesi korunuyor`; `yazılamayan disk → oyun sürüyor`; `başka sekmenin kaydı: reload onu alıyor`, `eski sekmenin hamlesi yeni kaydı ezmiyor` (yazmadan önce diskteki son yazıyla karşılaştırıyor; farklıysa hamleyi uygulamadan yeniden okuyor, `reason: 'stale'`).
- [ ] **2–4.** Kırmızı → uygula → yeşil. Anahtar `cf-lite2`, biçim `{ v: 1, root, setup, moves, sold, settings }`. Commit.

### Task 3: Metinler ve sayılar

**Files:** Create: `src/text/{tr,format}.ts`, `test/text.test.ts`.

**Interfaces — Produces:** `money(x)`, `signed(x)`, `percent(x)`; `tr.building[id] → { name, note }`, `tr.land`, `tr.rule`, `tr.rival → { name, job, note }`, `tr.news → { name, plain, ready }`, `tr.plan`, `tr.reason[code](value)`, `tr.city[0..11]`, `tr.color[0..2]`, `tr.ui.*`; `export type Text = typeof tr`.

- [ ] **1. Test (kırmızı):** `money: 0, 999, 9.999, 12,3 B, 262 B, 1,25 M, −4.200, 999.999 → 1 M` (1000 B görünmüyor); `her binanın, haberin, planın, nedenin adı ve notu var ve boş değil`; `ayarın ve kuralın notundaki sayılar modelin sayılarıyla aynı` (metin sayıyı `EFFECT`, `NEWS`, `PLAN_EFFECT`'ten alıyor); `ders metinleri en çok iki cümle ve 110 harf`; `on iki şehir adı farklı`.
- [ ] **2–4.** Kırmızı → uygula → yeşil. Commit.

### Task 4: Seçim, gösteri sırası, dersler

**Files:** Create: `src/{pick,cues,lesson}.ts`, `test/{pick,cues,lesson}.test.ts`.

**Interfaces — Produces:**
```ts
export interface Pick { card: number | null; tile: number | null; info: number | null; moving: number | null }
export function tapCard(g: Game, p: Pick, card: number): Pick;
export function tapTile(g: Game, p: Pick, tile: number | null): { pick: Pick; move?: Move; refused?: 'cash' | 'tile' };
export type Mark = 'open' | 'grow' | 'chosen' | 'helps' | 'hurts';
export function marks(g: Game, p: Pick): [number, Mark][];
export type Cue =
  | { t: 'tile'; i: number; how: 'drop' | 'grow' | 'gone' } | { t: 'moved'; from: number; to: number }
  | { t: 'linked'; shop: number; supply: number[]; full: boolean }
  | { t: 'earn'; night: boolean; hours: number; total: number; tiles: [number, number][] }
  | { t: 'light'; to: 'morning' | 'noon' | 'evening' | 'night' } | { t: 'news'; id: NewsId; ready: boolean }
  | { t: 'rival'; i: number | null; why: 'flag' | 'elsewhere' | 'none' } | { t: 'claimed' } | { t: 'sold' };
export function cues(before: Game, move: Move, after: Game): Cue[];
export function links(g: Game): { from: number; to: number; family: FamilyId }[];   // araç gidecek komşular
export interface Lesson { id: string; text: string; tiles: number[] }
export function lesson(g: Game, placed: number): Lesson | null;
```

- [ ] **1. Test (kırmızı):**
  - pick: `kart seçili + boş arsa → önizleme; aynı arsaya ikinci dokunuş → place`; `parası yetmeyen arsa seçilir ama kurulmaz (refused cash)`; `aynı karta dokununca bırakılır`; `kart seçili değilken dolu arsa → bilgi`; `taşıma: hedefe dokunuş → move, suya → refused`; `marks hiçbir arsayı "en iyi" diye ayırmıyor: aynı durumdaki boş arsaların işareti aynı`.
  - cues: rastgele 40 oyunda her hamlede `earn.total` kasadaki farka eşit, `tiles` toplamı ona eşit; `zincir tamamlanınca linked full bir kez, aynı zincirde yeniden değil`; `bekçi: rival elsewhere`; `rakip kuramayınca none`; `bayraklı arsaya kurunca claimed`; `son gece sold en sonda`.
  - lesson: `yalnız ilk şehirde`; `1. gün: kart seç → komşu (Fırın kuruluysa değirmenin gösterilecek arsaları Fırın'ın boş komşuları)`; `2. gün gazete`, `3. gün bayrak`, `4. gün satış`; `başka şehirde null`.
- [ ] **2–4.** Kırmızı → uygula → yeşil. Commit.

### Task 5: Sahnenin geometrisi

**Files:** Create: `src/scene/{bake,shapes,buildings,ground}.ts`, `test/scene.test.ts`.

**Interfaces — Produces:**
```ts
export type Skin = 'matte' | 'shiny' | 'windowOn' | 'windowOff';      // dört ortak malzeme; renk köşede
export function bake(group: Group): Group;                             // malzeme başına bir ağ; dönen parça ayrı
export function building(k: BuildingId, level: Level, color?: Color): Group;   export function rivalBuilding(copy: BuildingId | null): Group;
export function ground(land: readonly (LandId | null)[], size: number): Group; export function truck(color: string): Group;
export const FAMILY_COLOR: Record<FamilyId | 'special', string>;
```

- [ ] **1. Test (kırmızı):** `her bina her seviyede çiziliyor, seviyeler birbirinden farklı yükseklikte ya da parçada`; `butiğin üç renginin tabelası üç ayrı şekil` (köşe sayısı farklı); `rakibin binası bayraklı`; `binalar arsasından taşmıyor` (|x|,|z| ≤ .5); `bütçe: 25 arsası en ağır binayla dolu tahta + 12 araç ≤ 250.000 üçgen ve gölgeyle birlikte ≤ 200 ağ`.
- [ ] **2–4.** Kırmızı → uygula (denemenin modelleri başlangıç; yeni: Pamuk, Besi, Tabakhane, Pazar Yeri, koru, anayol; her binanın damında simge; zemine yakın köşeler biraz koyu) → yeşil. Commit.

### Task 6: Sahne

**Files:** Create: `src/scene/stage.ts`, `src/show.ts`, `src/sound.ts`, geçici olmayan geliştirme sayfası yok. Doğrulama Task 9'un tarayıcı testinde.

**Interfaces — Produces:**
```ts
export interface Insets { top: number; right: number; bottom: number; left: number }
export function createStage(canvas: HTMLCanvasElement, calm: () => boolean): Stage;   // WebGL yoksa hata fırlatır
interface Stage {
  city(g: Game): void; tile(i: number, t: Tile | null, how: 'set' | 'drop' | 'grow'): Promise<void>;
  light(to: Light, ms: number): Promise<void>; marks(list: [number, Mark][], hint: number[]): void;
  ghost(card: Card | null, level: Level, i: number | null): void; flag(i: number | null): void; roads(list: Link[]): void;
  goods(from: number, to: number, color: string): void; glow(tiles: number[], bad?: boolean): void; confetti(i: number): void;
  portraits(): Map<string, string>; pick(x: number, y: number): number | null; at(i: number, height: number): [number, number];
  turn(dx: number): void; layout(insets: Insets): void; wake(): void; hurry(): void; onView(fn: () => void): void;
  stats(): { frames: number; calls: number; triangles: number }; dispose(): void;
}
export function show(stage: Stage, cues: Cue[], after: Game, say: (text: string) => void, float: (i: number, text: string) => void): Promise<void>;
```
Kurallar: hareketli bir şey yoksa kare istenmiyor; çevre hareketi (araç, kanat) son dokunuştan 8 sn sonra yavaşlayıp duruyor; `calm` iken hiç yok. Gösteri sırasında dokunuş hızlandırıyor (`hurry`). Bağlam kaybolursa geri gelince yeniden çiziyor.

- [ ] Uygula, `tsc -p apps/lite2-web` temiz, commit.

### Task 7: Ekran

**Files:** Create: `src/{App,Header,Panel,Sheets,Board}.tsx`, `src/style.css`, `public/fonts/*.woff2`.

- [ ] **1.** Üst çubuk: kasa, saatlik gelir, gün ve an, pay çubuğu, bugünün haberi, moda günleri rengi (şekliyle; akşam yarınınki), menü.
- [ ] **2.** Alt panel: el (3 ya da 5 kart), önizleme, bina/arsa/rakip bilgisi, taşıma, an sonu düğmeleri. Kartı sürükleyip arsaya bırakma, parmağın üstünde fark ve fiyat etiketi.
- [ ] **3.** Sayfalar: gazete, gece planı, satış (yıldız, karşılaştırma, özet), sıradaki şehir, menü (ses 4 düzey, yazı boyu 3, hareketi azalt, baştan başla).
- [ ] **4.** `Board`: tahtanın üstünde görünmeyen 25 düğme (klavye ve ekran okuyucu; adı arsanın ve binanın adı, geliri), `role="status"` bildirimleri. Yatay telefonda panel sağda.
- [ ] **5.** Yazı tipleri: Fredoka 600, Nunito 600 ve 800, Latin + Türkçe + Almanca alt küme woff2 (`tools/make-cam-fonts.py`'nin yöntemi). Commit.

### Task 8: İlk şehrin öğretmesi

- [ ] Ders metni panelin üstünde balonda, gösterdiği arsalar tahtada yanıp sönüyor; ilk gün yenileme ve ek kart düğmeleri yok; "Atla" menüde ve ilk ders balonunda. Task 4'ün `lesson`'ı kaynak. Commit.

### Task 9: Uçtan uca, CI ve yayın

**Files:** Create: `tools/lite2-web-e2e.mjs`, `apps/lite2-web/public/{sw.js,manifest.webmanifest,icon.png}`. Modify: `.github/workflows/{ci,pages}.yml`, kök `package.json` (`lite2:web-e2e`), `apps/web/pwa/plugin.mjs` (`lite2/` önbelleğe girmiyor) ve testi.

- [ ] **1.** 360×640, 390×844, 820×1180'de yalnız dokunuşla: ilk şehir baştan sona, satış, ikinci şehrin ilk günü. Kartlar bir boyda dokunup dokunarak, birinde sürükleyerek. Her karede: yatay taşma yok, düğmeler ≥44 px, metinler taşmıyor, şehre kalan yükseklik ≥ ekranın yarısı (kart anında).
- [ ] **2.** `sayfa gösteri ortasında yenilenince aynı durum`; `iki sekme`; `boşta 9 sn sonra kare sayısı artmıyor`; `en dolu tahtada ≤200 çağrı, ≤250.000 üçgen`; `ilk açılışın dosyaları gzip'le ≤500 KB`; `çevrimdışı yeniden açılış`; `WebGL'siz açılış anlaşılır mesaj`; `bağlam kaybı`; `klavye ile bir kart`; konsolda hata yok; dış adrese istek yok.
- [ ] **3.** CI'da ayrı iş `lite2-web`; Pages'te `dist/lite2`. Commit.

### Task 10: Belgeler

- [ ] `docs/DURUM.md` Tur 123, `docs/YOL-HARITASI.md` (122 → #154, 123), tasarım belgesinde değişen satırlar (§4.7 ilk şehrin ayrıntıları). Commit.

## Bitiş

`pnpm typecheck`, `pnpm test`, `pnpm lite2:balance`, `node tools/lite2-web-e2e.mjs`, `node tools/lite-web-e2e.mjs` çıkış 0; izler değişmemiş. Kareler gözle incelendi.
