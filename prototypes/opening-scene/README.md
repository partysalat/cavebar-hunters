# PROTOTYPE: opening scene (JK-40)

Throwaway code. Do not build on it. It answers one question: how does the opening scene look, with its camera flight and the cards of the Heroes?

Run `npm run dev` in the repo root. Open `/prototypes/opening-scene/?variant=A`.

| Variant | Camera | Card | Bubbles | Flight |
|-|-|-|-|-|
| A | One shot. Low through the door, then it climbs to the camera of the game | Plate at the lower left | Wait for a press | 9 s |
| B | The camera of the game all the time. The roof opens | Board on ropes | Wait for a press | 9 s |
| C | Behind Granny Ash, through the door, then cuts | Cave painting next to the Hero | Continue alone | 13 s |

The bar at the bottom mixes the parts. The URL keeps the mix.

Keys: Space continues, Esc skips, R starts again, the left and right arrows change the variant, H hides the bar. WASD moves Borr after the scene. `&post=off` removes the blur and the color grade on a slow computer.

The camera of the game comes from `src/view/stage`. The turn and the zoom follow the `hero-skeleton` prototype. The room, the Wilds, the look of Granny Ash and the text are stand-ins.
