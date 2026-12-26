/**
 * Geç oyunun ölçümü (Tur 131): `pnpm late [tohum…]`. Hesap `lateRun.ts`'te
 * (testi var). Koşular birbirinden bağımsız: makinenin çekirdekleri kadar
 * (en çok dört) kopya aynı işi paylaşıyor; üç şehirle bir buçuk dakika.
 */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { PLANS, SEEDS, play, report, type LateRun } from './lateRun';

declare const process: { exit(code: number): never; argv: string[] };

if (isMainThread) {
  const given = process.argv.slice(2).map(Number);
  if (given.some((seed) => !Number.isInteger(seed) || seed < 1)) {
    console.error('Kullanım: pnpm late [tohum…] (pozitif tam sayılar)');
    process.exit(2);
  }
  const seeds = given.length ? given : SEEDS;
  const started = Date.now();
  const jobs = PLANS.flatMap((_, plan) => seeds.map((seed, slot) => ({ plan, slot, seed })));
  const results: LateRun[][] = PLANS.map(() => []);
  const workers = Math.min(4, availableParallelism(), jobs.length);
  await Promise.all(
    Array.from({ length: workers }, () => new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url));
      const next = () => {
        const job = jobs.shift();
        if (job) worker.postMessage(job);
        else void worker.terminate().then(() => resolve());
      };
      worker.on('message', ({ plan, slot, run }: { plan: number; slot: number; run: LateRun }) => {
        results[plan]![slot] = run;
        next();
      });
      worker.on('error', reject);
      next();
    })),
  );
  report(results);
  console.log(`\n${Math.round((Date.now() - started) / 1000)} sn`);
} else {
  parentPort!.on('message', ({ plan, slot, seed }: { plan: number; slot: number; seed: number }) => {
    parentPort!.postMessage({ plan, slot, run: play(PLANS[plan]!.plan, seed) });
  });
}
