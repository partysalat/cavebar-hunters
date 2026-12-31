---
status: accepted
---

# Rules calculate at once, and the view plays the events back

The game rules live in `src/game`, apart from three.js and the browser. In an Encounter, the rules calculate the full result of a command at once. They return an ordered list of events, and the view plays this list with animation, camera and effects. The reason is that we can change the feel of a hit without a change to the rules, and test a full Encounter without a browser. The view also needs the result early: a natural 20 and a close miss have their own animation and camera.

The state is one tree of plain data. Only commands change it, and each command names its player. The dice use a seed in the state, so we can repeat a bug exactly.

## Considered Options

- **Rules in real time, with the animation times inside.** The combat prototype did this. The renderer is simpler, because the state always matches the screen. But each change to an animation can change the rules, and a test must wait for the animation time.
- **An entity component system.** It helps with thousands of units. We have about ten.
- **Classes that hold references to each other.** They are harder to save, compare and send with a bug report.

## Consequences

- The state is ahead of the screen. The view must take health bars and positions from the events that it has played, not from the state.
- A Daring Move stops the rules until a command reports each press as a hit or a miss.
- Walking outside an Encounter stays in real time, at a fixed 60 steps per second.
- Local co-op stays possible, because no command assumes that there is one player.

Decision on [JK-26](https://linear.app/justkile/issue/JK-26/game-architecture-modules-boundaries-and-parallel-feature-work).
