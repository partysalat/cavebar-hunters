# PROTOTYPE: controls in an Encounter (JK-35)

Throwaway code. Do not build on it. It answers one question: how does the player control an Encounter with a keyboard, a gamepad and a mouse?

Run `npm run dev` in the repo root. Open `/prototypes/controls/?variant=A`. Add `&hero=tikk`, `borr`, `orm` or `ulf` to select the first Hero.

| Variant | Walk | Ability | Aim on the ground | End turn |
|-|-|-|-|-|
| A: Walk and bar | Direct, free inside an area, with undo | Bar | The stick moves a mark | Press, with a warning |
| B: Cursor | The cursor selects the destination | Wheel, or the bar with a mouse | The same cursor | Press |
| C: Hold and aim | Direct, spends the movement at once | One button for each ability | Hold the button, the stick position is the place | Hold |

The values of the Heroes come from JK-13. The Dinos have invented values and a simple turn.
