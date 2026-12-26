/** Lig sayfasının ne gösterdiği: durumdan yazı ve düğme. Ekranı bilmiyor (test/league.test.ts). */
import { WEEK } from '@capital/lite2-model';
import type { Run } from '../link';
import { until, tr } from '../text';
import type { Fail } from './api';
import type { State } from './sync';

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
  const view = (stage: View['stage'], lines: string[], button: Button, seen = card): View => ({ stage, lines: lost ? [tr.league.lost[lost], ...lines] : lines, button, card: seen });
  if (me.sold < WEEK.unlock) return view('locked', [tr.league.locked, tr.league.lockedLeft(WEEK.unlock - me.sold)], null, false);
  // Başlamış hak ağ istemiyor.
  if (me.run && !me.over) return view('playing', [tr.league.runs(until(me.run.ends, now))], 'resume');
  if (me.run && !me.run.sent) return { stage: 'unsent', ...saleView(state, me.run, now), card: false };
  if (trouble === 'client') return view('client', [tr.league.client], 'reload', false);
  if (trouble === 'server') return view('server', [tr.league.server], 'retry', false);
  if (!me.name) return view('name', [tr.league.same, tr.league.once], null, false);
  if (!league) return state.busy && !trouble ? view('wait', [tr.league.loading], null) : view('offline', [tr.league.offline], 'retry');
  if (trouble) return view('offline', [tr.league.offline], 'retry');
  // Sayfa açıkken gün döndüyse eldeki tablo dünün.
  if (league.today === 'done' && now < league.dayEndsAt) return view('done', [tr.league.done(Math.max(1, Math.ceil((league.dayEndsAt - now) / HOUR)))], null);
  return view('ready', [league.today === 'open' && !me.run ? tr.league.elsewhere : tr.league.same, tr.league.once], 'play');
}

/** Bitmiş hakkın sonucu daha sunucuda değil. */
export function saleView({ busy, trouble }: State, run: Run, now: number): { lines: string[]; button: Button } {
  if (trouble === 'client') return { lines: [tr.league.client], button: 'reload' };
  if (trouble === 'server') return { lines: [tr.league.server], button: 'retry' };
  if (trouble && !busy) return { lines: [now < run.ends ? tr.league.unsent(until(run.ends, now)) : tr.league.late], button: 'retry' };
  return { lines: [tr.league.sending], button: null };
}

/** İşlemin neden olmadığı, oyuncunun dilinde. */
export function failText({ kind, code }: Fail): string {
  if (kind !== 'refused') return tr.league.fail[kind];
  return Object.hasOwn(tr.league.fail.refused, code) ? tr.league.fail.refused[code as keyof typeof tr.league.fail.refused] : tr.league.fail.other;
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
