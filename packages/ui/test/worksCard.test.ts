import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import type { WorkId } from '@capital/content';
import type { WorkOption } from '@capital/core';
import { WorkChoices, WorkList } from '../src/WorksCard';
import { confirmTap } from '../src/confirmTap';

const OPTIONS: WorkOption[] = [
  { id: 'tower', today: 2_700, horizon: 2_200_000 },
  { id: 'builder', today: 0, horizon: 6_900_000 },
  { id: 'stores', today: 41_000, horizon: 4_300_000 },
];

const draw = (options: WorkOption[], over: { affordable?: boolean; armed?: WorkId | null } = {}): Record<string, string> => {
  const html = renderToStaticMarkup(createElement(WorkChoices, { options, cost: 1_500_000, affordable: over.affordable ?? true, armed: over.armed ?? null, onChoose: () => {} }));
  return Object.fromEntries([...html.matchAll(/<button[^>]*data-work-choice="(\w+)".*?<\/button>/gs)].map((match) => [match[1]!, match[0]]));
};

describe('büyük yatırımın kartı (Tur 133)', () => {
  test('üç iş: ne değiştirdiği, bedeli, bugün bitse günlük farkı ve bu hızla 200 günde getirdiği', () => {
    const shown = draw(OPTIONS);
    assert.deepEqual(Object.keys(shown), ['tower', 'builder', 'stores']);
    for (const html of Object.values(shown)) assert.match(html, /−1,5/);
    assert.match(shown.tower!, /Yönetim yükü kalkar/);
    assert.match(shown.tower!, /200 günde ≈\+2,2/);
    assert.match(shown.stores!, /\+41.*\/gün/s);
    assert.match(shown.stores!, /200 günde ≈\+4,3/);
  });

  test('inşaat şirketi günlük kâr sözü vermiyor', () => {
    const { builder } = draw(OPTIONS);
    assert.ok(!/\/gün/.test(builder!), builder);
    assert.match(builder!, /Günlük kâr aynı kalır/);
    assert.match(builder!, /200 günde ≈\+6,9/);
  });

  test('hiç kurmayanda inşaat şirketinin getirisi yok ve kart bunu söylüyor', () => {
    const { builder } = draw([{ id: 'builder', today: 0, horizon: 0 }]);
    assert.match(builder!, /Bu hızla getirisi yok/);
    assert.ok(!/200 günde/.test(builder!));
  });

  test('nakit yetmiyorsa düğmeler kapalı ve nedeni yazıyor', () => {
    const shown = Object.values(draw(OPTIONS, { affordable: false }));
    assert.equal(shown.length, 3);
    for (const html of shown) {
      assert.match(html, /disabled/);
      assert.match(html, /Nakit yetmiyor/);
    }
  });

  test('dönüşü yok: ilk dokunuş soruyor, onay ayrı bir dokunuş', () => {
    const asked = draw(OPTIONS, { armed: 'stores' });
    assert.match(asked.stores!, /data-armed/);
    assert.match(asked.stores!, /bir daha dokun/);
    assert.ok(!/data-armed/.test(asked.tower!));
    const armed = { key: 'k', choice: 'stores', at: 1_000 };
    assert.equal(confirmTap(null, 'k', 'stores', 1_000), 'arm');
    assert.equal(confirmTap(armed, 'k', 'stores', 1_200), 'wait');
    assert.equal(confirmTap(armed, 'k', 'stores', 1_500), 'go');
    assert.equal(confirmTap(armed, 'k', 'tower', 1_500), 'arm');
  });

  test('şirket paneli: biten iş, süren inşaatın kalan günü', () => {
    const html = renderToStaticMarkup(
      createElement(WorkList, {
        day: 240,
        works: [
          { id: 'tower', startedDay: 180, readyDay: 210, cost: 1_500_000 },
          { id: 'stores', startedDay: 230, readyDay: 260, cost: 3_000_000 },
        ],
      }),
    );
    assert.match(html, /Genel Merkez Kulesi.*Hazır/s);
    assert.match(html, /Mağaza Yenileme.*20 gün sonra hazır/s);
  });
});
