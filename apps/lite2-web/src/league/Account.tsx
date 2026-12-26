/** Hesap: ad, oyunu başka cihaza taşımak ve başka cihazdan getirmek, hesabı silmek. */
import { useState } from 'react';
import { Sheet } from '../Sheets';
import type { Session } from '../session';
import { tr } from '../text/tr';
import { Fail } from './api';
import { Bad, Line, Sure, useDoing, type Doing } from './parts';
import type { Sync } from './sync';
import { NAME } from './view';

const T = tr.league;
const CODE = 6;

/** Öbür cihazın kodu. Bu cihazda kaybedilecek bir holding varsa önce soruyor. */
export function Claim({ sync, session, doing, onAsk, onDone }: { sync: Sync; session: Session; doing: Doing; onAsk: () => void; onDone: () => void }) {
  const sure = session.sold.length ? { text: T.claimSure, yes: T.claimYes } : undefined;
  return <Line id="claim" label={T.claimLabel} go={T.claimGo} max={CODE} doing={doing} sure={sure} onAsk={onAsk} onGo={(code) => doing.act('claim', () => sync.claim(code), onDone)} />;
}

export function Account({ sync, session, doing, say, onAsk }: { sync: Sync; session: Session; doing: Doing; say: (text: string) => void; onAsk: () => void }) {
  const [code, setCode] = useState('');
  const name = sync.api.account?.name ?? '';
  const get = async (): Promise<Fail | null> => {
    const got = await sync.code();
    if (got instanceof Fail) return got;
    setCode(got.code);
    return null;
  };
  return (
    <details className="fold">
      <summary>{T.account}</summary>
      {name && <Line key={name} id="rename" label={T.rename} go={T.renameGo} max={NAME.max} initial={name} doing={doing} onGo={(text) => doing.act('rename', () => sync.rename(text), () => say(T.nameSaved(sync.api.account!.name)))} />}
      {session.sold.length > 0 && (
        <div className="line">
          <p><b>{T.move}</b><br />{code ? T.moveCode : T.moveNote}</p>
          {code ? <output className="code">{code}</output> : <button data-do="code" disabled={doing.at !== null} onClick={() => doing.act('code', get)}>{T.moveGo}</button>}
          <Bad doing={doing} at="code" />
        </div>
      )}
      <Claim sync={sync} session={session} doing={doing} onAsk={onAsk} onDone={() => say(T.claimed)} />
      {sync.api.account && (
        <div className="line">
          <p>{T.eraseNote}</p>
          <Sure id="erase" text={T.erase} sure={T.eraseSure} disabled={doing.at !== null} onAsk={onAsk} onYes={() => doing.act('erase', () => sync.erase(), () => say(T.erased))} />
          <Bad doing={doing} at="erase" />
        </div>
      )}
    </details>
  );
}

/** Hiç satışı olmayan cihazın menüsünden: oyunu öbür cihazdan getirmek. */
export function Bring({ sync, session, say, onAsk, onClose }: { sync: Sync; session: Session; say: (text: string) => void; onAsk: () => void; onClose: () => void }) {
  const doing = useDoing();
  const done = (): void => {
    onClose();
    say(T.claimed);
  };
  return (
    <Sheet title={T.bring} onClose={onClose}>
      <p className="soft">{T.bringNote}</p>
      <Claim sync={sync} session={session} doing={doing} onAsk={onAsk} onDone={done} />
      <div className="buttons"><button onClick={onClose}>{tr.cancel}</button></div>
    </Sheet>
  );
}
