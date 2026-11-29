# Report: SBS round 10 (early), walk-in banks and ragdolls on stairs (branch `sbs-r10-banks`)

## 1.0 Summary

| Item | Status |
| --- | --- |
| 1.1 What was asked | (a) Real bank interiors for the heists, used by the AI crew, with staff and customers who react; streamed in only near a bank. (b) Ragdolls on stairs: limbs within about 2 % of their length, the body at rest within a few seconds, all other ragdoll cases still passing |
| 1.2 Ragdolls on stairs | **Done.** Stairs case in the real game: limb stretch 0.4 to 1.1 % (was 6.8 %), at rest after 5.2 to 6.6 s, of which about 3 to 4 s is the person writhing after the fall (before: never at rest). All other ragdoll cases pass (section 7.0) |
| 1.3 Bank interiors | **Built and working for walking, doors, people and cost**: three original layouts (branch, mid-size, central), every room asked for, doors, stairs, a vault level with a round vault door, deposit boxes, cash cages and gold (central). Streams in at 65 m, gone at 95 m, zero cost elsewhere (measured) |
| 1.4 Crew jobs inside | **Partly.** The jobs of "The Four" now move inside the bank (room to hold, vault, guard posts, cover). On the quiet job the hacker walks through the bank and down the stairs to the vault door (315 frames) and the vault opens. Not yet reliable: bagging can stall when one crew member ends up beside the building, and on the loud job the crew does not clear the guards inside. `bank_interiors.mjs` passes 5 of 7 checks; the two job checks fail `(Needs Discussion, section 9.0)` |
| 1.5 Branch | `sbs-r10-banks`, made from `sbs-int-r8`; pushed; no pull request |

## 2.0 Purpose

| # | Item |
| --- | --- |
| 2.1 | Give the bank heists a real inside to play in, so the crew, the police and the staff move through rooms instead of a pavement in front of a door |
| 2.2 | Fix the one failing ragdoll case: bodies on stairs stretched and twitched for ever |

## 3.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 3.1 | New files `web/src/world/interiors/banklayout.js` (the three layouts) and `banks.js` (streaming, drawing, colliders, floors, doors, routes, people, player actions, job hook) | Changes to the general interiors system beyond one line |
| 3.2 | Small, commented hooks: `game.js` (install, 2 lines), `world.js` (floor query, 2 lines), `interiors.js` (leave a bank building alone, 1 line), crew4 `tactics.js` (routes, 6 lines), `index.js` (job places inside, 3 lines), `steps.js` (guards' posts, the counter, bags on the vault level, 3 lines), `squad.js` (unstuck move stays inside, 1 line) | The crew's fighting and decision logic itself |
| 3.3 | `web/src/game/ragdoll.js` (the stairs fix) | Other ragdoll files (unchanged) |
| 3.4 | New test `web/test/bank_interiors.mjs` | Changes to other tests |

## 4.0 Assumptions

| # | Assumption |
| --- | --- |
| 4.1 | The banks are those the crime system already chooses (big shop-fronted buildings; two on the test map). Each gets the biggest layout that fits behind its street door, or the central layout if its name says "central", "reserve" or "national" |
| 4.2 | A job of "The Four" picks the layout by its size: Corbel Savings the branch, Halvard & Crane the mid-size bank, the Central Bank the central layout |
| 4.3 | The building outside keeps its look; the bank is drawn inside it. The vault level lies 3.6 m below the street, under the building |
| 4.4 | Finishes (floor, walls, wood, trim) are one of three schemes (marble, slate, terrazzo), chosen from the bank's name |
| 4.5 | Bank staff and customers are figures that react; they cannot be shot (they are not on the game's list of people bullets hit) `(Needs Discussion)` |

## 5.0 Constraints

| # | Constraint | How it was kept |
| --- | --- | --- |
| 5.1 | Nothing may lower the frame rate outside banks | Far from a bank: nothing open, no mesh, no collider, the floor query not asked; the bank list is checked twice a second (measured 0 ms) |
| 5.2 | No graphics card here | Draw calls, triangles and script time measured instead of frame rate |
| 5.3 | Other sessions edit the crew heist code | Hooks kept to a few commented lines |
| 5.4 | Original content only | Invented layouts and finishes; no real bank names or brands added |

## 6.0 What changed

### 6.1 Ragdolls on stairs (cause and fix)

| # | Cause found | Fix |
| --- | --- | --- |
| 6.1.1 | Stretch: at the end of each frame only two rounds of "keep bones at length" ran after a point was lifted onto a step edge (up to 17 % stretch for a frame in a wider test of 40 body sizes) | Six rounds (eight after a lift) of bones-and-floor, plus two joint-limit passes; these move the points without giving them speed |
| 6.1.2 | Never resting: those end-of-frame corrections were being fed back as speed, so a body lying across steps was kicked about at several metres a second | Corrections no longer add speed |
| 6.1.3 | Never resting: the ground was asked only at each body ball's centre, so a hip or ankle crossing a step edge by a millimetre jumped a whole step up and down | Step edges count as rounded corners for each body ball |
| 6.1.4 | Never resting: a step's riser was treated as a wall for slow, slack limbs too, which bounced a hand or foot back and forth | Only for fast-tumbling points once the muscles have let go |
| 6.1.5 | Never resting: small leftover kicks on uneven ground | A body lying slack (muscles gone, hips down, trunk slow) is damped and sleeps after 1.5 s; a trunk still for 1 s also counts |

### 6.2 The three bank layouts

| Room (in walking order) | Branch (15 x 14.4 m) | Mid-size (18 x 16.4 m) | Central (24 x 19.4 m) |
| --- | --- | --- | --- |
| Street door | Glass double doors | Same | Same |
| Lobby | Queue ropes, writing desks, bench, plants, rug, ceiling lights, cameras | Same, deeper | Same, much larger |
| Teller counter | 3 stations, bandit glass, staff gate | 4 stations | 6 stations |
| Loans office, manager's office | Desk, chairs, cabinet; manager's desk with the keycard | Same | Same |
| Staff corridor | Lockers | Same | Same |
| Security room | Desk with 6 camera monitors, rack | Same | Same |
| Stairs down | 21 steps, rail round the opening | Same | Same |
| Lower hall | Guard desk, vault door frame | Same | Same |
| Vault | Round steel vault door (opens slowly on its hinge), deposit-box walls, 2 cash cages | 3 cash cages | 4 cash cages and 6 stacks of gold |

### 6.3 What happens in a bank

| # | Feature | Detail |
| --- | --- | --- |
| 6.3.1 | Streaming | Opens when the player comes within 65 m of the street door, built in 16 to 35 ms in one go; removed beyond 95 m (kept while a job uses it) |
| 6.3.2 | Drawing | 11 draw calls per bank (one mesh for the fixed parts, one for glass, one per door leaf, the vault door, the keycard); 6,700 / 9,700 / 12,000 triangles |
| 6.3.3 | Colliders | Every wall, the counter and glass, desks, cages; the building's outer walls kept where the bank's rooms do not replace them |
| 6.3.4 | Floors | Lobby floor, a ramp for the stairs, the vault level under it; the floor query is only asked while a bank is open |
| 6.3.5 | Doors | Open when someone walks up and close behind; staff doors locked to the public until the manager's keycard is taken, unlocked during a crew job; the vault door opens only when the vault is opened |
| 6.3.6 | Routes for the AI | Rooms joined by doorways and the stairs; the crew, the police and the staff ask for the next point on the way (crew4 `walk` uses it) |
| 6.3.7 | Staff and customers | Tellers, a guard, the manager and 4 to 7 customers; a gun drawn inside or a shot within 25 m: hands up then cower, run out of the street door, or hide behind furniture; staff hide behind the counter; calm again after 45 s |
| 6.3.8 | Camera | Indoors the camera stays under the ceiling and inside the walls |
| 6.3.9 | The player alone | E at the manager's desk takes the keycard; E at the monitors switches the cameras off; with the keycard, E at the vault door starts a 20 s time lock (the alarm goes); E at each cash cage or gold stack drops the money |
| 6.3.10 | Crew jobs | The job's places move inside: the room to hold (lobby), the vault work (lower hall at the round door), guard posts (lobby and behind the gate), the counter for the tellers held, cover points (ropes, counter, desks); the job's own pavement vault-door prop is replaced by the real vault door |

## 7.0 How to play it

| Step | What to do |
| --- | --- |
| 7.1 | Go to a bank on the map (gold "Bank" marker). Walk to the street door: it opens |
| 7.2 | Inside: the lobby, the counter, the offices. Draw a gun and the customers react |
| 7.3 | Take the keycard from the manager's desk (E), go through the staff gate, the corridor, down the stairs |
| 7.4 | Optional: switch off the cameras in the security room (E) |
| 7.5 | At the round vault door: E starts the time lock (20 s, the police are called). Then E at each cage for the cash |
| 7.6 | With "The Four": the bank jobs now play inside the bank (see 9.1 for what does not yet work) |

## 8.0 Pictures

Saved in `web/test/shots/r10-banks/` (1280 x 720 JPEG, made by `bank_interiors.mjs`; lite build, software rendering, so the lighting is plainer than on a real graphics card, and the game's on-screen display is visible).

| # | Picture | What it shows |
| --- | --- | --- |
| 8.1 | `central-lobby.jpg` | The central bank's lobby: the counter with the tellers behind the glass, the queue ropes, a writing desk, a customer and the guard |
| 8.2 | `central-street-door.jpg`, `branch-street-door.jpg` | The street doors from inside |
| 8.3 | `branch-lobby.jpg` | The branch lobby |
| 8.4 | `central-tellers.jpg` | Behind the counter |
| 8.5 | `central-security.jpg` | The security room's camera monitors |
| 8.6 | `central-stairs.jpg` | The stairs down to the vault level |
| 8.7 | `central-vault-door-shut.jpg`, `central-vault.jpg`, `branch-vault.jpg` | The lower hall, the vault wall and its round door (shut, and open) |
| 8.8 | `people-hands-up.jpg` | Staff and customers reacting to a gun |

## 9.0 Tests

| # | Test | Build | Exit | Result |
| --- | --- | --- | --- | --- |
| 9.1 | `bank_interiors.mjs` (new), all checks | lite | 1 | Pass: layouts (3 of 3), doors, routes street to vault and back with no wall crossed, people, cost far away (nothing open, 0 meshes, 0 colliders, floor query asked 0 times; near: 0.1 ms at the 95th percentile). Fail: quiet job (the hacker reaches the vault door in 315 frames and the vault opens in some runs; bagging or the breach stalls in others) and loud job (the guards inside are not cleared). See 10.1, 10.2 |
| 9.2 | `ragdoll_real.mjs`, all studio and game cases | full | **0** | Every case passes. Stairs: stretch 1.1 %, at rest 5.8 s; ten bodies: 0.13 ms each (median) |
| 9.3 | `ragdoll_phys.test.mjs` | node | 0 | |
| 9.4 | `reload.mjs` | lite | 0 | |
| 9.5 | `heists.mjs` | lite | 1 | 7 of 8: "quiet" fails on a missing news item on the phone after the job; the unchanged build passes 8 of 8 in one run, so this may be caused by this work (the Halcyon job's bank is now a walk-in bank) or be timing; not resolved `(Needs Discussion)` |
| 9.6 | `crew4.mjs` | lite | 1 | 8 of 11 (known random range 8 to 9). Fails: escape and orders (the known random ones) and quiet (Corbel Savings is now inside the bank: the breach turned into a fight that was not finished, the same as 10.1) |
| 9.7 | `crimes.mjs` (NH_SMALL=1 NH_NOSHOTS=1) | lite | 0 | |
| 9.8 | `explosives.mjs` | lite | 0 | |
| 9.9 | `floorgame.mjs` (the interiors' floors) | lite | 0 | |
| 9.10 | Full build boots (ragdoll_real uses it) | full | 0 | |

## 10.0 Open questions

| # | Item |
| --- | --- |
| 10.1 | Loud bank job inside `(Needs Discussion)`: the crew fights from cover outside and does not go in to clear the guards; the crew's fighting logic was built for the pavement. Options: guards start in the lobby near the door where they are seen; or the crew gets a "clear the room" behaviour; or the loud breach keeps the guards outside as before and only the vault work moves inside |
| 10.2 | Quiet job bagging `(Needs Discussion)`: one crew member sometimes ends up beside the building (outside the bank's side wall) and does not find the way round to the door; the unstuck move now keeps the crew inside, but the cause is not fully fixed |
| 10.3 | Staff and customers cannot be shot or knocked down `(Needs Discussion)` |
| 10.4 | The building's facade is not cut at the door: from outside, an open door shows the painted wall behind it until you step in `(Needs Discussion)` |
| 10.5 | On the test map the Halvard & Crane job's own rule finds no bank, so the test points that job at a known bank; in the game it then plays outside as before `(Needs Discussion)` |
| 10.6 | A living person shoved down stairs writhes for 3 to 4 s before resting (by design of the ragdoll's behaviour layer); the body is still within 1.5 s after it goes slack. If "a few seconds" means from the fall, the writhing could be shortened on stairs `(Needs Discussion)` |
