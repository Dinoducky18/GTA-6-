# Stations: what the numbers say

| scene | station | song on air | bpm asked / found | RMS dBFS | true peak dBFS | sub % | treble % | step cost mean / worst ms |
|---|---|---|---|---|---|---|---|---|
| station_0_0 | Neon Daydream FM | Glitter Parking Lot | 124 / 123.8 | -26.5 | -12.5 | 74 | 1.38 | 0.12 / 2.10 |
| station_0_1 | Neon Daydream FM | Confetti Elevator | 124 / 123.8 | -26.6 | -11.4 | 70 | 1.54 | 0.19 / 5.60 |
| station_4_0 | Dusty Crates 91.7 | Cracked Coffee Cup | 91 / 91.0 | -25.9 | -10.1 | 74 | 0.38 | 0.25 / 2.70 |
| station_4_1 | Dusty Crates 91.7 | Corner Store Philosophy | 91 / 91.0 | -25.8 | -9.6 | 72 | 0.37 | 0.16 / 0.90 |

| check | value | expected | ok |
|---|---|---|---|
| station_0_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_0_0: true peak | -12.5 dBFS | under -1 dBFS | yes |
| station_0_0: RMS | -26.5 dBFS | -27 to -19 dBFS | yes |
| station_0_0: DC offset | 1.4e-6 | under 0.002 | yes |
| station_0_0: tempo from the onsets | 123.8 bpm | 124 within 3 % | yes |
| station_0_0: script time of one sequencer step (mean / worst) | 0.12 / 2.10 ms | worst under 2 ms | **NO** |
| station_0_0: snare/clap onsets on beats 2 and 4 against 1 and 3 | 5.84 times (over 19 bars) | 1.4 times or more | yes |
| station_0_0: kick onsets on beat 1 against the mean of the other beats | 1.17 times | 1.0 times or more | yes |
| station_0_0: four on the floor (the weakest beat's kick against the strongest) | 0.83 | 0.4 or more | yes |
| station_0_0: sub bass (20-100 Hz) share of the power | 74 % | 20 % or more | yes |
| station_0_0: the chorus against the verse (level change / spectrum difference) | +1.2 dB / 4.6 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_0_0: DJ lines / titles / name and genre | 4 / 5 / Neon Daydream FM, Dance-pop | at least 3 / at least 3 / both present | yes |
| station_0_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_0_1: true peak | -11.4 dBFS | under -1 dBFS | yes |
| station_0_1: RMS | -26.6 dBFS | -27 to -19 dBFS | yes |
| station_0_1: DC offset | 9.5e-8 | under 0.002 | yes |
| station_0_1: tempo from the onsets | 123.8 bpm | 124 within 3 % | yes |
| station_0_1: script time of one sequencer step (mean / worst) | 0.19 / 5.60 ms | worst under 2 ms | **NO** |
| station_4_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_4_0: true peak | -10.1 dBFS | under -1 dBFS | yes |
| station_4_0: RMS | -25.9 dBFS | -27 to -19 dBFS | yes |
| station_4_0: DC offset | 2.8e-6 | under 0.002 | yes |
| station_4_0: tempo from the onsets | 91.0 bpm | 91 within 3 % | yes |
| station_4_0: script time of one sequencer step (mean / worst) | 0.25 / 2.70 ms | worst under 2 ms | **NO** |
| station_4_0: snare/clap onsets on beats 2 and 4 against 1 and 3 | 4.49 times (over 17 bars) | 1.4 times or more | yes |
| station_4_0: kick onsets on beat 1 against the mean of the other beats | 2.78 times | 1.0 times or more | yes |
| station_4_0: sub bass (20-100 Hz) share of the power | 74 % | 20 % or more | yes |
| station_4_0: the hook against the verse (level change / spectrum difference) | +0.7 dB / 1.8 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_4_0: DJ lines / titles / name and genre | 4 / 5 / Dusty Crates 91.7, Boom-bap hip-hop | at least 3 / at least 3 / both present | yes |
| station_4_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_4_1: true peak | -9.6 dBFS | under -1 dBFS | yes |
| station_4_1: RMS | -25.8 dBFS | -27 to -19 dBFS | yes |
| station_4_1: DC offset | 2.4e-6 | under 0.002 | yes |
| station_4_1: tempo from the onsets | 91.0 bpm | 91 within 3 % | yes |
| station_4_1: script time of one sequencer step (mean / worst) | 0.16 / 0.90 ms | worst under 2 ms | yes |
| Neon Daydream FM: song 1 against song 2 (spectrum / pitch classes / titles) | 0.9 dB / 0.249 / "Glitter Parking Lot" and "Confetti Elevator" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Dusty Crates 91.7: song 1 against song 2 (spectrum / pitch classes / titles) | 0.6 dB / 0.138 / "Cracked Coffee Cup" and "Corner Store Philosophy" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| all stations: RMS spread | -26.5 to -25.9 dBFS (mean -26.2) | within 2 dB of the mean | yes |
