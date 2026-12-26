/**
 * Lig sunucusunun istemcisi (`packages/lite-league`): hesabın anahtarı ve
 * istekler. Hesap cihazda ayrı bir anahtarda; bugünkü Lite'ınkine dokunmuyor.
 */
import { lite2ModelId } from '@capital/lite2-model';

export interface Account {
  id: string;
  token: string;
  /** Boş: tablolarda görünmüyor. */
  name: string;
}
/** Hesabın saklandığı yer; null siliyor. */
export interface Keys {
  read(): string | null;
  write(text: string | null): void;
}
/**
 * `offline` ulaşılamıyor · `client` oyun eski · `server` sunucu eski ya da lig
 * kapalı · `auth` hesap yok · `busy` sonra yeniden · `refused` istek geçmedi (`code`).
 */
export type FailKind = 'offline' | 'client' | 'server' | 'auth' | 'busy' | 'refused';
export class Fail extends Error {
  constructor(
    readonly kind: FailKind,
    readonly code: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(`${kind} ${code}`);
  }
}

const TIMEOUT = 20_000;

function failOf(status: number, body: Record<string, unknown>): Fail {
  const code = typeof body.error === 'string' ? body.error : String(status);
  if (status === 401) return new Fail('auth', code);
  if (code === 'model') return new Fail(body.reason === 'client' ? 'client' : 'server', code);
  // `route`: sunucu Lite 2'yi henüz tanımıyor.
  if (code === 'closed' || code === 'route') return new Fail('server', code);
  if (code === 'busy' || status === 429) return new Fail('busy', code);
  return status >= 500 ? new Fail('offline', code) : new Fail('refused', code, body);
}

export class Api {
  account: Account | null = null;
  /** Oyuncu hesabını sildi: kendiliğinden yenisi açılmıyor. */
  off = false;

  constructor(
    private readonly url: string,
    private readonly keys: Keys,
    private readonly fetcher: typeof fetch = (input, init) => fetch(input, init),
    readonly platform: 'web' | 'ios' | 'android' = 'web',
  ) {
    this.load();
  }

  /** Öbür sekme açmış ya da silmiş olabilir. */
  load(): void {
    let found: Partial<Account> & { off?: boolean } = {};
    try {
      found = (JSON.parse(this.keys.read() ?? 'null') as typeof found | null) ?? {};
    } catch {
      /* okunamıyor: hesap yok */
    }
    const { id, token, name } = found;
    this.account = typeof id === 'string' && typeof token === 'string' ? { id, token, name: typeof name === 'string' ? name : '' } : null;
    this.off = found.off === true;
  }

  keep(account: Account): void {
    this.account = { id: account.id, token: account.token, name: account.name };
    this.off = false;
    this.keys.write(JSON.stringify(this.account));
  }

  forget(off = false): void {
    this.account = null;
    this.off = off;
    this.keys.write(off ? '{"off":true}' : null);
  }

  async call<T>(method: string, path: string, body?: object): Promise<T> {
    // Lite 2'nin uçları modelin izini istiyor: gövdede, GET'te sorguda.
    const model = path.startsWith('/v2/') ? { model: lite2ModelId() } : {};
    const query = method === 'GET' && model.model ? `?model=${model.model}` : '';
    let response: Response;
    let text: string;
    try {
      response = await this.fetcher(`${this.url}${path}${query}`, {
        method,
        headers: { 'content-type': 'application/json', ...(this.account ? { authorization: `Bearer ${this.account.id}.${this.account.token}` } : {}) },
        ...(method === 'GET' ? {} : { body: JSON.stringify({ ...body, ...model }) }),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      text = await response.text();
    } catch {
      throw new Fail('offline', 'network');
    }
    let parsed: unknown = {};
    try {
      if (text) parsed = JSON.parse(text);
    } catch {
      // Araya giren ağın (otel, kurum) sayfası: sunucunun yanıtı değil.
      throw new Fail('offline', 'network');
    }
    if (!response.ok) throw failOf(response.status, parsed as Record<string, unknown>);
    return parsed as T;
  }
}
