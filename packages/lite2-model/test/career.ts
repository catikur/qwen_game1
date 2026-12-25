/**
 * Kariyer robotu (docs/LITE-2-TASARIMI.md §4.5 "Hız hedefi", §8): günde bir şehir
 * oynayıp iki üç kez giren oyuncu. Sabah ve kimi gün öğlen uğrayıp kâr payını
 * alıyor, akşam şehrini oynayıp satıyor; sermayesi yettikçe yeni bir şey açıyor.
 */
import {
  CITY_SIZES, answer, cityOf, collect, comeBack, hire, hires, newHolding, nextCities, openUp, openings, sellCity, sizeOf, startCity, stream, suggestTeam, FIRST_CITY,
  type CitySize, type Game, type Holding, type Setup,
} from '../src/index';
import { playCity, type RobotName } from './robots';

const HOUR = 3_600_000;
/** Bir şehir ve sonrasındaki holding, dakika (§4.1: şehir 10–15; büyükşehir üçte bir uzun). */
const MINUTES: Record<CitySize, number> = { town: 14, city: 14, metro: 18 };

const sizeRank = (setup: Setup): number => CITY_SIZES.indexOf(sizeOf(setup));

export interface Career {
  /** Her açılımın kaçıncı gün geldiği. */
  openings: number[];
  /** Son açılıma kadar gelen sermaye ve bunun yokken birikeni. */
  earned: number;
  idle: number;
  cities: { no: number; size: CitySize; stars: 1 | 2 | 3; ratio: number }[];
  /** Her oyun saatinde ilk kez görülen şey sayısı (bina, haber, kural, rakip, usta, açılım, uzmanlık, gece planı). */
  fresh: number[];
}

/** `always`: hep o boyda şehir seçen oyuncu (o boy daha gelmediyse en büyüğü). */
export function playCareer(robot: RobotName, seed: number, days: number, always?: CitySize): Career {
  const rng = stream(seed, 'masters', 7);
  const start = Date.UTC(2027, 0, 1);
  const out: Career = { openings: [], earned: 0, idle: 0, cities: [], fresh: [] };
  const met = new Set<string>();
  let minutes = 0;
  const note = (thing: string): void => {
    if (met.has(thing)) return;
    met.add(thing);
    const hour = Math.floor(minutes / 60);
    while (out.fresh.length <= hour) out.fresh.push(0);
    out.fresh[hour]! += 1;
  };
  let h: Holding = newHolding(start);
  /** Sermayenin artışını nereden geldiğiyle sayıyor; açılımlar bitince hızın ölçüsü de bitiyor. */
  const gain = (next: Holding, idle: boolean): void => {
    if (out.openings.length < 21) {
      out.earned += next.capital - h.capital;
      if (idle) out.idle += next.capital - h.capital;
    }
    h = next;
  };
  const visit = (now: number): void => {
    h = comeBack(h, seed, now);
    gain(collect(h, now), true);
    if (h.event) gain(answer(h, h.help ? 0 : (rng.int(2) as 0 | 1))!, true);
  };
  const spend = (day: number): void => {
    for (;;) {
      const ready = openings(h).filter((o) => o.state === 'ready');
      if (!ready.length) return;
      const pick = rng.pick(ready);
      h = openUp(h, pick.id)!;
      out.openings.push(day);
      note(`açılım ${pick.id}`);
    }
  };
  const recruit = (): void => {
    const list = hires(h, seed);
    if (!list.length) return;
    const id = rng.pick(list);
    h = hire(h, seed, id)!;
    note(`usta ${id}`);
  };
  /** Son şehri üç yıldızla bittiyse bir boy büyük, tek yıldızla bittiyse bir boy küçük aday. */
  let reach = 0;
  const see = (g: Game): void => {
    for (const { k } of g.hand) note(`bina ${k}`);
    for (const id of g.paper.ids) note(`haber ${id}`);
    for (const id of g.plans) note(`plan ${id}`);
    for (const tile of g.tiles) if (tile && 'spec' in tile && tile.spec) note(`uzmanlık ${tile.spec}`);
  };
  for (let day = 1; day <= days; day++) {
    const at = (hour: number): number => start + ((day - 1) * 24 + hour) * HOUR;
    if (day > 1) visit(at(9));
    if (day > 1 && day % 2) visit(at(14));
    if (day > 1) visit(at(21));
    spend(day);
    let setup: Setup = FIRST_CITY;
    if (day > 1) {
      const last = out.cities.at(-1)!.stars;
      reach = Math.max(0, Math.min(2, reach + (last === 3 ? 1 : last === 1 ? -1 : 0)));
      const offers = nextCities(h, seed);
      const top = Math.min(always ? CITY_SIZES.indexOf(always) : reach, Math.max(...offers.map(sizeRank)));
      const next = rng.pick(offers.filter((one) => sizeRank(one) === top));
      // Ekran takımı hazır öneriyor (`suggestTeam`); ikisi de onu alıyor.
      const team = suggestTeam(h, cityOf(next));
      ({ holding: h, setup } = startCity(h, next, team)!);
    }
    const played = playCity(setup, robot, see, seed + day);
    for (const id of played.game.city.rules) note(`kural ${id}`);
    note(`rakip ${played.game.city.rival}`);
    minutes += MINUTES[sizeOf(setup)];
    out.cities.push({ no: setup.no, size: sizeOf(setup), stars: played.stars, ratio: played.value / Math.max(1, played.rival) });
    gain(sellCity(h, played.game, at(21.5)), false);
    recruit();
    spend(day);
  }
  return out;
}
