# Tur 133: Büyük yatırım — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Büyüyen şirket üç büyük işten ikisini yapabiliyor, üçüncüsünden vazgeçiyor; hangisinin ve hangi sıranın doğru olduğu oyuncunun nasıl oynadığına bağlı.

**Architecture:** Kural tek dosyada (`systems/works.ts`): hak, bedel, süre, bitmiş işin etkisi. Etkiler var olan üç çarpana bağlanıyor (yönetim yükü, inşaat maliyeti, mağaza kapasitesi). Kartın tahmini (`systems/worksForecast.ts`) oyuncunun kendi hızından ve Tur 132'nin karşı-olgusal gününden. Arayüz kartı, gündem çipi ve şirket paneli aynı tahmini okuyor.

**Tech Stack:** TypeScript, node:test, React, three.js, Playwright sahnesi.

**Spec:** `docs/YOL-HARITASI.md` Faz 17 ("Şirketin boyuyla büyüyen, birbirini dışlayan birkaç iş; etkisi yalnız kâr değil"), Tur 131'in teşhisi (`docs/DURUM.md`); kullanıcının onayladığı söz: "şirketin boyuyla büyüyen birkaç büyük iş, birini seçince öbürlerinden vazgeçiyorsun".

## Ölçü (atılan deneme)

Bedelsiz etkiler (dört şehir, zaferin oynadığı gün): inşaat maliyeti −%25 → 46–55 gün; yönetim yükü kalkarsa 26–49; mağaza kapasitesi +%15 → 22–27; alış −%5 → 12–25. Kalite, günlük hisse tavanı, baskın kalkanı ve grevsizlik 0–6: elendi.

Bedelli (10M'da 1,5M, 25M'da 3M, 30 gün inşaat, bedelin %65'i deftere), tabana göre gün:

| Oyuncu | Merkez | İnşaat | Mağaza | En iyi ikili |
|---|---|---|---|---|
| Beş günde bir bina (8 şehir) | −29 | −30 | −18 | İnşaat → Merkez −46 |
| Her bölgede bir bina (4) | −37 | −27 | −19 | Merkez → İnşaat −46 |
| Rakip alan (4) | −18 | −19 | −1 | İnşaat → Merkez −33 |
| 200. günden sonra ayda bir bina (4) | **+26** | **+29** | −11 | Mağaza → Merkez −20 |

İkinci hak 40M'da ve 6M'ya bir şey katmıyordu (0…−10 gün): geç gelen yatırım geri dönmüyor. 25M'da 9–17 gün ediyor.

## Global Constraints

- Sayılar `packages/content/src/works.ts` → `WORKS_RULES`: haklar zafer eşiğinin 0,10 ve 0,25'inde (`rights`), bedeller eşiğin 0,015 ve 0,03'ü; inşaat 30 gün (`buildDays`); inşaat −%20 (`buildCost: 0.8`), kapasite +%15 (`capacity: 1.15`); yönetim yükü sıfır. Deftere bedelin `BUILDING_BOOK_RATIO`'su.
- Eşik ve değer "yaratılan değer"le: holding kasasından gelen sermaye hak açmıyor.
- Kazanılan hak düşmüyor: değer sonra gerilese de iş yapılabiliyor.
- Yalnız oyuncu; rakiplerin kuralı ve iş yapmayan oyuncunun oyunu birebir aynı (iz: yalnız yeni yoklama).
- Süre yok, oyun durmuyor. Seçimin dönüşü yok, ikinci dokunuş istiyor.
- Kayıt şeması aynı (`CompanyState.works?`). Lig: komut günlüğe giriyor, iz değişiyor; sunucu dağıtımı kullanıcının onayına.
- Üç dil. Metinde ölçülmeyen vaat yok.

## Uygulamada değişti

- Kartın tahmini `systems/worksForecast.ts` → `worksForecast(state)`; `worksOptions` adı kalmadı. Formül ölçümle düzeldi: inşaat şirketinin kazancı şirketle birlikte büyüyor, mağaza yenilemeninki eriyor.
- Katılan rakibin binası `BuildingInstance.acquired` taşıyor: oyuncunun kurma hızına sayılmıyor.
- Senaryo sürerken büyük iş yok, bitince var: kasaları, süreleri ve dersleri kendi hedeflerine ayarlı.

## Review Focus

1. İnşaatı süren iş hiçbir yerde etki etmemeli; bittiği gün üçü de (gerçek gün, menü tahmini, yapı bedeli) aynı anda değişmeli. → İş 1
2. Kapasitesi büyüyen mağazanın doluluğu %100'ü geçmemeli; grevde de doğru. → İş 1
3. Nakdi yetmeyen, hakkı olmayan, aynı işi iki kez isteyen komut hiçbir şeyi değiştirmeden reddedilmeli. → İş 1
4. Yeni devralınan ya da katılan rakibin binaları oyuncunun "kurma hızı"na sayılmamalı. → İş 2
5. Kart, karar kartı ve devralma kartı üst üste gelmemeli; sırayla. → İş 4

---

### İş 1: Üç iş, iki hak

**Files:** Create `packages/content/src/works.ts`, `packages/core/src/systems/works.ts`; Modify `content/src/index.ts`, `core/src/{types,engine,day,actions,index}.ts`, `systems/{economy,market,city,equity}.ts`, `i18n/{tr,en,de}`; Test `packages/core/test/works.test.ts`

**Interfaces:** Produces `type WorkId = 'tower' | 'builder' | 'stores'`; `CompanyState.works?: CompanyWork[]` (`{ id; startedDay; readyDay; cost }`), `CompanyState.workRights?: number` (açılmış hak); `workDone(state, companyId, id): boolean`; `worksStatus(state): { open: boolean; cost: number | null; nextAt: number | null; affordable: boolean; left: WorkId[]; works: CompanyWork[] }`; `startWork(state, companyId, id): CommandResult`; `runWorksTick(state)`; `outletCapacity(state, companyId, def)`; `worksBook(company)`; komut `{ type: 'START_WORK'; workId: WorkId }`.

- [x] Kırmızı: hak eşiğin onda birinde açılıyor ve değer gerileyince kapanmıyor; bedel kasadan, %65'i deftere, net değer yalnız %35 düşüyor; 30 gün etki yok, bitince yönetim yükü 0 / yapı bedeli ×0,8 / kapasite ×1,15; ikinci hak dörtte birde, üçüncü iş hiç yapılamıyor; ret hiçbir şeyi değiştirmiyor; holding sermayesi hak açmıyor; rakibe dokunmuyor; doluluk %100'ü geçmiyor.
- [x] Yeşil, commit.

### İş 2: Kartın rakamları

**Files:** Create `packages/core/src/systems/{dayAfter,worksForecast}.ts`; Modify `systems/takeoverOptions.ts`, `engine.ts`; Test aynı dosya

**Interfaces:** Produces `dayAfter(state, change?)`, `worksForecast(state): { builds; options: WorkOption[] }` (`{ id; today; horizon }`: yarınki günlük fark ve oyuncunun son 60 günkü hızıyla `WORKS_RULES.horizonDays` (200) günde toplamı).

- [x] Kırmızı: hızlı kuranda Merkez ve İnşaat, hiç kurmayanda Mağaza en yüksek; hiç kurmayanda İnşaat 0; Mağaza'nın yarınki farkı gerçek ertesi günle aynı; devralınan bina hıza sayılmıyor; komuttan sonra bellekten eski rakam gelmiyor.
- [x] Yeşil, commit.

### İş 3: Lig, gündem, haber

**Files:** Modify `league.ts`, `ghost.ts`, `agenda.ts`; Test `works.test.ts`, `ghost.test.ts`

**Interfaces:** Gündem türü `work` (aciliyet 2; nakit yetmiyorsa 1 ve bedeli yazıyor), hayalet hamlesi `work`, `worksProbe`.

- [x] Kırmızı, yeşil, commit.

### İş 4: Arayüz ve harita

**Files:** Create `packages/ui/src/WorksCard.tsx`, `packages/render-three/src/worksMarker.ts`; Modify `hud.tsx`, `panels.tsx`, `DecisionCard.tsx`, `TakeoverCard.tsx`, `LeagueGhosts.tsx`, `styles.css`, `index.ts`, `GameRoot.tsx`, `scene.ts`, `i18n/{tr,en,de}`; Test `packages/ui/test/worksCard.test.ts`, `tools/playtest.mjs`

- [x] Kart: üç iş, her birinde etkisi, yarınki kârı, bu hızla 200 günde getirisi, bedeli; "Sonra" küçültüyor, seçim iki dokunuş. Şirket panelinde yapılanlar, süren inşaat, sıradaki hak.
- [x] Genel merkezin üstünde yapılan işin nişanı: kule, vinç, ışıklı tabela; inşaat sürerken iskele.
- [x] Sahne: hak → kart → seçim → panel → bitiş; masaüstü ve telefon görüntüsü.

### İş 5: Ölçü ve belgeler

**Files:** Modify `packages/core/test/{proxy,lateRun,balance}.ts`, `docs/{DURUM,YOL-HARITASI,YAYIN}.md`, `changelog.ts`, sürüm 1.25.0

- [x] `pnpm late`'e planlar; denge bölümü "Büyük yatırım": her tarzda rakama bakan yatırım yapmayandan erken; hiçbir sabit seçim bütün tarzlarda en iyi değil; rakama bakan en iyi ezberden geride kalmıyor (pay ölçümden).
- [x] Tur 132 satırını düzelt (24 gün; 8 şehirde katmak, 8'inde satmak).
- [x] Bütün testler, denge, sarsıntı, iz, bağımsız inceleme, PR.
