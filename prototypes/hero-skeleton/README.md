# PROTOTYPE - throwaway: Hero skeleton (JK-20)

This prototype answers one question. Can the Heroes share one skeleton, show any weapon, and still look like good pixel art?

It is not production code. Do not build on it. Keep only the decisions.

## Result

- Variant A, at 96 px, with the sprite facing the camera. One sprite pixel is 2x2 screen pixels at 1080p.
- Build "Strong", the same for all four Heroes.
- Front and back are drawn. Left and right are mirrored.
- One attack per hold (one hand, two hands, bow). A weapon needs no new body art.

The ticket JK-20 has the full decision.

## Run

```sh
npm install
npm run dev
```

## Variants (`?variant=`)

- **A "Re-drawn rig" (chosen, at 96 px)**: the rig moves the shapes. Each frame is then drawn new on the pixel grid, at 12 frames per second.
- **B "Smooth puppet"**: each body part is drawn once. The part then moves and rotates as an image, at the full frame rate.
- **C "Key poses"**: the same as A, but only the key poses exist. There are no frames in between.

The panel changes the animation, view, build (how muscular the Heroes are), Hero height in pixels, camera, sprite lean and weapon of each Hero. All values are in the URL.

## What is in it

- `src/rig.ts`: the skeleton, two-bone IK, and the rasterizer. It turns vector shapes into shaded, outlined pixels at any resolution. It does not import three.js.
- `src/heroes.ts`: Borr, Ulf, Tikk, Orm and five weapons as data. A weapon does not know which Hero holds it.
- `src/anims.ts`: idle, walk and one attack per hold (one hand, two hands, bow) as key poses.
- `src/sprite.ts`: the three variants.
- `src/main.ts`: the scene, in the look from the diorama prototype (JK-5).
- `tools/check.ts <build>`: draws every Hero, weapon, view and animation. It fails if a sprite touches the frame edge.
- `tools/sheet.ts`: writes a PNG contact sheet without a browser.

# PROTOTYPE - throwaway: Dino skeletons (JK-21)

This prototype answers one question. Which skeletons do the Dinos and the Boss Dino need, and how do they look and move?

## Result

- Flat 2D drawings on 3D joints, in 8 directions, for the Dinos and the Heroes. Nothing is mirrored.
- Two skeletons: two-legged and four-legged. The Boss Dino is a larger two-legged Dino, at 2.7x.
- Chibi proportions. A big attack shows a flash and a ground area as the warning.
- A hand with a weapon is a fist on the shaft. It turns with the weapon.

The ticket JK-21 has the full decision.

## Run

Run `npm run dev` and open `/dinos.html?cast=flat&views=8`.

A browser without WebGPU and WebGL2 shows a simple 2D view. On a phone, use the buttons, and hold a finger on the scene to walk.

## Variants (`?variant=`)

- **A "8 directions"**: the sprite turns in steps of 45 degrees.
- **B "4 diagonals, like the Heroes"**: front and back, left and right.
- **C "Side view only"**: left and right.

In the 2D scene, the arrows change how the drawings turn:

- **4 directions**: front and back. The left side is a mirror image.
- **8 directions (chosen)**: the same drawings on 3D joints. Nothing is mirrored, so a weapon stays in the same hand.
- **2 directions**: front only.

All variants use the same data. The view cone always shows the true direction.

The panel changes the animation, attack warning, Boss Dino size and proportions. Press F for one big attack. Press Space to Dodge. Press C for the next scene: 3D, everything in 2D, and the 2D Heroes next to the 3D Heroes. Press X to change the weapon of a Hero.

## What is in it

- `src/dinorig.ts`: a 3D skeleton as data, leg IK, projection and the pixel drawing. It does not import three.js.
- `src/dinos.ts`: the two skeletons and the four Dinos.
- `src/dinoanims.ts`: the key poses. Each skeleton has one idle and one walk. There are three big attacks.
- `src/heroes3d.ts`: the four Heroes and four weapons on one 3D skeleton (JK-24).
- `src/dinos2d.ts`: the four Dinos as flat drawings, with the same key poses.
- `src/heroes8.ts`: the 2D Hero drawings on 3D joints, for 8 directions.
- `src/dinoworker.ts`: draws the frames in web workers.
- `src/dinosmain.ts`: the scene.
- `tools/dinocheck.ts [look] [dino] [animation]`: draws each frame and fails if one is cut off. Set `FLAT=1` for the 2D Dinos. Set `FLAT=8` for the 2D Dinos and Heroes with 8 directions.
- `tools/dinosheet.ts`: writes a PNG contact sheet without a browser.

# PROTOTYPE - throwaway: Heroes in 8 directions, and Guests (JK-24)

This prototype answers two questions. How does a head look in the exact side view? Can Guests use the Hero skeleton?

## Result

- The Heroes use flat 2D drawings on 3D joints, in 8 directions. Nothing is mirrored.
- In the exact side view, the head turns 35 degrees to the camera. It needs no side drawing.
- Guests use the Hero skeleton with their own hair, clothes, build and height.

The ticket JK-24 has the full decision.

## Run

Run `npm run dev` and open `/dinos.html?cast=guests`. Press Q or E to change the head in the side view. Press T to turn all characters.

## Side view heads (`?face=`)

- **`cheat` "Turned to camera" (chosen)**: the body shows the side, and the head turns 35 degrees to the camera.
- **`side` "Own drawing"**: each character has a separate side drawing of the head.
- **`wrap` "Before"**: the front drawing bends around the head. The eye is on the edge.

## What is in it

- `src/guests.ts`: three Guests (woman with braids, big bald man, child) and the rejected side drawings.
- `src/heroes8.ts`: `Face` selects the head in the side view.
- `src/heroes.ts`: `BUILDS` has the builds of the Guests. `height` changes the size, but not the pixel size.
- `tools/dinocheck.ts chibi <id>` with `FLAT=8` also checks the Guests (`braid`, `innkeep`, `child`).
- `tools/dinosheet.ts`: set `FACE` to select the head and `CROP=48` for narrow pictures.

# PROTOTYPE - throwaway: Hero faces (JK-22)

This prototype answers one question. How do the faces move when a character attacks or speaks?

## Result

- Style C: the eyes and mouth keep their size. The head tilts, and the beard moves with the jaw.
- Eight expressions: calm, happy, fierce, shout, hurt, surprised, worried and knocked out.
- In speech, the mouth uses five shapes that follow the text. Characters blink.
- The face is a separate layer on the body animation. Heroes, Guests and other NPCs use the same expressions.
- A weapon can cover the mouth in the exact side view. This needs no special rule.

The ticket JK-22 has the full decision.

## Run

Run `npm run dev` and open one of these pages:

- `/dinos.html?cast=sheet`: the four Heroes with all eight expressions, at the game camera distance.
- `/dinos.html?cast=faces&talk=shapes`: Heroes and Guests. Press Tab to change the speaker, F to attack, and Z for the close-up.

## Face styles (`?style=`)

- **A "Same size as now"**: only the brows, eyes and mouth change.
- **B "Big eyes and mouth"**: the same, with larger eyes, brows and mouth.
- **C "Same size, head and beard act" (chosen)**: the size of A. The head and the beard also move.
- **D "Big, head and beard act"**: B and C together.

Press M to compare the mouth shapes with a simple open and close loop. Press B to turn blinking on or off.

## What is in it

- `src/faces.ts`: the expressions as data, the mouth shapes, the speech and the blinking.
- `src/heroes8.ts`: `drawWithFace` draws only the head again and puts it on the finished body frame.
- `src/anims.ts`: a key pose can have a `face`. The three attacks use it for the shout.
- `tools/facecheck.ts [character]`: fails if the head on the body frame differs from a full drawing.
- `tools/facesheet.ts`: writes a PNG sheet of all expressions without a browser.

# PROTOTYPE - throwaway: Speech display (JK-23)

This prototype answers one question. How does the game show speech?

## Result

- Form A: a bubble over the speaker, for dialogue, for lines on the way and for shouts.
- A shout has its own spiky bubble. It stays for about one second and needs no press.
- The camera moves closer in dialogue. It does not move closer on the way or in an Encounter.
- The text uses the pixel font at 3 screen pixels per text pixel at 1080p. The letters appear one by one.
- The bubble shows the name of the speaker.
- Dialogue waits for the player. Lines on the way continue without a press.
- The answers appear in a second bubble, over the Hero who answers.

The ticket JK-23 has the full decision.

## Run

Run `npm run dev` and open `/dinos.html?cast=speech`.

- Press Space to show all letters, and again to continue. Press Esc to skip.
- Press the up and down arrows to select an answer. A gamepad and a mouse also work.
- Press 1, 2, 3 or 4 for the situation: dialogue, on the way, Encounter, or screen edge.
- Press H to hide the panels.

## Forms (`?form=`)

- **A "Bubble over the speaker" (chosen)**: the player looks at the character who speaks.
- **B "Text box"**: the most room for text. A mark shows who speaks.
- **C "Text box with portrait"**: the portrait is the same drawing at two times the resolution.

Press Q or E to change the form. Press X, Z, L, N, P or G to compare the shout, camera, letters, name, font and text size.

## What is in it

- `src/talk.ts`: the texts, the pixel font, the line breaks, the control and the three forms. It does not import three.js.
- `src/dinosmain.ts`: the scene, the camera, the gamepad and the portrait.
- `tools/talkcheck.ts`: fails if a text loses words, a dialogue does not end, or an answer gives the wrong reply.

# PROTOTYPE - throwaway: Attack animations (JK-25)

This prototype answers one question. How do the attacks get weight and life?

## Result

- The motion of version B "Cartoon": strong poses, late soft parts, and clear stretch and squash.
- The attack roll decides. A Dodge needs no press. The target jumps clear when the attack misses.
- The attacker runs to the target. All results look the same until the die stops.
- The camera moves only on a natural 20 and on a close miss.
- On a natural 20, the Boss Dino takes the Hero in its mouth and throws the Hero.

The ticket JK-25 has the full decision, the rules and the starting values. The ticket JK-30 applies them to the other attacks.

## Run

Run `npm run dev` and open `/dinos.html?cast=motion`. Add `&subject=bite` for the bite of the Boss Dino.

On a phone, use the buttons. **Force** sets the result, and **Attack** changes the attack. On a keyboard:

- Press Tab to change the attack, and M to change the result.
- Press V to turn the scene off or on. Without it, the page shows the old and the new attack.
- Press 1, 2 or 3 for the speed. Press P to stop, and the left and right arrows to step.
- Press R to turn the direction. Press F to start again.
- Press H to show the panels.

Add `&at=<seconds>` to open the page at one moment, for example `&hits=crit&at=2.1`.

## Versions (`?version=`)

- **A "Weight"**: a longer start and recovery, without stretch.
- **B "Cartoon" (chosen)**: poses 35% stronger, with stretch and squash.
- **C "Few strong poses"**: no frames between the poses, and a long hold at the hit.

Press Q or E to change the version. Press T, O, X, L, N or B to compare the frames between, soft parts, stretch, hold, frame rate and effects.

## What is in it

- `src/motion.ts`: the attacks and reactions as data, the timing and the springs. It does not import three.js.
- `src/motiondraw.ts`: the drawings and effects for each moment. It runs in the web workers.
- `src/dinosmain.ts`: the scene, the camera, the die and the buttons.
- `tools/motioncheck.ts <club|bow|staff|ram|tail|bite|nip> <A|B|C>`: fails if a rule of the ticket is broken or a drawing is cut off.
- `tools/motionsheet.ts`: draws an attack as one PNG, without a browser.

# PROTOTYPE - throwaway: The other attacks (JK-30)

This prototype answers one question. How do the other attacks get the weight of the club and the bite?

## Result

The user chose all of these:

- **Bow and staff**: no run. The attacker pulls or lifts for a long time, then lets go. The shot flies for 4 frames at all distances.
- **Spark**: a green ghost skull flies out of the staff, because the damage is spirit.
- **Dodge**: the target jumps to the side from a shot, a headbutt or a Nest-Nicker. It jumps up over the tail.
- **Honeyback**: it turns its back, lifts the tail and shakes it two times.
- **Natural 20, bow**: the camera flies with the arrow. The arrow knocks the Dino onto its back.
- **Natural 20, staff**: the spirit lifts the Dino, and Orm slams it down.
- **Natural 20, headbutt**: Capskull throws the Hero high.
- **Natural 20, tail**: Honeyback hits the Hero far and flat to the side.
- **Natural 20, Nest-Nicker**: it holds the leg, pulls two times and pulls the Hero off their feet.

## Run

Run `npm run dev` and open `/dinos.html?cast=motion&subject=bow`. The other values are `staff`, `ram`, `tail` and `nip`.

Use **Attack** and **Force** as in the prototype above. These attacks have no old version, so the buttons to compare are off.

## Limits

- The target stands nearer than 18 m or 14 m, so that a phone shows both figures.
- Honeyback cannot look back over its shoulder. Its flat head turns upside down.
- JK-25 did not choose version C. There, `motioncheck` fails for the bow and the staff. The string and the landing come one drawing too early.
