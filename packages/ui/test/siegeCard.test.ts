import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { SIEGE } from '@capital/content';
import { siegeOutlook, worksStatus } from '@capital/core';
import { besieged, pass, setWorth, world } from '../../core/test/siegeWorld';
import type { World } from '../../core/test/siegeWorld';
import { DecisionCard } from '../src/DecisionCard';
import { MarketPanel } from '../src/MarketPanel';
import { SiegeCard } from '../src/SiegeCard';
import { TakeoverCard } from '../src/TakeoverCard';
import { GameContext } from '../src/useGame';
import type { GameContextValue, ViewState } from '../src/useGame';
import { WorksCard, askWorks } from '../src/WorksCard';
import { askSiege, minimizeSiegeCard } from '../src/siegeDesk';

const draw = ({ engine }: World, view: Partial<ViewState> = {}, ...parts: (() => unknown)[]): string => {
  const value = { engine, view: { lens: 'none', selectedTileId: null, ghostDefId: null, openPanel: 'none', ...view }, setView: () => {}, run: () => true, toast: () => {} } as unknown as GameContextValue;
  const children = (parts.length ? parts : [SiegeCard]).map((part) => createElement(part as () => null));
  return renderToStaticMarkup(createElement(GameContext.Provider, { value }, createElement(Fragment, null, ...children)));
};
const choices = (html: string): Record<string, string> =>
  Object.fromEntries([...html.matchAll(/<button[^>]*data-siege-choice="(\w+)".*?<\/button>/gs)].map((match) => [match[1]!, match[0]]));
const cards = (w: World): string[] =>
  [...draw(w, {}, DecisionCard, SiegeCard, TakeoverCard, WorksCard).matchAll(/ data-(card|siege|takeover|works)="/g)].map((match) => match[1]!);

describe('kuşatma kartı (Tur 136)', () => {
  let w: World;
  beforeEach(() => {
    w = besieged();
    // Her sınama ayrı bir oyun: küçültülen kart öbürüne taşınmasın.
    w.state.meta.createdAtIso = `${Math.random()}`;
  });

  test('ilan: kim, ne zaman, bugünkü gidişin sonu ve üç cevap', () => {
    const html = draw(w);
    assert.match(html, new RegExp(w.rival.name));
    assert.match(html, new RegExp(`alım ${SIEGE.warningDays} gün sonra`));
    const { now } = siegeOutlook(w.state)!;
    assert.match(html, new RegExp(`${now.lostIn} gün sonra şirket onun`));
    assert.deepEqual(Object.keys(choices(html)), ['shield', 'attack', 'issue']);
    assert.match(choices(html).attack!, /%75 pahalı/);
  });

  test('her cevap kendi sonunu söylüyor: tutan yeşil, yetmeyen kırmızı', () => {
    w.me.cash += 20_000_000;
    w.me.today.profit = 300_000;
    const { shield, issue } = siegeOutlook(w.state)!;
    assert.deepEqual([shield.forecast.lostIn, issue!.forecast.lostIn], [null, null]);
    const rich = choices(draw(w));
    assert.match(rich.shield!, /tone-good">Dayanıyorsun/);
    assert.match(rich.issue!, /tone-good">Dayanıyorsun/);
    assert.match(rich.issue!, /Kurucu payın/);
    setWorth(w.state, w.me, w.me.netWorth);
    w.me.cash = 0;
    w.me.today.profit = 0;
    const { shield: poor, attack } = siegeOutlook(w.state)!;
    assert.ok(poor.forecast.lostIn !== null && attack.forecast.lostIn !== null);
    const broke = choices(draw(w));
    assert.match(broke.shield!, /tone-bad">Yetmiyor/);
    assert.match(broke.attack!, /tone-bad">Yetişmiyor/);
  });

  test('yetişen saldırı günü ve o günkü riski söylüyor', () => {
    w.me.cash += 200_000_000;
    const { takenIn } = siegeOutlook(w.state)!.attack.forecast;
    const { attack } = choices(draw(w));
    assert.match(attack!, new RegExp(`≈${takenIn} günde senin`));
    assert.match(attack!, /o gün payı/i);
  });

  test('açık talimat işaretli ve kapatılabiliyor', () => {
    assert.ok(!/aria-pressed="true"/.test(draw(w)));
    assert.ok(w.engine.dispatch({ type: 'SET_SHIELD', on: true }).ok);
    assert.ok(w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id }).ok);
    const on = choices(draw(w));
    assert.match(on.shield!, /aria-pressed="true".*Dokun, kapat/s);
    assert.match(on.attack!, /aria-pressed="true".*Dokun, iptal et/s);
  });

  test('verilemeyen cevap kapalı ve nedenini yazıyor', () => {
    w.rival.shares[w.rival.id] = 5200;
    const { attack } = choices(draw(w));
    assert.match(attack!, /disabled/);
    assert.match(attack!, /piyasada/i);
    assert.ok(w.engine.dispatch({ type: 'ISSUE_SHARES', count: siegeOutlook(w.state)!.issue!.count }).ok);
    const { issue } = choices(draw(w));
    assert.match(issue!, /disabled/);
    assert.match(issue!, /card-odds/);
  });

  test('"Sonra" çipe indiriyor; %40 uyarısında ve pencerede kendiliğinden dönüyor', () => {
    assert.deepEqual(cards(w), ['siege']);
    minimizeSiegeCard(w.state);
    assert.deepEqual(cards(w), []);
    askSiege(w.state);
    assert.deepEqual(cards(w), ['siege'], 'çip açıyor');
    minimizeSiegeCard(w.state);
    pass(w, SIEGE.warningDays + 5);
    assert.deepEqual(cards(w), []);
    w.state.siege!.warned = true;
    assert.deepEqual(cards(w), ['siege'], 'rakip yaklaştı');
    minimizeSiegeCard(w.state);
    w.state.siege!.over = { day: w.state.time.day, how: 'held' };
    w.state.siege!.openUntil = w.state.time.day + 30;
    const open = draw(w);
    assert.match(open, /savunmasız/);
    assert.deepEqual(Object.keys(choices(open)), ['attack']);
    assert.ok(!/pahalı/.test(open), 'pencerede eski fiyat');
    w.state.time.day += 30;
    assert.deepEqual(cards(w), []);
  });

  test('öbür kartlardan önce geliyor, inince sıra onlarda; panel açıkken çekiliyor', () => {
    w.state.card = { defId: 'inspection', offeredDay: w.state.time.day, deadlineDay: w.state.time.day + 12, amount: 100_000, category: 'dining' };
    assert.deepEqual(cards(w), ['siege']);
    assert.equal(draw(w, { openPanel: 'bourse' }), '');
    minimizeSiegeCard(w.state);
    assert.deepEqual(cards(w), ['card']);
  });

  test('eski kayda dönülünce kuşatma yeniden ilan edilirse kart yine açılıyor', () => {
    const saved = JSON.stringify(w.state);
    minimizeSiegeCard(w.state);
    assert.deepEqual(cards(w), []);
    w.engine.replaceState(JSON.parse(saved));
    const again = { ...w, state: w.engine.getState() };
    assert.deepEqual(cards(again), ['siege']);
  });

  test('büyük yatırım kartı paranın kalkana ayrılı olduğunu söylüyor', () => {
    w.me.workRights = 1;
    w.me.cash += 4_000_000;
    minimizeSiegeCard(w.state);
    askWorks(w.state);
    assert.ok(!/kalkana ayrılı/.test(draw(w, {}, WorksCard)));
    w.me.cash = worksStatus(w.state).cost! * 1.05;
    w.engine.dispatch({ type: 'SET_SHIELD', on: true });
    const html = draw(w, {}, WorksCard);
    assert.match(html, /kalkana ayrılı/);
    assert.ok(!/Nakit yetmiyor/.test(html));
  });

  test('kuşatma yokken kart yok', () => {
    const calm = world();
    askSiege(calm.state);
    assert.equal(draw(calm), '');
  });

  test('hazırlık günlerinde Borsa "talip yok" demiyor', () => {
    const calm = world();
    assert.match(draw(calm, {}, MarketPanel), /talip yok/);
    const html = draw(w, {}, MarketPanel);
    assert.ok(!/talip yok/.test(html));
    assert.match(html, /data-siege-open/);
  });

  test('Borsa kuşatanın hissesini ödenecek fiyattan gösteriyor ve nedenini yazıyor', () => {
    const row = (html: string): string => html.match(new RegExp(`<section[^>]*data-company="${w.rival.id}".*?</section>`, 's'))![0];
    const dear = row(draw(w, {}, MarketPanel));
    assert.match(dear, /data-siege-price/);
    assert.match(dear, /%75 pahalı/);
    w.state.siege!.over = { day: w.state.time.day, how: 'held' };
    w.state.siege!.openUntil = w.state.time.day + 30;
    const plain = row(draw(w, {}, MarketPanel));
    assert.ok(!/data-siege-price/.test(plain));
    const cost = (html: string): string => html.match(/100[^<]*₺[^<]*/)![0];
    assert.notEqual(cost(dear), cost(plain));
  });
});
