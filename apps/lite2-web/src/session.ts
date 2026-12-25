/**
 * Oturum: oyuncunun kaydı ve sıradaki şehir. Kayıt kurulum ve hamlelerden
 * oluşuyor (docs/LITE-2-TASARIMI.md §6); oyunun durumu açılışta baştan
 * oynatılıyor. Ekranı ve tarayıcıyı bilmiyor: disk dışarıdan geliyor.
 */
import {
  CITY_NAMES,
  FAMILY_IDS,
  FIRST_CITY,
  SPECIAL_IDS,
  apply,
  cityOffers,
  newGame,
  replay,
  result,
  stream,
  validSetup,
  type City,
  type Game,
  type Move,
  type Pool,
  type Refusal,
  type Setup,
} from '@capital/lite2-model';

export interface Disk {
  read(): string | null;
  /** Yazılamadıysa false: oyun bellekte sürüyor. */
  write(text: string): boolean;
}
export interface Sold {
  no: number;
  /** Şehir adının sırası. */
  name: number;
  value: number;
  rival: number;
  stars: 1 | 2 | 3;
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
 * sekiz aile. 3: Tur 125, içeriğin ikinci baskısı.
 */
const VERSION = 3;
/** Yeni açılan şehirlerin içeriği; başlanmış olanlar kendi kurulumundaki baskıyla sürüyor. */
const EDITION = 2;
interface Save {
  v: typeof VERSION;
  /** Oyuncunun kendi tohumu: şehir adayları bundan. */
  root: number;
  /** null: sıradaki şehir seçiliyor. */
  setup: Setup | null;
  moves: Move[];
  sold: Sold[];
  settings: Settings;
}
/** Kayıt neden tutulamıyor: tarayıcı yazmıyor ya da diskteki kayıt daha yeni bir sürümün. */
export type Trouble = 'disk' | 'newer';
export type Played = { ok: true; before: Game; after: Game } | { ok: false; reason: Refusal | 'stale' };

const DEFAULTS: Settings = { sound: 2, text: 0, calm: false, buzz: true };
/** İlk şehri atlayanın destesi; ilk satıştan sonra hepsi açık. Açılımlar sermayeyle Tur 126'da. */
const START_POOL: Pool = { families: ['bread', 'coffee', 'fashion'], specials: ['house', 'park', 'turbine'] };
const FULL_POOL: Pool = { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] };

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

function readSold(x: unknown): Sold[] {
  if (!Array.isArray(x)) return [];
  return x.filter((s): s is Sold => {
    const { no, name, value, rival, stars } = record(s);
    return int(no, 1, 1e6) && int(name, 0, CITY_NAMES - 1) && Number.isFinite(value) && Number.isFinite(rival) && int(stars, 1, 3);
  });
}

/** Bozuk olan parça yerine yenisi geliyor, sağlam kalanlar (satışlar, ayarlar) duruyor. `newer`: kayıt bu sürümden yeni. */
function parse(text: string | null, root: () => number): { save: Save; newer: boolean } {
  let found: Record<string, unknown> = {};
  try {
    found = record(JSON.parse(text ?? 'null'));
  } catch {
    /* okunamıyor: baştan */
  }
  const newer = typeof found.v === 'number' && found.v > VERSION;
  if (!int(found.v, 1, VERSION)) found = {};
  const sold = readSold(found.sold);
  const whole = found.setup === null || validSetup(found.setup);
  return {
    newer,
    save: {
      v: VERSION,
      root: int(found.root, 0, 0xffffffff) ? found.root : root(),
      setup: whole ? (found.setup as Setup | null) : sold.length ? null : FIRST_CITY,
      moves: whole && Array.isArray(found.moves) ? (found.moves as Move[]) : [],
      sold,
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
  ) {
    this.#save = this.#load();
  }

  get game(): Game | null {
    return this.#game;
  }
  get sold(): readonly Sold[] {
    return this.#save.sold;
  }
  get settings(): Settings {
    return this.#save.settings;
  }
  get trouble(): Trouble | null {
    return this.#trouble;
  }
  /** Oynanan ya da sıradaki şehrin sırası. */
  get no(): number {
    return this.#save.setup?.no ?? this.#save.sold.length + 1;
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
    if (out.game.phase === 'end') this.#record(out.game);
    this.#write();
    return { ok: true, before, after: out.game };
  }

  /** Sıradaki şehrin üç adayı: oyuncuya ve sıraya bağlı, yenilemeyle değişmiyor. */
  offers(): City[] {
    const seed = stream(this.#save.root, 'offers', this.no).int(0x7fffffff);
    return cityOffers(seed, this.#pool(), 1, EDITION);
  }

  open(city: City): void {
    if (this.#stale() || this.#game) return;
    this.#begin({ kind: 'town', seed: city.seed, no: this.no, pool: this.#pool(), masters: [], rules: 1, fixedHands: false, edition: EDITION });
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

  #pool(): Pool {
    return this.#save.sold.length ? FULL_POOL : START_POOL;
  }

  #begin(setup: Setup | null): void {
    this.#save = { ...this.#save, setup, moves: [] };
    this.#game = setup && newGame(setup);
    this.#write();
  }

  #record(game: Game): void {
    const { value, rival, stars } = result(game);
    this.#save.sold = [...this.#save.sold, { no: game.setup.no, name: game.city.name, value: Math.round(value), rival: Math.round(rival), stars }];
  }

  #load(): Save {
    this.#seen = this.disk.read();
    const { save, newer } = parse(this.#seen, this.root);
    if (newer) this.#trouble = 'newer';
    else if (this.#trouble === 'newer') this.#trouble = null;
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
