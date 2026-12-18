import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID, SCENARIO_BY_ID } from '@capital/content';
import { GameEngine } from '../src/engine';
import { createNewGame } from '../src/worldgen';
import { createScenarioGame } from '../src/scenario';
import { isDistrictOpen, isPurchasable, tilePrice } from '../src/systems/city';
import { estimateInvestment, shelfUnmet } from '../src/systems/market';
import type { CompanyLedger, GameState } from '../src/types';
import { defendAgainstRaids, healthStrategy, playerStrategy } from './proxy';

/**
 * Yapı menüsünün mağaza tahmini, girişten sonraki boşlukla (Tur 104).
 *
 * Motor fiyatı her gün dünkü boş talepten kuruyor; açılan mağaza kendi
 * bölgesinin boşluğunu dolduruyor ve fiyatı iniyor. Tahmin açılıştan önceki
 * boşluğu kullanınca hastanesiz şehirde ilk hastaneye tavan fiyat (×1,40)
 * diyordu, hastane ×1,1'de satıyordu.
 */

/** Tanımın girebildiği açık bölgelerden rafının boşluğu en büyük olanı. */
function emptiest(state: GameState, defId: string): number {
  const def = BUILDING_BY_ID[defId]!;
  let best: { id: number; gap: number } | null = null;
  for (const district of state.districts) {
    if (!isDistrictOpen(state, district.id)) continue;
    if (def.zones && !def.zones.includes(district.archetype)) continue;
    const gap = shelfUnmet(district, def);
    if (!best || gap > best.gap) best = { id: district.id, gap };
  }
  assert.ok(best, `${defId}: bölge yok`);
  return best.id;
}

/**
 * İkiz dünyada kur, 40 gün işlet: tahminin birim geliri ve son on günün
 * gerçekleşen birim geliri.
 */
function forecastAndActual(state: GameState, defId: string): { estimate: number; actual: number; gap: number } {
  const districtId = emptiest(state, defId);
  const gap = shelfUnmet(state.districts[districtId]!, BUILDING_BY_ID[defId]!);
  const twin = new GameEngine(structuredClone(state));
  const world = twin.getState();
  const me = world.playerCompanyId;
  const estimate = estimateInvestment(world, districtId, defId, me)!;
  assert.ok(estimate.direct && estimate.expectedUnits > 0, `${defId}: tahmin yok`);
  world.companies[me]!.cash += 50_000_000;
  world.companies[me]!.netWorth += 50_000_000;
  const tile = world.map.tiles.find(
    (t) => t.districtId === districtId && isPurchasable(t) && !t.buildingId && !t.structureId && !t.ownerId,
  );
  assert.ok(tile, `${defId}: boş parsel`);
  assert.ok(twin.dispatch({ type: 'BUY_TILE', tileId: tile.id }).ok);
  assert.ok(twin.dispatch({ type: 'BUILD', tileId: tile.id, defId }).ok);
  const building = world.buildings[world.map.tiles[tile.id]!.buildingId!]!;
  let revenue = 0;
  let units = 0;
  for (let day = 0; day < 40; day++) {
    twin.runDay();
    // Otomatik fiyat hedefine günde dörtte bir yürüyor: son on gün oturmuş.
    if (day >= 30) {
      revenue += building.last.revenue;
      units += building.last.unitsSold;
    }
  }
  assert.ok(units > 0, `${defId}: satış yok`);
  return { estimate: estimate.revenue / estimate.expectedUnits, actual: revenue / units, gap };
}

describe('yapı menüsü: ilk giren mağazanın fiyatı (Tur 104)', () => {
  const engine = new GameEngine(createNewGame({ seed: 3 }));
  const state = engine.getState();
  while (state.time.day < 60) engine.runDay();

  test('hastanesiz şehirde ilk hastanenin tahmini birim geliri gerçekleşenin %5 yakınında', () => {
    const { estimate, actual, gap } = forecastAndActual(state, 'hospital');
    // Tedavinin hepsi boş: eski tahmin tavan fiyattı (×1,30 iyimser).
    assert.ok(gap > 0.9, `boşluk %${Math.round(gap * 100)}`);
    assert.ok(Math.abs(estimate / actual - 1) < 0.05, `tahmin ${estimate.toFixed(2)} ₺, gerçek ${actual.toFixed(2)} ₺`);
  });

  test('spor salonu olmayan bölgede ilk salonun tahmini birim geliri gerçekleşenin %5 yakınında', () => {
    const { estimate, actual, gap } = forecastAndActual(state, 'gym');
    assert.ok(gap > 0.9, `boşluk %${Math.round(gap * 100)}`);
    assert.ok(Math.abs(estimate / actual - 1) < 0.05, `tahmin ${estimate.toFixed(2)} ₺, gerçek ${actual.toFixed(2)} ₺`);
  });
});

/**
 * Yeni şubenin kendi eski şubelerine etkisi (Tur 104): satış önce boş
 * talepten, yalnız fazlası eski şubelerden; boşluk dolunca eski şubelerin
 * otomatik fiyatı da iniyor. Eski tahmin kaybı boşluk ne olursa olsun payla
 * kesiyor (salgında dördüncü hastanenin şirkete kârı 0,3–1,0 bin ₺, ikizde
 * 3,7–4,8 bin ₺), fiyatın inişini hiç görmüyordu (yalnız boşlukla kesilince
 * 9–11 bin ₺, ikizde 1,5–3,3 bin ₺).
 */
describe('yapı menüsü: yeni şubenin kendi şubelerine etkisi (Tur 104)', () => {
  test('salgında dördüncü hastanenin şirkete günlük kârı ikizde gerçekleşenin yakınında', () => {
    const def = SCENARIO_BY_ID.outbreak!;
    const goal = def.goal as { target: number };
    const target = goal.target;
    goal.target = Number.MAX_SAFE_INTEGER;
    let state: GameState;
    try {
      state = createScenarioGame('outbreak', { companyName: 'Şifa AŞ' });
      const engine = new GameEngine(state);
      engine.dispatch({ type: 'DISMISS_SCENARIO', screen: 'brief' });
      const start = state.time.day;
      // Salgın kapıda'nın uzak vadeli sağlıkçısı (denge testi, Senaryolar VII).
      while (state.time.day - start < 47) {
        if ((state.time.day - start) % 6 === 0) {
          playerStrategy(engine);
          defendAgainstRaids(engine);
        }
        healthStrategy(engine, { maxPayback: 1_000 });
        engine.runDay();
      }
    } finally {
      goal.target = target;
    }
    const me = state.playerCompanyId;
    assert.equal(state.crisis?.defId, 'epidemic');
    assert.equal(Object.values(state.buildings).filter((b) => b.companyId === me && b.defId === 'hospital').length, 3);

    const hospital = BUILDING_BY_ID.hospital!;
    const op = (ledger: CompanyLedger) => ledger.revenue - ledger.cogs - ledger.upkeep - ledger.wages;
    const rows: string[] = [];
    for (const district of state.districts) {
      if (!isDistrictOpen(state, district.id) || (hospital.zones && !hospital.zones.includes(district.archetype))) continue;
      const tile = state.map.tiles
        .filter((t) => t.districtId === district.id && isPurchasable(t) && !t.ownerId && !t.buildingId && !t.structureId)
        .sort((a, b) => tilePrice(state, a.id, me) - tilePrice(state, b.id, me))[0];
      if (!tile) continue;
      const estimate = estimateInvestment(state, district.id, 'hospital', me, tile.id)!;
      const world = structuredClone(state);
      world.companies[me]!.cash += 50_000_000;
      const twin = new GameEngine(structuredClone(world));
      const base = new GameEngine(world);
      assert.ok(twin.dispatch({ type: 'BUY_TILE', tileId: tile.id }).ok);
      assert.ok(twin.dispatch({ type: 'BUILD', tileId: tile.id, defId: 'hospital' }).ok);
      let marginal = 0;
      for (let day = 0; day < 60; day++) {
        twin.runDay();
        base.runDay();
        // İnşaat ve fiyatın yürüyüşü: son 40 gün.
        if (day >= 20) marginal += (op(twin.getState().companies[me]!.today) - op(base.getState().companies[me]!.today)) / 40;
      }
      rows.push(`bölge ${district.id}: tahmin ${Math.round(estimate.dailyProfit)} ₺, gerçek ${Math.round(marginal)} ₺`);
      assert.ok(marginal > 0, rows.join(' · '));
      assert.ok(Math.abs(estimate.dailyProfit - marginal) < marginal * 0.5, rows.join(' · '));
    }
    assert.ok(rows.length >= 2, rows.join(' · '));
  });
});
