import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_LEGACY, SCENARIO_BY_ID } from '@capital/content';
import { CAMPAIGN_MAX_STARS, campaignLegacyFor, campaignOrder } from '../src/campaign';
import { GameEngine } from '../src/engine';
import { createScenarioGame } from '../src/scenario';
import { stanceOf } from '../src/systems/relations';
import type { GameState } from '../src/types';

/**
 * Taşınan miras (Tur 107): kampanyanın önceki senaryosunun yıldızıyla
 * açılış ekranında sunulan kasa payı; bedeli şehrin kinli olmayan en
 * değerli rakibinin husumeti. Ön tarih senaryo başına bir kez koşuyor.
 */
const fixtures = new Map<string, string>();
function scenario(id: string, legacy?: { from: string; stars: number }): GameState {
  const key = `${id}:${legacy ? `${legacy.from}/${legacy.stars}` : '-'}`;
  if (!fixtures.has(key)) fixtures.set(key, JSON.stringify(createScenarioGame(id, { companyName: 'Miras AŞ', ...(legacy ? { legacy } : {}) })));
  return JSON.parse(fixtures.get(key)!) as GameState;
}

/** Oyuncu dışında, kinli olmayan en değerli rakip (eşitlikte kimlik). */
function strongestCalm(state: GameState): string {
  return Object.values(state.companies)
    .filter((company) => !company.isPlayer && stanceOf(state, company.id) !== 'hostile')
    .sort((a, b) => b.netWorth - a.netWorth || a.id.localeCompare(b.id))[0]!.id;
}

describe('taşınan miras', () => {
  test('kaynak: kampanyanın sırasında önceki senaryo, en az bir yıldızla; yıldız 1..3', () => {
    const order = campaignOrder();
    assert.equal(order[0], 'rescue');
    assert.equal(campaignLegacyFor({ rescue: 3 }, 'rescue'), null, 'ilk senaryoda önceki yok');
    assert.equal(campaignLegacyFor({ rescue: 3 }, 'paket/senaryo'), null, 'kampanyada olmayan');
    assert.equal(campaignLegacyFor({}, 'crisis'), null, 'önceki kazanılmadı');
    assert.equal(campaignLegacyFor({ rescue: 0 }, 'crisis'), null);
    assert.deepEqual(campaignLegacyFor({ rescue: 2 }, 'crisis'), { from: 'rescue', stars: 2 });
    // Bozuk kayıt kırpılıyor.
    assert.deepEqual(campaignLegacyFor({ rescue: 9 }, 'crisis'), { from: 'rescue', stars: CAMPAIGN_MAX_STARS });
    assert.deepEqual(campaignLegacyFor({ rescue: 1.7 }, 'crisis'), { from: 'rescue', stars: 1 });
    // Bölüm sınırında önceki bölümün sonuncusu.
    for (const [at, id] of order.entries()) {
      if (at === 0 || CAMPAIGN_LEGACY.skip.includes(id)) continue;
      assert.deepEqual(campaignLegacyFor({ [order[at - 1]!]: 1 }, id), { from: order[at - 1], stars: 1 }, id);
    }
  });

  test('bedeli kazanmayı kapatan senaryoda miras yok: kentsel dönüşüm', () => {
    assert.deepEqual([...CAMPAIGN_LEGACY.skip], ['renewal']);
    const order = campaignOrder();
    const from = order[order.indexOf('renewal') - 1]!;
    assert.equal(campaignLegacyFor({ [from]: 3 }, 'renewal'), null);
    for (const id of CAMPAIGN_LEGACY.skip) assert.ok(SCENARIO_BY_ID[id], `bilinmeyen senaryo: ${id}`);
  });

  test('seçeneksiz kurulan koşuda teklif yok', () => {
    assert.equal(scenario('crisis').scenario!.legacy, undefined);
    assert.equal(new GameEngine(scenario('crisis')).dispatch({ type: 'CLAIM_LEGACY' }).ok, false);
  });

  test('teklif: açılış kasasının yıldız başına %5\'i (10 bine yuvarlı), bedeli kinli olmayan en değerli rakip; alınana dek kasa aynı', () => {
    const plain = scenario('crisis');
    const state = scenario('crisis', { from: 'rescue', stars: 2 });
    const player = state.companies[state.playerCompanyId]!;
    assert.equal(player.cash, plain.companies[plain.playerCompanyId]!.cash, 'teklif kasayı değiştirmiyor');
    const legacy = state.scenario!.legacy!;
    assert.equal(legacy.from, 'rescue');
    assert.equal(legacy.stars, 2);
    assert.equal(legacy.cash, Math.round((player.cash * CAMPAIGN_LEGACY.cashPerStar * 2) / 10_000) * 10_000);
    assert.ok(legacy.cash > 0);
    assert.equal(legacy.rivalId, strongestCalm(state));
    assert.equal(legacy.claimed, undefined);
    assert.notEqual(stanceOf(state, legacy.rivalId), 'hostile');
  });

  test('kurulumda kinli başlayan rakipler bedel değil: sıradaki en değerli (Herkesin nakliyecisi)', () => {
    const state = scenario('haulage', { from: 'chain', stars: 3 });
    const hostile = Object.values(state.companies).filter((company) => stanceOf(state, company.id) === 'hostile');
    assert.equal(hostile.length, SCENARIO_BY_ID.haulage!.setup.feud);
    const legacy = state.scenario!.legacy!;
    assert.ok(!hostile.some((company) => company.id === legacy.rivalId));
    assert.equal(legacy.rivalId, strongestCalm(state));
  });

  test('alınca: kasaya pay, net değerin ilk kaydı mirasla, rakip husumetli, haber; ikinci kez alınmıyor', () => {
    const state = scenario('crisis', { from: 'rescue', stars: 3 });
    const engine = new GameEngine(state);
    const player = state.companies[state.playerCompanyId]!;
    const { cash, rivalId } = state.scenario!.legacy!;
    const before = player.cash;
    const worth = player.netWorth;
    const histories = Object.values(state.companies).map((company) => company.netWorthHistory.length);
    assert.deepEqual(engine.dispatch({ type: 'CLAIM_LEGACY' }), { ok: true });
    assert.equal(player.cash, before + cash);
    assert.equal(state.scenario!.legacy!.claimed, true);
    assert.equal(stanceOf(state, rivalId), 'hostile');
    // Değer mirasla büyüyor; geçmişe sahte gün eklenmiyor, açılışın kaydı mirasla.
    assert.ok(player.netWorth > worth);
    assert.deepEqual(
      Object.values(state.companies).map((company) => company.netWorthHistory.length),
      histories,
    );
    assert.equal(player.netWorthHistory.at(-1), Math.round(player.netWorth));
    assert.ok(state.news.some((item) => item.title.startsWith('Miras:') && item.companyId === rivalId));
    const again = engine.dispatch({ type: 'CLAIM_LEGACY' });
    assert.equal(again.ok, false);
    assert.equal(player.cash, before + cash);
  });

  test('dost ya da yumuşak mizaçlı rakip de husumetli başlıyor: bedel kesin', () => {
    const state = scenario('crisis', { from: 'rescue', stars: 1 });
    const rival = state.companies[state.scenario!.legacy!.rivalId]!;
    rival.relation = { score: 100, memory: [], stance: 'allied', since: state.time.day };
    assert.ok(new GameEngine(state).dispatch({ type: 'CLAIM_LEGACY' }).ok);
    assert.equal(stanceOf(state, rival.id), 'hostile');
  });

  test('teklif açılış ekranıyla kalkıyor: başladıktan sonra alınmıyor', () => {
    const state = scenario('crisis', { from: 'rescue', stars: 3 });
    const engine = new GameEngine(state);
    const before = state.companies[state.playerCompanyId]!.cash;
    assert.ok(engine.dispatch({ type: 'DISMISS_SCENARIO', screen: 'brief' }).ok);
    const late = engine.dispatch({ type: 'CLAIM_LEGACY' });
    assert.equal(late.ok, false);
    assert.equal(state.companies[state.playerCompanyId]!.cash, before);
    assert.equal(state.scenario!.legacy!.claimed, undefined);
  });

  test('yıldızsız kaynak teklif doğurmuyor', () => {
    assert.equal(scenario('crisis', { from: 'rescue', stars: 0 }).scenario!.legacy, undefined);
  });
});
