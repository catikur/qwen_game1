import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { CAMPAIGN_CHAPTERS, CAMPAIGN_CHAPTER_STORIES, CAMPAIGN_STORIES, CAMPAIGN_STORY_BY_ID, NPC_PROFILES } from '@capital/content';
import { createScenarioGame } from '@capital/core';
import { BriefStory, campaignBridge, storyOutro } from '../src/CampaignStory';

const brief = (id: string, stars: Record<string, number>) => renderToStaticMarkup(createElement(BriefStory, { id, stars }));

/** Kampanyanın hikâyesi (Tur 106): köprü cümlesi, açılış, kapanış. */
describe('kampanyanın hikâyesi', () => {
  test('köprü: önceki senaryonun en iyi yıldızına göre; ilk senaryoda ve kampanya dışında yok', () => {
    assert.equal(campaignBridge({}, 'rescue'), null);
    assert.equal(campaignBridge({ rescue: 3 }, 'nope'), null);
    assert.deepEqual(campaignBridge({ rescue: 2 }, 'crisis'), { previous: 'rescue', kind: 'won' });
    assert.deepEqual(campaignBridge({ rescue: 3 }, 'crisis'), { previous: 'rescue', kind: 'gold' });
    assert.deepEqual(campaignBridge({}, 'crisis'), { previous: 'rescue', kind: 'missed' });
    // Bölüm sınırında önceki bölümün sonuncusu.
    assert.deepEqual(campaignBridge({ consortium: 1 }, 'chain'), { previous: 'consortium', kind: 'won' });
    assert.deepEqual(campaignBridge({ conquest: 3 }, 'sponsor'), { previous: 'conquest', kind: 'gold' });
    // Bozuk kayıt sınırda: beş yıldız üç, eksi sıfır, kesir aşağı.
    assert.equal(campaignBridge({ rescue: 5 }, 'crisis')?.kind, 'gold');
    assert.equal(campaignBridge({ rescue: -1 }, 'crisis')?.kind, 'missed');
    assert.equal(campaignBridge({ rescue: 2.7 }, 'crisis')?.kind, 'won');
  });

  test('açılış: bölümün girişi yalnız bölümün ilk senaryosunda, köprü, anlatı', () => {
    const rescue = brief('rescue', {});
    assert.match(rescue, /data-scenario-story="rescue"/);
    assert.match(rescue, /data-story-prologue="turnaround"/);
    assert.match(rescue, /Bölüm I · Kurtarma ve kriz\./);
    assert.equal(rescue.includes('data-story-bridge'), false);
    assert.match(rescue, /data-story-opening="true">Yönetim kurulu anahtarları sana verdi/);

    const crisis = brief('crisis', { rescue: 2 });
    assert.equal(crisis.includes('data-story-prologue'), false);
    assert.match(crisis, /data-story-bridge="won">Kurtarma kazanıldı/);
    assert.match(crisis, /Nova ile Meridyen/);

    const chain = brief('chain', { consortium: 3 });
    assert.match(chain, /data-story-prologue="rivalry"/);
    assert.match(chain, /Bölüm II · Zincir ve rekabet\./);
    assert.match(chain, /data-story-bridge="gold"/);
    assert.match(brief('chain', {}), /data-story-bridge="missed"/);

    assert.equal(brief('nope', {}), '');
  });

  test('kapanış: kazanınca ve kaybedince ayrı; kampanya dışında yok', () => {
    assert.equal(storyOutro('rescue', true), 'Şirket kurtuldu; Nova Holding baskını şimdilik erteledi.');
    assert.match(storyOutro('rescue', false) ?? '', /bir şans daha/);
    assert.equal(storyOutro('nope', true), undefined);
  });

  test('her bölümün girişi, her senaryonun üç metni var; kampanya dışında hikâye yok', () => {
    const scenarios = CAMPAIGN_CHAPTERS.flatMap((chapter) => [...chapter.scenarios] as string[]);
    assert.deepEqual(CAMPAIGN_STORIES.map((story) => story.id).sort(), [...scenarios].sort());
    assert.deepEqual(
      CAMPAIGN_CHAPTER_STORIES.map((story) => story.id),
      CAMPAIGN_CHAPTERS.map((chapter) => chapter.id),
    );
    for (const story of CAMPAIGN_STORIES) {
      for (const text of [story.opening, story.won, story.lost]) assert.ok(text.trim().length > 20, `${story.id}: ${text}`);
    }
    for (const story of CAMPAIGN_CHAPTER_STORIES) assert.ok(story.prologue.trim().length > 40, story.id);
  });

  test('anlatının adını andığı rakip o senaryonun şehrinde var', () => {
    const stems = NPC_PROFILES.map((profile) => profile.name.split(' ')[0]!);
    const named = (text: string) => stems.filter((stem) => new RegExp(`(^|[^\\p{L}])${stem}(?!\\p{L})`, 'u').test(text));
    const rivalsOf = new Map<string, Set<string>>();
    for (const id of CAMPAIGN_CHAPTERS.flatMap((chapter) => [...chapter.scenarios] as string[])) {
      const state = createScenarioGame(id, { companyName: 'Kampanya AŞ' });
      const names = Object.values(state.companies)
        .filter((company) => !company.isPlayer)
        .map((company) => company.name.split(' ')[0]!);
      rivalsOf.set(id, new Set(names));
    }
    let checked = 0;
    for (const story of CAMPAIGN_STORIES) {
      const rivals = rivalsOf.get(story.id)!;
      for (const stem of named(`${story.opening} ${story.won} ${story.lost}`)) {
        assert.ok(rivals.has(stem), `${story.id}: ${stem} yok (${[...rivals].join(', ')})`);
        checked += 1;
      }
    }
    // Bölümün girişindeki rakip bölümün senaryolarından birinde.
    for (const chapter of CAMPAIGN_CHAPTERS) {
      const prologue = CAMPAIGN_CHAPTER_STORIES.find((story) => story.id === chapter.id)!.prologue;
      for (const stem of named(prologue)) {
        assert.ok(chapter.scenarios.some((id) => rivalsOf.get(id)!.has(stem)), `${chapter.id}: ${stem}`);
        checked += 1;
      }
    }
    assert.ok(checked >= 20, `${checked}`);
    assert.ok(CAMPAIGN_STORY_BY_ID.fair);
  });
});
