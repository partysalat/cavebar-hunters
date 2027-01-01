---
status: accepted
---

# Quests are data, and dialogue is Ink

A Quest in `src/content/quests` holds only data. It has no functions and no conditions, unlike an ability in [ADR 0003](0003-content-folders-with-data-and-functions.md). Dialogue is written in Ink and runs with `inkjs`. The reason for data is that a tool can read, check and summarize each Quest. The reason for Ink is that the later game needs Quests with many branches, for example a crime to solve. The slice uses Ink already, to test the real steps together.

The game state is the only place for facts. Ink asks the game for a fact and never stores one. An Ink file holds keys, and `texts.ts` maps each key to an English and a German sentence.

## Considered Options

- **Quests with functions.** Each idea fits at once. But no tool can check or summarize a function.
- **Dialogue as TypeScript data.** It is enough for the slice and needs no dependency. But we would change the format when the complex Quests arrive.
- **Yarn Spinner.** It has no official JavaScript runtime.
- **One Ink file for each language.** The same branches then exist twice, and the two files drift apart.
- **English sentences in Ink, as keys for the translation.** The Ink file is easier to read. But each corrected sentence then changes the Ink file and breaks the translation.

## Consequences

- A new kind of Quest needs a new goal kind with its rule in `src/game`. A race or a melody has its own code there, and the Quest only names it.
- `game/dialogue` can import `inkjs`. It is the only exception to the rule that `game` imports nothing from outside.
- The runtime adds 32 kB (compressed). The compiler runs only in the build and in tests.
- An Ink file alone does not read like a conversation. A person needs the preview or a generated script to approve the text.
- The type check does not see Ink files, so the content check must compare them with `texts.ts`.
- Ink cannot restore a conversation after a part of it gets a new name. The game thus does not save during a conversation.

Decision on [JK-27](https://linear.app/justkile/issue/JK-27/quest-format-how-a-quest-is-written-as-code).
