# Tur 124 · Lite 2'nin kalan dört ailesi ve dört özel binası — uygulama planı

> **Uygulayana:** ZORUNLU ALT BECERİ: superpowers:executing-plans. Adımlar `- [ ]` ile izleniyor.

**Amaç:** Teknoloji, Enerji, Otomotiv, Havacılık ile Depo, Reklam Panosu, Liman, Belediye oynanıyor; sekiz ailenin hiçbiri ölü değil.

**Yapı:** Kurallar `packages/lite2-model`'in tablolarına ve `tileIncome`'a ekleniyor; yeni kurallar yalnız yeni binalar varken çalışıyor, eski destelerle oynanan şehirler aynı kalıyor. Ekran (`apps/lite2-web`) binayı listeden okuduğu için yalnız metin, model, hediye kartın işareti ve akşam satışının gösterisi ekleniyor.

**Araçlar:** TypeScript 5.9, node:test, three 0.185, React 19, Playwright.

**Belge:** `docs/LITE-2-TASARIMI.md` §4.2, §4.3, §8, §9 (satır 124).

## Genel kısıtlar

- Şehrin destesi: üç aile (9) + üç özel bina = 12 çeşit.
- Marj: pazardan %20, işlemesi yanında %55, tarlasına kadar %85.
- Sekiz ailenin her biri, destede olduğu şehirlerin en az %20'sinde ana aile; hiçbiri %50'yi geçmiyor. Planların farkı en çok %25. Oynanamayan el %1'in altında. Mevcut öbür denetimler yeşil.
- Eski desteyle (dört aile, dört özel) kurulan şehir ve kayıt **aynı** oynanıyor: Lite 2 izi `f8768e8837d5e902` değişmiyor. Ana oyun `40aa1c17a47b417d`, Lite `1.715b431c8dd229da` değişmiyor.
- Kart notu ≤ 46, bina adı ≤ 15 harf. Metin sayıyı modelden alıyor.
- Bina arsasından taşmıyor (±0,5), 1,6'dan alçak; dolu tahta ≤ 200 çağrı, ≤ 250.000 üçgen.
- Kapsam dışı: yeni haber, usta, uzmanlık, rakip, kural, gece planı (125), açılım (126), İngilizce ve Almanca (129).

## Review Focus

1. Tur 123'te başlanmış şehir (dört aileli deste) yeni sürümle açılınca → aynı el, aynı kasa, hamleler duruyor (Task 2, 6).
2. Tek olabilen bina (Havayolu, Belediye) kuruluyken eli onlarla dolduran dağıtım → oynanamayan kart gelmiyor (Task 2).
3. Liman, kıyısız ya da kıyısı dolu şehirde → kart ele gelmiyor, seçilince neden yer olmadığı belli (Task 2, 4).
4. Hediye kart üçüncü seviyeye ya da ikinci seviyenin üstüne konunca → fiyatı ve gelen seviye önizlemede ne yazıyorsa o (Task 2, 4).
5. Oto Bayi taşınınca, satılmadan şehir bitince ya da grev günü → birikmiş mal kaybolmuyor (Task 2).

---

### Task 1: Gelir kuralları

**Files:** Modify `packages/lite2-model/src/{content,income}.ts`; Test `packages/lite2-model/test/income.test.ts`

**Interfaces — Produces:**
- `FAMILY_IDS` sonuna `'tech','energy','auto','aviation'`; `SPECIAL_IDS` sonuna `'depot','billboard','harbor','cityhall'` (sıra eski desteleri koruyor).
- `CHAINS`: `tech: ['silicon','chipfab','electronics']`, `energy: ['solar','grid','powershop']`, `auto: ['mine','parts','dealer']`, `aviation: ['alloy','assembly','airline']`.
- `SOIL`: silicon → hill, solar → fertile, mine → hill, alloy → road.
- `GOODS: Partial<Record<BuildingId, readonly BuildingId[]>>`: dealer ← textile, tannery, chipfab; airline ← chipfab, roast; cafe ve boutique ← airline. (Kafenin unu eski `flour` nedeniyle kalıyor.)
- `UNIQUE: readonly BuildingId[] = ['airline','cityhall']`.
- `EFFECT` ekleri: `goods` 0.2, `power` 0.25, `billboard` 0.2, `harbor` 0.1, `dealerKinds` 0.2, `airlineKinds` 0.35, `depot` 0.2.
- Neden kodları: `goods`, `power`, `billboard`, `harbor`, `processKinds`, `shopKindsCity`, `depot`.
- `tileDistance(a, b, size): number` (Manhattan) `city.ts`'te.

Kurallar: Depo'ya değen binalar zincirde birbirine komşu sayılıyor. Şebeke, iki karoya kadar her **başka** işlemeyi elektrikliyor; elektrikli işlemeden mal alan dükkân ve işlemenin kendisi `power` alıyor. Yanında Şebeke olan Evler müşteri göndermiyor. Pano aynı satır ve sütundaki dükkânlara, Liman bütün dükkânlara (`supportLevel` ile büyüyor). Havayolu şehirdeki her farklı başka dükkân türü, Oto Bayi her farklı başka işleme türü için artıyor.

- [ ] **Test:** her kural için bir test (elle kurulan 5×5 tahta, tam sayı beklentisi) ve "yeni bina yokken eski sonuç aynı" testi. Çalıştır: `node tools/run-tests.mjs lite2-model` → yeni testler kırmızı.
- [ ] **Uygula**, yeşil; eski iz `f8768e8837d5e902` aynı. Commit.

### Task 2: Akış kuralları

**Files:** Modify `packages/lite2-model/src/game.ts`; Test `packages/lite2-model/test/{game,journal}.test.ts`

**Interfaces — Produces:**
- `Card.up?: true` (hediye kart: iki seviye birden, tek seviyenin fiyatına), `Game.gift: boolean` (bugünün hediyesi duruyor mu).
- `levelAfter(card: Card, old: number): Level` — `min(3, old + (up ? 2 : 1))`; `place`, `preview` ve robotlar bunu kullanıyor.
- `canPlace` → tek olan binanın ikincisi ve kıyıda olmayan Liman `false`.

Kurallar: Elektronikçi varken, günün hediyesi durdukça her dağıtılan elde bir kart `up`; hangisi olduğu `stream(seed,'gift',day,part,deal)`'dan, iki seviye alabilen kartlar arasından. Konunca o gün biter. Oto Bayi stoklar, akşam bitince kendiliğinden satar; gece ve sabah kazandığı ertesi akşama kalır; şehir bitince kalan satılır. Belediye'nin her seviyesi günde bir taşıma ekler (o gün kurulunca hemen).

- [ ] **Test:** hediye (var, yok, bir kez, üçüncü seviyeyi aşmıyor, fiyat), tek bina, Liman, akşam satışı, son gece, taşıma hakkı; dört aileli kayıt aynı oynuyor. Kırmızı → uygula → yeşil. Commit.

### Task 3: Robotlar ve denge

**Files:** Modify `packages/lite2-model/test/{robots,balance}.ts`, `src/content.ts` (yalnız sayılar)

- [ ] Robotlar: yeni aile planları, hediye kartın seviyesi, `potential`'a Depo ve Havayolu. `mainFamily` stoklu geliri de sayıyor.
- [ ] `--seeds=tune` ile ayarla: sekiz aile %20–50, planların farkı ≤ %25, eski denetimlerin hepsi. Sonra `pnpm lite2:balance` (başka tohumlar) → çıkış 0. Süre ≤ 60 sn. Commit.

### Task 4: Metin ve panel

**Files:** Modify `apps/lite2-web/src/text/tr.ts`, `Panel.tsx`, `cues.ts`, `pick.ts`, `style.css`; Test `test/{text,cues,pick}.test.ts`

- [ ] Ad, not, neden, aile, arazi notları; hediye kartın "2. seviye" işareti kartta ve önizlemede; akşam satışının paraları; "bu binadan bir tane olur" ve "yalnız kıyıya" iletileri. Kırmızı → yeşil. Commit.

### Task 5: Modeller

**Files:** Modify `apps/lite2-web/src/scene/{buildings,stage}.ts`; Test `test/scene.test.ts`

- [ ] 16 bina × 3 seviye, dört aile rengi, rakibin yeni dükkân kopyaları. Bütçe testleri yeşil. Portreler ve dolu tahta gözle incelendi. Commit.

### Task 6: Tarayıcı, belgeler

**Files:** Modify `apps/lite2-web/test/saves.ts`, `tools/lite2-web-e2e.mjs`, `docs/{DURUM,YOL-HARITASI,LITE-2-TASARIMI}.md`

- [ ] Sahne `yeni-aileler`: sekiz ailenin binalarıyla dolu tahta, hediye kart konuyor, akşam satışı geliyor; Tur 123'ün kaydı açılıyor. Commit.

## Bitiş

`pnpm typecheck`, `pnpm test`, `pnpm lite2:balance`, `node tools/lite2-web-e2e.mjs`, `node tools/lite-web-e2e.mjs` çıkış 0; izler aynı. Kareler gözle incelendi.
