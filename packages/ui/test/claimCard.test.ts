import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { CLAIM } from '@capital/content';
import { formatMoney, runFacts, victoryNetWorth } from '@capital/core';
import { runGoalTick } from '../../core/src/systems/goals';
import { runClaimTick } from '../../core/src/systems/claim';
import { besieged, setWorth, world } from '../../core/test/siegeWorld';
import type { World } from '../../core/test/siegeWorld';
import { mergeRun } from '../src/career';
import { careerRunResult } from '../src/careerFormat';
import { cityCardFacts } from '../src/cardFacts';
import { GoalsPanel, VictoryScreen } from '../src/GoalsPanel';
import { GameContext } from '../src/useGame';
import type { GameContextValue } from '../src/useGame';

const draw = ({ engine }: World, part: unknown = GoalsPanel): string => {
  const value = { engine, view: { lens: 'none', selectedTileId: null, ghostDefId: null, openPanel: 'goals' }, setView: () => {}, run: () => true, toast: () => {} } as unknown as GameContextValue;
  return renderToStaticMarkup(createElement(GameContext.Provider, { value }, createElement(part as () => null)));
};
const card = (html: string): string | undefined => html.match(/<(?:div|section)[^>]*data-claim="[\s\S]*?<\/(?:div|section)>/)?.[0];
const met = (html: string): Record<string, string> => Object.fromEntries([...html.matchAll(/data-claim-need="(\w+)" data-met="(\w+)"/g)].map((match) => [match[1]!, match[2]!]));
const setShare = ({ state, me }: World, share: number): void => setWorth(state, me, share * victoryNetWorth(state));

describe('erken zaferin kartı (Tur 137)', () => {
  let w: World;
  beforeEach(() => {
    w = world(CLAIM.at * 1.02);
    setWorth(w.state, w.rival, w.me.netWorth * 0.4);
  });

  test('metinlerin söylediği sayılar', () => assert.deepEqual({ ...CLAIM }, { at: 0.5, lead: 1.5 }));

  test('hak yokken koşullar tek tek; hedefin üçte birinden önce hiç yok', () => {
    setShare(w, 0.3);
    assert.equal(card(draw(w)), undefined, 'erken: oyuncunun derdi başka');
    setShare(w, 0.4);
    setWorth(w.state, w.rival, w.me.netWorth / 1.37);
    let html = draw(w);
    assert.deepEqual(met(html), { half: 'no', lead: 'no', threat: 'yes' });
    assert.ok(card(html)!.includes(w.rival.name));
    assert.match(card(html)!, /1,3 katı/, 'oran aşağı yuvarlanıyor');
    assert.ok(!/data-claim-go/.test(html));
    // Karşılanan koşul işaretli, sıra değişmiyor.
    setShare(w, 0.55);
    setWorth(w.state, w.rival, w.me.netWorth / 1.499);
    html = draw(w);
    assert.deepEqual(met(html), { half: 'yes', lead: 'no', threat: 'yes' });
    assert.match(card(html)!, /1,4 katı/);
    assert.ok(html.indexOf('data-claim="wait"') > html.indexOf('data-goal="tycoon"'), 'koşullar zafer basamağında');
  });

  test('para aşağı yuvarlanıyor; üçü de tamamken hakkın gün sonunda geleceği yazıyor (inceleme)', () => {
    setShare(w, 0.49996);
    let html = draw(w);
    assert.equal(met(html).half, 'no');
    const half = formatMoney(victoryNetWorth(w.state) * CLAIM.at);
    assert.equal(card(html)!.split(half).length - 1, 1, 'eksik koşul dolu görünüyor');
    assert.ok(!/gün bitince/.test(card(html)!));
    setShare(w, 0.55);
    html = draw(w);
    assert.deepEqual(met(html), { half: 'yes', lead: 'yes', threat: 'yes' });
    assert.match(card(html)!, /gün bitince/);
  });

  test('ikinci şehirde kasadan gelen paranın sayılmadığı yazıyor (inceleme)', () => {
    setShare(w, 0.4);
    assert.ok(!/kasasından/.test(card(draw(w))!));
    w.state.importedCapital = 5_000_000;
    setShare(w, 0.45);
    assert.match(card(draw(w))!, /kasasından/);
  });

  test('birinci sırayı kaybeden: düğme kapalı, önündekinin adı; tam değere varmışsa kalan para yazmıyor (inceleme)', () => {
    runClaimTick(w.state);
    setWorth(w.state, w.rival, w.me.netWorth * 1.1);
    let html = draw(w);
    assert.match(html, /data-claim="held"/);
    assert.match(html, /<button[^>]*data-claim-go[^>]*disabled/);
    assert.match(card(html)!, new RegExp(`${w.rival.name}[^<]*önünde`));
    assert.match(card(html)!, /Tam hedefe/);
    setShare(w, 1.05);
    setWorth(w.state, w.rival, w.me.netWorth * 1.1);
    html = draw(w);
    assert.ok(!/Tam hedefe/.test(card(html)!), card(html));
  });

  test('kuşatma sürerken üçüncü koşul açık kalıyor ve nedenini söylüyor', () => {
    const under = besieged(0.45);
    assert.equal(met(draw(under)).threat, 'no');
    assert.match(card(draw(under))!, /kuşatma/i);
  });

  test('hak gelince panelin başında düğmesiyle; saldırı sürerken düğme kapalı', () => {
    runClaimTick(w.state);
    let html = draw(w);
    assert.match(html, /data-claim="open"/);
    assert.ok(html.indexOf('data-claim="open"') < html.indexOf('data-goal='), 'panelin başında değil');
    assert.match(html, /<button[^>]*data-claim-go(?![^>]*disabled)[^>]*>Zaferi ilan et</);
    assert.ok(card(html)!.includes(formatMoney(victoryNetWorth(w.state) * (1 - CLAIM.at * 1.02))), 'tam hedefe kalan');
    w.state.consortium = { leaderId: w.rival.id, memberIds: [w.rival.id], formedDay: w.state.time.day } as never;
    html = draw(w);
    assert.match(html, /data-claim="held"/);
    assert.match(html, /<button[^>]*data-claim-go[^>]*disabled/);
    assert.match(card(html)!, /saldırı bitince/);
  });

  test('ligde hiç yok', () => {
    w.state.league = { weekId: '2026-W52', endDay: 400, curve: [], log: [] } as never;
    assert.equal(card(draw(w)), undefined);
  });

  test('ilandan sonra: ekranın başlığı ve notu, kart, kariyer satırı; tam hedefte eskisi gibi', () => {
    runClaimTick(w.state);
    assert.ok(w.engine.dispatch({ type: 'DECLARE_VICTORY' }).ok);
    const screen = draw(w, VictoryScreen);
    assert.match(screen, /<h2>Erken zafer<\/h2>/);
    assert.ok(screen.includes(formatMoney(victoryNetWorth(w.state) * (1 - CLAIM.at * 1.02))));
    assert.match(cityCardFacts(w.state).outcome, /Erken zafer/);
    const panel = draw(w);
    assert.match(card(panel)!, new RegExp(`${w.state.time.day}\\. gün`));
    assert.ok(!/data-claim-go/.test(panel));

    const early = mergeRun(undefined, runFacts(w.state), '2026-12-27T00:00:00Z');
    const declaredDay = w.state.time.day;
    assert.equal(careerRunResult(early), `Erken zafer · ${declaredDay}. gün`);
    w.state.time.day += 50;
    setShare(w, 1.02);
    runGoalTick(w.state);
    assert.match(draw(w, VictoryScreen), /<h2>Şehrin sahibi<\/h2>/);
    assert.equal(card(draw(w)), undefined, 'tam zaferden sonra kart kalmıyor');
    const full = mergeRun(early, runFacts(w.state), '2026-12-28T00:00:00Z');
    assert.deepEqual(full.wins.map((win) => win.day), [declaredDay + 50], 'bir şehir kariyerde iki kez kazanıldı');
    assert.equal(careerRunResult(full), `Zafer · ${declaredDay + 50}. gün`);
    // İlan gününden kalma eski kayda dönmek tam zaferi geri almıyor (inceleme).
    const back = mergeRun(full, { ...early }, '2026-12-29T00:00:00Z');
    assert.deepEqual(back.wins, full.wins);
    // İki şehir: tam zafer erken zaferden geç olsa da koşunun sonucu o.
    const both = { ...full, wins: [{ day: 90, citySize: 'large' as const, declared: true as const }, ...full.wins] };
    assert.equal(careerRunResult(both), `Zafer · ${declaredDay + 50}. gün`);
  });
});
