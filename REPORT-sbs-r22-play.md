# Report: round 22f, "gameplay" (branch `sbs-r22-play`)

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | What was asked | A story in each of the four new cities, money and standing carried between cities, flying as a place, a set of collectables per city, one or two activities per city, and more casino depth in Las Vegas. |
| 1.2 | What there is now | Twenty new story missions (five per city), a wallet and a traveller record, departure and arrival scenes with a loading card for each destination, 160 new collectables ("sights", 40 per city) with an album, eleven new city activities, and three new casino games plus a high-roller room. |
| 1.3 | Miami | Unchanged. Its campaign is not offered in any other city, its saved games keep their keys and their contents, and no file of its story was edited. |
| 1.4 | Shared files changed | One: `web/src/game/game.js`, two lines (section 9.2). Everything else is in new folders. |
| 1.5 | Tests | TESTS_SUMMARY |
| 1.6 | To decide | Section 12 lists the open questions, each flagged (Needs Discussion). |

## 2.0 Purpose

| # | Purpose |
|---|---------|
| 2.1 | Give each new city something to play for: a short story of its own, told with its own four characters in its own places. |
| 2.2 | Make the five cities one game: money can be carried from one to another, and one record remembers where the player has been. |
| 2.3 | Make a flight feel like going somewhere, not like a page reloading. |
| 2.4 | Give each city its own things to find and its own things to do, built from what that city already has. |

## 3.0 Scope

### 3.1 In scope and done

| # | Goal (as given) | What was built | Where |
|---|-----------------|----------------|-------|
| 3.1.1 | A story in each new city: five missions, a beginning, a turn and an end | Four stories of five missions each (sections 7.1 to 7.4). Each mission is played with the character it is written for; the fifth needs all four. Every mission has a failure and a retry from its last checkpoint, saved progress, a phone contact who gives it, and its place in the pause menu's mission list. Each story has two endings, by a choice in its last mission. | `web/src/game/story/city/` |
| 3.1.2 | Money and standing between cities | The wallet (section 6.2) and the traveller record (6.3), shown on the title screen and in the phone's Flights app. | `web/src/game/travel/` |
| 3.1.3 | Flying as a place | Walk or drive to a flight point, the flight desk, a departure scene, the loading card with the destination's skyline and a line about it, an arrival scene, and the character standing at the destination's flight point. Both scenes can be skipped and neither is longer than 7 seconds. | `web/src/game/travel/` |
| 3.1.4 | Collectables | "Sights": 40 cards per city at landmarks, rooftops, bridges, viewpoints, the waterfront, flight points and the hearts of districts, all found by rule. An album on the phone with a picture and a line for each; counted on the map screen; $150 each and $10,000 for the full set. | `web/src/game/citygames/sights.js` |
| 3.1.5 | City activities | Eleven (section 8). | `web/src/game/citygames/<city>/` |
| 3.1.6 | More casino depth in Las Vegas | Craps, a sports book, a poker tournament and a high-roller room that opens with winnings; the casino test is extended. | `web/src/game/citygames/lasvegas/` |

### 3.2 Out of scope

| # | Item | Flag |
|---|------|------|
| 3.2.1 | Spoken voices recorded for the new story characters: they speak with the game's own voice system, as every other character does. | - |
| 3.2.2 | The Light and Mini files in `play/` were not rebuilt: neither edition leaves Miami, and nothing of this round runs in them. | (Needs Discussion) |
| 3.2.3 | The desktop app was not run on this machine. The flight uses the same reload as round 21, which was built for it. | (Needs Discussion) |

## 4.0 Assumptions

| # | Assumption |
|---|------------|
| 4.1 | A city's story may use the same kinds of objective as Miami's missions (drive, follow, photograph, crack, hack, defend, chase, switch character), so that it is played, failed, retried and saved by the code that is already tested. Two small kinds were added: a drive against the clock, and a round at a casino table. |
| 4.2 | A story's characters may wear the faces of the game's existing hundred street people, as Miami's story characters do, so nothing new has to be drawn or loaded. |
| 4.3 | "The first character of the destination city" is the character in the first position of that city's four (in Miami: Mara). The money is paid to that character even when another one is being played on arrival. |
| 4.4 | A flight started from the title screen's city chooser, or by a test, stays a plain reload as in round 21: no scenes, no wallet, the game carried on where it was left. Only a flight the player takes in play (the flight desk, the phone's Flights app) has the scenes and moves the character to the flight point. |
| 4.5 | The game's existing postcards in the new cities (placed by Miami's general rule) stay as they are; the sights are a separate set with their own count. |
| 4.6 | The test machine draws in software. Times are for comparison only. |

## 5.0 Constraints

| # | Constraint (as given) | How it is met |
|---|-----------------------|---------------|
| 5.1 | Every test that passes on main still passes; Miami's campaign, saves and tests unchanged | Section 10.2. No file of Miami's story, map or saves was edited. |
| 5.2 | Places only by rule | Every place in the stories, the sights and the activities is a rule: a kind of district, a landmark by its id, the map's own spots, the road graph, heights. No coordinate is written in code. The freeways session can reconvert the maps: what is found is found again on the new map. |
| 5.3 | No shader reads more than 16 textures | No new shader. The sight cards use the same kind of material as the postcards; the aircraft of the flight scenes use plain colours with no texture. Result: section 10.2. |
| 5.4 | No per-frame allocations in new systems | The travel check, the sights and the activity frame reuse their objects; text on the screen is rebuilt only when it changes. |
| 5.5 | New content in new modules with small hooks | One hook: `installPlay22(game)` in `web/src/game/game.js`. |
| 5.6 | The Full file may grow by about 4 MB | SIZE_ROW |
| 5.7 | Nothing from any other game | Every name, character, place and plot was written for this round. Real place names are the map's own. |
| 5.8 | In-game money only | The wallet, the activities and the casino games read and write the game's own money and nothing else. |

## 6.0 Business rules

### 6.1 The stories

| # | Rule |
|---|------|
| 6.1.1 | A city's five missions are played in order: each opens when the one before it is done. The side jobs and the heists of the city stay open throughout. |
| 6.1.2 | Missions one to four each belong to one of the city's four characters, in the order of the cast (the driver, the strong one, the shot, the quiet hand). The fifth can be started by any of them and switches between all four. |
| 6.1.3 | A mission is given by a phone contact: ring them and they say what they have, for whom, and the way to the start is set. The phone's Story app lists the five, what is next, and replays any that is done. |
| 6.1.4 | A failed mission offers Retry: it starts again from its last checkpoint with the character who was being played there. |
| 6.1.5 | Progress is saved in that city's own saved game. At each checkpoint the game is saved; after a load the Story app offers Resume. |
| 6.1.6 | The last mission asks one question. The answer decides which of the story's two endings is told; it is kept in the saved game, shown in the pause menu's mission list and in the Story app, and written into the traveller record. |
| 6.1.7 | Miami's campaign is not in any other city's list, and a city's story is not in Miami's. |

### 6.2 The wallet

| # | Rule | Value |
|---|------|-------|
| 6.2.1 | Where it is chosen | At a flight point (E: the flight desk) or in the phone's Flights app. |
| 6.2.2 | Whose money | The character being played. |
| 6.2.3 | Most that can be carried on one flight | $25,000 |
| 6.2.4 | Fee | 4 % of what is carried, at least $20, paid on top by the same character. Nothing carried: no fee. |
| 6.2.5 | Who receives it | The first character of the destination city, when a game is next started there. |
| 6.2.6 | When the money moves | It leaves the character and is written into the traveller record ("in the air") before the departure scene, and the city's game is saved at once. It is paid out and that city's game saved when the destination's game starts. A closed tab in between loses nothing: the money waits in the record. |

### 6.3 The traveller record

| # | Rule |
|---|------|
| 6.3.1 | One record for all cities, in a key of its own (`sbs.traveller.v1`). It is not part of any city's saved game. |
| 6.3.2 | It holds: how often each city was arrived in, the number of flights, the money carried, the fees paid, the stories finished (the city and the ending's name), and any money in the air. |
| 6.3.3 | It is shown on the title screen (one line under the menu) and in the phone's Flights app (a Traveller section). |
| 6.3.4 | Each city's saved games keep the keys and the contents they had. A saved game from before this round loads unchanged; a missing or damaged record is made whole and starts from zero. |

### 6.4 Flying

| # | Rule |
|---|------|
| 6.4.1 | The Flights app books a ticket and sets the way to the nearest flight point. At the flight point E opens the desk (with the ticket, if there is one); from the app, at a flight point, the flight leaves at once. |
| 6.4.2 | No flight during a mission or with the police after the player. |
| 6.4.3 | The departure scene shows a helicopter where the flight point is a heliport and an aircraft where it is an airport. It lasts 7 seconds; the arrival scene 6. Enter, Space, E, Esc, a click or a tap skips either. |
| 6.4.4 | The loading card of the destination (its skyline as a drawing, its name, one line about it, and what is being carried) is shown from the end of the departure scene until the arrival scene begins. |
| 6.4.5 | On arrival the character stands on foot at the destination's first flight point. That city's saved game is otherwise as it was left. |

### 6.5 The sights

| # | Rule | Value |
|---|------|-------|
| 6.5.1 | How many | 40 per city |
| 6.5.2 | Where, in this order until the set is full | Each landmark of the city; the roof of the tallest building of up to six districts; the middle of up to three of the longest bridges; up to five of the highest streets (where the city has hills); the waterfront at the boat moorings; the flight points; then the heart of each district. |
| 6.5.3 | Where never | In the water, inside a building, off the map, or without a street within reach. A roof card stands on its roof (reached by the building's stairs or by helicopter), a bridge card on the deck. |
| 6.5.4 | Reward | $150 a card; $10,000 once for the full set. |
| 6.5.5 | The album | In the phone's City Guide: every card with a picture and a line about the place. The picture is the view at the moment the card was collected, kept small in a key of its own beside the saved games (`sbs.album.v1.<city>`); until then, and whenever that picture cannot be stored, a drawing. |
| 6.5.6 | Counted | Among the counters of the map screen ("Sights 12/40"); the cards within 400 m are marked on the maps. |
| 6.5.7 | Saved | Which cards are collected is in that city's saved game. |

## 7.0 The stories

STORIES

## 8.0 The activities

ACTIVITIES

## 9.0 What changed

### 9.1 New files

| # | File or folder | What it is |
|---|----------------|------------|
| 9.1.1 | `web/src/game/r22play.js` | The one place the round is put into the game from. |
| 9.1.2 | `web/src/game/story/city/index.js`, `steps.js` | The engine that puts a city's story into the missions system; the two new kinds of objective. |
| 9.1.3 | `web/src/game/story/city/newyork.js`, `atlanta.js`, `losangeles.js`, `lasvegas.js` | The four stories, as data. |
| 9.1.4 | `web/src/game/travel/index.js`, `traveller.js`, `scenes.js`, `skyline.js` | The wallet and the flight desk, the traveller record, the flight scenes, the loading card. |
| 9.1.5 | `web/src/game/citygames/index.js` | The frame for a city's activities, and the phone's City Guide. |
| 9.1.6 | `web/src/game/citygames/sights.js`, `sightlines.js` | The sights and the lines about each landmark. |
| 9.1.7 | `web/src/game/citygames/<city>/` | Each city's activities. |
| 9.1.8 | `web/test/city_story.mjs`, `travel22.mjs`, `citygames.mjs` | The new tests (section 10.1). |

### 9.2 Shared files changed

| # | File | Lines | Change | Why |
|---|------|-------|--------|-----|
| 9.2.1 | `web/src/game/game.js` | 2 | One import line, and `if (!MINI) installPlay22(this);` after the cities are installed. | The only hook the round needs. |
| 9.2.2 | `web/test/lasvegas_casino.mjs` | added checks only | New checks for craps, the sports book, the poker tournament and the high-roller room. | Asked for in the brief. |

Nothing else outside the new folders was edited. The travel module adds to the cities' own piece (`game.cities`) from outside: it replaces the Flights app's screen and listens to the flight points the cities' code already finds.

## 10.0 Test results

TESTS

## 11.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 11.1 | The traveller record cannot be stored (storage full or blocked) | Nothing is taken from the character and nothing is carried; a message says so; the flight still goes. |
| 11.2 | The page is closed between departure and arrival | The money is in the record, "in the air". It is paid the next time a game is started in the city it was sent to, however the player gets there. |
| 11.3 | The traveller record is missing or damaged | It is made whole: what can be read is kept, the rest starts from zero. Saved games are not touched. |
| 11.4 | No flight note reaches the next page (a browser that keeps no session storage for a local file) | The note is also left in the local storage with its time; if neither is there the arrival is a plain one, as in round 21, and any money still arrives. |
| 11.5 | A place a mission needs cannot be found yet (its buildings are still being built round the player) | The missions' own rule: it is asked for again every second. |
| 11.6 | A mission is failed | Retry from the last checkpoint, or give up. Nothing is paid and nothing is marked done. |
| 11.7 | A piece of this round fails to start | It is left out with a warning in the console; the game runs without it. |
| 11.8 | An activity's marker cannot be placed at once | It is tried again every two seconds; the City Guide shows the activity without a distance until then. |
| 11.9 | A sight's picture cannot be stored | The album shows the drawing for that kind of place. The card still counts. |
| 11.10 | A flight is asked for during a mission or with the police after the player | Refused, with the reason on the screen. |
| 11.11 | A casino table game is left in the middle of a hand | The hand is settled by the game's rules; the activity ends with what was won or lost. |

## 12.0 Open questions

OPEN
