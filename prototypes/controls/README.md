# PROTOTYPE: controls in an Encounter (JK-35)

Throwaway code. Do not build on it. It answers one question: how does the player control an Encounter with a keyboard, a gamepad and a mouse?

Run `npm run dev` in the repo root. Open `/prototypes/controls/`. It starts with variant B, which the user prefers. Add `&hero=tikk`, `borr`, `orm` or `ulf` to select the first Hero. Add `&roll=natural 20` or `&roll=close miss`, or press N, to set the result of each attack roll.

| Variant | Walk | Ability | Aim on the ground | End turn |
|-|-|-|-|-|
| A: Walk and bar | Direct, free inside an area, with undo | Bar | The stick moves a mark | Press, with a warning |
| B: Cursor | The cursor selects the destination | Wheel, or the bar with a mouse | The same cursor | Press |
| C: Hold and aim | Direct, spends the movement at once | One button for each ability | Hold the button, the stick position is the place | Hold |

The values of the Heroes come from JK-13. The Dinos have invented values and a simple turn.

What the user decided after the first test:

- Variant B sounds reasonable to the user. This choice is not confirmed. The mouse comes first.
- A walk spends movement at once.
- The Action ends the walk. A Hero cannot walk, act and walk away. Dash gives movement, and Hop Back is still possible.
- The target of an attack stays where it lands. A Dodge moves it about 1 m and keeps the distance to the attacker. A normal hit does not move it. A natural 20 throws it up to 3.5 m.

`moves.ts` plays the four Daring Moves. These scenes are rough. They show what each timed press does. They are not the final animations.

`scene.ts` plays an attack with the rules of JK-25 and JK-30. `worker.ts` draws the pictures.
