/**
 * Canlı sunucunun simülasyonu bu depodakiyle aynı mı (Tur 71).
 *
 * Sunucu gelen koşuyu kendi simülasyonuyla yeniden oynatıyor. İzi Pages'teki
 * oyununkinden farklıysa her yeni koşu 409 `sim` alıp cihazda bekliyor;
 * haftası kapanınca da tabloya giremiyor. Tur 56–70 boyunca canlı sunucu
 * Tur 55'te kaldı ve canlı denetim "çalışıyor" dedi, çünkü hiçbir uç sürümü
 * söylemiyordu. Denetim artık sunucunun izini (`GET /v1/seed/sim`) bu
 * deponun iziyle (`SERVER_REPLAY.sim()`, sunucunun kendi işlevi)
 * karşılaştırıyor. Komut satırı `sim-check.ts`.
 *
 * Tur 82: Lite modelinin izi de (`GET /v1/health`'in `lite` alanı, depoda
 * `modelId()`). Farklıysa web/Android'in eşitlemesi ve iOS'un gönderimi 409
 * `model` alıyor; alan yoksa sunucu Tur 82'den eski, istemcinin izini
 * denetlemiyor.
 */

export type SimCheck =
  | { status: 'same'; live: string }
  | { status: 'different'; live: string }
  /** Uç yok: Tur 71'den eski sunucu. */
  | { status: 'old' }
  | { status: 'unreachable'; detail: string };

export interface SimCheckOptions {
  /** Az önce dağıtıldıysa yeni sürümün yayılmasını bekle: deneme sayısı ve arası. */
  attempts?: number;
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Sunucunun izi; uç yoksa `old`, okunamazsa `unreachable`. Eski sunucu
 * tanımadığı yolu kimlik sorarak geri çeviriyor (401): uç herkese açık,
 * yeni sunucuda 401 olmuyor.
 */
async function liveSim(url: string, fetcher: typeof fetch): Promise<{ sim: string } | Extract<SimCheck, { status: 'old' | 'unreachable' }>> {
  let response: Response;
  try {
    response = await fetcher(`${url.replace(/\/+$/, '')}/v1/seed/sim`);
  } catch (error) {
    return { status: 'unreachable', detail: String(error) };
  }
  if (response.status === 401 || response.status === 404) return { status: 'old' };
  if (response.status !== 200) return { status: 'unreachable', detail: `HTTP ${response.status}` };
  const body = (await response.json().catch(() => null)) as { sim?: unknown } | null;
  return typeof body?.sim === 'string' ? { sim: body.sim } : { status: 'unreachable', detail: 'yanıtta iz yok' };
}

export async function simCheck(url: string, local: string, fetcher: typeof fetch = fetch, options: SimCheckOptions = {}): Promise<SimCheck> {
  const attempts = Math.max(1, options.attempts ?? 1);
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let result: SimCheck = { status: 'unreachable', detail: '' };
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const live = await liveSim(url, fetcher);
    result = 'sim' in live ? { status: live.sim === local ? 'same' : 'different', live: live.sim } : live;
    if (result.status === 'same') return result;
    if (attempt < attempts) await sleep(options.delayMs ?? 10_000);
  }
  return result;
}

const UPDATE = 'Sunucuyu güncelle: Actions → Lite lig sunucusu → Run workflow, ya da pnpm lite:league-bundle ile panelden (packages/lite-league/README.md).';

/**
 * Sonucun CI satırı ve çıkış kodu. Katı kipte (main'e birleşme, elle koşu)
 * eski sunucu hata: Pages'teki oyun o sunucuyla lige koşu gönderemiyor. PR'da
 * uyarı: PR'ın simülasyonu henüz hiçbir yerde yayında değil.
 */
export function simReport(result: SimCheck, local: string, strict: boolean): { line: string; code: number } {
  const level = strict ? '::error::' : '::warning::';
  switch (result.status) {
    case 'same':
      return { line: `Lig sunucusunun simülasyonu depodakiyle aynı (${local}).`, code: 0 };
    case 'different':
      return {
        line: `${level}Canlı sunucunun simülasyonu depodakinden farklı (canlı ${result.live}, depo ${local}): oyunun yeni koşuları 409 alıp cihazda bekliyor, haftası kapanınca tabloya giremiyor. ${UPDATE}`,
        code: strict ? 1 : 0,
      };
    case 'old':
      return {
        line: `${level}Canlı sunucu Tur 71'den eski: simülasyon izini söylemiyor, oyunun yeni koşularını büyük olasılıkla 409 ile geri çeviriyor. ${UPDATE}`,
        code: strict ? 1 : 0,
      };
    case 'unreachable':
      return { line: `::error::Lig sunucusunun simülasyon izi okunamadı: ${result.detail}`, code: 1 };
  }
}

// ------------------------------------------------------------ Lite modelinin izi (Tur 82)

export type LiteCheck =
  | { status: 'same'; live: string }
  | { status: 'different'; live: string }
  /** `lite` alanı yok: Tur 82'den eski sunucu. */
  | { status: 'old' }
  | { status: 'unreachable'; detail: string };

type Health = { ok?: unknown; lite?: unknown; lite2?: unknown; city?: unknown; opens?: unknown };

/** Sağlık yanıtı; okunamıyorsa nedeni. */
async function health(url: string, fetcher: typeof fetch): Promise<Health | { status: 'unreachable'; detail: string }> {
  let response: Response;
  try {
    response = await fetcher(`${url.replace(/\/+$/, '')}/v1/health`);
  } catch (error) {
    return { status: 'unreachable', detail: String(error) };
  }
  if (response.status !== 200) return { status: 'unreachable', detail: `HTTP ${response.status}` };
  const body = (await response.json().catch(() => null)) as Health | null;
  return body?.ok === true ? body : { status: 'unreachable', detail: 'yanıt sağlık yanıtı değil' };
}

/** Sağlık yanıtını `judge` beğenene (`same`) ya da denemeler bitene kadar soruyor. */
async function healthCheck<T extends { status: string }>(url: string, judge: (body: Health) => T, fetcher: typeof fetch, options: SimCheckOptions): Promise<T | { status: 'unreachable'; detail: string }> {
  const attempts = Math.max(1, options.attempts ?? 1);
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 1; ; attempt++) {
    const live = await health(url, fetcher);
    const result = 'status' in live ? live : judge(live);
    if (result.status === 'same' || attempt >= attempts) return result;
    await sleep(options.delayMs ?? 10_000);
  }
}

export function liteCheck(url: string, local: string, fetcher: typeof fetch = fetch, options: SimCheckOptions = {}): Promise<LiteCheck> {
  return healthCheck<LiteCheck>(url, ({ lite }) => (typeof lite !== 'string' ? { status: 'old' } : { status: lite === local ? 'same' : 'different', live: lite }), fetcher, options);
}

/** Sonucun CI satırı ve çıkış kodu: `simReport` gibi, katı kipte (main) fark ve eski sunucu hata, PR'da uyarı. */
export function liteReport(result: LiteCheck, local: string, strict: boolean): { line: string; code: number } {
  const level = strict ? '::error::' : '::warning::';
  switch (result.status) {
    case 'same':
      return { line: `Lig sunucusunun Lite modeli depodakiyle aynı (${local}).`, code: 0 };
    case 'different':
      return {
        line: `${level}Canlı sunucunun Lite modeli depodakinden farklı (canlı ${result.live}, depo ${local}): web/Android'in eşitlemesi ve iOS'un gönderimi 409 "model" alıyor, oyun cihazda bekliyor. ${UPDATE}`,
        code: strict ? 1 : 0,
      };
    case 'old':
      return {
        line: `${level}Canlı sunucu Tur 82'den eski: Lite modelinin izini söylemiyor ve istemcininkini denetlemiyor (model değişirse web/Android'in oyunu sessizce düzeltilir). ${UPDATE}`,
        code: strict ? 1 : 0,
      };
    case 'unreachable':
      return { line: `::error::Lig sunucusunun Lite modeli okunamadı: ${result.detail}`, code: 1 };
  }
}

// ------------------------------------------------------------ Lite 2 modelinin izi (Tur 128)

/** `closed`: iz farklı ama Lite 2'nin ligi o sunucuda oyunculara kapalı ve açılacağı gün (`opens`) yok. */
export type CityCheck = LiteCheck | { status: 'closed'; live: string };

export function cityCheck(url: string, local: string, fetcher: typeof fetch = fetch, options: SimCheckOptions = {}): Promise<CityCheck> {
  const judge = ({ lite2, city, opens }: Health): CityCheck =>
    typeof lite2 !== 'string' ? { status: 'old' } : { status: lite2 === local ? 'same' : city === 1 || opens ? 'different' : 'closed', live: lite2 };
  return healthCheck(url, judge, fetcher, options);
}

/** Kapalı ligde fark kimseyi etkilemiyor: yalnız bilgi satırı. Açıkken ya da açılacağı gün belliyken `liteReport` gibi. */
export function cityReport(result: CityCheck, local: string, strict: boolean): { line: string; code: number } {
  switch (result.status) {
    case 'same':
      return { line: `Lig sunucusunun Lite 2 modeli depodakiyle aynı (${local}).`, code: 0 };
    case 'closed':
      return { line: `::notice::Canlı sunucunun Lite 2 modeli depodakinden farklı (canlı ${result.live}, depo ${local}); Lite 2'nin ligi oyunculara kapalı, kimse etkilenmiyor. Açmadan önce sunucuyu dağıt.`, code: 0 };
    case 'old':
      return { line: "::notice::Canlı sunucu Tur 128'den eski: Lite 2'nin ligini bilmiyor. Lig açılmadan önce sunucuyu dağıt.", code: 0 };
    case 'different':
      return {
        line: `${strict ? '::error::' : '::warning::'}Canlı sunucunun Lite 2 modeli depodakinden farklı (canlı ${result.live}, depo ${local}): Lite 2'nin eşitlemesi ve lig hakları 409 "model" alıp cihazda bekliyor. ${UPDATE}`,
        code: strict ? 1 : 0,
      };
    case 'unreachable':
      return { line: `::error::Lig sunucusunun Lite 2 modeli okunamadı: ${result.detail}`, code: 1 };
  }
}
