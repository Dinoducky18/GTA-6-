# Report: New story chapters and the final heist (branch `sbs-c1-story`, wave C piece 1)

## 1.0 Summary

| Item | Status |
| --- | --- |
| 1.1 What was asked | Four to six new story chapters after the existing ones, built around the crew (Mara, Dez, Lena, Tomas) and the four crew heists; a big final heist with prep jobs, a planning board, crew switching, a slow-motion finale and an escape; rewards and free roam after the ending; saving at every chapter step and mission replay from the phone |
| 1.2 What was built | **Act 5 "Afterlight"**: five chapters (each with a phone call or meeting, one or two kinds of play, and a choice the ending remembers). **Act 6 "The Meridian Job"**: four prep jobs and the final heist, planned on its own board (three ways in, two ways out plus a helicopter hook), playing across three locations with the crew switching, two slow-motion moments, three endings driven by the crew's loyalty, and rewards (money, a home, a unique car). A **Story** app on the phone (what is next, resume from a checkpoint, replay any finished mission) |
| 1.3 Where | New files only: `web/src/game/story/` (3 files), `web/src/game/finale/` (2 files), `web/test/story_c1.mjs`, `web/test/finale.mjs`. One commented hook (4 lines) in `web/src/game/game.js`. A README section |
| 1.4 Branch | `sbs-c1-story`, made from `sbs-int-r10`; pushed; no pull request |
| 1.5 Overall | All new checks pass (story_c1 6 of 6, finale 4 of 4, plus the pictures). Regression: reload, missions, stores, keys and phone pass; the failures in heists, crew4 and crewcall also happen on the base branch or are known open items (section 8.3). The full build boots |

## 2.0 Purpose

| # | Item | Detail |
| --- | --- | --- |
| 2.1 | Purpose | Give the story a second half: a reason to do the four crew heists, a villain behind them, a betrayal, and a final job that pays off the choices the player made along the way |
| 2.2 | For the player | Clear objectives on screen, a yellow marker and route for each step, a one-line tip when each mission starts, and a phone app that always says what to do next |

## 3.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 3.1 | 5 chapters, 4 prep jobs, 1 final heist, all written as mission data | Changes to how the crew heists themselves play (owned by the bank session, `sbs-r12-bank2`) |
| 3.2 | 4 new kinds of mission step: phone call, slow-motion moment, helicopter hook, ending | A working helicopter getaway (a stub and hook only; it belongs to a later wave C piece) |
| 3.3 | The final heist's planning board, loyalty, endings, rewards | New 3D models, new voices (the existing speech voices say the new lines) |
| 3.4 | Checkpoint saving and resume; the phone's Story app with replay | Changes to police, lighting, photo mode, clothing or controllers (other sessions) |

## 4.0 Assumptions

| # | Assumption |
| --- | --- |
| 4.1 | "After the existing ones" = after Act 4, "Last Light". Act 5 therefore opens only once Last Light is done, and chapters 1 to 4 each open after the matching crew heist (Corbel Savings, the Larkspur Transfer, Halvard & Crane, the Port Meridian Central Bank). The crew heists themselves still open as before (after the prologue), so players who already did them are not blocked |
| 4.2 | If the player got the "Last Light" ending (Tomas left behind), chapter 1 reveals he survived and brings him back, so all four can be in the new chapters. Players who saved him see nothing different |
| 4.3 | "Save at every chapter step" = an automatic save at every checkpoint of the new missions, with a Resume on the phone after loading. The game has never saved in the middle of a mission before; the rest of the game is unchanged `(Needs Discussion: should older missions get the same resume?)` |
| 4.4 | `game.crewSkills` comes from another branch and may not exist. The ending reads `game.crewSkills.loyalty` only if it is there (a number, a function or a per-person table, 0 to 1 or 0 to 100); anything else is ignored |
| 4.5 | The helicopter is shown on the board but switched off until a piece provides `game.heliGetaway`; a plan that asks for it falls back to the car and says so |

## 5.0 Constraints

| # | Constraint | How it was handled |
| --- | --- | --- |
| 5.1 | Several sessions edit shared files at the same time | Everything lives in new files; the only shared edit is a 4-line, commented block in `game.js`. The missions system is extended from the outside (its lists and functions are wrapped at start-up), not edited |
| 5.2 | No graphics card on the build machine | Tests run on the lite build with software drawing; the full build was boot-checked once (section 8.4) |
| 5.3 | Original content only | All names, places and lines are new. No characters, plot or lines from any other game |
| 5.4 | Old saves must still load | The new progress is kept inside the missions' existing save data (`state.c1`, `state.flags`), so no new save field and nothing to migrate |

## 6.0 Story outline

### 6.1 The plot in one paragraph

The money the four took from the banks was marked, not by the police but by **Corwin Ashgrove**, chairman of the Port Meridian Central Bank, who washed Councillor Marsh's money for years and now wants the crew working for him. **Silas Venn**, a fixer who cleans money, offers to help; **Inspector Delphine Hale** of the fraud squad offers a deal of her own. One of them sells the crew: whichever the player chose to trust. The last job is Ashgrove's private vault under the Civic Centre, the **Meridian Reserve**.

### 6.2 Chapters (Act 5, "Afterlight")

| # | Chapter | Opens after | Setup | What the player does | Choice (remembered) |
| --- | --- | --- | --- | --- | --- |
| 6.2.1 | 1 Marked Money | Corbel Savings | Phone call from Hester | Photograph a handover from a distance, tail the courier's car, photograph the building | Let Silas wash the marked money, or burn it |
| 6.2.2 | 2 Low Tide | The Larkspur Transfer | Meeting with Silas at the marina | Take a boat, run at a yacht and grab the float it drops, bring it to the quay, chase a photographer's car | Split the Larkspur money evenly, or take a heavier cut |
| 6.2.3 | 3 Glass Ceiling | Halvard & Crane | Phone call from Inspector Hale | Steal a window cleaners' van, climb Ashgrove's tower as Tomas, switch to Lena to cover him from the next roof, take the drive, lose the police | Who tipped off the police: believe Hale or Silas |
| 6.2.4 | 4 Blood Money | The Central Bank | Phone call from Hester | Get to the lock-up; **betrayal twist**: whoever you trusted takes the bags; hold off Ashgrove's men, chase the traitor's car | Let the traitor walk, or hand them to Hester |
| 6.2.5 | 5 The Last Board | Chapter 4 | All four meet at the old laundrette | Scout the Meridian Reserve: photograph the guard post, the storm drain and the loading bay | Should the last job be quiet or loud |

### 6.3 Prep jobs (Act 6, any order, at least one needed)

| # | Prep job | Opens on the board | Play |
| --- | --- | --- | --- |
| 6.3.1 | Under the Avenue | Way in: quiet, through the storm drain | Steal a utility truck, park it over the drain, set the charges below |
| 6.3.2 | Smoke and Mirrors | Way in: loud, with a distraction | Steal a fireworks lorry, hide it, fix charges to two substations |
| 6.3.3 | The Night Auditor (Lena) | Way in: inside job | Photograph the auditor, tail her home, lift her badge, copy it at a print shop terminal |
| 6.3.4 | Wheels and Water (Mara) | Way out: by boat | Take a fast boat and leave it at the canal mouth |

### 6.4 The final heist, "The Meridian Job"

| # | Stage | Location | Tunnel plan | Loud plan | Inside plan |
| --- | --- | --- | --- | --- | --- |
| 6.4.1 | Briefing | The laundrette | Scene with all four | Same | Same |
| 6.4.2 | The way in | Around the Civic Centre | Switch to Tomas, drill up from the drain | Switch to Dez, black out the district and set off the fireworks (police come), take the front door | Switch to Lena, walk in with the badge, open the corridor at the security desk |
| 6.4.3 | The vault | The Meridian Reserve | Tomas opens the vault: **slow motion** as the door swings | Same | Same |
| 6.4.4 | Ashgrove arrives | The vault | Scene, then hold off his guard (slow motion on the last one) | Same | Same |
| 6.4.5 | The way out | Hills (car) or open water (boat) | Switch to Mara; car: get in, lose 4 stars, reach the drop; boat: reach the boat, lose 3 stars, reach the pick-up | Same | Same |
| 6.4.6 | The ending | | Worked out from the crew's loyalty | Same | Same |

### 6.5 Endings

| # | Ending | When (loyalty score) | What happens |
| --- | --- | --- | --- |
| 6.5.1 | Open Water | 4 or more | The four leave together and buy a bar on an island |
| 6.5.2 | Four Roads | 0 to 3 | The money is split and they go four ways |
| 6.5.3 | Fault Lines | below 0 (or a heavier cut with low loyalty) | Dez walks off with an extra bag; the player's share is three quarters |

| # | Choice | Loyalty |
| --- | --- | --- |
| 6.5.4 | Burn the marked money / let Silas wash it | +1 / 0 |
| 6.5.5 | Even split / heavier cut | +2 / -3 |
| 6.5.6 | Spare the traitor / hand them over | +1 / +1 (changes Hester's last line: Ashgrove arrested, or on the run) |
| 6.5.7 | `game.crewSkills.loyalty` (if present) | -2 to +2 |

Who to trust (chapter 3) decides who betrays the crew in chapter 4; quiet or loud (chapter 5) is shown on the board as the crew's wish. `(Needs Discussion: should these two also move the loyalty score?)`

## 7.0 What changed

### 7.1 Files

| # | File | What it is |
| --- | --- | --- |
| 7.1.1 | `web/src/game/story/chapters_c1.js` | All the new content as data: 5 new people, Acts 5 and 6, the 5 chapters, 4 prep jobs, the final heist's steps, endings, loyalty table, take per plan, the unique car |
| 7.1.2 | `web/src/game/story/steps_c1.js` | Four new kinds of step: phone call (caller card in the corner, subtitles and voice, the player keeps moving, E skips a line), slow-motion moment, helicopter hook, ending |
| 7.1.3 | `web/src/game/story/index.js` | Puts the above into the missions system: the markers on the land and maps, the locks (crew heist first, a prep job first), checkpoint saving and Resume, what is next, the phone's Story app |
| 7.1.4 | `web/src/game/finale/index.js` | The final heist: which ways in and out are open, the plan, loyalty, the ending, the rewards |
| 7.1.5 | `web/src/game/finale/board.js` | The final heist's planning board (keyboard, mouse and gamepad, like the other boards) |
| 7.1.6 | `web/src/game/game.js` | 4 lines in a commented `WAVE C STORY` block: start the story piece |
| 7.1.7 | `web/test/story_c1.mjs`, `web/test/finale.mjs` | The two new tests (section 8) |
| 7.1.8 | `web/README.md` | A section "The story after Last Light" |

### 7.2 Rewards and after the game

| # | Reward | Detail |
| --- | --- | --- |
| 7.2.1 | Chapters | $4,000 to $9,000 and reputation each; prep jobs $1,200 to $1,500 |
| 7.2.2 | Final heist money | The take ($1.3 M loud, $1.6 M tunnel, $1.8 M inside) split four ways; the player's share is $325,000 to $450,000 (three quarters of it in "Fault Lines"), plus $25,000 |
| 7.2.3 | Property | A home (the first free one; for example "Penthouse, Coral Gables") |
| 7.2.4 | Unique car | "Afterlight GT": a supercar in brand yellow with navy wheels and full tuning, put in that home's garage (or parked beside the player if there is no garage space) |
| 7.2.5 | After the ending | The game carries on in free roam. The mission list shows the ending reached. Every mission can be replayed (replays pay a third and give no second car) |

### 7.3 Saving and the phone

| # | Feature | Detail |
| --- | --- | --- |
| 7.3.1 | Checkpoint save | Every checkpoint of a new mission keeps where the player was and the points of the mission, and saves the game automatically |
| 7.3.2 | Resume | After loading, a notification says a chapter can be carried on; the phone's Story app shows "Resume" (and a badge) and starts the mission again at that checkpoint |
| 7.3.3 | Story app | What to do next (including "do the crew heist first"), the chapters and prep jobs with their state and distance, a route to each, replay of finished ones, and replay of every older mission too |

## 8.0 Tests

### 8.1 `web/test/story_c1.mjs` (lite build)

| # | Check | Result | Detail |
| --- | --- | --- | --- |
| 8.1.1 | register | Pass | Acts, missions, markers, phone app; chapter 1 locked until Last Light and Corbel Savings |
| 8.1.2 | chapters | Pass | Each of the 5 chapters started, played through by script, saved, a new game started, the save loaded: done and its choice came back |
| 8.1.3 | choices | Pass | The other option of every choice also plays through; Tomas comes back after the Last Light ending |
| 8.1.4 | resume | Pass | Chapter 3 saved at its roof checkpoint (step 4), reloaded, resumed at step 4 and finished |
| 8.1.5 | prep | Pass | Each prep job plays through and opens its part of the board |
| 8.1.6 | phone | Pass | The Story app lists the chapters, shows Resume with a badge, replays a finished chapter |

### 8.2 `web/test/finale.mjs` (lite build)

| # | Check | Result | Detail |
| --- | --- | --- | --- |
| 8.2.1 | board | Pass | Only opened ways can be chosen; the helicopter is off; the marker opens the board; Start runs the job as planned; no prep job keeps it locked |
| 8.2.2 | plans | Pass | Tunnel/car, loud/boat, inside/car and tunnel/helicopter (falls back to car) all played through; crew switched (Tomas, Dez, Lena, Mara as the plan needs); slow motion fired |
| 8.2.3 | endings | Pass | Each ending from its choices; a loyal or sour `crewSkills` moves the ending; a malformed one is ignored |
| 8.2.4 | rewards | Pass | Money, a home, the car in its garage; free roam; a replay gives no second car; all of it after a save and load |

### 8.3 Regression (lite build)

Each test was run on this branch's lite build. Where something failed, the same test was run on a lite build of the base branch (`sbs-int-r10`, unchanged) to see whether the failure is new.

| # | Test | This branch | Base branch | Verdict |
| --- | --- | --- | --- | --- |
| 8.3.1 | `reload` | Pass (exit 0) | not needed | OK |
| 8.3.2 | `missions` | 6 of 6 (exit 0). The first run failed "starts": the new phone-call step had no place or route, and this test asks every mission's first objective for both. Fixed: the call now routes to the next objective while it plays | not needed | OK |
| 8.3.3 | `heists` | 7 of 8 on the first run, 8 of 8 on a rerun of the failing check | Same check fails the same way ("the job did not reach the getaway: Into the bank") | Existing, intermittent; not caused by this work |
| 8.3.4 | `crew4` | 5 of 6 (quiet, armoured, revive, switch, orders, save run; "quiet" fails: the AI does not tie up the guard). The first run was cut off by my 30-minute cap, so 8 checks there did not really run | 4 of 6 on the same checks ("quiet" and "orders" fail) | Existing (the crew AI's fights are random, as the round 8 report says); not caused by this work |
| 8.3.5 | `crewcall` | 6 of 7 ("getaway": the AI escape lost the stars in 0 of 3 runs) | not run | Known open item from the round 9 report (its section 10.0); not caused by this work |
| 8.3.6 | `phone` | Pass on the messages part when rerun. The first run failed because the test lists the apps it allows by name, and the new Story app was not in that list. Added "story" to it (a one-word change in `web/test/phone.mjs`, as earlier pieces did for theirs). Two message checks failed once because a random job message arrived just after the test's own message | 1 failure on the base build too ("the open mission did not announce itself with a waypoint") | OK after the test update; the message checks are timing-sensitive |
| 8.3.7 | `stores` | Pass (exit 0) | not needed | OK |
| 8.3.8 | `keys` | Pass (exit 0) | not needed | OK |

### 8.4 Full build

| # | Item | Result |
| --- | --- | --- |
| 8.4.1 | Assets | `node web/tools/fetch_assets.mjs --profile full`: 176 assets, exit 0 |
| 8.4.2 | Build | `node web/build.mjs`: 87.3 MB, exit 0 (no memory trouble) |
| 8.4.3 | Boot check | `reload` on the full build: the game starts, saves and continues twice, passed. `story_c1 register` on the full build: the new acts, missions, markers and phone app are there, passed |

## 9.0 Pictures

Taken by `NH_SHOTS=web/test/shots/c1-story node web/test/finale.mjs shots` (lite build, software drawing, so the picture is plainer than on a graphics card).

| # | Picture | What it shows |
| --- | --- | --- |
| 9.1 | `web/test/shots/c1-story/board.jpg` | The final heist's board: the way in (inside job chosen, loud locked with "Prep job first"), the crew's wish from chapter 5 |
| 9.2 | `web/test/shots/c1-story/call.jpg` | Chapter 1 opening: Hester's phone call (caller card at top right, subtitle with her name), the chapter title, the tip, the route already set |
| 9.3 | `web/test/shots/c1-story/photo.jpg` | Chapter 1's photo step: the objective line and the marker for the handover |
| 9.4 | `web/test/shots/c1-story/ending.jpg` | The end screen: the home, the ending "Open Water", the take and share, the Afterlight GT in the garage, free roam |
| 9.5 | `web/test/shots/c1-story/phone_story.jpg` | The phone's Story app after the ending: every chapter offered for replay |

## 10.0 Open questions

| # | Question |
| --- | --- |
| 10.1 | Chapters 1 to 4 need their crew heist done first, but the crew heists open long before Act 5. Should the crew heists instead wait for Act 5, so the story reads in order? `(Needs Discussion)` |
| 10.2 | Resume after a load is offered for the new missions only. Extend it to the older missions? `(Needs Discussion)` |
| 10.3 | The helicopter getaway is a stub: the wave C helicopter piece should provide `game.heliGetaway.start({ from, to, done })`; the board then offers it with no other change `(Needs Discussion: confirm the interface with that session)` |
| 10.4 | Should "who to trust" and "quiet or loud" also change loyalty, or stay story-only? `(Needs Discussion)` |
| 10.5 | The new lines use the existing computer voices; recorded or better voices would help the phone calls `(Needs Discussion)` |
| 10.6 | Script play-throughs move the player between steps instantly; how hard each mission feels by hand (timers, enemy accuracy) needs a person to play it `(Needs Discussion: a play-test pass)` |
| 10.7 | The first commit on this branch still carries an automatic attribution line naming the assistant's model, against the "no model names in commits" rule; rewriting it needs a force-push, which was not allowed from this session `(Needs Discussion: amend it when merging, or leave it)` |
