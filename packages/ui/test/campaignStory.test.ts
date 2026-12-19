import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { CAMPAIGN_CHAPTERS, CAMPAIGN_CHAPTER_STORIES, CAMPAIGN_STORIES, CAMPAIGN_STORY_BY_ID, NPC_PROFILES, SCENARIO_BY_ID } from '@capital/content';
import { createScenarioGame } from '@capital/core';
import { BriefLegacy, BriefStory, campaignBridge, storyOutro } from '../src/CampaignStory';

const brief = (id: string, stars: Record<string, number>) => renderToStaticMarkup(createElement(BriefStory, { id, stars }));
const stemOf = (name: string) => name.split(' ')[0]!;
const STEMS = NPC_PROFILES.map((profile) => stemOf(profile.name));
/** Metnin adını andığı rakipler (adın ilk sözcüğü). */
const named = (text: string) => STEMS.filter((stem) => new RegExp(`(^|[^\\p{L}])${stem}(?!\\p{L})`, 'u').test(text));
const story = (id: string) => CAMPAIGN_STORY_BY_ID[id]!;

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
    assert.equal(storyOutro('rescue', true), 'Şirket kurtuldu; yönetim kurulu anahtarları sende bırakıyor.');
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
    const rivalsOf = new Map<string, Set<string>>();
    for (const id of CAMPAIGN_CHAPTERS.flatMap((chapter) => [...chapter.scenarios] as string[])) {
      const state = createScenarioGame(id, { companyName: 'Kampanya AŞ' });
      const names = Object.values(state.companies)
        .filter((company) => !company.isPlayer)
        .map((company) => stemOf(company.name));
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
  });

  test('açılışın iddiaları senaryonun başlangıcından (Cursor #138)', () => {
    // Kentsel dönüşüm: arsa kıt (az ve pahalı), bitmiş değil; brif de böyle diyor.
    assert.match(SCENARIO_BY_ID.renewal!.brief, /boş arsa az ve pahalı/);
    assert.match(story('renewal').opening, /boş arsa az ve pahalı/);
    // Zincir ustası: elektroniğin rafı olarak anılan rakiplerin elektronik mağazası var.
    const chain = createScenarioGame('chain', { companyName: 'Kampanya AŞ' });
    const sellers = new Set(
      Object.values(chain.buildings)
        .filter((building) => building.defId === 'electronics_store' && !chain.companies[building.companyId]?.isPlayer)
        .map((building) => stemOf(chain.companies[building.companyId]!.name)),
    );
    const shelves = named(story('chain').opening.split(/[.:]/).find((sentence) => /Elektroni/.test(sentence)) ?? '');
    assert.ok(shelves.length > 0 && shelves.every((stem) => sellers.has(stem)), `${shelves.join(', ')} / ${[...sellers].join(', ')}`);
    // Yaz ve fuar: başlangıçta rakibin oteli yok; anlatı rakibin otelini varsaymıyor, açabileceğini söylüyor.
    for (const id of ['summer', 'fair']) {
      const state = createScenarioGame(id, { companyName: 'Kampanya AŞ' });
      const rivalHotels = Object.values(state.buildings).filter(
        (building) => /hotel/.test(building.defId) && !state.companies[building.companyId]?.isPlayer,
      ).length;
      assert.equal(rivalHotels, 0, id);
      assert.match(story(id).opening, /otel açabilir/, id);
    }
  });

  test('kaybedince kapanış kaybın nedenini varsaymıyor (Cursor #138)', () => {
    // Holding bir şehrin kaybıyla da (kurucu şehir dahil) kaybediliyor.
    assert.ok(!/kurucu şehir/.test(story('holding').lost), story('holding').lost);
    // Konsorsiyuma karşı süre dolunca da kaybediliyor: devralınma varsayılmıyor.
    assert.ok(!/aldı|ganimet/.test(story('consortium').lost), story('consortium').lost);
    // Kentsel dönüşüm dönüşüm projesiyle ama birim eksik de kaybediliyor.
    assert.ok(!/başkasının/.test(story('renewal').lost), story('renewal').lost);
    // Fetihte Firuze devralınmış, zincirde zincir kurulmuş olabilir.
    assert.ok(!/Firuze/.test(story('conquest').lost), story('conquest').lost);
    assert.ok(!/yarım/.test(story('chain').lost), story('chain').lost);
    // İkinci tur (Cursor #138): zincir kurulup çipin maliyeti piyasanın altına inmiş, sponsorun ikinci
    // projesi sıranın düştüğü gün alınmış olabilir; kahve yolu fark daraldıktan sonra da kazanılıyor.
    assert.ok(!/piyasa/.test(story('chain').lost), story('chain').lost);
    assert.ok(!/adını/.test(story('sponsor').lost), story('sponsor').lost);
    assert.ok(!/fark/.test(story('coffee').won), story('coffee').won);
    // Üçüncü tur (Cursor #138): Mahalle klinikleri hastanesiz başlıyor, yalnız klinikle de kazanılıyor;
    // kriz son günden önce devralınarak da kaybediliyor (sıra hiç ölçülmeden).
    assert.ok(!/hastane/.test(story('clinics').won), story('clinics').won);
    assert.ok(!/[Zz]irve|başkası/.test(story('crisis').lost), story('crisis').lost);
    // Kriz son günden önce devralınarak da kaybediliyor: kapanış krizin bittiğini varsaymıyor.
    assert.ok(!/sonu|bitt|bitince/.test(story('crisis').lost), story('crisis').lost);
    // Kaybın kapanışı yalnız hedefin tutmadığını söylüyor (fetihte şehrin direnişi, dönüşümde kıt arsa kalıcı).
    for (const entry of CAMPAIGN_STORIES) {
      if (entry.id === 'conquest') continue;
      assert.match(entry.lost, /bu kez|bu yaz/, entry.id);
    }
  });

  test('taşınan miras (Tur 107): teklif kaynağı, yıldızı, payı ve bedelini söylüyor; alınınca düğme yok', () => {
    const legacy = { from: 'rescue', stars: 2, cash: 500_000, rivalId: 'npc_x' };
    const offered = renderToStaticMarkup(createElement(BriefLegacy, { legacy, rivalName: 'Nova Holding', onClaim: () => {} }));
    assert.match(offered, /data-scenario-legacy="offered"/);
    assert.match(offered, new RegExp(`Önceki senaryo: ${SCENARIO_BY_ID.rescue!.title} · ★★☆ \\(2/3\\)`));
    assert.match(offered, /Nova Holding seni tanıyor ve husumetli başlıyor/);
    assert.match(offered, /Almazsan koşu mirassız başlar/);
    assert.match(offered, /<button type="button" data-legacy-claim="true">Mirası al \(\+[^)]+\)<\/button>/);
    const claimed = renderToStaticMarkup(
      createElement(BriefLegacy, { legacy: { ...legacy, claimed: true }, rivalName: 'Nova Holding', onClaim: () => {} }),
    );
    assert.match(claimed, /data-scenario-legacy="claimed"/);
    assert.match(claimed, /Miras alındı: kasaya .+ girdi; Nova Holding husumetli başlıyor\./);
    assert.equal(claimed.includes('data-legacy-claim'), false);
  });
});
