# Round 30 sound test

Build: SBS-SandboxSimulator-lite.html

| Group | What | Measured | Expected | OK |
|---|---|---|---|---|
| clean | r30_drive_v8: peak, NaN | -5.9 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_drive_boxer6: peak, NaN | -8.7 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_drive_i4: peak, NaN | -9.0 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_drive_i4sport: peak, NaN | -9.5 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_drive_diesel4: peak, NaN | -6.9 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_drive_electric: peak, NaN | -11.7 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_view_out: peak, NaN | -9.5 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_view_in: peak, NaN | -6.8 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_slide_dry: peak, NaN | -7.0 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_slide_wet: peak, NaN | -12.1 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_slide_dirt: peak, NaN | -8.1 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_slide_grass: peak, NaN | -8.6 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_slide_sand: peak, NaN | -10.1 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_scrub: peak, NaN | -9.2 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_knock_metal: peak, NaN | -5.4 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_knock_plastic: peak, NaN | -11.3 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_knock_wood: peak, NaN | -7.3 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_knock_glass: peak, NaN | -4.7 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_knock_stone: peak, NaN | -5.4 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_crash_6: peak, NaN | -24.5 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_crash_14: peak, NaN | -15.2 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_crash_26: peak, NaN | -6.8 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_scrape: peak, NaN | -10.7 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_store_shop: peak, NaN | -19.1 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_store_restaurant: peak, NaN | -20.1 dBFS, none | below -1 dBFS, none | yes |
| engine | v8: limiter cuts, shift cuts, level flutter on the limiter / in the pull | 13, 2, 2.1 / 0.8 dB | ten or more cuts in the second on the limiter, two gear changes, the limiter 1 dB or more less steady than the pull | yes |
| engine | v8: idle / full throttle | -24.5 / -19.5 dBFS | full throttle above -35 dBFS and louder than idle | yes |
| engine | boxer6: limiter cuts, shift cuts, level flutter on the limiter / in the pull | 13, 2, 2.4 / 1.1 dB | ten or more cuts in the second on the limiter, two gear changes, the limiter 1 dB or more less steady than the pull | yes |
| engine | boxer6: idle / full throttle | -26.7 / -21.1 dBFS | full throttle above -35 dBFS and louder than idle | yes |
| engine | i4: limiter cuts, shift cuts, level flutter on the limiter / in the pull | 13, 2, 2.8 / 1.0 dB | ten or more cuts in the second on the limiter, two gear changes, the limiter 1 dB or more less steady than the pull | yes |
| engine | i4: idle / full throttle | -26.3 / -20.8 dBFS | full throttle above -35 dBFS and louder than idle | yes |
| engine | i4sport: limiter cuts, shift cuts, level flutter on the limiter / in the pull | 13, 2, 2.4 / 1.3 dB | ten or more cuts in the second on the limiter, two gear changes, the limiter 1 dB or more less steady than the pull | yes |
| engine | i4sport: idle / full throttle | -26.5 / -21.7 dBFS | full throttle above -35 dBFS and louder than idle | yes |
| engine | diesel4: limiter cuts, shift cuts, level flutter on the limiter / in the pull | 13, 2, 3.1 / 1.2 dB | ten or more cuts in the second on the limiter, two gear changes, the limiter 1 dB or more less steady than the pull | yes |
| engine | diesel4: idle / full throttle | -29.0 / -19.1 dBFS | full throttle above -35 dBFS and louder than idle | yes |
| engine | electric: limiter cuts, shift cuts, level flutter on the limiter / in the pull | 0, 2, 0.4 / 0.7 dB | no limiter on an electric motor; two gear changes | yes |
| engine | electric: idle / full throttle | -30.3 / -22.5 dBFS | full throttle above -35 dBFS and louder than idle | yes |
| engine | turbo four: blow-off valve on the lift | 4 | one or more | yes |
| engine | pops on the lift: V8 / diesel van | 5 / 0 | the V8 crackles, the diesel does not | yes |
| engine | the two most alike engines in the pull (mean third-octave difference) | v8 / i4: 2.3 dB | 1.5 dB or more: each engine type has its own character | yes |
| perspective | highs (5-12 kHz against 0.2-5 kHz): outside / from the seat | -18.6 / -21.9 dB | the cabin keeps 2 dB or more of the highs out | yes |
| tyres | dry: slide against rolling, centroid of the slide | 16.4 dB, 1754 Hz | the slide 3 dB or more above the rolling | yes |
| tyres | wet: slide against rolling, centroid of the slide | 7.0 dB, 3217 Hz | the slide 3 dB or more above the rolling | yes |
| tyres | dirt: slide against rolling, centroid of the slide | 4.4 dB, 1654 Hz | the slide 3 dB or more above the rolling | yes |
| tyres | grass: slide against rolling, centroid of the slide | 5.2 dB, 250 Hz | the slide 3 dB or more above the rolling | yes |
| tyres | sand: slide against rolling, centroid of the slide | 4.8 dB, 862 Hz | the slide 3 dB or more above the rolling | yes |
| tyres | the two most alike grounds in a slide (mean third-octave difference) | wet / dirt: 2.8 dB | 1.5 dB or more: every ground sounds its own | yes |
| tyres | squeal band above its neighbours: dry / wet road | 17.0 / 6.7 dB | the dry road sings 3 dB or more more than the wet one | yes |
| tyres | low share of the slide (60-900 Hz against 0.9-8 kHz): grass / dirt | 12.1 / -2.6 dB | grass is the duller by 3 dB or more | yes |
| tyres | scrub at the edge of grip against rolling; the squeal after it | 6.1 dB, 11.8 dB | the scrub 2 dB or more above rolling, the squeal above the scrub | yes |
| crash | scrape along a wall against rolling | 16.0 dB | 6 dB or more | yes |
| knock | metal: level of the hit, ring 0.8-1.6 s after it above the quiet before, highs of the hit | -18.5 dBFS, 24.1 dB, -29.1 dB | heard (above -50 dBFS) | yes |
| knock | plastic: level of the hit, ring 0.8-1.6 s after it above the quiet before, highs of the hit | -28.7 dBFS, 2.1 dB, -36.7 dB | heard (above -50 dBFS) | yes |
| knock | wood: level of the hit, ring 0.8-1.6 s after it above the quiet before, highs of the hit | -28.7 dBFS, 2.1 dB, -18.1 dB | heard (above -50 dBFS) | yes |
| knock | glass: level of the hit, ring 0.8-1.6 s after it above the quiet before, highs of the hit | -18.2 dBFS, 27.7 dB, -8.9 dB | heard (above -50 dBFS) | yes |
| knock | stone: level of the hit, ring 0.8-1.6 s after it above the quiet before, highs of the hit | -17.3 dBFS, 2.1 dB, -24.5 dB | heard (above -50 dBFS) | yes |
| knock | ring a second after the hit, above the quiet before it: metal / plastic | 24.1 / 2.1 dB | metal still rings (6 dB or more), plastic has stopped (under 3 dB) | yes |
| knock | highs of the hit: glass / stone | -8.9 / -24.5 dB | glass 6 dB or brighter | yes |
| knock | the two most alike materials (mean third-octave difference) | plastic / stone: 6.8 dB | 2 dB or more: every material sounds its own | yes |
| crash | level by closing speed 6 / 14 / 26 m/s | -40.6 / -30.9 / -23.3 dBFS | each harder crash 3 dB or more louder | yes |
| crash | brightness (2-8 kHz against 40-400 Hz) by closing speed | -33.9 / -30.2 / -14.7 dB | the hardest crash the brightest | yes |
| shop | shop: door chimes (in, out) | 2 | two | yes |
| shop | shop: the fridges' 120 Hz hum against the mids, inside / back outside | 15.2 / 0.5 dB | 6 dB or more stronger inside | yes |
| shop | shop: the chime's first note (1.25-1.4 kHz against 0.6-1.0 kHz) as the door opens | 29.4 dB | 10 dB or more | yes |
| shop | restaurant: door chimes (in, out) | 2 | two | yes |
| shop | restaurant against shop, the same room: the kitchen fan band (250-600 Hz) | -39.4 / -46.9 dB | 3 dB or more louder in the restaurant | yes |
| shop | restaurant: the chime's first note (1.25-1.4 kHz against 0.6-1.0 kHz) as the door opens | 20.9 dB | 10 dB or more | yes |
| budget | voice budget of this build (SBS-SandboxSimulator-lite.html) | tier high, 28 voices (32 built), 120 short sounds at once, 8 passing-car voices built | unchanged: the quality tier (High in the sound test), 32 voices built | yes |
| cost | main thread: the audio update a frame in r30_drive_v8 (median / 99th percentile) | 0.000 / 0.200 ms over 492 frames | median under 0.5 ms, 99 % under 2 ms | yes |
| cost | main thread: the audio update a frame in r30_store_shop (median / 99th percentile) | 0.000 / 0.100 ms over 532 frames | median under 0.5 ms, 99 % under 2 ms | yes |
| cost | main thread: the audio update a frame in r30_slide_grass (median / 99th percentile) | 0.000 / 0.200 ms over 293 frames | median under 0.5 ms, 99 % under 2 ms | yes |

All measurements in range.
