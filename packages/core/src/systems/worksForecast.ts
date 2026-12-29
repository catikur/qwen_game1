import { WORKS_RULES } from '@capital/content';
import type { WorkId } from '@capital/content';
import { investmentCost } from '../actions';
import type { GameState } from '../types';
import { dayAfter } from './dayAfter';
import { overheadFor, overheadRate } from './economy';
import { worksStatus } from './works';

export interface WorkOption {
  id: WorkId;
  /** İş bugün bitmiş olsaydı yarınki kâr farkı (₺). */
  today: number;
  /** Bugün seçilse `horizonDays` günde getirdiği (₺), inşaat günleri dahil; bedel düşülmemiş. */
  horizon: number;
}

export interface WorksForecast {
  /** Oyuncunun son `paceDays` günde kurduğu bina. Tahmin bu hızın sürdüğünü varsayıyor. */
  builds: number;
  options: WorkOption[];
}

/**
 * Büyük işlerin karttaki rakamları (Tur 133).
 *
 * Yarınki kâr tek başına yanıltıyor: inşaat şirketi yarının defterinde hiç
 * görünmüyor, kulenin kazancı şirket büyüdükçe artıyor. İkisi de oyuncunun ne
 * kadar kurduğuna bağlı ve bunu en iyi kendi son 60 günü söylüyor. O yüzden
 * ikinci rakam: BU HIZLA sürerse iki yüz günde ne getirir.
 *
 * Şirketin büyümesi üç işe üç ayrı yönde dokunuyor (ÖLÇÜM: DURUM, Tur 133):
 *   - Kule: hem yük oranı hem yükün bindiği gider artıyor.
 *   - İnşaat şirketi: bina sayısı sabit hızla gidiyor ama kurulan her bina
 *     şirketle birlikte pahalılaşıyor; harcama da onunla büyüyor.
 *   - Mağaza yenileme: yarın boşta kalan müşteriyi alıyor, ama açılan her
 *     yeni mağaza aynı müşteriyi zaten alacaktı; kazancı büyüdükçe eriyor.
 */
export function worksForecast(state: GameState): WorksForecast {
  const { left } = worksStatus(state);
  const player = state.companies[state.playerCompanyId];
  if (!player) return { builds: 0, options: [] };

  const since = state.time.day - WORKS_RULES.paceDays;
  let builds = 0;
  let spent = 0;
  let owned = 0;
  for (const { companyId, defId, builtDay, unit, acquired } of Object.values(state.buildings)) {
    if (companyId !== player.id) continue;
    owned++;
    if (unit || acquired || builtDay <= since) continue;
    builds++;
    spent += investmentCost(state, player.id, defId);
  }
  // Genç şirkette son 60 gün daha dolmadı.
  const days = Math.max(1, Math.min(WORKS_RULES.paceDays, state.time.day));
  const pace = builds / days;

  const whole = dayAfter(state).profit;
  const finished = (id: WorkId): number =>
    dayAfter(state, `work:${id}`, (copy) => {
      const me = copy.companies[copy.playerCompanyId]!;
      me.works = [...(me.works ?? []), { id, startedDay: 0, readyDay: 0, cost: 0 }];
    }).profit - whole;

  /** İşin çalıştığı günlerin toplamı; `daily(t)`, bugünden `t` gün sonrasının kazancı. */
  const total = (daily: (t: number) => number): number => {
    let sum = 0;
    for (let t = WORKS_RULES.buildDays; t < WORKS_RULES.horizonDays; t++) sum += daily(t);
    return sum;
  };
  /** Bu hızla `t` gün sonra şirketin bugünkünün kaç katı binası var. */
  const growth = (t: number): number => (owned + pace * t) / Math.max(1, owned);

  // Yönetim yükü olmadan bakım ve ücret: kulenin kaldırdığı yük bunun payı.
  const bare = (player.today.upkeep + player.today.wages) / (1 + overheadRate(state, player.id));

  return {
    builds,
    options: left.map((id) => {
      if (id === 'builder') return { id, today: 0, horizon: total((t) => (1 - WORKS_RULES.buildCost) * (spent / days) * growth(t)) };
      const today = finished(id);
      if (id === 'stores') return { id, today, horizon: total((t) => today / growth(t)) };
      return { id, today, horizon: total((t) => bare * growth(t) * overheadFor(state, owned + pace * t)) };
    }),
  };
}
