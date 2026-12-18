import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { BUILDING_BY_ID } from '@capital/content';
import { createScenarioGame, patientsStatus, untreatedShare } from '@capital/core';
import type { GameState } from '@capital/core';
import { PatientsChecklist } from '../src/ScenarioScreens';

const attr = (html: string, name: string): string | null => new RegExp(`${name}="([^"]*)"`).exec(html)?.[1] ?? null;
const healthOf = (state: GameState) =>
  Object.values(state.buildings).filter((b) => b.companyId === state.playerCompanyId && BUILDING_BY_ID[b.defId]?.category === 'health' && BUILDING_BY_ID[b.defId]?.role === 'outlet');

/** Hasta hedefinin paneli (Tur 103): yer, dünkü hasta, şehrin bakımı, kilitli hastane, salgın. */
describe('hasta hedefinin paneli', () => {
  test('Salgın kapıda: hastane ve klinikler, dünkü hasta, şehrin bakımı, eşiğin altındaki hastane ve gelen salgın', () => {
    const state = createScenarioGame('outbreak', { companyName: 'Şifa AŞ' });
    for (const b of healthOf(state)) b.last.unitsSold = BUILDING_BY_ID[b.defId]!.capacity / 2;
    const html = renderToStaticMarkup(createElement(PatientsChecklist, { state }));
    assert.equal(attr(html, 'data-patients-places'), '2/1', html);
    assert.equal(attr(html, 'data-done'), '1');
    assert.match(html, /2 klinik, 1 hastane: günde 920 hastaya yer/);
    assert.equal(attr(html, 'data-patients-today'), '460');
    assert.match(html, /Dün 460 hasta \(yerin %50 kadarı\)/);
    assert.equal(attr(html, 'data-patients-care'), String(Math.round((1 - untreatedShare(state)) * 100)));
    assert.equal(attr(html, 'data-patients-locked'), '1', 'şirket değeri eşiğin altında');
    assert.equal(attr(html, 'data-patients-epidemic'), 'warning');
    assert.match(html, /Salgın 20 gün sonra: sağlık talebi ×1,5/);
    // Salgın sürerken kalan gün; eşik geçilince kilit satırı kalkıyor.
    state.crisis!.phase = 'active';
    state.time.day = state.crisis!.activeDay;
    state.companies[state.playerCompanyId]!.netWorth = BUILDING_BY_ID.hospital!.unlockNetWorth;
    const active = renderToStaticMarkup(createElement(PatientsChecklist, { state }));
    assert.equal(attr(active, 'data-patients-epidemic'), 'active');
    assert.match(active, /Salgın sürüyor: sağlık talebi ×1,5, 100 gün daha/);
    assert.equal(attr(active, 'data-patients-locked'), null);
  });

  test('yeri olmayan şirket: klinik kur; salgın olmayan krizde salgın satırı yok', () => {
    const state = createScenarioGame('clinics', { companyName: 'Şifa AŞ' });
    for (const b of healthOf(state)) delete state.buildings[b.id];
    state.crisis = { defId: 'rate_shock', phase: 'active', activeDay: state.time.day, endDay: state.time.day + 50 };
    const html = renderToStaticMarkup(createElement(PatientsChecklist, { state }));
    assert.equal(attr(html, 'data-done'), '0');
    assert.match(html, /Henüz klinik ya da hastanen yok/);
    assert.equal(attr(html, 'data-patients-today'), null);
    assert.equal(attr(html, 'data-patients-epidemic'), null);
    assert.equal(patientsStatus(state).beds, 0);
  });
});
