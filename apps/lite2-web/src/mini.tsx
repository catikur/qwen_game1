/** Haritadaki şehrin küçük resmi: satıldığı günkü tahta, yandan ve yukarıdan. */
import { BUILDINGS, boardOf, readLook, type BuildingId, type Level, type LookTile, type Sold } from '@capital/lite2-model';
import { FAMILY_COLOR } from './scene/buildings';
import { tr } from './text/tr';

const GRASS = '#8ad66c';
const WATER = '#5cc6f5';
/** Rakibin binaları: alçak ve soluk, resim oyuncunun şehri. */
const RIVAL = '#d9857c';
/** Bir karonun yarı eni ve yarı boyu. */
const [W, H] = [10, 5];

const at = (n: number): string => n.toFixed(1);
const darker = (hex: string, by: number): string =>
  `#${[1, 3, 5].map((i) => Math.round(Number.parseInt(hex.slice(i, i + 2), 16) * by).toString(16).padStart(2, '0')).join('')}`;

/** Karonun üstündeki eşkenar dörtgen; `r` yarı eni (1: karonun tamamı), `up` yüksekliği. */
const top = (x: number, y: number, r: number, up: number): string => `M${at(x)} ${at(y - H * r - up)}L${at(x + W * r)} ${at(y - up)}L${at(x)} ${at(y + H * r - up)}L${at(x - W * r)} ${at(y - up)}Z`;
/** Yüksekliğin görünen iki yüzü. */
const side = (x: number, y: number, r: number, up: number, to: -1 | 1): string => `M${at(x + to * W * r)} ${at(y - up)}L${at(x)} ${at(y + H * r - up)}V${at(y + H * r)}L${at(x + to * W * r)} ${at(y)}Z`;

function blockOf(k: BuildingId, l: Level): { color: string; r: number; up: number } {
  const { role, family } = BUILDINGS[k];
  const color = k === 'park' ? '#2f9a4e' : k === 'house' ? '#f2efe6' : FAMILY_COLOR[family ?? 'special'];
  if (role === 'raw' || k === 'park') return { color, r: 0.86, up: 1 + l };
  if (role === 'process') return { color: darker(color, 0.86), r: 0.72, up: 3 + 2 * l };
  return { color, r: 0.66, up: (role === 'shop' ? 5 : 3) + 4 * l };
}

/** Tahtası bilinmeyen (Tur 126'dan önce satılan) şehir: ortasında yıldızı kadar ev. */
function plain(size: number, stars: number): LookTile[] {
  const mid = Math.floor(size / 2) * (size + 1);
  return Array.from({ length: size * size }, (_, i) => ([mid, mid - 1, mid + 1].slice(0, stars).includes(i) ? { k: 'house', l: 1 } : null));
}

export function MiniCity({ city }: { city: Pick<Sold, 'look' | 'size' | 'stars'> }) {
  const size = boardOf(city.size);
  const read = readLook(city.look, size);
  const tiles = read.length ? read : plain(size, city.stars);
  const place = (i: number): [number, number] => [((i % size) - Math.floor(i / size)) * W, ((i % size) + Math.floor(i / size) + 1) * H];
  const base = size * H;
  return (
    <svg className="mini" viewBox={`${-size * W} -14 ${2 * size * W} ${2 * base + 19}`} role="img" aria-label={read.length ? tr.miniLabel : tr.miniPlain}>
      <path d={side(0, base, size, 0, -1).replace(/V.*$/, `v4L${-size * W} ${base + 4}Z`)} fill="#a9825a" />
      <path d={side(0, base, size, 0, 1).replace(/V.*$/, `v4L${size * W} ${base + 4}Z`)} fill="#8d6a47" />
      <path d={top(0, base, size, 0)} fill={GRASS} />
      <path d={tiles.flatMap((tile, i) => (tile === 'water' ? [top(...place(i), 1, 0)] : [])).join('')} fill={WATER} />
      {tiles.map((tile, i) => {
        if (!tile || tile === 'water') return null;
        const [x, y] = place(i);
        const { color, r, up } = tile === 'rival' ? { color: RIVAL, r: 0.56, up: 5 } : blockOf(tile.k, tile.l);
        return (
          <g key={i} data-block="">
            <path d={side(x, y, r, up, -1)} fill={darker(color, 0.82)} />
            <path d={side(x, y, r, up, 1)} fill={darker(color, 0.66)} />
            <path d={top(x, y, r, up)} fill={color} />
          </g>
        );
      })}
    </svg>
  );
}
