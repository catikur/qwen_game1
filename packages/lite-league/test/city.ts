/** Lite 2 uçlarının testleri: çağrı, hesap ve sunucuyla eşitleyen cihaz. */
import assert from 'node:assert/strict';
import { lite2ModelId, newHolding, type Holding } from '../../lite2-model/src/index';
import { Device } from '../../lite2-model/test/device';
import { handle, type Options } from '../src/app';
import { APPLE_ATTEST } from '../src/attest';
import type { Db } from '../src/db';

export const OPEN: Options = { attest: APPLE_ATTEST, city: { open: true } };
export const MODEL = lite2ModelId();
export const ROOT = 77;

export interface Account {
  id: string;
  token: string;
}
export interface Reply {
  status: number;
  body: Record<string, any>;
}

export async function call(db: Db, now: number, method: string, path: string, body?: unknown, who?: Account, options: Options = OPEN, extra: Record<string, string> = {}): Promise<Reply> {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...extra };
  if (who) headers.authorization = `Bearer ${who.id}.${who.token}`;
  const response = await handle(new Request(`https://lig.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), db, now, options);
  return { status: response.status, body: (await response.json()) as Record<string, any> };
}

export async function account(db: Db, now: number, platform = 'web'): Promise<Account> {
  const r = await call(db, now, 'POST', '/v2/players', { platform, model: MODEL });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.id, token: r.body.token };
}

let batches = 0;
/** Sunucuya bağlı cihaz: `skew` cihaz saatinin ileriliği. Günlük, hesabın ilk gönderiminde başlangıç holdingiyle gidiyor. */
export class Player extends Device {
  readonly start: Holding;
  constructor(
    readonly db: Db,
    readonly who: Account,
    now: number,
    readonly skew = 0,
    h: Holding = newHolding(now + skew),
  ) {
    super(now + skew, ROOT, h);
    this.start = h;
  }
  /** Sunucunun saati. */
  get server(): number {
    return this.now - this.skew;
  }
  body(over: Record<string, unknown> = {}): Record<string, unknown> {
    batches += 1;
    return { model: MODEL, now: this.now, batch: `gonderim-${batches}`, ops: this.ops, start: { holding: this.start, root: ROOT }, ...('draft' in over ? { draftRoot: ROOT } : {}), ...over };
  }
  async sync(over: Record<string, unknown> = {}): Promise<Record<string, any>> {
    const r = await call(this.db, this.server, 'POST', '/v2/sync', this.body(over), this.who);
    assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
    this.ops = [];
    return r.body;
  }
}

export async function player(db: Db, now: number, skew = 0): Promise<Player> {
  return new Player(db, await account(db, now), now, skew);
}
