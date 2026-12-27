import { CLAIM } from '@capital/content';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { formatMoney } from '../format';
import { pushNews } from '../news';
import type { CommandResult, GameState } from '../types';
import { createdValue, leaderRival, victoryNetWorth, writeVictory } from './goals';
import { scenarioActive } from './scenario';
import { underSiege } from './siege';

/**
 * Erken zafer (Tur 137): kuşatmayı atlatıp açık ara öne geçen oyuncu şehri
 * hedefin yarısında bitirebiliyor. Kuşatmadan sonra karar kalmıyordu ama
 * tam hedefe ortalama 109 gün vardı.
 *
 * Hak bir kez kazanılıyor (`claimDay`) ve kalıyor; ilanı oyuncu birinci
 * sırada olduğu istediği gün yapıyor. Ortak bir saldırı sürerken ne hak var
 * ne ilan: saldırıdan zaferle kaçılmasın. Ligde yok, koşunun sonu orada
 * haftanın son günü; senaryonun da kendi hedefi var.
 */
export interface ClaimStatus {
  /** Hak kazanıldı. */
  earned: boolean;
  /** Şehrin bir numarası; tam zafer gibi ilan da bunu istiyor. */
  first: boolean;
  /** Bugün ilan edilebilir. */
  open: boolean;
  /** Şehirde yaratılan değer / zafer hedefi. */
  share: number;
  /**
   * Şirketin değeri / en güçlü rakibinki. Hak kalıcı olduğu için holding
   * kasasından gelen para sayılmıyor: bir günlüğüne getirilen parayla
   * kazanılıyordu.
   */
  lead: number;
  /** En güçlü rakibin adı. */
  rival: string;
  /** Süren ortak saldırı. */
  threat: 'siege' | 'consortium' | null;
  /** Tam hedefe kalan (₺). */
  left: number;
}

/** Hakkın bugünkü durumu; bu oyunda erken ilan yoksa ya da zafer yazıldıysa null. */
export function claimStatus(state: GameState): ClaimStatus | null {
  const player = state.companies[state.playerCompanyId];
  if (!player || state.gameOver || state.victory || state.league || scenarioActive(state)) return null;
  const rival = leaderRival(state);
  // Rakip kalmadıysa gün sonunda tekel.
  if (!rival) return null;
  const target = victoryNetWorth(state);
  const value = createdValue(state);
  const threat = underSiege(state) ? 'siege' : state.consortium ? 'consortium' : null;
  const earned = state.claimDay !== undefined;
  const first = player.netWorth > rival.netWorth;
  return {
    earned,
    first,
    open: earned && first && threat === null,
    share: value / target,
    lead: Math.min(player.netWorth, value) / Math.max(1, rival.netWorth),
    rival: rival.name,
    threat,
    left: Math.max(0, target - value),
  };
}

/** Günün sonunda, hedef adımından sonra: koşullar tamamsa hak. */
export function runClaimTick(state: GameState): void {
  const status = claimStatus(state);
  if (!status || status.earned || status.threat || status.share < CLAIM.at || status.lead < CLAIM.lead) return;
  state.claimDay = state.time.day;
  pushNews(state, 'good', tc('core.claim.earnedTitle'), tc('core.claim.earnedBody', { rival: status.rival }));
}

/** Oyuncunun ilanı (`DECLARE_VICTORY`). */
export function declareVictory(state: GameState): CommandResult {
  const status = claimStatus(state);
  if (!status?.earned) return { ok: false, reason: tc('core.claim.none') };
  if (status.threat) return { ok: false, reason: tc('core.claim.threat') };
  if (!status.first) return { ok: false, reason: tc('core.claim.behind', { rival: status.rival }) };
  writeVictory(state, 'declared');
  state.time.speed = 0;
  pushNews(state, 'good', tc('core.claim.declaredTitle'), tc('core.claim.declaredBody', { left: formatMoney(status.left) }));
  return { ok: true };
}
