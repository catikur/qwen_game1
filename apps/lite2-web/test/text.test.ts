/** Metinler: her içeriğin adı ve notu var, notlardaki sayılar modelden geliyor, sayılar kısa ve doğru yazılıyor. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_IDS, BUILDINGS, CHAINS, CITY_NAMES, CITY_PLAN, CITY_SIZES, COLORS, EFFECT, EVENTS, EVENT_IDS, FAMILY_IDS, FIRST_CITY, HELP_IDS, MASTER_EFFECT, MASTER_IDS, NEWS, NEWS_IDS, OPENING_IDS, PLAN_IDS, REASON_CODES, RIVAL_IDS, RULE_IDS, SPECIAL_IDS, SPECS, SPEC_EFFECT, apply, newGame, type Game, type Move, type Setup, type SpecId, type Reason } from '@capital/lite2-model';
import { joined } from '../src/why';
import { LANGS, TEXTS, count, money, percent, signed, times, tr, type Lang, type Text } from '../src/text';
import { formatOf } from '../src/text/format';

/** Bölünmeyen boşluk, karşılaştırırken düz boşluk. */
const plain = (text: string): string => text.replaceAll('\u00a0', ' ');
const LANDS = ['water', 'plaza', 'fertile', 'hill', 'grove', 'road'] as const;

describe('sayılar', () => {
  test('kısaltmayla biten sayıdan sonra ikinci nokta gelmiyor', () => {
    for (const text of Object.values(TEXTS)) assert.match(text.rivalEarns(text.perHour(304)), /[^.]\.$/);
  });

  test('para kısa yazılıyor, "1000 B" hiç görünmüyor', () => {
    const cases: [number, string][] = [
      [0, '0 ₺'], [-0.2, '0 ₺'], [999, '999 ₺'], [9_999.4, '9.999 ₺'], [9_999.6, '10 B ₺'], [12_340, '12,3 B ₺'], [99_960, '100 B ₺'], [262_400, '262 B ₺'],
      [999_499, '999 B ₺'], [999_600, '1 M ₺'], [1_254_000, '1,25 M ₺'], [-4_200, '−4.200 ₺'],
    ];
    for (const [x, text] of cases) assert.equal(plain(money(x)), text, String(x));
  });

  test('işaretli para, yüzde ve kat', () => {
    assert.deepEqual([signed(396), signed(-1_500), signed(0), signed(0.3)].map(plain), ['+396 ₺', '−1.500 ₺', '0 ₺', '0 ₺']);
    assert.deepEqual([percent(0.25), percent(-0.13), percent(1)], ['+%25', '−%13', '+%100']);
    assert.deepEqual([times(2.5), times(2), times(0.8)], ['×2,5', '×2', '×0,8']);
  });
});

/** Kartın ve notların en çok kaç harf olduğu. Almanca uzun: orada notlara biraz daha yer var, taşma denetimi tarayıcı testinde. */
const ROOM: Record<Lang, { card: number; master: number; spec: number }> = { tr: { card: 46, master: 70, spec: 82 }, en: { card: 46, master: 74, spec: 88 }, de: { card: 52, master: 84, spec: 100 } };

const filled = (list: string[], what: string): void => {
  for (const text of list) {
    assert.ok(text && text.trim() === text, `${what}: boş ya da taşan boşluk`);
    assert.doesNotMatch(text, /undefined|NaN|\[object|null/, `${what}: ${text}`);
  }
};

/** Sözlüğün bütün dizeleri, yoluyla; işlevler örnek değerle çağrılıyor. */
const SAMPLE: Record<string, unknown[]> = { cityFamilies: [['A', 'B']], citySpecials: [['A', 'B']], needs: ['family'], reason: [{ code: 'house', how: 'add', value: 0.4 }] };
function leaves(x: unknown, path = ''): [string, string][] {
  if (typeof x === 'string') return [[path, x]];
  if (typeof x === 'function') return leaves((x as (...args: unknown[]) => unknown)(...(SAMPLE[path.split('.').at(-1)!] ?? [2, 2, 2])), path);
  return Object.entries(x as object).flatMap(([key, value]) => leaves(value, path ? `${path}.${key}` : key));
}
/** Çevrilmeyenler: yer ve kişi adları, Türkçedekiyle aynı yazılan dört söz. */
const SAME = /^(city\.|menu$|rival\.\w+\.name$|building\.park\.name$|holding$|textSizes\.0$)/;

for (const lang of LANGS) {
  const text: Text = TEXTS[lang];
  const f = formatOf(lang);

  describe(`içerik: ${lang}`, () => {
    test('her binanın, haberin, planın, kuralın, rakibin ve arazinin adı ve notu var; adlar ayrı', () => {
      const groups: [string, { name: string; note?: string }[]][] = [
        ['bina', BUILDING_IDS.map((id) => text.building[id])],
        ['haber', NEWS_IDS.map((id) => text.news[id])],
        ['plan', PLAN_IDS.map((id) => text.plan[id])],
        ['kural', RULE_IDS.map((id) => text.rule[id])],
        ['rakip', RIVAL_IDS.map((id) => text.rival[id])],
        ['arazi', LANDS.map((id) => text.land[id])],
        ['uzmanlık', (Object.values(SPECS).flat() as SpecId[]).map((id) => text.spec[id])],
        ['açılım', OPENING_IDS.map((id) => text.opening[id])],
        ['usta', MASTER_IDS.map((id) => text.master[id])],
        ['olay', EVENT_IDS.map((id) => text.event[id])],
        ['büyüklük', CITY_SIZES.map((id) => text.size[id])],
      ];
      for (const [what, list] of groups) {
        filled(list.flatMap((x) => Object.values(x)), what);
        assert.equal(new Set(list.map((x) => x.name)).size, list.length, `${what}: iki ayrı şeyin adı aynı`);
      }
      assert.equal(new Set(text.city).size, CITY_NAMES);
      assert.equal(text.color.length, COLORS);
      assert.equal(new Set(text.color.map((c) => c.shape)).size, COLORS, 'her rengin ayrı şekli');
    });

    test('bütün yazılar dolu', () => {
      const all = leaves(text);
      assert.ok(all.length > 500, String(all.length));
      for (const [path, one] of all) filled([one], path);
      filled(REASON_CODES.flatMap((code) => [0, 0.2, 0.55, 0.8, 2, 3].map((value) => text.reason({ code, how: 'add', value }))), 'neden');
      assert.equal(new Set(REASON_CODES.map((code) => text.reason({ code, how: 'add', value: 0.2 }))).size, REASON_CODES.length, 'iki neden aynı okunuyor');
    });

    test('holdingin yazıları modelin sayılarını söylüyor', () => {
      const off = (x: number): string => f.pct(1 - x);
      for (const [id, part] of [
        ['baker', f.pct(EFFECT.master)], ['pilot', f.pct(EFFECT.master)], ['accountant', off(MASTER_EFFECT.accountantPrice)], ['foreman', off(MASTER_EFFECT.foremanPrice)], ['trader', off(MASTER_EFFECT.traderPrice)],
        ['estate', String(MASTER_EFFECT.estateMoves)], ['estate', off(MASTER_EFFECT.estateBuyout)], ['nightowl', f.pct(MASTER_EFFECT.nightowl - 1)],
      ] as const) assert.ok(text.master[id].note.includes(part), `${id}: ${text.master[id].note}`);
      for (const id of FAMILY_IDS) if (id in text.opening) for (const k of CHAINS[id]) assert.ok(text.opening[id as 'leather'].note.includes(text.building[k].name), `${id}: ${k}`);
      for (const id of FAMILY_IDS) for (const one of SPECS[CHAINS[id][2] as keyof typeof SPECS]) assert.ok(text.opening[`spec-${id}`].note.includes(text.spec[one as SpecId].name), `${id}: ${one}`);
      assert.ok(text.opening.metro.note.includes(`${CITY_PLAN.metro.size}×${CITY_PLAN.metro.size}`) && text.opening.metro.note.includes(String(CITY_PLAN.metro.days)));
      assert.equal(new Set(HELP_IDS.map((id) => text.help[id])).size, HELP_IDS.length);
      for (const id of MASTER_IDS) assert.ok(text.master[id].note.length <= ROOM[lang].master, `${id}: ${text.master[id].note.length}`);
    });

    test('haberlerin ve uzmanlıkların notu modelin katını söylüyor', () => {
      for (const id of ['cold', 'school', 'fashionweek', 'harvest', 'festival', 'tourists', 'storm', 'critic', 'launch', 'heatwave', 'autoshow', 'holiday', 'movein', 'bazaar', 'stockup', 'campaign', 'cruise', 'concert', 'smallshops', 'parade', 'flour'] as const) {
        const [bare, ready] = NEWS[id].times!;
        assert.ok(text.news[id].plain.includes(f.times(bare)), id);
        assert.ok(text.news[id].ready.includes(f.times(ready)), id);
      }
      assert.ok(text.news.subsidy.ready.includes(f.pct(0.75)));
      for (const [id, part] of [['palace', f.times(SPEC_EFFECT.palace)], ['local', f.percent(SPEC_EFFECT.local)], ['couture', f.times(SPEC_EFFECT.couture)], ['bespoke', '5'], ['lab', '2'], ['charter', f.percent(SPEC_EFFECT.charter)]] as const) assert.ok(text.spec[id].note.includes(part), `${id}: ${text.spec[id].note}`);
      for (const { name, note } of Object.values(text.spec)) assert.ok(name.length <= 18 && note.length <= ROOM[lang].spec, `${name}: ${name.length}, ${note.length}`);
    });

    test('rakibin gecesi: kurduğu her binanın yeri tek cümlede', () => {
      const lines = [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2], [1, 1]].map(([a, b]) => text.rivalNight('Selin Aktaş', a!, b!));
      assert.equal(new Set(lines).size, 6);
      filled(lines, 'gece');
    });

    test('kart notları kısa: kartta iki satıra sığıyor', () => {
      for (const id of BUILDING_IDS) assert.ok(text.building[id].note.length <= ROOM[lang].card, `${id}: ${text.building[id].note.length}`);
      for (const id of BUILDING_IDS) assert.ok(text.building[id].name.length <= 15, id);
      assert.ok(text.building.wheat.note.includes(f.times(EFFECT.soil)));
      assert.ok(text.building.bakery.note.includes(f.percent(EFFECT.houseBakery)));
    });

    if (lang !== 'tr') test('çevrilmemiş yazı yok', () => {
      const source = new Map(leaves(TEXTS.tr));
      const all = leaves(text);
      assert.deepEqual(all.map(([path]) => path), [...source.keys()]);
      for (const [path, one] of all) {
        if (SAME.test(path)) continue;
        if (/\p{L}{2}/u.test(one)) assert.notEqual(one, source.get(path), path);
        assert.doesNotMatch(one, lang === 'de' ? /[çğışÇĞİŞ]/ : /[çğıöşüÇĞİÖŞÜ]/, path);
      }
    });
  });
}

describe('Türkçenin cümleleri', () => {
  test('sayılar ve kurallar', () => {
    // Sabah dikilen bayrak binandan uzak; yanına sonradan kurarsan rakip yine geliyor.
    assert.match(tr.master.lawyer.note, /bayrağını/);
    assert.deepEqual(new Set(Object.values(EVENTS)), new Set(HELP_IDS), 'her yardımın bir olayı var');
    assert.deepEqual([count(1700), count(0), count(23_450)], ['1.700', '0', '23.450']);
    assert.match(tr.news.subsidy.plain, /yarı/);
    assert.match(tr.building.wheat.note, /×2,5/);
    assert.match(tr.building.bakery.note, /%40/);
    assert.equal(BUILDINGS.wheat.family, 'bread');
  });

  test('gelirin her nedeni okunuyor', () => {
    for (const code of REASON_CODES) for (const value of [0, 0.2, 0.55, 0.8, 2, 3]) filled([tr.reason({ code, how: 'add', value })], code);
    assert.equal(tr.reason({ code: 'marginPartial', how: 'margin', value: 0.55 }), 'Malı kendi binandan: marj %55');
    assert.equal(tr.reason({ code: 'house', how: 'add', value: 0.4 }), 'Evler +%40');
    assert.equal(tr.reason({ code: 'crowd', how: 'times', value: 0.87 }), 'Müşteri bölünüyor −%13');
    assert.equal(tr.reason({ code: 'news', how: 'times', value: 0 }), 'Haber: bugün satamıyor');
    assert.equal(tr.reason({ code: 'marketKinds', how: 'times', value: 0 }), 'Yanında dükkân yok');
    assert.equal(tr.reason({ code: 'spec', how: 'times', value: 1.4 }), 'Uzmanlığı ×1,4');
    assert.equal(tr.reason({ code: 'spec', how: 'add', value: 0.5 }), 'Uzmanlığı +%50');
  });
});

test('pazar araştırması modeldeki gibi anlatılıyor: ertesi gün her el beş kart', () => {
  const setup: Setup = { ...FIRST_CITY, kind: 'town', pool: { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] } };
  const go = (g: Game, move: Move): Game => {
    const out = apply(g, move);
    assert.ok(out.ok, JSON.stringify(move));
    return out.game;
  };
  let g = newGame(setup);
  while (g.phase !== 'night') g = go(g, g.phase === 'paper' ? ['ready', 0] : g.phase === 'card' ? ['pass'] : ['next']);
  g = go({ ...g, plans: ['scout'] }, ['sleep', 0]);
  const hands: number[] = [];
  while (g.phase !== 'night') {
    if (g.phase === 'card') hands.push(g.hand.length);
    g = go(g, g.phase === 'paper' ? ['ready', 0] : g.phase === 'card' ? ['pass'] : ['next']);
  }
  assert.deepEqual(hands, [5, 5, 5]);
  assert.match(tr.plan.scout.note, /^Yarın her elde üç yerine beş kart\.$/);
});

test('aynı nedenin iki kaynağı tek etikette toplanıyor, çarpanlar ve sıra duruyor', () => {
  const list: Reason[] = [
    { code: 'marginFull', how: 'margin', value: 0.85 },
    { code: 'harbor', how: 'add', value: 0.1 },
    { code: 'crowd', how: 'times', value: 0.87 },
    { code: 'house', how: 'add', value: 0.2 },
    { code: 'harbor', how: 'add', value: 0.15 },
  ];
  assert.deepEqual(joined(list).map((r) => [r.code, Math.round(r.value * 100)]), [['marginFull', 85], ['harbor', 25], ['crowd', 87], ['house', 20]]);
  assert.equal(list[1]!.value, 0.1, 'modelin listesi değişmiyor');
});
