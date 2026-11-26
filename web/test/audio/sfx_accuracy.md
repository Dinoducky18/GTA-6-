# Sound-effect accuracy measurements

Written by `node web/test/sfx_accuracy.mjs`. 138 measurements. Nobody has listened to these sounds: the numbers say that they behave as the physics says, not that they are pleasant.

| Section | Measurement | Result | Expected |
| --- | --- | --- | --- |
| engine | i4: firing frequency, rpm x 4 / 120, five rpm points | +0.24, +0.15, -0.12, -0.12, +0.03 % | every one within 3 % |
| engine | i4sport: firing frequency, rpm x 4 / 120, five rpm points | +0.24, +0.15, -0.12, -0.12, +0.03 % | every one within 3 % |
| engine | diesel4: firing frequency, rpm x 4 / 120, five rpm points | +0.22, +0.19, -0.17, -0.17, +0.08 % | every one within 3 % |
| engine | v6: firing frequency, rpm x 6 / 120, five rpm points | +0.30, -0.18, +0.01, -0.01, -0.10 % | every one within 3 % |
| engine | v8: firing frequency, rpm x 8 / 120, five rpm points | -0.29, -0.07, +0.00, -0.15, -0.15 % | every one within 3 % |
| engine | v8truck: firing frequency, rpm x 8 / 120, five rpm points | +0.12, -0.04, +0.02, -0.15, -0.15 % | every one within 3 % |
| engine | v8police: firing frequency, rpm x 8 / 120, five rpm points | +0.10, -0.04, +0.01, -0.16, -0.16 % | every one within 3 % |
| engine | v12: firing frequency, rpm x 12 / 120, five rpm points | +0.13, -0.00, +0.02, -0.01, +0.04 % | every one within 3 % |
| engine | bike4: firing frequency, rpm x 4 / 120, five rpm points | -0.07, -0.03, +0.01, -0.01, -0.05 % | every one within 3 % |
| engine | outboard: firing frequency, rpm x 6 / 120, five rpm points | +0.70, +0.01, -0.17, +0.29, +0.17 % | every one within 3 % |
| engine | i3: firing frequency, rpm x 3 / 120, five rpm points | -0.22, +0.18, +0.16, -0.05, +0.04 % | every one within 3 % |
| engine | boxer4: firing frequency, rpm x 4 / 120, five rpm points | -0.81, +0.06, -0.22, -0.00, -0.09 % | every one within 3 % |
| engine | boxer6: firing frequency, rpm x 6 / 120, five rpm points | -0.00, -0.03, +0.03, -0.01, -0.03 % | every one within 3 % |
| engine | dieselhd: firing frequency, rpm x 6 / 120, five rpm points | -0.47, +0.07, +0.14, -0.07, +0.15 % | every one within 3 % |
| engine | electric: whine at 12 x rpm/60 against the line found, five rpm points | -0.01, -0.01, -0.01, -0.00, +0.00 % | every one within 3 % |
| engine | flat4: firing frequency, rpm x 4 / 120, five rpm points | -0.13, -0.07, -0.19, +0.02, -0.04 % | every one within 3 % |
| engine | i4: idle level against 50 % revs under load / variation of the 100 ms level at idle | -27.4 / -17.1 dBFS (10.3 dB), variation 0.10 | idle 8 dB or more quieter, variation under 0.5 |
| engine | i4sport: idle level against 50 % revs under load / variation of the 100 ms level at idle | -27.9 / -16.1 dBFS (11.9 dB), variation 0.10 | idle 8 dB or more quieter, variation under 0.5 |
| engine | diesel4: idle level against 50 % revs under load / variation of the 100 ms level at idle | -27.2 / -17.6 dBFS (9.7 dB), variation 0.10 | idle 8 dB or more quieter, variation under 0.5 |
| engine | v6: idle level against 50 % revs under load / variation of the 100 ms level at idle | -26.3 / -14.9 dBFS (11.4 dB), variation 0.06 | idle 8 dB or more quieter, variation under 0.5 |
| engine | v8: idle level against 50 % revs under load / variation of the 100 ms level at idle | -25.4 / -15.7 dBFS (9.7 dB), variation 0.07 | idle 8 dB or more quieter, variation under 0.5 |
| engine | v8truck: idle level against 50 % revs under load / variation of the 100 ms level at idle | -24.8 / -14.4 dBFS (10.4 dB), variation 0.05 | idle 8 dB or more quieter, variation under 0.5 |
| engine | v8police: idle level against 50 % revs under load / variation of the 100 ms level at idle | -25.6 / -15.9 dBFS (9.7 dB), variation 0.04 | idle 8 dB or more quieter, variation under 0.5 |
| engine | v12: idle level against 50 % revs under load / variation of the 100 ms level at idle | -25.7 / -16.0 dBFS (9.7 dB), variation 0.02 | idle 8 dB or more quieter, variation under 0.5 |
| engine | bike4: idle level against 50 % revs under load / variation of the 100 ms level at idle | -28.0 / -17.5 dBFS (10.5 dB), variation 0.04 | idle 8 dB or more quieter, variation under 0.5 |
| engine | outboard: idle level against 50 % revs under load / variation of the 100 ms level at idle | -26.3 / -14.3 dBFS (12.0 dB), variation 0.09 | idle 8 dB or more quieter, variation under 0.5 |
| engine | i3: idle level against 50 % revs under load / variation of the 100 ms level at idle | -27.8 / -16.6 dBFS (11.1 dB), variation 0.07 | idle 8 dB or more quieter, variation under 0.5 |
| engine | boxer4: idle level against 50 % revs under load / variation of the 100 ms level at idle | -28.2 / -16.9 dBFS (11.3 dB), variation 0.11 | idle 8 dB or more quieter, variation under 0.5 |
| engine | boxer6: idle level against 50 % revs under load / variation of the 100 ms level at idle | -27.1 / -17.5 dBFS (9.6 dB), variation 0.06 | idle 8 dB or more quieter, variation under 0.5 |
| engine | dieselhd: idle level against 50 % revs under load / variation of the 100 ms level at idle | -25.5 / -15.2 dBFS (10.2 dB), variation 0.08 | idle 8 dB or more quieter, variation under 0.5 |
| engine | flat4: idle level against 50 % revs under load / variation of the 100 ms level at idle | -28.0 / -17.5 dBFS (10.5 dB), variation 0.07 | idle 8 dB or more quieter, variation under 0.5 |
| engine | i4: 0.4 - 2 kHz at full throttle against coasting at the same revs | 8.0 dB more | 4 dB or more |
| engine | i4sport: 0.4 - 2 kHz at full throttle against coasting at the same revs | 6.3 dB more | 4 dB or more |
| engine | diesel4: 0.4 - 2 kHz at full throttle against coasting at the same revs | 10.2 dB more | 4 dB or more |
| engine | v6: 0.4 - 2 kHz at full throttle against coasting at the same revs | 8.9 dB more | 4 dB or more |
| engine | v8: 0.4 - 2 kHz at full throttle against coasting at the same revs | 7.7 dB more | 4 dB or more |
| engine | v8truck: 0.4 - 2 kHz at full throttle against coasting at the same revs | 11.1 dB more | 4 dB or more |
| engine | v8police: 0.4 - 2 kHz at full throttle against coasting at the same revs | 9.7 dB more | 4 dB or more |
| engine | v12: 0.4 - 2 kHz at full throttle against coasting at the same revs | 4.1 dB more | 4 dB or more |
| engine | bike4: 0.4 - 2 kHz at full throttle against coasting at the same revs | 4.6 dB more | 4 dB or more |
| engine | outboard: 0.4 - 2 kHz at full throttle against coasting at the same revs | 12.3 dB more | 4 dB or more |
| engine | i3: 0.4 - 2 kHz at full throttle against coasting at the same revs | 6.5 dB more | 4 dB or more |
| engine | boxer4: 0.4 - 2 kHz at full throttle against coasting at the same revs | 8.7 dB more | 4 dB or more |
| engine | boxer6: 0.4 - 2 kHz at full throttle against coasting at the same revs | 5.5 dB more | 4 dB or more |
| engine | dieselhd: 0.4 - 2 kHz at full throttle against coasting at the same revs | 8.6 dB more | 4 dB or more |
| engine | flat4: 0.4 - 2 kHz at full throttle against coasting at the same revs | 8.4 dB more | 4 dB or more |
| engine | overrun pops: the treble (above 1.5 kHz) the pops add in the second after lifting off, tuned engines | i4sport +4.1, v8 +7.7, v12 +5.1, bike4 +1.8, boxer6 +3.6 | each 1.5 dB or more, the mean 3 dB or more |
| engine | overrun pops, ordinary engines (an ordinary four, a boat, a diesel) | i4 -0.1, outboard +0.0, diesel4 +0.0 | each under 1 dB |
| engine | i4: rev limiter: level modulation at the red line / just below, strongest rate | 0.29 / 0.03, 13.0 Hz | at the line 1.5 times the modulation below, 11 - 15 Hz |
| engine | v8: rev limiter: level modulation at the red line / just below, strongest rate | 0.24 / 0.06, 13.0 Hz | at the line 1.5 times the modulation below, 11 - 15 Hz |
| engine | v12: rev limiter: level modulation at the red line / just below, strongest rate | 0.19 / 0.06, 13.0 Hz | at the line 1.5 times the modulation below, 11 - 15 Hz |
| engine | diesel4: 1 - 4 kHz energy the knock adds at 10 % and 25 % of the rev range | +5.6, +5.5 dB | 4 dB or more (the clatter) |
| engine | dieselhd: 1 - 4 kHz energy the knock adds at 10 % and 25 % of the rev range | +5.5, +5.7 dB | 4 dB or more (the clatter) |
| engine | electric: level at a stand / driving at 40 % of the range | -Infinity / -19.1 dBFS | silent at a stand (under -70), 30 dB or more louder driving |
| engine | electric: 0.3 - 6 kHz at full torque against light torque, same speed | 5.8 dB more | 4 dB or more |
| engine | electric against petrol four: share of the power below 300 Hz | 0 % against 45 % | electric far less (a whine, not a throb) |
| engine | i4: revs jump from 2225 to 4505 rpm: overshoot / dip below the start / time to reach the new pitch | 0.5 % / no / 0.05 s | overshoot under 3 %, no dip, within 0.5 s (the 4096-sample window blurs it) |
| engine | v8: revs jump from 2225 to 4505 rpm: overshoot / dip below the start / time to reach the new pitch | 0.2 % / no / 0.03 s | overshoot under 3 %, no dip, within 0.5 s (the 4096-sample window blurs it) |
| engine | v12: revs jump from 2225 to 4505 rpm: overshoot / dip below the start / time to reach the new pitch | 0.5 % / no / 0.05 s | overshoot under 3 %, no dip, within 0.5 s (the 4096-sample window blurs it) |
| engine | electric: revs jump from 2850 to 6130 rpm: overshoot / dip below the start / time to reach the new pitch | 0.0 % / no / 0.10 s | overshoot under 3 %, no dip, within 0.5 s (the 4096-sample window blurs it) |
| engine | i4: gear change, 5360 down to 3650 rpm: pitch before and after it against the revs asked for (18 points) | worst 0.4 % | within 3 % |
| engine | v8: gear change, 5360 down to 3650 rpm: pitch before and after it against the revs asked for (18 points) | worst 0.5 % | within 3 % |
| engine | v12: gear change, 5360 down to 3650 rpm: pitch before and after it against the revs asked for (18 points) | worst 0.2 % | within 3 % |
| guns | pistol: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -22.3 / -8.6 / -6.4 dBFS (crack -13.7 dB re boom) | crack above -34, boom above -26 dBFS |
| guns | pistol: time for the shot to fall 50 dB below its peak (20 m, open country) | 0.47 s | 0.2 s or more, under 3 s |
| guns | smg: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -20.2 / -15.1 / -10.7 dBFS (crack -5.1 dB re boom) | crack above -34, boom above -26 dBFS |
| guns | smg: time for the shot to fall 50 dB below its peak (20 m, open country) | 0.47 s | 0.2 s or more, under 3 s |
| guns | rifle: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -13.5 / -6.9 / -5.8 dBFS (crack -6.6 dB re boom) | crack above -34, boom above -26 dBFS |
| guns | rifle: time for the shot to fall 50 dB below its peak (20 m, open country) | 0.45 s | 0.2 s or more, under 3 s |
| guns | heavy: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -13.9 / -6.6 / -5.9 dBFS (crack -7.2 dB re boom) | crack above -34, boom above -26 dBFS |
| guns | heavy: time for the shot to fall 50 dB below its peak (20 m, open country) | 0.45 s | 0.2 s or more, under 3 s |
| guns | magnum: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -22.9 / -6.6 / -5.4 dBFS (crack -16.3 dB re boom) | crack above -34, boom above -26 dBFS |
| guns | magnum: time for the shot to fall 50 dB below its peak (20 m, open country) | 0.45 s | 0.2 s or more, under 3 s |
| guns | shotgun: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -25.6 / -6.6 / -5.8 dBFS (crack -19.0 dB re boom) | boom above -26 dBFS (a shotgun round is subsonic: a weaker crack) |
| guns | shotgun: time for the shot to fall 50 dB below its peak (20 m, open country) | 0.50 s | 0.2 s or more, under 3 s |
| guns | sniper: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -13.4 / -7.0 / -6.0 dBFS (crack -6.4 dB re boom) | crack above -34, boom above -26 dBFS |
| guns | sniper: time for the shot to fall 50 dB below its peak (20 m, open country) | 0.47 s | 0.2 s or more, under 3 s |
| guns | cannon: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -14.3 / -7.3 / -6.5 dBFS (crack -6.9 dB re boom) | crack above -34, boom above -26 dBFS |
| guns | cannon: time for the shot to fall 50 dB below its peak (20 m, open country) | 0.48 s | 0.2 s or more, under 3 s |
| guns | minigun: crack (above 2 kHz) / boom (below 300 Hz) / whole shot peak at 20 m | -24.0 / -14.0 / -12.8 dBFS (crack -10.0 dB re boom) | crack above -34, boom above -26 dBFS |
| guns | minigun: time for the shot to fall 50 dB below its peak (20 m, open country) | 0.12 s | 0.03 s or more, under 3 s (one round of a stream) |
| guns | crack against boom: rifle / shotgun | -6.6 / -19.0 dB | the rifle 6 dB or more sharper than the shotgun |
| guns | low-end centroid (20 Hz - 1.5 kHz, first 250 ms): pistol / rifle / sniper / cannon | 186 / 126 / 76 / 60 Hz | falls with the size of the charge |
| guns | weapon classes against each other: smallest mean difference of the third-octave spectra | 1.7 dB (sniper/cannon) | 1.5 dB or more |
| guns | suppressed pistol against the plain one: peak / crack above 2 kHz | -27.3 dB / -23.8 dB | peak 15 dB or more down, crack 12 dB or more down |
| places | the same shot: time to fall 45 dB: room / open / suburb / canyon / tunnel | 0.41 / 0.48 / 0.46 / 1.09 / 1.76 s | the room no longer than open country, the canyon and the tunnel longer than open country (the tunnel longest) |
| places | indoors short and dense: tail in a small room against between buildings / in a tunnel | 0.41 s against 1.09 / 1.76 s | the room less than half as long as either |
| places | echo energy (40 ms - 1.3 s against the first 40 ms, per second): open / suburb / canyon / tunnel | -13.5 / -10.5 / -0.9 / 3.9 dB | grows from open to canyon and tunnel |
| places | open country: the loudest return between 0.2 and 0.9 s after the shot (the far slap) | 0.25 s, -24.6 dB re the shot | between 0.2 and 0.9 s, 12 - 45 dB below the shot (it is there, and faint) |
| distance | the shot is heard late: at 20 / 120 / 480 m, the delay against distance / 343 m/s | 75 ms (want 58), 367 ms (want 350), 1419 ms (want 1399) | each within 30 ms |
| distance | crack (above 2 kHz) against the whole shot, peak: 20 / 120 / 480 m | -7.7 / -12.8 / -16.8 dB | the treble falls away with distance |
| distance | level (peak) at 20 / 120 / 480 m | -5.8 / -20.1 / -33.8 dBFS | 20 to 120 m falls 10 - 24 dB (about 6 dB for every doubling, more for the air) |
| auto | rifle at 750 rounds a minute: shots fired / separate shots counted in the audio | 20 / 20 | at least 85 % counted: a stream of shots, not a buzz |
| auto | rifle: voices of the pool busy at most / shots dropped / nodes made per shot / peak (dBFS) | 1 / 0 / 10.2 / -5.7 | at most 3 voices, none dropped, under 14 nodes a shot on average, peak under -1 |
| auto | smg at 1100 rounds a minute: shots fired / separate shots counted in the audio | 30 / 30 | at least 85 % counted: a stream of shots, not a buzz |
| auto | smg: voices of the pool busy at most / shots dropped / nodes made per shot / peak (dBFS) | 1 / 0 / 9.0 / -8.8 | at most 3 voices, none dropped, under 14 nodes a shot on average, peak under -1 |
| auto | minigun at 3000 rounds a minute: shots fired / separate shots counted in the audio | 80 / 80 | at least 85 % counted: a stream of shots, not a buzz |
| auto | minigun: voices of the pool busy at most / shots dropped / nodes made per shot / peak (dBFS) | 1 / 0 / 5.2 / -10.0 | at most 3 voices, none dropped, under 14 nodes a shot on average, peak under -1 |
| hits | centroid of what a bullet meets (0.1 - 12 kHz): metal / glass / wall / wood / dirt / body / water | 3614 / 7129 / 1616 / 340 / 585 / 157 / 940 Hz | metal and glass bright (over 3 kHz), body and dirt dull (under 1.5 kHz) |
| hits | seven materials against each other: smallest mean difference of the third-octave spectra | 3.7 dB (wall/water) | 2 dB or more |
| steps | footsteps on six surfaces: centroid asphalt / grass / sand / wood / gravel / metal | 174 / 2428 / 876 / 181 / 600 / 452 Hz | reported |
| steps | six surfaces against each other: smallest mean difference of the third-octave spectra | 2.2 dB (sand/gravel) | 2 dB or more: the spectrum differs by surface |
| steps | a run against a walk, per surface: peak / centroid | asphalt 5.7 dB, 0.99x; grass 4.6 dB, 2.84x; sand 4.3 dB, 1.85x; wood 5.8 dB, 0.95x; gravel 3.6 dB, 1.10x; metal 9.0 dB, 0.95x | a run 1.5 dB or more harder on at least 5 of the 6 surfaces |
| explosion | near (20 m): share of the power below 80 Hz / 80 - 300 Hz | 84 % / 15 % | sub-bass 25 % or more (a thump that is felt) |
| explosion | near: crack above 2 kHz / thump below 80 Hz, peaks | -21.1 / -11.2 dBFS | crack above -30, thump above -14 |
| explosion | near: time for the rumble to fall 40 dB | 2.51 s | 1.5 s or more, under 6 s (it rolls on) |
| explosion | far (300 m): the boom arrives after / want distance / 343 | 893 ms / 875 ms | within 40 ms |
| explosion | power above 1 kHz against the whole, first half second: 20 m / 300 m | -24.2 / -34.1 dB | far 4 dB or more duller (the air takes the treble) |
| explosion | debris: energy between 1 and 3 s after the blast against the first 0.3 s | -23.3 dB | reported (debris and the tail: under 0 dB) |
| explosion | close (8 m, big): a ringing tone 1 - 3.5 s afterwards: pitch / height above the surrounding spectrum | 4103 Hz / 61.1 dB | 3.8 - 4.6 kHz, 15 dB or more |
| explosion | close, with a car idling: how far the engine bus ducks (gain) | 0.22 | under 0.4 of its level |
| explosion | far (300 m): the level before the blast arrives / just after, rms | -63.2 / -33.4 dBFS | at least 25 dB louder after it arrives |
| crashes | car crash at 4 / 8 / 14 / 22 m/s: peak, dBFS | -28.9 / -21.8 / -15.7 / -10.8 | rises with speed, 12 dB or more from 4 to 22 m/s |
| crashes | the same: treble share (power above 1 kHz against 60 Hz - 12 kHz) | -22.9 / -25.0 / -26.3 / -20.8 dB | brighter with speed: the hardest 3 dB or more brighter than the 8 and the 14 m/s ones (glass and crumpling metal; the 4 m/s tap is too near the quiet of the room to measure) |
| crashes | the thump (centroid 30 - 300 Hz): the hard car crash / the car into a wall; treble share of the splash against the crash | 66 / 46 Hz; -13.1 against -20.8 dB | a wall thumps lower than a car; the splash is brighter than the crash |
| crashes | car / wall / water: mean difference of the third-octave spectra (car-wall, car-water) | 3.2 / 6.1 dB | each 2 dB or more |
| tyres | road noise at 72 km/h: dry / wet / grass / sand: centroid and level | 481 Hz -36.6 dB / 3808 Hz -31.8 dB / 1174 Hz -27.8 dB / 379 Hz -29.4 dB | reported |
| tyres | four surfaces against each other: smallest mean difference of the third-octave spectra | 3.9 dB (dry road/sand) | 2 dB or more |
| tyres | wet road: power 2.5 - 9 kHz (the hiss and the spray) against the dry road | 16.3 dB | 3 dB or more |
| tyres | squeal band (0.7 - 2.6 kHz): 30 m/s with no slip / slip 0.35 / slip 0.9 / 8 m/s with slip 0.8 / 40 m/s with none | -38.8 / -27.5 / -20.6 / -20.4 / -34.7 dB | the slip decides: slip 0.9 and the slow slide 15 dB or more over no slip; fast and gripping 6 dB or less over no slip |
| wind | wind and road at 108 km/h, windows shut / open: power 0.1 - 3 kHz | -34.2 / -29.3 dB | open 4 dB or more louder |
| bumps | suspension: low end (below 150 Hz) in the quiet / the jolt / the landing, dBFS | -30.8 / -16.5 / -9.8 | a jolt 12 dB over the quiet, a landing 3 dB over the jolt |
| siren | Doppler at 30 m/s (108 km/h): the yelp coming / going | 1079 / 930 Hz, ratio 1.161 | 1.182 within 5 % |
| siren | the pitch ratio expected at the far ends (approaching to receding at 30 m/s) | 1.10 / 0.92 | reported |
| horns | car: the two reeds against 420 and 516 Hz | 420.0 and 515.9 Hz | each within 2.5 % |
| horns | truck: the two reeds against 338 and 418 Hz | 338.0 and 417.9 Hz | each within 2.5 % |
| horns | bike: the two reeds against 520 and 655 Hz | 520.0 and 655.0 Hz | each within 2.5 % |
| horns | boat: the two reeds against 300 and 372 Hz | 299.9 and 372.0 Hz | each within 2.5 % |
| horns | centroid: car / truck / bike / boat | 1759 / 1530 / 2132 / 1482 Hz | the boat lowest, the bike highest |
| rain | rain heard from inside a shut car against on foot: centroid | 790 / 2864 Hz | in the car at least 25 % duller (a roof and glass between) |
| mix | worst case, every class at once (5 s): true peak (4 times oversampled) / sample peak / rms | -4.1 / -4.4 / -16.8 dBFS | true peak under -1 dBFS |
| mix | worst case, left and right ears: true peak | -3.8 / -3.5 dBFS | both under -1 dBFS |
| mix | every scene rendered (44): the highest true peak | -3.2 dBFS (gunplace_open) | under -1 dBFS |
| mix | loudness of the classes: the loudest 46 ms, rms, dB re full scale | explosion, 20 m -11.9; rifle shot, 20 m -15.6; pistol shot, 20 m -17.1; hard crash, 22 m/s -17.1; V8 at the red line (engine scene) -18.5; siren, 8 m -19.2; horn -21.2; rain -27.2; the city, downtown -25.7; wind of an aircraft at 360 km/h -24.1; tyres on the road -26.5; footsteps, 3 m -35.4 | reported |
| mix | order: the louder of explosion and rifle shot against a hard crash / the crash against the engine at the red line | 5.2 / 1.4 dB | explosion and guns 2 dB or more above a crash; a crash within 3 dB of the engine or more (never much quieter) |
| mix | order: the rifle shot against the engine, the explosion against the rifle shot | 2.9 / 3.7 dB | the rifle 2 dB or more over the engine, the explosion 0 dB or more over the rifle |
| mix | order: the engine against the ambience (rain, the city downtown) | 7.2 dB | the engine 6 dB or more above both |
| mix | order: a footstep against the engine and the guns | 16.9 / 19.8 dB | both 10 dB or more |
