# Report: the phone (`sbs-phone`)

## 1.0 Branch

| Item | Value |
| --- | --- |
| Branch | `sbs-phone` (from `main` at `dac792d`), pushed to origin |
| Last commit | the commit that holds this report, titled "The phone: the reviewer's ten findings fixed; README and report." (see `git log -1 origin/sbs-phone`) |
| Files added | `web/src/game/phone.js`, `web/src/game/phone/` (`kit`, `map`, `contacts`, `services`, `messages`, `jobs`, `weather`, `bank`, `camera`, `radio`, `stats`), `web/test/phone.mjs`, this report |
| Files touched | `web/src/game/game.js` (7 hook lines), `web/src/core/input.js` (the key and the d-pad), `web/src/index.html` (the phone's elements beside the wheels, one HUD mark, three rows of key help), `web/src/style.css` (one block at the end), `web/README.md` (key table, a row in "What is in it", a row in the list of tests, the section "The phone") |
| Nothing outside `web/` | except this file |

## 2.0 What was built, and how it plays

### 2.1 Taking it out

| Step | What the player does | What happens |
| --- | --- | --- |
| 2.1.1 | Presses **T** (gamepad: holds the d-pad up for a third of a second), on foot or in a car | The phone slides up in the bottom right corner in the game's colours. The world runs at half speed. The character holds a handset (both hands on foot, in the right hand at the wheel). The mouse is set free |
| 2.1.2 | Arrows or W A S D (or the mouse, its wheel, the d-pad, the left stick) | The highlight moves over the nine apps |
| 2.1.3 | Enter (a click, A) | The app opens. Backspace (B) goes back; on the home screen it puts the phone away |
| 2.1.4 | T again, or Esc | The phone goes away, the mouse is captured again |
| 2.1.5 | Is shot, arrested or downed, or a mission's scene starts, or another screen opens | The phone goes away by itself |
| 2.1.6 | Presses T where the character wheel is refused (in the air, three stars or more, a race or taxi shift, the range, half way into a car, a burglary or mini-game, a mission, a cab ride) | Refused, with the same reason on screen that the character wheel gives |

### 2.2 The apps

| App | What it shows | What choosing does |
| --- | --- | --- |
| Map | The nearest of about thirty kinds of place (gun shop, hospital, body shop, garage, dealers, shops, banks, races, taxi ranks, jobs ...) with name and distance, kept up to date once a second | Sets the waypoint |
| Contacts | The other three characters with what they are doing; Harbor Cabs, Kerbside Recovery, Meridian Ambulance; contacts other pieces add; the last calls | A character: Call (a spoken line in their own voice with a subtitle, the phone at the ear) and the way to them. A service: see 2.3 |
| Messages | The inbox, unread ones marked | Opens the text and marks it read; "Set the waypoint" when it names a place; Delete |
| Jobs | The nearest activity of thirty kinds with distance and the player's best | Sets the waypoint |
| Weather | Now and the next six hours for the three counties | |
| Bank | Money now, the last twenty sums in and out with what they were for; property income if `game.property` exists | Collect |
| Camera | Take a photo, Take a selfie, a gallery of twelve | The viewfinder: the HUD hides, the mouse looks, the wheel or W S zoom to 5x, F turns the lens to the face, Enter or a click takes it. A photograph: Download, Delete |
| Radio | The five stations and Off | The station plays through earphones on foot |
| Stats | Save now; progress; the four characters' numbers | Saves into the autosave slot and says so |

Messages arrive by themselves: every mission or heist that opens sends a text from its giver with the way to its start (one every 24 seconds at most, the story first); "Meridian Life" sends a tip about something untried within 900 m every four to five minutes; the services send receipts. Each raises a mark on the HUD ("2 new messages T"), a count on the Messages icon, a notification and a buzz.

### 2.3 The services

| Service | Step by step | Price |
| --- | --- | --- |
| Harbor Cabs | Call it on foot. A yellow taxi drives up to the nearest kerb (clear of cars that stand there). **E** beside it gets in. The phone asks "Where to?": a click on the big map, the waypoint, home, or the nearest place of each kind. It shows the distance by road and two prices. "Ride there": the cab drives, the camera follows; Space skips the rest, F gets out early. "Skip the ride": a fade, and the cab is there. The player gets out on the kerb side with a receipt | $10 and $3 per 100 m; half as much again to skip |
| Kerbside Recovery | Call it away from your car. Seven seconds later the car stands at the nearest kerb | $90 |
| Meridian Ambulance | Call it when hurt and not wanted. Five seconds later health is full | $150 |

Every refusal (not hurt, wanted, no money, the car is right here ...) is said on screen.

### 2.4 Keys: what clashed and how it was settled

| Key | Before | Now |
| --- | --- | --- |
| T | an hour earlier (a debugging key) | the phone |
| [ and ] | nothing | an hour earlier, an hour later |
| Y | an hour later | unchanged |
| D-pad up (gamepad) | lights in a car, fire mode on foot, on press | the same on release (a tap); held: the phone |
| Up arrow | walking and driving | unchanged (it was not free) |

The Controls screen and the README's key table say so.

### 2.5 For the other pieces

`game.phone.addApp({ id, name, icon, open(el) })`, `game.phone.notify({ from, text })` and `game.phone.addContact({ id, name, role, call() })` are implemented as specified (details and extras in the README: `open` may return a function or `{ close, tick, key }`; `notify` takes `wp` for a waypoint; `phone/kit.js` has `row()` for rows that can be chosen). Guarded links: `game.property.list()` / `collect(id)` in the Bank; `game.style.openWardrobe()` as a "Wardrobe" icon on the home screen when the clothing piece is there and has not added an app with the id `wardrobe` or `style`. Saved under the one key `phone`; a save without it loads with an empty phone.

## 3.0 What it costs

Measured in the lite build with software rendering by `web/test/phone.mjs cost` (script time: the mean of 20,000 calls of the phone's per-frame code).

| State | Script time a frame | Draw calls | Shader programs | HTML written |
| --- | --- | --- | --- | --- |
| Put away | 0.2 to 0.4 microseconds | 0 | 0 | only the HUD mark when the number of unread messages changes |
| Out, home screen | 0.5 to 0.8 microseconds | +1 for the handset where the figure is drawn; with a gun in hand it replaces the gun, so 98 and 98 were measured | 0 new (109 on the title screen, at the start of play and after the whole test: the handset uses the guns' material) | the screen once; the clock when the minute changes |
| Out, Map | 2.6 to 3.1 microseconds | the same | 0 | changed distances, once a second |
| Out, Messages | 0.2 to 0.5 microseconds | the same | 0 | the list when a message arrives |
| Weather's screen | 2.7 to 5.2 ms when it opens and every thirty seconds while it shows (the HUD's own forecast line: 0.06 to 0.12 ms every four seconds) | | | the whole screen |
| A photograph | one more drawing of the frame and two JPEGs, once | | | |

No allocation per frame in either state (the heap did not move over 20,000 calls with the phone away). Nothing of the phone runs while it is away except three timers.

## 4.0 Tests

Lite build (`web/dist/SBS-SandboxSimulator-lite.html`), software rendering.

| Test | Exit code | Note |
| --- | --- | --- |
| `web/test/phone.mjs` (all eleven parts) | 0 | about five minutes; pictures of every screen were looked at |
| `straight.test.mjs` (node) | 0 | |
| `uicheck.mjs` | 0 in 3 runs of 4, 1 once | (Needs Discussion) see 6.0, item 6.13 |
| `reload.mjs` | 0 | run again after the last fixes |
| `wave3.mjs` | 0 | run again after the last fixes |
| `missions.mjs` | 0 | run again after the last fixes |
| `glass.mjs` | 0 | before the reviewer's fixes (they touch only the phone's files) |
| `weather.mjs` | 0 | the same |
| `audio.mjs` | 0 | the same |
| `music.mjs` | 0 | the same |
| `activitymap.mjs --strict 1` | 0 | the same |
| `skyflash.mjs verylow` | 0 | the same |
| `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | 0 in 8 runs of 11, 1 in 3 | (Needs Discussion) see 6.0, item 6.1 |

The full build was also made (`node web/tools/fetch_assets.mjs` worked here: 99 assets, then `node web/build.mjs`, 45.8 MB) and the handset was looked at in a skinned character's hands on foot. The tests above were not run on the full build (it renders far slower here).

## 5.0 The reviewer

A fresh reviewer ran the lite build with its own Playwright scripts (real keys, clicks, wheel, a stand-in gamepad) and confirmed ten defects. All ten are fixed.

| No. | Defect it confirmed | Fix |
| --- | --- | --- |
| 5.1 | Tips advertised "Robbery in progress" encounters (a misspelt kind) | the kind is spelt right |
| 5.2 | A mechanic or ambulance called by one character arrived for, and charged, the character switched to | the call is dropped, uncharged, if another character is played when it arrives |
| 5.3 | A held Enter repeated: it deleted messages and rang thirteen times | a repeat of Enter or Backspace is ignored |
| 5.4 | "Pick a place on the big map" stayed armed after Back to title: the next game's map click resumed instead of setting a waypoint | the handler is removed when the services are reset |
| 5.5 | A save with a negative tip counter stopped the game after 20 s, every time | the counter is made safe on load and on use |
| 5.6 | T with the character wheel open switched character | the wheel is shut without switching |
| 5.7 | The cab's prompt and the game's own prompt were both written every frame | the cab's prompt goes through the game's one write |
| 5.8 | The earphones were saved but not the station | the station is saved and restored |
| 5.9 | Two placeholders left in the committed README | filled in |
| 5.10 | A waiting cab could be boarded with stars | refused with the reason on screen |

It found working: the keys, mashed and odd input in all nine apps, the viewfinder interrupted nine ways (HUD, field of view, camera mode and mouse all restored), the cab interrupted at every stage (stolen, cancelled, the player killed, a new game mid-ride), saves across a page reload, character switches, the radio in and out of cars, the gamepad, and no HTML written while the phone is away.

## 6.0 Not done, simplified, not verified

| No. | Item | Detail |
| --- | --- | --- |
| 6.1 | `crimes.mjs` (Needs Discussion) | One check (the wanted level 24 seconds after a car is blown up must be 2 or more) failed in 3 of 11 runs on this branch (it read 1) and in none of 6 runs on `main` (2 or 3). The level depends on random police and witness timing on both. I found nothing in the phone's code that touches the police, and the sample is too small to tell chance from cause. It could not be ruled out |
| 6.2 | The cab's driving | The missions' simple route follower with a little care added (holds back behind traffic, steers round a standing car, is turned round in its road at a cut when the way leads back). It does not read traffic lights, cuts corners and can get wedged: after 25 seconds stuck it skips to the destination at no extra charge |
| 6.3 | Inside the cab | Nobody is drawn inside; the player's figure is hidden for the ride. The weapon panel stays on the HUD |
| 6.4 | Calls | One spoken line per call; no conversation, no meeting up. Nobody has listened to the voice or the buzz: the line was checked as queued with its subtitle |
| 6.5 | The bank's labels | What a sum was for is worked out from what the game is doing when the money changes (a shop, a mission, a job, the district), not told by the system that paid it |
| 6.6 | During missions | The phone is refused during a whole mission (the character wheel's rule, as asked), so the camera app does not help with a mission's photograph step |
| 6.7 | The handset in the full build | It was sized for the lite build's block hands; in a skinned hand it sits a few centimetres off the palm, between the two hands. Seen on foot only |
| 6.8 | Slow-down | "Slowed a little" was read as half speed (the weapon wheel is 15 %) |
| 6.9 | Photographs in the save | Small copies (256 pixels wide); after a load the gallery and Download give those. The 960-pixel ones live in memory only |
| 6.10 | Speed on the owner's laptop | Costs were measured on the build machine with software rendering, not on an Intel HD 620. The cost of taking a photograph (one more frame drawn, two JPEGs) was not measured |
| 6.11 | `game.property`, `game.style` | The guarded links were written against the agreed interface; neither piece exists on this branch, so they were not run |
| 6.13 | `uicheck.mjs` (Needs Discussion) | Failed once in four runs: three notifications it expects on screen together were not all there when it looked (they last 3.5 seconds; the machine was busy). It passed before and twice straight after. Probably timing, not shown to be |
| 6.12 | Reviewer's suspicions, not reproduced | A viewfinder zoom carried into a screen the car rolls into; the cab passing through a mission trigger with the player on board; in a real browser, Esc from a captured viewfinder possibly leaving the mouse free until the next click |
