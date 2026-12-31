// Places, positions, walking, followers, paths, view cones. All distances are in meters.
import { STEP, type HeroId } from '../core/index.ts';

const SPEED = 2.4; // meters per second
const EDGE = 0.4; // meters that a Hero keeps to the edge of the place

export interface Walker {
  x: number; // to the right of the middle of the place
  z: number; // to the camera
  heading: number; // degrees: 0 = to the right, 90 = to the camera
  walk: { x: number; z: number }; // direction, with a length of 0 to 1
}
export interface World {
  place: { width: number; depth: number };
  walkers: Partial<Record<HeroId, Walker>>;
}

export const standAt = (x: number, z: number, heading = 90): Walker => ({ x, z, heading, walk: { x: 0, z: 0 } });

export function walk(walker: Walker, x: number, z: number) {
  const length = Math.max(1, Math.hypot(x, z));
  walker.walk = { x: x / length || 0, z: z / length || 0 }; // `|| 0`: saved numbers cannot hold NaN or -0
  if (walker.walk.x || walker.walk.z) walker.heading = (Math.atan2(walker.walk.z, walker.walk.x) * 180) / Math.PI || 0;
}

export function stepWorld(world: World) {
  const inside = (v: number, size: number) => Math.min(size / 2 - EDGE, Math.max(EDGE - size / 2, v));
  for (const w of Object.values(world.walkers)) {
    w.x = inside(w.x + w.walk.x * SPEED * STEP, world.place.width);
    w.z = inside(w.z + w.walk.z * SPEED * STEP, world.place.depth);
  }
}
