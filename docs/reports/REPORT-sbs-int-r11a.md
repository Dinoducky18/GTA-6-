# REPORT — Integration sbs-int-r11a (round 11)

## 1.0 Summary

| # | Item | Detail |
| --- | --- | --- |
| 1.1 | Purpose | Combine the four round 11 feature branches into `sbs-int-r11a`, starting from `sbs-int-r8` |
| 1.2 | Base | `sbs-int-r8` at `860bf0e` |
| 1.3 | Result | All four features merged in full; nothing dropped or excluded. One file conflict (a test), resolved by keeping both sides. One small integration change (the business empire reads the street events' reputation). Open: the `everglades` drive checks fail on the merged build but passed on the base (4.2.13, 5.2), and `street_events` is unsteady on the final build (5.5) `(Needs Discussion)` |
| 1.4 | Builds | `node web/build.mjs --lite`: 14.11 MB, 365 modules. `node web/build.mjs` (full): 14.11 MB, 365 modules (no asset pack in this container, as before). The full build boots (section 4.3) |

## 2.0 What was merged

Merged in the order sound, events, storm, biz with `git merge --no-ff`. Later commits pushed by the feature sessions while the integration ran were merged again afterwards (second column).

| # | Branch | Feature | First merge (commit) | Final head merged | Commits since base |
| --- | --- | --- | --- | --- | --- |
| 2.1 | `sbs-r11-sound` | Better sound (`web/src/audio`) | `76403e5` | `9dd1d5f` (report and measurements only) | 4 |
| 2.2 | `sbs-r11-events` | Random street events and reputation (`game/events/`) | `9853a35` | `261be35` (first event waits longer after loading; no events while a phone cab is booked) | 13 |
| 2.3 | `sbs-r11-storm` | Hurricane as a full event (`game/disasters/`) | `41b3393` | `179408c` (`2f36816`: petrol queue fix, test calls it at the nearest station; `179408c`: report only) | 7 |
| 2.4 | `sbs-r11-biz` | Business empire (`game/business/`) | `f60992e` | `a9fa967` (report only) | 4 |

## 3.0 Conflicts and integration changes

| # | File | Branches | What happened | Resolution |
| --- | --- | --- | --- | --- |
| 3.1 | `web/test/phone.mjs` | events + biz | Both edited the same line, the regex of the phone's app list: events allowed `street`, biz allowed `business` | One regex allowing both, in any order: `settings(,business\|,property\|,street)*(,wardrobe\|,style)?`. The game now has `...,settings,street,business,property` |
| 3.2 | `web/README.md` | events + storm + biz | Edited by three branches in different places | Merged automatically; all three sections kept |
| 3.3 | `web/src/core/settings.js` | sound + storm | Different new defaults (`sfxVolume`, `ambienceVolume` / `hurricanes`) | Merged automatically; all kept |
| 3.4 | `web/src/game/business/index.js` (integration change, commit `2bef202`) | biz ↔ events | biz looked for the reputation in `game.reputation` (its report 3.3 asked to confirm the scale with events); events keeps it in `game.street.rep`, −100 to +100. Without a link, businesses fell back to the missions' standing | `rep01()` also reads `game.street.rep` when `game.reputation` is not set. biz already divides by 100 and clamps to −1..1, so the scales fit: Hero (+100) earns ×1.25, Feared (−100) earns ×0.75. Two lines; `business.mjs` passes after it |

## 4.0 Test results (lite build, SwiftShader, fps ignored)

### 4.1 After each merge

| # | After merging | Feature test | `reload` |
| --- | --- | --- | --- |
| 4.1.1 | sound | `sound_r11`: passed (104 measurements) | passed |
| 4.1.2 | events | `street_events`: all checks passed | passed |
| 4.1.3 | storm | `hurricane`: 1 problem (petrol queue: no car placed). The storm branch's own report (8.1.8) already listed it as failing; fixed by the storm session's later commit `2f36816` (4.2) | passed |
| 4.1.4 | biz | `business`: passed (`--unit 1` and the full browser run) | passed |

### 4.2 Regression, all four merged

Run 1 was on the build with the first heads (2.x "First merge"). The tests touched by the later commits were run again on the final build (run 2).

| # | Test | Run 1 | Run 2 (final build) | Notes |
| --- | --- | --- | --- | --- |
| 4.2.1 | `reload` | pass | pass | |
| 4.2.2 | `business` | pass | pass | |
| 4.2.3 | `hurricane` | fail (petrol queue) | **pass** | Fixed by the storm branch's commit `2f36816` |
| 4.2.4 | `uicheck` | fail (shooting check hit glass: no hit marker, metal and concrete impacts the same) | **pass** | A street event started about a minute in and got in the way. Fixed by the events branch's later commit (first event waits 150 s on Normal); its report 8.2.7 describes the same failure |
| 4.2.5 | `sound_r11` | pass | not rerun (no sound code changed) | |
| 4.2.6 | `street_events` | pass | fail ×2: run 2 "armored: starts (no clear kerb)" ×2; run 3 "E: the robber turns on the player (offer)" and "when the gap is over, one starts by itself" | |
| 4.2.7 | `phone` | fail: Find My did not set the way to the car | fail: the open mission did not announce itself with a waypoint | **Already failing before this round.** The base `sbs-int-r8` build fails 4 checks (cab ride ×3, Find My) in the same container. A different check fails on each run. In run 1 Carvana parked the car 8 m from the player, inside the 14 m arrival radius, so the waypoint is cleared at once. (Needs Discussion) |
| 4.2.8 | `social` | pass | — | |
| 4.2.9 | `stores` | pass | — | |
| 4.2.10 | `missions` | pass (6 of 6) | — | |
| 4.2.11 | `crimes` (`NH_SMALL=1 NH_NOSHOTS=1`) | pass | — | |
| 4.2.12 | `keys` | pass | — | |
| 4.2.13 | `everglades` | fail: 3 drive checks (car left the Tamiami Trail about 21 m off the line near z −3700 and touched water) | fail: same 3 | **Caused by the merge, or at least made more likely by it** `(Needs Discussion)`. The base build passes these 3 checks (one run: at most 3.0 m off the line; it fails only "the alligator lunged", as the sound report 8.6 says). A diagnostic run of the drive on the merged build showed the cause: a slow or stopped NPC pickup in the lane (`npcBrake` traffic, not an event car), which the test's simple autopilot hits or swerves round. No street event was running and no disaster was active. With street events set to Off the drive passed (7.0 m at most, limit 9), but a braking NPC was still in the lane. Every merged run strayed further than the base run (20.8, 24.6, 15.5 and 7.0 m against 3.0), but one base run is too few to prove a cause. The alligator check passed in the merged runs |
| 4.2.14 | `smoke` | stopped (old build) | fail (ran its full course, 1196 s). Failures: switching to Ultra in play; automatic quality step-down, its notice, undo and staying down; traffic thinning at the lowest level; automatic resolution; mouse capture not pausing; catalogue: rpg7, homing, m32, m67 factory dmg = 0; and a step that could not find the gun shop's rifle button. No round 11 branch changes quality, resolution, input, weapons or the gun shop. The sound report 8.8 lists the same quality/resolution/mouse failures before this merge. Not caused by the merge `(Needs Discussion: the four explosive weapons with dmg = 0 were not compared on the base)` | |

### 4.3 Full build

| # | Check | Result |
| --- | --- | --- |
| 4.3.1 | `node web/build.mjs` | Wrote `web/dist/SBS-SandboxSimulator.html`, 14.11 MB, 365 modules (no asset pack in this container) |
| 4.3.2 | Boots | Boots: `reload` passed on the full build (`NH_HTML=web/dist/SBS-SandboxSimulator.html`): two rounds of save, reload and Continue |

## 5.0 Needs Discussion

| # | Item |
| --- | --- |
| 5.1 | `phone.mjs` fails on the base build too, and fails a different check on each run (Find My waypoint cleared when the delivered car is within 14 m; the cab ride; the mission waypoint). Not caused by this merge. The test needs to be made steadier `(Needs Discussion)` |
| 5.2 | `everglades.mjs`: the 3 Tamiami Trail drive checks. The merged build drifts off the road when the test's car meets slow NPC traffic in its lane; the base passed once with the same traffic system. Street events are not proven to be the cause (Off still met a braking NPC, though it stayed within 9 m). Suggested next step: run the drive 3–5 times on each build, and give the test's autopilot a clear lane (traffic 0 for this part) so it tests the road, not traffic `(Needs Discussion)` |
| 5.3 | Reputation scale (3.4): the business empire now uses the street events' reputation (−100..100 → ×0.75..×1.25 income). The events session asks whether reputation should be per character instead of per save (its report 10.1) `(Needs Discussion)` |
| 5.4 | Street events during a hurricane: today rain and storms only make some events rarer. The events report (10.9) suggests turning street events off while the hurricane is on. Not changed here, because it is a design choice `(Needs Discussion)` |
| 5.5 | `street_events.mjs` passed on the first build and failed on the final build twice, on different checks each time: the armoured van could not find a clear kerb (every spot it tried had a car within 8 m), the robber did not turn on the player, and no event started by itself within 60 s (the director rolls 40 % every 2 s, so its placement or `busy()` refused every time). The events branch passes it alone. The only events change between those builds is the first-event delay and the cab rule. Event placement seems to depend on the traffic near the player `(Needs Discussion)` |
| 5.7 | `smoke`: the explosive catalogue entries (rpg7, homing, m32, m67) report factory dmg = 0. No round 11 code touches weapons, but this was not checked on the base build `(Needs Discussion)` |
| 5.6 | Open items from the feature reports carry over unchanged: sound 9.1–9.6 (listening session, helicopter voice wiring), events 10.1–10.9, storm 9.x (no queueing crowds at shops), biz 3.3 (now answered by 3.4) `(Needs Discussion)` |
