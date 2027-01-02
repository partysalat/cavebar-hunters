# PROTOTYPE: room of the Cavebar (JK-37)

Throwaway code. Do not build on it. It answers one question: how is the room of the Cavebar laid out, and how does it look?

Run `npm run dev` in the repo root. Open `/prototypes/cavebar-room/?variant=D`. Room D is the answer to the feedback of the user on room A.

| Variant | Shell | Layout | Size | Door |
|-|-|-|-|-|
| A: Under the storm rock | A cave. The sun comes through the door and a smoke hole | Fire at the left, counter at the right, a niche for each Hero | One picture | Front |
| B: The long hall | A hut of logs around the rock | One row: still, fire, counter, barrels, worktable | About 17 m, the camera scrolls | Right side |
| C: The open ring | No roof, old stones around the floor | Everything around the fire, one shelter for each Hero | About 13 x 11 m, a bit more than one picture | Gate at the front |
| D: Storm rock with a kitchen | The cave of A | Counter from the left wall to the right, with stools. Ulf serves there. Borr cooks behind it at the left, Orm has his still at the back right, and Tikk his worktable at the right wall. Also, a pantry at the right, the old fire for the Guests | One picture, the pantry is at its edge | Front |

Each choice is in the URL: `&step=0..4`, `&light=day|evening`, `&cam=glide|closer|tilt`. In room D, `&counter=wood|stone` changes the top of the counter. `&post=off` removes the blur, and `&backend=webgl` does not use WebGPU.

Keys: WASD or a click walks. 1-4 switches the Hero. V shows the low camera of the opening scene, and F flies in. E is the next step, L the light, N the names, H hides the bar. A click on a Guest calls the Hero who answers.

The Guests are the approved ones of JK-41, from `prototypes/guests-look/`. Use `&motion=sit|eat|drink|talk|argue|cheer` to show one motion for all Guests. A Guest takes 10 to 40 ms to draw, so `worker.ts` draws them next to the page.

Things from Quests glow for 8 seconds when they are new. After that, only things that a Hero can use glow a little, and more when he is near. A click uses them.

Stand-ins: the Menu Board and the text. `env.ts` comes from the opening scene prototype.

`proto.check()` in the console lists places that people cannot reach, or that the scenery hides from the cameras. In room A, it lists two seats after Quest 2. In room D, it can list the three seats on the bench at the fire. This is correct: those Guests sit on the bench. In room D, the counter hides the lower half of a Hero from the low camera. This is wanted.

## Browsers without WebGL

Some phone browsers have no WebGPU and no WebGL2. There, `soft.ts` draws the same room on a 2D canvas, and everything works as in 3D.
It has no blur, glow or flicker, and people have only a round shadow. Judge the final look with WebGPU or WebGL2.

- Use `&backend=2d` to see this version in each browser.
- On a phone, tap the floor to walk. Tap "Menu" to show the bar.
- On a slow phone, the picture gets larger pixels.
