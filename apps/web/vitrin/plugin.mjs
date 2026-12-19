/*
 * Web'in vitrini (Tur 111): sayfaların kendisi ve oyunun paketine giren
 * dosyalar. Metinler `content.mjs`te.
 *
 * Saf işlevler ayrı dışa aktarılıyor (`apps/web/test/vitrin.test.ts`).
 * JavaScript, çünkü `vite.config.ts` Node tiplerini bilmiyor (@types/node
 * bilinçli olarak yok); tipler `plugin.d.mts`te.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CARD, DIR, FACTS, LANGS, SHOTS, SITE, STORE_LINKS, TEXT } from './content.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

/** Sayfanın oyunun simgesiyle aynı işareti (`apps/web/index.html`). */
const ICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' fill='%230d1210'/%3E%3Crect x='6' y='3' width='4' height='10' fill='%230b6a4f'/%3E%3C/svg%3E";

/** Sayfanın kullandığı yazı tipleri, oyununkiler (`packages/ui/src/fonts/`). */
export const FONTS = ['fredoka-700.woff2', 'nunito-600.woff2', 'nunito-800.woff2'];

/** Dilin klasörü, `DIR`in altında: Türkçe kökte. */
export function langPath(lang) {
  return lang === 'tr' ? '' : `${lang}/`;
}

/** Dilin sayfası, paketin kökünden. */
export function pageFile(lang) {
  return `${DIR}${langPath(lang)}index.html`;
}

/** Dilin sayfasının yayındaki adresi. */
export function pageUrl(lang) {
  return `${SITE}${DIR}${langPath(lang)}`;
}

/** Paylaşım kartı, paketin kökünden. */
export function cardFile(lang) {
  return `${DIR}paylasim-${lang}.jpg`;
}

export function shotFile(lang, name) {
  return `${DIR}kareler/${lang}-${name}.webp`;
}

/** Metin HTML'e: `&`, `<`, `>`, `"`. Metinlerin hepsi buradan geçiyor. */
export function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function checkLink(name, url) {
  if (url !== null && !/^https:\/\/[^\s"<>]+$/.test(url)) throw new Error(`mağaza bağlantısı https olmalı: ${name}`);
  return url;
}

/**
 * Dilin sayfası. `links` mağaza bağlantıları (varsayılan `STORE_LINKS`);
 * boş olan "Yakında" diye yazılıyor.
 */
export function renderPage(lang, links = STORE_LINKS) {
  const t = TEXT[lang];
  if (!t) throw new Error(`bilinmeyen dil: ${lang}`);
  const steam = checkLink('steam', links.steam);
  const appStore = checkLink('appStore', links.appStore);
  const googlePlay = checkLink('googlePlay', links.googlePlay);
  const e = escapeHtml;
  /** `DIR`in köküne: dil klasöründen bir üst. */
  const up = lang === 'tr' ? '' : '../';
  /** Oyunun kendisi: `DIR`in bir üstü. Oyun bu dilde açılıyor (`?lang=`, `packages/ui/src/i18n/locale.ts`). */
  const game = `${up}../`;
  const play = `${game}?lang=${lang}`;
  const lite = `${game}lite/`;

  const img = (name, extra) => {
    const shot = SHOTS[name];
    return `<img src="${up}kareler/${lang}-${name}.webp" width="${shot.width}" height="${shot.height}" alt="${e(t.shots[name].alt)}" ${extra}>`;
  };
  const figure = (name, cls, extra = 'loading="lazy" decoding="async"') =>
    `<figure class="${cls}">${img(name, extra)}<figcaption>${e(t.shots[name].caption)}</figcaption></figure>`;
  /** Mağaza: bağlantı varsa düğme, yoksa "Yakında". */
  const store = (key, label, url) =>
    url
      ? `<a class="store" data-store="${key}" href="${e(url)}" rel="noopener">${e(label)}</a>`
      : `<span class="store soon" data-store="${key}" data-soon><b>${e(label)}</b> <span>${e(t.soon)}</span></span>`;

  const langs = LANGS.map((code) => {
    const href = code === 'tr' ? up || './' : `${up}${code}/`;
    const current = code === lang ? ' aria-current="page"' : '';
    return `<a href="${href}" hreflang="${code}" lang="${code}"${current}>${code.toUpperCase()}</a>`;
  }).join('');

  const facts = Object.entries(FACTS)
    .map(([key, n]) => `<li data-fact="${key}"><b>${n}</b><span>${e(t.facts[key])}</span></li>`)
    .join('');

  const features = t.features
    .map(
      (f, i) => `
    <article class="feature${i % 2 ? ' flip' : ''}" data-feature="${f.shot}">
      ${figure(f.shot, 'shot')}
      <div class="feature-copy">
        <h2>${e(f.title)}</h2>
        <p>${e(f.body)}</p>${
          i === 0
            ? `
        <p class="chips-label">${e(t.categoriesLabel)}</p>
        <ul class="chips" data-categories>${t.categories.map((c) => `<li>${e(c)}</li>`).join('')}</ul>`
            : ''
        }
      </div>
    </article>`,
    )
    .join('');

  const ways = Object.entries(t.ways)
    .map(([key, w]) => `<li class="card" data-way="${key}"><h3>${e(w.title)}</h3><p>${e(w.body)}</p></li>`)
    .join('');

  const alternates = LANGS.map((code) => `<link rel="alternate" hreflang="${code}" href="${pageUrl(code)}">`).join('\n');
  const localeAlternates = LANGS.filter((code) => code !== lang)
    .map((code) => `<meta property="og:locale:alternate" content="${TEXT[code].locale}">`)
    .join('\n');

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(t.title)}</title>
<meta name="description" content="${e(t.description)}">
<link rel="canonical" href="${pageUrl(lang)}">
${alternates}
<link rel="alternate" hreflang="x-default" href="${pageUrl('tr')}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="CapitalForge">
<meta property="og:title" content="${e(t.title)}">
<meta property="og:description" content="${e(t.description)}">
<meta property="og:url" content="${pageUrl(lang)}">
<meta property="og:image" content="${SITE}${cardFile(lang)}">
<meta property="og:image:width" content="${CARD.width}">
<meta property="og:image:height" content="${CARD.height}">
<meta property="og:image:alt" content="${e(`CapitalForge — ${t.card}`)}">
<meta property="og:locale" content="${t.locale}">
${localeAlternates}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#7ccbff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#142659" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${ICON}">
<link rel="preload" href="${up}fonts/fredoka-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}vitrin.css">
</head>
<body>
<header class="top">
  <a class="brand" href="./"><span class="mark" aria-hidden="true"></span>CapitalForge</a>
  <nav class="langs" aria-label="${e(t.langNav)}">${langs}</nav>
</header>
<main>
  <section class="hero">
    <div class="hero-copy">
      <p class="eyebrow">${e(t.eyebrow)}</p>
      <h1>${e(t.headline)}</h1>
      <p class="lede">${e(t.lede)}</p>
      <div class="actions">
        <a class="btn btn-play" href="${play}" data-play>${e(t.play)}</a>
        <a class="btn btn-glass" href="${lite}">${e(t.lite)}</a>
      </div>
      <p class="fine">${e(t.fine)}</p>
    </div>
    ${figure(CARD.shot, 'shot shot-hero', 'fetchpriority="high" decoding="async"')}
  </section>

  <section class="facts" aria-label="${e(t.factsLabel)}">
    <ul>${facts}</ul>
  </section>

  <section class="features">${features}
  </section>

  <section class="ways">
    <h2>${e(t.waysTitle)}</h2>
    <ul class="cards">${ways}</ul>
  </section>

  <section class="where" id="where">
    <h2>${e(t.whereTitle)}</h2>
    <div class="where-grid">
      ${figure('telefon', 'shot shot-phone')}
      <div class="where-cards">
        <article class="card" data-where="browser">
          <h3>${e(t.where.browser.title)}</h3>
          <p>${e(t.where.browser.body)}</p>
          <div class="row"><a class="btn btn-play" href="${play}" data-play>${e(t.play)}</a></div>
        </article>
        <article class="card" data-where="steam">
          <h3>${e(t.where.steam.title)}</h3>
          <p>${e(t.where.steam.body)}</p>
          <div class="row">${store('steam', steam ? t.where.steam.action : 'Steam', steam)}</div>
        </article>
        <article class="card" data-where="lite">
          <h3>${e(t.where.lite.title)}</h3>
          <p>${e(t.where.lite.body)}</p>
          <div class="row"><a class="btn btn-glass" href="${lite}">${e(t.where.lite.web)}</a>${store('appStore', t.where.lite.appStore, appStore)}${store('googlePlay', t.where.lite.googlePlay, googlePlay)}</div>
        </article>
      </div>
    </div>
    <p class="access">${e(t.access)}</p>
  </section>
</main>
<footer class="foot">
  <p><span class="brand-small">CapitalForge</span> · © 2026 Conforcus · ${e(t.support)}: <a href="mailto:info@conforcus.com">info@conforcus.com</a></p>
  <nav class="langs" aria-label="${e(t.langNav)}">${langs}</nav>
</footer>
</body>
</html>
`;
}

/**
 * Vitrinin paketteki bütün dosyaları: üç sayfa, stil, yazı tipleri, kareler,
 * paylaşım kartları. Bir kare ya da kart eksikse derleme düşüyor
 * (`node tools/tanitim/vitrin.mjs` koşulmamış). `read` dosyayı bu klasöre
 * göre okuyor (testte modül başka yerden koşuyor).
 */
export function vitrinFiles(read = (path) => readFileSync(here(path))) {
  const files = [];
  for (const lang of LANGS) {
    files.push({ fileName: pageFile(lang), source: renderPage(lang) });
    files.push({ fileName: cardFile(lang), source: read(`./paylasim-${lang}.jpg`) });
    for (const name of Object.keys(SHOTS)) files.push({ fileName: shotFile(lang, name), source: read(`./kareler/${lang}-${name}.webp`) });
  }
  files.push({ fileName: `${DIR}vitrin.css`, source: read('./vitrin.css') });
  for (const font of FONTS) files.push({ fileName: `${DIR}fonts/${font}`, source: read(`../../../packages/ui/src/fonts/${font}`) });
  return files;
}

/**
 * Vite eklentisi: yalnız web paketinde (masaüstünde ve tek dosyalık sayfada
 * vitrin yok). Hizmet çalışanının listesine girmiyor (`pwa/plugin.mjs`).
 */
export function vitrin() {
  return {
    name: 'capital:vitrin',
    apply: 'build',
    generateBundle() {
      for (const file of vitrinFiles()) this.emitFile({ type: 'asset', fileName: file.fileName, source: file.source });
    },
  };
}
