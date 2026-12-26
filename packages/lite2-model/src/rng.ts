/**
 * Adlı ve durumsuz rastgelelik (docs/LITE-2-TASARIMI.md §4.6, "Adillik kuralı").
 *
 * Denemede bütün zarlar tek sıradan geliyordu: bir oyuncunun fazladan çektiği
 * kart yarının haberini değiştiriyordu; aynı tohumda iki oyuncunun elleri yalnız
 * %13 aynı çıktı. Burada her zar yerinin adresinden bulunuyor: tohum, sıranın
 * adı ve yeri (gün, an, kaçıncı). Oyuncunun hamlesi hiçbir zarı kaydırmıyor.
 */
export type StreamName = 'land' | 'deck' | 'hand' | 'color' | 'fashion' | 'news' | 'rival' | 'plans' | 'masters' | 'offers' | 'gift' | 'offer' | 'hire' | 'event' | 'week';

export interface Rng {
  /** 0 ≤ x < 1. */
  next(): number;
  /** 0 … n−1. */
  int(n: number): number;
  pick<T>(list: readonly T[]): T;
  shuffle<T>(list: readonly T[]): T[];
  /** Ağırlıkla seçim; ağırlığı 0 olan seçilmiyor. */
  weighted<T>(list: readonly T[], weight: (item: T) => number): T;
}

/** Adresin 32 bitlik özeti (FNV-1a, sonra bitleri karıştırma: komşu adresler uzak düşsün). */
function address(seed: number, name: string, index: readonly number[]): number {
  let h = 0x811c9dc5;
  const byte = (b: number): void => {
    h = Math.imul(h ^ (b & 255), 0x01000193);
  };
  const word = (w: number): void => {
    for (let shift = 0; shift < 32; shift += 8) byte(w >>> shift);
  };
  word(seed | 0);
  for (let i = 0; i < name.length; i++) byte(name.charCodeAt(i));
  byte(index.length);
  for (const i of index) word(i | 0);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return h ^ (h >>> 16);
}

export function stream(seed: number, name: StreamName, ...index: number[]): Rng {
  let state = address(seed, name, index);
  // mulberry32
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number): number => Math.floor(next() * n);
  return {
    next,
    int,
    pick: (list) => list[int(list.length)]!,
    shuffle: (list) => {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
    weighted: (list, weight) => {
      const open = list.filter((item) => weight(item) > 0);
      let left = next() * open.reduce((sum, item) => sum + weight(item), 0);
      for (const item of open) if ((left -= weight(item)) < 0) return item;
      return open[open.length - 1]!;
    },
  };
}
