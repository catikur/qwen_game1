/**
 * Oyunun tek kaynağı (iOS `GameStore.swift` karşılığı). Model saf
 * (`@capital/lite-model`); burada zaman, kayıt, eşitleme ve kullanıcı eylemleri.
 *
 * Zaman sabit 1 sn adımlarla (`SyncedGame.tick`): sunucu aynı adımları
 * oynatıyor. Ekrandaki kasa adımlar arasında gelirle süsleniyor, modele
 * girmiyor. Sekme gizliyken geçen süre bir dakikadan uzunsa "yokken
 * kazandın" (`applyOffline`); kısa ayrılışlar sayılmıyor (iOS ile aynı).
 */
import {
  CHAIN_IDS,
  DEAL_LIFETIME,
  SyncedGame,
  catchDeal,
  chainUnlocked,
  dealReward,
  maxAffordable,
  milestonesReached,
  strands,
  offlineCap,
  sharePrice,
  upgradeCost,
  type ActiveDeal,
  type ChainId,
  type DealKind,
  type LiteState,
  type Stage,
  type SyncOp,
} from '@capital/lite-model';
import { LeagueClient, LeagueError, type PrivateLeague, type Standings, type StarsBoard } from './league';
import { mockLeague } from './mock';
import { PRICE_INTERVAL, PRICE_LIMIT, buildScenario } from './scenario';
import { VOLUME_LEVEL, applySettings, loadSettings, reducedMotion, saveSettings, type Settings } from './settings';
import { cancelNotifications, isNative, nativeHaptic, notificationPermission, onAppState, requestNotifications, scheduleNotifications } from './native';
import { haptic, play, type Cue } from './sound';
import { t } from './l10n';

export type BuyAmount = 'one' | 'ten' | 'max';

export interface OfflineReport {
  earned: number;
  seconds: number;
  cap: number;
}

/** Son yakalanan fırsat (şehirde uçuş için). */
export interface DealCatch {
  id: number;
  deal: ActiveDeal;
  reward: number;
  at: number;
  /** CI karesi: uçuş yarı yolda donuk. */
  frozen?: boolean;
}

interface SaveFile {
  version: 1;
  state: LiteState;
  /** Sunucuya henüz gitmemiş günlük. */
  ops: SyncOp[];
  /** Sunucudaki sürüm (bu durumun üstüne oynandığı). */
  base: number | null;
  lastSeen: number;
  prices: number[];
  /** Yanıtı belirsiz kalan gönderim (ör. sayfa kapanırken): baştaki `count` kayıt bu kimlikle yinelenecek. */
  inflight?: { batch: string; count: number } | null;
}

const SAVE_KEY = 'lite.save';
/**
 * Kaydı şu an oynatan örnek: en son açılan sekme ya da pencere (Android'de
 * etkinlik yeniden kurulunca arkada kalan eski WebView de bir örnek). Eskisi
 * duruyor; aynı kayıt iki yerde birden oynanıp birbirinin üstüne yazılmıyor.
 */
const OWNER_KEY = 'lite.owner';
/** Devralan örnek eski örneğin geç kalan son yazımını en geç bu kadar sonra alıyor (ms). */
const LATE_WRITE = 10_000;
/** İki eşitleme arası (ms). */
const SYNC_EVERY = 30_000;
/** Bir dakikadan kısa ayrılışlar "yokken" sayılmıyor. */
const AWAY_MIN = 60;
/**
 * Sessiz hesap ancak bu kadar oynanınca (sn) ya da lig penceresi açılınca:
 * her ziyaret (özel pencere, bir bakıp çıkan) sunucuda boş hesap bırakmasın.
 * Önceki oyun sunucuda yeniden oynanıyor (yeni hesaba en çok bir günlük pay).
 */
const REGISTER_AFTER = 60;
/** Sunucuyla model farklıyken (Tur 82) eşitleme en çok bu aralıkla yeniden deneniyor (ms). */
const MODEL_RETRY = 60_000;

export type LeagueStatus = 'unconfigured' | 'connecting' | 'unnamed' | 'ready';

export class GameStore {
  game: SyncedGame;
  settings: Settings;
  buyAmount: BuyAmount = 'one';
  /** Başarılı alım, başarısız alım, büyük an: dokunsal geri bildirimin tetikleri. */
  purchases = 0;
  refusals = 0;
  triumphs = 0;
  catches = 0;
  lastCatch: DealCatch | null = null;
  priceHistory: number[] = [];
  offlineReport: OfflineReport | null = null;
  /** Kısa bilgi (alt kenarda birkaç saniye). */
  notice: string | null = null;
  /** Adımlar arasında geçen kesir (0–1): ekrandaki kasa bununla süsleniyor. */
  fraction = 0;

  readonly scenario: string | null;
  readonly params: URLSearchParams;
  readonly league: LeagueClient;
  /** Sunucudaki sürüm; hesap yoksa null. */
  base: number | null = null;
  standings: Standings | null = null;
  privateLeagues: PrivateLeague[] = [];
  stars: StarsBoard | null = null;
  /** Lig penceresinde gösterilecek hata (L10n anahtarı). */
  problem: string | null = null;
  busy = false;
  /** Android: bildirim izni reddedildi (anahtar açılamıyor). */
  notificationsDenied = false;
  /** Sunucuya ulaşılamıyor (internet yok): oyun cihazda sürüyor ve kaydediliyor, bağlanınca eşitleniyor. */
  offline = false;
  /**
   * Sunucunun modeli bu sürümünkinden farklı (Tur 82, 409 `model`): `client` bu
   * sürüm eski (sayfayı yenile ya da uygulamayı güncelle), `server` sunucu eski
   * (dağıtılmayı bekliyor). Günlük saklı, oyun cihazda sürüyor; şerit söylüyor.
   */
  modelGap: 'client' | 'server' | null = null;
  /** Kayıt başka bir örnekte açıldı: bu örnek durdu, kayda ve sunucuya bir daha yazmıyor. */
  superseded = false;

  private listeners = new Set<() => void>();
  private revisionValue = 0;
  private lastTick = performance.now();
  private hiddenAt: number | null = null;
  /** Uygulama arka planda (sekme gizli ya da Android'de arka plan); iki olay aynı ayrılışı iki kez saymasın. */
  private paused = false;
  private lastSample = -Infinity;
  private syncing = false;
  private registering = false;
  private lastSync = 0;
  /** Model farkında sonraki deneme (ms). */
  private modelRetryAt = 0;
  /** Kayıt ucu IP'nin saatlik sınırında (429): sessiz hesap bu zamana dek denenmiyor (ms). */
  private registerRetryAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly owner = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  /** Hesap ya da oyun değişince artıyor: eski hesabın yolda kalan yanıtı yeni oyunun üstüne yazılmasın. */
  private epoch = 0;
  /** Yolda olan sessiz hesap açılışı: taşıma kodu bunu bekliyor (sonradan gelen yeni hesap alınanın üstüne yazmasın). */
  private registration: Promise<unknown> | null = null;
  /**
   * Yanıtı belirsiz kalan gönderim (ağ koptu, sayfa kapandı): kayıtlar donuk
   * kalıyor ve aynı kimlikle yineleniyor. Sunucu işlediyse kimlikten tanıyıp
   * ikinci kez uygulamıyor (yeni kimlikle gönderilseydi 409 sonrası yeniden
   * uygulanıp örneğin bir alım iki kez yapılabilirdi).
   */
  private inflight: { batch: string; count: number } | null = null;
  private readonly startedAt = Date.now();
  /** Son `online` olayı (ms): ondan önce yola çıkmış isteğin ağ hatası çevrimdışı saymıyor. */
  private onlineAt = 0;
  /** `online` geldiğinde bir gönderim sürüyordu: o bitince hemen yeniden. */
  private again = false;
  /** Açılıştan bu yana hamle yapıldı, günlük gönderildi ya da sunucunun durumuna geçildi: eski örneğin geç yazımı artık alınmıyor. */
  private diverged = false;

  // Android CI karesi: kabukta adres çubuğu yok; senaryo derleme anında verilebiliyor (VITE_SCENARIO_QUERY).
  constructor(search: string = typeof location !== 'undefined' ? location.search || (import.meta.env.VITE_SCENARIO_QUERY ?? '') : '') {
    this.params = new URLSearchParams(search);
    this.scenario = this.params.get('scenario');
    const ephemeral = this.scenario !== null;
    this.settings = loadSettings(ephemeral);
    const lang = this.params.get('lang');
    if (lang === 'tr' || lang === 'en' || lang === 'de') this.settings.language = lang;
    const theme = this.params.get('theme');
    if (theme === 'day' || theme === 'night') this.settings.appearance = theme;
    // Tur 83: CI kareleri için erişilebilirlik tercihleri adresten (`?textSize=larger&palette=colorblind&motion=reduce`).
    const textSize = this.params.get('textSize');
    if (textSize === 'normal' || textSize === 'large' || textSize === 'larger') this.settings.textSize = textSize;
    if (this.params.get('palette') === 'colorblind') this.settings.palette = 'colorblind';
    if (this.params.get('motion') === 'reduce') this.settings.motion = 'reduce';
    applySettings(this.settings);
    // Cihazın "hareketi azalt" ayarı oyun açıkken değişirse şehir hemen uysun.
    if (typeof matchMedia !== 'undefined') matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => this.changed());
    this.league = new LeagueClient(ephemeral ? '' : __LEAGUE_URL__, ephemeral);

    if (this.scenario !== null) {
      const built = buildScenario(this.scenario);
      this.game = new SyncedGame(built.state);
      this.priceHistory = built.prices;
      const offline = Number(this.params.get('offline'));
      if (offline > 0) this.away(offline);
      this.applyScenarioDeal();
      if (this.params.has('league')) {
        Object.assign(this, mockLeague(built.state));
        this.league.account = { id: 'mock', token: '', name: 'Atilla Holding' };
      }
      this.lastSample = this.game.state.clock;
      return;
    }
    // Önce kilit, sonra kayıt: eski örnek bundan sonra kayda yazamıyor, daha önce yazdığı
    // her şey (her hamle ve her saniye yazılıyor) burada okunuyor.
    this.claim();
    const saved = GameStore.load();
    if (saved) {
      this.game = this.restore(saved);
      this.away((Date.now() - saved.lastSeen) / 1000);
    } else {
      this.game = new SyncedGame(buildScenario('start').state);
      this.lastSample = 0;
    }
  }

  get state(): LiteState {
    return this.game.state;
  }

  get revision(): number {
    return this.revisionValue;
  }

  get isScenario(): boolean {
    return this.scenario !== null;
  }

  /** Tur 83: hareket azaltılmış mı (tercih ya da cihazın ayarı): şehir duruyor, balonlar sallanmıyor. */
  get reducedMotion(): boolean {
    return reducedMotion(this.settings);
  }

  get leagueStatus(): LeagueStatus {
    if (this.isScenario) return this.standings ? 'ready' : 'unconfigured';
    if (!this.league.configured) return 'unconfigured';
    if (!this.league.account || this.base === null) return 'connecting';
    return this.league.account.name === '' ? 'unnamed' : 'ready';
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getRevision = (): number => this.revisionValue;

  private changed(): void {
    this.revisionValue += 1;
    for (const listener of this.listeners) listener();
  }

  // ------------------------------------------------------------ zaman

  start(): void {
    if (this.isScenario || this.timer || !this.owns()) return;
    this.lastTick = performance.now();
    this.timer = setInterval(() => this.tick(), 100);
    document.addEventListener('visibilitychange', this.visibility);
    addEventListener('pagehide', this.leave);
    addEventListener('storage', this.storageChanged);
    addEventListener('online', this.wentOnline);
    addEventListener('offline', this.wentOffline);
    if (navigator.onLine === false) this.offline = true;
    if (isNative) {
      void onAppState((active) => (active ? this.resume() : this.pause()));
      void this.refreshNotifications();
    }
    void this.connect();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener('visibilitychange', this.visibility);
    removeEventListener('pagehide', this.leave);
    removeEventListener('storage', this.storageChanged);
    removeEventListener('online', this.wentOnline);
    removeEventListener('offline', this.wentOffline);
  }

  /** Kaydı bu örneğe al (açılışta, kayıt okunmadan önce). */
  private claim(): void {
    try {
      localStorage.setItem(OWNER_KEY, this.owner);
    } catch {
      // Depo yok (özel pencere): kilit de yok, tek örnek varsayılıyor.
    }
  }

  private storageChanged = (event: StorageEvent): void => {
    if (event.key === OWNER_KEY && event.newValue !== null && event.newValue !== this.owner) this.standDown();
    else if (event.key === SAVE_KEY && event.newValue !== null) this.lateWrite(event.newValue);
  };

  /**
   * Eski örnek kilide bakıp yazana kadar devralındıysa onun son yazımı buradaki
   * okumadan sonra geliyor. Bu örnek henüz hamle yapmadıysa ve günlük
   * göndermediyse oyun o kayıttan sürüyor (aradaki birkaç adım yalnızca zaman).
   * Eski örnek bundan sonra yazmıyor: her yazımdan önce kilide bakıyor.
   */
  private lateWrite(raw: string): void {
    // Hesap ya da oyun bu arada değiştiyse (`epoch`: taşıma kodu, silme, oturum düşmesi) eski kayıt artık bu hesabın değil.
    if (this.superseded || this.diverged || this.epoch !== 0 || this.isScenario || Date.now() - this.startedAt > LATE_WRITE) return;
    const saved = GameStore.parse(raw);
    if (!saved) return;
    // Yolda olan yenileme ve hesap açılışı eski kaydın: yanıtları bu oyunun üstüne yazılmasın.
    this.epoch += 1;
    this.game = this.restore(saved);
    this.save();
    this.changed();
  }

  /** Kayıt hâlâ bu örnekte mi (olay kaçarsa yazmadan önce de bakılıyor); değilse dur. */
  private owns(): boolean {
    if (this.superseded) return false;
    let current: string | null = null;
    try {
      current = localStorage.getItem(OWNER_KEY);
    } catch {
      return true;
    }
    if (current !== null && current !== this.owner) {
      this.standDown();
      return false;
    }
    return true;
  }

  private standDown(): void {
    if (this.superseded) return;
    this.superseded = true;
    // Yolda kalan yanıtlar (eşitleme, yenileme, hesap açma) artık bu örneğin değil.
    this.epoch += 1;
    this.stop();
    this.changed();
  }

  private tick(): void {
    if (document.hidden || this.paused) return;
    const now = performance.now();
    let dt = (now - this.lastTick) / 1000;
    this.lastTick = now;
    // Uyku ya da duraklama sonrası büyük sıçrama: dakikadan uzunsa "yokken", değilse sayılmıyor.
    if (dt > 3) {
      if (dt > AWAY_MIN) this.away(dt);
      dt = 0;
    }
    this.fraction += dt;
    const steps = Math.floor(this.fraction);
    if (steps > 0) {
      this.fraction -= steps;
      const hadEvent = this.state.event !== null;
      this.game.tick(steps);
      if (!hadEvent && this.state.event !== null) this.cue('event');
      this.samplePrice();
      // Her saniye kaydediliyor: başka sekme devralınca eski sekmenin oynadığı kaybolmasın.
      this.save();
      if (Date.now() - this.lastSync >= SYNC_EVERY) void this.sync();
    }
    this.changed();
  }

  private visibility = (): void => {
    if (document.hidden) this.pause();
    else this.resume();
  };

  /** Arka plana geçiş: kaydet, eşitle; Android'de bildirimleri zamanla. */
  private pause(): void {
    if (this.paused || this.superseded) return;
    this.paused = true;
    this.hiddenAt = Date.now();
    this.save();
    void this.sync(true);
    if (isNative && this.settings.notifications && !this.isScenario) void scheduleNotifications(this.state).catch(() => undefined);
  }

  /** Öne dönüş: yokken geçen süre, bildirimler silinir, başka cihaz ilerlediyse onun durumu. */
  private resume(): void {
    if (!this.paused || this.superseded) return;
    this.paused = false;
    if (isNative) void cancelNotifications().catch(() => undefined);
    if (this.hiddenAt !== null) this.away((Date.now() - this.hiddenAt) / 1000);
    this.hiddenAt = null;
    this.lastTick = performance.now();
    void this.refresh();
  }

  private leave = (): void => {
    this.save();
    void this.sync(true);
  };

  /** Uygulama kapalıyken geçen süre (bir dakikadan kısası sayılmıyor). */
  private away(seconds: number): void {
    if (!(seconds > AWAY_MIN)) {
      // Kısa ayrılış "yokken" sayılmıyor; ama duran fırsat kapalıyken kaçıyor (günlükte, sunucu da aynısını oynatsın).
      if (seconds > 0 && this.state.deal) {
        this.game.away(0);
        this.changed();
      }
      return;
    }
    const result = this.game.away(seconds);
    if (this.state.listed) this.pushPrice();
    this.lastSample = this.state.clock;
    if (result.earned > 0) this.offlineReport = { earned: result.earned, seconds: result.seconds, cap: offlineCap(this.state) };
    this.changed();
  }

  private samplePrice(): void {
    if (!this.state.listed || this.state.clock - this.lastSample < PRICE_INTERVAL) return;
    this.lastSample = this.state.clock;
    this.pushPrice();
  }

  private pushPrice(): void {
    this.priceHistory.push(sharePrice(this.state));
    if (this.priceHistory.length > PRICE_LIMIT) this.priceHistory.splice(0, this.priceHistory.length - PRICE_LIMIT);
  }

  // ------------------------------------------------------------ kayıt

  private static load(): SaveFile | null {
    try {
      return GameStore.parse(localStorage.getItem(SAVE_KEY));
    } catch {
      return null;
    }
  }

  private static parse(raw: string | null): SaveFile | null {
    if (!raw) return null;
    try {
      const file = JSON.parse(raw) as SaveFile;
      return file.version === 1 && file.state ? { ...file, ops: file.ops ?? [], prices: file.prices ?? [] } : null;
    } catch {
      return null;
    }
  }

  /** Kayıttaki oyun: bekleyen kayıtlar, yanıtı belirsiz gönderim, sunucu sürümü ve fiyatlar. */
  private restore(saved: SaveFile): SyncedGame {
    const game = new SyncedGame(saved.state);
    for (const op of saved.ops) game.journal.push(op);
    this.inflight = null;
    if (saved.inflight && saved.inflight.count > 0 && saved.inflight.count <= saved.ops.length) {
      game.journal.freeze(saved.inflight.count);
      this.inflight = saved.inflight;
    }
    this.base = saved.base;
    this.priceHistory = saved.prices;
    this.lastSample = game.state.clock;
    return game;
  }

  save(): void {
    if (this.isScenario || !this.owns()) return;
    // Belirsiz gönderim yalnızca kayıtları hâlâ donuksa (oyun bu arada değişmediyse) saklanıyor.
    const inflight = this.inflight && this.game.journal.frozen === this.inflight.count ? this.inflight : null;
    const file: SaveFile = { version: 1, state: this.state, ops: this.game.journal.ops, base: this.base, lastSeen: Date.now(), prices: this.priceHistory, inflight };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(file));
    } catch {
      // Özel pencere ya da dolu depo: oyun sürüyor, kayıt sunucuda.
    }
  }

  // ------------------------------------------------------------ eşitleme

  /**
   * Hesap varsa sunucunun durumuna bak; yoksa (bir dakika oynandıysa ya da
   * `force`) sessizce aç.
   */
  private async connect(force = false): Promise<void> {
    if (!this.league.configured || this.isScenario || this.superseded) return;
    const startedAt = Date.now();
    try {
      if (this.league.account) {
        await this.refresh();
        return;
      }
      if (this.registering || (!force && (this.state.clock < REGISTER_AFTER || Date.now() < this.registerRetryAt))) return;
      // Hesap açmak günlük göndermiyor: bu arada eski örneğin geç yazımı alınırsa (`epoch`) açılan hesap kullanılmıyor.
      this.registering = true;
      const epoch = this.epoch;
      const registration = this.league.register();
      this.registration = registration.catch(() => undefined);
      const created = await registration;
      // Bu arada örnek durdu (başka sekme) ya da hesap değişti: açılan hesap kullanılmıyor
      // (sunucuda adsız ve görünmez kalıyor), ortak depodaki hesabın üstüne yazılmıyor.
      if (epoch !== this.epoch) return;
      this.league.use(created.account);
      const save = created.save;
      // Yeni hesabın oyunu sıfırdan; buradaki günlük de sıfırdan oynandı.
      this.base = save.version;
      this.save();
      this.changed();
      await this.sync();
    } catch (error) {
      // Ağ yok: sonraki eşitlemede yeniden.
      this.failed(error, startedAt);
      // IP'nin saatlik hesap sınırı (paylaşılan ağ): söylenen zamana dek yeniden açılmıyor, oyun cihazda sürüyor.
      if (error instanceof LeagueError && error.status === 429) {
        const retryAfter = Number((error.body as { retryAfter?: unknown }).retryAfter);
        this.registerRetryAt = Date.now() + (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : MODEL_RETRY);
        if (force) {
          this.problem = 'league.error.busy';
          this.changed();
        }
      }
    } finally {
      this.registering = false;
      this.registration = null;
    }
  }

  /**
   * İnternet geldi: bekleyen ilerleme hemen gidiyor; gönderilecek bir şey yoksa sunucuya
   * bakılıyor (göstergeyi ilk yanıt kapatıyor).
   */
  private wentOnline = (): void => {
    this.onlineAt = Date.now();
    if (this.syncing) this.again = true;
    else if (this.league.account && this.base !== null && this.game.journal.pending > 0) void this.sync();
    else if (this.league.account) void this.refresh();
    else void this.probe();
  };

  /** Hesapsız: sunucuya ulaşılıyor mu (gösterge), sonra gerekiyorsa sessiz hesap. */
  private async probe(): Promise<void> {
    const startedAt = Date.now();
    try {
      await this.league.health();
      this.reached(true);
    } catch (error) {
      this.failed(error, startedAt);
    }
    void this.connect();
  }

  private wentOffline = (): void => {
    this.reached(false);
  };

  /**
   * Sunucu yanıt verdi mi (hata bile olsa) yoksa ağ mı yok: çevrimdışı göstergesi. Önceden
   * çevrimdışıysa true. Bağlantı kopmadan önce yola çıkmış isteğin geç yanıtı, tarayıcı hâlâ
   * çevrimdışıyken göstergeyi kapatmıyor.
   */
  private reached(ok: boolean): boolean {
    const was = this.offline;
    if (ok && typeof navigator !== 'undefined' && navigator.onLine === false) return was;
    if (this.isScenario || was === !ok) return was;
    this.offline = !ok;
    this.changed();
    return was;
  }

  /** Hatada sunucu yanıt vermiş miydi (ağ hatası değil). */
  private static answered(error: unknown): boolean {
    return !(error instanceof LeagueError && error.code === 'transport');
  }

  /** İstek hatası göstergeye: internet geri geldikten sonra düşen eski istek çevrimdışı saymıyor. */
  private failed(error: unknown, startedAt: number): void {
    const answered = GameStore.answered(error);
    if (!answered && startedAt < this.onlineAt) return;
    this.reached(answered);
  }

  /** Başka cihaz ilerlediyse onun durumuna geç (günlükte bekleyen yoksa sessizce). */
  async refresh(): Promise<void> {
    if (!this.league.account || this.isScenario || this.superseded) return;
    const epoch = this.epoch;
    const startedAt = Date.now();
    try {
      const save = await this.league.loadSave();
      this.reached(true);
      this.modelGap = null;
      if (epoch !== this.epoch) return;
      // Hesap açıldı ama sürüm kaydedilmeden sayfa kapandı: sunucu hâlâ sıfırda, buradaki günlük onun üstünde.
      if (this.base === null && save.version === 0) {
        this.base = 0;
        await this.sync();
        return;
      }
      if (this.base === null || save.version > this.base) {
        if (this.game.journal.pending === 0 || this.base === null) {
          this.adopt(save.state, save.version, this.base !== null && save.version > this.base);
        } else {
          await this.sync();
        }
      }
    } catch (error) {
      this.failed(error, startedAt);
      if (epoch === this.epoch) this.handleSyncError(error);
    }
  }

  async sync(keepalive = false): Promise<void> {
    if (!this.league.account && !keepalive) {
      void this.connect();
      return;
    }
    if (this.syncing || this.isScenario || !this.league.account || this.base === null) return;
    if (this.game.journal.pending === 0 || !this.owns()) return;
    // Sunucuyla model farklı: dakikada bir yeniden (her 30 saniyede ve her eylemde değil).
    if (this.modelGap !== null && Date.now() < this.modelRetryAt) return;
    this.syncing = true;
    this.diverged = true;
    this.lastSync = Date.now();
    const startedAt = this.lastSync;
    const retry = this.inflight !== null && this.game.journal.frozen === this.inflight.count ? this.inflight : null;
    const ops = retry ? this.game.journal.resend() : this.game.journal.take();
    const rest = this.game.journal.pending - ops.length;
    const batch = retry?.batch ?? `${this.league.account.id.slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    // Sayfa yanıttan önce kapanırsa da kimlik kayıtta kalsın.
    this.inflight = { batch, count: ops.length };
    this.save();
    const epoch = this.epoch;
    try {
      const result = await this.league.sync(this.base, batch, ops, rest, keepalive);
      const wasOffline = this.reached(true);
      this.modelGap = null;
      this.inflight = null;
      // Bu arada hesap ya da oyun değişti (taşıma kodu, silme): yanıt eski hesabın.
      // Gönderilenler (oyun değişmediyse) yeni hesaba sürümüyle gidip uzlaşıyor.
      if (epoch !== this.epoch) {
        this.game.journal.release();
        return;
      }
      this.base = result.version;
      const before = JSON.stringify(this.state);
      this.game.accepted(result.state);
      if (result.skipped > 0 || result.clipped > 10 || (rest === 0 && JSON.stringify(this.state) !== before)) this.toast(t('sync.corrected'));
      else if (wasOffline) this.toast(t('sync.backOnline'));
      this.save();
      this.changed();
      // Günlükte gönderilecek başka kayıt varsa hemen.
      if (this.game.journal.pending > 0 && rest > 0) setTimeout(() => void this.sync(), 2_100);
    } catch (error) {
      // Sunucu kesin yanıt verdiyse (4xx) gönderim düştü; ağ ya da sunucu hatasında
      // belirsiz: kayıtlar donuk ve kimlik saklı kalıyor, sonraki gönderim aynısı.
      // Model farkı (409 `model`, Tur 82) da belirsiz sayılıyor: sunucu gönderime bakmadan
      // geri çevirdi. Bu, yanıtı kaybolmuş (uygulanmış olabilecek) bir gönderimin tekrarıysa
      // kimliği korunmalı: uyuşunca aynı kimlikle gidiyor, sunucu "zaten uygulandı" diyebiliyor;
      // yeni kimlikle gitse kayıtlar ikinci kez uygulanırdı (Codex #112).
      const model = error instanceof LeagueError && error.status === 409 && error.code.startsWith('model');
      const certain = error instanceof LeagueError && error.status >= 400 && error.status < 500 && !model;
      this.failed(error, startedAt);
      // Yanıtı belirsiz gönderimin tekrarına sunucu "bilinmiyor" dedi (arada başka cihazdan çok
      // gönderim geçti, kimlik artık listede yok): o kayıtlar uygulanmış olabilir, yeniden
      // uygulanmıyor (bir alım iki kez yapılmasın); uygulanmadıysa kayboluyor.
      const unknown = retry !== null && error instanceof LeagueError && error.status === 409 && (error.body as { uncertain?: boolean }).uncertain === true;
      if (certain || epoch !== this.epoch) {
        this.inflight = null;
        if (unknown && epoch === this.epoch) this.game.journal.drop();
        else this.game.journal.release();
      }
      if (epoch === this.epoch) this.handleSyncError(error);
    } finally {
      this.syncing = false;
      if (this.again) {
        this.again = false;
        setTimeout(() => void this.sync(), 0);
      }
    }
  }

  private handleSyncError(error: unknown): void {
    if (!(error instanceof LeagueError)) return;
    if (error.status === 409 && error.code === 'stale') {
      // Sunucu başka yerden ilerlemiş: bekleyenler atılmıyor, onun üstüne yeniden uygulanıp gönderiliyor.
      const body = error.body as { version: number; state: LiteState };
      this.game.rebased(body.state);
      this.base = body.version;
      this.lastSample = this.state.clock;
      this.toast(t('sync.replaced'));
      this.save();
      if (this.game.journal.pending > 0) setTimeout(() => void this.sync(), 2_100);
    } else if (error.status === 409 && error.code.startsWith('model')) {
      // Sunucunun modeli başka (Tur 82): günlük oynatılmadı ve saklı (4xx: kayıtlar geri bırakıldı),
      // oyun cihazda sürüyor. Şerit söylüyor; dakikada bir yeniden.
      this.modelGap = error.code === 'model:client' ? 'client' : 'server';
      this.modelRetryAt = Date.now() + MODEL_RETRY;
    } else if (error.status === 429) {
      // Bir öncekine çok yakın (ör. eşitlemenin hemen ardından arka plana geçildi): biraz sonra yeniden.
      setTimeout(() => void this.sync(), 2_100);
    } else if (error.status === 400 && error.code === 'body') {
      // Sunucu günlüğü geçersiz buldu: aynısını sonsuza dek denemek yerine sunucunun durumuna dön.
      void this.recover();
    } else if (error.status === 401) {
      // Hesap silinmiş (başka cihazdan): yeni sessiz hesap, oyun sıfırdan.
      this.league.forget();
      this.startOver();
      this.toast(t('sync.signedOut'));
    } else if (error.status === 404 && error.code === 'save') {
      this.base = null;
    }
    this.changed();
  }

  /** Günlüğü sunucu kabul etmedi (400): bekleyenler gidiyor, sunucunun durumu geçerli. */
  private async recover(): Promise<void> {
    const epoch = this.epoch;
    try {
      const save = await this.league.loadSave();
      if (epoch === this.epoch) this.adopt(save.state, save.version, true);
    } catch {
      // Ağ yok: sonraki eşitlemede yeniden.
    }
  }

  /** Sunucunun durumuna geç: bekleyen günlük gidiyor. */
  private adopt(state: LiteState, version: number, tell: boolean): void {
    // Sunucunun durumu geçti (taşıma kodu dahil): eski örneğin geç yazımı artık alınmıyor.
    this.diverged = true;
    this.game.replaced(state);
    this.inflight = null;
    this.base = version;
    this.lastSample = state.clock;
    if (tell) this.toast(t('sync.replaced'));
    this.save();
    this.changed();
  }

  toast(text: string): void {
    this.notice = text;
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => {
      this.notice = null;
      this.changed();
    }, 4_000);
    this.changed();
  }

  // ------------------------------------------------------------ eylemler

  /** Seçili toplu alım miktarına göre kaç seviye alınacağı. */
  count(chain: ChainId, stage: Stage): number {
    const level = this.state.chains[chain].levels[stage];
    if (this.buyAmount === 'one') return 1;
    if (this.buyAmount === 'ten') return 10;
    return Math.max(1, maxAffordable(this.state.cash, chain, stage, level));
  }

  cost(chain: ChainId, stage: Stage): number {
    return upgradeCost(chain, stage, this.state.chains[chain].levels[stage], this.count(chain, stage));
  }

  canBuy(chain: ChainId, stage: Stage): boolean {
    return chainUnlocked(this.state, chain) && this.cost(chain, stage) <= this.state.cash && !this.strands(chain, stage);
  }

  /** İlk satıştan önce parayı bitiren alım (Tur 120): düğme kapalı, dokunuş geri çevriliyor. */
  private strands(chain: ChainId, stage: Stage): boolean {
    return strands(this.state, chain, stage, this.count(chain, stage));
  }

  setBuyAmount(amount: BuyAmount): void {
    this.buyAmount = amount;
    this.changed();
  }

  /** Hamle: günlüğe yaz ve hemen kaydet (başka sekme devralırsa hamle kayıtta olsun). */
  private act(op: SyncOp): ReturnType<SyncedGame['act']> {
    const result = this.game.act(op);
    if (result.ok) {
      this.diverged = true;
      this.save();
    }
    return result;
  }

  buy(chain: ChainId, stage: Stage): void {
    const before = this.state.chains[chain].levels[stage];
    if (!this.strands(chain, stage) && this.act(['b', chain, stage, this.count(chain, stage)]).ok) {
      const after = this.state.chains[chain].levels[stage];
      if (milestonesReached(after) > milestonesReached(before)) this.triumph('milestone');
      else this.purchase('buy');
    } else {
      this.refuse();
    }
    this.changed();
  }

  buyManager(): void {
    if (this.act(['m']).ok) this.purchase('buy');
    else this.refuse();
    this.changed();
  }

  campaign(): void {
    if (this.act(['c']).ok) this.purchase('milestone');
    this.changed();
  }

  chooseCouncil(choice: 0 | 1): void {
    if (this.act(['p', choice]).ok) this.triumph('reward');
    this.changed();
  }

  catchDeal(): void {
    const deal = this.state.deal;
    if (!deal) return;
    const reward = dealReward(this.state);
    if (!this.act(['d']).ok) return;
    this.catches += 1;
    this.lastCatch = { id: this.catches, deal, reward, at: performance.now() };
    this.triumph(deal.kind === 'investor' ? 'fanfare' : 'reward');
    this.changed();
  }

  claimGoal(): void {
    if (this.act(['g']).ok) this.triumph('reward');
    else this.refuse();
    this.changed();
  }

  goPublic(): void {
    if (!this.act(['i']).ok) return;
    this.priceHistory = [sharePrice(this.state)];
    this.lastSample = this.state.clock;
    this.triumph('fanfare');
    this.save();
    this.changed();
  }

  sellCity(): void {
    if (!this.act(['s']).ok) return;
    this.priceHistory = [];
    this.lastSample = this.state.clock;
    this.triumph('fanfare');
    this.save();
    void this.sync();
    this.changed();
  }

  resetGame(): void {
    this.act(['r']);
    this.priceHistory = [];
    this.lastSample = this.state.clock;
    this.offlineReport = null;
    this.save();
    void this.sync();
    this.changed();
  }

  dismissOffline(): void {
    this.offlineReport = null;
    this.changed();
  }

  updateSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings, this.isScenario);
    applySettings(this.settings);
    this.changed();
  }

  private purchase(cue: Cue): void {
    this.purchases += 1;
    this.cue(cue);
    this.vibrate('selection');
  }

  private refuse(): void {
    this.refusals += 1;
    this.cue('refuse');
    this.vibrate('warning');
  }

  private triumph(cue: Cue): void {
    this.triumphs += 1;
    this.cue(cue);
    this.vibrate('success');
  }

  private vibrate(kind: 'selection' | 'warning' | 'success'): void {
    if (!this.settings.haptics || this.isScenario) return;
    if (isNative) void nativeHaptic(kind).catch(() => undefined);
    else haptic(kind);
  }

  // ------------------------------------------------------------ bildirimler (Android)

  /** Bildirim anahtarı: açarken izin iste; reddedildiyse kapalı kal. */
  async setNotifications(on: boolean): Promise<void> {
    this.updateSettings({ notificationsOffered: true });
    if (!on) {
      this.updateSettings({ notifications: false });
      void cancelNotifications().catch(() => undefined);
      return;
    }
    const permission = await notificationPermission().catch(() => 'denied' as const);
    const granted = permission === 'granted' || (permission === 'prompt' && (await requestNotifications().catch(() => false)));
    this.notificationsDenied = !granted;
    this.updateSettings({ notifications: granted });
  }

  /** Açılışta iznin hâlâ geçerli olduğunu doğrula (telefonun ayarlarından kapatılmış olabilir). */
  private async refreshNotifications(): Promise<void> {
    const permission = await notificationPermission().catch(() => 'prompt' as const);
    this.notificationsDenied = permission === 'denied';
    if (permission === 'denied' && this.settings.notifications) this.updateSettings({ notifications: false });
    this.changed();
  }

  private cue(cue: Cue): void {
    if (this.settings.sound && !this.isScenario) play(cue, VOLUME_LEVEL[this.settings.volume]);
  }

  // ------------------------------------------------------------ lig

  private async run<T>(work: () => Promise<T>): Promise<T | null> {
    this.busy = true;
    this.problem = null;
    this.changed();
    try {
      return await work();
    } catch (error) {
      this.problem = GameStore.problemOf(error);
      return null;
    } finally {
      this.busy = false;
      this.changed();
    }
  }

  private static problemOf(error: unknown): string {
    if (!(error instanceof LeagueError)) return 'league.error.network';
    if (error.code === 'name-blocked') return 'league.error.blocked';
    if (error.code === 'name') return 'league.error.name';
    if (error.code === 'full') return 'league.error.full';
    if (error.code === 'limit') return 'league.error.limit';
    if (error.status === 404 && error.code === 'code') return 'league.error.code';
    // Tur 82: adsız hesap özel lige giremiyor; kayıt sınırı; sunucuyla model farkı.
    if (error.code === 'unnamed') return 'league.error.unnamed';
    if (error.status === 429 && error.code === 'busy') return 'league.error.busy';
    if (error.code === 'model:client') return 'league.error.update';
    if (error.code === 'model:server') return 'league.error.serverUpdating';
    return 'league.error.network';
  }

  /** Lig penceresi açılınca: grup, özel ligler, yıldız tablosu. */
  async refreshLeague(): Promise<void> {
    if (this.isScenario) return;
    if (!this.league.account) await this.connect(true);
    if (!this.league.account) return;
    await this.sync();
    const epoch = this.epoch;
    try {
      const [standings, leagues, stars] = await Promise.all([this.league.standings(), this.league.leagues(), this.league.stars()]);
      // Bu arada başka hesaba geçildi (taşıma kodu): tablolar eski hesabın.
      if (epoch !== this.epoch) return;
      this.standings = standings;
      this.privateLeagues = leagues;
      this.stars = stars;
    } catch (error) {
      if (epoch !== this.epoch) return;
      this.problem = GameStore.problemOf(error);
    }
    this.changed();
  }

  async joinLeague(name: string): Promise<void> {
    await this.run(() => this.league.rename(name.trim()));
    await this.refreshLeague();
  }

  async rename(name: string): Promise<void> {
    await this.run(() => this.league.rename(name.trim()));
    await this.refreshLeague();
  }

  async createLeague(name: string): Promise<boolean> {
    const ok = await this.run(() => this.league.createLeague(name.trim()));
    await this.refreshLeague();
    return ok !== null;
  }

  async joinPrivate(code: string): Promise<boolean> {
    const ok = await this.run(() => this.league.joinLeague(code.trim().toUpperCase()));
    await this.refreshLeague();
    return ok !== null;
  }

  async leavePrivate(code: string): Promise<void> {
    await this.run(() => this.league.leaveLeague(code));
    await this.refreshLeague();
  }

  /** Hesabı sil: sunucudan her iz gidiyor; bu cihazda yeni, adsız hesapla oyun sıfırdan. */
  async deleteAccount(): Promise<void> {
    const ok = await this.run(() => this.league.deleteAccount());
    if (ok === null) return;
    this.startOver();
  }

  /**
   * Hesap bu cihazda bitti (silindi ya da sunucu artık tanımıyor): oyun sıfırdan,
   * kayda da hemen (arka plana geçerken gelen 401'den sonra tik kaydetmiyor;
   * uygulama kapanırsa eski hesabın oyunu geri gelmesin).
   */
  private startOver(): void {
    this.epoch += 1;
    this.standings = null;
    this.privateLeagues = [];
    this.stars = null;
    this.base = null;
    this.inflight = null;
    this.game.replaced(buildScenario('start').state);
    this.priceHistory = [];
    this.lastSample = this.state.clock;
    this.offlineReport = null;
    this.save();
    this.changed();
    void this.connect();
  }

  /** Başka cihaza taşıma kodu. */
  async createLink(): Promise<{ code: string; expiresAt: number } | null> {
    await this.sync();
    return this.run(() => this.league.createLink());
  }

  /** Kodla başka cihazdaki hesabı buraya al: buradaki oyun yerine o geliyor. */
  async claimLink(code: string): Promise<boolean> {
    await this.registration;
    const before = this.league.account?.id;
    const save = await this.run(() => this.league.claimLink(code.trim().toUpperCase()));
    // Hesap değiştiyse eski hesabın yolda kalan eşitlemesi yok sayılıyor.
    if (this.league.account?.id !== before) this.epoch += 1;
    if (this.problem === 'league.error.code') this.problem = 'link.error.code';
    if (save === null) return false;
    this.adopt(save.state, save.version, false);
    this.toast(t('link.done'));
    await this.refreshLeague();
    return true;
  }

  // ------------------------------------------------------------ CI kareleri

  /** `?deal=order|vip|investor` fırsatla açılıyor; `&caught` yakalanmış (uçuş donuk). */
  private applyScenarioDeal(): void {
    const state = this.game.state;
    state.deal = null;
    const kind = this.params.get('deal') as DealKind | null;
    if (kind !== 'order' && kind !== 'vip' && kind !== 'investor') return;
    const selling = CHAIN_IDS.filter((id) => state.chains[id].levels[2] > 0);
    const chain = kind === 'investor' ? null : selling.includes('coffee') ? 'coffee' : (selling[0] ?? null);
    state.deal = { kind, chain, until: state.clock + DEAL_LIFETIME * 0.7 };
    state.deals = 9;
    if (this.params.has('caught')) {
      const deal = state.deal;
      const reward = dealReward(state);
      const next = catchDeal(state);
      if (next.ok) {
        this.game.state = next.state;
        this.lastCatch = { id: 1, deal, reward, at: performance.now(), frozen: true };
      }
    }
  }
}
