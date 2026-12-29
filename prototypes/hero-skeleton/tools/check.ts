// PROTOTYPE - throwaway. Draws every Hero, weapon, view and animation, and fails if a sprite touches the frame edge.
import { BUILDS, heroes, WEAPONS, type BuildKey } from '../src/heroes.ts';
import { animFor, place, type AnimName } from '../src/anims.ts';
import { raster, type View } from '../src/rig.ts';

const bad = new Set<string>();
let n = 0;
// One build per run, so that three runs can go side by side.
const build = (process.argv[2] ?? 'strong') as BuildKey;
if (!(build in BUILDS)) throw new Error('unknown build ' + build);
for (const hero of heroes(build))
  for (const weapon of WEAPONS)
    for (const view of ['front', 'back'] as View[])
      for (const name of ['idle', 'walk', 'attack'] as AnimName[]) {
        const anim = animFor(name, weapon.hold);
        const steps = Math.round(anim.dur * 12);
        for (let i = 0; i < steps; i++) {
          const { w, h, color } = raster(place(hero, weapon, view, anim, i / steps, false), hero.ramps, 48);
          n++;
          for (let j = 0; j < w * h; j++) {
            const x = j % w;
            const y = (j / w) | 0;
            if (color[j * 4 + 3] && (x === 0 || y === 0 || x === w - 1 || y === h - 1)) bad.add([hero.id, weapon.id, view, name, (i / steps).toFixed(2)].join(':'));
          }
        }
      }
console.log(`${build}: ${n} frames, ${bad.size} cut off`, [...bad].join(' '));
process.exit(bad.size ? 1 : 0);
