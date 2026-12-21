/**
 * Yan iş kollarının ölçümü (Tur 115): `pnpm sidelines`.
 *
 * Faz 15'in açık tasarım kalemleri (DURUM §4.10, §4.12) bugünkü
 * simülasyonla. `census` gibi bir termometre: geçip kalmayı değil sayıyı
 * raporluyor. Yol vekilleri (`pathStrategy`) dengeli şehirde ve liman
 * kentinde zafere kadar (en çok 1400 gün) oynuyor; her koşudan:
 *
 *   - kârın kaynağı (perakende, kira, sağlık, turizm, enerji, nakliye);
 *   - santraller: gücün ne kadarı kullanılıyor (kendi ve rakip binaları),
 *     boşta kalan MWh ve taban fiyatla değeri (seçenek a'nın pazarı);
 *   - terminaller: filonun doluluğu, toplanan ücret ve menzildeki rakip
 *     üretim ünitelerinin günlük cirosu (seçenek b'nin pazarı);
 *   - sonda en büyük rakip ve değerinin oyuncununkine oranı (§4.12);
 *   - baskın: en büyük baskıncının oyuncunun hissesindeki payı ve
 *     oyuncunun geri alıp hazinede tuttuğu hisse. Hazinedeki hisse net
 *     değere girmiyor (`portfolioValue` şirketin kendi hissesini atlıyor):
 *     her geri alım değeri ödenen kadar düşürüyor.
 *
 * Ayrıca serbest şehrin Acımasız'ı: perakende vekili sekiz tohumda.
 */
import { BUILDING_BY_ID, ENERGY, type CityTypeId } from '@capital/content';
import { GameEngine, createNewGame } from '../src/index';
import { companyValue, sharesHeld, sharesOutstanding } from '../src/systems/equity';
import { fleetUsed } from '../src/systems/freight';
import type { GameState } from '../src/types';
import { pathStrategy, type PathProxy } from './proxy';

const SEEDS = [1, 7, 42];
const HARD_SEEDS = [1, 2, 3, 4, 5, 6, 7, 42];
const MAX_DAYS = 1400;
const FLEET = 16;

interface Run {
  path: PathProxy;
  city: CityTypeId;
  seed: number;
  day: number;
  won: boolean;
  sources: Record<string, number>;
  plants: number;
  /** Santral-günleri üzerinden kullanılan güç / güç. */
  plantUse: number;
  /** Boşta kalan MWh'nin taban fiyatla değeri ve kârın toplamına oranı. */
  idleValue: number;
  terminals: number;
  fleetUse: number;
  feeEarned: number;
  /** Sonda: terminallerin menzilindeki rakip üretim ünitelerinin günlük cirosu ve bugünkü ücret. */
  rivalProducers: number;
  rivalProducerRevenue: number;
  feeToday: number;
  /** Sonda en değerli rakip ve oyuncuya oranı. */
  rival: string;
  rivalRatio: number;
  /** Sonda: en büyük baskıncının oyuncunun hissesindeki payı ve hazinedeki hisse payı. */
  raider: number;
  treasury: number;
}

function distance(state: GameState, a: number, b: number): number {
  const ta = state.map.tiles[a]!;
  const tb = state.map.tiles[b]!;
  return Math.abs(ta.x - tb.x) + Math.abs(ta.y - tb.y);
}

function play(path: PathProxy, city: CityTypeId, seed: number, difficulty?: 'hard'): Run {
  const engine = new GameEngine(createNewGame({ seed, companyName: 'Ölçüm AŞ', cityType: city, ...(difficulty ? { difficulty } : {}) }));
  const state = engine.getState();
  const me = state.playerCompanyId;
  let capacity = 0;
  let used = 0;
  let fleetDays = 0;
  let fleetFilled = 0;
  for (let day = 1; day <= MAX_DAYS && !state.victory && !state.gameOver; day++) {
    pathStrategy(engine, path);
    engine.runDay();
    for (const building of Object.values(state.buildings)) {
      if (building.companyId !== me) continue;
      const plant = building.last.plant;
      if (plant) {
        capacity += plant.capacity;
        used += plant.ownMwh + plant.rivalMwh;
      }
      if (building.defId === 'freight_terminal') {
        fleetDays += FLEET;
        fleetFilled += fleetUsed(state, building.id);
      }
    }
  }
  const sources = { ...(state.sources ?? {}) } as Record<string, number>;
  const total = Object.values(sources).reduce((sum, value) => sum + Math.max(0, value), 0) || 1;
  const terminals = Object.values(state.buildings).filter((b) => b.companyId === me && b.defId === 'freight_terminal');
  let rivalProducers = 0;
  let rivalProducerRevenue = 0;
  const counted = new Set<string>();
  for (const terminal of terminals) {
    const radius = BUILDING_BY_ID[terminal.defId]!.radius ?? 0;
    for (const building of Object.values(state.buildings)) {
      if (building.companyId === me || counted.has(building.id)) continue;
      const role = BUILDING_BY_ID[building.defId]?.role;
      if (role !== 'extract' && role !== 'process') continue;
      if (distance(state, terminal.tileId, building.tileId) > radius) continue;
      counted.add(building.id);
      rivalProducers += 1;
      rivalProducerRevenue += building.last.revenue;
    }
  }
  const mine = state.companies[me]!;
  const rivals = Object.values(state.companies).filter((company) => company.id !== me);
  const top = rivals.sort((a, b) => companyValue(b) - companyValue(a))[0];
  return {
    path,
    city,
    seed,
    day: state.time.day,
    won: Boolean(state.victory) && !state.gameOver,
    sources: Object.fromEntries(Object.entries(sources).map(([key, value]) => [key, value / total])),
    plants: Object.values(state.buildings).filter((b) => b.companyId === me && b.last.plant).length,
    plantUse: capacity > 0 ? used / capacity : 0,
    idleValue: ((capacity - used) * ENERGY.unitPrice) / total,
    terminals: terminals.length,
    fleetUse: fleetDays > 0 ? fleetFilled / fleetDays : 0,
    feeEarned: terminals.reduce((sum, terminal) => sum + (terminal.freightEarned ?? 0), 0) / total,
    rivalProducers,
    rivalProducerRevenue,
    feeToday: terminals.reduce((sum, terminal) => sum + terminal.last.revenue, 0),
    rival: top?.name ?? '—',
    rivalRatio: top ? companyValue(top) / companyValue(mine) : 0,
    raider: Math.max(0, ...rivals.map((company) => sharesHeld(state, company.id, me))) / sharesOutstanding(state, me),
    treasury: (mine.shares[me] ?? 0) / sharesOutstanding(state, me),
  };
}

const pct = (value: number) => `%${Math.round(value * 100)}`;
const money = (value: number) => `${Math.round(value / 1000)} bin`;

function line(run: Run): string {
  const s = run.sources;
  const head = `${run.path.padEnd(7)} ${run.city.padEnd(8)} ${String(run.seed).padStart(2)}  ${run.won ? `zafer ${run.day}` : `yok ${run.day}`}`.padEnd(36);
  const src = `perakende ${pct(s.retail ?? 0)} enerji ${pct(s.energy ?? 0)} nakliye ${pct(s.freight ?? 0)} kira ${pct(s.realestate ?? 0)}`;
  const energy = run.plants ? ` · santral ${run.plants}, güç ${pct(run.plantUse)} dolu, boşta kalan ${pct(run.idleValue)} kâr` : '';
  const freight = run.terminals
    ? ` · terminal ${run.terminals}, filo ${pct(run.fleetUse)} dolu, ücret ${pct(run.feeEarned)} kâr; menzilde rakip üretim ${run.rivalProducers} (${money(run.rivalProducerRevenue)}/gün), ücret ${money(run.feeToday)}/gün`
    : '';
  const raid = run.raider > 0 || run.treasury > 0 ? ` · baskıncı ${pct(run.raider)}, hazine ${pct(run.treasury)}` : '';
  return `  ${head} ${src}${energy}${freight} · en büyük rakip ${run.rival} ×${run.rivalRatio.toFixed(2)}${raid}`;
}

const started = Date.now();
console.log('Yol vekilleri (dengeli ve liman kenti, tohum 1 · 7 · 42, en çok 1400 gün)');
for (const path of ['energy', 'freight', 'retail'] as PathProxy[]) {
  for (const city of ['balanced', 'port'] as CityTypeId[]) {
    for (const seed of SEEDS) console.log(line(play(path, city, seed)));
  }
}
console.log('\nAcımasız, serbest şehir (perakende vekili, sekiz tohum)');
for (const seed of HARD_SEEDS) console.log(line(play('retail', 'balanced', seed, 'hard')));
console.log(`\n${Math.round((Date.now() - started) / 1000)} sn`);
