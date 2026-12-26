/**
 * Holdingin günlüğü (docs/LITE-2-TASARIMI.md §6). Cihaz her eylemi saatiyle
 * yazıyor; sunucu aynı günlüğü kendi durumunun üstüne kendi saatiyle uyguluyor.
 * İki cihaz ayrı oynadıysa önce varan duruyor, öteki onun üstüne ekleniyor.
 *
 * Ayrışmanın kuralı: sayı sunucununki, ama açılmış şey geri alınmıyor, oynanmış
 * şehir silinmiyor, sermaye eksiye düşmüyor.
 */
import { HELP_IDS, HOLDING, MASTER_IDS, OPENING_IDS, type HelpId, type MasterId, type OpeningId } from './content';
import { FIRST_CITY, result, type Move, type Setup } from './game';
import { MAX_PAST, answer, canBuyHelp, collect, comeBack, inherit, nextCities, openings, sellCity, slots, type Holding } from './holding';
import { JOURNAL, replay, validMove, validSetup } from './journal';

/** İkinci alan hep eylemin cihazdaki anı (ms). */
export type HoldingOp =
  | ['collect', number]
  | ['open', number, OpeningId]
  | ['hire', number, MasterId]
  /** Uzun ayrılıktan dönüş: olay geldi. */
  | ['back', number]
  /** Olayın yanıtı; birikeni de topluyor. */
  | ['answer', number, 0 | 1]
  /** Sermayeyle alınan yardım. */
  | ['help', number, HelpId]
  /** Bekleyen yardım başlayan şehre gitti. */
  | ['start', number]
  | ['sell', number, Setup, Move[]]
  /** Eski oyundaki holding, yıldızıyla. */
  | ['past', number, number];

/** Alandan sonra gelenlerin biçimi. */
const SHAPE = new Map<unknown, (...rest: unknown[]) => boolean>(
  Object.entries({
    collect: () => true,
    open: (id) => OPENING_IDS.includes(id as OpeningId),
    hire: (id) => MASTER_IDS.includes(id as MasterId),
    back: () => true,
    answer: (n) => n === 0 || n === 1,
    help: (id) => HELP_IDS.includes(id as HelpId),
    start: () => true,
    sell: (setup, moves) => validSetup(setup) && Array.isArray(moves) && moves.length <= JOURNAL.maxMoves && moves.every(validMove),
    past: (stars) => Number.isInteger(stars) && (stars as number) >= 0 && (stars as number) <= MAX_PAST,
  } satisfies Record<HoldingOp[0], (...rest: unknown[]) => boolean>),
);
const LENGTH: Record<HoldingOp[0], number> = { collect: 2, open: 3, hire: 3, back: 2, answer: 3, help: 3, start: 2, sell: 4, past: 3 };
/** Tarihin gösterebildiği en uzak an. */
const FAR = 8.64e15;

export function validOp(x: unknown): x is HoldingOp {
  if (!Array.isArray(x)) return false;
  const [kind, at, ...rest] = x as unknown[];
  const shape = SHAPE.get(kind);
  return !!shape && x.length === LENGTH[kind as HoldingOp[0]] && Number.isFinite(at) && Math.abs(at as number) <= FAR && shape(...rest);
}

export interface Sale {
  /** Sunucunun saatiyle. */
  at: number;
  stars: 1 | 2 | 3;
  /** Holdingin kendi önerdiği şehir miydi: ortak tabloya yalnız bunlar giriyor. */
  offered: boolean;
}

/** Şehrin kimliği: ustalar ve yardım oyuncunun seçimi, açılış sırası önemsiz. */
const identity = ({ kind, seed, no, pool, rules, fixedHands, edition }: Setup): string =>
  JSON.stringify([kind, seed, no, rules, fixedHands, edition ?? 0, [...pool.families].sort(), [...pool.specials].sort(), pool.specs ? [...pool.specs].sort() : null]);

/** `h` satıştan önceki holding. Şehir başladıktan sonra bir şey açılmış olabilir: her açılım sayısına bakılıyor. */
export function offered(h: Holding, root: number, setup: Setup): boolean {
  if (setup.masters.length > slots(h) || !setup.masters.every((id) => h.masters.includes(id))) return false;
  const want = identity(setup);
  if (!h.cities.length) return want === identity(FIRST_CITY);
  if (setup.no !== h.cities.length + 1) return false;
  for (let k = h.opened.length; k >= 0; k--) if (nextCities({ ...h, opened: h.opened.slice(0, k) }, root).some((one) => identity(one) === want)) return true;
  return false;
}

/** Tutmayan eylem null: durum olduğu gibi kalıyor. */
function applyOp(h: Holding, root: number, op: HoldingOp, now: number): { holding: Holding; sale?: Sale } | null {
  switch (op[0]) {
    case 'collect':
      return { holding: collect(h, now) };
    case 'back':
      return { holding: comeBack(h, root, now) };
    case 'answer': {
      const next = collect(h, now);
      return { holding: answer(next, op[2]) ?? next };
    }
    case 'start':
      return { holding: { ...h, help: null } };
    case 'help':
      return canBuyHelp(h) ? { holding: { ...h, capital: Math.max(0, h.capital - HOLDING.help), help: op[2] } } : null;
    case 'open': {
      const one = openings(h).find(({ id }) => id === op[2])!;
      if (one.state === 'open' || one.state === 'locked') return null;
      return { holding: { ...h, capital: Math.max(0, h.capital - one.price), opened: [...h.opened, one.id] } };
    }
    case 'hire':
      return h.owed < 1 || h.masters.includes(op[2]) ? null : { holding: { ...h, owed: h.owed - 1, masters: [...h.masters, op[2]] } };
    case 'past': {
      const next = inherit(h, op[2]);
      return next && { holding: next };
    }
    case 'sell': {
      const [, , setup, moves] = op;
      const played = replay(setup, moves);
      if (!played.ok || played.game.phase !== 'end') return null;
      return { holding: sellCity(h, played.game, now), sale: { at: now, stars: result(played.game).stars, offered: offered(h, root, setup) } };
    }
  }
}

/**
 * Günlüğü sırayla uygular. `shift`: bu yerin saati eksi günlüğü yazanın saati.
 * Eylemin anı geri gitmiyor ve `now`u geçmiyor: saatini ileri alan yalnız
 * gerçekten geçen süre kadar kazanıyor.
 */
export function applyOps(h: Holding, root: number, ops: readonly HoldingOp[], shift: number, now: number): { holding: Holding; sales: Sale[]; skipped: number } {
  let holding = h;
  const sales: Sale[] = [];
  let skipped = 0;
  for (const op of ops) {
    const next = applyOp(holding, root, op, Math.min(now, Math.max(holding.at, op[1] + shift)));
    if (!next) skipped += 1;
    else {
      holding = next.holding;
      if (next.sale) sales.push(next.sale);
    }
  }
  return { holding, sales, skipped };
}

/** Bir saatten ötekine: holdingin bütün anları `by` kadar kayıyor. */
export const shiftHolding = (h: Holding, by: number): Holding => ({ ...h, since: h.since + by, at: h.at + by, seen: h.seen + by });
