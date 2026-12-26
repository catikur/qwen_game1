import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  ACHIEVEMENTS,
  BUILDINGS,
  CAMPAIGN_CHAPTERS,
  CATEGORIES,
  DIFFICULTIES,
  GOODS,
  NPC_PROFILES,
  SCENARIOS,
  SCENARIO_BY_ID,
  loadLocale,
  setLocale,
} from '../../../packages/content/src/index';
import { CARD, DIR, FACTS, LANGS, SHOTS, SITE, STORE_LINKS, TEXT, type FactKey, type VitrinLang } from '../vitrin/content.mjs';
import { FONTS, cardFile, escapeHtml, pageFile, pageUrl, renderPage, shotFile, vitrinFiles } from '../vitrin/plugin.mjs';
import { precacheEntries } from '../pwa/plugin.mjs';

/**
 * Web'in vitrini (Tur 111): oyunun tanıtım sayfası, üç dilde.
 *
 * Sayfa elle yazılan bir metin; oyun büyüdükçe geride kalmasın diye
 * sayıları, kategori adları, zorlukların adları ve kampanyanın ilk ve son
 * senaryosu oyunun içeriğiyle karşılaştırılıyor (Tur 110'un mağaza metni
 * yedi kategori diyordu, oyunda dokuz vardı). Bağlantılar (oyna, Lite,
 * diller, kareler) paketin dosyalarına çözülüyor; mağaza bağlantısı yoksa
 * "Yakında", varsa düğme.
 */

/** Oyunun içeriğindeki sayı; şeritteki her sayı buna eşit olmalı. */
const ACTUAL: Record<FactKey, number> = {
  buildings: BUILDINGS.length,
  goods: GOODS.length,
  categories: Object.keys(CATEGORIES).length,
  rivals: NPC_PROFILES.length,
  scenarios: SCENARIOS.length,
  badges: ACHIEVEMENTS.length,
};

/** Dilin sözlüğüyle oyunun adları. */
async function namesIn(lang: VitrinLang) {
  if (lang !== 'tr') assert.ok(await loadLocale(lang), `${lang} sözlüğü inmedi`);
  setLocale(lang);
  const first = CAMPAIGN_CHAPTERS[0]!.scenarios[0]!;
  const lastChapter = CAMPAIGN_CHAPTERS[CAMPAIGN_CHAPTERS.length - 1]!;
  const last = lastChapter.scenarios[lastChapter.scenarios.length - 1]!;
  return {
    categories: Object.values(CATEGORIES).map((c) => c.name),
    difficulties: Object.values(DIFFICULTIES).map((d) => d.name),
    first: SCENARIO_BY_ID[first]!.title,
    last: SCENARIO_BY_ID[last]!.title,
  };
}

function repoRoot(): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error('Depo kökü bulunamadı (pnpm-workspace.yaml).');
    dir = parent;
  }
  return dir;
}

/** Vitrinin klasörüne göre okuma; test paketlenip başka yerden koşuyor. */
const VITRIN = join(repoRoot(), 'apps', 'web', 'vitrin');
const readVitrin = (path: string) => readFileSync(join(VITRIN, path));

const NO_LINKS = { steam: null, appStore: null, googlePlay: null };
const ALL_LINKS = {
  steam: 'https://store.steampowered.com/app/1234560/',
  appStore: 'https://apps.apple.com/app/id1234567890',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.conforcus.capitalforge.lite',
};

/** Sayfadaki göreli adresler (src, href), paketin kökünden; tam adresler ve e-posta dışarıda. */
function localRefs(html: string, fileName: string): string[] {
  const refs = [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]!);
  return refs
    .filter((ref) => !/^(?:https:|mailto:|data:)/.test(ref))
    .map((ref) => decodeURI(new URL(ref, `https://paket.invalid/${fileName}`).pathname.slice(1)));
}

after(() => setLocale('tr'));

describe('sayfadaki bilgiler oyunun içeriğiyle aynı', () => {
  test('şeritteki sayılar', () => {
    assert.deepEqual(FACTS, ACTUAL);
  });

  for (const lang of LANGS) {
    describe(lang, () => {
      let names: Awaited<ReturnType<typeof namesIn>>;
      before(async () => {
        names = await namesIn(lang);
      });

      test('kategoriler oyunun adlarıyla, oyunun sırasıyla', () => {
        assert.deepEqual(TEXT[lang].categories, names.categories);
      });

      test('serbest şehrin zorlukları oyunun adlarıyla', () => {
        for (const name of names.difficulties) assert.ok(TEXT[lang].ways.free.body.includes(name), `${lang}: "${name}" yok`);
      });

      test('kampanya ilk ve son senaryonun adıyla', () => {
        const body = TEXT[lang].ways.campaign.body;
        assert.ok(body.includes(names.first), `${lang}: "${names.first}" yok`);
        assert.ok(body.includes(names.last), `${lang}: "${names.last}" yok`);
      });

      test('sayfa şeridi, kategorileri ve kampanyayı yazıyor', () => {
        const html = renderPage(lang);
        for (const [key, n] of Object.entries(FACTS)) {
          assert.match(html, new RegExp(`data-fact="${key}"><b>${n}</b><span>${escapeHtml(TEXT[lang].facts[key as FactKey])}</span>`));
        }
        const chips = /<ul class="chips" data-categories>(.*?)<\/ul>/.exec(html)?.[1] ?? '';
        assert.deepEqual([...chips.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]), names.categories.map(escapeHtml));
        assert.ok(html.includes(escapeHtml(names.first)) && html.includes(escapeHtml(names.last)));
      });
    });
  }
});

describe('üç dil aynı sayfa', () => {
  /** Metnin iskeleti: anahtarlar ve dizi uzunlukları; değerler değil. */
  const shape = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(shape)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'shot' ? v : shape(v)]))
        : typeof value;

  test('her dilde aynı anahtarlar, aynı özellikler aynı karelerle', () => {
    for (const lang of LANGS) assert.deepEqual(shape(TEXT[lang]), shape(TEXT.tr), lang);
  });

  test('her kare için her dilde başlık ve açıklama', () => {
    for (const lang of LANGS) {
      for (const name of Object.keys(SHOTS) as (keyof typeof SHOTS)[]) {
        assert.ok(TEXT[lang].shots[name].caption.length > 0 && TEXT[lang].shots[name].alt.length > 10, `${lang}/${name}`);
      }
    }
  });

  test('her sayfa kendi dilinde: lang, başlık, açıklama, oyna düğmesi', () => {
    for (const lang of LANGS) {
      const html = renderPage(lang);
      assert.match(html, new RegExp(`<html lang="${lang}">`));
      assert.ok(html.includes(`<title>${escapeHtml(TEXT[lang].title)}</title>`));
      assert.ok(html.includes(`<meta name="description" content="${escapeHtml(TEXT[lang].description)}">`));
      assert.ok(html.includes(`<h1>${escapeHtml(TEXT[lang].headline)}</h1>`));
      assert.equal((html.match(/data-play>/g) ?? []).length, 2, `${lang}: iki oyna düğmesi`);
    }
  });
});

describe('bağlantılar', () => {
  test('oyna düğmesi oyunu sayfanın dilinde açıyor (oyunun kökü, ?lang=)', () => {
    for (const lang of LANGS) {
      const html = renderPage(lang);
      for (const [, href] of html.matchAll(/<a class="btn btn-play" href="([^"]+)" data-play>/g)) {
        assert.equal(new URL(href!, pageUrl(lang)).href, `${SITE}?lang=${lang}`, lang);
      }
    }
  });

  test('Lite, Pages\'teki yerinde (/lite/)', () => {
    for (const lang of LANGS) {
      const hrefs = [...renderPage(lang).matchAll(/href="([^"]*lite\/)"/g)].map((m) => new URL(m[1]!, pageUrl(lang)).href);
      assert.ok(hrefs.length >= 2, lang);
      for (const href of hrefs) assert.equal(href, `${SITE}lite/`);
    }
  });

  test('Lite\'ın tanımı bugünkü oyunun: üç kart, şehir satmak, haftanın şehri', () => {
    const says = { tr: [/üç kart/i, /\bsat/i, /haftanın şehri/i], en: [/three cards/i, /\bsell/i, /city of the week/i], de: [/drei Karten/i, /verkauf/i, /Stadt der Woche/i] };
    for (const lang of LANGS) for (const say of says[lang]) assert.match(TEXT[lang].where.lite.body, say, lang);
    assert.doesNotMatch(TEXT.de.where.lite.body, /Grundstück/, 'Lite\'ta arsa "Bauplatz"');
  });

  test('dil seçici her dilin sayfasına, bulunduğu dil işaretli', () => {
    for (const lang of LANGS) {
      const html = renderPage(lang);
      const nav = /<nav class="langs"[^>]*>(.*?)<\/nav>/.exec(html)![1]!;
      const links = [...nav.matchAll(/<a href="([^"]+)" hreflang="(\w+)" lang="\w+"( aria-current="page")?>/g)];
      assert.deepEqual(
        links.map((m) => [new URL(m[1]!, pageUrl(lang)).href, m[2], Boolean(m[3])]),
        LANGS.map((code) => [pageUrl(code), code, code === lang]),
      );
    }
  });

  test('mağaza bağlantısı yokken "Yakında", bağlantı yok', () => {
    assert.deepEqual(STORE_LINKS, NO_LINKS, 'bugün mağazaların hiçbiri açık değil (Tur 111)');
    for (const lang of LANGS) {
      const html = renderPage(lang, NO_LINKS);
      assert.equal((html.match(/data-soon>/g) ?? []).length, 3, lang);
      assert.equal((html.match(new RegExp(escapeHtml(TEXT[lang].soon), 'g')) ?? []).length, 3, lang);
      assert.ok(!/steampowered|apps\.apple|play\.google/.test(html), lang);
    }
  });

  test('bağlantı yazılınca düğme, "Yakında" kalkıyor', () => {
    for (const lang of LANGS) {
      const html = renderPage(lang, ALL_LINKS);
      assert.ok(!html.includes('data-soon'), lang);
      for (const [key, url] of Object.entries(ALL_LINKS)) {
        assert.ok(html.includes(`data-store="${key}" href="${escapeHtml(url)}"`), `${lang}/${key}`);
      }
      assert.ok(html.includes(escapeHtml(TEXT[lang].where.steam.action)), lang);
    }
  });

  test('yalnız bir mağaza açılınca yalnız o değişiyor', () => {
    const html = renderPage('tr', { ...NO_LINKS, googlePlay: ALL_LINKS.googlePlay });
    assert.equal((html.match(/data-soon>/g) ?? []).length, 2);
    assert.ok(html.includes(`data-store="googlePlay" href="${escapeHtml(ALL_LINKS.googlePlay)}"`));
  });

  test('https olmayan mağaza bağlantısı derlemeyi durduruyor', () => {
    assert.throws(() => renderPage('tr', { ...NO_LINKS, steam: 'javascript:alert(1)' }), /https/);
    assert.throws(() => renderPage('tr', { ...NO_LINKS, appStore: 'http://apps.apple.com/app/id1' }), /https/);
    assert.throws(() => renderPage('tr', { ...NO_LINKS, steam: 'https://a" onclick="x' }), /https/);
  });
});

describe('paylaşım önizlemesi ve arama', () => {
  for (const lang of LANGS) {
    test(`${lang}: Open Graph ve dil eşleri tam adresle`, () => {
      const html = renderPage(lang);
      const meta = (property: string) => new RegExp(`<meta property="${property}" content="([^"]*)">`).exec(html)?.[1];
      assert.equal(meta('og:title'), escapeHtml(TEXT[lang].title));
      assert.equal(meta('og:description'), escapeHtml(TEXT[lang].description));
      assert.equal(meta('og:url'), pageUrl(lang));
      assert.equal(meta('og:image'), `${SITE}${cardFile(lang)}`);
      assert.equal(meta('og:image:width'), String(CARD.width));
      assert.equal(meta('og:image:height'), String(CARD.height));
      assert.equal(meta('og:locale'), TEXT[lang].locale);
      assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
      assert.ok(html.includes(`<link rel="canonical" href="${pageUrl(lang)}">`));
      for (const code of LANGS) assert.ok(html.includes(`<link rel="alternate" hreflang="${code}" href="${pageUrl(code)}">`), code);
      assert.ok(html.includes(`<link rel="alternate" hreflang="x-default" href="${pageUrl('tr')}">`));
    });
  }

  test('adresler Pages\'teki yerinde', () => {
    assert.equal(pageUrl('tr'), 'https://catikur.github.io/qwen_game1/tanitim/');
    assert.equal(pageUrl('en'), 'https://catikur.github.io/qwen_game1/tanitim/en/');
    assert.equal(pageFile('de'), 'tanitim/de/index.html');
  });
});

describe('paketteki dosyalar', () => {
  const files = vitrinFiles(readVitrin);
  const names = new Set(files.map((f) => f.fileName));

  test('hepsi vitrinin klasöründe; sayfalar, kartlar, kareler, stil, yazı tipleri', () => {
    for (const file of files) assert.ok(file.fileName.startsWith(DIR), file.fileName);
    for (const lang of LANGS) {
      assert.ok(names.has(pageFile(lang)) && names.has(cardFile(lang)), lang);
      for (const name of Object.keys(SHOTS) as (keyof typeof SHOTS)[]) assert.ok(names.has(shotFile(lang, name)), `${lang}/${name}`);
    }
    for (const font of FONTS) assert.ok(names.has(`${DIR}fonts/${font}`), font);
    assert.ok(names.has(`${DIR}vitrin.css`));
  });

  test('sayfanın göreli her adresi pakette bir dosyaya ya da oyuna çıkıyor', () => {
    /** Oyunun ve Lite'ın kendi sayfaları vitrinin paketinde değil; paketin kökünde. */
    const outside = new Set(['', 'lite/']);
    for (const lang of LANGS) {
      const fileName = pageFile(lang);
      const html = files.find((f) => f.fileName === fileName)!.source as string;
      for (const ref of localRefs(html, fileName)) {
        if (outside.has(ref)) continue;
        const target = ref.endsWith('/') ? `${ref}index.html` : ref;
        assert.ok(names.has(target), `${lang}: ${ref} pakette yok`);
      }
    }
    const css = String(files.find((f) => f.fileName === `${DIR}vitrin.css`)!.source);
    for (const [, url] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(names.has(`${DIR}${url}`), `vitrin.css: ${url}`);
  });

  test('her görselin açıklaması ve boyutu var (yerleşim kaymasın)', () => {
    for (const lang of LANGS) {
      const html = renderPage(lang);
      const images = [...html.matchAll(/<img ([^>]+)>/g)].map((m) => m[1]!);
      assert.equal(images.length, 1 + TEXT[lang].features.length + 1, lang);
      for (const attrs of images) assert.match(attrs, /width="\d+" height="\d+" alt="[^"]{10,}"/, `${lang}: ${attrs}`);
    }
  });

  test('metin kaçışlı: çıplak & ve < yok, betik yok', () => {
    for (const lang of LANGS) {
      const html = renderPage(lang);
      assert.ok(!/&(?!amp;|lt;|gt;|quot;)/.test(html.replace(/href="data:[^"]*"/, '')), lang);
      assert.ok(!/<script/i.test(html), lang);
    }
    assert.equal(escapeHtml('R&D <b> "x"'), 'R&amp;D &lt;b&gt; &quot;x&quot;');
  });

  test('ağırlık: dil başına kareler ve kart 900 KB, sayfa 24 KB altında', () => {
    for (const lang of LANGS) {
      const images = files.filter((f) => f.fileName.startsWith(`${DIR}kareler/${lang}-`) || f.fileName === cardFile(lang));
      const bytes = images.reduce((sum, f) => sum + (f.source as Uint8Array).length, 0);
      assert.ok(bytes < 900 * 1024, `${lang}: ${Math.round(bytes / 1024)} KB`);
      assert.ok(Buffer.byteLength(renderPage(lang)) < 24 * 1024, lang);
    }
  });

  test('hizmet çalışanının önbelleğine girmiyor', () => {
    const entries = precacheEntries(['index.html', 'assets/index-a1.js', ...names]);
    assert.deepEqual(entries, ['assets/index-a1.js', 'index.html']);
  });
});
