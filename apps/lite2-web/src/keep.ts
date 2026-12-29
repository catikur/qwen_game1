/**
 * Telefon paketinde kaydın yedeği. iPhone yer açarken web deposunu
 * silebiliyor; yedek uygulamanın kendi deposunda (`shell.ts`) duruyor.
 */
/** Oyunun kaydı ve ligin hesabı. Eski Lite'ınkilerden (`lite.…`) ayrı: onlar geçişte okunuyor, silinmiyor (old.ts). */
export const SAVE = 'cf-lite2';
export const ACCOUNT = 'cf-lite2-account';

export interface Vault {
  get(key: string): Promise<string | null>;
  set(key: string, text: string): Promise<void>;
  remove(key: string): Promise<void>;
}
export type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Yedeğin okunamadığı açılıştan kalan işaret: ne tuttuğu hâlâ bilinmiyor. */
const UNREAD = 'cf-lite2-unread';
/** Kayıttaki satılmış şehirler. */
const cities = (text: string | null): number => {
  try {
    return JSON.parse(text!).holding.cities.length;
  } catch {
    return 0;
  }
};

/** Aynı holdingin (`root`) daha çok yazılmış kaydı mı. */
function ahead(text: string | null, own: string | null): boolean {
  try {
    const [a, b] = [JSON.parse(text!), JSON.parse(own!)];
    return a.root === b.root && a.step > (b.step ?? 0);
  } catch {
    return false;
  }
}

/**
 * Depo silinmişse yedeği geri koyuyor. Anahtarlardan biri bile duruyorsa depo
 * silinmemiştir: eksik olan (çıkılan hesap) oyuncunun kendi kararı. Telefon
 * oyunu bir işten hemen sonra kapattıysa web deposu son yazıları kaçırmış
 * olabiliyor: aynı holdingin yedeği ilerideyse o, hesabıyla birlikte. Yoksa
 * silinen hesap geri gelir, yeni adlandırılan sahipsiz kalırdı.
 *
 * Yanıt `false` ise yedeğin ne tuttuğu bilinmiyor: okunana kadar, sonraki
 * açılışlarda da üstüne yazılmamalı. O arada başlanan oyunda yedektekinden az
 * şehir satılmışsa yedek geri geliyor. İlk anahtar oyunun kaydı.
 *
 * Kayıt yerindeyse oyun yedeği en çok bir saniye bekliyor. Yavaş telefonda
 * yanıt sonra geliyor (`late`): ilerideyse ve oyuncu o arada bir şey
 * yapmadıysa kayıt artık yedekteki (true). `Keeper` bunu bekleyip yazıyor,
 * yoksa okunmamış son hamlelerin üstüne yazardı.
 */
export async function restore(shelf: Shelf, vault: Vault, keys: readonly string[], wait = 4000, late?: (taken: Promise<boolean>) => void): Promise<boolean> {
  try {
    const own = keys.map((key) => shelf.getItem(key));
    const put = (found: (string | null)[]): void =>
      found.forEach((text, i) => (text === null ? shelf.removeItem(keys[i]!) : shelf.setItem(keys[i]!, text)));
    const wiped = own.every((text) => text === null);
    const intact = !wiped && shelf.getItem(UNREAD) === null;
    const answer = Promise.all(keys.map((key) => vault.get(key))).catch(() => null);
    const within = (ms: number): Promise<(string | null)[] | null | undefined> => Promise.race([answer, new Promise<undefined>((done) => setTimeout(() => done(undefined), ms))]);
    const found = await within(intact ? Math.min(wait, 1000) : wait);
    if (intact) {
      const take = (list: typeof found): boolean => {
        const newer = !!list && ahead(list[0]!, own[0]!) && keys.every((key, i) => shelf.getItem(key) === own[i]);
        if (newer) put(list);
        return newer;
      };
      if (found === undefined) late?.(within(wait * 4).then(take).catch(() => false));
      else take(found);
      return true;
    }
    if (!found) {
      shelf.setItem(UNREAD, '1');
      return false;
    }
    if (wiped || cities(found[0]!) > cities(own[0]!)) put(found);
    shelf.removeItem(UNREAD);
    return true;
  } catch {
    return false;
  }
}

/**
 * Kaydı yedeğe geçiriyor: yalnız değişeni, hepsi aynı andan. Oyunun kaydı en
 * son: yedekteki ilerideyse yanındaki hesap ondan eski değil. Yazılamayan ve
 * ardındakiler bir sonrakinde yeniden deneniyor.
 */
export class Keeper {
  readonly #kept = new Map<string, string | null>();
  #last: Promise<void>;

  /** `after`: ilk yazma bundan sonra. */
  constructor(
    private readonly shelf: Shelf,
    private readonly vault: Vault,
    private readonly keys: readonly string[],
    after: Promise<unknown> = Promise.resolve(),
  ) {
    this.#last = after.then(() => undefined);
  }

  save(): Promise<void> {
    return (this.#last = this.#last.then(() => this.#save()));
  }

  async #save(): Promise<void> {
    try {
      const now = this.keys.map((key) => [key, this.shelf.getItem(key)] as const).reverse();
      for (const [key, text] of now) {
        if (this.#kept.get(key) === text) continue;
        await (text === null ? this.vault.remove(key) : this.vault.set(key, text));
        this.#kept.set(key, text);
      }
    } catch {
      // Yedek kapalı: oyun sürüyor.
    }
  }
}
