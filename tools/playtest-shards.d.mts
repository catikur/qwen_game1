/** Aynı sayfada oynanan ilk bölümlerin ortak adı. */
export const CITY: string;
/** Bölüm → CI'daki süresi (sn), dosyadaki sırayla. */
export const SECONDS: Readonly<Record<string, number>>;
/** Bölümlerin `n` makineye paylaşımı. */
export function shardPlan(n: number): string[][];
/** Komut satırının seçtiği bölümler. */
export function selection(argv: readonly string[]): { names: Set<string>; shard: { k: number; n: number } | null };
