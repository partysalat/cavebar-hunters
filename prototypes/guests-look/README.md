# PROTOTYPE: look of the Guests (JK-41)

Throwaway code. Do not merge it. It answers one question: how do the ten Guests of the slice look?

Run `npm run dev` in the repo root. Open `/prototypes/guests-look/?zoom=2`. Tap a character to see all 8 directions.

| File | Content |
|-|-|
| `people.ts` | The drawings of the ten Guests, their colors and builds |
| `cast.ts` | What they hold, how they stand, their motions, and the Spirit effect of Mulch |
| `sheet.ts` | Writes a PNG with many pictures |

The user approved all ten Guests, and the version "mist" of Mulch.

The branch also changes `src/draw`. The pictures of the Heroes stay the same.

- `body.ts`: a build can set the arms, hands, legs, neck and the side profile. `Solid` is a thing with a place in 3D on the head or torso.
- `place.ts`: uses these values. Long hair stays behind the body.
- `raster.ts`: new textures `net`, `hide`, `grass` and `leaves`.
