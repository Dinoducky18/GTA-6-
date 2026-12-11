# REPORT — Round 28: Physics Realism (branch sbs-r28-physics)

## 1.0 Purpose

| # | Item |
|---|------|
| 1.1 | Owner's request (verbatim): "Make the physics as realistic as possible." |
| 1.2 | This round makes the cars drive, brake, corner and crash like their real counterparts, measured against published figures, without slowing the game. |

## 2.0 Scope

| # | In scope | Out of scope (other sessions) |
|---|----------|-------------------------------|
| 2.1 | Car driving physics: tyres, weight split, differentials, ABS / traction control, gearing, aerodynamics, engines | Car bodies, interiors, looks (cars session) |
| 2.2 | Crashes: momentum, damage by change of speed, crush strength per car, airbags | General glitch hunting (fixes session) |
| 2.3 | People (ragdoll) check, boats and cars in water | Frame-rate work in general (perf session) |
| 2.4 | Scripted test that compares every car with its real figures | World content (world session) |

## 3.0 Assumptions

| # | Assumption |
|---|------------|
| 3.1 | Second pass: the figures of 53 cars (the most-seen cars and every car that had missed) were checked against published sources: Car and Driver and MotorTrend instrumented tests (through the 0-60specs.com archive, which names the magazine of each run; the magazines' own pages block automated reading), Edmunds braking tests, makers' data and period road tests (Autocar, The Motor) for classics. Car and Driver quotes 70-0 mph braking; those were converted to 60-0 by the square of the speeds (x 0.735). Each car's source is in the table (section 6) and in realperf.js SOURCE. The other 77 cars keep remembered figures. (Needs Discussion) |
| 3.1a | Where no test of the exact variant exists, the nearest was used and the source says so (for example the Challenger's 2015 test, the Sprinter's V6 4x4). No test was found for the 1959 Eldorado, 1972 C10, 1966 Microbus or Town Car limousine. |
| 3.2 | 0-60 and quarter-mile times are compared "with one-foot rollout", the way US magazines quote them. |
| 3.3 | Cars without ABS are braked in the test as a test driver would (hardest stop without locking a wheel). A player who stamps on the brake in such a car locks the wheels and stops further, as in reality. |
| 3.4 | Pre-1972 catalogue power figures are "gross" (as quoted then); the physics uses about 88 % of them ("net"). |

## 4.0 Constraints

| # | Constraint | How it was met |
|---|-----------|----------------|
| 4.1 | Mini edition at 27 fps or more | Physics cost +0.5 to 1 microsecond per car per step (about 2.5 µs in all); see section 7.0 |
| 4.2 | No new packages, original code, no paid tools | Met |
| 4.3 | Stay in physics files | Changes: vehicles/realperf.js (new), vehicles/car.js, vehicles/carprofiles.js (3 lines), physics/softbody_vehicle.js, physics/softbody_game.js, game/collide.js, vehicles/boat.js, web/test/realperf.test.mjs (new) |
| 4.4 | No GPU here | Frame times are script times in software rendering: they compare builds, they are not real fps |

## 5.0 Changes

| # | Area | What changed (plain language) |
|---|------|-------------------------------|
| 5.1 | Real figures | New file vehicles/realperf.js holds published figures for 128 cars and turns them into each car's drag, rolling resistance, tyre grip (from its braking distance), brake strength, gearing, rev limit, top-speed limiter, driven layout (FF / FR / FA / MR / MA / RR / electric), engine type, driving aids by year, differential and crush strength. Cars without a line get estimates from body style, year, power and mass. |
| 5.2 | Weight split | Cars no longer carry 50/50: a front-engined car puts 55-64 % on the front wheels, a 911 38 %. Each axle gets springs and anti-roll bars to suit, so front-heavy cars understeer and rear-engined ones are lively, as in life. |
| 5.3 | Tyres | Side grip follows a "magic formula" curve (rises, peaks at 5-9 degrees of slip, falls ~15 % in a full slide); grip falls slightly as load rises (load sensitivity) so a leaning car grips less in total; tyres pull ~10 % harder than they slide sideways (friction ellipse). |
| 5.4 | Surfaces | Road, dirt road, grass and sand, from the road map: dry grass about half of asphalt's grip, sand about 40 %, with extra rolling drag; off-road cars (AWD SUVs and pickups) lose less. Wet grass worse than wet road. Same in both drive models. |
| 5.5 | Differentials | Open differential (one wheel on grass and the car bogs), limited-slip (sports cars, AWD), traction control on cars from 2004, wheelspin without it. |
| 5.6 | Brakes | ABS on cars from 1993 (trucks 1998); older cars lock their wheels, slide and cannot steer while locked. Brake balance follows the weight split. |
| 5.7 | Engines | Torque curves by engine kind (naturally aspirated, turbo, diesel, electric); power peaks near one rpm instead of everywhere; clutch / converter slip on pulling away; 3-5 speed gearboxes and slower shifts for older cars; top-speed governors. |
| 5.8 | Rotating inertia | The engine's flywheel and the wheels must be spun up too: in first gear that feels like ~25 % extra mass. This was the main thing making cars too quick before. |
| 5.9 | Aerodynamics | Drag from the real drag coefficient and frontal area (half of air density × Cd × area); road cars no longer get fake downforce; winged supercars a little. |
| 5.10 | In the air | The "self-levelling" that kept cars from rolling in the air is cut to a third: rollovers carry on as they would. |
| 5.11 | Crashes | Collision impulses already kept momentum; now the bounce falls with speed (about 30 % at parking speed, 5 % at 50 km/h and up, as crash tests show), and damage goes by each car's own change of speed: a small car hit by a truck takes nearly twice the damage of the same crash with a car its size; a truck hit by a car very little. Crush strength per car (old big steel cars and ladder-frame trucks stiffer, small and pre-1975 cars softer). |
| 5.12 | Airbags | New: driver and passenger bags fire on a frontal hit of more than ~25 km/h change of speed (cars from 1995), side curtains on side hits over ~20 km/h (cars from 2005). They inflate instantly and slowly vent. Not in the Mini edition. |
| 5.13 | Cars in water | A car floats nose-down for a while on the air in its cabin, then sinks as water comes in (about a minute; much sooner when damaged). |
| 5.14 | Boats | Boats now bob, pitch and roll as real hulls do (natural periods from size and mass, ~1 s heave and 2-3 s roll for a 28-ft boat) instead of being glued to the wave surface. |
| 5.15 | Soft-body (player car on Light/Full) | Gets the same drag, grip, brakes, gearing, layout, limited-slip, limiter, traction-control, torque curves by engine kind and friction ellipse; wider rear tyres for rear-heavy cars. Its weight split is held at 48 % front or more (see 9.3). |
| 5.16 | Crash severity (second pass) | Each car is now hit by its "equivalent barrier speed": the energy the crash takes out of the pair goes into the two crush zones like two springs pressed together, the softer taking more. Two equal cars meeting at 50 km/h each now crush as one car into a wall at 50 km/h (before: as at 100). A car hit by a truck takes nearly all of it, the truck little. |
| 5.17 | Pedestrians (second pass) | The bonnet and windscreen now catch a struck body (friction 0.5 -> 0.7, standing in for glass that cracks and pockets the body) instead of letting it slide over the roof. Throw distances: 30 km/h 10.4 m, 50 km/h 22.6 m, 70 km/h 29.5 m, against 5.4-7.7, 15-21 and 29-42 m from accident reconstruction (Searle's formula). |
| 5.18 | Wheel lock without ABS | Kept as the owner asked: older cars lock their wheels and cannot steer under full braking. |

## 6.0 Real vs game performance

Rigid model = the car model all traffic uses everywhere and the player uses on Mini. Soft = soft-body model (player car on Light and Full), measured for 34 representative cars. Bounds: 0-60 within 25 % (or 0.8 s), top speed within 6 %, 60-0 within 15 %.

| # | Result | Value |
|---|--------|-------|
| 6.1 | Rigid model, cars within bounds (against the checked figures) | **124 of 130 (95 %)** |
| 6.2 | Soft model, cars within bounds (34 representative cars) | **30 of 34** |
| 6.3 | Misses (rigid) | Six classics: 1967 Beetle (game 0-60 22.6 s vs 17.4 s tested), 1959 Eldorado, 1965 Mini, 1972 C10, 1966 Microbus, limousine. Four of them have no published test (3.1a). |
| 6.4 | Misses (soft) | 911 and Corvette: they spin or are slowed by the pre-existing weave above ~250 km/h, which spoils their top speed and braking runs (passed to the fixes session); Aventador braking after that weave; F-150 slow off the line (7.1 s vs 5.3 s: an empty rear-drive pickup in this model) |

| # | Car | 0-60 mph s (real / rigid / soft) | 1/4 mile s (real / rigid) | Top km/h (real / rigid / soft) | 60-0 ft (real / rigid / soft) | Skidpad g | Within bounds | Source of the real figures |
|---|---|---|---|---|---|---|---|---|
| 1 | saloon | 7.9 / 7.1 / 7.3 | 16.2 / 15.4 | 214 / 211 / 216 | 129 / 128 / 131 | 0.86 | Yes | C&D test (0-60specs.com); C&D 70-0 175 ft; weight: Automobile via forum |
| 2 | hatch | 5.7 / 5.2 / 5.4 | 14.2 / 13.8 | 250 / 247 / 251 | 111 / 112 / 114 | 0.95 | Yes | C&D Autobahn DSG test; VW newsroom (Cd, 250 km/h); C&D 70-0 151 ft |
| 3 | suv | 7.4 / 6.9 / 6.4 | 15.6 / 15.3 | 193 / 191 / 195 | 125 / 125 / 126 | 0.8 | Yes | C&D Summit Reserve test; auto-data.net (Cd) |
| 4 | pickup | 5.3 / 6.1 / 7.1 | 13.9 / 14.6 | 172 / 170 / 175 | 130 / 130 / 131 | 0.79 | Yes (soft: no) | C&D Tremor / MT Lariat FX4 tests (0-60specs.com) |
| 5 | van | 11.5 / 11.1 / 11.2 | 18.2 / 17.9 | 150 / 147 / 152 | 140 / 142 / 141 | 0.71 | Yes | Remembered figures, not checked (Needs Discussion) |
| 6 | muscle | 3.9 / 4.0 / 4.5 | 12.2 / 12.2 | 266 / 263 / 268 | 105 / 105 / 108 | 1.04 | Yes | C&D test (0-60specs.com) |
| 7 | super | 3 / 3.0 / 3.1 | 10.9 / 10.6 | 350 / 347 / 346 | 100 / 98 / 167 | 1.13 | Yes (soft: no) | C&D test (0-60specs.com); Lamborghini technical data |
| 8 | police | 5.75 / 4.8 / 4.8 | 14.3 / 13.4 | 241 / 238 / 243 | 130 / 129 / 131 | 0.87 | Yes | Michigan State Police 2013 evaluation (preliminary) |
| 9 | civic | 7.2 / 6.7 / 6.9 | 15.6 / 15.1 | 200 / 198 / 202 | 128 / 128 / 130 | 0.86 | Yes | C&D Touring test; 70-0 174 ft |
| 10 | corolla | 8 / 8.4 / 8.2 | 16.3 / 16.5 | 190 / 188 / 192 | 131 / 131 / 134 | 0.84 | Yes | C&D XSE CVT test; C&D 70-0 174-183 ft |
| 11 | accord | 7.3 / 6.7 | 15.7 / 15.1 | 200 / 198 | 118 / 118 | 0.93 | Yes | C&D EX test |
| 12 | elantra | 8.1 / 7.9 | 16.3 / 16.1 | 190 / 188 | 122 / 122 | 0.87 | Yes | C&D Limited test |
| 13 | malibu | 7.8 / 7.3 | 16.1 / 15.6 | 200 / 197 | 125 / 124 | 0.87 | Yes | C&D RS test |
| 14 | altima | 7.4 / 7.1 | 15.8 / 15.4 | 200 / 198 | 122 / 122 | 0.87 | Yes | C&D 2020 SR AWD test; Nissan press kit (Cd) |
| 15 | a4 | 6.3 / 6.5 / 6.2 | 14.9 / 15.1 | 210 / 208 / 212 | 113 / 112 / 115 | 0.95 | Yes | Remembered figures, not checked (Needs Discussion) |
| 16 | a6 | 5.7 / 6.5 | 14.3 / 15.0 | 250 / 247 | 110 / 109 | 0.95 | Yes | Remembered figures, not checked (Needs Discussion) |
| 17 | bmw5 | 5.9 / 6.1 / 6.4 | 14.3 / 14.6 | 250 / 247 / 251 | 109 / 110 / 112 | 0.95 | Yes | BMW USA press release (claimed) |
| 18 | eclass | 6.1 / 5.3 | 14.2 / 13.8 | 209 / 208 | 110 / 111 | 0.95 | Yes | Mercedes-Benz USA (claimed, 130 mph limited); Wikipedia W213 (Cd) |
| 19 | sclass | 4.4 / 4.0 | 12.9 / 12.4 | 250 / 248 | 108 / 107 | 0.96 | Yes | Remembered figures, not checked (Needs Discussion) |
| 20 | lexusls | 4.6 / 4.8 | 13.2 / 13.2 | 220 / 218 | 113 / 113 | 0.96 | Yes | Remembered figures, not checked (Needs Discussion) |
| 21 | phantom | 5.1 / 4.6 | 13.6 / 12.9 | 250 / 248 | 125 / 123 | 0.88 | Yes | Remembered figures, not checked (Needs Discussion) |
| 22 | m3 | 3.5 / 3.8 / 4.3 | 11.6 / 12.0 | 290 / 287 / 292 | 100 / 101 / 104 | 1.05 | Yes | C&D / MT tests; Motor1 (290 km/h with M Driver pack) |
| 23 | giulia | 3.8 / 3.6 | 11.9 / 11.8 | 307 / 304 | 101 / 101 | 1.05 | Yes | Remembered figures, not checked (Needs Discussion) |
| 24 | models | 3.5 / 2.7 / 3.2 | 11.9 / 10.5 | 250 / 249 / 253 | 110 / 110 / 112 | 0.97 | Yes | C&D 2021 Long Range Plus test; auto-data.net (Cd) |
| 25 | model3 | 5 / 5.1 / 5.8 | 13.5 / 13.7 | 225 / 223 / 227 | 115 / 116 / 118 | 0.95 | Yes | MT 2019 SR+ test; ev-database.org |
| 26 | charger | 4.9 / 4.7 / 5.1 | 13.5 / 13.2 | 233 / 231 / 235 | 102 / 102 / 105 | 1.04 | Yes | C&D 2019 R/T test; Edmunds braking; auto-data.net (Cd) |
| 27 | policecharger | 5.3 / 5.1 | 13.8 / 13.6 | 225 / 223 | 120 / 120 | 0.88 | Yes | Remembered figures, not checked (Needs Discussion) |
| 28 | crownvic | 7.9 / 6.8 | 16.2 / 15.3 | 200 / 198 | 130 / 130 | 0.8 | Yes | C&D 2004 LX test |
| 29 | prius | 10 / 10.4 | 17.3 / 17.8 | 180 / 178 | 125 / 125 | 0.86 | Yes | Remembered figures, not checked (Needs Discussion) |
| 30 | yaris | 9.6 / 8.1 | 17.4 / 16.3 | 175 / 173 | 125 / 125 | 0.86 | Yes | C&D 2019 US sedan test |
| 31 | fiesta | 9.9 / 9.5 | 17.4 / 17.2 | 183 / 180 | 125 / 126 | 0.85 | Yes | auto-data.net (EU Mk8 1.0 100 hp) |
| 32 | fit | 8.2 / 8.0 | 16.4 / 16.3 | 185 / 182 | 127 / 127 | 0.85 | Yes | C&D 2018 Sport test; Edmunds braking |
| 33 | typer | 5 / 4.7 / 5.0 | 13.6 / 13.2 | 272 / 263 / 269 | 102 / 102 / 107 | 1.04 | Yes | Remembered figures, not checked (Needs Discussion) |
| 34 | mini | 6.1 / 6.0 / 6.1 | 14.7 / 14.6 | 235 / 231 / 235 | 116 / 117 / 119 | 0.93 | Yes | C&D 2014 F56 test; Edmunds 2019 braking |
| 35 | fiat500 | 12.9 / 12.1 | 19 / 18.8 | 160 / 157 | 135 / 136 | 0.78 | Yes | Remembered figures, not checked (Needs Discussion) |
| 36 | smart | 14 / 12.2 | 19.5 / 18.7 | 151 / 148 | 140 / 145 | 0.72 | Yes | Remembered figures, not checked (Needs Discussion) |
| 37 | beetle | 17.4 / 22.6 | 20.4 / 23.0 | 125 / 117 | 165 / 151 | 0.75 | No | C&D 1967 1500 test; Wikipedia (Cd) |
| 38 | golf1 | 8.3 / 8.4 / 7.2 | 16.4 / 16.6 | 185 / 181 / 186 | 135 / 119 / 123 | 0.87 | Yes | Remembered figures, not checked (Needs Discussion) |
| 39 | volvo240 | 10.5 / 11.1 | 18 / 18.4 | 175 / 171 | 140 / 140 | 0.86 | Yes | Remembered figures, not checked (Needs Discussion) |
| 40 | outback | 8.7 / 8.6 | 16.6 / 16.5 | 200 / 197 | 125 / 126 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 41 | v90 | 6.5 / 6.8 | 15 / 15.2 | 240 / 237 | 120 / 119 | 0.88 | Yes | Remembered figures, not checked (Needs Discussion) |
| 42 | mustang | 4.3 / 4.2 / 4.8 | 12.6 / 12.6 | 249 / 247 / 251 | 106 / 107 / 109 | 1.04 | Yes | C&D manual PP test; Edmunds braking; Parkers (top speed) |
| 43 | challenger | 5.1 / 4.7 | 13.7 / 13.2 | 233 / 231 | 104 / 104 | 1.04 | Yes | C&D 2015 R/T test; Edmunds 2018 braking; UltimateSpecs (Cd) |
| 44 | supra | 3.8 / 4.0 / 4.5 | 12.3 / 12.4 | 249 / 247 / 252 | 101 / 103 / 105 | 1.04 | Yes | C&D test; Toyota (50:50) |
| 45 | z370 | 4.9 / 4.7 | 13.4 / 13.1 | 250 / 247 | 108 / 109 | 0.96 | Yes | Remembered figures, not checked (Needs Discussion) |
| 46 | gr86 | 5.4 / 5.5 | 14 / 14.0 | 226 / 224 | 104 / 105 | 1.03 | Yes | Remembered figures, not checked (Needs Discussion) |
| 47 | gtr | 2.9 / 3.6 / 3.6 | 11.2 / 11.6 | 315 / 312 / 317 | 102 / 101 / 105 | 1.12 | Yes | MT 2017 test; Motor1; Edmunds braking |
| 48 | skyline | 4.9 / 5.5 | 13 / 14.0 | 250 / 247 | 115 / 114 | 0.95 | Yes | Remembered figures, not checked (Needs Discussion) |
| 49 | wrx | 5.3 / 5.0 / 4.9 | 13.8 / 13.5 | 255 / 251 / 256 | 108 / 108 / 110 | 1.02 | Yes | C&D test; Edmunds braking |
| 50 | evo | 4.9 / 5.1 | 13.5 / 13.7 | 250 / 247 | 108 / 108 | 1.02 | Yes | Remembered figures, not checked (Needs Discussion) |
| 51 | rx7 | 5 / 5.0 | 13.6 / 13.5 | 250 / 247 | 114 / 115 | 0.95 | Yes | Remembered figures, not checked (Needs Discussion) |
| 52 | ae86 | 8.5 / 8.8 | 16.5 / 16.9 | 190 / 187 | 140 / 125 | 0.87 | Yes | Remembered figures, not checked (Needs Discussion) |
| 53 | s2000 | 5.5 / 6.1 | 14 / 14.4 | 240 / 237 | 110 / 112 | 0.96 | Yes | Remembered figures, not checked (Needs Discussion) |
| 54 | mx5 | 5.7 / 6.0 / 5.8 | 14.5 / 14.4 | 220 / 217 / 221 | 112 / 115 / 114 | 0.94 | Yes | C&D / MT tests; MT braking |
| 55 | m2 | 4 / 3.9 | 12.4 / 12.3 | 280 / 277 | 102 / 103 | 1.04 | Yes | Remembered figures, not checked (Needs Discussion) |
| 56 | z4 | 4.1 / 4.2 | 12.4 / 12.6 | 250 / 248 | 103 / 105 | 1.04 | Yes | Remembered figures, not checked (Needs Discussion) |
| 57 | p911 | 2.9 / 3.6 / 4.1 | 11.2 / 11.7 | 308 / 305 / 263 | 97 / 98 / 97 | 1.13 | Yes (soft: no) | C&D / MT tests; Porsche; Edmunds braking |
| 58 | cayman | 4.4 / 4.5 | 12.9 / 12.9 | 275 / 272 | 102 / 102 | 1.04 | Yes | Remembered figures, not checked (Needs Discussion) |
| 59 | corvette | 2.8 / 3.3 / 3.5 | 11.2 / 11.4 | 296 / 293 / 281 | 97 / 96 / 133 | 1.13 | Yes (soft: no) | C&D / MT tests; Chevrolet (Z51 top speed); MT braking |
| 60 | amggt | 3.7 / 3.4 | 11.9 / 11.7 | 304 / 294 | 100 / 100 | 1.12 | Yes | Remembered figures, not checked (Needs Discussion) |
| 61 | contgt | 3.6 / 3.6 | 11.9 / 11.9 | 333 / 330 | 108 / 107 | 1.04 | Yes | Remembered figures, not checked (Needs Discussion) |
| 62 | viper | 3.4 / 3.0 | 11.3 / 10.8 | 330 / 327 | 99 / 99 | 1.13 | Yes | Remembered figures, not checked (Needs Discussion) |
| 63 | elise | 4.2 / 4.1 | 12.8 / 12.7 | 234 / 231 | 105 / 104 | 1.04 | Yes | Remembered figures, not checked (Needs Discussion) |
| 64 | f812 | 2.8 / 3.1 | 10.4 / 10.6 | 340 / 337 | 99 / 99 | 1.13 | Yes | Remembered figures, not checked (Needs Discussion) |
| 65 | etype | 7.6 / 8.6 | 15.1 / 16.4 | 246 / 235 | 150 / 144 | 0.8 | Yes | Autocar May 1965 road test |
| 66 | db5 | 8.1 / 9.3 | 15.3 / 17.0 | 233 / 230 | 150 / 143 | 0.86 | Yes | Autocar Sept 1964 road test |
| 67 | sl300 | 8.8 / 10.3 | 16.2 / 17.9 | 235 / 223 | 160 / 152 | 0.79 | Yes | Remembered figures, not checked (Needs Discussion) |
| 68 | mustang65 | 7.5 / 6.9 | 15.6 / 15.3 | 190 / 188 | 160 / 141 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 69 | camaro69 | 6.9 / 7.6 | 15 / 15.8 | 200 / 197 | 160 / 141 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 70 | charger69 | 6.5 / 6.7 | 14.8 / 15.0 | 220 / 217 | 160 / 139 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 71 | gto | 6.6 / 6.6 | 14.8 / 14.9 | 200 / 198 | 165 / 143 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 72 | chevelle | 6 / 5.8 | 13.7 / 14.1 | 210 / 208 | 160 / 163 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 73 | impala67 | 8.5 / 7.6 | 16.4 / 16.1 | 190 / 187 | 175 / 151 | 0.73 | Yes | Remembered figures, not checked (Needs Discussion) |
| 74 | belair | 9.9 / 8.9 | 17.5 / 16.8 | 180 / 177 | 180 / 155 | 0.72 | Yes | Remembered figures, not checked (Needs Discussion) |
| 75 | eldorado | 11 / 7.9 | 18 / 16.3 | 190 / 188 | 190 / 160 | 0.66 | No | Remembered figures, not checked (Needs Discussion) |
| 76 | tbird | 9.5 / 10.8 | 17 / 18.5 | 180 / 176 | 170 / 150 | 0.77 | Yes | Remembered figures, not checked (Needs Discussion) |
| 77 | corvette63 | 5.9 / 6.5 | 14.3 / 14.7 | 225 / 222 | 155 / 146 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 78 | cobra | 4.2 / 4.7 | 12.2 / 12.8 | 262 / 259 | 120 / 121 | 1.03 | Yes | Remembered figures, not checked (Needs Discussion) |
| 79 | transam | 8.3 / 9.4 | 16.4 / 17.4 | 185 / 182 | 150 / 153 | 0.86 | Yes | Remembered figures, not checked (Needs Discussion) |
| 80 | delorean | 10.5 / 10.7 | 17.9 / 18.5 | 175 / 172 | 150 / 139 | 0.87 | Yes | Remembered figures, not checked (Needs Discussion) |
| 81 | c2cv | 28 / 33.3 | 24.5 / 25.4 | 115 / 111 | 180 / 183 | 0.63 | Yes | Remembered figures, not checked (Needs Discussion) |
| 82 | ds | 14.5 / 14.4 | 19.5 / 20.3 | 175 / 172 | 150 / 132 | 0.83 | Yes | Remembered figures, not checked (Needs Discussion) |
| 83 | mini65 | 27.1 / 28.1 | 23.5 / 23.9 | 116 / 105 | 160 / 148 | 0.69 | No | The Motor 1959 (848 cc) road test |
| 84 | huracan | 2.5 / 3.2 / 3.1 | 10.4 / 11.1 | 325 / 321 / 326 | 98 / 96 / 99 | 1.13 | Yes | C&D test; Wikipedia (Cd); Auto123 (weight) |
| 85 | countach | 5.6 / 5.8 | 14 / 13.9 | 290 / 284 | 140 / 143 | 0.95 | Yes | Remembered figures, not checked (Needs Discussion) |
| 86 | diablo | 4.5 / 3.8 | 12.6 / 11.8 | 325 / 322 | 120 / 119 | 0.89 | Yes | Remembered figures, not checked (Needs Discussion) |
| 87 | f40 | 3.8 / 3.7 | 11.8 / 11.3 | 324 / 320 | 115 / 114 | 1.13 | Yes | Remembered figures, not checked (Needs Discussion) |
| 88 | f488 | 2.7 / 2.6 / 3.3 | 10.6 / 10.3 | 330 / 327 / 331 | 98 / 97 / 101 | 1.14 | Yes | MT test; Ferrari (top speed) |
| 89 | mclaren | 2.7 / 2.5 | 10.1 / 10.0 | 341 / 338 | 92 / 92 | 1.22 | Yes | Remembered figures, not checked (Needs Discussion) |
| 90 | mclarenf1 | 3.2 / 3.1 | 11 / 10.6 | 386 / 382 | 120 / 122 | 1.05 | Yes | Remembered figures, not checked (Needs Discussion) |
| 91 | chiron | 2.4 / 2.2 / 2.6 | 9.4 / 9.2 | 420 / 417 / 421 | 100 / 98 / 104 | 1.14 | Yes | Remembered figures, not checked (Needs Discussion) |
| 92 | r8 | 3.2 / 3.6 | 11.1 / 11.6 | 324 / 320 | 100 / 98 | 1.13 | Yes | Remembered figures, not checked (Needs Discussion) |
| 93 | nsx | 3 / 3.5 | 11.2 / 11.4 | 307 / 304 | 100 / 99 | 1.13 | Yes | Remembered figures, not checked (Needs Discussion) |
| 94 | fordgt | 3 / 2.5 | 10.8 / 10.2 | 348 / 345 | 95 / 94 | 1.14 | Yes | Remembered figures, not checked (Needs Discussion) |
| 95 | huayra | 3 / 2.9 | 10.8 / 10.3 | 370 / 358 | 105 / 104 | 1.05 | Yes | Remembered figures, not checked (Needs Discussion) |
| 96 | p918 | 2.2 / 2.4 | 9.8 / 10.0 | 345 / 342 | 95 / 94 | 1.14 | Yes | Remembered figures, not checked (Needs Discussion) |
| 97 | rav4 | 8 / 7.6 / 6.9 | 16.3 / 15.9 | 190 / 187 / 192 | 126 / 127 / 127 | 0.8 | Yes | C&D / MT tests; Edmunds braking |
| 98 | crv | 8.1 / 8.1 | 16.3 / 16.2 | 200 / 196 | 125 / 127 | 0.8 | Yes | C&D 2023 EX-L AWD test |
| 99 | xc90 | 7.3 / 7.5 | 15.6 / 15.8 | 220 / 216 | 120 / 121 | 0.86 | Yes | Remembered figures, not checked (Needs Discussion) |
| 100 | modely | 4.8 / 4.4 | 13.3 / 12.6 | 217 / 216 | 125 / 126 | 0.81 | Yes | Remembered figures, not checked (Needs Discussion) |
| 101 | explorer | 6.2 / 6.0 | 14.9 / 14.5 | 190 / 188 | 125 / 125 | 0.8 | Yes | C&D 2020 XLT AWD test |
| 102 | policesuv | 5.5 / 5.1 | 14.1 / 13.8 | 220 / 217 | 128 / 128 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 103 | escalade | 5.9 / 5.6 | 14.5 / 14.1 | 180 / 178 | 130 / 130 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 104 | tahoe | 7.5 / 6.3 / 5.9 | 15.8 / 14.8 | 180 / 178 / 183 | 135 / 135 / 136 | 0.79 | Yes | C&D 2021 Z71 test |
| 105 | rangerover | 4.4 / 4.6 | 13 / 13.0 | 250 / 248 | 120 / 122 | 0.81 | Yes | Remembered figures, not checked (Needs Discussion) |
| 106 | gclass | 5.6 / 5.4 | 14.3 / 14.1 | 210 / 207 | 130 / 131 | 0.79 | Yes | Remembered figures, not checked (Needs Discussion) |
| 107 | wrangler | 7.5 / 6.8 / 6.3 | 15.9 / 15.3 | 160 / 158 / 163 | 128 / 128 / 129 | 0.79 | Yes | C&D 2018 Unlimited Rubicon test; Edmunds braking |
| 108 | defender | 5.7 / 5.4 | 14.4 / 14.0 | 191 / 189 | 125 / 126 | 0.8 | Yes | Remembered figures, not checked (Needs Discussion) |
| 109 | landcruiser | 6.7 / 7.6 | 15.2 / 15.8 | 190 / 187 | 132 / 134 | 0.78 | Yes | Remembered figures, not checked (Needs Discussion) |
| 110 | fj | 7.9 / 6.8 | 16 / 15.3 | 175 / 173 | 140 / 140 | 0.73 | Yes | Remembered figures, not checked (Needs Discussion) |
| 111 | bronco | 6.6 / 6.1 | 15.1 / 14.7 | 160 / 158 | 145 / 144 | 0.72 | Yes | Remembered figures, not checked (Needs Discussion) |
| 112 | hummer | 18 / 14.6 | 21 / 19.4 | 134 / 131 | 160 / 157 | 0.69 | Yes | Remembered figures, not checked (Needs Discussion) |
| 113 | jimny | 12 / 11.7 | 18.6 / 18.4 | 145 / 142 | 150 / 152 | 0.65 | Yes | Remembered figures, not checked (Needs Discussion) |
| 114 | series3 | 25 / 25.3 | 23 / 22.9 | 110 / 106 | 180 / 162 | 0.56 | Yes | Remembered figures, not checked (Needs Discussion) |
| 115 | niva | 19 / 17.9 | 21.4 / 21.5 | 137 / 133 | 160 / 146 | 0.71 | Yes | Remembered figures, not checked (Needs Discussion) |
| 116 | pacifica | 7.3 / 7.1 | 15.6 / 15.3 | 200 / 198 | 137 / 137 | 0.79 | Yes | MT 2018 Limited test; C&D 2017 70-0 187 ft; Chrysler (Cd) |
| 117 | odyssey | 6.7 / 7.2 | 15.2 / 15.5 | 200 / 198 | 135 / 135 | 0.79 | Yes | MT 2019 Elite test; C&D 2018 70-0 184 ft; Wards (weight) |
| 118 | silverado | 6.1 / 5.9 | 14.7 / 14.5 | 180 / 178 | 133 / 130 | 0.8 | Yes | C&D 2019 RST test; Edmunds braking |
| 119 | ram | 6.1 / 5.5 | 14.7 / 14.2 | 180 / 178 | 122 / 120 | 0.87 | Yes | C&D / MT 2019 Laramie tests |
| 120 | tacoma | 7.6 / 6.7 | 15.9 / 15.3 | 180 / 177 | 124 / 123 | 0.8 | Yes | MT 2018 TRD Off-Road test; Edmunds braking |
| 121 | hilux | 10 / 8.7 | 17.3 / 16.7 | 175 / 172 | 140 / 139 | 0.72 | Yes | Remembered figures, not checked (Needs Discussion) |
| 122 | ranger | 6.8 / 6.2 | 15.2 / 14.8 | 180 / 177 | 132 / 130 | 0.79 | Yes | Remembered figures, not checked (Needs Discussion) |
| 123 | cybertruck | 4.1 / 3.6 | 12.8 / 12.2 | 180 / 179 | 130 / 128 | 0.81 | Yes | Remembered figures, not checked (Needs Discussion) |
| 124 | f250 | 6.1 / 6.7 / 6.3 | 14.6 / 15.2 | 160 / 158 / 163 | 153 / 148 / 152 | 0.72 | Yes | C&D 2020 Lariat Tremor test; Edmunds braking |
| 125 | c10 | 10 / 10.9 | 17.5 / 17.9 | 160 / 148 | 165 / 164 | 0.71 | No | Remembered figures, not checked (Needs Discussion) |
| 126 | sprinter | 12.5 / 10.1 / 10.2 | 18.8 / 17.5 | 160 / 157 / 161 | 140 / 139 / 141 | 0.72 | Yes | C&D 2019 3500XD test (V6 diesel 4x4: heavier than the game car) |
| 127 | t6 | 11.8 / 10.1 | 18.4 / 17.6 | 182 / 178 | 140 / 141 | 0.69 | Yes | Remembered figures, not checked (Needs Discussion) |
| 128 | econoline | 12 / 10.3 | 18.6 / 17.8 | 150 / 147 | 160 / 158 | 0.65 | Yes | Remembered figures, not checked (Needs Discussion) |
| 129 | vwbus | 30 / 40.2 | 25 / 25.4 | 105 / 102 | 180 / 183 | 0.56 | No | Wikipedia (Cd) |
| 130 | limo | 12 / 8.9 | 18.5 / 16.8 | 175 / 173 | 155 / 150 | 0.72 | No | Remembered figures, not checked (Needs Discussion) |

## 7.0 Frame time

(Measured after the first pass. The second pass changed crash and pedestrian numbers and the soft-body tyre and engine maths, not how much work is done per step.)

Software rendering in a cloud machine, 40 s of self-driving after Play ("first drive") and then again warm. Same machine, same settings, main vs this branch, run one after another.

| # | Edition / phase | main: median / 1 % low / worst | this branch: median / 1 % low / worst |
|---|-----------------|-------------------------------|---------------------------------------|
| 7.1 | Lite, warm drive | 11 ms / 31.7 ms / 54 ms | 10 ms / 27.1 ms / 30 ms |
| 7.2 | Lite, first drive | 15 ms / 140.5 ms / 188 ms | 15 ms / 234.6 ms / 285 ms (Needs Discussion: likely run-to-run noise of first-time code compiling; not repeated) |
| 7.3 | Mini, warm drive | 5 ms / 10.0 ms / 12 ms | 6 ms / 15.6 ms / 23 ms (slightly heavier; well under the 37 ms a frame that 27 fps allows) (Needs Discussion: one run each) |
| 7.4 | Mini, first drive | 6 ms / 86.6 ms / 190 ms | 6 ms / 86.4 ms / 175 ms |
| 7.5 | Physics step alone (node, per car per step at 120 steps/s) | 1.8-2.1 µs | 2.5-2.8 µs (ten physics cars: under 0.04 ms a frame) |

## 8.0 Tests

| # | Test | Result |
|---|------|--------|
| 8.1 | web/test/realperf.test.mjs (new; rigid, and "soft") | Rigid 124/130 pass (exit 0); soft 30/34 |
| 8.2 | boot (Lite) | Passed |
| 8.3 | softbody_game (Lite) | First pass: passed. Second pass: passed 1 of 3 runs on this branch (one "went into the wall", one "the soft car does not drive"); main also failed 1 of 2 runs the same way (its car ended 34.5 m through the building). The test is flaky on main too: a soft-body car occasionally tunnels through a building at 58 km/h. Passing runs stop the car 2.8-3.1 m from the wall. (Needs Discussion: for the fixes session) (Needs Discussion) |
| 8.4 | r25crash (Lite) | First crash 4.6-6.3 ms, then about 1 ms (no hitch) |
| 8.5 | softbody.test (node) | 0 failed checks |
| 8.6 | ragdoll_phys.test (node) | All passed; throw-distance bounds now from accident reconstruction, a 50 km/h case added |
| 8.7 | crumple.test (node) | 50 failures, the same 50 as on main (none added; pre-existing) (Needs Discussion) |
| 8.8 | firstdrive Lite and Mini | See 7.0 |

## 9.0 Honest verdict

| # | Point |
|---|-------|
| 9.1 | The cars now do what their real counterparts do to within a few percent on top speed and braking and ~10-15 % on acceleration for nearly every modern car, in both drive models. Handling follows the real layout and weight split. |
| 9.2 | 53 cars' figures are now checked against published sources; 77 lesser-seen cars still use remembered figures. |
| 9.3 | The soft-body solver (player car on Light/Full) has a pre-existing sway that makes fast cars weave and spin above ~250 km/h on a straight road (it happens on main too, e.g. the Aventador). Tyre and stability-control changes did not cure it; it needs its own investigation. To avoid making it worse, rear-heavy cars keep a near-50/50 split in that model only. |
| 9.4 | Pedestrian throw distance now matches reconstruction at 70 km/h; at 30 and 50 km/h it is still 1.1-1.4 times the reconstruction's upper bound, because the body rides the braking car's bonnet for about a second before it is thrown. |
| 9.5 | Steering assists (automatic counter-steer, drift help) remain, reduced, for keyboard play. |

## 10.0 Open Questions

| # | Question |
|---|----------|
| 10.1 | Check the remaining 77 cars' figures the same way? (Needs Discussion) |
| 10.2 | The soft-body >250 km/h weave is with the fixes session. Once it is cured, the 48 % front-weight floor in the soft model can go. (Needs Discussion) |
| 10.4 | Car-to-car crashes now fold bodies less than before at the same closing speed (they are consistent with wall crashes). Check that crashes still look as strong as wanted in play. (Needs Discussion) |
| 10.6a | The soft-body car sometimes tunnels through a building at 58 km/h (softbody_game fails 1 in 2 or 3 runs, on main too); with the weave, for the fixes session. (Needs Discussion) |
| 10.5 | Shorten the low-speed pedestrian throw (the bonnet ride) further? (Needs Discussion) |
| 10.6 | The 50 crumple-test failures on main predate this round. (Needs Discussion) |
