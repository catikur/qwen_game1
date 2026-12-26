import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { Kit } from './league';
import { Session } from './session';
import { deviceLang, lang, setLang, tr } from './text';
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
/** Ekrandan önce dinliyor: ayar değişince sözlük yeni çizimden önce değişmiş oluyor. */
function speak(): void {
  setLang(session.settings.lang ?? deviceLang());
  document.documentElement.lang = lang();
  document.title = `${tr.title} · CapitalForge Lite 2`;
}
speak();
session.subscribe(speak);
addEventListener('storage', (event) => {
  if (event.key === KEY || event.key === null) session.reload();
});
// Sen yokken: ayrılırken saat yazılıyor, dönünce birikene ve olaya bakılıyor.
document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? session.touch() : session.back()));
addEventListener('pagehide', () => session.touch());
addEventListener('pageshow', (event) => event.persisted && session.back());

const root = createRoot(document.getElementById('root')!);
const draw = (league: Kit | null): void => root.render(<App session={session} league={league} />);
draw(null);
// Lig ayrı parça; adres verilmemiş yapımda (Pages, geçişe kadar) hiç yok: sekme de istek de.
if (__LITE2_LEAGUE__) {
  const load = (): void =>
    void import('./league').then(({ start }) => draw(start(__LITE2_LEAGUE__, session))).catch(() => addEventListener('online', load, { once: true }));
  load();
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => void navigator.serviceWorker.register('sw.js').catch(() => undefined));
}
