import * as THREE from 'three';
import type { WorkId } from '@capital/content';
import type { CompanyWork } from '@capital/core';

/**
 * Büyük yatırımın haritadaki izi (Tur 133): genel merkezin çatısında kule,
 * vinç ya da ışıklı tabela; inşaat sürerken iskele. Oyuncu hangi işi seçtiğini
 * şehre bakınca da görsün.
 */

/** Hangi işler bitmiş; süren inşaatın ilerlemesi (0..1), yoksa null. */
export type WorksLook = Record<WorkId, boolean> & { site: number | null };

export function worksLook(works: readonly CompanyWork[] | undefined, day: number): WorksLook {
  const look: WorksLook = { tower: false, builder: false, stores: false, site: null };
  for (const { id, startedDay, readyDay } of works ?? []) {
    if (day >= readyDay) look[id] = true;
    else look.site ??= Math.min(1, Math.max(0, (day - startedDay) / (readyDay - startedDay)));
  }
  return look;
}

const TOWER_HEIGHT = 1.9;
const SITE_HEIGHT = 1.1;
/** Kırma çatıda köşeler tepeden alçak: ayaklar aşağı uzuyor, düz çatıda binanın içinde kalıyor. */
const ROOT = 0.5;

function box(width: number, height: number, depth: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.castShadow = true;
  return mesh;
}

export class WorksMarker {
  readonly group = new THREE.Group();
  /** Bayrağın çatıdan yüksekliği: kule varsa onun tepesi. */
  flagHeight = 0;
  private readonly parts: Record<WorkId | 'site', THREE.Group>;
  /** Şirketin rengindeki yüzeyler: kulenin tacı ve tabela. */
  private readonly accent = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05 });
  private readonly sign = new THREE.MeshStandardMaterial({ roughness: 0.5, emissiveIntensity: 0.7 });

  constructor() {
    const glass = new THREE.MeshStandardMaterial({ color: '#8fb4c9', roughness: 0.25, metalness: 0.35 });
    const slab = new THREE.MeshStandardMaterial({ color: '#e7e2d6', roughness: 0.7 });
    const steel = new THREE.MeshStandardMaterial({ color: '#e0a62b', roughness: 0.6, metalness: 0.2 });
    const pole = new THREE.MeshStandardMaterial({ color: '#b9a88a', roughness: 0.8 });

    const tower = this.part('tower');
    const shaft = box(0.4, TOWER_HEIGHT - 0.12, 0.4, glass);
    shaft.position.y = (TOWER_HEIGHT - 0.12) / 2;
    tower.add(shaft);
    for (let floor = 1; floor <= 4; floor++) {
      const line = box(0.43, 0.04, 0.43, slab);
      line.position.y = (floor * TOWER_HEIGHT) / 5;
      tower.add(line);
    }
    const crown = box(0.46, 0.12, 0.46, this.accent);
    crown.position.y = TOWER_HEIGHT - 0.06;
    tower.add(crown);

    const builder = this.part('builder');
    const mast = box(0.07, 1.25 + ROOT, 0.07, steel);
    mast.position.y = (1.25 - ROOT) / 2;
    const jib = box(0.95, 0.055, 0.055, steel);
    jib.position.set(0.24, 1.22, 0);
    const weight = box(0.13, 0.13, 0.1, slab);
    weight.position.set(-0.19, 1.15, 0);
    const cable = box(0.018, 0.5, 0.018, pole);
    cable.position.set(0.6, 0.95, 0);
    builder.add(mast, jib, weight, cable);
    // Kenarda ve kolu dışarı: açılış kamerasında bayrağın ve kulenin yanında duruyor.
    builder.position.set(-0.28, 0, 0.1);
    builder.rotation.y = Math.PI * 1.1;

    const stores = this.part('stores');
    const board = box(0.62, 0.2, 0.05, this.sign);
    board.position.y = 0.24;
    stores.add(board);
    for (const x of [-0.22, 0.22]) {
      const leg = box(0.03, 0.16 + ROOT, 0.03, pole);
      leg.position.set(x, (0.16 - ROOT) / 2, 0);
      stores.add(leg);
    }
    stores.position.z = 0.29;

    const site = this.part('site');
    for (const x of [-0.27, 0.27]) {
      for (const z of [-0.27, 0.27]) {
        const leg = box(0.035, SITE_HEIGHT + ROOT, 0.035, pole);
        leg.position.set(x, (SITE_HEIGHT - ROOT) / 2, z);
        site.add(leg);
      }
    }
    for (const y of [0.33, 0.7, 1.07]) {
      const deck = box(0.6, 0.03, 0.6, pole);
      deck.position.y = y;
      site.add(deck);
    }
    this.parts = { tower, builder, stores, site };
  }

  private part(name: WorkId | 'site'): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    group.visible = false;
    this.group.add(group);
    return group;
  }

  show(look: WorksLook, color: THREE.ColorRepresentation): void {
    this.accent.color.set(color);
    this.sign.color.set(color);
    this.sign.emissive.set(color);
    this.parts.tower.visible = look.tower;
    this.parts.builder.visible = look.builder;
    this.parts.stores.visible = look.stores;
    this.parts.site.visible = look.site !== null;
    // İskele gün gün yükseliyor; kule varken onu sarmasın diye alçak kalıyor.
    this.parts.site.scale.y = (0.3 + 0.7 * (look.site ?? 0)) * (look.tower ? 0.5 : 1);
    this.flagHeight = look.tower ? TOWER_HEIGHT : 0;
  }
}
