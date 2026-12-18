import type { ReactElement } from 'react';
import { CAMPAIGN_CHAPTERS, CAMPAIGN_CHAPTER_STORY_BY_ID, CAMPAIGN_STORY_BY_ID, SCENARIO_BY_ID, campaignChapterOf } from '@capital/content';
import type { CampaignChapterDef } from '@capital/content';
import { CAMPAIGN_MAX_STARS, campaignChapterNumber } from '@capital/core';
import { t } from './i18n';
import type { MessageKey } from './i18n';
import './i18n/playTr';

/**
 * Kampanyanın hikâyesi senaryo pencerelerinde (Tur 106). Yalnız kampanyadan
 * kurulan koşuda; metinler `@capital/content`'in hikâye modülünde, oyun
 * ekranıyla iniyor.
 */

export type CampaignBridgeKind = 'gold' | 'won' | 'missed';

export interface CampaignBridge {
  /** Kampanyanın sırasında önceki senaryo. */
  previous: string;
  /** Önceki senaryonun cihazdaki en iyi sonucu: üç yıldız, kazanılmış, kazanılmamış. */
  kind: CampaignBridgeKind;
}

const BRIDGE_KEYS: Record<CampaignBridgeKind, MessageKey> = {
  gold: 'hud.story.bridgeGold',
  won: 'hud.story.bridgeWon',
  missed: 'hud.story.bridgeMissed',
};

/**
 * Önceki senaryonun sonucuna göre değişen cümlenin dayanağı: kampanyanın
 * sırasında bir önceki senaryo (bölüm sınırında önceki bölümün sonuncusu)
 * ve en iyi yıldızı. Kampanyanın ilk senaryosunda ve kampanyada olmayan
 * senaryoda yok.
 */
export function campaignBridge(stars: Readonly<Record<string, number>>, id: string): CampaignBridge | null {
  const order = CAMPAIGN_CHAPTERS.flatMap((chapter) => [...chapter.scenarios] as string[]);
  const at = order.indexOf(id);
  if (at <= 0) return null;
  const previous = order[at - 1]!;
  const best = Math.max(0, Math.min(CAMPAIGN_MAX_STARS, Math.floor(stars[previous] ?? 0)));
  return { previous, kind: best >= CAMPAIGN_MAX_STARS ? 'gold' : best > 0 ? 'won' : 'missed' };
}

/** Kazanılan ya da kaybedilen senaryonun kapanış cümlesi (sonuç ekranı). */
export function storyOutro(id: string, won: boolean): string | undefined {
  const story = CAMPAIGN_STORY_BY_ID[id];
  return story ? (won ? story.won : story.lost) : undefined;
}

/** Kampanyanın son cümlesi: son bölüm de tamamlanınca sonuç ekranında. */
export function StoryFinale(): ReactElement {
  return (
    <p className="scenario-story-outro" data-story-finale>
      {t('hud.story.finale')}
    </p>
  );
}

/** Bölümün girişi; başında bölümün numarası ve adı. */
export function ChapterPrologue({ chapter }: { chapter: CampaignChapterDef }): ReactElement | null {
  const prologue = CAMPAIGN_CHAPTER_STORY_BY_ID[chapter.id]?.prologue;
  if (!prologue) return null;
  const number = campaignChapterNumber(CAMPAIGN_CHAPTERS.indexOf(chapter));
  return (
    <p className="scenario-story-prologue" data-story-prologue={chapter.id}>
      <span className="scenario-story-chapter">{t('hud.story.chapter', { number, name: chapter.name })}</span> {prologue}
    </p>
  );
}

/**
 * Açılış ekranının hikâyesi: bölümün ilk senaryosunda bölümün girişi, önceki
 * senaryonun sonucuna göre köprü cümlesi, senaryonun anlatısı.
 */
export function BriefStory({ id, stars }: { id: string; stars: Readonly<Record<string, number>> }): ReactElement | null {
  const story = CAMPAIGN_STORY_BY_ID[id];
  const chapter = campaignChapterOf(id);
  if (!story || !chapter) return null;
  const bridge = campaignBridge(stars, id);
  const previous = bridge ? SCENARIO_BY_ID[bridge.previous] : undefined;
  return (
    <div className="scenario-story" data-scenario-story={id} role="group" aria-label={t('hud.story.label')}>
      {chapter.scenarios[0] === id && <ChapterPrologue chapter={chapter} />}
      {bridge && previous && <p data-story-bridge={bridge.kind}>{t(BRIDGE_KEYS[bridge.kind], { title: previous.title })}</p>}
      <p data-story-opening>{story.opening}</p>
    </div>
  );
}
