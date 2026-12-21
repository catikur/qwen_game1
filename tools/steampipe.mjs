/**
 * SteamPipe yüklemesinin hazırlığı (Tur 112): uygulama ve depo kimlikleri,
 * yükleme betiği (`app_build.vdf`) ve deponun içeriğinin denetimi.
 * Komut satırı `tools/steam-build.mjs`; CI'daki yükleme `desktop.yml` →
 * "Steam'e yükleme"; elle yükleme `docs/STEAM.md` → "Senin yapacakların".
 *
 * Kimlikler `docs/steam/steampipe/kimlik.json`'da: uygulama kimliği (App ID)
 * ve üç deponun kimliği. Sır değiller (Steam mağaza sayfasında yazıyor);
 * Steamworks'te açılınca kullanıcı söylüyor, depoya giriyor. Boşken yükleme
 * başlamıyor.
 *
 * Betik `docs/steam/steampipe/app_build.vdf` şablonundan: elle yükleyen de
 * aynı dosyayı kullanıyor, sayıları kendisi yazıyor. Şablonun her yer
 * tutucusu tam bir kez bulunmalı; şablon değişip biri kaybolursa betik
 * sessizce yanlış yüklemesin diye duruyor.
 */
import { accessSync, constants, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Deponun adı → şablondaki yer tutucusu ve içerik klasörü. */
export const DEPOTS = /** @type {const} */ ({
  windows: 'DEPO_WINDOWS',
  macos: 'DEPO_MACOS',
  linux: 'DEPO_LINUX',
});

/**
 * Her deponun olmazsa olmazları (`tools/steam-depot.mjs`in koyduğu). Steam
 * boş ya da yarım klasörü de yüklüyor; oyuncuya açılmayan bir sürüm gider.
 */
export const REQUIRED = {
  windows: ['capitalforge.exe', 'steam_api64.dll', 'installscript_win.vdf', '_CommonRedist/WebView2/MicrosoftEdgeWebview2Setup.exe'],
  macos: ['CapitalForge.app/Contents/Info.plist', 'CapitalForge.app/Contents/MacOS/libsteam_api.dylib'],
  linux: ['capitalforge', 'libsteam_api.so'],
};

function positiveId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

/**
 * `kimlik.json`un içeriği → kimlikler. Eksik ya da geçersiz alan varsa
 * hepsini sayan bir hata: yarım kimlikle yükleme yok.
 */
export function readIds(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const problems = [];
  if (!positiveId(data?.app)) problems.push('app (uygulama kimliği)');
  const depots = {};
  for (const name of Object.keys(DEPOTS)) {
    const id = data?.depots?.[name];
    if (!positiveId(id)) problems.push(`depots.${name}`);
    else depots[name] = id;
  }
  if (problems.length) throw new Error(`Steam kimlikleri eksik ya da geçersiz: ${problems.join(', ')} (docs/steam/steampipe/kimlik.json)`);
  const all = [data.app, ...Object.values(depots)];
  if (new Set(all).size !== all.length) throw new Error('Steam kimlikleri tekil değil: uygulama ve üç depo ayrı sayılar olmalı');
  return { app: data.app, depots };
}

/**
 * Yüklemenin çıkacağı dal. Boş: hiçbir dala çıkmıyor, Steamworks → Builds'ten
 * elle. `default` dalını Steam betikten canlıya almıyor (Steamworks'ün
 * kuralı): onu bilerek reddediyoruz, yükleme yarıda kalmasın.
 */
export function branchOf(value) {
  const branch = (value ?? '').trim();
  if (branch === '') return '';
  if (branch.toLowerCase() === 'default') throw new Error('default dalı betikten canlıya alınamıyor: Steamworks → SteamPipe → Builds');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(branch)) throw new Error(`dal adı geçersiz: ${JSON.stringify(branch)}`);
  return branch;
}

/** VDF dizgisi: ters bölü ve tırnak kaçışlı. */
function quote(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Şablonda tam bir kez geçen anahtarın değerini değiştir. */
function setKey(text, key, value) {
  const pattern = new RegExp(`^(\\s*"${key}"\\s+)"[^"\\n]*"`, 'gm');
  const count = [...text.matchAll(pattern)].length;
  if (count !== 1) throw new Error(`şablonda "${key}" ${count} kez var (bir olmalı)`);
  return text.replace(pattern, (_, head) => `${head}${quote(value)}`);
}

/**
 * Şablondan yükleme betiği. `contentRoot` içinde `windows/`, `macos/`,
 * `linux/`; `buildOutput` steamcmd'nin günlüklerini yazdığı klasör.
 */
export function appBuild({ template, ids, version, commit, contentRoot, buildOutput, branch = '' }) {
  let text = template;
  text = setKey(text, 'AppID', ids.app);
  const short = (commit ?? '').slice(0, 7);
  text = setKey(text, 'Desc', `CapitalForge ${version}${short ? ` (${short})` : ''}`);
  text = setKey(text, 'ContentRoot', contentRoot);
  text = setKey(text, 'BuildOutput', buildOutput);
  text = setKey(text, 'SetLive', branchOf(branch));
  for (const [name, token] of Object.entries(DEPOTS)) {
    const pattern = new RegExp(`^(\\s*)"${token}"$`, 'gm');
    const count = [...text.matchAll(pattern)].length;
    if (count !== 1) throw new Error(`şablonda ${token} ${count} kez var (bir olmalı)`);
    text = text.replace(pattern, (_, indent) => `${indent}"${ids.depots[name]}"`);
  }
  // Yorumlardaki adlar kalabilir; anahtar olarak kalan yer tutucu olmamalı.
  const left = text.split('\n').filter((line) => !line.trim().startsWith('//') && /UYGULAMA|DEPO_/.test(line));
  if (left.length) throw new Error(`şablonda doldurulmamış yer: ${left.join(' | ')}`);
  return text;
}

/**
 * Deponun içeriği: her klasörde olmazsa olmazlar; Linux'un ve macOS'un
 * oyunu çalıştırılabilir. Sorunların listesi (boşsa yüklenebilir).
 */
export function checkContent(root) {
  const problems = [];
  for (const [name, files] of Object.entries(REQUIRED)) {
    for (const file of files) {
      if (!existsSync(join(root, name, file))) problems.push(`${name}/${file} yok`);
    }
  }
  if (process.platform !== 'win32') {
    const linux = join(root, 'linux/capitalforge');
    if (existsSync(linux) && !executable(linux)) problems.push('linux/capitalforge çalıştırılabilir değil');
    const macos = join(root, 'macos/CapitalForge.app/Contents/MacOS');
    if (existsSync(macos)) {
      const programs = readdirSync(macos).filter((entry) => !entry.endsWith('.dylib') && statSync(join(macos, entry)).isFile());
      if (programs.length === 0) problems.push('macos: Contents/MacOS içinde oyun yok');
      for (const program of programs) {
        if (!executable(join(macos, program))) problems.push(`macos/CapitalForge.app/Contents/MacOS/${program} çalıştırılabilir değil`);
      }
    }
  }
  return problems;
}

function executable(path) {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
