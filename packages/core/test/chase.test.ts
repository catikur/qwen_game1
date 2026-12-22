/**
 * Tur 118: zaferin tek eksiği birincilik. Eşiği geçip birinci olamayan
 * oyuncuya oyun yalnız "henüz bir numara değilsin" diyordu; denge testinin
 * kazanılamayan yedi koşusunun yedisi bu durumdaydı.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '@capital/content';
import { agenda } from '../src/agenda';
import { GameEngine } from '../src/engine';
import { createScenarioGame } from '../src/scenario';
import { sharePrice, sharesOutstanding } from '../src/systems/equity';
import { goalLadder, victoryChase, victoryNetWorth } from '../src/systems/goals';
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
