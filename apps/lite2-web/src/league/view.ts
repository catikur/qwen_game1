/** Lig sayfasının ne gösterdiği: durumdan yazı ve düğme. Ekranı bilmiyor (test/league.test.ts). */
import { WEEK } from '@capital/lite2-model';
import type { Run } from '../link';
import { until } from '../text/format';
import { tr } from '../text/tr';
import type { Fail } from './api';
import type { State } from './sync';

const T = tr.league;
const HOUR = 3_600_000;

/** Sunucunun ad kuralı (`cleanName`). */
export const NAME = { min: 3, max: 16 } as const;
/** Özel ligin adı daha uzun olabiliyor. */
export const LEAGUE_NAME = 24;

export interface Me {
  /** Satılmış şehir. */
  sold: number;
  /** Tablodaki ad; boşsa lige girmemiş. */
  name: string;
  run: Run | null;
  /** Haftanın şehri bitti (satıldı). */
  over: boolean;
}
export type Button = 'play' | 'resume' | 'retry' | 'reload' | null;
export interface View {
  stage: 'locked' | 'name' | 'wait' | 'ready' | 'playing' | 'unsent' | 'done' | 'offline' | 'client' | 'server';
  lines: string[];
  button: Button;
  /** Haftanın şehri tanıtılıyor. */
  card: boolean;
}

export function leagueView(state: State, me: Me, now: number): View {
  const { league, trouble, lost } = state;
  const card = !!league;
  const view = (stage: View['stage'], lines: string[], button: Button, seen = card): View => ({ stage, lines: lost ? [T.lost[lost], ...lines] : lines, button, card: seen });
  if (me.sold < WEEK.unlock) return view('locked', [T.locked, T.lockedLeft(WEEK.unlock - me.sold)], null, false);
  // Başlamış hak ağ istemiyor.
  if (me.run && !me.over) return view('playing', [T.runs(until(me.run.ends, now))], 'resume');
  if (me.run && !me.run.sent) return { stage: 'unsent', ...saleView(state, me.run, now), card: false };
  if (trouble === 'client') return view('client', [T.client], 'reload', false);
  if (trouble === 'server') return view('server', [T.server], 'retry', false);
  if (!me.name) return view('name', [T.same, T.once], null, false);
  if (!league) return state.busy && !trouble ? view('wait', [T.loading], null) : view('offline', [T.offline], 'retry');
  if (trouble) return view('offline', [T.offline], 'retry');
  // Sayfa açıkken gün döndüyse eldeki tablo dünün.
  if (league.today === 'done' && now < league.dayEndsAt) return view('done', [T.done(Math.max(1, Math.ceil((league.dayEndsAt - now) / HOUR)))], null);
  return view('ready', [league.today === 'open' && !me.run ? T.elsewhere : T.same, T.once], 'play');
}

/** Bitmiş hakkın sonucu daha sunucuda değil. */
export function saleView({ busy, trouble }: State, run: Run, now: number): { lines: string[]; button: Button } {
  if (trouble === 'client') return { lines: [T.client], button: 'reload' };
  if (trouble === 'server') return { lines: [T.server], button: 'retry' };
  if (trouble && !busy) return { lines: [now < run.ends ? T.unsent(until(run.ends, now)) : T.late], button: 'retry' };
  return { lines: [T.sending], button: null };
}

/** İşlemin neden olmadığı, oyuncunun dilinde. */
export function failText({ kind, code }: Fail): string {
  if (kind !== 'refused') return T.fail[kind];
  return Object.hasOwn(T.fail.refused, code) ? T.fail.refused[code as keyof typeof T.fail.refused] : T.fail.other;
}

/** Kalabalık tabloda baştakiler ve oyuncunun çevresi; null atlanan yer. */
export function shown<T extends { me: boolean }>(rows: readonly T[], top = 5): (T | null)[] {
  if (rows.length <= top + 3) return [...rows];
  const mine = rows.findIndex((row) => row.me);
  const out: (T | null)[] = [];
  rows.forEach((row, i) => {
    if (i < top || (mine >= 0 && Math.abs(i - mine) <= 1)) out.push(row);
    else if (out.at(-1) !== null) out.push(null);
  });
  return out;
}
