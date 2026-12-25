/** Sayıların yazılışı (Türkçe). Dar yerlerde satır kırılmasın diye birimden önce bölünmeyen boşluk. */
const NARROW = '\u00a0';

const number = (x: number, digits: number): string => x.toLocaleString('tr-TR', { maximumFractionDigits: digits });

/** 9.999 ₺ · 12,3 B ₺ · 262 B ₺ · 1,25 M ₺ */
export function money(x: number): string {
  const size = Math.abs(x);
  const sign = x < 0 && Math.round(size) > 0 ? '−' : '';
  const text =
    Math.round(size) < 10_000 ? number(Math.round(size), 0)
    : size < 99_950 ? `${number(size / 1e3, 1)}${NARROW}B`
    : size < 999_500 ? `${number(size / 1e3, 0)}${NARROW}B`
    : `${number(size / 1e6, 2)}${NARROW}M`;
  return `${sign}${text}${NARROW}₺`;
}

/** Sermaye ve benzeri: 23.450. Birimi yanında yazıyla ya da simgeyle. */
export const count = (x: number): string => number(Math.round(x), 0);

export function signed(x: number): string {
  return Math.round(x) > 0 ? `+${money(x)}` : money(x);
}

/** 0,25 → +%25 */
export function percent(x: number): string {
  return `${x < 0 ? '−' : '+'}%${Math.round(Math.abs(x) * 100)}`;
}

/** 2,5 → ×2,5 */
export function times(x: number): string {
  return `×${number(x, 2)}`;
}
