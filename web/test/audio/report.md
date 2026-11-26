# Sound measurements

Written by `node web/test/audio.mjs`. 1 scenes, 4.5 seconds, 44.1 kHz, 16 bit. Nobody has listened to these files: the numbers say that the sounds are built as intended, not that they are pleasant.

| File | Seconds | What it is |
| --- | --- | --- |
| radio_dj.wav | 4.5 | Radio: switching to Neon Daydream FM in the car, and its jingle |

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
| radio_dj | peak / rms / DC / largest step | -12.9 dBFS / -32.1 dBFS / -8.4e-6 / 0.069 (19 x the typical step) | peak < -0.5, rms -50..-12, |DC| < 0.002, step < 0.4 |
| radio_dj | the sting's chord A-flat4, C5, E-flat5 | 417.4 Hz (36 dB), 520.6 Hz (40 dB), 619.7 Hz (31 dB) | each within 2 %, 6 dB above the surroundings |
| radio_dj | the band before the jingle / after it (it ducks under the sting and comes back) | -32.4 / -27.3 dBFS | both playing, within 6 dB of each other |
