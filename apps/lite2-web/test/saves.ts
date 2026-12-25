/**
 * Tarayıcı testinin kayıtları (tools/lite2-web-e2e.mjs): ilk şehri atlayıp
 * moda ailesi olan ikinci şehri en iyi hamleyle oynuyor, durakları yazıyor.
 * Yeni ailelerin durakları için, aranan an gelene dek başka şehirler oynuyor.
 * Kullanım: node tools/run-node-script.mjs apps/lite2-web/test/saves.ts <dizin>
 */
import { writeFileSync } from 'node:fs';
import { BUILDINGS, FAMILY_IDS, SPECIAL_IDS, UNIQUE, apply, canPlace, cardPrice, describeCity, idlePlan, newGame, own, preview, silence, specPreview, specReady, stockWorth, type BuildingId, type City, type Game, type Move, type Setup } from '@capital/lite2-model';
import { Session } from '../src/session';

const dir = process.argv[2]!;
let text: string | null = null;
const session = new Session({ read: () => text, write: (next) => ((text = next), true) }, () => 7);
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
let roofed = false;

session.skip();
session.open(session.offers().find((city) => city.families.includes('fashion')) ?? session.offers()[0]!);
while (session.game!.phase !== 'end') {
  const g = session.game!;
  if (g.day === 4 && g.part === 1 && g.phase === 'card') save('el');
  if (g.day === 4 && g.part === 0 && g.phase === 'done') save('an-sonu');
  if (g.day === 3 && g.part === 2 && g.phase === 'done') save('aksam-sonu');
  if (!roofed && g.phase === 'card' && roof(g)) {
    save('buyut');
    roofed = true;
  }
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
/** `needs` şehirlerinden (destesinde o binalar olan ya da koşula uyan), `at` anına gelen ilkini o anda bırakıyor. */
function hunt(name: string, needs: BuildingId[] | ((city: City) => boolean), at: (g: Game) => boolean): void {
  for (let seed = 1; seed < 4000; seed++) {
    const setup: Setup = { kind: 'town', seed, no: 2, pool: { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] }, masters: [], rules: 1, fixedHands: false, edition: 2 };
    const city = describeCity(seed, setup.pool, 1, 'town', 2);
    if (!(typeof needs === 'function' ? needs(city) : needs.every((k) => city.deck.includes(k)))) continue;
    const moves: Move[] = [];
    let g = newGame(setup);
    while (g.phase !== 'end' && !at(g)) {
      const move = step(g);
      const out = apply(g, move);
      if (!out.ok) throw new Error(`${name}: ${out.reason}`);
      moves.push(move);
      g = out.game;
    }
    if (g.phase === 'end') continue;
    const sold = [{ no: 1, name: 0, value: 5000, rival: 3000, stars: 2 }];
    return writeFileSync(`${dir}/${name}.json`, JSON.stringify({ v: 3, root: 7, setup, moves, sold, settings: { sound: 2, text: 0, calm: false, buzz: true } }));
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
