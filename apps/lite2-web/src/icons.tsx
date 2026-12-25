/** Küçük çizimler: günün anı, butik rengi, yıldız, düğme işaretleri. Yanlarında hep yazı var. */
import type { Color } from '@capital/lite2-model';
import { FASHION_COLOR } from './scene/buildings';

const box = { viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false } as const;

export function Moment({ at }: { at: 0 | 1 | 2 | 3 }) {
  if (at === 3) return <svg {...box} className="moment"><path d="M19.5 14.6A8.2 8.2 0 0 1 9.4 4.5a8.2 8.2 0 1 0 10.1 10.1Z" fill="#8fa4ff" /></svg>;
  const [y, color] = [[15, '#ffb52e'], [12, '#ffc02e'], [15, '#ff8a4a']][at] as [number, string];
  return (
    <svg {...box} className="moment">
      <g stroke={color} strokeWidth="2" strokeLinecap="round">
        {(at === 1 ? [0, 45, 90, 135, 180, 225, 270, 315] : [180, 225, 270, 315, 360]).map((a) => (
          <path key={a} d={`M${12 + 7.6 * Math.cos((a * Math.PI) / 180)} ${y + 7.6 * Math.sin((a * Math.PI) / 180)}l${2.2 * Math.cos((a * Math.PI) / 180)} ${2.2 * Math.sin((a * Math.PI) / 180)}`} />
        ))}
      </g>
      {at === 1 ? <circle cx="12" cy="12" r="4.8" fill={color} /> : <><path d={`M6.8 ${y}a5.2 5.2 0 0 1 10.4 0Z`} fill={color} /><path d="M3 18.6h18" stroke={color} strokeWidth="2" strokeLinecap="round" /></>}
    </svg>
  );
}

/** Kırmızı yuvarlak, mavi kare, sarı üçgen. */
export function Shape({ color }: { color: Color }) {
  const fill = FASHION_COLOR[color];
  return (
    <svg {...box} className="shape">
      {color === 0 ? <circle cx="12" cy="12" r="9" fill={fill} /> : color === 1 ? <rect x="4" y="4" width="16" height="16" rx="2.5" fill={fill} /> : <path d="M12 3.5 21.5 20h-19Z" fill={fill} stroke={fill} strokeWidth="1.5" strokeLinejoin="round" />}
    </svg>
  );
}

export function Star({ on }: { on: boolean }) {
  return <svg {...box} className={on ? 'star on' : 'star'}><path d="m12 2.6 2.9 6.1 6.6.9-4.8 4.6 1.2 6.6-5.9-3.2-5.9 3.2 1.2-6.6L2.5 9.6l6.6-.9Z" /></svg>;
}

/** Sermaye: şehrin içindeki ₺'den ayrı para. */
export function Coin() {
  return <svg {...box} className="coin"><path d="M12 2.5 20 7v10l-8 4.5L4 17V7Z" fill="#ffc02e" stroke="#b97a00" strokeWidth="1.6" strokeLinejoin="round" /><path d="M12 7.2 16 9.5v5l-4 2.3-4-2.3v-5Z" fill="#fff3c9" /></svg>;
}

export function Icon({ name }: { name: 'menu' | 'fresh' | 'pass' | 'flag' | 'person' | 'board' }) {
  const d = {
    menu: 'M5 7h14M5 12h14M5 17h14',
    fresh: 'M19 12a7 7 0 1 1-2.1-5M19 4v4h-4',
    pass: 'm6 6 6 6-6 6M13 6l6 6-6 6',
    flag: 'M6 21V4M6 5h11l-2.5 3.5L17 12H6',
    person: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.5a7.5 7.5 0 0 1 15 0',
    board: 'M4 4h16v16H4ZM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
  }[name];
  return <svg {...box} className="icon"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
