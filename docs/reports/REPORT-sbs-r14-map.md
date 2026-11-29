# SBS - Sandbox Simulator — Round 14: Map Icons and Full-Screen Map with Waypoints

Branch: `sbs-r14-map` · Build tested: `web/dist/SBS-SandboxSimulator-lite.html`

---

## 1.0 Purpose

| # | Item | Detail |
|---|------|--------|
| 1.1 | Goal | Let the player open a large map at any time, see where the important places are, and set a destination (a "waypoint") that the game then guides them to. |
| 1.2 | Why | The game has well over a thousand places to visit. Without a clear map and icons, players cannot find shops, banks, homes or activities. |

## 2.0 Scope

| # | In scope | Notes |
|---|----------|-------|
| 2.1 | Full-screen map on the **M** key (gamepad: **Back** button tap) | M was already the "map" key. It used to open the pause menu with a small map beside it. Now it opens the map alone, filling the screen. No other key had to move. |
| 2.2 | Moving and zooming the map | Mouse drag / arrow keys / left stick move it; mouse wheel / + and − / LT and RT zoom. |
| 2.3 | Player position and facing | A white arrow shows where the player is and which way they face. |
| 2.4 | Icons by category | Shops (stores, gun shops, body shops, garages, barbers, clothes, tattoos), banks and heists, safehouses and property, activities and missions, crew call points, hospitals and police. |
| 2.5 | Same icons on the minimap | The small round map in the corner now shows the same picture inside each dot. |
| 2.6 | Legend with switches | A new first row of "group" switches (one per category above) hides or shows a whole group, on both maps. The older per-kind switches stay below it. |
| 2.7 | Waypoint and route | Click (or press A) to set; click the waypoint again to clear. The route is drawn on the map, the minimap and the road (that part already existed). |
| 2.8 | Distance | A line at the top of the map shows the distance by road and in a straight line. |
| 2.9 | Pausing | The game is paused while the map is open. |

| # | Out of scope | Reason |
|---|--------------|--------|
| 2.10 | New map artwork or new places to visit | Not asked for; the existing map picture and place data are reused. |
| 2.11 | Changing the pause menu | Esc still opens the full pause menu with its smaller map, unchanged. |

## 3.0 Assumptions

| # | Assumption |
|---|------------|
| 3.1 | "Crew call points" means the existing **Crew heists** places ("call your crew in"), plus the player's other characters. (Needs Discussion) |
| 3.2 | "Safehouses" means the player's home and owned property; the game has no separate safehouse type on the map. (Needs Discussion) |
| 3.3 | Robbery targets (stores and fences that can be robbed) count as "Banks and heists". |
| 3.4 | Any place type not named in the group list counts as an "Activity" (true for nearly all the types the game adds). |

## 4.0 Constraints

| # | Constraint | How it was met |
|---|------------|----------------|
| 4.1 | Time box of about 4 hours | Most of the map system already existed (big map, waypoints, routes, per-kind legend), so the work extended it rather than rebuilding it. |
| 4.2 | Must not slow the game when the map is closed | The big map is drawn only when something changes while it is open. The test counted **0** big-map redraws over 40 game frames while it was closed. |
| 4.3 | No new memory use on each frame | The new hospital and police list is built once. The filters use simple lookups. The minimap icons are drawn without creating new objects. |
| 4.4 | Original content only, matching the existing look | The icons are simple shapes drawn in code, in the existing map colours and button style. |

## 5.0 What changed

| # | File | Change (plain language) |
|---|------|-------------------------|
| 5.1 | `web/src/ui/maps.js` | Added the category **groups** and their switches. The switches also filter the minimap. The minimap now draws an upright **icon** inside each place's dot. Added the **distance line**. |
| 5.2 | `web/src/game/game.js` | M now opens the map alone, full screen (`pause(true)`). Added a "Pause menu" button that switches to the normal menu. M, Esc or Close return to the game. |
| 5.3 | `web/src/game/mapplaces.js` (new) | Puts the **6 hospitals** and **8 police stations** on the maps. The game already knew where they were but never showed them. |
| 5.4 | `web/src/index.html`, `web/src/style.css` | Header bar for the full-screen map (title, distance, two buttons), a help line, and the layout that makes the map fill the screen. |
| 5.5 | `web/test/map.mjs` (new) | Automatic test for the whole feature (37 checks). |
| 5.6 | Screenshots | `map.mjs --shots <folder>` saves two pictures: the full-screen map with a waypoint, and the minimap with icons and the route. They are not committed, because the project's ignore rules exclude `web/test/shots`. |

### 5.7 Controls on the full-screen map

| Action | Keyboard / mouse | Gamepad |
|--------|------------------|---------|
| Open / close | M (close also: Esc, "Close map" button) | Back (tap); close also: B |
| Move | Drag, arrow keys | Left stick (moves a pointer; the map scrolls at the edge) |
| Zoom | Wheel, + / − | RT / LT |
| Set / clear waypoint | Click (click the waypoint to clear) | A |
| Go to pause menu | "Pause menu" button | — |

## 6.0 Tests

| # | Test | Command | Exit code | Result |
|---|------|---------|-----------|--------|
| 6.1 | Build | `node web/build.mjs --lite` | 0 | Built the 17.9 MB single-file game. |
| 6.2 | New map test (first run) | `NH_HTML=… node web/test/map.mjs` | 1 | 36 of 37 passed. The one failure was in the test itself: it clicked on top of a place, so the waypoint correctly snapped to that place. Fixed the test to click an empty road. |
| 6.3 | New map test (final) | same | **0** | All 37 checks passed, with no page or console errors. |
| 6.4 | Reload test (existing) | `NH_HTML=… node web/test/reload.mjs` | **0** | Passed: the saved game reloaded correctly over 2 rounds. |
| 6.5 | Stores test (existing) | `NH_HTML=… node web/test/stores.mjs` | **0** | All checks passed: 59 stores still on the maps with their names; store menus, buying and clothes aisles still work; no page errors. |

### 6.6 What the map test checks (final run)

| # | Check | Result |
|---|-------|--------|
| 6.6.1 | M opens the map full screen, the menu is hidden, the map fills the window and has the keyboard focus | Pass |
| 6.6.2 | Game time stands still while the map is open | Pass |
| 6.6.3 | Places per group: Shops 222, Banks and heists 19, Safehouses and property 63, Activities 1,331, Crew 3, Hospitals and police 14, each with a switch | Pass |
| 6.6.4 | Gun shops, body shops, barbers, clothes shops, tattoo parlours, hospitals and police stations all appear | Pass |
| 6.6.5 | The "Shops" switch hides every shop and shows them again | Pass |
| 6.6.6 | Wheel zoom works; a drag moves the map without setting a waypoint | Pass |
| 6.6.7 | A click sets a waypoint, the road route is found (1.2 km) and the distance line shows it | Pass |
| 6.6.8 | M closes the map; 0 big-map redraws while closed; the route shows on the minimap | Pass |
| 6.6.9 | A click on the waypoint clears it; the "Pause menu" button works; Esc closes | Pass |
| 6.6.10 | No page or console errors | Pass |

## 7.0 Open Questions

| # | Question | Status |
|---|----------|--------|
| 7.1 | Are crew call points correctly defined as "Crew heists" plus the other playable characters (see 3.1)? | (Needs Discussion) |
| 7.2 | Should a dedicated "Safehouse" place type be added, separate from homes and property (see 3.2)? | (Needs Discussion) |
| 7.3 | Zoomed all the way out, the map is crowded (more than 1,600 places). Should some groups be switched off by default, for example activities? | (Needs Discussion) |
| 7.4 | Should the group switches be remembered between sessions? They currently reset when the game is reloaded. | (Needs Discussion) |
| 7.5 | The phone's "pick a destination" screen still opens the older pause-menu map. Should it use the full-screen map too? | (Needs Discussion) |
| 7.6 | The test cannot measure frame time precisely on this machine because it has no graphics card. A check on a normal PC is recommended. | (Needs Discussion) |
