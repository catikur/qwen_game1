/*
 * Tarayıcı testinin parçaları (Tur 138): `node tools/playtest.mjs --shard=K/N`.
 *
 * Tam koşu tek makinede 60–90 dakika sürüyordu; bu yüzden PR'da yalnız ilk
 * bölümler koşuyor, kırmızı birleşmeden sonra görülüyordu. CI artık testi
 * PR'da da birkaç makinede, baştan sona koşuyor.
 *
 * İlk 36 bölüm aynı sayfada, aynı şehri oynuyor; bölünemiyor (`CITY`). Öbür
 * bölümlerin her biri kendi sayfasını açıyor ve birbirinden habersiz.
 */

export const CITY = 'Ana şehir';

/**
 * Bölümün CI'daki süresi, saniye (02571a6), dosyadaki sırayla. Yalnız
 * paylaşım için: yeni bölümün süresi yaklaşık yazılabilir, ama yazılmalı
 * (`apps/web/test/playtestShards.test.ts`).
 */
export const SECONDS = {
  'Ana şehir': 622,
  'Tohum Ligi': 184,
  'Tohum Ligi: lig sunucusu': 209,
  'Günün koşusu': 20,
  'Senaryo modu': 326,
  'Cila: glifler, konsol, telefon taraması, senaryo sonları': 98,
  'Kariyer: rozetler, bildirim, kalıcılık, telefon': 31,
  'Açılış: gölgelendiriciler': 38,
  'Akıcılık: kare ve gün': 22,
  'Değerlendirme: yardım, sayılar, İngilizce ekranlar': 48,
  'Ek kurallar: kurulum, oyun, zafer, kariyer': 17,
  'Büyük şehir': 22,
  'Holding': 76,
  'Açılış paketi: geç parçalar': 3,
  'Dil': 71,
  'Üçüncü dil: Almanca': 94,
  'Görünüm': 32,
  'Ayarlar ve erişilebilirlik': 64,
  'Kurulabilir ve çevrimdışı oyun': 23,
  'Müzik': 28,
  'Değerlendirme: Faz 1 sonu': 258,
  'Lojistik: nakliye terminali ve taşıma sözleşmeleri': 21,
  'Enerji: santraller, şebeke fiyatı ve yakıt sabitleme': 46,
  'Gayrimenkul: proje, kira ve kentsel dönüşüm': 60,
  'Turizm: otel ve ziyaretçi': 15,
  'İnşaat müdürü': 25,
  'Kuşatma: en güçlü rakibin karşı hamlesi': 37,
  'Erken zafer: hak, ilan ve tam hedef': 28,
  'Rakipler 2.0: husumet, ittifak ve tepkiler': 32,
  'Senaryo paketi II: nakliye, enerji ve dönüşüm': 90,
  'Değerlendirme: şirketin yolu': 54,
  'Mevsim ve hava': 68,
  'Önemli anlar': 83,
  'Şehir kartı': 94,
  'Değerlendirme: Faz 4 sonu': 12,
  'İçerik paketleri': 48,
  'Senaryo editörü': 28,
  'Pencere boyları ve Steam Deck': 81,
  'Kumanda ve yalnız klavye': 105,
  'Steam: Workshop ve skor tabloları': 42,
  'Sürüm 1.0: yenilikler, hata bildirme, sözlükler': 95,
  'Değerlendirme: Faz 6 sonu': 142,
  'Şehrin kimliği': 39,
  'Şehirler arası hat': 48,
  'Ticaretin fiyatı': 35,
  'Ticaretle zafer': 44,
  'Senaryo paketi III: turizm': 13,
  'Senaryo paketi IV: sağlık': 16,
  'Kampanya: bölümler, kilit, sıradaki': 63,
  'Kampanya: son senaryo, kampanya tamam ve final': 25,
  'Değerlendirme: Faz 7 sonu': 189,
  'Telefonda üst çubuk ve karar kartı': 20,
  'Mobil': 200,
};

const USAGE = 'Kullanım: node tools/playtest.mjs [--smoke | --shard=K/N | bölüm adı…] (1 ≤ K ≤ N)';

/** Bölümler `n` makineye: ağırdan hafife, her biri o an yükü en az olana. */
export function shardPlan(n) {
  const shards = Array.from({ length: n }, () => ({ load: 0, names: [] }));
  for (const [name, seconds] of Object.entries(SECONDS).sort((a, b) => b[1] - a[1])) {
    const lightest = shards.reduce((best, shard) => (shard.load < best.load ? shard : best));
    lightest.load += seconds;
    lightest.names.push(name);
  }
  return shards.map((shard) => shard.names);
}

/** Bu koşunun bölümleri: `--shard=K/N`, `--smoke` (ana şehrin başı), adında geçen söz; yoksa hepsi. */
export function selection(argv) {
  const all = Object.keys(SECONDS);
  const shard = argv.find((arg) => arg.startsWith('--shard='));
  const words = argv.filter((arg) => !arg.startsWith('--'));
  const unknown = argv.filter((arg) => arg.startsWith('--') && arg !== shard && arg !== '--smoke');
  if (unknown.length > 0 || (shard && (words.length > 0 || argv.includes('--smoke')))) throw new Error(USAGE);
  if (shard) {
    const [k, n] = (/^--shard=(\d+)\/(\d+)$/.exec(shard) ?? []).slice(1).map(Number);
    if (!k || !n || k > n) throw new Error(`${USAGE}: ${shard}`);
    return { names: new Set(shardPlan(n)[k - 1]), shard: { k, n } };
  }
  if (argv.includes('--smoke')) return { names: new Set([CITY]), shard: null };
  if (words.length === 0) return { names: new Set(all), shard: null };
  const lower = (text) => text.toLocaleLowerCase('tr');
  const names = all.filter((name) => words.some((word) => lower(name).includes(lower(word))));
  for (const word of words) if (!names.some((name) => lower(name).includes(lower(word)))) throw new Error(`"${word}" ile eşleşen bölüm yok.`);
  return { names: new Set(names), shard: null };
}
