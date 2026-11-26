# Report: sound effects accuracy (branch `sbs-r4-sound`)

Plain-language summary for the project manager. **Nobody, including me, has listened to any of this**: the build machine has no audio device. Everything below is measured from rendered sound; the owner has to listen.

## 1.0 Summary

| Item | Result |
| --- | --- |
| Biggest finding | Every one of the 144 car models used the same inline-four engine voice (a Tesla, a 911, a lorry, a Ferrari). Now 13 engine voices, chosen from each model's power, class and a short table of known models |
| Guns | The old shot was a noise burst plus a sine: no shock-wave crack, no echo, no delay, no mechanism, no casings. Rebuilt |
| Explosions | The game played a blast as thunder plus a car crash, at the listener. Now a real blast from where it happens, late by distance, with ducking and ringing ears for close ones |
| Sound travel | Placed sounds now arrive after distance / 343 m/s (they arrived instantly) |
| Mix | True peak under -1 dBFS (was a ceiling of -0.26 dBFS); guns and explosions loudest, then crashes, then engines |
| New test | `web/test/sfx_accuracy.mjs`: 139 measurements, all within range, exit 0 |

## 2.0 Audit: what was wrong and how it was measured

| # | Sound | What was wrong | How measured |
| --- | --- | --- | --- |
| 2.1 | Engine choice | All 144 models fell through `engineFor()` to the inline four | Read the code; counted `engineOf()` results over all models (node) |
| 2.2 | Engine pitch | Correct already: firing frequency = rpm x cylinders / 120 within 0.7 % at five rpm points for every type; revs jumps and gear changes follow with no overshoot | Spectra of the engine voice in node |
| 2.3 | Overrun pops | Almost inaudible on tuned engines (+0.2 to +0.3 dB of treble) | Same engine with pops off as reference |
| 2.4 | Diesel clatter | Knock added +0.4 dB of 1 to 4 kHz: no clatter | Same engine with knock off |
| 2.5 | Electric cars | Sounded like a petrol four | Code |
| 2.6 | Gunshots | Peak at 20 m about -34 dBFS (28 dB under an explosion); crack 20 to 24 dB under the boom for every class including rifles; no echo, tail 0.1 s | Rendered every class, band-limited peaks |
| 2.7 | Distance | A shot 480 m away started after 17 ms (should be 1.4 s) | Onset time of rendered shots |
| 2.8 | Full auto | Not a fault: shots were counted separately; the minigun counted 103 for 80 fired (echo and tail smear) | Onset counting |
| 2.9 | Bullet hits | Seven materials too alike (smallest difference 1.2 dB) | Third-octave spectra |
| 2.10 | Footsteps | Gravel and metal did not exist; walk and run differed only in level | Spectra |
| 2.11 | Explosions | Played as thunder plus a crash, no ducking, no ringing, arrived at once | Code and render |
| 2.12 | Crashes | Same level above 14 m/s (limited by the clip); brightness did not follow speed; wall = car | Rendered at 4, 8, 14, 22 m/s |
| 2.13 | Wind | Open window: no change (-31.7 against -31.9 dB) | Render, windows shut then open |
| 2.14 | Suspension | No thump at all over bumps or on landing | Render |
| 2.15 | Master | Soft clip ceiling 0.97 (-0.26 dBFS) so true peak could exceed -1 dBFS | Code |
| 2.16 | Scrape | Pitch did not follow sliding speed; very quiet | Render |
| 2.17 | Squeal, tyre surfaces, siren Doppler, horns, rain in a car, thunder delay | Already correct (squeal follows slip; Doppler within 5 %; horns within 2.5 %) | Existing and new tests |

## 3.0 What was changed, by class

| Class | Change | Files |
| --- | --- | --- |
| Engines | `engineOf(vehicle)`; new voices: inline three, flat four, flat six, diesel six, electric motor; stronger diesel knock; sharp overrun crackle; V12 intake roar | `audio/dsp.js`, `audio/vehicle.js` |
| Guns | New layered shot (crack, bark, boom, rumble, mechanism, casing, echoes by place), cheap paths for full auto, silenced cough, minigun voice, seven bullet-hit materials, new whizz | `audio/gun_audio.js` |
| Distance | Voice `delay` = distance / 343 s (max 3 s) applied by `burst`, `tone`, `ping`, horn and the gun helpers | `audio/spatial.js`, `audio/audio.js`, `audio/oneshots.js` |
| Explosions | New blast, shock wave timing, ducking (`audio.duck`), ringing ears; `audio.explosion(x, y, z, k)` | `audio/oneshots.js`, `audio/audio.js`, `game/destruction.js` (3 lines) |
| Crashes | Level by energy, modes excited by hardness, wall and water, `CRASH_LEVEL`, scrape follows speed and is louder | `audio/oneshots.js`, `audio/vehicle.js`, `game/destruction.js` |
| Tyres, wind, suspension | Wet hiss, grass duller than gravel, wind by window state, bump and landing thumps | `audio/vehicle.js` |
| Footsteps | Heel and toe against ball of foot, gravel, metal | `audio/life.js` |
| Mix | Ceiling 0.84, engine -3 dB, crash lower, guns louder | `audio/audio.js`, `audio/vehicle.js` |
| Test scenes | 45 render scenes, kept apart from the old ones | `ui/soundtest_sfx.js`, `ui/soundtest.js` (hook) |

Not touched: `music.js`, `radio.js`, `speech.js`, `game/voicelines.js`.

## 4.0 Numbers before and after (selected; every number is in `web/test/audio/sfx_accuracy.md`)

Before = `main` measured with the same scenes (121 measurements, 43 outside their range); after = this branch (139, none outside). "(out)" = outside the range.

| Section | Measurement | Before | After |
| --- | --- | --- | --- |
| engine | overrun pops: the treble (above 1.5 kHz) the pops add in the second after liftin | i4sport +0.2, v8 +0.2, v12 +0.3, bike4 +0.2 (out) | i4sport +4.1, v8 +7.7, v12 +5.1, bike4 +1.8, boxer6 +3.6 |
| engine | diesel4: 1 - 4 kHz energy the knock adds at 10 % and 25 % of the rev range | +0.4, +0.5 dB (out) | +5.6, +5.5 dB |
| guns | pistol: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -53.3 / -33.5 / -34.5 dBFS (crack -19.8 dB re boom) (out) | -22.3 / -8.6 / -6.4 dBFS (crack -13.7 dB re boom) |
| guns | rifle: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -51.9 / -27.9 / -30.9 dBFS (crack -24.0 dB re boom) (out) | -13.5 / -6.9 / -5.8 dBFS (crack -6.6 dB re boom) |
| guns | shotgun: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -45.1 / -22.9 / -21.7 dBFS (crack -22.2 dB re boom) | -25.6 / -6.6 / -5.8 dBFS (crack -19.0 dB re boom) |
| guns | crack against boom: rifle / shotgun | -24.0 / -22.2 dB (out) | -6.6 / -19.0 dB |
| guns | suppressed pistol against the plain one: peak / crack above 2 kHz | -24.8 dB / -17.3 dB | -27.3 dB / -23.8 dB |
| places | the same shot: time to fall 45 dB: room / open / suburb / canyon / tunnel | 0.27 / 0.21 / 0.36 / 0.91 / 1.41 s (out) | 0.41 / 0.48 / 0.46 / 1.09 / 1.76 s |
| distance | the shot is heard late: at 20 / 120 / 480 m, the delay against distance / 343 m/ | 17 ms (want 58), 17 ms (want 350), 17 ms (want 1399) (out) | 75 ms (want 58), 367 ms (want 350), 1419 ms (want 1399) |
| distance | crack (above 2 kHz) against the whole shot, peak: 20 / 120 / 480 m | -23.5 / -16.6 / -18.8 dB (out) | -7.7 / -12.8 / -16.8 dB |
| distance | level (peak) at 20 / 120 / 480 m | -25.1 / -51.4 / -48.6 dBFS (out) | -5.8 / -20.1 / -33.8 dBFS |
| hits | centroid of what a bullet meets (0.1 - 12 kHz): metal / glass / wall / wood / di | 2169 / 8065 / 611 / 360 / 720 / 506 / 1856 Hz (out) | 3614 / 7129 / 1616 / 340 / 585 / 157 / 940 Hz |
| steps | six surfaces against each other: smallest mean difference of the third-octave sp | 0.5 dB (gravel/metal) (out) | 2.2 dB (sand/gravel) |
| explosion | near (20 m): share of the power below 80 Hz / 80 - 300 Hz | 97 % / 1 % | 84 % / 15 % |
| explosion | near: crack above 2 kHz / thump below 80 Hz, peaks | -50.3 / -11.2 dBFS (out) | -21.1 / -11.2 dBFS |
| explosion | near: time for the rumble to fall 40 dB | 1.50 s | 2.51 s |
| explosion | far (300 m): the boom arrives after / want distance / 343 | 16 ms / 875 ms (out) | 893 ms / 875 ms |
| explosion | power above 1 kHz against the whole, first half second: 20 m / 300 m | -42.3 / -8.6 dB (out) | -24.2 / -34.1 dB |
| explosion | close (8 m, big): a ringing tone 1 - 3.5 s afterwards: pitch / height above the  | 3875 Hz / 5.4 dB (out) | 4103 Hz / 61.1 dB |
| explosion | close, with a car idling: how far the engine bus ducks (gain) | 1.00 (out) | 0.22 |
| explosion | far (300 m): the level before the blast arrives / just after, rms | -41.4 / -56.5 dBFS (out) | -63.2 / -33.4 dBFS |
| crashes | car crash at 4 / 8 / 14 / 22 m/s: peak, dBFS | -12.9 / -6.6 / -4.8 / -4.2 (out) | -28.9 / -21.8 / -15.7 / -10.8 |
| crashes | the same: treble share (power above 1 kHz against 60 Hz - 12 kHz) | -26.3 / -24.5 / -21.9 / -21.3 dB (out) | -22.9 / -25.0 / -26.3 / -20.8 dB |
| wind | wind and road at 108 km/h, windows shut / open: power 0.1 - 3 kHz | -31.7 / -31.9 dB (out) | -34.2 / -29.3 dB |
| bumps | suspension: low end (below 150 Hz) in the quiet / the jolt / the landing, dBFS | -30.7 / -28.9 / -30.1 (out) | -30.8 / -16.5 / -9.8 |
| crashes | scrape along a wall at 3 m/s / 9 m/s of sliding: centroid (0.5 - 9 kHz) and leve | 2769 / 3206 Hz, -44.7 / -37.2 dBFS (quiet after: -45.9) (out) | 3047 / 3707 Hz, -35.9 / -29.6 dBFS (quiet after: -41.7) |

## 5.0 Cost

| Item | Result |
| --- | --- |
| Per frame script time | A few comparisons and at most three `setTargetAtTime` calls (scrape, thump check, wind); no allocation per frame. Not separately timed; the glitch test's automation counters did not rise (normal run: 7 per frame, slow 14) |
| Per gunshot | Full shot about 40 nodes, lite (under 110 ms) 8, rapid (under 50 ms) 5; measured averages 10.2 (rifle 750 rpm), 9.0 (SMG 1100), 5.2 (minigun 3000) nodes per shot; one voice busy, none dropped |
| Nodes a second in the glitch test | 61 (normal), 85 (slow), 81 (stalls): same order as before |
| New convolvers, buffers, shaders | None |
| Engine worklet | EV voice is cheaper than a petrol one; the diesel and pop changes are a few operations per sample |

## 6.0 Tests on the final commit

| Test | Exit code | Run on |
| --- | --- | --- |
| `sfx_accuracy.mjs` (new, 139 measurements) | 0 | final code |
| `audio.mjs` | 0 | final code |
| `audio_glitch.mjs` | 0 | final code |
| `music.mjs` | 0 | final code |
| `reload.mjs` | 0 | one commit earlier (before the scrape level edit in `audio/vehicle.js`) |
| `uicheck.mjs` | 0 | same |
| `wave3.mjs` | 0 | same |
| `missions.mjs` | 0 | same |
| `glass.mjs` | 0 | same |
| `weather.mjs` | 0 | same |
| `skyflash.mjs verylow` | 0 | same |
| `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | 0 | same |
| `jobs.mjs tow paramedic bus rampage` | 0 | same |
| `straight.test.mjs` (node) | 0 | same |

The scrape edit changed only one gain and one divisor in the sound code, which none of the game tests exercise; they were not re-run for it.

## 7.0 What I could not verify

| Item | Why |
| --- | --- |
| How anything sounds | No audio device. Levels were set against each other by the numbers, not on loudspeakers (Needs Discussion: the owner should listen to guns, explosions, EV and diesel first) |
| The per-model engine table | Some models are guesses from power and class (a table of ~40 known models overrides). A model's real engine may differ (Needs Discussion) |
| Real-room accuracy | Echo and reverb are fixed presets per place kind, not computed from real geometry |

## 8.0 Simplified, and open items

| Item | Note |
| --- | --- |
| Ducking | Only the engine bus and the radio duck on a near explosion, not ambience or voices (the voices are the browser's speech, outside the audio graph) |
| Gunshots inside the player's own room | Placed sounds go through the "outside" muffler when the player is indoors, so a shot in the same interior is muffled (Needs Discussion) |
| Helicopters, aircraft engines, boats, rain on leaves | Not changed (Needs Discussion) |
| Tunnel echoes, canyon slaps | Fixed tap tables, not ray-traced |
| Shell casings | One surface sound (brass or hull), not by ground material |
| Minigun | Voice exists and is tested; no weapon in the game uses it yet |
| `a.at().footstep` surfaces | Gravel and metal exist but the game's ground lookup still returns asphalt, grass, sand or wood |
