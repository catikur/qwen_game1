import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactElement } from 'react';
import { discountLabel, formatMoney, takeoverOptions, takeoverUnits } from '@capital/core';
import type { GameState, TakeoverOptions, TakeoverUnit } from '@capital/core';
import { Chips, minimizeDecisionCard, useDecisionCardOpen } from './DecisionCard';
import type { Chip } from './DecisionCard';
import { useTakeoverBanner } from './MomentLayers';
import { deskBusy } from './cardDesk';
import { confirmTap } from './confirmTap';
import type { Armed } from './confirmTap';
import { t } from './i18n';
import { minimizeSiegeCard, useSiegeCardOpen } from './siegeDesk';
import { useGame, useGameState } from './useGame';
import './i18n/playTr';

/**
 * Devralınan şirketin kartı (Tur 132): kendi adıyla sürsün, şirkete katılsın
 * ya da parça parça satılsın.
 *
 * Karar kartıyla aynı yerde ve aynı kurallarla: oyunu durdurmuyor, "Sonra"
 * ile gündem çipine iniyor. Süresi yok; karar verilene kadar şirket kendi
 * adıyla çalışıyor. Borsa'daki "Şirketlerin" listesi aynı kartı açıyor.
 */

export type TakeoverChoice = 'keep' | 'merge' | 'sell';

// ------------------------------------------------------------ hangi şirket

interface Desk {
  /** Küçültülmüş soruların anahtarları. */
  closed: ReadonlySet<string>;
  /** Oyuncunun gündemden ya da Borsa'dan açtığı şirket. */
  asked: string | null;
}

let desk: Desk = { closed: new Set(), asked: null };
const listeners = new Set<() => void>();

function setDesk(next: Desk): void {
  desk = next;
  for (const listener of listeners) listener();
}

/** Bu şirketin kartını aç (gündem çipi, Borsa); masada başka kart varsa o çipine iniyor. */
export function askTakeover(state: GameState, unitId: string): void {
  minimizeSiegeCard(state);
  minimizeDecisionCard(state);
  setDesk({ ...desk, asked: unitId });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readDesk = (): Desk => desk;

/** Oyun kimliği anahtarda: başka bir kayıtta aynı şirket aynı gün devralınsa da soru gelsin. */
const keyIn = (state: GameState) => (unit: TakeoverUnit): string => `${state.meta.seed}:${state.meta.createdAtIso}:${unit.id}:${unit.day}`;

/** Oyuncunun açtığı şirket; yoksa karar bekleyen, küçültülmemiş ilk şirket. */
export function nextTakeoverUnit(
  units: readonly TakeoverUnit[],
  keyOf: (unit: TakeoverUnit) => string,
  closed: ReadonlySet<string>,
  asked: string | null,
): TakeoverUnit | null {
  return units.find((unit) => unit.id === asked) ?? units.find((unit) => !unit.decided && !closed.has(keyOf(unit))) ?? null;
}

// ------------------------------------------------------------ üç yol

function perDay(profit: number): Chip {
  return { text: t('hud.takeover.perDay', { profit: `${profit < 0 ? '−' : '+'}${formatMoney(Math.abs(profit))}` }), tone: profit < 0 ? 'bad' : 'good' };
}

function chipsOf(options: TakeoverOptions): Record<TakeoverChoice, Chip[]> {
  const { keep, merge, sell } = options;
  const merged: Chip[] = [perDay(merge.profit), { text: `−${formatMoney(merge.cost)}`, tone: 'neutral' }];
  if (merge.discount > 0) {
    merged.push({ text: t('hud.takeover.discount', { discount: discountLabel(merge.discount) }), tone: 'good' });
    const gain = merge.profit - keep.profit;
    if (gain > 0) merged.push({ text: t('hud.takeover.payback', { days: Math.ceil(merge.cost / gain) }), tone: 'neutral' });
  }
  const sold: Chip[] = [{ text: `+${formatMoney(sell.cash)}`, tone: 'good' }];
  if (sell.loans > 0) sold.push({ text: t('hud.takeover.loans', { amount: formatMoney(sell.loans) }), tone: 'neutral' });
  if (keep.profit > 0) sold.push({ text: t('hud.takeover.saleDays', { days: Math.round(sell.cash / keep.profit) }), tone: 'neutral' });
  return { keep: [perDay(keep.profit)], merge: merged, sell: sold };
}

const CHOICES = [
  { id: 'keep', label: 'hud.takeover.keep', flavor: 'hud.takeover.keepNote' },
  { id: 'merge', label: 'hud.takeover.merge', flavor: 'hud.takeover.mergeNote' },
  { id: 'sell', label: 'hud.takeover.sell', flavor: 'hud.takeover.sellNote' },
] as const;

/** Dokunuş ne yapıyor: yaşatmanın dönüşü var, öbür ikisi önce soruyor. */
export function tapOn(armed: Armed<TakeoverChoice> | null, key: string, choice: TakeoverChoice, now: number): 'arm' | 'wait' | 'go' {
  return choice === 'keep' ? 'go' : confirmTap(armed, key, choice, now);
}

/** Üç düğme. Katmanın ve satmanın dönüşü yok: `armed` olan ikinci dokunuşu bekliyor. */
export function TakeoverChoices({
  options,
  armed,
  onChoose,
}: {
  options: TakeoverOptions;
  armed: TakeoverChoice | null;
  onChoose: (choice: TakeoverChoice) => void;
}): ReactElement {
  const chips = chipsOf(options);
  return (
    // Basılı tutulan Enter tekrar tekrar tıklıyor: onaya geçmesin.
    <div className="card-choices" onKeyDown={(event) => event.repeat && event.preventDefault()}>
      {CHOICES.map(({ id, label, flavor }) => {
        const poor = id === 'merge' && !options.merge.affordable;
        return (
          <button
            key={id}
            type="button"
            className={armed === id ? 'card-choice armed' : 'card-choice'}
            data-takeover-choice={id}
            data-armed={armed === id || undefined}
            disabled={poor}
            onClick={() => onChoose(id)}
          >
            <span className="card-choice-label">{t(label)}</span>
            <span className="card-choice-flavor">{t(id === 'merge' && options.merge.discount <= 0 ? 'hud.takeover.mergeFlat' : flavor)}</span>
            <Chips chips={chips[id]} />
            {poor && <span className="card-odds">{t('hud.takeover.noCash')}</span>}
            {armed === id && <span className="card-odds">{t('hud.takeover.confirm')}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Ekrandaki devralma sorusu; başka bir kart ya da iş varken yok. */
function useTakeoverDesk(): { unit: TakeoverUnit; key: string } | null {
  const state = useGameState();
  const { view } = useGame();
  const { closed, asked } = useSyncExternalStore(subscribe, readDesk, readDesk);
  const decision = useDecisionCardOpen();
  const siege = useSiegeCardOpen();
  // "… artık senin" bandı telefonda kartın başlığının üstüne geliyor: önce o.
  const banner = useTakeoverBanner();
  if (siege || decision || banner || state.gameOver || deskBusy(view)) return null;
  const keyOf = keyIn(state);
  const unit = nextTakeoverUnit(takeoverUnits(state), keyOf, closed, asked);
  return unit && { unit, key: keyOf(unit) };
}

/** Kart ekranda mı ya da bandı mı bitiyor: büyük yatırımın kartı (Tur 133) ikisini de bekliyor. */
export function useTakeoverCardOpen(): boolean {
  const banner = useTakeoverBanner();
  return useTakeoverDesk() !== null || banner;
}

/** Bekleyen devralma sorularını çiplerine indir: oyuncu büyük yatırımın kartını açtı. */
export function minimizeTakeoverCard(state: GameState): void {
  const waiting = takeoverUnits(state).filter((unit) => !unit.decided);
  setDesk({ closed: new Set([...desk.closed, ...waiting.map(keyIn(state))]), asked: null });
}

export function TakeoverCard(): ReactElement | null {
  const state = useGameState();
  const { run } = useGame();
  const { closed } = useSyncExternalStore(subscribe, readDesk, readDesk);
  const [armed, setArmed] = useState<Armed<TakeoverChoice> | null>(null);
  const shown = useTakeoverDesk();
  const hidden = shown === null;
  // Kart çekilince yarım kalan onay da düşüyor.
  useEffect(() => {
    if (hidden) setArmed(null);
  }, [hidden]);
  const options = shown && takeoverOptions(state, shown.unit.id);
  if (!shown || !options) return null;
  const { unit, key } = shown;

  const later = (): void => {
    setArmed(null);
    setDesk({ closed: new Set([...closed, key]), asked: null });
  };
  const choose = (choice: TakeoverChoice): void => {
    const now = performance.now();
    const tap = tapOn(armed, key, choice, now);
    if (tap === 'arm') setArmed({ key, choice, at: now });
    if (tap !== 'go') return;
    setArmed(null);
    if (run({ type: 'SETTLE_TAKEOVER', unitId: unit.id, choice })) setDesk({ closed, asked: null });
  };

  return (
    <section className="decision-card" role="dialog" aria-label={t('hud.takeover.label')} data-takeover={unit.id}>
      <header className="card-head">
        <span className="takeover-swatch" style={{ background: unit.color }} aria-hidden="true" />
        <div className="card-heading">
          <span className="card-eyebrow">{t('hud.takeover.eyebrow', { buildings: unit.buildings })}</span>
          <h2 className="card-title">{t('hud.takeover.title', { name: unit.name })}</h2>
        </div>
        <button type="button" className="card-later" onClick={later} title={t('hud.takeover.laterTitle')}>
          {unit.decided ? t('hud.takeover.close') : t('hud.card.later')}
        </button>
      </header>
      <p className="card-body">{t('hud.takeover.body')}</p>
      <TakeoverChoices options={options} armed={armed?.key === key ? armed.choice : null} onChoose={choose} />
    </section>
  );
}
