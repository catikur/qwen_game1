/**
 * Sahne: oyuncak şehir, ışığı, hareketi ve dokunulan arsa. Kuralı bilmiyor,
 * ekran ne derse onu çiziyor. Hareket yokken kare istemiyor: çevredeki araçlar
 * ve kanatlar son dokunuştan biraz sonra duruyor, telefonun pili boşa gitmiyor.
 */
import {
  AmbientLight,
  BasicShadowMap,
  CanvasTexture,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  type Object3D,
  OrthographicCamera,
  PCFShadowMap,
  Plane,
  PlaneGeometry,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { BUILDING_IDS, SPECS, own, type BuildingId, type Color as Fashion, type FamilyId, type Game, type LandId, type Level, type ShopId, type Tile } from '@capital/lite2-model';
import { flagsOf, offerAt, type Light } from '../cues';
import type { Look, Mark } from '../pick';
import { MARK_COLORS, type Shade } from './marks';
import { night, skin } from './bake';
import { FAMILY_COLOR, building, flagpole, offerSign, parcel, rivalBuilding, truck } from './buildings';
import { HEIGHT, ground } from './ground';
import { Clock } from './clock';
import { comparesDepth } from './shadows';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface Link {
  from: number;
  to: number;
  family: FamilyId;
}
/** Kart resminin anahtarı: bina, butikte rengiyle. */
export const portraitKey = (k: BuildingId, color?: Fashion): string => (k === 'boutique' ? `boutique${color ?? 0}` : k);

/** Günün ışığı; `low` ufkun ve sisin rengi. */
const LIGHT: Record<Light, { sky: string; earth: string; soft: number; sun: string; power: number; night: number; low: string }> = {
  morning: { sky: '#fff1dc', earth: '#e2c79c', soft: 1.9, sun: '#ffe0ae', power: 2.5, night: 0, low: '#cfeeff' },
  noon: { sky: '#eaf6ff', earth: '#dccfa8', soft: 2, sun: '#fff6e2', power: 2.7, night: 0, low: '#bfe6ff' },
  evening: { sky: '#f3d8f5', earth: '#c79aa8', soft: 1.95, sun: '#ffb688', power: 2.45, night: 0.75, low: '#ffcfae' },
  night: { sky: '#7488e6', earth: '#2a3566', soft: 1.35, sun: '#9db2ff', power: 0.9, night: 1.7, low: '#26356f' },
};

const PITCH = (45 * Math.PI) / 180;
/** Şehre bakış açısı. Büyükşehirde daha düz: 360 px telefonda da arsa parmak boyunda kalıyor. */
const yawOf = (size: number): number => ((size > 5 ? 10 : 22) * Math.PI) / 180;
/** Oyuncunun şehri çevirebileceği açı. */
const TURN = 0.42;
/** Son dokunuştan sonra çevrenin hareket ettiği süre (ms). */
const AMBIENT = 8000;
const TRUCKS = 12;

const EASE = {
  out: (t: number) => 1 - (1 - t) ** 3,
  both: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2),
  flat: (t: number) => t,
  /** Yukarıdan düşen oyuncak: vurup iki kez zıplıyor. */
  drop(t: number): number {
    if (t < 0.55) return (t / 0.55) ** 2;
    if (t < 0.82) return 1 - 0.13 * (1 - ((t - 0.685) / 0.135) ** 2);
    return 1 - 0.03 * (1 - ((t - 0.91) / 0.09) ** 2);
  },
};

export type Stage = ReturnType<typeof createStage>;

/** WebGL açılamıyorsa hata fırlatıyor. */
export function createStage(canvas: HTMLCanvasElement, calm: () => boolean) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  // Kendisi karşılaştırmayan kartta kenarı keskin gölge: şehir karanlıkta kalmasın.
  renderer.shadowMap.type = comparesDepth(renderer.getContext() as WebGL2RenderingContext) ? PCFShadowMap : BasicShadowMap;
  renderer.resetState();
  renderer.shadowMap.autoUpdate = false;
  const scene = new Scene();
  const fog = new Fog('#cfeeff', 1, 2);
  scene.fog = fog;
  const camera = new OrthographicCamera();
  const soft = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.position.set(-3.4, 6.4, 4.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -4.2, right: 4.2, top: 4.2, bottom: -4.2, near: 0.1, far: 16 });
  sun.shadow.radius = 3;
  sun.shadow.normalBias = 0.014;
  sun.shadow.bias = -0.0004;
  scene.add(soft, sun, new AmbientLight('#ffffff', 0.12));

  const land = new Group();
  const town = new Group();
  const over = new Group();
  scene.add(land, town, over);

  let size = 5;
  let kinds: readonly (LandId | null)[] = [];
  let yaw = yawOf(size);
  let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  let lost = false;
  const viewers = new Set<() => void>();
  const place = (i: number): [number, number, number] => [(i % size) - (size - 1) / 2, HEIGHT[kinds[i] ?? 'plain'], Math.floor(i / size) - (size - 1) / 2];
  const reshade = (): void => {
    renderer.shadowMap.needsUpdate = true;
    draw();
  };

  // ------------------------------------------------------------ hareket
  const clock = new Clock();
  const spinning = new Set<Object3D>();
  let frame = 0;
  let awake = -Infinity;
  let frames = 0;
  let dirty = true;

  function tween(ms: number, step: (t: number) => void, ease = EASE.out): Promise<void> {
    if (calm() || document.hidden) {
      step(1);
      draw();
      return Promise.resolve();
    }
    const done = clock.add(ms, step, ease);
    draw();
    return done;
  }
  const ambient = (now: number): boolean => !calm() && now - awake < AMBIENT;

  function draw(): void {
    dirty = true;
    if (!frame && !lost) frame = requestAnimationFrame(tick);
  }
  function tick(now: number): void {
    frame = 0;
    const dt = clock.tick(now);
    const alive = ambient(now);
    if (alive) {
      // Durmadan önce yavaşlıyor: araç yolun ortasında çakılıp kalmıyor.
      const pace = dt * Math.min(1, (AMBIENT - (now - awake)) / 1500);
      for (const part of spinning) part.rotateZ(pace * (part.userData.spin as number));
      drive(pace);
      hover(now);
    }
    if (dirty || alive || clock.running) {
      renderer.render(scene, camera);
      frames += 1;
      dirty = false;
    }
    if (alive || clock.running) frame ||= requestAnimationFrame(tick);
  }
  function wake(): void {
    awake = performance.now();
    draw();
  }

  // ------------------------------------------------------------ ışık
  type Mood = (typeof LIGHT)[Light];
  let mood: Mood = LIGHT.morning;
  function shine(l: Mood): void {
    mood = l;
    soft.color.set(l.sky);
    soft.groundColor.set(l.earth);
    soft.intensity = l.soft;
    sun.color.set(l.sun);
    sun.intensity = l.power;
    night.value = l.night;
    fog.color.set(l.low);
    renderer.setClearColor(l.low, 1);
  }
  function light(to: Light, ms: number): Promise<void> {
    const from = mood;
    const goal = LIGHT[to];
    const blend = (a: string, b: string, t: number): string => `#${new Color(a).lerp(new Color(b), t).getHexString()}`;
    const mid = (a: number, b: number, t: number): number => a + (b - a) * t;
    return tween(
      ms,
      (t) =>
        shine(
          t === 1
            ? goal
            : { sky: blend(from.sky, goal.sky, t), earth: blend(from.earth, goal.earth, t), soft: mid(from.soft, goal.soft, t), sun: blend(from.sun, goal.sun, t), power: mid(from.power, goal.power, t), night: mid(from.night, goal.night, t), low: blend(from.low, goal.low, t) },
        ),
      EASE.both,
    );
  }

  // ------------------------------------------------------------ binalar
  const cache = new Map<string, Group>();
  function model(key: string, make: () => Group): Group {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key)!.clone();
  }
  const mine = ({ k, color, spec }: Look, l: Level): Group => {
    const path = spec ? ((SPECS[k as ShopId] as readonly string[]).indexOf(spec) as 0 | 1) : undefined;
    return model(`${portraitKey(k, color)}/${l}/${path ?? ''}`, () => building(k, l, color, path));
  };
  const track = (root: Object3D, on: boolean): void =>
    root.traverse((o) => {
      if (!o.userData.spin) return;
      if (on) spinning.add(o);
      else spinning.delete(o);
    });
  let slots: (Group | null)[] = [];

  async function tile(i: number, t: Tile | null, how: 'set' | 'drop' | 'grow'): Promise<void> {
    const old = slots[i];
    if (old) {
      track(old, false);
      town.remove(old);
    }
    slots[i] = null;
    if (!t) return reshade();
    const body = own(t);
    const at = body ? mine(body, body.l) : model(`rival/${(t as { copy: BuildingId | null }).copy ?? ''}`, () => rivalBuilding((t as { copy: BuildingId | null }).copy));
    const [x, y, z] = place(i);
    at.position.set(x, y, z);
    town.add(at);
    track(at, true);
    slots[i] = at;
    reshade();
    if (how === 'set') return;
    if (how === 'drop') {
      await tween(
        620,
        (t2) => {
          at.position.y = y + (1 - EASE.drop(t2)) * 2.2;
          const squash = t2 > 0.5 && t2 < 0.75 ? Math.sin(((t2 - 0.5) / 0.25) * Math.PI) * 0.12 : 0;
          at.scale.set(1 + squash, 1 - squash, 1 + squash);
          renderer.shadowMap.needsUpdate = true;
        },
        EASE.flat,
      );
    } else {
      await tween(520, (t2) => {
        const swell = Math.sin(t2 * Math.PI) * 0.24;
        at.scale.set(1 + swell * 0.6, 1 + swell, 1 + swell * 0.6);
        renderer.shadowMap.needsUpdate = true;
      });
    }
    at.position.y = y;
    at.scale.setScalar(1);
    reshade();
  }

  function city(g: Game): void {
    const other = size !== g.city.size;
    size = g.city.size;
    if (other) face(yawOf(size));
    kinds = g.city.land;
    for (const root of [land, town, over]) {
      root.traverse((o) => {
        if (o instanceof Mesh && root === land) o.geometry.dispose();
      });
      root.clear();
    }
    spinning.clear();
    rings.clear();
    hints.length = 0;
    ghostly = null;
    poles.length = 0;
    cars.length = 0;
    slots = Array(size * size).fill(null);
    const { board, around } = ground(kinds, size);
    land.add(board, around);
    g.tiles.forEach((t, i) => void tile(i, t, 'set'));
    signs(flagsOf(g), offerAt(g));
    reshade();
  }

  // ------------------------------------------------------------ işaretler
  const frameTexture = (dash: number[]) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.beginPath();
    x.roundRect(9, 9, 110, 110, 22);
    x.strokeStyle = x.fillStyle = '#fff';
    x.lineWidth = 11;
    x.setLineDash(dash);
    x.stroke();
    x.globalAlpha = 0.3;
    x.fill();
    return new CanvasTexture(c);
  };
  /** Zararın çerçevesi kesik: rengi ayırmayan göz de görüyor. */
  const FRAME = { whole: frameTexture([]), broken: frameTexture([30, 17]) };
  const flat = new PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2);
  let shade: Record<Shade, string> = MARK_COLORS.plain;
  const paint = (color: string, opacity: number, map = FRAME.whole): MeshBasicMaterial => new MeshBasicMaterial({ map, color, transparent: true, opacity, depthWrite: false, toneMapped: false, fog: false });
  const RING: Record<Mark, MeshBasicMaterial> = { open: paint(shade.open, 0.7), grow: paint(shade.grow, 1), chosen: paint(shade.chosen, 1), helps: paint(shade.helps, 1), hurts: paint(shade.hurts, 1, FRAME.broken) };
  function palette(safe: boolean): void {
    shade = MARK_COLORS[safe ? 'safe' : 'plain'];
    for (const [mark, material] of Object.entries(RING) as [Mark, MeshBasicMaterial][]) material.color.set(shade[mark]);
    wake();
  }
  const HINT = paint('#fff27a', 0.9);
  const rings = new Map<number, Mesh>();
  const hints: Mesh[] = [];
  function framed(i: number, material: MeshBasicMaterial, lift: number): Mesh {
    const mesh = new Mesh(flat, material);
    const [x, y, z] = place(i);
    mesh.position.set(x, y + lift, z);
    mesh.renderOrder = 5;
    over.add(mesh);
    return mesh;
  }
  function marks(list: [number, Mark][], hint: number[]): void {
    for (const mesh of [...rings.values(), ...hints]) over.remove(mesh);
    rings.clear();
    hints.length = 0;
    for (const [i, mark] of list) rings.set(i, framed(i, RING[mark], 0.06));
    for (const i of hint) hints.push(framed(i, HINT, 0.075));
    wake();
  }

  // ------------------------------------------------------------ önizleme ve bayrak
  let ghostly: { root: Group; under: Group | null; y: number } | null = null;
  function ghost(card: Look | null, l: Level, i: number | null): void {
    if (ghostly) {
      track(ghostly.root, false);
      over.remove(ghostly.root);
      if (ghostly.under) ghostly.under.visible = true;
      ghostly = null;
    }
    if (card && i !== null) {
      const root = mine(card, l);
      root.traverse((o) => {
        if (o instanceof Mesh) {
          o.material = GHOST;
          o.castShadow = false;
        }
      });
      const [x, y, z] = place(i);
      root.position.set(x, y + 0.07, z);
      const under = slots[i] ?? null;
      if (under) under.visible = false;
      over.add(root);
      track(root, true);
      ghostly = { root, under, y };
    }
    reshade();
  }
  const GHOST = skin(0.86);
  const poles: Group[] = [];
  /** Rakibin bu gece kuracağı arsaların bayrakları ve almak istediği binanın köşesindeki tabela. */
  function signs(flags: number[], offer: number | null): void {
    const stand = (root: Group, i: number, dx: number, dz: number): void => {
      const [x, y, z] = place(i);
      root.position.set(x + dx, y + 0.02, z + dz);
      over.add(root);
      poles.push(root);
    };
    for (const root of poles) over.remove(root);
    poles.length = 0;
    for (const i of flags) stand(model('flag', flagpole), i, 0, 0);
    if (offer !== null) stand(model('offer', offerSign), offer, -0.3, 0.42);
    draw();
  }
  function hover(now: number): void {
    if (ghostly) ghostly.root.position.y = ghostly.y + 0.07 + Math.sin(now / 200) * 0.03;
    for (const root of poles) root.rotation.y = Math.sin(now / 430) * 0.32;
    RING.open.opacity = 0.62 + 0.18 * Math.sin(now / 300);
    HINT.opacity = 0.62 + 0.38 * Math.sin(now / 210);
  }

  // ------------------------------------------------------------ araçlar
  interface Car {
    root: Group;
    path: [number, number][];
    t: number;
    v: number;
  }
  const cars: Car[] = [];
  /** Her bağlantının aracı: tedarikçinin köşesinden çıkıp yoldan dükkânın köşesine varıyor. */
  function roads(list: Link[]): void {
    for (const car of cars) town.remove(car.root);
    cars.length = 0;
    list.slice(0, TRUCKS).forEach(({ from, to, family }, n) => {
      const [ax, , az] = place(from);
      const [bx, , bz] = place(to);
      // Komşu iki arsanın ortak kenarı boyunca giden yol; iki yönde ayrı şerit.
      const side = n % 2 ? 0.5 : -0.5;
      const path: [number, number][] = ax === bx ? [[ax + side, az], [bx + side, bz]] : [[ax, az + side], [bx, bz + side]];
      const root = model(`truck/${family}`, () => truck(FAMILY_COLOR[family]));
      town.add(root);
      cars.push({ root, path, t: ((n * 0.37) % 1) * 2, v: 0.34 + (n % 3) * 0.05 });
    });
    drive(0);
    draw();
  }
  function drive(dt: number): void {
    for (const car of cars) {
      car.t = (car.t + dt * car.v) % 2;
      const back = car.t > 1;
      const t = back ? 2 - car.t : car.t;
      const [[ax, az], [bx, bz]] = car.path as [[number, number], [number, number]];
      car.root.position.set(ax + (bx - ax) * t, -0.038, az + (bz - az) * t);
      car.root.rotation.y = Math.atan2(-(bz - az), bx - ax) + (back ? Math.PI : 0);
      // Uçlarda küçülüp kayboluyor: yükünü bırakmaya girmiş gibi.
      const edge = Math.min(car.t % 1, 1 - (car.t % 1));
      car.root.scale.setScalar(Math.max(0.001, Math.min(1, edge * 9)));
    }
  }

  // ------------------------------------------------------------ kutlamalar
  function pulse(i: number): void {
    const root = slots[i];
    if (!root) return;
    void tween(300, (t) => {
      const swell = 1 + Math.sin(t * Math.PI) * 0.12;
      root.scale.set(swell, swell, swell);
    }).then(() => root.scale.setScalar(1));
  }
  async function goods(from: number, to: number, color: string): Promise<void> {
    const root = model(`parcel/${color}`, () => parcel(color));
    const [ax, , az] = place(from);
    const [bx, , bz] = place(to);
    over.add(root);
    await tween(
      560,
      (t) => {
        root.position.set(ax + (bx - ax) * t, 0.3 + Math.sin(t * Math.PI) * 0.85, az + (bz - az) * t);
        root.rotation.y = t * 5;
      },
      EASE.both,
    );
    over.remove(root);
    pulse(to);
    draw();
  }
  function glow(tiles: number[], bad = false): void {
    for (const i of tiles) {
      const material = paint(shade[bad ? 'bad' : 'glow'], 1, bad ? FRAME.broken : FRAME.whole);
      const mesh = framed(i, material, 0.09);
      void tween(1000, (t) => {
        mesh.scale.setScalar(1 + t * 0.65);
        material.opacity = 1 - t;
      }).then(() => {
        over.remove(mesh);
        material.dispose();
        draw();
      });
    }
  }
  const scrap = new PlaneGeometry(0.075, 0.05);
  const SCRAPS = ['#ffc02e', '#e8618c', '#35c49a', '#3e8bff', '#ff8a3d'].map((color) => new MeshBasicMaterial({ color, side: 2, toneMapped: false }));
  function confetti(i: number): void {
    if (calm()) return;
    const [x, , z] = place(i);
    const root = new Group();
    const bits = Array.from({ length: 28 }, (_, n) => {
      const mesh = new Mesh(scrap, SCRAPS[n % SCRAPS.length]);
      root.add(mesh);
      return { mesh, a: Math.random() * 6.28, far: 0.4 + Math.random() * 0.9, high: 1 + Math.random() * 1.2 };
    });
    over.add(root);
    void tween(
      1350,
      (t) => {
        for (const { mesh, a, far, high } of bits) {
          mesh.position.set(x + Math.cos(a) * far * t, 0.5 + high * 4 * t * (1 - t) - t * 0.45, z + Math.sin(a) * far * t);
          mesh.rotation.set(t * 9 + a, t * 7, a);
          mesh.scale.setScalar(t > 0.8 ? (1 - t) * 5 : 1);
        }
      },
      EASE.flat,
    ).then(() => {
      over.remove(root);
      draw();
    });
  }

  // ------------------------------------------------------------ kamera
  function aim(): void {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const roomW = Math.max(120, w - insets.left - insets.right);
    const roomH = Math.max(120, h - insets.top - insets.bottom);
    // Tahtanın ekrandaki izi, açıya göre; üstte bina boyu kadar pay.
    const wide = size * (Math.cos(yaw) + Math.abs(Math.sin(yaw))) + 0.3;
    const deep = wide * Math.sin(PITCH) + 1.1;
    const unit = Math.max(wide / roomW, deep / roomH);
    const cx = insets.left + roomW / 2;
    const cy = insets.top + roomH / 2 + (0.32 / unit) * 0.5;
    Object.assign(camera, { left: -cx * unit, right: (w - cx) * unit, top: cy * unit, bottom: -(h - cy) * unit, near: -30, far: 60 });
    camera.position.set(Math.sin(yaw) * Math.cos(PITCH) * 10, Math.sin(PITCH) * 10, Math.cos(yaw) * Math.cos(PITCH) * 10);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Sis yalnız tahtanın arkasında başlıyor: şehir hep net, ufuk yumuşak.
    const behind = 10 + (wide / 2) * Math.cos(PITCH) + 0.6;
    fog.near = behind;
    fog.far = Math.max(behind + 3.5, 10 + (cy * unit) / Math.tan(PITCH) + 1.5);
  }
  function layout(next: Insets): void {
    insets = next;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (renderer.getPixelRatio() !== ratio || renderer.domElement.width !== Math.floor(w * ratio) || renderer.domElement.height !== Math.floor(h * ratio)) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
    }
    aim();
    draw();
    for (const fn of viewers) fn();
  }
  function face(next: number): void {
    yaw = next;
    aim();
    wake();
    for (const fn of viewers) fn();
  }
  const turn = (dx: number): void => face(Math.min(yawOf(size) + TURN, Math.max(yawOf(size) - TURN, yaw - dx * 0.006)));

  const ray = new Raycaster();
  const hit = new Vector3();
  /** Önce binanın gövdesi, `solid` onu tutuyorsa; yoksa yerdeki arsa. */
  function pick(px: number, py: number, solid: (tile: number) => boolean): number | null {
    ray.setFromCamera(new Vector2((px / canvas.clientWidth) * 2 - 1, 1 - (py / canvas.clientHeight) * 2), camera);
    const body = ray.intersectObjects(slots.filter((s): s is Group => !!s), true)[0];
    if (body) {
      const i = slots.findIndex((s) => {
        for (let o: Object3D | null = body.object; o; o = o.parent) if (o === s) return true;
        return false;
      });
      if (i >= 0 && solid(i)) return i;
    }
    if (!ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), hit)) return null;
    const [x, z] = [Math.floor(hit.x + size / 2), Math.floor(hit.z + size / 2)];
    return x < 0 || z < 0 || x >= size || z >= size ? null : z * size + x;
  }
  function at(i: number, height: number): [number, number] {
    const [x, y, z] = place(i);
    const v = new Vector3(x, y + height, z).project(camera);
    return [((v.x + 1) / 2) * canvas.clientWidth, ((1 - v.y) / 2) * canvas.clientHeight];
  }

  // ------------------------------------------------------------ kart resimleri
  /** Kartların küçük resimleri aynı modellerden, ilk kareden önce aynı çizicide. */
  function portraits(): Map<string, string> {
    const px = 192;
    const list: [string, Group][] = [
      ...BUILDING_IDS.flatMap((k) => (k === 'boutique' ? ([0, 1, 2] as const) : ([undefined] as const)).map((color): [string, Group] => [portraitKey(k, color), mine({ k, color }, 2)])),
      ['rival', rivalBuilding(null)],
    ];
    const cols = Math.ceil(Math.sqrt(list.length));
    const rows = Math.ceil(list.length / cols);
    const booth = new Scene();
    const eye = new OrthographicCamera(-0.62, 0.62, 0.62, -0.62, -10, 20);
    eye.position.set(3.2, 5.2, 7);
    eye.lookAt(0, 0.27, 0);
    const key = sun.clone();
    key.color.set('#fff1d8');
    key.intensity = 2.8;
    Object.assign(key.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -1.1 });
    booth.add(new HemisphereLight('#f2f8ff', '#e0cfa8', 2.1), key);
    const was = { ratio: renderer.getPixelRatio(), glow: night.value };
    night.value = 0;
    renderer.setPixelRatio(1);
    renderer.setSize(cols * px, rows * px, false);
    renderer.setClearColor('#000000', 0);
    renderer.setScissorTest(true);
    list.forEach(([, root], n) => {
      const place = [(n % cols) * px, (rows - 1 - Math.floor(n / cols)) * px, px, px] as const;
      renderer.setViewport(...place);
      renderer.setScissor(...place);
      booth.add(root);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(booth, eye);
      booth.remove(root);
    });
    renderer.setScissorTest(false);
    // Hepsi tek kareden, bir kez okunuyor: her okuma ekran kartının kuyruğunu bekliyor, açılışı uzatan oydu.
    const copy = (width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
      const paper = Object.assign(document.createElement('canvas'), { width, height });
      return [paper, paper.getContext('2d', { willReadFrequently: true })!];
    };
    const [sheet, all] = copy(cols * px, rows * px);
    all.drawImage(canvas, 0, 0);
    const [shot, pen] = copy(px, px);
    const out = new Map(
      list.map(([name], n) => {
        pen.clearRect(0, 0, px, px);
        pen.drawImage(sheet, (n % cols) * px, Math.floor(n / cols) * px, px, px, 0, 0, px, px);
        return [name, shot.toDataURL('image/png')] as const;
      }),
    );
    key.shadow.map?.dispose();
    night.value = was.glow;
    renderer.setPixelRatio(was.ratio);
    shine(mood);
    return out;
  }

  const onLost = (event: Event): void => {
    event.preventDefault();
    lost = true;
  };
  const onBack = (): void => {
    lost = false;
    renderer.shadowMap.needsUpdate = true;
    wake();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onBack);
  const onHide = (): void => {
    // Arka planda kare gelmiyor: süren gösteri sonuna atlıyor, kayıt zaten yazılı.
    if (!document.hidden) return wake();
    clock.finish();
  };
  document.addEventListener('visibilitychange', onHide);
  shine(LIGHT.morning);

  return {
    city,
    tile,
    light,
    marks,
    palette,
    ghost,
    signs,
    roads,
    goods,
    glow,
    confetti,
    pulse,
    portraits,
    pick,
    at,
    turn,
    layout,
    wake,
    tween,
    hurry: () => clock.hurry(),
    onView(fn: () => void): () => void {
      viewers.add(fn);
      return () => void viewers.delete(fn);
    },
    stats: () => ({ frames, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose(): void {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onBack);
      document.removeEventListener('visibilitychange', onHide);
      renderer.dispose();
    },
  };
}
