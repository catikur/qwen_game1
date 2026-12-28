# Lig sunucusu

Cloudflare Workers + D1. Tek sunucu üç ligi taşıyor:

- **Lite 2'nin haftanın şehri** (`/v2/…`, tasarım `docs/LITE-2-TASARIMI.md` §7). Açılacağı gün
  `packages/lite-league/wrangler.toml`'da (`LITE2_LEAGUE`), sıra `docs/YAYIN.md` §4'te.
- **Eski Lite'ın haftalık ligi, kayıtları ve cihaz taşıması** (`/v1/…`). Geçişten sonra 90 gün duruyor.
- **Ana oyunun Tohum Ligi** (`/v1/seed/…`). Sunucu her koşuyu gönderimde yeniden oynatıyor;
  tekrar koşu başına ~1,5–2 sn CPU harcadığı için Workers'ın ücretli planı gerekiyor.

**Canlı:** `https://capitalforge-lite-league.catikur.workers.dev` (adresin tek kaynağı
`packages/lite-league/address.txt`), veritabanı `capitalforge-lite-league` (bağlaması `DB`, kimliği
`wrangler.toml`'da), pazartesi 00:05 UTC cron'u. Her birleşmede ve PR'da "Canlı sunucu denetimi" işi
hesap açıyor, ligi okuyor, hesabı siliyor; sunucunun simülasyon ve model izini depodakiyle
karşılaştırıyor. `main`'de fark varsa iş kırmızı: aşağıdaki iki yoldan biriyle dağıt.

`TURNSTILE_SECRET` sırrını **tanımlama**: sunucu tarafı hazır ama istemcide doğrulama kutusu yok;
tanımlanırsa yeni web ve Android hesapları açılamıyor.

## Dağıtım

Birleşmek kendiliğinden dağıtmıyor; canlıya geçiş elle.

### Panelden (API anahtarı gerekmez)

1. `pnpm lite:league-bundle` →
   `packages/lite-league/dist/capitalforge-lite-league.js` (tek dosya).
2. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages →
   Create → Start with Hello World!**:
   - ad: `capitalforge-lite-league`;
   - **Deploy**.
3. **Edit code**: içindekini sil, dosyanın tamamını yapıştır, **Deploy**.
4. Worker'ın **Settings → Bindings → Add → D1 database**:
   - değişken adı `DB`;
   - veritabanı `capitalforge-lite-league`;
   - **Add binding**.
5. İsteğe bağlı: **Settings → Trigger events → Add → Cron**, `5 0 * * MON`
   (pazartesi bölüm değişimi; yapılmazsa ilk istekte yapılıyor). Gün adıyla
   yaz: Cloudflare'de `1` pazar demek.
6. Worker'ın adresi (`https://capitalforge-lite-league.<alt-alan>.workers.dev`)
   `packages/lite-league/address.txt`'ye yazılıyor; oyunlar, paketler ve denetim
   oradan okuyor.
7. Lite 2'nin ligi: **Settings → Variables and Secrets**, `LITE2_LEAGUE`; değeri
   `packages/lite-league/wrangler.toml`'daki gibi. Panelden yapıştırınca o dosya okunmuyor.

Kod değiştikçe 1 ve 3 tekrarlanıyor.

### CI'den (Actions; bugün kullanılan)

1. **My Profile → API Tokens → Create Token** aç:
   - **Edit Cloudflare Workers** şablonunu seç;
   - **Account → D1 → Edit** iznini ekle.
2. Depoya iki sır ekle (**Settings → Secrets and variables → Actions →
   Secrets → Repository secrets → New repository secret**; Variables sekmesi
   ya da bir Environment değil, iş akışı oradakileri görmüyor):
   - `CLOUDFLARE_API_TOKEN`: 1. adımdaki anahtar;
   - `CLOUDFLARE_ACCOUNT_ID`: Workers & Pages sayfasının sağındaki **Account ID**.
3. **Actions → Lite lig sunucusu → Run workflow**. İş, var olan veritabanını adından
   buluyor.
4. İsteğe bağlı: `main`'e her birleşmede dağıtım için depo değişkeni
   `LITE_LEAGUE_AUTODEPLOY` = `true` (**Settings → Secrets and variables →
   Actions → Variables**). Varsayılan kapalı: canlıya geçiş senin kararın
   (Tur 51, Codex #80). Sırlar olsa da değişken yoksa birleşme yalnız denetimi
   koşturuyor, dağıtmıyor.

### Sıra: önce şema, sonra kod

CI ikisini de yapıyor. Panelden dağıtırken yeni tablo varsa önce şema: **Storage & Databases → D1 →
capitalforge-lite-league → Console**, `packages/lite-league/d1-console.sql`'in satırları (toplu
yapıştırma hata verirse satır satır). `schema.sql`'i olduğu gibi yapıştırma: açıklamalarındaki `;`
ve kesme işaretleri konsolun ifadeleri ayırmasını bozuyor. Her tablo `IF NOT EXISTS`: var olanlar ve
içlerindeki veri değişmiyor, tekrar çalıştırmak zarar vermiyor.

## İşletme: sunucunun gözü

**Günlük denetim.** "Lite lig sunucusu" iş akışı her gün 06:17 UTC'de canlı
sunucuya yalnız okuyarak bakıyor (Tur 86): sağlık, simülasyonun ve Lite
modelinin izi, Tur 87'den beri haftalık geçiş ve dünün beklenmedik hataları.
Kırmızıysa GitHub iş akışının hatasını e-postayla bildiriyor. Sağlık ucu
(`GET /v1/health`) herkese açık:

- `rollover`: son haftalık geçişin haftası. Pazartesi 00:05 UTC'nin cron'u
  geçen haftayı kapatıyor, cron kaçarsa hesaplı ilk istek. Haftanın ilk
  saatinden sonra geçen hafta değilse denetim kırmızı.
- `errors`: beklenmedik hataların (HTTP 500) sayısı, `{yesterday, today}`
  (UTC). Günlük denetimde dünkü her hata kırmızı; birleşmede ve elle koşuda
  uyarı. `null`: hata tablosu yok, şema uygulanmamış.

**Hata sayacı.** Sunucu beklenmedik hatayı D1'deki `server_errors`
tablosunda sayıyor (`packages/lite-league/src/watch.ts`): gün, uç ve hata
türü. Kişisel veri yok: uçların değişken parçaları (lig kodu, hafta, koşu
kodu) `:x`; hata metninden tırnak içi, kimlik ve jeton gibi uzun dizgiler ve
sayılar ayıklanıyor. IP, ad, hesap kimliği yazılmıyor; gizlilik metni bu
yüzden değişmedi. 30 günden eski satırlar haftalık temizlikte siliniyor.
Cloudflare'ın Workers Logs'u kapalı (kullanıcının kararı, Tur 87):
Cloudflare'ın satırlara kendi istek bilgilerini ekleyip eklemediği
belgelerinde açık değil.
Hatanın ayrıntısı (yığın) yalnız canlı izlemede: panelde Worker'ın **Logs →
Real-time logs** sekmesi ya da `npx wrangler tail capitalforge-lite-league`.

Workers Logs'u açmak istersen `packages/lite-league/wrangler.toml`'e:

```toml
[observability]
enabled = true

[observability.logs]
invocation_logs = false
```

Kayıtlar 7 gün tutuluyor (Workers Paid'in payında). Açarsan gizlilik
sayfasına (`apps/lite2-web/public/privacy.html`, üç dil; 4 Ocak 2027'deki geçişe kadar
canlıdaki `apps/lite-web/public/privacy.html`) bir cümle ekle.

**Denetim kırmızıysa.**

1. **Geçiş gecikti:** Worker'ın **Settings → Trigger events**'inde
   `5 0 * * MON` var mı bak, yoksa ekle (`1` yazıyorsa pazar çalışıyor). Oyuncunun ilk isteği geçişi zaten
   yapıyor; kırmızı, cron'un çalışmadığını ve o günden beri kimsenin
   gelmediğini söylüyor.
2. **Dün hata oldu:** D1 konsolunda `packages/lite-league/ops.sql`'in
   "Sunucu hataları" sorgusu hangi uçta, hangi türde, kaç kez olduğunu
   gösteriyor. Tek seferlik `D1_ERROR: Network connection lost` gibi geçici
   bir hata kendiliğinden geçer. Aynı uç her gün hata veriyorsa ayrıntısı
   canlı izlemede; düzeltmesi kodda.
3. **Sağlık ucu okunamadı:** sunucu düşmüş. Cloudflare'ın durum sayfasına ve
   Worker'ın panelindeki hata oranına bak.

**İşletmecinin sorguları.** `packages/lite-league/ops.sql`: sunucu hataları,
haftalık geçişler, platforma göre hesaplar, yeni hesaplar, bu haftanın ligi
ve en yüksek puanları, reddedilen gönderimler, Tohum Ligi, son kurulan
ligler, ad arama. Her ifade tek satırda: konsola birini yapıştır, çalıştır.
Okuma bölümündekiler hiçbir şeyi değiştirmiyor. Sorgular
`test/ops.test.ts`'te bugünkü şemada deneniyor; şema değişince onlar da.

**Uygunsuz ad.** Süzgeç (`packages/lite-league/src/names.ts`) her adı
kayıtta denetliyor; kaçan olursa (bildirim info@conforcus.com'a ya da
tabloda görülür):

1. `ops.sql`'in arama sorgusuyla satırı bul (oyuncu adı, Tohum Ligi şirket
   adı ya da son kurulan ligler).
2. Düzeltme bölümündeki ifadeyle düzelt, yer tutucuya bulduğun kimliği ya da
   kodu yaz. Oyuncu adı "Oyuncu" ve kimliğin ilk dört hanesi, lig adı "Lig"
   ve kodu oluyor; ikisi de süzgeçten geçiyor, oyuncu ve lig yerinde
   kalıyor. Tohum Ligi'nde koşunun satırı siliniyor (koşu kodu adı da
   taşıyor).
3. Sözcüğü süzgece ekle (`BLOCKED_WORDS` ya da `BLOCKED_ROOTS`, testi
   `test/app.test.ts`), sunucuyu dağıt. Aynı ad bir daha giremiyor.

Ağır durumda hesap, e-postayla silme isteğindeki gibi siliniyor (aşağıda,
"E-postayla hesap silme isteği", 2. adım).

## E-postayla hesap silme isteği

Uygulamaya erişemeyen oyuncu için (Play'in web bağlantısı kuralı; sayfası
`apps/lite2-web/public/delete-account.html`).
Conforcus elle yürütüyor, en geç 30 günde yanıt. Sahipliğin kanıtı hesap
kimliğinin ilk 8 hanesi: uygulama onu Lig penceresinde, hesabın satırında
gösteriyor. Şirket adı herkese açık, tek başına kanıt değil (Codex #112).
Kimlik herkese açık bir yerde göründüyse (issue, forum, ekran görüntüsü) kanıt sayılmaz:
silmeden önce oyuncudan uygulamanın gösterdiği tam kimliği ya da silmenin
uygulamadan yapılmasını iste (Cursor #145). Kimlik bu yüzden depoya,
oyuncu bildirimine de yazılmıyor.

1. D1 konsolunda (**Storage & Databases → D1 → capitalforge-lite-league →
   Console**) hesabı e-postadaki kimlikle bul:

   ```sql
   SELECT p.id, p.name, p.created_at, f.platform, f.at FROM players p LEFT JOIN profiles f ON f.player_id = p.id WHERE p.id LIKE '1a2b3c4d%';
   ```

   Tek satır gelmeli; ad (varsa) ve cihaz (`platform`) e-postayla uyuşmalı.
   Kimlik yoksa, satır gelmiyorsa ya da uyuşmuyorsa silme: kimliğin Lig
   penceresinde nerede göründüğünü yazıp yeniden iste. Kimliği bulamayan
   oyuncuya: hesap başka cihaza taşındıysa oradan silebilir; adsız hesap
   180 gün sonra kendiliğinden siliniyor.
2. Sil (yalnız oyuncu satırı):

   ```sql
   DELETE FROM players WHERE id = 'kimlik';
   ```

   Hesap hemen kapanıyor: anahtarı geçmiyor, hiçbir tabloda görünmüyor.
   Öbür satırları (kayıt, puanlar, lig üyelikleri, anahtarlar) pazartesi
   cron'unun haftalık temizliği siliyor; kurduğu dolu ligin kuruculuğu en
   eski üyeye geçiyor. Bu yordam `test/contract.test.ts`'te deneniyor.
3. Oyuncuya yanıt ver. Silinen veri D1'in geri yükleme geçmişinde (Time
   Travel) 30 gün daha duruyor; gizlilik metni ve silme sayfası bunu söylüyor.

## Şema değişince

`schema.sql`'i düzenle, sonra `pnpm lite:d1-sql` konsol
dosyasını yeniden üretiyor. `test/consoleSql.test.ts` ikisinin eşit olduğunu,
konsol dosyasının açıklamasız ve ASCII olduğunu, satır satır (iki kez de)
çalıştırılınca şemanın aynısını kurduğunu ve Lite'ın eski veritabanındaki
veriye dokunmadığını denetliyor.

## Sürüm uyumu

- **Ana oyun.** Sunucu koşuyu yalnız kendi simülasyon sürümüyle yargılayabiliyor. Pages'teki oyun
  her birleşmede kendiliğinden güncelleniyor, sunucu elle. Simülasyonu değiştiren bir birleşmeden
  sonra (çekirdek ya da içerik) sunucuyu dağıt. O zamana kadar yeni koşular "sunucu bu sürümü henüz
  tanımıyor" diye bekliyor, dağıtılınca kendiliğinden gidiyor. Unutulursa denetim kırmızı.
- **Lite 2 ve eski Lite.** İstemci her istekte modelinin izini söylüyor; farklıysa sunucu 409
  `model` dönüyor. Modele dokunan değişiklikte sıra: `docs/YAYIN.md` §4.
- **Sınırlar.** `POST /v1/players`: IP başına saatte 10 hesap ve yalnız oyunun kökenleri. Haftalık
  temizlik 180 gündür girilmeyen adsız hesapları siliyor.
