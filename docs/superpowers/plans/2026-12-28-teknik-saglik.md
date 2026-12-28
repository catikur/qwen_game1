# Tur 138 · Teknik sağlık

**Amaç:** Ana dalın kırmızısı birleşmeden önce görülsün ve oyunun ana dosyasında yeni özelliklere yer açılsın.

**Bugün (02571a6):** Tarayıcı testinin tam koşusu yalnız ana dalda, tek makinede, 60–90 dk. PR'da ilk 19 bölümün
duman koşusu var; son iki kırmızı (Tur 136, 137) birleşmeden sonra görüldü. Ana parça 59,1 KB, sınır 60.

## Kısıtlar

- Hiçbir kontrol çıkmıyor, gevşemiyor: parçaların toplamı tek koşunun kontrol listesiyle birebir aynı (963).
- Oyunun kuralları değişmiyor: parmak izi `3f45c67d2801111f` kalıyor.
- Depo herkese açık, CI dakikası ücretsiz; aynı anda en çok 20 iş.

## Dikkat (testle bağlanacaklar)

1. Yeni bölüm tabloya yazılmazsa: sessizce hiçbir parçada koşmamalı değil, kırmızı olmalı.
2. Bölümün adı değişir ya da silinirse tabloda kalan ad kırmızı.
3. `--shard=7/6`, `--shard=2`: açık hata; "0 geçti" ile yeşil bitmemeli.
4. Süzgeç hiçbir bölümü tutmazsa hata.
5. Parça yarıda biterse (bölüm atlanırsa) bitişte kırmızı.

## 138a · Tarayıcı testi parçalara (PR 1)

**Dosyalar:** `tools/playtest-shards.mjs` (+ `.d.mts`), `apps/web/test/playtestShards.test.ts`, `tools/playtest.mjs`,
`.github/workflows/ci.yml`, `docs/DURUM.md`, `docs/YAYIN.md`, `README.md`.

- [x] `playtest-shards.mjs`: `CITY`, `SECONDS` (bölüm → CI saniyesi), `shardPlan(n): string[][]` (ağırdan hafife, en boş
      makineye), `selection(argv): { names: Set<string>, shard: {k, n} | null }` (`--shard=K/N`, `--smoke`, ad süzgeci).
- [x] Test önce: her N için her bölüm tam bir parçada; en ağır parça ortalamanın %20'sinden fazla değil (N = 6); tablo
      `playtest.mjs`'teki `part('…')` adlarıyla birebir; hatalı bağımsız değişkenler hata; CI'daki matris N ile aynı.
- [x] `playtest.mjs`: ilk 36 bölüm (aynı sayfa) `sharedCity()`; öbürleri `if (part('…')) {`. Bitişte koşmayan bölüm
      kırmızı. Kapı parçaya göre: yerelde parçalar yan yana koşabilsin.
- [x] CI: `Tarayıcıda oynanış · K/6`, PR'da ve ana dalda tam.
- [x] Doğrulama: parçaların kontrol adları tek koşununkiyle aynı küme; toplam 963.

## 138b · Ana dosya (PR 2)

- [ ] Ana parçanın içeriğini modül modül ölç.
- [ ] İlk boyamada gerekmeyeni geç parçaya taşı; bütçeyi yeni boya göre sıkılaştır.
- [ ] Denetim: `tools/bundle-check.mjs`, "Açılış paketi: geç parçalar" bölümü, açılış süresi.
