/**
 * Haftanın şehri (docs/LITE-2-TASARIMI.md §4.6): herkese aynı arazi, kural,
 * rakip, el ve haber. Şehir haftanın adından geliyor; sunucu, ekran ve robotlar
 * aynı işlevi çağırıyor, kimse kimseye tohum söylemiyor.
 */
import { FAMILY_IDS, MASTER_IDS, SPECIAL_IDS } from './content';
import { cityOf, type Setup } from './game';
import { masterFamily } from './holding';
import { stream } from './rng';
import { WEEK_SKIPS } from './weeks';

export const WEEK = {
  /** Haftanın şehri oyuncunun kaçıncı şehri sayılıyor: bütün rakipler, kurallar ve haberler gelmiş, rakip o kadar dişli. */
  no: 40,
  /** Bitirilen her hakkın sermayesi: ortalama bir şehir satışı. */
  prize: 2000,
  /** Lig, holdingde bu kadar satıştan sonra. */
  unlock: 3,
  masters: 3,
} as const;

/**
 * İlk hafta (dahil) → o haftadan başlayan baskı. Yeni baskı buraya henüz
 * başlamamış bir haftayla giriyor: süren hafta başladığı kuralla bitiyor.
 */
export const WEEK_EDITIONS: readonly (readonly [string, 3])[] = [['2026-W53', 3]];

/** `skip`: haftanın kaçıncı tohumu; tablo elenenleri atlıyor. */
export function weekSetup(week: string, skip: number): Setup {
  const match = /^(\d{4})-W(\d{2})$/.exec(week);
  if (!match) throw new RangeError(`hafta değil: ${week}`);
  const rng = stream(Number(match[1]) * 100 + Number(match[2]), 'week', skip);
  const edition = (WEEK_EDITIONS.filter(([from]) => from <= week).at(-1) ?? WEEK_EDITIONS[0]!)[1];
  const pool = { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS], specs: [...FAMILY_IDS] };
  const setup: Setup = { kind: 'town', seed: rng.int(0x7fffffff), no: WEEK.no, pool, masters: [], rules: 2, fixedHands: true, edition };
  const { families } = cityOf(setup);
  // Boşta oturan usta olmasın: ailesi destede olanlar ve genel olanlar.
  const useful = MASTER_IDS.filter((id) => !masterFamily(id) || families.includes(masterFamily(id)!));
  return { ...setup, masters: rng.shuffle(useful).slice(0, WEEK.masters) };
}

export const weekCity = (week: string): Setup => weekSetup(week, WEEK_SKIPS[week] ?? 0);
