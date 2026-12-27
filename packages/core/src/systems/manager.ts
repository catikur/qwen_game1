import { BUILDINGS, MANAGER_RULES } from '@capital/content';
import { build, buildCost, buyTile, buyoutTile, purchaseBlocker, zoningBlocker } from '../actions';
import { formatMoney } from '../format';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { pushNews } from '../news';
import { dayOfMonth } from '../selectors';
import type { BuildManager, CommandResult, CompanyState, DistrictState, GameState } from '../types';
import { isDistrictOpen, tilePrice } from './city';
import { overheadFor } from './economy';
import { withBuildingIndex } from './buildingIndex';
import { estimateInvestment } from './market';
import { scenarioActive } from './scenario';
import { workDone, worksStatus } from './works';

/**
 * İnşaat müdürü (Tur 134): rutin inşaatın devri.
 *
 * Müdür oyuncunun eliyle aynı eylemleri kullanıyor (`buyTile`, `buyoutTile`,
 * `build`) ve yapı menüsünün tahminini okuyor. Ayrıcalığı yok: aynı arsa
 * fiyatı, aynı imar, üstüne ücret. Oyuncudan farkı her gün bakması.
 *
 * Günde bir bölge: sıra bölgelerde dönüyor. Hem gün hızlı kalıyor (bütün
 * şehri taramak beş kat pahalı) hem de bir bölge bir günde dolmuyor.
 *
 * Günlüğe yalnız kural giriyor (`SET_MANAGER`): binalar günün parçası, tekrar
 * onları kendiliğinden kuruyor.
 *
 * Yalnız oyuncu; bekleyen şehirde de çalışıyor. Senaryo sürerken yok: onun
 * süresi oyuncunun eliyle ölçüldü.
 */

/** Müdürün kurduğu bina türleri: kendi başına kazananlar. Üretim ve dolaylı binalar oyuncunun. */
const OPTIONS = BUILDINGS.filter((def) => def.role === 'outlet' || def.role === 'rental' || def.role === 'hotel');

/** Oyuncunun iki sayısı. */
export type ManagerRule = Pick<BuildManager, 'payback' | 'keep'>;

export interface ManagerPick {
  tileId: number;
  districtId: number;
  defId: string;
  /** Menünün tahmini: günlük kâr. */
  dailyProfit: number;
  /** Arsa + yapı + ücret. */
  cost: number;
  fee: number;
  /** Parselde yıkılacak bir yapı var. */
  buyout: boolean;
}

/** Müdürün baktığı bölgeler. */
export function managerDistricts(state: GameState): DistrictState[] {
  return state.districts.filter((district) => isDistrictOpen(state, district.id) && !MANAGER_RULES.skip.includes(district.archetype));
}

export interface ManagerStatus {
  /** Teklif gelmediyse null. */
  rule: BuildManager | null;
  /** Oyuncunun bina sayısı; teklif `MANAGER_RULES.buildings`te. */
  have: number;
  /** Müdürün altına inmediği kasa (₺): kuralın payı, açık büyük yatırımın bedeli. */
  reserve: number;
}

export function managerStatus(state: GameState): ManagerStatus {
  let have = 0;
  for (const id in state.buildings) if (state.buildings[id]!.companyId === state.playerCompanyId) have++;
  const rule = state.companies[state.playerCompanyId]?.manager ?? null;
  return { rule, have, reserve: rule ? reserveOf(state, rule.keep) : 0 };
}

/** Büyük yatırımın hakkı (Tur 133) açıkken bedeli de ayrılıyor: ayrılmadan ilk iş 16–42 gün bekliyordu. */
function reserveOf(state: GameState, keep: number): number {
  return Math.max(keep * Math.max(0, state.companies[state.playerCompanyId]?.netWorth ?? 0), worksStatus(state).cost ?? 0);
}

/**
 * Bir bina daha, şirketin bütün bakım ve ücretine ne ekliyor (₺/gün). Menü
 * bunu göstermiyor: tek bina için az, müdürün elli binası için şirketin
 * kârını düşürecek kadar çok (ölçüldü: 0,3–0,6 bin, küçük dükkânın yarısı).
 * Müdür bundan az kazanacak binayı kurmuyor; geri dönüş ve sıralama menünün
 * rakamıyla. (Yük geri dönüşten de düşülünce büyüme 180. binadaki tavana
 * varmadan duruyordu: zafer 15 gün geç.)
 */
function burdenOf(state: GameState, player: CompanyState, have: number): number {
  if (workDone(state, player.id, 'tower')) return 0;
  const rate = overheadFor(state, have);
  return ((overheadFor(state, have + 1) - rate) * (player.today.upkeep + player.today.wages)) / (1 + rate);
}

interface ManagerPlot {
  tileId: number;
  price: number;
  buyout: boolean;
}

/** Bölgenin bütçeye sığan en ucuz satılık parseli; ihaledeki, başvurulan ve kamu parseli satılık değil. */
function cheapestPlot(state: GameState, player: CompanyState, districtId: number, budget: number): ManagerPlot | null {
  let plot: ManagerPlot | null = null;
  for (const tile of state.map.tiles) {
    if (tile.kind !== 'plot' || tile.districtId !== districtId || tile.ownerId !== null) continue;
    const price = tilePrice(state, tile.id, player.id);
    if (price <= 0 || price >= budget || (plot && price >= plot.price) || purchaseBlocker(state, tile.id) !== null) continue;
    plot = { tileId: tile.id, price, buyout: tile.structureId !== null };
  }
  return plot;
}

/**
 * Bölgedeki seçimi: en ucuz satılık parselde en çok kazandıran bina. Bedeli
 * kasadaki payı korumalı ve kuralın gününden önce dönmeli; yoksa null.
 */
export function managerPick(state: GameState, districtId: number, rule: ManagerRule): ManagerPick | null {
  const player = state.companies[state.playerCompanyId];
  return player ? pickWithin(state, player, districtId, rule.payback, player.cash - reserveOf(state, rule.keep)) : null;
}

function pickWithin(state: GameState, player: CompanyState, districtId: number, payback: number, budget: number): ManagerPick | null {
  const plot = cheapestPlot(state, player, districtId, budget);
  if (!plot) return null;
  // Yirmi türün tahmini aynı bina sayımını paylaşsın (Tur 21'in hız düzeltmesi).
  return withBuildingIndex(state, () => bestFor(state, player, districtId, plot, budget, payback));
}

export interface ManagerPreview {
  /** Bugün kurala uyan bölgelerin seçimleri, en kazançlısı başta. */
  picks: ManagerPick[];
  /** Kurala uyan bina var ama kasadaki payın üstündeki para yetmiyor. */
  short: boolean;
}

/** Kural bugün ne yapardı (panel): müdür bölgelere sırayla gidiyor, burada hepsi birden. */
export function managerPreview(state: GameState, rule: ManagerRule): ManagerPreview {
  const player = state.companies[state.playerCompanyId];
  if (!player) return { picks: [], short: false };
  const budget = player.cash - reserveOf(state, rule.keep);
  const within = (limit: number): ManagerPick[] =>
    managerDistricts(state)
      .map((district) => pickWithin(state, player, district.id, rule.payback, limit))
      .filter((pick) => pick !== null)
      .sort((a, b) => b.dailyProfit - a.dailyProfit);
  const picks = within(budget);
  return { picks, short: picks.length === 0 && within(Infinity).length > 0 };
}

function bestFor(state: GameState, player: CompanyState, districtId: number, plot: ManagerPlot, budget: number, payback: number): ManagerPick | null {
  const burden = burdenOf(state, player, managerStatus(state).have);
  let best: ManagerPick | null = null;
  for (const def of OPTIONS) {
    if (player.netWorth < def.unlockNetWorth || zoningBlocker(state, districtId, def.id) !== null) continue;
    const price = buildCost(state, player.id, def.id);
    const fee = Math.round(price * MANAGER_RULES.fee);
    const cost = plot.price + price + fee;
    if (cost > budget) continue;
    const estimate = estimateInvestment(state, districtId, def.id, player.id, plot.tileId);
    if (!estimate?.direct || estimate.dailyProfit <= burden || cost > estimate.dailyProfit * payback) continue;
    if (best && estimate.dailyProfit <= best.dailyProfit) continue;
    best = { tileId: plot.tileId, districtId, defId: def.id, dailyProfit: estimate.dailyProfit, cost, fee, buyout: plot.buyout };
  }
  return best;
}

/** Günün sonunda, bankadan sonra: teklif, özet ve bugünün binası. */
export function runManagerTick(state: GameState): void {
  const player = state.companies[state.playerCompanyId];
  if (!player || state.gameOver || scenarioActive(state)) return;
  const { rule, have } = managerStatus(state);
  if (!rule) {
    if (have < MANAGER_RULES.buildings) return;
    player.manager = { sinceDay: state.time.day, on: false, ...MANAGER_RULES.start, built: 0, spent: 0, month: { built: 0, spent: 0 }, recent: [] };
    pushNews(state, 'good', tc('core.manager.offerTitle'), tc('core.manager.offerBody', { count: MANAGER_RULES.buildings }));
    return;
  }

  // Ay başında geçen ayın özeti: bina başına haber akışı boğardı.
  if (rule.month.built > 0 && dayOfMonth(state.time.day) === 1) {
    const { built, spent } = rule.month;
    pushNews(state, 'neutral', tc('core.manager.digestTitle', { count: built }), tc('core.manager.digestBody', { cost: formatMoney(spent) }));
    rule.month = { built: 0, spent: 0 };
  }
  if (!rule.on) return;

  const districts = managerDistricts(state);
  if (districts.length === 0) return;
  const pick = managerPick(state, districts[state.time.day % districts.length]!.id, rule);
  if (!pick) return;
  // Bedel yukarıda sayıldı; arsa alındıysa bina da kuruluyor.
  const bought = pick.buyout ? buyoutTile(state, player.id, pick.tileId) : buyTile(state, player.id, pick.tileId);
  if (!bought.ok || !build(state, player.id, pick.tileId, pick.defId).ok) return;
  player.cash -= pick.fee;
  rule.built += 1;
  rule.spent += pick.cost;
  rule.month.built += 1;
  rule.month.spent += pick.cost;
  rule.recent = [{ day: state.time.day, defId: pick.defId, districtId: pick.districtId, tileId: pick.tileId, cost: pick.cost }, ...rule.recent].slice(0, MANAGER_RULES.recent);
}

/** Oyuncunun kuralı (`SET_MANAGER`). Günlükten de geliyor: sayılar listeden olmalı. */
export function setManager(state: GameState, companyId: string, change: { on: boolean; payback: number; keep: number }): CommandResult {
  const player = state.companies[companyId];
  if (scenarioActive(state)) return { ok: false, reason: tc('core.manager.scenario') };
  if (!player?.manager) return { ok: false, reason: tc('core.manager.tooSoon', { count: MANAGER_RULES.buildings }) };
  const { on, payback, keep } = change;
  if (typeof on !== 'boolean' || !(MANAGER_RULES.paybacks as readonly number[]).includes(payback) || !(MANAGER_RULES.keeps as readonly number[]).includes(keep)) {
    return { ok: false, reason: tc('core.manager.badRule') };
  }
  player.manager = { ...player.manager, seen: true, on, payback, keep };
  return { ok: true };
}
