/**
 * Üç dil: Türkçe (varsayılan), İngilizce ve Almanca (Tur 84). Sözlükler iOS
 * uygulamasının `L10n.swift`'inden (`virtual:l10n`, vite.config.ts); web'e
 * ve Android'e özgü farklar `l10nWeb.ts`'de. Biçim belirteçleri Swift'inkiler:
 * %@, %ld, %d, %.Nf, %%. Almancada eksik anahtar İngilizceden, o da yoksa
 * Türkçeden geliyor.
 */
import { de as deBase, en as enBase, tr as trBase } from 'virtual:l10n';
import type { ActiveEvent, ChainId, DistrictId, GoalKind, PolicyKind, Stage } from '@capital/lite-model';
import { LOCALES, lang, type Lang } from './lang';
import { ANDROID, WEB } from './l10nWeb';

export { deviceLang, lang, setLang, type Lang } from './lang';

const android = (globalThis as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.() === 'android';

const base: Record<Lang, Record<string, string>> = { tr: trBase, en: enBase, de: deBase };
const tables = Object.fromEntries(
  (Object.keys(base) as Lang[]).map((code) => [code, { ...base[code], ...WEB[code], ...(android ? ANDROID[code] : {}) }]),
) as Record<Lang, Record<string, string>>;

/** Büyük harf: Türkçede "i" → "İ", Almancada "ß" → "SS". */
export function upper(text: string): string {
  return text.toLocaleUpperCase(LOCALES[lang()]);
}

/** Swift `String(format:)` karşılığı (kullandığımız belirteçler). */
export function format(pattern: string, args: ReadonlyArray<string | number>): string {
  let index = 0;
  return pattern.replace(/%(%|@|l{0,2}d|\.(\d+)f)/g, (match, kind: string, digits?: string) => {
    if (kind === '%') return '%';
    const value = args[index++];
    if (value === undefined) return match;
    if (kind === '@') return String(value);
    if (digits !== undefined) return Number(value).toFixed(Number(digits));
    return String(Math.trunc(Number(value)));
  });
}

export function t(key: string, ...args: Array<string | number>): string {
  const current = lang();
  const pattern = tables[current][key] ?? (current === 'de' ? tables.en[key] : undefined) ?? tables.tr[key] ?? key;
  return args.length === 0 ? pattern : format(pattern, args);
}

export const chainName = (id: ChainId) => t(`chain.${id}`);
export const stageName = (chain: ChainId, stage: Stage) => t(`stage.${chain}.${stage}`);
export const stageRole = (stage: Stage) => t(`role.${stage}`);
export const districtName = (id: DistrictId) => t(`district.${id}`);
export const policyTitle = (kind: PolicyKind) => t(`policy.${kind}`);
export const policyBody = (kind: PolicyKind) => t(`policy.${kind}.body`);
export const goalTitle = (kind: GoalKind) => t(`goal.${kind}`);

export function eventTitle(event: ActiveEvent): string {
  if (event.kind === 'strike' && event.chain) return t('event.strike', chainName(event.chain));
  return t(`event.${event.kind}`);
}

export function eventBody(event: ActiveEvent): string {
  if (event.kind === 'strike' && event.chain) return t('event.strike.body', stageName(event.chain, 2));
  return t(`event.${event.kind}.body`);
}
