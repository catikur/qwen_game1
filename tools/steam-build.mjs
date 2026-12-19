#!/usr/bin/env node
/**
 * SteamPipe'ın yükleme betiği (Tur 112). CI'daki "Steam'e yükleme" işi
 * (`.github/workflows/desktop.yml`) bunu koşuyor; elle yükleyen de koşabilir.
 *
 *   node tools/steam-build.mjs <içerik> <çıktı> [--commit <sha>] [--dal <ad>]
 *   node tools/steam-build.mjs --denetle [--dal <ad>]
 *
 * `<içerik>` içinde `windows/`, `macos/`, `linux/`: `steam-depot-<OS>`
 * paketlerindeki `steam-depot.tar`ların açılmışı. Betik
 * `<çıktı>/app_build.vdf`; steamcmd'nin günlükleri `<çıktı>/output/`.
 * Kimlikler `docs/steam/steampipe/kimlik.json`'dan (`tools/steampipe.mjs`).
 *
 * `--denetle`: yalnız kimlikler ve dal; CI paketleri derlemeden önce koşuyor,
 * eksik kimlikle bir saatlik derleme boşa gitmesin.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appBuild, branchOf, checkContent, readIds } from './steampipe.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);

function option(name) {
  const at = args.indexOf(name);
  if (at === -1) return undefined;
  const value = args[at + 1];
  args.splice(at, 2);
  return value ?? '';
}

function fail(message) {
  console.error(`steam-build: ${message}`);
  process.exit(1);
}

const check = args.includes('--denetle');
if (check) args.splice(args.indexOf('--denetle'), 1);
const commit = option('--commit') ?? '';
const branch = option('--dal') ?? '';

let ids;
try {
  ids = readIds(readFileSync(join(root, 'docs/steam/steampipe/kimlik.json'), 'utf8'));
  branchOf(branch);
} catch (error) {
  fail(error.message);
}
if (check) {
  console.log(`Steam: uygulama ${ids.app}; depolar ${Object.entries(ids.depots).map(([name, id]) => `${name} ${id}`).join(', ')}; dal ${branch || '(yok)'}`);
  process.exit(0);
}

const [content, output] = args;
if (!content || !output) {
  console.error('kullanım: node tools/steam-build.mjs <içerik> <çıktı> [--commit <sha>] [--dal <ad>]');
  process.exit(2);
}
const problems = checkContent(content);
if (problems.length) fail(`depoların içeriği eksik:\n  ${problems.join('\n  ')}`);

const version = JSON.parse(readFileSync(join(root, 'apps/desktop/src-tauri/tauri.conf.json'), 'utf8')).version;
const template = readFileSync(join(root, 'docs/steam/steampipe/app_build.vdf'), 'utf8');
const buildOutput = resolve(output, 'output');
mkdirSync(buildOutput, { recursive: true });
let vdf;
try {
  vdf = appBuild({ template, ids, version, commit, contentRoot: resolve(content), buildOutput, branch });
} catch (error) {
  fail(error.message);
}
const file = resolve(output, 'app_build.vdf');
writeFileSync(file, vdf);
console.log(`SteamPipe: ${file} (uygulama ${ids.app}, sürüm ${version}${commit ? `, ${commit.slice(0, 7)}` : ''}, dal ${branch || '(yok)'})`);
