# Report: Round 6, the phone and the music (branch `sbs-r6-phone-music`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| 1.1 Phone looks | Done. "iPhone" (lettered iPhone 16 Pro) and "Samsung Galaxy" (lettered Galaxy S25), picked in the phone's Settings app or the game's settings |
| 1.2 Apps | Done. 18 apps, each working in the game; internal ids kept, so old saves load |
| 1.3 Controls and cost | Done. Mouse, keyboard and gamepad still work everything; nothing new runs while the phone is put away |
| 2.0 My Music | Done. Your own songs from your computer, kept in the browser, played through the game's radio |
| 2.x Later additions from the parent session | Done: drag and drop, a settings section, artists, "every car plays My Music", Spotify links, Outside music |
| 3.0 New songs | Done. Three new stations (rage, melodic trap, plugg); the pop station gets female-sounding vocal chops |
| Brand logos (later request) | Not done, on purpose: see 6.0 (Needs Discussion) |

## 2.0 What changed

### 2.1 The phone's look

| Part | iPhone | Samsung Galaxy |
| --- | --- | --- |
| Handset | rounded grey glass slab, thin black bezel, side buttons | navy frame, squarer corners |
| Camera | a pill at the top | a punch hole |
| Status bar | game time, signal bars (fewer far from town), battery that runs down with play | the same, with battery percent |
| Home screen | clock widget, 4-across grid of rounded icons with names, page dots, frosted dock of four | big clock, search bar, rounder icons, dock of four, navigation bar |
| App screens | "< Home" and a large bold title | big One UI style header |

Also: a lock screen (wallpaper, date, big clock) that slides away when T is pressed; screens that slide in and out; notification banners from the top while the phone is out; five wallpapers, three ringtones, a volume and a dark mode. The handset in the character's hand changes shape and colour with the look. All icons are our own simple drawings with the app name under them.

Pictures (files under `web/test/shots/phone_look/` and `web/test/shots/mymusic/`, made by the tests and committed):

| Picture | What it shows |
| --- | --- |
| `iphone_01_home.png` | iPhone home: pink-to-purple sunset wallpaper, clock widget with "Downtown Core", four rows of coloured rounded icons with names, page dots, a frosted dock with Phone, Messages (a red badge), Maps and Spotify |
| `galaxy_01_home.png` | Galaxy home: navy frame, punch-hole camera, "97 %" battery, a large thin clock, a white search bar, the same icons rounder, the navigation bar at the bottom |
| `iphone_00_lock.png` | the lock screen: "Friday 27 November" and a large clock over the wallpaper |
| `iphone_02_uber.png` | Uber: a small map with the player's arrow, "Where are you going?", the price, "Request a ride" |
| `galaxy_18_map.png` | Maps on the Galaxy: the big header, the drawn map, "Nearby" with distances |
| `iphone_04_instagram.png` | Instagram: posts, followers, following, a posted sunset photo with likes and townsfolk comments |
| `wip_phone_81_eats_coming.png` (in `web/test/shots/`) | the whole game screen on foot with the iPhone showing Uber Eats: the courier's orange dot on the map, "On the way, Abe is 120 m away in an orange hatchback" |
| `mymusic/06_spotify_link.png` (made by the test, deliberately not kept in the repository: it shows Spotify's own player and content) | the Spotify app showing Spotify's own player for a pasted playlist link |

### 2.2 The apps

| App (lettering) | What it does in the game |
| --- | --- |
| Phone | contacts, calls, recent calls (as before) |
| Messages | the inbox (as before) |
| Maps | a drawn map round the player with the route as a blue line; nearest places; "Directions" with the next turn |
| Uber | calls the cab; shows price, driver name, car, and the cab coming on a small map |
| Uber Eats | five dishes; paid at once; a courier drives a car to the kerb and hands it over; restores 30 to 75 health |
| Instagram | posts photos from the Camera; followers grow with fame (stunts, missions, postcards, wanted level) and with posts; likes and comments come in |
| Camera / Photos | the camera (as before) and a photo library with share, download, delete |
| Spotify | stations as playlists, My Music, play/pause/skip/shuffle, Artists, Spotify links, Outside music |
| Cash App | the bank (as before) plus sending $50 to $5,000 to each of the other three characters |
| Zillow | properties for sale nearest first, buy from the phone, owned places with Collect |
| Carvana | buy a car from the dealers' stock; delivered to the nearest kerb a few seconds later |
| Find My | your car and the other three characters on a map; sets a waypoint |
| Weather, Clock, Settings | weather (as before); clock with alarms at a game hour; phone look, wallpaper, ringtone, volume, dark mode |
| Stats | as before (Save now) |

### 2.3 My Music (your own songs)

| Feature | How it works |
| --- | --- |
| Adding | "Add songs" (file picker, several at once), "Add a folder", or drag files or a folder onto the game window at any time |
| Title and artist | read from the file's own tags by a small reader we wrote (MP3, M4A, FLAC, Ogg, WAV), else from the file name "Artist - Title" |
| Unreadable files | each file is tried first; the ones the browser cannot play are listed by name with the reason |
| Keeping | stored in the browser (IndexedDB), so they are there next time; never put in the game file, saves or repository |
| Private window | says "they play for this session only", and they do |
| Playing | through the game's radio: car speakers, ducking under speech, muffling and the Music volume all apply |
| Where | a station "My Music" in every car (the , and . keys) and on foot in Spotify; keeps going across cars and characters |
| Controls | play, pause, next, previous, shuffle, remove, Artists with an artist's own shuffle |
| Settings | a "My Music" section: add, list by artist, remove; "Every car plays My Music"; "Outside music" |
| HUD | "Radio: My Music / Now playing: title - artist" |

Spotify links: paste an open.spotify.com link and Spotify's own player shows inside the phone and keeps playing while the phone is put away. Up to ten links are kept. The screen says that the car radio effect cannot apply to it. Opened as a local file in headless Chromium with a network, the player loaded (2,177 characters of the player's text were found inside its frame). Without a network the screen offers "Open this link in your browser". Outside music turns the game's own radio off everywhere, so music from another tab or app can be heard.

### 2.4 New songs

| # | Station | Style | bpm | What you hear |
| --- | --- | --- | --- | --- |
| 9 | Voltage Riot 157 | rage | 157 | fuzzed synth lead riffs, a distorted 808, hard kicks, fast hi-hats, wordless shouted ad-libs |
| 10 | Blue Smoke Radio | melodic trap | 142 | dark pads, sliding 808s, half-time drums, a guitar-like pluck, a sung wordless melody |
| 11 | Sugarpop Plugg | plugg | 146 | soft bell tunes, a bouncy 808, airy pads, snaps |
| 0 | Neon Daydream FM (reworked) | dance-pop | 124 | now with female-sounding vocal chops that follow the tune |

All melodies, names and titles are original. There is no imitation of any real artist's voice and no real song title or lyric. Measured by rendering a minute of each station: true peak 8.5 dB or more below full scale (no clipping), loudness within the stations' band, tempo found within 0.2 % of the target.

## 3.0 Tests on the final commit

(Filled in from the final run: see 3.1.)

## 4.0 Frame cost, before and after

| State (lite build, software rendering) | Before (round 3 measurement in README) | After |
| --- | --- | --- |
| Phone put away, script time a frame | 0.2 to 0.4 microseconds | 0.23 microseconds |
| Phone out, home screen | 0.5 to 0.8 microseconds | 0.70 microseconds |
| Phone out, Maps | 2.6 to 3.1 microseconds | 4.3 microseconds (the drawn map is redrawn once a second) |
| Phone out, Messages | 0.2 to 0.5 microseconds | 0.46 microseconds |
| Draw calls, put away / out | same as before | 71 / 71 (unchanged by the phone) |
| Shader programs | 111 | 111 (no new programs: the looks are web page styling) |
| New radio stations, script time of one step | (other stations: about 0.1 ms) | 0.08 to 0.13 ms on average, 3.1 ms worst (first calls) |
| My Music while another station plays | - | nothing per frame |

## 5.0 What could not be verified

| Item | Why |
| --- | --- |
| How it looks and runs on the owner's laptop (Intel HD 620) | no graphics card or that laptop here; measured with software rendering |
| How the new songs sound | nobody can listen here; checked by measurements (levels, peaks, tempo, spectrum) only |
| My Music with real MP3/M4A files | the test makes WAV files (no encoder here); MP3/M4A/FLAC tag reading is checked on files built byte by byte |
| The Uber Eats courier driving all the way by itself | in the test the waits were shortened; the hand-over with the courier's car present was checked |
| Spotify full tracks | depends on the player's Spotify login in their browser; the test saw the embed load with previews |
| The full build (46 MB) | not built here; all tests used the lite build |

## 6.0 Open items

| # | Item |
| --- | --- |
| 6.1 | Brand logos (Needs Discussion): the later request asked for the real apps' icons, the Apple logo, the Samsung wordmark and the Spotify mark. I did not draw them: they are those companies' trademarked artwork, and an owner's approval does not give the right to copy it. The phone keeps its own original icons in its own colours. If logos are still wanted, they need the brands' permission or the brands' official assets under their terms. |
| 6.2 | The settings key for brand logos shared with the brands session: not added, since no logos were drawn (Needs Discussion if the brands session's `logos.js` expects the phone to read it). |
| 6.3 | The lock screen does not ask for a code: it slides away by itself (like a face unlock), so the phone still opens instantly. |
| 6.4 | On a gamepad the file picker cannot open (browsers only open it from a key press or a click); drag and drop or the mouse works. |
