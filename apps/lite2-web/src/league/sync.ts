/**
 * Oturum ile sunucu arasındaki iş: hesap, holdingin günlüğü, haftanın hakkı,
 * tablolar. İşler sırayla; ağ yokken oyun sürüyor, günlük oturumda bekliyor.
 * Saat, zamanlayıcı ve ağ dışarıdan geliyor (testte gerçek sunucu kodu).
 */
import type { Reply, Session } from '../session';
import { Fail, type Account, type Api } from './api';

export interface Row {
  rank: number;
  name: string;
  score: number;
  me: boolean;
  /** Haftalık grupta: 1 çıkıyor, -1 düşüyor. */
  move?: number;
}
export interface League {
  week: string;
  /** Haftanın ve bugünün sonu, cihazın saatiyle. */
  endsAt: number;
  dayEndsAt: number;
  division: number;
  promote: number;
  demote: number;
  group: Row[];
  /** Haftanın en iyi satışı. */
  best: number | null;
  used: number;
  today: 'free' | 'open' | 'done';
}
export interface PrivateLeague {
  code: string;
  name: string;
  members: Row[];
}
export interface Stars {
  top: { rank: number; name: string; stars: number; me: boolean }[];
  me: { rank: number | null; stars: number };
}
/** Biten hakkın sonucu. */
export interface Result {
  value: number;
  best: number;
  better: boolean;
  prize: number;
  /** Gruptaki yer. */
  rank: number;
}
export interface State {
  busy: boolean;
  trouble: 'offline' | 'client' | 'server' | null;
  league: League | null;
  leagues: PrivateLeague[] | null;
  stars: Stars | null;
  result: Result | null;
  /** Bırakılan hakkın nedeni: sayfa bir kez söylüyor. */
  lost: Lost | null;
}
/** `day` günü bitti · `used` başka cihazda bitirilmiş · `moves` sunucu oynanışı geçerli saymadı · `account` hesap başka cihazda silinmiş. */
export type Lost = 'day' | 'used' | 'moves' | 'account';
export interface Timer {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

/** Holding değişince gönderime kadar: art arda eylemler birlikte gitsin. */
const SOON = 1500;
/** Ulaşılamayınca yeniden deneme aralıkları; sonuncusu yineleniyor. */
const WAITS = [4000, 15_000, 60_000, 300_000];
const EMPTY = { league: null, leagues: null, stars: null, result: null, lost: null };

export class Sync {
  state: State = { busy: false, trouble: null, ...EMPTY };
  #tail: Promise<unknown> = Promise.resolve();
  #jobs = 0;
  #push: Promise<void> | null = null;
  #fails = 0;
  /** Açık sayfanın beklediği tablo gelemedi: bağlanınca gönderimle birlikte. */
  #wanted = false;
  #timer: unknown = null;
  #listeners = new Set<() => void>();
  readonly stop: () => void;

  constructor(
    readonly api: Api,
    private readonly session: Session,
    private readonly clock: () => number,
    private readonly timer: Timer,
  ) {
    const off = session.subscribe(() => this.#notice());
    this.stop = () => {
      off();
      this.#plan(null);
    };
    this.#notice();
  }

  subscribe = (fn: () => void): (() => void) => {
    this.#listeners.add(fn);
    return () => void this.#listeners.delete(fn);
  };

  /** Bekleyen işler bitince. */
  async idle(): Promise<void> {
    while (this.#jobs) await this.#tail;
  }

  /** Günlüğü boşaltıyor, biten hakkı gönderiyor. Hesap ilk satıştan sonra, sessizce. */
  push(): Promise<void> {
    // Sırada bekleyen gönderim yeter: başlayınca o anki günlüğü alıyor.
    this.#push ??= this.#job(async () => {
      this.#push = null;
      this.expire();
      if (!this.#may()) return;
      await this.#sync();
      if (this.#ended) await this.#finish().catch(refusal);
      if (this.#wanted) await this.#league();
    }).then(() => undefined);
    return this.#push;
  }

  /** Lig sayfası açıldı. */
  refresh(): Promise<Fail | null> {
    return this.#do(async () => {
      this.expire();
      if (!this.#may()) return;
      this.#wanted = true;
      if (this.session.unsent || !this.session.link) await this.#sync();
      if (this.#ended) await this.#finish().catch(refusal);
      await this.#league();
    });
  }

  /** Özel ligler ve yıldızlar. */
  boards(): Promise<Fail | null> {
    return this.#do(async () => {
      if (!this.api.account) return;
      await this.#leagues();
      this.#set({ stars: await this.#ask<Stars>('GET', '/v2/stars') });
    });
  }

  /** Bugünün hakkı: başlıyor ya da sürüyor. */
  begin(): Promise<Fail | null> {
    return this.#do(async () => {
      // Kilit sunucudaki satış sayısına bakıyor.
      await this.#sync();
      const start = (week: string) => this.#ask<{ week: string; day: string; endsAt: number; now: number }>('POST', '/v2/runs', { week });
      const got = await start((this.state.league ?? (await this.#league())).week).catch(async (fail: unknown) => {
        // Sayfa açıkken hafta değişti.
        if (fail instanceof Fail && fail.code === 'week') return await start(String(fail.extra.week));
        if (fail instanceof Fail && fail.code === 'used') await this.#league();
        throw fail;
      });
      this.session.startRun({ week: got.week, day: got.day, ends: this.clock() + got.endsAt - got.now });
      this.#set({ lost: null, result: null });
    });
  }

  finish(): Promise<Fail | null> {
    return this.#do(() => this.#finish());
  }

  rename(name: string): Promise<Fail | null> {
    return this.#do(async () => {
      const saved = await this.#ask<{ name: string }>('PATCH', '/v1/players/me', { name });
      this.api.keep({ ...this.api.account!, name: saved.name });
      await this.#sync();
      await this.#league();
    });
  }

  create(name: string): Promise<Fail | null> {
    return this.#do(async () => {
      await this.#ask('POST', '/v1/leagues', { name });
      await this.#leagues();
    });
  }

  enter(code: string): Promise<Fail | null> {
    return this.#do(async () => {
      await this.#ask('POST', '/v1/leagues/join', { code: code.trim() });
      await this.#leagues();
    });
  }

  leave(code: string): Promise<Fail | null> {
    return this.#do(async () => {
      await this.#ask('DELETE', `/v1/leagues/${encodeURIComponent(code)}`);
      await this.#leagues();
    });
  }

  /** Bu hesabı başka cihaza taşıyan kod; önce son durum gidiyor. */
  code(): Promise<{ code: string; expiresAt: number } | Fail> {
    return this.#job(async () => {
      await this.#sync();
      return await this.#ask<{ code: string; expiresAt: number }>('POST', '/v2/link');
    });
  }

  /** Başka cihazın kodu: bu cihazdaki holdingin yerine onun hesabı ve holdingi. */
  claim(code: string): Promise<Fail | null> {
    return this.#do(async () => {
      const account = await this.api.call<Account>('POST', '/v2/link/claim', { platform: this.api.platform, code: code.trim() });
      this.api.keep(account);
      this.session.part();
      this.session.join(account.id, true);
      this.#set(EMPTY);
      await this.#sync();
    });
  }

  /** Hesabı ve sunucudaki her şeyi siliyor; holding cihazda kalıyor. */
  erase(): Promise<Fail | null> {
    return this.#do(async () => {
      await this.api.call('DELETE', '/v1/players/me').catch((fail: unknown) => {
        if (!(fail instanceof Fail && fail.kind === 'auth')) throw fail;
      });
      this.#gone(true);
    });
  }

  /** Günü geçmiş hak, ağ olmasa da: yarım kalan yanıyor; gönderilmiş olan, sayfası kapalıysa kalkıyor. */
  expire(): void {
    const { run, race, seat } = this.session;
    if (!run || this.clock() < run.ends) return;
    if (race?.phase !== 'end') {
      this.session.dropRun();
      this.#set({ lost: 'day' });
    } else if (run.sent && seat === 'holding') this.session.dropRun();
  }

  /** Oyuncu bırakılan hakkın nedenini gördü. */
  seen(): void {
    if (this.state.lost) this.#set({ lost: null });
  }

  // ---------------------------------------------------------------- işler
  /** Bitmiş, sonucu gitmemiş hak. */
  get #ended(): boolean {
    return !!this.session.run && !this.session.run.sent && this.session.race?.phase === 'end';
  }

  /** Kendiliğinden konuşulabilir mi: hesap var ya da ilk satış yapılmış (hesabını silen istemedikçe hayır). */
  #may(): boolean {
    // Öbür sekme hesabı açmış ya da silmiş olabilir.
    this.api.load();
    return !this.session.trouble && (!!this.api.account || (!this.api.off && this.session.sold.length > 0));
  }

  async #account(): Promise<void> {
    this.api.load();
    if (!this.api.account) {
      // Reddeden sunucu durmadan sorulmuyor: ulaşılamayan gibi, aralıklarla.
      const made = await this.api.call<Account>('POST', '/v2/players', { platform: this.api.platform }).catch(patient);
      // Bu arada öbür sekme de açtıysa onunki.
      this.api.load();
      if (!this.api.account) this.api.keep(made);
    }
    this.session.join(this.api.account!.id);
  }

  /** Hesap yok. `off`: oyuncu buradan sildi. Sonucu gitmemiş hak hesapla gidiyor, oyuncu nedenini görüyor. */
  #gone(off = false): void {
    const { run } = this.session;
    this.api.forget(off);
    this.session.part();
    this.#set({ ...EMPTY, lost: !off && run && !run.sent ? 'account' : null });
  }

  async #sync(): Promise<void> {
    for (let again = false; ; ) {
      await this.#account();
      const out = this.session.outbox();
      if (!out) return;
      try {
        this.session.settle(out.batch, await this.api.call<Reply>('POST', '/v2/sync', { ...out, now: this.clock() }));
      } catch (fail) {
        if (!(fail instanceof Fail)) throw fail;
        // Hesap ya da sunucudaki holdingi yok: bu cihazdaki holdingle baştan.
        if (!again && (fail.kind === 'auth' || fail.code === 'start')) {
          again = true;
          if (fail.kind === 'auth') {
            this.#gone();
            // Daha şehir satmamış oyuncunun yeni hesabı ilk satışında.
            if (!this.#may()) throw fail;
          } else this.session.part();
          continue;
        }
        // Geçmeyen günlük atılmıyor: sunucu düzelince gidecek.
        patient(fail);
      }
      if (!this.session.link?.ops.length) return;
    }
  }

  /** Hesapla istek; hesap silinmişse yenisiyle bir kez daha. */
  async #ask<T>(method: string, path: string, body?: object): Promise<T> {
    await this.#account();
    try {
      return await this.api.call<T>(method, path, body);
    } catch (fail) {
      if (!(fail instanceof Fail && fail.kind === 'auth')) throw fail;
      this.#gone();
      await this.#sync();
      return await this.api.call<T>(method, path, body);
    }
  }

  async #league(): Promise<League> {
    const { now, name, ...found } = await this.#ask<League & { now: number; name: string }>('GET', '/v2/league');
    const by = this.clock() - now;
    const league = { ...found, endsAt: found.endsAt + by, dayEndsAt: found.dayEndsAt + by };
    // Ad başka cihazda değişmiş olabilir.
    if (this.api.account && this.api.account.name !== name) this.api.keep({ ...this.api.account, name });
    this.#wanted = false;
    this.#set({ league });
    return league;
  }

  async #leagues(): Promise<void> {
    this.#set({ leagues: (await this.#ask<{ leagues: PrivateLeague[] }>('GET', '/v2/leagues')).leagues });
  }

  async #finish(): Promise<void> {
    if (!this.#ended) return;
    const { day, moves } = this.session.run!;
    let result: Result;
    try {
      result = await this.#ask<Result>('POST', '/v2/runs/finish', { day, moves });
    } catch (fail) {
      if (fail instanceof Fail && fail.kind === 'refused') {
        // Hesap silinmişti, hak da onunla gitti (`#gone`).
        if (!this.session.run) return void (await this.#league());
        // Bu oynanış sayılmayacak; bırakılmazsa aynı istek durmadan yinelenirdi.
        this.session.dropRun();
        this.#set({ lost: fail.code === 'day' || fail.code === 'used' ? fail.code : 'moves' });
        await this.#league();
      }
      throw fail;
    }
    this.session.sentRun();
    this.#set({ result });
    // Ödülün sermayesi eşitlemeyle geliyor.
    await this.#sync();
    await this.#league();
  }

  // ---------------------------------------------------------------- sıra ve bekleme
  async #do(work: () => Promise<unknown>): Promise<Fail | null> {
    const out = await this.#job(work);
    return out instanceof Fail ? out : null;
  }

  #job<T>(work: () => Promise<T>): Promise<T | Fail> {
    this.#jobs += 1;
    const out = this.#tail.then(async (): Promise<T | Fail> => {
      this.#set({ busy: true });
      try {
        const got = await work();
        this.#fails = 0;
        this.#plan(null);
        this.#set({ trouble: null });
        return got;
      } catch (fail) {
        if (!(fail instanceof Fail)) throw fail;
        if (fail.kind !== 'refused') {
          this.#set({ trouble: fail.kind === 'client' || fail.kind === 'server' ? fail.kind : 'offline' });
          this.#plan(WAITS[Math.min(this.#fails++, WAITS.length - 1)]!);
        }
        return fail;
      } finally {
        this.#jobs -= 1;
        this.#set({ busy: this.#jobs > 0 });
        this.#notice();
      }
    });
    this.#tail = out.catch(() => undefined);
    return out;
  }

  /** Oturum değişti: gönderilecek eylem varsa yakında gidiyor. Yarım şehrin hamleleri tek başına istek açmıyor. */
  #notice(): void {
    if (this.#jobs || this.#timer || this.state.trouble || !this.#may()) return;
    const { link } = this.session;
    if (!link || link.ops.length || link.batch || link.start || this.#ended) this.#plan(SOON);
  }

  #plan(ms: number | null): void {
    if (this.#timer) this.timer.clear(this.#timer);
    this.#timer =
      ms === null
        ? null
        : this.timer.set(() => {
            this.#timer = null;
            void this.push();
          }, ms);
  }

  #set(patch: Partial<State>): void {
    this.state = { ...this.state, ...patch };
    for (const fn of [...this.#listeners]) fn();
  }
}

/** Oyuncunun düzeltemeyeceği ret: sunucu düzelene kadar aralıklarla yeniden. */
function patient(fail: unknown): never {
  throw fail instanceof Fail && fail.kind === 'refused' ? new Fail('server', fail.code) : fail;
}

/** Kendiliğinden gönderimde reddedilen hak: `lost` söylüyor, eşitleme sürüyor. */
function refusal(fail: unknown): void {
  if (!(fail instanceof Fail && fail.kind === 'refused')) throw fail;
}
