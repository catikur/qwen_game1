/**
 * Telefon paketi (Capacitor): geri tuşu, uygulamanın öne ve arkaya geçişi,
 * kaydın yedeği, iPhone'un titreşimi, yerel bildirimler. Yalnız paketin
 * yapımında yükleniyor (`VITE_LITE2_SHELL`); web'de bu dosyadan hiçbir şey yok.
 */
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import type { Vault } from './keep';
import type { Notice, NoticeId } from './notices';
import type { Sound } from './sound';

export interface Shell {
  readonly platform: 'ios' | 'android';
  /** Kurulu paketin sürümü ve yapı numarası: "0.8.0 (3017)". */
  readonly version: () => Promise<string>;
  readonly vault: Vault;
  /** iPhone: Haptics. Android'de null: orada tarayıcının `vibrate`'i kalıpları da biliyor. */
  readonly buzz: ((sound: Sound) => void) | null;
  /** Geri tuşu: `close` kapatacak bir şey bulamazsa uygulama arka plana geçiyor. */
  onBack(close: () => boolean): void;
  onState(fn: (active: boolean) => void): void;
  readonly notices: {
    state(): Promise<'granted' | 'denied' | 'prompt'>;
    /** İzni istiyor; verildi mi? */
    ask(): Promise<boolean>;
    /** Kurulu olanların ve ekranda duranların yerine bunlar. */
    set(list: readonly Notice[]): Promise<void>;
    /** Android'in ayarlarında bildirim kanalının adı. Eklenti her açılışta "Default" yazıyor. */
    name(text: string): void;
  };
}

const IDS: Record<NoticeId, number> = { meter: 1, day: 2, week: 3 };
const FEEL: Partial<Record<Sound, ImpactStyle | NotificationType>> = {
  build: ImpactStyle.Medium,
  news: ImpactStyle.Medium,
  grow: ImpactStyle.Light,
  link: ImpactStyle.Light,
  chain: NotificationType.Success,
  sold: NotificationType.Success,
  rival: NotificationType.Warning,
  refuse: NotificationType.Warning,
};
const quietly = (done: Promise<unknown>): void => void done.catch(() => undefined);

function feel(sound: Sound): void {
  const kind = FEEL[sound];
  if (!kind) return;
  if (kind === NotificationType.Success || kind === NotificationType.Warning) quietly(Haptics.notification({ type: kind }));
  else quietly(Haptics.impact({ style: kind as ImpactStyle }));
}

/** Kurma ve silme sırayla: hızla dönen oyuncunun silmesi, süren kurmanın önüne geçmesin. */
let last: Promise<void> = Promise.resolve();
async function schedule(list: readonly Notice[]): Promise<void> {
  const ids = Object.values(IDS);
  await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });
  // Ekranda duran eski haber de: dönen oyuncu sermayeyi topladıktan sonra "seni bekliyor" demesin.
  await LocalNotifications.removeDeliveredNotificationsById({ ids }).catch(() => undefined);
  // İzin telefonun ayarlarından geri alınmış olabilir.
  if (!list.length || (await LocalNotifications.checkPermissions()).display !== 'granted') return;
  await LocalNotifications.schedule({
    // Tam saat istenince Android 12'den beri eklenti ayar ekranı açmaya çalışıyor, uygulama arka plandayken hiçbir şey kurmuyor.
    notifications: list.map(({ id, at, title, body }) => ({ id: IDS[id], title, body, isExactNotification: false, schedule: { at: new Date(at), allowWhileIdle: true } })),
  });
}

/** Tarayıcıda (paketin yapımı orada da açılıyor) null. */
export function openShell(): Shell | null {
  const platform = Capacitor.getPlatform();
  if (platform !== 'ios' && platform !== 'android') return null;
  return {
    platform,
    version: async () => {
      const { version, build } = await App.getInfo();
      return `${version} (${build})`;
    },
    vault: {
      get: async (key) => (await Preferences.get({ key })).value,
      set: (key, value) => Preferences.set({ key, value }),
      remove: (key) => Preferences.remove({ key }),
    },
    buzz: platform === 'ios' ? feel : null,
    onBack: (close) => quietly(App.addListener('backButton', () => void (close() || quietly(App.minimizeApp())))),
    onState: (fn) => quietly(App.addListener('appStateChange', ({ isActive }) => fn(isActive))),
    notices: {
      async state() {
        const { display } = await LocalNotifications.checkPermissions();
        return display === 'granted' || display === 'denied' ? display : 'prompt';
      },
      ask: async () => (await LocalNotifications.requestPermissions()).display === 'granted',
      set: (list) => (last = last.catch(() => undefined).then(() => schedule(list))),
      // 3: olağan önem. Var olan kanalın yalnız adı değişiyor; oyuncunun ayarları duruyor.
      name: (text) => void (platform === 'android' && quietly(LocalNotifications.createChannel({ id: 'default', name: text, importance: 3 }))),
    },
  };
}
