# Combat systems: spectacle and local co-op fit

Ticket: JK-4. Date: 2026-12-11.

## Question

Which combat system candidates best combine spectacle for the player with a design that can later support local couch co-op? The Party has four Heroes. The slice is single player, but the design must not block couch co-op on one screen.

## Answer

Prototype two systems, and test the third as a setting of the first:

1. **Turn-based with Break and Boost, plus timed hits and team hits.** This is Octopath Traveler combat with the active input of Sea of Stars. Sea of Stars shipped three-player couch co-op for this style in 2024. This is the primary candidate.
2. **Real-time brawler with a Party of four, hero swap and AI companions.** This is the Marvel Ultimate Alliance 3 and Secret of Mana model. It has the most natural couch co-op: one Hero per player, drop-in and drop-out.
3. **ATB.** Do not build a separate prototype. Add a time gauge to the turn queue of prototype 1. ATB in "wait" mode is turn-based. ATB in "active" mode shows if time pressure adds spectacle or only stress.

The two prototypes are at opposite ends of the range. Together they show where Cavebar Hunters should sit.

## A correction to the ticket

The ticket puts Chained Echoes and Sea of Stars in the ATB group. Both are turn-based. Sea of Stars "is purely turn-based without any time bars" ([PlayStation Blog, 2022][sos-combat]). The Steam page of Chained Echoes says "Fast paced turn-based battles" ([Steam][ce-steam]). So the ATB group in this document uses Final Fantasy VI and Final Fantasy VII Remake as examples.

## Comparison

| | Turn-based, Break and Boost | ATB / real-time with pause | Real-time brawler |
|-|-|-|-|
| One player controls four Heroes | Menu per Hero, one at a time | Menu per Hero when its gauge is full | One Hero direct, three AI; swap Hero at any time |
| Co-op split | Any player picks the next action; all players join timed hits | Each controller owns fixed Heroes | One Hero per player; AI fills empty slots |
| Spectacle source | Break stun, Boost stacks, combo attacks, timed-hit feedback | Overlap of actions, time pressure, big summons and limits | Constant motion, hit feedback, many enemies, sync attacks |
| Shipped co-op example | Sea of Stars (3 players local) | Final Fantasy VI (2 players) | Marvel Ultimate Alliance 3, Secret of Mana, Tales of Vesperia, Castle Crashers, Streets of Rage 4 |
| Main pitfall | Players wait for turns | Two menus on one screen; one pause stops all players | AI companions cost a lot; screen gets crowded |
| Build risk in three.js | Low | Medium | High |

## Candidate 1: Turn-based with Break and Boost

### How it works

Octopath Traveler uses a command menu per character. Players "exploit enemy weaknesses to 'Break' them in order to inflict more damage". Players also "'Boost' their travelers to enhance their abilities" ([Square Enix, Octopath Traveler II][ot2-se]). Break sets an enemy's Shield Points to zero. Then the enemy cannot move ([Nintendo Everything, Famitsu translation, 2018][ot-famitsu]).

The developers added Break for a reason. With Boost alone, they feared combat would become "a show of dealing big damage with higher attack power" ([Nintendo Everything][ot-famitsu]). They also wanted "an RPG that can be enjoyed by people who aren't too good with action" (same source).

Sea of Stars adds active input to turn-based combat. Players press a button at the right time to increase damage and decrease damage taken. Enemies show "locks" on spells; the Party breaks locks to weaken or cancel the spell. Combo points pay for dual attacks between two characters ([PlayStation Blog, 2022][sos-combat]).

### How co-op splits the Party

Sea of Stars added three-player local co-op in the free Dawn of Equinox update on 12 November 2024. The creative director describes it ([PlayStation Blog, 2024][sos-coop]):

- "players take turns at random picking the next action from the character of their choice."
- Any player can join an action to trigger Team Blocks and Team Hits.
- "whenever all three players time a block properly, the damage is always zero."
- "Anything that a solo player could do, we wanted to make available for all."

Final Fantasy VI used a different split: each player owns some Heroes (see candidate 2). Divinity: Original Sin 2 and Baldur's Gate 3 are turn-based with couch co-op, but they use split screen for two local players ([PC Gamer][dos2-split]; [PC Gamer][bg3-mp]). Split screen does not fit a single HD-2D camera.

### Spectacle

- Break is a clear event: the enemy stops and takes more damage.
- A full Boost is a visible charge-up before a big attack.
- Dual attacks and timed hits give the player feedback on each action.
- Turn-based pacing gives the camera time for cinematic shots. The Dawn of Equinox update added new combat cinematics ([Nintendo Life][sos-nl]).

### Pitfalls

- Players wait during the turns of others. Sea of Stars solves this with team timed hits, so all players act on each action.
- Without active input, the player watches menus, not the fight.
- Sabotage needed to handle "every single edgecase one at a time" to add co-op after launch ([PlayStation Blog, 2024][sos-coop]). Design for any-player input from the start.

## Candidate 2: ATB or real-time with pause

### How it works

Each Hero has a gauge. When the gauge is full, the player picks an action for that Hero. Time continues while the menu is open, unless the game uses "wait" mode. Final Fantasy VII Remake keeps the ATB gauge but adds direct action. The co-director said the team wanted "a modern-day evolution" of ATB, "more action-oriented" ([Game Informer, 2020][ff7r-gi]).

### How co-op splits the Party

Final Fantasy VI has an option to give Party slots to a second controller. "In battle, the second player controls the selected party members" ([RPGFan, 2022][rpgfan-coop]).

Secret of Mana is the action version of this model. Three players each control one character. The game pauses when a player opens the ring menu ([Wikipedia][som-wiki]).

### Spectacle

- Many actions overlap, so the screen is busy.
- The gauge gives tension: the player sees which Hero acts next.
- Big moves (summons, limit attacks) get the full screen.

### Pitfalls

- In Final Fantasy VI, control stays with the character, not the slot. When the game changes the Party, players can control the wrong Heroes ([RPGFan, 2022][rpgfan-coop]).
- On one screen, two players can need two menus at the same time. The layout must show both menus without overlap.
- A pause from one player stops all players. In Secret of Mana, the ring menu works well for one player but annoys players in co-op, mostly in boss fights ([Co-Optimus][som-coop]).
- Real-time menus in a "turn-based but world is real-time" game can hurt players. In Divinity: Original Sin, "It takes two to three menus to do literally anything", and player two was nearly killed while in menus ([RPGFan, 2022][rpgfan-coop]).

## Candidate 3: Real-time brawler

### How it works

Each player controls one character directly. Castle Crashers is "a four-player side-scrolling beat-em-up" ([Game Developer, 2008][cc-gd]). Streets of Rage 4 was the first in its series with four-player local play ([PC Gamer][sor4-pcg]). Teenage Mutant Ninja Turtles: Shredder's Revenge supports six players ([GameSpot][tmnt-gs]).

These brawlers give a solo player only one character. That does not fit a Party of four. Marvel Ultimate Alliance 3 solves this: "Players choose four characters", and "Up to four players can play the game cooperatively locally" ([Wikipedia][mua3-wiki]). AI controls the Heroes that no player controls. A solo player can swap between all four Heroes at any time ([Twinfinite][mua3-tf]).

### How co-op splits the Party

One Hero per player. AI fills the rest. Players drop in and out. A design lesson on Castle Crashers says "Joining and leaving co-op games on the fly is becoming standard" ([Game Developer, 2008][cc-gd]).

### Spectacle

- Constant motion, hit feedback and knockback.
- Many enemies on screen. In Shredder's Revenge, enemy count scales with player count ([Co-Optimus][tmnt-coop]).
- Sync attacks: in Marvel Ultimate Alliance 3, all four Heroes can sync for one strong attack ([Wikipedia][mua3-wiki]).

### Pitfalls

- AI companions are the main cost. They must fight well, stay out of the way and hand control to a player at once.
- The screen gets crowded. GameSpot calls co-op the most chaotic mode of Shredder's Revenge. The PC Gamer reviewer sometimes forgot which turtle they controlled ([GameSpot][tmnt-gs]; [PC Gamer][tmnt-pcg]).
- The player acts all the time, so there is less time to watch big moves.
- Level design changes with player count. The Castle Crashers developers built different level sets per player count ([Twinfinite][cc-tf]).
- Real-time hit detection, enemy AI and camera rules cost more to build than a turn queue.

## Browser fit for couch co-op

The Gamepad API supports several pads at once. Each pad has a unique `index` into `navigator.getGamepads()` ([MDN][mdn-gamepad]). A pad becomes visible only after the user presses a button or moves a stick on the page (same source). So the co-op join screen must ask each player to press a button.

## Design rules for all candidates

These rules keep co-op open while the slice is single player:

- Route all input through a "controller to Hero" map. In the slice, one controller owns all four Heroes.
- Do not let one player's menu pause the game for all players. If a pause is needed, make it a Party-wide decision.
- Keep all Heroes on one shared camera. Do not plan for split screen.
- Give each Hero a colour or marker that shows which player owns it.

## Sources

[ot2-se]: https://www.square-enix.com/asia/newsportal/en/th/octopathii/
[ot-famitsu]: https://nintendoeverything.com/project-octopath-traveler-devs-on-the-games-origins-demo-feedback-and-improvements-more/
[sos-combat]: https://blog.playstation.com/?p=366730
[sos-coop]: https://blog.playstation.com/?p=398214
[sos-nl]: https://www.nintendolife.com/news/2024/09/upcoming-sea-of-stars-free-update-adds-local-co-op-new-combat-cinematics-and-more
[ce-steam]: https://store.steampowered.com/app/1229240/Chained_Echoes/
[ff7r-gi]: https://gameinformer.com/afterwords/2020/05/21/final-fantasy-vii-remake-creators-answer-our-questions-about-summons-combat
[rpgfan-coop]: https://www.rpgfan.com/feature/a-co-op-look-at-co-op-rpgs/
[som-wiki]: https://en.wikipedia.org/wiki/Secret_of_Mana
[dos2-split]: https://pcgamer.com/divinity-original-sin-2-showcases-co-op-split-screen-skill-crafting
[bg3-mp]: https://pcgamer.com/baldurs-gate-3-multiplayer-co-op-guide
[sor4-pcg]: https://pcgamer.com/streets-of-rage-4-gets-a-new-character-and-four-player-co-op
[tmnt-gs]: https://www.gamespot.com/reviews/teenage-mutant-ninja-turtles-shredders-revenge-review-turtle-power/1900-6417895/
[tmnt-pcg]: https://www.pcgamer.com/teenage-mutant-ninja-turtles-shredders-revenge-review/
[mua3-wiki]: https://en.wikipedia.org/wiki/Marvel_Ultimate_Alliance_3:_The_Black_Order
[cc-gd]: https://gamedeveloper.com/design/design-lesson-101---i-castle-crashers-i-
[cc-tf]: https://twinfinite.net/?p=158806
[mdn-gamepad]: https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API
[som-coop]: https://www.co-optimus.com/Editorial/1002/co-op-classics-secret-of-mana.html
[mua3-tf]: https://twinfinite.net/features/you-dont-need-multiplayer-to-have-fun-in-marvel-ultimate-alliance-3/
[tmnt-coop]: https://www.co-optimus.com/review/2439/page/1/tmnt-shredder-s-revenge-co-op-review.html

- Square Enix, Octopath Traveler II official page: <https://www.square-enix.com/asia/newsportal/en/th/octopathii/>
- Nintendo Everything, Octopath Traveler developers in Famitsu (2018-02-11): <https://nintendoeverything.com/project-octopath-traveler-devs-on-the-games-origins-demo-feedback-and-improvements-more/>
- Thierry Boulanger, "A closer look at the turn-based combat in Sea of Stars", PlayStation Blog (2022-07-07): <https://blog.playstation.com/?p=366730>
- Thierry Boulanger, "Sea of Stars Dawn of Equinox: devs deep dive into 3-player co-op and Combat 2.0", PlayStation Blog (2024-11-12): <https://blog.playstation.com/?p=398214>
- Nintendo Life, Dawn of Equinox announcement (2024-09): <https://www.nintendolife.com/news/2024/09/upcoming-sea-of-stars-free-update-adds-local-co-op-new-combat-cinematics-and-more>
- Chained Echoes, Steam store page: <https://store.steampowered.com/app/1229240/Chained_Echoes/>
- Joe Juba, Final Fantasy VII Remake creators interview, Game Informer (2020-05-21): <https://gameinformer.com/afterwords/2020/05/21/final-fantasy-vii-remake-creators-answer-our-questions-about-summons-combat>
- Wes Iliff and Monica Rose, "A Co-op Look at Co-op RPGs", RPGFan (2022-02-18): <https://www.rpgfan.com/feature/a-co-op-look-at-co-op-rpgs/>
- Wikipedia, Secret of Mana: <https://en.wikipedia.org/wiki/Secret_of_Mana>
- PC Gamer, Divinity: Original Sin 2 split screen: <https://pcgamer.com/divinity-original-sin-2-showcases-co-op-split-screen-skill-crafting>
- PC Gamer, Baldur's Gate 3 multiplayer guide: <https://pcgamer.com/baldurs-gate-3-multiplayer-co-op-guide>
- PC Gamer, Streets of Rage 4 four-player co-op: <https://pcgamer.com/streets-of-rage-4-gets-a-new-character-and-four-player-co-op>
- GameSpot, Shredder's Revenge review: <https://www.gamespot.com/reviews/teenage-mutant-ninja-turtles-shredders-revenge-review-turtle-power/1900-6417895/>
- PC Gamer, Shredder's Revenge review: <https://www.pcgamer.com/teenage-mutant-ninja-turtles-shredders-revenge-review/>
- Wikipedia, Marvel Ultimate Alliance 3: <https://en.wikipedia.org/wiki/Marvel_Ultimate_Alliance_3:_The_Black_Order>
- Manveer Heir, "Design Lesson 101 - Castle Crashers", Game Developer (2008-09-10): <https://gamedeveloper.com/design/design-lesson-101---i-castle-crashers-i->
- Twinfinite, Castle Crashers developer Q&A: <https://twinfinite.net/?p=158806>
- MDN, Using the Gamepad API: <https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API>
- Co-Optimus, "Co-op Classics: Secret of Mana": <https://www.co-optimus.com/Editorial/1002/co-op-classics-secret-of-mana.html>
- Twinfinite, Marvel Ultimate Alliance 3 single-player feature: <https://twinfinite.net/features/you-dont-need-multiplayer-to-have-fun-in-marvel-ultimate-alliance-3/>
- Co-Optimus, Shredder's Revenge co-op review (2022-06-18): <https://www.co-optimus.com/review/2439/page/1/tmnt-shredder-s-revenge-co-op-review.html>

## Limits of this research

- No primary source was found for the Castle Crashers level-set claim. It comes from a Twinfinite Q&A summary.
- The Final Fantasy VI co-op details come from an RPGFan feature, not from the Square Enix manual.
- The Octopath Traveler design quotes are an English summary of a Famitsu interview.
- Some sources blocked direct reads. These claims come from search summaries of the page, not from a full read: Co-Optimus (Secret of Mana, Shredder's Revenge), GameSpot and PC Gamer (Shredder's Revenge), Twinfinite (Castle Crashers, Marvel Ultimate Alliance 3), PC Gamer (Baldur's Gate 3, Divinity: Original Sin 2).
- No developer source was found for co-op pitfalls in brawlers. The pitfalls come from reviews.
- The prototype recommendation is a judgement from these sources. It is not a claim of any source.
