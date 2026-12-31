// What a content folder gives for the drawing of one Dino.
import type { Bone, Placed, Ramps, Shape, V } from '../shapes.ts';
import type { DinoAttack } from '../motion/attacks.ts';
import type { Ribbon } from './shapes.ts';
import type { Bones3, Pose, Skeleton, V3 } from './skeleton.ts';

export type Body = 'two' | 'four'; // legs

export interface DinoLook {
  body: Body;
  scale: number;
  tempo: number; // of idle and walk. Larger = slower
  dust: number; // size of its dust and hits, 1 = a Hero
  skeleton: Skeleton;
  ramps: Ramps;
  spine: [bone: string, up: number, down: number][]; // from the tail tip to the head: the width of the body above and below each bone
  legs: [thigh: number, knee: number, ankle: number, foot: number]; // widths, and the size of the foot
  arms?: Arms;
  feathered?: boolean; // feathers, without muscle lines
  stripesLow: number; // how far the stripes go down the side: 1 = the back, 0 = the middle
  head: Head;
  headEnd: HeadEnd;
  extras?: (d: DinoDrawing) => void; // what makes this Dino special
  attacks: Record<string, DinoAttack>;
}
interface Arms {
  r: number;
  hand: (d: DinoDrawing, arm: string, side: 1 | -1) => V; // side: 1 = right
  extras?: (d: DinoDrawing, arm: string, side: 1 | -1, z: number) => void;
}
/** Drawn once, looking to the right. The jaw turns on its own. */
interface Head {
  skull: (front: boolean) => Shape[];
  jaw: Shape[];
  under: Shape[]; // between skull and jaw
  jawAt: V;
}
/** From the front and from the back. Three layers: skull, snout and jaw sit at their own depth. */
interface HeadEnd {
  at: [skull: V, snout: V, jaw: V]; // in profile: forward, up
  skull: Shape[];
  snout: Shape[];
  jaw: Shape[];
  back: Shape[];
}

/** One picture of a Dino, while it is drawn. All positions are in the picture, as if the Dino looks to the right. */
export interface DinoDrawing {
  add: (z: number, shapes: Shape[], bone?: Bone) => void; // larger z = in front
  at: (bone: string, v?: V3) => V;
  top: (u: number, v?: number) => V; // the highest point of the back. u = 0..1 from the tail tip to the head
  w: (n: number) => number; // a length at the size of this Dino
  scale: number;
  body: Ribbon;
  bones: Bones3;
  pose: Pose;
  t: number; // 0..1 of the animation
  end: boolean; // seen from the front or from the back
  toCam: boolean; // it looks to the camera
  front: boolean; // the front drawing, not the back
  cos: number; // 1 = to the right, -1 = to the left
}
/** Something between the jaws. `at` = its place on the bone of the head. `draw` gets this place in the picture. */
export interface Grip {
  at: V3;
  draw: (spot: V) => Placed[];
}
