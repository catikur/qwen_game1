import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { SIEGE, formatPercent } from '@capital/content';
import { CONTROL_THRESHOLD, findOrder, formatMoney, getPlayer, issuanceEnabled, issueQuote, orderEstimate, siegeOutlook, siegePhase } from '@capital/core';
import type { GameState, SiegeForecast, SiegeOutlook } from '@capital/core';
import { Chips } from './DecisionCard';
import type { Chip } from './DecisionCard';
import { confirmTap } from './confirmTap';
import type { Armed } from './confirmTap';
import { t } from './i18n';
import { minimizeSiegeCard, useSiegeCardOpen } from './siegeDesk';
import { useGame, useGameState } from './useGame';
import './i18n/playTr';

/**
 * Kuşatma kartı (Tur 136): en güçlü rakip şirketi almaya geliyor.
 *
 * Kartın işi üç cevabın sonunu yazmak: bugünkü kârla devam edilirse rakibin
 * payı nereye varıyor, saldırı süreye sığıyor mu, halka arz kurucu payını
 * nereye indiriyor. Kalkan ve saldırı süren talimatlar: kart onları açıp
 * kapatıyor, işi oyun gün gün yapıyor.
 */

type SiegeChoice = 'shield' | 'attack' | 'issue';

interface Option {
  id: SiegeChoice;
  label: string;
  flavor: string;
  chips: Chip[];
  /** Süren talimatın dokununca ne olacağı; süren bir şey değilse yok. */
  running?: string;
  /** Bugün verilemiyorsa nedeni. */
  blocked?: string;
}

const percent = (share: number): string => formatPercent(Math.round(share * 100));

function costChip(spent: number): Chip {
  return { text: t('hud.siege.cost', { amount: formatMoney(spent) }), tone: 'neutral' };
}

function endChip({ lostIn, stake }: SiegeForecast): Chip {
  return lostIn === null
    ? { text: t('hud.siege.holds', { stake: percent(stake) }), tone: 'good' }
    : { text: t('hud.siege.fails', { days: lostIn }), tone: 'bad' };
}

function attackChips(forecast: SiegeForecast): Chip[] {
  const { lostIn, takenIn, stake, spent } = forecast;
  if (takenIn !== null) {
    return [
      costChip(spent),
      { text: t('hud.siege.takes', { days: takenIn }), tone: 'good' },
      // Yarıya bu kadar yakınken yetişmek: kâr biraz düşse şirket gidiyor.
      { text: t('hud.siege.takesAt', { stake: percent(stake) }), tone: stake >= 0.4 ? 'bad' : 'neutral' },
    ];
  }
  return lostIn === null ? [costChip(spent), endChip(forecast)] : [{ text: t('hud.siege.late', { days: lostIn }), tone: 'bad' }];
}

function options(state: GameState, outlook: SiegeOutlook): Option[] {
  const { name } = state.siege!;
  const { shield, attack, issue } = outlook;
  const list: Option[] = [
    {
      id: 'shield',
      label: t('hud.siege.shield'),
      flavor: t('hud.siege.shieldNote'),
      chips: [costChip(shield.forecast.spent), endChip(shield.forecast)],
      ...(shield.on ? { running: t('hud.siege.shieldOn') } : {}),
    },
    {
      id: 'attack',
      label: t('hud.siege.attack'),
      flavor: t('hud.siege.attackNote', { name, premium: percent(SIEGE.premium) }),
      chips: attackChips(attack.forecast),
      ...(attack.on ? { running: t('hud.siege.attackOn') } : attack.short ? { chips: [], blocked: t('hud.siege.attackShort') } : {}),
    },
  ];
  if (!issuanceEnabled(state)) return list;
  const base = { id: 'issue', label: t('hud.siege.issue'), flavor: t('hud.siege.issueNote') } as const;
  if (issue) {
    list.push({
      ...base,
      chips: [
        { text: `+${formatMoney(issue.raised)}`, tone: 'good' },
        { text: t('hud.siege.founder', { share: percent(issue.founder) }), tone: 'neutral' },
        endChip(issue.forecast),
      ],
    });
  } else {
    list.push({ ...base, chips: [], blocked: issueQuote(state, state.playerCompanyId).reason ?? t('hud.siege.issueShort') });
  }
  return list;
}

/** Pencere: tek soru, zayıf düşen rakip alınacak mı. */
function openOption(state: GameState): Option {
  const { rivalId } = state.siege!;
  const { need, days, cost, floatShort } = orderEstimate(state, state.playerCompanyId, rivalId);
  return {
    id: 'attack',
    label: t('hud.siege.take'),
    flavor: t('hud.siege.takeNote'),
    chips: [costChip(cost), { text: t('hud.siege.takeDays', { days }), tone: 'neutral' }],
    ...(findOrder(state, state.playerCompanyId, rivalId)
      ? { running: t('hud.siege.attackOn') }
      : floatShort || need <= 0
        ? { chips: [], blocked: t('hud.siege.attackShort') }
        : {}),
  };
}

function gauge({ lostIn, takenIn, stake }: SiegeForecast, name: string): string {
  if (takenIn !== null) return t('hud.siege.nowTakes', { days: takenIn, name });
  return lostIn === null ? t('hud.siege.nowHolds', { stake: percent(stake) }) : t('hud.siege.nowLost', { days: lostIn });
}

export function SiegeCard(): ReactElement | null {
  const state = useGameState();
  const { run } = useGame();
  const open = useSiegeCardOpen();
  const [armed, setArmed] = useState<Armed<SiegeChoice> | null>(null);
  // Kart çekilince yarım kalan onay da düşüyor.
  useEffect(() => {
    if (!open) setArmed(null);
  }, [open]);
  const { siege } = state;
  const phase = siegePhase(state);
  if (!open || !siege || phase === null) return null;

  const outlook = siegeOutlook(state);
  const player = getPlayer(state);
  const list = outlook ? options(state, outlook) : [openOption(state)];
  const key = `${siege.formedDay}:${phase}`;
  const left = (phase === 'open' ? siege.openUntil! : phase === 'warning' ? siege.startsDay : siege.endsDay) - state.time.day;

  const choose = ({ id, running }: Option): void => {
    if (id === 'shield') {
      run({ type: 'SET_SHIELD', on: !running });
      return;
    }
    if (running) {
      run({ type: 'CANCEL_TAKEOVER_ORDER', companyId: siege.rivalId });
      return;
    }
    const now = performance.now();
    const tap = confirmTap(armed, key, id, now);
    if (tap === 'arm') setArmed({ key, choice: id, at: now });
    if (tap !== 'go') return;
    setArmed(null);
    if (id === 'attack') run({ type: 'PLACE_TAKEOVER_ORDER', companyId: siege.rivalId });
    else if (outlook?.issue) run({ type: 'ISSUE_SHARES', count: outlook.issue.count });
  };

  return (
    <section className="decision-card siege-card" role="dialog" aria-label={t('hud.siege.label')} data-siege={phase}>
      <header className="card-head">
        <span className="takeover-swatch" style={{ background: state.companies[siege.rivalId]?.color }} aria-hidden="true" />
        <div className="card-heading">
          <span className="card-eyebrow">{t(phase === 'open' ? 'hud.siege.eyebrowOpen' : phase === 'warning' ? 'hud.siege.eyebrowWarning' : 'hud.siege.eyebrowBuying', { days: left })}</span>
          <h2 className="card-title">{t(phase === 'open' ? 'hud.siege.titleOpen' : 'hud.siege.title', { name: siege.name })}</h2>
        </div>
        <button type="button" className="card-later" onClick={() => minimizeSiegeCard(state)} title={t('hud.card.laterTitle')}>
          {t('hud.card.later')}
        </button>
      </header>
      <p className="card-body">{t(phase === 'open' ? 'hud.siege.bodyOpen' : 'hud.siege.body', { cash: formatMoney(player.cash) })}</p>
      {outlook && (
        <div className="siege-gauge" data-siege-now={outlook.now.takenIn !== null ? 'takes' : outlook.now.lostIn !== null ? 'lost' : 'holds'}>
          <span className="bourse-bar" aria-hidden="true">
            <span className="siege-bar-end" style={{ width: `${Math.min(100, outlook.now.stake * 100)}%` }} />
            <span className="bourse-bar-fill" style={{ width: `${Math.min(100, outlook.stake * 100)}%` }} />
            <span className="bourse-bar-mark" style={{ left: `${CONTROL_THRESHOLD * 100}%` }} />
          </span>
          <span className="siege-gauge-text">
            {t('hud.siege.today', { stake: percent(outlook.stake) })} <strong>{gauge(outlook.now, siege.name)}</strong>
          </span>
        </div>
      )}
      {/* Basılı tutulan Enter tekrar tekrar tıklıyor: onaya geçmesin. */}
      <div className="card-choices" onKeyDown={(event) => event.repeat && event.preventDefault()}>
        {list.map((option) => {
          const asking = armed?.key === key && armed.choice === option.id && !option.running && !option.blocked;
          return (
            <button
              key={option.id}
              type="button"
              className={`card-choice${asking ? ' armed' : ''}${option.running ? ' running' : ''}`}
              data-siege-choice={option.id}
              data-armed={asking || undefined}
              aria-pressed={option.id === 'issue' ? undefined : option.running !== undefined}
              disabled={option.blocked !== undefined}
              onClick={() => choose(option)}
            >
              <span className="card-choice-label">{option.label}</span>
              <span className="card-choice-flavor">{option.flavor}</span>
              {option.chips.length > 0 && <Chips chips={option.chips} />}
              {option.blocked && <span className="card-odds">{option.blocked}</span>}
              {option.running && <span className="card-odds">{option.running}</span>}
              {asking && <span className="card-odds">{t(option.id === 'issue' ? 'hud.takeover.confirm' : 'hud.siege.confirm')}</span>}
            </button>
          );
        })}
      </div>
      {outlook && <p className="card-fallback">{t('hud.siege.assumes')}</p>}
    </section>
  );
}
