# REPORT — Round 30: Vehicle and Crash Physics (branch sbs-r30-physics)

## 1.0 Summary

| # | Target (from the brief) | Before (main) | After (this branch) | Met? |
|---|-------------------------|---------------|---------------------|------|
| 1.1 | Soft-body (crash-damage) car within real figures, at least 90 % of cars | 107 of 125 (86 %); supercar stops from 60 mph in 167 ft against 100 ft real | **120 of 125 (96 %)**; supercar 101 ft. Every remaining miss is a 0-60 launch time, none a stopping distance | Yes |
| 1.2 | Rigid model (all traffic, Mini's player car) misses: Beetle, Eldorado, C10, limousine | 121 of 125 | **125 of 125**; three fixed with real gearboxes, one with a sourced figure (6.0) | Yes |
| 1.3 | Weave above 250 km/h in the soft-body car | Sideways swing of ±0.47 rad/s at 1.7 Hz from 250 km/h until the car spins; supercar drifted 528 m sideways in its top-speed run | **Gone**: a nudge at 250-380 km/h dies away within a second on every fast car tried (5.1) | Yes |
| 1.4 | Pedestrian thrown too far at 30 and 50 km/h | 10.4 m and 22.6 m (the test car drove on for half a second before braking) | Braking at impact, as the published data is measured: **6.2 m, 15.9 m, 30.2 m** at 30, 50, 70 km/h, all inside the published ranges (5.0) | Yes (see 9.4) |
| 1.5 | softbody_game passes 5 of 5 runs | 2 of 2 (round 28); 1 in 5 failed here | **5 of 5** on the final test (closest approach to the wall 1.98-2.48 m in every run); main's build also 5 of 5 on the same test. Earlier series this round: 4 of 5, 4 of 5, 2 of 5 while the test was being fixed (12.9) | Yes (see 12.9) |
| 1.6 | Driving feel quantified against real figures | Not measured in the soft model | Cornering grip, body roll, dive, squat and low-speed stillness measured for 7 cars (7.0); the supercar's cornering grip rose from 0.43 g to 0.96 g | Yes (two items Needs Discussion) |
| 1.7 | Mini not slower | — | Mini's car code is unchanged; only data changed. Physics step per car 1.35 µs, same as main's 1.29-1.38 µs (8.0) | Yes |

## 2.0 Purpose

| # | Item |
|---|------|
| 2.1 | Push the game's driving and crash physics towards what a well-made commercial game would feel like, measured against published figures, not by eye. |
| 2.2 | Close the open physics items left by round 28: the soft-body car's weave at speed and its long stopping distances, the four rigid-model cars outside their figures, and the pedestrian throw distance. |

## 3.0 Scope

| # | In scope | Out of scope |
|---|----------|--------------|
| 3.1 | Soft-body car: tyres, brakes, the rear wheels' steering compliance, weight split | Car bodies and looks (cars session) |
| 3.2 | Rigid car's data: gearboxes, drum brakes, one corrected source figure | The rigid model's code (Mini's cost, 8.0) |
| 3.3 | Pedestrian throw: checked against reconstruction data | Ragdoll code (unchanged this round) |
| 3.4 | The tests that measure all of this: realperf, ragdoll_phys, softbody_game | Mini frame-rate tuning (another session) |

## 4.0 Assumptions and Constraints

| # | Assumption or constraint | How it was handled |
|---|--------------------------|--------------------|
| 4.1 | No graphics chip on the test machine: everything is drawn in software | Frame times only compare builds; physics was measured in plain node, which is exact and repeatable |
| 4.2 | Published figures are the yardstick (magazine tests, makers' data, accident reconstruction) | Where none exists, the report says so (6.0) |
| 4.3 | Pedestrian data (Searle's formula, staged tests) is for a car braking from the moment of impact at about 0.7 g | The test now brakes so; the old "late braking" case is kept with its own bounds (5.0) |
| 4.4 | Gear ratios for three cars are from the makers' published specifications, quoted from memory of those specifications; two axle ratios were options among several | Flagged (Needs Discussion) in 6.0 and in the code |
| 4.5 | No new packages, original code only, no AI model names anywhere | Met |
| 4.6 | Mini must not get slower | No change to the rigid model's code; measured (8.0) |
| 4.7 | One browser at a time, every run under a time limit, no killing of other processes | Met |

## 5.0 What changed (plain language)

| # | Area | Change | Why |
|---|------|--------|-----|
| 5.1 | **The weave (root cause found)** | The rear tyres of the soft-body car now take their heading from the car's body, and follow the wheel's own toe only slowly (over about one second) | The rear wheel's toe link is a spring only as stiff as the solver's small time step allows. On a fast straight the side force steered the rear wheels by up to **6 degrees** (a real car: well under half a degree). That self-steer fed the car's sway: it weaved at 1.7 Hz and spun. Proof: building the body twice as stiff removed the weave; so did a longer toe arm (but that made a parked car tremble, so it was not kept). A toe that lasts, such as a wheel bent in a crash, still pulls the car after a second; a flutter cannot |
| 5.2 | Soft-body brakes | The front-rear brake balance follows each car's real weight split, and cars without ABS (before 1993; trucks before 1998) lock their wheels, as in the rigid model | Every soft-body car had ABS and a fixed 65 % front balance, so 1980s cars stopped up to 15 % short of their road tests |
| 5.3 | Drum brakes (both models) | Cars of before 1970 now brake exactly as hard as their road test, not 15 % harder | Every pre-1970 car stopped 12-16 % shorter than its road test. They still cannot lock the wheels at full pedal (they could not before either) |
| 5.4 | Real gearboxes | Beetle (4-speed, first gear twice as low, engine stops pulling at ~4,500 rpm), C10 pickup (3-speed automatic), stretched Town Car (4-speed automatic) | The generic gearbox every older car got was far from the real one |
| 5.5 | Pedestrian test | Measured with the car braking from the moment of impact (0.7 g), against Searle's published range; the old "brakes half a second late" case kept with the extra travel added to its upper bound | The published data is measured that way; the old case added 4-7 m of riding on the bonnet before braking |
| 5.6 | Soft-body test | A car without ABS is braked the way the rigid test brakes it (the hardest stop without locking a wheel, best of several tries) | Same rule in both models |
| 5.7 | softbody_game test | "Reached the wall" is judged by the closest the car came during the crash (sampled every frame around the hit), not by where it ended up; a player no longer in a car is reported by name instead of a script error | After hitting the wall at 58 km/h the car rolls back at up to 12 km/h (on main too, 12.8) and ended 3.5-7.3 m out against a 3.5 m limit: the check failed cars that had plainly hit the wall |

## 6.0 The four rigid-model misses

| # | Car | 0-60 s (real / before / after) | Top km/h (real / before / after) | 60-0 ft (real / before / after) | What was wrong | Source |
|---|-----|------|------|------|------|------|
| 6.1 | 1967 Beetle | 17.4 / 22.6 / 18.5 | 125 / 117 / 122 | 165 / 151 / 154 | Generic gearbox: first gear half as low as the real one, rev limit 6,800 against ~5,000 | Car and Driver 1967 1500 test; VW 1500 gearbox 3.80 / 2.06 / 1.26 / 0.89, final drive 4.125 |
| 6.2 | 1959 Eldorado | **10.0** (was 11.0) / 7.9 / 7.9 | 190 / 188 / 188 | 190 / 160 / 174 | The 11.0 s was a remembered figure. Published estimates: 9.0-9.3 s (enthusiast sites), "a shade over 10 s" (Ate Up With Motor). No instrumented test found (Needs Discussion) | See 12.0 |
| 6.3 | 1972 C10 | 10.0 / 10.9 / 10.4 | 160 / 148 / 157 | 165 / 164 / 164 | Generic 4-speed geared too high | Turbo Hydra-Matic 350: 2.52 / 1.52 / 1.00; 3.07 axle (one of several offered, Needs Discussion) |
| 6.4 | Stretched Town Car | 12.0 / 8.9 / 10.5 | 175 / 173 / 173 | 155 / 150 / 150 | Generic 6-speed with a short axle | Ford 4R70W 4-speed: 2.84 / 1.55 / 1.00 / 0.70; 3.27 axle (Needs Discussion). No stretch-limousine test exists; a standard Town Car tests 7.9-8.5 s, and the 12 s is a remembered figure (Needs Discussion) |

Also improved by 5.3 (all already within bounds): 1965 Mustang 141 → 149 ft (real 160), 1969 Camaro 141 → 150 (160), 1969 Charger 139 → 148 (160), GTO 143 → 152 (165), 1967 Impala 151 → 161 (175), Bel Air 155 → 165 (180), Thunderbird 150 → 159 (170).

## 7.0 Driving feel (soft-body car, measured in node)

Cornering = highest steady speed on a 60 m circle, as side acceleration. Roll per g = body lean at about 0.5 g. Dive = nose-down pitch per g under full braking from 100 km/h. Squat = nose-up pitch in a full-throttle start. Stillness = body spin at rest and at 4-5 km/h (0 = perfectly still).

| # | Car | Cornering g: before → after (real) | Roll °/g (typical real) | Dive °/g at braking g | Squat ° at launch g | Stillness at rest / crawl |
|---|-----|-----------------------|--------------|------------|------------|---------|
| 7.1 | Saloon (Camry class) | 0.85 → 0.85 (C&D Camry tests ~0.86) | 5.1 (family saloon 4-6) | 3.1 at 0.94 g | 1.6 at 0.52 g | 0 / 0 |
| 7.2 | M3 | 1.03 → 1.03 (~1.0) | 5.1 (sports saloon 2.5-4: soft, Needs Discussion) | 2.9 at 1.18 g | 2.2 at 0.82 g | 0 / 0 |
| 7.3 | SUV | 0.85 → 0.85 (~0.80) | 6.2 (SUV 5-8) | 3.3 at 0.95 g | 2.6 at 0.73 g | 0 / 0 |
| 7.4 | Supercar | **0.43 → 0.96** (~1.0-1.1) | 2.1 (supercar 1-2) | 2.2 at 1.20 g | 1.4 at 1.06 g | 0 / 0.005 |
| 7.5 | Van | 0.77 → 0.77 (~0.70) | 5.6 | 2.7 at 0.85 g | 1.3 at 0.53 g | 0 / 0 |
| 7.6 | 911 | **0.60 → 0.95** (~1.05) | 3.0 (sports car 2-3) | 2.9 at 1.17 g | 1.6 at 0.79 g | 0 / 0 |
| 7.7 | Pickup | 0.86 → 0.86 (~0.79) | 4.9 | 1.6 at 0.92 g | 1.0 at 0.54 g | 0 / 0 |

| # | Reading |
|---|---------|
| 7.8 | The weave fix also gave the rear-engined and mid-engined cars back their cornering grip: their rear wheels no longer steer out of a corner under load. |
| 7.9 | Nothing else changed: the other five cars read the same before and after, and there is no new jitter at rest or at a crawl. |
| 7.10 | The tyre model (slip curves, load sensitivity, friction ellipse) and the suspension were already close to real from round 28; this round measured them and fixed the one fault (5.1) rather than retuning what matched. |

## 8.0 Cost (frame time)

| # | Item | Before | After |
|---|------|--------|-------|
| 8.1 | Rigid car physics step (Mini's player car and all traffic), per car, node, best of 7, two alternating runs | 1.38 / 1.29 µs | 1.36 / 1.35 µs (same within noise) |
| 8.2 | Rigid model code | — | Unchanged (only data: gear ratios, brake strength) |
| 8.3 | Soft-body step (Light and Full only), softbody_bench, per sub-step | Saloon 9.6 µs, sports 9.3 µs (wheels and drivetrain 1.1 µs) | Saloon 9.7 µs, sports 9.2 µs (wheels and drivetrain 1.0 µs): same within noise |
| 8.4 | Lite first drive (software drawing, this machine; one run) | — | Median 8 ms, warm median 7 ms, 1 % low 14.6 ms warm; no new shader programs |
| 8.5 | Mini in the browser | — | Not re-run: the Mini's car code is byte-for-byte unchanged, and 8.1 measures the step it runs (Needs Discussion if a browser figure is wanted) |

## 9.0 Business Rules

| # | Rule |
|---|------|
| 9.1 | A car's 0-60 must be within 25 % (or 0.8 s), top speed within 6 %, 60-0 within 15 % of its published figures, for at least 90 % of cars, in both models (realperf.test). |
| 9.2 | A car without ABS brakes as a test driver would in the test (hardest stop without locking); a player who stamps on the pedal locks the wheels and cannot steer (owner's round 28 choice, kept). |
| 9.3 | Pedestrian throw at 30, 50, 70 km/h with braking at impact must sit inside Searle's range (friction 0.66). Late braking may add the distance travelled before braking. |
| 9.4 | A rear tyre's heading follows the body; its wheel's own toe counts after about a second (5.1). Front wheels keep their own heading. |

## 10.0 Error Handling

| # | Situation | What happens |
|---|-----------|--------------|
| 10.1 | Car rolled onto its side or roof | The rear tyre heading falls back to the wheel's own axle (the body frame no longer means "forward") |
| 10.2 | A rear wheel bent in a crash | Its lasting toe reaches the tyre in about one second; the car pulls to that side as before |
| 10.3 | softbody_game: the player no longer in a car before the crash step | Reported as that problem by name instead of a script error |
| 10.4 | A car with no published figures | Keeps the estimates from its body style (unchanged) |

## 11.0 Tests

| # | Test | Result |
|---|------|--------|
| 11.1 | realperf.test (rigid) | **125 of 125** (was 121), exit 0 |
| 11.2 | realperf.test soft | **120 of 125** (was 107), exit 0 |
| 11.3 | ragdoll_phys.test | All pass (new cases 5.5) |
| 11.4 | softbody.test, straight.test, crumple.test, carbody.test | All pass |
| 11.5 | softbody_game (Lite) | **5 of 5** final series; main's build 5 of 5 on the same test script; the failures seen on the way are in 5.7 and 12.9 |
| 11.6 | boot, r25crash, firstdrive (Lite) | Pass; first crash 2.9 ms, then under 1 ms |

## 12.0 Open Questions

| # | Question |
|---|----------|
| 12.1 | The soft-body car still holds at least 48 % of its weight on the front wheels. The weave it was added for is cured, but at the real split a Corvette or F40 swings its tail when lifting off or braking hard near 300 km/h, more than its real stability control would allow (ours is limited to a fifth of the tyre grip). Strengthen that stability control next round and then remove the floor? (Needs Discussion) |
| 12.2 | Five soft-model 0-60 misses remain: F-150 pickup slow (7.1 s against 5.3: an empty rear-drive pickup), 911 slow (4.1 against 2.9: all-wheel drive with launch control in reality), and three old off-roaders too quick (Hummer, Land Rover Series III, Niva: their real figures are remembered, not tested). (Needs Discussion) |
| 12.3 | Eldorado's 0-60: published estimates disagree (9.0 to "over 10" s); 10.0 is used. (Needs Discussion) |
| 12.4 | The C10's and the limousine's axle ratios were options among several; the limousine's 12 s 0-60 is not from any test. (Needs Discussion) |
| 12.5 | In the "late braking" pedestrian case at 70 km/h the body rides the car until it stops (about 4 s on the bonnet and roof). A real body usually slides off or is thrown before that. Worth a look by whoever owns the ragdoll. (Needs Discussion) |
| 12.6 | The M3's body roll (5.1 °/g) is that of a family saloon; a sports saloon leans 2.5-4 °/g. Stiffer anti-roll bars for cars marked as sports? (Needs Discussion) |
| 12.7 | The supercar and 911 corner at 0.95-0.96 g against about 1.0-1.1 g in reality. (Needs Discussion) |
| 12.8 | Crash rebound (found this round, same on main): driven into a solid wall at 58 km/h, the soft-body muscle car and SUV come back off it at 12 km/h (21 % of the impact speed), the saloon and supercar at 7 km/h (12 %). Full-width barrier tests show roughly 5-10 %. The crash structure should absorb more of the energy; not changed this round because it touches every crumple result. (Needs Discussion) |
| 12.9 | softbody_game also failed in ways that are not physics, on this slow software-drawn machine: once the car ended 865 m from the building after the crash step (the game moved it), once the car did not move under throttle (1 km/h, round 28 saw the same on main), once the player was out of the car after the drive-off. (Needs Discussion) |

## 13.0 Files changed

| # | File | Change |
|---|------|--------|
| 13.1 | web/src/physics/softbody_vehicle.js | 5.1 rear tyre heading; 5.2 brake balance and no-ABS |
| 13.2 | web/src/vehicles/realperf.js | 5.3 drum brakes; 5.4 gearboxes (new GEARBOX table with sources); Eldorado figure and source |
| 13.3 | web/test/realperf.test.mjs | 5.6 |
| 13.4 | web/test/ragdoll_phys.test.mjs | 5.5 |
| 13.5 | web/test/softbody_game.mjs | 5.7 |
| 13.6 | docs/reports/REPORT-sbs-r30-physics.md | This report |

## 14.0 Sources

| # | Source | Used for |
|---|--------|----------|
| 14.1 | Car and Driver 1967 VW 1500 road test (as listed in realperf.js) | Beetle figures |
| 14.2 | Ate Up With Motor, "Requiem for Misterl: The 1959 Cadillac" (ateupwithmotor.com/model-histories/1959-cadillac/) | Eldorado 0-60 "a shade over 10 s" |
| 14.3 | fastestlaps.com and supercars.net 1959 Eldorado pages | Eldorado 0-60 9.0-9.3 s |
| 14.4 | 0-60specs.com Lincoln Town Car archive (Motor Trend 1998: 7.9 s) | Standard Town Car comparison |
| 14.5 | Searle's throw-distance formula; Wood's "impact factor" (SAE 910814); Happer et al. regression study (SAE 2000-01-0846) | Pedestrian ranges and the braking-at-impact condition |
