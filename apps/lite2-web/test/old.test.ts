/**
 * Eski oyunun kaydından yeni oyuna (docs/LITE-2-TASARIMI.md §7). `eski-lite.json`
 * gerçek eski yapımın tarayıcıya yazdığı anahtarlar: 37 yıldız, sekiz satılmış şehir.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT, type Shelf } from '../src/keep';
import { meetOld } from '../src/old';
import saved from './eski-lite.json';
import { Phone } from './fake';

const OLD = saved as Record<string, string>;
const MET = 'cf-lite2-met';
const NOW = Date.UTC(2027, 0, 4, 9);
const account = JSON.parse(OLD['lite.league.account']!) as { id: string };

class Store implements Shelf {
  readonly all: Map<string, string>;
  constructor(found: Record<string, string> = OLD) {
    this.all = new Map(Object.entries(found));
  }
  getItem = (key: string): string | null => this.all.get(key) ?? null;
  setItem = (key: string, text: string): void => void this.all.set(key, text);
  removeItem = (key: string): void => void this.all.delete(key);
}
const meet = (phone: Phone, store: Store) => meetOld(phone.session, () => store);
/** Eski kaydın durumu değişmiş hâli. */
const withState = (patch: object): Record<string, string> => {
  const save = JSON.parse(OLD['lite.save']!) as { state: object };
  return { ...OLD, 'lite.save': JSON.stringify({ ...save, state: { ...save.state, ...patch } }) };
};

describe('eski oyuncunun ilk açılışı', () => {
  test('hesabı, yıldızları ve ayarları yeni oyunda; eski anahtarlar olduğu gibi', () => {
    const store = new Store();
    const phone = new Phone(NOW);
    assert.deepEqual(meet(phone, store), { stars: 37, capital: 870, account: true });
    const { holding, link, settings, game } = phone.session;
    assert.deepEqual([holding.past, holding.capital, link?.id, game?.city.kind], [37, 870, account.id, 'first']);
    assert.deepEqual([settings.lang, settings.text, settings.palette, settings.calm, settings.sound, settings.buzz], ['tr', 1, true, true, 1, false]);
    assert.equal(store.getItem(ACCOUNT), OLD['lite.league.account']);
    for (const [key, text] of Object.entries(OLD)) assert.equal(store.getItem(key), text, key);
  });

  test('ikinci açılışta bir şey vermiyor; başka hesaba geçen cihazda da', () => {
    const store = new Store();
    const phone = new Phone(NOW);
    meet(phone, store);
    phone.open();
    assert.deepEqual([meet(phone, store), phone.session.holding.capital], [null, 870]);
    const save = JSON.parse(phone.disk.text!);
    phone.disk.text = JSON.stringify({ ...save, holding: { ...save.holding, past: null, capital: 0 } });
    phone.open();
    assert.deepEqual([meet(phone, store), phone.session.holding.capital], [null, 0]);
  });

  test('kayıt yazılamadı (depo dolu): geçiş bitmiş sayılmıyor, yer açılınca hesabı ve yıldızları yine geliyor', () => {
    const got = { stars: 37, capital: 870, account: true };
    const store = new Store();
    const phone = new Phone(NOW);
    phone.disk.full = true;
    assert.deepEqual([meet(phone, store), phone.session.trouble, store.getItem(MET)], [got, 'disk', null]);
    phone.disk.full = false;
    phone.open();
    assert.deepEqual([meet(phone, store), phone.session.holding.capital, phone.session.link?.id, store.getItem(MET)], [got, 870, account.id, '1']);
  });

  test('yer aynı açılışta açıldıysa sermaye bir daha verilmiyor', () => {
    const store = new Store();
    const phone = new Phone(NOW);
    phone.disk.full = true;
    meet(phone, store);
    phone.disk.full = false;
    phone.session.touch();
    phone.open();
    assert.deepEqual([meet(phone, store), phone.session.holding.capital, store.getItem(MET)], [null, 870, '1']);
  });

  test('yeni oyunu önceden denemiş: holdingi ve ayarları duruyor, eski yıldızlar üstüne', () => {
    const phone = new Phone(NOW);
    phone.session.set({ lang: 'de', sound: 3 });
    phone.city();
    phone.open();
    const { capital } = phone.session.holding;
    assert.equal(meet(phone, new Store())?.capital, 870);
    assert.deepEqual([phone.session.sold.length, phone.session.holding.capital, phone.session.settings.lang, phone.session.settings.sound, phone.session.settings.palette], [1, capital + 870, 'de', 3, false]);
  });

  test('yeni oyuna yalnız bakmış: ayarları yine geliyor; hamlesi ya da ayarı olanınkine dokunulmuyor', () => {
    const lang = (visit: (phone: Phone) => void): string | null => {
      const phone = new Phone(NOW);
      visit(phone);
      phone.session.touch();
      phone.open();
      meet(phone, new Store());
      return phone.session.settings.lang;
    };
    assert.deepEqual([lang(() => undefined), lang((phone) => phone.idle(1)), lang((phone) => phone.session.set({ sound: 0 }))], ['tr', null, null]);
  });

  test('hiç lige katılmamış (adsız) hesap da geliyor; karşılama bölümden söz etmiyor', () => {
    const found = JSON.parse(OLD['lite.league.account']!) as object;
    const phone = new Phone(NOW);
    assert.equal(meet(phone, new Store({ ...OLD, 'lite.league.account': JSON.stringify({ ...found, name: '' }) }))?.account, false);
    assert.equal(phone.session.link?.id, account.id);
  });

  test('hiç satmamış ama dört görev bitirmiş oyuncu 0 yıldızla sayılıyor; bir bakıp çıkan sayılmıyor, hesabı yine geliyor', () => {
    const phone = new Phone(NOW);
    assert.deepEqual(meet(phone, new Store(withState({ stars: 0, goal: 4 }))), { stars: 0, capital: 500, account: true });
    const other = new Phone(NOW);
    const store = new Store(withState({ stars: 0, goal: 3 }));
    assert.equal(meet(other, store), null);
    assert.deepEqual([other.session.holding.past, other.session.link?.id, store.getItem(ACCOUNT)], [null, account.id, OLD['lite.league.account']]);
  });

  test('hesabı hiç olmamış oyuncu', () => {
    const { ['lite.league.account']: _, ...rest } = OLD;
    const phone = new Phone(NOW);
    const store = new Store(rest);
    assert.deepEqual(meet(phone, store), { stars: 37, capital: 870, account: false });
    assert.deepEqual([phone.session.link, store.getItem(ACCOUNT)], [null, null]);
  });
});

describe('gelmeyenler', () => {
  test('yeni oyunda silinmiş hesap geri gelmiyor, başka hesap ezilmiyor', () => {
    for (const text of ['{"off":true}', '{"id":"yeni","token":"t","name":""}']) {
      const store = new Store({ ...OLD, [ACCOUNT]: text });
      const phone = new Phone(NOW);
      assert.deepEqual([meet(phone, store)?.account, store.getItem(ACCOUNT), phone.session.link], [false, text, null]);
    }
  });

  test('eski oyunu hiç açmamış oyuncuda iz bırakmıyor', () => {
    const store = new Store({});
    const phone = new Phone(NOW);
    assert.equal(meet(phone, store), null);
    assert.deepEqual([store.all.size, phone.disk.text], [0, null]);
  });

  test('bozuk kayıt, bozuk hesap, okunamayan depo: oyun açılıyor, bir şey gelmiyor', () => {
    const bad = ['{', 'null', '[]', '7', '{"state":null}', '{"state":{"stars":"x","goal":"y"}}', '{"state":{"stars":1.5}}', '{"state":{"stars":-3}}', '{"state":{"stars":1e300}}'];
    for (const text of bad) {
      const phone = new Phone(NOW);
      const store = new Store({ 'lite.save': text, 'lite.league.account': text, 'lite.settings': text });
      assert.deepEqual([meet(phone, store), phone.session.holding.past, phone.session.link, store.getItem(MET)], [null, null, null, null], text);
      assert.equal(phone.session.game?.city.kind, 'first');
    }
    const phone = new Phone(NOW);
    const closed = (): Shelf => {
      throw new Error('depo kapalı');
    };
    assert.equal(meetOld(phone.session, closed), null);
  });
});
