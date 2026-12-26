/** Şehirler arası: sermaye, sıradaki şehir, harita, yatırım, ustalar; usta seçimi, şehre hazırlık ve dönüş. */
import { useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import {
  CHAINS,
  EVENTS,
  HELP_IDS,
  HOLDING,
  MASTER_IDS,
  OPENING_IDS,
  cityOf,
  dividend,
  eventGain,
  masterFamily,
  openings,
  rateOf,
  saleCapital,
  sizeOf,
  slots,
  suggestTeam,
  type City,
  type HelpId,
  type Holding,
  type LandId,
  type MasterId,
  type Opening,
  type OpeningId,
  type OpeningKind,
  type Setup,
} from '@capital/lite2-model';
import { Coin, Icon, Star } from './icons';
import type { Kit } from './league';
import { MiniCity } from './mini';
import { FAMILY_COLOR } from './scene/buildings';
import { portraitKey } from './scene/stage';
import type { Old } from './old';
import type { Session } from './session';
import { NoticeAsk } from './Bell';
import { Sheet } from './Sheets';
import type { Shell } from './shell';
import type { Sound } from './sound';
import { count, tr } from './text';

const LAND_TONE: Record<LandId | 'plain', string> = { plain: '#8ad66c', water: '#5cc6f5', plaza: '#f3d9a4', fertile: '#9a6638', hill: '#4c9a43', grove: '#2f7f49', road: '#7d849c' };
export function LandMap({ city }: { city: City }) {
  return (
    <svg className="map" viewBox={`0 0 ${city.size} ${city.size}`} role="img" aria-label={tr.mapLabel}>
      {city.land.map((kind, i) => <rect key={i} x={(i % city.size) + 0.04} y={Math.floor(i / city.size) + 0.04} width=".92" height=".92" rx=".16" fill={LAND_TONE[kind ?? 'plain']} />)}
    </svg>
  );
}

function Stars({ n }: { n: number }) {
  return <span className="tiny" role="img" aria-label={tr.stars(n)}>{[1, 2, 3].map((i) => <Star key={i} on={i <= n} />)}</span>;
}

/** Sermaye miktarı: simgesi ₺'den ayırıyor. */
export function Capital({ x }: { x: number }) {
  return <span className="capital"><Coin />{count(x)}</span>;
}

// ------------------------------------------------------------------ sıradaki şehir
export function Next({ offers, onPick }: { offers: readonly Setup[]; onPick: (setup: Setup) => void }) {
  return (
    <div className="list">
      {offers.map((setup) => {
        const city = cityOf(setup);
        const size = sizeOf(setup);
        const rival = tr.rival[city.rival];
        return (
          <button key={setup.seed} className="choice town" data-city={setup.seed} onClick={() => onPick(setup)}>
            <LandMap city={city} />
            <strong>{tr.city[city.name]}</strong>
            <em>{tr.size[size].name} · {tr.days(city.days)} · {tr.size[size].rival}</em>
            <em>{tr.saleRange(saleCapital(size, 1), saleCapital(size, 3))}</em>
            {city.rules.map((id) => <span key={id}><b>{tr.rule[id].name}:</b> {tr.rule[id].note}</span>)}
            <span><b>{rival.name}, {rival.job}.</b> {rival.note}</span>
            <span>{tr.cityFamilies(city.families.map((id) => tr.family[id]))}. {tr.citySpecials(city.specials.map((id) => tr.building[id].name))}.</span>
          </button>
        );
      })}
    </div>
  );
}

/** Seçilen şehre kimler gidiyor. Önerilen takım hazır seçili. */
export function Prepare({ h, setup, onStart, onClose }: { h: Holding; setup: Setup; onStart: (team: MasterId[]) => void; onClose: () => void }) {
  const city = cityOf(setup);
  const [team, setTeam] = useState(() => suggestTeam(h, city));
  const max = slots(h);
  const flip = (id: MasterId): void => setTeam((was) => (was.includes(id) ? was.filter((one) => one !== id) : max === 1 ? [id] : was.length < max ? [...was, id] : was));
  const idle = (id: MasterId): boolean => !!masterFamily(id) && !city.families.includes(masterFamily(id)!);
  return (
    <Sheet title={tr.city[city.name]!} aside={tr.size[sizeOf(setup)].name} tone="full" onClose={onClose}>
      {h.help && <p className="help"><b>{tr.helpTitle}</b> {tr.help[h.help]}.{h.help === 'tip' && team.includes('journalist') && ` ${tr.helpTwice}`}</p>}
      {h.masters.length > 0 && (
        <>
          <h2 className="part">{tr.team}<small>{tr.teamCount(team.length, Math.min(max, h.masters.length))}</small></h2>
          <div className="list">
            {[...h.masters].reverse().sort((a, b) => Number(idle(a)) - Number(idle(b))).map((id) => {
              const on = team.includes(id);
              return (
                <button key={id} className="choice person" data-master={id} aria-pressed={on} disabled={!on && max > 1 && team.length >= max} onClick={() => flip(id)}>
                  <Badge id={id} />
                  <strong>{tr.master[id].name}</strong>
                  <span>{idle(id) ? tr.idleMaster : tr.master[id].note}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="buttons foot">
        <button onClick={onClose}>{tr.otherCity}</button>
        <button className="main" data-start="" onClick={() => onStart(team)}>{tr.start}</button>
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ ustalar
function Badge({ id }: { id: MasterId }) {
  const family = masterFamily(id);
  return <span className="badge" style={{ '--tint': FAMILY_COLOR[family ?? 'special'] } as CSSProperties}><Icon name="person" /></span>;
}

export function Hire({ h, list, onPick }: { h: Holding; list: readonly MasterId[]; onPick: (id: MasterId) => void }) {
  const left = Math.min(h.owed, MASTER_IDS.length - h.masters.length);
  return (
    <Sheet title={tr.hireTitle} aside={left > 1 ? tr.hireMore(left) : undefined} tone="full">
      <p className="soft">{tr.hireNote}</p>
      <div className="list">
        {list.map((id) => (
          <button key={id} className="choice person" data-hire={id} onClick={() => onPick(id)}>
            <Badge id={id} />
            <strong>{tr.master[id].name}</strong>
            <span>{tr.master[id].note}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function Masters({ h }: { h: Holding }) {
  return (
    <>
      <p className="soft">{tr.mastersCount(h.masters.length, MASTER_IDS.length)} {tr.teamSize(slots(h))}</p>
      <div className="list">
        {[...h.masters].reverse().map((id) => (
          <div key={id} className="choice person">
            <Badge id={id} />
            <strong>{tr.master[id].name}</strong>
            <span>{tr.master[id].note}</span>
          </div>
        ))}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ harita
/** Eski oyundan gelen holdingin resmi: tahtası bilinmeyen şehir. */
const PAST = { look: '', size: 'town', stars: 3 } as const;

export function Atlas({ h }: { h: Holding }) {
  return (
    <>
      <p className="soft">{tr.atlasNote(rateOf(h))}</p>
      <ul className="atlas">
        {[...h.cities].reverse().map((city, n) => (
          <li key={h.cities.length - n}>
            <MiniCity city={city} />
            <strong>{tr.city[city.name]}</strong>
            <Stars n={city.stars} />
            <span>{tr.hourly(dividend(city))}</span>
          </li>
        ))}
        {h.past !== null && (
          <li>
            <MiniCity city={PAST} />
            <strong>{tr.past}</strong>
            {h.past > 0 && <span className="tiny" role="img" aria-label={tr.stars(h.past)}><Star on />{count(h.past)}</span>}
            <span>{tr.hourly(HOLDING.past.hourly)}</span>
          </li>
        )}
      </ul>
    </>
  );
}

// ------------------------------------------------------------------ yatırım
const GROUPS: { id: keyof typeof tr.groups; kinds: OpeningKind[] }[] = [
  { id: 'family', kinds: ['family'] },
  { id: 'special', kinds: ['special'] },
  { id: 'rest', kinds: ['slot', 'metro'] },
  { id: 'spec', kinds: ['spec'] },
];

function Look({ o, faces }: { o: Opening; faces: Map<string, string> }) {
  const src = o.family ? faces.get(portraitKey(CHAINS[o.family][2])) : faces.get(o.id);
  return (
    <span className={src ? 'face' : 'badge'} style={{ '--tint': FAMILY_COLOR[o.family ?? 'special'] } as CSSProperties}>
      {src ? <img src={src} alt="" draggable={false} /> : <Icon name={o.kind === 'slot' ? 'person' : 'board'} />}
    </span>
  );
}

export function Invest({ h, inCity, faces, onOpen, onHelp }: { h: Holding; inCity: boolean; faces: Map<string, string>; onOpen: (id: OpeningId) => void; onHelp: (id: HelpId) => void }) {
  const all = openings(h);
  return (
    <>
      <p className="soft">{tr.investNote}{inCity && <> <b>{tr.investLater}</b></>}</p>
      {h.opened.length === OPENING_IDS.length && <Helps h={h} onHelp={onHelp} />}
      {GROUPS.map(({ id, kinds }) => (
        <section key={id}>
          <h2 className="part">{tr.groups[id]}</h2>
          <div className="list">
            {all.filter((o) => kinds.includes(o.kind)).map((o) => (
              <div key={o.id} className="choice row" data-opening={o.id} data-state={o.state} tabIndex={-1}>
                <Look o={o} faces={faces} />
                <strong>{tr.opening[o.id].name}</strong>
                <span>{tr.opening[o.id].note}</span>
                {o.state === 'ready' ? <button onClick={(e) => (e.currentTarget.closest<HTMLElement>('.row')?.focus({ preventScroll: true }), onOpen(o.id))} aria-label={tr.openLabel(tr.opening[o.id].name, o.price)}><small>{tr.openUp}</small><Capital x={o.price} /></button>
                : o.state === 'open' ? <em className="done">{tr.opened}</em>
                : o.state === 'locked' ? <em>{tr.needs(o.needs!)}</em>
                : <em><Capital x={o.price} />{tr.missing(o.price - h.capital)}</em>}
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

/** Açılacak yol kalmayınca sermayenin işi: sıradaki şehre yardım. */
function Helps({ h, onHelp }: { h: Holding; onHelp: (id: HelpId) => void }) {
  return (
    <section>
      <h2 className="part">{tr.helpShop}</h2>
      <p className="soft">{tr.helpShopNote}</p>
      <div className="list">
        {HELP_IDS.map((id) => (
          <div key={id} className="choice row plain" data-help={id} tabIndex={-1}>
            <strong>{tr.plan[id].name}</strong>
            <span>{tr.help[id]}.</span>
            {h.help === id ? <em className="done">{tr.helpBought}</em>
            : h.help ? <em><Capital x={HOLDING.help} /></em>
            : h.capital < HOLDING.help ? <em><Capital x={HOLDING.help} />{tr.missing(HOLDING.help - h.capital)}</em>
            : <button onClick={(e) => (e.currentTarget.closest<HTMLElement>('.row')?.focus({ preventScroll: true }), onHelp(id))} aria-label={tr.helpBuyLabel(tr.plan[id].name)}><small>{tr.helpBuy}</small><Capital x={HOLDING.help} /></button>}
          </div>
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ dönüş
export function Back({ h, amount, onPick }: { h: Holding; amount: number; onPick: (n: 0 | 1) => void }) {
  const { id, city } = h.event!;
  const event = tr.event[id];
  return (
    <Sheet title={tr.welcome}>
      {amount > 0 && <p className="earned"><Capital x={amount} /> {tr.whileAway}</p>}
      <p><b>{tr.city[h.cities[city]!.name]}: {event.name}</b></p>
      <p className="soft">{event.text}</p>
      <div className="list">
        <button className="choice" data-event="0" onClick={() => onPick(0)}>
          <strong>{event.take}</strong><em>{tr.plus(eventGain(h))}</em>
          <span>{tr.capitalNow}</span>
        </button>
        <button className="choice" data-event="1" onClick={() => onPick(1)}>
          <strong>{event.help}</strong><em>{tr.helpTag}</em>
          <span>{tr.help[EVENTS[id]]}.{h.help && ` ${tr.helpReplaced}`}</span>
        </button>
      </div>
    </Sheet>
  );
}

/** Eski oyunun oyuncusu ilk açılışta (old.ts). `first`: sırada ilk şehri var. */
export function Moved({ old, first, onClose }: { old: Old; first: boolean; onClose: () => void }) {
  return (
    <Sheet title={tr.moved.title} tone="moved" onClose={onClose}>
      <MiniCity city={PAST} />
      <p>{tr.moved.text}</p>
      <p>{old.stars > 0 ? tr.moved.stars(old.stars) : tr.moved.city} {tr.moved.pays(HOLDING.past.hourly)}</p>
      <p className="earned"><Capital x={old.capital} /> {tr.moved.capital}</p>
      {old.account && <p>{tr.moved.account}</p>}
      <div className="buttons"><button className="main" onClick={onClose}>{first ? tr.moved.first : tr.moved.on}</button></div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ sayfa
/** Sermaye ve birikenin düğmesi. Biriken gözünün önünde artıyor. */
function Fund({ session, onCollect }: { session: Session; onCollect: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 20_000);
    return () => clearInterval(timer);
  }, []);
  const { amount, full } = session.pending();
  return (
    <div className="fund">
      <p><small>{tr.capital}</small><Capital x={session.holding.capital} /></p>
      <button data-collect="" aria-disabled={amount < 1} onClick={() => amount >= 1 && onCollect()}>
        <span>{amount < 1 ? tr.hourly(rateOf(session.holding)) : <>{tr.collect} <Capital x={amount} /></>}</span>
        <small>{full >= 1 ? tr.fullMeter : tr.meterNote}</small>
        <i><b style={{ width: `${full * 100}%` }} /></i>
      </button>
    </div>
  );
}

const TABS = ['next', 'atlas', 'invest', 'masters', 'league'] as const;
export type Tab = (typeof TABS)[number];

/**
 * `inCity`: şehir sürerken menüden açıldı; sıradaki şehir yok, kapatınca şehre
 * dönüyor. `onNew` yeni bir sayfanın açıldığını söylüyor (quiet.ts). `league`
 * yoksa Lig sekmesi de yok; `door` açılışta görünecek sekme.
 */
export function HoldingPage({ session, bell, faces, inCity, league, door, onClose, onMenu, onNew, sound, say, onStale }: { session: Session; bell?: Shell['notices'] | undefined; faces: Map<string, string>; inCity: boolean; league: Kit | null; door: Tab | null; onClose: () => void; onMenu: () => void; onNew: () => void; sound: (name: Sound) => void; say: (text: string) => void; onStale: () => void }) {
  const [tab, setTab] = useState<Tab>((league && door) || (inCity ? 'atlas' : 'next'));
  const [seed, setSeed] = useState<number | null>(null);
  const h = session.holding;
  const offers = inCity ? [] : session.offers();
  const chosen = offers.find((setup) => setup.seed === seed);
  const tabs = TABS.filter((id) => (id === 'next' ? !inCity : id !== 'league' || !!league));
  const ready = openings(h).filter((o) => o.state === 'ready').length;
  const begin = (setup: Setup, team: MasterId[]): void => (session.open(setup, team) ? sound('morning') : onStale());
  const collect = (): void => {
    const got = session.collect();
    if (!got) return onStale();
    sound('coin');
    say(tr.collected(got));
  };
  const pick = (setup: Setup): void => {
    sound('tap');
    if (!h.masters.length && !h.help) return begin(setup, []);
    onNew();
    setSeed(setup.seed);
  };
  if (chosen) return <Prepare key={chosen.seed} h={h} setup={chosen} onStart={(team) => begin(chosen, team)} onClose={() => (onNew(), setSeed(null))} />;
  const body: Record<Tab, () => ReactNode> = {
    next: () => (
      <>
        <p className="soft">{tr.chooseCityNote}</p>
        {ready > 0 && <button className="hint" onClick={() => (document.getElementById('tab-invest')?.focus(), setTab('invest'))}>{tr.investHint}</button>}
        <Next offers={offers} onPick={pick} />
      </>
    ),
    atlas: () => <Atlas h={h} />,
    invest: () => <Invest h={h} inCity={inCity} faces={faces} onOpen={(id) => (session.openUp(id) ? (sound('chain'), say(tr.openedNow(tr.opening[id].name, inCity))) : onStale())} onHelp={(id) => (session.buyHelp(id) ? sound('news') : onStale())} />,
    masters: () => <Masters h={h} />,
    league: () => league && <league.Page sync={league.sync} session={session} say={say} sound={sound} onAsk={onNew} />,
  };
  /** Oklar, Home ve End: seçim odakla birlikte gidiyor; Tab listeyi tek durakta geçiyor. */
  const walk = (e: KeyboardEvent<HTMLDivElement>): void => {
    const now = tabs.indexOf(tab);
    const to = { ArrowRight: now + 1, ArrowLeft: now - 1, Home: 0, End: -1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs.at(to % tabs.length)!;
    setTab(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
  };
  return (
    <Sheet title={h.cities.length ? tr.holding : tr.chooseCity} aside={h.cities.length ? tr.citiesSold(h.cities.length) : tr.cityNo(session.no)} tone="full" onClose={inCity ? onClose : undefined}>
      {h.cities.length > 0 && (
        <div className="desk">
          <Fund session={session} onCollect={collect} />
          <div className="tabs" role="tablist" aria-label={tr.holding} onKeyDown={walk}>
            {tabs.map((id) => (
              <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="tab" tabIndex={tab === id ? 0 : -1} data-tab={id} aria-label={id === 'invest' && ready > 0 ? `${tr.tabs.invest}, ${tr.readyLabel(ready)}` : undefined} onClick={() => (sound('tap'), setTab(id))}>
                {tr.tabs[id]}{id === 'invest' && ready > 0 && <b>{ready}</b>}
              </button>
            ))}
          </div>
        </div>
      )}
      {bell && h.cities.length > 0 && session.settings.notices === null && <NoticeAsk bell={bell} onSet={(patch) => session.set(patch)} say={say} />}
      <div id="tab" role={h.cities.length ? 'tabpanel' : undefined} aria-labelledby={h.cities.length ? `tab-${tab}` : undefined}>{body[tab]()}</div>
      <div className="buttons foot"><button onClick={inCity ? onClose : onMenu}>{inCity ? tr.backToCity : tr.menu}</button></div>
    </Sheet>
  );
}
