import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { steamLibrary } from '../../../tools/steam-library.mjs';

/**
 * Steam deposunun Steamworks kütüphanesi (Tur 110).
 *
 * `steamworks-sys` kütüphaneyi derleme betiğinin çıktı klasörüne kopyalıyor.
 * Cargo o klasörün yerini değiştirdi: Rust 1.97'de
 * `target/release/build/steamworks-sys-<iz>/out/`, Rust 1.100'de
 * `target/release/build/steamworks-sys/<iz>/out/`. `tools/steam-depot.mjs`
 * yalnız eskisini tanıyordu: Tur 110'da (CI'ın Rust'ı 1.100.1) Linux ve
 * Windows'un Steam deposu "libsteam_api.so bulunamadı" diye düştü.
 */
const roots: string[] = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** Geçici bir `target` klasörü; verilen göreli yollarda boş dosyalar. */
function target(files: readonly string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'capital-steam-depot-'));
  roots.push(root);
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), '');
  }
  return root;
}

describe('Steam deposu: Steamworks kütüphanesi (Tur 110)', () => {
  test('Rust 1.97 ve öncesinin düzeni: build/steamworks-sys-<iz>/out', () => {
    const root = target(['release/build/steamworks-sys-26107fde323a857e/out/libsteam_api.so']);
    assert.equal(steamLibrary(root, 'libsteam_api.so'), join(root, 'release/build/steamworks-sys-26107fde323a857e/out/libsteam_api.so'));
  });

  test("Rust 1.100'ün düzeni: build/steamworks-sys/<iz>/out", () => {
    const root = target(['release/build/steamworks-sys/6df328a0b1814e22/out/libsteam_api.so']);
    assert.equal(steamLibrary(root, 'libsteam_api.so'), join(root, 'release/build/steamworks-sys/6df328a0b1814e22/out/libsteam_api.so'));
  });

  test('Windows ve macOS: kendi adıyla; macOS evrensel derlemede mimarinin klasörü', () => {
    const windows = target(['release/build/steamworks-sys/aa/out/steam_api64.dll']);
    assert.equal(steamLibrary(windows, 'steam_api64.dll'), join(windows, 'release/build/steamworks-sys/aa/out/steam_api64.dll'));
    const mac = target(['aarch64-apple-darwin/release/build/steamworks-sys/bb/out/libsteam_api.dylib']);
    assert.equal(steamLibrary(mac, 'libsteam_api.dylib'), join(mac, 'aarch64-apple-darwin/release/build/steamworks-sys/bb/out/libsteam_api.dylib'));
  });

  test('birden çok derleme varsa en yenisi (önbellekten kalan eskisi değil)', () => {
    const root = target([
      'release/build/steamworks-sys-old/out/libsteam_api.so',
      'release/build/steamworks-sys/new/out/libsteam_api.so',
    ]);
    const old = join(root, 'release/build/steamworks-sys-old/out/libsteam_api.so');
    const fresh = join(root, 'release/build/steamworks-sys/new/out/libsteam_api.so');
    utimesSync(old, new Date('2026-10-29T20:30:00Z'), new Date('2026-10-29T20:30:00Z'));
    utimesSync(fresh, new Date('2026-12-19T05:09:00Z'), new Date('2026-12-19T05:09:00Z'));
    assert.equal(steamLibrary(root, 'libsteam_api.so'), fresh);
    utimesSync(old, new Date('2026-12-20T00:00:00Z'), new Date('2026-12-20T00:00:00Z'));
    assert.equal(steamLibrary(root, 'libsteam_api.so'), old);
  });

  test('başka paketin klasörü ve kütüphanesiz derleme sayılmıyor; yoksa ne yapılacağını söylüyor', () => {
    const root = target([
      'release/build/steamworks/cc/out/libsteam_api.so',
      'release/build/steamworks-0123/out/libsteam_api.so',
      'release/build/steamworks-sys/dd/out/bindings.rs',
    ]);
    assert.throws(() => steamLibrary(root, 'libsteam_api.so'), /libsteam_api\.so bulunamadı: önce `tauri build --features steam`/);
    assert.throws(() => steamLibrary(target([]), 'steam_api64.dll'), /steam_api64\.dll bulunamadı/);
  });
});
