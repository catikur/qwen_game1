/**
 * Oyunun kaydı kurulumu ve hamleleri (docs/LITE-2-TASARIMI.md §6). Sunucu da
 * telefon da aynı listeyi baştan oynatıyor; dışarıdan gelen liste güvenilmez,
 * bozuk hamle oyunu düşürmeden sırası ve nedeniyle geri çevriliyor.
 */
import { CITY_KINDS, CITY_PLAN, FAMILY_IDS, HELP_IDS, MASTER_IDS, MAX_MASTERS, SPECIAL_IDS, type CityKind, type HelpId } from './content';
import { FIRST_CITY, apply, newGame, type Game, type Move, type Refusal, type Setup } from './game';

export const JOURNAL = {
  /** Bir şehrin en uzun günlüğü (rastgele oynayan 100'ü zor geçiyor). */
  maxMoves: 600,
  maxCityNo: 100_000,
} as const;

/** Hamlenin adından sonra kaç sayı geliyor. */
const ARGS = new Map<unknown, number>(Object.entries({ ready: 1, place: 2, pass: 0, extra: 0, fresh: 0, move: 2, buyout: 1, deal: 0, spec: 2, sell: 1, next: 0, sleep: 1 } satisfies Record<Move[0], number>));

export function validMove(x: unknown): x is Move {
  if (!Array.isArray(x)) return false;
  return x.length - 1 === ARGS.get(x[0]) && x.slice(1).every((n) => Number.isInteger(n) && n >= 0 && n < 100);
}

function subset(x: unknown, all: readonly string[], min: number, max = all.length): boolean {
  return Array.isArray(x) && x.length >= min && x.length <= max && new Set(x).size === x.length && x.every((id) => all.includes(id));
}

export function validSetup(x: unknown): x is Setup {
  if (!x || typeof x !== 'object') return false;
  const { kind, seed, no, pool, masters, rules, fixedHands, edition, help } = x as Record<string, unknown>;
  if (!CITY_KINDS.includes(kind as CityKind)) return false;
  if (!Number.isInteger(seed) || (seed as number) < 0 || (seed as number) > 0xffffffff) return false;
  if (!Number.isInteger(no) || (no as number) < 1 || (no as number) > JOURNAL.maxCityNo) return false;
  if (rules !== 1 && rules !== 2) return false;
  if (edition !== undefined && edition !== 2 && edition !== 3) return false;
  if (help !== undefined && !HELP_IDS.includes(help as HelpId)) return false;
  if (typeof fixedHands !== 'boolean' || !subset(masters, MASTER_IDS, 0, MAX_MASTERS)) return false;
  if (!pool || typeof pool !== 'object') return false;
  const { families, specials, specs } = pool as Record<string, unknown>;
  if (specs !== undefined && !subset(specs, FAMILY_IDS, 0, FAMILY_IDS.length)) return false;
  // İlk şehrin destesi sabit (öğretmenin kartları ondan); ötekilerinki açılanlardan seçiliyor.
  const { pool: own } = FIRST_CITY;
  if (kind === 'first') return specs === undefined && subset(families, own.families, own.families.length) && subset(specials, own.specials, own.specials.length);
  const plan = CITY_PLAN[kind as CityKind];
  return subset(families, FAMILY_IDS, plan.families) && subset(specials, SPECIAL_IDS, plan.specials);
}

export type Replay = { ok: true; game: Game } | { ok: false; at: number; reason: Refusal | 'shape' | 'long'; game: Game };

/** `setup` önce `validSetup`'tan geçmiş olmalı; `moves` geçmese de olur. */
export function replay(setup: Setup, moves: unknown): Replay {
  let game = newGame(setup);
  if (!Array.isArray(moves)) return { ok: false, at: 0, reason: 'shape', game };
  if (moves.length > JOURNAL.maxMoves) return { ok: false, at: JOURNAL.maxMoves, reason: 'long', game };
  for (const [at, move] of moves.entries()) {
    if (!validMove(move)) return { ok: false, at, reason: 'shape', game };
    const next = apply(game, move);
    if (!next.ok) return { ok: false, at, reason: next.reason, game };
    game = next.game;
  }
  return { ok: true, game };
}
