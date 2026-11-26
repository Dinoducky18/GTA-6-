# Stations: what the numbers say

| scene | station | song on air | bpm asked / found | RMS dBFS | true peak dBFS | sub % | treble % | step cost mean / worst ms |
|---|---|---|---|---|---|---|---|---|
| station_7_0 | Cherry Pillow Radio | Sticker on the Window | 100 / 100.0 | -24.6 | -8.8 | 65 | 2.61 | 0.15 / 3.30 |
| station_7_1 | Cherry Pillow Radio | Pillow Fort Weather | 100 / 100.0 | -24.4 | -8.8 | 67 | 2.48 | 0.16 / 3.20 |

| check | value | expected | ok |
|---|---|---|---|
| station_7_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_7_0: true peak | -8.8 dBFS | under -1 dBFS | yes |
| station_7_0: RMS | -24.6 dBFS | -27 to -19 dBFS | yes |
| station_7_0: DC offset | 5.7e-8 | under 0.002 | yes |
| station_7_0: tempo from the onsets | 100.0 bpm | 100 within 3 % | yes |
| station_7_0: script time of one sequencer step (mean / worst) | 0.15 / 3.30 ms | at most 2 steps over 2 ms (a first call is compiled), none over 8 ms | **NO** |
| station_7_0: snare/clap onsets on beats 2 and 4 against 1 and 3 | 1.48 times (over 17 bars) | 1.4 times or more | yes |
| station_7_0: kick onsets on beat 1 against the mean of the other beats | 3.65 times | 1.0 times or more | yes |
| station_7_0: sub bass (20-100 Hz) share of the power | 65 % | 10 % or more | yes |
| station_7_0: the chorus against the verse (level change / spectrum difference) | +1.4 dB / 4.3 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_7_0: DJ lines / titles / name and genre | 4 / 5 / Cherry Pillow Radio, Bedroom pop | at least 3 / at least 3 / both present | yes |
| station_7_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_7_1: true peak | -8.8 dBFS | under -1 dBFS | yes |
| station_7_1: RMS | -24.4 dBFS | -27 to -19 dBFS | yes |
| station_7_1: DC offset | 9.7e-8 | under 0.002 | yes |
| station_7_1: tempo from the onsets | 100.0 bpm | 100 within 3 % | yes |
| station_7_1: script time of one sequencer step (mean / worst) | 0.16 / 3.20 ms | at most 2 steps over 2 ms (a first call is compiled), none over 8 ms | yes |
| Cherry Pillow Radio: song 1 against song 2 (spectrum / pitch classes / titles) | 0.8 dB / 0.224 / "Sticker on the Window" and "Pillow Fort Weather" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
