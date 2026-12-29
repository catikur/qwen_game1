# Tur 139 · Küçük ekranın kusurları

**Amaç:** 4 Ocak'taki Lite geçişinden önce bilinen dört küçük kusur gitsin (kullanıcı, 29 Aralık: "Düzelt").

## Kısıtlar

- Oyunların kuralları değişmiyor: parmak izleri `3f45c67d2801111f` (ana oyun) ve `1.048c9208f8878fea` (yeni Lite) aynı,
  lig sunucusunun dağıtımı gerekmiyor.
- Üst çubukların boyu uzamıyor: haritaya kalan yer azalmasın.
- Yeni Lite'ın açılışı yedeği beklemek için uzamıyor.
- `/lite/` 4 Ocak'a kadar eski oyun; #167'nin dosyalarıyla çakışma olmasın.

## Dikkat (testle bağlanacaklar)

1. CEO'suz oyun ve iki satıra inen şehir adı: simge portrenin köşesinde.
2. Kart kısalınca son seçenek kaydırarak ulaşılır; 160 pikselin altına inmiyor.
3. Yedek geç gelirken oyuncu oynadıysa: ekrandaki hamleler kalıyor.
4. Yedek hiç yanıtlamazsa: oyun ve lig yine çalışıyor, yedek almaya devam.
5. Geç gelen yedekte başka hesap varsa: ligle konuşma ondan sonra başlıyor.

## İşler

- [x] Ana oyun: `tools/playtest.mjs`'e "Telefonda üst çubuk ve karar kartı" bölümü (kırmızı), `styles.css`, `hud.tsx`.
- [x] Yeni Lite, çubuk: `tools/lite2-web-e2e.mjs` ilk günü üç boyda ölçüyor (kırmızı), `style.css`'te `.share`.
- [x] Yeni Lite, yedek: `keep.test.ts` (kırmızı), `keep.ts`'te `restore(…, late)` ve `Keeper(…, after)`, `main.tsx`;
      tarayıcıda geç yanıtlayan yedekle.
- [x] CI: `tools/ci-browser.sh`, dört işte.
- [x] 1.28.2, değişiklik notu üç dilde, belgeler.
