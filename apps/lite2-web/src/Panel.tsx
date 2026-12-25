/** Alt panel: el, önizleme, arsanın ve binanın bilgisi, anın sonu. Aynı anda yalnız biri. */
import type { PointerEvent, ReactNode } from 'react';
import {
  BUILDINGS,
  buyoutCost,
  canPlace,
  cardPrice,
  dealPreview,
  extraCost,
  fits,
  freshCost,
  movePreview,
  own,
  preview,
  rivalTileRate,
  silence,
  specReady,
  specsOf,
  stepGain,
  stockWorth,
  tileIncome,
  wholesaleOf,
  type BuildingId,
  type Card,
  type Change,
  type Game,
  type Move,
  type Reason,
} from '@capital/lite2-model';
import { flagsOf } from './cues';
import { joined } from './why';
import { Icon, Shape } from './icons';
import { NOTHING, type Pick } from './pick';
import { FAMILY_COLOR } from './scene/buildings';
import { portraitKey } from './scene/stage';
import { money, signed } from './text/format';
import { tr } from './text/tr';

export interface PanelProps {
  g: Game;
  pick: Pick;
  faces: Map<string, string>;
  setPick: (pick: Pick) => void;
  play: (move: Move) => void;
  onCard: (card: number) => void;
  onGrab: (event: PointerEvent, card: number) => void;
  /** Uzmanlık sayfasını açıyor. */
  onSpec: (tile: number) => void;
}

function Face({ card, faces }: { card: Card | 'rival'; faces: Map<string, string> }) {
  const family = card === 'rival' ? null : (BUILDINGS[card.k].family ?? 'special');
  const src = faces.get(card === 'rival' ? 'rival' : portraitKey(card.k, card.color));
  return (
    <span className="face" style={{ '--tint': family ? FAMILY_COLOR[family] : '#e2342e' } as React.CSSProperties}>
      {src && <img src={src} alt="" draggable={false} />}
    </span>
  );
}

/** Kartın en ucuz yeri: büyütme varsa çoğunlukla o pahalı, boş arsa ucuz. Hiç yeri kalmadıysa null (kıyının son arsası dolan Liman). */
function cheapest(g: Game, card: Card): number | null {
  const prices = g.tiles.flatMap((tile, i) => (canPlace(g, card.k, i) ? [cardPrice(g, card.k, own(tile)?.l ?? 0)] : []));
  return prices.length ? Math.min(...prices) : null;
}
const grows = (g: Game, card: Card): boolean => g.tiles.some((tile, i) => own(tile) && canPlace(g, card.k, i));
const bad = ({ code, how, value }: Reason): boolean => code === 'marginBought' || code === 'strike' || code === 'denizBoard' || (how === 'times' ? value < 1 : value < 0);

function Why({ reasons, children }: { reasons: Reason[]; children?: ReactNode }) {
  return (
    <ul className="why">
      {joined(reasons).map((r, n) => <li key={n} className={bad(r) ? 'bad' : ''}>{tr.reason(r)}</li>)}
      {children}
    </ul>
  );
}

/** Şebekenin yanındaki Evler: söz verilen müşteri neden gelmiyor. */
function Silent({ g, k, at }: { g: Game; k: BuildingId; at: number }) {
  const who = silence(g, k, at);
  return who && <li className="bad">{tr.silence[who]}</li>;
}

function Hand({ g, pick, faces, setPick, play, onCard, onGrab }: PanelProps) {
  const card = pick.card === null ? undefined : g.hand[pick.card];
  const cost = freshCost(g);
  // İlk şehrin ilk günü sade: yenileme ve geçme sonra (docs/LITE-2-TASARIMI.md §4.7).
  const plain = g.city.kind === 'first' && g.day === 1;
  return (
    <>
      <div className={plain || card ? 'ask' : 'ask two'}>
        <p>
          <strong>{card ? tr.building[card.k].name : tr.pickCard}</strong>
          {card && <span className="note">{card.up ? tr.giftNote : tr.building[card.k].note}</span>}
          {card && <span className="go">{tr.tapLot}</span>}
        </p>
        {!plain && !card && (
          <>
            <button className="small" disabled={cost > g.cash} onClick={() => play(['fresh'])}><Icon name="fresh" /><span>{tr.fresh}<small>{cost ? money(cost) : tr.free}</small></span></button>
            <button className="small" onClick={() => play(['pass'])}><Icon name="pass" /><span>{tr.pass}<small>{tr.passNote}</small></span></button>
          </>
        )}
        {card && <button className="small" onClick={() => setPick(NOTHING)}><span>{tr.cancel}</span></button>}
      </div>
      <div className={g.hand.length > 3 ? 'hand many' : 'hand'}>
        {g.hand.map((c, n) => {
          const price = cheapest(g, c);
          const cost = price === null ? tr.noLot : money(price);
          const tag = c.up ? tr.gift : grows(g, c) ? tr.grows : fits(g, c.k) ? tr.fits : '';
          return (
            <button key={n} className="card" data-card={c.k} aria-pressed={pick.card === n} data-poor={price === null || price > g.cash || undefined} data-gift={c.up || undefined} aria-label={tr.cardLabel(tr.building[c.k].name, cost, c.up ? tr.giftNote : tr.building[c.k].note)} onClick={() => onCard(n)} onPointerDown={(e) => onGrab(e, n)}>
              <Face card={c} faces={faces} />
              {tag && <span className="tag">{tag}</span>}
              {c.color !== undefined && <span className="tone"><Shape color={c.color} /></span>}
              <strong>{tr.building[c.k].name}</strong>
              <span className="note">{tr.building[c.k].note}</span>
              <span className="price">{cost}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** Binanın yeni yerinde ne kazanacağı ve kimi etkilediği: kart konurken de taşınırken de. */
function Effects({ g, k, at, seen, children }: { g: Game; k: BuildingId; at: number; seen: Change; children?: ReactNode }) {
  const earns = BUILDINGS[k].base > 0;
  const today = Math.abs(seen.today.delta - seen.delta) >= 0.5;
  const others = seen.others.filter(({ delta }) => Math.abs(delta) >= 0.5).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return (
    <Why reasons={earns ? seen.own.reasons : []}>
      {!earns && <li className="plain">{tr.noIncome}</li>}
      {today && <li className="plain" data-today={Math.round(seen.today.delta)}>{tr.todayGain(seen.today.delta)}</li>}
      {earns && today && seen.today.reasons.map((r, n) => <li key={`bugün ${n}`} className={bad(r) ? 'bad' : ''}>{tr.reason(r)}</li>)}
      {others.map(({ tile, delta }) => <li key={tile} className={delta < 0 ? 'bad' : ''}>{tr.building[own(g.tiles[tile])!.k].name} {signed(delta)}</li>)}
      <Silent g={g} k={k} at={at} />
      {children}
      {flagsOf(g).includes(at) && <li className="flagged"><Icon name="flag" />{tr.grabFlag}</li>}
    </Why>
  );
}

/** Taşırken: önce yer seçiliyor, sonra farkı görünüyor. */
function Moving({ g, pick, faces, setPick, play }: PanelProps) {
  const from = pick.moving!;
  const mine = own(g.tiles[from])!;
  const seen = pick.tile === null ? null : movePreview(g, from, pick.tile);
  if (!seen) {
    return (
      <div className="ask">
        <p><strong>{tr.chooseSpot(tr.building[mine.k].name)}</strong><span className="go">{tr.chooseSpotNote}</span></p>
        <button className="small" onClick={() => setPick(NOTHING)}><span>{tr.cancel}</span></button>
      </div>
    );
  }
  return (
    <>
      <div className="about">
        <Face card={mine} faces={faces} />
        <h2>{tr.building[mine.k].name}<small> · {tr.level(mine.l)}</small></h2>
        <p className={seen.delta < 0 ? 'big minus' : 'big'} data-delta={Math.round(seen.delta)}>{tr.perHourGain(seen.delta)}</p>
        <p className="soft">{tr.moveNote(g.moves)}</p>
      </div>
      <Effects g={g} k={mine.k} at={pick.tile!} seen={seen} />
      <div className="buttons">
        <button onClick={() => setPick({ ...NOTHING, moving: from })}>{tr.cancel}</button>
        <button className="main" disabled={g.moves < 1} onClick={() => play(['move', from, pick.tile!])}>{tr.moveHere}</button>
      </div>
    </>
  );
}

function Preview({ g, pick, faces, setPick, play }: PanelProps) {
  const tile = pick.tile!;
  const card = g.hand[pick.card!]!;
  const seen = preview(g, pick.card!, tile);
  if (!seen) return null;
  const poor = seen.cost > g.cash;
  return (
    <>
      <div className="about">
        <Face card={card} faces={faces} />
        <h2>{tr.building[card.k].name}{seen.level > 1 && <small> · {tr.level(seen.level)}</small>}</h2>
        <p className={seen.delta < 0 ? 'big minus' : 'big'} data-delta={Math.round(seen.delta)}>{tr.perHourGain(seen.delta)}</p>
        <p className="soft">{tr.price(seen.cost)}</p>
      </div>
      <Effects g={g} k={card.k} at={tile} seen={seen}>
        {seen.level === 3 && g.setup.edition && specsOf(g, tile).length > 0 && <li className="plain">{tr.specSoon}</li>}
      </Effects>
      <div className="buttons">
        <button onClick={() => setPick({ ...NOTHING, card: pick.card })}>{tr.cancel}</button>
        <button className="main" disabled={poor} onClick={() => play(['place', pick.card!, tile])}>{poor ? tr.poor : own(g.tiles[tile]) ? tr.grow : tr.build}</button>
      </div>
    </>
  );
}

function Info({ g, pick, faces, setPick, play, onSpec }: PanelProps) {
  const i = pick.info!;
  const tile = g.tiles[i];
  const mine = own(tile);
  const kind = g.city.land[i];
  const playing = g.phase === 'card' || g.phase === 'done';
  const close = <button onClick={() => setPick(NOTHING)}>{tr.close}</button>;
  const ground = kind && <li className="plain">{tr.land[kind].name}</li>;
  const rival = tr.rival[g.city.rival];
  if (mine) {
    const { reasons, rate, stocked } = tileIncome(g, i);
    const worth = stockWorth(g, i);
    const steps = wholesaleOf(mine);
    const waited = Math.min(steps.length - 1, g.day - (mine.since ?? g.day));
    const deal = playing ? dealPreview(g) : null;
    return (
      <>
        <div className="about">
          <Face card={{ k: mine.k, color: mine.color }} faces={faces} />
          <h2>{tr.building[mine.k].name}<small> · {tr.level(mine.l)}</small></h2>
          <p className="big">{stocked ? tr.stockHour(rate) : BUILDINGS[mine.k].base ? tr.perHour(rate) : tr.noIncome}</p>
          <p className="soft">{mine.spec ? `${tr.spec[mine.spec].name}: ${tr.spec[mine.spec].note}` : tr.building[mine.k].note}</p>
        </div>
        <Why reasons={BUILDINGS[mine.k].base ? reasons : []}>
          {!reasons.length && ground}
          <Silent g={g} k={mine.k} at={i} />
          {mine.k !== 'dealer' && worth > 0 && <li className="plain">{tr.stock(money(worth), steps[waited]!)}</li>}
          {mine.k !== 'dealer' && worth > 0 && g.day < g.city.days && <li className="plain">{steps[waited + 1] ? tr.stockWait(steps[waited + 1]!) : tr.stockFull}</li>}
          {mine.k === 'dealer' && worth > 0 && <li className="plain">{tr.evening(money(worth))}</li>}
        </Why>
        {deal?.tile === i && (
          <div className="deal">
            <p><b>{tr.offer(rival.name, money(deal.cash))}</b> {tr.offerLoss(-deal.delta)}</p>
            <button data-deal onClick={() => play(['deal'])}>{tr.accept}</button>
          </div>
        )}
        <div className="buttons">
          {close}
          {playing && <button disabled={g.moves < 1} onClick={() => setPick({ ...NOTHING, moving: i })}>{tr.move}<small>{tr.moveNote(g.moves)}</small></button>}
          {playing && specReady(g, i) && <button className="main" data-special onClick={() => onSpec(i)}>{tr.specialise}<small>{tr.specialiseNote}</small></button>}
          {mine.k === 'shoe' && worth > 0 && <button className="main" onClick={() => play(['sell', i])}>{tr.sell}<small>{money(worth)}</small></button>}
        </div>
      </>
    );
  }
  if (tile && 'rival' in tile) {
    const cost = buyoutCost(g, i);
    return (
      <>
        <div className="about">
          <Face card="rival" faces={faces} />
          <h2>{tr.rivalBuilding}</h2>
          <p className="big minus">{tr.perHour(rivalTileRate(g, i))}</p>
          <p className="soft">{tile.copy ? tr.rivalCopy(tr.building[tile.copy].name) : `${rival.name}, ${rival.job}. ${rival.note}`}</p>
          {tile.paid !== undefined && <p className="soft">{tr.paid}</p>}
        </div>
        <div className="buttons">
          {close}
          {playing && <button className="main" disabled={cost > g.cash} onClick={() => play(['buyout', i])}>{tr.buyout}<small>{tr.buyoutNote(money(cost))}</small></button>}
        </div>
      </>
    );
  }
  return (
    <>
      <div className="about bare">
        <h2>{kind ? tr.land[kind].name : tr.emptyLot}</h2>
        <p className="soft">{kind ? tr.land[kind].note : tr.emptyLotNote}</p>
        {flagsOf(g).includes(i) && <p className="flagged"><Icon name="flag" />{tr.flagNote(rival.name)}</p>}
      </div>
      <div className="buttons">{close}</div>
    </>
  );
}

function Done({ g, play }: PanelProps) {
  const cost = extraCost(g);
  const gain = stepGain(g);
  const plain = g.city.kind === 'first' && g.day === 1;
  return (
    <div className="buttons">
      {!plain && <button disabled={cost > g.cash} onClick={() => play(['extra'])}>{tr.extra}<small>{tr.extraNote(money(cost))}</small></button>}
      <button className="main" onClick={() => play(['next'])}>{[tr.toNoon, tr.toEvening, tr.toNight][g.part]}<small>{tr.hoursGain(gain.hours, gain.total)}</small></button>
    </div>
  );
}

export function Panel(props: PanelProps) {
  const { g, pick } = props;
  const body =
    pick.moving !== null && own(g.tiles[pick.moving]) ? <Moving {...props} />
    : pick.info !== null ? <Info {...props} />
    : g.phase === 'card' && pick.card !== null && pick.tile !== null ? <Preview {...props} />
    : g.phase === 'card' ? <Hand {...props} />
    : g.phase === 'done' ? <Done {...props} />
    : null;
  return body && <section className="panel">{body}</section>;
}
