/**
 * Parçaları tek ağa toplamak. Renk, parlaklık ve gece ışığı köşelerde; bütün
 * sahne tek malzeme kullanıyor, böylece bir bina bir çizim (dönen parçası bir
 * daha). Telefonda sınır çizim sayısı.
 */
import { BufferAttribute, Color, Group, Matrix4, Mesh, MeshStandardMaterial, type BufferGeometry, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface Paint {
  color: string;
  /** 0 mat, 1 parlak (cam, metal, su). */
  gloss?: number;
  /** Gece ışığı: 0 karanlık, 1 yanan pencere. */
  glow?: number;
}

/** Gecenin ne kadar geldiği; bütün pencereler ve lambalar bununla yanıyor. */
export const night = { value: 0 };

export function skin(opacity = 1): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, transparent: opacity < 1, opacity });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = night;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;\nuniform float night;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.82, .22, vFinish.x);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .3 * vFinish.x;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1., .66, .27) * vFinish.y * night;');
  };
  return material;
}
export const SKIN = skin();

/** Zemine yakın köşeler biraz koyu: bina yere basıyor gibi, ayrıca hesaplanan gölge olmadan. */
const SHADE_HEIGHT = 0.2;
const SHADE = 0.3;

function dress(source: BufferGeometry, paint: Paint, at: Matrix4, shade: boolean): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source.clone();
  for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
  geometry.clearGroups();
  geometry.applyMatrix4(at);
  const place = geometry.getAttribute('position');
  const color = new Color(paint.color);
  const colors = new Float32Array(place.count * 3);
  const finish = new Float32Array(place.count * 2);
  for (let i = 0; i < place.count; i++) {
    const dark = shade && !paint.glow ? 1 - SHADE * (1 - Math.min(1, Math.max(0, place.getY(i) / SHADE_HEIGHT))) : 1;
    colors.set([color.r * dark, color.g * dark, color.b * dark], i * 3);
    finish.set([paint.gloss ?? 0, paint.glow ?? 0], i * 2);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setAttribute('finish', new BufferAttribute(finish, 2));
  return geometry;
}

/** `userData.spin`: kendi ekseninde dönen parça (saniyede radyan); ayrı ağ kalıyor. */
export function bake(source: Group, { shade = true, shadow = true } = {}): Group {
  const out = new Group();
  source.updateMatrixWorld(true);
  const back = new Matrix4().copy(source.matrixWorld).invert();
  const parts: BufferGeometry[] = [];
  const moving: Object3D[] = [];
  const walk = (o: Object3D): void => {
    if (o.userData.spin && o !== source) return void moving.push(o);
    if (o instanceof Mesh) {
      parts.push(dress(o.geometry as BufferGeometry, o.userData.paint as Paint, new Matrix4().multiplyMatrices(back, o.matrixWorld), shade));
      (o.geometry as BufferGeometry).dispose();
    } else if (o !== source && o.name) out.add(Object.assign(new Group(), { name: o.name }));
    o.children.forEach(walk);
  };
  walk(source);
  if (parts.length) {
    const mesh = new Mesh(mergeGeometries(parts), SKIN);
    for (const part of parts) part.dispose();
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  for (const part of moving) {
    // Dönen parça gölge düşürmüyor: gölge her karede yeniden çizilirdi.
    const baked = bake(part as Group, { shade: false, shadow: false });
    new Matrix4().multiplyMatrices(back, part.matrixWorld).decompose(baked.position, baked.quaternion, baked.scale);
    baked.userData.spin = part.userData.spin;
    out.add(baked);
  }
  return out;
}
