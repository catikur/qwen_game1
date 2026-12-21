import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { REQUIRED, appBuild, branchOf, checkContent, readIds, type SteamIds } from '../../../tools/steampipe.mjs';

/**
 * SteamPipe yüklemesinin hazırlığı (Tur 112).
 *
 * CI'daki "Steam'e yükleme" işi kimlikleri `docs/steam/steampipe/kimlik.json`
 * dan alıp şablondan (`app_build.vdf`) yükleme betiğini yazıyor, deponun
 * içeriğini denetliyor ve steamcmd'yi çalıştırıyor. Yükleme hesabı yokken
 * uçtan uca denenemiyor; burada betiğin kendisi ve iş akışının sırları
 * nerede gördüğü sınanıyor.
 */
function repoRoot(): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error('Depo kökü bulunamadı (pnpm-workspace.yaml).');
    dir = parent;
  }
  return dir;
}

const ROOT = repoRoot();
const TEMPLATE = readFileSync(join(ROOT, 'docs/steam/steampipe/app_build.vdf'), 'utf8');
const IDS: SteamIds = { app: 3_200_100, depots: { windows: 3_200_101, macos: 3_200_102, linux: 3_200_103 } };

function build(overrides: Partial<Parameters<typeof appBuild>[0]> = {}): string {
  return appBuild({ template: TEMPLATE, ids: IDS, version: '1.20.0', commit: 'abcdef0123456789', contentRoot: '/ci/steam/content', buildOutput: '/ci/steam/output', ...overrides });
}

/** Betikte bir anahtarın değeri (yorumlar dışında, ilk eşleşme). */
function valueOf(vdf: string, key: string): string | undefined {
  return new RegExp(`^\\s*"${key}"\\s+"((?:[^"\\\\]|\\\\.)*)"`, 'm').exec(vdf)?.[1];
}

/** Depo bloğunun gövdesi: kimliğinden sonraki ilk `{ … }` (iç içe bir düzey). */
function depotBlock(vdf: string, id: number): string {
  const start = vdf.indexOf(`"${id}"`);
  assert.ok(start >= 0, `depo ${id} betikte yok`);
  const open = vdf.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < vdf.length; i++) {
    if (vdf[i] === '{') depth++;
    if (vdf[i] === '}' && --depth === 0) return vdf.slice(open, i + 1);
  }
  throw new Error('kapanmayan blok');
}

const temps: string[] = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** Üç deponun eksiksiz içeriği; çalıştırılabilirler izinli. */
function content(skip: readonly string[] = []): string {
  const root = mkdtempSync(join(tmpdir(), 'capital-steampipe-'));
  temps.push(root);
  const files = [...Object.entries(REQUIRED).flatMap(([os, list]) => list.map((file) => `${os}/${file}`)), 'macos/CapitalForge.app/Contents/MacOS/capitalforge'];
  for (const file of files) {
    if (skip.includes(file)) continue;
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), '');
  }
  for (const program of ['linux/capitalforge', 'macos/CapitalForge.app/Contents/MacOS/capitalforge']) {
    if (existsSync(join(root, program))) chmodSync(join(root, program), 0o755);
  }
  return root;
}

describe('SteamPipe: yükleme betiği (Tur 112)', () => {
  test('şablondan: uygulama, üç depo, sürüm ve iz, içerik ve günlük klasörü', () => {
    const vdf = build();
    assert.equal(valueOf(vdf, 'AppID'), '3200100');
    assert.equal(valueOf(vdf, 'Desc'), 'CapitalForge 1.20.0 (abcdef0)');
    assert.equal(valueOf(vdf, 'ContentRoot'), '/ci/steam/content');
    assert.equal(valueOf(vdf, 'BuildOutput'), '/ci/steam/output');
    assert.equal(valueOf(vdf, 'SetLive'), '');
  });

  test('her depo kendi işletim sisteminin klasörünü yüklüyor', () => {
    const vdf = build();
    for (const [os, id] of Object.entries(IDS.depots)) {
      const block = depotBlock(vdf, id);
      assert.match(block, new RegExp(`"LocalPath"\\s+"${os}/\\*"`), `${os} deposu`);
      assert.match(block, /"Recursive"\s+"1"/);
    }
  });

  test('yorum dışında yer tutucu kalmıyor; şablonun yer tutucuları yerinde', () => {
    const keys = build()
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'));
    assert.deepEqual(keys.filter((line) => /UYGULAMA|DEPO_/.test(line)), []);
    // Elle yükleyen aynı şablonu kullanıyor: yer tutucular şablonda duruyor.
    for (const token of ['"UYGULAMA"', '"DEPO_WINDOWS"', '"DEPO_MACOS"', '"DEPO_LINUX"']) assert.ok(TEMPLATE.includes(token), token);
  });

  test('dal: boşsa hiçbir dala çıkmıyor; adı verilirse o dal; default betikten canlıya alınamıyor', () => {
    assert.equal(valueOf(build({ branch: 'beta' }), 'SetLive'), 'beta');
    assert.equal(branchOf('  '), '');
    assert.equal(branchOf(undefined), '');
    assert.throws(() => branchOf('default'), /default/);
    assert.throws(() => branchOf('Default'), /default/);
    assert.throws(() => branchOf('beta test'), /geçersiz/);
    assert.throws(() => branchOf('x"y'), /geçersiz/);
  });

  test('iz yoksa açıklama yalnız sürüm; yoldaki tırnak ve ters bölü kaçışlı', () => {
    const vdf = build({ commit: '', contentRoot: 'C:\\steam "içerik"' });
    assert.equal(valueOf(vdf, 'Desc'), 'CapitalForge 1.20.0');
    assert.ok(vdf.includes('"ContentRoot"\t"C:\\\\steam \\"içerik\\""'), vdf.split('\n').find((line) => line.includes('ContentRoot')) ?? vdf);
  });

  test('şablon değişip bir yer tutucu kaybolur ya da çoğalırsa betik yazılmıyor', () => {
    assert.throws(() => build({ template: TEMPLATE.replace(/^\s*"SetLive".*$/m, '') }), /SetLive/);
    assert.throws(() => build({ template: TEMPLATE.replace('"DEPO_LINUX"', '"DEPO_MACOS"') }), /DEPO_LINUX 0 kez|DEPO_MACOS 2 kez/);
    assert.throws(() => build({ template: TEMPLATE.replace('"AppID"', '"AppId"') }), /AppID/);
  });
});

describe('SteamPipe: kimlikler (Tur 112)', () => {
  test('dört kimlik tam ve tekilse okunuyor', () => {
    assert.deepEqual(readIds(JSON.stringify(IDS)), IDS);
  });

  test('eksik, sayı olmayan ya da sıfırdan küçük kimlik: hepsi sayılıyor, yükleme yok', () => {
    assert.throws(
      () => readIds({ app: null, depots: { windows: '3200101', macos: 0, linux: -1 } }),
      /app \(uygulama kimliği\), depots\.windows, depots\.macos, depots\.linux/,
    );
    assert.throws(() => readIds({ app: 3200100.5, depots: IDS.depots }), /app/);
    assert.throws(() => readIds({ app: 3200100 }), /depots\.windows/);
  });

  test('aynı sayı iki yerde: tekil değil', () => {
    assert.throws(() => readIds({ app: 3200100, depots: { windows: 3200101, macos: 3200101, linux: 3200103 } }), /tekil/);
    assert.throws(() => readIds({ app: 3200100, depots: { windows: 3200100, macos: 3200102, linux: 3200103 } }), /tekil/);
  });

  test("depodaki kimlik.json: dört alan, her biri boş ya da kimlik; boşken yükleme başlamıyor", () => {
    const data = JSON.parse(readFileSync(join(ROOT, 'docs/steam/steampipe/kimlik.json'), 'utf8')) as { app: unknown; depots: Record<string, unknown> };
    assert.deepEqual(Object.keys(data), ['app', 'depots']);
    assert.deepEqual(Object.keys(data.depots), ['windows', 'macos', 'linux']);
    const values = [data.app, ...Object.values(data.depots)];
    for (const value of values) assert.ok(value === null || (Number.isSafeInteger(value) && (value as number) > 0), String(value));
    if (values.some((value) => value === null)) assert.throws(() => readIds(data), /eksik/);
    else assert.equal(readIds(data).app, data.app);
  });
});

describe('SteamPipe: deponun içeriği (Tur 112)', () => {
  test('üç depo eksiksiz ve oyunlar çalıştırılabilir: sorun yok', () => {
    assert.deepEqual(checkContent(content()), []);
  });

  test('eksik dosya adıyla sayılıyor', () => {
    const problems = checkContent(content(['windows/steam_api64.dll', 'linux/libsteam_api.so']));
    assert.deepEqual(problems, ['windows/steam_api64.dll yok', 'linux/libsteam_api.so yok']);
  });

  test('izni kaybolmuş oyun (zip): Linux ve macOS çalıştırılabilir değil', { skip: process.platform === 'win32' }, () => {
    const root = content();
    chmodSync(join(root, 'linux/capitalforge'), 0o644);
    chmodSync(join(root, 'macos/CapitalForge.app/Contents/MacOS/capitalforge'), 0o644);
    assert.deepEqual(checkContent(root), [
      'linux/capitalforge çalıştırılabilir değil',
      'macos/CapitalForge.app/Contents/MacOS/capitalforge çalıştırılabilir değil',
    ]);
  });

  test('macOS paketinde yalnız kütüphane varsa oyun yok', { skip: process.platform === 'win32' }, () => {
    const root = content(['macos/CapitalForge.app/Contents/MacOS/capitalforge']);
    assert.deepEqual(checkContent(root), ['macos: Contents/MacOS içinde oyun yok']);
  });
});

describe('SteamPipe: iş akışı (Tur 112)', () => {
  const workflow = readFileSync(join(ROOT, '.github/workflows/desktop.yml'), 'utf8');

  /** Bir işin metni: `  <ad>:` satırından sonraki işe kadar. */
  function job(name: string): string {
    const start = workflow.indexOf(`\n  ${name}:\n`);
    assert.ok(start >= 0, `${name} işi yok`);
    const rest = workflow.slice(start + 1);
    const next = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
    return next === -1 ? rest : rest.slice(0, next + 2);
  }

  test('yükleme yalnız elle ve "Steam\'e yükle" işaretliyken; denetim paketlerden önce', () => {
    for (const name of ['steam-check', 'steam-upload']) {
      assert.match(job(name), /if: github\.event_name == 'workflow_dispatch' && inputs\.steam_yukle\n/, name);
    }
    assert.match(job('steam-upload'), /needs: \[steam-check, bundles\]/);
    assert.doesNotMatch(job('steam-check'), /needs:/);
    assert.match(workflow, /steam_yukle:\n\s+description: .*\n\s+type: boolean\n\s+default: false/);
  });

  test('yükleme hesabının sırları yalnız yükleme adımında; denetim yalnız var olup olmadıklarını görüyor', () => {
    const uses = workflow.split('\n').filter((line) => /secrets\.STEAM_/.test(line));
    assert.deepEqual(uses.map((line) => line.trim()), [
      "HAS_USERNAME: ${{ secrets.STEAM_USERNAME != '' }}",
      "HAS_CONFIG: ${{ secrets.STEAM_CONFIG_VDF != '' }}",
      'STEAM_USERNAME: ${{ secrets.STEAM_USERNAME }}',
      'STEAM_CONFIG_VDF: ${{ secrets.STEAM_CONFIG_VDF }}',
    ]);
    const upload = job('steam-upload');
    const step = upload.slice(upload.indexOf('- name: Yükleme\n'));
    assert.ok(step.includes('STEAM_CONFIG_VDF: ${{ secrets.STEAM_CONFIG_VDF }}'), 'sır yükleme adımında');
    assert.ok(!upload.slice(0, upload.indexOf('- name: Yükleme\n')).includes('secrets.'), 'öncesinde sır yok');
    assert.match(step, /trap 'rm -f "\$HOME\/Steam\/config\/config\.vdf"' EXIT/);
  });

  test('depolar tar\'la paketleniyor (zip izni kaybediyor), yükleme aynı tar\'ları açıyor', () => {
    const bundles = job('bundles');
    assert.match(bundles, /tar -cf \.\.\/steam-depot\.tar \./);
    assert.match(bundles, /name: steam-depot-\$\{\{ matrix\.name \}\}\n\s+path: \$\{\{ runner\.temp \}\}\/steam-depot\.tar/);
    const upload = job('steam-upload');
    assert.match(upload, /tar -xf "\$RUNNER_TEMP\/paketler\/steam-depot-\$os\/steam-depot\.tar"/);
    assert.match(upload, /node tools\/steam-build\.mjs "\$RUNNER_TEMP\/steam\/content" "\$RUNNER_TEMP\/steam"/);
    assert.match(job('steam-check'), /node tools\/steam-build\.mjs --denetle/);
  });

  test('steamcmd: paket depodaki özetle denetlenmeden açılmıyor; ilk açılışın yalnız beklenen kodu geçiyor', () => {
    const upload = job('steam-upload');
    const step = upload.slice(upload.indexOf('- name: steamcmd\n'), upload.indexOf('- name: Yükleme\n'));
    assert.match(step, /STEAMCMD_SHA256: [0-9a-f]{64}\n/);
    assert.match(step, /curl -fsSL -o "\$RUNNER_TEMP\/steamcmd_linux\.tar\.gz" https:\/\//, 'dosyaya iniyor');
    assert.doesNotMatch(step, /\|\s*tar/, 'borudan açılmıyor');
    const check = step.indexOf('sha256sum -c');
    assert.ok(check >= 0, 'özet denetimi var');
    assert.ok(check < step.indexOf('tar -xzf'), 'özet açmadan önce');
    assert.ok(check < step.indexOf('steamcmd.sh" +quit'), 'özet çalıştırmadan önce');
    // steamcmd.sh 42'yi (yeniden başlatma) kendisi karşılıyor; güncellemeden sonra 7 dönebiliyor.
    assert.doesNotMatch(step, /\|\| echo/, 'çıkış kodu yutulmuyor');
    assert.match(step, /if \[ "\$status" -ne 0 \] && \[ "\$status" -ne 7 \]; then/);
  });

  test('yükleme: oturum sırrı dosyaya yazılınca ortamdan siliniyor; program yeniden başlatmasız', () => {
    const upload = job('steam-upload');
    const step = upload.slice(upload.indexOf('- name: Yükleme\n'));
    const written = step.indexOf('base64 -d > "$HOME/Steam/config/config.vdf"');
    const unset = step.indexOf('unset STEAM_USERNAME STEAM_CONFIG_VDF');
    const run = step.indexOf('"$HOME/Steam/linux32/steamcmd" +login');
    assert.ok(written >= 0 && unset > written, 'sır yazıldıktan sonra ortamdan çıkıyor');
    assert.ok(run > unset, 'steamcmd sırsız ortamda');
    // steamcmd.sh 42'de kendini yeniden çalıştırıyor: oturum diskteyken ikinci bir güncelleme olurdu.
    assert.doesNotMatch(step, /steamcmd\.sh/);
    assert.match(step, /if \[ "\$status" -ne 0 \]; then/);
  });
});
