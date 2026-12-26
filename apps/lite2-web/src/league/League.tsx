/** Lig sekmesi: haftanın şehri ve bugünkü hak, grup, özel ligler, yıldızlar, hesap. Neyin gösterildiği `view`da. */
import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { CHAINS, cityOf, sizeOf, weekCity } from '@capital/lite2-model';
import { LandMap } from '../Holding';
import type { Session } from '../session';
import type { Sound } from '../sound';
import { money, tr } from '../text';
import { Account } from './Account';
import { toClipboard } from './clipboard';
import { Bad, Line, Ranks, Sure, useDoing, useNow, type Doing } from './parts';
import type { League, PrivateLeague, Sync } from './sync';
import { LEAGUE_NAME, NAME, leagueView } from './view';

const DAY = 86_400_000;
const ROOM = 6;

export interface PageProps {
  sync: Sync;
  session: Session;
  clock?: () => number;
  say: (text: string) => void;
  sound: (name: Sound) => void;
  /** Düğme yerinde soruya döndü (quiet.ts). */
  onAsk: () => void;
}

export function Page({ sync, session, clock = Date.now, say, sound, onAsk }: PageProps) {
  const state = useSyncExternalStore(sync.subscribe, () => sync.state, () => sync.state);
  const doing = useDoing();
  const now = useNow(clock);
  const name = sync.api.account?.name ?? '';
  const view = leagueView(state, { sold: session.sold.length, name, run: session.run, over: session.race?.phase === 'end' }, now);
  const { league } = state;

  useEffect(() => {
    const load = (): void => {
      if (document.visibilityState === 'hidden') return;
      void sync.refresh();
      void sync.boards();
    };
    load();
    document.addEventListener('visibilitychange', load);
    return () => {
      document.removeEventListener('visibilitychange', load);
      sync.seen();
    };
  }, [sync]);
  // Sayfa açıkken gün döndü.
  const turned = !!league && now >= league.dayEndsAt;
  useEffect(() => {
    sync.expire();
    if (turned && !sync.state.busy && !sync.state.trouble) void sync.refresh();
  }, [sync, now, turned]);

  const press = {
    play: () => (sound('morning'), doing.act('run', () => sync.begin())),
    resume: () => (sound('tap'), session.sit('run')),
    retry: () => (sound('tap'), doing.act('run', () => sync.refresh())),
    reload: () => location.reload(),
  };
  const inside = name && view.stage !== 'locked' && view.stage !== 'client';
  return (
    <div className="league">
      {view.lines.map((line, i) => <p key={line} className={i === 0 && state.lost ? 'wrong' : 'soft'}>{line}</p>)}
      {view.button && (
        <div className="buttons">
          <button className="main" data-run={view.button} disabled={doing.at !== null || (view.button === 'retry' && state.busy)} onClick={press[view.button]}>{tr.league[view.button]}{view.button === 'play' && <small>{tr.league.prize}</small>}</button>
        </div>
      )}
      <Bad doing={doing} at="run" />
      {view.stage === 'name' && <Line id="name" label={tr.league.nameLabel} go={tr.league.nameGo} max={NAME.max} doing={doing} onGo={(text) => doing.act('name', () => sync.rename(text), () => void sync.boards())} />}
      {view.card && league && <WeekCity week={league.week} />}
      {inside && league && <Group league={league} now={now} />}
      {inside && state.leagues && <Clubs list={state.leagues} sync={sync} doing={doing} say={say} onAsk={onAsk} />}
      {inside && state.stars && state.stars.top.length > 0 && (
        <section>
          <h2 className="part">{tr.league.stars}</h2>
          {state.stars.me.rank && <p className="soft">{tr.league.starsMine(state.stars.me.rank, state.stars.me.stars)}</p>}
          <Ranks rows={state.stars.top} value={(row) => tr.stars(row.stars)} />
        </section>
      )}
      <Account sync={sync} session={session} doing={doing} say={say} onAsk={onAsk} />
    </div>
  );
}

/** Haftanın şehri: arazi, kurallar ve rakip açıkta; ustalar, aileler ve özel binalar altında. */
function WeekCity({ week }: { week: string }) {
  // Sayfa açıkken hafta dönebilir.
  const { setup, city } = useMemo(() => {
    const setup = weekCity(week);
    return { setup, city: cityOf(setup) };
  }, [week]);
  const rival = tr.rival[city.rival];
  const size = tr.size[sizeOf(setup)];
  const facts = (title: string, list: { id: string; name: string; note: ReactNode }[]): ReactNode => (
    <>
      <h3>{title}</h3>
      <ul className="facts">{list.map(({ id, name, note }) => <li key={id}><b>{name}:</b> {note}</li>)}</ul>
    </>
  );
  return (
    <section>
      <div className="choice town" data-week={week}>
        <LandMap city={city} />
        <strong>{tr.city[city.name]}</strong>
        <em>{size.name} · {tr.days(city.days)} · {size.rival}</em>
        {city.rules.map((id) => <span key={id}><b>{tr.rule[id].name}:</b> {tr.rule[id].note}</span>)}
        <span><b>{rival.name}, {rival.job}.</b> {rival.note}</span>
      </div>
      <details className="fold">
        <summary>{tr.league.inside}</summary>
        {facts(tr.league.masters, setup.masters.map((id) => ({ id, ...tr.master[id] })))}
        {facts(tr.league.families, city.families.map((id) => ({ id, name: tr.family[id], note: `${CHAINS[id].map((k) => tr.building[k].name).join(', ')}.` })))}
        {facts(tr.league.specials, city.specials.map((id) => ({ id, ...tr.building[id] })))}
      </details>
    </section>
  );
}

/** Haftanın şehrine başlayan, satmadan da tabloda. */
const sale = ({ score }: { score: number }): string => (score ? money(score) : tr.league.none);

function Group({ league, now }: { league: League; now: number }) {
  const { group, division, best } = league;
  return (
    <section data-group={division}>
      <h2 className="part">{tr.league.division[division]}<small>{tr.league.weekLeft(Math.ceil((league.endsAt - now) / DAY))}</small></h2>
      {best !== null && <p className="soft">{tr.league.best(money(best))}</p>}
      {group.length === 0 ? <p className="soft">{tr.league.noGroup}</p> : (
        <>
          <Ranks rows={group} value={sale} />
          <p className="soft">{division < tr.league.division.length - 1 && tr.league.ups(league.promote)} {group.some((row) => row.move! < 0) && tr.league.downs(league.demote)}</p>
        </>
      )}
    </section>
  );
}

function Clubs({ list, sync, doing, say, onAsk }: { list: PrivateLeague[]; sync: Sync; doing: Doing; say: (text: string) => void; onAsk: () => void }) {
  const copy = (code: string): void => void toClipboard(code).then((done) => done && say(tr.league.copied));
  return (
    <section>
      <h2 className="part">{tr.league.clubs}</h2>
      {list.length === 0 && <p className="soft">{tr.league.noLeagues}</p>}
      {list.map(({ code, name, members }) => (
        <div key={code} className="club" data-club={code}>
          <h3>{name}<small>{tr.league.code} <output className="code">{code}</output></small></h3>
          <Ranks rows={members} value={sale} />
          <div className="buttons">
            <button onClick={() => copy(code)}>{tr.league.copy}</button>
            <Sure id="leave" text={tr.league.leave} sure={tr.league.leaveSure} disabled={doing.at !== null} onAsk={onAsk} onYes={() => doing.act(code, () => sync.leave(code))} />
          </div>
          <Bad doing={doing} at={code} />
        </div>
      ))}
      <Line key={`enter ${list.length}`} id="enter" label={tr.league.enterLabel} go={tr.league.enterGo} max={ROOM} doing={doing} onGo={(code) => doing.act('enter', () => sync.enter(code))} />
      <Line key={`create ${list.length}`} id="create" label={tr.league.createLabel} go={tr.league.createGo} max={LEAGUE_NAME} doing={doing} onGo={(name) => doing.act('create', () => sync.create(name))} />
    </section>
  );
}
