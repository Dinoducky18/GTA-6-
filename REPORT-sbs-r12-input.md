# Round 12 — Clothing Logos and Full Controller Support (`sbs-r12-input`)

## 1.0 Purpose

| # | Item | Detail |
|---|---|---|
| 1.1 | Logos on clothes | Clothes bought in the shops show their brand on the person wearing them (the player, the other playable characters and townsfolk), in the shop's try-on preview and in the wardrobe |
| 1.2 | Controller | The whole game can be played with an Xbox or PlayStation controller. On-screen prompts switch between keyboard keys and controller buttons by themselves, the controller vibrates, every button and key can be moved, and the photo mode built by another session gets a ready-made set of controls |

## 2.0 Scope

| # | In scope | Out of scope |
|---|---|---|
| 2.1 | Brand marks on chest, back, cap or beanie front, both shoes, and a tab on Levi's jeans | Logos on trousers other than Levi's, bags, glasses `(Needs Discussion)` |
| 2.2 | Simple original marks drawn by the game for 26 brands | Copying any real logo artwork |
| 2.3 | Controller on foot, driving, flying, boats, shooting (with light aim assist), phone, menus, map, shops, wardrobe, heist board, crew orders, photo-mode controls | Building photo mode itself (another session) |
| 2.4 | Prompts with keyboard, Xbox and PlayStation icons, switching automatically | Touch-screen controls |
| 2.5 | Rebinding of 14 controller buttons and 26 keys, saved with the settings | Rebinding the triggers (accelerate, brake, aim, fire) `(Needs Discussion)` |
| 2.6 | Vibration on crashes, explosions, shots and hits taken | Vibration patterns per weapon or per surface |

## 3.0 Assumptions

| # | Assumption |
|---|---|
| 3.1 | Real brand names are allowed in this private build. The marks are simple shapes and letters drawn by the game, not copies of real logos |
| 3.2 | Controllers report the browser's "standard" button layout, which Chrome, Edge and Firefox use for Xbox and PlayStation pads |
| 3.3 | The controller's family (Xbox or PlayStation) can be read from its name. The player can also pick it in Settings |
| 3.4 | Townsfolk wear brands in proportions that suit their job (students and street people often, office workers rarely, builders mostly Carhartt). These proportions are a design choice `(Needs Discussion)` |

## 4.0 Constraints

| # | Constraint | Effect |
|---|---|---|
| 4.1 | No graphics card on the build machine (software rendering) | Frame rates mean nothing here. Draw calls and memory were measured instead |
| 4.2 | No real controller on the build machine | A simulated controller was used. The buttons and the vibration requests were checked, but no real pad was tried `(Needs Discussion)` |
| 4.3 | Four other sessions edit shared files in parallel | Changes to shared files are a few lines in marked blocks (section 5.4) |
| 4.4 | Vibration works only where the browser allows it | Chrome and Edge support vibration with most Xbox and PlayStation pads. Firefox and Safari mostly do not |

## 5.0 What changed

### 5.1 Logos on clothes

| # | Change | Plain-language detail |
|---|---|---|
| 5.1.1 | One sheet of brand marks | All 26 brands are drawn once, when the game starts, into one 1024 × 1024 picture: a square mark and a long name for each. Memory: 5.3 MB, one picture |
| 5.1.2 | One draw call for every logo | All logos on screen are drawn in a single batch, however many people wear them |
| 5.1.3 | Follows the body | Each logo is pinned to the chest, back, head or foot, so it turns and runs with the person, on the simple figures and on the detailed people of the full build alike |
| 5.1.4 | Sharp up close, cheap far away | The picture has smaller copies for distance. Shoe logos go at 10 m, the jeans tab at 8 m, a cap at 16 m, chest and back fade out by 22 m |
| 5.1.5 | Always readable | When a mark would disappear into the cloth (a black mark on a black shirt, a red Supreme box on a red hoodie), it is drawn light or dark instead |
| 5.1.6 | Townsfolk | About two thirds of the people near the player wore a brand in the test. Police and uniformed workers do not |
| 5.1.7 | Setting | The existing "Brand logos" setting switches all of this off |

### 5.2 Controller

| # | Change | Plain-language detail |
|---|---|---|
| 5.2.1 | Rebinding | Settings, Controller: press a row, then the new button or key. Moving a button swaps it with the one it replaces, so no two actions share a button. "Back to the standard layout" and "Back to the standard keys" undo everything |
| 5.2.2 | Prompts follow the device | "E: open the door" shows the key E, Xbox X or PlayStation Square, depending on what was touched last, and follows any rebinding |
| 5.2.3 | Xbox or PlayStation icons | Chosen automatically from the controller's name. It can also be fixed in Settings |
| 5.2.4 | Vibration | Crashes and explosions (stronger for harder hits), every shot (stronger for shotguns), hits taken. On/off and strength in Settings |
| 5.2.5 | Aim assist (light) | With a controller only, only while aiming: the view slows near a person and drifts slightly towards them. Off, Light or Standard in Settings. Never with a mouse |
| 5.2.6 | New actions on the pad | B held gives up the current task and swims down. L3 in a car looks back. D-pad left held throws a grenade. D-pad right held zooms the minimap. X held works as E held (doors, safes, minigames) |
| 5.2.7 | More settings | Look speed of the right stick, stick dead zone, inverted look for the stick |
| 5.2.8 | Controls screen | Now also lists the controller's buttons with their icons, in Xbox or PlayStation style |
| 5.2.9 | Photo mode controls | A clean set of controls for the photo mode, read every frame: fly with the stick or W A S D, up and down with the triggers or E / Q, tilt with the bumpers or Z / C, zoom, faster, shutter, exit, hide the interface, reset, filters, focus |

### 5.3 Files

| # | File | Owner | Change |
|---|---|---|---|
| 5.3.1 | `web/src/game/clothlogos.js` | this session (new) | The logo sheet, the logo layer and who wears what |
| 5.3.2 | `web/src/core/input.js` | this session | Rebinding, the pad's family, vibration, tap and hold, new pad actions, photo-mode controls |
| 5.3.3 | `web/src/ui/padui.js` | this session (new) | Prompt icons, Settings → Controller, Controls screen list, vibration hooks, aim assist |
| 5.3.4 | `web/test/logos.mjs`, `web/test/gamepad.mjs` | this session (new) | Tests |

### 5.4 Shared files (small, marked blocks)

| # | File | Lines | What |
|---|---|---|---|
| 5.4.1 | `web/src/game/game.js` | 5 | Two imports, two setup calls, one per-frame call before drawing (marked `ROUND 12`) |
| 5.4.2 | `web/src/game/style.js` | 4 | One import. The worn items list their logos (marked `ROUND 12 LOGOS`) |
| 5.4.3 | `web/README.md` | 13 | A short paragraph between `ROUND 12 CONTROLLER AND LOGOS` markers |

## 6.0 Button map

Default layout. Every row marked "yes" can be moved in Settings, Controller.

| # | Action | Keyboard | Xbox | PlayStation | Movable |
|---|---|---|---|---|---|
| 6.1 | Accelerate / brake (car), fire / aim (on foot), up / down (flying) | W / S, mouse buttons | RT / LT | R2 / L2 | no `(Needs Discussion)` |
| 6.2 | Steer, walk | A D, W S | Left stick | Left stick | no |
| 6.3 | Look round | Mouse | Right stick | Right stick | no |
| 6.4 | Jump, handbrake | Space | A | Cross | yes |
| 6.5 | Camera (tap); give up, swim down (hold) | C; X | B | Circle | yes |
| 6.6 | Use, talk, buy | E | X | Square | yes |
| 6.7 | Get in or out | F | Y | Triangle | yes |
| 6.8 | Weapon wheel (hold) | Tab / Q | LB | L1 | yes |
| 6.9 | Second action; handbrake | G | RB | R1 | yes |
| 6.10 | Map (tap); character wheel (hold) | M; Z | View | Create | yes |
| 6.11 | Pause menu | Esc / P | Menu | Options | yes |
| 6.12 | Run; in a car: look back | Shift; B | LS (press) | L3 | yes |
| 6.13 | Horn; crew orders on a job (hold) | H; ` | RS (press) | R3 | yes |
| 6.14 | Lights, fire mode (tap); phone (hold) | L, V; T | D-pad up | D-pad up | yes |
| 6.15 | Reload, reset the car (tap); detonate (hold) | R; I | D-pad down | D-pad down | yes |
| 6.16 | Previous weapon / station (tap); grenade (hold) | wheel up, comma; N | D-pad left | D-pad left | yes |
| 6.17 | Next weapon / station (tap); minimap zoom (hold) | wheel down, full stop; N | D-pad right | D-pad right | yes |
| 6.18 | Hands up | U | LS + RS | L3 + R3 | — |
| 6.19 | Menus: move, choose, back, tabs | arrows, Enter, Esc | D-pad / stick, A, B, LB / RB | D-pad / stick, Cross, Circle, L1 / R1 | fixed `(Needs Discussion)` |
| 6.20 | Photo mode: fly, up/down, tilt, zoom, shutter, exit, hide UI, reset, filters, focus | W A S D, E / Q, Z / C, wheel or + / -, Enter / Space, Esc, H, R, [ / ], F | Left stick, RT / LT, LB / RB, D-pad up/down, A, B, Y, X, D-pad left/right, RS | same positions | no |

## 7.0 Pictures

All 1280 × 720 JPEG, in `web/test/shots/r12-input/`.

| # | File | Shows |
|---|---|---|
| 7.1 | `logos-front.jpg` | Supreme box logo on the chest (drawn light on the red hoodie), Nike mark on the cap |
| 7.2 | `logos-back.jpg` | Brand name across the back |
| 7.3 | `logos-cap.jpg` | Close-up: the cap's mark and the chest box |
| 7.4 | (no shoe picture) | On the lite build's simple figures the feet sit at or below the road surface from close up. The shoe logos are confirmed by the test's count (two per pair) |
| 7.5 | `logos-shop.jpg` | The Supreme shop's try-on preview |
| 7.6 | `logos-wardrobe.jpg` | The wardrobe (the mirror screen) |
| 7.7 | `prompt-xbox.jpg`, `prompt-playstation.jpg`, `prompt-keyboard.jpg` | The same prompt with each kind of icon |
| 7.8 | `settings-controller.jpg` | Settings, Controller tab |
| 7.9 | `controls-screen.jpg` | The Controls screen (the controller list is further down the same screen) |
| 7.10 | `full-logos-front.jpg`, `full-logos-chest.jpg` | The full build's detailed people with the logos |
| 7.11 | `full-boot.jpg` | The full build in play |
| 7.12 | `phone-pad.jpg` | The phone worked with the controller |

## 8.0 Tests

All on the lite build unless stated. "Pass" means the test's own exit code was 0.

| # | Test | Result | Notes |
|---|---|---|---|
| 8.1 | `web/test/logos.mjs` (new) | Pass, 23 of 23 checks | Six logos on the player in one draw call, they follow the body, fade by distance, 7 to 10 of 12 townsfolk wear brands, the setting turns them off, shop preview and wardrobe show them, no new shaders after start-up |
| 8.2 | `web/test/logos.mjs` on the full build | Pass, 23 of 23 | Same checks on the detailed people |
| 8.3 | `web/test/gamepad.mjs` (new) | Pass, 51 of 51 checks | Title menu, driving, L3 look-back, crash rumble, on foot, shooting and its rumble, aim assist (and none with the mouse), prompts in keyboard / Xbox / PlayStation style, phone, map, pause, wardrobe, clothes shop, heist board, boat, plane, photo-mode controls, rebinding a button and a key, Settings rows, reset buttons, Controls screen, a binding kept after a reload. The map has no helicopter, so that check was skipped |
| 8.4 | `reload` | Pass | Run with `NH_HTML` set to the lite build (this test defaults to the full build) |
| 8.5 | `stores` | Pass | |
| 8.6 | `keys` | Pass | |
| 8.7 | `uicheck` | Pass | |
| 8.8 | `phone` | Fail: 5 checks, all failing before this round | The base branch `sbs-int-r10` fails the same group when run alongside it (3 message and mission-waypoint checks, plus cab-ride checks, which are flaky: a nearby car's "F: get in" prompt shows in place of the cab's). The pad checks in this test failed on the first run of this round (a d-pad let-go counted as an extra step in the phone's list). That was fixed and they now pass `(Needs Discussion)` |
| 8.9 | `social` | Pass | |
| 8.10 | Full build boot | Pass | Built with all assets (87 MB). Boots to play, no console errors, the detailed people on, 6 logos in 1 draw call, controller interface present, 756 MB of script memory |
| 8.11 | Draw calls and memory (logos) | 1 extra draw call, 5.3 MB | Whole frame: 112 with logos and 111 without (lite), 135 and 134 (full) |

Note for testers: one frame of this machine's software-drawn game takes about 1.6 to 1.8 seconds, longer than the 0.35 s after which a press counts as "held". The controller test therefore lets go of a simulated button from inside the page as soon as the game has read it. The game also counts a press read on only one frame as a tap.

## 9.0 Open questions

| # | Question |
|---|---|
| 9.1 | B now switches the camera when let go rather than when pressed, so that holding it can give up a task. D-pad left and right taps now act when let go too, so they can be held. Acceptable? `(Needs Discussion)` |
| 9.2 | Crew orders read the right-stick click directly (that file belongs to the crew session), so moving the horn button does not move crew orders. Should the crew session read the rebound button? `(Needs Discussion)` |
| 9.3 | Menus keep A to choose and B to go back whatever the player rebinds, as most games do. Keep it that way? `(Needs Discussion)` |
| 9.4 | The triggers cannot be rebound. Add a "swap triggers" option? `(Needs Discussion)` |
| 9.5 | Greet, film, the missions list and the hour earlier/later have no controller button yet. Put them on the pause menu or a radial? `(Needs Discussion)` |
| 9.6 | Not tried on a real controller or a real graphics card. One check on each before release `(Needs Discussion)` |
| 9.7 | How often townsfolk wear brands, and which brands go with which job (section 3.4) `(Needs Discussion)` |
| 9.8 | On the full build's detailed people the chest box sits a little high, near the collar. The cap does not appear on the full-build character's head at all, so its logo cannot be seen there. Lower the chest mark a few centimetres there, and look at why the cap is missing? `(Needs Discussion)` |
| 9.9 | The `phone` test's message, waypoint and cab checks also fail on the base branch. Who owns that fix? `(Needs Discussion)` |
