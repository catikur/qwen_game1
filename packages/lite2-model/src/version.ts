/**
 * Lite 2 modelinin izi (Tur 128).
 *
 * Sunucu haftanın şehrini ve holdingin günlüğünü kendi modeliyle oynatıyor.
 * İstemci her istekte izini söylüyor; uyuşmazlıkta sunucu 409 `model` dönüyor:
 * `reason: 'client'` oyun eski, `reason: 'server'` sunucu eski. İki durumda da
 * günlük cihazda bekliyor. `/v1/health`in `lite2` alanı sunucununkini söylüyor.
 *
 * İz `test/fingerprint.ts`'ten: her baskının oyunları, haftalar ve holding.
 */
export interface Lite2ModelId {
  /** Her model değişikliğinde bir artıyor. */
  version: number;
  /** Davranışın özeti: 16 onaltılık hane. */
  fingerprint: string;
}

export const LITE2_MODEL: Lite2ModelId = { version: 1, fingerprint: '048c9208f8878fea' };

/** İstekteki biçim: `1.0123456789abcdef`. */
export function lite2ModelId(model: Lite2ModelId = LITE2_MODEL): string {
  return `${model.version}.${model.fingerprint}`;
}
