# Report: radio and music rework (branch `sbs-r4-music`)

Plain-language summary for the project manager. Nobody could listen to any of this: the build machine has no audio device, so everything below is measured, not heard (section 6.0).

## 1.0 What was done

| # | Item | State |
|---|---|---|
| 1.1 | Six new stations, all made by the code as it plays (no samples, no recordings, invented names and titles) | Done |
| 1.2 | Three old stations kept: Pier Lounge (jazz), Rust Radio (rock), Low Tide (chill). Harbor FM and Circuit 9 were replaced by new stations | Done |
| 1.3 | Menu music is now a lo-fi hip-hop beat; the in-play score is now a trap-flavoured beat. Both still rise with the wanted level (the play score's layers) | Done |
| 1.4 | Radio HUD shows station, kind of music and the song on air (a made-up title) on two lines | Done, checked at 960 x 540 and 1920 x 1080: two lines, inside the screen |
| 1.5 | New test `web/test/stations.mjs` | Done, 151 of 151 checks pass |
| 1.6 | README: "The stations" section, the sound row, the radio row, the test-list row | Done |

## 2.0 The stations (dial order)

| # | Name | Genre | bpm | Key | What to listen for |
|---|---|---|---|---|---|
| 0 | Neon Daydream FM | dance-pop | 124 | A-flat major | four on the floor, chords and bass pumping with the kick, plucked stabs, a pre-chorus with snare roll, riser and a one-beat breath before the chorus drops, supersaw lead, "ooh/ah" choir and chopped "ah" |
| 1 | Pier Lounge | swung jazz (kept) | 88 | D major | walking bass, electric piano, vibraphone |
| 2 | Rust Radio | rock (kept) | 126 | E minor | power chords |
| 3 | Low Tide | chill (kept) | 76 | F | soft kick, electric piano |
| 4 | Dusty Crates 91.7 | boom-bap | 91 | F minor | swung hats, dusty kick and snare, Rhodes-like 7th chords, walking bass, vinyl crackle, a rhymed syllable "flow" in verses |
| 5 | Night Shift 808 | trap | 140 (half time) | F-sharp minor | clap on beat 3, 808 bass with slides, hat rolls and triplet bursts, bells, dark pads, ad-libs |
| 6 | Velvet Haze | cloud rap / R&B | 74 | E-flat minor | wide chords, soft 808, sung hook with long notes, echo and reverb |
| 7 | Cherry Pillow Radio | bedroom pop | 100 | D major | soft drum machine, fingerpicked Rhodes, hummed tune doubled by a glock in the chorus |
| 8 | Laser Lagoon FM | synth-pop | 110 | E minor | 16th-note arpeggio in an echo, gated-reverb snare, detuned square lead, robotic "ah" choir |

Each new station has five songs (own key, chord loops, tune, form; two forms alternate), four DJ lines and its own ident sound. Songs: intro, verse, pre-chorus (pop stations), chorus or hook, bridge, outro. Words are never sung; voices are a formant-filtered synth ("ooh", "ah", "hey", syllables). Only the DJ lines are spoken words. Menu theme: 82 bpm A minor. Play theme: 140 bpm E minor.

## 3.0 Numbers from `stations.mjs` (60 s each, the game's own audio graph, offline)

| Scene | Song on air | bpm asked / found | RMS dBFS | True peak dBFS | Sub (<100 Hz) % | Treble (>4 kHz) % | Step cost mean / worst ms |
|---|---|---|---|---|---|---|---|
| 0 Neon Daydream, song 1 | Glitter Parking Lot | 124 / 123.8 | -23.6 | -9.9 | 74 | 1.38 | 0.12 / 2.4 |
| 0 Neon Daydream, song 2 | Confetti Elevator | 124 / 123.8 | -23.7 | -9.5 | 70 | 1.54 | 0.18 / 3.4 |
| 1 Pier Lounge | Blue Hour at the Pier | 88 / 88.0 | -24.8 | -5.0 | 29 | 1.10 | 0.14 / 1.3 |
| 2 Rust Radio | Gravel in the Gearbox | 126 / 126.3 | -22.9 | -4.5 | 21 | 1.05 | 0.12 / 0.6 |
| 3 Low Tide | Salt on the Dashboard | 76 / 76.0 | -23.6 | -6.1 | 41 | 0.21 | 0.10 / 3.4 |
| 4 Dusty Crates, song 1 | Cracked Coffee Cup | 91 / 91.0 | -23.0 | -7.8 | 74 | 0.38 | 0.20 / 1.7 |
| 4 Dusty Crates, song 2 | Corner Store Philosophy | 91 / 91.0 | -22.9 | -8.0 | 72 | 0.37 | 0.17 / 1.0 |
| 5 Night Shift, song 1 | Parking Garage Palace | 140 / 139.8 | -23.2 | -9.8 | 74 | 0.44 | 0.13 / 2.3 |
| 5 Night Shift, song 2 | Neon Cheetah | 140 / 139.8 | -22.5 | -10.4 | 81 | 0.30 | 0.13 / 0.7 |
| 6 Velvet Haze, song 1 | Moonroof Season | 74 / 74.0 | -23.7 | -9.9 | 72 | 0.15 | 0.11 / 1.1 |
| 6 Velvet Haze, song 2 | Soft Focus | 74 / 74.0 | -23.6 | -10.0 | 75 | 0.14 | 0.16 / 1.3 |
| 7 Cherry Pillow, song 1 | Sticker on the Window | 100 / 100.0 | -24.6 | -8.8 | 65 | 2.61 | 0.11 / 0.9 |
| 7 Cherry Pillow, song 2 | Pillow Fort Weather | 100 / 100.0 | -24.4 | -8.8 | 67 | 2.48 | 0.11 / 0.9 |
| 8 Laser Lagoon, song 1 | Chrome Palm Trees | 110 / 110.0 | -24.1 | -9.4 | 66 | 0.96 | 0.20 / 1.0 |
| 8 Laser Lagoon, song 2 | Midnight Arcade | 110 / 110.0 | -24.3 | -9.7 | 66 | 0.70 | 0.14 / 0.8 |
| Menu theme | | 82 / 82.0 | -23.5 | -7.3 | 68 | 0.08 | n/a |
| Play theme, full intensity | | 140 / 139.8 | -19.3 | -5.7 | 67 | 0.16 | n/a |
| Play theme, 0.45 intensity | | 140 / 139.8 | -23.4 | -11.6 | 83 | 0.36 | n/a |

Other checked results: all nine stations lie between -24.8 and -22.9 dBFS RMS (mean -23.7: within 2 dB). No NaN or Infinity anywhere; DC offset negligible. Snare/clap on beats 2 and 4 (boom-bap, pop, synth-pop, bedroom pop, cloud) and on beat 3 for trap, all at 1.4 times or more the other beats; four on the floor for dance-pop; chorus or hook differs from the verse in every new station (level +0.5 to +2.0 dB, spectrum 1.8 to 4.6 dB apart); second songs differ in key and title on every new station; dance-pop is brighter than trap; the menu theme is darker than dance-pop; the play theme is 4.0 dB louder at full than at 0.45.

## 4.0 What it costs

| # | Item | Cost |
|---|---|---|
| 4.1 | Script time per sequencer step (one sixteenth note, scheduled 0.8 s ahead) | mean 0.1 to 0.25 ms; the worst single step in a minute was 1 to 3.4 ms (first calls, garbage collection). At 17 fps that is 0 to 2 steps a frame |
| 4.2 | Start-up | drum and sound buffers are made one a job after start-up (about 20 sounds); songs one a job; the loops for other cars' radios rendered once off the main thread |
| 4.3 | Per frame | nothing beyond the due step; nothing made per frame; the menu and play scores make no nodes (unchanged, checked by `music.mjs`) |
| 4.4 | Audio thread | a note is a handful of short-lived nodes, let go when it ends; the band is wired to the radio only while a new station plays |
| 4.5 | Shaders | none |

## 5.0 Every test, exit code on the final commit

| Test | Exit |
|---|---|
| `music.mjs` | 0 |
| `audio.mjs` | 0 |
| `audio_glitch.mjs` | 0 |
| `stations.mjs` | 0 (151 of 151) |
| `reload.mjs` | 0 |
| `uicheck.mjs` | 0 |
| `wave3.mjs` | 0 |
| `missions.mjs` | 0 |
| `glass.mjs` | 0 |
| `weather.mjs` | 0 |
| `skyflash.mjs verylow` | 0 |
| `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | 0 |
| `straight.test.mjs` (node) | 0 |

Test files changed: `audio.mjs` (the first radio scene is now `radio_neon`, 124 bpm; the sting check looks for Neon Daydream's sung chord A-flat, C, E-flat). `music.mjs` and `audio_glitch.mjs` needed no change. Small hooks outside the music files: `venues.js` (the club plays station 0, Neon Daydream FM, instead of Circuit 9), `phone/radio.js` (genre label), `soundtest.js` (extra scenes for the new test and a profiling hook), `style.css` (the radio HUD line wraps on two lines), `audio.js` (HUD text).

## 6.0 What could not be verified

| # | Item |
|---|---|
| 6.1 | Nobody has listened. The numbers show tempo, level, drum placement, sections and key changes; they do not show whether it sounds good, whether the vocal-like synth is pleasant or silly, or whether the genres read as hip-hop and pop to a person. The owner should listen to each station. (Needs Discussion) |
| 6.2 | The mixes are bass-heavy by the numbers: 65 to 83 % of the power is below 100 Hz in the new stations (the old jazz and rock stations: 21 to 29 %). Small speakers may make them thin on the bass and the kick may dominate. Likely first thing to retune by ear. (Needs Discussion) |
| 6.3 | The "songs differ" and "sections differ" checks are loose (spectrum and key, not the tune itself). |
| 6.4 | The play theme at full intensity (-19.3 dBFS) is louder than the stations (about -23.7); this is on purpose (a chase) and the radio ducks under it, but it was not heard. |
| 6.5 | Ducking under voices and gunfire is unchanged code (the radio and score buses keep the same ducks); not re-measured with the new stations beyond `music.mjs`. |
| 6.6 | Not run in a real browser with a real audio device: clicks on station switching are covered by the existing graph/leak/stall tests (`music.mjs`, `audio_glitch.mjs`), not by listening. |

## 7.0 Simplified

| # | Item |
|---|---|
| 7.1 | The "flow" is syllables on a rhythm with rhyming vowels, not words. The pop vocals are "ooh/ah/hey" chops; no sung words. |
| 7.2 | Each new station has five songs; the order is fixed (a loop), the keys and chord loops differ per song. Two form variants alternate. |
| 7.3 | Ducking is a dip on the chord and bass buses at each kick (no true sidechain compressor). |
| 7.4 | Two of the three kept stations (Pier Lounge, Rust Radio) have one song each, as before; they only gained a title. |
| 7.5 | Other cars' radio loops are four bars from the first chorus of each station's first song. |
