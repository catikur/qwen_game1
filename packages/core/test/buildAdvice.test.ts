import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID } from '@capital/content';
import { GameEngine } from '../src/engine';
import { createNewGame } from '../src/worldgen';
import { zoningBlocker } from '../src/actions';
import { isDistrictOpen } from '../src/systems/city';
import { RANKED_INDIRECT, rankedBuildOptions } from '../src/selectors';
import { getPlayer } from '../src/selectors';
import { advisorStrategy, playerStrategy } from './proxy';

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
 * kârı sıralıyordu. Depo güvenilir dolaylı tahminiyle sıralamada; Ar-Ge
 * ve pazarlama da Tur 99'dan beri (dolu mağaza primi fiyata çeviriyor).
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
});

/**
 * Ar-Ge ve pazarlama öneride (Tur 99): dolu mağaza primi fiyata çevirince
 * iki binanın tahmini de gerçeğin yönünü tutuyor (8 şehir × 3 tarih), ikisi
 * de depo gibi sıralamada. Şehir öneriyi izleyen vekille 400 gün büyüdü:
 * sanayi bölgesinde pazarlama ofisi en iyi seçim (katkısı ~3.100 ₺/gün).
 *
 * Tur 101: hastane halkın yaşadığı bölgelerin hepsinde menünün başında
 * (tedavinin bütün talebi boş); sağlık talebi ekonomiyi kaydırdı. Rafın
 * boşluğu (`shelfUnmet`) ve oyuncunun hastanesiyle (`playerOnly`) Ar-Ge ve
 * pazarlama sanayide daha geç öne geçiyor: tohum 7'de 550 (pazarlama) ve 600. günde (Ar-Ge),
 * tohum 1'de 550–600, tohum 42'de 600. günde. Tohum 7'nin 400. gününde
 * sanayinin en iyisi restoran.
 */
describe('yapı menüsünün önerisi: Ar-Ge ve pazarlama', () => {
  const engine = new GameEngine(createNewGame({ seed: 7, companyName: 'Öneri AŞ' }));
  const state = engine.getState();
  for (let day = 1; day <= 600; day++) {
    if (day % 5 === 0) advisorStrategy(engine);
    engine.runDay();
  }

  test('Ar-Ge ve pazarlama da tahmini öbür seçenekleri geçtiği yerde en iyi seçim (Tur 99)', () => {
    let checked = 0;
    for (const district of state.districts) {
      if (!isDistrictOpen(state, district.id)) continue;
      const ranked = rankedBuildOptions(state, district.id);
      const buildable = ranked.filter((row) => row.unlocked && row.affordable && row.zoning === null);
      // Doğrudan binanın kârı, sıralanan dolaylı binanın katkısı.
      const value = (row: (typeof ranked)[number]) =>
        row.estimate?.direct ? row.estimate.dailyProfit : RANKED_INDIRECT.has(row.def.id) && row.indirect ? row.indirect.dailyProfit : Number.NEGATIVE_INFINITY;
      const top = buildable.reduce<(typeof ranked)[number] | null>((acc, row) => (acc && value(acc) >= value(row) ? acc : row), null);
      const best = ranked.find((row) => row.bestPick);
      assert.equal(best?.def.id, top && value(top) > 0 ? top.def.id : undefined, district.archetype);
      if (best?.def.id === 'research_center' || best?.def.id === 'marketing_office') checked++;
    }
    assert.ok(checked > 0, 'Ar-Ge ya da pazarlama en az bir bölgede en iyi');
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
