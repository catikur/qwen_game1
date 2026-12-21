/** Yan iş kollarının ölçümü (Tur 115): `pnpm sidelines`. Hesap `sidelinesRun.ts`'te (testi var). */
import type { CityTypeId } from '@capital/content';
import { HARD_SEEDS, SEEDS, play, type Run } from './sidelinesRun';
import type { PathProxy } from './proxy';

const pct = (value: number) => `%${Math.round(value * 100)}`;
const money = (value: number) => `${Math.round(value / 1000)} bin`;

function line(run: Run): string {
  const s = run.sources;
  const head = `${run.path.padEnd(7)} ${run.city.padEnd(8)} ${String(run.seed).padStart(2)}  ${run.won ? `zafer ${run.day}` : `yok ${run.day}`}`.padEnd(36);
  const src = `perakende ${pct(s.retail ?? 0)} enerji ${pct(s.energy ?? 0)} nakliye ${pct(s.freight ?? 0)} kira ${pct(s.realestate ?? 0)}`;
  const energy = run.plants ? ` · santral ${run.plants}, güç ${pct(run.plantUse)} dolu, boşta kalan ${pct(run.idleValue)} kâr` : '';
  const freight = run.terminals
    ? ` · terminal ${run.terminals}, filo ${pct(run.fleetUse)} dolu, ücret ${pct(run.feeEarned)} kâr; menzilde rakip üretim ${run.rivalProducers} (${money(run.rivalProducerValue)}/gün mal), ücret ${money(run.feeToday)}/gün`
    : '';
  const raid = run.raider > 0 || run.treasury > 0 ? ` · baskıncı ${pct(run.raider)}, hazine ${pct(run.treasury)}` : '';
  return `  ${head} ${src}${energy}${freight} · en büyük rakip ${run.rival} ×${run.rivalRatio.toFixed(2)}${raid}`;
}

const started = Date.now();
console.log('Yol vekilleri (dengeli ve liman kenti, tohum 1 · 7 · 42, en çok 1400 gün)');
for (const path of ['energy', 'freight', 'retail'] as PathProxy[]) {
  for (const city of ['balanced', 'port'] as CityTypeId[]) {
    for (const seed of SEEDS) console.log(line(play(path, city, seed)));
  }
}
console.log('\nAcımasız, serbest şehir (perakende vekili, sekiz tohum)');
for (const seed of HARD_SEEDS) console.log(line(play('retail', 'balanced', seed, 'hard')));
console.log(`\n${Math.round((Date.now() - started) / 1000)} sn`);
