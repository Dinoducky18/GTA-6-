# Report: Street events and reputation (branch `sbs-r11-events`)

## 1.0 Summary

| Item | Status |
| --- | --- |
| 1.1 What was asked | The city should feel alive: things happen round the player without a mission, the player chooses what to do, and helping or harming changes a reputation that matters later |
| 1.2 What was built | A "director" that starts street events near the player when nothing else is going on; 13 event types, each with a start, two choices (keys E and G) plus walking away, and an outcome; a reputation (Hero / Neutral / Feared) that changes how people, shops, the police and gangs treat the player and what the town posts in the social feed; a setting (Off / Few / Normal / Many); map blips and on-screen hints |
| 1.3 Where | New folder `web/src/game/events/` (3 files, about 1,420 lines); 2 one-line hooks in shared files (`game.js`, `phone/stats.js`) and one line in the phone test; new test `web/test/street_events.mjs`; a README section |
| 1.4 Branch | `sbs-r11-events`, made from `sbs-int-r8`; pushed; no pull request |
| 1.5 Overall | Working and tested by script: all 13 events start, both choices end correctly with the right change of reputation, saving and loading work, and nothing starts during missions or phone calls. Script time is small (section 7.0). Regressions: 7 pass (one after a fix); `phone` fails on checks that also fail without this work; `smoke` ran out of time (section 8.2) |

## 2.0 Purpose

| # | Item | Detail |
| --- | --- | --- |
| 2.1 | Purpose | Make the world react round the player between missions, give small moral choices, and remember them as a reputation that comes back in later play |
| 2.2 | Who benefits | The owner and players: something to do while driving or walking about, with consequences |

## 3.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 3.1 | The director (when, where, which event) | New 3D models, animations or voice recordings (the game's existing people, cars, speech and animals are used) |
| 3.2 | 13 event types with two choices each | Changes to the police, crime, phone or social systems themselves (only small "wrappers" round them) |
| 3.3 | Reputation, its effects and its display | The existing "encounter places" of the map (they keep working beside the new events) |
| 3.4 | Setting, blips, hints, saving | Files owned by the other sessions running at the same time |
| 3.5 | Test, pictures, README, this report | |

## 4.0 Assumptions and constraints

| # | Type | Detail |
| --- | --- | --- |
| 4.1 | Assumption | "Never during missions, heists, races, phone calls or cut-scenes" also means: not during a job shift, a burglary, on the shooting range, inside a building, while getting into a car, while down, while a cab booked on the phone is coming or driving, and not while wanted by the police |
| 4.2 | Assumption | An event already running ends quietly (no reputation change) if a mission, race, job or phone cab ride starts |
| 4.3 | Assumption | Reputation runs from -100 to +100: Hero from +25, Feared from -25, Neutral between. It belongs to the save, not to one of the four characters `(Needs Discussion)` |
| 4.4 | Assumption | Joining a crime (robbery, armoured van, blocking the police) is reported to the police like the same crime done any other way |
| 4.5 | Constraint | No graphics card in the build machine: frame rate means nothing here, so script time per frame was measured instead |
| 4.6 | Constraint | Other sessions work in parallel: new files only; two one-line hooks in shared files, both commented |
| 4.7 | Constraint | Original content only: every line people say and every post is new; no names or story from any existing game |

## 5.0 What changed

### 5.1 Files

| # | File | Change |
| --- | --- | --- |
| 5.1.1 | `web/src/game/events/index.js` (new) | The director, the reputation, the setting row, the map category, and the hooks into shops, police, pause screen and phone |
| 5.1.2 | `web/src/game/events/kinds.js` (new) | The 13 event types and what they share (making people and cars, finding a kerb, getting someone into the car) |
| 5.1.3 | `web/src/game/events/lines.js` (new) | What people say and the feed posts (all original) |
| 5.1.4 | `web/src/game/game.js` | One import line and one install line, commented |
| 5.1.5 | `web/src/game/phone/stats.js` | One line: "Reputation" in the Stats app, commented |
| 5.1.6 | `web/test/street_events.mjs` (new) | The test (section 8.1) |
| 5.1.7 | `web/test/phone.mjs` | One commented line: the list of apps may include the new Street app |
| 5.1.8 | `web/README.md` | New section "Street events and reputation" |

### 5.2 How the director decides

| # | Rule | Detail |
| --- | --- | --- |
| 5.2.1 | How often it looks | Every 2 seconds, only when no event is running (or fewer than the limit) |
| 5.2.2 | Setting | Off: never. Few: about one every 5 minutes. Normal: a gap of 140 s after each event. Many: a gap of 55 s, two at a time. After loading a game the first one waits 150 s (Few 300 s, Many 60 s) |
| 5.2.3 | Place | The district under the player: the city (Meridian County), the Miami quarter, the suburbs, the Keys, the Everglades, the rural county. Each event lists where it can happen |
| 5.2.4 | Time and weather | Street races and gang fights mostly at night; tourists and bag snatches by day; crashes and ride requests more often in the rain, races much less |
| 5.2.5 | On foot or driving | Each event lists which: a ride request needs a car, a lost tourist needs the player on foot |
| 5.2.6 | Distance | Starts 25 to 110 m away, ahead of the player, where it can be seen |
| 5.2.7 | Left alone | Dropped 380 m away or when its time runs out (40 to 90 s); counts as "walked past" |
| 5.2.8 | Same kind | The same kind is not picked again for 4 minutes |
| 5.2.9 | Reputation | A feared player meets fewer people asking for help; a hero meets a little more trouble |

### 5.3 The 13 events

| # | Event | Where / when | E | G | Walk away |
| --- | --- | --- | --- | --- | --- |
| 5.3.1 | Store robbery | City, Miami, suburbs, Keys | Stop it: the robber turns his gun on you; bring him down. +8, $200 | Join in: your cut of the till ($300-700), a robbery on the record (stars). -10 | He runs off |
| 5.3.2 | Crash, someone hurt | Any road; more in rain | Call an ambulance (the phone goes to the ear); it arrives in 12 s. +4 | Drive them to hospital: they get into your car, a timed drive. +8, $120 and more | -2 |
| 5.3.3 | Police chase passing | Driving | Join: stop the getaway car (ram, box in, shoot tyres). +6, $400 | Block the police: one star, the driver pays you $350 and texts thanks. -6 | Nothing |
| 5.3.4 | Street race at the lights | Driving slowly; mostly at night | Race for a bet to a ring 500-850 m away; win or lose the bet. -1 | Wave them off | Nothing |
| 5.3.5 | Ride wanted | Driving | Give the ride: they get in, talk on the way; fare and a tip for time left. +3 | Drive off (they shout) | Nothing |
| 5.3.6 | Bag snatch | On foot, by day | (Catch the thief, pick up the bag) give it back: +5, $60 | Keep it: the cash, a crime report. -5 | Thief escapes |
| 5.3.7 | Breakdown | Driving | Push the car with yours to a ring 45 m on. +4, $80 | Rob the driver: wallet, a mugging report. -6 | Nothing |
| 5.3.8 | Gang fight | City, Miami; mostly at night | Call the police: a patrol car arrives, they scatter. +3 | Wade in: fight them (two, or all four for a hero). Feared players: they back off. -4 / -2 | They disperse |
| 5.3.9 | Lost tourist | On foot; Miami, Keys, city | Help them: a $20 tip. +2 | Send them the wrong way. -2 | Nothing |
| 5.3.10 | Hit-and-run | City, Miami, suburbs | Chase the driver and stop the car. +6, $300 | Stay with the victim, call the ambulance. +4 | -1 |
| 5.3.11 | Armoured van robbery | City, Miami, by day | Stop both armed robbers. +10, $600 | Grab the cash bags ($1,500-2,500), a robbery on the record; the robbers turn on you. -10 | They leave |
| 5.3.12 | Alligator on the road | The Everglades | Move it along: it walks back into the swamp. +2 | Take a selfie: posted to the feed; it may snap at you. 0 | Nothing |
| 5.3.13 | Boat in trouble | The Keys | Call the coast guard. +3 | Go out to it (swim or take a boat, within 12 m). +6, $150 | Nothing |

### 5.4 Reputation and what it changes

| # | What | Hero (+25 and up) | Feared (-25 and below) |
| --- | --- | --- | --- |
| 5.4.1 | People | Passers-by thank you now and then | Passers-by back away and say so |
| 5.4.2 | Shops | 10 % back at the stores | 5 % back (the cashier is nervous) |
| 5.4.3 | Police | Speeding and car-theft reports ignored half the time | Every car theft is reported, even with no witness |
| 5.4.4 | Gangs | In a gang fight all four come at you | They recognise you and back off |
| 5.4.5 | Events | A little more trouble to deal with | Fewer people ask for help; bystanders scatter when an event starts |
| 5.4.6 | Social feed | Townspeople post about good deeds | Townspeople post about bad deeds |
| 5.4.7 | Shown in | The phone's new "Street" app (standing, a bar, helped / harmed / walked past, the last 8 deeds), the Stats app, the pause screen | Same |
| 5.4.8 | Change of tier | A large "HERO" / "FEARED" on screen and a phone message | Same |
| 5.4.9 | Saved | With the rest of the progress; an old save starts Neutral | Same |

## 6.0 How to play it

| Step | What the player does |
| --- | --- |
| 6.1 | Play normally (drive or walk round). Street events are on by default (Normal). Settings, Game, "Street events" changes it |
| 6.2 | When one starts: a line in the middle of the screen, a notification on the right, an orange blip on the minimap and an arrow over the person or car concerned |
| 6.3 | Go near it. The prompt at the bottom shows the choice, for example "E: stop it (G: join in)" |
| 6.4 | Press E or G, or just carry on (walk away) |
| 6.5 | Follow the instruction (bring the robber down, stop beside the injured person, push the car to the yellow ring ...) |
| 6.6 | The outcome: money, a message, the reputation change in a notification, sometimes a post in the Feed app |
| 6.7 | See your reputation: phone (T), "Street" app; or the pause screen |

## 7.0 Cost (script time per frame)

Measured by `street_events.mjs cost` on the lite build, software rendering on the shared build machine, 200 frames each. A real computer is faster; the frame budget at 60 fps is 16.7 ms.

| # | Situation | Average | Highest single frame |
| --- | --- | --- | --- |
| 7.1 | No event running (a timer) | 0.004 ms | 0.1 ms |
| 7.2 | Crash (smoke puffs, an injured person) | 0.04 ms | 0.5 ms |
| 7.3 | Gang fight (four people, punches, shouts) | 0.07 ms | 6.4 ms |
| 7.4 | Police chase (the police AI driving two patrol cars and the getaway car) | 0.17 ms | 8.3 ms |
| 7.5 | Nothing far away | Nothing runs for an event not near the player; it is dropped at 380 m | |
| 7.6 | Draw calls | None added: the arrows are the jobs' existing instanced arrows, the cash bags their existing sacks, people and cars the game's own pools | |

The occasional single slow frame (7.3, 7.4) was not traced. It is most likely the first spoken line (the speech code) or the police route-finder working out a path, both shared code that other parts of the game call in the same way `(Needs Discussion)`.

## 8.0 Tests

### 8.1 The new test: `node web/test/street_events.mjs`

| # | Part | What it checks | Result |
| --- | --- | --- | --- |
| 8.1.1 | Start-up | The system is installed; the setting defaults to Normal; the settings form has the row | Pass |
| 8.1.2 | kinds | Each of the 13 events is forced near the player and starts (with a blip); both choices are taken; the event's own code sees the outcome and ends it; reputation goes the expected way (26 cases) | Pass, all 26 |
| 8.1.3 | kinds | The town posts in the feed about the player's deeds | Pass (21 posts in one run) |
| 8.1.4 | keys | A robbery stopped with the real E key: the hint shows, the robber turns hostile, knocked down = stopped | Pass |
| 8.1.5 | rules | Nothing starts during a mission; a mission starting ends a running event; nothing during a phone call; nothing with the setting Off; the 140 s cool-down holds; one starts by itself when allowed; one at a time on Normal | Pass |
| 8.1.6 | rep | Tiers; a hero let off speeding about half the time; a hero pays $90 for a $100 item; the pause screen and the phone app show it | Pass |
| 8.1.7 | save | Reputation, counts and the log come back after save and load; rubbish or nothing in a save loads as Neutral | Pass |
| 8.1.8 | cost | Section 7.0 | Pass |
| 8.1.9 | shots | The pictures in section 9.0 | Done |

How the "physical part" is tested: the player's own actions (shooting the robber, driving to the hospital, pushing the car) are stood in for by each event's `solve()`, which does what the player would do (knocks the robber down, moves the car to the hospital). The event's own code then has to notice it and end correctly. Driving and fighting through every event by hand with the keyboard was not done (one robbery was done with the real E key) `(Needs Discussion)`.

### 8.2 Regression (lite build; full build for boot)

| # | Test | Result | Notes |
| --- | --- | --- | --- |
| 8.2.1 | `reload` (full build) | Pass | |
| 8.2.2 | `missions` | Pass | |
| 8.2.3 | `social` | Pass | |
| 8.2.4 | `stores` | Pass | Also covers buying, which the shop discount wraps |
| 8.2.5 | `heists` | Pass | |
| 8.2.6 | `crimes` (`NH_SMALL=1 NH_NOSHOTS=1`) | Pass | |
| 8.2.7 | `uicheck` | Pass (after a fix) | It first failed: a street event started a minute into the test and got in the way of its shooting check (the base build passed). Fixed by waiting longer after loading before the first event (Normal: 150 s; Few: 300 s; Many: 60 s); passes now |
| 8.2.8 | `phone` | Fails, with failures that are not caused by this work `(Needs Discussion)` | The test is unstable and fails a different check on each run. On the base build: "Find My" (1 failure). With street events switched off: "Find My" and the mission message (2). On this branch: the mission message arriving out of order (3 checks of the same cause). One real conflict was found and fixed: an event could block the cab booked on the phone; now no event starts while a cab is booked, and a running one ends. Also changed: the test's list of apps allows the new Street app (one commented line in `phone.mjs`) |
| 8.2.9 | `smoke` | Did not finish in 30 minutes | Ran out of time, as allowed ("if it runs in time"). The failures it reached were automatic picture quality and losing the mouse capture: nothing to do with street events |
| 8.2.10 | `street_events` (new) | Pass | All parts; the start-rule and crash parts were run again after the last change |

## 9.0 Pictures (`web/test/shots/r11-events/`, 1280x720 JPEG, lite build)

| # | File | What it shows |
| --- | --- | --- |
| 9.1 | `01_robbery.jpg` | A store robbery starting: the hint line, the notification, the robber's line in the subtitles |
| 9.2 | `02_crash.jpg` | A crash: the car with its bonnet up and smoke, the injured person on the road, the arrow |
| 9.3 | `03_gang_fight.jpg` | Two crews squaring up on the pavement |
| 9.4 | `04_armoured_van.jpg` | An armoured van being robbed, the guard down |
| 9.5 | `05_breakdown.jpg` | A broken-down car, the driver waving |
| 9.6 | `06_phone_street_app.jpg` | The phone's Street app, the "HERO" banner and the reputation notification |

The pictures are of the lite build (simple shapes); the full build shows the same scenes with its detailed people and cars. The folder is normally ignored by git; these six were added on purpose (916 KB).

## 10.0 Open questions

| # | Question | Why it matters |
| --- | --- | --- |
| 10.1 | Should reputation be per character (the four playable characters) instead of one for the whole save? `(Needs Discussion)` | Today one character's deeds change how people treat all four |
| 10.2 | Are the reward and reputation sizes right (for example +10 / $600 for stopping a van robbery, -10 for joining a robbery)? `(Needs Discussion)` | Balance; easy to change in one table |
| 10.3 | Should "Normal" be more or less frequent than one event every two to three minutes? `(Needs Discussion)` | How busy the city feels |
| 10.4 | The occasional single slow frame (6-8 ms) during a gang fight or chase was not traced to its cause `(Needs Discussion)` | Most likely shared speech or police route code; worth a look on a real laptop |
| 10.5 | The "boat in trouble" is an empty boat drifting offshore (nobody visible on board); the person is heard, not seen `(Needs Discussion)` | Looks simpler than the others |
| 10.6 | The armoured van is a grey box truck (the game has no armoured cash van model) `(Needs Discussion)` | A proper model could come from the vehicle session |
| 10.7 | Nobody has listened to the new spoken lines on a real machine; they are queued like the other townsfolk's lines and shown as subtitles | Voice quality |
| 10.8 | Real-GPU frame rate was not measured (no graphics card here); no draw calls were added, and script time is in section 7.0 | Standing rule 3 |
| 10.9 | The new hurricane session (`sbs-r11-storm`) may want to switch street events off during a storm; today rain and storms only make some events rarer `(Needs Discussion)` | Coordination at integration |
