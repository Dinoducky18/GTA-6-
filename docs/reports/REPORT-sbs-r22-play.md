# Report: round 22f, "gameplay" (branch `sbs-r22-play`)

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | What was asked | A story in each of the four new cities, money and standing carried between cities, flying as a place, a set of collectables per city, one or two activities per city, and more casino depth in Las Vegas. |
| 1.2 | What there is now | Twenty new story missions (five per city), a wallet and a traveller record, departure and arrival scenes with a loading card for each destination, 160 new collectables ("sights", 40 per city) with an album, twelve new city activities (three of them new casino games, and a high-roller room). |
| 1.3 | Miami | Unchanged. Its campaign is not offered in any other city, its saved games keep their keys and their contents, and no file of its story was edited. |
| 1.4 | Shared files changed | One: `web/src/game/game.js`, two lines (section 9.2). Everything else is in new folders. |
| 1.5 | Tests | Every new test passes. Every test that passed on main passes, with one that cannot run to its end on this machine, on main or here (10.2.10). |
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
| 3.1.5 | City activities | Twelve (section 8). | `web/src/game/citygames/<city>/` |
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
| 5.6 | The Full file may grow by about 4 MB | It grows by 0.29 MB (section 10.3). |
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

Each story is its city's one act in the mission list. "For" names the character a mission belongs to; the fifth mission of each story switches between all four.

### 7.1 New York: "The Night Boat"

Cars go into the Pike Park garages (forty garages, one owner, Cornelius Pike) and never come out; the ticket machines say they were never there. Mags Oyelaran, night dispatcher of the Lantern Cab drivers' co-op, asks Rosa to find one of her six missing cabs. The cab leads to a ferry timetable with a sailing circled at twenty to three in the morning, when no ferry runs. Book tracks a car transporter from the top deck of an unfinished garage, and Yuna follows it to the Navy Yard and photographs who signs for the cars. The turn: it is Mags herself, selling her own drivers' cabs to Pike and collecting the insurance. Sal takes the second set of books from her safe. On the night of the last sailing all four are at the old slip: the drivers get their cabs and the books ("Clean Fares"), or the four keep the night boat running for themselves ("The 2:40").

| # | Mission | For | Given by | What happens | Pays |
|---|---------|-----|----------|--------------|------|
| 7.1.1 | Lost Ticket | Rosa | Mags Oyelaran | Drive to the Pike Park garage, take a Lantern cab back, lose Pike's tow trucks, bring the cab to the co-op's lot. | $1,800 |
| 7.1.2 | High Steel | Book | Tess Marchetti | Up to the top deck of an unfinished garage, fit a tracker under a transporter, get through Pike's attendants, lose the police. | $2,400 |
| 7.1.3 | Fare Evasion | Yuna | Tess Marchetti | Follow the transporter to the water without being seen, photograph whoever signs for the cars, get away. | $2,600 |
| 7.1.4 | Master Key | Sal | Tess Marchetti | Into the dispatch building, open the safe, walk away, bring the second ledger to Tess. Fails if the police get involved. | $3,000 |
| 7.1.5 | Last Boat | all four | Tess Marchetti | At night. Rosa drives to the Navy Yard against the clock; Yuna clears the slip; Sal opens the wheelhouse strongbox; Book chains the loading ramp; the choice; Rosa leaves by boat down the river and under the bridge. | $9,000 |

### 7.2 Atlanta: "Second Unit"

"Peachtree Burning" has been shooting for two years and nobody has seen a frame. Lottie Greenaway, its locations manager, hires Dee (whom the studios call uninsurable) to drive a picture car down a closed street; there is no camera on the street, and the bags in the trunk hold real money with bank straps. Otis stops a grip truck that sits too low on its springs: deposit slips, one for every day a street was closed. June photographs the producer, Hollis Varnell, with the head of his second unit, and takes the call sheet they leave behind. The turn: the last scene on it is a real robbery of an armoured car on the Connector, and the "doubles wanted" are the four themselves, described well enough for the police. Zay copies the rehearsal footage and takes it out to the county, to Deputy Pruitt, who has counted those trucks past her speed trap for a year. On the Friday all four are on the Connector: everything goes to the deputy at the county line ("Roll Credits"), or the four keep the trucks and the company ("That Is a Wrap").

| # | Mission | For | Given by | What happens | Pays |
|---|---------|-----|----------|--------------|------|
| 7.2.1 | Picture Car | Dee | Lottie Greenaway | Get in the picture car, hit the mark at the end of the closed street before the light goes, drive the car to base camp. | $1,800 |
| 7.2.2 | Ground Stop | Otis | Lottie Greenaway | Get to the yard gate, stop the grip truck, take a bag from the back, get through the second unit, lose the police. | $2,400 |
| 7.2.3 | Smoke Point | June | Lottie Greenaway | Photograph Varnell and Cricket at the market from a distance, take the call sheet, put down the second unit, lose the police. | $2,600 |
| 7.2.4 | Room Tone | Zay | Lottie Greenaway | Into the production office, copy the footage from the edit machine, walk out, take it to Deputy Pruitt in the county. Fails if the police get involved. | $3,000 |
| 7.2.5 | The Martini Shot | all four | Deputy Pruitt | Dee reaches the Connector against the clock and runs the armoured car down; June puts down the second unit; Otis hauls the cases; Zay puts the footage on the playback truck's screens; the choice; Dee runs for the county line. | $9,000 |

### 7.3 Los Angeles: "The Gag"

A rig failed on a night shoot and the insurers wrote Sol off with the car. Dot Okamura, a claims adjuster who has paid out on eleven wrecked stunts for pictures insured by Thorne Completion, wants the car seen before it is crushed; Sol takes it from the wrecker's yard to the shop of Winnie Arroyo, the rigger who built it and her friend of thirty years. One bolt on the cannon mount is new. Oso brings nine failed rigs down from a second-unit director's house in the hills: each has one bolt sawn half through and painted over. June follows Garrick Thorne's car up to the Observatory and photographs him handing an envelope to the person who does the work. The turn: it is Winnie. She owns up, and says the next one is meant to kill: a jump in the river channel, with a bond of four million if the driver does not walk away. Cal takes the bond from Thorne's safe. Sol does the jump herself, on bolts Oso fits; the rig holds, with Thorne's own camera sending it all to Dot. Everything is printed ("Print It"), or it is written up as one more wreck and the bond pays the five of them ("The Payout").

| # | Mission | For | Given by | What happens | Pays |
|---|---------|-----|----------|--------------|------|
| 7.3.1 | Dead Rig | Sol | Dot Okamura | Drive to the wrecker's yard, take the wrecked stunt car, lose Thorne's repo men, bring the car to Winnie's shop. | $1,800 |
| 7.3.2 | Candy Paint | Oso | Dot Okamura | Into the house in the hills, take the box of rig parts, get through Benny's crew, lose the police. | $2,400 |
| 7.3.3 | Sixth Street | June | Dot Okamura | Follow Thorne's car to the Observatory without being seen, photograph the meeting, get down off the hill. | $2,600 |
| 7.3.4 | Burglar No. 2 | Cal | Winnie Arroyo | Take Thorne's car from the valet stand, into his office downtown, open the safe, leave, bring the bond to Winnie's shop. Fails if the police get involved. | $3,000 |
| 7.3.5 | The Gag | all four | Winnie Arroyo | Oso fits his own bolts to the ramp in the river channel; June clears Thorne's men off the bridge; Cal sends Thorne's camera feed to Dot; Sol runs the channel and hits the ramp against the clock; the choice; stop Thorne's car; lose the police. | $9,000 |

### 7.4 Las Vegas: "The Soft Count"

The Roman palace lets its people go the week before their pensions (Otis among them), and every night at four a laundry truck leaves it for the desert. Goldie Fontaine, thirty years on the floor and now the shop steward, asks Jaz where it goes: Jaz follows it and photographs the bags being moved to a desert truck. Otis walks back onto the casino floor in his old blazer, plays two spins while a pit boss finds a month of count sheets, and sees that every night's line is a copy of the night before. Out on the sand Wren photographs the head of surveillance, Leland Kell, handing the bags over, and brings one back. The four mean to take the counting room. The turn: Theo plays three hands, opens the count room and finds racks of blank paper; the room has been empty for a month, the casino is being sold on a count that is copied out every night, and what goes to the desert is the staff's own retirement fund. At sunrise all four are at the desert strip before the plane leaves: the fund goes back to six hundred people through the gaming board ("Paid in Full"), or the four keep the papers that decide who owns the palace ("The House Wins"). The casino floors in missions two and four are the playable ones.

| # | Mission | For | Given by | What happens | Pays |
|---|---------|-----|----------|--------------|------|
| 7.4.1 | Hot Towels | Jaz | Goldie Fontaine | Follow the laundry truck without being seen, photograph the bags being moved, lose the pickups that come after the flash. | $1,800 |
| 7.4.2 | Eleven Rounds | Otis | Goldie Fontaine | Onto the palace's casino floor, play two spins of roulette, take the count sheets, get through the floor security, lose the police. | $2,400 |
| 7.4.3 | Edge On | Wren | Goldie Fontaine | Drive out along the desert track, photograph the hand-over from far off, stop the desert truck, take the bag, drive back to the lights. | $2,600 |
| 7.4.4 | The Soft Count | Theo | Goldie Fontaine | Onto the casino floor, play three hands of blackjack, open the count room's keypad and its safe, walk out and tell Goldie. Fails if the police get involved. | $3,200 |
| 7.4.5 | House Money | all four | Ruth Calderon | Jaz reaches the desert strip against the clock; Wren stops the men loading the plane; Otis carries the cases; Theo opens the strongbox; the choice; Jaz drives back to the welcome sign and loses the police. | $9,500 |

### 7.5 The people of the stories (all invented for this round)

| # | City | Name | Who they are |
|---|------|------|--------------|
| 7.5.1 | New York | Mags Oyelaran | Night dispatcher of the Lantern Cab drivers' co-op. |
| 7.5.2 | New York | Tess Marchetti | A deckhand on the East River boats, who went to school with Book. |
| 7.5.3 | New York | Cornelius Pike | Owns Pike Park: forty garages and a great many tow trucks. |
| 7.5.4 | New York | Dov Szalai | Pike's garage foreman. |
| 7.5.5 | Atlanta | Lottie Greenaway | Locations manager on "Peachtree Burning", who signs the street closures. |
| 7.5.6 | Atlanta | Hollis Varnell | The producer. |
| 7.5.7 | Atlanta | Cricket Dunlavy | Runs the second unit. |
| 7.5.8 | Atlanta | Deputy Carol-Ann Pruitt | A Cobb County deputy who counts the trucks that pass her speed trap. |
| 7.5.9 | Los Angeles | Dot Okamura | A claims adjuster. |
| 7.5.10 | Los Angeles | Winnie Arroyo | A stunt rigger; she built Sol's rig. |
| 7.5.11 | Los Angeles | Garrick Thorne | Thorne Completion: he insures pictures against not being finished. |
| 7.5.12 | Los Angeles | Benny Lachance | A second-unit director who shoots other people's crashes. |
| 7.5.13 | Las Vegas | Goldie Fontaine | Shop steward for the palace's floor staff. |
| 7.5.14 | Las Vegas | Leland Kell | The palace's head of surveillance. |
| 7.5.15 | Las Vegas | Dutch Abernathy | Runs the count room on the graveyard shift. |
| 7.5.16 | Las Vegas | Ruth Calderon | An investigator for the state gaming board. |

## 8.0 The activities

Each activity has a marker on the map and in the phone's City Guide (with its best result and a way to it). All pay in-game money only. The figures are first settings: nobody has yet played them by hand (section 12.4).

### 8.1 The activities

| # | City | Activity | What the player does | Pays | Medals |
|---|------|----------|----------------------|------|--------|
| 8.1.1 | New York | Bridge Fares | A cab shift of five fares from a taxi rank near the bridges. Each fare is picked up beyond one end of a bridge and dropped beyond the other, against a clock. On foot, the rank lends a yellow cab. Two missed fares end the shift. | $25 a fare, $0.15 a metre, $1.50 a second left (up to $90); about $1,470 for a perfect shift | By share of the most the shift could pay: gold 90 %, silver 72 %, bronze 55 % |
| 8.1.2 | New York | Midtown Courier | Six drops through Midtown from Grand Central, on foot or on two wheels (no cars), each against a clock. A missed drop fails the run. | $80 a drop and $2 a second left (up to $60): $840 at most | By total time, from the run's length |
| 8.1.3 | Atlanta | Perimeter Series | Four time trials from the ballpark in Cumberland out over the county roads and back (4.5, 8.4, 12.5 and 15.6 km). The marker runs the next race of the series. | $1,800 / $1,100 / $600 / $200 by medal, more for the longer races; $2,500 once for finishing all four, $7,500 once for four golds | A medal per race; series points 5 / 3 / 2 / 1 |
| 8.1.4 | Atlanta | Picture Car | Driving the hero car for an invented production, "Red Clay Run": three takes, each a run of marks to be reached inside a time window, stopping on the last, without bending the car. On foot, the production lends the car. | $400, $700 and $1,100 for the three takes | Gold for three good takes, silver for two, bronze for one |
| 8.1.5 | Los Angeles | Observatory Hill-Climb | A timed climb of about 3.5 km through 23 gates from the foot of the hills to the road below the Observatory. | $400, and $2,000 / $1,300 / $800 by medal | By time, from the route's length |
| 8.1.6 | Los Angeles | Canyon Stunt Run | Five clean jumps in seven minutes, off the steel ramps or the crests of the hill roads; a jump counts when the car is in the air for 0.6 s, carries 5 m and lands on its wheels. | $250, the points as dollars, and $1,200 / $600 / $250 by medal | By points: gold 1,100, silver 800, bronze 500 |
| 8.1.7 | Los Angeles | Paparazzi Chase | Chasing a star's car (unnamed) from Hollywood Boulevard to its hotel: a picture is taken after two seconds within 25 m; five pictures win. | $250 a picture; $500 and $1,500 / $900 / $400 by medal for all five | By time to the fifth picture: 60 s, 100 s, 160 s |
| 8.1.8 | Las Vegas | Craps | Pass line and don't pass with the come-out roll and the point; the field and any seven as one-roll bets. | Stakes $10 to $1,000; pass and don't pass 1 to 1, field 1 to 1 (2 to 1 on 2 and 12), any seven 4 to 1 | - |
| 8.1.9 | Las Vegas | The Sports Book | A board of eight fixtures a day between sixteen invented clubs of an invented league, with odds; a fixture plays at its hour or at once. A new board every in-game day. | Stakes $50 to $5,000; the house keeps about 5 % | - |
| 8.1.10 | Las Vegas | Hold'em Tournament | No-limit hold'em against five computer players, blinds that rise, play to the last player. A "play to the end for me" button. | Buy-in $250, $1,000 or $5,000; prizes 50 %, 30 % and 20 % of the six buy-ins | By dollars won |
| 8.1.11 | Las Vegas | The High-Roller Room | Blackjack at $5,000 to $50,000 a hand. Opens when $10,000 has been won in total, or $5,000 net, at any table in the city. | The game's blackjack rules | - |
| 8.1.12 | Las Vegas | Dry Lake Dash | An off-road race: eight gates on a loop of about 2 km into the open desert and back. | $3,000 / $1,800 / $1,000 by medal, else $400 | By time against a par from the length |

### 8.2 Long-run returns of the new casino games (measured by the extended casino test)

| # | Game | Bet | Comes back in the long run |
|---|------|-----|----------------------------|
| 8.2.1 | Craps | Pass line | 98.5 % |
| 8.2.2 | Craps | Don't pass | 98.6 % |
| 8.2.3 | Craps | Field | 94.3 % |
| 8.2.4 | Craps | Any seven | 83.6 % |
| 8.2.5 | Sports book | Either side | about 95 % |
| 8.2.6 | Poker | - | Chips are conserved in every hand of 40 tournaments played to the end; prizes are paid from the buy-ins |

### 8.3 Business rules of the activities

| # | Rule |
|---|------|
| 8.3.1 | One thing at a time: no activity during a mission, another activity, or with the police after the player. |
| 8.3.2 | An activity's record (times passed, best result, best medal) is kept in that city's saved game. A failed or abandoned run leaves no record. |
| 8.3.3 | A table game takes its stake from the player's in-game money and pays into it. Leaving a table settles what is on it by the game's rules. |
| 8.3.4 | Winnings at every table in Las Vegas, old and new, count toward opening the High-Roller Room. |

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
| 9.1.7 | `web/src/game/citygames/newyork/`, `atlanta/`, `losangeles/`, `lasvegas/` | Each city's activities; in Las Vegas also the rules of craps, the sports book and poker. |
| 9.1.8 | `web/test/city_story.mjs`, `travel22.mjs`, `citygames.mjs` | The new tests (section 10.1). |

### 9.2 Shared files changed

| # | File | Lines | Change | Why |
|---|------|-------|--------|-----|
| 9.2.1 | `web/src/game/game.js` | 2 | One import line, and `if (!MINI) installPlay22(this);` after the cities are installed. | The only hook the round needs. |
| 9.2.2 | `web/test/lasvegas_casino.mjs` | added checks only | New checks for craps, the sports book, the poker tournament and the high-roller room. | Asked for in the brief. |

Nothing else outside the new folders was edited. The travel module adds to the cities' own piece (`game.cities`) from outside: it replaces the Flights app's screen and listens to the flight points the cities' code already finds.

## 10.0 Test results

All browser tests on the tests' build (`node web/build.mjs --lite`), one browser at a time, on the final code of the branch. The machine draws in software and has no asset pack, so the Full, Light and Mini files were built without one.

### 10.1 New tests

| # | Test | Command | Result | What it showed |
|---|------|---------|--------|----------------|
| 10.1.1 | Story, New York | `NH_CITY=newyork node web/test/city_story.mjs` | Passed, 5 of 5 | The five missions, markers, act, Story app and contacts are there and nothing of Miami's campaign; each mission started with its character, failed once on purpose, retried from its checkpoint, played to its end, still done after a save and a reload; both endings; resume from a saved checkpoint; the phone contact offers the next mission and the Story app replays one. |
| 10.1.2 | Story, Atlanta | same, `NH_CITY=atlanta` | Passed, 5 of 5 | As above. |
| 10.1.3 | Story, Los Angeles | same, `NH_CITY=losangeles` | Passed, 5 of 5 | As above. |
| 10.1.4 | Story, Las Vegas | same, `NH_CITY=lasvegas` | Passed, 5 of 5 | As above; missions two and four are played at the casino's own tables. |
| 10.1.5 | Wallet, record and flight scenes | `node web/test/travel22.mjs` | Passed | Miami to New York with $2,000 (fee $80): ticket booked on the phone, the desk at the flight point, the departure scene run to its end (7.0 s, the aircraft off the ground), the destination's loading card, the arrival scene to its end (6.2 s), the character on foot at the destination's flight point, $2,500 with New York's first character. Back with $1,000 carried by the second character, both scenes skipped (a key, then a click): Miami's game has exactly $4,920. Record: 2 flights, $3,000 carried, $120 fees, nothing left in the air. With the record's storage refused nothing was taken. A missing record, a damaged one and one from an "older build" with $250 in the air all load, and the $250 is paid. |
| 10.1.6 | The same over http | `NH_URL=http://127.0.0.1:8123/... node web/test/travel22.mjs` (Miami and Las Vegas) | Passed | As 10.1.5, from a local web server. |
| 10.1.7 | Sights and activities, New York | `NH_CITY=newyork node web/test/citygames.mjs` | Passed, 2 of 2 | 40 cards (7 landmarks, 6 roofs, 3 bridges, 5 viewpoints, 2 waterfront, 3 flight points, 14 districts), each on dry land inside the map, outside every building, with a street within 40 m, and free of anything solid once its place is built; a card collected by walking onto it pays $150; a roof card is collected from its roof; "Sights n/40" on the map screen; 40 album rows each with a picture and a line; the full set pays $10,000; all back after a save and a reload. Both activities played to the end by script, paid and recorded; a failure leaves no record. |
| 10.1.8 | Sights and activities, Atlanta | same, `NH_CITY=atlanta` | Passed, 2 of 2 | 40 cards (20 landmarks, 6 roofs, 5 viewpoints, 1 waterfront, 2 flight points, 6 districts); 4 cards moved out of a landmark's own model once it was built. Both activities. |
| 10.1.9 | Sights and activities, Los Angeles | same, `NH_CITY=losangeles` | Passed, 2 of 2 | 40 cards (14 landmarks, 6 roofs, 3 bridges, 5 viewpoints, 2 waterfront, 1 flight point, 9 districts); 4 moved. All three activities. |
| 10.1.10 | Sights and activities, Las Vegas | same, `NH_CITY=lasvegas` | Passed, 2 of 2 | 40 cards (18 landmarks, 5 roofs, 1 waterfront, 3 flight points, 13 districts); 1 moved. All five activities. |
| 10.1.11 | Casino (extended) | `node web/test/lasvegas_casino.mjs` | Passed | Everything it checked before, and: craps payouts and long-run returns, the poker hand evaluator on known hands, 40 tournaments with chips conserved and prizes from the buy-ins, the sports book's edge and a new board each day, the high-roller room locked at first and open after winnings, and no request to anywhere outside the game's own file. |

### 10.2 Tests that passed on main

| # | Test | Result | Note |
|---|------|--------|------|
| 10.2.1 | `boot.mjs` on the tests' build, Full, Light and Mini | Passed, all four | |
| 10.2.2 | `reload.mjs` | Passed | |
| 10.2.3 | `missions.mjs` | Passed, 6 of 6 | Miami's missions. |
| 10.2.4 | `story_c1.mjs` | Passed, 6 of 6 | Miami's chapters after "Last Light". |
| 10.2.5 | `heists.mjs` | Passed, 8 of 8 | |
| 10.2.6 | `activities7.mjs` | Passed, 31 of 31 | |
| 10.2.7 | `city_boot.mjs`, each of the four cities | Passed, all four | |
| 10.2.8 | `city_travel.mjs`, each of the four cities | Passed, all four | The plain flight of round 21: both saved games as they were left. |
| 10.2.9 | `city_places.mjs`, each of the four cities | Passed, all four | |
| 10.2.10 | `gl_limits.mjs`, Miami and each of the four cities | Texture count passed; the test as a whole does not pass on this machine, on main or on this branch | The most textures read by any shader is 8 in every city (Windows allows 16), the same as on main, and no shader was refused. The test then stops with "the normal maps were not read": it needs the Full file with its asset pack, which this machine does not have. Run on main the same way, it stops at the same line. (Needs Discussion: run it once on a machine with the asset pack.) |

### 10.3 Sizes

| # | File | Main | This branch | Difference |
|---|------|------|-------------|------------|
| 10.3.1 | The tests' build | 26.80 MB | 27.09 MB | +0.29 MB |
| 10.3.2 | Modules | 475 | 505 | +30 |
| 10.3.3 | Full (built here without the asset pack) | - | 27.09 MB | the same +0.29 MB of code; limit about 4 MB |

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

| # | Question | Flag |
|---|----------|------|
| 12.1 | The commits are made under the name the brief gave. A check on this machine asked for them to be re-authored under another name; that was not done, because the brief says otherwise. They will show as "Unverified" on GitHub. | (Needs Discussion) |
| 12.2 | The Windows shader test needs the Full file with its asset pack to run to its end (10.2.10). | (Needs Discussion) |
| 12.3 | The desktop app was not run here (3.2.3). | (Needs Discussion) |
| 12.4 | Nobody has played the missions and the activities by hand: the scripted player does each step where a person would have to drive or shoot. Medal times, time limits and pay are first settings. The stunt run in Los Angeles is the least certain: its ramps are 1.5 km or more apart. | (Needs Discussion) |
| 12.5 | The wallet's cap ($25,000) and fee (4 %, at least $20) are first settings. | (Needs Discussion) |
| 12.6 | A full album pays $10,000 and nothing else. A lasting reward (for example no wallet fee on flights from that city) would be a small addition. | (Needs Discussion) |
| 12.7 | The album's pictures are kept beside the saved games (`sbs.album.v1.<city>`), and the traveller record in `sbs.traveller.v1`. The saves import and export of the app session should carry both. | (Needs Discussion) |
| 12.8 | The existing postcards of the new cities (133 to 239 a city, by Miami's general rule) are still there next to the 40 sights. Keep both, or drop the postcards in the new cities? | (Needs Discussion) |
| 12.9 | In Las Vegas the pyramid's casino floor is 164 to 200 m from any street; the craps and poker markers stand inside the hall but beside the carpet, nearer the street. | (Needs Discussion) |
| 12.10 | The Midtown courier can have one of its six drops just outside Midtown (Murray Hill), because Grand Central stands on Midtown's edge. | (Needs Discussion) |
| 12.11 | The Perimeter Series' last two races are long (about 9 and 11 minutes at gold pace). | (Needs Discussion) |
| 12.12 | Passengers, film crew and the star are not shown as people: pick-ups, marks and drops are rings of light. | (Needs Discussion) |
| 12.13 | Seen in passing, not from this round: in Atlanta a phone message about the crew heist was signed with a Miami character's full name. For the clean-up session. | (Needs Discussion) |
| 12.14 | The Light and Mini files in `play/` were not rebuilt (3.2.2). | (Needs Discussion) |
| 12.15 | In New York four landmarks have no sight card (the three bridges as landmarks and the statue): a card is never put on a bridge landmark's own spot or on an island without a street; the bridges have their deck cards instead. | (Needs Discussion) |
