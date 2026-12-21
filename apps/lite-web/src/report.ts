/**
 * Sorun bildir (Tur 88): oyuncunun e-posta uygulaması hazır bir iletiyle
 * açılıyor. İçinde sürüm (Android uygulamasında yapı numarasıyla, Tur 113),
 * platform, dil, hesap kimliğinin ilk 8 hanesi ve Lite modelinin izi;
 * Conforcus hesabı bu kimlikle buluyor. Oyun bir şey
 * göndermiyor: ileti oyuncunun kendi e-posta uygulamasından, oyuncu
 * gönderirse gidiyor. iOS'ta aynı ileti `ios-lite/App/Sources/Report.swift`'te.
 */
import { modelId } from '@capital/lite-model';
import type { Lang } from './lang';

export const SUPPORT_EMAIL = 'info@conforcus.com';

/** Tarayıcının bilinen ek bilgisi (`navigator`): dokunma noktası ve, Chromium'da, gerçek sistem sürümü. */
export interface DeviceHints {
  /** `navigator.maxTouchPoints`: iPad'in Safari'si kendini Mac diye tanıtıyor, ayıran bu. */
  touchPoints?: number;
  /** `navigator.userAgentData`'nın `platformVersion`'ı (ör. "15.0.0"); Chrome kimlikte sürümü "10"da donduruyor. */
  platformVersion?: string;
}

/**
 * Cihazın kısa adı: işletim sistemi ve sürümü, ayrıntısız (telefonun modeli
 * ve tarayıcının tam kimliği yok). Android'de Capacitor kabuğu.
 *
 * Bugbot #118: Chrome ve WebView tarayıcı kimliğini kısaltıyor ("Android 10;
 * K)", uygulamada "Android 10; K; wv)"): sürüm oradan okunmuyor, varsa
 * `platformVersion`'dan, yoksa yanlış yazmak yerine hiç yazılmıyor. Sürüm
 * yalnız ana sayı ("8.1.0" → 8). iPad'in Safari'si (ve masaüstü görünümündeki
 * iPhone) "Macintosh" diyor; dokunmatik "Mac" iOS/iPadOS sayılıyor, sürüm
 * yerine Safari'ninki.
 */
export function platformLabel(userAgent: string, native: boolean, hints: DeviceHints = {}): string {
  const android = /Android(?: (\d+)[\d.]*)?(?=[;)\s])/.exec(userAgent);
  const frozen = /Android 10; K[;)]/.test(userAgent);
  const hinted = hints.platformVersion ? /^(\d+)/.exec(hints.platformVersion)?.[1] : undefined;
  const androidVersion = hinted ?? (android?.[1] && !frozen ? android[1] : undefined);
  if (native) return androidVersion ? `Android ${androidVersion} · app` : 'Android · app';
  if (android) return androidVersion ? `web · Android ${androidVersion}` : 'web · Android';
  const ios = /(?:iPhone|CPU) OS (\d+)_(\d+)/.exec(userAgent);
  if (ios) return `web · iOS ${ios[1]}.${ios[2]}`;
  if (/Macintosh/.test(userAgent)) {
    if ((hints.touchPoints ?? 0) > 1) {
      const safari = /Version\/(\d+(?:\.\d+)?)/.exec(userAgent);
      return safari ? `web · iOS/iPadOS (Safari ${safari[1]})` : 'web · iOS/iPadOS';
    }
    return 'web · macOS';
  }
  if (/Windows/.test(userAgent)) return 'web · Windows';
  if (/CrOS/.test(userAgent)) return 'web · ChromeOS';
  if (/Linux/.test(userAgent)) return 'web · Linux';
  return 'web';
}

export interface ReportInfo {
  version: string;
  /**
   * Uygulamanın yapı numarası (Tur 113): Android'de versionCode. Kapalı testte
   * aynı sürümün birden çok yapısı oluyor; iOS'ta CFBundleVersion zaten
   * iletide. Tarayıcıda yok (`null`).
   */
  build?: string | null;
  platform: string;
  /** Hesap kimliği; iletiye yalnız ilk 8 hanesi giriyor. */
  account: string | null;
  lang: Lang;
  /** Oyunun sözlüğü (`l10n.ts`'in `t`'si; testler sözlüğü `L10n.swift`'ten veriyor). */
  t: (key: string) => string;
}

/** İletinin gövdesi: önce oyuncunun yazacağı yer, sonra bilgiler (iOS ile aynı satırlar). */
export function reportBody(info: ReportInfo): string {
  const { t } = info;
  const id = info.account ? info.account.slice(0, 8) : t('report.noAccount');
  return [
    t('report.prompt'),
    '',
    '',
    '—',
    `CapitalForge Lite ${info.version}${info.build ? ` (${info.build})` : ''} · ${info.platform}`,
    `${t('report.lang')}: ${info.lang} · ${t('report.account')}: ${id} · Model: ${modelId()}`,
  ].join('\n');
}

/** `mailto:` adresi (RFC 6068: satır sonu %0D%0A). */
export function reportMail(info: ReportInfo): string {
  const encode = (text: string) => encodeURIComponent(text.replace(/\n/g, '\r\n'));
  return `mailto:${SUPPORT_EMAIL}?subject=${encode(info.t('report.subject'))}&body=${encode(reportBody(info))}`;
}
