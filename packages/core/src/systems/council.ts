import { CATEGORIES, COUNCIL, CONSUMER_CATEGORIES, CRISIS_BY_ID, CRISIS_MOTION_TEXT, MOTION_BIAS, MOTION_TEXT, RELATION } from '@capital/content';
import { cityHasHotel, cityRooms } from './tourism';
import type { CategoryId, MotionKind, NpcProfileDef } from '@capital/content';
import { createRng, nextInt, nextRange } from '../rng';
import { pushNews } from '../news';
import { rivalProfiles } from '../profiles';
import { formatMoney } from '../selectors';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { cityGap, crisesEnabled } from './economy';
import { noteFeat } from './feats';
import { noteRelation, relationQuote, stanceOf } from './relations';
import type { CommandResult, CompanyState, GameState, MotionState, PolicyState } from '../types';

/**
 * Belediye meclisi ve lobicilik.
 *
 * Takvim: 120. günden itibaren her 90 günde bir oturum. Oturum açılınca
 * iki önerge açıklanıyor, 20 gün lobi penceresi var, sonra oylama.
 *
 * Destek = meclisin kendi eğilimi + lobi kayması. Kayma her taraf için
 * `swingPerUnit · √(harcama / ölçek)` — azalan verim, toplamda ±%30
 * tavan. %50 ve üstü geçer. Zar YALNIZCA önergeyi ve meclisin eğilimini
 * belirliyor ve o zar dışsal (tohum ^ gün): eşli deneylerde iki kol aynı
 * önergeyi aynı eğilimle görür, fark yalnızca lobiden doğar.
 *
 * Sonuç haberi kimin ne kadar ittiğini yazıyor; aynı lobiyle aynı sonuç.
 */

const COUNCIL_SALT = 2_246_822_519;

function ensureCouncil(state: GameState) {
  return (state.council ??= { nextSessionDay: COUNCIL.firstSessionDay, session: null, history: [] });
}

/** Bir tarafın lobi toplamından destek kayması (işaretsiz). */
function sideSwing(total: number): number {
  if (total <= 0) return 0;
  return COUNCIL.swingPerUnit * Math.sqrt(total / COUNCIL.influenceScale);
}

export interface SupportBreakdown {
  support: number;
  base: number;
  /** Şirket → destek payına katkısı (işaretli, yüzde puanı değil oran). */
  contributions: Array<{ companyId: string; delta: number; spent: number }>;
}

/**
 * Önergenin bugünkü desteği ve kimin ne kadar kaydırdığı.
 *
 * Bir tarafın kayması harcamaya göre şirketlere bölüştürülüyor; tavan
 * uygulanınca katkılar aynı oranda kırpılıyor. Böylece haberdeki
 * katkıların toplamı her zaman ekrandaki desteğe eşit.
 */
export function motionSupport(motion: MotionState): SupportBreakdown {
  let forTotal = 0;
  let againstTotal = 0;
  for (const amount of Object.values(motion.lobby)) {
    if (amount > 0) forTotal += amount;
    else againstTotal -= amount;
  }
  const rawFor = sideSwing(forTotal);
  const rawAgainst = sideSwing(againstTotal);
  const net = rawFor - rawAgainst;
  const capped = Math.max(-COUNCIL.maxSwing, Math.min(COUNCIL.maxSwing, net));
  const scale = net !== 0 ? capped / net : 1;

  const contributions = Object.entries(motion.lobby)
    .filter(([, amount]) => amount !== 0)
    .map(([companyId, amount]) => {
      const share = amount > 0 ? (forTotal > 0 ? amount / forTotal : 0) : againstTotal > 0 ? -amount / againstTotal : 0;
      const delta = (amount > 0 ? rawFor : -rawAgainst) * share * scale;
      return { companyId, delta, spent: Math.abs(amount) };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  return {
    support: Math.max(0, Math.min(1, motion.baseSupport + capped)),
    base: motion.baseSupport,
    contributions,
  };
}

// ------------------------------------------------------------ önergeler

function fill(template: string, district?: string, category?: string): string {
  return template
    .replace(/\{district\}/g, district ?? tc('core.council.defaultDistrict'))
    .replace(/\{category\}/g, category ?? tc('core.council.defaultCategory'));
}

export function generateMotions(state: GameState): MotionState[] {
  const day = state.time.day;
  const dice = createRng((state.meta.seed ^ Math.imul(day, COUNCIL_SALT)) >>> 0);
  const kinds: MotionKind[] = ['category_tax', 'category_relief', 'infrastructure', 'permit_relief'];
  const locked = state.districts.filter(
    (district) => district.opensOnDay !== undefined && district.opensOnDay - day > COUNCIL.lobbyWindowDays + COUNCIL.zoningMinLeadDays,
  );
  if (locked.length > 0) kinds.push('zoning_rush');

  const motions: MotionState[] = [];
  const used = new Set<MotionKind>();
  for (let index = 0; index < COUNCIL.motionsPerSession; index++) {
    const pool = kinds.filter((kind) => !used.has(kind));
    if (pool.length === 0) break;
    const kind = pool[nextInt(dice, 0, pool.length)]!;
    used.add(kind);

    let districtId: number | undefined;
    let category: CategoryId | undefined;
    if (kind === 'zoning_rush') districtId = locked[nextInt(dice, 0, locked.length)]!.id;
    if (kind === 'infrastructure') {
      const open = state.districts.filter((d) => d.opensOnDay === undefined || d.opensOnDay <= day);
      districtId = open[nextInt(dice, 0, open.length)]!.id;
    }
    if (kind === 'category_tax' || kind === 'category_relief') {
      // Şehirde otel varsa konaklama da (Tur 93); yoksa liste ve zar eskisi.
      const categories: readonly CategoryId[] = cityHasHotel(state) ? [...CONSUMER_CATEGORIES, 'lodging'] : CONSUMER_CATEGORIES;
      category = categories[nextInt(dice, 0, categories.length)]!;
    }

    const districtName = districtId !== undefined ? state.districts[districtId]!.name : undefined;
    const categoryName = category ? CATEGORIES[category].name : undefined;
    const text = MOTION_TEXT[kind];
    motions.push({
      id: `m${day}-${index}`,
      kind,
      title: fill(text.title, districtName, categoryName),
      summary: fill(text.summary, districtName, categoryName),
      ...(districtId !== undefined ? { districtId } : {}),
      ...(category ? { category } : {}),
      baseSupport: nextRange(dice, COUNCIL.baseSupportMin, COUNCIL.baseSupportMax) + MOTION_BIAS[kind],
      lobby: {},
    });
  }
  const crisisMotion = crisisMotionOf(state, motions);
  if (crisisMotion) {
    // Zarı oturumun önergelerinden SONRA: krizsiz oturumun zarı eskisi.
    motions.push({
      ...crisisMotion,
      id: `m${day}-${motions.length}`,
      baseSupport: nextRange(dice, COUNCIL.baseSupportMin, COUNCIL.baseSupportMax) + COUNCIL.crisisMotionBias,
      lobby: {},
    });
  }
  return motions;
}

/**
 * Krizin önergesi (Tur 102): kriz uyarıda ya da sürüyorsa ve oylamaya
 * yetişiyorsa, kategoride boşluk azsa kriz kârına vergi, çoksa teşvik.
 * Aynı kategoride yürürlükte bir karar ya da aynı oturumda önerge varsa
 * yok: ikisi üst üste binmesin.
 */
function crisisMotionOf(
  state: GameState,
  motions: readonly MotionState[],
): Pick<MotionState, 'kind' | 'category' | 'title' | 'summary'> | null {
  const crisis = state.crisis;
  const def = crisis && crisesEnabled(state) ? CRISIS_BY_ID[crisis.defId] : undefined;
  const motion = def?.motion;
  if (!crisis || !def || !motion) return null;
  // Uyarıda da (Bugbot #134): senaryonun krizi uzun uyarıyla senaryonun son günü bitiyor.
  if (crisis.endDay - state.time.day <= COUNCIL.lobbyWindowDays) return null;
  const { category } = motion;
  if (motions.some((m) => m.category === category)) return null;
  if ((state.policies ?? []).some((p) => p.category === category && p.untilDay > state.time.day)) return null;
  const kind = cityGap(state, category) < motion.taxBelowGap ? 'category_tax' : 'category_relief';
  const text = CRISIS_MOTION_TEXT[`${def.id}_${kind === 'category_tax' ? 'tax' : 'relief'}`];
  if (!text) return null;
  const name = CATEGORIES[category].name;
  return { kind, category, title: fill(text.title, undefined, name), summary: fill(text.summary, undefined, name) };
}

// -------------------------------------------------------------- çıkar

function ownedShareIn(state: GameState, companyId: string, districtId: number): number {
  let owned = 0;
  let plots = 0;
  for (const tile of state.map.tiles) {
    if (tile.districtId !== districtId || tile.kind !== 'plot') continue;
    plots++;
    if (tile.ownerId === companyId) owned++;
  }
  return plots > 0 ? owned / plots : 0;
}

/**
 * Şirketin kategorideki payı: tüketici kategorisinde pazar payı; konaklamada
 * (Tur 93) şehrin otel odalarındaki payı — pazar payı yalnız tüketici
 * kategorilerinde tutuluyor, konaklamanınki hep sıfırdı (Codex #123).
 */
function categoryExposure(state: GameState, companyId: string, category: CategoryId): number {
  if (category !== 'lodging') return state.companies[companyId]?.marketShare[category] ?? 0;
  const all = Object.values(state.buildings);
  const total = cityRooms(all);
  return total > 0 ? cityRooms(all.filter((building) => building.companyId === companyId)) / total : 0;
}

/**
 * Bir şirketin önergeye çıkarı, −1..1.
 *
 * Doktrin burada konuşuyor: vergi gelen kategoride payın büyükse karşı,
 * teşvikte lehte; metro gelecek bölgede arsan varsa lehte; genişlemeci
 * ruhsat kolaylığını ve erken imarı ister, arsa spekülatörü erken imara
 * karşıdır (arz artarsa elindeki arsa ucuzlar).
 */
export function interestOf(state: GameState, company: CompanyState, motion: MotionState, profile?: NpcProfileDef): number {
  const clamp = (value: number) => Math.max(-1, Math.min(1, value));
  switch (motion.kind) {
    case 'category_tax':
      return clamp(-categoryExposure(state, company.id, motion.category!) * 3);
    case 'category_relief':
      return clamp(categoryExposure(state, company.id, motion.category!) * 3);
    case 'infrastructure': {
      const share = ownedShareIn(state, company.id, motion.districtId!);
      return clamp(share * 4 * (profile?.trait === 'landlord' ? 1.5 : 1));
    }
    case 'permit_relief':
      return profile?.trait === 'expansionist' ? 0.7 : 0.3;
    case 'zoning_rush':
      if (profile?.trait === 'landlord') return -0.6;
      return profile?.trait === 'expansionist' ? 0.6 : 0.15;
  }
}

/** Rakibin bir önerge için ayıracağı bütçe tavanı. */
function rivalLobbyBudget(company: CompanyState, profile: NpcProfileDef): number {
  return Math.min(company.cash * 0.04, 300_000) * profile.aggression;
}

function rivalsLobby(state: GameState, motions: MotionState[]): void {
  const player = state.companies[state.playerCompanyId];
  rivalProfiles(state).forEach((profile) => {
    const company = state.companies[profile.id];
    if (!company) return;
    // Oyuncuya karşı duruş (Tur 59): oyuncunun çıkarı rakibin çıkarına giriyor.
    const stance = stanceOf(state, company.id);
    let spoke = false;
    for (const motion of motions) {
      if (motion.lobby[company.id] !== undefined) continue;
      const own = interestOf(state, company, motion, profile);
      const amount = Math.round(rivalLobbyBudget(company, profile) * own);
      let total = amount;
      if (stance && player) {
        const theirs = interestOf(state, player, motion);
        const weight = stance === 'hostile' ? -RELATION.spiteInterest : RELATION.allyInterest;
        const budget = rivalLobbyBudget(company, profile) * (stance === 'hostile' ? RELATION.lobbyBudgetMultiple : 1);
        total = Math.round(budget * Math.max(-1, Math.min(1, own + weight * theirs)));
      }
      if (Math.abs(total) < 10_000 || Math.abs(total) > company.cash) continue;
      company.cash -= Math.abs(total);
      motion.lobby[company.id] = total;
      // Duruşun eklediği pay tepki sayılıyor: oylamada hafızaya girmiyor.
      const added = Math.sign(total) === Math.sign(amount) ? Math.abs(total) - Math.abs(amount) : Math.abs(total);
      if (stance && added >= 1) {
        (motion.reactions ??= {})[company.id] = added;
        if (!spoke) {
          spoke = true;
          const hostile = stance === 'hostile';
          pushNews(
            state,
            hostile ? 'rival' : 'good',
            tc(hostile ? 'core.relations.counterLobbyTitle' : 'core.relations.allyLobbyTitle', { name: company.name }),
            [
              tc(hostile ? 'core.relations.spiteLobbyBody' : 'core.relations.allyInterestBody', { title: motion.title, spent: formatMoney(Math.abs(total)) }),
              relationQuote(state, company, hostile ? 'counterLobby' : 'allyLobby'),
            ]
              .filter(Boolean)
              .join(' '),
            company.id,
          );
        }
      }
    }
  });
}

/**
 * Oyuncuya özel lobi (Tur 59): husumetli rakip oyuncunun bağışına karşı,
 * müttefik yanında bağış yapıyor — oyuncunun bağışının bir payı kadar,
 * kendi lobi bütçesinin iki katına kadar. Kendi çıkarı aksini söylüyorsa
 * (önergede öbür tarafa bağışı varsa) yapmıyor.
 *
 * Her gün, oylama gününde de oylamadan önce: oyuncu son gün bağış yapsa
 * da tepki oylamaya yetişiyor, oyuncu da gördüğüne yanıt verebiliyor.
 */
function rivalsRespond(state: GameState, motions: MotionState[]): void {
  const playerId = state.playerCompanyId;
  rivalProfiles(state).forEach((profile) => {
    const company = state.companies[profile.id];
    if (!company) return;
    const stance = stanceOf(state, company.id);
    if (!stance) return;
    let spoke = false;
    for (const motion of motions) {
      const player = motion.lobby[playerId] ?? 0;
      if (player === 0) continue;
      const side = stance === 'hostile' ? -Math.sign(player) : Math.sign(player);
      const own = motion.lobby[company.id] ?? 0;
      if (own !== 0 && Math.sign(own) !== side) continue;
      const share = stance === 'hostile' ? RELATION.counterLobby : RELATION.allyLobby;
      const target = Math.min(Math.abs(player) * share, rivalLobbyBudget(company, profile) * RELATION.lobbyBudgetMultiple);
      const done = motion.reactions?.[company.id] ?? 0;
      const add = Math.round(target - done);
      if (add < 10_000 || add > company.cash) continue;
      company.cash -= add;
      motion.lobby[company.id] = own + side * add;
      (motion.reactions ??= {})[company.id] = done + add;
      if (done === 0 && !spoke) {
        spoke = true;
        const hostile = stance === 'hostile';
        pushNews(
          state,
          hostile ? 'rival' : 'good',
          tc(hostile ? 'core.relations.counterLobbyTitle' : 'core.relations.allyLobbyTitle', { name: company.name }),
          [
            tc(hostile ? 'core.relations.counterLobbyBody' : 'core.relations.allyLobbyBody', { title: motion.title, spent: formatMoney(add) }),
            relationQuote(state, company, hostile ? 'counterLobby' : 'allyLobby'),
          ]
            .filter(Boolean)
            .join(' '),
          company.id,
        );
      }
    }
  });
}

/**
 * Oylamada hafıza (Tur 59): oyuncunun bağış yaptığı önergede kendi
 * çıkarıyla bağış yapmış rakip aynı ya da karşı tarafta. Tepki bağışı
 * sayılmıyor: husumet kendi kendini beslemesin.
 */
function rememberVote(state: GameState, motion: MotionState): void {
  const player = motion.lobby[state.playerCompanyId] ?? 0;
  if (player === 0) return;
  for (const [companyId, amount] of Object.entries(motion.lobby)) {
    if (companyId === state.playerCompanyId) continue;
    const reaction = motion.reactions?.[companyId] ?? 0;
    const own = amount - Math.sign(amount) * reaction;
    if (Math.abs(own) < 1) continue;
    noteRelation(state, companyId, Math.sign(own) === Math.sign(player) ? 'lobbyWith' : 'lobbyAgainst');
  }
}

// ------------------------------------------------------------- etkiler

function applyMotion(state: GameState, motion: MotionState): string {
  const day = state.time.day;
  switch (motion.kind) {
    case 'category_tax':
    case 'category_relief': {
      const rate = motion.kind === 'category_tax' ? COUNCIL.taxRate : COUNCIL.reliefRate;
      const policy: PolicyState = {
        kind: motion.kind,
        category: motion.category!,
        rate,
        untilDay: day + COUNCIL.policyDays,
        title: motion.title,
      };
      (state.policies ??= []).push(policy);
      return tc('core.council.policyDays', { days: COUNCIL.policyDays });
    }
    case 'permit_relief':
      (state.policies ??= []).push({
        kind: 'permit_relief',
        rate: COUNCIL.permitDiscount,
        untilDay: day + COUNCIL.permitDays,
        title: motion.title,
      });
      return tc('core.council.permitEffect', {
        days: COUNCIL.permitDays,
        discount: Math.round(COUNCIL.permitDiscount * 100),
      });
    case 'infrastructure': {
      const district = state.districts[motion.districtId!]!;
      district.infrastructure = (district.infrastructure ?? 0) + 1;
      for (const tile of state.map.tiles) {
        if (tile.districtId === district.id) tile.landValue *= 1 + COUNCIL.infrastructureLandBoost;
      }
      return tc('core.council.infrastructureEffect', {
        district: district.name,
        boost: Math.round(COUNCIL.infrastructureLandBoost * 100),
      });
    }
    case 'zoning_rush': {
      const district = state.districts[motion.districtId!]!;
      if (district.opensOnDay === undefined) return tc('core.council.alreadyOpen');
      district.opensOnDay = Math.max(day + COUNCIL.zoningMinLeadDays, district.opensOnDay - COUNCIL.zoningAdvanceDays);
      // Bu haber imar duyurusunun yerine de geçiyor: 30 gün kala düşen
      // duyuru günü öne çekmeyle geride kalmış olabilir.
      return tc('core.council.zoningEffect', { district: district.name, days: district.opensOnDay - day });
    }
  }
}

function explain(state: GameState, motion: MotionState, breakdown: SupportBreakdown): string {
  const percent = (value: number) => Math.round(value * 100);
  const parts = breakdown.contributions.slice(0, 3).map((entry) => {
    const name = state.companies[entry.companyId]?.name ?? tc('core.council.someCompany');
    const params = { name, points: Math.abs(Math.round(entry.delta * 100)), spent: formatMoney(entry.spent) };
    return entry.delta >= 0 ? tc('core.council.lobbyFor', params) : tc('core.council.lobbyAgainst', params);
  });
  const support = percent(breakdown.support);
  const base = percent(breakdown.base);
  return parts.length > 0
    ? tc('core.council.explain', { support, base, lobby: parts.join(', ') })
    : tc('core.council.explainNoLobby', { support, base });
}

// ---------------------------------------------------------------- tick

/** Süresi dolan kararları düşürür. */
function expirePolicies(state: GameState): void {
  if (!state.policies) return;
  const before = state.policies.length;
  state.policies = state.policies.filter((policy) => policy.untilDay > state.time.day);
  if (state.policies.length < before) {
    pushNews(state, 'neutral', tc('core.council.expiredTitle'), tc('core.council.expiredBody'));
  }
}

export function runCouncilTick(state: GameState): void {
  // Kararlar meclis kapatılsa da süresinde biter — yoksa vergi sonsuza
  // dek yürürlükte kalırdı.
  expirePolicies(state);
  if (state.flags.council === false) {
    const session = state.council?.session;
    if (session) {
      // Açık oturum oylanmadan dağılıyor: bağışlar sahiplerine dönüyor.
      for (const motion of session.motions) {
        for (const [companyId, amount] of Object.entries(motion.lobby)) {
          const company = state.companies[companyId];
          if (company) company.cash += Math.abs(amount);
        }
      }
      state.council!.session = null;
    }
    return;
  }
  const council = ensureCouncil(state);
  const day = state.time.day;

  const session = council.session;
  if (session) {
    // Rakipler oturumun üçüncü gününde lobi yapıyor: oyuncu önergeleri
    // görüp kimin hangi tarafta olduğunu izleyebilsin, ama son güne kadar
    // beklemesin — lobi kamuya açık ve tepki verilebilir olmalı.
    if (day === session.openedDay + 3) rivalsLobby(state, session.motions);
    if (day >= session.openedDay + 3 && state.flags.npcCompetition !== false) rivalsRespond(state, session.motions);

    if (day >= session.voteDay) {
      for (const motion of session.motions) {
        rememberVote(state, motion);
        const breakdown = motionSupport(motion);
        const passed = breakdown.support >= 0.5;
        motion.result = { passed, support: breakdown.support, day };
        // Kariyer (Tur 41): oyuncunun lobi yaptığı taraf kazandı mı?
        const side = motion.lobby[state.playerCompanyId] ?? 0;
        if ((side > 0 && passed) || (side < 0 && !passed)) noteFeat(state, 'motionsWon');
        const effect = passed ? ` ${applyMotion(state, motion)}` : '';
        pushNews(
          state,
          passed ? 'good' : 'neutral',
          passed
            ? tc('core.council.passedTitle', { title: motion.title })
            : tc('core.council.rejectedTitle', { title: motion.title }),
          `${explain(state, motion, breakdown)}${effect}`,
          motion.districtId !== undefined ? { districtId: motion.districtId } : undefined,
        );
      }
      council.history = [...session.motions, ...council.history].slice(0, 8);
      council.session = null;
      council.nextSessionDay = day + COUNCIL.sessionEveryDays - COUNCIL.lobbyWindowDays;
    }
    return;
  }

  if (day < council.nextSessionDay) return;
  const motions = generateMotions(state);
  if (motions.length === 0) return;
  council.session = { openedDay: day, voteDay: day + COUNCIL.lobbyWindowDays, motions };
  pushNews(
    state,
    'neutral',
    tc('core.council.sessionTitle'),
    tc('core.council.sessionBody', { days: COUNCIL.lobbyWindowDays, motions: motions.map((m) => m.title).join(' · ') }),
  );
}

// ------------------------------------------------------------- oyuncu

export function lobby(
  state: GameState,
  companyId: string,
  motionId: string,
  side: 'for' | 'against',
  amount: number,
): CommandResult {
  const session = state.council?.session;
  if (state.flags.council === false || !session) return { ok: false, reason: tc('core.council.notInSession') };
  const motion = session.motions.find((m) => m.id === motionId);
  if (!motion) return { ok: false, reason: tc('core.council.motionNotFound') };
  // Bir önergede tek taraf: iki tarafa birden bağış kamuya açık kayıtta
  // birbirini silerdi, harcanan para ise gerçek olurdu.
  const previous = motion.lobby[companyId] ?? 0;
  if ((previous > 0 && side === 'against') || (previous < 0 && side === 'for')) {
    return { ok: false, reason: tc('core.council.sideLocked') };
  }
  const company = state.companies[companyId];
  if (!company) return { ok: false, reason: tc('core.council.unknownCompany') };
  const spend = Math.round(amount);
  if (!(spend > 0)) return { ok: false, reason: tc('core.council.amountPositive') };
  if (spend > company.cash) return { ok: false, reason: tc('core.council.noCash') };

  company.cash -= spend;
  motion.lobby[companyId] = (motion.lobby[companyId] ?? 0) + (side === 'for' ? spend : -spend);
  return { ok: true };
}

// ------------------------------------------------------- okuyucular

/** Kategori cirosuna uygulanan net oran (+ teşvik, − vergi). */
export function categoryRevenueRate(state: GameState, category: CategoryId): number {
  let rate = 0;
  for (const policy of state.policies ?? []) {
    if (policy.category !== category) continue;
    if (policy.kind === 'category_tax') rate -= policy.rate;
    if (policy.kind === 'category_relief') rate += policy.rate;
  }
  return rate;
}

/** İnşaat maliyetine çarpan (ruhsat kolaylığı). */
export function permitMultiplier(state: GameState): number {
  let multiplier = 1;
  for (const policy of state.policies ?? []) {
    if (policy.kind === 'permit_relief') multiplier *= 1 - policy.rate;
  }
  return multiplier;
}
