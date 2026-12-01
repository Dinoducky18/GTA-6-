# REPORT — SBS HD Vehicles: helicopters, small planes and boats

Branch `sbs-hd-vehicles`. Editions: **Full** and **Light** (and the coming desktop HD edition, which runs Full's code). **Mini is unchanged**: nothing of this piece is installed there.

## 1.0 Purpose

| # | Item |
| --- | --- |
| 1.1 | Make the game better with new things to drive: helicopters the player can fly, the small plane made fully usable (take-off, landing, stall warning), and the boats given wakes, spray, docking and getting in and out at the shore. |
| 1.2 | Give the final heist ("The Meridian Job") its real helicopter getaway, replacing the placeholder that fell back to a car. |
| 1.3 | Make the police react sensibly when the player is in the air or on the water. |

## 2.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 2.1 | Flyable helicopters (three kinds), with take-off and landing on open ground, helipads, roofs and piers; rotor wash; damage and crash; keyboard, mouse and gamepad; a chase camera; altitude and speed on the HUD | Helicopter weapons, passengers the player can seat, winches |
| 2.2 | The small plane (Cessna) on the Airfield's runway: take-off, landing, stall warning, crash | New aircraft types, retractable flaps, instruments beyond the HUD dial |
| 2.3 | Speedboat and jet ski: buoyancy on the existing waves (already there), wake and spray (new), docking at piers (new), getting in from a pier and out onto a pier or beach (new) | Police boats (optional in the brief: not built, see 9.0) |
| 2.4 | The helicopter getaway of the final heist | Changes to the heist's other steps |
| 2.5 | The police: their helicopter comes for aircraft and boats and follows aircraft | New police vehicles |
| 2.6 | A small data table of spawn points that other pieces (the bigger map's airport and marina) can add to | Editing `world/plan.js`, materials or asset loading (left alone, as asked) |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | "Light" is the Light edition built with `--light` (Full's code with smaller assets), so everything that is on in Full is on in Light. |
| 3.2 | The desktop HD edition will run Full's code unchanged, so it gets all of this with no extra work. |
| 3.3 | A roof the helicopter can land on is the flat top of a building as the game's collision boxes know it; once the helicopter stands on it, it becomes walkable (a "platform" the game already understands). |
| 3.4 | Arcade-friendly flight is preferred over a strict simulation: the hover assist is **on by default** and can be switched off. |
| 3.5 | Vehicle names are invented (Meridian Air MH-4 Sparrow, Harbor Heavy H-9 Pelican, Channel 6 News Sparrow) to avoid real brands. |

## 4.0 Constraints

| # | Constraint | How it was met |
| --- | --- | --- |
| 4.1 | Mini stays as it is | The whole piece is installed with `if (!MINI)`; boot test on Mini passes (see 8.0). |
| 4.2 | No per-frame allocations | All maths uses reusable scratch vectors; effects live in fixed typed arrays; the helicopter's HUD object and its text are reused (rebuilt only when the rounded numbers change). |
| 4.3 | Models from simple primitives or CC0 models | The helicopter uses the game's **own** Blender helicopter model already in the repository (`web/models/cars/heli.glb`, original work made for this game by `web/tools/blender/cars/build_vehicles.py`) painted per type, with a fallback made of boxes, cylinders and spheres. No new outside models, so no new licences. |
| 4.4 | Nothing loaded until needed | Helicopters, planes and boats of the table are made only when the player comes within 700 m of their place; the effects' buffers are made the first time something sprays or smokes. |
| 4.5 | Do not edit `world/plan.js`, materials or asset loading | Not edited (plan.js is only read for the Airfield's and airport's positions). |
| 4.6 | Time box about 6 hours | Met; police boats left out (optional). |

## 5.0 Controls

### 5.1 Helicopter

| Action | Keyboard and mouse | Gamepad |
| --- | --- | --- |
| Climb / sink (collective) | W / S | RT / LT |
| Fly forward / back (cyclic) | Up / Down arrow | Left stick up / down |
| Lean left / right (cyclic) | Left / Right arrow | Left stick left / right |
| Turn left / right (pedals) | A / D (Q / E also); hold the right mouse button and move the mouse | LB / RB |
| Look round | Mouse | Right stick |
| Camera: chase / cockpit | C | B (tap) |
| Get in / out (out only when landed) | F | Y |
| Back to its pad | R | D-pad down |

### 5.2 Small plane (unchanged keys)

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Throttle up / down, brakes on the ground | W / S | RT / LT |
| Nose down / up | Up / Down arrow | Left stick |
| Roll | A / D | Left stick |
| Rudder | Q / E | LB / RB |

### 5.3 Boats (unchanged keys)

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Throttle / reverse | W / S | RT / LT |
| Steer | A / D | Left stick |
| Cast off from a dock | W | RT |
| Step ashore (onto the pier, quay or beach) | F | Y |

### 5.4 Settings

| Setting | Where | Default | What it does |
| --- | --- | --- | --- |
| Helicopter hover assist | Settings, Flying | On | On: W and S ask for a climb or sink rate, the sink is eased near the ground for soft landings, and with the keys let go the helicopter levels itself and holds its place. Off: the collective lever stays where you put it and nothing levels by itself. |

## 6.0 What changed

### 6.1 For the player

| # | Change |
| --- | --- |
| 6.1.1 | **Helicopters to fly**: two on the Airfield's apron, one at the edge of Meridian International, a news helicopter on a Downtown roof, one at the Harborside heliport. Shown on the map as "Helicopter". |
| 6.1.2 | The rotor spools up in about four seconds when you sit in it; the helicopter climbs along the rotor's tilt, banks into turns at speed, gets a little extra lift close to the ground, and throws dust (or spray over water) from under the rotor when low. |
| 6.1.3 | Hard landings hurt it; walls, trees and the rotor hitting something damage it; smoke from half damage; broken, it falls burning, you are thrown clear (and hurt), and a new one is back on its pad later. |
| 6.1.4 | HUD: speed on the dial; altitude above what is below (ground, roof or water), climb rate, rotor spool-up and "DAMAGE" underneath. |
| 6.1.5 | **The small plane** can now really take off from the runway (before, the wheels never let go of the ground) and shows "SLOW" then "STALL" with a warning horn. |
| 6.1.6 | **Boats** leave a foam wake and throw spray from the bow (a rooster tail from a jet ski); a pier's deck stops them (they used to sail under it); stopped beside a pier they **dock** and stay there; F steps you out onto the pier, quay or beach; you can get in from the pier's edge. One more speedboat and jet ski at the Boardwalk pier, one more speedboat at the Harborside quay. |
| 6.1.7 | **The police** send their helicopter from two stars when you are in the air, from three on the water (patrol cars cannot follow); it follows aircraft from behind and above and sees you within 320 m; no road blocks while flying or sailing. |
| 6.1.8 | **The final heist** now offers "By helicopter": a helicopter waits near the vault, you fly to a roof where the rest of the crew wait, land beside them, then lose the police helicopter (out of its sight for 12 seconds and more than 350 m away). |

### 6.2 For the developers (files)

| # | File | What |
| --- | --- | --- |
| 6.2.1 | `web/src/vehicles/heli.js` (new) | The helicopter: flight model, assist, landing on any surface, collisions, damage, crash, HUD |
| 6.2.2 | `web/src/game/airsea/index.js` (new) | Installs the piece: spawn slots in the fleet, roof/open-ground/water search, rotor wash, wakes, spray, smoke, docking, shore spot, stall warning, settings row |
| 6.2.3 | `web/src/game/airsea/spawns.js` (new) | **The spawn data table** `VEHICLE_SPAWNS` and `addVehicleSpawns(rows)` for new areas |
| 6.2.4 | `web/src/game/airsea/fx.js` (new) | Fixed pools of spray, fire, dust, smoke and wake strips (three draw calls) |
| 6.2.5 | `web/src/game/airsea/getaway.js` (new) | `game.heliGetaway.start({ from, to, mission, done })`, the hook the story already called |
| 6.2.6 | `web/src/vehicles/plane.js` | Take-off fix, level wheel model, stall warning |
| 6.2.7 | `web/src/vehicles/boat.js` | Pier decks stop boats; `place()` clears the dock |
| 6.2.8 | `web/src/crime/response.js` | Police helicopter for aircraft and boats; no road blocks off-road |
| 6.2.9 | `web/src/game/game.js`, `camera.js`, `fleet.js`, `core/input.js`, `core/settings.js` | Install call; getting out (land first; onto piers); helicopter chase camera; heights for roof slots; helicopter key mapping; `heliHover` setting |
| 6.2.10 | `wheel.js`, `nav.js`, `activities.js`, `sidelife.js`, `roster.js`, `quake.js`, `jobkit.js`, `wxgame.js`, `ambience.js`, `spaces.js` | Treat the helicopter like an aircraft where they already treated planes specially |
| 6.2.11 | `web/src/game/finale/index.js` | The board's text for "By helicopter" |
| 6.2.12 | `web/test/heli_fly.mjs`, `plane.mjs`, `boats.mjs` (new); `finale.mjs` | New tests; the finale test now expects the helicopter to be offered when it exists |
| 6.2.13 | `web/README.md` | Section "Helicopters, small planes and boats" |

### 6.3 Adding spawn points from another area

| # | Field | Meaning |
| --- | --- | --- |
| 6.3.1 | `id` | Unique name (duplicates are ignored) |
| 6.3.2 | `kind` | `'heli'`, `'plane'` or `'boat'` |
| 6.3.3 | `type` | Index into the type list (helicopter 0–2, plane 0–3, boat 0–6) |
| 6.3.4 | `x`, `z`, `yaw` | Position (metres) and heading |
| 6.3.5 | `find`, `r` | `'open'` ground, `'roof'` (with `minH`, `maxH`, `minSize`) or `'water'` within `r` metres; none = exactly there |
| 6.3.6 | `label` | Map label |

Example: `import { addVehicleSpawns } from '../game/airsea/spawns.js'; addVehicleSpawns([{ id: 'marina-2-jetski', kind: 'boat', type: 0, x: 1200, z: 900, find: 'water', r: 80 }]);` — picked up by the game within a second, even after start.

## 7.0 Business rules

| # | Rule |
| --- | --- |
| 7.1 | Aircraft and boats from the table are free to use (rentals); taking them is not a crime. |
| 7.2 | You can leave a helicopter only when it is on its skids; a plane only when slow on the ground. |
| 7.3 | A helicopter landing faster than about 7.5 m/s downwards, 16 m/s sideways or tilted more than about 56° breaks it; 4.2–7.5 m/s is a "Hard landing" with some damage. |
| 7.4 | A wrecked helicopter returns to its pad 25 seconds after the crash once the player is more than 60 m from it. |
| 7.5 | A boat docks when it is under 2.2 m/s, within 9 m of a pier or the shore, with no throttle; W or S casts off. |
| 7.6 | Getaway: the crew board after 2.5 s on the ground within 14 m of them; the job's escape ends when the police helicopter has been out of sight for 12 s at more than 350 m, or the stars run out. A wrecked helicopter fails the step. |

## 8.0 Error handling

| # | Situation | What happens |
| --- | --- | --- |
| 8.1 | No roof or open ground can be found for a waiting place | Tried again each second while the player is within 700 m, up to 6 times; then the place is dropped silently (no map marker). |
| 8.2 | The getaway cannot find open ground near the vault | `start()` returns false and the story's own fall-back (the car) is used, as before. |
| 8.3 | The mission moves on without the getaway (abort, failure, the tests' auto-play) | The getaway removes its marker, crew figures and waypoint. |
| 8.4 | Player inside a crashing helicopter | Thrown clear after it hits the ground, 45 damage, message; the wreck burns. |
| 8.5 | Saving while flying | The autosave waits until the aircraft is on the ground (the game's existing rule); a manual save still works. |

## 9.0 Tests

All run one browser at a time with `NH_HTML=<file> timeout 2400 node web/test/<test>.mjs`.

| # | Test | Build | Exit code | Result |
| --- | --- | --- | --- | --- |
| 9.0.1 | `heli_fly.mjs` (new) | lite | 0 | 27 of 27 checks passed |
| 9.0.2 | `plane.mjs` (new) | lite | 0 | 11 of 11 checks passed |
| 9.0.3 | `boats.mjs` (new) | lite | 0 | 17 of 17 checks passed |
| 9.0.4 | `boot.mjs` | Full | 0 | Passed |
| 9.0.5 | `boot.mjs` | Light | 0 | Passed |
| 9.0.6 | `boot.mjs` | Mini | 0 | Passed (nothing of this piece installed) |
| 9.0.7 | `reload.mjs` | lite | 0 | Passed |
| 9.0.8 | `minigun.mjs` | lite | 0 | Passed |
| 9.0.9 | `heists.mjs` | lite | 0 | 8 of 8 checks passed |
| 9.0.10 | `finale.mjs` (updated: expects "By helicopter" to be offered) | lite | 0 | 4 of 4 checks passed; the tunnel/helicopter plan now plays through as a helicopter getaway |
| 9.0.11 | `heli.mjs` (the police helicopter being shot down) | lite | 0 | Passed |

Note: in this container the Full and Light builds were made without the downloaded photo textures ("no assets"); the vehicle models (including the helicopter) are embedded in every build and were used by the tests.

### 9.1 What the new tests check

| Test | Checks |
| --- | --- |
| `heli_fly.mjs` (27 checks) | table rows in the fleet; helicopter waits on the apron; getting in; spool-up and take-off; HUD altitude (object reused); hover hold; forward flight; turning; gamepad stick, triggers and bumpers; assist off keeps the lever; landing on open ground undamaged; saving in it and beside it and continuing the save; landing on a Downtown roof and walking out onto it; police helicopter follows at two stars, no road blocks; crash into the ground (burns, player thrown clear and hurt); wreck back on its pad; wall damage; the getaway from start to "got away"; the board offers the helicopter; no page errors |
| `plane.mjs` (11 checks) | Cessna waits on the apron; getting in; throttle and rolling; take-off from the runway; stall warning; recovery; landing on the runway and braking to a stop; saving in it and beside it; police helicopter at two stars; crash and return to the apron; no page errors |
| `boats.mjs` (17 checks) | boats at the pier; getting in from the pier's edge; driving and turning; floating (height follows the water, pitches and rolls); wake and spray; not passing through the pier; docking and being held; stepping onto the pier; the docked boat stays; saving beside and in it; getting out onto a beach; jet ski spray; police helicopter at three stars; no page errors |

## 10.0 Open questions

| # | Question |
| --- | --- |
| 10.1 | Police boats were optional and are not built; the police helicopter covers the water from three stars. Build police boats in a later piece? `(Needs Discussion)` |
| 10.2 | Hospital roof helipads in the suburbs are drawn by the district builder but not recorded anywhere the game can find them later; helicopters there would need the district code to add rows with `addVehicleSpawns`. Wanted? `(Needs Discussion)` |
| 10.3 | The bigger map's airport and marina (sbs-hd-map) should add their own rows to the spawn table (6.3); the exact positions are theirs to choose. `(Needs Discussion: confirm with that session)` |
| 10.4 | The hover assist is on by default for everyone; should "off" be offered as a "realistic" preset in the difficulty settings too? `(Needs Discussion)` |
| 10.5 | The mouse turns the helicopter only while the right button is held (so that it can still look round). Some players may prefer mouse steering always on. `(Needs Discussion)` |
| 10.6 | The getaway's crew are simple figures standing on the roof; the four named crew members are not shown climbing in. Enough for now? `(Needs Discussion)` |
| 10.7 | The plane's HUD still makes a small text object each frame (code from before this piece); harmless, but could be tidied like the helicopter's. `(Needs Discussion)` |
