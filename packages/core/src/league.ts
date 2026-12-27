import { BUILDINGS, BUILDING_BY_ID, CATEGORIES, CEO_BY_ID, COUNCIL, CONSORTIUM, CRISES, CRISIS_BY_ID, CRISIS_TIMING, ENERGY, ERAS, EVENTS, SECTOR_EVENTS, CONSUMER_CATEGORIES, FAD, GOOD_BY_ID, GOODS_BY_CATEGORY, MANAGER_RULES, MODIFIER_RULES, PROJECTS, PROJECT_TIMING, REAL_ESTATE, RELATION, RIVAL_CEOS, SEASONS, SIEGE, TEMPERAMENTS, TOURISM, TOURISM_EVENTS, TREND, WORKS } from '@capital/content';
import type { CategoryId } from '@capital/content';
import { GameEngine } from './engine';
import { formatMoney } from './selectors';
import { LEAGUE_DAILY_DAYS, LEAGUE_RULES_FROM, LEAGUE_RULE_ROTATION, LEAGUE_SAMPLE_DAYS, leagueBoardKind, leagueLength } from './systems/league';
import { build, buyTile, investmentCost } from './actions';
import { isDistrictOpen, isPurchasable, recomputeNetWorth } from './systems/city';
import { bookValue, buyShares, runTakeoverTick, sellShares, sharePrice, sharesHeld, sharesOutstanding } from './systems/equity';
import { settleTakeover, takeoverTerms, takeoverUnits } from './systems/takeover';
import { runWorkRightsTick, startWork, worksStatus } from './systems/works';
import { createdValue, victoryNetWorth } from './systems/goals';
import { placeTakeoverOrder, runOrderTick } from './systems/orders';
import { issueQuote, issueShares } from './systems/issuance';
import { runSiegeTick, setShield } from './systems/siegeDay';
import { siegeOutlook } from './systems/siegeOutlook';
import { managerStatus, runManagerOffer, runManagerTick, setManager } from './systems/manager';
import { runConsortiumTick } from './systems/consortium';
import { fadSchedule, livingDemand, seasonMultiplier, trendAt } from './systems/living';
import { goodShares } from './systems/demand';
import { WIDE_ACCESS, estimateInvestment, outletAccess, runMarketTick } from './systems/market';
import { sourceOf } from './systems/paths';
import { FREIGHT, acceptFreight, runFreightTick } from './systems/freight';
import { energyPrice, lockFuel } from './systems/energy';
import { runRealEstateTick, setRent } from './systems/realestate';
import { isHotel, tourismDemand, tourismEventWindow } from './systems/tourism';
import { tryHotelMove } from './systems/npc';
import { makeAmends, noteRelation, runRelationsTick, temperamentOf } from './systems/relations';
import { revengeDay } from './systems/rivalry';
import { generateMotions, runCouncilTick } from './systems/council';
import { runCrisisTick, untreatedShare } from './systems/economy';
import { collectEventModifiers } from './systems/events';
import { runAuctionTick } from './systems/auction';
import { rivalProfiles } from './profiles';
import { DISTRIBUTION_RELIEF } from './systems/buildingIndex';
import { FREIGHT_SHARE, resetDailyLedgers, runProductionTick } from './systems/supply';
import { contributeToProject, projectAttraction, projectDistrictDemand, projectSite, projectUpkeep, runProjectTick } from './systems/projects';
import { createNewGame } from './worldgen';
import type { GameCommand, GameState, LoggedCommand, ProjectState } from './types';

/**
 * Lig koşu kodu ve tekrar doğrulaması (kural ve takvim: systems/league).
 *
 * GÜVEN MODELİ (Tur 31). Sunucu yok: tablo claude.ai'nin paylaşılan
 * deposunda, her kişi yalnızca kendi satırına yazabiliyor ama satırın
 * içeriği tamamen onun tarayıcısından geliyor. Bu yüzden satıra değil
 * KANITA güveniliyor: her tarayıcı her koşuyu kendisi yeniden oynatıyor ve
 * sıralama yalnızca kendi tekrarının bulduğu skorla yapılıyor. Satırın
 * beyan ettiği skor, ad, CEO ve eğri sıralamaya hiç girmiyor; gösterilen
 * her şey doğrulanmış koşunun kendisinden.
 *
 * Bu modelin yapamadığı tek şey kopyayı önlemek: koşu kodu tabloda açık,
 * biri başkasının koşusunu kendi satırına yazabilir (şirket adı simülasyonu
 * değiştirmediği için adı da değiştirebilir). Aynı eğri ve skor "aynı koşu"
 * diye işaretleniyor ve tabloda bir kez sayılıyor; hangisinin önce
 * gönderildiğini ise yalnızca satırın kendi beyan ettiği zaman söylüyor.
 */

// ---------------------------------------------------------------- koşu kodu

export interface LeagueRun {
  /** 1: Tur 17 · 2: simülasyon parmak izi (Tur 31). */
  version: 1 | 2;
  /** Tablonun kimliği: hafta ("2026-W43") ya da Tur 53'ten beri gün ("2026-10-22", günün koşusu). */
  weekId: string;
  ceoId: string | null;
  companyName: string;
  score: number;
  /** Net değer eğrisi — hayalet karşılaştırması için; tekrarla birebir tutmalı. */
  curve: number[];
  log: LoggedCommand[];
  /** Koşunun oynandığı simülasyonun parmak izi (`simFingerprint`); v1'de yok. */
  sim?: string;
}

/** Kod ve günlük sınırları: bozuk ya da kötü niyetli bir satır kimsenin tarayıcısını kilitlemesin. */
export const RUN_LIMITS = {
  /** Kodun karakter sınırı (base64). Gerçek bir koşu ~10–300 bin karakter. */
  codeLength: 1_200_000,
  /** Günlükteki komut sınırı. Vekil 360 günde ~200, yoğun bir oyuncu birkaç bin. */
  logEntries: 12_000,
  nameLength: 40,
} as const;

/**
 * Günlüğe girebilecek komutlar. Tanımadığı türü taşıyan kod reddediliyor:
 * motor da reddederdi, ama sınırın kod çözülürken çizilmesi tekrarın hiç
 * başlamaması demek.
 *
 * Her komut türü burada: listede olmayan yeni komut derlenmiyor. Tur 134'te
 * müdürün komutu eksik kalmıştı, onu tutan her koşunun kodu "bozuk" sayılıyordu.
 */
const LOG_COMMANDS: Record<GameCommand['type'], boolean> = {
  ACCEPT_CONTRACT: true,
  ACCEPT_FREIGHT: true,
  BUILD: true,
  BUYOUT_TILE: true,
  BUY_SHARES: true,
  BUY_TILE: true,
  CANCEL_FREIGHT: true,
  CANCEL_TAKEOVER_ORDER: true,
  CHOOSE_CARD: true,
  CLAIM_BUBBLE: true,
  CLAIM_QUEST: true,
  CONTRIBUTE_PROJECT: true,
  DECLINE_CONTRACT: true,
  DECLINE_FREIGHT: true,
  DEMOLISH: true,
  HOLDING_TRANSFER: true,
  ISSUE_SHARES: true,
  LOBBY: true,
  LOCK_FUEL: true,
  MAKE_AMENDS: true,
  OPEN_CITY: true,
  PLACE_BID: true,
  PLACE_TAKEOVER_ORDER: true,
  RENAME_COMPANY: true,
  REPAY_LOAN: true,
  REQUEST_RENEWAL: true,
  RESPOND_UNION: true,
  SELL_SHARES: true,
  SELL_TILE: true,
  SETTLE_TAKEOVER: true,
  SET_AUTO_PRICE: true,
  SET_FLAG: true,
  SET_FOCUS: true,
  SET_MANAGER: true,
  SET_PRICE_MULTIPLIER: true,
  SET_RENT: true,
  SET_SHIELD: true,
  SET_STOCK: true,
  SET_WAGE_POLICY: true,
  START_WORK: true,
  SWITCH_CITY: true,
  TAKE_LOAN: true,
  // Simülasyonu değiştirmeyenler (`isLoggable`) ve ligde kapalı olanlar: senaryo, ikinci şehir, hat, erken zafer.
  SET_SPEED: false,
  TOGGLE_PAUSE: false,
  DECLARE_VICTORY: false,
  DISMISS_VICTORY: false,
  DISMISS_LEAGUE: false,
  DISMISS_SCENARIO: false,
  CLAIM_LEGACY: false,
  SET_CITY_DIRECTIVE: false,
  CLOSE_CITY: false,
  OPEN_LINE: false,
  SET_LINE_TRUCKS: false,
  SET_LINE_BUY: false,
  CLOSE_LINE: false,
};
const LOGGABLE: ReadonlySet<string> = new Set(Object.entries(LOG_COMMANDS).filter(([, allowed]) => allowed).map(([type]) => type));

/** Eğrinin en çok örneği: koşunun uzunluğundan (gün 90, hafta 360). */
const curveMax = (id: string): number => Math.floor(leagueLength(id) / LEAGUE_SAMPLE_DAYS) + 1;

export function runFromState(state: GameState): LeagueRun | null {
  const league = state.league;
  if (!league || league.score === undefined) return null;
  const player = state.companies[state.playerCompanyId]!;
  return {
    version: 2,
    weekId: league.weekId,
    ceoId: player.ceoId,
    companyName: player.name,
    score: league.score,
    curve: league.curve,
    log: state.commandLog ?? [],
    sim: simFingerprint(),
  };
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(code: string): string {
  const binary = atob(code);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeRun(run: LeagueRun): string {
  return `CF1.${toBase64(JSON.stringify(run))}`;
}

export type DecodeError = 'unreadable' | 'tooLarge' | 'malformed';

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Yapı denetimi: her alan beklenen türde ve sınırda mı? */
function wellFormed(raw: unknown): raw is LeagueRun {
  if (!raw || typeof raw !== 'object') return false;
  const run = raw as Record<string, unknown>;
  if (run['version'] !== 1 && run['version'] !== 2) return false;
  const id = run['weekId'];
  if (typeof id !== 'string' || leagueBoardKind(id) === null) return false;
  const length = leagueLength(id);
  const ceoId = run['ceoId'];
  if (ceoId !== null && (typeof ceoId !== 'string' || !CEO_BY_ID[ceoId])) return false;
  const name = run['companyName'];
  if (typeof name !== 'string' || name.length === 0 || name.length > RUN_LIMITS.nameLength) return false;
  if (!finite(run['score']) || (run['score'] as number) < 0) return false;
  const curve = run['curve'];
  if (!Array.isArray(curve) || curve.length > curveMax(id) || !curve.every(finite)) return false;
  if (run['sim'] !== undefined && (typeof run['sim'] !== 'string' || run['sim'].length > 32)) return false;
  const log = run['log'];
  if (!Array.isArray(log) || log.length > RUN_LIMITS.logEntries) return false;
  for (const entry of log) {
    if (!Array.isArray(entry) || entry.length !== 2) return false;
    const [day, command] = entry as [unknown, unknown];
    if (!Number.isInteger(day) || (day as number) < 0 || (day as number) > length) return false;
    if (!command || typeof command !== 'object' || Array.isArray(command)) return false;
    const type = (command as { type?: unknown }).type;
    if (typeof type !== 'string' || !LOGGABLE.has(type)) return false;
  }
  return true;
}

/** Kodu çözer; reddederse nedeniyle. */
export function decodeRunChecked(code: string): { run: LeagueRun } | { error: DecodeError } {
  const trimmed = code.trim();
  if (trimmed.length > RUN_LIMITS.codeLength) return { error: 'tooLarge' };
  if (!trimmed.startsWith('CF1.')) return { error: 'unreadable' };
  let raw: unknown;
  try {
    raw = JSON.parse(fromBase64(trimmed.slice(4)));
  } catch {
    return { error: 'unreadable' };
  }
  return wellFormed(raw) ? { run: raw } : { error: 'malformed' };
}

export function decodeRun(code: string): LeagueRun | null {
  const decoded = decodeRunChecked(code);
  return 'run' in decoded ? decoded.run : null;
}

// ---------------------------------------------------------------- parmak izi

let fingerprint: string | null = null;

/**
 * Simülasyonun parmak izi (Tur 31).
 *
 * Oyun güncellenince simülasyon değişebiliyor (Tur 29'un deri zinciri,
 * Tur 30'un yaşayan şehirleri) ve haftanın ortasında oynanmış dürüst bir
 * koşu yeni sürümde tutmayabiliyor. O koşu sahte değil, eski. Ayırt etmek
 * için her koşu oynandığı simülasyonun izini taşıyor: sabit bir dünyada
 * 60 gün, durumun sayısal izdüşümünün özeti. Metinler (haber, ad) izin
 * dışında — dil değişince iz değişmesin. Sürüm sayacı elle artırılsaydı
 * unutulurdu; iz kendiliğinden değişiyor.
 */
export function simFingerprint(): string {
  fingerprint ??= computeSimFingerprint();
  return fingerprint;
}

const FINGERPRINT_DAYS = 60;

function fingerprintWorld(): GameEngine {
  return new GameEngine(createNewGame({ seed: 20_261_013, companyName: 'Parmak İzi', league: { weekId: '2000-W01' } }));
}

/**
 * Kural yoklaması (Tur 53): haftanın kuralı lig koşusunu değiştiriyor, ama
 * izin dünyası kuralsız bir hafta. Kuralların hepsiyle küçük bir dünya ilk
 * günlerinde izin yanında koşuyor (arsa fiyatı ve imar takvimi, kuruluş
 * kredisi ve faizi, rakiplerin yatırımı); kuralların değerleri, sırası ve
 * günün koşusunun uzunluğu da izde. Fırtınaların ilk krizi bu günlere
 * düşmüyor: onun takvimi değerlerinden.
 */
const RULE_PROBE_DAYS = 15;

function ruleProbeWorld(): GameEngine {
  return new GameEngine(createNewGame({ seed: 20_261_013, companyName: 'Parmak İzi', modifiers: LEAGUE_RULE_ROTATION }));
}

/** İzin ve kural yoklamasının bir günü. */
function fingerprintDay(engine: GameEngine, probe: GameEngine, day: number): void {
  fingerprintStep(engine, day);
  if (day <= RULE_PROBE_DAYS) fingerprintStep(probe, day);
}

function ruleProbeParts(probe: GameState): string[] {
  const parts = [`rules:${JSON.stringify({ MODIFIER_RULES, LEAGUE_RULE_ROTATION, LEAGUE_RULES_FROM, LEAGUE_DAILY_DAYS })}`];
  parts.push(`rule-world:${probe.time.day}:${probe.rng.s}:${probe.districts.map((district) => district.opensOnDay ?? '-').join(',')}`);
  for (const id of Object.keys(probe.companies).sort()) {
    const c = probe.companies[id]!;
    parts.push(`rule-${id}:${Math.round(c.cash)}:${Math.round(c.netWorth)}`);
  }
  for (const id of Object.keys(probe.buildings).sort()) {
    const b = probe.buildings[id]!;
    parts.push(`rule-${b.defId}@${b.tileId}:${b.companyId}`);
  }
  return parts;
}

/**
 * İz senaryosu: boşta bir dünya değil, fırsatları da işleten küçük bir oyun.
 * Balon ve görev ödülleri lig skorunu değiştirebiliyor; boşta dünyada mağaza
 * olmadığı için balon çıkmıyor, ödül de alınmıyordu. Takvimleri ya da
 * ödülleri değişince iz değişmezse dürüst bir koşu tekrarda sahte sayılırdı
 * (sürüm farkı yerine). İlk gün tek bir bakkal, sonra her balon ve her
 * tamamlanan görev alınıyor (Codex #63).
 */
function fingerprintStep(engine: GameEngine, day: number): void {
  const state = engine.getState();
  if (day === 1) {
    for (const tile of state.map.tiles) {
      if (!isPurchasable(tile) || tile.structureId || tile.buildingId) continue;
      if (!engine.dispatch({ type: 'BUY_TILE', tileId: tile.id }).ok) continue;
      if (engine.dispatch({ type: 'BUILD', tileId: tile.id, defId: 'corner_shop' }).ok) break;
    }
  }
  if (state.bubble) engine.dispatch({ type: 'CLAIM_BUBBLE' });
  state.quests?.items.forEach((quest, index) => {
    if (quest.doneDay !== undefined && !quest.claimed) engine.dispatch({ type: 'CLAIM_QUEST', index });
  });
  engine.runDay();
}

/**
 * Geç oyun sondası (Tur 37d): 60 günlük iz şehir projesine (210. günden)
 * ve konsorsiyuma (300. günden) ulaşmıyor; takvimleri izde ama işleyişleri
 * değil. İzin son durumunun kopyasında saat ileri alınıp ikisi doğrudan
 * işletiliyor (proje: aç, oyuncu katkısı, kapanış, bitiş; konsorsiyum:
 * kuruluş, ortak alım) ve sonuçları ize giriyor. Canlı pazarın uzak günleri
 * ve üç sistemin ayarları da örnekleniyor (Codex #64). Kopyada çalışıyor,
 * izin durumuna dokunmuyor; metin değil sayı (dilden bağımsız).
 */
function lateGameProbe(state: GameState): string[] {
  const parts: string[] = [];
  const clone = (): GameState => JSON.parse(JSON.stringify(state)) as GameState;

  // Saha kuralı her proje için: yoklama tek projeyi açıyor, takvim ise
  // herhangi birini açabilir (Codex #64). Bugün ve bir proje bittikten sonra.
  const sites = (world: GameState): string =>
    PROJECTS.map((def) => `${def.id}@${projectSite(world, def.id)?.tileId ?? '-'}`).join(',');
  const fresh = clone();
  delete fresh.project;
  parts.push(`sites:${sites(fresh)}`);

  const p = clone();
  delete p.project;
  p.nextProjectDay = p.time.day;
  runProjectTick(p);
  // `delete` daraltmasını aş: proje adımı alanı yeniden dolduruyor.
  const project = p.project as ProjectState | undefined;
  if (project) {
    p.companies[p.playerCompanyId]!.cash += 1_000_000;
    contributeToProject(p, 400_000);
    for (const day of [project.openedDay + 3, project.openedDay + 10, project.closesDay, project.doneDay]) {
      p.time.day = day;
      runProjectTick(p);
    }
  }
  const done = p.cityProjects?.[0];
  parts.push(`probe-project:${project?.defId ?? '-'}:${project?.tileId ?? '-'}:${done?.sponsorId ?? '-'}`);
  for (const entry of projectDistrictDemand(p)) parts.push(`${entry.districtId}:${JSON.stringify(entry.multipliers)}`);
  if (done) {
    parts.push(`privilege:${projectUpkeep(p, p.playerCompanyId, done.districtId)}:${projectAttraction(p, p.playerCompanyId, done.districtId)}`);
  }
  parts.push(`brand:${JSON.stringify(p.companies[p.playerCompanyId]!.brand)}`);
  parts.push(`land:${Math.round(p.map.tiles.reduce((sum, tile) => sum + tile.landValue, 0))}`);
  parts.push(`sites-after:${sites(p)}`);

  const c = clone();
  c.time.day = Math.max(c.time.day, CONSORTIUM.earliestDay) + CONSORTIUM.idleDays + 1;
  const me = c.companies[c.playerCompanyId]!;
  const top = Math.max(0, ...Object.values(c.companies).filter((company) => !company.isPlayer).map((company) => company.netWorth));
  const lift = Math.max(0, top * (CONSORTIUM.leadRatio + 0.2) - me.netWorth);
  me.cash += lift;
  me.netWorth += lift;
  // 60. günde rakiplerin kasası üye tabanının altında: alımın bedeli ödenebilsin.
  for (const company of Object.values(c.companies)) if (!company.isPlayer) company.cash += 2_000_000;
  runConsortiumTick(c);
  const formed = c.consortium;
  if (formed) {
    for (const day of [formed.startsDay, formed.startsDay + 1]) {
      c.time.day = day;
      runConsortiumTick(c);
    }
  }
  const stakes = Object.keys(c.companies).sort().map((id) => c.companies[id]!.shares[c.playerCompanyId] ?? 0);
  parts.push(`probe-consortium:${formed?.leaderId ?? '-'}:${formed?.memberIds.join(',') ?? '-'}:${stakes.join(',')}`);

  // Moda etkisi: ilk moda izin 60 gününden sonra başlıyor. Kopyada moda
  // gününe geçip kategori talebi ve moda kategorisinin ürün payları — ayar
  // değil uygulanan etki (Codex #64).
  const f = clone();
  const firstFad = fadSchedule(f.meta.seed, f.time.day).next;
  f.time.day = firstFad.startDay;
  const fadCategory = GOOD_BY_ID[firstFad.goodId]?.category;
  parts.push(`fad-demand:${CONSUMER_CATEGORIES.map((category) => livingDemand(f, category).toFixed(6)).join(',')}`);
  if (fadCategory) {
    const shares = goodShares('downtown', fadCategory as CategoryId, firstFad.goodId);
    parts.push(`fad-shares:${shares.map(({ good, share }) => `${good.id}=${share.toFixed(6)}`).join(',')}`);
    // Yardımcıların çıktısı yetmiyor: modanın satışa giden yolu da izde.
    // Moda gününde bir pazar günü, iki yoklama mağazasıyla (Codex #64):
    // en kalabalık bölgede rafında yalnız moda ürünü olan tek yuvalı mağaza
    // (kapasitesi dolu: bölgelere bölünüşü karşılanmayan talepte görünüyor)
    // ve en tenha bölgede bütün ürünleri taşıyan büyük mağaza (kapasitesi
    // boş: ürün başına satışı satıştaki payı gösteriyor).
    const outlets = BUILDINGS.filter((def) => def.role === 'outlet' && def.category === fadCategory);
    const small = outlets.find((def) => (def.slots ?? 1) === 1);
    const large = [...outlets].sort((a, b) => (b.slots ?? 1) - (a.slots ?? 1))[0];
    const me = f.companies[f.playerCompanyId]!;
    me.cash += 10_000_000;
    const byPopulation = f.districts.filter((district) => isDistrictOpen(f, district.id)).sort((a, b) => b.population - a.population || a.id - b.id);
    const place = (defId: string | undefined, districts: typeof byPopulation): string | null => {
      for (const district of defId ? districts : []) {
        const tile = f.map.tiles.find((candidate) => candidate.districtId === district.id && isPurchasable(candidate) && !candidate.structureId && !candidate.buildingId);
        if (!tile || !buyTile(f, me.id, tile.id).ok || !build(f, me.id, tile.id, defId!).ok) continue;
        return f.map.tiles[tile.id]!.buildingId;
      }
      return null;
    };
    const shop = place(small?.id, byPopulation);
    if (shop) f.buildings[shop]!.stocked = [firstFad.goodId];
    const store = large && large !== small ? place(large.id, [...byPopulation].reverse()) : null;
    if (store) f.buildings[store]!.stocked = (GOODS_BY_CATEGORY[fadCategory as CategoryId] ?? []).map((good) => good.id).slice(0, large!.slots ?? 1);
    runMarketTick(f);
    const sold = Object.keys(f.buildings)
      .sort()
      .filter((id) => {
        const def = BUILDING_BY_ID[f.buildings[id]!.defId];
        return def?.role === 'outlet' && def.category === fadCategory;
      })
      .map((id) => `${id}=${JSON.stringify(f.buildings[id]!.soldByGood ?? {})}`);
    const unmet = f.districts.map((district) => (district.unmet[fadCategory as CategoryId] ?? 0).toFixed(6));
    parts.push(`fad-market:${shop ?? '-'}:${store ?? '-'}:${sold.join(',')}:${unmet.join(',')}`);
  }

  parts.push(...freightProbe(clone()));
  parts.push(...energyProbe(clone()));
  parts.push(...realEstateProbe(clone()));
  parts.push(...tourismProbe(clone()));
  parts.push(...healthProbe(clone()));
  parts.push(...relationsProbe(clone()));
  parts.push(...treasuryProbe(clone()));
  parts.push(...takeoverProbe(clone));
  parts.push(...worksProbe(clone));
  parts.push(...managerProbe(clone));
  parts.push(...siegeProbe(state));
  parts.push(...premiumProbe(state));

  const seed = state.meta.seed;
  for (const day of [120, 240, 360]) {
    parts.push(`living:${day}:${CONSUMER_CATEGORIES.map((category) => trendAt(seed, category, day).value.toFixed(6) + '/' + seasonMultiplier(day, category).toFixed(4)).join(',')}`);
    const fad = fadSchedule(seed, day);
    parts.push(`fad:${day}:${fad.next.goodId}:${fad.next.startDay}:${fad.next.endDay}`);
  }
  parts.push(
    `settings:${JSON.stringify({
      PROJECT_TIMING,
      CONSORTIUM,
      TREND,
      FAD,
      seasons: SEASONS.map(({ id, months, demand }) => ({ id, months, demand })),
      projects: PROJECTS.map(({ id, structureId, archetypes, demand, neighborShare, landValue, infrastructure, leadCategory }) => ({ id, structureId, archetypes, demand, neighborShare, landValue, infrastructure, leadCategory })),
    })}`,
  );
  return parts;
}

/**
 * Taşıma yoklaması (Tur 56): izin dünyasında terminal yok, ücret de akmıyor.
 * Kopyada oyuncu rakip mağazalarının en yoğun olduğu parsele bir terminal
 * kuruyor, ilk teklif gelene kadar taşıma adımı koşuyor, teklif kabul
 * ediliyor ve bir pazar günüyle bir taşıma adımı daha. Teklifin seçimi,
 * ücret, terminalin indirimi ve sözleşmenin defteri izde; ayarlar da.
 */
function freightProbe(world: GameState): string[] {
  const parts = [
    `freight-settings:${JSON.stringify({ FREIGHT, FREIGHT_SHARE, DISTRIBUTION_RELIEF, depots: BUILDINGS.filter((def) => def.role === 'logistics').map(({ id, cost, upkeepPerDay, jobs, radius, relief, fleet, unlockNetWorth }) => ({ id, cost, upkeepPerDay, jobs, radius, relief, fleet, unlockNetWorth })) })}`,
  ];
  const me = world.companies[world.playerCompanyId]!;
  me.cash += 10_000_000;
  me.netWorth += 10_000_000;
  const terminal = BUILDINGS.find((def) => (def.fleet ?? 0) > 0);
  if (!terminal) return parts;
  const rivals = Object.values(world.buildings).filter((b) => b.companyId !== me.id && BUILDING_BY_ID[b.defId]?.role === 'outlet');
  let site: { id: number; count: number } | null = null;
  for (const tile of world.map.tiles) {
    if (!isPurchasable(tile) || tile.structureId || tile.buildingId || tile.ownerId) continue;
    let count = 0;
    for (const outlet of rivals) {
      const at = world.map.tiles[outlet.tileId]!;
      if (Math.abs(at.x - tile.x) + Math.abs(at.y - tile.y) <= terminal.radius) count++;
    }
    if (!site || count > site.count) site = { id: tile.id, count };
  }
  if (!site || !buyTile(world, me.id, site.id).ok || !build(world, me.id, site.id, terminal.id).ok) return [...parts, 'probe-freight:-'];
  for (let i = 0; i < 60 && !world.freight?.offers.length; i++) {
    world.time.day += 1;
    runFreightTick(world);
  }
  const offer = world.freight?.offers[0];
  if (!offer) return [...parts, `probe-freight:${site.id}:-`];
  const accepted = acceptFreight(world, offer.id).ok;
  world.time.day += 1;
  resetDailyLedgers(world);
  runMarketTick(world);
  runFreightTick(world);
  const deal = world.freight?.contracts[0];
  const client = world.companies[offer.companyId];
  parts.push(
    `probe-freight:${site.id}:${world.time.day}:${offer.companyId}:${offer.outletIds.join(',')}:${offer.estimate}:${accepted}:${(deal?.earned ?? 0).toFixed(4)}:${Math.round(me.cash)}:${Math.round(client?.cash ?? 0)}`,
  );
  return parts;
}

/**
 * Enerji yoklaması (Tur 57): izin dünyasında santral yok ve 60 günde kriz
 * gelmiyor. Kopyada oyuncu menziline en çok binayı alan izinli parsele bir
 * doğalgaz santrali kuruyor ve bir gün defter yazılıyor; sonra yakıtı
 * sabitleyip enerji krizini başlatıyor ve bir gün daha. Dağıtım, faturalar,
 * yakıt, şebeke fiyatıyla bütün binaların bakımı izde. Ayarlarda kriz
 * tablosu da var: krizlerin seçimi şimdiye kadar izde değildi, yeni kriz
 * eski sunucuda "aynı sürüm" geçerdi.
 */
function energyProbe(world: GameState): string[] {
  const parts = [
    `energy-settings:${JSON.stringify({
      ENERGY,
      CRISIS_TIMING,
      crises: CRISES.map(({ id, weight, motion, durationDays, effects }) => ({ id, weight, motion: motion ?? null, durationDays, effects })),
      events: [...EVENTS, ...SECTOR_EVENTS, ...ERAS].filter((def) => def.effects.energyPrice).map((def) => [def.id, def.effects.energyPrice]),
      plants: BUILDINGS.filter((def) => def.role === 'energy').map(({ id, cost, upkeepPerDay, jobs, radius, power, fuel, solar, unlockNetWorth, zones }) => ({ id, cost, upkeepPerDay, jobs, radius, power, fuel, solar, unlockNetWorth, zones })),
    })}`,
  ];
  const me = world.companies[world.playerCompanyId]!;
  me.cash += 10_000_000;
  me.netWorth += 10_000_000;
  const gas = BUILDINGS.find((def) => def.role === 'energy' && (def.fuel ?? 0) > 0);
  const shock = CRISES.find((def) => (def.effects.energyPrice ?? 1) > 1);
  if (!gas || !shock) return parts;
  let site: { id: number; count: number } | null = null;
  for (const tile of world.map.tiles) {
    if (!isPurchasable(tile) || tile.structureId || tile.buildingId || tile.ownerId) continue;
    const archetype = world.districts[tile.districtId]?.archetype;
    if (gas.zones && (!archetype || !gas.zones.includes(archetype))) continue;
    let count = 0;
    for (const other of Object.values(world.buildings)) {
      const at = world.map.tiles[other.tileId]!;
      if (Math.abs(at.x - tile.x) + Math.abs(at.y - tile.y) <= gas.radius) count++;
    }
    if (!site || count > site.count) site = { id: tile.id, count };
  }
  if (!site || !buyTile(world, me.id, site.id).ok || !build(world, me.id, site.id, gas.id).ok) return [...parts, 'probe-energy:-'];
  const plant = world.buildings[world.map.tiles[site.id]!.buildingId!]!;
  const ledger = (): string => {
    const served = Object.keys(world.buildings)
      .sort()
      .filter((id) => world.buildings[id]!.last.power)
      .map((id) => {
        const power = world.buildings[id]!.last.power!;
        return `${id}=${power.plantId}/${power.bill.toFixed(4)}/${power.saved.toFixed(4)}`;
      });
    const upkeep = Object.values(world.buildings).reduce((sum, b) => sum + b.last.upkeep, 0);
    return `${plant.last.revenue.toFixed(4)}:${plant.last.cogs.toFixed(4)}:${JSON.stringify(plant.last.plant)}:${upkeep.toFixed(4)}:${served.join(',')}`;
  };
  world.time.day += 1;
  resetDailyLedgers(world);
  parts.push(`probe-energy:${site.id}:${world.time.day}:${ledger()}`);
  const locked = lockFuel(world).ok;
  world.time.day += 1;
  world.crisis = { defId: shock.id, phase: 'active', activeDay: world.time.day, endDay: world.time.day + shock.durationDays[0] };
  resetDailyLedgers(world);
  parts.push(`probe-energy-shock:${locked}:${energyPrice(world).toFixed(6)}:${ledger()}:${Math.round(me.today.revenue)}:${Math.round(me.today.cogs)}`);
  return parts;
}

/**
 * Gayrimenkul (Tur 58) yoklaması. Kopyada en kalabalık izinli parsele Konut
 * Sitesi, dönüşüm hakkı verilmiş bir parsele Ofis Kampüsü. Bir gün şantiye,
 * sonra ikisinin açılış günü ve bir gün defter (doluluk, kira, hak
 * sahipleri); sonra sitenin kirası artıyor, bir gün daha. Bütün kiralıkların
 * cirosu izde: projenin baskısı rakiplerin doluluğunu da değiştiriyor.
 */
function realEstateProbe(world: GameState): string[] {
  const projects = BUILDINGS.filter((def) => (def.buildDays ?? 0) > 0);
  const parts = [
    `realestate-settings:${JSON.stringify({
      REAL_ESTATE,
      projects: projects.map(({ id, category, cost, upkeepPerDay, capacity, jobs, buildDays, unlockNetWorth, zones }) => ({ id, category, cost, upkeepPerDay, capacity, jobs, buildDays, unlockNetWorth, zones })),
    })}`,
  ];
  const me = world.companies[world.playerCompanyId]!;
  me.cash += 10_000_000;
  me.netWorth += 10_000_000;
  const estate = projects.find((def) => def.category === 'housing');
  const campus = projects.find((def) => def.category === 'office');
  if (!estate || !campus) return parts;
  const site = (defZones: readonly string[] | undefined, avoid: number): number | null => {
    let best: { id: number; population: number } | null = null;
    for (const tile of world.map.tiles) {
      if (!isPurchasable(tile) || tile.structureId || tile.buildingId || tile.id === avoid) continue;
      if (!isDistrictOpen(world, tile.districtId)) continue;
      const district = world.districts[tile.districtId]!;
      if (defZones && !defZones.includes(district.archetype)) continue;
      if (!best || district.population > best.population) best = { id: tile.id, population: district.population };
    }
    return best?.id ?? null;
  };
  const a = site(estate.zones, -1);
  if (a === null || !buyTile(world, me.id, a).ok || !build(world, me.id, a, estate.id).ok) return [...parts, 'probe-realestate:-'];
  const b = site(campus.zones, a);
  if (b !== null) {
    const tile = world.map.tiles[b]!;
    tile.ownerId = me.id;
    tile.renewal = { day: world.time.day, structureId: 'row_houses' };
    build(world, me.id, b, campus.id);
  }
  const ids = [a, b].map((id) => (id === null ? null : world.map.tiles[id]?.buildingId ?? null)).filter((id): id is string => id !== null);
  const day = (): void => {
    runRealEstateTick(world);
    resetDailyLedgers(world);
    runMarketTick(world);
  };
  const ledger = (): string => {
    const own = ids.map((id) => {
      const x = world.buildings[id]!;
      return `${x.defId}:${JSON.stringify(x.development)}:${x.rent ?? 1}:${x.last.revenue.toFixed(4)}:${x.last.upkeep.toFixed(4)}:${x.last.wages.toFixed(4)}`;
    });
    const rentals = Object.values(world.buildings).reduce((sum, x) => sum + (BUILDING_BY_ID[x.defId]?.role === 'rental' ? x.last.revenue : 0), 0);
    return `${own.join(',')}:${rentals.toFixed(4)}`;
  };
  world.time.day += 1;
  day();
  parts.push(`probe-realestate-site:${a}:${b ?? '-'}:${ledger()}`);
  world.time.day = Math.max(...ids.map((id) => world.buildings[id]!.development?.opensOnDay ?? world.time.day));
  day();
  parts.push(`probe-realestate-open:${world.time.day}:${ledger()}`);
  const rented = setRent(world, me.id, ids[0]!, 1.15).ok;
  world.time.day += 1;
  day();
  parts.push(`probe-realestate-rent:${rented}:${ledger()}`);
  // Lüks kira (Tur 100): açık bölgelerin en zengininde lüks kiralık (rezidans),
  // bir gün defter. Primi ve zengin kiracının payını izin dünyası görmüyor:
  // rezidans 1,2 M ₺'de açılıyor.
  const luxury = BUILDINGS.find((def) => def.luxury && def.role === 'rental');
  if (luxury) {
    let best: { id: number; income: number } | null = null;
    for (const tile of world.map.tiles) {
      if (!isPurchasable(tile) || tile.structureId || tile.buildingId) continue;
      if (!isDistrictOpen(world, tile.districtId)) continue;
      const district = world.districts[tile.districtId]!;
      if (luxury.zones && !luxury.zones.includes(district.archetype)) continue;
      if (!best || district.incomeLevel > best.income) best = { id: tile.id, income: district.incomeLevel };
    }
    const built = best !== null && buyTile(world, me.id, best.id).ok && build(world, me.id, best.id, luxury.id).ok;
    if (built) {
      ids.push(world.map.tiles[best!.id]!.buildingId!);
      world.time.day += 1;
      day();
    }
    parts.push(`probe-realestate-luxury:${luxury.id}:${luxury.luxury}:${built ? best!.id : '-'}:${ledger()}`);
  }
  return parts;
}

/**
 * Rakip hafızasının izi (Tur 59). Ayarlar: `RELATION`, mizaçlar ve
 * rakiplerin mizacı. Kopyada ilk rakip oyuncunun %10 hisse alımıyla
 * husumete düşüyor, ikincisi dört taşıma sözleşmesi ve iki ortak lobiyle
 * müttefik oluyor; on gün sönüm. Sonra rövanşın günü, iki tepki: senin
 * bağışına karşı ve yanında bağış (yapay oturum), öndeki teklifine
 * inadına artırma (yapay ihale); en sonda uzlaşma.
 */
/**
 * Turizm (Tur 92) yoklaması. Kopyada en kalabalık izinli iki parsele Butik
 * ve Büyük Otel; üç gün arayla (mevsim ve hava değişiyor) defter: doluluk,
 * ciro, bugünün talebi. Sonra butiğin oda fiyatı artıyor, bir gün daha.
 * Eski sunucu oteli tanımıyor: kurulamıyor, iz farklı.
 */
function tourismProbe(world: GameState): string[] {
  const hotels = BUILDINGS.filter((def) => isHotel(def));
  const parts = [
    `tourism-settings:${JSON.stringify({
      TOURISM,
      hotels: hotels.map(({ id, category, cost, upkeepPerDay, capacity, quality, jobs, radius, unlockNetWorth, zones }) => ({ id, category, cost, upkeepPerDay, capacity, quality, jobs, radius, unlockNetWorth, zones })),
    })}`,
  ];
  const me = world.companies[world.playerCompanyId]!;
  me.cash += 30_000_000;
  me.netWorth += 30_000_000;
  const ids: string[] = [];
  for (const def of hotels) {
    let best: { id: number; population: number } | null = null;
    for (const tile of world.map.tiles) {
      if (!isPurchasable(tile) || tile.structureId || tile.buildingId) continue;
      if (!isDistrictOpen(world, tile.districtId)) continue;
      const district = world.districts[tile.districtId]!;
      if (def.zones && !def.zones.includes(district.archetype)) continue;
      if (!best || district.population > best.population) best = { id: tile.id, population: district.population };
    }
    if (best === null || !buyTile(world, me.id, best.id).ok || !build(world, me.id, best.id, def.id).ok) return [...parts, `probe-tourism:-:${def.id}`];
    ids.push(world.map.tiles[best.id]!.buildingId!);
  }
  const ledger = (): string => {
    const demand = tourismDemand(world);
    const own = ids.map((id) => {
      const x = world.buildings[id]!;
      return `${x.defId}:${x.rent ?? 1}:${x.last.capacityUsed.toFixed(6)}:${x.last.revenue.toFixed(4)}:${x.last.cogs.toFixed(4)}:${x.last.wages.toFixed(4)}`;
    });
    return `${demand.season}/${demand.weather}/${demand.index.toFixed(6)}:${own.join(',')}`;
  };
  for (let i = 0; i < 3; i++) {
    world.time.day += 3;
    resetDailyLedgers(world);
    runMarketTick(world);
    parts.push(`probe-tourism-day:${world.time.day}:${ledger()}`);
  }
  const priced = setRent(world, me.id, ids[0]!, 1.2).ok;
  world.time.day += 1;
  resetDailyLedgers(world);
  runMarketTick(world);
  parts.push(`probe-tourism-rate:${priced}:${ledger()}`);
  // Tur 93: misafirin harcaması (otelin bölgesinin talebi), takvim, rakip oteli.
  const district = world.districts[world.buildings[ids[0]!]!.districtId]!;
  parts.push(`probe-tourism-guests:${district.id}:${(['dining', 'retail', 'services'] as const).map((c) => district.demand[c].toFixed(4)).join(',')}`);
  parts.push(
    `tourism-calendar:${TOURISM_EVENTS.map((def) => [0, 1, 2].map((year) => {
      const window = tourismEventWindow(world.meta.seed, def, year);
      return window ? `${window.start}-${window.end}` : '-';
    }).join('/')).join(',')}`,
  );
  const rival = rivalProfiles(world).find((profile) => world.companies[profile.id]);
  if (rival) {
    const company = world.companies[rival.id]!;
    company.cash += 30_000_000;
    company.netWorth += 30_000_000;
    const moved = tryHotelMove(world, rival, company.cash);
    const hotel = Object.values(world.buildings).find((b) => b.companyId === rival.id && isHotel(BUILDING_BY_ID[b.defId]));
    parts.push(`probe-tourism-rival:${moved}:${hotel ? `${hotel.defId}@${hotel.tileId}` : '-'}`);
  }
  return parts;
}

/**
 * Sağlık (Tur 101) yoklaması. Kopyada en kalabalık açık bölgeye hastane;
 * iki gün defter: hasta (satış), ciro, eriştiği bölgeler ve kâr kaynağı.
 * Eski sunucu hastaneyi tanımıyor: kurulamıyor, iz farklı.
 */
function healthProbe(world: GameState): string[] {
  const hospital = BUILDING_BY_ID['hospital'];
  const clinic = BUILDING_BY_ID['clinic'];
  const parts = [
    `health-settings:${JSON.stringify({
      // Adlar dile bağlı: izde yalnız sayılar.
      health: (({ basePrice, costRatio, elasticity, demandPerCapita, incomeSensitivity }) => ({ basePrice, costRatio, elasticity, demandPerCapita, incomeSensitivity }))(CATEGORIES.health),
      services: CATEGORIES.services.demandPerCapita,
      goods: ['care', 'treatment'].map((goodId) => (({ id, category, retailCost, demandShare }) => ({ id, category, retailCost, demandShare }))(GOOD_BY_ID[goodId]!)),
      WIDE_ACCESS,
      defs: [clinic, hospital].map(
        (def) =>
          def && {
            id: def.id,
            category: def.category,
            cost: def.cost,
            upkeepPerDay: def.upkeepPerDay,
            capacity: def.capacity,
            quality: def.quality,
            jobs: def.jobs,
            unlockNetWorth: def.unlockNetWorth,
            wideReach: def.wideReach ?? false,
            playerOnly: def.playerOnly ?? false,
            slots: def.slots ?? 1,
            goods: def.goods ?? null,
            zones: def.zones ?? null,
          },
      ),
    })}`,
  ];
  if (!hospital) return [...parts, 'probe-health:-'];
  const me = world.companies[world.playerCompanyId]!;
  me.cash += 30_000_000;
  me.netWorth += 30_000_000;
  let best: { id: number; population: number } | null = null;
  for (const tile of world.map.tiles) {
    if (!isPurchasable(tile) || tile.structureId || tile.buildingId) continue;
    if (!isDistrictOpen(world, tile.districtId)) continue;
    const district = world.districts[tile.districtId]!;
    if (hospital.zones && !hospital.zones.includes(district.archetype)) continue;
    if (!best || district.population > best.population) best = { id: tile.id, population: district.population };
  }
  // Yapı menüsünün tahmini, hastane kurulmadan (Tur 104): fiyat girişten
  // sonraki boşlukla. Rakipler de bu tahminle kuruyor; eski sunucu eski
  // fiyatla tahmin ediyor. Hastane rafı kısıtlı yolu, kafe kısıtsızı.
  if (best !== null) {
    const site = world.map.tiles[best.id]!.districtId;
    const estimates = ['hospital', 'cafe'].map((defId) => {
      const estimate = estimateInvestment(world, site, defId, me.id);
      return estimate ? `${defId}/${estimate.expectedUnits.toFixed(4)}/${estimate.revenue.toFixed(4)}/${estimate.dailyProfit.toFixed(4)}` : `${defId}/-`;
    });
    parts.push(`probe-entry:${site}:${estimates.join(',')}`);
  }
  if (best === null || !buyTile(world, me.id, best.id).ok || !build(world, me.id, best.id, hospital.id).ok) return [...parts, 'probe-health:-'];
  const id = world.map.tiles[best.id]!.buildingId!;
  const home = world.buildings[id]!.districtId;
  parts.push(`probe-health-reach:${home}:${world.buildings[id]!.stocked.join('+')}:${world.districts.map((d) => outletAccess(world, d.id, home, true).toFixed(2)).join(',')}`);
  // Hastaneden en uzak açık bölgeye klinik: fiyatı rafının boşluğundan (`shelfUnmet`).
  let clinicId: string | null = null;
  if (clinic) {
    let spot: { id: number; access: number } | null = null;
    for (const tile of world.map.tiles) {
      if (!isPurchasable(tile) || tile.structureId || tile.buildingId || tile.districtId === home) continue;
      if (!isDistrictOpen(world, tile.districtId)) continue;
      const access = outletAccess(world, tile.districtId, home, true);
      if (!spot || access < spot.access) spot = { id: tile.id, access };
    }
    if (spot && buyTile(world, me.id, spot.id).ok && build(world, me.id, spot.id, clinic.id).ok) clinicId = world.map.tiles[spot.id]!.buildingId!;
  }
  for (let i = 0; i < 2; i++) {
    world.time.day += 1;
    resetDailyLedgers(world);
    runMarketTick(world);
    const x = world.buildings[id]!;
    const health = world.districts
      .map((d) => `${d.demand.health.toFixed(4)}/${(d.unmet.health ?? 0).toFixed(6)}/${(d.unmetGoods?.['care'] ?? -1).toFixed(6)}/${(d.unmetGoods?.['treatment'] ?? -1).toFixed(6)}`)
      .join(',');
    const price = clinicId ? world.buildings[clinicId]!.priceMultiplier.toFixed(6) : '-';
    parts.push(`probe-health-day:${world.time.day}:${sourceOf(x)}:${x.last.unitsSold.toFixed(4)}:${x.last.revenue.toFixed(4)}:${x.last.cogs.toFixed(4)}:${x.last.wages.toFixed(4)}:${price}:${health}`);
  }
  return [...parts, ...epidemicProbe(world, id)];
}

/**
 * Salgın (Tur 102) yoklaması, sağlığınkinin üstüne: salgın başlıyor; iki
 * gün kategorilerin talep çarpanı, şehrin bakım görmeyen hasta payı ve
 * hastanenin hastası; meclisin o günkü önergeleri; tohumun 1440 günlük
 * kriz takvimi (salgının ayrı zarı). Eski sunucu salgını tanımıyor.
 */
function epidemicProbe(world: GameState, hospitalId: string): string[] {
  const epidemic = CRISIS_BY_ID['epidemic'];
  const parts = [`epidemic-settings:${JSON.stringify({ crisisMotionBias: COUNCIL.crisisMotionBias, epidemicChance: CRISIS_TIMING.epidemicChance })}`];
  if (!epidemic) return [...parts, 'probe-epidemic:-'];
  world.crisis = { defId: epidemic.id, phase: 'active', activeDay: world.time.day, endDay: world.time.day + 90 };
  for (let i = 0; i < 2; i++) {
    world.time.day += 1;
    resetDailyLedgers(world);
    const demand = collectEventModifiers(world).demand;
    const care = untreatedShare(world).toFixed(6);
    runMarketTick(world);
    const factors = CONSUMER_CATEGORIES.map((category) => (demand[category] ?? 1).toFixed(6)).join(',');
    parts.push(`probe-epidemic-day:${world.time.day}:${care}:${factors}:${world.buildings[hospitalId]!.last.unitsSold.toFixed(4)}`);
  }
  parts.push(`probe-epidemic-council:${generateMotions(world).map((m) => `${m.kind}/${m.category ?? '-'}/${m.baseSupport.toFixed(6)}`).join(',')}`);
  // Takvim kopyanın üstünde baştan: krizsiz, sıradaki gün henüz kurulmamış.
  delete world.crisis;
  delete world.nextCrisisDay;
  const crisisOf = (city: GameState): GameState['crisis'] => city.crisis;
  const calendar: string[] = [];
  for (let day = 1; day <= 1440; day++) {
    world.time.day = day;
    const before = crisisOf(world)?.defId;
    runCrisisTick(world);
    const now = crisisOf(world);
    if (now && now.defId !== before) calendar.push(`${day}:${now.defId}:${now.endDay}`);
  }
  parts.push(`probe-crisis-calendar:${calendar.join(',')}`);
  return parts;
}

function relationsProbe(world: GameState): string[] {
  const rivals = rivalProfiles(world).filter((profile) => world.companies[profile.id]);
  const parts = [
    `relations-settings:${JSON.stringify({
      RELATION,
      // Mizacın sayıları; adı ve tarifi dile bağlı, izde değil.
      temperaments: Object.values(TEMPERAMENTS).map(({ id, hostile, friendly, fadeHostile, fadeFriendly, pride }) => ({ id, hostile, friendly, fadeHostile, fadeFriendly, pride })),
      ceos: Object.fromEntries(Object.entries(RIVAL_CEOS).map(([id, ceo]) => [id, ceo.temperament])),
      rivals: rivals.map((profile) => `${profile.id}=${temperamentOf(world, profile.id)?.id ?? '-'}`),
    })}`,
  ];
  const foe = rivals[0];
  const friend = rivals[1];
  if (!foe || !friend) return [...parts, 'probe-relations:-'];
  const me = world.companies[world.playerCompanyId]!;
  me.cash += 10_000_000;
  noteRelation(world, foe.id, 'shares', 10);
  noteRelation(world, friend.id, 'freight', 4);
  noteRelation(world, friend.id, 'lobbyWith', 2);
  const relation = (id: string): string => {
    const x = world.companies[id]?.relation;
    return x ? `${x.score.toFixed(2)}:${x.stance ?? '-'}:${x.since ?? '-'}:${x.memory.map((m) => `${m.kind}${m.delta.toFixed(2)}@${m.day}`).join('/')}` : '-';
  };
  for (let i = 0; i < 10; i++) {
    world.time.day += 1;
    runRelationsTick(world);
  }
  parts.push(`probe-relations-memory:${relation(foe.id)}:${relation(friend.id)}:${revengeDay(world)}`);

  const day = world.time.day;
  world.flags.council = true;
  world.council = {
    nextSessionDay: day + 90,
    session: {
      openedDay: day - 2,
      voteDay: day + 10,
      motions: [{ id: 'probe', kind: 'permit_relief', title: '', summary: '', baseSupport: 0.5, lobby: { [me.id]: 400_000 } }],
    },
    history: [],
  };
  world.time.day += 1;
  runCouncilTick(world);
  const motion = world.council.session?.motions[0];
  parts.push(`probe-relations-lobby:${JSON.stringify(motion?.lobby ?? {})}:${JSON.stringify(motion?.reactions ?? {})}`);

  const tile = world.map.tiles.find((candidate) => isPurchasable(candidate) && !candidate.structureId && !candidate.buildingId && isDistrictOpen(world, candidate.districtId));
  if (tile) {
    world.auction = { tileId: tile.id, endsOnDay: world.time.day + 3, reserve: 1, bid: 1_000, bidderId: me.id, rounds: 1 };
    runAuctionTick(world);
    parts.push(`probe-relations-auction:${world.auction?.bidderId ?? '-'}:${(world.auction?.bid ?? 0).toFixed(2)}:${(world.auction?.bidders ?? []).join(',')}`);
  }
  const amends = makeAmends(world, foe.id);
  parts.push(`probe-relations-amends:${amends.ok}:${relation(foe.id)}:${me.cash.toFixed(2)}`);
  return parts;
}

/**
 * Hazine yoklaması (Tur 116): izin 60 gününde kimse kendi hissesini geri
 * almıyor; hazinenin net değere bedeliyle girmesi izi değiştirmedi. Kopyada
 * oyuncu hissesinin %20'sini geri alıyor, sonra bunun yarısını satıyor; bir
 * rakip de kendi hissesinin %10'unu geri alıyor. Her adımda hazinenin adedi
 * ve bedeli, defter değeri, fiyat ve net değer izde.
 */
function treasuryProbe(world: GameState): string[] {
  const me = world.companies[world.playerCompanyId]!;
  const rival = Object.keys(world.companies).sort().find((id) => id !== me.id);
  const line = (id: string | undefined): string => {
    const company = id ? world.companies[id] : undefined;
    if (!id || !company) return '-';
    return [company.shares[id] ?? 0, (company.treasuryCost ?? 0).toFixed(2), bookValue(world, id).toFixed(2), sharePrice(world, id).toFixed(6), company.netWorth.toFixed(2)].join('/');
  };
  me.cash += 10_000_000;
  if (rival) world.companies[rival]!.cash += 10_000_000;
  recomputeNetWorth(world);
  const before = line(me.id);
  const count = Math.floor(sharesOutstanding(world, me.id) * 0.2);
  const bought = buyShares(world, me.id, me.id, count).ok;
  const rivalBought = rival ? buyShares(world, rival, rival, Math.floor(sharesOutstanding(world, rival) * 0.1)).ok : false;
  recomputeNetWorth(world);
  const after = line(me.id);
  const sold = sellShares(world, me.id, me.id, Math.floor(count / 2)).ok;
  recomputeNetWorth(world);
  return [`probe-treasury:${bought}:${before}:${after}:${rivalBought}:${line(rival)}`, `probe-treasury-sold:${sold}:${line(me.id)}`];
}

/**
 * Devralma yoklaması (Tur 132): izin 60 gününde kimse şirket devralmıyor.
 * Kopyada oyuncu en çok binası olan rakibi devralıyor; sonra üç ayrı kopyada
 * birim kendi adıyla sürüyor, katılıyor, satılıyor. Her birinde bir günün
 * üretimi ve pazarı: kasa, indirim, bina sayısı, bakım, ücret, malın maliyeti.
 */
function takeoverProbe(clone: () => GameState): string[] {
  const world = clone();
  const me = world.companies[world.playerCompanyId]!;
  const count = (id: string, at = world): number => Object.values(at.buildings).filter((b) => b.companyId === id).length;
  const target = Object.keys(world.companies)
    .filter((id) => id !== me.id)
    .sort((a, b) => count(b) - count(a) || (a < b ? -1 : 1))[0];
  if (!target || count(target) === 0) return ['probe-takeover:-'];
  me.cash += 50_000_000;
  me.shares[target] = sharesOutstanding(world, target);
  runTakeoverTick(world, () => {});
  const unit = takeoverUnits(world)[0];
  const terms = takeoverTerms(world, target);
  if (!unit || !terms) return [`probe-takeover:${target}:-`];
  const told = [terms.merge.cost, terms.merge.discount, terms.sell.cash, terms.sell.loans];
  const parts = [`probe-takeover:unit:${target}:${unit.buildings}:${unit.day}:${told.map((value) => value.toFixed(4)).join('/')}`];
  for (const choice of ['keep', 'merge', 'sell'] as const) {
    const copy = JSON.parse(JSON.stringify(world)) as GameState;
    const { ok } = settleTakeover(copy, me.id, target, choice);
    const mine = copy.companies[me.id]!;
    // Kasa kararın hemen ardından: bir günün defteri indirimi ve yükü gösteriyor.
    const cash = mine.cash;
    copy.time.day += 1;
    resetDailyLedgers(copy);
    runProductionTick(copy);
    runMarketTick(copy);
    const lots = copy.map.tiles.filter((tile) => tile.structureId && !tile.buildingId && world.map.tiles[tile.id]!.buildingId);
    const day = [mine.today.revenue, mine.today.cogs, mine.today.upkeep, mine.today.wages];
    parts.push(`probe-takeover:${choice}:${ok}:${cash.toFixed(2)}:${(mine.purchaseDiscount ?? 0).toFixed(6)}:${count(me.id, copy)}:${lots.map((tile) => `${tile.structureId}@${tile.id}/${tile.structureHeight.toFixed(4)}`).join(',')}:${day.map((value) => value.toFixed(4)).join('/')}`);
  }
  return parts;
}

/**
 * İnşaat müdürü yoklaması (Tur 134): izin 60 gününde kimse otuz binaya
 * varmıyor. Kopyada oyuncunun otuzdan çok binası var; teklif, reddedilen
 * kurallar, verilmiş sözlerin parası ve her paya bir geri dönüşle müdürün on
 * iki günü (on iki çiftin hepsi izin hesabını iki katına çıkarıyordu).
 */
function managerProbe(clone: () => GameState): string[] {
  const world = clone();
  const me = world.companies[world.playerCompanyId]!;
  for (const id of Object.keys(world.buildings).sort()) world.buildings[id]!.companyId = me.id;
  me.cash += 15_000_000;
  recomputeNetWorth(world);
  const early = setManager(world, me.id, { on: true, ...MANAGER_RULES.start }).ok;
  runManagerOffer(world);
  const parts = [`probe-manager:offer:${early}:${me.manager?.on}:${me.manager?.sinceDay}:${setManager(world, me.id, { on: true, payback: 1, keep: 0 }).ok}`];
  for (const [index, keep] of MANAGER_RULES.keeps.entries()) {
    const payback = MANAGER_RULES.paybacks[index % MANAGER_RULES.paybacks.length]!;
    const copy = JSON.parse(JSON.stringify(world)) as GameState;
    const mine = copy.companies[me.id]!;
    const ok = setManager(copy, me.id, { on: true, payback, keep }).ok;
    const { reserve } = managerStatus(copy);
    for (let day = 0; day < 12; day++) {
      copy.time.day += 1;
      runManagerTick(copy);
    }
    const { built, spent, recent } = mine.manager!;
    parts.push(`probe-manager:${payback}/${keep}:${ok}:${reserve.toFixed(2)}:${mine.cash.toFixed(2)}:${built}/${spent.toFixed(2)}:${recent.map((row) => `${row.day}.${row.defId}@${row.tileId}/${row.cost.toFixed(2)}`).join(',')}`);
  }
  // Süren emir ve öndeki teklif: ikisinin parası da ayrılıyor.
  const rival = Object.keys(world.companies).sort().find((id) => id !== me.id)!;
  me.netWorth = 0;
  me.orders = [{ issuerId: rival, placedDay: world.time.day }];
  const { reserve: order } = managerStatus(world);
  world.auction = { tileId: 0, endsOnDay: world.time.day + 1, reserve: 1, bid: 1_000_000, bidderId: me.id, rounds: 1 };
  parts.push(`probe-manager:claims:${order.toFixed(2)}:${managerStatus(world).reserve.toFixed(2)}`);
  return parts;
}

/**
 * Büyük yatırım yoklaması (Tur 133): izin 60 gününde kimse o büyüklüğe
 * varmıyor. Kopyada oyuncunun otuzdan çok binası ve dolu mağazaları var;
 * hakkın eşiği ve bedeli, sonra üç işin her biri bittiği günün defteriyle.
 */
function worksProbe(clone: () => GameState): string[] {
  const world = clone();
  const me = world.companies[world.playerCompanyId]!;
  // Rakiplerin binaları oyuncunun: yönetim yükü ve dolu mağaza birlikte.
  for (const id of Object.keys(world.buildings).sort()) world.buildings[id]!.companyId = me.id;
  me.cash += 100_000_000;
  recomputeNetWorth(world);
  const at = worksStatus(world).nextAt;
  runWorkRightsTick(world);
  const { cost } = worksStatus(world);
  return (['none', ...WORKS.map((work) => work.id)] as const).map((id) => {
    const copy = JSON.parse(JSON.stringify(world)) as GameState;
    const mine = copy.companies[me.id]!;
    const before = mine.cash;
    const ok = id === 'none' || startWork(copy, me.id, id).ok;
    const paid = before - mine.cash;
    const days = (mine.works?.[0]?.readyDay ?? copy.time.day) - copy.time.day;
    const second = worksStatus(copy).cost;
    recomputeNetWorth(copy);
    const worth = mine.netWorth;
    for (const work of mine.works ?? []) work.readyDay = copy.time.day;
    copy.time.day += 1;
    resetDailyLedgers(copy);
    runProductionTick(copy);
    runMarketTick(copy);
    const day = [mine.today.revenue, mine.today.cogs, mine.today.upkeep, mine.today.wages, investmentCost(copy, me.id, 'cafe')];
    return `probe-works:${id}:${ok}:${at?.toFixed(2)}/${cost?.toFixed(2)}/${second?.toFixed(2)}:${mine.workRights}:${paid.toFixed(2)}:${days}:${worth.toFixed(2)}:${day.map((value) => value.toFixed(4)).join('/')}`;
  });
}

/**
 * Kuşatma yoklaması (Tur 136): izin 60 gününde kimse zaferin üçte birine
 * varmıyor. Kopyada oyuncu eşikte, en güçlü rakip onun %40'ında; kuşatma
 * cevapsız, kalkanla, karşı saldırıyla ve halka arzla sonuna kadar gidiyor.
 * Lig hep Dengeli: öbür zorlukların temposu ayarlarda.
 */
export function siegeProbe(state: GameState): string[] {
  const world = JSON.parse(JSON.stringify(state)) as GameState;
  const me = world.companies[world.playerCompanyId]!;
  for (const company of Object.values(world.companies)) world.time.day = Math.max(world.time.day, company.lockedUntilDay ?? 0);
  me.cash += SIEGE.at * victoryNetWorth(world) - createdValue(world) + 1_000_000;
  recomputeNetWorth(world);
  const rival = Object.values(world.companies).filter((company) => !company.isPlayer).sort((a, b) => b.netWorth - a.netWorth || (a.id < b.id ? -1 : 1))[0];
  if (!rival) return ['probe-siege:-'];
  rival.cash += 0.4 * me.netWorth - rival.netWorth;
  recomputeNetWorth(world);
  runSiegeTick(world);
  const parts = [`siege-settings:${JSON.stringify(SIEGE)}`];
  for (const answer of ['none', 'shield', 'attack', 'issue'] as const) {
    const copy = JSON.parse(JSON.stringify(world)) as GameState;
    const mine = copy.companies[me.id]!;
    if (answer === 'shield') setShield(copy, true);
    if (answer === 'attack') placeTakeoverOrder(copy, me.id, rival.id);
    if (answer === 'issue') issueShares(copy, me.id, issueQuote(copy, me.id).maxShares);
    const told = siegeOutlook(copy)?.now;
    while (copy.siege && !copy.siege.over && !copy.gameOver) {
      copy.time.day += 1;
      runOrderTick(copy);
      runTakeoverTick(copy, () => {});
      runSiegeTick(copy);
      recomputeNetWorth(copy);
    }
    const left = copy.companies[rival.id];
    const line = [mine.cash, mine.netWorth, left?.cash ?? 0, left?.debt ?? 0].map((value) => value.toFixed(2)).join('/');
    const shares = [sharesHeld(copy, me.id, me.id), left ? sharesHeld(copy, rival.id, me.id) : 0, sharesHeld(copy, me.id, rival.id), sharesOutstanding(copy, me.id)].join('/');
    parts.push(`probe-siege:${answer}:${copy.gameOver ? 'lost' : (copy.siege?.over?.how ?? '-')}:${copy.time.day - world.time.day}:${copy.siege?.openUntil ?? '-'}:${told?.lostIn ?? '-'}/${told?.takenIn ?? '-'}:${line}:${shares}`);
  }
  return parts;
}

/**
 * Ar-Ge sondası (Tur 99): izin 60 gününde kimse Ar-Ge ya da pazarlama
 * kurmuyor, dolu mağazanın primi (geri çevrilen müşteriyle fiyat) izde
 * görünmüyordu; fiyat formülü değişince iz aynı kaldı. Kopyada izin
 * mağazasının bölgesi doymuş ve kalabalık sayılıyor, mağaza dün müşterisinin
 * %40'ını geri çevirmiş; Ar-Ge'siz ve Ar-Ge'li birer pazar günü (defterler
 * sıfırdan): fiyat ve bugün geri çevrilen müşteri.
 */
export function premiumProbe(state: GameState): string[] {
  const shop = Object.keys(state.buildings)
    .sort()
    .map((id) => state.buildings[id]!)
    .find((building) => building.companyId === state.playerCompanyId && BUILDING_BY_ID[building.defId]?.role === 'outlet');
  if (!shop) return ['probe-premium:-'];
  const category = BUILDING_BY_ID[shop.defId]!.category as CategoryId;
  return [0, 0.2].map((research) => {
    const world = JSON.parse(JSON.stringify(state)) as GameState;
    const outlet = world.buildings[shop.id]!;
    const district = world.districts[outlet.districtId]!;
    district.unmet[category] = 0;
    district.outletCount[category] = 6;
    world.companies[world.playerCompanyId]!.research[category] = research;
    outlet.priceMultiplier = 0.95;
    outlet.excess = 0.4;
    // Defterler bir pazar gününden önceki gibi sıfır: bugün geri çevrilen
    // müşteri bugünün satışından (Bugbot #131).
    resetDailyLedgers(world);
    runMarketTick(world);
    return `probe-premium:${research}:${outlet.priceMultiplier.toFixed(6)}:${(outlet.excess ?? 0).toFixed(6)}`;
  });
}

function fingerprintOf(state: GameState, probe: GameState): string {
  return fnv([...fingerprintParts(state), ...ruleProbeParts(probe)].join('|'));
}

function fingerprintParts(state: GameState): string[] {
  const parts: string[] = [String(state.time.day), String(state.rng.s)];
  // Fırsatların takvimi ve ödülleri de izde (ödül alınmasa da).
  parts.push(`bubbles:${state.bubblesShown ?? 0}/${state.bubblesCaught ?? 0}/${state.nextBubbleDay ?? '-'}`);
  parts.push(`quests:${state.questsDone ?? 0}`);
  // Şehir projesi takvimi (Tur 37d): ilk proje izin 60 gününden sonra açılıyor, takvimi önceden belli.
  parts.push(`project:${state.nextProjectDay ?? '-'}:${state.project?.defId ?? '-'}:${state.cityProjects?.length ?? 0}`);
  parts.push(...lateGameProbe(state));
  for (const quest of state.quests?.items ?? []) parts.push(`${quest.defId}:${quest.target}:${quest.reward}:${quest.doneDay ?? '-'}`);
  for (const id of Object.keys(state.companies).sort()) {
    const c = state.companies[id]!;
    parts.push(`${id}:${Math.round(c.cash)}:${Math.round(c.netWorth)}`);
  }
  for (const id of Object.keys(state.buildings).sort()) {
    const b = state.buildings[id]!;
    parts.push(`${b.defId}@${b.tileId}:${b.companyId}`);
  }
  for (const id of Object.keys(state.market.spot).sort()) parts.push(`${id}=${state.market.spot[id]!.toFixed(6)}`);
  return parts;
}

/** Önbelleksiz hesap (test: dil değişince iz aynı kalmalı). */
export function computeSimFingerprint(): string {
  const engine = fingerprintWorld();
  const probe = ruleProbeWorld();
  for (let day = 1; day <= FINGERPRINT_DAYS; day++) fingerprintDay(engine, probe, day);
  return fingerprintOf(engine.getState(), probe.getState());
}

/** İzin özetlenmemiş parçaları: testler bir yoklamanın gerçekten bir şey ölçtüğünü görsün. */
export function simFingerprintParts(): string[] {
  const engine = fingerprintWorld();
  const probe = ruleProbeWorld();
  for (let day = 1; day <= FINGERPRINT_DAYS; day++) fingerprintDay(engine, probe, day);
  return [...fingerprintParts(engine.getState()), ...ruleProbeParts(probe.getState())];
}

/**
 * Aynı iz, tarayıcıda parça parça: 10 günde bir kontrolü bırakıyor, tablo
 * açılırken arayüz donmuyor. Sonuç `simFingerprint` ile paylaşılıyor.
 */
export async function simFingerprintAsync(yieldEvery = 10): Promise<string> {
  if (fingerprint) return fingerprint;
  const engine = fingerprintWorld();
  const probe = ruleProbeWorld();
  for (let day = 1; day <= FINGERPRINT_DAYS; day++) {
    fingerprintDay(engine, probe, day);
    if (day % yieldEvery === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  fingerprint ??= fingerprintOf(engine.getState(), probe.getState());
  return fingerprint;
}

/** 64 bitlik FNV-1a benzeri özet (iki 32 bitlik koldan), onaltılık. */
export function fnv(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = Math.imul(b ^ c, 2246822519) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------- tekrar

export interface ReplayResult {
  ok: boolean;
  /** Tekrarda bulunan skor ve eğri. */
  score: number;
  curve: number[];
  reason?: string;
}

/** Bir lig koşusunun başlangıç dünyası. */
export function createLeagueGame(weekId: string, companyName: string, ceoId: string | null): GameState {
  return createNewGame({ companyName, ceoId, league: { weekId } });
}

function sameCurve(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/**
 * Koşuyu baştan oynatır. `yieldEvery` verilirse her N günde bir kontrolü
 * bırakır (tarayıcıda arayüz donmasın diye) — sonucu değiştirmez. Skor da
 * eğri de tutmalı: eğri hayalet karşılaştırmasında gösteriliyor.
 */
export async function replayRun(
  run: LeagueRun,
  options: { yieldEvery?: number; onProgress?: (day: number) => void } = {},
): Promise<ReplayResult> {
  const engine = new GameEngine(createLeagueGame(run.weekId, run.companyName, run.ceoId));
  const state = () => engine.getState();
  const byDay = new Map<number, GameCommand[]>();
  for (const [day, command] of run.log) {
    const list = byDay.get(day) ?? [];
    list.push(command);
    byDay.set(day, list);
  }

  while (state().league && state().league!.finishedDay === undefined) {
    const day = state().time.day;
    for (const command of byDay.get(day) ?? []) engine.dispatch(command);
    engine.runDay();
    if (options.yieldEvery && state().time.day % options.yieldEvery === 0) {
      options.onProgress?.(state().time.day);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    if (state().time.day > leagueLength(run.weekId) + 5) break; // emniyet
  }

  const score = state().league?.score ?? 0;
  const curve = state().league?.curve ?? [];
  if (score !== run.score) {
    return { ok: false, score, curve, reason: `Tekrarda skor ${formatMoney(score)}, iddia ${formatMoney(run.score)}.` };
  }
  if (!sameCurve(curve, run.curve)) return { ok: false, score, curve, reason: 'Tekrarda eğri tutmadı.' };
  return { ok: true, score, curve };
}

// ---------------------------------------------------------------- doğrulama

export type RunRejection =
  /** Kod okunamıyor. */
  | 'unreadable'
  /** Kod sınırı aşıyor. */
  | 'tooLarge'
  /** Kodun yapısı bozuk (alan türü, tanınmayan komut, sınır dışı gün). */
  | 'malformed'
  /** Satırın beyan ettiği skor, hafta, ad ya da CEO koddakiyle aynı değil. */
  | 'mismatch'
  /** Bu sürümde tekrar skoru tutmadı: sahte ya da bozuk. */
  | 'replay'
  /** Skor tuttu, eğri tutmadı. */
  | 'curve'
  /** Başka bir simülasyon sürümünde oynanmış; bu sürümle tutmuyor (sahte değil). */
  | 'version'
  /** Parmak izsiz eski kod; bu sürümle tutmuyor, hangi sürümde oynandığı bilinmiyor. */
  | 'unknownVersion'
  /** Tekrar sırasında hata. */
  | 'error';

export interface VerifiedRun {
  status: 'ok';
  score: number;
  curve: number[];
  companyName: string;
  ceoId: string | null;
  /** Günlük boş mu (kopya tespiti hiç oynanmamış koşuları ayırmasın). */
  idle: boolean;
}

export interface RejectedRun {
  status: 'bad';
  kind: RunRejection;
  /** Tekrarın bulduğu skor (tekrar koştuysa). */
  score?: number;
}

export type RunVerdict = VerifiedRun | RejectedRun;

/** Satırın beyanı: tabloya yazılan alanlar. */
export interface RunClaim {
  weekId: string;
  score: number;
  companyName?: string;
  ceoId?: string | null;
}

/**
 * Bir koşuyu doğrular. Satırın beyanı verilirse beyan koda birebir uymalı;
 * sonra koşu bu tarayıcıda yeniden oynanıyor. Doğrulanan koşunun skoru,
 * eğrisi, adı ve CEO'su tekrarın kendisinden — satırdan değil.
 */
export async function verifyRun(
  code: string,
  claim?: RunClaim,
  options: { yieldEvery?: number; onProgress?: (day: number) => void } = {},
): Promise<RunVerdict> {
  const decoded = decodeRunChecked(code);
  if ('error' in decoded) return { status: 'bad', kind: decoded.error };
  const run = decoded.run;
  if (
    claim &&
    (claim.weekId !== run.weekId ||
      claim.score !== run.score ||
      (claim.companyName !== undefined && claim.companyName !== run.companyName) ||
      (claim.ceoId !== undefined && claim.ceoId !== run.ceoId))
  ) {
    return { status: 'bad', kind: 'mismatch' };
  }
  let result: ReplayResult;
  try {
    result = await replayRun(run, options);
  } catch {
    return { status: 'bad', kind: 'error' };
  }
  if (result.ok) {
    return { status: 'ok', score: result.score, curve: result.curve, companyName: run.companyName, ceoId: run.ceoId, idle: run.log.length === 0 };
  }
  // Tutmayan koşu: sürüm farkı mı, sahte mi?
  const kind: RunRejection =
    run.sim === undefined ? 'unknownVersion' : run.sim !== simFingerprint() ? 'version' : result.score === run.score ? 'curve' : 'replay';
  return { status: 'bad', kind, score: result.score };
}

// ---------------------------------------------------------------- sıralama

export interface LeagueRow {
  id: string;
  submittedAt: string;
}

export interface LeagueStanding<T extends LeagueRow> {
  /** Doğrulanmış, tekrarın skoruyla sıralı; her koşu bir kez. */
  ranked: Array<{ entry: T; verdict: VerifiedRun }>;
  /** Henüz doğrulanmadı. */
  pending: T[];
  /** Doğrulanamadı (neden ve varsa tekrarın skoru). */
  rejected: Array<{ entry: T; verdict: RejectedRun }>;
  /** Doğrulanmış ama sıralamadaki bir koşunun aynısı (eğri ve skor). */
  copies: Array<{ entry: T; verdict: VerifiedRun; of: T }>;
}

/**
 * Tablonun kendisi. Satırın beyan ettiği skor sıralamaya girmiyor; yalnızca
 * doğrulanmış koşular, tekrarın skoruyla. Aynı eğri ve skoru taşıyan
 * koşulardan yalnızca önce gönderildiğini beyan eden sayılıyor (beyan
 * edilen zaman satırın kendisinden; sunucusuz bir tabloda başka saat yok).
 */
export function rankLeague<T extends LeagueRow>(
  entries: readonly T[],
  verdictOf: (entry: T) => RunVerdict | undefined,
): LeagueStanding<T> {
  const standing: LeagueStanding<T> = { ranked: [], pending: [], rejected: [], copies: [] };
  const verified: Array<{ entry: T; verdict: VerifiedRun }> = [];
  for (const entry of entries) {
    const verdict = verdictOf(entry);
    if (!verdict) standing.pending.push(entry);
    else if (verdict.status === 'bad') standing.rejected.push({ entry, verdict });
    else verified.push({ entry, verdict });
  }
  verified.sort((a, b) => a.entry.submittedAt.localeCompare(b.entry.submittedAt) || a.entry.id.localeCompare(b.entry.id));
  const firstOf = new Map<string, T>();
  for (const row of verified) {
    const key = `${row.verdict.score}|${row.verdict.curve.join(',')}`;
    const first = row.verdict.idle ? undefined : firstOf.get(key);
    if (first) standing.copies.push({ ...row, of: first });
    else {
      if (!row.verdict.idle) firstOf.set(key, row.entry);
      standing.ranked.push(row);
    }
  }
  standing.ranked.sort((a, b) => b.verdict.score - a.verdict.score);
  return standing;
}
