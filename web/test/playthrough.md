# The play-through: what was found

`node web/test/playthrough.mjs` plays the built game the way a person does: real key
presses, mouse moves and clicks, nothing set in the game by the test, a picture at every
step (`web/test/shots/playthrough/`, not kept in git). This file is the list of what it
found. The head of `playthrough.mjs` and "The play-through" in `web/README.md` say how to
run it; `--list` names the legs.

Severity: **blocker** (the game cannot be played on), **major** (something a player does
in the first minutes does not work, or does the wrong thing), **minor** (it works, but
looks or feels wrong).

## Bugs

| # | What a player sees | How to see it (keys) | Leg and picture | Severity | Fixed in |
| --- | --- | --- | --- | --- | --- |
| 1 | After any screen that lets the mouse go (Harbor Arms, the hardware shop, the garage, a panel indoors, the mission list, a mission's end screen) the pointer stays on the screen: the view stops turning when the pointer reaches the edge of the window, and the next click takes the mouse instead of firing | Play, F, walk into Harbor Arms, E at the counter, "Leave the shop"; move the mouse | `guns`, `shops`: "the mouse is not captured again after leaving the shop screen" | major | 0586363, 318b5f4 |
| 2 | On foot with a hand grenade in the pocket, N (the minimap's zoom) throws the grenade and changes the zoom as well | Buy a grenade at Harbor Arms, walk out, N | `guns`: "N on foot throws a grenade and changes the minimap's zoom as well" | minor | 1a9bd9a |
| 3 | An aircraft cannot be stopped on the ground once it has any throttle: S does nothing to the lever there and the wheel brakes only bite with the lever closed, so it rolls on (F says "Land first" above 6 m/s). The flight model run by itself: W for two seconds, then S held for seven: 19.9 m/s and full throttle before the fix, stopped within a second after | At the Airfield: F at the Cessna, tap W, then hold S | `plane`: "S on the ground does not slow the aircraft" | major | fef6417 |
| 4 | Starting a mission from a car that is still rolling (or with W still down): the opening scene's camera is on the speakers while the car drives on, unseen, into whatever is ahead | Drive into a mission's star, E with W held | `mission`: "during the mission's opening scene the car is still driven by the keys" | major | 9f45a8f |
| 5 | The "Saving" mark is drawn over the frame counter (both sit in the top-left corner; the game saves every minute and after every shop) | Leave a shop with the frame counter on (it is on by default) | `shops`, picture `saving-mark` | minor | 318b5f4 |
| 6 | The Controls screen does not say how to throw a grenade (N) or open the mission list (O) | Title or pause menu, Controls | read | minor | 1a9bd9a |
| 7 | Leaving a shop or a menu with the pointer still moving, the view turns by what the pointer moved in the frame of the click (at 20 frames a second and a quick hand, a few degrees; more the slower the frames) | Play, F, E at a hardware shop's door, move the pointer to Leave and click in one movement | `shops`: "leaving the shop's screen turned the view by the pointer's last movement over it". Found by reading `core/input.js` while chasing a much larger jump in the leg's pictures, most of which was the test browser's own (it holds a captured pointer at the window's corner: see "The play-through" in the README) | minor | d089c52 |
| 8 | In a window 720 pixels high (1280 x 720, or a browser that is not full screen on a 1366 x 768 laptop) the pause menu's left column is taller than the window: the line under the weather forecast ("Now: ...") is cut off at the bottom | Play, Esc, at 1280 x 720 | `look`: "the pause menu's parts run off the window or over each other", picture `pause-menu` | minor | 5bef2c0 |
| 9 | In the full build snow never lies on the streets: with 30 cm "on the ground" the roads, pavements and ground with photographic surfaces stay bare (only kerbs, tree tops and roofs go white); the same for ash after a wildfire and mud after a flood. The lite build was right | Settings, Weather: Season Winter, Weather Snow; play on for an hour of the game | `sky`: "... cm of snow on the ground and the street is no whiter in the picture"; `node web/test/weather.mjs` failed the same way before the fix ("settled snow does not whiten the picture") | major | 846b24b |

## Never built (for the owner to decide)

| What | Where it was looked for |
| --- | --- |
| Crouching (the route asks for it) | There is no crouch key. The README says so: "no crouch control for the player (crouching is for townsfolk taking cover)" |
| "New game" on the title screen asks nothing before the autosave is replaced | With a save there, the Play button reads "New game"; a click starts one at once and the next autosave (a minute later) takes the old game's place. The three save slots are not touched |

## Seen, not chased

| What | Where | Why it is left |
| --- | --- | --- |
| The full build at Very low holds about 480 MB of graphics memory by the game's own count, against its own budget of 256 MB for that level (the lite build: 131 MB) | `look`, the full build, 1280 x 720: "Graphics memory ... (OVER)" at the end of the leg's log | Which textures to drop at Very low is a decision about the look, and the owner's laptop is where it matters: `node web/test/render.mjs` checks this figure |
| Two fire hydrants stand side by side on the pavement by the starting place in the full build (the lite build draws one, as a box) | `look`, pictures `in-the-car` and `on-foot-from-behind`; the leg now logs how many copies stand there and how many are drawn | Not found by reading: one hydrant a side is placed for each stretch of street (`world/lots.js`) and the model takes its place (`world/pbr/props.js`). The next run of `look` says whether there are two copies or one drawn twice |
| At night at Very low the street lamp's pool on the road is nearly white, and the pale HUD text over it is hard to read | `look`, picture `night` | A matter of taste and of the lighting as a whole |
| `uicheck.mjs` and `smoke.mjs` depend on how fast the machine is: they wait a number of frames or of seconds for things that last seconds of the game (notifications, a car put in front of the player, 60 and 120 second limits on starting) | `uicheck` passed alone and failed four times, each time at a different step, while other browsers ran on the same machine | The notifications step is made independent of speed (a94be1f); the rest needs each wait looked at |

## What the legs play

`node web/test/playthrough.mjs --list`.
