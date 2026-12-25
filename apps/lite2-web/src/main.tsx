import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Session } from './session';
import './style.css';

const KEY = 'cf-lite2';
/** Saklama kapalıysa (gizli pencere, dolu disk) oyun bellekte sürüyor. */
const disk = {
  read(): string | null {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  write(text: string): boolean {
    try {
      localStorage.setItem(KEY, text);
      return true;
    } catch {
      return false;
    }
  },
};
const session = new Session(disk, () => crypto.getRandomValues(new Uint32Array(1))[0]!, Date.now);
addEventListener('storage', (event) => {
  if (event.key === KEY || event.key === null) session.reload();
});
// Sen yokken: ayrılırken saat yazılıyor, dönünce birikene ve olaya bakılıyor.
document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? session.touch() : session.back()));
addEventListener('pagehide', () => session.touch());
addEventListener('pageshow', (event) => event.persisted && session.back());

createRoot(document.getElementById('root')!).render(<App session={session} />);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => void navigator.serviceWorker.register('sw.js').catch(() => undefined));
}
