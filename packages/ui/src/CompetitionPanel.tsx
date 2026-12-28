import type { ReactElement } from 'react';
import { CATEGORIES, CONSUMER_CATEGORIES, GOOD_BY_ID, TREND, formatDecimal, formatPercent } from '@capital/content';
import {
  activeFad,
  competitionCards,
  formatMoney,
  getPlayer,
  livingDemand,
  livingEnabled,
  moveTotalCost,
  seasonMultiplier,
  seasonOf,
  trendAt,
} from '@capital/core';
import type { CompetitionArm, CompetitionCard, CompetitionMove, GameState } from '@capital/core';
import { useGame, useGameState } from './useGame';
import { t } from './i18n';
import './i18n/playTr';

/**
 * Rekabet paneli.
 *
 * Zincir paneli "maliyetim nereden geliyor" diyor; bu panel onun karşı
 * tarafı: **aynı rafta duran rakibime karşı neredeyim.**
 *
 * Kartın taşıdığı tek zor fikir şu: kolun karşılığı pazarın durumuna
 * göre değişiyor. Talep kapasiteyi aşıyorsa kalite FİYATA, pazar
 * doymuşsa PAYA dönüyor. Bunu oyuncuya açıkça söylüyoruz, yoksa
 * "kaliteyi artırdım ama daha çok satmıyorum" diye haklı ama yanlış bir
 * sonuca varır.
 */
export function CompetitionPanel(): ReactElement {
  const state = useGameState();
  const player = getPlayer(state);
  const cards = competitionCards(state, player.id);

  if (cards.length === 0) {
    return (
      <div className="rivalry">
        <MarketPulse state={state} />
        <p className="muted">{t('app.rivalry.empty')}</p>
      </div>
    );
  }

  return (
    <div className="rivalry">
      <MarketPulse state={state} />
      {cards.map((card) => (
        <CompetitionCardView key={card.category} card={card} />
      ))}
    </div>
  );
}

function pct(value: number): string {
  return formatPercent(Math.round(value * 100));
}

/** Çarpanın 1'den farkı, işaretli: "+%6", "−%3", "%0". */
function signed(multiplier: number): string {
  const change = Math.round((multiplier - 1) * 100);
  if (change === 0) return formatPercent(0);
  return `${change > 0 ? '+' : '−'}${formatPercent(Math.abs(change))}`;
}

/**
 * Pazar nabzı (Tur 37d): kategorilerin bugünkü talep çarpanı ve nereye
 * gittiği. Eğilimin hedefi ve süresi açık — "erken okuyan kazanır" ancak
 * okunabilen bir şeyse doğru.
 */
function MarketPulse({ state }: { state: GameState }): ReactElement | null {
  if (!livingEnabled(state)) return null;
  const day = state.time.day;
  const season = seasonOf(day);
  const fad = activeFad(state);
  const fadGood = fad ? GOOD_BY_ID[fad.goodId] : undefined;
  return (
    <section className="market-pulse" data-market-pulse aria-label={t('app.rivalry.pulse.title')}>
      <header className="pulse-head">
        <span className="pulse-title">{t('app.rivalry.pulse.title')}</span>
        <span className="pulse-season" data-season={season.id}>
          {t('app.rivalry.pulse.season', { season: season.name })}
        </span>
      </header>
      <p className="muted pulse-lead">{t('app.rivalry.pulse.lead')}</p>
      <ul className="pulse-list">
        {CONSUMER_CATEGORIES.map((category) => {
          const trend = trendAt(state.meta.seed, category, day);
          const direction =
            trend.target - trend.value > TREND.arrowThreshold
              ? 'up'
              : trend.value - trend.target > TREND.arrowThreshold
                ? 'down'
                : 'flat';
          const total = livingDemand(state, category, fad);
          const hasFad = fadGood?.category === category;
          return (
            <li key={category} className="pulse-row" data-pulse={category}>
              <span className="pulse-name">
                <span className="chain-dot" style={{ background: CATEGORIES[category].color }} />
                {CATEGORIES[category].name}
              </span>
              <strong className={`pulse-total ${total >= 1 ? 'pos' : 'neg'}`}>{signed(total)}</strong>
              <span className={`pulse-trend trend-${direction}`} title={t('app.rivalry.pulse.trendTitle')}>
                <span aria-hidden="true">{direction === 'up' ? '↗' : direction === 'down' ? '↘' : '→'}</span>{' '}
                {t('app.rivalry.pulse.trend', { target: signed(trend.target), days: Math.max(0, trend.endDay - day) })}
              </span>
              <span className="pulse-chip">{t('app.rivalry.pulse.seasonChip', { change: signed(seasonMultiplier(day, category)) })}</span>
              {hasFad && fad && fadGood && (
                <span className="pulse-chip pulse-fad">
                  {t('app.rivalry.pulse.fad', { good: fadGood.name, days: Math.max(0, fad.endDay - day) })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CompetitionCardView({ card }: { card: CompetitionCard }): ReactElement {
  const leader = card.leader;
  const ahead = leader ? card.share >= leader.share : true;

  return (
    <section className="rival-card" aria-label={t('app.rivalry.cardLabel', { category: card.categoryName })}>
      <header className="rival-head">
        <span className="rival-title">
          <span className="chain-dot" style={{ background: card.color }} />
          {card.categoryName}
        </span>
        <span className="rival-meta">
          {t('app.rivalry.meta', { outlets: card.outlets })}{' '}
          <strong className={ahead ? 'pos' : 'neg'}>{pct(card.share)}</strong>
        </span>
      </header>

      <p className={`rival-channel channel-${card.channel}`}>{card.channelLabel}</p>

      {/* Üç sütun: sen, lider, fark. Renk tek başına anlam taşımıyor —
          her satırda sayı da yazılı. */}
      <table className="rival-table">
        <thead>
          <tr>
            <th scope="col">&nbsp;</th>
            <th scope="col">{t('app.rivalry.you')}</th>
            <th scope="col">{leader ? leader.name : t('app.rivalry.noRival')}</th>
          </tr>
        </thead>
        <tbody>
          <Row label={t('app.rivalry.row.share')} mine={pct(card.share)} theirs={leader ? pct(leader.share) : '—'} good={ahead} />
          <Row
            label={t('app.rivalry.row.quality')}
            mine={formatDecimal(card.quality, 2)}
            theirs={leader ? formatDecimal(leader.quality, 2) : '—'}
            good={!leader || card.quality >= leader.quality}
          />
          <Row
            label={t('app.rivalry.row.brand')}
            mine={formatDecimal(card.brand, 2)}
            theirs={leader ? formatDecimal(leader.brand, 2) : '—'}
            good={!leader || card.brand >= leader.brand}
          />
          {/* Fiyat NÖTR: ucuz olmak iyi, pahalı olmak kötü değil —
              ikisi de strateji. Yeşile boyamak oyuncuya yanlış bir
              "öndesin" sinyali veriyordu. */}
          <Row
            label={t('app.rivalry.row.price')}
            mine={`×${formatDecimal(card.price, 2)}`}
            theirs={leader ? `×${formatDecimal(leader.price, 2)}` : '—'}
          />
        </tbody>
      </table>

      {card.note && <p className="rival-note">{card.note}</p>}

      <ul className="rival-arms">
        {card.arms.map((arm) => (
          <li key={arm.kind}>
            <ArmView arm={arm} />
          </li>
        ))}
      </ul>

      {card.move ? (
        <MoveView card={card} move={card.move} />
      ) : (
        <p className="chain-settled">
          {card.blocked ?? t('app.rivalry.settled')}
        </p>
      )}
    </section>
  );
}

function Row({
  label,
  mine,
  theirs,
  good,
}: {
  label: string;
  mine: string;
  theirs: string;
  /** Verilmezse satır nötr çizilir — her ölçüde "iyi/kötü" yoktur. */
  good?: boolean;
}): ReactElement {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td className={good === undefined ? '' : good ? 'pos' : 'neg'}>{mine}</td>
      <td>{theirs}</td>
    </tr>
  );
}

/** Kolun doluluğu: sayı + çubuk. Çubuk süs değil, tavana uzaklık. */
function ArmView({ arm }: { arm: CompetitionArm }): ReactElement {
  return (
    <div className={`rival-arm arm-${arm.kind}`}>
      <span className="rival-arm-head">
        <strong>{arm.label}</strong>
        <span className="rival-arm-value">
          +{formatDecimal(arm.value, 2)} / {formatDecimal(arm.cap, 2)}
        </span>
      </span>
      <span className="rival-bar" aria-hidden="true">
        {/* İki katman: koyu olan mevcut binaların tavanı, açık olan
            bugün ulaşılmış değer. Aradaki boşluk "ilerliyor" demek. */}
        <span className="rival-bar-ceiling" style={{ width: `${(arm.ceiling / arm.cap) * 100}%` }} />
        <span className="rival-bar-value" style={{ width: `${(arm.value / arm.cap) * 100}%` }} />
      </span>
      <span className="rival-arm-detail">{arm.detail}</span>
    </div>
  );
}

function MoveView({ card, move }: { card: CompetitionCard; move: CompetitionMove }): ReactElement {
  const { run, toast, setView } = useGame();
  const state = useGameState();

  const total = moveTotalCost(state, move, state.playerCompanyId);
  const canPay = getPlayer(state).cash >= total;

  const build = (): void => {
    const acquired = move.needsBuyout
      ? run({ type: 'BUYOUT_TILE', tileId: move.tileId })
      : run({ type: 'BUY_TILE', tileId: move.tileId });
    if (!acquired) return;
    if (!run({ type: 'BUILD', tileId: move.tileId, defId: move.defId })) return;

    // Yeni bina varsayılan olarak EN ÇOK mağazan olan kategoriye atanır;
    // kartın önerdiği kategori o değilse hemen düzeltiyoruz. Oyuncunun
    // "kur" dediği hamle ile olan şey aynı olmalı.
    const tile = state.map.tiles[move.tileId];
    if (tile?.buildingId) {
      run({ type: 'SET_FOCUS', buildingId: tile.buildingId, category: card.category });
    }
    toast(t('app.rivalry.built', { name: move.name, category: card.categoryName }), 'good');
    setView({ selectedTileId: move.tileId });
  };

  return (
    <div className={move.premature ? 'chain-move early' : 'chain-move'}>
      <p className="chain-reason">{move.reason}</p>
      <div className="chain-action">
        <button
          type="button"
          className={move.premature ? '' : 'primary'}
          onClick={build}
          disabled={!canPay}
        >
          {t('app.rivalry.buildButton', { name: move.name, cost: formatMoney(total) })}
        </button>
        <span className="chain-gain">
          {move.districtName}
          {move.needsBuyout && t('app.rivalry.buyout')}
          {t('app.rivalry.assign', { category: card.categoryName })}
        </span>
      </div>
      {move.premature && (
        <p className="chain-early">{t('app.rivalry.premature')}</p>
      )}
      {!canPay && <p className="chain-warn">{t('app.rivalry.noCash', { cost: formatMoney(total) })}</p>}
    </div>
  );
}
