# DESIGN: sbs-r30-multiplayer — playing together across Mini, Light and the Windows app (round 30)

Written for the owner: tables first, plain words, decimal numbering. Every open or unclear item is marked **(Needs Discussion)**.

**Branch.** `sbs-r30-multiplayer`, made from `main` (2769eee). Nothing is pushed to `main` and no pull request is opened.

**Words used in this document.**

| Word | Plain meaning |
| --- | --- |
| Host | The player who starts the session. Their game is "the boss": it decides the time of day, the weather and who is in the session |
| Joiner | A player who joins the host's session |
| Peer-to-peer (P2P) | The two games talk straight to each other, with no computer of ours in the middle |
| WebRTC | The part of Chrome, Edge and the Windows app that lets two browsers talk straight to each other. It is built into the browser: nothing to install |
| Data channel | A WebRTC "pipe" that carries game messages (not video or sound) |
| Signalling | The short exchange of "here is how to reach me" notes that two games need before WebRTC can connect. In this design it is done by **copying and pasting two codes** |
| Invite code / answer code | The two notes. The host's game makes an invite code; the joiner pastes it and gets an answer code; the host pastes the answer code. Then they are connected |
| STUN server | A public helper that tells a computer its own internet address. Needed to connect across the internet. Run by third parties (Google, Cloudflare and others). It sees addresses, not game data |
| TURN server | A relay that passes the game data along when the two computers cannot reach each other directly (strict school or company networks). Costs money because traffic flows through it |
| Signalling server | A small program on a server we run that passes the invite and answer codes automatically, so nobody copies and pastes |
| NAT / firewall | The parts of a home or school network that stop outside computers from reaching in. They are the main reason P2P can fail |
| Latency | Delay between something happening on one screen and being seen on another |
| Tick / update rate | How many times a second each game sends its news (for example 15 per second) |
| Interpolation | Showing another player slightly in the past (about a tenth of a second) and sliding them smoothly between the updates, so they glide rather than jump |
| Prediction | When an update is late, carrying the other player on in the direction they were going for a short moment |

## 1.0 Summary

| # | Question | Answer |
| --- | --- | --- |
| 1.1 | Can Mini, Light and the Windows app play together? | **Yes.** All three run on Chromium (Chrome, Edge, and the Electron app), which has WebRTC built in. One shared message format (the "protocol") with a version number is used by all three. A player whose game has a different protocol version is told clearly which version each side has |
| 1.2 | Does it need a server? | **Not for the first version.** Option (a): the two players copy and paste two codes, then the games connect directly. No server, no account, no cost |
| 1.3 | Where will it not work? | Where the network blocks direct connections between computers. That is common on **school Wi-Fi** ("client isolation"), on some company networks and on some mobile hotspots. Then option (c), a TURN relay, is needed **(Needs Discussion)** |
| 1.4 | Recommendation | Phase 1 (this round): option (a) with STUN **on** by default (owner's decision, 11.1), a setting turns it off. Phase 2: room codes through a free Cloudflare Worker (or `server/signal.mjs`). Phase 3: a relay (TURN) only if school tests need it and it stays free. Always: AI players, which need no network (11.2) |
| 1.5 | Safety | Invite-only private sessions, at most 8 players, no public lobbies, no stranger matching, **no free-text chat** (preset quick messages and emotes only), host can remove ("kick") a player, no personal data, nicknames only (see 5.0) |
| 1.6 | Security | The game still makes **no network calls at all** until a player presses Host or Join. Then it uses only WebRTC to the other player (and, only if switched on, the STUN servers listed in Settings). The Windows app's narrow bridge between the page and the app is **not changed** (see 6.0) |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | Let 2 to 8 friends drive and walk round the same city together, whichever edition each one has |
| 2.2 | Scope (this round) | Free roam: see each other walk, run and drive; ride in a friend's car as a passenger; horn; emotes; preset quick messages; the host's time of day and weather for everyone; clean handling of a player leaving or losing connection; a version check; a Host / Join screen; a separate, optional signalling-server script for option (b) (not deployed, not used by the game unless configured) |
| 2.3 | Out of scope (this round) | Co-op missions and heists, shared shopping and garage, shared traffic, shooting other players, voice chat, free-text chat, public lobbies, an option (b) server running anywhere, TURN. Each has a plan in 7.0 and 8.0 |
| 2.4 | Assumption | Players use Chrome or Edge (Mini and Light), or the Windows app. Firefox and Safari also have WebRTC but are **not tested** this round **(Needs Discussion)** |
| 2.5 | Assumption | Most sessions are friends in the same room, house or classroom (same network), or friends who can send each other a code by a message app they already use |
| 2.6 | Assumption | Players under 13 may use the game (school laptops). Everything is designed so that no personal data is collected and no stranger can reach a child. This should be confirmed with whoever advises on children's privacy (in the US: COPPA) before any server is run **(Needs Discussion)** |
| 2.7 | Constraint | No new npm packages in the game; the optional server uses Node.js built-ins only. Original content only. No `unsafe-eval` |
| 2.8 | Constraint | Mini must stay light: another session is tuning Mini for a steady 30 fps at 720p on Dell Latitude 3190 laptops. Multiplayer must cost almost nothing when not used, and little when used (see 9.0) |
| 2.9 | Constraint | The game must make no network calls when multiplayer is not used (tested) |
| 2.10 | Constraint | The editions have different maps: Mini is the island only; Light is the island with the Miami quarter; Full / the Windows app also have the counties and other cities. The session plays on the **host's city**; a joiner in another city is told to switch (see 7.4) |

## 3.0 Options compared

### 3.1 The four options

| # | Option | How it works | What the players do |
| --- | --- | --- | --- |
| 3.1.1 | (a) P2P, copy-paste codes, no server | Host presses **Host**, then **Invite a player**: an invite code appears with a Copy button. The joiner presses **Join**, pastes it, and gets an answer code to send back. The host pastes the answer. Connected | Send two short codes to each other (by sitting together, a message app, email). One invite per joiner |
| 3.1.2 | (b) P2P plus a small signalling server (WebSocket) the owner hosts | The same connection, but the codes travel through our server automatically. The host gets a short **room code** like `KQ7-42M`; joiners type it | Type a 6-character room code. Nothing else |
| 3.1.3 | (c) TURN relay | Added to (a) or (b). When the two computers cannot reach each other, the game data travels through the TURN server | Nothing different. It just works on more networks |
| 3.1.4 | (d) Hosted service (a commercial real-time / game-networking platform) | A company runs the servers, lobbies and relays. We use their library and account | Type a room code. Needs the company's script in the game, and their account and terms |

### 3.2 Cost, setup and fit

| Item | (a) No server | (b) Our signalling server | (c) TURN relay | (d) Hosted service |
| --- | --- | --- | --- | --- |
| Cost per month | **$0** | About **$0 to $6**: the smallest cloud server or a free tier; the server uses almost no traffic (a few KB per session) **(Needs Discussion)** | About **$5 to $15** self-hosted on a small server (open-source TURN software) plus traffic; or a hosted TURN service paid per GB (roughly $0.40 to $0.50 per GB, often with a free allowance). A 4-player hour through TURN is roughly 0.1 to 0.3 GB **(Needs Discussion)** | **$0 to $50+**, by players and messages; free tiers exist but have limits; prices change |
| Setup steps for the owner | None | 1) rent the smallest server or use a free tier; 2) copy `server/signal.mjs` and run it with Node.js; 3) give it a web address with HTTPS (a free certificate); 4) put the address in the build's settings | 1) install TURN software on a server (or sign up to a TURN service); 2) set a shared secret; 3) put the TURN address in the build's settings; 4) watch the traffic bill | 1) sign up; 2) accept their terms, including children's privacy terms; 3) add their script and key to the game; 4) watch usage |
| Works on the same home network | Yes | Yes | Yes | Yes |
| Works across the internet (two homes) | Only with STUN switched on, and only on about 8 in 10 pairs of home networks; fails on some mobile and strict networks | Same as (a): the server only passes codes | **Yes**, nearly always | Yes, nearly always |
| Works on a **school network** | **Often not**: many school Wi-Fi networks stop laptops from talking to each other ("client isolation") and block the UDP traffic WebRTC uses. Worth trying: some school networks allow it **(Needs Discussion: the owner can test one school)** | Same as (a) for the game data; the room code part works if the school does not block our web address | **Yes** in most cases when the TURN server listens on the HTTPS port (443) over TLS; a school web filter may still block an unknown address until it is allowed | Yes in most cases, but a school filter may block the company's address |
| Latency | Lowest (direct) | Lowest (direct once connected) | A little higher (data goes via the relay); fine for driving | Depends on the company's nearest server |
| Cheating | Host's game is trusted; each player's game reports its own position (a modified game could teleport). Host checks for impossible speeds | Same | Same | Same, unless the service runs game logic on its servers (more work) |
| Privacy | **Best.** No server of ours or anyone else's. The two games learn each other's network address (needed to connect). With STUN on, the STUN company sees the address too | Our server sees network addresses and the room code for a few seconds; keeps nothing (by design, 5.0) | The TURN operator (us, or a company) sees addresses and passes encrypted game data it cannot read | The company sees addresses and the game data, under its own terms. Needs a privacy review |
| Security change to the game | WebRTC only | WebRTC + one WebSocket address | + one TURN address | + their script (a third-party script inside the game: the biggest change) |
| Effort to build | This round | About 1 round more (server already written, 8.0) | Half a round (settings + test) | 1 to 2 rounds and an outside dependency |

### 3.3 Why not (d) first

| # | Reason |
| --- | --- |
| 3.3.1 | It puts a third-party script and account into a game played by children on school laptops; that needs a privacy and terms review **(Needs Discussion)** |
| 3.3.2 | It costs money every month and ties the game to one company |
| 3.3.3 | (a) + (b) + (c) give the same result with software we control; (c) is only needed for strict networks |

## 4.0 Recommendation and phased plan

| Phase | What | When | Cost | Decision needed |
| --- | --- | --- | --- | --- |
| 4.1 Phase 1 | Option (a): Host / Join with copy-paste codes; LAN and direct only; STUN as a setting, **off** by default; free roam for 2 to 8 players | **This round** | $0 | Whether STUN should be on by default **(Needs Discussion)** |
| 4.2 Phase 2 | Option (b): the owner runs `server/signal.mjs` on a small server; the game gets a "room code" box when an address is set in the build | When the owner wants players in different homes to connect without copying codes | $0 to $6 a month | Who runs the server, its address, and whether it may be used by school accounts **(Needs Discussion)** |
| 4.3 Phase 3 | Option (c): TURN relay, only if schools or players report "could not connect" | After real-world tests at one school | $5 to $15 a month + traffic | Self-host or a TURN service **(Needs Discussion)** |
| 4.4 Phase 4 | Co-op activities: races, a shared heist, shared shopping results (7.0) | After Phase 1 has been played | $0 | Which activities first **(Needs Discussion)** |

## 5.0 Safety: business rules (mandatory)

| # | Rule | How it is kept |
| --- | --- | --- |
| 5.1 | **Invite-only, private sessions** | A session can only be joined with a code made by the host for that one joiner (Phase 1), or a room code the host shares (Phase 2). There is no list of sessions anywhere |
| 5.2 | **No public matchmaking, no stranger lobbies** | There is no "find a game" button, and the Phase 2 server has no list of rooms and cannot be asked for one. A room code expires when the host closes the session, and a room locks at 8 players |
| 5.3 | **No free-text chat by default** | Players can only send **preset quick messages** ("Follow me", "Wait here", "Nice driving!", "Race you!", "Let's go", "Thanks", "On my way", "Help!") and **emotes** (wave, dance, cheer, point, sit). Messages arrive as a number, and the receiving game shows its own text: nothing typed by a person is ever shown to another person |
| 5.4 | Free text, if ever added | **Off by default**, switched on only by the host for that session, with a word filter on both ends, and a "mute this player" button. Not built this round **(Needs Discussion)** |
| 5.5 | **Host can kick** | The host's player list has **Remove** next to each joiner. The removed game is told "The host removed you from the session" and is disconnected. It cannot re-join with the old code (each invite code works once) |
| 5.6 | **No personal data collected or shown** | The game sends only: nickname, colour of shirt, the car model and paint, position, speed, animation, horn, emote, quick-message number, and the game version. No real names, no e-mail, no account, no location beyond the in-game map position, no device names. Nothing is stored after the session |
| 5.7 | **Nicknames are chosen** | The Host / Join screen asks for a nickname (default: "Player" and a number). It is limited to 16 letters, digits and spaces, and checked against a short blocked-word list on both ends. A joiner's nickname is shown only to players in that session |
| 5.8 | Leave at any time | **Leave session** on the Host / Join screen and in the pause menu; closing the page leaves too. The other players see "<nickname> left" |
| 5.9 | No progress changes from other players | Another player cannot spend your money, take your car, change your saves or your settings. Riding as a passenger is asked for by the passenger and can be ended by them at any time; the driver sees who is riding |
| 5.10 | Host's world | The host decides time of day and weather. A joiner's own clock and weather settings come back when they leave |

## 6.0 Security

| # | Item | Design |
| --- | --- | --- |
| 6.1 | Today | The game makes **no network calls**. The Windows app has a strict content-security policy (CSP: rules for what the page may load or connect to). Its `connect-src` allows only the app itself, `data:` and `blob:` |
| 6.2 | Smallest change (Phase 1) | **None to the CSP.** WebRTC data channels are not covered by `connect-src` in Chromium, so the app's policy stays exactly as it is. No new permission is asked for (data channels need no camera, microphone or other device permission; the Windows app's permission handler still refuses everything except full screen, pointer lock and clipboard write) |
| 6.3 | Nothing until asked | The multiplayer code creates **nothing** (no WebRTC object, no address lookup) until the player presses **Host** or **Join**. A test checks that a game that does not use multiplayer makes no request and creates no WebRTC connection |
| 6.4 | STUN | **On by default** (owner's decision), used only after Host or Join is pressed; "Internet connection help" on the Multiplayer screen turns it off. Three free public servers (stun.l.google.com, stun1.l.google.com, stun.cloudflare.com), listed on the screen, so one going away does not break it |
| 6.5 | Phase 2 server address | The build gets **one** address for the signalling server (for example `wss://play.example.org/sbs`). In the Windows app the CSP's `connect-src` gets exactly that one address added, nothing wider. In Mini and Light (no CSP of their own) the game only connects to that one address. Without the setting the game never opens a WebSocket |
| 6.6 | The Windows app's IPC (the bridge between page and app) | **Unchanged.** Multiplayer runs entirely inside the page. No new `ipcMain` handler, no new `preload` function, no file access, no new window. The bridge stays: launcher info, start, full screen, back to launcher, the performance settings and the support report |
| 6.7 | What the other game may send | Every message is checked on arrival: type known, numbers finite and within the map, strings short and filtered, at most 40 messages a second per player (more are dropped), at most 16 KB per message. Messages never contain code and are never run as code. Unknown messages are ignored |
| 6.8 | Encryption | WebRTC data channels are always encrypted (DTLS). The Phase 2 server uses HTTPS / WSS only |
| 6.9 | What the host's game trusts | Each player's own position (so the game feels instant). The host checks for impossible jumps (over 120 m between updates while not travelling by plane or flight) and drops those updates **(Needs Discussion: stricter checks if competitive races are added)** |

## 7.0 What is synchronised (kept the same on every screen)

### 7.1 Synchronised

| # | Thing | Who decides | How often | Notes |
| --- | --- | --- | --- | --- |
| 7.1.1 | Each player's position, heading, speed, animation (stand, walk, run, jump, in a car) | That player's own game | 15 per second (Mini: 10) | Smoothed by interpolation, about 0.1 to 0.15 s behind; prediction carries a player on for up to 0.35 s if updates are late |
| 7.1.2 | The car a player drives: model, paint, finish, wheels; position, rotation, speed, steering, lights, brake, horn | The driver's game | 15 per second (Mini: 10); the model and paint once, when they get in | Other games show a copy of the car; it has no physics of its own on their side (it is moved, not simulated) |
| 7.1.3 | Damage | The driver's game | With the car's updates | Phase 1 sends the car's damage level and the player's health (for the player list). Dents and lost parts stay local **(Needs Discussion)** |
| 7.1.4 | Passengers | The passenger asks; the driver's game accepts | On the event | Up to 3 passengers per car. The passenger's camera follows the car; F gets out |
| 7.1.5 | Horn, emotes, quick messages | The player | On the event | Reliable channel (never lost) |
| 7.1.6 | Time of day, weather | **Host** | Every 2 s | A joiner's own clock is paused and follows the host's; the host's weather kind is held on every joiner. Both come back when the joiner leaves |
| 7.1.7 | City (map) | **Host** | On join | A joiner in another city (or an edition that does not have it) is told to switch first (7.4) |
| 7.1.8 | Player list, nicknames, colours | **Host** | On change | Host gives each player a slot number and colour |
| 7.1.9 | Missions and co-op activities | **Host** (Phase 4) | On the event | Phase 4: the host starts an activity; joiners get its markers and checkpoints; each player's result is reported to the host, who announces the outcome. Not in Phase 1 |
| 7.1.10 | Shopping and garage results | The buyer's own game (Phase 4) | On the event | Phase 4 only: when a player buys a car or paint, the others see the new car's model and paint next time they drive it (already covered by 7.1.2). Money and saves never travel |

### 7.2 Kept local (each game does its own)

| # | Thing | Why it stays local |
| --- | --- | --- |
| 7.2.1 | Traffic cars and pedestrians | Hundreds of them: sending them would need 20 to 50 times more data and would make Mini's laptops work hard decoding it. Each game already makes its own traffic round its own player; two players far apart need different traffic anyway. Players see the same **roads, buildings and time**, and their **friends** exactly; the passing traffic differs a little between screens. Making traffic host-driven near two players is a Phase 4 idea **(Needs Discussion)** |
| 7.2.2 | Police and wanted level | Each player's own; the police chase that player on their own screen. Shared police is a later idea **(Needs Discussion)** |
| 7.2.3 | Money, saves, property, progress, achievements | Never shared (safety rule 5.9) |
| 7.2.4 | Crash dents, broken glass, debris | Local, for speed. Others see the damage level only |
| 7.2.5 | Settings, quality, sound | Local |

### 7.3 Budget per edition

| Item | Mini | Light | Windows app (Full / HD) |
| --- | --- | --- | --- |
| Updates sent per second | 10 | 15 | 15 (20 on a strong machine, Needs Discussion) |
| Data per player per second (each way) | about 1 KB | about 1.5 KB | about 1.5 to 2 KB |
| Host's upload with 8 players | | about 0.1 MB/s (well under 1 Mbit/s) | |
| Extra work per frame | under 0.3 ms with 7 friends (one figure per friend, one car per driving friend, a little maths) | under 0.3 ms | under 0.3 ms |
| Extra memory | about 1 MB per friend's car | the same | the same |
| Extra cost when **not** in a session | **None**: no timers, no objects, nothing runs | None | None |
| Rule | Another session is tuning Mini for 30 fps at 720p on Dell Latitude 3190 laptops: friends' figures use Mini's own lower detail, friends' cars use the same models as Mini's traffic | | |

### 7.4 Editions and maps

| Host has | Joiner on Mini | Joiner on Light | Joiner on the Windows app |
| --- | --- | --- | --- |
| Mini (island) | Same map | Same island (Light also has the Miami quarter; the Mini host simply never goes there) | Same island |
| Light (island + Miami quarter) | Works on the island; if the host drives to where Mini has no land, the Mini player sees the host's marker on the map only | Same map | Same map |
| Windows app, home city | Island only (as above) | Island + Miami quarter | Same map |
| Windows app, another city (for example New York) | Told "The host is playing in New York. Mini plays it with the Content pack" | The same, Light | Told to choose New York on the title screen |

## 8.0 Error handling

| # | Situation | What the player sees | What the game does |
| --- | --- | --- | --- |
| 8.1 | Pasted code is not a code (typo, cut short) | "That is not an SBS invite code. Copy the whole code and try again." | Nothing is created |
| 8.2 | Code from a different protocol version | "This invite is from SBS multiplayer version N; this game has version M. Both players need the same version: update the older game." | Nothing is created |
| 8.3 | Invite code used for the wrong step (an answer pasted into Join) | "This is an answer code: paste it on the host's screen." | Nothing is created |
| 8.4 | Connection does not open within 20 s | "Could not connect. You may be on different networks, or the network blocks direct connections (common on school Wi-Fi). Try the same Wi-Fi, a home network, or switch on 'Internet connection help (STUN)' in Settings." | The attempt is closed |
| 8.5 | Different city | "The host is playing in <city>..." (7.4) | Disconnects politely |
| 8.6 | Session full (8 players) | "This session is full (8 players)." | Host's game refuses |
| 8.7 | A player stops sending for 3 s | Their name tag shows "connection lost..." | Their figure stops where it was |
| 8.8 | A player silent for 10 s, or their connection closes | "<nickname> left" | Their figure and car are removed; anyone riding in their car is put on the road beside it |
| 8.9 | Host leaves or loses connection | "The host ended the session." | Every joiner goes back to single-player where they stand; their own clock and weather come back |
| 8.10 | Kicked | "The host removed you from the session." | Disconnected; the old code cannot be reused |
| 8.11 | Bad or flooding messages | Nothing | Dropped (6.7) |
| 8.12 | The page is reloaded or closed | Others see "<nickname> left" | The WebRTC connection closes by itself |

## 9.0 How it is built (Phase 1)

| # | Piece | File | Notes |
| --- | --- | --- | --- |
| 9.1 | Protocol: version, message types, checks | `web/src/net/protocol.js` | Same file in every edition |
| 9.2 | Invite and answer codes: the WebRTC connection note made short (about 150 characters), with the version inside | `web/src/net/codes.js` | Falls back to the full note, compressed, if the short form cannot be made |
| 9.3 | One connection to one other player: two data channels, "reliable" (events) and "fast" (positions, may drop) | `web/src/net/peer.js` | |
| 9.4 | Session: host and joiner logic, player list, relaying, kicking, time-outs | `web/src/net/session.js` | Star layout: every joiner connects to the host; the host passes each player's news on to the others |
| 9.5 | Smoothing: a short buffer of each player's updates, interpolation and prediction | `web/src/net/interp.js` | |
| 9.6 | In the game: Host / Join screen, friends' figures and cars, passenger seats, emotes, quick messages, name tags, time and weather | `web/src/game/multiplayer.js` | Installed in every edition; does nothing until used |
| 9.7 | Optional signalling server (Phase 2) | `server/signal.mjs`, `server/README.md` | Node.js built-ins only; not deployed; the game does not use it unless configured |
| 9.8 | Test: two browsers, one hosts, one joins, each sees the other walk and drive | `web/test/r30multiplayer.mjs` | Also checks the version message and that a game without multiplayer makes no network calls |

### 9.1 The connection, step by step (Phase 1)

| Step | Host | Joiner |
| --- | --- | --- |
| 1 | Pause, **Multiplayer**, nickname, **Host a session** | |
| 2 | **Invite a player**: an invite code appears; **Copy** | |
| 3 | Sends the code (same room: show the screen; otherwise a message app the two already use) | |
| 4 | | Pause, **Multiplayer**, nickname, **Join**, paste the code: an answer code appears; **Copy** |
| 5 | | Sends the answer code back |
| 6 | Pastes the answer code, **Connect** | |
| 7 | Both see "Connected": the joiner's game takes the host's time and weather, and the friend appears | |
| 8 | For more friends, repeat from step 2 (one invite per joiner, up to 7) | |

## 10.0 Open questions

| # | Question | Why it matters |
| --- | --- | --- |
| 10.1 | ~~Should STUN be on by default?~~ **Decided: on**, with a setting to turn it off (11.1) | |
| 10.2 | ~~Which STUN servers?~~ **Decided: several free public ones** (Google's and Cloudflare's) | |
| 10.3 | Whose free Cloudflare account runs the room server, and with which e-mail **(Needs Discussion)** | Upkeep, privacy notice |
| 10.4 | Can the owner test Phase 1 at one school, on the school Wi-Fi, with two Latitude 3190s? **(Needs Discussion)** | Tells us whether TURN (Phase 3) is needed |
| 10.5 | Children's privacy review before any server (Phase 2 or 3) is run **(Needs Discussion)** | Legal |
| 10.6 | Should players be able to shoot or crash into each other? Phase 1: friends' cars and figures can be walked into but not shot, and cars pass through each other **(Needs Discussion)** | Fun vs. upset younger players |
| 10.7 | Firefox and Safari support **(Needs Discussion)** | Some school laptops may only have one browser |
| 10.8 | Which co-op activity first: races, a heist, or a delivery job **(Needs Discussion)** | Phase 4 |
| 10.9 | The "AI" mark on AI players' names and in the player list: keep it, or let AI players pass as people **(Needs Discussion)** | Honesty with younger players vs. immersion |
| 10.10 | Whether Cloudflare's relay (TURN) can be switched on without a payment method on the account **(Needs Discussion: not confirmed)** | If not, the relay stays off (free forever) |
| 10.11 | AI players doing real missions with the player (they now run pretend jobs, race, cruise and give rides) **(Needs Discussion)** | Phase 4 work |

## 11.0 Owner's decisions and additions (during round 30)

| # | Decision | Design |
| --- | --- | --- |
| 11.1 | STUN approved, **on by default**, used only after Host/Join, a setting turns it off, several servers | 6.4 |
| 11.2 | **AI players** (offline, no cost): a session code the player types loads a city with AI players who play by themselves | Codes `AI-<city>-<players>-<seed>`, e.g. `AI-MIA-6-K7Q2`: the same code always gives the same city, time, weather and line-up (nicknames, personality, skill, car, who joins and leaves when). Personalities: racer, cruiser, chaos (stunts), roleplayer (pretend jobs), explorer, helper (gives rides). Human-like imperfection: hesitating at junctions, drifting in the lane, missed turns, stopping, "away" moments. They use the horn, emotes and preset quick messages, react to the people near them (follow, race, wave, give rides), and come and go over time. They are session players run by the host's game, so a session mixes people and AI players and every edition sees them; marked "AI" (10.9). Mini takes at most 3 at once. No network at all is used |
| 11.3 | **No-cost internet**, free forever | Room codes through a Cloudflare Worker with Durable Objects on the card-free Workers Free plan (verified: Durable Objects of the SQLite kind are on the free plan, and on the free plan going over a limit makes requests fail rather than bill). Optional relay passes from Cloudflare Realtime TURN (1,000 GB a month free, shared with the SFU; $0.05/GB after on an account that can pay; whether a card is needed is not confirmed, so it is **off**, 10.10). The Worker's own caps stop it long before any free limit; a kill switch stops it at once. Fallback: relay, then STUN, then same Wi-Fi, then AI players. The game contacts no server unless it was built with the address and the player presses Host or Join. `server/cloudflare/README.md` has the owner's steps |
| 11.4 | Honest limit | No outside company can promise a free plan forever. If one ends, the game keeps working with the remaining layers (invite codes on the same Wi-Fi or with STUN, and AI players) |
| 11.5 | **Change of priority: no owner-run server and no account.** The Cloudflare Worker stays as code only (off, not deployed) | Room codes like `K7M-42Q` now work through **free public WebTorrent trackers** (WebSocket services browsers use to find each other), several tried at once; the list is editable on the Multiplayer screen. Where two games meet is a hash of the room code and the game version; every invite and answer is sealed with AES-GCM under a key made from the room code (PBKDF2), so the trackers see only opaque bytes; a sealed note older than 10 minutes is ignored. Joining is by code only, 8 players at most, and the host can remove anyone. The host's game stays the authority. Nostr relays were not used: trackers alone worked from the test machine, and Nostr's signatures (secp256k1 Schnorr) would add a lot of code |
| 11.6 | Fallback chain | Same network (direct) first, then the internet through STUN (room code or invite code), then a relay (TURN, only with the optional Cloudflare Worker, off), then AI players. The long copy-paste invite code needs no meeting service and always works on the same network. The screen shows how each player is connected: same network, over the internet, or through a relay |
| 11.7 | Honest limits | Public trackers are run by volunteers and can disappear; the game tries several, and the list can be edited. Strict networks (many school Wi-Fi networks) that block direct connections cannot be crossed without a relay: there the players fall back to the same-network invite codes, or to AI players |
| 11.8 | Windows app security | The app's `connect-src` gets exactly the five default trackers' `wss://` addresses (and a room server's only if the app is built with one). A tracker a player adds by hand works in Mini and Light, but the Windows app refuses it **(Needs Discussion)** |
