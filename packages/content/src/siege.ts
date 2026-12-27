/**
 * Son perde: kuşatma (Tur 136).
 *
 * Tur 131 ve 135 aynı yeri gösterdi: son üçte birde karar yok. Oyuncu öne
 * geçince kimse ona dokunmuyor, zafer günü net değerin yarısı kasada duruyor.
 * En güçlü rakip artık bekleyip kaybetmiyor: banka kredisiyle oyuncunun
 * hisselerini topluyor. Kaybedilebilen tek perde bu, o yüzden uzun
 * hazırlığı ve hesabını gösteren bir kartı var.
 *
 * Üç cevap, üçü de borsada zaten olan araçlar:
 *   - KALKAN: kendi hisseni geri al, süre dolsun. Emniyetli; parayı bağlıyor.
 *   - KARŞI SALDIRI: kuşatanı devral. Kuşatma sürerken hissesi %75 pahalı;
 *     hızlı, yetişmezse şirket gidiyor.
 *   - HALKA ARZ: ortak al. Bedava ama kurucu payı kalıcı olarak iniyor.
 * Dayanan, kredisini kapatırken zayıf düşen rakibi eski fiyattan alabiliyor.
 *
 * ÖLÇÜM (12 şehir, DURUM Tur 136). Primsiz saldırı hediyeydi: savunmasız
 * rakip zaferi 40 gün öne çekiyor, seçim kalmıyordu. İki kat fiyatla saldırı
 * kalkana yetişemiyor (−11 ve −15 gün, 12'de 4 kayıp). %75'te saldırı −20,
 * kalkan −15: hızlı olan riskli, emniyetli olan yavaş.
 * Eşiğin yarısında başlayan kuşatmada kasa zaten dolu, kalkan bir şey
 * istemiyordu; üçte birde para gerçekten seçiliyor.
 *
 * Rahat'ta kuşatma yok (`DifficultyDef.siege`). Baskınlar orada 320. günden
 * sonra başladığı için kuşatmayı yalnız yavaş oyuncu görüyordu ve cevap
 * vermeyen 12 yavaş oyuncunun 12'si şirketini kaybediyordu; Rahat'ın sözü tam
 * o oyuncuyu affetmek.
 */
export const SIEGE = {
  /** Şehirde yaratılan değer zafer eşiğinin bu payına varınca ilan ediliyor. */
  at: 1 / 3,
  /** Bu paydan sonra başlamıyor: zaferin eşiğindeki eski kayıt sürpriz görmesin. */
  until: 0.6,
  /** İlandan ilk alıma (gün). */
  warningDays: 20,
  /** Alım süresi (gün). */
  days: 60,
  /**
   * Rakibin günde topladığı, serbest hissenin payı (Dengeli); öbür
   * zorluklarda günlük baskın tavanıyla orantılı. Serbest hisseden sayıldığı
   * için her geri alım rakibi de yavaşlatıyor.
   */
  dailyShare: 0.0145,
  /** Kuşatma sürerken kuşatanın hissesi oyuncuya bu kadar pahalı. */
  premium: 0.75,
  /** Kalkan rakibin son payını buraya sığdırıyor (kontrol %50'nin üstü). */
  hold: 0.49,
  /** Süre dolunca rakibin zararı: çektiği kredinin payı. */
  fine: 0.25,
  /** Dayanan oyuncunun rakibi savunmasız bulduğu süre (gün). */
  openDays: 45,
  /** Bundan küçük (oyuncunun değerine oranla) rakibe banka kredi vermiyor. */
  minRival: 0.2,
} as const;
