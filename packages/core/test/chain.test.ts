import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID, GOOD_BY_ID } from '@capital/content';
import { chainCards } from '../src/chain';
import { GameEngine } from '../src/engine';
import { createNewGame } from '../src/worldgen';
import { playerStrategy } from './proxy';

describe('zincir kartı', () => {
  /*
   * Tur 32. Hammadde krizinde ara mal ünitesi zarar ediyor ve kart eskiden
   * sebep söylemeden "hamle yok"a düşüyordu (main'deki tam oynanış testi
   * bir sektör olayıyla bunu yakaladı). Artık sebebini yazıyor; kriz
   * geçince hamle geri geliyor.
   */
  /*
   * Tur 38. Rakip kartı fırsat maliyeti frenini hesaplamıyor: fren oyuncu
   * tavsiyesi, rakip onu okumuyor ve girdisi büyük şehrin geç oyununda
   * günün beşte biriydi. Frensiz kart, frenli kartla aynı hamleyi vermeli;
   * yalnız `deferred` ve sebep metni değişebilir.
   */
  test('frensiz kart (rakip) aynı hamleyi veriyor; yalnız erteleme ve sebep farklı', () => {
    const engine = new GameEngine(createNewGame({ seed: 7, companyName: 'Fren AŞ' }));
    for (let day = 1; day <= 240; day++) {
      if (day % 5 === 0) playerStrategy(engine);
      engine.runDay();
    }
    const state = engine.getState();
    let compared = 0;
    for (const companyId of Object.keys(state.companies)) {
      const full = chainCards(state, companyId);
      const lean = chainCards(state, companyId, { brake: false });
      assert.equal(lean.length, full.length, companyId);
      full.forEach((card, i) => {
        const other = lean[i]!;
        assert.equal(other.goodId, card.goodId);
        if (!card.move) {
          assert.equal(other.move, null);
          return;
        }
        const { deferred, reason, ...rest } = card.move;
        const { deferred: leanDeferred, reason: leanReason, ...leanRest } = other.move!;
        assert.deepEqual(leanRest, rest, `${companyId} ${card.goodId}`);
        assert.equal(leanDeferred, false);
        void deferred; void reason; void leanReason;
        compared++;
      });
    }
    assert.ok(compared >= 3, `${compared} hamle karşılaştırıldı`);
  });

  test('toplu alım indirimi kartta yalnız rafın pazardan aldığına: kendi üretiminin maliyeti aynı (Tur 132)', () => {
    const engine = new GameEngine(createNewGame({ seed: 7, companyName: 'İndirim AŞ' }));
    for (let day = 1; day <= 240; day++) {
      if (day % 5 === 0) playerStrategy(engine);
      engine.runDay();
    }
    const state = engine.getState();
    const me = state.companies[state.playerCompanyId]!;
    const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b));
    const inputs = chainCards(state, me.id).map((card) => GOOD_BY_ID[card.goodId]!.inputGoodId).filter((id): id is string => !!id);
    const cards = (ratio: number, discount: number) => {
      for (const id of inputs) {
        me.supplyRatio[id] = ratio;
        me.unitCost[id] = ratio ? 1 : state.market.spot[id]!;
      }
      for (const good of Object.values(GOOD_BY_ID)) {
        if (good.inputGoodId && inputs.includes(good.inputGoodId)) me.unitCost[good.id] = me.unitCost[good.inputGoodId]! + good.retailCost;
      }
      me.purchaseDiscount = discount;
      return new Map(chainCards(state, me.id).map((card) => [card.goodId, card]));
    };
    const [bought, boughtCut, made, madeCut] = [cards(0, 0), cards(0, 0.1), cards(1, 0), cards(1, 0.1)];
    assert.ok(bought.size > 1, 'test anlamlı');
    for (const [id, card] of bought) {
      const cut = boughtCut.get(id)!;
      assert.ok(near(cut.unitCost, card.unitCost * 0.9), `${id}: hepsi pazardan, ${cut.unitCost} · ${card.unitCost}`);
      assert.ok(near(1 - cut.margin, (1 - card.margin) * 0.9), id);
      const shop = made.get(id)!.slots.find((slot) => slot.kind === 'distribution')!.unitCost;
      assert.ok(near(madeCut.get(id)!.unitCost, made.get(id)!.unitCost - shop * 0.1), `${id}: kendi üretimi, ${madeCut.get(id)!.unitCost} · ${made.get(id)!.unitCost}`);
    }
    // Hamle: rafa giden ara malı kendin üretmek artık daha az kurtarıyor; fabrikaya giden hammadde aynı.
    let shelf = 0;
    let factory = 0;
    for (const [id, card] of bought) {
      const move = boughtCut.get(id)!.move;
      if (!card.move || move?.defId !== card.move.defId) continue;
      if (GOOD_BY_ID[id]!.inputGoodId === BUILDING_BY_ID[move.defId]!.outputGoodId) {
        assert.ok(move.costDelta < card.move.costDelta, `${id}: ${move.costDelta} · ${card.move.costDelta}`);
        shelf++;
      } else {
        assert.ok(near(move.costDelta, card.move.costDelta), `${id}: ${move.costDelta} · ${card.move.costDelta}`);
        factory++;
      }
    }
    assert.ok(shelf > 0 && factory > 0, `${shelf} raf, ${factory} fabrika hamlesi`);
  });

  test('girdi krizinde hamle yerine sebep; taban fiyatta hamle geri geliyor', () => {
    const engine = new GameEngine(createNewGame({ seed: 3, companyName: 'Kriz AŞ' }));
    for (let day = 1; day <= 120; day++) {
      if (day % 5 === 0) playerStrategy(engine);
      engine.runDay();
    }
    const state = engine.getState();
    const player = state.companies[state.playerCompanyId]!;
    player.cash = 50_000_000;
    player.netWorth = 50_000_000;

    // Hamlesi ara mal ünitesi olan kart (sensör fabrikası gibi): kriz onun girdisinde.
    const card = chainCards(state, state.playerCompanyId).find((c) => {
      const mid = GOOD_BY_ID[c.goodId]?.inputGoodId;
      if (!c.move || !mid) return false;
      return Boolean(GOOD_BY_ID[mid]?.inputGoodId) && BUILDING_BY_ID[c.move.defId]?.outputGoodId === mid;
    });
    assert.ok(card, 'ara mal hamlesi olan bir kart var');
    const mid = GOOD_BY_ID[card.goodId]!.inputGoodId!;
    const raw = GOOD_BY_ID[mid]!.inputGoodId!;
    const again = () => chainCards(state, state.playerCompanyId).find((c) => c.goodId === card.goodId)!;

    const saved = state.market.spot[raw];
    state.market.spot[raw] = GOOD_BY_ID[raw]!.basePrice * 2.5;
    const crisis = again();
    assert.equal(crisis.slots[0]!.state, 'crisis');
    assert.equal(crisis.move, null, 'zarar eden ünite önerilmiyor');
    assert.match(crisis.blocked ?? '', /krizde/, 'sebep söyleniyor');
    assert.ok((crisis.blocked ?? '').includes(GOOD_BY_ID[raw]!.name), crisis.blocked ?? '');

    state.market.spot[raw] = saved ?? GOOD_BY_ID[raw]!.basePrice;
    assert.ok(again().move, 'kriz geçince hamle geri geliyor');
  });
});
