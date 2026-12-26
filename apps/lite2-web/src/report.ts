/**
 * Sorun bildir: oyuncunun e-posta uygulaması hazır bir iletiyle açılıyor.
 * Oyun bir şey göndermiyor; ileti oyuncu gönderirse gidiyor. Hesabı, içindeki
 * kimliğin ilk 8 hanesiyle Conforcus buluyor.
 */
import { lite2ModelId } from '@capital/lite2-model';
import { TEXTS, type Lang } from './text';

export const SUPPORT_EMAIL = 'info@conforcus.com';

/** Tarayıcının ek bilgisi. */
export interface Hints {
  /** `navigator.maxTouchPoints`: kendini Mac diye tanıtan iPad'i ayırıyor. */
  touchPoints?: number;
  /** `navigator.userAgentData`'dan: Chrome kimlikte Android sürümünü "10"da donduruyor. */
  platformVersion?: string | undefined;
}

/** Sistemin adı ve sürümü. Telefonun modeli ve tarayıcının tam kimliği girmiyor; bilinmeyen sürüm yazılmıyor. */
export function platformLabel(userAgent: string, shell: 'ios' | 'android' | null, hints: Hints = {}): string {
  const say = (name: string, version?: string): string => {
    const label = version ? `${name} ${version}` : name;
    return shell ? `${label} · app` : `web · ${label}`;
  };
  const android = /Android(?: (\d+)[\d.]*)?(?=[;)\s])/.exec(userAgent);
  if (shell === 'android' || android) return say('Android', /^\d+/.exec(hints.platformVersion ?? '')?.[0] ?? (/Android 10; K[;)]/.test(userAgent) ? undefined : android?.[1]));
  const ios = /(?:iPhone|CPU) OS (\d+)_(\d+)/.exec(userAgent);
  if (shell === 'ios' || ios) return say('iOS', ios ? `${ios[1]}.${ios[2]}` : undefined);
  if (/Macintosh/.test(userAgent)) {
    if (!hints.touchPoints || hints.touchPoints < 2) return say('macOS');
    const safari = /Version\/(\d+(?:\.\d+)?)/.exec(userAgent);
    return say('iPadOS', safari ? `(Safari ${safari[1]})` : undefined);
  }
  const other = { Windows: 'Windows', CrOS: 'ChromeOS', Linux: 'Linux' };
  for (const [mark, name] of Object.entries(other)) if (userAgent.includes(mark)) return say(name);
  return 'web';
}

/** `mailto:` adresi: önce oyuncunun yazacağı yer, altında bilgiler (RFC 6068: satır sonu %0D%0A). */
export function reportMail({ version, platform, account, lang }: { version: string; platform: string; account: string | null; lang: Lang }): string {
  const { report } = TEXTS[lang];
  const body = [report.prompt, '', '', '—', `CapitalForge Lite ${version} · ${platform}`, `${report.lang}: ${lang} · ${report.account}: ${account?.slice(0, 8) ?? report.none} · Model: ${lite2ModelId()}`].join('\r\n');
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(report.subject)}&body=${encodeURIComponent(body)}`;
}
