# Sound measurements

Written by `node web/test/audio.mjs`. 29 scenes, 153.3 seconds, 44.1 kHz, 16 bit. Nobody has listened to these files: the numbers say that the sounds are built as intended, not that they are pleasant.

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
| radio_neon.wav | 6 | Radio: Neon Daydream FM |
| radio_lounge.wav | 6 | Radio: Pier Lounge |
| radio_rust.wav | 6 | Radio: Rust Radio |
| siren_pass.wav | 8 (stereo) | A police car with its siren on drives past at 90 km/h, eight metres in front |
| gun_wall.wav | 4.5 | A pistol fired 40 m away in the open, then the same shot with a building in the way |
| indoor.wav | 7 | A hand clap outdoors in open country, then the same in a room of 300 cubic metres with hard walls |
| walls.wav | 7 | On foot Downtown, then indoors: the city through the walls |
| radio_dj.wav | 4.5 | Radio: switching to Neon Daydream FM in the car, and its jingle |
| radio_nearby.wav | 6 | Radio: on foot beside a car waiting at the lights; at 3 s its driver puts Pier Lounge on |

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
| sound test | the screen opens on its own (#soundtest) with its buttons | 46 buttons | 20 or more |
| engine_i4 | peak / rms / DC / largest step | -7.2 dBFS / -20.4 dBFS / 2.1e-5 / 0.105 (13 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| engine_i4 | starter / idle / full throttle near the red line / off the throttle | -28.6 / -27.1 / -16.9 / -26.6 dBFS | full throttle 8 dB or more above idle, lift-off 5 dB or more below full |
| engine_i4 | brightness (centroid) idle / full throttle | 196 / 667 Hz | brighter under load |
| engine_v8 | peak / rms / DC / largest step | -6.6 dBFS / -19.5 dBFS / -6.9e-6 / 0.121 (11 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| engine_v8 | starter / idle / full throttle near the red line / off the throttle | -27.4 / -26.0 / -16.4 / -23.5 dBFS | full throttle 8 dB or more above idle, lift-off 5 dB or more below full |
| engine_v8 | brightness (centroid) idle / full throttle | 173 / 749 Hz | brighter under load |
| engine_v12 | peak / rms / DC / largest step | -6.7 dBFS / -21.3 dBFS / 5.3e-6 / 0.173 (9 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| engine_v12 | starter / idle / full throttle near the red line / off the throttle | -27.8 / -27.6 / -18.4 / -25.7 dBFS | full throttle 8 dB or more above idle, lift-off 5 dB or more below full |
| engine_v12 | brightness (centroid) idle / full throttle | 516 / 1537 Hz | brighter under load |
| steady_i4 | peak / rms / DC / largest step | -7.2 dBFS / -18.8 dBFS / 6.2e-6 / 0.077 (7 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| steady_i4 | firing frequency at 2500 / 5000 rpm | 83.3 / 166.7 Hz (36 / 30 dB above the surroundings) | 83.3 / 166.7 Hz within 1.5 %, 10 dB or more |
| steady_i4 | harmonics 2 to 5 of the firing frequency | 4 of 4 found (167, 250, 333, 417 Hz) | 3 or more |
| steady_i4 | moves with the revs (ratio of the two peaks) | 2.000 | 2.00 within 1.5 % |
| steady_i4 | half orders / centroid / level | 1 % / 308 Hz / -18.2 dBFS | reported |
| steady_v8 | peak / rms / DC / largest step | -6.5 dBFS / -16.8 dBFS / -1.9e-6 / 0.092 (7 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| steady_v8 | firing frequency at 2500 / 5000 rpm | 166.5 / 332.6 Hz (40 / 31 dB above the surroundings) | 166.7 / 333.3 Hz within 1.5 %, 10 dB or more |
| steady_v8 | harmonics 2 to 5 of the firing frequency | 4 of 4 found (333, 500, 666, 833 Hz) | 3 or more |
| steady_v8 | moves with the revs (ratio of the two peaks) | 1.997 | 2.00 within 1.5 % |
| steady_v8 | half orders / centroid / level | 34 % / 285 Hz / -15.9 dBFS | reported |
| steady_v12 | peak / rms / DC / largest step | -7.2 dBFS / -20.4 dBFS / 4.6e-6 / 0.116 (5 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| steady_v12 | firing frequency at 2500 / 5000 rpm | 250.0 / 500.3 Hz (24 / 31 dB above the surroundings) | 250.0 / 500.0 Hz within 1.5 %, 10 dB or more |
| steady_v12 | harmonics 2 to 5 of the firing frequency | 4 of 4 found (500, 750, 1000, 1250 Hz) | 3 or more |
| steady_v12 | moves with the revs (ratio of the two peaks) | 2.001 | 2.00 within 1.5 % |
| steady_v12 | half orders / centroid / level | 15 % / 1208 Hz / -20.9 dBFS | reported |
| steady_diesel | peak / rms / DC / largest step | -7.0 dBFS / -17.9 dBFS / -5.4e-5 / 0.074 (10 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| steady_diesel | firing frequency at 1800 / 3600 rpm | 59.9 / 120.0 Hz (31 / 25 dB above the surroundings) | 60.0 / 120.0 Hz within 1.5 %, 10 dB or more |
| steady_diesel | harmonics 2 to 5 of the firing frequency | 4 of 4 found (120, 180, 240, 300 Hz) | 3 or more |
| steady_diesel | moves with the revs (ratio of the two peaks) | 2.002 | 2.00 within 1.5 % |
| steady_diesel | half orders / centroid / level | 1 % / 230 Hz / -17.5 dBFS | reported |
| tyres_road | peak / rms / DC / largest step | -12.9 dBFS / -30.1 dBFS / -1.0e-5 / 0.038 (8 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| tyres_road | level at about 30 km/h / 150 km/h | -47.8 / -26.1 dBFS | rises 12 dB or more |
| tyres_road | broadband: spread of third-octave bands 150 Hz - 6 kHz / strongest bin above the median | 23.6 dB / 10.5 dB | spread < 30 dB, no bin 18 dB above the median (no tone) |
| tyres_squeal | peak / rms / DC / largest step | -7.0 dBFS / -23.2 dBFS / -1.9e-6 / 0.134 (7 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| tyres_squeal | a narrow band: peak / share of the power within 10 % of it | 1280 Hz / 62 % | peak 700-2000 Hz, share 35 % or more |
| tyres_squeal | the pitch wavers (standard deviation of the tracked peak) | 73 Hz round 1263 Hz | 8 to 250 Hz |
| tyres_squeal | onset and offset: 900-1800 Hz before / during / after the slide | -44.7 / -22.4 / -43.4 dB | during 15 dB or more above before and after |
| tyres_squeal | level rolling / sliding | -29.0 / -20.8 dBFS | the slide 5 dB or more louder |
| tyres_gravel | peak / rms / DC / largest step | -6.7 dBFS / -27.7 dBFS / -1.0e-5 / 0.193 (13 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| tyres_gravel | grainy: variation of the level in 5 ms steps, gravel / smooth road | 0.45 / 0.25 | gravel 1.5 times the road or more |
| tyres_gravel | level rolling / sliding | -28.7 / -26.5 dBFS | louder in the slide |
| wind | peak / rms / DC / largest step | -14.7 dBFS / -32.8 dBFS / -4.2e-6 / 0.048 (10 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| wind | level and centroid at about 60 km/h / 320 km/h | -53.8 / -27.5 dBFS, 656 / 990 Hz | rises 12 dB or more and gets brighter |
| rain | peak / rms / DC / largest step | -13.3 dBFS / -31.2 dBFS / 6.8e-6 / 0.183 (12 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| rain | broadband: spread of third-octave bands 400 Hz - 9 kHz | 13.9 dB | < 25 dB |
| rain | single drops: 2 ms frames standing 2.2 times above the hiss | 5.5 a second | 3 a second or more |
| thunder | peak / rms / DC / largest step | -5.4 dBFS / -22.4 dBFS / -9.6e-6 / 0.193 (44 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| thunder | the first strike (300 m) is heard after | 1.10 s | 1.07 s within 0.1 s (0.2 s + 300 m at 343 m/s) |
| thunder | centroid of the crack / of the rumble two seconds later | 438 / 127 Hz | crack above 400 Hz, rumble below 250 Hz |
| thunder | the second strike (1.4 km): level just before / after it arrives | -36.2 / -18.9 dBFS at 4.78 s | rises |
| thunder | length of the first roll (time above a tenth of its peak) | 2.6 s | 1 s or more |
| city | peak / rms / DC / largest step | -16.3 dBFS / -31.8 dBFS / 3.2e-6 / 0.012 (5 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| city | never a constant hum: variation of the level in half-second steps | 0.28 | 0.08 or more |
| city | share of the power below 300 Hz / 300 Hz - 2 kHz / above | 75 / 23 / 2 % | reported |
| impacts | peak / rms / DC / largest step | -4.3 dBFS / -24.0 dBFS / -4.0e-5 / 0.166 (25 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| impacts | peak of the tap / the knock / the heavy crash | -11.3 / -5.8 / -4.3 dBFS | each louder than the last |
| impacts | glass: power above 3 kHz in the heavy crash against the knock | 6.2 dB more | 6 dB or more |
| impacts | the thump: share of the heavy crash below 120 Hz | -0.3 dB of the total | -12 dB or more |
| impacts | it dies away: level 0.8 s after the knock | -56.1 dBFS | below -45 dBFS |
| horn | peak / rms / DC / largest step | -7.1 dBFS / -25.3 dBFS / 3.4e-7 / 0.122 (8 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| horn | two reeds | 420.0 and 515.9 Hz (46 and 46 dB above the surroundings) | 420 and 516 Hz within 2 %, 10 dB or more |
| horn | bite: power 1.5 - 4 kHz against 300 Hz - 1.5 kHz | 3.0 dB | -12 dB or more |
| horn | attack (10 % to 90 % of the level) | 38 ms | 4 to 90 ms |
| siren | peak / rms / DC / largest step | -13.5 dBFS / -24.6 dBFS / 1.1e-6 / 0.037 (4 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| siren | the wail sweeps between | 662 and 1513 Hz | 650 and 1540 Hz within 6 % |
| siren | sweeps a second: wail / yelp | 0.22 / 3.01 | 0.24 and 3.3 within 25 % |
| siren | level at 80 m / 30 m | -28.9 / -20.4 dBFS | louder when near |
| passby | peak / rms / DC / largest step | -9.4 dBFS / -29.7 dBFS / -7.1e-7 / 0.042 (10 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| passby | left minus right, all / above 1.5 kHz: approaching; leaving | 5.0 / 15.3 dB; -5.1 / -15.2 dB | left by 3 / 9 dB or more, then right by as much |
| passby | loudest at | 3.13 s (-21.5 dBFS) | about 2.97 s, when the car is level with the listener |
| passby | Doppler: a harmonic approaching / leaving | 218.9 / 197.9 Hz, ratio 1.106 | ratio 1.06 to 1.14 (63 km/h past a listener: 1.10) |
| cabin | peak / rms / DC / largest step | -11.2 dBFS / -35.2 dBFS / 5.1e-7 / 0.082 (29 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| cabin | indicator: ticks and the time between them | 6 ticks, 0.32 0.32 0.30 0.32 0.32 s | 0.31 s apart (the lamp blinks 1.6 times a second), 4 or more |
| cabin | menu and race sounds: peak | -15.3 dBFS | -30 to -3 dBFS |
| jet | peak / rms / DC / largest step | -4.8 dBFS / -17.7 dBFS / 1.5e-5 / 0.104 (6 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| jet | level at idle / full power with afterburner | -26.1 / -14.7 dBFS | rises 6 dB or more |
| jet | broadband: spread of third-octave bands 100 Hz - 6 kHz | 33.4 dB | < 35 dB |
| radio_neon | peak / rms / DC / largest step | -7.6 dBFS / -22.4 dBFS / 6.0e-5 / 0.133 (21 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| radio_neon | tempo found in the onsets | 123.7 beats a minute | 124 within 3 % |
| radio_neon | centroid / bass below 150 Hz / treble above 4 kHz / level | 175 Hz / 89 % / 0.5 % / -22.4 dBFS | bass and treble both present |
| radio_lounge | peak / rms / DC / largest step | -5.4 dBFS / -23.3 dBFS / -6.2e-6 / 0.081 (12 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| radio_lounge | tempo found in the onsets | 88.2 beats a minute | 88 within 3 % |
| radio_lounge | centroid / bass below 150 Hz / treble above 4 kHz / level | 279 Hz / 65 % / 1.1 % / -23.3 dBFS | bass and treble both present |
| radio_rust | peak / rms / DC / largest step | -4.8 dBFS / -21.5 dBFS / 1.0e-5 / 0.162 (10 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| radio_rust | tempo found in the onsets | 126.3 beats a minute | 126 within 3 % |
| radio_rust | centroid / bass below 150 Hz / treble above 4 kHz / level | 959 Hz / 26 % / 1.0 % / -21.5 dBFS | bass and treble both present |
| siren_pass | peak / rms / DC / largest step | -7.4 dBFS / -23.4 dBFS / 2.6e-6 / 0.099 (8 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 and < 16 x typical |
| siren_pass | Doppler: middle of the yelp coming / going | 1059 / 939 Hz, ratio 1.128 | 1.146 within 4 % (25 m/s past at 8 m) |
| siren_pass | left minus right above 1.5 kHz: coming / going | 12.3 / -12.7 dB | left, then right, by 6 dB or more |
| siren_pass | loudest at | 4.13 s | about 4 s, when it is level with the listener |
| siren_pass | level at 100 m / 8 m | -32.2 / -15.8 dBFS | 15 dB or more louder close by |
| gun_wall | peak / rms / DC / largest step | -14.9 dBFS / -44.5 dBFS / -2.7e-8 / 0.070 (82 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| gun_wall | level in the open / behind the building (rms; peak) | -35.4 / -46.5 dBFS; -14.9 / -27.1 dBFS | the building takes 6 dB or more off |
| gun_wall | treble over bass (2-8 kHz / 100 Hz-1 kHz), open / behind | -20.1 / -34.2 dB | darker behind the building by 6 dB or more |
| indoor | peak / rms / DC / largest step | -12.3 dBFS / -49.5 dBFS / 2.8e-7 / 0.326 (95 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| indoor | reverberation time from the slope of the tail: outdoors / in the room | 0.00 s (0 ms of tail) / 0.75 s (200 ms) | outdoors under 0.6 s; the room 0.86 s (Sabine) within 35 % |
| indoor | the tail 60 ms after the clap, below the clap: outdoors / in the room | 99.0 / 20.2 dB | the room 6 dB or more nearer the clap |
| walls | peak / rms / DC / largest step | -25.4 dBFS / -42.1 dBFS / 1.8e-6 / 0.004 (8 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| walls | the city 800 Hz-8 kHz / 30-300 Hz: outside / inside | 15.3 / 6.2 dB less inside | treble 12 dB or more less, bass less |
| radio_dj | peak / rms / DC / largest step | -12.9 dBFS / -32.1 dBFS / -8.3e-6 / 0.069 (19 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| radio_dj | the sting's chord A-flat4, C5, E-flat5 | 417.4 Hz (36 dB), 520.6 Hz (40 dB), 619.7 Hz (31 dB) | each within 2 %, 6 dB above the surroundings |
| radio_dj | the band before the jingle / after it (it ducks under the sting and comes back) | -32.4 / -27.3 dBFS | both playing, within 6 dB of each other |
| radio_nearby | peak / rms / DC / largest step | -22.4 dBFS / -36.6 dBFS / 5.0e-6 / 0.004 (6 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| radio_nearby | level 60 Hz-1.6 kHz with the radio on, over off | 8.8 dB more | 3 dB or more |
| radio_nearby | onsets a second (sum of the rises of the level), radio on / off | 1.50 times | 1.3 times or more |
| radio_nearby | level beside the car / in your own car (radio_lounge) | -33.5 / -23.3 dBFS | faint: 10 dB or more below |
| engines | i4 against v8: mean difference of the third-octave spectra at the same revs | 7.4 dB | 3 dB or more |
| engines | i4 against v12: mean difference of the third-octave spectra at the same revs | 9.1 dB | 3 dB or more |
| engines | i4 against diesel4: mean difference of the third-octave spectra at the same revs | 8.8 dB | 3 dB or more |
| engines | v8 against v12: mean difference of the third-octave spectra at the same revs | 11.7 dB | 3 dB or more |
| engines | v8 against diesel4: mean difference of the third-octave spectra at the same revs | 5.3 dB | 3 dB or more |
| engines | v12 against diesel4: mean difference of the third-octave spectra at the same revs | 13.4 dB | 3 dB or more |
| radio | radio_neon against radio_lounge: spectra / tempo | 7.0 dB / 123.7 and 88.2 bpm | spectra 3 dB or more apart |
| radio | radio_neon against radio_rust: spectra / tempo | 5.2 dB / 123.7 and 126.3 bpm | spectra 3 dB or more apart |
| radio | radio_lounge against radio_rust: spectra / tempo | 9.7 dB / 88.2 and 126.3 bpm | spectra 3 dB or more apart |
| fallback | engine without AudioWorklet (ScriptProcessor): mode / firing peak / level against the worklet | script / 83.3 Hz / 0.5 dB | script, 83.3 Hz within 1.5 %, within 2 dB |
| sound test | live context after clicking Tap and Engine | running, engine worklet, clock 61.67 s | running, worklet, clock moving |
