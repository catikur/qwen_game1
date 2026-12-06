import type { ReactElement } from 'react';
import { BUILDING_BY_ID, SEASON_BY_ID, TOURISM, WEATHER_BY_ID, formatDecimal, formatPercent, getCityType, numberLocale } from '@capital/content';
import { ROOM_RATE, formatMoney, guestDemand, hotelOutlook } from '@capital/core';
import { t } from './i18n';
import { useGame, useGameState } from './useGame';
import './i18n/playTr';

/**
 * Otelin masası (Tur 92): kaç oda, dün ne kadar doluydu, bugünün talebi
 * nereden geliyor (şehrin türü, mevsim, hava, çekicilik, kalabalık); oyuncunun
 * otelinde oda fiyatı. Ziyaretçi bir gece kalıyor: doluluk her gün yeniden.
 * Talep odaları aşınca (yaz) pahalı oda kazandırıyor, kışın ucuz oda.
 */
/**
 * Çekiciliği sayılan mekânlar, içerikten (`TOURISM.attraction`): masa
 * listeyi elle yazmıyor, ağırlık eklenince metin de değişiyor (Bugbot #122).
 */
export function attractionVenues(locale: string = numberLocale()): string {
  const names = Object.keys(TOURISM.attraction).map((id) => BUILDING_BY_ID[id]?.name ?? id);
  return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(names);
}

export function HotelDesk({ buildingId }: { buildingId: string }): ReactElement | null {
  const { run } = useGame();
  const state = useGameState();
  const building = state.buildings[buildingId];
  const def = building ? BUILDING_BY_ID[building.defId] : undefined;
  const outlook = hotelOutlook(state, buildingId);
  if (!building || !def || !outlook) return null;

  const isPlayer = building.companyId === state.playerCompanyId;
  const { min, max, step } = ROOM_RATE;
  const shifted = (delta: number): number | null => {
    const next = Math.round((outlook.rate + delta) * 100) / 100;
    return next < min - 1e-9 || next > max + 1e-9 ? null : next;
  };
  const lower = shifted(-step);
  const higher = shifted(step);
  const pct = (value: number): string => formatPercent(Math.round(value * 100));
  const factor = (value: number): string => `×${formatDecimal(value, 2)}`;
  const preview = (rate: number | null): string | null => {
    if (rate === null) return null;
    const next = hotelOutlook(state, buildingId, rate);
    if (!next) return null;
    return t('panels.hotel.option', { rate: formatDecimal(rate, 2), target: pct(next.target), income: formatMoney(next.revenueAtTarget) });
  };
  const { demand } = outlook;
  // Dün geceki misafirler ve bölgedeki harcamaları (Tur 93).
  const guests = def.capacity * building.last.capacityUsed;
  const spend = guestDemand(guests);

  return (
    <div className="rent-desk hotel-desk" data-hotel-desk={building.id}>
      <h4>{t('panels.hotel.title')}</h4>
      <div className="statgrid small">
        <div className="stat">
          <span className="stat-label">{t('panels.hotel.rooms')}</span>
          <span className="stat-value" data-hotel-rooms={outlook.rooms}>
            {outlook.rooms.toLocaleString(numberLocale())}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">{t('panels.hotel.occupancy')}</span>
          <span className="stat-value" data-occupancy={Math.round(outlook.occupancy * 100)}>
            {pct(outlook.occupancy)}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">{t('panels.hotel.target')}</span>
          <span className="stat-value" data-occupancy-target={Math.round(outlook.target * 100)}>
            {pct(outlook.target)}
          </span>
        </div>
      </div>
      <p className="muted" data-tourism-demand={demand.index.toFixed(3)}>
        {t('panels.hotel.demand', {
          index: pct(demand.index),
          cityType: getCityType(demand.cityType).name,
          type: factor(demand.factors.cityType),
          season: SEASON_BY_ID[demand.season].name,
          seasonFactor: factor(demand.factors.season),
          weather: WEATHER_BY_ID[demand.weather].name,
          weatherFactor: factor(demand.factors.weather),
        })}
      </p>
      <p className="muted" data-hotel-attraction={outlook.attraction.toFixed(3)}>
        {t('panels.hotel.attraction', {
          value: factor(outlook.attraction),
          venues: attractionVenues(),
          rooms: outlook.cityRooms.toLocaleString(numberLocale()),
          absorbable: Math.round(outlook.absorbable).toLocaleString(numberLocale()),
        })}
      </p>
      {demand.events.map((event) => (
        <p key={event.id} className={`muted ${event.factor >= 1 ? 'pos' : 'neg'}`} data-tourism-event={event.id}>
          {t('panels.hotel.event', { name: event.name, factor: factor(event.factor) })}
        </p>
      ))}
      {guests > 0 && (
        <p className="muted" data-hotel-guests={Math.round(guests)}>
          {t('panels.hotel.guests', {
            guests: Math.round(guests).toLocaleString(numberLocale()),
            dining: Math.round(spend.dining ?? 0).toLocaleString(numberLocale()),
            retail: Math.round(spend.retail ?? 0).toLocaleString(numberLocale()),
            services: Math.round(spend.services ?? 0).toLocaleString(numberLocale()),
          })}
        </p>
      )}
      {outlook.raw > 1 && (
        <p className="muted pos" data-hotel-full>
          {t('panels.hotel.full')}
        </p>
      )}

      {isPlayer && (
        <>
          <div className="rent-control">
            <button
              type="button"
              disabled={lower === null}
              onClick={() => lower !== null && run({ type: 'SET_RENT', buildingId, rent: lower })}
              aria-label={t('panels.hotel.lower')}
              data-rate-down
            >
              −
            </button>
            <span className="rent-level" data-rate-level={outlook.rate.toFixed(2)}>
              {t('panels.hotel.level', { rate: formatDecimal(outlook.rate, 2), price: formatMoney(outlook.price), income: formatMoney(outlook.revenueAtTarget) })}
            </span>
            <button
              type="button"
              disabled={higher === null}
              onClick={() => higher !== null && run({ type: 'SET_RENT', buildingId, rent: higher })}
              aria-label={t('panels.hotel.raise')}
              data-rate-up
            >
              +
            </button>
          </div>
          <p className="muted rent-options">{[preview(lower), preview(higher)].filter(Boolean).join(' · ')}</p>
        </>
      )}
      <p className="muted">{t('panels.hotel.note')}</p>
    </div>
  );
}
