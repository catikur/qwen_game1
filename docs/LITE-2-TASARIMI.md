# CapitalForge Lite 2 · "Şehri sen kur"

> Tasarım belgesi, 24 Aralık 2026 (Tur 121). Durum: **onaylandı**
> (kullanıcı, 24 Aralık: "Belgeyi onayla").
> Bugünkü Lite'ın belgesi `docs/LITE-TASARIMI.md`; o, geçiş turuna kadar
> yürürlükte. Teşhisin ölçümleri `docs/DURUM.md`, Tur 120.

## 1. Ne istendi, neden

Kullanıcının sözü (23 Aralık): "Idle bir oyuna göre bile eğlencesi az kaldı ve
çok predictable. Hem binalar zincirler hem de oynanış ve grafikler olarak genel
bir değişikliğe gitmemiz lazım."

Ölçüm onu doğruladı (Tur 120):

- Her an tek doğru düğme var; oyun onu parlatıyor.
- İlk saatten sonraki yedi saatte 10 yeni şey çıkıyor.
- Olaylar her oyunda aynı saniyede.
- Gelirin %99'u en yeni iki zincirden; eskiler ölüyor.

Kullanıcının kararları:

| Karar | Sözü | Tarih |
|---|---|---|
| Yön "Şehri sen kur": üç karttan biri, arsa, komşuluk | "Önerilerle devam et" | 24 Aralık |
| Oynanabilir denemeden sonra devam | "İkinci şehri istedim" | 24 Aralık |
| Bu belge; tempo T1 (§3.1) ve tek kod K1 (§3.2) | "Belgeyi onayla" | 24 Aralık |

Bugünkü Lite'tan süren kurallar: reklam ve uygulama içi satın alma yok, üç
platform aynı ligde.

**Denemenin söylediği ve söylemediği.** Deneme bir oyuncuya ikinci şehri
istetti. 12 bina, üç rakip, 5×5 tahta ve altı gün denendi. Şunlar denenmedi:
32 bina, yokken kazanç, lig, dördüncü şehirden sonrası, başka oyuncular.

## 2. Hedefler

1. **Her şehir başka oynansın.** Arazi, deste, belediye kuralı, rakip ve
   haberler birlikte değişiyor.
2. **Her dokunuş bir seçim olsun.** Oyun doğruyu parlatmıyor, sonucu gösteriyor.
3. **Dönünce bir şey bulunsun.** Sen yokken holding kazanıyor ve bir karar bekliyor.
4. **Uzaktan tanınan, elle dokunulan bir maket.** Şehir ekranın yarısından fazlası.
5. **Haftada bir herkes aynı şehirde.** Fark, kimin nasıl kurduğu.

**Kapsam dışı:** gerçek zamanlı çok oyunculu, sohbet, reklam ve satın alma, ana
oyunun borsa, meclis, sendika ve kredi sistemleri, 7×7 tahta, oyuncunun kendi
şehrini tasarlaması, mevsimlik etkinlikler.

**Bunlardan biri olursa çalışsa da başarısız sayılır:**

- Tek doğru düğme geri gelir: bir yol ötekileri hep geçer.
- Oyuncu beklemek zorunda kalır ya da yok diye ceza alır.
- Elde oynanabilir kart kalmaz.
- Küçük telefonda yakınlaştırmadan oynanmaz.
- Kuralları anlamak için uzun metin okumak gerekir.

## 3. Yaklaşımlar

### 3.1 Tempo: şehir ile bekleme nasıl birleşiyor

Denemede bekleme yoktu; şehir baştan sona senin hızında oynandı. Tasarım
notlarında ise bir şehir bir ile üç gün sürüyordu. İkisi ayrı oyunlar.

| Yol | Nasıl | Kazancı | Bedeli |
|---|---|---|---|
| **T1 · Şehir senin hızında, holding sen yokken** (seçilen) | Şehir denemedeki gibi, bıraktığın yerde bekler. Satılan şehirler holdinge gerçek saatle kâr payı öder | Beğenilen şey değişmiyor. Bekleme hiç duvar olmuyor | "Boşta" kısım şehrin kendisi değil, holding |
| T2 · Şehir gerçek saatle | Günde altı kart hakkı; bir şehir iki üç gün sürer | Klasik boşta oyun ritmi | Denenmedi. İkinci şehir isteği üç gün bekler |
| T3 · Karma: kart enerjisi | Kartlar zamanla dolar, bitince beklersin | Sık dönüş | Bekleme duvarı; satın alma yokken amacı da yok |

**Seçilen: T1** (önerimdi, kullanıcı onayladı).

### 3.2 Yapım: tek kod mu, iPhone ayrı mı

| Yol | Nasıl | Kazancı | Bedeli |
|---|---|---|---|
| **K1 · Tek kod** (seçilen) | Oyun web'de yazılır; iPhone da Android gibi aynı oyunu taşır (Capacitor) | Her kural ve ekran bir kez. Üç platform aynı gün aynı oyun. macOS'ta ~55 dakikalık kare işi her itişte koşmaz | iPhone'a özgü yerel his azalır; Game Center tablosu kalkar, ortak yıldız tablosu kalır |
| K2 · iPhone ayrı (bugünkü gibi) | Kurallar ve ekranlar bir de Swift'te | Yerel his, Game Center | Her tur iki kez yazılır ve eşitlenir; 3B sahne ikinci kez kurulur |
| K3 · Oyun motoru (Unity, Godot) | Baştan motorla | Güçlü sahne araçları | Web sürümü ağırlaşır; sunucunun oynattığı TypeScript kuralı ve bugünkü sınama düzeni kullanılamaz |

**Seçilen: K1** (önerimdi, kullanıcı onayladı). Lite iPhone mağazasında henüz
yok; geçişin en ucuz zamanı şimdi.

### 3.3 Yön (kullanıcı seçti)

"Listeyi derinleştir" (3–4 tur) ve "Birleştir ve büyüt" (5–7 tur) elendi.
Gerekçe tasarım notlarında ve DURUM'da.

## 4. Oynanış

### 4.1 Şehir

- **Süre:** altı gün. Her gün sabah, öğle, akşam ve gece var. Oyuncunun en az
  30 kararı var: 18 kart, 6 gazete, 6 gece planı. Ek kart alanlarda 47'yi
  buluyor (robot ölçümü, ortalama 35 kart).
- **Dakika:** bir şehir 10–15 dakika; istersen birkaç oturumda. Ölçümde bir
  karar 17 saniye sayılıyor: sekiz oyun saati yaklaşık 36 şehir.
- **Bırakmak serbest.** Her hamle kaydediliyor; şehir bıraktığın andan sürüyor
  ve sen yokken orada zaman geçmiyor.
- **Sıra:**
  1. *Sabah gazetesi:* üç başlık, olasılıkları %50, %30, %20. Birine hazırlanıyorsun.
     Biri öğlen gerçek oluyor.
  2. *Kart:* üç karttan birini seçip arsaya koyuyorsun. Her gün bir yenileme
     bedava. Ek kart parayla, fiyatı aynı gün içinde artıyor.
     *Arsa fiyatı* her sabah belli oluyor: şehir zenginleştikçe pahalanıyor, gün
     içinde değişmiyor, ucuzlamıyor (Tur 122; nedeni §4.8'de).
  3. *Gece planı:* sekiz plandan üçü sunuluyor (denemede beş plan vardı), biri
     seçiliyor. Hiçbir plan para kaybettirmiyor.
  4. *Rakip:* gece kuruyor; huyuna göre hiç, bir ya da iki bina. Her birinin yeri
     sabahtan bayrakla görünüyor.
- **Son:** şehir satılıyor. Değeri = kasa + 60 saatlik gelir. Rakibi geçen iki,
  ikiye katlayan üç yıldız alıyor; geçemeyen bir yıldızla yine devam ediyor.
- **Önizleme:** kart arsanın üstündeyken kendi geliri, komşulara etkisi ve
  fiyatı görünüyor. Hiçbir arsa "en iyi" diye işaretlenmiyor.

### 4.2 Şehri başka yapan beş şey

| Şey | Deneme | Lite 2 |
|---|---|---|
| Arazi | su, meydan, bereketli toprak, tepe | + anayol, koru |
| Deste | hep aynı 12 bina | sekiz ailenin üçü + sekiz özel binanın üçü |
| Belediye kuralı | 6 | 12 |
| Rakip | 3 | 6 |
| Haber | 12 | 24 |

**Deste kuralı.** Her şehrin destesinde 12 çeşit bina var: üç aile (9) ve üç
özel bina. Denemede çalışan yoğunluk bu; daha çok çeşit, üç kartlık elde
zincir kurmayı imkânsızlaştırıyor. Çeşitlilik destelerin farkından geliyor:
yalnız aileler 56 ayrı üçlü.

**El kuralı.** Üç karttan en az biri kurduğun bir şeye uyuyor ve en az biri
alınabilir. İlk elde bir dükkân, onun tedarikçisi ve bir özel bina var.

### 4.3 Binalar: 32 (8 aile, 8 özel) ve 16 uzmanlık

Marj kuralı bugünkü Lite'tan ve ana oyundan kalıyor: malı pazardan alan
dükkân %20, işlemesi yanında olan %55, tarlasına kadar kendi zinciri olan %85
marjla satıyor. "Yanında" dört komşu demek.

| Aile | Ham → işleme → dükkân | Dükkânın kendi kuralı |
|---|---|---|
| Ekmek | Buğday Tarlası → Değirmen → Fırın | Yanındaki Evler'den daha çok müşteri |
| Kahve | Kahve Bahçesi → Kavurma → Kafe | Yanındaki her başka dükkândan güç alır; kıyıyı sever |
| Moda | Pamuk Tarlası → Tekstil → Butik | Kart üç renkten biriyle gelir. Her gün bir renk moda; yarınınki akşam görünür |
| Deri | Besi Çiftliği → Tabakhane → Ayakkabıcı | Gündüz satmaz, stoklar. İstediğin an toptan satarsın; beklenen her gün fiyatı artırır, en çok üç gün |
| Teknoloji | Silisyum Ocağı → Çip Fabrikası → Elektronik | Her gün eline gelen bir kart ikinci seviye olur |
| Enerji | Güneş Tarlası → Şebeke → Enerji Satışı | Şebeke iki karo ötedeki işlemeleri de hızlandırır; Evler yanında istemez |
| Otomotiv | Maden → Parça Fabrikası → Oto Bayi | Günde bir kez, akşam, toplu satar; şehirdeki her başka işleme türü satışı büyütür |
| Havacılık | Alaşım Tesisi → Montaj Hattı → Havayolu | Şehirde tek olabilir, pahalıdır; her farklı dükkân türü için kazanır |

| Özel bina | Etkisi |
|---|---|
| Evler | Yanındaki dükkânlara müşteri |
| Park | Yanındaki dükkânlar ve evler |
| Rüzgâr Türbini | Yanındaki her bina; tepede iki kat |
| Depo | Zinciri iki karo öteden bağlar |
| Reklam Panosu | Aynı sıradaki ve sütundaki dükkânlar |
| Pazar Yeri | Yanındaki her farklı dükkân türü için kendisi kazanır |
| Liman | Yalnız kıyıya kurulur; bütün dükkânlar |
| Belediye | Şehirde tek; her gün bir taşıma hakkı daha |

- **Aileler birbirine mal verir.** İki aile aynı destedeyse komşulukları ek
  kazanç getirir: un ile kafe, kumaş ile oto bayi, deri ile oto bayi, çip ile
  oto bayi, çip ile havayolu, kahve ile havayolu, elektrik ile her işleme,
  havayolu ile kafe ve butik.
- **Seviye:** aynı kart aynı binanın üstüne konunca büyür, en çok üç seviye.
  Bina seviyeyle biçim değiştirir.
- **Uzmanlık:** dükkân üçüncü seviyeye gelince iki yoldan biri seçilir. Örnek:
  Saray Fırını az ve pahalı satar, Mahalle Fırını yanındaki dükkânları besler.
  Sekiz dükkân, on altı uzmanlık.

Denemeden fark: Ayakkabıcı Moda'dan çıkıp kendi ailesine geçiyor, Moda'nın
tarlası geliyor. Denemenin sayıları bu yüzden aynen taşınmıyor; denge yeniden
ölçülecek.

**Tur 122'nin ölçtüğü.** Dört aile ve dört özel binayla (Evler, Park, Türbin,
Pazar Yeri) kazanan planın ana ailesi olma payları §8'deki bandın içinde.

**Tur 124'ün netleştirdikleri.** 32 binanın hepsi oynanıyor. Belgenin açık
bıraktığı yerler böyle dolduruldu:

- **Teknoloji:** hediye kart iki seviye birden veriyor, fiyatı tek seviyenin.
  Yalnız Elektronikçi varken ve kartın iki seviyelik yeri varsa geliyor.
- **Enerji:** Şebeke başka işlemeleri ve onlardan mal alan dükkânları hızlandırır.
  Yanında Şebeke olan Evler müşteri göndermez.
- **Otomotiv:** mal gün boyu birikir, akşam bitince satılır; oyuncunun ayrıca
  satması gerekmez. Taşınan bayinin malı kaybolmaz.
- **Havacılık:** Havayolu bir şehrin iki ortak ailesinden biri olmaz, yalnız
  destede çıkar.
- **Depo:** ona değen binalar zincirde komşu sayılır; bir zincirde yalnız en
  büyük depo kazandırır.
- **Malın yolu:** birden çok tedarikçi varsa en uzun zincir, aynı uzunlukta
  olanlardan dükkâna en çok kazandıran sayılır.
- **Haber:** dört yeni ailenin haberi Tur 125'ten öne alındı.

**Tur 125'in netleştirdikleri: uzmanlıklar.** Seçim bedava ve geri alınmıyor.
Üçüncü seviyede kendiliğinden soruluyor; "Sonra" denirse binanın bilgisinde
duruyor, seçilmeden kalırsa son gece bir kez daha soruluyor. Uzman binanın köşesinde nişanı var: birinci yol yıldız, ikincisi baklava.

| Dükkân | Birinci yol | İkinci yol |
|---|---|---|
| Fırın | Saray fırını: zinciri tamsa ×1,3 | Mahalle fırını: yanındaki başka dükkânlara +%30 |
| Kafe | Kitaplı kafe: her komşu dükkândan +%30 daha | Paket servis: iki arsa uzağa kadar dükkânlara +%12 |
| Butik | Terzihane: moda günü ×2,2 yerine ×3,2 (satışta moda sayılmaz) | Günlük giyim: renge bakmaz, her gün ve satışta ×1,3 |
| Ayakkabıcı | Ismarlama: malı beş güne kadar değerlenir, en çok ×2,5 | Spor: biriktirmez, her saat satar, ×1,4 |
| Elektronikçi | Laboratuvar: günde iki hediye kart | İnternet satışı: her zaman +%50 |
| Enerji Satışı | Yeşil elektrik: şehirdeki her güneş ve rüzgâr +%13 | Şarj istasyonu: yanındaki her binana +%30 |
| Oto Bayi | Büyük galeri: her başka işleme türü +%20 yerine +%40 | Filo satışı: şehirdeki her başka dükkân +%15 |
| Havayolu | Aktarma merkezi: bütün başka dükkânlara +%12 | Kiralık uçak: her dükkân türü +%35 yerine +%55 |

Ölçümde her uzmanlık, dükkânının üçüncü seviyeye çıktığı şehirlerin en az
%20'sinde öbüründen iyi (en düşüğü %23).

### 4.4 Rakip

Rakip aynı tahtaya bina koyuyor. Sıradaki arsası bayraklı: ondan önce al,
gece bekçi koy ya da sonradan satın alıp yık. Altı rakip ana oyunun
kadrosundan:

| Rakip | Huyu |
|---|---|
| Kemal Doruk, müteahhit | Meydanı ve en değerli arsayı kapar |
| Deniz Yalın, pazarlamacı | Yanındaki dükkânlarından müşteri çalar |
| Aras Tunç, operasyon mühendisi | En iyi dükkânını kopyalar |
| Selin Aktaş, bakkal çırağı | Bir gece iki, bir gece bir bina kurar; tek binası zayıf, yanındaki her binası +%35 |
| Ela Berk, finansçı | İki gecede bir kurar; öbür günler bir binana teklif verir, satarsan parası peşin |
| Can Oral, teknoloji girişimcisi | İlk iki gece kurmaz; son iki gece ikişer kurar, binası güçlü |

**Ela'nın teklifi** (Tur 125). Almak istediği binanın köşesinde tabela var;
bilgisinde kasaya girecek para (birikmiş malıyla) ve gelirin ne kadar düşeceği
yazıyor. Fiyat, binanın satışa kadar getireceğinin 1–2,4 katı: ölçümde şehirlerin
yaklaşık üçte birinde satmak doğru. Bina yıkılmıyor, onun oluyor ve kendi
kurduklarının beşte biri kadar kazandırıyor. Ödediğinden ucuza geri vermiyor.

İlk şehirde rakip yumuşak, her şehirde biraz güçlü. Denemede büyümesi günde
×1,20'den başlayıp beşinci şehirde ×1,43'te duruyordu; Lite 2'de açılımlar
bitene kadar sürer, çünkü oyuncu da ustalarla güçleniyor. Rakip şehrin sırasına
göre büyür, senin nasıl oynadığını izlemez: iyi oynamak cezalandırılmaz. Üç
yıldız otuzuncu şehirde de uğraş ister (§8).

**Şehrin büyüklüğü aynı zamanda zorluğu** (Tur 126). Kasabanın rakibi yumuşak
(×0,74), şehrin ve büyükşehrinki çetin (×1,35 ve ×1,33). Satışı da öyle:
kasaba az ama güvenli veriyor, büyük şehir kazanılınca çok, kaybedilince
kusursuz kasabadan az. Hep kasaba seçen iyi oyuncu şehirlerin %96'sında üç
yıldız alıyor ama 21 açılımı dört beş gün (%14) geç bitiriyor. Şehrin sırasıyla gelen büyüme üçüncü şehirde ×1,32'ye varıp
orada duruyor (otuz ikincide ×1,34).

**Çeşit sırayla geliyor** (Tur 126). Altı rakibin, on iki kuralın ve bazı haber
ile gece planlarının hepsi ilk şehirlerde değil: Kemal, Deniz ve Aras baştan,
Selin beşinci, Ela on üçüncü, Can yirmi beşinci şehirde; beş kural baştan, on
ikisi otuz birinci şehirde tamam. "Her oyun saatinde yeni bir şey"
hedefi (§8) başka türlü tutmuyordu.

### 4.5 Şehirler arasında: holding

Oyunun "sen yokken" kısmı burası.

- **Harita:** satılan her şehir holdingin haritasında kalır ve saatte kâr payı
  öder. Payı yıldızı ve büyüklüğü belirler. Para birimi **sermaye**; şehrin
  içindeki ₺'den ayrı.
- **Birikme:** gerçek saatle, en çok 24 saat. Günde bir kez, aşağı yukarı aynı
  saatte giren neredeyse hiçbir şey kaçırmaz. Dönünce tek dokunuşla alınır.
- **Sen yokken:** dört saatten uzun ayrılıktan dönünce, satılmış
  şehirlerinden birinden iki seçenekli bir olay gelir. Seçim sermaye ya da
  sıradaki şehre bir başlangıç yardımı kazandırır; sermaye eksiye düşmez.
- **Sermaye neyi açar:** yeni oynama yollarını, çıplak çarpanı değil. Oyuncu
  Ekmek, Kahve ve Moda ile üç özel binayla başlar. Kalan beş aile, beş özel
  bina, sekiz ailenin uzmanlıkları, büyükşehir ve ikinci, üçüncü usta yeri
  sermayeyle açılır: 21 açılım. İlk şehrin satışı dördüncü aileyi açacak kadar
  kazandırır; desteler ikinci şehirden başlayarak ayrışır. Açılan aile kendi
  haberlerini ve ustasını da getirir; böylece yeni şeyler ilk günlere yığılmaz.
- **Usta:** her şehrin sonunda üç ustadan biri gelir ve kalıcı olur; toplam 16
  usta var. Yeni şehre en çok üçü götürülür. Denemede hepsi birikiyordu; uzun
  oyunda rakibi anlamsızlaştırırdı.
- **Sıradaki şehir:** üç aday. Her adayın arazisi, destesi, kuralı ve rakibi
  baştan görünür.

| Büyüklük | Tahta | Süre | Kural | Ne zaman |
|---|---|---|---|---|
| Kasaba | 5×5 | 6 gün | 1 | baştan |
| Şehir | 5×5 | 6 gün | 2 | üçüncü satıştan sonra |
| Büyükşehir | 6×6 | 8 gün | 2 | sermayeyle açılır |

**Hız hedefi.** Günde bir şehir oynayıp iki üç kez giren oyuncu haftada 4–5
açılım alır; 21'i dört beş haftada biter. Sermayesinin %30–50'si yokken
birikenden, kalanı şehir satışından gelir. Ondan sonra oyunu şehirlerin farkı
ve lig taşır.

**Tur 126'nın netleştirdikleri.**

- **Fiyat ve sıra.** Açılımların sırası serbest. Fiyat açılmış olanların
  sayısıyla artıyor: ilki yaklaşık 1.000, her sonraki 455 daha; aile biraz
  pahalı (×1,2), özel bina ve uzmanlık ucuz (×0,7–0,8), büyükşehir en pahalısı
  (×1,4). Bir uzmanlık önce ailesini, üçüncü usta yeri ikincisini, büyükşehir
  dört aileyi istiyor.
- **Sermaye.** Satış kasabada 1.300–1.700, şehirde 1.450–2.350, büyükşehirde
  1.500–2.800; kâr payı şehir başına saatte 2–7. Hepsi yıldıza göre.
- **Olay.** Birinci seçenek sermaye (bir buçuk saatlik kâr payı, en az 100),
  ikincisi sıradaki şehrin ilk gününe bir gece planının etkisi: beş kart, el
  ilanı, toptan fiyat, muhabir ya da hediye kart. Seçim birikeni de topluyor.
- **Usta.** Yeni sekizi: dört yeni ailenin ustası, Şantiye şefi (dükkâna mal
  verenler %40 ucuz), Simsar (günün ilk ek kartı %60 ucuz), Gece müdürü (gece
  %25 fazla), Avukat (rakip bayrağını senin binalarının yanına dikemiyor;
  bayraktan sonra yanına kurarsan yine geliyor). Emlakçı artık
  rakibin binasını da %40 ucuza alıyor; yalnız taşıma hakkı robotta ölçülebilir
  bir şey katmıyordu.
- **Saat.** Cihazın saati geri alınınca kazanç da kayıp da yok. İleri alan
  oyuncu kendi holdinginde öne geçer; ligin puanına holding girmediği için bu
  bir hile kapısı değil (sunucu turunda yeniden bakılacak).
- **Şehrin ortasında** holdinge menüden giriliyor: toplanıyor, yatırım
  yapılıyor; sıradaki şehir seçilmiyor. Açılan şey bir sonraki şehirden geçerli.

**21 açılımdan sonra (Tur 128).** Sermaye bitmeyen bir harcamaya gidiyor: sıradaki
şehrin ilk gününe yardım. Beş yardım (beş kart, el ilanı, toptan fiyat, muhabir,
hediye kart), her biri 2.500 sermaye, aynı anda bir tane. Çarpan değil, dönüş
olayının verdiğiyle aynı şey; ligin puanına etkisi yok. Yatırım sekmesinde,
yalnız bütün açılımlar bitince görünüyor.

### 4.6 Haftanın şehri (lig)

- Herkese aynı arazi, aynı kural, aynı rakip, **aynı eller ve aynı haberler**.
- 5×5 tahta, altı gün, iki kural. Bütün aileler, özel binalar ve uzmanlıklar
  açık sayılır; herkes haftanın üç ustasıyla başlar. Eski oyuncu yalnız daha iyi
  oynuyorsa öne geçer, yeni oyuncu açmadığı aileleri burada tadar.
- Lig, holdingde üçüncü şehir satılınca açılır. Haftanın destesi başlamadan
  önce, her ailenin kuralıyla birlikte görünür.
- Bitirilen her hak holdinge bir şehir satışı kadar **sabit** sermaye verir;
  yıldız, usta ve haritada yer vermez. Böylece o gün ligi seçen de holdingde
  geri kalmaz, puan da sermaye için kovalanmaz.
- Günde bir hak, haftada en çok yedi. En iyi satış değeri sayılır; eşitlikte
  önce yapan öndedir.
- İkinci hakta gelecek eli ve haberi biliyorsun. Bu bilerek böyle: haftanın
  şehri bir bulmaca, her gün daha iyi çözüyorsun. Holdingdeki şehirlerde sürpriz
  sürer, çünkü her biri bir kez oynanır.
- Bölümler (Bronz'dan Elmas'a), 30 kişilik gruplar, çıkma ve düşme, davet kodlu
  özel ligler bugünkü gibi sürer. Yalnız puanın anlamı değişir.
- Yarım kalan hak o UTC günü içinde sürer; gün bitince o ana kadarki değer
  sayılmaz, hak yanar.

**Adillik kuralı.** Denemede aynı şehri iki ayrı biçimde oynayan robotların
elleri yalnız %13, haberleri %31 aynı çıktı: rastgelelik tek sıradan geliyor ve
her hamle onu kaydırıyor. Lite 2'de arazi, kart, haber, rakip ve gece planı
ayrı sıralardan gelir; "beşinci el" herkes için beşinci eldir. Haftanın şehrinde
"biri uyar" kuralı yok, eller sabit; o yüzden haftanın tohumu yayımlanmadan önce
robotlarla oynatılır ve eli kilitleyen tohum elenir.

**Tur 128'in netleştirdikleri.**

- **Şehir haftanın adından doğuyor.** Ağ gerekmeden herkeste aynı. `pnpm
  lite2:weeks` haftaları robotlarla önceden oynatıyor; eli kilitleyen ya da çok
  dengesiz haftanın yerine sıradaki tohum geçiyor, seçilenler depoda.
- **Ödül** bitirilen her hak için 2.000 sermaye.
- **Sunucu hamleleri oynatıyor.** Cihaz değeri değil, hamle listesini gönderiyor;
  değeri sunucu aynı kurallarla buluyor. Holding de öyle: satış, açılım, usta ve
  toplama birer eylem olarak gidiyor, sonuçlarını sunucu hesaplıyor.
- **Saat.** Holdingin saati sunucununki: ileri alınan telefon saati kazandırmıyor.
- **Hesap sessiz.** İlk şehir satılınca adsız açılıyor, holding eşitleniyor. Ad
  yalnız lige girerken soruluyor. Oyun ligsiz ve çevrimdışı da bütünüyle oynanıyor.
- **Hesabı taşımak** on dakikalık bir kodla: holding, sürmekte olan şehir ve lig
  öbür cihazda açılıyor. İki cihazda çevrimdışı satılan şehirlerin ikisi de kalıyor.
  Sürmekte olan şehirde son oynayan cihazınki geçerli; öbürü bağlanınca onu alıyor.
- **Kopan bağlantı** hakkı yakmıyor: biten şehrin sonucu gün bitene dek bekliyor,
  bağlanınca gidiyor.
- **Gruba** haftanın şehrine başlayınca giriliyor, satınca değil.
- **Yıldız tablosu** yalnız sunucunun gördüğü satışları sayıyor. Ligden önce
  toplanmış yıldız holdingde duruyor, tabloya girmiyor.

### 4.7 İlk şehir öğretir

İlk şehir dört gün, iki aile (Ekmek, Kahve), bir özel bina (Evler). Her gün bir
şey açılır:

1. kart, arsa ve komşu;
2. gazete, ayrıca kartları değiştirmek ve ek kart;
3. rakip ve bayrağı;
4. gece planı ve satış.

Metin en çok iki kısa cümle; gerisi arsanın üstünde gösterilir. Oyunu bilen
"Atla" diyebilir.

Tur 123'te ekranla birlikte netleşenler:

- **Hep aynı şehir.** Kıyıköy'ün arazisi, ilk eli (Fırın, Değirmen, Evler),
  rakibi ve haberleri her oyuncuda aynı. Meydandaki Fırın'ın yanında Değirmen'e,
  onun yanında bereketli toprağa yer var: ilk günün dersi haritada kurulabiliyor.
- **Rakip burada büyük kuruyor** (×2,2). Yalnız iki gece kurduğu için bir katta
  rastgele oynayan robot bile hep üç yıldız alıyordu. Şimdi acemi robotun %99'u
  en az iki, %33'ü üç yıldız alıyor; plan yapan robot hep üç.
- **Ders balonu** panelin üstünde, gösterdiği arsalar tahtada yanıp sönüyor.
  Dersin yapılması gerekmiyor: başka bir hamle de dersi geçiriyor.

### 4.8 Tur 122'de değişen kurallar

Denemenin beş kuralı robotların ya da incelemenin önünde tutmadı.

**Arsa fiyatı.** Denemede fiyat güne bağlıydı (6. gün 127 kat). Yavaş başlayan
oyuncu fiyatın arkasında kalıyor, 3. günden sonra geliri hiç büyümüyordu; iyi
oynayan ise hep her kartı alabiliyordu. Aradaki fark 14 kattı ve hiçbir rakip
ikisine birden uygun olamıyordu. Fiyat artık şehrin sabahki gelirine bağlı. Kasa
ikinci günden sonra her ustalıkta kart fiyatının 6–13 katı; iyi oyuncu ile acemi
arasındaki fark 3,5 kat. İyi oynamak yine kazandırıyor (değer gelirle büyüyor), yalnız para
herkes için bir karar olarak kalıyor. İlk gün fiyat herkese 1 kat, mimarla başlayana da.
Rakip bundan etkilenmiyor.

**Rakibi satın almak.** Denemede bedel 60 saatlik gelirdi: son akşam rakibin
binalarını toplamak üç yıldızın kestirmesiydi. Bedel artık binanın rakibe şehrin
sonuna kadar getireceğinin 1,5 katı. Arsayı boşaltmak için hâlâ anlamlı.

**Bekçi.** Gece planı rakibi durdurmuyor, bayraklı arsayı koruyor: rakip o gece
başka yere, onda biri küçük kuruyor. Tamamen durdurduğunda her gece seçilecek
tek doğru düğmeydi (iyi robot %66 yerine %99 üç yıldız), yani §2'nin yasakladığı
şey.

**Son gece.** Yalnız o gece işe yarayabilen planlar sunuluyor: vardiya, bekçi ve
rakibin müşterileri. O gece işi kalmayan plan bunu düğmesinde yazıyor.
Yarına yarayan plan (el ilanı, keşif, toptan) son gece tuzak olurdu.

**Açık pazar.** Aynı dükkânı çoğaltmanın cezasını kaldırmıyor, yarıya indiriyor:
%89 yerine %70, öbür kurallar %50–65.

## 5. Görünüm ve his

- Şehir canlı üç boyutlu sahne; denemedeki maket dili sürer. Kamera sabit açı,
  yana kaydırınca biraz döner. Yakınlaştırmadan oynanır.
- Her binanın damında simgesi var. Zincir bağlanınca aralarında araç gider;
  kopuksa yol boştur.
- Günün anı ışıktan anlaşılır. Gece pencereler yanar, rakip o gece kurar.
- Zincir ilk kez tamamlanınca mahalle bir an parlar. Şehrin satışı da ayrı bir an.
- Arayüz "Cam & Bulut": cam kartlar, Fredoka ve Nunito, parlak düğmeler. Şehir
  ekranın en az yarısı.
- Bugünkü ayarların hepsi kalır: metin boyu, renk körlüğüne uygun palet,
  hareketi azalt, dört ses düzeyi, titreşim. Renge dayanan her şeyin (Butik'in
  rengi, rakibin bayrağı) bir de şekli olur.
- Üç dil: Türkçe, İngilizce, Almanca.

## 6. Yapının kuralları

- **Kurallar ekrandan ayrı, tek paket.** Aynı kod istemcide, sunucuda ve
  robotlarda çalışır. Zaman ve rastgelelik dışarıdan gelir.
- **Kayıt = tohum + hamleler.** Bir şehir yaklaşık 50–90 hamle; baştan oynatmak
  Node'da ortalama 0,6 ms (ölçüldü, 200 şehir).
- **Sunucu yetkili.** Haftanın şehrinde puanı sunucu hamleleri oynatarak bulur;
  istemcinin söylediği puan kullanılmaz. Bu yüzden cihaz kanıtına (App Attest)
  gerek kalmaz. Ortak yıldız tablosu da sunucunun oynattığı şehirlerden sayılır.
  Holdingin kâr payını sunucu kendi saatiyle hesaplar.
- **İnternet şart değil.** Şehirler ve holding çevrimdışı oynanır, bağlanınca
  eşitlenir. Haftanın şehrinde bir hakkı başlatmak ve bitirmek bağlantı ister.
- **Sunucu ile cihaz sermayede ayrışırsa** sunucunun hesabı geçerli, ama açılmış
  bir şey geri alınmaz ve oynanmış şehir silinmez; sermaye en az sıfıra iner. İki
  cihazda oynanınca sunucuya önce varan durur, ötekinin bekleyen hamleleri onun
  üstüne uygulanır (bugünkü kural). İki cihaz hesaba bağlanmadan ayrı ayrı oynadıysa
  daha çok şehir satmış olanın holdingi durur, eşitlikte önce varanınki (Tur 130a).
  Yarım şehir kendi holdingiyle gider: bırakılan holdinginki sunucudakini ezmez.
- **Kural değişince** haftanın şehri başladığı kuralla biter: kural paketi bir
  önceki sürümü de taşır, yeni kural lige pazartesi girer. Holdingde yarım kalan
  şehir de başladığı kuralla biter. İki sürümden eski bir yarım şehir kaldığı
  yerden yeni kuralla sürer; haritaya yazılır, yıldız tablosuna sayılmaz.
- **Hesap aynı:** adsız sessiz hesap, ad verince lig, taşıma kodu, hesap silme,
  180 gün kuralı. Kişisel veri eklenmez; ölçüm ya da izleme kodu konmaz.
- **Model izi** bugünkü gibi: istemci ile sunucunun kuralları farklıysa istek
  durur, hamleler saklı kalır.
- **Bütçe:** ilk açılış yazı tipleriyle en çok 500 KB (sıkıştırılmış; deneme
  ~370 KB). Sahnede en çok 200 çizim çağrısı ve 250 bin üçgen (deneme 156 ve
  194 bin). Ekranda hareket yokken sahne çizilmez, pil için.
- **Bildirimler** yerel, izinle, en çok üç çeşit: kâr payı doldu, haftanın şehri
  bitiyor, bir hakkın bekliyor. İzin bir kez soruluyor. Uygulama arka plana
  geçerken kuruluyor, dönünce siliniyor; 21.00–09.00 arası hiçbiri gelmiyor.
  Android bir saate kadar geciktirebildiği için son kurma saati 20.00. Son
  ikisi yalnız lige adıyla katılmış oyuncuya.
- **Telefonda kaydın yedeği** var. Tarayıcı deposu tamamen boşsa oyun yedekten
  açılıyor. Kayıt yerindeyse yalnız aynı holdingin daha ileri yedeği geçiyor,
  hesabıyla birlikte: telefon oyunu hamleden hemen sonra kapattıysa son
  hamleler oradan geliyor (Tur 130c). İleriyi saat değil kayıttaki sayaç söylüyor. Yedek o açılışta
  okunamadıysa okunana kadar yedek alınmıyor; arada başlanan oyunda
  yedektekinden az şehir satılmışsa yedek geri geliyor.

## 7. Geçiş

- Lite 2 geçiş turuna kadar ayrı adreste durur: `/lite2/`. Bugünkü Lite
  `/lite/`'te çalışmayı sürdürür, ona yalnız hata düzeltmesi yapılır.
- `/lite2/`'nin ligi geçişe kadar herkese kapalıdır, yerel sunucuyla sınanır:
  iki oyunun puanı aynı tabloya girmez. `/lite2/`'de biriken holding geçişte korunur.
- Geçiş bir pazartesiye (UTC hafta dönümü) denk gelir: eski ligin son haftası
  kapanır, bölümler işler, yeni hafta yeni oyunla başlar.
- Geçişte `/lite/` yeni oyunu açar, `/lite2/` oraya yönlenir. Hesap, ad, bölüm ve
  özel ligler sürer. Oyunun adı CapitalForge Lite; "Lite 2" yalnız yapım adı.
- **Eski yıldızlar** profilde "ilk holding" rozeti olarak durur ve bir kez başlangıç
  sermayesi verir; yeni yıldız tablosuna girmez. Eski oyunda iki günde 146 yıldız
  toplanabiliyordu, yenide bir şehir en çok üç veriyor: toplansalar tablo hiç
  kapanmazdı. Eski şehir haritada bir anı olur ve küçük bir kâr payı öder.
  Sayılar (Tur 130a): sermaye 500, her yıldız için 10 daha, en çok 2.000; kâr payı
  saatte 2 (tek yıldızlı kasaba kadar), ilk satıştan sonra işler. Eski oyunda dört
  görevi bitirmiş ya da bir şehir satmış oyuncu eski oyuncu sayılır.
- **Oyuncunun gördüğü:** ilk açılışta tek sayfa: ne değişti, eski holdingi nerede, kaç
  sermayesi var, hesabı duruyor mu. Dili, yazı boyu, renkleri, sesi, titreşimi ve
  hareket ayarı da gelir (yeni oyunda hamle yapmadıysa ve ayara dokunmadıysa). Yarım
  kalan `/lite2/` şehri ezilmez. Aynı hesabın ikinci cihazında sermaye bir daha
  verilmez; onun eski kaydında daha çok yıldız varsa yalnız farkı eklenir.
- **Açılış günü sunucuda yazılır** (`LITE2_LEAGUE = "2027-01-04"` gibi): sunucu bir kez,
  önceden dağıtılır, pazartesi 00:00 UTC'de kendisi açılır. O andan sonra bölümleri
  yalnız yeni lig değiştirir; eski oyunda açık kalan sekme değiştirmez.
- Eski kayıt silinmez, yeni kayıt ayrı yerde durur. Geri dönüş oyuncunun seçeneği
  değil, bizim emniyetimiz: ciddi bir sorunda eski sürüm depo geçmişinden yeniden
  dağıtılır ve kaldığı yerden açılır. Bu emniyet geçişten sonra 90 gün sürer.
- `ios-lite/` ve eski model, yeni iPhone paketi derlenip mağaza görselleri
  çıktıktan sonra depodan kalkar.
- Sunucu yeni kurallarla birlikte dağıtılır; her dağıtım kullanıcının onayıyla.

## 8. Eğlenceyi iddia etmeyeceğiz, ölçeceğiz

| Soru | Bugün | Hedef | Kim ölçer |
|---|---|---|---|
| Birden çok iyi yol var mı | bir yol 10 yıldız, ötekiler 3 | Aynı ustalıktaki dört planın en iyisiyle en kötüsü arasında en çok %25 (denemede %8) | robot |
| Ölü aile var mı | gelirin %99'u iki zincirden | Kazanan planın ana ailesi, en çok geliri getiren ailedir. Her aile, destede olduğu şehirlerin en az %20'sinde ana aile; hiçbiri %50'yi geçmiyor (eşit pay %33) | robot |
| Yeni şey bitiyor mu | 2.–8. saatte 10 | İlk sekiz oyun saatinin her birinde en az 6 kez ilk kez görülen bir şey (bina, haber, kural, rakip, usta, açılım) | robot |
| Başlangıç yumuşak mı | — | İlk üç şehirde acemi robot en az %25 iki yıldız | robot |
| Sonra da uğraştırıyor mu | — | 1.–40. şehirlerin hiçbir onluğunda iyi robot %75'ten çok üç yıldız almıyor; orta robot %15–45 arasında | robot |
| El boş kalıyor mu | — | Akıllı oynayan robotta oynanamayan el %1'in altında | robot |
| İkinci şehri istiyor mu | bir kişi evet | Denemeyi oynayan 4–6 kişinin çoğu kendiliğinden başlar | insan |
| Ertesi gün dönüyor mu | — | Aynı kişilerin en az yarısı | insan |

## 9. Yapım sırası

Her satır bir tur ve bir PR; son tur dört parça.

| Tur | İş | Bitti sayılır |
|---|---|---|
| 121 | Bu belge | Kullanıcı onayladı |
| 122 | Kurallar: ayrı rastgelelik sıraları, ilk üç aile + Deri, dört özel bina, deste kuralı, robotlar | Robot ölçümü CI'da; dört planın farkı hedefte |
| 123 | Şehir ekranı `/lite2/`: sahne, kart, önizleme, gazete, gece, satış, ilk şehrin öğretmesi | Üç ekran boyunda dokunarak baştan sona oynanıyor |
| 124 | Kalan dört aile ve dört özel bina: kural, görünüm, denge | Sekiz ailenin hiçbiri ölü değil |
| 125 | Altı rakip, 24 haber (on altısı Tur 124'te hazır), 12 belediye kuralı, uzmanlıklar, sekiz gece planı, ses ve titreşim | Aynı robot ölçümü yeşil |
| 126 | Holding: harita, kâr payı, açılımlar, ustalar, sen yokken, büyükşehir | Hız hedefi robotla tutuyor |
| **127** | **Oyuncu denemesi ve ayar** | Kullanıcı oynadı; 26 Aralık 2026'da **devam** dedi. Başka kişilerin oynadığı doğrulanmadı |
| 128 | Haftanın şehri ve sunucu: doğrulama, bölümler, özel ligler, eşitleme | Yerel sunucuyla uçtan uca; dağıtım onayla |
| 129 | iPhone ve Android paketi, bildirimler, üç dil, erişilebilirlik | İki paket CI'da derleniyor, kareler çıkıyor |
| 130a | Geçişin hazırlığı: eski holding, açılış günü, karşılama, çevrimdışı önbellek, gizlilik ve destek sayfaları | Eski kayıt yeni oyunda açılıyor; oyuncu daha bir şey görmüyor |
| 130b | Geçiş günü: `/lite/` yeni oyun, `/lite2/` oraya yönleniyor, vitrin; Faz 16 raporu | Kullanıcının seçtiği pazartesi, sunucu onayla dağıtıldıktan sonra |
| 130c | Mağaza metni ve görselleri üç dilde, gönderim yeni pakete, pakette lig, yedek kuralı (130b'den önce yapıldı) | İki mağazanın paketi CI'da derleniyor; gönderim kullanıcının hesapları ve sırlarıyla |
| 130d | Eski Lite'ın kodu depodan kalkıyor | Hiçbir iş akışı ona bakmıyor |

Tur 127 bir duraktı: insanlar dönmüyorsa lig ve mağaza turlarına geçilmeyecekti.
Kullanıcı oynayıp devam kararı verdi. §8'in iki insan ölçüsü (ikinci şehir, ertesi
gün dönüş) bir kişiyle ölçülmüş sayılmaz; açık duruyor.

## 10. Riskler

- **Fazla düşündürmesi.** Karşılığı: üç kart, tek arsa, süre baskısı yok, geri
  dönülebilen günlük bir taşıma.
- **Sekiz ailenin dengesi** denemeninkinden zor. Karşılığı: deste hep üç aile;
  aileler iki turda, ölçülerek giriyor.
- **Eski telefonda sahne.** Karşılığı: bütçe, hareketi azaltınca düşük ayrıntı.
  Gerçek cihazda ölçüm Tur 127'de.
- **Apple'ın "yalnız web sitesi" itirazı.** Karşılığı: oyun paketin içinde,
  çevrimdışı çalışıyor, titreşim ve bildirim yerel.

## 11. Kim neye karar verdi

**Kullanıcının onayladığı iki karar:** tempo (§3.1, T1) ve tek kod (§3.2, K1).

**Benim kararlarım.** Belgeyle birlikte onaylandı, değiştirilebilir. Tasarım notlarından ayrılanlar: 40 yerine 32
bina (sekiz uzman bina, on altı uzmanlığa döndü); 7×7 yerine en çok 6×6; beş
yerine üç seviye; eski yıldızların yeni tabloya girmemesi. Yeni olanlar: destede
üç aile ve üç özel bina; usta yeri üç; holding parasının şehirdeki ₺'den ayrı
olması; kâr payının 24 saat birikmesi; haftanın şehrinde günde bir hak, bütün
ailelerin açık olması ve holdinge sabit sermaye vermesi; Game Center'ın kalkması;
Ayakkabıcı'nın kendi ailesi; haftanın şehrinin yedi hakta da aynı kalması.

**Yapana bırakılan:** dosya ve paket adları, sunucu uçları ve tablolar, bütün
sayılar (§8'in hedefleri tuttuğu sürece), haber, kural, usta ve uzmanlıkların
tek tek metinleri, sahnenin çizim tekniği (§6'nın bütçesi içinde).
