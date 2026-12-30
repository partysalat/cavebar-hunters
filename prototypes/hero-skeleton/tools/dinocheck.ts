// PROTOTYPE - throwaway. Draws every Dino, animation frame and direction. Fails if a sprite touches the frame edge.
// FLAT=1 checks the 2D drawings of the Dinos, FLAT=8 the ones with 8 directions. With FLAT=8, [dino] can be a Hero.
// node tools/dinocheck.ts [look] [dino] [animation]: run the parts side by side, because the full run is slow.
import { dinos, type Look } from '../src/dinos.ts';
import { heroes3d, WEAPONS3 } from '../src/heroes3d.ts';
import { dinoFrame2, drawDino2 } from '../src/dinos2d.ts';
import { animFor } from '../src/anims.ts';
import { heroes, WEAPONS } from '../src/heroes.ts';
import { guests, NONE } from '../src/guests.ts';
import { FRAME8, placeTurned } from '../src/heroes8.ts';
import { raster } from '../src/rig.ts';
import { anim3, dinoFrame, drawDino, steps, type DinoAnim } from '../src/dinoanims.ts';

const flat = !!process.env.FLAT;
const turned = process.env.FLAT === '8';
let bad = 0;
let drawn = 0;
for (const look of (process.argv[2] ? [process.argv[2]] : ['chibi', 'natural']) as Look[])
  for (const d of [...dinos(look, 2.7), ...WEAPONS3.flatMap((w) => heroes3d({ borr: w.id, ulf: w.id, tikk: w.id, orm: w.id }))].filter((x) => !process.argv[3] || x.id === process.argv[3])) {
    if (flat && d.body === 'hero') continue;
    const fr = flat ? dinoFrame2(d, turned) : dinoFrame(d);
    let n = 0;
    let [bytes, small] = [0, 0];
    let [top, wide] = [0, 0];
    const t0 = performance.now();
    for (const name of (process.argv[4] ? [process.argv[4]] : ['idle', 'walk', 'attack']) as DinoAnim[]) {
      const s = steps(anim3(d, name));
      for (let i = 0; i < s; i++)
        for (const yaw of d.body === 'hero' ? [0, 45, 90, 135, 180, 225, 270, 315] : turned ? [0, 45, 90, 135, 180, 225, 270, 315] : flat ? [45, 315] : [0, 45, 90, 270, 315]) {
          const { w, h, color } = flat ? drawDino2(d, fr, name, i / s, yaw, 96, turned) : drawDino(d, fr, name, i / s, yaw, 96);
          n++;
          drawn++;
          bytes += w * h * 8;
          let cut = false;
          let [x0, x1, y0, y1] = [w, 0, h, 0];
          for (let j = 0; j < w * h; j++) {
            if (!color[j * 4 + 3]) continue;
            const [x, y] = [j % w, (j / w) | 0];
            [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
            if (x === 0 || y === 0 || x === w - 1 || y === h - 1) cut = true;
          }
          if (name === 'idle' && i === 0 && yaw === (flat ? 45 : 0)) [wide, top] = [x1 - x0 + 1, y1 - y0 + 1];
          small += (x1 - x0 + 1) * (y1 - y0 + 1) * 3; // cropped, 1 byte palette index + 2 bytes normal
          if (cut) bad++;
        }
    }
    const ms = performance.now() - t0;
    console.log(`${look} ${d.id} (${d.attack}): ${wide}x${top} px ${flat ? 'in front view' : 'in side view'}, frame ${Math.round(fr.w * 0.96)}x${Math.round(fr.h * 0.96)}, ${n} frames for ${flat && !turned ? '2 views' : '8 directions'}, ${(ms / n).toFixed(0)} ms each, ${(ms / 1000).toFixed(1)} s, ${(bytes / 1e6).toFixed(0)} MB as RGBA, ${(small / 1e6).toFixed(0)} MB cropped and indexed`);
  }
if (turned)
  for (const h of [...heroes('strong'), ...guests()].filter((x) => !process.argv[3] || x.id === process.argv[3]))
    for (const weapon of heroes('strong').some((x) => x.id === h.id) ? WEAPONS : [NONE])
      for (const name of (process.argv[4] ? [process.argv[4]] : ['idle', 'walk', 'attack']) as DinoAnim[]) {
        const an = animFor(name, weapon.hold);
        const s = Math.round(an.dur * 12);
        for (let i = 0; i < s; i++)
          for (let yaw = 0; yaw < 360; yaw += 45) {
            const { w, h: hh, color } = raster(placeTurned(h, weapon, yaw, an, i / s), h.ramps, 96, FRAME8);
            const solid = (x: number, y: number) => color[(y * w + x) * 4 + 3] > 0;
            let cut = false;
            for (let x = 0; x < w; x++) cut ||= solid(x, 0) || solid(x, hh - 1);
            for (let y = 0; y < hh; y++) cut ||= solid(0, y) || solid(w - 1, y);
            drawn++;
            if (cut) bad++, console.log('cut off:', h.id, weapon.id, name, i, yaw);
          }
      }
if (!drawn) throw new Error('nothing to check');
console.log(bad ? `${bad} frames cut off` : 'no frame cut off');
process.exit(bad ? 1 : 0);
