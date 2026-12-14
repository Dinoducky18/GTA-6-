# Round 30 — Shopping with your own hands (branch `sbs-r30-shopping`)

Owner's ask: *"I don't want to be able to buy stuff outside the store. I should be opening the door (animation), getting whatever I want (animation), going to the cashier (animation), and opening the snack or drink or whatever (animation). That much attention to detail."*

## 1.0 Summary

| # | What changed | Result |
| --- | --- | --- |
| 1.1 | Buying from outside a shop | **Removed.** The rings at shop doors (stores, clothes shops, barbers, tattoo parlours) now only say "walk in". The old store menu and the old `buy()` refuse unless the till calls them. |
| 1.2 | The door | The player walks up, puts the right hand on the handle, pushes (from outside) or pulls (from inside); the door swings on its hinge and closes behind. Big stores keep their automatic sliding doors. |
| 1.3 | Shelves and fridges | Look at a shelf: the goods appear on it at low, middle and top height. Take one: a crouch (low shelf), a reach (middle) or a stretch on tiptoe (top shelf); it goes into the hand. Fridges: the left hand pulls the glass door open on its hinge, the right hand takes a drink, the door shuts again. |
| 1.4 | Basket | A red basket from the stack by the door (bend, grab). Without it you can carry two things (one per hand); with it up to twelve (eight in Mini), visible inside the basket. |
| 1.5 | The till | A customer ahead of you may be served first (you wait your turn). Each thing goes onto the counter by hand, the keeper scans each one (a beep), you pay by card at the reader (from $10) or in cash to the keeper's hand, take the receipt, and the keeper hands over the bag. |
| 1.6 | Restaurants | Order at the counter, pay, wait while the food is made, take the tray. |
| 1.7 | Vending machines | Coin into the slot, press the button, the thing drops to the tray, bend down and take it. |
| 1.8 | Shoplifting | Walking out with something not paid for: the door alarm sounds, the clerk shouts, a wanted level and "Shoplifting" (new crime, 1 star, $150 fine) on the criminal record. |
| 1.9 | Eating and drinking | Bought food goes into your bag. **H** (or **RB** on a pad) takes it out: a packet is torn, a can's tab cracked, a bottle cap twisted off, a wrapper peeled; then bite by bite (hand to mouth, the mouth moves) or sip by sip (the drink tilts). The empty thing goes into a street bin if one is within 3 m, otherwise onto the ground (litter stays 5 minutes; 90 s in Mini). |
| 1.10 | Body hook | `game.player.consume(item)` gives health and reports `{ name, type, calories, heal, fraction }` to listeners; the finished item is also passed once to `game.body.eat()` (the body session's calories and fat). |
| 1.11 | Camera | Smooth close-ups (over the shoulder at shelves, the fridge and the till; three-quarter front view when eating). Hold **Space** / **A** (or keep **E** held) to run any of it about three times faster. **X** (hold **B**) leaves a shelf or counter, puts things back, or stops eating. |
| 1.12 | Mini edition | Same rules. Mini used to sell from the door ring because it has no walk-in buildings; now it opens **only the one shop** at whose door the player stands on foot (driving past opens nothing). Lighter: no queue customer, four goods per shelf, fewer litter pieces. |

## 2.0 Purpose, Scope, Assumptions, Constraints

| # | Item | Detail |
| --- | --- | --- |
| 2.1 | Purpose | Make buying a physical, animated act inside the shop, and make eating and drinking animated too, as the owner asked. |
| 2.2 | In scope | Doors of shops, shelves, fridges and freezers, baskets, the till, restaurant counters, vending machines, shoplifting, the bag (inventory), eating and drinking, litter, close-up camera, speed-up, the Uber Eats delivery hand-over, Mini. |
| 2.3 | Out of scope | Store interiors and branded products (session `sbs-r30-details`), the body (session `sbs-r30-body`), the HUD (`sbs-r30-ui`), children (`sbs-r29-children`). Their files were touched only where a hook was needed (listed in 6.0). |
| 2.4 | Assumption | The owner's rule covers goods (food, drink, items, clothes). Services paid on the spot (a doctor, a hotel room, a cinema ticket, a club's door fee, a body shop's paint job) stay as they are. (Needs Discussion) |
| 2.5 | Assumption | Products: the catalogues already in the game (data/chains.js) are used; each item is given a shape, an opening style and calories in `game/shop/goods.js`. The branded chips and sodas of `sbs-r30-details` are not on main yet; `registerGoods(fn)` lets that session supply its own products per store and shelf without touching this code. (Needs Discussion: confirm with that session once it lands) |
| 2.6 | Constraint | No new npm packages; no `unsafe-eval`; the security policy is untouched. Original content only. |
| 2.7 | Constraint | No graphics card here: all checks ran with software drawing. Real-hardware feel of the camera and timings is untested. (Needs Discussion: a play session on a real laptop) |
| 2.8 | Constraint | Mini must not get slower: nothing new runs away from shops; one shop building opens only while standing at its door on foot. |

## 3.0 Every purchase path in the game (audit)

| # | Where you buy | Before | Now | Status |
| --- | --- | --- | --- | --- |
| 3.1 | Real stores (Walmart, Target, Publix, 7-Eleven, CVS ...): ring at the door | E opened the whole catalogue on the pavement | Says "walk in"; nothing sold | **Removed** |
| 3.2 | Store catalogue menu (`stores.open`) | Bought anything with one click | Refuses outside the shop; inside it is a read-only list | **Removed as a buying path** |
| 3.3 | `stores.buy()` / `buyItem()` (code path) | Bought instantly | Only the till may call it (`{ till: true }`); food goes into the bag | **Till only** |
| 3.4 | Shop till (convenience, pharmacy, grocery, electronics, big box) | Menu at the counter | Physical flow: shelf/fridge → basket → till → scan → pay → receipt → bag | **Animated** |
| 3.5 | Petrol station shop counter | Menu | Same as 3.4 (hot dog and coffee are made by the keeper) | **Animated** |
| 3.6 | Restaurant and diner counters, fast food chains | Menu, instant health | Order → pay → wait → take the tray; food into the bag | **Animated** |
| 3.7 | Fridges and freezers in shops | Menu | Open the glass door, take a drink, door closes | **Animated** |
| 3.8 | Vending machines | Menu | Coin, button, drop, bend down, take | **Animated** |
| 3.9 | Clothes shops, barbers, tattoo parlours: ring at the door | E opened the shop screen on the pavement | Says "walk in"; the rails, counter, mirror and chairs inside open the screen | **Removed outside**; inside unchanged (Needs Discussion: carrying clothes to a till) |
| 3.10 | Gun shop (Harbor Arms) | Already walk-in since round 23 | Unchanged: racks, cases and counter inside open the shop | Unchanged (Needs Discussion: a hand-over animation) |
| 3.11 | Body shop's gun bench (on foot, at the garage marker) | Menu at the garage | Unchanged | (Needs Discussion: it sells gun parts at a garage door) |
| 3.12 | Phone: Uber Eats | Paid, a courier drives over, health on hand-over | Still a delivery with a wait and a courier; the bag is now handed over into your bag and eaten with the animation | **Kept as an explicit delivery** |
| 3.13 | Phone: heist gear (`heists/steps.js`) | Paid from the phone for a heist | Unchanged | (Needs Discussion: mission equipment bought by phone) |
| 3.14 | Bars and clubs: "order at the bar" (`venues.js`) | Menu at the bar, drink on the spot | Unchanged (it is inside the venue) | (Needs Discussion: animate the bartender) |
| 3.15 | Car dealer, property, garage paint and kits, hospital, hotel, cinema, gym, arcade, cabs | Menus/fees | Unchanged: services or large purchases, not goods | Out of scope (see 2.4) |
| 3.16 | Petrol | There is no fuel purchase in the game; the petrol can is sold in shops (now at the till) | — | n/a |
| 3.17 | Mini edition stores | Sold from the door ring (no interiors in Mini) | The one shop at the player's door opens as a room | **Removed outside** |
| 3.18 | Home fridge | Free food at home (not a purchase) | Unchanged | (Needs Discussion: animate it too) |
| 3.19 | Car doors | Already animated (getting in, out, stealing: `carseq.js`) | Unchanged | Already present |

## 4.0 Business Rules

| # | Rule |
| --- | --- |
| 4.1 | Nothing can be bought unless the player is inside the shop and pays at its till, its counter or its vending machine. |
| 4.2 | Hands hold two things; a basket holds 12 (Mini 8). A full basket must be paid for before more is taken. |
| 4.3 | Things taken in one shop are paid for in that shop. Carrying them out of the door unpaid is shoplifting: alarm, wanted level (at least 1 star), "Shoplifting" on the record; the things are kept (stolen). |
| 4.4 | An order at a counter that has not been handed over is cancelled (not stolen) if the player leaves. |
| 4.5 | Card for totals of $10 and up, cash below. Not enough money: the card is declined (or the cash is short) and the keeper puts the things aside. |
| 4.6 | Tools, clothes, phones and car services bought at the till work as before (into the hands, the wardrobe, the phone, the car). Food and drink go into the bag (12 things; Mini 8). |
| 4.7 | Eating: health comes per bite (each bite a fair share). A part-eaten thing goes back into the bag opened. |
| 4.8 | Litter: an empty thing goes into a street bin within 3 m, otherwise on the ground for 5 minutes (Mini 90 s); at most 16 pieces (Mini 4). |
| 4.9 | While the hands are busy with shopping, the gun stays away (no aiming or firing). |
| 4.10 | The hurricane "sold out" rule and the reputation discount still apply at the till. |

## 5.0 Error Handling

| # | Situation | What happens |
| --- | --- | --- |
| 5.1 | E at a shop's door ring | Message: walk in; nothing sold. If the shop has no building yet: "opening up, a moment"; if none suits: "closed for a refit" (Needs Discussion: such a shop cannot be used at all). |
| 5.2 | Hands full, no basket | Message: take a basket by the door, or pay. |
| 5.3 | Bag full | The thing stays on the counter; money refunded for it. |
| 5.4 | Not enough money (till or vending) | Declined beep and message; nothing paid; things put aside. |
| 5.5 | Leaving with things from another shop at a till | Message: take them back there (or X to drop). |
| 5.6 | Getting into a car mid-action | The action stops; a carried bag is put away. |
| 5.7 | Moving or X while eating | Eating stops; the thing goes back in the bag, opened. |
| 5.8 | A crime prompt (e.g. "empty the till") during shopping | Held back until the shopping action is over, so E never robs the till by mistake. |

## 6.0 What was changed, file by file

| # | File | Change |
| --- | --- | --- |
| 6.1 | `web/src/game/shop/shopping.js` (new) | The whole flow: actions engine, doors, shelves, fridges, basket, till, restaurant, vending, shoplifting, eating, litter, camera, the chooser at the bottom of the screen. |
| 6.2 | `web/src/game/shop/goods.js` (new) | Each catalogue item as a thing to hold: shape, how it opens, calories, where it is kept. `registerGoods()` for the products session. |
| 6.3 | `web/src/game/shop/meshes.js` (new) | Small shared meshes: packets, cans, bottles, cups, bars, wraps, boxes, meals, basket, bag, receipt, card, coins, fridge door, tray. |
| 6.4 | `web/src/game/shop/inventory.js` (new) | The bag (saved per character), `player.consume()`, the `sbs:consume` event, the body hook. |
| 6.5 | `web/src/game/stores.js` | Door ring says "walk in"; menu refuses outside; `buyItem` till-only, food into the bag. |
| 6.6 | `web/src/game/style.js` | Door ring says "walk in". |
| 6.7 | `web/src/world/interiors/interiors.js` | Door gate hook (hand on the handle); Mini opens just the shop at the door. |
| 6.8 | `web/src/world/interiors/interact.js`, `web/src/crime/crimes.js` | Stand back while shopping has the player (no stray E). |
| 6.9 | `web/src/game/player.js`, `weapons.js`, `people.js` | Stand still during an action; no gun while the hands are busy. |
| 6.10 | `web/src/game/game.js` | Install; the close-up camera after the room's camera. |
| 6.11 | `web/src/crime/law.js` | New crime "Shoplifting". |
| 6.12 | `web/src/game/phone/rides.js` | Uber Eats hands the bag into your bag. |
| 6.13 | `web/src/game/disasters/hurricane_prep.js`, `web/src/game/events/index.js` | Their wrappers of `buyItem` pass the till's options on. |
| 6.14 | Tests | New `web/test/r30shopping.mjs`; `stores.mjs` and `hurricane.mjs` updated to the till. |

## 7.0 Tests

| # | Test | Edition | Result |
| --- | --- | --- | --- |
| 7.1 | `r30shopping.mjs`: outside refused, door, basket, shelf, fridge, till, leave, eat, shoplift, restaurant, cost | lite | All 18 checks held; shopping costs 0.029 ms a frame away from shops (worst 0.10 ms) |
| 7.2 | `r30shopping.mjs` | Mini | All 18 checks held (same flow; no queue customer in Mini); shopping costs 0.018 ms a frame away from shops |
| 7.3 | `stores.mjs` (updated) | lite | All checks passed (18) |
| 7.4 | `boot.mjs` | lite | Passed (title screen in 22 s) |
| 7.5 | `firstdrive.mjs` | lite | Passed (0 new shader programs; shopping not among the slow parts) |
| 7.6 | `r25crash.mjs` | lite | Ran (a timing probe, no pass/fail): first crash 3.6 ms |
| 7.7 | `reload.mjs` | lite | Passed, after adding the missing `SPECS` import in game.js (main fails it with "SPECS is not defined"; the same one-line fix as `sbs-r30-body`) |
| 7.8 | `mini.mjs` | Mini | 8 checks fail, the same 8 as on unchanged main (round-15 expectations about Mini's settings, missions and systems); nothing new (Needs Discussion: for the Mini session) |

How to run: `NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 1200 node web/test/r30shopping.mjs web/test/shots/r30shopping`

## 8.0 Picture sequences (`web/test/shots/r30shopping/`)

| # | Sequence | Files |
| --- | --- | --- |
| 8.1 | Door: hand to handle, push, through | `r30shopping_door_1_reach`, `_door_2_push`, `_door_3_through` |
| 8.2 | Shelf: look, reach, taken into the basket | `_shelf_1_look`, `_shelf_2_reach`, `_shelf_3_taken` |
| 8.3 | Fridge: hand on the handle, door open, reach | `_fridge_1_handle`, `_fridge_2_open`, `_fridge_3_reach` |
| 8.4 | Till: at the counter, scan, pay, bag handed over | `_till_1_counter`, `_till_2_scan`, `_till_3_pay`, `_till_4_bag` |
| 8.5 | Eating: the bag, out, opened, a bite, done | `_eat_0_bag` ... `_eat_4_done` |
| 8.6 | Restaurant: order, wait, tray | `_rest_1_order`, `_rest_2_wait`, `_rest_3_tray` |
| 8.7 | Shoplifting | `_theft` |
| 8.8 | Mini edition (same flow) | `mini/` |

## 9.0 Open Questions

| # | Question |
| --- | --- |
| 9.1 | Clothes: should clothes also be carried to a till (today the in-store screen tries on and pays)? (Needs Discussion) |
| 9.2 | Gun shop, body-shop gun bench, heist gear by phone, bar orders: animate or move them in line with this rule? (Needs Discussion) |
| 9.3 | A shop whose building could not be found ("closed for a refit") cannot be used at all now; acceptable? (Needs Discussion) |
| 9.4 | Queue: today one customer may stand ahead at the till (50 % of visits, not in Mini). More, or real customers walking the aisles? (Needs Discussion) |
| 9.5 | Shoplifting: should the clerk chase, or the police only be called (today: called at once)? (Needs Discussion) |
| 9.6 | Product shapes and brands from `sbs-r30-details`: wire them through `registerGoods()` once it is on main. (Needs Discussion) |
| 9.7 | Calories counted by the body only when a thing is finished; part-eaten things count when finished later. (Needs Discussion with `sbs-r30-body`) |
| 9.8 | Keys: **H** / **RB** for the bag; Settings does not list it yet (the `sbs-r30-ui` session owns the controls screen). (Needs Discussion) |
