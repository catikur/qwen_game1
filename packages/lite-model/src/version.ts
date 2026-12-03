/**
 * CapitalForge Lite — modelin izi (Tur 82).
 *
 * Sunucu web ve Android'in hamle günlüğünü kendi modeliyle yeniden oynatıyor,
 * iOS'un raporunu ve kaydını kendi modeliyle sınıyor. İstemci her istekte
 * modelinin izini söylüyor (`<sürüm>.<iz>`, `modelId`); sunucu kendisininkiyle
 * karşılaştırıyor ve uyuşmazlıkta 409 `model` dönüyor: `reason: 'client'`
 * istemci eski (güncellenmeli), `reason: 'server'` sunucu eski (dağıtılmalı;
 * istemci günlüğü saklayıp bekliyor). `/v1/health` da sunucunun izini söylüyor.
 *
 * İz, modelin davranışının özeti: Swift eşitlik fikstürleri ve eşitlemenin
 * sabitleriyle örnek bir oynatma (`test/fingerprint.ts`). Model, içerik ya da
 * eşitleme değişince `test/version.test.ts` kırmızı: sürüm bir artıyor, iz
 * yenisi oluyor, yayımlanmış sürümlerin listesine ekleniyor. Swift'teki sabit
 * (`LiteLeague.modelVersion`) fikstürün `model` alanıyla denetleniyor.
 *
 * Dağıtım sırası: önce sunucu, sonra web ve Android, en son iOS
 * (`docs/YAYIN.md` §4).
 */
export interface LiteModelId {
  /** Her model değişikliğinde bir artıyor. */
  version: number;
  /** Davranışın özeti: 16 onaltılık hane. */
  fingerprint: string;
}

export const LITE_MODEL: LiteModelId = { version: 1, fingerprint: '715b431c8dd229da' };

/** İstekteki biçim: `1.0123456789abcdef`. */
export function modelId(model: LiteModelId = LITE_MODEL): string {
  return `${model.version}.${model.fingerprint}`;
}
