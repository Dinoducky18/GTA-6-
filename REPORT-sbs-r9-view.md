# SBS round 9, piece 1 of 3: view-aware visibility (branch `sbs-r9-view`)

The owner's request: *"Only load the map based on where the player is looking, unrender everything behind the player"*, with more detail and no loss of frame rate.

## 1.0 Purpose

| # | Goal | Plain-language meaning |
|---|---|---|
| 1.1 | Do not draw what the camera cannot see | Things behind the player, outside the edges of the screen, or hidden behind buildings should cost the graphics card nothing. |
| 1.2 | Build what is in front first | When the player moves or turns, the parts of the city in view are prepared before those behind. |
| 1.3 | Spend part of the saving on detail | Use the freed-up drawing budget to show more detail in front of the camera (High and Ultra). |
| 1.4 | No holes, no pop-in | A fast 180-degree turn must never show missing buildings or half-loaded areas. |

## 2.0 Scope

| # | Item | In scope | Result |
|---|---|---|---|
| 2.1 | Frustum culling audit (all 95 meshes marked "always draw", all big instanced pools) | Yes | Done: see 5.1. |
| 2.2 | Shadow maps: casters outside each shadow cascade, and far behind the camera, not drawn | Yes | Already done by the existing per-cascade culler (round 8); kept, and its memory reduced (5.1.4). |
| 2.3 | Per-instance culling for traffic, parked cars, people and props | Yes | Props, trees, buildings, roof boxes, swamp grass: per instance. Traffic and parked cars: per model set (5.1.3). People: not changed `(Needs Discussion)`, see 9.3. |
| 2.4 | Occlusion culling in built-up areas | Yes | New: `web/src/world/visibility.js` (5.2). |
| 2.5 | View-priority streaming | Yes | New logic in `web/src/world/stream.js` (5.3). |
| 2.6 | Spend part of the saving | Yes | Full detail one chunk (200 m) further in front on High and Ultra (5.4). |
| 2.7 | Level-of-detail looks and near detail | No | Other round-9 pieces (`sbs-r9-lod`, `sbs-r9-detail`). |

## 3.0 Assumptions

| # | Assumption |
|---|---|
| 3.1 | Draw calls, triangles and instances drawn, measured in the software renderer of this machine, carry over to a real graphics card (they do not depend on the speed of the machine). Frame times measured here do not. |
| 3.2 | Buildings are solid and opaque from the ground up (true for the city's building boxes: no see-through parts; an opened building is taken out of the box mesh and its interior drawn instead). |
| 3.3 | The camera never goes below the ground (true in play; tunnels would need a check, see 9.4). |
| 3.4 | A turn of the camera can happen within one frame; a move of the eye of more than a few metres between two frames happens only at high speed or on a jump (the occlusion picture is redrawn as soon as the eye has moved 3 m, so neither case shows holes). |

## 4.0 Constraints

| # | Constraint | How it was met |
|---|---|---|
| 4.1 | Never cost more on a real graphics card than before | Everything new removes work from the graphics card. The added detail (5.4) is limited to High and Ultra and to the area in front of the camera, and is paid for many times over by the saving (6.0). |
| 4.2 | Build budget per frame must not rise | The streaming budget is unchanged (2.5 ms a frame); only the order of the work changed. |
| 4.3 | No pop-in, no holes on a 180-degree turn in 0.2 s | Occlusion is computed for all directions at once (a panorama), so a turn needs no new work; things are only skipped when they are proven hidden. Tested with pictures (8.0). |
| 4.4 | Small, clearly marked changes in shared files | `render/instcull.js`, `world/pbr/post.js`, `game/everglades/index.js`: each change is in a block marked `[r9 view]`. |
| 4.5 | No graphics card here | All measurements are counts (6.1). |

## 5.0 What changed

### 5.1 Frustum culling that really works (item 1)

"Frustum culling" means: before drawing, check whether an object's bounding volume is inside the camera's view (the "frustum", a pyramid in front of the camera) and skip it if not. three.js does this per mesh. A mesh marked `frustumCulled = false` is drawn always, even when off screen.

#### 5.1.1 What was already in place (found during the audit)

| # | Mechanism | What it does | Status |
|---|---|---|---|
| 5.1.1.1 | The city's instanced "fields" (buildings, roof boxes, trees, street furniture, signs...) | One big mesh per kind, holding every copy within a radius of the camera; its bounds are a sphere round the camera, so three.js alone could never skip it. | Kept. |
| 5.1.1.2 | Per-pass instance culler (`render/instcull.js`, round 8) | For each field, copies only the instances inside the camera's view (widened by 7 degrees and 6 m) into a "view" mesh, and for each of the 3 shadow cascades only the instances inside that cascade's box seen from the sun, without those too small to show in it. | Kept; extended (5.1.2-5.1.4, 5.2). |
| 5.1.1.3 | Shadow cascades fitted to the view | Each cascade covers a slice of what the camera sees, so casters far behind the camera are outside every cascade and never drawn into a shadow map; casters just behind the camera that throw a shadow into the view are kept (as they must be). | Kept. Item 1's shadow requirement was already met. |
| 5.1.1.4 | Small instanced sets (cars of the traffic, parked cars, effects; one mesh per model and level of detail) | A set none of whose instances is in view is left out of the camera's pass; in a shadow pass, out if none is in that cascade. | Kept; occlusion added (5.2). |

#### 5.1.2 Audit of the 95 meshes marked "always draw"

| # | Group | Count | Decision |
|---|---|---|---|
| 5.1.2.1 | Instanced sets (cars, effects, venue props, rings, splashes...) | 49 | Already handled by the small-set rule of 5.1.1.4 when they hold up to 1,024 copies; now also hidden when behind buildings (5.2). Two big ones were not covered and are now culled per instance: the traffic lights' lamps (up to 1,400) and the far skyline's towers (several thousand). |
| 5.1.2.2 | The swamp's grass, far marsh and lily pads (up to about 45,000 copies) | 3 | Were drawn whole, behind the camera too. Now culled per instance by the camera's view and by occlusion. |
| 5.1.2.3 | Full-screen and camera-attached passes (sky, atmosphere, post-processing quads, reflection probe, sea surface, rain and snow round the camera) | about 20 | Must stay "always draw": they cover the whole screen or move with the camera. |
| 5.1.2.4 | Meshes whose shape is moved in the shader or rewritten every frame (people's pieces, hair, tornado, flood water, glass shards, debris, gun effects) | about 20 | Their stored bounds are wrong by design, so three.js cannot judge them; most are empty or tiny most of the time. People: see 9.3 `(Needs Discussion)`. |
| 5.1.2.5 | The roads' shared mesh (all chunks' roads in one mesh) | 1 | Drawn whole. Splitting it is a change to `roads.js`, outside this piece `(Needs Discussion)`, see 9.2. |
| 5.1.2.6 | One-off meshes (phone screen, news board, store and venue signs, interiors' single opened building) | about 2 + | Only exist while in use, near the player. Left as they are. |

#### 5.1.3 Traffic, parked cars, people and props

| # | Kind | Culling now |
|---|---|---|
| 5.1.3.1 | Street furniture, trees, buildings, roof boxes, signs, swamp plants | Per instance: camera view, each shadow cascade, and occlusion (5.2). |
| 5.1.3.2 | Traffic and parked cars | Per model set (most sets hold one or two cars): left out when no car of the set is in view or all are behind buildings. |
| 5.1.3.3 | Small single meshes (the parts of physical cars, small props) | Left out when under a few pixels (existing) or behind buildings (new). |
| 5.1.3.4 | People | Unchanged `(Needs Discussion)`, see 9.3. |

#### 5.1.4 Memory: shadow copies only for what casts shadows

The culler kept, for every field, four copies of its instance list (camera, 3 cascades). Fields that cast no shadow (far trees, signs, neon, swamp plants) no longer get the three cascade copies. For the far-tree rings alone on Ultra this is about 9 tree kinds x 13,000 slots x 3 cascades x 64 bytes, about 22 MB of memory less (on the processor side and in instance buffers on the graphics card), more than the swamp plants' new copies cost (about 6 MB).

### 5.2 Occlusion culling in built-up areas (item 2)

"Occlusion culling" means: skip what is hidden behind something else, here behind buildings.

| # | Step | Plain-language explanation |
|---|---|---|
| 5.2.1 | A small depth picture all round the eye | Before the camera's pass, the nearest big buildings (up to 320 of them, the biggest and nearest first, within 520 m) are drawn as plain boxes into a tiny "panorama": 512 columns of direction by 48 rows of height (about 0.7 by 2.9 degrees per cell). Each cell keeps how far away the nearest wall surely is. This is done on the processor ("CPU software depth buffer"); it costs well under 1 ms. |
| 5.2.2 | Test every thing against it | Every instance (in runs of 64 first), every car set and every small mesh is tested by its bounding sphere: if every cell it covers has a wall nearer than the sphere's nearest point, it is hidden and not drawn by the camera. |
| 5.2.3 | Why a panorama | Turning the camera does not change what a building hides from an eye that stays put. So the picture covers all directions and is redrawn only when the eye has moved 3 m (or the buildings on screen changed), never because the camera turned. A 180-degree turn in 0.2 s finds the answers ready: no holes, no extra work. The answers are kept per instance until the picture changes, so a turn costs no new tests either. |
| 5.2.4 | Why it can never hide something visible ("conservative") | The picture is valid for any eye position within 4 m of where it was drawn: every wall is drawn 4 m smaller on every side than it is, and every tested sphere is made 4 m bigger. A ray from the moved eye that meets a shrunk wall meets the real wall no further away. A cell counts as covered only if every direction through it meets the wall, and keeps the furthest distance of the wall in it. The picture is redrawn when the eye has moved 3 m, so the eye is always inside the 4 m allowance. |
| 5.2.5 | What counts as a wall | Only buildings the buildings' mesh actually had on screen at its last refresh: a chunk just added, a building opened for its interior, or a lowered or collapsed building are followed at once (an opened building stops being a wall in the same frame). If the buildings' mesh is ever full (some buildings not drawn), there are no walls at all. Buildings narrower than 12 m or lower than 12 m are not used. A building standing on the ground is treated as continuing down into the earth (nothing can be seen under a building's foot). |
| 5.2.6 | Shadows | Occlusion is used for the camera's pass only. Something hidden from the camera can still throw a visible shadow, so the shadow cascades keep their own (frustum) culling. |
| 5.2.7 | Proof by test | `web/test/occlusion.test.mjs` builds random cities, draws the picture, and checks every sphere it calls hidden with about 3 million rays from eye positions anywhere within 4 m: none was visible. It hides 62-91 % of random test spheres in dense blocks. |

### 5.3 View-priority streaming (item 3)

The land is built in chunks of 200 m. Before: full detail within 2 chunks of the camera, the silhouette level (plain building shapes) to 6 chunks, built nearest first, whatever the way the camera looked.

| # | Rule now | Why |
|---|---|---|
| 5.3.1 | The nearest ring (within 320 m) is always fully built | Physics, collisions, the traffic and the people round the player need it, whichever way the camera looks. |
| 5.3.2 | Work order: nearest ring first, then chunks in front of the camera (the view wedge plus 20 degrees each side), then chunks behind (at a lower priority) | What the player sees is ready first. |
| 5.3.3 | A chunk behind the camera beyond the nearest ring is not raised to full detail while it stays behind | It would not be seen. A chunk already at full detail keeps it to the usual radius (so a glance back finds it as it was). |
| 5.3.4 | Full detail beyond the usual radius (the extra front band, 5.4) drops back to the silhouette 6 s after the chunk was last in view | Frees memory; the delay avoids building the same chunk again on every look round. |
| 5.3.5 | The time spent building per frame is unchanged (2.5 ms) | Constraint 4.2. |

#### 5.3.6 Why "unrender everything behind the player" is done as "not drawn and not upgraded", not "unloaded"

| # | Fact | Consequence |
|---|---|---|
| 5.3.6.1 | The camera can turn 180 degrees in a fifth of a second (12 frames at 60 fps). | Anything unloaded behind the player would have to be back on screen within those 12 frames. |
| 5.3.6.2 | Building one chunk takes many frames: about 15 small steps of up to 2.5 ms each (cells, trees, silhouette, colliders, small boxes, street furniture...), and there are 10-20 chunks behind the player. | Rebuilding them after a turn would take seconds: the player would see empty land and buildings appearing ("holes" and "pop-in"). |
| 5.3.6.3 | Not drawing costs nothing: whatever is behind the camera is skipped by the culler every frame (5.1), and it is drawn again in the very frame it comes into view. | So "behind the player" now costs the graphics card nothing, without any risk of holes. What is behind is also not upgraded to more detail (5.3.3). |

### 5.4 Spending part of the saving (High and Ultra)

| # | Change | Gate | Cost |
|---|---|---|---|
| 5.4.1 | Full detail (small rooftop boxes and plant, signs, neon, shop signs, wind turbines...) reaches 700 m in front of the camera instead of 500 m | High and Ultra only (`fullFrontRadius` in `city.js`) | Only in front (behind it is neither built nor drawn); much of it is behind the first row of buildings and removed by occlusion. Numbers in 6.0. |

### 5.5 Files touched

| # | File | Change |
|---|---|---|
| 5.5.1 | `web/src/world/visibility.js` (new) | The occlusion picture (`Occlusion`) and the camera's view wedge for streaming (`viewWedge`, `inWedge`). |
| 5.5.2 | `web/src/world/stream.js` | View-priority streaming (5.3). |
| 5.5.3 | `web/src/world/city.js` | Creates the occlusion picture, passes the view wedge and the front radius to the streaming, `fullFrontRadius` for the full-detail fields. |
| 5.5.4 | `web/src/render/instcull.js` (shared) | Blocks marked `[r9 view]`: occlusion test in the camera's pass with answers kept per instance; cascade copies only for shadow casters. |
| 5.5.5 | `web/src/world/pbr/post.js` (shared) | Three lines marked `[r9 view]`: hands the occlusion picture to the culler; culls the traffic-light lamps and the skyline per instance. |
| 5.5.6 | `web/src/game/everglades/index.js` | One line marked `[r9 view]`: the swamp plants join the culler. |
| 5.5.7 | `web/test/view_cull.mjs`, `web/test/occlusion.test.mjs`, `web/test/lib/view_cull_table.mjs` (new) | Tests and the table of this report. |
| 5.5.8 | `web/src/world/farcull.js` | Not changed: its objects (landmarks, markers) are already culled by three.js per mesh and by distance; adding occlusion there would need its decisions re-made every time the picture is redrawn, for little gain `(Needs Discussion)`. |


## 6.0 Before/after measurements

TBD

## 7.0 Pictures

TBD

## 8.0 Tests

TBD

## 9.0 Open questions

TBD
