/**
 * Komut satırı (`asc-certs.mjs`, Tur 89): "Lite gönderim"in açtığı Development
 * sertifikalarını geri al.
 *
 *   node apps/lite2-app/release/asc-certs-run.mjs snapshot|revoke-new <dosya>
 *
 * Ortam: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH (.p8 dosyası).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ascJwt, listDevelopmentCertificates, revokeNew } from './asc-certs.mjs';

function credentials() {
  const { ASC_KEY_ID: keyId, ASC_ISSUER_ID: issuerId, ASC_KEY_PATH: keyPath } = process.env;
  if (!keyId || !issuerId || !keyPath) throw new Error('ASC_KEY_ID, ASC_ISSUER_ID ve ASC_KEY_PATH gerekli.');
  return { keyId, issuerId, privateKey: readFileSync(keyPath, 'utf8') };
}

async function main([command, file]) {
  if (!['snapshot', 'revoke-new'].includes(command) || !file) {
    console.error('kullanım: node apps/lite2-app/release/asc-certs-run.mjs snapshot|revoke-new <dosya>');
    return 2;
  }
  if (command === 'revoke-new' && !existsSync(file)) {
    // Arşivden önceki liste okunamadıysa neyin yeni olduğu bilinmiyor: hiçbir şeye dokunma.
    console.log('::warning::Arşivden önceki sertifika listesi yok; hiçbir sertifikaya dokunulmadı.');
    return 0;
  }
  const token = ascJwt(credentials());
  if (command === 'snapshot') {
    const certificates = await listDevelopmentCertificates(token);
    writeFileSync(file, JSON.stringify({ certificates }));
    console.log(`Arşivden önce ${certificates.length} Development sertifikası.`);
    return 0;
  }
  const { certificates } = JSON.parse(readFileSync(file, 'utf8'));
  await revokeNew({ before: certificates, token, log: (line) => console.log(line) });
  return 0;
}

main(process.argv.slice(2))
  .then((code) => process.exit(code))
  .catch((error) => {
    console.log(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
