/**
 * AAB'yi Play'in test kanalına yükle (Tur 89, `play.mjs`).
 *
 *   PLAY_SERVICE_ACCOUNT_JSON=… node apps/lite-android/tools/play-upload.mjs <app-release.aab> [internal] [completed|draft]
 *
 * Sürüm notları `ios-lite/store/README.md`'den, üç dilde. Uygulama Play'de
 * hiç yayımlanmadıysa Play yalnız `draft` kabul ediyor.
 */
import { readFileSync } from 'node:fs';
import { parseAccount, releaseNotes, uploadBundle } from './play.mjs';

const [bundlePath, track = 'internal', status = 'completed'] = process.argv.slice(2);
if (!bundlePath || !process.env.PLAY_SERVICE_ACCOUNT_JSON) {
  console.error('kullanım: PLAY_SERVICE_ACCOUNT_JSON=… node apps/lite-android/tools/play-upload.mjs <app-release.aab> [internal] [completed|draft]');
  process.exit(2);
}
try {
  const versionCode = await uploadBundle({
    account: parseAccount(process.env.PLAY_SERVICE_ACCOUNT_JSON),
    bundle: readFileSync(bundlePath),
    track,
    status,
    notes: releaseNotes(readFileSync(new URL('../../../ios-lite/store/README.md', import.meta.url), 'utf8')),
    log: (line) => console.log(line),
  });
  console.log(`::notice::Play ${track} kanalına yüklendi: sürüm kodu ${versionCode} (${status}).`);
} catch (error) {
  console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
