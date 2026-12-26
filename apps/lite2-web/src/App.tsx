/** Ekran: oturumu, sahneyi ve panelleri birbirine bağlıyor. Kural modelde, dokunuşun anlamı `pick`te, gösteri `show`da. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointer, type ReactNode } from 'react';
import { canPlace, cardPrice, own, preview, specReady, type Game, type Move } from '@capital/lite2-model';
import { Board } from './Board';
import { Header } from './Header';
import { Back, Hire, HoldingPage, Moved, type Tab } from './Holding';
import { Panel } from './Panel';
import { Evening, Lesson, Menu, Paper, Sale, Special, type Night } from './Sheets';
import { cues, lightOf, links } from './cues';
import type { Kit } from './league';
import { lesson } from './lesson';
import { NOTHING, askSpec, ghostOf, marks as marksOf, solid, tapCard, tapTile, whyNot, type Pick, type Refusal } from './pick';
import { Quiet } from './quiet';
import { createStage, type Stage } from './scene/stage';
import type { Help } from './Help';
import type { Old } from './old';
import type { Shell } from './shell';
import type { Session } from './session';
import { rivalLine, show, type Host } from './show';
import { buzz, play as playSound, unlock, type Sound } from './sound';
import { money, signed, tr } from './text';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const beside = matchMedia('(orientation: landscape) and (max-height: 560px)');
/** Parmak kartın üstünü örtüyor: sürüklenen kart parmağın bu kadar yukarısındaki arsaya bakıyor. */
const LIFT = 58;

export function App({ session, league, bell, help, old }: { session: Session; league: Kit | null; bell?: Shell['notices'] | undefined; help: Help | null; old: Old | null }) {
  useSyncExternalStore(session.subscribe, () => session.stamp);
  const { game, settings, trouble } = session;
  const canvas = useRef<HTMLCanvasElement>(null);
  const header = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [broken, setBroken] = useState<'none' | 'lost' | null>(null);
  /** Kaçıncı tuval: çizim bağlamı sahne kurulurken koparsa sahne yenisinde baştan kuruluyor. */
  const [round, setRound] = useState(0);
  const [faces, setFaces] = useState(new Map<string, string>());
  /** Panellerin gösterdiği durum: uzun gösteride hamleden önceki, bitince yeni. */
  const [view, setView] = useState<Game | null>(game);
  const [cash, setCash] = useState({ value: game?.cash ?? 0, ms: 0 });
  const [pick, setPick] = useState<Pick>(NOTHING);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  /** Şehir sürerken menüden açılan holding. */
  const [office, setOffice] = useState(false);
  /** Haftanın şehrinden çıkınca holding Lig sekmesinde açılıyor. */
  const [door, setDoor] = useState<Tab | null>(null);
  const seat = useRef(session.seat);
  const [bring, setBring] = useState(false);
  /** Eski oyundan yeni gelmiş oyuncu, karşılama açık. */
  const [moved, setMoved] = useState(old);
  const [toast, setToast] = useState('');
  const [night, setNight] = useState<Night | null>(null);
  /** Uzmanlığı sorulan dükkânın arsası. */
  const [special, setSpecial] = useState<number | null>(null);
  /** Son gecenin uzmanlık sorusunu geçti. */
  const [passed, setPassed] = useState(false);
  const [drag, setDrag] = useState<{ x: number; y: number; text: string; bad: boolean } | null>(null);

  const drawn = useRef<Game | null>(null);
  /** Gösteriler sırayla oynuyor. `epoch` değiştiyse sahne bu arada baştan kuruldu: bekleyenler düşüyor. */
  const shows = useRef<Promise<void>>(Promise.resolve());
  const epoch = useRef(0);
  const playing = useRef(0);
  const session_ = useRef(session);
  session_.current = session;
  const calm = useCallback(() => session_.current.settings.calm || reduced.matches, []);
  const sound = useCallback((name: Sound) => {
    const { settings } = session_.current;
    playSound(name, settings.sound);
    if (settings.buzz) buzz(name);
  }, []);

  const hush = useRef(0);
  const say = useCallback((text: string) => {
    setToast(text);
    clearTimeout(hush.current);
    // Süre yazı ekrana çizilince başlıyor: ağır açılışta oyuncu onu hiç görmüyordu.
    requestAnimationFrame(() => {
      clearTimeout(hush.current);
      hush.current = window.setTimeout(() => setToast(''), 1400 + text.length * 45);
    });
  }, []);
  const float = useCallback((tile: number, text: string) => {
    if (!stage || !layer.current) return;
    const [x, y] = stage.at(tile, 0.9);
    const el = document.createElement('b');
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    layer.current.append(el);
    setTimeout(() => el.remove(), 1500);
  }, [stage]);

  // ---------------------------------------------------------------- sahne
  // Önce yükleme ekranı bir kez çiziliyor: resimler hazırlanırken ekran boş kalmıyor. Eski Android WebView'ü (113)
  // de ilk çiziminden önce kurulan sahneyi hiç göstermiyordu.
  useLayoutEffect(() => {
    const el = canvas.current!;
    let made: Stage | null = null;
    const lost = (event: Event): void => {
      event.preventDefault();
      setBroken('lost');
    };
    const back = (event: Event): void => {
      setBroken(null);
      if (made) return;
      // Yarım kalan çizicinin dinleyicisi (three.js) burada hata veriyor.
      event.stopImmediatePropagation();
      setRound((n) => n + 1);
    };
    const open = (): void => {
      // Çizicinin kendi dinleyicilerinden önce.
      el.addEventListener('webglcontextlost', lost);
      el.addEventListener('webglcontextrestored', back);
      let faces = new Map<string, string>();
      try {
        made = createStage(el, calm);
        faces = made.portraits();
      } catch {
        made = null;
      }
      // Bağlam kurulum sürerken koptu (ekran kartının süreci yeniden başlıyor): cihaz çizebiliyor, gelince baştan.
      const cut = el.getContext('webgl2')?.isContextLost() ?? false;
      if (cut) {
        made?.dispose();
        made = null;
      }
      if (!made) return setBroken(cut ? 'lost' : 'none');
      setFaces(faces);
      // GEÇİCİ yoklama (PR #164)
      const probe = Number(localStorage.getItem('yoklama') ?? 0);
      const ready = made;
      if (probe === 1) requestAnimationFrame(() => requestAnimationFrame(() => setStage(ready)));
      else setStage(made);
      if (probe === 2) setTimeout(() => (document.body.style.outline = '1px solid #8fd0ff'), 600);
      // Tarayıcı testi kare sayısını ve çizim yükünü buradan okuyor (tools/lite2-web-e2e.mjs).
      Object.assign(el, { stats: made.stats });
    };
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(open)));
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('webglcontextlost', lost);
      el.removeEventListener('webglcontextrestored', back);
      made?.dispose();
    };
  }, [calm, round]);

  // Kayıt gösterisiz değişti (açılış, yeni şehir, öbür sekme): sahne baştan kuruluyor.
  useLayoutEffect(() => {
    if (!stage || drawn.current === game) return;
    const again = drawn.current !== null;
    drawn.current = game;
    setView(game);
    setPick(NOTHING);
    setSpecial(null);
    setPassed(false);
    setBusy(false);
    setNight(null);
    const out = seat.current === 'run' && session.seat === 'holding';
    seat.current = session.seat;
    setDoor(out ? 'league' : null);
    setOffice(out && !!game);
    // Bu değişikliğin nedenini anlatan yazı kalıyor, eski şehrinki siliniyor.
    if (again) setToast((was) => (was === tr.otherTab ? was : ''));
    if (!game) return;
    setCash({ value: game.cash, ms: 0 });
    const mine = ++epoch.current;
    const build = (): void => {
      if (epoch.current !== mine) return;
      stage.city(game);
      void stage.light(lightOf(game), 0);
      stage.roads(links(game));
    };
    build();
    // Yarıda kalan bir gösteri eski şehirden parçalar bırakmış olabilir: o bitince bir kez daha.
    if (playing.current) shows.current = shows.current.then(build);
  }, [stage, game, session]);

  // Tahta, üst çubuk ile panelin arasına oturuyor. En yüksek panelin yeri ayrılı kalıyor: kart seçince şehir zıplamasın.
  const reserve = useRef(0);
  const fit = useCallback(() => {
    if (!stage) return;
    const [w, h] = [innerWidth, innerHeight];
    const top = header.current?.getBoundingClientRect().bottom ?? 0;
    const root = document.documentElement;
    root.style.setProperty('--under', `${Math.round(top)}px`);
    // İlk panel küçükse de elin yeri baştan ayrılıyor (17,4 rem; kısa ekranda 12).
    reserve.current ||= Number.parseFloat(getComputedStyle(root).fontSize) * (h < 760 ? 12 : 17.4);
    const box = dock.current?.getBoundingClientRect();
    if (beside.matches) return stage.layout({ top, left: 0, bottom: 6, right: box ? w - box.left : 0 });
    reserve.current = Math.min(h * 0.46, Math.max(reserve.current, box ? h - box.top : 0));
    stage.layout({ top, left: 0, right: 0, bottom: reserve.current });
  }, [stage]);
  useLayoutEffect(() => {
    const resize = (): void => {
      reserve.current = 0;
      fit();
    };
    fit();
    const watch = new ResizeObserver(fit);
    for (const el of [header.current, dock.current]) if (el) watch.observe(el);
    addEventListener('resize', resize);
    return () => {
      watch.disconnect();
      removeEventListener('resize', resize);
    };
  }, [fit, view === null]);

  // ---------------------------------------------------------------- işaretler
  const paused = busy || !view || menu;
  const taught = useMemo(() => (view && !busy ? lesson(view) : null), [view, busy, settings.lang]);
  const list = useMemo(() => (view && !busy ? marksOf(view, pick) : []), [view, pick, busy]);
  useLayoutEffect(() => {
    if (!stage || !view) return;
    stage.marks(list, pick.tile === null && pick.info === null ? (taught?.tiles ?? []) : []);
    const ghost = ghostOf(view, pick);
    stage.ghost(ghost?.card ?? null, ghost?.level ?? 1, ghost?.tile ?? null);
  }, [stage, view, pick, list, taught]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.text = String(settings.text);
    root.dataset.calm = String(calm());
    root.dataset.palette = settings.palette ? '1' : '0';
    stage?.palette(settings.palette);
  }, [settings, calm, stage]);
  useEffect(() => {
    document.documentElement.dataset.light = view ? lightOf(view) : 'morning';
  }, [view]);

  useEffect(() => {
    if (trouble && stage) say(tr.trouble[trouble]);
  }, [trouble, say, stage]);

  // ---------------------------------------------------------------- hamle
  const host = useMemo<Host>(() => ({ say, float, sound, count: (ms) => setCash({ value: drawn.current?.cash ?? 0, ms: calm() ? 0 : ms }) }), [say, float, sound, calm]);
  const refuse = useCallback((reason: string) => {
    sound('refuse');
    say(reason === 'stale' ? tr.otherTab : reason === 'day' ? tr.league.lost.day : reason in tr.say.refused ? tr.say.refused[reason as Refusal] : tr.say.refused.tile);
  }, [say, sound]);

  const act = useCallback((move: Move) => {
    if (!stage || busy) return;
    const out = session.play(move);
    setPick(NOTHING);
    setSpecial(null);
    if (!out.ok) {
      if (out.reason === 'day' && league) league.sync.expire();
      else if (out.reason === 'day') session.dropRun();
      return refuse(out.reason);
    }
    const { before, after } = out;
    drawn.current = after;
    const long = move[0] === 'next' || move[0] === 'sleep';
    if (long) setBusy(true);
    else {
      setView(after);
      setCash({ value: after.cash, ms: calm() ? 0 : 500 });
      // Kurmanın, satışın ve uzmanlığın sesi gösterinin içinde.
      if (move[0] !== 'place' && move[0] !== 'deal' && move[0] !== 'spec') sound(move[0] === 'sell' ? 'coin' : 'tap');
    }
    if (move[0] === 'sell') {
      say(`${tr.sell}: ${signed(after.cash - before.cash)}`);
      float(move[1], signed(after.cash - before.cash));
    }
    if (move[0] === 'sleep') {
      sound('night');
      const list = cues(before, move, after);
      const gain = after.cash - before.cash;
      const rival = list.find((cue) => cue.t === 'rival');
      setNight({ gain, rival: rival ? rivalLine(rival, tr.rival[after.city.rival].name) : null });
    }
    const mine = epoch.current;
    playing.current += 1;
    shows.current = shows.current
      .then(() => (epoch.current === mine ? show(stage, before, move, after, host) : undefined))
      .then(() => {
        playing.current -= 1;
        if (epoch.current !== mine) return;
        // Üçüncü seviye önce tahtada görülüyor, sonra soruluyor; oyuncu bu arada oynadıysa sormuyor, seçim binanın bilgisinde.
        if (move[0] === 'place' && drawn.current === after && specReady(after, move[2])) setSpecial(move[2]);
        if (!long) return;
        setView(after);
        setCash((was) => (was.value === after.cash ? was : { value: after.cash, ms: 0 }));
        setBusy(false);
      });
  }, [stage, busy, session, league, refuse, host, calm, sound, say, float]);

  const onTile = useCallback((i: number | null) => {
    if (!view || paused) return;
    const { pick: next, move, refused } = tapTile(view, pick, i);
    if (move) return act(move);
    if (refused) refuse(refused);
    else if (i !== null) sound('tap');
    setPick(next);
  }, [view, paused, pick, act, refuse, sound]);

  // ---------------------------------------------------------------- parmak
  const press = useRef<{ x: number; y: number; id: number; turned: boolean } | null>(null);
  const onDown = (e: ReactPointer): void => {
    if (!e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, y: e.clientY, id: e.pointerId, turned: false };
    stage?.wake();
  };
  const onMove = (e: ReactPointer): void => {
    const at = press.current;
    if (!at || at.id !== e.pointerId || !stage) return;
    const dx = e.clientX - at.x;
    if (!at.turned && Math.hypot(dx, e.clientY - at.y) < 10) return;
    stage.turn(dx);
    press.current = { ...at, x: e.clientX, turned: true };
  };
  const onUp = (e: ReactPointer): void => {
    const at = press.current;
    // İkinci parmak kalkınca dokunuş sayılmıyor.
    if (!at || at.id !== e.pointerId) return;
    press.current = null;
    if (at.turned || !stage) return;
    if (busy || !view) return stage.hurry();
    onTile(stage.pick(e.clientX, e.clientY, (i) => solid(view, pick, i)));
  };

  const dragged = useRef(false);
  const onCard = (card: number): void => {
    if (dragged.current || !view || paused) return void (dragged.current = false);
    sound('tap');
    setPick(tapCard(view, pick, card));
  };
  /** Kartı tutup arsaya bırakmak: parmağın üstünde farkı ve fiyatı görünüyor. */
  const onGrab = (e: ReactPointer, card: number): void => {
    dragged.current = false;
    if (!view || paused || !stage || !e.isPrimary || e.button) return;
    const el = e.currentTarget as HTMLElement;
    const lift = e.pointerType === 'mouse' ? 0 : LIFT;
    const [x0, y0] = [e.clientX, e.clientY];
    const c = view.hand[card]!;
    let tile: number | null = null;
    /** Parmağın altındaki, kartın kurulamadığı arsa. */
    let missed: number | null = null;
    const move = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return;
      if (!dragged.current) {
        if (y0 - ev.clientY < 12 && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 22) return;
        dragged.current = true;
        el.setPointerCapture(ev.pointerId);
      }
      const over = stage.pick(ev.clientX, ev.clientY - lift, (i) => solid(view, { ...NOTHING, card }, i));
      const under = document.elementFromPoint(ev.clientX, ev.clientY - lift) === canvas.current ? over : null;
      const lot = under !== null && canPlace(view, c.k, under) ? under : null;
      missed = lot === null ? under : null;
      if (lot !== tile) stage.wake();
      tile = lot;
      setPick((was) => (was.card === card && was.tile === lot ? was : { ...NOTHING, card, tile: lot }));
      const seen = lot === null ? null : preview(view, card, lot);
      setDrag({ x: ev.clientX, y: ev.clientY - lift, text: seen ? `${tr.perHourGain(seen.delta)} · ${money(seen.cost)}` : tr.building[c.k].name, bad: !!seen && (seen.cost > view.cash || seen.delta < 0) });
    };
    const end = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      setDrag(null);
      if (!dragged.current) return;
      // Bırakma da bir tıklama üretebiliyor; onu yutuyor.
      setTimeout(() => (dragged.current = false), 60);
      if (ev.type === 'pointerup' && tile !== null) {
        if (cardPrice(view, c.k, own(view.tiles[tile])?.l ?? 0) > view.cash) return refuse('cash');
        act(['place', card, tile]);
      } else {
        setPick({ ...NOTHING, card });
        if (ev.type === 'pointerup' && missed !== null) refuse(whyNot(view, c.k, missed));
      }
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || menu) return;
      if (pick !== NOTHING) e.preventDefault();
      setPick(NOTHING);
    };
    addEventListener('keydown', key);
    addEventListener('pointerdown', unlock, { capture: true });
    addEventListener('keydown', unlock, { capture: true });
    return () => {
      removeEventListener('keydown', key);
      removeEventListener('pointerdown', unlock, { capture: true });
      removeEventListener('keydown', unlock, { capture: true });
    };
  }, [menu, pick]);

  // ---------------------------------------------------------------- yeni panelin sakin anı (quiet.ts)
  const [quiet] = useState(() => new Quiet());
  const loud = useRef(0);
  /** Süre boyunca `data-quiet`: tarayıcı testi de onu bekliyor. */
  const hold = useCallback(() => {
    document.documentElement.dataset.quiet = '1';
    clearTimeout(loud.current);
    loud.current = window.setTimeout(() => delete document.documentElement.dataset.quiet, quiet.left);
  }, [quiet]);
  /** Düğme yerinde "Emin misin?" oldu: çift dokunuşun ikincisi yanıt sayılmıyor. */
  const asked = (): void => {
    quiet.open('panel');
    hold();
  };
  useEffect(() => {
    const inside = (e: Event): boolean => e.target instanceof Element && !!e.target.closest('.dock, .veil');
    const down = (e: PointerEvent): void => {
      if (!inside(e) || quiet.down(e.timeStamp)) return;
      e.stopPropagation();
      hold();
    };
    const click = (e: MouseEvent): void => {
      if (!inside(e) || quiet.click(e.detail, e.timeStamp)) return;
      e.stopPropagation();
      e.preventDefault();
    };
    addEventListener('pointerdown', down, { capture: true });
    addEventListener('click', click, { capture: true });
    return () => {
      removeEventListener('pointerdown', down, { capture: true });
      removeEventListener('click', click, { capture: true });
    };
  }, [quiet, hold]);

  // ---------------------------------------------------------------- çizim
  const ready = !!stage && !busy;
  const asking = view && askSpec(view, special, passed);
  const stale = (): void => refuse('stale');
  const { holding } = session;
  const hires = game ? [] : session.hires();
  /** Dönüş olayı holdingin; haftanın şehrindeyken bekliyor. */
  const event = session.seat === 'holding' && holding.event;
  const desk = (inCity: boolean): ReactNode => (
    <HoldingPage session={session} bell={bell} faces={faces} inCity={inCity} league={league} door={door} onClose={() => (setOffice(false), setDoor(null))} onMenu={() => setMenu(true)} onNew={asked} sound={sound} say={say} onStale={stale} />
  );
  const page =
    !ready || (!view && game) ? null
    : moved ? <Moved old={moved} first={!session.sold.length} onClose={() => setMoved(null)} />
    : bring && league ? <league.Bring sync={league.sync} session={session} say={say} onAsk={asked} onClose={() => setBring(false)} />
    : event ? <Back key={holding.events} h={holding} amount={session.pending().amount} onPick={(n) => (session.answer(n) ? sound(n ? 'news' : 'coin') : stale())} />
    : !view ? (hires.length ? <Hire key={holding.masters.length} h={holding} list={hires} onPick={(id) => (session.hire(id) ? (sound('grow'), say(tr.hired(tr.master[id].name))) : stale())} /> : desk(false))
    : office ? desk(true)
    : view.phase === 'paper' ? <Paper key={view.day} g={view} night={view.day > 1 ? night : null} play={act} />
    : asking !== null ? <Special key={`${view.day} ${asking}`} g={view} tile={asking} play={act} onClose={() => (view.phase === 'night' ? setPassed(true) : setSpecial(null))} />
    : view.phase === 'night' ? <Evening key={view.day} g={view} play={act} />
    : view.phase !== 'end' ? null
    : session.seat === 'holding' ? <Sale g={view} onNext={() => session.leave()} />
    : league && <league.Sale sync={league.sync} session={session} sound={sound} onLeave={() => session.sit('holding')} />;
  // Kart ya da arsa seçiliyken panel oyuncunun kendi dokunuşuyla açıldı: beklemiyor. Seçim kalkınca yerine zamanı ilerleten düğmeler geliyor.
  const idle = pick.card === null && pick.info === null && pick.moving === null;
  const between = moved ? 'karşılama' : bring ? 'getir' : event ? `olay ${holding.events}` : office ? 'holding' : `${session.no} ${holding.masters.length}`;
  const fresh = menu ? 'menu' : page ? `sayfa ${view && !moved && !bring && !event && !office ? `${view.day} ${view.phase} ${asking ?? ''}` : between}` : ready && idle && view ? `panel ${view.day} ${view.part} ${view.phase} ${view.deals}` : '';
  useLayoutEffect(() => {
    if (!fresh) return;
    const open = (): void => {
      quiet.open(fresh.startsWith('panel') ? 'panel' : 'sheet');
      hold();
    };
    open();
    // Süre panel ekrana çizilince başlıyor: ağır karede oyuncu onu geç görüyor.
    const frame = requestAnimationFrame(open);
    return () => cancelAnimationFrame(frame);
  }, [fresh, quiet, hold]);
  return (
    <>
      <canvas key={round} ref={canvas} className="scene" style={!view && localStorage.getItem('yoklama') === '3' ? { visibility: 'hidden' } : undefined} aria-hidden="true" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={(e) => e.pointerId === press.current?.id && (press.current = null)} />
      <div ref={layer} className="floats" aria-hidden="true" />
      {view && (
        <div className="play" inert={!!page || menu} data-busy={busy || undefined}>
          <Header ref={header} g={view} cash={cash.value} ms={cash.ms} onMenu={() => setMenu(true)} />
          {stage && <Board g={view} stage={stage} marks={list} onTile={onTile} />}
          <div ref={dock} className="dock">
            {taught && !page && <Lesson key={taught.id} text={taught.text} onAsk={asked} onSkip={taught.id === 'pickCard' ? () => session.skip() : undefined} />}
            {!busy && <Panel g={view} pick={pick} faces={faces} setPick={setPick} play={act} onCard={onCard} onGrab={onGrab} onSpec={setSpecial} />}
          </div>
        </div>
      )}
      {page && <div inert={menu}>{page}</div>}
      {menu && <Menu session={session} bell={bell} help={help} onClose={() => setMenu(false)} onSet={(patch) => session.set(patch)} onAsk={asked} onHolding={() => setOffice(true)} onBring={league ? () => setBring(true) : undefined} />}
      {drag && <div className={drag.bad ? 'drag bad' : 'drag'} style={{ transform: `translate(${drag.x}px, ${drag.y}px) translate(-50%, -230%)` }}>{drag.text}</div>}
      <div className={toast ? 'toast on' : 'toast'} role="status">{toast}</div>
      {!stage && <div className="splash"><h1>{tr.title}</h1><p>{broken === 'none' ? tr.noScene : tr.loading}</p></div>}
      {stage && broken === 'lost' && <div className="splash thin"><p>{tr.lostScene}</p></div>}
    </>
  );
}
