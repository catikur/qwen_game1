/**
 * Steamworks'ün kütüphanesini derlemenin çıktısında bulur (Tur 70; Tur 110'da
 * ayrı modül). `steamworks-sys` paketi kütüphaneyi kendi derleme betiğinin
 * çıktı klasörüne (`OUT_DIR`) kopyalıyor; `tools/steam-depot.mjs` onu oradan
 * Steam deposuna alıyor.
 *
 * Cargo o klasörün yerini değiştirdi (Tur 110'da ölçüldü):
 * - Rust 1.97 ve öncesi: `<profil>/build/steamworks-sys-<iz>/out/`;
 * - Rust 1.100: `<profil>/build/steamworks-sys/<iz>/out/`.
 * İkisi de aranıyor. Birden çok derleme varsa (önbellekten kalan eskisi,
 * başka özellik takımı) en son yazılan kütüphane alınıyor.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CRATE = 'steamworks-sys';

/** Bir `build` klasöründe `steamworks-sys`'in çıktı klasörleri, iki düzende. */
function outDirs(build) {
  const dirs = [];
  for (const entry of existsSync(build) ? readdirSync(build) : []) {
    if (entry.startsWith(`${CRATE}-`)) dirs.push(join(build, entry, 'out'));
    else if (entry === CRATE) {
      for (const hash of readdirSync(join(build, entry))) dirs.push(join(build, entry, hash, 'out'));
    }
  }
  return dirs;
}

/** Cargo'nun derleme klasöründe (`target`) Steamworks kütüphanesinin yolu. */
export function steamLibrary(target, library) {
  const releases = [join(target, 'release'), join(target, 'aarch64-apple-darwin/release'), join(target, 'x86_64-apple-darwin/release')];
  const found = releases
    .flatMap((dir) => outDirs(join(dir, 'build')))
    .map((dir) => join(dir, library))
    .filter((candidate) => existsSync(candidate));
  if (found.length === 0) throw new Error(`${library} bulunamadı: önce \`tauri build --features steam\``);
  return found.reduce((newest, candidate) => (statSync(candidate).mtimeMs > statSync(newest).mtimeMs ? candidate : newest));
}
