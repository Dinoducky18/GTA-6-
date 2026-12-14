# REPORT: sbs-r29-children — children in the crowds (round 29)

Branch `sbs-r29-children`, made from `main` at 2769eee (round 28b). No pull request was opened. Written for the owner: tables first, plain words; every open item is marked **(Needs Discussion)**.

## 1.0 Summary

| # | Goal (owner's words) | Result |
| --- | --- | --- |
| 1.1 | Child bodies in age bands, correct proportions, not scaled-down adults | **Done.** Three bands: about 5–8, 9–12 and 13–16. The bodies are made from the people pack's own child and baby body shapes (MakeHuman, CC0), so the head is big for the body, the legs are short and the face is a child's. 24 children in all (8 per band, half girls); Mini keeps 6. Clothes, hair, skin, glasses, caps and school backpacks come from the same person-maker as the adults. In Mini and Light without the add-on pack, the block figures get a child's proportions (bigger head, shorter legs) |
| 1.2 | Placement that makes sense | **Done.** Children only ever appear **beside an adult** of the crowd (a parent, a tourist, a grandparent...), never alone. Most at the beach, in the suburbs and near parks and schools; fewer downtown; none in industrial areas. By day only: from 07:30, thinning after 19:00, **none after 21:00**; fewer in the rain. Near a school at school times they are school age. The youngest **hold the adult's hand**; older ones walk beside. The adult slows to the children's pace; the children's steps come from the CMU motion capture, fitted to their shorter legs, feet planted |
| 1.3 | Safety rules (mandatory) | **Done, and tested** (5.0). A child can never be hurt, killed, ragdolled, targeted, robbed, recruited or carjacked, and is outside every combat, crime, mission and police system. Cars and the player cannot run one over: the child steps aside or is put aside unhurt, and the traffic stops for children. In danger they leave calmly with their adult |
| 1.4 | Performance; Mini must not get slower | **Mini: no measurable change** (see 6.0). Full: see 6.0 |
| 1.5 | Not done / open | See 10.0 |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | Make the streets feel like a real town by day: families out together. Without ever letting the game's violence reach a child |
| 2.2 | In scope | `web/src/game/kids.js` (new: who, where, following, safety, drawing), `humanroster.js` (the 24 children), `humanpack.js` / `humans.js` (child body shapes), `figure.js` (child proportions for block figures), `people.js` (one line: draws the children), `ai/peds.js` (an adult minding children runs at a calm trot), `ai/traffic.js` (cars stop for children), `blobs.js` (small shadows under children in Low/Mini), `web/tools/people_assets.mjs` (two new body targets in the pack), tests `web/test/kids.mjs` and `web/test/kids_shots.mjs` |
| 2.3 | Out of scope | Children inside cars, buses or buildings; children with dialogue or voices; play activities (swings, ball games) **(Needs Discussion, 10.3)** |
| 2.4 | Assumption | The CMU motion capture (approved by the owner for this private build) is used for children too, scaled to their leg length. There is no captured child walk in the set; adult walks on child legs look right at these speeds, but a child's walk is a little bouncier: arm swing and bounce are turned up for children |
| 2.5 | Assumption | This machine has no graphics chip; all drawing is in software. **Compare percentages and before/after, not the milliseconds** |
| 2.6 | Constraint | No new npm packages; no change to security (no unsafe-eval, CSP untouched); original content only (the child body shapes are MakeHuman CC0, like the adults) |
| 2.7 | Constraint | The Light/Mini add-on pack (`SBS-Pack.sbspack`) has a 22 MB cap. The children add about 0.27 MB (compressed) to its people part; the pack's builder makes room by leaving out that much of the Look textures **(Needs Discussion, 10.5)** |

## 3.0 What was built

### 3.1 Child bodies

| # | Band | Height | Body | Count (Full / Mini) | Walks with the adult at |
| --- | --- | --- | --- | --- | --- |
| 3.1.1 | 5–8 | 1.08–1.30 m | the pack's child shape in full, plus about a third of its baby shape: largest head for the body, shortest legs, round face | 8 / 2 | 1.05 m/s, **holding the adult's hand** |
| 3.1.2 | 9–12 | 1.30–1.52 m | mostly the child shape | 8 / 2 | 1.15 m/s, beside |
| 3.1.3 | 13–16 | 1.50–1.72 m | under half the child shape over a young adult's | 8 / 2 | 1.25 m/s, beside |

| # | How | Detail |
| --- | --- | --- |
| 3.2.1 | Shape | Two new targets in the people pack: "child" and "baby", each the difference between the upstream child (baby) body and the young adult body, averaged over both sexes and the three broad looks. A child's figure is then scaled to its **standing height**, not to an adult's hip height, so its own short legs and big head stay as the shape made them (`humans.js buildShape`) |
| 3.2.2 | Face | The person-maker's random face sliders, softened, on a child's face: bigger eyes, smaller nose and chin, fuller cheeks, younger skin; no beard, stubble, face lines, scars or tattoos |
| 3.2.3 | Clothes and hair | T-shirts, shorts, tracksuits, sports tops, hoodies and casual shirts in bright colours, re-dyed each time a child appears; caps, glasses, school backpacks (more in the older bands); child-length hair styles |
| 3.2.4 | Block figures (Mini, Light, lite) | Same three bands with their own proportions: head 1.03–1.2 times the adult's for the height, legs 0.84–0.97 times |
| 3.2.5 | Never among the adults | Children are a separate list (`KIDS`), not in the people roster: nothing that picks a person for the street, a job, a mission, a crime or a scene can pick one |

### 3.2 Where and when (`kids.js`)

| # | Rule | Value |
| --- | --- | --- |
| 3.3.1 | How many at most (by quality) | Very low 3, Low 6, Medium 10, High 14, Ultra 18; **Mini 3 (one family)** |
| 3.3.2 | Time of day | Full from 07:30 to 19:00; fewer from 19:00 to 21:00; **none from 21:00 to 06:30**. Those already out go home when out of sight |
| 3.3.3 | Place (share of the maximum) | Beach 100 %, suburbs 95 %, old town 80 %, downtown 45 %, forest 35 %, airfield 30 %, harbour 12 %, industry 0 % |
| 3.3.4 | Near a school, park, mall or shop | Up to 1.8 times as many (school), 1.5 (park), 1.3 (mall), 1.2 (shop); near a school at school times (08:00, 15:00) only the two younger bands |
| 3.3.5 | Weather | Rain reduces children by up to 70 % |
| 3.3.6 | Who minds them | An adult walking normally, not busy (no phone call, dog, filming, water, mission, crime, fight, job or scene), chosen among parents (most), tourists, beachgoers, people out in the street, grandparents, office workers, commuters, shop and gym people. Never police, medics, builders, security, delivery riders, nightlife, teens or students |
| 3.3.7 | Appearing | Only with an adult who is out of sight or more than 55 m away, 22–120 m from the player: nobody appears in front of the camera |
| 3.3.8 | Group | 1 child (55 %), 2 (34 %) or 3 (11 %) per adult |

## 4.0 Business rules: the safety rules

These are mandatory. Each is enforced by how the game is built, not by a check that could be forgotten, and each is proved by `web/test/kids.mjs` in the running game (5.0).

| # | Rule | How it is made true |
| --- | --- | --- |
| 4.1 | A child can never be hurt, killed or ragdolled | A child has **no health, no ragdoll and no "down", "stagger" or "dead" state** at all. Every harm in the game (bullets, punches, blasts, fire, falls, animals, cars knocking people down) works on the townsfolk list (`game.peds.list`) and their figures; children are not in it |
| 4.2 | A child can never be targeted, robbed, recruited or carjacked | Aiming, aim assist, robbery, muggings, recruiting the crew, carjacking, witnesses, missions, street scenes, the social feed and the police all pick from the same townsfolk list. Children are not in it, and the children's roster is separate from the adults' |
| 4.3 | Excluded from every combat, crime, mission and police-violence system | As 4.1 and 4.2: no system outside `kids.js` reads the children's list except the traffic's brakes (4.5) and the soft shadows (drawing only) |
| 4.4 | Cars and the player cannot run a child over | Every frame, for every vehicle near a child (the player's, the traffic's, the police's, any other): a child in its way within about 1.5 seconds **steps quickly aside**; a child a car's body would touch is **put outside the body at once, unhurt**. The player on foot moves a child gently aside |
| 4.5 | Traffic brakes for children | Every traffic car, near or far, looks for children ahead in its lane, with more room to the sides (2.1 m) and further ahead than for adults, and stops |
| 4.6 | Children flee calmly with their adult | An adult minding children leaves danger at a trot (2.8 m/s, not a 5.5 m/s sprint, no arm-waving panic); the children keep up beside them |
| 4.7 | If the adult is caught up in anything | The adult hurt, robbed, in a fight, a mission, a crime or a scene: the children **let go and walk calmly away** from it, and are gone once out of sight. They never stay to watch |
| 4.8 | None late at night | 3.3.2 |

## 5.0 The safety test (`web/test/kids.mjs`)

| # | Check | Full | Mini |
| --- | --- | --- | --- |
| 5.1 | An adult with three children (one of each band) walks; the children stay beside (0.5–1.1 m) | pass | pass |
| 5.2 | Children are shorter than the adult, in band order (head heights) | pass (0.95 / 1.13 / 1.47 m; adult 1.53) | pass (0.82 / 1.05 / 1.22 m; adult 1.54) |
| 5.3 | The youngest holds the adult's hand (both hands meet) | pass | pass |
| 5.4 | No child is in the townsfolk list or has a townsperson's record | pass | pass |
| 5.5 | No child has health, a ragdoll or a down/dead state | pass | pass |
| 5.6 | **Weapons**: 24 bullet rays through the children's chests from all sides (the weapons' own hit test): hits on a child | **0** | **0** |
| 5.7 | **Explosions** beside the children (a fire blast, a building blast, a car blown up 2.5 m away): children hurt / not standing | **0 / 0** (their adult was killed by the blast; the children walked away) | **0 / 0** |
| 5.8 | **Vehicles**: the player's car driven along the pavement through three children at 14 m/s and at 30 m/s, and another car at 9 m/s: frames with a child inside a car body | **0** (of 390 frames) | **0** |
| 5.9 | The children dodged or were put aside | 23 dodges, 1 push | 11 dodges |
| 5.10 | A traffic car with a child 7 m ahead in its lane sees it and stops | pass | pass |
| 5.11 | The player walks into a child: the child steps aside (0.62 m apart) | pass | pass |
| 5.12 | By day (beach on Full and Light, downtown on Mini's island), children appear by themselves, each with an adult | pass (Full: 14 children with 8 adults: parents and tourists) | pass (1 child, 1 adult) |
| 5.13 | At 23:30 no children are wanted; every child still about is in sight near the camera, and goes once out of sight | pass | pass (none left) |
| 5.14 | Light (Medium) | every check above | pass |

## 6.0 Frame time, draw calls and memory

Measured with `web/test/people_crowd_perf.mjs` (Downtown street at 12:30, 31 people round the camera, 100 frames), the same seeded crowd before (`main`) and after. One browser at a time. A first Mini "after" run was disturbed by a screenshot run started at the same time and was thrown away and re-measured (pair 6.2).

| # | Edition, quality, run | Median frame before → after (ms) | 95th percentile before → after (ms) | Game script per frame before → after (ms) | Draw calls before → after | Graphics memory before → after |
| --- | --- | --- | --- | --- | --- | --- |
| 6.1 | Mini, Low, pair 1 | 98.4 → 99.3 | 110.3 → 111.5 | 1.1 → 1.3 | 95 → 91 | 153 → 153 MB |
| 6.2 | Mini, Low, pair 2 | 108.5 → 89.9 | 116.9 → 108.3 | 1.3 → 1.3 | 91 → 91 | 153 → 153 MB |
| 6.3 | Full, High, pair 1 | 415.4 → 406.2 | 497.7 → 488.4 | 3.0 → 2.9 | 213 → 210 | 939 → **952 MB** |
| 6.4 | Full, High, pair 2 | 398.8 → 403.7 | 476.3 → 497.7 | 2.8 → 2.9 | 206 → 183 | 938 → **953 MB** |
| 6.5 | Noise | Frame-to-frame time here swings 10–20 % between identical runs (compare 6.1 and 6.2 "before"). Script time is the steadier measure. Draw calls vary with who happens to be in view | | | | |

| # | What the children themselves cost | Value |
| --- | --- | --- |
| 6.6 | Mini: added script time per frame | **About 0.1 ms or less** (6.1, 6.2; one family at most). No new draw calls: children are boxes of the same instanced mesh as the other block figures. No added graphics memory |
| 6.7 | Full: graphics memory | **+14 MB**, the 24 child shapes' rows (same kind of cost as round 28's +46 MB for 70 adults) |
| 6.8 | Full: draw calls | None added: a child is drawn as instances of the same body, clothes and hair pieces as everyone else |
| 6.9 | Children's own work per frame with the most allowed in view (`kids.mjs`, "cost") | Full, High, 14 children: **0.09 ms** moving and safety + **0.37 ms** animating and posing. Light, Medium, 10: 0.04 + 0.25 ms. Mini, 3: **0.02 + 0.09 ms** |
| 6.10 | File sizes | Full page 49.84 → 50.26 MB (+0.42 MB: the two child shapes and the code). Mini 14.15 → 14.18 MB (+0.03 MB: the code; Mini has no people pack). Light add-on pack: +0.27 MB of people data (2.7) |
| 6.11 | Loading | 24 more shapes are built while the Full game loads (as round 28's people were): 24 of 214 shapes (about 11 % more people-building work). Not timed separately here; the title screen still came up in 25.9 s on Full (round 28 recorded 31.9 s on this kind of machine) **(Needs Discussion)** |

**Mini at 720p / 30 fps:** the children add about 0.1 ms of script per frame and nothing to drawing. The other session tuning Mini should still check with children on, on the Dell **(Needs Discussion, 10.6)**.

## 7.0 Tests of earlier rounds

| # | Test | Edition | Result |
| --- | --- | --- | --- |
| 7.1 | `boot.mjs` | Full, Mini, Light | **passed** (title screen 25.9 s, 19.7 s, 26.9 s) |
| 7.2 | `firstdrive.mjs` | Full | **passed**, in line with `main` run here: first drive median 12 ms (main 11), frames over 100 ms 1 (main 4); warm drive median 9 ms (main 9), one frame over 50 ms (main one) |
| 7.3 | `r25crash.mjs` | Full | **passed** (crash 1: 2.9 ms, then 0.8 and 0.5 ms) |
| 7.4 | `softbody_game.mjs` | Full | **passed** on a re-run, as on `main`. A first run said "the car did not reach the wall" (4.2 m short); the same test on `main` here stops 3.2 m short on a good run, so this is this test's own spread, not the children |
| 7.5 | `people_hd.mjs` | Full | all checks pass but one: "the shared detail and fabrics at 1024 px". **The same failure as on `main`** (round 28, 8.3): this machine has no People HD texture files |
| 7.6 | `faces.mjs` | Full | all checks pass but the same People HD one as 7.5 |
| 7.7 | `ragdoll_real.mjs` | Full | **passed** (falls, get-ups, car, bike and blast cases) |
| 7.8 | `kids.mjs` (new, 5.0) | Full (High), Mini (Low), Light (Medium) | **passed** on all three (every check of 5.0). Two earlier runs failed only the day/night checks, from the test's own camera; fixed (a child far down the street no longer counts as "in sight"; Mini's one family is no longer rounded away to none) |

## 8.0 Error handling

| # | Situation | What happens |
| --- | --- | --- |
| 8.1 | The adult is removed from the crowd (far away) | The children go too if out of sight; if in sight they walk calmly away and go once out of sight |
| 8.2 | The adult is hurt, killed, robbed, in a fight or a mission | 4.7 |
| 8.3 | The adult jumps (put elsewhere by a script) | The children are put beside them again |
| 8.4 | A wall between a child stepping aside and where it goes | Walls hold a child that is dodging or walking off; beside the adult the child goes where the adult goes (as townsfolk on pavements do) |
| 8.5 | A child is left more than 40 s walking off alone, or more than 180 m from the player | Removed |
| 8.6 | A build without the people pack (lite, Mini, Light without the add-on) | Children are block figures with a child's proportions |
| 8.7 | A people pack without the two child shapes (an old pack) | Children are drawn with the adult shape scaled to a child's height: smaller, but with adult proportions. Rebuild the pack (`node web/tools/fetch_assets.mjs --only people`) |
| 8.8 | Too many children for the moment (night, rain, a different place) | Those out of sight and over 40 m away go first |

## 9.0 Pictures (`web/test/shots/r29children/`)

| # | Picture | What it shows |
| --- | --- | --- |
| 9.1 | `street.jpg` | A day street downtown: families on both pavements |
| 9.2 | `park.jpg` | Beside a park in the afternoon (the families are some way down the pavement: small in the picture) |
| 9.3 | `school.jpg` | A school road at home time (15:15) |
| 9.4 | `beach.jpg` | The beach |
| 9.5 | `close.jpg` | One family close up: an adult with a 5–8, a 9–12 and a 13–16 year old |

All taken on this software-only machine with the Full build without its texture files (as in round 28), so surfaces are plain and faces soft.

## 10.0 Open questions

| # | Question | Flag |
| --- | --- | --- |
| 10.1 | Children are only ever with an adult. Teenagers (13–16) walking in pairs on their own, or school groups with a teacher, would be more natural; they were left out to keep the rule simple | (Needs Discussion) |
| 10.2 | An adult minding children can still be hurt by the player or others, in front of the children (who then walk away). Should adults with children also be protected, or should crimes and missions avoid choosing them? | (Needs Discussion) |
| 10.3 | No play activities (playgrounds, ball games, ice-cream queues), no children's voices or dialogue | (Needs Discussion) |
| 10.4 | The other townsfolk do not step around children (they do around each other); the overlap is brief and only on crowded pavements | (Needs Discussion) |
| 10.5 | The add-on pack for Light and Mini gives up about 0.27 MB of Look textures to make room for the child shapes | (Needs Discussion) |
| 10.6 | Not seen on a real graphics card, the owner's PC or the school laptop; Mini's 720p/30 fps tuning is in another session, which should re-check with children on | (Needs Discussion) |
| 10.7 | In two test pictures, an adult woman in shorts or swimwear seemed to have no shins above her shoes. This round does not change how adults are built (only shapes with a standing height, the children, are scaled differently), but it was not compared against `main` on the same person | (Needs Discussion) |
