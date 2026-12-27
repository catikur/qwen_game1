import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactElement } from 'react';
import { WORKS_RULES, WORK_BY_ID } from '@capital/content';
import type { WorkId } from '@capital/content';
import { formatMoney, worksForecast, worksStatus } from '@capital/core';
import type { CompanyWork, GameState, WorkOption } from '@capital/core';
import { Chips, minimizeDecisionCard, useDecisionCardOpen } from './DecisionCard';
import type { Chip } from './DecisionCard';
import { minimizeTakeoverCard, useTakeoverCardOpen } from './TakeoverCard';
import { deskBusy } from './cardDesk';
import { confirmTap } from './confirmTap';
import type { Armed } from './confirmTap';
import { t } from './i18n';
import { minimizeSiegeCard, useSiegeCardOpen } from './siegeDesk';
import { useGame, useGameState } from './useGame';
import './i18n/playTr';

/**
 * Büyük yatırımın kartı (Tur 133): üç işten hangisi.
 *
 * Karar kartıyla aynı yerde ve aynı kurallarla: oyunu durdurmuyor, "Sonra" ile
 * gündem çipine iniyor, süresi yok. Hak açılıp para yetince kendiliğinden
 * geliyor; öbür kartlar masadayken bekliyor.
 */

// ------------------------------------------------------------ açık/kapalı

interface Desk {
  /** Küçültülmüş sorular. */
  closed: ReadonlySet<string>;
  /** Oyuncunun çipten ya da şirket panelinden açtığı soru: para yetmese de göster. */
  asked: string | null;
}

let desk: Desk = { closed: new Set(), asked: null };
const listeners = new Set<() => void>();

function setDesk(next: Desk): void {
  desk = next;
  for (const listener of listeners) listener();
}

/** Sorunun anahtarı, oyun kimliğiyle: başka bir kayıtta aynı hak yeniden sorulsun. */
function keyOf(state: GameState): string {
  return `${state.meta.seed}:${state.meta.createdAtIso}:${worksStatus(state).works.length}`;
}

/** Kartı aç (gündem çipi, şirket paneli); masada başka kart varsa o çipine iniyor. */
export function askWorks(state: GameState): void {
  minimizeSiegeCard(state);
  minimizeDecisionCard(state);
  minimizeTakeoverCard(state);
  setDesk({ ...desk, asked: keyOf(state) });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readDesk = (): Desk => desk;

// ------------------------------------------------------------ üç iş

const signed = (amount: number): string => `${amount < 0 ? '−' : '+'}${formatMoney(Math.abs(amount))}`;

function chipsOf({ id, today, horizon }: WorkOption, cost: number): Chip[] {
  const gain: Chip =
    horizon > 0
      ? { text: t('hud.works.horizon', { days: WORKS_RULES.horizonDays, amount: signed(horizon) }), tone: 'good' }
      : { text: t('hud.works.noGain'), tone: 'neutral' };
  // İnşaat şirketi günün defterine dokunmuyor: kazancı kurdukça.
  const daily: Chip =
    id === 'builder'
      ? { text: t('hud.works.sameDay'), tone: 'neutral' }
      : { text: t('hud.works.today', { profit: signed(today) }), tone: today > 0 ? 'good' : 'neutral' };
  return [{ text: `−${formatMoney(cost)}`, tone: 'neutral' }, gain, daily];
}

/** Seçim düğmeleri. Hiçbirinin dönüşü yok: `armed` olan ikinci dokunuşu bekliyor. */
export function WorkChoices({
  options,
  cost,
  affordable,
  shielded = false,
  armed,
  onChoose,
}: {
  options: readonly WorkOption[];
  cost: number;
  affordable: boolean;
  /** Kasada para var ama açık kalkana (Tur 136) ayrılı. */
  shielded?: boolean;
  armed: WorkId | null;
  onChoose: (id: WorkId) => void;
}): ReactElement {
  return (
    // Basılı tutulan Enter tekrar tekrar tıklıyor: onaya geçmesin.
    <div className="card-choices" onKeyDown={(event) => event.repeat && event.preventDefault()}>
      {options.map((option) => {
        const { name, effect } = WORK_BY_ID.get(option.id)!;
        return (
          <button
            key={option.id}
            type="button"
            className={armed === option.id ? 'card-choice armed' : 'card-choice'}
            data-work-choice={option.id}
            data-armed={armed === option.id || undefined}
            disabled={!affordable}
            onClick={() => onChoose(option.id)}
          >
            <span className="card-choice-label">{name}</span>
            <span className="card-choice-flavor">{effect}</span>
            <Chips chips={chipsOf(option, cost)} />
            {!affordable && <span className="card-odds">{t(shielded ? 'hud.works.shielded' : 'hud.takeover.noCash')}</span>}
            {armed === option.id && <span className="card-odds">{t('hud.takeover.confirm')}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function WorksCard(): ReactElement | null {
  const state = useGameState();
  const { run, view } = useGame();
  const { closed, asked } = useSyncExternalStore(subscribe, readDesk, readDesk);
  const [armed, setArmed] = useState<Armed<WorkId> | null>(null);
  const decision = useDecisionCardOpen();
  const siege = useSiegeCardOpen();
  const takeover = useTakeoverCardOpen();
  const { open, cost, affordable, works } = worksStatus(state);
  const key = keyOf(state);
  const hidden = !open || siege || decision || takeover || deskBusy(view) || (asked !== key && (!affordable || closed.has(key)));
  // Kart çekilince yarım kalan onay da düşüyor.
  useEffect(() => {
    if (hidden) setArmed(null);
  }, [hidden]);
  if (hidden || cost === null) return null;

  const { builds, options } = worksForecast(state);
  const player = state.companies[state.playerCompanyId]!;
  const both = (player.workRights ?? 0) > 1;
  const later = (): void => {
    setArmed(null);
    setDesk({ closed: new Set([...closed, key]), asked: null });
  };
  const choose = (choice: WorkId): void => {
    const now = performance.now();
    const tap = confirmTap(armed, key, choice, now);
    if (tap === 'arm') setArmed({ key, choice, at: now });
    if (tap !== 'go') return;
    setArmed(null);
    if (run({ type: 'START_WORK', workId: choice })) setDesk({ closed, asked: null });
  };

  return (
    <section className="decision-card" role="dialog" aria-label={t('hud.works.label')} data-works={works.length + 1}>
      <header className="card-head">
        <div className="card-heading">
          <span className="card-eyebrow">{t('hud.works.eyebrow', { days: WORKS_RULES.buildDays })}</span>
          <h2 className="card-title">{t(works.length === 0 ? 'hud.works.titleFirst' : 'hud.works.titleLast')}</h2>
        </div>
        <button type="button" className="card-later" onClick={later} title={t('hud.card.laterTitle')}>
          {t('hud.card.later')}
        </button>
      </header>
      <p className="card-body">
        {t(works.length > 0 ? 'hud.works.bodyLast' : both ? 'hud.works.bodyBoth' : 'hud.works.bodyFirst')}{' '}
        {t('hud.works.pace', { builds, days: WORKS_RULES.paceDays })}
      </p>
      <WorkChoices options={options} cost={cost} affordable={affordable} shielded={!affordable && player.cash >= cost} armed={armed?.key === key ? armed.choice : null} onChoose={choose} />
    </section>
  );
}

// ------------------------------------------------------------ şirket paneli

/** Yapılan işler: hazır olan ya da kaç gün sonra hazır. */
export function WorkList({ works, day }: { works: readonly CompanyWork[]; day: number }): ReactElement {
  return (
    <ul className="work-list">
      {works.map(({ id, readyDay }) => {
        const def = WORK_BY_ID.get(id);
        if (!def) return null;
        return (
          <li key={id} data-work={id}>
            <span className="work-name">{def.name}</span>
            <span className={readyDay <= day ? 'work-state ready' : 'work-state'}>
              {readyDay <= day ? t('panels.company.works.ready') : t('panels.company.works.building', { days: readyDay - day })}
            </span>
            <span className="muted">{def.effect}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Şirket panelinin bölümü: yapılanlar ve sıradaki hak. Senaryo sürerken büyük iş yok. */
export function WorksSection(): ReactElement | null {
  const state = useGameState();
  const { setView } = useGame();
  const { open, nextAt, works } = worksStatus(state);
  if (works.length === 0 && !open && nextAt === null) return null;
  return (
    <div className="works-section" data-works-section>
      <h3>{t('panels.company.works.title')}</h3>
      {works.length > 0 && <WorkList works={works} day={state.time.day} />}
      {nextAt !== null && (
        <p className="muted">
          {t(works.length === 0 ? 'panels.company.works.first' : 'panels.company.works.next', { value: formatMoney(nextAt) })}
        </p>
      )}
      {open && (
        <button
          type="button"
          className="primary"
          onClick={() => {
            setView({ openPanel: 'none', selectedTileId: null, ghostDefId: null });
            askWorks(state);
          }}
        >
          {t('panels.company.works.choose')}
        </button>
      )}
    </div>
  );
}
