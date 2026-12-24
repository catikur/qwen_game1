/**
 * Tarayıcı testinin kayıtları (tools/lite2-web-e2e.mjs): ilk şehri atlayıp
 * moda ailesi olan ikinci şehri en iyi hamleyle oynuyor, durakları yazıyor.
 * Kullanım: node tools/run-node-script.mjs apps/lite2-web/test/saves.ts <dizin>
 */
import { writeFileSync } from 'node:fs';
import { BUILDINGS, canPlace, cardPrice, own, preview, type Game, type Move } from '@capital/lite2-model';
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
  if (g.day === g.city.days && g.phase === 'night') save('son-gece');
  if (g.hand.length > 3 && g.phase === 'card') save('bes-kart');
  // Pazar araştırması çıkarsa onu seçiyor: beş kartlık el de lazım.
  const move: Move = g.phase === 'paper' ? ['ready', 0] : g.phase === 'night' ? ['sleep', Math.max(0, g.plans.indexOf('scout'))] : g.phase === 'done' ? ['next'] : best(g);
  const out = session.play(move);
  if (!out.ok) throw new Error(`${move.join(' ')}: ${out.reason}`);
}
save('satis');
