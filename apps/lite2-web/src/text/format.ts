/** Sayıların üç dilde yazılışı. Dar yerlerde satır kırılmasın diye birimden önce bölünmeyen boşluk. */
export const LANGS = ['tr', 'en', 'de'] as const;
export type Lang = (typeof LANGS)[number];
/** Dilin kendi dilindeki adı: menüsünü okuyamayan oyuncu da bulsun. */
export const LANG_NAMES: Record<Lang, string> = { tr: 'Türkçe', en: 'English', de: 'Deutsch' };

export interface Format {
  /** 9.999 ₺ · 12,3 B ₺ · 262 B ₺ · 1,25 M ₺ */
  money(x: number): string;
  /** Sermaye ve benzeri: 23.450. Birimi yanında yazıyla ya da simgeyle. */
  count(x: number): string;
  /** İşaretli para. */
  signed(x: number): string;
  /** İşaretli yüzde: 0,25 → +%25 */
  percent(x: number): string;
  /** İşaretsiz yüzde: 0,55 → %55 */
  pct(x: number): string;
  /** 2,5 → ×2,5 */
  times(x: number): string;
  /** Günün saati, cihazınkiyle: "bugün 17:00’ye" (ardından "kadar"), "5:00 PM today", "heute 17:00 Uhr". */
  until(at: number, now: number): string;
}

const GAP = '\u00a0';
const LOCALE: Record<Lang, string> = { tr: 'tr-TR', en: 'en-US', de: 'de-DE' };
/** Bin ve milyon. */
const UNITS: Record<Lang, readonly [string, string]> = { tr: [`${GAP}B`, `${GAP}M`], en: ['K', 'M'], de: [`${GAP}Tsd.`, `${GAP}Mio.`] };

/** Yönelme eki: rakamın ve onluğun okunuşuyla (üç’e, altı’ya, otuz’a). */
const UNIT = ['', 'e', 'ye', 'e', 'e', 'e', 'ya', 'ye', 'e', 'a'];
const TEN = ['a', 'a', 'ye', 'a', 'a', 'ye'];
const two = (x: number): string => String(x).padStart(2, '0');
type Day = 'today' | 'tonight' | 'tomorrow';
const CLOCK: Record<Lang, (day: Day, h: number, m: number) => string> = {
  tr: (day, h, m) => `${{ today: 'bugün', tonight: 'bu gece', tomorrow: 'yarın' }[day]} ${two(h)}:${two(m)}’${UNIT[(m || h) % 10] || TEN[(m || h) / 10]}`,
  en: (day, h, m) => `${h % 12 || 12}:${two(m)}${GAP}${h < 12 ? 'AM' : 'PM'} ${day}`,
  de: (day, h, m) => `${{ today: 'heute', tonight: 'heute Nacht', tomorrow: 'morgen' }[day]} ${two(h)}:${two(m)}${GAP}Uhr`,
};

function make(lang: Lang): Format {
  const number = (x: number, digits: number): string => x.toLocaleString(LOCALE[lang], { maximumFractionDigits: digits });
  const [thousand, million] = UNITS[lang];
  const money = (x: number): string => {
    const size = Math.abs(x);
    const sign = x < 0 && Math.round(size) > 0 ? '−' : '';
    const text =
      Math.round(size) < 10_000 ? number(Math.round(size), 0)
      : size < 99_950 ? number(size / 1e3, 1) + thousand
      : size < 999_500 ? number(size / 1e3, 0) + thousand
      : number(size / 1e6, 2) + million;
    return lang === 'en' ? `${sign}₺${text}` : `${sign}${text}${GAP}₺`;
  };
  const pct = (x: number): string => {
    const n = Math.round(Math.abs(x) * 100);
    return lang === 'tr' ? `%${n}` : lang === 'en' ? `${n}%` : `${n}${GAP}%`;
  };
  return {
    money,
    count: (x) => number(Math.round(x), 0),
    signed: (x) => (Math.round(x) > 0 ? `+${money(x)}` : money(x)),
    percent: (x) => `${x < 0 ? '−' : '+'}${pct(x)}`,
    pct,
    times: (x) => `×${number(x, 2)}`,
    until(at, now) {
      const when = new Date(at);
      const h = when.getHours();
      const day = h < 6 ? 'tonight' : when.toDateString() === new Date(now).toDateString() ? 'today' : 'tomorrow';
      return CLOCK[lang](day, h, when.getMinutes());
    },
  };
}

const FORMATS: Record<Lang, Format> = { tr: make('tr'), en: make('en'), de: make('de') };
export const formatOf = (lang: Lang): Format => FORMATS[lang];
