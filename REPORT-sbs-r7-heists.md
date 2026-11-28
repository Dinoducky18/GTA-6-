# Report: Crew Heists (branch `sbs-r7-heists`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| What was asked | At least six big crew heists, each with planning, set-ups, a two-character job (quiet or loud), an escape and a split of the take |
| What was delivered | Seven crew heists brought by a new fixer, Cyrus Bellwether, ending with a rival crew in the last one |
| Where the code is | New folder `web/src/game/heists/` (6 files); two small hooks: one line in `missions/data.js`, one in `game.js` |
| New test | `web/test/heists.mjs`: 8 checks, all passing on the final commit |
| Required tests | Exit codes for every required test on the final commit are in 5.0 |
| Frame cost | No change in draw calls or triangles at any quality level (4.0); the budget test's own over-budget views are on `main` too |
| Old saves | Load unchanged; everything new is stored inside the existing missions save |

## 2.0 What was added

### 2.1 The seven heists

They open one after another once the prologue ("Four Strangers") is done. Each one is announced by a phone message from Cyrus with a waypoint to his planning board.

| # | Heist (original business) | Where | Take: quiet / loud | Loot bags | Police stars: quiet / loud |
| --- | --- | --- | --- | --- | --- |
| 1 | The Halcyon Trust (bank vault) | Downtown Core, a bank building with a strongroom | $180,000 / $150,000 | 3 x 18 kg | 2 / 4 |
| 2 | Seaglass & Pearl (jewellers) | Coral Beach front | $240,000 / $200,000 | 2 x 9 kg | 2 / 4 |
| 3 | The Sirocco Back Office (nightclub) | The club strip of Coral Beach | $300,000 / $260,000 | 3 x 15 kg | 2 / 4 |
| 4 | The Ironside Run (armoured cash truck) | The highway past the airport | $360,000 / $330,000 | 3 x 20 kg | 3 / 4 |
| 5 | Villa Brisa (waterfront mansion, a party as cover) | Palm Isles, 20:00 to 02:00 | $440,000 / $380,000 | 2 x 8 kg | 2 / 5 |
| 6 | The Kestrel Dawn (cargo ship, a container of gold) | Seaport | $520,000 / $460,000 | 4 x 25 kg | 3 / 5 |
| 7 | The Central Reserve (the city's reserve vault) | Bayfront, a bank building | $1,600,000 / $1,400,000 | 6 x 22 kg | 3 / 5 |

### 2.2 How each heist plays

| Part | What happens | How to find it |
| --- | --- | --- |
| 2.2.1 Planning | A cork-wall planning board on screen: scouting photos, a map of the job and sticky notes. Beside it are the choices: quiet or loud, which two of the four characters take part, the hired driver, hacker and gunman (12 people, each with skill and cut), the getaway car (3 per heist) and the escape route (2 per heist). | Gold marker on the map, press **E**; or **O**, then the heist's **Board** button |
| 2.2.2 Set-ups | Three per heist, each a short job: **scouting** (photograph the guards, cameras and vault door, either by aiming and pressing **E** or with the phone's Camera app; each photo appears on the board); **the switch car** (steal a car and park it at the switch point); and, depending on the approach, a **keycard, uniform, pass, invitation, papers or code tablet** for quiet, or **gear** for loud (masks, drills, thermite, armour, and breaching charges where the game has explosives). | Pink-white markers on the map; also listed on the board with a Route button |
| 2.2.3 The job | Two characters on the job at once: one goes inside, the other drives or covers from overwatch with a rifle. The game switches between them at set moments, and during overwatch the player can switch freely (hold **Z**) between the two, while the other two characters are refused. **Quiet:** guards and security cameras look around, with a fan on the ground showing what they can see; staying unseen leads to a door hack (arrow-key mini-game) and cracking the vault. **Loud:** a gunfight, drilling or blowing the vault, holding off police waves, more stars. A weak hired hand can make a mistake: trip the alarm, start shooting early, or be seen with the car. | Inside the heist |
| 2.2.4 The escape | The getaway car chosen on the board, police with road blocks and a helicopter, then the planted switch car (2 stars come off), lose the rest, reach the drop. In the last heist the rival Brackwater crew steals two bags from the switch car and has to be chased down. | Inside the heist |
| 2.2.5 The take | Loot bags have weight: each bag slows the carrier on foot (down to 45 % of normal pace) and in the car (down to 60 % throttle). The take is reduced by bags left behind and by mistakes. Each surviving hired hand takes their cut, and the rest is split equally between the two characters. The evening news reports the job on the phone, and also to the social-media piece (`game.social`) if it is present. | Result screen after the drop |

### 2.3 Story

| Character | Role |
| --- | --- |
| Cyrus Bellwether | The fixer: rents charter boats at the Palm Isles marina and brings all seven jobs |
| Silas Mott and the Brackwater crew | The rival crew: they try to steal the take in the final heist |
| City Newsdesk | Reports each finished job |
| Tessa Marlowe, Arjun Datta, Ollie Brandvold | New hired hands, added to the nine that already existed |

Every hired hand speaks four lines of their own (start, success, mistake, getaway). All names, places and lines are invented for this game.

### 2.4 Saving

| Item | Behaviour |
| --- | --- |
| Board choices, photos, switch-car position, gear | Saved inside the existing missions save |
| After each set-up and each job checkpoint | An autosave is requested |
| A job given up or failed part-way | The board shows "Carry on with the job" and restarts at the last checkpoint |
| Old saves | Load with no crew-heist progress (checked by `reload.mjs`) |

### 2.5 Positions table for the Miami layout session

All heist places are in one table, `web/src/game/heists/sites.js`. Each heist has five places: the board, the target, the switch point, the drop and the gear shop. Another session can move them by editing that table, or by setting `game.heistSites` before the game starts.

## 3.0 Pictures (`docs/heists/`)

| Picture | What it shows |
| --- | --- |
| `board.jpg` | The Halcyon Trust planning board: three pinned photos taken during scouting (guard, camera, vault door, each with the time). Below them is a map with the bank, the board's location, the drop and the dashed escape route. On the right: approach buttons with their takes ($180,000 quiet, $150,000 loud), the two characters (Tomas inside, Mara driving) and the hired drivers with skill bars and cuts. |
| `vault.jpg` | Inside the bank during the quiet job: Tomas at the dark strongroom safe, with the prompt "E: crack the vault". The HUD shows "QUIET · The Halcyon Trust". |
| `getaway.jpg` | The escape: the black getaway saloon on a Downtown street with three police stars. The HUD reads "Switch cars at the one you planted" and "The Halcyon Trust was robbed: wanted level 3". |

## 4.0 Frame cost (before and after, lite build, Low quality)

`budget.mjs` counts draw calls (separate drawing jobs sent to the graphics chip) and triangles per frame in three fixed views.

| View | `main` before: mean draw calls / triangles | This branch after | Change |
| --- | --- | --- | --- |
| Low, street | 112 / 276k | 115 / 276k | within run-to-run noise |
| Low, chase | 121 / 295k | 120 / 296k | within noise |
| Low, high view | 70 / 263k | 65 / 249k | within noise |
| Very low, street | 84 / 198k | 81 / 197k | within noise |
| High, street | 148 / 405k | 144 / 402k | within noise |

| Point | Detail |
| --- | --- |
| Why there is no cost | The new objects are 8 security-camera models and 12 sight fans. They are made once while the game loads, their shaders are compiled then, and they stay hidden until a crew job uses them. Nothing new is drawn or updated outside a crew job, apart from a timer every 3 seconds that checks whether to send a message. During a job: at most 5 guards (existing figures), 6 bags and 4 cars. |
| The budget test's own result | `budget.mjs` reports some views over budget on both branches: 8 on `main` and 7 on this branch. All of them are worst-case frames in the street and chase views, and this work did not cause them. **(Needs Discussion)** for whoever owns the budgets. |
| Not measured | The script-time part of the budget (`budget.mjs --script 1`) and `stutter.mjs` were not run. |

## 5.0 Tests on the final commit

| Test | Exit code | Notes |
| --- | --- | --- |
| `heists.mjs` (new) | 0 | Every heist and set-up starts; board; set-ups with a save and load after each; quiet job; loud job; resume after a load; pictures; final heist |
| `heists.mjs all` (all 7 heists, both ways) | 0 (run before the last two small fixes) | 14 of 14 passed |
| `missions.mjs` | 0 | |
| `reload.mjs` (lite build) | 0 | Defaults to the full build, which needs the 620 MB asset pack; run with `NH_HTML` set to the lite build, as its own header shows |
| `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` (lite build) | 0 | Same full-build default; run on the lite build |
| `uicheck.mjs` | 0 | Failed twice before the ray fix in 6.2, passed twice in a row after it; it also passed on `main` |
| `wave3.mjs` | 0 | |
| `floorgame.mjs` | 0 | |
| `bprograms.mjs low` | 0 | |
| `budget.mjs` | 1 | See 4.0: `main` is over budget in more views (8) than this branch (7) |
| `activitymap.mjs --strict 1` | 0 | |
| `property.mjs` | 0 | |
| `districts.mjs` (node) | 0 | |
| `straight.test.mjs` (node) | 0 | |
| `floor30.test.mjs` (node) | 0 | |

## 6.0 Decisions taken without asking

| # | Decision | Why |
| --- | --- | --- |
| 6.1 | The crew heists are their own chain, opening after the prologue. They are not part of the story's acts and do not open Act 4. | Keeps the existing story unchanged. The existing "two heists before Last Light" rule still counts only the story's own four heists. |
| 6.2 | Hidden props ignore aim rays. | The `uicheck.mjs` failures on aiming at a car stopped once they did. |
| 6.3 | The two bank targets use real bank buildings found by the crime system, with district rules as a fallback. | Bank buildings have a strongroom and safe inside. |
| 6.4 | During a crew job, the target bank's own hold-up is switched off (`place.manual`). | Otherwise holding any weapon near the teller sounds the alarm and ruins the quiet approach. |
| 6.5 | Once the crew is in the getaway car, a quiet job stays "quiet" for the payout even with police chasing. | The existing rule would otherwise cut 15 % from every quiet job during its escape. |
| 6.6 | The two characters on a job have their carried police stars cleared when it starts ("they lay low"). | A carried star could otherwise make the quiet approach go loud on the first switch. |
| 6.7 | A race or shift started by accident during a crew job is closed at once. | Starting one blocked character switching, which left the job stuck. |
| 6.8 | Scouting photos are kept only for the current session. After a reload the board shows a drawing in their place. | Keeps the saved game small. |

## 7.0 What could not be verified, and open items

| # | Item | Status |
| --- | --- | --- |
| 7.1 | All heists were played by script (the test moves the player and presses keys). Nobody has played them by hand, so the difficulty of sneaking, the gunfights and the escapes is untested. | (Needs Discussion) |
| 7.2 | Quiet-approach guards stand and look around; they do not walk patrol routes. | (Needs Discussion) |
| 7.3 | The full 46 MB build was not built (the asset pack was not fetched). Every test ran on the lite build. | Not verified |
| 7.4 | On the older missions, a race or shift marker can still be started part-way through a mission, which then blocks character switching. This is in the activities code owned by another piece; fixed only for crew heists. | (Needs Discussion) |
| 7.5 | The nightclub target moves to the nearest club door on the strip once those buildings load. A different map layout may have no such door; the district rule is used then. | Works on `main` |
| 7.6 | The news hook for the social-media piece calls `game.social.news`, `.report` or `.post`, whichever exists. That piece's real interface was not known. | (Needs Discussion) |
| 7.7 | The vault picture shows the bank's own safe room. That interior is plainer than a classic vault door. | As the game has it |
| 7.8 | `budget.mjs` script-time figures and `stutter.mjs` were not run. | Not verified |
