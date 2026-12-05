/** Oyuncu tercihleri: tarayıcıda (localStorage). Senaryo modunda hiçbir şey okunmuyor ve yazılmıyor. */
import { deviceLang, setLang, type Lang } from './l10n';
import { setColorBlind } from './theme';

export type LanguageChoice = 'system' | 'tr' | 'en' | 'de';
export const LANGUAGES: readonly LanguageChoice[] = ['system', 'tr', 'en', 'de'];
export type AppearanceChoice = 'system' | 'day' | 'night';
/** Tur 83: yazı boyu. Web'de arayüz (şehir çizimi dışında) bu oranla büyüyor; tarayıcının yakınlaştırması ayrıca. */
export type TextSizeChoice = 'normal' | 'large' | 'larger';
/** Tur 83: renk körlüğüne uygun palet (zincir renkleri, iyi ve kötü). */
export type PaletteChoice = 'standard' | 'colorblind';
/** Tur 83: hareket. `system`: tarayıcının/cihazın "hareketi azalt" ayarı. */
export type MotionChoice = 'system' | 'reduce';
/** Tur 83: ses düzeyi (ses açıkken). */
export type VolumeChoice = 'low' | 'medium' | 'high';

export const TEXT_SCALE: Record<TextSizeChoice, number> = { normal: 1, large: 1.15, larger: 1.3 };
export const VOLUME_LEVEL: Record<VolumeChoice, number> = { low: 0.3, medium: 0.6, high: 1 };

export interface Settings {
  language: LanguageChoice;
  appearance: AppearanceChoice;
  sound: boolean;
  haptics: boolean;
  /** Android: yerel bildirimler (kasa doldu, meclis, rakip). */
  notifications: boolean;
  /** Bildirim izni oyunda bir kez önerildi mi. */
  notificationsOffered: boolean;
  textSize: TextSizeChoice;
  palette: PaletteChoice;
  motion: MotionChoice;
  volume: VolumeChoice;
}

const KEY = 'lite.settings';
export const DEFAULT_SETTINGS: Settings = {
  language: 'system',
  appearance: 'system',
  sound: true,
  haptics: true,
  notifications: false,
  notificationsOffered: false,
  textSize: 'normal',
  palette: 'standard',
  motion: 'system',
  volume: 'high',
};

/** Kayıtlı tercihte bilinmeyen değer (eski ya da bozuk kayıt): varsayılan. */
function valid(settings: Settings): Settings {
  const out = { ...settings };
  if (!LANGUAGES.includes(out.language)) out.language = DEFAULT_SETTINGS.language;
  if (!(out.textSize in TEXT_SCALE)) out.textSize = DEFAULT_SETTINGS.textSize;
  if (out.palette !== 'standard' && out.palette !== 'colorblind') out.palette = DEFAULT_SETTINGS.palette;
  if (out.motion !== 'system' && out.motion !== 'reduce') out.motion = DEFAULT_SETTINGS.motion;
  if (!(out.volume in VOLUME_LEVEL)) out.volume = DEFAULT_SETTINGS.volume;
  return out;
}

export function loadSettings(ephemeral: boolean): Settings {
  if (ephemeral) return { ...DEFAULT_SETTINGS };
  try {
    return valid({ ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings, ephemeral: boolean): void {
  if (ephemeral) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // özel pencere: tercih bu oturumla sınırlı
  }
}

export function langOf(choice: LanguageChoice): Lang {
  return choice === 'system' ? deviceLang() : choice;
}

/** Görünüm, dil ve erişilebilirlik tercihlerini belgeye uygula. */
export function applySettings(settings: Settings): void {
  setLang(langOf(settings.language));
  setColorBlind(settings.palette === 'colorblind');
  const root = document.documentElement;
  if (settings.appearance === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', settings.appearance);
  // Tur 83: arayüzün ölçeği (styles.css `--ui-zoom`), palet ve hareket.
  root.style.setProperty('--ui-zoom', String(TEXT_SCALE[settings.textSize]));
  if (settings.palette === 'colorblind') root.setAttribute('data-palette', 'colorblind');
  else root.removeAttribute('data-palette');
  if (settings.motion === 'reduce') root.setAttribute('data-motion', 'reduce');
  else root.removeAttribute('data-motion');
}

/** Hareket azaltılmış mı: tercih ya da tarayıcının/cihazın ayarı. */
export function reducedMotion(settings: Settings): boolean {
  if (settings.motion === 'reduce') return true;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Şu an gece mi (şehir çizimi ve tuval renkleri için). */
export function isNight(settings: Settings): boolean {
  if (settings.appearance !== 'system') return settings.appearance === 'night';
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
}
