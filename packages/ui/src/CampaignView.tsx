import type { ReactElement } from 'react';
import { SCENARIO_BY_ID } from '@capital/content';
import { campaignChapterNumber as chapterNumber, campaignProgress } from '@capital/core';
import type { CampaignChapterStatus, CampaignProgress } from '@capital/core';
import { t } from './i18n';
import { ScenarioCard } from './ScenarioCard';
import { bestStars } from './scenarioBest';

/**
 * Kurulum ekranının kampanyası (Tur 105): beş bölümün haritası, yıldızlar,
 * kilit ve sıradaki senaryo. Senaryo kartı ve ayrıntısı senaryo listesininki;
 * kilitli bölümün senaryoları seçilemiyor, adları görünüyor.
 */

/** Bu cihazdaki kampanyanın durumu: senaryoların en iyi yıldızlarından. */
export function currentCampaign(): CampaignProgress {
  return campaignProgress(bestStars());
}

/** Kilidin cümlesi: önceki bölüm açıksa eksik yıldız, değilse önce onun açılması. */
function lockText(progress: CampaignProgress, chapter: CampaignChapterStatus): string {
  const previous = progress.chapters[chapter.index - 1]!;
  const name = previous.def.name;
  return previous.unlocked
    ? t('hud.campaign.locked', { number: chapterNumber(previous.index), name, need: chapter.need, have: previous.stars })
    : t('hud.campaign.lockedChain', { number: chapterNumber(previous.index), name });
}

export function CampaignView({
  progress,
  selectedId,
  onSelect,
}: {
  progress: CampaignProgress;
  selectedId: string;
  onSelect: (id: string) => void;
}): ReactElement {
  const won = progress.chapters.reduce((sum, chapter) => sum + chapter.won, 0);
  const total = progress.chapters.reduce((sum, chapter) => sum + chapter.def.scenarios.length, 0);
  return (
    <div className="campaign" data-campaign-stars={`${progress.stars}/${progress.maxStars}`} data-campaign-current={progress.current}>
      <p className="campaign-lead">{t('hud.campaign.lead')}</p>
      <p className="campaign-summary" data-campaign-summary>
        {t('hud.campaign.summary', { stars: progress.stars, max: progress.maxStars, won, total })}
        {progress.complete && <span data-campaign-complete> · {t('hud.campaign.complete')}</span>}
      </p>
      <ol className="campaign-map" aria-label={t('hud.campaign.label')}>
        {progress.chapters.map((chapter) => {
          const current = chapter.def.id === progress.current;
          return (
            <li
              key={chapter.def.id}
              className={`campaign-chapter${chapter.unlocked ? '' : ' locked'}${current ? ' current' : ''}`}
              data-campaign-chapter={chapter.def.id}
              data-unlocked={chapter.unlocked}
              data-stars={chapter.stars}
            >
              <div className="campaign-chapter-head">
                <span className="campaign-chapter-number">{t('hud.campaign.chapter', { number: chapterNumber(chapter.index) })}</span>
                <strong className="campaign-chapter-name">{chapter.def.name}</strong>
                <span className="campaign-chapter-stars" aria-label={t('hud.campaign.starsLabel', { stars: chapter.stars, max: chapter.maxStars })}>
                  ★ {chapter.stars}/{chapter.maxStars}
                </span>
              </div>
              <p className="campaign-chapter-blurb">{chapter.def.blurb}</p>
              {chapter.unlocked ? (
                <ul className="scenario-list" role="radiogroup" aria-label={chapter.def.name}>
                  {chapter.def.scenarios.map((id) => {
                    const def = SCENARIO_BY_ID[id]!;
                    const next = id === progress.next;
                    return (
                      <li key={id} {...(next ? { 'data-campaign-next': '' } : {})}>
                        <ScenarioCard def={def} selected={id === selectedId} onSelect={onSelect} {...(next ? { note: t('hud.campaign.next') } : {})} />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <>
                  <p className="campaign-lock" data-campaign-lock>
                    {lockText(progress, chapter)}
                  </p>
                  <p className="campaign-locked-titles muted">{chapter.def.scenarios.map((id) => SCENARIO_BY_ID[id]!.title).join(' · ')}</p>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
