/**
 * Tur 124'ün binaları: Teknoloji, Enerji, Otomotiv, Havacılık ile Depo, Reklam
 * Panosu, Liman ve Belediye. Dil aynı (buildings.ts): seviye büyüdükçe biçim
 * değişiyor, her binanın üstünde ne yaptığını söyleyen bir simge var.
 */
import { CylinderGeometry, type Group } from 'three';
import type { BuildingId, Level } from '@capital/lite2-model';
import { GOLD, LAMP, STEEL, box, crate, crowd, cyl, door, field, gable, glass, group, person, put, ring, shop, slab, sph, tree, windows, type Coat } from './shapes';

const WHITE = '#fffaf0';
const DARK = '#2b2f45';
const VIOLET = '#6a5cf0';
const SLATE = '#4a5a78';
const SKY = '#6fc3f2';
const BLUE = '#3e8bff';
const PANEL: Coat = { color: '#27407f', gloss: 0.9 };
const HOT: Coat = { color: '#ff8a2b', glow: 0.9 };

/** Beton zemin. */
const yard = (g: Group, coat = '#d5d9e2'): void => void box(g, coat, 0.9, 0.03, 0.9, 0, 0, 0, 0.03);

function chip(g: Group, scale: number, x: number, y: number, z: number): void {
  const c = group(g, x, y, z, scale);
  c.rotation.set(-0.5, 0, 0);
  box(c, { color: '#2f7a57', gloss: 0.3 }, 0.3, 0.05, 0.3, 0, 0, 0, 0.02);
  box(c, { color: DARK, gloss: 0.5 }, 0.17, 0.03, 0.17, 0, 0.045, 0, 0.012);
  for (let i = 0; i < 4; i++) {
    const t = -0.105 + i * 0.07;
    for (const side of [-0.165, 0.165]) {
      box(c, GOLD, 0.03, 0.018, 0.05, t, 0.015, side, 0.004);
      box(c, GOLD, 0.05, 0.018, 0.03, side, 0.015, t, 0.004);
    }
  }
}
function phone(g: Group, scale: number, x: number, y: number, z: number): void {
  const p = group(g, x, y, z, scale);
  p.rotation.set(-0.3, 0.2, 0);
  box(p, { color: DARK, gloss: 0.6 }, 0.21, 0.36, 0.035, 0, 0, 0, 0.03);
  box(p, { color: '#8fd6ff', gloss: 0.8, glow: 0.7 }, 0.175, 0.28, 0.02, 0, 0.045, 0.012, 0.012);
  for (const [a, b, c] of [[-0.045, 0.23, '#ff6b5e'], [0.045, 0.23, '#ffd54a'], [-0.045, 0.14, '#5fd08a'], [0.045, 0.14, VIOLET]] as const) box(p, c, 0.055, 0.055, 0.012, a, b, 0.021, 0.008);
}
function bolt(g: Group, scale: number, x: number, y: number, z: number): void {
  const b = group(g, x, y, z, scale);
  b.rotation.y = 0.35;
  slab(b, { color: '#ffd21f', gloss: 0.4, glow: 0.5 }, [[-0.02, 0], [0.1, 0.17], [0.02, 0.17], [0.07, 0.33], [-0.08, 0.12], [0.005, 0.12]], 0.05);
}
function crystals(g: Group, x: number, z: number, scale: number): void {
  for (const [dx, dz, h, turn] of [[0, 0, 0.19, 0.12], [0.055, 0.03, 0.12, -0.3], [-0.05, 0.025, 0.14, 0.35]] as const) {
    const c = cyl(g, { color: '#9a8cff', gloss: 0.8 }, 0.004, 0.036 * scale, h * scale, x + dx * scale, 0.02, z + dz * scale, 5);
    c.rotation.z = turn;
  }
}
function digger(g: Group, x: number, z: number, turn: number): void {
  const d = group(g, x, 0.03, z);
  d.rotation.y = turn;
  box(d, DARK, 0.15, 0.035, 0.11, 0, 0, 0, 0.012);
  box(d, '#ffb21f', 0.11, 0.06, 0.09, -0.01, 0.035, 0, 0.014);
  box(d, glass(1), 0.05, 0.05, 0.07, 0.015, 0.09, 0, 0.01);
  box(d, '#ffb21f', 0.13, 0.022, 0.024, 0.08, 0.12, 0, 0.006).rotation.z = 0.55;
  box(d, '#ffb21f', 0.022, 0.1, 0.024, 0.14, 0.05, 0, 0.006);
  box(d, SLATE, 0.05, 0.04, 0.06, 0.135, 0.02, 0, 0.008);
}
/** Dönen panel: güneşe bakıyor. */
function solarPanel(g: Group, x: number, z: number, w: number, d: number, y = 0.09): void {
  cyl(g, STEEL, 0.009, 0.012, y, x, 0.03, z, 6);
  const p = group(g, x, y + 0.03, z);
  p.rotation.x = 0.5;
  box(p, STEEL, w + 0.018, 0.012, d + 0.018, 0, -0.005, 0, 0.004);
  box(p, PANEL, w, 0.014, d, 0, 0, 0, 0.004);
  box(p, '#7f9be0', 0.006, 0.0155, d, 0, 0, 0, 0.002);
  box(p, '#7f9be0', w, 0.0155, 0.006, 0, 0, 0, 0.002);
}
/** Elektrik direği: dört ayak, üç kol, izolatörler. */
function pylon(g: Group, x: number, z: number, h: number): void {
  const p = group(g, x, 0.03, z);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const leg = cyl(p, STEEL, 0.007, 0.01, h, a * 0.032, 0, b * 0.032, 5);
    leg.rotation.set(b * -0.07, 0, a * 0.07);
  }
  for (let i = 1; i < 5; i++) box(p, STEEL, 0.11 - i * 0.018, 0.009, 0.11 - i * 0.018, 0, (h * i) / 5, 0, 0.003);
  for (const [y, w] of [[0.68, 0.28], [0.86, 0.2]] as const) {
    box(p, STEEL, w, 0.014, 0.02, 0, h * y, 0, 0.004);
    for (const side of [-1, 1]) cyl(p, '#e8655a', 0.01, 0.01, 0.035, side * (w / 2 - 0.012), h * y - 0.034, 0, 6);
  }
}
function car(g: Group, coat: string, x: number, y: number, z: number, turn: number, scale = 1): void {
  const c = group(g, x, y, z, scale);
  c.rotation.y = turn;
  box(c, { color: coat, gloss: 0.6 }, 0.2, 0.05, 0.095, 0, 0.018, 0, 0.018);
  box(c, { color: coat, gloss: 0.6 }, 0.11, 0.045, 0.085, -0.01, 0.06, 0, 0.018);
  box(c, glass(4), 0.114, 0.03, 0.072, -0.01, 0.066, 0, 0.006);
  for (const wx of [-0.06, 0.062]) for (const wz of [-0.046, 0.046]) cyl(c, DARK, 0.022, 0.022, 0.018, wx, 0.013, wz, 10).rotation.x = Math.PI / 2;
  for (const wz of [-0.03, 0.03]) sph(c, LAMP, 0.009, 0.1, 0.045, wz, 5);
}
function gear(g: Group, scale: number, x: number, y: number, z: number): void {
  const w = group(g, x, y, z, scale);
  w.rotation.y = 0.35;
  ring(w, STEEL, 0.095, 0.036, 0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const tooth = group(w);
    tooth.rotation.z = (i * Math.PI) / 4;
    box(tooth, STEEL, 0.05, 0.045, 0.06, 0, 0.115, 0, 0.008);
  }
}
function tyres(g: Group, x: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) ring(g, DARK, 0.042, 0.02, x, 0.02 + i * 0.038, z, Math.PI * 2, 12).rotation.x = Math.PI / 2;
}
function cart(g: Group, x: number, z: number): void {
  box(g, SLATE, 0.13, 0.065, 0.09, x, 0.035, z, 0.01);
  for (const [a, b] of [[-0.03, 0], [0.03, 0.015], [0, -0.02]] as const) sph(g, '#8a7f78', 0.032, x + a, 0.105, z + b, 6);
  for (const a of [-0.04, 0.04]) for (const b of [-0.045, 0.045]) cyl(g, DARK, 0.018, 0.018, 0.012, x + a, 0.02, z + b, 8).rotation.x = Math.PI / 2;
}
/** Uçak; burnu +x. */
function plane(g: Group, scale: number, x: number, y: number, z: number, turn = 0, tail = SKY): Group {
  const p = group(g, x, y, z, scale);
  p.rotation.y = turn;
  const hull = cyl(p, { color: WHITE, gloss: 0.4 }, 0.045, 0.045, 0.32, 0, -0.16, 0, 14);
  hull.rotation.z = Math.PI / 2;
  hull.position.y = 0;
  sph(p, { color: WHITE, gloss: 0.4 }, 0.045, 0.16, 0, 0, 12).scale.x = 1.5;
  const cone = cyl(p, { color: WHITE, gloss: 0.4 }, 0.012, 0.045, 0.11, -0.215, -0.055, 0, 12);
  cone.rotation.z = Math.PI / 2;
  cone.position.y = 0;
  box(p, glass(4), 0.03, 0.024, 0.062, 0.18, 0.012, 0, 0.004);
  for (const side of [-1, 1]) {
    const wing = box(p, '#e3ebf5', 0.085, 0.012, 0.23, -0.015, -0.018, side * 0.135, 0.004);
    wing.rotation.y = side * 0.32;
    box(p, tail, 0.05, 0.01, 0.09, -0.225, 0.012, side * 0.05, 0.004).rotation.y = side * 0.3;
    cyl(p, SLATE, 0.018, 0.018, 0.06, 0.02, -0.066, side * 0.12, 10).rotation.z = Math.PI / 2;
  }
  slab(p, tail, [[0, 0], [0.09, 0], [0.02, 0.12], [-0.03, 0.12]], 0.014, -0.265, 0.03, 0);
  return p;
}
function container(g: Group, coat: string, x: number, y: number, z: number, side = false): void {
  const [w, d] = side ? [0.09, 0.21] : [0.21, 0.09];
  box(g, coat, w, 0.085, d, x, y, z, 0.008);
  for (const t of [-0.3, 0, 0.3]) box(g, WHITE, side ? 0.093 : 0.008, 0.06, side ? 0.008 : 0.093, x + (side ? 0 : t * w), y + 0.0125, z + (side ? t * d : 0), 0.002);
}
/** Kemerli hangar çatısı; açıklığı öne (z) bakıyor. */
function vault(g: Group, coat: Coat, r: number, d: number, x: number, y: number, z: number): void {
  const roof = put(g, new CylinderGeometry(r, r, d, 18, 1, false, 0, Math.PI), coat, x, y, z);
  roof.rotation.set(Math.PI / 2, -Math.PI / 2, 0, 'YXZ');
  roof.rotation.set(0, 0, Math.PI / 2);
  roof.rotation.y = Math.PI / 2;
}

export const INDUSTRY = {
  silicon(g: Group, l: Level): void {
    field(g, '#d9c6a5');
    // Basamaklı ocak: koyulaşarak iniyor.
    for (const [w, c, y] of [[0.62, '#c2a981', 0.034], [0.46, '#a98f6a', 0.038], [0.3, '#8d7558', 0.042]] as const) box(g, c, w, 0.004, w * 0.9, -0.08, y, -0.08, 0.002);
    const spots: [number, number, number][] = [[-0.1, -0.1, 1.25], [0.12, -0.24, 0.95], [-0.29, 0.12, 0.95], [-0.3, -0.3, 1.1], [0.08, 0.06, 0.9], [0.3, -0.02, 1]];
    for (const [x, z, s] of spots.slice(0, [0, 3, 4, 6][l])) crystals(g, x, z, s * (l === 3 ? 1.3 : 1.1));
    if (l > 1) digger(g, 0.22, 0.28, 2.5);
    else crate(g, 0.3, 0.32, '#9a8cff', 0.03);
    if (l === 3) {
      // Taşıma bandı ve eleme kulesi.
      box(g, SLATE, 0.18, 0.34, 0.16, 0.31, 0.02, -0.31, 0.02);
      box(g, VIOLET, 0.21, 0.04, 0.19, 0.31, 0.36, -0.31, 0.012);
      box(g, DARK, 0.4, 0.018, 0.07, 0.1, 0.2, -0.32, 0.005).rotation.z = 0.7;
    }
  },
  chipfab(g: Group, l: Level): void {
    const [w, h] = [[0, 0.5, 0.64, 0.66][l]!, [0, 0.24, 0.3, 0.48][l]!];
    box(g, '#eef0fb', w, h, 0.5, -0.05, 0, -0.1, 0.03);
    box(g, VIOLET, w + 0.04, 0.045, 0.54, -0.05, h, -0.1, 0.016);
    box(g, glass(1), w * 0.9, 0.05, 0.02, -0.05, h * 0.62, 0.152, 0.006);
    windows(g, w, 0.5, -0.05, -0.1, 0.04, h * 0.5, 1, 4);
    chip(g, [0, 0.95, 1.15, 1.3][l]!, -0.03, h + 0.12, -0.08);
    for (const z of l === 1 ? [-0.24] : [-0.24, -0.05]) {
      cyl(g, STEEL, 0.05, 0.05, l === 3 ? 0.3 : 0.2, 0.36, 0, z, 14);
      sph(g, STEEL, 0.05, 0.36, l === 3 ? 0.3 : 0.2, z, 10);
    }
    if (l > 1) box(g, '#d7dbf2', 0.16, 0.13, 0.14, 0.3, 0, 0.26, 0.016);
    person(g, -0.2, 0.32, WHITE);
    if (l === 3) person(g, -0.08, 0.37, WHITE);
  },
  electronics(g: Group, l: Level): void {
    const top = shop(g, l, '#f1efff', VIOLET);
    phone(g, [0, 0.8, 1.05, 1.25][l]!, -0.04, top - 0.01, -0.04);
    if (l > 1) for (const [x, c] of [[0.3, '#8fd6ff'], [0.4, '#ffd54a']] as const) box(g, c, 0.07, 0.07, 0.07, x, 0, 0.36, 0.01);
    crowd(g, l, ['#ff8a3d', '#35c49a', '#e8618c']);
  },
  solar(g: Group, l: Level): void {
    field(g, '#a9d67c');
    const [cols, rows] = [[0, 2, 3, 3][l]!, [0, 2, 3, 3][l]!];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      if (l === 3 && i === cols - 1 && j === 0) continue;
      solarPanel(g, -0.42 + (0.84 * (i + 0.5)) / cols, -0.4 + (0.8 * (j + 0.5)) / rows, 0.68 / cols, 0.52 / rows, l === 1 ? 0.11 : 0.09);
    }
    if (l === 3) {
      // Güneşi izleyen büyük ayna ve sayaç evi.
      box(g, '#eef3e2', 0.2, 0.16, 0.18, 0.3, 0.03, -0.3, 0.016);
      cyl(g, WHITE, 0.014, 0.018, 0.34, 0.3, 0.19, -0.3, 8);
      const dish = sph(g, { color: '#ffd21f', gloss: 0.5, glow: 0.3 }, 0.085, 0.3, 0.55, -0.3, 14);
      dish.scale.z = 0.4;
    }
  },
  grid(g: Group, l: Level): void {
    yard(g);
    pylon(g, -0.2, -0.16, [0, 0.62, 0.74, 0.84][l]!);
    if (l > 1) pylon(g, 0.24, -0.26, l === 3 ? 0.74 : 0.58);
    // Trafolar ve üstlerindeki şimşek.
    const boxes: [number, number][] = [[0.2, 0.2], [-0.16, 0.26], [0.36, 0.02]];
    for (const [x, z] of boxes.slice(0, l)) {
      box(g, '#8fa3bf', 0.2, 0.15, 0.15, x, 0.03, z, 0.016);
      for (const a of [-0.05, 0, 0.05]) {
        cyl(g, '#e8655a', 0.013, 0.013, 0.05, x + a, 0.18, z, 7);
        sph(g, STEEL, 0.013, x + a, 0.235, z, 6);
      }
    }
    bolt(g, [0, 0.75, 0.9, 1.05][l]!, 0.05, 0.03, 0.38);
    for (let i = 0; i < 6; i++) box(g, '#ffd54a', 0.02, 0.07, 0.02, -0.4 + i * 0.05, 0.03, 0.42, 0.004);
  },
  powershop(g: Group, l: Level): void {
    const top = shop(g, l, '#fbffe3', '#8fae00');
    // Ampul.
    const b = group(g, -0.03, top, -0.05, [0, 0.8, 1, 1.15][l]!);
    cyl(b, STEEL, 0.05, 0.04, 0.09, 0, 0, 0, 14);
    for (const y of [0.02, 0.05]) cyl(b, '#8b93a8', 0.054, 0.054, 0.014, 0, y, 0, 14);
    const bulb = sph(b, { color: '#ffe768', gloss: 0.6, glow: 1 }, 0.115, 0, 0.2, 0, 18);
    bulb.scale.y = 1.08;
    if (l > 1) bolt(g, 0.55, 0.36, 0, 0.3);
    crowd(g, l, ['#e8618c', '#3e8bff', '#ff8a3d']);
  },
  mine(g: Group, l: Level): void {
    field(g, '#a8a08f');
    // Tepe ve tünelin ağzı.
    const s = [0, 0.85, 1, 1.1][l]!;
    for (const [x, z, r, h] of [[-0.14, -0.18, 0.27, 0.3], [0.1, -0.26, 0.19, 0.2], [-0.31, 0.02, 0.13, 0.13]] as const) cyl(g, '#8c8578', r * 0.42 * s, r * s, h * s, x, 0.02, z, 9);
    box(g, DARK, 0.15, 0.15, 0.04, -0.13, 0.02, 0.05, 0.02);
    for (const x of [-0.21, -0.05]) box(g, '#8a5f3c', 0.028, 0.17, 0.05, x, 0.02, 0.06, 0.006);
    box(g, '#8a5f3c', 0.22, 0.03, 0.06, -0.13, 0.185, 0.06, 0.006);
    for (const x of [-0.17, -0.09]) box(g, '#6b7288', 0.01, 0.012, 0.34, x, 0.03, 0.24, 0.003);
    for (let i = 0; i < 4; i++) box(g, '#8a5f3c', 0.13, 0.008, 0.02, -0.13, 0.028, 0.12 + i * 0.085, 0.003);
    cart(g, -0.13, 0.3);
    if (l > 1) {
      // Kuyu kulesi ve çarkı.
      const h = l === 3 ? 0.62 : 0.46;
      for (const a of [-1, 1]) for (const b of [-1, 1]) cyl(g, SLATE, 0.01, 0.014, h, 0.25 + a * 0.06, 0.03, 0.02 + b * 0.06, 6).rotation.set(b * -0.08, 0, a * 0.08);
      for (const t of [0.35, 0.7]) box(g, SLATE, 0.13, 0.014, 0.13, 0.25, h * t, 0.02, 0.004);
      box(g, '#e2543e', 0.15, 0.03, 0.15, 0.25, h + 0.02, 0.02, 0.008);
      ring(g, STEEL, 0.07, 0.012, 0.25, h + 0.1, 0.02);
    }
    const heaps: [number, number][] = [[0.3, 0.32], [0.14, 0.36], [0.38, 0.2]];
    for (const [x, z] of heaps.slice(0, l)) {
      cyl(g, '#7b6f66', 0.02, 0.08, 0.075, x, 0.03, z, 7);
      sph(g, { color: '#d98b4a', gloss: 0.5 }, 0.022, x + 0.02, 0.09, z + 0.02, 6);
    }
  },
  parts(g: Group, l: Level): void {
    const [w, h] = [[0, 0.46, 0.6, 0.62][l]!, [0, 0.25, 0.31, 0.5][l]!];
    box(g, '#c3cde0', w, h, 0.46, -0.06, 0, -0.12, 0.026);
    box(g, SLATE, w + 0.04, 0.045, 0.5, -0.06, h, -0.12, 0.016);
    windows(g, w, 0.46, -0.06, -0.12, 0.07, h - 0.1, l === 3 ? 2 : 1, 3);
    box(g, '#ffb21f', 0.18, 0.15, 0.02, -0.06, 0, 0.115, 0.006);
    gear(g, [0, 0.95, 1.2, 1.4][l]!, -0.04, h + 0.05 + 0.13 * [0, 0.95, 1.2, 1.4][l]!, -0.1);
    if (l > 1) cyl(g, '#e9edf5', 0.04, 0.05, 0.26, -0.26, h + 0.03, -0.26, 12);
    tyres(g, 0.33, 0.3, l + 1);
    if (l > 1) tyres(g, 0.2, 0.36, l);
    if (l === 3) for (const y of [0, 0.045]) box(g, STEEL, 0.13, 0.04, 0.08, 0.35, y, 0.08, 0.006);
    person(g, -0.3, 0.3, '#ff8a3d');
  },
  dealer(g: Group, l: Level): void {
    const [w, h] = [[0, 0.5, 0.64, 0.66][l]!, [0, 0.21, 0.25, 0.27][l]!];
    // Camlı salon, içinde araba.
    box(g, '#e8edf6', w, 0.03, 0.42, -0.04, 0, -0.16, 0.01);
    box(g, { color: '#a8e0f8', gloss: 0.85, glow: 0.5 }, w - 0.05, h, 0.37, -0.04, 0.02, -0.16, 0.012);
    for (let i = 0; i <= 3; i++) box(g, WHITE, 0.016, h, 0.016, -0.04 - (w - 0.05) / 2 + ((w - 0.05) * i) / 3, 0.02, 0.03, 0.004);
    box(g, SLATE, w + 0.03, 0.05, 0.46, -0.04, h + 0.02, -0.16, 0.018);
    let top = h + 0.07;
    if (l === 3) {
      box(g, '#e8edf6', w * 0.8, 0.2, 0.36, -0.04, top, -0.18, 0.02);
      windows(g, w * 0.8, 0.36, -0.04, -0.18, top + 0.03, 0.15, 1, 4);
      box(g, GOLD, w * 0.86, 0.03, 0.4, -0.04, top + 0.2, -0.18, 0.012);
      top += 0.23;
    }
    cyl(g, { color: WHITE, gloss: 0.4 }, 0.15, 0.15, 0.025, -0.04, top, -0.16, 22);
    car(g, '#e2543e', -0.04, top + 0.022, -0.16, 0.5, [0, 1.15, 1.35, 1.5][l]!);
    const lot: [string, number, number, number][] = [[BLUE, 0.27, 0.32, 0.25], ['#ffb21f', 0, 0.36, 0.25], ['#35c49a', -0.27, 0.32, 0.25]];
    for (const [c, x, z, turn] of lot.slice(0, l)) car(g, c, x, 0, z, turn);
    if (l > 1) person(g, 0.12, 0.16, '#7c6bf0');
  },
  alloy(g: Group, l: Level): void {
    yard(g, '#c9ccd6');
    const n = l === 1 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const [x, z, s] = [[-0.16, -0.16, 1], [0.2, -0.24, 0.8]][i]! as [number, number, number];
      const h = (l === 3 ? 0.46 : 0.36) * s;
      cyl(g, '#8b93a8', 0.13 * s, 0.17 * s, h, x, 0.03, z, 16);
      for (const t of [0.3, 0.7]) ring(g, SLATE, 0.155 * s, 0.012, x, h * t, z).rotation.x = Math.PI / 2;
      cyl(g, HOT, 0.105 * s, 0.105 * s, 0.02, x, h + 0.02, z, 16);
      cyl(g, '#6d7488', 0.03, 0.035, h + 0.2, x - 0.17 * s, 0.03, z - 0.1 * s, 10);
    }
    // Eriyik oluğu ve külçeler.
    box(g, SLATE, 0.09, 0.05, 0.24, -0.16, 0.03, 0.12, 0.01);
    box(g, HOT, 0.05, 0.012, 0.23, -0.16, 0.075, 0.12, 0.004);
    const bars = [0, 3, 5, 8][l]!;
    for (let i = 0; i < bars; i++) box(g, l === 3 && i > 5 ? GOLD : STEEL, 0.13, 0.036, 0.055, 0.22 + (Math.floor(i / 3) % 2) * 0.02, 0.03 + Math.floor(i / 3) * 0.038, 0.16 + (i % 3) * 0.075, 0.008);
    if (l === 3) box(g, '#ffb21f', 0.72, 0.03, 0.05, 0, 0.62, -0.05, 0.008);
    if (l === 3) for (const x of [-0.36, 0.36]) box(g, '#ffb21f', 0.03, 0.6, 0.04, x, 0.03, -0.05, 0.008);
    person(g, 0.05, 0.32, '#ff8a3d');
  },
  assembly(g: Group, l: Level): void {
    yard(g);
    const r = [0, 0.27, 0.34, 0.38][l]!;
    const d = [0, 0.44, 0.5, 0.52][l]!;
    const [x, z] = [-0.04, -0.14];
    for (const side of [-1, 1]) box(g, '#dfe7f3', 0.03, 0.1, d, x + side * (r - 0.012), 0.03, z, 0.008);
    vault(g, '#8fb6d8', r, d, x, 0.12, z);
    box(g, DARK, r * 1.72, 0.09, 0.012, x, 0.03, z + d / 2 - 0.01, 0.003);
    for (const t of [-0.32, 0, 0.32]) {
      const rib = ring(g, WHITE, r + 0.004, 0.011, x, 0.12, z + t * d, Math.PI);
      rib.rotation.z = 0;
    }
    // Hangardan çıkan uçak.
    plane(g, [0, 0.95, 1.05, 1.15][l]!, 0.05, 0.12, 0.22, -0.5);
    if (l > 1) for (const [a, b] of [[0.37, -0.1], [0.37, -0.24]] as const) crate(g, a, b, '#ffb21f', 0.03);
    if (l === 3) {
      cyl(g, WHITE, 0.012, 0.012, 0.2, x, 0.12 + r, z, 8);
      box(g, GOLD, 0.13, 0.07, 0.012, x + 0.07, 0.24 + r, z, 0.004);
    }
    person(g, -0.32, 0.34, '#ff8a3d');
  },
  airline(g: Group, l: Level): void {
    yard(g, '#c7ceda');
    const [w, h] = [[0, 0.46, 0.6, 0.64][l]!, [0, 0.19, 0.24, 0.34][l]!];
    box(g, '#eef6ff', w, h, 0.3, -0.08, 0.02, -0.26, 0.024);
    windows(g, w, 0.3, -0.08, -0.26, 0.05, h - 0.05, l === 3 ? 2 : 1, 5);
    box(g, { color: SKY, gloss: 0.3 }, w + 0.05, 0.045, 0.36, -0.08, h + 0.02, -0.25, 0.018);
    // Kule.
    const t = [0, 0.4, 0.56, 0.72][l]!;
    cyl(g, WHITE, 0.045, 0.06, t, 0.33, 0.02, -0.28, 14);
    cyl(g, glass(1), 0.095, 0.065, 0.085, 0.33, t + 0.02, -0.28, 14);
    cyl(g, l === 3 ? GOLD : SKY, 0.06, 0.1, 0.03, 0.33, t + 0.105, -0.28, 14);
    sph(g, { color: '#e2342e', glow: 1 }, 0.014, 0.33, t + 0.15, -0.28, 7);
    // Pist ve uçak.
    box(g, '#6d7690', 0.86, 0.008, 0.26, 0, 0.028, 0.24, 0.003);
    for (let i = 0; i < 5; i++) box(g, WHITE, 0.09, 0.0095, 0.016, -0.34 + i * 0.17, 0.028, 0.24, 0.002);
    const jet = plane(g, [0, 1.1, 1.15, 1.2][l]!, 0.02, 0.13, 0.17, 0.12, SKY);
    jet.rotation.z = 0.06;
    if (l === 3) plane(g, 0.7, -0.1, h + 0.2, -0.24, 0.5, '#e8618c').rotation.z = 0.25;
  },
  depot(g: Group, l: Level): void {
    const [w, h] = [[0, 0.52, 0.68, 0.7][l]!, [0, 0.24, 0.29, 0.44][l]!];
    box(g, '#e9ecf3', w, h, 0.5, -0.06, 0, -0.12, 0.024);
    gable(g, BLUE, w + 0.05, 0.12, 0.56, -0.06, h - 0.005, -0.12);
    const doors = l === 1 ? 2 : 3;
    for (let i = 0; i < doors; i++) {
      const x = -0.06 + ((i + 0.5) / doors - 0.5) * w * 0.94;
      box(g, '#7d869c', (w / doors) * 0.74, 0.17, 0.02, x, 0, 0.132, 0.005);
      for (const y of [0.04, 0.085, 0.13]) box(g, '#98a1b6', (w / doors) * 0.7, 0.01, 0.024, x, y, 0.133, 0.002);
    }
    if (l === 3) windows(g, w, 0.5, -0.06, -0.12, 0.24, 0.16, 1, 5);
    // Damdaki koli: simgesi.
    const s = [0, 1, 1.25, 1.5][l]!;
    const c = group(g, -0.06, h + 0.1, -0.1, s);
    c.rotation.y = 0.5;
    box(c, '#d9a35c', 0.17, 0.14, 0.17, 0, 0, 0, 0.012);
    box(c, '#f4dcae', 0.174, 0.144, 0.034, 0, -0.002, 0, 0.004);
    const stack: [number, number, number][] = [[0.34, 0, 0.32], [0.24, 0, 0.35], [0.3, 0.09, 0.33], [-0.32, 0, 0.32], [-0.22, 0, 0.36], [-0.28, 0.09, 0.33]];
    for (const [x, y, z] of stack.slice(0, l * 2)) box(g, y ? '#e8bb78' : '#d9a35c', 0.09, 0.085, 0.09, x, y, z, 0.008);
    person(g, 0.05, 0.33, BLUE);
  },
  billboard(g: Group, l: Level): void {
    box(g, '#8ed473', 0.9, 0.03, 0.9, 0, 0, 0, 0.03);
    const board = (x: number, z: number, y: number, w: number, h: number, turn: number, sky: string, mark: string): void => {
      const b = group(g, x, 0.02, z);
      b.rotation.y = turn;
      for (const a of [-w * 0.32, w * 0.32]) cyl(b, '#6b7288', 0.016, 0.02, y + 0.02, a, 0, -0.02, 8);
      box(b, WHITE, w + 0.04, h + 0.04, 0.04, 0, y - 0.02, 0, 0.012);
      box(b, { color: sky, glow: 0.45 }, w, h, 0.02, 0, y, 0.014, 0.004);
      cyl(b, { color: mark, glow: 0.45 }, h * 0.3, h * 0.3, 0.012, -w * 0.24, y + h * 0.2, 0.026, 18).rotation.x = Math.PI / 2;
      for (const [t, s] of [[0.66, 0.4], [0.4, 0.32], [0.18, 0.22]] as const) box(b, WHITE, w * s, h * 0.12, 0.012, w * 0.2, y + h * t, 0.022, 0.003);
      for (const a of [-w * 0.3, 0, w * 0.3]) {
        box(b, DARK, 0.008, 0.008, 0.07, a, y + h + 0.03, 0.045, 0.002);
        sph(b, LAMP, 0.014, a, y + h + 0.026, 0.08, 6);
      }
    };
    if (l === 1) board(0, -0.05, 0.26, 0.56, 0.3, 0.4, '#ff6b5e', '#ffd54a');
    else board(-0.06, -0.2, l === 3 ? 0.46 : 0.34, l === 3 ? 0.72 : 0.62, l === 3 ? 0.38 : 0.34, 0.3, '#ff6b5e', '#ffd54a');
    if (l > 1) board(0.17, 0.22, 0.16, 0.34, 0.2, 0.5, BLUE, '#8df0b4');
    if (l === 3) board(-0.25, 0.27, 0.12, 0.28, 0.17, 0.2, VIOLET, '#ffd54a');
    tree(g, 0.36, -0.32, 0.9);
    if (l < 3) tree(g, -0.34, 0.32, 0.8);
    person(g, 0.02, 0.4, '#35c49a');
  },
  harbor(g: Group, l: Level): void {
    box(g, { color: '#5cc6f5', gloss: 0.7 }, 0.9, 0.024, 0.9, 0, 0, 0, 0.03);
    // İskele.
    box(g, '#cbb390', 0.88, 0.05, 0.5, 0, 0.012, -0.18, 0.012);
    for (let i = 0; i < 5; i++) cyl(g, '#8a5f3c', 0.018, 0.018, 0.08, -0.36 + i * 0.18, 0, 0.075, 7);
    // Vinç.
    const h = [0, 0.46, 0.58, 0.7][l]!;
    const legs = '#ff8a2b';
    for (const x of [-0.31, -0.13]) for (const z of [-0.3, -0.04]) box(g, legs, 0.028, h, 0.028, x, 0.06, z, 0.006);
    box(g, legs, 0.25, 0.036, 0.3, -0.22, 0.06 + h, -0.17, 0.008);
    box(g, legs, 0.046, 0.036, 0.72, -0.22, 0.09 + h, 0.05, 0.008);
    box(g, WHITE, 0.08, 0.07, 0.08, -0.22, 0.1 + h, -0.2, 0.012);
    box(g, DARK, 0.006, h * 0.42, 0.006, -0.22, 0.09 + h * 0.58, 0.3, 0.002);
    container(g, '#e2543e', -0.22, 0.09 + h * 0.58 - 0.085, 0.3);
    const piles: [string, number, number, number][] = [[BLUE, 0.14, 0.06, -0.3], ['#ffb21f', 0.14, 0.06, -0.18], ['#35c49a', 0.14, 0.145, -0.24], ['#e8618c', 0.34, 0.06, -0.3], [BLUE, 0.34, 0.06, -0.18], ['#ffb21f', 0.34, 0.145, -0.24]];
    for (const [c, x, y, z] of piles.slice(0, [0, 2, 4, 6][l])) container(g, c, x, y, z, x > 0.3);
    // Gemi.
    if (l > 1) {
      const s = group(g, 0.16, 0.02, 0.28, l === 3 ? 1.1 : 0.85);
      slab(s, '#c8463a', [[-0.22, 0.02], [0.17, 0.02], [0.26, 0.1], [-0.24, 0.1]], 0.14);
      box(s, WHITE, 0.45, 0.012, 0.13, -0.01, 0.1, 0, 0.004);
      box(s, WHITE, 0.08, 0.13, 0.1, -0.17, 0.1, 0, 0.01);
      box(s, glass(1), 0.082, 0.03, 0.08, -0.17, 0.18, 0, 0.004);
      container(s, '#35c49a', 0.02, 0.112, 0);
    } else {
      const s = group(g, 0.22, 0.02, 0.28);
      slab(s, '#8a5f3c', [[-0.09, 0], [0.08, 0], [0.12, 0.055], [-0.11, 0.055]], 0.09);
      cyl(s, WHITE, 0.006, 0.006, 0.2, 0, 0.04, 0, 6);
      slab(s, WHITE, [[0, 0], [0.09, 0], [0, 0.14]], 0.008, 0.008, 0.08, 0);
    }
  },
  cityhall(g: Group, l: Level): void {
    const [w, h] = [[0, 0.54, 0.68, 0.7][l]!, [0, 0.25, 0.3, 0.34][l]!];
    const stone = '#fff4dc';
    for (const [i, y] of [[0, 0], [1, 0.028]] as const) box(g, '#e3d6bb', w + 0.1 - i * 0.05, 0.028, 0.62 - i * 0.05, 0, y, -0.06, 0.008);
    box(g, stone, w, h, 0.42, 0, 0.055, -0.12, 0.02);
    windows(g, w, 0.42, 0, -0.12, 0.1, h - 0.08, l === 1 ? 1 : 2, 4);
    // Sütunlar ve alınlık.
    const n = l === 1 ? 4 : 5;
    for (let i = 0; i < n; i++) cyl(g, WHITE, 0.02, 0.024, h, (i / (n - 1) - 0.5) * w * 0.86, 0.055, 0.17, 10);
    box(g, '#f3e3bf', w + 0.05, 0.04, 0.52, 0, h + 0.055, -0.07, 0.012);
    slab(g, stone, [[-w * 0.44, 0], [w * 0.44, 0], [0, 0.13]], 0.1, 0, h + 0.095, 0.13);
    cyl(g, GOLD, 0.03, 0.03, 0.012, 0, h + 0.12, 0.185, 14).rotation.x = Math.PI / 2;
    door(g, '#8a5f3c', 0, 0.094, 0.18);
    const top = h + 0.095;
    if (l === 1) box(g, stone, 0.2, 0.12, 0.2, 0, top, -0.14, 0.012);
    else {
      cyl(g, stone, 0.15, 0.16, 0.13, 0, top, -0.14, 18);
      const dome = sph(g, l === 3 ? GOLD : '#4fb3a4', 0.15, 0, top + 0.13, -0.14, 18);
      dome.scale.y = 0.85;
    }
    // Saat kulesi yerine bayrak: belediyenin simgesi.
    const pole = top + (l === 1 ? 0.12 : 0.25);
    cyl(g, '#d7dbe6', 0.009, 0.011, 0.26, 0, pole, -0.14, 7);
    slab(g, { color: BLUE, glow: 0.2 }, [[0, 0], [0.17, 0.02], [0.17, 0.11], [0, 0.1]], 0.014, 0.008, pole + 0.14, -0.14);
    if (l > 1) for (const x of [-0.38, 0.38]) tree(g, x, 0.32, 0.7);
    person(g, -0.15, 0.36, '#e2543e');
    if (l === 3) person(g, 0.18, 0.37, '#35c49a');
  },
} satisfies Partial<Record<BuildingId, (g: Group, l: Level) => void>>;
