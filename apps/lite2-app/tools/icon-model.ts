/** Simgedeki fırın: oyundaki binanın kendisi, saydam zeminde. `make-icons.mjs` tarayıcıda çiziyor. */
import { AmbientLight, DirectionalLight, HemisphereLight, NeutralToneMapping, OrthographicCamera, PCFShadowMap, Scene, WebGLRenderer } from 'three';
import { building } from '../../lite2-web/src/scene/buildings';

/** Binanın çevresinde kalan pay: 1, kareye tam sığan bina. */
const ROOM = 1.05;

function draw(px: number): string {
  const canvas = Object.assign(document.createElement('canvas'), { width: px, height: px });
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(px, px, false);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const sun = new DirectionalLight('#fff1d8', 2.9);
  sun.position.set(-2.4, 6, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2 });
  scene.add(new HemisphereLight('#f2f8ff', '#e0cfa8', 2), sun, new AmbientLight('#ffffff', 0.12), building('bakery', 3));
  const half = 0.72 * ROOM;
  const eye = new OrthographicCamera(-half, half, half, -half, -10, 20);
  eye.position.set(3.4, 4.6, 7);
  eye.lookAt(0, 0.4, 0);
  renderer.render(scene, eye);
  return canvas.toDataURL('image/png');
}
Object.assign(window, { draw });
