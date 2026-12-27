# Tur 137: Erken zafer — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kuşatmayı atlatıp şehirde açık ara öne geçen oyuncu, hedefin tamamını beklemeden zaferi ilan edebiliyor.

**Architecture:** Kural yeni bir modülde (`systems/claim.ts`), sayılar içerikte (`CLAIM`). Hak bir kez kazanılıyor ve kayda günü yazılıyor (`claimDay`), büyük yatırımın hakkı gibi. İlan yeni bir zafer türü (`declared`); şirket sonra tam hedefe varırsa aynı kayıt tam zafere dönüyor. Yeni komut `DECLARE_VICTORY`. Ligde ve senaryoda yok: lig izi değişmiyor, sunucu dağıtımı gerekmiyor.

**Tech Stack:** TypeScript, node:test, React, Playwright sahnesi.

**Spec:** `docs/YOL-HARITASI.md` Faz 18 B ve `docs/DURUM.md` Tur 135'in sonu: "Hedefin yarısında ve açık ara öndeyken oyuncu şehri kapatabilsin." Kullanıcı: "Dağıt ve devam et" (Erken kapanış turu için).

## Ölçü (atılan deneme)

Hak: yaratılan değer hedefin yarısı, net değer en güçlü rakibin `lead` katı, süren kuşatma yok. "Gün": hakkın geldiği günden tam zafere, yalnız hakkın geldiği koşularda.

| Oyuncu | `lead` 1,5 | `lead` 2 |
|---|---|---|
| Yalnız kuran, Dengeli (12 şehir) | 11/12 şehir, ortalama 95 gün | 5/12, 64 gün |
| Yalnız kuran, Acımasız (12 şehir) | 12/12, 89 gün | 7/12, 55 gün |
| Üç aracı kullanan, Acımasız (12 şehir) | 12/12, 62 gün | 12/12, 62 gün |
| Altı oyuncu tipi, üç zorluk (52 koşu) | 46/52, 109 gün | 41/52, 109 gün |
| Haktan sonra kaybedilen | 0 | 0 |

Kuşatmaya cevap vermeyen 4 koşunun hiçbirine hak gelmiyor.

Buradan çıkan kararlar:
- **Bir buçuk kat:** ilk denenen iki kattı. En uzun bekleyen oyuncu (yalnız kuran) hakkı 12 şehrin 5'inde kazanıyordu; turun derdi tam o.
- **Hak kalıcı:** oran haktan sonra eşiğin biraz altına inebiliyor (en düşüğü 1,40). Kart gidip gelmesin.
- **Kart gün tahmini vermiyor:** son 30 günün kârıyla tahmin gerçeğin 0,8–2,5 katı. Kalan para yazıyor.

## Global Constraints

- `CLAIM` (`packages/content/src/goals.ts`): `at: 0.5`, `lead: 1.5`.
- Ligde (`state.league`) ve süren senaryoda yok: ne hak, ne komut, ne ekran.
- Kuşatma ya da konsorsiyum sürerken ne hak kazanılıyor ne ilan ediliyor.
- Erken zafer zafer sayılıyor (rozet, kariyer, ikinci şehir); yalnız günü sayan rozet (`blitz`) tam hedef istiyor.
- Tam hedefe varınca aynı kayıt tam zafere dönüyor; kariyerde tek zafer kalıyor.
- Lig izi `3f45c67d2801111f` kalıyor. Üç dil. Sürüm 1.28.0. Kayıt sürümü değişmiyor (alanlar isteğe bağlı).

## Review Focus

1. Hak kazanıldıktan sonra kuşatma ya da konsorsiyum başlıyor: ilan kapanmalı, bitince hak yerinde durmalı.
2. İlandan sonra tam hedef: ikinci bir zafer sayılmamalı (kariyer, holding, rozet), kutlama bir kez daha gelmeli.
3. Bekleyen şehirde hak ve tam zafer: haber oynanan şehre düşmeli.
4. Eski kayıt hedefin %80'inde açılıyor: hak ilk günde gelmeli.
5. Senaryo bitip serbest oyuna dönünce ve lig bitince: birinde var, öbüründe yok.

### Task 1: Kural

**Files:** Create `packages/core/src/systems/claim.ts`, `packages/core/test/claim.test.ts`; Modify `packages/content/src/goals.ts`, core `types.ts`, `engine.ts`, `holding.ts`, `league.ts`, `index.ts`, `career.ts`, `agenda.ts`, `systems/goals.ts`, i18n ×3

**Interfaces — Produces:**
- `CLAIM = { at: 0.5, lead: 1.5 }`
- `VictoryKind = 'tycoon' | 'monopoly' | 'declared'`; `GameState.victory.declaredDay?: number` (tam zafere dönenin ilan günü); `GameState.claimDay?: number`
- `claimStatus(state): ClaimStatus | null` — `{ earned, open, share, lead, rival, threat: 'siege' | 'consortium' | null, left }`; ilan olmayan yerde null
- `runClaimTick(state)`; `declareVictory(state): CommandResult`; komut `{ type: 'DECLARE_VICTORY' }`
- `RunWin.declared?: true`, `RunWin.declaredDay?: number`
- Gündem kalemi `claim`

- [ ] Testler kırmızı: hakkın üç koşulu tek tek; kalıcılık; kuşatma/konsorsiyum sürerken kapalı; lig ve senaryo; ilan; tam zafere dönüş; bekleyen şehrin haberi; rozetler; ikinci şehir; gündem
- [ ] Kural yazılıyor, testler yeşil, iz aynı

### Task 2: Arayüz

**Files:** Create `packages/ui/src/ClaimCard.tsx`, `packages/ui/test/claimCard.test.ts`; Modify `GoalsPanel.tsx`, `hud.tsx`, `moments.ts`, `MomentLayers.tsx`, `cardFacts.ts`, `career.ts`, `careerFormat.ts`, `styles.css`, i18n ×3

- [ ] Kartın yüzleri kırmızı: hak yokken üç koşul, hak varken düğme, saldırı sürerken neden kapalı, ilandan sonra tam hedefin satırı; zafer ekranının başlığı ve notu; kariyerde birleşme
- [ ] Bileşen, çip, metinler; testler yeşil

### Task 3: Ölçü, sahne, belge

**Files:** Modify `packages/core/test/{lateRun,late.test,balance}.ts`, `tools/playtest.mjs`, `docs/{DURUM,YOL-HARITASI,YAYIN}.md`, `packages/ui/src/changelog.ts`, sürüm dosyaları

- [ ] `pnpm late` planı "hak gelince ilan ediyor" (12 şehir) ve denge bölümü
- [ ] Tarayıcı sahnesi: koşullar → hak → çip → ilan → ekran → devam → tam hedef satırı
- [ ] Sürüm, günlük, belgeler; tam test, tip denetimi, tam oynanış; bağımsız inceleme; PR
