# Round 30 sound test

Build: SBS-SandboxSimulator-lite.html

| Group | What | Measured | Expected | OK |
|---|---|---|---|---|
| clean | r30_knock_metal: peak, NaN | -5.4 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_knock_plastic: peak, NaN | -11.3 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_knock_wood: peak, NaN | -7.3 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_knock_glass: peak, NaN | -4.7 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_knock_stone: peak, NaN | -5.4 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_crash_6: peak, NaN | -24.5 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_crash_14: peak, NaN | -15.2 dBFS, none | below -1 dBFS, none | yes |
| clean | r30_crash_26: peak, NaN | -6.8 dBFS, none | below -1 dBFS, none | yes |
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
| budget | voice budget of this build (SBS-SandboxSimulator-lite.html) | tier high, 28 voices (32 built), 120 short sounds at once, 8 passing-car voices built | unchanged: the quality tier (High in the sound test), 32 voices built | yes |

All measurements in range.
