/** Sahnenin geometrisi: her bina çiziliyor, seviyesi belli, arsasına sığıyor, telefonun kaldıracağı kadar. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Mesh, type Object3D } from 'three';
import { BUILDING_IDS, SPECS, type BuildingId, type LandId, type Level, type ShopId } from '@capital/lite2-model';
import { building, flagpole, offerSign, rivalBuilding, truck } from '../src/scene/buildings';
import { ground } from '../src/scene/ground';

const LEVELS: Level[] = [1, 2, 3];
const SHOPS = Object.keys(SPECS) as ShopId[];
const meshes = (root: Object3D): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => void (o instanceof Mesh && out.push(o)));
  return out;
};
const vertices = (root: Object3D): number => meshes(root).reduce((sum, m) => sum + m.geometry.getAttribute('position').count, 0);
const triangles = (root: Object3D): number => meshes(root).reduce((sum, m) => sum + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0);
/** Tahtada bir kare: çizim çağrısı ağ başına bir, gölge düşüren için bir daha. */
const calls = (root: Object3D): number => meshes(root).reduce((sum, m) => sum + (m.castShadow ? 2 : 1), 0);

describe('binalar', () => {
  test('her bina her seviyede çiziliyor; büyüdükçe yükseliyor ya da parçası artıyor', () => {
    for (const k of BUILDING_IDS) {
      const seen = LEVELS.map((l) => {
        const box = new Box3().setFromObject(building(k, l));
        assert.ok(box.max.y > 0.1, `${k} ${l}: boş`);
        return { height: box.max.y, parts: vertices(building(k, l)) };
      });
      for (const i of [1, 2]) {
        const [small, big] = [seen[i - 1]!, seen[i]!];
        assert.ok(big.height > small.height * 1.04 || big.parts > small.parts * 1.1, `${k}: ${i}. ve ${i + 1}. seviye aynı görünüyor`);
      }
    }
  });

  test('binalar arsasından taşmıyor: komşusuna girmiyor, yolu kapatmıyor', () => {
    const all: [string, Object3D][] = [
      ...BUILDING_IDS.flatMap((k) => LEVELS.map((l) => [`${k} ${l}`, building(k, l)] as [string, Object3D])),
      ...SHOPS.flatMap((k) => ([0, 1] as const).map((path) => [`${k} uzman ${path}`, building(k, 3, 0, path)] as [string, Object3D])),
      ['rakip', rivalBuilding(null)],
      ...(['bakery', 'cafe', 'boutique', 'shoe'] as const).map((k) => [`rakip ${k}`, rivalBuilding(k)] as [string, Object3D]),
    ];
    for (const [name, model] of all) {
      const { min, max } = new Box3().setFromObject(model);
      assert.ok(Math.max(-min.x, max.x, -min.z, max.z) <= 0.5, `${name}: ${[min.x, max.x, min.z, max.z].map((v) => v.toFixed(2)).join(' ')}`);
      assert.ok(max.y < 1.6, `${name}: ${max.y.toFixed(2)} yüksek`);
      assert.ok(min.y > -0.08, `${name}: yerin altında`);
    }
  });

  test('butiğin üç rengi yalnız renkle değil, tabelanın şekliyle de ayrılıyor', () => {
    const counts = ([0, 1, 2] as const).map((c) => vertices(building('boutique', 2, c)));
    assert.equal(new Set(counts).size, 3);
  });

  test('uzman dükkânın nişanı var; iki yolun nişanı renkle değil şekille ayrılıyor', () => {
    for (const k of SHOPS) {
      const looks = [building(k, 3), building(k, 3, 0, 0), building(k, 3, 0, 1)].map(vertices);
      assert.equal(new Set(looks).size, 3, `${k}: ${looks.join(' ')}`);
    }
  });

  test('teklif tabelası arsanın köşesinde duracak kadar küçük, damların arasında görünecek kadar yüksek', () => {
    const { min, max } = new Box3().setFromObject(offerSign());
    assert.ok(max.x - min.x <= 0.34 && max.z - min.z <= 0.34 && max.y >= 0.8 && max.y < 1.6, [min, max].map((v) => v.toArray().map((x) => x.toFixed(2)).join(' ')).join(' / '));
    assert.ok(offerSign().getObjectByName('offer-sign'));
  });

  test('rakibin binası her zaman bayraklı; kopyası benim dükkânımla karışmıyor', () => {
    for (const copy of [null, 'bakery', 'cafe', 'boutique', 'shoe'] as (BuildingId | null)[]) {
      assert.ok(rivalBuilding(copy).getObjectByName('rival-flag'), String(copy));
    }
    assert.equal(building('bakery', 3).getObjectByName('rival-flag'), undefined);
    assert.ok(flagpole().getObjectByName('rival-flag'));
  });
});

describe('zemin', () => {
  test('arazinin her çeşidi ayrı görünüyor', () => {
    const kinds: (LandId | null)[] = [null, 'water', 'plaza', 'fertile', 'hill', 'grove', 'road'];
    const looks = kinds.map((kind) => {
      const land = Array<LandId | null>(25).fill(null);
      land[12] = kind;
      const { board } = ground(land, 5);
      return `${vertices(board)}/${Array.from(meshes(board)[0]!.geometry.getAttribute('color').array).reduce((a, b) => a + b, 0).toFixed(1)}`;
    });
    assert.equal(new Set(looks).size, kinds.length, looks.join(' '));
  });
});

test('bütçe: en ağır binalarla dolu tahta, on iki araç, bayraklar, tabela ve çevre ≤ 200 çağrı, ≤ 250.000 üçgen', () => {
  const every: [string, Object3D][] = [...BUILDING_IDS.flatMap((k) => LEVELS.map((l) => [`${k} ${l}`, building(k, l)] as [string, Object3D])), ...SHOPS.flatMap((k) => ([0, 1] as const).map((path) => [`${k} uzman ${path}`, building(k, 3, 0, path)] as [string, Object3D]))];
  const heavy = every.map(([name, root]) => ({ name, tri: triangles(root), calls: calls(root) }));
  const tri = Math.max(...heavy.map((b) => b.tri));
  const call = Math.max(...heavy.map((b) => b.calls));
  const land = Array.from({ length: 25 }, (_, i): LandId | null => (['grove', 'fertile', 'hill', 'plaza', 'road', null] as const)[i % 6]!);
  const { board, around } = ground(land, 5);
  const cars = [...Array.from({ length: 12 }, () => truck('#f0a020')), flagpole(), flagpole(), offerSign()];
  // Gölge yalnız gölge düşürenleri yeniden çiziyor; üçgeni iki kez say.
  const total = 25 * tri * 2 + triangles(board) * 2 + triangles(around) + cars.reduce((sum, c) => sum + triangles(c), 0);
  const drawn = 25 * call + calls(board) + calls(around) + cars.reduce((sum, c) => sum + calls(c), 0);
  const top = [...heavy].sort((a, b) => b.tri - a.tri).slice(0, 4).map((b) => `${b.name}: ${b.tri}`).join(', ');
  assert.ok(total <= 250_000, `${total} üçgen (${top})`);
  assert.ok(drawn <= 200, `${drawn} çağrı`);
});
