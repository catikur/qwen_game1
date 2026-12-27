# Tur 134: Rutin inşaatın devri — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Otuz binaya varan şirket bir inşaat müdürü tutabiliyor; müdür oyuncunun kuralıyla her gün kendiliğinden kuruyor, oyuncu üretime, devralmaya ve büyük yatırıma bakıyor.

**Architecture:** Kural ve gün adımı tek dosyada (`systems/manager.ts`), sayılar içerikte (`MANAGER_RULES`). Müdür oyuncunun kullandığı eylemlerle kuruyor (`buyTile`, `buyoutTile`, `build`) ve menünün tahminini okuyor (`estimateInvestment`); günlüğe yalnız kural giriyor (`SET_MANAGER`), binalar tekrarda kendiliğinden çıkıyor. Arayüz şirket panelinde bir bölüm, ilk açılışta bir gündem çipi.

**Tech Stack:** TypeScript, node:test, React, Playwright sahnesi.

**Spec:** `docs/YOL-HARITASI.md` Faz 17 ("Sonucu değiştirmeyen kırk küçük karar oyuncunun kuralıyla kendiliğinden"), Tur 131'in teşhisi (`docs/DURUM.md`); kullanıcının onayladığı söz: "sonucu değiştirmeyen küçük inşaat kararları senin koyduğun kuralla kendiliğinden yürür".

## Ölçü (atılan deneme, dört şehir; zaferin oynadığı gün, tabana göre)

Taban: beş günde bir menünün en iyi binası, zincir kartı (550/538/592/587. gün). Müdür otuz binada (141. gün) başlıyor, günde bir bölgeye bakıp en çok bir bina kuruyor; ücreti yapı bedelinin %10'u.

| Oyuncu | Gün |
|---|---|
| Her gün bütün bölgelere bakan el (ücretsiz) | −51 |
| Müdür, 200 günde dönen | −46 |
| Müdür, ücret %0 / %5 / %15 (başka dört şehir) | −71 / −60 / −43 |
| Müdür iki / üç / beş günde bir | −55 / −32 / −10 |
| Yalnız kira ve otel kuran müdür | **+96** |
| Geri dönüş hızına göre seçen müdür | +6 … +97 |

Büyük yatırımla (Tur 133) birlikte: el −45; müdür −79. Kasada kalan 500 bin / 1M / 3M / 10M: −84 / −81 / −64 / −8. En geç dönüş 100 / 130 / 200 / 300 gün: −41 / −77 / −79 / −76.

Çekirdeğin kendisiyle (sekiz şehir, büyük yatırımı kartla seçen, beş günde bir kuran elden fark): kasada net değerin %5 / %10 / %25 / %50'si −61 / −60 / −40 / +34; en geç dönüş 120 / 200 / 300 gün −9 / −60 / −44. Büyük yatırımsız: müdür −27, 200. günden sonra ayda bir kuran +46. Her gün bütün bölgelere bakan el (büyük yatırımla) −110, otuz binada devredince −82.

Bunlardan çıkan kararlar:
- Ne kuracağı ve hızı kuralda yok: "yalnız kira", "en hızlı dönen" ve "haftada bir" tuzak seçenekler. Müdür her bölgede en çok kazandıranı kuruyor.
- Kasada kalacak para sabit tutar değil, net değerin payı: 1M ile otuz binaya elli günde varan oyuncu +30 gün kaybediyordu, payla −10.
- Kuralda iki şey var: **kasada kalacak para** (asıl karar: hız mı, eldeki nakit mi) ve **en geç kaç günde dönsün**.
- Sanayi ve limana dokunmuyor (bedeli yok, −81 / −81): üretim oyuncunun işi, arsası da ona kalıyor.
- Büyük yatırımın hakkı açıkken bedelini ayırıyor: ayırmadan ilk iş 16–42 gün bekliyordu, ayırınca 1–5; gün aynı.

## Global Constraints

- `MANAGER_RULES` (`packages/content/src/manager.ts`): `buildings: 30`, `fee: 0.1`, `paybacks: [120, 200, 300]`, `keeps: [0.05, 0.1, 0.25, 0.5]` (net değerin payı), varsayılan 200 ve 0,1, `skip: ['industrial', 'port']`.
- Yalnız oyuncu. Müdür tutmayan oyuncunun oyunu birebir aynı (iz: yalnız yeni yoklama). Senaryo sürerken yok, lig koşusunda var.
- Müdür otuz binada **teklif ediliyor**; teklif bir kez gelince kalıyor. Kendiliğinden başlamıyor.
- Oyuncunun boş arsasına, ihaledeki ve dönüşümdeki parsele dokunmuyor. Üretim, depo, santral, Ar-Ge ve pazarlama oyuncunun.
- Bekleyen şehirde de çalışıyor: kâr payından sonra kalan parayla.
- Kayıt şeması aynı (`CompanyState.manager?`). Lig: komut günlüğe giriyor, iz değişiyor; sunucu dağıtımı kullanıcının onayına.
- Üç dil. Metinde ölçülmeyen vaat yok.

## Review Focus

1. Kasada kalacak paranın altına inmek: arsa alındı, bina kurulamadı → hiçbiri yapılmamalı.
2. Bozuk komut (NaN, listede olmayan sayı): günlükten gelen kural reddedilmeli, durum değişmemeli.
3. Oyun bitti, senaryo sürüyor, müdür kapalı: gün adımı hiçbir şey yapmamalı.
4. Açık bölge yok ya da hepsi atlanan türden: bölge sırası sıfıra bölünmemeli.
5. Müdürün kurduğu gün oyuncunun kredi taksidi: müdür bankadan sonra, kasadaki paya dokunmadan.

### Task 1: İçerik ve çekirdek kuralı

**Files:** Create `packages/content/src/manager.ts`, `packages/core/src/systems/manager.ts`; Modify `types.ts`, `engine.ts`, `day.ts`, `index.ts`'ler; Test `packages/core/test/manager.test.ts`

**Interfaces — Produces:**
- `interface BuildManager { sinceDay; on; payback; keep; built; spent; month: { built; spent }; recent: ManagerBuild[] }`
- `interface ManagerBuild { day; defId; districtId; tileId; cost }`
- `managerStatus(state): { rule: BuildManager | null; have: number; reserve: number }`
- `managerPick(state, districtId, rule): ManagerPick | null`, `ManagerPick { tileId; districtId; defId; dailyProfit; cost; fee; buyout }`
- `runManagerTick(state): void`, `setManager(state, companyId, rule): CommandResult`

- [x] Kırmızı testler: teklif otuzuncu binada ve kalıcı; komut teklifsiz, bozuk ve senaryoda reddediliyor; müdür kapalıyken gün birebir; açıkken günde en çok bir bina, kasada pay, ücret; sanayi/liman/kendi arsası/ihale dokunulmadan; büyük yatırımın bedeli ayrılıyor; bekleyen şehirde de; günlükten tekrar aynı dünya
- [x] Kural, gün adımı (`runCreditTick`'ten sonra), komut
- [x] Yeşil; iz: `managerProbe` (yeni yoklama), hayalet hamlesi `manager`

### Task 2: Gündem, haber, dil

- [x] Teklif günü haber; ayda bir özet haber ("Müdür bu ay 12 bina kurdu"); teklif çipi 20 gün ya da ilk seçime kadar
- [x] Üç dil

### Task 3: Şirket panelinde bölüm

**Interfaces — Consumes:** `managerStatus`, `managerPreview(state, rule): { picks: ManagerPick[]; short: boolean }`. **Produces:** `ManagerSection`, `ManagerDesk`

- [x] Kapalı/açık, iki kural satırı, bugün bu kurala uyan bölgeler, son kurulanlar (dokununca haritada)
- [x] Gündem çipi paneli bölümde açıyor
- [x] Playwright sahnesi, telefon genişliği

### Task 4: Ölçüm ve belgeler

- [x] `lateRun` planı ve vekil (`hireManager`), `balance` bölümü; holding ölçümü (bekleyen şehir); gün süresi
- [x] YOL-HARITASI, DURUM, YAYIN, değişiklik kaydı, 1.26.0
- [x] Bağımsız inceleme, PR

## Uygulamada değişti

- Kasada kalacak para eşiğin değil şirketin net değerinin payı: otuz binaya erken varan şirkette eşiğin payı kasaya hiç girmiyordu.
- Yönetim yükü: bir bina, şirketin bütün bakım ve ücretine eklediğinden az kazanacaksa kurulmuyor (`burdenOf`). Yükü geri dönüşten de düşmek denendi, zaferi 15 gün geciktirdi.
- Özet haber her otuz günde değil ay başında: "geçen ay" doğru olsun.
- Ligde liderin sayımı yalnız komutları sayıyordu; müdürü tutanda "elle kurduğu" diyor (`GhostTally.manager`).
- Tahminler ortak bina sayımıyla (`withBuildingIndex`): seçim 1,3–4,4 ms'den 0,7–1,3 ms'ye.
- Bağımsız inceleme (DURUM, Tur 134): lig kodunun izinli komutları, devralma emrinin ve ihalenin parası, projelerin inşaat süresi, bekleyen şehirde ve senaryoda teklif, indirimli arsa balonu.
