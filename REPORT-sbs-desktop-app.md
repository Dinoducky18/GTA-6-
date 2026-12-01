# REPORT: SBS - Sandbox Simulator as a Windows desktop app

Branch `sbs-desktop-app` · Folder `desktop/` · Electron 45.3.4 (Chromium 156, V8 15.6) · 2026-12-01

## 1.0 Summary

| # | Item | Result |
| --- | --- | --- |
| 1.1 | What was built | A real Windows program, **SBS - Sandbox Simulator**, that runs the game in its own window with its own built-in browser engine. Edge and its "Enhance your security on the web" (Strict) setting do not affect it. |
| 1.2 | Speed | The JavaScript JIT is on. A test loop ran in **174 ms with the JIT** and **1,198 ms without it** (about 7× slower), which is roughly what Strict mode in Edge costs. |
| 1.3 | Download | `SBS-Sandbox-Simulator-win-x64.zip`: **249.2 MB** (237.7 MiB). Extract it, then double-click `SBS-Sandbox-Simulator.exe`. Nothing to install. |
| 1.4 | Editions | Full, Light and Mini are all in the one download. You choose in a launcher window. |
| 1.5 | Tests | **16 of 16 passed** on Linux, run headless on the real packaged app (section 9.0). The Windows `.exe` itself could not be run here (see 9.3). |
| 1.6 | Where the zip is | Not pushed: it is over GitHub's 100 MB per-file limit. Rebuild it with `node desktop/build-app.mjs` (section 6.0). |
| 1.7 | Not done | NSIS installer (needs Wine, which crashes in this build container). Full-length Spotify songs (needs Widevine, section 8.0). |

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
| 3.5 | Music embeds (Spotify, YouTube, SoundCloud) allowed in iframes | Widevine / full-length Spotify playback |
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
| script-src | Only the game's own code, pinned by SHA-256 fingerprint, plus `blob:` workers and WebAssembly. **No remote scripts, no `eval`.** |
| frame-src | Only `https://open.spotify.com`, `https://www.youtube.com`, `https://www.youtube-nocookie.com`, `https://w.soundcloud.com` |
| img-src | The app itself plus the embeds' picture servers (`*.scdn.co`, `*.spotifycdn.com`, `*.ytimg.com`, `*.sndcdn.com`) |
| media-src | The app itself plus any https audio file (the game's "play an audio-file link"; sound only, never code) |
| connect-src | The app itself only (the page cannot send data anywhere) |
| object-src, base-uri, form-action, frame-ancestors | None |

| Special case | What was done |
| --- | --- |
| The Full edition's texture decoder | The game decodes its compressed textures and models in a background worker that needs `eval`. Allowing `eval` for the whole game would weaken it, so the packaging script starts that one worker from `app://full/codec-worker.js` with its **own** policy: `eval` allowed inside that worker only, which has no page access and no network (`connect-src 'none'`). The game files in `web/` are not changed; the swap happens on the copy inside the app. Tested: Full loads its photographic textures (`pbrReady: true`). |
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
| Remote code | None, except the music services' own players inside their iframes. |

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
| 8.8 | "Play a link" player controls (play/pause/volume from inside the game) | **Limited by default** | The `sbs-r17-musiclink` branch loads each service's control script (YouTube IFrame API, Spotify iFrame API, SoundCloud Widget API) into the game page itself. Your rules allow remote code only inside iframes, so these are blocked; the branch then falls back to the plain embeds with their own buttons. `node desktop/build-app.mjs --allow-music-apis` allows exactly those script addresses. See 11.2 (Needs Discussion). |
| 8.9 | Audio-file links | Plays | Through `<audio>`. The game's check for whether the sound can go through the car radio is blocked (connect-src), so it plays at the game's volume without radio effects. |
| 8.10 | Saves from the browser version | Manual | Export from the browser, import in the app. |

### 8.11 Widevine and castlabs' Electron (ECS)

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Stock Electron (used) | Official builds from GitHub, smaller, no extra accounts | Spotify plays previews only | **Used** |
| castlabs "Electron for Content Security" (ECS) | Includes Widevine, so Spotify could play full songs for logged-in Premium users | Needs a castlabs account and their EVS signing service at build time; for distributing Widevine, Google's licence terms apply; a third-party build of Electron; not reachable from this container without more hosts and an account | Not used. Possible later (11.4) |

## 9.0 Tests

### 9.1 Automated tests on the packaged Linux app

Command: `node desktop/test/run-tests.mjs` (each step starts the real packaged app under `xvfb-run`; all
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
| 9.1.15 | embed:mini | Spotify, YouTube and SoundCloud embeds load inside iframes; YouTube shows no error; the YouTube API script in the page itself is blocked | 0 | Pass |

### 9.2 Startup times (measured in the test container)

The container has **no graphics card** (software rendering, "llvmpipe"), so these times are much slower
than a real PC.

| Edition | App start → launcher | Play → title screen |
| --- | --- | --- |
| Mini | 0.28 s | 21.4 s |
| Light | 0.28 s | 32.3 s |
| Full | 0.26 s | 30.7 s (51.6 s on a cold first run) |

### 9.3 Windows build checks

| # | Check | Result |
| --- | --- | --- |
| 9.3.1 | `SBS-Sandbox-Simulator.exe` at the top of the extracted folder | Yes (`SBS-Sandbox-Simulator-win-x64/SBS-Sandbox-Simulator.exe`) |
| 9.3.2 | Game files inside `resources/app.asar` | Yes: `game/full.html`, `light.html`, `mini.html`, `csp.json`, the launcher, `main.js`, `preload.js`. No test hooks. |
| 9.3.3 | Icon and version details in the .exe | Yes: 7 icon sizes (16 to 256 px); "SBS - Sandbox Simulator", version 1.0.0 |
| 9.3.4 | Fuses | Read back from the .exe: as in 7.4 |
| 9.3.5 | Sizes | Zip 249.2 MB (237.7 MiB); 77 files; 530 MB extracted; `app.asar` 156 MB; `.exe` 250 MB |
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
| 11.2 | Should the music services' control scripts be allowed into the game page (`--allow-music-apis`)? (Needs Discussion) | Pro: in-game play/pause/volume/next for the "Play a link" feature. Con: code from YouTube, Spotify and SoundCloud would run in the game's own page, against the "iframes only" rule. Default: blocked. |
| 11.3 | Turn on "ASAR integrity validation" (the .exe refuses to run if its packaged files were changed)? (Needs Discussion) | The packager already writes the checksum into the .exe; switching it on is one line. Left off because it could not be tested here, and if it misfired the app would not start. Test on a Windows PC first. |
| 11.4 | Full-length Spotify songs via castlabs ECS (Widevine)? (Needs Discussion) | Needs a castlabs account and their signing service, and acceptance of Google's Widevine terms. Only useful for Spotify Premium users. |
| 11.5 | Who does the first run on a real Windows PC? (Needs Discussion) | Check: the launcher appears, each edition starts, the GPU is used (the title screen's "Detected:" line names the graphics card, not "software renderer"), the window size is remembered, a save survives a restart. |
| 11.6 | Code signing certificate? (Needs Discussion) | Removes the SmartScreen warning over time; costs money every year. |
| 11.7 | Should the app offer to import browser saves automatically? (Needs Discussion) | Today: Export in the browser, Import in the app. |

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
