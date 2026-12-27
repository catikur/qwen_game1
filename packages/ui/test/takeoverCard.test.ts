import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import type { TakeoverOptions } from '@capital/core';
import { TakeoverChoices, nextTakeoverUnit, tapOn } from '../src/TakeoverCard';
import type { TakeoverUnit } from '@capital/core';

const OPTIONS: TakeoverOptions = {
  buildings: 12,
  keep: { profit: 40_000 },
  merge: { profit: 52_000, cost: 1_200_000, discount: 0.043, affordable: true },
  sell: { cash: 4_800_000, loans: 0, relief: 0 },
};

const draw = (options: TakeoverOptions, armed: 'merge' | 'sell' | null = null): Record<string, string> => {
  const html = renderToStaticMarkup(createElement(TakeoverChoices, { options, armed, onChoose: () => {} }));
  return Object.fromEntries([...html.matchAll(/<button[^>]*data-takeover-choice="(\w+)".*?<\/button>/gs)].map((match) => [match[1]!, match[0]]));
};

describe('devralınan şirketin kartı (Tur 132)', () => {
  test('üç yol, rakamlarıyla: günlük kâr, gider, indirim, kasaya giren para ve kaç günlük kâr ettiği', () => {
    const shown = draw(OPTIONS);
    assert.deepEqual(Object.keys(shown), ['keep', 'merge', 'sell']);
    assert.match(shown.keep!, /40.*\/gün/s);
    assert.match(shown.merge!, /52.*\/gün/s);
    assert.match(shown.merge!, /−1,2/);
    assert.match(shown.merge!, /%4,3/);
    assert.match(shown.merge!, /100 günde çıkar/, 'gider günlük farkla ne kadar sürede dönüyor');
    assert.match(shown.sell!, /\+4,8/);
    assert.match(shown.sell!, /120 günlük kârı/);
    assert.ok(!/kredi/i.test(shown.sell!), 'kredi yokken satırı da yok');
    assert.ok(!/Öbür binaların/.test(shown.sell!), 'yük değişmiyorsa söylenmiyor');
    // Satınca hafifleyen yük: kaybedilen kâr o kadar az, para o kadar çok güne bedel.
    const lighter = draw({ ...OPTIONS, sell: { ...OPTIONS.sell, relief: 10_000 } }).sell!;
    assert.match(lighter, /Öbür binaların.*10/s);
    assert.match(lighter, /160 günlük kârı/);
  });

  test('dönüşü olmayan iki yol ikinci dokunuşta; ilk dokunuş onayı soruyor', () => {
    const asked = draw(OPTIONS, 'sell');
    assert.match(asked.sell!, /data-armed/);
    assert.ok(!/data-armed/.test(asked.merge!) && !/data-armed/.test(asked.keep!));
  });

  test('tek hareket satmıyor: çift dokunuşun ikincisi onay sayılmıyor, başka şirketin ya da yolun onayı geçmiyor', () => {
    const armed = { key: 'nova:10', choice: 'sell' as const, at: 1_000 };
    assert.equal(tapOn(null, 'nova:10', 'keep', 1_000), 'go', 'yaşatmanın dönüşü var');
    assert.equal(tapOn(null, 'nova:10', 'sell', 1_000), 'arm');
    assert.equal(tapOn(armed, 'nova:10', 'sell', 1_200), 'wait');
    assert.equal(tapOn(armed, 'nova:10', 'sell', 1_500), 'go');
    assert.equal(tapOn(armed, 'nova:10', 'merge', 1_500), 'arm');
    assert.equal(tapOn(armed, 'atlas:12', 'sell', 1_500), 'arm');
  });

  test('indirim artmıyorsa kart ucuzluk sözü vermiyor', () => {
    const flat = draw({ ...OPTIONS, merge: { ...OPTIONS.merge, profit: 40_000, discount: 0 } }).merge!;
    assert.ok(!/ucuz/.test(flat), flat);
    assert.ok(!/günde çıkar/.test(flat), 'kazancı olmayan giderin dönüşü de yok');
    assert.match(draw(OPTIONS).merge!, /ucuzlat/);
  });

  test('nakit katmaya yetmiyorsa düğme kapalı ve nedeni yazıyor; zarar eden şirkette satış gün saymıyor', () => {
    const poor = draw({ ...OPTIONS, keep: { profit: -2_000 }, merge: { ...OPTIONS.merge, affordable: false }, sell: { cash: 1_000_000, loans: 350_000, relief: 0 } });
    assert.match(poor.merge!, /disabled/);
    assert.match(poor.merge!, /Nakit yetmiyor/);
    assert.ok(!/disabled/.test(poor.keep!) && !/disabled/.test(poor.sell!));
    assert.match(poor.keep!, /tone-bad/);
    assert.ok(!/günlük kârı/.test(poor.sell!), poor.sell);
    assert.match(poor.sell!, /350.*kredi/s);
  });

  test('sıradaki soru: oyuncunun istediği, yoksa karar bekleyenlerin küçültülmemiş ilki', () => {
    const unit = (id: string, decided = false): TakeoverUnit => ({ id, name: id, color: '#123456', day: 10, decided, buildings: 3 });
    const units = [unit('a', true), unit('b'), unit('c')];
    const key = (entry: TakeoverUnit): string => entry.id;
    const next = (closed: string[], asked: string | null): string | null => nextTakeoverUnit(units, key, new Set(closed), asked)?.id ?? null;
    assert.equal(next([], null), 'b');
    assert.equal(next(['b'], null), 'c');
    assert.equal(next(['b', 'c'], null), null, 'ikisi de küçültüldü');
    assert.equal(next(['b', 'c'], 'c'), 'c', 'gündemden açıldı');
    assert.equal(next([], 'a'), 'a', "Borsa'dan kararı verilmiş şirket de açılıyor");
    assert.equal(next(['b', 'c'], 'yok'), null, 'satılmış ya da katılmış birim');
  });
});
