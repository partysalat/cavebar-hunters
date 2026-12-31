// PROTOTYPE - throwaway (JK-25). Checks the rules of the new attacks. Fails if one is broken.
// node tools/motioncheck.ts <club|bite> <A|B|C>: run the six parts side by side.
import { dinos } from '../src/dinos.ts';
import { drawMotion, clipOf, reactOf, type React } from '../src/motiondraw.ts';
import { dinoClip, dinoLeap, FEEL, releaseOf, thrownClip, type Clip, type Feel, type Subject, type Version } from '../src/motion.ts';

const [subject, version] = process.argv.slice(2) as [Subject, Version];
let bad = 0;
const ok = (yes: boolean, what: string) => {
  if (!yes) bad++, console.log('FAILED:', subject, version, what);
};
// The jump of the target: it is in the air when the attack passes, and it stands on the ground at both ends.
const leapRules = (c: Clip, feel: Feel, who: string) => {
  rules(c, { ...feel, hits: false }, who);
  const [first, last] = [c.drawings[0], c.drawings[c.drawings.length - 1]];
  ok(first.rise === 0 && first.move === 0 && last.rise === 0, `${who}: starts and ends on the ground`);
  ok(c.drawings.find((d) => d.phase === 'hit')!.rise > 40, `${who}: is in the air when the attack passes`);
  ok(c.drawings.every((d) => d.rise >= 0) && Math.abs(last.move) > 40, `${who}: goes up, and lands in another place`);
  ok(c.events.length === 2 && c.drawings[c.events[1].i].rise === 0, `${who}: dust at the start and at the landing`);
};
// The cinema: the club reaches the target exactly at the hit, and the target lands on the ground and on its feet.
const cinemaRules = (feel: Feel, who: string) => {
  const c = clipOf('club', feel, true);
  rules(c, feel, who);
  const hit = c.drawings.find((d) => d.phase === 'hit')!;
  ok(hit.move === 0 && hit.rise === 0 && c.drawings[0].move < -100, `${who}: runs in, and stands in the right place at the hit`);
  ok(Math.max(...c.drawings.map((d) => d.rise)) > 40, `${who}: jumps`);
  for (const far of [false, true])
    for (const d of dinos('chibi', 2.7).filter((x) => x.body === 'two')) {
      const t = thrownClip(d, far, feel);
      const last = t.drawings[t.drawings.length - 1];
      rules(t, feel, `${who} ${d.id} ${far}`);
      ok(last.rise === 0 && last.move < -40 && (last.dino!.flip ?? 0) % 360 === 0, `${who} ${d.id} ${far}: lands on its feet, further away`);
      ok(t.drawings.filter((x) => x.phase !== 'recover').every((x) => x.move === 0), `${who} ${d.id} ${far}: does not move before the hit`);
    }
};
// The bite: nothing tells the result before the hit. On a natural 20 the target is in exactly one picture at each moment.
const biteRules = (feel: Feel, who: string) => {
  const [near, far] = [clipOf('bite', feel, true), clipOf('bite', feel, true, true)];
  rules(near, feel, who);
  rules(far, feel, `${who} far`);
  const before = (c: Clip) => JSON.stringify(c.drawings.filter((d) => d.at < c.hit - 1e-6).map((d) => [d.at, d.move, d.dino]));
  ok(before(near) === before(far), `${who}: up to the hit, the bite and the throw are the same`);
  ok(near.drawings[0].move < -100 && near.drawings.find((d) => d.phase === 'hit')!.move === 0, `${who}: runs in, and stands in the right place at the hit`);
  const [stagger, flung] = [reactOf('bite', feel, 'shove'), reactOf('bite', feel, 'tumble')];
  rules(stagger, feel, `${who} stagger`);
  rules(flung, feel, `${who} flung`);
  const held = (c: Clip) => c.drawings.filter((d) => d.held).map((d) => (d.at - c.hit).toFixed(3)).join();
  ok(held(far) !== '' && held(far) === held(flung) && !near.drawings.some((d) => d.held), `${who}: the jaws let go when the flight starts`);
  const [go, last] = [flung.drawings.find((d) => d.at >= releaseOf(far, feel) - far.hit + flung.hit - 1e-6)!, flung.drawings[flung.drawings.length - 1]];
  ok(go.rise > 100 && last.rise === 0 && last.move < go.move - 150, `${who}: flies from the height of the jaws, and lands far away`);
  ok(stagger.drawings[stagger.drawings.length - 1].move < -40 && !stagger.drawings.some((d) => d.held), `${who}: a normal hit pushes the target back`);
};
const rules = (c: Clip, feel: Feel, who: string) => {
  const hit = c.drawings.find((d) => d.phase === 'hit');
  ok(!!hit && Math.abs(hit.at - c.hit) < 1e-6, `${who}: the hit pose is drawn at the time of the hit`);
  ok(c.drawings.every((d, i) => !i || d.at > c.drawings[i - 1].at) && c.drawings[c.drawings.length - 1].at < c.dur, `${who}: drawings are in order`);
  ok(c.drawings.filter((d) => d.phase === 'hold').length >= (feel.hits ? feel.hold : 0) && (feel.hits || !c.drawings.some((d) => d.phase === 'hold')), `${who}: a hit holds, a miss does not`);
  ok(Object.values(c.drawings).every((d) => Object.values(d.dino ?? {}).concat(Object.values(d.hero?.pose ?? {}).flat() as number[]).every(Number.isFinite)), `${who}: every number is finite`);
};
for (const rate of ['12', 'strike', '24', 'slow'] as const)
  for (const hits of [true, false])
    for (const overlap of [0, 1, 2.2]) {
      const feel: Feel = { ...FEEL[version], rate, hits, overlap };
      rules(clipOf(subject, feel), feel, `${rate} ${hits} ${overlap}`);
      leapRules(reactOf(subject, feel, 'leap'), feel, `jump ${rate} ${overlap}`);
      if (subject === 'club' && hits) cinemaRules(feel, `cinema ${rate} ${overlap}`);
      if (subject === 'bite' && hits) biteRules(feel, `scene ${rate} ${overlap}`);
      if (subject === 'club') for (const d of dinos('chibi', 2.7).filter((x) => x.body === 'two')) leapRules(dinoLeap(d, feel), feel, `jump ${d.id}`);
      if (subject === 'bite')
        for (const d of dinos('chibi', 2.7).filter((x) => x.attack === 'bite')) rules(dinoClip(d, feel), feel, d.id);
    }
let drawn = 0;
const feel: Feel = { ...FEEL[version], hits: true, overlap: 2.2, stretch: 2 }; // the widest pictures
const ALL = [0, 45, 90, 135, 180, 225, 270, 315];
type Part = { cinema?: true; far?: true; react?: React };
const parts: [Part, number[]][] = [[{}, subject === 'club' ? ALL : [0, 45]], [{ react: 'leap' }, ALL]];
if (subject === 'club') parts.push([{ cinema: true }, ALL]);
else parts.push([{ cinema: true }, [0, 45, 90]], [{ cinema: true, far: true }, [0, 45, 90, 225]]);
parts.push([{ react: 'shove' }, ALL], [{ react: 'tumble' }, ALL]);
for (const [part, yaws] of parts)
  for (const yaw of yaws)
    (part.react ? reactOf(subject, feel, part.react) : clipOf(subject, feel, part.cinema, part.far)).drawings.forEach((_, i) => {
      const { w, h, color } = drawMotion({ subject, feel, yaw, res: 96, i, ...part });
      const solid = (x: number, y: number) => color[(y * w + x) * 4 + 3] > 0;
      let cut = false;
      for (let x = 0; x < w; x++) cut ||= solid(x, 1) || solid(x, h - 2);
      for (let y = 0; y < h; y++) cut ||= solid(1, y) || solid(w - 2, y);
      drawn++;
      ok(!cut, `cut off: ${JSON.stringify(part)} drawing ${i}, direction ${yaw}`);
    });
console.log(`${subject} ${version}: ${bad ? bad + ' problems' : 'ok'}, ${drawn} pictures`);
process.exit(bad ? 1 : 0);
