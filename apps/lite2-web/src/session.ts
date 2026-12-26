/**
 * Oturum: oyuncunun kaydı, holdingi ve sıradaki şehir. Şehrin kaydı kurulum ve
 * hamlelerden oluşuyor (docs/LITE-2-TASARIMI.md §6); oyunun durumu açılışta
 * baştan oynatılıyor. Ekranı ve tarayıcıyı bilmiyor: disk ve saat dışarıdan geliyor.
 */
import {
  FIRST_CITY,
  answer,
  apply,
  applyOps,
  buyHelp,
  collect,
  comeBack,
  hire,
  hires,
  inherit,
  newGame,
  newHolding,
  nextCities,
  openUp,
  pending,
  readHolding,
  replay,
  saleCapital,
  sellCity,
  shiftHolding,
  startCity,
  touch,
  validMove,
  validSetup,
  weekCity,
  type Game,
  type HelpId,
  type Holding,
  type HoldingOp,
  type MasterId,
  type Move,
  type OpeningId,
  type Refusal,
  type Setup,
  type Sold,
} from '@capital/lite2-model';
import { LANGS, type Lang } from './text/format';
import { batchId, fitting, readLink, readRun, type Link, type Run } from './link';

export interface Disk {
  read(): string | null;
  /** Yazılamadıysa false: oyun bellekte sürüyor. */
  write(text: string): boolean;
}
export interface Settings {
  /** 0 kapalı, 3 yüksek. */
  sound: 0 | 1 | 2 | 3;
  text: 0 | 1 | 2;
  /** Hareketi azalt (cihazın ayarı ayrıca geçerli). */
  calm: boolean;
  /** Titreşim; yalnız titreyebilen cihazın menüsünde. */
  buzz: boolean;
  /** Renk körlüğüne uygun renkler. */
  palette: boolean;
  /** Bildirimler; yalnız telefon paketinde. null: daha sorulmadı. */
  notices: boolean | null;
  /** null: cihazın dili. */
  lang: Lang | null;
}
/**
 * Kaydın sürümü. Eski sürüm, tanımadığı bir destenin kaydını bozuk sanıp
 * üstüne yazar; sürümü kendisininkinden büyükse dokunmuyor. Deste, haber, usta
 * ya da kural eklenen her turda bir artıyor. 1: Tur 123, dört aile. 2: Tur 124,
 * sekiz aile. 3: Tur 125, içeriğin ikinci baskısı. 4: Tur 126, holding.
 * 5: Tur 128, sunucuya giden günlük ve haftanın hakkı. 6: Tur 130, eski oyundan
 * gelen holding.
 */
const VERSION = 6;
interface Save {
  v: typeof VERSION;
  /** Kaçıncı yazış. Saatten bağımsız: telefonun iki kopyasından hangisi ileride (keep.ts). */
  step: number;
  /** Oyuncunun kendi tohumu: şehir ve usta adayları, dönüş olayları bundan. */
  root: number;
  /** null: sıradaki şehir seçiliyor. */
  setup: Setup | null;
  moves: Move[];
  holding: Holding;
  /** Hesabın günlüğü; hesap yoksa null. */
  link: Link | null;
  /** Haftanın şehrindeki son hak. */
  run: Run | null;
  /** Ekranda hangi şehir: holdingin sıradakisi ya da haftanınki. */
  seat: Seat;
  settings: Settings;
}
export type Seat = 'holding' | 'run';
/** Holdingin yarım şehri, sunucuya giden biçimiyle. */
export interface Draft {
  setup: Setup;
  moves: Move[];
}
export interface Outbox {
  batch: string;
  ops: HoldingOp[];
  /** null: yarım şehir yok. Alan yoksa bu cihazda değişmedi, sunucunun yarım şehri yanıtta. */
  draft?: Draft | null;
  /** Yarım şehrin burada değiştiği an ve bu cihazın sunucudan bildiği son an: hangisinin yeni olduğu bunlardan. */
  draftAt?: number;
  draftBase?: number;
  /** Şehrin holdingi: sunucu, bıraktığı holdingin şehrini almıyor. */
  draftRoot?: number;
  start?: { holding: Holding; root: number };
}
/** Sunucunun yanıtından oturuma gerekenler; anlar sunucunun saatiyle. */
export interface Reply {
  now: number;
  state: Holding;
  root: number;
  /** Gönderilen yarım şehir alınmadıysa ya da gönderilmediyse sunucununki. */
  draft?: Draft | null;
  draftAt: number;
}
/** Kayıt neden tutulamıyor: tarayıcı yazmıyor ya da diskteki kayıt daha yeni bir sürümün. */
export type Trouble = 'disk' | 'newer';
/** `day`: haftanın hakkının günü bitti. */
export type Played = { ok: true; before: Game; after: Game } | { ok: false; reason: Refusal | 'stale' | 'day' };

const DEFAULTS: Settings = { sound: 2, text: 0, calm: false, buzz: true, palette: false, notices: null, lang: null };

const int = (x: unknown, min: number, max: number): x is number => Number.isInteger(x) && (x as number) >= min && (x as number) <= max;
const record = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

function readSettings(x: unknown): Settings {
  const { sound, text, calm, buzz, palette, notices, lang } = record(x);
  return {
    sound: int(sound, 0, 3) ? (sound as Settings['sound']) : DEFAULTS.sound,
    text: int(text, 0, 2) ? (text as Settings['text']) : DEFAULTS.text,
    calm: calm === true,
    buzz: buzz !== false,
    palette: palette === true,
    notices: typeof notices === 'boolean' ? notices : null,
    // Ayarı olup dili olmayan kayıt Tur 129'dan önceki: Türkçe oynandı.
    lang: lang === null || !x ? null : LANGS.find((one) => one === lang) ?? 'tr',
  };
}

/**
 * Tur 126'dan önceki kaydın holdingi: satılmış şehirler haritaya kasaba olarak
 * giriyor, satışlarının sermayesi ve ustaları hazır bekliyor.
 */
function fromSales(sold: unknown, now: number): Holding {
  const list = Array.isArray(sold) ? sold.map((city) => ({ ...record(city), size: 'town', look: '' })) : [];
  const { cities } = readHolding({ cities: list }, now);
  return { ...newHolding(now), cities, owed: cities.length, capital: cities.reduce((sum, city) => sum + saleCapital(city.size, city.stars), 0) };
}

/** Bozuk olan parça yerine yenisi geliyor, sağlam kalanlar (satışlar, ayarlar) duruyor. `newer`: kayıt bu sürümden yeni. */
function parse(text: string | null, root: () => number, now: number): { save: Save; newer: boolean } {
  let found: Record<string, unknown> = {};
  try {
    found = record(JSON.parse(text ?? 'null'));
  } catch {
    /* okunamıyor: baştan */
  }
  const newer = typeof found.v === 'number' && found.v > VERSION;
  if (!int(found.v, 1, VERSION)) found = {};
  const holding = int(found.v, 1, 3) ? fromSales(found.sold, now) : readHolding(found.holding, now);
  const whole = found.setup === null || validSetup(found.setup);
  const run = readRun(found.run);
  return {
    newer,
    save: {
      v: VERSION,
      step: int(found.step, 0, Number.MAX_SAFE_INTEGER) ? found.step : 0,
      root: int(found.root, 0, 0xffffffff) ? found.root : root(),
      setup: whole ? (found.setup as Setup | null) : holding.cities.length ? null : FIRST_CITY,
      moves: whole && Array.isArray(found.moves) ? (found.moves as Move[]) : [],
      holding,
      link: readLink(found.link, now),
      run,
      seat: run && found.seat === 'run' ? 'run' : 'holding',
      settings: readSettings(found.settings),
    },
  };
}

export class Session {
  #save: Save;
  /** Holdingin şehri. */
  #game: Game | null = null;
  /** Haftanın şehri. */
  #race: Game | null = null;
  /** Diskte en son gördüğümüz yazı: başka sekme yazdıysa ayrışıyor. */
  #seen: string | null = null;
  #trouble: Trouble | null = null;
  #listeners = new Set<() => void>();
  /** Her değişiklikte artıyor: ekran neyin değiştiğini bununla anlıyor. */
  stamp = 0;

  constructor(
    private readonly disk: Disk,
    private readonly root: () => number,
    private readonly clock: () => number,
  ) {
    this.#save = this.#load();
  }

  /** Ekrandaki şehir. */
  get game(): Game | null {
    return this.seat === 'run' ? this.#race : this.#game;
  }
  get seat(): Seat {
    return this.#save.seat;
  }
  get run(): Run | null {
    return this.#save.run;
  }
  /** Haftanın şehri; ekranda holding olsa da. */
  get race(): Game | null {
    return this.#race;
  }
  get link(): Link | null {
    return this.#save.link;
  }
  /** Sunucunun bilmediği bir şey var. */
  get unsent(): boolean {
    const { link } = this.#save;
    return !!link && (link.ops.length > 0 || !!link.batch || !!link.start || link.city !== null);
  }
  get holding(): Holding {
    return this.#save.holding;
  }
  get sold(): readonly Sold[] {
    return this.#save.holding.cities;
  }
  get settings(): Settings {
    return this.#save.settings;
  }
  /** Oyuncu burada daha bir şey yapmadı: hamle, satış ya da ayar yok. */
  get untouched(): boolean {
    const { moves, holding, settings } = this.#save;
    return !moves.length && !holding.cities.length && JSON.stringify(settings) === JSON.stringify(DEFAULTS);
  }
  get trouble(): Trouble | null {
    return this.#trouble;
  }
  /** Oynanan ya da sıradaki şehrin sırası. */
  get no(): number {
    return this.#save.setup?.no ?? this.sold.length + 1;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.#listeners.add(fn);
    return () => void this.#listeners.delete(fn);
  };

  play(move: Move): Played {
    if (this.#stale()) return { ok: false, reason: 'stale' };
    const before = this.game;
    if (!before) return { ok: false, reason: 'phase' };
    if (this.seat === 'run' && this.clock() >= this.run!.ends) return { ok: false, reason: 'day' };
    const out = apply(before, move);
    if (!out.ok) return out;
    if (this.seat === 'run') {
      this.#race = out.game;
      this.#save = { ...this.#save, run: { ...this.run!, moves: [...this.run!.moves, move] } };
    } else {
      this.#game = out.game;
      const moves = [...this.#save.moves, move];
      this.#save = { ...this.#save, moves };
      this.#moved();
      if (out.game.phase === 'end') {
        const now = this.clock();
        this.#save.holding = sellCity(this.holding, out.game, now);
        this.#log(['sell', now, this.#save.setup!, moves]);
      }
    }
    this.#write();
    return { ok: true, before, after: out.game };
  }

  /** Sıradaki şehrin üç adayı: oyuncuya, sıraya ve açılanlara bağlı, yenilemeyle değişmiyor. */
  offers(): Setup[] {
    return nextCities(this.holding, this.#save.root);
  }

  /** Seçilen adaya ustalarla ve bekleyen yardımla başlıyor. */
  open(setup: Setup, masters: readonly MasterId[] = []): boolean {
    if (this.#stale() || this.#game) return false;
    const start = startCity(this.holding, setup, masters);
    if (!start) return false;
    if (this.holding.help) this.#log(['start', this.clock()]);
    this.#save.holding = start.holding;
    this.#begin(start.setup);
    return true;
  }

  // ---------------------------------------------------------------- holding
  /** Toplanabilecek kâr payı ve sayacın doluluğu, şu an. */
  pending(): { amount: number; full: number } {
    return pending(this.holding, this.clock());
  }

  /** Alınan sermaye. */
  collect(): number {
    if (this.#stale()) return 0;
    const { capital } = this.holding;
    const now = this.clock();
    const next = collect(this.holding, now);
    this.#change(next, next.capital > capital ? ['collect', now] : undefined);
    return this.holding.capital - capital;
  }

  openUp(id: OpeningId): boolean {
    return !this.#stale() && this.#change(openUp(this.holding, id), ['open', this.clock(), id]);
  }

  /** Son satışın usta adayları; seçilecek usta yoksa boş. */
  hires(): MasterId[] {
    return hires(this.holding, this.#save.root);
  }

  hire(id: MasterId): boolean {
    return !this.#stale() && this.#change(hire(this.holding, this.#save.root, id), ['hire', this.clock(), id]);
  }

  /** Açılacak yol kalmayınca sıradaki şehre sermayeyle yardım. */
  buyHelp(id: HelpId): boolean {
    return !this.#stale() && this.#change(buyHelp(this.holding, id), ['help', this.clock(), id]);
  }

  /** Dönüş olayının seçimi: 0 sermaye, 1 sıradaki şehre yardım. Birikeni de alıyor: dönüş tek dokunuş. */
  answer(n: 0 | 1): boolean {
    const now = this.clock();
    return !this.#stale() && this.#change(answer(collect(this.holding, now), n), ['answer', now, n]);
  }

  /** Eski oyundaki holding, yıldızıyla; verdiği sermaye. Bir kez. */
  inherit(stars: number): number {
    const { capital } = this.holding;
    return !this.#stale() && this.#change(inherit(this.holding, stars), ['past', this.clock(), stars]) ? this.holding.capital - capital : 0;
  }

  /** Oyuncu ekrana döndü. */
  back(): void {
    if (this.#stale()) return;
    this.#save = this.#returned(this.#save, this.clock());
    this.#write();
  }

  /** Oyuncu ekrandan ayrılıyor: son görüldüğü an yazılıyor. */
  touch(): void {
    if (!this.#stale()) this.#write();
  }

  /** Satılan şehirden aday seçimine. */
  leave(): void {
    if (!this.#stale() && this.seat === 'holding' && this.#game?.phase === 'end') this.#begin(null, true);
  }

  /** İlk şehrin öğretmesini geçmek. */
  skip(): void {
    if (!this.#stale() && this.seat === 'holding' && this.#game?.city.kind === 'first' && this.#game.phase !== 'end') this.#begin(null);
  }

  /** Aynı şehir baştan; satılmış şehir geri alınmıyor. */
  restart(): void {
    if (!this.#stale() && this.seat === 'holding' && this.#save.setup && this.#game?.phase !== 'end') this.#begin(this.#save.setup);
  }

  // ---------------------------------------------------------------- sunucu
  /**
   * Hesaba bağlandı: günlük bu andan başlıyor. Holding de gidiyor; hesapta daha
   * çok şehirli holding varsa ilk yanıtta o geliyor. `adopt`: oyuncu öbür cihazın
   * kodunu girdi, buradaki holdingi bırakıyor.
   */
  join(id: string, adopt = false): void {
    this.#stale();
    const { holding, root, link } = this.#save;
    if (!adopt && link?.id === id) return;
    this.#save = { ...this.#save, link: { id, ops: [], batch: null, start: adopt ? null : { holding, root }, city: adopt ? null : this.clock(), base: 0 } };
    this.#write(false);
  }

  /** Hesap gitti: holding cihazda kalıyor, günlük ve hak onunla gidiyor. */
  part(): void {
    this.#stale();
    this.#race = null;
    this.#save = { ...this.#save, link: null, run: null, seat: 'holding' };
    this.#write(false);
  }

  /** Sıradaki gönderim. Yanıtı gelene kadar aynı eylemler aynı kimlikle; kayıt tutulamıyorsa null. */
  outbox(): Outbox | null {
    this.#stale();
    const { link, setup, moves } = this.#save;
    if (!link || this.#trouble) return null;
    const old = link.batch;
    if (!old || link.city !== null) {
      const batch = old ? { ...old, city: link.city } : { id: batchId(), count: fitting(link.ops), city: link.city };
      this.#save = { ...this.#save, link: { ...link, batch, city: null } };
      this.#write(false);
    }
    const { root } = this.#save;
    const { batch, ops, start, base } = this.#save.link!;
    const half = this.#game && this.#game.phase !== 'end' ? { setup: setup!, moves } : null;
    return { batch: batch!.id, ops: ops.slice(0, batch!.count), ...(batch!.city !== null ? { draft: half, draftAt: batch!.city, draftBase: base, draftRoot: root } : {}), ...(start ? { start } : {}) };
  }

  /**
   * Yanıt: sunucunun holdingi bu cihazın saatine geliyor, gönderilmemiş eylemler
   * onun üstüne. Yanıtta yarım şehir varsa öteki cihazınki daha yeni; burada bu
   * arada oynanmadıysa o geçerli. Hesabın holdingi başkaysa her durumda o:
   * buradaki şehir bırakılan holdingin.
   */
  settle(batch: string, reply: Reply): void {
    this.#stale();
    const { link } = this.#save;
    // Başka sekme ya da önceki yanıt işlemiş.
    if (link?.batch?.id !== batch) return;
    const now = this.clock();
    const city = reply.root === this.#save.root ? link.city : null;
    const ops = link.ops.slice(link.batch.count);
    const server = shiftHolding(readHolding(reply.state, now), now - reply.now);
    const { holding } = applyOps(server, reply.root, ops, 0, now);
    // Sunucu oyuncuyu yalnız eylemlerinden tanıyor: ayrılık bu cihazda ölçülüyor.
    const seen = Math.max(holding.seen, Math.min(now, this.holding.seen));
    this.#save = { ...this.#save, root: reply.root, holding: { ...holding, seen }, link: { ...link, ops, batch: null, start: null, city, base: reply.draftAt } };
    if (reply.draft !== undefined && city === null && this.#game?.phase !== 'end') this.#take(reply.draft);
    this.#write(false);
  }

  // ---------------------------------------------------------------- haftanın şehri
  /** Sunucunun verdiği hak; aynı günün hakkıysa kaldığı yerden. */
  startRun({ week, day, ends }: Pick<Run, 'week' | 'day' | 'ends'>): void {
    this.#stale();
    if (this.run?.day !== day || this.run.week !== week) {
      this.#race = newGame(weekCity(week));
      this.#save = { ...this.#save, run: { week, day, ends, moves: [], sent: false } };
    }
    this.sit('run');
  }

  /** Ekrana holdingin ya da haftanın şehri. */
  sit(seat: Seat): void {
    this.#stale();
    if (seat === 'run' && !this.run) return;
    this.#save = { ...this.#save, seat };
    this.#write();
  }

  /** Sunucu biten hakkın sonucunu aldı. */
  sentRun(): void {
    this.#stale();
    if (!this.run) return;
    this.#save = { ...this.#save, run: { ...this.run, sent: true } };
    this.#write(false);
  }

  /** Hak bitti ya da yandı. */
  dropRun(): void {
    this.#stale();
    this.#race = null;
    this.#save = { ...this.#save, run: null, seat: 'holding' };
    this.#write();
  }

  set(patch: Partial<Settings>): void {
    this.#stale();
    this.#save = { ...this.#save, settings: { ...this.#save.settings, ...patch } };
    this.#write();
  }

  /** Başka sekme yazdı: onun kaydını al. */
  reload(): void {
    this.#save = this.#load();
    this.#tell();
  }

  #change(holding: Holding | null, op?: HoldingOp): boolean {
    if (!holding) return false;
    this.#save = { ...this.#save, holding };
    if (op) this.#log(op);
    this.#write();
    return true;
  }

  /** Eylem günlüğe; holdingle aynı yazımda diske. Hesap yoksa günlük yok. */
  #log(op: HoldingOp): void {
    const { link } = this.#save;
    if (link) this.#save = { ...this.#save, link: { ...link, ops: [...link.ops, op] } };
  }

  /** Holdingin şehri değişti: sunucudaki yarım şehir eskidi. */
  #moved(): void {
    const { link } = this.#save;
    if (link) this.#save = { ...this.#save, link: { ...link, city: this.clock() } };
  }

  /** Oyuncu burada; ayrılık uzunsa olay geldi ve günlüğe girdi. */
  #returned(save: Save, now: number): Save {
    const holding = comeBack(save.holding, save.root, now);
    const came = holding.event && !save.holding.event;
    return { ...save, holding, link: came && save.link ? { ...save.link, ops: [...save.link.ops, ['back', now]] } : save.link };
  }

  /** Öteki cihazdaki yarım şehir; orada satılmış ya da bırakılmışsa burada da yok. */
  #take(draft: Draft | null): void {
    const { setup, moves } = this.#save;
    if (draft && !(validSetup(draft.setup) && Array.isArray(draft.moves) && draft.moves.every(validMove))) return;
    if (JSON.stringify(draft) === JSON.stringify(this.#game && { setup, moves })) return;
    const back = draft && replay(draft.setup, draft.moves);
    this.#game = back?.game ?? null;
    this.#save = { ...this.#save, setup: draft?.setup ?? null, moves: back ? this.#kept(draft!.moves, back) : [] };
  }

  /** Oynatılan günlüğün tutan hamleleri. */
  #kept(moves: Move[], back: ReturnType<typeof replay>): Move[] {
    return back.ok ? moves : back.reason === 'long' ? [] : moves.slice(0, back.at);
  }

  /** `sold`: satılmış şehirden çıkılıyor; sunucuda zaten yarım değil. */
  #begin(setup: Setup | null, sold = false): void {
    this.#save = { ...this.#save, setup, moves: [] };
    this.#game = setup && newGame(setup);
    if (!sold) this.#moved();
    this.#write();
  }

  #load(): Save {
    this.#seen = this.disk.read();
    const now = this.clock();
    const { save: found, newer } = parse(this.#seen, this.root, now);
    const save = this.#returned(found, now);
    if (newer) this.#trouble = 'newer';
    else if (this.#trouble === 'newer') this.#trouble = null;
    const was = this.#save;
    // Değişmeyen şehir aynı nesne kalıyor: öbür sekmenin yazısı ekranı baştan kurdurmuyor.
    const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
    if (!(this.#race && was && save.run && same([was.run?.week, was.run?.moves], [save.run.week, save.run.moves]))) {
      const back = save.run && replay(weekCity(save.run.week), save.run.moves);
      this.#race = back?.game ?? null;
      if (back) save.run = { ...save.run!, moves: this.#kept(save.run!.moves, back) };
    }
    if (this.#game && was && same([was.setup, was.moves], [save.setup, save.moves])) return save;
    // Kural değişmiş ya da kayıt bozulmuş olabilir: tutan hamleler korunuyor.
    const back = save.setup && replay(save.setup, save.moves);
    this.#game = back?.game ?? null;
    return back ? { ...save, moves: this.#kept(save.moves, back) } : save;
  }

  #stale(): boolean {
    if (this.disk.read() === this.#seen) return false;
    this.reload();
    return true;
  }

  /** `here`: oyuncu burada. Sunucuyla konuşmanın yazdıkları arka planda da oluyor, ayrılığı bitirmiyor. */
  #write(here = true): void {
    const { seen } = this.holding;
    const next = touch(this.holding, this.clock());
    this.#save.holding = here ? next : { ...next, seen: Math.min(seen, next.seen) };
    this.#save.step += 1;
    // Açık kalmış eski sekme ya da önbellekteki eski sürüm, yeninin kaydını ezmiyor.
    if (this.#trouble !== 'newer') {
      const text = JSON.stringify(this.#save);
      const done = this.disk.write(text);
      if (done) this.#seen = text;
      this.#trouble = done ? null : 'disk';
    }
    this.#tell();
  }

  #tell(): void {
    this.stamp += 1;
    for (const fn of [...this.#listeners]) fn();
  }
}
