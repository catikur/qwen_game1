import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { BUILDING_BY_ID } from '@capital/content';
import { createScenarioGame, nightsToday } from '@capital/core';
import type { GameState } from '@capital/core';
import { NightsChecklist } from '../src/ScenarioScreens';

const attr = (html: string, name: string): string | null => new RegExp(`${name}="([^"]*)"`).exec(html)?.[1] ?? null;
const hotelsOf = (state: GameState) =>
  Object.values(state.buildings).filter((b) => b.companyId === state.playerCompanyId && BUILDING_BY_ID[b.defId]?.role === 'hotel');

/** Geceleme hedefinin paneli (Tur 94): otel, oda, geceleme ve doluluk aynı otelleri anlatıyor. */
describe('geceleme hedefinin paneli', () => {
  test('iki şehirli koşuda otel, oda ve doluluk da holding\'in bütün yaşayan şehirlerinden (Bugbot #124)', () => {
    // Oynanan şehirde otel yok; uzaktaki şehirde Büyük Otel var ve dün gece doluydu.
    const here = createScenarioGame('summer', { companyName: 'Otel AŞ' });
    for (const b of hotelsOf(here)) delete here.buildings[b.id];
    const away = createScenarioGame('fair', { companyName: 'Otel AŞ' });
    const [grand] = hotelsOf(away);
    assert.ok(grand);
    grand!.last.unitsSold = 110;
    grand!.last.capacityUsed = 0.5;
    here.holding = { foundingSeed: here.meta.seed, opened: 2, dormant: [{ state: away, lastDividend: 0 } as never] } as never;
    assert.equal(nightsToday(here), 110, 'geceleme uzaktaki oteli sayıyor');
    const html = renderToStaticMarkup(createElement(NightsChecklist, { state: here, endDay: here.time.day + 100 }));
    assert.equal(attr(html, 'data-nights-hotels'), '1', html);
    assert.equal(attr(html, 'data-done'), '1');
    assert.match(html, /1 otel, 220 oda/);
    assert.equal(attr(html, 'data-nights-today'), '110');
    assert.match(html, /doluluk %50/);
  });
});
