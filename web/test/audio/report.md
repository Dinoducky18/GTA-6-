# Sound measurements

Written by `node web/test/audio.mjs`. 23 scenes, 116.3 seconds, 44.1 kHz, 16 bit. Nobody has listened to these files: the numbers say that the sounds are built as intended, not that they are pleasant.

| File | Seconds | What it is |
| --- | --- | --- |
| engine_i4.wav | 6 | Engine: Toyota Camry (inline four): starter, idle, full throttle to the red line, lift off |
| engine_v8.wav | 6 | Engine: Chevrolet Camaro (V8): starter, idle, full throttle to the red line, lift off |
| engine_v12.wav | 6 | Engine: Lamborghini Aventador (V12): starter, idle, full throttle to the red line, lift off |
| steady_i4.wav | 3.2 | Engine: Toyota Camry (inline four) held at 2500 and 5000 rpm, 70 % load |
| steady_v8.wav | 3.2 | Engine: Chevrolet Camaro (V8) held at 2500 and 5000 rpm, 70 % load |
| steady_v12.wav | 3.2 | Engine: Lamborghini Aventador (V12) held at 2500 and 5000 rpm, 70 % load |
| steady_diesel.wav | 3.2 | Engine: Ford Transit (diesel) held at 1800 and 3600 rpm, 70 % load |
| tyres_road.wav | 4 | Tyres on a dry road, 0 to 160 km/h (engine off) |
| tyres_squeal.wav | 4 | Tyres squealing: a slide that starts, wavers and stops |
| tyres_gravel.wav | 3 | Off the road: gravel under the tyres, then a slide |
| wind.wav | 4 | Wind, 0 to 360 km/h (an aircraft, engine off) |
| rain.wav | 4 | Rain, on foot in the hills |
| thunder.wav | 8 | Thunder: a strike 300 m away, then one 1.4 km away |
| city.wav | 8 | The city, on foot Downtown at midday: far cars, a horn, a siren |
| impacts.wav | 5.5 | Crashes: a tap, a hard knock, a heavy crash with glass; then a lamp post and a soft bump |
| horn.wav | 2.5 | The horn held for a second, then a passing car hoots |
| siren.wav | 7 | A police siren: wail from 80 m, then yelp from 30 m |
| passby.wav | 6 (stereo) | A car drives past from left to right at 63 km/h, six metres away |
| cabin.wav | 7.5 | In the car: door, starter muted, the indicator relay; then the race beeps, cash, the police alert, a click, the fanfare |
| jet.wav | 4 | A jet: idle to full power with the afterburner |
| radio_harbor.wav | 6 | Radio: Harbor FM |
| radio_lounge.wav | 6 | Radio: Pier Lounge |
| radio_rust.wav | 6 | Radio: Rust Radio |

| Scene | Measurement | Result | Expected |
| --- | --- | --- | --- |
| dsp i4 | firing peak at 2275 / 4550 rpm | 75.9 / 151.8 Hz, 33 / 25 dB above its surroundings | 75.8 / 151.7 Hz (rpm / 120 x 4), 10 dB or more |
| dsp i4 | level at 70 % load (rms / peak) | -18.0 / -7.1 dBFS | peak below -3 dBFS, no DC |
| dsp i4sport | firing peak at 2275 / 4550 rpm | 75.9 / 151.8 Hz, 27 / 37 dB above its surroundings | 75.8 / 151.7 Hz (rpm / 120 x 4), 10 dB or more |
| dsp i4sport | level at 70 % load (rms / peak) | -18.0 / -7.7 dBFS | peak below -3 dBFS, no DC |
| dsp diesel4 | firing peak at 2275 / 4550 rpm | 75.9 / 151.8 Hz, 42 / 41 dB above its surroundings | 75.8 / 151.7 Hz (rpm / 120 x 4), 10 dB or more |
| dsp diesel4 | level at 70 % load (rms / peak) | -15.7 / -7.0 dBFS | peak below -3 dBFS, no DC |
| dsp v6 | firing peak at 2275 / 4550 rpm | 113.8 / 227.3 Hz, 35 / 38 dB above its surroundings | 113.8 / 227.5 Hz (rpm / 120 x 6), 10 dB or more |
| dsp v6 | level at 70 % load (rms / peak) | -14.9 / -6.7 dBFS | peak below -3 dBFS, no DC |
| dsp v8 | firing peak at 2275 / 4550 rpm | 151.7 / 303.3 Hz, 37 / 37 dB above its surroundings | 151.7 / 303.3 Hz (rpm / 120 x 8), 10 dB or more |
| dsp v8 | level at 70 % load (rms / peak) | -15.8 / -7.4 dBFS | peak below -3 dBFS, no DC |
| dsp v8truck | firing peak at 2275 / 4550 rpm | 151.7 / 303.3 Hz, 33 / 35 dB above its surroundings | 151.7 / 303.3 Hz (rpm / 120 x 8), 10 dB or more |
| dsp v8truck | level at 70 % load (rms / peak) | -15.0 / -6.8 dBFS | peak below -3 dBFS, no DC |
| dsp v8police | firing peak at 2275 / 4550 rpm | 151.7 / 303.3 Hz, 36 / 34 dB above its surroundings | 151.7 / 303.3 Hz (rpm / 120 x 8), 10 dB or more |
| dsp v8police | level at 70 % load (rms / peak) | -15.6 / -6.8 dBFS | peak below -3 dBFS, no DC |
| dsp v12 | firing peak at 2275 / 4550 rpm | 227.4 / 455.2 Hz, 29 / 29 dB above its surroundings | 227.5 / 455.0 Hz (rpm / 120 x 12), 10 dB or more |
| dsp v12 | level at 70 % load (rms / peak) | -16.3 / -7.0 dBFS | peak below -3 dBFS, no DC |
| dsp bike4 | firing peak at 4200 / 8400 rpm | 140.0 / 280.1 Hz, 29 / 36 dB above its surroundings | 140.0 / 280.0 Hz (rpm / 120 x 4), 10 dB or more |
| dsp bike4 | level at 70 % load (rms / peak) | -18.6 / -7.4 dBFS | peak below -3 dBFS, no DC |
| dsp outboard | firing peak at 2800 / 5600 rpm | 140.0 / 280.4 Hz, 31 / 30 dB above its surroundings | 140.0 / 280.0 Hz (rpm / 120 x 6), 10 dB or more |
| dsp outboard | level at 70 % load (rms / peak) | -15.3 / -7.2 dBFS | peak below -3 dBFS, no DC |
| dsp flat4 | firing peak at 1015 / 2030 rpm | 33.7 / 67.7 Hz, 22 / 34 dB above its surroundings | 33.8 / 67.7 Hz (rpm / 120 x 4), 10 dB or more |
| dsp flat4 | level at 70 % load (rms / peak) | -18.1 / -7.4 dBFS | peak below -3 dBFS, no DC |
| dsp | same seed, same samples | yes | yes |
| dsp i4 | starter whine (900-1800 Hz) while cranking against idling | 261.3 dB | 10 dB or more |
| sound test | the screen opens on its own (#soundtest) with its buttons | 33 buttons | 20 or more |
| engine_i4 | peak / rms / DC / largest step | -7.2 dBFS / -21.1 dBFS / 5.3e-5 / 0.116 (14 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| engine_i4 | starter / idle / full throttle near the red line / off the throttle | -28.8 / -28.8 / -17.0 / -27.2 dBFS | full throttle 8 dB or more above idle, lift-off 5 dB or more below full |
| engine_i4 | brightness (centroid) idle / full throttle | 235 / 717 Hz | brighter under load |
| engine_v8 | peak / rms / DC / largest step | -6.8 dBFS / -20.0 dBFS / 3.1e-5 / 0.136 (11 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| engine_v8 | starter / idle / full throttle near the red line / off the throttle | -27.7 / -27.1 / -16.5 / -24.4 dBFS | full throttle 8 dB or more above idle, lift-off 5 dB or more below full |
| engine_v8 | brightness (centroid) idle / full throttle | 203 / 792 Hz | brighter under load |
| engine_v12 | peak / rms / DC / largest step | -6.1 dBFS / -21.2 dBFS / 3.5e-5 / 0.187 (9 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| engine_v12 | starter / idle / full throttle near the red line / off the throttle | -28.0 / -27.5 / -18.2 / -25.6 dBFS | full throttle 8 dB or more above idle, lift-off 5 dB or more below full |
| engine_v12 | brightness (centroid) idle / full throttle | 540 / 1652 Hz | brighter under load |
| steady_i4 | peak / rms / DC / largest step | -8.2 dBFS / -19.4 dBFS / -2.2e-4 / 0.086 (8 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| steady_i4 | firing frequency at 2500 / 5000 rpm | 83.3 / 166.7 Hz (36 / 30 dB above the surroundings) | 83.3 / 166.7 Hz within 1.5 %, 10 dB or more |
| steady_i4 | harmonics 2 to 5 of the firing frequency | 4 of 4 found (167, 250, 333, 417 Hz) | 3 or more |
| steady_i4 | moves with the revs (ratio of the two peaks) | 2.000 | 2.00 within 1.5 % |
| steady_i4 | half orders / centroid / level | 2 % / 395 Hz / -19.9 dBFS | reported |
| steady_v8 | peak / rms / DC / largest step | -7.0 dBFS / -17.1 dBFS / -2.2e-4 / 0.101 (8 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| steady_v8 | firing frequency at 2500 / 5000 rpm | 166.6 / 332.6 Hz (40 / 33 dB above the surroundings) | 166.7 / 333.3 Hz within 1.5 %, 10 dB or more |
| steady_v8 | harmonics 2 to 5 of the firing frequency | 4 of 4 found (333, 500, 666, 833 Hz) | 3 or more |
| steady_v8 | moves with the revs (ratio of the two peaks) | 1.997 | 2.00 within 1.5 % |
| steady_v8 | half orders / centroid / level | 40 % / 308 Hz / -16.5 dBFS | reported |
| steady_v12 | peak / rms / DC / largest step | -7.5 dBFS / -20.3 dBFS / -1.7e-4 / 0.134 (6 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| steady_v12 | firing frequency at 2500 / 5000 rpm | 250.0 / 500.3 Hz (22 / 31 dB above the surroundings) | 250.0 / 500.0 Hz within 1.5 %, 10 dB or more |
| steady_v12 | harmonics 2 to 5 of the firing frequency | 4 of 4 found (500, 750, 1000, 1250 Hz) | 3 or more |
| steady_v12 | moves with the revs (ratio of the two peaks) | 2.001 | 2.00 within 1.5 % |
| steady_v12 | half orders / centroid / level | 17 % / 1343 Hz / -21.4 dBFS | reported |
| steady_diesel | peak / rms / DC / largest step | -7.2 dBFS / -18.4 dBFS / -2.3e-4 / 0.088 (11 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| steady_diesel | firing frequency at 1800 / 3600 rpm | 59.9 / 120.0 Hz (32 / 25 dB above the surroundings) | 60.0 / 120.0 Hz within 1.5 %, 10 dB or more |
| steady_diesel | harmonics 2 to 5 of the firing frequency | 4 of 4 found (120, 180, 240, 300 Hz) | 3 or more |
| steady_diesel | moves with the revs (ratio of the two peaks) | 2.002 | 2.00 within 1.5 % |
| steady_diesel | half orders / centroid / level | 1 % / 267 Hz / -17.6 dBFS | reported |
| tyres_road | peak / rms / DC / largest step | -12.6 dBFS / -30.6 dBFS / -6.1e-5 / 0.040 (7 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| tyres_road | level at about 30 km/h / 150 km/h | -49.3 / -26.6 dBFS | rises 12 dB or more |
| tyres_road | broadband: spread of third-octave bands 150 Hz - 6 kHz / strongest bin above the median | 20.5 dB / 9.9 dB | spread < 30 dB, no bin 18 dB above the median (no tone) |
| tyres_squeal | peak / rms / DC / largest step | -7.3 dBFS / -22.9 dBFS / -7.0e-5 / 0.137 (7 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| tyres_squeal | a narrow band: peak / share of the power within 10 % of it | 1280 Hz / 59 % | peak 700-2000 Hz, share 35 % or more |
| tyres_squeal | the pitch wavers (standard deviation of the tracked peak) | 74 Hz round 1264 Hz | 8 to 250 Hz |
| tyres_squeal | onset and offset: 900-1800 Hz before / during / after the slide | -44.7 / -22.3 / -42.8 dB | during 15 dB or more above before and after |
| tyres_squeal | level rolling / sliding | -29.2 / -20.6 dBFS | the slide 5 dB or more louder |
| tyres_gravel | peak / rms / DC / largest step | -6.7 dBFS / -27.6 dBFS / 1.3e-3 / 0.230 (13 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| tyres_gravel | grainy: variation of the level in 5 ms steps, gravel / smooth road | 0.49 / 0.26 | gravel 1.5 times the road or more |
| tyres_gravel | level rolling / sliding | -28.7 / -26.2 dBFS | louder in the slide |
| wind | peak / rms / DC / largest step | -14.1 dBFS / -32.7 dBFS / -2.8e-5 / 0.045 (9 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| wind | level and centroid at about 60 km/h / 320 km/h | -54.6 / -27.4 dBFS, 761 / 1039 Hz | rises 12 dB or more and gets brighter |
| rain | peak / rms / DC / largest step | -12.3 dBFS / -31.2 dBFS / -5.2e-6 / 0.185 (12 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| rain | broadband: spread of third-octave bands 400 Hz - 9 kHz | 14.1 dB | < 25 dB |
| rain | single drops: 2 ms frames standing 2.2 times above the hiss | 5.9 a second | 3 a second or more |
| thunder | peak / rms / DC / largest step | -5.5 dBFS / -22.3 dBFS / -5.7e-4 / 0.192 (44 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| thunder | the first strike (300 m) is heard after | 1.10 s | 1.07 s within 0.1 s (0.2 s + 300 m at 343 m/s) |
| thunder | centroid of the crack / of the rumble two seconds later | 451 / 130 Hz | crack above 400 Hz, rumble below 250 Hz |
| thunder | the second strike (1.4 km): level just before / after it arrives | -35.8 / -18.7 dBFS at 4.78 s | rises |
| thunder | length of the first roll (time above a tenth of its peak) | 2.6 s | 1 s or more |
| city | peak / rms / DC / largest step | -16.4 dBFS / -31.2 dBFS / 5.3e-6 / 0.012 (5 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| city | never a constant hum: variation of the level in half-second steps | 0.30 | 0.08 or more |
| city | share of the power below 300 Hz / 300 Hz - 2 kHz / above | 66 / 34 / 1 % | reported |
| impacts | peak / rms / DC / largest step | -4.2 dBFS / -23.9 dBFS / -2.2e-4 / 0.165 (25 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| impacts | peak of the tap / the knock / the heavy crash | -11.6 / -5.6 / -4.2 dBFS | each louder than the last |
| impacts | glass: power above 3 kHz in the heavy crash against the knock | 6.4 dB more | 6 dB or more |
| impacts | the thump: share of the heavy crash below 120 Hz | -0.4 dB of the total | -12 dB or more |
| impacts | it dies away: level 0.8 s after the knock | -50.3 dBFS | below -45 dBFS |
| horn | peak / rms / DC / largest step | -6.5 dBFS / -24.9 dBFS / -1.2e-4 / 0.133 (9 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| horn | two reeds | 420.0 and 515.9 Hz (49 and 48 dB above the surroundings) | 420 and 516 Hz within 2 %, 10 dB or more |
| horn | bite: power 1.5 - 4 kHz against 300 Hz - 1.5 kHz | 3.0 dB | -12 dB or more |
| horn | attack (10 % to 90 % of the level) | 38 ms | 4 to 90 ms |
| siren | peak / rms / DC / largest step | -13.2 dBFS / -25.4 dBFS / -5.8e-7 / 0.047 (4 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| siren | the wail sweeps between | 661 and 1514 Hz | 650 and 1540 Hz within 6 % |
| siren | sweeps a second: wail / yelp | 0.22 / 3.01 | 0.24 and 3.3 within 25 % |
| siren | level at 80 m / 30 m | -29.3 / -21.3 dBFS | louder when near |
| passby | peak / rms / DC / largest step | -10.7 dBFS / -29.4 dBFS / -1.3e-6 / 0.076 (11 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| passby | left minus right: approaching / leaving | 16.9 / -16.1 dB | left by 6 dB or more, then right by 6 dB or more |
| passby | loudest at | 3.13 s (-21.6 dBFS) | about 2.97 s, when the car is level with the listener |
| passby | Doppler: a harmonic approaching / leaving | 218.7 / 197.9 Hz, ratio 1.105 | ratio 1.06 to 1.14 (63 km/h past a listener: 1.10) |
| cabin | peak / rms / DC / largest step | -11.8 dBFS / -35.2 dBFS / 4.9e-5 / 0.082 (29 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| cabin | indicator: ticks and the time between them | 6 ticks, 0.32 0.32 0.30 0.32 0.32 s | 0.31 s apart (the lamp blinks 1.6 times a second), 4 or more |
| cabin | menu and race sounds: peak | -15.3 dBFS | -30 to -3 dBFS |
| jet | peak / rms / DC / largest step | -5.0 dBFS / -17.8 dBFS / -1.7e-4 / 0.104 (6 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| jet | level at idle / full power with afterburner | -26.1 / -14.9 dBFS | rises 6 dB or more |
| jet | broadband: spread of third-octave bands 100 Hz - 6 kHz | 33.2 dB | < 35 dB |
| radio_harbor | peak / rms / DC / largest step | -5.7 dBFS / -23.7 dBFS / -3.9e-5 / 0.230 (19 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| radio_harbor | tempo found in the onsets | 104.3 beats a minute | 104 within 3 % |
| radio_harbor | centroid / bass below 150 Hz / treble above 4 kHz / level | 536 Hz / 56 % / 2.9 % / -23.7 dBFS | bass and treble both present |
| radio_lounge | peak / rms / DC / largest step | -5.2 dBFS / -23.4 dBFS / -6.1e-5 / 0.083 (12 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| radio_lounge | tempo found in the onsets | 88.2 beats a minute | 88 within 3 % |
| radio_lounge | centroid / bass below 150 Hz / treble above 4 kHz / level | 273 Hz / 66 % / 1.1 % / -23.4 dBFS | bass and treble both present |
| radio_rust | peak / rms / DC / largest step | -4.8 dBFS / -21.9 dBFS / -3.1e-5 / 0.156 (10 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| radio_rust | tempo found in the onsets | 126.3 beats a minute | 126 within 3 % |
| radio_rust | centroid / bass below 150 Hz / treble above 4 kHz / level | 894 Hz / 28 % / 1.1 % / -21.9 dBFS | bass and treble both present |
| engines | i4 against v8: mean difference of the third-octave spectra at the same revs | 7.2 dB | 3 dB or more |
| engines | i4 against v12: mean difference of the third-octave spectra at the same revs | 8.9 dB | 3 dB or more |
| engines | i4 against diesel4: mean difference of the third-octave spectra at the same revs | 8.8 dB | 3 dB or more |
| engines | v8 against v12: mean difference of the third-octave spectra at the same revs | 11.7 dB | 3 dB or more |
| engines | v8 against diesel4: mean difference of the third-octave spectra at the same revs | 5.2 dB | 3 dB or more |
| engines | v12 against diesel4: mean difference of the third-octave spectra at the same revs | 13.6 dB | 3 dB or more |
| radio | radio_harbor against radio_lounge: spectra / tempo | 6.2 dB / 104.3 and 88.2 bpm | spectra 3 dB or more apart |
| radio | radio_harbor against radio_rust: spectra / tempo | 5.0 dB / 104.3 and 126.3 bpm | spectra 3 dB or more apart |
| radio | radio_lounge against radio_rust: spectra / tempo | 9.7 dB / 88.2 and 126.3 bpm | spectra 3 dB or more apart |
| fallback | engine without AudioWorklet (ScriptProcessor): mode / firing peak / level against the worklet | script / 83.3 Hz / -0.3 dB | script, 83.3 Hz within 1.5 %, within 2 dB |
| sound test | live context after clicking Tap and Engine | running, engine worklet, clock 62.85 s | running, worklet, clock moving |
