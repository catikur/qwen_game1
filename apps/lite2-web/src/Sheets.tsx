/** Sayfalar: sabah gazetesi, gece planı, uzmanlık, satış, menü. Şehirler arası `Holding`de. */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BUILDINGS, dealPreview, dividend, idlePlan, own, paperOdds, result, rivalRate, saleCapital, sizeOf, specPreview, specsOf, stepGain, supplyOf, type Game, type Move } from '@capital/lite2-model';
import { Coin, Star } from './icons';
import { lesson } from './lesson';
import { NoticeSetting } from './Bell';
import { HelpLinks, type Help } from './Help';
import type { Session, Settings } from './session';
import type { Shell } from './shell';
import { canBuzz } from './sound';
import { LANGS, LANG_NAMES, count, lang, money, signed, tr } from './text';

export function Sheet({ title, aside, tone = '', children, onClose }: { title: string; aside?: string; tone?: string; children: ReactNode; onClose?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    return () => was?.isConnected ? was.focus({ preventScroll: true }) : undefined;
  }, []);
  // Basılan düğme sayfadan kalkınca odak boşa düşüyor; Escape ve Tab sayfada kalsın.
  useEffect(() => {
    if (document.activeElement === document.body) box.current?.focus({ preventScroll: true });
  });
  /** Kapanan sayfa tuşu yutuyor: telefonun geri tuşu kapanıp kapanmadığını bundan anlıyor (main.tsx). */
  const escape = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !onClose) return;
    e.preventDefault();
    onClose();
  };
  return (
    <div className={`veil ${tone}`} onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={box} className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={escape}>
        <h1>{title}{aside && <small>{aside}</small>}</h1>
        {children}
      </div>
    </div>
  );
}

/** Dünün gecesinin özeti: gazeteye ekranın kendisi veriyor, kayıtta yok. */
export interface Night {
  gain: number;
  rival: string | null;
}

export function Paper({ g, night, play }: { g: Game; night: Night | null; play: (move: Move) => void }) {
  const deal = dealPreview(g);
  const odds = paperOdds(g.paper);
  return (
    <Sheet title={tr.paper(tr.city[g.city.name]!)} aside={tr.dayNo(g.day)} tone="paper">
      {night && <p className="last"><strong>{tr.nightResult(night.gain)}.</strong> {night.rival}</p>}
      {deal && <p className="last">{tr.offerPaper(tr.rival[g.city.rival].name, tr.building[own(g.tiles[deal.tile])!.k].name, money(deal.cash))}</p>}
      <p className="soft">{lesson(g)?.text ?? (g.city.rules.includes('earlynews') ? tr.paperEarly : tr.paperNote)}</p>
      <div className="list">
        {g.paper.ids.map((id, n) => (
          <button key={id} className="choice" data-news={id} disabled={g.paper.fake === id} onClick={() => play(['ready', n])}>
            <strong>{tr.news[id].name}</strong>
            <em>{g.paper.fake === id ? tr.oddsFalse : tr.oddsLabel(odds[n]!, tr.odds[n]!)}</em>
            <span>{tr.news[id].plain}. <b>{tr.ifReady}</b> {tr.news[id].ready}.</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function Evening({ g, play }: { g: Game; play: (move: Move) => void }) {
  const { hours, total } = stepGain(g);
  const gain = tr.hoursGain(Math.round(hours), total);
  if (!g.plans.length) {
    return (
      <Sheet title={tr.night} tone="low">
        <p className="soft">{tr.tonight}</p>
        <div className="buttons"><button className="main" onClick={() => play(['sleep', 0])}>{tr.toMorning}<small>{gain}</small></button></div>
      </Sheet>
    );
  }
  return (
    <Sheet title={tr.planTitle} tone="low">
      <p className="soft">{tr.planNote} {gain}.</p>
      <div className="list">
        {g.plans.map((id, n) => {
          // Bu geceden kazandıranlar (vardiya, rakibin müşterileri) kaç lira getireceğini de söylüyor.
          const more = stepGain(g, id).total - total;
          return (
            <button key={id} className="choice" data-plan={id} onClick={() => play(['sleep', n])}>
              <strong>{tr.plan[id].name}</strong>
              {more >= 0.5 && <em>{signed(more)}</em>}
              <span>{(idlePlan(g, id) && tr.idlePlan[id]) || tr.plan[id].note}</span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

/** Uzmanlığın farkı. Haber ya da moda bugünü değiştiriyorsa normal gün ayrı yazılıyor (iki sayı, kendi satırında): seçim sona kadar geçerli. */
function SpecGain({ delta, today }: { delta: number; today: number }) {
  if (Math.abs(delta) < 0.5) return <em>{Math.abs(today) < 0.5 ? tr.specLater : tr.specToday(today)}</em>;
  return Math.abs(today - delta) < 0.5 ? <em>{tr.specNow(delta)}</em> : <em className="wide">{tr.specDays(delta, today)}</em>;
}

/** Üçüncü seviyeye çıkan dükkânın iki yolu. "Sonra" denirse binanın bilgisinden yeniden açılıyor; son gece bir kez daha soruluyor. */
export function Special({ g, tile, play, onClose }: { g: Game; tile: number; play: (move: Move) => void; onClose: () => void }) {
  const last = g.phase === 'night';
  return (
    <Sheet title={tr.specTitle(tr.building[own(g.tiles[tile])!.k].name)} tone="low" onClose={onClose}>
      <p className="soft">{last ? tr.specLast : tr.specNote}</p>
      <div className="list">
        {specsOf(g, tile).map((id, n) => {
          const { delta, today } = specPreview(g, tile, n as 0 | 1);
          return (
            <button key={id} className="choice" data-spec={id} onClick={() => play(['spec', tile, n])}>
              <strong>{tr.spec[id].name}</strong>
              <SpecGain delta={delta} today={today} />
              <span>{tr.spec[id].note}</span>
            </button>
          );
        })}
      </div>
      <div className="buttons"><button onClick={onClose}>{last ? tr.specSkip : tr.later}</button></div>
    </Sheet>
  );
}

export function Sale({ g, onNext }: { g: Game; onNext: () => void }) {
  const { value, rival, stars } = result(g);
  const size = sizeOf(g.setup);
  const name = tr.rival[g.city.rival].name;
  const top = Math.max(value, rival, 1);
  const mine = g.tiles.flatMap((tile) => (own(tile) ? [own(tile)!] : []));
  const shops = mine.filter((tile) => BUILDINGS[tile.k].role === 'shop').sort((a, b) => b.l - a.l);
  const full = g.tiles.filter((_, i) => supplyOf(g, i).length === 2).length;
  return (
    <Sheet title={tr.sold(tr.city[g.city.name]!)} tone="sale">
      <div className="stars" role="img" aria-label={tr.stars(stars)}>{[1, 2, 3].map((n) => <Star key={n} on={n <= stars} />)}</div>
      <p className="verdict">{tr.saleText(stars, name)}</p>
      <dl className="versus">
        <dt>{tr.yourCity}</dt><dd>{money(value)}</dd><i className="me" style={{ width: `${(value / top) * 100}%` }} />
        <dt>{name}</dt><dd>{money(rival)}</dd><i className="them" style={{ width: `${(rival / top) * 100}%` }} />
      </dl>
      <p className="earned"><span className="capital"><Coin />{count(saleCapital(size, stars))}</span> {tr.saleCapital(dividend({ size, stars }))}</p>
      <p className="soft">{tr.saleHow}</p>
      <ul className="why">
        <li className="plain">{tr.cards(mine.length)}</li>
        <li className="plain">{tr.chains(full)}</li>
        {shops[0] && <li className="plain">{tr.bestShop(tr.building[shops[0].k].name, shops[0].l)}</li>}
      </ul>
      <div className="buttons"><button className="main" onClick={onNext}>{tr.toHolding}</button></div>
    </Sheet>
  );
}

/** `langs`: seçeneklerin kendi dili (ekran okuyucu doğru okusun). */
export function Choice<T extends number>({ id, label, options, langs, value, onPick }: { id: string; label: string; options: readonly string[]; langs?: readonly string[]; value: T; onPick: (value: T) => void }) {
  return (
    <fieldset className="pickone" data-choice={id}>
      <legend>{label}</legend>
      <div>{options.map((name, n) => <button key={name} lang={langs?.[n]} aria-pressed={value === n} onClick={() => onPick(n as T)}>{name}</button>)}</div>
    </fieldset>
  );
}

/** Dersin yazısı. Kısa yolu ("Atla") da menüdeki gibi önce soruyor; `onAsk` çift dokunuşu tutuyor (quiet.ts). */
export function Lesson({ text, onAsk, onSkip }: { text: string; onAsk: () => void; onSkip?: () => void }) {
  const [sure, setSure] = useState(false);
  const ask = (): void => {
    onAsk();
    setSure(true);
  };
  return (
    <p className="lesson">
      <span>{sure ? tr.skipAsk : text}</span>
      {onSkip && <button onClick={sure ? onSkip : ask}>{sure ? tr.skipYes : tr.skipShort}</button>}
    </p>
  );
}

/** `onBring`: lig varken, hiç satışı olmayan cihaza oyunu öbüründen getirmek. */
export function Menu({ session, bell, help, onClose, onSet, onAsk, onHolding, onBring }: { session: Session; bell?: Shell['notices'] | undefined; help: Help | null; onClose: () => void; onSet: (patch: Partial<Settings>) => void; onAsk: () => void; onHolding: () => void; onBring?: () => void }) {
  const [sure, setSure] = useState<'restart' | 'skip' | null>(null);
  const ask = (what: 'restart' | 'skip') => (): void => {
    onAsk();
    setSure(what);
  };
  const { settings, game } = session;
  /** Haftanın şehri: hakkın başı ve sonu sunucuda, buradan yalnız lige dönülüyor. */
  const race = session.seat === 'run';
  const open = game && game.phase !== 'end' && !race;
  const leave = (act: () => void) => () => {
    act();
    onClose();
  };
  return (
    <Sheet title={tr.menu} onClose={onClose} aside={game ? `${tr.city[game.city.name]} · ${race ? tr.league.title : tr.cityNo(game.setup.no)}` : undefined}>
      {game && (
        <ul className="facts">
          {game.city.rules.map((id) => <li key={id}><b>{tr.rule[id].name}:</b> {tr.rule[id].note}</li>)}
          {game.masters.length > 0 && <li><b>{tr.yourTeam}:</b> {game.masters.map((id) => tr.master[id].name).join(', ')}.</li>}
          {game.setup.help && game.day === 1 && <li><b>{tr.helpUsed}</b> {tr.helpToday[game.setup.help]}.</li>}
          <li><b>{tr.rival[game.city.rival].name}, {tr.rival[game.city.rival].job}:</b> {tr.rival[game.city.rival].note} {rivalRate(game) > 0 && tr.rivalEarns(tr.perHour(rivalRate(game)))}</li>
        </ul>
      )}
      {session.trouble && <p className="soft">{tr.trouble[session.trouble]}</p>}
      <Choice id="sound" label={tr.sound} options={tr.soundLevels} value={settings.sound} onPick={(sound) => onSet({ sound })} />
      <Choice id="lang" label={tr.language} options={LANGS.map((one) => LANG_NAMES[one])} langs={LANGS} value={LANGS.indexOf(lang())} onPick={(n) => onSet({ lang: LANGS[n] })} />
      <Choice id="text" label={tr.textSize} options={tr.textSizes} value={settings.text} onPick={(text) => onSet({ text })} />
      <Choice id="palette" label={tr.palette} options={[tr.off, tr.on]} value={settings.palette ? 1 : 0} onPick={(on) => onSet({ palette: on === 1 })} />
      <Choice id="calm" label={tr.calm} options={[tr.off, tr.on]} value={settings.calm ? 1 : 0} onPick={(on) => onSet({ calm: on === 1 })} />
      {canBuzz() && <Choice id="buzz" label={tr.buzz} options={[tr.off, tr.on]} value={settings.buzz ? 1 : 0} onPick={(on) => onSet({ buzz: on === 1 })} />}
      {bell && <NoticeSetting bell={bell} value={settings.notices} onSet={onSet} />}
      <div className="buttons stack">
        {race && <button data-league="" onClick={leave(() => session.sit('holding'))}>{tr.league.back}</button>}
        {onBring && !session.sold.length && <button data-bring="" onClick={leave(onBring)}>{session.link ? tr.league.account : tr.league.bring}</button>}
        {open && session.sold.length > 0 && <button data-holding="" onClick={leave(onHolding)}>{tr.toHolding}</button>}
        {open && <button className={sure === 'restart' ? 'danger' : ''} onClick={sure === 'restart' ? leave(() => session.restart()) : ask('restart')}>{sure === 'restart' ? tr.restartSure : tr.restart}</button>}
        {open && game.city.kind === 'first' && <button className={sure === 'skip' ? 'danger' : ''} onClick={sure === 'skip' ? leave(() => session.skip()) : ask('skip')}>{sure === 'skip' ? tr.skipSure : tr.skip}</button>}
        <button className="main" onClick={onClose}>{tr.back}</button>
      </div>
      {help && <HelpLinks help={help} account={session.link?.id ?? null} />}
    </Sheet>
  );
}
