import { BUILDING_BY_ID, GOALS, getCitySize, scenarioDefFor } from '@capital/content';
import type { GoalDef } from '@capital/content';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { pushNews } from '../news';
import { formatMoney } from '../selectors';
import { defendsByIssue } from './issuance';
import { orderEstimate } from './orders';
import { founderLockFor, freeFloat, sharesHeld, sharesOutstanding } from './equity';
import type { CompanyState, GameState, VictoryKind } from '../types';
import { difficultyOf } from './rules';
import { askPrice, besieges, shieldClaim, underSiege } from './siege';
import { companyPath } from './paths';
import { cityVictoryScale } from './cityType';

/**
 * Hedef merdiveni ve zafer.
 *
 * İlerleme her basamak için 0..1 arası bir sayı; "%62" diyebilmek,
 * "henüz değil" demekten çok daha fazla yön veriyor. Değerlendirme günde
 * bir, milestone kontrolünden sonra koşuyor — zar atmıyor, yalnızca
 * okuyor, yani eklenmesi simülasyonun gidişatını değiştirmiyor.
 */

export interface GoalStatus {
  def: GoalDef;
  /** 0..1; tamamlanmışsa 1. */
  progress: number;
  /** Tamamlandığı gün; tamamlanmadıysa null. */
  completedDay: number | null;
  /** İlerlemenin okunur hâli ("3 / 5 mağaza"). */
  detail: string;
}

function playerOf(state: GameState) {
  return state.companies[state.playerCompanyId]!;
}

function countRoles(state: GameState, roles: string[]): number {
  let count = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== state.playerCompanyId) continue;
    const role = BUILDING_BY_ID[building.defId]?.role;
    if (role && roles.includes(role)) count++;
  }
  return count;
}

/** En güçlü rakip; rakip kalmadıysa null. */
export function leaderRival(state: GameState): CompanyState | null {
  let best: CompanyState | null = null;
  for (const company of Object.values(state.companies)) {
    if (company.isPlayer) continue;
    if (!best || company.netWorth > best.netWorth) best = company;
  }
  return best;
}

/** En güçlü rakibin net değeri; rakip kalmadıysa 0. */
function leaderRivalWorth(state: GameState): number {
  return Math.max(0, leaderRival(state)?.netWorth ?? 0);
}

function rivalCount(state: GameState): number {
  return Object.values(state.companies).filter((c) => !c.isPlayer).length;
}

/** Oyuncunun bir rakipte tuttuğu en büyük pay (0..1). */
function bestRivalStake(state: GameState): number {
  const player = playerOf(state);
  let best = 0;
  for (const [issuerId, count] of Object.entries(player.shares)) {
    if (issuerId === player.id || !count) continue;
    if (!state.companies[issuerId]) continue;
    best = Math.max(best, count / sharesOutstanding(state, issuerId));
  }
  return best;
}

export function victoryNetWorth(state: GameState): number {
  // Büyük şehirde ekonomi de büyük (Tur 21): eşik şehir boyutuyla ölçekli; türüyle de (Tur 76).
  return difficultyOf(state).victoryNetWorth * getCitySize(state.citySize).victoryScale * cityVictoryScale(state);
}

/**
 * Şehirde YARATILAN değer: net değer eksi holding kasasıyla net aktarılan
 * sermaye (Tur 22). Kurucu şehirde aktarım yok, yani net değerin kendisi.
 * Yeni şehre 10 M ₺ getiren oyuncu zafere o 10 M ₺'yle değil, şehirde
 * kurduğuyla ulaşmalı; bekleyen şehirlerin kasaya akan kârı da şehre
 * aktarılınca bu yüzden zafere sayılmıyor.
 */
export function createdValue(state: GameState): number {
  return playerOf(state).netWorth - (state.importedCapital ?? 0);
}

/** Zaferin tek eksiği birincilik (Tur 118): önündeki rakip ve onu geçmenin borsadaki yolu. */
export interface VictoryChase {
  leaderId: string;
  name: string;
  /** Liderin değeri eksi oyuncununki (₺). */
  gap: number;
  /** Oyuncunun değeri / liderinki (0..1). */
  progress: number;
  /** Oyuncunun liderdeki payı (0..1). */
  stake: number;
  /** Bugünkü nakdin yettiği ve piyasada olan pay (0..1); kilitliyse ya da satan yoksa 0. */
  affordable: number;
  /** Liderin hissesi kaç gün daha piyasada değil (kurucu kilidi). */
  lockedDays: number;
}

/** Oyuncu zafere mi oynuyor: oyun sürüyor, tam zafer yok, senaryonun hedefi de başka bir şey değil. */
function towardVictory(state: GameState): boolean {
  // Erken ilandan (Tur 137) sonra tam hedef hâlâ açık.
  if (state.gameOver || (state.victory && state.victory.kind !== 'declared')) return false;
  const run = state.scenario;
  if (!run || run.finishedDay !== undefined) return true;
  const kind = scenarioDefFor(run)?.goal.kind;
  return kind === 'victory' || kind === 'holding' || kind === 'monopoly';
}

/**
 * Zafer eşiğini geçip birinci olamayan oyuncu (Tur 118).
 *
 * Denge testinin kazanılamayan yedi koşusunun yedisi buydu: eşik geçilmiş,
 * Meridyen birkaç milyon önde, oyuncunun değerinin dörtte üçü kasada boş
 * nakit. Baskın bunun sonucu (lider, belirgin geride kalanı hedef alıyor),
 * nedeni değil. Boştaki nakitle liderin hissesini alan yedisini de kazandı:
 * pay liderin büyümesine ve temettüsüne ortak ediyor, yarıyı geçince şirket
 * oyuncunun oluyor, savunmak için hisse çıkaran liderin değeri düşüyor
 * (DURUM, Tur 118). Kural aynı; bu işlev yalnız okuyor, Gündem ve Hedefler
 * paneli gösteriyor. Senaryonun hedefi zafer değilse null: orada tavsiye
 * oyuncuyu hedefinden saptırırdı.
 */
export function victoryChase(state: GameState): VictoryChase | null {
  if (!towardVictory(state)) return null;
  const player = playerOf(state);
  const leader = leaderRival(state);
  if (!leader || createdValue(state) < victoryNetWorth(state) || player.netWorth > leader.netWorth) return null;
  const lock = founderLockFor(state, leader, player.id);
  const lockedDays = lock === undefined ? 0 : Math.max(0, lock - state.time.day);
  const outstanding = sharesOutstanding(state, leader.id);
  const price = askPrice(state, player.id, leader.id);
  const count = lockedDays > 0 || price <= 0 ? 0 : Math.min(freeFloat(state, leader.id), Math.floor(Math.max(0, player.cash) / price));
  return {
    leaderId: leader.id,
    name: leader.name,
    gap: leader.netWorth - player.netWorth,
    progress: Math.max(0, Math.min(1, player.netWorth / Math.max(1, leader.netWorth))),
    stake: sharesHeld(state, player.id, leader.id) / outstanding,
    affordable: count / outstanding,
    lockedDays,
  };
}

export interface TakeoverTarget {
  companyId: string;
  name: string;
  /** Kontrole kalan hissenin bugünkü bedeli (₺). */
  cost: number;
  /** Günlük tavanla en az kaç gün. */
  days: number;
}

/**
 * Parasını karşılayabileceği en büyük rakip (Tur 132).
 *
 * Geç oyunda ağırlığı olan tek hamle rakibin hissesi (Tur 131), ama oyun onu
 * ancak zafer eşiği geçilince öneriyordu (`victoryChase`); nakdin beşte biri
 * o güne kadar kasada bekliyordu. Emir günlere yayılıyor, bu yüzden bütçe
 * kasadaki nakit (borç düşülmüş) + emir sürerken bugünkü kârla kazanılacak
 * para. En pahalısı: küçüğü almak büyüğün parasını bağlamasın. Baskına yeni
 * hisseyle cevap verebilen rakip sayılmıyor: bugünkü bedeli yetmiyor. Süren
 * bir emir varken susuyor. Yalnız okuyor.
 */
export function takeoverTarget(state: GameState): TakeoverTarget | null {
  if (!towardVictory(state) || victoryChase(state)) return null;
  const player = playerOf(state);
  if (player.orders && player.orders.length > 0) return null;
  // Kuşatmaya (Tur 136) cevap vermeden para başka rakibe bağlanmasın; açık kalkanın parası da boşta değil.
  if (underSiege(state) && !state.siege!.shield) return null;
  const idle = player.cash - player.debt - shieldClaim(state);
  if (idle <= 0) return null;
  const income = Math.max(0, player.today.profit);
  let best: TakeoverTarget | null = null;
  for (const company of Object.values(state.companies)) {
    if (company.isPlayer) continue;
    const lock = founderLockFor(state, company, player.id);
    if (lock !== undefined && state.time.day < lock) continue;
    if (defendsByIssue(state, company.id)) continue;
    // Kuşatanın hissesi primli (Tur 136): onu almak kuşatma kartının kararı.
    if (underSiege(state) && besieges(state, company.id)) continue;
    const { need, days, cost, floatShort } = orderEstimate(state, player.id, company.id);
    if (need <= 0 || floatShort || cost <= 0 || cost > idle + days * income) continue;
    if (!best || cost > best.cost) best = { companyId: company.id, name: company.name, cost, days };
  }
  return best;
}

/** Zafer koşulu sağlanıyor mu, sağlanıyorsa hangi yoldan. */
export function victoryReached(state: GameState): VictoryKind | null {
  if (state.gameOver) return null;
  if (rivalCount(state) === 0) return 'monopoly';
  const player = playerOf(state);
  if (createdValue(state) >= victoryNetWorth(state) && player.netWorth > leaderRivalWorth(state)) return 'tycoon';
  return null;
}

function measure(state: GameState, def: GoalDef): { progress: number; detail: string } {
  const player = playerOf(state);
  const clamp = (value: number) => Math.max(0, Math.min(1, value));

  switch (def.kind) {
    case 'outlets': {
      const count = countRoles(state, ['outlet']);
      return {
        progress: clamp(count / def.target),
        detail: tc('core.goals.outletsDetail', { count: Math.min(count, def.target), target: def.target }),
      };
    }
    case 'units': {
      const count = countRoles(state, ['extract', 'process']);
      return {
        progress: clamp(count / def.target),
        detail: tc('core.goals.unitsDetail', { count: Math.min(count, def.target), target: def.target }),
      };
    }
    case 'netWorth': {
      const value = createdValue(state);
      return {
        progress: clamp(value / def.target),
        detail: tc('core.goals.moneyDetail', { value: formatMoney(Math.max(0, value)), target: formatMoney(def.target) }),
      };
    }
    case 'rank': {
      const leader = leaderRivalWorth(state);
      const ahead = player.netWorth > leader;
      return {
        progress: ahead ? 1 : clamp(leader > 0 ? player.netWorth / leader : 1),
        detail: ahead
          ? tc('core.goals.rankAhead')
          : tc('core.goals.rankBehind', { percent: Math.round(clamp(player.netWorth / Math.max(1, leader)) * 100) }),
      };
    }
    case 'rivalStake': {
      const stake = bestRivalStake(state);
      return { progress: clamp(stake / def.target), detail: tc('core.goals.stakeDetail', { percent: Math.round(stake * 100) }) };
    }
    case 'acquisitions': {
      const count = player.acquisitions ?? 0;
      return { progress: clamp(count / def.target), detail: tc('core.goals.acquisitionsDetail', { count, target: def.target }) };
    }
    case 'victory': {
      const target = victoryNetWorth(state);
      if (victoryReached(state)) return { progress: 1, detail: tc('core.goals.victory') };
      const value = createdValue(state);
      const worth = clamp(value / target);
      const leader = leaderRival(state);
      const leaderWorth = Math.max(0, leader?.netWorth ?? 0);
      const rank = player.netWorth > leaderWorth ? 1 : clamp(player.netWorth / Math.max(1, leaderWorth));
      const money = { value: formatMoney(Math.max(0, value)), target: formatMoney(target) };
      // İki koşulun zayıf olanı — ikisi de gerekli.
      return {
        progress: Math.min(worth, rank),
        detail:
          rank < 1 && leader
            ? tc('core.goals.victoryNotFirst', { ...money, name: leader.name, gap: formatMoney(leaderWorth - player.netWorth) })
            : tc('core.goals.moneyDetail', money),
      };
    }
  }
}

/** Merdivenin tamamı, sırasıyla. */
export function goalLadder(state: GameState): GoalStatus[] {
  return GOALS.map((def) => {
    const completedDay = state.goals?.[def.id] ?? null;
    if (completedDay !== null) return { def, progress: 1, completedDay, detail: tc('core.goals.completed') };
    const { progress, detail } = measure(state, def);
    return { def, progress, completedDay: null, detail };
  });
}

/**
 * Senaryonun hedefi şehrin zaferinin ötesindeyse (Tur 39c — Büyük şehir
 * fethi: tekel; Holding: iki şehirde zafer) zafer kaydediliyor ama oyunu
 * durdurmuyor ve ekranı açılmıyor: senaryo sürüyor, sonucu o veriyor.
 */
function victoryDeferred(state: GameState): boolean {
  const run = state.scenario;
  if (!run || run.finishedDay !== undefined) return false;
  const kind = scenarioDefFor(run)?.goal.kind;
  return kind === 'monopoly' || kind === 'holding';
}

/** Sıradaki (ilk tamamlanmamış) basamak; merdiven bittiyse null. */
export function nextGoal(state: GameState): GoalStatus | null {
  return goalLadder(state).find((goal) => goal.completedDay === null) ?? null;
}

/**
 * Zaferi bugünün günüyle kaydeder. Zafere hangi yoldan gidildiği (Tur 61) o
 * günkü defterle donuyor, payları da. Erken ilan edilmiş zafer (Tur 137) tam
 * hedefte aynı kayıtta dönüyor: şehir bir kez kazanılıyor, yolu ilk zaferinki.
 */
export function writeVictory(state: GameState, kind: VictoryKind): void {
  const declared = state.victory;
  const path = companyPath(state);
  state.victory = {
    day: state.time.day,
    kind,
    ...(declared ? { declaredDay: declared.day } : {}),
    path: declared?.path ?? path.path.id,
    shares: declared?.shares ?? path.shares,
    acquisitions: declared?.acquisitions ?? path.acquisitions,
  };
}

/**
 * Günlük değerlendirme: yeni tamamlanan basamakları kaydeder, zaferi ilan
 * eder. Zafer oyunu DURAKLATIR ama bitirmez — ekran açılınca oyuncu
 * serbest oyuna devam edebilir.
 */
export function runGoalTick(state: GameState): void {
  if (state.gameOver) return;
  const done = (state.goals ??= {});

  for (const def of GOALS) {
    if (done[def.id] !== undefined) continue;
    const reached = def.kind === 'victory' ? victoryReached(state) !== null : measure(state, def).progress >= 1;
    if (!reached) continue;
    done[def.id] = state.time.day;
    if (def.kind === 'victory') continue; // zafer kendi haberini veriyor

    const next = GOALS.find((goal) => done[goal.id] === undefined);
    pushNews(
      state,
      'good',
      tc('core.goals.doneTitle', { title: def.title }),
      next ? tc('core.goals.doneNext', { title: next.title, hint: next.hint }) : tc('core.goals.doneLast'),
    );
  }

  if (!state.victory || state.victory.kind === 'declared') {
    const kind = victoryReached(state);
    if (kind) {
      writeVictory(state, kind);
      if (victoryDeferred(state)) state.victory!.dismissed = true;
      else state.time.speed = 0;
      pushNews(
        state,
        'good',
        kind === 'monopoly' ? tc('core.goals.monopolyTitle') : tc('core.goals.tycoonTitle'),
        kind === 'monopoly'
          ? tc('core.goals.monopolyBody')
          : tc('core.goals.tycoonBody', { target: formatMoney(victoryNetWorth(state)) }),
      );
    }
  }
}
