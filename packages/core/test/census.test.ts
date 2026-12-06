import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { GameEngine } from '../src/index';
import { play } from './censusRun';

describe('içerik sayımı (Tur 91)', () => {
  test('rakibin o gün kurup oyuncunun devraldığı bina oyuncunun kurduğu sayılmıyor; oyuncunun kurdukları sayılıyor (Bugbot #121)', () => {
    const original = GameEngine.prototype.runDay;
    let acquired = 0;
    GameEngine.prototype.runDay = function (this: GameEngine): void {
      original.call(this);
      // Günün içinde: rakip sabah bir sinema kurdu, devralma akşam bitti. Kimlik yeni, sahibi artık oyuncu.
      const state = this.getState();
      const template = Object.values(state.buildings)[0]!;
      const id = `acquired-${state.time.day}`;
      state.buildings[id] = { ...template, id, defId: 'cinema', companyId: state.playerCompanyId, builtDay: state.time.day };
      acquired++;
    };
    try {
      const run = play('retail', 1, 6);
      assert.ok(acquired > 0);
      assert.equal(run.built.get('cinema') ?? 0, 0, 'devralınan sinema sayıldı');
      const total = [...run.built.values()].reduce((sum, count) => sum + count, 0);
      assert.ok(total > 0, 'vekilin beşinci gün kurdukları sayılmadı');
    } finally {
      GameEngine.prototype.runDay = original;
    }
  });
});
