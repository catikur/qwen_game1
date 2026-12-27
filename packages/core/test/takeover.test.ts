/**
 * Tur 132: devralma bir karar. Devralınan şirket oyuncunun içinde bir birim:
 * kendi adıyla sürüyor, şirkete katılıyor ya da parça parça satılıyor.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, BUILDING_BY_ID, GOODS, LATE_COSTS, STRUCTURE_BY_ID, TAKEOVER } from '@capital/content';
import { agenda } from '../src/agenda';
import { GameEngine } from '../src/engine';
import { ghostMoves } from '../src/ghost';
import { simFingerprintParts } from '../src/league';
import { headquarters } from '../src/headquarters';
import { isLoggable } from '../src/systems/league';
import { overheadRate } from '../src/systems/economy';
import { estimateInvestment } from '../src/systems/market';
import { purchaseMultiplier, takeoverTerms, takeoverUnits } from '../src/systems/takeover';
import { takeoverOptions } from '../src/systems/takeoverOptions';
import { createNewGame } from '../src/worldgen';
import type { BuildingInstance, CompanyState, GameState } from '../src/types';

const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));

function owned(state: GameState, companyId: string): BuildingInstance[] {
  return Object.values(state.buildings).filter((building) => building.companyId === companyId);
}

interface World {
  engine: GameEngine;
  state: GameState;
  me: CompanyState;
}

function world(seed = 7, days = 60): World {
  const engine = new GameEngine(createNewGame({ seed, companyName: 'Devralan AŞ' }));
  for (let day = 0; day < days; day++) engine.runDay();
  const state = engine.getState();
  return { engine, state, me: state.companies[state.playerCompanyId]! };
}

/** En çok (ya da `order`. en çok) binası olan rakip. */
function rival(state: GameState, order = 0): CompanyState {
  return Object.values(state.companies)
    .filter((company) => !company.isPlayer)
    .sort((a, b) => owned(state, b.id).length - owned(state, a.id).length || (a.id < b.id ? -1 : 1))[order]!;
}

/** Oyuncu rakibin yarıdan çoğunu tutuyor; devralma gün sonunda. */
function take({ engine, me }: World, target: CompanyState): { id: string; name: string; color: string; buildings: number } {
  const facts = { id: target.id, name: target.name, color: target.color };
  // Baskını gören hedef ihraç edebiliyor; pay yine yarıdan çok.
  me.shares[target.id] = 9_000;
  engine.runDay();
  assert.equal(engine.getState().companies[facts.id], undefined, 'devralındı');
  return { ...facts, buildings: Object.values(engine.getState().buildings).filter((b) => b.unit === facts.id).length };
}

/** Yalnız sayım için: şirkete `count` bina daha (kopya kimlikler; gün koşulmuyor). */
function pad(state: GameState, companyId: string, count: number, unit?: string): GameState {
  const copy = structuredClone(state);
  const model = Object.values(copy.buildings)[0]!;
  for (let i = 0; i < count; i++) {
    copy.buildings[`pad-${unit ?? 'own'}-${i}`] = { ...structuredClone(model), id: `pad-${unit ?? 'own'}-${i}`, companyId, ...(unit ? { unit } : {}) };
  }
  return copy;
}

describe('devralınan şirket bir birim (Tur 132)', () => {
  test('oyuncunun devraldığı şirket kendi adıyla sürüyor', () => {
    const w = world();
    const target = rival(w.state);
    const before = owned(w.state, target.id).length;
    assert.ok(before >= 5, `test anlamlı: ${before} bina`);
    const taken = take(w, target);
    const units = takeoverUnits(w.state);
    assert.equal(units.length, 1);
    assert.deepEqual(
      { id: units[0]!.id, name: units[0]!.name, color: units[0]!.color, day: units[0]!.day, decided: units[0]!.decided },
      { id: taken.id, name: taken.name, color: taken.color, day: w.state.time.day, decided: false },
    );
    assert.equal(units[0]!.buildings, taken.buildings);
    assert.ok(taken.buildings >= before - 1, 'binaları işaretli');
    assert.ok(owned(w.state, w.me.id).filter((b) => b.unit === taken.id).length === taken.buildings, 'binalar oyuncunun');
  });

  test('rakip rakibi devralınca birim yok', () => {
    const w = world();
    const [big, small] = [rival(w.state, 0), rival(w.state, 1)];
    big.shares[small.id] = 6_000;
    const { id } = small;
    w.engine.runDay();
    assert.equal(w.state.companies[id], undefined);
    assert.equal(big.units, undefined);
    assert.ok(Object.values(w.state.buildings).every((building) => building.unit === undefined));
  });

  test('kendi adıyla süren şirketin binaları da oyuncunun yönetim yüküne sayılıyor', () => {
    const { state, me } = world(7, 1);
    const own = pad(state, me.id, LATE_COSTS.overheadFreeBuildings - owned(state, me.id).length + 10);
    assert.ok(near(overheadRate(own, me.id), 10 * LATE_COSTS.overheadPerBuilding));
    assert.ok(near(overheadRate(pad(own, me.id, 20, 'x'), me.id), 30 * LATE_COSTS.overheadPerBuilding));
  });

  test('karar verilmeyen birim oyuncunun kendi binası gibi: aynı gün, aynı defter', () => {
    const day = (mark: boolean) => {
      const w = world();
      const { id } = take(w, rival(w.state));
      if (!mark) for (const building of Object.values(w.state.buildings)) delete building.unit;
      w.engine.runDay();
      return { id, today: w.me.today, cash: w.me.cash };
    };
    assert.deepEqual(day(true), day(false));
  });

  test('iki birim karışmıyor; binası kalmayan birim listeden düşüyor', () => {
    const w = world();
    const first = take(w, rival(w.state));
    const second = take(w, rival(w.state));
    assert.deepEqual(takeoverUnits(w.state).map((unit) => unit.id), [first.id, second.id], 'devralma sırasıyla');
    assert.ok(second.buildings > 0);
    for (const building of Object.values(w.state.buildings)) {
      if (building.unit !== first.id) continue;
      assert.ok(w.engine.dispatch({ type: 'DEMOLISH', tileId: building.tileId }).ok);
    }
    assert.deepEqual(takeoverUnits(w.state).map((unit) => unit.id), [second.id]);
    assert.equal(takeoverOptions(w.state, first.id), null);
  });

  test('genel merkez taşınmıyor: devralınan daha eski bina oyuncunun merkezi olmuyor', () => {
    const w = world();
    // Oyuncunun kendi binası: bu dünyada komut yok, ikinci rakipten bir bina onun.
    owned(w.state, rival(w.state, 1).id)[0]!.companyId = w.state.playerCompanyId;
    const own = headquarters(w.state, w.state.playerCompanyId)!;
    const unit = take(w, rival(w.state));
    const taken = Object.values(w.state.buildings).filter((building) => building.unit === unit.id);
    taken[0]!.builtDay = own.builtDay - 5;
    assert.equal(headquarters(w.state, w.state.playerCompanyId)!.id, own.id);
    // Oyuncunun kendi binası kalmadıysa birimin en eskisi.
    for (const building of Object.values(w.state.buildings)) if (building.companyId === w.state.playerCompanyId && !building.unit) building.unit = unit.id;
    own.builtDay = taken[0]!.builtDay + 5;
    assert.equal(headquarters(w.state, w.state.playerCompanyId)!.id, taken[0]!.id);
  });
});

describe('yaşat, kat ya da sat (Tur 132)', () => {
  test('yaşat: soru kapanıyor, binalar birimde kalıyor, sonra katılabiliyor', () => {
    const w = world();
    const { id, buildings } = take(w, rival(w.state));
    assert.ok(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'keep' }).ok);
    const unit = takeoverUnits(w.state)[0]!;
    assert.equal(unit.decided, true);
    assert.equal(unit.buildings, buildings);
    w.me.cash += 50_000_000;
    assert.ok(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'merge' }).ok);
    assert.equal(takeoverUnits(w.state).length, 0);
  });

  test('kat: işaret kalkıyor, gider kasadan, alış indirimi kalıcı ve tavanlı', () => {
    const w = world();
    const { id, buildings } = take(w, rival(w.state));
    w.me.cash += 50_000_000;
    const options = takeoverOptions(w.state, id)!;
    assert.ok(options.merge.cost > 0 && options.merge.discount > 0, JSON.stringify(options));
    assert.ok(options.merge.discount <= TAKEOVER.discountCap);
    assert.equal(purchaseMultiplier(w.state, w.me.id), 1);
    const cash = w.me.cash;
    const mine = owned(w.state, w.me.id).length;
    assert.ok(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'merge' }).ok);
    assert.ok(near(w.me.cash, cash - options.merge.cost));
    assert.equal(owned(w.state, w.me.id).length, mine, 'binalar duruyor');
    assert.ok(buildings > 0 && Object.values(w.state.buildings).every((building) => building.unit === undefined));
    assert.ok(near(purchaseMultiplier(w.state, w.me.id), 1 - options.merge.discount));
    for (let day = 0; day < 3; day++) w.engine.runDay();
    assert.ok(near(purchaseMultiplier(w.state, w.me.id), 1 - options.merge.discount), 'kalıcı');
    // İkinci şirket de katılınca toplam tavanı geçmiyor.
    w.me.purchaseDiscount = TAKEOVER.discountCap - 0.001;
    const next = take(w, rival(w.state));
    assert.ok(takeoverOptions(w.state, next.id)!.merge.discount <= 0.001 + 1e-9);
    assert.ok(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: next.id, choice: 'merge' }).ok);
    assert.ok(w.me.purchaseDiscount <= TAKEOVER.discountCap + 1e-9);
  });

  test('indirim rafın maliyetinde: aynı satışın malı ucuz', () => {
    const cogs = (discount: number): number => {
      const w = world(7, 30);
      const target = rival(w.state);
      take(w, target);
      if (discount) w.me.purchaseDiscount = discount;
      w.engine.runDay();
      return w.me.today.cogs / w.me.today.revenue;
    };
    const [full, cut] = [cogs(0), cogs(0.1)];
    assert.ok(full > 0.05, 'test anlamlı');
    assert.ok(cut < full * 0.97, `${cut} · ${full}`);
  });

  test('fabrikanın tahmini de indirimi biliyor: kendi mağazana verdiği malı zaten ucuza alıyorsun', () => {
    const { state, me } = world(7, 30);
    // Fabrikanın bütün çıktısını oyuncunun kendi mağazaları tüketiyor.
    const factory = BUILDINGS.find((def) => def.role === 'process' && GOODS.some((good) => good.tier === 'consumer' && good.inputGoodId === def.outputGoodId))!;
    const good = GOODS.find((entry) => entry.tier === 'consumer' && entry.inputGoodId === factory.outputGoodId)!;
    const shop = Object.values(state.buildings).find((building) => building.stocked.includes(good.id))!;
    for (let i = 0; i < 400; i++) state.buildings[`dükkân-${i}`] = { ...structuredClone(shop), id: `dükkân-${i}`, companyId: me.id };
    const revenue = (discount: number): number => {
      me.purchaseDiscount = discount;
      return estimateInvestment(state, 0, factory.id, me.id)!.revenue;
    };
    assert.ok(revenue(0) > 0);
    assert.ok(near(revenue(0.1), revenue(0) * 0.9), `${revenue(0.1)} · ${revenue(0)}`);
  });

  test('indirim yalnız rafta: fabrikana giden hammaddenin tahmini değişmiyor', () => {
    const { state, me } = world(7, 30);
    const mill = BUILDINGS.find((def) => def.role === 'process' && BUILDINGS.some((raw) => raw.role === 'extract' && raw.outputGoodId === GOODS.find((good) => good.id === def.outputGoodId)!.inputGoodId))!;
    const inputId = GOODS.find((good) => good.id === mill.outputGoodId)!.inputGoodId!;
    const farm = BUILDINGS.find((def) => def.role === 'extract' && def.outputGoodId === inputId)!;
    const model = Object.values(state.buildings)[0]!;
    const mills = Math.ceil((farm.capacity * 3) / mill.capacity);
    for (let i = 0; i < mills; i++) state.buildings[`fabrika-${i}`] = { ...structuredClone(model), id: `fabrika-${i}`, companyId: me.id, defId: mill.id, stocked: [] };
    const saved = (discount: number): number => {
      me.purchaseDiscount = discount;
      return estimateInvestment(state, 0, farm.id, me.id)!.revenue;
    };
    assert.ok(saved(0) > 0);
    assert.ok(near(saved(0.1), saved(0)), `${saved(0.1)} · ${saved(0)}`);
  });

  test('indirimi değişmeyen katılmada kart da haber de ucuzluk demiyor', () => {
    const w = world();
    const { id } = take(w, rival(w.state));
    w.me.cash += 50_000_000;
    w.me.purchaseDiscount = TAKEOVER.discountCap - 0.0001;
    const { keep, merge } = takeoverOptions(w.state, id)!;
    assert.equal(merge.discount, 0, "ekranda %0 yazacak kadar küçük fark yok sayılıyor");
    assert.equal(merge.profit, keep.profit);
    assert.ok(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'merge' }).ok);
    const body = w.state.news[0]!.body;
    assert.ok(!body.includes('%0') && !body.includes('ucuzlat'), body);
  });

  test('satış yönetim yükünü hemen hafifletiyor, öbür binalar ertesi gün az harcıyor', () => {
    const w = world(7, 150);
    // Yükün başladığı büyüklük: ikinci rakibin binaları oyuncunun kendi binası.
    for (const building of owned(w.state, rival(w.state, 1).id)) building.companyId = w.me.id;
    const { id, buildings } = take(w, rival(w.state));
    w.engine.runDay();
    const total = owned(w.state, w.me.id).length;
    const over = (count: number): number => Math.max(0, count - LATE_COSTS.overheadFreeBuildings) * LATE_COSTS.overheadPerBuilding;
    assert.ok(over(total) > over(total - buildings), `test anlamlı: ${total} bina, ${buildings} birimde`);
    const rest = (engine: GameEngine): number =>
      Object.values(engine.getState().buildings).reduce((sum, b) => sum + (b.companyId === w.me.id && b.unit !== id ? b.last.upkeep + b.last.wages : 0), 0);
    const kept = new GameEngine(structuredClone(w.state));
    const sold = new GameEngine(structuredClone(w.state));
    assert.ok(sold.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'sell' }).ok);
    assert.ok(near(overheadRate(sold.getState(), w.me.id), over(total - buildings)), 'yük aynı gün güncel');
    kept.runDay();
    sold.runDay();
    const share = (1 + over(total - buildings)) / (1 + over(total));
    assert.ok(near(rest(sold), rest(kept) * share, 0.01), `${rest(kept).toFixed(0)} → ${rest(sold).toFixed(0)}, beklenen ×${share.toFixed(4)}`);
  });

  test('kat: nakit yetmezse ret, hiçbir şey değişmiyor', () => {
    const w = world();
    const { id } = take(w, rival(w.state));
    w.me.cash = takeoverOptions(w.state, id)!.merge.cost - 1;
    assert.equal(takeoverOptions(w.state, id)!.merge.affordable, false);
    const before = JSON.stringify(w.state);
    const result = w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'merge' });
    assert.equal(result.ok, false);
    assert.ok(result.reason);
    assert.equal(JSON.stringify(w.state), before);
  });

  test('sat: gösterilen para kasada, binalar şehrin yapısı, arsa piyasada', () => {
    const w = world();
    const { id } = take(w, rival(w.state));
    const mine = owned(w.state, w.me.id).filter((b) => b.unit !== id).length;
    const sites = Object.values(w.state.buildings).filter((b) => b.unit === id).map((b) => ({ tileId: b.tileId, role: BUILDING_BY_ID[b.defId]!.role }));
    for (const loan of w.me.credit?.loans ?? []) loan.collateral = [];
    const options = takeoverOptions(w.state, id)!;
    assert.ok(options.sell.cash > 0);
    assert.equal(options.sell.loans, 0);
    const cash = w.me.cash;
    assert.ok(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'sell' }).ok);
    assert.ok(near(w.me.cash, cash + options.sell.cash));
    assert.equal(owned(w.state, w.me.id).length, mine);
    assert.equal(takeoverUnits(w.state).length, 0);
    assert.equal(w.me.purchaseDiscount, undefined, 'satışın indirimi yok');
    for (const { tileId, role } of sites) {
      const tile = w.state.map.tiles[tileId]!;
      assert.equal(tile.ownerId, null);
      assert.equal(tile.buildingId, null);
      const structure = STRUCTURE_BY_ID[tile.structureId ?? '']!;
      assert.ok(structure.buyoutMultiplier !== null, 'sonradan yine alınabilir');
      assert.ok(tile.structureHeight >= structure.minHeight && tile.structureHeight <= structure.maxHeight, `${structure.id} ${tile.structureHeight}`);
      if (role === 'outlet') assert.equal(tile.structureId, 'old_shopfront');
    }
    for (let day = 0; day < 5; day++) w.engine.runDay();
  });

  test('sat: teminattaki arsa önce kendi kredisini kapatıyor', () => {
    const w = world();
    const { id } = take(w, rival(w.state));
    const tiles = Object.values(w.state.buildings).filter((b) => b.unit === id).map((b) => b.tileId);
    const free = structuredClone(w.state);
    for (const loan of free.companies[w.me.id]!.credit?.loans ?? []) loan.collateral = [];
    const gross = takeoverOptions(free, id)!.sell.cash;
    const owed = gross / 100;
    w.me.credit = {
      ...(w.me.credit ?? { rating: 'A', overdraftDays: 0 }),
      loans: [{ id: 'l1', kind: 'secured', principal: owed, balance: owed, rate: 0.2, termDays: 360, takenDay: w.state.time.day, payment: 1, collateral: [tiles[0]!, tiles[1]!] }],
    } as unknown as NonNullable<CompanyState['credit']>;
    w.me.debt = owed;
    const options = takeoverOptions(w.state, id)!;
    assert.ok(near(options.sell.loans, owed), `${options.sell.loans} · ${owed}`);
    assert.ok(near(options.sell.cash, gross - owed));
    const cash = w.me.cash;
    assert.ok(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'sell' }).ok);
    assert.ok(near(w.me.cash, cash + gross - owed));
    assert.ok(near(w.me.debt, 0));
    assert.equal(w.me.credit!.loans.length, 0);
  });

  test('bilinmeyen birim ve bozuk seçim ret', () => {
    const w = world();
    const { id } = take(w, rival(w.state));
    assert.equal(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: 'yok', choice: 'sell' }).ok, false);
    assert.equal(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'yak' as 'sell' }).ok, false);
    assert.equal(takeoverUnits(w.state)[0]!.decided, false);
  });

  test('tahmin tutuyor: yaşat ve kat arasındaki fark ertesi günün gerçeğiyle aynı', () => {
    for (const seed of [7, 42]) {
      const w = world(seed, 150);
      const { id } = take(w, rival(w.state));
      w.me.cash += 50_000_000;
      const options = takeoverOptions(w.state, id)!;
      const profit = (choice: 'keep' | 'merge'): number => {
        const engine = new GameEngine(structuredClone(w.state));
        assert.ok(engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice }).ok);
        engine.runDay();
        return Object.values(engine.getState().buildings).reduce((sum, b) => sum + (b.companyId === w.me.id ? b.last.profit : 0), 0);
      };
      const real = profit('merge') - profit('keep');
      const told = options.merge.profit - options.keep.profit;
      assert.ok(Math.abs(real - told) < Math.max(500, Math.abs(real) * 0.35), `tohum ${seed}: gerçek ${real.toFixed(0)}, tahmin ${told.toFixed(0)}`);
    }
  });

  /*
   * Şirketin varlığı oyuncunun öbür binalarını da değiştiriyor (Codex #169): kart
   * defterin toplamını değil, satınca günlük kârdan eksileni söylüyor. Kararı
   * gerçekten oynayıp ertesi günün kârıyla karşılaştırıyoruz.
   */
  describe('kartın kârı satınca eksilen kâr', () => {
    const role = (building: BuildingInstance): string => BUILDING_BY_ID[building.defId]!.role;
    const makes = (building: BuildingInstance): boolean => ['extract', 'process'].includes(role(building));
    const move = (w: World, building: BuildingInstance): void => {
      building.companyId = w.me.id;
      w.state.map.tiles[building.tileId]!.ownerId = w.me.id;
    };
    const maker = (w: World): CompanyState => Object.values(w.state.companies).find((c) => !c.isPlayer && owned(w.state, c.id).filter(makes).length >= 3)!;
    /** Devralmadan önce şehri kuruyor; devralınacak rakibi döndürüyor. */
    const cases: Record<string, (w: World) => CompanyState> = {
      'fabrikaları oyuncunun mağazalarını besliyor': (w) => {
        const target = maker(w);
        for (const building of owned(w.state, target.id)) if (!makes(building)) move(w, building);
        return target;
      },
      'mağazaları malı oyuncunun fabrikalarından alıyor': (w) => {
        const target = maker(w);
        for (const building of owned(w.state, target.id)) if (makes(building)) move(w, building);
        return target;
      },
      'mağazaları oyuncununkilerle aynı müşterinin peşinde': (w) => {
        for (const building of owned(w.state, rival(w.state, 1).id)) move(w, building);
        return rival(w.state);
      },
      'otelleri oyuncunun otelinin odasını boş bırakıyor': (w) => {
        const target = rival(w.state);
        const shops = owned(w.state, target.id).filter((building) => role(building) === 'outlet').slice(0, 4);
        for (const building of shops) Object.assign(building, { defId: 'boutique_hotel', stocked: [] });
        for (const building of shops.slice(0, 2)) move(w, building);
        return target;
      },
    };
    /** Birimin arsaları kredide rehinli: satış krediyi de kapatıyor, faizi duruyor. */
    const pledge = (w: World, unitId: string): void => {
      const balance = takeoverTerms(w.state, unitId)!.sell.cash / 2;
      const collateral = Object.values(w.state.buildings).filter((building) => building.unit === unitId).map((building) => building.tileId);
      const credit = (w.me.credit ??= { loans: [], rating: 'A', overdraftDays: 0 });
      credit.loans.push({ id: 'rehin', kind: 'secured', principal: balance, balance, rate: 0.3, termDays: 720, startDay: w.state.time.day, payment: balance / 500, collateral });
      w.me.debt += balance;
    };
    /** Kartın gerçekten sapabileceği pay; defterin toplamı bunun dışında. */
    const share = 0.02;
    const plans: Array<[string, (w: World) => CompanyState, ((w: World, unitId: string) => void)?]> = [
      ...Object.entries(cases),
      ['arsaları oyuncunun kredisinde rehinli', (w) => rival(w.state), pledge],
    ];
    for (const [name, build, after] of plans) {
      test(name, () => {
        const w = world(7, 150);
        const target = build(w);
        w.engine.runDay();
        const { id } = take(w, target);
        after?.(w, id);
        for (const when of ['devralındığı gün', 'ertesi gün']) {
          const told = takeoverOptions(w.state, id)!.keep.profit;
          const total = (choice: 'keep' | 'sell'): number => {
            const engine = new GameEngine(structuredClone(w.state));
            assert.ok(engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice }).ok);
            engine.runDay();
            return engine.getState().companies[w.me.id]!.today.profit;
          };
          const real = total('keep') - total('sell');
          const booked = owned(w.state, w.me.id).reduce((sum, b) => sum + (b.unit === id ? b.last.profit : 0), 0);
          const label = `${when}: gerçek ${real.toFixed(0)}, kart ${told.toFixed(0)}, defter ${booked.toFixed(0)}`;
          if (when === 'ertesi gün') assert.ok(Math.abs(booked - real) > Math.abs(real) * share, `test anlamlı · ${label}`);
          assert.ok(Math.abs(told - real) < Math.abs(real) * share, label);
          w.engine.runDay();
        }
      });
    }
  });

  test('tahmin şehre dokunmuyor ve gün değişince yenileniyor', () => {
    const w = world(7, 150);
    const { id } = take(w, rival(w.state));
    const before = JSON.stringify(w.state);
    const first = takeoverOptions(w.state, id)!;
    assert.equal(JSON.stringify(w.state), before);
    assert.deepEqual(takeoverOptions(w.state, id), first);
    // Bugünkü nakit ve şartlar bellekte değil.
    w.me.cash = 0;
    assert.equal(takeoverOptions(w.state, id)!.merge.affordable, false);
    w.engine.runDay();
    assert.notEqual(takeoverOptions(w.state, id)!.keep.profit, first.keep.profit);
  });

  test('tahmin duraklatılmışken verilen komutu da görüyor', () => {
    const w = world(7, 150);
    const { id } = take(w, rival(w.state));
    const before = takeoverOptions(w.state, id)!.keep.profit;
    for (const building of owned(w.state, w.me.id)) {
      if (building.unit !== id || BUILDING_BY_ID[building.defId]!.role !== 'outlet') continue;
      assert.ok(w.engine.dispatch({ type: 'SET_PRICE_MULTIPLIER', buildingId: building.id, multiplier: 0.6 }).ok);
    }
    const after = takeoverOptions(w.state, id)!.keep.profit;
    assert.ok(near(after, takeoverOptions(structuredClone(w.state), id)!.keep.profit), `kart ${after.toFixed(0)}, yeni hesap`);
    assert.ok(Math.abs(after - before) > Math.abs(before) * 0.05, `test anlamlı: ${before.toFixed(0)} → ${after.toFixed(0)}`);
  });
});

describe('devralmanın sorusu gündemde ve günlükte (Tur 132)', () => {
  test('Gündem karar bekleyen şirketi söylüyor, karar verilince susuyor', () => {
    const w = world();
    const first = take(w, rival(w.state));
    const second = take(w, rival(w.state));
    const items = (): string[] => agenda(w.state).filter((item) => item.kind === 'unit').map((item) => item.companyId!);
    assert.deepEqual(items(), [first.id, second.id]);
    const item = agenda(w.state).find((entry) => entry.kind === 'unit')!;
    assert.equal(item.urgency, 2);
    assert.equal(item.daysLeft, null, 'süresi yok');
    assert.ok(item.label.includes(first.name), item.label);
    assert.ok(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: first.id, choice: 'keep' }).ok);
    assert.deepEqual(items(), [second.id]);
    assert.ok(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: second.id, choice: 'sell' }).ok);
    assert.deepEqual(items(), []);
  });

  test('lig günlüğüne giriyor ve liderin hamlelerinde görünüyor', () => {
    const command = { type: 'SETTLE_TAKEOVER', unitId: 'nova_holding', choice: 'merge' } as const;
    assert.ok(isLoggable(command));
    assert.deepEqual(ghostMoves([[200, command], [205, { ...command, unitId: 'atlas' }]], 190, 210), [{ kind: 'settle', day: 200, lastDay: 205, count: 2 }]);
  });

  test('ligin izi üç yolu da ölçüyor', () => {
    const parts = simFingerprintParts().filter((part) => part.startsWith('probe-takeover'));
    assert.deepEqual(parts.map((part) => part.split(':')[1]), ['unit', 'keep', 'merge', 'sell'], parts.join('\n'));
    for (const part of parts) assert.ok(!part.endsWith(':-') && !part.includes('NaN') && !part.includes('false'), part);
  });
});
