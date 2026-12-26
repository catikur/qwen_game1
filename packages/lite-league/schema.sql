-- CapitalForge Lite lig sunucusu (Cloudflare D1, SQLite).
-- Kurulum: .github/workflows/lite-league.yml bunu uzak veritabanına uyguluyor.
-- D1 konsolu bu dosyayı olduğu gibi almıyor (açıklamalardaki ; ve kesme işareti): konsola
-- d1-console.sql yapıştırılır; bu dosya değişince `pnpm lite:d1-sql` onu yeniden üretir.

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  -- 0 Bronz, 1 Gümüş, 2 Altın, 3 Elmas.
  division INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- Oyuncunun o haftaki son kabul edilen gönderimi.
CREATE TABLE IF NOT EXISTS reports (
  player_id TEXT NOT NULL,
  week TEXT NOT NULL,
  score REAL NOT NULL,
  city INTEGER NOT NULL,
  stars INTEGER NOT NULL,
  city_earned REAL NOT NULL,
  levels TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (player_id, week)
);

-- Haftalık gruplar: bölüm başına 30 kişilik.
CREATE TABLE IF NOT EXISTS groups (
  week TEXT NOT NULL,
  player_id TEXT NOT NULL,
  division INTEGER NOT NULL,
  group_no INTEGER NOT NULL,
  PRIMARY KEY (week, player_id)
);
CREATE INDEX IF NOT EXISTS groups_by_group ON groups (week, division, group_no);

-- Davet kodlu özel ligler.
CREATE TABLE IF NOT EXISTS leagues (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS league_members (
  code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (code, player_id)
);
CREATE INDEX IF NOT EXISTS members_by_player ON league_members (player_id);

-- Hafta sonu bölüm değişimi bir kez yapılıyor.
CREATE TABLE IF NOT EXISTS rollovers (
  week TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);

-- Reddedilen gönderimler (inceleme için).
CREATE TABLE IF NOT EXISTS rejects (
  player_id TEXT NOT NULL,
  week TEXT NOT NULL,
  reason TEXT NOT NULL,
  at INTEGER NOT NULL
);

-- App Attest: oyuncunun kanıtlanmış cihaz anahtarı (onaylar bununla doğrulanıyor).
CREATE TABLE IF NOT EXISTS attest_keys (
  key_id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  -- SubjectPublicKeyInfo (base64).
  public_key TEXT NOT NULL,
  -- production | development
  environment TEXT NOT NULL,
  -- Son onayın sayacı: sonraki daha büyük olmalı.
  counter INTEGER NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attest_keys_by_player ON attest_keys (player_id);

-- Kanıt için tek seferlik challenge (30 dakika; Apple'a ulaşılamazsa uygulama aynısıyla yeniden deniyor).
CREATE TABLE IF NOT EXISTS attest_challenges (
  player_id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- L10: bir hesabın cihazları (web, Android, taşınan iOS). İlk cihazın token'ı
-- players.token_hash'te de duruyor (eski iOS hesaplarının burada satırı yok).
CREATE TABLE IF NOT EXISTS tokens (
  token_hash TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  -- ios | web | android
  platform TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tokens_by_player ON tokens (player_id);

-- L10: sunucu yetkili kayıt (src/saves.ts).
CREATE TABLE IF NOT EXISTS saves (
  player_id TEXT PRIMARY KEY,
  -- İyimser kilit: her eşitlemede bir artıyor.
  version INTEGER NOT NULL,
  -- LiteState (JSON).
  state TEXT NOT NULL,
  -- Günlüğün kullandığı gerçek zaman (ms): sunucunun saatini geçemiyor.
  cursor INTEGER NOT NULL,
  -- Son uygulanan gönderimin kimliği (yanıtı kaybolan tekrar edilirse).
  batch TEXT,
  at INTEGER NOT NULL
);

-- L10: genel yıldız tablosu (bütün platformlar) ve tablolardaki platform işareti.
CREATE TABLE IF NOT EXISTS profiles (
  player_id TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  stars INTEGER NOT NULL,
  city INTEGER NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS profiles_by_stars ON profiles (stars);

-- L10: başka cihaza taşıma kodu (tek seferlik, 10 dakika).
CREATE TABLE IF NOT EXISTS links (
  code TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS links_by_player ON links (player_id);

-- Tur 51'in tablosu (`seed_runs`): sunucunun doğrulamadığı koşular. Yeni kod onu
-- hiç okumuyor. Burada silinmiyor: şema Worker'dan önce uygulanıyor, eski
-- Worker yeni kod gelene kadar onunla çalışsın (Codex #81). Tur 51 canlıya
-- gittiyse, yeni Worker dağıtıldıktan sonra elle: DROP TABLE IF EXISTS seed_runs;

-- Tur 52: ana oyunun Tohum Ligi koşuları (`src/seed.ts`), sunucunun yeniden
-- oynattığı. Oyuncu başına haftada tek satır: en iyisi. Hesap `players` +
-- `tokens` (platform `capital`).
CREATE TABLE IF NOT EXISTS seed_verified (
  player_id TEXT NOT NULL,
  week TEXT NOT NULL,
  -- Satırın herkese görünen kimliği (oyuncunun kimliği gösterilmiyor); koşu iyileşse de aynı.
  id TEXT NOT NULL UNIQUE,
  company TEXT NOT NULL,
  ceo TEXT,
  -- Skor ve net değer eğrisi (JSON) sunucunun tekrarından.
  score REAL NOT NULL,
  curve TEXT NOT NULL,
  -- Koşu kodu (CF1.…) ve SHA-256 özeti: tablo özeti veriyor, kod ayrı uçtan iniyor.
  code TEXT NOT NULL,
  code_key TEXT NOT NULL,
  -- Günlük boş (hiç oynanmamış koşu); kopya denetimi bunları ayırmıyor.
  idle INTEGER NOT NULL DEFAULT 0,
  -- Satırdaki koşunun sunucu saati (eşit skorda önce gönderen).
  at INTEGER NOT NULL,
  PRIMARY KEY (player_id, week)
);
CREATE INDEX IF NOT EXISTS seed_verified_by_week ON seed_verified (week, score DESC, at);
CREATE INDEX IF NOT EXISTS seed_verified_by_code ON seed_verified (code_key);

-- Tur 51: hesabın son gönderim denemesi (daha kötüsü de). Aynı hesaptan iki
-- gönderim arası aralık tek koşullu yazımla ayrılıyor: aynı anda gelen iki
-- istekten yalnız biri geçiyor. Satırın saati (`seed_verified.at`) ileri alınmıyor.
CREATE TABLE IF NOT EXISTS seed_gaps (
  player_id TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);

-- Tur 51: IP başına saatlik sayaç. Anahtar IP ile saatin özeti; bir saatten
-- eskisi her yazımda siliniyor.
CREATE TABLE IF NOT EXISTS seed_limits (
  key TEXT PRIMARY KEY,
  hour INTEGER NOT NULL,
  count INTEGER NOT NULL
);

-- Tur 55: ana oyunun davetli ligleri (`src/seedLeagues.ts`). Lite'ın liglerinden
-- (`leagues`) ayrı: Lite'ın haftalık puanı ile Tohum Ligi'nin skoru aynı
-- tabloya girmesin. Ligin tablosu üyelerin `seed_verified` satırları; kurucu
-- ilk üye, ayrı bir sahiplik yok. Son üye ayrılınca lig siliniyor.
CREATE TABLE IF NOT EXISTS seed_leagues (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS seed_league_members (
  code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (code, player_id)
);
CREATE INDEX IF NOT EXISTS seed_league_members_by_player ON seed_league_members (player_id);

-- Tur 87: sunucunun beklenmedik hataları (HTTP 500), işletmecinin gözü. Kişisel
-- veri yok: UTC gün, uç (değişken parçaları :x), hata türü (tırnak içi, sayı ve
-- uzun dizgiler ayıklanmış), sayı ve son görülme. Sağlık ucu dünün ve bugünün
-- sayısını söylüyor, günlük canlı denetim dünkü hatada kırmızı. 30 günden
-- eskisi haftalık temizlikte siliniyor.
CREATE TABLE IF NOT EXISTS server_errors (
  day TEXT NOT NULL,
  route TEXT NOT NULL,
  kind TEXT NOT NULL,
  count INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (day, route, kind)
);

-- Tur 128: Lite 2 (`src/city.ts`). Puanları bugünkü Lite'ınkiyle aynı tabloya
-- girmiyor; hesap, ad, bölüm ve özel ligler ortak. Adı `city_` ile başlayan
-- tablolar henüz yoksa bugünkü Lite onlarsız çalışıyor.
CREATE TABLE IF NOT EXISTS city_holdings (
  player_id TEXT PRIMARY KEY,
  -- Aynı anda yazan iki cihazdan biri yeniden deniyor.
  version INTEGER NOT NULL,
  -- Holding (JSON), anları sunucunun saatiyle.
  state TEXT NOT NULL,
  -- Adayların, ustaların ve olayların tohumu.
  root INTEGER NOT NULL,
  -- Ortak tablonun yıldızı: yalnız sunucunun oynattığı ve kendi önerdiği şehirlerden.
  stars INTEGER NOT NULL,
  -- Haritadaki şehir sayısı (lig üçüncüden sonra açılıyor).
  sold INTEGER NOT NULL,
  -- Yıldızı sayılan son satışın anı.
  last_sale INTEGER NOT NULL,
  -- Haftanın şehrinden gelip henüz holdinge girmemiş sermaye.
  prize INTEGER NOT NULL DEFAULT 0,
  -- Yarım şehir (JSON: kurulum ve hamleler): başka cihaz oradan sürdürsün.
  draft TEXT,
  -- Yarım şehrin son değiştiği an: geciken cihaz yenisinin üstüne yazmıyor.
  draft_at INTEGER NOT NULL DEFAULT 0,
  -- Cihazların son gönderimlerinin kimlikleri (JSON): yanıtı kaybolan tekrar edilirse.
  batches TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS city_holdings_by_stars ON city_holdings (stars);

-- Haftanın şehrindeki haklar: oyuncu başına UTC günde bir. `value` boşken hak sürüyor.
CREATE TABLE IF NOT EXISTS city_runs (
  player_id TEXT NOT NULL,
  -- 2027-01-06 (UTC).
  day TEXT NOT NULL,
  week TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  -- Şehrin satış değeri: sunucu hamleleri oynatıp buluyor.
  value INTEGER,
  at INTEGER,
  -- Bitiren isteğe özgü: puan ve sermaye yalnız bu satırı o istek yazdıysa ekleniyor.
  stamp TEXT,
  moves TEXT,
  PRIMARY KEY (player_id, day)
);
CREATE INDEX IF NOT EXISTS city_runs_by_week ON city_runs (week);

-- Haftanın en iyi satışı; `at` onu yapan hakkın bittiği an (eşitlikte önce yapan önde).
CREATE TABLE IF NOT EXISTS city_scores (
  player_id TEXT NOT NULL,
  week TEXT NOT NULL,
  score INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (player_id, week)
);

-- Lite 2'nin haftalık grupları ve bölüm geçişi (`groups` ve `rollovers` gibi).
CREATE TABLE IF NOT EXISTS city_groups (
  week TEXT NOT NULL,
  player_id TEXT NOT NULL,
  division INTEGER NOT NULL,
  group_no INTEGER NOT NULL,
  PRIMARY KEY (week, player_id)
);
CREATE INDEX IF NOT EXISTS city_groups_by_group ON city_groups (week, division, group_no);
CREATE TABLE IF NOT EXISTS city_rollovers (
  week TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);
