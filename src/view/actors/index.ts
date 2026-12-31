// Sprites of Heroes, Dinos and Guests
import { normalMap, texture, uniform } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { blinks, draw, HERO_ANIMS, HERO_FRAME, heroPoseAt, HEROES, placeHero, SPRITE_RES, UNITS, WEAPONS, type AnimName, type Weapon } from '../../draw/index.ts';
import type { HeroId, ReadonlyState } from '../../game/index.ts';
import { pixelTexture, TO_CAMERA, TO_SUN } from '../stage/index.ts';

const FPS = 12;
const WEAPON: Record<HeroId, Weapon> = { borr: WEAPONS.club, ulf: WEAPONS.bow, tikk: WEAPONS.hammer, orm: WEAPONS.staff };
type Walker = NonNullable<ReadonlyState['world']['walkers'][HeroId]>;

interface Picture {
  color: THREE.DataTexture;
  normal: THREE.DataTexture;
}
// shortcut: each picture is drawn when it is first needed, on the main thread. Move this to a worker when a scene with more characters stops for a moment.
const pictures = new Map<string, Picture>();
function pictureOf(id: HeroId, name: AnimName, frame: number, yaw: number, blink: boolean): Picture {
  const key = [id, name, frame, yaw, blink].join();
  let p = pictures.get(key);
  if (!p) {
    const [hero, weapon, anim] = [HEROES[id], WEAPON[id], HERO_ANIMS[name]];
    const pose = heroPoseAt(anim, weapon.hold, frame / Math.round(anim.dur * FPS));
    const { w, h, color, normal } = draw(placeHero(hero, weapon, yaw, pose, { expr: 'calm', blink }).items, hero.ramps, SPRITE_RES, HERO_FRAME);
    pictures.set(key, (p = { color: pixelTexture(fromBottom(color, w, h), w, h, true), normal: pixelTexture(fromBottom(normal, w, h), w, h, false) }));
  }
  return p;
}
const fromBottom = (d: Uint8ClampedArray, w: number, h: number) => {
  const out = new Uint8Array(d.length);
  for (let y = 0; y < h; y++) out.set(d.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  return out;
};

const { x0, y0, w, h } = HERO_FRAME;
const plane = new THREE.PlaneGeometry(w / UNITS, h / UNITS).translate((w / 2 - x0) / UNITS, (h / 2 - y0) / UNITS, 0); // the feet are at 0

function createSprite(id: HeroId, first: Picture) {
  const [color, normal] = [texture(first.color), texture(first.normal)];
  const flat = { colorNode: color, alphaTest: 0.5, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide };
  const sprite = new THREE.Mesh(plane, Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { normalNode: normalMap(normal, uniform(new THREE.Vector2(0.45, 0.45))) }));
  sprite.rotation.copy(TO_CAMERA);
  // A flat sprite has a thin shadow. So a second, invisible plane faces the sun and gives the shadow.
  const shadow = new THREE.Mesh(plane, Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { colorWrite: false, depthWrite: false }));
  shadow.rotation.copy(TO_SUN);
  shadow.castShadow = true;
  const group = new THREE.Group();
  group.name = id;
  group.add(sprite, shadow);
  return { group, show: (p: Picture) => ([color.value, normal.value] = [p.color, p.normal]) };
}

/** Shows the walkers of the world in the scene. */
export function createActors(scene: THREE.Scene) {
  const sprites = new Map<string, ReturnType<typeof createSprite>>();
  return {
    update(walkers: ReadonlyState['world']['walkers'], seconds: number) {
      for (const [i, [name, w]] of (Object.entries(walkers) as [HeroId, Walker][]).entries()) {
        const anim: AnimName = w.walk.x || w.walk.z ? 'walk' : 'idle';
        const frames = Math.round(HERO_ANIMS[anim].dur * FPS);
        const yaw = ((Math.round(w.heading / 45) + 8) % 8) * 45; // the 8 drawn directions
        const p = pictureOf(name, anim, Math.floor(seconds * FPS) % frames, yaw, blinks(seconds, i));
        let s = sprites.get(name);
        if (!s) {
          sprites.set(name, (s = createSprite(name, p)));
          scene.add(s.group);
        }
        s.show(p);
        s.group.position.set(w.x, 0.05, w.z);
      }
    },
  };
}
