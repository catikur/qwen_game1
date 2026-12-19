/**
 * Tanıtım kareleri için büyümüş şehirler (Tur 50; Tur 112'de bugünkü oyunla).
 *
 * Oyunun denge vekili (`packages/core/test/proxy.ts`) oyunun önerdiği gibi
 * oynuyor: zincir kartının hamlesi, fırsat lensinin gösterdiği mağaza,
 * baskına karşı savunma. Tur 112'den beri otel ve sağlık vekilleri de
 * (yapı menüsünün tahminiyle otel ve klinik/hastane): temel vekil 800 güne
 * kadar hiçbir şehir türünde otel ya da hastane kurmuyordu, kareler
 * oyunun bugünkü içeriğini göstermiyordu. Sabit tohum, aynı şehir hep aynı.
 * Haberler state'e yazılırken dile dökülüyor; bu yüzden her dil ayrı
 * koşuluyor.
 *
 *   node tools/run-node-script.mjs tools/tanitim/sehir.ts <çıktı dizini>
 *
 * Çıktı, dil başına iki durum; `tools/tanitim/kareler.mjs` bunları oyuna
 * yüklüyor (`engine.replaceState`, kayıt yüklemenin yaptığı):
 *
 *  - `<dil>-orta.json`: 516. gün. Gün Tur 70'te 420'den 516'ya geçti:
 *    mevsimlerden (Tur 62) beri 420. gün kışın sonu, yerde kar. 516–527 bu
 *    tohumda on iki gün açık hava, yaz başı; kareler ve Steam görselleri
 *    (`tools/steam/gorseller.mjs`) o pencerede. Hava yalnız tohumdan ve
 *    günden (`weatherOn`), oyuncunun hamleleri onu değiştirmiyor.
 *  - `<dil>-holding.json` (Tur 112): aynı şirket zafere varınca (bu tohumda
 *    570. gün) holding liman kentine açılıyor, iki şehirde birer nakliye
 *    terminali kuruyor, hatları tüccar vekil yönetiyor. Kare, yeni şehrin
 *    200. gününden sonraki ilk açık haftada.
 *
 * Bir durum göstermesi gerekeni göstermiyorsa (otel, hastane, iki şehir,
 * hat) araç duruyor: kareler sessizce eskimesin.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILDING_BY_ID, loadLocale, setLocale } from '../../packages/content/src/index';
import { GameEngine, createNewGame, getPlayer, tradeLines, weatherOn } from '../../packages/core/src/index';
import type { GameState } from '../../packages/core/src/index';
import {
  defendAgainstRaids,
  healthStrategy,
  hotelStrategy,
  playerStrategy,
  tradeStrategy,
  tradeTerminals,
} from '../../packages/core/test/proxy';

const out = process.argv[2];
if (!out) {
  console.error('kullanım: node tools/run-node-script.mjs tools/tanitim/sehir.ts <çıktı dizini>');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

// Almanca Tur 70'te (Steam'in Almanca sayfası).
const NAMES: Record<string, string> = { tr: 'Deniz Ticaret', en: 'Harbor Trading', de: 'Hafenhandel' };
const SEED = 42;
const MID_DAY = 516;
/** Zafere varamayan vekil: bu günden sonra araç duruyor. */
const VICTORY_BY = 900;
/** Holding karesinin yeni şehirdeki en erken günü ve istenen açık gün sayısı. */
const HOLDING_FROM = 200;
const CLEAR_DAYS = 7;

function fail(message: string): never {
  console.error(`sehir.ts: ${message}`);
  process.exit(1);
}

/** Bir günün vekil hamleleri: zincir, otel, sağlık, savunma. */
function grow(engine: GameEngine): void {
  const day = engine.getState().time.day;
  hotelStrategy(engine, { maxHotels: 2, maxPayback: 400 });
  healthStrategy(engine, { maxPayback: 300 });
  if (day % 5 === 0) playerStrategy(engine);
  if (day % 3 === 0) defendAgainstRaids(engine);
}

/** Oyuncunun binaları, kategoriye göre. */
function owned(state: GameState, category: string): number {
  return Object.values(state.buildings).filter((b) => b.companyId === state.playerCompanyId && BUILDING_BY_ID[b.defId]?.category === category).length;
}

/** Bugünden başlayan bir hafta açık hava mı (kare çekilirken takvim birkaç gün ilerliyor). */
function clearAhead(state: GameState): boolean {
  for (let day = state.time.day; day < state.time.day + CLEAR_DAYS; day++) {
    if (weatherOn(state.meta.seed, day).id !== 'clear') return false;
  }
  return true;
}

for (const locale of Object.keys(NAMES)) {
  await loadLocale(locale);
  setLocale(locale);
  const engine = new GameEngine(createNewGame({ seed: SEED, companyName: NAMES[locale]! }));
  while (engine.getState().time.day < MID_DAY) {
    grow(engine);
    engine.runDay();
  }
  const mid = engine.getState();
  const hotels = owned(mid, 'lodging');
  const hospitals = Object.values(mid.buildings).filter((b) => b.companyId === mid.playerCompanyId && b.defId === 'hospital').length;
  if (hotels === 0 || hospitals === 0) fail(`${locale}: ${MID_DAY}. günde oyuncunun oteli ${hotels}, hastanesi ${hospitals}`);
  writeFileSync(join(out, `${locale}-orta.json`), JSON.stringify(mid));
  console.log(
    `${locale}: ${MID_DAY}. gün, ${Object.keys(mid.buildings).length} bina; oyuncunun ${hotels} oteli, ${hospitals} hastanesi, ${owned(mid, 'health')} sağlık binası`,
  );

  while (!engine.getState().victory) {
    if (engine.getState().time.day >= VICTORY_BY) fail(`${locale}: ${VICTORY_BY}. güne kadar zafer yok`);
    grow(engine);
    engine.runDay();
  }
  const won = engine.getState();
  const capital = Math.max(2_000_000, Math.round(getPlayer(won).cash * 0.4));
  const opened = engine.dispatch({ type: 'OPEN_CITY', citySize: 'standard', capital, cityType: 'port' });
  if (!opened.ok) fail(`${locale}: yeni şehir açılmadı (${opened.reason})`);
  tradeTerminals(engine);
  while (engine.getState().time.day < HOLDING_FROM || !clearAhead(engine.getState())) {
    if (engine.getState().time.day >= HOLDING_FROM + 120) fail(`${locale}: yeni şehirde açık hafta yok`);
    grow(engine);
    if (engine.getState().time.day % 10 === 0) tradeStrategy(engine);
    engine.runDay();
  }
  const holding = engine.getState();
  const lines = tradeLines(holding).length;
  const cities = 1 + (holding.holding?.dormant.length ?? 0);
  if (cities < 2 || lines === 0) fail(`${locale}: holdingde ${cities} şehir, ${lines} hat`);
  writeFileSync(join(out, `${locale}-holding.json`), JSON.stringify(holding));
  console.log(
    `${locale}: zafer ${won.time.day}. gün; ${holding.cityName} ${holding.time.day}. gün, ${Object.keys(holding.buildings).length} bina, ${cities} şehir, ${lines} hat`,
  );
}
