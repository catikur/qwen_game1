import { useEffect, useMemo, useRef } from 'react';
import type { ReactElement } from 'react';
import { BUILDING_BY_ID, MANAGER_RULES } from '@capital/content';
import { formatMoney, getPlayer, managerPreview, managerStatus } from '@capital/core';
import type { BuildManager, GameState, ManagerPreview } from '@capital/core';
import { t } from './i18n';
import { useGame, useGameState } from './useGame';
import './i18n/playTr';

/**
 * İnşaat müdürü (Tur 134): şirket panelinin bölümü.
 *
 * Oyuncu iki sayı söylüyor, gerisini müdür yapıyor. Kuralın bugün ne
 * bulduğu hemen altında yazıyor: seçenekleri gezen oyuncu farkı görsün,
 * "neden kurmuyor" sorusu da cevapsız kalmasın.
 */

type Rule = Pick<BuildManager, 'on' | 'payback' | 'keep'>;

interface ManagerDeskProps {
  state: GameState;
  manager: BuildManager;
  /** Müdürün altına inmediği kasa (₺). */
  reserve: number;
  preview: ManagerPreview;
  onRule: (rule: Rule) => void;
  onShow: (tileId: number) => void;
}

const percent = (share: number): number => Math.round(share * 100);

/** Kuralın bugün bulduğu, tek cümleyle. */
function previewLine(state: GameState, { picks, short }: ManagerPreview): string {
  const [best] = picks;
  if (!best) return t(short ? 'panels.company.manager.short' : 'panels.company.manager.none');
  return t('panels.company.manager.found', {
    count: picks.length,
    building: BUILDING_BY_ID[best.defId]?.name ?? best.defId,
    district: state.districts[best.districtId]?.name ?? '',
    days: Math.ceil(best.paybackDays),
  });
}

export function ManagerDesk({ state, manager, reserve, preview, onRule, onShow }: ManagerDeskProps): ReactElement {
  const rule: Rule = { on: manager.on, payback: manager.payback, keep: manager.keep };
  // Büyük yatırım, emir ya da ihale için ayrılan tutar kuralın payından büyük olabiliyor.
  const own = manager.keep * Math.max(0, getPlayer(state).netWorth);
  return (
    <>
      <p className="muted">{t('panels.company.manager.body', { fee: percent(MANAGER_RULES.fee) })}</p>

      <span className="manager-label">{t('panels.company.manager.keep')}</span>
      <div className="difficulty-picker manager-keep" role="radiogroup" aria-label={t('panels.company.manager.keep')}>
        {MANAGER_RULES.keeps.map((keep) => (
          <button
            key={keep}
            type="button"
            role="radio"
            aria-checked={keep === manager.keep}
            className={`difficulty-option${keep === manager.keep ? ' selected' : ''}`}
            data-manager-keep={keep}
            onClick={() => onRule({ ...rule, keep })}
          >
            {t('panels.company.manager.share', { share: percent(keep) })}
          </button>
        ))}
      </div>
      <p className="muted" data-manager-reserve>
        {t(reserve > own ? 'panels.company.manager.keepWork' : 'panels.company.manager.keepHint', { amount: formatMoney(reserve) })}
      </p>

      <span className="manager-label">{t('panels.company.manager.payback')}</span>
      <div className="difficulty-picker" role="radiogroup" aria-label={t('panels.company.manager.payback')}>
        {MANAGER_RULES.paybacks.map((payback) => (
          <button
            key={payback}
            type="button"
            role="radio"
            aria-checked={payback === manager.payback}
            className={`difficulty-option${payback === manager.payback ? ' selected' : ''}`}
            data-manager-payback={payback}
            onClick={() => onRule({ ...rule, payback })}
          >
            {t('panels.company.manager.days', { days: payback })}
          </button>
        ))}
      </div>
      <p className="muted">{t(`panels.company.manager.pay${manager.payback as (typeof MANAGER_RULES.paybacks)[number]}`)}</p>

      <p className="manager-preview" data-manager-preview={preview.picks.length}>
        {previewLine(state, preview)}
      </p>
      <button type="button" className={manager.on ? '' : 'primary'} data-manager-toggle={manager.on ? 'on' : 'off'} onClick={() => onRule({ ...rule, on: !manager.on })}>
        {t(manager.on ? 'panels.company.manager.stop' : 'panels.company.manager.hire')}
      </button>

      {manager.built > 0 && (
        <>
          <p className="muted" data-manager-total={manager.built}>
            {t('panels.company.manager.total', { count: manager.built, cost: formatMoney(manager.spent) })}
          </p>
          <ul className="manager-recent" aria-label={t('panels.company.manager.recent')}>
            {manager.recent.map((row) => (
              <li key={`${row.day}:${row.tileId}`}>
                <button type="button" onClick={() => onShow(row.tileId)} title={t('panels.company.manager.show')}>
                  <span>
                    {BUILDING_BY_ID[row.defId]?.name ?? row.defId} · {state.districts[row.districtId]?.name ?? ''}
                  </span>
                  <span className="manager-cost">−{formatMoney(row.cost)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Şirket panelinin bölümü. Teklif gelmediyse kaç bina kaldığı; senaryo sürerken yok (kural o sırada değiştirilemiyor). */
export function ManagerSection(): ReactElement | null {
  const state = useGameState();
  const { run, view, setView, focusOn } = useGame();
  const { rule: manager, have, reserve } = managerStatus(state);
  const { cash, netWorth } = getPlayer(state);
  const { day, speed } = state.time;
  // Gün, kasa ya da kural değişmedikçe aynı: tarama panelin her çiziminde koşmasın.
  // Büyük şehirde bir tarama bir oyun günü kadar tutuyor; en hızlı akışta beş günde bir.
  const stamp = speed === 3 ? `~${Math.floor(day / 5)}` : `${day}:${cash}:${netWorth}:${have}`;
  const preview = useMemo(() => (manager ? managerPreview(state, manager) : null), [state, manager, manager?.payback, manager?.keep, stamp]);

  // Gündem çipi bu bölüme gönderdiyse görünür olsun; istek bir kez.
  const section = useRef<HTMLDivElement>(null);
  const asked = view.focusManager === true;
  useEffect(() => {
    if (!asked) return;
    section.current?.scrollIntoView({ block: 'start' });
    setView({ focusManager: false });
  }, [asked, setView]);

  if (state.scenario && state.scenario.finishedDay === undefined) return null;
  return (
    <div className="manager-section" data-manager-section ref={section}>
      <h3>
        {t('panels.company.manager.title')}
        {manager?.on && <span className="manager-on">{t('panels.company.manager.working')}</span>}
      </h3>
      {manager && preview ? (
        <ManagerDesk
          state={state}
          manager={manager}
          reserve={reserve}
          preview={preview}
          onRule={(rule) => run({ type: 'SET_MANAGER', ...rule })}
          onShow={(tileId) => focusOn({ tileId })}
        />
      ) : (
        <p className="muted">{t('panels.company.manager.first', { count: MANAGER_RULES.buildings, have })}</p>
      )}
    </div>
  );
}
