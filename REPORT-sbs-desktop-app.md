# REPORT: SBS - Sandbox Simulator as a Windows desktop app

Branch `sbs-desktop-app` · Folder `desktop/` · Electron 45.3.4 (Chromium 156, V8 15.6) · 2026-12-01

## 1.0 Summary

| # | Item | Result |
| --- | --- | --- |
| 1.1 | What was built | A real Windows program, **SBS - Sandbox Simulator**, that runs the game in its own window with its own built-in browser engine. Edge and its "Enhance your security on the web" (Strict) setting do not affect it. |
| 1.2 | Speed | The JavaScript JIT is on. A test loop ran in **174 ms with the JIT** and **1,198 ms without it** (about 7× slower), which is roughly what Strict mode in Edge costs. |
| 1.3 | Download | `SBS-Sandbox-Simulator-win-x64.zip`: **249.2 MB** (237.7 MiB; 249,247,425 bytes in the last build). Extract it, then double-click `SBS-Sandbox-Simulator.exe`. Nothing to install. |
| 1.4 | Editions | Full, Light and Mini are all in the one download. You choose in a launcher window. |
| 1.5 | Tests | **26 of 26 passed** on Linux, run headless on the real packaged app (section 9.0). The Windows `.exe` itself could not be run here (see 9.3). |
| 1.6 | Where the zip is | Not pushed: it is over GitHub's 100 MB per-file limit. Rebuild it with `node desktop/build-app.mjs` (section 6.0). |
| 1.7 | Not done | NSIS installer (needs Wine, which crashes in this build container). Full-length Spotify songs (needs Widevine, section 8.0). |
| 1.8 | Smoothness tuning | Added on request (section 13.0): dedicated GPU, Direct3D 11, fewer Chromium extras, a larger young generation for garbage collection, display kept awake and higher priority while playing, an optional unlimited frame rate, persistent shader and code caches, and a Performance section in the launcher. The **second start of each edition is about twice as fast** as the first (shader cache). |

## 2.0 Purpose

The owner keeps Microsoft Edge's "Enhance your security on the web" in **Strict** mode. That mode turns off
the JavaScript "JIT" (the part of the browser that turns game code into fast machine code), so the game
runs 2 to 4 times slower in Edge. The owner does not want to lower Edge's security. A separate desktop app
has its own copy of the browser engine with the JIT on, so the game runs at full speed and Edge stays as
it is.

## 3.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 3.1 | Windows x64 portable app (zip) with launcher, icon and remembered settings | macOS build |
| 3.2 | A Linux x64 build, used for the automated tests | Code signing (needs a paid certificate) |
| 3.3 | All three editions inside one app, each with its own saves | Auto-updater (deliberately left out) |
| 3.4 | Security hardening (section 7.0) | Changes to the game itself (`web/` is untouched) |
| 3.5 | Music embeds (Spotify, YouTube, SoundCloud) in iframes, and their official player-API scripts (on by default) | Widevine / full-length Spotify playback |
| 3.6 | One-command build script and README | NSIS installer (section 11.0, item 11.1) |

## 4.0 Assumptions

| # | Assumption |
| --- | --- |
| 4.1 | The owner's PC runs Windows 10 or 11, 64-bit, with a graphics card that supports WebGL 2 (any PC from about the last 10 years). |
| 4.2 | The owner can extract a zip and accept the one-time "Windows protected your PC" warning. |
| 4.3 | Saves made in the browser version stay in the browser. They are not moved into the app automatically; the game's own Export/Import of save files moves them (section 5.3). |
| 4.4 | Your parent session rebuilds the zip with `node desktop/build-app.mjs` on a machine with internet access. |

## 5.0 How to install and run it (for the owner)

### 5.1 First start

| Step | What you do | What you see |
| --- | --- | --- |
| 1 | Download `SBS-Sandbox-Simulator-win-x64.zip`. | A 249 MB file in Downloads. |
| 2 | Right-click it → **Extract All…** → **Extract**. | A folder `SBS-Sandbox-Simulator-win-x64`. |
| 3 | Open the folder and double-click **SBS-Sandbox-Simulator.exe** (the blue "SBS" icon). | |
| 4 | If Windows shows **"Windows protected your PC"**, click **More info**, then **Run anyway**. This happens only the first time, because the app is not signed with a paid certificate. | The launcher window opens. |
| 5 | Click **Full**, **Light** or **Mini**, then **Play** (or double-click the card). | The game's title screen, in the same window. |

### 5.2 The launcher

| Edition | Hint shown | Size inside the app |
| --- | --- | --- |
| Full | For computers with 16 GB of memory or more | 109.2 MB |
| Light | For computers with 8 GB of memory | 25.7 MB |
| Mini | For laptops with 4 GB of memory | 14.0 MB |

| Feature | How it works |
| --- | --- |
| Remembers the last choice | The last edition you played is selected next time. |
| Start straight into it | Tick **"Start straight into this edition next time"**. Next time a 3-second countdown appears with a **Stay on the launcher** button, then the game starts. |
| Back to the launcher | **Ctrl+Shift+L** at any time (the game autosaves first, as it does when you close a browser tab). |
| Full screen | **F11** or **Alt+Enter**. |
| Window | Resizable. Size, position, maximised and full-screen state are remembered. No browser menus or address bar. |

### 5.3 Where saves are kept

| Item | Detail |
| --- | --- |
| Location | `%APPDATA%\SBS - Sandbox Simulator` (your user profile), **not** inside the extracted folder. Deleting or replacing the folder keeps your saves. |
| Separate per edition | Full, Light and Mini each have their own saves, as in the browser (each edition is its own "site" inside the app: `app://full`, `app://light`, `app://mini`). |
| Survive restarts | Yes, tested: the game's settings, its autosave and IndexedDB data (where My Music is kept) are still there after closing and reopening the app. Save slots use the same storage. |
| Moving saves from the browser | In the browser game: Pause → Save → Export to a file. In the app: Import that file. |
| Launcher settings | `sbs-desktop.json` in the same folder. |

## 6.0 How it is built (for your parent session)

| # | Step | Command |
| --- | --- | --- |
| 6.1 | Install the build tools (once) | `cd desktop && npm ci && cd ..` |
| 6.2 | Build everything and zip it | `node desktop/build-app.mjs` |
| 6.3 | Output | `desktop/out/SBS-Sandbox-Simulator-win-x64.zip` and the unzipped folder next to it |
| 6.4 | Time | About 20 minutes the first time (downloading and converting the Full edition's assets), then about 1 minute |
| 6.5 | Linux build and tests | `node desktop/build-app.mjs --platform linux --test-hooks --no-zip` then `node desktop/test/run-tests.mjs` |

What `build-app.mjs` does:

| # | Stage | Detail |
| --- | --- | --- |
| 6.6 | Build missing editions | Runs `web/tools/fetch_assets.mjs --profile full` / `--profile small` and `web/build.mjs` (plain, `--light`, `--mini`) only for editions missing from `web/dist`. `--rebuild` forces this; `--no-build` skips it. |
| 6.7 | Stage | Copies `main.js`, `preload.js`, the launcher and the three game files (`game/full.html`, `light.html`, `mini.html`), and records the SHA-256 fingerprint of each game file's own code for the security policy. |
| 6.8 | Package | `@electron/packager` 20.3.1, Windows x64, everything in `resources/app.asar`, icon and version details written into the `.exe` (no Wine needed). |
| 6.9 | Harden | Flips the Electron "fuses" (section 7.4). |
| 6.10 | Zip | `SBS-Sandbox-Simulator-win-x64.zip`, with a `READ ME FIRST.txt` beside the `.exe`. |

Network hosts needed for a build: `registry.npmjs.org`, `github.com` plus its download host for the
Electron binary (`objects.githubusercontent.com` / `release-assets.githubusercontent.com`), and the CC0
asset sources (`api.polyhaven.com`, `dl.polyhaven.org`, `ambientcg.com`). None were blocked here; the
official Electron Windows binary downloaded directly from GitHub.

## 7.0 Security settings

### 7.1 Inside the window

| Setting | Value | Plain meaning |
| --- | --- | --- |
| contextIsolation | On | The game's code and the app's code live in separate worlds. |
| nodeIntegration | Off | The game cannot touch files or run programs. Tested: `require` and `process` are undefined in the page. |
| sandbox | On | Chromium's sandbox (the same protection browser tabs get) is on for the game. |
| DevTools | Off in the packaged app | Tested: Ctrl+Shift+I, F12 and a direct call to open DevTools do nothing. |
| Menus | None | No reload, no "View source", no developer menu. Ctrl+R and F5 do nothing. |
| Permissions | Only pointer lock (mouse look), full screen, clipboard write | Camera, microphone, location, notifications, USB and screen capture are refused. |
| Spell checker | Off | Otherwise Chromium downloads dictionaries from Google at startup. Tested: the app makes **no network requests at all** unless a music link is played. |
| Downloads | Only from the game's own pages, only blob:/data: files | Exported saves and photos open a Windows "Save as" box. |

### 7.2 Where the app may go

| Rule | Detail | Tested |
| --- | --- | --- |
| Custom secure protocol | Every page comes from `app://…` (`protocol.handle`), never `file://`. Only the app's own files can be served; `..` tricks return "not found". | Yes (11 URLs) |
| No navigation away | The window cannot be sent to a website or to `file://`. | Yes |
| External links | http/https links (e.g. "Open on YouTube") open in your default browser via `shell.openExternal`. Any other kind of link is ignored. | Yes (blocked in the window; handing the link to the browser is switched off in test mode) |
| No new windows | Pop-ups are always refused. | Yes |
| No other origins | One edition cannot read another's files or saves. | Yes |

### 7.3 Content Security Policy (what code may run)

| Directive | Game pages |
| --- | --- |
| script-src | The game's own code (inline parts pinned by SHA-256 fingerprint, the main script from `app://<edition>/game.js`), `blob:` workers and WebAssembly, and **exactly** the official music player-API scripts: `https://www.youtube.com/iframe_api`, `https://www.youtube.com/s/player/`, `https://open.spotify.com/embed/iframe-api/`, `https://embed-cdn.spotifycdn.com/_next/static/`, `https://w.soundcloud.com/player/api.js`. Plus `'unsafe-eval'`, because Spotify's API script needs it (8.12). No other remote script. |
| frame-src | Only `https://open.spotify.com`, `https://www.youtube.com`, `https://www.youtube-nocookie.com`, `https://w.soundcloud.com` |
| img-src | The app itself plus the embeds' picture servers (`*.scdn.co`, `*.spotifycdn.com`, `*.ytimg.com`, `*.sndcdn.com`) |
| media-src | The app itself plus any https audio file (the game's "play an audio-file link"; sound only, never code) |
| connect-src | The app itself only (the page cannot send data anywhere) |
| object-src, base-uri, form-action, frame-ancestors | None |

| Special case | What was done |
| --- | --- |
| The Full edition's texture decoder | The game decodes its compressed textures and models in a background worker that needs `eval`. Allowing `eval` for the whole game would weaken it, so the packaging script starts that one worker from `app://full/codec-worker.js` with its **own** policy: `eval` allowed inside that worker only, which has no page access and no network (`connect-src 'none'`). The game files in `web/` are not changed; the swap happens on the copy inside the app. (The page now allows `eval` anyway for Spotify's API script, 8.12; the separate worker keeps the decoder working when that is turned off with `--no-spotify-eval`.) Tested: Full loads its photographic textures (`pbrReady: true`). |
| The launcher | Even stricter: only its own script and stylesheet. |

### 7.4 Electron "fuses" (switches burned into the .exe)

| Fuse | Setting | Plain meaning |
| --- | --- | --- |
| RunAsNode | Disabled | The .exe cannot be misused as a general script runner. |
| EnableNodeOptionsEnvironmentVariable | Disabled | Settings planted in environment variables are ignored. |
| EnableNodeCliInspectArguments | Disabled | No debugger can be attached from the command line. |
| OnlyLoadAppFromAsar | Enabled | Only the packaged app runs, not loose files dropped next to it. |
| EnableCookieEncryption | Enabled | Stored cookies (only the embeds set any) are encrypted with Windows' own protection. |
| GrantFileProtocolExtraPrivileges | Disabled | `file://` gets no special powers. |
| EnableEmbeddedAsarIntegrityValidation | Left disabled | See 11.3 (Needs Discussion). |

### 7.5 Not included, on purpose

| Item | Why |
| --- | --- |
| Auto-updater | Never downloads or runs anything new by itself. A new version means downloading a new zip. |
| Remote code | Only the music services' players inside their iframes, and their official player-API scripts in the game page (8.12). |

## 8.0 What works and what does not

| # | Feature | Status | Note |
| --- | --- | --- | --- |
| 8.1 | All three editions reach the title screen | Works | Tested; Full and Light load their photographic textures. |
| 8.2 | Playing, saving, loading | Works | Tested: the game's own autosave, written when the app closes mid-game, is there after a restart. |
| 8.3 | Mouse look, full screen, keyboard | Works | Pointer lock allowed; F11 tested. |
| 8.4 | Export / import of saves and photos | Works | Windows "Save as" box. |
| 8.5 | Spotify embed | **Previews only (30 seconds)** | Tested: the embed loads and shows "Preview". Stock Electron has **no Widevine** (the copy-protection module Spotify needs for full songs), so Spotify plays previews even if you log in. |
| 8.6 | YouTube embed | Works | Tested: loads without YouTube's "Error 153". The app tells YouTube who is embedding (YouTube's rule for apps), something a page opened as a file cannot do. |
| 8.7 | SoundCloud embed | Works | Tested: the widget loads with the track. |
| 8.8 | "Play a link" player controls (play/pause/volume/next from inside the game) | **Works (default)** | The `sbs-r17-musiclink` branch loads each service's control script (YouTube IFrame API, Spotify iFrame API, SoundCloud Widget API) into the game page. These are **allowed by default**, limited to exactly the official addresses, because the owner's top priority is their Spotify playlist playing in the game. Tested: all three players report "ready" (9.1.21). Build with `--no-music-apis` for plain embeds only. |
| 8.9 | Audio-file links | Plays | Through `<audio>`. The game's check for whether the sound can go through the car radio is blocked (connect-src), so it plays at the game's volume without radio effects. |
| 8.10 | Saves from the browser version | Manual | Export from the browser, import in the app. |

### 8.12 Why the game page allows `eval` (Spotify)

| Item | Detail |
| --- | --- |
| What | Spotify's iFrame API (`open.spotify.com/embed/iframe-api/v1`, which loads `embed-cdn.spotifycdn.com/_next/static/iframe_api.*.js`) is published as a webpack **development** build: every module inside it runs through `eval()`. Without `'unsafe-eval'` the script stops with an EvalError and the game never gets a Spotify controller. |
| Measured | Without it: YouTube ready, SoundCloud ready, Spotify failed. With it: all three ready. |
| What it means | The game page may turn text into code. The game itself never does this, and the page still cannot load scripts from anywhere except the app and the five official addresses, and cannot send data anywhere (connect-src is the app only). |
| How to turn it off | `node desktop/build-app.mjs --no-spotify-eval` (Spotify plays through its plain embed with its own buttons) or `--no-music-apis` (plain embeds for all three). |

### 8.11 Widevine and castlabs' Electron (ECS)

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Stock Electron (used) | Official builds from GitHub, smaller, no extra accounts | Spotify plays previews only | **Used** |
| castlabs "Electron for Content Security" (ECS) | Includes Widevine, so Spotify could play full songs for logged-in Premium users | Needs a castlabs account and their EVS signing service at build time; for distributing Widevine, Google's licence terms apply; a third-party build of Electron; not reachable from this container without more hosts and an account | Not used. Possible later (11.4) |

## 9.0 Tests

### 9.1 Automated tests on the packaged Linux app

Command: `node desktop/test/run-tests.mjs` (26 checks; each step starts the real packaged app under `xvfb-run`; all
steps share one fresh user profile, so later steps see what earlier ones saved). **Runner exit code: 0.**

| # | Test | What it checks | Exit code | Result |
| --- | --- | --- | --- | --- |
| 9.1.1 | protocol | `app://` serves the launcher and the game (200, CSP header); `..` tricks, unknown hosts and unknown files give 404 | 0 | Pass |
| 9.1.2 | launcher | The launcher appears: title, 3 editions with their hints and sizes, one selected; no Node in the page | 0 | Pass |
| 9.1.3 | jit | A number-crunching loop: 174 ms | 0 | Pass |
| 9.1.4 | jit with `--jitless` | The same loop with the JIT forced off: 1,198 ms (proves the JIT is on normally) | 0 | Pass |
| 9.1.5 | start:mini | Pick Mini → Play → title screen; write a save marker; start a game; close the app while playing | 0 | Pass |
| 9.1.6 | start:light | The same for Light, with "start straight into it" ticked | 0 | Pass |
| 9.1.7 | start:full | The same for Full; photographic textures in use; no security-policy refusals | 0 | Pass |
| 9.1.8 | prefs file | The launcher remembered the last edition and the tick | 0 | Pass |
| 9.1.9 | check (after relaunch) | Each edition finds its own localStorage and IndexedDB marker, and only its own | 0 | Pass |
| 9.1.10 | game autosave | The game's own autosave survived the restart in Mini, and Light has none (separate) | 0 | Pass |
| 9.1.11 | nav:mini | Links, `window.open`, `location=` to a website and to `file://` all blocked; remote fetch and a non-music iframe blocked; another origin's file blocked; DevTools stay closed | 0 | Pass |
| 9.1.12 | bounds-set / bounds-check | The window size and position are remembered across a restart | 0 / 0 | Pass |
| 9.1.13 | fullscreen | F11 enters and leaves full screen; no menu bar | 0 | Pass |
| 9.1.14 | autostart:light | With the tick on, the app goes straight into Light | 0 | Pass |
| 9.1.16 | gc (with and without the app's js-flags) | Garbage-collection pause benchmark (13.4) | 0 / 0 | Pass |
| 9.1.17 | start:mini without js-flags | Comparison run (13.4) | 0 | Pass |
| 9.1.18 | while playing (×3 editions) | The display is kept awake; the game's renderer and GPU processes run at above-normal priority while focused | 0 | Pass |
| 9.1.19 | perfui | The Performance section shows the graphics card, 4 settings; a toggle is saved; Reset shader cache asks for a restart | 0 | Pass |
| 9.1.20 | after restart | Unlimited frame rate switches are on; the caches were cleared | 0 | Pass |
| 9.1.15 | embed:mini | Spotify, YouTube and SoundCloud embeds load inside iframes; YouTube shows no error; the YouTube API script loads in the page (music APIs on by default) | 0 | Pass |
| 9.1.21 | musicapi:mini | The three official player APIs used as the game uses them: YouTube player, Spotify controller and SoundCloud widget all report ready; no CSP refusal | 0 | Pass |

### 9.2 Startup times (measured in the test container)

The container has **no graphics card** (software rendering, "llvmpipe"), so these times are much slower
than a real PC.

| Edition | App start → launcher | Play → title screen |
| --- | --- | --- |
| Mini | 0.28 s | 21.4 s |
| Light | 0.28 s | 32.3 s |
| Full | 0.26 s | 30.7 s (51.6 s on a cold first run) |

These come from the shared test profile, where Mini runs first and leaves shared shaders in the
cache. Section 13.5 has first, second and third starts in a fresh profile per edition.

### 9.3 Windows build checks

| # | Check | Result |
| --- | --- | --- |
| 9.3.1 | `SBS-Sandbox-Simulator.exe` at the top of the extracted folder | Yes (`SBS-Sandbox-Simulator-win-x64/SBS-Sandbox-Simulator.exe`) |
| 9.3.2 | Game files inside `resources/app.asar` | Yes: `game/full.html`, `light.html`, `mini.html`, their scripts `full.js`, `light.js`, `mini.js`, `csp.json`, the launcher, `main.js`, `preload.js`. No test hooks. |
| 9.3.3 | Icon and version details in the .exe | Yes: 7 icon sizes (16 to 256 px); "SBS - Sandbox Simulator", version 1.0.0 |
| 9.3.4 | Fuses | Read back from the .exe: as in 7.4 |
| 9.3.5 | Sizes | Zip 249.2 MB (237.7 MiB); 77 files; 530 MB extracted; `app.asar` 156 MB (the three game pages plus `full.js`, `light.js`, `mini.js`); `.exe` 250 MB |
| 9.3.6 | Run the .exe | **Not possible here.** Wine was installed but crashes in this container (`free(): invalid pointer`) before running any program. A first run on a real Windows PC is still needed (11.5). |

## 10.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 10.1 | No paid code-signing certificate | Windows SmartScreen shows "Windows protected your PC" once (More info → Run anyway). Some antivirus programs are cautious with unsigned apps. |
| 10.2 | GitHub's 100 MB file limit | The zip (249 MB) is not committed; it is rebuilt with one command. |
| 10.3 | Built on Linux | No Windows machine to run the .exe; NSIS installer needs Wine, which crashes here. |
| 10.4 | Stock Electron has no Widevine | Spotify previews only. |
| 10.5 | Download size | Each copy of the app carries its own Chromium (roughly half of the 249 MB; the three game editions are the other half). |

## 11.0 Open Questions

| # | Question | Notes |
| --- | --- | --- |
| 11.1 | Do we want an installer (Start-menu shortcut, uninstaller) as well as the portable zip? (Needs Discussion) | electron-builder can make an NSIS installer, but from Linux it needs Wine, which crashes in this container. It is easy on a Windows PC or a Linux machine with working Wine. |
| 11.2 | The music player-API scripts and `'unsafe-eval'` are on by default for Spotify. Keep it that way? (Needs Discussion) | Decided for now: on, because Spotify in the game is the owner's top priority. Cost: code from YouTube, Spotify and SoundCloud runs in the game page, and the page allows `eval` (Spotify's script is a development build that needs it). Every other remote script is still refused. `--no-spotify-eval` removes only the `eval` (Spotify then falls back to its plain embed); `--no-music-apis` removes both. If Spotify ever ships a production build of its API, the `eval` can go. |
| 11.3 | Turn on "ASAR integrity validation" (the .exe refuses to run if its packaged files were changed)? (Needs Discussion) | The packager already writes the checksum into the .exe; switching it on is one line. Left off because it could not be tested here, and if it misfired the app would not start. Test on a Windows PC first. |
| 11.4 | Full-length Spotify songs via castlabs ECS (Widevine)? (Needs Discussion) | Needs a castlabs account and their signing service, and acceptance of Google's Widevine terms. Only useful for Spotify Premium users. |
| 11.5 | Who does the first run on a real Windows PC? (Needs Discussion) | Check: the launcher appears, each edition starts, the GPU is used (the title screen's "Detected:" line names the graphics card, not "software renderer"), the window size is remembered, a save survives a restart. |
| 11.6 | Code signing certificate? (Needs Discussion) | Removes the SmartScreen warning over time; costs money every year. |
| 11.7 | Should the app offer to import browser saves automatically? (Needs Discussion) | Today: Export in the browser, Import in the app. |
| 11.8 | Is the larger young generation (64 MB) worth keeping? (Needs Discussion) | The benchmark showed only a small, inconsistent difference here (13.4). It is harmless and easy to remove; a measurement on the owner's PC (frame times while driving) would settle it. |
| 11.9 | Should "Unlimited frame rate" stay in the launcher? (Needs Discussion) | Off by default. It can make the picture tear and the fans spin up; useful mainly for checking how fast a PC can go. |

## 12.0 Files

| File | Purpose |
| --- | --- |
| `desktop/main.js` | The app: window, `app://` protocol, security policy, permissions, keys, settings file |
| `desktop/preload.js` | The small, checked bridge between the pages and the app |
| `desktop/launcher/` | The launcher page and the SBS logo |
| `desktop/build-app.mjs` | One-command build: editions → package → harden → zip |
| `desktop/test-hooks.js`, `desktop/test/run-tests.mjs` | The automated tests (hooks only in the Linux test build) |
| `desktop/tools/make-icon.mjs`, `desktop/assets/icon.ico` | The icon |
| `desktop/README.md` | How to build, test and use it |

## 13.0 Smoothness tuning (added on request)

### 13.1 What was added

| # | Request | What the app does now | Measured / tested |
| --- | --- | --- | --- |
| 13.1.1 | Dedicated GPU | `force_high_performance_gpu` switch. The game already asks WebGL for `powerPreference: 'high-performance'` itself (web/src/main.js), so nothing had to be injected. On Windows, at first start, the app writes Windows' own per-app graphics setting for its .exe: `HKCU\Software\Microsoft\DirectX\UserGpuPreferences`, value = the .exe path, data `GpuPreference=2;` (the same as Settings → System → Display → Graphics → High performance). It is under HKEY_CURRENT_USER, so **no admin rights** are needed. It is rewritten only if the folder moves, and removed if the setting is turned off. | Not testable on Linux (Windows only). |
| 13.1.2 | Chromium flags | `ignore-gpu-blocklist`, `enable-gpu-rasterization`, `enable-zero-copy`; on Windows `use-angle=d3d11` (ANGLE on Direct3D 11). If the GPU process fails twice while D3D11 is forced, the app stops forcing it and Chromium chooses next time. | Switch list checked in the tests. |
| 13.1.3 | Features turned off | Spell checker (and its dictionary download), smooth scrolling, `Translate`, `AutofillServerCommunication`, `AutofillEnableAccountWalletStorage`, `HardwareMediaKeyHandling`, `MediaSessionService`, `GlobalMediaControls` (the media pop-up; the game has its own radio), `CalculateNativeWinOcclusion` (so a window or overlay partly over the game never pauses it). | The app makes no network requests at start (checked earlier). |
| 13.1.4 | Less GC stutter | `--js-flags=--max-semi-space-size=64` (Chromium's default here is 32 MB). Any js-flags given on the command line are kept and win. **Old-space size: left to V8.** Electron's heap is capped near 4 GB (pointer compression), V8 already sizes it from the PC's memory, and a size per edition cannot be set without restarting the whole app (tested: the flag is read once at start). | 13.4 |
| 13.1.5 | Steady frames | `backgroundThrottling: false`; `powerSaveBlocker('prevent-display-sleep')` while an edition is open and the window is not minimised; the game's renderer and GPU processes at **above-normal priority** while the window has focus, back to normal when it loses focus or returns to the launcher (`os.setPriority`). V-sync stays on by default and the game paces its own frames; **"Unlimited frame rate (no v-sync)"** in the launcher (off by default) adds `disable-frame-rate-limit` and `disable-gpu-vsync` at the next start. | Tested: display blocker on, priority -7 ("above normal") on both processes, unlimited switches present after a restart. |
| 13.1.6 | Caches | Chromium's GPU shader cache (`GPUCache`) and V8 code cache (`Code Cache`) persist in `%APPDATA%\SBS - Sandbox Simulator`. The game's 13 to 17 MB main script is now served as `app://<edition>/game.js` instead of inline, because Chromium only keeps compiled code for external scripts. Same order of running; the CSP still pins every remaining inline script. | 13.5 |
| 13.1.7 | asarUnpack | Measured and **not used**: reading Full's 93 MB page took 0.45 s unpacked against 0.50 s from app.asar, about 0.2 % of a 30-second load. Keeping the files inside app.asar keeps the option of integrity checking (11.3). | 13.6 |
| 13.1.8 | Launcher "Performance" | A fold-out section: the graphics card in use (from `app.getGPUInfo`; says so plainly if software drawing is used), the four settings above, and **Reset shader cache** (deletes the shader and code caches at the next start; saves are never touched), with a "Restart now to apply" button when needed. | Tested (9.1.19, 9.1.20). |
| 13.1.9 | Security | Unchanged: contextIsolation, sandbox, no nodeIntegration, strict CSP, no DevTools in the packaged build. The new launcher calls are accepted only from the launcher page and only for the four named settings. | All earlier tests pass. |

### 13.2 What cannot be checked here

| Item | Why |
| --- | --- |
| Real frame rates and stutter | This container has no graphics card (software drawing, about 4 to 20 frames a second). Frame times here measure the software renderer, not the tuning. |
| Windows-only parts | GPU preference in the registry, Direct3D 11, Windows priorities. They use documented Windows and Electron features and are written to fail quietly, but need the first Windows run (11.5). |

### 13.3 How the owner can check it on Windows

| Step | What to look at |
| --- | --- |
| 1 | Launcher → Performance: the graphics card's name should be the dedicated card (e.g. NVIDIA or AMD), not "Intel UHD", and not "software drawing". |
| 2 | Windows Settings → System → Display → Graphics: "SBS-Sandbox-Simulator.exe" listed as High performance. |
| 3 | Play a while: start the game twice; the second start should be clearly faster. |

### 13.4 Garbage-collection benchmark

400 rounds of making about 60,000 short-lived objects each (like a game frame), on the launcher page.
5 runs each; values are the means of the runs, in milliseconds per round.

| Young generation | Median | 99th percentile | Worst round |
| --- | --- | --- | --- |
| Default (32 MB) | 0.24 | 2.18 | 7.5 |
| 16 MB | 0.24 | 2.02 | 7.3 |
| 32 MB (= default) | 0.20 | 2.14 | 7.7 |
| **64 MB (chosen)** | 0.20 | **1.78** | 8.0 |

Plain reading: a slightly lower 99th percentile with 64 MB, no change in the worst pauses, no regression.
A single run in the final suite showed the opposite order (3.1 vs 1.6 ms), so the effect is within noise
on this machine (11.8, Needs Discussion).

### 13.5 First, second and third start (fresh profile for each edition; Play → title screen)

| Edition | Start 1 | Start 2 | Start 3 | Caches after 3 starts |
| --- | --- | --- | --- | --- |
| Mini | 22.4 s | 7.2 s | 5.7 s | shader 6.4 MB, code 8.5 MB |
| Light | 43.8 s | 22.6 s | 19.8 s | shader 7.6 MB, code 12.9 MB |
| Full | 57.3 s | 31.5 s | 29.2 s | shader 7.8 MB, code 10.7 MB |

The same with the game script left inline (no code cache):

| Edition | Start 1 | Start 2 | Start 3 |
| --- | --- | --- | --- |
| Mini | 22.9 s | 7.3 s | 6.5 s |
| Light | 44.0 s | 21.8 s | 19.8 s |
| Full | 54.1 s | 29.2 s | 27.7 s |

Plain reading: the **shader cache halves the load time from the second start on** (it was already
persistent; the app keeps it and "Reset shader cache" clears it). The code cache adds about 0.8 s in Mini;
in Light and Full the difference is within the noise of single runs, because their time goes into
unpacking textures and models. On a real graphics card all of these times are much shorter.

### 13.6 Reading the game files (3 reads each)

| File | Size | From app.asar | Unpacked |
| --- | --- | --- | --- |
| Full page | 93.0 MB | 470–510 ms | 445–471 ms |
| Full script | 16.2 MB | 84–105 ms | 85–119 ms |
| Light page | 9.5 MB | 53–57 ms | 52–58 ms |
| Mini page | 1.3 MB | 10–15 ms | 9–12 ms |
