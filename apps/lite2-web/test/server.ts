/** Eşitleme ve lig ekranı testlerinin sunucusu: gerçek sunucu kodu, bellekte veritabanı, sahte ağ, zamanlayıcı ve cihaz. */
import assert from 'node:assert/strict';
import { handle, type Options } from '../../../packages/lite-league/src/app';
import type { Db } from '../../../packages/lite-league/src/db';
import { memoryDb } from '../../../packages/lite-league/test/sqlite';
import { Api, type Fail } from '../src/league/api';
import { Sync, type Timer } from '../src/league/sync';
import { FakeDisk, HOUR, Phone } from './fake';

/** 2027-W01'in çarşambası, öğlen. */
export const NOW = Date.UTC(2027, 0, 6, 12);
export const DAY = 24 * HOUR;

/** Sunucu ve ağ: kapanabiliyor, yanıtı yutabiliyor. */
export class Net {
  db: Db = memoryDb();
  options: Options = { city: { open: true } };
  now = NOW;
  down = false;
  /** Bu yola giden sıradaki isteğin yanıtı kayboluyor (iş yapılmış). */
  lose = '';
  /** Sunucuya varan isteğin ardından, yanıttan önce. */
  between: ((path: string) => Promise<void> | void) | null = null;
  log: string[] = [];
  bodies: Record<string, unknown>[] = [];
  fetch: typeof fetch = async (input, init) => {
    if (this.down) throw new TypeError('ağ yok');
    const request = new Request(String(input), init);
    const path = `${request.method} ${new URL(request.url).pathname}`;
    this.log.push(path);
    if (init?.body) this.bodies.push(JSON.parse(String(init.body)));
    const response = await handle(request, this.db, this.now, this.options);
    const { between } = this;
    this.between = null;
    await between?.(path);
    if (this.lose && path.endsWith(this.lose)) {
      this.lose = '';
      throw new TypeError('yanıt kayboldu');
    }
    return response;
  };
  count = (path: string): number => this.log.filter((one) => one === path).length;
}

export class FakeTimer implements Timer {
  due: { fn: () => void; ms: number }[] = [];
  set(fn: () => void, ms: number): unknown {
    const one = { fn, ms };
    this.due.push(one);
    return one;
  }
  clear(one: unknown): void {
    this.due = this.due.filter((other) => other !== one);
  }
  /** Bekleyenlerin süresi. */
  get waits(): number[] {
    return this.due.map(({ ms }) => ms);
  }
}

export class Device extends Phone {
  keys = new FakeDisk();
  timer = new FakeTimer();
  api!: Api;
  sync!: Sync;
  constructor(readonly net: Net, root = 12345) {
    super(NOW, root);
    this.start();
  }
  start(): void {
    this.api = new Api('https://lig.test', { read: () => this.keys.text, write: (text) => void (this.keys.text = text) }, this.net.fetch);
    this.sync = new Sync(this.api, this.session, () => this.now, this.timer);
  }
  /** Sayfa yenileniyor. */
  reload(): void {
    this.sync.stop();
    this.timer.due = [];
    this.open();
    this.start();
  }
  /** Bekleyen işi şimdi yapıyor. */
  async wait(): Promise<void> {
    const due = this.timer.due.splice(0);
    for (const { fn } of due) fn();
    await this.sync.idle();
  }
  cities(n: number): this {
    for (let k = 0; k < n; k++) this.city();
    return this;
  }
  /** Üç şehir satmış, adı olan oyuncu. */
  static async player(net: Net, name = 'Atilla', root = 12345): Promise<Device> {
    const one = new Device(net, root).cities(3);
    assert.equal(await one.sync.rename(name), null);
    return one;
  }
}
export const at = (net: Net, ms: number, ...devices: Device[]): void => {
  net.now = ms;
  for (const one of devices) one.now = ms;
};
export const row = (net: Net) => net.db.all<{ stars: number; sold: number; state: string; draft: string | null }>('SELECT stars, sold, state, draft FROM city_holdings');
export const kind = (fail: Fail | null): string | null => fail && `${fail.kind}:${fail.code}`;
