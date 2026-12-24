/** Üst çubuk: kasa, gelir, gün, rakiple pay; altında günün haberi ve modası. */
import { useLayoutEffect, useRef, type Ref } from 'react';
import { cityIncome, fashionColor, rivalRate, type Game } from '@capital/lite2-model';
import { Icon, Moment, Shape } from './icons';
import { money } from './text/format';
import { tr } from './text/tr';

/** Kasa: değer değişince `ms` boyunca sayıyor. Her karede React değil, yalnız yazı değişiyor. */
export function Cash({ value, ms }: { value: number; ms: number }) {
  const text = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  useLayoutEffect(() => {
    const from = shown.current;
    const start = performance.now();
    let frame = 0;
    const step = (now: number): void => {
      const t = ms ? Math.min(1, Math.max(0, (now - start) / ms)) : 1;
      shown.current = from + (value - from) * (1 - (1 - t) ** 3);
      if (text.current) text.current.textContent = money(shown.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    // Arka planda kare gelmiyor: dönünce eski para görünmesin.
    const end = setTimeout(() => step(start + ms), ms + 60);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(end);
    };
  }, [value, ms]);
  return <span ref={text} className="cash" data-value={Math.round(value)} />;
}

export function Header({ g, cash, ms, onMenu, ref }: { g: Game; cash: number; ms: number; onMenu: () => void; ref: Ref<HTMLElement> }) {
  const mine = cityIncome(g).total;
  const theirs = rivalRate(g);
  const rival = tr.rival[g.city.rival].name;
  const share = mine + theirs > 0 ? Math.round((mine / (mine + theirs)) * 100) : null;
  const at = g.phase === 'night' || g.phase === 'end' ? 3 : g.part;
  const fashion = g.city.families.includes('fashion') && g.phase !== 'end';
  // Akşamdan sonra bugünün modası bitti: yarına hazırlanılıyor.
  const late = at >= 2 && g.day < g.city.days;
  const color = fashionColor(g.city.seed, g.day + (late ? 1 : 0));
  return (
    <header ref={ref} className="top">
      <div className="bar">
        <div className="money">
          <Cash value={cash} ms={ms} />
          <span className="rate">{tr.perHour(mine)}</span>
        </div>
        <div className="when">
          <strong><Moment at={at} />{at === 3 ? tr.night : tr.part[at]}</strong>
          <span>{tr.dayOf(tr.city[g.city.name]!, g.day, g.city.days)}</span>
        </div>
        <button className="round" onClick={onMenu} aria-label={tr.menu}><Icon name="menu" /></button>
        <div className="share" role="img" aria-label={share === null ? tr.shareEmpty : tr.shareLabel(share, rival)}>
          <span>{share === null ? tr.shareEmpty : tr.share(share)}</span>
          <i><b style={{ width: `${share ?? 50}%` }} className={share === null ? 'even' : ''} /></i>
          <span>{rival.split(' ')[0]}</span>
        </div>
      </div>
      <div className="chips">
        {g.live && <p className={g.live.ready ? 'news ready' : 'news'}><strong>{tr.news[g.live.id].name}</strong> {g.live.ready ? tr.news[g.live.id].ready : tr.news[g.live.id].plain}</p>}
        {fashion && <p className="fashion"><Shape color={color} />{late ? tr.fashionTomorrow(tr.color[color]!.name) : tr.fashionToday(tr.color[color]!.name)}</p>}
      </div>
    </header>
  );
}
