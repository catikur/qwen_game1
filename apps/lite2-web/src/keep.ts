/**
 * Telefon paketinde kaydın yedeği. iPhone yer açarken web deposunu
 * silebiliyor; yedek uygulamanın kendi deposunda (`shell.ts`) duruyor.
 */
/** Oyunun kaydı ve ligin hesabı. Bugünkü Lite'ınkilerden (`cf-lite-…`) ayrı: iki oyun geçişe kadar yan yana. */
export const SAVE = 'cf-lite2';
export const ACCOUNT = 'cf-lite2-account';

export interface Vault {
  get(key: string): Promise<string | null>;
  set(key: string, text: string): Promise<void>;
  remove(key: string): Promise<void>;
}
export type Shelf = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Depo silinmişse yedeği geri koyuyor. Anahtarlardan biri bile duruyorsa depo
 * silinmemiştir: eksik olan (çıkılan hesap) oyuncunun kendi kararı. Yanıt
 * `false` ise yedeğin ne tuttuğu bilinmiyor: bu açılışta üstüne yazılmamalı.
 */
export async function restore(shelf: Shelf, vault: Vault, keys: readonly string[], wait = 4000): Promise<boolean> {
  try {
    if (keys.some((key) => shelf.getItem(key) !== null)) return true;
    let late = false;
    const timeout = new Promise<false>((done) =>
      setTimeout(() => {
        late = true;
        done(false);
      }, wait),
    );
    const read = Promise.all(keys.map(async (key) => [key, await vault.get(key)] as const)).then((found) => {
      if (late) return false;
      for (const [key, text] of found) if (text !== null) shelf.setItem(key, text);
      return true;
    });
    return await Promise.race([read, timeout]);
  } catch {
    return false;
  }
}

/** Kaydı yedeğe geçiriyor: yalnız değişeni, sırayla. Yazılamayan bir sonrakinde yeniden deneniyor. */
export class Keeper {
  readonly #kept = new Map<string, string | null>();
  #last: Promise<void> = Promise.resolve();

  constructor(
    private readonly shelf: Shelf,
    private readonly vault: Vault,
    private readonly keys: readonly string[],
  ) {}

  save(): Promise<void> {
    return (this.#last = this.#last.then(() => this.#save()));
  }

  async #save(): Promise<void> {
    for (const key of this.keys) {
      try {
        const text = this.shelf.getItem(key);
        if (this.#kept.get(key) === text) continue;
        await (text === null ? this.vault.remove(key) : this.vault.set(key, text));
        this.#kept.set(key, text);
      } catch {
        // Yedek kapalı: oyun sürüyor.
      }
    }
  }
}
