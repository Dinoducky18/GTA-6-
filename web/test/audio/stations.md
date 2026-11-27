# Stations: what the numbers say

| scene | station | song on air | bpm asked / found | RMS dBFS | true peak dBFS | sub % | treble % | step cost mean / worst ms |
|---|---|---|---|---|---|---|---|---|
| station_0_0 | Neon Daydream FM | Glitter Parking Lot | 124 / 123.8 | -23.6 | -10.0 | 74 | 1.38 | 0.11 / 1.90 |
| station_0_1 | Neon Daydream FM | Confetti Elevator | 124 / 123.8 | -23.7 | -9.5 | 69 | 1.55 | 0.13 / 4.70 |
| station_5_0 | Night Shift 808 | Parking Garage Palace | 140 / 139.8 | -23.2 | -9.8 | 74 | 0.44 | 0.10 / 1.20 |
| station_5_1 | Night Shift 808 | Neon Cheetah | 140 / 139.8 | -22.5 | -10.3 | 81 | 0.30 | 0.09 / 0.80 |
| station_9_0 | Voltage Riot 157 | Static Shock Parade | 157 / 157.0 | -22.9 | -8.6 | 48 | 1.10 | 0.10 / 1.30 |
| station_9_1 | Voltage Riot 157 | Redline Mosh | 157 / 157.0 | -22.7 | -8.5 | 49 | 1.10 | 0.13 / 1.20 |
| station_10_0 | Blue Smoke Radio | Rain on the Overpass | 142 / 142.0 | -21.9 | -9.3 | 79 | 0.28 | 0.11 / 1.10 |
| station_10_1 | Blue Smoke Radio | Glass Hearts at Three | 142 / 142.0 | -22.2 | -9.7 | 78 | 0.29 | 0.11 / 1.60 |
| station_11_0 | Sugarpop Plugg | Bubblegum Pager | 146 / 146.3 | -23.2 | -10.6 | 82 | 0.12 | 0.12 / 3.10 |
| station_11_1 | Sugarpop Plugg | Jellybean Coupe | 146 / 146.3 | -22.9 | -10.5 | 80 | 0.13 | 0.08 / 0.90 |

| check | value | expected | ok |
|---|---|---|---|
| station_0_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_0_0: true peak | -10.0 dBFS | under -1 dBFS | yes |
| station_0_0: RMS | -23.6 dBFS | -27 to -19 dBFS | yes |
| station_0_0: DC offset | 2.1e-6 | under 0.002 | yes |
| station_0_0: tempo from the onsets | 123.8 bpm | 124 within 3 % | yes |
| station_0_0: script time of one sequencer step (mean / worst) | 0.11 / 1.90 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_0_0: snare/clap onsets on beats 2 and 4 against 1 and 3 | 4.42 times (over 19 bars) | 1.4 times or more | yes |
| station_0_0: kick onsets on beat 1 against the mean of the other beats | 1.16 times | 1.0 times or more | yes |
| station_0_0: four on the floor (the weakest beat's kick against the strongest) | 0.83 | 0.4 or more | yes |
| station_0_0: sub bass (20-100 Hz) share of the power | 74 % | 20 % or more | yes |
| station_0_0: the chorus against the verse (level change / spectrum difference) | +1.2 dB / 4.7 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_0_0: DJ lines / titles / name and genre | 4 / 5 / Neon Daydream FM, Dance-pop | at least 3 / at least 3 / both present | yes |
| station_0_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_0_1: true peak | -9.5 dBFS | under -1 dBFS | yes |
| station_0_1: RMS | -23.7 dBFS | -27 to -19 dBFS | yes |
| station_0_1: DC offset | 2.0e-7 | under 0.002 | yes |
| station_0_1: tempo from the onsets | 123.8 bpm | 124 within 3 % | yes |
| station_0_1: script time of one sequencer step (mean / worst) | 0.13 / 4.70 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_5_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_5_0: true peak | -9.8 dBFS | under -1 dBFS | yes |
| station_5_0: RMS | -23.2 dBFS | -27 to -19 dBFS | yes |
| station_5_0: DC offset | 3.1e-6 | under 0.002 | yes |
| station_5_0: tempo from the onsets | 139.8 bpm | 140 within 3 % | yes |
| station_5_0: script time of one sequencer step (mean / worst) | 0.10 / 1.20 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_5_0: snare/clap onsets on beat 3 (half time) against 2 and 4 | 1.46 times (over 26 bars) | 1.4 times or more | yes |
| station_5_0: kick onsets on beat 1 against the mean of the other beats | 3.59 times | 1.0 times or more | yes |
| station_5_0: sub bass (20-100 Hz) share of the power | 74 % | 35 % or more | yes |
| station_5_0: the hook against the verse (level change / spectrum difference) | +0.7 dB / 2.3 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_5_0: DJ lines / titles / name and genre | 4 / 5 / Night Shift 808, Trap | at least 3 / at least 3 / both present | yes |
| station_5_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_5_1: true peak | -10.3 dBFS | under -1 dBFS | yes |
| station_5_1: RMS | -22.5 dBFS | -27 to -19 dBFS | yes |
| station_5_1: DC offset | 9.3e-7 | under 0.002 | yes |
| station_5_1: tempo from the onsets | 139.8 bpm | 140 within 3 % | yes |
| station_5_1: script time of one sequencer step (mean / worst) | 0.09 / 0.80 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_9_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_9_0: true peak | -8.6 dBFS | under -1 dBFS | yes |
| station_9_0: RMS | -22.9 dBFS | -27 to -19 dBFS | yes |
| station_9_0: DC offset | 6.5e-6 | under 0.002 | yes |
| station_9_0: tempo from the onsets | 157.0 bpm | 157 within 3 % | yes |
| station_9_0: script time of one sequencer step (mean / worst) | 0.10 / 1.30 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_9_0: snare/clap onsets on beat 3 (half time) against 2 and 4 | 5.73 times (over 26 bars) | 1.4 times or more | yes |
| station_9_0: kick onsets on beat 1 against the mean of the other beats | 4.49 times | 1.0 times or more | yes |
| station_9_0: sub bass (20-100 Hz) share of the power | 48 % | 25 % or more | yes |
| station_9_0: the hook against the verse (level change / spectrum difference) | +0.3 dB / 2.1 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_9_0: DJ lines / titles / name and genre | 4 / 5 / Voltage Riot 157, Rage | at least 3 / at least 3 / both present | yes |
| station_9_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_9_1: true peak | -8.5 dBFS | under -1 dBFS | yes |
| station_9_1: RMS | -22.7 dBFS | -27 to -19 dBFS | yes |
| station_9_1: DC offset | 1.8e-7 | under 0.002 | yes |
| station_9_1: tempo from the onsets | 157.0 bpm | 157 within 3 % | yes |
| station_9_1: script time of one sequencer step (mean / worst) | 0.13 / 1.20 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_10_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_10_0: true peak | -9.3 dBFS | under -1 dBFS | yes |
| station_10_0: RMS | -21.9 dBFS | -27 to -19 dBFS | yes |
| station_10_0: DC offset | 5.8e-6 | under 0.002 | yes |
| station_10_0: tempo from the onsets | 142.0 bpm | 142 within 3 % | yes |
| station_10_0: script time of one sequencer step (mean / worst) | 0.11 / 1.10 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_10_0: snare/clap onsets on beat 3 (half time) against 2 and 4 | 1.77 times (over 26 bars) | 1.4 times or more | yes |
| station_10_0: kick onsets on beat 1 against the mean of the other beats | 4.08 times | 1.0 times or more | yes |
| station_10_0: sub bass (20-100 Hz) share of the power | 79 % | 30 % or more | yes |
| station_10_0: the hook against the verse (level change / spectrum difference) | -0.7 dB / 2.9 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_10_0: DJ lines / titles / name and genre | 4 / 5 / Blue Smoke Radio, Melodic trap | at least 3 / at least 3 / both present | yes |
| station_10_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_10_1: true peak | -9.7 dBFS | under -1 dBFS | yes |
| station_10_1: RMS | -22.2 dBFS | -27 to -19 dBFS | yes |
| station_10_1: DC offset | 7.9e-6 | under 0.002 | yes |
| station_10_1: tempo from the onsets | 142.0 bpm | 142 within 3 % | yes |
| station_10_1: script time of one sequencer step (mean / worst) | 0.11 / 1.60 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_11_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_11_0: true peak | -10.6 dBFS | under -1 dBFS | yes |
| station_11_0: RMS | -23.2 dBFS | -27 to -19 dBFS | yes |
| station_11_0: DC offset | 2.3e-7 | under 0.002 | yes |
| station_11_0: tempo from the onsets | 146.3 bpm | 146 within 3 % | yes |
| station_11_0: script time of one sequencer step (mean / worst) | 0.12 / 3.10 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_11_0: snare/clap onsets on beat 3 (half time) against 2 and 4 | 2.17 times (over 27 bars) | 1.4 times or more | yes |
| station_11_0: kick onsets on beat 1 against the mean of the other beats | 3.11 times | 1.0 times or more | yes |
| station_11_0: sub bass (20-100 Hz) share of the power | 82 % | 20 % or more | yes |
| station_11_0: the hook against the verse (level change / spectrum difference) | +0.6 dB / 1.6 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_11_0: DJ lines / titles / name and genre | 4 / 5 / Sugarpop Plugg, Plugg | at least 3 / at least 3 / both present | yes |
| station_11_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_11_1: true peak | -10.5 dBFS | under -1 dBFS | yes |
| station_11_1: RMS | -22.9 dBFS | -27 to -19 dBFS | yes |
| station_11_1: DC offset | 3.2e-6 | under 0.002 | yes |
| station_11_1: tempo from the onsets | 146.3 bpm | 146 within 3 % | yes |
| station_11_1: script time of one sequencer step (mean / worst) | 0.08 / 0.90 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| Neon Daydream FM: song 1 against song 2 (spectrum / pitch classes / titles) | 0.9 dB / 0.243 / "Glitter Parking Lot" and "Confetti Elevator" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Night Shift 808: song 1 against song 2 (spectrum / pitch classes / titles) | 1.3 dB / 0.089 / "Parking Garage Palace" and "Neon Cheetah" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Voltage Riot 157: song 1 against song 2 (spectrum / pitch classes / titles) | 0.7 dB / 0.150 / "Static Shock Parade" and "Redline Mosh" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Blue Smoke Radio: song 1 against song 2 (spectrum / pitch classes / titles) | 0.7 dB / 0.216 / "Rain on the Overpass" and "Glass Hearts at Three" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Sugarpop Plugg: song 1 against song 2 (spectrum / pitch classes / titles) | 1.0 dB / 0.235 / "Bubblegum Pager" and "Jellybean Coupe" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| all stations: RMS spread | -23.6 to -21.9 dBFS (mean -22.9) | within 2 dB of the mean | yes |
| rage: treble share against melodic trap and plugg (the fuzzed lead) | 1.10 % against 0.28 % and 0.12 % | rage brighter than melodic trap | yes |
| rage, melodic trap, plugg: three different spectra | 4.8 / 7.1 / 2.9 dB | each pair 1.5 dB or more apart | yes |
| brightness: dance-pop treble share against trap | 1.38 % against 0.44 % | pop brighter | yes |
| trap: sub bass share against every station without an 808 | 74 % against at most 74 % | the most of them | yes |
