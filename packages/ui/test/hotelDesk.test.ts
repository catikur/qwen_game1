import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID, TOURISM } from '@capital/content';
import { panelsPlay as tr } from '../src/i18n/tr/panelsPlay';
import { panelsPlay as en } from '../src/i18n/en/panelsPlay';
import { panelsPlay as de } from '../src/i18n/de/panelsPlay';
import { attractionVenues } from '../src/HotelDesk';

/** Otelin masası (Tur 92): çekiciliğin metni sayılan mekânların hepsini söylüyor (Bugbot #122). */
describe('otelin masası', () => {
  test('çekicilik satırı mekânları içerikten alıyor: sayılan her bina adıyla, metinde sabit liste yok', () => {
    for (const [lang, dict] of [['tr', tr], ['en', en], ['de', de]] as const) {
      assert.match(dict['panels.hotel.attraction'], /\{venues\}/, `${lang}: {venues} yok`);
    }
    const venues = attractionVenues('tr-TR');
    for (const id of Object.keys(TOURISM.attraction)) {
      const name = BUILDING_BY_ID[id]?.name;
      assert.ok(name, `${id} bina değil`);
      assert.ok(venues.includes(name), `${name} listede yok: ${venues}`);
    }
  });
});
