/** Telefonda yedek: iPhone yer açarken web deposunu silebiliyor; kayıt uygulamanın kendi deposundan geri geliyor. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Keeper, restore, type Shelf, type Vault } from '../src/keep';

const KEYS = ['oyun', 'hesap'] as const;
class FakeShelf implements Shelf {
  readonly map: Map<string, string>;
  constructor(from: Record<string, string> = {}) {
    this.map = new Map(Object.entries(from));
  }
  getItem = (key: string): string | null => this.map.get(key) ?? null;
  setItem = (key: string, text: string): void => void this.map.set(key, text);
}
class FakeVault implements Vault {
  readonly map: Map<string, string>;
  readonly log: string[] = [];
  broken = false;
  constructor(from: Record<string, string> = {}) {
    this.map = new Map(Object.entries(from));
  }
  async #do<T>(what: string, act: () => T): Promise<T> {
    await Promise.resolve();
    if (this.broken) throw new Error('yedek kapalı');
    this.log.push(what);
    return act();
  }
  get = (key: string): Promise<string | null> => this.#do(`oku ${key}`, () => this.map.get(key) ?? null);
  set = (key: string, text: string): Promise<void> => this.#do(`yaz ${key}`, () => void this.map.set(key, text));
  remove = (key: string): Promise<void> => this.#do(`sil ${key}`, () => void this.map.delete(key));
}

describe('yedek', () => {
  test('web kaydı duruyorsa yedek dokunmuyor', async () => {
    const shelf = new FakeShelf({ oyun: 'yeni' });
    const vault = new FakeVault({ oyun: 'eski', hesap: 'silinmiş hesap' });
    assert.equal(await restore(shelf, vault, KEYS), true);
    // Oyun duruyorsa depo silinmemiş: eksik hesap da oyuncunun kendi kararı.
    assert.deepEqual([...shelf.map], [['oyun', 'yeni']]);
  });

  test('web kaydı gitmişse yedek geri geliyor', async () => {
    const shelf = new FakeShelf();
    assert.equal(await restore(shelf, new FakeVault({ oyun: 'holding', hesap: 'kod' }), KEYS), true);
    assert.deepEqual([...shelf.map], [['oyun', 'holding'], ['hesap', 'kod']]);
    const fresh = new FakeShelf();
    assert.equal(await restore(fresh, new FakeVault(), KEYS), true);
    assert.equal(fresh.map.size, 0, 'yeni oyuncu');
  });

  test('yedek okunamazsa oyun yine açılıyor ve yedeğin üstüne yazılmıyor', async () => {
    const vault = new FakeVault({ oyun: 'holding' });
    vault.broken = true;
    assert.equal(await restore(new FakeShelf(), vault, KEYS), false);
    const shut: Shelf = { getItem: () => { throw new Error('depo kapalı'); }, setItem: () => undefined };
    vault.broken = false;
    assert.equal(await restore(shut, vault, KEYS), false);
    // Köprü hiç yanıtlamıyorsa oyun beklemiyor.
    assert.equal(await restore(new FakeShelf(), { ...vault, get: () => new Promise(() => undefined) }, KEYS, 20), false);
  });

  test('geç gelen yanıt başlamış oyunun üstüne yazmıyor', async () => {
    const shelf = new FakeShelf();
    let answer = (_: string): void => undefined;
    const slow: Vault = { get: () => new Promise((done) => (answer = done)), set: async () => undefined, remove: async () => undefined };
    assert.equal(await restore(shelf, slow, ['oyun'], 10), false);
    answer('holding');
    await new Promise((done) => setTimeout(done, 5));
    assert.equal(shelf.map.size, 0);
  });

  test('değişmeyen anahtar yeniden yazılmıyor, silinen yedekten de siliniyor', async () => {
    const shelf = new FakeShelf({ oyun: 'a', hesap: 'kod' });
    const vault = new FakeVault();
    const keeper = new Keeper(shelf, vault, KEYS);
    await keeper.save();
    await keeper.save();
    assert.deepEqual(vault.log, ['yaz oyun', 'yaz hesap']);
    shelf.map.set('oyun', 'b');
    shelf.map.delete('hesap');
    await keeper.save();
    assert.deepEqual(vault.log.slice(2), ['yaz oyun', 'sil hesap']);
    assert.deepEqual([...vault.map], [['oyun', 'b']]);
  });

  test('yazılamayan kayıt bir sonrakinde yeniden deneniyor; art arda çağrılar sırayla', async () => {
    const shelf = new FakeShelf({ oyun: 'a' });
    const vault = new FakeVault();
    const keeper = new Keeper(shelf, vault, ['oyun']);
    vault.broken = true;
    await keeper.save();
    vault.broken = false;
    const first = keeper.save();
    shelf.map.set('oyun', 'b');
    await Promise.all([first, keeper.save()]);
    assert.equal(vault.map.get('oyun'), 'b');
  });
});
