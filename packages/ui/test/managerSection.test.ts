import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { MANAGER_RULES } from '@capital/content';
import { GameEngine, createNewGame, createScenarioGame, getPlayer } from '@capital/core';
import type { BuildManager, GameState, ManagerPreview } from '@capital/core';
import { ManagerDesk, ManagerSection } from '../src/ManagerSection';
import { GameContext } from '../src/useGame';
import type { GameContextValue } from '../src/useGame';

const MANAGER: BuildManager = { sinceDay: 140, on: false, payback: 200, keep: 0.1, built: 0, spent: 0, month: { built: 0, spent: 0 }, recent: [] };

function city(): GameState {
  return new GameEngine(createNewGame({ seed: 7, companyName: 'Panel AŞ' })).getState();
}

const pickOf = (state: GameState, over = {}): ManagerPreview['picks'][number] => ({ tileId: 5, districtId: state.districts[0]!.id, defId: 'restaurant', dailyProfit: 6_000, paybackDays: 153.2, cost: 501_000, fee: 40_000, buyout: false, ...over });

const desk = (over: Partial<Parameters<typeof ManagerDesk>[0]> = {}): string => {
  const state = city();
  getPlayer(state).netWorth = 10_000_000;
  return renderToStaticMarkup(createElement(ManagerDesk, { state, manager: MANAGER, reserve: 1_000_000, preview: { picks: [pickOf(state), pickOf(state, { defId: 'cafe' })], short: false }, onRule: () => {}, onShow: () => {}, ...over }));
};

const section = (state: GameState): string =>
  renderToStaticMarkup(
    createElement(GameContext.Provider, {
      value: { engine: { getState: () => state, subscribe: () => () => {}, getVersion: () => 1 }, view: {}, setView: () => {}, run: () => true } as unknown as GameContextValue,
      children: createElement(ManagerSection),
    }),
  );

describe('inşaat müdürünün bölümü (Tur 134)', () => {
  test('iki kural, seçili olanlar işaretli; kasada kalan tutar ve ücret yazıyor', () => {
    const html = desk();
    const checked = [...html.matchAll(/<button[^>]*aria-checked="true"[^>]*>/g)].map((match) => match[0]);
    assert.equal(checked.length, 2);
    assert.match(checked[0]!, /data-manager-keep="0.1"/);
    assert.match(checked[1]!, /data-manager-payback="200"/);
    assert.equal((html.match(/data-manager-keep=/g) ?? []).length, MANAGER_RULES.keeps.length);
    assert.equal((html.match(/data-manager-payback=/g) ?? []).length, MANAGER_RULES.paybacks.length);
    assert.match(html, /Bugün [^:]*1[^:]*: şirket değerinin/);
    assert.match(html, /bedelinin %10 kadarı/);
    assert.match(html, /data-manager-toggle="off"[^>]*>Müdürü tut</);
  });

  test('kuralın bugün bulduğu: kaç bölge, en kazançlısı ve kaç günde döndüğü', () => {
    const state = city();
    assert.match(desk({ state }), new RegExp(`uyan bölge: 2\\. En kazançlısı Restoran, ${state.districts[0]!.name}: 154 günde döner`));
    assert.match(desk({ preview: { picks: [], short: true } }), /para birikince kurar/);
    assert.match(desk({ preview: { picks: [], short: false } }), /uyan bina yok/);
  });

  test('büyük yatırım, emir ya da ihale için ayrılıyorsa bunu söylüyor', () => {
    assert.match(desk({ reserve: 1_500_000 }), /büyük yatırımın, devralma emrinin ya da ihalenin parasını ayırıyor/);
  });

  test('işbaşındaki müdür: durdur düğmesi, toplam ve haritada açılan son binalar', () => {
    const state = city();
    const html = desk({ state, manager: { ...MANAGER, on: true, built: 12, spent: 4_000_000, recent: [{ day: 160, defId: 'cafe', districtId: state.districts[1]!.id, tileId: 9, cost: 90_000 }] } });
    assert.match(html, /data-manager-toggle="on"[^>]*>Müdürü durdur</);
    assert.match(html, /12 bina kurdu/);
    assert.match(html, new RegExp(`Kafe · ${state.districts[1]!.name}`));
  });

  test('teklif gelmeden kaç bina gerektiği; senaryo sürerken bölüm yok', () => {
    assert.match(section(city()), /30 binaya varınca/);
    const scenario = createScenarioGame('clinics');
    assert.equal(section(scenario), '');
    // Teklif senaryodan önce gelmiş olsa da: kural o sırada değiştirilemiyor.
    getPlayer(scenario).manager = MANAGER;
    assert.equal(section(scenario), '');
  });
});
