/** Lig sayfalarının ortak parçaları: sırayla çalışan işlem, tek satırlık form, sıralama satırları. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { tr } from '../text';
import type { Fail } from './api';
import { failText, shown } from './view';


export interface Doing {
  /** Süren işlem. */
  at: string | null;
  /** Olmayan son işlem ve nedeni. */
  bad: { at: string; text: string } | null;
  act: (at: string, work: () => Promise<Fail | null>, done?: () => void) => void;
}
/** Sayfanın işlemleri: aynı anda bir tane, hatası kendi yerinde. */
export function useDoing(): Doing {
  const [at, setAt] = useState<string | null>(null);
  const [bad, setBad] = useState<Doing['bad']>(null);
  const running = useRef(false);
  const act: Doing['act'] = (where, work, done) => {
    if (running.current) return;
    running.current = true;
    setAt(where);
    setBad(null);
    void work().then((fail) => {
      running.current = false;
      setAt(null);
      if (fail) setBad({ at: where, text: failText(fail) });
      else done?.();
    });
  };
  return { at, bad, act };
}

export function Bad({ doing, at }: { doing: Doing; at: string }) {
  return doing.bad?.at === at ? <p className="wrong" role="alert">{doing.bad.text}</p> : null;
}

/** Tek satırlık form. `sure`: gönderince önce bunu soruyor. */
export function Line({ id, label, go, max, initial = '', doing, onGo, sure, onAsk }: { id: string; label: string; go: string; max: number; initial?: string; doing: Doing; onGo: (text: string) => void; sure?: { text: string; yes: string }; onAsk?: () => void }) {
  const [text, setText] = useState(initial);
  const [asked, setAsked] = useState(false);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!text.trim()) return;
    if (sure && !asked) {
      onAsk?.();
      return setAsked(true);
    }
    setAsked(false);
    (document.activeElement as HTMLElement | null)?.blur();
    onGo(text);
  };
  return (
    <form className="line" data-form={id} onSubmit={submit}>
      <label>
        <span>{label}</span>
        <input value={text} maxLength={max} autoComplete="off" autoCorrect="off" autoCapitalize={id === 'enter' || id === 'claim' ? 'characters' : 'words'} spellCheck={false} enterKeyHint="done" onChange={(e) => (setText(e.target.value), setAsked(false))} />
      </label>
      {asked && sure && <p className="wrong" role="alert">{sure.text}</p>}
      <button className={asked ? 'danger' : ''} disabled={doing.at !== null || !text.trim()}>{asked && sure ? sure.yes : go}</button>
      <Bad doing={doing} at={id} />
    </form>
  );
}

export interface Ranked {
  rank: number;
  name: string;
  me: boolean;
  move?: number;
}
/** Sıralama: kalabalıksa baştakiler ve oyuncunun çevresi, düğmeyle hepsi. */
export function Ranks<T extends Ranked>({ rows, value }: { rows: readonly T[]; value: (row: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  const list: readonly (T | null)[] = all ? rows : shown(rows);
  return (
    <>
      <ol className="ranks">
        {list.map((row, i) =>
          row ? (
            <li key={row.rank} data-me={row.me || undefined}>
              <b>{row.rank}</b>
              <span>{row.name}{row.me && <small> {tr.league.you}</small>}</span>
              {!!row.move && <i data-move={row.move} role="img" aria-label={row.move > 0 ? tr.league.up : tr.league.down}>{row.move > 0 ? '▲' : '▼'}</i>}
              <em>{value(row)}</em>
            </li>
          ) : <li key={`gap ${i}`} className="gap" aria-hidden="true">···</li>,
        )}
      </ol>
      {list.includes(null) && <button className="more" onClick={() => setAll(true)}>{tr.league.all(rows.length)}</button>}
    </>
  );
}

/** Düğme yerinde "Emin misin?" oluyor (quiet.ts). */
export function Sure({ id, text, sure, disabled, onAsk, onYes }: { id: string; text: string; sure: string; disabled: boolean; onAsk: () => void; onYes: () => void }) {
  const [asked, setAsked] = useState(false);
  return <button className={asked ? 'danger' : ''} data-do={id} disabled={disabled} onClick={asked ? () => (setAsked(false), onYes()) : () => (onAsk(), setAsked(true))}>{asked ? sure : text}</button>;
}

/** Saat ilerledikçe yeniden çiziliyor. */
export function useNow(clock: () => number): number {
  const [now, tick] = useState(clock);
  useEffect(() => {
    const timer = setInterval(() => tick(clock()), 20_000);
    return () => clearInterval(timer);
  }, [clock]);
  return now;
}
