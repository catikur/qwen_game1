import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { COUNCIL, CONSUMER_CATEGORIES, CRISES, CRISIS_BY_ID, CRISIS_TIMING } from '@capital/content';
import { agenda } from '../src/agenda';
import { createNewGame } from '../src/worldgen';
import { generateMotions } from '../src/systems/council';
import { cityGap, runCrisisTick, untreatedShare } from '../src/systems/economy';
import { collectEventModifiers } from '../src/systems/events';
import type { GameState } from '../src/types';

/**
 * Salgın (Tur 102): sağlık talebi sıçrıyor, yeme-içme ve perakende
 * düşüyor; düşüşün bir kısmı şehrin bakım görmeyen hasta payıyla. Meclis
 * salgında sağlığa üçüncü bir önerge getiriyor: hastalar bakım görüyorsa
 * kriz kârına vergi, görmüyorsa teşvik.
 */

const EPIDEMIC = CRISIS_BY_ID['epidemic']!;

/** Bütün bölgelerde sağlığın talebi 100, boşluğu `gap`. */
function setHealthGap(state: GameState, gap: number): void {
  for (const district of state.districts) {
    district.demand.health = 100;
    district.unmet.health = gap;
  }
}

/** Tohumun 1440 günlük kriz takvimi: başlangıç günü, tür, bitiş. */
function calendar(seed: number): Array<{ day: number; id: string; end: number }> {
  const state = createNewGame({ seed });
  const out: Array<{ day: number; id: string; end: number }> = [];
  for (let day = 1; day <= 1440; day++) {
    state.time.day = day;
    const before = state.crisis?.defId;
    runCrisisTick(state);
    const now = state.crisis as GameState['crisis'];
    if (now && now.defId !== before) out.push({ day, id: now.defId, end: now.endDay });
  }
  return out;
}

describe('salgın', () => {
  test('içerik: sağlık sıçrıyor, yeme-içme ve perakende düşüyor, kendi zarıyla çıkıyor', () => {
    assert.ok(EPIDEMIC, 'salgın krizi tanımlı');
    assert.equal(EPIDEMIC.weight, 0, 'ekonomik krizlerin zarına girmiyor');
    assert.ok((EPIDEMIC.effects.categoryDemand?.health ?? 1) > 1);
    assert.ok((EPIDEMIC.effects.categoryDemand?.dining ?? 1) < 1);
    assert.ok((EPIDEMIC.effects.categoryDemand?.retail ?? 1) < 1);
    assert.ok((EPIDEMIC.effects.untreatedLoss?.dining ?? 0) > 0);
    assert.ok(CRISIS_TIMING.epidemicChance > 0 && CRISIS_TIMING.epidemicChance < 0.5);
    assert.equal(EPIDEMIC.motion?.category, 'health');
  });

  test('takvim: krizlerin dörtte biri kadarı salgın; salgınsız sıra salgın zarından bağımsız', () => {
    const timing = CRISIS_TIMING as { epidemicChance: number };
    const chance = timing.epidemicChance;
    let slots = 0;
    let epidemics = 0;
    let compared = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const withEpidemic = calendar(seed);
      timing.epidemicChance = 0;
      let without: ReturnType<typeof calendar>;
      try {
        without = calendar(seed);
      } finally {
        timing.epidemicChance = chance;
      }
      assert.ok(without.every((slot) => slot.id !== 'epidemic'), 'olasılık sıfırken salgın yok');
      slots += withEpidemic.length;
      epidemics += withEpidemic.filter((slot) => slot.id === 'epidemic').length;
      // İlk sıra salgın değilse ekonomik krizin günü, türü ve süresi aynı.
      const first = withEpidemic[0]!;
      if (first.id !== 'epidemic') {
        assert.deepEqual(first, without[0], `tohum ${seed}`);
        compared++;
      }
    }
    const share = epidemics / slots;
    assert.ok(share > 0.12 && share < 0.4, `salgının payı ${share.toFixed(2)}`);
    assert.ok(compared >= 20, `${compared} tohumda karşılaştırıldı`);
  });

  test('salgın sürerken sağlık talebi artıyor, lokantanın kaybı bakım görmeyen hastayla derinleşiyor', () => {
    const state = createNewGame({ seed: 9 });
    const calm = collectEventModifiers(state).demand;

    state.crisis = { defId: 'epidemic', phase: 'warning', activeDay: 50, endDay: 150 };
    setHealthGap(state, 1);
    const warned = collectEventModifiers(state).demand;
    for (const category of CONSUMER_CATEGORIES) assert.equal(warned[category] ?? 1, calm[category] ?? 1, `uyarıda ${category} değişmiyor`);

    state.crisis.phase = 'active';
    const ratio = (gap: number) => {
      setHealthGap(state, gap);
      const demand = collectEventModifiers(state).demand;
      return Object.fromEntries(CONSUMER_CATEGORIES.map((category) => [category, (demand[category] ?? 1) / (calm[category] ?? 1)]));
    };
    const cared = ratio(0);
    const untreated = ratio(1);
    const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;
    assert.ok(close(cared.health!, 1.5) && close(untreated.health!, 1.5), 'sağlık ×1,5');
    assert.ok(close(cared.dining!, 0.95), `bakılan şehirde yeme-içme ×0,95 (${cared.dining})`);
    assert.ok(close(untreated.dining!, 0.95 * (1 - 0.25)), `bakımsız şehirde yeme-içme ×0,71 (${untreated.dining})`);
    assert.ok(close(cared.retail!, 0.97) && close(untreated.retail!, 0.97 * (1 - 0.12)), 'perakende');
    setHealthGap(state, 0.5);
    const half = collectEventModifiers(state).demand.dining! / (calm.dining ?? 1);
    assert.ok(close(half, 0.95 * (1 - 0.25 * 0.5)), 'kayıp bakımsız payla doğrusal');
    assert.ok(close(cared.grocery!, 1) && close(untreated.grocery!, 1), 'market etkilenmiyor');
    assert.ok(collectEventModifiers(state).landValueDrift < 0, 'arsa hafifçe geriliyor');

    // Bayrak kapalıyken etkisi yok (öbür krizlerdeki gibi).
    state.flags.crises = false;
    const off = collectEventModifiers(state).demand;
    for (const category of CONSUMER_CATEGORIES) assert.equal(off[category] ?? 1, calm[category] ?? 1);
  });

  test('şehrin boşluğu bölgelerin talebiyle ağırlıklı; talep yoksa sıfır', () => {
    const state = createNewGame({ seed: 9 });
    for (const district of state.districts) {
      district.demand.health = 0;
      district.unmet.health = 1;
    }
    assert.equal(untreatedShare(state), 0, 'hasta yoksa bakımsız hasta da yok');
    const [a, b] = state.districts;
    a!.demand.health = 300;
    a!.unmet.health = 0.2;
    b!.demand.health = 100;
    b!.unmet.health = 1;
    assert.ok(Math.abs(untreatedShare(state) - (300 * 0.2 + 100) / 400) < 1e-9);
    assert.equal(untreatedShare(state), cityGap(state, 'health'));
  });

  test('gündem salgında bakım gören hasta payını gösteriyor', () => {
    const state = createNewGame({ seed: 9 });
    state.crisis = { defId: 'epidemic', phase: 'active', activeDay: 1, endDay: 90 };
    setHealthGap(state, 0.25);
    const item = agenda(state).find((entry) => entry.kind === 'crisis');
    assert.ok(item, 'kriz gündemde');
    assert.match(item.label, /%75/);
    state.crisis = { defId: 'deep_recession', phase: 'active', activeDay: 1, endDay: 90 };
    assert.ok(!agenda(state).find((entry) => entry.kind === 'crisis')!.label.includes('%'), 'ekonomik krizde bakım payı yok');
  });
});

describe('salgında meclis', () => {
  function sessionDay(seed = 9): GameState {
    const state = createNewGame({ seed });
    state.time.day = COUNCIL.firstSessionDay + COUNCIL.sessionEveryDays * 3;
    return state;
  }

  /** Krizsiz önergelerinde sağlık olmayan ilk oturum (tohum 9'un 390. günündeki oturumda sağlık vergisi var). */
  function calmSession(): GameState {
    const state = sessionDay();
    for (let k = 0; k < 20 && generateMotions(state).some((motion) => motion.category === 'health'); k++) state.time.day += COUNCIL.sessionEveryDays;
    assert.ok(generateMotions(state).every((motion) => motion.category !== 'health'), 'sağlıksız oturum bulundu');
    return state;
  }

  test('salgında üçüncü önerge sağlığa: bakım görülüyorsa vergi, görülmüyorsa teşvik', () => {
    const state = calmSession();
    const calm = generateMotions(state);

    state.crisis = { defId: 'epidemic', phase: 'warning', activeDay: state.time.day + 30, endDay: state.time.day + 120 };
    setHealthGap(state, 0.8);
    const relief = generateMotions(state);
    // Krizsiz oturumun önergeleri ve eğilimi aynı; salgının önergesi sonda.
    assert.equal(relief.length, calm.length + 1);
    assert.deepEqual(relief.slice(0, calm.length), calm);
    const extra = relief[calm.length]!;
    assert.equal(extra.kind, 'category_relief');
    assert.equal(extra.category, 'health');
    assert.ok(extra.baseSupport >= COUNCIL.baseSupportMin + COUNCIL.crisisMotionBias - 1e-9);
    assert.ok(extra.baseSupport <= COUNCIL.baseSupportMax + COUNCIL.crisisMotionBias + 1e-9);

    setHealthGap(state, 0.1);
    const tax = generateMotions(state)[calm.length]!;
    assert.equal(tax.kind, 'category_tax');
    assert.equal(tax.category, 'health');
    assert.notEqual(tax.title, extra.title);
  });

  test('salgın önergesi yinelenmiyor: yürürlükte sağlık kararı varsa ya da salgın oylamadan önce bitiyorsa yok', () => {
    // Oturumda zaten sağlık önergesi varsa (tohum 9, 390. gün: sağlık vergisi) ikincisi gelmiyor.
    const busy = sessionDay();
    const before = generateMotions(busy);
    assert.equal(before.filter((motion) => motion.category === 'health').length, 1, 'oturumda sağlık önergesi var');
    busy.crisis = { defId: 'epidemic', phase: 'active', activeDay: busy.time.day - 10, endDay: busy.time.day + 90 };
    setHealthGap(busy, 0.8);
    assert.deepEqual(generateMotions(busy), before, 'ikinci sağlık önergesi yok');

    const state = calmSession();
    const base = generateMotions(state).length;
    state.crisis = { defId: 'epidemic', phase: 'active', activeDay: state.time.day - 10, endDay: state.time.day + 90 };
    setHealthGap(state, 0.8);
    assert.equal(generateMotions(state).length, base + 1, 'salgında üçüncü önerge');

    state.policies = [{ kind: 'category_relief', category: 'health', rate: COUNCIL.reliefRate, untilDay: state.time.day + 30, title: 'teşvik' }];
    assert.equal(generateMotions(state).length, base, 'yürürlükte karar varken yok');

    state.policies = [];
    state.crisis.endDay = state.time.day + COUNCIL.lobbyWindowDays;
    assert.equal(generateMotions(state).length, base, 'oylamaya yetişmiyorsa yok');

    // Uyarıda da (Bugbot #134): senaryonun salgını uzun uyarıyla, senaryonun son günü biter.
    state.crisis = { defId: 'epidemic', phase: 'warning', activeDay: state.time.day + 10, endDay: state.time.day + COUNCIL.lobbyWindowDays };
    assert.equal(generateMotions(state).length, base, 'uyarıdaki salgın oylamadan önce bitiyorsa yok');
    state.crisis.endDay += 1;
    assert.equal(generateMotions(state).length, base + 1, 'oylamaya yetişen uyarıda var');

    state.crisis = { defId: 'rate_shock', phase: 'active', activeDay: state.time.day - 10, endDay: state.time.day + 90 };
    assert.equal(generateMotions(state).length, base, 'ekonomik krizde yok');
  });

  test('salgın krizler listesinde; senaryo paketleri seçebiliyor', () => {
    assert.ok(CRISES.some((crisis) => crisis.id === 'epidemic'));
  });
});
