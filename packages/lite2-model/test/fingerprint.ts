/**
 * Lite 2 modelinin izi (Tur 128): kuralların, haftaların ve holdingin özeti.
 *
 * Her baskıdan oyunlar, haftanın şehirleri, holdingin ve haftanın sayıları ve
 * örnek bir günlüğün sonucu tek metinde. Biri değişince iz değişiyor:
 * `version.test.ts` onu `LITE2_MODEL` ile karşılaştırıyor.
 */
import { EVENTS, HOLDING, OPENING_IDS, WEEK, WEEK_EDITIONS, WEEK_SKIPS, applyOps, newHolding, nextCities, weekCity, type Holding, type HoldingOp } from '../src/index';
import { FULL, NEW, THIRD, randomGame, setup } from './play';

/** 64 bitlik FNV benzeri özet, 16 onaltılık hane (`packages/lite-model/test/fingerprint.ts`'teki ile aynı). */
export function fnv(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = Math.imul(b ^ c, 2246822519) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

const DAY = 86_400_000;
const T0 = Date.UTC(2027, 0, 4, 9);
const ROOT = 77;

/** Eski oyundan gelen holding, sonra sekiz gün: her gün bir şehir, bir usta, sırayla bir açılım; arada dönüş ve toplama. */
function journal(): { holding: Holding; sales: unknown } {
  let holding = newHolding(T0);
  const sales: unknown[] = [];
  const add = (now: number, ...ops: HoldingOp[]): void => {
    const out = applyOps(holding, ROOT, ops, 0, now);
    holding = out.holding;
    sales.push(out.sales, out.skipped);
  };
  add(T0, ['past', T0, 37], ['past', T0, 90], ['past', T0, 37]);
  for (let day = 0; day < 8; day++) {
    const now = T0 + day * DAY;
    const offer = nextCities(holding, ROOT)[day % 3]!;
    const city = { ...offer, masters: holding.masters.slice(-1) };
    add(now, ['back', now], ['answer', now, (day % 2) as 0 | 1], ['start', now], ['sell', now + 1, city, randomGame(city, day).moves]);
    add(now + 2, ['hire', now + 2, (['baker', 'tailor', 'architect', 'journalist', 'estate', 'foreman', 'trader', 'pilot'] as const)[day]!], ['open', now + 2, OPENING_IDS[day * 2]!], ['collect', now + 2]);
  }
  return { holding, sales };
}

export function lite2Fingerprint(): string {
  const games = [0, 1, 2, 3].flatMap((seed) => [
    randomGame(setup(seed, { no: 1 + seed, rules: 2, masters: ['architect', 'journalist'] }), 9).game,
    randomGame(setup(seed, { ...NEW, no: 1 + seed, rules: 2, masters: ['estate', 'cobbler'] }), 9).game,
    randomGame(setup(seed, { ...THIRD, no: 1 + seed * 5, rules: 2, masters: ['lawyer', 'trader', 'foreman'], help: 'scout' }), 9).game,
    randomGame(setup(seed, { ...THIRD, pool: { ...FULL, specs: ['bread', 'coffee'] }, kind: 'metro', rules: 2, masters: ['nightowl', 'pilot'] }), 9).game,
  ]);
  const weeks = ['2026-W53', '2027-W01', '2027-W20', '2027-W45', '2028-W10', '2028-W35', '2029-W15', '2029-W50'].map((week) => randomGame(weekCity(week), 3).game);
  return fnv(JSON.stringify({ games, weeks, week: WEEK, editions: WEEK_EDITIONS, skips: WEEK_SKIPS, holding: HOLDING, events: EVENTS, journal: journal() }));
}
