/**
 * Play'e yükleme (Tur 89): AAB'yi Google Play Developer API'siyle iç test
 * kanalına koyuyor. Üçüncü taraf eylem yok: Node'un kendi `crypto`'su ve
 * `fetch`'i. Komut satırı `play-upload.mjs`, iş akışı `.github/workflows/lite-release.yml`.
 *
 * Akış (androidpublisher v3): servis hesabının JWT'siyle erişim jetonu →
 * düzenleme aç → paketi yükle → kanalın sürümü (sürüm notları üç dilde) →
 * düzenlemeyi işle. Bir adım düşerse düzenleme siliniyor; Play'de yarım
 * değişiklik kalmıyor.
 */
import { createSign } from 'node:crypto';

export const PACKAGE = 'com.catikur.capitalforgelite';
export const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const UPLOAD = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications';

const base64url = (data) => Buffer.from(data).toString('base64url');

/** Servis hesabının JWT'si (RS256): Google'ın jeton ucuna. */
export function serviceJwt(account, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(JSON.stringify({ iss: account.client_email, scope: SCOPE, aud: account.token_uri, iat, exp: iat + 3600 }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${signer.sign(account.private_key, 'base64url')}`;
}

/** Servis hesabı JSON'u: eksik alan varsa açık hata (anahtarın kendisi hatada yazılmıyor). */
export function parseAccount(json) {
  let account;
  try {
    account = JSON.parse(json);
  } catch {
    throw new Error('PLAY_SERVICE_ACCOUNT_JSON JSON değil (Google Cloud\'dan indirilen anahtar dosyasının tamamı olmalı).');
  }
  for (const field of ['client_email', 'private_key', 'token_uri']) {
    if (typeof account?.[field] !== 'string' || !account[field]) throw new Error(`PLAY_SERVICE_ACCOUNT_JSON: ${field} yok.`);
  }
  return account;
}

/** Play'in dilleri ve mağaza README'sindeki sürüm notu başlıkları. */
export const NOTE_LANGUAGES = [
  ['tr-TR', 'Türkçe'],
  ['en-US', 'English'],
  ['de-DE', 'Deutsch'],
];

/** Sürüm notları `ios-lite/store/README.md`'den (üç dil, Play'in sınırı 500 karakter). */
export function releaseNotes(readme) {
  const start = readme.indexOf("## Sürüm notları");
  if (start < 0) throw new Error('ios-lite/store/README.md: "Sürüm notları" bölümü yok.');
  const end = readme.indexOf('\n## ', start + 3);
  const section = readme.slice(start, end < 0 ? undefined : end);
  return NOTE_LANGUAGES.map(([language, title]) => {
    const block = new RegExp(`\\*\\*${title}\\*\\* \\(\\d+\\)\\s*\`\`\`\\n([\\s\\S]*?)\\n\`\`\``).exec(section);
    if (!block) throw new Error(`Sürüm notu yok: ${title}`);
    const text = block[1];
    if (text.length > 500) throw new Error(`${title} sürüm notu ${text.length} karakter (Play en çok 500).`);
    return { language, text };
  });
}

async function call(fetcher, url, init, step) {
  const response = await fetcher(url, init);
  const text = await response.text();
  if (!response.ok) throw new Error(`Play: ${step} başarısız (HTTP ${response.status}): ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : {};
}

/**
 * AAB'yi kanala koy. `log` ilerlemeyi yazıyor (jeton ve anahtar yazılmıyor).
 * Dönen: Play'in gördüğü sürüm kodu.
 */
export async function uploadBundle({ account, bundle, track = 'internal', status = 'completed', notes = [], packageName = PACKAGE, fetcher = fetch, now = Date.now(), log = () => {} }) {
  if (!['completed', 'draft'].includes(status)) throw new Error(`Bilinmeyen durum: ${status}`);
  const token = await call(
    fetcher,
    account.token_uri,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: serviceJwt(account, now) }).toString(),
    },
    'erişim jetonu',
  );
  const auth = { authorization: `Bearer ${token.access_token}` };
  const edit = await call(fetcher, `${API}/${packageName}/edits`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: '{}' }, 'düzenleme');
  log(`Düzenleme açıldı (${packageName}).`);
  try {
    const uploaded = await call(
      fetcher,
      `${UPLOAD}/${packageName}/edits/${edit.id}/bundles?uploadType=media`,
      { method: 'POST', headers: { ...auth, 'content-type': 'application/octet-stream' }, body: bundle },
      'paket yükleme',
    );
    log(`Paket yüklendi: sürüm kodu ${uploaded.versionCode}.`);
    await call(
      fetcher,
      `${API}/${packageName}/edits/${edit.id}/tracks/${track}`,
      {
        method: 'PUT',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ track, releases: [{ versionCodes: [String(uploaded.versionCode)], status, releaseNotes: notes }] }),
      },
      `${track} kanalı`,
    );
    await call(fetcher, `${API}/${packageName}/edits/${edit.id}:commit`, { method: 'POST', headers: auth }, 'işleme');
    log(`${track} kanalında (${status}).`);
    return uploaded.versionCode;
  } catch (error) {
    // Yarım düzenleme Play'de kalmasın.
    await fetcher(`${API}/${packageName}/edits/${edit.id}`, { method: 'DELETE', headers: auth }).catch(() => undefined);
    throw error;
  }
}
