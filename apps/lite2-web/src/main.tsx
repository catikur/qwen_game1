import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ACCOUNT, Keeper, SAVE, restore } from './keep';
import type { Kit } from './league';
import { noticePlan, type Notice } from './notices';
import { meetOld } from './old';
import { Session } from './session';
import { setBuzzer } from './sound';
import { deviceLang, lang, setLang, tr } from './text';
import './style.css';

/** Telefon paketi. Web yapımında bu satırın içi derlenmiyor. */
const shell = __LITE2_SHELL__ ? await import('./shell').then(({ openShell }) => openShell()).catch(() => null) : null;
/** Yavaş telefonda yedeğin geç gelen yanıtı; true: kayıt artık yedekteki. */
let late = Promise.resolve(false);
/** Yedeğin ne tuttuğu okunana kadar yedek alınmıyor: üstüne boş oyun yazılmasın. */
const keeper = __LITE2_SHELL__ && shell && (await restore(localStorage, shell.vault, [SAVE, ACCOUNT], undefined, (taken) => (late = taken))) ? new Keeper(localStorage, shell.vault, [SAVE, ACCOUNT], late) : null;
let soon = 0;
/** Art arda hamlelerde bir kez, son hamleden iki saniye sonra. */
const stash = (): void => {
  clearTimeout(soon);
  soon = window.setTimeout(() => void keeper?.save(), 2000);
};

/** Saklama kapalıysa (gizli pencere, dolu disk) oyun bellekte sürüyor. */
const disk = {
  read(): string | null {
    try {
      return localStorage.getItem(SAVE);
    } catch {
      return null;
    }
  },
  write(text: string): boolean {
    try {
      localStorage.setItem(SAVE, text);
      if (keeper) stash();
      return true;
    } catch {
      return false;
    }
  },
};
const session = new Session(disk, () => crypto.getRandomValues(new Uint32Array(1))[0]!, Date.now);
/** Eski oyunun oyuncusu; ligsiz yapımda (geçişe kadar `/lite2/`) hesabı ve yıldızları yerinde bekliyor. */
const old = __LITE2_LEAGUE__ ? meetOld(session) : null;
/** Sayfaları ligle birlikte görünüyor: anlattıkları hesap ligsiz yapımda yok. */
const help = __LITE2_LEAGUE__ ? { version: __LITE2_VERSION__, shell } : null;
/** Ekrandan önce dinliyor: ayar değişince sözlük yeni çizimden önce değişmiş oluyor. */
function speak(): void {
  setLang(session.settings.lang ?? deviceLang());
  document.documentElement.lang = lang();
  document.title = `${tr.title} · CapitalForge Lite 2`;
}
speak();
session.subscribe(speak);
if (__LITE2_SHELL__) void late.then((taken) => taken && session.reload());
if (__LITE2_SHELL__ && shell) {
  let named = '';
  const name = (): void => {
    if (named !== tr.notice.setting) shell.notices.name((named = tr.notice.setting));
  };
  name();
  session.subscribe(name);
}
addEventListener('storage', (event) => {
  if (event.key === SAVE || event.key === null) session.reload();
});
// Sen yokken: ayrılırken saat yazılıyor, dönünce birikene ve olaya bakılıyor.
document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? session.touch() : session.back()));
addEventListener('pagehide', () => session.touch());
addEventListener('pageshow', (event) => event.persisted && session.back());
if (__LITE2_SHELL__ && shell) {
  setBuzzer(shell.buzz);
  // Geri tuşu Escape gibi: en üstteki sayfa ya da seçim kapandıysa tuşu yutmuş oluyor.
  shell.onBack(() => !([...document.querySelectorAll('.sheet')].at(-1) ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
  const { notices } = shell;
  const ring = (list: Notice[]): void => void notices.set(list).catch(() => undefined);
  // Dönen oyuncuya eski haber gelmesin; uygulama kapatılıp açıldıysa da.
  ring([]);
  shell.onState((active) => {
    if (active) {
      ring([]);
      return session.back();
    }
    session.touch();
    void keeper?.save();
    if (!session.settings.notices) return;
    const { league = null } = kit?.sync.state ?? {};
    const joined = league && kit?.sync.api.account?.name ? { endsAt: league.endsAt, dayEndsAt: league.dayEndsAt, played: league.today === 'done' } : null;
    ring(noticePlan({ holding: session.holding, league: joined }, Date.now()));
  });
}

const root = createRoot(document.getElementById('root')!);
let kit: Kit | null = null;
const draw = (league: Kit | null): void => {
  kit = league;
  root.render(<App session={session} league={league} bell={shell?.notices} help={help} old={old} />);
};
draw(null);
if (__LITE2_SHELL__ && shell) {
  // Paketin CI'ı bu satırı bekliyor (apps/lite2-app/ci): perde kalktı, sahne çizildi. WebGL yoksa perde kalkmıyor.
  const look = (): unknown => requestAnimationFrame(document.querySelector('.splash') || !document.querySelector('.play, .sheet') ? look : () => console.info(`lite2:hazır ${lang()}`));
  look();
}
// Lig ayrı parça; adres verilmemiş yapımda (Pages, geçişe kadar) hiç yok: sekme de istek de.
if (__LITE2_LEAGUE__) {
  const load = (): void =>
    void import('./league').then(({ start }) => draw(start(__LITE2_LEAGUE__, session, shell?.platform))).catch(() => addEventListener('online', load, { once: true }));
  // Yedekten başka hesap da gelebiliyor: sunucuyla konuşma ondan sonra.
  void late.then(load);
}

// Paketin dosyaları zaten telefonda.
if (!__LITE2_SHELL__ && 'serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => void navigator.serviceWorker.register('sw.js').catch(() => undefined));
}
