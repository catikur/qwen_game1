import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { campaignProgress } from '@capital/core';
import { CampaignView, currentCampaign } from '../src/CampaignView';
import { recordScenarioResult, scenarioRunKey } from '../src/scenarioBest';
import { isCampaignRun, markCampaignRun } from '../src/campaignRuns';

const chapters = (html: string) =>
  [...html.matchAll(/data-campaign-chapter="([a-z]+)" data-unlocked="(true|false)" data-stars="(\d+)"/g)].map((m) => `${m[1]}:${m[2]}:${m[3]}`);

/** Kurulum ekranının kampanyası (Tur 105): bölüm haritası, kilit, sıradaki senaryo. */
describe('kampanya ekranı', () => {
  test('üç yıldızla ikinci bölüm açık; kilitli bölümde kart yok, adlar ve kilidin cümlesi var; sıradaki işaretli', () => {
    const progress = campaignProgress({ rescue: 3 });
    const html = renderToStaticMarkup(createElement(CampaignView, { progress, selectedId: 'crisis', onSelect: () => {} }));
    assert.deepEqual(chapters(html), ['turnaround:true:3', 'rivalry:true:0', 'city:false:0', 'trade:false:0', 'health:false:0']);
    assert.match(html, /data-campaign-stars="3\/48"/);
    assert.match(html, /data-campaign-current="rivalry"/);
    // Açık iki bölümün altı kartı; kilitli üç bölümün hiçbiri seçilemiyor.
    assert.equal((html.match(/data-scenario="/g) ?? []).length, 6);
    assert.equal(html.includes('data-scenario="sponsor"'), false);
    assert.match(html, /Kilitli: Bölüm II \(Zincir ve rekabet\) içinde 3 yıldız gerekiyor; şimdi 0\./);
    assert.match(html, /Kilitli: önce Bölüm III \(Şehrin yapısı\) açılmalı\./);
    assert.match(html, /Şehrin sponsoru · Kentsel dönüşüm · Karanlık kış/);
    // Sıradaki kurtarmadan sonraki ilk kazanılmamış: kriz; kartında not.
    assert.match(html, /<li data-campaign-next=""><button[^>]*data-scenario="crisis"[\s\S]*?Sıradaki/);
    assert.match(html, /3\/48 yıldız · 1\/16 senaryo kazanıldı/);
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

  test('kampanyanın işareti koşuda: yalnız işaretlenen kuruluş anı (Cursor #137)', () => {
    markCampaignRun('2026-12-18T10:00:00.000Z');
    assert.equal(isCampaignRun('2026-12-18T10:00:00.000Z'), true);
    // Listeden kurulmuş başka bir koşu (kayıttan açılan) kampanyanın değil.
    assert.equal(isCampaignRun('2026-12-18T11:00:00.000Z'), false);
    assert.equal(isCampaignRun(undefined), false);
  });
});
