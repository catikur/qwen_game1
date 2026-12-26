/** Hesap: ad, oyunu başka cihaza taşımak ve başka cihazdan getirmek, hesabı silmek. */
import { useState } from 'react';
import { Sheet } from '../Sheets';
import type { Session } from '../session';
import { tr } from '../text';
import { Fail } from './api';
import { Bad, Line, Sure, useDoing, type Doing } from './parts';
import type { Sync } from './sync';
import { NAME } from './view';

const CODE = 6;

/** Öbür cihazın kodu. Bu cihazda kaybedilecek bir holding varsa önce soruyor. */
export function Claim({ sync, session, doing, onAsk, onDone }: { sync: Sync; session: Session; doing: Doing; onAsk: () => void; onDone: () => void }) {
  const sure = session.sold.length ? { text: tr.league.claimSure, yes: tr.league.claimYes } : undefined;
  return <Line id="claim" label={tr.league.claimLabel} go={tr.league.claimGo} max={CODE} doing={doing} sure={sure} onAsk={onAsk} onGo={(code) => doing.act('claim', () => sync.claim(code), onDone)} />;
}

/** Hesabı silmek. Kimliğin başı oyunu açamayanın e-postası için (delete-account.html). */
function Erase({ sync, doing, onAsk, onDone }: { sync: Sync; doing: Doing; onAsk: () => void; onDone: () => void }) {
  const { account } = sync.api;
  if (!account) return null;
  return (
    <div className="line">
      <p>{tr.league.eraseNote}<br />{tr.league.id(account.id.slice(0, 8))}</p>
      <Sure id="erase" text={tr.league.erase} sure={tr.league.eraseSure} disabled={doing.at !== null} onAsk={onAsk} onYes={() => doing.act('erase', () => sync.erase(), onDone)} />
      <Bad doing={doing} at="erase" />
    </div>
  );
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
      <summary>{tr.league.account}</summary>
      {name && <Line key={name} id="rename" label={tr.league.rename} go={tr.league.renameGo} max={NAME.max} initial={name} doing={doing} onGo={(text) => doing.act('rename', () => sync.rename(text), () => say(tr.league.nameSaved(sync.api.account!.name)))} />}
      {session.sold.length > 0 && (
        <div className="line">
          <p><b>{tr.league.move}</b><br />{code ? tr.league.moveCode : tr.league.moveNote}</p>
          {code ? <output className="code">{code}</output> : <button data-do="code" disabled={doing.at !== null} onClick={() => doing.act('code', get)}>{tr.league.moveGo}</button>}
          <Bad doing={doing} at="code" />
        </div>
      )}
      <Claim sync={sync} session={session} doing={doing} onAsk={onAsk} onDone={() => say(tr.league.claimed)} />
      <Erase sync={sync} doing={doing} onAsk={onAsk} onDone={() => say(tr.league.erased)} />
    </details>
  );
}

/** Hiç satışı olmayan cihazın menüsünden: oyunu öbür cihazdan getirmek; eski oyundan gelen hesap varsa silmek de. */
export function Bring({ sync, session, say, onAsk, onClose }: { sync: Sync; session: Session; say: (text: string) => void; onAsk: () => void; onClose: () => void }) {
  const doing = useDoing();
  const done = (text: string) => (): void => {
    onClose();
    say(text);
  };
  return (
    <Sheet title={sync.api.account ? tr.league.account : tr.league.bring} onClose={onClose}>
      <p className="soft">{tr.league.bringNote}</p>
      <Claim sync={sync} session={session} doing={doing} onAsk={onAsk} onDone={done(tr.league.claimed)} />
      <Erase sync={sync} doing={doing} onAsk={onAsk} onDone={done(tr.league.erased)} />
      <div className="buttons"><button onClick={onClose}>{tr.cancel}</button></div>
    </Sheet>
  );
}
