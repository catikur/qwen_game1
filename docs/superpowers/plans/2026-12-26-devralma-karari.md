# Tur 132: Devralma bir karar — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rakibi devralan oyuncu onu kendi adıyla yaşatıyor, şirketine katıyor ya da parça parça satıyor; oyun boştaki nakitle alınabilecek rakibi zaferden önce söylüyor.

**Architecture:** Devralınan şirketin binaları `building.unit` ile işaretli, şirketin künyesi oyuncunun `units` kaydında. Yönetim yükü birim başına sayılıyor. Kural ve tahmin tek dosyada (`systems/takeover.ts`); arayüz kartı ve Borsa bölümü aynı tahmini okuyor.

**Tech Stack:** TypeScript, node:test, React, Playwright sahnesi.

**Spec:** Yol haritası Faz 17 (`docs/YOL-HARITASI.md`), Tur 131'in teşhisi (`docs/DURUM.md`); kullanıcının onayladığı söz: "rakibin markasını yaşatmak, mağazalarını birleştirmek ya da parça parça satmak".

## Ölçü (atılan deneme, 4–8 şehir)

Bugünkü kural: devralınan binalar oyuncunun yönetim yüküne biniyor, Nova'nın 59–111 bin ₺'lik günlük kârı 30 günde 1–40 bine iniyor. Marka ve Ar-Ge farkı gürültü düzeyinde.

| Rakip ne zaman alındı | yaşat | kat | sat |
|---|---|---|---|
| 120. günden sonra | 476 | 469 | 486 |
| 390. günden sonra | 514 | 517 | 514 |

(Zafer günü; devralmayan oyuncu ~570.) Erken ve küçük rakip katılınca, geç ve büyük rakip yaşatılınca önde; satış ancak zafere az kala başa baş.

> **Uygulamada değişti (27 Aralık).** Ayrı yönetim (`officeRate`) kalktı: yaşatılan şirket eskisi
> gibi oyuncunun yönetim yüküne sayılıyor. İndirim 0,3 katı, en çok %9 (`discountPerShare: 0.3`,
> `discountCap: 0.09`). Boşalan koltuk boşaldığı günden sayılıyor. Nedeni ve ölçümü: DURUM, Tur 132.

## Global Constraints

- Sayılar `packages/content/src/economy.ts` → `TAKEOVER`: ayrı yönetim +%10 bakım ve ücret (`officeRate: 0.1`), kendi 30 binasından sonrası aynı kuralla, tavan aynı (+%60); birleştirme gideri defterin %10'u (`mergeCostRatio: 0.1`); kalıcı alış indirimi ciro payının 0,4 katı (`discountPerShare: 0.4`), toplam tavan %12 (`discountCap: 0.12`); parça satış borsanın değerinden %15 eksik (`partsRatio: 0.85`).
- Varsayılan yaşatmak: karar vermeyen oyuncu bir şey kaybetmiyor, süre yok, oyun durmuyor. Katmak ve satmak geri alınmıyor; yaşatılan şirket sonra Borsa'dan katılıp satılabiliyor.
- Rakiplerin birbirini devralması aynı. Eski kayıtta önceden devralınmış binalar oyuncunun kendi binası olarak kalıyor; kayıt şeması aynı.
- `lateCosts` bayrağı kapalıyken yönetim yükü de ayrı yönetim gideri de sıfır.
- Lig izi değişiyor (yeni yoklama): birleşince sunucu dağıtımı kullanıcının onayına sorulacak. Lite ve Lite 2'nin izi aynı.
- Üç dil. Metinlerde ölçülmeyen vaat yok (marka etkisi yazılmıyor).

## Review Focus

1. Teminattaki arsa satılınca kredisi kapanmadan para kasaya girmemeli. → İş 2
2. Karar verilmeden ikinci rakip devralınırsa iki soru da sırayla gelmeli; ilk şirketin binaları karışmamalı. → İş 1, 4
3. Bütün binaları yıkılan ya da bankanın el koyduğu birim ortada kalmamalı: kart, çip ve satır düşüyor. → İş 1
4. Başka şehre geçip dönünce ve kaydı yükleyince birim aynı kalmalı. → İş 1
5. Tahmin gösterilen gibi çıkmalı: yaşat ve kat için gerçek 30 günle aynı yön. → İş 2

---

### İş 1: Devralınan şirket bir birim

**Files:** Modify `packages/content/src/economy.ts`, `packages/core/src/types.ts`, `systems/economy.ts`, `systems/equity.ts`, `systems/supply.ts`; Create `packages/core/src/systems/takeover.ts`; Test `packages/core/test/takeover.test.ts`

**Interfaces:** Produces `BuildingInstance.unit?: string`, `CompanyState.units?: Record<string, CompanyUnit>` (`{ name; color; day; decided?: true }`), `overheadRate(state, companyId, unitId?)`, `overheadMultiplier(state, companyId, unitId?)`, `takeoverUnits(state): TakeoverUnit[]` (binası kalanlar, devralma gününe göre).

- [ ] Kırmızı: `oyuncunun devraldığı şirket kendi adıyla sürüyor` (binalar `unit` taşıyor, künyede ad/renk/gün), `ayrı yönetim: oyuncunun yükü değişmiyor, birim +%10 ve kendi 30 binası`, `rakip rakibi devralınca birim yok`, `binası kalmayan birim listeden düşüyor`, `iki birim karışmıyor`.
- [ ] Yeşil, commit.

### İş 2: Üç seçenek ve tahmini

**Files:** Modify `systems/takeover.ts`, `systems/equity.ts` (`confidenceFor(yieldRate)`), `systems/market.ts`, `types.ts`, `engine.ts`, `index.ts`, `i18n/{tr,en,de}/commands.ts`; Test aynı dosya

**Interfaces:** Produces `takeoverOptions(state, unitId): TakeoverOptions | null` (`{ buildings; keep: { profit }; merge: { profit; cost; discount; affordable }; sell: { cash; loans } }`), `settleTakeover(state, companyId, unitId, choice)`, `purchaseMultiplier(state, companyId)`, komut `{ type: 'SETTLE_TAKEOVER'; unitId; choice: 'keep' | 'merge' | 'sell' }`.

- [ ] Kırmızı: `yaşat: soru kapanıyor, sonra katılabiliyor`; `kat: işaret kalkıyor, gider kasadan, indirim kalıcı ve tavanlı`; `kat: nakit yetmezse ret, hiçbir şey değişmiyor`; `sat: gösterilen para kasada, binalar şehrin yapısı, arsa piyasada`; `sat: teminattaki arsa önce kredisini kapatıyor`; `tahmin 30 gün sonraki gerçekle aynı yönde`.
- [ ] Yeşil, commit.

### İş 3: Lig, gündem, erken öneri

**Files:** Modify `league.ts` (izinli komut, yoklama), `ghost.ts`, `agenda.ts`, `systems/goals.ts`; Test `takeover.test.ts`, `chase.test.ts`, `ghost.test.ts`

**Interfaces:** Produces `takeoverTarget(state): { companyId; name; cost; days; share } | null` (bedel, borçtan sonra kalan nakit ile emir süresince kazanılacak kârı geçmiyor; ilk taslaktaki `TAKEOVER.targetCashShare: 0.5` ölçümde öneriyi geciktirdiği için kalktı. Baskına yeni hisseyle cevap verebilen rakip önerilmiyor), gündem türleri `unit` (aciliyet 2) ve `target` (aciliyet 1), hayalet hamlesi `settle`.

- [ ] Kırmızı, yeşil, commit.

### İş 4: Arayüz

**Files:** Create `packages/ui/src/TakeoverCard.tsx`; Modify `DecisionCard.tsx`, `MarketPanel.tsx`, `hud.tsx`, `panels.tsx`, `styles.css`, `index.ts`, `i18n/{tr,en,de}`, `packages/render-three/src/scene.ts`; Test `packages/ui/test/takeoverCard.test.ts`, `tools/playtest.mjs`

- [ ] Kart: üç seçenek, her birinin günlük kârı ya da kasaya gireni, bedeli, geri dönüşü; "Sonra" küçültüyor. Borsa'da "Şirketlerin" bölümü. Çipler kartı ve Borsa satırını açıyor. Haritada birimin çatısı kendi renginde, katılınca oyuncunun rengine dönüyor.
- [ ] Sahne: devralma → kart → yaşat → Borsa'dan kat; ekran görüntüsü masaüstü ve telefon.

### İş 5: Ölçü ve belgeler

**Files:** Modify `packages/core/test/{proxy.ts,lateRun.ts,late.ts,balance.ts}`, `docs/{DURUM,YOL-HARITASI,YAYIN}.md`, `packages/ui/src/changelog.ts`, sürüm 1.24.0

- [ ] `pnpm late`'e planlar: öneriye uyup yaşatan, katan, satan, tahmine bakan. Denge bölümü: hiçbir sabit seçim bütün şehirlerde en iyi değil; tahmine bakan en iyi sabit seçimden kötü değil.
- [ ] Bütün testler, denge, iz, bağımsız inceleme, PR.
