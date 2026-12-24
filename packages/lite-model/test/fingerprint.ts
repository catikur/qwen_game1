/**
 * Lite modelinin izi (Tur 82): modelin davranışının özeti.
 *
 * Swift eşitlik fikstürleri (bütün senaryolar, oranlar, maliyetler, haftalar)
 * ile eşitlemenin sabitleri ve örnek oynatmaları tek metinde, 64 bitlik
 * özetle. Modele, içeriğe ya da eşitlemeye dokunan her değişiklik izi
 * değiştiriyor; `version.test.ts` onu `LITE_MODEL` ile karşılaştırıyor.
 */
import { SYNC, SyncedGame, newGame, replay, type SyncOp } from '../src/index';
import { buildFixtures } from './fixtures';

/** 64 bitlik FNV benzeri özet, 16 onaltılık hane (ana oyunun `fnv`'si, `packages/core/src/league.ts`). */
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

/** Bir oyuncunun yarım saati (alımlar, kampanya, fırsat, meclis, ayrılış): istemcinin günlüğü. */
function honestJournal(): SyncOp[] {
  const game = new SyncedGame(newGame());
  game.tick(5);
  game.act(['b', 'bakery', 0, 1]);
  for (let k = 0; k < 400; k++) {
    game.tick(1);
    for (const stage of [0, 1, 2] as const) game.act(['b', 'bakery', stage, 1]);
    if (game.state.deal) game.act(['d']);
    if (game.state.council !== null) game.act(['p', 1]);
    game.act(['g']);
    if (k === 120) game.act(['c']);
  }
  game.away(3_600);
  game.tick(190);
  return game.journal.ops.map((op) => [...op] as SyncOp);
}

/** Sunucunun oynatmaları: dürüst günlük, tutmayan eylemler (atlanıyor) ve süre bütçesi (kırpılıyor). */
function replays() {
  const honest = honestJournal();
  return {
    honest: { ops: honest, result: replay(newGame(), honest) },
    skipped: replay(newGame(), [['m'], ['i'], ['s'], ['b', 'bakery', 2, 1000], ['t', 3], ['g'], ['r'], ['t', 2]]),
    clipped: replay(newGame(), [['t', 50], ['o', 7_200], ['b', 'bakery', 0, 1]], 20, true, null),
  };
}

export function modelFingerprint(): string {
  // `strands` istemcinin sorusu (Tur 120): `buy` onu sormuyor, sunucunun oynatması aynı.
  const { model: _model, strands: _strands, ...fixtures } = buildFixtures();
  return fnv(JSON.stringify({ fixtures, sync: SYNC, replays: replays() }));
}
