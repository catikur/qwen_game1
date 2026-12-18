import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIO_BY_ID } from '@capital/content';
import type { ScenarioState } from '@capital/core';
import { scenarioResultText, scenarioToLaunch } from '../src/ScenarioScreens';

/** Senaryo sonucunun cümlesi (Tur 60): süre dolunca eksik kalan koşul. */
function lost(id: string, score: number): string {
  const run: ScenarioState = { id, startDay: 250, endDay: 610, finishedDay: 610, outcome: 'lost', lostReason: 'time', score };
  return scenarioResultText(SCENARIO_BY_ID[id]!, run);
}

describe('senaryo sonucu (Tur 60)', () => {
  test('dönüşüm: birim yetip dönüşüm projesi eksikse sonuç eksik koşulu söylüyor (Codex #90)', () => {
    const met = lost('renewal', 1.05);
    assert.match(met, /dönüşüm projesi/);
    assert.ok(!/%105/.test(met), met);
    assert.match(lost('renewal', 0.6), /dolu birim hedefin %60 kadarında kaldı/);
  });

  test('nakliye: mağaza yetip rakip eksikse rakibi söylüyor', () => {
    assert.match(lost('haulage', 1.2), /2 ayrı rakibin/);
    assert.match(lost('haulage', 0.5), /%50/);
  });
});

describe('senaryo sonucu: geceleme (Tur 94)', () => {
  test('süre dolunca gecelemenin hedefe payı', () => {
    assert.match(lost('summer', 0.62), /otellerinin gecelemesi hedefin %62 kadarında kaldı/);
    assert.match(lost('fair', 0.9), /%90/);
  });
});

describe('senaryo sonucu: hasta (Tur 103)', () => {
  test('süre dolunca bakılan hastanın hedefe payı', () => {
    assert.match(lost('outbreak', 0.62), /klinik ve hastanelerin hedefin %62 kadarına baktı/);
    assert.match(lost('clinics', 0.9), /%90/);
  });
});

describe('sonuç ekranından kurulan senaryo (Tur 105, Codex #137)', () => {
  test('"baştan oyna" kayda gömülü tanımı, kampanyanın "Sıradaki"si başka senaryonun kimliğini kuruyor', () => {
    // Kayda gömülü tanım (paket ya da taslak) hazırınkiyle aynı nesne olmayabilir.
    const embedded = { ...SCENARIO_BY_ID['crisis']!, days: 90 };
    assert.equal(scenarioToLaunch(embedded, 'crisis'), embedded);
    // Eski işleyici `scenarioDefOf(state) ?? id`: tanım hep vardı, sıradaki yok sayılıyordu.
    assert.equal(scenarioToLaunch(embedded, 'consortium'), 'consortium');
    assert.equal(scenarioToLaunch(undefined, 'rescue'), 'rescue');
  });
});
