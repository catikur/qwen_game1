/** Haftanın şehri satıldı: değer, sonucun yolu ve oyuncunun yeri. */
import { useEffect, useSyncExternalStore } from 'react';
import { WEEK, result as saleOf } from '@capital/lite2-model';
import { Coin } from '../icons';
import type { Session } from '../session';
import { Sheet } from '../Sheets';
import type { Sound } from '../sound';
import { count, money } from '../text/format';
import { tr } from '../text/tr';
import { useNow } from './parts';
import type { Sync } from './sync';
import { saleView } from './view';

const T = tr.league;

export function RunSale({ sync, session, clock = Date.now, sound, onLeave }: { sync: Sync; session: Session; clock?: () => number; sound: (name: Sound) => void; onLeave: () => void }) {
  const state = useSyncExternalStore(sync.subscribe, () => sync.state, () => sync.state);
  const now = useNow(clock);
  const { run, race } = session;
  const sent = !!run?.sent;
  useEffect(() => {
    void sync.refresh();
  }, [sync]);
  useEffect(() => {
    if (sent) sound('coin');
  }, [sent, sound]);
  if (!run || !race) return null;
  const { result } = state;
  const value = result?.value ?? saleOf(race).value;
  const { lines, button } = sent ? { lines: [], button: null } : saleView(state, run, now);
  return (
    <Sheet title={tr.sold(tr.city[race.city.name]!)} aside={T.title} tone="sale">
      <p className="big" data-sale="">{money(value)}</p>
      {lines.map((line) => <p key={line} className="soft" role="status">{line}</p>)}
      {sent && (
        <>
          <p className="verdict">{result ? (result.better ? T.record : T.notRecord(money(result.best))) : T.counted}</p>
          {result && <p>{T.rank(result.rank)}</p>}
          <p className="earned"><span className="capital"><Coin />{count(WEEK.prize)}</span> {T.earned}</p>
        </>
      )}
      <p className="soft">{tr.saleHow}</p>
      <div className="buttons">
        {button && button !== 'play' && button !== 'resume' && <button data-run={button} disabled={state.busy} onClick={() => (button === 'reload' ? location.reload() : void sync.refresh())}>{T[button]}</button>}
        <button className="main" data-league="" onClick={onLeave}>{T.back}</button>
      </div>
    </Sheet>
  );
}
