import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID, CONSUMER_CATEGORIES, GOODS_BY_CATEGORY, shelfGoodsFor } from '@capital/content';
import { GameEngine } from '../src/engine';
import { createNewGame } from '../src/worldgen';
import { build, buyTile } from '../src/actions';
import { isDistrictOpen, isPurchasable } from '../src/systems/city';
import { WIDE_ACCESS, accessWeight, estimateInvestment, outletAccess, runMarketTick, shelfUnmet } from '../src/systems/market';
import { goodShares } from '../src/systems/demand';
import { fadSchedule } from '../src/systems/living';
import { sourceOf } from '../src/systems/paths';
import { resetDailyLedgers } from '../src/systems/supply';
import type { GameState } from '../src/types';

/**
 * Sağlık (Tur 101): klinik hizmetten sağlığa taşındı, hastane geldi.
 * Muayeneyi ikisi de yapar, tedaviyi yalnız hastane; hastanenin hastası
 * iki bölge öteden de geliyor.
 */

/** Bölgede alınabilir boş bir parsel (hastanenin bölgesi isteniyorsa onun içinden). */
function vacantTile(state: GameState, districtId?: number, defId?: string): number {
  const zones = defId ? BUILDING_BY_ID[defId]?.zones : undefined;
  const tile = state.map.tiles.find((t) => {
    if (!isPurchasable(t) || t.buildingId || t.structureId || t.ownerId) return false;
    if (!isDistrictOpen(state, t.districtId)) return false;
    if (districtId !== undefined && t.districtId !== districtId) return false;
    const archetype = state.districts[t.districtId]!.archetype;
    return !zones || zones.includes(archetype);
  });
  assert.ok(tile, 'boş parsel');
  return tile.id;
}

function place(state: GameState, companyId: string, defId: string, tileId: number): string {
  state.companies[companyId]!.cash += 50_000_000;
  state.companies[companyId]!.netWorth += 50_000_000;
  assert.ok(buyTile(state, companyId, tileId).ok, 'parsel alındı');
  const result = build(state, companyId, tileId, defId);
  assert.ok(result.ok, result.ok ? '' : result.reason);
  return state.map.tiles[tileId]!.buildingId!;
}

describe('sağlık: içerik', () => {
  test('klinik ve hastane sağlıkta; klinik yalnız muayene, hastane ikisi de; sağlık tüketici kategorisi', () => {
    const clinic = BUILDING_BY_ID['clinic']!;
    const hospital = BUILDING_BY_ID['hospital']!;
    assert.equal(clinic.category, 'health');
    assert.equal(hospital.category, 'health');
    assert.ok(CONSUMER_CATEGORIES.includes('health'));
    assert.deepEqual(shelfGoodsFor(clinic).map((good) => good.id), ['care']);
    assert.deepEqual(shelfGoodsFor(hospital).map((good) => good.id).sort(), ['care', 'treatment']);
    assert.equal(hospital.slots, 2);
    assert.equal(hospital.wideReach, true);
    // Kısıtsız binada raf kategorinin bütün ürünleri.
    const market = BUILDING_BY_ID['supermarket']!;
    assert.deepEqual(shelfGoodsFor(market), GOODS_BY_CATEGORY[market.category]);
    // Hastane sanayide, limanda ve iş parkında kurulmuyor.
    for (const archetype of ['industrial', 'port', 'tech_park'] as const) assert.ok(!hospital.zones!.includes(archetype), archetype);
  });

  test('sağlık moda olmuyor: iki ürünlü kategori ama takvimde hiç yok', () => {
    for (const seed of [1, 7, 42]) {
      for (let day = 0; day < 3000; day += 20) {
        const { next } = fadSchedule(seed, day);
        assert.ok(!['care', 'treatment'].includes(next.goodId), `${seed}/${day}: ${next.goodId}`);
      }
    }
  });

  test('klinik ve hastane sağlık kaynağı: zaferin sağlık yolu bunların kârından', () => {
    const state = createNewGame({ seed: 3 });
    const clinic = place(state, state.playerCompanyId, 'clinic', vacantTile(state));
    assert.equal(sourceOf(state.buildings[clinic]!), 'health');
    const hospital = place(state, state.playerCompanyId, 'hospital', vacantTile(state, undefined, 'hospital'));
    assert.equal(sourceOf(state.buildings[hospital]!), 'health');
  });
});

describe('sağlık: raf', () => {
  test('klinik muayeneyle açılıyor, tedavi rafına girmiyor; hastane ikisini de taşıyor', () => {
    const engine = new GameEngine(createNewGame({ seed: 5 }));
    const state = engine.getState();
    const clinic = place(state, state.playerCompanyId, 'clinic', vacantTile(state));
    const hospital = place(state, state.playerCompanyId, 'hospital', vacantTile(state, undefined, 'hospital'));
    assert.deepEqual(state.buildings[clinic]!.stocked, ['care']);
    assert.deepEqual([...state.buildings[hospital]!.stocked].sort(), ['care', 'treatment']);

    const refused = engine.dispatch({ type: 'SET_STOCK', buildingId: clinic, goodIds: ['treatment'] });
    assert.equal(refused.ok, false);
    assert.deepEqual(state.buildings[clinic]!.stocked, ['care']);
    assert.ok(engine.dispatch({ type: 'SET_STOCK', buildingId: hospital, goodIds: ['treatment'] }).ok);
    assert.deepEqual(state.buildings[hospital]!.stocked, ['treatment']);
  });

  test('tedaviyi yalnız hastane satıyor: kliniğin defterinde tedavi yok', () => {
    const state = createNewGame({ seed: 5 });
    const clinic = place(state, state.playerCompanyId, 'clinic', vacantTile(state));
    const hospital = place(state, state.playerCompanyId, 'hospital', vacantTile(state, undefined, 'hospital'));
    for (let i = 0; i < 2; i++) {
      state.time.day += 1;
      resetDailyLedgers(state);
      runMarketTick(state);
    }
    assert.equal(state.buildings[clinic]!.soldByGood?.['treatment'] ?? 0, 0);
    assert.ok((state.buildings[hospital]!.soldByGood?.['treatment'] ?? 0) > 0);
  });
});

describe('sağlık: hastanenin menzili', () => {
  test('geniş erişim: kendi bölgesi 1, komşu 0,7, çapraz 0,5, iki bölge öte 0,25; geniş olmayan erişim eskisi', () => {
    const state = createNewGame({ seed: 1 });
    const home = state.districts.find((d) => outletAccess(state, d.id, d.id, true) === 1)!.id;
    const values = new Set(state.districts.map((d) => outletAccess(state, d.id, home, true)));
    for (const value of values) assert.ok([1, WIDE_ACCESS.neighbor, WIDE_ACCESS.diagonal, WIDE_ACCESS.far, 0].includes(value), String(value));
    for (const district of state.districts) {
      assert.equal(outletAccess(state, district.id, home, false), accessWeight(state, district.id, home));
      assert.ok(outletAccess(state, district.id, home, true) >= accessWeight(state, district.id, home));
    }
  });

  test('iki bölge ötedeki hasta hastaneye gidiyor, kliniğe gitmiyor', () => {
    const run = (defId: string | null): { far: number; unmet: number } => {
      const state = createNewGame({ seed: 1 });
      const tileId = vacantTile(state, undefined, 'hospital');
      const home = state.map.tiles[tileId]!.districtId;
      const far = state.districts.find((d) => outletAccess(state, d.id, home, true) === WIDE_ACCESS.far && accessWeight(state, d.id, home) === 0);
      assert.ok(far, 'iki bölge öte');
      if (defId) place(state, state.playerCompanyId, defId, tileId);
      state.time.day += 1;
      resetDailyLedgers(state);
      runMarketTick(state);
      return { far: far.id, unmet: state.districts[far.id]!.unmet.health };
    };
    const none = run(null);
    const clinic = run('clinic');
    const hospital = run('hospital');
    assert.equal(clinic.unmet, none.unmet, 'klinik iki bölge öteye erişmiyor');
    assert.ok(hospital.unmet < none.unmet - 0.01, `hastane: ${none.unmet} → ${hospital.unmet}`);
  });
});

describe('sağlık: yatırım tahmini', () => {
  test('rakip klinikler hastanenin tedavisine rakip değil: tedavinin talebi tahminde hastanenin', () => {
    const state = createNewGame({ seed: 7 });
    const tileId = vacantTile(state, undefined, 'hospital');
    const districtId = state.map.tiles[tileId]!.districtId;
    const rival = Object.keys(state.companies).find((id) => id !== state.playerCompanyId)!;
    // Küçük talep: hastanenin kapasitesi dolmasın, payın kaybı birimde görünsün.
    for (const district of state.districts) district.demand.health = 30;
    const before = estimateInvestment(state, districtId, 'hospital', state.playerCompanyId, tileId)!;
    // Hastanenin bölgesine beş rakip klinik.
    for (let i = 0; i < 5; i++) {
      const spot = state.map.tiles.find((t) => t.districtId === districtId && t.id !== tileId && isPurchasable(t) && !t.buildingId && !t.structureId && !t.ownerId);
      assert.ok(spot, 'klinik parseli');
      place(state, rival, 'clinic', spot.id);
    }
    const after = estimateInvestment(state, districtId, 'hospital', state.playerCompanyId, tileId)!;
    // Klinikler yalnız muayenenin payını alıyor: hastanenin kaybı en çok
    // muayenenin tahmini kadar. Raf görmeyen tahmin tedaviyi de kaptırırdı.
    const district = state.districts[districtId]!;
    const careShare = goodShares(district.archetype, 'health').find((entry) => entry.good.id === 'care')!.share;
    assert.ok(before.expectedUnits < BUILDING_BY_ID['hospital']!.capacity, `kapasite dolmuyor: ${before.expectedUnits}`);
    assert.ok(after.expectedUnits > 0);
    assert.ok(before.expectedUnits - after.expectedUnits <= before.expectedUnits * careShare + 1e-6, `${before.expectedUnits} → ${after.expectedUnits} (muayene payı ${careShare})`);
  });
});

describe('sağlık: rafın gördüğü boşluk', () => {
  test('hastanesiz şehirde kliniğin fiyatı tedavinin boşluğuyla şişmiyor: muayene doyunca taban fiyat', () => {
    const state = createNewGame({ seed: 5 });
    // Küçük talep: kliniğin muayenesi bütün komşularıyla doysun; tedaviyi satan yok.
    for (const district of state.districts) district.demand.health = 30;
    const clinicId = place(state, state.playerCompanyId, 'clinic', vacantTile(state));
    const clinic = state.buildings[clinicId]!;
    const district = state.districts[clinic.districtId]!;
    for (let i = 0; i < 30; i++) {
      state.time.day += 1;
      resetDailyLedgers(state);
      runMarketTick(state);
    }
    assert.equal(district.unmetGoods?.['treatment'], 1, 'tedaviyi satan yok');
    assert.ok((district.unmetGoods?.['care'] ?? 1) < 0.01, `muayene doymuş: ${district.unmetGoods?.['care']}`);
    assert.ok(district.unmet.health > 0.5, `kategorinin boşluğu tedaviyi sayıyor: ${district.unmet.health}`);
    assert.ok(shelfUnmet(district, BUILDING_BY_ID['clinic']!) < 0.01);
    assert.equal(shelfUnmet(district, BUILDING_BY_ID['hospital']!), district.unmet.health, 'hastanenin rafı kategorinin hepsi');
    // Kategorinin boşluğuyla fiyat ×1,3'ün üstüne çıkardı.
    assert.ok(clinic.priceMultiplier < 1.05, `kliniğin fiyatı ${clinic.priceMultiplier}`);
  });

  test('rakipler hastane kurmuyor: nakdi ve net değeri bol rakip sağlıkta klinikle yarışıyor', () => {
    const engine = new GameEngine(createNewGame({ seed: 7 }));
    const state = engine.getState();
    const rivals = Object.values(state.companies).filter((company) => !company.isPlayer);
    for (const rival of rivals) rival.cash += 100_000_000;
    const before = Object.keys(state.buildings).length;
    for (let day = 0; day < 90; day++) engine.runDay();
    const built = Object.values(state.buildings).filter((b) => b.companyId !== state.playerCompanyId);
    assert.ok(Object.keys(state.buildings).length > before + 10, 'rakipler kuruyor');
    assert.ok(rivals.some((rival) => rival.netWorth >= BUILDING_BY_ID['hospital']!.unlockNetWorth), 'hastanenin kilidi açık');
    assert.equal(built.filter((b) => b.defId === 'hospital').length, 0);
  });
});
