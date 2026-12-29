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
  removeItem = (key: string): void => void this.map.delete(key);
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
    const shut: Shelf = { getItem: () => { throw new Error('depo kapalı'); }, setItem: () => undefined, removeItem: () => undefined };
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
    assert.equal(shelf.map.has('oyun'), false);
  });

  test('yedeğin okunamadığı açılıştan sonraki açılış holdingi geri getiriyor', async () => {
    const save = (cities: number, by: string): string => JSON.stringify({ holding: { cities: Array(cities).fill(0) }, by });
    /** Birinci açılışta yedek yanıtsız, oyuncu `cities` şehir satıyor; ikincide yedek okunuyor. */
    const twice = async (cities: number, broken = 1): Promise<{ shelf: FakeShelf; vault: FakeVault }> => {
      const shelf = new FakeShelf();
      const vault = new FakeVault({ oyun: save(30, 'eski'), hesap: 'eski kod' });
      for (let n = 0; n < broken; n++) {
        vault.broken = true;
        assert.equal(await restore(shelf, vault, KEYS), false, `${n + 1}. açılış: yedek alınmıyor`);
        shelf.map.set('oyun', save(cities, 'yeni'));
        if (cities) shelf.map.set('hesap', 'yeni kod');
      }
      vault.broken = false;
      assert.equal(await restore(shelf, vault, KEYS), true);
      await new Keeper(shelf, vault, KEYS).save();
      return { shelf, vault };
    };
    for (const broken of [1, 3])
      for (const cities of [0, 2]) {
        const { shelf, vault } = await twice(cities, broken);
        assert.deepEqual([...shelf.map], [['oyun', save(30, 'eski')], ['hesap', 'eski kod']], `${cities} şehir, ${broken} açılış`);
        assert.equal(vault.map.get('oyun'), save(30, 'eski'));
      }
    // Yenisinde en az o kadar şehir satılmışsa oynanan kalıyor.
    const { shelf, vault } = await twice(30);
    assert.equal(shelf.map.get('oyun'), save(30, 'yeni'));
    assert.deepEqual([...vault.map], [['oyun', save(30, 'yeni')], ['hesap', 'yeni kod']]);
  });

  test('telefon oyunu hamleden hemen sonra kapattıysa: yedek aynı holdingin daha ileri kaydıysa o', async () => {
    const save = (root: number, step?: number): string => JSON.stringify({ root, step });
    /** Web'de `own`, yedekte `kept`: açılınca oyun ve hesap. */
    const open = async (own: string, kept: string, account: string | null = 'yeni kod'): Promise<(string | null)[]> => {
      const shelf = new FakeShelf({ oyun: own, hesap: 'kod' });
      assert.equal(await restore(shelf, new FakeVault({ oyun: kept, ...(account && { hesap: account }) }), KEYS), true);
      return KEYS.map(shelf.getItem);
    };
    assert.deepEqual(await open(save(7, 40), save(7, 43)), [save(7, 43), 'yeni kod'], 'hesap da o kaydın hesabı');
    assert.deepEqual(await open(save(7, 40), save(7, 43), null), [save(7, 43), null], 'silinen hesap geri gelmiyor');
    for (const [own, kept, why] of [
      [save(7, 43), save(7, 40), 'yedek geride'],
      [save(7, 40), save(7, 40), 'aynı'],
      [save(7, 40), save(8, 90), 'holding değişmiş'],
      [save(7, 40), save(7), 'adımı olmayan eski yedek'],
      [save(7, 40), '{', 'bozuk yedek'],
      ['{', save(7, 40), 'bozuk kayıt oyunun işi'],
    ] as const) assert.deepEqual(await open(own, kept), [own, 'kod'], why);
  });

  test('kayıt yerindeyse okunamayan yedek oyunu bekletmiyor, yedek alınmaya devam ediyor', async () => {
    const shelf = new FakeShelf({ oyun: 'a' });
    const vault = new FakeVault({ oyun: 'b' });
    vault.broken = true;
    assert.equal(await restore(shelf, vault, KEYS), true);
    assert.equal(await restore(shelf, { ...vault, get: () => new Promise(() => undefined) }, KEYS, 20), true);
    assert.deepEqual([...shelf.map], [['oyun', 'a']]);
  });

  describe('kayıt yerinde, yedek geç yanıtlıyor', () => {
    const save = (step: number, by = ''): string => JSON.stringify({ root: 7, step, by });
    /** Oyun yedeği beklemeden açıldı; `answer` yedeğin yanıtını bırakıyor. */
    const open = async (kept: string) => {
      const shelf = new FakeShelf({ oyun: save(40), hesap: 'kod' });
      const vault = new FakeVault({ oyun: kept, hesap: 'yeni kod' });
      let answer = (): void => undefined;
      const gate = new Promise<void>((done) => (answer = done));
      const slow: Vault = { get: (key) => gate.then(() => vault.get(key)), set: vault.set, remove: vault.remove };
      let late: Promise<boolean> | null = null;
      assert.equal(await restore(shelf, slow, KEYS, 50, (taken) => (late = taken)), true);
      assert.ok(late, 'geç yanıt bekleniyor');
      const keeper = new Keeper(shelf, slow, KEYS, late);
      return { shelf, vault, keeper, late: late as Promise<boolean>, answer };
    };
    const writes = (vault: FakeVault): string[] => vault.log.filter((line) => !line.startsWith('oku'));

    test('yedek ilerideyse son hamleler geliyor; okunana kadar üstüne yazılmıyor', async () => {
      const { shelf, vault, keeper, late, answer } = await open(save(43));
      const saving = keeper.save();
      await new Promise((done) => setTimeout(done, 5));
      assert.deepEqual(writes(vault), [], 'okunmamış yedeğin üstüne yazılmadı');
      answer();
      assert.equal(await late, true);
      assert.deepEqual(KEYS.map(shelf.getItem), [save(43), 'yeni kod']);
      await saving;
      assert.equal(vault.map.get('oyun'), save(43));
    });

    test('oyuncu o arada oynadıysa ekrandaki kalıyor', async () => {
      const { shelf, vault, keeper, late, answer } = await open(save(43));
      shelf.setItem('oyun', save(41, 'yeni hamle'));
      answer();
      assert.equal(await late, false);
      await keeper.save();
      assert.deepEqual(KEYS.map(shelf.getItem), [save(41, 'yeni hamle'), 'kod']);
      assert.deepEqual([...vault.map], [['oyun', save(41, 'yeni hamle')], ['hesap', 'kod']]);
    });

    test('yedek gerideyse hiçbir şey değişmiyor', async () => {
      const { shelf, late, answer } = await open(save(39));
      answer();
      assert.equal(await late, false);
      assert.deepEqual(KEYS.map(shelf.getItem), [save(40), 'kod']);
    });

    test('hiç yanıtlamazsa bekleyiş bitiyor, geç kalan yanıt da oyuna dokunmuyor', async () => {
      const { shelf, vault, keeper, late, answer } = await open(save(43));
      assert.equal(await late, false);
      await keeper.save();
      assert.equal(vault.map.get('oyun'), save(40));
      answer();
      await new Promise((done) => setTimeout(done, 5));
      assert.equal(shelf.getItem('oyun'), save(40));
    });
  });

  test('yedekteki hesap yedekteki oyundan eski kalmıyor: önce hesap yazılıyor, o yazılamadıysa oyun da', async () => {
    const shelf = new FakeShelf({ oyun: 'a', hesap: 'kod' });
    const vault = new FakeVault();
    const wrote: string[] = [];
    const slow: Vault = {
      get: (key) => vault.get(key),
      remove: (key) => vault.remove(key),
      set: async (key, text) => {
        wrote.push(key);
        // Oyun ilerliyor: yazılan ikili aynı andan olmalı.
        if (key === 'hesap') shelf.map.set('oyun', 'b');
        await vault.set(key, text);
      },
    };
    const keeper = new Keeper(shelf, slow, KEYS);
    await keeper.save();
    assert.deepEqual(wrote, ['hesap', 'oyun']);
    assert.equal(vault.map.get('oyun'), 'a');
    await keeper.save();
    assert.equal(vault.map.get('oyun'), 'b');
    shelf.map.delete('hesap');
    shelf.map.set('oyun', 'c');
    const stuck = new Keeper(shelf, { ...slow, remove: () => Promise.reject(new Error('dolu')) }, KEYS);
    await stuck.save();
    assert.equal(vault.map.get('oyun'), 'b', 'hesap silinemedi: oyun da eski kaldı');
  });

  test('değişmeyen anahtar yeniden yazılmıyor, silinen yedekten de siliniyor', async () => {
    const shelf = new FakeShelf({ oyun: 'a', hesap: 'kod' });
    const vault = new FakeVault();
    const keeper = new Keeper(shelf, vault, KEYS);
    await keeper.save();
    await keeper.save();
    assert.deepEqual(vault.log, ['yaz hesap', 'yaz oyun']);
    shelf.map.set('oyun', 'b');
    shelf.map.delete('hesap');
    await keeper.save();
    assert.deepEqual(vault.log.slice(2), ['sil hesap', 'yaz oyun']);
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
