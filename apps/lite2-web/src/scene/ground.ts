/** Zemin: arsalar, yollar ve şehrin çevresi. Kıyı, tahtanın dışında denize açılıyor. */
import { CircleGeometry, Group } from 'three';
import type { LandId } from '@capital/lite2-model';
import { bake, type Paint } from './bake';
import { GOLD, box, group, pine, put, ring, sph, tree } from './shapes';

/** Arsanın üst yüzü: bina buraya oturuyor. */
export const HEIGHT: Record<LandId | 'plain', number> = { plain: 0.014, water: -0.11, plaza: 0.024, fertile: 0.028, hill: 0.15, grove: 0.018, road: 0.018 };
const WATER: Paint = { color: '#5cc6f5', gloss: 0.6 };
const FOAM: Paint = { color: '#c9efff', gloss: 0.5 };
const SAND = '#eed9a4';
const PAVE = '#f1dfc0';
const MEADOW = '#9fdb78';
const UNDER = '#84c463';
/** Çevrenin genişliği (arsa): dikey telefonda ekranın üstünü ve altını dolduracak kadar. */
const AROUND = 8;
/** Ondan sonrası boş kır ve düz deniz: panel kapanınca dünyanın kenarı görünmesin. */
const BEYOND = 17;

/** Her yerde aynı çıkan zar: çevrenin ağaçları açılıştan açılışa yer değiştirmesin. */
const dice = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function plot(g: Group, kind: LandId | null, i: number, size: number): void {
  const t = group(g, (i % size) - (size - 1) / 2, 0, Math.floor(i / size) - (size - 1) / 2);
  switch (kind) {
    case 'water':
      box(t, WATER, 1.02, 0.05, 1.02, 0, -0.17, 0, 0.004);
      for (const [x, z, w] of [[-0.18, -0.2, 0.26], [0.16, 0.05, 0.3], [-0.12, 0.28, 0.2]] as const) box(t, FOAM, w, 0.008, 0.026, x, -0.119, z, 0.003);
      break;
    case 'plaza':
      box(t, '#f6ead3', 0.9, 0.08, 0.9, 0, -0.056, 0, 0.04);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a + b) % 2) box(t, '#e2cba6', 0.27, 0.012, 0.27, a * 0.28, 0.018, b * 0.28, 0.008);
      ring(t, GOLD, 0.14, 0.022, 0, 0.034, 0).rotation.x = Math.PI / 2;
      for (const [x, z] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]] as const) sph(t, '#e8618c', 0.03, x, 0.045, z, 7);
      break;
    case 'fertile':
      box(t, '#8a5a34', 0.9, 0.08, 0.9, 0, -0.056, 0, 0.05);
      for (let a = 0; a < 5; a++) box(t, '#a8733f', 0.8, 0.035, 0.075, 0, 0.01, -0.32 + a * 0.16, 0.012);
      for (const [x, z] of [[-0.3, -0.24], [0.1, -0.08], [0.3, 0.24], [-0.15, 0.24], [0.28, -0.24], [-0.32, 0.07]] as const) {
        sph(t, '#7ed35c', 0.026, x - 0.016, 0.06, z, 6);
        sph(t, '#6cc24e', 0.026, x + 0.018, 0.064, z, 6);
      }
      break;
    case 'hill':
      box(t, '#58a748', 0.92, 0.17, 0.92, 0, -0.06, 0, 0.08);
      box(t, '#7fd068', 0.76, 0.07, 0.76, 0, 0.08, 0, 0.05);
      sph(t, '#b8c0cc', 0.06, -0.36, 0.1, 0.36, 7);
      sph(t, '#cfd6e0', 0.045, -0.26, 0.1, 0.41, 7);
      pine(group(t, 0, 0.14, 0), 0.28, -0.26, 0.9);
      pine(group(t, 0, 0.14, 0), 0.16, -0.32, 0.65);
      break;
    case 'grove':
      box(t, '#4fa85a', 0.9, 0.08, 0.9, 0, -0.062, 0, 0.05);
      for (const [x, z, s] of [[-0.29, -0.28, 1.15], [0.28, -0.3, 1], [-0.31, 0.25, 0.95], [0.32, 0.27, 1.1], [0, -0.35, 0.85]] as const) tree(t, x, z, s, '#3f9a55');
      sph(t, '#e8433b', 0.02, 0.12, 0.03, 0.3, 6);
      sph(t, '#e8433b', 0.016, 0.17, 0.028, 0.34, 6);
      break;
    case 'road':
      // Anayol: arsanın önünden geçen asfalt.
      box(t, '#9fd07a', 0.9, 0.08, 0.9, 0, -0.062, 0, 0.04);
      box(t, '#6d7590', 0.9, 0.012, 0.32, 0, 0.016, 0.22, 0.004);
      for (let a = 0; a < 3; a++) box(t, '#fff6d6', 0.15, 0.006, 0.026, -0.29 + a * 0.29, 0.025, 0.22, 0.002);
      break;
    default: {
      const light = ((i % size) + Math.floor(i / size)) % 2;
      box(t, light ? '#8ad66c' : '#7bcb5e', 0.9, 0.08, 0.9, 0, -0.066, 0, 0.05);
      for (let n = 0; n < 3; n++) {
        const [x, z] = [dice(i, n) * 0.66 - 0.33, dice(n, i + 7) * 0.66 - 0.33];
        sph(t, ['#fff6b8', '#ffffff', '#f9b8cf'][n]!, 0.014, x, 0.024, z, 5);
      }
    }
  }
}

/** `board`: arsalar (gölge düşürüyor). `around`: kır, deniz, ağaçlar (yalnız gölge alıyor). */
export function ground(land: readonly (LandId | null)[], size: number): { board: Group; around: Group } {
  const board = new Group();
  const half = size / 2;
  // Yollar arsaların arasındaki aralık; suyun altında yok, deniz tahtanın içine giriyor.
  land.forEach((kind, i) => {
    if (kind !== 'water') box(board, PAVE, 1.16, 0.16, 1.16, (i % size) - half + 0.5, -0.2, Math.floor(i / size) - half + 0.5, 0.01);
    plot(board, kind, i, size);
  });

  const around = new Group();
  const wet = (x: number, z: number): boolean => {
    const clamp = (v: number): number => Math.min(size - 1, Math.max(0, v));
    return land[clamp(z) * size + clamp(x)] === 'water';
  };
  box(around, MEADOW, size + BEYOND * 2, 0.1, size + BEYOND * 2, 0, -0.27, 0, 0.04);
  const near = (v: number): boolean => v >= -AROUND && v < size + AROUND;
  for (let z = -BEYOND; z < size + BEYOND; z++) {
    // Yan yana su karoları tek parça.
    for (let x = -BEYOND; x < size + BEYOND; x++) {
      const inside = x >= 0 && z >= 0 && x < size && z < size;
      const [cx, cz] = [x - half + 0.5, z - half + 0.5];
      if (wet(x, z)) {
        if (inside) continue;
        let end = x;
        while (end + 1 < size + BEYOND && wet(end + 1, z) && !(end + 1 >= 0 && end + 1 < size && z >= 0 && z < size)) end += 1;
        const run = end - x + 1;
        box(around, SAND, run + 0.36, 0.05, 1.36, cx + (run - 1) / 2, -0.19, cz, 0.01);
        box(around, WATER, run + 0.02, 0.05, 1.02, cx + (run - 1) / 2, -0.17, cz, 0.004);
        for (let n = x; n <= end; n += 1) if (near(n) && near(z) && dice(n, z) > 0.45) box(around, FOAM, 0.2 + dice(z, n) * 0.25, 0.008, 0.026, n - half + 0.5 + dice(n, z + 3) * 0.4 - 0.2, -0.119, cz + dice(z, n + 5) * 0.6 - 0.3, 0.003);
        x = end;
        continue;
      }
      if (inside || !near(x) || !near(z) || x >= -1 && z >= -1 && x <= size && z <= size) continue;
      const luck = dice(x + 31, z + 17);
      const at = group(around, cx + dice(x, z) * 0.5 - 0.25, -0.17, cz + dice(z, x) * 0.5 - 0.25);
      if (luck > 0.62) {
        const needles = luck > 0.8;
        for (let n = 0; n < (needles ? 3 : 2); n++) {
          const [tx, tz, s] = [dice(n, x) * 0.7 - 0.35, dice(n, z) * 0.7 - 0.35, 1.5 + dice(x, n) * 0.9];
          put(at, new CircleGeometry(0.11 * s, 9), UNDER, tx + 0.06 * s, 0.006, tz - 0.03 * s).rotation.x = -Math.PI / 2;
          if (needles) pine(at, tx, tz, s, n % 2 ? '#4fb069' : '#43a260');
          else tree(at, tx, tz, s, n % 2 ? '#74cf7c' : '#5abb66');
        }
      }
      else if (luck > 0.5) box(at, luck > 0.56 ? '#e9cf73' : '#c3e08d', 0.95, 0.03, 0.95, 0, -0.012, 0, 0.01);
      else if (luck < 0.06) sph(at, '#94d870', 0.9, 0, -0.55, 0, 16);
    }
  }
  return { board: bake(board, { shade: false }), around: bake(around, { shade: false, shadow: false }) };
}
