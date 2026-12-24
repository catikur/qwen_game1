/** Oyuncak parçaları: yuvarlatılmış kutu, silindir, küre ve onlardan yapılan küçük şeyler. `y` hep parçanın altı. */
import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, Shape, SphereGeometry, TorusGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Level } from '@capital/lite2-model';
import type { Paint } from './bake';

export type Coat = string | Paint;
const paint = (coat: Coat): Paint => (typeof coat === 'string' ? { color: coat } : coat);

export function put(g: Group, geometry: BufferGeometry, coat: Coat, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(geometry);
  mesh.userData.paint = paint(coat);
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
}

/** Büyük kutunun kenarı yumuşak, ortancanınki bir kırım, küçük parça düz kutu: göz farkı yalnız büyükte görüyor. */
export function box(g: Group, coat: Coat, w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.03): Mesh {
  const round = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const geometry = round < 0.013 ? new BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, round > 0.029 && Math.max(w, h, d) > 0.3 ? 2 : 1, round);
  return put(g, geometry, coat, x, y + h / 2, z);
}
export function cyl(g: Group, coat: Coat, top: number, bottom: number, h: number, x = 0, y = 0, z = 0, sides = 18): Mesh {
  return put(g, new CylinderGeometry(top, bottom, h, sides), coat, x, y + h / 2, z);
}
/** Kürede `y` merkez. */
export function sph(g: Group, coat: Coat, r: number, x = 0, y = 0, z = 0, detail = 12): Mesh {
  return put(g, new SphereGeometry(r, detail, Math.ceil(detail * 0.6)), coat, x, y, z);
}
export function ring(g: Group, coat: Coat, radius: number, thick: number, x = 0, y = 0, z = 0, arc = Math.PI * 2, sides = 24): Mesh {
  return put(g, new TorusGeometry(radius, thick, Math.min(8, Math.ceil(sides / 2.5)), sides, arc), coat, x, y, z);
}
/** Düz şekil, kalınlığı `depth`: çatı üçgeni, üçgen tabela. */
export function slab(g: Group, coat: Coat, points: [number, number][], depth: number, x = 0, y = 0, z = 0): Mesh {
  const shape = new Shape();
  points.forEach(([px, py], i) => (i ? shape.lineTo(px, py) : shape.moveTo(px, py)));
  return put(g, new ExtrudeGeometry(shape, { depth, bevelEnabled: false }), coat, x, y, z - depth / 2);
}
/** İki yana eğimli çatı; mahya x boyunca. */
export function gable(g: Group, coat: Coat, w: number, h: number, d: number, x = 0, y = 0, z = 0): Mesh {
  const roof = slab(g, coat, [[-d / 2, 0], [d / 2, 0], [0, h]], w, x, y, z);
  roof.rotation.y = Math.PI / 2;
  roof.position.set(x - w / 2, y, z);
  return roof;
}
export function group(g: Group, x = 0, y = 0, z = 0, scale = 1): Group {
  const child = new Group();
  child.position.set(x, y, z);
  child.scale.setScalar(scale);
  g.add(child);
  return child;
}

export const GOLD: Paint = { color: '#ffc02e', gloss: 0.75 };
export const STEEL: Paint = { color: '#c4cddb', gloss: 0.8 };
const GLASS = '#a8e0f8';
/** Pencere; gece kimi yanıyor, kimi loş, kimi karanlık. */
export const glass = (n = 0): Paint => ({ color: GLASS, gloss: 0.85, glow: [1, 0.75, 0, 0.9, 0.4][Math.abs(n) % 5] });
export const LAMP: Paint = { color: '#ffe9ad', glow: 1.2 };

/** Ön (z) ve sağ (x) yüzde sıra sıra pencere: görünen iki yüz. */
export function windows(g: Group, w: number, d: number, x: number, z: number, y: number, h: number, rows: number, cols: number): void {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = (c + 0.5) / cols - 0.5;
      const at = y + (h * (r + 0.28)) / rows;
      box(g, glass(r * 3 + c), (w / cols) * 0.55, (h / rows) * 0.5, 0.02, x + t * w * 0.92, at, z + d / 2, 0.006);
      box(g, glass(r * 2 + c * 3 + 1), 0.02, (h / rows) * 0.5, (d / cols) * 0.55, x + w / 2, at, z + t * d * 0.92, 0.006);
    }
  }
}
/** Çizgili tente; `side` sağ yüzdeki. */
export function awning(g: Group, coat: string, length: number, x: number, y: number, z: number, side = false): void {
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const at = ((i + 0.5) / stripes - 0.5) * length;
    const c = i % 2 ? '#fffaf0' : coat;
    const flap = side ? box(g, c, 0.15, 0.024, length / stripes, x, y, z + at, 0.006) : box(g, c, length / stripes, 0.024, 0.15, x + at, y, z, 0.006);
    if (side) flap.rotation.z = -0.42;
    else flap.rotation.x = 0.42;
  }
}
export function door(g: Group, coat: Coat, x: number, z: number, h = 0.17): void {
  box(g, coat, 0.1, h, 0.024, x, 0, z, 0.01);
  sph(g, GOLD, 0.008, x + 0.03, h * 0.48, z + 0.014, 6);
}
export function tree(g: Group, x: number, z: number, scale = 1, coat = '#55b565'): void {
  cyl(g, '#8a5f3c', 0.016 * scale, 0.024 * scale, 0.1 * scale, x, 0, z, 7);
  sph(g, coat, 0.088 * scale, x, 0.155 * scale, z, 7);
  sph(g, coat, 0.062 * scale, x + 0.03 * scale, 0.235 * scale, z + 0.015 * scale, 6);
}
export function pine(g: Group, x: number, z: number, scale = 1, coat = '#3f9a5a'): void {
  cyl(g, '#7a5233', 0.016 * scale, 0.02 * scale, 0.07 * scale, x, 0, z, 6);
  cyl(g, coat, 0.02 * scale, 0.095 * scale, 0.14 * scale, x, 0.05 * scale, z, 8);
  cyl(g, coat, 0.004 * scale, 0.07 * scale, 0.13 * scale, x, 0.14 * scale, z, 8);
}
export function person(g: Group, x: number, z: number, coat: string): void {
  cyl(g, coat, 0.013, 0.022, 0.055, x, 0, z, 8);
  sph(g, '#eab78f', 0.018, x, 0.071, z, 7);
}
export function lamp(g: Group, x: number, z: number): void {
  cyl(g, '#4a5470', 0.009, 0.013, 0.22, x, 0, z, 6);
  sph(g, LAMP, 0.028, x, 0.24, z, 8);
}
export function crate(g: Group, x: number, z: number, fill: string, y = 0): void {
  box(g, '#c08a52', 0.1, 0.055, 0.08, x, y, z, 0.01);
  box(g, fill, 0.082, 0.02, 0.062, x, y + 0.045, z, 0.009);
}
export function sack(g: Group, x: number, z: number, coat = '#eddcb4', scale = 1): void {
  const bag = sph(g, coat, 0.052 * scale, x, 0.05 * scale, z, 9);
  bag.scale.y = 1.12;
  cyl(g, coat, 0.022 * scale, 0.012 * scale, 0.026 * scale, x, 0.1 * scale, z, 7);
}

/** Dükkânın gövdesi: duvar, saçak, vitrin, kapı, tente. Çatının yüksekliğini veriyor. */
export function shop(g: Group, l: Level, wall: string, trim: string): number {
  const [w, d] = [[0, 0.46, 0.6, 0.62][l]!, [0, 0.4, 0.5, 0.52][l]!];
  const [x, z] = [-0.03, -0.06];
  const h = [0, 0.25, 0.33, 0.33][l]!;
  const front = z + d / 2;
  const side = x + w / 2;
  box(g, wall, w, h, d, x, 0, z, 0.035);
  box(g, trim, w + 0.05, 0.05, d + 0.05, x, h, z, 0.02);
  door(g, trim, x + w * 0.27, front + 0.006);
  box(g, glass(0), w * 0.42, 0.14, 0.02, x - w * 0.2, 0.06, front + 0.004, 0.008);
  box(g, glass(3), 0.02, 0.14, d * 0.5, side + 0.004, 0.06, z, 0.008);
  awning(g, trim, w * 0.94, x, h * 0.72, front + 0.05);
  if (l > 1) awning(g, trim, d * 0.88, side + 0.05, h * 0.72, z, true);
  if (l < 3) return h + 0.05;
  box(g, wall, w * 0.9, 0.3, d * 0.88, x, h + 0.05, z, 0.03);
  windows(g, w * 0.9, d * 0.88, x, z, h + 0.09, 0.22, 1, 3);
  box(g, GOLD, w * 0.97, 0.035, d * 0.96, x, h + 0.34, z, 0.014);
  return h + 0.375;
}
/** Kapıdaki müşteriler; seviye arttıkça kalabalık. */
export const crowd = (g: Group, l: Level, colors: readonly string[]): void => {
  const spots: [number, number][] = [[0.3, 0.33], [-0.32, 0.36], [0.2, 0.4], [0.4, 0.12]];
  spots.slice(0, l + 1).forEach(([x, z], i) => person(g, x, z, colors[i % colors.length]!));
};
export const field = (g: Group, soil: string): void => void box(g, soil, 0.88, 0.035, 0.88, 0, 0, 0, 0.03);
