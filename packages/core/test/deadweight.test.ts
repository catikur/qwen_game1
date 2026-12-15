import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID } from '@capital/content';
import { GameEngine } from '../src/engine';
import { createNewGame } from '../src/worldgen';
import { zoningBlocker } from '../src/actions';
import { projectBuilding } from '../src/projection';
import { rankedBuildOptions } from '../src/selectors';
import { CHAIN_GOODS, chainDiagnosis, indirectTrial, supportDiagnosis } from './deadweightRun';
import { playerStrategy } from './proxy';

/** Ölü binaların teşhisi (Tur 96): aracın hesabı. */
describe('ölü binaların teşhisi', () => {
  const engine = new GameEngine(createNewGame({ seed: 3, companyName: 'Teşhis AŞ' }));
  for (let day = 1; day <= 150; day++) {
    if (day % 5 === 0) playerStrategy(engine);
    engine.runDay();
  }
  const state = engine.getState();
  state.companies[state.playerCompanyId]!.netWorth = 20_000_000;

  test('zincir: her zincirli mal bir satır; raf sayısı oyuncunun mağazalarından', () => {
    const rows = chainDiagnosis(state);
    assert.deepEqual(rows.map((row) => row.goodId), CHAIN_GOODS);
    for (const row of rows) {
      const stocked = Object.values(state.buildings).filter(
        (b) => b.companyId === state.playerCompanyId && BUILDING_BY_ID[b.defId]?.role === 'outlet' && (b.stocked ?? []).includes(row.goodId),
      ).length;
      assert.equal(row.stocked, stocked, row.goodId);
      if (row.move) assert.ok(BUILDING_BY_ID[row.move.defId], row.move.defId);
    }
  });

  test('destek binaları: en iyi tahmin imarın izin verdiği bölgeden', () => {
    for (const row of supportDiagnosis(state)) {
      if (!row.archetype) continue;
      const district = state.districts.find((d) => d.archetype === row.archetype)!;
      assert.equal(zoningBlocker(state, district.id, row.defId), null, `${row.defId} @ ${row.archetype}`);
      assert.ok(Number.isFinite(row.daily));
    }
  });

  test('dolaylı binanın denemesi oyunun kontrollü projeksiyonu: rakipler ve ihale donuk, parsel iki kolda da (Codex #126)', () => {
    const trial = indirectTrial(state, 'warehouse', 20);
    assert.ok(trial);
    const projection = projectBuilding(state, state.playerCompanyId, 'warehouse', trial!.tileId, 20);
    assert.ok(projection);
    assert.equal(trial!.real, projection!.finalProfit);
  });

  test('deneme etkinin oturmasını bekliyor: süre ısınma günü artı 10 gün (Bugbot #126)', () => {
    for (const defId of ['research_center', 'marketing_office', 'warehouse']) {
      const trial = indirectTrial(state, defId, 20);
      if (!trial) continue;
      const district = state.map.tiles[trial.tileId]!.districtId;
      const row = rankedBuildOptions(state, district, trial.tileId).find((option) => option.def.id === defId)!;
      const ramp = Math.ceil(row.indirect!.rampDays);
      assert.equal(trial.days, Math.max(20, ramp + 10), `${defId}: ısınma ${ramp}`);
      if (ramp > 0) assert.ok(trial.days > 20, `${defId}: 20 günlük pencere ısınmanın içinde kalırdı`);
    }
  });

  test('dolaylı binanın denemesi: iki kopya, durum değişmiyor', () => {
    const before = JSON.stringify(state);
    const trial = indirectTrial(state, 'warehouse', 5);
    assert.ok(trial);
    assert.ok(Number.isFinite(trial!.real) && Number.isFinite(trial!.estimate));
    assert.equal(JSON.stringify(state), before, 'deneme asıl durumu değiştirmiyor');
  });
});
