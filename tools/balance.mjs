// Denge testini N süreçte koşar (Tur 99).
//
// `node tools/balance.mjs [süzgeçler…] [--jitter=N] [--workers=N] [--shard=K/N]`
//
// `--shard=K/N` (Tur 107): bölümlerin K. makineye düşen payı; CI dengeyi
// iki makinede koşuyor. Paylaşım bölümlerin CI'daki süresinden
// (`balance.ts`, MAKİNELERE PAYLAŞIM); bayrak betiğe olduğu gibi geçiyor.
//
// Bölümler birbirinden bağımsız; sırayla koşunca CI'da 20 dakikayı geçti ve
// yavaş bir makinede işin 30 dakikalık sınırına çarptı. Betik bir kez
// paketleniyor, N kopyası aynı bölüm sırasını geziyor; bir bölümü ortak
// dizinde onun dosyasını ilk açan kopya koşuyor (`balance.ts`, `--claim`).
// Kopyaların çıktısı bölüm sırasıyla birleştiriliyor: okunan rapor tek
// süreçteki ile aynı düzende. `--workers` yoksa ya da 1 ise betik tek
// süreçte, eskisi gibi koşuyor.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findEsbuild } from './esbuild-path.mjs';

const ENTRY = 'packages/core/test/balance.ts';
const args = process.argv.slice(2);
const workersArg = args.find((arg) => arg.startsWith('--workers='));
const workers = workersArg ? Number(workersArg.slice('--workers='.length)) : 1;
if (!Number.isInteger(workers) || workers < 1 || workers > 8) {
  console.error(`--workers 1–8 arasında bir tam sayı olmalı: ${workersArg}`);
  process.exit(2);
}
const passThrough = args.filter((arg) => !arg.startsWith('--workers='));

const esbuild = findEsbuild();
if (!esbuild) {
  console.error('esbuild bulunamadı — `pnpm install` çalıştırın.');
  process.exit(2);
}
const work = mkdtempSync(join(tmpdir(), 'capital-balance-'));
const bundle = join(work, 'bundle.mjs');
execFileSync(esbuild, [ENTRY, '--bundle', '--platform=node', '--format=esm', `--outfile=${bundle}`], {
  stdio: ['ignore', 'ignore', 'inherit'],
});

if (workers === 1) {
  try {
    execFileSync(process.execPath, [bundle, ...passThrough], { stdio: 'inherit' });
    rmSync(work, { recursive: true, force: true });
  } catch (error) {
    rmSync(work, { recursive: true, force: true });
    process.exit(error.status ?? 1);
  }
  process.exit(0);
}

const claims = join(work, 'claims');
mkdirSync(claims);
const started = Date.now();

/** Bir kopyayı koşar; çıktısı bellekte, hata akışı doğrudan ekrana. */
function runWorker() {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [bundle, ...passThrough, `--claim=${claims}`], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      out += chunk;
    });
    child.on('close', (code, signal) => resolve({ out, code: code ?? 1, signal }));
  });
}

const results = await Promise.all(Array.from({ length: workers }, runWorker));
rmSync(work, { recursive: true, force: true });

// Her kopyanın çıktısı: önsöz (başlık, sarsıntı), bölümler (`@@bölüm i`
// ile başlıyor), en sonda `@@özet {…}`.
const sections = new Map();
let preamble = null;
let failures = 0;
const timings = [];
let broken = false;
for (const [n, { out, code, signal }] of results.entries()) {
  const parts = out.split(/^@@bölüm (\d+)\n/m);
  preamble ??= parts[0].replace(/^@@özet .*\n?/m, '');
  let summary = null;
  for (let i = 1; i < parts.length; i += 2) {
    let text = parts[i + 1];
    const tail = text.match(/^@@özet (.*)$/m);
    if (tail) {
      summary = JSON.parse(tail[1]);
      text = text.slice(0, tail.index);
    }
    sections.set(Number(parts[i]), text);
  }
  if (!summary) {
    const tail = parts[0].match(/^@@özet (.*)$/m);
    if (tail) summary = JSON.parse(tail[1]);
  }
  if (!summary) {
    // Kopya özet yazmadan düştü (istisna ya da sinyal): elindekini göster.
    broken = true;
    console.log(out);
    console.log(`\n!! ${n + 1}. kopya yarıda kaldı (çıkış ${code}${signal ? `, ${signal}` : ''})`);
    continue;
  }
  failures += summary.failures;
  timings.push(...summary.timings);
  if (code !== 0 && summary.failures === 0) broken = true;
}

// Çıkış kodu `process.exitCode` ile: çıktı bir boruya gidiyorsa (CI) Node
// yazımı sıraya koyuyor ve `process.exit` sıradakini atıyor. CI günlüğü
// ~100 KB'lık raporun ilk 64 KB'ında kesiliyor, son bölümler ve özet
// görünmüyordu (Tur 104; çıkış kodu yine doğruydu).
process.stdout.write(preamble ?? '');
for (const index of [...sections.keys()].sort((a, b) => a - b)) process.stdout.write(sections.get(index));
if (timings.length === 0 && !broken) {
  console.log('\nSüzgeçle eşleşen bölüm yok.');
  process.exitCode = 1;
} else {
  timings.sort((a, b) => a[2] - b[2]);
  console.log('\nBölüm süreleri:');
  for (const [name, ms] of timings) console.log(`  ${(ms / 1000).toFixed(1).padStart(6)} sn  ${name}`);
  console.log(`  ${workers} süreç, toplam ${((Date.now() - started) / 1000).toFixed(1)} sn`);
  if (broken) {
    console.log('\n=== BİR SÜREÇ YARIDA KALDI ===');
    process.exitCode = 1;
  } else {
    console.log(`\n=== ${failures === 0 ? 'TÜMÜ GEÇTİ' : `${failures} KONTROL KALDI`} ===`);
    process.exitCode = failures === 0 ? 0 : 1;
  }
}
