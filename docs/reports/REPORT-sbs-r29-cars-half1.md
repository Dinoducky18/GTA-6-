# Round 29 batch, half 1: Sketchfab car models

Branch `sbs-r29-cars-half1` (from f497f97). Picture: `docs/reports/REPORT-sbs-r29-cars-half1-sheet.jpg`
(each installed car from the front and rear three-quarters; paint shown blue, head lamps yellow, tail lamps red).

## 1.0 Summary

| # | Item | Result |
|---|---|---|
| 1.1 | Vehicles in half 1 | 71 (`saloon` .. `mclaren`) |
| 1.2 | Installed | 11, all with hand-written rules in `web/tools/carglb_cars.mjs` (the three the automatic pass installed, `saloon`, `taxi` and `suv`, were redone: grey tyres, black headlamps, red paint taken as tail lamps) |
| 1.3 | First candidate rejected | 8 (wrong car or body style, or a file the tools cannot turn; see 2.0) |
| 1.4 | Not done | 52 plus the 8 above: **Sketchfab downloads stopped working** after the first 19 downloads (HTTP 429, then 401; the proxy answers `upstream auth failed` for api.sketchfab.com). The stored token needs renewing **(Needs Discussion)** |
| 1.5 | Size added | 20.1 MB of `.glb` (full and light copies of 11 cars) |
| 1.6 | Licences | All CC BY 4.0, checked through the API on 14 Dec 2026; one `credits/<id>.json` per car. `CREDITS.md` not rebuilt (done after merging) |
| 1.7 | Test | `carglb.test.mjs`: passed (32 files) |

## 2.0 Vehicles

| # | Car id | Model title | Author | Licence | Result | Notes |
|---|---|---|---|---|---|---|
| 2.1 | `saloon` | Toyota Camry 2018 | DR1KING100K | CC BY 4.0 | installed (hand rules) | Camry 2018; tyres/trim colours, lamp covers dropped |
| 2.2 | `hatch` | 2021 Volkswagen Golf GTI | IlkoBag | CC BY 4.0 | installed (hand rules) | 3rd candidate (1st: Golf VII Variant, an estate; 2nd: game-ripped atlas, no separate wheels/lamps); Mk8 GTI where the game says Golf 2020 |
| 2.3 | `suv` | 2019 Jeep Grand Cherokee TrackHawk | supercarmodels | CC BY 4.0 | installed (hand rules) | auto marked the red paint at the back as tail lamps; fixed |
| 2.4 | `pickup` | 2018 Ford F-150 Lariat Super Crew | David_Holiday | CC BY 4.0 | installed (hand rules) | narrowed 5 % (towing mirrors over 1.2 x body); tail lenses dark behind covers |
| 2.5 | `van` |  |  |  | cand1 rejected; not done (download blocked) | 2020 Transit (tonielpro520): low roof, 11 % lower than the catalogue's van |
| 2.6 | `super` | 2011 Lamborghini Aventador LB★WORKS Limited | ddiaz-design | CC BY 4.0 | installed (hand rules) | LB-Works widebody kit of the Aventador (rear wing, wide arches); textures see-through, kept |
| 2.7 | `police` |  |  |  | cand1 rejected; not done (download blocked) | 2020 Explorer Police Interceptor (an SUV) where the game has the sedan Police Interceptor; 18 % too tall |
| 2.8 | `taxi` | Toyota Camry 2018 | DR1KING100K | CC BY 4.0 | installed (hand rules) | same Camry model and rules as saloon |
| 2.9 | `civic` |  |  |  | cand2 rejected; not done (download blocked) | Civic Sedan Touring 2022 (niev): exported lying on its tail (long axis up); carglb_slim cannot turn it (cand1 is the older Type R, cand3 not downloaded) |
| 2.10 | `corolla` | Toyota Corolla Hybrid 2023 | niev | CC BY 4.0 | installed (hand rules) | nose along x; tyres split from a shared black material |
| 2.11 | `accord` |  |  |  | cand1 rejected; not done (download blocked) | 2024 Accord by NazhDesign: untextured, two materials, unnamed parts (no way to tell paint/lamps/wheels) |
| 2.12 | `elantra` | Hyundai Elantra N Line 2021 | niev | CC BY 4.0 | installed (hand rules) | file has only plain grey materials: colours set by rules |
| 2.13 | `malibu` | 2021 Chevrolet Malibu 2LZ Premier | twr422 | CC BY 4.0 | installed (hand rules) | nose -z; narrowed 3 % (painted mirror caps just over the width check) |
| 2.14 | `a4` |  |  |  | cand1 rejected; not done (download blocked) | Audi A4 2017 (davidthe19th): exported lying on its tail (long axis up); carglb_slim cannot turn it |
| 2.15 | `a6` |  |  |  | not done (download blocked) |  |
| 2.16 | `bmw5` |  |  |  | cand1 rejected; not done (download blocked) | 530i Touring (estate) where the game has the saloon; 9 % too low |
| 2.17 | `sclass` |  |  |  | cand1 rejected; not done (download blocked) | 2022 Mercedes EQS 580: a different car from the S-Class |
| 2.18 | `lexusls` | Lexus LS 500 F Sport | zh.200.c | CC BY 4.0 | installed (hand rules) | file has no colours at all: colours set by rules; tyres cut from a shared material |
| 2.19 | `phantom` |  |  |  | cand1 rejected; not done (download blocked) | Rolls-Royce Phantom VIII (szymonpasterczyk): exported lying on its tail; carglb_slim cannot turn it |
| 2.20 | `m3` | 2021 BMW M3 Competition (G80) | supercarmodels | CC BY 4.0 | installed (hand rules) | nose -z; auto had left the paint unmarked (one merged material); some interior trim takes the paint colour |
| 2.21 | `giulia` |  |  |  | not done (download blocked) |  |
| 2.22 | `models` |  |  |  | not done (download blocked) |  |
| 2.23 | `model3` |  |  |  | not done (download blocked) |  |
| 2.24 | `charger` |  |  |  | not done (download blocked) |  |
| 2.25 | `crownvic` |  |  |  | not done (download blocked) |  |
| 2.26 | `prius` |  |  |  | not done (download blocked) |  |
| 2.27 | `yaris` |  |  |  | not done (download blocked) |  |
| 2.28 | `fiesta` |  |  |  | not done (download blocked) |  |
| 2.29 | `typer` |  |  |  | not done (download blocked) |  |
| 2.30 | `mini` |  |  |  | not done (download blocked) |  |
| 2.31 | `fiat500` |  |  |  | not done (download blocked) |  |
| 2.32 | `smart` |  |  |  | not done (download blocked) |  |
| 2.33 | `beetle` |  |  |  | not done (download blocked) |  |
| 2.34 | `golf1` |  |  |  | not done (download blocked) |  |
| 2.35 | `outback` |  |  |  | not done (download blocked) |  |
| 2.36 | `supra` |  |  |  | not done (download blocked) |  |
| 2.37 | `z370` |  |  |  | not done (download blocked) |  |
| 2.38 | `gr86` |  |  |  | not done (download blocked) |  |
| 2.39 | `gtr` |  |  |  | not done (download blocked) |  |
| 2.40 | `skyline` |  |  |  | not done (download blocked) |  |
| 2.41 | `wrx` |  |  |  | not done (download blocked) |  |
| 2.42 | `evo` |  |  |  | not done (download blocked) |  |
| 2.43 | `rx7` |  |  |  | not done (download blocked) |  |
| 2.44 | `ae86` |  |  |  | not done (download blocked) |  |
| 2.45 | `s2000` |  |  |  | not done (download blocked) |  |
| 2.46 | `mx5` |  |  |  | not done (download blocked) |  |
| 2.47 | `p911` |  |  |  | not done (download blocked) |  |
| 2.48 | `cayman` |  |  |  | not done (download blocked) |  |
| 2.49 | `amggt` |  |  |  | not done (download blocked) |  |
| 2.50 | `contgt` |  |  |  | not done (download blocked) |  |
| 2.51 | `viper` |  |  |  | not done (download blocked) |  |
| 2.52 | `elise` |  |  |  | not done (download blocked) |  |
| 2.53 | `etype` |  |  |  | not done (download blocked) |  |
| 2.54 | `db5` |  |  |  | not done (download blocked) |  |
| 2.55 | `sl300` |  |  |  | not done (download blocked) |  |
| 2.56 | `mustang65` |  |  |  | not done (download blocked) |  |
| 2.57 | `camaro69` |  |  |  | not done (download blocked) |  |
| 2.58 | `charger69` |  |  |  | not done (download blocked) |  |
| 2.59 | `gto` |  |  |  | not done (download blocked) |  |
| 2.60 | `impala67` |  |  |  | not done (download blocked) |  |
| 2.61 | `belair` |  |  |  | not done (download blocked) |  |
| 2.62 | `eldorado` |  |  |  | not done (download blocked) |  |
| 2.63 | `corvette63` |  |  |  | not done (download blocked) |  |
| 2.64 | `cobra` |  |  |  | not done (download blocked) |  |
| 2.65 | `transam` |  |  |  | not done (download blocked) |  |
| 2.66 | `huracan` |  |  |  | not done (download blocked) |  |
| 2.67 | `countach` |  |  |  | not done (download blocked) |  |
| 2.68 | `diablo` |  |  |  | not done (download blocked) |  |
| 2.69 | `f40` |  |  |  | not done (download blocked) |  |
| 2.70 | `f488` |  |  |  | not done (download blocked) |  |
| 2.71 | `mclaren` |  |  |  | not done (download blocked) |  |

## 3.0 Open questions

| # | Item |
|---|---|
| 3.1 | Three downloaded files (Civic sedan 2022, Audi A4 2017, Rolls-Royce Phantom VIII) lie on their tails (exported with the long axis up). `carglb_slim.mjs` only turns a car about the vertical axis; a `up` setting would let these be used **(Needs Discussion)** |
| 3.2 | `super` is the LB-Works widebody Aventador (big wing, wide arches), not the standard car; `hatch` is the Mk8 Golf GTI (the game says Golf 2020) **(Needs Discussion)** |
| 3.3 | The light lenses of `pickup`, `m3` and `lexusls` look dark in daylight; the lamp codes are set and light at night |

## 4.0 Panels (after merging afdfcbf)

| # | Item | Result |
|---|---|---|
| 4.1 | Re-slimmed | 10 of the 11 cars, from the downloads already in the scratch folder (no new downloads): doors, bonnet, boot, bumpers (and mirrors on `hatch`) cut as separate parts. Picture: `docs/reports/REPORT-sbs-r29-cars-half1-panels.jpg` (each panel its own colour; front and rear panels share a colour) |
| 4.2 | Look | The cuts follow the generated car's panel boxes, so their edges are ragged (saw-tooth) on every car; the doors, bonnet and boot are whole |
| 4.3 | `pickup` kept without panels | Cut into panels, the F-150 came apart (holes in the doors and front wings; `minPiece: 0` did not help). It keeps its file from before the merge (one piece, no opening panels) **(Needs Discussion)** |
| 4.4 | Test | `carglb.test.mjs`: passed (32 files) |
