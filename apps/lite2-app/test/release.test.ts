/**
 * "Lite gönderim": iki mağazanın test kanallarına tek düğme (Tur 89; Tur
 * 130c'den beri bu paket). Yalnız elle başlıyor; sırlar yoksa o mağazanın işi
 * atlanıyor; yapı numaraları her gönderimde büyüyor. Play'e yükleme üçüncü
 * taraf eylemsiz (`release/play.mjs`): servis hesabının JWT'si, düzenleme,
 * paket, kanal, işleme; bir adım düşerse düzenleme siliniyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
// @ts-expect-error — düz JS modülü (iş akışı onu derlemeden koşuyor).
import { PACKAGE, SCOPE, parseAccount, releaseNotes, serviceJwt, uploadBundle } from '../release/play.mjs';
// @ts-expect-error — düz JS modülü (iş akışı onu derlemeden koşuyor).
import { API as ASC_API, MAX_REVOKE, ascJwt, listDevelopmentCertificates, newCertificates, revokeNew } from '../release/asc-certs.mjs';

/** Depo kökü (testler /tmp'de tek parça koşuyor; yol cwd'den). */
function repo(path: string): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  return join(dir, path);
}
const read = (path: string) => readFileSync(repo(path), 'utf8');

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ACCOUNT = {
  client_email: 'lite-release@capitalforge.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  token_uri: 'https://oauth2.googleapis.com/token',
};
const NOW = Date.UTC(2026, 11, 5, 12);

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

test('Play: servis hesabının JWT\'si imzalı, kapsamı yalnız androidpublisher, bir saat', () => {
  const [header, claims, signature] = serviceJwt(ACCOUNT, NOW).split('.');
  assert.deepEqual(decode(header!), { alg: 'RS256', typ: 'JWT' });
  assert.deepEqual(decode(claims!), { iss: ACCOUNT.client_email, scope: SCOPE, aud: ACCOUNT.token_uri, iat: NOW / 1000, exp: NOW / 1000 + 3600 });
  assert.equal(SCOPE, 'https://www.googleapis.com/auth/androidpublisher');
  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${header}.${claims}`);
  assert.ok(verifier.verify(publicKey, signature!, 'base64url'), 'imza servis hesabının anahtarıyla doğrulanmalı');
});

test('Play: servis hesabı JSON\'u bozuksa açık hata, anahtar hatada yazılmıyor', () => {
  assert.throws(() => parseAccount('{"private_key": "GIZLI-ANAHTAR"'), (error: Error) => /JSON değil/.test(error.message) && !error.message.includes('GIZLI'));
  assert.throws(() => parseAccount(JSON.stringify({ ...ACCOUNT, client_email: '' })), /client_email yok/);
  assert.equal(parseAccount(JSON.stringify(ACCOUNT)).client_email, ACCOUNT.client_email);
});

test('Play: sürüm notları mağaza README\'sinden üç dilde, 500 karaktere sığıyor', () => {
  const notes = releaseNotes(read('apps/lite2-app/store/README.md')) as Array<{ language: string; text: string }>;
  assert.deepEqual(notes.map((note) => note.language), ['tr-TR', 'en-US', 'de-DE']);
  const { version } = JSON.parse(read('apps/lite2-app/package.json')) as { version: string };
  for (const note of notes) {
    assert.ok(note.text.startsWith(version), `${note.language}: ${version} ile başlamıyor`);
    assert.ok(note.text.length <= 500);
  }
});

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

/** Play'i taklit eden `fetch`: çağrıları kaydediyor; `fail` adımında hata veriyor. */
function fakePlay(fail?: string) {
  const calls: Call[] = [];
  const fetcher = async (url: string, init: { method: string; headers: Record<string, string>; body?: unknown }) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body });
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    if (fail && url.includes(fail) && init.method !== 'DELETE') return json(403, { error: { message: 'The caller does not have permission' } });
    if (url === ACCOUNT.token_uri) return json(200, { access_token: 'ya29.gizli-jeton', expires_in: 3599 });
    if (url.endsWith('/edits') && init.method === 'POST') return json(200, { id: 'edit-1' });
    if (url.includes('/bundles?uploadType=media')) return json(200, { versionCode: 2007 });
    if (url.includes('/tracks/')) return json(200, {});
    if (url.endsWith(':commit')) return json(200, { id: 'edit-1' });
    if (init.method === 'DELETE') return new Response('', { status: 204 });
    return json(404, {});
  };
  return { calls, fetcher };
}

test('Play: jeton → düzenleme → paket → iç test kanalı (notlarla) → işleme', async () => {
  const play = fakePlay();
  const bundle = Buffer.from('AAB baytları');
  const notes = [{ language: 'tr-TR', text: '0.7.0: deneme' }];
  const lines: string[] = [];
  const code = await uploadBundle({ account: ACCOUNT, bundle, notes, fetcher: play.fetcher, now: NOW, log: (line: string) => lines.push(line) });
  assert.equal(code, 2007);
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/edits`;
  assert.deepEqual(
    play.calls.map((call) => `${call.method} ${call.url}`),
    [
      `POST ${ACCOUNT.token_uri}`,
      `POST ${base}`,
      `POST https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PACKAGE}/edits/edit-1/bundles?uploadType=media`,
      `PUT ${base}/edit-1/tracks/internal`,
      `POST ${base}/edit-1:commit`,
    ],
  );
  const form = new URLSearchParams(String(play.calls[0]!.body));
  assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
  assert.equal(form.get('assertion')!.split('.').length, 3);
  assert.equal(play.calls[2]!.body, bundle);
  assert.equal(play.calls[2]!.headers['content-type'], 'application/octet-stream');
  assert.equal(play.calls[1]!.headers.authorization, 'Bearer ya29.gizli-jeton');
  assert.deepEqual(JSON.parse(String(play.calls[3]!.body)), { track: 'internal', releases: [{ versionCodes: ['2007'], status: 'completed', releaseNotes: notes }] });
  assert.ok(lines.every((line) => !line.includes('gizli-jeton') && !line.includes('PRIVATE KEY')), 'günlükte jeton ya da anahtar');
  assert.equal(PACKAGE, /applicationId "([^"]+)"/.exec(read('apps/lite2-app/android/app/build.gradle'))![1]);
});

test('Play: bir adım düşerse düzenleme siliniyor, işlenmiyor; durum yalnız completed ya da draft', async () => {
  const play = fakePlay('/tracks/');
  await assert.rejects(uploadBundle({ account: ACCOUNT, bundle: Buffer.from('x'), status: 'draft', fetcher: play.fetcher, now: NOW }), /internal kanalı başarısız \(HTTP 403\)/);
  assert.deepEqual(play.calls.slice(-1).map((call) => call.method), ['DELETE']);
  assert.ok(!play.calls.some((call) => call.url.endsWith(':commit')));
  await assert.rejects(uploadBundle({ account: ACCOUNT, bundle: Buffer.from('x'), status: 'inProgress', fetcher: fakePlay().fetcher }), /Bilinmeyen durum/);
});

/** İş akışının bir işi: `  <ad>:` satırından bir sonraki işe kadar. */
function job(workflow: string, name: string): string {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  assert.ok(start >= 0, `iş yok: ${name}`);
  const next = workflow.slice(start + 1).search(/\n  [a-z-]+:\n/);
  return workflow.slice(start, next < 0 ? undefined : start + 1 + next);
}

/** Bir işin adımları ve "Sırlar" adımından sonra hepsinin kapıya bağlı olması. */
function gatedSteps(body: string): string[] {
  const steps = body.split(/^      - /m).slice(1);
  const gate = steps.findIndex((step) => /^name: Sırlar$/m.test(step));
  assert.ok(gate === 0, 'ilk adım sırların kapısı');
  for (const step of steps.slice(1)) assert.match(step, /if: (always\(\) && )?steps\.secrets\.outputs\.ready == 'true'/, `kapısız adım: ${step.split('\n')[0]}`);
  return steps;
}

test('Lite gönderim: yalnız elle; sırlar yoksa atlanıyor; yapı numaraları büyüyor; üçüncü taraf eylem yok', () => {
  const workflow = read('.github/workflows/lite-release.yml');
  const on = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\npermissions:'));
  assert.match(on, /^  workflow_dispatch:$/m);
  assert.doesNotMatch(on, /push:|pull_request|schedule:/, 'birleşme bir şey göndermemeli (kullanıcı, Tur 89)');
  assert.match(on, /options: \[ikisi, ios, android\]/);
  assert.match(workflow, /^permissions:\n  contents: read$/m);
  for (const used of workflow.matchAll(/uses: ([^\s@]+)@/g)) assert.match(used[1]!, /^(actions\/|pnpm\/action-setup$)/, `üçüncü taraf eylem: ${used[1]}`);

  const ios = job(workflow, 'ios');
  assert.match(ios, /if: inputs\.platform != 'android'/);
  assert.match(ios, /\[ -z "\$ASC_KEY_ID" \] \|\| \[ -z "\$ASC_ISSUER_ID" \] \|\| \[ -z "\$ASC_KEY_P8" \]/);
  gatedSteps(ios);
  assert.match(ios, /-exportOptionsPlist \.\.\/\.\.\/release\/ExportOptions\.plist/);
  assert.match(ios, /name: Anahtarı sil\n\s+if: always\(\)/);

  const android = job(workflow, 'android');
  assert.match(android, /if: inputs\.platform != 'ios'/);
  assert.match(android, /\[ -z "\$PLAY_SERVICE_ACCOUNT_JSON" \] \|\| \[ -z "\$KEYSTORE_BASE64" \]/);
  gatedSteps(android);
  assert.match(android, /CODE=\$\(\(BASE \* 1000 \+ GITHUB_RUN_NUMBER\)\)/);
  assert.match(android, /node apps\/lite2-app\/release\/play-upload\.mjs \S+app-release\.aab internal "\$PLAY_STATUS"/);
  assert.match(android, /PLAY_STATUS: \$\{\{ inputs\.play_status \}\}/);
  assert.match(android, /name: Anahtarı sil\n\s+if: always\(\)/);
});

/** Bir işin adımları: adı (yoksa ilk satırı) ve metni. */
function steps(body: string): Array<{ name: string; text: string }> {
  return body
    .split(/^      - /m)
    .slice(1)
    .map((text) => ({ name: /^(?:name: (.+)|(.+))$/m.exec(text)!.slice(1).find(Boolean)!.trim(), text }));
}

/** Sırrı gören adımların adları. */
function usersOf(body: string, secret: string): string[] {
  return steps(body)
    .filter((step) => step.text.includes(`secrets.${secret} `) || step.text.includes(`secrets.${secret}}`))
    .map((step) => step.name);
}

test('Lite gönderim güvenliği: iş düzeyinde sır yok, her sır yalnız kullanan adımda (Cursor #119)', () => {
  const workflow = read('.github/workflows/lite-release.yml');
  const ios = job(workflow, 'ios');
  const android = job(workflow, 'android');
  for (const body of [ios, android]) assert.doesNotMatch(body.slice(0, body.indexOf('\n    steps:')), /secrets\./, 'iş düzeyinde sır');
  assert.deepEqual(usersOf(ios, 'APP_STORE_CONNECT_KEY_P8'), ['Sırlar', 'API anahtarı']);
  const idUsers = ['Sırlar', 'Development sertifikaları (önce)', 'Arşiv', "TestFlight'a yükle", 'Gönderimin açtığı sertifikalar'];
  assert.deepEqual(usersOf(ios, 'APP_STORE_CONNECT_KEY_ID'), idUsers);
  assert.deepEqual(usersOf(ios, 'APP_STORE_CONNECT_ISSUER_ID'), idUsers);
  assert.deepEqual(usersOf(android, 'PLAY_SERVICE_ACCOUNT_JSON'), ['Sırlar', 'Play iç test']);
  assert.deepEqual(usersOf(android, 'ANDROID_KEYSTORE_BASE64'), ['Sırlar', 'Yükleme anahtarı ve sürüm kodu']);
  // Bugbot #119: kapı yükleme anahtarının dört sırrına da bakıyor (biri eksikse Gradle imzada düşerdi).
  for (const secret of ['ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD']) assert.deepEqual(usersOf(android, secret), ['Sırlar', 'AAB']);
  const gate = steps(android).find((step) => step.name === 'Sırlar')!.text;
  for (const name of ['PLAY_SERVICE_ACCOUNT_JSON', 'KEYSTORE_BASE64', 'KEYSTORE_PASSWORD', 'KEY_ALIAS', 'KEY_PASSWORD']) assert.ok(gate.includes(`[ -z "$${name}" ]`), `kapıda ${name} yok`);
  // Bağımlılıklar ve oyunun yapımı anahtar diske yazılmadan önce.
  const ordered = (body: string, ...names: string[]) => {
    const all = steps(body).map((step) => step.name);
    const at = names.map((name) => all.indexOf(name));
    assert.ok(at.every((index, i) => index >= 0 && (i === 0 || index > at[i - 1]!)), `${names.join(' → ')}: ${at.join(', ')}`);
  };
  ordered(ios, 'Bağımlılıklar', 'Mağaza paketi', "iPhone'un paketleri", 'API anahtarı', 'Arşiv');
  ordered(android, 'Bağımlılıklar', 'Mağaza paketi', 'Yükleme anahtarı ve sürüm kodu', 'AAB');
});

test('Lite gönderim yeni oyunu gönderiyor: ligli paket, bugünkü Lite’tan iz yok', () => {
  const workflow = read('.github/workflows/lite-release.yml');
  assert.doesNotMatch(workflow, /ios-lite|lite-android|CapitalForgeLite|xcodegen/i);
  for (const name of ['ios', 'android']) {
    const step = steps(job(workflow, name)).find((one) => one.name === 'Mağaza paketi')!.text;
    assert.match(step, /run: pnpm --filter @capital\/lite2-app sync:store$/m, name);
  }
  const archive = steps(job(workflow, 'ios')).find((one) => one.name === 'Arşiv')!.text;
  assert.match(archive, /working-directory: apps\/lite2-app\/ios\/App/);
  assert.match(archive, /-project App\.xcodeproj -scheme App\b/);
  assert.match(steps(job(workflow, 'android')).find((one) => one.name === 'AAB')!.text, /working-directory: apps\/lite2-app\/android/);
});

test('iPhone’un yapı numarası "<projedeki sayı>.<koşu>", arşivden okunup denetleniyor', () => {
  const ios = job(read('.github/workflows/lite-release.yml'), 'ios');
  const number = steps(ios).find((one) => one.name === 'Yapı numarası')!.text;
  assert.match(number, /BASE=\$\(sed -n 's\/\^\.\*CURRENT_PROJECT_VERSION = /);
  assert.match(number, /BUILD=\$BASE\.\$GITHUB_RUN_NUMBER/);
  const archive = steps(ios).find((one) => one.name === 'Arşiv')!.text;
  assert.match(archive, /CURRENT_PROJECT_VERSION="\$BUILD"/);
  assert.match(archive, /Print :ApplicationProperties:CFBundleVersion[^\n]*= "\$BUILD"/);
  // Projedeki sayı düz: iki yapım ayarında aynı.
  const numbers = [...read('apps/lite2-app/ios/App/App.xcodeproj/project.pbxproj').matchAll(/CURRENT_PROJECT_VERSION = ([^;]+);/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(numbers)], ['3']);
});

test('iPhone’un Swift paketleri kilitli dosyadan, CI’da ve gönderimde aynı', () => {
  for (const file of ['.github/workflows/lite-release.yml', '.github/workflows/lite2-app.yml']) {
    const builds = job(read(file), 'ios').split('\n').join(' ').match(/xcodebuild (?:-project|-resolvePackageDependencies)[^|]*/g) ?? [];
    assert.ok(builds.length >= 2, file);
    for (const build of builds) assert.match(build, /-onlyUsePackageVersionsFromResolvedFile/, `${file}: ${build.slice(0, 80)}`);
  }
  const lock = JSON.parse(read('apps/lite2-app/ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved')) as {
    pins: Array<{ identity: string; state: { revision: string; version: string } }>;
  };
  const wanted = /capacitor-swift-pm\.git", exact: "([^"]+)"/.exec(read('apps/lite2-app/ios/App/CapApp-SPM/Package.swift'))![1];
  assert.deepEqual(lock.pins.map((pin) => [pin.identity, pin.state.version]), [['capacitor-swift-pm', wanted]]);
  assert.match(lock.pins[0]!.state.revision, /^[0-9a-f]{40}$/);
});

test('CI: deneme paketi ligsiz, mağaza paketi ligli; canlı sunucuya bağlanan paket hiç açılmıyor', () => {
  const ci = read('.github/workflows/lite2-app.yml');
  const android = steps(job(ci, 'android')).map((step) => step.text);
  const ios = steps(job(ci, 'ios')).map((step) => step.text);
  const at = (list: string[], pattern: RegExp) => {
    const index = list.findIndex((text) => pattern.test(text));
    assert.ok(index >= 0, String(pattern));
    return index;
  };
  const store = /lite2-app sync:store$/m;
  assert.ok(at(android, /gradlew --no-daemon assembleDebug/) < at(android, store) && at(android, store) < at(android, /gradlew --no-daemon bundleRelease/));
  assert.ok(at(ios, /bash apps\/lite2-app\/ci\/ios\.sh/) < at(ios, store) && at(ios, store) < at(ios, /-sdk iphoneos/));
  // Adres paketin içinde aranıyor: deneme paketinde yok, mağazanınkinde var.
  assert.match(android.join(''), /if grep -qaF "\$LEAGUE" "\$RUNNER_TEMP\/deneme"; then [^\n]*exit 1; fi/);
  assert.match(android.join(''), /if ! grep -qaF "\$LEAGUE" "\$RUNNER_TEMP\/magaza"; then [^\n]*exit 1; fi/);
  assert.match(ios.join(''), /grep -rqF "\$LEAGUE" "\$APP\/public"/);
  // Cihaz derlemesi gönderimin arşiviyle aynı: aynı Xcode, aynı paket adımı.
  const release = steps(job(read('.github/workflows/lite-release.yml'), 'ios'));
  const same = (name: string) => {
    const [mine, theirs] = [steps(job(ci, 'ios')), release].map((list) => list.find((one) => one.name === name)?.text.split('run: |')[1]?.split(/\n {0,8}\S/)[0]?.trimEnd());
    assert.ok(mine, `CI: ${name}`);
    assert.equal(mine, theirs, name);
  };
  same('En yeni Xcode');
  same("iPhone'un paketleri");
  assert.ok(at(ios, /^name: En yeni Xcode/) < at(ios, /^name: iPhone'un paketleri/) && at(ios, /^name: iPhone'un paketleri/) < at(ios, /-sdk iphoneos/));
  assert.match(ios[at(ios, /-sdk iphoneos/)]!, /-clonedSourcePackagesDirPath "\$RUNNER_TEMP\/paketler"/);
  assert.equal(ci.split("- 'packages/lite-league/address.txt'").length, 3, 'push ve pull_request');
});

test('Lite gönderim: iOS imzası otomatik ve ekip aynı; Android sürüm kodu CI\'dan', () => {
  const options = read('apps/lite2-app/release/ExportOptions.plist');
  const value = (key: string) => new RegExp(`<key>${key}</key>\\s*<string>([^<]+)</string>`).exec(options)?.[1];
  assert.equal(value('method'), 'app-store-connect');
  assert.equal(value('destination'), 'upload');
  assert.equal(value('signingStyle'), 'automatic');
  assert.equal(value('teamID'), /DEVELOPMENT_TEAM = (\w+);/.exec(read('apps/lite2-app/ios/App/App.xcodeproj/project.pbxproj'))![1]);
  const gradle = read('apps/lite2-app/android/app/build.gradle');
  assert.match(gradle, /^\s*versionCode \d+$/m);
  assert.match(gradle, /def ciVersionCode = System\.getenv\('CF_VERSION_CODE'\)\n\s*if \(ciVersionCode\) versionCode ciVersionCode\.toInteger\(\)/);
});

// ------------------------------------------------------------ iOS: koşunun açtığı sertifikalar (kullanıcının kararı, Bugbot #119)

const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const ASC = { keyId: 'ABC123DEFG', issuerId: '57246542-96fe-1a63-e053-0824d011072a', privateKey: ec.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };

test('App Store Connect: JWT ES256, kid ve iss doğru, 10 dakika, imza açık anahtarla doğrulanıyor', () => {
  const [header, claims, signature] = ascJwt(ASC, NOW).split('.');
  assert.deepEqual(decode(header!), { alg: 'ES256', kid: ASC.keyId, typ: 'JWT' });
  assert.deepEqual(decode(claims!), { iss: ASC.issuerId, iat: NOW / 1000, exp: NOW / 1000 + 600, aud: 'appstoreconnect-v1' });
  const verifier = createVerify('SHA256');
  verifier.update(`${header}.${claims}`);
  assert.ok(verifier.verify({ key: ec.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature!, 'base64url')));
});

type Cert = { id: string; type: string; name: string; serial?: string };

/** App Store Connect'i taklit eden `fetch`: sertifikalar iki sayfada, DELETE kayıtlı. */
function fakeAsc(certificates: Cert[], failDelete = new Set<string>()) {
  const deleted: string[] = [];
  const urls: string[] = [];
  const fetcher = async (url: string, init: { method?: string; headers: Record<string, string> } = { headers: {} }) => {
    urls.push(`${init.method ?? 'GET'} ${url}`);
    assert.equal(init.headers.authorization, 'Bearer jeton');
    if (init.method === 'DELETE') {
      const id = decodeURIComponent(url.slice(`${ASC_API}/certificates/`.length));
      if (failDelete.has(id)) return new Response('{"errors":[{"status":"409"}]}', { status: 409 });
      deleted.push(id);
      return new Response(null, { status: 204 });
    }
    const page = url.includes('cursor=2') ? 1 : 0;
    const items = certificates.filter((_, index) => (index % 2) === page);
    const body = {
      data: items.map((cert) => ({ type: 'certificates', id: cert.id, attributes: { certificateType: cert.type, name: cert.name, displayName: cert.name.replace(/^Apple Development: /, ''), serialNumber: cert.serial ?? cert.id } })),
      links: page === 0 ? { next: `${ASC_API}/certificates?cursor=2` } : {},
    };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  return { fetcher, deleted, urls, certificates };
}

const MINE: Cert = { id: 'mac-1', type: 'DEVELOPMENT', name: 'Apple Development: Atilla (ABCDE12345)' };
const OLD_API: Cert = { id: 'api-old', type: 'DEVELOPMENT', name: 'Apple Development: Created via API' };

test('Sertifikalar: liste bütün sayfalardan, yalnız Development türleri isteniyor', async () => {
  const asc = fakeAsc([MINE, OLD_API, { id: 'dist', type: 'DISTRIBUTION', name: 'Apple Distribution: Conforcus' }]);
  const list = await listDevelopmentCertificates('jeton', asc.fetcher);
  assert.deepEqual(list.map((cert: Cert) => cert.id).sort(), ['api-old', 'mac-1']);
  assert.match(asc.urls[0]!, /filter\[certificateType\]=DEVELOPMENT,IOS_DEVELOPMENT/);
  assert.equal(asc.urls.length, 2, 'iki sayfa');
});

test('Sertifikalar: yalnız koşu sırasında API\'nin açtığı Development sertifikası geri alınıyor', async () => {
  const before = [MINE, OLD_API];
  const created: Cert = { id: 'api-new', type: 'DEVELOPMENT', name: 'Apple Development: Created via API', serial: '7F3A' };
  const handMade: Cert = { id: 'mac-2', type: 'DEVELOPMENT', name: 'Apple Development: Atilla (ZZZZZ99999)' };
  const asc = fakeAsc([MINE, OLD_API, created, handMade, { id: 'dist-new', type: 'DISTRIBUTION', name: 'Apple Distribution: Created via API' }]);
  const lines: string[] = [];
  const revoked = await revokeNew({ before, token: 'jeton', fetcher: asc.fetcher, log: (line: string) => lines.push(line) });
  assert.deepEqual(revoked, ['api-new']);
  assert.deepEqual(asc.deleted, ['api-new'], 'Mac\'teki, eski ve Distribution sertifikalarına dokunulmuyor');
  assert.ok(lines.some((line) => line.startsWith('::warning::') && line.includes('ZZZZZ99999')), 'API\'nin açmadığı yeni sertifika bildiriliyor');
  assert.ok(lines.some((line) => line.includes('Geri alındı') && line.includes('7F3A')));
});

test('Sertifikalar: yeni yoksa bir şey yapılmıyor; beklenenden çoksa hiçbirine dokunulmuyor; iptal düşerse hata', async () => {
  const quiet = fakeAsc([MINE]);
  const lines: string[] = [];
  assert.deepEqual(await revokeNew({ before: [MINE], token: 'jeton', fetcher: quiet.fetcher, log: (line: string) => lines.push(line) }), []);
  assert.deepEqual(quiet.deleted, []);
  assert.ok(lines.some((line) => line.includes('yeni Development sertifikası açmamış')));
  const many = Array.from({ length: MAX_REVOKE + 1 }, (_, index): Cert => ({ id: `api-${index}`, type: 'DEVELOPMENT', name: 'Apple Development: Created via API' }));
  const flood = fakeAsc([MINE, ...many]);
  await assert.rejects(revokeNew({ before: [MINE], token: 'jeton', fetcher: flood.fetcher }), /beklenenden çok, hiçbirine dokunulmadı/);
  assert.deepEqual(flood.deleted, []);
  const created: Cert = { id: 'api-new', type: 'IOS_DEVELOPMENT', name: 'iOS Development: Created via API' };
  const stuck = fakeAsc([MINE, created], new Set(['api-new']));
  await assert.rejects(revokeNew({ before: [MINE], token: 'jeton', fetcher: stuck.fetcher }), /geri alınamadı.*HTTP 409/);
  // Önceki listede olmayan ama türü Development olmayan hiçbir şey seçilmiyor.
  assert.deepEqual(newCertificates([], [{ id: 'd', type: 'DISTRIBUTION', name: 'Created via API' }]).revoke, []);
});

test('Lite gönderim: arşivden önce sertifika listesi, iş bitince (düşse de) koşunun açtıkları geri alınıyor, anahtar silinmeden önce', () => {
  const ios = job(read('.github/workflows/lite-release.yml'), 'ios');
  const names = steps(ios).map((step) => step.name);
  const at = (name: string) => names.indexOf(name);
  assert.ok(at('API anahtarı') < at('Development sertifikaları (önce)') && at('Development sertifikaları (önce)') < at('Arşiv'));
  assert.ok(at("TestFlight'a yükle") < at('Gönderimin açtığı sertifikalar') && at('Gönderimin açtığı sertifikalar') < at('Anahtarı sil'));
  const before = steps(ios).find((step) => step.name === 'Development sertifikaları (önce)')!.text;
  const after = steps(ios).find((step) => step.name === 'Gönderimin açtığı sertifikalar')!.text;
  assert.ok(before.includes('node apps/lite2-app/release/asc-certs-run.mjs snapshot "$RUNNER_TEMP/certs-before.json"'));
  assert.ok(after.includes('node apps/lite2-app/release/asc-certs-run.mjs revoke-new "$RUNNER_TEMP/certs-before.json"'));
  assert.match(after, /if: always\(\) && steps\.secrets\.outputs\.ready == 'true'/);
});

test('Yayın listesi ve paketin README’si gönderimi anlatıyor: iş akışı, sırlar, kurulum', () => {
  const yayin = read('docs/YAYIN.md');
  const section = yayin.slice(yayin.indexOf('## 9. Lite: iOS ve Android'));
  assert.ok(section.startsWith('## 9.'), 'YAYIN.md: Lite bölümü yok');
  assert.match(section, /Actions → Lite gönderim → Run workflow/);
  assert.ok(section.includes('`apps/lite2-app/README.md`'));
  assert.match(section, /Sorun bildir/);
  assert.match(read('.github/workflows/lite-release.yml'), /^name: Lite gönderim$/m);
  // İş akışının kullandığı her sır README'de anlatılıyor; kurulum tek yerde.
  const readme = read('apps/lite2-app/README.md');
  const secrets = new Set([...read('.github/workflows/lite-release.yml').matchAll(/secrets\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]!));
  assert.equal(secrets.size, 8);
  for (const secret of secrets) assert.ok(readme.includes(`\`${secret}\``), `README: ${secret}`);
  assert.ok(read('apps/lite-android/README.md').includes('`apps/lite2-app/README.md`'), 'eski Android README’sinden yeni kuruluma bağ');
});
