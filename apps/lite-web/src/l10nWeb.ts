/**
 * Web ve Android'e özgü cümleler: iOS'un sözlüğünü (`L10n.swift`) eziyor.
 * Her dilde aynı anahtarlar (test: `apps/lite-web/test/l10n.test.ts`).
 */
import type { Lang } from './lang';

/** Web ve Android'de iOS'a özgü cümleler. */
const trWeb: Record<string, string> = {
  'settings.notifications.denied': 'Bildirim izni kapalı. Tarayıcının site ayarlarından açabilirsin.',
  'sync.corrected': 'Oyun sunucuyla eşitlendi.',
  'sync.replaced': 'Oyun başka cihazda ilerlemiş; oradan devam ediyorsun.',
  'sync.signedOut': 'Hesap silinmiş; yeni bir oyun başladı.',
  'sync.connecting': 'Sunucuya bağlanıyor…',
  'sync.offline': 'Çevrimdışı',
  'sync.offlineBody': 'oyun bu cihazda sürüyor ve kaydediliyor; internet gelince eşitlenir.',
  'sync.backOnline': 'İnternet geldi; çevrimdışı ilerlemen eşitlendi.',
  // Tur 82: sunucuyla model farkı (409 `model`).
  'sync.modelClient': 'Yeni sürüm var',
  'sync.modelClientWeb': 'sayfayı yenile; ilerlemen bu cihazda saklı, yenileyince eşitlenir.',
  'sync.modelClientApp': 'uygulamayı Google Play\'den güncelle; ilerlemen bu cihazda saklı, güncelleyince eşitlenir.',
  'sync.modelServer': 'Sunucu güncelleniyor',
  'sync.modelServerBody': 'oyun bu cihazda sürüyor ve kaydediliyor; sunucu hazır olunca eşitlenir.',
  'sync.reload': 'Yenile',
  'league.error.update': 'Lig için oyunun yeni sürümü gerekiyor: sayfayı yenile. İlerlemen bu cihazda saklı.',
  'league.error.serverUpdating': 'Lig sunucusu güncelleniyor; biraz sonra yeniden dene.',
  'league.joinBody': 'Oyunun sunucuda kayıtlı. Bir şirket adı seçince haftalık ligde ve yıldız tablosunda görünürsün.',
  'league.deleteBody': 'Adın, puanların, özel lig üyeliklerin ve oyun kaydın sunucudan kalıcı olarak silinir; bu cihazda oyun baştan başlar.',
  'instance.title': 'Oyun başka bir pencerede açık',
  'instance.body': 'Aynı oyun iki yerde birden oynanmasın diye burada durdu. İlerlemen kayıtlı.',
  'instance.resume': 'Burada devam et',
};
const enWeb: Record<string, string> = {
  'settings.notifications.denied': 'Notifications are off. Turn them on in your browser’s site settings.',
  'sync.corrected': 'Your game was synced with the server.',
  'sync.replaced': 'Your game moved ahead on another device; continuing from there.',
  'sync.signedOut': 'The account was deleted; a new game has started.',
  'sync.connecting': 'Connecting to the server…',
  'sync.offline': 'Offline',
  'sync.offlineBody': 'the game keeps going and saving on this device, and syncs when you’re back online.',
  'sync.backOnline': 'Back online; your offline progress was synced.',
  'sync.modelClient': 'New version available',
  'sync.modelClientWeb': 'reload the page; your progress is kept on this device and syncs after the reload.',
  'sync.modelClientApp': 'update the app from Google Play; your progress is kept on this device and syncs after the update.',
  'sync.modelServer': 'Server update in progress',
  'sync.modelServerBody': 'the game keeps going and saving on this device, and syncs once the server is ready.',
  'sync.reload': 'Reload',
  'league.error.update': 'The league needs the new version of the game: reload the page. Your progress is kept on this device.',
  'league.error.serverUpdating': 'The league server is being updated; try again in a bit.',
  'league.joinBody': 'Your game is saved on the server. Pick a company name to appear in the weekly league and the stars leaderboard.',
  'league.deleteBody': 'Your name, scores, private league memberships and game save are permanently removed from the server; the game starts over on this device.',
  'instance.title': 'The game is open in another window',
  'instance.body': 'It paused here so the same game isn’t played in two places at once. Your progress is saved.',
  'instance.resume': 'Continue here',
};

const deWeb: Record<string, string> = {
  'settings.notifications.denied': 'Benachrichtigungen sind aus. Schalte sie in den Website-Einstellungen deines Browsers ein.',
  'sync.corrected': 'Dein Spiel wurde mit dem Server abgeglichen.',
  'sync.replaced': 'Auf einem anderen Gerät ging dein Spiel weiter; es geht von dort aus weiter.',
  'sync.signedOut': 'Das Konto wurde gelöscht; ein neues Spiel hat begonnen.',
  'sync.connecting': 'Verbindung zum Server…',
  'sync.offline': 'Offline',
  'sync.offlineBody': 'das Spiel läuft auf diesem Gerät weiter und wird gespeichert; es wird abgeglichen, sobald du wieder online bist.',
  'sync.backOnline': 'Wieder online; dein Offline-Fortschritt wurde abgeglichen.',
  'sync.modelClient': 'Neue Version verfügbar',
  'sync.modelClientWeb': 'lade die Seite neu; dein Fortschritt bleibt auf diesem Gerät und wird nach dem Neuladen abgeglichen.',
  'sync.modelClientApp': 'aktualisiere die App bei Google Play; dein Fortschritt bleibt auf diesem Gerät und wird nach dem Update abgeglichen.',
  'sync.modelServer': 'Server-Update läuft',
  'sync.modelServerBody': 'das Spiel läuft auf diesem Gerät weiter und wird gespeichert; es wird abgeglichen, sobald der Server bereit ist.',
  'sync.reload': 'Neu laden',
  'league.error.update': 'Die Liga braucht die neue Version des Spiels: Lade die Seite neu. Dein Fortschritt bleibt auf diesem Gerät.',
  'league.error.serverUpdating': 'Der Ligaserver wird aktualisiert; versuch es gleich noch einmal.',
  'league.joinBody': 'Dein Spiel ist auf dem Server gespeichert. Wähl einen Firmennamen, um in der Wochenliga und der Sterne-Bestenliste zu erscheinen.',
  'league.deleteBody': 'Dein Name, deine Punkte, deine privaten Ligen und dein Spielstand werden endgültig vom Server gelöscht; auf diesem Gerät beginnt das Spiel von vorn.',
  'instance.title': 'Das Spiel ist in einem anderen Fenster offen',
  'instance.body': 'Es wurde hier angehalten, damit dasselbe Spiel nicht an zwei Orten gleichzeitig läuft. Dein Fortschritt ist gespeichert.',
  'instance.resume': 'Hier weiterspielen',
};

/** Android kabuğu (L11): telefona özgü cümleler. */
const trAndroid: Record<string, string> = {
  'settings.notifications.denied': 'Bildirim izni kapalı. Telefonun Ayarlar → Uygulamalar → CapitalForge Lite → Bildirimler bölümünden açabilirsin.',
  'league.error.update': 'Lig için uygulamanın yeni sürümü gerekiyor; Google Play\'den güncelle. İlerlemen bu cihazda saklı.',
};
const enAndroid: Record<string, string> = {
  'settings.notifications.denied': 'Notifications are off. Turn them on in your phone’s Settings → Apps → CapitalForge Lite → Notifications.',
  'league.error.update': 'The league needs the new version of the app; update it from Google Play. Your progress is kept on this device.',
};
const deAndroid: Record<string, string> = {
  'settings.notifications.denied': 'Benachrichtigungen sind aus. Schalte sie in den Einstellungen deines Telefons ein: Apps → CapitalForge Lite → Benachrichtigungen.',
  'league.error.update': 'Die Liga braucht die neue Version der App; aktualisiere sie bei Google Play. Dein Fortschritt bleibt auf diesem Gerät.',
};

export const WEB: Record<Lang, Record<string, string>> = { tr: trWeb, en: enWeb, de: deWeb };
export const ANDROID: Record<Lang, Record<string, string>> = { tr: trAndroid, en: enAndroid, de: deAndroid };
