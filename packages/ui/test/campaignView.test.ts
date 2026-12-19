import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { SCENARIOS } from '@capital/content';
import { GameEngine, campaignProgress, createScenarioGame } from '@capital/core';
import { CampaignView, currentCampaign } from '../src/CampaignView';
import { StoryFinale } from '../src/CampaignStory';
import { recordScenarioResult, scenarioRunKey } from '../src/scenarioBest';
import { isCampaignRun, markCampaignRun } from '../src/campaignRuns';

const chapters = (html: string) =>
  [...html.matchAll(/data-campaign-chapter="([a-z]+)" data-unlocked="(true|false)" data-stars="(\d+)"/g)].map((m) => `${m[1]}:${m[2]}:${m[3]}`);

/** Kurulum ekranının kampanyası (Tur 105): bölüm haritası, kilit, sıradaki senaryo. */
describe('kampanya ekranı', () => {
  test('üç yıldızla ikinci bölüm açık; kilitli bölümde kart yok, adlar ve kilidin cümlesi var; sıradaki işaretli', () => {
    const progress = campaignProgress({ rescue: 3 });
    const html = renderToStaticMarkup(createElement(CampaignView, { progress, selectedId: 'crisis', onSelect: () => {} }));
    assert.deepEqual(chapters(html), ['turnaround:true:3', 'rivalry:true:0', 'city:false:0', 'trade:false:0', 'health:false:0', 'finale:false:0']);
    assert.match(html, /data-campaign-stars="3\/51"/);
    assert.match(html, /data-campaign-current="rivalry"/);
    // Açık iki bölümün altı kartı; kilitli üç bölümün hiçbiri seçilemiyor.
    assert.equal((html.match(/data-scenario="/g) ?? []).length, 6);
    assert.equal(html.includes('data-scenario="sponsor"'), false);
    assert.match(html, /Kilitli: Bölüm II \(Zincir ve rekabet\) içinde 3 yıldız gerekiyor; şimdi 0\./);
    assert.match(html, /Kilitli: önce Bölüm III \(Şehrin yapısı\) açılmalı\./);
    assert.match(html, /Şehrin sponsoru · Kentsel dönüşüm · Karanlık kış/);
    // Sıradaki kurtarmadan sonraki ilk kazanılmamış: kriz; kartında not.
    assert.match(html, /<li data-campaign-next=""><button[^>]*data-scenario="crisis"[\s\S]*?Sıradaki/);
    assert.match(html, /3\/51 yıldız · 1\/17 senaryo kazanıldı/);
  });

  test('kampanya tam: özetin işareti, bütün bölümler açık; bir senaryo eksikse işaret yok (Tur 109)', () => {
    const allOne = Object.fromEntries(SCENARIOS.map((def) => [def.id, 1]));
    const render = (stars: Record<string, number>) =>
      renderToStaticMarkup(createElement(CampaignView, { progress: campaignProgress(stars), selectedId: 'rescue', onSelect: () => {} }));
    const done = render(allOne);
    assert.match(done, /17\/51 yıldız · 17\/17 senaryo kazanıldı<span data-campaign-complete="true"> · kampanya tamam<\/span>/);
    assert.ok(chapters(done).every((chapter) => chapter.includes(':true:')), chapters(done).join(' '));
    assert.equal(done.includes('data-campaign-lock'), false);
    const missing = render({ ...allOne, finale: 0 });
    assert.equal(missing.includes('data-campaign-complete'), false);
    assert.match(missing, /16\/17 senaryo kazanıldı/);
  });

  test('kampanyanın son cümlesi (Tur 108): sonuç ekranının finali', () => {
    const html = renderToStaticMarkup(createElement(StoryFinale));
    assert.equal(html, '<p class="scenario-story-outro" data-story-finale="true">Batmak üzere olan bir şirketten üç şehirlik bir holdinge: kampanya bitti, hikâye senin.</p>');
  });

  test('ilerleme senaryo kaydından: kazanılan senaryo kampanyada sayılıyor', () => {
    assert.equal(currentCampaign().chapters[1]!.unlocked, false);
    const key = scenarioRunKey({ createdAtIso: '2026-12-18T10:00:00.000Z', finishedDay: 350, outcome: 'won', score: 1.5 });
    recordScenarioResult('crisis', key, 3, 1.5);
    const progress = currentCampaign();
    assert.equal(progress.chapters[0]!.stars, 3);
    assert.equal(progress.chapters[1]!.unlocked, true);
    assert.equal(progress.next, 'rescue');
  });

  test('kampanyanın işareti koşuda: yalnız işaretlenen koşu (Cursor #137)', () => {
    const run = createScenarioGame('rescue', { companyName: 'Kampanya AŞ' });
    markCampaignRun(run);
    assert.equal(isCampaignRun(run), true);
    // Listeden kurulmuş başka bir koşu (kayıttan açılan) kampanyanın değil.
    const other = structuredClone(run);
    other.meta.createdAtIso = '2000-01-01T00:00:00.000Z';
    assert.equal(isCampaignRun(other), false);
    assert.equal(isCampaignRun(null), false);
  });

  test('holding: kurucu şehre geçince de koşu kampanyanın (Cursor #137)', () => {
    const engine = new GameEngine(createScenarioGame('holding', { companyName: 'Kampanya AŞ' }));
    assert.ok(engine.dispatch({ type: 'DISMISS_SCENARIO', screen: 'brief' }).ok);
    const second = engine.getState();
    markCampaignRun(second);
    assert.ok(engine.dispatch({ type: 'SWITCH_CITY', index: 0 }).ok);
    const founding = engine.getState();
    // Senaryo ikinci şehirde başlıyor; kurucu şehrin kuruluş anı başka.
    assert.notEqual(founding.meta.createdAtIso, second.meta.createdAtIso);
    assert.equal(founding.scenario?.id, 'holding');
    assert.equal(isCampaignRun(founding), true);
  });
});
