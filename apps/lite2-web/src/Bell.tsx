/** Bildirimlerin sorusu (holdingde, bir kez) ve menüdeki ayarı. Yalnız telefon paketinde. */
import { useEffect, useState } from 'react';
import type { Settings } from './session';
import type { Shell } from './shell';
import { Choice } from './Sheets';
import { tr } from './text';

type Bell = Shell['notices'];
interface Props {
  bell: Bell;
  onSet: (patch: Partial<Settings>) => void;
}

/** İzin verilmediyse ayar kapalı kalıyor: açık görünüp hiç bildirim gelmemesi olmasın. */
const turnOn = async (bell: Bell, onSet: Props['onSet']): Promise<boolean> => {
  const ok = await bell.ask().catch(() => false);
  onSet({ notices: ok });
  return ok;
};

export function NoticeAsk({ bell, onSet, say }: Props & { say: (text: string) => void }) {
  return (
    <div className="bell" data-ask="notices">
      <p>{tr.notice.ask}</p>
      <div className="buttons">
        <button onClick={() => void turnOn(bell, onSet).then((ok) => say(ok ? tr.notice.on : tr.notice.denied))}>{tr.notice.yes}</button>
        <button onClick={() => onSet({ notices: false })}>{tr.notice.no}</button>
      </div>
    </div>
  );
}

export function NoticeSetting({ bell, value, onSet }: Props & { value: Settings['notices'] }) {
  const [denied, setDenied] = useState(false);
  // İzin telefonun ayarlarından geri alınmış olabilir.
  useEffect(() => void bell.state().then((state) => setDenied(state === 'denied'), () => undefined), [bell]);
  const pick = async (on: number): Promise<void> => {
    if (on) setDenied(!(await turnOn(bell, onSet)));
    else onSet({ notices: false });
  };
  return (
    <>
      <Choice id="notices" label={tr.notice.setting} options={[tr.off, tr.on]} value={value && !denied ? 1 : 0} onPick={(on) => void pick(on)} />
      {denied && <p className="soft" role="status">{tr.notice.denied}</p>}
    </>
  );
}
