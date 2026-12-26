/**
 * Haftanın şehirlerinin tablosu: `pnpm lite2:weeks [hafta sayısı]`.
 *
 * Her hafta için eli kilitlemeyen ilk tohumu (`screen.ts`) bulup
 * `src/weeks.ts`'i yazıyor. Tablodaki haftalar değişmiyor, yalnız sonuna
 * ekleniyor: yayımlanmış haftanın şehri ortasında başka şehir olmasın.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { weekId, weekStart } from '../../lite-model/src/league';
import { SCREENED_UNTIL, WEEK_EDITIONS, WEEK_SKIPS, weekSetup } from '../src/index';
import { playable } from './screen';

const WEEK_MS = 7 * 86_400_000;
const count = Number(process.argv[2] ?? 156);
const first = weekStart(WEEK_EDITIONS[0]![0]);
const skips: [string, number][] = [];
let last = '';
for (let n = 0; n < count; n++) {
  const week = weekId(first + n * WEEK_MS);
  let skip = WEEK_SKIPS[week] ?? 0;
  if (week > SCREENED_UNTIL) while (!playable(weekSetup(week, skip))) skip += 1;
  if (skip) skips.push([week, skip]);
  last = week;
}
if (last < SCREENED_UNTIL) throw new Error(`tablo kısalıyor: ${last} < ${SCREENED_UNTIL}`);

let root = process.cwd();
while (!existsSync(join(root, 'pnpm-workspace.yaml'))) root = dirname(root);
const rows = skips.map(([week, skip]) => `  '${week}': ${skip},\n`).join('');
writeFileSync(
  join(root, 'packages/lite2-model/src/weeks.ts'),
  `/** ÜRETİLDİ (\`pnpm lite2:weeks\`, test/write-weeks.ts). Elle değiştirme: yayımlanmış haftanın şehri değişmemeli. */

/** Robotların elediği son hafta; sonrası elenmemiş ilk tohumla açılıyor. */
export const SCREENED_UNTIL = '${last}';

/** Haftanın kaç tohumu eli kilitlediği için atlandı; yazmıyorsa hiç. */
export const WEEK_SKIPS: Readonly<Record<string, number>> = {
${rows}};
`,
);
console.log(`${count} hafta, ${skips.length} tanesinde tohum atlandı; son hafta ${last}`);
