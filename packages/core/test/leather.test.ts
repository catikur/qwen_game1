import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, GOODS, GOOD_BY_ID } from '@capital/content';
import { GameEngine, createNewGame, estimateInvestment } from '../src/index';

/*
 * Deri kolunun ölü halkası (Tur 98b).
 *
 * Tur 96'nın teşhisi: tabakhane hiçbir koşuda kurulmuyordu. Ayakkabı
 * perakendenin en dar rafı, yani tabakhanenin derisinin çoğu fazla olarak
 * pazara %15 indirimle gidiyor. Deri 25, ham deri 12 iken fazla deri
 * tabakhanenin sabit giderini ancak karşılıyordu; zincir kartı geri ödemeyi
 * 300–700 gün görüp "erken" ya da "kâr etmiyor" diyordu.
 *
 * Düzeltme fiyatın bölüşümünde: deri 27, ayakkabının raf maliyeti 5,5.
 * Tabakhanenin katma değeri artık dokumanınkine eşit (15), ayakkabının
 * zincir kurmayana maliyeti aynı (27 + 5,5 = 32,5): zincirsiz oyuncunun
 * ekonomisi değişmiyor.
 */

const valueAdded = (goodId: string): number => {
  const good = GOOD_BY_ID[goodId]!;
  return good.basePrice - GOOD_BY_ID[good.inputGoodId!]!.basePrice;
};

/** Zincir kartının "erken" eşiği (`chain.ts`, PREMATURE_PAYBACK_DAYS). */
const PREMATURE_PAYBACK_DAYS = 240;

describe('deri kolu: tabakhane', () => {
  test('denge kimliği: her tüketici malının zincirsiz maliyeti kategorinin maliyeti', () => {
    for (const good of GOODS) {
      if (good.tier !== 'consumer' || !good.inputGoodId || !good.category) continue;
      const category = CATEGORIES[good.category];
      const chainless = GOOD_BY_ID[good.inputGoodId]!.basePrice + good.retailCost;
      assert.ok(Math.abs(chainless - category.basePrice * category.costRatio) < 1e-9, `${good.id}: ${chainless}`);
    }
  });

  test('tabakhanenin katma değeri dokumanınkine eşit', () => {
    assert.equal(valueAdded('leather'), valueAdded('fabric'));
  });

  test('rafı dar şirkette de (iki ayakkabı butiği) tabakhane kartın "erken" eşiğinden önce dönüyor', () => {
    const engine = new GameEngine(createNewGame({ seed: 42, companyName: 'Deri AŞ' }));
    const state = engine.getState();
    const me = state.companies[state.playerCompanyId]!;
    me.cash = 20_000_000;

    // Ayakkabı öğrenci ve çarşı bölgelerinde tek raflı butiğin seçimi (goods.test.ts).
    const shoeDistricts = new Set(state.districts.filter((d) => d.archetype === 'student' || d.archetype === 'retail_strip').map((d) => d.id));
    let boutiques = 0;
    for (const tile of state.map.tiles) {
      if (boutiques >= 2) break;
      if (!shoeDistricts.has(tile.districtId) || tile.buildingId || tile.ownerId) continue;
      if (!engine.dispatch({ type: 'BUY_TILE', tileId: tile.id }).ok) continue;
      if (engine.dispatch({ type: 'BUILD', tileId: tile.id, defId: 'boutique' }).ok) boutiques++;
    }
    assert.equal(boutiques, 2);
    for (let day = 0; day < 10; day++) engine.runDay();

    const shelves = Object.values(state.buildings).filter((b) => b.companyId === me.id && b.defId === 'boutique');
    assert.ok(shelves.every((b) => b.stocked.includes('footwear') && (b.soldByGood?.footwear ?? 0) > 0));

    const best = state.districts
      .filter((d) => d.archetype === 'industrial')
      .map((d) => estimateInvestment(state, d.id, 'tannery', me.id)!)
      .sort((a, b) => a.paybackDays - b.paybackDays)[0]!;
    // Eski fiyatlarla 323 gün.
    assert.ok(best.paybackDays < PREMATURE_PAYBACK_DAYS, `geri ödeme ${Math.round(best.paybackDays)} gün`);
  });
});
