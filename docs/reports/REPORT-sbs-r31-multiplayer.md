# REPORT: sbs-r31-multiplayer — smoother multiplayer, the essentials, and the `mp` pack (round 31)

Written for the owner: tables first, plain words, decimal numbering. Items that need an owner decision are marked **(Needs Discussion)**.

**Branch.** `sbs-r31-multiplayer`, from `main` 50c6a9e (with the round 31 rules commit fdbacf1). Nothing was pushed to `main`; no pull request.

## 1.0 Summary

| # | Owner's ask | Result |
| --- | --- | --- |
| 1.1 | Smoother movement of friends' cars and figures | **Done.** A jitter buffer that adapts to the line, curved paths, gentle corrections instead of snaps. On a simulated 100-250 ms line with 1-5 % loss: **snaps per minute 10-24 → 0.3-2; worst single-frame jump 0.7-1.4 m → 0.2 m** (3.1) |
| 1.2 | Smaller, smarter updates | **Done.** Only what changed is sent, nearest first: **71 % fewer bytes** per joiner (15.5 → 4.5 KB/s for 5 players + 24 traffic cars); an average update of **46-52 bytes** in the browser test |
| 1.3 | One clock for everyone | **Done.** Each joiner knows the host's clock (13 ms worst in the unit test; 4-74 ms in the browser test where pages answer between slow software frames). Used for the time of day, race countdowns and checks |
| 1.4 | Lag compensation for hits | **Done for race checkpoints** (players cannot hit each other in this game, by design). The host checks each claimed checkpoint against where that player really was at the claimed moment: a real pass accepted, a false claim 50 m away refused (3.2) |
| 1.5 | Connection-quality indicator | **Done.** Four bars and the round trip, top right in a session; each player's line in the host's list |
| 1.6 | Prediction and correction for your own car | **Done, in the form this game's design allows** (2.3): your own car has no input delay at all; the host corrects it where the host decides (the race grid), eased in over a third of a second |
| 1.7 | Reconnect after a drop | **Done.** A joiner whose line drops comes back by itself with the room code, in their own place (same number and colour): **17-18 s** after a 10 s cut in the test |
| 1.8 | Host migration | **Done (Needs Discussion on the details, 5.3).** When the host leaves, the player who joined first becomes host on the same room code and the others come back by themselves: **9 s** in the test |
| 1.9 | Join in progress | **Done.** A newcomer gets players, cars, clock, weather, lobby and the running mode; joined a running co-op job in the test |
| 1.10 | Lobby (ready, car, mode) | **Done.** Ready, car choice, outfit (with the pack); the host picks free roam, a race or a co-op taxi job |
| 1.11 | Modes from existing activities | **Done.** Races = the game's own street races (grid, synchronised GO, live standings); co-op = the game's own taxi shift with pooled fares |
| 1.12 | Shared world state | **Done.** Time and weather from the host (as round 30, now on the host's clock); **traffic shared near the host**: joiners see the host's cars where the host has them |
| 1.13 | r30 multiplayer test reliable | **Much more reliable: 9 of the last 10 runs passed (the last 5 in a row)**, was 2 of 3. Causes: the host's car started wherever the last step left it, and a traffic queue could hold it. One rare stall remains unexplained and is now logged (3.4) |
| 1.14 | Safety rules | **All kept** (2.6). Added: a host can make a **New room code** so a removed player cannot come back |
| 1.15 | Mini | Works: a Mini player joined, raced, dropped and reconnected, and became the new host in the test. A Mini **host** takes 4 players (host + 3) **(Needs Discussion)**; Mini updates carry at most 16 entities and 8 shared traffic cars |
| 1.16 | `mp` pack | **Honest size: 326,135 bytes (Full and Light), 30,598 bytes (Mini).** 28 emotes, 40 outfits, 24 team liveries, and **440 race circuits** baked from each city's own roads (40 per city, plus 40 on the Mini island that all editions can race together). Data only. Far below every cap: the rest of the 395 MB would need content that does not exist here (4.2) |
| 1.17 | Watchdogs (owner's addition) | **20 watchdogs, one job each** (2.7): each notices one fault, fixes it where that is safe, and logs one plain line. Each has its own test, which fakes its fault: 20 of 20 caught. Cost: about 2.5 microseconds per network tick in node and 40-115 microseconds in the browser, and none of it in the frame |

## 2.0 What was built

### 2.1 Files

| # | File | What it is |
| --- | --- | --- |
| 2.1.1 | `web/src/net/interp.js` | The smoothing: jitter buffer, curves (Catmull-Rom with real timings), dead reckoning, gentle corrections, teleport flag. Round 30's behaviour kept as an option (`legacy`) only to measure before and after |
| 2.1.2 | `web/src/net/clock.js` (new) | The session clock (ping/pong on the fast channel, quickest-of-8 like NTP), round trip, jitter, loss |
| 2.1.3 | `web/src/net/delta.js` (new) | Delta compression against the last update the joiner confirmed; priority by distance; a budget per update |
| 2.1.4 | `web/src/net/lagcomp.js` (new) | Two seconds of every player's positions on the host's clock; rewind checks, at most 1 s back |
| 2.1.5 | `web/src/net/quality.js` (new) | The four connection bars and their plain-words meaning |
| 2.1.6 | `web/src/net/protocol.js` | **Version 2.** New messages, every one checked on arrival (shapes, ranges, whole numbers, sizes) |
| 2.1.7 | `web/src/net/session.js` | Per-joiner delta updates, pings, history, rejoin tokens, lobby/mode/claim/result/correction messages, the Mini player cap |
| 2.1.8 | `web/src/game/mpmodes.js` (new) | Lobby, races, co-op taxi job, standings, the host's corrections |
| 2.1.9 | `web/src/game/mptraffic.js` (new) | Shared traffic: the host gathers its cars; joiners show them inside their own traffic system |
| 2.1.10 | `web/src/game/mppack.js` (new) | Reads and checks the `mp` pack; turns key-pose emotes into animator clips |
| 2.1.11 | `web/src/game/multiplayer.js` | Lobby screen, connection bars, reconnect, host migration, New room code, pack emotes (F4 twice), outfits |
| 2.1.12 | `web/src/assets/packs.js` (new, stand-in) | The shared `packFile`/`hasPack` API returning nothing, to be replaced by the packs worker's real module |
| 2.1.13 | `web/tools/packs/mp.mjs` + `mpdata/` (new) | The pack collector and its source data |

### 2.2 Smoother: how each technique works

| # | Technique | Plain words |
| --- | --- | --- |
| 2.2.1 | Jitter buffer | Friends are shown a moment in the past so there is always a next position to slide to. The moment now follows the line: about one update gap plus three times how unevenly updates arrive, more when updates are being lost (60-450 ms). It grows fast on a bad patch and shrinks slowly, so the picture never jumps forward |
| 2.2.2 | Curves | Between two positions the car follows a curve through the positions around them, so in a bend it follows the bend, not the straight line across it |
| 2.2.3 | Carrying on | When an update is late, the friend carries on the way they were going for up to 0.35 s |
| 2.2.4 | Gentle correction | When the late update then arrives and the guess was off, the difference fades out over about 0.12 s instead of a snap. Jumps over 12 m (a respawn) are shown at once |
| 2.2.5 | Teleport flag | A player who moves more than 15 m between two updates is marked as moved: others show them at the new place at once, never sliding across the map |
| 2.2.6 | Delta compression | Numbers become whole numbers (centimetres) and only changes since the last confirmed update are sent; a lost update costs nothing because the next is built on one the joiner confirmed |
| 2.2.7 | Priority by distance | Near cars and players every update; further ones every 2nd, 3rd or 6th (players at least every 4th); at most 40 entities an update (Mini 16), nearest first |
| 2.2.8 | Packet loss | Fast messages may be lost (no waiting for them); confirmations, carrying on and corrections cover the gaps. Tested at 1-5 % loss |
| 2.2.9 | Host's slow frames | Every update keeps each sender's own time stamp, so a late batch from a stalled host is placed correctly; the jitter buffer widens for a stalled host. Simulated: a 150-350 ms host stall every ~4 s (3.1) |

### 2.3 Prediction and reconciliation: what this game does **(Needs Discussion)**

| # | Item | Notes |
| --- | --- | --- |
| 2.3.1 | Design | Each player's own game moves their own player and car (round 30's design). So your own car **already has zero input delay**: this is the strongest form of client-side prediction. There is nothing to "re-play" because the host does not simulate your car |
| 2.3.2 | Reconciliation | Where the **host** decides (the race grid; a race start), the host checks every player's reported place and sends a correction to anyone more than 6 m off. Your game eases your car to it over 0.33 s (no visible snap). Tested: a player moved 9 m off the grid was put back to 0.00 m |
| 2.3.3 | Not done | A host that simulates everyone's cars (full server authority). It would add the full line delay to every player's own steering and cost the host's laptop the physics of every car. Recommended to stay as is **(Needs Discussion)** |

### 2.4 Essentials

| # | Item | How it works |
| --- | --- | --- |
| 2.4.1 | Reconnect | The welcome gives each joiner a private token. If their line drops, their game tries the room code again by itself for 60 s; the host keeps their place (number, colour) for 2 minutes for that token. Invite-code-only sessions cannot reconnect by themselves (there is no code to retry) |
| 2.4.2 | New host | When the host leaves (or is lost), the player who joined first (lowest number, people only) hosts on the same room code; the others reconnect to them. If the room code was changed (New room code), the new one is what everyone uses (it travels with the clock and weather). AI players and the running mode do not carry over **(Needs Discussion)** |
| 2.4.3 | Join in progress | A race already counting down or running: the newcomer watches and is in the next one. A co-op job: joined at once |
| 2.4.4 | Lobby | Pause menu → Multiplayer: "I am ready", Car (this edition's cars; Mini its four), Outfit (with the pack). The host sees ready marks and each player's line, and picks the mode |
| 2.4.5 | Race | One of the game's six street races per city. Everyone on a grid behind the start line (9 m apart), GO at one moment of the host's clock; every checkpoint checked by the host (lag compensation); live standings box. Prize money as in single player **(Needs Discussion)** |
| 2.4.6 | Co-op taxi job | Everyone on the game's own taxi shift; fares are pooled; the team wins at 2 fares per player within 6 minutes **(Needs Discussion: goal and time)** |
| 2.4.7 | Shared traffic | Within 260 m of the host, joiners show the host's traffic (up to 30 cars; Mini 8) instead of their own; their own cars in view finish their drive and are not replaced. Far from the host, each player's own traffic comes back. A bump against a shared car is not shared (the host's copy drives on) **(Needs Discussion)** |

### 2.5 The `mp` pack contents

| # | File | What | Size |
| --- | --- | --- | --- |
| 2.5.1 | `emotes.json` | 28 emotes as key poses, original: Clap, Thumbs up, Point, Salute, Bow, Facepalm, Flex, Come here, Victory, Big wave, Think, Big shrug, Heart hands, Stretch, Air guitar, Look out, Applause, Fist bump, High five, Arms crossed, Hands on hips, Nod yes, Shake no, Champion, Call me, Time out, This way, Thank you. Pressing F4 twice opens them; friends without the pack see the name only | 12,048 bytes |
| 2.5.2 | `outfits.json` | 40 outfits (shirt, trousers, shoes, hair colours) for the lobby; friends see you in it | 3,454 bytes |
| 2.5.3 | `liveries.json` | 24 team liveries: in a race, each grid place's car is painted in its team colour | 1,349 bytes |
| 2.5.4 | `races/<city>.json` (10 cities) | 40 circuits per city (loops: start and finish together), each baked from that city's own road network by `web/tools/packs/mp_bake_races.mjs`: 2-12 km, a checkpoint every 150 m or so, with the grid's start line. The lobby offers them beside the game's six races; when one is chosen, each game checks it against its own roads first | 27-33 KB each, 295 KB together |
| 2.5.5 | `races/miami_mini.json` | 40 circuits inside the Mini island. Every Miami game has them (Mini, Light and Full), so all editions can race together; they are numbered separately (300 up), so a Mini player and a Full player always mean the same circuit. A game that does not have the chosen circuit watches the race | 13,914 bytes |

### 2.7 The watchdogs (`web/src/net/watchdogs.js`, owner's addition)

They run on the session's own timer (10-15 times a second), not in the drawing. They are staggered: each has its own interval and offset, so at most 3 of the 20 run in one tick. They also share a time budget of 0.6 ms per tick (0.3 ms on Mini): any left over wait for the next tick. Each one logs a line like `[mp watch] <name>: <what>` to the console and to the "Session health" list on the Multiplayer screen.

| # | Watchdog | Its one job | What it does when it finds trouble |
| --- | --- | --- | --- |
| 2.7.1 | update rate | The host's updates arrive often enough (joiner) | Shows friends a little further back (a bigger buffer) while updates are thin; back to normal after |
| 2.7.2 | line | Loss and jitter spikes (joiner) | Sends its own state half as often while the line is poor (over 10 % lost or jitter over 120 ms), full rate again after |
| 2.7.3 | clock drift | The session clock stays steady (joiner) | Measures the host's clock again after an unexplained jump |
| 2.7.4 | snaps | A friend who keeps jumping | Gives that friend 60 ms more buffer (up to 400 ms) |
| 2.7.5 | world sync | Time of day and weather match the host's (joiner) | Sets them again |
| 2.7.6 | position desync | A friend drawn far (40 m+) from their latest news while news is fresh | Redraws that friend from the latest news |
| 2.7.7 | slots | The player list is complete | Removes lobby entries for players who are gone; the host removes the newest players beyond the limit; notes duplicate names |
| 2.7.8 | zombies | No figure or car left on screen for a player who is gone | Removes it |
| 2.7.9 | heartbeat | A closed connection is not kept as a player (host) | Takes the player out; notes anyone silent for 5 s or more |
| 2.7.10 | reconnect loop | A line that keeps dropping | Stops reconnecting after 4 attempts in 5 minutes and says so |
| 2.7.11 | new host | After taking over as host, the room code really works | Reopens the room code |
| 2.7.12 | bandwidth | Each joiner within 16 KB/s (Mini host: 6 KB/s) (host) | Fewer things per update for that joiner; more again when there is room |
| 2.7.13 | bad messages | Broken, oversized or flooding messages | Counts them; the host removes a player who sends more than 300 bad messages in 5 s |
| 2.7.14 | presets only | Quick messages and emotes stay the preset ones; nicknames stay clean | Cleans a rule-breaking nickname; flags a changed preset table |
| 2.7.15 | removed stay out | A player the host removed cannot come back (host) | Removes them again if they return with their token (the session also refuses that token at the door); **makes a new room code once after each removal** |
| 2.7.16 | bounds | Nobody drawn off the map, under the ground or at a broken place | Hides that player until their place is valid again |
| 2.7.17 | race state | A race or job never hangs | The host ends a race still open 15 minutes after its start, or a job past its time; a joiner ends a mode the host has ended |
| 2.7.18 | pack data | Outfits and emotes in use are ones this game has | Shows the session colour instead; resets your own outfit; flags a missing emote clip |
| 2.7.19 | seats | Nobody rides in a car that is not being driven | Gets the rider out |
| 2.7.20 | host load | A host whose game is slow (its timer firing late) | Shares fewer traffic cars (8) until it keeps up again |

### 2.6 Safety (rules file item 5): unchanged, and one addition

| # | Rule | Status |
| --- | --- | --- |
| 2.6.1 | Invite-only, no public lobbies | Kept: rooms by code only, no list of rooms anywhere |
| 2.6.2 | Preset messages only | Kept: quick messages and emotes travel as numbers; the lobby sends ready/car/outfit as checked values; no text field is sent |
| 2.6.3 | Nicknames only, no personal data | Kept: the rejoin token is random and private to the session; nothing else is added |
| 2.6.4 | Host can remove players | Kept, and **New room code** added: a removed player who knows the old code cannot come back; players already in stay |
| 2.6.5 | No network before Host/Join | Kept (tested on all three pages) |
| 2.6.6 | Free forever | Kept: no service of ours, no account, no paid service |
| 2.6.7 | Children | Nothing in multiplayer targets people; races and taxi jobs are the game's existing ones |

## 3.0 Tests

Software drawing on this machine (no graphics card: 5-12 frames a second), one browser test at a time.

### 3.1 Smoothness, before and after (`r31smooth.test.mjs`, a simulation: same car, same line, three seeds each)

| Line | Snaps a minute (before → after) | Worst jump in one frame | Off the real road, mean | Behind the real car now, mean |
| --- | --- | --- | --- | --- |
| 100 ms, 1 % loss, jitter ±20 ms | 9.7 → 0.3 | 0.73 → 0.21 m | 0.02 → 0.02 m | 3.4 → 4.2 m |
| 150 ms, 2 % loss, ±30 ms | 13.3 → 1.3 | 0.83 → 0.22 m | 0.02 → 0.02 m | 4.1 → 5.3 m |
| 200 ms, 3 % loss, ±40 ms | 15.7 → 2.0 | 0.67 → 0.22 m | 0.02 → 0.02 m | 4.9 → 6.7 m |
| 250 ms, 5 % loss, ±50 ms | 24.0 → 0.3 | 1.37 → 0.21 m | 0.02 → 0.02 m | 5.6 → 8.4 m |
| Mini rate (10/s), 200 ms, 3 % | 17.7 → 1.0 | 0.94 → 0.22 m | 0.02 → 0.02 m | 4.9 → 7.5 m |

A "snap" is a frame where the drawn car moves 0.25 m more or less than the real car did. The price of smoothness: on a jittery line friends are shown a little further in the past (last column: about 1-3 m more at 20-26 m/s). **(Needs Discussion)**: a "low delay" setting could trade some smoothness back.

In the browser test (3.2) the host's car moved only 7-15 m in 10 s under software drawing, too slowly for the two methods to differ there: both kept within 0.01-0.17 m of the real road (95 %), with 1 snap-back in about 240 frames each. The simulation is the measurement that counts.

### 3.2 New tests

| # | Test | Result |
| --- | --- | --- |
| 3.2.1 | `r31smooth.test.mjs` (node) | **passed** (17 checks), table 3.1 |
| 3.2.2 | `r31net.test.mjs` (node): delta through 5 % loss and reordering, priority, budget, clock, lag compensation, bars, message checks | **passed** (16 checks): 863 of 900 updates decoded, **0 wrong**; 15.5 → 4.5 KB/s; clock within 13 ms through a 60-130 ms uneven line; a claim 15 m behind "now" accepted for "then" |
| 3.2.3 | `r31mppack.test.mjs` (node): pack per edition, data only, reader, clips, 440 circuits (loops, gate spacing, length), hostile data | **passed** (15 checks) |
| 3.2.3a | `r31watch.test.mjs` (node): each of the 20 watchdogs with its fault simulated; a healthy session gives no notes; staggering, budget and cost; a failing watchdog does not stop the others | **passed** (26 checks): 20 of 20 faults caught; at most 3 watchdogs in one tick; **2.5 microseconds per network tick** on average over 2 minutes |
| 3.2.3b | `r31multiplayer.mjs` again with the pack's real circuits and liveries loaded on the three pages | **passed**: the lobby offers 86 races (6 own, 40 Miami, 40 Mini island); all three raced Mini-island circuit 300 ("Miami River Loop 1", 19 gates), each car in its grid place's team colour; watchdog cost on the network tick 40-115 microseconds (worst 1.7 ms once, on Mini, on its timer, not in a frame); on the slow Mini page acting as the new host, 'update rate' and 'snaps' reacted as designed; multiplayer per frame: Mini 0.20 ms (2.2 %), Light 0.35 ms (1.4 %), lite 0.29 ms (1.1 %) |
| 3.2.3c | After these additions: boot Mini and Light, r30multiplayer (2 runs), r30tracker, mini, r30stuckpad, r30codes | **all passed** |
| 3.2.4 | `r31multiplayer.mjs` (3 of 3 runs passed): **three browsers** (Light host, Mini and lite joiners) by room code through the test's own tracker, line 75 ± 25 ms each way, 3 % loss | **passed (35 checks)**: B in by room code 5.5 s, C 6.0 s; clock 4.2 / 74 ms off with round trips of 464 / 931 ms; bars shown; host's traffic shown on both joiners (shared cars 0.1-7 m from the host's, the delay included); ready and car choice reach the host; grid, one GO moment (seen within 117-497 ms on three slow screens); a 9 m grid error corrected to 0.00 m; a real checkpoint accepted, a false claim 50 m away refused; line cut → host drops B in 10.7 s → **B back in its own place 17.8 s after the cut**; host leaves → **B new host, C back in 9.0 s, same room code**; old host joins the running co-op job (all three on the taxi shift); only the test's tracker contacted, no web request |
| 3.2.5 | Cost in a session (the game's own timings, same run) | Mini joiner: multiplayer **0.15 ms a frame = 2.1 %** of its script time (under the 3 % rule); Light host 0.19 ms (0.9 %); lite joiner 0.28 ms (1.4 %). Outside a session: nothing runs (one check per frame) |
| 3.2.6 | Pictures (made by each run, git-ignored, not committed: 6 MB) | `web/test/shots/r31multiplayer/`: connection bars, watching the host drive, shared traffic, the lobby, race GO, standings, after reconnect, after a new host, join in progress |

### 3.3 Existing tests, against `main`

| # | Test | Build | This branch | `main` | New failure? |
| --- | --- | --- | --- | --- | --- |
| 3.3.1 | `node web/build.mjs --lite / --mini / --light` | | built | built | no |
| 3.3.2 | boot | Mini | **pass** (title in 13.9 s) | pass | no |
| 3.3.3 | boot | Light | **pass** (title in 27.9 s) | pass | no |
| 3.3.4 | firstdrive (60 s) | lite | **pass**: first drive median 9 ms, 1 % low 85 ms, 0 new shader programs; warm median 9 ms, worst 53 ms | pass (round 30 integration: median 10 ms, 1 % low 99 ms, 0 new; warm median 9, worst 69) | no (multiplayer does nothing outside a session) |
| 3.3.5 | mini | Mini | **pass** (34 checks) | round 30 integration: 8 known failures on that machine | no |
| 3.3.6 | r30stuckpad | lite | **pass** | pass | no |
| 3.3.7 | r30tracker (fake tracker) | Light host, Mini joiner | **pass** | pass | no |
| 3.3.8 | r30room (room server) | lite | **pass** | pass | no |
| 3.3.9 | r30ai | lite | **pass** | pass | no |
| 3.3.10 | r30ai | Mini | fails 1 check: "the code's time of day" (14.75 h at the start, 13.00 h after) | **fails the same check** (run here on `main`'s Mini build) | no: Mini's fixed-midday look resets the clock; not from this branch |
| 3.3.11 | r30codes.test, server/signal.test (node) | | **pass** (9 of 9; passed) | pass | no |
| 3.3.12 | **r30multiplayer** | Light host, Mini joiner | **12 of 13 runs passed**: before the fix 2 of 3 (car moved 2.4 m); with the car started in a lane and the road ahead cleared of traffic for that step: 4 of 5, then 5 of 5 | 2 of 3 (round 30) | no; more reliable (3.4) |
| 3.3.13 | r31multiplayer (new, three browsers) | Light, Mini, lite | **passed 3 of 3 runs** | (new) | |

### 3.4 Why the round 30 test failed, and what changed

| # | Finding | Change (no check removed or loosened) |
| --- | --- | --- |
| 3.4.1 | In the ride-along step the host's car was left where step 3c stopped it, and in failing runs it crawled at 0.1-1 m/s for 7 s | It now starts in the lane of the nearest street, facing along it |
| 3.4.2 | In a later failing run the car stood behind a queue: a traffic car held it | Traffic within 150 m is sent away for that step (it comes back after) |
| 3.4.3 | One run (of 10 after these changes) still did not move at all, with no traffic within 90 m; the same spot drives normally in a probe | Unexplained. The step now prints the car's state, mode, throttle and nearest traffic each second, so a repeat names its cause **(Needs Discussion: watch it in the next rounds)** |

## 4.0 Sizes per edition

### 4.1 The game files (built here without textures, same conditions for both)

| Edition | `main` (50c6a9e) | This branch | Difference |
| --- | --- | --- | --- |
| Mini (raw / gzip -9) | 16,362,448 / 4,729,893 bytes | 16,419,907 / 4,747,569 bytes | +57,459 / +17,676 bytes |
| Light (raw / gzip -9) | 18,309,908 / 6,201,269 bytes | 18,367,367 / 6,218,982 bytes | +57,459 / +17,713 bytes |
| Full / Windows app | not built here | same code | about +18 KB zipped |

### 4.2 The `mp` pack (honest size, no padding)

| Edition | Cap | Pack | What is in it |
| --- | --- | --- | --- |
| Full | 395,000,000 bytes | **326,135 bytes** (14 files) | 28 emotes, 40 outfits, 24 liveries, 440 circuits (10 cities and the Mini island) |
| Light | 23,000,000 bytes | **326,135 bytes** (14 files) | the same (Light plays the other cities with the Content pack) |
| Mini | 8,000,000 bytes | **30,598 bytes** (4 files) | 28 emotes, 40 outfits, 24 liveries, the 40 Mini-island circuits |

Why so far below 395 MB: networking and the watchdogs are code (a few tens of kilobytes) and ship in the game; the pack holds only data. Every multiplayer item that could be made honestly here is in it. No padding was added. What could fill it further (none of it is in the repository or available here) **(Needs Discussion)**: motion-captured emote clips (for example CMU-derived CC0/CC-BY), player character models with textures, sounds for emotes and horns. More generated circuits would only repeat the same roads.

## 5.0 Open items

| # | Item |
| --- | --- |
| 5.1 | A Mini **host** takes 4 players (host + 3), the same as Mini's AI cap; a Mini **joiner** can join any session of up to 8 **(Needs Discussion)** |
| 5.2 | Prediction model: keep "each game moves its own car" (zero input delay) rather than a host that simulates everyone (2.3) **(Needs Discussion)** |
| 5.3 | Host migration: the first joiner becomes host; AI players, the running race or job, and invite-code-only sessions do not carry over (an invite-code joiner still carries over when the host had a room code, which every session has unless built with the room server) **(Needs Discussion)** |
| 5.4 | Race prize money and the co-op goal (2 fares a player in 6 minutes) **(Needs Discussion)** |
| 5.5 | Shared traffic only near the host (the host's game has no traffic elsewhere); bumps against shared cars are not shared **(Needs Discussion)** |
| 5.6 | Smoothness vs delay: friends are shown a little further back on a jittery line (3.1) **(Needs Discussion)**: offer a "low delay" switch? |
| 5.7 | Protocol version 2: round 30 games and round 31 games will not play together (they say so plainly) |
| 5.8 | Your own figure keeps your wardrobe clothes; the outfit chosen in the lobby is how friends see you **(Needs Discussion)** |
| 5.9 | `web/src/assets/packs.js` is a stand-in returning no pack; the packs worker's real module replaces it on merge (same two functions). The pack's data was tested through the reader in node and loaded into the browser test's pages directly, not yet through a real installed pack |
| 5.10a | Watchdog actions that remove a player (a flooding sender, someone back after removal) and the automatic new room code after each removal **(Needs Discussion)**: on by default |
| 5.10b | Pack circuits are new routes on each city's streets, not hand-designed tracks; the prize money is as in single player **(Needs Discussion)** |
| 5.10 | Still not tested on real school laptops or a school network (round 30, 8.11) **(Needs Discussion)** |
