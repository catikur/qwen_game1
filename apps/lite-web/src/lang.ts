/**
 * Etkin dil. Üç dil: Türkçe (varsayılan), İngilizce ve Almanca (Tur 84).
 * Sözlüklerden ayrı: biçim (`format.ts`) ve testler sözlüğü yüklemeden okuyor.
 */
export type Lang = 'tr' | 'en' | 'de';

export const LOCALES: Record<Lang, string> = { tr: 'tr-TR', en: 'en-US', de: 'de-DE' };

/** Cihazın ilk dili: Türkçe ya da Almanca değilse İngilizce. */
export function deviceLang(): Lang {
  const code = (typeof navigator !== 'undefined' ? navigator.languages?.[0] ?? navigator.language : 'tr').slice(0, 2).toLowerCase();
  return code === 'tr' ? 'tr' : code === 'de' ? 'de' : 'en';
}

let current: Lang = deviceLang();

export function setLang(lang: Lang): void {
  current = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

export function lang(): Lang {
  return current;
}
