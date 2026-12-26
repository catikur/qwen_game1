/** Etkin dil. `tr` ekranların okuduğu sözlük: adı ilk dilden kaldı, dil değişince o dilinki oluyor. */
import { LANGS, LANG_NAMES, formatOf, type Format, type Lang } from './format';
import { german } from './de';
import { english } from './en';
import { turkish, type Text } from './tr';

export type { Lang, Text };
export { LANGS, LANG_NAMES };
export const TEXTS: Record<Lang, Text> = { tr: turkish, en: english, de: german };

let active: Lang = 'tr';
let format: Format = formatOf(active);
export let tr: Text = TEXTS[active];

export const lang = (): Lang => active;
export function setLang(next: Lang): void {
  active = next;
  format = formatOf(next);
  tr = TEXTS[next];
}

/** Cihazın ilk dili; Türkçe ya da Almanca değilse İngilizce. */
export function deviceLang(list: readonly string[] = navigator.languages): Lang {
  const code = (list[0] ?? '').slice(0, 2).toLowerCase();
  return code === 'tr' || code === 'de' ? code : 'en';
}

export const money = (x: number): string => format.money(x);
export const count = (x: number): string => format.count(x);
export const signed = (x: number): string => format.signed(x);
export const percent = (x: number): string => format.percent(x);
export const times = (x: number): string => format.times(x);
export const until = (at: number, now: number): string => format.until(at, now);
