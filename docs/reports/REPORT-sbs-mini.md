# SBS - Sandbox Simulator — Mini Edition (for Chromebooks and 4 GB laptops)

Branch: `sbs-mini` · Build: `node web/build.mjs --mini` → `web/dist/SBS-SandboxSimulator-Mini.html` (**13.96 MB**)

---

## 1.0 Purpose

| # | Item | Detail |
|---|------|--------|
| 1.1 | Goal | A smaller edition of the game that runs on Chromebooks and on the Dell Latitude 3190 (Celeron / Pentium N-series, Intel UHD 600, 4 GB of memory). |
| 1.2 | Owner's four targets | (1) a map one tenth of the size, (2) half of the things to do removed, (3) 70 % of the missions and heists removed, (4) 100–500 MB of memory for the game tab, measured honestly. |
| 1.3 | Approach | One switch, `window.__NH_EDITION = 'mini'`, written by the build into the Mini file. Every cut is a gate that is checked when the game starts (`web/src/core/edition.js`). No game code was deleted: the Full, Light and lite editions run exactly as before. |

## 2.0 Scope

| # | In scope | Notes |
|---|----------|-------|
| 2.1 | New build option `--mini` | Writes `SBS-SandboxSimulator-Mini.html`, built like the lite file (no photo textures, no people pack), plus: no Miami map data, no baked car shading, all special characters in the code escaped (see 6.3). |
| 2.2 | Map cut to the island | See section 5.0. |
| 2.3 | Things to do cut by half | See section 7.0. |
| 2.4 | Missions and heists cut by 70 % | See section 8.0. |
| 2.5 | Forced very low settings | See section 6.0. |
| 2.6 | Memory measured and reduced | See section 9.0. |
| 2.7 | The device check suggests Mini | On a device that reports 4 GB of memory or less, or on a Chromebook (ChromeOS), the settings screen and title note now suggest the Mini file (from the Full and the Light editions). |
| 2.8 | Tests | New `web/test/mini.mjs`, `web/test/boot.mjs`, `web/test/mem_edition.mjs`; the existing `reload.mjs` and `stores.mjs` run on Mini. See section 10.0. |

| # | Out of scope | Reason |
|---|--------------|--------|
| 2.9 | A separate, smaller code base | The owner asked for gates, not deletions. The Mini file still carries all the code (it is most of its 14 MB); the parts that are switched off cost file size but not memory. |
| 2.10 | Testing on the real Chromebook / Latitude 3190 | Not available here. All numbers are from a cloud machine without a graphics chip (see 4.2). **(Needs Discussion)** — a test on the real device is the next step. |
| 2.11 | Building the Full and Light files | Not required. The Light file was built (it is the same as lite here, because the texture packs are not downloaded on this machine) for the memory comparison. |

## 3.0 Assumptions

| # | Assumption |
|---|------------|
| 3.1 | "One connected area of about 12 km²" may be the old island (Downtown, docks, beach, Old Quarter, Sunset Hills, Rustbelt, airfield, Pine Ridge). Its land is about **8–9 km²** (its sea ring makes the playable box about 4.6 km × 3.5 km ≈ 16 km²). It was chosen because it has a natural, clean edge (the sea all round) and holds the densest, most varied part of the game: downtown towers, the beach and pier, old town, docks, villas on the hills, industry and an airfield. **(Needs Discussion)** if the owner wants it nearer 12 km² of land: that would mean adding a piece of the mainland and a man-made edge. |
| 3.2 | "Things you can do" are counted as the game's systems of activities (races, jobs, venues, hobbies, collectibles...) — see the list in 7.0. Core systems (walking, driving, shops, police, phone basics, crime, garages) are always kept. |
| 3.3 | The finale: the last kept mission, **"Last Light"**, becomes the ending. It already was the ending of the original four-act story, with its three endings (Clean Break, Kingpins, Last Light). The later chapters (Acts 5 and 6, "The Meridian Job") need the bank heists of "The Four", which are removed, so they are removed too. **(Needs Discussion)** |
| 3.4 | The memory target is for the game tab (Chrome's renderer process). The graphics process is reported separately because on this test machine it is a software renderer (see 4.2). |

## 4.0 Constraints

| # | Constraint | How it was handled |
|---|------------|--------------------|
| 4.1 | Hard time box of about 5 hours, last work day | Gates rather than rewrites; measurement tools first so each cut could be checked against real numbers. |
| 4.2 | No graphics chip on the test machine | Chromium draws with **SwiftShader**, a software stand-in for the graphics chip. It runs in Chrome's separate "GPU process" and keeps its own copy of every texture and mesh, so that process is much bigger here than on a real Intel UHD 600, and frame rates here (about 1–2 frames a second) mean nothing. The game tab's own memory (the renderer process) is comparable to a real device. |
| 4.3 | One browser at a time | All measurements and tests were run one after another, never at the same time. |
| 4.4 | Full and Light must be unaffected | Every gate is `if (MINI)`; `MINI` is true only when the file says `mini`. The lite file was booted again after the changes (10.0). |
| 4.5 | No built files or caches committed | `web/dist/` and `web/tools/.cache` are not in the commits. |

## 5.0 The map (target 1: one tenth)

| # | Item | Full / Light | Mini |
|---|------|--------------|------|
| 5.1 | Land planned | three counties, the Everglades, the Florida Keys and the Miami quarter (about 120 km²; the planned box 13.6 km × 24.7 km) | the old island only (about 8–9 km² of land; the planned box 5.9 km × 4.7 km with its sea) |
| 5.2 | Height-map cells (memory) | 21.0 million | 1.75 million (**−92 %**) |
| 5.3 | Road pieces | many thousands | 2,479, all inside the island's bounds |
| 5.4 | Districts | 52 | 8 (the island's own) |
| 5.5 | Edge | — | the sea all round the island; a boat, aircraft or swimmer that goes past the edge of the sea ring is held there with the message "The edge of the map: the Mini edition is the island alone" (`web/src/game/miniedge.js`) |
| 5.6 | Not generated or loaded | — | mainland counties, Everglades, Florida Keys (and their bridges), Miami quarter (its map data is not even in the file) |
| 5.7 | Places outside the island | — | none: map spots (hospitals, police, gun shops, garages, boats...), activity sites and mission start points are all checked to lie inside the bounds |
| 5.8 | Missions that named off-island places | — | moved to the island's most similar district (for example Midtown → Downtown, Foundry Row → Rustbelt, the quarry → Rustbelt), so the kept missions all start and run on the island |

## 6.0 Forced settings (Mini only)

| # | Setting | Mini value |
|---|---------|-----------|
| 6.1 | Picture | Very low quality, resolution scale **0.6**, **no shadows**, draw distance **350 m**, **30 frames a second** cap, no automatic resolution, effects reduced, SSAO / bloom / FXAA / motion effects / lens drops off, simple reflections, simple crash detail, no soft-body cars |
| 6.2 | World | no grass or heavy foliage beyond Very low's own, simple water (Very low), traffic capped at **30 cars**, pedestrians at **20 people**, a dozen car models instead of about 150, no hurricanes or disasters |
| 6.3 | Memory-only changes | no worker threads (each copies code into memory), only the needed car bodies kept, rentals made only near the player, no per-shadow-cascade copies of instances, **one reverb** for every place instead of 12, no pre-rendered loops of every radio station for other cars, the game's code stored at one byte per character (91 symbols such as ✓ and → are written as escapes, which halves the browser's two copies of the 13 MB script) |
| 6.4 | Hand changes | The settings screen still works during a session, but Mini puts these values back each time it starts. **(Needs Discussion)**: lock the menu instead? |

## 7.0 Things to do (target 2: half removed)

### 7.1 Kept (15)

| # | Kept | Notes |
|---|------|-------|
| 7.1.1 | Walking, running, driving, flying, boats | core |
| 7.1.2 | Police, wanted level, heat | core |
| 7.1.3 | Crime: robbing shops, car theft, burglary, chop shops, fences | core of the game's play |
| 7.1.4 | Real stores (Walmart, Target, Publix, Best Buy...) | shops |
| 7.1.5 | Gun shop and shooting range | shops |
| 7.1.6 | Clothes, barbers, tattoos | shops |
| 7.1.7 | Garages and body shops (repairs, paint, upgrades) | shops |
| 7.1.8 | Car dealers | shops |
| 7.1.9 | Property (homes and businesses to buy) | |
| 7.1.10 | Street races, circuits, time trials, drag races | 6 island races plus the map's |
| 7.1.11 | Taxi shifts | |
| 7.1.12 | Stunt jumps | |
| 7.1.13 | Rental bikes, boats and aircraft | fewer bikes |
| 7.1.14 | Achievements and statistics | |
| 7.1.15 | Phone basics: Maps, Phone, Messages, Jobs, Weather, Cash App, Camera, Spotify (radio), Stats, Clock, Settings | 11 of 18 apps |

### 7.2 Removed (22)

| # | Removed | What it was |
|---|---------|-------------|
| 7.2.1 | Venues | bars, clubs, gyms, bowling, arcades, cinemas as rooms with their games |
| 7.2.2 | Animals | wildlife placed round the player |
| 7.2.3 | Hunting | hunting cabins and stands |
| 7.2.4 | Photo mode | free camera and phone app |
| 7.2.5 | Service jobs and street encounters | tow, paramedic and fire callouts, bus routes, refuse rounds, bounties, rampages, the encounters that start as you pass |
| 7.2.6 | Social | viral clips, the feed, fame, the news |
| 7.2.7 | Everglades | airboats, swamp buggy, gators, tours (not on the map) |
| 7.2.8 | Side life | surfing, parasailing, volleyball, lifeguard, food trucks, car washes, buskers, basketball, fishing, pizza / pool / valet jobs, off-road park, motocross, speedway, car meets, club doors |
| 7.2.9 | Street events and reputation | random events round the player |
| 7.2.10 | Skills | skills that grow with use |
| 7.2.11 | Slow-motion moments | |
| 7.2.12 | Crew calls | calling the crew in for crew heists |
| 7.2.13 | Disasters and hurricanes | |
| 7.2.14 | Postcards | 40 + county + map postcards |
| 7.2.15 | Hidden packages | one per square kilometre |
| 7.2.16 | County activities | the other counties' races, water races, depots, minigames |
| 7.2.17 | Florida Keys activities | |
| 7.2.18 | Map activities (33 of 39 kinds; kept: street race, circuit, time trial, drag strip, taxi rank, shooting range) | off-road and dirt-bike trails, boat races, air races, flight school, delivery depots, tow, paramedic, fire, rubbish, bus, bounties, rampages, eight kinds of encounter, car meets, gym, basketball, golf, tennis, bowling, arcade, bar, club, cinema, fishing, hunting stands |
| 7.2.19 | Other cars' radios | the pre-rendered station loops heard from other cars |
| 7.2.20 | Phone apps (7) | Uber, Uber Eats, Instagram, Photos, Zillow, Carvana, Find My |
| 7.2.21 | Walk-in bank interiors | used only by the removed crew jobs |
| 7.2.22 | Florida Keys bridges, Miami quarter, mainland places | not on the map |

15 kept, 22 removed: a little over half removed.

## 8.0 Missions and heists (target 3: 70 % removed)

### 8.1 Summary

| # | Group | Before | Kept | Removed |
|---|-------|--------|------|---------|
| 8.1.1 | Story missions, Acts 1–4 | 11 | 8 | 3 |
| 8.1.2 | Side missions | 18 | 5 | 13 |
| 8.1.3 | Odile's heists | 4 | 3 | 1 |
| 8.1.4 | Cyrus's crew heists | 7 | 0 | 7 |
| 8.1.5 | "The Four" bank heists | 4 | 0 | 4 |
| 8.1.6 | Acts 5–6 (chapters, prep jobs, final heist) | 10 | 0 | 10 |
| 8.1.7 | **Total** | **54** | **16 (30 %)** | **38 (70 %)** |

Heist set-up jobs come with their heist and are not counted separately (the three kept heists have 7 set-up jobs).

### 8.2 The Mini story (three acts)

| # | Act | Missions |
|---|-----|----------|
| 8.2.1 | Act 1, Strangers | Four Strangers (beginning) → Fare Game → Crane Shift → Long Shot → Lock, Stock and Ledger; side: Chop Order: Classics, Boardwalk Drop, Hot Property, Night Class, Return Fire |
| 8.2.2 | Act 2, Paper Trail | Rooftop Exit → Hard Shoulder (ends with the choice: the files to Hester or to Odile, moved here from the removed "Grain of Truth") |
| 8.2.3 | Act 3, Last Light | heists The Glasshouse Vault, Saltwater Sparkle, The Counting House (any two open the end) → **Last Light** (the ending; its three endings as before) |

### 8.3 Kept (16)

Four Strangers, Fare Game, Crane Shift, Long Shot, Lock, Stock and Ledger, Rooftop Exit, Hard Shoulder, Last Light, Chop Order: Classics, Boardwalk Drop, Hot Property, Night Class, Return Fire, The Glasshouse Vault, Saltwater Sparkle, The Counting House.


### 8.4 Removed (38)

| # | Group | Removed |
|---|-------|---------|
| 8.4.1 | Story | Greens Fees, Grain of Truth, The Covered Bridge |
| 8.4.2 | Side | Chop Order: Push to Start, Gulls' Run, Garden Party, The Lighthouse Parcel, Stormchaser, Mall Rats, Harvest Moon, Glades Cookout, Night Drop, Quarry Rules, Sawdust, Blackpine Pursuit, Route 27 Express |
| 8.4.3 | Odile's heists | The Route 40 Haul |
| 8.4.4 | Crew heists | The Halcyon Trust, Seaglass & Pearl, The Sirocco Back Office, The Ironside Run, Villa Brisa, The Kestrel Dawn, The Central Reserve |
| 8.4.5 | The Four | Corbel Savings, The Larkspur Transfer, Halvard & Crane, The Central Bank |
| 8.4.6 | Acts 5–6 | Chapters 1–5 (Marked Money, Low Tide, Glass Ceiling, Blood Money, The Last Board), Prep: Under the Avenue, Prep: Smoke and Mirrors, Prep: The Night Auditor, Prep: Wheels and Water, The Meridian Job |

## 9.0 Memory (target 4: 100–500 MB)

### 9.1 How it was measured

| # | Item | Detail |
|---|------|--------|
| 9.1.1 | Tool | `web/test/mem_edition.mjs`: opens the file in Chromium (1366 × 768 window), waits for the title screen, starts the game and lets the car drive itself round the streets for **2 minutes**, then reads the numbers. |
| 9.1.2 | Numbers read | (a) **Chrome's private memory footprint** per process — the figure Chrome's own Task Manager shows as "Memory footprint"; (b) resident memory (RSS) from Linux, which also counts Chrome's shared program files; (c) the JavaScript heap (CDP `Performance.getMetrics` and `performance.memory`). |
| 9.1.3 | Same machine, same way | Light edition at Low quality (the settings it would use on this machine) against Mini (its own forced settings). |

### 9.2 Results after 2 minutes of driving

| # | Measure | Light (Low) | **Mini** | Change |
|---|---------|-------------|----------|--------|
| 9.2.1 | **Game tab — Chrome's private footprint** (what Chrome's Task Manager shows) | 1,220 MB | **526 MB** | **−57 %** |
| 9.2.2 | Game tab — resident memory (RSS, includes Chrome's shared program files) | 1,355 MB | 675 MB | −50 % |
| 9.2.3 | Game tab — highest resident memory during the run | 1,644 MB | 771 MB | −53 % |
| 9.2.4 | JavaScript heap (CDP `JSHeapUsedSize`: objects only) | 95 MB | 52 MB | −45 % |
| 9.2.5 | JavaScript heap with typed arrays (`performance.memory`) | 758 MB | 297 MB | −61 % |
| 9.2.6 | GPU process, footprint (SwiftShader here, see 4.2) | 508 MB | 314 MB | −38 % |
| 9.2.7 | Graphics memory the game itself counts (its ledger) | 263 MB | 129 MB | −51 % |
| 9.2.8 | Whole browser, all processes (RSS) | 2,749 MB | 1,890 MB | −31 % |
| 9.2.9 | Time to the title screen (this machine) | 25.0 s | 12.8 s | −49 % |
| 9.2.10 | Cars / people in view at the end | 26 / 39 | 18 / 9 | |
| 9.2.11 | File size | 18.0 MB (no texture packs on this machine) | 13.96 MB | −22 % |

(An empty Chrome tab, `about:blank`, has a footprint of 16 MB on the same machine.)

### 9.3 Where the Mini tab's memory goes

| # | Part of the game tab (Chrome's own accounting) | Mini | Light | What it is |
|---|-----------------------------------------------|------|-------|-----------|
| 9.3.1 | Typed arrays (`partition_alloc/array_buffer`) | 227 MB | 698 MB | the shapes of buildings, roads, cars and people; the height map; sound samples |
| 9.3.2 | Blink buffers (`partition_alloc/buffer`) | 103 MB | 267 MB | mostly the sound engine's working memory (it was 38 MB with sound switched off) |
| 9.3.3 | Other native memory (`malloc`) | 201 MB | 366 MB | the sound engine (it was 147 MB with sound off), the graphics driver's client side, the page itself |
| 9.3.4 | WebGL (copies the browser keeps of mesh data) | 59 MB | 156 MB | |
| 9.3.5 | 2D canvases | 53 MB | 77 MB | the maps, the phone, the HUD, painted textures |
| 9.3.6 | JavaScript engine (V8) | 53 MB | 114 MB | objects and compiled code |
| 9.3.7 | The game's code as text | 13 MB | 33 MB | the 13 MB script (Light: twice as large because of the special characters, see 6.3) |

(The parts overlap a little in Chrome's accounting, so they do not add up exactly to the footprint.)

### 9.4 What brought it down (Mini, measured as each cut went in)

| # | Step | Game tab (renderer) |
|---|------|---------------------|
| 9.4.1 | Light edition, Low, before any change | 1,447 MB RSS · 1,220 MB footprint |
| 9.4.2 | Island-only map, systems and missions gated | about 980 MB RSS |
| 9.4.3 | A dozen car models instead of about 150 (each model's bodies are several MB of shapes, and parked cars asked for all of them at the start), no shadow copies | 903 MB RSS · 783 MB footprint |
| 9.4.4 | One reverb instead of 12 (Chrome expands each reverb into tens of MB) | about 670 MB footprint |
| 9.4.5 | No pre-rendered radio loops for other cars (each station was rendered with its own radio, band and reverbs) | about 500 MB footprint |

### 9.5 Honest summary

| # | Point | Detail |
|---|-------|--------|
| 9.5.1 | Target | 100–500 MB for the game tab. |
| 9.5.2 | Reached | **526 MB** (Chrome's own footprint) after 2 minutes of driving: just over the 500 MB ceiling, and less than half of the Light edition (1,220 MB). Measured by Linux's RSS, which also counts Chrome's shared program files, it is 675 MB. The figure moves by about ±30 MB from run to run (one 30-second run read 500 MB). |
| 9.5.3 | Why not 100 MB | The floor is set by what the game must hold to show a living city: an empty tab is 16 MB; the browser's 3D context and its copies of the meshes are about 60 MB; the 13 MB script and its compiled code about 65 MB; the island's shapes (buildings, roads, a dozen car models, people) about 200 MB; the sound engine about 130 MB. Getting to 100 MB would need a different game (no generated city), not settings. |
| 9.5.4 | The next cuts if 500 MB must be a hard ceiling | (1) a simpler sound engine for Mini (about −60 to −100 MB); (2) smaller painted map canvases (about −10 MB); (3) a Mini-only code bundle without the switched-off modules (about −20 to −40 MB). **(Needs Discussion)** |
| 9.5.5 | On the real device | The graphics process here (314 MB) is mostly SwiftShader's software copy of every texture and mesh; on an Intel UHD 600 that memory is the shared graphics memory the driver manages, and is usually much smaller. Please check with Chrome's Task Manager (Shift+Esc) on the Latitude 3190. **(Needs Discussion)** |

## 10.0 Tests

| # | Test | File tested | Exit code | Result |
|---|------|-------------|-----------|--------|
| 10.1 | `boot.mjs` (new): title screen reached, no page error | Mini | **0** | passed: title screen in 14.8 s, edition `mini`, quality Very low |
| 10.2 | `mini.mjs` (new): 34 checks — forced settings, map bounds, removed missions / heists / activities / systems / apps absent, kept ones start (first story mission, a heist set-up, the ending, a map street race, a taxi rank, an island race), the edge holds a vehicle, memory printed, no page errors | Mini | **0** | passed. Memory line: renderer (game tab) 732 MB RSS, JS heap 61 MB (CDP) / 296 MB (`performance.memory`), after starting missions and races and 30 s of driving |
| 10.3 | `reload.mjs`: save, reload three times, Continue, the money comes back | Mini | **0** | passed (2 rounds × 3 reloads) |
| 10.4 | `stores.mjs`: every store chain on the map, brand clothes shops, buying works | Mini | **0** | passed. (The first run failed one check, 1: the island had no Carhartt shop, because work-wear shops stand only in the countryside. Fixed for Mini only: the everyday clothes shops take Carhartt in turn.) |
| 10.5 | `mem_edition.mjs` (new): 2 minutes of driving, memory read | Mini | **0** | see 9.2 |
| 10.6 | `mem_edition.mjs` | Light | **0** | see 9.2 |
| 10.7 | `boot.mjs` — the other editions are unaffected | lite (the tests' build, rebuilt with all the changes) | **0** | passed: edition `lite`, title screen in 22.4 s |

How to run: `node web/build.mjs --mini`, then `NH_HTML=web/dist/SBS-SandboxSimulator-Mini.html timeout 2400 node web/test/<test>.mjs`.

## 11.0 What changed in the code

| # | File | Change (plain language) |
|---|------|-------------------------|
| 11.1 | `web/build.mjs` | `--mini` option: the Mini file, without the Miami map data and the baked car shading, special characters escaped |
| 11.2 | `web/src/core/edition.js` (new) | the one place that says what Mini keeps: bounds, missions, acts, district stand-ins, activity kinds, systems left out, phone apps, caps |
| 11.3 | `web/src/world/plan.js`, `world.js` | the planned land is the island and its sea; no Keys, mainland or Miami; no spots outside the bounds |
| 11.4 | `web/src/game/miniedge.js` (new) | holds the player at the edge of the sea |
| 11.5 | `web/src/game/game.js`, `weather/wxgame.js` | systems left out are not installed |
| 11.6 | `web/src/game/missions/missions.js`, `where.js` | only the kept missions and heists; the three-act campaign; off-island places moved to the island |
| 11.7 | `web/src/game/activities*.js`, `phone.js`, `fleet.js`, `data/clothing_brands.js` | activities, apps and rentals cut; a Carhartt shop on the island |
| 11.8 | `web/src/core/settings.js`, `autotune.js`, `threads.js` | forced very low settings, no workers, the "try Mini" suggestion |
| 11.9 | `web/src/ai/traffic.js`, `peds.js`, `vehicles/carprofiles.js`, `carbody.js`, `render/instcull.js`, `audio/spaces.js`, `audio/radio.js` | the memory cuts of 6.3 |
| 11.10 | `web/test/mini.mjs`, `boot.mjs`, `mem_edition.mjs` (new) | the tests and the memory measurement |

## 12.0 Open Questions

| # | Question | Flag |
|---|----------|------|
| 12.1 | Is the island (about 8–9 km² of land, 16 km² with its sea) close enough to "about 12 km²", or should a piece of the mainland be added with a man-made edge? | (Needs Discussion) |
| 12.2 | Is "Last Light" acceptable as the ending of Mini, with Acts 5–6 and "The Meridian Job" left out? | (Needs Discussion) |
| 12.3 | Should the settings menu be locked in Mini, or is resetting to very low at each start enough? | (Needs Discussion) |
| 12.4 | The real-device test: memory and frame rate on the Latitude 3190 and a Chromebook (Chrome's Task Manager, "Memory footprint" column). The cloud numbers include a software graphics process that a real device does not have. | (Needs Discussion) |
| 12.5 | The sound engine is still the biggest single cost after the graphics (see 9.3). Should Mini also offer "sound: simple" (fewer synthesised samples), or is the current sound worth its memory? | (Needs Discussion) |
| 12.6 | The Mini file still carries all the game's code (gated, not deleted), most of its 14 MB. A Mini-only bundle that leaves out the unused modules would shrink the file and save a few tens of MB more, at the cost of a second code path to maintain. | (Needs Discussion) |
| 12.7 | The Light edition now also suggests Mini on 4 GB machines and Chromebooks (before, Light suggested nothing). Is that wanted? | (Needs Discussion) |
