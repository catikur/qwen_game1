/**
 * Binaların oyuncak modelleri. Seviye büyüdükçe biçim değişiyor: küçük dükkân,
 * asıl bina, katlı ve altın kenarlı hali. Her binanın üstünde ne yaptığını
 * söyleyen bir simge var; ad okumadan tanınsın.
 */
import { CylinderGeometry, Group } from 'three';
import type { BuildingId, Color, FamilyId, Level } from '@capital/lite2-model';
import { bake } from './bake';
import { INDUSTRY } from './industry';
import { GOLD, LAMP, STEEL, box, crate, crowd, cyl, door, field, gable, glass, group, lamp, person, put, ring, sack, shop, slab, sph, tree, windows, type Coat } from './shapes';

export const FAMILY_COLOR: Record<FamilyId | 'special', string> = { bread: '#f0a020', coffee: '#1f8f86', fashion: '#e8618c', leather: '#a5602e', tech: '#6a5cf0', energy: '#a8c400', auto: '#4a5a78', aviation: '#6fc3f2', special: '#3e8bff' };
/** Butik’in renkleri (0 kırmızı, 1 mavi, 2 sarı); her birinin tabelası ayrı şekil. */
export const FASHION_COLOR = ['#e8453c', '#2f7df0', '#f5b81c'] as const;
export const RIVAL_COLOR = '#e2342e';

const WHITE = '#fffaf0';
const WOOD = '#8a5f3c';

function croissant(g: Group, scale: number, x: number, y: number, z: number): void {
  const c = group(g, x, y, z, scale);
  c.rotation.set(0.75, 0.35, 0);
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.36;
    const bun = sph(c, i % 2 ? '#d98b32' : '#f0ab4a', 0.075 - Math.abs(i) * 0.014, Math.sin(a) * 0.15, 0, 0.15 - Math.cos(a) * 0.15, 8);
    bun.scale.set(0.8, 0.9, 1.15);
    bun.rotation.y = -a;
  }
}
function cup(g: Group, scale: number, x: number, y: number, z: number): void {
  const c = group(g, x, y, z, scale);
  cyl(c, '#fffdf8', 0.21, 0.17, 0.024, 0, 0, 0, 22);
  cyl(c, { color: '#fffdf8', gloss: 0.4 }, 0.165, 0.115, 0.2, 0, 0.02, 0, 22);
  cyl(c, '#6b3a1e', 0.142, 0.142, 0.012, 0, 0.213, 0, 20);
  ring(c, '#fffdf8', 0.066, 0.02, 0.17, 0.125, 0);
}
function boot(g: Group, scale: number, x: number, y: number, z: number): void {
  const c = group(g, x, y, z, scale);
  c.rotation.set(0.25, 0.25, 0);
  const leather = { color: '#b06a34', gloss: 0.3 };
  box(c, '#fff3dc', 0.4, 0.035, 0.18, 0, 0, 0, 0.015);
  box(c, leather, 0.37, 0.1, 0.16, 0, 0.03, 0, 0.045);
  box(c, leather, 0.17, 0.22, 0.16, -0.1, 0.06, 0, 0.04);
  box(c, GOLD, 0.175, 0.024, 0.165, -0.1, 0.24, 0, 0.008);
}
function spool(g: Group, scale: number, x: number, y: number, z: number, coat: string): void {
  const c = group(g, x, y, z, scale);
  cyl(c, '#f6e7cc', 0.1, 0.1, 0.03, 0, 0, 0, 14);
  cyl(c, coat, 0.076, 0.076, 0.15, 0, 0.03, 0, 14);
  cyl(c, '#f6e7cc', 0.1, 0.1, 0.03, 0, 0.18, 0, 14);
}
function tractor(g: Group, x: number, z: number): void {
  const t = group(g, x, 0.03, z);
  box(t, '#e2543e', 0.15, 0.08, 0.1, 0, 0.03, 0, 0.02);
  box(t, glass(4), 0.075, 0.07, 0.085, -0.03, 0.1, 0, 0.012);
  for (const [wx, r] of [[-0.05, 0.045], [0.055, 0.03]] as const) {
    const wheel = cyl(t, '#2b2f45', r, r, 0.13, wx, r - 0.065, 0, 12);
    wheel.rotation.x = Math.PI / 2;
  }
}
/** Rüzgâr gülü ya da değirmen kanadı: `spin` hızında dönüyor. */
function sails(g: Group, x: number, y: number, z: number, spin: number, blades: number, blade: (arm: Group) => void): Group {
  const hub = group(g, x, y, z);
  hub.userData.spin = spin;
  for (let i = 0; i < blades; i++) {
    const arm = group(hub);
    arm.rotation.z = (i * Math.PI * 2) / blades + 0.5;
    blade(arm);
  }
  return hub;
}
function windmill(g: Group, x: number, z: number, h: number): void {
  cyl(g, '#fbfcff', 0.013, 0.027, h, x, 0.03, z, 10);
  const hub = sails(g, x, h + 0.03, z + 0.035, 2.1, 3, (arm) => void box(arm, '#fbfcff', 0.036, h * 0.38, 0.012, 0.008, 0.01, 0, 0.012));
  hub.rotation.y = 0.35;
  sph(hub, '#35c49a', 0.026, 0, 0, 0.012, 8);
}
function cow(g: Group, x: number, z: number, turn: number): void {
  const c = group(g, x, 0.03, z);
  c.rotation.y = turn;
  box(c, WHITE, 0.14, 0.075, 0.075, 0, 0.045, 0, 0.022);
  box(c, WOOD, 0.05, 0.05, 0.08, 0.02, 0.06, 0, 0.012);
  box(c, WHITE, 0.05, 0.05, 0.05, 0.09, 0.085, 0, 0.012);
  box(c, '#f2a7a0', 0.018, 0.026, 0.04, 0.118, 0.085, 0, 0.008);
  for (const a of [-0.045, 0.045]) for (const b of [-0.024, 0.024]) box(c, '#e9ddc9', 0.018, 0.05, 0.018, a, 0, b, 0.004);
}
function hide(g: Group, x: number, z: number, coat: string): void {
  box(g, WOOD, 0.014, 0.23, 0.014, x - 0.075, 0, z, 0.004);
  box(g, WOOD, 0.014, 0.23, 0.014, x + 0.075, 0, z, 0.004);
  box(g, WOOD, 0.17, 0.014, 0.014, x, 0.225, z, 0.004);
  slab(g, coat, [[-0.06, 0], [-0.03, 0.03], [0.03, 0.03], [0.06, 0], [0.05, 0.09], [0.062, 0.17], [-0.062, 0.17], [-0.05, 0.09]], 0.012, x, 0.055, z);
}
function cottage(g: Group, x: number, z: number, wall: string, roof: string, n: number): void {
  box(g, wall, 0.27, 0.19, 0.24, x, 0, z, 0.02);
  gable(g, roof, 0.31, 0.15, 0.29, x, 0.18, z);
  box(g, '#c0705a', 0.045, 0.11, 0.045, x - 0.08, 0.23, z - 0.04, 0.008);
  box(g, glass(n), 0.07, 0.07, 0.02, x - 0.06, 0.08, z + 0.12, 0.008);
  box(g, glass(n + 1), 0.02, 0.07, 0.08, x + 0.135, 0.08, z, 0.008);
  door(g, roof, x + 0.055, z + 0.12, 0.12);
}
function stall(g: Group, x: number, z: number, coat: string, goods: string): void {
  box(g, '#c08a52', 0.24, 0.08, 0.13, x, 0, z, 0.014);
  box(g, goods, 0.21, 0.028, 0.1, x, 0.075, z, 0.012);
  for (const sx of [-0.105, 0.105]) cyl(g, WHITE, 0.008, 0.008, 0.25, x + sx, 0, z - 0.05, 6);
  for (let i = 0; i < 4; i++) {
    const strip = box(g, i % 2 ? WHITE : coat, 0.068, 0.018, 0.2, x + (i - 1.5) * 0.067, 0.24, z, 0.006);
    strip.rotation.x = 0.28;
  }
}

const MODEL: Record<BuildingId, (g: Group, l: Level, color: Color) => void> = {
  ...INDUSTRY,
  wheat(g, l) {
    field(g, '#b98a4a');
    const rows = [0, 4, 6, 6][l]!;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < 7; j++) {
        if (l > 1 && i > 3 && j > 4) continue;
        const [x, z] = [-0.35 + (i * 0.7) / (rows - 1), -0.36 + j * 0.12];
        const h = [0, 0.13, 0.18, 0.2][l]! + ((i * 3 + j) % 3) * 0.018;
        const gold = (i + j) % 3 ? '#f6c945' : '#eab22f';
        cyl(g, gold, 0.052, 0.026, h, x, 0.03, z, 6).rotation.z = ((i + j) % 2 ? 1 : -1) * 0.06;
        cyl(g, gold, 0.008, 0.052, 0.045, x, 0.03 + h, z, 6);
      }
    }
    if (l > 1) tractor(g, 0.28, 0.34);
    if (l === 3) {
      cyl(g, STEEL, 0.1, 0.1, 0.36, -0.3, 0.02, -0.28, 16);
      cyl(g, '#d9663c', 0.01, 0.115, 0.1, -0.3, 0.38, -0.28, 16);
    }
  },
  mill(g, l) {
    const h = [0, 0.4, 0.52, 0.6][l]!;
    const x = l === 3 ? -0.1 : -0.02;
    cyl(g, '#fff6e2', 0.15, 0.235, h, x, 0, -0.06, 10);
    cyl(g, l === 3 ? GOLD : '#d9663c', 0.012, 0.2, 0.19, x, h, -0.06, 10);
    door(g, WOOD, x, 0.165);
    box(g, glass(0), 0.07, 0.08, 0.02, x, h * 0.6, 0.12, 0.01);
    sails(g, x, h + 0.02, 0.17, 0.7, 4, (arm) => {
      box(arm, WOOD, 0.018, h * 0.62, 0.018, 0, 0, 0, 0.005);
      box(arm, '#fffdf5', 0.09, h * 0.44, 0.012, 0.05, h * 0.15, 0, 0.008);
    });
    if (l === 3) {
      box(g, '#f1d9b0', 0.27, 0.2, 0.34, 0.25, 0, -0.14, 0.02);
      gable(g, '#d9663c', 0.32, 0.13, 0.4, 0.25, 0.19, -0.14);
    }
    const sacks: [number, number][] = [[0.3, 0.3], [0.38, 0.2], [0.23, 0.38], [0.36, 0.36]];
    sacks.slice(0, l + 1).forEach(([sx, sz]) => sack(g, sx, sz));
    tree(g, -0.35, 0.33, 0.9);
  },
  bakery(g, l) {
    const top = shop(g, l, '#fff1d6', '#e0912f');
    box(g, '#c94f3d', 0.09, 0.16, 0.09, l === 1 ? 0.1 : 0.17, top - 0.02, -0.2, 0.014);
    croissant(g, [0, 0.95, 1.3, 1.5][l]!, l === 1 ? -0.06 : -0.07, top + 0.08, -0.04);
    if (l > 1) crate(g, 0.35, 0.32, '#eab25c');
    crowd(g, l, ['#3e8bff', '#e8618c', '#35c49a']);
  },
  coffeefarm(g, l) {
    field(g, '#7a5233');
    const [cols, rows] = [[0, 3, 4, 4][l]!, [0, 3, 4, 5][l]!];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (l === 3 && i === 0 && j === 0) continue;
        const [x, z] = [-0.33 + (i * 0.66) / (cols - 1), -0.33 + (j * 0.66) / (rows - 1)];
        const r = l === 1 ? 0.088 : 0.082;
        sph(g, (i + j) % 2 ? '#2f8f55' : '#3a9e5f', r, x, 0.03 + r, z, 8);
        for (const [a, b, c] of [[0.05, 0.1, 0.05], [-0.03, 0.13, 0.055], [0.05, 0.05, 0.065]] as const) sph(g, '#e8433b', 0.019, x + a, 0.03 + b, z + c, 4);
      }
    }
    if (l === 3) {
      box(g, '#f0dfc0', 0.22, 0.2, 0.2, -0.32, 0.02, -0.32, 0.02);
      gable(g, '#1f8f86', 0.26, 0.11, 0.25, -0.32, 0.21, -0.32);
    }
    if (l > 1) crate(g, 0.12, 0.4, '#e8433b', 0.03);
  },
  roast(g, l) {
    const [w, h] = [[0, 0.46, 0.62, 0.64][l]!, [0, 0.27, 0.33, 0.52][l]!];
    box(g, '#c86f4a', w, h, 0.46, -0.04, 0, -0.1, 0.03);
    box(g, '#8a4a32', w + 0.04, 0.045, 0.5, -0.04, h, -0.1, 0.018);
    windows(g, w, 0.46, -0.04, -0.1, 0.07, h - 0.1, l === 3 ? 2 : 1, 3);
    for (const [x, s] of ([[-0.22, 1], [-0.08, 0.8]] as const).slice(0, l === 3 ? 2 : 1)) {
      cyl(g, '#6b3a28', 0.05, 0.06, 0.32 * s, x, h + 0.02, -0.22, 12);
      cyl(g, '#e9d8c4', 0.06, 0.06, 0.04, x, h + 0.32 * s, -0.22, 12);
    }
    // Kavurma kazanı ve üstündeki büyük çekirdek.
    cyl(g, STEEL, 0.115, 0.115, 0.17, 0.13, h + 0.03, -0.08, 18);
    const bean = sph(g, { color: '#6b3a1e', gloss: 0.4 }, [0, 0.085, 0.105, 0.125][l]!, 0.13, h + 0.27, -0.08, 14);
    bean.scale.set(1.25, 0.8, 0.85);
    bean.rotation.set(0.5, 0.5, 0.3);
    const sacks: [number, number][] = [[0.28, 0.28], [0.38, 0.22], [0.31, 0.38], [-0.3, 0.3]];
    sacks.slice(0, l + 1).forEach(([x, z]) => sack(g, x, z, '#c69b6d'));
  },
  cafe(g, l) {
    const top = shop(g, l, '#f7ead9', '#1f8f86');
    cup(g, [0, 0.72, 1, 1.12][l]!, -0.05, top, -0.06);
    const tables: [number, number, string][] = [[0.33, 0.33, '#ff8a3d'], [-0.31, 0.36, '#1f8f86'], [0.38, 0.02, '#e8618c']];
    for (const [x, z, c] of tables.slice(0, l)) {
      cyl(g, WHITE, 0.007, 0.007, 0.2, x, 0, z, 6);
      cyl(g, c, 0.005, 0.095, 0.055, x, 0.19, z, 8);
      cyl(g, '#c98a5e', 0.05, 0.05, 0.012, x, 0.07, z, 10);
    }
    person(g, 0.2, 0.4, '#3e8bff');
    if (l > 1) person(g, -0.18, 0.42, '#f2b544');
  },
  cotton(g, l) {
    field(g, '#96694a');
    const [cols, rows] = [[0, 3, 4, 4][l]!, [0, 4, 5, 5][l]!];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if ((l > 1 && i === cols - 1 && j === rows - 1) || (l === 3 && i === 0 && j < 2)) continue;
        const [x, z] = [-0.34 + (i * 0.68) / (cols - 1), -0.34 + (j * 0.68) / (rows - 1)];
        cyl(g, '#5f9a52', 0.045, 0.02, 0.09, x, 0.03, z, 7);
        sph(g, '#fffefb', 0.046, x - 0.02, 0.15, z, 7);
        sph(g, '#f4f1ea', 0.038, x + 0.032, 0.145, z + 0.025, 6);
      }
    }
    if (l > 1) for (const [y, s] of [[0.03, 1], [0.13, 0.75]] as const) box(g, '#fffefb', 0.17 * s, 0.1, 0.13 * s, 0.32, y, 0.33, 0.03);
    if (l > 1) box(g, FAMILY_COLOR.fashion, 0.03, 0.104, 0.134, 0.32, 0.03, 0.33, 0.008);
    if (l === 3) {
      box(g, '#fff1f5', 0.24, 0.22, 0.3, -0.3, 0.02, -0.26, 0.02);
      gable(g, '#c75080', 0.28, 0.13, 0.36, -0.3, 0.23, -0.26);
      door(g, '#c75080', -0.3, -0.1);
    }
  },
  textile(g, l) {
    const teeth = l === 1 ? 2 : 3;
    const w = teeth * 0.235;
    const h = l === 3 ? 0.36 : 0.26;
    box(g, '#f4dce6', w + 0.02, h, 0.5, -0.04, 0, -0.1, 0.024);
    for (let i = 0; i < teeth; i++) {
      const x = -0.04 - w / 2 + i * 0.235;
      slab(g, '#c75080', [[0, 0], [0.235, 0], [0, 0.16]], 0.5, x, h - 0.005, -0.1);
      box(g, glass(i), 0.012, 0.09, 0.4, x - 0.002, h + 0.025, -0.1, 0.004);
    }
    windows(g, w + 0.02, 0.5, -0.04, -0.1, 0.06, h - 0.07, l === 3 ? 2 : 1, teeth + 1);
    spool(g, l === 1 ? 0.85 : 1, 0.29, 0, 0.32, '#7c6bf0');
    if (l > 1) spool(g, 0.85, 0.1, 0, 0.34, '#ff8a3d');
    if (l === 3) spool(g, 1.35, 0.2, h + 0.02, -0.1, FAMILY_COLOR.fashion);
  },
  boutique(g, l, color) {
    const c = FASHION_COLOR[color];
    const top = shop(g, l, '#fff3f6', c);
    // Tabela: kırmızı yuvarlak, mavi kare, sarı üçgen. Renk körü oyuncu şekilden biliyor.
    const s = [0, 0.8, 1, 1.15][l]!;
    const sign = group(g, -0.03, top, 0.02, s);
    sign.rotation.x = -0.35;
    cyl(sign, WHITE, 0.012, 0.012, 0.12, 0, 0, 0, 7);
    if (color === 0) {
      cyl(sign, { color: c, gloss: 0.3 }, 0.145, 0.145, 0.05, 0, 0.215, 0, 26).rotation.x = Math.PI / 2;
      cyl(sign, WHITE, 0.085, 0.085, 0.056, 0, 0.212, 0, 22).rotation.x = Math.PI / 2;
    } else if (color === 1) {
      box(sign, { color: c, gloss: 0.3 }, 0.26, 0.26, 0.05, 0, 0.1, 0, 0.02);
      box(sign, WHITE, 0.14, 0.14, 0.056, 0, 0.16, 0, 0.01);
    } else {
      slab(sign, { color: c, gloss: 0.3 }, [[-0.17, 0], [0.17, 0], [0, 0.29]], 0.05, 0, 0.09, 0);
      slab(sign, WHITE, [[-0.08, 0], [0.08, 0], [0, 0.135]], 0.056, 0, 0.13, 0);
    }
    // Vitrindeki manken ve kapıdaki alışveriş torbası.
    box(g, c, 0.075, 0.09, 0.045, 0.31, 0, 0.3, 0.01);
    ring(g, GOLD, 0.022, 0.006, 0.31, 0.092, 0.3, Math.PI);
    crowd(g, l, ['#7c6bf0', '#35c49a', '#ff8a3d']);
  },
  ranch(g, l) {
    field(g, '#86c25f');
    const s = [0, 0.8, 1, 1.12][l]!;
    const barn = group(g, -0.16, 0.02, -0.2, s);
    box(barn, '#c8463a', 0.36, 0.2, 0.32, 0, 0, 0, 0.02);
    gable(barn, '#7d3a30', 0.42, 0.15, 0.38, 0, 0.19, 0);
    box(barn, WHITE, 0.13, 0.15, 0.02, 0, 0, 0.16, 0.008);
    for (const a of [-0.8, 0.8]) box(barn, '#c8463a', 0.016, 0.17, 0.012, 0, -0.01, 0.168, 0.003).rotation.z = a;
    const cows: [number, number, number][] = [[0.18, 0.18, 0.4], [-0.16, 0.26, 2.6], [0.28, -0.1, 1.2], [0.06, 0.36, 3.4]];
    cows.slice(0, l + 1).forEach(([x, z, turn]) => cow(g, x, z, turn));
    for (let i = 0; i < 6; i++) {
      const t = -0.4 + i * 0.16;
      box(g, WHITE, 0.02, 0.09, 0.02, t, 0.02, 0.42, 0.004);
      box(g, WHITE, 0.02, 0.09, 0.02, 0.42, 0.02, t, 0.004);
    }
    box(g, WHITE, 0.84, 0.016, 0.012, 0, 0.07, 0.42, 0.004);
    box(g, WHITE, 0.012, 0.016, 0.84, 0.42, 0.07, 0, 0.004);
    if (l === 3) {
      cyl(g, STEEL, 0.085, 0.085, 0.4, 0.17, 0.02, -0.32, 14);
      sph(g, STEEL, 0.085, 0.17, 0.42, -0.32, 12);
    } else if (l === 2) for (const [x, z] of [[0.16, -0.34], [0.3, -0.32]] as const) cyl(g, '#eab84f', 0.06, 0.06, 0.1, x, 0.03, z, 12);
  },
  tannery(g, l) {
    const [w, h] = [[0, 0.42, 0.56, 0.58][l]!, [0, 0.24, 0.29, 0.5][l]!];
    box(g, '#e8c79c', w, h, 0.38, -0.1, 0, -0.18, 0.024);
    gable(g, '#8a4a2a', w + 0.05, 0.17, 0.46, -0.1, h - 0.01, -0.18);
    door(g, '#8a4a2a', -0.1, 0.016);
    windows(g, w, 0.38, -0.1, -0.18, 0.07, h - 0.09, l === 3 ? 2 : 1, 3);
    // Kireç ve boya kuyuları.
    const vats: [number, number, string][] = [[0.32, -0.1, '#c9793d'], [0.32, 0.1, '#a5492e'], [0.32, -0.3, '#e0b070']];
    for (const [x, z, c] of vats.slice(0, l)) {
      cyl(g, '#d8cbb8', 0.085, 0.095, 0.075, x, 0, z, 16);
      cyl(g, { color: c, gloss: 0.6 }, 0.068, 0.068, 0.012, x, 0.07, z, 14);
    }
    const hides: [number, number, string][] = [[-0.26, 0.32, '#c27a42'], [-0.05, 0.36, '#a5602e'], [0.17, 0.33, '#d9995c']];
    for (const [x, z, c] of hides.slice(0, l)) hide(g, x, z, c);
  },
  shoe(g, l) {
    const top = shop(g, l, '#fbe6cb', '#a5602e');
    boot(g, [0, 0.8, 1.05, 1.2][l]!, -0.02, top, -0.05);
    for (const [x, z] of ([[0.35, 0.34], [0.35, 0.22]] as const).slice(0, l === 1 ? 0 : 2)) box(g, x === 0.35 && z > 0.3 ? '#a5602e' : '#e9c08d', 0.1, 0.05, 0.07, x, 0, z, 0.008);
    crowd(g, l, ['#35c49a', '#3e8bff', '#ff8a3d']);
  },
  house(g, l) {
    if (l === 3) {
      box(g, '#fff3dc', 0.36, 0.62, 0.32, -0.2, 0, -0.22, 0.024);
      windows(g, 0.36, 0.32, -0.2, -0.22, 0.08, 0.5, 4, 3);
      box(g, '#e2543e', 0.4, 0.05, 0.36, -0.2, 0.62, -0.22, 0.018);
      box(g, '#6cc47a', 0.24, 0.03, 0.2, -0.2, 0.665, -0.22, 0.012);
    } else cottage(g, -0.22, -0.2, '#fff3dc', '#e2543e', 0);
    if (l > 1) cottage(g, 0.22, -0.18, '#e3f1ff', '#3e6fd0', 2);
    cottage(g, l === 1 ? 0.18 : -0.18, 0.24, '#ffeef3', '#c75080', 4);
    if (l > 1) cottage(g, 0.24, 0.2, '#eafbe9', '#e08a2c', 1);
    tree(g, l === 1 ? -0.3 : 0.02, l === 1 ? 0.28 : 0.02, l === 1 ? 1 : 0.75);
    tree(g, l === 1 ? 0.28 : 0.4, l === 1 ? -0.26 : 0.4, 0.8);
  },
  park(g, l) {
    box(g, '#83d068', 0.9, 0.03, 0.9, 0, 0, 0, 0.04);
    cyl(g, '#ecdfc6', 0.23, 0.23, 0.036, 0, 0, 0, 24);
    if (l === 1) {
      box(g, WOOD, 0.17, 0.02, 0.06, 0, 0.075, 0.04, 0.006);
      box(g, WOOD, 0.17, 0.06, 0.015, 0, 0.09, 0.005, 0.005);
      for (const x of [-0.06, 0.06]) box(g, '#4a5470', 0.015, 0.05, 0.05, x, 0.03, 0.04, 0.004);
    } else {
      cyl(g, '#cfd6e4', 0.15, 0.16, 0.075, 0, 0.02, 0, 22);
      cyl(g, { color: '#6fd0f2', gloss: 0.9 }, 0.125, 0.125, 0.012, 0, 0.09, 0, 20);
      cyl(g, '#cfd6e4', 0.024, 0.036, 0.14, 0, 0.09, 0, 10);
      cyl(g, '#cfd6e4', 0.075, 0.03, 0.03, 0, 0.21, 0, 14);
      sph(g, { color: '#d8f4ff', gloss: 1 }, 0.042, 0, 0.27, 0, 10);
    }
    const trees: [number, number, number, string][] = [[-0.31, -0.3, 1.3, '#55b565'], [0.32, 0.3, 1.1, '#6cc47a'], [0.31, -0.29, 1.1, '#f7a8c0'], [-0.32, 0.29, 1, '#7ccf6e'], [0, -0.36, 1, '#48a45c'], [-0.37, 0, 0.85, '#f7a8c0'], [0.38, 0.02, 0.85, '#48a45c']];
    for (const [x, z, s, c] of trees.slice(0, [0, 3, 5, 7][l])) tree(g, x, z, s * (l === 3 ? 1.12 : 1), c);
    if (l === 3) for (const [x, z] of [[-0.2, -0.2], [0.2, 0.2], [0.2, -0.2], [-0.2, 0.2]] as const) lamp(g, x, z);
    person(g, 0.19, 0.12, '#e2543e');
    if (l > 1) person(g, -0.17, 0.2, '#3e8bff');
  },
  turbine(g, l) {
    box(g, '#83d068', 0.88, 0.035, 0.88, 0, 0, 0, 0.05);
    const at: [number, number, number][] = [[-0.14, -0.14, 0.72], [0.24, 0.02, 0.56], [-0.02, 0.24, 0.46]];
    at.slice(0, l).forEach(([x, z, h]) => windmill(g, x, z, h * (l === 3 ? 1.12 : 1)));
    box(g, '#e8edf5', 0.13, 0.1, 0.1, 0.3, 0.03, 0.31, 0.014);
    box(g, '#35c49a', 0.14, 0.02, 0.11, 0.3, 0.125, 0.31, 0.006);
    for (const [x, z] of ([[-0.3, 0.3], [-0.3, 0.12]] as const).slice(0, l - 1)) box(g, { color: '#27407f', gloss: 0.9 }, 0.19, 0.014, 0.12, x, 0.08, z, 0.005).rotation.x = 0.5;
    if (l === 1) tree(g, -0.32, 0.3, 0.9);
  },
  market(g, l) {
    box(g, '#eddcbb', 0.9, 0.03, 0.9, 0, 0, 0, 0.03);
    const y = group(g, 0, 0.025, 0);
    const stalls: [number, number, string, string][] = [[-0.25, 0.27, '#e2543e', '#f2b544'], [0.24, 0.27, '#3e8bff', '#e8433b'], [-0.25, -0.26, '#35c49a', '#ff8a3d'], [0.24, -0.26, '#f0a020', '#7ccf6e']];
    for (const [x, z, c, goods] of stalls.slice(0, l === 1 ? 2 : 4)) stall(y, x, z, c, goods);
    if (l === 1) for (const [x, z, c] of [[-0.2, -0.2, '#ff8a3d'], [0.05, -0.28, '#7ccf6e'], [0.26, -0.16, '#e8433b']] as const) crate(y, x, z, c);
    if (l === 3) {
      cyl(y, WHITE, 0.016, 0.016, 0.62, 0, 0, 0, 8);
      // Sekiz dilimli büyük şemsiye.
      for (let i = 0; i < 8; i++) put(y, new CylinderGeometry(0.008, 0.25, 0.2, 3, 1, false, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? WHITE : FAMILY_COLOR.special, 0, 0.52, 0);
      sph(y, GOLD, 0.026, 0, 0.64, 0, 8);
    }
    person(y, 0, 0.02, '#e8618c');
    person(y, 0.08, 0.42, '#35c49a');
    if (l > 1) person(y, -0.06, -0.08, '#7c6bf0');
  },
};
/** Bayrak direği; `name` verilirse sahnede bulunabiliyor. */
function banner(g: Group, coat: string, x: number, z: number, h: number, name = ''): void {
  cyl(g, '#d7dbe6', 0.011, 0.011, h, x, 0.02, z, 7);
  slab(g, coat, [[0, 0], [0.17, 0.055], [0, 0.11]], 0.014, x + 0.008, h - 0.1, z);
  if (name) group(g, x, h, z).name = name;
}

/** Uzman dükkânın köşesindeki nişan: birinci yol yıldız, ikincisi baklava. */
const STAR = Array.from({ length: 10 }, (_, i): [number, number] => {
  const r = i % 2 ? 0.045 : 0.1;
  return [Math.sin((i * Math.PI) / 5) * r, Math.cos((i * Math.PI) / 5) * r];
});
const DIAMOND: [number, number][] = [[0, 0.1], [0.075, 0], [0, -0.1], [-0.075, 0]];
function badge(g: Group, path: 0 | 1): void {
  const b = group(g, 0.36, 0, 0.38);
  cyl(b, WHITE, 0.014, 0.014, 0.6, 0, 0.02, 0, 7);
  const plate = cyl(b, path ? '#1f8f86' : '#7c4dd6', 0.125, 0.125, 0.026, 0, 0.6, 0, 20);
  plate.rotation.x = Math.PI / 2;
  slab(b, { color: '#ffd75e', glow: 0.5 }, path ? DIAMOND : STAR, 0.03, 0, 0.613, 0.012);
}

/** `path`: üçüncü seviyede seçilen uzmanlığın sırası. */
export function building(k: BuildingId, l: Level, color: Color = 0, path?: 0 | 1): Group {
  const g = new Group();
  // Taban: toprak, taş, altın kenarlı mermer.
  if (l === 3) box(g, GOLD, 0.96, 0.03, 0.96, 0, -0.012, 0, 0.03);
  const size = [0, 0.82, 0.9, 0.92][l]!;
  box(g, ['', '#e6cfa0', '#f5e8cf', '#fff8e6'][l]!, size, 0.034, size, 0, 0, 0, 0.03);
  MODEL[k](group(g, 0, 0.032, 0, l === 1 ? 0.9 : 1), l, color);
  if (l === 3) for (const [x, z] of [[-0.42, 0.42], [0.42, -0.42]] as const) lamp(g, x, z);
  if (path !== undefined) badge(g, path);
  return bake(g);
}

/** Rakibin binası: koyu taban, kırmızı bayrak. `copy`: benim dükkânımın kopyası. */
export function rivalBuilding(copy: BuildingId | null): Group {
  const g = new Group();
  box(g, RIVAL_COLOR, 0.94, 0.026, 0.94, 0, -0.01, 0, 0.03);
  box(g, '#6a708f', 0.88, 0.034, 0.88, 0, 0, 0, 0.03);
  if (copy) MODEL[copy](group(g, 0, 0.032, 0, 0.88), 1, 0);
  else {
    const b = group(g, 0, 0.032, 0);
    box(b, { color: '#454b6b', gloss: 0.35 }, 0.46, 0.66, 0.42, 0, 0, -0.03, 0.03);
    box(b, { color: '#545b80', gloss: 0.35 }, 0.3, 0.84, 0.28, -0.06, 0, -0.08, 0.024);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      box(b, { color: '#8f9bd0', gloss: 0.9, glow: (r + c) % 3 ? 0.8 : 0 }, 0.09, 0.08, 0.016, -0.14 + c * 0.14, 0.14 + r * 0.13, 0.182, 0.005);
      box(b, { color: '#8f9bd0', gloss: 0.9, glow: (r * 2 + c) % 3 ? 0.8 : 0 }, 0.016, 0.08, 0.08, 0.232, 0.14 + r * 0.13, -0.15 + c * 0.12, 0.005);
    }
    box(b, RIVAL_COLOR, 0.49, 0.045, 0.45, 0, 0.66, -0.03, 0.016);
    box(b, RIVAL_COLOR, 0.33, 0.045, 0.31, -0.06, 0.84, -0.08, 0.016);
    door(b, RIVAL_COLOR, 0, 0.184);
  }
  banner(g, RIVAL_COLOR, -0.4, 0.38, copy ? 0.72 : 0.6, 'rival-flag');
  return bake(g);
}

/** Rakibin istediği arsadaki bayrak. */
export function flagpole(): Group {
  const g = new Group();
  cyl(g, { color: RIVAL_COLOR, glow: 0.4 }, 0.17, 0.17, 0.014, 0, 0, 0, 24);
  cyl(g, WHITE, 0.018, 0.018, 0.72, 0, 0, 0, 9);
  sph(g, GOLD, 0.03, 0, 0.74, 0, 9);
  slab(g, { color: RIVAL_COLOR, glow: 0.35 }, [[0, 0], [0.34, 0.1], [0, 0.2]], 0.02, 0.012, 0.5, 0);
  group(g, 0, 0.7, 0).name = 'rival-flag';
  return bake(g, { shade: false });
}

/** Ela'nın almak istediği binanın köşesindeki tabela: kırmızı çerçevede altın para. */
export function offerSign(): Group {
  const g = new Group();
  cyl(g, WHITE, 0.016, 0.016, 0.72, 0, 0, 0, 8);
  box(g, { color: RIVAL_COLOR, glow: 0.35 }, 0.32, 0.3, 0.03, 0, 0.62, 0, 0.012);
  box(g, { color: '#ffffff', glow: 0.25 }, 0.27, 0.25, 0.036, 0, 0.645, 0, 0.012);
  const coin = cyl(g, { color: '#ffc02e', gloss: 0.75, glow: 0.4 }, 0.095, 0.095, 0.05, 0, 0.745, 0, 22);
  coin.rotation.x = Math.PI / 2;
  const middle = cyl(g, { color: '#fff0b8', glow: 0.4 }, 0.06, 0.06, 0.06, 0, 0.74, 0, 18);
  middle.rotation.x = Math.PI / 2;
  group(g, 0, 0.92, 0).name = 'offer-sign';
  return bake(g, { shade: false });
}

/** Yolda dolaşan araç; burnu +x. */
export function truck(coat: string): Group {
  const g = new Group();
  const t = group(g, 0, 0, 0, 1.15);
  box(t, WHITE, 0.07, 0.062, 0.06, 0.05, 0.016, 0, 0.014);
  box(t, glass(4), 0.012, 0.028, 0.05, 0.082, 0.042, 0, 0.004);
  box(t, coat, 0.11, 0.085, 0.066, -0.04, 0.018, 0, 0.014);
  for (const x of [-0.065, 0.05]) for (const z of [-0.03, 0.03]) cyl(t, '#2b2f45', 0.017, 0.017, 0.014, x, 0.01, z, 8).rotation.x = Math.PI / 2;
  for (const z of [-0.018, 0.018]) sph(t, LAMP, 0.007, 0.086, 0.03, z, 5);
  return bake(g, { shadow: false });
}

/** Tedarikçiden dükkâna sıçrayan kasa. */
export function parcel(coat: Coat): Group {
  const g = new Group();
  box(g, coat, 0.15, 0.12, 0.15, 0, -0.06, 0, 0.03);
  box(g, WHITE, 0.155, 0.125, 0.03, 0, -0.0625, 0, 0.006);
  return bake(g, { shade: false, shadow: false });
}
