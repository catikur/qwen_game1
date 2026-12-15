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

/**
 * Depo öneride (Tur 97): Tur 96'nın teşhisi, depo en iyi mağaza kadar
 * kârlı (gerçek etki tahminin %70–80'i) ama "en iyi seçim" yalnız doğrudan
 * kârı sıralıyordu. Depo güvenilir dolaylı tahminiyle sıralamada; tahmini
 * tutmayan araştırma ve pazarlama hâlâ dışarıda (Tur 99).
 */
describe('yapı menüsünün önerisi ve depo', () => {
  const engine = new GameEngine(createNewGame({ seed: 1, companyName: 'Depo AŞ' }));
  const state = engine.getState();
  for (let day = 1; day <= 250; day++) {
    if (day % 5 === 0) playerStrategy(engine);
    engine.runDay();
  }
  // Depo yok: önerinin konusu kurulmamış depo.
  for (const b of Object.values(state.buildings)) if (b.companyId === state.playerCompanyId && b.defId === 'warehouse') delete state.buildings[b.id];

  test('depo tahmini bölgenin doğrudan seçeneklerini geçtiği yerde en iyi seçim', () => {
    let checked = 0;
    for (const district of state.districts) {
      if (!isDistrictOpen(state, district.id)) continue;
      const ranked = rankedBuildOptions(state, district.id);
      const depot = ranked.find((row) => row.def.id === 'warehouse')!;
      if (!depot.unlocked || !depot.affordable || depot.zoning || !depot.indirect) continue;
      const direct = ranked.filter((row) => row.unlocked && row.affordable && row.zoning === null && row.estimate?.direct).map((row) => row.estimate!.dailyProfit);
      const bestDirect = Math.max(0, ...direct);
      const best = ranked.find((row) => row.bestPick);
      if (depot.indirect.dailyProfit > bestDirect) {
        assert.equal(best?.def.id, 'warehouse', `${district.archetype}: depo ${Math.round(depot.indirect.dailyProfit)} > ${Math.round(bestDirect)}`);
        checked++;
      } else {
        assert.notEqual(best?.def.id, 'warehouse', district.archetype);
      }
    }
    assert.ok(checked > 0, 'depo en az bir bölgede en iyi');
  });

  test('araştırma ve pazarlama en iyi seçim olmuyor (tahminleri tutmuyor)', () => {
    for (const district of state.districts) {
      if (!isDistrictOpen(state, district.id)) continue;
      const best = rankedBuildOptions(state, district.id).find((row) => row.bestPick);
      assert.ok(best?.def.id !== 'research_center' && best?.def.id !== 'marketing_office', `${district.archetype}: ${best?.def.id}`);
    }
  });
});

describe('yapı menüsünün önerisi: dolu parsel', () => {
  const engine = new GameEngine(createNewGame({ seed: 1, companyName: 'Depo AŞ' }));
  const state = engine.getState();
  for (let day = 1; day <= 250; day++) {
    if (day % 5 === 0) playerStrategy(engine);
    engine.runDay();
  }

  test('dolu parselde depo "bu parsel için en iyi" değil: tahmin mevcut binayı da sayıyor (Bugbot #127)', () => {
    let checked = 0;
    for (const building of Object.values(state.buildings)) {
      if (building.companyId !== state.playerCompanyId || BUILDING_BY_ID[building.defId]?.role !== 'outlet') continue;
      const district = building.districtId;
      // Bölgenin boş parselinde depo en iyi seçimse, mağazanın dolu parselinde olmamalı.
      const free = rankedBuildOptions(state, district).find((row) => row.bestPick);
      if (free?.def.id !== 'warehouse') continue;
      const best = rankedBuildOptions(state, district, building.tileId).find((row) => row.bestPick);
      assert.notEqual(best?.def.id, 'warehouse', `${state.districts[district]!.archetype}: ${building.defId} parseli`);
      checked++;
    }
    assert.ok(checked > 0, 'deponun en iyi olduğu bölgede mağaza parseli');
  });
});
