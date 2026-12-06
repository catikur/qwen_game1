import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID } from '@capital/content';
import { GameEngine } from '../src/engine';
import { createNewGame } from '../src/worldgen';
import { zoningBlocker } from '../src/actions';
import { isDistrictOpen } from '../src/systems/city';
import { rankedBuildOptions } from '../src/selectors';
import { getPlayer } from '../src/selectors';
import { playerStrategy } from './proxy';

/**
 * Yapı menüsünün önerisi (Tur 95): "bu parsel için en iyi" imarın izin
 * verdiği bir bina. Sayım: 400. günde zengin oyuncunun sekiz bölgesinin
 * altısında en iyi seçim, o bölgeye kurulamayan Büyük Otel'di.
 */
describe('yapı menüsünün önerisi ve imar', () => {
  // Büyümüş şehir (vekil 250 gün): nüfus ve çekicilik oteli kârlı gösteriyor.
  const engine = new GameEngine(createNewGame({ seed: 1, companyName: 'Öneri AŞ' }));
  const state = engine.getState();
  for (let day = 1; day <= 250; day++) {
    if (day % 5 === 0) playerStrategy(engine);
    engine.runDay();
  }
  const me = getPlayer(state);
  me.cash = 60_000_000;
  me.netWorth = 60_000_000;

  test('en iyi seçim hiçbir bölgede imarın izin vermediği bina değil', () => {
    const wrong: string[] = [];
    for (const district of state.districts) {
      if (!isDistrictOpen(state, district.id)) continue;
      const best = rankedBuildOptions(state, district.id).find((row) => row.bestPick);
      if (best && zoningBlocker(state, district.id, best.def.id)) wrong.push(`${district.archetype}: ${best.def.id}`);
    }
    assert.deepEqual(wrong, []);
  });

  test('kurulamayan bina nedeniyle işaretli ve listenin sonunda', () => {
    let blockedRows = 0;
    for (const district of state.districts) {
      if (!isDistrictOpen(state, district.id)) continue;
      const ranked = rankedBuildOptions(state, district.id);
      for (const row of ranked) {
        const blocker = zoningBlocker(state, district.id, row.def.id);
        assert.equal(row.zoning, blocker, `${district.archetype}: ${row.def.id}`);
        if (blocker) blockedRows++;
      }
      // Kurulabilenler önce: imarı tutmayan, kilitli ya da pahalı seçenek tepede durmuyor.
      const buildable = (row: (typeof ranked)[number]) => row.unlocked && row.affordable && row.zoning === null;
      const firstBlocked = ranked.findIndex((row) => !buildable(row));
      if (firstBlocked >= 0) assert.ok(ranked.slice(firstBlocked).every((row) => !buildable(row)), district.archetype);
    }
    assert.ok(blockedRows > 0);
  });

  test('otel imarın izin verdiği bölgede hâlâ önerilebiliyor (merkez)', () => {
    const downtown = state.districts.find((d) => d.archetype === 'downtown' && isDistrictOpen(state, d.id))!;
    const ranked = rankedBuildOptions(state, downtown.id);
    const hotel = ranked.find((row) => row.def.id === 'grand_hotel')!;
    assert.equal(hotel.zoning, null);
    assert.ok(BUILDING_BY_ID.grand_hotel!.zones!.includes('downtown'));
  });
});
