import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyWork } from '@capital/core';
import { WorksMarker, worksLook } from '../src/worksMarker';

const work = (id: CompanyWork['id'], startedDay: number): CompanyWork => ({ id, startedDay, readyDay: startedDay + 30, cost: 1_000_000 });

describe('büyük yatırımın haritadaki izi (Tur 133)', () => {
  test('biten iş duruyor, süren inşaat iskele; iskele gün gün yükseliyor', () => {
    assert.deepEqual(worksLook(undefined, 50), { tower: false, builder: false, stores: false, site: null });
    const works = [work('tower', 10), work('stores', 40)];
    assert.deepEqual(worksLook(works, 10), { tower: false, builder: false, stores: false, site: 0 });
    assert.deepEqual(worksLook(works.slice(0, 1), 25), { tower: false, builder: false, stores: false, site: 0.5 });
    assert.deepEqual(worksLook(works, 55), { tower: true, builder: false, stores: false, site: 0.5 });
    assert.deepEqual(worksLook(works, 70), { tower: true, builder: false, stores: true, site: null });
  });

  test('yalnız yapılan işler görünüyor; bayrak kulenin tepesine çıkıyor', () => {
    const marker = new WorksMarker();
    const shown = (): string[] => marker.group.children.filter((child) => child.visible).map((child) => child.name);
    marker.show(worksLook(undefined, 50), '#336699');
    assert.deepEqual(shown(), []);
    assert.equal(marker.flagHeight, 0);
    marker.show(worksLook([work('tower', 10), work('builder', 60)], 75), '#336699');
    assert.deepEqual(shown(), ['tower', 'site']);
    assert.ok(marker.flagHeight > 1);
    marker.show(worksLook([work('builder', 10), work('stores', 40)], 75), '#336699');
    assert.deepEqual(shown(), ['builder', 'stores']);
    assert.equal(marker.flagHeight, 0);
  });
});
