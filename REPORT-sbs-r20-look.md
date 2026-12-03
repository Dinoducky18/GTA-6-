# REPORT — SBS Round 20a, "Look" (branch `sbs-r20-look`)

| Item | Value |
| --- | --- |
| Piece | Make Full, Light and the desktop app look as close as possible to the owner's reference picture: warm golden-hour light, a big cloudy sky, warm distance haze, a detailed Florida-like roadside, dust and smoke, rich ground |
| Added during the round | Volumetric fog (light you can see in the air): sun shafts at dawn and dusk, lamps and headlights glowing in fog at night, low fog in low ground and over water. Ultra in full, High lighter, off below |
| Branch | `sbs-r20-look`, made from `main` (commit `2b0757c`) |
| Editions | Full and Light (and the desktop app, which runs Full's code). **Mini unchanged**: every new item is switched off there |
| Test machine | No graphics card: Chromium draws in software ("SwiftShader"), 4 processor threads, 15 GB memory |
| Overall status | **Done**, with the open points in section 10. Every new effect is a number in an existing shader: **no shader program is added, none is compiled in play** (measured: same program count before and after at every level) |

---

## 1.0 Purpose

| # | Goal (from the reference picture) | In plain words |
| --- | --- | --- |
| 1.1 | Golden-hour light | A low, warm, strong sun with long soft shadows; slightly hazy, sun-bleached highlights; warm lifted shadows; greens a little less "plastic" |
| 1.2 | Dramatic sky | Layered cumulus clouds with bright sunlit edges and grey undersides; the sun's glare shining through them |
| 1.3 | Aerial perspective | Distant things fade into warm haze; a long view down a flat road |
| 1.4 | Roadside detail | Wooden utility poles with sagging wires, palms, hedges, ranch fences, green highway signs, billboards, lorries parked by the road |
| 1.5 | Heavy effects | Brown dust behind vehicles on dirt and grass; thick dark smoke after explosions |
| 1.6 | Rich ground and vegetation | Palms and hedges near the road; greener-olive grading of lawns |
| 1.7 | Start and day cycle | A new game starts at golden hour; morning and evening both pass through a strong golden hour |
| 1.8 | Volumetric fog (added) | Light visible in the air at dawn/dusk, at night round lamps and headlights, low fog over water |

## 2.0 Scope

| # | Changed in this round | Left alone (other sessions) |
| --- | --- | --- |
| 2.1 | `render/grade.js` (final picture), `render/shafts.js` (light shafts → volumetric fog), `render/pipeline.js` (one condition) | Soft-body vehicle physics (`sbs-r20-drive`) |
| 2.2 | `world/sky.js` (sun, clouds, fog, clock pace), `world/pbr/post.js` (the frame's look numbers) | AI, traffic, parked-car code (`sbs-r20-ai`) |
| 2.3 | New `world/roadside.js` (placement), `world/props.js` (3 new shapes), `world/lots.js` (3 lines), `world/city.js` (2 lines) | Streaming, Electron main process |
| 2.4 | New `world/weather/dust.js`; one hook line each in `game/weather/wxgame.js` and `game/destructfx.js` (smoke) | Occlusion culling, dynamic resolution, frame graph (`sbs-r20-perf`); car models, people animation (`sbs-r20-models`) |
| 2.5 | `game/game.js`: 2 lines (new game's start hour, clock pace) | `core/settings.js`: **not touched** |
| 2.6 | New test `web/test/r20look.mjs` | Ambient occlusion: not changed, as the owner asked |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | Software-drawing times show *relative* cost on this machine, not a real graphics card. Single runs vary by about ±5–10 % (section 6.3 shows the spread) |
| 3.2 | "Light" and the desktop app use Full's code, so they get the same effects at the same levels. HD is treated like Ultra |
| 3.3 | Golden hour = the sun between about 1° and 20° above the horizon. With the game's 12-minute day that is about 06:00–07:15 and 16:45–18:15 |
| 3.4 | The CC0 texture pack was only partly downloaded on this machine (section 7.2): the lite and Full builds used the game's own painted textures, the Light build had 188 real texture files. The new features do not depend on the pack |

## 4.0 Constraints and how they were met

| # | Constraint | How it was met | Result |
| --- | --- | --- | --- |
| 4.1 | No frame-rate drop at Low and Medium | The costly per-pixel parts (aerial haze, cloud warp, second cloud layer, volumetric fog) run only at High and up. Low/Medium get the warm grade and fog tint (a few arithmetic steps) | Within run-to-run noise (6.2) |
| 4.2 | No shader compiled mid-play | Every new effect is a uniform (a number) in an existing program; the three new prop shapes use the existing prop material | Programs at start = programs at end, every level (7.1) |
| 4.3 | No per-frame allocations | All new code writes into objects made once (vectors, light lists, the particle pool) | Checked in code review |
| 4.4 | Draw calls at High: at most about +5 % | New props are instanced (one draw call per kind, however many there are); pole shadows only at High+; no sign shadow; one palm kind | High suburb 126 → 116 / 142 (noise ±13); downtown 229 → 208 (6.1) |
| 4.5 | Desktop app well under 300 MB | **No new texture or model file.** Poles, wires, signs are built from code; dust reuses the particle pool | Built game file ≈ same size (±0.05 MB) |

---

## 5.0 What changed

### 5.1 Light and colour (golden hour)

| # | Change | Plain words | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- | --- | --- |
| 5.1.1 | New game starts at **17:15** | The low warm sun of the reference from the first second (was 14:30) | ✓ | ✓ | ✓ | ✓ |
| 5.1.2 | Clock at **half pace through golden hour** | Morning and evening golden hours last about 1½ minutes of play each instead of 45 s | ✓ | ✓ | ✓ | ✓ |
| 5.1.3 | Stronger, warmer low sun | Sun brightness at golden hour raised by up to about 70 %, colour less washed towards white | ✓ | ✓ | ✓ | ✓ |
| 5.1.4 | Warm bounce light | Sunlit ground throws warm light into shadows | ✓ | ✓ | ✓ | ✓ |
| 5.1.5 | Warm look lasts the whole golden hour | The "sunset" colour look now holds up to about 20° sun height (was about 10°), slightly more contrast | ✓ | ✓ | ✓ | ✓ |
| 5.1.6 | Golden-hour grade | Greens toward olive, warm lifted shadows, sun-bleached brightest parts | 70 % | 85 % | 100 % | 100 % |
| 5.1.7 | Bloom | A touch more glow round bright things at golden hour | — | ✓ | ✓ | ✓ |
| 5.1.8 | Warm haze (fog colour) | The fog takes the sun's warmth at golden hour and is about 18 % thinner (longer view) | ✓ | ✓ | ✓ | ✓ |
| 5.1.9 | **Aerial perspective** | Distant buildings and trees fade into warm haze, brighter towards the sun; slight loss of colour with distance | — | — | ✓ | ✓ |

### 5.2 Sky

| # | Change | Plain words | Low / Medium | High / Ultra |
| --- | --- | --- | --- | --- |
| 5.2.1 | More fair-weather cumulus | Even "clear" weather now has scattered clouds; bigger cloud shapes | ✓ | ✓ |
| 5.2.2 | Sun-side lighting of clouds | Edges facing the sun bright, thick parts grey underneath (a second look at the cloud field towards the sun) | ✓ | ✓ |
| 5.2.3 | Silver lining and glare | Thin cloud edges glow round the sun; the sun's glare shines through thin cloud | ✓ | stronger |
| 5.2.4 | Grey-blue undersides | At golden hour cloud bottoms go grey-blue, not muddy orange | ✓ | ✓ |
| 5.2.5 | Billowy shapes (warp) | Cloud outlines become rounded billows | — | ✓ |
| 5.2.6 | Second, high cloud layer | Thin streaks high up behind the cumulus, lit warm by a low sun | — | ✓ |

### 5.3 Roadside (all original, built from simple shapes in code)

| # | Item | Where | How many draw calls |
| --- | --- | --- | --- |
| 5.3.1 | **Wooden utility poles** (tapered pole, cross-arm, insulators, cable arm) | One side of roads in suburbs, villages, towns, farms, woods, the Keys, industry; whole straight lines on the same side, in runs | 1 (+1 per shadow cascade, High and up) |
| 5.3.2 | **Sagging wires**: three conductors and one lower cable, each a curve that sags in the middle, from each pole to the next street's pole | Wherever two poles follow each other | 1 |
| 5.3.3 | **Green highway signs** on two posts (white border, white "text" bars, route shield, exit tab) | Highways outside the city, about 1 in 14 highway streets | 1 |
| 5.3.4 | More **billboards** | Highways through suburbs and country (about 1 in 17 streets), on the side away from the poles | existing billboard kind |
| 5.3.5 | **Lorries parked on the shoulder** (semi, tanker, flatbed) | Highways outside the city, about 1 in 30 streets | existing parked-car system |
| 5.3.6 | **Pale ranch fences** | Country roads, far side from the poles | existing box field (Full's fence drawing turns them into rails) |
| 5.3.7 | **Palms at the verge** (1–3 per street side, about a third of sides) and **hedges** | Suburban and Keys streets | existing palm and box fields |

Placement uses its own fixed numbers per street, so everything else on a street stays exactly where it was, and a place always looks the same.

### 5.4 Effects

| # | Item | Plain words | Cost |
| --- | --- | --- | --- |
| 5.4.1 | **Dust trails** | Cars, bikes and lorries on dirt tracks, grass, sand or fields throw big brown billowing clouds and a few heavy grains; more with speed, less when the ground is wet; traffic on dirt tracks too | No new draw call or shader (the weather's existing particle pool). Amount follows the pool's size per level: Low about ⅓ of Ultra |
| 5.4.2 | **Thicker explosion smoke** | After the fireball a column of dark brown-black smoke rises and spreads for 5–9 seconds | Same pooled smoke, no new draw call |

### 5.5 Volumetric fog (added by the owner during the round)

Built **into the existing light-shafts pass** (a quarter-size ray march through the sun's shadow map), not as a second system. Its random start point changes every frame and the existing temporal anti-aliasing averages it (the "temporal reprojection").

| # | Part | Plain words | Medium / Low / Mini | High | Ultra |
| --- | --- | --- | --- | --- | --- |
| 5.5.1 | Sun shafts in haze | Existing (round 19), now coloured inside the pass | Medium: round-19 shafts only | ✓ | ✓ |
| 5.5.2 | Height fog | Fog lying low (from sea level up, thinning with height): over water and in low ground, thickest at night, early morning and in mist/fog; lit by the sun through the shadow map | off | 60 % | ✓ |
| 5.5.3 | Light in the air | The player's headlights, the nearest street lamps and traffic headlights glow in the air at night, more in mist, fog and rain | off | 2 lights | 5 lights |
| 5.5.4 | Fog hides what is behind it | The fog now also dims the scene behind it, not only adds light | off | ✓ | ✓ |
| 5.5.5 | Longer reach | The walk reaches 110 m (High) / 150 m (Ultra) instead of 70–120 m | — | ✓ | ✓ |

---

### 5.6 Follow-ups after the first hand-in (the parent session's list)

| # | Item | What was done | Cost |
| --- | --- | --- | --- |
| 5.6.1 | Glossy dirt at golden hour | Farm tracks: a new "dusty" amount in the shared lighting (`render/pbr.glsl.js` `nhDust`) makes the surface rough and takes away the mirror-like sheen at grazing angles (less as the ground gets wet). Natural ground (earth, gravel, sand, desert, dry grass, turf, forest floor): roughness raised to at least 0.95 when dry, in both the full and the plain ground shader | A few arithmetic steps; no new program |
| 5.6.2 | Wires left hanging by a knocked-down pole | Each pole knows the wire span it starts and the one that ends at it (also across regions). Knocking it down hides both; when it stands again (the debris clean-up) they come back; when the region is built again everything is fresh | No draw call; a list of 1–2 per pole |
| 5.6.3 | Dirt shoulders | Country roads and highways outside the city: a worn band of earth and gravel a few metres wide on each side, painted once at load into the ground maps (`world/pbr/terrain.js`), and the outer edge of the tar dusty and broken with dark tyre streaks (`world/pbr/roadmat.js`) | Painted once at load; a few arithmetic steps on country-road tar; no texture |
| 5.6.4 | Full with the real texture pack | The pack finished downloading; Full was built with it (109.7 MB file, 345 asset files) and tested (7.1.12–7.1.14) | — |

## 6.0 Cost (software drawing, `web/test/r15gpu.mjs --only base`, 640 × 360, 17:24, lite build)

### 6.1 Downtown avenue (`--view -60,6,640,2.2,-0.05`) — few new props here

| Level | Before: ms / draw calls | After: ms / draw calls | Programs |
| --- | --- | --- | --- |
| Low | 74 / 142 | 72 / 144 | 133 → 133 |
| Medium | 153 / 172 | 151 / 183 | 152 → 152 |
| High | 227 / 229 | 244 / 208 | 154 → 154 |

### 6.2 Suburban road with poles, wires and palms (`--view -3379,4.4,-133,-1.51,-0.035`) — the worst case

| Level | Before: ms (runs) | After: ms (final build, runs) | Before: draw calls | After: draw calls | Programs |
| --- | --- | --- | --- | --- | --- |
| Low | 50 | 50, 51, 55 | 70 | 74 | 133 → 133 |
| Medium | 103, 108, 98 (mean 103) | 104, 107, 107 (mean 106) | 99, 111, 111 | 101, 113, 113 | 152 → 152 |
| High | 173 | 185 (earlier build: 176) | 126 | 116 (earlier build: 142) | 154 → 154 |

### 6.3 Reading the numbers

| # | Finding |
| --- | --- |
| 6.3.1 | **Low and Medium: no measurable frame-time change.** The after times sit inside the before runs' own spread (Medium before: 98–108 ms; after: 104–107 ms). (An early build was about 6 % slower at Medium; the aerial haze and cloud warp were then moved to High+, which fixed it) |
| 6.3.2 | **Draw calls**: the same view gives different counts run to run (Medium "before" gave 99 and 111) because streaming and culling settle differently. Averaged, Medium is about +2 calls, Low +4, High within noise. The new kinds add at most: poles 1 (+ cascades at High+), wires 1, signs 1 |
| 6.3.3 | **Ultra, golden-hour pictures (960 × 540)**: suburb 168 → 180, highway 160 → 156, dirt track 116 → 121, night 162 → 161 draw calls |
| 6.3.4 | Triangles: poles and wires add about 10–30 k triangles in a busy suburban view (wires are 160 triangles a span) |
| 6.3.5 | Volumetric fog cost at High and Ultra: section 6.4 |

### 6.4 Volumetric fog pass (`web/test/r19probe.mjs`, mist, suburban road)

Night (21:30) in mist, so all of it runs: sun-less height fog, 2 lights at High, the lamps and headlights in range at Ultra. "Frame shorter by" is how much quicker the frame got with the pass switched off (`r15gpu.mjs --only passes`, 640 × 360). Single readings swing by ±15 ms on this machine (other passes read negative in the same run).

| Level | Whole frame | Volumetric pass off: frame shorter by | Share | Issue time on the processor (`r19probe.mjs`) |
| --- | --- | --- | --- | --- |
| High | 133 ms | 1.8 ms | about 1 % | 0.06–0.08 ms |
| Ultra | 231 ms | 24.3 ms | about 10 % | 0.06–0.09 ms |

By pixel count on a real graphics card the pass is a quarter-size screen pass with 12 (High) or 16 (Ultra) steps and up to 2 / 5 lights per step: expected well under one full-screen pass at High, about one full-screen pass at Ultra. (Needs Discussion: confirm on the owner's graphics card.) At Medium the round-19 shafts are unchanged (8 steps, day only); Low and Mini do not run the pass.

---

## 7.0 Tests

### 7.1 Results

Command for each: `NH_HTML=<file> timeout 2400 node web/test/<test>.mjs`. One browser at a time.

| # | Test | Build | Exit | Result |
| --- | --- | --- | --- | --- |
| 7.1.1 | `boot.mjs` | lite (`--lite`) | 0 | passed: title screen in 22.3 s |
| 7.1.2 | `boot.mjs` | Full | 0 | passed: title screen in 23.7 s |
| 7.1.3 | `boot.mjs` | Light | 0 | passed: title screen in 31.1 s |
| 7.1.4 | `boot.mjs` | Mini | 0 | passed: title screen in 12.9 s |
| 7.1.5 | `r20look.mjs` (new) High: suburb, highway, dirt, dust | lite | 0 | passed; poles, wires, signs and dust present; programs 154 → 154 |
| 7.1.6 | `r20look.mjs` Ultra: suburb, highway, dirt, dust, night, dawn | lite | 0 | passed; programs 154 → 154; new game starts at 17.27 h |
| 7.1.7 | `r20look.mjs` Ultra: suburb, highway, dirt, night (before pictures) | lite, old build | 0 | passed (the old build: programs 154 → 154) |
| 7.1.8 | `r20look.mjs` High: suburb, dirt, dust | Light (with 188 real texture files) | 0 | passed; programs 163 → 163; ranch fences draw as rails (`light_high_dirt.jpg`) |
| 7.1.9 | `r15gpu.mjs --only base` Low, Medium, High; two views; before and after | lite | 0 (all) | section 6 |
| 7.1.10 | `r15gpu.mjs --only passes` High, Ultra at night | lite | 0, 0 | section 6.4 |
| 7.1.11 | `r19probe.mjs` High and Ultra, 17:18 and 21:30, mist | lite | 0 (all 4) | the volumetric pass runs by day and at night; 2 lights in the air at night |
| 7.1.12 | `boot.mjs` after the follow-ups | Full **with the texture pack**, Light, Mini, lite | 0, 0, 0, 0 | passed: 36.4 s, 30.6 s, 12.7 s, 23.8 s |
| 7.1.13 | `r20look.mjs` High: rural road, dirt track; knocked-down pole check | Light | 0 | passed; programs 163 → 163; the pole's wire span hidden and back |
| 7.1.14 | `r20look.mjs` Ultra: suburb, rural road, dirt, dust, night; knocked-down pole check | Full with the texture pack | 0 | passed; programs 176 → 176 (`full_ultra_*.jpg`) |

### 7.2 Notes on the tests

| # | Note |
| --- | --- |
| 7.2.1 | The CC0 texture pack (`web/tools/fetch_assets.mjs`) finished during the follow-ups: the first round of tests (7.1.1–7.1.11) used Full without it; 7.1.12–7.1.14 use Full with it |
| 7.2.2 | Ranch fences use the photographic fence drawing: in the painted-texture build they show as plain pale boards (`after_ultra_dirt.jpg`); in Light they are proper rails on posts (`light_high_dirt.jpg`) |

## 8.0 Pictures (`web/test/shots/r20/`, 960 × 540, device scale 1, Ultra, lite build)

| # | View | Before | After |
| --- | --- | --- | --- |
| 8.1 | Suburban road, 17:15, looking into the sun | `before_ultra_suburb.jpg` | `after_ultra_suburb.jpg` |
| 8.2 | Wide road through the suburb ("highway" row of the plan) | `before_ultra_highway.jpg` | `after_ultra_highway.jpg` |
| 8.3 | Farm dirt track | `before_ultra_dirt.jpg` | `after_ultra_dirt.jpg` |
| 8.4 | Dust behind a car on the dirt track | — | `after_ultra_dust.jpg` |
| 8.5 | Night in mist: lamps glowing in the air | `before_ultra_night.jpg` | `after_ultra_night.jpg` |
| 8.6 | Dawn, 06:06, mist | — | `after_ultra_dawn.jpg` |
| 8.7 | Light edition (real textures), High: suburb, dirt track, dust | — | `light_high_suburb.jpg`, `light_high_dirt.jpg`, `light_high_dust.jpg` |
| 8.8 | Light, High, after the follow-ups: matte dirt track; rural road with dirt shoulder | `light_high_dirt.jpg` (glossy) | `light2_high_dirt.jpg`, `light2_high_rural.jpg` |
| 8.9 | Full with the texture pack, Ultra: suburb, rural road (highway sign, hedge, poles), dirt, dust, night | — | `full_ultra_*.jpg` |

What changed in the pictures: the sky now has clouds with lit edges (before: an empty pale sky); the light is warmer with stronger contrast; poles with sagging wires line the road; palms at the verge; at night the lamps glow in the air and the clouds are visible.

## 9.0 Size

| # | Item | Before | After |
| --- | --- | --- | --- |
| 9.1 | New textures or models | — | **none** |
| 9.2 | Built game file (lite) | 19.47 MB | 19.43 MB (± noise of the build; code added is about 40 KB of source) |
| 9.3 | Desktop app with Full, Light, Mini | unchanged in asset size | well under 300 MB as before |

## 10.0 Open questions

| # | Question | Flag |
| --- | --- | --- |
| 10.1 | Real graphics-card cost of the volumetric fog and aerial perspective on the owner's PC (software timing only here) | (Needs Discussion) |
| 10.2 | ~~Wires left hanging by a knocked-down pole~~: fixed (5.6.2) | done |
| 10.3 | Wires cross a junction straight from pole to pole; where the lattice road bends a little, a wire can pass slightly off the next pole's cross-arm | (Needs Discussion) |
| 10.4 | ~~Dirt shoulders~~: added (5.6.3). The band follows the ground maps' resolution (about 6 m a pixel at High), so its edge is soft, not a crisp line | (Needs Discussion: a crisper edge would need a road-mesh strip) |
| 10.5 | Richer grass close up depends on the photographic pack (Full); in the painted-texture build lawns stay flat green apart from the grade | (Needs Discussion) |
| 10.6 | Whether the half-pace clock in golden hour should be a setting | (Needs Discussion) |
| 10.7 | ~~Full not tested with the texture pack~~: tested (7.1.12, 7.1.14) | done |
| 10.8 | ~~Glossy dirt track at golden hour~~: fixed (5.6.1) | done |
| 10.10 | The follow-up shader changes (5.6.1, 5.6.3) were not timed separately on the photographic build; they add a few arithmetic steps and no texture reads except one small noise read on country-road tar | (Needs Discussion) |
| 10.9 | Ultra suburb view: draw calls 168 → 180 (+7 %), a little over the 5 % aimed at for High; High itself is within noise | (Needs Discussion) |
