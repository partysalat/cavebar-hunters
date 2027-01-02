// Renderer, camera, light, post-processing
import * as THREE from 'three/webgpu';
import { LOOK, SPRITE_PIXELS } from '../../draw/index.ts';

const FOV = 15;
const HEIGHT = 7.5; // meters that the camera shows from top to bottom, about
const SUN = new THREE.Vector3(-6, 11, 7);
/** Turns a flat picture to the camera, or to the sun for its shadow */
export const TO_CAMERA = new THREE.Euler(-THREE.MathUtils.degToRad(LOOK), 0, 0);
export const TO_SUN = new THREE.Euler(0, Math.atan2(SUN.x, SUN.z), 0);

export interface Stage {
  scene: THREE.Scene;
  render(focus: { x: number; z: number }): void;
}

export async function createStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  await renderer.init().catch((error) => {
    if (canvas.getContext('webgl2')) throw error;
    throw new Error('This browser has no WebGPU and no WebGL2, so it cannot show the game. Try a different browser, or turn on hardware acceleration.', { cause: error });
  });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050407');
  scene.add(new THREE.HemisphereLight('#dfe4f4', '#a08c78', 2.7));
  const sun = new THREE.DirectionalLight('#ffe6c4', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 200);
  camera.rotation.copy(TO_CAMERA);
  let distance = 0;
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    // One pixel of a sprite is a whole number of pixels on the screen
    const height = renderer.domElement.height / SPRITE_PIXELS;
    distance = height / Math.max(1, Math.round(height / HEIGHT)) / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
  };
  addEventListener('resize', resize);
  resize();

  return {
    scene,
    render({ x, z }) {
      const pitch = THREE.MathUtils.degToRad(LOOK);
      camera.position.set(x, 1 + Math.sin(pitch) * distance, z + Math.cos(pitch) * distance); // looks at the middle of a Hero
      sun.target.position.set(x, 0, z);
      sun.position.copy(SUN).add(sun.target.position);
      renderer.render(scene, camera);
    },
  };
}

/** A texture with hard pixels. The rows of `data` start at the bottom. */
export function pixelTexture(data: Uint8Array, width: number, height: number, colors: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(data, width, height);
  if (colors) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
