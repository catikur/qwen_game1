/** Kuşatmanın sınama dünyası (Tur 136): `siege.test.ts` ve `siegeOutlook.test.ts` paylaşıyor. */
import assert from 'node:assert/strict';
import { SIEGE } from '@capital/content';
import { GameEngine } from '../src/engine';
import { netWorthNow, recomputeNetWorth } from '../src/systems/city';
import { runTakeoverTick, sharesHeld, sharesOutstanding } from '../src/systems/equity';
import { victoryNetWorth } from '../src/systems/goals';
import { runOrderTick } from '../src/systems/orders';
import { runSiegeTick } from '../src/systems/siegeDay';
import { createNewGame } from '../src/worldgen';
import type { CompanyState, GameState } from '../src/types';

export interface World {
  engine: GameEngine;
  state: GameState;
  me: CompanyState;
  rival: CompanyState;
}

export const RIVAL_SHARE = 0.4;
let fixture: string | null = null;

/** 200. güne kadar baskınsız yaşamış şehir; en güçlü rakip oyuncunun değerinin %40'ında. */
export function world(share = SIEGE.at * 1.02): World {
  if (!fixture) {
    const engine = new GameEngine(createNewGame({ seed: 7, companyName: 'Kuşatılan AŞ' }));
    engine.getState().flags.raids = false;
    for (let day = 0; day < 200; day++) engine.runDay();
    engine.getState().flags.raids = true;
    fixture = JSON.stringify(engine.getState());
  }
  const engine = new GameEngine(JSON.parse(fixture) as GameState);
  const state = engine.getState();
  const me = state.companies[state.playerCompanyId]!;
  setWorth(state, me, share * victoryNetWorth(state) + (state.importedCapital ?? 0));
  const rival = rivals(state)[0]!;
  setWorth(state, rival, me.netWorth * RIVAL_SHARE);
  recomputeNetWorth(state);
  return { engine, state, me, rival };
}

export const rivals = (state: GameState): CompanyState[] =>
  Object.values(state.companies).filter((company) => !company.isPlayer).sort((a, b) => b.netWorth - a.netWorth);

export function setWorth(state: GameState, company: CompanyState, worth: number): void {
  company.cash += worth - netWorthNow(state, company.id);
  company.netWorth = netWorthNow(state, company.id);
}

/** Kuşatma ilan edilmiş dünya. */
export function besieged(share?: number): World {
  const w = world(share);
  runSiegeTick(w.state);
  assert.equal(w.state.siege?.rivalId, w.rival.id, 'kuşatma ilan edilmedi');
  return w;
}

/** Yalnız takvim ve kuşatma: şehrin geri kalanı oynamadan. */
export function pass({ state }: World, days: number): void {
  for (let day = 0; day < days && !state.gameOver; day++) {
    state.time.day++;
    runOrderTick(state);
    runTakeoverTick(state, () => {});
    runSiegeTick(state);
  }
}

export const stake = ({ state, rival, me }: World): number => sharesHeld(state, rival.id, me.id) / sharesOutstanding(state, me.id);
