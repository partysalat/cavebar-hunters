---
status: accepted
---

# Content lives in one folder for each item, as data plus functions

Each Dino, ability, status effect and Ingredient has its own folder in `src/content`, with its rules, look and sound. The game finds the folders automatically. An ability or a status effect is data plus functions, not data only. The reason is that several agents add content at the same time, and they must not edit the same files.

## Considered Options

- **Group by type of file**, with all rules in one place and all drawings in another. Each new Dino then changes several shared files.
- **Abilities as data only**, with a list of effects. A tool can check this more easily. But Tail Snare and Spirit Leap would each need a new effect type in a shared file.
- **A check for each status effect inside the combat rules.** This is easy to read at first. But each new ability then changes the same combat files.

## Consequences

- Content contains code, so a type check alone cannot prove that an ability is correct. An ability with special logic needs its own test.
- Several status effects can act at the same moment. The oldest goes first, unless a status effect sets a priority.
- Content refers to other content with an import, so the type check finds a wrong reference. The state stores only IDs, because functions cannot be saved.
- `src/game` never imports `src/content`. `src/app` passes the content in at startup, so a test can use fake content.

Decision on [JK-26](https://linear.app/justkile/issue/JK-26/game-architecture-modules-boundaries-and-parallel-feature-work).
