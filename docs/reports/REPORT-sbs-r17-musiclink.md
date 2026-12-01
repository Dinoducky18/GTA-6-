# SBS - Sandbox Simulator, Round 17: "Play a link"

Branch: `sbs-r17-musiclink` · Owner's request: *"paste the link into the game and make it play there"*

---

## 1.0 Purpose

| # | Item | Detail |
| --- | --- | --- |
| 1.1 | What it does | You copy a music link (Spotify, YouTube, YouTube Music, SoundCloud, or a direct audio file) and paste it into the game. It plays inside the game, in a small "Now playing" card, using the music service's own official player. |
| 1.2 | Why | The owner's number one priority: listen to your own music while playing, without leaving the game. |
| 1.3 | Result in one line | Spotify and SoundCloud play from the game file as it is today (double-clicked, `file://`). YouTube plays only when the game is opened from a website (for example GitHub Pages); from the file, YouTube itself refuses, and the card says so clearly and offers "Open on YouTube". |

## 2.0 Scope

| # | In scope (done) | Notes |
| --- | --- | --- |
| 2.1 | Paste with **Ctrl+V** anywhere while the **phone** or the **pause menu** is open | Ctrl+V during normal play does nothing (so it never surprises you). |
| 2.2 | Phone, Spotify app: **Play a link** | A box to paste or type into, plus the **Recent links** list (last 10). Replaces the old "Paste a Spotify link". |
| 2.3 | **Settings → My Music → Play a link** | The same box and recent list (also reachable from the pause menu's Settings). |
| 2.4 | New car radio station **"Link"** | The 14th station, after My Music. While a link plays, the radio is on "Link", so it keeps playing in cars. |
| 2.5 | "Now playing" card | Service name, title, the service's own player, play/pause, next/previous (where the service allows), volume (where the service allows), "Open on YouTube / in Spotify / in browser", minimise to a thin strip, close. |
| 2.6 | Recent links | Last 10, kept in the browser (localStorage `sbs.links.recent`), listed in the phone and in Settings. Old Spotify links from round 6 are carried over once. |
| 2.7 | All editions | Full, Light, Mini (Mini: Ctrl+V and Settings; its phone has no Spotify app). |
| 2.8 | Test and report | `web/test/musiclink.mjs` (new), this report, README section "Play a link". |

| # | Out of scope | Why |
| --- | --- | --- |
| 2.9 | Downloading, recording or converting any stream | Not allowed by the services' terms; not done anywhere. |
| 2.10 | Logging in to Spotify / YouTube from inside the game | Each service handles its own login in its own player. |
| 2.11 | Changes to `render/` or `world/` files | Other sessions work there; not touched. |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | The game is usually opened as a local file in Chrome or Edge; it may later be hosted on GitHub Pages (https). |
| 3.2 | The computer has an internet connection when a link is played (the music comes from the service). |
| 3.3 | For full-length Spotify songs, the person is logged in to Spotify in the same browser (otherwise Spotify gives 30-second previews; the card says so). |
| 3.4 | "Respect the game's volume" means master volume × Music volume, as the game's radio does. |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | **YouTube refuses pages with no web address** (error 153, "video player configuration error"). A file opened from your computer has no address. | From the file, YouTube cannot play inside the game. We tried every option YouTube offers (see 6.3); none works from a file. On a website it works. |
| 4.2 | Spotify's player has its own volume and no "next track" command for others to call. | Spotify shows play/pause on our card; volume and skipping are inside Spotify's own player. |
| 4.3 | The services' players must stay visible (their terms). | Minimised mode keeps the player visible as a small thumbnail in the strip; it is never hidden while playing. |
| 4.4 | While you drive, the game captures the mouse (pointer lock). | To click the card, open the phone (T) or pause (Esc). The phone's Spotify app also has pause / minimise / stop for the link. |
| 4.5 | Clicking inside a service's player moves keyboard focus into it. | Click the game again to get the controls back (normal browser behaviour). |
| 4.6 | A direct audio file can only go through the game's sound effects (car radio speakers, ducking) if its website allows it (CORS). | Otherwise it still plays, just "plainly"; the card says which. |

## 5.0 How to use it (for the player)

| # | Step | What happens |
| --- | --- | --- |
| 5.1 | Copy a link in your browser (Share → Copy link, or the address bar). | |
| 5.2 | In the game press **T** (phone) or **Esc** (pause menu), then **Ctrl+V**. | The "Now playing" card appears at the top left and the music starts. The radio switches to "Link". |
| 5.3 | Or: phone → **Spotify** → **Play a link** → paste into the box → **Play** (or Enter). | Same. The recent links are listed below the box. |
| 5.4 | Or: **Settings → My Music → Play a link**. | Same box and list. |
| 5.5 | Close the phone / menu and play. | The music keeps going. Getting into a car keeps it playing. |
| 5.6 | Change the car radio (`,` `.`) away from "Link". | The link pauses; the game's station plays. Tune back to "Link" and the link carries on. |
| 5.7 | Minimise (the `▁` button) or close (`✕`). | Minimise: a thin strip. Close: the player is removed completely and your previous radio station comes back. |

## 6.0 What each service can and can't do

### 6.1 From the game file (double-clicked, `file://`) vs. from a website

These were **actually played** in this session against the real services (headless Chrome, `web/test/musiclink.mjs` part 3, results in `web/test/shots/musiclink/real.txt`).

| # | Service | From the file (`file://`) | From a website (tested on http://localhost, same as GitHub Pages) |
| --- | --- | --- | --- |
| 6.1.1 | Spotify | **Plays** (30-second preview without a Spotify login; full songs when logged in) | **Plays** (same rule) |
| 6.1.2 | YouTube / YouTube Music | **Does not play** — YouTube error 153. Card shows the explanation + "Open on YouTube" | **Plays**, with the video's title |
| 6.1.3 | SoundCloud | **Plays**, with title and artist | **Plays** |
| 6.1.4 | Direct audio file (.mp3 etc.) | **Plays** (through the game's sound if the site allows CORS, else plainly) | **Plays** (same) |
| 6.1.5 | Anything else | Friendly message "This link can't be played inside the game" + "Open in browser" | Same |

### 6.2 Controls per service

| # | Service | Official player used | Play / pause | Next / previous | Volume follows the game | Title on the card |
| --- | --- | --- | --- | --- | --- | --- |
| 6.2.1 | Spotify | Spotify iFrame API (falls back to the plain Spotify embed if the API cannot load) | Yes | No (inside Spotify's player) | No (Spotify's own volume) | Yes (Spotify oEmbed) |
| 6.2.2 | YouTube | YouTube IFrame Player API on YouTube's embed | Yes | Yes, in playlists | Yes | Yes |
| 6.2.3 | SoundCloud | SoundCloud Widget + Widget API | Yes | Yes, in playlists (sets) | Yes | Yes (title – artist) |
| 6.2.4 | Audio file | Browser `<audio>` element | Yes | — | Yes (and car-radio sound + ducking when CORS allows) | File name |

### 6.3 YouTube from a file: what was tried

| # | Attempt | Result from `file://` |
| --- | --- | --- |
| 6.3.1 | Plain YouTube API player | Error 153 |
| 6.3.2 | `origin` parameter | Player never connects (origin mismatch) |
| 6.3.3 | `widget_referrer` parameter | Error 153 |
| 6.3.4 | youtube-nocookie.com host | Error 153 |
| 6.3.5 | `referrerpolicy` on the iframe | No effect: a file page has no address to send |
| 6.3.6 | Same page from http://localhost | **Plays** — confirms hosting on a website fixes it |

## 7.0 Business rules

| # | Rule |
| --- | --- |
| 7.1 | Only `http:`, `https:` and `spotify:` links are accepted. Links with a user name or password inside are refused. |
| 7.2 | The link is always rebuilt from its parsed parts (ids checked against strict patterns); the raw pasted text is never put into the page. |
| 7.3 | Only one link plays at a time; pasting a new one replaces the old one. |
| 7.4 | While a link plays: the game's radio stations and My Music are silent; the radio is on "Link". |
| 7.5 | When the link is closed, fails, or a single song ends: the previous radio station and earphone setting come back. |
| 7.6 | Ctrl+V only acts while the phone or the pause menu is open, and never when you are typing in a text box. |
| 7.7 | Recent links: at most 10, newest first; playing one again moves it to the top. |
| 7.8 | Volume for YouTube, SoundCloud and audio files = master × Music × the card's own slider (halved while someone speaks). Checked once a second. |
| 7.9 | Nothing of the player exists until a link is pasted; closing removes everything (card, player, timer, style). |

## 8.0 Error handling

| # | Situation | What the player sees |
| --- | --- | --- |
| 8.1 | Text that is not a link | "That is not a link the game can play…" (card, no player) |
| 8.2 | Web page that is not music | "This link can't be played inside the game." + **Open in browser** |
| 8.3 | YouTube from a file (error 153) | Clear explanation + **Open on YouTube** + note that it works on a website such as GitHub Pages |
| 8.4 | YouTube video not allowed outside YouTube (errors 101/150) | "The owner of this video does not allow it to be played outside YouTube." + Open on YouTube |
| 8.5 | YouTube private / removed (100), bad id (2) | Specific message |
| 8.6 | SoundCloud private / removed | "SoundCloud could not play this link…" |
| 8.7 | Audio file missing or blocked | "This audio file cannot be played (not found, blocked…)" + Open in browser |
| 8.8 | No network / service blocked | After up to 25 s: "…did not load (no network, or … is blocked here)". If the player then starts after all (slow network), the card recovers by itself. If only the service's control script is blocked, its plain player is shown and the card says the controls did not load (the game cannot see inside another site's player to tell whether it is blank). |
| 8.9 | Spotify short links (spotify.link) | Explains to open it and copy the open.spotify.com link instead |
| 8.10 | A service's script cancels its own request when its player is closed | Silently ignored (it is theirs and harmless) |

## 9.0 Security

| # | Measure |
| --- | --- |
| 9.1 | Official embeds and APIs only (Spotify iFrame API + oEmbed, YouTube IFrame Player API, SoundCloud Widget API). Nothing downloaded, recorded or converted. |
| 9.2 | Pasted text → URL parser → strict id patterns. `javascript:`, `data:`, `file:`, `ftp:` and similar are refused (tested). |
| 9.3 | No HTML from user text: every text on the card is set as plain text. "Open in…" links are only ever http(s) links built by the parser, open in a new tab with `noopener noreferrer`. |
| 9.4 | Iframes made by the game: `sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"`, `allow="autoplay; encrypted-media; picture-in-picture"` (+ `fullscreen` for YouTube). Spotify's iframe is made by Spotify's own API (its own allow list). |

## 10.0 Cost (performance)

| # | Item | Cost |
| --- | --- | --- |
| 10.1 | Before any paste | One `paste` listener. No card, no player, no scripts (tested). |
| 10.2 | While a link plays | The service's player (outside the game's drawing loop) and one timer once a second (volume). |
| 10.3 | Per frame | Nothing new allocated; the audio code compares one number (the station) per frame. |
| 10.4 | After close | Everything removed (tested). The services' API scripts stay cached in the page once loaded (small, so the next link starts faster). |

## 11.0 Files changed

| # | File | Change |
| --- | --- | --- |
| 11.1 | `web/src/audio/links.js` (new) | Link detection and parsing; recent links. |
| 11.2 | `web/src/game/linkplayer.js` (new) | The card, the four service players, Ctrl+V, radio hand-over, Settings box. |
| 11.3 | `web/src/audio/radio.js` | The "Link" station; a sound input for audio files. |
| 11.4 | `web/src/audio/audio.js` | Radio HUD text for "Link"; tells the link player when the station changes. |
| 11.5 | `web/src/game/phone/spotify.js` | "Play a link" screen and Now-playing rows (replaces "Paste a Spotify link"). |
| 11.6 | `web/src/game/phone/mymusic_ui.js` | "Every car plays My Music" no longer interrupts a playing link. |
| 11.7 | `web/src/game/phone.js` | Installs the link player. |
| 11.8 | `web/src/game/phone/embed.js` | Removed (replaced by the link player). |
| 11.9 | `web/src/ui/soundtest.js` | Skips the "Link" station in the sound test. |
| 11.10 | `web/test/musiclink.mjs` (new), `web/test/mymusic.mjs` | New test; My Music test updated to the new player. |
| 11.11 | `web/README.md` | Section "Play a link", station table, test table. |

## 12.0 Tests

### 12.1 Results

All runs: headless Chromium in this cloud container, one browser at a time, `NH_HTML=<file> timeout 2400 node web/test/<test>.mjs`. Exit code 0 = passed.

| # | Test | Edition / file | Exit code | Result |
| --- | --- | --- | --- | --- |
| 12.1.1 | `musiclink.mjs` (new) | lite | **0** | 120 checks passed, 0 failed (47 link shapes, 13 refused inputs, the game with mocked and blocked services, real services) |
| 12.1.2 | `boot.mjs` | Full (`SBS-SandboxSimulator.html`) | **0** | passed |
| 12.1.3 | `boot.mjs` | Light | **0** | passed |
| 12.1.4 | `boot.mjs` | Mini | **0** | passed |
| 12.1.5 | `reload.mjs` | lite | **0** | passed |
| 12.1.6 | `stores.mjs` | lite | **0** | passed |
| 12.1.7 | `minigun.mjs` | lite | **0** | passed |
| 12.1.8 | `mini.mjs` | Mini | **0** | passed |
| 12.1.9 | `phone.mjs` | lite | 1 | 5 failures (messages, waypoint, cab prompt, ride). **Already failing on `main`**: the same test on an unchanged `main` build failed 8 checks, including all 5. Not caused by this round. (Needs Discussion) |
| 12.1.10 | `mymusic.mjs` (updated) | lite | 1 | 1 failure: "after switching characters it plays on". **Already failing on `main`** (same check failed there, plus 2 more). The new Spotify-link part of this test passed. (Needs Discussion) |

Note: one earlier background wrapper running the suite was stopped by the session's 30-minute limit; every test above was then re-run on its own to completion, and the exit codes shown are from those complete runs.

### 12.2 What `musiclink.mjs` checks

| # | Part | Checks |
| --- | --- | --- |
| 12.2.1 | Parser (Node) | 47 link shapes across all services (track/album/playlist/artist/episode/show, spotify: URIs, youtu.be, shorts, live, embed, playlists, YouTube Music, SoundCloud tracks/sets/users/private/short links, audio files), 13 bad or unsafe inputs refused, encoding of quotes, recent links (10 max, migration, broken storage). |
| 12.2.2 | Game, services mocked | Nothing made before paste; Ctrl+V (phone / pause menu / neither); Spotify (preview hint, pause/play); YouTube (title, official embed URL, sandbox, volume from settings, slider, playlist next/prev, errors 153 and 150); SoundCloud (title, volume, next, error); audio file with CORS (sound measured on the game's music bus, silent at Music 0) and without CORS (plays plainly, real local server); missing file; Content-Type detection; unsupported page; bad text; `javascript:` refused; Link station (tune away pauses, back resumes, in a car keeps playing, given back on close); minimise; close removes everything; phone screen (typing stays in the box, Enter plays, recent link plays); Settings box; 10 recent links over a reload. |
| 12.2.3 | Services blocked | Every request refused: no page errors, the card says it did not load (or shows the plain embed). |
| 12.2.4 | Real services | Spotify, YouTube and SoundCloud actually played from the file and from http://localhost (table 6.1). |

## 13.0 Open questions

| # | Question | Flag |
| --- | --- | --- |
| 13.1 | YouTube from the game file is impossible (YouTube's rule). Do you want to publish the game on **GitHub Pages** so YouTube works? It needs no code change. | (Needs Discussion) |
| 13.2 | YouTube's terms ask for a player of at least 200 × 200 pixels. The full card meets this; the minimised strip shows a 120 × 80 thumbnail. Keep the strip, or make YouTube's minimised size larger? | (Needs Discussion) |
| 13.3 | Should the link keep playing while the pause menu is open (current behaviour), or pause with the game? | (Needs Discussion) |
| 13.4 | Card position: top left, under the FPS meter area. Move it (e.g. above the minimap) if it covers something you use? | (Needs Discussion) |
| 13.5 | `phone.mjs` and `mymusic.mjs` have failures that also happen on `main` (12.1.9, 12.1.10). Should a separate round look at them? | (Needs Discussion) |
| 13.6 | Spotify full songs need a Spotify login in the same browser; Spotify Premium may be required for full playback in embeds. Acceptable? | (Needs Discussion) |
