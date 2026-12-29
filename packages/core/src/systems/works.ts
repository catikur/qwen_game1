import { WORKS, WORKS_RULES, WORK_BY_ID } from '@capital/content';
import type { BuildingDef, WorkId } from '@capital/content';
import { formatMoney } from '../format';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { pushNews } from '../news';
import type { CommandResult, CompanyState, CompanyWork, GameState } from '../types';
import { BUILDING_BOOK_RATIO } from './city';
import { createdValue, victoryNetWorth } from './goals';
import { scenarioActive } from './scenario';
import { shieldClaim } from './siege';

/**
 * Büyük yatırım (Tur 133): büyüyen şirket üç büyük işten ikisini yapıyor.
 *
 * Etkiler üç yerde okunuyor: yönetim yükü (`overheadRate`), yapı bedeli
 * (`investmentCost`) ve mağaza kapasitesi (`outletCapacity`). Üçünün sorduğu
 * tek soru `workDone`: iş bitti mi. İnşaat sürerken hiçbiri değişmiyor.
 *
 * Yalnız oyuncu. Senaryo sürerken yok: onun dersi ve süresi kendi kurallarıyla
 * ölçüldü; bitince şehir serbest oyuna dönüyor ve hak orada da açılıyor.
 */

/** Bu şirketin işi bitti mi? Etki bittiği gün başlıyor. */
export function workDone(state: GameState, companyId: string, id: WorkId): boolean {
  const works = state.companies[companyId]?.works;
  return works !== undefined && works.some((work) => work.id === id && state.time.day >= work.readyDay);
}

/** Mağazanın günlük kapasitesi: yenileme bitince artıyor. */
export function outletCapacity(state: GameState, companyId: string, def: BuildingDef): number {
  return workDone(state, companyId, 'stores') ? def.capacity * WORKS_RULES.capacity : def.capacity;
}

/** Büyük işlerin defterdeki değeri; binalarınkiyle aynı pay. */
export function worksBook(company: CompanyState): number {
  let paid = 0;
  for (const work of company.works ?? []) paid += work.cost;
  return paid * BUILDING_BOOK_RATIO;
}

export interface WorksStatus {
  /** Kullanılmayı bekleyen hak var. */
  open: boolean;
  /** Açık hakkın bedeli (₺); hak yoksa null. */
  cost: number | null;
  /** Sıradaki hakkı açacak değer (₺); hak açıksa ya da kalmadıysa null. */
  nextAt: number | null;
  affordable: boolean;
  /** Yapılmamış işler; hak kalmadıysa boş. */
  left: WorkId[];
  works: CompanyWork[];
}

export function worksStatus(state: GameState): WorksStatus {
  const player = state.companies[state.playerCompanyId];
  const works = player?.works ?? [];
  const right = WORKS_RULES.rights[works.length];
  if (!player || !right || scenarioActive(state) || state.gameOver) {
    return { open: false, cost: null, nextAt: null, affordable: false, left: [], works };
  }
  const left = WORKS.map((work) => work.id).filter((id) => !works.some((work) => work.id === id));
  const line = victoryNetWorth(state);
  if ((player.workRights ?? 0) <= works.length) {
    return { open: false, cost: null, nextAt: right.at * line, affordable: false, left, works };
  }
  const cost = right.cost * line;
  return { open: true, cost, nextAt: null, affordable: player.cash - shieldClaim(state) >= cost, left, works };
}

/**
 * Günün net değerinden sonra: eşiği geçen şirkete hak. Kazanılan hak
 * kalıyor; bir kriz haftası ya da hakkın kendi bedeli onu geri almıyor.
 */
export function runWorkRightsTick(state: GameState): void {
  const player = state.companies[state.playerCompanyId];
  if (!player || scenarioActive(state)) return;
  const value = createdValue(state) / victoryNetWorth(state);
  let rights = player.workRights ?? 0;
  while (rights < WORKS_RULES.rights.length && value >= WORKS_RULES.rights[rights]!.at) rights++;
  if (rights > (player.workRights ?? 0)) player.workRights = rights;
}

/** Bugün biten işin haberi; bekleyen şehirde de. */
export function runWorksTick(state: GameState): void {
  for (const work of state.companies[state.playerCompanyId]?.works ?? []) {
    if (work.readyDay !== state.time.day) continue;
    const def = WORK_BY_ID.get(work.id);
    if (def) pushNews(state, 'good', tc('core.works.readyTitle', { name: def.name }), def.effect);
  }
}

/** Oyuncunun seçimi (`START_WORK`). */
export function startWork(state: GameState, companyId: string, workId: string): CommandResult {
  const player = state.companies[companyId];
  const def = WORK_BY_ID.get(workId);
  if (!player || !def) return { ok: false, reason: tc('core.works.unknown') };
  const { open, cost, nextAt, affordable, left } = worksStatus(state);
  if (!open || cost === null) {
    return { ok: false, reason: nextAt === null ? tc('core.works.none') : tc('core.works.tooSoon', { value: formatMoney(nextAt) }) };
  }
  if (!left.includes(def.id)) return { ok: false, reason: tc('core.works.taken', { name: def.name }) };
  if (!affordable) {
    // Kasada para var ama açık kalkana (Tur 136) ayrılı.
    const key = player.cash >= cost ? 'core.works.shielded' : 'core.works.noCash';
    return { ok: false, reason: tc(key, { name: def.name, cost: formatMoney(cost), claim: formatMoney(shieldClaim(state)) }) };
  }

  player.cash -= cost;
  player.works = [...(player.works ?? []), { id: def.id, startedDay: state.time.day, readyDay: state.time.day + WORKS_RULES.buildDays, cost }];
  pushNews(state, 'neutral', tc('core.works.startedTitle', { name: def.name }), tc('core.works.startedBody', { days: WORKS_RULES.buildDays, cost: formatMoney(cost) }));
  return { ok: true };
}
