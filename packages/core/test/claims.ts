/**
 * Denge testinin iddia yardımcıları (Tur 98a).
 *
 * Denge testinin karşılaştırmaları kaotik koşulara bakıyor; bir koşunun
 * kaybı ya da bir tohumun eksikliği iddiayı sessizce boşa düşürebiliyor
 * (Cursor Bugbot #128). Kararlar burada, saf ve birim testli.
 */

/** Bir senaryo koşusunun sonucu (denge testinin `result()` biçimi). */
export interface Outcome {
  won: boolean;
  /** Kaybın nedeni: 'time' süre doldu, 'takeover' devralındı… */
  reason?: string;
  /** Süre dolunca senaryonun skoru (fetihte kalan rakip sayısı). */
  score: number;
  day: number;
}

/**
 * Fetihte koşunun sonunda kalan rakip. Kazanan hepsini yutmuş; süresi
 * dolanın skoru kalan rakip sayısı; devralınan hiçbirini yutmamış sayılıyor
 * (skoru 0, ama ne avcı ne büyüyen için "rakip kalmadı" demek değil).
 */
export function rivalsLeftAt(run: Outcome, startRivals: number): number {
  if (run.won) return 0;
  return run.reason === 'time' ? run.score : startRivals;
}

/**
 * Öncü tekele ulaşıyor ve öbürlerinin hiçbiri ondan önce (ya da aynı gün)
 * ulaşmıyor. Hiçbiri ulaşmadıysa öncünün ulaşması yetiyor: kıyas sonsuz bir
 * ortancaya karşı boşa düşmüyor, kazanan her koşuya karşı yapılıyor.
 * `slack` gün pay (Tur 101): öbürlerinden biri öncüden en çok `slack - 1`
 * gün önce ulaşabilir; kıyas yine kazanan her koşuya karşı.
 */
export function noneEarlier(lead: Outcome, others: Outcome[], slack = 0): boolean {
  return lead.won && others.every((run) => !run.won || lead.day < run.day + slack);
}

/**
 * Birkaç koşu dizisinin (aynı tohum sırasıyla) hepsinin kazandığı
 * tohumlardaki ortalama zafer günleri: kaybı düşen dizi öbürlerinden başka
 * tohumlarla kıyaslanmıyor. Ortak tohum yoksa ortalamalar NaN.
 */
export function commonWonMeans(series: Array<Array<number | null>>): { means: number[]; seeds: number } {
  if (series.length === 0) return { means: [], seeds: 0 };
  const length = Math.min(...series.map((days) => days.length));
  const common = Array.from({ length }, (_, i) => i).filter((i) => series.every((days) => days[i] != null));
  const means = series.map((days) => (common.length > 0 ? common.reduce((sum, i) => sum + days[i]!, 0) / common.length : Number.NaN));
  return { means, seeds: common.length };
}

/** İki dizinin ikisinin de kazandığı tohumlardaki ortalamalar. */
export function pairedWonMeans(a: Array<number | null>, b: Array<number | null>): { a: number; b: number; seeds: number } {
  const { means, seeds } = commonWonMeans([a, b]);
  return { a: means[0]!, b: means[1]!, seeds };
}

/** Koşuların yarıdan çoğu kazanılmış. */
export function mostlyWon(days: Array<number | null>): boolean {
  return days.filter((day) => day !== null).length * 2 > days.length;
}

/**
 * Bir yolun vekili şehrin tohumlarının çoğunda kazanıyor ve kazanamadığı
 * her koşuda zafer eşiğini geçiyor: yol işliyor, zaferi önündeki rakip
 * alıyor (Tur 104). Rakipler de yapı menüsünün dürüst tahminiyle yatırınca
 * Meridyen şehir türlerinde liman kentinin enerji yolundan (Tur 98a'nın açık
 * bulgusu) başka yolları da geçiyor. Eşiğe varmayan ya da şirketini
 * kaybeden koşu yolu çürütüyor.
 */
export function pathHolds(runs: Array<{ day: number | null; reachedDay: number | null; lost: boolean }>): boolean {
  return mostlyWon(runs.map((run) => run.day)) && runs.every((run) => run.day !== null || (!run.lost && run.reachedDay !== null));
}

/**
 * Ortanca (Tur 100). Boş dizide NaN. Kaotik koşularda tek bir başa baş yarış
 * (liman kentinde turizm, sarsıntı 2: 575 yerine 1.327. gün) ortalamayı
 * %12 kaydırıyordu; ortanca kaydırmıyor.
 */
export function median(xs: number[]): number {
  if (xs.length === 0) return Number.NaN;
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * İki dizinin ikisinin de kazandığı tohumlarda a/b oranları (Tur 100):
 * aynı yol ve aynı tohum kıyaslanıyor, kaybı düşen koşu kıyasa girmiyor.
 */
export function pairedWonRatios(a: Array<number | null>, b: Array<number | null>): number[] {
  const ratios: number[] = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] != null && b[i] != null) ratios.push(a[i]! / b[i]!);
  }
  return ratios;
}

/** Kazanılan koşuların ortancası; hiç zafer yoksa NaN. */
export function wonMedian(days: Array<number | null>): number {
  return median(days.filter((day): day is number => day !== null));
}
