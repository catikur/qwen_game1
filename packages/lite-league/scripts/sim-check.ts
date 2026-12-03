/**
 * Canlı denetimin simülasyon adımı (`simCheck.ts`, `.github/workflows/lite-league.yml`):
 * ana oyunun simülasyon izi ve Lite modelinin izi (Tur 82).
 *
 *   node tools/run-node-script.mjs packages/lite-league/scripts/sim-check.ts <url> [--strict] [--wait]
 *
 * `--strict`: fark ya da eski sunucu hata (main); yoksa uyarı (PR).
 * `--wait`: sunucu az önce dağıtıldı, yeni sürümün yayılmasını bir dakikaya kadar bekle.
 */
import { modelId } from '../../lite-model/src/index';
import { SERVER_REPLAY } from '../src/seed';
import { liteCheck, liteReport, simCheck, simReport } from './simCheck';

const [url, ...flags] = process.argv.slice(2);
if (!url) {
  console.error('kullanım: node tools/run-node-script.mjs packages/lite-league/scripts/sim-check.ts <url> [--strict] [--wait]');
  process.exit(2);
}
const wait = flags.includes('--wait') ? { attempts: 7, delayMs: 10_000 } : {};
const strict = flags.includes('--strict');
const local = SERVER_REPLAY.sim();
const sim = simReport(await simCheck(url, local, fetch, wait), local, strict);
console.log(sim.line);
// Tur 82: Lite modelinin izi.
const lite = liteReport(await liteCheck(url, modelId(), fetch, wait), modelId(), strict);
console.log(lite.line);
process.exit(Math.max(sim.code, lite.code));
