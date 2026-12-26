/**
 * App Store Connect: "Lite gönderim"in açtığı Development sertifikalarını geri
 * al (Tur 89, kullanıcının kararı; Bugbot #119).
 *
 * GitHub'ın Mac'i her koşuda sıfırdan geliyor. Otomatik imzalı arşiv
 * (`-allowProvisioningUpdates`) yerelde imza anahtarı bulamayınca Apple
 * hesabında yeni bir "Apple Development" sertifikası açıyor; anahtarı koşuyla
 * birlikte gidiyor, sertifika hesapta kalıyor. Birikirse Apple'ın sınırı dolup
 * gönderim duruyor. Bu yüzden iş:
 *
 *   node apps/lite2-app/release/asc-certs-run.mjs snapshot   <dosya>   # arşivden önce
 *   node apps/lite2-app/release/asc-certs-run.mjs revoke-new <dosya>   # iş bitince
 *
 * İkinci çağrı listeyi yeniden okuyor ve yalnız bu arada açılan, App Store
 * Connect API'nin açtığı ("Created via API") Development sertifikalarını iptal
 * ediyor. Mac'te açılmış sertifikalara ve Distribution sertifikalarına hiç
 * dokunmuyor; önceki liste yoksa hiçbir şeye dokunmuyor.
 *
 * Ortam: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH (.p8 dosyası). Üçüncü taraf
 * paket yok: Node'un kendi `crypto`'su ve `fetch`'i.
 */
import { sign } from 'node:crypto';

export const API = 'https://api.appstoreconnect.apple.com/v1';
/** Development sertifikalarının türleri (yeni ve eski ad). Distribution asla. */
export const DEV_TYPES = ['DEVELOPMENT', 'IOS_DEVELOPMENT'];
/** Xcode'un API anahtarıyla açtığı sertifikanın adı. */
const API_CREATED = /created via api/i;
/** Bir koşu bundan çok yeni sertifika açmış görünüyorsa bir şey ters: hiçbirine dokunulmuyor. */
export const MAX_REVOKE = 3;

const base64url = (data) => Buffer.from(data).toString('base64url');

/** App Store Connect'in JWT'si (ES256, 10 dakika). */
export function ascJwt({ keyId, issuerId, privateKey }, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const claims = base64url(JSON.stringify({ iss: issuerId, iat, exp: iat + 600, aud: 'appstoreconnect-v1' }));
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${header}.${claims}.${signature.toString('base64url')}`;
}

/** Hesaptaki Development sertifikaları (bütün sayfalar). */
export async function listDevelopmentCertificates(token, fetcher = fetch) {
  const out = [];
  let url = `${API}/certificates?filter[certificateType]=${DEV_TYPES.join(',')}&limit=200&fields[certificates]=certificateType,name,displayName,serialNumber,expirationDate`;
  while (url) {
    if (!url.startsWith(`${API}/`)) throw new Error(`App Store Connect: beklenmeyen sayfa adresi: ${url}`);
    const response = await fetcher(url, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`App Store Connect: sertifika listesi okunamadı (HTTP ${response.status}): ${(await response.text()).slice(0, 300)}`);
    const body = await response.json();
    for (const item of body.data ?? []) {
      const attributes = item.attributes ?? {};
      out.push({
        id: String(item.id),
        type: attributes.certificateType ?? '',
        name: attributes.name ?? '',
        displayName: attributes.displayName ?? '',
        serial: attributes.serialNumber ?? '',
      });
    }
    url = body.links?.next ?? null;
  }
  return out.filter((certificate) => DEV_TYPES.includes(certificate.type));
}

/** Önceki listede olmayanlar: API'nin açtıkları iptal edilecek, öbürleri yalnız bildirilecek. */
export function newCertificates(before, after) {
  const known = new Set(before.map((certificate) => certificate.id));
  const fresh = after.filter((certificate) => !known.has(certificate.id) && DEV_TYPES.includes(certificate.type));
  const apiCreated = (certificate) => API_CREATED.test(certificate.name) || API_CREATED.test(certificate.displayName);
  return { revoke: fresh.filter(apiCreated), keep: fresh.filter((certificate) => !apiCreated(certificate)) };
}

/** Koşunun açtığı sertifikaları iptal et; iptal edilenlerin kimlikleri. */
export async function revokeNew({ before, token, fetcher = fetch, log = () => {} }) {
  const after = await listDevelopmentCertificates(token, fetcher);
  const { revoke, keep } = newCertificates(before, after);
  for (const certificate of keep) log(`::warning::Bu arada açılmış ama API'nin açmadığı Development sertifikası, dokunulmadı: ${certificate.name} (${certificate.serial})`);
  if (revoke.length > MAX_REVOKE) {
    throw new Error(`${revoke.length} yeni sertifika: bir koşu için beklenenden çok, hiçbirine dokunulmadı. Apple Developer → Certificates'ta elle bak.`);
  }
  const failed = [];
  for (const certificate of revoke) {
    const response = await fetcher(`${API}/certificates/${encodeURIComponent(certificate.id)}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    if (response.ok) log(`Geri alındı: ${certificate.name} (${certificate.serial}).`);
    else failed.push(`${certificate.name} (${certificate.serial}): HTTP ${response.status}`);
  }
  if (failed.length > 0) throw new Error(`Sertifika geri alınamadı: ${failed.join('; ')}. Apple Developer → Certificates'tan elle iptal et.`);
  if (revoke.length === 0) log('Koşu yeni Development sertifikası açmamış.');
  return revoke.map((certificate) => certificate.id);
}
