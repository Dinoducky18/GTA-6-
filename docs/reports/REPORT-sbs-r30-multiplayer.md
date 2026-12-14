# REPORT: sbs-r30-multiplayer — playing together across Mini, Light and the Windows app (round 30)

Written for the owner: tables first, plain words, decimal numbering. Open items are marked **(Needs Discussion)**.

**Branch.** `sbs-r30-multiplayer`, from `main` (2769eee). Nothing was pushed to `main` and no pull request was opened. The design is `docs/reports/DESIGN-sbs-r30-multiplayer.md` (section 11.0 holds the owner's decisions made during the round).

## 1.0 Summary

| # | Owner's ask | Result |
| --- | --- | --- |
| 1.1 | Multiplayer across all platforms | **Done.** Mini, Light, Full and the Windows app play together: one message format, version 1, checked on joining. Tested with Light hosting and Mini joining, in two separate browsers |
| 1.2 | No server needed | **Done.** Three ways to connect, none needs a server or an account: (a) a **room code** like `K7M-42Q`, found through free public WebTorrent trackers, every note sealed with AES-GCM; (b) the long **invite code** copied by hand, which needs no outside service at all; (c) **AI players**, which need no network |
| 1.3 | 2-8 players free roam | **Done.** See each other walk, run and drive (smoothed: interpolation and prediction), ride in a friend's car, horn, 3 emotes, 8 preset quick messages, the host's time of day and weather for everyone, clean leaving and lost connections, host can remove a player |
| 1.4 | Safety rules | **Kept.** Invite-only, no lobbies or strangers, no typed text ever sent (presets only), host can remove, nicknames only (filtered), no personal data |
| 1.5 | Security | No network use at all until Host or Join (tested). In Mini and Light nothing else changes. The Windows app's security policy gains exactly the five default trackers' `wss://` addresses; its page-to-app bridge (IPC) is **unchanged** |
| 1.6 | STUN (owner: on by default) | **Done.** On by default, three free public servers, only after Host or Join, a setting turns it off |
| 1.7 | AI players (owner's addition) | **Done.** Codes like `AI-MIA-6-K7Q2`: same code, same city, time, weather and AI line-up. Six personalities, skill levels, human-like mistakes. They drive, race, do stunts, walk, wave, send quick messages, give rides, and come and go. Marked "AI". Mini takes at most 3. Can mix with real players |
| 1.8 | Free-forever internet (owner) | **Done without any account** (1.2 a). The Cloudflare Worker option is kept as code only, **off and not deployed** (the owner's later decision); its setup guide is in `server/cloudflare/README.md`. The Cloudflare credential was not requested |
| 1.9 | Optional signalling server script | `server/signal.mjs` (Node built-ins only), documented in `server/README.md`, tested, not deployed, not used by the game unless the game is built with its address |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | Let friends play together whichever edition each has, with no cost and nothing to set up |
| 2.2 | Scope | `web/src/net/` (new: protocol, codes, peer, session, interp, roomcode, tracker, signal), `web/src/game/multiplayer.js` and `aiplayers.js` (new), one line each in `game.js` and `people.js`, `web/build.mjs` (`--signal-url`), the Windows app's CSP (`desktop/main.js`, `desktop/build-app.mjs`), `server/` (new), tests |
| 2.3 | Out of scope | Co-op missions with real players, shared traffic and police, shooting or crashing into each other, voice chat, free text |
| 2.4 | Assumption | Chrome, Edge, or the Windows app (all Chromium). Firefox and Safari not tested **(Needs Discussion)** |
| 2.5 | Constraint | No new npm packages; original content; no `unsafe-eval`; no AI model names anywhere |
| 2.6 | Found and fixed | `game.js` used `SPECS` when continuing a saved game without importing it, so **Continue** threw an error ("SPECS is not defined"). This was already on `main` (round 28's save fallback); the reload test found it. One import line fixes it (commit 33ec582) |
| 2.7 | Test machine | No graphics card (software drawing, 5-10 frames a second), so movement checks allow for slow frames. Light here is built without its texture pack (the asset files are not on this machine): the code is the same as the shipped Light |

## 3.0 How two people play together (step by step)

### 3.1 With a room code (easiest; needs the internet, no account)

| Step | Host | Friend |
| --- | --- | --- |
| 1 | Start the game, press **Esc**, then **Multiplayer** | Start the game, press **Esc**, then **Multiplayer** |
| 2 | Type a nickname (not your real name), press **Host a session** | Type a nickname |
| 3 | A **room code** appears, like `K7M-42Q`. Tell it to your friend (say it, or send it) | |
| 4 | | Press **Join a session**, type the room code, press **Join room** |
| 5 | Wait a few seconds: "Comet joined" | "Connected to Sky's session, same network" (or "over the internet") |
| 6 | Press **Back to the game**. Up to 7 friends can use the same room code | Press **Back to the game** |

### 3.2 With an invite code (no outside service at all; same Wi-Fi, or with STUN)

| Step | Host | Friend |
| --- | --- | --- |
| 1 | Multiplayer, **Host a session**, **Invite a player**, **Copy** | |
| 2 | Send the invite code (message app, e-mail, or show the screen) | Multiplayer, **Join a session**, paste it under "Paste the host's invite code", **Make my answer code**, **Copy** |
| 3 | | Send the answer code back |
| 4 | Paste it under "Paste the answer code", press **Connect** | Connected |
| 5 | One invite per friend: press **Invite a player** again for the next one | |

### 3.3 With AI players (no network at all)

| Step | What |
| --- | --- |
| 1 | Esc, **Multiplayer**, under "Play with AI players" type a code like `AI-MIA-6-K7Q2`, or press **New code**, then **Load** |
| 2 | The AI players join over a few seconds. Share the code: a friend who loads it gets the same city, time, weather and line-up |
| 3 | You can also host a session and load an AI code: your friends then see the AI players too |

### 3.4 In the game

| Key | What it does |
| --- | --- |
| F next to a friend's (or an AI player's) car | Ride along as a passenger; F again to get out |
| F4 | Quick messages: 1 Follow me, 2 Wait here, 3 Nice driving, 4 Race you, 5 Let's go, 6 Thanks, 7 On my way, 8 Help; emotes: 9 wave, 0 dance, - cheer |
| H | Horn (others hear it) |
| Esc, Multiplayer | The player list, Remove (host), Leave session |

## 4.0 What was built

| # | Piece | File |
| --- | --- | --- |
| 4.1 | Messages, version, checks on everything that arrives (shape, numbers on the map, size, rate), nickname filter, preset messages and emotes | `net/protocol.js` |
| 4.2 | Invite and answer codes: the connection note packed to about 120 characters (with STUN about 150), version inside; a longer fallback | `net/codes.js` |
| 4.3 | One connection: a reliable channel (events) and a fast one (positions); the connection type (same network, internet, relay) | `net/peer.js` |
| 4.4 | The session: host and joiners (a star), relaying, removing, time-outs, AI players as session players | `net/session.js` |
| 4.5 | Smoothing: about 0.11 s behind, sliding between updates, carrying on for up to 0.35 s when updates are late | `net/interp.js` |
| 4.6 | Room codes: the meeting place (a hash), the key (PBKDF2), sealing (AES-GCM, 10-minute expiry) | `net/roomcode.js` |
| 4.7 | Meeting on public trackers, several at once | `net/tracker.js` |
| 4.8 | Optional room server client (only when built with `--signal-url`) | `net/signal.js` |
| 4.9 | The Multiplayer screen, friends' figures and cars, name tags, riding along, quick panel, the host's clock and weather | `game/multiplayer.js` |
| 4.10 | AI players | `game/aiplayers.js` |
| 4.11 | Room server (Node) and its test; Cloudflare Worker, settings and setup guide (not deployed) | `server/signal.mjs`, `server/signal.test.mjs`, `server/cloudflare/` |

## 5.0 Test results

| # | Test | Result |
| --- | --- | --- |
| 5.1 | `r30codes.test.mjs`: codes and message checks | 9 of 9 passed |
| 5.2 | `r30multiplayer.mjs`: two browsers, **Light hosting, Mini joining**, invite codes through the real screen | **passed, 28 of 28 checks**: connected through the screens with 119-character codes; each sees the other's car where it is (0.00-0.06 m); the joiner sees the host drive 27 m in 6 s, at worst 4.5 m behind; the host sees the joiner walk (within 0.7 m); quick message, wave, the host's clock (20.5 h) and weather (rain) reach the joiner; the joiner rides along (the car moved 25.7 m, the passenger with it); removed by the host, both sides clean; a code from another version refused before any connection; no web request at all |
| 5.3 | `r30tracker.mjs`: two browsers, room code through a fake tracker in the test | passed: joined in 4.3 s, "same network", the tracker carried 2 notes and could read none |
| 5.4 | `r30tracker.mjs` live (`NH_LIVE=1`): the **real public trackers** and STUN, Light hosting, Mini joining | **passed**: joined in 5.1 s, the answer came through tracker.openwebtorrent.com; reachable from this machine: tracker.openwebtorrent.com, tracker.webtorrent.dev, tracker.novage.com.ua; not reachable: tracker.btorrent.xyz, tracker.files.fm (refused by this test machine's network, may work elsewhere). Shown as "same network" because both browsers ran on one machine |
| 5.5 | `r30ai.mjs`: AI code with 6 players (lite build) | passed: 6 joined, 6 of 6 moved, 6 drove (10-14 m/s), a helper gave a ride (26.5 m), quick messages and an emote arrived, same code gave the same line-up, no network used |
| 5.6 | `r30ai.mjs` on Mini | **passed**: the Mini cap of 3 AI players applied (the code asks for 6), 3 of 3 moved and drove, a helper gave a 38.5 m ride, 3 quick messages, a wave and 2 horns arrived, same code same line-up, **no network at all** (an AI session now opens no room until the player asks for one) |
| 5.7 | `r30room.mjs`: room code through `server/signal.mjs` | passed |
| 5.8 | `server/signal.test.mjs` | passed |
| 5.9 | `boot` (Mini, Light), `firstdrive` (Mini, 30 s), `r25crash` (Mini), `reload` (Mini) | **passed**: boot on Mini (29 s to the title) and Light (30 s); firstdrive on Mini (warm drive: no frame over 50 ms, no new shader); r25crash on Mini; reload on Mini (passed after the fix in 2.6: before it, Continue threw) |
| 5.10 | No network use when multiplayer is not used | passed in every two-browser test: no request, no WebRTC object, no WebSocket |

## 6.0 Pictures (`web/test/shots/r30multiplayer/`)

| File | What it shows |
| --- | --- |
| `01-host-invite.png` | The host's screen with an invite code and Copy |
| `02-joiner-answer.png` | The joiner's answer code |
| `03-host-list.png` | The session list: the host (Light) and the joiner (Mini), Remove |
| `04-host-sees-joiner-car.png` | The host's view: the friend's car beside, with the name tag "Comet" |
| `05-joiner-sees-host-car.png` | The joiner's view (Mini): the host's car |
| `06-joiner-watches-host-drive.png` | The joiner watching the host drive away |
| `07-two-players-on-foot.png` | The two players standing together |
| `08-quick-panel.png` | The F4 panel |
| `09-quick-message.png` | "Nice driving!" over the friend's head |
| `10-joiner-riding.png` | The joiner riding in the host's car |
| `11-ai-players.png`, `12-ai-list.png`, `13-riding-with-ai.png` | The street just after an AI code loads (the AI players arrive from 60-220 m away, so none is in this first view), the player list with the AI marks, a ride with an AI helper |
| `14-joined-by-room-code.png` | Joined through the optional room server |
| `15-room-code.png`, `16-joined-by-room-code.png` | A room code on the host's screen; joined by it (fake tracker) |
| `16-room-code-live.png`, `17-joined-live.png` | The same through the real public trackers (from the live run before the last build) |

## 7.0 What is synchronised

| # | Thing | How |
| --- | --- | --- |
| 7.1 | Players: position, heading, speed, walking, running, jumping, swimming, knocked down | 15 updates a second (Mini 10), smoothed |
| 7.2 | Cars players drive: model, paint, wheels; position, turn, speed, steering, lights, brake, horn, damage level | A copy of the car is moved (no physics on the other side); the friend sits at the wheel |
| 7.3 | Passengers, horn, emotes, quick messages | Reliable channel |
| 7.4 | Time of day and weather | The host's, every 2 s; a joiner's own come back on leaving |
| 7.5 | Kept local | Traffic, pedestrians, police, money, saves, dents and glass (design 7.2) |

## 8.0 Honest limits

| # | Limit | What happens |
| --- | --- | --- |
| 8.1 | **Public trackers can disappear.** They are run by volunteers | The game tries five at once and the list is editable (Multiplayer screen, "Meeting services"). If none answers, the screen says so, and the invite code and AI players still work |
| 8.2 | **Strict networks** (many school Wi-Fi networks, some phones' hotspots) block direct connections | Without a relay (TURN) they cannot be crossed. Players then use an invite code on a network that allows it, or play with **AI players**. A relay exists only in the optional Cloudflare Worker, which is off **(Needs Discussion)** |
| 8.3 | No company can promise a free service forever | Nothing in the game depends on a paid service; when one layer goes, the others keep working |
| 8.4 | Room codes have 30 bits | Someone recording a tracker could try every code offline and read an old connection note (a network address); they cannot join a session without the code. Acceptable for invite-only play **(Needs Discussion)** |
| 8.5 | Each game reports its own position | A modified game could cheat; the host drops impossible jumps (design 6.9) |
| 8.6 | Cars pass through each other; players cannot shoot each other | Design 10.6 **(Needs Discussion)** |
| 8.7 | Friends on bikes, boats or aircraft show as a name tag only | Their vehicle is not drawn yet **(Needs Discussion)** |
| 8.8 | Passengers are not drawn in the seat | They ride hidden; the driver's figure is drawn |
| 8.9 | AI players do pretend jobs, not the game's real missions | Design 10.11 **(Needs Discussion)** |
| 8.10 | A tracker a player adds by hand is refused by the Windows app's security policy | Only the five default ones are allowed there **(Needs Discussion)** |
| 8.11 | Not tested on real school laptops or a school network | **(Needs Discussion)**: please try two Latitude 3190s on the school Wi-Fi with a room code, then with an invite code |

## 9.0 Open questions

| # | Question |
| --- | --- |
| 9.1 | Keep the "AI" mark on AI players **(Needs Discussion)** |
| 9.2 | Test at one school (8.11) **(Needs Discussion)** |
| 9.3 | Whether to ever switch on a relay (Cloudflare TURN; card requirement not confirmed) **(Needs Discussion)** |
| 9.4 | The nickname word list (a short built-in list now) **(Needs Discussion)** |
| 9.5 | Co-op missions, bumping cars, drawing bikes and aircraft for friends (Phase 4) **(Needs Discussion)** |
