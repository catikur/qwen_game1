/**
 * Tarayıcı testinin kayıtları (tools/lite2-web-e2e.mjs): ilk şehri atlayıp
 * moda ailesi olan ikinci şehri en iyi hamleyle oynuyor, durakları yazıyor.
 * Yeni ailelerin durakları için, aranan an gelene dek başka şehirler oynuyor.
 * Sonunda holdingin kayıtları (uzun ayrılık, dolu harita, büyükşehir) ve mağaza
 * görsellerinin şehirleri.
 * Kullanım: node tools/run-node-script.mjs apps/lite2-web/test/saves.ts <dizin>
 */
import { writeFileSync } from 'node:fs';
import { BUILDINGS, CITY_SIZES, FAMILY_IDS, MASTER_IDS, OPENING_IDS, SPECIAL_IDS, UNIQUE, apply, canPlace, cardPrice, cityOf, idlePlan, lookOf, newGame, newHolding, own, preview, silence, specPreview, specReady, stockWorth, supplyOf, result, tileIncome, type BuildingId, type City, type Game, type Holding, type Move, type Setup, type Sold } from '@capital/lite2-model';
import { Session } from '../src/session';
import { LANGS, LANG_NAMES, TEXTS } from '../src/text';

const dir = process.argv[2]!;
let text: string | null = null;
const now = Date.now();
const session = new Session({ read: () => text, write: (next) => ((text = next), true) }, () => 7, () => now);
/** Çevrilmeyen adlar: Türkçe kalmış yazı ararken sayılmıyor. */
writeFileSync(`${dir}/adlar.json`, JSON.stringify([...TEXTS.tr.city, ...Object.values(LANG_NAMES), ...Object.values(TEXTS.tr.rival).map((rival) => rival.name)]));
/** Şehir kartında görülebilen bütün kurallar ve rakipler: [kalın yazı, gerisi]. Karta hangisinin geldiği şansa bağlı. */
const townLines = LANGS.map((code) => {
  const { rule, rival } = TEXTS[code];
  return [code, [...Object.values(rule).map(({ name, note }) => [`${name}:`, note]), ...Object.values(rival).map(({ name, job, note }) => [`${name}, ${job}.`, note])]];
});
writeFileSync(`${dir}/kartlar.json`, JSON.stringify(Object.fromEntries(townLines)));
const save = (name: string): void => writeFileSync(`${dir}/${name}.json`, text!);

function best(g: Game): Move {
  let top: Move = ['pass'];
  let gain = -Infinity;
  g.hand.forEach((card, n) =>
    g.tiles.forEach((tile, i) => {
      if (!canPlace(g, card.k, i) || cardPrice(g, card.k, own(tile)?.l ?? 0) > g.cash) return;
      const { delta } = preview(g, n, i)!;
      if (delta > gain) [top, gain] = [['place', n, i], delta];
    }),
  );
  return top;
}

/** Elde büyüten ilk kart, arkasındaki arsa boş olan bir dükkân için: damına dokunma sahnesi. */
function roof(g: Game): boolean {
  const spots = (card: Game['hand'][number]): number[] => g.tiles.flatMap((tile, i) => (own(tile) && canPlace(g, card.k, i) ? [i] : []));
  const card = g.hand.find((c) => spots(c).length > 0);
  if (!card || BUILDINGS[card.k].role !== 'shop') return false;
  const behind = spots(card)[0]! - g.city.size;
  return behind >= 0 && !g.tiles[behind];
}

session.skip();
session.open(session.offers().find((setup) => cityOf(setup).families.includes('fashion')) ?? session.offers()[0]!);
while (session.game!.phase !== 'end') {
  const g = session.game!;
  if (g.day === 4 && g.part === 1 && g.phase === 'card') save('el');
  if (g.day === 4 && g.part === 0 && g.phase === 'done') save('an-sonu');
  if (g.day === 3 && g.part === 2 && g.phase === 'done') save('aksam-sonu');
  if (g.day === 4 && g.phase === 'paper') save('gazete');
  if (g.day === 4 && g.phase === 'night') save('gece');
  // Son gecenin sayfası doğrudan plan olsun: bekleyen uzmanlık önce seçiliyor (sorusu "son-uzman"da).
  const waiting = g.day === g.city.days && g.phase === 'night' ? g.tiles.findIndex((_, i) => specReady(g, i)) : -1;
  if (waiting < 0 && g.day === g.city.days && g.phase === 'night') save('son-gece');
  if (g.hand.length > 3 && g.phase === 'card') save('bes-kart');
  // Pazar araştırması çıkarsa onu seçiyor: beş kartlık el de lazım.
  const move: Move = waiting >= 0 ? ['spec', waiting, 0] : g.phase === 'paper' ? ['ready', 0] : g.phase === 'night' ? ['sleep', Math.max(0, g.plans.indexOf('scout'))] : g.phase === 'done' ? ['next'] : best(g);
  const out = session.play(move);
  if (!out.ok) throw new Error(`${move.join(' ')}: ${out.reason}`);
}
save('satis');

const step = (g: Game): Move => (g.phase === 'paper' ? ['ready', 0] : g.phase === 'night' ? ['sleep', 0] : g.phase === 'done' ? ['next'] : best(g));
const pool: Setup['pool'] = { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS], specs: [...FAMILY_IDS] };
/** Bütün rakipler, kurallar ve haberler gelmiş olsun: kırkıncı şehir. */
const NO = 40;
const settings = { sound: 2, text: 0, calm: false, buzz: true };
const sold = (no: number, over: Partial<Sold> = {}): Sold => ({ no, name: no % 40, value: 5000, rival: 3000, stars: 2, size: 'town', look: '', ...over });
const write = (name: string, setup: Setup | null, moves: Move[], holding: Partial<Holding>): void => writeFileSync(`${dir}/${name}.json`, JSON.stringify({ v: 4, root: 7, setup, moves, holding: { ...newHolding(now), ...holding }, settings }));

/** Şehri `at` anına kadar oynuyor; o an gelmezse null. */
function until(setup: Setup, at: (g: Game) => boolean): { g: Game; moves: Move[] } | null {
  const moves: Move[] = [];
  let g = newGame(setup);
  while (!at(g)) {
    if (g.phase === 'end') return null;
    const move = step(g);
    const out = apply(g, move);
    if (!out.ok) throw new Error(`${move.join(' ')}: ${out.reason}`);
    moves.push(move);
    g = out.game;
  }
  return { g, moves };
}
/** `needs` şehirlerinden (destesinde o binalar olan ya da koşula uyan), `at` anına gelen ilkini o anda bırakıyor. */
function hunt(name: string, needs: BuildingId[] | ((city: City) => boolean), at: (g: Game) => boolean): void {
  for (let seed = 1; seed < 4000; seed++) {
    const setup: Setup = { kind: 'town', seed, no: NO, pool, masters: [], rules: 1, fixedHands: false, edition: 3 };
    const city = cityOf(setup);
    if (!(typeof needs === 'function' ? needs(city) : needs.every((k) => city.deck.includes(k)))) continue;
    const found = until(setup, at);
    if (found) return write(name, setup, found.moves, { cities: [sold(1)] });
  }
  throw new Error(`${name}: aranan an hiçbir şehirde gelmedi`);
}
const after = (g: Game, n: number, i: number): Game => {
  const out = apply(g, ['place', n, i]);
  if (!out.ok) throw new Error(out.reason);
  return out.game;
};
const has = (g: Game, k: BuildingId): boolean => g.tiles.some((tile) => own(tile)?.k === k);
/** Kart boş bir arsaya parası yeterek konabiliyor. */
const fresh = (g: Game, k: BuildingId): boolean => cardPrice(g, k, 0) <= g.cash && g.tiles.some((tile, i) => !tile && canPlace(g, k, i));

hunt('buyut', () => true, (g) => g.phase === 'card' && roof(g));
hunt('hediye', ['electronics'], (g) => g.phase === 'card' && g.hand.some((card) => card.up && fresh(g, card.k)));
hunt('galeri', ['dealer'], (g) => g.phase === 'done' && g.part === 2 && g.tiles.some((tile, i) => own(tile)?.k === 'dealer' && stockWorth(g, i) > 0));
hunt('sessiz', ['house', 'grid'], (g) => g.phase === 'card' && g.day > 1 && g.hand.some((card) => card.k === 'house' && fresh(g, 'house')) && g.tiles.some((tile, i) => !tile && canPlace(g, 'house', i) && silence(g, 'house', i)));
hunt('liman', ['harbor', 'depot'], (g) => g.phase === 'card' && g.day > 2 && has(g, 'depot') && g.hand.some((card) => card.k === 'harbor' && fresh(g, 'harbor')));
hunt('tek', ['airline', 'cityhall', 'billboard'], (g) => g.phase === 'card' && g.hand.some((card) => UNIQUE.includes(card.k) && has(g, card.k) && g.tiles.some((_, i) => canPlace(g, card.k, i))));
hunt('bilgi', ['boutique', 'house'], (g) => g.phase === 'card' && g.moves > 0 && has(g, 'boutique') && has(g, 'house') && g.tiles.some((tile) => tile && 'rival' in tile) && g.city.land.some((land, i) => land === 'water' && !g.tiles[i]) && g.tiles.some((tile, i) => !tile && !g.city.land[i] && !g.rival.next.includes(i)));
hunt('uzman', () => true, (g) => g.phase === 'card' && g.hand.some((card, n) => g.tiles.some((tile, i) => own(tile)?.l === 2 && canPlace(g, card.k, i) && cardPrice(g, card.k, 2) <= g.cash && specReady(after(g, n, i), i))));
hunt('teklif', (city) => city.rival === 'ela', (g) => g.phase === 'done' && g.part === 0 && !!g.rival.offer);
hunt('iki-bayrak', (city) => city.rival === 'selin', (g) => g.phase === 'night' && g.day > 1 && g.rival.next.length === 2 && g.rival.next.every((i) => !g.tiles[i]) && g.plans.some((id) => id !== 'guard' && id !== 'crunch'));
/** Son gece bir dükkân hâlâ uzmanlığını bekliyor, haber bugünkü farkı değiştiriyor ve bekçinin koruyacağı bayrak yok. */
const twoDays = (g: Game, i: number): boolean => specReady(g, i) && ([0, 1] as const).some((n) => { const { delta, today } = specPreview(g, i, n); return Math.abs(delta) >= 1 && Math.abs(today - delta) >= 1; });
hunt('son-uzman', () => true, (g) => g.phase === 'night' && g.day === g.city.days && g.tiles.filter((_, i) => specReady(g, i)).length === 1 && g.tiles.some((_, i) => twoDays(g, i)) && g.plans.includes('guard') && idlePlan(g, 'guard'));
hunt('erken', (city) => city.rules.includes('earlynews'), (g) => g.phase === 'paper');

// ------------------------------------------------------------------ holding
/** Büyükşehir: ustalarıyla, ilk elinde ve en dolu gecesinde. */
const metro: Setup = { kind: 'metro', seed: 5, no: NO, pool, masters: ['architect', 'accountant', 'trader'], rules: 2, fixedHands: false, edition: 3 };
const crowd = CITY_SIZES.flatMap((size, n) => [1, 2, 3, 4].map((i) => {
  const { g } = until({ ...metro, kind: size === 'metro' ? 'metro' : 'town', rules: size === 'town' ? 1 : 2, seed: 100 * n + i, masters: [] }, (at) => at.phase === 'end')!;
  return sold(4 * n + i, { name: g.city.name, size, stars: (1 + (i % 3)) as Sold['stars'], look: lookOf(g) });
}));
const rich: Partial<Holding> = { cities: [...Array.from({ length: 27 }, (_, i) => sold(i + 1)), ...crowd], capital: 23_450, masters: [...MASTER_IDS], opened: [...OPENING_IDS] };
write('buyuksehir', metro, [], rich);
write('buyuksehir-gece', metro, until(metro, (g) => g.phase === 'night' && g.day === g.city.days)!.moves, rich);
write('dolu', null, [], { ...rich, opened: OPENING_IDS.slice(0, 13), masters: MASTER_IDS.slice(3, 12), help: 'training' });
// Ligin kapısı: üç satış.
write('uc-sehir', null, [], { cities: crowd.slice(0, 3), capital: 1200, masters: ['baker', 'architect', 'trader'], opened: ['leather'] });
// Şehrin ortasında uzun ayrılık: birikmişi ve olayı şehre dönmeden geliyor.
const away = until({ ...metro, kind: 'town', rules: 1, masters: [] }, (g) => g.day === 2 && g.phase === 'card')!;
write('ayrilik', { ...metro, kind: 'town', rules: 1, masters: [] }, away.moves, { cities: crowd.slice(0, 6), capital: 900, masters: ['baker'], opened: ['slot2'] });

// ------------------------------------------------------- mağaza görselleri
/** `seeds` şehirlerinden (ilk 700'ün en iyileri), `at` anında `score`'u en yüksek olanı. Sahnenin dokunacağı yerler (`spot`) ayrı dosyada. */
const spots: Record<string, number[]> = {};
function finest(name: string, seeds: number[], base: Partial<Setup>, at: (g: Game) => boolean, score: (g: Game) => number, spot: (g: Game) => number[] = () => []): void {
  let top = { score: -Infinity, setup: metro, moves: [] as Move[], spot: [] as number[] };
  for (const seed of seeds) {
    const setup: Setup = { ...metro, kind: 'town', rules: 1, masters: [], ...base, seed };
    const found = until(setup, at);
    if (found && score(found.g) > top.score) top = { score: score(found.g), setup, moves: found.moves, spot: spot(found.g) };
  }
  if (top.score === -Infinity) throw new Error(`${name}: aranan an hiçbir şehirde gelmedi`);
  spots[name] = top.spot;
  write(name, top.setup, top.moves, { ...rich, capital: 6_400 });
}
const chains = (g: Game): number => g.tiles.filter((_, i) => supplyOf(g, i).length === 2).length;
/** Dolu, renkli ve oyuncunun önde olduğu şehir. */
const lively = (g: Game): number => {
  const mine = g.tiles.flatMap((tile) => (own(tile) ? [own(tile)!] : []));
  const theirs = g.tiles.filter((tile) => tile && 'rival' in tile).length;
  return 2 * mine.length + 2 * new Set(mine.map(({ k }) => k)).size + 4 * chains(g) - 4 * theirs;
};
/** Gündüz, elde üç ayrı kart, hepsi alınabiliyor, en az biri boş arsaya. */
const inviting = (g: Game, day: number): boolean => g.phase === 'card' && g.part === 1 && g.day === day && g.hand.length === 3 && new Set(g.hand.map((card) => card.k)).size === 3 && g.hand.every((card) => fresh(g, card.k) || g.tiles.some((tile, i) => own(tile)?.k === card.k && canPlace(g, card.k, i) && cardPrice(g, card.k, own(tile)!.l) <= g.cash)) && g.hand.some((card) => fresh(g, card.k));
/** Eldeki dükkânlar: kartların renklisi. */
const shopping = (g: Game): number => g.hand.filter((card) => BUILDINGS[card.k].role === 'shop').length;
/** Kimseye zararı olmadan boş arsaya konan, zincirini tamamlayan ve en çok kazandıran dükkân kartı: [kart, arsa]. */
const bad = ({ how, value }: { how: string; value: number }): boolean => (how === 'times' ? value < 1 : how === 'add' && value < 0);
const link = (g: Game): number[] => {
  let top: number[] = [];
  let gain = 0;
  g.hand.forEach((card, n) =>
    g.tiles.forEach((tile, i) => {
      if (tile || BUILDINGS[card.k].role !== 'shop' || !canPlace(g, card.k, i) || cardPrice(g, card.k, 0) > g.cash) return;
      const { delta, own: calm, others } = preview(g, n, i)!;
      if (calm.chain === 2 && delta > gain && others.every((other) => other.delta > 0) && !calm.reasons.some(bad)) [top, gain] = [[n, i], delta];
    }),
  );
  return top;
};
/** Tam zincirli, en çok kazanan dükkân. */
const star = (g: Game): number[] => {
  const shops = g.tiles.flatMap((_, i) => (supplyOf(g, i).length === 2 && !tileIncome(g, i).reasons.some(bad) ? [i] : []));
  return shops.sort((a, b) => own(g.tiles[b])!.l - own(g.tiles[a])!.l).slice(0, 1);
};
finest('magaza-sehir', [175, 412, 4], { kind: 'metro', rules: 2 }, (g) => inviting(g, 7), (g) => lively(g) + 6 * shopping(g));
finest('magaza-kart', [140, 371], {}, (g) => inviting(g, 4) && link(g).length > 0, (g) => lively(g) + preview(g, link(g)[0]!, link(g)[1]!)!.delta / 20, link);
finest('magaza-zincir', [497, 244, 305], {}, (g) => g.phase === 'done' && g.part === 1 && g.day === 5 && star(g).length > 0, (g) => lively(g) + 3 * own(g.tiles[star(g)[0]!])!.l, star);
finest('magaza-rakip', [313, 497, 402], {}, (g) => g.phase === 'end', (g) => (result(g).stars === 3 && result(g).rival > 0.3 * result(g).value ? lively(g) : -Infinity));
// Harita: adları ayrı şehirler, on saatlik birikmişle.
write('magaza-holding', null, [], { ...rich, cities: crowd.filter(({ name }, i) => crowd.findIndex((city) => city.name === name) === i).reverse(), capital: 6_400, at: now - 10 * 3_600_000, since: now - 10 * 3_600_000, seen: now });
writeFileSync(`${dir}/magaza-yerler.json`, JSON.stringify(spots));
