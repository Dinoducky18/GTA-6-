# Report: real rooms for the going-out places (branch `sbs-rooms`)

## 1.0 Branch and state

| Item | Value |
| --- | --- |
| 1.1 Branch | `sbs-rooms` (from `main`), pushed to `origin` |
| 1.2 Last commit | `7dd0d11` on `origin/sbs-rooms` (code, README and tests were last changed in `90f1dbf`, which is the commit every test below ran on; the two commits after it add this report and put the audio tests' regenerated recordings back as on `main`) |
| 1.3 Build used | `node web/build.mjs --lite` (the CC0 asset pack was not fetched: the lite build only, as the tests use) |
| 1.4 Files added | `web/src/game/venues.js`, `venue_games.js`, `venue_arcade.js`, `venue_films.js`, `web/test/venues.mjs` |
| 1.5 Files with small hooks | `game.js` (install, the save's `venues` key, the camera sway), `activities_map.js` (my kinds only: no ring and a door hint for a place with a building; its script test), `audio/audio.js` and `audio/radio.js` (a club's tune on foot), `world/interiors/floorplan.js`, `props.js`, `interiors.js` (the rooms, the furniture, what their people do), `index.html`, `style.css` (one block at the end), `README.md` |

## 2.0 What was built

Bars, night clubs, gyms, bowling alleys, arcades and cinemas are now places the player
walks into. The places and their ids are the ones `actsites.js` already chose (saved
bests carry over). When the player comes within 300 m, each place takes the nearest
building that is big enough for it, its marker moves to that building's door, and the
interiors system furnishes the ground floor as that kind of room.

| Kind | The room | People (fewer at low quality) |
| --- | --- | --- |
| 2.1 Bar | counter with bottles, till and stools; dartboard and throw line; pool table; tables, booths, neon | bar keeper, drinkers, someone at the pool table |
| 2.2 Night club | dance floor of 36 lit tiles under six sweeping beams (one instanced mesh); DJ booth and speakers; a bar; booths; low light; the radio station Circuit 9 loud inside, muffled outside | DJ, bar keeper, dancers, a doorman outside |
| 2.3 Gym | treadmills, weight benches, punch bags, mats, dumbbells, lockers, the trainer's desk | trainer, a runner, a lifter, a boxer |
| 2.4 Bowling alley | up to six lanes with approach, pins, pin setter, score board; ball returns; sofas; a counter | keeper, a bowler, someone watching |
| 2.5 Arcade | rows of cabinets along the walls (and down the middle of a wide room); the two nearest the door on the left are playable; a counter | keeper, three players |
| 2.6 Cinema | foyer (ticket counter, popcorn, posters, a sofa) and a hall (screen, rows of seats) | ticket seller, a few people seated |

## 3.0 How each room and game plays, as a player

| Step | What you do | What happens |
| --- | --- | --- |
| 3.1 Find one | Open the map: the same dots as before (Sports and games; Bars, clubs, cinemas). Go to one. | A beam of light marks the door. Standing at it, the bottom line says what the place is ("Blue Heron Bar: bar: drinks, darts, pool. Walk in.") or why it is shut. The name is lettered over the door. |
| 3.2 Walk in | Walk at the door. | It swings open. Closed hours: bar 11:00 to 02:00, club 16:00 to 05:00, gym 06:00 to 22:00, bowling and arcade 10:00 to midnight, cinema 11:00 to midnight. The club costs $15 at the door from 20:00 (press E there), and its doorman lets in nobody with a wanted level. |
| 3.3 A drink (bar or club) | E at the counter, pick a drink. | Beer, whisky, rum and cola: the camera sways for a minute (longer with more drinks; coffee shortens it). Drive in that minute and after six seconds the police take notice (one star). |
| 3.4 Darts, $5 | E at the board or at the yellow line. Move the mouse (or WASD) to aim: a small yellow cross on the board, never still. Click, E or Space to throw. | 301 down, three darts a turn, twelve turns. Doubles, trebles, bull 50, outer bull 25; going below nothing is a bust. Pays $80 / $50 / $30 / $15 by how few darts it took. X or Esc stops. |
| 3.5 Pool, $5 | E at the table. Mouse (or A, D) turns the cue. Hold the mouse button or Space: the power bar rises and falls; let go to shoot. | Pot the six colours; the white in a pocket costs a shot; thirty shots at most. Pays $60 / $35 / $20 / $10 by shots. |
| 3.6 Dancing | E on the dance floor. Notes fall in four lanes at the right of the screen; press A, W, S, D (or the arrows) as each meets the line. | The notes are on the beats of the tune that is playing. 28 notes; perfect $6, good $3 in tips. An hour passes. |
| 3.7 Bench press, treadmill, punch bag, $10 each | E at the machine. Space for each rep; A and D in turn for each step; A, W, D for each punch, as the notes meet the line. | Each hit costs breath (the bar at the bottom), a miss costs more; out of breath ends the set. A clean set restores health and gives one point of strength, at most two a game day per character, ten in all. |
| 3.8 Bowling, $8 | E at a lane. A, D step sideways; the mouse turns the yellow line on the lane; hold the mouse button or Space for power and let go. While the ball rolls, A and D put spin on it. | Ten frames with real scoring (strikes, spares, three balls in the tenth). Pays $1.50 a point over 70. |
| 3.9 Arcade, $2 a game | E at one of the two free cabinets (nearest the door, on the left). Dockside Dash: A, D steer, W, S speed. Star Courier: A, D move, hold Space or the mouse button to fire. | The game is on the cabinet's own screen. Three lives each. Five high scores a game are kept; tickets are swapped for up to $40. |
| 3.10 Cinema, $12 | E at the counter, pick one of three films. Walk through to the hall, E at a seat. | The lights go down and the film plays on the screen (about 42 seconds; two game hours pass). E or a step leaves at any time. |

## 4.0 What it costs

Measured with `node web/test/venues.mjs --quality verylow` (lite build, Very low preset, 960 x 540, software rendering on the build machine; no real laptop was available).

| Room | 4.1 Frame draw calls in the room | 4.2 From the pavement outside the same door | 4.3 The room's own: moving meshes and canvases + new kinds of furniture | 4.4 Things / people | 4.5 Venues' update, ms a frame |
| --- | --- | --- | --- | --- | --- |
| Bar | 76 | 75 | 2 + 3 | 15 / 3 | under 0.01 |
| Night club | 73 | not measured | 2 + 0 (the 48 lights are one draw call) | 18 / 3 | 0.05 |
| Gym | 82 | 88 | 1 + 5 | 19 / 3 | 0.02 |
| Bowling alley | 72 | 77 | 1 + 6 | 43 / 2 | under 0.01 |
| Arcade | 81 | 94 | 3 + 2 | 47 / 3 | 0.02 |
| Cinema foyer | 77 | 85 | 2 + 4 | 54 / 3 | 0.02 |
| Cinema hall | 65 | 85 | 2 + 2 | 54 / 3 | under 0.01 |

| Item | Value |
| --- | --- |
| 4.6 Very low budget (about 100 draw calls) | every room is under it, and at or below the street outside |
| 4.7 Shader programs | 109 when play starts, 109 after every room and game (the same count as `main`: none added, none compiled in play) |
| 4.8 A game's own frame, script ms (average / longest) | darts 0.09 / 8.4; pool 0.04 / 3.9; dancing 0.02 / 2.2; bench press 0.02 / 2.4; treadmill 0.02 / 4.9; punch bag 0.02 / 1.3; bowling 0.06 / 2.4; arcade 0.11 to 0.13 / 3.1 (the longest is a game's first frame) |
| 4.9 One-off costs | giving a place its building 1.5 to 6 ms (once a place); coming to a room 1 to 6 ms (its canvases are then drawn one a frame) |
| 4.10 Building a room | the interiors' own small steps: plan 0.1 to 0.5 ms, furnish 0.9 to 4 ms |
| 4.11 How it is kept cheap | nothing per place; five instanced meshes for everything that moves; five canvases, drawn on only when what they show changes; typed arrays in the games; panel text five times a second |

## 5.0 Tests run

All on the last commit, lite build, one at a time (run together they ran the machine out of memory and two failed for that reason only).

| Test | Exit code | Note |
| --- | --- | --- |
| 5.1 `web/test/venues.mjs` (new) | 0 | 49 of 49 checks: every room walked into, every game played to its end with real keys and mouse; also run with `--quality verylow` (47 of 47 before the last check was added) and `--survey 1` (35 of 35 places on the map got a building) |
| 5.2 `activitymap.mjs --strict 1 --play 1` | 0 | plays one of each of my kinds by script (`venues.selfTest`) |
| 5.3 `buildings.mjs` | 0 | |
| 5.4 `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | 0 | |
| 5.5 `wave3.mjs` | 0 | |
| 5.6 `reload.mjs` | 0 | |
| 5.7 `missions.mjs` | 0 | |
| 5.8 `uicheck.mjs` | 0 | |
| 5.9 `glass.mjs` | 0 | |
| 5.10 `weather.mjs` | 0 | |
| 5.11 `audio.mjs` | 0 | |
| 5.12 `music.mjs` | 0 | |
| 5.13 `straight.test.mjs` (node) | 0 | |
| 5.14 `skyflash.mjs verylow` | 0 | |
| 5.15 `bprograms.mjs` (extra: programs compiled in play) | 0 | |
| 5.16 `smoke.mjs` | not run | long and flaky, as the brief says |

An independent reviewer ran the game against the diff and confirmed four defects, all fixed and pushed: (a) the game stopped with the error screen if a venue's room was given back while a game was on (now ends quietly; a check was added to the test); (b) a dance in progress when the club closed at 05:00 froze for minutes (the dance now keeps one clock); (c) starting a new game during a film wrote a cinema visit into it; (d) the door marker swallowed E just inside the door, so the light switch could not be used.

## 6.0 Not done, simplified, or not verified

| Item | Status |
| --- | --- |
| 6.1 Full build with the asset pack | Not built or tested: lite build only. `(Needs Discussion)` if the full build's people or surfaces change how the rooms look |
| 6.2 Real laptop frame rate (Intel HD 620) | Not measured: only draw calls, script time and program counts on software rendering |
| 6.3 Esc with a captured mouse | Not verified in a real browser: the first Esc may only release the mouse. X always stops a game and is the key shown on screen |
| 6.4 Mouse aim with the pointer captured | Verified only with a free pointer (headless Chromium cannot test captured movement) |
| 6.5 Places with no suitable building | Keep the old timing-bar game at the marker. None of the 35 places on today's map needs it |
| 6.6 Which building a place gets | The nearest that is big enough, flat sites preferred: a bar can be in what looks like a block of flats or a house, the stair core of a taller building stands in the room, and shop-window walls show the room from the street |
| 6.7 Pool | Six colours and a white, no rules of a real frame (no order, no black) |
| 6.8 Bowling pins | Discs that knock each other on and tip over, not full tumbling bodies; the game's debris physics was not used |
| 6.9 Strength | Only gives more breath in the gym games; counted by time played, not by the clock a film or sleep moves |
| 6.10 People in the rooms | Do fitting things (drink, dance, run, lift, punch, bowl, play) but do not play against the player; the street outside stands still while a game is on, as it does for any shop window |
| 6.11 Wanted players | Only the club (which has the doorman) refuses them; the other kinds let them in |
| 6.12 Films | Three, 42 seconds each, no sound |
| 6.13 Phone and property links | Phone: none. Property: a club the player owns is free to enter, untested (that piece is not on this branch) |
| 6.14 Gamepad | The room games are keyboard and mouse only |

## 7.0 Second round: people and money round the rooms

Built on the round-8 integration (`origin/sbs-int-r8`, merged into this branch), in `web/src/game/venue_life.js` with hooks in the venues files.

| Item | What was added | Status |
| --- | --- | --- |
| 7.1 Opponents | Darts, pool and bowling against a regular for $20 or $100, or against the friend who is along; their turns are worked out and shown on the panel | Tested |
| 7.2 Friends | Four friends in a phone app; ask one out to a kind of place, meet in the room, friendship 0 to 100 in the save; from 50 they pay for games and invite the player; a present at 100 | Tested (the invitation timer and the present were not exercised) |
| 7.3 Owning a place | Any of these places can be bought at its counter: free play, drinks and entry, takings of 5 % of the price a game day to collect | Tested |
| 7.4 Blackjack and karaoke | A card table in clubs, a karaoke corner in bars (no new kinds of building or furniture) | Tested |
| 7.5 Sound | A tune for each film, blips and a buzz on the cabinets | Not verified by ear (no audio device here) |
| 7.6 Gamepad | Sticks, trigger and buttons in the room games | Not verified (no gamepad in the headless browser) |
| 7.7 Already done by other rounds | The merge of all pieces; skills with effects (`skills.js`) | Not repeated |
| 7.8 Not possible here | A performance pass on the real laptop | Needs the owner's machine |

| Test (run alone, lite build) | Result |
| --- | --- |
| `venues.mjs --kinds none` (the 12 new checks) | exit 0, 12 of 12 |
| `venues.mjs` (everything) | exit 1, 54 of 57: the three failures are the club part when it runs after the bar part, and fail the same way on the untouched round-8 base (the club part alone passes, 13 of 13) |
| `activitymap.mjs --strict 1 --play 1` | exit 1: gym, bowling, arcade, bar, club and cinema pass; the failures are other pieces' kinds (bounty, tow, rubbish, breakdown and others) and are on the base too |
| `buildings.mjs` | exit 1: one memory check (a texture more after the second round), the same on the base; `buildings.mjs memory` alone passes |
| `crimes`, `reload`, `uicheck`, `wave3`, `missions`, `bprograms` | exit 0 each |
