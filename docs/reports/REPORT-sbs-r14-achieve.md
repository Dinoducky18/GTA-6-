# Report: SBS round 14, achievements and statistics (branch `sbs-r14-achieve`)

## 1.0 Summary

| Item | Status |
| --- | --- |
| 1.1 What was asked | (1) A statistics tracker. (2) About 30 original achievements with a notification when one unlocks. (3) A screen to view them, in the pause menu and/or the phone. (4) Saved with the game; old saves must still load |
| 1.2 Statistics | **Done.** 21 statistics, from distance walked to time played (see 6.2) |
| 1.3 Achievements | **Done.** 32 original achievements (see 6.3). Each unlock shows a notification in the game's existing notification style (gold star, "Achievement unlocked: …") and plays the cash sound |
| 1.4 Screens | **Done, both.** "Achievements" button in the pause menu (statistics table plus a card per achievement, locked ones show the requirement, a progress bar and "now / goal"). The phone's existing **Stats** app gets two new rows at the bottom (under "Save now" and the progress): *Achievements* and *Statistics*. No new phone app was added, so the phone's app list is unchanged |
| 1.5 Saving | **Done.** Stored inside the game's existing saved "progress" record; the save code itself was not changed. A save from before this round loads and starts the new numbers at zero |
| 1.6 Tests | See 7.0 |
| 1.7 Branch | `sbs-r14-achieve`, made from `sbs-int-r12`; pushed; no pull request |

## 2.0 Purpose

| # | Item |
| --- | --- |
| 2.1 | Give players long-term goals and a sense of progress beyond the story |
| 2.2 | Show players what they have done (distances, money, police chases) in one place |
| 2.3 | Do it without slowing the game or risking existing saves |

## 3.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 3.1 | New file `web/src/game/achieve.js` (all the logic, both screens, all hooks) | Online / platform achievements (Steam and similar) |
| 3.2 | `web/src/game/game.js`: 2 lines (load the new piece, switch it on) | Changes to the save format or `core/settings.js` |
| 3.3 | `web/src/style.css`: one marked block of styles for the new screen | Rewards for achievements (money, items) `(Needs Discussion)` |
| 3.4 | New test `web/test/achievements.mjs` | A new phone app icon (the Stats app was extended instead) |
| 3.5 | This report | Changes to other tests (none were needed) |

## 4.0 Assumptions

| # | Assumption |
| --- | --- |
| 4.1 | "Money earned" is every increase of the player's cash, and "money spent" every decrease (purchases, fines, hospital bills). Switching character is ignored (each character has their own wallet) |
| 4.2 | "Cars stolen" uses the number the crime system already counts per character ("Cars taken" on the phone), added up for all four |
| 4.3 | "Heists done" counts every finished heist, replays included; "crew jobs" are the heists of the crew and "The Four" tracks |
| 4.4 | A "story chapter" is one of the campaign's acts with all its story missions finished; "finish the story" means any of the three endings |
| 4.5 | A "police escape" is the wanted level dropping to zero without an arrest, a bust or waking in hospital. A mission that clears the stars itself (for example a getaway that ends the chase) also counts `(Needs Discussion)` |
| 4.6 | "Visit every county" means the four counties of the map (Meridian, Brightwater, Cedar Fork, Monroe / the Keys) |
| 4.7 | "Shops visited" counts each different chain store and clothes shop whose menu was opened, once each. Gun shops, body shops and venues are not counted `(Needs Discussion)` |
| 4.8 | Distance: driving includes cars, bikes and boats; planes and helicopters are counted separately as "flown". Teleports (taxi rides, respawns, loading) are ignored |

## 5.0 Constraints

| # | Constraint |
| --- | --- |
| 5.1 | Time box of about 3 to 4 hours, so scope was kept tight: one new file, two lines in the main game file |
| 5.2 | No graphics card (software rendering): the game runs at a few frames per second in tests, so test drives are short (metres, not kilometres) |
| 5.3 | No per-frame memory allocation: the frame only adds a few numbers; heavier checks run 4 times and once a second |
| 5.4 | Original content only: all achievement names and descriptions were written for this game |

## 6.0 What changed

### 6.1 How it fits into the game

| # | Hook (each marked `ACHIEVE HOOK` in `achieve.js`) | What it is used for |
| --- | --- | --- |
| 6.1.1 | Game start / load (`game.onStart`) | Reset the "last position / last money" baselines, read the saved numbers |
| 6.1.2 | Every crash (`game.onCrash`), only the player's vehicle, at most one a second | Crashes |
| 6.1.3 | Police bust, crime-system arrest, waking in hospital | Busts; these never count as escapes |
| 6.1.4 | Missions' "done" and "ending" events | Heists, crew jobs, missions, chapters, story finished |
| 6.1.5 | Chain store and clothes shop menus opening | Shops visited |
| 6.1.6 | Buying property | Property owned (re-counted at once) |
| 6.1.7 | The phone's Stats app | Two extra rows (Achievements, Statistics) |
| 6.1.8 | The pause menu | An "Achievements" button under "Missions" |

### 6.2 Statistics (shown in the pause screen and on the phone)

| # | Statistic | Source |
| --- | --- | --- |
| 6.2.1 | Distance walked / driven / flown / swum | Measured every frame from the player's position |
| 6.2.2 | Top speed | Vehicle speed, checked 4 times a second |
| 6.2.3 | Cars stolen | Crime system's own count (all four characters) |
| 6.2.4 | Crashes | Crash hook |
| 6.2.5 | Money earned / spent | Change of cash, 4 times a second |
| 6.2.6 | Heists done, crew jobs done, missions and jobs done | Mission records already in the save |
| 6.2.7 | Story chapters finished | Campaign acts with every story mission done |
| 6.2.8 | Police escapes, times busted | Wanted level and the bust hooks |
| 6.2.9 | Highest wanted level, highest county heat | Police stars; county heat (police heat system) |
| 6.2.10 | Shops visited, counties visited, property owned | Hooks / once a second |
| 6.2.11 | Time played | The game's own play clock |

### 6.3 The 32 achievements

| # | Name | Requirement |
| --- | --- | --- |
| 6.3.1 | Stretch Your Legs | Walk 1 km |
| 6.3.2 | Marathon Feet | Walk 42 km in total |
| 6.3.3 | Sunday Drive | Drive 10 km |
| 6.3.4 | Long Haul | Drive 100 km in total |
| 6.3.5 | Up in the Clouds | Fly 10 km |
| 6.3.6 | Strong Stroke | Swim 500 m |
| 6.3.7 | Redline | Reach 200 km/h |
| 6.3.8 | Borrowed, Not Stolen | Take a car that is not yours |
| 6.3.9 | Lot Lizard | Take 25 cars |
| 6.3.10 | Fender Bender | Crash 10 times |
| 6.3.11 | Insurance Nightmare | Crash 100 times |
| 6.3.12 | Pocket Money | Earn $10,000 |
| 6.3.13 | Seven Figures | Earn $1,000,000 |
| 6.3.14 | Big Spender | Spend $100,000 |
| 6.3.15 | The First Score | Finish a heist |
| 6.3.16 | Career Criminal | Finish 5 heists |
| 6.3.17 | Team Player | Finish a crew job |
| 6.3.18 | Reliable Hire | Finish 10 missions or jobs |
| 6.3.19 | Turning the Page | Finish a story chapter |
| 6.3.20 | Credits Roll | Finish the story (any ending) |
| 6.3.21 | Slipped the Net | Lose the police once |
| 6.3.22 | Hard to Pin Down | Lose the police 10 times |
| 6.3.23 | Public Enemy | Reach five stars |
| 6.3.24 | Vanishing Act | Lose the police after a five-star chase |
| 6.3.25 | Feeling the Heat | Push a county's heat to 80 % |
| 6.3.26 | Keys to the Door | Own a property |
| 6.3.27 | Landlord | Own 5 properties |
| 6.3.28 | Window Shopper | Visit a shop |
| 6.3.29 | Retail Therapy | Visit 10 different shops |
| 6.3.30 | Every Corner | Set foot in all 4 counties |
| 6.3.31 | Settling In | Play for an hour |
| 6.3.32 | Airtime | Land 5 stunt jumps |

### 6.4 Saving and old saves

| # | Item |
| --- | --- |
| 6.4.1 | The data sits in the save under `progress.achieve` (running numbers, shops and counties visited, unlocked achievements with the play time they were earned at). The game already saves and loads the whole `progress` record, so no save code changed |
| 6.4.2 | An old save has no `progress.achieve`: the numbers start at zero. Achievements that the save's existing progress already meets (hours played, heists done, property owned, stunt jumps, cars taken) unlock on the first second after loading, quietly, with **one** summary notification instead of a flood |
| 6.4.3 | Damaged or unexpected values in the saved record are reset to safe defaults when loaded; unknown achievement ids are dropped |

## 7.0 Tests

| # | Test | Command | Exit code | Result |
| --- | --- | --- | --- | --- |
| 7.1 | Build | `node web/build.mjs --lite` | 0 | Built `web/dist/SBS-SandboxSimulator-lite.html` |
| 7.2 | New: achievements | `NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/achievements.mjs` | **0** | **Passed.** Driving counted (6 m, top speed 31 km/h), walking counted (3.8 m), $20,000 earned unlocked "Pocket Money" with its notification, pause screen showed 32 cards (1 unlocked, 31 locked with "now / goal"), 21 statistics, the phone's Stats app had both new rows and 32 entries, everything came back after save + reload, and an old save (no achievement data, 4,000 s played) loaded with statistics at zero and "Settling In" unlocked quietly. No page errors |
| 7.3 | Reload | `… node web/test/reload.mjs` | **0** | **Passed.** 2 rounds x 3 reloads, Continue offered every time, money came back |
| 7.4 | Phone (full) | `… node web/test/phone.mjs` | 1 | **Failed, and fails the same way without this round's change** (see 7.6). The test's expected app list does not include the round-12 Photo Mode app, and opening Photo Mode closes the phone, so the test then times out |
| 7.5 | Phone (every section except "screens") | `… node web/test/phone.mjs messages contacts services cab camera radio apps close pad save cost` | 1 | The "save" section passed ("Save now" is still the first row of the Stats app and writes the save). The 4 cab-ride checks and the app-list check failed |
| 7.6 | Same two phone runs on the base branch `sbs-int-r12` (no achievement code) | as 7.4 and 7.5, against a build of the base branch | 1 and 1 | **Exactly the same failures.** None of them come from this round |

### 7.7 A fault found and fixed by the tests

| # | Item |
| --- | --- |
| 7.7.1 | The first version put the two new rows at the top of the phone's Stats app. The phone test (and players used to it) press Enter on the first row expecting "Save now". The rows now go at the bottom |
| 7.7.2 | The police "bust" also fires the crime system's "arrest" event, so a bust was counted twice at first. Now each bust counts once |

## 8.0 Open Questions

| # | Question |
| --- | --- |
| 8.1 | Should achievements give rewards (cash, a car, clothing)? None are given now `(Needs Discussion)` |
| 8.2 | Should a mission that clears the wanted level by itself count as a "police escape"? It does now (4.5) `(Needs Discussion)` |
| 8.3 | Should gun shops, body shops, bars and clubs count as "shops visited"? They do not now (4.7) `(Needs Discussion)` |
| 8.4 | Statistics are per save (per playthrough), not per browser. Should there also be a lifetime total across all saves? `(Needs Discussion)` |
| 8.5 | The phone test needs a repair that has nothing to do with this round: its expected app list does not include Photo Mode, and the cab-ride checks fail on the base branch too. Who owns that repair? `(Needs Discussion)` |
| 8.6 | Should achievements have their own phone app icon, instead of rows inside the Stats app? Adding one means updating the phone test's app list `(Needs Discussion)` |
