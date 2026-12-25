/** Tahtanın görünmeyen düğmeleri: klavye ve ekran okuyucu şehri bunlarla oynuyor. Parmak tuvale dokunuyor. */
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { dealPreview, own, tileIncome, type Game } from '@capital/lite2-model';
import { flagsOf, offerAt } from './cues';
import type { Mark } from './pick';
import type { Stage } from './scene/stage';
import { money } from './text/format';
import { tr } from './text/tr';

export function Board({ g, stage, marks, onTile }: { g: Game; stage: Stage; marks: [number, Mark][]; onTile: (i: number) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const { size, land } = g.city;
  useLayoutEffect(() => {
    const move = (): void =>
      [...root.current!.children].forEach((el, i) => {
        const [x, y] = stage.at(i, 0.05);
        (el as HTMLElement).style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      });
    move();
    return stage.onView(move);
  }, [stage, size]);
  const label = (i: number): string => {
    const tile = g.tiles[i];
    const mine = own(tile);
    const kind = land[i];
    const what = mine ? tr.tile.mine(tr.building[mine.k].name, mine.l, tr.perHour(tileIncome(g, i).rate)) : tile ? tr.tile.rival : tr.tile.empty;
    const offer = offerAt(g) === i ? dealPreview(g) : null;
    return [tr.tile.row(Math.floor(i / size) + 1, (i % size) + 1), what, mine?.spec && tr.tile.spec(tr.spec[mine.spec].name), kind && tr.land[kind].name, flagsOf(g).includes(i) && tr.tile.flag, offer && tr.tile.offer(money(offer.cash))].filter(Boolean).join(', ');
  };
  const onKey = (event: KeyboardEvent): void => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -size, ArrowDown: size }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = at + step;
    if (next < 0 || next >= size * size || (Math.abs(step) === 1 && Math.floor(next / size) !== Math.floor(at / size))) return;
    setAt(next);
    (root.current!.children[next] as HTMLElement).focus();
  };
  return (
    <div ref={root} className="lots" role="group" aria-label={tr.board} onKeyDown={onKey}>
      {g.tiles.map((_, i) => (
        <button key={i} tabIndex={i === at ? 0 : -1} aria-label={label(i)} data-lot={i} data-mark={marks.find(([j]) => j === i)?.[1]} onFocus={() => setAt(i)} onClick={() => onTile(i)} />
      ))}
    </div>
  );
}
