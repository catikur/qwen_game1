// CapitalForge Lite 2: çevrimdışı çalışma. Sayfa önce ağdan (yeni sürüm hemen
// gelsin), yoksa önbellekten; paket ve yazı tipleri önbellekten.
//
// Bir sayfa ancak bütün dosyalarıyla birlikte önbelleğe giriyor: ilk
// açılıştan sonra ağ kesilse ya da sunucu hata verse de oyun açılıyor. Yeni
// sürüm de ancak bütün dosyaları gelince açılıyor; gelmezse eskisi sürüyor.
//
// Önbelleğin adı oyunun adresinden: `/lite/` ile `/lite2/` birbirininkini silmiyor.
const HOME = new URL(self.registration.scope).pathname;
const CACHE = `cf-lite2:${HOME}`;

/** Sayfanın ve stilinin andığı dosyalar (adları içerikleriyle değişiyor). */
async function filesOf(html) {
  const names = [...html.matchAll(/(?:src|href)="(?:\.\/)?((?:assets\/|icon|manifest)[^"]+)"/g)].map((m) => new URL(m[1], self.registration.scope).href);
  return [...new Set(names)];
}

async function remember(page) {
  if (!page.ok) throw new Error(`sayfa ${page.status}`);
  const html = await page.clone().text();
  const cache = await caches.open(CACHE);
  const keep = await filesOf(html);
  const take = async (url) => {
    const known = await cache.match(url);
    if (known && url.includes('/assets/')) return known;
    const fresh = await fetch(url);
    if (!fresh.ok) throw new Error(url);
    await cache.put(url, fresh.clone());
    return fresh;
  };
  for (const file of await Promise.all(keep.map(async (url) => [url, await take(url)]))) {
    const [url, response] = file;
    if (!url.endsWith('.css')) continue;
    const inside = [...(await response.clone().text()).matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => new URL(m[1], url).href).filter((u) => u.startsWith(self.registration.scope));
    await Promise.all(inside.map(take));
    keep.push(...inside);
  }
  const home = self.registration.scope;
  await cache.put(home, page.clone());
  for (const request of await cache.keys()) if (request.url !== home && !keep.includes(request.url)) await cache.delete(request);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    fetch('./', { cache: 'reload' })
      .then(remember)
      .then(() => self.skipWaiting()),
  );
});
/**
 * Aynı kökende ana oyun da var: yalnız yerine geçtiklerimizinki siliniyor. Tur 130'dan önceki
 * `cf-lite2-v1`; oyun `/lite/`'teyse eski Lite'ınki ve `/lite2/`'deki denemeninki.
 */
const old = (key) => key.startsWith('cf-lite2-') || (HOME.endsWith('/lite/') && (key.startsWith('cf-lite-') || key === `cf-lite2:${HOME.slice(0, -1)}2/`));
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(old).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Oyunun sayfası: ağdaki, tutmuyorsa önbellekteki. */
async function open(event) {
  const cache = await caches.open(CACHE);
  const known = await cache.match(self.registration.scope);
  let page;
  try {
    page = await fetch(event.request);
  } catch {
    return known ?? Response.error();
  }
  if (!page.ok) return known ?? page;
  if (known && (await known.clone().text()) === (await page.clone().text())) return page;
  const saved = remember(page.clone());
  if (known) return saved.then(() => page).catch(() => known);
  event.waitUntil(saved.catch(() => undefined));
  return page;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Yalnız oyunun kendi sayfası; bir resim doğrudan açılınca o sayfa sanılmıyor.
  if (request.mode === 'navigate' && [HOME, `${HOME}index.html`].includes(url.pathname)) return event.respondWith(open(event));
  event.respondWith((async () => (await (await caches.open(CACHE)).match(request.url)) ?? fetch(request))());
});
