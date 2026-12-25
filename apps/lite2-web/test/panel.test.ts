/** Alt panelin ve gece sayfasının yazdıkları: söylenen her sayı ve kural modelin yaptığı mı. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement, type FunctionComponent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { BUILDINGS, FAMILY_IDS, SPECIAL_IDS, apply, dealPreview, movePreview, newGame, rivalTileRate, specPreview, stepGain, stockWorth, WHOLESALE, WHOLESALE_LONG, type BuildingId, type Card, type FamilyId, type Game, type Move, type OwnTile, type Tile } from '@capital/lite2-model';
import { Panel } from '../src/Panel';
import { Evening, Paper, Special } from '../src/Sheets';
import { NOTHING, type Pick } from '../src/pick';
import { money, signed } from '../src/text/format';
import { tr } from '../src/text/tr';

type Spec = Readonly<Record<number, BuildingId | Tile>>;
const town = newGame({ kind: 'town', seed: 4, no: 1, pool: { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] }, masters: [], rules: 1, fixedHands: false, edition: 2 });
const tilesOf = (spec: Spec): (Tile | null)[] => Array.from({ length: 25 }, (_, i) => { const t = spec[i]; return t === undefined ? null : typeof t === 'string' ? { k: t, l: 1 } : t; });
/** Düz arazi, tek kıyı 0'da. */
const game = (spec: Spec, over: Partial<Game> = {}): Game => ({
  ...town,
  phase: 'card',
  city: { ...town.city, land: Array.from({ length: 25 }, (_, i) => (i ? null : 'water')), rules: [], rival: 'kemal' },
  rival: { cash: 0, next: [], offer: null },
  tiles: tilesOf(spec),
  cash: 1e6,
  live: null,
  hand: [],
  ...over,
});
const html = <P extends object>(part: FunctionComponent<P>, props: P): string => renderToStaticMarkup(createElement(part, props));
const panel = (g: Game, pick: Partial<Pick> = {}): string => html(Panel, { g, faces: new Map(), pick: { ...NOTHING, ...pick }, setPick() {}, play() {}, onCard() {}, onGrab() {}, onSpec() {} });
const plain = (text: string): string => text.replace(/\s+/g, ' ');
const read = (markup: string): string => plain(markup.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'"));
const seen = (spec: Spec, k: BuildingId, tile: number): string => read(panel(game(spec, { hand: [{ k }] }), { card: 0, tile }));

test('Şebekenin yanındaki Evler müşteri göndermiyor: önizleme de bilgi de söylüyor', () => {
  const shop = { 12: 'bakery', 13: 'mill' } as const;
  assert.ok(seen({ ...shop, 2: 'grid' }, 'house', 7).includes(tr.silence.house));
  assert.ok(seen({ ...shop, 7: 'house' }, 'grid', 2).includes(tr.silence.grid));
  assert.ok(seen({ 7: 'house', 2: 'grid' }, 'bakery', 12).includes(tr.silence.shop));
  const board = game({ ...shop, 7: 'house', 2: 'grid' });
  assert.ok(read(panel(board, { info: 7 })).includes(tr.silence.house));
  assert.ok(read(panel(board, { info: 2 })).includes(tr.silence.grid));
  assert.ok(read(panel(board, { info: 12 })).includes(tr.silence.shop));
  // Yan yana değillerse söz edilmiyor.
  const lines = Object.values(tr.silence);
  for (const text of [seen(shop, 'house', 7), seen({ ...shop, 7: 'house' }, 'grid', 14), read(panel(game({ ...shop, 7: 'house' }), { info: 7 }))]) assert.ok(!lines.some((line) => text.includes(line)), text);
  assert.match(tr.building.grid.note, /Evler/);
});

test('arsası kalmayan Liman kartı fiyat yerine yeri olmadığını söylüyor', () => {
  const hand: Card[] = [{ k: 'harbor' }, { k: 'mill' }];
  const full = panel(game({ 1: 'mill', 5: 'bakery' }, { hand }));
  assert.ok(!full.includes('∞'), read(full));
  const [harbor, mill] = full.match(/<button[^>]*data-card.*?<\/button>/g)!;
  assert.match(harbor!, /aria-label="Liman, Yeri yok/);
  assert.match(harbor!, /data-poor/);
  assert.ok(read(harbor!).includes(tr.noLot) && !read(mill!).includes(tr.noLot));
  assert.ok(!panel(game({ 1: 'mill' }, { hand })).includes(tr.noLot), '5 boşken yeri var');
});

test('kendisi kazanmayan bina: yalnız yanındakini büyüttüğü söylenmiyor, sıfır da yazılmıyor', () => {
  const idle = SPECIAL_IDS.filter((k) => !BUILDINGS[k].base);
  assert.ok(idle.includes('billboard') && idle.includes('park'));
  for (const k of idle) {
    const page = panel(game({ 12: 'bakery' }, { hand: [{ k }] }), { card: 0, tile: 5 });
    assert.ok(!/>0</.test(page), `${k}: ${read(page)}`);
    assert.ok(page.includes(tr.noIncome) && !/yanındakileri/.test(page), k);
  }
});

test('Oto Bayi: birikeni ayrı, akşam geleni düğmede; ikisi karışmıyor', () => {
  const g = game({ 12: { k: 'dealer', l: 1, stock: 700, since: 1 } as Tile }, { part: 2, phase: 'done' });
  assert.ok(read(panel(g, { info: 12 })).includes(plain(`Biriken ${money(700)}`)));
  const out = apply(g, ['next']);
  assert.ok(out.ok && read(panel(g)).includes(plain(signed(out.game.cash - g.cash))));
});

test('gece sayfası son gece satılacak stoku da sayıyor', () => {
  const stores = { 6: { k: 'shoe', l: 1, stock: 400, since: 5 }, 18: { k: 'dealer', l: 2 }, 12: 'bakery' } as Spec;
  for (const day of [3, 6]) {
    const g = game(stores, { day, part: 2, phase: 'night', plans: ['guard'], paper: { ids: [], truth: 'harvest', fake: null, ready: null } });
    const out = apply(g, ['sleep', 0]);
    assert.ok(out.ok);
    assert.ok(read(html(Evening, { g, play() {} })).includes(plain(signed(out.game.cash - g.cash))), `${day}. gün: ${read(html(Evening, { g, play() {} }))}`);
  }
});

const after = (g: Game, move: Move): Game => {
  const out = apply(g, move);
  assert.ok(out.ok, out.ok ? '' : out.reason);
  return out.game;
};

test('teklif: düğmenin yanında yazan para kasaya giren para, yitirilen gelir de yazılı; gece düğme yok', () => {
  const g = game({ 12: { k: 'shoe', l: 2, stock: 640, since: 1 }, 13: 'tannery' }, { day: 2, rival: { cash: 0, next: [], offer: { tile: 12, price: 900 } } });
  const page = read(panel(g, { info: 12 }));
  assert.ok(page.includes(plain(money(after(g, ['deal']).cash - g.cash))), page);
  assert.ok(page.includes(plain(tr.offerLoss(-dealPreview(g)!.delta))), page);
  assert.match(panel(g, { info: 12 }), /data-deal/);
  assert.ok(!/data-deal/.test(panel(g, { info: 13 })), 'yalnız teklif edilen binada');
  assert.ok(!/data-deal/.test(panel({ ...g, phase: 'night' }, { info: 12 })));
  const paper = read(html(Paper, { g: { ...g, phase: 'paper' }, night: null, play() {} }));
  assert.ok(paper.includes(plain(money(dealPreview(g)!.cash))), 'gazete de söylüyor');
});

test('rakibin her binası kendi kazandığını yazıyor', () => {
  const g = game({ 6: { rival: true, rate: 40 }, 7: { rival: true, rate: 90 }, 20: { rival: true, rate: 90 } }, { city: { ...town.city, rules: [], rival: 'selin' } });
  for (const i of [6, 7, 20]) assert.ok(read(panel(g, { info: i })).includes(plain(tr.perHour(rivalTileRate(g, i)))), `${i}`);
  assert.notEqual(money(rivalTileRate(g, 7)), money(rivalTileRate(g, 20)), 'komşusu olan daha çok');
});

test('uzmanlık: üçüncü seviyede bilgide düğme, seçilince düğme gidiyor ve adı yazıyor; birinci baskıda yok', () => {
  const g = game({ 12: { k: 'cafe', l: 3 }, 13: 'bakery' });
  assert.match(panel(g, { info: 12 }), /data-special/);
  assert.ok(!/data-special/.test(panel(g, { info: 13 })));
  const chosen = after(g, ['spec', 12, 0]);
  assert.ok(!/data-special/.test(panel(chosen, { info: 12 })));
  assert.ok(read(panel(chosen, { info: 12 })).includes(tr.spec.library.name));
  const { edition: _, ...old } = town.setup;
  assert.ok(!/data-special/.test(panel({ ...g, setup: old }, { info: 12 })));
  // Üçüncü seviyeye çıkaracak kart uzmanlığı önceden haber veriyor.
  const up = { 12: { k: 'cafe', l: 2 }, 13: 'bakery' } as Spec;
  assert.ok(seen(up, 'cafe', 12).includes(tr.specSoon));
  assert.ok(!seen(up, 'bakery', 13).includes(tr.specSoon));
});

test('uzmanlığı Yatırım’da açılmamış dükkânın önizlemesi uzmanlık sözü vermiyor', () => {
  const up = { 12: { k: 'cafe', l: 2 }, 13: 'bakery' } as Spec;
  const soon = (specs: FamilyId[]): boolean => read(panel(game(up, { hand: [{ k: 'cafe' }], setup: { ...town.setup, edition: 3, pool: { ...town.setup.pool, specs } } }), { card: 0, tile: 12 })).includes(tr.specSoon);
  assert.deepEqual([soon([]), soon(['bread']), soon(['coffee'])], [false, false, true]);
});

test('uzmanlık sayfası iki yolun bugünkü farkını modelden yazıyor', () => {
  const g = game({ 12: { k: 'cafe', l: 3 }, 13: 'bakery', 14: 'bakery' });
  const page = read(html(Special, { g, tile: 12, play() {}, onClose() {} }));
  for (const [n, id] of [[0, 'library'], [1, 'takeaway']] as const) {
    assert.ok(page.includes(tr.spec[id].name) && page.includes(plain(tr.spec[id].note)), id);
    assert.ok(page.includes(plain(tr.specNow(specPreview(g, 12, n).delta))), `${id}: ${page}`);
  }
  assert.ok(page.includes(tr.later));
});

test('haber bugünü değiştiriyorsa uzmanlık sayfası iki farkı ayrı söylüyor', () => {
  const chain = { 12: { k: 'electronics', l: 3 }, 7: 'chipfab', 2: 'silicon' } as Spec;
  const quiet = game(chain);
  const busy = game(chain, { live: { id: 'launch', ready: true, tile: -1 } });
  const { delta, today } = specPreview(busy, 12, 1);
  assert.ok(today > delta * 1.5);
  const special = (g: Game): string => read(html(Special, { g, tile: 12, play() {}, onClose() {} }));
  assert.ok(special(busy).includes(plain(tr.specDays(delta, today))), special(busy));
  assert.ok(!special(busy).includes(plain(tr.specNow(delta))));
  assert.ok(special(quiet).includes(plain(tr.specNow(specPreview(quiet, 12, 1).delta))));
});

test('çizili başlık varken gazete kalanların gerçek olasılığını yazıyor', () => {
  const page = (fake: 'harvest' | null): string => read(html(Paper, { g: game({}, { phase: 'paper', paper: { ids: ['harvest', 'strike', 'critic'], truth: 'critic', fake, ready: null } }), night: null, play() {} }));
  assert.ok(['%50', '%30', '%20'].every((x) => page(null).includes(x)));
  assert.ok(['%60', '%40'].every((x) => page('harvest').includes(x)) && !page('harvest').includes('%50'), page('harvest'));
});

test('bu gece işi olmayan plan bunu söylüyor', () => {
  const night = (tiles: Spec): string => read(html(Evening, { g: game(tiles, { day: 3, part: 2, phase: 'night', plans: ['guard', 'shift'], rival: { cash: 0, next: [6], offer: null }, paper: { ids: [], truth: 'harvest', fake: null, ready: null } }), play() {} }));
  assert.ok(night({}).includes(tr.plan.guard.note) && !night({}).includes(tr.idlePlan.guard));
  assert.ok(night({ 6: 'mill' }).includes(tr.idlePlan.guard) && !night({ 6: 'mill' }).includes(tr.plan.guard.note));
});

test('Ela’dan geri alırken bedelin nedeni yazıyor', () => {
  const g = game({ 12: 'cafe', 13: 'bakery' }, { day: 2, city: { ...town.city, land: town.city.land.map(() => null), rules: [], rival: 'ela' }, rival: { cash: 0, next: [], offer: { tile: 12, price: 90000 } } });
  const sold = after(g, ['deal']);
  assert.ok(read(panel(sold, { info: 12 })).includes(tr.paid) && read(panel(sold, { info: 12 })).includes(plain(money(90000))));
  assert.ok(!read(panel({ ...sold, tiles: tilesOf({ 12: { rival: true, copy: null, rate: 9 } }) }, { info: 12 })).includes(tr.paid));
});

test('taşıma: önce arsa seçtiriyor, sonra gelirin farkını ve taşıma düğmesini gösteriyor', () => {
  const g = game({ 12: 'cafe', 13: 'bakery', 14: 'boutique' }, { phase: 'done', moves: 1 });
  assert.ok(read(panel(g, { moving: 12 })).includes(tr.chooseSpot(tr.building.cafe.name)));
  const page = panel(g, { moving: 12, tile: 24 });
  const { delta } = movePreview(g, 12, 24)!;
  assert.ok(delta < 0);
  assert.ok(page.includes(`data-delta="${Math.round(delta)}"`) && read(page).includes(tr.moveHere), read(page));
});

test('ısmarlama ayakkabı kendi basamaklarıyla bekliyor; spora dönen dükkânın kalan malı da yazılı', () => {
  const shoe = (over: Partial<OwnTile>, day: number): { page: string; worth: number } => {
    const g = game({ 12: { k: 'shoe', l: 3, stock: 500, since: 1, ...over } }, { day });
    return { page: read(panel(g, { info: 12 })), worth: stockWorth(g, 12) };
  };
  const plainShoe = shoe({}, 5);
  const bespoke = shoe({ spec: 'bespoke' }, 5);
  assert.ok(plainShoe.page.includes(tr.stockFull) && plainShoe.worth === 500 * WHOLESALE.at(-1)!);
  assert.equal(bespoke.worth, 500 * WHOLESALE_LONG[4]);
  assert.ok(bespoke.page.includes(plain(tr.stock(money(bespoke.worth), WHOLESALE_LONG[4]))) && bespoke.page.includes(plain(tr.stockWait(WHOLESALE_LONG[5]))), bespoke.page);
  const sport = shoe({ spec: 'sport' }, 2);
  assert.ok(sport.page.includes(plain(tr.stock(money(sport.worth), WHOLESALE[1]))), sport.page);
});

test('gece planı: bu gece para getirenler ne kadar getireceğini söylüyor', () => {
  const g = game({ 12: 'bakery', 13: 'mill', 6: { rival: true, rate: 80 } }, { day: 3, part: 2, phase: 'night', plans: ['shift', 'poach', 'scout'], paper: { ids: [], truth: 'harvest', fake: null, ready: null } });
  const page = html(Evening, { g, play() {} });
  const buttons = page.match(/<button[^>]*data-plan.*?<\/button>/g)!.map(read);
  for (const [n, id] of [[0, 'shift'], [1, 'poach']] as const) assert.ok(buttons[n]!.includes(plain(signed(stepGain(g, id).total - stepGain(g).total))), buttons[n]);
  assert.ok(!/₺/.test(buttons[2]!), buttons[2]);
});
