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
  DISTRICT_ARCHETYPES,
  GOODS,
  MODIFIERS,
  NPC_PROFILES,
  SCENARIOS,
  SCENARIO_BY_ID,
  loadLocale,
  setLocale,
} from '../../../packages/content/src/index';

/**
 * Mağaza ve tanıtım metinleri bugünkü oyunu anlatıyor (Tur 110).
 *
 * `docs/steam/MAGAZA.md` (Steam'in sayfası, üç dil) ve `docs/tanitim/README.md`
 * (tanıtım paketi, iki dil) oyunun sayılarını yazıyor: bina, ürün, kategori,
 * mahalle tipi, rakip profili, senaryo, rozet. Metin elle yazılıyor ve oyun
 * büyüdükçe geride kalıyordu. Tur 110'da Steam'in sayfası "yedi kategori,
 * 40 bina, 25 ürün" diyordu, tanıtım paketi "on senaryo, 29 rozet"; oyunda
 * dokuz kategori, 43 bina, 27 ürün, on yedi senaryo ve 36 rozet vardı.
 *
 * Bu test metindeki her sayıyı oyunun içeriğiyle karşılaştırıyor, kategori
 * listesini ve kampanyanın ilk ve son senaryosunu oyunun kendi sözlüklerindeki
 * adlarla. Sayı rakamla ya da yazıyla olabilir ("dokuz", "nine", "neun").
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

type Lang = 'tr' | 'en' | 'de';

/** Yazıyla sayılar, sıfırdan yirmiye; dizideki sıra sayının kendisi. */
const NUMBER_WORDS: Record<Lang, readonly string[]> = {
  tr: ['sıfır', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz', 'on', 'on bir', 'on iki', 'on üç', 'on dört', 'on beş', 'on altı', 'on yedi', 'on sekiz', 'on dokuz', 'yirmi'],
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'],
  de: ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn', 'zwanzig'],
};

/** Metinde sayının ardından gelen söz; `{n}` sayının yeri. */
type Fact = 'districts' | 'categories' | 'buildings' | 'goods' | 'rivals' | 'scenarios' | 'chapters' | 'badges' | 'rules';

const PATTERNS: Record<Lang, Record<Fact, string>> = {
  tr: {
    districts: '{n} mahalle tipi',
    categories: '{n} kategori:',
    buildings: '{n} bina,',
    goods: '{n} ürün\\.',
    rivals: '{n} rakip profili',
    scenarios: '{n} senaryo',
    chapters: '{n} bölüm',
    badges: '{n} rozet',
    rules: '{n} ek kural',
  },
  en: {
    districts: '{n} kinds of district',
    categories: '{n} categories:',
    buildings: '{n} buildings,',
    goods: '{n} goods\\.',
    rivals: '{n} rival profiles',
    scenarios: '{n} scenarios',
    chapters: '{n} chapters',
    badges: '{n} badges',
    rules: '{n} extra rules',
  },
  de: {
    districts: '{n} Arten von Vierteln',
    categories: '{n} Kategorien:',
    buildings: '{n} Gebäude,',
    goods: '{n} Waren\\.',
    rivals: '{n} Rivalenprofile',
    scenarios: '{n} Szenarien',
    chapters: '{n} Kapitel',
    badges: '{n} Abzeichen',
    rules: '{n} Zusatzregeln',
  },
};

/** Oyunun içeriğindeki sayı. */
const ACTUAL: Record<Fact, number> = {
  districts: Object.keys(DISTRICT_ARCHETYPES).length,
  categories: Object.keys(CATEGORIES).length,
  buildings: BUILDINGS.length,
  goods: GOODS.length,
  rivals: NPC_PROFILES.length,
  scenarios: SCENARIOS.length,
  chapters: CAMPAIGN_CHAPTERS.length,
  badges: ACHIEVEMENTS.length,
  rules: MODIFIERS.length,
};

function numberPattern(lang: Lang): string {
  // Uzun söz önce: "on yedi" "on"dan önce denenmeli.
  const words = [...NUMBER_WORDS[lang]].sort((a, b) => b.length - a.length);
  return `(\\d+|${words.join('|')})`;
}

function parseNumber(lang: Lang, token: string): number {
  if (/^\d+$/.test(token)) return Number(token);
  const index = NUMBER_WORDS[lang].indexOf(token.toLocaleLowerCase(lang));
  if (index < 0) throw new Error(`sayı okunamadı: ${token}`);
  return index;
}

/** Metinde bu söze bağlı bütün sayılar (yoksa boş). */
function claims(lang: Lang, text: string, fact: Fact): number[] {
  const pattern = PATTERNS[lang][fact].replace('{n}', numberPattern(lang));
  const regex = new RegExp(`(?<![\\p{L}\\d])${pattern}`, 'giu');
  return [...text.matchAll(regex)].map((match) => parseNumber(lang, match[1]!));
}

/** Bir dilin bölümü: `## <başlık>`tan sonraki `## `a kadar. */
function section(markdown: string, heading: string): string {
  const start = markdown.indexOf(`\n## ${heading}\n`);
  assert.ok(start >= 0, `bölüm yok: ${heading}`);
  const rest = markdown.slice(start + heading.length + 5);
  const end = rest.indexOf('\n## ');
  return end < 0 ? rest : rest.slice(0, end);
}

/** `**Ad** (sayı)` başlığının altındaki kod bloğu ve başlıktaki sayı. */
function countedBlocks(text: string): { label: string; stated: number; body: string }[] {
  const regex = /\*\*([^*]+)\*\* \((\d+)\)\s*\n+```\n([\s\S]*?)\n```/g;
  return [...text.matchAll(regex)].map((match) => ({ label: match[1]!, stated: Number(match[2]), body: match[3]! }));
}

const DOCS = [
  { file: 'docs/steam/MAGAZA.md', sections: { tr: 'Türkçe', en: 'English', de: 'Deutsch' } as Partial<Record<Lang, string>> },
  { file: 'docs/tanitim/README.md', sections: { tr: 'Türkçe', en: 'English' } as Partial<Record<Lang, string>> },
];

/** Her dilde oyunun kendi adları (sözlükten). */
const NAMES: Partial<Record<Lang, { categories: string[]; difficulties: string[]; first: string; last: string }>> = {};

before(async () => {
  for (const lang of ['tr', 'en', 'de'] as const) {
    if (lang !== 'tr') assert.ok(await loadLocale(lang), `dil yüklenemedi: ${lang}`);
    setLocale(lang);
    const firstChapter = CAMPAIGN_CHAPTERS[0]!;
    const lastChapter = CAMPAIGN_CHAPTERS[CAMPAIGN_CHAPTERS.length - 1]!;
    NAMES[lang] = {
      categories: Object.values(CATEGORIES).map((category) => category.name),
      difficulties: DIFFICULTIES.map((difficulty) => difficulty.name),
      first: SCENARIO_BY_ID[firstChapter.scenarios[0]!]!.title,
      last: SCENARIO_BY_ID[lastChapter.scenarios[lastChapter.scenarios.length - 1]!]!.title,
    };
  }
  setLocale('tr');
});

after(() => setLocale('tr'));

describe('Mağaza ve tanıtım metinleri bugünkü oyunu anlatıyor (Tur 110)', () => {
  for (const doc of DOCS) {
    for (const [lang, heading] of Object.entries(doc.sections) as [Lang, string][]) {
      test(`${doc.file} · ${heading}: sayılar oyunun içeriğiyle aynı`, () => {
        const text = section(readFileSync(join(repoRoot(), doc.file), 'utf8'), heading);
        // Her metin hepsini söylüyor; söylemiyorsa cümle düşmüş ya da sözü değişmiş.
        for (const fact of Object.keys(ACTUAL) as Fact[]) {
          const found = claims(lang, text, fact);
          assert.ok(found.length > 0, `${fact}: metinde sayı yok ("${PATTERNS[lang][fact]}")`);
          for (const value of found) assert.equal(value, ACTUAL[fact], `${fact}: metin ${value} diyor, oyunda ${ACTUAL[fact]}`);
        }
      });

      test(`${doc.file} · ${heading}: kategoriler, zorluklar ve kampanya oyunun adlarıyla`, () => {
        const text = section(readFileSync(join(repoRoot(), doc.file), 'utf8'), heading);
        const names = NAMES[lang]!;
        const listed = new RegExp(`${PATTERNS[lang].categories.replace('{n}', numberPattern(lang))} ([^.]+)\\.`, 'iu').exec(text);
        assert.ok(listed, 'kategori listesi yok');
        const lower = (value: string) => value.toLocaleLowerCase(lang);
        assert.deepEqual(
          listed[2]!.split(/, | ve | and | und /).map(lower),
          names.categories.map(lower),
          'kategoriler oyunun sırasıyla ve adlarıyla',
        );
        for (const difficulty of names.difficulties) assert.ok(text.includes(difficulty), `zorluk yok: ${difficulty}`);
        // Kampanya cümlesi ilk ve son senaryoyu adıyla söylüyor.
        assert.ok(text.includes(names.first), `ilk senaryo yok: ${names.first}`);
        assert.ok(text.includes(names.last), `son senaryo yok: ${names.last}`);
      });
    }

    test(`${doc.file}: karakter sayıları doğru`, () => {
      const blocks = countedBlocks(readFileSync(join(repoRoot(), doc.file), 'utf8'));
      assert.ok(blocks.length > 0, 'sayılı metin yok');
      for (const block of blocks) assert.equal([...block.body].length, block.stated, `${block.label}: ${block.stated} yazıyor`);
    });
  }

  test("Steam'in kısa açıklaması 300 karakterin altında", () => {
    const blocks = countedBlocks(readFileSync(join(repoRoot(), 'docs/steam/MAGAZA.md'), 'utf8'));
    assert.equal(blocks.length, 3, 'üç dilde kısa açıklama');
    for (const block of blocks) assert.ok([...block.body].length <= 300, `${block.label}: ${[...block.body].length}`);
  });
});
