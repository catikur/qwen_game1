// CapitalForge Lite 2: çevrimdışı çalışma. Sayfa önce ağdan (yeni sürüm hemen
// gelsin), yoksa önbellekten; paket ve yazı tipleri önbellekten.
//
// Bir sayfa ancak bütün dosyalarıyla birlikte önbelleğe giriyor: ilk
// açılıştan sonra ağ kesilse de oyun açılıyor, yarım kalan güncelleme eski
// sürümü bozmuyor. Ardından eski sürümün dosyaları siliniyor.
const CACHE = 'cf-lite2-v1';

/** Sayfanın ve stilinin andığı dosyalar (adları içerikleriyle değişiyor). */
async function filesOf(html) {
  const names = [...html.matchAll(/(?:src|href)="(?:\.\/)?((?:assets\/|icon|manifest)[^"]+)"/g)].map((m) => new URL(m[1], self.registration.scope).href);
  return [...new Set(names)];
}

async function remember(page) {
  if (!page.ok) return;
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
// Aynı kökende ana oyun ve Lite da var: yalnız kendi eski önbellekleri siliniyor.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('cf-lite2-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    const fresh = fetch(request);
    event.waitUntil(fresh.then((page) => remember(page.clone())).catch(() => undefined));
    event.respondWith(
      fresh
        .then((page) => page.clone())
        .catch(async () => (await (await caches.open(CACHE)).match(self.registration.scope)) ?? Response.error()),
    );
    return;
  }
  event.respondWith((async () => (await (await caches.open(CACHE)).match(request.url)) ?? fetch(request))());
});
