# SBS round 30: the body changes with how you live (branch `sbs-r30-body`)

What the owner asked for, in their words: "Dynamic body reactions where over time: if you don't shave you get a
beard, if you don't take a shower you get dirty, if you go to the gym you get muscles, based on how much food you
eat, how fat you get, etc."

## 1.0 Purpose

| # | Item | Status |
| --- | --- | --- |
| 1.1 | A body for each of the four playable characters, kept in the save: beard, hair, dirt, sweat, wet clothes, muscle, body fat, fitness, sun tan, tiredness, hunger, bruises, cuts and bandages | Done (`web/src/game/body.js`) |
| 1.2 | Causes over game time at gentle rates, all in one table | Done: `RATES` at the top of `body.js` (see 7.0) |
| 1.3 | What shows on the player's figure, without sudden jumps | Done: stubble thickens smoothly; beard and haircut stages; grime on skin and clothes; sweat and wet clothes; tan; body shape (see 5.3). Tan lines and visible injuries not done `(Needs Discussion)` |
| 1.4 | What it changes in play (lightly) | Done: sprint length, swimming speed, jump height, melee strength, aim when tired, people reacting to a smell (see 5.4) |
| 1.5 | The phone's Health app in plain words | Done (picture: `web/test/shots/r30body/full_health_app.jpg`) |
| 1.6 | Places: home bathroom (shower, sink and mirror to shave), barber, gym, food everywhere, bed | Done (see 5.5) |
| 1.7 | Cost: a cheap update; shape changed rarely; the Mini edition not slower | Done: 1,000 updates take about 1 ms here (see 8.0) |
| 1.8 | A test that fast-forwards game days, and old saves | Done: `web/test/r30body.mjs`, 12 checks |

## 2.0 Scope

| # | In scope (changed here) | Out of scope (other sessions) |
| --- | --- | --- |
| 2.1 | New: `web/src/game/body.js` (the whole system and the Health app), `web/test/r30body.mjs` (the test) | People and children models (`sbs-r29-children`) |
| 2.2 | Wiring: `game/game.js` (install, save, load; plus a missing import fixed, see 9.1) | Renderer (`sbs-r30-graphics`) |
| 2.3 | Food counted where it is sold: `world/interiors/interact.js` (counters, fridge), `game/stores.js` (chain stores) | UI and HUD (`sbs-r30-ui`): no new HUD meter was added; the sprint shows as a hint line only |
| 2.4 | Workouts counted: `game/venue_games.js` (gym rooms), `game/activities_map.js` (gym on the map) | Props and interior detail (`sbs-r30-details`): no new furniture; the existing bath and basin were given a use |
| 2.5 | Light touches to shared files: `world/interiors/floorplan.js` (the bath and basin get a use, one line), `game/humans.js` (the player's bone girth and clothes grime, about 15 lines), `game/figure.js` (one stubble block for the Mini edition, one line) | |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | Time is game time. A game day lasts the "day length" setting (12 real minutes by default), so a game hour is 30 real seconds. A beard that is full after 14 game days takes about 2.8 hours of real play. |
| 3.2 | Sleeping and showering move the game's clock forward, so their hours count too. |
| 3.3 | Each of the four has their own body. Time passes for all four (everyone's beard grows); only the one being played earns from exercise. |
| 3.4 | The characters eat some meals "off screen" (70 % of what they burn at rest), so a player who never buys food slowly gets thinner instead of starving. `(Needs Discussion)` |
| 3.5 | A save from before this round starts everyone as they were designed: Dez broad and heavy-set, Lena lean and fit, and so on. Nothing looks different until time passes. |
| 3.6 | Women in the cast do not grow facial hair. |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | No graphics card here (software drawing) | Pictures of three builds: lite (block figures), full with the people pack (fetched here from the CC0 MakeHuman sources; skinned figures) and Mini |
| 4.2 | The Mini edition must not get slower (another session tunes it for 30 fps on Dell Latitude 3190 laptops) | Mini uses the same rules; its figure gets only a re-plan of its blocks when a value moves enough to see, and one extra block for stubble |
| 4.3 | No new npm packages, no change to security or CSP | None added |
| 4.4 | Other sessions own the people models and renderer | Changes there are a few marked lines (search for `round 30`) |

## 5.0 What was built

### 5.1 The body's numbers

| # | Number | Range | Plain meaning |
| --- | --- | --- | --- |
| 5.1.1 | Beard | days since a shave | 0 clean shaven, stubble after a few hours, short beard from 6 days, full beard from 14 |
| 5.1.2 | Hair | days since a haircut | a short cut grows one step longer at 5, 12 and 25 days |
| 5.1.3 | Dirt, sweat, wet | 0 to 1 | "Clean" to "Filthy", "Dry" to "Dripping", "Dry" to "Soaked" |
| 5.1.4 | Muscle, body fat, fitness | 0 to 1 | e.g. muscle "Slight / Average / Toned / Muscular / Very muscular" |
| 5.1.5 | Tan, tiredness | 0 to 1 | "Pale" to "Deep tan"; "Rested" to "Exhausted" |
| 5.1.6 | Stomach | kcal waiting to be digested | "Full" to "Hungry" |
| 5.1.7 | Bruise, cut, bandage | 0 to 1, yes/no | heal by themselves; a bandage makes a cut heal three times faster |

### 5.2 Where each character starts

| # | Character | Muscle | Body fat | Fitness |
| --- | --- | --- | --- | --- |
| 5.2.1 | Mara | 0.40 | 0.22 | 0.50 |
| 5.2.2 | Dez | 0.65 | 0.42 | 0.40 |
| 5.2.3 | Lena | 0.35 | 0.18 | 0.80 |
| 5.2.4 | Tomas | 0.35 | 0.38 | 0.35 |

### 5.3 What shows on the figure

| # | Effect | Full build (skinned people) | Lite build (blocks, with clothes system) | Mini edition (blocks) |
| --- | --- | --- | --- | --- |
| 5.3.1 | Stubble | painted on the skin, thickening smoothly | a stubble block, its colour thickening smoothly | one stubble block (the cheap version) |
| 5.3.2 | Short and full beard | beard strands (the barber's own beards) | beard blocks | stubble block, darker |
| 5.3.3 | Hair growing out | bald → buzz → cropped → short | the same | a shaved head grows hair back |
| 5.3.4 | Dirt | the skin a little darker and browner; blotchy grime on the clothes, worst on trousers and shoes | skin and clothes colours shift to dusty brown | the same as lite |
| 5.3.5 | Sweat, wet clothes | the existing sweat sheen and soaked-cloth look, now also from rain and swimming | the same | the same |
| 5.3.6 | Muscle and fat | bones widened across (not along), so chest, belly, arms and thighs fill out and the clothes follow | blocks wider and deeper, the belly most with fat | the same |
| 5.3.7 | Tan | skin warmer and darker | the same | the same |

Stages that cannot fade smoothly (no beard → short beard → full beard; a haircut step) remake the figure once at that
moment, which is the same thing that happens when the barber changes the look. Everything else changes gradually.

### 5.4 What it changes in play

| # | Effect | Rule |
| --- | --- | --- |
| 5.4.1 | Sprint | Lasts 10 s + 30 s × fitness − 12 s × extra fat (fat over 0.35). When it runs out you jog at 72 % speed until you get your breath back (a hint says so). It refills in about 8 s, slower when tired. Measured: fit and lean 37 s, unfit and heavy 11 s. |
| 5.4.2 | Swimming | Speed × (0.9 + 0.25 × fitness − a little for heavy fat) |
| 5.4.3 | Jumping ("climbing") | Up to 12 % higher with muscle, up to 15 % lower when heavy |
| 5.4.4 | Melee | The strength used for blows rises by 0.15 × muscle gained |
| 5.4.5 | Aim | The spread of shots grows by up to 50 % when exhausted (measured 3.6 → 5.4) |
| 5.4.6 | People | When very dirty or sweaty (hygiene under 0.35), people walking within 2.6 m step aside and one says something ("Ugh, somebody needs a shower."), at most every 25 seconds |
| 5.4.7 | Hunger | When hungry you can eat even at full health (before, food was refused at full health) |

### 5.5 Places and actions

| # | Place | What you can do |
| --- | --- | --- |
| 5.5.1 | Home bathroom (your home, a property you own, a hotel room you paid for) | The bath: "take a shower" (15 game minutes, all dirt and sweat gone). The basin: the mirror, to shave back to your usual look, shave it all off, keep the beard you have grown as your new look, or just wash your face |
| 5.5.2 | Barber | Any paid visit also counts as a haircut and a trim |
| 5.5.3 | Gym rooms (bench, punch bag, treadmill) and gym markers on the map | Weights and punch bag build muscle; the treadmill builds fitness |
| 5.5.4 | Health app, at home | "Work out at home": half an hour of push-ups, sit-ups and squats (smaller gains than a gym) |
| 5.5.5 | Restaurants, stores, petrol stations, vending machines, the fridge at home | Calories by what the food is: a Big Mac meal about 1,000 kcal (junk), a salad about 320 (healthy), water 0, coffee 5 (and less tired). Bandages and first aid kits put a bandage on a cut |
| 5.5.6 | A bed (yours or a paid hotel room) | Sleep: tiredness gone, sweat dries; the hours slept count for beard, hunger and healing |
| 5.5.7 | Outdoors | Sun tans you (afternoon, clear sky), rain soaks your clothes, swimming washes a little dirt off and wets you through, a crash or being knocked down makes you dirty |

## 6.0 The Health app

Shows, for the character being played: beard ("Light stubble (2 days since a shave)"), hair, clean, sweat, clothes
(dry or wet), sun; muscle, body fat and fitness in words with a number; how many seconds of sprint you have; hunger,
calories eaten and burnt today (and "mostly junk" if so), tiredness, injuries; up to three tips ("A shower at home
would help: people are noticing."); and the home workout. It is on the phone in every edition, Mini included.

## 7.0 Business rules: every rate (one table, `RATES` in `web/src/game/body.js`)

Per game hour unless it says otherwise.

| # | Rule | Value |
| --- | --- | --- |
| 7.1 | Stubble starts showing / is fully dark | 0.25 days / 3 days after a shave |
| 7.2 | Short beard / full beard | from 6 days / from 14 days |
| 7.3 | Short haircut grows one step | at 5, 12 and 25 days after a cut |
| 7.4 | Dirt from just living | +0.008 (about 0.19 a day) |
| 7.5 | Dirt from sweat | +0.03 × sweat |
| 7.6 | Dirt from a crash / being knocked down | +0.15 (scaled by the crash) / +0.08 |
| 7.7 | Swimming | dirt down by 0.6 an hour, but not below 0.12; sweat gone; soaked |
| 7.8 | Shower | dirt and sweat to 0; damp (0.5) |
| 7.9 | Sweat while sprinting / at rest / in the heat | +0.9 / −0.5 / +0.08 × heat |
| 7.10 | Sweat from a gym set | +0.35 × how well it went |
| 7.11 | Rain on wet clothes / drying (shade, sun) | +3 × rain strength / −0.6, −1.2 |
| 7.12 | Muscle from a full gym set / home workout | +0.012 / +0.006, less the more you already have (× (1.1 − muscle)); × 1.25 if protein was eaten in the last 24 hours |
| 7.13 | Muscle loss | after 48 hours with no workout: −0.006 a day (floor 0.08); also −0.01 a day when starving with no fat left |
| 7.14 | Fitness from sprinting / swimming / a treadmill set / home workout | +0.02 / +0.03 per hour of it / +0.012 / +0.006, less the fitter you are |
| 7.15 | Fitness loss | after 24 hours with no cardio: −0.008 a day (floor 0.08) |
| 7.16 | Calories burnt at rest | 2,000 kcal a day + 400 × muscle |
| 7.17 | Calories burnt moving | sprint 700, swim 550, walk 120 per game hour of it; a gym set 150 |
| 7.18 | Digesting | up to 500 kcal an hour from the stomach |
| 7.19 | Meals off screen | 70 % of the resting need `(Needs Discussion)` |
| 7.20 | Fat from calories | 1 / 60,000 per kcal over or under (2,000 kcal a day too many ≈ +0.033 a day); junk counts 15 % more, healthy food 7.5 % less; floor 0.03 |
| 7.21 | Tan | +0.012 × the afternoon heat, outdoors on foot; −0.02 a day |
| 7.22 | Tiredness | exhausted after 20 hours awake; sprinting adds 0.05 an hour; coffee or an energy drink −0.12; sleep resets |
| 7.23 | Bruise / cut from damage | +1/80 per health point lost / 35 % chance of a cut on a hit of 5 or more |
| 7.24 | Healing | bruise −0.3 a day; cut −0.15 a day, three times faster bandaged |
| 7.25 | Smell reaction | hygiene under 0.35, people within 2.6 m, one remark every 25 s at most |

Measured with the test (7 game days): four Big Mac meals a day, 0.42 → 0.89 body fat; a week of eating nothing,
0.42 → 0.35; 40 gym sets with steak over 20 days, muscle 0.65 → 0.82; then 30 idle days, back to 0.64.

## 8.0 Cost

| # | Item | Result |
| --- | --- | --- |
| 8.1 | Every frame | a few additions (what the player is doing: sprinting, swimming, walking, rain, sun) |
| 8.2 | Twice a second | a few dozen numbers for the four; the figure is touched only if something moved enough to see |
| 8.3 | 1,000 updates | about 1 ms in total here |
| 8.4 | Figure remade | only when a beard or haircut passes a stage (a handful of times a game week), at most once every 5 s |
| 8.5 | Skinned figures | the girth is a 3 × 3 multiply per bone for the player's figure only; everyone else unchanged |
| 8.6 | Mini | the same small update; one extra stubble block on the player's head |

## 9.0 Error handling

| # | Case | What happens |
| --- | --- | --- |
| 9.1 | A save with a car could not be loaded (`SPECS is not defined` in `game.js`, a bug already on main: the name was used but never imported) | Fixed: the import was added. This also affected the existing save-and-load tests `(Needs Discussion: confirm no other branch fixes it differently)` |
| 9.2 | A save from before this round | No `body` in it: everyone starts as designed (tested) |
| 9.3 | Damaged numbers in a save | Each number is checked and kept in range; missing ones take the starting value |
| 9.4 | No figure yet, or a cut scene running | The figure is not remade until it is safe |
| 9.5 | A failure while recording damage | Never stops the damage itself |
| 9.6 | Shower or sleep with the police after you | Refused with a message, as sleeping already was |
| 9.7 | Someone else's bathroom | "This is somebody else's bathroom" |

## 10.0 Tests

### 10.1 New test: `web/test/r30body.mjs` (lite build)

| # | Check | Result |
| --- | --- | --- |
| 10.1.1 | install, beard, hair, dirt, muscle, fat, play, smell, places, save (and an old save), app, cost | 12 of 12 passed on the lite build, on the full build with the people pack (skinned figures), and on the Mini edition |

### 10.2 Regression

| # | Test | Result |
| --- | --- | --- |
| 10.2.1 | boot (lite) | passed |
| 10.2.2 | reload (save and load) | passed |
| 10.2.3 | firstdrive | passed |
| 10.2.4 | r25crash | passed |
| 10.2.5 | people_hd / faces (full build with the people pack) | one check fails in each, the same one: "the shared detail and fabrics at 1024 px" (0 × 0). It needs the People HD files (`web/assets/peoplehd/`, made by `web/tools/people_hd.py`), which are not in this container; nothing this round touches. Every other check passed `(Needs Discussion: re-run where People HD is built)` |
| 10.2.6 | boot (Mini) | passed |

## 11.0 Pictures (`web/test/shots/r30body/`)

| # | What | Files |
| --- | --- | --- |
| 11.1 | Clean shaven, stubble (2 days), short beard (8 days), full beard (16 days) | `lite_beard_0_cleanshaven.jpg` … `lite_beard_3_full.jpg`; the same with the people pack: `full_beard_*.jpg`; Mini: `mini_beard_*.jpg` |
| 11.2 | Clean, dirty (3 days and a sprint) | `lite_dirt_0_clean.jpg`, `lite_dirt_1_dirty.jpg`; `full_dirt_*.jpg`, `mini_dirt_*.jpg` |
| 11.3 | Thin, average, muscular, heavy | `lite_shape_thin.jpg`, `lite_shape_average.jpg`, `lite_shape_muscular.jpg`, `lite_shape_heavy.jpg`; `full_shape_*.jpg`, `mini_shape_*.jpg` |
| 11.4 | The Health app | `lite_health_app.jpg`, `full_health_app.jpg`, `mini_health_app.jpg` |

## 12.0 Open questions

| # | Question |
| --- | --- |
| 12.1 | Should characters eat "off screen" (70 % of their resting need), or should a player who never buys food get thin quickly? `(Needs Discussion)` |
| 12.2 | Tan lines (pale where clothes were) need the skin shader to know what was worn while tanning: not done. Today the tan is even all over. `(Needs Discussion)` |
| 12.3 | Bruises, cuts and bandages are tracked and shown in the Health app but are not drawn on the body. `(Needs Discussion)` |
| 12.4 | There are no pedal bicycles in the game, so "cycling builds fitness" has nothing to attach to; motorbikes do not count. `(Needs Discussion)` |
| 12.5 | Should a sprint meter appear on the HUD? That belongs to the UI session; today only a hint line shows when you are out of breath. `(Needs Discussion)` |
| 12.6 | Are the speeds right? With 12-minute days a full beard takes about 2.8 hours of play and three days without a wash makes you "Dirty". All are in one table and easy to change. `(Needs Discussion)` |
| 12.7 | Skin dirt on the skinned people is a darker, browner tint all over (adding a blotchy pattern needs a new value in the shader that the renderer owns); clothes do get blotchy grime. `(Needs Discussion)` |

## 13.0 Notes for the other sessions

| # | Note |
| --- | --- |
| 13.1 | `game/humans.js` (people models, renderer): `writeBones` multiplies a figure's bone turn by `f.bodyScale` (3 × 3 per bone) when it is set: only the player's figure has it. The cloth instances' last value (`aP.w`, was always 0) now carries `f.bodyDirt`, and `CLOTH_ALBEDO` darkens the clothes by it. Both are marked `round 30`. |
| 13.2 | `game/figure.js`: one stubble block in the plain blocks figure (Mini), drawn only when `look.stubble` > 0.1 (only the player's). |
| 13.3 | `world/interiors/floorplan.js`: the bath and basin in homes and hotel rooms now carry `use: 'bath'` and `use: 'basin'`; no furniture added or moved. |
| 13.4 | `game/game.js` was missing `import { SPECS } from '../vehicles/carmodels.js'` (used when loading a save with a car since round 28); added. |
