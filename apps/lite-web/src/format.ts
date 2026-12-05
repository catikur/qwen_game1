/**
 * Para ve süre biçimi (iOS `Format.swift` ile aynı). Türkçede B (bin), M,
 * Mr (milyar), Tn (trilyon), Ka (katrilyon); İngilizcede K, M, B, T, Qa;
 * Almancada Tsd., Mio., Mrd., Bio., Brd. (ana oyunla aynı).
 */
import { LOCALES, lang, type Lang } from './lang';

/** Büyükten küçüğe birimler (test: Swift'tekiyle aynı). */
export const UNITS: Record<Lang, ReadonlyArray<readonly [number, string]>> = {
  tr: [[1e18, 'Kn'], [1e15, 'Ka'], [1e12, 'Tn'], [1e9, 'Mr'], [1e6, 'M'], [1e3, 'B']],
  en: [[1e18, 'Qi'], [1e15, 'Qa'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']],
  de: [[1e18, 'Trio.'], [1e15, 'Brd.'], [1e12, 'Bio.'], [1e9, 'Mrd.'], [1e6, 'Mio.'], [1e3, 'Tsd.']],
};

const formatters = new Map<string, Intl.NumberFormat>();

function decimal(value: number, digits: number): string {
  const key = `${lang()}:${digits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(LOCALES[lang()], { minimumFractionDigits: digits, maximumFractionDigits: digits });
    formatters.set(key, formatter);
  }
  return formatter.format(value);
}

export function number(value: number): string {
  const units = UNITS[lang()];
  const sign = value < 0 ? '-' : '';
  const v = Math.abs(value);
  for (const [scale, suffix] of units) {
    if (v >= scale) return `${sign}${decimal(v / scale, v / scale >= 100 ? 1 : 2)} ${suffix}`;
  }
  if (v >= 100) return sign + decimal(v, 0);
  return sign + decimal(v, v >= 10 ? 1 : 2);
}

export function money(value: number): string {
  return lang() === 'en' ? `₺${number(value)}` : `${number(value)} ₺`;
}

export function percent(fraction: number): string {
  return decimal(fraction * 100, 0);
}

export function duration(seconds: number): string {
  const s = Math.round(Math.max(0, seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  // Sıfır alt birim yazılmıyor: "2 dk 0 sn" değil "2 dk".
  if (lang() === 'tr') {
    if (h > 0) return m > 0 ? `${h} sa ${m} dk` : `${h} sa`;
    if (m > 0) return sec > 0 ? `${m} dk ${sec} sn` : `${m} dk`;
    return `${sec} sn`;
  }
  if (lang() === 'de') {
    if (h > 0) return m > 0 ? `${h} Std. ${m} Min.` : `${h} Std.`;
    if (m > 0) return sec > 0 ? `${m} Min. ${sec} Sek.` : `${m} Min.`;
    return `${sec} Sek.`;
  }
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return sec > 0 ? `${m}m ${sec}s` : `${m}m`;
  return `${sec}s`;
}
