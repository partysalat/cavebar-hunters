// Scenery of the Cavebar, Wilds and Lair
import * as THREE from 'three/webgpu';
import { hash } from '../../draw/index.ts';
import type { ReadonlyState } from '../../game/index.ts';
import { pixelTexture } from '../stage/index.ts';

const PIXELS = 12; // of the ground, in one meter
const AROUND = 5; // meters of ground around the area where a Hero can walk
const EARTH = [[92, 70, 48], [104, 80, 54], [82, 62, 44], [96, 84, 50]]; // red, green, blue

/** A simple clearing: earth and some rocks around it */
export function createPlace({ width, depth }: ReadonlyState['world']['place']): THREE.Group {
  const place = new THREE.Group();
  const [wide, deep] = [width + 2 * AROUND, depth + 2 * AROUND];
  const [w, h] = [wide * PIXELS, deep * PIXELS].map(Math.round);
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const patch = hash(x >> 3, y >> 2); // large spots, and single pixels in between
      data.set([...EARTH[Math.floor((hash(x, y) > 0.8 ? hash(y, x) : patch * 0.6) * EARTH.length)], 255], (y * w + x) * 4);
    }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2), new THREE.MeshLambertNodeMaterial({ map: pixelTexture(data, w, h, true) }));
  ground.receiveShadow = true;
  place.add(ground);

  const stone = new THREE.MeshLambertNodeMaterial({ color: '#7d766e', flatShading: true });
  for (let i = 0; i < 14; i++) {
    const [angle, size] = [(i / 14) * 2 * Math.PI, 0.5 + hash(i, 1) * 0.7];
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size), stone);
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    const edge = 2 * Math.max(Math.abs(x), Math.abs(z));
    // A sprite leans back to the camera, so a rock close behind a Hero would cut through the picture
    const away = 2 * (2 + size);
    rock.position.set((x / edge) * (width + away), size * 0.3, (z / edge) * (depth + away));
    rock.rotation.set(hash(i, 2) * 6, hash(i, 3) * 6, 0);
    rock.castShadow = rock.receiveShadow = true;
    place.add(rock);
  }
  return place;
}
