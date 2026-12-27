import type { ReactElement } from 'react';
import { CLAIM, SIEGE, formatDecimal } from '@capital/content';
import { claimStatus, formatMoney, victoryNetWorth } from '@capital/core';
import { useGame, useGameState } from './useGame';
import { t } from './i18n';
import './i18n/playTr';

/**
 * Erken zafer (Tur 137), Hedefler panelinde iki yerde: hak kazanılınca panelin
 * başında, düğmesiyle (`top`); ondan önce koşulları, ilandan sonra tam hedefin
 * hâlâ açık olduğu zafer basamağında (`goal`). Koşullar kuşatmanın geldiği
 * paydan önce görünmüyor: o güne kadar oyuncunun derdi başka.
 *
 * Kart gün tahmini vermiyor: son ayın kârıyla hesaplanan gün, 41 koşuda
 * gerçeğin 0,8–2,5 katı çıkıyordu. Kalan para kesin.
 */
export function ClaimCard({ place }: { place: 'top' | 'goal' }): ReactElement | null {
  const state = useGameState();
  const { run, setView } = useGame();
  const { victory } = state;
  if (victory?.kind === 'declared') {
    if (place === 'top') return null;
    return (
      <div className="chase-hint" data-claim="declared">
        <p>{t('hud.goals.claim.declared', { day: victory.day })}</p>
      </div>
    );
  }
  const status = claimStatus(state);
  if (!status || status.earned !== (place === 'top')) return null;

  if (status.earned) {
    return (
      <div className="chase-hint claim-card" data-claim={status.open ? 'open' : 'held'}>
        <strong>{t('hud.goals.claim.title')}</strong>
        <p>
          {t('hud.goals.claim.body')}
          {status.left > 0 && ` ${t('hud.goals.claim.left', { left: formatMoney(status.left) })}`}
        </p>
        <button
          type="button"
          className="primary"
          data-claim-go
          disabled={!status.open}
          onClick={() => {
            // Zafer ekranı panelin üstünde açılıyor: kapatınca oyuncu şehre dönsün.
            if (run({ type: 'DECLARE_VICTORY' })) setView({ openPanel: 'none' });
          }}
        >
          {t('hud.goals.claim.go')}
        </button>
        {!status.open && <p>{status.threat ? t('hud.goals.claim.held') : t('hud.goals.claim.behind', { name: status.rival })}</p>}
      </div>
    );
  }

  if (status.share < SIEGE.at) return null;
  const target = victoryNetWorth(state);
  // İki sayı da aşağı yuvarlanıyor: eksik koşul "50,00 M ₺ / 50,00 M ₺" ya da "1,5 katı" görünmesin.
  const value = Math.floor((status.share * target) / 10_000) * 10_000;
  const lead = Math.floor(status.lead * 10) / 10;
  const needs = [
    {
      id: 'half',
      met: status.share >= CLAIM.at,
      label: t('hud.goals.claim.half'),
      value: `${formatMoney(value)} / ${formatMoney(CLAIM.at * target)}`,
    },
    {
      id: 'lead',
      met: status.lead >= CLAIM.lead,
      label: t('hud.goals.claim.lead'),
      value: t('hud.goals.claim.leadNow', { name: status.rival, lead: formatDecimal(lead, 1) }),
    },
    {
      id: 'threat',
      met: status.threat === null,
      label: t('hud.goals.claim.calm'),
      value: status.threat ? t(status.threat === 'siege' ? 'hud.goals.claim.siege' : 'hud.goals.claim.consortium') : null,
    },
  ];
  return (
    <div className="chase-hint" data-claim="wait">
      <strong>{t('hud.victory.titleDeclared')}</strong>
      <p>{t(needs.every((need) => need.met) ? 'hud.goals.claim.tonight' : 'hud.goals.claim.needs')}</p>
      <ul className="claim-needs">
        {needs.map((need) => (
          <li key={need.id} data-claim-need={need.id} data-met={need.met ? 'yes' : 'no'}>
            <span aria-hidden="true">{need.met ? '✓' : '○'}</span>
            <span>
              {need.label}
              {need.value && <em> {need.value}</em>}
              <span className="visually-hidden"> {t(need.met ? 'hud.goals.claim.met' : 'hud.goals.claim.unmet')}</span>
            </span>
          </li>
        ))}
      </ul>
      {(state.importedCapital ?? 0) > 0 && <p>{t('hud.goals.claim.imported')}</p>}
    </div>
  );
}
