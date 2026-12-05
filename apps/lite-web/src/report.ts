/**
 * Sorun bildir (Tur 88): oyuncunun e-posta uygulaması hazır bir iletiyle
 * açılıyor. İçinde sürüm, platform, dil, hesap kimliğinin ilk 8 hanesi ve
 * Lite modelinin izi; Conforcus hesabı bu kimlikle buluyor. Oyun bir şey
 * göndermiyor: ileti oyuncunun kendi e-posta uygulamasından, oyuncu
 * gönderirse gidiyor. iOS'ta aynı ileti `ios-lite/App/Sources/Report.swift`'te.
 */
import { modelId } from '@capital/lite-model';
import type { Lang } from './lang';

export const SUPPORT_EMAIL = 'info@conforcus.com';

/**
 * Cihazın kısa adı: işletim sistemi ve sürümü, ayrıntısız (telefonun modeli
 * ve tarayıcının tam kimliği yok). Android'de Capacitor kabuğu.
 */
export function platformLabel(userAgent: string, native: boolean): string {
  const android = /Android (\d+(?:\.\d+)?)/.exec(userAgent);
  if (native) return android ? `Android ${android[1]} · app` : 'Android · app';
  if (android) return `web · Android ${android[1]}`;
  const ios = /(?:iPhone|CPU) OS (\d+)_(\d+)/.exec(userAgent);
  if (ios) return `web · iOS ${ios[1]}.${ios[2]}`;
  if (/Macintosh/.test(userAgent)) return 'web · macOS';
  if (/Windows/.test(userAgent)) return 'web · Windows';
  if (/CrOS/.test(userAgent)) return 'web · ChromeOS';
  if (/Linux/.test(userAgent)) return 'web · Linux';
  return 'web';
}

export interface ReportInfo {
  version: string;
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
    `CapitalForge Lite ${info.version} · ${info.platform}`,
    `${t('report.lang')}: ${info.lang} · ${t('report.account')}: ${id} · Model: ${modelId()}`,
  ].join('\n');
}

/** `mailto:` adresi (RFC 6068: satır sonu %0D%0A). */
export function reportMail(info: ReportInfo): string {
  const encode = (text: string) => encodeURIComponent(text.replace(/\n/g, '\r\n'));
  return `mailto:${SUPPORT_EMAIL}?subject=${encode(info.t('report.subject'))}&body=${encode(reportBody(info))}`;
}
