# SBS - Sandbox Simulator

SBS - Sandbox Simulator is an open-world driving and crime sandbox that runs in a
browser (it was called Neon Harbor - Browser Edition until this version; the city is
still Port Meridian). The whole game in **one file**: `web/dist/SBS-SandboxSimulator.html` (about 26 MB). Download it,
double-click it, and it opens in the browser. Nothing is installed and nothing is
downloaded while you play: the photographic textures, the 3D props and the trees are
inside the file (CC0 assets from Poly Haven and ambientCG, listed below; the Miami quarter's
map from OpenStreetMap: **map data © OpenStreetMap contributors, ODbL**), and the land
(three counties, about 120 km², built round you as you go), the cars and the sound are
made by the page itself. There is also a
**lite build**, `web/dist/SBS-SandboxSimulator-lite.html` (2.5 MB), with no assets inside: it
paints its own textures and draws its own shapes, as the game did before. It works offline from `file://` in Chrome, Edge, Firefox and Safari 15+
(it needs WebGL 2; if a browser does not have it, the page says so and what to do).

Your settings and progress are kept in the browser (localStorage): an autosave and three
save slots, each of which can be exported to a file and imported again (see Saving). A
private window or blocked site data means nothing is remembered, and the game says so
when it tries to save.

## Playing

| Input | Driving | On foot |
| --- | --- | --- |
| W / S, Up / Down | accelerate / brake, hold S to reverse | walk |
| A / D, Left / Right | steer (a motorbike leans) | walk sideways |
| Space | handbrake | jump |
| Shift | | run |
| Mouse | look round (click the game first) | look round |
| F | get out (stop first): the door opens, you step out and shut it | get into the nearest vehicle: your own, a parked one, one in traffic (a crime unless it is yours), or a rental bike, boat or aircraft. You walk to the door, open it and sit down; an occupied car's driver is pulled out first. Walking away before the door is open calls it off |
| E | start what a marker offers (race, taxi shift, garage, body shop) | |
| Right mouse | | aim: over the shoulder, down the sights with the eyes camera, through a scope |
| Left mouse | | fire (unarmed: shove; in front of a door or a shop window: kick it) |
| R | back on the road | reload |
| Tab or Q (hold) | weapon wheel (not in aircraft) | weapon wheel: point the mouse at a class, let go to take its gun; scroll to step through the guns in the class |
| 1 to 9, 0, - | | weapon class: unarmed, pistols, revolvers, submachine guns, shotguns, assault rifles, battle rifles, machine guns, sniper rifles; 0 melee weapons (bat, knife, crowbar), - tools (petrol can, lighter, petrol bomb, spray can, lock picks); again: the next in the class |
| Mouse wheel, V | | next / previous gun; fire mode (automatic, burst, single) |
| F | get out (stop first) | get into the nearest vehicle: your own, a parked one, one in traffic (a crime unless it is yours), or a rental bike, boat or aircraft |
| E | start what a marker offers (race, taxi shift, garage, body shop) | indoors: use what is in front of you (sit down, sleep, open a fridge or a cupboard, switch the lights, buy at a counter, call the lift, look at a car in a showroom, a rack or the counter in the gun store); pick the lock of a locked door; hold E to crack a safe; use a body shop's gun bench; leave the shooting range; at a hunting cabin start a hunt or sell what was shot |
| G | | the second thing a prompt offers: kick a door in, demand a wallet, siphon petrol, leave |
| N | | throw: the explosive in hand, or else an M67 grenade from the pocket; hold to cook a grenade, let go to throw (see "Explosives and launchers") |
| I | the remote: every C-4 charge and sticky bomb goes off (from a car too) | the same; Shift+I sets off the next sticky bomb only |
| U | | hands up: give yourself up to the police |
| Z (hold) | character wheel: point the mouse at one of the four, let go to become them (on a job of "The Four": at once, where they stand; the AI takes the one left) | the same |
| ` (back-tick, hold) | | on a job of "The Four": the crew's orders menu: point the mouse at an order (or press 1 to 7) and let go (see "The Four") |
| middle mouse button (hold, while aiming) | | focus: the world slows to 40 % while the focus meter lasts (5 s, fills again in 15 s; see "Slow-motion moments") |
| any key but the steering keys | during a slow-motion moment: ends it early | the same |
| J | the criminal record (also in the pause menu) | the same |
| K | | say hello to another of your characters standing near (E does it too) |
| C | camera: chase / bonnet | over the shoulder / eyes |
| B | look back | |
| H, L | horn, lights | |
| , and . | radio station | |
| Esc or P, M | pause menu with the map of the three counties (M again closes it), the rain and storm cells on it and the weather forecast: click the map to set a waypoint, click the waypoint to clear it, wheel or + and - to zoom, drag to move it; Save game, Save slots | |
| X | clear the waypoint | give up what you are doing (a search, a lock, the wires); with nothing under way, clear the waypoint |
| N | minimap zoom (550 m, 1.2 km, 3.5 km across) | |
| F1 | frames per second, draw calls, triangles | |
| F3 | the frame-time graph: the last 240 frames, 1 % and 0.1 % lows, where the time went (round 20, ui/framegraph.js) | |
| T | the phone: out and away (see "The phone"). While it is out: arrows or W A S D move, Enter chooses, Backspace goes back, Esc puts it away | the same |
| [ / ] | an hour earlier / later (Y is still "later"; T was "earlier" until the phone took it) | |
| F2 | photo mode (also the phone's Photo Mode app): the game stops and the camera is free (see "Photo mode") | the same |

Flying: W / S throttle, Up / Down arrows nose down / up, A / D roll, Q / E rudder.
A gamepad works too (standard mapping): RT / LT accelerate and brake, left stick steers
and walks, right stick looks, A or RB handbrake and jump, Y in and out, X starts a marker,
B camera, Start pauses, Back map, the d-pad changes the radio, lights and reset (up, held: the phone). On foot
LT aims and RT fires, LB holds the weapon wheel and the right stick points at a class, the
d-pad's left and right change the gun, down reloads (held: the remote for C-4 and sticky bombs) and up changes the fire mode. In the
menus the d-pad or the left stick moves between buttons and settings, A chooses, B goes
back, LB and RB switch tabs; on the map the left stick moves a pointer, A sets or clears
the waypoint, LT and RT zoom. With a keyboard: arrows or Tab, Enter or Space, Esc.
Back held opens the character wheel (a tap is still the map), RB on foot is the second
thing on offer (G), and both sticks pressed together put the hands up. On a job of "The
Four", the right stick held in (R3, on foot) opens the crew's orders menu and the right
stick points.

<!-- ROUND 12 CONTROLLER AND LOGOS (sbs-r12-input) -->
**Round 12: the controller and logos on clothes.** Every pad button and every key can be
moved in Settings, Controller (a move is a swap, saved with the settings); the same tab
chooses the button icons (automatic from the pad's name, Xbox or PlayStation), vibration and
its strength, aim assist (off, light, standard: a pad only, only while aiming), look speed,
dead zone and inverted look. Prompts show key caps or the pad's buttons, whichever was used
last. New on the pad: B held gives up (X) and swims down, L3 in a car looks back, d-pad left
held is the grenade, d-pad right held the minimap zoom, X held is E held. The photo mode
reads `game.input.photo` (see the top of `core/input.js`). Clothes bought in the shops show
their brand's mark on the chest, a wordmark on the back, the mark on a cap or beanie, on
each shoe and a tab on jeans; townsfolk wear brands by their job (`game/clothlogos.js`: one
1024 x 1024 atlas, one draw call, faded out by 22 m). Tests: `web/test/gamepad.mjs`,
`web/test/logos.mjs`.
<!-- /ROUND 12 CONTROLLER AND LOGOS -->

## Multiplayer (round 30: `game/multiplayer.js`, `net/`)

Up to 8 players (a host and 7 friends) in one city, in any mix of Mini, Light, Full and the Windows app. Private and
invite-only: no lobbies, no strangers, no typed chat. The design is docs/reports/DESIGN-sbs-r30-multiplayer.md; how to
play together step by step is in docs/reports/REPORT-sbs-r30-multiplayer.md.

| Step | Host | Friend |
| --- | --- | --- |
| 1 | Esc, **Multiplayer**, nickname, **Host a session**, **Invite a player**, **Copy** the invite code and send it | |
| 2 | | Esc, **Multiplayer**, nickname, **Join a session**, paste it, **Make my answer code**, **Copy** it and send it back |
| 3 | Paste the answer code, **Connect** | |

| Key | In a session |
| --- | --- |
| F next to a friend's car | ride along as a passenger (F again: get out) |
| F4 | quick messages (1-8) and emotes (9 wave, 0 dance, - cheer) |
| H | horn (the others hear it) |

The game makes no network connection at all until Host or Join is pressed, and then only WebRTC to the other players
(the same network, or a direct route; "Internet connection help" on the Multiplayer screen adds two public STUN servers,
off unless switched on). The host's time of day and weather apply to everyone; traffic, people and the police are each
game's own. The optional signalling server for room codes (Phase 2, not used by the game) is in `server/`.

## What is in it

| Part | What there is |
| --- | --- |
| Title and menus | The SBS lock-up and a menu that slides in over a flight round Downtown, in the colours of a coast at sunset (pink, orange, gold, violet, teal, night blue); Continue, New game, Load game, Settings (in tabs), Controls; a pause menu that blurs and dims the world, with the map, Save game and the save slots; a loading screen with progress and tips; every screen works with the mouse, the keyboard and a gamepad (see The interface) |
| HUD | A compass strip with waypoint and objective ticks; money that counts up, wanted stars that pulse when gained, notifications that slide in and stack (money, wanted level, missions, saving, routes); the next turn and the distance to go; a round minimap with the heading, the route, health and armour bars, the street and the area; speedometer with rev arc, gear and damage; weapon panel; objective panel; subtitles; a saving mark. It scales with the window from 1280 x 720 to 4K |
| Waypoints | Click the big map to set a waypoint; a route along the roads on both maps, the distance, turn by turn directions, a beam at the destination, chevrons on the road ahead; activities set their own (see Waypoints and directions) |
| Saving | Autosave at an interval you choose and at safe moments, three save slots with summaries, export to a file and import; every storage failure is shown (see Saving) |
| Settings | Quality (low, medium, high, ultra), resolution scale, automatic resolution (keeps about 45 fps), shadows, draw distance, traffic density, people density, sound, music and voices volume, mouse sensitivity and inversion, weather (by itself, or one of fourteen kinds held), season, disasters (off, rare, often, and buttons that start one), length of a day, km/h or mph. Changing the quality in play applies at once to shadows and their map size, draw distances, resolution, cars, people and rain; texture detail, edge smoothing and the number of trees and street furniture built need a restart, which the settings offer as one button (the game is saved first and continues afterwards). On the first start the game works out what it is running on, measures a few seconds of real frames and chooses all of these itself; "Detect my device" does it again, and a setting changed by hand is left alone from then on (see Automatic settings). Effects (full, or reduced: half the rain and hardly any camera shake) |
| Settings | Quality (low, medium, high, ultra; it also sets the texture tier, see below), resolution scale, automatic resolution (keeps the frame rate chosen), frame rate (Automatic: the highest even rate the device holds; 60, 45, 30; Unlimited), shadows, draw distance, traffic density, people density, sound, music and voices volume, mouse sensitivity and inversion, weather, length of a day, km/h or mph. Changing the quality in play applies at once to shadows and their map size, draw distances, resolution, cars, people and rain; texture detail, edge smoothing and the number of trees and street furniture built need a restart, which the settings offer as one button (the game is saved first and continues afterwards). On the first start, a browser that draws without a graphics card (SwiftShader, llvmpipe, Microsoft Basic Render Driver) starts at Low with automatic resolution |
| The land | About 120 km² in three counties of about 40 km² each, generated from a seed (same seed, same land) and built round the player as they go (see "The map: three counties"). Meridian County is the city of Port Meridian: on its peninsula Downtown Core with towers and the 236 m Meridian Tower and its turning sign, Harborside docks with container yards and gantry cranes, the Boardwalk with beach, pier, big wheel and roller coaster, the Old Quarter's brick terraces and clock tower (it keeps the game's time), Sunset Hills villas with pools and the hillside sign, Rustbelt factories, tank farms and the twin smokestacks, the Airfield with runway, hangars, terminal, control tower and a drive-in screen, Pine Ridge forest and mountains with a fire lookout and a lake, a central park with a fountain; north of the ridge Midtown, Uptown, Northgate, College Park, Foundry Row and Ironworks; round the old island a coastal city: Coral Beach's Art Deco hotels and boardwalk, the canals and villas of Palm Isles, Bayfront's glass towers, the Seaport's cranes, Meridian International airport and Founders Park with the stadium (see "The whole map filled"). Brightwater County is suburbs: houses with gardens and drives on curving streets and cul-de-sacs, schools, strip malls, petrol stations, a village, a golf course. Cedar Fork County is country: fields, farms with barns and silos, a small town, forest and hills, a river and a lake, a quarry, a sawmill, farm tracks and long highways |
| Streets | Avenues, streets and lanes in the city, highways, residential streets, country roads and farm tracks outside it, lane markings, junctions, zebra crossings and stop lines, working traffic lights, pavements with kerbs, street lamps with light pools at night, trees, benches, bins, hydrants, bus stops, mailboxes, phone boxes, billboards, parked cars at the kerbs, on drives and in car parks |
| Buildings | About 4,700 buildings drawn as one instanced mesh. Walls of photographed brick (four kinds), plaster, stucco, concrete, cladding, corrugated metal and timber, weathered and stained; windows always fit the walls and are set back into them, with stone lintels and sills, frames and glazing bars; glass mirrors the sky and has a room behind it (floor, ceiling, walls, blinds) that is lit in the evening; shop fronts on busy streets (fascia, awning, door, shelves behind the glass) with signs lettered with names from `data/config/brands.txt`; roller doors on sheds, sliding doors on hangars; flat roofs of roofing felt with plant on them, tiled and slated gables; hotel names on the roofs; water tanks and antennae. The lite build paints its facades on canvas |
| Inside the buildings | Every building can be walked into. A building the player comes near is taken out of the instanced mesh and drawn with a real door (walk into it and it swings open), real window openings with glass where the facade paints its windows, floors at the facade's storeys, a stair core that leads to every storey and, where the roof is flat, out onto it, and a lift in buildings of five storeys or more (E, choose a floor). The storeys round the player are furnished by rule from the building's record (size, storeys, style, shop fronts, a seed), never from where it stands: flats and houses (living room, kitchen, bedrooms, bathroom), offices (open-plan desks, meeting rooms, a manager's room, a kitchenette), shops and petrol station shops (shelves, a counter with a till, a back room with a safe), restaurants, bars and night clubs with neon, banks with a strongroom, hotels (a lobby with a desk, rooms upstairs), clinics and the hospital, the police stations with cells, warehouses, factories, hangars, barns, parking garages. People are in them: shop keepers, office workers, residents, guests. Things to do, each with something to show for it: sit, sleep in your own home or a rented hotel room (morning comes, health is restored), open fridges, cupboards and wardrobes, switch the lights, watch television go on and off, buy food and drink for health, empty a till, crack a safe, pick or kick in a locked door. From inside, the street is seen through the windows. When the player has gone, all of it is taken away again and the box comes back (see "Buildings") |
| Car dealers | Showrooms to walk round, of three kinds, stocked from the vehicle catalogue by its tier and style: everyday cars (Meridian Motors: the Economy models and the cheaper classics), premium and sports cars (Prestige Auto Gallery: Luxury and Supercar models and the dearer classics), trucks, vans, pickups and motorbikes (Harbor Trucks & Bikes); car icons on the maps, lettering over the door. Walk up to a car: its maker, model year, tier and security level (what it has against theft), power, torque, weight, 0-100 and top speed, twelve colours, a seat behind the wheel (the view from the driver's eye of `car.model.points`, once the full body is on the floor), a two-minute test drive, and buying it. A car that is bought is the player's (saved), stands at the kerb outside, and every car the player owns can be fetched at any tuning garage; the sales desk orders any model of the dealer's range and buys cars back at 55 % |
| Destruction | Every building can be damaged and brought down: bullets break panes and chip walls, a car goes through a shop front (and the shelves behind it), a hard crash knocks a section out of a wall, blasts take out wall sections, floors and roofs, fire spreads from floor cell to floor cell and upwards, breaks the glass, blackens the walls and brings timber buildings down. Sections with nothing left under them fall; a storey that has lost most of its walls brings down everything above it; a ground floor that has lost them leaves a heap of rubble that can be walked and driven over. Lumps of wall, splinters of glass, dust, smoke and flames come from fixed pools. Hand grenades (N), fuel pumps beside the tuning garages, gas bottles in workshops and the tanks of the tank farms explode. The buildings the player wrecked stay wrecked in the saved game |
| Materials | 37 photographed texture sets (colour, normal map, roughness and occlusion), chosen by the kind of surface and the kind of place, never by district name: asphalt (new and old, mixed so that no street repeats, with tar patches and worn paint), pavement slabs, pavers, brick paving and cobbles by zone, lawn, dry grass, forest floor, sand, gravel, dirt, desert ground and rock on the terrain, bark on trunks, rust on tanks and containers. Rain darkens them, makes them shine and fills puddles |
| Props and plants | Street lamps, park lamps, traffic lights, bus shelters, phone boxes, bollards, cones, barriers, post boxes, hydrants, bins, benches, billboards, windsocks and runway lights made in Blender, and trees with real limbs and leaf clumps on them, pictures of themselves far away (see "Street props and nature made in Blender"); 46 models with three levels of detail each, instanced: hydrants, bins, benches, street lamps, planters, cafe tables, utility boxes, barriers, barrels, crates, tyres, rubbish bags, generators, air-conditioning units on roofs, cars under covers, boulders, stumps, logs, shrubs, ferns, quiver trees, buoys; tree crowns from photographed leaves and bark on the trunks; grass tufts on every lawn; manhole covers, road damage, fallen leaves and tags on walls as decals. All placed by rule (zone class from the buildings around, surface type of a lot, what grows nearby) |
| Light | Reflections from the sky probe with a photographed sky's clouds in it, ACES tone mapping, soft shadows; by quality: bloom, ambient occlusion from the depth buffer, a colour grade |
| Sky and weather | Day and night (12 minutes a day by default), sun and moon on their paths, stars, drifting clouds, fog, reflections of the sky, shadows fitted round the camera. The weather is simulated (see Weather and disasters): temperature, humidity, pressure, wind, cloud, rain, snow and visibility that change over the hours and from place to place, with fronts, showers and storm cells that cross the map; clear, hazy heat, partly cloudy, overcast, drizzle, rain, thunderstorm, fog, mist, strong wind, hail, snow, sleet, dust storm; puddles, wet and icy grip, snow that settles and melts, spray, wind on vehicles, umbrellas and coats, a forecast and a weather radio; or one kind held by a setting |
| Disasters | Tornado, hurricane, earthquake, flood, wildfire, blizzard: rare, each announced by a warning, each with a beginning, a peak and an aftermath with closed roads and emergency vehicles, each dangerous; a setting for how often (off, rare, often) and buttons to start one. The hurricane is a whole event (`game/disasters/storms.js`, `hurricane_prep.js`, `hurricane_fx.js`, test `test/hurricane.mjs`): a named storm forecast a game day and more ahead (phone alerts, the cone of its track on the pause map, landfall time and place), people boarding up, shops' water selling out, evacuation jams on the highways and the Overseas Highway, queues at petrol stations; landfall with a storm surge that floods the low streets of Miami, the Keys and the coast (cars slowed, spray, engines stalling, floating debris), palms bending, power cut district by district (lamps, signs and windows dark, about one block in seven on a generator), boats and trees left on the roads, roof sheets flying, lightning; an aftermath of hours (the water draining, crews, the power back district by district, damage to owned property and insurance money). Settings: Hurricanes (off, rare, in the season, often) and buttons to see one (full build-up, short, landfall now, skip 6 hours) |
| Sea | A wave shader all round the island and on the lake: rolling waves, ripples, Fresnel reflection of the sky, sun glint, turquoise shallows, foam at the shore |
| Driving | Rigid body on four ray-cast springs, Pacejka-like tyre grip inside a load-dependent friction circle, weight transfer, anti-roll bars, automatic gearbox and torque curve, handbrake drifts, wet roads and sand cost grip; crashes dent the body and its panels where they happen, bumpers and mirrors come off and tumble, bonnet, boot and doors pop their catches and flap, glass cracks and then breaks out, lamps go dark, tyres burst, a badly damaged engine smokes; props break off and tumble (hydrants gush); chase and bonnet cameras; speedometer, rev counter, gear and damage on the HUD |
| Crash damage | A crash shows on every car and on both physics models (see "Crash damage that shows"): the body folds at the end that hit while the cabin holds, bonnet, boot and doors spring open, hang and come off, bumpers and mirrors fly, glass cracks and breaks where it was hit, lamps go out, wheels are knocked out of line and steer wrong, pieces scatter, the engine steams, smokes, cuts out and in the end burns; the crunch is as loud as the energy lost, the camera shakes and the driver is hurt by a stop from speed. The damage stays with each character's car over a save. With the frame counter on, a second line reads "body: 180 nodes, 1,260 beams, 14 bent, 3 broken"; Settings has "Crash detail" (Simple or Full) |
| Cars | 82 cars, trucks and buses grown by one body generator from a catalogue of real models (list below): bodies lofted from cross-sections with wheel arches and flares, a glasshouse with real window openings and tinted glass, an interior (seats, dashboard, steering wheel), doors, bonnet and boot as hinged panels with shut lines, bumpers, grilles, lamps shaped per model (head, brake, reversing and indicator lamps work), mirrors, handles, plates, exhausts, wipers; wheels with a tyre section, seven rim designs, brake discs and calipers; clear-coat paint with metallic flake. Names as lettering only, no logos. A model file can replace any generated body (see "Car models from files") |
| Traffic | Lanes on the road graph, intelligent-driver car following, red lights, giving way, indicators, horns; every model of the catalogue drives past, with buses, trucks, an ambulance or a fire engine now and then, and a driver you can see at the wheel of the cars near you; a car that is hit or taken becomes a full physics car |
| People | In the full build, a hundred different people (`humanroster.js`) drawn as skinned human meshes made from a CC0 base mesh: modelled faces with eyes that blink, look about and shine wet, brows, lashes, teeth; porous skin with freckles, moles, stubble, scars and tattoos, sweat that builds with effort and heat; fitted clothes with weave and creases, hats, glasses and bags; strand hair (up to 5,000 strands a head from 256 simulated guide strands) and beards for the nearest, cards and shells further off. They walk the pavements each with a gait of their own (stride, sway, stoop by age, build and mood), turn corners, wait for the green man and cross at the zebras, stop to talk, phone, text, sit on benches, jump out of the way, flee, shake a fist when honked at, get knocked over (an active ragdoll near the camera: stumbling, hands out, thrown over a bonnet by a fast car, rolling to a stop, see Falling bodies) and get up again, from the back or the front. The lite build keeps the older jointed figures of blocks (see People) |
| Animations | The player idles (breathing, shifting weight), walks, runs, jumps, lands, falls, gets up, swims; gets into a car (walks to the door, reaches for the handle, the door swings open, sits, pulls it shut) and out again; takes an occupied car (flings the door open, hauls the driver out, who lands in the road, gets up and shakes a fist or runs); breaks into a parked one (tries the handle, forces it). At the wheel the hands turn with the steering, the body leans in corners, the head looks into the bend; on a motorbike the rider leans forward on the bars and puts a foot down when stopped, swings a leg over to mount, and is thrown off in a crash. A taxi fare walks to the door and gets in, and out at the other end; an officer steps out of the patrol car when you are busted |
| Police | Wanted level of one to five stars for crimes that are seen; patrol cars join in, more arrive; they drive physics cars along the streets or straight at you; ramming a patrol car is a crime (one star per incident), being rammed by one is not; lose them by breaking line of sight (search circle on the minimap); stop beside one and you are busted (a fine) |
| Driving | Rigid body on four ray-cast springs, Pacejka-like tyre grip inside a load-dependent friction circle, weight transfer, anti-roll bars, automatic gearbox and torque curve, handbrake drifts, wet roads and sand cost grip; crashes dent the body mesh where they happen; props break off and tumble (hydrants gush); chase and bonnet cameras; speedometer, rev counter, gear and damage on the HUD |
| Cars | Toyota Camry, Volkswagen Golf, Jeep Grand Cherokee, Ford F-150, Ford Transit, Chevrolet Camaro, Lamborghini Aventador, Ford Police Interceptor and a Camry taxi, each swept from its own side profile (names as lettering only, no logos) |
| Traffic | Lanes on the road graph, intelligent-driver car following, red lights, giving way, indicators, horns; a car that is hit or taken becomes a full physics car |
| People | Walk the pavements, turn corners, wait for the green man and cross at the zebras, stop to chat, jump out of the way, flee from crashes, horns, chases and gunfire, get knocked over by cars and get up again. Shot, they bleed, stagger and limp away, or fall and stay down until out of sight |
| Crime | Besides taking cars: assault and murder with fists, a bat, a knife or a crowbar; arson with petrol, a lighter or petrol bombs; armed robbery of fourteen shops and two banks; burglary of houses and of shops after dark, with a fence to sell to; mugging and pickpocketing; smashing cars, shop windows, street furniture and parking meters, and spraying walls; breaking into parked cars and hot-wiring them, a chop shop, hit and run. Quiet crimes reach the police only through a witness, who can be seen phoning and can be stopped; bodies are found later. Everything goes on a criminal record. See "Crime" below |
| Animals | Twenty-seven kinds of animal that live where they belong, placed by rule round the player: cows, horses and sheep in the pastures, pigs and goats in pens, chickens and a farm dog in the farmyards, deer (most at dusk and dawn), rabbits, foxes, coyotes, wild boar and a few black bears in Cedar Fork, hawks circling, owls and bats at night, ducks and jumping fish on the lake; dogs in gardens and on leads with the people who walk them, cats on fences and porches, squirrels that run up the trees, songbirds in Brightwater; pigeons that flock and scatter, gulls on the beach, rats in the alleys at night, stray cats, pelicans and dolphins offshore in Meridian. They graze, flock, flee from the player, cars and gunfire, stalk, bark and chase, cross roads (traffic stops for them), and can be hit and shot; hunting cabins in the forests pay for deer and boar. Three draw calls (see "Animals") |
| Fire | Petrol poured on the ground lies there until it is lit; fire passes to more petrol at once, to cars after a while (they explode when it reaches the tank, and burn out black), to bins, benches, trees, grass and the forest floor, and up the walls of buildings; people and the player are hurt in it; rain shortens it. Three draw calls, no lights |
| Four characters | Mara Vance, Dez Okafor, Lena Sorokin and Tomas Reyes: each with their own looks, home, car, money, guns, skills, wardrobe, wanted level and record. Hold Z for the wheel; the camera flies from one to the other. The three who are not played go about their day and can be met. See "The four characters" below |
| Police | Wanted level of one to five stars for crimes that are seen; patrol cars join in, more arrive; they drive physics cars along the streets or straight at you; ramming a patrol car is a crime (one star per incident), being rammed by one is not; lose them by breaking line of sight (search circle on the minimap); stop beside one and you are arrested: a fine for everything on the record, guns and loot taken, some hours in a cell. The police work from a description (clothes, car, plate) shown under the stars: in other clothes or another car they do not know you from a distance. From four stars there are road blocks with spikes, at five a helicopter with a searchlight. Gunfire that someone hears is one star, shooting a person two, shooting an officer or a patrol car three and more; from three stars with guns involved the patrol cars pull up short and their officers get out and shoot back, and nobody is let off with a fine |
| Guns | Fifty of them in one catalogue (`web/src/data/guns.js`): 8 pistols (Glock 17 and 18C, Beretta 92FS, Colt M1911A1, SIG Sauer P226, H&K USP .45, FN Five-seveN, Desert Eagle), 4 revolvers (Colt Python, Ruger GP100, Smith & Wesson Model 29 and 500), 7 submachine guns (H&K MP5, UMP45 and MP7, IMI Uzi, Ingram MAC-10, FN P90, KRISS Vector), 6 shotguns (Remington 870, Mossberg 590A1, Benelli M4, Franchi SPAS-12, Saiga-12, AA-12), 10 carbines and assault rifles (Colt M4A1 and M16A4, H&K G36C, AKS-74U, AK-47, AK-74M, Steyr AUG, FAMAS, Tavor, FN SCAR-L), 6 battle and marksman rifles (FN FAL, H&K G3, FN SCAR-H, M14, Dragunov SVD, SR-25), 4 machine guns (FN M249 and M240, PKM, RPK), 5 sniper rifles (Barrett M82, Remington 700, AI AWM, CheyTac M200, Mosin-Nagant). Each has its own damage, rate and modes of fire, magazine, recoil, spread, range, reload, weight (heavy guns come up slower and slow the walk) and price; guns of one calibre share ammunition. Meshes are built from the catalogue's parameters by one parametric builder (boxes and cylinders, no logos); the same parts draw the outline on the HUD, the wheel and in the shop |
| Shooting | Aim over the shoulder with a crosshair whose gap is the real spread (it opens with movement and fire), whose shape follows the weapon class and which tints over people and vehicles, with hit markers for hits, kills, head shots and broken tyres and panes; down the sights through the eyes camera, or through a scope (ACOG 4x, 10x); recoil that mostly comes back; automatic, three-round burst, single shots, pump and bolt actions; reloads by magazine or shell by shell; muzzle flash and its light, tracers, and impacts that differ by surface: sparks with streaks, a flash and now and then a ricochet whine on metal, dust and chips on concrete and brick, splinters on wood, shards on glass, clods on earth, leaves from trees, a column and rings on water, cloth and blood on people (Settings: Blood on or off), each with its own lasting mark, all from fixed pools (see Shooting feedback). A bullet is a ray against buildings and street furniture (bins fall, hydrants gush), the ground, water, cars (dents where they are hit, burst tyres, cracked windows), traffic and parked cars (they become real cars with a hole in them), people and officers |
| Weapon wheel | Hold Tab, Q or LB: one sector per class with the outline, name and ammunition of the gun in it; the world runs at about a seventh of its speed while it is open |
| Health | Health and body armour on the HUD, red at the edges of the screen when hit and an arc that shows where the shot came from, a faint beating edge when health is low, health that returns out of combat; at nothing, the player wakes on the pavement outside Meridian General, three hours later and a tenth of their money poorer, with the stars gone |
| Harbor Arms | Three gun shops to walk round (purple on the maps, a sign over the door): racks of long guns on the walls, glass cases of pistols, revolvers and submachine guns, shelves of ammunition, a locker of body armour, the counter with the shop keeper and the till, the gunsmith's benches in the back room, the yellow door to the range. E at any of them opens the page that belongs to it: every gun by class with outline, numbers and bars, ammunition by calibre, body armour, first aid; a gunsmith page where each gun takes what its slots allow: optics (iron sights, Aimpoint red dot, EOTech holographic, Trijicon ACOG 4x, Leupold 10x: zoom and reticle change), Magpul stocks, vertical and angled hand grips, extended and drum magazines, Crimson Trace laser (a visible beam and dot, tighter hip fire), SureFire light (lights the street at night) and suppressor (quiet: heard a quarter as far), compensator, choke. Parts change the mesh on show and the numbers; bars show the build against the factory gun and, when a part is pointed at, what it would do |
| Body shops | Five, placed by rule in the commercial streets (pink spray can on the maps, a sign at the kerb). Drive in with any car, yours or one you took, and press E: paint from a palette or hue / saturation / brightness sliders, seven finishes (gloss, metallic, pearl with a shimmer colour of your choice, matte, satin, chrome, carbon look), two-tone (roof, bonnet or lower body), racing stripes and pinstripes, fourteen original wraps, body kits grown on each model (splitters, skirts, diffusers, lip, duck-tail, wing and big wing spoilers, vented, scooped and carbon bonnets, arch flares, roof scoop or rack, exhaust tips, bull bar), grille, mirrors, head and tail lamp tints, neon underglow, ride height, wheel size, interior trim, five horns and a custom number plate; everything shows on the car while you choose, Buy pays for the lot, a new colour on a wanted car loses two stars. Walk in for the gun bench: the gunsmith's finishes (see Body shops) |
| Property | Twenty-eight homes and twenty-five businesses for sale over the three counties, placed by rule (a "For sale" board with the price at each, their own kinds on the map). Walk up, press E, read what it gives, buy. A home: sleep (six hours, full health, the game saves), wake there after hospital or an arrest when it is nearer, a garage for two to six cars kept with paint and dents, a locker with ammunition at shop prices, the wardrobe. A business: takings build up in its safe to a cap (collect them there, or by phone when there is one), three upgrades, one job that can be repeated and raises the takings by half for a game day, and now and then vandals or a raid to see off. A Property page in the pause menu. See "Property: homes and businesses" |
| Clothes, barbers, tattoos | 33 shops placed by rule in all three counties (a hanger, scissors and a drop of ink on the maps): Penny Rack (discount), Marlow Lane (the high street), Atelier Solenne (designer, Meridian only), Stump & Saddle Outfitters (outdoor and work wear, Cedar Fork only), barbers and tattoo parlours. E at the door, or walk in to the counter, the rails, the mirror, the chairs. 132 items for eight places on the body (tops, jackets, trousers, shorts and skirts, shoes, hats, glasses, bags, masks, gloves), tried on before buying with the camera going round the character; sixteen cuts of hair, sixteen colours, beards, eyebrows; 46 tattoo designs drawn by code for nine places on the body, and their removal; the wardrobe at home, with outfits saved by name. Each of the four owns and wears their own, saved with the game (see Clothes, barbers and tattoos) |
| Shooting range | Behind the shop: an indoor hall, sixty seconds, seven steel targets from 10 to 50 m that stand up for a few seconds each; a hit scores by ring and distance, a dollar a point (up to $400), best score kept; ammunition is free there and nobody hears it |
| Things to do | Six street races on the old island (one in each district with roads to race on, and the Island Grand Prix) and fourteen more over the three counties (street races, circuits, rallies on dirt, an off-road run, a cross-county run, a boat race, a jet-ski slalom, a drag race) through checkpoint gates with gold, silver and bronze times and best times; the car starts in the lane facing the first gate; taxi shifts with fares and tips and a route on the minimap (one fare in four goes 1.5 to 4 km); delivery jobs from six depots across the counties; a golf driving range and beach volleyball on foot; twenty stunt ramps (unique jump bonus); forty postcards on the old island, five per district, and three in every newer district; money for all of it (see "The whole map filled"). And over the whole map, several in every square kilometre of the city, two in the suburbs, one or more in the country: more street races, circuits and time trials (a race series per county), drag strips, off-road and dirt-bike trails, boat races, air races and flight schools, forty more stunt ramps, service jobs started in the service vehicle parked at its base (tow truck, ambulance, fire engine, taxi, refuse truck, bus, patrol car: see "Jobs and street encounters"), bounties whose targets run, drive off or fight back, rampages against a marked gang, eight kinds of encounter as you pass (a car chase, a robbery, someone who needs a lift, a breakdown, a drunk driver, a street fight, a lost dog, a loose farm animal), car meets, shooting ranges, gyms, basketball, pitch and putt, tennis, bowling, arcades, bars with darts, night clubs, cinemas, fishing spots, hunting stands, a hidden package in every square kilometre and more postcards (see "Things to do everywhere") |
| Going out | Bars, night clubs, gyms, bowling alleys, arcades and cinemas are rooms in the nearest building that suits each place, furnished and peopled: a bar with a counter, stools, a dartboard and a pool table; a club with a dance floor under moving lights, a DJ and one of the radio's stations loud inside and muffled outside; a gym; a bowling alley with lanes and pins; an arcade with rows of cabinets; a cinema with a foyer and a hall. The games are played in the room: darts (301 down, a hand that sways), pool, dancing in time with the tune, the bench press, treadmill and punch bag (a little strength a day), ten frames of bowling scored by the rules, two arcade games on the cabinets' own screens with high scores, three short films. Drinks that make the room sway (and the police notice a driver who has had one), a fee at the club's door at night, opening hours, a doorman who lets in nobody wanted (see "The going-out places as rooms") |
| Tuning garage | Three garages: paint (12 colours) and finish (gloss, metallic, pearl, matte, chrome), rims lettered BBS, Volk Racing, HRE, Vossen, Enkei and their colour, window tint, engine stages, Garrett / BorgWarner / Precision turbos and ProCharger / Whipple superchargers, Brembo / StopTech brakes, Toyo / Pirelli tyres, Bilstein / KW / Ohlins suspension, armour (more weight, less damage), repairs, a showroom to swap cars; the car's power, torque, weight, 0-100 and top speed change and are shown |
| Motorbikes | Fourteen, five at each dealer: Ducati Panigale V4, Kawasaki Ninja H2, BMW S 1000 RR, Yamaha YZF-R1, Suzuki Hayabusa, Yamaha MT-07, Triumph Bonneville T120, Harley-Davidson Fat Boy, Indian Chief, Vespa Primavera, Honda Africa Twin, BMW R 1250 GS, KTM 450 EXC-F, Honda CRF450R; built from frame, tank, fairing, forks, swingarm, engine, exhaust and bars in six styles; lean into turns, wheelies, come off in a hard crash |
| Boats | Sea-Doo RXP-X and Boston Whaler 280 Outrage at the Boardwalk pier and the Harborside quay: they ride the shader's waves, plane, run aground |
| Aircraft | Cessna 172 Skyhawk, Lockheed Martin F-22 Raptor, Sukhoi Su-57 and Mikoyan MiG-31 on the Airfield apron: lift, drag and stall, take-off and landing on wheels, afterburner, a crash returns the aircraft to the apron |
| The phone | T (gamepad: hold the d-pad up), on foot and in a car: an overlay that slides up in the corner while the world runs at half speed and the character holds a handset. Nine apps through a registry other pieces add to (`game.phone.addApp`): Map (the nearest of each kind of place, sets the waypoint), Contacts (calls to the other three characters with a spoken line; Harbor Cabs, a taxi that drives up, takes a destination from a list or a click on the big map and charges by the distance, or more to skip the ride; Kerbside Recovery, which brings your own car to the kerb; Meridian Ambulance), Messages (missions and heists announce themselves with the way there, tips about things to do near by, receipts; a badge, a toast and a buzz), Jobs (the nearest activity of each kind with your best), Weather (three counties, now and six hours), Bank (the last twenty sums in and out), Camera (zoom, selfie, a gallery of twelve with Download), Radio (the five stations through earphones on foot), Stats and "Save now". Saved under `phone`. See "The phone" |
| Sound | Made by the page as it plays, no audio files (see Sound): engines as trains of firing pulses in an AudioWorklet (inline four, turbo four, diesel, V6, cross-plane V8, V12, motorbike, outboard, flat four), each with starter, idle, overrun pops and its own exhaust; turbo, supercharger, jets with afterburner; tyres by speed and surface, squeal that follows the slip, gravel, a scrape along walls; wind; rain with single drops; thunder that arrives late; a city that drifts with far cars, horns and sirens; the sea, wind in trees, crickets; crashes with a thump, ringing metal and glass; a two-reed horn; police sirens that wail and yelp; traffic going by in stereo with distance and Doppler; door, indicator relay, menu and race sounds; one reverb that grows between tall buildings; a limiter; nine radio stations (pop, hip-hop, rock, jazz, chill); a sound test screen |
| Performance | The land is built and released in 200 m chunks within a time budget per frame; instancing everywhere (one draw call per kind of thing), near-field instance lists refreshed round the camera, a far ring that is always in sight, two levels of detail for terrain and trees, three for cars (see "Levels of detail"), every person in the game in one draw call, frustum culling, fixed 120 Hz physics with interpolation, no allocations in the hot loops, automatic resolution, frames paced evenly on whole refreshes of the screen, a tuner that holds the frame rate by its 1 % low (see "Performance: the game's own work in a frame") |

## The map: three counties

The game's land is one piece of about 120 km² in three counties of about 40 km² each
(measured at start-up, land above the sea: **39.64, 40.69 and 39.74 km² (urban, suburban, rural), 120.07 km² in all**; the test prints them):

| County | What is there |
| --- | --- |
| Meridian County (urban) | The city of Port Meridian. Its peninsula in the south is the island the game used to be, at the same coordinates (Downtown, the Old Quarter, the Boardwalk, Harborside, the Rustbelt, the Airfield, Pine Ridge, Sunset Hills: saved games and the forty postcards are where they were). North of the ridge the city has grown: Midtown and Uptown (lower towers, shops, parking garages), Northgate and College Park (brick tenements round yards, slabs of flats, a water tower), Foundry Row and Ironworks (industry). Palms line the avenues; hotels and rendered houses take pastel colours (the photographic build) |
| Brightwater County (suburban) | West of the Cedar River. Detached houses in weatherboard and brick with garages, drives, garden paths, fences, hedges, sheds and pools; streets that curve, about four in ten ending in a cul-de-sac with a turning circle; collector streets; schools with a bus, parks with a gazebo, strip malls with car parks, petrol stations (EXXON, TEXACO, BP, SHELL, CHEVRON and GAS & GO as lettering only); the village of Brightwater on Route 3; the golf course Brightwater Greens with greens, flags and bunkers and a clubhouse; leafier districts (Willow Creek, Northshore, Elmwood) where every other lot is left as woods; a lighthouse |
| Cedar Fork County (rural) | East of the river. In the south and east the Everglades (below, "The Everglades"). Fields several lots large (wheat, maize, soya, hay with bales, plough, pasture with board fences), farmsteads with a farmhouse, a red barn, silos, a machine shed, a tractor and a windbreak; farm tracks of earth; the small town of Cedar Fork with a main street of shops, a church, a school, a grain elevator; Harlow Lake with a boat house; Blackpine Forest and its hills; the Stonecut quarry (a pit with terraces, the crusher, heaps); the Millbrook sawmill; cabins in the woods |

### The whole map filled (`world/districts/`)

The first version of the three counties had most of what there is to see and do on the
old island. Now every county is filled, everything by rule (the kind of district, the
roads a lot faces, how far it is from the sea, whether a canal runs beside it), never by
a place's coordinates, and everything streams with the chunks in the same instanced
fields as before (`world/districts/index.js` says which hooks of `lots.js` call it).

| County | New |
| --- | --- |
| Meridian (urban) | Six new districts round the old island, which keeps its districts (`plan.districtRaw` never gives a piece of it to them): **Coral Beach** (`deco`): Art Deco hotels in pastel on the ocean front with a fin, their name and cafe tables under umbrellas, a boardwalk along the top of the sand, palms, lifeguard towers, umbrellas, volleyball nets and a beach bar; a strip of clubs and bars behind them (tagged as nightlife, below); condominium towers with pool decks further in. **Palm Isles** (`marina`): finger islands with a street down each and a 30 m canal between them (`plan.carveCanals`: cut into the heights before the roads are laid, from the sea to 600 m inland), two villas to a lot with a drive, palms and a pool, the garden down to a private dock with a boat; a marina of piers with boats in their berths on the shore. **Bayfront** (`towers`): glass towers taller than Downtown's on podiums of shops, palms in planters, a corner of clubs now and then. **Seaport** (`port`): container stacks, warehouses with the names of carriers, tank farms, lorry parks, gantry cranes on the quay and container ships alongside. **Meridian International** (`airport`): a levelled field (`plan.AIRPORT`) with a 1.6 km runway (markings, threshold bars, edge lights), a taxiway, the apron with airliners, a glass terminal with jet bridges, a control tower, hangars, cargo sheds and fuel tanks; car parks, rental lots and an airport hotel round it; a light aircraft to fly. **Founders Park** (`civic`): the stadium over a block of four by four lots (three tiers of stands, a roof ring, light towers, the pitch), parks with palms and fountains, plazas with sculptures, a museum and a convention centre with colonnades, flats. A hospital, a police station and a fire station of its own; an elevated railway along Route 12 (below); planters, news boxes, bike racks and bins on the pavements of every busy district |
| Brightwater (suburban) | A shopping mall over a block in every third suburb (anchor stores, a glass atrium, the car park with lamp masts and trolley bays), an office park in others; a hospital with an emergency canopy and a helipad, police and fire stations; a church in every suburb; drive-in restaurants at one corner in twenty of two collector streets; a park round a pond in the leafier suburbs; in the gardens: tables and chairs, barbecues, trampolines, swings, sheds, bins at the kerb, basketball hoops; the elevated railway along Route 12 with a station every 1.2 km and a train standing at some |
| Cedar Fork (rural) | A farmstead in four of five blocks of five by five lots (was one in two of seven by seven), wire fences round the crops, troughs in the pastures, more windbreaks; machinery, bales and fuel tanks round the yards; wind turbines on the high fields (the rotor is a prop, `PROP.TURBINE`); power poles with three wires along the country roads; on Cedar Fork's main street a diner, a motel and a general store; truck stops where country roads meet a highway; a drive-in cinema; a grass airstrip over a row of fields with a hangar and a windsock; two campsites in each forest (tents, tables, fire rings); jetties with rowing boats and a bait shop on Harlow Lake |

**Things to do in every county** (`game/activities_county.js`, using the race code of
`activities.js`; each marker has a label and a kind for the map's tooltip, and a
running activity sets its target on `game.nav`): street races (Ocean Drive Sprint,
Bayfront Night Run, Midtown Rush, Seaport Cargo Dash), circuits back to the start in the
suburbs (three), rallies on the dirt tracks of Blackpine and Millbrook, an off-road run
across the fields of Amber Fields, the Cross-County Run from Ironworks to Cedar Fork, the
Palm Isles Boat Race out of the canals and along the coast, a jet-ski slalom off Coral
Beach, a drag race down the airstrip; delivery depots (Seaport, air cargo, Brightwater,
Cedar Fork feed store, Millbrook lumber, Foundry Row) whose jobs go 1.5 to 5 km, as often
as not into another county; the golf driving range at Brightwater Greens and beach
volleyball on Coral Beach (on foot, a swing meter); three postcards in every district
beyond the old island (ids 40 and up); twenty stunt ramps (the first ten as they were);
garages, gun shops, motorbike dealers, taxi ranks, hospitals and police stations in
every county, boats at the marina, the seaport, Coral Beach and Harlow Lake, a light
aircraft at the airport and the airstrip. The rental vehicles are made within 1.5 km of
the player and dropped beyond 2.2 km (`game/fleet.js`), so the new ones cost nothing far
away. The race best times of the new races are saved under ids 6 and up. No hunting
area was added (the animals piece may take it).

**For other code.**
- Nightlife: a building tagged as a club, a bar, a hotel with a neon sign, a diner or a
  motel has bit 4 set in its `flags` (bit 1 is still the shop front), and its chunk lists
  where a sign goes: `chunk.nightlife = [{ x, y, z, rot, w, h, id, kind }]` (`id` is the
  building's, `kind` one of `club`, `hotel`, `diner`, `motel`). `world.nightlifeNear(x, z,
  r)` returns those in full detail within r metres.
- New facade style `DECO` (27): pastel render with banded floors and ribbon windows (both
  builds). Building records are unchanged (`{ id, lot, x, z, w, d, y0, h, bury, style,
  flags, seed, tint }`), ids stable.
- New district kinds `deco`, `marina`, `towers`, `port`, `airport`, `civic` (district ids
  30 to 35, `D.CORAL_BEACH` ...); `world.describe()` gives their zones (centre,
  residential, industrial, open). `plan.canals` lists the canal pieces, `plan.AIRPORT`
  the airport's field and runway. Landmarks added by chunks as they are built:
  `stadium`, `atc`, `airstrip`, `drivein2`, and lists `marinas`, `quays`, `malls`,
  `hospitals`, `police`, `fire`, `churches`, `ponds`, `diners`, `motels`, `truckstops`,
  `campsites`, `docks`, `stations`, `volleyball`. One-off places in `content.places`:
  `stadium`, `mall`, `office`, `fire`, `police2`, `hospital2`, `church`, `pond`, `diner`,
  `motel`, `store`, `drivein`, `airstrip`, `campsite` (and `fastfood`, `truckstop`, chosen
  at corners as the chunks are built).
- Traffic and people outside the city a little busier: `COUNTIES` 100 %, 65 %, 30 %
  (traffic) and 100 %, 50 %, 18 % (people).
- `node web/test/districts.mjs` checks all this in node.js (below); `node
  web/test/counties.mjs --set world` takes the views of the new places by day and night.

**Measured** (lite build, low preset, 640 x 360, software rendering on the shared build
machine; "before" is the build this work started from, the same tool and views;
`node web/test/counties.mjs --set world`). Draw calls stay at the city street's: every new
thing is an instance in the fields there were (one new prop field, the turbine rotor),
the activity markers' rings are drawn only within 260 m of the player, and the rental
vehicles are made only near the player. The beach view's count includes 33 draws of the
player's car, which the test leaves standing in Downtown, 3 km off but inside the view. The
pictures are `web/test/shots/world_low_*.jpg` (and `base_low_*.jpg` for the views that
existed before).

| View | before | after |
| --- | --- | --- |
| city street (Downtown) | 144 / 490k | 145 / 511k |
| Coral Beach street | (Sunset Hills' outskirts) | 162 / 805k |
| Coral Beach by night | | 164 / 803k |
| Palm Isles from above | | 67 / 545k |
| Bayfront street | | 145 / 800k |
| Founders Park (stadium) from above | | 75 / 691k |
| Seaport from above | | 74 / 347k |
| Meridian International from above | | 139 / 474k |
| suburb street (Maple Glen) | 200 / 429k | 145 / 595k |
| suburb from above | | 83 / 596k |
| country road (Amber Fields) | 42 / 217k | 52 / 292k |
| Cedar Fork's main street | 128 / 358k | 132 / 472k |

Time to the title (the same hour): 18.9 s before, 16.0 s after; the world's build log
(plan, content, city, sky) 3.2, 3.2, 5.0, 5.8 s before and 2.4, 2.5, 4.3, 4.8 s after (the
machine's load moves these by more than the difference). Building a chunk, warm, in
node.js (`node web/test/districts.mjs`, best of three): the longest step of any chunk
round twelve spots of the three counties is 2 ms (Coral Beach, six lots a step; 0.1 to
1.4 ms elsewhere). Driving 2 km through Coral Beach at 1.1 m a frame (`--drive border
--route -3500,-450,-1900,-450,-1900,-900`, the machine less loaded for the last pair):
the world's update took 0.10 ms in the median frame before and after, 6.5 ms before and
6.9 ms after in the 99th percentile; streaming 0.12 ms a frame on average before, 0.16 ms
after. Per step, on average: bringing a chunk to full detail 0.40 ms before and 0.72 ms
after (the parked cars and the other listeners of `city.listeners`), releasing one 0.28
and 0.24 ms, its small boxes 0.25 ms (a step of their own now: together with the signs
they took 1.47 ms). What is on the graphics card stays flat over the drive (295
geometries at the start, 313 at the end, never more than 295 on the way).

**Roads.** Everything still runs on the 45 m lattice the city had, but outside the city
every lattice point is moved by a slow noise field (up to about 60 m, at most about 9
degrees off the axis), so streets, country roads and highways curve. The road strips are
mitred at bends and the junctions are drawn from the directions of their arms. New road
classes: `highway` (two lanes each way, hard shoulders, 100 km/h), `residential`, `dirt`.
Five highways cross the land: Route 9 (just north of the ridge, coast to coast), Route 12
(along the city's northern edge, through Brightwater), Route 40 (across the north, over
the river), Route 3 (down through the suburbs) and Route 27 (down through the farmland,
Cedar Fork's main street). Side streets join a highway only every 360 m. The river is
crossed on three causeways with parapets (Route 40 and two country roads); south of the
lake the county line is on dry land and every road crosses it. The county lines are
dashed on the map; the HUD names the county when one is crossed.

**Built as you go.** Nothing that stands on the land is made before the game starts,
except the landmarks, the park and the airfield. The land is divided into chunks of
200 m square on a spatial hash (`world/stream.js`):

| Distance from the camera's chunk | What a chunk has |
| --- | --- |
| up to 2 chunks | full detail: colliders, every prop, signs, near trees, clutter and decals, parked cars |
| 3 to 6 chunks | the silhouette level: buildings as plain instanced boxes with their roofs, tanks and stacks, far trees, the road surface, lamp glows |
| beyond | nothing of the chunk; the far ring (below) |

Each frame at most 2.5 ms are spent on chunks that are not at their level yet, nearest
first, in small steps: what stands on a chunk's lots six at a time, its streets, its
trees (once the chunks round it are built), then attaching it piece by piece (boxes and
roofs; tanks; far trees; its road surface eight roads, then sixteen junctions, a step;
colliders; small things; near trees; props; the photographic dressing in three steps).
No step is large: measured in node.js with a warm engine, the slowest step of any kind
on chunks round eight spots of the three counties takes under half a millisecond
(`window.__NH_stream.kinds` keeps the count, mean and longest time of each kind of step
in the browser). A chunk more than 240 m beyond the silhouette radius is taken off the
screen; 520 m beyond, its content is dropped. Every lot and every street draws its own
random numbers, so a chunk comes out the same when it is built again. Only after a jump
of the camera (the start, a respawn) is the land right round it built at once.

**One draw call per kind of thing.** Every repeated thing is one instanced draw per kind
for all chunks together, with a transform (and a tint) per instance; a chunk's instances
join and leave the shared instanced meshes (its per-instance attributes are worked out
once, when it joins). The road surface of every chunk on screen is one mesh too
(`GroundSlab` in `world/roads.js`): a chunk takes a range of a large vertex buffer (24
bytes a vertex) and gives it back when it leaves, and only that range is sent to the
graphics card; the buffer is sized for the draw distance at the start and when the draw
distance is raised in the menu (it would grow on the road only if it ever filled up). Chunks own no geometry, textures or materials of their own, so releasing one
frees its share of the buffers and nothing is left to dispose of. The terrain is meshes
of 256 m, made at most one detailed and four coarse a frame, released 300 m beyond
their reach, and reaching 2.6 km at most whatever the draw distance (the far ring stands
in beyond). Landmarks, activity markers, postcards and the cars standing about the land
(rental stations) are left out of the picture beyond 1.6 times the draw distance, as the
camera's own reach used to do (`world/farcull.js`; by layer, so the game's own showing
and hiding of them is untouched): the camera sees 16 km now, for the far ring.

**Steady frames.** Besides the streaming budget: the instanced fields refresh a few a
frame in turn (about 24,000 items looked at a frame, all fields together) instead of all
in the frame the camera has moved far enough; every kind of prop field and every
photographic model's field is made at the start, with its textures uploaded then; the
minimap draws only the part of the map round the player; a parked car of a model whose
full-detail body has not been grown yet stays at mid detail while the camera moves
faster than 5 m/s (growing a body takes tens of milliseconds), and the bodies are grown
one a frame while the game is not being played (title screen, pause, garage). The frame
profiler (pause menu, "Performance report") shows the city's update as `streaming`,
`instances`, `terrain` and `city other`.

**The far ring** (`world/farring.js`, material in `world/pbr/far.js`) is always in sight,
so that the horizon is never empty: the whole land as one coarse mesh in nine pieces (a
vertex every 64 m, coloured like the ground, rising into a dark canopy over woods), and
the skyline (3,499 tall buildings of Downtown, Midtown, Uptown and the Boardwalk as
plain boxes, their real sizes, asked of the same generator once at the start). The haze
is tied to the draw distance (it hides nearly everything at that distance) but is capped
for the far ring, which shows through it, pale. In the photographic build what stands on
the land thins out by dither over the last 120 m of the silhouette radius, and the
skyline's boxes take over by the same dither. The draw distance setting now runs from
300 m to 6 km.

**For other code.**
- Building records are `{ id, lot, x, z, w, d, y0, h, bury, style, flags, seed, tint }`
  as before, with `id` and `lot` added: `lot` is the lattice cell (`j * GRID.nx + i`,
  -1 for landmark buildings), `id` is `lot * 64 + n` (the n-th building on that lot), the
  same every time. They are no longer one list: `world.city.sil` (a Map) holds the chunks
  on screen and `world.city.live` those in full detail; a chunk's `boxes` are its
  buildings. `world.city.listeners.push({ add(chunk), remove(chunk) })` is told when a
  chunk comes into full detail and when it leaves (this is how the parked cars follow).
  `world.content` is the static content (landmarks, spots for things to do), except
  `world.content.boxes`, `.trees` and `.props`: lists that only grow, of everything that
  has come into full detail so far, each thing once (trees up to 150,000; of the props
  only benches). The crime places, fire, bullet surfaces and the characters' benches
  read them and take in what is new.
- New facade styles (`world/styles.js`): `RANCH`, `HOUSE_BRICK`, `BARN`, `SILO`,
  `STRIP_MALL`, `PETROL`, `FARM_SHED` (ids 20 to 26). A silo is also drawn as a cylinder
  (`chunk.cyl`); the `SILO` style is the square headhouse of a grain elevator.
- What kind of place is this? `world.describe(x, z)` returns `{ county, district, kind,
  zone, landUse, surface, place, water, waterEdge, inland, elevation, road }` (landUse:
  road, water, shore, field, pasture, forest, garden, park, paved, golf, scrub, quarry,
  yard, open) and `world.lotsNear(x, z, r, pred, max)` the lots round a spot that a rule
  accepts (each with its district, county, kind, zone, surface, land use, named place
  such as `school`, `park`, `petrol`, `church`, `sawmill`, and the classes of the roads on
  its four sides). Neither needs the land to have been built there. `world.content.places`
  lists the one-off places. `world.countyAt(x, z)`, `world.countyName(x, z)`.
- The road graph is plain data (`plan.nodes`, `plan.edges`: objects of numbers; `plan.lx`,
  `plan.lz`, `plan.hm`: typed arrays) and can be posted to a worker.
- Zone classes (`world/pbr/zones.js`) have two more, `SUBURB` and `FARM`, and now come
  from the plan (the kind of district, and for villas whether a road is near) instead of
  from the buildings, which no longer all exist.
- Traffic and people follow the county (`COUNTIES` in `world/plan.js`: traffic 100 %,
  55 %, 22 %; people 100 %, 40 %, 12 %). In the country pickups and the new John Deere
  6R tractor (`tractor` in the catalogue, at 40 % of the limit) are on the roads.

**Measured** (software rendering on the build machine, windows of 480 x 270 to 960 x 540
of the same shape, `node web/test/counties.mjs`; "before" is the one-island map, the same
tool; the machine was heavily shared with other test runs, so times are rough guides and
counts are what to compare). `--why 1` prints the draw calls of a view by kind, `--drive
border|tour|laps` the streaming steps by kind and the frame profiler's parts, `--probe
file.js` the value of a script run in the page.

Draw calls and triangles for fixed views (the same camera before and after where the
place exists; "before" suburb and rural are the one-island map's villas, Sunset Hills,
and its forest, Pine Ridge). Low is the low preset (draw distance 700 m), high the high
preset (1.4 km, shadows).

| View | lite low before | lite low after | lite high before | lite high after | full low before | full low after |
| --- | --- | --- | --- | --- | --- | --- |
| city street (Downtown) | 154 / 514k | 153 / 514k | 298 / 1630k | 306 / 1548k | 190 / 537k | 191 / 540k |
| city from above | 199 / 630k | 196 / 635k | | | 236 / 634k | |
| suburb street | 148 / 490k | 135 / 401k | | 226 / 1073k | 185 / 522k | 145 / 407k |
| suburb from above | | 85 / 422k | | | | |
| country road | 182 / 430k | 57 / 209k | | 125 / 712k | 197 / 461k | 58 / 209k |
| country from above | | 52 / 209k | | | | |

The full build at high could not be drawn within the five minutes a test may take on the
shared machine; before it was 397 / 1750k (city street) and 472 / 1637k (Sunset Hills).

| | before | after |
| --- | --- | --- |
| JS heap after a collection, lite low | 159 MB | 190 to 202 MB |
| JS heap after a collection, full low | (not collected: 347 MB) | 215 MB |
| On the graphics card at the title, lite low | 109 geometries, 18 textures | 152 geometries, 18 textures |
| Time to the title, lite low (the same hour, a shared machine) | 19.9 s | 22.8 s (15 to 46 s over the day) |
| The world's build log, lite (cumulative: plan, content, city, sky) | 0.7, 1.0, 3.0, 3.4 s | 2.3, 2.3, 5.2, 5.7 s |
| Same view at a draw distance of 300 m, 1 km, 6 km (lite low) | | 130 / 353k, 150 / 717k, 434 / 1104k |

Driving at 120 km/h (0.55 m a frame) across the line between the city and the suburbs, lite
low, nothing drawn, 640 frames: the world's update took 0.10 ms in the median frame, 5.4 ms
in the 99th percentile and 26 ms in the longest (the machine's load was about 33 on four
cores: single long frames there are other programs); the streaming itself at most 6.9 ms
in one frame, its longest single step 5.8 ms. Before the work on stutter the same drive had
a 92 ms frame and a 248 ms one in the parked cars (a full-detail body grown on the road).
With a warm engine in node.js (best of six, no other load on the timing), the steps of the
chunks round eight spots take: lots 0.16 to 0.24 ms (six at a time), streets 0.18 to
0.23 ms, trees 0.03 ms, roads 0.07 to 0.43 ms; a detailed terrain chunk 0.32 ms (1.07 ms
before).

Ten minutes of driving (25 km through all three counties, at 30 m a frame so that it fits
in a test, lite low): on the graphics card 302 geometries and 19 textures at the start, 400
and 21 at the end at the same place; the car models' instanced meshes went from 91 to 215
(one per model and level of detail, made when a model first turns up), everything else
from 211 to 185 (terrain meshes 60 and 57, the road surface one mesh, chunks 23 in full
detail and 61 as silhouettes at the start, 22 and 60 at the end). JS heap 202 MB at both
ends. The roads' shared buffer held at most 209,000 of its 309,000 vertices and never
grew.

**Not done, or not verified.**
- No new downloaded assets were added (the allowance for suburban and rural surface
  sets, vegetation and props was not used): fields, lawns and farm tracks use the texture
  sets that were there, houses and barns the wall sets that were there.
- Elevated highways are not there (the elevated railway along Route 12 is scenery: it
  cannot be ridden), and causeways are still embankments with parapets, not bridges:
  nothing passes under them. The canals stop short of the cross streets, so no road
  crosses one. Dumpsters are not there.
- Wind turbines' rotors are props (seen within the full-detail radius) and do not turn;
  the towers are seen as far as the land is built.
- A full-detail car body is still grown in one piece (tens of milliseconds) when a car
  of a model not grown yet comes within 15 m of a slow camera during play; a worker or a
  body built over several frames would remove that (vehicles code).
- What is on the graphics card is flat over a long drive except the car models' instanced
  meshes, which are made once per model and level of detail when a model first appears
  (up to the size of the catalogue).
- The dither at the edge of the built land is in the photographic materials only; in the
  lite build things end at an edge inside the haze, and trees and props of the painted
  kind appear at their radius as they always did.
- Bullets and aircraft meet buildings only within full detail (about 500 m); beyond it a
  building is a silhouette without a collider.
- The maps of the ground (colour and surface maps of the terrain) cover 13.6 km with the
  same number of pixels that used to cover 4.4 km, so lot edges on the terrain are softer
  than they were; car parks, drives and forecourts are part of the road mesh and sharp.
- Frame rates could again only be judged by draw calls and triangles: there is no
  graphics card on the build machine. The 60 frames a second target has not been measured.

### The Miami quarter: the real map (`world/miami/`, `tools/miami/`, `test/miami.mjs`)

South of the Florida Keys, across a strait of about 1.9 km, lies a quarter of the real city
of Miami, laid out from OpenStreetMap at 1:1 (one game metre is one real metre): from
Little Havana and Allapattah in the west to the Atlantic beach of Miami Beach in the east,
from the Design District in the north to the south end of Brickell (longitude -80.232 to
-80.118, latitude 25.748 to 25.815; 11.4 by 7.4 km, of which 43 km² is land and the rest
Biscayne Bay). Its streets are the real streets with their names, its coast, islands,
causeways, river and canals the real ones, its buildings stand on their real footprints,
and its shops, restaurants, bars and hotels carry their real names as lettering (never a
logo). **Map data © OpenStreetMap contributors, ODbL** (openstreetmap.org/copyright); the
title screen and the map say so too.

It could not take the place of the coastal ring round the old island (Coral Beach, Palm
Isles, Bayfront, Seaport, Meridian International, Founders Park): the real quarter is
wider than all of Meridian County, and it has the ocean to the east, the bay and its
islands in the middle and the mainland to the west, which the ring round an island cannot
be. So it is a region of its own, south of the Keys' zone (its north-west corner at x
-5063, z 6600; the Keys keep x -6900 to 6200, z -800 to 6200), joined to the Keys by two
invented causeways on embankments: the **Sandbar Causeway** from Big Pine Key to Northwest
41st Street in Santa Clara (2.06 km) and the **Coral Reach Causeway** from Islamorada's turn
to Indian Creek Drive in Mid-Beach (2.7 km). South rather than east of the old island
because the height map then grows only in z (about 28 MB more than with the Keys alone;
east would have widened every row of it and of the maps per cell, about 40 MB, and put the
quarter against the Keys' east leg). The rest of the map is as it was: the island,
Brightwater, Cedar Fork, the Everglades and the Keys, every mission, activity, shop and
safehouse in its place. The map's edges are cut through the city on the west, north and south sides in a
ragged shore 30 to 140 m in, so that the quarter is an island too; Virginia Key, cut by the
south edge, is left out.

| Part | What it is |
| --- | --- |
| Neighbourhoods (districts 44 to 66, after the Keys' 39 to 43) | Downtown, Brickell, Brickell Key, the Arts & Entertainment District, Edgewater, Wynwood (with Midtown's blocks), the Design District, Overtown, the Health District, Santa Clara and Grapeland Heights (the blocks the rest of the map's Allapattah names), Little Havana, The Roads, Shenandoah; South Beach and Mid-Beach; Star Island, Palm Island, Hibiscus Island, the Venetian Islands, Watson Island, PortMiami, Fisher Island. Each is of the game's district kind it is most like (Downtown and Brickell `towers`, South Beach `deco`, Little Havana `old`, Wynwood `midtown`, the islands `marina`, PortMiami `port`), so every rule that asks for a kind treats it right; the HUD and the map show the names. The water round it is Biscayne Bay |
| Streets | 9,877 junctions and bends, 11,524 roads: 1,859 avenues, 4,083 streets, 5,356 residential streets, 226 pieces of causeway highway; 2,851 one way; traffic lights at 407 junctions (where the map has them, and where two main roads cross). The MacArthur, Venetian and Julia Tuttle causeways are roads over the bay; Port Boulevard crosses to PortMiami. The elevated expressways over the city (I-95, I-395, the Dolphin Expressway and their ramps) and the PortMiami tunnel are left out: the game has no bridges that pass over a street. Real names on the HUD, on green street-name blades at the junctions with lights, and on the map when zoomed in |
| Buildings | about 25,900 footprints as 27,015 boxes (an L-shaped or long footprint as two to four), each turned to its footprint, cut back where a road and its pavement run. Heights from the map where it has them (height, storeys), else guessed from the neighbourhood and the footprint: towers in Downtown, Brickell and Edgewater, two to four storeys of Art Deco on Ocean Drive and Collins Avenue, newer towers behind them, one and two storey stucco houses in Little Havana and Shenandoah (some with a pitched roof), warehouses in Wynwood, sheds and terminals at PortMiami, villas on the islands. Styles by rule: glass towers, Art Deco pastel, stucco, brick, concrete parking garages, metal sheds |
| Named places | 2,660 shops, restaurants, cafés, bars, clubs, hotels, banks, pharmacies, cinemas, theatres, petrol stations with their real names (and brand where the map has one, as `chain`, and their kind, e.g. `shop:supermarket`, `restaurant`, `hotel`, for the stores piece); 2,238 stand in a building and carry their name over its door (a hotel's name in big letters across its front) |
| Land | the coastline, the Miami River and the canals, lakes, beaches, parks, golf courses, cemeteries, sports grounds, the port and industrial land, car parks, from the map on a raster of 8 m; land two to three metres above the sea behind seawalls, beaches sloping into the water, the bay two to four metres deep, the ocean deeper |
| Trees, port | the map's own 3,694 trees (palms mostly), palms in the parks and along the beach, the port's 14 cranes from the map as gantry cranes over the water, container stacks on its open ground |

**How it is made.** `node web/tools/miami/fetch_osm.mjs` fetches the area from the
OpenStreetMap API (`api.openstreetmap.org/api/0.6/map`) in 84 tiles of 0.01 degrees, one at
a time with a pause between, under the user agent `sbs-mapgen/0.1`, and keeps them in
`web/tools/miami/cache/` (180 MB, not committed; nothing is fetched twice; a tile refused
for its size is split in four, any other refusal stops it). `node web/tools/miami/convert.mjs
[--png map.png]` turns the tiles into `web/models/miami/miami.bin.gz` (0.46 MB; 0.74 MB
unpacked; committed): the land raster (land and water from the coastline by a flood from
both sides of it, then the water and land-use areas), the neighbourhoods (by nearest
label, each island by its own), the streets (the two carriageways of a divided road joined
into one down their middle, crossings without a junction given one, junctions closer than
a road's width joined, at most one road to each side of a junction, the largest connected
network kept, a causeway that came down from a left-out expressway taken down to the
nearest main road), the buildings and the named places. The user names, ids and editing
history in the tiles are never read. `--png` draws the result as a map to look at.

**In the game.** `world/miami/data.js` unpacks the file (embedded in both builds as one
block of base64; node.js reads it from disk); `region.js` lays it into the plan:
`applyTerrain` after the natural terrain (heights, districts, metres inland), `appendRoads`
after the lattice streets (nodes and edges after the lattice's, so every old id stays; the
same records and junction rules, plus `name`, `lanes`, `oneway` (1 from a to b, -1 the other
way), `overWater` (a bridge in the map data; `bridge` is a Keys bridge, built whole), `causeway`, `miami`), `nearestEdge` for `plan.nearestRoad`, and `survey` for
the chunks. `build.js` builds a chunk's buildings, signs, trees and port with the
primitives of `lots.js` (40 buildings a step), so the quarter streams in the same 200 m
chunks and draws in the same instanced fields as the rest; the street furniture, parked
cars, lamps and traffic lights come from `lots.js`'s own `street()` and `signals()`.
`signs.js` draws the names: one atlas of 256 slots of 256 x 32 pixels, written when a chunk
with a name comes into full detail (six slots a frame, each copied into the texture on the
graphics card on its own) and given back when no chunk needs it; one instanced field
draws them (one draw call). The far skyline (`farring.js`) takes every box of 20 m and more
straight from the data (its 900 towers of 35 m and more). The world's box (`WORLD`)
reaches to z 14,200 now (1,600 before the Keys, 6,000 with them); the quarter writes its
heights and its bay only south of z 6,200, so the Keys' sea floor is theirs.

**For other code.**
- Building records are the game's (`{ id, lot, x, z, w, d, y0, h, bury, style, flags, seed,
  tint }`) with `rot` (the turn about the vertical, three.js yaw; the city's box field, the
  far skyline and the interiors' single-building mesh honour it; a record without it is not
  turned) and `name` (a named building's); `lot` is -1, `id` is `0x6000000` plus the box's
  number in the data (the same every time), `_ff` the face towards the nearest street. The
  kit that other pieces add to buildings reads the same records and lands on these too
  (`x, z, w, d` describe the box in its own turned frame).
- `plan.miami` (null without the data): `data.pois` `[{ x, z, name, kind, chain, box }]`
  (quarter metres from its corner: add `MIAMI.x0`, `MIAMI.z0`), `classAt(x, z)`,
  `districtAt(x, z)`, `links` (the causeways). `world/miami/consts.js` `toGame(lat, lon)`
  turns a real place into game x, z.
- Edges of the quarter carry `name`; `nav.streetAt` returns it. AI traffic does not enter a
  one-way street against its way (`ai/roadnet.js` nextEdge, and cars are made facing its
  way); the GPS for a car respects it, on foot not (as before).
- Insides (`world/interiors`) are made only for buildings within a degree of the axes; the
  venues (bowling, cinemas, bars, `game/venues.js`) never take a Miami building (they stand
  wall to wall on their real footprints, and a room's door could open into the next one),
  so the quarter's venue markers have no room behind them (Needs Discussion).
- `game/actsites.js` plans in three passes: the map as it was, then the Keys (both exactly as
  `sbs-int-r7` has them: the same places and ids, which saved games keep), then the quarter's
  squares with its own streets and random numbers: about 230 more things to do, 27 stunt
  ramps, 65 postcards, 70 hidden packages.
- Shop signs: a chain's mark from `data/logos.js` (`logoFor`, while `logosOn()`) beside the
  name; lettering alone when the setting is off or the name has no mark.

**Measured** (software rendering on the build machine; "before" is the build this work
started from, the same tools and views).

| | before | after |
| --- | --- | --- |
| File size, full / lite | 46.80 / 6.48 MB | 47.48 / 7.16 MB (the map data 0.46 MB, 0.61 MB as base64) |
| Time to the title, lite low / full low | 15.0 / 26.3 s | 16.9 / 27.3 s |
| World build log, lite (plan, content, city, sky) | 1.27, 1.30, 2.13, 2.42 s | 1.60, 1.62, 2.62, 3.13 s |
| JS heap after a collection, lite low / full low | 307 / 497 MB | 368 / 595 MB |
| On the graphics card at the title, lite low | 524 geometries, 55 textures | 533, 56 |
| Downtown Core street, lite low (`counties.mjs`) | 139 draws / 336k triangles | 142 / 374k |

`budget.mjs` (lite build, 480 x 270, mean draw calls / triangles of a frame; worst frame in
brackets; budgets Low 120 / 400k, High 200 / 1000k):

| View | Low | High |
| --- | --- | --- |
| Downtown Core street, before | 109 / 282k (157 / 349k) | 150 / 418k (212 / 516k) |
| Downtown Core street, after | 109 / 317k (156 / 381k) | 142 / 431k (210 / 544k) |
| Downtown Core from 40 m, before / after | 61 / 241k, 62 / 276k | 93 / 317k, 91 / 347k |
| Little Havana street (Calle Ocho) | 44 / 172k (52 / 175k) | 42 / 190k (60 / 198k) |
| Brickell street | 59 / 198k (68 / 201k) | 57 / 235k (73 / 251k) |
| Ocean Drive | 55 / 217k (64 / 217k) | 64 / 270k (72 / 268k) |
| Wynwood street | 50 / 205k (56 / 205k) | 56 / 242k (64 / 244k) |
| Brickell / Little Havana / Ocean Drive / Wynwood from 40 m | 37 / 183k, 34 / 165k, 36 / 190k, 37 / 183k | 50 / 223k, 41 / 190k, 46 / 228k, 48 / 226k |

In the full build at High, the same counter (`counties.mjs --set miami --why 1`): Downtown
Core street 215 draws / 505k, Brickell 108 / 291k, Little Havana 103 / 250k. The quarter's
streets cost less than Downtown Core: its buildings are boxes in the one instanced field,
and the shop names one more field. The Downtown Core street's worst frame was over the
Low and High call budgets before the quarter too. The heap grew by about 60 MB (lite) and
100 MB (full): the height map and the maps the world keeps per cell now cover the quarter
and the sea round it (the world's box is 1.6 times larger), plus the data itself.
(Needs Discussion: whether that is acceptable on an 8 GB laptop.)

**Saved games.** Nothing of the old map or the Keys moved, so an old saved game loads where
it was; their activities, postcards, packages, ramps and places keep their ids and places
(checked against `sbs-int-r7`: 447 activities, 39 ramps, 145 postcards, 150 packages, all
identical, the quarter's after them).

### The Florida Keys (`world/keys/`, `world/districts/keys.js`, `game/keys.js`)

South of the map, a chain of low islands over turquoise shallows joined by long two-lane
bridges on piers that carry US-1, the Overseas Highway. A fourth county, **Monroe County**
(`COUNTIES[3]`, `COUNTY.KEYS`; traffic 45 %, people 40 %). The map grew south for it:
`WORLD.z1` 1600 to 6000, `GRID.nz` 263 to 363 (the height map and everything painted over
the whole map grow with it; the land of the three counties is unchanged: 39.53, 40.68,
39.74 km², the Keys 5.02 km²).

**Scale.** The real road from the mainland to Key West is about 180 km; here US-1 is
15.6 km (about one tenth), 5.8 km of it on bridges, and the islands' own streets bring the
Keys' roads to 34.7 km. The order and the character of the real chain are kept:

| Piece | Where (x, z) | What |
| --- | --- | --- |
| US-1 from the mainland | Route 27's line (x 3915) south from Cedar Fork's coast | the Jewfish Creek Bridge (560 m) |
| Key Largo | x 3915, z 220 to 2470 | motels, dive shops, the state park on the ocean side, the reef 600-900 m offshore |
| Snake Creek Bridge | z 2460 to 2710 | |
| Islamorada | z 2700 to 4760, the turn west at z 4545 | the sport fishing piers (charters), stilt houses out in the bay's flats, tiki bars on stilts |
| Long Key Bridge | x 3250 to 2320 | |
| Marathon | x 2330 to 230 | marinas, motels, the seaplane base, hospital and police |
| Seven Mile Bridge | x 240 to -3090 (3.3 km) | a 9.5 m hump over the navigation channel; the old bridge 78 m to the north, two spans gone in the middle, Pigeon Key under it |
| Big Pine Key | x -3080 to -4320 | the widest key: pine woods, the deer refuge's ranger post |
| Bahia Honda and Cow Key bridges, Little Torch Key | x -4890 to -4310 | |
| Key West | x -6480 to -4880 | the old town grid (streets 90 m apart north-south, 180 m east-west): Duval Street (lattice line 14: bars with their names in neon, shops, balconies on posts over the pavement), Whitehead Street (line 12) with the lighthouse; wooden conch houses with porches, picket fences and tin roofs; the harbour's marinas and the sunset pier on the north shore, the southernmost-point buoy on the south shore, Key West International (a paved runway for small planes) in New Town; US-1 is Key West's avenue |

**How it is built.** `world/keys/keysplan.js` is shape and rule only: the islands lie along
the two legs of US-1 (their width either side of the road given at points along it), a few
small keys and mangrove islets, the sea floor (flats 1.5-3 m deep of white sand, sandbars,
sea grass on the bay side, deep channels under every bridge, the reef in patches on the
ocean side, then deep water), the colour of the sea floor for the painted ground, the deck
height of the bridges. `plan.js` asks it in a few hooks: the islands are a third coast
(`shoreParts`), the Keys' heights replace the sea's only on their own land and in their own
water (not within 250 m of the mainland's or the old island's coast), their districts come
after all others (`KEYS_D0`, `D.KEY_LARGO` ... `D.KEY_WEST`, ids given at load time), the
lattice takes a gentle curve along US-1 only off the mainland, US-1's edges over the water
are bridges (`e.bridge`, `e.us1`, class `rural`: two lanes; `node.bridge`; the sea floor is
not raised under them), and **the Keys' roads and junctions are numbered after every road the
map had**, so nothing of the old map changed number. `plan.deckAt(x, z)` gives a bridge's deck
(64 m buckets) and `world.groundAt` counts it like a platform (a boat passes under);
`plan.bridgeInChunk` makes a chunk of open water with a bridge in it build its road.
`world/keys/bridges.js` makes the bridges once at start-up: near pieces of about 450 m (deck,
beam, parapets, two columns and a cap every 22 m) judged by the far cull, and one far mesh of
the decks alone for the whole chain (one draw call); static colliders for the parapets (a car
stays on the deck) and every pier (a boat hits it). `world/districts/keys.js` builds the lots
with lots.js's primitives (kinds `key` and `keytown`) and puts the places' positions in
`C.landmarks.keys`; 16 sign names were added to the atlas (`SIGN_ROWS` 30 to 34).

**Things to do** (`game/keys.js`, made by activities.js as `activities.keys`):

| What | Where | How |
| --- | --- | --- |
| Overseas Highway Time Trial | Key Largo's north end | 14.0 km of US-1 to Key West, 32 gates, gold 562 s (race id 700) |
| Seven Mile Bridge Sprint | Marathon's west end | 3.7 km over the bridge and its hump, gold 141 s (701) |
| Island Hop Jet-Ski Race | Marathon's bay | 16 gates beside the Seven Mile Bridge out to Pigeon Key and back (702) |
| Reef Run | Key Largo's ocean side | a speedboat race inside the reef (703) |
| Jet ski and speedboat rental | marinas on Key Largo, Islamorada, Marathon, Key West | on foot, E: a jet ski ($40), E twice: a speedboat ($90), waiting off the dock |
| Deep-sea fishing charter | Islamorada's piers | $200: the boat to the deep water past the reef, then the fight on the line (E in the green); mahi-mahi kept, tarpon and blue marlin tagged and let go |
| Seaplane hop and Seaplane Race | Marathon's seaplane base | a light aircraft on floats (its ground is never below the sea's surface): the hop to Key West's harbour ($150, +$400 on landing), or E twice: gates over the chain, finish on the water |
| Night run | Key West harbour, after 8 pm | two bales off the reef to a mangrove cove on Big Pine Key; two stars from the first bale; $2,500 |
| Reef trip | the state park's beach | three buoys on the reef; at each the view looks down through the clear water at the coral (there is no camera under the surface) |
| Sunset at the pier, the lighthouse climb | Key West | viewpoints: time runs on to the sunset with the view west; the view round the old town from the lighthouse's gallery ($5) |
| The map's own | every Key | actsites.js deals the Keys' squares last (the old places, ramps, postcards and packages keep their ids and places exactly): 40 places to do things, 15 hidden packages, 4 more postcards |

Progress is saved in `progress.keys` (best fish, runs, viewpoints seen, the seaplane race's best).

**Measured** (lite build, software rendering, `budget.mjs` at 480 x 270; "before" is the build
this work started from):

| View | Quality | Before (draws / tris) | After |
| --- | --- | --- | --- |
| Downtown street | Low | 112 / 276k (108 / 274k in a second run) | 119 / 283k |
| Downtown street | High | 147 / 401k | 155 / 408k |
| 40 m over Downtown | Low / High | 67 / 251k, 99 / 331k | 67 / 257k, 98 / 334k |
| Seven Mile Bridge's deck (`--views bridge`) | Very low / Low / Medium / High | | 35 / 104k, 47 / 158k, 53 / 171k, 59 / 184k |
| 40 m over the bridge (`--views bridgehigh`) | Very low / Low / Medium / High | | 27 / 97k, 34 / 152k, 34 / 155k, 41 / 169k |

The Downtown street's few draws more are the sea floor's terrain south of the old island (the
map did not reach there before) and run-to-run spread; every view is within its budget. The
bridges are a handful of merged meshes and one far mesh, nothing on the islands is a new kind
of draw, and nothing is compiled during play (`bprograms.mjs` passes). Start-up: the plan
takes about 0.4 s more in node.js (the height map is 36 % taller) and the JS heap after start
is about 40 MB larger at Low (307 to 347 MB); the deep sea floor is no longer given noise when
the ground's map is painted, to win some of that back.

**Tests changed for the larger map.** `activitymap.mjs` counts the Keys as a fourth county (map
edge z 6000, target 2 places a km²); the crimes test's parked-car pick skips a job base's car
(`c.jobSlot`), which is drawn as a parked car but cannot be broken into.

**Test.** `node web/test/keys.mjs [--quality low|high] [--only views,drive,jetski,activities]`
(below). Pictures: `web/test/shots/keys_<quality>_*.jpg`.

### Things to do everywhere (`game/actsites.js`, `game/activities_map.js`)

Something to do every few hundred metres in all three counties, each on the big map and
the minimap with its name and kind (the map's tooltip). `actsites.js` chooses the places
by rule from the plan (plain data, no meshes: node.js runs it in `districts.mjs`);
`activities_map.js` draws their markers and plays them with the game's own systems.

**Where.** The map is cut into squares of a kilometre, each into four quarters. A square
gets three things to do in Meridian, two in Brightwater and one in Cedar Fork (fewer
where it is mostly sea), each in another quarter where the roads allow. The kind is dealt
in turn from the county's list, skipping kinds that do not suit the spot: by the kind of
district (a night club needs a busy centre), the class of road (a street race an avenue
or a street, a time trial anything but a lane or a track), the places of
`world/districts/` within 300 m (a basketball court a park or a school, a car meet a mall,
a petrol station or a truck stop). Before that, the places that need something special:
the three airfields (a flight school and an air race at each), the shore (a fishing spot
where land meets water within reach of a road, at least 1.1 km apart; boat races where
the water is deep and open off the shore, and on Harlow Lake and the Cedar River), the
woods of Cedar Fork (hunting stands; a square of woods with no road gets one too), country
roads that run straight for 440 m (drag strips) and roads that run straight for 200 m (a
stunt ramp in about every two square kilometres). Each square also gets a hidden package
(somewhere open: a park, a field, the woods; else by a pavement) and, if it had none, a
postcard. Nothing names a coordinate; the same seed gives the same places and ids, which
the saved game keeps. Placing them takes about 0.15 s at start-up.

**What, and how each plays** (a start marker, then E; the panel shows the objective, the
time and the best; money at the end; best times and scores saved per place):

| Kind | Where | How it plays |
| --- | --- | --- |
| Street race, circuit, time trial | city, suburbs, everywhere | activities.js's gates, medals and best times; the route is walked along the roads from the marker when it is first started (a seed per place, so always the same); circuits come back to the start, time trials go 1.6 to 2.6 km to a far finish |
| Race series | per county | every street race, circuit and time trial of a county with a medal: $10,000 (progress shown after each race) |
| Drag strip | straight country roads | 400 m from a standing start, three gates |
| Off-road and dirt-bike trails | Cedar Fork's fields, woods and tracks | gates over open ground, or along the dirt tracks |
| Boat race | the coast, Harlow Lake, the Cedar River | a loop of gates on the water (a boat or a jet ski) |
| Air race, flight school | the airport, the Airfield, the airstrip | rings in the sky (an aircraft); the school has four lessons (take off and climb, a low pass, once round the field, land and stop), each passed with a medal; all four: a pilot's licence and $5,000 |
| Stunt jumps | straight roads | forty more ramps (sixty in all), the unique-jump bonus as before; on the map, dimmer once done |
| Deliveries | as there were | the delivery jobs of activities_county.js |
| Taxi, tow yard, paramedic, fire callouts, refuse depot, bus depot | everywhere (the depots in the city and the suburbs) | the service jobs of jobs.js, started in the service vehicle parked at the place: see "Jobs and street encounters" below |
| Bounty | everywhere | a wanted man is seen 160 to 380 m away; by the place he runs, drives off in his car, or fights back with two friends (below) |
| Rampage | city and suburbs, on foot | a marked gang comes at the player and only the gang counts: with a submachine gun, with a bat only, from a car, or with petrol bombs (below) |
| Encounters | everywhere | start by themselves as you pass (driving or walking, by the kind; not with stars, in a mission or another activity, not within 110 s of the last one, and three times in five that a place is passed): eight kinds (below); four minutes before the same place comes back |
| Car meet | malls, petrol stations, truck stops, avenues | the judges rate the car you drive in (power to weight, tuning, finish, damage), $8 a point |
| Shooting range | country and industry | the gun shops' range hall (sixty seconds), from anywhere |
| Basketball, pitch and putt, tennis, fishing | by their places | a bar runs up and down; E stops it on the green part: free throws; six shots at the pin; a tennis rally; fishing: cast, then reel five times (the fish and its weight; best weight kept) |
| Bars, night clubs, gyms, bowling alleys, arcades, cinemas | by their places, in the nearest building that suits | rooms to walk into, with their own games in 3D: darts and pool, dancing in time with the tune, the bench press, treadmill and punch bag, ten-pin bowling, two arcade cabinets, three films (see "The going-out places as rooms" below). A place with no building near that suits keeps the old game with the meter at its marker |
| Hunting stand | Cedar Fork's woods | hunting.js's hunt (the rifle, the way to the nearest deer or boar); sell the bag here or at a cabin |
| Hidden packages | one in every square kilometre of land | walk over it: $250; the map's blip is up to 70 m from the box; all of them: $25,000 |
| Postcards | one in every square kilometre that had none | as the others (shown on the map within 300 m) |

**On the map.** New kinds of place for the legend (each a switch, with its name and
count in the tooltip): Off-road trails, Boat races, Flying, Stunt jumps, Jobs, Bounties
and rampages, Encounters, Car meets, Sports and games, Bars, clubs, cinemas, Fishing,
Hidden packages (races, taxi ranks and hunting go in the kinds there were), and their icons;
and Service vehicles (jobs.js: the vehicle of each job where it stands, free to take).
With hundreds of places, the big map zoomed right out draws them as smaller dots, and
their icons as it is zoomed in.

**Cost.** The start markers are one ring and one beam drawn as instances (one draw call
each, none when nothing is near): rings within 230 m (at most 48), beams within 900 m
(at most 96), refilled four times a second from a kept list, with no new objects. The
ramps (within 450 m, two draw calls for their two materials), the packages and the
postcards (within 150 m, one each) are instances too. The maps' list of places is the
places' own blip objects, pushed ten times a second. Their programs are compiled behind
the loading screen with the rest (the meshes are in the scene from the start). Measured
with `node web/test/activitymap.mjs --cost 1` (lite build, Low, software rendering on the
shared build machine; the frame drawn at the city street only; "can add" counts the
instanced meshes with something in them there; the maps' list is every system's places,
the new ones among them; the shader programs were 109 at all three places, none compiled
in play):

| Place | frame draw calls with the new markers / without | draw calls they can add here | rings, beams, ramps, packages, postcards drawn | their update, ms a frame | refresh, ms (4 a second) | the maps' list, ms (10 a second) |
| --- | --- | --- | --- | --- | --- | --- |
| city street (Bayfront) | 127.0 / 124.8 | 2 | 1, 8, 0, 0, 0 | 0.001 | 0.007 | 0.13 |
| suburb (Maple Glen) | not drawn | 3 | 0, 4, 1, 0, 0 | 0.000 | 0.008 | 0.20 |
| country (Golden Plains) | not drawn | 2 | 1, 3, 0, 0, 0 | 0.001 | 0.008 | 0.13 |

At most six draw calls in all (rings, beams, two for the ramps, packages, postcards), and
no shadow draws but the ramps' (with shadows on).

**Saved** in `game.progress`: `acts` (per place: how often, and the best time or score;
`l` the lessons passed at a flight school), `packages`, `series` (per county, the races
with a medal), and as before `races` (best times; the new races under `m` and the place's
id), `postcards` (the new ones 300 and up) and `stunts` (the new ramps 100 and up).

**For other code.** `game.activities.map.sites` (`{ id, kind, x, z, name, county, district }`),
`.packages`, `.cards`; `game.activities.addRamps(list)`; `activities.onRaceFinished(race,
medal, time)`; an activity object may have `onEnd()`, called by `endActivity`; a person of
`ai/peds.js` with `mission` set is kept up to 900 m from the player.

**Tests.** `node web/test/activitymap.mjs` counts what the maps show per square kilometre
by county, as the big map gets it when a game has just started (`--strict 1` fails on an
empty land square or a county under its target); `--play 1` plays one of each kind
through by script (started at the place nearest the start, its objective met by moving
the player or the car, the money and the saved best checked; `--kinds a,b` for some);
`--cost 1` measures draw calls and script time. `node web/test/districts.mjs` checks the
placing in node.js: each county's share, no land square without a new place, every kind
somewhere, the same places and ids twice.

Before and after (the big map's places when a game has just started; a land square is a
square kilometre at least a fifth land):

| County | land squares | before: per km2 | before: empty squares | after: per km2 | after: empty squares | after: fewest in a square |
| --- | --- | --- | --- | --- | --- | --- |
| Meridian | 44 | 2.63 | 19 | 7.67 | 0 | 2 |
| Brightwater | 48 | 0.37 | 40 | 4.45 | 0 | 1 |
| Cedar Fork | 45 | 0.65 | 31 | 3.64 | 0 | 1 |

(After: one of the places in each square is its hidden package. All the places on the
map when a game has just started: 147 before, 631 after; 858 with the second round of jobs and
encounters and the 107 service vehicles of the next section.)

**Limits.** (Bars, clubs, gyms, bowling alleys, arcades and cinemas are rooms now: "The going-out places as rooms" below.) (The towing, the
fire callouts, the car chase and the rampage, which were simplified here, are now played
with the game's own systems: next section, with its own list of limits.) The games and races were played through by script
(the player or the car moved to each objective), not by hand; frame rates on a real
graphics card were not measured.

### Jobs and street encounters (`game/jobs.js`, `game/encounters.js`, `game/jobkit.js`)

The service jobs, the encounters, the bounties and the rampages are played with the
game's own vehicles, people, police, fire and animals. `jobkit.js` holds the working
parts they share (the tow hitch, the water jet, a driver for a real car, patrol cars
after another car, hostile people, the arrow over a target), `jobs.js` the bases, the
shifts and the seven jobs, `encounters.js` the eight encounters, the bounties and the
rampages, `jobtests.js` their scripted play for `activitymap.mjs --play 1`.

**How a job starts.** Each job has a vehicle, and the vehicle stands at the job's base:
beside the marker of every tow yard, paramedic station, fire station, taxi rank, refuse
depot and bus depot that `actsites.js` places, at the three counties' hospitals (an
ambulance), at the taxi ranks of the world's own spots, and at the police stations (a
patrol car). 107 bases in all; within 240 m the vehicle stands there as one of the parked cars'
instances, within 42 m it is a real car, free to take (F), and it is a parked one again
when the player has gone (taken somewhere else and left, it is fetched back when nobody
is near, as `fleet.js` does with its boats and aircraft). On a country road it stands
on the verge. In the driver's seat the screen
shows the key: **E: start a tow shift** (or a paramedic shift, fire calls, a taxi shift,
a rubbish round, a bus route, look for offenders). The same vehicle taken from the
traffic works as well. The jobs' markers still start them: in the service vehicle, E at
the marker starts the shift; in anything else E says which vehicle to take (a taxi
shift at a rank takes any car, as it always did). During a shift E ends it, except
where E has something to do (hook, set down); leaving the vehicle for 40 seconds ends
it too, and so does being knocked out (an encounter ends the same way).

| Job | Vehicle | How it plays, step by step |
| --- | --- | --- |
| Tow | Hino 258 Wrecker (a boom and a wheel lift; new in the catalogue) | A breakdown 240 to 550 m away (a real car, bonnet up, steaming, its driver waving). Back the truck up to either end of it (S); when the tail is within three metres and the truck is slow the screen offers **E: hook it up**. The car is lifted by that pair of wheels and follows the truck as a trailer does. Drive it to the yard; stop in the ring; **E: set it down**. Pay: the distance and the time left, less $600 for every unit of damage the towed car took on the way (what it hits dents it) |
| Paramedic | Ford E-450 Ambulance (the Sprinter ambulance too) | Someone has collapsed 220 to 500 m away and lies on the pavement. Stop within 12 m: the patient is lifted on a stretcher, carried to the back doors and slid in (3.4 s; the camera steps back to watch; the ambulance is held still). Then the nearest hospital (or paramedic station, if much nearer) with the siren on, against a health bar: it falls slowly by itself (faster at higher levels and when the clock has run out), by 85 points for a unit of crash damage, and while the ambulance is thrown about (over 11 m/s2). At zero the patient is lost and the shift ends. Pay grows with the health left |
| Fire | Pierce Pumper (a water cannon on the roof) | A car at the kerb, the front of a building or a field burns (in turn, where there is one near a call): the flames, glow, smoke and crackle are `crime/fire.js`'s own pooled ones, lit by the job and not as a crime. Hold the **left mouse button** (or H) in the engine: water is thrown from the cannon along the camera's line (turn and tilt the camera to aim) and what burns within three metres of where it lands goes out in about a second and a half. Left alone the fire spreads every four to nine seconds (quicker at higher levels), a burning car explodes after 75 seconds, and fifteen burning spots end the shift. The cannon works at any time, on any fire |
| Taxi | Toyota Camry Taxi (a quarter more fare), or any car | The fare waits at the kerb and waves; stop beside them: they walk to the passenger door, open it, get in and shut it (`carseq.js`), then name the place, aloud and in the subtitle. A bar shows how smooth the ride is (crashes and hard braking or cornering spoil it). At the drop-off they get out and pay: the fare by distance, and a tip for a smooth and quick ride |
| Rubbish round | Mack Refuse Truck | Four to nine lots of sacks stand on the pavement (drawn as instances): stop beside each (within 8.5 m) while they are thrown in, one sack about every half second; then back to the depot to tip the load |
| Bus route | Meridian Transit City Bus (the other buses too) | Three to eight stops 180 to 340 m apart, each with one to three people waiting (made as the bus comes near). Pull up: the door opens, they walk to it and are aboard, some get off and walk away. Pay per fare and for every stop reached by its time on the timetable |
| Patrol | Ford Police Interceptor (any police car) | Not while wanted. A call comes after a few seconds: a real car flees 110 to 240 m away with an arrow over it. Stop it: ram it until it gives out, box it in (it stands still beside you for three seconds), or shoot two of its tyres; the driver gets out with his hands up. From level three other patrol cars join in, driven by the police AI with the offender as their quarry. If it gets 520 m away or the clock runs out the shift is over |

**Levels and rewards.** Every call done is a level: the pay rises by 12 per cent a level
and the clocks tighten by 3.5 per cent a level (down to three fifths). Kept per job: the
highest level finished in one shift (shown with the key: "best: level 4"), the levels
finished in all, how many in each county, the most earned in a shift. Finishing level
ten in one shift pays $2,000 once and gives, for good:

| Job | For ten levels in one shift |
| --- | --- |
| Tow | damage to a towed car costs half as much |
| Paramedic | getting into an ambulance restores health and gives 25 armour |
| Fire | the water cannon puts fires out twice as fast |
| Taxi | tips are doubled |
| Rubbish round, bus route | a fifth more pay |
| Patrol | half as much again for every offender |

A tow truck outside a shift can hook any car that stands with nobody in it (**E: hook
the ...**, E again sets it down). Getting into a car that is on the hook sets it down
first, and so does starting a tow shift: the hook is then for the calls.

**Encounters.** The encounter places of `actsites.js` (135 of them: 39 chases and drunk
drivers, 18 lifts, 31 breakdowns, 17 fights, 15 lost dogs, 11 loose animals in Cedar Fork
only, 2 robberies by the shops) are plain data until the player passes within 45 m,
moving, for three seconds: driving for a chase, a drunk driver, a lift and a breakdown,
walking for the others. Never in a mission, during another activity or with stars, and
not within 110 seconds of the last one; three passes in five start it (the other two leave
the place quiet for a minute and a half), and a place is quiet for four minutes after its
encounter.

| Encounter | How it plays |
| --- | --- |
| Car chase | A real car is put on the road ahead and flees: its driver follows the roads, takes at each junction the road that leads away from the player, swerves round walls and cars, backs off when stuck. One or two patrol cars are put behind it and driven by the police AI's own `driveUnit` with the fleeing car as its quarry, sirens on. Stop it (ram it until its damage is past 1.1, hold it still beside you for three seconds, or shoot two tyres): the driver gets out with his hands up, the police pay $500 and more. Ram a patrol car and they are after you instead |
| Drunk driver | A car weaving slowly along the road (the same driver, drunk: slow, steering in and out). Get in front of it or nudge it to a stop |
| Robbery | The keeper stands at the shop's door shouting "Stop! Thief!"; the robber runs. Run into him, knock him down or shoot him (no crime: he is fair game) and he drops the bag. Walk over the bag, then either take it back to the keeper (a reward: $150 and a quarter of the takings) or walk 130 m off with it: the takings are yours, with a star and "Handling stolen goods" on the record |
| A lift | Someone waves at the kerb. Stop: they walk up and get in, say where, and talk on the way (four lines, heard and in the subtitles; eight different conversations: see Dialogue). Drop them off 0.5 to 1.4 km away for a fare |
| Breakdown | A stranded car, bonnet up, its driver waving. Pull up: the driver asks for a push to the lay-by fifty metres on (push the car with yours; its handbrake comes off), or, if you came in a tow truck, hook it and take it to the nearest tow yard |
| Street fight | Two people trade blows on the pavement. Walk up, **E: break it up**: half the time they stop (a small reward from a shopkeeper), half the time one of them turns on you: knock him down. Left alone for forty seconds, one goes down and the other runs |
| Lost dog | A dog with a collar, by itself. **E: call it**, and it keeps to your heel while you walk (not in a car) to its owner 110 to 220 m away, who is on the map |
| Loose farm animal | Cedar Fork: a cow, a sheep, a goat or a pig on the road. **E: shoo it home**: it trots to its field (the nearest pasture or field) while you walk within 28 m behind it, and stops to graze when left |

The animals are returned and never harmed for the reward (the game's own rules for
harming an animal apply as everywhere).

**Bounties** (E at the marker, on foot or in a car): the target is seen 160 to 380 m
away and has an arrow over him. By the place, he *runs* when you come within 30 m; he
*drives off* in the car that waits beside him (a real fleeing car: stop it as in a chase,
then he gets out and runs); or he *fights*: he and two friends come at the player with
fists and a bat (in Cedar Fork the target has a pistol). Bring him down for the bounty.

**Rampages** (E at the marker, on foot): a gang of marked people comes at the player,
four at a time from all round, with fists, bats and (not in the bat-only variant) a
pistol among every three. Only the gang counts; anyone else brought down is the crime
it always was. By the place: with a submachine gun (the dead count), with a bat only
(knocked down counts, and only with the bat in hand), from a car (those run down
count), with petrol bombs and grenades (six bottles and four grenades are handed out).
Eight to take down in the city, six in the suburbs, in 70 or 100 seconds.

**The law.** Whoever a job marks (`ped.fair`: a robber, a bounty, the gang, a man who
turned on you) can be shoved, shot or run down without that being reported as an
assault on a bystander; firing a gun in public is still heard as it always was.

**For other code** (`game.jobs` is `J`, `game.encounters` is `E`):

    J.begin(job, vehicle, site)      J.startAt(site)       J.jobOf(vehicle) -> 'tow' ... or null
    J.rec(job) -> { lv, n, c: [per county], best, r }      J.perk(job)      J.summary()
    J.hitch.canHook(truck, car) / .attach(truck, car, 'front' | 'rear') / .detach()   // any truck, any car
    J.spray(vehicle, dt)             J.hostiles.add(ped, 'fist' | 'bat' | 'gun') / .remove(ped) / .clear()
    J.marks.add(x, y, z, colour)     // an arrow for this frame (between J.marks.begin() and .end())
    E.start(site)    E.startBounty(site)    E.startRampage(site)    E.ready()
    new Pursuit(game, car, { mode: 'flee' | 'drunk', vmax, lose, hold })   // jobkit.js: update(dt) -> 'run' | 'stopped' | 'lost'
    new Driver(game, car, { mode, vmax, threat })    new Patrols(game).send(car, n)

If `game.phone` is there (another piece) the calls are also sent as texts from
"Dispatch", and a contact "Dispatch" puts the nearest job's vehicle on the map.

**Cost.** Nothing is made in a frame: the vectors are kept, the lists refilled, the
panel's text is rebuilt five times a second. The arrows over targets are one instanced
mesh (at most 24), the sacks one (at most 40), the stretcher one mesh, the tow lift two
small meshes shown only with a car on the hook; the water is particles of the gun
effects' own pool and its spray their puffs, the flames `crime/fire.js`'s. Their meshes
are in the scene from the start, so their programs are compiled behind the loading
screen. Measured with `node web/test/jobs.mjs cost` (lite build, Low, software rendering
on the shared build machine, a city street):

| What | Cost |
| --- | --- |
| Shader programs | 109 before play, 109 after a tow shift and a fire call: none compiled in play |
| `jobs.update` with no job on (every frame) | 0.0006 ms |
| The 107 bases looked over (once a second) | 0.001 ms |
| Their places for the maps (ten times a second) | 0.03 ms |
| A base's vehicle further than 42 m away | one of the parked cars' instances (`ai/parked.js`: a draw call or two for all cars of a model, shared with the street's parked cars) |
| A base's vehicle within 42 m (a real car to get into) | 21 draw calls (109 with the tow truck, 88 without, at the same place), as any car that is driven |
| A tow shift with a car on the hook | 0.02 ms a frame (the shift and `jobs.update`); 2 draw calls for the lift, 1 for the arrow while the car is looked for |
| A fire call with the cannon on it | 0.04 ms a frame; no draw call of its own (the flames and their glow are `crime/fire.js`'s two, the water the gun effects' particles) |
| Stretcher, sacks, arrows | 1 draw call each while shown |

A base's vehicle is made into a real car only when its body is ready (grown in the
worker from 120 m away), so getting near one does not grow a body in a frame.

**Saved** in `game.progress.jobs` (per job: `lv`, `n`, `c`, `best`, `r`), with the
rest of the progress; the bests of bounties, rampages and encounters stay in
`progress.acts` by place. A save without `jobs` loads as before.

**Tests.** `node web/test/activitymap.mjs --play 1` plays every one of them through its
real steps by script (`jobtests.js`: into the vehicle at the base, the wrong car
refused at the marker, the key, the hook and an arc with the hook's error, the overlap
with the truck and the towed car's turn per frame checked, the stretcher, the fire
left to spread and then put out by aiming the camera with the fire button down, the
fare walking to the door, the offender's tyres, every way of a bounty and a rampage, a
bystander not counted...). `node web/test/jobs.mjs` plays them on screen with the keys
a player uses (F to get in, E, S to back up, W and A to drive round a corner with the
car on the hook, Space, the mouse button for the water) and takes the pictures
`web/test/shots/jobs_*.png`; `jobs.mjs cost` measures the table above.

**Limits.** The towed car is moved by hand, not by the solver: it has no weight on the
truck (the truck drives as if empty), it does not swing out or roll over, and a wall it
is dragged along dents it but does not hold the truck back. The hook can be offered and
taken at up to 3.5 m/s, so a careless reverse still shunts the car first. The patient
is carried by nobody: the stretcher moves by itself to the doors. The water jet is the
gun effects' particles, which do not collide with anything; where the water lands is
worked out along the middle of the jet, so drops can be seen passing a thin obstacle
that the water is counted as hitting. A building front on fire is flames and smoke on
the wall: the building is not damaged (the fire of an arson still does that). With a
gamepad the cannon is on the horn button only during a fire shift. The fleeing driver
knows the roads, not the traffic lights, and does not leave the road to cut a corner;
the drunk driver does not crash by himself. People on the bus and in the refuse truck
are not shown inside. A dog follows only someone on foot. The rewards for ten levels
are small and are not shown anywhere but in the notification that gives them. Car meets
were not changed. Frame rates on a real graphics card were not measured.

### Street events and reputation (`game/events/`, `test/street_events.mjs`)

Things happen round the player without a mission. Every two seconds the director
(`events/index.js`, `game.street`) may start one, if the setting allows it (**Settings, Game,
Street events: Off / Few / Normal / Many**), nothing else is going on (no mission, heist, race,
job, phone call, cab booked on the phone, cut-scene, burglary, stars, building interior) and the
gap since the last one has passed (Few 300 s, Normal 140 s, Many 55 s; one at a time, two on Many;
after loading a game the first waits 300, 150 or 60 s). A mission, race, job or cab ride
starting ends a running one. It picks a kind
that fits the place (the city, the Miami quarter, the suburbs, the Keys, the Everglades, the
rural county), the hour, the weather and whether the player walks or drives, and puts it 25 to
110 m away: a line on screen, a notification, an orange blip ("Street events" on the map) and an
arrow over whoever it is about. Near enough, the hint offers the choice: **E** or **G**; walking
or driving away is the third. An event not taken up is dropped 380 m away or when its time is up.

| Event | Where | E | G |
| --- | --- | --- | --- |
| Store robbery | city, Miami, suburbs, Keys | stop it (the robber turns his gun on you) | join in (your cut, a robbery on the record) |
| Crash, someone hurt | any road | call an ambulance (the phone) | drive them to hospital (they get in) |
| Police chase | driving | join it (stop the getaway car) | block the police (one star; the driver pays) |
| Street race | driving, slow, at night most | race for a bet to a ring | wave them off |
| Ride wanted | driving | give the ride (timed; a tip) | drive off |
| Bag snatch | on foot | (catch the thief, pick up the bag) give it back | keep it (a crime) |
| Breakdown | driving | push it to the ring | rob the driver (a crime) |
| Gang fight | city, Miami, night most | call the police | wade in (a feared player: they back off) |
| Lost tourist | on foot, Miami, Keys, city | help them | send them the wrong way |
| Hit and run | city, Miami, suburbs | chase the driver | stay with the victim (the phone) |
| Armoured van robbery | city, Miami, by day | stop the robbers | grab the cash (a robbery) |
| Gator on the road | the Everglades | move it along | take a selfie (it may snap) |
| Boat in trouble | the Keys | call the coast guard | go out to it (within 12 m) |

**Reputation** (-100 to 100, `game.progress.street`, saved with the progress): Hero from +25,
Feared from -25. A hero is thanked by passers-by, gets 10 % back in the stores and is let off
speeding and car-theft reports half the time; gangs come at a hero all at once. A feared player
makes people back away, gets 5 % back from nervous cashiers, has every car theft reported, and
gangs back off. The town posts in the feed about what the player did. Shown in the phone's
**Street** app, the Stats app and on the pause screen.

    game.street.force(kind)   game.street.active   game.street.rep / .tier / .label()
    game.street.addRep(d, why)   game.street.busy()   game.street.cost

**Cost** (`street_events.mjs cost`, lite build, software rendering): 0.004 ms a frame with
nothing running; 0.04 (crash), 0.07 (gang fight) and 0.17 ms (police chase: the police AI driving
two patrol cars and the getaway car) on average with one running.

### The going-out places as rooms (`game/venues.js`, `venue_games.js`, `venue_arcade.js`, `venue_films.js`)

Bars, night clubs, gyms, bowling alleys, arcades and cinemas are places the player
walks into. `actsites.js` still chooses where they are (the same places and ids as
before, so saved bests carry over); `venues.js` gives each one a building, the
interiors furnish it, and the games are played in the room in 3D.

**Which building.** Once a second, each place of these kinds within 300 m of the player
that has no building yet takes the nearest one within 170 m that suits, by the record
alone (as the gun shops and the car dealers get theirs: `places.set`): big enough for
the kind (a bar 7.5 x 8.5 m, a club 10 x 10.5, a gym 8.5 x 9.5, a bowling alley 6 x
12.8, an arcade 7 x 8.5, a cinema 8.5 x 13.5), not a petrol station, silo, car park,
hotel or hangar, not the player's home, not another special place, not a wreck; a
shop front, one storey and a floor near the wanted size score best. The place's marker
then moves to the pavement outside that building's first door, its ring is not drawn
any more (the beam of light stays, and the dot on the maps), and standing there says
what the place is, or why the door is shut. A place with no such building near (it
happens in the country) keeps its old game with the meter at its marker.

**The rooms** (`world/interiors/floorplan.js`: `vbar`, `vclub`, `vgym`, `vbowl`,
`varcade`, `vfoyer`, `vhall`; the furniture is in `props.js`). Unlike the other rooms
they are laid out from the way in, not by chance: across the room and into it from the
wall with the first door.

| Kind | What is in the room | Who is there |
| --- | --- | --- |
| Bar | the counter with bottles behind it, a till and three stools; a dartboard on a stretch of wall without a window, its throw line 2.37 m in front; a pool table; round tables with stools, booths, neon | the bar keeper, drinkers on stools, someone by the pool table |
| Night club | a dance floor of 36 lit tiles with six beams sweeping over it, the DJ's booth and speakers at the far wall, a bar at the side, booths, neon; the lamps are low | the DJ, the bar keeper, six dancers; a doorman outside |
| Gym | a row of treadmills at the far wall, weight benches down one side, punch bags down the other, mats, dumbbells, lockers, the trainer's desk | the trainer, a runner, a lifter, a boxer |
| Bowling alley | up to six lanes the long way of the hall, each with its approach, pins, pin setter and score board; ball returns between them; sofas behind; a counter | the keeper, a bowler, someone watching |
| Arcade | cabinets along both side walls (and back to back down the middle of a wide room), the two nearest the door on the left playable; a counter | the keeper, three players |
| Cinema | a foyer (the ticket counter, a popcorn stand, posters, a sofa) and through a doorway the hall: the screen on the far wall, rows of seats | the ticket seller, a few people seated |

How many people there are follows the quality as in every building (`interiors.js
TIERS`: 1 at Very low, 3 at Low, up to 14); the keeper is placed first.

**The games** (E at the thing; every game shows its keys at the foot of the screen; X or
Esc stops it at any time; the room goes on behind it, its people, lights and music; the
street outside stands still as it does while a shop's window is open):

| Game | Where | How it plays | Pays, and what is kept |
| --- | --- | --- | --- |
| Darts, 301 down ($5) | the bar's dartboard or its line | The mouse (or WASD) moves the aim over the board; the hand sways all the time (more after a drink); click, E or Space throws. Three darts a turn, twelve turns. Twenty sectors with doubles and trebles, bull 50, outer bull 25. Going below nothing is a bust: the turn's darts do not count. | $80 in 12 darts or fewer, $50 in 18, $30 in 27, else $15. Fewest darts per place (`d`). |
| Pool ($5) | the bar's table | The mouse (or A, D) turns the cue; hold the mouse button or Space and the power rises and falls; let go to shoot. Seven balls as circles on the cloth: friction, cushions, ball against ball, six pockets. Pot all six colours; the white in a pocket costs a shot. Thirty shots at most. | $60 in 7 shots or fewer, $35 in 10, $20 in 14, else $10. Fewest shots (`p`). |
| Dancing | the club's floor | Notes fall in four lanes (A, W, S, D or the arrows) and meet the line on the beats of the tune that is playing (the radio's own clock: Neon Daydream FM, 124 beats a minute); 28 notes. In time within 0.085 s: perfect, $6; within 0.17 s: good, $3. | The tips; an hour passes, as before. Best tips (`b`, the old record). |
| Bench press, treadmill, punch bag ($10 each) | the gym | The same falling notes: Space for each of twelve reps, ever quicker; A and D in turn for forty steps; A, W, D for 24 punches. Each hit costs breath, each miss more; breath comes back slowly; out of breath ends the set. | Health; a clean set (three quarters in time, not out of breath) gives one point of strength, at most two a game day per character, ten in all. Strength gives more breath (55 + 4.5 a point). Most reps (`b`, the old record), steps (`r`), hits (`h`). |
| Bowling, ten frames ($8) | a lane | A, D move along the foul line, the mouse sets the line (drawn on the lane), hold the mouse button or Space for power and let go; while the ball rolls A and D give it spin, which bends its path more the further it has gone. The ball and the ten pins are discs that knock each other on; a pin that is hit hard enough goes over and sweeps the others. A ball in the gutter stays there. Scored by the rules: strikes, spares, three balls in the tenth. | $1.50 for every point over 70. Best score (`b`, the old record). |
| Dockside Dash, Star Courier ($2) | the arcade's two free cabinets | Drawn on the cabinet's own screen. Dockside Dash: steer down a quay road among cars that come ever faster (W, S for speed), take the crates; three cars. Star Courier: move and fire at waves of drones that weave down the screen; three ships. | Tickets swapped for money ($1 for 50 points, $40 at most). Five high scores a game (in the save), best score per place (`b`). |
| A film ($12) | the cinema | Buy a ticket for one of three films at the counter, sit down in the hall (E at a seat): the lights go down and the film plays on the screen, drawn by code twelve times a second (a title card, three scenes, the end: The Last Lighthouse, Gravel and Gold, Neon Rain; 42 s each). Two game hours pass over the length of the film. E or a step gets up and leaves at any time. | Counted per place. |

**Drinks, doors, hours.** At a bar's or a club's counter: beer, whisky, rum and cola
(lemonade and coffee too). A drink goes to the head for a minute (more drinks: longer,
up to two and a half minutes): the camera sways, the darts hand sways more, and a
driver who has had one is noticed by the police after six seconds on the move (one
star; again after twenty seconds if it goes on). Coffee shortens it. Opening hours: bar
11:00 to 02:00, club 16:00 to 05:00, gym 06:00 to 22:00, bowling alley and arcade 10:00
to midnight, cinema 11:00 to midnight. Outside them the doors are locked and the marker
says when the place opens. The club costs $15 at the door from 20:00 (E at the door or
at the marker; good until the morning), and its doorman lets in nobody the police are
looking for. A player who is inside is never locked in. Kicking a locked door in is
burglary, as anywhere.

**The club's tune.** The club plays one of the radio's stations (Neon Daydream FM). On foot
within 45 m of an open club it is heard low and muffled (the radio's own lowpass shut
to 240 Hz), inside it is loud; the reverb is the room's (`audio/spaces.js`, set by the
interiors as for every room). The car radio comes first when the player is in a car.

**Saved.** In `game.progress.acts` as before, per place: `n` how often, `b` the best
score (the same field the meter games wrote: bowling points, arcade points, gym reps,
club tips, so old bests are still there), and new `d` (darts), `p` (pool shots), `r`,
`h` (treadmill, punch bag). One new top-level key in the save, `venues`: `{ str: { who:
points }, day: { who: [game day, gained that day] }, hi: { dash: [...], courier: [...] },
drunk }`. A save without it loads (nothing earned yet); nonsense in it is ignored.

**Cost.** Nothing is made per place. A venue's room is furnished by the interiors'
own steps, only when its building is one of the few open round the player. The new
furniture is drawn as every other kind is (one instanced mesh per kind, shared by all
open buildings). What moves is five instanced meshes made once behind the loading
screen (balls, pins, darts, a glowing box and a plain box) and filled only in the room
the player is in: the club's 36 tiles, six beams and six spots are 48 instances of the
glowing box, one draw call; ten pins one, the balls one. The dartboard, the two playable
cabinet screens, the cinema screen and the lettering over the door are five planes with
a canvas each, moved to the room the player is in; a canvas is drawn on only when what
it shows changes (a cabinet's while its game is played, the cinema's twelve times a
second during a film). Everything is drawn with the interiors' furniture material and
the plain textured material of the door signs, so no shader program is added. The games
keep their state in typed arrays and make no objects per frame; the panel's text is
written five times a second, the falling notes are moved by the browser (one element
made per note).

Measured with `node web/test/venues.mjs --quality verylow` (the lite build, the Very
low preset, 960 x 540, software rendering on the shared build machine; the frame as seen
from just inside the door with the HUD off, and from the pavement outside the same door;
"own" is what the room draws that an ordinary shop would not: the moving meshes and
canvases, and the kinds of furniture that are new, one draw call each):

| Room | frame draw calls in the room | from the pavement outside | own: moving meshes and canvases + new kinds of furniture (of the kinds drawn) | things | people | venues' update, ms a frame |
| --- | --- | --- | --- | --- | --- | --- |
| Bar | 76 | 75 | 2 + 3 (of 12) | 15 | 3 | under 0.01 |
| Night club | 73 | not measured | 2 + 0 (of 9) | 18 | 3 | 0.05 (the lights) |
| Gym | 82 | 88 | 1 + 5 (of 10) | 19 | 3 | 0.02 |
| Bowling alley | 72 | 77 | 1 + 6 (of 13) | 43 | 2 | under 0.01 |
| Arcade | 81 | 94 | 3 + 2 (of 8) | 47 | 3 | 0.02 |
| Cinema, the foyer | 77 | 85 | 2 + 4 (of 12) | 54 | 3 | 0.02 |
| Cinema, the hall | 65 | 85 | 2 + 2 (of 4) | 54 | 3 | under 0.01 |

All under the Very low budget of about 100 draw calls, and at or below the street
outside. A game's own frame (script, the average and the longest of a whole game):
darts 0.09 / 8.4 ms, pool 0.04 / 3.9, dancing 0.02 / 2.2, bench press 0.02 / 2.4,
treadmill 0.02 / 4.9, punch bag 0.02 / 1.3, bowling 0.06 / 2.4, the arcade games 0.11
to 0.13 / 3.1 (the longest is the first frame of a game: its panel and lanes are made
then). Giving a place its building: 1.5 to 6 ms, once a place. Coming to a room (the
canvases are drawn one a frame after that): 1 to 6 ms in the four-a-second pass. The
interiors' own steps for these rooms: plan 0.1 to 0.5 ms, furnish 0.9 to 4 ms (8.7 once,
with a second run on the machine). Shader programs: 109 when play starts and 109 after
every room and game, the same as before this piece (it adds none to the loading
screen either). Not measured: a real laptop's frame rate (there is none here).

**For other code.** `game.venues.sites` (the places of these kinds, each with `venue`
once it has its building: `{ id, x, z, door }`), `.rooms` (building id to the furnished
room), `.cur` (the game being played), `.strength(who)`, `.drunk` (seconds),
`.open(kind)`, `.why(site)` (why the door is shut, or ''), `.serialize()` / `.load()`.
A venue's building has `B.special = { kind, name, venue: true, site }`. If the property
piece is in the game (`game.property.list()`), a club the player owns within 30 m of
its door lets him in free.

**Test.** `node web/test/venues.mjs` (`NH_SHOTS=dir` for pictures, `--kinds bar,club`
for some): walks into one of each kind and plays every game to its end with the real
keyboard and mouse (the games that go by the clock with the game's time slowed, since
the test machine draws a few frames a second), and checks the drink, the police after
it, the fee, the doorman, the hours, the scoring of bowling by the rules, the save.
`activitymap.mjs --play 1` plays one of each kind by script (`venues.selfTest`).

**Limits.** Esc stops a game, but a browser that holds the mouse uses the first Esc to let it go: X always works. The strength a day and the club's paid door go by time played, not by the clock that a film or a sleep moves on. A film left early still uses up its ticket. Where a building stands on a slope the land can come up through the floor, as in any building there; a flat site is preferred. The dartboard and the bar's furniture do not know where the room's inner
stair core is beyond keeping clear of it: in a building of several storeys the core
stands in the room. A venue takes whatever building is nearest that is big enough, so a
bar can be in what looks like a house, and where the walls are shop windows the room is
seen from the street. Pool is six colours and a white, without the rules of a real
frame (no order, no black). Bowling's pins are discs that tip over, not bodies that
tumble: pins do not bounce off the side boards. The two arcade games are small. The
films have no sound. The people in the rooms do not play against the player. Strength
gives more breath in the gym and nothing else. The other people's cabinets and the
pins of the other lanes do not move.

### More things to do: the beach, street life, odd jobs, the off-road park, the raceway (`game/sidelife.js`, `sidesites.js`, `sidescene.js`, `vehicles/atv.js`)

About ninety more places, chosen by rule (`sidesites.js`, plain data that node.js runs as
`actsites.js` is) and added to the map's own list after its places, with ids from 7000 (so
every old id and saved best stays where it was). Each has the same start marker, the same
blip on the big map, the minimap and the phone's Map, and its best score saved per place in
`game.progress.acts` (`n` how often, `b` the best). Four new switches in the map's legend:
The beach, Street life, Odd jobs, Off-road and raceway. What was there already is not
made twice: the gym's games, the club's dance floor, darts and pool in bars, the two arcade
games, the car meet's judges, basketball free throws, tow callouts (jobs.js), the
barbers and tattoo parlours (style.js, on the map as before).

**Where** (no coordinates are named; the same seed gives the same places):

| Group | Where | How many (this map) |
| --- | --- | --- |
| Beaches | land 0.6 to 2.8 m above the sea with open sea in front (deep 160 m and 320 m out) and sand both ways, a road within 300 m; the beach and Art Deco districts first; 1.6 km apart | 4 beaches, five places each |
| Off-road parks | the flattest open field of Cedar Fork (9 m of rise at most over 300 x 186 m), its road 100 to 410 m off | 2 parks, three places each |
| Raceway | the flattest open field of Brightwater or Cedar Fork of 600 x 372 m (14 m of rise at most) | 1, two places |
| Street life | food: every second square kilometre of the city, every third of the suburbs, 600 m apart; buskers in the centres; car washes by the roads of the suburbs and the city | 29 food stands, 5 buskers, 8 car washes |
| Pick-up games | ten metres along from the basketball courts there are | 8 |
| Odd jobs | pizzerias in the centres and suburbs, pool services by villas and suburbs, valet stands on the avenues of the hotel districts | 6, 3, 2 |

The parks' and the raceway's fields are kept free of trees (`plan.js NO_TREES`, checked
where `world/lots.js` plants a tree). Placing everything takes about 0.3 s at the start.

**What, and how each plays** (E at the marker; X stops any of them; the money at the end):

| Place | How it plays | Pays, and what is kept |
| --- | --- | --- |
| Surf break | On foot. The board waits 60 m out on the swell (A, D move along the shore); a wave comes in; E when it reaches you catches it. Riding: A, D carve (points grow with the carve), Space a trick (cutback, floater, snap, aerial, roundhouse, tube ride; one each 1.4 s). The wave carries you to the beach. Three waves | $1 for 8 points; best points. Stamina and lung capacity |
| Parasailing ($60) | A boat runs a loop 280 m off the beach; you rise 36 m behind it under a canopy, A, D swing; E takes a photo of the view (six at most); after a minute you come down on the sand | $15 a photo; most photos |
| Beach volleyball | a bar runs up and down, E on the green: a kill, a lucky drop, or into the net; first to seven | $60 for a win; best points. Stamina |
| Sun loungers | two hours pass, health +30 | how often |
| Lifeguard tower | a shift of three calls: a swimmer in trouble (a figure and a ring buoy) 55 to 100 m out; swim to them, they follow you back; on dry land within 60 m of the tower: saved. 75 s a call | $90 plus the seconds left; most saved. Stamina, lung capacity |
| Food truck, hot dog stand ($8 / $5) | eat: health +55 / +35 | how often |
| Car wash ($15) | drive in: the car is held, two brushes run along it, six seconds; the dirt and dust are gone (the paint's own wear values, `car.dirt`, `car.dust`) | how often |
| Busker | E: a $5 tip (the performer waves; a little respect). G: take a turn yourself: ten notes to the beat, $4 a clean one (once a game hour a pitch) | best takings. Respect |
| Pick-up basketball | first to seven against a local: your ball, E to shoot; his ball, E to block | $50 for a win; best points. Stamina, strength |
| Fishing (every fishing spot) | a better game than the bar: cast (the power sets the distance and the size of fish), wait for the bite (pressing early scares them; three times and they are gone), strike when the float goes under (0.9 s), then reel: each tap brings in 2.2 m and tightens the line, the fish pulls back in surges (bigger fish harder); over the top the line snaps. Kinds and weights by the water: sea (snapper, tarpon, mahi-mahi, grouper), lake (bass, bluegill, catfish, crappie), river (catfish, gar, bass) | $25 a kilo; heaviest |
| Pizzeria | on the scooter parked there (the fleet keeps a Vespa at each) or any motorbike: four drop-offs 220 to 650 m apart, stop at each door; one clock for the round | $20 a pizza plus a tip for time left; most delivered. Driving |
| Pool service | three houses: drive to each, walk to the pool (drawn there), skim four clean strokes (a bar, E) before four misses | $70 a pool; most in a round |
| Valet stand | three guests: their car (a smart one) stops at the stand, F to take it, park it in the bay between the cones (90 to 220 m off), walk back for the next | $20 plus a tip that dents take away; most parked |
| Off-road park | on a dirt bike or an ATV (two of each stand by the gate): two minutes over the park's five jumps and its dirt loop; each landed jump scores its time in the air and its length | $1 for 10 points; best points. Driving |
| Motocross | two laps of the park's loop, a gate every 45 m (the race code of activities.js: medals, best time) | the race pay; best time |
| Mud pit | in a truck (a pickup waits by the pit): six gates through the mud. Mud holds back what drives in it (trucks a third as much) and leaves it dirty | the race pay; best time |
| Speedway | your own car allowed: three laps of the oval (18 m of tarmac with white edges, grandstands on both sides). G: a track day: free laps, the best lap kept (`lap`) | the race pay; best time, best lap. Driving |
| Road course | two laps of the twisty course in the oval's infield (red and white kerbs). G: a track day | as the speedway |
| Car meet (at night, 20:00 to 05:00) | the meet nearest within 220 m fills up: four cars with their bonnets open and two people round each (talking, listening, on the phone). The judges as before, and respect (twice as much at night). G: a drag race against one of them ($100 a side) on the meet's road (400 m along the straightest way on, or 300 m straight on open ground; not where there is neither) | $200 for a win, respect; fastest win |
| Night club door | a face the doorman knows (respect 40, or followers if the social piece is in the game) walks in free at night. G at the door: the VIP room, $150 (free with respect 120): two hours, a booth and a bottle, health full | VIP visits |

The new vehicle: the **ATV** (`vehicles/atv.js`: Yamaha Grizzly 700, Honda FourTrax
Rancher, Polaris Sportsman 570 as lettering), made from the motorbike's code (its engine,
brakes, steering by turn radius and jumps) with four wheels on two axles, a wide stance and
no lean into the turn (a little body roll out of it). Dirt bikes were in the catalogue
already (KTM 450 EXC-F, Honda CRF450R).

**Respect** (`game.sidelife.data.respect`) comes from car meets, drag races, buskers and the
VIP room; it opens the club's door. Saved with `vip` in a new key of the save, `sidelife`
(a save without it: none yet).

**Cost.** Every prop (lifeguard tower, net and court lines, loungers, food truck, cart,
car wash and its brushes, valet podium and cones, signs, tyre stacks, flags, gates, the
board, the wave, the boat, the canopy, the buoy, the pool) is one instanced mesh drawn with
the interiors' furniture material (already compiled: no new shader program; 111 programs at
the start and at the end of `activities7.mjs`), filled with the places within 260 m four
times a second and drawn only when something is in it. The jumps reuse the stunt ramps'
geometry and materials (one draw call), and are ground for the cars through activities.js's
ramp grid. The three tracks and three grandstands are made at the start (1,074 vertices
for a park's loop, about 3,800 for the oval, 756 for a stand), one draw call each, drawn
within 900 m. The car meet's four cars are made one a quarter second and removed when
the player leaves; buskers' figures within 70 m. Measured: see the table below.

Measured at Low (lite build, software rendering on the shared build machine, 960 x 540;
a camera 20 m from the place, six frames each with the props drawn and hidden; the side
life's update timed over the frames that followed):

| Place | frame draw calls with the props / without | side life's update, ms a frame (average, longest) | shader programs |
| --- | --- | --- | --- |
| a beach (lifeguard tower, net, loungers, boards, boat, a food truck) | 40 / 39 | 0.06, 0.6 | 111 |
| the off-road park (loop, jumps, tyres, mud, gate) | 40 / 38 | 0.09, 2.4 (once) | 111 |
| the raceway (oval, road course, two grandstands, gates) | 54 / 51 | 0.04, 0.2 | 111 |
| a food stand in the city | 89 / 79 (the traffic moved between the two counts; 90 / 89 in an earlier run) | 0.05, 0.2 | 111 |

The skills' update: under 0.01 ms a frame. Placing the places at the start: about 0.26 s.
`budget.mjs`'s views (at the start, downtown) give the same draw calls as the same test on
the build without this piece, within the run-to-run noise of about 10 draw calls; the seven
views it marks over its worst-frame budget are over by the same amounts on that build too.

**For other code.** `game.sidelife.sites`, `.data.respect`, `.fame()`, `.clubFree()`,
`.dragLine(site)`, `.sea(x, z)` (the drawn sea's height), `.hold` (an activity holding the
player), `.selfTest(kind, frames)`; `game.skills` (see "The four characters").

**Test.** `node web/test/activities7.mjs` (`--kinds surf,food` for some; `NH_SHOTS=dir` for
where the pictures go, `NH_NOSHOTS=1` for none): plays each new kind once by script, the
improved fishing, a car meet at night with its drag race and the club's door; checks that
skills rise, are saved through the game's own save and load back, that a save without them
leaves every character as they started, that the pause menu shows seven skill rows; takes
pictures of surfing, the off-road park, the raceway, a car meet at night, the gym and the
club's dance floor.

**Limits.** The races at the park and the raceway are against the clock, with no rival cars
on the track (Needs Discussion). The VIP room is a scene passed in a fade, not a room
furnished in the club (Needs Discussion). The drag race's rival is moved along its line,
not driven by physics. The parasail ride follows a fixed loop. The pool is drawn at a kerb
spot behind the road, not in a garden of the house. The dirt bikes and ATVs at the park are
made by the fleet when the player is more than 220 m away (as every rental), so arriving by
teleport finds none there. Trees are kept off the fields only when the
land there is built after the game has started (always so unless a save puts the player
beside a park).

<!-- SBS HD ACTIVITIES (sbs-hd-activities): start -->
### Side jobs, customs and property income (`game/hdact/`, Full and Light; not in Mini)

| Piece | What it does |
| --- | --- |
| Courier (`hdact/courier.js`) | E at a courier depot in any car or van. A round of parcels for kerbs round the town (all on the map, the nearest with the route and a ring); stop within 9 m to hand one over. Fragile parcels pay 1.6 times as much but lose value in every crash (a hard one breaks them). Level L: min(2 + L, 7) parcels, a growing share fragile, drops further apart, pay +10 % a level; a round in time pays $4 a second to spare; a minute late ends the shift |
| Street-racing ladder (`hdact/ladder.js`) | E at a street-racing meet in a car: the next of eight rivals (`RIVALS`), a course along the roads from the meet with the races' gates, the rival driven along it by script (slows for corners, a little help when behind). Win: the purse ($1,200 to $15,000) and a car part (a free level of an upgrade, fitted at a body shop); after all eight, rematches with the champion at 40 % |
| Taxi, tow, paramedic, fire | jobs.js's shifts, as before; now every shift ends with a summary card (levels, calls, tips, best, totals) and counts towards the totals and the achievements |
| Where (`hdact/sites.js`) | `JOB_SITES`: a data table of rows `{ job, name, district: kind, n, roads }` or `{ job, name, x, z }`; `addJobSites(list)` for new areas. Six depots and four meets on today's map |
| Customs (`hdact/customs.js`) | Two more body-shop tabs: **Performance** (engine, turbo, brakes, tyres, suspension: the car's own `tune`, so `Car.applyTune` changes the physics; nitrous; the numbers before and after) and **Wheels and tint** (rim design, rim colour, tint). Same try-on, cart, Before / after, turntable and Buy. Saved per car in `carConfig` (and so in the garages) |
| Nitrous | Shift (pad: L3) with the throttle down: +45 % power and 3.5 m/s2 of push while the bottle lasts (6, 9 or 12 s), refills slowly; a gauge under the speedometer |
| Income (`hdact/income.js`) | Rent from every owned home: 1.2 % of its price a game day into a rent box (two days, three with the concierge); three upgrades (furnished x1.3, renovated x1.45, concierge x1.35). Inspections every 30 to 54 game hours at one of your places: be there within four game hours (pass: a quarter of a day's income; fail: a 40 % fine; missed: 60 %) or pay a consultant (30 %) |
| Phone | **Side Jobs** (every job, records, how it pays, the way to the nearest start, the ladder) and **Landlord** (totals, Collect everything, each home and business with its upgrades, the inspection, a raid under way, the last events) |
| Achievements | fourteen more (courier, fragile, ladder, all trades, side-job money, nitrous, upgrades, parts, rent, income, inspections, raids) and seven statistics rows (`achieve.js` `addAchievements`, `addStats`) |
| Saved | `progress.sidejobs` and `progress.income`; a save without them loads with empty records |
| Cost | nothing allocated per frame; the HUD texts five times a second; the income once a second; markers: the activities' own ring and beam |

Tests: `web/test/sidejobs.mjs`, `web/test/customs.mjs`, `web/test/income.mjs` (lite build). Report: `REPORT-sbs-hd-activities.md`.
<!-- SBS HD ACTIVITIES: end -->

## Automatic settings

On the first start the game finds out what it is running on and chooses its own
settings, aiming at 45 frames a second. It does it in two steps.

1. **By name, before the island is built.** It reads the name of the graphics chip
   (WebGL's renderer string; Firefox gives it directly, Chrome, Edge and Safari through
   `WEBGL_debug_renderer_info`) and sorts it into one of six tiers. The name is only a
   first guess: Firefox reports a bucket ("GeForce GTX 980, or similar"), Safari says
   "Apple GPU", and a privacy setting can hide it altogether (then: tier 2, or 3 on a
   machine with 12 or more processor threads).
2. **By measuring, once the island stands.** Behind the title screen, under the line
   "Tuning the game for your device...", it times about two and a half seconds of real
   frames of the flight round Downtown (`performance.now`; the first two frames and the
   first 0.4 s are ignored; each frame is timed until the graphics chip has finished
   it, by reading one pixel back; the median counts). Drawing the city alone may take
   60 % of the 22.2 ms that 45 frames a second allow, 13.3 ms, the rest being for
   traffic, people and physics. Up to 2.7 ms: two tiers up. Up to 6 ms: one up. Up to
   13.3 ms: the tier stays. Beyond that: one tier down for every factor of 1.8.

The title screen then says what was found and chosen, for example "Detected: Intel Iris
Xe Graphics (integrated), 8 processor threads, measured 9.8 ms a frame. Chosen: Medium,
75 % resolution, shadows on, draw distance 1000 m, traffic 100 %, people 100 %, full
effects." The same line is in the settings, with the button **Detect my device**, which
does both steps again.

| Tier | Graphics (examples) | Quality | Resolution scale | Shadows | Draw distance | Traffic, people | Effects |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | No graphics driver: SwiftShader, llvmpipe, Microsoft Basic Render Driver | Low | 50 %, at most 0.35 megapixels | off | 600 m | 50 % | reduced |
| 1 | Weak integrated: Intel HD and UHD, older Iris, Radeon Vega 3, GeForce GT 7xx, virtual machines, older phones | Low | 70 %, at most 0.8 MP | off | 700 m | 80 % | reduced |
| 2 | Integrated: Intel Iris Xe and Iris Plus, AMD Radeon Graphics and Vega 6 to 11, GeForce MX150 to MX350, GTX 7xx, good phones | Medium | 75 %, at most 1.3 MP | on | 1000 m | 100 % | full |
| 3 | Strong integrated or an entry card: Apple M1 to M4, Radeon 680M and 780M, Intel Arc integrated, GeForce MX450, GTX 1050 and 960, Radeon RX 550 and 560 | High | 90 %, at most 2.1 MP | on | 1200 m | 100 % | full |
| 4 | A graphics card: GTX 1060 to 1660 and 970 to 980, RTX xx50, Radeon RX 570 to 590 and 6500, Arc A380, Apple M Pro | High | 100 %, at most 3.7 MP | on | 1400 m | 100 % | full |
| 5 | A fast graphics card: RTX xx60 and up, GTX 1070 and 1080, Radeon RX 5600 and up, Arc A5xx, A7xx and B5xx, Apple M Max and Ultra | Ultra | 100 %, at most 8.3 MP | on | 2000 m | 120 % | full |

The resolution scale is the smaller of the tier's figure and what keeps the picture
within the tier's megapixels on this screen (so a 4K screen on integrated graphics gets
40 %). Automatic resolution is switched on in every tier. The tier is held down by the
rest of the device: two processor threads or fewer, or 2 GB of memory or less, tier 1
at most; four threads or fewer, tier 4 at most and 80 % of the traffic and people (60 %
with two); 4 GB or less, tier 3 at most; textures limited to under 8192, tier 1, under
4096, tier 0; a phone or tablet, tier 2 at most; a battery at 20 % or less and not
charging, one tier down; "reduce motion" set in the system, reduced effects.

**While playing** the game holds the frame rate chosen (Settings, Frame rate) by its
1 % low, giving things up in this order and taking them back when there is room; the
rules are under "Very low, and the automatic tuner" below. In short: automatic resolution
first (a tenth at a time, to half of the scale set but not under 45 %); then, with the
frame rate on Automatic, the next lower even rate (60 to 30 on a 60 Hz screen: "Frame
rate set to an even 30 a second to keep the game smooth. Settings can change it."); then
the picture quality, one level at a time ("Picture quality lowered to medium to keep the
game smooth. Settings can undo it."), and at the lowest level traffic and people thinned
to 50 % once. With 60, 45 or 30 chosen by hand the rate is held and only the picture
gives. After 45 seconds with room to spare the last thing given is taken back ("Room to
spare: picture quality back to high."); a step up that does not hold is undone within
five seconds and the wait before the next try doubles, up to fifteen minutes. The
settings show an **Undo** button after a step down of the quality.

**What the player changes stays changed.** Every picture setting changed in the
settings is marked as changed by hand; detection, the measurement and the steps during
play leave marked settings alone (the settings list them). "Detect my device" clears
the marks, "Defaults" sets them all. Detection runs by itself only on the first start,
when the graphics chip is not the one from last time, or when the first start could not
measure (a hidden tab). One exception, once: a browser that holds settings saved by an
earlier version of this file has never been detected, so the first start of this
version detects and replaces its picture settings.

**Touch screens.** There are no touch controls. A device with only a touch screen (a
phone or tablet without a keyboard, mouse or controller) is told so on the title
screen: "SBS - Sandbox Simulator is played with a keyboard and mouse or a gamepad and has no touch
controls yet: connect a keyboard or a controller to play." The line goes away when a
key is pressed or a controller connects.

The rules are in `web/src/core/device.js` and are tested without a browser
(`node web/test/device.test.mjs`): 110 real renderer strings against the tier
expected, the rules above, the measurement, and what each tier chooses.

## The renderer

three.js r170 is the drawing layer; the frame itself is the project's own passes over its
own render targets, in `web/src/render/` (one module per concern). `web/src/world/pbr/post.js`
keeps the old entry point (`game.post = new Post(renderer, quality)`, `post.render(scene,
camera, night)`) as a wrapper round `Pipeline`.

### The frame

| Pass | Module | What it does | Cost (full-screen-pass equivalents, at the scene's size) | Setting (`settings.js` PASSES) |
| --- | --- | --- | --- | --- |
| shadows | `csm.js` | up to three cascades from the sun (the moon at night), fitted to the view, moved in whole texels (no shimmer), a 3 x 3 tent filter, blended at the borders. Cascade 1 every frame; cascade 2 every 2nd (medium: 3rd) frame without anything under 1.5 m; cascade 3 every 4th frame without anything under 4 m (buildings and big things). None on Low. | depth only; the triangles below | `cascades`, `shadowFar`, `shadowSize`, `shadowEvery` |
| reflection | `wetroad.js` | the scene mirrored in the road plane into a small half-float target with mips, only while the road is wet | a scene pass at a quarter to a third of the size | `reflections: 'planar' \| 'env'`, `reflScale`, `reflEvery` |
| scene | | everything into a half-float target with a depth texture | the scene | `renderScale`, `pixels`, `msaa` |
| refraction | `pipeline.js` | a blit of the scene so far, under the sea | 0.3 | `refraction` |
| half | `pipeline.js` | the scene at half size (bloom's source) | 0.25 | (with bloom) |
| ssao | `ssao.js` | occlusion from depth at half size, 6-8 samples, two depth-aware blurs, upsampled in the composite | 1.0-1.3 | `ssao` (0: off) |
| bloom | `bloom.js` | threshold with a soft knee, Kawase dual-filter mip chain down and up, energy kept | 0.4 | `bloom` (levels, 0: off) |
| exposure | `grade.js` | a 32 x 18 luminance map and a 1 x 1 exposure that follows it; at night it may lift the picture up to 2.1 times (on every level, Low included) | ~0 | `exposure` |
| composite | `grade.js` | occlusion, bloom, exposure, ACES filmic, the day / sunset / night grade, vignette and colour fringes with speed, lens drops in heavy rain, grain (off) | 1.0 | `motionFx`, `drops`, settings `grain` |
| fxaa | `grade.js` | edge smoothing, then the upscale to the canvas: Catmull-Rom (5 taps) where there is no edge, a contrast-limited sharpen | 1.0 at the canvas's size | `fxaa` |

Every pass can be switched off in play (`game.post.pipeline.set(name, false)`) and reports
what it cost (`game.post.report()`: script ms, draw calls, triangles per pass, the targets
and their sizes). Nothing is compiled or allocated in play: every program is built in
`game.warmShaders()` behind the loading screen (one frame with every pass on and every
object shown), the targets are allocated at the canvas's size, and the resolution scale
moves a viewport inside them. Only a change of canvas size or of quality in the settings
allocates.

**Internal resolution.** The canvas keeps the screen's size (at most `dprCap` drawn pixels
per screen pixel: 1 on Low to High, 1.25 on Ultra). The scene is drawn smaller, by
`resScale x renderScale` (Low 0.51, Medium 0.68, High 0.75, Ultra 0.85) and never more than
`pixels` (0.55, 1.0, 1.25 and 1.6 million), and the last pass scales it up and sharpens it.
Automatic resolution lowers only that share (the scene target), never the canvas.

**Frame rate.** Settings, Frame rate: Automatic (the default), 60, 45, 30 or Unlimited.
`render/pacing.js`, asked first thing by `game.frame(stamp)` (the browser's loop passes the
refresh's timestamp; a test stepping frames by hand passes none and is never paced). It
measures the screen's refresh from the first frame of the loading screen on (the shortest
of the last 90 intervals, the mean of those within 7 % of it, then the nearest common
rate) and draws on a whole number of refreshes per frame when one comes within a quarter
of the target, so every frame is on screen for the same time:

| Screen | 60 | 45 | 30 | Automatic chooses from |
| --- | --- | --- | --- | --- |
| 60 Hz | 60, every refresh | not even: frames of two, one and one refresh (the settings say so and name 60 or 30) | 30, every 2nd | 60, 30 |
| 75 Hz | 75 | 37.5, every 2nd | 25, every 3rd | 75, 37.5, 25 |
| 90 Hz | 45, every 2nd | 45, every 2nd | 30, every 3rd | 45, 30 |
| 120 Hz | 60, every 2nd | 40, every 3rd | 30, every 4th | 60, 40, 30 |
| 144 Hz | 72, every 2nd | 48, every 3rd | 28.8, every 5th | 72, 48, 28.8 |
| 165 Hz | 55, every 3rd | 41, every 4th | 27.5, every 6th | 55, 41, 27.5 |
| 240 Hz | 60, every 4th | 48, every 5th | 30, every 8th | 60, 48, 30 |

The refreshes are counted as they go by, not the calls: a device that needs two refreshes
for a frame is called every second refresh, and a target of 30 on 60 Hz then draws on
every call (counting calls it drew every other one, 15 a second: fixed in this round).
Under "Frame rate" the settings say what the screen is and what the choice comes to on it
("This screen shows 60 pictures a second. Automatic: 60, then 30 a second, the highest
this device holds; now 60."). Automatic resolution and the tuner measure against the rate
aimed at (30 a second is not a shortfall when the target is 30). `node
web/test/pacing.test.mjs` checks the table above, the measurement and the tuner's rules
without a browser.

**Instances culled per pass** (`instcull.js`). The world draws each kind of thing as one
InstancedMesh holding every instance within a radius of the camera. Each of those gets
views that share its vertex buffers and material and hold only what one pass can see:
the camera's (a frustum a few degrees and metres wider, rebuilt every few metres or
degrees), each cascade's (rebuilt only on the frames that cascade is drawn, against its
box from the light, without instances too small for its texels) and the mirror's.
Small instanced sets that three.js does not cull (the cars, one InstancedMesh per style
and level) are left out of a pass none of their cars is in, and single meshes under
`cullPx` pixels across (in a 1080-line picture: Low 10, Medium 5, High 2, Ultra 1.5) are not drawn.

**Budgets** (`settings.js` BUDGET, measured by `node web/test/budget.mjs`): draw calls and
triangles of a whole frame, shadow and mirror passes included.

| Level | View | Before: draw calls / triangles (of which shadows) | After | Budget |
| --- | --- | --- | --- | --- |
| low | street | 165 / 840k (0 / 0k) | 128 / 304k (0 / 0k) | 120 / 400k |
| low | chase | 182 / 941k (0 / 0k) | 172 / 381k (0 / 0k) | 120 / 400k |
| low | high | 167 / 849k (0 / 0k) | 112 / 305k (0 / 0k) | 120 / 400k |
| medium | street | 231 / 1337k (21 / 382k) | 162 / 351k (13 / 6k) | 150 / 600k |
| medium | chase | 269 / 1495k (46 / 421k) | 216 / 462k (24 / 36k) | 150 / 600k |
| medium | high | 239 / 1377k (28 / 404k) | 162 / 370k (22 / 16k) | 150 / 600k |
| high | street | 291 / 1519k (44 / 469k) | 200 / 441k (15 / 10k) | 200 / 1000k |
| high | chase | 319 / 1697k (58 / 502k) | 266 / 626k (36 / 91k) | 200 / 1000k |
| high | high | 303 / 1578k (54 / 501k) | 226 / 534k (39 / 62k) | 200 / 1000k |
| ultra | street | 334 / 1793k (53 / 579k) | 231 / 584k (25 / 61k) | 250 / 1500k |
| ultra | chase | 357 / 1911k (67 / 581k) | 295 / 682k (32 / 64k) | 250 / 1500k |
| ultra | high | 362 / 1861k (73 / 619k) | 235 / 540k (25 / 29k) | 250 / 1500k |

Measured on the lite build at 480 x 270 in software rendering (counts do not depend on the
machine), by day, means over a few frames; "before" is web-full at a7f7f92 (its own
renderer: one shadow map, the old post-processing), "after" this branch with web-full merged
later (more people and map content than a7f7f92). Triangles are now a third to a quarter of
before and well inside every budget. Draw calls are 25-35 % fewer and within about 15 % of
the budgets (ultra: inside them) in the street
and overview views but over them in the chase view (camera behind the player's car): the
player's car is a few dozen separate meshes (doors, bumpers, mirrors, cabin, for damage and
animation), each a draw call in the scene and in the first cascade, and the traffic and
parked cars are one InstancedMesh per model at the near and mid levels. Merging the player
car's static parts and sharing the mid level across models (vehicles piece) is what is left
to meet the call budgets there.

### Round 9: temporal upscaling and near detail (`render/taa.js`, `world/decals.js`, `world/pbr/detail.js`, `test/upscale.mjs`)

Settings, Picture, **Upscaling**: By quality / Off / Quality (77 %) / Balanced (67 %) / Performance (50 %) / (round 15 polish) Sharp, edge-adaptive (cheapest: no temporal pass, the Mini edition's one-pass edge-adaptive upscale and sharpen, `render/grade.js` mode 3; for weak laptops at Low and Medium); by quality
Medium is Balanced, High and Ultra are Quality, Very low and Low are Off (the old spatial upscale and FXAA). With it on,
the scene is drawn at that share of the canvas from a camera jittered by a fraction of a pixel (Halton 2, 3), and the
`taa` pass rebuilds a full-size picture from the frames before (reprojection by depth with a second "did not move on
screen" guess for what the camera follows, YCoCg neighbourhood clipping, Catmull-Rom history), then a light sharpen.
No multisampling then (High's MSAA x2 goes). The HUD and text are the page's, at full size. The frame floor (gentle) tries
the resolution steps (a lower upscaling level) before anything is taken from the world, and its new first step,
`extras`, gives back what the saving was spent on: on High and Ultra contact occlusion in the SSAO pass, a sharper wet-road
mirror every frame, twice the grass in the nearest ring, parallax
occlusion on paving within 18 / 26 m, and the near decals (cracks, stains, oil, puddles when wet, tyre marks, original
posters and graffiti: one instanced draw call within 30 / 40 / 50 m at Medium / High / Ultra, faded with distance).
Detail normals on roads, pavements, ground and walls fade out by 30-50 m (full build). Everything that changes fades.
`node web/test/upscale.mjs --mode measure|look` measures and photographs it (`web/test/shots/r9-detail/`).

### Round 19: surfaces (`world/pbr/surfq.js`, `world/foliage.js`, `test/r19shots.mjs`, `REPORT-sbs-r19-surfaces.md`)

Full and Light at Medium and up (and the desktop HD edition, as Full Ultra); Low, Very low and the Mini edition keep
their look. Every switch is a uniform: nothing is compiled in play.
- **Anti-repetition**: hex-tile sampling (each hexagonal cell reads the texture shifted and turned its own way, sharp
  blends, cells under 2 % not read) on the natural ground at High and Ultra, and on the asphalt and farm tracks at Ultra.
- **Walls**: each building its own age (grime, leaks, damp, rust from 0.35 to 1.65 times the usual), rising damp with a
  wavy tide line at the foot, rust stains under the painted air-conditioning units and downpipe brackets, slow tone
  patches on long walls, and **rain on the walls** (darker and glossier as they soak, in running streaks, the foot
  splashed): Medium and up.
- **Decals** (`world/decals.js`, atlas now 4 x 6): storm drains at the kerb, grime along the gutters, sealed-crack lines
  on the asphalt, litter, utility covers, stickers and a fourth poster, placed by the same per-chunk rules (cap 900).
- **Trees and grass** (`world/foliage.js`): every tree its own green (the far tree cards compute the same), Miami's dry
  season and a chosen temperate autumn as a tint, leaf flutter in the wind; gusts that roll across the lawns and drier
  patches in the dry season; a wider, denser grass patch in the HD edition.
- **Signs**: anisotropic filtering of the sign and shop-board atlases by level (8 at Medium, 16 at High and Ultra, clamped
  to the device); the HD edition keeps shop boards at full 1024 x 128.
- **Cars**: flake size and tilt per finish, two new finishes (candy, metal flake) in the garage and body shop, dirt that
  runs in streaks in the rain.
- **People**: casual jobs re-dyed at spawn from their own and a wider palette, now and then dyed hair on the young, a walk
  of the moment (strolling, hurrying, eyes on the phone). No new draw calls.
`node --import ./web/test/lib/three-node.mjs web/test/r19surfaces.test.mjs` checks the tables;
`NH_HTML=<file> node web/test/r19shots.mjs --quality medium --prefix after` takes the six fixed views.

### Materials: the shared lighting chunk

`render/pbr.glsl.js`: Cook-Torrance (GGX, height-correlated Smith, Schlick), metal /
roughness, a clear-coat layer (car paint, the water film on wet roads), metallic flake,
image-based light from the environment probe, and the planar mirror where a material asks
for it. Roads (`world/pbr/roadmat.js`), facades (`world/pbr/facade.js`), car paint
(`vehicles/carmaterial.js`) and the sea use it. A material adopts it with one call at the
end of its own `onBeforeCompile`:

```js
import { adoptPbr, pbrKey } from '../render/pbr.glsl.js';
mat.onBeforeCompile = (sh) => {
    // ...the material's own replacements: it fills diffuseColor, roughnessFactor,
    // metalnessFactor and the view-space normal as three.js expects...
    adoptPbr(sh, { coat: true, flake: true });            // options: coat, flake, wet, planar: '<world-position varying>'
};
mat.customProgramCacheKey = () => 'my-material' + pbrKey({ coat: true, flake: true });
```

and sets, anywhere before the lighting, the globals it wants: `nhCoat`, `nhCoatRough`,
`nhCoatF0`, `nhCoatN`, `nhFlake`, `nhFlakeN`, `nhPlanar`, `nhOcclusion` (all optional; the
full list with meanings is at the top of `pbr.glsl.js`). Shared uniforms: `PBR_UNIFORMS`
(`nhPlanarMap`, `nhPlanarMatrix`, `nhPlanarK`, `nhWeather`: wet, rain, time, wind). Shaders
that are not three.js materials use `NH_BRDF_GLSL`. Materials made through
`world/pbr/inject.js` pass `lighting: { coat, flake, wet, planar }` instead. A new
material must be in the scene when `game.warmShaders()` runs (at load and at the start
of a game), or its program is compiled in play.

### Sky, light, sea, rain

`render/atmosphere.js`: a Rayleigh / Mie sky table (a small target redrawn when the sun
has moved) that drives the sky, sun colour and fog over 24 hours. `render/envprobe.js`:
the environment map, a panorama and its roughness levels in three.js's cube-UV layout,
refreshed one pass per frame (never the whole map in one frame), its targets allocated
once. In `world/sky.js` only `updateEnvironment` and the sky's uniforms were touched.
`world/water.js`: Gerstner waves, foam at the shore, refraction of a copy of the scene,
Fresnel reflection, sun glitter (its interface, `waterLevelAt` and the boats' heights,
is unchanged). `world/rain.js`: streaks and splashes drawn in a shader from a fixed
buffer, the count by quality.

**No flashing** (`node --import ./web/test/lib/three-node.mjs web/test/skyflash.test.mjs`,
in node with the real map, weather, sky and frame numbers; `node web/test/skyflash.mjs
[low] [--draw]` in the browser, with `--draw` also the graphics card's adapted exposure and
the picture's brightness and flicker). Every frame's sky colours, fog colour and density,
sun and ambient light (strength, colour, direction), probe strength and exposure are
recorded over a minute of play per scene (dawn, day, dusk, night, a shower coming and
going, a held storm, the weather left to itself, a level stepped down in play) at Very
low, Low and High, and a step or spike over 6 % of a quantity's daily range fails the test
(`web/test/lib/skyjumps.mjs`), as does lightning within 2 s of the last strike. What it
found, and what was done:

| Cause | Before (measured) | Fix | After |
| --- | --- | --- | --- |
| Lightning counted per game hour (70 a game hour = 2-3 a real second per cell with a 12-minute day), every storm cell on the map flashing the whole scene, even under a clear sky | 19 flashes a minute under a clear sky, 83 a minute in a held storm, 93 a minute over 15 minutes of Dynamic weather (1,352 of 1,401 within 2 s of the last) | strikes per real second, a 2.2 s gap between any two, the ground lit only from within 1.5 km, a shaped flash; the exposure does not adapt to a flash; the probe is never drawn with a flash in it | 2 a minute (faint, far), 4 a minute in a storm, 3.5 a minute over 15 minutes of Dynamic weather, none within 2 s |
| The clouds' lit colour switched towards the night's at half night in one frame | a step of 0.49 to 0.32 every dusk (and back every dawn), all levels | eased over the dusk | largest change 0.007 a frame |
| The one directional light switched from sun to moon at once | a 169 degree turn of the light with its colour (orange to blue-white) in one frame at dusk, 14 degrees at dawn | the strength passes through nothing at the handover, the colour is the two mixed | 1.2 degrees (weighed by strength), colour continuous |
| A level stepped down in play (the tuner) stepped the haze (draw distance), the night's exposure lift (exposure pass off) and the probe's strength (frozen) | fog density x1.5, exposure 1.10 to 1.55, probe 0.30 to 0.06 in one frame | all three eased over about a second | largest 0.16, 0.03, 0.03 a frame |
| Very low's simple sky (no clouds, no stars) was switched on at once when the tuner stepped down from Low | clouds and stars gone in one frame | the sky fades between the two over a second (`sky.simpleTarget`) | 0.04 a frame |
| Every star twinkled six or seven times a second, and stars under a pixel blinked as the view turned | (seen in the shader) | a slow twinkle at each star's own pace, never smaller than a pixel, its light kept | |
| A pixel that is not a number, or infinite, would take the exposure (and the bloom chain) with it: a black or white frame | (not reproduced in software rendering; Intel drivers handle such values differently) | the exposure meter and the bloom's source ignore such pixels | |


### The night (`render/nightlights.js`, `render/neon.js`, `world/sky.js`)

- **Moon.** The scene's one directional light is the sun by day and the moon by night
  (one light, so the number of lights in every shader never changes): blue-silver
  (0.6, 0.7, 1.0), from the moon's own direction (roughly opposite the sun), up to 0.38 in
  strength at full moon. The phase runs over eight game days (`sky.day` counts the
  midnights, `sky.moonPhase()`: 0 new, 0.5 full); the sky draws the disc with its
  terminator and a halo that grows with the phase, and stars of a few colours that fade
  round a bright moon and under cloud. The moon casts the shadow cascades on High and
  Ultra only (`PASSES.moonShadows`); elsewhere at night `csm.update(camera, false)` draws
  nothing into them (no program changes). At night the hemisphere light turns deep blue
  from above (sky and city glow) and warm brown from below (the lit ground) and is
  stronger with the moon up.
- **Street lamps that light the world.** Every lamp keeps its glow sprite and its pool
  of light on the ground (additive decals to 300 m, `world/city.js`; a broad soft pool,
  (1 - r^2)^3, strong enough to read under the night's ambient light, not a white sheet
  where pools overlap). On top, the four
  lamps nearest the camera are real three.js point lights with a sphere of influence (26 m,
  decay 2), moved every 0.3 s or 3 m; every lit material (facades, roads, props, cars,
  people) gets them through three.js's own point-light loop. Their number is fixed (four,
  plus one for the police light bar, at every level, created before the warm-up), the level
  only sets how many are lit (`PASSES.lampLights`: 3 on Very low, 4 elsewhere); a lamp about
  to leave the set fades out as it nears the distance of the next one, so nothing pops.
  Colour by district: sodium orange in the old city, the docks, the industry and the
  country, white LED in Downtown, Midtown and the new districts, a mix in the suburbs.
  The glow sprites no longer blow out into white blobs: a small core and a soft halo
  (the falloff to two powers, at most ~1.1 before the bloom), sized in metres close by but
  never under 0.3 degrees far away (distant lamps stay points), shrunk and faded within
  10 m of the camera.
- **Vehicle lights.** The player's car has two spot lights (as before); traffic has
  headlight pools on the road ahead (decals, `ai/traffic.js`); tail, brake and indicator
  lamps glow in the car materials (`uState`, `aState`). The light bar of the nearest car
  with its siren on (within 70 m) throws red and blue round it through the fifth point
  light.
- **Neon and signs.** The nightlife places of the world builder (`chunk.nightlife`) and
  one in four shop fronts of the busy districts get neon signs: one instanced field of
  quads (`F.neon`, one draw call), the tube lettering and shapes drawn once at load into
  a 1024 x 1024 sign atlas (32 cells: original names for clubs, bars, hotels, diners,
  motels, pharmacies and shops; a star, a glass, an arrow, a cross, a heart, a palm...),
  each sign with its colour (cyan, magenta, amber, green, red, violet, warm white) and some
  flickering (a stuttering tube, or a word lit letter by letter). At night the tubes are far
  over the bloom's threshold; by day they are dull coloured glass. Each sign casts a
  coloured spill on the pavement (a coloured light-pool decal; on a wet road the road's
  own mirror picks the sign up). Also lit at night: windows by building (more in tall city
  blocks, fewer in low houses and industry), the existing shop signs, the runway's edge
  lights, the stadium's floodlights (pools of 26 m and a real light when near), the
  Seaport cranes (a red light at the boom's tip, a work light on the trolley), villas'
  and hotels' pools (the water glows, a blue light on the deck), the drive-in's screen
  (a film of slow colours with cuts, its cold light on the cars) and petrol station
  canopies. All instanced, no light per sign.
- **Checked by** `node web/test/night.mjs [--quality high]`: pictures of a Downtown street,
  the Coral Beach strip, a suburb and a country road by day, at dusk and at night
  (`web/test/shots/night_<level>_<place>_<hour>.jpg`), the lamps lit and the signs drawn,
  and the programs at the start of play and after a day and night (they must be equal).

### Baked building light (round 12: `world/bakelight.js`, `test/baked_light.mjs`)

Light worked out once per chunk when its buildings are put on screen, stored in two
per-instance numbers of the buildings' one instanced mesh (`aBake`, `aBakeB`: the
buildings' "vertex colours"), and read by both facade materials (`world/pbr/facade.js`,
`world/buildings.js`) with a few instructions a pixel. No new draw call, pass or texture.

| What | Worked out | Drawn |
| --- | --- | --- |
| Street canyon | per wall: the building across (height, distance) | the sky a point of the wall sees: the foot of a narrow street darker, tops open (ambient light only) |
| Inside corners | per wall: another building against its left or right end | a dark crease down the corner |
| Ground line, under the eaves | (from the wall's size) | soft shade at the foot and under the roof's edge |
| Bounce | per wall: street, grass, sand or water in front | by day the sun off the ground tints the lower floors (warm, green, bright, cool) |
| Lamp pools | per wall: the nearest street lamp (place, height, strength, sodium / LED / mixed) | at night a pool of the lamp's colour on the facade, for every lamp of the map |
| Night glow by type | (a table by facade style) | lit lobbies on offices and towers, coloured uplights on Art Deco and hotels, a porch light by a house's front door, a wall lamp on sheds |

`render/nightlights.js` feeds it three shared uniforms every frame (the sun's light for the
bounce, the night for the lamps). `BAKE.uBkOn.value = 0` draws the look of before (a uniform:
nothing is compiled). Measured in `REPORT-sbs-r12-look.md`.

### Very low, and the automatic tuner

**Very low** is for weak integrated graphics such as the Intel HD Graphics 620, where the
cost of a frame is the processor's side of the draw calls (10-13 ms for 200-230 calls in
the owner's reports). It is Low to every system that keys its tables by the level's name
(`qualityOf` gives `name: 'low', level: 'verylow'`), and differs in what is drawn:

- draw distance 450 m, trees in full to 45 m, street furniture to 55 m, small meshes left
  out under 24 pixels (`cullPx`), the far ring's land only (no skyline), the nearest four
  activity markers' columns of light only (`beams`);
- traffic at 60 % and people at 50 % of Low's caps; traffic and parked cars are boxes
  beyond 40 and 35 m and never in full detail (`ai/traffic.js` NEAR, `ai/parked.js`
  PARKED_NEAR); the people's simplest figures;
- no post-processing but the composite (ACES and the grade, at the scene's size into an 8-bit
  target, then a one-tap upscale to the canvas with the final dither: before round 4 the
  composite ran over every canvas pixel): no FXAA, exposure pass, bloom or occlusion; the scene
  at 80 % of the picture, at most 0.4 megapixels; Low's textures (tier 0);
- a sky of fixed cost (`uSimple`: no clouds, no stars), a reflection probe of 64 texels
  drawn once at load (`envFrozen`, also on Low and Medium: the refresh cost 80-90 ms on the
  HD 620; its light follows the hour by strength alone);
- three.js's per-program link check off (on Low too: `getProgramParameter` waits for
  each compile).

**Potato** (Settings, Picture, "Slow computer?"): one click for Very low, traffic and
people at 30 %, soft-body cars off, automatic resolution off. (It used to hold the weather
clear too, which looked like a weather system that did nothing; settings saved that way are
given the Dynamic weather back once, `loadSettings`.) Soft-body cars are a setting of their
own now (Settings, Picture).

**The tuner** (`core/autotune.js`, `core/device.js`). The tier by name is the first
guess; the measured frame time decides, held against the frame rate the player chose (60
unless 45 or 30 was chosen: 60 % of 16.7 ms = 10 ms for the city alone; 30 a second
allows 20 ms). Tier 0 (software renderers, and a weak chip that measures slow) is Very
low, so an HD 620 named as tier 1 (Low) that measures over 10 ms starts on Very low.

During play it holds the frame rate by its **1 % low**. Every 5 s it takes the 99th
percentile of the frame intervals and the 95th and 99th percentile of the main thread's
time in a frame (`AutoTune.govern`):

| | When | What happens |
| --- | --- | --- |
| A window is missed | the 99th percentile of the intervals is over the longest an on-time frame stays on screen at this pace plus 0.6 of a refresh (60 on a 60 Hz screen: 26.7 ms, a frame that took two refreshes; 30: 43.3 ms), that is, the 1 % low is under the target; or the main thread alone fills 85 % of the frame (the 1 % low is about to fall) | counted, once automatic resolution is at its floor |
| Three windows missed in a row | at most once in 10 s | with the frame rate on Automatic the next lower even rate (kept with the settings, `settings.device.rung`); otherwise, or at the lowest rate, the picture quality one level down (`settings.device.stepped` remembers how it was); at the lowest level traffic and people thinned once |
| A window has room | no late frame, and the main thread's slowest 1 % of frames used under half of the frame (before a quality level goes up) or under 70 % of the shorter frame the higher rate has (before the frame rate goes up) | counted in seconds |
| 45 s of room | | the last thing given is taken back: a quality level (only one whose shader programs this game was started with), then the frame rate |
| A step up does not hold | a window missed within 40 s of it | undone at once (one window is enough then), and the wait before the next try doubles: 90 s, 180 s ... 15 minutes |

The main thread's time cannot see the graphics chip's, which is why a step up is a try
and its failure is remembered; with a quality the player chose by hand
(`settings.manual.quality`) the quality is left alone both ways. A change of level eases
the sky, the fog and the exposure over (`skyflash.mjs`), and compiles nothing.

**Changing quality in play compiles nothing.** Going down switches passes and cascades
off. What a higher level would need and the game was not started with (shadows that were
off, a pass that was off, a planar mirror, the physical car materials of a game started on
Low) waits: the settings show "Restart now to apply all of it" (the game is saved and
continues after the reload); the rest of the level applies at once. On the title screen,
before a game, such a change is applied whole and compiled behind the menu
(`post.applyQuality(q, true)` and `game.warmShaders()`). `post.needsPrograms(q)` says which.

**Pressing Play does no large work** (the owner's HD 620 froze for 5.7 s just after Play).
The land where the game will begin (the newest save's place, or a new game's start) is
built at load (`world.focus(x, z)`: the streaming and the instance fields held there while
the title screen shows, the title camera only looks) and drawn by the load's warm-up frame,
so its buffers and textures are on the card before Play; `startGame` no longer draws a
second warm-up frame of everything with every pass on and nothing culled when shadows are
off (Very low, Low: it only calls `renderer.compile` for a missing program, none normally);
with shadows on it still does, since a shadow map's depth program for the player's car is
only made by drawing it (without it High compiled one depth program in the first frame). The player's car body and the
other characters' are asked of the body worker at load, a map's car dealers are chosen at
load, the sound's graph and synthesised samples are made at load (the context waits,
suspended, for the click on Play), and the characters' cars near the start are built one a
tick. Measured with a software renderer (counts; times only as a rough guide): the click
on Play went from 450-560 ms of script to 180-300 ms, the first frame's script from
250-370 ms to ~240 ms with Roster 60-200 ms down to ~27 ms and Places ~55 ms down to ~20 ms, programs
105 before and after Play on Low. Left: Missions.onStart resolving the missions' start
places (`lotsNear`, ~110 ms here) in the click, and ~12 MB of new car bodies (the player's
and the instanced traffic and parked kinds near the start) uploaded in the first frame.

**Stalls of the driver.** At load: `renderer.compileAsync` compiles every program in
parallel where the browser can, then the warm-up frame draws every instanced kind once
even when it has no instance yet (a dummy draw: ANGLE on Direct3D builds shaders per
vertex layout at the first real draw, and textures are uploaded at first use), so the
first car, person or sign in play is not a stall. The ledger of graphics memory counts the
bytes sent to the card every frame (`gpuMem.up`: average, most in one frame, frames over
1 MB; in the performance report).

### Loaders

`assets/glb.js` (glTF 2.0 binary: geometries, materials, node tree, skins and animations
as typed arrays; hooks `material`, `texture`, `geometry`), `assets/ktx2.js` (the KTX2
container, the format choice BC7 > ASTC > BC3/BC1 > ETC2 > RGBA8, BC5 for two-channel
maps, compressed mip upload), `assets/codecs.js` (the official Basis Universal transcoder,
Draco and meshoptimizer decoders, embedded in the page and run in a worker:
`web/vendor/CODECS.md`). `node web/tools/make_ktx2.mjs` writes KTX2 texture sets from an
asset profile; `node web/build.mjs --size ktx` builds with them.

### Graphics memory

`render/gpumem.js` keeps a ledger of every texture, buffer and renderbuffer from the WebGL
calls that allocate and free them: `game.gpuMem.report()`, also in the pause menu's
performance report, with a budget per level (`GPU_BUDGET_MB`: 256, 448, 704, 1024 MB).
`disposeObject(root)` frees geometry, materials and textures of a subtree together.
`node web/test/render.mjs` checks that no program is built after the warm-up, that every
pass can be switched off and on without allocating, that the ledger returns to its
baseline after a tour of the island, and takes pictures per level.


## Performance: the game's own work in a frame

The drawing, the frame-rate cap and the pacing of frames are the renderer's (above).
This is about the rest of a frame: the script, the garbage it leaves, storage, and the
traffic. At the lowest settings the drawing is cheap, so a stutter there is the script:
a frame with too much work in it, or a garbage collection.

**How it is measured.** `node web/test/stutter.mjs` (the lite build, nothing drawn, the
game at its real pacing) drives the player's car through the city, the suburbs and the
country, then walks a pavement in the city, at the lowest preset and at High. For each
leg it prints the frame interval (median, 1 % low, 0.1 % low), the script time, the
bytes allocated a frame (the precise heap size before and after every frame) and by part
of the frame (core/perf.js's laps), the heaviest frames, the collections traced from V8,
and the shader programs compiled after the title. Then it stands at a busy junction for
two minutes of game time (rush hour, double traffic, cars added round it while fewer than
16 are near, a car knocked into a physics car every 15 s) and counts the cars through the
junction, the cars stood still for over 10 s (not at a red light) and the cars driving
backwards. `--quality low,high`, `--frames 900` (per leg), `--only drive|junction`,
`--draw 1`, `--html`. The machine it ran on was shared (a load of 30 to 40 on four cores,
one long collection there took over a second): single long frames are other programs, so
the work counted (bytes, collections, programs, cars) is what to compare, not the 1 % lows.

**Garbage** (lite, nothing drawn, bytes allocated a frame, median of the frames of each
leg; "before" is this branch's starting point, "after" includes everything merged since:
the weather, the buildings, the renderer):

| Leg | Low before | Low after | High before | High after |
| --- | --- | --- | --- | --- |
| city, driving | 253 KB | 144 KB | 250 KB | 135 KB |
| suburbs, driving | 191 KB | 103 KB | 212 KB | 68 KB |
| country, driving | 173 KB | 97 KB | 173 KB | 99 KB |
| city, on foot | 219 KB | 147 KB | 231 KB | 126 KB |

A sampling allocation profile of a drive (Chrome's sampling heap profiler, collected
objects included) found 334 KB of garbage a frame at first, so a young-generation
collection every 40 frames or so, each one a pause inside a frame. What made it, and what
was done:
- the terrain looked at all 2,500 chunks of the land every frame to choose what to show
  (77 KB a frame: a loop V8 never optimised, every number boxed). Now only the chunks
  that have a mesh and a window of the grid round the camera, and nothing at all when the
  camera moved less than 4 m;
- the weather (merged meanwhile) stepped its simulation and a band of its ground grid
  every frame: 66 KB a frame and 1.6 to 3.9 ms on the owner's laptop. Now ten times a
  game second, read at the camera at most ten times a second; the sky's colours from the
  atmosphere (integrated in JavaScript) only when the sun or the moon moved enough to see;
- car-to-car contacts made two boxes, an array of axes and two closures per pair in
  contact, 120 times a second: one set of objects, filled again;
- the figures of the lite build turned every block's colour with `Color.setHex` (which
  allocates) every frame: each colour is turned once and kept; the joints' names were
  built as `'cl' + side` per figure per frame: spelt out;
- every walking figure made a new arguments object for its gait every frame, every
  driver a seat-info object and a stand-in vehicle with a closure: one each, kept;
- `Car.step` and `bodyGround` made arrays every physics step, the people an array per
  walker, the traffic arrays and objects per car (`span`, `lane`, `probe`'s closure and
  result, `overlapBoxes`' axes), `cleanupVehicles` a copy of the vehicle list and a
  closure per car: gone.
What is left: a car denting in a crash (the dent and the smoothing of the body's normals,
about 30 to 60 KB a frame while the self-driving test car scrapes walls), the buildings'
update (merged meanwhile, 5 to 65 KB), the activities' markers and blips (another piece).

**Long frames found on the owner's laptop** (Intel HD 620, four threads, Low) and what was
done about the ones in the game's own code:
- the four characters' places (home, bench, haunt) were looked for all at once every six
  seconds until found, with their markers (166 to 266 ms): one character at a time, 1.5 s
  apart;
- the soft-body host and its worker were made in the first frame of play (up to 313 ms:
  the worker's source is put together from the modules' text): behind the title screen;
  one promotion a quarter of a second besides the player's car, and at Low only the
  player's car and cars just hit are made soft (130 to 150 ms); at Low a soft body's mesh
  follows its cage ten times a second instead of thirty;
- the terrain made one detailed and four coarse meshes in a frame (18 to 26 ms): one mesh
  a frame; the instanced fields went on refreshing after 2 ms (17 to 32 ms): they stop;
- a traffic or parked car that wakes into a physics car grew its full body on the main
  thread when it had not been grown yet (frames of 60 to 130 ms with new geometries): it
  is asked of the worker from 120 m (traffic) and 60 m (parked cars).
The renderer's parts (the draw call cost, the reflection probe, resizing, the first frame
of play on that laptop) went to the renderer piece.

**Traffic decisions in a Web Worker** (`ai/worker/`). Who is in front of whom (a spatial
hash of all the cars), who may enter a junction and the gridlock rules run in a worker
made from the page's own script; the main thread posts the cars as one Float32Array a
frame (16 numbers a car) and gets one back (4 a car), the buffers transferred both ways,
nothing allocated. The answers are a frame old; the gap to the car in front is worked out
on the main thread from both cars' positions in the frame that uses it, so it is exact.
Collisions with what is not traffic (physics cars, the player, people) and the movement
along the lanes stay on the main thread. The pedestrians were not moved (their step is
small: which way at a corner, when to cross). Without a worker the same code runs on the
main thread. In the worker a frame's decisions take about 0.1 ms.

**Traffic that does not pile up and reverse.** A busy unsignalled junction in the city
(-315, 495), two minutes of game time (lite, Low):

| | before | after |
| --- | --- | --- |
| cars through the junction | 13 | 17 |
| cars stood still over 10 s, not at a red light | 48 (28 traffic, 20 physics cars) | 18 (17 traffic, 1 physics car) |
| cars that drove backwards | 95, 1,937 car-seconds | 3, 2 car-seconds |
| physics cars near the junction at most | 64 | 2 |

Why the old traffic piled up: a traffic car that touched any physics car became a physics
car itself, braked and stood there; the next car that came up to it did the same, so one
bump filled the junction with physics cars. And a car that nobody drives held its brake at
a standstill, which puts a car in reverse (`vehicles/car.js`), and in reverse the brake
pedal drives it: they drove off backwards. Now:
- a car that nobody drives holds the handbrake at a standstill (`game.cleanupVehicles`);
- a physics car that stands still does not wake the traffic: the cars stop behind it,
  seeing its box as it stands across the lane;
- a bumped car that has come to rest drives on after three seconds: it rejoins the
  traffic in the lane it faces best (in a junction, of any of the junction's streets) and
  eases into it; one that cannot (wrecked, burning, far off a road) goes when nobody
  looks;
- junctions: the cars go in the order they reached the line, each when its way crosses
  none in the junction nor of those let in before it (cars whose ways do not cross go
  together); a car that has waited over 4 s holds its turn; nobody enters without room on
  the way out (so nobody stops in the box); a car stood 4 s in a junction passes through
  the others in it; at a signal only cars with green ask, and a left turn waits for the
  cars coming the other way;
- lanes: a car keeps its lane and its gap; on a road of two lanes a way it changes lane
  round a car that has stopped; on a road of one it overtakes a stopped car only when the
  opposite lane is clear for 50 m;
- a car stopped by something that does not move (not a red light, not a queue at a
  junction) for 12 s backs up for at most 1.2 s, only with the way behind clear, then
  turns round and takes another way; one stuck for 25 s is taken away out of sight;
- the police: a stuck patrol car backs off only with the way behind clear, then
  re-routes; the third time in half a minute one out of sight is put on the nearest road
  facing the player. (The crimes have no getaway drivers of their own.)

**Also:** the timer's autosave waits for a frame that is not already long (script under
6 ms, at most 10 s) and the performance report notes its time; the minimap is drawn at
most 30 times a second when only the player's place or heading changed; the profiler has
a `weather` part of its own.

**Shader programs during play:** one program (the cars' instanced physical material) was
compiled when play began on this branch's starting point, none during play; after the
merge with the renderer's work none are compiled after the title at Low or High.

**Not done, or not verified.**
- The pedestrians' simulation is not in the worker.
- Frame rates on real graphics cards and on phones could not be measured here (no
  graphics card on the build machine); the 1 % lows the owner asks for depend on the
  renderer's pacing and on the collections, which are fewer but not gone.
- The soft-body promotion's cost on a slow processor was not measured here: the changes
  above remove what could be found by reading (the host made in play, several promotions
  at once); the soft-body seam test was not run.
- The longest a traffic car stood at the busy junction after the change was 92 s (one car
  in two minutes, against 60 s before): a case left to find.

<!-- PERF r12 (sbs-r12-perf): begin -->
### Round 12: background threads, the Recommended button, memory, the wobble at speed

`core/threads.js` lists the game's background threads (`game.threads.report()`): the traffic's
decisions, the car bodies built ahead, the soft-body solver. Each has a fallback on the main thread,
used when the browser has no workers, when one fails, and when `window.__NH_NOWORKERS` is set (a
test switch). `node web/test/perf_threads.mjs` measures the main thread's script time per part of
the frame on five fixed scenes (Downtown, Miami, the Keys, a crash, a shoot-out), with and without
the workers, the peak memory of the browser at Low, High and Ultra (`mem`), that the game works the
same either way (`same`), and the tuner (`tune`). The numbers are in `REPORT-sbs-r12-perf.md`.

- **Recommended** (Settings, This device): every tuned setting back to what this device is
  recommended, at once, from the measurement already made ("Detect my device" measures again).
- **No Ultra on a weak machine** (`device.js` `tierCeiling`): a measurement can lift the tier but
  never past a ceiling; Ultra only with a graphics chip named as tier 4 or 5, 8 or more processor
  threads and 8 GB of memory or more.
- **Memory**: the decoded pictures of the props' textures and the pixels of data textures are
  dropped once they are on the graphics card (`assets/textures.js` `releaseOnUpload`).
- **The wobble at 150 km/h**: the soft body's ground patch is put on a lattice fixed in the world
  (`softbody.js` `alignPatch`), so two patches one after the other sample the road at the same
  points, and asked for further ahead when frames are long; above 90 km/h a stability control keeps
  the yaw rate to what the steering asks (`softbody_vehicle.js` `_stability`).
- **Two editions.** `node web/build.mjs` writes the full edition, `SBS-SandboxSimulator.html` (about
  109 MB: every texture and model, the people pack). `node web/build.mjs --light` writes the **Light**
  edition, `SBS-SandboxSimulator-Light.html` (about 25 MB: the small textures and lighter models, the
  game's own figures instead of the people pack) for weaker computers. On a weak machine (tier 1 or
  less, or 4 GB of memory or less) the full edition says so on the title screen and in the settings and
  names the Light file. (`--lite`, with no assets at all, stays the build the tests use.)
- **The Mini edition (sbs-mini).** `node web/build.mjs --mini` writes `SBS-SandboxSimulator-Mini.html` (about 14 MB)
  for Chromebooks and 4 GB laptops: the old island alone (the sea all round it), about half of the things to do,
  16 of the 54 missions and heists (a three-act story that ends with "Last Light"), very low settings held at every
  start (no shadows, 350 m draw distance, 0.6 resolution, 30 frames a second, about 30 cars and 20 people), no
  worker threads, one reverb. Everything is gated at start-up by `window.__NH_EDITION === 'mini'`
  (`src/core/edition.js`); the other editions are unchanged. On 4 GB of memory or less, or on a Chromebook, the
  full and Light editions name the Mini file. About 530 MB for the game tab after two minutes of driving
  (Chrome's own footprint; `test/mem_edition.mjs`, `test/mini.mjs`, `REPORT-sbs-mini.md`).
- **The HD map (sbs-hd-map).** For the desktop-only HD edition (`window.__NH_EDITION === 'hd'`, built on another
  branch; until then the Full or lite file opened with `?hd=1` in its address is HD too: `isHD()` in
  `src/core/edition.js`): about 89 km² of new land south of the Miami quarter (+56 %), across a 500 m channel,
  joined by the Banyan Bridge and the Sunrise Causeway (`src/world/hd/hdplan.js`, `hdcontent.js`). More of Miami
  (Calle Verde, Lumen Yards, the Banyan Financial District, Coquina Grove with its marina and finger canals,
  Grove Village, Palmetto Beach on a barrier island), suburbs (Brisa Park, Westwind), and countryside: Sawtooth
  Field (an airport with a 1.8 km runway, terminal, tower, hangars and a helipad), Redbank Farms, Sugarloaf Plains,
  Saltgrass Flats, the town of Orange Hollow, Tallow Lake with its cabins and jetties, Hammock Woods; the Sunrise
  Motorway and the Palmetto Parkway. Roads, traffic, GPS, both maps, streaming, saves, things to do, stores and
  shops cover it; markers and hooks for new activities are in `src/game/hdsites.js` (`game.hdSites.on(kind, fn)`).
  Every place of the old map keeps its id and position in HD, and without HD nothing changes
  (`test/hdmap.mjs`, `test/mem_hd.mjs`, `REPORT-sbs-hd-map.md`).
- **Sharper main surfaces** (full edition only): the roads, pavements, the main brick, the grass and
  the tinted facades (`hero` and `hero2` sets, plaster, concrete, painted brick) are stored as UASTC
  instead of ETC1S (`web/tools/assets.config.mjs` `full.uastc`): the same memory on the graphics card,
  less blocky up close where the card takes BC7 or ASTC, 16 MB more in the files.
<!-- PERF r12: end -->

### Graphics round 8: High and Ultra (`test/ultralook.mjs`, `REPORT-sbs-r8-gfx.md`)

Low and Very low are unchanged (every change below is in the High and Ultra presets or their texture tiers).

| What | High before -> after | Ultra before -> after |
| --- | --- | --- |
| Scene drawn at (share of the window, PASSES renderScale; pixel cap) | 0.75; 1.25 Mpx -> 0.9; 1.8 Mpx | 0.85; 1.6 Mpx -> 1.0; 2.4 Mpx (1080p native) |
| Edge smoothing | FXAA -> MSAA 2x + FXAA, alpha-to-coverage on leaves, fences and clutter (QUALITY antialias) | FXAA (unchanged: MSAA at Ultra took the software renderer past 8 GB and was left off; the scene is now drawn at the window's full size) |
| Anisotropic filtering (texture tiers 2 and 3) | 4 -> the chip's maximum, up to 16 | 8 -> up to 16 |
| Shadow cascades (maps; reach) | 2048/1024/1024; 130 m -> 2048/2048/1024; 140 m | 2048/2048/1024; 200 m -> 4096/2048/2048; 240 m |
| Ambient occlusion samples | 6 -> 8 | 8 -> 12 |
| Draw distance; near trees; street furniture radius | 1150; 120; 160 m -> 1300; 145; 185 m | 1500; 160; 200 m -> 1650; 190; 230 m |
| Clear-day haze (world/sky.js) | the full haze -> 18 % lighter on a clear day (any fog, rain or overcast brings it back) | the same |
| Day grade (render/grade.js) | saturation 1.10, contrast 0.09 -> 1.16, 0.12 (all levels with the grade) | the same |

Which of these need a restart (they are built at start): MSAA and alpha-to-coverage (QUALITY antialias, High),
the texture tier. The rest applies in play. The frame floor's steps work as before on
top of them (`res85` of a 0.9 scene is 0.77 of the window). `node web/test/ultralook.mjs` takes the pictures
(four scenes, High and Ultra, two window sizes, the floor off; `--floor 18` on the round 7 build gives the
owner's picture); the report lists what each costs.

### Graphics round 4: more picture for the same frame time (`test/gfx_look.mjs`, `REPORT-sbs-r4-gfx.md`)

The rule: nothing may cost frame time at the same level. What was done, and what each costs
(the report has the before / after numbers and the pictures):

| Change | Where | Cost at the same level |
| --- | --- | --- |
| GPU time of the frame, read from `EXT_disjoint_timer_query_webgl2` | `render/gputime.js`, `Pipeline.render`, `game.fpsMeter` | one query a frame, results read 3 frames late and never waited for; shown as `gpu 11.2 ms` on the counter's second line and kept in `settings.device.gpu` (ms, p95, level, drawn size; the Settings device line says it: "Graphics chip: 11.2 ms a frame ..."); nothing where the browser has no timer query |
| Split toning by time of day and weather, highlight shoulder, vignette | `render/grade.js` composite | a few multiply-adds in a pass that already exists; the numbers ease over about a second (`setLook`) so the picture never steps; the grain's hash is no longer computed while grain is off |
| Dither at the canvas's own pixels (triangular, 0.6 of a step) | `render/grade.js` final pass | two interleaved-gradient-noise values a pixel; breaks the bands the stretched scene-size dither left in skies and fog |
| Contrast-adaptive sharpen (replaces the fixed unsharp mask and the 5-tap Catmull-Rom upscale) | `render/grade.js` final pass | 5 taps fewer at every canvas pixel (the old no-edge path took 10, now 5); a square root and a division; stronger when the scene is drawn smaller than the canvas (0.30, else 0.075) |
| Very low: the grade at the scene's size, then a one-tap upscale | `render/pipeline.js` (`upscale`), `grade.js` (`plain`) | the composite used to run over every canvas pixel at Very low; it now runs over the scene's (0.4 megapixels instead of 1 on a 1366 x 768 screen) and a one-tap pass follows |
| Very low takes Low's textures (tier 0) | `assets/textures.js` `textureTier` | Very low had no entry in the table and loaded tier 2 (1024 px and normal maps, 350 MB more texture memory) |
| Sea: each wave fades with distance by its own length; each per-pixel wave goes out as the ground under one pixel nears its length (`fwidth`); the normal-map layers and foam are not computed where they cannot show | `world/water.js` | fewer instructions on every distant sea pixel; the rings (a moire of sub-pixel waves) that crawled on the sea beyond 100 m are gone |
| Sharper picture where there is room (`boost`) | `game.boostStep`, `main.js` resize, `core/floor.js` `dropBoost` | none on a device that only just holds its rate: the scene is drawn up to 1.5 x larger (steps of 5 %, never beyond the picture's size) only while the picture is at the size the settings ask for, the floor has taken nothing, the 1 % low is 8 % above the rate aimed at, and (with the GPU timer) the chip's 95th percentile is under 60 % of the frame; the first thing given back when the rate is threatened, before any step of the ladder; a rise that had to be taken back lowers the ceiling and doubles the wait |

Tests: `node web/test/gfx_look.mjs` (the ten scenes at four levels: pictures and per-scene
draw calls, triangles, programs, texture memory, drawn size, script ms and a pixel-cost
model), `node web/test/gputime.test.mjs` (the timer against a fake context),
`node web/test/boost.test.mjs` (the boost goes before the floor's ladder), `node web/test/boostgame.mjs` (the boost in the lite build: it rises, nothing is built or allocated, it is given back).

### The 30 fps floor (`core/floor.js`, `test/floor30.test.mjs`)

The owner's goal: the **1 % low** (the frame rate of the slowest 1 % of frames) at 30 a
second or better, whatever the device. The tuner's old rule needed three missed 5 s windows
(15 s or more) before each step; the floor is its fast half and runs beside it.

| What | How |
| --- | --- |
| Measured | every frame's length goes into a ring; twice a second the last 2.5 s are looked at. A frame is late over 33.3 ms plus half a refresh (41.7 ms on 60 Hz: two refreshes is on time, three is late) |
| Emergency | two late frames in 2.5 s (more than 1 % of a longer window), or more than 1 % late over the last 8 s: step down at once. Several steps at once when the frames are far too long (`AFTER`: the estimated saving of each step, at most four), one more each time steps follow within 8 s; spikes (a few very slow frames among good ones) one step at a time. Then every 1.5 s until a look finds no threat. One slow frame is not a threat |
| Way back | after 60 s without a threat, one step back, and only if the main thread's own 95th percentile is under 60 % of 33 ms. A threat within 40 s of a step up undoes it (exactly one step) and doubles the wait before that step is tried again (60, 120, 240 ... 900 s). Never two steps up within 60 s of any step |
| What it changes | not the player's settings: `game.eff` is `Object.create(settings)` with only the floor's changes over it (`floorSettings`), so a setting chosen by hand is kept and comes back whole at level 0. Saved in `settings.device.floor` (level, failures); a damaged value loads as nothing; "Detect my device" clears it |
| Frame rate | on Automatic the first step also takes the pace to an even 30 (the slow path may take it back to 60 with room); a 60 or 45 chosen by hand stays, the floor still holds 30, and the setting's help line says so |
| Shown | the frame counter's second line: `floor 30: 34 held` / `at risk`, and `quality step n/18`; the toast "Keeping the frame rate steady: picture quality lowered" once a session |

The ladder, in the order it is given up (each step keeps the earlier ones; `LADDER`):
shadows off; picture 85 %, 70 %; draw distance and far detail x0.7; trees, grass and
street furniture x0.6, and the buildings' wall and roof detail off (`uDetail` 0); no planar reflections or post effects; picture 55 %; effects x0.5;
soft bodies on the player's car only (Crash detail Simple); no hair simulation (the people
pool takes the Low figures); no soft bodies (the simple crumple model); people and traffic
x0.6; plainer interiors; rain x0.5; picture 45 %; draw distance x0.45 and trees x0.25; people
and traffic x0.3; the big simulations (traffic, street people, animals) every second frame
with the time of both, and the picture at 0.4 of the window (never lower). The camera, the
player's car and the input stay at full rate. `test/floorgame.mjs` applies every step in
the lite build: no shader program is compiled, a step costs 1.5 to 5.7 ms in its frame, the
player's settings are untouched, and with the tuner on a software-drawn game (1 a second)
is lowered within 17 s.

`test/floor30.test.mjs` drives the real tuner with a model machine (see its head): from 0.25x
to 5x an HD 620. Not measured: the graphics chip's time, so the savings of the steps are
estimates and the first guess of a step's size can be off; the next look corrects it.
`NH_TUNER=1` (or `startGame({ tuner: true })` in `test/lib/play.mjs`) leaves the tuner and the
floor on in a browser test; the tests that stop it with `g.tuner.tick = () => {}` still do.

### The frame floor, round 8: graphics chip or main thread, hitches apart (`core/floor.js`, `core/hitchcause.js`)

What went wrong before: on the owner's machine at Ultra the floor had taken all 18 steps (shadows off,
picture at 40 %, short draw distance, plain walls, no post effects, simple car body) although the graphics
chip needed only 9.1 ms a frame and the average was 59 fps. The late frames that kept the 1 % low near 30
were main-thread hitches (world chunks, garbage collection, physics spikes); taking pixels away cannot cure
those, and the floor never gave anything back (60 s hold per step, longer after every failure).

Settings, **Frame floor**: Gentle (the default), Strict (the floor of rounds 5 to 7, unchanged), Off (nothing
is ever taken; the slow tuner then does not lower the quality level either). **Floor target**: 30 or 60.
Saved as `settings.frameFloor` and `settings.floorTarget`; settings without them read as Gentle and 30.

| What | Gentle |
| --- | --- |
| Two ladders | the chip's (`GPU_ORDER`): picture 85 %, post effects and planar reflections, trees and street furniture, picture 70 %, draw distance, shadows, then the deep steps (picture 55 %, minimum draw distance, plain walls, 45 %, 40 %). The main thread's (`CPU_ORDER`): particles, soft bodies on the player's car only, hair, people and traffic x0.6, world streaming budget halved (`stream`: `world/stream.js` 2.5 ms to 1.25 ms a frame), rain, interiors, people and traffic x0.3, half-rate simulations. The player's car keeps its soft body (no `soft0`) |
| Which side | the chip's time (`render/gputime.js`; the 90th percentile of its results since the last change): under 60 % of the budget the chip is not the cause and only main-thread steps are taken; over 85 % it is; between, the larger of the chip's time and the main thread's 95th percentile. Both over: the larger first, the other once it has nothing left. No chip timer: the main thread when it fills most of the frame, otherwise the chip's first steps only |
| Hitches | a few late frames while the usual frame has room (late share under 8 %, the 75th percentile within the budget, the chip's and the main thread's time under 60 % of the budget) are hitches: logged with their cause (`hitchCause`: the largest part of the frame's own work from `core/perf.js`, "shader compiled", "autosave", or "outside the game's code" for collections, driver and browser) and never a reason to take a step |
| Proven to help | 3.5 s after a step down, the late share, the mean frame or the side's own time must have improved; if not, the step is given back and left alone for three minutes |
| 70 % | at High and Ultra the picture is never drawn under 70 % unless the chip's time is over 85 % of the budget (the deep steps need that proof; automatic resolution keeps the same limit and does not lower pixels at all while the chip is idle) |
| Way back | a chip step comes back 4 s after the last threat when the chip's time after it (by the step's estimate, or by what it cost when it last failed) fits 70 % of the budget; a threat or a chip over 92 % within 8 s undoes it, and that step waits 15, 30, 60 ... s. Main-thread steps come back after 12 s when the main thread's time fits half the budget. Without a chip timer: the old 60 s hold |
| Shown | the frame counter's second line: `floor 30: 58 held · steps: chip 2 (res85, post), processor 1 (fx) · now: hitches only · hitches 14, mostly world chunk built · gpu 9.1 ms`. The device line in Settings says how many steps were taken for each side |
| Saved | `settings.device.floor` = `{ v: 2, taken: [ids], why, fails, wait }`; a round 5 to 7 level is not restored in Gentle (it is what made the picture poor) and is in Strict |
| The slow tuner | `core/autotune.js` lowers the quality level only in Strict, or in Gentle once the floor found nothing left that could help, and never while the chip's time is under 60 % of the frame |

`node web/test/floor30.test.mjs` (no browser): sections 1 to 8 as before for Strict (the old behaviour) and
Gentle (with the chip timer, and 1c without); 9 the owner's case (chip idle, main-thread hitches about every
0.9 s: Strict takes all 19 steps and the picture to 40 %, Gentle takes none and logs every hitch with its
cause); 10 chip-bound (only chip steps, the picture lowered); 11 main-thread-bound (only main-thread steps,
the picture kept); 12 the chip's room comes back (all seven chip steps back within 35 s, the first after
2.4 s); 13 Off and a target of 60; 14 a step that cannot help is given back. Gentle is judged by the 1 % low
without the model's hitches (the raw one is printed beside it): it holds the frame's work at the target and
leaves hitches to be cut at their cause. `game.fakeGpuMs` (a number) stands in for the chip's timer in a
browser test; `web/test/floorgame.mjs` uses it.

### Long frames: the five-minute session (`node web/test/session.mjs`)

The stutter that was left after the earlier rounds was not the average frame but the long
one. `web/test/session.mjs` plays a scripted five minutes at Very low, Low, Medium and
High and keeps every frame: the first minute after Play, a drive in the suburbs, the
country and the city (the three counties), a city block on foot, into a shop, a police
chase, a thunderstorm coming up at night, a flight, a switch of character, the big map,
an autosave. For each frame it has the script time and its parts (`core/perf.js`'s laps),
the bytes allocated and whether a collection ran in it (the precise heap size before and
after; V8's own trace gives the collections of the page's thread), the browser's long
tasks, and with `--draw n` the draw calls, triangles and new shader programs, textures and
geometries of every n-th frame, which is drawn. Software rendering makes the graphics
chip's time meaningless on the build machine, so a frame is **long** by its script time:
over twice the median of its scene, or over 8 ms (and never under 3 ms). The run is not
the same twice (the traffic, who crashes into whom), so single scenes move by a third
from run to run; the sums and the causes are what to read. `web/test/cpuprof.mjs` and
`web/test/allocprof.mjs` name the functions (V8's sampling profilers).

**Two things about measuring that were wrong before.** Headless Chromium with the mouse
captured sends itself mouse moves without end: the browser process and the page's
compositor thread each use a whole processor and every frame waits for them (13 to 25
frames a second with 2 ms of script; single commits of 2 to 4 s). Every earlier number of
this README taken through the click on Play carries that; the tests of this round refuse
the capture (`web/test/lib/frames.mjs` SEED) and the game then runs at the screen's 60. And
`stutter.mjs` and `hitch.mjs` seeded their settings without a detected device, so the game
detected the software renderer and ran both "low" and "high" at Very low: they are seeded
as a detected device now.

**What caused the long frames, ranked** (main as it was, the lite build, all four levels:
the time over the limit summed, so a cause that is rare and huge and one that is small and
constant both show):

| Cause (the part of the frame) | Long frames before | Time over the limit before, ms | Longest before, ms | Long frames after | Time over after, ms | Longest after, ms |
| --- | --- | --- | --- | --- | --- | --- |
| vehicle visuals | 1496 | 4039 | 37.8 | 71 | 216 | 21.9 |
| audio | 162 | 1421 | 84.7 | 154 | 521 | 23.2 |
| vehicle physics | 147 | 1219 | 132.9 | 91 | 629 | 50.2 |
| streaming | 374 | 915 | 57.3 | 265 | 596 | 11.9 |
| People | 246 | 627 | 22.0 | 316 | 843 | 31.7 |
| Traffic | 278 | 528 | 20.2 | 191 | 515 | 45.2 |
| animals | 124 | 404 | 30.8 | 124 | 327 | 21.2 |
| spread (hud most) | 94 | 340 | 148.3 | 92 | 348 | 92.4 |
| spread (People most) | 196 | 324 | 102.0 | 437 | 418 | 26.9 |
| garbage collection | 29 | 318 | 133.2 | 24 | 152 | 78.1 |
| soft body | 140 | 288 | 17.6 | 94 | 234 | 21.1 |
| buildings | 94 | 258 | 21.9 | 87 | 283 | 31.6 |
| hud | 84 | 253 | 27.5 | 79 | 225 | 35.1 |
| weather | 52 | 171 | 29.0 | 34 | 82 | 16.4 |
| **all causes** | **4547** | **13513** | | **3268** | **8418** | |

(After: `car bodies`, the queue the soft cars' bodies and the dents' normals now go through, is a part of its own: 106 long frames, 485 ms over, the longest 28 ms in the lite build's four runs, held to one unit of work a frame since. `People` and the frames with no one cause (`spread`) count more often after because the median fell or the run differed, not because they do more.)

**What was done, each measured on its own:**

| Cause | What it was | What was done | Measured |
| --- | --- | --- | --- |
| Soft cars' bodies (`vehicle visuals`) | each soft car moved all 30,000 to 60,000 vertices of its body and smoothed every normal whenever its cage had changed, up to 30 times a second, up to four cars in one frame: 4 to 29 ms each time | `vehicles/cage.js`: the work is queued; `game.frame` does 9,000 vertices of it a frame, the car the player is in first, a shell's normals in a frame of their own; blocks of vertices none of whose cage nodes moved are left alone. A car's shape is a few frames behind its solver in a crash | High, the chase: 365 to 94 long frames (618 to 160 a minute); long frames from this cause 569 to under 30 a session |
| Reverb of a room (`audio`) | every new size of room made an impulse response and a convolver in the frame the player came near it, also driving past: 53 to 66 ms | `audio/spaces.js`: six kinds of room by how long the sound dies away (0.22 to 2.6 s), made with the outdoor spaces at start-up; a room takes the nearest | none made in play; the longest `audio` frame 57 to 74 ms before, 11 to 25 ms after |
| The sound's deferred jobs | rain, gravel, crickets, engine loops and reverbs were synthesised in timers that ran on into the first seconds of play: tasks of 35 to 86 ms | `main.js` waits for `audio.ready` behind the loading screen | half a second more loading; no such task after Play |
| `Math.hypot` | the builtin is not inlined by the compiler: every call boxes its arguments (16 bytes each). 416 uses, many in loops over vertices, hair points, cars and people | `core/fastmath.js`: a plain function of the same name, put in its place at start-up | the full build at High: 639 to 294 KB of garbage a frame (the hair simulation alone made 320 KB) |
| Dents of rigid cars | every contact of a crash (120 physics steps a second) smoothed the car's 30,000 to 60,000 normals again: 5 to 20 ms; the first dent of a car built a text key for every vertex: 15 ms | `vehicles/car.js`: the normals once a frame, one dented car a frame; keys are numbers | in the chase's profile `smoothNormals < dent` went from 21 ms stretches to none over 8 ms |
| A car woken far away | a patrol car driving into a parked car or the traffic 100 to 180 m from the player woke it into a physics car whose full body had not been grown ahead (that is done within 60 and 120 m of the player): grown in that frame, 42 to 143 ms, two or three times in 150 s of chase | `game.onParkedHit`, `Traffic.wakeTouched`: hit by a car that is not the player's, it stays what it is until the worker has grown the body (asked for at once, ahead of the queue); bodies still wanted near the player count as used in the cache | 150 s of chase on the full build at Very low: no car made in over 20 ms |
| The pace at 30 | with a target of 30 on a 60 Hz screen a device that needed two refreshes a frame was drawn on every other call: 15 a second | `render/pacing.js` counts the refreshes gone by | `pacing.test.mjs` |

**Before and after** (`session.mjs`; "before" is main as it was; long frames a minute by
the rule above, the longest frame's script time, frames over 8 ms a minute where the run
has them; the click on Play is its own line and not in the sums; (*) on the lite build's
"before" the big map and the autosave ran with the mouse captured again after Resume, so
those two lines are the test's own fault there):

**lite, verylow** (long frames a minute, and the longest frame's script time in ms)

| Scene | Long a minute before | after | Worst before | after | Script median before | after | Over 8 ms a minute after | KB a frame before | after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| click on Play | 204 | 963 | 148.3 | 89.0 | 22.60 | 13.50 | 962.8 | 4084 | 4048 |
| first minute | 155 | 255 | 47.2 | 19.3 | 1.20 | 1.60 | 34.9 | 112 | 126 |
| suburbs, driving | 247 | 182 | 38.4 | 15.1 | 1.60 | 1.40 | 33.6 | 190 | 145 |
| country, driving | 254 | 79 | 57.5 | 6.8 | 1.50 | 1.50 | 0.0 | 176 | 77 |
| city, driving | 93 | 51 | 8.2 | 23.8 | 1.40 | 1.50 | 3.0 | 64 | 59 |
| city, on foot | 41 | 120 | 5.4 | 10.8 | 1.20 | 1.90 | 4.8 | 100 | 87 |
| into a shop | 26 | 41 | 4.5 | 6.4 | 1.20 | 1.70 | 0.0 | 83 | 57 |
| police chase | 349 | 127 | 70.6 | 36.1 | 2.10 | 3.30 | 51.4 | 438 | 299 |
| storm at night | 86 | 91 | 16.3 | 15.5 | 1.90 | 2.30 | 7.9 | 82 | 95 |
| flight | 120 | 52 | 57.0 | 8.1 | 1.30 | 1.10 | 2.0 | 135 | 141 |
| character switch | 380 | 335 | 23.7 | 13.2 | 1.80 | 1.20 | 35.9 | 379 | 444 |
| big map (*) | 346 | 24 | 23.0 | 6.5 | 0.50 | 0.30 | 0.0 | 74 | 37 |
| autosave (*) | 237 | 20 | 30.8 | 5.4 | 2.10 | 1.20 | 0.0 | 107 | 100 |
| **all of play** | **175** | **143** | **70.6** | **36.1** | | | **20.5** | | |

**lite, low** (long frames a minute, and the longest frame's script time in ms)

| Scene | Long a minute before | after | Worst before | after | Script median before | after | Over 8 ms a minute after | KB a frame before | after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| click on Play | 395 | 707 | 133.2 | 92.4 | 27.10 | 3.20 | 530.3 | 3710 | 3070 |
| first minute | 295 | 221 | 57.4 | 31.6 | 1.60 | 1.70 | 31.0 | 200 | 166 |
| suburbs, driving | 491 | 173 | 63.3 | 11.9 | 1.60 | 1.50 | 4.8 | 247 | 139 |
| country, driving | 60 | 55 | 7.2 | 18.1 | 1.10 | 1.60 | 7.2 | 82 | 77 |
| city, driving | 60 | 60 | 9.1 | 26.0 | 1.30 | 1.60 | 6.0 | 113 | 92 |
| city, on foot | 88 | 48 | 84.7 | 7.2 | 1.40 | 1.40 | 0.0 | 185 | 150 |
| into a shop | 52 | 41 | 13.9 | 6.5 | 1.50 | 1.20 | 0.0 | 150 | 105 |
| police chase | 241 | 214 | 34.5 | 25.9 | 2.40 | 2.10 | 50.9 | 428 | 376 |
| storm at night | 56 | 40 | 18.0 | 6.5 | 2.30 | 1.30 | 0.0 | 108 | 83 |
| flight | 170 | 122 | 56.3 | 11.9 | 1.70 | 1.30 | 6.0 | 218 | 134 |
| character switch | 437 | 409 | 16.8 | 21.2 | 1.00 | 1.60 | 51.1 | 383 | 328 |
| big map (*) | 195 | 18 | 13.5 | 4.5 | 0.30 | 0.40 | 0.0 | 62 | 45 |
| autosave (*) | 390 | 100 | 21.0 | 6.3 | 1.70 | 1.70 | 0.0 | 98 | 76 |
| **all of play** | **205** | **144** | **84.7** | **31.6** | | | **17.9** | | |

**lite, medium** (long frames a minute, and the longest frame's script time in ms)

| Scene | Long a minute before | after | Worst before | after | Script median before | after | Over 8 ms a minute after | KB a frame before | after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| click on Play | 88 | 70 | 97.4 | 87.0 | 4.60 | 7.60 | 69.6 | 2097 | 2864 |
| first minute | 196 | 209 | 66.6 | 31.6 | 1.60 | 2.10 | 58.9 | 240 | 228 |
| suburbs, driving | 684 | 263 | 82.8 | 13.3 | 1.60 | 2.10 | 47.9 | 364 | 166 |
| country, driving | 46 | 46 | 8.5 | 15.3 | 1.30 | 1.90 | 9.6 | 103 | 82 |
| city, driving | 69 | 105 | 8.1 | 46.9 | 1.80 | 2.10 | 18.0 | 178 | 152 |
| city, on foot | 82 | 108 | 6.0 | 15.1 | 1.70 | 2.50 | 24.0 | 224 | 190 |
| into a shop | 60 | 56 | 11.4 | 15.0 | 2.00 | 2.20 | 3.8 | 209 | 190 |
| police chase | 130 | 174 | 132.9 | 48.1 | 3.00 | 3.10 | 87.2 | 469 | 443 |
| storm at night | 63 | 72 | 8.3 | 23.7 | 1.60 | 1.70 | 6.0 | 131 | 83 |
| flight | 85 | 118 | 77.6 | 9.2 | 1.20 | 1.40 | 4.0 | 135 | 149 |
| character switch | 557 | 375 | 13.1 | 19.0 | 1.30 | 1.50 | 59.8 | 374 | 374 |
| big map (*) | 315 | 84 | 20.1 | 7.6 | 0.30 | 0.40 | 0.0 | 59 | 51 |
| autosave (*) | 473 | 93 | 24.7 | 5.8 | 1.90 | 1.60 | 0.0 | 107 | 82 |
| **all of play** | **185** | **154** | **132.9** | **48.1** | | | **36.5** | | |

**lite, high** (long frames a minute, and the longest frame's script time in ms)

| Scene | Long a minute before | after | Worst before | after | Script median before | after | Over 8 ms a minute after | KB a frame before | after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| click on Play | 76 | 77 | 114.8 | 78.1 | 17.80 | 11.90 | 77.0 | 2258 | 2177 |
| first minute | 251 | 233 | 74.1 | 33.4 | 2.20 | 2.80 | 100.4 | 327 | 303 |
| suburbs, driving | 240 | 321 | 22.0 | 45.2 | 2.00 | 2.20 | 57.5 | 217 | 184 |
| country, driving | 151 | 125 | 22.0 | 12.3 | 1.70 | 2.00 | 21.6 | 148 | 87 |
| city, driving | 264 | 158 | 27.4 | 35.1 | 2.50 | 2.90 | 77.7 | 294 | 214 |
| city, on foot | 53 | 98 | 43.8 | 17.3 | 2.30 | 2.50 | 19.2 | 268 | 225 |
| into a shop | 60 | 56 | 12.1 | 11.1 | 2.90 | 3.10 | 11.2 | 240 | 257 |
| police chase | 618 | 415 | 39.5 | 51.9 | 4.40 | 4.80 | 415.4 | 867 | 569 |
| storm at night | 328 | 136 | 16.6 | 30.5 | 2.00 | 3.10 | 87.9 | 228 | 93 |
| flight | 194 | 198 | 62.8 | 29.4 | 1.50 | 2.10 | 25.9 | 175 | 142 |
| character switch | 464 | 139 | 57.3 | 13.5 | 1.90 | 3.40 | 79.6 | 363 | 170 |
| big map (*) | 420 | 867 | 23.4 | 21.9 | 0.40 | 0.50 | 12.0 | 70 | 84 |
| autosave (*) | 482 | 53 | 15.9 | 9.5 | 2.20 | 2.70 | 6.7 | 146 | 155 |
| **all of play** | **273** | **209** | **74.1** | **51.9** | | | **105.1** | | |

**full build, verylow** (long frames a minute, and the longest frame's script time in ms)

| Scene | Long a minute before | after | Worst before | after | Script median before | after | Over 8 ms a minute after | KB a frame before | after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| click on Play | 497 | 948 | 90.5 | 87.2 | 1.60 | 20.50 | 947.9 | 1637 | 4073 |
| first minute | 264 | 226 | 75.7 | 69.8 | 1.90 | 1.90 | 50.9 | 125 | 150 |
| suburbs, driving | 695 | 235 | 94.2 | 14.4 | 2.20 | 1.80 | 38.4 | 451 | 163 |
| country, driving | 271 | 91 | 9.4 | 15.8 | 1.80 | 1.60 | 7.2 | 164 | 89 |
| city, driving | 75 | 99 | 9.7 | 39.8 | 1.80 | 1.80 | 9.0 | 65 | 75 |
| city, on foot | 71 | 77 | 83.2 | 24.6 | 1.90 | 1.60 | 4.8 | 95 | 83 |
| into a shop | 45 | 22 | 6.3 | 14.2 | 1.70 | 1.40 | 3.7 | 65 | 61 |
| police chase | 308 | 290 | 74.9 | 98.0 | 2.20 | 2.80 | 98.5 | 338 | 358 |
| storm at night | 66 | 68 | 9.8 | 28.8 | 1.50 | 2.10 | 8.0 | 76 | 91 |
| flight | 143 | 126 | 128.1 | 8.1 | 1.40 | 1.60 | 2.0 | 143 | 159 |
| character switch | 503 | 405 | 47.7 | 26.3 | 1.40 | 1.70 | 86.5 | 358 | 358 |
| big map | 72 | 47 | 10.5 | 4.3 | 0.40 | 0.50 | 0.0 | 52 | 41 |
| autosave | 213 | 97 | 11.7 | 5.9 | 1.50 | 1.60 | 0.0 | 123 | 94 |
| **all of play** | **238** | **165** | **128.1** | **98.0** | | | **32.0** | | |

**full build, high** (long frames a minute, and the longest frame's script time in ms)

| Scene | Long a minute before | after | Worst before | after | Script median before | after | Over 8 ms a minute after | KB a frame before | after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| click on Play | 60 | 47 | 100.5 | 113.0 | 1.50 | 15.90 | 47.2 | 2532 | 3283 |
| first minute | 269 | 208 | 71.4 | 61.9 | 2.70 | 4.10 | 207.9 | 638 | 306 |
| suburbs, driving | 239 | 218 | 109.1 | 23.5 | 2.40 | 2.90 | 105.3 | 558 | 162 |
| country, driving | 249 | 146 | 35.4 | 39.8 | 2.30 | 2.70 | 52.7 | 506 | 155 |
| city, driving | 129 | 115 | 18.4 | 29.1 | 2.90 | 3.80 | 106.5 | 520 | 213 |
| city, on foot | 107 | 46 | 62.6 | 18.1 | 2.90 | 3.80 | 36.0 | 590 | 230 |
| into a shop | 120 | 168 | 20.7 | 27.3 | 2.90 | 4.20 | 168.4 | 656 | 217 |
| police chase | 397 | 394 | 84.2 | 33.9 | 4.40 | 4.80 | 394.0 | 1121 | 617 |
| storm at night | 158 | 204 | 24.1 | 76.4 | 2.70 | 3.10 | 122.9 | 625 | 126 |
| flight | 155 | 287 | 125.7 | 58.4 | 1.30 | 2.00 | 39.5 | 184 | 219 |
| character switch | 609 | 474 | 16.8 | 27.1 | 1.70 | 1.90 | 87.6 | 441 | 378 |
| big map | 48 | 191 | 6.1 | 9.9 | 0.30 | 0.40 | 6.0 | 34 | 43 |
| autosave | 160 | 140 | 19.4 | 9.5 | 1.80 | 2.10 | 13.3 | 391 | 90 |
| **all of play** | **233** | **222** | **125.7** | **76.4** | | | **141.3** | | |

(The medians are 0.3 to 0.8 ms higher after: the soft cars' bodies, which came in bursts
of 4 to 29 ms, are now a slice of every frame while a car is being bent. A first "after"
run of the full build at High had the frame rate on Automatic; the tuner took it to an
even 30 after the chase, where the main thread's slowest 5 % of frames went over 85 % of a
60 a second frame, and three scenes ran at 30. Frames of twice the length do twice the
physics, so the session holds 60 by hand since, and the table is that run.)

**What is left, by what the session measures now.**
- **Collections of the old generation.** On the page's own thread 9 to 13 in five minutes,
  the longest 49 to 115 ms (115 on the full build at High, a heap of 1.36 GB; main had 8,
  the longest 29 and 47 ms on the full build: their length is chance, their number is not). They are the
  longest frames left: the 98 ms under `Traffic` and the 67 ms under `People` in the
  tables are a collection that fell in that part. What makes them is the size of the heap
  and the large buffers made in play (3.4 MB of geometry copied for every physics car,
  the streamed land), not the small garbage, which is down. Not done: keeping the
  geometry's copies off the heap once they are on the graphics card.
- **The click on Play**: 160 to 200 ms in the click and 80 to 90 ms in the first frame
  (the HUD's first drawing, the player's car made soft, the places and the fleet near).
  With shadows on, the first frame also draws the shadow warm-up, seconds in software
  rendering and not measurable here.
- **The detailed people** (full build): the joints' solver and the hair's simulation are
  the largest steady cost (0.5 ms a frame for the hair alone on the build machine) and
  the commonest long frame, 316 to 396 a session at up to 30 ms without a collection.
- **Single frames of 10 to 23 ms** from the buildings' update in the city, the HUD (11 to
  21 ms now and then), the animals (16 ms), the traffic, the weather's ground (10 to
  28 ms), streaming during a flight or after a switch of character (12 to 20 ms).
- **The renderer on the full build**: 380 to 710 draw calls a frame at High against a
  budget of 200, three shader programs compiled in play at High, and uploads of 1.8 MB
  per twentieth frame on average (21.5 MB in one frame after a switch of character).

## Sound

**Round 18 (steadier sound, more voices).** The sound now asks the browser for a 60 ms output buffer
(Settings, Sound, *Sound buffer*: Stable, Extra stable for a busy or weak computer, or Low latency, the
old 10 ms); with the old one a busy moment ran it dry and the sound chopped. Short sounds at a place have a
ceiling per quality level, fewer voices get HRTF panning, and when the browser reports that the sound
could not keep up, HRTF goes and the ceiling falls until it is steady again (`audio/audio.js` watchStrain).
Every speaker keeps a voice of their own: all the browser's voices are used (online ones while online),
townsfolk are spread over them by a key of their own, and the main characters have fixed, clearly different
pitches and rates (`audio/speech.js`). Tests: `web/test/audio_stability.mjs`, `web/test/voices.test.mjs`.
Crash cars (soft bodies) are at most 100 nodes and 600 beams (`physics/softbody_vehicle.js`,
`web/test/softbody_budget.test.mjs`). See REPORT-sbs-r18-fixes.md.

Everything heard is computed by the page while it plays. There are still no audio
files (the file has to work offline), but the sounds are no longer bare oscillators:

- **Engines** are trains of exhaust pressure pulses, one for every cylinder that
  fires, at the engine's real firing frequency (rpm / 60 x cylinders / 2). Each pulse
  differs a little from the last in strength and timing, each cylinder keeps its own
  character, the pulses ring in exhaust resonances that stay put while the revs move
  through them (a different set for every engine), a pipe echoes them, the silencer
  opens with load, and the rush of gas behind each pulse and the intake are noise. A
  V engine's second bank arrives a little late, which gives the cross-plane V8 its
  uneven beat. Idle wanders and is lumpier; lifting off at speed pops and crackles; the
  rev limiter cuts in bursts; getting in works the starter, whose whine sags on each
  compression stroke before the engine catches and flares. Load opens the silencer and brightens it; a gear change lifts the throttle for a moment. It runs in an AudioWorklet
  (`audio/dsp.js`, `audio/engine.js`). The worklet's code is handed over as a `data:`
  URL: a page opened from `file://` has no origin, and Chromium refuses a worklet module
  from a Blob URL there ("blob:null/..."); the Blob URL is the second try, and where
  there is no AudioWorklet at all the same code runs on the main thread in a
  ScriptProcessorNode. Camry and taxi: inline four; Golf: turbo four; Transit: diesel
  with knock; Grand Cherokee: V6; F-150, Camaro and the Police Interceptor: three
  different V8s; Aventador: V12; motorbikes, boats and the Cessna have their own.
- **Tyres and road**: rolling noise by speed, lower rumble, spray on a wet road,
  gravel or sand off the road (a crackle of small stones), squeal as three narrow bands
  of noise that follow the slip, start a little high and never hold still, a scrape
  along walls.
- **Weather and place**: wind by speed with gusts; rain as a hiss, a patter and single
  drops, each its own tick, duller on the car's roof; thunder as a crack and a rolling
  rumble that darkens, late by the distance at 343 m/s; the city as two noise beds that
  drift on their own, a far car now and then, a horn, a siren, quieter at night and in
  the hills; surf near the water, wind in the trees, crickets at night.
- **Things that happen**: crashes are a thump, bursts of noise for the crumpling metal,
  seven decaying modes of a steel panel and, when hard, glass; scaled by how hard.
  The horn is two reeds a third apart that speak a little flat and settle. Police
  sirens wail (650 to 1540 Hz, once every four seconds) and switch to the yelp when
  close. The car door, the indicator relay (the car now indicates by itself when the
  wheel is held over at town speed, and the lamps blink in step with the relay), menu
  clicks, race beeps, cash and a brass fanfare.
- **Space**: see Places and Spaces below. The sum goes through a limiter and a soft
  clip that cannot pass full scale. Every parameter is moved with `setTargetAtTime`,
  never stepped.
- **Polish**: a gear change has the clutch's clunk, and on a car with the garage's
  turbo or supercharger a crack from the exhaust as the throttle comes back; the turbo
  whistles as it spools and blows off when the throttle is lifted; engines pop and
  crackle on the overrun (more on the sporty ones).
- **Radio**: nine stations (`audio/radio.js`, `audio/songs.js`, `audio/kit.js`). See "The
  stations" below. Comma and full stop (or the d-pad) change station while driving. A
  station is a broadcast: its song runs on a clock of its own, so getting out of the car
  and back in finds it further on. It is heard from the car's speakers (small door
  speakers: no deep bass, a forward middle). Tuning in, and every two to four minutes
  after, the station speaks: one of three or four original lines of its DJ (through the
  spoken-lines queue below, so a DJ never talks over a person), else the station's ident
  (a sung chord and a sparkle for the pop stations, a scratch, an 808 and a "hey" for the
  rap stations); the band ducks under both, and under the chase music. The HUD shows the
  station, its kind of music and the song on air (a made-up title; it changes with the song).
  Other cars play the radio too: about a third of the traffic has a station on, heard
  faintly through their glass (four bars of each station, from a chorus, are rendered once into a loop,
  off the main thread, in an OfflineAudioContext).

**The stations.** Thirteen, in dial order (round 6 added 9 to 11 and My Music, the last). Every tune is made up by the code; no sample, recording,
lyric, name or melody of anyone else's is used. The six new ones are made by `audio/songs.js`
from a seeded plan of five songs each (a key, chord loops for each section, a two-bar tune
carried over the chords, and for the rap stations a flow), with drums as one-shot buffers made
once at start-up (`audio/kit.js`, a few at a time) and voices made of a saw wave through three
formant filters (words are never sung: "ooh", "ah", "hey" and syllables that follow a rhythm).

| # | Station | Kind | bpm | Key | What to listen for |
|---|---|---|---|---|---|
| 0 | Neon Daydream FM | dance-pop | 124 | A-flat major | four on the floor, the chords and bass pumping with the kick, plucked 3-3-2 stabs, a pre-chorus with a snare roll and a riser and a breath before the chorus drops, supersaw lead, "ooh/ah" choir; since round 6 female-sounding vocal chops (the voice's formants raised, cut into sixteenths that follow the tune, a scoop into each note, a stutter on the last beat of every fourth bar) |
| 1 | Pier Lounge | swung jazz | 88 | D major | walking bass, electric piano, vibraphone, brushes (kept) |
| 2 | Rust Radio | rock | 126 | E minor | overdriven power chords (kept) |
| 3 | Low Tide | chill | 76 | F | soft kick, held electric piano, vibraphone (kept) |
| 4 | Dusty Crates 91.7 | boom-bap hip-hop | 91 | F minor | swung hats, a dusty kick and snare, Rhodes-like seventh chords, a walking bass, vinyl crackle, a rhymed flow of syllables in the verses, chopped vocals in the hook |
| 5 | Night Shift 808 | trap | 140 (half time) | F-sharp minor | the clap on the third beat, 808 bass with slides, hat rolls and triplet bursts, bells, dark pads, ad-libs, a riser into the hook |
| 6 | Velvet Haze | cloud rap and R&B | 74 | E-flat minor | wide detuned chords, a soft 808, a sung hook with long notes, echo and hall reverb |
| 7 | Cherry Pillow Radio | bedroom pop | 100 | D major | a soft drum machine, fingerpicked Rhodes chords, a hummed tune doubled by a glock in the chorus |
| 8 | Laser Lagoon FM | synth-pop | 110 | E minor | a sixteenth-note arpeggio in an echo, a gated-reverb snare, a detuned square lead, a robotic "ah" choir |
| 9 | Voltage Riot 157 | rage | 157 (half time) | C-sharp minor | a fuzzed saw lead riff in sixteenths (one wave shaper and a cabinet band for every note: `songs_new.js` fuzz), a fuzzed 808 (`kit.js` rage808) with slides and octave jumps, hard clipped kicks, fast hats with rolls and triplets, shouted wordless flow and "yeah/hey" ad-libs, a riser and an impact into the hook |
| 10 | Blue Smoke Radio | melodic trap | 142 (half time) | A minor | dark held pads, long sliding 808s, half-time drums, a guitar-like pluck arpeggio ringing in the hall, a sung flow in the verses and a long sung hook with a second voice under it |
| 11 | Sugarpop Plugg | plugg | 146 (half time) | F major | soft FM bell tunes in the echo, a bouncy 808 (short notes jumping the octave), airy triangle pads, a soft kick, clap and snap on three, triplet hats, a high "ooh" in the hook |
| 12 | My Music | the player's own songs | - | - | see My Music below: files from the player's computer, kept in the browser |
| 13 | Link | a pasted link | - | - | (round 17) see Play a link below: Spotify, YouTube, SoundCloud or an audio file, in its own player |

The three round-6 stations are in `audio/songs_new.js` (their definitions and arrangers; songs.js
plays them like the others). Measured by `web/test/stations.mjs` (all checks pass): rage -22.9 dBFS
RMS, true peak -8.6 dBFS, 157.0 bpm found, sub 48 %, treble 1.1 % (the fuzz: the brightest of the
808 stations); melodic trap -21.9 dBFS, peak -9.3, 142.0 bpm, sub 79 %; plugg -23.2 dBFS, peak
-10.6, 146.3 bpm, sub 82 %, treble 0.1 % (soft). Step cost: 0.08 to 0.13 ms mean, 3.1 ms worst
(the first calls). No bass clips: the peaks stay 8 dB or more under full scale.

**My Music (`audio/mymusic.js`, `audio/tags.js`).** The player's own music files, played on the
last station. In the phone's Spotify app, **Add songs** opens the browser's file picker (audio
files, several at once) and **Add a folder** picks a whole folder where the browser can (Chromium,
Edge, Firefox). Each file's title and artist come from its tags, read by a small parser of our own
(`tags.js`: ID3v2.2/2.3/2.4 and ID3v1 in MP3, the ilst atoms of MP4/M4A, FLAC and Ogg Vorbis
comments, WAV LIST INFO and "id3 " chunks), else from its name ("Artist - Title.mp3"). The files
are kept in this browser's IndexedDB (database `sbs-mymusic`), so they are there the next time the
game is opened; **nothing of them is ever written into the game's file, the saved game or the
repository**. Where the browser refuses to store them (a private window, storage switched off) the
app says so and they play for the session only. Playing: one `<audio>` element whose sound is
taken into the game's graph (`createMediaElementSource`) and fed into the radio's bus at -10 dB
(records are mastered far louder than the stations made here): the car radio's speakers and room,
the ducking under speech and the chase music, a venue's muffling and the Music volume all apply.
It plays while the station is heard (in a car, or with earphones in) and pauses otherwise,
picking up where it was in any car and with any character; play, pause, next, previous, shuffle,
remove a song. The radio's HUD reads "Radio: My Music / Now playing: <title> - <artist>". No DJ
talks over it, and other cars never play it. Cost: nothing per frame unless it is the station
heard; then one check of a number a frame. Decoding is the browser's, streamed.

Also (round 6, asked for later): **drop** music files or a whole folder on the game's window at
any time (playing, paused or in a menu: `phone/mymusic_ui.js`; folders are read through); every
file is first tried by the browser's media pipeline (its metadata loaded in a spare element), and
the ones that cannot be read are named with the reason (a toast, the Spotify app and the settings);
the settings (and so the pause menu's Settings) have a **My Music** section: Add songs, Add a
folder, every song by artist with a Remove button, **Every car plays My Music** (getting into any
car puts the radio on My Music while it has songs) and **Outside music** (the game's own radio is
silent everywhere, so music from another tab or app is heard; engines, guns and voices stay; also
a row in Spotify). Spotify has an **Artists** view (from the tags) with an artist's own shuffle.

**Play a link (round 17: `game/linkplayer.js`, `audio/links.js`).** Paste a link and it plays inside the
game, in the service's own official player on a small "Now playing" card (top left; it can be minimised
to a thin strip, and closed). Where: **Ctrl+V** anywhere while the phone or the pause menu is open; the
phone's Spotify app, **Play a link** (a box to paste or type into, and the last ten links); Settings, My
Music, **Play a link** (the same box and list). What plays:

| Link | Player | From a file (`file://`) | From a website (GitHub Pages) |
| --- | --- | --- | --- |
| Spotify: open.spotify.com track, album, playlist, artist, episode, show; `spotify:` URIs | Spotify's iFrame API (play, pause; Spotify's own volume); the plain embed if the API's script cannot load | plays (30-second previews unless the browser is logged in to Spotify) | the same |
| YouTube, YouTube Music: watch, youtu.be, shorts, live, embed, playlist links | YouTube's IFrame Player API on an official embed (play, pause, volume, next and previous in a playlist) | refused by YouTube (error 153: no page address); the card says so and offers **Open on YouTube** | plays (checked from http://localhost) |
| SoundCloud tracks, sets (playlists), users | SoundCloud's widget and Widget API (play, pause, next, previous, volume, title) | plays | plays |
| audio files (.mp3 .m4a .aac .ogg .opus .wav .flac), or a link whose Content-Type is audio | an `<audio>` element; with CORS allowed by its server, through the game's sound graph (radio speakers, ducking, Music volume), else plainly | plays | plays |
| anything else | "This link can't be played inside the game" and **Open in browser** | | |

While a link plays the radio is on the station **Link** (the 14th, after My Music; heard everywhere):
the game's stations and My Music are silent, getting into a car keeps it playing (also with "Every car
plays My Music"), tuning the car radio away pauses the link and tuning back plays it on; closing the card
(or the end of the song) puts the radio back as it was. YouTube, SoundCloud and audio files follow the
game's master x Music volume (checked once a second) and the card's own slider (`sbs.links.volume`);
Spotify keeps its own volume. The last ten links are kept in localStorage (`sbs.links.recent`; the old
`sbs.spotify.links` come along once). Only official embeds and APIs; nothing is downloaded, recorded or
converted. Pasted text is read only through the URL parser (http, https and spotify: only, no user name
or password), every text on the card is `textContent`, and the iframes made here have
`sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"`
and `allow="autoplay; encrypted-media; picture-in-picture"`. Cost: nothing until a link is pasted (one
`paste` listener); the card, its player and its once-a-second timer are made then and removed on close;
nothing runs per frame (audio.js compares the station number once a frame). All editions (Mini too:
Ctrl+V and Settings, its phone has no Spotify app). Test: `web/test/musiclink.mjs`; report:
`REPORT-sbs-r17-musiclink.md`.

Each song has a form of intro, verse, pre-chorus (the pop stations), chorus or hook, bridge and
outro; every bar's chord is voiced close to the last, drums and bass change between sections
(a fill at the end of every fourth bar), timing and velocity are humanised, and the sidechain
is a dip on the chords and bass scheduled with every kick. The club (`venues.js`) plays
Neon Daydream FM. Songs are kept in `st.cache`, built one at a time after start-up (a job each,
`Radio.later`); the loops for other cars' radios are rendered once from a chorus.

The score (`audio/music.js`) is moved the same way: the menu is a lo-fi hip-hop beat (82 bpm,
A minor: dusty kick and snare, swung hats, crackle, Rhodes-like keys, a walking sub), the play
cue is a trap beat (140 bpm half time, E minor: an 808 that slides, hats with rolls, a clap on the
third beat, a bell arpeggio, stabs and a lead) whose layers still rise with the wanted level.

**Places (`audio/spatial.js`).** Whatever happens somewhere is heard from there: other
cars' engines, tyres and radios, horns, police sirens, gunshots and what bullets hit,
crashes, glass, explosions, sparks, footsteps, screams, birds and gulls, the surf, a
tornado, a fire, the emergency sirens at a disaster. All of them go through a fixed
pool of voices (input, gate, a lowpass for the air, level, a PannerNode) that never
grows: 12, 20, 28 or 32 voices for the Low, Medium, High and Ultra quality, of which
0, 4, 8 or 12, the ones that matter most just now, pan with HRTF and the rest with
equal power. The level follows an inverse law from a reference distance that each kind
of sound has (a gunshot 12 m, a footstep 1.5 m, an explosion 30 m) down to nothing at
its maximum; the lowpass closes with distance (about 11 kHz at 100 m, 4 kHz at 400 m:
the air takes the treble first); sirens and passing cars are Doppler-shifted by the
speed at which they and the listener close or part (a ConstantSource summed into the
detune of their sources). A ray from the listener to each sound against the city's
colliders (five times a second) finds a building in the way: the sound is then about
11 dB quieter and its lowpass nearly shut; if it can still go over the roof, half
that. A new sound takes a free voice, or the voice of the least audible one playing,
or is dropped when everything playing matters more; at most six a frame start a new
voice (more at the same place share one). The sounds' own short-lived nodes are
disconnected when they end (`GameAudio.track`), and `audio.stats` counts what is made.

**Spaces (`audio/spaces.js`).** The reverb follows the place: between tall buildings
("canyon": slaps off the facades and a bright 1.7 s tail), among houses ("suburb":
0.85 s, soft), in open country (almost dry), under a bridge deck or in a tunnel
("underpass": dense and boomy, 2.3 s). Indoors `game.audio.setSpace({ kind: 'indoor',
volume, soft })` gives a room of that many cubic metres whose tail lasts what Sabine's
formula says for walls that soak up `soft` (0 hard, 1 soft); `setSpace(null)` is
outdoors again (the burglary's search calls them now; the interiors piece can do the
same). The impulse responses are computed at start-up or the first time a room of that
size is asked for, and two convolvers crossfade, so a change of space is never a jump.
In a car with the windows shut the world outside is muffled (a lowpass near 900 Hz,
about 7 dB down) and the cabin has its own sound (a little boom round 95 Hz in whatever the
car makes, the fan); broken windows (or `vehicle.windowsDown`) let the world in again;
indoors the walls take more of it.

**Life (`audio/life.js`).** Footsteps, the player's and the nearest three people's,
by what is underfoot (asphalt, grass, sand, a wooden floor indoors, a splash when wet);
a scream or a shout now and then when people run from something (a buzz at the pitch
of a voice through three formants); birds in the trees by day, gulls over the shore, an
owl at night; crickets at night as before.

**Music (`audio/music.js`).** Besides the radio there is a score, also written by the
code as it plays (no audio files and nobody else's tune: common minor-key progressions,
melodies drawn from the scale by a seeded random walk). On the title screen the menu
theme: slow pad chords, a bell arpeggio in an echo, a soft sub bass, a melody from the
second phrase, a soft kick from the third (A minor, 84 bpm; browsers start sound only
after a click, so it begins with the first click on the title screen). In play the score
is silent until something happens: during a mission a tension bed (pad and a low pulse),
in a mission's fight, chase or escape more; with the police after you it rises with the
wanted level, layer by layer (pad, pulse bass, hats, drums, a string ostinato, brass
stabs, a lead: E minor, 132 bpm), holds for seven seconds after they lose you and then
falls off over about fifteen. The radio goes down under it as it rises (to 30 % at full),
and both go down a little under speech. The score's instruments are a few long-lived
oscillators and looped noises made once; a note is only automation on their frequency
and gain, so it makes no nodes and changes no connection while it plays; it is scheduled
a second ahead; when it is silent its bus is taken off the output and costs the audio
thread nothing. Volume: Music volume (the same as the radio's). In the sound test:
"Score" (mission, two stars, five stars).

**Voices (`audio/speech.js`, `game/voicelines.js`).** Spoken lines with the browser's
speech synthesis, only with voices that run on the device (`localService`: nothing goes
over the network). Each character has a voice of their own: one of the device's voices
chosen by their name (a woman's line prefers a voice whose name says so, where the device
names them), with a pitch (the roster's own `voice` pitch for townsfolk and the mission
cast) and a rate. Who speaks:

| Who | When | Subtitle |
| --- | --- | --- |
| Townsfolk | the player walks up to them on foot, calm and unarmed (a greeting by the hour; they stop for it); bumped on foot; knocked over by the player's car; hurt by a shot; near gunfire; the car taken from them or next to them | no |
| Police | the wanted level rises (from the nearest patrol car); now and then from officers out on foot; "lost him" on the radio when the stars go | yes |
| Mission givers and the story's characters | every line of a mission's scenes (the subtitles the missions already showed) | yes (the mission's) |
| DJs | as before | no |

One line at a time: lines wait in a queue of four by priority (story, police, townsfolk,
greetings, DJ); a line that waited too long is dropped (a townsperson's after 1.6 s), a
townsperson does not speak again within eight seconds, each kind has a pause after it,
and a story line cuts in over a lesser one, so they never overlap and never chatter. A
scene waits for its line to be said (three seconds at most); E or Space skips it. The
volume is Voices volume times Sound volume, less for someone far off; beyond 35 m a
townsperson is not heard. Where the device has no voice (or speech is missing) the line is
a murmur: a buzz at the voice's pitch through vowel formants, a syllable at a time, from
where the speaker stands (one long-lived voice of the spatial pool), with the subtitle if
the line matters.

**Dialogue (`game/dialogue*.js`, `audio/deck.js`, `audio/speechtext.js`, `game/charvoice.js`).**
Every line the game can say is in one table of situations (`dialogue.js`; the writing is in
`dialogue_chars.js` for the four, `dialogue_npc.js` for townsfolk, drivers, the police, shops,
going-out places and jobs, `dialogue_phone.js` for texts, calls, meetings and receipts; the
mission scenes stay in `missions/data.js` and `campaign.js`). A line is chosen from a deck
(`audio/deck.js`), not at random: the cards just played go to the back, the last few plays of
a situation (its window, 60 to 70 % of its plain lines, at most ten) are never drawn again, and
a speaker does not repeat what they said lately. A line can carry tags (`p` persona, `d` district
kind, `w` weather, `h` part of the day, `f` what the player is doing: a car at speed, a gun in hand,
the police, a taxi, a mask) and is then preferred when the moment fits; plain lines fill the rest.
What the game looks at is in `dialogue_ctx.js` (looked at when someone is about to speak, never per frame).

| Who | Situations (each with at least four lines, most five to ten) |
| --- | --- |
| Mara, Dez, Lena, Tomas (`charvoice.js`, each with a voice of their own: Mara quick and dry, a taxi driver's eye for routes; Dez slow and large, weighing everything in tonnes and lunches; Lena clipped, counting breaths and metres; Tomas courteous and wry, seeing doors and latches) | hurt, kill, near miss, crash, being chased, losing the police, arrested, shopping, low health, night, rain, a good shot, a funny moment (a fall, the water), a landmark, meeting another of the four (and what each says to each of the others), idle remarks, a bar, a job done, the wanted level rising |
| Townsfolk (`voicelines.js`) | a greeting by hour, weather, district and persona (suit, worker, student, elder, tourist, jogger, tough); bumped; knocked over; gunfire; hurt; a car taken; a car going too fast past them; a gun pointed at them; the police after the player; a taxi; a mask; the weather |
| Drivers | their car hit; cut across |
| Police | the stars rise (from the car, by what the player does), officers on foot, the chase, "lost him", the dispatch radio, busted |
| Shopkeepers, barber, tattooist, gun shop, dealer; bar, club, gym, bowling, arcade, cinema | a greeting (the clothes shop by its band, a mask, a rich player), thanks after a good sale, the keeper as the player walks into a room |
| Jobs and encounters | the taxi fare names the place, talks on the way, the rough ride, thanks or no tip; the paramedic's patient (aboard, at a knock, thanks); the bus (people boarding, late); tow and the stranded driver; the robbery's keeper; the offender who gives up; the drunk; the fighters; the bounty; the lost dog's owner; eight conversations of four lines for a lift |
| Phone | each giver's own lead in a job text (Odile, Bram, Ines, Sunny, Hester, Pell, Ro, Cass, Noor), the tips by weather and hour, six greetings each when the four ring each other, sixteen exchanges when they meet, the receipts' closing lines |

**Delivery (`audio/speech.js`, `audio/speechtext.js`).** The text is made fit for a voice first
(`speakable`): "$250" is "two hundred fifty dollars", "km/h" "kilometres an hour", "Mr" "Mister",
"10:30" "ten thirty", "14th" "fourteenth", "1998" "nineteen ninety-eight", "&" "and", markup and symbols
dropped. A line over 80 characters is cut at the ends of sentences and, if a sentence is still
over 110, at a comma, each piece said as its own utterance with a pause (0.14 s a comma, 0.34 s
a full stop) between; a short line stays one piece. A mood changes rate, pitch and volume (calm,
angry, scared, hurt, joking, whisper, shout, tired), so does the speaker's age and kind (elder, young;
radio, cop). The voice: each named person is given the best of the device's local voices (the sex the
device names, the accent they prefer, a natural kind over a robotic one) in a fixed order, a different one
for each while there are voices enough, and the same one every time. Subtitles come with the voice (the missions'
too, through the speech) piece by piece and go when it ends; a subtitle someone else put up is not wiped.
Priorities: story over reactions (the police, the played character's own remarks, a townsperson's cry) over
chatter (greetings, idle remarks, the radio's DJ); a higher class cuts a lower one that is being said unless
that is more than 70 % said, a lower one never cuts a higher; one line at a time, one queued line a
speaker, the same words not twice in twenty seconds. A voice that never says it has ended is cancelled after
1.8 times the estimate and the line goes on to the next piece; a paused browser is resumed; a piece that has
gone on over 8 s gets a pause and resume (browsers stop at about 15 s); a stale utterance is cleared before a new
line; a finished utterance's handlers are let go and there is one listener (`dispose()` takes it off). The game
music and the radio go down under any line that is not the DJ's, as before. Voices volume times the sound
volume times the mood times the distance sets the loudness; Voices at 0 says nothing aloud and still shows the subtitle.

**Not verified (dialogue).** Nobody has listened: the build machine has no audio device, and the tests use a
stand-in for the browser's speech that keeps time like a voice. Which voices a device offers, how the mood
multipliers sound on them (a whisper is only quiet, low and slow), whether the pauses between pieces feel natural,
and how long a real voice takes over a line were not heard.

**Acting.** The one who speaks acts it: a townsperson turns to the player, talks with
hands and head (angry arms for a complaint) and the mouth opens and shuts with the
syllables (`game.people.speak(ped, secs, mood)`, the poses' `talk` and `angry` actions and
the `talk` face). In a mission's scene the giver turns to the player while talking, and
the camera frames whoever is speaking over the other one's shoulder (the giver and the
player, when both are on foot), eased from shot to shot; otherwise it circles as before.

**Measured** (`web/test/music.mjs`, in the real game with the speech stubbed): the menu
theme plays after the first click on the title; in play the score is silent with no
police, at one star at 0.45 (pad, pulse, hats), at four at 0.86 (drums, ostinato, brass),
held at 0.86 four seconds after the police went and down to 0.05 thirty seconds later;
with the score held at full for 15 s (135 steps) every node made and every connection in
that time was traced to the function that asked for it: none was the score's (its notes
are automation on long-lived nodes; the 364 nodes made were footsteps); a 0.9 s stall moved the radio on by 146 steps where the
clock said 155 (it skipped, it did not restart); twelve townsfolk lines at once: one said,
no overlap; a story line cut in over a townsperson; Voices 50 % with Sound 80 % gave an
utterance volume of 0.46, Voices 0 none; three characters had three different pitch and
rate pairs; a bumped townsperson turned to the player with the angry arms and the talking
face; with no voices a murmur; the prologue's six lines were said one after another, each
with the speaker's voice, the camera over the listener's shoulder; 120 s of busy play
(radio changing station every 10 s, the score at full, gunfire, lines): 61 then 58
short-lived sources playing on average, at most 81, 76 nodes made a second, all let go.

**Not verified (music and voices).** Nobody has listened to the score or the two new
stations: the build machine has no audio device, and the numbers (`web/test/music.mjs`)
show that they play, rise and fall, make no nodes and pile nothing up, not that they
sound good. The spoken lines were tested with a stand-in for the browser's speech (it
keeps time like a voice and counts overlaps); which voices a real device offers, how
they sound at these pitches, and how long they really take were not heard. Some browsers
(Firefox on Linux without speech-dispatcher, many phones) have no local voices: there the
murmur and the subtitles are what is heard and seen.

**Why the sound glitched, and what was done.** Measured with `web/test/audio_glitch.mjs`:
the real game drives with the radio on while the main thread is made slow on purpose
(normal; every frame 45 ms longer; a stall of 0.25 to 0.9 s every few seconds) and the
sound's own work is counted. The causes found, by measurement:

| Cause (measured) | Before | Now |
| --- | --- | --- |
| **The radio started its song again on every slow frame.** It scheduled its notes only 0.3 s ahead, and when a frame came later than that (a stall, a save, streaming land, or simply 3 to 7 frames a second on a loaded machine) it took the gap for "not playing yet" and began the song at bar one, with the notes that were due all at once: a jump and a jumble of notes | 10 restarts in 63 s of driving (5 at about 7 fps, 2 with every frame 45 ms longer, 3 with stalls of 0.25-0.9 s) | 0 restarts in 113 s, though this run was at 0.1 to 0.3 fps (the machine was shared with other tests); a stall longer than the lookahead now skips the missed steps and the song goes on where it would be; notes are scheduled 0.8 s ahead; notes not yet started are taken back when the station changes |
| **A change of reverb space was a main-thread hitch.** Every change (city canyon, suburb, open land, underpass; it could flip every 1.5 s at the edge between two) made a new ConvolverNode and set its impulse response | setting a 0.9 to 3.5 s impulse response: 19 to 57 ms (median of five, up to 187 ms) on this thread | each space's convolver is made once after start-up (one a job) and kept; a change only reconnects (0 made during the probe); the place must say the same for 1.5 s before the reverb follows |
| **A voice taken by a louder sound was cut off mid-sample** (a click) | the sounds through it were disconnected at once | they fade out in a few milliseconds and are disconnected 40 ms later |
| Sources started after their time (they play late, bunched with the next) | 2 in 63 s | 8 in 113 s, all in the stall phase at 0.1 fps, up to 100 ms (the thread was not running at all) |
| Parameters set once a frame step at the frame rate | at 8 fps, share of the level's movement at the frame rate: siren going by 15.7 %, car going by 12.9 % | 14.9 %, 12.8 %: time constants are never shorter than half a frame now; a small effect, measurable only below about 10 fps |

What was not a cause: the audio context was never suspended or resumed during play (0
calls), short-lived sources playing at once stayed between 20 and 50 (no pile-up),
AudioParam automation was 10 to 21 calls a frame (nothing accumulates: the browser drops
events once they are past), no sample-rate mismatch (every buffer is made at the
context's rate; the other cars' radio loops are 22.05 kHz buffers that the browser
resamples). The build machine's audio thread itself was late by up to 74 ms when the
machine was loaded, which no code in the page can change; on a slow laptop the remedy is
the same as for the picture (fewer things at once: Very low, the voice pool's 12 voices).

**Hooks for other pieces.** `game.audio.at(x, y, z)` (or `at(vector)`) returns a handle
for a sound at a place: `.burst()`, `.tone()`, `.impact()`, `.knock()`, `.thud()`,
`.glass()`, `.toot()`, `.explosion()`, `.sparks()`, `.shout()`, `.footstep()`. Guns:
`weapons.sound.at(pos).shot(...)`, `.hit(...)`, `.ricochet(...)`. Animals:
`game.audio.animal('dog' | 'bird' | 'gull' | 'cat' | 'cow' | 'crow' | 'owl', x, y, z)`;
people: `game.audio.voice('scream' | 'shout' | 'hey', x, y, z)`; spoken lines:
`game.audio.speech.say(text, { kind: 'story' | 'mission' | 'police' | 'ped' | 'greet', who,
female, name, at: { x, y, z }, sub, actor })` (returns the queued line; `speech.busy(line)`,
`speech.stop()`), lines from the lists `LINES` of `audio/speech.js`; acting:
`game.people.speak(ped, secs, 'talk' | 'angry')`; the score held at a level:
`game.audio.score.force(0..1)` (null lets go); rooms:
`game.audio.setSpace(...)`; the quality tier: `game.audio.setQuality(name)`. The old
calls (`audio.burst`, `impact`, `toot` and the rest without a place) still work and
sound at the listener. The weather's state may give `x, z` for the tornado, a fire and
the sirens at a scene (the disasters now do); without them they are placed by the side
and the distance they give.

**Sound test.** Settings, "Open the sound test", or the page opened as
`SBS-SandboxSimulator.html#soundtest` (nothing else is built then): every sound on a button or a
slider, and "Save as WAV" for the scenes listed below.

**Nobody has listened to any of this.** The build machine has no audio device. What
could be done instead: `node web/test/audio.mjs` renders 29 scenes with the game's own
audio graph into an OfflineAudioContext in Chromium (engine in its AudioWorklet,
spatial voices with HRTF, reverb, limiter and all), saves them as
`web/test/audio/*.wav` (44.1 kHz, 16 bit) and measures them; the engine voice is also
run in node for all eleven engine types (`NH_AUDIO_ONLY=regex` renders only some). The
scenes for the places: a police car going by with its siren (the Doppler shift of the
yelp against what 25 m/s past at 8 m gives, left then right), a pistol in the open and
the same shot with a building in the way (quieter and darker), a clap outdoors and in a
room (the tail's slope against Sabine's formula), the city through a building's walls,
the station's jingle, and a car at the lights whose radio comes on. The numbers show
that the sounds are built as intended. They cannot show that the result is pleasant,
that the levels suit real loudspeakers, or that it sounds "natural": that needs ears,
and the WAV files and the sound test are there for that. Nor does a file rendered
offline hold the DJ's speech (it is the browser's, outside the audio graph), so that
was not heard or measured either; the jingle was.

**Sound effects, accuracy pass (`web/test/sfx_accuracy.mjs`).** "The sound does not sound accurate" was taken as a
list of things that can be measured. The code is in the files of the sound effects only; each class below says what
the sound now follows.

| Class | What it follows now |
| --- | --- |
| Engines (`audio/dsp.js`) | The engine of a car comes from its own model, not from five classes: `engineOf(vehicle)` takes the profile and driving spec (power, mass, class, rear engine, electric) and a short table of well-known models, so 144 models have 13 voices instead of one: inline three (small cars), inline four, turbo four, V6, V8 (muscle, truck, police), V12, air-cooled flat four, flat six, diesel four (vans), diesel six (lorries, buses, tractors) and an electric motor. Every firing frequency is rpm x cylinders / 120 (at the engine's own idle and red line, from the car's spec). An electric motor has no firing: a whine at 12 x shaft speed (and its 2nd and 3rd harmonic), silent at a stand, swelling with torque. A diesel's knock is stronger at low revs; pops and crackles on the overrun are sharp cracks (not softened by the silencer) on tuned engines only. |
| Guns (`audio/gun_audio.js`) | A shot is a crack (a very short bright click of the bullet's shock wave, none for a shotgun's subsonic round and a suppressor), a bark (the muzzle gas), a boom (a low thump sliding down in pitch: 190 Hz pistol, 125 rifle, 70 sniper, 52 cannon), a rumble, the mechanism (slide, bolt carrier) 30 to 100 ms later, the case on the ground 0.2 to 0.36 s later (brass rings three times, a shotgun hull thuds), and what the place sends back: none in a room (the reverb is the room), one faint far slap in open country (0.42 s), two among houses, four quick slaps between tall buildings, seven ringing ones in a tunnel. Full auto: each shot differs in pitch and level, and the extras thin out as the rate rises (full under 110 ms apart: about 40 nodes; lite under 50 ms: 8; rapid: 5), so that a minigun is a stream of separate shots at 5 nodes each. Bullets meeting metal, glass, concrete, wood, earth, a body or water each have their own sound; a bullet passing is a snap and a whip. |
| Distance (`audio/spatial.js`, `audio/audio.js`) | A sound at a place starts late by distance / 343 m/s (a one-shot's voice has a `delay`; `burst`, `tone`, `ping`, the horn and the gun's helpers add it), up to 3 s. The air's lowpass was there already. |
| Explosions (`audio/oneshots.js`, `game/destruction.js`) | A blast is the crack, a sub-bass thump (58 Hz sliding to 26 Hz), a body, a rolling rumble in three darker lumps, and debris (the heavy pieces thud, the light ones tick) for about 2.5 s; from where it happens and late by distance. When the pressure wave reaches the listener (343 m/s) a near one ducks the engine and the radio (to 0.15, back over about two seconds) and a close big one rings the ears (4.1 kHz, fading over four seconds). Before, `destruction.js` played a blast as a thunder clap and a car crash at the listener; it now calls `audio.explosion(x, y, z, k)`. |
| Crashes (`audio/oneshots.js`) | The level follows the energy (speed to the power 1.2); the higher modes of the panel ring only when it is hit hard; a wall (`impact(v, own, 'wall')`) thumps lower and rubble falls; water splashes. A 22 m/s crash peaks 6.6 dB lower than before (`CRASH_LEVEL`), so that guns and explosions are the loudest things. A scrape's three bands follow the sliding speed. |
| Tyres, wind, suspension (`audio/vehicle.js`) | The squeal band follows the slip, not the speed (it was already). A wet road hisses brighter and louder; grass and earth are a duller crackle than gravel. In a car with the windows up the wind is a quarter of what it is outside and lower in pitch; with a window open it is about 2.6 times louder and the low throb of the buffet grows. A jolt through the wheels (a change of vertical speed of 1.6 m/s in a frame) and a landing after 0.15 s in the air thump through the car (front axle, then the rear one). |
| Footsteps (`audio/life.js`) | A walker's heel lands first and the toe scuffs after it; a runner lands on the ball of the foot, harder, brighter and shorter. Gravel and metal join asphalt, grass, sand and wood. |
| Mix (`audio/audio.js`) | The master's soft clip now ends at 0.84 of full scale (-1.5 dBFS, before 0.97) so that the true peak between the samples stays under -1 dBFS. Order of loudness (the loudest 46 ms): explosion, shotgun and rifle, crash, engine at the red line (engine 3 dB down), siren, horn, city, rain, footsteps. |

**Measured** (`node web/test/sfx_accuracy.mjs`; 139 measurements; `web/test/audio/sfx_accuracy.md` has every number):
every engine type's firing frequency at five revs within 3 % (worst 0.4 %); the revs jumping 25 % to 65 % of the range:
no overshoot, no dip; a gear change from 80 % to 50 % of the range: the pitch follows the revs asked for within 3 %;
idle 8 dB or more under load with the level moving less than 0.5; an electric motor under -70 dBFS at a stand; tuned
engines add 1.8 to 7.7 dB of treble in the second after lifting off, ordinary ones none; the rev limiter's
modulation at 13 Hz; every weapon class has a crack above 2 kHz and a boom below 300 Hz (a rifle's crack 14 dB sharper
against its boom than a shotgun's) and no two classes closer than 1.5 dB in the third-octave spectrum; a suppressed
pistol 24 dB down; the shot's delay at 20, 120 and 480 m within 30 ms of distance / 343; a rifle shot indoors 0.42 s
long, between buildings 0.91 s, in a tunnel 1.41 s; fired on full auto at 750, 1,100 and 3,000 rounds a minute, every
shot counted separately in the audio, one voice of the pool busy, none dropped; seven materials, six surfaces and
four road surfaces all 2 dB or more apart in the spectrum; a siren's Doppler shift at 30 m/s within 5 % of theory; the
worst-case mix of everything at once: true peak (four times oversampled) under -1 dBFS in both ears.
**Not verified:** nobody has listened. The numbers say that each sound behaves the way its physics says, not that it
is pleasant, and the levels were set against each other by measurement, not on a real loudspeaker.

**The node budget** (`node web/test/audio_drive.mjs 300 high`): the real game drives
itself for five minutes with the police after it, traffic about, and every two seconds
a gunshot, every five glass, a scream, horns, an explosion every twelve, and every
thirty seconds forty sounds started at once; the audio's own counters are read every
ten seconds (`web/test/audio/drive.json`). On the build machine (software rendering,
heavily loaded, voice pool at High: 28 voices, 8 with HRTF), 303 s: the long-lived
graph is fixed at start-up (the pool's 32 voices, 12 emitters, the beds, the engine);
short-lived nodes were made at 93 a second on average (28,500 in all, most of them the
radio's notes), and the short-lived sources playing at once stayed between 15 and 97
(43 on average in the first half, 32 in the second: nothing piles up, every one is
disconnected when it ends); at most 19 of the 28 voices were busy, 1,756 one-shots were
asked for, 468 dropped as inaudible or over a frame's budget, 163 shared a voice, none
had to take one; forty sounds started in one frame took 5.6 ms of the main thread
(median of nine; the worst 43 ms on this loaded machine). The context ran throughout.
The self-driving car was stuck against something for much of the second half (moving
in 28 % of the samples), so the traffic round it changed less than in a real drive.

All the measurements are in `web/test/audio/report.md`; the main ones:

<!-- AUDIO-TABLE -->
Levels (full scale is 0 dBFS; the highest peak is -4.3 dBFS, the largest DC offset 5.4e-5, the largest step between two samples 0.326 of full scale: nothing clips, and a click would show as a far larger step):

| Scene (web/test/audio/*.wav) | Seconds | Peak, dBFS | RMS, dBFS | DC offset | Largest step between samples |
| --- | --- | --- | --- | --- | --- |
| engine_i4: Engine: Toyota Camry (inline four): starter, idle, full throttle to the red line, lift off | 6 | -7.2 | -20.4 | 2.0e-5 | 0.105 (13 x typical) |
| engine_v8: Engine: Chevrolet Camaro (V8): starter, idle, full throttle to the red line, lift off | 6 | -6.6 | -19.5 | -8.0e-6 | 0.121 (11 x typical) |
| engine_v12: Engine: Lamborghini Aventador (V12): starter, idle, full throttle to the red line, lift off | 6 | -6.7 | -21.3 | 4.4e-6 | 0.173 (9 x typical) |
| steady_i4: Engine: Toyota Camry (inline four) held at 2500 and 5000 rpm, 70 % load | 3.2 | -7.2 | -18.8 | 5.4e-6 | 0.077 (7 x typical) |
| steady_v8: Engine: Chevrolet Camaro (V8) held at 2500 and 5000 rpm, 70 % load | 3.2 | -6.5 | -16.8 | -2.4e-6 | 0.092 (7 x typical) |
| steady_v12: Engine: Lamborghini Aventador (V12) held at 2500 and 5000 rpm, 70 % load | 3.2 | -7.2 | -20.4 | 5.1e-6 | 0.116 (5 x typical) |
| steady_diesel: Engine: Ford Transit (diesel) held at 1800 and 3600 rpm, 70 % load | 3.2 | -7.0 | -17.9 | -5.4e-5 | 0.074 (10 x typical) |
| tyres_road: Tyres on a dry road, 0 to 160 km/h (engine off) | 4 | -12.9 | -30.1 | -1.0e-5 | 0.038 (8 x typical) |
| tyres_squeal: Tyres squealing: a slide that starts, wavers and stops | 4 | -7.0 | -23.2 | -1.3e-6 | 0.134 (7 x typical) |
| tyres_gravel: Off the road: gravel under the tyres, then a slide | 3 | -6.7 | -27.7 | -9.4e-6 | 0.193 (13 x typical) |
| wind: Wind, 0 to 360 km/h (an aircraft, engine off) | 4 | -14.7 | -32.8 | -4.5e-6 | 0.048 (10 x typical) |
| rain: Rain, on foot in the hills | 4 | -13.3 | -31.2 | 7.3e-6 | 0.183 (12 x typical) |
| thunder: Thunder: a strike 300 m away, then one 1.4 km away | 8 | -5.4 | -22.4 | -9.0e-6 | 0.193 (44 x typical) |
| city: The city, on foot Downtown at midday: far cars, a horn, a siren | 8 | -16.3 | -31.8 | 3.2e-6 | 0.012 (5 x typical) |
| impacts: Crashes: a tap, a hard knock, a heavy crash with glass; then a lamp post and a soft bump | 5.5 | -4.3 | -24.0 | -4.1e-5 | 0.166 (25 x typical) |
| horn: The horn held for a second, then a passing car hoots | 2.5 | -7.1 | -25.3 | 1.4e-6 | 0.122 (8 x typical) |
| siren: A police siren: wail from 80 m, then yelp from 30 m | 7 | -13.5 | -24.6 | 9.4e-7 | 0.037 (4 x typical) |
| passby: A car drives past from left to right at 63 km/h, six metres away | 6, stereo | -9.4 | -29.7 | -6.8e-7 | 0.042 (10 x typical) |
| cabin: In the car: door, starter muted, the indicator relay; then the race beeps, cash, the police alert, a click, the fanfare | 7.5 | -11.2 | -35.2 | 5.6e-7 | 0.082 (29 x typical) |
| jet: A jet: idle to full power with the afterburner | 4 | -4.8 | -17.7 | 1.6e-5 | 0.104 (6 x typical) |
| radio_harbor: Radio: Harbor FM | 6 | -5.3 | -23.6 | -1.5e-5 | 0.202 (17 x typical) |
| radio_lounge: Radio: Pier Lounge | 6 | -5.4 | -23.3 | -5.7e-6 | 0.081 (12 x typical) |
| radio_rust: Radio: Rust Radio | 6 | -4.8 | -21.5 | 1.0e-5 | 0.162 (10 x typical) |
| siren_pass: A police car with its siren on drives past at 90 km/h, eight metres in front | 8, stereo | -7.4 | -23.4 | 2.4e-6 | 0.099 (8 x typical) |
| gun_wall: A pistol fired 40 m away in the open, then the same shot with a building in the way | 4.5 | -12.9 | -44.2 | 3.9e-8 | 0.059 (78 x typical) |
| indoor: A hand clap outdoors in open country, then the same in a room of 300 cubic metres with hard walls | 7 | -12.3 | -49.5 | 2.4e-7 | 0.326 (95 x typical) |
| walls: On foot Downtown, then indoors: the city through the walls | 7 | -25.4 | -42.1 | 2.2e-6 | 0.004 (8 x typical) |
| radio_dj: Radio: switching to Harbor FM in the car, and its jingle | 4.5 | -12.9 | -32.0 | 3.3e-8 | 0.142 (29 x typical) |
| radio_nearby: Radio: on foot beside a car waiting at the lights; at 3 s its driver puts Pier Lounge on | 6 | -22.4 | -36.6 | 4.8e-6 | 0.004 (6 x typical) |

What each sound is (141 measurements in all, 0 outside their range):

| Sound | Measurement | Result | Intended |
| --- | --- | --- | --- |
| engine voice, all 11 engine types (in node) | firing frequency at two speeds, the second twice the first | within 0.30 % of rpm / 120 x cylinders for every engine | within 1.5 % |
| dsp | same seed, same samples | yes | yes |
| sound test | the screen opens on its own (#soundtest) with its buttons | 33 buttons | 20 or more |
| engine_i4 | starter / idle / full throttle near the red line / off the throttle | -28.6 / -27.1 / -16.9 / -26.6 dBFS | full throttle 8 dB or more above idle, lift-off 5 dB or more below full |
| engine_i4 | brightness (centroid) idle / full throttle | 196 / 667 Hz | brighter under load |
| engine_v8 | starter / idle / full throttle near the red line / off the throttle | -27.4 / -26.0 / -16.4 / -23.5 dBFS | full throttle 8 dB or more above idle, lift-off 5 dB or more below full |
| engine_v8 | brightness (centroid) idle / full throttle | 173 / 749 Hz | brighter under load |
| engine_v12 | starter / idle / full throttle near the red line / off the throttle | -27.8 / -27.6 / -18.4 / -25.7 dBFS | full throttle 8 dB or more above idle, lift-off 5 dB or more below full |
| engine_v12 | brightness (centroid) idle / full throttle | 516 / 1537 Hz | brighter under load |
| steady_i4 | firing frequency at 2500 / 5000 rpm | 83.3 / 166.7 Hz (36 / 30 dB above the surroundings) | 83.3 / 166.7 Hz within 1.5 %, 10 dB or more |
| steady_i4 | harmonics 2 to 5 of the firing frequency | 4 of 4 found (167, 250, 333, 417 Hz) | 3 or more |
| steady_i4 | moves with the revs (ratio of the two peaks) | 2.000 | 2.00 within 1.5 % |
| steady_i4 | half orders / centroid / level | 1 % / 308 Hz / -18.2 dBFS | reported |
| steady_v8 | firing frequency at 2500 / 5000 rpm | 166.5 / 332.6 Hz (40 / 31 dB above the surroundings) | 166.7 / 333.3 Hz within 1.5 %, 10 dB or more |
| steady_v8 | harmonics 2 to 5 of the firing frequency | 4 of 4 found (333, 500, 666, 833 Hz) | 3 or more |
| steady_v8 | moves with the revs (ratio of the two peaks) | 1.997 | 2.00 within 1.5 % |
| steady_v8 | half orders / centroid / level | 34 % / 285 Hz / -15.9 dBFS | reported |
| steady_v12 | firing frequency at 2500 / 5000 rpm | 250.0 / 500.3 Hz (24 / 31 dB above the surroundings) | 250.0 / 500.0 Hz within 1.5 %, 10 dB or more |
| steady_v12 | harmonics 2 to 5 of the firing frequency | 4 of 4 found (500, 750, 1000, 1250 Hz) | 3 or more |
| steady_v12 | moves with the revs (ratio of the two peaks) | 2.001 | 2.00 within 1.5 % |
| steady_v12 | half orders / centroid / level | 15 % / 1208 Hz / -20.9 dBFS | reported |
| steady_diesel | firing frequency at 1800 / 3600 rpm | 59.9 / 120.0 Hz (31 / 25 dB above the surroundings) | 60.0 / 120.0 Hz within 1.5 %, 10 dB or more |
| steady_diesel | harmonics 2 to 5 of the firing frequency | 4 of 4 found (120, 180, 240, 300 Hz) | 3 or more |
| steady_diesel | moves with the revs (ratio of the two peaks) | 2.002 | 2.00 within 1.5 % |
| steady_diesel | half orders / centroid / level | 1 % / 230 Hz / -17.5 dBFS | reported |
| tyres_road | level at about 30 km/h / 150 km/h | -47.8 / -26.1 dBFS | rises 12 dB or more |
| tyres_road | broadband: spread of third-octave bands 150 Hz - 6 kHz / strongest bin above the median | 23.6 dB / 10.5 dB | spread < 30 dB, no bin 18 dB above the median (no tone) |
| tyres_squeal | a narrow band: peak / share of the power within 10 % of it | 1280 Hz / 62 % | peak 700-2000 Hz, share 35 % or more |
| tyres_squeal | the pitch wavers (standard deviation of the tracked peak) | 73 Hz round 1263 Hz | 8 to 250 Hz |
| tyres_squeal | onset and offset: 900-1800 Hz before / during / after the slide | -44.7 / -22.4 / -43.4 dB | during 15 dB or more above before and after |
| tyres_squeal | level rolling / sliding | -29.0 / -20.8 dBFS | the slide 5 dB or more louder |
| tyres_gravel | grainy: variation of the level in 5 ms steps, gravel / smooth road | 0.45 / 0.25 | gravel 1.5 times the road or more |
| tyres_gravel | level rolling / sliding | -28.7 / -26.5 dBFS | louder in the slide |
| wind | level and centroid at about 60 km/h / 320 km/h | -53.8 / -27.5 dBFS, 656 / 990 Hz | rises 12 dB or more and gets brighter |
| rain | broadband: spread of third-octave bands 400 Hz - 9 kHz | 13.9 dB | < 25 dB |
| rain | single drops: 2 ms frames standing 2.2 times above the hiss | 5.5 a second | 3 a second or more |
| thunder | the first strike (300 m) is heard after | 1.10 s | 1.07 s within 0.1 s (0.2 s + 300 m at 343 m/s) |
| thunder | centroid of the crack / of the rumble two seconds later | 438 / 127 Hz | crack above 400 Hz, rumble below 250 Hz |
| thunder | the second strike (1.4 km): level just before / after it arrives | -36.2 / -18.9 dBFS at 4.78 s | rises |
| thunder | length of the first roll (time above a tenth of its peak) | 2.6 s | 1 s or more |
| city | never a constant hum: variation of the level in half-second steps | 0.28 | 0.08 or more |
| city | share of the power below 300 Hz / 300 Hz - 2 kHz / above | 75 / 23 / 2 % | reported |
| impacts | peak of the tap / the knock / the heavy crash | -11.3 / -5.8 / -4.3 dBFS | each louder than the last |
| impacts | the thump: share of the heavy crash below 120 Hz | -0.3 dB of the total | -12 dB or more |
| impacts | it dies away: level 0.8 s after the knock | -56.1 dBFS | below -45 dBFS |
| horn | two reeds | 420.0 and 515.9 Hz (46 and 46 dB above the surroundings) | 420 and 516 Hz within 2 %, 10 dB or more |
| horn | attack (10 % to 90 % of the level) | 38 ms | 4 to 90 ms |
| siren | the wail sweeps between | 662 and 1513 Hz | 650 and 1540 Hz within 6 % |
| siren | sweeps a second: wail / yelp | 0.22 / 3.01 | 0.24 and 3.3 within 25 % |
| siren | level at 80 m / 30 m | -28.9 / -20.4 dBFS | louder when near |
| passby | left minus right, all / above 1.5 kHz: approaching; leaving | 5.0 / 15.3 dB; -5.1 / -15.2 dB | left by 3 / 9 dB or more, then right by as much |
| passby | loudest at | 3.13 s (-21.5 dBFS) | about 2.97 s, when the car is level with the listener |
| passby | Doppler: a harmonic approaching / leaving | 218.9 / 197.9 Hz, ratio 1.106 | ratio 1.06 to 1.14 (63 km/h past a listener: 1.10) |
| cabin | indicator: ticks and the time between them | 6 ticks, 0.32 0.32 0.30 0.32 0.32 s | 0.31 s apart (the lamp blinks 1.6 times a second), 4 or more |
| cabin | menu and race sounds: peak | -15.3 dBFS | -30 to -3 dBFS |
| jet | level at idle / full power with afterburner | -26.1 / -14.7 dBFS | rises 6 dB or more |
| jet | broadband: spread of third-octave bands 100 Hz - 6 kHz | 33.4 dB | < 35 dB |
| radio_harbor | tempo found in the onsets | 104.3 beats a minute | 104 within 3 % |
| radio_harbor | centroid / bass below 150 Hz / treble above 4 kHz / level | 520 Hz / 56 % / 2.7 % / -23.6 dBFS | bass and treble both present |
| radio_lounge | tempo found in the onsets | 88.2 beats a minute | 88 within 3 % |
| radio_lounge | centroid / bass below 150 Hz / treble above 4 kHz / level | 279 Hz / 65 % / 1.1 % / -23.3 dBFS | bass and treble both present |
| radio_rust | tempo found in the onsets | 126.3 beats a minute | 126 within 3 % |
| radio_rust | centroid / bass below 150 Hz / treble above 4 kHz / level | 959 Hz / 26 % / 1.0 % / -21.5 dBFS | bass and treble both present |
| siren_pass | Doppler: middle of the yelp coming / going | 1059 / 939 Hz, ratio 1.128 | 1.146 within 4 % (25 m/s past at 8 m) |
| siren_pass | left minus right above 1.5 kHz: coming / going | 12.3 / -12.7 dB | left, then right, by 6 dB or more |
| siren_pass | loudest at | 4.13 s | about 4 s, when it is level with the listener |
| siren_pass | level at 100 m / 8 m | -32.2 / -15.8 dBFS | 15 dB or more louder close by |
| gun_wall | level in the open / behind the building (rms; peak) | -35.0 / -46.2 dBFS; -12.9 / -26.3 dBFS | the building takes 6 dB or more off |
| gun_wall | treble over bass (2-8 kHz / 100 Hz-1 kHz), open / behind | -21.5 / -34.2 dB | darker behind the building by 6 dB or more |
| indoor | reverberation time from the slope of the tail: outdoors / in the room | 0.00 s (0 ms of tail) / 0.93 s (230 ms) | outdoors under 0.6 s; the room 0.86 s (Sabine) within 35 % |
| indoor | the tail 60 ms after the clap, below the clap: outdoors / in the room | 99.0 / 22.6 dB | the room 6 dB or more nearer the clap |
| walls | the city 800 Hz-8 kHz / 30-300 Hz: outside / inside | 15.4 / 6.1 dB less inside | treble 12 dB or more less, bass less |
| radio_dj | the sting's chord A4, C5, E5 | 439.9 Hz (25 dB), 522.9 Hz (28 dB), 656.2 Hz (30 dB) | each within 2 %, 10 dB above the surroundings |
| radio_dj | the band before the jingle / after it (it ducks under the sting and comes back) | -29.5 / -30.6 dBFS | both playing, within 6 dB of each other |
| radio_nearby | level 60 Hz-1.6 kHz with the radio on, over off | 8.8 dB more | 3 dB or more |
| radio_nearby | onsets a second (sum of the rises of the level), radio on / off | 1.50 times | 1.3 times or more |
| radio_nearby | level beside the car / in your own car (radio_lounge) | -33.5 / -23.3 dBFS | faint: 10 dB or more below |
| sound test | live context after clicking Tap and Engine | running, engine worklet, clock 91.79 s | running, worklet, clock moving |
| engines against each other | mean difference of the third-octave spectra at the same revs, 6 pairs | 5.3 to 13.4 dB | 3 dB or more: measurably different |
| radio stations against each other | mean difference of the third-octave spectra, 3 pairs | 5.0 to 9.7 dB | 3 dB or more |
<!-- /AUDIO-TABLE -->

## What is not in it (compared with the full C++ game)

- The story (twelve chapters, scenes and choices), phone calls and dialogue.
- Cover and crouching, firing from vehicles (launchers and explosives: see "Explosives
  and launchers"). Guns are for the player on foot.
- Kidnapping and hostages; a fire service (fires burn out by themselves, except that
  the fire engines standing by at a wildfire put out the flames near them); a burglary
  is a search with a bar while the player is out of sight, not a walk through the
  rooms (see "Crime"; a robbery inside empties the tills and safes of the buildings).
- Skydiving, parachutes, diving, fishing, the fairground rides as rides,
  the triathlon and the other activities beyond races, taxis, stunts and postcards.
- People are human meshes only in the full build (the lite build has no people pack and
  draws the jointed figures of blocks); there is no cloth simulation (clothes are fitted
  and move with the body) and there are no animals. A driver thrown out of his car shakes a fist and
  runs; some people fight back with their fists when attacked or robbed, and out in the
  country now and then one is armed.
- There are no bridges or tunnels (the river is crossed on causeways), and Pine Ridge
  has few roads.
- A car that goes into the sea is put back on the nearest road (streets that end at
  the water have barriers); in a flood it floats instead. Doors pop open in a crash but stay on their hinges; wheels
  do not come off.
- The cars are generated, not modelled by hand: each is recognisable as its kind of car
  and the best-known ones by their face and outline, but they are simpler than the real
  things, and the many models added from a style template differ mostly in size, stance
  and lamps. Boats and aircraft are as they were.
- A car that goes into the sea is put back on the nearest road (streets that end at
  the water have barriers).
- No replays, photo mode or show reel.
- Buildings (see "Buildings: inside, the shops, destruction" for what was measured and what was not): interiors are
  generated, not designed: rooms are rectangles cut by rule, furniture is made of boxes,
  and a big podium is one big shop. The people indoors stand, sit and cower; bullets pass
  through them. A tower's storeys are furnished only round the player; the others keep
  their painted windows. The lift moves the player between floors behind a short fade:
  there is no moving cab. In the lite build the painted facades do not line up with the
  openings that are cut (its windows are painted on a texture); in the full build they
  do. Walls fall a bay and a storey at a time; a collapse swaps the walls for rubble
  behind dust rather than simulating the fall. Fire is flames and smoke over burning
  floor cells, not a simulation of heat. The modelled exterior detail the owner asked
  for later (balconies with rails, fire escapes, awnings, gutters, roof plant as
  geometry) was not made: doors, steps up to doors and the stair house on flat roofs
  are the only modelled detail.
  A tall building brought down far away is still drawn whole by the far ring
  (`world/farring.js`) beyond the chunks on screen. The lamp of a room and the light of
  a fire are one borrowed spot light, the player's own; when the car's headlights are on
  there is none.
- Trees are still the game's own shapes (with photographed leaves and bark). Poly
  Haven's CC0 trees have millions of triangles each; reduced to a game's budget with
  the tools at hand they came out as bare branches with a few huge leaves, so they
  were left out. Chain-link fences, 3D balconies and awnings are not modelled either
  (balcony rails and awnings are drawn on the facades).
- Frame rate has only been measured with software rendering on the build machine
  (no graphics card there: SwiftShader in Chromium, llvmpipe in Firefox). The budgets
  were set for a mid-range laptop at "high" and weak integrated graphics at "low", but
  they have not been measured on real hardware; "automatic resolution" lowers the
  resolution if the game falls below about 40 fps and raises it again above 56.
- Automatic settings have run on one device only: this build machine, which they
  correctly find to be a software renderer and set to Low. Which tier a real chip
  belongs in, what each tier can afford and the thresholds of the measurement are
  estimates from published figures, not from machines tried; the measurement is there
  to correct a wrong guess, and "Detect my device" and the settings remain. While it
  measures, Chrome may print a performance warning ("GPU stall due to ReadPixels") to
  the console: that is the measurement waiting for the frame, on purpose.
- Nobody has heard the sound: no audio device on the build machine (see Sound). It
  has been rendered to files and measured, and it runs in Chromium's live audio
  context without errors; whether it sounds natural is for the player's ears.
- There are no touch controls: a device with only a touch screen is told to connect a
  keyboard or a controller.
- Tested in Chromium and Firefox (both with software rendering). Safari/WebKit and Edge
  were not available on the build machine; Edge uses the same engine as Chrome, and the
  code avoids newer JavaScript and has a webkitAudioContext fallback for older Safari.
- The gamepad mapping has not been tried on real hardware (no controller on the build
  machine); the test feeds a simulated standard-mapping pad
  through the Gamepad API and checks that triggers, stick and buttons are read. The motorbike, boats and aircraft were driven by
  scripted tests only.
- At Low quality there is no edge smoothing, so alpha-tested leaves can show the odd
  pixel of sky through their gaps.
- `window.__NH` (the game object), `game.debugCam` and `game.timeScale` (slow motion) are
  left in for the automated tests, and so is the studio (`SBS-SandboxSimulator.html#studio`).
- Gun handling was tuned by the numbers and by a scripted test at about one frame a
  second; nobody has yet played a firefight at full speed, so recoil, spread, police
  accuracy and prices may want adjusting. Gun sounds have not been heard (no audio
  device on the build machine).
- The red edge of the screen, the blood and the wounded and dead are shown by default;
  Settings has Blood: Off (people still fall).
- `window.__NH` (the game object), `game.debugCam` and `weapons.fx.hold` are left in for
  the automated test.

## Crime

Code: `web/src/crime/` (`crimes.js` is the middle of it and says at its head what the
other files do). Every prompt appears in a yellow-edged line above the usual hint; E is
the first thing on offer and G the second.

| Crime | How it is done | What follows |
| --- | --- | --- |
| Assault, murder | Left mouse with fists (1), or a bat, a knife or a crowbar in hand (0; bought at Harbor Arms or a hardware shop). Guns as before | A blow knocks down or wounds, more of them kill. Anyone who can see it becomes a witness; the victim phones too, once on their feet and away. A killing nobody saw stays off the police's books until someone walks past the body (or, in a street, after a couple of minutes) |
| Witnesses | | A witness stops, takes out a phone (the gesture is on the figure, an orange phone hangs over the head and blinks on the minimap) and after five to eight seconds the police have the crime and a description. Knock the witness down, kill them, or point a gun at them (most drop the phone and cower) and the call is not made. Witnesses who run first phone when they stop; one who gets out of sight phones from there |
| Arson | The petrol can (-): hold left mouse to pour a trail or to soak a car; G beside a car siphons a refill; hardware shops fill it. The lighter: left mouse lights what is at your feet (petrol, a soaked car, grass, a bin, a bench, a tree). The petrol bomb: left mouse throws it | Fire spreads as described under "What is in it". Arson is reported by whoever sees it lit or sees it burning; an explosion is heard for streets around and brings the police at once |
| Armed robbery | Walk up to a shop keeper (light blue markers; 7:00 to 23:00) and point a gun at them (right mouse); with a blade or a bat, stand close. Keep them covered for seven seconds while the bag fills, then walk over the bag. If the keeper is dead the till can be emptied by hand (E) | Two shops in five have a silent alarm, half of those a camera; a keeper left standing phones as soon as he dares; look away for three seconds and he runs and rings the alarm. The shop is shut for most of a day afterwards |
| Bank robbery | The same at a bank (gold markers; 9:00 to 17:00): the vault is on a thirty-second time lock | The alarm goes at once and there is a camera: four stars before the lock has run down, then road blocks; $14,000 to $32,000 |
| Burglary | At the door of a house at any hour, or of a shop after 21:00: E picks the lock (needs lock picks; a mini-game: press E when the pick is over the green, three pins, a miss breaks a pick), G kicks the door in (heard up and down the street; with the crowbar in hand it is forced more quietly). Inside, E searches on, a find at a time, and G leaves | Each search may wake someone (more by day, more after a noisy entry): then the police are phoned, or a shop's alarm rings. What is taken (up to eight things) is sold to a fence (dark gold markers) for a good half of its worth |
| Mugging | Point a gun at someone within seven metres and press G; or, with a blade or a bat in hand, stand beside them and press G | By their nature: the frightened put their hands up and hold out the wallet (walk over it), the quick run, some fight back with their fists, and in the country one in six is armed and shoots. The victim phones afterwards |
| Pickpocketing | Walk (do not run) up behind someone and press E | It works more often for someone stealthy; unnoticed, it is on the record and nowhere else; noticed, the victim shouts, fights or phones |
| Vandalism | Left mouse with a bat, a knife or a crowbar at a car (glass cracks, then breaks; bodywork dents; car alarms), a shop window (it breaks; shop alarms), street furniture, a parking meter (coins) | Criminal damage, where someone sees it; an alarm brings the police without a description |
| Graffiti | The spray can (-): hold left mouse at a wall for two and a half seconds | A tag stays on the wall; a crime where it is seen |
| Parked cars | By the car's era: see "Stealing a parked car" below | A theft that is reported is known by the plate: a patrol car that sees the car gives chase (driving a stolen car), until the car is another colour (a garage) or wears other plates ($300 at a chop shop: G) |
| Carjacking | F at the door of a car with a driver in it: the driver is hauled out and left in the road | A star at once, and the police have the car with it (model, colour, plate): the car taken is no disguise |
| Chop shop | Drive any car that is not yours onto a grey marker and press E | Paid by model (a supercar about $9,000, a hatchback about $1,500), less for damage, half for the same model twice in a day |
| Hit and run | Knock someone down | Where it is seen, a star; drive more than fifty metres on and it is hit and run (two); above about 55 km/h it kills (death by dangerous driving) |
| Evading the police | Lose a chase of two stars or more | On the record; they never find out who it was |
| Harming an animal | Shoot or run down a pet (a dog, a cat) or a farm animal | Where someone sees it (the owner of a dog on a lead always does), one star and a $250 fine. Wild animals are not protected, and in the forests shooting is lawful (see "Animals": hunting) |

**Stealing a parked car** (`crime/cartheft.js`). Every vehicle has a year, a maker, a
tier (Economy, Classic, Luxury, Supercar, Commercial) and a security level from 0 to 5:
`vehicleInfo(kind, car)` reads them from the vehicle's own data (`vehicle.meta`, or
`metaOf(kind)` for a parked car: `vehicles/vehiclemeta.js`), whose security level 1 to 4
gives the era (1 old, 2 keyed, 3 modern, 4 exotic or armoured); the theft's finer level
(0 to 5) is made from it with the year and the tier. A vehicle without that data is
judged from its class and a small table of years. The era decides the theft; all of it
is play (timing, matching, steadiness) with invented tools:

| Era | The door | In the seat |
| --- | --- | --- |
| Old, mostly before 1996 | Nearly half are not locked. Else E with a door shim (two timed presses), G with the crowbar in hand (hold E: loud), or F for the window | Hold E to break the column cover off; tap A and D in turn until the wires fire |
| Keyed, mostly 1996 to 2012 | E picks the lock (lock picks: three timed presses, a miss breaks a pick), or F for the window (most have an alarm) | Hold E to pull the dash panel; then a bypass box (press the four keys shown, in order, in time), or a punch driver through the cylinder (three timed blows, each of which may be heard) |
| Modern, mostly 2013 on | The key is copied from the owner, who is somewhere near the car, with a signal cloner: stand within a few metres, E, and keep the dot in the ring with A and D for four seconds; the car then opens and starts. Or F for the window | Without the key: a port programmer under the wheel (five keys in order). Or take such a car at gunpoint while it is running, as before |
| Exotic: supercars, armoured cars | Only its own key fob opens it quietly: it comes with the wallet when the owner is mugged or their pocket picked | Without the fob: the master programmer (seven keys in order) |

Tools: door shim $40 and punch driver $25 at hardware shops; bypass box $600, signal
cloner $1,500, port programmer $2,500 and master programmer $9,000 from the fence (E at
the fence's door opens his counter: he also buys what is in the bag). Each is good for
four to ten cars, belongs to the character who bought it, and is taken at an arrest.
Each character has a hand for it (Tomas the best to begin with) that improves with
every car: quicker, wider margins, quieter. While the work goes on the camera comes in
over the shoulder at the door and into the cockpit in the seat, and the hands go to the
lock, the column, the ignition or the port: the models' own `car.model.points`
(`doorLock`, or the handle on a car without a key lock; `windowDriver`, `column`,
`ignition` or `startButton`, `port`), turned into the world by `car.pointWorld()`;
estimated from the door handle and the steering wheel for a vehicle without them. X
gives up; F gets out.

**The police.** A report without a witness's description (an alarm, a body, an
explosion) brings one star fewer, and the line under the stars reads "anyone near the
scene". With a description they look for the clothes worn and the car driven: a patrol
car more than about 24 m away does not know the player in other clothes (a clothes shop,
pink markers, or the wardrobe at home) or in another car or after a respray, and if
nobody is looking when the change is made a level of one or two stars is dropped at
once and a higher one by a star. That is for a change from what they were told: someone
they know only on foot is not let off for getting into a car (from a distance they do
not know the car, and the search runs down as it always does), and a car that was seen
being taken goes into the description. U puts the hands up: the officers hold their fire and
make the arrest. An arrest costs the fine of every offence the police know of (the
table in `crime/law.js`), the guns, the loot, and three to twelve hours.

**The record** (pause menu, or J): every offence with when, where, what was done, and
what the police know: nobody saw it; seen, not reported; reported without a description;
reported and pinned on the player; convicted.

**Shops.** Hardware and fuel (orange markers): petrol can $40 and $15 a fill, lighter
$5, petrol bombs $45 each (six carried), spray can $15, lock picks $80, crowbar $35,
bat $60, knife $90. Clothes (pink): eight outfits from $45 to $320; what is bought
hangs in the wardrobe at home (green marker at the played character's door).

**Chosen by rule.** No place is set by coordinates or district names
(`crime/places.js`): shops are shop-fronted buildings spread at least 170 m apart, banks
the largest shop-fronted buildings among the towers, hardware shops the shop nearest
the middle of each kind of area, fences and chop shops doors of sheds and factories,
homes a house in the inner suburbs, a flat in the old town, a villa far out and a
cabin, parking meters at kerbs with parking in front of shop fronts. The kind of area
comes from the facade styles of the buildings, as in `world/pbr/zones.js`. When the
list of buildings grows (a map built as the player approaches), the new ones are taken
in every three seconds and the same rules find more places among them.

**For other systems** (`game.crimes` is `C`, `game.roster` is `R`):

    C.report(type, pos, { detail, victim, range, immediate, desc, all, key, gap })   // a crime of law.js: witnesses, the record; returns the entry
    C.setWanted(stars, reason, { pos, desc, gun, type, quiet })     C.clearWanted(reason)
    C.alarm(x, z, { secs, call, silent, camera, entry })  -> alarm  C.alarmAt(x, z, r) -> alarm or null   C.stopAlarm(alarm)
    C.robbery.add({ x, z, out, kind, name, dur, cash, hours, manual, noKeeper })    // a place of your own to rob
    C.robbery.start(place, { gun, alarm, quiet })    C.robbery.end(place, 'done' | 'ran' | 'dead' | 'off')    C.robbery.stateOf(place)
    C.response.setRoadBlocks('auto' | 'on' | 'off')  C.response.setHelicopter('auto' | 'on' | 'off')   C.response.roadBlock()
    C.on('robbery:start' | 'robbery:end' | 'alarm' | 'wanted' | 'arrest', fn)        C.off(name, fn)
    C.offer({ text, e, g, pri })     // a prompt for this frame        C.timed(label, seconds, { done, cancel, still, freeze })
    C.fire.lightNear(x, z, r)   C.fire.pour(x, z)   C.fire.igniteCar(car, 'player')   C.fire.splash(x, y, z)
    C.theft.sec(car) -> { year, tier, securityLevel, era, open, alarm, key }   C.theft.give(tool)   vehicleInfo(kind, car)   // crime/cartheft.js
    R.refusal(i) -> null or the reason     R.request(i)   // with the flight     game.switchCharacter(i)   // without
    game.noSwitch = 'why'                  // a mission forbids switching; null allows it again

Used when present: `game.destruction.ignite(x, y, z)` when a wall catches fire and
`game.destruction.damageAt(x, y, z, 8, 1500, 'blast')` when a car explodes (1500 kJ, as
a fuel pump); `game.interiors.current()` with its `tills` and `safes` (each with a
position, `empty` and `take()`), which are offered as "E: empty the till" and "E: crack
the safe" inside a building (the buildings leave those two to this system and offer
everything else they have through `C.offer`, so there is one prompt line); break-ins and
money taken indoors are reported through `C.report` (burglary, robbery, bank job);
`world.requestArea(x, z, r)` and `world.areaReady(x, z)` before a character is switched
to. Without them a wall burns by itself, robbery is at the door, and the switch goes
ahead.

## Animals

Code: `web/src/world/animals/` (`species.js` the catalogue, `bodies.js` the body generator
and its shaders, `animals.js` where they live and what they do), `web/src/game/hunting.js`
(the hunting cabins), `web/src/audio/animal_audio.js` (their calls). Hooked into the game
by two lines in `game.js` (`installAnimals`, `installHunting`); everything else is wrapped
from those modules (see "For other code" below).

| Where | Who lives there (placed by rule, see below) |
| --- | --- |
| Cedar Fork: pastures | herds of cows (Holstein, Hereford, black, brown), sheep (white and black faces), horses (bay, chestnut, black, grey, palomino, with socks and blazes) behind the board fences; they graze round the herd's middle, wander, lie down at night and in heavy rain, look up at someone close and run to the far side of the field when frightened |
| Cedar Fork: farmyards (every barn) | chickens pecking round the yard, pigs or goats in a pen, often a horse or two, a farm dog, a cat |
| Cedar Fork: fields, forest, hills | deer in groups (out in the fields at dusk and dawn, lying up in the forest by day), rabbits, foxes, coyotes (most at night), wild boar, black bears only in deep forest away from every road (a few in Blackpine Forest), hawks circling high over fields and forest, songbirds and squirrels in the trees, owls and bats at night |
| Harlow Lake, the river | ducks (mallards, drakes and hens) that paddle and dabble and fly off together at a shot; fish that jump clear now and then |
| Brightwater | dogs in back gardens (they bark at the fence), cats on garden fences and porches, squirrels, songbirds, pigeons in the parks, an urban fox now and then; about three in ten people walking a suburban street have a dog on a lead (a line from the hand to the collar, slack or taut), fewer in the city |
| Meridian | pigeons on squares, plazas and in parks, gulls on the beach and the harbour's shore and over the sea near it, rats in the alleys of the old town, the docks and the centre at night, stray cats and dogs in the old town; pelicans gliding in a line low over the sea, dolphins rolling through the surface offshore |

**What they do.** Grazing and wandering; herds that keep together and flocks that take off
together; fleeing from the player on foot (farther when running, less at night), from a car
coming fast, from gunfire, crashes and explosions (a deer looks up for a moment first, a
rabbit zigzags and freezes, a flock of pigeons bursts into the air with a clatter of wings,
circles and lands again somewhere in its square); foxes and coyotes that stalk a rabbit, a
chicken or a squirrel (low and slow, then a dash; a catch is carried off out of sight);
dogs that bark and chase a stranger who runs past (a farm dog up to 40 m from its yard, a
garden dog along its fence) and wag at someone who stands still; squirrels that run up a
trunk when anyone comes near; cats that jump off the fence and run; a bear that charges
someone who comes within a few metres on foot or wounds it, swipes once or twice and makes
off. Deer and boar cross roads now and then (on purpose: they aim for the far side), and
traffic brakes and waits for an animal in its lane. Day and night: deer and rabbits at dusk
and dawn, owls, bats, rats, foxes and coyotes at night, songbirds, pigeons, squirrels and
chickens by day; cows and sheep lie down at night. Rain: dogs and cats in gardens go in,
songbirds and squirrels shelter, flocks stay on the ground, herds lie down; where the weather
can say more (`world.weather.at(x, z)`: snow and hail count as rain, and its `danger`, a
storm, a gale or a disaster), the small and the tame take shelter in proportion. Whatever
is not about at the hour leaves when nobody is looking, and comes back the same way.

**Harm.** A car hits an animal it runs into: a big one (a cow, a horse, a deer, a bear)
costs the car speed and shakes the camera, anything above about 22 km/h (11 for something
small) kills it, slower knocks it aside. Bullets meet animals (a body of three spheres and
the head; a head shot counts three times), with blood out of the far side and a small mark
on the ground only if the Blood setting is on (otherwise a puff of fur; feathers from a
bird). A dead animal lies on its side, a bird falls; it goes once it has lain ten seconds
and nobody has seen it for four, and never lies more than a minute. Nothing more than that. Shooting or running down a pet or a
farm animal is the offence "Harming an animal" (`crimes.report('animal', ...)`: one star,
$250, through the witnesses as any other crime). Wild animals are not protected.

**Hunting.** A hunting cabin in each forest of Cedar Fork (Blackpine Forest, Millbrook and
North Hollow), found by rule: a forest lot with a road along it, a few hundred metres from
the district's ranger station or sawmill; a log cabin with a porch and antlers, and a marker
(tan) at the road. On the maps: "Hunting cabins", with the cabin's name and "hunting cabin:
rifle hunts for deer and boar, paid by the head" in the tooltip. E at the marker starts a
hunt: the Remington 700 in hand, a line in the mission panel, the way to the nearest deer or
boar on the map. Deer ($350) and boar ($250, a fifth more for a clean head shot) shot in the
wild are bagged (a notification) and paid for at any cabin (E: sell). In the forests
shooting is lawful at any time; in the farmland only during a hunt; elsewhere gunfire is the
crime it always was. A hunt ends at a sale, with E at a cabin, or 3 km away from it.

**Bodies.** Three body plans, each one template mesh of unit primitives whose every vertex
knows the part it belongs to: a quadruped (torso, neck, head, muzzle with a nose, ears that
stand, flop, round or lie sideways, two-part legs with hooves or paws, a tail, horns,
antlers with tines or tusks, a mane, eyes), a bird (body, neck, head, beak, wings of an inner
and an outer part, a fan tail, legs, a comb) and a fish (a body that bends, tail fin or
flukes, fins, a beak). The vertex shader reads each species' proportions from a small float
texture (8 numbers x 4 a species) and builds the shape: so all quadrupeds are one draw
call, all birds a second, all fish a third, at each of two levels of detail (768 and 294
triangles for a quadruped, 352 and 144 for a bird, 212 and 112 for a fish). Coats and patterns are per animal:
two colours and a pattern (patches, a pale belly and throat, spots, stripes, a saddle, dark
head and legs, socks and a blaze), hooves, noses and horns in their own colours. Gaits are
procedural: walk (lateral sequence), trot (diagonal pairs), gallop (with the body pitching)
and a bound for rabbits and squirrels, knees that bend as the foot lifts, the stride worked
out from the leg's length and the swing so that a foot on the ground moves back exactly as
fast as the body moves on (the phase is advanced by the distance walked, not by time); a
neck that lowers to graze, a head that turns towards whoever is near, a wagging tail, lying
down, sitting (dogs and cats). Birds flap, glide in long spells, bank in turns, fold their
wings when they land, bob their heads as they walk and peck; ducks dabble tail up; fish and
dolphins bend as they swim.

**Sound** (made by the page, no files): barks, moos, a whinny, bleats and baas, grunts and
oinks, clucks, gull calls, birdsong, pigeons' coos and wing claps, quacks, a meow, a coyote's
howl, a fox's yips, an owl's hoots, a hawk's screech, a bear's growl, a deer's snort,
squeaks, a squirrel's chitter and splashes: a buzzing source shaped by formant filters with a
pitch contour, vibrato or tremolo, or filtered noise; each call is a few nodes that stop by
themselves, quieter with distance and panned.

**Placed by rule.** When a chunk of the land comes into full detail
(`world.city.listeners`), its animals are worked out from what is there, in three steps on
three frames: its lots (`world.lotsNear`: land use and kind of district: pasture, field,
forest and whether a road runs along it, garden, park, paved, golf, scrub; the zone for the
city's rats and strays), its buildings and trees (every barn is a farmyard; a house's
garden lies on the side away from the nearest road; a cat sits on the nearest garden fence,
or on the porch; squirrels, songbirds and owls take the nearest tree), and 36 points of the
plan's height and distance from the coast (fresh water, the shore, the sea offshore). Each
candidate herd or flock draws its own random numbers from its lot or building, so the same
land always holds the same animals. A candidate comes to life when its species is about
(each has a threshold against the hour and the rain, so at dusk all the deer of a forest
are out and at noon fewer), a few animals a frame, never in front of the player's eyes; and
it goes with its chunk. At most 320 animals live at once on Low, 450 on Medium, 600 on High,
800 on Ultra; a near herd takes the place of the farthest when the count is full.

**Cost.** Animals are simulated in groups at a rate that falls with distance (every frame
within 70 m, every second frame within 160 m, fourth within 320 m, eighth beyond), drawn
only within a reach that depends on their size (a cow 260 m, a hawk 420 m, a rat 70 m) and
inside the view, written into per-instance buffers of which only the used part is sent;
objects are pooled. The six programs (three, and their shadow versions) are compiled with
everything else at the start: one instance of each mesh is drawn out of sight on the title
screen, and again for three frames after the settings change.

Measured (`node web/test/animals.mjs`, lite build, Low, 480 x 270, software rendering on
the shared build machine; the whole frame's script time includes everything else):

| View (camera on the nearest big group) | Draw calls (of them the animals') | Triangles (the animals') | Animals drawn / alive | Animals' script a frame | Whole script a frame |
| --- | --- | --- | --- | --- | --- |
| farm, a herd of cows, Low | 42 (2) | 174k (8.4k) | 19 / 319 | 0.8 ms | 2.9 ms |
| forest at dusk, deer, Low | 29 (2) | 220k (8.1k) | 21 / 320 | 0.4 ms | 3.9 ms |
| city square, pigeons, Low | 127 (2) | 482k (2.8k) | 8 / 245 | 0.3 ms | 3.4 ms |
| beach, gulls, Low | 63 (2) | 350k (5.3k) | 24 / 193 | 0.3 ms | 7.0 ms |
| suburb, a dog walker, Low | 73 (2, and the leads 1) | 343k (3.4k) | 10 / 280 | 0.6 ms | 16.5 ms |
| farm, Medium (shadows, 1 km) | 70 (1 to 3, and their shadows) | 342k (14.8k) | 36 / 444 | 0.3 to 2.3 ms | 15 ms |
| forest at dusk, Medium | 61 (3) | 294k (8.1k) | 21 / 304 | 0.4 ms | 4.4 ms |
| city square, Medium | 134 (2) | 545k (2.0k) | 6 / 320 | 0.3 ms | 15.6 ms |
| beach, Medium | 59 (1 to 3) | 398k (4.3k) | 17 / 291 | 0.3 to 1.3 ms | 10.6 ms |

A drive of 1.2 km from the farmland towards the forest at 120 km/h, nothing drawn (900
frames): the animals' script 0.30 ms in the median frame, 3.8 ms at the 99th percentile,
6.7 ms at most; 34 chunks planned, 0.36 ms a step on average and 3.2 ms at most (Medium: 0.40
ms median, 5.0 ms at the 99th percentile). Timed call by call, all of the animals' work comes
to about 0.36 ms a frame with 300 alive (`step` 0.18, `render` 0.09, the rest under 0.03
each). Shader programs: 74 at the start of play on Low (3 of them the animals', 6 on Medium
with their shadow versions), and none of the animals' made during play.

**For other code** (`game.animals`, `game.hunting`):

    animals.list                        every animal: { sp, x, y, z, yaw, state, group, dead, role, owner, ... }
    animals.spawn(key, x, z, { n, home: { x, z, r }, role, state, yaw })   // animals of SPECIES[key]; returns it (or the list)
    animals.noise(x, z, r, kind)        something loud: animals within r react (gunfire and crashes call it already)
    animals.near(x, z, r, fn)           each living animal within r
    animals.stats                       { alive, drawn, tris, simMs, maxMs, planMs, groups }
    hunting.cabins, hunting.active, hunting.bag, hunting.legalHere(pos), hunting.bagged(animal, head)
    ped.dog                             the dog a townsperson is walking (and dog.owner the person)

Wrapped by `installAnimals` (so that the rest of the game needs no change): `weapons.cast`
and `weapons.impact` (bullets meet animals: `H.kind === 'animal'`), `weapons.noise`
(gunfire startles them; lawful hunting is not reported), `game.onCrash` and
`crimes.loud` (crashes and explosions startle them), `traffic.probe` (an animal in the lane
is something to stop for), `peds.remove` (a walked dog knows its person has gone),
`game.applySettings` (the count follows the quality); `CRIME.animal` is added to the table
of `crime/law.js`. `installHunting` wraps `ui.mission` so that the activities' clearing of
the mission panel does not blank a running hunt, and adds the map category `hunting`.

**Not done, or not verified.** Frame rates on real graphics hardware (none on the build
machine); animals do not swim across water (land animals turn back at its edge), climb
walls or enter buildings; birds do not perch on roofs or wires; fish are drawn under the
water's surface, where the water shader hides most of them, so a jump is what is seen;
nothing is saved (herds come back as they were; the bag of an unfinished hunt is lost on a
reload); a hit animal does not dent the car. The single slowest frames of the animals' code
measured here (tens of milliseconds) fell in trivial functions (drawing the leads, one
pigeon's step) and are pauses of the shared machine, not work; the numbers to compare are
the medians and the 99th percentiles.

## The Everglades

Code: `web/src/world/everglades/` (`swamp.js` the shape of the swamp, its ground and its
roads, `content.js` what stands on it, `flora.js` the sawgrass and lily pads),
`web/src/game/everglades/` (`index.js` the swamp in play, `activities.js` the things to do),
`web/src/vehicles/airboat.js`, `web/src/world/animals/species_florida.js` and `florida.js`
(the animals). Hooked in by one line in `game.js` (`installEverglades`), a few lines in
`plan.js`, `lots.js`, `animals.js` and `water.js`, and the new tree types.

| Part | What is there |
| --- | --- |
| The swamp | The south and east of Cedar Fork County where Amber Fields' farmland ran down to the sea (Amber Fields moved north, beside Cedar Fork): **12.7 km²**, water and all (`plan.swampArea`). Three districts: **Everglades** (sawgrass prairie), **Big Cypress** (cypress domes and strands) and **Mangrove Coast** (by distance from the sea). Sawgrass prairie a hand deep under the water, sloughs and lakes, hardwood hammocks (islands of trees a metre up), cypress domes (round hollows, the tallest trees in the middle), mud banks along the sloughs, red mangroves on the coast and on keys out on the flats off the east coast. The southern shore is left clear (the Florida Keys piece) |
| Roads | **US-41 / Tamiami Trail**: a dead straight highway of 4.3 km from the farmland south across the marsh to Route 9, on an embankment 2 m above the water, its canal along the west side; **levee roads** (dirt, on embankments) east-west and north-south with a canal beside each; culverts where a road crosses a canal, locks along the Trail's canal |
| Trees | New tree types in the shared tree fields (near and far versions, instanced): red mangrove on arching stilt roots, bald cypress with a flared base, knees round it and Spanish moss, cabbage palm, live oak with grey moss hanging from its limbs |
| Sawgrass, lily pads | `SwampFlora`: tufts of sawgrass round the camera (olive to straw gold, swaying), a far field of bigger clumps to 200 to 360 m, lily pads with a few white flowers on the open water; three instanced draws, both builds, every quality; beyond them the terrain's own sawgrass gold |
| Water | The swamp's water is the sea's level. In the marsh it is still (waves damped, no surf), tea coloured; the shallows fade under the grass with distance |
| Places | On fill pads beside the Trail: the visitor centre and ranger station, the gator park (a fenced pen), the airboat tour dock with its cafe and "AIRBOAT RIDES" lettering and a long dock, a craft village of thatched stalls (generic crafts and food), the shell of a closed theme park ("SWAMP KINGDOM"). By the levees: the old trading post, the cypress boardwalk trail (a raised plank walk to an overlook), two fish camps with stilt shacks. Away from every road: a drug lab on a hammock, a smugglers' airstrip, about 30 stilt shacks out on the water. On the map as "Everglades" |

**Vehicles.** The **airboat** (`Airboat`, type `'boat'`): flat hull, the driver high in front
of a caged propeller (it turns), rudders in the wash, the light aircraft's engine sound. It
needs no depth: it glides on water, slower on sawgrass, slower still on mud, and grinds
over short dry stretches; it turns at a standstill on the throttle, slides in fast turns,
has no reverse (the brake only checks it); knocks wear its hull down and at nothing left
the engine dies. Four rentals at the dock, one at each fish camp, one at the drug lab
(somebody's: taking it is theft). The **swamp buggy** (`swampbuggy` in the catalogue): an
open frame on four huge tyres, slow, through mud and shallow water; rentals at the dock and
the visitor centre, and now and then in traffic in the swamp. **Police airboats**: wanted
on the swamp's water, the police come in airboats (up to two), keep the chase going while
they see the player and bust him if he stops beside them.

**The water in play.** On foot the player wades (slower with the depth, splashes at each
step) and swims in deep water. A car off the road in the swamp loses grip and is pulled
back by the mud; with water over its floor the engine stalls (it starts again after a
while on dry ground); in deep water it floats and drifts, and only after half a minute
stuck is it taken back to the road. Splashes: one pooled instanced draw.

**Things to do** (on the map, by rule from the places): the **airboat tour** (a loop of
markers from the dock with the guide's lines, paid by the passengers), three **airboat
races** through the channels (Shark Slough Run, Cypress Channels, Glades Dash), the
**airboat time trial**, the **swamp buggy race** (a buggy is brought round), **fishing**
at the dock and the fish camps (cast, wait, strike, reel: largemouth bass, gar and bluegill
inland, snook and tarpon at the coast), the **python hunt** (the removal programme pays
per Burmese python taken out of the swamp: shoot it or catch it, E), **twelve hidden
packages** (stilt shacks, the drug lab, the theme park, the boardwalk, the airstrip, the
keys), and two crime side missions for Cass (`game/missions/data.js`): **Glades Cookout**
(an airboat out to the drug lab, its cash box, lose the police, the trading post) and
**Night Drop** (by night, the crates from the smugglers' airstrip to the fish camp); the
swamp's places are landmarks for the missions' rules (`swampdock`, `druglab`,
`swampstrip`, `tradingpost`, `fishcamp`, `swampvisitor`; spot list `airboats`). Best times under `progress.races['ev-...']`, the rest in `progress.everglades`
(old saves load: it is made when first needed).

**Animals** (`species_florida.js`, `florida.js`; the same three body plans and draws as
every animal, placed by rule from the swamp's water, banks, shallows, hammocks and coast):
American alligators (bask on banks lying flat, float with only the eyes and nostrils out,
slide into the water when someone comes near on foot, lunge and bite if he comes closer
or swims near, take an animal at the water's edge and drag it under; they can be shot and
can kill the player), American crocodiles at the coast, Burmese pythons, Florida panthers
(rare, at dusk), white-tailed deer, wild hogs, raccoons, armadillos, river otters in the
canals, turtles on the banks; roseate spoonbills and American flamingos in flocks in the
shallows (all up at a shot), great egrets, great blue herons, white ibis, anhingas with
their wings out to dry, ospreys and turkey vultures circling; manatees in the canals and
off the coast, nurse sharks and bull sharks (which bite a swimmer); green iguanas on low
walls and at the foot of palms in the warm coastal districts and on the hammocks; gar,
snook and tarpon. Hunting or feeding animals for fun is not a goal: only the python job.

**Test.** `node web/test/everglades.mjs` (see "The test").

**Measured** (lite build, software rendering on the build machine; `node web/test/budget.mjs
--views swamp,swamphigh`, 480 x 270; "before" is the build this work started from, where the
same spot (5000, -2700) was Amber Fields' farmland): Low at eye height 35 draws / 149k
triangles before, 35 / 158k after; 40 m up 35 / 149k before, 32 / 157k after; High at eye
height 38 / 174k before, 43 / 236k after, 40 m up 38 / 174k and 41 / 235k. The swamp's own
views (`everglades.mjs`, 640 x 360) at Low: 44 to 79 draws, 220k to 390k triangles (the
mangrove coast 341k: its tree was made lighter, it was 513k); at High 70 to 160 draws, 610k
to 990k triangles, all within the budgets (Low 120 / 400k, High 200 / 1000k). The sawgrass,
lily pads, splashes and packages are one instanced draw each and are hidden when empty;
the new trees draw in the shared tree fields only where they stand; the animals in the
same three animal draws; nothing is compiled during play (`animals.mjs`: no new shader
program). Building a swamp chunk, warm, in node.js: the longest step 0.8 ms (dock, glades,
Big Cypress) to 1.3 ms (the mangroves) (`districts.mjs`).

**Not done, or not verified.** Frame rates on real graphics hardware; the photographic
build (its terrain takes the swamp's colours by the same rule, not looked at); a US-1 stub
for the Florida Keys (the southern shore is left clear for that piece); police airboats
chase and bust but do not shoot, and officers on foot do not follow into the water; the
gators' bite pulls a swimmer but there is no death roll; iguanas sit on top of walls, not
on their faces; at night the game's sky stays a moonlit blue (its own, not this piece's).

## The four characters

| | Home (by rule) | Car | Money | Carries | Driving, shooting, stealth, strength |
| --- | --- | --- | --- | --- | --- |
| Mara Vance: drove a taxi until the firm folded | a house in the inner suburbs | Chevrolet Camaro | $500 | Glock 17 | 0.8, 0.4, 0.4, 0.3 |
| Dez Okafor: worked the cranes until a container went missing | a cabin, or a room by the works | Ford F-150 | $1,200 | crowbar, bat | 0.4, 0.3, 0.2, 0.95 |
| Lena Sorokin: a biathlete who missed the national team by one target | a villa far out | Volkswagen Golf | $2,500 | Glock 17, Remington 700 | 0.45, 0.95, 0.5, 0.2 |
| Tomas Reyes: fitted locks and alarms for twenty years | a flat in the old town | Ford Transit | $900 | knife, lock picks | 0.5, 0.3, 0.95, 0.4 |

"Carries" is what each has in hand at the start. Like every game since the whole arsenal
came in, each of the four also has every gun and melee weapon from the start
(`Loadout.giveAll`); tools (petrol can, lighter, petrol bomb, spray can, lock picks) are
not handed out: they are bought at hardware shops, and an arrest takes everything.

Skills are small numbers: driving gives up to 12 % more grip and 10 % more brake and
quicker hot-wiring; shooting up to 35 % less spread and 30 % less recoil; stealth up to
40 % less distance at which a crime is noticed, better odds with pockets, wider
tolerance with locks, less risk in a burglary; strength up to 60 % more in a blow and
25 % less damage taken.

**Skills that grow with use** (`game/skills.js`). The numbers above are where each
character starts; what they do raises them, up to 0.3 above that start and never past 1,
and three more skills join them. They show in the pause menu (a bar each, for the one being
played) and in the phone's Stats app (each character, with what has been earned in
brackets).

| Skill | Raised by | What it does (small, measured from where the character started) |
| --- | --- | --- |
| Stamina | sprinting, swimming, the treadmill, surfing, volleyball, pick-up games, lifeguard rescues | up to 6 % more speed on a sprint and 15 % in the water |
| Strength | the gym's bench press and punch bag (a clean set more), blows with a bat, a knife or a crowbar, pick-up games | harder blows and less damage taken (as above); a muscle look: the figure's build up to 12 % thicker, its width 5 % (made again at each fifth of the way); `skills.carryMul()` (up to 1.3) for loot carried quicker (heists may use it) |
| Shooting | hits | steadier aim and less kick (as above), a reload up to 15 % quicker |
| Driving | ten seconds at a time of fast driving with no new damage, a jump of a second or more landed, races, deliveries, track days, car meets | grip and brakes (as above) |
| Flying | every second in the air, a landing after eight seconds of flight | an aircraft answers the stick up to 12 % quicker (its rates of pitch, roll and yaw, set as it is boarded) |
| Stealth | walking slowly near people with nobody looking for you | a crime noticed from nearer, pockets, locks (as above) |
| Lung capacity | every second under water | Ctrl while swimming dives under (three metres down); breath lasts 12 s plus 40 s at the top of the skill, shown on screen; when it runs out the swimmer comes up by itself |

Starting numbers for the new three (Mara, Dez, Lena, Tomas): stamina 0.5, 0.4, 0.85,
0.35; flying 0.3, 0.15, 0.35, 0.25; lung 0.4, 0.3, 0.6, 0.35. A whole point gained (of
100) shows a note for 2.5 s (at most every six seconds). About forty minutes of sprinting,
half an hour of swimming, ten minutes under water, an hour of flying or eighty minutes of
clean fast driving fills a skill. Saved in a new key of the save, `skills`:
`{ v: 1, xp: [ { stamina: 0.21, ... } x 4 ] }` (0 to 1: the share of the 0.3 earned). A
save without it loads with every character exactly where they started, so it plays as it
did. Cost: four looks a second at what the player is doing (no objects made); the panels
are drawn when opened.

**Switching.** Hold Z (gamepad: hold Back): a wheel of the four, with what each is doing
and what they have; point at one and let go. The camera lifts off the character, crosses
the map from above and comes down on the other in about three seconds; any key or a
click skips it. It is refused, with the reason on screen, in the air, during a police
chase of three stars or more, during a race or a taxi shift, on the shooting range,
half way into a car, in the middle of a burglary or a mini-game, and when a mission
sets `game.noSwitch`.

**The others' day.** A character who is not played is plain data (a position, what they
are doing, where their car is) that is moved once a second towards where the hour puts
them, at walking or driving pace, without asking the world anything: at home until 9,
on a bench near home until noon, at the place they haunt until 17 (the taxi rank, the
breakers, the gun shop, the hardware shop), outside the nearest shop to home until
20:30, then home. The places are worked out once by rule and kept in the save as
coordinates. When the played character comes within about 110 m, or is switched to
them, they are put on the pavement, on the bench or in their car in a lane, and their
car at the nearest kerb. Within three metres E says hello (K too) and G hands over
$500. A wanted level of one or two stars goes with the character and runs down while
they are away.

Saved with the game (`roster` and `crimes` in the save); a save from before loads with
Mara as she was and the other three at home with what they start with.

## Missions, heists and the story

Code: `web/src/game/missions/` (`missions.js` runs them and says at its head what the
other files do: `steps.js` the kinds of objective, `data.js` the missions and heists,
`campaign.js` the story, `where.js` places by rule, `actors.js` what a mission puts in the
world, `cast.js` its people, `screens.js` its screens). Test: `node web/test/missions.mjs`.
The seven crew heists brought by Cyrus Bellwether are heists of this system too: see
"Crew heists" below.

**Playing.** Pink stars on the maps are missions, pink-white ones heist set-ups, gold
ones heists (hover for the name, who gives it and who can take it). Stand in the marker
(on foot or in a car) and press E. A mission shows its name, the objective and any timer
under the compass, sets a gold route (`game.nav`, objective) to each objective, and opens
with a short scene: black bars, the camera circling the speakers, subtitles with names,
the one giving the job talking with face and hands (E or Space skips a line). Some jobs
are for one of the four only ("Only Dez takes this job: hold Z to switch"); during a
mission switching is off except where a step asks for it (the one switched to is waiting
where the job needs them). It fails when the player goes down, is arrested, gets more
stars than a quiet job allows, or a step fails (they got away, too late, the cargo is
ruined); the end screen offers **Retry** from the last checkpoint or Quit. A pass shows
the time, best time, people taken down, damage taken, most stars, pay and reputation; a
replay pays a third. **O** (or Pause, Missions) opens the mission list: the act of the
story, every mission by county with its state and best time, Route to its start, Replay
for one that is done, and the heists' boards.

**Kinds of objective** (`steps.js`): scene, goto, enter (into a building, or up to its
roof), pickup (a case, a parcel, floating cargo from a boat, a person), follow (keep a car
in sight, not too close), chase (ram or shoot a fleeing car until it stops, or box it in),
escape (get far enough, with cars after you if asked), defend (waves of armed people for a
time), kill (armed people at a place; `fromCar` for a drive-by), steal (a given parked car,
or any car of an order by tier, era and security level: the era-based theft of
`crime/cartheft.js` does the stealing), photo (the target in the middle of the view,
near enough but not too near, E), plant (hold E: a charge, a tracker, gas in a vent), hack
(match a row of arrows, WASD, arrow keys or the gamepad's d-pad and stick, before the
trace), crack (the building's own safe from `game.interiors.safesNear`, else one of the
mission's; hold E, the money is added to the take), deliver (a car, a boat, on foot; clean
of police, unscratched, in time), lose (the police), survive, wait, switch (to one of the
four), race (gates along the roads against the clock, with rival cars), choice (the story
remembers it). Fail conditions per mission: `fails: ['dead', 'arrested', 'stars:N']`.
Actions on a step's start or end: wanted level, alarm, power cut (`game.disasters.outage`),
a disaster (`game.disasters.trigger`), road blocks and the helicopter
(`crimes.response`), the hour, money, loot.

**The story: "Last Light over Port Meridian"** (`campaign.js`). Odile Fairweather, who
plans jobs from a laundrette in the Old Quarter, brings the four together; the jobs lead
to Councillor Gideon Marsh, who sells the county's land and police; Hester Quill, a
reporter, wants him exposed, Odile wants him paying her. Recurring people: Odile (fixer,
then betrayer), Hester (from buying photographs to breaking the story), Marsh (seen,
followed, photographed, finally ruined or paying), Abel Strand (his courier), Bram (chop
shop), Ines (dock steward), Pell (guns at the quarry), Ro (boats), Cass (farm), Noor
(nurse), Sunny and the Gulls (racers), the Tidewater crew (a gang). Four acts open in
order; the story missions of an act open one after another, its side jobs all at once
and stay open:

| Act | Story | Side jobs |
| --- | --- | --- |
| 1 Strangers | Four Strangers (prologue), Fare Game, Crane Shift, Long Shot, Lock, Stock and Ledger | Chop Order: Classics, Boardwalk Drop, Hot Property, Night Class, Return Fire |
| 2 Paper Trail | Greens Fees, Rooftop Exit, Hard Shoulder, Grain of Truth (choice: the files to Hester or to Odile) | Gulls' Run, Garden Party, The Lighthouse Parcel, Stormchaser, Mall Rats, Harvest Moon, Quarry Rules, Sawdust, Blackpine Pursuit, Route 27 Express, Chop Order: Push to Start |
| 3 The Big Score | The Covered Bridge; the four heists | |
| 4 Last Light | Last Light (after two heists; choice: go back for Tomas, or take the money and run) | |

Choices that matter: who gets the files (`trust`), the Glasshouse heist's approach
(`approach`, its outro scene), and the finale (`tomas`). Endings: **Clean Break** (Hester
trusted, Tomas saved: Marsh exposed), **Kingpins** (Odile trusted, Tomas saved: the crew
takes over her network), **Last Light** (Tomas left at the port: he can no longer be
switched to). Short scenes after missions (`OUTROS`) change with the choices.

**The 25 missions** (plus the prologue and the finale):

| Mission | County | Who | What it is |
| --- | --- | --- | --- |
| Fare Game | Meridian | Mara | chase: stop the coupe that wrecked her taxi |
| Crane Shift | Meridian | Dez | steal a tractor unit at the docks, deliver it to the Rustbelt |
| Long Shot | Meridian | Lena | stakeout: photograph a meeting, follow the car unseen, photograph the warehouse |
| Lock, Stock and Ledger | Meridian | Tomas | into an office building, crack the safe, out without three stars |
| Chop Order: Classics | Meridian | any | car-theft order: a Classic-tier car (era theft) to the chop shop, clean |
| Chop Order: Push to Start | Meridian | any | a keyless Luxury or Supercar (security 3+); pays a signal cloner |
| Boardwalk Drop | Meridian | Mara | boat drop: a boat from the pier, cargo from the water, to the quay |
| Rooftop Exit | Meridian | Tomas, then Lena | into a building, up to the roof, switch to Lena to clear the street, back, lose the police |
| Hard Shoulder | Meridian | Dez, then Lena | hit on an armoured car with shooters: ram it, switch to clear the guards, take the crates |
| Return Fire | Meridian | Dez | drive-by retaliation on a gang corner in Northgate |
| Night Class | Meridian | Lena | defend a street in College Park for 70 s, three waves |
| Hot Property | Meridian | Mara | timed delivery across Foundry Row without damage |
| Gulls' Run | Brightwater | Mara | a street race for a crew at night, gates and rival cars; unlocks the best driver |
| Garden Party | Brightwater | Tomas | into a house during a party, the jewellery box, away unseen |
| Greens Fees | Brightwater | Lena | photograph a bribe on the golf course, escape the security cars |
| The Lighthouse Parcel | Brightwater | Mara | chase a courier, take the parcel back |
| Stormchaser | Brightwater | any | rescue during a flood (weather piece's disaster), to the medical center in time |
| Mall Rats | Brightwater | Dez | plant a tracker, follow the van, deal with the sellers |
| Harvest Moon | Cedar Fork | Dez | farm-county job: steal a tractor, drive it to a buyer's barn |
| Grain of Truth | Cedar Fork | Tomas | hack the grain elevator office, survive the attack, deliver the copies; the trust choice |
| Quarry Rules | Cedar Fork | Lena | clear five gunmen out of the quarry, take the charges, escape |
| Sawdust | Cedar Fork | Mara | collect money at the sawmill, shake off two cars |
| The Covered Bridge | Cedar Fork | Lena, then Tomas | stakeout at the bridge, photograph, switch, plant a tracker |
| Blackpine Pursuit | Cedar Fork | Dez | chase a poacher's pickup through the forest |
| Route 27 Express | Cedar Fork to Meridian | any | fragile cargo against the clock from the country to Ironworks |

**Heists** (`HEISTS` in `data.js`; Odile's, Pell's or Ines's board at their gold marker):

| Heist | County | Target | Set-ups |
| --- | --- | --- | --- |
| The Glasshouse Vault | Meridian | the strongroom of a bank (`crimes.places.banks`, found as the towers stream in) | security van (both), keycard (quiet: follow and lift), shaped charges (loud: from the quarry) |
| Saltwater Sparkle | Meridian | the jewellers on the Boardwalk (a shop of `crimes.places`) | gas canisters (quiet), a supercar (both) |
| The Route 40 Haul | Cedar Fork | an armoured van on the highway | dump truck (both), stinger and thermite (both) |
| The Counting House | Meridian | the container port's counting room | overalls (quiet), the boat (both) |

The board: approach (quiet: the hack loops the cameras and cuts the power round the
target, gas, a stolen pass; loud: a charge on the vault door, the alarm, four or five
stars, road blocks and the helicopter), who of the four plays each part (the job switches
between them), and hired hands with skill and cut (drivers Wren, Moss, Kit; hackers Juno,
Felix, Pip; gunmen Rook, Sasha, Lenny). The hacker's skill shortens hacks and safes, the
stealth of the one inside shortens a safe. A quiet job that reaches two stars goes loud
and loses a seventh of the take. Payout: the approach's take plus what was in the safes,
less each surviving hand's cut; a hand may be lost on the way out (more likely when loud,
the poorer their skill and the more damage was taken) and their bag with them (-15 %);
the rest is split between the characters who took part (the others' money goes to their
own purse in `roster.js`).

**Places by rule** (`where.js`): a district by its kind and county (`DISTRICTS[].kind`),
lots round it by zone, land use or named place (`world.lotsNear`), the kerb or lane of
the nearest road; a crime place (bank, shop, chop shop, fence) when its building has
streamed in, with a stand-in until then; the map's spots (hospitals, boats), landmarks,
open water near a shore; a point a distance from another point of the same mission.
Start markers are resolved once and kept in the save as coordinates.

**For other code** (`game.missions`; the phone and properties plug in here):

    M.start(id, { replay, force })   M.abort()   M.retry()   M.current   M.list()   M.info(id)
    M.available()                    // ids that could be started now (open and not done)
    M.offer(id, from)                // a contact offers it: a notification, "from X" in the list; emits 'offer'
    M.on('done' | 'failed' | 'started' | 'offer' | 'choice' | 'ending', fn)    M.off(name, fn)
    M.state                          // { done: { id: { n, best } }, rep, flags, heists, offered, ending, lost }
    M.board(id)                      // a heist's planning board        M.auto()   // tests: do the step
    mission.requires = { property: 'nightclub' }   // locked until game.properties.owns('nightclub')
    mission.reward = { money, rep, tool, property: 'id' }   // game.properties.give(id, 'mission'), else kept in state.propertyRewards

Saved as `progress.missions` with the rest of `progress` (no change to the save format).
Hooks elsewhere: `game.js` installs it and leaves cars with `v.mission` to it; `input.js`
O is `missions`; `roster.js` lets a character placed by a mission wait (`away.hold`).

**To add a mission**: add an entry to `MISSIONS` in `data.js` (id, name, county, who,
kind, giver from `cast.js`, `at` rule, blurb, reward, steps) and put its id in an act of
`ACTS` in `campaign.js` (story or side). It appears on the maps and in the list, and
`node web/test/missions.mjs starts` checks it starts and routes. A heist is an entry of
`HEISTS` with `target`, `base`, `roles`, `crew`, `setups` and steps (`only: 'quiet'` /
`'loud'`, `role: 'inside'` in a switch step).

**Not done or not verified.** Hostiles are the pavement people held in place, firing with
an officer's pistol flash and sound (no new figures or animations); mission cars are driven
by a simple route follower; a crack inside a building whose safes are not furnished yet
uses the mission's own safe. Routes into Brightwater and Cedar Fork were very long when
measured (tens of km by road from Downtown): the nav's county road costs were being fixed
in another piece. The playthroughs are by script (`missions.auto()` moves the player and
presses E), not by hand.

### Crew heists (`game/heists/`)

Code: `web/src/game/heists/` (`index.js` installs them on top of `game.missions` and says at
its head what the other files do: `data.js` the seven heists, `steps.js` their kinds of
objective, `sites.js` where they happen, `crew.js` the fixer, the rival and the hired
hands' lines, `board.js` the planning board). Test: `node web/test/heists.mjs`. Hooks
elsewhere: `missions/data.js` adds them to `HEISTS`; `game.js` calls `installHeists`.

**The story.** Cyrus Bellwether, who rents out charter boats at the Palm Isles marina,
brings seven jobs, one after another, from the end of the prologue ("Four Strangers"). Each
opens with a phone message from him (with a waypoint to the board) once the one before is
done; each set-up done sends another ("2 more before ..."); each job ends with the evening
news on the phone (and in `game.social` when that piece is there). In the last one Silas
Mott's Brackwater crew takes two bags out of the switch car and has to be run down. The
chain is apart from the story's acts: it does not open Act 4 (Last Light still waits for
two of the story's own four heists).

| # | Heist | Where (sites.js) | Take quiet / loud | Bags | Stars quiet / loud | The quiet way | The loud way |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | The Halcyon Trust | the bank of `crime/places.js` nearest the middle of Downtown Core | $180,000 / $150,000 | 3 x 18 kg | 2 / 4 | cameras looped, past 2 guards and 2 cameras, keycard hack, vault cracked | the lobby, a drill on the vault, holding the doors, overwatch |
| 2 | Seaglass & Pearl | Coral Beach front | $240,000 / $200,000 | 2 x 9 kg | 2 / 4 | engineer's overalls, the alarm panel hacked | masks and hammers, the beach watching |
| 3 | The Sirocco Back Office | the club strip of Coral Beach (moves to the nearest club door once the strip has streamed in) | $300,000 / $260,000 | 3 x 15 kg | 2 / 4 | down the kitchen corridor, staff pass | through the bouncers, a drill |
| 4 | The Ironside Run | the highway past Meridian International | $360,000 / $330,000 | 3 x 20 kg | 3 / 4 | a stinger, the tracker killed, the guards tied up | rammed, the guards shot, thermite |
| 5 | Villa Brisa | Palm Isles, during a party (20:00 to 02:00) | $440,000 / $380,000 | 2 x 8 kg | 2 / 5 | an invitation, mingling past 4 bodyguards | over the wall, the safe blown |
| 6 | The Kestrel Dawn | Seaport, a container of gold | $520,000 / $460,000 | 4 x 25 kg | 3 / 5 | customs papers, the seal cut | through the gate, the container blown |
| 7 | The Central Reserve | the bank nearest the middle of Bayfront | $1,600,000 / $1,400,000 | 6 x 22 kg | 3 / 5 | two hacks, 5 guards and 4 cameras, the vault cracked | the lobby, charges on the vault, three waves at the doors; the rival crew at the end |

**The planning board** (E at a heist's gold marker, or Board in the mission list): a wall
of cork with the scouting photos (the photograph itself when it was taken in this session;
after a reload a drawing of what it shows, with the hour), a map of the job (the target,
what was photographed, the switch car, the drop, the route: dashed for the quiet road,
straight for the fast one) and notes; beside it the approach, the two of the four on the
job (choosing someone already in the other part swaps the two), the hired driver, hacker
and gunman (twelve: the nine of `missions/cast.js` and Tessa Marlowe, Arjun Datta, Ollie
Brandvold; skill and cut), the getaway car (each heist offers three: a grey saloon or a
hatchback takes a star off the escape, a supercar adds one) and the route out (the fast
one adds a star), the set-ups, the take and each one's share.

**Set-ups** (three per heist; two for either approach and one for the approach chosen):
scout it (photograph the guards, cameras and the way in: aim and E, or the phone's Camera
app pointed at it; each photo goes on the board; stand within 3 m of a guard for 2.5 s and
it fails), the switch car (steal one and leave it at the switch point: kept in the plan),
and for the quiet way a keycard, uniform, pass, invitation, papers or code tablet (follow a
car and lift it, or take it from a van), for the loud way the gear (masks, drills,
thermite, hammers, armour; breaching charges only where `game.explosives` exists; paid
through `game.phone.pay`).

**The job.** Two of the four at once: one inside, one at the wheel or on overwatch with the
rifle. The job switches between them at set moments (switch steps), and at the steps marked
`free` (overwatch) either can be switched to at will (hold Z) while the other two are
refused ("Only Tomas and Mara are on this job"). A hired hand has a moment at set points
(their own voice lines, `crew.js` `HAND_LINES`, spoken by `audio/speech.js`): the chance of a
mistake is (1 - skill) x (0.35 + 0.04 x tier) (a hacker trips the alarm, a gunman starts
shooting, a driver is seen), each mistake costs 5 % of the take and makes a hand likelier to
be caught on the way out. The quiet way: guards and cameras that look round with a fan on the
ground showing what they see (white, reddening while they notice); seen for long enough
the alarm goes and the job goes loud (a quiet job loses 15 % when it goes loud). The loud
way: the fight, the drill or the charges (a small blast for the eye and ear where
`game.destruction` is there), holding the doors against the police, more stars. The bags:
each one taken slows whoever carries it on foot (down to 45 % of the pace) and the car
(down to 60 % of the throttle) until the drop; walking away leaves the rest (the take is
25 % plus 75 % times the share of bags carried). The escape: the getaway car chosen on the
board, the stars of the approach with road blocks and the helicopter, the switch car (two
stars fewer: "They are looking for the other car"), lose the rest, the drop.

**The take**: the base for the approach, times the bags, less 5 % a mistake, plus any safe's
cash; a hand may be caught on the way out (more likely loud, the poorer they are, the more
damage taken and the more mistakes made: their bag is lost, 12 %); each remaining hand's cut;
the rest in two equal shares to the two characters (the one not played gets theirs in
`roster.js`). Measured in the test: the Halcyon Trust quiet with the best crew pays each of
the two about $60,000; the Central Reserve loud with the cheapest crew about $600,000 each.

**Saving.** Everything is in the plan (`progress.missions.heists[id]`: approach, roles,
crew, getaway, path, photos, planted car, gear, stage, last split), saved with the rest of
the missions (no change to the save format). Every set-up and every checkpoint of a job
asks for an autosave; a job given up or failed at a checkpoint starts there next time
("Carry on with the job" on the board). Old saves load with no crew progress.

**Places** (`sites.js` `HEIST_SITES`): for each heist the board's marker, the target, the
switch point, the drop and the gear shop, as rules of `missions/where.js` (district kinds
`downtown`, `deco`, `marina`, `port`, `towers`, `airport`, `old`, `industry`) with a
fallback. Another map moves them by editing the table or with
`game.heistSites = { cr_halcyon: { target: { x, z } } }` before the game starts.

**Frame cost.** Eight camera props and twelve sight fans, made once while the game loads
and kept hidden (their programs compiled then), lent to the steps and hidden again; a job
uses at most five guards (the figures the missions already use), six bags and four cars.
Nothing is drawn or updated when no crew job runs (a timer every 3 s for the messages).

**Not done or not verified.** Played by script (`missions.auto()`), not by hand: how hard
the sneaking is in the hands of a player was not tried. The guards of the quiet way stand
and look round (they do not walk patrols) and are the missions' figures with no weapons.
The board's photos from the scouting are kept only for the session (not in the saved game:
size). The Sirocco's club is the nearest door tagged as nightlife, which another layout may
not have (the district rule is used). A race or a shift marker reached during a crew job is
closed at once; during the other missions it is not (another piece's code).

### The Four: bank jobs with all four characters and an AI crew (`game/crew4/`)

Code: `web/src/game/crew4/` (`index.js` installs it on top of `game.missions` and says at its
head what the other files do). Test: `node web/test/crew4.mjs`. Hooks elsewhere (small):
`missions/data.js` adds `FOUR_HEISTS` to `HEISTS`; `game.js` calls `installFour`;
`ai/officers.js` asks `game.copTarget(officer)` for one of the crew to shoot at (a new
`atCrew` beside `fireAt`).

**Starting.** After the prologue a phone message from Lena calls the four to a warehouse by
the works (a gold marker, "The Four: Corbel Savings"). The first set-up there is **The
Meeting**: all four stand round the table and plan in their own voices (`voice.js`
`MEETING`). Each job opens when the one before is done, with a message from one of the four.

| # | Job | Where | Take quiet / loud | Bags | Stars quiet / loud | What is special |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Corbel Savings | the bank of `crime/places.js` nearest the Old Quarter | $220,000 / $190,000 | 3 x 14 kg | 2 / 3 | a branch bank: two guards, tellers |
| 2 | The Larkspur Transfer | a street in the industrial district | $380,000 / $340,000 | 4 x 20 kg | 3 / 4 | an armoured truck stopped at the lights; overwatch with the rifle |
| 3 | Halvard & Crane | the bank nearest Midtown | $900,000 / $780,000 | 5 x 20 kg | 3 / 4 | a time-locked vault, SWAT, marksmen on a roof |
| 4 | The Central Bank | the bank nearest the Civic district | $2,600,000 / $2,200,000 | 6 x 22 kg | 3 / 5 | four waves, SWAT, the helicopter |

**The board** (`board.js`, the missions' own board screen drawn for four): quiet or loud;
who of the four takes each of the four parts (inside lead, vault/hacker, crowd
control/gunman, getaway driver; choosing someone already in another part swaps the two);
**which of them the player plays**; on the armoured truck, the gunman on overwatch with the
rifle or on the street; the getaway car and the route out (as the crew heists); the
set-ups; the four shares. Default parts: Dez inside, Tomas on the vault, Lena on crowd
control, Mara at the wheel.

**The job** (`steps.js`). Every step is written for the four parts, not for the player: it
waits on whoever has the part, the player or the AI, so a job can be played as any of the
four, including the driver who waits outside while the AI does the bank.

| Step | What happens |
| --- | --- |
| briefing | a short scene at the safehouse, all four there |
| crew up, ride | the getaway car at the kerb, everyone aboard; the driver (the player, or the AI with the player aboard) takes them to the target |
| stack | out of the car (the driver stays with the engine running); the crew stacks up against the wall either side of the door; E at the door (or by itself when the player is not one of the three) |
| breach | loud: customers and tellers down, the guards shot; quiet: the night staff down, the night guard tied up by the inside lead |
| vault | the hacker opens the vault: a timed task (40 to 70 s quiet, 30 to 55 loud, shorter with the hacker's stealth) that pauses while the hacker is exposed and shot at; loud: police in waves from the roads round the bank, the tactical team from the third job, two marksmen on a roof |
| bags | the inside lead fills the bags (2.4 s each), whoever else is free helps; the player with E; Dez carries three, the others two; each bag slows its carrier (the crew heists' rule) |
| hold the doors | (loud) the last waves |
| regroup | the driver brings the car to the door, or to a new pick-up if police come close ("Patrol right by me, moving the car"); all aboard |
| escape | stars by the approach, the car and the route; the AI driver (or the player) to the switch car (two stars fewer), loses the police, the drop |

On the job the forecourt in front of the door is lined with concrete planters (eight, made
once at load, with colliders while a job uses them): two along each side, two across the
front with a gap to walk through, two closing the corners, the bank's wall the fourth side,
scaled to the depth of the pavement so they stay off the road.

**Switching.** Z (or the phone) on a job switches at once to any of the four where they
stand, with no camera flight; the AI takes over the one the player leaves, in the same
place and part (the driver back at the wheel). Refused only during a scene, while the
player is down, while getting in or out of a car, and for someone who is out of the job.

**The AI crew** (`squad.js`, `tactics.js`, `foes.js`, `driver.js`, `crowd.js`).

| What | How |
| --- | --- |
| thinking | one member a frame (each about ten times a second); line-of-sight answers from a cache, at most 22 new ray casts a frame; the cover points found 36 a frame and never more than 0.6 ms |
| what they know | every enemy anyone has seen in the last 3 s, shared |
| target | by threat: shooting at the crew or the player, near the player, a flanker, SWAT, on a roof, hurt; seen; no more than two on one enemy; the player's "attack my target" first |
| cover | points on a 2 m grid within 34 m of the door (and beside each planter), each with the directions it shelters from; the best few are checked with real rays against the three most dangerous enemies; a member keeps cover while a real ray says it still hides them from whoever is shooting (checked every 0.8 s, two failures to move), moves only to a spot that hides from more of them, only to spots it can walk to in a straight line; dropped if stuck on the way |
| fire | bursts with pauses, up out of cover to fire and down between bursts, waits out incoming fire before coming up; accuracy from the gun and the character's shooting skill, worse moving, at range, against a target in cover (only the head shows), when suppressed; misses land on the wall behind |
| suppress and flank | an enemy pinned in cover (suppressed) is called out; a healthy member who is not under fire and is a fair shot goes round to a reachable spot off to its side within 16 m that its cover does not shelter, while another keeps it down |
| grenades and smoke | two frags and a smoke grenade each where the game has explosives; a frag at two or more enemies close together 10 to 30 m away and away from friends; smoke to cover a run to a downed friend |
| reload, retreat | reload in cover when empty (or when calm and half empty); hurt and under fire: one safer place further back, held |
| downed | a member at 0 health is down for 45 s; the nearest free friend goes (the driver leaves the car only when nobody else can); the player standing beside them helps them up too. The player down on a job is not knocked out: 30 s for a friend to come (the crew then helps them up with 45 health); out of time, or nobody left to come, it is the usual knock-out |
| the player | a wedge behind the player, along the player's trail round corners when out of sight, out of the player's line of fire and doorways; ammunition shared when the player runs low and it is calm (two magazines' worth) |
| crowd control | the gunman watches the hostages from cover near them; a hostage making a run for it or a teller reaching for the alarm is noticed when in front or close and in sight (85 % a check, less while fighting; another member close by 30 %); the player stops one by aiming at them or being within 4 m; one that gets away sends the job loud |
| stuck | no progress for 2 s on the way to cover: another cover; 3 s: a detour; 8 s: moved next to the player where the camera cannot see it happen |
| callouts | in their own voices (`voice.js` `LINES`): reloading, flanker left or right, SWAT, on the roof, hurt, down, grenade, smoke, suppressing, flanking, clear, vault open, bags, the car moved; one at a time, 1.6 s apart |
| the enemies | guards, police on foot and SWAT (`foes.js`: figures of `people.js` and one instanced rifle for all): each picks the enemy it can see that is nearest and most dangerous, moves to cover that shelters it from that enemy, keeps down when fired at; SWAT move up cover to cover; the police on foot of the game (`ai/officers.js`) shoot at the crew member nearer than the player |
| the driver | waits with the engine on; plans with the road graph's search with costs of its own (time at the road's limit, much more near a known patrol car or a road block, alleys cheaper when chased, never doubling back along the road just driven); plans again every 4 s, at once when a road block goes up on the route, at most every 3 s for a patrol car on it; aims at a point ahead on the right-hand side, slows for the corner by its angle, slows behind traffic and overtakes when held up, moves over for oncoming cars, steers round patrol cars, three-point turns, backs out when stuck; with police close and seeing it, zig-zags through the grid (a turn every 150 to 220 m away from them) to break their sight before the switch car, then drives calmly |

**Orders** (`orders.js`): hold ` (back-tick, left of 1) or the right stick pressed in (R3)
on foot; point at an order or press 1 to 7; let go. Each is answered aloud by one of the
crew.

| Key | Order | What the crew does |
| --- | --- | --- |
| 1 | Follow me | forms up behind the player and follows (round corners too); in a fight, from cover near the player |
| 2 | Hold here | each stays where they are, in the best cover within 10 m |
| 3 | Go loud | weapons free; a quiet job goes loud (two stars) |
| 4 | Stay quiet | weapons tight: they fire only when fired on |
| 5 | Take cover | everyone into the best cover near them, now |
| 6 | Regroup at the car | everyone to the getaway car |
| 7 | Attack my target | the enemy under the crosshair: everyone on it |

**The split**: the take (by the approach, less 15 % if a quiet job went loud, times 25 % plus
75 % of the share of bags carried) in four equal shares; the three not played get theirs in
their own purse (`roster.js`); a member who bled out lost their share. The news goes to the
phone and to `game.social`. **Saving**: every checkpoint saves the plan's stage and asks for
an autosave; a job given up resumes there; the plan (parts, who is played, overwatch, car,
route, the last split) is in `progress.missions.heists[id]` (no change to the save format);
a save from before has none and starts with the defaults.

**Measured** (`crew4.mjs`, lite build, software rendering, one run; the fights are random,
see `REPORT-sbs-r8-crew.md` for the numbers of the run reported):

| Check | Result |
| --- | --- |
| quiet job played as the driver | the crew stacked at the door in about 5 s, tied the guard, stopped both of two hostage attempts, opened the vault, bagged 3 of 3, regrouped; $220,000, four shares of $55,000 |
| loud job (Halvard & Crane) played as the inside lead | about 27 police and SWAT; the crew behind cover 40 to 80 % of the time under fire (the gunman best, the hacker worst: the vault panel), damage dealt about four to eight times what was taken |
| revive | a downed member up in about 3 s; the downed player up in about 5 s |
| frame cost, 12 police | the job's script time 0.7 to 1.2 ms a frame on average, 1.9 to 2.2 ms at the 95th percentile (the crew 0.5 to 0.9, the foes 0.2 to 0.3); nothing compiled |

**Crew heists: the label and calling people in** (`game/crewcall.js`, round 9). The jobs of
"The Four" are **crew heists**, labelled apart from every other **heist** (the story's and
Cyrus Bellwether's): sky blue (#00ABEB) with an icon of three people on the map and the
minimap, a legend entry and a map category of their own ("Crew heists"), a "Crew heists" tab
and a "Crew heist" tag in the mission list (O), a sky-blue marker whose prompt starts "E: Crew
heist ·", notifications that start "Crew heist ·", and a "Crew heists" section at the top of
the phone's Jobs app (heists stay gold with a cash icon and say "Heist").

Calling people in: the phone's **Crew** app (T, then Crew) or a character's page in Contacts
("Ask to join the crew heist"). The calls are for the crew heist whose board is open, else the
next one not done. Anyone of the other three and any of the twelve hired hands
(`missions/cast.js` `SPECIALISTS`) can be rung; each answers in a line of their own:

| Answer | When |
| --- | --- |
| yes | a part (a hand's own; a character's best free one by skill) and an ETA (15 s plus the drive from where they are to the board, 20 s to 2.5 min of game time); at zero they wait at the board |
| busy | the hour: Mara 06-08, Dez 13-15, Lena 19-21, Tomas 01-03; each hand two hours of their own |
| hurt | went down and out on the last crew heist: ten minutes of play |
| wanted | the character has stars of their own |
| already in | they said yes before |
| full / part taken | three already coming (four with the player); a hand whose part someone has |

A crew heist runs with 2, 3 or 4 people: the player and those already at the board when it
starts (anyone still on the way is left out, with a message). With two, the one who came
drives and the player does the other three parts; with three, an AI drives and the player
takes the part nobody has. A hired hand takes the place of a character who is not coming:
the AI is the same, with the hand's name, skill and look; the player cannot switch to a hand
or to someone not on the job. The take is split by the number of people (a hand leaves with
their share). Nobody called: the usual four, as before. The crew list is in the job's plan
(`progress.missions.heists[id].call`: no change to the save format) and is spent when the
job is done; the board shows it ("Your crew: n of 4") and the shares. One line in
`squad.js` (`squad.absent`) leaves out whoever is not on the job; the AI is unchanged.
Test: `node web/test/crewcall.mjs`.

**Getaway fix** (round 9): on a crew heist's escape the getaway car is prepared with the
garage's upgrades (engine 3, twin turbo, big brakes, semi-slick tyres, coilovers, medium
armour; the switch car lighter) and the muscle car is the default; only the three nearest
patrol cars chase (`police.pursuitCap`, the rest search round the last sighting); 18 s out
of sight in the switch car clears the stars; a switch point over 1.5 km off is replaced by a
kerb 450 to 700 m away; the passenger is not busted while the AI drives; patrol cars
the AI's bumps do not raise the stars. Measured (`crewcall.mjs getaway`, three runs): the AI driver still did not lose three
stars within 100 s: it rarely drives over 15 m/s and stalls next to patrol cars.

**Not done or not verified.** The banks have no rooms: the job happens on the pavement in
front of the door, where the planters make a forecourt (as the crew heists, which also play
at the kerb). The AI driver, alone, did not lose three stars in the test: it covers about a
kilometre in a muscle car with light damage for the first minute and a half, but six to ten
patrol cars in the street grid keep it in sight (the police need 15 s out of sight for a
star) and box it in after two or three minutes; the switch car takes two stars off as on
the crew heists. When the AI drives with the player aboard, the figure at the wheel is the
player's (the AI driver is not drawn there). One frame of 110 to 170 ms was seen in the
crew's update in each long fight, not in its thinking: probably a garbage collection, not
proven. Played by script (`missions.auto()` for the steps the player would do, the AI for
the rest), not by hand.

<!-- CREW AI (round 12, sbs-r12-crew): begin -->
#### Crew skills, loyalty and the getaway driver (round 12)

| What | Where | Notes |
| --- | --- | --- |
| Skills: driving, hacking, shooting, stealth (0 to 1) and loyalty (0 to 100) for the four and every hired hand | `game/crew4/skills.js` (`game.crewSkills`) | Grow with jobs (+0.018 in the part played, at most +0.3); loyalty up with a job done and a fair cut, down with a failure, being hurt or a low cut; under 25 a person refuses a crew-heist call |
| What the skills do | `crew4/driver.js` (driving: speed, corner grip, braking), `crew4/steps.js` vault4 (hacking: vault time), `crew4/squad.js` (shooting: aim) | Read through `game.four.skillOf(role, skill)` and each mate's `sk` |
| The cut | the planning board's "Cut" (`plan.cut`: `even` or `lead`) | `lead`: the player takes two shares |
| Saved | `progress.crewSkills` | No save code changed (the progress object is saved whole) |
| Getaway driver | `crew4/driver.js` | Progress-based stuck recovery, passing when chased, every corner within 140 m braked for, U-turn routes refused while moving, reversing out of narrow roads; the escape weaves to the switch car and switches when no chasing car is within 70 m |
| Test | `web/test/crew_skills.mjs` | start, effects, job, cut, refuse, save, ui |
<!-- CREW AI (round 12): end -->

## The story after Last Light: Afterlight and the Meridian Job (`game/story/`, `game/finale/`, wave C)

Code: `story/chapters_c1.js` (the chapters, prep jobs and final heist as mission data, their
people, endings and loyalty table), `story/steps_c1.js` (four new kinds of objective: `call`, a
phone call with a caller card and subtitles while the player keeps moving; `slowmo`, the
finale's slow-motion moment; `heli`, the helicopter getaway hook; `ending`), `story/index.js`
(puts them into the missions system and adds the phone's **Story** app), `finale/index.js` and
`finale/board.js` (the final heist's plan, loyalty, ending, rewards and planning board). One
commented hook in `game.js`. Tests: `node web/test/story_c1.mjs`, `node web/test/finale.mjs`.

| Act | Missions | Opens when |
| --- | --- | --- |
| 5 Afterlight | Chapter 1 Marked Money, 2 Low Tide, 3 Glass Ceiling, 4 Blood Money, 5 The Last Board | after Last Light; chapters 1 to 4 each after its crew heist (Corbel Savings, the Larkspur Transfer, Halvard & Crane, the Central Bank) |
| 6 The Meridian Job | prep jobs Under the Avenue (tunnel), Smoke and Mirrors (loud), The Night Auditor (inside), Wheels and Water (boat); the final heist | after chapter 5; the final heist once one prep job is done |

**Choices.** Each chapter ends with one (missions `state.flags`): `c1_wash`, `c1_split`,
`c1_trust`, `c1_mercy`, `c1_lead`. They add up to the crew's loyalty (`LOYALTY` in
`chapters_c1.js`; `game.crewSkills.loyalty`, if another piece provides it, adds -2..+2), which
chooses the ending: Open Water (4 or more), Four Roads (0 to 3), Fault Lines (below 0).

**The final heist.** Its marker, the mission list and the phone open its board: the way in
(only those a prep job opened), the way out (car; boat after its prep job; helicopter shown
but off until `game.heliGetaway = { start({ from, to, done(ok) }) }` exists, and a job planned
with it falls back to the car), who does what, the take and the crew's mood. The job runs
through the approach, the vault (slow motion as it opens), Ashgrove's guard, and the escape,
switching between the four. First pass: the take split four ways, a home, and the unique
Afterlight GT in that home's garage; free roam goes on afterwards.

**Saving.** Each checkpoint of these missions is kept (`state.c1.resume`) and the game saved;
after a load the phone's Story app offers **Resume** (`game.story.resume()`). The same app lists
what is next, sets routes, and replays any mission that is done.

## Helicopters, small planes and boats (`vehicles/heli.js`, `game/airsea/`, sbs-hd-vehicles)

Full and Light (and the desktop HD edition, which runs Full's code); nothing of it in Mini.

| Vehicle | Where | What it does |
| --- | --- | --- |
| Helicopters: MH-4 Sparrow (light), H-9 Pelican (heavier, tougher), the Channel 6 news Sparrow | the Airfield's apron (two), the edge of Meridian International, a Downtown roof, the Harborside heliport | the rotor spools up when you sit in it; the collective lifts along the rotor's axis, the cyclic tilts it, the pedals turn it, a bank at speed turns it too; ground effect near the ground; lands on open ground, helipads, roofs (the roof becomes walkable) and piers; hard landings, walls, trees and rotor strikes hurt it; broken, it falls burning, the player is thrown clear and the wreck goes back to its pad later |
| Small plane (the Cessna) | the Airfield's apron | as before (lift, drag, stall, take-off and landing on wheels), now with a stall warning (horn, "SLOW" and "STALL" on the HUD) |
| Speedboat, jet ski (and the yachts) | the Boardwalk pier, the Harborside quay, the marinas | as before (they ride the sea shader's waves), now with a wake, spray off the bow (a rooster tail off a jet ski), docking at piers (stop beside one: it is held there), stepping out onto the pier, the quay or the beach, and getting in from the pier's edge |

| Input (helicopter) | Keyboard and mouse | Gamepad |
| --- | --- | --- |
| collective: climb / sink | W / S (assist: a rate of climb; off: the lever, which stays) | RT / LT |
| cyclic: nose down / up (fly forward / back) | Up / Down arrows | left stick up / down |
| cyclic: roll left / right | Left / Right arrows | left stick left / right |
| pedals: turn left / right | A / D (Q / E too); right mouse held: the mouse turns it | LB / RB |
| look round | mouse | right stick |
| camera: chase / cockpit | C | B |
| get in / out (out only on the skids) | F | Y |

The HUD's dial shows the speed; under it the altitude above what is below (ground, roof or water) and the rate of climb, the rotor's spool-up and DAMAGE when it is hurt. **Settings, Flying, Helicopter hover assist** (on by default): on, W and S ask for a rate of climb, the sink is eased off near the ground and with the keys let go it levels itself and holds its place; off, the lever and the stick stay where they are put.

**Spawn points** are a data table (`game/airsea/spawns.js` `VEHICLE_SPAWNS`; other pieces add theirs with `addVehicleSpawns([{ id, kind: 'heli' | 'plane' | 'boat', type, x, z, yaw, find: 'open' | 'roof' | 'water', r }])`); a place is looked for when the player comes within 700 m and the vehicle is made then (the fleet drops it again beyond 2.2 km).

**The police** send their helicopter from two stars for anything in the air and from three for a boat (the patrol cars cannot follow); it follows an aircraft behind and above (up to 78 m/s) and sees it within 320 m; there are no road blocks while you are in an aircraft or a boat.

**The final heist's helicopter getaway** (`game.heliGetaway`, `game/airsea/getaway.js`): the board offers "By helicopter"; after the vault a helicopter waits on open ground nearby; the rest of the crew wait on a roof 250 to 700 m away (land by them); then four stars and the police helicopter: lose it (out of its sight for 12 s and more than 350 m away) and the job goes on to the split.

Tests: `web/test/heli_fly.mjs`, `web/test/plane.mjs`, `web/test/boats.mjs` (see REPORT-sbs-hd-vehicles.md at the repository's root).

## Slow-motion moments (`game/slowmo.js`, round 9)

When something big happens near the player and on screen, the world slows to 22 to 30 % of
its speed for 1.6 to 2.6 seconds and eases back. Everything that runs on the game's clock
(physics, ragdolls, debris, particles, the AI, timers, the police) slows together: `game.frame()`
multiplies its frame time by `game.slowmo.tick()` (one line, beside the tests' `timeScale`).
Input is read every frame as always.

| Moment | How it is noticed |
| --- | --- |
| a car blown up | `crime/fire.js` `explode()`: by the player, or within 25 m |
| a blast with several things in it | `game/destruction.js` `blast()`: grenades, C-4, rockets, gas bottles, pumps, with 2 or more people, cars or the job's police in its radius (1 on Often) |
| a big crash | the player's car loses more than 14 m/s within 0.3 s from above 22 m/s (about 80 km/h) |
| a jump | the player's car off the ground for 0.45 s at over 14 m/s, 1.4 m above the ground |
| the last enemy down | the crew heists' police and guards, or a mission's hostiles (three or more), go to none |
| a long fall | the player on foot falling faster than 13 m/s (about 8 m) |
| the vault | the vault door blown on a loud heist (`heists/steps.js`), the vault opened on a loud crew heist (`crew4/steps.js`) |
| a road block | the player's car through a police road block (`crime/response.js` blocks) at over 15 m/s |

The moment's camera: round the place, or beside a moving car (the side nearer the camera,
a little ahead), turning 0.4 to 0.85 radians the way that stays clear; pulled in so that the
line from the action to it is clear of buildings, held above the ground and never inside a
wall (checked against the colliders each frame); blended in and out of the normal camera, a
12 % zoom. The look: a stronger vignette, colour fringes, grain and a paler grade with warm
highlights (numbers of the frame pipeline, `world/pbr/post.js`: no new shader), a motion-blur
trail (a half-size copy of the last frames over the picture; not on Very low), black bars,
the HUD dimmed. The sound: a low-pass on everything (down to 650 Hz), new one-shot sounds a
little lower (detune), a thump going in and a breath of air coming out.

Rules: a cool-down (Rare 45 s, Normal 20 s, Often 12 s); never in a menu, with the phone out
or on a call, in a cut-scene or briefing, at a race's last two gates; only when the place is
within 45 m (the player's own car and fall always) and on screen. Any key but the steering
keys ends it early. Settings, Game: "Slow-motion moments" Off / Rare (the car blown up, the
last enemy, the vault, the road block, a blast with four or more) / Normal (default) / Often.
Focus (the player's own): hold the middle mouse button while aiming on foot, 40 % speed while
the meter lasts (5 s, refills in 15 s), shown under the crosshair while aiming.

Cost: nothing is added to the scene; idle it is a few comparisons a frame (0.3 µs measured).
During a moment: the trail's copy of the frame (half size) and a few ray casts for the camera.
Test: `node web/test/slowmo.mjs`.

## Buildings: inside, the shops, destruction

Code: `web/src/world/interiors/` (the registry of buildings, layouts, floor plans,
furniture, shells, damage state), `web/src/game/buildings.js` (switches it all on),
`destruction.js` and `destructfx.js`, `dealer.js`, `gunstore.js`, `places.js`,
`explosives.js`, `panel.js` (the small window used indoors).

**How a building opens.** Every building of the map is a box (or a few, a tower on a
podium) in the city's one instanced mesh. The registry takes the map's boxes in a few
hundred at a time and knows each building by where it stands (its id), so a map that
grows while the player travels gets its buildings the same way. The buildings nearest
the player (2 at Low, 3 Medium, 4 High, 6 Ultra, within 15 to 40 m) are "open": the box
leaves the instanced mesh and its solid collider is switched off, and the building is
drawn from its record with real doors, window openings with glass where the facade
paints its windows, floors at the facade's storeys, a stair core to every storey (and to
the roof where it is flat) and a lift from five storeys up. Only the storeys round the
player are furnished and peopled (two at Low, three above). Opening, furnishing and
damage are drawn again as a list of small steps (the plan of a storey alone is cut into
pieces: rooms, walls, furniture a few rooms at a time), run within about 3 ms a frame,
and swapped in whole; nothing is half built on screen. On the counties' map, built in chunks as the
player goes, the registry takes in `world.content.boxes` as it grows; what is wanted of
a building's box (hidden while it is open or a ruin, drawn lower when its upper storeys
have fallen) is kept by where the box stands and given to every record of it the city's
near field holds, including those of a chunk that is built again later, and a ruin's
solid collider is switched off again when its chunk comes back into full detail. The
car dealers are three spots chosen from the map's lots by rule (lots on a street; in
town for the everyday and the premium dealer, among works and yards for trucks), shown
on the maps at once; each becomes the nearest suitable building when the buildings round
it are built. A map that names its own (`content.spots.dealers`) uses those. When the player has gone,
everything is given back (geometry, colliders, people) and the box comes back. Room
types, furniture and people are chosen by rule from the record (size, storeys, style
class, shop fronts, a seed), with a default for a style it does not know.

**What is compiled and lit.** Every material the buildings draw with is in a hidden
group that `game.warmShaders()` compiles behind the loading screen; walking into a
shop, a dealer and the gun store, breaking windows, knocking a wall out, a fire and a
grenade compile no program during play (`node web/test/bprograms.mjs`). The buildings
add no light to the scene: fire, a blast's flash and the lamp of the room the player
stands in borrow the second headlight lamp when it has nothing else to do
(`destructfx.js lend()`, called by `weapons.js` on foot and by `updateHeadlights()`
when the car's lights are off), so no lit shader anywhere has one more light to
evaluate. Showroom cars grow no body on the main thread: they start with the far or mid
body that is already grown and take the full one from the worker (`carprebuild.js`).

**Quality.** Low / Medium / High / Ultra: open buildings 2 / 3 / 4 / 6, radius 15 / 22
/ 30 / 40 m, furniture density 0.45 / 0.7 / 1 / 1, people indoors 3 / 6 / 10 / 14,
furnished storeys 2 / 3 / 3 / 3; lumps of rubble 140 / 260 / 420 / 640, puffs of dust
and smoke 50 / 90 / 140 / 200, flames 60 / 120 / 200 / 300 (`interiors.js TIERS`,
`destructfx.js CAPS`).

**For other code:**

```
game.destruction.damageAt(x, y, z, radius, energy, kind, opts)  -> { buildings, sections, panes, collapsed }
    kind: 'bullet' | 'impact' | 'blast' | 'fire' | 'quake' | 'wind' | 'flood' ('explosion' = 'blast')
    energy in kJ at the centre: pistol bullet 2, car at 50 km/h 150, grenade 500, fuel pump 1500, tank 6000
    quake / wind / flood: energy is what each wall section takes; spread over the frames that follow
    opts: { byPlayer }
game.destruction.ignite(x, y, z)            -> true if something caught fire
game.destruction.stateOf(id)                -> { id, health, storeys, standing, ruin, burning, burnt, sectionsGone, panesBroken, byPlayer }
game.destruction.blast(x, y, z, energy, radius, { byPlayer, quiet, noFire })
game.destruction.onDamage.push((ev) => ...) ev: { id, kind, x, y, z, sections, panes, collapsed, ruin, byPlayer }
game.interiors.buildingAt(x, z)  info(id)  current()  tillsNear(x, z, r)  safesNear(x, z, r)
    current(): { id, building, storey, use, kind, tills, safes, cash, people } or null
    a till / safe: { x, y, z, cash, empty, locked (safes), open(), take() } take() returns the money
    (on a locked safe it opens it: the caller has done the cracking)
game.interiors.doorsOf(id) -> [{ kind, interior, storey, x, z, open, locked, broken, set({ open, locked, broken }), kick(force) }]
game.interiors.kick(x, y, z, yaw)   handlers[kind] = { label(it, o), use(it, o) }   onFurnish / onClear
game.dealers.list  buy(kind, paint, open)  sell(i)  owned()   stockOf('economy' | 'premium' | 'trucks') (dealer.js)
game.places.list  of(kind)  onPlace  home()          game.explosives.throwGrenade()
game.panel.open({ title, render, act, update, onClose, wide, side })
```

With the crime system (`crime/`) in the game, tills and safes are its to offer
(robbery.js reads `current()`); everything else to do indoors is offered on its prompt
line (`crimes.offer`), and break-ins and money taken indoors go to `crimes.report`
(burglary, robbery, bank job). Without it the buildings show their own prompts and tell
the police directly.

**The steps a building takes** (`interiors.perf.steps`: per kind of step, how many, the
longest, how many over 4 ms; `node web/test/bsteps.mjs` prints them): on this machine,
with a load average of 25 on four cores, single steps of plan, storey and shell are
mostly 0.1 to 3 ms with a few between 4 and 15 ms, which on a loaded machine can as well
be the machine as the step. The work of a step is bounded: one storey's plan is cut at
every forty or so things, one storey's structure or one part's outer walls per step.

**Measured** (`node web/test/bperf.mjs low|high street|shop|tower|collapse`, the lite
build, software rendering, renderer.info and the JS heap after a forced collection; the
street is the camera at eye height where the game starts, traffic included, so a few
draw calls come and go with the cars; measured on the island before the three counties
and the people pack were merged in, not again since):

| View | Draw calls | Triangles | Geometries | JS heap |
| --- | --- | --- | --- | --- |
| Street, Low, without the buildings piece (web-full) | 151 | 510k | 231 | 217 MB |
| Street, Low, with it (2 buildings open) | 163 | 536k | 230 | 195 MB |
| Street, High, without | 256 | 892k | 277 | 233 MB |
| Street, High, with it (4 open) | 248 | 910k | 279 | 195 MB |
| Inside a shop, Low / High | 119 / 227 | 465k / 837k | 263 / 330 | 205 / 218 MB |
| Floor 12 of a 17-storey tower, Low | 202 | 529k | 284 | 197 MB |
| A 4-storey building before it is brought down, Low | 147 | 471k | 300 | 200 MB |
| During the collapse (139 lumps in the air), Low | 165 | 488k | 319 | 205 MB |
| After it (a ruin), Low | 164 | 489k | 321 | 226 MB |

Shader programs compiled during play by the buildings: 0 (`bprograms.mjs`: a shop at
night, a dealer, the gun store, a window, a wall, a fire, a grenade); 69 programs at the
start (65 before the warm-up group, which compiles four more up front). Lights added to
the scene: none. The work of one step, timed as the best of five runs so that the
machine's own stalls drop out: one storey's structure 0.1 to 0.4 ms, one part's outer
walls 0.3 ms (a 33 x 33 m tower of 15 storeys, furnished storeys included). Single frames
of the buildings' update of 100 ms and more were seen in some runs and not in others on
this machine (load average 25 on four cores); the best-of-five times say the steps are
not the cause, but it was not proved on a quiet machine. Not measured: a real laptop's
frame rate (there is none here).

**Tests.** `node web/test/buildings.mjs [parts]` (walk, doors, portal, memory, dealer,
gun, window, car, collapse, misc; `NH_SHOTS=1` for pictures at 960 x 540 without the
HUD), also run by the smoke test after the crime checks; `bperf.mjs` (above);
`bprograms.mjs` (programs compiled in play: exit code 1 if any); `bsteps.mjs` (the steps
by kind for ten buildings, a dealer and a collapse); `buildings_look.mjs` (the look of the walls and roofs, above).

### The buildings' walls, roofs and skyline: detail by quality (`world/pbr/facade.js`, `test/buildings_look.mjs`)

The owner's report was "the buildings aren't detailed". The audit (the pictures of `buildings_look.mjs`,
`web/test/shots/base_low_*.jpg` before and `after_*` after) found the facade shader already rich in the full
build (windows set back with a reveal, sill and lintel, a room behind every pane, shop fronts, coping), and
four causes of the flat look: a building's walls were all the style's one colour (a single brightness figure
varied: 19 distinct looks in a 300 m disc of Downtown); glass was drawn too dark to catch the sky (its albedo,
which is what a metal's reflection is tinted with, was 0.35 of the tint); the details that make a wall read
as a building (a plinth, string courses, an entrance, air-conditioning units, downpipes, balconies, fire
escapes) were not there, and sheds, towers' roofs and the far skyline were plain; and the lowest quality
level drew the biggest textures (below). All of it is worked out per pixel from the building's own numbers
(`seed`, `style`, `flags`, size): no new texture, no new draw call, no new shader program.

| What | Where | Level |
| --- | --- | --- |
| Wall colour by building (warm, cool, dark, as the style has it), dark corners, a stone plinth | `facade.js` | Very low and up |
| Frame colour by building (white, dark, brown, cream), glazing by building (as before, one pane, three lights, a grid), a string course at every floor, an air-conditioning unit under one window in four, a downpipe with brackets, glass towers in blue, green, grey or bronze glass with fewer blinds | `facade.js` | Low and up |
| An entrance door (leaf with panels and a handle, transom, step, canopy and its shadow) on the face a street is nearest, in the bay nearest the middle, on every building that has no shop front or house door of its own: the same place the interior cuts its real door (`layout.js frontFace`, used by `registry.js placeDoors`) | `facade.js`, `aBox.z` bits 2 and up | Low and up |
| Shop fronts: the shop's name as lettering on the fascia, a shadow under it, glass that mirrors the sky; awnings as real slabs over the pavement in the bays where the shader paints one (`lots.js awnings`, one box each, the same hash as the shader) | `facade.js`, `lots.js` | Low and up (the slabs are built at every level) |
| Roofs painted: felt seams, skylights, air-conditioning units on pads, vents, a hatch, one thing to a 7 m square | `facade.js` roof | Low and up |
| Balconies under some windows of flats, fire escapes on the side walls of brick flats | `facade.js` | Medium and High |
| Barns painted red (the planks' grain, not the pale patches of the photograph) | `facade.js` | Very low and up |
| Real roof props, built at every level and drawn in the plain field: a fan cowl on an air-conditioning unit, a vent stack on 55 % of flat roofs, a door on the stair house, a ridge vent and two ventilators on sheds, a chimney on a third more houses | `lots.js`, `lots_county.js` | all |
| The far skyline (the towers beyond the draw distance) has a grid of window panes, a third of them lit at night, and each tower its own brightness | `pbr/far.js`, `farring.js` | Low and up (Very low draws no skyline) |

`uDetail` (0 to 3) is a uniform of the facade material: `qualityOf` gives 1 to Very low, 2 to Low and 3 above, `game.applySettings`
sets `quality.detail` to 0 when the frame floor has taken its `veg` step (the fifth: "fewer trees, grass, street
furniture and plainer building walls"), `city.setQuality` writes it, and the shader branches on it (a uniform branch:
the same program serves every level, nothing is compiled when it changes; `test/floorgame.mjs` checks it).
Nothing the floor does changes the real props, which are static geometry already in the plain field.

**A bug found on the way: Very low drew Medium's and High's textures and more.** `textureTier(settings)` had no entry
for `verylow` and fell through to tier 2 (1024 and 512 pixel maps with normal and roughness maps): 214 MB of
textures against Low's 37 MB (`buildings_look.mjs` prints `textureMB`). It is now Low's tier 0, whose brick and road
set is 512 pixels (it was 256; +3 MB). (Needs Discussion: on the owner's machine if Very low is what runs, the walls
get softer and the picture cheaper in memory and bandwidth; it was not measured on a graphics chip.)

**Measured** (full build, software rendering, 800 x 450; `node web/test/buildings_look.mjs`): see the table in
`REPORT-sbs-r4-buildings.md` for the before and after of draw calls, triangles, texture memory, programs and script time.

**Tests.** `node web/test/buildings_look.mjs [--q verylow,low,medium,high] [--groups districts,distance,types,time,tower,state,numbers]
[--html ...] [--prefix look]` takes the pictures (street level in thirteen kinds of place, one block from 5, 30, 100,
300 and 1000 m, a shop front, house, warehouse, petrol station, barn, church, a tower from its foot and whole, noon, dusk, night,
rain, the skyline at night, a wrecked building, an entered building) into `web/test/shots/`, and prints, per place: the
distinct facade looks in a 300 m disc (before and after), windows per facade, texture memory, draw calls, triangles, what the wall
detail costs (the same view at `uDetail` 0 to 3) and the buildings' build time; the `gen` group (node only) prints, for nine places, the share of
buildings with a roof prop and with a roof feature (gable included) and the distinct looks, for this checkout or another (`NH_SRC=<its web/src>`).
It needs the full build; look at every picture.

### Street props and nature made in Blender (`world/worldmodels.js`, `world/impostor.js`, `web/tools/blender/world/`)

The street furniture the land had as boxes, and the trees, are models made in Blender from
scripts (original designs; the scripts are the source, the exported files are committed):

| File | Made by | What is in it |
| --- | --- | --- |
| `web/models/world/street.glb` | `web/tools/blender/world/street.py` | street lamp (a cast base, a tapered pole, a swept arm with a brace, a shallow head with the lit glass under it), park lamp (a lantern with corner posts and a hat), traffic light (a mast arm with a tie-rod and a street-name blade, housings with three lenses under visors, a backplate with its border, the head on the post, a push-button box), bus shelter (sloping roof with a fascia and a light strip, glass back and side wing in frames, a lit poster in a frame, a slatted bench) and the same shelter without its glass (game/glass.js shows it when the glass has gone), phone box, bollard, cone, road barrier (striped boards on A-frame legs), post box, hydrant, bin, bench, billboard (I-section posts, a framed board with stiffeners, a catwalk with its rail, three lamps), windsock, runway edge light |
| `web/models/world/trees.glb` | `web/tools/blender/world/trees.py` | a trunk with its limbs for each kind of tree (broadleaf: a flared foot, buttress roots, three or four limbs with side branches; pine: a tapering stem with whorls of branches; cypress: limbs inside the column; palm: a ringed stem and the crown shaft; cactus: a ribbed column with two arms), and where the leaves grow on each (`clusters` in the node's extras) |

`sh web/tools/blender/world/build.sh` makes both again (Blender's `bpy` module from PyPI,
`uv venv -p 3.11 /tmp/bpyenv && /tmp/bpyenv/bin/python -m pip install bpy`; then
`web/tools/blender/world/pack.mjs` stores positions as 16-bit numbers, normals and colours as
8-bit, no textures). Every model is made twice: `<name>_l0`, the detailed level (Medium and
up) and `<name>_l1`, a lighter one (Low and Very low, and at Medium and High also for the
street lamps and billboards, which are drawn 300 to 600 m out: a city street has 150 lamps in
view; `setWorldLod` in `world/worldmodels.js` picks it from the quality the land is built at;
a change of quality takes effect at the restart the settings already ask for).

Triangles per model (one copy; trees: trunk + leaf cards, and the far version):

| Model | Before (boxes) | Detailed level (Medium+) | Light level (Low, Very low) |
| --- | --- | --- | --- |
| LAMP | 84 | 386 | 130 |
| TLIGHT | 88 | 798 | 242 |
| BUSSTOP | 84 | 600 | 212 |
| PHONE | 36 | 536 | 228 |
| BOLLARD | 36 | 110 | 66 |
| CONE | 32 | 128 | 68 |
| BARRIER | 48 | 236 | 132 |
| MAILBOX | 84 | 160 | 100 |
| HYDRANT | 262 | 398 | 286 |
| BIN | 96 | 330 | 174 |
| BENCH | 108 | 388 | 144 |
| BILLBOARD | 48 | 664 | 288 |
| WINDSOCK | 32 | 440 | 206 |
| RLIGHT | 56 | 108 | 66 |
| PARK LAMP | 200 | 328 | 186 |
| broadleaf (trunk + leaves) | 80 + 156 (far 32) | 240 + 184 | 96 + 156 (far 6) |
| pine | 32 + 144 (far 24) | 150 + 180 | 66 + 144 (far 6) |
| palm | 224 + 44 (far 108) | 240 + 44 | 60 + 44 (far 6) |
| cypress | 32 + 88 (far 32) | 132 + 104 | 72 + 88 (far 6) |
| cactus | 278 + 0 (far 278) | 400 + 0 | 258 + 0 (far 278) |

**Same cost, more shape.** A model's materials carry five numbers (colour, roughness,
metalness, glow, paint mask) and its vertices the ambient occlusion baked in Blender (rays cast
against the model and the ground: the foot of a post, the underside of a roof, the inside of a
visor come out darker). `world/worldmodels.js` turns them into the per-vertex colour and
material hints the box shapes had (`core/geom.js`), so every model draws with the one prop
material, the same shader program and the same one instanced draw call per kind of thing as
before; sizes and the places other code uses (the lamp's head for the glow, the traffic lights'
lenses for the bulbs, the shelter's glass for game/glass.js, the billboard's face for its
poster) are those of the boxes they replace, and so are the colliders and how they break.
The lit glass of lamps, the poster and the runway lights glow at night through the material's
glow hint (nothing is compiled for it).

**Trees.** The near trees are the Blender trunk and limbs (the bark texture of the full build
is laid on them as before) and the leaf cards, now in clumps at the ends of the limbs instead
of on one ball, the lower and inner clumps a little darker (`treeCrownNear` in
`world/props.js`; 100 cards for a broadleaf, 90 for a pine at the detailed level, 78 and 72 at
Low, as many as before). The far trees (`world/impostor.js`) are pictures of the near ones:
at start-up each kind with a crown is drawn once into a small atlas (two views from the side,
one from above; 64 px a view at Low and Very low, 128 above), read back into an ordinary
texture (a lost graphics context cannot empty it) and shown on three crossed cards: 6
triangles a tree instead of 24 to 108, with the same leaves, colours and outline as the tree
the camera comes up to, swaying with the same wind. One material for all four kinds (one
shader program, compiled behind the loading screen with the rest).

**Fences by type** (`pbrPlainMaterial` in `world/pbr/misc.js`, full build): the thin boxes
the land uses as fences are drawn by kind, from their colour: chain-link (a diamond mesh with
the holes cut out, finer than a pixel it thins out evenly, posts every 3 m, top and bottom
rails), wire on posts (three wires), ranch rails (three rails on posts), pickets (boards with
gaps and pointed tops) and close boards (boards with their joints and a capping rail). Same
geometry, same draw call, same program; the colliders stay the boxes'.

**Airfields.** Runway edge lights have a fitting under their glow (old island strip and
Meridian International), and windsocks stand by the runways and on the grass airstrips (the
old orange box is gone). Nothing natural is placed on the airfields (`KEEP_CLEAR`).

**Measured** (full build, software rendering; draw calls and triangles of the whole frame;
before = the commit this work started from):

| Quality | View | Draw calls before / after | Triangles before / after |
| --- | --- | --- | --- |
| verylow | street / chase / high | 112 / 111, 121 / 118, 70 / 69 | 222k / 223k, 271k / 256k, 187k / 181k |
| low | street / chase / high | 153 / 155, 158 / 157, 99 / 100 | 305k / 301k, 372k / 363k, 268k / 262k |
| medium | street / chase / high | 157 / 162, 166 / 169, 101 / 102 | 352k / 361k, 434k / 416k, 297k / 290k |
| high | street / chase / high | 202 / 201, 199 / 202, 137 / 138 | 466k / 449k, 500k / 510k, 361k / 358k |
| ultra | street / chase / high | 234 / 233, 229 / 230, 163 / 165 | 509k / 542k, 610k / 670k, 408k / 445k |

(`node web/test/budget.mjs --html web/dist/SBS-SandboxSimulator.html`, 480 x 270; draw calls
move by a few between runs with the people, cars and animals about.) Fewer or as many
triangles at Very low, Low, Medium and High as before (the far trees' cards and the far traffic
lights save more than the models add), 6 to 10 % more at Ultra. No draw call and one shader program more (the far trees' cards,
compiled at start-up). The single HTML file grows by 0.57 MB (46.80 to 47.37 MB: the two model files, 423 KB
before base64, and the code). The far trees' atlas is 0.7 MB of texture memory at Low and Very low, 2.8 MB above.

**Traffic lights** are drawn with their model out to 70 m (Low), 90 m (Medium), 120 m (High) or
160 m (Ultra); further off, out to where the plain boxes go, each post stands as five of the
plain boxes (post, arm, the head over the road and its backplate, the head on the post: 60
triangles, in the plain boxes' draw call), each a little smaller than the model's part so that
it stays hidden inside it near the camera. Before, the box shapes (88 triangles) were drawn out
to 500 m: a city street had 300 of them in view.

**Checked by** `node web/test/streetlook.mjs [--html <build>] [--quality low|high]
[--places city,suburb,village,farm,forest,beach,park,airfield] [--dist 5,30,100]
[--hours day,night] [--tag before|after]`: pictures of each place from 5, 30 and 100 m by day and
night (`web/test/shots/street_<tag>_<level>_<place>_<dist>_<hour>.jpg`), and per view the draw
calls, triangles, shader programs, street props and tree instances drawn; the programs must
not grow during the run. Look at the pictures.

**Not verified**: frame times on a real graphics chip (only counts are measured here); how the
cards' alpha looks with a real GPU's multisampling.

### The building kit: real sills, cornices, balconies and rooftop plant near the player (`world/kit/`, `web/tools/blender/buildings/`)

The facade shader paints every window, door and awning; seen up close and at a slant a painted wall is still flat. The kit
adds real geometry where the shader paints those features, near the player only (the shader keeps doing the far look).

| What | Where it goes (the rule) |
| --- | --- |
| Stone sill under every window, a hood over it on brick fronts | the shader's window grid (bays, storeys, sill height, half width per style; `rules.js` uses the same numbers and the same integer hash, `interiors/layout.js hh1`), lower storeys only (up to 26 m) |
| Wall air-conditioning unit; balcony (iron rail, glass on modern blocks, rendered on Art Deco, hotels and stucco) | under the windows where the shader's hash puts its AC unit or balcony |
| Fire escape (a landing and a flight a storey, a drop ladder) | the side wall of brick flats where the shader paints its landings |
| Bay windows | on the front of some houses (ground floor) and brown-brick flats |
| Entrance canopy and a wall lamp | over the door the shader paints and the interior cuts (`frontFace`) |
| Shop fronts: the sign board's moulded cap and ledge (the painted shop name shows between), pilasters, stall risers, blade signs | every shop bay (`flags & 1`) |
| Moulded cornice (old styles) or parapet with coping (flat modern styles), mitred at the corners | the roof line; where the generator built a plain cornice (`lots.js cornice`) it stands in for it |
| Rooftop AC units with fans, stair houses with a door and lamp, turbine vents, water tanks on steel stands | in place of the plain boxes `lots.js roofStuff` builds (recorded with them, no random number drawn) |
| Awnings with a valance and arms | in place of the awning slabs |
| Petrol station canopy (brand colour band, lit soffit), pumps, the shop's glass front | `lots_county.js petrol` |
| Church belfry and spire, barn ridge ventilator and barn doors, civic portico (hospitals, police and fire stations), hangar door gantry, terminal sun fins, stadium roof girders, the pier's balustrade | their generators |
| Garden pools' water | in the kit's mesh at every quality, as far out as the old pools field drew them (that field is gone when the kit is there) |
| The clock tower's top (balustrade, lantern of arches with a bell, copper roof, finial) and Meridian Tower's crown of fins | in the kit's mesh at every distance, in place of the old cone roof (`prepareLandmarks`) |
| Masts with cross arms, a dish and guy wires | in place of the plain poles on tall roofs |

**How it is drawn.** One mesh for the whole kit (`kit.js`): each building's pieces are copied, already placed, into a range
of one shared buffer (as the roads share theirs), so the kit is one draw call however many pieces there are. It uses the
street props' own material and program (`core/geom.js hintedMaterial`, an instanced mesh of one): no shader program is
added. Buildings are filled nearest first within a triangle budget; close by the detailed models (level 0, the lower 12 m
of a building), further out the simple ones (level 1), furthest the simple ones without the small pieces (sills, heads,
AC units, vents, signs). Work a frame: at most 1 ms working out placements and 1.2 ms copying. The boxes a piece stands
in for are left out of their own fields while it is there (`NearField.drop`). It casts no shadow (no extra shadow draw
call; the pieces have their occlusion baked in). (Needs Discussion: shadows of balconies and cornices at Medium and up.)
The clock tower's top and Meridian Tower's crown are kit pieces drawn at every distance and quality; while nothing else of
the kit is near, the mesh's bounds are those two, so it is not drawn when they are out of view.

| Quality | detailed to | drawn to | triangle budget |
| --- | --- | --- | --- |
| Very low | off | off | 0 (pools and the two landmark tops only) |
| Low | 24 m | 75 m | 28,000 |
| Medium | 32 m | 115 m | 60,000 |
| High | 48 m | 165 m | 100,000 |
| Ultra | 70 m | 230 m | 160,000 |

The frame floor takes the kit away with the walls' detail (its `veg` step sets `quality.detail` to 0: `city.setQuality`
turns the kit off, the plain boxes come back). Damage: a building that loses storeys keeps the pieces of what still stands,
a ruin has none (`game/buildings.js` gives the kit the destruction's state). The lite build carries the kit too (its painted
facade has other windows: there only the pieces not tied to windows are placed).

**The models** are made by `web/tools/blender/buildings/make_kit.py` (Blender's Python module, bpy 5.0, headless; every
piece built from boxes, profiles and cylinders in the script, original designs) with the ambient occlusion baked into the
vertex colours (rays against the piece and the wall it hangs on), then `pack_kit.mjs` makes the file small (16-bit
positions, 8-bit normals and colours, `KHR_mesh_quantization`). `web/models/buildings/kit.glb` is committed; `build.mjs`
embeds it (`buildingKit()`, the block `nh-bkit`, `--no-bkit` leaves it out) and `world/kit/pieces.js` reads it at start-up.
`preview_kit.py` renders a contact sheet of the pieces. Names and order: `world/kit/names.js` (new pieces go at the end).

**Measured** (full build, software rendering, 640 x 360, `buildings_look.mjs`; before: the build this round started from).
Low: triangles in view +1 % to +15 % (the kit's 28,000 at most), draw calls within the traffic's run-to-run spread (a downtown
street 197 -> 193, the old quarter 177 -> 173, the clock tower 87 -> 78), texture memory 40.2 MB both, GPU geometries 1,648 ->
1,604. High: triangles -10 % to +25 %, draw calls equal or lower in most views. `budget.mjs` (lite): mean draw calls equal or
lower at every quality within the same spread. The kit is one draw call; the landmarks drawn with fewer calls at the same time
(`landmarks.js mergePlaced`: the hillside sign's 12 letters and 24 posts, the smokestacks and their caps, the clock's faces and
hands, the big wheel's rims and hub, the turning sign's faces, the coaster's rails and cars) give back 2 to 34 calls where they
are in view. File: +0.57 MB (`kit.glb`, 397 KB). Programs: unchanged, none compiled in play. The kit's buffer: sized for the
quality's budget (about 3.2 MB at Low), made bigger only when a higher quality is chosen.

**The second file, `kit2.glb`** (`make_kit2.py`, the same library, materials and packing; 36 more pieces, their names after
the first file's in `names.js`; `build.mjs buildingKit()` embeds it as the block `nh-bkit2`, `pieces.js` reads both; 507 KB,
about 9,900 triangles at both levels). Original designs from boxes, profiles and cylinders, the occlusion baked in. No random
number is drawn for any of them (the lots keep their layout): rules use the building's seed or the bay's hash as the facade
shader does, generators the lot's or the box's own position. A piece the build has no model for leaves its boxes standing
(`kit.js hideFor`). Contact sheet: `web/test/shots/r10-models/kit2_sheet.png`.

| Pieces (triangles L0 / L1) | Where they go (the rule) |
| --- | --- |
| `decoEyebrow` 42/18 (eyebrow ledge), `decoFin` 56/16 (fin), `decoPorthole` 92/54 | Art Deco fronts (`rules.js`, by the seed): eyebrows over the windows on about two in three; a pair of fins flanking the door's bay or portholes in the middle pier |
| `decoCrown` 198/36 (stepped crown), `decoTowerTop` 492/56 (corner tower top), `decoStripe` 30/18 (racing stripes) | Art Deco roof line (also in the lite build): a crown over the middle of a wide front, else a tower top on a front corner of taller ones; stripes in an accent colour under the parapet on about half |
| `balconyCurved` 98/18, `balconyBox` 92/34 (glass box), `balconyIron` 176/70 (wrought iron on corbels), `balconyJuliet` 94/46 | where the shader puts a balcony, by the seed: rounded fronts on Art Deco and some hotels, glass boxes on half the modern blocks, iron or Juliet rails on stucco, iron on some red-brick flats |
| `awningStriped` 114/32 (scalloped valance), `awningBox` 74/8 | the awnings (`lots.js awnings`), by the bay's hash: plain, striped or box |
| `shutterBox` 92/40, `canopyRods` 66/32, `neonFrame` 158/24, `signFrame` 140/44 (gooseneck lamps) | shop bays, one of them by the bay's hash (neighbours differ); the canopy only where no awning hangs; neon in five colours |
| `porteCochere` 176/36, `canopyDeco` 278/22 | over the door: a porte-cochere on columns before some wide hotels, the rounded canopy on Art Deco fronts |
| `roofHvac` 272/52, `chiller` 230/86, `elevatorOverrun` 232/30 | in place of the rooftop boxes (`lots.js roofStuff`): a packaged unit or a chiller for some AC boxes, a lift overrun for the stair house on most tall roofs |
| `solarArray` 552/120, `dishCluster` 222/110, `roofBillboard` 318/110 | flat roofs by the roof's own numbers (no box stands for them far away): solar on some wide low roofs, dishes on a corner, a billboard on the back edge of a few wide low ones |
| `stiltFrame` 200/72, `stiltDeck` 450/114, `stiltStair` 222/110, `tinRoof` 342/14 | the Keys' stilt houses (`districts/keys.js stiltHouse`, the flats houses too): braced pilings, a railed deck, a stair, in place of the posts, slabs and gable; the tin roof also on conch houses and roadside shacks |
| `dockDeck` 284/36 (a 3 m section), `dockEnd` 262/54, `boatLift` 388/172 | every Keys dock (`keys.js dock`: piers, tiki bars, charters): planked sections with pilings and cleats, a head with bumper piles, ladder and life ring; a boat lift beside half the docks 10 m or longer |
| `shackWalls` 378/62, `tinRoof` | the Everglades' stilt shacks and the drug lab's shack (`everglades/content.js`): lapped planks, a ledged door, shutters; rusted tin roofs there and on the tour dock's cafe, the fish camp and the trading post |
| `floatDock` 302/74, `dockRail` 74/42, `fuelPump` 162/50, `woodSignFrame` 124/44 | the airboat tour dock (a float at each rental berth, a rail along the T, a pump, the roadside sign's frame), the fish camp (rail, float, pump), the trading post's pump, rails round the stilt shacks' decks |

**Tests.** `districts.mjs` (node) reads the model files (kit.glb and kit2.glb) and checks every piece, and checks the generators' records and the
rules' placements in seventeen chunks (finite, near their building; the Art Deco beach, a hotel strip, the Keys, the Everglades' places; every kit2 piece placed somewhere); `floorgame.mjs` checks the kit follows the floor's ladder;
`buildings_look.mjs` (default groups now include `landmarks` and `special`) prints the kit's numbers per view (`kit`: buildings, pieces, triangles) and has two new groups,
`landmarks` (Meridian Tower, the clock tower, the terminal, the stadium, the pier from 30 and 300 m, day and night) and
`special` (petrol station, barn, church, hangar, hospital, police from 5 and 30 m), and a list of each view's draw calls
by mesh (`calls`).

## Building

```
node web/test/device.test.mjs               # the device classifier's table, no browser
node web/test/audio.mjs                     # renders and measures the sounds, WAVs in web/test/audio/
node web/tools/fetch_assets.mjs             # once: downloads and converts the CC0 assets into web/assets/
node web/build.mjs                          # writes web/dist/SBS-SandboxSimulator.html (about 26 MB, assets inside)
node web/build.mjs --lite                   # writes web/dist/SBS-SandboxSimulator-lite.html (2.5 MB, no assets)
node web/build.mjs --size small             # SBS-SandboxSimulator-small.html: the same assets stored smaller (also: large)
node web/test/smoke.mjs                     # Chromium test, screenshots in web/test/shots/
node web/test/buildings.mjs                 # only the buildings checks, on the lite build (shots/buildings/)
node web/test/bperf.mjs low street          # draw calls, triangles, heap: street, shop, tower, collapse (one a run)
node web/test/bprograms.mjs low             # shader programs the buildings compile during play (none)
node web/test/buildings_look.mjs --q low    # the look of the walls, roofs and skyline per quality (full build): pictures, facade looks, roof props, cost; --groups gen for the generator's numbers in node
python web/tools/blender/buildings/make_kit.py && node web/tools/blender/buildings/pack_kit.mjs   # the building kit's models (Blender's bpy module), then made small: web/models/buildings/kit.glb
python web/tools/blender/buildings/make_kit2.py && node web/tools/blender/buildings/pack_kit.mjs web/models/buildings/kit2.glb   # its second file: Art Deco, shop fronts, rooftop plant, the Keys, the Everglades
node web/test/weather.test.mjs              # the weather simulation over many game days, no browser
node web/test/weather.mjs                   # weather and disasters in Chromium (the smoke test runs the same checks); --gallery for pictures, --perf and --hitch for numbers
NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/smoke.mjs    # the same test on the lite build
node web/test/uishots.mjs 1920 1080         # pictures of every screen and of the HUD, in web/test/shots/wip_ui/
node web/test/uiperf.mjs                    # script time of the HUD per frame and of gunfire per shot
node web/test/shots.mjs --prefix after      # fixed cameras in every district, by day, at night, in rain
node web/test/counties.mjs --quality low    # the three counties: load time, heap, draw calls per view; --drive tour, --dd 300,1000,6000
node web/test/miami.mjs --quality low       # the Miami quarter: checks in node.js, the GPS drive Brickell -> Ocean Drive, pictures; --node 1 for the checks alone
node web/tools/miami/convert.mjs            # the Miami map data again from the cached OpenStreetMap tiles (fetch_osm.mjs fetches them)
node web/tools/city/fetch.mjs --city newyork        # (round 21) another city's OpenStreetMap data into a local cache (not committed); --dem for the ground heights
node web/tools/city/convert.mjs --city newyork      # that city's map data (web/models/cities/<id>.bin.gz); docs/ADDING-A-CITY.md is the whole contract
node web/test/cities.test.mjs                       # the plan of every ready city, in node.js
NH_CITY=newyork node web/test/city_boot.mjs         # a city boots; also city_tour (a 3 km drive), city_places, city_travel (flights), city_shots (pictures)
node web/test/animals.mjs                   # the animals on the lite build: where they are, how they behave, what they cost; --shots 1 for pictures
xvfb-run -a node web/test/smoke.mjs firefox # Firefox (needs a display for WebGL), shots/firefox/
```

Every build is also written as a copy under the name it had before the game was renamed
(`NeonHarbor.html`, `NeonHarbor-lite.html`, ...), until every script that opens one has
moved over. Names inside the code that other modules use were not renamed: `window.__NH`
(the game), the `__NH_*` globals, the `NH_HTML` and `NH_SHOTS` environment variables of
the tests, the ids and classes of the page.

The built files are not in git any more (`web/dist/` is ignored: the full build is far
too large for it), and neither are the downloaded assets (`web/assets/` except
`MANIFEST.json`). Without the assets `node web/build.mjs` still works: it warns and
writes a build without them, so the tests can run either way.

### Assets

`web/tools/fetch_assets.mjs` (node 18+, python3 with Pillow; no npm packages) reads the
list in `web/tools/assets.config.mjs`, downloads from Poly Haven and ambientCG with a
generic user agent, checks every download against the SHA-256 recorded in
`web/assets/MANIFEST.json` (and Poly Haven's MD5), and converts:

- texture sets to three WebP images each: colour, normal map, and occlusion + roughness
  in one image; in the standard size 2048 px colour for the three surfaces seen most
  and closest (asphalt, pavement, the main brick), 1024 px for most, 512 px for minor
  ones;
- models to one `.glb` each (mesh simplified to three levels of detail with
  meshoptimizer, `web/vendor/tools/`, MIT; positions and normals quantized; colour,
  normal and occlusion-roughness-metalness textures as WebP inside; foliage keeps a
  share of its leaf cards instead of having them welded, with the transparency from
  Poly Haven's separate alpha maps);
- cut-out sheets (leaves, grass blades, manhole, road damage, tags) to WebP with
  transparency; a Poly Haven sky to a small panorama.

**Sizes.** `web/tools/assets.config.mjs` has four profiles made from the same
downloads: `small` (hero sets at 1024 px, most at 512, props with half-size textures
and fewer triangles), `standard` (the default until round 10), `full` (the default since,
below) and `large` (six sets at 2048 px, none below 1024). They come to about 9 MB, 26 MB and 37 MB of HTML.
`node web/build.mjs --size <name>` builds any of them (it converts the
profile first if that has not been done: `node web/tools/fetch_assets.mjs --profile
<name>`). Nothing is ever padded: a build is exactly its code plus the listed assets.

`web/build.mjs` puts every file into the page as its own
`<script type="application/octet-stream">` block of base64, which the browser never
runs. The game decodes a block to a Blob the first time it is needed and removes it
from the page; the loading bar shows the file being read, then the textures and props
being unpacked, then the island being built. three.js's GLTFLoader is bundled
(`web/vendor/addons/`, MIT); nothing is fetched at run time.

**The full build (round 10).** `node web/build.mjs` now builds the profile `full`: every
asset of `standard` plus the ones marked `x: 1` in `web/tools/assets.config.mjs` (38 more
texture sets: worn and broken asphalt, older slabs, kerbs, brick pavers, hexagonal paving,
Miami's rough stucco, painted render, yellow and weathered plaster, block, whitewashed and
factory brick, coral stone, weathered siding, rusty corrugated iron, metal plate, barrel
tiles, profiled metal and slate roofs, marina decking, dark planks, wet and coastal sand,
mud, the swamp's mud and leaf floor, leafy grass, forest floor, coral ground and gravel,
coastal and dark rock, terrazzo, polished concrete, large tiles, old boards, mosaic, square
wall tiles; 36 more props; one picture of detail masks). The colour of every texture set
is stored as KTX2 (Basis Universal ETC1S with all mip levels, `web/tools/ktx2enc.mjs`) and
transcoded by the embedded Basis transcoder to what the graphics chip samples (BC7, ASTC,
BC1, ETC2): a quarter of the memory of the plain RGBA it was before, or less. Normal maps
and occlusion + roughness stay WebP (smaller to carry than KTX2) and are packed to BC5 in
the page (`web/src/assets/bc5.js`, all mip levels), half the memory of RG8. So the build
is larger but the graphics card holds less than before. The materials take the new sets by
rule (`web/src/world/pbr/terrain.js`, `roadmat.js`, `facade.js`, `misc.js`,
`interiors/material.js`; a build without them keeps its old choice), the new props are
placed by `web/src/world/pbr/dressing_extra.js` and read after the game has started, one
a frame (`web/src/world/pbr/stream.js`; one texture a frame to the card), and
`interiors/props.js` draws sofas, armchairs, coffee tables, bookshelves, shelves, tills,
stools and plants with the photographed models once they are in. `--size standard` is the
earlier build (all WebP, no extras). `node web/test/assets100.mjs` compares the two.

**Texture tiers.** `textureTier(settings)` in `web/src/assets/textures.js` returns 0 to 3
and decides how much is loaded: 0 loads colour maps at 256 px and no normal, roughness
or occlusion maps (weak devices); 1 loads 512 px colour and 256 px maps; 2 loads the
most-seen surfaces at 1024 px, the rest at 512; 3 loads everything as stored. Images are
shrunk while they are decoded, so a weak device never holds the large versions. The
tier follows the quality preset (low, medium, high, ultra) unless `settings.textureTier`
is set to 0..3, which is the hook for automatic device detection.

**Cost.** Measured with `web/test/shots.mjs` on the build machine (headless Chromium,
software rendering with SwiftShader, 960 x 540, the Downtown street view; in brackets
the game before this change, 1.3 MB with painted textures). Triangles include the
shadow pass. Frame rates cannot be measured here (about two seconds a frame in
software) and have not been measured on real graphics hardware.

| Quality (texture tier) | Draw calls | Triangles | Texture memory | To the title screen | JS heap |
| --- | --- | --- | --- | --- | --- |
| low (0) | 139 (99) | 0.58 M (0.56 M) | 49 MB (12 MB) | 15 to 17 s (10 s) | 170 to 215 MB (125 MB) |
| medium (1) | 244 (115) | 1.40 M (0.83 M) | 155 MB (28 MB) | 27 to 29 s (14 s) | 228 to 242 MB (169 MB) |
| high (2) | 273 (133) | 1.92 M (1.16 M) | 228 MB (28 MB) | 34 to 43 s (13 to 17 s) | 242 to 307 MB (169 MB) |
| ultra (3) | 307 (156) | 2.43 M (1.63 M) | 610 MB (28 MB) | 42 to 43 s (24 s) | about 500 MB (159 MB) |

Every embedded asset, with what it costs in the page (the full hashes of the downloads
and of the embedded files are in `web/assets/MANIFEST.json`):

<!-- assets:begin -->
| Asset | Used as | Source | Licence | KB in the page | SHA-256 of the embedded files (first 12 digits) |
| --- | --- | --- | --- | --- | --- |
| Asphalt Track | texture set (asphalt) | https://polyhaven.com/a/asphalt_track | CC0 1.0 | 6229 | d626daf2cde6 8cd618de23f4 b748151da251 |
| Asphalt 02 | texture set (asphaltOld) | https://polyhaven.com/a/asphalt_02 | CC0 1.0 | 2073 | 6d4ea128da0d e34a65e523c1 e6900cc1924e |
| Concrete Pavement | texture set (pavement) | https://polyhaven.com/a/concrete_pavement | CC0 1.0 | 6966 | f2b6e4525101 f170d9664c14 32aadd774664 |
| Cobblestone Floor 08 | texture set (cobble) | https://polyhaven.com/a/cobblestone_floor_08 | CC0 1.0 | 1875 | d6265be7df7e 20fd01b47e46 cd5b394451a4 |
| Square Concrete Pavers | texture set (pavers) | https://polyhaven.com/a/square_concrete_pavers | CC0 1.0 | 440 | 6aee9aead57a 2ea8c7d7f281 bfb4f761385d |
| Herringbone Pavement | texture set (paving) | https://polyhaven.com/a/herringbone_pavement | CC0 1.0 | 307 | cb6c53afa10a b7b520e8ee61 6c0422586fbe |
| Rectangular Paving | texture set (plazaStone) | https://polyhaven.com/a/rectangular_paving | CC0 1.0 | 258 | f9b3188048a8 e95a22d82766 108e571bdf21 |
| Concrete Floor Worn 001 | texture set (concreteFloor) | https://polyhaven.com/a/concrete_floor_worn_001 | CC0 1.0 | 219 | e7f47ab2360f 658510ad6582 2354347057e6 |
| Red Brick | texture set (brick) | https://polyhaven.com/a/red_brick | CC0 1.0 | 6219 | b779666873cc 3989b4e81cc0 dcf8ab21259a |
| Brick Wall 001 | texture set (brickOld) | https://polyhaven.com/a/brick_wall_001 | CC0 1.0 | 498 | 2d7d027554d1 5d082b8b030e 5df8d097e80c |
| Brown Brick 02 | texture set (brickBrown) | https://polyhaven.com/a/brown_brick_02 | CC0 1.0 | 448 | eee69be0c09d e16ab503aef4 2aeb3596b6aa |
| Yellow Brick | texture set (brickYellow) | https://polyhaven.com/a/yellow_brick | CC0 1.0 | 380 | 2b3ced6d2f04 155a71f9127f 2cbede4d7c45 |
| Painted Brick | texture set (brickPainted) | https://polyhaven.com/a/painted_brick | CC0 1.0 | 1641 | 40365545940e de9fedb5eac8 f879fa42feb2 |
| Plastered Wall 04 | texture set (plaster) | https://polyhaven.com/a/plastered_wall_04 | CC0 1.0 | 617 | 0ece6d94595b 01414b9406ff bc36ac84fdb3 |
| White Stucco 02 | texture set (stucco) | https://polyhaven.com/a/white_stucco_02 | CC0 1.0 | 311 | 483b1d2a8f98 5b285f98d358 72d60a7c27f0 |
| Concrete Wall 008 | texture set (concrete) | https://polyhaven.com/a/concrete_wall_008 | CC0 1.0 | 834 | 468fcbdb2f7d 2927c1924004 5547262c4c6f |
| Rectangular Facade Tiles | texture set (cladding) | https://polyhaven.com/a/rectangular_facade_tiles | CC0 1.0 | 251 | ea150011e87c f69226d64a73 f9e7515b55f2 |
| Corrugated Iron 02 | texture set (corrugated) | https://polyhaven.com/a/corrugated_iron_02 | CC0 1.0 | 267 | 5285153d3c27 75e52533b09c 9c6c6145fcb6 |
| Blue Metal Plate | texture set (metal) | https://polyhaven.com/a/blue_metal_plate | CC0 1.0 | 255 | 65f553813ba0 592eb1c85f4f 1d462f6ce70a |
| Container Side | texture set (container) | https://polyhaven.com/a/container_side | CC0 1.0 | 115 | d90ac41f4a8d 4ec2cb60c163 a7539c93ed98 |
| Rusty Metal 02 | texture set (rust) | https://polyhaven.com/a/rusty_metal_02 | CC0 1.0 | 293 | b7b6b71553a2 14894e7d640b e7d48d6870e4 |
| Weathered Brown Planks | texture set (wood) | https://polyhaven.com/a/weathered_brown_planks | CC0 1.0 | 435 | debba76b3353 dbef31bd4b6c 53bffe0e4ade |
| White Planks Clean | texture set (siding) | https://polyhaven.com/a/white_planks_clean | CC0 1.0 | 134 | 72a610837fa9 f8eef02bae2e 49ba27ed59de |
| Clay Roof Tiles 02 | texture set (rooftile) | https://polyhaven.com/a/clay_roof_tiles_02 | CC0 1.0 | 522 | 1be6b1f7b086 bc2c4937dde1 c4928d8aaf56 |
| Grey Roof Tiles | texture set (slate) | https://polyhaven.com/a/grey_roof_tiles | CC0 1.0 | 355 | c936d5f34944 28521fc58f6a 60ff9a55791e |
| Roof 09 | texture set (roofOld) | https://polyhaven.com/a/roof_09 | CC0 1.0 | 396 | 7bcc5489f33d b6cc31a33b12 adbe9e3e0041 |
| Tarred Gravel | texture set (roofing) | https://polyhaven.com/a/tarred_gravel | CC0 1.0 | 284 | 948f1f1e8915 a18e0c25a25a d4b71eadbc91 |
| Grass001 | texture set (grass) | https://ambientcg.com/a/Grass001 | CC0 1.0 | 2212 | 95d36b7fb6fe 9ae4ae9a75fe 32cbbb9efa35 |
| Sparse Grass | texture set (dryGrass) | https://polyhaven.com/a/sparse_grass | CC0 1.0 | 775 | 6bc43cd8e38a a267fd7cae9d fed6469bbe5e |
| Forest Ground 01 | texture set (forest) | https://polyhaven.com/a/forrest_ground_01 | CC0 1.0 | 816 | 3fb15134588d 3315a5a59780 80af67d2f82c |
| Forest Leaves 02 | texture set (forestLeaves) | https://polyhaven.com/a/forest_leaves_02 | CC0 1.0 | 905 | 1ab549ad9153 cf9a3f3e4254 3dbb18932fe1 |
| Sand 01 | texture set (sand) | https://polyhaven.com/a/sand_01 | CC0 1.0 | 465 | 1d935e53b970 d22e57e1724b 10ab02780c2d |
| Gravel Floor 02 | texture set (gravel) | https://polyhaven.com/a/gravel_floor_02 | CC0 1.0 | 420 | b88efd384954 7739021d1e77 a0dee0bfc406 |
| Brown Mud Dry | texture set (dirt) | https://polyhaven.com/a/brown_mud_dry | CC0 1.0 | 833 | 0491f0655840 75d444423710 d19227fdfcc3 |
| Dry Ground Rocks | texture set (desert) | https://polyhaven.com/a/dry_ground_rocks | CC0 1.0 | 386 | b53d4247ff7b 114dd66649a1 f333cac147f8 |
| Rock Face | texture set (rock) | https://polyhaven.com/a/rock_face | CC0 1.0 | 518 | ed33132b9472 a1c81895e5b0 d7636db4f9cf |
| Bark Brown 02 | texture set (bark) | https://polyhaven.com/a/bark_brown_02 | CC0 1.0 | 644 | f6a487905a5e 8705b8eb6c24 0f5f7207436c |
| Laminate Floor 02 | texture set (floorWood) | https://polyhaven.com/a/laminate_floor_02 | CC0 1.0 | 253 | 1f7f1cc7e44b 7b801f2cafcc a6c1ca2d53cc |
| Herringbone Parquet | texture set (floorParquet) | https://polyhaven.com/a/herringbone_parquet | CC0 1.0 | 263 | 4a5187e2920e 8852dda3a740 0cde3db74b0c |
| Floor Tiles 06 | texture set (floorTiles) | https://polyhaven.com/a/floor_tiles_06 | CC0 1.0 | 253 | 2cc1da5a5fce 01ee8c5467b5 937e5da52638 |
| Marble 01 | texture set (floorMarble) | https://polyhaven.com/a/marble_01 | CC0 1.0 | 228 | 8786778d85ab b2cb41d56d43 4a298c5619a0 |
| Rubber Tiles | texture set (floorRubber) | https://polyhaven.com/a/rubber_tiles | CC0 1.0 | 161 | 98e233f7894e 859d6ff0e353 e55339faccb7 |
| Dirty Carpet | texture set (carpet) | https://polyhaven.com/a/dirty_carpet | CC0 1.0 | 369 | 14b5159cd964 b54867b69438 d7776126d8c5 |
| Beige Wall 001 | texture set (wallPaint) | https://polyhaven.com/a/beige_wall_001 | CC0 1.0 | 20 | 658716f103cc 8f150084901a 38830d862c5d |
| Long White Tiles | texture set (wallTiles) | https://polyhaven.com/a/long_white_tiles | CC0 1.0 | 244 | 02c6f26a07a7 9611578b441c 9d21421cdae7 |
| Worn Asphalt | texture set (asphaltWorn) | https://polyhaven.com/a/worn_asphalt | CC0 1.0 | 388 | be2bccdccb05 945c25aa4ac7 c489e4c1b0b5 |
| Road Damaged | texture set (roadDamaged) | https://polyhaven.com/a/road_damaged | CC0 1.0 | 279 | dd65f16b21d3 a5d8120f79c4 d1807177d7f0 |
| Concrete Pavement 02 | texture set (pavementOld) | https://polyhaven.com/a/concrete_pavement_02 | CC0 1.0 | 298 | e25498c52110 36b0ba1a6b2a 6acd7820e560 |
| Rough Concrete | texture set (kerb) | https://polyhaven.com/a/rough_concrete | CC0 1.0 | 396 | c483f1a226d7 dac7edb6194e 48710ad88c38 |
| Brick Pavement 02 | texture set (brickPavers) | https://polyhaven.com/a/brick_pavement_02 | CC0 1.0 | 306 | f145e2cfdb1e bc826385fd22 5ca78ab53369 |
| Hexagonal Concrete Paving | texture set (hexPaving) | https://polyhaven.com/a/hexagonal_concrete_paving | CC0 1.0 | 281 | fc5ca8fb6428 79aa6fea0c90 de4d1482eacf |
| White Rough Plaster | texture set (stuccoRough) | https://polyhaven.com/a/white_rough_plaster | CC0 1.0 | 315 | 6f5ef96115ad a8a8faa35b1e 1a5a63a1237d |
| Painted Plaster Wall | texture set (renderPainted) | https://polyhaven.com/a/painted_plaster_wall | CC0 1.0 | 219 | 5a2bad5ecbae 421e027ce02a a40445e11ed6 |
| Yellow Plaster | texture set (plasterYellow) | https://polyhaven.com/a/yellow_plaster | CC0 1.0 | 242 | 6924e6a32cf1 e5fb2ade0ac8 c4cd2c73af9e |
| Blue Plaster Weathered | texture set (plasterWeathered) | https://polyhaven.com/a/blue_plaster_weathered | CC0 1.0 | 246 | e0a6e511513e 31b69da5ef4d 457a661a6573 |
| Worn Cracked Plaster | texture set (plasterCracked) | https://polyhaven.com/a/worn_cracked_plaster | CC0 1.0 | 282 | 4fcbd742c0fd 07a79ff18e76 0169d8e758c5 |
| Concrete Block Wall | texture set (concreteBlock) | https://polyhaven.com/a/concrete_block_wall | CC0 1.0 | 345 | de3cea1e3ade de1404cbafe2 51f51ae2959b |
| Whitewashed Brick | texture set (brickWhite) | https://polyhaven.com/a/whitewashed_brick | CC0 1.0 | 319 | 0d92fa7afe9b 85abd7e0982a 0fac0cc4079f |
| Factory Brick | texture set (brickFactory) | https://polyhaven.com/a/factory_brick | CC0 1.0 | 343 | 176d2c29e8c5 7e3b9e8f53b8 c04630dfdec0 |
| Coral Stone Wall | texture set (coralStone) | https://polyhaven.com/a/coral_stone_wall | CC0 1.0 | 353 | d2e27888b197 533414998912 8d1f89406d21 |
| Weathered Plank Siding | texture set (sidingWeathered) | https://polyhaven.com/a/weathered_plank_siding | CC0 1.0 | 278 | ea53bfae033b 6d48f2ba9b2b 3ff7eb8fad73 |
| Rusty Corrugated Iron | texture set (corrugatedRust) | https://polyhaven.com/a/rusty_corrugated_iron | CC0 1.0 | 252 | 77521780dc96 214cd4fc671b 3ec41ceb593d |
| Metal Plate | texture set (metalPlate) | https://polyhaven.com/a/metal_plate | CC0 1.0 | 372 | dc3a7da351ea b1ae1629fd13 2e9f764a1fe2 |
| Clay Roof Tiles 03 | texture set (roofSpanish) | https://polyhaven.com/a/clay_roof_tiles_03 | CC0 1.0 | 354 | 3061799f7331 9345ee6de00d eb2105d5f48a |
| Box Profile Metal Sheet | texture set (roofMetal) | https://polyhaven.com/a/box_profile_metal_sheet | CC0 1.0 | 247 | 3be7a445d7be 8999cabca5e1 8d8820c3a1a8 |
| Roof Slates 02 | texture set (roofSlate2) | https://polyhaven.com/a/roof_slates_02 | CC0 1.0 | 351 | a7c055570973 a878b924a904 09f6c3efe284 |
| Wood Floor Deck | texture set (deck) | https://polyhaven.com/a/wood_floor_deck | CC0 1.0 | 338 | 49b8219e57a1 5d6508c78c0b 84381b83284a |
| Dark Wooden Planks | texture set (planksDark) | https://polyhaven.com/a/dark_wooden_planks | CC0 1.0 | 253 | 77e28e90ca91 a22d33235932 7bca1c0c05ca |
| Damp Beach Sand | texture set (sandWet) | https://polyhaven.com/a/damp_beach_sand | CC0 1.0 | 235 | d3dc35de26ff f6c6edcbb7d9 eefb27ba1d88 |
| Coast Sand 01 | texture set (sandCoast) | https://polyhaven.com/a/coast_sand_01 | CC0 1.0 | 333 | 4de9261aa1d5 2fa8e1f53db2 1d4cb207be9f |
| Brown Mud 02 | texture set (mud) | https://polyhaven.com/a/brown_mud_02 | CC0 1.0 | 386 | 26661331fa99 9d68734eb386 f9d3d70f1e95 |
| Mud Forest | texture set (swampMud) | https://polyhaven.com/a/mud_forest | CC0 1.0 | 391 | 0252f1c0e20a 505a2f5bc4d3 09fbff5d273b |
| Brown Mud Leaves 01 | texture set (swampLeaves) | https://polyhaven.com/a/brown_mud_leaves_01 | CC0 1.0 | 435 | 50e4b7af5548 c9380cf3c69c f5b5f5250258 |
| Leafy Grass | texture set (grassLeafy) | https://polyhaven.com/a/leafy_grass | CC0 1.0 | 427 | 68edac906314 587a7b2c0208 38aec54a8afa |
| Forest Floor | texture set (forestFloor) | https://polyhaven.com/a/forest_floor | CC0 1.0 | 414 | 1e7ba089d36c e79319c40f06 8faf07a142e0 |
| Coral Ground 02 | texture set (coralGround) | https://polyhaven.com/a/coral_ground_02 | CC0 1.0 | 439 | 9d4697a23509 69804ea6a04c 0aff7f285b21 |
| Coral Gravel | texture set (coralGravel) | https://polyhaven.com/a/coral_gravel | CC0 1.0 | 375 | e9bf7b7e6d47 664825cc061a 31f85250f796 |
| Coast Land Rocks 01 | texture set (rockCoast) | https://polyhaven.com/a/coast_land_rocks_01 | CC0 1.0 | 365 | fe79f53e545c 6951e05b3545 f7e68aad009e |
| Dark Rock | texture set (rockDark) | https://polyhaven.com/a/dark_rock | CC0 1.0 | 275 | ad681553da30 3e27136ec1cc 25c541f42969 |
| Terrazzo Tiles | texture set (floorTerrazzo) | https://polyhaven.com/a/terrazzo_tiles | CC0 1.0 | 272 | 480a88c78b58 720a79cdcc35 a9a4ad8fc9bd |
| Smooth Concrete Floor | texture set (floorConcrete2) | https://polyhaven.com/a/smooth_concrete_floor | CC0 1.0 | 257 | 02eca8b98866 eba5f4ad620e bc3bbc56e67c |
| Large Floor Tiles 02 | texture set (floorTilesLarge) | https://polyhaven.com/a/large_floor_tiles_02 | CC0 1.0 | 268 | cec8fb208ff2 afbc7683748e 187b602bbe62 |
| Old Wood Floor | texture set (floorWoodOld) | https://polyhaven.com/a/old_wood_floor | CC0 1.0 | 268 | aef5970d2974 632b505fb3a8 56a4806efd88 |
| Marble Mosaic Tiles | texture set (floorMosaic) | https://polyhaven.com/a/marble_mosaic_tiles | CC0 1.0 | 317 | 78a51d11aa8e f9ce502b58bb 0a0937c5ea0d |
| Square Tiled Wall | texture set (wallTilesSq) | https://polyhaven.com/a/square_tiled_wall | CC0 1.0 | 277 | 3b8ad30d4802 40aa60eee0de fb29db6b87b8 |
| Foliage001 | cut-out sheet (blades) | https://ambientcg.com/a/Foliage001 | CC0 1.0 | 109 | 95aedcd56697 |
| LeafSet010 | cut-out sheet (leaves) | https://ambientcg.com/a/LeafSet010 | CC0 1.0 | 91 | 647708db9b25 |
| PineNeedles001 | cut-out sheet (needles) | https://ambientcg.com/a/PineNeedles001 | CC0 1.0 | 41 | 0a567ebe09b6 |
| ManholeCover001 | cut-out sheet (manhole) | https://ambientcg.com/a/ManholeCover001 | CC0 1.0 | 31 | 1591a27a0149 |
| AsphaltDamageSet001 | cut-out sheet (damage) | https://ambientcg.com/a/AsphaltDamageSet001 | CC0 1.0 | 278 | 347572e78b82 |
| GraffitiSet001 | cut-out sheet (graffiti) | https://ambientcg.com/a/GraffitiSet001 | CC0 1.0 | 283 | 86a35ed10d54 |
| Fire Hydrant | model | https://polyhaven.com/a/fire_hydrant | CC0 1.0 | 245 | 5331b45c7d0d |
| Metal Trash Can | model | https://polyhaven.com/a/metal_trash_can | CC0 1.0 | 301 | 0639c84c56aa |
| Street Lamp 01 | model | https://polyhaven.com/a/street_lamp_01 | CC0 1.0 | 148 | 44a020c91649 |
| Concrete Road Barrier | model | https://polyhaven.com/a/concrete_road_barrier | CC0 1.0 | 117 | 7089a13c1021 |
| Utility Box 01 | model | https://polyhaven.com/a/utility_box_01 | CC0 1.0 | 81 | 90d4ee85ed56 |
| Utility Box 02 | model | https://polyhaven.com/a/utility_box_02 | CC0 1.0 | 98 | 5bd261e7905f |
| Power Box 01 | model | https://polyhaven.com/a/power_box_01 | CC0 1.0 | 77 | 8898b5200502 |
| Painted Wooden Bench | model | https://polyhaven.com/a/painted_wooden_bench | CC0 1.0 | 79 | e47036c64367 |
| Wooden Picnic Table | model | https://polyhaven.com/a/wooden_picnic_table | CC0 1.0 | 174 | 945bd2afa0f6 |
| Outdoor Table Chair Set 01 | model | https://polyhaven.com/a/outdoor_table_chair_set_01 | CC0 1.0 | 148 | ca4f83ab45dd |
| Plastic Monobloc Chair 01 | model | https://polyhaven.com/a/plastic_monobloc_chair_01 | CC0 1.0 | 117 | 8140e4c3d4b5 |
| Planter Box 01 | model | https://polyhaven.com/a/planter_box_01 | CC0 1.0 | 144 | b3f12567d677 |
| Planter Box 02 | model | https://polyhaven.com/a/planter_box_02 | CC0 1.0 | 143 | ab626aac7c97 |
| Potted Plant 01 | model | https://polyhaven.com/a/potted_plant_01 | CC0 1.0 | 369 | 875a0ca7b9ba |
| Wet Floor Sign 01 | model | https://polyhaven.com/a/WetFloorSign_01 | CC0 1.0 | 30 | 8675e181ec5c |
| Trashbag | model | https://polyhaven.com/a/trashbag | CC0 1.0 | 59 | c1ae90e3ab66 |
| Cardboard Box 01 | model | https://polyhaven.com/a/cardboard_box_01 | CC0 1.0 | 84 | d92f0b12b788 |
| Plastic Crate 01 | model | https://polyhaven.com/a/plastic_crate_01 | CC0 1.0 | 51 | 9dd3351f9f57 |
| Wooden Crate 01 | model | https://polyhaven.com/a/wooden_crate_01 | CC0 1.0 | 103 | 15dc9459a407 |
| Wooden Crate 02 | model | https://polyhaven.com/a/wooden_crate_02 | CC0 1.0 | 119 | 0a91037fdcb5 |
| Old Military Crate | model | https://polyhaven.com/a/old_military_crate | CC0 1.0 | 85 | fa64fc996a20 |
| Barrel_01 | model | https://polyhaven.com/a/Barrel_01 | CC0 1.0 | 121 | ea0ef8863f83 |
| Barrel 02 | model | https://polyhaven.com/a/Barrel_02 | CC0 1.0 | 74 | 4d0d3f961e9e |
| Old Tyre | model | https://polyhaven.com/a/old_tyre | CC0 1.0 | 54 | 5db22a2ff769 |
| Cement Bag | model | https://polyhaven.com/a/cement_bag | CC0 1.0 | 38 | ed9fa3b0251d |
| Propane Tank | model | https://polyhaven.com/a/propane_tank | CC0 1.0 | 65 | 299c1813982b |
| Metal Jerrycan | model | https://polyhaven.com/a/metal_jerrycan | CC0 1.0 | 53 | 19e32e542e99 |
| Portable Generator | model | https://polyhaven.com/a/portable_generator | CC0 1.0 | 248 | 8c410dfac289 |
| Hand Truck | model | https://polyhaven.com/a/hand_truck | CC0 1.0 | 70 | 9b4e8fda94fb |
| Tool Cart | model | https://polyhaven.com/a/tool_cart | CC0 1.0 | 119 | 822fff774f24 |
| Industrial Plastic Container | model | https://polyhaven.com/a/industrial_pastic_container | CC0 1.0 | 66 | 7c1bf34fdcc9 |
| Covered Car | model | https://polyhaven.com/a/covered_car | CC0 1.0 | 419 | d6f48c6eb469 |
| Exterior Aircon Unit | model | https://polyhaven.com/a/exterior_aircon_unit | CC0 1.0 | 451 | 9dbadb19b934 |
| Garden Gnome | model | https://polyhaven.com/a/garden_gnome | CC0 1.0 | 76 | ea1848543c85 |
| Lifebuoy | model | https://polyhaven.com/a/lifebuoy | CC0 1.0 | 65 | 0e43a08f24f6 |
| Ocean Buoy | model | https://polyhaven.com/a/ocean_buoy | CC0 1.0 | 220 | b17c6aca0435 |
| Boulder 01 | model | https://polyhaven.com/a/boulder_01 | CC0 1.0 | 618 | 50f045edab45 |
| Namaqualand Boulder 02 | model | https://polyhaven.com/a/namaqualand_boulder_02 | CC0 1.0 | 609 | 122b5343a717 |
| Namaqualand Boulder 03 | model | https://polyhaven.com/a/namaqualand_boulder_03 | CC0 1.0 | 440 | e063da816de7 |
| Rock Moss Set 01 | model | https://polyhaven.com/a/rock_moss_set_01 | CC0 1.0 | 526 | 006c2211de16 |
| Tree Stump 01 | model | https://polyhaven.com/a/tree_stump_01 | CC0 1.0 | 261 | 8bdc5fc02a21 |
| Dead Tree Trunk | model | https://polyhaven.com/a/dead_tree_trunk | CC0 1.0 | 173 | 47204384f0b0 |
| Shrub 03 | model | https://polyhaven.com/a/shrub_03 | CC0 1.0 | 238 | e5b66b2d418a |
| Fern 02 | model | https://polyhaven.com/a/fern_02 | CC0 1.0 | 177 | 267e5318e72a |
| Wild Rooibos Bush | model | https://polyhaven.com/a/wild_rooibos_bush | CC0 1.0 | 275 | b45cdad552b8 |
| Quiver Tree 02 | model | https://polyhaven.com/a/quiver_tree_02 | CC0 1.0 | 583 | 92ffd4feb285 |
| Modular Street Seating | model | https://polyhaven.com/a/modular_street_seating | CC0 1.0 | 218 | b662c1e1be32 |
| Street Lamp 02 | model | https://polyhaven.com/a/street_lamp_02 | CC0 1.0 | 140 | 609cdfc9754a |
| Concrete Road Barrier 02 | model | https://polyhaven.com/a/concrete_road_barrier_02 | CC0 1.0 | 129 | bf6f542772cf |
| Coffee Cart 01 | model | https://polyhaven.com/a/CoffeeCart_01 | CC0 1.0 | 289 | 7469a682a6e2 |
| Security Camera 01 | model | https://polyhaven.com/a/security_camera_01 | CC0 1.0 | 56 | 6d9634a93bcb |
| Life Jacket | model | https://polyhaven.com/a/life_jacket | CC0 1.0 | 54 | 02a565998cbc |
| Lateral Sea Marker | model | https://polyhaven.com/a/lateral_sea_marker | CC0 1.0 | 118 | 5ac575b636b2 |
| Wooden Barrels 01 | model | https://polyhaven.com/a/wooden_barrels_01 | CC0 1.0 | 227 | 4b35984eb315 |
| Barrel 03 | model | https://polyhaven.com/a/barrel_03 | CC0 1.0 | 88 | d7202b9e2da4 |
| Plastic Crate 02 | model | https://polyhaven.com/a/plastic_crate_02 | CC0 1.0 | 49 | 854d6c3bd593 |
| Sofa 01 | model | https://polyhaven.com/a/Sofa_01 | CC0 1.0 | 140 | 80c29d57a36a |
| Arm Chair 01 | model | https://polyhaven.com/a/ArmChair_01 | CC0 1.0 | 146 | e35a08ca3669 |
| Coffee Table 01 | model | https://polyhaven.com/a/CoffeeTable_01 | CC0 1.0 | 131 | 5c8ea3171842 |
| Steel Frame Shelves 01 | model | https://polyhaven.com/a/steel_frame_shelves_01 | CC0 1.0 | 117 | db5cad36e2f9 |
| Wooden Display Shelves 01 | model | https://polyhaven.com/a/wooden_display_shelves_01 | CC0 1.0 | 128 | 80e3f82cd3a3 |
| Cash Register 01 | model | https://polyhaven.com/a/CashRegister_01 | CC0 1.0 | 83 | 76e1216ef979 |
| Wooden Bookshelf Worn | model | https://polyhaven.com/a/wooden_bookshelf_worn | CC0 1.0 | 176 | 40926b882b9c |
| Bar Chair Round 01 | model | https://polyhaven.com/a/bar_chair_round_01 | CC0 1.0 | 46 | f5228cbd0fa4 |
| Potted Plant 02 | model | https://polyhaven.com/a/potted_plant_02 | CC0 1.0 | 324 | 42789c62a8b3 |
| Potted Plant 04 | model | https://polyhaven.com/a/potted_plant_04 | CC0 1.0 | 200 | a70771fc9fee |
| Planter Box 03 | model | https://polyhaven.com/a/planter_box_03 | CC0 1.0 | 145 | b5198f720b97 |
| Planter Pot Clay | model | https://polyhaven.com/a/planter_pot_clay | CC0 1.0 | 48 | c379eba6ca66 |
| Island Tree 01 | model | https://polyhaven.com/a/island_tree_01 | CC0 1.0 | 1277 | 9b6d311c7f09 |
| Island Tree 02 | model | https://polyhaven.com/a/island_tree_02 | CC0 1.0 | 1198 | 843fc1213d9c |
| Shrub 01 | model | https://polyhaven.com/a/shrub_01 | CC0 1.0 | 229 | 7611bdbbbd45 |
| Shrub 04 | model | https://polyhaven.com/a/shrub_04 | CC0 1.0 | 182 | 99fcfb2672c6 |
| Weed Plant 02 | model | https://polyhaven.com/a/weed_plant_02 | CC0 1.0 | 171 | 688f85f4bf75 |
| Grass Medium 01 | model | https://polyhaven.com/a/grass_medium_01 | CC0 1.0 | 328 | dc9ebda79f82 |
| Root Cluster 01 | model | https://polyhaven.com/a/root_cluster_01 | CC0 1.0 | 220 | ab445f7f76cf |
| Dead Tree Trunk 02 | model | https://polyhaven.com/a/dead_tree_trunk_02 | CC0 1.0 | 241 | 1343466b1f76 |
| Tree Stump 02 | model | https://polyhaven.com/a/tree_stump_02 | CC0 1.0 | 234 | 96a97436522a |
| Bark Debris 01 | model | https://polyhaven.com/a/bark_debris_01 | CC0 1.0 | 204 | 1a3fa2d554c1 |
| Namaqualand Boulder 04 | model | https://polyhaven.com/a/namaqualand_boulder_04 | CC0 1.0 | 475 | 29a4a8d69f03 |
| Rock 09 | model | https://polyhaven.com/a/rock_09 | CC0 1.0 | 278 | 0e9b1c74a6c8 |
| Rock 07 | model | https://polyhaven.com/a/rock_07 | CC0 1.0 | 296 | f9cd609e9b65 |
| Stone 01 | model | https://polyhaven.com/a/stone_01 | CC0 1.0 | 139 | b2627dfab97d |
| Detail masks (leaks, grime, cracks) | detail masks (detail) | https://ambientcg.com/a/Leaking012A https://ambientcg.com/a/SurfaceImperfections003 https://polyhaven.com/a/cracked_concrete | CC0 1.0 | 84 | aa05aef9c0e5 |
| Kloofendal 48d Partly Cloudy (Pure Sky) | sky panorama | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | CC0 1.0 | 63 | 6b61596e617b |
| Human base mesh, shape targets, skeleton, clothes, skin (MakeHuman) | people pack (people) | http://www.makehumancommunity.org | CC0 1.0 | 16283 | c614173bb4d2 02a1dafb0b08 2dcef376d22a and 45 more |
| **Total: 176 assets** | | | | **87.7 MB** | |
<!-- assets:end -->

All of them are CC0 1.0 (public domain); no attribution is required, the list is here
so that every byte in the file can be traced.

The Firefox run needs Playwright's Firefox (`npx playwright install firefox`); headless
Firefox offers no WebGL on Linux without a GPU, so it runs in a window on a virtual
display (xvfb-run) and draws with Mesa's llvmpipe.

No npm packages are needed. `web/build.mjs` reads three.js r170 from
`web/node_modules/three` if present, else from `web/vendor/three.module.min.js`
(the npm package's `build/three.module.min.js`, MIT licence in `web/vendor/three.LICENSE`),
else downloads it once from jsDelivr. It then joins every module in `web/src/` into one
classic `<script>` (a page opened from `file://` cannot load modules from other files)
and inlines it, the CSS and a small start-up guard into one HTML file.

| Path | Contents |
| --- | --- |
| `web/src/main.js`, `boot.js`, `index.html`, `style.css` | start-up, WebGL check and error screen, page and menus |
| `web/src/core/` | random numbers and noise, input (keyboard, mouse, gamepad), settings and saves, geometry helpers, device detection (`device.js`: the rules; `autotune.js`: measuring and applying) |
| `web/src/world/` | the plan of the land (`plan.js`), what stands on it by chunk (`lots.js`, `lots_county.js`), streaming (`stream.js`), the far ring (`farring.js`), textures, terrain, roads, buildings, near-field instancing, collision, sky and weather, rain, sea, landmarks |
| `web/src/vehicles/` | car physics (`car.js`); the catalogue (`carprofiles.js`), the body generator (`carbody.js`), wheels (`wheels.js`), panels, glass and damage (`carparts.js`), instanced cars and their levels of detail (`carinst.js`), models from files (`carglb.js`), the cage for the soft-body solver (`cage.js`), car material; motorbikes (`bike.js`, `bikemodel.js`), boats, aircraft |
| `web/src/ai/` | road network and signals, traffic, pedestrians, police, parked cars |
| `web/src/game/` | the game loop, cameras, player on foot, figures (`figure.js`), poses and the animator (`poses.js`), who plays what (`people.js`), getting in, out and stealing (`carseq.js`), parts in flight and smoke (`carfx.js`), the studio (`studio.js`), debris, collisions, activities, garage, fleet of rentals |
| `web/src/audio/` | sound: `audio.js` the mixing desk, `dsp.js` the engine as firing pulses and the computed buffers, `engine.js` the AudioWorklet, `vehicle.js`, `ambience.js`, `oneshots.js`, `radio.js` |
| `web/src/ui/` | menus and HUD, the sound test (`soundtest.js`) |
| `web/src/core/` | random numbers and noise, input (keyboard, mouse, gamepad), settings and saves, geometry helpers |
| `web/src/data/guns.js` | the gun catalogue: classes, calibres and one entry per gun (see below) |
| `web/src/world/` | island plan, blocks and lots, textures, terrain, roads, buildings, near-field instancing, collision, sky and weather, rain, sea, landmarks |
| `web/src/world/pbr/` | the photographic look: materials for roads, terrain, facades, roofs, containers and trunks, the zone map, scatter rules for props, levels of detail, decals, grass, post-processing; `hooks.js` is the only thing the rest of the world code calls |
| `web/src/assets/` | the embedded assets: reading the blocks, texture arrays by tier, models |
| `web/tools/` | `fetch_assets.mjs`, `assets.config.mjs`, `convert_images.py` |
| `web/src/vehicles/` | car bodies and physics, car material, motorbike, boats, aircraft |
| `web/src/ai/` | road network and signals, traffic, pedestrians, police, officers on foot, parked cars |
| `web/src/game/` | the game loop, cameras, player on foot, people's figures, debris, collisions, activities, garage, fleet of rentals; guns: `weapons.js` (aiming, firing, the bullet's path, HUD, health), `weapondata.js` (attachments and the numbers that follow), `gunmesh.js` (the parametric mesh builder), `gunfx.js` (pooled effects), `loadout.js` (what a character carries), `wheel.js`, `gunshop.js`, `range.js` |
| `web/src/audio/` | synthesized sound and radio; `gun_audio.js` (gun sounds, a module of its own that only borrows the audio context) |
| `web/test/smoke.mjs` | the smoke test |
| `web/test/reload.mjs` | saved progress across several reloads (see "Saved progress and reloads") |
| `web/test/heists.mjs` | the crew heists (lite build, 960 x 540, nothing drawn but the pictures): every crew heist and set-up starts with a place and a route, the fixer's first message; the planning board's choices kept over a save; the Halcyon Trust's set-ups by script with a save and a load after each; the job the quiet way and the loud way through the escape, the split against the cuts, the save at every checkpoint; a job resumed at its checkpoint after a load; the bags' weight; free switching; the final heist and the rival crew; the news to the phone and `game.social`; pictures `shots/heists/board.png`, `vault.png`, `getaway.png` (`NH_NOSHOTS=1` none; `all` plays all seven both ways; see "Crew heists") |
| `web/test/venues.mjs` | walks into a bar, a club, a gym, a bowling alley, an arcade and a cinema and plays every game in them to the end with the real keyboard and mouse; the drink, the fee, the doorman, the hours, the save; what each room costs (see "The going-out places as rooms") |
| `web/test/playthrough.mjs`, `web/test/lib/playthrough_legs.mjs`, `web/test/playthrough.md` | the play-through: the built game played with real key presses, mouse moves and clicks only (nothing set in the game by the test), a picture at every step; `--list` names the legs, `--build lite`, `--quality medium`, `--size 1920x1080`, `--legs title,foot`; what it found is in `playthrough.md` (see "The play-through") |
| `web/test/activitymap.mjs` | things to do per square kilometre of the whole map by county, as the big map shows them (`--strict 1`: no empty land square, each county at its target); `--play 1` plays one of each kind of the map's activities through; `--cost 1` the new markers' draw calls and script time (see "Things to do everywhere") |
| `web/test/activities7.mjs` | plays each of the more things to do once by script (the beach, street life, odd jobs, the off-road park, the raceway, the better fishing, a car meet at night with its drag race, the club's door and VIP room); skills rise, are saved and load, a save without them is as before, the pause menu's skill rows; pictures of surfing, the park, the raceway, the meet, the gym, the club (see "More things to do") |
| `web/test/device.test.mjs` | 110 renderer strings and the tier rules (run by the smoke test too) |
| `web/test/audio.mjs`, `web/test/lib/audiotools.mjs` | the sound measurements: WAV writer, levels, spectra, pitch |
| `web/test/audio/` | the rendered scenes as WAV, `report.md` and `report.json`; `drive.json` from the busy drive |
| `web/test/audio_drive.mjs` | the sound's node budget over a busy drive in the real game (`[seconds=300] [quality=high]`; see Sound) |
| `web/test/sfx_accuracy.mjs` | do the sound effects behave like the real thing: every engine type's pitch against rpm x cylinders / 120 at five revs, jumps and gear changes, idle, intake roar, pops, limiter, diesel clatter, electric silence (node); in Chromium the 45 scenes of `ui/soundtest_sfx.js`: weapon classes, places, distance and delay, full auto, bullet materials, footsteps, explosions, crashes, tyres, squeal by slip, wind and windows, bumps, scrape, siren Doppler at 30 m/s, horns, a worst-case mix's true peak (`SFX_REPORT_ONLY=1`, `SFX_ONLY=regex`, `SFX_WAV=1`; writes `audio/sfx_accuracy.md` and `.json`) |
| `web/test/audio_glitch.mjs` | why the sound glitched: the real game with the radio on and the main thread slowed on purpose (normal, 45 ms more a frame, stalls of 0.25-0.9 s), the sound's own work counted; and offline, how much of the level moves in steps at 17 frames a second (`[secs=30]`, `NH_STRICT=1` fails on late notes or radio restarts; writes `audio/glitch.json`) |
| `web/test/stations.mjs` | every station (and the second song of the new ones), the menu theme and the play theme rendered for 60 s in the sound test's offline path and measured: no NaN, true peak under -1 dBFS, RMS in a band and the stations within 2 dB of each other, tempo from the onsets within 3 %, snare/clap on 2 and 4 (on 3 for trap), a kick on the one, four on the floor for dance-pop, sub bass and brightness, a chorus unlike its verse, a second song unlike the first, the script time of every sequencer step; prints a table and writes `audio/stations.md` and `stations.json` (`NH_ONLY=4,5` for some stations; about 15 minutes) |
| `web/test/music.mjs` | the score and the spoken lines in the real game, speech stubbed: the menu theme, the settings rows, the score rising and falling with the wanted level, no nodes or connections per frame, a stall that skips the radio ahead, lines that never overlap, the Voices volume, a voice per character, the speaker acting, the murmur without voices, a mission scene spoken, and no pile-up over a busy few minutes (`[leakSeconds=180]`; writes `audio/music.json`) |
| `web/test/dialogue.mjs` | every line the game can say and how it is chosen and delivered: the audit by source, at least 15 situations of 4 variants for each of the four, no line over 90 characters, no duplicate inside a situation, 10,000 draws per list that never repeat inside the window, numbers and symbols spelt out, long lines cut at clauses, the priority and interruption rules, subtitles in step with the voice, a stuck, paused or silent voice recovered, no listener or handler left behind, a 30-minute scripted session (repeats inside five minutes before and after); `node web/test/dialogue.mjs` (stand-in speech, no browser) and with `NH_HTML=...` also the lines in the real game (writes `audio/dialogue.json`) |
| `web/test/phone.mjs` | the phone, worked with real key presses, clicks, the wheel and a stand-in gamepad: every screen (with a picture of each), waypoints from Map and Jobs, messages (badge, toast, buzz, the first mission's text, a tip), a call, the mechanic, the ambulance, the cab from the kerb to the receipt, the camera and a real download, the radio on foot, how it goes away and where it is refused, the saved state and old saves, and what it costs (see "The phone") |
| `web/test/phone_look.mjs` | the phone's two looks: for iPhone and Galaxy a picture of the lock screen, the home screen and every app cut to the handset (`shots/phone_look/`), the grid four across and the dock of four, every icon an inline SVG of our own (no pictures), every app opening with its lettering, a banner while the phone is out; the look changed from the phone's Settings app and from the game's settings and kept in localStorage; the handset in the hand taking the Galaxy's shape; no new shader program, nothing left on the screen when put away (about 8 minutes) |
| `web/test/musiclink.mjs` | Play a link: the parser on about 50 links of every service and 14 bad or unsafe ones, the recent links; in the game with the services mocked: Ctrl+V (phone, pause menu, neither), Spotify, YouTube (title, volume, playlist, error 153 and 150), SoundCloud (and its error), audio files with and without CORS (sound on the music bus, silent at Music 0), Content-Type, unsupported and bad links, the Link station (tuning away and back, in a car, given back on close), minimise, close (all removed), the phone's screen and Settings' box, ten recent links over a reload, every service blocked; then the real services from the file and from http://localhost (reported) |
| `web/test/mymusic.mjs` | My Music: three short WAV files made by the test (tones and noise; tags in a RIFF INFO list, in an "id3 " chunk, and only in the name) added through Spotify's Add songs and the file chooser; titles and artists; the song plays (the element's time, the HUD's "Now playing", sound on the music bus measured by an analyser, none at Music volume 0); pause, next, shuffle, in the car, after switching characters, removing a song; after a reload still there and playing; with IndexedDB refused, the session-only note and playing (about 4 minutes) |
| `web/test/tags.test.mjs` | the tag reader on files built byte by byte: ID3v2.2/2.3/2.4 (Latin-1, UTF-8, UTF-16), ID3v1, MP4, FLAC, WAV INFO and id3 chunks, names, broken headers (node, instant) |
| `web/test/studio.mjs` | pictures from the studio: every vehicle in line-ups, close-ups, lamps at night, a damaged car, people and their poses, bikes; with the people pack also `roster` (all hundred people), `faces` (eight close-ups and the expressions), `hair` (styles swinging as the head turns and in wind), `skin` (dry and sweating), `gait` (walk, run and turn from the side), `ground` (feet on steps and a kerb) |
| `web/test/hair_look.mjs` | hair, looked at and measured (full build, the studio's stage, fixed time steps): four people at a time, each a different cut, put through standing, walking, running, sprinting, turning head and body, jumping, falling, being hit, a car shut and open, a motorbike, swimming, wind, gale, rain, hats and masks, a long way from the camera; numbers for the deepest a strand sits in the body (bar 5 mm), the change of a strand's length (3 %), the hair moving 1.5 s after a stop (0.05 m/s), invalid strands, the frame after a teleport, long frames (0.1, 0.3, 0.5 s) and a change of character, script time a head at 60, 30 and 17 frames a second; a picture of each scene (`<folder>/hair_<scene>_<group>.png`); then the real game: wind and rain from the weather, wet hair, a teleport and a switch (`NH_ONLY=game`). Exit code 1 if a bar is missed |
| `web/test/anim.mjs` | frame sequences in the game: getting out, getting in, stealing a car, on foot, traffic by day and night |
| `web/test/glass.mjs` | glass that cracks and breaks: a car's side window (a star, then cubes on the seat and the road, a hole a bullet flies through), the windscreen (crazed, then sagging), a repair, a shop front (two bullets, a blow), a bus shelter; `shots` takes a picture |
| `web/test/ragdoll_phys.test.mjs` | the ragdoll's physics alone (node, about 20 s): flat ground, stairs, a slope, a kerb, a wall and a thin fence, water, a saloon at 30 and 70 km/h and a van at 50 by their side profiles, a body on a bonnet when the car brakes, two bodies on each other, shoves and leg shots (a stagger first, sometimes), forty random throws that must not gain energy, the cost of one and ten bodies; exit code 1 on a failure |
| `web/test/ragdoll_real.mjs` | ragdolls looked at and measured (full build): `studio` plays each case of the audit on the bare stage by fixed frames (cars at 30 and 70 km/h and a van at 50, scooped onto a bonnet, pistol in the leg, chest and head, a minigun burst, a shove, C-4, against a wall, off a roof, down stairs, down a slope, into water, off a motorbike, two bodies, getting up from the back and the front) with numbers every frame and 3 x 3 sheets near and at 15 m in `web/test/shots/ragdoll/<tag>/`; `game` the real game: shots by `personHit`, a real car, ten bodies at once and their cost. `NH_TAG=before NH_HTML=<old build>` measures another build without bars |
| `web/test/moves.mjs` | deaths by cause, the player's reload for each class of gun (both hands checked against the gun's parts), holstering and drawing, people taking cover from a shot, the player killed; with the full build and `shots`, picture sequences `web/test/shots/move_*.png` |
| `web/test/straight.test.mjs` | (node, no browser: `node --import ./web/test/lib/three-node.mjs web/test/straight.test.mjs`) six models driven 200 m straight as soft bodies and on the rigid model: roll under 0.5 deg and under 0.3 m to the side; pulling away on a 0.07 deg crossfall, the driven wheels together |
| `web/test/cars_ground.mjs` | Chromium, the lite build: how every kind of vehicle stands on the ground in the real world, parked cars and traffic as drawn, spawn and teleport, steady driving, turns, braking, hills, crests, a drop and a crash; roll, pitch, the lowest point of the body and of each tyre, printed as tables; screenshots with `NH_SHOTS=1` (see "Cars on the ground") |
| `web/test/perf.mjs` | triangles, draw calls and frame time in a busy street |
| `web/test/streetlook.mjs` | street props and nature looked at: eight places from 5, 30 and 100 m by day and night, draw calls, triangles, programs, props and trees drawn per view (see "Street props and nature made in Blender") |
| `web/test/explosives.mjs` | explosives and launchers: every item bought at Harbor Arms, C-4 on a car (it rides with it) and on a wall set off with I, a mine set off by a passing car, a grenade cooked until it goes off in the hand (N held), a thrown grenade, smoke blocking a line of sight, the homing lock on a car and the rocket that follows, an RPG-7 rocket bringing the helicopter down, a stun grenade whiting the screen out; the script time per frame of smoke in a crowd, five C-4 at once and the rocket into the helicopter (`NH_SHOTS=dir`, `NH_QUALITY=low`) |

## The minigun (`data/guns.js`, `game/weapons.js`)

Every character has the General Electric M134 Minigun from the start (new games and old saves alike: the
catalogue is given out whole, `loadout.giveAll`). It is a machine gun in the `lmg` class with its own
ammunition, "7.62x51 mm belt": **100,000 rounds in the gun and 100,000 behind it**, so it never needs
loading in a play session. It fires **1000 rounds a minute** (16.7 a second), automatic, 45 damage a round,
about 6 degrees of spread from the hip, a light as its only attachment. Its mesh has six barrels round one
axis (`rot` in the mesh parameters, `gunmesh.js`).

A fast gun keeps its rate whatever the frame rate: while the trigger is held, what is left of the
cool-down carries over to the next frame (up to a quarter of a second) and a slow frame fires as many
rounds as it holds (up to five), so 1000 a minute holds at 5 frames a second as at 50 (guns of 600 rounds
a minute and more; slower guns keep their old behaviour exactly). `node web/test/minigun.mjs` (a real
mouse button held, the rounds counted against the game's clock at about 5 and about 50 frames a second,
the HUD's count of six digits): 1009 and 1010 rounds a minute.

## Explosives and launchers (`game/ordnance.js`, `data/guns.js`)

Twelve things that go off, sold at Harbor Arms (Guns, the Launchers and Explosives pages; grenades also on the
Ammunition page). The launchers come with the catalogue like every gun (two rounds each); what is thrown and placed
is bought one at a time. Every blast goes through `game.destruction.blast()` (buildings, glass, people thrown, cars
pushed, fire, the helicopter), with its own energy and radius; `ordnance.js` adds cars blown up into burning wrecks
(`crimes.fire.explode`), officers on foot hurt, a scorch on the ground or the wall it was stuck to (the bullet-hole
pool), lumps and dust from the destruction pools, more camera shake for a big one, and the crime: an explosion the
police hear about is a three-star, armed matter.

| Item | Price | Carried | Key | What it does |
| --- | --- | --- | --- | --- |
| M67 grenade | $150 | 12 | left mouse in hand, or N from the pocket with anything in hand | hold to cook: the 4 s fuse runs in the hand, beeps each second and faster in the last; held too long it goes off in the hand. A dotted arc shows while it is held (or with right mouse). V: overhand (far) or underhand (a short lob). Bounces off walls, cars and people and rolls. 560 kJ, 8 m |
| Pipe bomb | $60 | 10 | the same | lit when pressed: a random fuse of 1.6 to 3.4 s; 380 kJ, 6 m, and twelve bits of pipe flying (real bullets of the weapon code) |
| M18 smoke | $80 | 8 | the same | after 1.5 s a thick cloud 7.5 m across that lasts 25 s and drifts with the wind; nobody sees through it (see below) |
| M84 stun grenade | $120 | 8 | the same | a white flash and a bang: looked at from near, the screen goes white for up to 5.5 s, the sound is muffled and the ears ring; people who see it stagger with their hands up for 3 to 4.5 s, officers stop shooting for 4 to 5 s |
| CS tear gas | $100 | 8 | the same | a pale cloud for 18 s: people in it cough, stagger and run out; officers stop at its edge; the player in it coughs, sees a yellow haze and loses a little health |
| C-4 | $500 | 10 | left mouse or N: on the surface looked at within 2.6 m, else tossed; I sets them off | sticks to the ground, walls, cars (it rides with the car; a traffic car is made a real one) and people; up to 5 out at once. 1900 kJ, 11.5 m: cars within half the radius blow up |
| Sticky bomb | $300 | 10 | the same; Shift+I sets off the next one in the order they were put down | smaller: 900 kJ, 8 m; up to 5 out |
| Proximity mine | $400 | 6 | left mouse or N: on the ground in front | arms after 2 s with a two-tone beep, then blinks red; a car, a traffic car or a person within 2 m sets it off (the player only after walking more than 4 m away and coming back). 1200 kJ, 8.5 m; up to 6 down |
| Satchel charge | $800 | 4 | left mouse or N: on the ground in front | a 10 s timer, beeping each second and four times a second in the last three, a blinking light; 2700 kJ, 13.5 m; up to 3 down |
| Bazalt RPG-7 | $6,500 (rockets $900, 10 carried) | | left mouse | one rocket at 72 m/s with a smoke trail, a back blast behind the player, a kick; goes off on what it meets: 2500 kJ, 9.5 m; a car hit is a wreck, one rocket brings the police helicopter down |
| Homing launcher | $12,000 (rockets $1,500, 8 carried) | | right mouse held on a vehicle or the helicopter for 1 s: locked (a ticking tone, then a steady one; the HUD says "LOCKED on ..."); left mouse | the rocket turns towards the target (2.6 rad/s); the helicopter answers a rocket coming for it with flares, which take the rocket half the time |
| Milkor M32 MGL | $7,500 (40 mm grenades $600 for six, 36 carried) | | left mouse | six rounds in an arc (52 m/s), each goes off where it lands: 650 kJ, 6.5 m |

**The HUD.** The weapon panel shows the item, how many are carried, and on the line under it what the keys do, the
fuse counting down while a grenade is cooked, how many charges are out, and the homing lock. A grenade thrown with N
while a gun is in hand shows its fuse on the message line. The wheel has two new sectors, Launchers and Explosives
(no number key; 1 to 9, 0 and - are as before).

**Smoke and gas are cover.** `game.ordnance.blocks(a, b)` is true when a cloud is between two points; the police
cars' "can they see him" check (`ai/police.js`), the officers' check before they fire (`ai/officers.js`) and the
witnesses' and the helicopter's line of sight (`crimes.los`) all ask it. Police cars and vans stop when a cloud is
6 m ahead of them; the helicopter circles at 70 m instead of 34 while there is a cloud over the player.

**The police and people.** People near a thrown or placed explosive run from it; a blast scares a wide ring. At five
stars an officer on foot with a clear line, 9 to 28 m away, now and then lobs a grenade back (a 3 % chance a second
per officer, at most one in the air, then 20 s before the next).

**Keys.** N throws (as before; hold to cook). I is the remote (a free key); Shift+I one sticky bomb. V (the fire
mode key) switches overhand / underhand. Gamepad: RT throws or places the explosive in hand, d-pad up (the fire mode)
switches the throw, d-pad down held for half a second is the remote (a tap still reloads).

**Saved.** How many of each are carried is the character's ammunition (`loadout.js`): saved and loaded with it; a
save from before has none, and hand grenades kept the old way (`progress.grenades`, and missions that hand them out)
are moved into the pocket. What is lying armed in the world is not saved (a new or loaded game starts with none).

**What it costs.** One pool of 24 meshes for everything in flight or lying armed (the guns' shared material: no new
program); the clouds are one instanced mesh of camera-facing cards with the destruction smoke's shader (at most 3
clouds of 5 cards at Low, 4 of 9 at High); the arc is one instanced mesh of 26 dots; blinking lights, the rocket's
flame and trail, flares and sparks come from the gun effects' pools; no light of its own (the destruction's one
borrowed lamp, as every blast). Five charges set off together go off 0.06 s apart, so their work is spread over
frames: at most one charge set off by the remote, a mine or a timer goes off in a frame. Measured with
`node web/test/explosives.mjs` (script time a frame, software rendering, a busy street): three smoke grenades in a
crowd 6.0 -> 7.9 ms typical; five C-4 together 7.4 -> 11.5 ms typical, 11.7 -> 17.6 ms for the slowest 1 % (61 ms in one
frame before the one-a-frame rule); idle, nothing. The costliest single blast is a C-4 against a tall building: about
60 ms, nearly all of it the building damage of `destruction.js`.

## When something goes wrong (`game/game.js` `run`, `main.js`, `web/test/resilience.mjs`)

* **One frame that throws does not end the game.** The error is written to the console and to `game.errorLog`
  (the last twenty, with their stack), a small message says "Something small went wrong and the game carried on"
  (at most once in fifteen seconds), and the next frame runs. Only errors that keep coming (more than ten in five
  seconds) stop the game, with the "stopped" screen and the last three stacks printed on it, so a screenshot of
  it says what failed. (Before, the first error stopped the game for good.)
* **A graphics reset does not need a reload.** When the browser or the driver takes the 3D context away
  (`webglcontextlost`, which happens on weak graphics cards under load), the game saves, shows "getting the picture
  back" and waits: if the context comes back within six seconds (`webglcontextrestored`) the loop starts again
  where it stopped (`game.resumeLoop()`; three.js sends programs and textures to the card again as they are drawn). Only
  if it does not come back is the reload message shown.
* `node web/test/resilience.mjs` plays all three cases (one bad frame, endless bad frames, a context lost and given
  back with `WEBGL_lose_context`, and a context not given back).

## Adding a gun

One entry in `web/src/data/guns.js`, for example:

```js
{ id: 'ak47', maker: 'Kalashnikov', model: 'AK-47', cls: 'rifle', cal: '762x39', dmg: 40, rpm: 600,
  modes: ['auto', 'semi'], mag: [30, 40, 75], rec: 1.9, hip: 3.6, aim: 0.7, rng: 250, rl: 2.6,
  wt: 3.9, $: 2600, slots: 'OSGMLFB',
  mesh: { z1: 0.14, rh: 0.062, hg: [0.2, 'a', 0.05, 'w'], bl: 0.2, gas: 0.19, tp: 'cov', fs: 'k',
          rs: 'l', st: ['akw', 0.26], mg: ['curve', 0.21, 0.09, 0.055], mz: 's', gc: 'w', c: 'kw' } },
```

Class, calibre, damage, rate and modes of fire, magazines (standard, extended, drum),
recoil, hip and aimed spread, range, reload, weight, price, the attachment slots it takes
(O optic, S stock, G hand grip, M magazine, L laser, F light, B barrel) and the mesh
parameters: receiver, handguard, barrel, stock, magazine, sights, muzzle, colours (the
head of `web/src/game/gunmesh.js` lists them all). The shop, the wheel, the HUD, the
save and the test pick a new entry up by themselves.

## The test

`node web/test/crimes.mjs` runs the checks for the crimes and the characters on their
own (about ten minutes with software rendering; `NH_NOSHOTS=1` skips the screenshots;
`NH_SMALL=1 NH_NOSHOTS=1` runs them in a 480 x 270 window with nothing drawn, in about a
minute; `NH_NODRAW=1 NH_ONLY_SHOTS='graffiti|char_'` draws only for the screenshots
named); the smoke test runs the same checks at its end. They step the game in the page without
drawing, so they do not depend on the frame rate. While they run the cars are rigid
bodies (`settings.softBody` off, put back afterwards): the soft-body solver works in a
worker between frames, and a car the test places somewhere has to be there at once.

| `web/test/shots.mjs` | screenshots from fixed cameras (before / after), with draw calls, triangles and texture memory per view |
| `web/test/crashlook.mjs` | what a crash looks like: each body type into a wall, a car, onto its roof, at Very low, Low and High, soft bodies on and off; how far the drawn body has moved, panels, glass, lamps, wheels, the engine, the damage over a save, the cost frame by frame (see "Crash damage that shows") |
| `web/test/crumple.test.mjs` | plain node: the fold of the cheap model by speed and body type, the repair, and that the look a save keeps comes back to the millimetre (for a soft body: the solver's packed state) |
| `web/test/carao.test.mjs` | plain node: the shading baked in Blender fits every body of the catalogue at every level, and the modelled vehicles have their parts and levels (see "Vehicles modelled in Blender") |
| `web/test/vehlook.mjs` | pictures of the modelled helicopter, aircraft and boat in the studio near, at each level of detail and at night, and a row of cars with the baked shading; triangles of every level |
| `web/test/session.mjs` | a scripted five-minute session at Very low, Low, Medium and High, every frame recorded: where the long frames come from (see "Performance: the game's own work in a frame") |
| `web/test/stutter.mjs` | the frame-time distribution of four legs against the budgets of each quality level, the known causes of long frames each with a check of its own, the busy junction |
| `web/test/gfx_look.mjs` | the graphics audit: ten scenes at four levels, a picture and the cost of each (draw calls, triangles, programs, texture memory, drawn size, script ms, pixel-cost model) |
| `web/test/gputime.test.mjs`, `web/test/boost.test.mjs` | no browser: the GPU timer against a fake context; the picture boost goes back before the floor's ladder |
| `web/test/social.mjs` | social media (parts crash, replay, photo, fame, news, save, cost): a car driven into another in front of pedestrians is filmed (the clip, the handset, facing it) and a clip with a replay record appears with likes that climb; the clip opened from the Feed app with keys plays in the phone frame with the game held and Backspace puts everything back; a camera photo is posted; three clips bring the first fame level and a sponsor; an explosion brings the BREAKING post, the news helicopter (arrives, circles, can be shot down), the van and the TV report; the feed is saved, an old save and rubbish load; the rolling record's cost. Pictures `web/test/shots/social_*.png` |
| `web/test/budget.mjs` | draw calls and triangles per view against the budgets; `--script 1` the game's own work in a frame as well; `--at brickell` (any of the plan's view spots, or x,z) the same views at another place |
| `web/test/everglades.mjs` | the Everglades: the Tamiami Trail driven into the swamp, an airboat from the dock to a hammock (slides, no reverse), an alligator that slides away and then bites, spoonbills up at a shot, a car that stalls in a slough and floats in a canal; pictures of the marsh, mangroves, a cypress dome, a gator, flamingos, the airboat and the dock by day, dusk and night (`--quality low|high`) |
| `web/test/keys.mjs` | the Florida Keys: pictures of the bridges, a key with stilt houses, Key West, Duval Street at night, the reef, the viewpoints (`--quality low/high`); the GPS route from the mainland to Key West with the car on every bridge's deck, traffic, people and police there, a car driven over the Seven Mile Bridge's hump by its own physics, a jet ski rented and ridden; the Keys' activities and collectibles (`--only views,drive,jetski,activities`) |
| `web/test/budget.mjs --views bridge,bridgehigh` | the same budgets on the Seven Mile Bridge (lots of water, the far view down the chain) |
| `web/test/miami.mjs` | the Miami quarter: in node.js its network, arms, real street names at real places, neighbourhood names, a car's route from Brickell to Ocean Drive over the MacArthur Causeway, chunk contents and steps (`--node 1` alone); in the game a drive with the GPS from Brickell to Ocean Drive (an autopilot on the car's own physics), then pictures of Ocean Drive, Brickell, Downtown from the bay, Little Havana, Wynwood and the causeway by day and night with their draw calls |
| `web/test/floor30.test.mjs` | no browser: the real tuner and floor against a model machine from 0.25x to 5x an HD 620: 1 % low 30 within 20 s, no oscillation, margin, spikes, hand-made settings, saved state, failed tries |
| `web/test/floorgame.mjs` | the ladder applied in the lite build: no program compiled, settings untouched, the tuner lowers a slow game |
| `web/test/pacing.test.mjs` | no browser: the pace of frames on screens of 50 to 240 Hz, the measurement of the screen, the tuner's steps down and back up |
| `web/test/cpuprof.mjs`, `web/test/allocprof.mjs` | which functions fill the long stretches of work, and which make the garbage (V8's sampling profilers) |

The test fails on any console error, any page error, and any network request that is
not `file:`, `data:` or `blob:`. It also checks that every indexed mesh only uses
vertices it has (a bad index draws nothing in Firefox and spikes in Chrome), that rain
changes the picture (a render with and without the rain mesh), that every race starts
facing its first gate, that being rammed by the police is no crime and that ramming them
is one star per incident, that a quality change in play takes effect, that the eyes
camera does not draw the player's own figure, that getting out of your car, getting in
again and stealing an occupied car each play to the end (doors shut again, the driver left
outside, the player at the wheel), that a simulated gamepad is read, that the pause menu hides the HUD and shows
"Game saved", that M closes the map, that the Back button of the Controls screen is on
screen, and that saved progress comes back after a reload. For this version it also
checks: the document and the title screen carry the new name and no screen the old one;
settings and a save put under the old storage keys are found again after the reload
under the new ones; `game.nav` has its four calls, a click on the big map sets a
waypoint, a route with a distance and a direction follows, a second click clears it,
arriving clears it and calls back; a save slot is saved, exported, deleted (asked
first), imported and loaded, a failing store is said in the menu and in play, an
autosave waits for a safe moment and Autosave: Off saves nothing by itself; the
crosshair's gap grows when firing and closes again and tints over a vehicle, a hit
marker is drawn on a hit, steel throws sparks and lights the surface while a wall gives
dust and a different mark, and a shot from the right marks the right of the screen. For
the automatic settings
it starts with nothing saved and checks that the first start shows "Tuning the game for
your device...", classifies this machine as a software renderer, measures frames,
chooses Low, says so on the title screen and saves it; that "Detect my device" measures
again and clears the marks; that a slider moved by hand is marked, is left alone by a
later automatic choice and survives a reload without a second detection; that a low
frame rate steps the quality down one level at a time, ten seconds apart, never up,
with a notice and an undo; and, in a second browser context that pretends to be a
phone, that a touch-only device is told what it needs. For sound it checks that the
audio context runs and that the engine is in its AudioWorklet. For the weather and
the disasters (`web/test/lib/weather_checks.mjs`) it steps the simulation three game days
and checks that the state changes over time and differs between two places; that the HUD
shows the weather, the weather radio speaks and the pause menu has the forecast on
screen; that an hour of rain wets the road, fills puddles and lowers the grip the tyres
get, and that the road dries; that three hours of snow settle on the ground, whiten the
picture and melt again; and that each of the six disasters starts with a warning, lists
itself in the forecast, harms a parked car or street furniture, ends, and leaves nothing
behind (sea level, barriers, fire).

For the buildings (`web/test/lib/buildings_checks.mjs`, run by the smoke test and on
its own by `node web/test/buildings.mjs`) it checks that the map's buildings are taken
in and that three kinds of car dealer and the gun stores are on the map; that a
building opens when the player comes near (its box leaves the instanced mesh, its solid
collider is switched off) and that holding W walks him through the door; that the
stairs take him to the first floor and the lift to the top; that a switch switches the
lights, a seat seats him and a fridge opens; that a locked door stays shut, is picked
(the mini-game is played), kicked in and broken through `doorsOf()`, and that a kick
smashes a shop window which is then a way in on foot; that fewer rooms and things are
drawn through doorways than when everything is drawn; that after ten buildings have
been opened and closed `renderer.info.memory`, the colliders and the people are back
at their numbers; that a car on a showroom floor shows its numbers, is bought in a
chosen colour, is in the saved game and can be sold back; that a rack in Harbor Arms
opens its class of guns and a grenade is sold; that shooting at a window of a building
across the street breaks it; that a car at 58 km/h goes through a shop front; that
charges round a ground floor bring a building down to a ruin that is walked on, stays
a ruin from afar and is in the saved game; that `ignite()` starts a fire with flames;
that a till and a safe give up their money through `interior.tills` and
`interior.safes`; and that no mesh made here has an out-of-range index.

### The play-through

`node web/test/playthrough.mjs` plays the built file the way a person does. The other
tests set the game's state and step it by hand, so they pass while a key does nothing:
the weapon wheel that took no gun, the walk that did not follow the mouse and the
aircraft that was not drawn all passed them. This one only presses keys, moves the mouse
and clicks; `page.evaluate` reads what the game shows (to know where the player is and
to check what happened) and never sets anything. It takes a picture at every step
(`web/test/shots/playthrough/<build>-<quality>-<size>/<leg>/`, not kept in git), and the
pictures are meant to be looked at: the checks catch what can be measured, a person
catches what looks wrong.

```
node web/build.mjs && node web/build.mjs --lite
node web/test/playthrough.mjs --list                          the legs
node web/test/playthrough.mjs                                 every leg, the full build, 1280 x 720
node web/test/playthrough.mjs --build lite --size 640x360 --legs guns,pause
node web/test/playthrough.mjs --quality high --size 1920x1080 --legs title,foot,car
node web/test/playthrough.mjs --free --legs foot,guns         a browser that refuses to capture the mouse
node web/test/playthrough.mjs --legs gamepad                  a gamepad (see below)
```

Each leg opens a fresh browser, clicks Play (after choosing `--quality` in the Settings
screen, as a player would) and plays its part: `title`, `foot`, `car`, `guns`, `pause`,
`shops`, `wanted`, `death`, `arrest`, `switch`, `sky`, `voices`, `activities`, `mission`,
`boat`, `plane`, `restart`, `gamepad`. To get anywhere it drives: a waypoint is set with a
click on the big map and the route is followed with W, A, S and D (`followRoute`: steer
for a point a little way down the pink line); on foot the mouse turns the view to the
place and W walks there (`walkTo`). Software rendering runs the game at one or two
frames a second, and the game then moves a fifth of a second a frame, so a leg waits on
frames and on what the game shows, never on the clock; the long legs (a race, a mission,
the drive to the airfield) take ten to forty minutes each here. The small window
(`--size 640x360`) is for the legs where the look does not matter: nothing is said about
the layout in a window under 900 pixels wide.

**The mouse.** A real browser captures the pointer when Play is clicked, and so does
the test's. In headless Chromium a captured pointer is held at the window's corner:
every Playwright move arrives as a movement and its opposite (the pair cancels), every
button press is answered with a jump back to the corner, and so is the capture itself
when it happens with the pointer anywhere else. None of that is the game's. So while
the pointer is captured the mouse's moves are sent as the browser's own `mousemove`
events with the movement a real mouse reports, the mouse is parked in the corner before
a button or the wheel is used, and after a click that gives the pointer back to the game
(`ctx.clickBack`: Leave the shop, Leave the garage) the mouse is parked at once and the
view levelled (`level`). Where the view after a screen is itself the check, the screen
is closed with Esc, the pointer parked first. Keys, buttons, the wheel, and every move
of a free pointer (menus, the map, the shops) are Playwright's. `--free` opens the page
in a browser that refuses the capture: the game then turns the view with the plain
mouse, and every move is Playwright's.

**The gamepad.** Playwright cannot press a gamepad and Chromium has no protocol call for
one. The `gamepad` leg gives the page a standard pad through `navigator.getGamepads`
(an init script) whose buttons and sticks the leg sets; the game reads it exactly as it
reads a real one. A real pad was not tried.

What it found, with the commit that fixed each thing, is in `web/test/playthrough.md`.

### Saved progress and reloads

`node web/test/reload.mjs [rounds] [reloads]` plays, saves from the pause menu and
reloads several times; every reload must offer Continue with the same money and must
not detect the device again.

Why it exists: the smoke test's "saved progress comes back after a reload" step used to
fail on some runs with an empty save. The cause was found by measurement. Chromium now
and then shows a page opened from a file an **empty store** if `localStorage` or
`sessionStorage` is touched in the first moments after a reload; the data is not lost
and is there again on the next reload. Whichever kind of storage is touched first is
the one affected. On a bare `file://` page, 100 reloads each:

| First touch of storage after the reload | Empty store seen |
| --- | --- |
| while the page is being read, at DOMContentLoaded, or in the load event | 14 |
| load event, then `setTimeout(0)` | 5 |
| load event, then two animation frames (or 250 ms) | 0 |
| the same page from `http://localhost`, read while loading (80 reloads) | 0 |

Two things followed from it:

1. **The test** marked its first start in `sessionStorage` from a start-up script, so on
   about one reload in five the mark was missing and the script itself removed the
   save. It now touches no storage in a start-up script (a new browser context is empty
   anyway), and the workaround that put the save back has gone.
2. **The game** read its settings as soon as its code ran. It now waits for
   `storageReady()` (`src/core/settings.js`: the load event plus two frames, or 300 ms
   in a background tab) before the first read, so a player who reloads is not shown a
   title screen without Continue.

Not verified: the size of the effect in Chrome and Edge on Windows (measured here in
Chromium 153 on Linux: the headless shell, and the full browser with a profile on disk).

## Soft-body vehicle physics (on by default)
## Photo mode (round 12: `game/photomode.js`, `test/photomode.mjs`)

**F2** in play (or the phone's **Photo Mode** app) stops the game (state `photo`: the world
gets no time, the HUD hides, the sound is muted) and frees the camera within 40 m of the
player and above the ground. **F2** or **Esc** goes back.

| Keyboard and mouse | |
| --- | --- |
| W A S D, E / Space, Q / Ctrl | move, up, down (Shift faster, Alt slower) |
| drag on the picture, arrows | look round |
| Z / C, R | roll, level again |
| wheel, + / - | zoom (field of view 10 to 100 degrees) |
| Enter | take the picture: a PNG download (cut to the frame's shape) and a copy in the phone's gallery |
| H | hide the panel |

The panel: six original looks (Natural, Golden Hour, Neon Noir, Faded Print, Silver, Pastel
Coast), frames (cinema 2.39:1, 1.85:1, 4:3, square, instant print, film border), exposure,
field of view, depth of field (auto focus on the middle of the picture or a distance), vignette,
grain, the time of day and the weather (a preview: put back on the way out; refused during a
mission or an activity), the game's HUD on or off, **Take picture**, **Post** (to the phone's
Instagram), **Exit**. The dressing is one full-screen pass of its own after the frame (the
scene's depth for the blur), made the first time photo mode opens and run only while it is on.
For a controller: `game.photo.control({ moveX, moveY, up, lookX, lookY, roll, zoom })` every
frame, and `shutter()`, `toggle()`, `exit()`, `cycle('look' | 'frame', 1)`, `panelHidden`.

## The interface

One look for every screen and the HUD, defined once in `web/src/style.css`: a coast at
sunset (hot pink and magenta, orange and gold, violet dusk, teal and aqua over a deep
night blue, light text, gradients). It is an original design: the SBS lock-up (a
setting sun cut by the lines of the sea, the three letters in the evening's colours, a
wave) is drawn in SVG in `index.html` and used by the loading, title, pause and error
screens; the fonts are the system's (no font is embedded, none is fetched).

Everything is sized in `rem`, and the root font size follows the window
(`clamp(13.5px, min(1.48vh, 1.25vw), 32px)`): 13.5 px at 1280 x 720 (which is also a
1920 x 1080 screen at 150 % display scaling), 16 px at 1080p, 21 px at 1440p, 32 px at
4K. The HUD's canvases (minimap, speedometer, compass strip, crosshair, big map) are
given the pixels of the size they are shown at, up to twice for a high-density screen.

**Variables** (`:root`): `--pink --magenta --orange --gold --violet --dusk --teal --aqua
--night --night2 --ink --ink-dim --good --bad`, gradients `--grad-sun --grad-sun-v
--grad-sea --grad-dusk --grad-ring`, surfaces `--panel --panel-soft --glass --line
--line-strong --shadow --radius --radius-s`, `--font --font-display --ease`. The names
of the first interface (`--navy --navy2 --sky --yellow --white`) are kept as aliases.

**Classes** a new screen is built from:

| Class | What it is |
| --- | --- |
| `.screen` (with `.hidden`) | a full-window layer; list its id in `ui.screens` and `ui.show(id)` / `ui.push(id)` / `ui.pop()` handle it |
| `.screen.panel` > `.panelbox` (`.wide`, `.withfoot`) | a dimmed layer with a box in the middle: gradient bar on top, `h2` in the display face, scrolls when it is too tall. Opened from the pause menu it blurs the world |
| `.menu` | a column of big buttons that slide in one after another; `.menu.row` a centred row; `.menu.row.sticky` stays at the bottom of a `.panelbox.withfoot`. `button.primary` is the filled one |
| `.btn` (`.small`, `.danger`, `.on`, `.cant`) | a button anywhere; every `button` inside a `.screen` has this look without the class |
| `.tabs` > `button` (`.on`) | tabs with an underline that slides in (`.shoptabs` in the gun shop) |
| `.form` | a grid of `label` + control (+ `.note` under them); `select` and `input[type=range]` are styled; `.val` is the value beside a slider |
| `.toggle` | a switch: `<button class="toggle" aria-pressed="true">` |
| `.list` > `.item` (`.what` with `b` and `span`, `.acts`) | rows with a title, a line under it and buttons on the right (the save slots) |
| `.chips` > `.chip` (`b` inside is the value) | small labelled values (the pause menu's money, postcards, time played) |
| `.legend` > `button` (`.off`, `--c` the colour) | switches with a coloured dot (the map's legend) |
| `.note`, `.small`, `.tip`, `kbd` | small print, a tip, a key cap |
| `.toast` (`.good .bad .money .wanted .mission .save .nav`), `.ico-pin -flag -save -cash -star -info -warn -check` | a notification and its icons (made by `ui.toast`) |

Buttons light up on hover and on keyboard focus the same way, and tick when the pointer
or the focus comes onto them (`audio.tone`), click when chosen (`audio.click()`).
Animation is CSS only (transform and opacity; keyframes `rise slidein slideleft pop
fadein bump starpop`): menus slide in item by item, panels pop, tabs fade their page
in, notifications slide in from the right. Settings, Interface, "Interface animation"
is "As the system asks" (off when the system says reduce motion), On or Off
(`html.noanim` stops every animation and transition).

**Helpers** in `web/src/ui/ui.js` (`game.ui`):

| Call | What it does |
| --- | --- |
| `ui.screens.push(id)`, `ui.show(id)`, `ui.push(id)`, `ui.pop()`, `ui.hideAll()` | screens as before; showing one puts the keyboard focus on its first button |
| `ui.on(act, fn)` | what a `button[data-act="act"]` on a screen of the game does |
| `ui.el(tag, cls, text)`, `ui.button(label, fn, cls = 'btn')`, `ui.toggleButton(on, fn, label)`, `ui.chip(label, value, cls)` | elements in the shared look |
| `ui.confirm(button, text, fn)` | the button turns into "text Yes No"; `fn` runs on Yes |
| `ui.addSettings(fn)` | `fn({ section, row, select, range, toggle, form })` is called whenever the settings are built: `section('Game')` picks the tab (a new name makes a new tab), `row(label, control, note)` adds a row, `select(key, values, labels)`, `range(key, min, max, step, fmt)` and `toggle(key)` make controls bound to `settings[key]`. (`ui.extras.deviceRows` and `ui.soundRows` still work) |
| `ui.message(text, secs)`, `ui.big(text, secs)`, `ui.hint(text)` | as before; a hint that starts "E: " shows the key as a key cap |
| `ui.mission(html)` / `ui.objective(text)` / `ui.mission(null)` | the panel of a running mission or activity, under the compass |
| `ui.toast(text, { kind, icon, secs, key })` | a notification on the right, stacked, five at most. `kind`: info, good, bad, money, wanted, mission, save, nav. With a `key` it replaces the one on screen with that key. `*text*` is set in gold |
| `ui.subtitle(text, secs = 4, who)` | a line of speech at the bottom; `ui.subtitle('')` removes it |
| `ui.saving(ok, why)` | the saving mark (top left); a failure also notifies |
| `ui.setMoney(v)` | counts up or down to `v` and notifies "+$350"; `ui.setMoney(v, true)` sets it silently. `game.money` is shown every frame, so changing `game.money` is enough |
| `ui.setStars(n, blink)` | new stars pop, and "Wanted" / "The police have lost you" is notified |
| `ui.mapCategory(key, { name, kind, color, icon })` | a kind of place for the big map's legend (`name`, plural) and its tooltip (`kind`, what one such place is). Blips are `{ x, z, color, size, edge, cat, icon, label, kind }` pushed by a system's `blips(out)`; `cat` is the legend's kind (waypoint, objective, mycar, mission, race, taxi, garage, gunshop, dealer, shop, property, card, police, other), `icon` one of pin, flag, star, car, taxi, wrench, target, wheel, bag, house, card, shield, cross, plane, boat, bike, dot (or a function given as `draw`), `label` the place's name and `kind` what it is ("Pacific Garage", "garage: repairs and upgrades"): the big map's tooltip shows both, and `game.blips()` fills either one a system leaves out from the category |
| `ui.damageFrom(angle)` | an arc round the middle of the screen where a hit came from (0 ahead, clockwise) |
| `ui.fade(on)`, `ui.pauseNote(text, bad)`, `ui.showHud(v)`, `ui.progress(f, text)` | as before |

**Keyboard and gamepad in the menus.** Arrows (or Tab) move the focus to the nearest
control in that direction; left and right change a slider or a choice and switch tabs;
Enter or Space chooses; Esc goes back. On a gamepad the d-pad or the left stick moves, A
chooses, B goes back, LB and RB switch tabs. On the big map (focus it with the arrows,
or just use the mouse) the arrows or the left stick move a pointer, Enter or A sets or
clears the waypoint, + and - or LT and RT zoom. Any screen made of the shared classes
gets all of this without code.

**The HUD.** Top: a compass strip with a pink tick for the waypoint and a gold one for
the objective. Top right: money (counts up), wanted stars (pulse when gained),
postcards, the radio, notifications. Top left: the saving mark. Bottom left: the next
turn and the distance to go, the minimap in its ring with the heading, health and
armour, the street and the area with the time. Bottom right: the speedometer with the
gear (or the weapon panel on foot). Bottom middle: subtitles, and the prompt. What the
HUD costs is under "Measured" below.

## Body shops (`web/src/game/bodyshop.js`)

**Where.** `BodyShop.place()` looks at every avenue and street of the road plan and keeps
those whose middle lies in a commercial district (by the kind of district, as the zone
classes of `world/pbr/zones.js` are made: downtown, midtown and the beach first, then the
old town's high streets, then the towns' and villages' main streets, docks and industry
last), at least 70 m from every other marker and spot and 520 m (then 380, 260) from each
other; five to eight shops (more on a bigger map), named from a list of invented names. Nothing is at a fixed coordinate, so a bigger map gets its own. Each has a ring
and a column of light on the road (the activities' geometry and materials), a sign at
the kerb, and a blip `{ cat: 'bodyshop', icon: 'spray', label, kind: 'body shop: paint,
body kits, wraps, gun finishes' }` (`ui.mapCategory('bodyshop', ...)`): a click on it on
the big map sets a route there through `game.nav` like any place.

**The screen.** Built at start-up from the shared classes (`.screen.panel` > `.panelbox
.shopbox`, `.shophead`, `.shoptabs`, `.shop .group .opts`, `.form`, `.menu.row`,
`.chip`, `.note`), so the keyboard, the mouse and the gamepad move through it as through
every other screen; the panel keeps to the right and the car turns slowly in the free part
of the picture (drag on it to turn it; choosing a front part turns the car to show its
nose, a spoiler its tail). Tabs: Paint, Wraps and stripes, Body kit, Lights and extras,
Interior and plate, Gun bench. Pointing at a choice tries it on the car; choosing it puts
it in the order, priced against the car as it came in; the line under the tabs adds it up
against your money. Buy (only if the money covers all of it), Reset, Before / after,
Leave (anything not bought is put back). Esc leaves (or leaves the plate box first).
Whatever is bought makes the car your own (`game.ownCar`, `game.carConfig`), as the
garage does.

**Hot cars.** With a wanted level, a new colour bought here takes two stars off (and the
Paint tab offers a quick respray in a new colour).

**What is saved.** `game.carConfig.look` (with `paint` and `finish` as before):

```js
{ twoTone: 'none' | 'roof' | 'bonnet' | 'lower', paint2, pearl, stripes: 'none' | 'racing' | 'centre' | 'pin' | 'both', stripeCol,
  livery: 'none' | 'sweep' | 'flames' | 'woodland' | 'digital' | 'shards' | 'fade' | 'chequer' | 'number' | 'honeycomb' | 'splash' | 'tiger' | 'bands' | 'surf' | 'halftone',
  livA, livB, livNum, kit: { front, skirts, rear, spoiler, bonnet, flares, roof, exhaust }, grille: 'factory' | 'colour' | 'mesh' | 'black', grilleCol,
  mirrors, headTint: 'clear' | 'yellow' | 'blue' | 'smoked', tailTint: 'factory' | 'dark' | 'smoked', neon, ride: -2..2, wheel: -1..1, trim, horn, plate }
```

A save without it loads with the factory look; `cleanLook()` drops anything it does not
know. `game.spawnCar(kind, x, z, yaw, { ...cfg })` dresses the car (`dressLook`) when the
options carry a `look`.

**How it is drawn** (nothing compiled in play, nothing large built in a frame):

- Paint extras are uniforms of the car's own material (`web/src/vehicles/carlook.js`:
  `uLook uPaint2 uLivA uLivB uStripeC uPearl uBox uCut uGrille uHeadT uTailT uTrim
  uLivNum`, `setLook(material, look, lookDims(model))`). The code that reads the wraps,
  stripes, two-tone, carbon look and trim sits behind `CAR_LOOK`, which `setLook` switches
  on only for a car that has something for it to do; the programs with it (own car, own
  car with clear coat, the plain one for guns) are compiled at load with the others
  (`prewarmCars`). Instanced traffic and parked cars never carry it. Grille, lamp tints
  and the pearl's shimmer colour are a few lines in every car program.
- The fourteen wraps (each seen from the side and from above), the twelve gun patterns,
  the engraving and the digits of the race numbers are layers of one `DataArrayTexture`
  (256 x 128 a layer, 42 layers) drawn by code when the first car material is made, at
  load. All of them are original.
- Kit parts (`web/src/vehicles/bodykit.js`) are grown from the model's own body
  description (`carShape`: the sections, the roof and underside lines, the sweep of the
  plan) in the generator's vertex format, in the car-body worker (`prebuild.wantKit`,
  `carworker.js`; without a worker on the main thread a few at a time), about 300 to 2,500
  triangles for a full kit. `KIT_SLOTS` lists the choices and `kitFits(id, slot, option)`
  which fit which model (no ducktail on a hatchback, no bull bar on a coupe, nothing but
  tips on a bus or a truck). `dressKit(car, pieces)` hangs them on the panels they belong
  to (splitter and bull bar on the front bumper, diffuser and tips on the rear bumper,
  spoilers on the boot lid or hatch, bonnet parts on the bonnet, the rest on the shell),
  drawn with the car's own material: they come off with their bumper, swing with the
  bonnet or the boot, are dented where the car is dented (`car.dent`), follow the
  soft-body cage (`car.setCage`) and are put right by a repair.
- Mirrors take a colour in their own vertex colours; ride height moves the body on its
  wheels (-4.5 to +6 cm, the look only); wheel size is the rim a size up or down
  (`buildWheel(..., rimK)`); neon is a soft light on the road under the car drawn with the
  shot glows' material (`weapons.fx.glows`), lit from dusk; the horn sets the two reeds of
  the car's horn (`car.hornTones`); a plate text is drawn into one of six free plates of
  the decal texture (row 15) and copied to the card alone (`renderer.copyTextureToTexture`).

**Gun finishes** (`web/src/game/gunfinish.js`): on the gunsmith's new Finishes page at
Harbor Arms and at every body shop's gun bench. Slide or receiver, frame and furniture
each in black, tan, olive drab, sniper grey, arctic white, stainless, gold, rose gold,
chrome, carbon fibre, or a pattern (woodland, desert, urban, digital, tiger stripe,
Damascus steel, engraved, hex, gradient, splash, flames, marble); scrollwork engraving on
the slide; sights in green, red, orange, yellow or blue (the dots and reticles of the
optics, and a fibre dot on iron sights); the laser in red, green or blue (the beam and
its dot too). Pointing at one shows it on the gun on show. They are kept with the gun's
parts (`Loadout.setFin(id, fin)`, saved in `att.fin`), so the gun in hand, the HUD's
outline and the weapon wheel (the finished parts drawn in their colours over the
outline) show them. A gun with a finish is drawn with a car material with `CAR_LOOK`
(compiled at load): solid finishes are vertex colours and material hints, patterns the car
shader's kind 23.

**Test.** `node web/test/bodyshop.mjs [folder]` (lite build): drives into a shop, buys
paint, a finish, a wrap, a spoiler, a front bumper and a plate, checks the car and the
money, saves, reloads the page (no start-up script touches the storage) and continues,
checks the car came back dressed, buys gun finishes at the gun bench and checks the gun
in hand; it fails if a shader program is compiled on the way. `node web/test/bodylook.mjs
[folder]` takes studio pictures of four dressed cars.

## The phone (`game.phone`, `web/src/game/phone.js`, `web/src/game/phone/`)

**T** takes the phone out and puts it away, on foot and in a car (gamepad: **hold the
d-pad up** for a third of a second; a tap is still the lights in a car and the fire
mode on foot). It slides up in the bottom right corner as an HTML overlay: a modern
handset in the look the player picks (iPhone or Samsung Galaxy, below); the game keeps running at half speed (the weapon wheel slows it to 15 %),
and the character holds a handset: both hands on it on foot, at the ear during a call,
in the right hand in front of the chest at the wheel.

| Working it | Keyboard | Mouse | Gamepad |
| --- | --- | --- | --- |
| Move the highlight | arrows or W A S D | point at it; the wheel steps it | d-pad or left stick |
| Choose | Enter | click | A |
| Back (from the home screen: put it away) | Backspace | | B |
| Put it away | T or Esc | | hold the d-pad up again |

While the phone is out it has those keys and the stick: the character stands, a car
rolls on without anyone steering, nothing fires, the wheels stay shut. It goes away by
itself when the player is hurt, arrested or down, when a mission's scene starts, and
when any other screen opens. It is **refused, with the reason on screen, where the
character wheel is refused** (the same `roster.refusal`): in the air, during a chase of
three stars or more, during a race or a taxi shift, on the shooting range, half way
into a car, in the middle of a burglary or a mini-game, during a mission
(`game.noSwitch`), and during a cab ride.

**Keys that moved.** T was "an hour earlier" (a debugging key): that is now **[**, and
**]** is "an hour later" beside Y, which still works. On the gamepad the d-pad's up
acts on release (lights, fire mode) so that holding it can mean the phone. No other
key changed.

### The looks: iPhone or Samsung Galaxy (`phone/look.js`, `phone/icons.js`)

The player picks the handset in the phone's own **Settings** app or in the game's settings
(Interface, "Phone"); it is kept with the settings (`phoneLook`, with `phoneWall`, `phoneRing`,
`phoneVol`, `phoneDark`). Real names are plain lettering; every shape, icon and wallpaper is our
own drawing (no logos).

| | iPhone (lettered "iPhone 16 Pro") | Samsung Galaxy (lettered "Galaxy S25") |
| --- | --- | --- |
| Handset | rounded titanium-grey glass slab, thin black bezel, side buttons | navy frame, squarer corners, side buttons |
| Camera | a pill at the top of the screen | a punch hole |
| Status bar | the game's time, four signal bars (fewer far from the city), a battery that runs down with play | the same, with the battery's percentage |
| Home screen | a clock-and-district widget, a grid of rounded icons four across with their names, page dots, a frosted dock of four (Phone, Messages, Maps, Spotify) | a large clock, a search bar, rounder icons, a dock of four, a three-button navigation bar |
| App screens | "< Home" / "< Back" and a large bold title | One UI style: a back arrow and a big header that takes the top of the screen |

Taking it out shows the lock screen (the wallpaper, the date and a large clock) that slides up
and away in 0.7 s; keys work at once underneath. Screens slide in from the right (an app zooms
in from the home screen) and back from the left (CSS animations). A message that arrives while
the phone is out drops a banner from the top (the HUD's notification while it is away), with the
chosen ringtone. Wallpapers: Coastal dusk, Deep water, Northern lights, Graphite, Citrus (CSS
gradients). Ringtones: three, made by the game's tone generator. Dark mode (on by default) or
light screens. The handset in the character's hand takes the look's shape and colour (its one
mesh's geometry is swapped: the Galaxy is taller and has three lenses in a row; still the guns'
material, so no new shader program). The style sheet is added once at start-up.

### The apps

Each is a small module in `web/src/game/phone/` added through the registry. The internal ids are
those of before (saves and tests use them); what the home screen letters comes from
`phone/icons.js` APP_META.

| Lettering (id) | What it does | Choosing a row |
| --- | --- | --- |
| Phone (`contacts`; `contacts.js`, `services.js`) | the other three characters with what they are doing; the three services; contacts other pieces add; recent calls | a character: their story, **Call** and the way to them. A service: see below |
| Messages (`messages`) | the inbox, newest first, unread ones marked | opens it: the text, **Set the waypoint**, Delete |
| Maps (`map`; `map.js`, `minimap.js`) | a drawn map round the player (a piece of the island's picture, the route of the waypoint as a blue line, the player's arrow, a scale), then the nearest place of each kind with its distance, then **Directions** | a place: the waypoint there. Directions: a bigger map with the route, the next turn in words and the distance; End the route |
| Uber (`uber`; `rides.js`) | a small map with the cab coming, the price ($10 and $3 every 100 m), the driver's name and car, how far | **Request a ride**: the cab of services.js |
| Uber Eats (`ubereats`; `rides.js`) | five dishes from made-up places with price and health; with an order, its state on a small map | an order: paid at once ($4 delivery); 22 s later a courier drives an orange hatchback from 60 to 200 m away to the kerb near the player and hands it over (or after 75 s at the latest): +30 to +75 health, a receipt. One order at a time; not during a mission |
| Instagram (`instagram`; `social.js`) | the profile (posts, followers, following) and the feed of posts with likes and townsfolk's comments (original lines) | **New post**: a photo from the gallery. Followers grow with fame (stunt jumps, missions done, postcards, the wanted level, time played) and with every post; likes come in over the next minutes of play |
| Camera (`camera`) | Take a photo, Take a selfie, the gallery | the viewfinder (below) |
| Photos (`photos`; `social.js`) | the library of photographs | one: the picture, Share to Instagram, Download, Delete |
| Spotify (`radio`; `spotify.js`) | now playing (title, artist or station, a progress bar), previous / play-pause / next / shuffle, the stations as playlists, My Music | a playlist plays through earphones wherever the character is and is the car radio's station; My Music: Add songs, Add a folder, a song's screen plays or removes it |
| Cash App (`bank`; `bank.js`) | the money, property income to collect, **Send money** to each of the other three, the last twenty sums | Send: $50 to $5,000, at once (the other character has it when played) |
| Zillow (`zillow`; `homes.js`) | owned places (a business's safe), the nearest 25 for sale with price and income | owned: Collect. For sale: details, **Buy it** (`property.buy`), Show the way. (The properties piece's own app is kept in the registry and hidden: Zillow covers it) |
| Carvana (`carvana`; `homes.js`) | the dealers' stock in three lists (everyday, premium and sports, trucks and vans) with prices | a model: five colours to buy in; paid by the dealers' own `buy()` six seconds later, the car handed over at the kerb near the player instead of the showroom's |
| Find My (`findmy`; `homes.js`) | a small map with the character's car and the other three, each with its distance | the waypoint there |
| Weather (`weather`) | now and the next six hours for the three counties | |
| Clock (`clock`; `tools.js`) | the game's time, large; alarms | Add an alarm (a game hour); an alarm on or off. An alarm rings (the ringtone, a banner or a toast) when the game's clock passes its hour, every day; saved with the phone |
| Settings (`settings`; `tools.js`) | the model, the look, wallpaper, dark mode, ringtone, volume | each changes at once and is kept |
| Jobs (`jobs`) | the nearest activity or job of each kind | the waypoint there |
| Stats (`stats`) | **Save now**, progress, each character's numbers | Save now |

**Messages that arrive by themselves.** A mission or heist that has opened and has not
written yet sends a text from whoever gives it ("Odile Fairweather: I have work: Four
Strangers. ...") with the way to its start marker: one text every 24 seconds at most,
the story first, so that a new act does not send nine at once (`missions.available()`,
`missions.info(id)`, `missions.startOf(def)`; a mission that ends asks for the next one
six seconds later through `missions.on('done')`). After two and a half minutes of play,
then every four to five minutes, "Meridian Life" sends a tip about something within
900 m that has not been tried (from `activities.map.sites`), not during a mission, an
activity or a chase, and no more while three tips are unread. The services send
receipts. Every message raises the HUD's mark under the radio ("2 new messages T"), a
count on the Messages icon, a notification (`ui.toast`) and a buzz (two short low
tones, and the gamepad's rumble where the browser has it). Forty messages are kept.

**Harbor Cabs.** On foot, not wanted, not in a mission: a taxi (a real car driven
along the roads by the missions' driver, `missions/actors.js` `MissionCars`) starts 70
to 190 m away and pulls up at the nearest kerb (a few metres along from any car that
already stands there, the player's own for one); after 70 seconds it is put there if it
could not get through. On top of the route follower a cab minds what is in front of it
(`services.js` `mind`): it holds back behind traffic and steers round a car that stands
in its lane. Beside it **E** gets in (F would be stealing it, as with any
car): the player is in the cab and the phone asks "Where to?": **Pick a place on the big
map** (the pause menu's map: the next click is the destination, snapped to the nearest
road within 600 m), the waypoint, home, or the nearest place of each kind. The next
screen shows the distance by road (`nav.routeTo`) and two prices: **Ride there** ($10
and $3 for every 100 m, paid on arrival) or **Skip the ride** (half as much again: a
fade, and the cab is there). If the way leads back the way the cab came, it is turned
round in its road at once (a cut) instead of turning in the street. During a ride the
camera follows the cab, **Space** skips
the rest for the same surcharge and **F** gets out early for the part driven (at least
$10). A cab that is stuck for 25 seconds takes the short cut at no extra charge. The
player gets out on the kerb side, pays, and gets a receipt; the cab drives off and is
removed 150 m away. Backspace on "Where to?" (or putting the phone away) gets out
again; a cab nobody boards leaves after 75 seconds.

**Kerbside Recovery** ($90): seven seconds later the character's own car stands at the
nearest kerb, seven metres along from the player. Refused when it is within 30 m,
while sitting in it, when wanted, in a mission, or without the money.
**Meridian Ambulance** ($150): five seconds later health is 100. Refused when not
hurt, when wanted, or without the money. Each refusal is said on screen. A service
called by a character who is switched away from before it arrives does not come and
is not charged. A waiting cab does not take a wanted player either.

**The camera.** "Take a photo" or "Take a selfie" turns the phone's screen into a
viewfinder: the HUD and the phone hide, four corner marks and a line of help show, the
view goes to the eyes on foot. The mouse (or the right stick) looks round; the wheel,
W and S (or the d-pad's up and down) zoom from 1x to 5x; **F** (or left and right)
turns the lens to the character's face: the camera stands 0.85 m in front of the head
and the mouse moves it round a little, the arm reaches out with the phone. **Enter**
or a **click** takes the picture: the frame is drawn once more and copied off the
canvas (the HUD is HTML and is not in it) as a JPEG 960 pixels wide for the gallery
and the Download button and one 256 wide for the save. The last twelve are kept in
memory; the small copies go into the saved game while all of them together stay under
200 KB (about 6 to 12 KB each, so normally all twelve), and after a load the gallery
shows those small copies. Backspace leaves the viewfinder.

**The weather app and the simulation.** The HUD's line under the clock runs a copy of
the weather six hours ahead every four seconds (`weather/forecast.js`,
`sim.forecast`). The app does one such run for all three counties together (one
`sim.fork()`, 24 quarter-hour steps, three samples each, at a point in the middle of
each county's roads) when its screen opens and again every thirty seconds while it
shows (an hour of the game's day): far less often than the HUD's line, and not at all
otherwise.

### For other pieces

```js
game.phone.addApp({ id, name, icon, open(el) })   // icon: a short text or an inline SVG string. open(el) fills the
    // phone's screen element; what can be chosen is a `.ph-item` (phone/kit.js: row(parent, { title, sub, right,
    // icon, pick() })) or a plain <button>. It may return a function to call when the screen is left, or
    // { close(), tick(), key(code) }: tick is called twice a second while the screen shows, key gets a key
    // first ('ArrowUp' ... 'Enter', 'Backspace', 'WheelUp', 'WheelDown') and returns true if it took it.
    // badge(): a number on the icon. An app with the id of one that exists replaces it.
game.phone.notify({ from, text })                 // a message in the inbox with a toast and a buzz; { wp: { x, z, label } }
    // makes opening it offer the waypoint; { quiet: true } no toast
game.phone.addContact({ id, name, role, call() }) // listed under "Others" in Contacts; call() runs when it is rung
game.phone.push(title, render)                    // a screen on top of the app's own (Backspace leaves it)
game.phone.render()                               // write the screen showing again
game.phone.show(appId) / hide() / isOpen / refusal()
game.phone.pay(amount, why)                       // take money and name it in the bank's list
```

Optional links, each guarded: `game.property.list()` / `collect(id)` (the Bank).
Classes for an app's own markup: `.ph-row` (`.ph-what` with `b` and `span`,
`.ph-right`), `.ph-head`, `.ph-note`, `.ph-text`, `.ph-block` with `.ph-kv` rows.

### How it is built

`phone.js` is the handset: the registry, the stack of screens (home, an app, screens
on top of it), the highlight, the keys (a `keydown` listener that acts at once, so
that it does not depend on the frame rate), the mouse, the gamepad, messages, the call
log, the bank's list, the saved state, and the hooks: `game.frame()` calls
`phone.frame(dt, input)` first thing (T, Esc, the reasons to put it away, taking the
controls, the slow-down), `game.updatePlay()` calls `phone.lens(camera)` after the
camera is placed (zoom, the selfie), and it is one of `game.systems` (`update`: three
timers). It wraps `ui.setMoney` (where the HUD is told the sum every frame: a change
that is not a change of character is a line for the bank, named after what the game is
doing: the shop that is open, the mission, a job, the district), `weapons.armed` (no
gun in the hand that holds the phone), `weapons.damagePlayer` (hurt: away),
`people.handsHook` (the handset and the arms), `input.onLockLost` and `game.onStart`.
The handset in the hand is one mesh of two boxes in the guns' shared material
(`gunMaterial()`, compiled behind the loading screen), given to the figure as
`fig.held` with the `text` or `phone` upper-body clip on foot and a hand target at the
wheel: the public figure surface, so it is the same code for the lite build's block
figures and the full build's skinned humans.

**Saved** as the top-level key `phone`: `{ v, id, ear, told, tips, msgs, calls,
ledger, photos, insta, alarms }` (insta: the follower boost and the last four posts' small
pictures, under 80 KB; alarms: [hour, on]) (messages with their read marks and waypoints, the call log, the
bank's list, which missions have written, the earphones, the small photographs). A
save without it, or with rubbish in it, loads with an empty phone.

### What it costs

Measured by `web/test/phone.mjs cost` in the lite build with software rendering
(script time of the phone's own code, a frame; the picture's numbers from
`renderer.info`):

| State | Script time a frame | Draw calls | Shader programs | HTML written |
| --- | --- | --- | --- | --- |
| Put away | 0.2 to 0.4 microseconds (`frame`, `update` and the hands' hook together, the mean of 20,000 calls) | none | none | nothing, except the HUD's "new messages" mark when the number changes |
| Out, on the home screen | 0.5 to 0.8 microseconds | one for the handset where the figure is drawn; on foot with a gun in hand it takes the gun's place, so the total does not change (98 and 98 measured) | none: the handset uses the guns' material. 109 programs on the title screen, at the start of play and after the whole test | the screen once when it opens; the clock when the minute changes |
| Out, on Map | 4.3 microseconds since round 6 (2.6 to 3.1 before: the drawn map is redrawn once a second as well as the nearest of each kind) | the same | none | the distances that changed and the small map, once a second |
| Out, on Messages | 0.2 to 0.5 microseconds | the same | none | the list again when a message arrives |
| Weather's screen | 2.7 to 5.2 ms when it opens and every thirty seconds while it shows (one run of the simulation ahead for three counties, 21 small pictures); the HUD's own line is 0.06 to 0.12 ms every four seconds | | | the whole screen each time |
| A photograph | the frame is drawn once more and two JPEGs are made: about one frame's time, once (not measured on a real graphics card) | | | |

A laptop is several times slower than the build machine these numbers are from: put
away the phone still costs well under a hundredth of a millisecond a frame there.

Nothing is allocated per frame in either state (`frame()` and `update()` work on
numbers; the lists the apps show are built when a screen opens, and Map rebuilds its
distances once a second while it shows). The HTML is written when a screen opens and
then only where a value changed, twice a second at most (the clock, Map's distances,
the Bank's balance); nothing is written while the phone is away except the HUD's
"new messages" mark when the number changes.

### Test

`NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/phone.mjs [part ...]`
(parts: screens, messages, contacts, services, cab, camera, radio, apps, close, pad, save,
cost; all of them when none is named; about five minutes: the game runs without drawing between the pictures). It works the phone with
real key presses, real mouse moves, clicks and wheel steps and a stand-in gamepad, and
writes a picture of every screen to `web/test/shots/wip_phone_*.png`. It checks: T in
the car and on foot, the grid and every app with the arrows, WASD, Enter and
Backspace; the waypoint from Map with the keyboard and from Jobs with a click; a
message's badge, toast, buzz, read mark and waypoint; the first mission's text and a
tip; a call (the line, the subtitle, the log, the handset at the ear); the mechanic
and the ambulance with their fees, receipts and refusals; the cab from the call to the
kerb, E, a click on the big map, the fare, the ride, Space, the payment and the
receipt; the viewfinder (free look, zoom, selfie, Enter, a click, a picture that is
not blank, the gallery, a real download); the radio on foot; Backspace, Esc, being
hurt, a mission scene and two refusals; the gamepad; Save now, a reload of the save,
and saves without a phone or with rubbish in it; and the cost.

Round 6 measured again (`phone.mjs cost`): put away 0.23 microseconds a frame, out on the home
screen 0.70, on Messages 0.46, 71 draw calls put away and out, 111 shader programs before and
after (the looks are CSS; the handset's geometry is swapped, its material is the guns'). The
`apps` part works Uber Eats (order, courier, health, receipt), Cash App (sending $100), Zillow
(buying), Carvana (the car at the kerb), Find My, Instagram (a post, followers), an alarm and
the look from Settings.

### Not done, simplified, not verified

- Round 6: the lock screen does not ask for anything (it slides away by itself, like a face
  unlock). The Uber Eats courier is the missions' simple driver; one that cannot get through
  hands the food over after 75 s all the same. In the test the kitchen's wait and the drive
  were shortened. "Add a folder" works where the browser offers folder picking; on a gamepad the
  file picker cannot open (browsers open it only on a key press or a click). My Music plays what
  the browser can decode (MP3, M4A/AAC, WAV, Ogg, Opus, FLAC in Chromium; Safari has no Ogg).

- The cab is driven by the missions' simple route follower with a little care added
  (it holds back behind traffic and steers round a standing car). It does not read
  traffic lights itself (it stops at one only behind traffic that has stopped), it cuts
  corners, and it can still get wedged: after 25 seconds it takes the short cut. It
  does not cross water: a destination that no road reaches is refused, one across
  water is reached by the skip.
- In the cab nobody is drawn inside (the player's figure is hidden for the ride).
- A character who is rung says one line; there is no conversation and no meeting up.
- What a sum in the bank's list was for is worked out from what the game is doing when
  the money changes (a shop, a mission, a job, the district), not told by the system
  that paid or charged it.
- The phone is refused during a whole mission (the character wheel's rule), so the
  camera app is no help with a mission's photograph step.
- The full build (skinned humans) was not built here: the asset pack is not in the
  repository. The handset uses only the public figure surface, but how it sits in a
  skinned hand has not been seen.
- Nobody has listened to the calls or the buzz; the spoken line was checked as queued
  with its subtitle.
## Social media, viral clips, the news and fame (`game.social`, `web/src/game/social/`)

**People film what you do.** When the player does something wild where townsfolk can
see it, one to three people 6 to 50 m away (with nothing in the way) stop, turn to it and
hold a phone up (the upper-body clip `film`, a handset in the right hand), and the first
of them says something in their own voice (`audio/speech.js`; the lines are in
`social/text.js`). A few seconds later what they filmed is a **clip** in the feed.

| What happens | How it is noticed | Kind |
| --- | --- | --- |
| The player's car hits another hard | `game.onCarHit`, impact over 9 | crash |
| The player's car stops dead against something | its speed drops by more than 9 m/s in a frame from over 14 m/s | crash |
| A jump | the player's car or bike off the ground for more than a second at over 12 m/s | stunt |
| An explosion | `destruction.blast` with 300 kJ or more (grenades, pumps, cars going up, the helicopter's wreck) | explosion |
| Gunfire | `police.crime` 'shots', 'shootped', 'shootcop' | shootout |
| A police chase going past | two stars or more, over 14 m/s, a patrol car within 70 m | chase |
| A fight | `crimes.report('assault')` (and a killing with a victim) | fight |
| A car set alight | `crimes.fire.igniteCar` | carfire |
| A helicopter brought down | `crimes.response.heliDown` | helidown |

The same kind makes a clip at most every 12 s, and any clip at most every 5 s. Other
pieces can call `game.social.incident(kind, pos, { weight })`.

**The rolling record and the replay** (`social/replay.js`). Ten times a second the last
twelve seconds are kept in one preallocated ring: the camera, the player (where, which
way, on foot or which car), the eight nearest vehicles (position and rotation) and the
sixteen nearest townsfolk (position, heading, how far down, speed, what they are doing).
No video is captured during play. A clip is a copy of the ring (about 90 KB, the newest six
clips keep theirs). Opening a clip holds the game (state `modal`) and plays the record
back in the game's own renderer: every frame the vehicles' visuals, the townsfolk and the
player are put where the record says (interpolated), the camera stands at a phone's height
in front of the filmer, follows what happened with a hand's shake and zooms with the
distance, and an HTML phone frame (9:16, the rest of the screen darkened) shows the
filmer's `@username`, the caption, the likes climbing, the views, the comments coming in
and a progress bar. **Space** pauses, **Left/Right** seek two seconds, **R** starts again,
**Backspace**, **Enter** or **Esc** go back (to the Feed app, if that is where it was
opened). On closing, everything is put back. The first time a clip is watched, the frame
just after the moment is taken as its picture (108 x 192 JPEG, about 4 to 7 KB). A clip
from a saved game has no record: the viewer shows its still picture and says so.

**The feed** (the phone's **Feed** app, `social/feedapp.js`; added only when the phone has
no app with the id `instagram`, which then reads `game.social` instead). At the top: the
fame level, followers, how many to the next level and a bar; **Post a photo** (one of the
camera app's photographs, with one of three captions). Under it the posts, newest first,
each with its picture or a mark of its kind, `@user`, a badge (CLIP, LIVE, BREAKING, YOU),
the caption and the likes (written again twice a second). Enter on a clip plays it; on
anything else it shows the picture, the text, likes, views, the time, the place and the
comments.

| Post | From | When |
| --- | --- | --- |
| Clip | the filmer's username (made from who they are, the same each time) | a filmed moment |
| Photo | the player (`@mara.mia` and so on, by character) | Post a photo |
| Town | a townsperson | every 25 to 55 s: the weather as it is (clear, cloud, rain, storm, fog), food spots, traffic, events, nightlife (after dark) |
| LIVE | a streamer | while one is streaming |
| BREAKING | channel9news | a news report |
| Fan, milestone | a fan, the player | a selfie; a new fame level |

**Likes, followers, fame.** A clip's likes are set by its kind and how big it was (and the
fame already had); they climb over two to three minutes (most in the first), the views
with them, and bring the clip's followers as they come (a crash about 200, an explosion
about 380, a helicopter down about 600). A mission done brings 250 or more and a post about
it. Followers make the level:

| Level | Followers | What changes |
| --- | --- | --- |
| 0 Nobody | 0 | |
| 1 Local face | 500 | a sponsor sends $500 |
| 2 Known around town | 2,500 | townsfolk recognise the player now and then (every 18 to 40 s on foot): they stop and film; $2,000 |
| 3 City celebrity | 10,000 | some walk over and ask for a selfie (**E**: a post by the fan, followers); club doormen let the player in free; $6,000 |
| 4 Viral star | 40,000 | a patrol car within 55 m knows the player whatever they wear; a chase takes a third longer to shake off; $15,000 |
| 5 Household name | 150,000 | $40,000 |

The sponsors are the game's own local businesses (`data/brands.js` LOCAL), each writing a
text through `game.phone.notify` with the money.

**Streamers.** Every 70 to 140 s, if none is live, a townsperson 15 to 55 m away stops and
streams: a phone on a stick held out (the clip `stream`), a LIVE post with a title and a
viewer count that grows, lines to the chat every 7 to 12 s while the player is within
28 m (and to the player when they are near and known). Something wild within 45 m: they
react ("Clip it!"), the viewers jump, and their view is a clip too. The stream ends after
90 to 150 s or when they are disturbed; the post then says "(was live)".

**The news** (`social/news.js`). A big enough event (an explosion, a helicopter down, a
chase of three stars, a shoot-out with someone hit, a crash of weight 2.4, a car fire of
2.2) makes a Channel 9 report 16 to 24 s later (at most one every 100 s):

| What | How |
| --- | --- |
| BREAKING post | "BREAKING: EXPLOSION ROCKS ..." with the clip's picture when there is one, a notification |
| Television | for five minutes the television nearest the player in the building they are in (homes, hotel rooms, and now a set on a wall of every bar: `floorplan.js` vbar) shows it: the frozen frame (or a studio picture), LIVE, the channel's mark, a red BREAKING band, the headline and a yellow ticker that scrolls. One plane with a 512 x 278 canvas over the set's screen, redrawn eight times a second only while it is there |
| News helicopter | for an explosion, a helicopter down, a chase or a shoot-out: the police helicopter's own model and code (`crime/response.js` `buildHeli`, `heliTest`, `heliSmoke`, `updateHeliWreck` on an object of its own), white and red, no searchlight. It flies in from 330 m, circles the scene 48 m out and 58 m up (over the player during a chase) for 80 to 130 s and leaves. Bullets and blasts reach it through the police helicopter's own tests (wrapped: the nearer of the two is hit); 900 hit points; shot down it smokes, falls, burns ("News helicopter down!") and is a crime |
| News van | for an explosion, a helicopter down, a car fire or a big crash: a white van driven along the roads by the missions' driver (`missions/actors.js` MissionCars) parks at the kerb near the scene and leaves after a while |

**Saved** as the top-level key `social`: `{ v, followers, peak, nextId, posts, news }`:
the last 50 posts (kind, user, text, likes, views, comments up to eight, place, time,
the picture as a small JPEG data URL while all of them stay under 260 KB), followers, the
highest level reached (the sponsors come once a level) and the report the televisions are
showing. A save without it loads with an empty feed; rubbish in it is skipped.

**For other pieces:**

```js
game.social.feed()                       // the posts, newest first: { id, kind, user, text, likes, views, comments, pic, mine, live, hasReplay, ago() }
game.social.post({ text, pic, user, kind })   // a post (the player's own when no user)
game.social.open(postOrId)               // play a clip in the viewer (or show a post's picture)
game.social.on('post' | 'fame' | 'like' | 'news' | 'changed', fn)   game.social.off(name, fn)
game.social.fame                         // 0 to 5;  .followers, .levelName, .handle
game.social.incident(kind, pos, { weight })   // something wild happened here (kinds in social/text.js KINDS)
```

An Instagram app of the phone's piece is given `app.social = game.social` (and
`app.useSocial(game.social)` is called if it has one); the Feed app is then not added.

**What it costs.**

| What | Cost |
| --- | --- |
| The rolling record | a sample (24 things, the camera, the player) 0.005 ms on the build machine, ten a second: under 0.001 ms a frame at 60 fps; the whole system's update 0.001 ms a frame (`social.mjs cost`, 2,000 calls each); a laptop several times slower is still far under the 0.2 ms bar |
| Filmers, likes, the town, fans, streamers | timers twice a second, a few people at most; no allocation per frame |
| Handsets | up to four small meshes in the guns' material and one stick, drawn only in a hand: no new shader program |
| News helicopter, television plane | made while the game loads (compiled in the warm-up frame), drawn only while there |
| A clip | about 90 KB of memory while its record is kept (six at most) |
| The replay | the game is held: a normal frame's drawing, the posing of up to 24 things |

**Test.** `node web/test/social.mjs [crash replay photo fame news save cost]`: see the table in "The test".

**Not done, simplified, not verified.**
- The replay shows what the record holds: vehicles near the player, the townsfolk, the
  player and the camera. Traffic cars that never woke, fire, smoke, debris, the
  explosion's flash and the sound are not replayed (the fire and smoke show as they are now).
- The player at the wheel is seen in the replay only when they are still in the same car;
  on foot now and driving then, the figure is hidden (they were inside the car).
- A clip's picture is taken the first time it is watched (rendering one during play would
  cost a frame); until then the feed shows a mark of its kind. (Needs Discussion)
- The televisions show the news only in the building the player is in, on the furniture
  sets of the interiors; the sets of buildings that are not open are not drawn at all.
- A fan who comes over for a selfie glides at walking pace to the player (the pavement
  walker cannot walk anywhere else); the selfie is a post without a picture.
- Nobody has listened to the lines; they were checked as queued like the other townsfolk's.
- The full build (skinned humans) was not built: how the handset and the stick sit in a
  skinned hand has not been seen.
- The Instagram app of the phone's piece is being made at the same time; how it shows
  clips (and whether it calls `game.social.open()` for the replay) is up to it. (Needs Discussion)

## Clothes, barbers and tattoos (`web/src/game/style.js`)

Clothes shops in four price bands, barbers and tattoo parlours in all three counties for
the four who can be played; what each of them owns and has on is theirs, is saved, and
goes with them through switching, mission scenes, the character wheel and the save
slots.

| File | What it does |
| --- | --- |
| `styledata.js` | the catalogue: 132 items (their shelf, band, price, cut and colour), what each character starts in, the barber's lists, the names of the shops, what unlocks what. Plain data |
| `stylesites.js` | where the shops are, by rule from the plan (`planStyleSites`). Plain data |
| `tattoos.js` | the 46 designs as paths drawn by code, the nine places on the body, and the painting of a character's layer of ink |
| `style.js` | what each character owns and wears (`game.style`), the look both kinds of figure draw, the shops' markers, rooms and keepers, the screen with its camera, the wardrobe, saving |

**Where** (`stylesites.js`). Each kind of shop has the kinds of district it belongs in
(best first), how many a county gets and how far apart they are kept; the roads with a
pavement in those districts are tried in a fixed scrambled order. Nothing names a
coordinate, the same plan gives the same shops with the same ids (`clothes1_0_2`,
`barber_1_0`), and placing them takes under a millisecond... (see Cost).

| | Meridian | Brightwater | Cedar Fork |
| --- | --- | --- | --- |
| Penny Rack (discount) | 3 | 2 | 1 |
| Marlow Lane (the high street) | 4 | 3 | |
| Atelier Solenne (designer) | 2 | | |
| Stump & Saddle Outfitters (outdoor and work wear) | | | 3 |
| Barbers (Clip Joint Barbers, The Fade Room, Razor & Tide ...) | 4 | 3 | 2 |
| Tattoo parlours (Inkwell Tattoo, Black Gull Tattoo, Needle & Tide ...) | 3 | 2 | 1 |

33 shops. On the maps: three new kinds for the legend (Clothes shops, Barbers, Tattoo
parlours), each place with its name and what it is in the tooltip. Each shop is a ring
and a column of light at a door: E opens it. When the buildings round a shop are known
(the interiors' registry), the nearest that suits (a shop front first; never the
player's home, never a building the crimes or another shop have a use for) becomes the
shop: lettering over the door, the ring moved to the door, and inside it a real room
(`world/interiors/floorplan.js`: `clothesshop`, `barbershop`, `tattooshop`) with a
counter, a till and a keeper who looks at you and talks, rails of clothes, shelves of
shoes and a mirror; barber's chairs before mirrors; tattooist's couches and boards of
designs (six new kinds of furniture in `interiors/props.js`, drawn by the furniture's
one material). The counter, the rails, the chairs and the mirror open the same screen as
the door (the rails at their own shelf; the mirror opens what you have with you). Where
no building can be the shop, the door marker and the screen are all there is.

**The screen.** The panel stands at the right; the character stands in the rest of the
picture, looking straight ahead as into a mirror, hands empty, and the camera goes
round them: drag with the mouse (the wheel comes closer), or the right stick. It turns
by itself to what is being chosen (shoes: down at the feet; a hat: the head; a tattoo:
that arm, the back). Indoors it comes in rather than go through a wall. Choosing a
thing tries it on at once; the line under the list adds up what is not yours yet; Buy
pays for all of it and it is on; Put back undoes the choices; Leave (or Esc) puts back
whatever was not bought. What is bought is owned for good.

**Clothes.** Eight places on the body: top (T-shirts, vests, long-sleeved tops, shirts,
striped shirts, jackets, gilets, suit jackets, overalls), legs (trousers, shorts, and
for Mara and Lena skirts, leggings and denim shorts), shoes (canvas shoes, trainers,
running shoes, loafers, leather shoes, boots), hat (caps, beanies, fedoras, hard hats, a
crash helmet), glasses (glasses, sunglasses), bag (backpacks, shoulder bags), mask
(bandanas, face masks, a balaclava) and gloves. 132 items: Penny Rack 27 ($3 to $34),
Marlow Lane 48 ($14 to $160), Atelier Solenne 25 ($240 to $2,400), Stump & Saddle 32 ($6
to $180). Six are on the shelf but not sold until earned: the gold-trimmed trainers
(three race medals), the crash helmet (five stunt jumps), the burgundy velvet jacket
(three missions), the white tuxedo jacket and trousers (a heist), the balaclava (a
robbery or a burglary). Mara and Lena cannot take the top off; Dez and Tomas can, at
the wardrobe.

Everything is built from what the people already had, so that every item shows on both
kinds of figure:

- *The skinned people* (the full build). The four are now one shape each with a row in
  every outfit of the pack they may wear (the eight men's cuts; Mara and Lena the four
  women's as well), all six pairs of shoes, the fedora and every hat, pair of glasses,
  bag and mask of `props.js` (three new ones: a bandana, a face mask, a balaclava),
  built once while the game loads. The fifteen copies of them that the old wardrobe
  needed are gone. A top says which cut it is (a mesh of the pack) and its colour; the
  legs their colour; the pack's meshes are a top and a bottom in one, and each of their
  texture's pieces is top, bottom or sock by where it sits on the body (before, a pair
  of trousers was coloured like the shirt down to the knee). Short sleeves, vests,
  gilets and shorts are sleeves and legs *worn shorter than they were cut*: the cloth
  beyond is not drawn (`vMask.w` holds how far along the arm or leg the cloth is, an
  instance value says where it ends), and the body's rows are marked again with what
  the clothes now cover (`Humans.redress`: only the hidden-under-clothes bit of the
  character's own rows changes; the rows go to the card by themselves with
  `renderer.copyTextureToTexture`, 0.25 MB for a body, not the whole 26 MB texture).
  Changing clothes builds nothing and compiles nothing.
- *The figures of blocks* (the lite build). `look.style.blk` says what to add to the
  blocks: sleeves of three lengths, an open jacket over what is under it, a suit's shirt
  and tie, a bib, a collar, stripes, shorts of two lengths, a skirt, boots, six kinds of
  hat, glasses and sunglasses, a backpack or a shoulder bag, a bandana, a mask, a
  balaclava, gloves, sixteen cuts of hair, stubble, moustache and beards, and patches
  of ink (`Figure.styledBlocks`). All of it instances of the one box, as before.

**The barber.** The sixteen cuts of `hair.js`, sixteen colours (twelve natural, pink,
electric blue, green, purple), for the men clean shaven, light and heavy stubble, a
moustache, a goatee, a short and a full beard, and four shapes of eyebrow (they take
the hair's colour). On the skinned people the strands of the head are grown again
(`Hair.restyle`: the guides of that one head, 64 KB sent to the card; a hat or a
balaclava changes it too); on the blocks the cut is its own set of blocks.

**Tattoos.** 46 original designs drawn by code as paths in a box of 100 by 100: eight
bands, six sleeves of pattern, 32 pictures (anchor, ship's wheel, compass rose,
lighthouse, swallow, snake, koi, wolf, butterfly, shark, stag, rose, lotus, laurel,
palm, waves, sun, moon and stars, mountains, lightning, flame, dagger, skull, spade,
dice, heart and arrow, key, feather, hourglass, crown, diamond, crossed arrows). No
words, nobody's emblem. Nine places: the upper arms, the forearms, the chest, the back,
the neck and the calves; bands go round a limb or the neck, sleeves cover an arm or a
calf, pictures go anywhere. $90 to $450; removal $150. On the skinned people a
character's ink is one layer of a texture array in the layout of the skin's own
texture (`Humans.inkArr`, four layers of 512 x 512, or 1024 with the 1024 skins): for
each place the design is laid on the base body by a simple projection (round the limb,
flat on the chest or the back) and painted into the layer triangle by triangle
(`tattoos.js bakeInk`, a few milliseconds when a tattoo changes), and the skin's shader
reads the layer where it shades skin. One more texture read in the program the skin
already had: no program per person, nothing compiled in play. Gloves are the same ink,
opaque, over the hands. Ink shows where skin shows: a chest or a back with the top off
(the screen takes it off while a chest or a back is chosen), an upper arm below a short
sleeve, a calf below shorts. On the blocks a tattoo is a patch, a band or a sleeve of
ink colour on its block.

**The wardrobe** (`game.style.openWardrobe()`). E at a character's home (and for other
code: a safehouse): everything owned, by shelf; choosing a thing puts it on at once, for
nothing. "Outfits": what is on saved under a name (twelve at most), put back on in one
press. The eight whole outfits of the second-hand clothes shops (`crime/record.js`,
Threadbare, Pier Outfitters, Second Skin: unchanged, still the quickest way out of a
description) hang there too and go over everything else.

**Who wears what.** `roster.lookOf(c)` asks `game.style.dress(i, look, outfit)`, which
writes the fields the older code reads (`shirt`, `pants`, `sleeves`, `shorts`, `shoes`,
`hair`, `hairStyle`, `hat`: the police's description of the player still goes by shirt
and trousers, so new clothes shake it off as an outfit did) and `look.style` for the
figures. So the played character, the three who are met in the street, mission scenes
and the character wheel's small figure all show the same things, and the save slot's
line says them ("Mara Vance (midnight tailored jacket, stone chinos, white cap)").

**Reactions.** A keeper says a line as you come in (`audio/speech.js`, or a line of
text when there is no sound): a greeting, a remark when what you have on cost $2,000 or
more, a word about a covered face. With a mask on and stars, the police's clock for
losing interest runs at three fifths of its speed (and a notice says so once).

**Saved** as `style` in the save: per character `owned`, `worn` (one id per place, or
none), `hair` (`style`, `color`, `beard`, `brow`), `tats` (place: design) and `sets`
(name, worn). Anything a save names that is not in the catalogue is left out; a save
without `style` starts each of them in their own clothes, hair and no ink.

**For other code.**

```
game.style.openWardrobe(title)        the wardrobe of the played character (false if not on foot, in play)
game.style.open(site, shelf)          a shop of game.style.sites
game.style.sites                      [{ id, kind: 'clothes' | 'barber' | 'tattoo', band, name, x, z, county, district, place }]
game.style.chars[i]                   { owned: Set, worn: { top, legs, shoes, hat, glasses, bag, mask, gloves }, hair, tats, sets }
game.style.apply(i)                   after changing any of it by hand: the figures are made again
game.style.worth(i)  describe(i)      what they have on: its price, a few words
look.style                            { mesh, top, bottom, sleeve, leg, bare, shoes, shoeColor, props, hat, covered, hairStyle, hairColor, beard, stubble, brow, ink, blk }
```

**Cost** (`node web/test/style.mjs`, and measured by hand with the lite and the full
build, Low, software rendering on the shared build machine):

| What | Before | With this piece |
|---|---|---|
| Shader programs, lite build | 112 | 112 (none compiled by a shop, the barber, a tattoo, the wardrobe or a reload) |
| Shader programs, full build | 127 | 127 (the ink is one more sampler in the skin's program, compiled with it at load) |
| Draw calls for the 33 shops | 0 | 2 when on foot near one (all rings in one call, all beams in one), 0 otherwise |
| Draw calls, lite, standing by a shop | 60.1 with the markers hidden | 60.0 with them (the difference is lost in the street's own changes) |
| Draw calls, lite, hat + glasses + bag + mask on | 61.0 without | 61.9 |
| Script each frame (`style.update`) | 0 | 0.004 ms |
| A look worked out again after a change | - | 0.014 ms; 0.004 ms while nothing changed (kept) |
| A change of clothes, lite | - | 0.0 to 0.6 ms in the frame it happens; ink 0.2 ms, a haircut 0.1 ms |
| Building the people at load, full build | 1.6 to 1.9 s, 115 shapes, 63.9 MB of shape rows | 1.4 to 1.5 s, 100 shapes, 60.7 MB (the fifteen wardrobe shapes are gone: each of the four is one shape now) |
| Pieces drawn for people, full build | 54 | 57 (bandana, face mask, balaclava) |
| Hair data, full build | 7.7 MB | 7.3 MB |
| Ink texture, full build | 0 | 5.3 MB (four layers of 512 x 512 with their smaller copies, one per character; 1024 at High and Ultra) |
| Textures, lite | 47 | 48 |

Not measured: the draw calls and the time of a change of clothes in the full build during
play (the measuring run was stopped twice by the machine running out of memory while
other work ran beside it). The full build's own test passed with 127 programs before and
after.

**Tests.** `node web/test/style.mjs [folder]` (lite build; `NH_HTML=` for the full one):
counts what was placed and what is sold; walks to a clothes shop, tries a shirt on (the
figure shows it, nothing is paid), drags the camera round, tries eight kinds of thing at
once, buys them, leaves with something only tried on; a locked item before and after it
is earned; the barber; three tattoos and a removal; the wardrobe and a named outfit; an
old outfit over it all; a mask while wanted; switching character and back; saving,
reloading the page and continuing; a save without `style`. It fails if a shader program
is compiled on the way. With a folder it takes pictures of each step.

**Not done, or short of the bar.** A top and a bottom are one mesh of the pack, so the
cut of the trousers follows the top (jeans under a T-shirt, suit trousers under a suit
jacket: the colour is the trousers' own), a skirt comes with a blouse, leggings with a
sports top and the women's denim shorts with a T-shirt, each in the colour of the top;
there is no skirt, legging or dress for Dez and Tomas. Shorts are trousers cut off
above the knee and a gilet a jacket without sleeves: the cut edge is plain. No coat is
worn over a top (the jackets are tops). A backpack's straps can cut into a chest they
were not shaped for. Ink is 512 pixels across the whole body on the lower qualities:
bold designs read, fine ones blur; at the far level of detail (the painted stand-in)
ink and gloves are not drawn. The keepers' lines are spoken by the speech synthesiser
of the page where there is one. Frame rates on a real graphics card were not measured.

## Real stores, real clothing brands and Miami (`game/stores.js`, `data/chains.js`, `data/clothing_brands.js`, `data/miami.js`)

The owner asked for real places (Walmart, Target ...), real clothes and Miami. Real names are
lettering; a store's colours are plain paint on its sign box and colour band. Later in the round
the owner approved brand marks for this private build: `data/logos.js` draws 37 of them in code
(below); nothing is copied artwork and no image file is downloaded.

| File | What it does |
| --- | --- |
| `data/chains.js` | the 18 chains: Walmart, Target, Publix, Best Buy, Apple, The Home Depot, AutoZone, CVS, Walgreens, 7-Eleven, Wawa, McDonald's, Chick-fil-A, Taco Bell, Starbucks, and the petrol stations' shops Shell, Chevron, Exxon. Each: name, sign colours, colour band, what the building is inside (shop, restaurant, petrol station shop), map kind, catalogue in dollars. The phones a store sells. The sign colours of the other real names of the sign atlas. Plain data |
| `game/storesites.js` | where the 59 stores are, by rule from the plan (county, kind of district, class of road; big boxes on avenues, at least one of every chain), like the clothes shops. Plain data |
| `game/stores.js` | `game.stores`: the rings at the doors, the blips, binding a store to a building (`game.places.set`: the chain's name over the door in its colours, the room inside), the menu, what a thing bought does, the phone's look |
| `data/clothing_brands.js` | real brands over the clothes catalogue (`styledata.js` is not rewritten): brand, model and price for 96 item ids, 20 new items (Nike Air Force 1 in black, Jordan 4 and 1, Adidas Samba and Yeezy Slide, New Balance 550, Vans Sk8-Hi, Puma Suede, Supreme and Essentials hoodies, Gallery Dept, Chrome Hearts, Off-White, Balenciaga, a Moncler puffer, a Canada Goose bomber, a Louis Vuitton backpack ...), and the brand stores the 18 clothes shops become |
| `data/miami.js` | the Miami names: districts, counties, landmarks, the sea, the police, the main roads (`streetName`), Florida plates, and `miamify(text)` for the old names in any text |
| `data/miami_apply.js` | imported first by `game.js`: puts the Miami names into the missions, the story, the cast, people's and the phone's lines and the DJs' lines (strings only, never a key or an id); `installMiami(game)` does the places named while the map is built |

**What a store sells and what it does.** E at the ring at the door, or at the counter in its
room, opens the menu (the small panel, `game.panel`), by aisle. Food and drink give health back
(a Big Mac meal +45, a Publix chicken tender sub +40, a Slurpee +8, a first aid kit full health);
clothes go to the wardrobe (`game.style`); a phone (prepaid flip, Samsung Galaxy S24, Google Pixel 9,
iPhone 16 in three colours) changes the phone's case and frame (`progress.phoneModel`, saved);
tools are the crime system's (crowbar, knife, petrol can, grill lighter, spray paint, a baseball
bat); AutoZone repairs the car you came in or washes it; Walmart's and Target's clothing aisle
opens the clothes screen with Target's clothes. Prices are in dollars.

| | Miami | West Dade | South Dade |
| --- | --- | --- | --- |
| Walmart / Target / Publix | 1 / 2 / 3 | 2 / 2 / 3 | 1 / 0 / 1 |
| Best Buy / Apple / The Home Depot / AutoZone | 1 / 1 / 1 / 2 | 1 / 0 / 1 / 1 | 0 / 0 / 0 / 1 |
| CVS / Walgreens / 7-Eleven / Wawa | 2 / 2 / 3 / 2 | 1 / 2 / 1 / 2 | 0 / 1 / 0 / 1 |
| McDonald's / Chick-fil-A / Taco Bell / Starbucks | 3 / 2 / 2 / 3 | 2 / 2 / 1 / 2 | 1 / 0 / 0 / 0 |

(asked for; what fits on the map is placed: 59 on the standard map, `stores.mjs` prints them.)
On the maps: three kinds for the legend (Stores; Pharmacies and convenience stores; Food and
coffee), each blip with the store's real name, so the phone's Maps list shows them too. Every
other building with an ordinary shop, cafe or petrol station shop downstairs opens as a chain
as well: the robbery shop's name where the crimes chose it (they are 7-Eleven, Wawa, CVS and
Walgreens now), else the chain whose sign stands on its front, else one by its id. Robbing a
store works as before (`crime/robbery.js` reads the tills and keepers of the room).

**Signs.** Each chain looks the same everywhere: the sign atlas (`world/textures.js`) paints a
chain's name in its own colours (Walmart blue and yellow, Target red, Publix green ...), the
same 2048 x 3060 texture as before cut into 36 rows instead of 30, so 144 signs fit (there were
121 names for 120 places: the last one showed the first). The petrol canopies carry Shell,
Chevron or Exxon and the chain's colour band; the malls' two anchors are Walmart, Target, Best
Buy, Publix or The Home Depot; the old town's (Little Haiti's) shop fronts have one sign in two in Spanish
(Cafe Cubano, Ventanita, Farmacia, Panaderia, Bodega, Lavanderia); the neon atlas has
LAVANDERIA and CAFECITO; some signs say something else (`brands.js SIGN_TEXT`:
Miami-Dade Police; the invented burger, taco and chicken places as McDonald's, Taco Bell and
Chick-fil-A).

**Brand marks** (`data/logos.js`, the "Brand logos" setting, on by default). Each mark is a
few flat canvas shapes in the brand's colours, drawn in code: the store chains (Walmart, Target,
Best Buy, The Home Depot, CVS, Walgreens, 7-Eleven, Wawa, Publix, AutoZone, Apple, Starbucks,
McDonald's, Chick-fil-A, Taco Bell, Burger King, KFC, Subway, Dunkin'), the petrol brands (Shell,
Chevron, Exxon, BP, Texaco) and the clothes (Nike, Jordan, Adidas, Puma, New Balance, Converse,
Vans, The North Face, Supreme, Champion, Ralph Lauren, Gucci, Louis Vuitton). `logoFor(name)`
(any spelling) gives `{ id, name, draw(ctx, x, y, size) }` or null; `logoCanvas`,
`logoDataURL` and `drawLogo` for other code (the phone's icons, the real quarter's shops).
Where they show: on a white badge beside the name in the sign atlas (every shop front, the
malls' anchors, the petrol canopies and their pole signs; drawn once at load into the same
texture: no draw call, no texture more), at both ends of a store's board over its door, in the
store menu's header, beside a brand store's name and beside every branded item in the clothes
screen, and as the blip of every store and brand clothes shop on the maps and the phone's map.
Off: lettering only (the sign atlas at the next start, the rest at once). Not done: marks
printed on the clothes the people wear (there is no print or texture path on the clothes: they
are plain colours; adding one is the people models' work).

**The hook for the building pieces.** A building a store takes gets `chain` (the chain's id)
and `chainBand` (its colour) on its record (`interiors.reg.rec(id)`, the `world.content.boxes`
entry), and `interiors.reg.special.get(id).chain`. `game.stores.chainAt(x, z)` gives the chain
of the store nearest a point. Building geometry is not changed by this piece.

**Clothes.** The clothes keep their ids (saves load); the name is now brand and model
("Nike Air Force 1 '07 (white)", "Jordan 4 Retro (fire red)", "Gucci Tailored Jacket
(midnight)"), and the brand sets the price: luxury is dear (Gucci, Louis Vuitton, Balenciaga,
Chrome Hearts, Off-White, Moncler, Canada Goose: $390 to $4,800). The clothes shops are brand
stores: Target and Foot Locker (the discount band), Nike, Supreme, Foot Locker and Ralph Lauren
(the high street), Gucci and Louis Vuitton (designer, Miami only), Carhartt (work wear, South
Dade only). Each sells its brands (Nike: Nike and Jordan; Foot Locker: the trainer brands;
Supreme: Supreme, Stussy, Essentials, Gallery Dept; Gucci and Louis Vuitton: the luxury houses)
and, where it has them, the plain things of its band (`style.js sells`).

**Miami.** The city is Miami, the counties Miami-Dade, West Dade (Kendall, Doral, Hialeah)
and South Dade (Homestead and the Everglades edge). The six coastal districts (Coral Beach,
Palm Isles, Bayfront, Seaport, Meridian International, Founders Park) keep their names, signs,
streets and look and get no stores: a real-layout Miami quarter from map data (South Beach,
the causeways and islands, PortMiami, Downtown, Brickell, Wynwood, Little Havana) replaces them
in another piece of work, which names them. The other districts take Miami-area names that do
not clash with that quarter's: Downtown Core is Coral Gables, the Old Quarter Little Haiti, the
Boardwalk Key Biscayne, Sunset Hills Pinecrest, Pine Ridge Coconut Grove, the Rustbelt Medley,
the Airfield Tamiami Airfield, Northgate Allapattah, Foundry Row Opa-locka, Midtown Midtown
Miami, Uptown North Miami, College Park University Park, Ironworks Little River; Brightwater is
Kendall, Maple Glen Doral, Fairview Hialeah, Northshore Aventura; Cedar Fork Homestead, Amber
Fields Redland, Blackpine Forest the Everglades (all in `miami.js DISTRICT_NAMES`;
`DISTRICTS[i].old` keeps the old name). Streets: I-95, the Dolphin Expressway, Florida's
Turnpike, US-1 and US-27 on the five highways; Miracle Mile and Ponce de Leon Boulevard in
Coral Gables, NE 54th Street and NE 2nd Avenue in Little Haiti, Crandon Boulevard and the
Rickenbacker Causeway at Key Biscayne, Old Cutler Road, Krome Avenue, Mowry Drive; elsewhere
Miami's numbered grid (NW 36th Street, SW 137th Avenue ...). The sea is Biscayne Bay, the
police Miami-Dade Police, the ambulance Miami-Dade Fire Rescue, the loading screen and the save
line say Miami, the cars wear Florida plates. The look, at the same counts: the street trees of
Coral Gables (the old downtown) are all palms, hotel neon is pink, cyan and violet, the old
town's signs are half Spanish, the game's own calendar is warm all year with clearer skies (a
season named by hand keeps the old temperate one: the weather test).

**For the real quarter's shops.** `chainByName(name)` (`data/chains.js`) and
`storeByName(name)` (`data/clothing_brands.js`) take any spelling ('walmart', 'Wal-Mart',
'7-eleven', "McDonald's", 'The Home Depot', 'nike', 'Foot Locker'); `game.stores.openChain(name)`
opens that catalogue (a clothes brand opens the clothes screen with its things); a building
whose interiors record or `reg.special` entry has a `chain` or `brand` field opens that menu at
its counter by itself.

**Cost.** Nothing per frame grows: the stores' near list and rings are worked out twice a
second (one instanced mesh, the clothes shops' ring material, one draw call when a ring is in
sight); the menu is HTML made only while open; no new shader program (`stores.mjs` counts
them). The sign atlas is the same size. Placing the stores: under 5 ms at load.

**Tests.** `node web/test/stores.mjs [folder]`: counts the stores and the chains, the blips,
the robbery shops' names, the brand stores and prices; walks into a Walmart (a chicken: health;
a Samsung Galaxy: the phone's look), the counter of its room, a Target (a cap to the wardrobe,
the clothing aisle), a Nike store (Jordan 4 bought and worn); the HUD's names; no program
compiled. `node web/test/miami_look.mjs [--quality low] [--places gables,haiti,biscayne,kendall,sobe,brickell]`:
pictures by day and by night (`web/test/shots/miami_*.jpg`) and the district and street names at each.

## Waypoints and directions (`game.nav`, `web/src/game/nav.js`)

On the big map a click sets a waypoint (a click on a place sets it there and takes its
name), a click on the waypoint clears it, X clears it while playing. The route is found
along the roads from where the player is, drawn on both maps (pink; gold for an
objective), measured ("900 m"), and read out as the next turn ("Turn left in 200 m",
"Continue 1.2 km", "Turn round when you can", "Destination ahead", and "Arrived" with the
place's name for three seconds on arrival). A route set while the game is paused is drawn
on the big map as soon as it is found. Pointing at a place on the big map (or at a legend
entry, or with the gamepad's pointer) shows a tooltip with its name and what it is
("Harbor Arms — gun shop"), how far it is and what a click does. A beam marks the destination in the world
and can be seen from far; while driving a line of chevrons lies on the road ahead
(Settings, Game, "Chevrons on the road"). Leaving the route, or driving away from it,
finds a new one. Arriving clears it.

```js
game.nav.setWaypoint(x, z, label = 'Waypoint', opts = {})   // -> metres by road
    // opts: objective (true: a mission's or an activity's target, gold, kept apart
    //       from the player's own waypoint), radius (arrived within, default 14 m),
    //       beam (false: no beam in the world), quiet (true: no notification),
    //       onArrive (called once on arrival), color (hex number for the beam)
game.nav.clear(which)          // 'objective', 'player', or nothing for both
game.nav.routeTo(x, z)         // -> metres by road from the player; sets and draws nothing
game.nav.onArrive(cb)          // cb({ x, z, label, objective }) on every arrival; returns a function that removes it
game.nav.target                // what the guidance follows now, or null ({ x, z, label, objective, radius })
game.nav.distance              // metres left by road
game.nav.turn                  // { dir: 'left' | 'right' | 'uturn' | 'arrive' | 'none', dist, text, icon }
game.nav.path, game.nav.index  // the route's points and the stretch the player is on
game.nav.streetAt(x, z)        // the street's name ('' off the roads)
game.nav.nearest(list)         // the nearest of a list of { x, z }
game.nav.pump(budget)          // go on with a search while update() is not called (paused); true when just found
```

The player's waypoint and an objective can both be set; the guidance follows the
player's waypoint while there is one and goes back to the objective when it is reached
or cleared. Races and taxi shifts set an objective for their next gate or stop and
clear it when they end; running out of ammunition sets the way to the nearest Harbor
Arms (unless the player has a waypoint of their own).

The search is A* over the road plan's junctions (`plan.nodes`, `plan.edges`: the whole
map, whether its streets are drawn or not), on typed arrays, with a binary heap, and it
is spread over frames: 1500 junctions at once when the destination is set (a route
across the present island needs fewer), then 500 a frame. Avenues cost a tenth less and
lanes a fifth more than their length. An edge with `oneway` (1: only from `a` to `b`,
-1: only from `b` to `a`) is not driven against; on foot it is ignored. (The present
plan has no one-way streets, so this is exercised only by the code path.) A car is not
turned round for a few metres' gain: the end of its road that lies behind it counts 90 m
more. `routeTo` answers at once and is bounded at 60,000 junctions. When the plan
grows, `RouteSearch` sizes its arrays to it again; a plan that is generated piece by
piece needs its `nodes`, `edges` and `nearestRoad` to cover the destination, or the
route is a straight line there (as it is for a boat or an aircraft).

## Property: homes and businesses (`game/property.js`, `game/propsites.js`)

Homes and businesses the player can buy, in all three counties. `propsites.js` chooses
where they stand (plain data, no meshes: node.js runs it); `property.js` sells and runs
them, draws their boards, and is `game.property`.

**Where.** By rule from the plan, the way `actsites.js` places the things to do; nothing
names a coordinate, and the same seed gives the same places and ids (`h:<district>:0`
for a home, `b:<kind>` for a business), which the saved games keep. Placing takes about
0.12 s at start-up (it builds the building records of the few chunks it looks at and
throws them away again).

- **Homes (28):** one in each district that has dwellings, the kind and the price by the
  kind of district and the size: flats in Meridian (a room in Northgate and over a
  workshop in the Rustbelt, studios and lofts, flats in Midtown and Uptown, a high-rise
  flat in Bayfront, the penthouse in the tallest block of flats found Downtown), villas in
  Sunset Hills and Palm Isles, houses in Brightwater's suburbs (the bigger kinds take the
  biggest house found), a cottage in the village, a town house, farmhouses and a lake
  house in Cedar Fork's farmland, cabins in its woods. Each belongs to a real building of
  the right class (flats, house, cabin); its board stands on the pavement or the verge of
  the nearest road, on the building's side.
- **Businesses (25),** each kind where it fits: the bar, the night club, the gym, the
  arcade, the cinema and the bowling alley are places of `actsites.js` (the first of each
  kind that was dealt: the bar you buy is a bar you can drink in; the board stands a few
  steps along the pavement from its marker); the taxi firm is at a taxi rank in the
  middle of town; the marina at a mooring (a marina district's first); the hangar on the
  Airfield's apron and the air freight hangar on Cedar Fork's airstrip; the petrol
  station, diner, motel, general store, boat hire, sawmill, golf club, drive-in and
  campsite are the places of `world/districts/` of those names; the body shop, the
  scrapyard and the bonded warehouse are works buildings of the industrial districts and
  the docks; the car wash a shop front in the suburbs; the farm and the vineyard a barn
  or farmhouse of the first and the last farm district.

**The board.** A "For sale" board on a post with the name and the price (bought: the
owner's name). Only the three nearest within 170 m are drawn, from a pool of three
meshes of one draw call each; a board's texture (256 x 192) is painted again only when
another place takes it. The material is the unlit lettering material the door signs
already use, so no shader program is added.

**Buying.** Walk to the board: the line at the bottom says what it is and the price; E
opens a panel (`game/panel.js`) with what the place is, the price and what it gives, and
a Buy button. Too little money: the button is dimmed and pressing it says what it costs.

**Who owns what.** Whoever of the four characters pays owns the place. Only the owner
collects a business's takings, upgrades it, does its job and is called when there is
trouble; the takings build up whoever is played. The other three are guests in every
home: they may sleep there, use its garage (one garage per home, shared), the locker
(with their own money) and the wardrobe. The maps show everybody's property in one kind
("Owned property"), the name saying whose.

**A home gives**

| | |
| --- | --- |
| Sleep | E at the board, then "Sleep": six hours pass, health is full, the game saves. Not with the police after you, and not during a mission, a race, a job or trouble. The beds in the building the home belongs to are the player's too (E at a bed, as in the first home: until morning), and its doors are never locked |
| Waking | After hospital or an arrest the player wakes at the nearest owned home when it is nearer than the hospital or the police station (`game.property.wakeSpot`, one line in `weapons.js` and one in `crime/response.js`) |
| Garage | Two to six cars by the size of the home. Drive up to the board and press E: "Put it in the garage" stores the car you are in (a stolen one too) with its paint, finish, rims, tune, body-shop look and damage; "Bring it out" puts a kept car at the kerb. In a car, a kept car is swapped with it. The player's own car (the one a game loads into) is never simply put away, only swapped, and only with a kept car that was itself bought (a car taken from the street can be kept and driven, but it never becomes the player's own car, so a dealer never buys it back). The car another of the four characters left parked is theirs: the garage does not take it. A car brought out stands at the first free length of kerb by the board. A car taken out and left more than 320 m behind goes back to its garage by itself, and a save counts it as back |
| Locker | Ammunition at the gun shops' prices: fill everything, or one calibre |
| Wardrobe | `game.style.openWardrobe()` when the clothing piece is in the game, otherwise the wardrobe the game already has |
| Map | A house icon in "Owned property" with the owner's name |

**A business pays.** Takings build up in its safe with the property clock, up to a cap,
and are worked out when they are asked for (`cash()`: nothing is ticked each frame).
The property clock runs one game hour for every thirty seconds of play (a day of twelve
minutes, the default day) whatever "Length of a day" is set to and whatever the clock
keys do, so a setting cannot hurry the takings; a night's sleep at a home counts its six
hours once in eighteen.

| Level | Costs (of the price) | Takings | The safe holds |
| --- | --- | --- | --- |
| As bought | | x 1 | 1.5 days |
| 1 New equipment | 35 % | x 1.3 | 2 days |
| 2 More staff, longer hours | 60 % | x 1.65 | 2.5 days |
| 3 A full refit | 90 % | x 2.1 | 3 days |

**The job** of each kind can be done again and again; done in time, the takings are half
as much again for a game day (doing it again starts the day afresh; it does not stack).
It runs as the game's current activity (no race or mission beside it, E gives it up),
with the route and the marker the taxi fares use:

| Kinds | The job |
| --- | --- |
| Taxi firm | a fare: pick someone up, take them where they are going |
| Bar, club, gym, bowling alley, arcade, cinema, drive-in, car wash, general store, diner, campsite, petrol station, body shop, motel, golf club | a run in a car: collect something 350 to 950 m away and bring it back |
| Farm, vineyard, sawmill, warehouse | a round in a car: two drops |
| Scrapyard | a wreck stands at a kerb 300 to 800 m away: get in and drive it back to the yard |
| Marina, boat hire | in a boat: out to a point on the water 450 to 1100 m off and back |
| Hangar, air freight | in an aircraft: over a drop zone 1.8 to 3.3 km away, back, land and stop |

**Trouble.** Twenty to forty minutes of play after the last time (fifteen to thirty after
the first business is bought), vandals (or, at a business of $100,000 or more, a raid)
at one of the played character's businesses between 150 m and 3.5 km away: a message, a
route and a time limit (50 s and 10 m a second, at least 75 s, at most 320 s). Come
within 28 m and they run; too late (or E), and a day's takings are gone (from the safe,
the rest worked off). Never during a mission, an activity, a chase, a round on the range
or while a mission holds the character switch: it waits.

**Prices and takings** (a game day is twelve minutes of play; "pays for itself" is the
price over the takings as bought, in hours of play):

| Business | Price | Takings a day | Level 3 a day | Pays for itself |
| --- | --- | --- | --- | --- |
| Car wash | $12,000 | $1,200 | $2,520 | 2.0 h |
| General store | $15,000 | $1,400 | $2,940 | 2.1 h |
| Diner | $20,000 | $1,750 | $3,675 | 2.3 h |
| Campsite | $24,000 | $2,000 | $4,200 | 2.4 h |
| Boat hire | $30,000 | $2,300 | $4,830 | 2.6 h |
| Taxi firm | $38,000 | $2,800 | $5,880 | 2.7 h |
| Bar | $45,000 | $3,100 | $6,510 | 2.9 h |
| Petrol station | $55,000 | $3,600 | $7,560 | 3.1 h |
| Body shop | $65,000 | $4,000 | $8,400 | 3.3 h |
| Scrapyard | $72,000 | $4,200 | $8,820 | 3.4 h |
| Arcade | $80,000 | $4,500 | $9,450 | 3.6 h |
| Gym | $90,000 | $4,800 | $10,080 | 3.8 h |
| Farm | $100,000 | $5,100 | $10,710 | 3.9 h |
| Bowling alley | $110,000 | $5,400 | $11,340 | 4.1 h |
| Sawmill | $125,000 | $5,800 | $12,180 | 4.3 h |
| Motel | $140,000 | $6,200 | $13,020 | 4.5 h |
| Drive-in cinema | $150,000 | $6,400 | $13,440 | 4.7 h |
| Warehouse | $170,000 | $6,900 | $14,490 | 4.9 h |
| Cinema | $190,000 | $7,400 | $15,540 | 5.1 h |
| Vineyard | $220,000 | $8,000 | $16,800 | 5.5 h |
| Golf club | $260,000 | $8,800 | $18,480 | 5.9 h |
| Air freight hangar | $300,000 | $9,500 | $19,950 | 6.3 h |
| Night club | $360,000 | $10,500 | $22,050 | 6.9 h |
| Marina | $430,000 | $11,500 | $24,150 | 7.5 h |
| Hangar | $520,000 | $12,500 | $26,250 | 8.3 h |

| Home | Price | Garage |
| --- | --- | --- |
| Room over a workshop (Rustbelt) | $6,000 | 2 |
| Room (Northgate) | $9,000 | 2 |
| Hunting cabin (North Hollow), cabins (Millbrook, Blackpine Forest) | $14,000, $18,000, $22,000 | 2 |
| Small flat (College Park) | $28,000 | 2 |
| Foundry loft (Foundry Row) | $45,000 | 3 |
| Town house (Cedar Fork), cottage (Brightwater) | $48,000, $55,000 | 2 |
| Old town flat (Old Quarter) | $60,000 | 2 |
| Farmhouses (Golden Plains, Amber Fields), lake house (Harlow Lake) | $70,000, $90,000, $150,000 | 3, 4, 3 |
| Bungalow, houses (Brightwater's suburbs) | $75,000 to $130,000 | 2 to 3 |
| Studio (The Boardwalk), loft (Harborside) | $85,000, $95,000 | 2, 3 |
| Flats (Uptown, Midtown) | $120,000, $140,000 | 3 |
| Family house, shore house, large house (suburbs) | $180,000, $240,000, $290,000 | 4, 4, 5 |
| Beach flat (Coral Beach) | $210,000 | 3 |
| High-rise flat (Bayfront) | $320,000 | 4 |
| Waterside villa (Palm Isles), villa (Sunset Hills) | $390,000, $480,000 | 5, 6 |
| Penthouse (Downtown Core) | $650,000 | 6 |

**Progress.** "Property" in the pause menu: what is owned (whose, what it is worth with
its upgrades, takings a day, what waits in the safe, "Show the way" sets the waypoint)
and everything still for sale, cheapest first. The pause screen's figures have
"Property n/53" beside the postcards and the stunt jumps.

**On the map.** Three kinds for the legend: "Homes for sale" and "Businesses for sale"
(a board icon; the tooltip has the name, the price and the takings) and "Owned property"
(a house or a till; the name says whose).

**Saved** as one top-level key of the save, `property`: `{ v, clock, slept, next (the
next trouble), own: { id: { w (who), t (level), c (in the safe at a), a (clock), b
(boosted until), n (collected in all), u (spent on upgrades), j (jobs done), cars } } }`.
A save without it loads with nothing owned.

**For other code.** `game.property.list()` gives `[{ id, name, kind, county, x, z,
price, owned, income, cash }]` (income a game day, cash waiting in the safe; also `type`
'home' or 'biz', `label`, `district`, `owner`, `ownerName`, `mine`, `tier`, `cap`,
`boosted`, `slots`, `cars`, `value`); `buy(id)` and `collect(id)` return `true` or the
reason as a string (they work from anywhere: the phone uses them); also `upgrade(id)`,
`startJob(id)`, `sleep(id)`, `sites`, `own`, `clock`, `wakeSpot(P, spot)`,
`homeBuilding(id)`. For the missions there is `game.properties.owns(id)` and
`game.properties.give(id)` (a place by its id or its kind, such as 'nightclub', 'hangar',
'home': `give` hands the first of that kind nobody owns to the character being played,
free). When `game.phone` exists (looked for once a second, so the order the
pieces are installed in does not matter) a "Property" app is added (`addApp`): what is
owned, with a Collect button for each safe; trouble and a full safe are sent with
`notify`. Without a phone a full safe is a notification on the HUD.

**Cost** (`node web/test/property.mjs --cost 1`: lite build, Low, software rendering on
the shared build machine, standing at a board):

| | |
| --- | --- |
| Draw calls | at most 3 (one for each board drawn; usually 0 or 1: the places are hundreds of metres apart) |
| Every frame | 0.2 microseconds (the clock, two timers, the prompt's kept object: nothing is allocated) |
| Four times a second | 25 microseconds: the three nearest of the 53 places, the prompt's text |
| Once a second | 2.5 microseconds: cars left behind, full safes, trouble due |
| The maps' list (10 a second) | 3 microseconds: 53 kept objects pushed |
| Shader programs | 112 before and after: none added |
| Start-up | about 0.12 s to place them |

**Tests.** `node web/test/property.mjs` plays it in Chromium: the places and the
interface; the prompt at a board, E (the real key), the panel and Buy (real clicks),
with too little money and with enough; the locker; sleeping; a car put in the garage and
taken out with its paint and damage; takings to the cap, collecting, an upgrade, the job
(the car moved from stop to stop), trouble met and missed, none during a mission; the
property clock against the clock keys and the day length; waking at home; the legend,
the pause figure and the Property page; a reload; a save without the key. `--cost 1`
measures; `--plan 1` checks the placing in node.js alone.

**Limits.** A place cannot be sold again. The beds, kitchen and wardrobe indoors are
what the interiors already give a dwelling: nothing was added to the rooms, and the two
homes that are not in a dwelling (the room over a workshop, the foundry loft) have the
board only. The garage is a list, not a room: cars come out at the kerb. Motorbikes,
boats and aircraft cannot be kept. The vandals are two or three passers-by who stand at
the place and run; nothing is broken or painted. The jobs' stops are kerb spots chosen
at random round the business, not named customers; the boat and flight jobs were played
by script only as far as their stops are found. Bars, clubs, gyms, bowling alleys,
arcades and cinemas are owned as money and a job only (their rooms and games belong to
another piece). Other characters' businesses earn while they are not played, but have
no trouble then.

### The business empire (`game/business/`, round 11)

Owned businesses are a game of their own: what one earns depends on where it is, when it
is, the weather, the player's reputation, its upgrades and its stock; rivals raid it; a
manager can run it; the phone's **Businesses** app has it all.

| Piece | What it does |
| --- | --- |
| Five new kinds | Taco Tide Food Truck ($9,000), a laundromat ($18,000), a boat rental in the Keys ($42,000), Everglades Airboat Tours ($85,000), a car dealership ($240,000): 30 kinds in all, placed after the homes so no older place moved |
| Takings | a day's base x premises level x upgrades x district trade (0.8 to 1.25) x weather (rain empties boats and car washes, fills taxis and cinemas) x reputation (0.75 to 1.25) x stock (60 % for a day after a lost raid) x manager (keeps 10 %); the hour of the day (club at night, car wash in working hours, diner at meal times; a day averages 1) decides what comes in each hour |
| Upgrades | staff, security, equipment, decor, advertising, three levels each (`business/data.js` UPGRADES): more takings, a bigger safe (equipment), fewer raids and more time (security), more custom but more raids (advertising) |
| Manager | hired once (12 % of the price, at least $2,500): empties the safe into the account each game hour, keeps a tenth, rings sooner in a raid |
| Raids | about 5 to 7.5 % a business a game day (district crime, security, advertising), never closer than 16 game hours: vandals (small places), a robber (chase and stop the car) or a rival gang (2 to 4 armed men; the missions' Hostiles). Phone call, red marker, a time to get there. Won: a quarter of a day's takings. Lost: 60 % of the safe and the stock for a day. Nobody to answer (a mission, too far, the police after you): the guards may stop it (12 % plus 22 % a security level, 10 % more with a manager) |
| Jobs | the kinds' jobs as before, plus a second job for twelve kinds (promote the club, find a stolen car for the garage, a sunset cruise ...): `promote`, `stolen` and `tour` modes in `property.js` legsFor |
| Phone | **Businesses**: totals, Collect everything, each business (safe, a day, right now, the seven-day chart, manager, upgrades, jobs, the way), every business for sale, what happened lately |
| Saving | inside the `property` record (`up`, `m`, `sl`, `hs`, `hd`, `rd`, `rl` per business; `biz` for the raid clock and the log); a save without them loads with none |
| Cost | nothing per frame; a tick each property hour (30 s of play): 0.05 ms for 30 businesses. A raid's people and car only while the player answers it |

Hooks: `game.business.damageAt(x, z, r, severity)` for storms; `game.reputation` (a number,
or `{ value }` / `{ score }` / `level()`, on a 0 to 100 scale) is read when it exists, else
the missions' standing. Test: `node web/test/business.mjs` (`--unit 1` for the tables alone).

<!-- SBS r12 POLICE HEAT (sbs-r12-police): start -->
## Police heat and investigations (`game/heat.js`, round 12)

The wanted stars are the chase of the moment; heat and cases are what the police remember.

| Part | What it does |
|---|---|
| Heat per county (0 to 100) | Crimes the police hear of, heists, bank jobs, street events that went badly and business shoot-outs add heat where they happened. It falls 18 a game day, twice as fast while lying low (no new heat and no stars for six game hours). Calm under 25, Watchful from 25 (more patrol cars, they come sooner), High from 50 (checkpoints near open cases, wary shop keepers: 30 % less in the till, the alarm sooner), Lockdown from 75 (one more patrol car in a chase, a longer search) |
| Cases | After a crew heist, a job of The Four, a story heist or a bank robbery the police build a case, a little every game hour, from witnesses (scare them off with a gun within the hour, or bribe them), cameras (a mask makes them weak; a quiet job leaves one at most; a hacker wipes them), the getaway car (repaint it, change the plates, wreck it or leave it) and items left behind (walk back within two game hours, or pay a cleaner). A lawyer and a bribed detective help once a case. No evidence left: the case goes cold |
| Warrant | At 100 % the police go to the played character's property nearest the job (an hour to get there) and wait twelve game hours with two patrol cars at the kerb: within 90 m it is three stars; stay away and they raid it (a business loses its safe and stock as in a lost business raid, a home 15 % of the cash, at most $20,000). Without a property: a bounty, any patrol car close by gives chase for a game day. An arrest closes the cases past 40 % |
| Phone | The Heat app: heat here and in every county, the warrant, each case with its evidence and what to do; police news in the inbox and the feed; a tip the first time |

Saved in `progress.heat` (no change to the save code). Shared files touched: `ai/police.js` (heat-marked lines: sooner, one more car, longer search), `ai/traffic.js` (one line: the police share of the traffic), `game/game.js` (start-up). Test: `node web/test/heat.mjs` (`--unit 1` for the rules only). Numbers: the `K` table at the top of `heat.js`.
<!-- SBS r12 POLICE HEAT: end -->

## Saving

The game saves by itself into the **autosave** slot: every minute (Settings, Game,
"Autosave": off, 1, 2, 5 or 10 minutes), after a race, a fare, a postcard, a round on
the range, on entering and leaving a shop, after buying something, after a spell in
hospital, when another character takes over, and when the page closes. An autosave
waits for a safe moment: never in the air, in the water, during a scripted car
sequence, while down or while being arrested (`game.safeToSave()`). A small mark, top
left, turns while it saves. With Autosave off the game saves only when the player
saves, and on "Back to title".

The pause menu has "Save game" (the autosave slot, at once) and "Save slots": the
autosave and **three slots**, each with what is in it (who, where, money, time played,
date), Save here, Load, Export, Delete (asked first). The title screen's Continue loads
the newest of the four; "Load game" opens the slots. **Export** writes the slot to a
file (`SBS-save-slot1-2026-11-21.json`), **Import from a file** reads one into the
first empty slot. A browser keeps the storage of a page opened from a file only as
long as it likes (and a private window not at all): the screen says so in one line, and
exporting is the way to keep a save.

Every failure is shown: the pause menu and the slots screen say why ("the browser's
storage for this page is full", "this browser does not let the page store anything"),
and in play the saving mark turns red and a notification says the same.

For other code: `game.autosaveSoon(reason)` asks for an autosave at the next safe
moment (missions: call it when one ends); `game.save(slot = 'auto', quiet = false)`
saves now and sets `game.saveOk`; `game.startGame(true, slot)` loads. Storage
(`web/src/core/settings.js`): `sbs.settings.v1`, `sbs.save.v1` (the autosave) and
`sbs.save.v1.slot1` to `.slot3`; `listSaves()`, `loadGame(slot)`, `saveGame(g, slot)`,
`deleteSave(slot)`, `exportSave(slot)`, `importSave(text, slot)`, `storageErrorText()`.
A save carries `summary: { who, place, money, playTime }` for the slots screen.
Each character's car is kept with its damage: the number as before (`carDamage`) and
how it looks (`carLook`, `saveLook()` and `restoreDamage()` in `vehicles/crumple.js`:
the crashes of a car on the cheap model, the solver's packed state of a soft body, the
glass, lamps, panels and tyres; 0.3 to 7 kB). A save without `carLook` (an older one)
loads as before, with dents to match the number.
Settings and a save that an earlier version stored as `neonharbor.settings.v1` and
`neonharbor.save.v1` are copied to the new keys once, at the first read (which is after
`storageReady()`), and left where they were; `sbs.migrated` marks that it was done.

## Shooting feedback

**The crosshair** (`weapons.drawCross`) is drawn only when it changes. From the hip its
gap is the real spread on screen (the cone's half angle against the field of view): it
opens when the player walks, runs, jumps or fires and closes again. Its shape follows
the weapon: four ticks and a dot for pistols, revolvers and submachine guns; three
ticks (none above) for rifles and machine guns; a ring the size of the pattern for
shotguns; long thin ticks for a sniper rifle without its scope; the settings can fix a
cross, a dot or a circle instead, and set its colour and size. It turns red over a
person and amber over a vehicle (asked ten times a second, with the same ray a bullet
takes). Aiming shows the optic's reticle; a scope fills the screen; menus, the wheel
and driving hide it. A hit on a person, a vehicle or a target flashes four strokes and
ticks; a kill is red and longer, a head shot adds a ring, a burst tyre or a broken pane
is aqua (Settings, Sound, "Hit sound").

**Impacts by surface** (`web/src/game/surfaces.js` says what was hit, `gunfx.js` draws
it). Colliders carry no material, so it is worked out where the bullet lands: trees are
wood below and leaves above; street furniture is steel, timber or concrete by its kind;
a wall takes the material of its building's facade style, and its windows are glass
where the facade's bays put them; the ground is asphalt on and beside a road, sand by
the sea, earth elsewhere.

| Surface | What the bullet does | The mark |
| --- | --- | --- |
| Metal, vehicles | a flash, ten bright sparks with streaks and four slower orange ones, their light on the surface (stronger at night), a wisp of smoke; a glancing hit sometimes whines away | a clean hole in a scorched ring (on a car: bare metal round the hole) |
| Concrete, plaster | a puff of grey dust, chips, now and then two sparks | a crater with a chipped edge |
| Brick | red dust, brick chips and mortar | a wide ragged crater |
| Wood | splinters, a little dust | a hole torn along the grain |
| Glass (windows, shop fronts, curtain walls) | a glint, shards outwards and falling | a hole with cracks |
| Earth, sand, asphalt | clods and brown dust; a tall pale puff and grains; grey dust and chips | a soft dent; a pale dent; a small pit |
| Foliage | leaves that drift down, splinters | a small hole in the wood |
| Water | a column of drops, spray, two rings that spread | none |
| People | a puff from the cloth; blood (spray, a mark on the ground and on a wall behind) if the setting allows | |
| Car glass, tyres | shards and a cracked pane; rubber and dust | a crack that rides on the car |

Sparks, puffs, glows and rings are three new pools beside the old ones (tracers 32,
flashes 16, solid particles 256, sparks 96, puffs 48, glows and rings 20, holes 96,
blood 56, marks on cars 20): one instanced mesh and one draw call each, drawn only
while something of it is alive, the oldest entry reused when a pool is full, nothing
allocated per shot. With Settings, Picture, Effects: Reduced, an impact throws half the
particles. The muzzle flash still borrows the second headlamp for its light on walls
and ground; a spark's light is an additive disc on the surface, not a lamp, so no
material is recompiled and no light is added to the scene.

**Being hit.** An arc round the middle of the screen shows where the shot came from
(four can show at once and fade in a second). The red at the edges of the screen is now
confined to the outer part of the picture and clears in a second; under 30 health a
faint edge stays and beats, and the health bar turns red and beats too.

## Glass (`web/src/game/glass.js`)

A bullet leaves a crack star where it went in; more hits, a crash or a blow break the
pane. What happens then depends on the glass:

| Glass | Where | When it breaks |
| --- | --- | --- |
| Tempered | car side windows, quarter lights, rear window, roof glass; bus shelters | the second bullet (or a blow, a crash, the car theft's "smash the window"): the whole pane goes into small cubes (8 to 17 mm), about 260 a square metre up to 140 a pane. A blow or a shot from outside sends three in four onto the seat (they stay in the car's frame and lie there), a crash three in ten; the rest scatter on the road with the car's speed. Eight to fifteen stay in the frame along its bottom edge and corners |
| Laminated | car windscreens | it does not fall out: every bullet adds a star, three craze the whole screen, six (or a hard crash) make it sag into the car by 5 to 7 cm in the middle, held by its plastic layer; only `crackPane(car, 'ws', 3)` tears it out |
| Plate | shop fronts, building windows, curtain walls | the second bullet, a blow, a car driven into it: 9 shards a square metre (up to 46) from 8 to 50 cm, thrown with the push, tumbling, bouncing once or twice and lying flat on the pavement; 6 to 14 jagged pieces stay in the frame pointing into the opening; a dark hole where the pane was |

Each break is heard (`audio.shatter(kind, size, near)`, synthesized in
`audio/oneshots.js`): a sharp crack, then for tempered glass a hiss of pouring cubes and
a patter of tiny tinkles over 0.7 s, for plate glass a heavier crash and fewer, lower,
longer rings of shards landing over a second, for laminated glass a dull crunch and a
crackle; a bullet into glass that holds is a hard tick (`audio.glassCrack`).

A pane that has gone is a hole: a bullet that meets a car where a window has broken out
flies on through the car (`weapons.cast` looks a little way in along the bullet for the
opening), a whole window stops it. A bus shelter whose glass has gone is drawn again
without its back panel (its instance in the street furniture is hidden).

    glass.registerPane({ id, x, y, z, nx, nz, w, h, kind, owner, onBreak, bare })   // a building's pane: centre,
                                     // outward normal across the ground, width and height (m), 'plate' |
                                     // 'tempered' | 'laminated'; the same id gives the same pane; bare: no hole
                                     // or frame pieces when it breaks (the owner draws the opening)
    glass.paneAt(x, y, z, nx, nz)    // the window of a building's wall at a point (the facade's bays decide,
                                     // as for the bullets' surfaces; shop fronts in panes of about 2.4 m
                                     // from 0.7 to 3.1 m up), registered on first use; null where no glass
    glass.shelterPane(collider, x, y, z)   // a bus shelter's back panel, or null
    glass.hit(pane, point, dir, power)     // a bullet: a star; the pane goes on the second (power > 1: at once)
    glass.shatter(pane, point, impulse)    // it breaks; impulse (THREE.Vector3, m/s) sends the pieces;
                                           // calls pane.onBreak(pane) and glass.onBreak(pane)
    glass.isBroken(pane), glass.panes      // (a Map by id; pane.state 0 whole, 1 starred, 2 broken)
    glass.carPane(car, name), glass.carOpen(car, name), glass.carBullet(car, localPoint, localDir)
    glass.inwardNext = true                // before crackPane(): the blow came from outside

**With the buildings piece** (`game.destruction`, destruction.js): a building's windows and shop
fronts are destruction.js's panes (its per-building glass bits decide what is broken and how the
opening is drawn), so where it runs glass.js does not register facade panes of its own for
bullets, blows or crashes: a player's bullet, the car theft's or a bat's blow (`smashWindow`, as
`damageAt(..., 'impact', { glassOnly: true })`) and a car into a front go to destruction.js, and
every pane it breaks (`destruction.fx.glass`, also for fire and walls coming down) falls as
glass.js's plate shards with its sound, without glass.js's hole or frame pieces (`bare`
panes). Car windows and bus shelters stay glass.js's own. Without destruction.js, the facade
panes below are used.

For the interiors: a broken shop front is `glass.paneAt(...)` with `state === 2`, or set
`glass.onBreak = (pane) => ...` to hear of every pane that goes (`pane.owner` is the
building box). Car windows are still `car.paneState` and `crackPane(car, name, level)`
(carparts.js); glass.js hooks `car.fx.onGlass` for the pieces and the sound, and
`weapons.vehicleHit`, `weapons.cast`, `weapons.surf.impact`, `crimes.tools.smashWindow`
and `game.onCrash` for the bullets, blows and crashes. A repair gives the car a new
`paneState`; its stars and the cubes on its seat go with it.

Everything is made when the game starts: two instanced meshes of pieces (360 shards and
1,100 cubes, one draw call each, drawn only while something of them is alive), 96 stars,
64 holes, 24 stand-in shelters and one canvas texture for the star; pieces move only
while they fly (lying ones are written once), the oldest is reused when a pool is full.
No material, shader or geometry is made in play (`glass.mjs` checks that the renderer
compiled no program while all of the above happened).

## Crash damage that shows

"Make it so that there are 50 nodes and 500 beams in the cars." The soft-body models
already had more (170 to 192 nodes, 1,200 to 1,371 beams: the table under "How it is
built" below), and yet a crash did not look like it. `node web/test/crashlook.mjs`
measures what is on the screen after a crash (the vertices of the drawn body, not the
solver's nodes) and found why:

1. **The "Potato" button switches soft bodies off.** Settings, "Slow computer?", the
   one-click button made for an Intel HD 620, sets Very low and also `softBody: false`
   (a crash on the solver used to cost a hitch on a slow processor). From then on the
   car is on the game's cheap model, whose crash was one shallow bowl round the point of
   contact, capped at 32 cm and usually far less: 5 cm at 30 km/h, 17 cm at 60 km/h and
   21 cm at 100 km/h, no glass broken at any speed, nothing at all from a 5 m drop.
2. **With soft bodies on, the body bent but little else followed.** No pane ever
   cracked and no lamp ever went out (the hook never told the glass and the lamps); a
   bonnet whose latch had broken stayed within two degrees of shut; nothing flew.
3. **From the chase camera a crash is seen from behind**, where a folded nose does not
   show: what tells the player is what rises, flies and hangs (steam, pieces, a bonnet
   standing up, a bumper in the road), and there was none of it below a wreck.
4. **A soft body could drive through the car it hit.** The game sees a soft body once a
   frame (its place comes from the solver's worker). At 20 frames a second and 60 km/h it
   is suddenly most of a metre inside the other car; the box contact then took the
   shallowest axis, the sideways one, along which nothing closes: the car that was hit
   slid aside untouched and the soft body drove on (`game/collide.js`, `boxBox`: the
   normal is now the axis along which the two are closing fastest, among those they could
   have come in by in a frame).
5. **A traffic car that was hit was often not made a soft body, and one that was hit
   lightly drove off as new.** The hook looked four times a second for cars whose
   collision cooldown (0.15 s) was running, so four hits in ten went unseen (`car.hitAt`
   now, set for every crash); and a bumped car that came to rest went back into the
   traffic, where every car is drawn as built (`ai/traffic.js`: a car that shows its
   crash stays where it is until nobody is looking).

What a crash does now, on either model:

| | Soft body (the player's car, cars that were hit) | Cheap model (soft bodies off, other cars) |
| --- | --- | --- |
| The body | every vertex of the shell, the panels and the glass follows the solver's cage (`car.setCage`), front and rear crumple zones folding while the cabin holds | `vehicles/crumple.js`: the end that hit is pushed back over a crumple zone to about the depth the solver gives (16 cm at 30 km/h, 56 at 60, 80 at 90), the bonnet or boot folding up in the middle, the wings splaying; a side pushed in up to 42 cm; a roof or a floor up to 38 cm; nothing behind the zone moves |
| Bonnet, boot, doors, bumpers | the solver's own parts: a broken latch lets a panel swing on its hinge, a broken hinge lets it fall; a lid the solver holds almost shut is shown ajar, lifting with the speed and bouncing (`applySoftState`) | a lid in the zone springs open (or comes off, hit hard enough), bumpers and mirrors come off and tumble away, a door pushed in from the side jams |
| Wheels | camber and toe from the solver's bent arms and tie rods; burst tyres | a wheel in the zone is pushed back with the metal, leans, and steers wrong from then on (`wheel.toe`, read by `Car.step`); it may burst |
| Glass | cracks and breaks where the cage has bent round the pane or the blow fell, and the screen at the end that hit cracks from the shock (`game/crashfx.js`, through `game/glass.js`: cubes for the side windows, a sagging laminated windscreen) | the same, by how deep the fold is at the pane |
| Lamps | go out where the body has moved 12 cm | go out in the zone |
| Engine | steam from a quarter damage, grey then black smoke, cuts out after a stop from more than 45 km/h, keeps cutting out once badly damaged ("The engine is failing"), and at the end catches fire and goes up (`crime/fire.js`) | the same |
| Pieces | up to 22 bits of plastic and metal from the point of contact and a puff of dust (one pooled instanced mesh of 96, drawn only while pieces are about) | the same |
| Feel | the crunch goes on while the car loses speed and is as loud as the energy lost, the camera shakes with it, the driver is hurt by a stop from more than 35 km/h (11 to 15 points of health at 60 km/h, 43 at 100) | the same |
| Kept | with each character's car: the solver's state, packed (5 to 7 kB in the save), with glass, lamps, panels and tyres | the crashes themselves (seven numbers each), from which the fold is worked out again |

**The numbers on screen.** With the frame counter on (Settings, "Frame counter"), a
second line while driving a car: `body: 180 nodes, 1,260 beams, 326 bent, 42 broken` for
a soft body (bent: beams whose rest length is no longer the one they were built with,
counted by the solver; broken: beams that have let go), or `body: simple model (soft
bodies off), 2 folds, 21 % damaged` on the cheap model.

**Crash detail** (Settings, Picture; `settings.crashDetail`, `crashDetailOf()` in
`core/settings.js`): *Simple* (the default at Low and Very low): the drawn body follows
a crash ten times a second and its normals are smoothed once the shape has stopped
changing, half the pieces fly, and only the player's car and one car that was hit are
soft bodies. *Full* (the default from Medium up): thirty times a second, normals every
time, all the pieces, as many soft bodies as the quality allows (2, 4, 6, 10; Very low
used to get 6 by an oversight, it is 2). With soft bodies off a crash folds the car in
one step either way.

**Cost.** The solver is untouched (same beams, same worker, same caps; one more number
per body per tick: the count of bent beams, recounted only when more metal has bent).
On the main thread the drawn mesh used to be placed afresh from the cage at every
update: all 30,000 to 50,000 vertices, then all normals. Now (`applySoftCage`) only
the vertices whose cage nodes have moved since the last update are moved, by the change
(so a fold from the cheap model or a sagged windscreen stays), only the buffers of the
pieces that hold such vertices are uploaded, and nothing is allocated after the first
call. Measured with `NH_COST=1` (a saloon into the wall at 60 km/h, three
times; main thread, nothing drawn, on the build machine, which other work loads: a
single frame can be long for reasons of its own, so all three are given). The longest
frame of the crash, counting the car's own work (its step, its picture, the effects):

| | Before (main), three runs, ms | After, three runs, ms |
| --- | --- | --- |
| Very low, soft bodies on | 12.4, 14.5, 48.6 | 6.3, 10.2, 29.3 |
| Very low, soft bodies off | 7.7, 9.3, 29.3 | 9.4, 11.4, 39.2 |
| High, soft bodies on | 7.6, 15.4, 35.2 | 27.2, 30.8, 50.5 |
| High, soft bodies off | 6.5, 10.6, 16.4 | 13.2, 14.2, 35.1 |

So at Very low with soft bodies on a crash costs less than it did; with them off the one
frame in which the car folds costs a little more (the fold on top of the dent: 4 to 6 ms
here); and at High with soft bodies on the worst frame is about twice what it was: the
mesh itself is no dearer (8.8 ms at the most, 14.1 before), the rest is what did not
happen before, in the frame in which it happens: panes breaking into cubes, lamps going
out, mirrors and bumpers handed to the effects, pieces thrown. That was not brought
down further. Before the crash the car's work per frame is 0.04 to 0.25 ms on both.
The car the player drives is made ready for its first crash a piece a frame from the
moment they get in (`CrashFx.warm`: which vertices are one point for the normals, now
worked out once per model and by number, not by a string per vertex per car; the copies
of the glass; one cold run of the fold and of the skin), which took 20 to 30 ms out of
the frame of a first crash. The solver: `node web/test/softbody_bench.mjs` gives 17.5
microseconds per sub-step per vehicle on this branch and 17.8 on main (0.8 ms per 22 ms
frame for one sedan). Frame by frame (the middle run of the three):

Very low, soft bodies on:

| Game time s | Frame ms | Script ms | Car: step and picture | of it moving the mesh | Vertices moved | Normals | Effects | km/h | Beams broken |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.54 | 71.9 | 3.8 | 0.00 | 0.00 | 0 |  | 0.00 | 60 | 0 |
| 0.63 | 88.3 | 1.9 | 0.00 | 0.00 | 0 |  | 0.00 | 59 | 0 |
| 0.76 | 132.2 | 3.5 | 0.00 | 0.00 | 0 |  | 0.00 | 59 | 28 |
| 0.94 | 177.8 | 13.6 | 6.20 | 4.20 | 56910 |  | 0.00 | 45 | 41 |
| 1.14 | 223.9 | 13.2 | 9.00 | 8.90 | 52464 |  | 1.20 | 5 | 42 |
| 1.34 | 391.2 | 9.4 | 2.30 | 2.20 | 47232 |  | 0.40 | 3 | 42 |
| 1.54 | 221.9 | 9.1 | 3.70 | 3.60 | 47232 |  | 0.10 | 3 | 42 |
| 1.63 | 91.4 | 8.3 | 1.90 | 1.80 | 40487 |  | 0.00 | 2 | 42 |
| 1.65 | 17.5 | 1.8 | 0.20 | 0.00 | 0 |  | 0.10 | 1 | 42 |
| 1.66 | 11.3 | 3.6 | 0.00 | 0.00 | 0 |  | 0.00 | 1 | 42 |
| 1.67 | 14.1 | 1.8 | 0.00 | 0.00 | 0 |  | 0.00 | 0 | 42 |
| 1.69 | 16.8 | 1.8 | 0.00 | 0.00 | 0 |  | 0.10 | 0 | 42 |
| 1.71 | 21.6 | 1.6 | 0.10 | 0.00 | 0 |  | 0.10 | 0 | 42 |
| 1.73 | 13.8 | 5.5 | 0.10 | 0.00 | 0 |  | 0.30 | 0 | 42 |

Very low, soft bodies off:

| Game time s | Frame ms | Script ms | Car: step and picture | of it moving the mesh | Vertices moved | Normals | Effects | km/h | Beams broken |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.56 | 17.1 | 1.1 | 0.10 | 0.00 | 0 |  | 0.00 | 58 | 0 |
| 0.58 | 16.6 | 2.2 | 0.10 | 0.00 | 0 |  | 0.10 | 58 | 0 |
| 0.60 | 17.2 | 8.0 | 0.30 | 0.00 | 0 |  | 0.00 | 58 | 0 |
| 0.62 | 20.2 | 16.1 | 11.40 | 11.30 | 0 |  | 0.00 | 16 | 0 |
| 0.64 | 21.3 | 12.5 | 0.20 | 0.00 | 0 |  | 3.00 | 16 | 0 |
| 0.65 | 9.6 | 4.0 | 0.00 | 0.00 | 0 |  | 0.00 | 16 | 0 |
| 0.68 | 26.1 | 4.3 | 0.10 | 0.00 | 0 |  | 0.10 | 16 | 0 |
| 0.69 | 10.1 | 6.3 | 0.00 | 0.00 | 0 |  | 0.10 | 16 | 0 |
| 0.70 | 18.2 | 5.4 | 0.10 | 0.00 | 0 |  | 0.00 | 16 | 0 |
| 0.72 | 13.6 | 5.3 | 0.10 | 0.00 | 0 |  | 0.10 | 16 | 0 |
| 0.73 | 15.0 | 1.8 | 0.10 | 0.00 | 0 |  | 0.00 | 16 | 0 |
| 0.75 | 19.5 | 10.8 | 0.10 | 0.00 | 0 |  | 6.60 | 16 | 0 |
| 0.77 | 13.6 | 0.9 | 0.00 | 0.00 | 0 |  | 0.00 | 16 | 0 |
| 0.78 | 16.1 | 1.9 | 0.20 | 0.00 | 0 |  | 0.00 | 16 | 0 |

High, soft bodies on:

| Game time s | Frame ms | Script ms | Car: step and picture | of it moving the mesh | Vertices moved | Normals | Effects | km/h | Beams broken |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.58 | 16.5 | 1.2 | 0.10 | 0.00 | 0 |  | 0.10 | 59 | 0 |
| 0.60 | 17.5 | 2.6 | 0.00 | 0.00 | 0 |  | 0.00 | 59 | 0 |
| 0.62 | 16.6 | 3.7 | 0.10 | 0.00 | 0 |  | 0.00 | 59 | 17 |
| 0.64 | 17.8 | 11.9 | 8.30 | 6.30 | 56910 | yes | 0.10 | 50 | 28 |
| 0.65 | 16.8 | 2.5 | 0.10 | 0.00 | 0 |  | 0.00 | 41 | 32 |
| 0.67 | 15.0 | 4.1 | 2.60 | 2.20 | 52464 |  | 0.00 | 31 | 39 |
| 0.68 | 16.0 | 2.6 | 0.10 | 0.00 | 0 |  | 0.10 | 14 | 39 |
| 0.70 | 17.4 | 4.9 | 2.00 | 2.00 | 47232 |  | 0.10 | 3 | 41 |
| 0.72 | 16.6 | 1.6 | 0.00 | 0.00 | 0 |  | 0.00 | 4 | 41 |
| 0.73 | 16.7 | 8.1 | 2.20 | 2.10 | 47232 |  | 4.30 | 6 | 41 |
| 0.75 | 19.1 | 4.7 | 0.00 | 0.00 | 0 |  | 0.00 | 6 | 41 |
| 0.77 | 21.9 | 11.5 | 2.80 | 2.60 | 47232 | yes | 0.00 | 5 | 42 |
| 0.81 | 31.3 | 1.4 | 0.10 | 0.00 | 0 |  | 0.10 | 5 | 42 |
| 0.82 | 10.5 | 5.4 | 2.00 | 2.00 | 47232 |  | 0.10 | 5 | 42 |

High, soft bodies off:

| Game time s | Frame ms | Script ms | Car: step and picture | of it moving the mesh | Vertices moved | Normals | Effects | km/h | Beams broken |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.56 | 16.5 | 1.7 | 0.00 | 0.00 | 0 |  | 0.00 | 58 | 0 |
| 0.58 | 16.3 | 1.5 | 0.20 | 0.00 | 0 |  | 0.00 | 58 | 0 |
| 0.60 | 17.1 | 1.4 | 0.00 | 0.00 | 0 |  | 0.00 | 58 | 0 |
| 0.62 | 21.7 | 16.6 | 14.10 | 13.90 | 0 |  | 0.10 | 8 | 0 |
| 0.63 | 11.4 | 4.5 | 0.10 | 0.00 | 0 |  | 2.00 | 16 | 0 |
| 0.65 | 22.2 | 1.8 | 0.10 | 0.00 | 0 |  | 0.10 | 16 | 0 |
| 0.67 | 17.9 | 3.1 | 0.10 | 0.00 | 0 |  | 0.00 | 16 | 0 |
| 0.68 | 8.9 | 2.9 | 0.10 | 0.00 | 0 |  | 0.10 | 16 | 0 |
| 0.70 | 17.9 | 2.1 | 0.10 | 0.00 | 0 |  | 0.10 | 16 | 0 |
| 0.71 | 16.5 | 2.0 | 0.10 | 0.00 | 0 |  | 0.10 | 16 | 0 |
| 0.73 | 21.2 | 1.5 | 0.10 | 0.00 | 0 |  | 0.00 | 16 | 0 |
| 0.75 | 17.9 | 2.7 | 0.20 | 0.00 | 0 |  | 0.00 | 16 | 0 |
| 0.78 | 27.3 | 2.3 | 0.10 | 0.00 | 0 |  | 0.10 | 16 | 0 |
| 0.80 | 21.0 | 1.8 | 0.20 | 0.00 | 0 |  | 0.00 | 15 | 0 |

**The test** (`web/test/crashlook.mjs`, the lite build, Chromium with software
rendering; about an hour for everything). Each body type (saloon, hatch, SUV, pickup,
van, muscle car, box truck, bus) into a wall at 30, 60 and 100 km/h, sideways into it
at 45, backwards at 40, tripped into a rollover at 60, dropped from 5 m, and into the
back of a standing car at 60, at Very low, Low and High, soft bodies on and off. After
each: how far the drawn vertices are from where they were built (shell and panels),
panels that hang or are off, panes cracked and out, lamps out, wheels out of line and
burst, damage, steam, whether the car drives away, the crunch, the shake and the hurt,
the frame counter's line, and the same for the car that was struck. It fails when a car
"looks untouched" (nothing drawn has moved 3 cm, no panel loose, no glass cracked, no
lamp out), when the solver's cage has moved and the drawn body has not, and on any page
error. `NH_FRAME_MS=55` makes every frame last 55 ms (18 frames a second, the owner's
laptop) and adds the offset hit that used to go through; `NH_EXTRA=1` checks the
Settings row, the engine (steam, cutting out, fire) and that the damage comes back after
a save and a reload; `NH_COST=1` prints the cost frame by frame. Pictures from the chase
camera and from outside go to `web/test/shots/crashlook/`.

Before and after (before: `main`; the same test on both builds; "glass": panes cracked
or out; "untouched": cars on which nothing drawn had moved 3 cm, no panel was loose, no
glass cracked and no lamp out; at Very low the "before" rear run was not valid and is
left out; Low and High were run with the saloon):

**Very low, soft bodies off** (before: saloon, suv, boxtruck; after: saloon, hatch, suv, pickup, van, muscle, boxtruck, bus)

| Crash | Before: drawn body moved; panes cracked or out; lamps out; panels loose or off; cars that look untouched | After |
| --- | --- | --- |
| Wall, 30 km/h | 0 to 7 cm; glass 0 to 1; lamps 0 to 5; panels 0; untouched 0/3 | 10 to 23 cm; glass 0 to 2; lamps 6 to 12; panels 0 to 2; untouched 0/8 |
| Wall, 60 km/h | 6 to 22 cm; glass 0 to 3; lamps 0 to 8; panels 2 to 3; untouched 0/3 | 38 to 73 cm; glass 1 to 4; lamps 8 to 15; panels 2 to 4; untouched 0/8 |
| Wall, 100 km/h | 5 to 21 cm; glass 0 to 3; lamps 0 to 5; panels 2; untouched 0/3 | 61 to 105 cm; glass 1 to 5; lamps 8 to 12; panels 2 to 6; untouched 0/8 |
| Sideways into a wall, 45 km/h | 1 to 11 cm; glass 0 to 3; lamps 0 to 5; panels 0; untouched 0/3 | 15 to 23 cm; glass 2 to 3; lamps 0 to 6; panels 1 to 3; untouched 0/8 |
| Backwards into a wall, 40 km/h | not measured | 36 to 50 cm; glass 0 to 3; lamps 6 to 7; panels 0 to 2; untouched 0/8 |
| Tripped sideways at 60 km/h | 0 to 6 cm; glass 0; lamps 0 to 5; panels 0 to 1; untouched 1/3 | 20 to 48 cm; glass 0 to 2; lamps 2 to 8; panels 0 to 2; untouched 0/8 |
| Dropped 5 m | 0 cm; glass 0; lamps 0; panels 0; untouched 3/3 | 13 to 26 cm; glass 0; lamps 0 to 5; panels 0 to 1; untouched 0/8 |
| Into a standing car, 60 km/h | 20 to 31 cm; glass 0 to 4; lamps 5 to 10; panels 1 to 3; untouched 0/3 | 26 to 82 cm; glass 1 to 3; lamps 8 to 12; panels 1 to 3; untouched 0/7 |
| ... the car that was struck | 16 to 26 cm; glass 2 to 3; lamps 3 to 10; panels 2 to 4; untouched 0/3 | 64 to 83 cm; glass 3 to 4; lamps 6 to 10; panels 3 to 4; untouched 0/7 |

**Very low, soft bodies on** (before: saloon, suv, boxtruck; after: saloon, hatch, suv, pickup, van, muscle, boxtruck, bus)

| Crash | Before: drawn body moved; panes cracked or out; lamps out; panels loose or off; cars that look untouched | After |
| --- | --- | --- |
| Wall, 30 km/h | 24 to 41 cm; glass 0; lamps 0; panels 0 to 1; untouched 0/3 | 24 to 42 cm; glass 0 to 4; lamps 8 to 12; panels 0 to 2; untouched 0/8 |
| Wall, 60 km/h | 71 to 77 cm; glass 0; lamps 0; panels 2; untouched 0/3 | 70 to 100 cm; glass 1 to 5; lamps 8 to 14; panels 1 to 4; untouched 0/8 |
| Wall, 100 km/h | 106 to 150 cm; glass 0; lamps 0; panels 2 to 4; untouched 0/3 | 108 to 233 cm; glass 3 to 7; lamps 9 to 18; panels 2 to 4; untouched 0/8 |
| Sideways into a wall, 45 km/h | 9 to 13 cm; glass 0; lamps 0; panels 1 to 2; untouched 0/3 | 7 to 15 cm; glass 1 to 3; lamps 0; panels 0 to 2; untouched 0/8 |
| Backwards into a wall, 40 km/h | not measured | 26 to 69 cm; glass 0 to 3; lamps 6 to 10; panels 0 to 1; untouched 0/8 |
| Tripped sideways at 60 km/h | 26 to 68 cm; glass 0; lamps 0; panels 0 to 2; untouched 0/3 | 17 to 83 cm; glass 0 to 4; lamps 0 to 13; panels 0 to 3; untouched 0/8 |
| Dropped 5 m | 6 to 12 cm; glass 0; lamps 0; panels 0 to 1; untouched 0/3 | 4 to 11 cm; glass 0 to 2; lamps 0 to 8; panels 0 to 2; untouched 0/8 |
| Into a standing car, 60 km/h | 9 to 71 cm; glass 0; lamps 0; panels 0 to 2; untouched 0/3 | 32 to 108 cm; glass 1 to 5; lamps 8 to 14; panels 0 to 7; untouched 0/8 |
| ... the car that was struck | 1 to 25 cm; glass 2 to 3; lamps 3; panels 2; untouched 0/3 | 70 to 92 cm; glass 3 to 7; lamps 6; panels 2 to 4; untouched 0/8 |

**Low, soft bodies off** (before: saloon; after: saloon)

| Crash | Before: drawn body moved; panes cracked or out; lamps out; panels loose or off; cars that look untouched | After |
| --- | --- | --- |
| Wall, 30 km/h | 5 cm; glass 0; lamps 4; panels 0; untouched 0/1 | 19 cm; glass 0; lamps 8; panels 0; untouched 0/1 |
| Wall, 60 km/h | 17 cm; glass 0; lamps 7; panels 2; untouched 0/1 | 65 cm; glass 1; lamps 11; panels 2; untouched 0/1 |
| Wall, 100 km/h | 21 cm; glass 0; lamps 4; panels 2; untouched 0/1 | 100 cm; glass 1; lamps 8; panels 3; untouched 0/1 |
| Sideways into a wall, 45 km/h | 9 cm; glass 0; lamps 4; panels 1; untouched 0/1 | 23 cm; glass 3; lamps 4; panels 1; untouched 0/1 |
| Backwards into a wall, 40 km/h | 17 cm; glass 2; lamps 3; panels 2; untouched 0/1 | 44 cm; glass 2; lamps 6; panels 2; untouched 0/1 |
| Tripped sideways at 60 km/h | 5 cm; glass 0; lamps 4; panels 1; untouched 0/1 | 30 cm; glass 1; lamps 5; panels 0; untouched 0/1 |
| Dropped 5 m | 0 cm; glass 0; lamps 0; panels 0; untouched 1/1 | 25 cm; glass 0; lamps 4; panels 0; untouched 0/1 |
| Into a standing car, 60 km/h | 31 cm; glass 0; lamps 8; panels 1; untouched 0/1 | 82 cm; glass 1; lamps 8; panels 2; untouched 0/1 |
| ... the car that was struck | 16 cm; glass 3; lamps 6; panels 4; untouched 0/1 | 64 cm; glass 3; lamps 6; panels 4; untouched 0/1 |

**Low, soft bodies on** (before: saloon, suv; after: saloon)

| Crash | Before: drawn body moved; panes cracked or out; lamps out; panels loose or off; cars that look untouched | After |
| --- | --- | --- |
| Wall, 30 km/h | 24 to 33 cm; glass 0; lamps 0; panels 0 to 1; untouched 0/3 | 25 cm; glass 0; lamps 8; panels 0; untouched 0/1 |
| Wall, 60 km/h | 75 to 77 cm; glass 0; lamps 0; panels 2; untouched 0/2 | 75 cm; glass 1; lamps 8; panels 2; untouched 0/1 |
| Wall, 100 km/h | 127 to 128 cm; glass 0; lamps 0; panels 4; untouched 0/2 | 127 cm; glass 6; lamps 14; panels 4; untouched 0/1 |
| Sideways into a wall, 45 km/h | 13 cm; glass 0; lamps 0; panels 2; untouched 0/2 | 14 cm; glass 3; lamps 0; panels 2; untouched 0/1 |
| Backwards into a wall, 40 km/h | 45 cm; glass 0; lamps 0; panels 1; untouched 0/1 | 45 cm; glass 1; lamps 6; panels 1; untouched 0/1 |
| Tripped sideways at 60 km/h | 31 cm; glass 0; lamps 0; panels 1; untouched 0/2 | 27 cm; glass 1; lamps 0; panels 1; untouched 0/1 |
| Dropped 5 m | 7 to 8 cm; glass 0; lamps 0; panels 1 to 2; untouched 0/2 | 7 cm; glass 0; lamps 0; panels 1; untouched 0/1 |
| Into a standing car, 60 km/h | 6 to 9 cm; glass 0; lamps 0; panels 1 to 3; untouched 0/2 | 39 cm; glass 3; lamps 8; panels 2; untouched 0/1 |
| ... the car that was struck | 28 to 31 cm; glass 3 to 5; lamps 3; panels 2; untouched 0/2 | 79 cm; glass 4; lamps 6; panels 3; untouched 0/1 |

**High, soft bodies off** (before: saloon; after: saloon)

| Crash | Before: drawn body moved; panes cracked or out; lamps out; panels loose or off; cars that look untouched | After |
| --- | --- | --- |
| Wall, 30 km/h | 5 cm; glass 0; lamps 4; panels 0; untouched 0/1 | 19 cm; glass 0; lamps 8; panels 1; untouched 0/1 |
| Wall, 60 km/h | 17 cm; glass 0; lamps 7; panels 2; untouched 0/1 | 65 cm; glass 1; lamps 11; panels 3; untouched 0/1 |
| Wall, 100 km/h | 21 cm; glass 0; lamps 4; panels 2; untouched 0/1 | 100 cm; glass 1; lamps 8; panels 3; untouched 0/1 |
| Sideways into a wall, 45 km/h | 9 cm; glass 0; lamps 4; panels 1; untouched 0/1 | 23 cm; glass 3; lamps 4; panels 2; untouched 0/1 |
| Backwards into a wall, 40 km/h | 17 cm; glass 2; lamps 3; panels 2; untouched 0/1 | 44 cm; glass 2; lamps 6; panels 2; untouched 0/1 |
| Tripped sideways at 60 km/h | 6 cm; glass 0; lamps 4; panels 0; untouched 0/1 | 30 cm; glass 1; lamps 5; panels 2; untouched 0/1 |
| Dropped 5 m | 0 cm; glass 0; lamps 0; panels 0; untouched 1/1 | 25 cm; glass 0; lamps 4; panels 1; untouched 0/1 |
| Into a standing car, 60 km/h | 31 cm; glass 0; lamps 8; panels 1; untouched 0/1 | 82 cm; glass 1; lamps 8; panels 2; untouched 0/1 |
| ... the car that was struck | 16 cm; glass 3; lamps 6; panels 3; untouched 0/1 | 64 cm; glass 3; lamps 6; panels 4; untouched 0/1 |

**High, soft bodies on** (before: saloon; after: saloon)

| Crash | Before: drawn body moved; panes cracked or out; lamps out; panels loose or off; cars that look untouched | After |
| --- | --- | --- |
| Wall, 30 km/h | 26 cm; glass 0; lamps 0; panels 0; untouched 0/1 | 26 cm; glass 0; lamps 8; panels 0; untouched 0/1 |
| Wall, 60 km/h | 75 cm; glass 0; lamps 0; panels 2; untouched 0/1 | 75 cm; glass 1; lamps 8; panels 2; untouched 0/1 |
| Wall, 100 km/h | 128 cm; glass 0; lamps 0; panels 4; untouched 0/1 | 128 cm; glass 7; lamps 14; panels 4; untouched 0/1 |
| Sideways into a wall, 45 km/h | 13 cm; glass 0; lamps 0; panels 2; untouched 0/1 | 13 cm; glass 3; lamps 0; panels 1; untouched 0/1 |
| Backwards into a wall, 40 km/h | 45 cm; glass 0; lamps 0; panels 1; untouched 0/1 | 45 cm; glass 1; lamps 6; panels 1; untouched 0/1 |
| Tripped sideways at 60 km/h | 31 cm; glass 0; lamps 0; panels 1; untouched 0/1 | 27 cm; glass 1; lamps 0; panels 1; untouched 0/1 |
| Dropped 5 m | 6 cm; glass 0; lamps 0; panels 1; untouched 0/1 | 9 cm; glass 0; lamps 8; panels 1; untouched 0/1 |
| Into a standing car, 60 km/h | 46 cm; glass 0; lamps 0; panels 0; untouched 0/1 | 43 cm; glass 0; lamps 8; panels 0; untouched 0/1 |
| ... the car that was struck | 56 cm; glass 0; lamps 0; panels 0; untouched 0/1 | 54 cm; glass 0; lamps 6; panels 0; untouched 0/1 |

At 18 frames a second (`NH_FRAME_MS=55`, Very low, saloon): into a standing car at
60 km/h the soft body's front moved 40 cm and the struck car's rear 76; half a width to
one side at 100 km/h, 74 and 106 cm; with soft bodies off 82 and 64, 101 and 99. The
engine (`NH_EXTRA=1`): a soft body at 100 km/h into the wall smokes black after the
first crash and is on fire after the second; on the cheap model steam after the first,
grey smoke after the third, black after the fourth, fire after the fifth. Over a save
and a reload: 77 cm at the front before and after, the same pane, lamps and bumper,
damage 0.91 (a soft body); 66 cm, damage 0.32 (the cheap model).

Not done, or simplified:

- The cheap model's fold is worked out from one point, one direction and one speed per
  crash; it has no structure, so two crashes add up but do not interact, and a car on
  the cheap model does not roll over (it never did: the model rights itself in the air),
  so its roof is only flattened when it lands on it.
- Glass, lamps and mirrors of a soft body go by how far the cage has moved at a few
  points of each, not by forces.
- A kept soft body takes its shape again half a second to two seconds after the game is
  loaded (when the solver has the car and the mesh is bound to the cage); until then it
  is drawn as built.
- Pieces that fly are one grey shape; they do not take the car's colour.
- The "Potato" button still switches soft bodies off: on the owner's machine that is a
  decision about frame time that this piece could not measure. With them off the car
  folds as above; "Soft-body cars: On" with "Crash detail: Simple" is the next step up.
- Traffic that is not hit stays on rails and is drawn as built; only cars that have
  become physics cars (hit, taken, parked and struck) carry damage.

## Soft-body vehicle physics (optional, off by default)

`web/src/physics/` holds a node-and-beam soft-body solver and vehicles built on it, in
the manner of BeamNG: every vehicle is 126 to 192 point masses joined by 1,047 to 1,371
beams that stretch, bend for good and break. It is **switched on in the game by
default** (`settings.softBody` in `core/settings.js`; Settings, Picture, "Soft-body
cars"; the "Potato" button there switches it off, and the car is then on the cheap model,
which folds in a crash too: see "Crash damage that shows" above). The game has one marked hook (`SOFT-BODY HOOK` in `game/game.js` and
`core/settings.js`): the player's car, the physics cars within 30 m of the player and
those that have just been hit within 90 m run on the soft-body solver in a Web Worker
(up to the quality's cap), and everything else stays on the cheap model. So the car the
player drives is always a soft body: see "The seam with the game" below for what that
asks of the hook.

| File | Contents |
| --- | --- |
| `physics/softbody.js` | the solver: nodes, beams (normal, bounded with stops, push-only props, pull-only straps), yield, break, anti-roll couplers, ground and static contact, vehicle against vehicle, the stability rule |
| `physics/softbody_vehicle.js` | body types, the builder (cage, crumple zones, engine, panels, suspension, steering), tyres, engine, gearbox, differentials, brakes, aerodynamics, damage, skinning helpers |
| `physics/softbody_worker.js` | `SoftbodyHost`: promote and demote, the cap by quality, the Blob-URL worker (SharedArrayBuffer or transferred arrays) with a main-thread fallback, interpolation |
| `physics/softbody_game.js` | the optional hook: wraps a game `Car` so that the rest of the game does not notice |
| `test/softbody.test.mjs` | the tests (plain `node`, about a minute; prints every number below) |
| `test/softbody_bench.mjs` | cost per sub-step and vehicles per frame |
| `test/build_softbody_demo.mjs`, `softbody_demo.src.js`, `softbody_demo.html` | a standalone page to look at the physics alone (double-click the HTML) |
| `test/softbody_demo_shots.mjs`, `softbody_game.mjs` | Chromium: screenshots of the demo (`test/shots/softbody/`), and the hook inside the built game |
| `test/softbody_seam.mjs` | Chromium, the lite build: one check for each defect found where soft bodies meet the rest of the game (below) |
| `test/softbody_cost.mjs` | Chromium, the lite build: what a promotion costs the main thread, counted as work |

```
node web/test/softbody.test.mjs         # exit code 1 if a check fails; "crash" etc. as an argument runs a part
node web/test/softbody_bench.mjs
node web/test/build_softbody_demo.mjs && node web/test/softbody_demo_shots.mjs
node web/build.mjs && node web/test/softbody_game.mjs
node web/build.mjs --lite && node web/test/softbody_seam.mjs [check ...] && node web/test/softbody_cost.mjs
```

### How it is built

Axes as the car meshes: x to the vehicle's left, y up, z forwards, origin on the ground
midway between the axles.

- **Cage**: a lattice of 3 (across) x 4 (up) x 8 or 9 (along) nodes over the body, every
  cell braced along its edges, face diagonals and body diagonals, rails running on past
  one station. Each cell between two stations is a zone: front or rear crumple (weak),
  cabin (strong; its roof layer weaker than its floor), body (cargo). Index of node
  (i, j, k) is `i + 3 * (j + 4 * k)`: i = 0 right, 2 left; j = 0 floor, 3 top; k = 0
  rear. These are the first `3 * 4 * nz` nodes of every vehicle.
- **Engine and gearbox**: six heavy nodes braced into a block, on 18 mounts that bend at
  20 kN and tear at 45 kN (for a 1.5 t car), each with a damper; props that stack the
  block against the structure once it has been pushed far enough.
- **Doors, bonnet, boot or tailgate**: five nodes each, on hinge beams and latch beams
  that break under load (a door's latch at 5 kN per beam, a lid's at 9 kN, hinges at 20 to
  30 kN), props that keep them from swinging in through the car, a check strap on doors.
  **Bumpers**: three nodes on 13 mounts that break at 7 kN or when crushed by half.
- **Suspension** per wheel: a hub carrier of five nodes (axle inner and outer, lower and
  upper joint, steering arm), two lower and two upper arm beams to a subframe of five
  nodes, a tie rod, and one bounded beam that is spring, damper and bump stops. An
  anti-roll bar couples the two springs of an axle. Arms and tie rods bend at about
  twice the hardest driving load, so a kerb or a crash leaves a wheel out of line.
- **Steering**: the front tie rods end on two rack nodes; steering moves where those
  nodes rest (the rest lengths of the beams that hold them).
- **Wheels** are not node rings: each is a spin state on its hub carrier with a tyre model
  (radial spring from 22 mm of static squash, load-sensitive grip, combined slip through
  one force curve, relaxation lengths so that it also holds a parked car, rolling
  resistance, burst at 4.5 times the static load or by `burstTyre()`). So there are no
  pressure beams.
- **Drivetrain**: torque curve, idle governor, a clutch as a viscous coupling as stiff
  as the step allows, automatic gearbox (the game's ratios), open differentials (a
  limited slip on the sports types), a centre differential with a viscous lock for AWD,
  traction control, brakes with ABS, handbrake on the rear wheels, drag and downforce.
- **Body softness**, the one tuning factor: `vehicleParams(type, { softness })`, default
  1 (on the soft side: see the table of dents below), 0.5 a stiff body, 2 a very soft
  one. It divides the stiffness of the body and the forces at which metal bends and
  hinges, latches and mounts let go. The hook reads `settings.softBodySoftness`.

| Type | Nodes | Beams | Cage | Mass kg | Front axle | CG height m |
| --- | --- | --- | --- | --- | --- | --- |
| sedan | 180 | 1260 | 3x4x8 | 1550 | 60 % | 0.52 |
| hatch | 180 | 1260 | 3x4x8 | 1400 | 62 % | 0.54 |
| suv | 180 | 1260 | 3x4x8 | 2100 | 54 % | 0.72 |
| pickup | 192 | 1371 | 3x4x9 | 2250 | 56 % | 0.73 |
| van | 170 | 1200 | 3x4x8 | 2350 | 52 % | 0.88 |
| truck | 177 | 1284 | 3x4x9 | 7500 | 42 % | 1.22 |
| bus | 172 | 1253 | 3x4x9 | 11500 | 38 % | 1.10 |
| sports | 170 | 1200 | 3x4x8 | 1700 | 53 % | 0.50 |
| bike | 126 | 1047 | 3x4x8 | 300 | 50 % | 0.45 |

The game's car kinds map onto these with their own dimensions, profile, engine and gears:
`paramsFromSpec(kind, SPECS[kind])` (saloon, police, taxi: sedan; muscle, super: sports).

### Stability

Semi-implicit Euler at a fixed 1920 Hz (16 sub-steps per 120 Hz tick). For one damped
oscillator stepped that way the step matrix is stable when `h^2 w^2 + 2 h d < 4`. With
Gershgorin's bound on the stiffness and damping matrices this becomes, for every node i,

    sum over its beams of ( k h^2 + 2 h c )  <=  2 * 0.7 * m_i

The builder gives each structural beam an equal share of what its two nodes may carry
(times a factor of at most 1, with the unused part going into damping), counts springs,
dampers and tyres against the same allowance, and scales down anything that breaks the
rule (`body.stability` reports it; nothing is clamped in the nine types). So stiffness
follows node mass: about 1 MN/m per cabin beam in a 1.5 t car. A stiffer body needs a
higher sub-step rate or heavier nodes.

### The interface

Directly (one thread; this is what the tests and the demo use):

```js
import { SoftWorld, SOFT } from './physics/softbody.js';
import { SoftVehicle, vehicleParams, paramsFromSpec, bindPoints, skinPoints } from './physics/softbody_vehicle.js';

const world = new SoftWorld({ substeps: 16, env });       // env: see below
const car = new SoftVehicle(world, paramsFromSpec('saloon', SPECS.saloon));   // or vehicleParams('sedan', { softness: 1.2 })
car.place(x, groundY, z, yaw);                            // on its wheels, at rest
car.controls.throttle = 1;                                // throttle, brake, steer (+1 right), handbrake: the game's inputs
const alpha = world.advance(dt);                          // whole 120 Hz ticks; alpha = how far into the next one (or world.tick())

car.framePos, car.frameQuat           // the vehicle's origin and attitude (a frame fitted to the cabin), world
car.vel, car.angVel, car.speed, car.forwardSpeed, car.rpm, car.gear, car.gearLabel(), car.load, car.skid
car.wheelState                        // Float32Array, 14 numbers per wheel (front left, front right, rear left, rear right):
                                      //   hub xyz and axle direction xyz in the vehicle's frame, steer angle (+ left), spin angle,
                                      //   spin rate, slip ratio, slip angle, load N, skid 0..1, state (0 in the air, 1 on the road, 2 burst)
car.cageLocal, car.cageRest           // Float32Array 3 * nCage: cage nodes now and undamaged, in the vehicle's frame; car.meta.dims
car.partState                         // Float32Array, 8 per part: state (0 attached, 1 open or loose, 2 detached), centroid xyz
                                      //   in the frame, quaternion from its rest attitude; names in car.meta.parts[i].name
car.damage                            // 0 as new .. 1 a wreck
car.damageReport()                    // { damage, energy (J of bent metal), broken, groups: { name: { broken, of, energy } },
                                      //   parts: { door_fl: 'attached' | 'open' | 'detached', ... }, deform: { front, cabin, rear, max } (m), tyresBurst }
car.impact, car.impactPos, car.brokeThisTick              // hardest contact of the last tick (m/s) and where: for sound
car.scrape                                                // fastest sliding of a node along a wall or a post in the last tick (m/s)
car.burstTyre(i); car.body.impulseAt(x, y, z, jx, jy, jz, radius)             // a bullet; a push
car.setPose(px, py, pz, qx, qy, qz, qw, vx, vy, vz, wx, wy, wz); car.rigidState(); car.saveDamage(); car.loadDamage(d); car.dispose()
```

`env` is what the game supplies, sampled into a patch of 24 x 24 heights under each body
and a list of up to 64 static shapes whenever the body nears the patch's edge (not per
node, not per sub-step):

```js
env = {
    height(x, z, y) { return groundHeight; },             // y: about the height of the body (for bridges and ramps)
    statics(x, z, r, out, max) { ...; return count; },    // fill out with 10 numbers per shape:
    //   box:      SOFT.S_BOX, x, z, half x, half z, cos, sin, y0, y1, 0       (the game's box, OBB and y range)
    //   cylinder: SOFT.S_CYL, x, z, radius, 0, 1, 0, y0, y1, 0
    //   triangle: SOFT.S_TRI, ax, ay, az, bx, by, bz, cx, cy, cz              (normal towards where vehicles are)
    grip(x, z) { return 1; },                             // optional: tyre grip of the surface (wet, sand)
};
```

Nodes collide with the ground, with boxes (sides and top), cylinders and triangles; the
cage's surface edges collide with posts and with the upright edges of boxes, so a lamp
post does not slip between two nodes. Vehicles collide node against the other's cage
triangles (164 or 184 of them) after an AABB test, with an impulse shared between the
node and the triangle's three nodes.

**For the car meshes.** A mesh that wants to follow the body gets the displaced cage
node positions (`cageLocal`, in the mesh's own coordinates) and the undamaged ones
(`cageRest`), with `dims = [3, 4, nz]`. Either deform by lattice in the mesh's own code,
or use the helpers: `bind = bindPoints(car.meta, restPositions)` once (eight nodes and
weights per vertex), then `skinPoints(bind, cageLocal, cageRest, restPositions, out)`
whenever the shape has changed (the hook does so only when `plastic` or `broken`
change). The hook calls `car.setCage(cage, handle)` if a `Car` has that function and
otherwise moves `car.bodyGeo`'s vertices itself. Detachable parts are named `door_fl`,
`door_fr`, `door_rl`, `door_rr`, `bonnet`, `boot`, `bumper_f`, `bumper_r`; their
attachment points are the beam groups `<part>.hinge`, `<part>.latch` and
`<part>.mount`, and `partState` gives each part's state and rigid movement.

Beside the game (what the hook uses):

```js
import { SoftbodyHost } from './physics/softbody_worker.js';
const host = new SoftbodyHost({ quality: 'high', env });  // worker from a Blob URL if it can, else the main thread; host.mode
host.prepare(key, params);                                // true once the solver has built this kind (in pieces, about half a second):
                                                          //   promote() without it works, but stops every soft body for a tenth of a second
const h = host.promote({ params, pos, quat /* or yaw */, vel, angVel, damage: saved });   // null when host.full
host.setControls(h, controls);
host.update(dt);                                          // once per frame
host.sample(h);                                           // h.pos, h.quat, h.cage, h.wheels, h.parts between the last two ticks
h.speed, h.rpm, h.gear, h.damage, h.skid, h.plastic, h.broken, host.events(h)   // { impact, pos, broke, scrape } since last asked
h.nodes, h.beams, h.bent                                  // how many nodes and beams the body has, and how many beams are bent for good
                                                          //   (rest length off by more than half a percent; the frame counter shows them)
const out = host.demote(h);                               // { pos, quat, vel, angVel, rpm, gear, damage (give back to promote), damageLevel, cage }
const seq = host.kick(h, dv, dw, at);                     // a rigid push; h.cur shows it once host.acked >= seq (see the seam, below)
host.impulse(h, x, y, z, jx, jy, jz, r); host.burstTyre(h, i);
host.setPose(h, pos, quat, vel, angVel);                  // h.cur and h.prev have the new pose at once
```

Every frame the host sends has a number and the state that answers it carries the
number back: `host.acked` is the last frame answered. A state made before a `setPose()`
reached the simulation is not taken for that body.

Caps on soft bodies at once: very low 2, low 2, medium 4, high 6, ultra 10
(`SoftbodyHost.CAPS`), and 2 with "Crash detail: Simple" whatever the quality.
The worker never runs more than 6 ticks (50 ms of game time) per message and the host
never has more than 3 messages outstanding: if the machine cannot keep up, the soft
bodies go into slow motion and `host.stats.load` (solver time per game time) says so;
the frame rate does not go with them.

### The seam with the game

`physics/softbody_game.js` replaces a `Car`'s `step()`, `syncVisual()`, `place()`,
`repair()` and `crash()` while it is a soft body. The game sees the soft body one frame
late on the main thread and two or more through the worker; most of what follows is
about that. Each point has a check of the same name in `test/softbody_seam.mjs`.

- **Pushes from the game** (`kick`, `near`). The game's car-to-car contact (`game/collide.js`)
  changes `car.vel`; the soft `step()` sends the change to the solver as a kick and keeps
  it in a list until the solver's state shows it, adding what is still on its way to
  the velocity and spin the `Car` shows. Otherwise the game would give the same impulse
  again on every step until the state caught up (a car that hit a bus used to leave it
  backwards at up to 58 m/s). A kick also carries the place the game gave it at: the
  solver puts the body back to there along the push if it has run further in meanwhile,
  and the `Car` is not shown further in either. Two soft bodies get nothing from
  `collide.js` (they collide node by node in the solver; the pair is still reported for
  the sound and for who rammed whom), so every change that reaches `step()` is passed
  on, whatever stands next to the car.
- **Things that can break** (`post`). Lamp posts, shelters, phone boxes and hydrants are
  not in the solver's list of statics: the game breaks them when the car is faster than
  0.6 of their break speed. Below that the hook holds the car off with a kick along
  the contact normal (no speed into the thing, out again at up to 1.5 m/s while inside),
  with the place of the touch, so a slow car does not creep through.
- **Reset and garage** (`reset`). `place()` moves the soft body and the host's copy of
  its state at once, so the repair that follows (which demotes the car to that copy)
  leaves it where it was put. `repair()` also puts back panels and wheels the solver
  had moved, and a demoted car's `softHandle` is cleared (`tyre`): the effects read
  burst tyres and loose panels from it.
- **Garage upgrades** (`tune`). The soft body is built from the car's spec. When
  `applyTune()` changes mass, power, torque, grip, brake or spring stiffness, the next
  pass (four a second) demotes the car and promotes it again from the new numbers, with
  its damage, once the solver has the new kind ready. The suspension upgrade raises the
  ride frequency; armour divides the damage the game counts.
- **Parts** (`parts`). The soft `syncVisual()` ends with `updateParts()` as the `Car`'s
  own does: doors that people open, indicators, reversing lamps, the roof lamps' clock,
  tint and calipers.
- **Who is promoted** (`centre`). Distances are measured from `game.playerPos()`: on a
  motorbike, in a boat or an aircraft that is the vehicle, not where the player got on.
- **Scrape** (`scrape`). The solver reports the fastest sliding of a node along a wall
  or a post (`events(h).scrape`); the hook sets `car.scraping` from it for the sound.
- **The cost of a promotion** (`test/softbody_cost.mjs`). Nothing of the vehicle is
  built on the main thread. The solver builds a kind of vehicle ahead of its first
  promotion and in pieces (`host.prepare()`; the 240 settling ticks are done a few at a
  time between frames, so the bodies in play keep their ticks), and the car stays on
  the cheap model for that half second. The mesh is bound to the cage after the
  promotion, 600 vertices a frame (`car.bindCage`, 4,000 a frame once a dent waits),
  and `setCage()` is only called when there is damage to show, at most 30 times a
  second. What is left in the promotion's frame is the ground patch (576 heights) and
  one message of about 5 kB.

- **Straight driving** (`straight`, and `test/straight.test.mjs` without a browser). "Whenever
  I drive, the car leans to one side." A car driven straight on a flat road for 200 m must keep
  its roll under 0.5 deg and end less than 0.3 m to the side of its line; pulling away on a road
  that falls 0.07 deg across (the town's lanes fall up to about that much), it may drift a
  little down the fall, the same either way, with its driven wheels turning together.
  **The cause**: the traction control let the driven wheels slip to 0.16 before it eased the
  throttle, past the peak of the tyres' grip at 0.10, and past the peak the wheel that slips
  more grips less. At full throttle from a standstill both driven wheels ran there for a
  second or two; the open differential gives both the same torque, so the slightest difference
  between them (a 0.1 % difference in load from a 0.07 deg crossfall, the unevenness of the
  ground) made one push harder than the other, and the car turned a little while pulling away
  and held that line. Light, powerful cars with an open differential were worst (the hatch: 4.85
  rad/s between its front wheels, 0.7 to 1.4 m to the side over 200 m in the game); the sports
  cars, with a limited-slip differential, hardly moved. **The fix** (`softbody_vehicle.js`):
  traction control eases the throttle at the peak (slip 0.10), where a wheel that slips more
  also grips more and the two even out by themselves; and for an open differential it takes
  torque from a driven wheel that slips past 40 % of the peak by more than the other and gives
  it to the other, as braking that wheel would. Acceleration and braking stay within the
  checks of `softbody.test.mjs`. Measured (to the side over 200 m; + is up the fall):

  | Model | Flat road, before / after | 0.07 deg crossfall from rest, before / after | Driven wheels apart, before / after |
  | --- | --- | --- | --- |
  | muscle (the starting car; limited-slip) | 0.000 / 0.000 m | -0.10 / -0.24 m | 0.01 / 0.01 rad/s |
  | hatch | 0.000 / 0.000 m | +1.09 m from a standing start (-0.29 after a moment on the handbrake) / -0.18 m | 4.85 / 0.18 rad/s |
  | pickup | 0.000 / 0.000 m | +0.82 (+0.41) / -0.19 m | 2.94 / 0.31 rad/s |
  | SUV | 0.000 / 0.000 m | -0.27 / -0.27 m | 0.01 / 0.01 rad/s |
  | van | 0.000 / 0.000 m | -0.25 / -0.25 m | 0.10 / 0.59 rad/s |
  | saloon | 0.000 / 0.000 m | -0.33 / -0.32 m | 0.01 / 0.45 rad/s |

  (A road that falls 0.01 deg across: the hatch ended 0.19 m up the fall before and 0.01 m down
  it after.) In the game (`straight`, through the hook and its worker, on a real road that falls about
  0.07 deg across) the hatch ended 0.68 to 1.43 m to the side in five runs before (once it
  went into the kerb), the others 0.02 to 0.05 m; after, the hatch 0.05 m, the muscle 0.004,
  the pickup 0.06, the SUV 0.05 and the van 0.04 m; roll stayed at 0.02 deg on average and
  0.13 at most for all of them, before and after. The rest was looked at and is symmetric: the solver's builder and
  the cheap rigid model drive dead straight on a flat road for all 143 models (0.000 deg,
  0.000 m, equal loads on each axle); every model's wheels are in mirror pairs; the body, its
  glass and its four levels of detail are symmetric about the middle (the full body has 1,300
  more vertices on the left: the steering wheel); the wheels' camber and toe are mirrored; the
  camera does not roll; the cage is not bent by driving. Things that make a car lean and pull
  and are meant to: a burst tyre (a single 12 cm kerb edge struck at 43 km/h bursts the light
  hatch's front tyre), suspension arms bent by a crash or a kerb, dents from an earlier crash;
  a garage repair puts them right.

### Numbers (`node web/test/softbody.test.mjs`, all checks pass)

- **Rest**: a sedan let go 30 cm above the road lands at 2.2 m/s and settles; from 5 s
  to 60 s it moves 0.000 mm, its fastest node 0.013 mm/s, kinetic energy at most 2e-8 J;
  nothing bent or broken; the wheel loads add up to its weight. The system's energy
  (body and tyres) never rises by more than 0.9 J of 13 kJ between samples (the tyres'
  sideways deflection is not in the sum). All nine types stand still on their wheels.
- **Shape**: strain / yield at most 0.15 standing and 0.72 in full-throttle starts,
  1 g braking and 0.9 to 1.1 g cornering (sedan, SUV, sports); nothing bent.
- **Energy, closed system** (a body alone in space, elastic): with damping, never above
  its start and falling (10.8 to 9.5 kJ in 5 s); without damping, within 0.35 %; linear
  and angular momentum kept to 1e-15.
- **Stability limit**: two masses on a spring are stable at `h^2 w^2 = 3.9` and blow up
  at 4.1, as derived; a spring asked for at 1e12 N/m is built at the limit (6.5e6 N/m
  between two 2 kg nodes) and is stable; a lattice of 125 nodes from 0.25 to 100 kg with
  every beam at its full share keeps its energy below 1.04 of the start (the explicit
  scheme's energy error near 1/h) and falls from there; all nine bodies shaken at
  3 m/s per node only lose energy.
- **Wall at 50 km/h** (sedan): front pushed back 39.9 cm on average (42.7 at most), the
  largest movement of a cabin node 3.5 cm; peak 24 g; 87 of 149 kJ into bent metal;
  bonnet open, front bumper off, doors shut.
- **Wall, by speed and type** (front crush / largest cabin node movement / damage):

| Type | 30 km/h | 60 km/h | 90 km/h |
| --- | --- | --- | --- |
| sedan | 16.3 cm / 0.4 cm / 0.21 | 57.8 cm / 10.3 cm / 0.56 | 85.6 cm / 37.0 cm / 0.80 |
| hatch | 14.3 / 0.1 / 0.20 | 44.4 / 18.5 / 0.53 | 73.1 / 36.8 / 0.79 |
| suv | 17.3 / 0.7 / 0.22 | 66.5 / 0.7 / 0.57 | 99.6 / 4.0 / 0.83 |
| pickup | 16.5 / 0.8 / 0.22 | 67.7 / 4.2 / 0.56 | 102.7 / 6.9 / 0.82 |
| van | 20.0 / 0.5 / 0.27 | 72.5 / 0.9 / 0.60 | 94.3 / 14.3 / 0.80 |
| truck | 23.4 / 8.7 / 0.23 | 63.5 / 18.7 / 0.57 | 68.7 / 38.7 / 0.79 |
| bus | 16.3 / 8.2 / 0.21 | 65.7 / 24.1 / 0.49 | 125.7 / 21.6 / 0.71 |
| sports | 18.4 / 0.6 / 0.21 | 58.7 / 21.3 / 0.60 | 88.7 / 39.8 / 0.84 |
| bike | 1.9 / 0.8 / 0.16 | 14.6 / 3.6 / 0.55 | 43.7 / 6.5 / 0.76 |

- **Softness** (sedan, 50 km/h, front / cabin): 0.5: 25.0 / 0.7 cm, bonnet and bumper
  stay on; 1: 39.9 / 3.5 cm; 2: 69.2 / 30.0 cm.
- **Offset** (40 % overlap, 56 km/h): the struck side pushed back 74.9 cm, the other
  8.3 cm; the front ring turned 23 degrees against the cabin; the car ends turned 26
  degrees, its front wheels pointing 5 degrees apart with the steering straight.
- **Rollover** (tripped sideways at 60 km/h, three turns): roof nodes moved up to 7.5 cm,
  floor nodes 6.5 cm, 6.5 kJ into the cabin, two doors sprung open.
- **Latches**: at 10 km/h nothing opens (six of 13 bumper mounts break: it hangs); at
  60 km/h the bonnet is open and the bumper off, doors shut; at 110 km/h both front
  doors are open too.
- **Post** (12 cm radius, 40 km/h, between two columns of the cage): stops the car; a
  dent 1 m deep where it went in.
- **Two vehicles**: in space, sedan at 14 m/s against SUV at -8 m/s: total momentum kept
  to 4e-15, they leave together at 1.6 and 1.2 m/s with 81 + 54 kJ of bent metal; on the
  road, a sedan at 50 km/h into a standing hatch: momentum within 0.1 % over the impact,
  the sedan's front dented 12.8 cm, the hatch's rear 38.5 cm.
- **Driving**:

| Type | kW / kg | 0-60 km/h | 0-100 km/h | 100-0 km/h | Steady turn | Roll |
| --- | --- | --- | --- | --- | --- | --- |
| sedan | 152 / 1550 | 4.3 s | 8.8 s | 43.6 m | 0.89 g | 5.0 deg |
| hatch | 180 / 1400 | 3.7 s | 6.5 s | 44.6 m | 0.91 g | 5.3 deg |
| suv | 216 / 2100 | 4.0 s | 8.4 s | 44.5 m | 0.80 g | 6.3 deg |
| pickup | 298 / 2250 | 4.0 s | 7.6 s | 44.0 m | 0.82 g | 4.9 deg |
| van | 138 / 2350 | 4.7 s | 11.8 s | 46.1 m | 0.63 g (part lock) | 4.4 deg |
| truck | 210 / 7500 | 8.0 s | 25.4 s | 48.7 m | 0.50 g (part lock) | 3.2 deg |
| bus | 220 / 11500 | 11.4 s | 40.6 s | 57.0 m | 0.41 g (part lock) | 2.6 deg |
| sports | 339 / 1700 | 3.1 s | 5.7 s | 40.2 m | 0.92 g | 2.8 deg |
| bike | 150 / 300 | 2.5 s | 4.0 s | 60.5 m (0.7 brake) | 1.03 g | 38 deg lean |

- **Reverse, handbrake, tyres**: holding the brake at a standstill selects reverse; the
  handbrake locks the rear wheels at 84 km/h; a burst front left tyre turns the car 5.5
  degrees to the left in 3 s; a 3 m drop bursts all four tyres.
- **Determinism**: two runs of a 5 s scenario (a sedan drives into a pickup and a wall)
  give the same hash of all positions, velocities, rest lengths and broken flags; the
  worker (both ways of passing state) gives the same hash as the main thread.
- **Promote and demote**: after a 60 km/h crash the state handed out and back in
  reproduces damage, broken beams, part states and the cage shape exactly, position to
  0.00 mm and velocity to 1e-14 m/s; the wreck then stands still.

### Cost, and what is realistic

Measured with `node web/test/softbody_bench.mjs` on the build machine (4 x Xeon 2.1 GHz,
shared: the load average was 14 to 17 during every run, so these are CPU time of the
process, and the true figures on a quiet machine may be somewhat better):

- **25 to 30 microseconds per sub-step per vehicle** (20 for the bike), the same while
  driving and while crashing; 22 of them are the beam loop (17 ns per beam), 1.2 the
  wheels and drivetrain, 2.4 integration and ground contact.
- At 1920 Hz a 22 ms frame (45 fps) is 42.2 sub-steps: **1.1 ms of solver per vehicle
  per frame, 5 % of one core**. Ten sedans, two of them colliding: 10.6 ms per frame,
  48 % of a core. About 18 would fill a whole core.
- In the worker the solver has a core of its own, so on this machine the caps (2, 4, 6,
  10) leave it at 10 to 50 % of that core. On a laptop with a free core expect the
  same; on battery or with a core of half the speed High still fits (6 vehicles, about
  13 ms per 22 ms frame) and Ultra is at the edge. On the main-thread fallback the
  solver shares the frame with drawing: 4 vehicles cost 4.2 ms of every frame here,
  which is why Medium is 4.
- **Honest summary**: a browser runs a handful of full soft bodies, not a street of
  them. Two to six on a laptop, ten on a desktop; the traffic stays on the cheap model
  and is promoted when it is near the player or hit.

### Limits and what was not verified

- Run in the game only through the hook's tests (`softbody_game.mjs`,
  `softbody_seam.mjs`, `softbody_cost.mjs`) with software rendering. Not played by
  hand; the frame rate with it on has not been measured on real hardware.
- The game's box contact still decides what a soft car and a cheap-model car do to
  each other: one impulse at a corner of the boxes, with the spin that gives. After a
  hard crash the soft car's box can stay up to a metre inside the other's (its own
  front is that much shorter by then).
- Moving a car's vertices to follow the cage takes 2 to 8 ms each time the shape
  changes on the build machine (at most 30 times a second, 10 with "Crash detail:
  Simple"): a crash costs that per update, for the vertices whose cage nodes have moved
  (see "Crash damage that shows", Cost).
- With the hook on, a promoted car's mesh follows the cage and its doors, bonnet, boot
  and bumpers follow the solver's parts (`applySoftState` in `vehicles/cage.js`). Wheels
  follow their hubs. Props that break off and parked cars that wake up are handled by
  the game as before; a bump from a cheap-model car arrives in the solver as a push plus
  a dent at the point of contact, not node by node, and the drawn body takes the cheap
  model's fold there as well (`vehicles/crumple.js`), so that it shows the crash. Two soft bodies have been
  run side by side in the game (`softbody_seam.mjs`); two soft bodies colliding there
  are covered by the solver's tests but not by a run of the game.
- Cars do not collide with their own parts (a door can swing a little way into the
  wheel arch) and two vehicles collide node against triangle only: two cages can
  interlock edge to edge by some centimetres.
- Tyres are a model on a hub, not soft rings: no sidewall bulge, no kerb pinch.
- The motorbike is the weakest type. It stays upright because a couple on the frame
  balances it and holds it on the line the steering asks for (a rider's job, done here
  by an outside torque); it is governed to 133 km/h because above about 145 km/h its
  steering weaves; hard cornering bends its frame a little (240 J at 1 g). The game's
  own motorbikes are untouched.
- Tall types tip over if thrown into full lock at speed (the van and the truck at
  54 km/h), as their track and centre of gravity say they should; the steady-turn
  figures for them are at part lock.
- SharedArrayBuffer was exercised in node's worker threads only: a page opened from
  `file://` is not cross-origin isolated, so browsers there use transferred arrays (that
  path was run in Chromium by the demo).
- Sound and smoke are not wired to the soft body's own numbers (`wheelState` slip and
  skid): the hook fills the fields the game's audio already reads (rpm, load, skid,
  and the scrape along walls from `events()`).
- Only Chromium (software rendering) was used; Firefox and Safari not tried.
screen, and that saved progress comes back after a reload. For the guns it checks that
the catalogue holds fifty and each builds with every part it takes, that the player
starts with the pistol, aiming, firing and reloading, that nothing fires in a menu or
the shop, the weapon wheel by mouse and by gamepad, number keys and fire modes, what a
bullet does to a car (body, glass, tyre) and to people (wounded, killed, blood only when
switched on), the stars, the police shooting back, the hospital, buying a gun and seven
parts at Harbor Arms (money, mesh and numbers), the range, and that guns, attachments,
ammunition and armour come back from the save. Screenshots of aiming, the weapon wheel,
a firefight and the gunsmith page are taken at 1366x768.

## Weather and disasters

The weather is a simulation, not a random pick, and it is local: it can rain in one
county while the sun shines in the next, and a shower can be driven out of.

**The simulation** (`src/world/weather/sim.js`, no drawing in it: it runs in node for the
tests) has three layers.

1. *The air over the whole map*: pressure, the humidity and temperature of the air mass,
   the prevailing wind and its gales, as smooth functions of game time. Low pressure
   means unsettled weather. The season sets the mean temperature (the calendar moves six
   days in a game day; the settings can hold a season), the hour of the day swings it
   (most under a clear sky, warmest at three in the afternoon, coldest before dawn), and
   it falls with height, so the hills get snow while the shore gets rain.
2. *Systems that travel with the wind*: showers, thunderstorm cells (some with a hail
   core), fronts (a broken band of rain with colder air and a wind shift behind it), fog
   banks that gather in the lowest ground at night, dust clouds off dry country. They
   are born at the upwind edge of the map at a rate that follows the pressure and the
   humidity, cross it in some game hours and die. Their sizes are those of real cells
   (0.5 to 2 km across), their number grows with the map: the same code serves the
   14 km² island and a map of 120 km².
3. *The ground*, on a coarse grid (about 50 m cells on the island, 140 m on 120 km²;
   some 6,000 cells either way, a few rows of it brought up to date each frame): how wet
   it is, puddles (they outlast the wet), snow depth in centimetres, ice, how dry the
   country has become, how much rain fell lately.

From these, any place has a temperature, humidity, pressure, wind speed and direction,
cloud cover, precipitation and its kind, visibility, and a name: clear, hazy heat,
partly cloudy, overcast, drizzle, rain, thunderstorm, fog, mist, strong wind, hail, snow,
sleet, dust storm. Everything random comes from one generator whose state can be copied:
the forecast is the simulation itself run 24 game hours ahead, so what it says is what
happens (unless a disaster or a change of setting interferes).

**What is drawn and felt** (`src/world/weather/weather.js`, `precip.js`, `cover.js`;
`src/game/weather/`):

| | |
| --- | --- |
| Sky, light, air | Cloud cover and overcast from the simulation at the camera; fog, mist, falling snow, dust and smoke thicken and tint the game's own distance haze (they multiply the fog the sky sets from the draw distance and never replace it; the simulated visibility sets a floor under it, so fog hides at 100 m whatever the draw distance) |
| Rain, snow, hail, dust | Rain slants with the real wind; snow flakes, hailstones, dust clouds and wind-blown litter are each one instanced mesh moved in its vertex shader; counts follow the picture quality and are halved by Effects: reduced |
| Lightning | Strikes fall inside the storm cells, at real places, counted in real seconds (a strong cell about once in eight seconds, a held thunderstorm once in seven, never two within 2.2 s of each other): the flash lights the sky and clouds by its distance (a faint glow from 4 km and more) and the ground only from a strike within 1.5 km, a stroke and a weaker return stroke a tenth of a second later; the bolt stands where it struck; the thunder arrives late by the distance (343 m/s, up to 20 s for a strike 7 km away). A strike near the player can set what it hits alight (a tree, a bench, a bin: the crime system's fire, `src/crime/fire.js`); one in dry open country can start a wildfire; one in town can cut the power to the blocks round it for a while (windows dark there, street lamps out) |
| The ground | Wet roads and puddles that fill and dry (the road materials' own wetness, now from the ground grid); snow that settles on the ground, on roofs and tree tops and melts: a few lines added to every standard material of the world read a snow map and whiten what faces up, with one uniform that switches it off on a day without snow |
| Driving | Grip: wet a fifth less, snow up to a third less, ice more than half, hail a seventh (the same number for the cheap car model and the soft-body solver); spray behind wheels on a wet road and powder on a snowy one, from traffic too; deep snow drags at cars; headlamps come on in murk and show as beams in fog, rain and snow; rain on the glass and a wiper that speeds up with the rain in the bonnet view |
| Wind | Pushes vehicles sideways by their flank area and weight (a van or a bus much more than a sports car, motorbikes most), rolls tall ones in a hurricane, drifts and buffets aircraft, leans on the player; trees sway harder and, in a strong wind, lean away from it (one uniform, `uWindL`, in the leaf material), flags on town-centre roofs stream with it, litter flies, light street furniture is knocked over in a gale (the heavier the stronger the wind); boats make leeway downwind, swing their bow into the wind when slow and heel in the gusts (`vehicles/boat.js`); waves on the sea by the wind speed, higher in a thunderstorm |
| People | Four in ten carry an umbrella and put it up; the rest run and are gone; coats and hats below 9 °C; up to four fifths fewer people out in bad weather; they trudge in deep snow |
| Traffic | Slower on wet, snowy, icy or foggy roads (down to 45 %), and less of it |
| Told to the player | The HUD shows the kind, the temperature and the wind, and under the clock a small picture of the weather now with the next change within six game hours ("Rain from 14:00", "Clearing by 17:00", "Dry for six hours": the simulation run ahead every four seconds, `game/weather/forecast.js`); a weather radio bulletin every three game hours as a line of text (now, the next change and when, the high or low, warnings); the pause menu has the forecast for the next 24 game hours where the player stands, and the map shows the rain, storm, fog and dust cells where they are now and the wind |
| Sound | Gale and whistle, hail (duller on a car roof), the hush of snow, hissing dust, beside the rain and thunder there were; made the same way as the rest (`src/audio/weather.js`) |

**Counties.** The simulation knows the county of every ground cell (`env.county`) and how
near the water it is (`env.inland`): Meridian keeps 1.4 degrees of warmth at night and
makes half the radiation fog, Cedar Fork cools half a degree more and fogs 1.4 times as
much, Brightwater lies between; on warm damp afternoons showers and thunderstorms also grow
where they stand (not only crossing from the edge), the city favouring storms (1.6) and the
country showers (1.45), and such a cell clouds the sky over before it rains and rains
before it thunders (clear, cloudy, rain, storm, clearing). In the early morning (04:00 to
10:00) damp calm air brings sea fog onto the shore and the water near it, gone by late
morning or in a breeze (`COUNTY` in `world/weather/sim.js`).

**Settings**: Weather (Dynamic, the default: changes by itself; or one of the fourteen kinds held everywhere),
Season (follows the calendar, or one held), Disasters (off, rare, often), and six buttons
that start a disaster where the player is, for testing.

**Disasters** (`src/game/disasters/`). Rare by default: at most one every 36 game hours,
and only when the weather allows it (a tornado needs a thunderstorm overhead, a wildfire
dry heat or lightning in dry country, a blizzard frost and snow, a flood long rain, a
hurricane an unsettled summer or autumn; an earthquake needs nothing). Each is announced
(a civil-defence siren, a red banner on the HUD, the weather radio, a line in the
forecast), has a beginning, a peak and an aftermath in which roads round the damage are
closed with barriers, a patrol car, an ambulance and a fire engine from the vehicle
catalogue stand by with their lights going, and things are put right again; each can hurt
the player.

| | What happens | Harm |
| --- | --- | --- |
| Tornado | A funnel from the cloud to the ground (one bent, widening cylinder with winding cloud bands, a debris cloud at its foot) wanders along a track under a storm cell of its own | Cars within five radii are carried round and drawn in, lifted and thrown in the core, dented by the car's own crash code; parked cars and traffic in its way become physics cars first; street furniture is torn loose; trees go down; people are knocked flat; the player on foot is pulled in and thrown |
| Hurricane | The simulated sky is taken over for some game hours: 140 km/h wind, flooding rain, the sea up to 2.6 m over its level along the shore, power cuts area by area, boards and spray in the air | Everything the wind does at that strength (cars pushed and rolled, furniture thrown), trees coming down on parked cars, debris that hits the player on foot |
| Earthquake | Five seconds of early warning, a main shock of fifteen seconds, two aftershocks; the camera shakes, every vehicle is thrown about; cracks open in the roads near the player and stay until mended | Parked cars rock and are hit by what falls, furniture topples, trees fall, people fall and run, a car that takes a crack at speed is thrown up, dented and may lose a tyre, power cut |
| Flood | Near the shore the sea itself comes up over the low ground; inland a sheet of muddy water gathers in the lowest ground round the place; it rises, stands, and drains over some game hours | Cars float off their wheels and drift with the current, engines stall in water over the sills (until it has drained), parked cars and traffic come adrift, people wade uphill, swimming in it wears the player down |
| Wildfire | A fire on a grid over the whole map (cells of about 18 m): it spreads to neighbours with fuel, faster downwind and uphill and the drier the country, slower across roads, and rain puts it out. Flames, embers and smoke that darkens and reddens the sky; burnt ground and bare trunks afterwards, which green over after some game days. Started by lightning, by dry heat, from the settings, or from a small fire of the crime system that reaches dry country (the player's petrol and lighter or petrol bomb on grass, a tree or a bench: arson, on the record) | Trees lose their crowns; near the player furniture and cars catch through the crime system's fire and burn, explode and burn out as an arson fire's do, farther off cars are blackened, dented and lose tyres; people flee, the player burns. The fire engines at the scene put out the flames near them |
| Blizzard | The sky is taken over: a whiteout, gales, snow that gets deep enough to hold cars fast, ice | Branches and trees break onto parked cars, the wind throws furniture, the cold drains the player's health on foot |

Buildings: another part of the game is to make them destructible. The disasters call
`game.destruction.damageAt(x, y, z, radius, energy, kind)` (kind `wind`, `quake`,
`flood`) and `game.destruction.ignite(x, y, z)` when that object exists; without it
buildings stand unharmed and everything else happens as described.

**For other code**:

- `world.weather.at(x, z)` returns `{ rain, snow, hail, fog, dust, thunder, wind,
  windX, windZ, temp, humidity, visibility, snowDepth, wet, ice, kind, danger }` for any
  place on the map, loaded or not (`danger` 0 to 1: a storm overhead, a gale, hail, deep
  cold, and any disaster that reaches the place). Meant for animals and the like.
- `world.weather.sim.forecast(x, z, hours)`, `.sample(x, z)`, `.groundAt(x, z, out)`.
- `game.disasters.trigger(kind, { x, z, warn })`, `.active`, `.history`, `.rate`.
- `game.wx.fx` is the particle pool (`spawn(x, y, z, vx, vy, vz, options)`), shared by
  spray, smoke, flames, debris.
- Fire: one fire at two scales. `game.disasters.fire` (`src/game/disasters/wildfire.js`)
  is the grid over the map (`ignite(x, z)`, `fuelAt(x, z)`, `burning`, `small` is the
  crime system's fire); `game.crimes.fire` (`src/crime/fire.js`) the flames on things.
  A small fire's node on grass, a tree or furniture is looked at once after four
  seconds (`fromSmall`): in dry country with fuel the cell under it catches and a
  wildfire begins (cause `arson` when the player lit it). A wildfire lights things
  through `lightThing('car' | 'prop', ref)` while the small fire's pool has room (it
  keeps some thirty of its 80 spots for the player's own fires); what it lights carries
  `by: 'wildfire'`, is no crime, and does not pass the flame on to trees or grass (the
  grid does that).

**Frame rate.** Nothing here does a large piece of work in one frame. The ground grid is
brought up to date a few rows a frame; the snow map is a 6,000-byte texture; the fire
spreads twice a second over the cells that burn; particles come from one fixed pool (one
draw call); a disaster may wake one parked car into a physics car, dent one car and knock
three things loose in a frame, and its emergency vehicles arrive one a frame. A car is
woken, or an emergency vehicle drives up, only once its model's full body has been grown
by the worker of `src/vehicles/carprebuild.js` (asked for round a disaster from its
warning, and for the services' models while the game loads), so no frame grows a body.
A woken car is a full physics car of some thirty meshes, so there are at most 4, 6, 8 or
10 of them (low to ultra quality; the emergency vehicles not counted), and none is woken
more than 160 m from the camera: far off, a disaster's harm to cars is counted, not drawn.
Street furniture that is knocked loose (by a disaster, the wind or a car) flies as a plain
mesh whose shader is compiled while the game loads (before, the first bin hit in a game
compiled one). No material or shader is
made during play: the funnel, the flood's sheet, the cracks' material, the barriers, the
particles and the snow in the world's materials are all built while the game loads and
compiled then. Far weather and far disasters are plain data: only what is within some
hundreds of metres of the player touches cars, trees, furniture or people.

**Numbers** (`node web/test/weather.mjs --perf`, lite build, low quality, 480 x 270, the
same camera for each; counts, not times). A clear day costs 1 to 3 draw calls more than
the game without the weather (the forecast's hidden meshes, flags where there are roofs to
put them on) and 14 more shader programs, all compiled while loading:

| View | Draw calls | Triangles | Programs |
| --- | --- | --- | --- |
| street, without the weather (web-full) | 200 | 536,714 | 69 |
| street: clear day | 201 | 543,098 | 84 |
| street: heavy rain | 207 | 545,272 | 84 |
| street: snow | 208 | 560,387 | 86 |
| street: tornado at 200 m | 223 | 563,817 | 86 |
| street: flood | 223 | 561,447 | 86 |
| above, without the weather (web-full) | 229 | 540,738 | 69 |
| above: clear day | 227 to 252 | 547,296 to 561,181 | 84 to 86 |
| above: flood, four cars afloat | 405 to 412 | 694,665 to 701,027 | 86 |

What a disaster costs is mostly the cars it wakes: a physics car is some 33 draw calls
(body, wheels, glass, lamps, doors: `vehicles/car.js`), so the caps above (4 to 10 by
quality) bound it; the funnel, the flood's sheet, the barriers and the particles are a
draw call each.

## Names

Real makers' and shops' names (cars, tuning parts, guns, optics and gun parts) appear only
as lettering, never as copied logos, as the
owner asked for this private build (data/config/brands.txt, docs/CR-02_PLAN.md section 6).
Everything else (the island, its people, its look, its music) is original to this game.

## The vehicle catalogue

Every car, truck, bus and tractor is one entry in `web/src/vehicles/carprofiles.js`: an id,
make and model, year, a style (saloon, hatch, suv, pickup, van, coupe, super, bus, truck),
its length, width, height, wheelbase, front overhang and track, tyre size, mass, power,
torque, driven wheels and price, and whatever makes it itself (where the bonnet ends and
how high, the screen's and the rear window's rake, roof and deck heights, how the plan
sweeps back at the corners, haunches, wings, a face and a tail of lamps, grilles and
intakes, wheel design, trim). The sizes and engine figures are the makers' published
numbers as they were remembered, rounded; they were not checked against a source. To add a
vehicle, add an entry: it turns up in traffic and parked (through `VARIANTS` and `SERVICE`
at the end of that file) and, with a price, in the showroom.

Every vehicle (cars, motorbikes, boats, aircraft) also carries `vehicle.meta`
(`vehiclemeta.js`, and `VEHICLE_META[id]` / `metaOf(id or name)`): `year`,
`manufacturer`, `model`, `tier` (`Economy`, `Classic`, `Luxury`, `Supercar`,
`Commercial`) and `securityLevel` 1 to 4 (1 no immobiliser, 2 a keyed ignition with a
transponder, 3 keyless with a start button, 4 keyless with an armoured column and an
alarm). The level decides what the cockpit has: a key cylinder on the column (1-2) or a
start button on the dash (3-4), and a lock under the driver's handle (1-2).

144 cars, trucks, buses and tractors, by tier:

| Tier | Models |
| --- | --- |
| Economy (42) | Toyota Camry 2018, Volkswagen Golf 2020, Jeep Grand Cherokee 2022, Ford F-150 2021, Chevrolet Camaro SS 2019, Honda Civic 2022, Toyota Corolla 2020, Honda Accord 2023, Hyundai Elantra 2021, Chevrolet Malibu 2019, Dodge Charger R/T 2019, Ford Crown Victoria 2008, Toyota Prius 2023, Toyota Yaris 2020, Ford Fiesta 2018, Honda Civic Type R 2019, Mini Cooper S 2019, Fiat 500 2015, Smart Fortwo 2016, Subaru Outback 2020, Ford Mustang GT 2018, Dodge Challenger R/T 2019, Nissan 370Z 2015, Toyota GR86 2022, Subaru WRX STI 2018, Mitsubishi Lancer Evolution X 2010, Honda S2000 2004, Mazda MX-5 Miata 2019, Toyota RAV4 2019, Honda CR-V 2023, Ford Explorer 2020, Jeep Wrangler Rubicon 2019, Toyota FJ Cruiser 2010, Ford Bronco 2021, Suzuki Jimny 2019, Chrysler Pacifica 2018, Chevrolet Silverado 2019, Ram 1500 2019, Toyota Tacoma 2018, Toyota Hilux 2017, Ford Ranger 2019, Volkswagen Transporter 2018 |
| Commercial (31) | Ford Transit 2020, Ford Police Interceptor 2013, Toyota Camry Taxi 2018, Dodge Charger Pursuit 2019, Ford Police Interceptor Utility 2020, Mercedes-Benz Sprinter 2019, Mercedes-Benz Sprinter Ambulance 2019, Ford E-150 Econoline 1995, Grumman Step Van 1985, Ford E-450 Ambulance 2015, Isuzu NPR Box Truck 2018, Hino 195 Tow Truck 2017, Hino 258 Wrecker 2016 (a boom and a wheel lift: the tow yards' truck, not sold and not in traffic), Mack Refuse Truck 2015, Pierce Pumper 2012, Lenco BearCat 2015, Kenworth W900 1998, Peterbilt 379 1999, Freightliner Cascadia 2019, Volvo FH 2018, Kenworth T880 Dump Truck 2018, Mack Granite Mixer 2016, International HV Fuel Tanker 2018, Mercedes-Benz Unimog U4000 2010, Meridian Transit City Bus 2016, Blue Bird School Bus 2010, Prevost Coach 2015, AEC Routemaster 1962, Toyota Coaster 2017, John Deere 6R 2019, Massey Ferguson 135 1970 |
| Supercar (18) | Lamborghini Aventador 2012, Nissan GT-R 2017, Porsche 911 Carrera S 2020, Chevrolet Corvette Stingray 2020, Mercedes-AMG GT 2018, Dodge Viper GTS 2015, Lamborghini Huracan 2015, Lamborghini Diablo 1995, Ferrari F40 1988, Ferrari 488 GTB 2016, McLaren 720S 2018, McLaren F1 1994, Bugatti Chiron 2017, Audi R8 2017, Acura NSX 2017, Ford GT 2017, Pagani Huayra 2014, Porsche 918 Spyder 2015 |
| Luxury (26) | Audi A4 2020, Audi A6 2020, BMW 530i 2021, Mercedes-Benz E 350 2021, Mercedes-Benz S 580 2021, Lexus LS 500 2019, Rolls-Royce Phantom 2018, BMW M3 2021, Alfa Romeo Giulia Quadrifoglio 2019, Tesla Model S 2021, Tesla Model 3 2020, Toyota GR Supra 2020, Nissan Skyline GT-R R34 1999, Porsche 718 Cayman 2019, Bentley Continental GT 2019, Lotus Elise 2015, Volvo XC90 2019, Tesla Model Y 2021, Cadillac Escalade 2021, Land Rover Range Rover 2022, Mercedes-Benz G 550 2019, Land Rover Defender 110 2020, Toyota Land Cruiser 2016, AM General Hummer H1 1996, Tesla Cybertruck 2024, Lincoln Town Car Limousine 2005 |
| Classic (27) | Volkswagen Beetle 1967, Volkswagen Golf GTI 1983, Volvo 240 Estate 1988, Mazda RX-7 1993, Toyota Sprinter Trueno AE86 1985, Jaguar E-Type 1965, Aston Martin DB5 1964, Mercedes-Benz 300 SL 1955, Ford Mustang 1965, Chevrolet Camaro 1969, Dodge Charger 1969, Pontiac GTO 1967, Chevrolet Impala 1967, Chevrolet Bel Air 1957, Cadillac Eldorado 1959, Chevrolet Corvette Sting Ray 1963, Shelby Cobra 427 1966, Pontiac Firebird Trans Am 1977, DeLorean DMC-12 1981, Citroen 2CV 1970, Citroen DS 21 1968, Austin Mini 1965, Lamborghini Countach LP400 1974, Land Rover Series III 1975, Lada Niva 1980, Chevrolet C10 1972, Volkswagen Type 2 Microbus 1966 |

With the fourteen motorbikes, the two boats and the four aircraft that is 164 vehicles.

**Round 10: fifteen more** (`REPORT-sbs-r10-models.md`, all grown by the same generator, so each has the four levels
of detail, opening doors, glass, cabin, lamps, panel damage and the soft-body cage, and shading baked in Blender):
Honda Fit 2019 (compact), Nissan Altima 2020 (saloon), Volvo V90 Estate 2019, Chevrolet Tahoe 2021 (SUV), Chevrolet
Tahoe Police Pursuit 2021 (patrol job and disaster response, not random traffic), Ford F-250 Super Duty 2020, Honda
Odyssey 2019 (minivan), Chevrolet Express Cutaway Box Truck 2019, BMW M2 Competition 2020, Ferrari 812 Superfast 2018,
Chevrolet Chevelle SS 1970, Ford Thunderbird Convertible 1955 (open), BMW Z4 M40i Roadster 2020 (open), Ford Crown
Victoria Taxi 2008 (yellow; the taxi kind now varies, `VARIANTS.taxi`) and Ford E-450 Shuttle Bus 2019. They are in the
traffic and parked lists (`VARIANTS`, `SERVICE`) and, with a price, in the dealers. The car lettering texture
(`cardecals.js`) had 208 name cells and 220 names before this round (twelve, among them SCHOOL BUS and TRANSIT, were
silently not written); 24 cells were added in the free corner of the texture, and a warning is printed if it overflows.

The fire engine (Pierce Pumper) carries a water cannon on its roof.
`node --import ./web/test/lib/three-node.mjs web/test/carbody.test.mjs all` grows every
body (full, mid and far) and checks it (see below).

### How a body is made

`carshape.js` describes the body as functions of the distance from the nose: the roof line
and the underside in side view (they meet at the bumpers' tips, so the nose and the tail
are part of the surface), the half width in plan, the belt and waist lines, and a
cross-section of 22 points a side (a sill that tucks under, a waist, a crisp edge into the
bonnet or the belt, glass that leans to a roof rail, a crowned roof, arches with rolled lips
and flares). `carbody.js` lofts a grid through those sections, bends the finished body back
towards its corners, cuts it into panels (shell, four doors, bonnet, boot, two bumpers, with
shut lines between them and rubbers round every pane) and lines the panels inside.
`carface.js` lays the faces on the nose and the tail (lamps as units with lenses and
housings, grilles with their own pattern, intakes, plates with invented numbers, makers'
and models' names as lettering only, never a logo); `carfit.js` hangs on mirrors, handles,
locks, wipers, aerials, fuel flaps, exhausts, wings that stand apart from the body (a
Beetle's or a 2CV's, an off-roader's flat guards: they grow out of the body side and close
into it at their ends), roof racks, light bars, the extra deck of a double-decker;
`carcabin.js` puts in seats, a dashboard with needles that move, a steering wheel that
turns, pedals, a gear lever, a handbrake, door cards, the column with its cover and the
wires under it, the panel under the dash, and the underside (floor pan, rails, exhaust,
springs and dampers). `wheels.js` has eighteen rim designs (`RIM_DESIGNS`), tyres with a
tread pattern and lettered sidewalls, vented discs and calipers.
`node --import ./web/test/lib/three-node.mjs web/tools/carsheet.mjs <dir> <ids|all> side,front34`
draws the bodies without a browser, in a second or so each, for working on a profile.

### Interaction points

`car.model.points` (also `car.points`) says where things are, in the car's own frame (x to
the left, y up from the road, z forwards from midway between the axles; `car.group` sits
`car.cg` above that origin; `car.pointWorld(p)` turns one into world space):

- `seats` (driver's first: the driver sits on the left), `eye`, `sillY`, `roofY`;
- `doors.fl / fr / rl / rr`: `handle`, `lock` (keyed cars, front doors), `window` (the
  middle of the pane), `hinge`, `sill`; and for the driver's door under plain names,
  `doorHandle`, `doorLock`, `windowDriver`;
- `wheel`: `centre`, `r`, `tilt`, `gripL`, `gripR` (where the hands go);
- `column` (the cover behind the wheel), `ignition` (a key cylinder, security 1-2) or
  `startButton` (3-4), `port` (the diagnostic socket under the dash), `kneePanel` (the
  lower dash panel), `gearLever`, `handbrake` and `handbrakeKind`, `pedals`;
- `year`, `securityLevel`, `keyed`.

`car.model.moving.columnCover` and `.kneePanel` are separate pieces (`car.cockpit`) that a
theft can take away to show the wires and the lock barrel's loom. `car.partState` reads,
by the names `door_fl door_fr door_rl door_rr bonnet boot bumper_f bumper_r`, `intact`,
`open`, `jammed` (a door bent shut in a crash) or `off`.

### Paint

`carmaterial.js` gathers the paint's inputs in the fragment shader under plain names
and the shared lighting chunk (`web/src/render/pbr.glsl.js`, see The renderer) lights
them: `carClearcoat` and `carClearcoatRoughness` become its coat layer, `carFlake` its flake
layer (on the "physical" material; the lightest one has one layer). The inputs: `carBaseColor`, `carBaseRoughness`, `carMetalness`,
`carFlake`, `carClearcoat`, `carClearcoatRoughness`, `carDamage` (0..1, scratched to the
primer or the bare metal), `carDirt`, `carWetness`. Finishes (`FINISHES`): gloss,
metallic (flake), pearl (the colour drifts as the surface turns away), matte (no lacquer),
chrome. Per car: `car.dirt` and `car.dust` (they build up with distance and off the road
and wash off in rain), `car.rust` (from the year), the wet look in rain, and up to eight
places where it has been hit (`uHits`: the paint is scratched and chipped round them, bare
metal at the centre of a hard one). No shadows and no post-processing are done here.

## Levels of detail

| Level | Used for | Triangles (mean over the catalogue) |
| --- | --- | --- |
| Full | your car and every physics car: panels as separate hinged parts, glass, interior, underside, wheels with spokes, discs and calipers | about 18,300 for the body, glass and interior and 3,000 a wheel; one saloon close up draws 34,000 in 39 draw calls (before the new bodies: 20,500 in 29) |
| Near | traffic and parked cars close to the camera, instanced: the full body in one mesh less what cannot be seen from outside a closed car (the underside between the wheels, the cabin below the waist, the panels' linings, the inner side of shut lines and rubbers: a quarter to a third of it), lighter wheels (800 each) | about 12,000-13,000 |
| Mid | traffic and parked cars further off: every other line of the section, dark glass, lamps and grille only, simple wheels | about 1,700 and 120 a wheel |
| Far | the rest: a few sections with the wheels baked in, then a box in one shared draw call beyond that | about 410, then 12 |

Every level is built once per model and shared by all the cars of that model. Bodies are
asked for as soon as a model may be needed and grown in a worker (`carworker.js`,
`carprebuild.js`); a car is drawn a level down until its body arrives, so nothing is grown
in the frame in which a car appears (the spawn test below counts the bodies grown on the
main thread: none). The far bodies of every model are grown while the game loads, and
every car shader is compiled then. How many cars get the near level, and from what
distance, goes with the quality setting (`NEAR` in `ai/traffic.js` and `PARKED_NEAR` in
`ai/parked.js`).

## Animation level of detail by distance (round 16: `core/animlod.js`, `test/animlod.mjs`)

Every edition. Things further from the camera update their **animation** less often; their **position**
is still brought up to date every frame (cars between their 120 Hz physics steps, `syncVisual(alpha)`;
people as they walk), so nothing judders across the screen.

| Distance (share of the reach) | Animation updates |
| --- | --- |
| 0 - 30 % | every frame |
| 30 - 50 % | 30 a second |
| 50 - 80 % | 24 a second |
| 80 - 100 % | 15 a second |

The reach is the current draw distance, or the distance that kind of thing is kept round the player when
that is shorter (`REACH`: people 175 m, cars 400 m). Within 12 m of the camera, the player's own figure
and the car the player is in always animate every frame; so do a falling body, a ragdoll, a person hit
or killed, a fallen officer. When an object's turn comes its animation is moved on by all the time since
its last turn (the walk cycle by the ground really covered, `poses.js` `move`), so speeds and strides
are unchanged. Each object's turns are offset from the others' (a golden-ratio spread when it is first
seen), so the work is spread evenly over the frames.

| What waits for its turn | What still happens every frame |
| --- | --- |
| People (townsfolk, officers on foot, drivers at the wheel, people on benches): the animator and the skeleton (`Animator.update`, `Figure.solve`) | The figure is moved with the person: the last pose is turned and moved rigidly (`Figure.rebase`); a block figure (lite, Light, Mini) lays down its boxes as last posed, moved (`Figure.replay`, no garbage) |
| Physics cars: wheel spin, steer and travel, suspension arms, the wheels' lift onto the ground, loose panels, steering wheel and instruments (`Car.animWheels`, `updateParts`) | The body's place and turn, its lift onto the ground, lamps, indicators, brake and reversing lamps, wear |
| Traffic: the wheels' spin and steer | Place, turn and tilt on the road |

The Mini edition no longer moves its people every second frame (round 15): they move every frame and
animate by these tiers. (The 30 fps floor's last step, which halves the big simulations in every edition,
is unchanged.) `game.animLod` counts the updates and waits of each tier (`upd`, `skip`, `tot`);
`game.animLod.on = false` turns the schedule off. Test: `NH_HTML=<file> node web/test/animlod.mjs`.

## Car models from files

A model file takes the place of a generated body. Put it at

    web/assets/cars/<id>.glb

where `<id>` is the vehicle's id in the catalogue (`saloon`, `mustang`, `p911`, `bus`,
... the first argument of each `V(...)` in `carprofiles.js`), and build. The build embeds
every `.glb` it finds there (base64, so the page grows by a third more than the file:
keep a model to 1-2 MB); nothing is embedded if the folder is empty or missing.

- Binary glTF 2.0 (`.glb`) with its textures inside. Draco or meshopt compression is not
  supported (no decoder is embedded).
- Any size and position: the model is scaled so that it is as long as the catalogue says,
  centred, and stood on the road. Its longest horizontal side is taken as its length. The
  nose should point to +Z (glTF's forward); if the model faces the other way, name the
  file `<id>.rev.glb`.
- Wheels: nodes with `wheel`, `tire`, `tyre` or `rim` in their name, one for each corner
  (a wheel and its tyre under one such node count as one). Without such names the four
  round, narrow meshes that touch the ground at the corners are taken. The wheels are
  hung on the car's suspension: they spin, steer and ride the bumps. If no four wheels can
  be found the model's wheels stay as they are (they do not turn).
- Paint: the material named `body`, `paint`, `carpaint` or `exterior` takes the car's
  paint colour; without such a name, the opaque material that covers most of the model.
  All other materials are kept as they are.
- The mid and far levels of detail are made from the model by merging its vertices on a
  grid; they wear the materials' flat colours, not their textures.
- A car with a model from a file has no animated doors, visible driver or panel damage
  (its inside is not known): getting in is instant, as before, and a crash dents the
  model through the cage below.

This path has been run only against a small test model made by a script, not against a
real downloaded or generated car.

### Game-ready car models (round 29)

Five cars now wear bodies made from CC BY 4.0 models from Sketchfab (credits:
`web/assets/cars/CREDITS.md`, and in the game: Guide, last page). They are not dropped in as
downloaded: `web/tools/carglb_slim.mjs` turns a downloaded `.glb` into a *game-ready* one, with
per-car settings in `web/tools/carglb_cars.mjs`:

    node web/tools/carglb_slim.mjs <id> <downloaded.glb> --inspect     the materials and where they sit
    node web/tools/carglb_slim.mjs <id> <downloaded.glb>               web/assets/cars/<id>.glb (Full, HD)
    node web/tools/carglb_slim.mjs <id> <downloaded.glb> --light       web/assets/cars/light/<id>.glb (Light)
    node --import ./web/test/lib/three-node.mjs web/test/carglb.test.mjs   checks them

| What the tool does | How |
|---|---|
| Turns, scales, centres | nose to +z, the catalogue's length, y = 0 under the tyres |
| Removes what is never seen | a 3.5 cm voxel grid, flooded with air from outside: a triangle that touches no outside air (inside a door, under the floor) goes; loose bits under 2 cm go |
| Simplifies | meshoptimizer (`web/vendor/tools/meshopt_simplifier.module.js`), the triangles shared out by surface area: full 30,000 (Light 9,000), mid 4,800 (Light 2,400) |
| Merges the materials | one material for the whole body: each vertex carries its colour (the material's colour times its picture, sampled there: no pictures are kept) and the game's surface code `_AMAT` (paint mask, roughness, metalness, lamp code, `carkit.js`) |
| Marks paint, lamps, glass | by the rules in `carglb_cars.mjs`: paint takes the car's colour; head lamps, tail and brake lamps, indicators, daytime lamps, police sirens light as on a generated body; windows use the game's car glass |
| Separates the wheels | the tyres give the four corners; everything inside each wheel's drum goes with it (`wheel_rr`, `wheel_rl`, `wheel_fr`, `wheel_fl`, each with its origin at its centre) |
| Mid copy | node `lod1`, windows dark and solid, the cabin behind them removed; far away the game draws its own generated far body (these models fell apart at 700 triangles) |

For batches (round 29, the rest of the catalogue): `web/tools/sketchfab_coverage.mjs` searches Sketchfab for every
vehicle and rates the candidates (`docs/reports/sketchfab-coverage.md`/`.json`); `web/tools/sketchfab_pipeline.mjs`
checks the licence, downloads, slims (with a car's rules from `carglb_cars.mjs`, or automatic ones: `carglb_slim.mjs
--auto`), checks the result against the catalogue's sizes (a model that fails is not installed) and writes the
credits (one file a car, `web/assets/cars/credits/<id>.json`, and `CREDITS.md` made from them):

    node --import ./web/test/lib/three-node.mjs web/tools/sketchfab_coverage.mjs
    node --import ./web/test/lib/three-node.mjs web/tools/sketchfab_pipeline.mjs --ids saloon,civic --work <scratch>
    node --import ./web/test/lib/three-node.mjs web/tools/sketchfab_pipeline.mjs --rating good --limit 10 --work <scratch>

In the game (`src/vehicles/carglb.js` `prepareReady`), a game-ready file is placed by its wheels:
scaled so that its wheelbase is the catalogue's, its axles on the game's axles. The player's car and
the near traffic draw it with the car's own material (one draw call for the body, one for the glass,
one per wheel). The build gzips the files (`gz:` before the base64); the page unpacks them with the
browser's `DecompressionStream` (a browser without it keeps the generated bodies). The Light edition
takes `cars/light/`, the Mini edition none (`--no-car-models` leaves them out of any build).

Doors, bonnet, boot, bumpers and mirrors: the tool cuts the model's own panels out (`part_<name>`,
`partglass_<name>`) by the generated panels' boxes, and the game hangs them on the generated panels' hinges
(`carglb.js hangPieces`), so they open, pop, swing and come off as the generated ones do; panes crack and break
and lamps go out through the nearest generated pane and lamp; the soft-body cage bends body, glass and panels;
the body shop's wraps and kits apply (kits approximately). `graft: ['cabin', 'engine']` in `carglb_cars.mjs`
keeps the generated cabin (with its moving wheel, needles and clutter) and engine bay inside a model that lacks
them. Motorbikes: `bike_<name>.glb` (`bikemodel.js bikeId`), two wheels, same tool and pipeline. The HD pack
carries `cars/<id>.glb` for every car not in `web/assets/cars/embed.json` (`--hd-pack-file`).

## Vehicles modelled in Blender (round 5)

Blender's Python module (`bpy` 5.0, headless, installed with
`uv venv -p 3.11 /tmp/bpyenv && uv pip install --python /tmp/bpyenv/bin/python bpy`) does two
jobs for the vehicles. The scripts are in `web/tools/blender/cars/` and are the source of
what is in `web/models/cars/` (tracked in git; the build embeds it, lite build included;
`--no-vehicle-models` leaves it out).

**1. Shading baked into every generated car body** (`ao/<id>.ao`, `src/vehicles/carao.js`).
The 144 bodies of the catalogue stay as the generator grows them (their doors, panels,
glass, lamps, interiors and wheels, and everything that works on them: paint, body shop,
both crash models, breaking glass, loose panels). Blender's Cycles renderer bakes ambient
occlusion (how much of the sky each point sees, with the road under the car and the
wheels in place, the glass left out so that light reaches the cabin) for every vertex of
every piece of the full, mid and far bodies; the game multiplies the vertex colour by it
when a body is grown, so the paint (colour times paint) darkens too: wheel arches, panel
gaps, grille openings, the lower doors and sills, under the bumpers, the underside and
the cabin. Lamps keep their colour. Cost while playing: nothing drawn more (no triangles,
no textures, no shader); a few milliseconds to open a model's table the first time one of
its bodies is grown (in the worker that grows bodies, which the page hands the tables).

    node --import ./web/test/lib/three-node.mjs web/tools/blender/cars/dump_bodies.mjs /tmp/bodies all
    /tmp/bpyenv/bin/python web/tools/blender/cars/bake_ao.py /tmp/bodies web/models/cars/ao all [samples]

`dump_bodies.mjs` writes each model's pieces as triangle lists in the order the game grows
them; `bake_ao.py` bakes them (128 samples, 1.1 m reach), averages the corners of
neighbouring triangles at one point (no noise, no seams), keeps 32 steps and deflates the
file (about 15-20 KB a model, 2.3 MB for all 144). A table that no longer fits a body (the
generator was changed after the bake) is ignored for that level, and
`web/test/carao.test.mjs` fails: re-run the two lines above. The traffic body
(`wholeBody`, `trafficCut`) still recognises the hidden triangles by their colours as
grown, so the near traffic level keeps exactly its triangles.

**2. Modelled vehicles** (`<name>.glb`, `src/vehicles/vehglb.js`), made by
`build_vehicles.py` (original designs, no real makes or logos):

| Model | Used for | Parts | Triangles, full / mid / far | Detail switches at |
| --- | --- | --- | --- | --- |
| `heli` | the police helicopter (`crime/response.js`) | body, rotor (four twisted blades on a hub), tail rotor; canopy and door windows, skids with cross tubes and steps, searchlight housing with a lit lens, camera turret, engine cowling with intakes and exhausts, fin, stabiliser with end plates, red/green/white lamps, red beacons and police-blue lamps that flash, seats and panel inside | body 5,608 / 1,570 / 306, rotor 476 / 132 / 118, tail rotor 132 / 36 / 32 | 45 m, 140 m |
| `lightplane` | the light aircraft (`vehicles/plane.js`, type 0) | body, propeller; high tapered wing on struts, windscreen and side windows, stripe, tail with fin and stabiliser, wheels in spats, nose leg, spinner, cowl louvres and exhaust, lamps, seats and panel inside | body 7,472 / 2,240 / 513, propeller 184 / 54 / 46 | 70 m, 200 m |
| `boat` | the centre-console boat (`vehicles/boat.js`, type 1) | body: V hull with chines, raked bow, boot stripe and bottom paint, deck with gunwale caps, console with screen, T-top on four posts, leaning post and cushions, bow seat, bow rail, twin outboards, cleats, lamps | 1,753 / 521 / 114 | 60 m, 180 m |
| `jetski` | the jet ski (`vehicles/boat.js`, type 0; round 10) | body: chined hull with bottom paint and a dark band, footwells with mats, engine cover and hood with a dark top and side bands, long saddle with a strap, grab handle, handlebar with grips on its column, gauge pod, mirrors, pump nozzle and steering cone, ride plate, sponsons, boarding step, lamps | 2,213 / 660 / 162 | 35 m, 110 m |
| `pontoon` | the party pontoon (type 2; round 10) | body: two aluminium tubes with rising noses and strakes, brackets and cross members, motor pod, deck with a rounded bow and a rubbing strake, fence panels in the paint between posts with a rail and kick strip (gates aft and at the bow), a U of couches at the bow, bench and cooler aft, table on a post, helm console with screen, windscreen, wheel and throttle, captain's chair, bimini on two bows with straps, outboard, cleats, lamps | 3,276 / 962 / 227 | 60 m, 180 m |
| `sportfish` | the sport-fishing yacht (type 3; round 10) | body: deep-V hull with chines, flare, sheer band and side ports, teak cockpit, bulwarks with caps, saloon with raked windscreen, side windows and sliding doors, flybridge (console, wheel, two helm chairs, bench, rail) reached by a ladder, tuna tower with two rings, a platform, rail, helm, top and radar, outriggers with spreaders, fighting chair with gimbal and footrest, mezzanine seat, livewell, rod holders, swim platform, transom door, exhausts, twin shafts with struts, propellers and rudders, bow rail, anchor pulpit, hatch, cleats, lamps | 5,293 / 1,580 / 252 | 80 m, 240 m |
| `sailboat` | the sloop (type 4; round 10) | body: round-bilged hull with a sheer stripe, deck and cockpit well with teak seats, toe rails, cabin trunk with ports, companionway, hatch, handrails and winches, fin keel with a bulb, rudder, mast with spreaders, boom with the mainsail in its cover, furled jib on the forestay, backstay, shrouds and lowers, mainsheet, pulpit, pushpit, stanchions with two lifelines, wheel on a pedestal, cockpit table, cleats, lamps | 4,215 / 1,255 / 249 | 70 m, 220 m |
| `skiff` | the flats skiff (type 5; round 10) | body: low hull with a shallow V, casting deck with a hatch, low cockpit, stern deck, small console with screen, wheel and grab rail, cooler seat, poling platform on four legs with a step, push pole in clips with a forked foot, rods in holders, trim tabs, small outboard, trolling motor, cleats, lamps | 2,323 / 690 / 132 | 45 m, 140 m |
| `cruiser` | the motor yacht (type 6; round 10) | body: deep-V hull with a dark window band, teak aft deck with bulwarks, saloon with long side windows and doors aft, flybridge (helm, two chairs, an L of seats, table, hardtop on posts with radar and mast, rail) reached by a ladder, transom bench and table, swim platform with steps, exhausts, twin shafts with struts, propellers and rudders, sunpad on the foredeck, hatch, bow rail, anchor, cleats, lamps | 4,661 / 1,396 / 234 | 80 m, 240 m |

Each file has nodes `LOD0_<part>`, `LOD1_<part>`, `LOD2_<part>` (the mid and far levels are
Blender's decimation of the full one, made after the bake so they keep its shading); a
turning part's origin is its hub. `vehglb.js` turns every mesh into the vertex format of
the one car material (position, normal, colour, aMat): the material's name says what the
surface is (`PAINT` takes the vehicle's paint; `GLASS`; `GLOW_R`, `GLOW_G`, `GLOW_W` always
lit; `SIREN_R`, `SIREN_B` flash with the siren; `LAMP_HEAD`; any other name is a plain
surface with that material's colour, roughness and metalness), and the vertex colour is the
baked shading. So these vehicles are drawn by the shader that already draws every car: no
new shader program, one draw call per part (`THREE.LOD` picks the level). The helicopter
went from 16 draw calls (boxes, spheres and cylinders in three materials) to 3. It is
charred when shot down as before (the material's colour), and the ray test against it
(`heliTest`: two spheres round the body and the tail boom) is unchanged: the model has
the old one's size and place (body round the origin, boom to z = -5.6, rotor hub at
(0, 1.64, 0.2)). Without the files (a build with `--no-vehicle-models`) the old shapes
are used.

    /tmp/bpyenv/bin/python web/tools/blender/cars/build_vehicles.py web/models/cars heli,lightplane,boat
    /tmp/bpyenv/bin/python web/tools/blender/cars/build_vehicles.py web/models/cars jetski,pontoon,sportfish,sailboat,skiff,cruiser
    /tmp/bpyenv/bin/python web/tools/blender/cars/preview.py web/models/cars/heli.glb /tmp/heli   (Cycles pictures of each level)
    node web/build.mjs --lite && node web/test/vehlook.mjs     (the models in the game's renderer, near, mid, far, day and night)

**The boats of round 10** (pictures: `web/test/shots/r10-models/boat_<name>.jpg`). The hulls
are lofted open (no lid over the cockpit) with extra points on every section at the boot
stripe and the bands, so the colours follow the faces; decks, cockpit wells and their walls
are built inside them (`hull`, `deck`); new plain materials `TEAK`, `CANVAS`, `ALU`. Each is a
boat type in `vehicles/boat.js` (`BOAT_TYPES`: the model, its detail switches, how deep it
sits, the most thrust per kg, where the driver stands, the cameras; length and beam are the
size the waves are read over and the piers are hit with):

| Type | Name | Mass | Top speed | Turn | Where |
| --- | --- | --- | --- | --- | --- |
| 0 | jet ski (now drawn from `jetski`) | 380 kg | as before | as before | as before (rentals, docks) |
| 2 | Seagrape 24 Party Pontoon | 1.8 t | about 22 kn | 0.7 | Marathon (bay side), Harlow Lake; the Marathon rental's second boat |
| 3 | Marlinhawk 40 Sportfisher | 14 t | about 36 kn | 0.45 | Islamorada (bay side), Key West (ocean side), the Harborside quay; the Islamorada fishing charter |
| 4 | Tradewind 30 Sloop (under its engine) | 4.2 t | about 8 kn | 0.55 | Big Pine (ocean side), Key West; off district 30 |
| 5 | Backcountry 17 Flats Skiff | 650 kg | about 30 kn | 1.05 | Key Largo and Marathon bay sides, Harlow Lake; the Islamorada rental's second boat |
| 6 | Bayfront 50 Flybridge | 24 t | about 26 kn | 0.36 | Key West bight, the Harborside quay, the seaport |

(The speeds are what `Boat.step` reaches on flat deep water at full throttle.) The sloop's
keel is drawn 1.7 m deep but it runs aground like every boat (the hull's 0.25 m), so that
it can leave the docks it is found at. Vehicle meta (`vehiclemeta.js`) has each one.

Not done (see `REPORT-sbs-r5-cars.md`): new bodies for the cars themselves, the jets and the
motorbikes; the moored boats that decorate the Keys' docks (`world/districts/keys.js`) are
still the old simple shapes.

## Deforming a vehicle with a cage (for the soft-body solver)

`web/src/vehicles/cage.js` has two ways in.

**The soft-body solver's own cage** (`web/src/physics/`, branch `web-softbody`). Every
`Car` has `car.setCage(cage, handle)`, which that branch's game hook calls when the shape
has changed. The lattice's size is read from `handle.dims` (3 x 4 x 8 or 9 there) and its
uneven spacing from `handle.cageRest`; nothing is assumed. Each vertex of every
full-detail piece of the body (the shell with its interior, each panel, all the glass) is
bound once to the eight nodes of its cell (`bindLattice(dims, cageRest, positions)`) and
follows them. `car.setCage(cage, handle, normals = true)` moves only the vertices whose
nodes have moved since the last call (by more than half a millimetre), by the change of
their nodes since then, not afresh from where they were built: so whatever else has bent
the mesh stays (a fold the car took on the cheap model, a windscreen that has sagged),
only the buffers of the pieces that hold such vertices are uploaded, and nothing is
allocated after the first call (`car.softSkin` keeps the cage as the mesh last followed
it; `Car.repair` clears it). It returns the number of vertices moved. With `normals`
false the normals of the skin are left for a later call (they cost as much as moving
the vertices): the hook does that between the updates of a crash in progress under
"Crash detail: Simple". Panes that were broken out stay out (`keepPanesOut`). `setCage`
keeps the handle, and every frame after that (`applySoftState(car, dt)`, called from
`game/carfx.js`):

- the panels take `handle.parts` (8 numbers a part: state, centroid, quaternion) by the
  names in `handle.partNames`: `door_fl door_fr door_rl door_rr bonnet boot bumper_f
  bumper_r` are `car.parts.doorFL doorFR doorRL doorRR bonnet boot bumperF bumperR`. A part
  in state 1 or 2 is placed by how the solver's part has moved and turned since it came
  loose (so it swings on its hinge when the latch has gone and falls away when the hinge
  has) and keeps the shape it had at that moment (`setCage` leaves a loose panel alone:
  the crush is not shown twice); in state 0 it is the game's own (a door opened by hand)
  and follows the cage like the rest of the body. A bonnet, boot or door whose latch has
  gone but which the solver holds within nine degrees of shut is shown ajar: a bonnet
  lifts with the speed (9 degrees standing, 40 at 50 km/h, up to its stop) and bounces
  with the car. A torn-off part is handed to the effects when the car stops being a soft
  body, and lies where it lay (`softbody_game.js`, `demote`). A part the model does not
  have (a two-door car's rear doors, a bus's doors) is ignored;
- the wheels take camber and toe from the axle direction in `handle.wheels` (14 numbers a
  wheel), on top of the position, steering and spin the hook sets, and a tyre whose state
  is 2 is shown burst.

Each model's spec (`SPECS[id]` in `carmodels.js`) carries what the solver's builder reads:
`softType` (one of sedan, hatch, suv, pickup, van, truck, bus, sports), `L W H`, `axles`,
`track`, `mass`, `bottom`, `wr`, `tw`, and its own roof line `top` and `roofK` in the form
the first specs had. `paramsFromSpec(kind, S)` in that branch looks the type up by the
first nine ids only: for the others it should take `S.softType` (one line, at the merge).
This was run under node against that branch's builder for a saloon, a coupe, an SUV, a bus
and a box truck (the builder accepts the specs; a pushed-in nose moves the mesh's nose by
the same amount and leaves the tail; a door given state 1 and a turn takes it), not in the
game with the hook, which is not on this branch.

**A cage of this file's own**, for anything else that wants to bend a vehicle (the models
from files are dented through it). Every vehicle's visible mesh can follow a regular
lattice of control points:

    import { vehicleCage, deformByCage, attachments } from '../vehicles/cage.js';
    const cage = vehicleCage(vehicle);     // made on first use, then vehicle.cage
    cage.dims                              // [5, 4, 5]: nodes across (x), up (y), along (z)
    cage.rest                              // Float32Array, 3 numbers a node: the undamaged positions
    cage.index(ix, iy, iz)                 // node number = ix + 5 * (iy + 4 * iz)
    cage.hubs                              // number of the first wheel-hub node (100); cage.hubCount of them
    cage.box                               // the THREE.Box3 the lattice spans
    cage.apply(nodes)                      // same as deformByCage(vehicle, nodes)
    cage.reset()

- `nodes` is a Float32Array laid out like `cage.rest`: the present position of each node
  in the vehicle's body frame (x to the left, y up, z forwards). For a car the origin is
  on the road midway between the axles (`vehicle.group` sits `vehicle.cg` above it); for
  bikes, boats and aircraft it is the origin of `vehicle.group`. The rigid motion of the
  whole vehicle stays in `vehicle.group`; the solver hands over positions relative to it.
- Lattice order: `ix` 0 is the right-hand side (-x), 4 the left; `iy` 0 the underside, 3
  the roof; `iz` 0 the tail, 4 the nose. The wheel hubs follow the 100 lattice nodes in
  the order of `vehicle.model.wheels` (cars: rear right, rear left, front right, front
  left); moving a hub node moves that wheel.
- Each vertex follows the eight nodes of the lattice cell it sits in (trilinear weights,
  worked out once when the cage is made, per mesh: shell, each panel, glass). `apply`
  moves every vertex to its undamaged position plus the weighted displacement of its
  nodes and then smooths the normals of the car's skin. Broken-out panes stay out.
- Parts that come off are separate objects. `attachments(vehicle)` returns, by name,
  `doorFL doorFR doorRL doorRR` (`hinge`, `axis`, `latch`), `bonnet` and `boot` (`hinge`,
  `axis`, `latch`), `bumperF` and `bumperR` (`mount`, `mounts`), `mirrorL` and `mirrorR`
  (`mount`), and `wheels` (four of `{ name, index, hub, object }`), each with `object`,
  the Object3D that holds the part. `detachPart(vehicle, name)` in `carparts.js` takes a
  part off and hands it to `vehicle.fx.onPartLoose`; `setPartOpen(vehicle, name, 0..1)`
  swings a hinged one; `crackPane`, `breakLamp` and `burstTyre` do what they say.
- The game's own crashes still use `car.dent(point, direction, amount)`, which pushes
  vertices directly; a solver that drives the cage should not call it as well.

## People

In the full build (with the people pack, `web/assets/people/`, made by
`web/tools/people_assets.mjs` from the CC0 MakeHuman base mesh, targets, skeleton, clothes
and skins) everyone is a skinned human mesh; the lite build has no pack and draws the
older figures of blocks with the same public surface.

| File | What it does |
| --- | --- |
| `humanpack.js` | reads the pack from the page (base mesh, shape and expression targets, skeleton and weights, fitted clothes, textures) |
| `humans.js` | builds every person's shape while the game loads and draws them: one instanced mesh per piece (body at three levels, each outfit, shoes, hats, glasses, bags, face parts), shapes and bones in float textures read by the vertex shader, skin, cloth and eye shading in marked blocks |
| `hair.js` | 256 guide strands a head grown by style (laid over the shoulders and back, not through them) and simulated for the nearest heads in view (fixed 1/60 s steps, true rest lengths, the head's movement, wind from the weather, rain, stiffness by style, collision with the head, neck, shoulders, back and a car's seat back); strands, cards and shells drawn from them (see Hair physics) |
| `humanroster.js` | the hundred people, the four playable characters' entries and their wardrobe; who is picked by role and place |
| `figure.js` | the skeleton, two-bone IK for hands and feet, the public surface (`FigurePool.make(look)`, `fig.setIK`, `handPos/handQuat`, `held`, `wet`, `exertion` ...) |
| `poses.js` | clips and the animator (layers, cross-fades, the gait, feet planted on the ground, look-at, events) |
| `ragdoll.js`, `ragbehave.js`, `ragdolls.js`, `ragdollhooks.js` | the active ragdoll for people knocked down near the camera: sixteen points with real masses, capsules, joint limits, friction, cars, walls, water, a behaviour layer, sleeping (see Falling bodies) |
| `people.js`, `carseq.js` | who plays what; getting in and out of cars, stealing one, arrests |

**The hundred.** `ROSTER` in `humanroster.js`: office workers, police, medics, builders,
mechanics, farmers, chefs, pilots, shop keepers, joggers, tourists, bikers, students,
pensioners and people in the street, men and women of every age band, build and skin
tone, each with some forty face sliders, an outfit and its colours, shoes, a hat,
glasses or a bag, one of 16 hair styles (short, cropped, buzz, bald, receding, afro,
curls, long, bob, fringe, ponytail, bun, braids, dreads, mohawk, undercut), a beard
(stubble, moustache, goatee, short, full), eye colour, freckles, a scar or a tattoo now
and then, a voice pitch (for later) and a gait (stride, arm swing, bounce, lean, sway,
cadence, stoop, width by age, weight and mood). They are made from a fixed seed, so the
same hundred are there every time; none is modelled on a real person or a character of
another game. `pickLook(role, where)` picks by role ('ped', 'driver', 'officer',
'shop', 'medic' ...) and district, and not the same person twice within 28 picks.

**Looks from other code.** `FigurePool.make(look)` still takes the old fields (skin,
shirt, pants, hair, height, width, build, belly, female, hairStyle, sleeves, shorts,
shoes): such a look is matched to the nearest person of the roster and its colours dye
the clothes. A look with an `id` is that person. The four playable characters of
`roster.js` (`mara`, `dez`, `lena`, `tomas`) pass their `id`, and with it `style`
(`game/style.js`: what they own and have on) or, in older code, `outfit`, an id of
`crime/record.js` OUTFITS. Each of the four is one shape with a row in every outfit, shoe,
hat, pair of glasses, bag and mask they may wear, built at load; what is worn changes in
play without anything being built (see Clothes, barbers and tattoos). Their faces, builds
and skin follow the descriptions written for them in `roster.js`.

**Levels of detail** (`LOD` in `humans.js`, by quality):

| Quality | Full mesh (27,000 triangles, fingers, expressions, eyes, teeth) | Mid mesh (1,600 polygons, simple clothes) | Strand heads, strands a head | Beyond |
| --- | --- | --- | --- | --- |
| Low | 1, to 5 m | 4, to 12 m | none (cards; the nearest head's cards are simulated) | 741-polygon stand-in with painted clothes |
| Medium | 2, to 7 m | 10, to 18 m | 1, 2,500 | the same |
| High | 4, to 9 m | 20, to 28 m | 2, 5,000 | the same |
| Ultra | 6, to 11 m | 30, to 36 m | 4, 5,000 | the same |

**Round 5: detail made in Blender, at the same cost.** The generators are in
`web/tools/blender/people/` (Blender's Python module, `bpy` 5.0; they read the MakeHuman sources
that `fetch_assets.mjs` downloads) and what they make is committed in `web/models/people/`.
`build.mjs` (`peopleModels`) puts those files into the people pack's own index, so the lite build
has none of them; `humanpack.js` and `peoplemodels.js` read them.

| File (web/models/people/) | Made by | What it is | How the game uses it | Cost in play |
| --- | --- | --- | --- | --- |
| `detail_skin_ao.webp` (32 KB) | `skin_ao.py` | ambient occlusion of the base mesh in the skin layout: ears, nostrils, eye sockets, the line of the lips, between the fingers and toes, armpits | multiplied into each of the 16 skin textures once while loading (a little warmer in the creases) | none (same textures) |
| `detail_outfit_<outfit>.webp` (12, 8 to 15 KB) | `outfit_detail.py` | each outfit hung on the body, a folded copy (bunched at elbows, knees, waist, armpits and over the shoes), its occlusion and fold shading baked onto the plain cloth, seam lines and stitches along the borders of the texture's pieces | multiplied into the outfit's texture once; folds survive any dye (tints follow brightness) | none |
| `detail_far_shade.webp` (10 KB) | `far_detail.py` | a long-sleeved shirt, trousers and running shoes, folded, their shading baked into the BODY's layout: collar, belt line, folds at elbows and knees, toe and heel of the shoe | kept in the skin textures' alpha (unused before); the far level shades its painted clothes by it | none |
| `shoes.glb` (745 KB) | `shoes.py`, `quantize_glb.mjs` | six original shoes: loafers, running shoes, work boots, laced leather shoes, trainers, canvas shoes; a loft of cross sections measured from the foot and smoothed, a separate wider sole, laces, toe caps, seams, stitches and tread painted and baked with their occlusion into a 256 px texture each; a mid level by decimation | replace the pack's `shoes01` .. `shoes06` under the same names (every shop item and townsperson keeps its shoes); fitted to the foot by five anchors heel to toe (they stretch and bend at the ball with the foot, keep their smooth shape on every body) | fewer triangles than before (below) |

The far level (everyone past the nearest few; at Low, past 4 people or 12 m) used to paint its
clothes by numbers per vertex of a 741-polygon body, so every collar, sleeve and hem zigzagged
across its triangles and the clothes looked like body paint. Now where clothes reach is read from
a small texture made while loading (`farCoverage`, 256 x 256, 256 KB, no mipmaps) from the
13,000-vertex base mesh: the edges are smooth curves a pixel soft, a hem or collar is a thin
darker line, a belt line sits at the waist, and the cloth is shaded by `detail_far_shade`. The
same 741 polygons and the same draw calls.

| Shoe | Triangles before (near / mid) | After (near / mid) |
| --- | --- | --- |
| shoes01, shoes04 | 3,320 / 995 | 2,896 / 868 |
| shoes02, shoes05, shoes06 | 3,064 / 918 | 2,896 / 868 |
| shoes03 (boots) | 4,128 / 1,237 | 3,424 / 1,026 |

**Round 10 outfits** (`web/models/people/outfits_r10.glb`, 1.4 MB, made by `web/tools/blender/people/outfits_r10.py`):
eleven garments cut from the base mesh's own surface (each vertex on a base vertex plus an offset, so they follow
every body shape, pose and the skinning), with hems, folds, cargo pockets and a duty belt made by moving the surface
out, prints and fabric painted from body-position maps baked in Blender, and ambient occlusion against the body baked
with Cycles. `peoplemodels.js addOutfits` adds them to the pack under their own names; the mid level is Blender's
decimation fitted back to the base mesh.

| Outfit | What | Worn by | Near / mid triangles |
| --- | --- | --- | --- |
| r10_beach_m | tank top and board shorts | beachgoers (new job `beach`) | 3,428 / 479 |
| r10_swim_m | swim trunks | beachgoers | 920 / 127 |
| r10_bikini_f | one-piece swimsuit | beachgoers | 2,468 / 345 |
| r10_tourist | tropical-print shirt and cargo shorts | tourists | 4,760 / 665 |
| r10_hivis | hi-vis tee and work trousers with knee pads | builders | 5,660 / 791 |
| r10_police | uniform with badge, patches, trouser stripe, duty belt | police | 5,704 / 798 |
| r10_paramedic | polo with reflective bands and cargo trousers | medics | 5,628 / 787 |
| r10_street | oversized tee and baggy jeans | street, nightlife | 5,948 / 832 |
| r10_track | tracksuit with stripes | street | 6,864 / 960 |
| r10_club_f | sequin top and leather shorts | nightlife (new job) | 2,708 / 378 |
| r10_club_m | patterned shirt and slim trousers | nightlife | 5,628 / 786 |

They keep their own colours (no dye). The shops sell them as sets (`styledata.js` `set_*`, the legs item is kept but
hidden while a set is worn, as with overalls; the two uniforms unlock after three missions). A build whose people pack
has no `outfits_r10.glb` wears the nearest pack outfit instead (`R10_FALLBACK` in `humans.js`). Cost: each adds a
layer to the cloth texture array (1024 px at High and Ultra: about 5.6 MB of video memory each with mipmaps, 62 MB
for the eleven; 1.4 MB each at 512 px at Low and Medium).

    /tmp/bpyenv/bin/python web/tools/blender/people/outfits_r10.py all      (needs pillow in that venv)

To make them again (after `node web/tools/fetch_assets.mjs`):

    uv venv -p 3.11 /tmp/bpyenv && uv pip install --python /tmp/bpyenv/bin/python bpy
    for s in skin_ao outfit_detail far_detail shoes; do /tmp/bpyenv/bin/python web/tools/blender/people/$s.py; done
    python3 -I web/tools/blender/people/to_webp.py

Hair goes from strands to cards (a few hundred wide ribbons from the same guides) to a
shell (under a hundred, to 55 m) to the hair painted on the scalp; the count shrinks and
the width grows with distance so the outline does not change from one to the next.
Everything is built at load: when someone appears a slot is taken in textures that
exist already, no material, shader, geometry or render target is made in play.

**Animation.** Layers: a whole-body clip, an upper-body action over it, the face, and
additive motion (breathing, leaning into starts and turns, a flinch). The gait has heel
strike and toe-off, knee drive, hip and shoulder counter-rotation and arms matched to
the stride; the stride is driven by the ground really covered, so feet do not slide, and
planted feet follow kerbs, steps and slopes (`groundAt`). `anim.move(speed, dt, fear,
fade, { dir, limp, drunk })` also strafes and backs up. `anim.playFace('neutral' |
'smile' | 'anger' | 'fear' | 'pain' | 'talk', hold)`, `anim.lookAt(vector3, weight)`
(head and eyes; the player looks where the camera does), `anim.addMotion(fn, secs)`,
`anim.on('footstep', cb)` and `ANIM_EVENTS.on(type, cb)` for every figure.
`playUpperBody(null)` and `playFace(null)` fade out at any frame rate.

**More animations (round 10, `poses.js`).** Each new clip loops exactly over its length
(`CLIP_INFO`: length, loop, layer), so it plays for minutes without a jump; a one-shot starts
and ends on the pose it is played from. Who plays what (`people.js`):

| clip | layer | length | where it is used |
| --- | --- | --- | --- |
| idleShift, idleFold, idlePockets, idleWatch, idleStretch | body | 6, 8, 7, 7, 8 s loops | townsfolk standing about (`IDLE_VARIANTS`): most take one, a different one every 20 s or so; idleStretch also for a sitter who gets up |
| phoneTalk, phoneText | upper | 6, 5 s loops | a call with the free hand talking and the head nodding; texting with glances up: some of those standing, walking and sitting |
| benchSit, benchSitDown, benchStandUp | body | 10 s loop, 1.15 s, 1.0 s | sitters with nothing in their hands: sit a while, get up, one stretch in front of the bench, sit down again (`People.benchLife`; the clips meet exactly, so the changes are cut) |
| leanWall, leanRail | body | 9 s loops | back to a wall with a foot up on it; forearms on a railing. Nothing in the game marks walls or railings for the townsfolk yet: ready for whoever adds them (`anim.play('leanWall')`, the figure a quarter metre out from the wall) |
| danceStep, danceArms, danceSway | body | 4 s loops (8 beats at 120 a minute) | at night (21:00 to 04:00) on the nightlife streets (downtown, the beach) some of those standing about dance (`DANCES`); the club interiors' own dancers (world/interiors) still play their old step |
| carryBags, carryBox | upper | 1.2, 4 s loops | some walkers near a store (`stores.chainAt`) carry a shopping bag in each hand, a few in the industrial and harbour streets a box (the arms only: no bag or box is drawn) |
| breaststroke, tread | body | 1.5, 2 s loops | the player in the water: treading it when still, breaststroke when slow, the crawl (`swim`) faster |
| cowerTremble, cowerKneel | body | 3, 2.4 s loops | `ped.cower` (after shots): a third each of these and the old `cower` (`COWERS`) |
| fleeFlail, fleeLook | body (the gait with arms and head of their own) | 2 and 4 strides | fleeing townsfolk: a fifth with the arms flung about, a fifth looking back over the shoulder (`FLEES`); played by `anim.move(speed, dt, fear, fade, { clip })` |
| fightStance, guard | body, upper | 1.6 s loops | street fights and anyone fighting back (`ped.fighting`: encounters.js, crime/street.js, jobkit.js): the stance with the guard up |
| leadJab, cross, hook, block | upper | 0.35, 0.45, 0.55, 0.6 s one-shots | a fighter's punch (`people.gesture(ped, 'jab')`) is one of jab, leadJab, cross, hook, kick (`FIGHT_STRIKES`); the one it is thrown at blocks it or takes it. The player's unarmed punches go leadJab, cross, hook in turn (they were a push) |
| kick, hitReact | body | 0.8, 0.7 s one-shots | the kick among the strikes; hitReact when a blow lands on a fighter |

Getting in and out of cars: `CAR_MOVES.inLow / outLow / inHigh / outHigh(pose, u, side, k)` are
laid over carseq.js's own ducking in its sit-down and stand-up steps: a sports car's low roof
(the door's `duck` over 1) takes the person down deeper, head turned in under it, and out head
first; a tall sill (over 0.42 m: SUVs, trucks) puts the outer hand on a grab handle on the door
pillar while the foot takes the sill, in and out. `node --import ./web/test/lib/three-node.mjs
web/test/poses_r10.test.mjs` samples every new clip through its length (finite, within what a
body can do, no pop from one frame to the next, loops closed, one-shots back where they began,
the bench cycle's seams) and plays them through the animator.

**Cars.** Getting in and out reads `car.model.points` (vehicles/carbody.js, carcabin.js):
each door's handle, hinge and sill (`points.doors.fl/fr/rl/rr`), the seats (rear ones for
the rear doors), `sillY` and `roofY`. A high sill is stepped on, a low roof is ducked
under, with a hand on the door frame getting out; jammed doors send the person to the
other side or through the window, a door that is off is not opened. At the wheel the
seat slides forward (up to 0.3 m) until the hands reach the rim, which they hold where
`car.gripWorld()` says, turning with it.

**Cost** (`node web/test/people_perf.mjs`, the studio's bare stage, draw calls and
triangles of a frame including the shadow pass; script time per frame for animation,
skeletons, hair and instance buffers on this machine, under load, a rough guide only):

| Scene | Blocks (before), low | Humans, low | Blocks (before), high | Humans, high |
| --- | --- | --- | --- | --- |
| One person 1.6 m from the camera | 1 call, 1,200 tris | 8 calls, 44,800 tris (cards for hair) | 1 call, 1,150 tris | 9 calls, 129,000 tris (88,700 of them 5,000 hair strands) |
| 20 people 10 to 40 m away | 1 call, 23,300 tris | 5 calls, 38,500 tris | 1 call, 23,400 tris | 10 calls, 136,500 tris |
| 60 people along a street, 4 to 90 m | 1 call, 69,600 tris | 10 calls, 125,400 tris | 1 call, 70,400 tris | 10 calls, 206,500 tris |

Script time per frame stayed under 2 ms in every case (0.2 to 0.6 ms for blocks, 0.2 to
1.8 ms for humans); one simulated strand head costs about 0.8 ms of it (measured
directly, repeated, on a loaded machine). The people's shape and bone textures take
about 58 MB of video memory for the 115 shapes (100 people and the wardrobe), built at
load in about a second here.

**Hair physics** (`hair.js`, looked at and measured by `node web/test/hair_look.mjs`). The nearest heads
in view (by quality: none, 1, 2 or 4) have their 256 guide strands simulated on the CPU; the rest keep the
shape they were grown in (cards, shells, painted scalp).

| What | How it is done |
| --- | --- |
| Time | one step the length of the frame (12 to 66 ms: 60, 30 and 17 frames a second each take one step; a faster frame waits for the next, a longer one is cut to 66 ms and its time is not made up; two steps beyond 70 ms). Dynamics use that length (damping, gravity, the pull towards the shape), so the hair looks the same at any frame rate. A frame of 0.12 s or more, a jump of the head (more than 0.35 m + 70 m/s of the frame) or a new slot starts the hair again at rest, with one step at once. A frame of no length (a paused picture) leaves the hair where it is. Heads further than 6 m get one step a frame at most |
| Strands | a chain of ten points from its root on the scalp; every segment keeps exactly its rest length (the length of the drawn rest shape, not a nominal one), the point before gets back the pull (follow the leader), so a whipped tip does not gain speed |
| Shape | stiff points (stiffness over 0.55 of the style's) are drawn to their place in the head's frame, limp points to the bend their rest shape has against the segment before: a long strand hangs under gravity from a root that follows the head. Gravity falls with stiffness (1 - k squared) |
| Air | the wind of the weather (`people.update` sets `hair.wind` from `windX/windZ x windSpeed`, with gusts that never turn it round), the air the head moves through (running, riding), in a closed car the car's own air (`fig.hairShelter`, from the roof and the windows, set in `seated`); drag is linear plus quadratic in the relative speed |
| Damping | 2 to 8 a second by stiffness: a ponytail swings like a damped pendulum and is still in about a second |
| Body | collision with the head (an ellipsoid; a hat above the brim pushes hair under it), the neck (below the skull), the shoulders, the upper and the lower back (capsules that follow the skeleton, `bodyShapes`), and a car seat's back (`seatPlane`, `fig.hairSeat`); deepest shape first, a point pushed out slides along the surface to the place at its own length, so hair lies on the shoulders and back at its own length. Strands are laid over the same shapes when they are grown (`drape`), long hair no longer starts inside the shoulders |
| Wet | in rain (`hair.rain`) outside a car and an umbrella, `fig.hairWet` rises to 1 in about 20 s and falls in 2.5 min (swimming sets it at once): heavier (gravity x 1.35), less stiff, less caught by the wind, darker and clumped |
| Low quality | an Intel HD 620 is tier 1, quality Low, which has no strands: the hair is cards. Those of the nearest head with long hair or a beard are simulated like the strands (`cardsSimM`, drawn from the same guides) so that even there it hangs and swings; the others turn rigidly with the head. One head, about 0.15 ms |
| Cost | no allocation in the frame; per head about 0.15 to 0.2 ms at 60, 30 and 17 frames a second (the old build 0.22 to 0.3, measured by `hair_look.mjs` on the build machine) |

The test puts four people a time (all sixteen cuts, beards, hats, masks) through standing, walking, running,
sprinting, a quick turn of head and body, a jump, a fall, a blow, a car shut and open, a motorbike, swimming,
wind, gale, rain, a long way from the camera and at 30 and 17 frames a second, and prints per scene how deep a strand sits in the body (bar
5 mm), how far a strand's length changes (3 %), how long the hair keeps moving after a stop (0.05 m/s 1.5 s
later, the pose held), what a teleport, a frame of 0.1, 0.3 and 0.5 s and a change of character leave, and the
script time a head. The bars skip the 0.3 s after a scripted change of pose in one frame or a car stopped
dead (the worst single frame is printed too). Pictures of every scene go to `web/test/shots/hair/` (or the
folder given). `NH_ONLY=game` runs the real game for the weather's wind and rain, wet hair, a teleport and
a switch of character.

**Dying** (`web/src/game/deaths.js`). Someone killed plays a death by what killed them,
readable from the third-person camera, and close to the camera (with the people pack)
the active ragdoll takes the body over in the pose the clip has reached, thrown the way
it was falling, and settles on whatever is under it; far away, or in the lite build, the
clip itself ends lying down.

| Cause | The death | Ragdoll from |
| --- | --- | --- |
| head | the head snaps back, the knees go at once: dropped where they stood | 0.22 s, limp |
| chest | a jolt back, a hand pressed to the chest, two steps back, the knees give, over backwards | 0.75 s |
| legs | the leg folds, down onto a knee with the hands out, then forwards onto the face | 0.95 s |
| car | the legs swept away, thrown back and turned with the car's speed, arms everywhere | at once (the car's own shape throws it) |
| explosion | lifted, spread out, turned over and thrown away from the blast | 0.1 s |
| fall | the legs fold under the landing and the body goes over | 0.12 s |
| fire, melee | arms up to the face, a stagger, then down; turned by the blow and down sideways | 1.9 s, 0.4 s |

The cause comes from the hit: the height the bullet struck the body at
(`weapons.personHit`: under 47 % of the height is the legs, the head shot is the head),
`crimes.hurtPed`'s `how` (car, explosion, fire, melee, knife), and kept on the person as
`p.death = { cause, dx, dz, speed }` for townsfolk and officers alike; the player falls by
what hurt him last. Blood follows the Blood setting as before; nothing comes off.

**Reloads by gun** (`web/src/game/reloads.js`). The player's reload brings the gun in to
the chest and cants it to the left hand, and both hands are placed by IK on the gun's own
parts, which the gun builder now reports (`spec.reload`: the magazine's base and well,
the charging handle or bolt, the loading port, the feed cover, a pistol's slide, a
revolver's cylinder); what the left hand carries (a magazine, a shell, a speedloader, a
stripper clip, a belt box) travels in it. Each is laid over the gun's own reload time:

| Kind | Guns | What the hands do |
| --- | --- | --- |
| pistol | pistols | the magazine dropped, the left hand to the belt and back with one, into the grip, a slap, the slide racked over the top |
| revolver | revolvers | the cylinder swung out, the muzzle up to dump the cases, a speedloader from the belt, in, shut |
| rifle | rifles, carbines, sub-machine guns, battle rifles | the old magazine out and dropped, a new one from the pouch, rocked into the well, the charging handle pulled |
| shotgun | pump and semi shotguns | shell by shell into the loading port under the gun (weapons.js loads one shell per reload, so the hand goes once per shell) |
| bolt | bolt-action rifles | the right hand off the grip to the bolt: up, back; rounds pressed in from a clip; forward, down |
| belt | machine guns | the feed cover up, the old box off, a new one on, the belt laid in, the cover slapped shut, the handle pulled |

Officers on foot reload their pistols every six to nine shots (and stop firing while they
do), with the canned clip (`reload_pistol`). **Drawing and holstering**: a new gun is
drawn from the right hip (a long gun off the back) over 0.3 s, and a change of gun first
takes the old one back to its holster in the right hand (0.3 s more before the new one
can fire). **Recoil** by class: the gun kicks up and back in the hands by its class (a
revolver flips 0.5 rad, a shotgun shoves 8 cm back, a machine gun hardly moves) and the
arms follow it by IK; the shoulders and head take a share of it.

**Moving.** Under 40 health the player limps (more the worse it is); a fall faster than
7.5 m/s flails, and landing faster than 9.5 m/s takes the knees and a hand down before
getting up; water between knee and chest is waded with high steps and the arms up (and
slower); walking into a low wall (0.45 to 1.15 m, thin enough, ground on the far side)
climbs over it, a hand on the top and the legs swung across.

**Gunfire.** People within reach of a shot flinch; those near duck with their hands over
their heads and then run bent double for a few seconds, or (one in four) crouch where they
are with their arms over their heads until it has been quiet for five to seventeen seconds,
and then run.

New clips: `CLIPS` death, crouch, crouchRun, fallFlail, landHard, wade, vault;
`UPPER_CLIPS` duck, reloadHold, reload_pistol, reload_revolver, reload_rifle,
reload_shotgun, reload_bolt, reload_mg, draw, holster (the canned reloads take their
length from `fig.actLen`). Every older clip is as it was. Pictures:
`web/test/shots/move_death_*`, `move_reload_*`, `move_switch_*`, `move_cover_*`,
`move_player_down_*` (`node web/test/moves.mjs shots` with the full build).

**Not done, or short of the bar.** No cloth simulation; hair does not collide with other hair or with
upper arms, there are no hoods (nothing in the shops has one), the head rest of a car is not modelled (the
seat's back stops at the shoulders), cards and shells of a head that has lost its strands are the rest shape,
up to a few centimetres from where the strands hung; the moustache of a man in a cap can be
lost under the stubble; no swimming strokes beyond the crawl; no crouch control for the
player (crouching is for townsfolk taking cover); the magazine in a reload is a plain
box beside the one modelled into the gun (the gun's own magazine is part of its mesh and
stays in it); NPCs other than officers do not carry guns, so only officers reload.

## Falling bodies (ragdolls)

Round 8 made the falling bodies more realistic. Someone knocked down, run over, shot,
thrown by a blast or falling near the camera becomes an active ragdoll (full build, with
the people pack); far away the canned poses are used as before.

| File | What it does |
| --- | --- |
| `ragdoll.js` | the physics of one body: sixteen points (pelvis, mid-spine, neck, head, shoulders, elbows, hands, hips, knees, ankles) with the masses of a 75 kg body by the textbook fractions, rigid bones, fixed steps of 1/120 s; joint limits; collisions; `standPoints()` makes a standing body without a figure (the node test) |
| `ragbehave.js` | what the muscles do while the body has tone: stagger and step, brace, protect, clutch, writhe, limp |
| `ragdolls.js` | the game's bodies together: the pool of ten, sleeping and freezing, level of detail, bodies against each other, blasts, the get-up placement and the get-up clip from the front, `carBox()` |
| `ragdollhooks.js` | bullets (`weapons.personHit`) and blasts (`destruction.blast`) push the bodies |

**The body.** Each bone is a capsule for collisions (the middle of a thigh lying over a kerb's
edge counts, not only its ends). The trunk is two rigid blocks (shoulders and neck; hips and
pelvis) that meet at the mid-spine, so the back bends (`Figure.solvePoints` turns the pelvis with
the lower spine and the chest with the upper when it is given sixteen points).

| Joint | Limit |
| --- | --- |
| Knee | a hinge about the hips' axis: 0-150 deg backwards, the hip's turn +-35 deg; the calf meets the thigh |
| Elbow | a hinge whose axis turns with the upper arm (followed step to step, within 70 deg of where the shoulder puts it): 0-150 deg forwards |
| Hip | an elliptical cone: flexion 120, extension 20, out 45, in 20 deg |
| Shoulder | a cone of 118 deg about out-and-forward (not behind the back, not into the chest) |
| Spine (mid) | forward 55, back 25, sideways 30, twist 35 deg; the two blocks turn about the mid-spine by their inertia, their centre of mass kept |
| Neck | forward 60, back 40, sideways 40 deg |

Limits are soft (part of the excess per pass, at most 6 mm per pass) and damped where they hold;
the joints have their own friction (more with tone). A limb jammed where a limit and a wall
disagree lets the limit give after a second of settling rather than fight for ever.

**What it touches.**

| Surface | How |
| --- | --- |
| Ground (any shape) | heights under every point and every bone's middle; friction by Coulomb with the weight each point really carries (a slow slide stops, a fast one is slowed; no ice), little bounce (0.08); a step's riser or a kerb's face met from the side is a wall, not a ramp; the frame ends with every point above the ground as it really is there |
| Walls, props, parked cars | the world colliders round the body (boxes, turned boxes, circles), points and bone middles; on top of a low one it lies on it; a thin wall crossed in one step is backed out of on the side it came from |
| Cars | by the model's side profile (nine heights from the boot to the bumper: bonnet, windscreen, roof); the car's motion carries what lies on it by friction and pushes what is in front; a car striking a person sweeps what is below the bonnet at its speed and leaves the rest a moment longer, so the body turns over onto the bonnet (a saloon) or is thrown ahead (a van's tall front) |
| Water | where the land is below the water: buoyancy by part (the lungs most), drag; sinks slowly and floats |
| Other bodies | pushed apart point by point, their speeds along the contact shared (they pile up); one landing on a sleeping body wakes it |

**Behaviour** (`ragbehave.js`, springs that pull a few points, each pushing back on the part it
hangs from so a body cannot move itself along):

| Mode | When | What |
| --- | --- | --- |
| stagger | shoved; shot in a leg (three times in four); a blow | the trunk held up, the body tips over the standing foot and steps with the other to the capture point, one to three steps; a wounded leg folds when it has to carry the body; then the knees go |
| brace | a car striking | hands out towards its bonnet for 0.18 s |
| protect | falling | hands towards the ground where the body is going, the head held |
| clutch | hurt and alive (or dying with tone) | the nearer hand (the other hand for an arm) presses the wound |
| writhe | alive, on the ground | knees drawn up and let down, a little rocking, 1.6-3.8 s, then still |
| limp | dead | the tone runs out in about 0.4 s; a standing body's knees buckle first |

**Pushes.** A bullet gives its momentum (N s, the game's scale) to the point it struck, shared by
the two ends of the bone by where along it, a quarter through the joints to the whole body:
pistol 25, SMG 22, rifle 38, machine gun and minigun 45 a bullet, sniper 70, shotgun 75 (all the
pellets). A body killed by a shot starts with that push at the height it was struck. A blast
pushes each point by 12 x sqrt(energy / 100) / distance^2 m/s (C-4 at 2.5 m: about 8 m/s; a
grenade about 4.5), lighter parts more, with a lift; a quarter of it behind a wall
(`colliders.raycast`). A frozen body hit by either is woken first.

**Getting up.** When the townsperson or the player gets up, the body's facing decides the clip:
face up the old `getUp`, face down the new `getUpFront` (up on the hands, a knee under, kneeling,
standing; `CLIPS.getUp` reads `fig.lieFront`). The figure is turned and placed so that the clip's
first pose lies where the body lies (`placeForGetUp`: the hips within about 1 cm, the head within
8-12 cm in the test), and the ragdoll's bones fade out over 0.6 s.

**Cost.** Ten ragdolls in a pool, made once; nothing allocated in the frame.

| State | Work |
| --- | --- |
| awake, within 25 m | 4 passes a step, bone middles, the body against itself |
| awake, 25-45 m (simplified; also past 10 m while more than five are awake) | 2 passes, no bone middles, no self-collision |
| awake, past 45 m (time-sliced) | stepped every other frame |
| asleep (still for half a second) | none; woken by a shot, a blast, a car close by or a body landing on it |
| frozen (asleep while the pool runs short) | the ragdoll goes back to the pool, the sixteen points are kept and drawn |
| past level of detail 1 | the canned poses (as before) |

Measured on the build machine (software rendering, the game's own frames of 1/60 s):

| Measure | Value |
| --- | --- |
| one awake body, physics only (node, `ragdoll_phys.test.mjs`) | 0.03-0.08 ms a frame |
| one body asleep | about 0.02 microseconds (nothing done) |
| in the game, per awake body (step and skin, `ragdoll_real.mjs game`, six to ten falling at once) | median 0.08-0.15 ms, 95th percentile 0.2-1.1 ms |
| in the game, all of them together in a frame | median 0.4-0.7 ms, 95th percentile 1.1 ms, worst single frame 3.6-6.2 ms (the first frames of a blast) |
| a ground height (`world.groundAt`), asked about 50 times a frame per awake body | 0.5 microseconds |

Bodies are awake for 2-6 s and then cost nothing. The Intel HD 620 laptop itself was not measured
(its processor is slower than the build machine's; expect up to about twice these numbers).

Tests: `ragdoll_phys.test.mjs` (node, the physics alone) and `ragdoll_real.mjs` (the studio and
the game, with pictures in `web/test/shots/ragdoll/<tag>/`).

Known: on stairs a hand or ankle resting exactly on a step's edge can twitch now and then after the
body has stopped, which keeps that body awake (in `ragdoll_real.mjs` the stairs case fails its rest bar
for one body shape).

## Animation hooks for other systems

    game.people.playerAnim.playUpperBody('aim' | 'fire' | 'reload' | null)   // over walking, running, standing
    game.player.playUpperBody(name)                                           // the same
    game.people.playerFig.held = object3D     // carried in the right hand: placed there every frame
    game.people.playerFig.handPos('R', v)     // the hand itself (and handQuat), after the frame's update
    ped.cower = true                          // a townsperson crouches with his arms over his head
    anim.move(speed, dt, fear, fade, { clip: 'fleeFlail' })   // a clip run with the gait's arguments (round 10)
    people.gesture(ped, 'jab')                // a fighter (ped.fighting): one of the strikes, answered by the other
    game.people.actor(look)                   // a figure of your own: { fig, anim, update }; release(actor)

Upper-body actions (`UPPER_CLIPS` in `poses.js`): talk, listen, phone, text, wave, panic,
angry, shrug, reach, push, drag, aim, fire, reload, hold, swing, stab, throw, pour,
spray, give, handsup, jab, pick. Whole-body clips (`CLIPS`): stand, gait, air, land,
down, getUp, sit, drive, ride, cower, swim. Added in round 10 (see "More animations" above): upper-body phoneTalk,
phoneText, carryBags, carryBox, guard, leadJab, cross, hook, block; whole-body idleShift,
idleFold, idlePockets, idleWatch, idleStretch, benchSit, benchSitDown, benchStandUp (arg
{ seatH }), leanWall, leanRail, danceStep, danceArms, danceSway, breaststroke, tread,
cowerTremble, cowerKneel, fleeFlail and fleeLook (run with `anim.move(.., { clip })`),
fightStance, kick, hitReact (arg { side }); `CAR_MOVES` for low and tall vehicles;
`CLIP_INFO` (length, loop, layer of each), and the choices `IDLE_VARIANTS`, `DANCES`,
`COWERS`, `FLEES`, `FIGHT_STRIKES`. Added by deaths.js and reloads.js: whole-body death (arg { cause,
side }), crouch, crouchRun, fallFlail, landHard, wade, vault; upper-body duck, reloadHold,
reload_pistol, reload_revolver, reload_rifle, reload_shotgun, reload_bolt, reload_mg, draw,
holster. Added by ragdolls.js: whole-body getUpFront (from face down; `getUp` plays it itself when `fig.lieFront`, which `placeForGetUp` sets by how the body lies). Ragdolls from other code: `game.people.ragStart(record, fig, vx, vy, vz, tone, { cause, alive, wound })`, `game.people.rags.blast(x, y, z, energy, radius, records)`, a ragdoll's `hit(x, y, z, dx, dy, dz, impulse)`. Added by social/social.js: upper-body film (a phone held up in both hands, at the eyes) and stream (a phone on a stick held out, talking to it). `game.deaths.shotsFired(x, z, loudness)` sends the townsfolk near a point to cover. Face clips (`FACE_CLIPS`): neutral, smile,
anger, fear, pain, talk. One-shots (fire, reload, shrug, push, swing, stab, throw, give,
jab) return to what they interrupted.

## The studio

`SBS-SandboxSimulator.html#studio` shows a bare stage with one car turning (no island is built);
`#studio-manual` leaves it empty for `window.__NH_STUDIO` to fill: `add(id, x, z, yaw,
{ paint, rim })`, `grid(ids, yaw)`, `addBike(name, x, z, yaw)`, `person(x, z, yaw, clip,
arg, upper, look, wet)`, `view(...)`, `night(on)`, `rims()`, `crowd(layout, n, quality)`
(thirty cars in a street or eighty in a car park, drawn as the game draws traffic and
parked cars), `tris()`. `web/test/studio.mjs` takes its pictures there:
`node web/test/studio.mjs closeups p911 beetle` draws those models from the front and rear
three-quarters, the side, the driver's seat, a wheel, at night with the lamps on, dirty and
damaged; `catalogue` draws every vehicle, twenty-four to a sheet (`NH_HTML` picks the
build, the lite one is enough; `NH_W`, `NH_H` the size).

### Which models read as the real car

Looked at in the studio and with `carsheet.mjs` (front three-quarter of all 143, closer
views of about twenty). Read at a glance as the model: Volkswagen Beetle, Porsche 911,
Mini Cooper S, Fiat 500, Mercedes-Benz G 550, Jeep Wrangler, Land Rover Defender,
Volkswagen Golf GTI (1983), Ford Mustang GT (the three-bar tail lamps), Lamborghini
Countach, Ferrari F40, Tesla Cybertruck, Citroen 2CV, the school bus, the tractors. Read
as the right kind of car but not clearly as the model: most modern saloons, hatchbacks and
SUVs (they share proportions and differ mostly in their faces), the Freightliner Cascadia
and Volvo FH (trucks without their sleeper cabs' real shapes), the AEC Routemaster (two
decks now, but no half cab). Known faults: the intake pattern on some front bumpers shows
the body through it at the corners where the bumper turns sharply; the Cybertruck's glass
roof makes its cabin look open from above.

## Cars on the ground (`vehicles/groundfit.js`, `node web/test/cars_ground.mjs`)

Two complaints: "the cars are leaning" and "the cars clip into the ground". `test/cars_ground.mjs`
measures both in the game itself (Chromium, the lite build, the real world, soft bodies on or
off, Very low, Low and High): for every kind of vehicle it reads the ground under the wheels
and under the body each frame (`world.groundAt`, and for the picture a ray through the road
and terrain meshes that are drawn) and records roll and pitch against the plane the wheels
stand on, the lowest point of the body, how deep each tyre is in the road and for how many
frames. What it found, and what was done:

| What was wrong | Where | What was done |
| --- | --- | --- |
| Parked cars were drawn level at one height (the height at their middle). On a slope the lower wheels were in the road and the upper ones in the air: they looked as if they leaned. | `ai/parked.js` | Each parked car is fitted once, the first time it is shown: the ground is read under its four wheels, it is tilted to that plane and set where no tyre is in the road (`fit` on the car's record). |
| Traffic cars the same, and at a hill junction the front wheels were in the road. | `ai/traffic.js` | Cars within 140 m are fitted every frame they move (smoothed over about 0.1 s so a crest is not a jerk); the instance gets the car's orientation, not only its yaw. |
| A car put down by spawn or teleport was level: on a slope the nose or tail started in the road (a van on a 22 % road: 1.3 m) and the soft body pushed itself out over the next frames. | `Car.place`, `softbody_game.js` | `Car.groundPose`: the fit above, also for the soft body's pose; a car put well above the ground (dropped) is left level. A traffic car that becomes a physics car is put with `place`, not at one height. |
| The soft body squashes a tyre 2 to 6 cm (22 mm at rest, more under load or on a big wheel) and the picture draws the whole tyre: it was in the road all the time. | `Car.groundWheels` | Each wheel mesh is lifted until its tyre touches the surface (seven points of the tyre's lower half against the ground under each, so a slope, a dip or the foot of a rise ahead all count; at most 15 cm; up to 1 m/s up and 0.24 m/s down; at once for a car just put down). |
| Bumpers, sills and the underside came under the road at a crest, the foot of a hill and on a kerb. | `Car.groundBody`, `Car.probePoints` | The lowest point of each of 45 cells of the body (five across, nine along) is read against the ground; the whole picture is lifted by what is missing (a third of the gap a frame, 3 mm to 8 cm; back by 3 mm a frame). |
| A crash folded the nose and sills below the wheel line (15 to 22 cm in the road after a 20 m/s wall). | `floorCar` (`groundfit.js`), `Car.dent`, `crumple.js`, `cage.js` | After the shape of a car changes, no vertex of its body and closed panels is lower than 12 mm above the plane the tyres stand on. |
| Motorbikes stayed level on a slope. | `bike.js` | The pitch follows the ground under the two axles (smoothed); the lean in turns is untouched. |
| The strips of a sloping road were 9 m long and cut across a crest or a dip by up to 8 cm. | `world/roads.js` | 4 m, the spacing of the height map. |

What was not wrong: the lean in turns. At rest, straight, after a turn and under braking every
vehicle was level to a fraction of a degree. In a constant turn the soft body rolls about
4 to 5 degrees for each g of lateral acceleration (saloon 4.0, SUV 4.5 to 5, bus 4.8), the cheap
model 2.7 to 4: 1.2 to 3 degrees at 0.3 to 0.6 g, braking pitch 1 to 2.4 degrees. So "leaning" was
the cars that are not driven by the player, and the player's own car going over a crest or a
slope with the body in the road, not the suspension. The numbers are in the report of this
piece (`REPORT-sbs-r4-cars.md`) and printed by the test.

### The test

```
node web/build.mjs --lite && node web/test/cars_ground.mjs [part ...]
NH_Q=verylow|low|high NH_SOFT=0|1 NH_KINDS=saloon,suv NH_SHOTS=1 NH_JSON=rows.json node web/test/cars_ground.mjs rest turns
```

Parts: `rest` (every type on flat road and on the steepest road), `cruise` (12 and 24 m/s along
the runway, then full brake), `straight` (the player's car held at 50, 100 and 150 km/h by the throttle alone, the
steering keys released or tapped once: roll of the body, of the drawn car and of the camera, each under 0.5 degrees;
round 9 found the soft body's tie rods bending for good under ordinary steering, which left the car turning and
leaning with the wheel let go), `turns` (constant turns on the flat plateau at 0.4 to 1.3 g),
`spawn` (put down on a 16 % slope and a 44 % crest), `hills` (driven along steep roads, over
crests, through junctions on a slope), `drop` (3 m onto the flat), `crash` (20 m/s into a
wall), `parked` and `traffic` (every car in view: how far each tyre is from the ground under it
as drawn), `fidelity` (the ground the cars use against the meshes that are drawn), `bikes`,
`shots` (screenshots, `NH_SHOTS=1`, in `test/shots/cars_ground/`). The page side
(`test/lib/ground_probe.js`) can be used by other tests: `G.measure(vehicle)`.
Exit code 1 when a limit is broken: roll and pitch under 0.5 degrees at rest, under 1 degree
driving straight, 1 to 4 degrees in a turn of 0.3 to 0.6 g, pitch up to 3 degrees braking,
level again within 0.7 degrees after a turn (1 degree after a stop or a landing; for vehicles that got up to speed in the turn);
standing, no tyre more than 2 cm in the ground and no body more than 2 cm (6 cm after a crash); parked cars
within 2 cm and traffic cars within 3 cm of the ground under each tyre as drawn; on the move a body may be under
the ground by less than 8 cm for up to 2 s, by less than 20 cm for 0.4 s, or by any depth for 0.1 s, and a tyre by
less than 8 cm for 0.5 s or by any depth for 0.15 s (the steepest roads of the map have grades of 25 to 45 %
where the ground changes slope within a car's length: a car that crosses one at 12 m/s dips for an instant).
Two items are listed as KNOWN OPEN and do not fail the run: a 3 m landing can leave a loose bumper in the road for about 2 s, and a bus on one steep road keeps a tyre 6 to 11 cm in the road for seconds.
Times are the game's own clock: on a slow machine a frame stands for more seconds, and the lifts above are in
metres a second, not metres a frame.

### Cost

No allocation per frame (`newFit` once per car; the groundfit functions write into the object
they are given). Parked cars: four height reads once for each car. Traffic: five height reads for
each car within 140 m that has moved, each frame. A driven or placed car: 28 reads of the
ground for the four tyres and 45 for the body per frame while it moves (nothing for one that stands still),
the 45 probes made once for each model. The cost in script time per frame is in the report.

## Things that float, and the crash stutter (round 9: `test/floating.mjs`, `test/crash_hitch.mjs`)

`node web/test/floating.mjs [--after] [--shots] [stops]` teleports to every district (67 stops), builds the land
and measures every drawn thing (each field of the city item by item, and every other mesh) against what is under
it: the ground the game uses, the terrain as drawn, bridge decks, platforms, the tops of solid things and the other
parts of the city (`test/lib/float_probe.js`). A thing floats when its base is more than 0.3 m above all of that and
nothing it touches holds it (a pole, a wall, an arm above it). Things that float on purpose are listed apart
(postcards, gondolas, flags, wires, traffic-light heads, signs, neon). `--after` knocks lamps down on a slope, tears
panels off a car and sets off a blast, then checks what comes to rest. 854 floating things before round 9, 23 after.

What was changed so that things stand on the ground:
- `plan.heightAt` is the height of the drawn triangle (terrain.js cuts each 4 m cell along the diagonal from
  (i + 1, j) to (i, j + 1)); the bilinear blend (`heightRaw`) was up to 0.8 m off it on a steep bank.
- `lots.js` `plain()` and `cyl()`: a piece whose foot is on the ground reaches down to the lowest ground under its
  corners; one longer than 8 m on a slope is laid as steps of about 4 m.
- `terrain.js`: a ground piece is detailed when any part of it is within 330 m (or its centre within 420 m).
- Knocked-down props take their height from their shape and, once stopped, lie along the ground between their two
  ends (`game/debris.js`); shed car parts meet the ground with their lowest corner and lie flat (`game/carfx.js`).

`node web/test/crash_hitch.mjs [low] [ultra]` drives a saloon into a wall (60 and 120 km/h), a parked car, a traffic
car and a lamp post, drawn small but drawn, and lists per frame the script time, the parts of the frame, the shader
programs compiled and how the car stands afterwards. No shader is compiled in a crash. A crash next to a building
works out the building's plan one step a frame (`destruction.js` `crashStep`; it was 51 ms in one frame).

## What the cars cost (`node web/test/carperf.mjs`)

Counted in the studio at 480 x 270 with software rendering, this build against `web-full`
before the new bodies (the same cost test added to both). Triangles and draw calls of the
cars alone:

| | Before | After |
| --- | --- | --- |
| Your car close up (a saloon, full detail) | 20,514 tris, 29 calls | 34,374 tris, 39 calls |
| Street of 30, low | 68,396 tris, 37 calls | 59,210 tris, 30 calls |
| Street of 30, high | 141,082 tris, 48 calls | 138,748 tris, 49 calls |
| Car park of 80, low | 193,576 tris, 90 calls | 159,677 tris, 90 calls |
| Car park of 80, high | 305,510 tris, 103 calls | 284,451 tris, 105 calls |

The test also counts a busy street of 40 cars (round 5): 59,690 triangles in 30 draw calls at Low, 142,860 in 59 at High, the same with the shading baked in Blender (see "Vehicles modelled in Blender") as without.

Script time of each frame (nothing drawn: `NH_NODRAW=1`) for 150-175 frames from the
start of play, driving down the street while traffic and parked cars come into view, one
run each on a machine that other work was loading heavily (so a single long frame can be
the machine's, not the game's):

| | Mean | 95th percentile | Longest | Frames over 50 ms | Bodies grown on the main thread |
| --- | --- | --- | --- | --- | --- |
| Before, low | 4.6 ms | 12.0 ms | 69.8 ms | 2 | (all) |
| After, low | 4.4 ms | 14.2 ms | 38.1 ms | 0 | 0 of 284 |
| Before, high | 3.5 ms | 10.1 ms | 102 ms | 1 | (all) |
| After, high | 4.7 ms | 12.5 ms | 71.9 ms | 2 | 0 of 283 |

The title screen comes up later than before (5-7 s before, 6-10 s after here), because the
far bodies of every model are grown and every car shader is compiled while the game loads.
None of this has been measured on a real graphics card.

## Measured earlier (software rendering on the build machine, 960 x 540)

`node web/test/perf.mjs low` and `high`, this build against the one before it, in the
street after a few seconds' driving. The frame times are SwiftShader's (no graphics card)
and only compare the two builds; the CPU figure is the game's own moving average and had
not settled in so short a run (after a few hundred frames the same build showed 23 ms).

| | Draw calls | Triangles a frame | Frame | of which traffic (near / mid / far) | parked (near / mid / far) |
| --- | --- | --- | --- | --- | --- |
| Before, low | 103 | 586,000 | 1.6-2.0 s | | |
| After, low | 167 | 579,000 | 2.0-2.5 s | 0 / 0 / 9,700 | 0 / 20,300 / 13,200 |
| Before, high | 104 | 820,000 | 1.7 s | | |
| After, high | 218 | 778,000 | 2.5 s | 0 / 19,500 / 19,100 | 10,700 / 41,400 / 39,100 |

So a frame draws slightly fewer triangles than before (the far level is much lighter than
the old cars were, which pays for the near ones) in about twice the draw calls (one per
model and level in view, where there were nine kinds), and with software rendering it
takes a fifth to a half longer. On a real graphics card none of this has been measured.

The smoke test was run four times on the last builds of this work, on a machine that
other test runs were loading at the same time: it passed twice and failed twice, both
times at the same step (the saved game was gone after the page was reloaded, so there was
no Continue button). That step uses none of the new code and passes when run on its own;
the cause was not found.

## Round 19 (sbs-r19-render): the look

Full and Light (and the desktop HD edition, which uses Full's code); Mini is unchanged. Every effect is a number or a
switch in the frame pipeline (nothing is compiled in play; all of it is built in the warm-up) and follows the quality
level (`core/settings.js` PASSES: `aniso specAA ssr ssrWet probes shafts softShadow sunContact xLights heat`) unless
the player chooses otherwise in Settings, Picture.

| File | What it does |
| --- | --- |
| `render/ssr.js` | Screen-space reflections, half size, from the depth and a mirror mask the lighting chunk writes into the scene target's alpha (the sea writes 0 and is worked out from the depth); misses fall back to the probes |
| `render/localprobe.js` | A box-projected cube of the street round the camera (64 px at High, 128 at Ultra), one face a frame, double buffered, renewed after 45 m or 12 s |
| `render/shafts.js` | Light shafts and sunlit haze, quarter size, a march through the near shadow cascade with a Henyey-Greenstein phase |
| `render/xlights.js` | A fixed list of up to 12 extra lights (neon spill, traffic headlights) the lighting chunk loops over; the level sets how many are used |
| `render/colorlut.js` | Colour looks (Natural, Warm "Miami", Film, Vivid, Noir) as 32x32x32 tables read once in the composite |
| `render/aniso.js` | Anisotropic filtering by level (Low 4x, Medium 8x, High/Ultra 16x) set on the sampler state of every scene texture |
| `render/taa.js` | Velocity-weighted history and reactive pixels at every level; Temporal HQ / Native modes (Lanczos-2, lock, disocclusion) |
| `render/csm.js`, `render/ssao.js` | PCSS-style soft edges on the near cascade; contact shadows (blue channel of the occlusion target) |
| `render/grade.js` | Heat haze, cutscene depth of field, the colour look, asymmetric exposure adaptation, AO corner tuning |
| `render/pbr.glsl.js`, `world/pbr/inject.js` | Specular anti-aliasing, the mirror mask, the extra-light loop, the local probe read; mip bias while upscaling |
| `main.js` | Supersampling (125/150/200 %): a larger canvas, the level's pixel budget stays the screen's |

Report: `REPORT-sbs-r19-render.md` at the repository root. `web/test/r15gpu.mjs --only passes` measures the passes;
`web/test/gfx_look.mjs` gained a `harbour` scene.

## Round 20 (sbs-r20-ai): the AI, faster and better

Every edition. The traffic, the people on the street, the police and the officers on foot do less on the main thread
and behave better; the numbers they are tuned by are in one table (`ai/tuning.js`, `game.aiTune` while the game runs).

| File | What it does |
| --- | --- |
| `ai/tuning.js` | Every number the AI is tuned by: how often things think by distance, braking, lane changes, the horn, fear, the police's plan, officers' cover and reloads. Changed while the game runs, it takes effect at once |
| `ai/director.js` | First system of the frame (`game.ai`): the AI worker's link, a spatial hash of the people and one of the cars rebuilt once a frame, sight lines asked in batches, the police's plan |
| `ai/grid.js` | The spatial hash (typed arrays, nothing allocated): "who is near this place" without looking at everybody |
| `ai/worker/link.js` | The AI worker's plumbing, all of it: made from the page's own modules as a Blob URL (works from `file://`; the desktop app's content policy allows `blob:` workers; nothing is evaluated from text), typed arrays transferred, messages batched into one, the same code run on the main thread when there is no worker |
| `ai/worker/ai_worker.js` | The worker (and `AiHost`, the same thing on the main thread): the traffic's decisions, routes, the police's plan, sight lines |
| `ai/worker/brain.js` | The traffic's decisions (as before), and lane-change advice: round a slower car, into the lane for the next turn, only when the other lane is clear |
| `ai/worker/planner.js` | Routes (A* with a binary heap on typed arrays, remembered) and the police's plan: follow, cut off, box in, hot pursuit, search |
| `ai/worker/sight.js` | Sight lines over a packed snapshot of the walls round the player |
| `ai/traffic.js` | A car looks round every frame near the player, every 2nd or 4th frame further off, and is moved every frame; eased lane changes; honking at, braking for and swerving from the player's car; making way for sirens |
| `ai/peds.js` | People moved by distance; stepping aside; ducking or running from danger and calming down; out of the way of a car on the pavement; never onto a crossing in front of a moving car |
| `ai/police.js` | The plan applied: the nearest follow, others cut off or box in, lost cars search; sight lines from the worker; no teleporting; cars sent from ahead out of view; the public phone in a wanted car driven fast past them |
| `ai/officers.js` | Cover behind the patrol car, bursts, reloads, keeping down when hit, flanking |

The worker is used while that is cheaper for the main thread than doing the work itself: a message to a worker has a
fixed price, measured as the game runs (`game.threads.report()` shows it as `messageMs`), and small work is done on the
main thread instead. The Mini edition has no AI worker (its rule: no worker but the car bodies').

Tests: `node web/test/ai_units.test.mjs` (no browser: the grid, routes, sight lines, the plan, lane advice, the worker's
host), `web/test/ai_cost.mjs` (main-thread AI milliseconds a frame at 10, 50 and 100 % of the population, calm and in a
chase; `--noworker 1`), `web/test/ai_traffic.mjs` (signals, overlaps, flow, lane changes, people, the player's car in the
way and head on, a fright, a car on the pavement), `web/test/ai_chase.mjs` (a scripted chase, boxing in, the search;
`--force 1`, `--noworker 1`), `web/test/ai_worker_ab.mjs` (the same junction with workers off, as shipped, and forced), `web/test/ai_garbage.mjs`
(the garbage each AI system makes a frame). Every traffic car is one object shape and so is every person on the
street: a field another system keeps on one must be added to the list in `Traffic.makeAgent` / `Peds.spawnAt`, never
set for the first time later (a second shape makes every fraction read from any of them a new number on the heap).
Report: `REPORT-sbs-r20-ai.md` at the repository root.

## Round 22: seasons, city weather events, the city at night (`world/season.js`, `game/disasters/events.js`, `render/citynight.js`)

**Seasons** (`world/season.js`, node-readable). A city's calendar starts on today's real date
(`?doy=<0..364>` in the address starts it on another day; the Season setting holds a season) and
moves six days in a game day. `seasonAt(doy, cityWeather)` fills the state object that is the
game's `game.season`: `name`, `doy`, `autumn`, `bare`, `blossom`, `winter` (0..1), `snowCover`
(cm), `clothes` ('summer' | 'mild' | 'cold' | 'winter'). What follows the season depends on the
climate of the city's weather table (`CLIMATE_SEASONS`; a table's own `seasons` overrides it):
temperate and humid cities get autumn colour, bare trees, blossom and snow that lies in deep
winter; dry and desert cities only a sun that follows the calendar (`sky.dec`) and their
temperatures; Miami nothing. In the shaders it is one more uniform (`uLeafSeason2`, beside round
19's `uLeafSeason`) and one float a vertex on the crowns' and the far cards' geometry (`aDecid`:
which trees are deciduous): the leaf's colour is replaced by the season's by its brightness, a bare
tree's leafy texels are dropped in clumps, a bare crown stops casting its shadow. The snow is the
weather's own ground grid with a floor (`sim.snowFloor`), drawn by `world/weather/cover.js` as any
snow is. Nothing is compiled or built when the season changes.

**City weather events** (`game/disasters/events.js`). Four classes in the disasters' own shape
(warning, event, aftermath, end), switched on by a city's weather table: `DustStorm` (`dust`),
`Cloudburst` (`cloudburst`: the flood's sheet in the lowest street within reach, under a held
storm), `HotWind` (`hotWind`: the sky held to `hotwind`, the ground drying, a wildfire lit in the
hills), `Snowstorm` (`snow`: the blizzard, milder). `quake: true` makes earthquakes likelier and,
in a city, an earthquake breaks glass and sets off car alarms but brings no building down;
`tornado: true` puts a tornado watch on the forecast before a tornado. `Disasters.schedule(kind,
hours)` forecasts one ahead (radio line, the forecast's alerts, the phone's weather page through
`Disasters.outlook()`); `Disasters.eventKinds()` lists the four, `cityEvents()` the city's own.
`kinds()` is still the six disasters.

**The city at night** (`render/citynight.js`, High and Ultra, cities only). Screens: lights of the
world with a `screen` field, the points of the city's `night.screens` table and big neon signs are
offered to the extra lights (`render/xlights.js`), the nearest one at High and two at Ultra, each moving
through its palette. Glows: one instanced mesh of quads (halo, wash, beam, board) from the city's
`night.glows` table and the screens' boards, one program compiled with the game. Windows: the share
lit follows the hour, the kind of district round the camera and the building's height through
`world/nightlit.js` `LIT_K` (low, tall, nightlife), read by all three facade shaders; Miami keeps
(0.55, 1.25, 0), its old rule. `game.cityNight.disabled = true` switches all of it off (before and
after pictures).

Tests: `r22seasons.mjs` (`--node` for the arithmetic alone), `r22events.mjs`, `r22night.mjs`,
`r22cost.mjs`, pictures with `r22view.mjs`; `lib/r22.mjs` opens a city at a pinned quality and day.
