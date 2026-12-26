/**
 * Tur 118: zaferin tek eksiği birincilik. Eşiği geçip birinci olamayan
 * oyuncuya oyun yalnız "henüz bir numara değilsin" diyordu; denge testinin
 * kazanılamayan yedi koşusunun yedisi bu durumdaydı.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ISSUANCE, SCENARIOS } from '@capital/content';
import { agenda } from '../src/agenda';
import { GameEngine } from '../src/engine';
import { createScenarioGame } from '../src/scenario';
import { bookValue, sharePrice, sharesOutstanding } from '../src/systems/equity';
import { goalLadder, takeoverTarget, victoryChase, victoryNetWorth } from '../src/systems/goals';
import { orderEstimate } from '../src/systems/orders';
import { createNewGame } from '../src/worldgen';
import type { CompanyState, GameState } from '../src/types';

/** Oyuncu eşiğin `over` katında, en güçlü rakip oyuncunun `lead` katında. */
function world(over: number, lead: number, state: GameState = started()): { state: GameState; me: CompanyState; leader: CompanyState } {
  const me = state.companies[state.playerCompanyId]!;
  const leader = Object.values(state.companies).find((company) => !company.isPlayer)!;
  me.netWorth = victoryNetWorth(state) * over;
  me.cash = me.netWorth * 0.75;
  leader.netWorth = me.netWorth * lead;
  leader.cash = leader.netWorth;
  // Oyun başı kurucu kilidi: burada açık, kilitli hâli ayrı testte.
  delete leader.lockedUntilDay;
  delete leader.playerLockedUntilDay;
  return { state, me, leader };
}

function started(): GameState {
  const engine = new GameEngine(createNewGame({ seed: 7, companyName: 'Takip AŞ' }));
  for (let day = 0; day < 5; day++) engine.runDay();
  return engine.getState();
}

describe('önündeki rakip (Tur 118)', () => {
  test('eşik geçildi, birinci değil: lider, fark ve nakdin yettiği pay', () => {
    const { state, me, leader } = world(1.1, 1.08);
    const before = JSON.stringify(state);
    const chase = victoryChase(state)!;
    assert.ok(chase, 'eşiği geçen ikinciye bir şey söylenmiyor');
    assert.equal(chase.leaderId, leader.id);
    assert.equal(chase.name, leader.name);
    assert.ok(Math.abs(chase.gap - (leader.netWorth - me.netWorth)) < 1e-6);
    assert.ok(Math.abs(chase.progress - 1 / 1.08) < 1e-9);
    const share = Math.min(1, Math.floor(me.cash / sharePrice(state, leader.id)) / sharesOutstanding(state, leader.id));
    assert.ok(share > 0.1, 'test anlamlı: nakit gerçekten bir paya yetiyor');
    assert.ok(Math.abs(chase.affordable - share) < 1e-9, `${chase.affordable} ≠ ${share}`);
    assert.equal(chase.stake, 0);
    assert.equal(JSON.stringify(state), before, 'yalnız okuyor: simülasyon aynı');
  });

  test('eşikten önce, birinciyken ve zaferden sonra susuyor', () => {
    assert.equal(victoryChase(world(0.99, 1.5).state), null, 'eşikten önce');
    assert.equal(victoryChase(world(1.1, 0.9).state), null, 'birinci: zafer zaten geliyor');
    const { state } = world(1.1, 1.08);
    state.victory = { day: 1, kind: 'tycoon' } as GameState['victory'];
    assert.equal(victoryChase(state), null, 'zaferden sonra serbest oyun');
  });

  test('liderin hissesi alınamıyorsa söz vermiyor: kurucu kilidi ve biten piyasa', () => {
    const locked = world(1.1, 1.08);
    locked.leader.lockedUntilDay = locked.state.time.day + 30;
    const wait = victoryChase(locked.state)!;
    assert.equal(wait.lockedDays, 30);
    assert.equal(wait.affordable, 0);

    const dry = world(1.1, 1.08);
    dry.me.shares[dry.leader.id] = 2_000;
    dry.leader.shares[dry.leader.id] = sharesOutstanding(dry.state, dry.leader.id) - 2_000;
    const none = victoryChase(dry.state)!;
    assert.equal(none.lockedDays, 0);
    assert.equal(none.affordable, 0);
    assert.ok(Math.abs(none.stake - 0.2) < 1e-9);
  });

  test('senaryoda yalnız hedef zaferse: başka hedefli senaryoda oyuncuyu saptırmıyor', () => {
    const of = (kind: string) => SCENARIOS.find((def) => def.goal.kind === kind)!;
    for (const kind of ['netWorth', 'power', 'holding']) {
      const def = of(kind);
      assert.ok(def, `${kind} hedefli senaryo yok`);
      const { state } = world(1.1, 1.08, createScenarioGame(def.id, { companyName: 'Takip AŞ' }));
      const expected = kind === 'holding';
      assert.equal(victoryChase(state) !== null, expected, `${def.id} (${kind})`);
      if (!expected) {
        state.scenario!.finishedDay = state.time.day;
        assert.ok(victoryChase(state), 'senaryo bitince serbest oyunda konuşuyor');
      }
    }
  });

  test('Gündem lideri ve farkı söylüyor, kalemi Borsa satırına bağlı; zafer hedefini ikinci kez yazmıyor', () => {
    const { state, leader } = world(1.1, 1.08);
    const items = agenda(state);
    const chase = items.find((item) => item.kind === 'chase')!;
    assert.ok(chase, 'gündemde yok');
    assert.equal(chase.companyId, leader.id);
    assert.equal(chase.urgency, 2);
    assert.ok(chase.label.includes(leader.name) && /önde/.test(chase.label), chase.label);
    assert.ok(items.some((item) => item.kind === 'goal'), 'sıradaki hedef başka: ikisi de duruyor');
    for (const goal of goalLadder(state)) if (goal.def.kind !== 'victory') (state.goals ??= {})[goal.def.id] = 1;
    const last = agenda(state);
    assert.ok(last.some((item) => item.kind === 'chase'));
    assert.ok(!last.some((item) => item.kind === 'goal'), 'sıradaki hedef zafer: tek çip yeter');
    // Merdivenin satırı da kimin önde olduğunu yazıyor.
    const row = goalLadder(state).find((goal) => goal.def.kind === 'victory')!;
    assert.ok(row.detail.includes(leader.name), row.detail);
  });
});

/**
 * Tur 132: oyun boştaki nakitle alınabilecek rakibi zafer eşiğinden önce
 * söylüyor. Tur 131'in ölçümü: geç oyunda ağırlığı olan tek hamle buydu ve
 * oyun onu ancak eşik geçilince öneriyordu.
 */
describe('alınabilecek rakip (Tur 132)', () => {
  /** Hisseleri açık rakipler; oyuncunun nakdi en ucuz kontrolün `cash` katı, bugünkü kârı `profit`. */
  function market(cash: number, state: GameState = started(), profit = 0): { state: GameState; me: CompanyState; target: CompanyState; cost: number } {
    const me = state.companies[state.playerCompanyId]!;
    const rivals = Object.values(state.companies).filter((company) => !company.isPlayer);
    for (const company of rivals) {
      delete company.lockedUntilDay;
      delete company.playerLockedUntilDay;
    }
    const cheapest = rivals.map((company) => ({ company, cost: orderEstimate(state, me.id, company.id).cost })).sort((a, b) => a.cost - b.cost)[0]!;
    me.cash = cheapest.cost * cash;
    me.today.profit = profit;
    return { state, me, target: cheapest.company, cost: cheapest.cost };
  }

  test('bedeli karşılayan nakit yetiyor, zafer eşiğinden çok önce', () => {
    const { state, target, cost } = market(1.001);
    const before = JSON.stringify(state);
    const found = takeoverTarget(state)!;
    assert.ok(found, 'oyun susuyor');
    assert.deepEqual({ id: found.companyId, name: found.name }, { id: target.id, name: target.name });
    assert.ok(Math.abs(found.cost - cost) < 1e-6);
    assert.ok(found.days > 1);
    assert.equal(JSON.stringify(state), before, 'yalnız okuyor');
    assert.equal(takeoverTarget(market(0.999).state), null, 'nakit yetmiyor');
  });

  test('emir günlere yayılıyor: o sırada kazanılacak kâr da bütçede, zarar düşmüyor', () => {
    const base = market(0.9);
    const { days } = orderEstimate(base.state, base.me.id, base.target.id);
    const missing = base.cost * 0.1;
    assert.equal(takeoverTarget(market(0.9, started(), (missing / days) * 1.01).state)?.companyId, base.target.id);
    assert.equal(takeoverTarget(market(0.9, started(), (missing / days) * 0.99).state), null);
    assert.equal(takeoverTarget(market(1.001, started(), -1e6).state)?.companyId, base.target.id);
  });

  test('birkaçı alınabiliyorsa en büyüğü', () => {
    const { state, me } = market(1_000);
    const open = Object.values(state.companies)
      .filter((company) => !company.isPlayer)
      .map((company) => ({ id: company.id, estimate: orderEstimate(state, me.id, company.id) }))
      .filter(({ estimate }) => !estimate.floatShort)
      .sort((a, b) => b.estimate.cost - a.estimate.cost);
    assert.ok(open.length > 1);
    // Tek engel para: `market` herkesin parasını yetirecek kadar veriyor.
    me.cash = open[0]!.estimate.cost * 1.01;
    assert.equal(takeoverTarget(state)?.companyId, open[0]!.id);
  });

  test('kilitliyken, hissesi yetmezken, emir varken ve borç nakdi aşınca susuyor', () => {
    const locked = market(1.001);
    for (const company of Object.values(locked.state.companies)) if (!company.isPlayer) company.lockedUntilDay = locked.state.time.day + 30;
    assert.equal(takeoverTarget(locked.state), null);

    const dry = market(1.001);
    for (const company of Object.values(dry.state.companies)) if (!company.isPlayer) company.shares[company.id] = 6_000;
    assert.equal(takeoverTarget(dry.state), null);

    const busy = market(1.001);
    busy.me.orders = [{ issuerId: busy.target.id, placedDay: busy.state.time.day }];
    assert.equal(takeoverTarget(busy.state), null, 'bir devralma sürüyor');

    const broke = market(1.001);
    broke.me.debt = broke.me.cash;
    assert.equal(takeoverTarget(broke.state), null, 'boştaki nakit borçtan sonra kalan');
  });

  test('baskına yeni hisseyle cevap veren rakip için söz vermiyor; ihraç kapalıyken ya da küçükken veriyor', () => {
    const only = (id: string, cash: number): GameState => {
      const { state, me } = market(1);
      for (const company of Object.values(state.companies)) {
        if (!company.isPlayer && company.id !== id) company.lockedUntilDay = state.time.day + 90;
      }
      state.companies[id]!.cash += cash;
      me.cash = 500_000_000;
      return state;
    };
    const defended = only('meridyen', ISSUANCE.minBook);
    assert.equal(takeoverTarget(defended), null, 'ihraçla savunuyor: bugünkü bedel yetmeyecek');
    assert.equal(takeoverTarget(only('nova_holding', ISSUANCE.minBook))?.companyId, 'nova_holding', 'ihraçla savunmuyor');
    defended.flags.issuance = false;
    assert.equal(takeoverTarget(defended)?.companyId, 'meridyen');
    const small = only('meridyen', 0);
    small.companies.meridyen!.cash = 0;
    assert.ok(bookValue(small, 'meridyen') < ISSUANCE.minBook, 'test anlamlı');
    assert.equal(takeoverTarget(small)?.companyId, 'meridyen', 'defteri halka arza yetmiyor');
  });

  test('zafer yolunda konuşuyor: başka hedefli senaryoda, zaferden sonra ve liderin peşindeyken susuyor', () => {
    const def = SCENARIOS.find((entry) => entry.goal.kind === 'power')!;
    assert.equal(takeoverTarget(market(1.001, createScenarioGame(def.id, { companyName: 'Takip AŞ' })).state), null);
    const won = market(1.001);
    won.state.victory = { day: 1, kind: 'tycoon' } as GameState['victory'];
    assert.equal(takeoverTarget(won.state), null);
    const { state } = world(1.1, 1.08);
    assert.ok(victoryChase(state));
    assert.equal(takeoverTarget(state), null, 'iki çip iki ayrı şirketi göstermesin');
  });

  test('Gündem: şirketin adı, bedeli ve Borsa satırı', () => {
    const { state, target } = market(1.001);
    const item = agenda(state).find((entry) => entry.kind === 'target')!;
    assert.ok(item);
    assert.equal(item.companyId, target.id);
    assert.equal(item.urgency, 1);
    assert.ok(item.label.includes(target.name), item.label);
    assert.ok(!agenda(market(0.9).state).some((entry) => entry.kind === 'target'));
  });
});
