/** Gösteri: `cues` sırasını sahnede oynatıyor. Bitince sahne yeni durumla aynı. */
import { BUILDINGS, own, type Game, type Move } from '@capital/lite2-model';
import { cues, flagOf, links, type Cue } from './cues';
import { FAMILY_COLOR } from './scene/buildings';
import type { Stage } from './scene/stage';
import type { Sound } from './sound';
import { signed } from './text/format';
import { tr } from './text/tr';

export interface Host {
  say(text: string): void;
  /** Binanın üstünden uçan yazı. */
  float(tile: number, text: string): void;
  /** Kasa bu süre içinde yeni değerine sayıyor. */
  count(ms: number): void;
  sound(name: Sound): void;
}

/** Üstünden para uçan en çok bina. */
const FLOATS = 6;
/** Paraların uçuş arası, ms. */
const FLOAT_GAP = 110;

export async function show(stage: Stage, before: Game, move: Move, after: Game, host: Host): Promise<void> {
  const list = cues(before, move, after);
  const pause = (ms: number): Promise<void> => stage.tween(ms, () => undefined);
  const name = (i: number): string => tr.building[own(after.tiles[i])!.k].name;
  const rival = tr.rival[after.city.rival].name;

  async function earn(cue: Extract<Cue, { t: 'earn' }>): Promise<void> {
    const ms = cue.night ? 1900 : 1500;
    host.count(ms);
    host.say(cue.night ? tr.say.night(cue.total) : tr.say.hours(cue.hours, cue.total));
    for (const { from, to, family } of links(before)) void stage.goods(from, to, FAMILY_COLOR[family]);
    const top = [...cue.tiles].sort((a, b) => b[1] - a[1]).slice(0, FLOATS);
    // Tek hareket: ayrı ayrı beklenseydi her para en az bir kare yerdi, yavaş cihazda gösteri uzardı.
    let shown = 0;
    await stage.tween(
      ms,
      (t) => {
        for (; shown < top.length && t * ms >= (shown + 1) * FLOAT_GAP; shown++) {
          const [i, amount] = top[shown]!;
          host.float(i, signed(amount));
          host.sound('coin');
          stage.pulse(i);
        }
      },
      (t) => t,
    );
  }

  for (let n = 0; n < list.length; n++) {
    const cue = list[n]!;
    const next = list[n + 1];
    switch (cue.t) {
      case 'tile':
        if (cue.how === 'gone') {
          stage.glow([cue.i]);
          host.sound('build');
          host.say(tr.say.bought);
          await stage.tile(cue.i, null, 'set');
        } else {
          host.count(500);
          void pause(cue.how === 'drop' ? 330 : 60).then(() => host.sound(cue.how === 'drop' ? 'build' : 'grow'));
          await stage.tile(cue.i, after.tiles[cue.i]!, cue.how);
        }
        break;
      case 'moved':
        void stage.tile(cue.from, null, 'set');
        void pause(330).then(() => host.sound('build'));
        await stage.tile(cue.to, after.tiles[cue.to]!, 'drop');
        break;
      case 'linked': {
        host.sound(cue.full ? 'chain' : 'link');
        const color = FAMILY_COLOR[BUILDINGS[own(after.tiles[cue.shop])!.k].family!];
        // Mal tarladan işlemeye, oradan dükkâna akıyor.
        for (let s = cue.supply.length - 1; s >= 0; s--) void stage.goods(cue.supply[s]!, s ? cue.supply[s - 1]! : cue.shop, color);
        stage.glow([cue.shop, ...cue.supply]);
        if (cue.full) stage.confetti(cue.shop);
        host.say(cue.full ? tr.say.full(name(cue.shop)) : tr.say.linked(name(cue.shop)));
        await pause(cue.full ? 900 : 560);
        break;
      }
      case 'claimed':
        stage.flag(null);
        host.say(tr.say.claimed);
        break;
      case 'earn':
        // Zaman geçerken ışık da değişiyor.
        if (next?.t === 'light') {
          await Promise.all([earn(cue), stage.light(next.to, 1500)]);
          n += 1;
        } else await earn(cue);
        break;
      case 'light':
        if (cue.to === 'morning') host.sound('morning');
        await stage.light(cue.to, 900);
        break;
      case 'news': {
        host.sound('news');
        const news = tr.news[cue.id];
        host.say(cue.ready ? `${tr.say.news(news.name, news.ready)}. ${tr.ready}!` : tr.say.news(news.name, news.plain));
        await pause(700);
        break;
      }
      case 'rival':
        stage.flag(null);
        host.say(tr.rivalNight[cue.why](rival));
        if (cue.i !== null) {
          void pause(330).then(() => host.sound('rival'));
          await stage.tile(cue.i, after.tiles[cue.i]!, 'drop');
          stage.glow([cue.i], true);
          await pause(700);
        } else await pause(900);
        break;
      case 'sold':
        host.sound('sold');
        after.tiles.forEach((tile, i) => void (own(tile) && stage.confetti(i)));
        await pause(900);
        break;
    }
  }
  stage.flag(flagOf(after));
  if (list.length) stage.roads(links(after));
}
