-- CapitalForge Lite lig sunucusu: işletmecinin sorguları (Tur 87).
-- Cloudflare panelinde Storage and Databases, D1, capitalforge-lite-league, Console.
-- Her ifade tek satırda: birini kopyala, yapıştır, çalıştır.
-- Okuma bölümündekiler hiçbir şeyi değiştirmiyor. Düzeltme bölümündekiler yazıyor:
-- önce okuma sorgusuyla doğru satırı bul, BÜYÜK HARFLİ yer tutucuyu değiştir.
-- Açıklamalarda noktalı virgül ve tırnak yok: konsol ifadeleri ayırırken bozuluyor.
-- Bu hafta: sunucunun haftası, bugünün ISO haftası (UTC, w). Yeni haftada henüz kimse gelmediyse sonuç boş, geçen hafta gösterilmiyor.
-- Yordam ve ne zaman hangisi: packages/lite-league/README.md, İşletme. Sorgular test/ops.test.ts içinde deneniyor.

-- == Okuma ==

-- Sunucu hataları: son 7 gün, uç ve hata türüne göre. Sağlık ucu ve günlük denetim bunları sayıyor.
SELECT day, route, kind, count, datetime(last_at / 1000, 'unixepoch') AS son FROM server_errors WHERE day >= date('now', '-7 days') ORDER BY day DESC, count DESC;

-- Haftalık geçişler: son beşi. Pazartesi 00.05 UTC cron, kaçarsa ilk hesaplı istek.
SELECT week, datetime(at / 1000, 'unixepoch') AS zaman FROM rollovers ORDER BY at DESC LIMIT 5;

-- Hesaplar platforma göre ve son 7 günde oynayanlar.
SELECT platform, COUNT(*) AS hesap, SUM(at >= (strftime('%s', 'now') - 7 * 86400) * 1000) AS son_7_gun FROM profiles GROUP BY platform ORDER BY hesap DESC;

-- Yeni hesaplar: son 14 gün, güne göre. Ana oyunun Tohum Ligi hesapları ayrı (onların adı hep boş), lite_adsiz lige katılmamış web ve Android hesabı.
SELECT date(created_at / 1000, 'unixepoch') AS gun, COUNT(*) AS hesap, SUM(ana) AS ana_oyun, SUM(name = '' AND ana = 0) AS lite_adsiz FROM (SELECT p.created_at, p.name, EXISTS (SELECT 1 FROM tokens t WHERE t.player_id = p.id AND t.platform = 'capital') AS ana FROM players p) GROUP BY gun ORDER BY gun DESC LIMIT 14;

-- Bu haftanın ligi: bölüme göre oyuncu, grup ve puan gönderen. Bölüm 0 Bronz, 1 Gümüş, 2 Altın, 3 Elmas.
WITH w AS (SELECT strftime('%Y', date('now', '-3 days', 'weekday 4')) || '-W' || printf('%02d', (strftime('%j', date('now', '-3 days', 'weekday 4')) - 1) / 7 + 1) AS week) SELECT g.week AS hafta, g.division AS bolum, COUNT(*) AS oyuncu, COUNT(DISTINCT g.group_no) AS grup, COUNT(r.player_id) AS puan_gonderen FROM groups g LEFT JOIN reports r ON r.player_id = g.player_id AND r.week = g.week WHERE g.week = (SELECT week FROM w) GROUP BY g.division ORDER BY g.division;

-- Haftanın oyuncuları: bu haftanın en yüksek on puanı.
WITH w AS (SELECT strftime('%Y', date('now', '-3 days', 'weekday 4')) || '-W' || printf('%02d', (strftime('%j', date('now', '-3 days', 'weekday 4')) - 1) / 7 + 1) AS week) SELECT r.week AS hafta, p.name, r.score, r.stars, f.platform, p.id FROM reports r JOIN players p ON p.id = r.player_id LEFT JOIN profiles f ON f.player_id = r.player_id WHERE r.week = (SELECT week FROM w) ORDER BY r.score DESC LIMIT 10;

-- Reddedilen gönderimler: son 7 gün, nedene göre. Akla yatkınlık denetimi, App Attest, model izi.
SELECT reason, COUNT(*) AS sayi, COUNT(DISTINCT player_id) AS hesap FROM rejects WHERE at >= (strftime('%s', 'now') - 7 * 86400) * 1000 GROUP BY reason ORDER BY sayi DESC;

-- Ana oyunun Tohum Ligi: bu haftanın ve bugünün koşusunun doğrulanmış koşuları ve en iyi skor.
WITH w AS (SELECT strftime('%Y', date('now', '-3 days', 'weekday 4')) || '-W' || printf('%02d', (strftime('%j', date('now', '-3 days', 'weekday 4')) - 1) / 7 + 1) AS week) SELECT week, COUNT(*) AS kosu, MAX(score) AS en_iyi FROM seed_verified WHERE week IN ((SELECT week FROM w), date('now')) GROUP BY week;

-- Lite özel ligleri: en son kurulan 20. Uygunsuz ada göz atmak için.
SELECT code, name, datetime(created_at / 1000, 'unixepoch') AS kuruldu, (SELECT COUNT(*) FROM league_members m WHERE m.code = leagues.code) AS uye FROM leagues ORDER BY created_at DESC LIMIT 20;

-- Ana oyunun davetli ligleri: en son kurulan 20.
SELECT code, name, datetime(created_at / 1000, 'unixepoch') AS kuruldu FROM seed_leagues ORDER BY created_at DESC LIMIT 20;

-- Oyuncu adını ara: ARANAN yerine adın bir parçası. Büyük küçük harf ayrımı yalnız İngilizce harflerde yok.
SELECT id, name, division, datetime(created_at / 1000, 'unixepoch') AS acildi FROM players WHERE name LIKE '%ARANAN%' LIMIT 20;

-- Tohum Ligi şirket adını ara: ARANAN yerine adın bir parçası.
SELECT id, week, company, score, player_id FROM seed_verified WHERE company LIKE '%ARANAN%' ORDER BY week DESC LIMIT 20;

-- == Düzeltme (yazıyor) ==

-- Uygunsuz oyuncu adı: Oyuncu ve kimliğin ilk dört hanesi. Oyuncu adını uygulamadan yeniden değiştirebilir, süzgeç yine denetler.
UPDATE players SET name = 'Oyuncu ' || substr(id, 1, 4) WHERE id = 'HESAP_KIMLIGI';

-- Uygunsuz Lite özel lig adı: Lig ve kodu. Üyeler ve tablo yerinde kalıyor.
UPDATE leagues SET name = 'Lig ' || code WHERE code = 'LIG_KODU';

-- Uygunsuz ana oyun davetli lig adı: Lig ve kodu.
UPDATE seed_leagues SET name = 'Lig ' || code WHERE code = 'LIG_KODU';

-- Tohum Ligi tablosunda uygunsuz şirket adı: koşunun satırını sil. Koşu kodu adı da taşıyor, yalnız adı değiştirmek yetmez.
DELETE FROM seed_verified WHERE id = 'SATIR_KIMLIGI';
