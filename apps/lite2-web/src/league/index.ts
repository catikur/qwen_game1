/** Lig: ayrı yüklenen parça. Yalnız sunucunun adresi verilmiş yapımda (`VITE_LITE2_LEAGUE`). */
import type { Session } from '../session';
import { Bring } from './Account';
import { Api } from './api';
import { Page } from './League';
import { RunSale } from './RunSale';
import { Sync } from './sync';

export interface Kit {
  sync: Sync;
  Page: typeof Page;
  Sale: typeof RunSale;
  Bring: typeof Bring;
}

/** Bugünkü Lite'ın hesabından (`cf-lite-…`) ayrı: iki oyun geçişe kadar yan yana. */
export const ACCOUNT = 'cf-lite2-account';

export function start(url: string, session: Session): Kit {
  /** Disk yazmıyorsa hesap bu sayfa kapanana kadar bellekte. */
  let kept: { text: string | null } | null = null;
  const keys = {
    read(): string | null {
      try {
        return kept ? kept.text : localStorage.getItem(ACCOUNT);
      } catch {
        return null;
      }
    },
    write(text: string | null): void {
      try {
        if (text === null) localStorage.removeItem(ACCOUNT);
        else localStorage.setItem(ACCOUNT, text);
        kept = null;
      } catch {
        kept = { text };
      }
    },
  };
  const timer = { set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (id: unknown) => clearTimeout(id as number) };
  const sync = new Sync(new Api(url, keys), session, Date.now, timer);
  const push = (): void => void sync.push();
  addEventListener('online', push);
  // Ayrılırken yarım şehir de gidiyor, dönünce öbür cihazda oynanan geliyor.
  document.addEventListener('visibilitychange', push);
  addEventListener('storage', (event) => (event.key === ACCOUNT || event.key === null) && push());
  push();
  return { sync, Page, Sale: RunSale, Bring };
}
