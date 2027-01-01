# PROTOTYPE: opening scene (JK-40)

Throwaway code. Do not build on it. It answers one question: how does the opening scene look, with its camera flight and the cards of the Heroes?

Run `npm run dev` in the repo root. Open `/prototypes/opening-scene/?variant=A`.

| Variant | Camera | Card | Bubbles | Flight |
|-|-|-|-|-|
| A | One shot. Low through the door, then it climbs to the camera of the game | Plate at the lower left | Wait for a press | 9 s |
| B | The camera of the game all the time. The roof opens | Board on ropes | Wait for a press | 9 s |
| C | Behind Granny Ash, through the door, then cuts | Cave painting next to the Hero | Continue alone | 13 s |
| D | Fast and low through the door, a cut, then whip pans with the camera of the game | After his line the time stops: the Hero as a cut-out, his name on a band in his color | Continue alone | 6 s |
| E | Calm behind Granny Ash, then fast past her and through the door. No cut: low in front of each Hero. It climbs to the camera of the game for Granny Ash | As D | Continue alone | 8 s |

E also shows a first draft of the logo (`logo.ts`) on the way to the Cavebar.

In D and E, Space ends a freeze early.

The bar at the bottom mixes the parts. The URL keeps the mix.

Keys: Space continues, Esc skips to the question of Granny Ash, R starts again, the left and right arrows change the variant, H hides the bar. WASD moves Borr after the scene. `&post=off` removes the blur and the color grade on a slow computer.

A browser with no WebGPU and no WebGL2 gets a plain 2D canvas: same camera, Heroes, bubbles and cards, but a simple room. `&backend=2d` forces it. On a phone, tap to continue and use the buttons in the bar.

The camera of the game comes from `src/view/stage`. The turn and the zoom follow the `hero-skeleton` prototype. The room, the Wilds, the look of Granny Ash and the text are stand-ins.
