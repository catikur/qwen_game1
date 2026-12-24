/** Alt panelin ve gece sayfasının yazdıkları: söylenen her sayı ve kural modelin yaptığı mı. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement, type FunctionComponent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { BUILDINGS, FAMILY_IDS, SPECIAL_IDS, apply, newGame, type BuildingId, type Card, type Game, type Tile } from '@capital/lite2-model';
import { Panel } from '../src/Panel';
import { Evening } from '../src/Sheets';
import { NOTHING, type Pick } from '../src/pick';
import { money, signed } from '../src/text/format';
import { tr } from '../src/text/tr';

type Spec = Readonly<Record<number, BuildingId | Tile>>;
const town = newGame({ kind: 'town', seed: 4, no: 1, pool: { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] }, masters: [], rules: 1, fixedHands: false });
const tilesOf = (spec: Spec): (Tile | null)[] => Array.from({ length: 25 }, (_, i) => { const t = spec[i]; return t === undefined ? null : typeof t === 'string' ? { k: t, l: 1 } : t; });
/** Düz arazi, tek kıyı 0'da. */
const game = (spec: Spec, over: Partial<Game> = {}): Game => ({
  ...town,
  phase: 'card',
  city: { ...town.city, land: Array.from({ length: 25 }, (_, i) => (i ? null : 'water')), rules: [], rival: 'kemal' },
  rival: { cash: 0, next: null },
  tiles: tilesOf(spec),
  cash: 1e6,
  live: null,
  hand: [],
  ...over,
});
const html = <P extends object>(part: FunctionComponent<P>, props: P): string => renderToStaticMarkup(createElement(part, props));
const panel = (g: Game, pick: Partial<Pick> = {}): string => html(Panel, { g, faces: new Map(), pick: { ...NOTHING, ...pick }, setPick() {}, play() {}, onCard() {}, onGrab() {} });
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
