/** Testlerin ortak oyuncusu: kurallara uygun rastgele hamleler. */
import { FAMILY_IDS, SPECIAL_IDS, apply, canPlace, newGame, specReady, stream, type Game, type Move, type Pool, type Setup } from '../src/index';

/** Tur 123'ün destesi: kayıtlı şehirler bununla kuruldu, izleri değişmiyor. */
export const POOL: Pool = { families: ['bread', 'coffee', 'fashion', 'leather'], specials: ['house', 'park', 'turbine', 'market'] };
export const FULL: Pool = { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] };
/** Tur 125'in kurulumu: bütün aileler, bütün rakipler, haberler, kurallar, planlar ve uzmanlıklar. */
export const NEW: Partial<Setup> = { pool: FULL, edition: 2 };
/** Tur 126'nın kurulumu: büyükşehir, açılan uzmanlıklar, on altı usta, başlangıç yardımı. */
export const THIRD: Partial<Setup> = { pool: FULL, edition: 3 };
export const setup = (seed: number, over: Partial<Setup> = {}): Setup => ({ kind: 'town', seed, no: 1, pool: POOL, masters: [], rules: 1, fixedHands: false, ...over });

/** Bütün oyunu rastgele oynar; `see` her durumda çağrılıyor. Yalnız kabul edilen hamleler dönüyor. */
export function randomGame(options: Setup, player: number, see: (game: Game) => void = () => {}): { game: Game; moves: Move[] } {
  const rng = stream(player, 'masters', options.seed);
  const moves: Move[] = [];
  let game = newGame(options);
  const lots = game.tiles.length;
  see(game);
  for (let guard = 0; game.phase !== 'end'; guard++) {
    if (guard > 2_000) throw new Error(`oyun bitmiyor: ${options.seed}, ${game.phase}`);
    const options2: Move[] = [];
    if (game.phase === 'paper') options2.push(['ready', rng.int(3)]);
    if (game.phase === 'night') options2.push(['sleep', rng.int(3)], ['sell', rng.int(lots)]);
    if (game.phase === 'card') {
      for (let n = 0; n < 6; n++) {
        const card = rng.int(game.hand.length);
        const spots = game.tiles.flatMap((_, i) => (canPlace(game, game.hand[card]!.k, i) ? [i] : []));
        if (spots.length) options2.push(['place', card, rng.pick(spots)]);
      }
      options2.push(['pass'], ['fresh'], ['move', rng.int(lots), rng.int(lots)], ['buyout', rng.int(lots)], ['sell', rng.int(lots)]);
    }
    if (game.phase === 'done') options2.push(['next'], ['next'], ['extra'], ['sell', rng.int(lots)], ['buyout', rng.int(lots)], ['move', rng.int(lots), rng.int(lots)]);
    if (options.edition && game.phase !== 'paper') {
      if (game.rival.offer) options2.push(['deal']);
      game.tiles.forEach((_, i) => specReady(game, i) && options2.push(['spec', i, rng.int(2)]));
    }
    const move = rng.pick(options2);
    const result = apply(game, move);
    if (!result.ok) continue;
    game = result.game;
    moves.push(move);
    see(game);
  }
  return { game, moves };
}

/** Hamleleri sırayla uygular; tutmayan hamlede durur. */
export function run(game: Game, ...moves: Move[]): Game {
  for (const move of moves) {
    const result = apply(game, move);
    if (!result.ok) throw new Error(`${JSON.stringify(move)} tutmadı: ${result.reason} (${game.phase}, ${game.day}. gün)`);
    game = result.game;
  }
  return game;
}

/** Kart oynamadan bir sonraki sabaha. */
export function idleDay(game: Game): Game {
  let next = game;
  if (next.phase === 'paper') next = run(next, ['ready', 0]);
  while (next.phase === 'card' || next.phase === 'done') next = run(next, next.phase === 'card' ? ['pass'] : ['next']);
  return run(next, ['sleep', 0]);
}
