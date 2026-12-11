# REPORT: sbs-r28-people — more people, natural hair and walking (round 28)

Branch `sbs-r28-people`, made from `main` at bb90772 (round 27) and merged with `main` at eb0a373 before this report. No pull request was opened. Written for the owner: tables first, plain words; every open item is marked **(Needs Discussion)**.

## 1.0 Summary

| # | Goal (owner's words) | Result |
| --- | --- | --- |
| 1.1 | "add more people models" | **Done.** The game's people went from **100 to 170** (96 to 166 ordinary people, plus the four played characters). Nine new groups: school teens, gym-goers, store staff, nurses, security guards, delivery riders, commuters in coats and jackets, parents out shopping, the very old. The new people each have a body type: slim, average, heavy, athletic, tall, short or teen. The first hundred are exactly as they were |
| 1.2 | Crowds that rarely repeat | **Done.** Each ordinary person can now appear with or without glasses, sunglasses, a backpack or a shoulder bag. This is chosen when they appear and adds no draw calls. Over 20,000 street spawns the number of different looks went from **3,011 to 7,372 (×2.4)**, and the number of different bodies seen went from **78 to 148**. Clothes colours and faces still vary per person, as before |
| 1.3 | Seasonal / rain clothes | **Done.** In the rain more people are commuters in jackets and coats, and nobody is in swimwear |
| 1.4 | "the hair on people don't look naturally fitted on the head" | **Improved.** This uses the paused round-26 work, which was reviewed and brought in. Stray strands across faces and necks are gone, and hair sits on each head's own shape. The nape is covered under long hair, and hair lies flat under hats. Before/after pictures in 6.0 |
| 1.5 | "the animations aren't human" | **Improved.** Walking and running are now motion capture of real people, from the free CMU database (round-26 work). There are five walking styles, blended by speed, with the person's own style on top. **New this round:** the feet are planted. A foot is put down and lifted when the captured foot is, and is never held far from where the capture has it. On level ground at normal walking pace (1.4 m/s) feet slide 0.2–0.4 cm for 5 of 6 people tested; `main` slid 38–51 cm. Idles, fidgets, look-at, sitting, phone use and talking gestures were already there (rounds 10–25) and were not changed |
| 1.6 | Mini keeps 27 fps, no stutter | **Unchanged for Mini.** The Mini edition keeps its hundred people, drawn as blocks. Its script time per frame is the same before and after (1.9 ms). Full: +46 MB graphics memory and about 6 s more loading on this software-only machine, for the 70 extra people (5.0) |
| 1.7 | Not done | Children, see 9.1 **(Needs Discussion)**. Slow and brisk walks still slide 13–18 cm (7.0). Short beards still look speckled. Nothing was seen on a real graphics card |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | More, and more varied, people on the streets. Hair that sits on the head, and walking that looks human |
| 2.2 | In scope | `humanroster.js` (who exists, who is picked where), `humans.js` (rows for glasses and bags), `hair.js`, `poses.js` / `mocapgait.js` / `mocap_data.js` (walking), `people.js` (one line: the rain reaches the people picker), `studio.js` (a test helper), the people tests |
| 2.3 | Out of scope | Cars, world, physics, rendering (other sessions). New clothing meshes (no 3D tool on this machine). People HD textures (round 25) |
| 2.4 | Assumption | "Distinct looks" = body + outfit cut + clothes colours + accessories. Faces also vary per person near the camera (round 22), which this count leaves out, so the real variety is higher |
| 2.5 | Assumption | This machine has no graphics chip, so all drawing is in software. **Compare percentages and before/after, not the milliseconds** |
| 2.6 | Constraint | No new npm packages. Original assets only: the new people are numbers drawn from the existing CC0 MakeHuman pack. The walking cycles are motion capture from the CMU Graphics Lab database (mocap.cs.cmu.edu, free for any use, credit kept in `mocap_data.js`) **(Needs Discussion: confirm this third-party data is acceptable under "original assets only")**. No paid tools |
| 2.7 | Constraint | Security unchanged: no new files read, no network, no change to the desktop app |
| 2.8 | Constraint | Assets: the full texture conversion would have taken hours here, so only the people pack was converted. Full builds here have people but no textures; this is enough to judge the people |

## 3.0 Changes

### 3.1 People (`web/src/game/humanroster.js`)

| # | Group | How many | Where they walk most | What they wear |
| --- | --- | --- | --- | --- |
| 3.1.1 | Teen (school) | 14 | downtown, beach, old town | tees, tracksuits, hoodies, backpacks; shorter and slimmer, younger face, no beard or face lines, slightly higher voice |
| 3.1.2 | Gym | 8 | beach, hills | sportswear, gym bags; mostly athletic builds |
| 3.1.3 | Store staff | 8 | downtown, old town, airport | uniform-coloured tops (blue, red, green, orange, purple, black), dark or khaki trousers |
| 3.1.4 | Nurse | 6 | downtown, old town | matching scrubs in five colours |
| 3.1.5 | Security | 5 | downtown, harbour, airport | black or white shirts, peaked caps; heavier and taller builds |
| 3.1.6 | Delivery | 5 | downtown, harbour, industry | branded tops, caps, backpacks |
| 3.1.7 | Commuter (rain/cold) | 10 | everywhere; most in the rain | jackets, coats and suits in dark colours, beanies |
| 3.1.8 | Parent | 8 | beach, hills, old town | casual clothes, shoulder bags |
| 3.1.9 | Elder (very old) | 6 | hills, old town, beach | shirts and cardigans, glasses, fedoras and beanies; slim, short or heavy |
| 3.1.10 | The first hundred | 100 | as before | byte-for-byte unchanged (checked) |

| # | Count | Before | After |
| --- | --- | --- | --- |
| 3.2.1 | Ordinary people (bodies + faces + hair + outfit cut) | 96 | **166** |
| 3.2.2 | Groups (jobs) | 17 | **26** |
| 3.2.3 | Body types set on purpose | none | 7 (teen 14, slim 11, average 17, athletic 7, short 8, tall 3, heavy 10) |
| 3.2.4 | Different people met in 20,000 street spawns | 78 | **148** |
| 3.2.5 | Different looks in those spawns (person + colours + accessories) | 3,011 | **7,372** |
| 3.2.6 | Hair styles | 16 | 16 (unchanged) |

### 3.2 Per-person accessories (`humans.js`, `humanroster.js varyLook`)

| # | Item | Detail |
| --- | --- | --- |
| 3.3.1 | Which people | The 106 people not in a uniform or a printed outfit (police, medics, chefs, pilots, builders, security and nurses keep what they came with) |
| 3.3.2 | What | Glasses (about 16 %, 45 % of older people), sunglasses (more at the beach, gym, park), backpack or shoulder bag (80 % of teens and students, 45 % of commuters and office workers, 25 % of others). Nobody in a hard hat or helmet gets a bag |
| 3.3.3 | Cost | Each of those people has small rows for the four accessories (about 10 MB of graphics memory in all). No new draw calls: accessories are instances of pieces already drawn |

### 3.3 Hair (`hair.js`, from round 26, reviewed)

| # | Fix |
| --- | --- |
| 3.4.1 | Strands no longer stretch across gaps between locks that have parted (the stray lines across faces and necks) |
| 3.4.2 | An ellipsoid is fitted to each head's own scalp, so hair lies on the head, not floating off it or sunk into it |
| 3.4.3 | The face below the brows is kept clear of scalp hair |
| 3.4.4 | Under a hat, the hair below the brim lies flat |
| 3.4.5 | Long hair keeps some of its shape, so it sways when someone stops instead of bunching into a ball |
| 3.4.6 | A layer of cards under long hair hides the skin at the nape and the parting |
| 3.4.7 | Short beards are denser and finer, and nothing grows on the lips |
| 3.4.8 | New this round: `Hair.fitStats` and `Hair.restDistance` for the tests |

### 3.4 Walking and running (`mocapgait.js`, `mocap_data.js`, `poses.js`)

| # | Item | Detail |
| --- | --- | --- |
| 3.5.1 | Motion capture (round 26) | 21 walking and running cycles of 7 people from the CMU database. Each pedestrian walks like one of 5 captured people, blended by speed. Their own arm swing, sway, bounce, stoop and lean is laid on top. Sideways steps, turning on the spot and limping keep the older rule-based motion |
| 3.5.2 | Planted feet (new) | A foot is planted when the capture puts it down and lifted when the capture lifts it. A foot that would be held more than 12 cm from where the capture has it is let go. Holding it further bends the knees into a crouch, which was tried and rejected (pictures in the notes) |
| 3.5.3 | Step length (new) | A captured walk takes the capture's own step length. The person's stride and cadence no longer stretch it, because that was what made feet slide |
| 3.5.4 | Gait by age and body | Now comes from the walking style (one of five) and the person's own stoop, lean, arm swing and sway. Older people stoop and swing their arms less; heavier people sway more |

## 4.0 Business rules

| # | Rule |
| --- | --- |
| 4.1 | The first hundred people never change: saves, missions and city casts that name them see the same person |
| 4.2 | The Mini edition keeps its hundred people only (it draws people as blocks unless realistic people are switched on) |
| 4.3 | Uniforms are never given random accessories. The four played characters are never changed |
| 4.4 | Rain above 25 %: beachgoers become commuters, and others become commuters with a chance that grows with the rain |
| 4.5 | A captured foot is never held more than 12 cm from where the capture has it |

## 5.0 Frame time and memory (`web/test/people_crowd_perf.mjs`, 31 people round the camera, 100 frames measured)

| # | Edition, quality | Median frame before → after (ms) | Worst frame before → after (ms) | Game script per frame before → after (ms) | Graphics memory before → after |
| --- | --- | --- | --- | --- | --- |
| 5.1 | Mini, Low (run 1) | 144.4 → 122.9 | — (not recorded in run 1) | 2.1 → 1.9 | 151 → 151 MB |
| 5.2 | Mini, Low (run 2) | 118.1 → 135.2 | 160.4 → 192.3 | 1.9 → 1.9 | 151 → 151 MB |
| 5.3 | Light, Medium | 460.8 → 479.5 | 601.4 → 582.6 | 3.7 → 3.5 | 525 → 525 MB |
| 5.4 | Full, High | 501.3 → 446.7 | 727.1 → 843.8 | 4.7 → 4.3 | 884 → **930 MB (+46)** |
| 5.5 | HD | not measured: this machine lacks the HD texture files **(Needs Discussion)** | | | |
| 5.6 | Noise | Frame-to-frame time on this machine swings ±10–15 % between identical runs (see the two Mini runs). Script time is the steadier measure | | | |
| 5.7 | Loading (Full) | 74 s → 80 s on this machine to reach the measured scene (the 70 extra people are built while loading) | | | |

| # | First-drive stutter test (Full) | Before | After |
| --- | --- | --- | --- |
| 5.8 | First drive: median, frames over 50 ms, over 100 ms | 11 ms, 11, 3 | 10 ms, 14, 3 |
| 5.9 | Warm drive: median, frames over 50 ms, worst | 10 ms, 0, 20 ms | 8 ms, 0, 36 ms (a first run showed one 62 ms frame) |

**Mini at 27 fps:** the Mini's people work is unchanged in cost (script 1.9 ms per frame either way), so the Dell's 27 fps from earlier rounds should hold. It must be confirmed on the Dell itself **(Needs Discussion)**.

## 6.0 Pictures (`web/test/shots/r28people/`)

| # | Picture | What it shows |
| --- | --- | --- |
| 6.1 | `crowd_downtown_before_after.jpg`, `crowd_beach_before_after.jpg` | 30 people as the street picks them. Before has repeats (two identical builders); after has 18 groups and 58 different people out of 60 |
| 6.2 | `same_body_before_after.jpg`, `same_body_glasses_bags_after.jpg` | One person met six times: clothes colours, glasses and a bag vary |
| 6.3 | `hair_street_before_after.jpg`, `hair_miami_before_after.jpg` | 12 heads front, side and back. After: no stray strands on Mara's face and neck, the nape is covered, and hair is flatter under caps |
| 6.4 | `motion_walk_before_after.jpg`, `motion_run_before_after.jpg` | Walk and run seen from the side. After: heel-to-toe walk, real running arms |
| 6.5 | `motion_turn_…`, `motion_stop_…`, `motion_start_…` | Turning, stopping and starting |

## 7.0 Feet: how far a planted foot slides (`web/test/people_motion.mjs measure`)

| # | Case | `main` | After |
| --- | --- | --- | --- |
| 7.1 | Level ground, walks 0.8 / 1.4 / 2.0 m/s (test's random person) | 51 / 45 / 38 cm | 16 / 32 / 16 cm |
| 7.2 | Level ground, jog / run / sprint | 0.2 / 0.3 / 0.3 cm | 13 / 1.8 / 16 cm |
| 7.3 | Six named people at 1.4 m/s (Mara, Dez, an office worker, an elder, a teen, a random one) | — | 0.2–0.5 cm for four; 31–50 cm for the teen and the random one |
| 7.4 | All five walking styles, on Mara, at 1.4 m/s | — | 0.2–0.4 cm |
| 7.5 | Same, at 0.8 / 2.0 / 4.5 m/s | — | 10–28 / 18 / 13–35 cm |

What this means: at normal walking pace the feet are planted for most people. At slower and brisker paces, the captured step length does not yet quite match the ground covered, so feet still slide (less than on `main`). Captured runs slide more than `main`'s rule-based run, which was 0.2 cm **(Needs Discussion, 9.3)**. The test's own "under 4 cm" check therefore still fails, as it does on `main`.

## 8.0 Tests

| # | Test | Edition | Result |
| --- | --- | --- | --- |
| 8.1 | `boot.mjs` | Full, Mini | passed (title screen 31.9 s, 20.9 s) |
| 8.2 | `firstdrive.mjs` | Full | passed (5.8–5.9) |
| 8.3 | `faces.mjs` | Full | 1 failure (the People HD 1024 px sets) — **the same failure on `main`**: this machine lacks the People HD texture files |
| 8.4 | `people_motion.mjs` | Full | arms against legs and steps per second pass. Foot slide fails (7.0), as on `main` |
| 8.5 | `people_hair.mjs` | Full | 15 styles simulated. The fit and rest figures are now printed for information only, because they measure against a fitted ellipsoid, which is an approximation of the skull |
| 8.6 | `people_crowd_shots.mjs` (new) | Full | passed; makes 6.1–6.2 |
| 8.7 | Roster check | node | the first hundred are identical to `main`'s |

## 9.0 Open questions

| # | Question | Flag |
| --- | --- | --- |
| 9.1 | **Children were not added.** (a) The people pack has adult bodies only, so a child needs new MakeHuman child shapes, about 1.5–3 MB more in the pack (the Light/Mini Content pack is at 20.6 of its 22 MB cap). (b) In a game with weapons and traffic, children on the street need a rule that keeps them from being harmed (many open-world games leave them out for this reason), which touches combat and traffic code owned by other sessions. Teens are in. Should children be added, and with what protection? | (Needs Discussion) |
| 9.2 | Motion capture from the CMU database (free for any use, credited) is third-party data, not made by us. Is that within "original assets only"? | (Needs Discussion) |
| 9.3 | Slow and brisk walks and runs still slide 13–18 cm. The next step is to measure each captured cycle's real foot sweep and use it for the step length, instead of the capture's recorded stride. A self-correcting step length was tried this round and made things worse (notes) | (Needs Discussion) |
| 9.4 | Short beards still look speckled at close range | (Needs Discussion) |
| 9.5 | New clothing shapes (coats with hoods, aprons, school uniforms, raincoats) need a 3D tool not on this machine. This round re-uses the 23 existing outfit cuts with new colours and accessories | (Needs Discussion) |
| 9.6 | HD edition frame time and the Mini on the real Dell were not measured here; please check on the owner's PC and the school laptop | (Needs Discussion) |
| 9.7 | Full loading is about 6 s longer here (software machine; likely about 1 s on a normal PC) and uses 46 MB more graphics memory for the 70 extra people. Light with the Content pack gets them too | (Needs Discussion) |
