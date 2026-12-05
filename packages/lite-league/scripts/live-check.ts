/**
 * Canlı denetimin işletme adımı (`liveCheck.ts`, `.github/workflows/lite-league.yml`):
 * haftalık geçiş ve beklenmedik hatalar (Tur 87).
 *
 *   node tools/run-node-script.mjs packages/lite-league/scripts/live-check.ts <url> [--strict] [--daily]
 *
 * `--strict`: geç kalan geçiş hata (main, elle, günlük); yoksa uyarı (PR).
 * `--daily`: günlük koşu; dünkü beklenmedik hata da hata.
 */
import { readWatch, watchReport } from './liveCheck';

const [url, ...flags] = process.argv.slice(2);
if (!url) {
  console.error('kullanım: node tools/run-node-script.mjs packages/lite-league/scripts/live-check.ts <url> [--strict] [--daily]');
  process.exit(2);
}
const report = watchReport(await readWatch(url), Date.now(), { strict: flags.includes('--strict'), daily: flags.includes('--daily') });
for (const line of report.lines) console.log(line);
process.exit(report.code);
