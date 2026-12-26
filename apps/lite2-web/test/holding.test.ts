/** Holding sayfalarının yazdıkları: söylenen her fiyat, kazanç ve neden modelin dediği mi. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement, type FunctionComponent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { EVENTS, EVENT_IDS, HELP_IDS, HOLDING, MASTER_IDS, OPENING_IDS, cityOf, dividend, eventGain, hires, lookOf, masterFamily, newGame, newHolding, nextCities, openings, rateOf, saleCapital, sizeOf, suggestTeam, type Game, type Holding, type MasterId, type Sold } from '@capital/lite2-model';
import { Atlas, Back, Hire, Invest, Masters, Moved, Next, Prepare } from '../src/Holding';
import { MiniCity } from '../src/mini';
import type { Session } from '../src/session';
import { Menu } from '../src/Sheets';
import { count, tr } from '../src/text';

const html = <P extends object>(part: FunctionComponent<P>, props: P): string => renderToStaticMarkup(createElement(part, props));
const read = (markup: string): string => markup.replace(/<svg.*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const city = (over: Partial<Sold> = {}): Sold => ({ no: 1, name: 3, value: 50_000, rival: 30_000, stars: 2, size: 'town', look: '', ...over });
const holding = (over: Partial<Holding> = {}): Holding => ({ ...newHolding(0), cities: [city()], ...over });
const nothing = (): void => undefined;
/** `data-open` ile işaretli satırların her biri. */
const rows = (markup: string): string[] => markup.split(/(?=<div class="choice row)/).slice(1);

test('yatırım: alınabilenin fiyatı düğmede, yetmeyenin eksiği, kilitlinin nedeni, alınmışın düğmesi yok', () => {
  const h = holding({ capital: 1_700, opened: ['leather'] });
  const markup = html(Invest, { h, inCity: false, faces: new Map(), onOpen: nothing });
  const list = rows(markup);
  assert.equal(list.length, OPENING_IDS.length);
  for (const o of openings(h)) {
    const row = list.find((part) => part.includes(`data-opening="${o.id}"`))!;
    const text = read(row);
    assert.ok(text.includes(tr.opening[o.id].name), o.id);
    assert.equal(/<button/.test(row), o.state === 'ready', `${o.id}: ${o.state}`);
    if (o.state === 'ready') assert.ok(text.includes(count(o.price)), text);
    if (o.state === 'poor') assert.ok(text.includes(count(o.price)) && text.includes(tr.missing(o.price - h.capital)), text);
    if (o.state === 'locked') assert.ok(text.includes(tr.needs(o.needs!)), text);
    if (o.state === 'open') assert.ok(text.includes(tr.opened), text);
  }
  assert.deepEqual(new Set(openings(h).map((o) => o.state)), new Set(['ready', 'poor', 'locked', 'open']), 'dört durum da görüldü');
});

test('şehrin ortasında yatırım: açılanın sıradaki şehirden geçerli olduğu yazıyor', () => {
  const page = (inCity: boolean): string => read(html(Invest, { h: holding(), inCity, faces: new Map(), onOpen: nothing }));
  assert.ok(page(true).includes(tr.investLater) && !page(false).includes(tr.investLater));
  assert.match(tr.openedNow('Deri', true), /sıradaki şehir/);
  assert.doesNotMatch(tr.openedNow('Deri', false), /sıradaki şehir/);
});

test('menü: yardımı kullanan şehirde ilk gün yardım bugünün sözüyle, ikinci günden sonra hiç', () => {
  const menu = (over: Partial<Game>): string => {
    const base = newGame({ ...nextCities(holding(), 5)[0]!, help: 'scout' });
    const session = { game: { ...base, ...over }, settings: { sound: 0, text: 0, calm: false, buzz: false }, sold: [], trouble: null } as unknown as Session;
    return read(html(Menu, { session, help: null, onClose: nothing, onSet: nothing, onAsk: nothing, onHolding: nothing }));
  };
  for (const id of HELP_IDS) {
    const setup = { ...nextCities(holding(), 5)[0]!, help: id };
    const text = menu({ setup, day: 1 });
    assert.ok(text.includes(tr.helpToday[id]) && !/[Ss]ıradaki şehr/.test(text), `${id}: ${text}`);
    assert.ok(!menu({ setup, day: 2 }).includes(tr.helpToday[id]));
  }
});

test('adaylar: büyüklüğü, süresi, rakibinin zorluğu ve satışının sermayesi yazıyor', () => {
  const h = holding({ cities: [city(), city(), city()], opened: ['leather', 'metro'] });
  const offers = nextCities(h, 5);
  const text = read(html(Next, { offers, onPick: nothing }));
  assert.deepEqual(offers.map(sizeOf), ['town', 'city', 'metro']);
  for (const setup of offers) {
    const c = cityOf(setup);
    const size = sizeOf(setup);
    for (const part of [tr.city[c.name]!, tr.size[size].name, tr.size[size].rival, tr.days(c.days), tr.saleRange(saleCapital(size, 1), saleCapital(size, 3)), tr.rival[c.rival].name, ...c.rules.map((id) => tr.rule[id].name)]) assert.ok(text.includes(part), part);
  }
});

test('hazırlık: önerilen takım seçili, yer dolunca fazlası kapalı, bu destede işi olmayan bunu söylüyor, yardım yazılı', () => {
  const setup = nextCities(holding(), 5)[0]!;
  const { families } = cityOf(setup);
  const useless = MASTER_IDS.find((id) => masterFamily(id) && !families.includes(masterFamily(id)!))!;
  const h = holding({ masters: [useless, 'architect', 'accountant', 'lawyer'], opened: ['slot2'], help: 'scout' });
  const markup = html(Prepare, { h, setup, onStart: nothing, onClose: nothing });
  const chosen = [...markup.matchAll(/<button[^>]*data-master="(\w+)"[^>]*>/g)].filter(([tag]) => /aria-pressed="true"/.test(tag)).map(([, id]) => id);
  assert.deepEqual(new Set(chosen), new Set(suggestTeam(h, cityOf(setup))));
  assert.equal(chosen.length, 2);
  const text = read(markup);
  assert.ok(text.includes(tr.teamCount(2, 2)) && text.includes(tr.idleMaster) && text.includes(tr.help[HELP_IDS[0]]), text);
  // Muhabir her sabah zaten çiziyor: muhabir yardımı onunla boşa gider, sayfa söylüyor.
  const twice = (team: MasterId[]): boolean => read(html(Prepare, { h: { ...h, help: 'tip', masters: team }, setup, onStart: nothing, onClose: nothing })).includes(tr.helpTwice);
  assert.deepEqual([twice(['journalist']), twice(['architect'])], [true, false]);
  const free = read(html(Prepare, { h: { ...h, help: null, masters: ['architect'] }, setup, onStart: nothing, onClose: nothing }));
  assert.ok(!free.includes(tr.idleMaster) && !HELP_IDS.some((id) => free.includes(tr.help[id])));
});

test('usta seçimi: üç aday, işiyle; ustalar listesi eldekileri ve kaç yer olduğunu söylüyor', () => {
  const h = holding({ owed: 2, masters: ['trader'] });
  const list = hires(h, 9);
  const text = read(html(Hire, { h, list, onPick: nothing }));
  for (const id of list) assert.ok(text.includes(tr.master[id].name) && text.includes(tr.master[id].note));
  assert.ok(text.includes(tr.hireMore(2)));
  // Alınacak bir usta kaldıysa beş satış da bekliyor olsa bir seçim var.
  const last = holding({ owed: 5, masters: MASTER_IDS.slice(1) });
  assert.ok(!/seçim var/.test(read(html(Hire, { h: last, list: hires(last, 9), onPick: nothing }))));
  const mine = read(html(Masters, { h: { ...h, opened: ['slot2'] } }));
  assert.ok(mine.includes(tr.master.trader.name) && mine.includes(tr.mastersCount(1, MASTER_IDS.length)) && mine.includes(tr.teamSize(2)));
});

test('dönüş: birikeni, olayı ve iki seçeneğin ne getireceğini söylüyor; bekleyen yardımın gideceğini de', () => {
  for (const id of EVENT_IDS) {
    const h = holding({ event: { id, city: 0 } });
    const text = read(html(Back, { h, amount: 48, onPick: nothing }));
    for (const part of [tr.city[3]!, tr.event[id].text, tr.event[id].take, tr.event[id].help, tr.plus(eventGain(h)), tr.help[EVENTS[id]], count(48)]) assert.ok(text.includes(part), `${id}: ${part}`);
    assert.ok(!text.includes(tr.helpReplaced));
    assert.ok(!/kasana/.test(text), 'kasa şehrin ₺’si; bu sermaye');
    assert.ok(read(html(Back, { h: { ...h, help: 'tip' }, amount: 0, onPick: nothing })).includes(tr.helpReplaced));
  }
});

test('harita: her şehrin adı, yıldızı ve saatlik payı; toplam da', () => {
  const g = newGame(nextCities(holding(), 5)[0]!);
  const cities = [city(), city({ no: 2, name: 7, stars: 3, size: 'city', look: lookOf(g) }), city({ no: 3, name: 11, stars: 1, size: 'metro', look: 'bozuk' })];
  const h = holding({ cities });
  const markup = html(Atlas, { h });
  const text = read(markup);
  for (const one of cities) assert.ok(text.includes(tr.city[one.name]!) && text.includes(tr.hourly(dividend(one))));
  assert.ok(text.includes(tr.atlasNote(rateOf(h))));
  assert.equal((markup.match(/<svg[^>]*class="mini"/g) ?? []).length, 3);
});

test('harita: eski oyundan gelen holding en sonda, yıldızı ve kâr payıyla; gelmeyende yok', () => {
  const h = holding({ past: 37 });
  const markup = html(Atlas, { h });
  const last = markup.split('<li').at(-1)!;
  assert.ok(read(last).includes(tr.past) && last.includes(tr.stars(37)) && read(last).includes('37') && read(last).includes(tr.hourly(HOLDING.past.hourly)), last);
  assert.ok(read(markup).includes(tr.atlasNote(dividend(city()) + HOLDING.past.hourly)));
  assert.equal((markup.match(/<svg[^>]*class="mini"/g) ?? []).length, 2);
  // Hiç satmamış eski oyuncunun yıldızı yok: sıfır yazılmıyor.
  const none = html(Atlas, { h: holding({ past: 0 }) }).split('<li').at(-1)!;
  assert.ok(read(none).includes(tr.past) && !none.includes(tr.stars(0)) && !none.includes('star'), none);
  assert.ok(!read(html(Atlas, { h: holding() })).includes(tr.past));
});

test('karşılama: hesap, yıldızlar ve sermaye yalnız geldiyse yazıyor; düğme sırada ne olduğunu söylüyor', () => {
  const page = (old: { stars: number; capital: number; account: boolean }, first = true): string => read(html(Moved, { old, first, onClose: nothing }));
  const text = page({ stars: 37, capital: 870, account: true });
  for (const part of [tr.moved.title, tr.moved.text, tr.moved.account, tr.moved.stars(37), tr.moved.pays(HOLDING.past.hourly), count(870), tr.moved.first]) assert.ok(text.includes(part), part);
  const poor = page({ stars: 0, capital: 500, account: false }, false);
  assert.ok(!poor.includes(tr.moved.account) && poor.includes(tr.moved.city) && poor.includes(tr.moved.on) && !poor.includes(tr.moved.first), poor);
  assert.doesNotMatch(poor.replace(count(500), ''), /\b0\b/);
});

test('küçük şehir: tahtadaki her bina çiziliyor, bozuk ya da boş görünüş de resim veriyor', () => {
  const g = newGame(nextCities(holding(), 5)[0]!);
  const tiles = [...g.tiles];
  tiles[g.city.land.indexOf(null)] = { k: 'bakery', l: 3 };
  const blocks = (look: string, size: Sold['size'] = 'town'): number => (html(MiniCity, { city: city({ look, size }) }).match(/data-block/g) ?? []).length;
  assert.equal(blocks(lookOf({ ...g, tiles })), tiles.filter(Boolean).length);
  assert.ok(blocks('') > 0 && blocks('??', 'metro') > 0);
  assert.doesNotMatch(html(MiniCity, { city: city({ look: lookOf(g) }) }), /NaN|undefined/);
  assert.ok(html(MiniCity, { city: city({ look: lookOf(g) }) }).includes(tr.miniLabel) && !html(MiniCity, { city: city() }).includes(tr.miniLabel), 'tahtası bilinmeyenin resmi satıldığı günkü hâli değil');
});
