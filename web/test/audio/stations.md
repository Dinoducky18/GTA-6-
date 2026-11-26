# Stations: what the numbers say

| scene | station | song on air | bpm asked / found | RMS dBFS | true peak dBFS | sub % | treble % | step cost mean / worst ms |
|---|---|---|---|---|---|---|---|---|
| station_0_0 | Neon Daydream FM | Glitter Parking Lot | 124 / 123.8 | -23.6 | -9.9 | 74 | 1.38 | 0.12 / 2.40 |
| station_0_1 | Neon Daydream FM | Confetti Elevator | 124 / 123.8 | -23.7 | -9.5 | 70 | 1.54 | 0.18 / 3.40 |
| station_1_0 | Pier Lounge | Blue Hour at the Pier | 88 / 88.0 | -24.8 | -5.0 | 29 | 1.10 | 0.14 / 1.30 |
| station_2_0 | Rust Radio | Gravel in the Gearbox | 126 / 126.3 | -22.9 | -4.5 | 21 | 1.05 | 0.12 / 0.60 |
| station_3_0 | Low Tide | Salt on the Dashboard | 76 / 76.0 | -23.6 | -6.1 | 41 | 0.21 | 0.10 / 3.40 |
| station_4_0 | Dusty Crates 91.7 | Cracked Coffee Cup | 91 / 91.0 | -23.0 | -7.8 | 74 | 0.38 | 0.20 / 1.70 |
| station_4_1 | Dusty Crates 91.7 | Corner Store Philosophy | 91 / 91.0 | -22.9 | -8.0 | 72 | 0.37 | 0.17 / 1.00 |
| station_5_0 | Night Shift 808 | Parking Garage Palace | 140 / 139.8 | -23.2 | -9.8 | 74 | 0.44 | 0.13 / 2.30 |
| station_5_1 | Night Shift 808 | Neon Cheetah | 140 / 139.8 | -22.5 | -10.4 | 81 | 0.30 | 0.13 / 0.70 |
| station_6_0 | Velvet Haze | Moonroof Season | 74 / 74.0 | -23.7 | -9.9 | 72 | 0.15 | 0.11 / 1.10 |
| station_6_1 | Velvet Haze | Soft Focus | 74 / 74.0 | -23.6 | -10.0 | 75 | 0.14 | 0.16 / 1.30 |
| station_7_0 | Cherry Pillow Radio | Sticker on the Window | 100 / 100.0 | -24.6 | -8.8 | 65 | 2.61 | 0.11 / 0.90 |
| station_7_1 | Cherry Pillow Radio | Pillow Fort Weather | 100 / 100.0 | -24.4 | -8.8 | 67 | 2.48 | 0.11 / 0.90 |
| station_8_0 | Laser Lagoon FM | Chrome Palm Trees | 110 / 110.0 | -24.1 | -9.4 | 66 | 0.96 | 0.20 / 1.00 |
| station_8_1 | Laser Lagoon FM | Midnight Arcade | 110 / 110.0 | -24.3 | -9.7 | 66 | 0.70 | 0.14 / 0.80 |
| theme_menu | theme_menu |  | 82 / 82.0 | -23.5 | -7.3 | 68 | 0.08 | NaN / 0.00 |
| theme_play | theme_play |  | 140 / 139.8 | -19.3 | -5.7 | 67 | 0.16 | NaN / 0.00 |
| theme_play_low | theme_play_low |  | 140 / 139.8 | -23.4 | -11.6 | 83 | 0.36 | NaN / 0.00 |

| check | value | expected | ok |
|---|---|---|---|
| station_0_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_0_0: true peak | -9.9 dBFS | under -1 dBFS | yes |
| station_0_0: RMS | -23.6 dBFS | -27 to -19 dBFS | yes |
| station_0_0: DC offset | 1.7e-6 | under 0.002 | yes |
| station_0_0: tempo from the onsets | 123.8 bpm | 124 within 3 % | yes |
| station_0_0: script time of one sequencer step (mean / worst) | 0.12 / 2.40 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_0_0: snare/clap onsets on beats 2 and 4 against 1 and 3 | 5.83 times (over 19 bars) | 1.4 times or more | yes |
| station_0_0: kick onsets on beat 1 against the mean of the other beats | 1.17 times | 1.0 times or more | yes |
| station_0_0: four on the floor (the weakest beat's kick against the strongest) | 0.83 | 0.4 or more | yes |
| station_0_0: sub bass (20-100 Hz) share of the power | 74 % | 20 % or more | yes |
| station_0_0: the chorus against the verse (level change / spectrum difference) | +1.2 dB / 4.6 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_0_0: DJ lines / titles / name and genre | 4 / 5 / Neon Daydream FM, Dance-pop | at least 3 / at least 3 / both present | yes |
| station_0_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_0_1: true peak | -9.5 dBFS | under -1 dBFS | yes |
| station_0_1: RMS | -23.7 dBFS | -27 to -19 dBFS | yes |
| station_0_1: DC offset | 2.6e-7 | under 0.002 | yes |
| station_0_1: tempo from the onsets | 123.8 bpm | 124 within 3 % | yes |
| station_0_1: script time of one sequencer step (mean / worst) | 0.18 / 3.40 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_1_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_1_0: true peak | -5.0 dBFS | under -1 dBFS | yes |
| station_1_0: RMS | -24.8 dBFS | -27 to -19 dBFS | yes |
| station_1_0: DC offset | 1.2e-6 | under 0.002 | yes |
| station_1_0: tempo from the onsets | 88.0 bpm | 88 within 3 % | yes |
| station_1_0: script time of one sequencer step (mean / worst) | 0.14 / 1.30 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_2_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_2_0: true peak | -4.5 dBFS | under -1 dBFS | yes |
| station_2_0: RMS | -22.9 dBFS | -27 to -19 dBFS | yes |
| station_2_0: DC offset | 3.6e-6 | under 0.002 | yes |
| station_2_0: tempo from the onsets | 126.3 bpm | 126 within 3 % | yes |
| station_2_0: script time of one sequencer step (mean / worst) | 0.12 / 0.60 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_3_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_3_0: true peak | -6.1 dBFS | under -1 dBFS | yes |
| station_3_0: RMS | -23.6 dBFS | -27 to -19 dBFS | yes |
| station_3_0: DC offset | 8.4e-7 | under 0.002 | yes |
| station_3_0: tempo from the onsets | 76.0 bpm | 76 within 3 % | yes |
| station_3_0: script time of one sequencer step (mean / worst) | 0.10 / 3.40 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_4_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_4_0: true peak | -7.8 dBFS | under -1 dBFS | yes |
| station_4_0: RMS | -23.0 dBFS | -27 to -19 dBFS | yes |
| station_4_0: DC offset | 2.9e-6 | under 0.002 | yes |
| station_4_0: tempo from the onsets | 91.0 bpm | 91 within 3 % | yes |
| station_4_0: script time of one sequencer step (mean / worst) | 0.20 / 1.70 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_4_0: snare/clap onsets on beats 2 and 4 against 1 and 3 | 4.49 times (over 17 bars) | 1.4 times or more | yes |
| station_4_0: kick onsets on beat 1 against the mean of the other beats | 2.78 times | 1.0 times or more | yes |
| station_4_0: sub bass (20-100 Hz) share of the power | 74 % | 20 % or more | yes |
| station_4_0: the hook against the verse (level change / spectrum difference) | +0.7 dB / 1.8 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_4_0: DJ lines / titles / name and genre | 4 / 5 / Dusty Crates 91.7, Boom-bap hip-hop | at least 3 / at least 3 / both present | yes |
| station_4_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_4_1: true peak | -8.0 dBFS | under -1 dBFS | yes |
| station_4_1: RMS | -22.9 dBFS | -27 to -19 dBFS | yes |
| station_4_1: DC offset | 3.2e-6 | under 0.002 | yes |
| station_4_1: tempo from the onsets | 91.0 bpm | 91 within 3 % | yes |
| station_4_1: script time of one sequencer step (mean / worst) | 0.17 / 1.00 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_5_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_5_0: true peak | -9.8 dBFS | under -1 dBFS | yes |
| station_5_0: RMS | -23.2 dBFS | -27 to -19 dBFS | yes |
| station_5_0: DC offset | 3.0e-6 | under 0.002 | yes |
| station_5_0: tempo from the onsets | 139.8 bpm | 140 within 3 % | yes |
| station_5_0: script time of one sequencer step (mean / worst) | 0.13 / 2.30 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_5_0: snare/clap onsets on beat 3 (half time) against 2 and 4 | 1.46 times (over 26 bars) | 1.4 times or more | yes |
| station_5_0: kick onsets on beat 1 against the mean of the other beats | 3.59 times | 1.0 times or more | yes |
| station_5_0: sub bass (20-100 Hz) share of the power | 74 % | 35 % or more | yes |
| station_5_0: the hook against the verse (level change / spectrum difference) | +0.7 dB / 2.3 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_5_0: DJ lines / titles / name and genre | 4 / 5 / Night Shift 808, Trap | at least 3 / at least 3 / both present | yes |
| station_5_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_5_1: true peak | -10.4 dBFS | under -1 dBFS | yes |
| station_5_1: RMS | -22.5 dBFS | -27 to -19 dBFS | yes |
| station_5_1: DC offset | 1.2e-6 | under 0.002 | yes |
| station_5_1: tempo from the onsets | 139.8 bpm | 140 within 3 % | yes |
| station_5_1: script time of one sequencer step (mean / worst) | 0.13 / 0.70 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_6_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_6_0: true peak | -9.9 dBFS | under -1 dBFS | yes |
| station_6_0: RMS | -23.7 dBFS | -27 to -19 dBFS | yes |
| station_6_0: DC offset | 5.2e-7 | under 0.002 | yes |
| station_6_0: tempo from the onsets | 74.0 bpm | 74 within 3 % | yes |
| station_6_0: script time of one sequencer step (mean / worst) | 0.11 / 1.10 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_6_0: snare/clap onsets on beats 2 and 4 against 1 and 3 | 1.56 times (over 12 bars) | 1.4 times or more | yes |
| station_6_0: kick onsets on beat 1 against the mean of the other beats | 4.71 times | 1.0 times or more | yes |
| station_6_0: sub bass (20-100 Hz) share of the power | 72 % | 20 % or more | yes |
| station_6_0: the hook against the verse (level change / spectrum difference) | +0.5 dB / 2.5 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_6_0: DJ lines / titles / name and genre | 4 / 5 / Velvet Haze, Cloud rap and R&B | at least 3 / at least 3 / both present | yes |
| station_6_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_6_1: true peak | -10.0 dBFS | under -1 dBFS | yes |
| station_6_1: RMS | -23.6 dBFS | -27 to -19 dBFS | yes |
| station_6_1: DC offset | 3.3e-6 | under 0.002 | yes |
| station_6_1: tempo from the onsets | 74.0 bpm | 74 within 3 % | yes |
| station_6_1: script time of one sequencer step (mean / worst) | 0.16 / 1.30 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_7_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_7_0: true peak | -8.8 dBFS | under -1 dBFS | yes |
| station_7_0: RMS | -24.6 dBFS | -27 to -19 dBFS | yes |
| station_7_0: DC offset | 1.6e-7 | under 0.002 | yes |
| station_7_0: tempo from the onsets | 100.0 bpm | 100 within 3 % | yes |
| station_7_0: script time of one sequencer step (mean / worst) | 0.11 / 0.90 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_7_0: snare/clap onsets on beats 2 and 4 against 1 and 3 | 1.48 times (over 17 bars) | 1.4 times or more | yes |
| station_7_0: kick onsets on beat 1 against the mean of the other beats | 3.65 times | 1.0 times or more | yes |
| station_7_0: sub bass (20-100 Hz) share of the power | 65 % | 10 % or more | yes |
| station_7_0: the chorus against the verse (level change / spectrum difference) | +1.4 dB / 4.3 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_7_0: DJ lines / titles / name and genre | 4 / 5 / Cherry Pillow Radio, Bedroom pop | at least 3 / at least 3 / both present | yes |
| station_7_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_7_1: true peak | -8.8 dBFS | under -1 dBFS | yes |
| station_7_1: RMS | -24.4 dBFS | -27 to -19 dBFS | yes |
| station_7_1: DC offset | 5.9e-8 | under 0.002 | yes |
| station_7_1: tempo from the onsets | 100.0 bpm | 100 within 3 % | yes |
| station_7_1: script time of one sequencer step (mean / worst) | 0.11 / 0.90 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_8_0: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_8_0: true peak | -9.4 dBFS | under -1 dBFS | yes |
| station_8_0: RMS | -24.1 dBFS | -27 to -19 dBFS | yes |
| station_8_0: DC offset | 8.5e-7 | under 0.002 | yes |
| station_8_0: tempo from the onsets | 110.0 bpm | 110 within 3 % | yes |
| station_8_0: script time of one sequencer step (mean / worst) | 0.20 / 1.00 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| station_8_0: snare/clap onsets on beats 2 and 4 against 1 and 3 | 3.38 times (over 16 bars) | 1.4 times or more | yes |
| station_8_0: kick onsets on beat 1 against the mean of the other beats | 1.83 times | 1.0 times or more | yes |
| station_8_0: sub bass (20-100 Hz) share of the power | 66 % | 15 % or more | yes |
| station_8_0: the chorus against the verse (level change / spectrum difference) | +2.0 dB / 2.4 dB | level 0.5 dB or more apart, or spectra 1.5 dB or more apart | yes |
| station_8_0: DJ lines / titles / name and genre | 4 / 5 / Laser Lagoon FM, Synth-pop | at least 3 / at least 3 / both present | yes |
| station_8_1: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| station_8_1: true peak | -9.7 dBFS | under -1 dBFS | yes |
| station_8_1: RMS | -24.3 dBFS | -27 to -19 dBFS | yes |
| station_8_1: DC offset | 2.9e-8 | under 0.002 | yes |
| station_8_1: tempo from the onsets | 110.0 bpm | 110 within 3 % | yes |
| station_8_1: script time of one sequencer step (mean / worst) | 0.14 / 0.80 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| theme_menu: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| theme_menu: true peak | -7.3 dBFS | under -1 dBFS | yes |
| theme_menu: RMS | -23.5 dBFS | -27 to -19 dBFS | yes |
| theme_menu: DC offset | 9.8e-7 | under 0.002 | yes |
| theme_menu: tempo from the onsets | 82.0 bpm | 82 within 3 % | yes |
| theme_menu: script time of one sequencer step (mean / worst) | NaN / 0.00 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| theme_play: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| theme_play: true peak | -5.7 dBFS | under -1 dBFS | yes |
| theme_play: RMS | -19.3 dBFS | -27 to -19 dBFS | yes |
| theme_play: DC offset | 3.8e-6 | under 0.002 | yes |
| theme_play: tempo from the onsets | 139.8 bpm | 140 within 3 % | yes |
| theme_play: script time of one sequencer step (mean / worst) | NaN / 0.00 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| theme_play_low: no NaN or Infinity, not silent | ok | finite, rms above -60 dBFS | yes |
| theme_play_low: true peak | -11.6 dBFS | under -1 dBFS | yes |
| theme_play_low: RMS | -23.4 dBFS | -27 to -19 dBFS | yes |
| theme_play_low: DC offset | 5.6e-7 | under 0.002 | yes |
| theme_play_low: script time of one sequencer step (mean / worst) | NaN / 0.00 ms | at most 1 % of the steps over 2 ms (first calls are compiled, garbage is collected), none over 8 ms | yes |
| Neon Daydream FM: song 1 against song 2 (spectrum / pitch classes / titles) | 0.9 dB / 0.250 / "Glitter Parking Lot" and "Confetti Elevator" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Dusty Crates 91.7: song 1 against song 2 (spectrum / pitch classes / titles) | 0.6 dB / 0.138 / "Cracked Coffee Cup" and "Corner Store Philosophy" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Night Shift 808: song 1 against song 2 (spectrum / pitch classes / titles) | 1.3 dB / 0.088 / "Parking Garage Palace" and "Neon Cheetah" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Velvet Haze: song 1 against song 2 (spectrum / pitch classes / titles) | 1.2 dB / 0.369 / "Moonroof Season" and "Soft Focus" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Cherry Pillow Radio: song 1 against song 2 (spectrum / pitch classes / titles) | 0.8 dB / 0.224 / "Sticker on the Window" and "Pillow Fort Weather" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| Laser Lagoon FM: song 1 against song 2 (spectrum / pitch classes / titles) | 0.9 dB / 0.217 / "Chrome Palm Trees" and "Midnight Arcade" | spectra 0.7 dB or more apart or pitch classes 0.03 apart, and titles differ | yes |
| all stations: RMS spread | -24.8 to -22.9 dBFS (mean -23.7) | within 2 dB of the mean | yes |
| brightness: dance-pop treble share against trap | 1.38 % against 0.44 % | pop brighter | yes |
| trap: sub bass share against every other station | 74 % against at most 74 % | the most of all | yes |
| menu theme: the first two bars against bars 12 to 20 (spectrum; drums and tune come in) | 5.4 dB, level -25.7 then -23.4 dBFS | spectra 1.5 dB or more apart | yes |
| menu theme: brightness (treble share) below dance-pop | 0.08 % | under pop | yes |
| play theme: full against 0.45 intensity (the layers come in) | +4.0 dB | 2 dB or more louder at full | yes |
| play theme: sub bass share (808) | 67 % | 15 % or more | yes |
