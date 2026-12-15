# REPORT: sbs-r31-integration (Round 31: everything merged and checked together)

Local branch `sbs-r31-integration`, made from `main` `fdbacf10`. Nothing was pushed, `main` was not touched, and no pull request was made. "Now" in this report means this branch with the final fixes. "`main`" means a build of `main`'s source on the same machine. There is no graphics card here (drawing is done in software), so times are compared with `main` and should not be read as real frame rates.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | Branches merged | 9: the seven Round 31 branches (packs, economy, optimize, hdlook, ai-anim, multiplayer, content) and the two car halves (Round 29 half 1 and half 2). Conflicts came up in 6 of them, all resolved (3.0) |
| 1.2 | Cars | 91 real cars are now in the game (5 built into the page, 86 in the Full Content pack). Each car is shipped only once (3.2) |
| 1.3 | Bugs found by the review and fixed here | 6 fixed (3.3): a build crash, the watchdog stopping jets and fast cars dead, rural homes priced like Miami, a removed player getting back in by themselves, the wrong commit author on 14 commits, and one report line |
| 1.4 | Builds | All pass. Mini 16,753,668 bytes (`main` 16,362,448, +2.4 %). Light 18,701,101 bytes, or 6,311,180 zipped (`main` 6,201,269); the 25 MB e-mail limit still has plenty of room (4.1) |
| 1.5 | Node tests | 56 test files. 51 pass and 5 fail. 4 of the 5 fail on `main` too (or need files that are not in this checkout). The 5th is `property_cities`: it comes from the economy branch's real home prices **(Needs Discussion)** (4.2) |
| 1.6 | Browser tests | 30 runs of 19 tests, one at a time. Passed: boot (Mini and Light), mini, firstdrive, r30stuckpad (Light and Mini), packs, r31content, r31content_packs, r31optpack, r31watchdog, r31mpack (lite and Mini) and kids. r31ai, r31multiplayer and r30multiplayer failed once on timing and passed on the retry. Five failed twice: r31voices and r31hd_pack because their source files are not here; gl_limits because the base asset files are not here, although its real Windows checks pass; r31look by 0.2 ms over a timing limit; and r31anim on the slow walk up a slope **(Needs Discussion)** (4.3) |
| 1.7 | Speed against `main` | Mini reaches the title screen in 15.0 s (`main` 15.4 s). Light takes 33.4 s (`main` 29.6 s, +13 %, mostly the larger Light file) (4.3) |
| 1.8 | Packs | 12 packs (4 kinds x 3 editions). 11 were built and all are under their caps. The Full HD pack could not be built here because its source pictures and models are not in this checkout **(Needs Discussion)** (5.0) |
| 1.9 | Safety | Child-safety rules are unchanged (`kids` passes). Multiplayer safety is stronger than before the review: a removed player now stays out (3.3.5) |
| 1.10 | Open items | 12 items, 8 of them owner decisions (6.0) |

## 2.0 What each branch brought

| # | Branch (head merged) | What it brought | Its report |
|---|------|------|------|
| 2.1 | `sbs-r31-packs` (2c868f12) | The pack container shared by all four kinds: one `.sbspk` format with a SHA-256 check for every file, size caps, the game's `packFile`/`hasPack` reader, a Settings > Packs screen, the desktop app's pack finder, and the `--packs` build tool | REPORT-sbs-r31-packs.md |
| 2.2 | `sbs-r31-economy` (9a32d6ec) | One price table (`prices.js`) with real 2026 US prices; every character starts with $20,000 to $100,000; a balance test with 1,229 checks | REPORT-sbs-r31-economy.md |
| 2.3 | `sbs-r31-optimize` (b2b8855c) | Faster frames with fewer stutters, a frame budget, 24 small "watchdogs" that free a stuck player or car, a hardware monitor, new look filters, and the Optimization pack (pre-worked skyline and building light for each city) | REPORT-sbs-r31-optimize.md |
| 2.4 | `sbs-r31-hdlook` (ad452f17) | Trees and street furniture kept off the roads in every city, body shops sized right, shops fitted out better, and the HD pack collector (textures, sky, 43 furniture models) | REPORT-sbs-r31-hdlook.md |
| 2.5 | `sbs-r31-ai-anim` (8529714b) | Smoother turning for people, fewer people walking through each other, smoother cars at junctions, less foot sliding, police no longer running through walls, and everyday motion capture in the Content pack | REPORT-sbs-r31-ai-anim.md |
| 2.6 | `sbs-r31-multiplayer` (9e1685e4) | Smoother friends' cars, 71 % smaller updates, one shared clock, a connection-quality indicator, automatic reconnect, a new host when the host leaves, shared traffic, a lobby, and the Multiplayer pack (emotes and outfits) | REPORT-sbs-r31-multiplayer.md |
| 2.7 | `sbs-r31-content` (344ff05c) | 5 new regions (Pine Crest, Red Mesa, Gull Isles, Millbrook, Cape Harbor), 172 pack missions, new kinds of mission step, collectables and sights, Jobs+ and Explore phone apps, and voices for every pack line | REPORT-sbs-r31-content.md |
| 2.8 | `sbs-r29-cars-half1` (1b072f8b) | 38 more real cars, with credits | REPORT-sbs-r29-cars-half1.md |
| 2.9 | `sbs-r29-cars-half2` (33ef812a) | 15 more real cars, with credits | REPORT-sbs-r29-cars-half2.md |

## 3.0 Merge decisions

### 3.1 Conflicts and how they were resolved

| # | Merge (commit now) | Files in conflict | Decision |
|---|------|------|------|
| 3.1.1 | packs (052d7399) | none | Clean merge |
| 3.1.2 | economy (d3dcb52a) | none | Clean merge |
| 3.1.3 | optimize (dd44fa1d) | `packs.js`, `ui.js`, `tools/packs/opt.mjs` | Kept the real pack reader. It also honours optimize's test hook, so optimize's tests run against the real code. `ui.js` keeps both sets of imports. The optimize collector is used |
| 3.1.4 | hdlook (8a94a71e) | `packs.js`, `floorplan.js`, `tools/packs/hd.mjs` | Kept the real pack reader and both imports in `floorplan.js`. hdlook's HD collector is used. When hdlook's source files are missing, it falls back to the older look files. The older and newer HD index formats skip each other, so they never clash |
| 3.1.5 | ai-anim (f8eda340) | `packs.js` | Kept the real pack reader. ai-anim's motion capture was wired into the Content pack later (8e287bd7) |
| 3.1.6 | multiplayer (98e1a3f4) | `packs.js`, `tools/packs/mp.mjs` | Kept the real pack reader and took the multiplayer collector. The pack's two files were moved under `mp/`, because the container refuses files at the top level (c9d1cc9d) |
| 3.1.7 | content (51c2907f, then 8f88ebb3, 614caa4a, 8e287bd7) | none | Clean merge. Mission pay and the regions' 20 characters' starting cash now come from the economy's price table: small job $10,500, medium $17,500, big $29,750, finale $56,000; starting cash $21,000 to $61,000, each with a reason |
| 3.1.8 | cars half 1 (1b69a591) | `carglb_cars.mjs`, `cars/CREDITS.md` | Both sides only added cars. Kept every entry, added half 1's 34 rules, and rebuilt the credits |
| 3.1.9 | cars half 2 (9a476f14) | `carglb_cars.mjs` | Added half 2's 12 rules. Credits rebuilt: 91 cars, 91 credit files |

### 3.2 Cars: how they ship now (e6b56b33)

| # | Edition | Cars | Why |
|---|------|------|------|
| 3.2.1 | Full | 5 built into the page plus 86 in the Full Content pack (`cars/<id>.glb`, SHA-256 checked) | The older HD texture pack would have gone over its 395,000,000-byte limit with the 53 new cars, and then no pack would have been written at all. The older HD pack now leaves the cars out unless `--hd-pack-cars` is given, so no car is shipped twice |
| 3.2.2 | Light | The same 5 built in, none in packs | The Light Content pack has room for only about 4 or 5 of the 86 Light car copies (414 to 582 KB each) once the voices are in **(Needs Discussion)**: (a) the 4 or 5 most-seen cars in Light content, (b) cars in the Light HD pack, (c) leave as is |
| 3.2.3 | Mini | None | As before |

### 3.3 Bugs found by the review and fixed on this branch

| # | Bug | What happened | Fix (commit) | Proof |
|---|------|------|------|------|
| 3.3.1 | Test builds with content crashed | `node web/build.mjs --lite --with-content` stopped with an error. The Full Content pack's 86 cars come as file references without data, and the build tried to embed them | Those cars are skipped when content is embedded in a test page; nothing reads embedded cars anyway (4f579a98) | The build now works (43.67 MB, 44 files, 5 regions). `r31content` passes on Millbrook: 11 missions, collectables and phone |
| 3.3.2 | The watchdog stopped jets and fast cars dead | The physics watchdog treated anything over 220 m/s (aircraft) or 110 m/s (cars) as broken. The game's jets fly up to 450 m/s and the Chiron reaches 117 m/s, so a jet at full throttle was stopped in mid-air every quarter second | The limits are now 700 m/s and 160 m/s, above every real vehicle in the game. The not-a-number checks are unchanged (6c6406b6) | `watchdogs.test`: a jet at 440 m/s and a Chiron at 117 m/s are left alone, and a plane at 900 m/s is still calmed down. All checks pass. `r31watchdog` passes in the browser |
| 3.3.3 | Rural homes priced like Miami | The 5 regions had no price level, so they fell back to Miami's. A Millbrook farm-town villa cost up to $2,730,000, dearer than anything in Las Vegas | Proposed levels against Miami (1.0): Millbrook 0.4, Red Mesa 0.4, Cape Harbor 0.5, Pine Crest 0.55, Gull Isles 0.55 (1fb5e0b0) **(Needs Discussion: the exact figures)** | Dearest home now: Millbrook $1,092,000, Red Mesa $1,181,000, Cape Harbor $1,476,000, Pine Crest $1,623,000, Gull Isles $1,623,000. All are below Las Vegas ($1,845,000) and New York |
| 3.3.4 | Wrong commit author | 14 merge and fix commits carried a wrong author and committer name instead of Dinoducky18 | The branch had never been pushed, so only the author and committer fields were rewritten. Every file is exactly as it was: the content before and after the rewrite is byte-for-byte the same. The feature branches' own commits keep their IDs. The integration commits got new IDs (old 9054da51, 29d8dceb, ef9760e3, 75996a57, 811c453c, 38ad4393, eb96473e, 1ba9a3ca, 8dd57fde, 50cf59f3, 700855e8, 27d11872, 55603dd9, 66f15215 are now 052d7399, d3dcb52a, dd44fa1d, 8a94a71e, f8eda340, 98e1a3f4, 51c2907f, 8f88ebb3, 614caa4a, 8e287bd7, 1b69a591, 9a476f14, e6b56b33, c9d1cc9d) | Every commit since `main` shows Dinoducky18 as author and committer |
| 3.3.5 | A removed player could come back by themselves | Since Round 31, a joiner whose line drops reconnects on its own. If the host's "removed" message arrived after the line closed (a slow or lossy line, such as school Wi-Fi), the game read it as a dropped line and reconnected the removed player as a new player | The host now remembers the players it removed and refuses them as "removed" if they try again. Their game then shows "The host removed you from the session." and stops trying. A player who only lost their line still comes back in their own place (6b00977d) | New `r31kick.test`: 6 of 6 checks pass. On the old code, 2 of them fail. In the browser, `r30multiplayer` shows the removed joiner the "removed" message |
| 3.3.6 | A report line | `REPORT-sbs-r31-ai-anim.md` row 5.7 named the commit trailer. It now describes the matter in plain words (f361627e) | | |

### 3.4 Review findings not fixed (checked and found not to be bugs from this merge)

| # | Finding | Why not fixed |
|---|------|------|
| 3.4.1 | Voice files in the new Full HD pack cannot be reached | True, but already known and listed as open in the packs report (5.8). Nothing that worked before is broken: the voices are still served from the app's own folder or from the older pack |
| 3.4.2 | The glitch watchdog fails trial and hunt missions after 60 seconds | Not so. In the real game, the mission code finds the step's place within about a second, so the watchdog never counts the 60 seconds. Only a step whose place never resolves is failed, which is what the watchdog is for. A side note: that same mission code swaps a trial or race's "Gate 1" route marker for the start place once, about a second in. This is minor and not from this merge (6.0) |

## 4.0 Tests against `main`

### 4.1 Builds

| # | Edition | Now (bytes) | `main` (bytes) | Change | Zipped now | Zipped `main` |
|---|------|------|------|------|------|------|
| 4.1.1 | Mini | 16,753,668 | 16,362,448 | +391,220 (+2.4 %) | 4,839,333 | 4,729,893 |
| 4.1.2 | Light | 18,701,101 | 18,309,908 | +391,193 (+2.1 %) | 6,311,180 (25 MB limit) | 6,201,269 |
| 4.1.3 | lite (test build) | 41,333,414 | | | | |
| 4.1.4 | lite with content (test build) | 45,788,420 | | Works again (3.3.1) | | |

### 4.2 Node tests (56 files plus the desktop unit tests)

| # | Test | Now | On `main` | Note |
|---|------|------|------|------|
| 4.2.1 | 51 files | pass | pass (or new) | Includes economy 1,229 of 1,229, packs 65 of 65, watchdogs (with the new fast-vehicle check), carglb (182 files), r31carpack, r31mppack and the new r31kick (6 of 6) |
| 4.2.2 | desktop units | 73 pass | | |
| 4.2.3 | freeways | fail (retried) | fails the same way | Chicago, San Francisco, New Orleans and Seattle have no freeways: the same 8 failures |
| 4.2.4 | miami_land | fail (retried) | fails the same way | The invented land's check value differs on `main` too |
| 4.2.5 | r19surfaces | fail (retried) | fails the same way | "High: natural ground hex-tiled, roads not" |
| 4.2.6 | lookpack | fail (retried) | fails the same way | Needs `web/assets/small`, which is not in this checkout |
| 4.2.7 | property_cities | fail (retried) | **passes** | New York's dearest home ($1,682,000) is now below Las Vegas's ($1,845,000). The cause is the economy branch's real 2026 home prices; the same happens on that branch alone **(Needs Discussion)** (6.0) |

### 4.3 Browser tests (one at a time, each under a time limit)

| # | Test | Edition | Now | `main` / branch | Note |
|---|------|------|------|------|------|
| 4.3.1 | boot | Mini | pass, title in 15.0 s | 15.4 s | |
| 4.3.2 | boot | Light | pass, title in 33.4 s | 29.6 s | +13 % |
| 4.3.3 | mini | Mini | pass | pass | No page errors; traffic held; core systems there |
| 4.3.4 | firstdrive | Light | pass: first drive median 11 ms, warm drive median 10 ms, 0 new shaders in the warm drive | pass | |
| 4.3.5 | r30stuckpad | Light, Mini | pass, pass | pass | |
| 4.3.6 | packs | Light, with the real packs | pass (17 checks) | (new) | Install, restart and remove work for every kind |
| 4.3.7 | r31content | lite with content, Millbrook | pass: 11 missions, collectables, phone | (new) | Needed fix 3.3.1 to build |
| 4.3.8 | r31content_packs | Light | pass | (new) | Pine Crest played from the installed pack: 10 missions, 2 sets to find |
| 4.3.9 | r31optpack | Mini | pass | (new) | Skyline 0.9 ms with the pack against 62.1 ms without; baking while playing 1.4 ms against 35.8 ms |
| 4.3.10 | r31watchdog | lite | pass | (new) | The watchdogs cost 0.057 ms a frame on average |
| 4.3.11 | r31mpack | lite; Mini with Mini files | pass, pass | (new) | |
| 4.3.12 | r31ai | lite, Miami | failed once (people inside each other 12.1 %), **passed on the retry** (5.8 %) | `main` 13 to 26 % | All other limits met both times |
| 4.3.13 | r31multiplayer | Light host, Mini and lite joiners | failed once (one shared car drawn 12.4 m off), **passed on the retry** | passed 3 of 3 on its branch | A timing case on a simulated bad line |
| 4.3.14 | r30multiplayer | lite | failed once (passenger), **passed on the retry** | passed 9 of 10 on the multiplayer branch | The "removed by host" check passes |
| 4.3.15 | kids | lite | pass | pass | Child rules unchanged |
| 4.3.16 | r31voices | lite with content | **fail twice** (0 voice lines) | (new) | The baked voices (`web/tools/content/voices/out`) are not in this checkout, so the pack has none. The content branch passed it with the voices present |
| 4.3.17 | r31hd_pack | Light | **fail twice** (0 texture sets) | (new) | hdlook's source textures (`web/assets/small`, `web/assets/hd`) are not here, so the Light HD pack holds only car shading. The hdlook branch passed it with them |
| 4.3.18 | r31look | lite | **fail twice**: one step of building a colour table took 5.3 ms, then 3.2 ms, over the 3 ms limit | (new) | The colour code and the test are exactly as on the optimize branch, which measured 1.7 ms there. This is timing on this machine; every other check passes, including "all filters under 15 %" |
| 4.3.19 | r31anim (feet) | lite | **fail twice**: slow walk (0.8 m/s) up a slope slides 15.1 cm, then 11.2 cm, a step (limit 10 cm) | ai-anim measured 3.3 to 7.5 cm; `main` 3.8 cm | No animation file changed since the ai-anim branch. On level ground the same walk is 4.1 and 0.2 cm, so the number moves a lot between runs. Every other speed is far better than `main` **(Needs Discussion)** (6.0) |
| 4.3.20 | gl_limits | lite, no base assets | **fail twice**: "normal maps were not read" | the same without assets | The real checks pass: at most 8 textures per shader (Windows allows 16) and 0 of 170 shader programs failed. The failure is only because the asset files that switch normal maps on are not in this checkout |

## 5.0 Pack sizes per kind and edition

Caps: Full 395,000,000 bytes; Light 23,000,000; Mini 8,000,000 (proposed in the rules). Light was rebuilt and checked again on the final code. Full and Mini are from the integration run on the same pack code (only the test-page build changed since then).

| # | Kind | Edition | Bytes | Share of cap | What is in it |
|---|------|------|------|------|------|
| 5.1 | Content | Full | 120,464,392 | 30.5 % | 130 files: missions, activities, 5 region maps, 8 motion-capture files, 86 cars. No voices here (about 10.7 MB more with them) |
| 5.2 | Content | Light | 9,703,887 | 42.2 % | 53 files: missions, activities, 5 regions, 9 older cities, all 8 motion-capture files. With voices, about 20.45 MB |
| 5.3 | Content | Mini | 7,682,666 | 96.0 % | 49 files; motion capture: index, credits, gait and idle only. With voices, the motion capture shrinks to the small files |
| 5.4 | HD | Full | not built | | Its source textures, furniture models and sky originals are not in this checkout. hdlook reports 366.3 MB on its own machine **(Needs Discussion)** |
| 5.5 | HD | Light | 6,066,742 | 26.4 % | Fallback only: 175 files of car shading. hdlook reports 22.9 MB with its textures |
| 5.6 | HD | Mini | 6,066,741 | 75.8 % | Same fallback. hdlook reports 5.4 MB with its sources |
| 5.7 | Optimization | Full | 23,768,406 | 6.0 % | Skyline (3) and building light (10) for all 10 cities |
| 5.8 | Optimization | Light | 22,508,051 | 97.9 % | The same for all 10 cities |
| 5.9 | Optimization | Mini | 7,022,604 | 87.8 % | Skyline 3; building light for Houston, Las Vegas, Los Angeles, Miami, New York |
| 5.10 | Multiplayer | Full | 11,080 | 0.0 % | `mp/emotes.json`, `mp/outfits.json` (16 emotes, 40 outfits) |
| 5.11 | Multiplayer | Light | 11,081 | 0.0 % | Same |
| 5.12 | Multiplayer | Mini | 11,080 | 0.1 % | Same |

The Full Content, Full Optimization and all Multiplayer packs are far below their caps. That is their honest size, with no padding.

## 6.0 Open items

| # | Item | What it means | Decision needed |
|---|------|------|------|
| 6.1 | New York homes cheaper than Las Vegas (`property_cities` test) | With real 2026 prices by kind of home, New York's dearest listing is $1,682,000 and Las Vegas's is $1,845,000. On `main` the test passes | **(Needs Discussion)**: change the New York level, change the test's rule, or accept it |
| 6.2 | Price levels for the 5 regions (3.3.3) | Proposed: Millbrook 0.4, Red Mesa 0.4, Cape Harbor 0.5, Pine Crest 0.55, Gull Isles 0.55 of Miami. Houston has no level either, as on `main` | **(Needs Discussion)**: confirm the figures, and decide on Houston |
| 6.3 | Full HD pack | Not built here (source files missing). Also, if the new HD pack replaces the older one, the older pack's voices and expanse map would not move with it. The cars are covered by the Content pack | **(Needs Discussion)** |
| 6.4 | Cars in Light | Only the 5 built-in cars (3.2.2) | **(Needs Discussion)**: option a, b or c |
| 6.5 | Four ai-anim commits | Four commits from the ai-anim branch end with a different session link from the one the rules give. Their author is correct. Changing them would mean rewriting that branch, which is already pushed | **(Needs Discussion)**: accept, or rewrite the ai-anim branch |
| 6.6 | Multiplayer follow-up commit | Commit 2fb9d91 (watchdogs and mp pack) is not on the multiplayer branch on the server. What was there was merged, and the mp pack and its data are on that head | Check with the multiplayer worker |
| 6.7 | Slow walk on a slope (4.3.19) | 11 to 15 cm of foot slide a step here, against the 10 cm limit | **(Needs Discussion)**: give the slowest walk its own clip (the ai-anim report's suggestion), or loosen that one limit |
| 6.8 | Voices and HD sources not in this checkout | `r31voices` and `r31hd_pack` could not be proven here; Mini and Light content sizes with voices are estimates | Run both on a machine with those files before release |
| 6.9 | Colour-table timing (4.3.18) | 3.2 to 5.3 ms against a 3 ms limit, on this slow machine only | Check on a real laptop |
| 6.10 | Removed players and a new host | A new host (after the old host leaves) does not know whom the old host removed | **(Needs Discussion)**: whether a removed player's ban should carry over to the new host |
| 6.11 | Trial and race route marker | About a second after a trial or race starts, the "Gate 1" route marker is swapped once for the start place (3.4.2). Minor, not from this merge | Small follow-up |
| 6.12 | Commit IDs changed | The 14 integration commits have new IDs after the author fix (3.3.4). Anyone holding an old ID should use the new one | None |
