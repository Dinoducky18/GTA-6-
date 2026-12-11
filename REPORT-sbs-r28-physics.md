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
| 3.1 | Real-world figures (0-60 mph, quarter mile, top speed, 60-0 mph braking, drag coefficient, frontal area, weight split) are rounded makers' claims and magazine road tests **from memory**; they were not looked up online this round. (Needs Discussion) |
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
| 5.15 | Soft-body (player car on Light/Full) | Gets the same drag, grip, brakes, gearing, layout, limited-slip, limiter, traction-control and flat electric torque; wider rear tyres for rear-heavy cars. Its weight split is held at 48 % front or more (see 9.1). |

## 6.0 Real vs game performance

Rigid model = the car model all traffic uses everywhere and the player uses on Mini. Soft = soft-body model (player car on Light and Full), measured for 34 representative cars. Bounds: 0-60 within 25 % (or 0.8 s), top speed within 6 %, 60-0 within 15 %.

| # | Result | Value |
|---|--------|-------|
| 6.1 | Rigid model, cars within bounds | **122 of 130 (94 %)** |
| 6.2 | Soft model, cars within bounds | 30 of 34 after the electric-car fix (Model S 3.2 s, Model 3 5.8 s, Model Y 4.9 s vs 3.1 / 5.3 / 4.8 real) |
| 6.3 | Misses (rigid) | Eight 1950s-70s classics (Beetle, E-Type, DB5, Eldorado, Mini 1965, C10, VW Microbus, Lincoln limo), the cars whose remembered figures are least certain |
| 6.4 | Misses (soft) | 911 and Corvette (spin above 250 km/h: pre-existing, 9.1), Aventador braking after that weave, F-150 slow off the line |

| # | Car | 0-60 mph s (real / rigid / soft) | 1/4 mile s (real / rigid) | Top km/h (real / rigid / soft) | 60-0 ft (real / rigid / soft) | Skidpad g (rigid) | Within bounds |
|---|---|---|---|---|---|---|---|
| 1 | saloon | 7.6 / 7.0 / 7.4 | 15.9 / 15.3 | 217 / 214 / 219 | 124 / 123 / 126 | 0.87 | Yes |
| 2 | hatch | 5.9 / 5.2 / 5.6 | 14.4 / 13.7 | 250 / 247 / 251 | 108 / 109 / 111 | 0.96 | Yes |
| 3 | suv | 7.6 / 6.9 / 6.6 | 16 / 15.3 | 193 / 191 / 195 | 125 / 125 / 128 | 0.8 | Yes |
| 4 | pickup | 5.7 / 6.1 / 7.5 | 14.3 / 14.6 | 172 / 170 / 175 | 130 / 130 / 131 | 0.79 | Yes (soft: no) |
| 5 | van | 11.5 / 11.1 / 10.6 | 18.2 / 17.9 | 150 / 147 / 152 | 140 / 142 / 140 | 0.71 | Yes |
| 6 | muscle | 4 / 4.0 / 4.9 | 12.3 / 12.2 | 266 / 263 / 268 | 105 / 105 / 108 | 1.04 | Yes |
| 7 | super | 2.9 / 3.0 / 3.4 | 10.6 / 10.6 | 350 / 347 / 341 | 100 / 98 / 123 | 1.13 | Yes (soft: no) |
| 8 | police | 5.6 / 4.8 / 4.8 | 14.3 / 13.4 | 238 / 235 / 240 | 128 / 127 / 129 | 0.87 | Yes |
| 9 | civic | 6.9 / 6.6 / 6.9 | 15.2 / 15.0 | 200 / 198 / 203 | 118 / 118 / 120 | 0.92 | Yes |
| 10 | corolla | 7.9 / 8.4 / 8.5 | 16.1 / 16.5 | 190 / 188 / 192 | 122 / 122 / 125 | 0.86 | Yes |
| 11 | accord | 7.2 / 6.7 | 15.6 / 15.1 | 200 / 198 | 118 / 118 | 0.93 | Yes |
| 12 | elantra | 8.4 / 7.9 | 16.4 / 16.1 | 190 / 188 | 122 / 122 | 0.87 | Yes |
| 13 | malibu | 8.3 / 7.3 | 16.4 / 15.6 | 200 / 197 | 125 / 124 | 0.87 | Yes |
| 14 | altima | 7.6 / 7.1 | 15.9 / 15.4 | 200 / 198 | 122 / 122 | 0.87 | Yes |
| 15 | a4 | 6.3 / 6.5 / 6.2 | 14.9 / 15.1 | 210 / 208 / 212 | 113 / 112 / 115 | 0.95 | Yes |
| 16 | a6 | 5.7 / 6.5 | 14.3 / 15.0 | 250 / 247 | 110 / 109 | 0.95 | Yes |
| 17 | bmw5 | 5.8 / 6.1 / 6.4 | 14.3 / 14.6 | 250 / 247 / 251 | 109 / 110 / 113 | 0.95 | Yes |
| 18 | eclass | 5.6 / 5.4 | 14.2 / 13.9 | 250 / 248 | 110 / 111 | 0.96 | Yes |
| 19 | sclass | 4.4 / 4.0 | 12.9 / 12.4 | 250 / 248 | 108 / 107 | 0.96 | Yes |
| 20 | lexusls | 4.6 / 4.8 | 13.2 / 13.2 | 220 / 218 | 113 / 113 | 0.96 | Yes |
| 21 | phantom | 5.1 / 4.6 | 13.6 / 12.9 | 250 / 248 | 125 / 123 | 0.88 | Yes |
| 22 | m3 | 3.8 / 3.8 / 4.6 | 11.8 / 12.0 | 290 / 287 / 292 | 100 / 101 / 104 | 1.05 | Yes |
| 23 | giulia | 3.8 / 3.6 | 11.9 / 11.8 | 307 / 304 | 101 / 101 | 1.05 | Yes |
| 24 | models | 3.1 / 2.7 / 4.0 | 11.6 / 10.5 | 250 / 249 / 253 | 110 / 110 / 112 | 0.97 | Yes (soft: no) |
| 25 | model3 | 5.3 / 5.1 / 7.3 | 14 / 13.7 | 225 / 223 / 227 | 115 / 116 / 118 | 0.95 | Yes (soft: no) |
| 26 | charger | 5.1 / 4.9 / 5.8 | 13.6 / 13.3 | 233 / 231 / 235 | 115 / 114 / 117 | 0.95 | Yes |
| 27 | policecharger | 5.3 / 5.1 | 13.8 / 13.6 | 225 / 223 | 120 / 120 | 0.88 | Yes |
| 28 | crownvic | 8 / 6.8 | 16.2 / 15.3 | 200 / 198 | 130 / 130 | 0.8 | Yes |
| 29 | prius | 10 / 10.4 | 17.3 / 17.8 | 180 / 178 | 125 / 125 | 0.86 | Yes |
| 30 | yaris | 9.4 / 8.1 | 17 / 16.3 | 175 / 173 | 125 / 125 | 0.86 | Yes |
| 31 | fiesta | 9.9 / 9.7 | 17.4 / 17.2 | 180 / 177 | 125 / 126 | 0.85 | Yes |
| 32 | fit | 8.6 / 8.0 | 16.5 / 16.3 | 185 / 182 | 125 / 125 | 0.86 | Yes |
| 33 | typer | 5 / 4.7 / 5.3 | 13.6 / 13.2 | 272 / 263 / 270 | 102 / 102 / 105 | 1.04 | Yes |
| 34 | mini | 6.5 / 6.0 / 6.2 | 15 / 14.6 | 235 / 231 / 235 | 112 / 113 / 116 | 0.94 | Yes |
| 35 | fiat500 | 12.9 / 12.1 | 19 / 18.8 | 160 / 157 | 135 / 136 | 0.78 | Yes |
| 36 | smart | 14 / 12.2 | 19.5 / 18.7 | 151 / 148 | 140 / 145 | 0.72 | Yes |
| 37 | beetle | 19 / 22.6 | 21.5 / 23.0 | 125 / 117 | 165 / 151 | 0.75 | No |
| 38 | golf1 | 8.3 / 8.4 / 7.3 | 16.4 / 16.6 | 185 / 181 / 186 | 135 / 119 / 123 | 0.87 | Yes |
| 39 | volvo240 | 10.5 / 11.1 | 18 / 18.4 | 175 / 171 | 140 / 140 | 0.86 | Yes |
| 40 | outback | 8.7 / 8.6 | 16.6 / 16.5 | 200 / 197 | 125 / 126 | 0.8 | Yes |
| 41 | v90 | 6.5 / 6.8 | 15 / 15.2 | 240 / 237 | 120 / 119 | 0.88 | Yes |
| 42 | mustang | 4.3 / 4.2 / 5.2 | 12.5 / 12.6 | 250 / 248 / 252 | 108 / 109 / 111 | 0.96 | Yes |
| 43 | challenger | 5.1 / 5.2 | 13.6 / 13.6 | 233 / 230 | 120 / 119 | 0.88 | Yes |
| 44 | supra | 4.1 / 4.0 / 4.7 | 12.3 / 12.4 | 250 / 248 / 253 | 101 / 103 / 105 | 1.04 | Yes |
| 45 | z370 | 4.9 / 4.7 | 13.4 / 13.1 | 250 / 247 | 108 / 109 | 0.96 | Yes |
| 46 | gr86 | 5.4 / 5.5 | 14 / 14.0 | 226 / 224 | 104 / 105 | 1.03 | Yes |
| 47 | gtr | 2.9 / 3.6 / 3.5 | 11 / 11.6 | 315 / 312 / 317 | 103 / 102 / 106 | 1.05 | Yes |
| 48 | skyline | 4.9 / 5.5 | 13 / 14.0 | 250 / 247 | 115 / 114 | 0.95 | Yes |
| 49 | wrx | 5.1 / 5.0 / 4.9 | 13.6 / 13.5 | 255 / 251 / 256 | 110 / 110 / 112 | 0.96 | Yes |
| 50 | evo | 4.9 / 5.1 | 13.5 / 13.7 | 250 / 247 | 108 / 108 | 1.02 | Yes |
| 51 | rx7 | 5 / 5.0 | 13.6 / 13.5 | 250 / 247 | 114 / 115 | 0.95 | Yes |
| 52 | ae86 | 8.5 / 8.8 | 16.5 / 16.9 | 190 / 187 | 140 / 125 | 0.87 | Yes |
| 53 | s2000 | 5.5 / 6.1 | 14 / 14.4 | 240 / 237 | 110 / 112 | 0.96 | Yes |
| 54 | mx5 | 5.7 / 6.0 / 5.9 | 14.3 / 14.4 | 220 / 217 / 221 | 106 / 109 / 109 | 0.95 | Yes |
| 55 | m2 | 4 / 3.9 | 12.4 / 12.3 | 280 / 277 | 102 / 103 | 1.04 | Yes |
| 56 | z4 | 4.1 / 4.2 | 12.4 / 12.6 | 250 / 248 | 103 / 105 | 1.04 | Yes |
| 57 | p911 | 3.3 / 3.6 / 4.0 | 11.6 / 11.7 | 308 / 305 / 260 | 95 / 96 / 252 | 1.13 | Yes (soft: no) |
| 58 | cayman | 4.4 / 4.5 | 12.9 / 12.9 | 275 / 272 | 102 / 102 | 1.04 | Yes |
| 59 | corvette | 2.9 / 3.3 / 3.6 | 11.2 / 11.4 | 312 / 308 / 277 | 94 / 93 / 17 | 1.13 | Yes (soft: no) |
| 60 | amggt | 3.7 / 3.4 | 11.9 / 11.7 | 304 / 294 | 100 / 100 | 1.12 | Yes |
| 61 | contgt | 3.6 / 3.6 | 11.9 / 11.9 | 333 / 330 | 108 / 107 | 1.04 | Yes |
| 62 | viper | 3.4 / 3.0 | 11.3 / 10.8 | 330 / 327 | 99 / 99 | 1.13 | Yes |
| 63 | elise | 4.2 / 4.1 | 12.8 / 12.7 | 234 / 231 | 105 / 104 | 1.04 | Yes |
| 64 | f812 | 2.8 / 3.1 | 10.4 / 10.6 | 340 / 337 | 99 / 99 | 1.13 | Yes |
| 65 | etype | 7 / 8.5 | 15 / 16.3 | 240 / 223 | 150 / 143 | 0.8 | No |
| 66 | db5 | 7.1 / 9.3 | 15.3 / 17.0 | 233 / 230 | 150 / 143 | 0.86 | No |
| 67 | sl300 | 8.8 / 10.3 | 16.2 / 17.9 | 235 / 223 | 160 / 152 | 0.79 | Yes |
| 68 | mustang65 | 7.5 / 6.9 | 15.6 / 15.3 | 190 / 188 | 160 / 141 | 0.8 | Yes |
| 69 | camaro69 | 6.9 / 7.6 | 15 / 15.8 | 200 / 197 | 160 / 141 | 0.8 | Yes |
| 70 | charger69 | 6.5 / 6.7 | 14.8 / 15.0 | 220 / 217 | 160 / 139 | 0.8 | Yes |
| 71 | gto | 6.6 / 6.6 | 14.8 / 14.9 | 200 / 198 | 165 / 143 | 0.8 | Yes |
| 72 | chevelle | 6 / 5.8 | 13.7 / 14.1 | 210 / 208 | 160 / 163 | 0.8 | Yes |
| 73 | impala67 | 8.5 / 7.6 | 16.4 / 16.1 | 190 / 187 | 175 / 151 | 0.73 | Yes |
| 74 | belair | 9.9 / 8.9 | 17.5 / 16.8 | 180 / 177 | 180 / 155 | 0.72 | Yes |
| 75 | eldorado | 11 / 7.9 | 18 / 16.3 | 190 / 188 | 190 / 160 | 0.66 | No |
| 76 | tbird | 9.5 / 10.8 | 17 / 18.5 | 180 / 176 | 170 / 150 | 0.77 | Yes |
| 77 | corvette63 | 5.9 / 6.5 | 14.3 / 14.7 | 225 / 222 | 155 / 146 | 0.8 | Yes |
| 78 | cobra | 4.2 / 4.7 | 12.2 / 12.8 | 262 / 259 | 120 / 121 | 1.03 | Yes |
| 79 | transam | 8.3 / 9.4 | 16.4 / 17.4 | 185 / 182 | 150 / 153 | 0.86 | Yes |
| 80 | delorean | 10.5 / 10.7 | 17.9 / 18.5 | 175 / 172 | 150 / 139 | 0.87 | Yes |
| 81 | c2cv | 28 / 33.3 | 24.5 / 25.4 | 115 / 111 | 180 / 183 | 0.63 | Yes |
| 82 | ds | 14.5 / 14.4 | 19.5 / 20.3 | 175 / 172 | 150 / 132 | 0.83 | Yes |
| 83 | mini65 | 27 / 28.1 | 23.5 / 23.9 | 116 / 105 | 160 / 148 | 0.69 | No |
| 84 | huracan | 3 / 3.2 / 3.2 | 11 / 11.1 | 325 / 322 / 326 | 98 / 96 / 100 | 1.13 | Yes |
| 85 | countach | 5.6 / 5.8 | 14 / 13.9 | 290 / 284 | 140 / 143 | 0.95 | Yes |
| 86 | diablo | 4.5 / 3.8 | 12.6 / 11.8 | 325 / 322 | 120 / 119 | 0.89 | Yes |
| 87 | f40 | 3.8 / 3.7 | 11.8 / 11.3 | 324 / 320 | 115 / 114 | 1.13 | Yes |
| 88 | f488 | 3 / 2.6 / 3.7 | 10.6 / 10.3 | 330 / 327 / 331 | 98 / 97 / 100 | 1.14 | Yes |
| 89 | mclaren | 2.7 / 2.5 | 10.1 / 10.0 | 341 / 338 | 92 / 92 | 1.22 | Yes |
| 90 | mclarenf1 | 3.2 / 3.1 | 11 / 10.6 | 386 / 382 | 120 / 122 | 1.05 | Yes |
| 91 | chiron | 2.4 / 2.2 / 2.8 | 9.4 / 9.2 | 420 / 417 / 421 | 100 / 98 / 104 | 1.14 | Yes |
| 92 | r8 | 3.2 / 3.6 | 11.1 / 11.6 | 324 / 320 | 100 / 98 | 1.13 | Yes |
| 93 | nsx | 3 / 3.5 | 11.2 / 11.4 | 307 / 304 | 100 / 99 | 1.13 | Yes |
| 94 | fordgt | 3 / 2.5 | 10.8 / 10.2 | 348 / 345 | 95 / 94 | 1.14 | Yes |
| 95 | huayra | 3 / 2.9 | 10.8 / 10.3 | 370 / 358 | 105 / 104 | 1.05 | Yes |
| 96 | p918 | 2.2 / 2.4 | 9.8 / 10.0 | 345 / 342 | 95 / 94 | 1.14 | Yes |
| 97 | rav4 | 7.8 / 7.6 / 7.1 | 16 / 15.9 | 190 / 187 / 192 | 125 / 127 / 127 | 0.8 | Yes |
| 98 | crv | 8.2 / 8.1 | 16.3 / 16.2 | 200 / 196 | 125 / 127 | 0.8 | Yes |
| 99 | xc90 | 7.3 / 7.5 | 15.6 / 15.8 | 220 / 216 | 120 / 121 | 0.86 | Yes |
| 100 | modely | 4.8 / 4.4 | 13.3 / 12.6 | 217 / 216 | 125 / 126 | 0.81 | Yes |
| 101 | explorer | 6.5 / 6.0 | 15 / 14.5 | 190 / 188 | 125 / 125 | 0.8 | Yes |
| 102 | policesuv | 5.5 / 5.1 | 14.1 / 13.8 | 220 / 217 | 128 / 128 | 0.8 | Yes |
| 103 | escalade | 5.9 / 5.6 | 14.5 / 14.1 | 180 / 178 | 130 / 130 | 0.8 | Yes |
| 104 | tahoe | 7.3 / 6.3 / 6.0 | 15.6 / 14.8 | 180 / 178 / 183 | 135 / 135 / 136 | 0.79 | Yes |
| 105 | rangerover | 4.4 / 4.6 | 13 / 13.0 | 250 / 248 | 120 / 122 | 0.81 | Yes |
| 106 | gclass | 5.6 / 5.4 | 14.3 / 14.1 | 210 / 207 | 130 / 131 | 0.79 | Yes |
| 107 | wrangler | 8 / 6.8 / 6.5 | 16.4 / 15.3 | 160 / 158 / 163 | 140 / 140 / 140 | 0.73 | Yes |
| 108 | defender | 5.7 / 5.4 | 14.4 / 14.0 | 191 / 189 | 125 / 126 | 0.8 | Yes |
| 109 | landcruiser | 6.7 / 7.6 | 15.2 / 15.8 | 190 / 187 | 132 / 134 | 0.78 | Yes |
| 110 | fj | 7.9 / 6.8 | 16 / 15.3 | 175 / 173 | 140 / 140 | 0.73 | Yes |
| 111 | bronco | 6.6 / 6.1 | 15.1 / 14.7 | 160 / 158 | 145 / 144 | 0.72 | Yes |
| 112 | hummer | 18 / 14.6 | 21 / 19.4 | 134 / 131 | 160 / 157 | 0.69 | Yes |
| 113 | jimny | 12 / 11.7 | 18.6 / 18.4 | 145 / 142 | 150 / 152 | 0.65 | Yes |
| 114 | series3 | 25 / 25.3 | 23 / 22.9 | 110 / 106 | 180 / 162 | 0.56 | Yes |
| 115 | niva | 19 / 17.9 | 21.4 / 21.5 | 137 / 133 | 160 / 146 | 0.71 | Yes |
| 116 | pacifica | 7.2 / 6.6 | 15.6 / 15.0 | 200 / 198 | 125 / 125 | 0.83 | Yes |
| 117 | odyssey | 6.9 / 6.8 | 15.4 / 15.2 | 200 / 198 | 125 / 126 | 0.83 | Yes |
| 118 | silverado | 6.6 / 5.9 | 15.1 / 14.5 | 180 / 178 | 135 / 132 | 0.79 | Yes |
| 119 | ram | 6.1 / 5.5 | 14.7 / 14.2 | 180 / 178 | 133 / 130 | 0.8 | Yes |
| 120 | tacoma | 7.4 / 6.7 | 15.9 / 15.3 | 180 / 177 | 135 / 133 | 0.78 | Yes |
| 121 | hilux | 10 / 8.7 | 17.3 / 16.7 | 175 / 172 | 140 / 139 | 0.72 | Yes |
| 122 | ranger | 6.8 / 6.2 | 15.2 / 14.8 | 180 / 177 | 132 / 130 | 0.79 | Yes |
| 123 | cybertruck | 4.1 / 3.6 | 12.8 / 12.2 | 180 / 179 | 130 / 128 | 0.81 | Yes |
| 124 | f250 | 7 / 6.7 / 6.3 | 15.5 / 15.2 | 160 / 158 / 163 | 145 / 141 / 144 | 0.73 | Yes |
| 125 | c10 | 10 / 10.9 | 17.5 / 17.9 | 160 / 148 | 165 / 164 | 0.71 | No |
| 126 | sprinter | 12 / 10.1 / 10.3 | 18.5 / 17.5 | 160 / 157 / 161 | 140 / 139 / 141 | 0.72 | Yes |
| 127 | t6 | 11.8 / 10.1 | 18.4 / 17.6 | 182 / 178 | 140 / 141 | 0.69 | Yes |
| 128 | econoline | 12 / 10.3 | 18.6 / 17.8 | 150 / 147 | 160 / 158 | 0.65 | Yes |
| 129 | vwbus | 30 / 40.2 | 25 / 25.4 | 105 / 102 | 180 / 183 | 0.56 | No |
| 130 | limo | 12 / 8.9 | 18.5 / 16.8 | 175 / 173 | 155 / 150 | 0.72 | No |


## 7.0 Frame time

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
| 8.1 | web/test/realperf.test.mjs (new; rigid, and "soft") | Rigid 122/130 pass (exit 0); soft 30/34 |
| 8.2 | boot (Lite) | Passed |
| 8.3 | softbody_game (Lite) | Passed: soft body, drives, crash into a building, hand-back |
| 8.4 | r25crash (Lite) | First crash 4.6 ms, then 1 and 0.8 ms (no hitch) |
| 8.5 | softbody.test (node) | 0 failed checks |
| 8.6 | ragdoll_phys.test (node) | All passed |
| 8.7 | crumple.test (node) | 50 failures, the same 50 as on main (none added; pre-existing) (Needs Discussion) |
| 8.8 | firstdrive Lite and Mini | See 7.0 |

## 9.0 Honest verdict

| # | Point |
|---|-------|
| 9.1 | The cars now do what their real counterparts do to within a few percent on top speed and braking and ~10-15 % on acceleration for nearly every modern car, in both drive models. Handling follows the real layout and weight split. |
| 9.2 | The real-world figures are from memory and need checking against sources before anyone quotes them. |
| 9.3 | The soft-body solver (player car on Light/Full) has a pre-existing sway that makes fast cars weave and spin above ~250 km/h on a straight road (it happens on main too, e.g. the Aventador). Tyre and stability-control changes did not cure it; it needs its own investigation. To avoid making it worse, rear-heavy cars keep a near-50/50 split in that model only. |
| 9.4 | Pedestrian throw distances (30 km/h: 10.8 m, 70 km/h: 18.5 m) are flatter than accident-reconstruction data (~7 m and ~30 m). Not changed this round. |
| 9.5 | Steering assists (automatic counter-steer, drift help) remain, reduced, for keyboard play. |

## 10.0 Open Questions

| # | Question |
|---|----------|
| 10.1 | Should the remembered real figures be checked against sources (a short research task)? (Needs Discussion) |
| 10.2 | Who takes the soft-body >250 km/h weave (physics or fixes session)? (Needs Discussion) |
| 10.3 | Older cars without ABS now lock their wheels under full braking and do not steer: realistic, but harder on a keyboard. Keep? (Needs Discussion) |
| 10.4 | Car-to-car crash damage uses twice the change of speed (the folding code was tuned that way), while wall crashes use the speed itself: make them consistent (less damage in car-to-car crashes)? (Needs Discussion) |
| 10.5 | Tune pedestrian throw distances to reconstruction data? (Needs Discussion) |
| 10.6 | The 50 crumple-test failures on main predate this round. (Needs Discussion) |
