/**
 * Tur 116: savunmanın bedeli. Geri alınan hisse hazinede ödenen bedelle
 * duruyor: net değere ve defter değerine giriyor. Eskiden hazinedeki hisse
 * hiçbir yerde sayılmıyordu; her geri alım şirketin değerini ödenen tutar
 * kadar düşürüyor, defter değeri düşünce fiyat da düşüyordu (DURUM, Tur 115).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/engine';
import { createNewGame } from '../src/worldgen';
import { netWorthNow } from '../src/systems/city';
import { blockTrade, bookValue, buyShares, sellShares, sharePrice, treasuryBook } from '../src/systems/equity';
import type { GameState } from '../src/types';

function game(): { state: GameState; me: string; rival: string } {
  const engine = new GameEngine(createNewGame({ seed: 7, companyName: 'Hazine AŞ' }));
  for (let day = 0; day < 5; day++) engine.runDay();
  const state = engine.getState();
  const me = state.playerCompanyId;
  const rival = Object.keys(state.companies).find((id) => id !== me)!;
  state.companies[me]!.cash += 50_000_000;
  state.companies[rival]!.cash += 50_000_000;
  return { state, me, rival };
}

const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) <= Math.max(1, Math.abs(b) * 1e-9), `${what}: ${a} ≠ ${b}`);

describe('hazinedeki hisse (Tur 116)', () => {
  test('geri alım o gün değeri ve fiyatı değiştirmiyor: nakit hazineye, ödenen bedelle', () => {
    const { state, me } = game();
    const worth = netWorthNow(state, me);
    const book = bookValue(state, me);
    const price = sharePrice(state, me);
    const count = 1500;
    assert.ok(buyShares(state, me, me, count).ok);
    assert.equal(state.companies[me]!.shares[me], count);
    close(treasuryBook(state.companies[me]!), count * price, 'hazinenin bedeli');
    close(netWorthNow(state, me), worth, 'net değer');
    close(bookValue(state, me), book, 'defter değeri');
    close(sharePrice(state, me), price, 'hisse fiyatı');
  });

  test('hazineden satış bedeli ortalama maliyetle düşürüyor; fark kâr ya da zarar', () => {
    const { state, me } = game();
    assert.ok(buyShares(state, me, me, 2000).ok);
    const cost = treasuryBook(state.companies[me]!);
    const worth = netWorthNow(state, me);
    assert.ok(sellShares(state, me, me, 500).ok);
    close(treasuryBook(state.companies[me]!), cost * 0.75, 'kalan bedel');
    close(netWorthNow(state, me), worth, 'aynı fiyattan satış değeri değiştirmiyor');
    // Defter büyüyünce fiyat yükseliyor: satışın farkı kazanç.
    state.companies[me]!.cash += 20_000_000;
    const higher = sharePrice(state, me);
    const average = cost / 2000;
    assert.ok(higher > average, `fiyat yükseldi: ${higher} > ${average}`);
    const before = netWorthNow(state, me);
    assert.ok(sellShares(state, me, me, 500).ok);
    close(netWorthNow(state, me), before + 500 * (higher - average), 'yüksek fiyattan satış kazanç');
    close(treasuryBook(state.companies[me]!), cost * 0.5, 'kalan bedel');
    assert.ok(sellShares(state, me, me, 1000).ok);
    assert.equal(state.companies[me]!.shares[me], undefined);
    assert.equal(treasuryBook(state.companies[me]!), 0);
  });

  test('rakibin geri alımı da aynı kural; blok satışta hazineden çıkan hisse bedelini götürüyor', () => {
    const { state, me, rival } = game();
    const worth = netWorthNow(state, rival);
    assert.ok(buyShares(state, rival, rival, 1000).ok);
    close(netWorthNow(state, rival), worth, 'rakibin net değeri');
    const cost = treasuryBook(state.companies[rival]!);
    assert.ok(blockTrade(state, me, rival, rival, 400));
    close(treasuryBook(state.companies[rival]!), cost * 0.6, 'blok satıştan sonra bedel');
  });

  test('eski kayıt: bedeli yazılmamış hazine eskisi gibi sıfır sayılıyor (yüklemede değer sıçramıyor)', () => {
    const { state, me } = game();
    const company = state.companies[me]!;
    company.shares[me] = 800;
    delete company.treasuryCost;
    assert.equal(treasuryBook(company), 0);
  });
});
