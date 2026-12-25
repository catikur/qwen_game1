/**
 * Oturum: oyuncunun kaydı, holdingi ve sıradaki şehir. Şehrin kaydı kurulum ve
 * hamlelerden oluşuyor (docs/LITE-2-TASARIMI.md §6); oyunun durumu açılışta
 * baştan oynatılıyor. Ekranı ve tarayıcıyı bilmiyor: disk ve saat dışarıdan geliyor.
 */
import {
  FIRST_CITY,
  answer,
  apply,
  collect,
  comeBack,
  hire,
  hires,
  newGame,
  newHolding,
  nextCities,
  openUp,
  pending,
  readHolding,
  replay,
  saleCapital,
  sellCity,
  startCity,
  touch,
  validSetup,
  type Game,
  type Holding,
  type MasterId,
  type Move,
  type OpeningId,
  type Refusal,
  type Setup,
  type Sold,
} from '@capital/lite2-model';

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
}
/**
 * Kaydın sürümü. Eski sürüm, tanımadığı bir destenin kaydını bozuk sanıp
 * üstüne yazar; sürümü kendisininkinden büyükse dokunmuyor. Deste, haber, usta
 * ya da kural eklenen her turda bir artıyor. 1: Tur 123, dört aile. 2: Tur 124,
 * sekiz aile. 3: Tur 125, içeriğin ikinci baskısı. 4: Tur 126, holding.
 */
const VERSION = 4;
interface Save {
  v: typeof VERSION;
  /** Oyuncunun kendi tohumu: şehir ve usta adayları, dönüş olayları bundan. */
  root: number;
  /** null: sıradaki şehir seçiliyor. */
  setup: Setup | null;
  moves: Move[];
  holding: Holding;
  settings: Settings;
}
/** Kayıt neden tutulamıyor: tarayıcı yazmıyor ya da diskteki kayıt daha yeni bir sürümün. */
export type Trouble = 'disk' | 'newer';
export type Played = { ok: true; before: Game; after: Game } | { ok: false; reason: Refusal | 'stale' };

const DEFAULTS: Settings = { sound: 2, text: 0, calm: false, buzz: true };

const int = (x: unknown, min: number, max: number): x is number => Number.isInteger(x) && (x as number) >= min && (x as number) <= max;
const record = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

function readSettings(x: unknown): Settings {
  const { sound, text, calm, buzz } = record(x);
  return {
    sound: int(sound, 0, 3) ? (sound as Settings['sound']) : DEFAULTS.sound,
    text: int(text, 0, 2) ? (text as Settings['text']) : DEFAULTS.text,
    calm: calm === true,
    buzz: buzz !== false,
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
  return {
    newer,
    save: {
      v: VERSION,
      root: int(found.root, 0, 0xffffffff) ? found.root : root(),
      setup: whole ? (found.setup as Setup | null) : holding.cities.length ? null : FIRST_CITY,
      moves: whole && Array.isArray(found.moves) ? (found.moves as Move[]) : [],
      holding,
      settings: readSettings(found.settings),
    },
  };
}

export class Session {
  #save: Save;
  #game: Game | null = null;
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

  get game(): Game | null {
    return this.#game;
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
    const before = this.#game;
    if (!before) return { ok: false, reason: 'phase' };
    const out = apply(before, move);
    if (!out.ok) return out;
    this.#game = out.game;
    this.#save = { ...this.#save, moves: [...this.#save.moves, move] };
    if (out.game.phase === 'end') this.#save.holding = sellCity(this.holding, out.game, this.clock());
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
    this.#change(collect(this.holding, this.clock()));
    return this.holding.capital - capital;
  }

  openUp(id: OpeningId): boolean {
    return !this.#stale() && this.#change(openUp(this.holding, id));
  }

  /** Son satışın usta adayları; seçilecek usta yoksa boş. */
  hires(): MasterId[] {
    return hires(this.holding, this.#save.root);
  }

  hire(id: MasterId): boolean {
    return !this.#stale() && this.#change(hire(this.holding, this.#save.root, id));
  }

  /** Dönüş olayının seçimi: 0 sermaye, 1 sıradaki şehre yardım. Birikeni de alıyor: dönüş tek dokunuş. */
  answer(n: 0 | 1): boolean {
    return !this.#stale() && this.#change(answer(collect(this.holding, this.clock()), n));
  }

  /** Oyuncu ekrana döndü. */
  back(): void {
    if (!this.#stale()) this.#change(comeBack(this.holding, this.#save.root, this.clock()));
  }

  /** Oyuncu ekrandan ayrılıyor: son görüldüğü an yazılıyor. */
  touch(): void {
    if (!this.#stale()) this.#write();
  }

  /** Satılan şehirden aday seçimine. */
  leave(): void {
    if (!this.#stale() && this.#game?.phase === 'end') this.#begin(null);
  }

  /** İlk şehrin öğretmesini geçmek. */
  skip(): void {
    if (!this.#stale() && this.#game?.city.kind === 'first' && this.#game.phase !== 'end') this.#begin(null);
  }

  /** Aynı şehir baştan; satılmış şehir geri alınmıyor. */
  restart(): void {
    if (!this.#stale() && this.#save.setup && this.#game?.phase !== 'end') this.#begin(this.#save.setup);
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

  #change(holding: Holding | null): boolean {
    if (!holding) return false;
    this.#save = { ...this.#save, holding };
    this.#write();
    return true;
  }

  #begin(setup: Setup | null): void {
    this.#save = { ...this.#save, setup, moves: [] };
    this.#game = setup && newGame(setup);
    this.#write();
  }

  #load(): Save {
    this.#seen = this.disk.read();
    const now = this.clock();
    const { save, newer } = parse(this.#seen, this.root, now);
    save.holding = comeBack(save.holding, save.root, now);
    if (newer) this.#trouble = 'newer';
    else if (this.#trouble === 'newer') this.#trouble = null;
    const was = this.#save;
    if (this.#game && was && JSON.stringify([was.setup, was.moves]) === JSON.stringify([save.setup, save.moves])) return save;
    this.#game = null;
    if (!save.setup) return save;
    // Kural değişmiş ya da kayıt bozulmuş olabilir: tutan hamleler korunuyor.
    const back = replay(save.setup, save.moves);
    this.#game = back.game;
    if (back.ok) return save;
    return { ...save, moves: back.reason === 'long' ? [] : save.moves.slice(0, back.at) };
  }

  #stale(): boolean {
    if (this.disk.read() === this.#seen) return false;
    this.reload();
    return true;
  }

  #write(): void {
    // Açık kalmış eski sekme ya da önbellekteki eski sürüm, yeninin kaydını ezmiyor.
    this.#save.holding = touch(this.holding, this.clock());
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
