# Round 30: the drive-in garage and the engine designer (branch `sbs-r30-garage`)

Report for the owner. Plain language first; the technical detail is in the tables. Items that still need a decision are marked **(Needs Discussion)**.

## 1.0 Summary

| # | What you asked for | What is in the game now | Status |
|---|---|---|---|
| 1.1 | No customising outside a shop | Every customising screen opens only inside a garage hall. The kerb rings of every tuning garage and body shop (20 places on the main map) now only open a garage door. | Done |
| 1.2 | Open the door, drive in | A garage front with a roller door stands at each of those places. Drive up: the door rolls up (animated, rattle and motor sound). Drive in: the car rolls onto the bay, the door comes down behind it. Reverse out to leave. | Done |
| 1.3 | Lift, mechanics, underbody work | A two-post lift takes the car up 1.75 m for suspension, brakes, wheels and exhaust. Three mechanics (Rosa, Dev, Malik) walk to the car and work at it. | Done |
| 1.4 | Customise "to the wildest extent", real physics | Engine, forced induction, gearbox and every gear ratio, final drive, differential, driven wheels, springs, dampers, ride height, camber, toe, anti-roll bars, brakes, ABS, tyre compound, width and sidewall, wheel size and material, weight reduction, splitter, diffuser, canards, wing, exhaust, cooling, nitrous, ECU. Paint, finishes, wraps, liveries, kits, tint, lights, interior and plate are in the body shop screen, opened from inside the hall. Every part changes mass, power, grip, drag or downforce in the real car physics. | Done |
| 1.5 | Dyno and test drive | Rolling road with turning drums, live power and torque chart; a two-minute unpaid test drive on the street. | Done |
| 1.6 | Type a prompt, get an engine | An offline engine designer that reads requests like "10-rotor engine with 2 superchargers and 4 turbos" and builds the engine from physics, with plain-language trade-offs. | Done |
| 1.7 | Calculate top speed, acceleration, mpg | Top speed, 0-60 mph, 0-100 km/h, quarter mile, 60-0 braking, cornering grip, mpg town and highway, reliability, shown before and after every change. | Done |
| 1.8 | Tune it, alone or with a team | Auto-tuner for 5 goals; alone (free, 6 game hours) or with 1-3 mechanics (paid, faster, better). | Done |
| 1.9 | 3D engine model | Generated from the design: block or rotor housings, heads, plenum, turbos, superchargers, piping, intercooler, manifolds, belt drive. On an engine stand and in the car's bay with the bonnet up. | Done |
| 1.10 | Save and share | Designs saved by name, fitted to any car, shared as a short code (about 50 characters). | Done |
| 1.11 | Online language-model mode (owner addition) | A pluggable client that talks to ONE endpoint of a small proxy server the owner would host (the key stays on the server). Off by default: no endpoint set, no network calls. If off, offline, slower than 5 s or a bad answer: the offline answer stands, no error shown. The model only proposes a design; the game computes every number. Proxy script in `server/engine-designer/` (not deployed). Section 8.6. | Built, off |
| 1.12 | Preloaded requests (owner addition) | 10,000 pre-answered prompts (varied wording, typos, slang, vague and extreme requests) made at build time with the game's own parser and physics; fuzzy matching on any computer; the 1,000-prompt core is in every edition (Mini too). Section 8.5. | Done (pack delivery: 11.8) |

## 2.0 Purpose

| # | Item |
|---|---|
| 2.1 | Make the garage a place you drive into, not a menu on the street. |
| 2.2 | Let a player describe any engine in words and get a believable result, with honest numbers and trade-offs. |
| 2.3 | Keep one source of truth for the car's numbers: the same physics drives the car, fills the screens and is checked by the tests. |

## 3.0 Scope

| # | In scope | Out of scope |
|---|---|---|
| 3.1 | Drive-in garage at all tuning garages and body shops (20 places) | New garage buildings in the city's own building system (the garage front is a separate object; section 10.0) |
| 3.2 | Engine designer, performance model, auto-tuner, share codes, preloaded requests, online-designer client and proxy script | Hosting the proxy, any API key, turning online mode on |
| 3.3 | Lite, Full, Light and Mini editions | New engine sound recordings (the existing synthesised engine voices are reused; two voices added) |
| 3.4 | Saves, stored cars in property garages | Multiplayer sharing (codes are copied by hand) |

## 4.0 Assumptions

| # | Assumption |
|---|---|
| 4.1 | "Customising" means changing the car itself (parts, paint, looks). Choosing a factory colour when you buy a new car at a dealer or from the phone is ordering a car, not customising it, and is left as it was. **(Needs Discussion)** |
| 4.2 | The garage hall is a separate place (like the shooting range): you see the door in the street, then the hall. This avoids cutting holes in the city's buildings. |
| 4.3 | When a designed engine is fitted, the factory speed limiter is removed, so top speed is set by drag and gearing. It can be turned back on (ECU tab). |
| 4.4 | A designed engine replaces the old "Stage 1-3 engine, turbo, supercharger" upgrades for that car. Brakes, tyres, suspension and armour stages still add on top. |
| 4.5 | Prices are game prices chosen to feel fair against the existing shops, not real prices. |

## 5.0 Constraints

| # | Constraint | How it was met |
|---|---|---|
| 5.1 | Works offline, no network | The designer is a word reader plus an engineering model on the player's computer. The play-through test fails on any network request: none were made. |
| 5.2 | No new packages, security unchanged | No packages added. No `eval`; the page's security rules are untouched. Styles are added the same way other shops add theirs. |
| 5.3 | Mini must not get slower | Nothing is built until a player first enters a garage. The hall is one mesh with one simple unlit material; engine models use the cheaper detail level on Mini. The street door is 3 small meshes per garage. |
| 5.4 | Uses the existing car physics | The car's own physics reads the new numbers (both the simple and the soft-body model). The quick performance model on the screens is checked against the real physics in a test (section 9.2). |

## 6.0 How it plays

| Step | What happens | Picture |
|---|---|---|
| 6.1 | Drive near a tuning garage or body shop: the roller door rolls up | `web/test/shots/r30garage/01-garage-door-open.jpg` |
| 6.2 | Drive through the door: the car rolls into the hall (hold W) | `02-rolling-in.jpg` |
| 6.3 | The car stops on the bay, the door comes down, the screen opens | `03-on-the-bay-door-down.jpg` |
| 6.4 | Type an engine, press Design: it appears on the engine stand | `04-engine-designer-on-the-stand.jpg` |
| 6.5 | The same engine sits in the car with the bonnet up | `05-engine-in-the-bay-bonnet-up.jpg` |
| 6.6 | The team tunes it (or the laptop alone) | `06-team-tuning.jpg`, `07-tuned-before-after.jpg` |
| 6.7 | Suspension, brakes, wheels: the car goes up on the lift | `08-on-the-lift-suspension.jpg` |
| 6.8 | Gearbox, drive, aero, weight | `09-gearbox-and-drive.jpg` |
| 6.9 | Dyno run with live chart | `10-dyno-running.jpg`, `11-dyno-chart.jpg` |
| 6.10 | Buy, then reverse out of the door: back on the street | `12-back-on-the-street.jpg` |

## 7.0 Customising paths: audit (part A.1)

| # | Path before this round | Where | Now |
|---|---|---|---|
| 7.1 | Tuning garage: press E in the kerb ring, customise on the street | `game/activities.js`, `game/garage.js` | The ring only opens the door. The old screen (paint, rims, stages, repairs, showroom, your cars) is the **Service desk** inside the hall. |
| 7.2 | Body shop: press E in the kerb ring with a car | `game/bodyshop.js` | The ring only opens the door. The body shop screen is **Paint, body and looks** inside the hall. On foot the gun bench is unchanged (guns, not cars). |
| 7.3 | Body shop's Performance and Wheels tabs | `game/hdact/customs.js` | Part of the body shop screen, so inside only. |
| 7.4 | Dealer: choose the paint of a car you buy | `game/dealer.js` | Unchanged (factory order). **(Needs Discussion)** |
| 7.5 | Phone: home delivery of a car with a paint choice | `game/phone/homes.js` | Unchanged (factory order). **(Needs Discussion)** |
| 7.6 | Crew heist getaway car prepared by script | `game/crew4/index.js` | Unchanged: a mission prepares the car, the player does not. |
| 7.7 | Property garages: store and swap cars | `game/property.js` | No customising there; a stored car now keeps its garage build. |

## 8.0 The engine designer (part B)

### 8.1 What it understands

| Kind of words | Examples it reads |
|---|---|
| 8.1.1 Layouts | inline / straight / I6, V8, W16, flat / boxer / H4, rotary / Wankel / "3 rotor", radial, single cylinder, electric (single, dual, quad motor), hybrid |
| 8.1.2 Size | "6.2", "6.2 litre", "5000 cc", "427 ci" |
| 8.1.3 Induction | "twin-turbo", "biturbo", "4 turbos", "big turbo", "sequential", "supercharged", "2 superchargers", Roots / twin-screw / centrifugal, "blower", "compound", "naturally aspirated", "no intercooler", "1.5 bar", "20 psi" |
| 8.1.4 Fuel | petrol, race fuel, E85 / ethanol, diesel, methanol / alcohol |
| 8.1.5 Targets | "600 hp", "450 kW", "800 Nm", "600 lb-ft", "redline 9000", "9k rpm" |
| 8.1.6 Extras | nitrous ("100 shot"), air-cooled, pushrod, iron / billet block, "high revving", "torquey", "economical", "drift", "top speed" |
| 8.1.7 Vague | "make it fast", an empty box: a sensible engine for the car |

### 8.2 Business rules

| # | Rule |
|---|---|
| 8.2.1 | Anything asked is built if physically possible; otherwise the closest thing is built and a note says why (for example 50 rotors becomes 12; 20 turbos becomes 8). |
| 8.2.2 | Limits: 24 cylinders, 12 rotors, 8 turbos, 4 superchargers, 6 motors, 30 litres, 4.5 bar, 20,000 rpm, 2.6 litres per cylinder. |
| 8.2.3 | A power target is met by boost first (turbos are added if none were named and it needs them), then turbo size, then displacement (only if no size was named). |
| 8.2.4 | A diesel gets turbos unless "naturally aspirated" is said. A rotary cannot run on diesel: it is built for petrol. A flat or V engine gets an even number of cylinders. |
| 8.2.5 | Boost above 1.4 bar on pump petrol gives a knock warning; the engine computes the knock and pulls timing. |
| 8.2.6 | Reliability (5-100) falls with power per litre, revs past the safe limit, boost, knock, exhaust heat, part count, rotor count and heat load; the team's dyno calibration and better cooling raise it. |
| 8.2.7 | An engine longer than the engine bay sticks out through a cut bonnet: 5 % more drag. |

### 8.3 The engineering model, in plain words

| Step | What is worked out |
|---|---|
| 8.3.1 | Air the engine breathes at each speed: size x revs x how well it breathes (the cams move where it breathes best). A rotary breathes twice as often as a piston engine of the same size. |
| 8.3.2 | Boost: turbos spin up once the exhaust flow is big enough (small turbos early, big ones late, "lag" in seconds); superchargers are belt-driven (Roots and screw from idle, centrifugal rising with revs) and cost power to drive; compressors heat the air, the intercooler cools it; too-small compressors run out of air at high revs. |
| 8.3.3 | Torque from fuel energy x efficiency, less friction (the standard "mean effective pressure" method). |
| 8.3.4 | Knock: the fuel's octane against what boost, heat and timing demand. |
| 8.3.5 | Fuel use per kWh (BSFC), heat to the radiator, exhaust temperature, engine mass, size, sound type. |
| 8.3.6 | Whole car: the same sums as the car's physics: gearing, traction, weight shift, drag, downforce, rolling resistance, shift times, rotating mass, then mpg from road load, friction and pumping. |

### 8.4 Checks against real engines

| Engine | Real | Game | Difference |
|---|---|---|---|
| 8.4.1 6.2 litre V8 (Chevrolet LT2) power | 495 hp | 472 hp | -5 % |
| 8.4.2 Same, torque | 637 Nm | 654 Nm | +3 % |
| 8.4.3 Same, mass | about 210 kg | 204 kg | -3 % |
| 8.4.4 Same, best fuel use | 230-250 g/kWh (typical) | 237 g/kWh | in range |
| 8.4.5 Stock Corvette mpg | EPA 15 town / 27 highway | 17 / 26 | close |
| 8.4.6 Stock Civic mpg | EPA 31 / 38 | 32 / 39 | close |

### 8.5 Preloaded requests (offline library)

| # | Item | Result |
|---|---|---|
| 8.5.1 | How they are made | `node web/tools/enginelib.mjs build`: templates of layouts, sizes, induction, fuel, power, extras and vague requests, said in many ways (filler words, word orders, slang such as "snails", "blower", "ponies", "oil burner"), with typos (swapped, dropped, doubled, wrong-key letters) and shouting; each clean request is designed by the game's own parser and physics and given a plain-language explanation. No online calls. |
| 8.5.2 | At run time | Typos and slang are put right against the library's vocabulary; a request the parser cannot read alone (vague) takes the closest entry; a close match (score 0.85 or more) is taken as what was meant, with the player's own words and numbers put first so they win. |
| 8.5.3 | Size | 462 KB per 10,000 prompts (gzip). 10,000 = 0.46 MB; 100,000 = 4.2 MB. The core set in every edition: 1,000 prompts, 308 KB of script (Mini grew from 14.30 to 14.61 MB). |
| 8.5.4 | Match quality (held-out set: 1,000-2,000 prompts made with another seed and twice the typos; "as meant" = same layout, cylinders, fuel, turbos, superchargers, size within 10 %) | Parser alone 47 %; with the 1,000 core 72-73 %; with 10,000: 78 %; with 100,000: 78 % |
| 8.5.5 | Lookup time (this computer) | 1,000: 0.4 ms average; 10,000: 1.1 ms average, 6 ms worst; 100,000: 10 ms average, 88 ms worst |
| 8.5.6 | Decision | 10,000 is the full library: 100,000 did not read prompts any better and was ten times slower. |
| 8.5.7 | Where the full library goes | Written to `web/dist/SBS-Engine-Library.sbsengines` (gzip). Putting it inside the Content or HD pack needs a change to the pack format owned by the packs' rounds: **(Needs Discussion)** (11.8). The game can take it in through `workshop.setLibrary(data)`. |

### 8.6 Online designer (off until the owner sets it up)

| # | Rule |
|---|---|
| 8.6.1 | Settings `engineDesignerOnline` (false) and `engineDesignerEndpoint` (empty): with these as shipped the game makes no network call (checked by the test). |
| 8.6.2 | When set: the offline answer appears at once; the prompt is also sent to the endpoint; an answer within 5 s that is a clean design replaces it, with its explanation. |
| 8.6.3 | The answer's shape is `server/engine-designer/schema.json`; it is cleaned twice (server and game); power, speed, mpg and reliability always come from the game's physics. |
| 8.6.4 | The proxy (`server/engine-designer/server.mjs`, Node built-ins only) holds the key in its environment, limits requests per address, gives up after 4.5 s. Not deployed. |
| 8.6.5 | The desktop app's security policy must allow that one host (`desktop/main.js`, connect-src), added when it is configured. |

## 9.0 Full worked example: "10-rotor engine with 2 superchargers and 4 turbos"

The game's default car (a Chevrolet Camaro SS class muscle car, 455 hp V8, 1,700 kg).

### 9.1 The design

| Item | Value |
|---|---|
| Understood | 10-rotor; 4 medium turbos; 2 Roots superchargers |
| Name | 6.5 L quad-turbo 2-supercharger 10-rotor |
| Displacement | 6.54 L (10 x 654 cc, as Mazda counts rotors; it breathes like a 13 L piston engine) |
| Boost | 1.4 bar (compound: superchargers at low revs, turbos take over; full boost from 2,206 rpm, lag about 0.5 s) |
| Power | 1,823 hp (1,360 kW) at 6,910 rpm |
| Torque | 2,095 Nm at 5,603 rpm |
| Rev limit | 9,000 rpm |
| Engine mass | 510 kg (the factory V8: 201 kg) |
| Size | 1.46 x 0.51 x 0.46 m (the bay is 0.96 m long: it sticks out) |
| Best fuel use | 318 g/kWh |
| Heat to the cooling at full power | about 1,590 kW |
| Reliability | 17 / 100 |
| Share code | `SBS1-4.a.i6.0.4.1.2.0.3w.0.1e.3m.2g.0.0.0.0.2.0-o3` |

Trade-offs the designer reports (shown on the screen):

| # | Trade-off |
|---|---|
| 9.1.1 | It weighs 510 kg: the car carries that over its front and turns in more slowly (front weight share 0.53 -> 0.59). |
| 9.1.2 | It is 1.46 m long: the bonnet is cut and it sticks out (5 % more drag). |
| 9.1.3 | It knocks at full boost on pump petrol: timing is pulled back. |
| 9.1.4 | 4 turbos = 4 sets of oil and water lines to leak; turbos with superchargers need careful bypass valves. |
| 9.1.5 | A 10-rotor eccentric shaft twists along its length; apex seals wear quickly. |
| 9.1.6 | It needs the race radiator. |

### 9.2 The car before and after (numbers from the game's own model)

| Measure | Stock car | 10-rotor fitted | Tuned alone, goal acceleration (60 tries) | Tuned by a team of 3, goal acceleration (192 tries) |
|---|---|---|---|---|
| Power | 455 hp | 1,823 hp | 996 hp | 1,028 hp |
| Weight | 1,700 kg | 2,009 kg | 1,989 kg | 1,987 kg |
| 0-60 mph | 4.23 s | 4.39 s | 4.35 s | 4.35 s |
| 0-100 km/h | 4.43 s | 4.56 s | 4.53 s | 4.52 s |
| Quarter mile | 12.37 s | 11.81 s | 11.74 s | 11.69 s |
| Top speed | 266 km/h | 482 km/h | 392 km/h | 395 km/h |
| 60-0 mph | 104 ft | 104 ft | 104 ft | 104 ft |
| MPG town / highway | 17 / 24 | 7 / 13 | 8 / 13 | 8 / 16 |
| Reliability | 100 | 17 | 41 | 55 |
| Settings found | | boost 1.4 bar | boost 0.4 bar, rev limit 7,700, final drive 2.06 | boost 0.4 bar, richer mixture, rev limit 7,700, final drive 1.60, wider gear spread |

What this shows, in plain words:

| # | Finding |
|---|---|
| 9.2.1 | On rear tyres alone the car cannot use 1,800 hp: it spins its wheels, and the extra 300 kg makes it slower off the line than stock. The tuner finds this: for acceleration it turns the boost down to about 1,000 hp, which is just as quick and four times as reliable. |
| 9.2.2 | Top speed is where the power shows: 482 km/h untuned. |
| 9.2.3 | The team does better than the laptop: same speed, higher reliability (55 against 41), better highway mpg, in 1 game hour instead of 6. |
| 9.2.4 | With all-wheel drive, a 7-speed dual-clutch, semi-slicks, a GT wing and a splitter, the same engine gives 0-100 km/h in 1.96 s, quarter mile 8.5 s at 280 km/h, 446 km/h top speed, 1.28 g cornering. |
| 9.2.5 | Economy tuning cannot save this engine (9 mpg combined): a 13-litre-equivalent rotary has too much internal friction. The tuner says so with its numbers rather than pretending. |

### 9.3 Other prompts (from the test)

| Prompt | Result | hp | Nm | kg | Reliability |
|---|---|---|---|---|---|
| twin-turbo 6.2 V8 | 6.2 L twin-turbo V8 | 777 | 1,070 | 269 | 89 |
| inline-6 diesel 600 hp | 6.3 L twin-turbo inline-6 diesel (displacement raised to reach 600 hp) | 601 | 1,201 | 315 | 88 |
| electric quad motor | 4 x 330 kW, held to 1,200 kW by the 120 kWh battery | 1,609 | 2,106 | 1,019 | 66 |
| V16 with nitrous | 8 L V16 + 100 hp nitrous | 689 (789 with nitrous) | 835 | 277 | 93 |
| W16 quad turbo 1500 hp | 9.6 L quad-turbo W16 | 1,502 | 1,894 | 428 | 60 |
| 50 rotor 20 turbos 9 superchargers | 12-rotor, 8 turbos, 4 superchargers (limits) | 2,440 | 2,511 | 731 | 5 |

## 10.0 Error handling

| # | Situation | What the game does |
|---|---|---|
| 10.1 | Prompt not understood | A balanced engine for the car, and a hint with examples. |
| 10.2 | Impossible request | Closest buildable engine, with a note for each limit hit. |
| 10.3 | Mistyped share code | Refused ("That code is not right") thanks to a 2-letter check; nothing changes. |
| 10.4 | Bad or old save data | Builds and designs are cleaned: unknown parts dropped, numbers clamped. Saves without a build load as before. |
| 10.5 | Not enough money | Buy and team tuning are refused with a message; nothing is charged. |
| 10.6 | Leaving without buying | The car goes back exactly as it came in. |
| 10.7 | Test drive runs out, car lost or player gets out | The car goes back to its bought build. |
| 10.8 | Car is a soft body when it enters | It is switched to the simple model for the hall and becomes soft again outside, rebuilt with its new numbers. |
| 10.9 | Wanted level 3 or more | The door stays shut. |

## 11.0 Open questions

| # | Question |
|---|---|
| 11.1 | **(Needs Discussion)** Online designer: hosting the proxy (where, who runs it, HTTPS), the cost per prompt and a monthly budget, school networks that block it (the offline designer stays the main path), a privacy notice and opt-in (young players), and the settings screen to switch it on (there is none yet; only the settings values). |
| 11.2 | **(Needs Discussion)** Dealer and phone delivery paint choice (7.4, 7.5): keep as "factory order", or move to the garage? |
| 11.3 | **(Needs Discussion)** The garage front stands about 5 m back from the kerb; where a building stands closer, the front is partly inside its wall. A proper doorway in the city's buildings would be a bigger job. |
| 11.4 | **(Needs Discussion)** The body shop still has its own look-only ride height and wheel size; the garage's ride height and wheel size change the physics. Merge them? |
| 11.5 | **(Needs Discussion)** Prices of engines and parts, and the team's cost ($2,400-$4,200), are first guesses. |
| 11.6 | **(Needs Discussion)** Reliability is shown but an engine does not yet break down when driven hard at low reliability. |
| 11.8 | **(Needs Discussion)** The full 10,000-prompt library in the Content / HD pack: the pack format (`assets/lookpack_format.js`) only allows city and people files; adding an "engines" entry is a small change for the packs' owners. |
| 11.9 | A bug already on `main` was fixed: "Continue" from a save failed (`SPECS is not defined` in `game.js`); `reload.mjs` caught it. |
| 11.7 | **(Needs Discussion)** The physics branch (`sbs-r30-physics`) was not on `main` when this round finished; when it lands, the performance test (9.2 checks) will show whether the quick model still matches. |

## 12.0 Tests

| Test | Result |
|---|---|
| `enginebuilder.test.mjs` (new, node): 18 prompts, 6.2 V8 vs real, mpg falls with power, quick model vs real physics (9 cars and builds, top speed within 6 %, 0-100 within 25 %), gearing and wing effects, tuner alone and with team, share codes, messy prompts through the library, online designer off / on / bad answer / timeout | (see 12.1) |
| `web/tools/enginelib.mjs eval` (new): library size, held-out match quality, lookup time | section 8.5 |
| `server/engine-designer/server.mjs --selftest` | passed |
| `garage.mjs` (new, browser play-through with pictures) | (see 12.1) |
| boot, firstdrive, r25crash, reload, realperf.test, carbody.test | (see 12.1) |

### 12.1 Results

| Test | Lite | Mini | Notes |
|---|---|---|---|
| 12.1.1 enginebuilder.test (node) | all checks passed | (same code) | |
| 12.1.2 garage.mjs play-through | all 13 checks passed (20 garages) | all 13 checks passed (8 garages) | no page errors, no network requests |
| 12.1.3 boot | passed | passed | |
| 12.1.4 firstdrive | passed (exit 0) | | |
| 12.1.5 r25crash | passed (exit 0) | | |
| 12.1.6 reload | passed after the `SPECS` fix (11.9) | | failed before the fix, as on `main` |
| 12.1.7 realperf.test | 121 of 125 cars within bounds | | same as before this round |
| 12.1.8 carbody.test | all checks pass | | |

## 13.0 Files

| File | What it is |
|---|---|
| `web/src/vehicles/enginedesign.js` | Prompt reader, engine physics, share codes |
| `web/src/vehicles/carbuild.js` | Parts, build -> car numbers, performance model, mpg, auto-tuner, prices |
| `web/src/vehicles/enginemesh.js` | 3D engine model generator |
| `web/src/game/workshop.js` | Garage fronts, door, hall, lift, team, dyno, test drive, screens |
| `web/src/vehicles/enginelib.js`, `web/src/data/enginelib_core.js`, `web/tools/enginelib.mjs` | Preloaded requests: matcher, core set, generator and evaluation |
| `web/src/vehicles/onlinedesigner.js`, `server/engine-designer/` | Online designer client (off) and the proxy script, schema, README |
| `web/src/vehicles/car.js`, `physics/softbody_*.js` | Read the build: torque curve, damping, anti-roll bars, wet and off-road tyres, engine sound |
| `web/src/audio/dsp.js`, `audio/vehicle.js`, `audio/audio.js` | Rotary and radial voices; cylinder count and exhaust loudness from the design; engine heard in the hall |
| `game/garage.js`, `bodyshop.js`, `activities.js`, `hdact/customs.js`, `property.js`, `game.js` | Kerb rings open the door; screens open from the hall; nitrous shot; stored cars keep builds |
