# Round 29 batch, half 1: Sketchfab car models

Branch `sbs-r29-cars-half1`. Pictures: `docs/reports/REPORT-sbs-r29-cars-half1-sheet.jpg` (all 48 installed cars, front and
rear three-quarters; paint shown blue, head lamps yellow, tail lamps red), `-panels.jpg` and `-open.jpg` (panel cut, first 11 cars).

## 1.0 Summary

| # | Item | Result |
|---|---|---|
| 1.1 | Vehicles in half 1 | 71 (`saloon` .. `mclaren`) |
| 1.2 | Installed | **49**: 4 accepted as converted automatically after a look at the picture (`model3`, `z370`, `cobra`, `crownvic`), 45 with hand-written rules in `web/tools/carglb_cars.mjs` |
| 1.3 | Not installed | **22**: every candidate tried was the wrong car or body, lying on its tail, a game rip without usable parts, or out of proportion (see 2.0). `golf1` (CC0) is installed now that `carglb.test` accepts CC0 credits |
| 1.4 | Downloads | 112 in all (19 before the old key failed, 93 with the new key at about one per 90 s; no 429, no 401) |
| 1.5 | Size added | Full copies 63.1 MB (26.0 MB gzip), Light copies 24.0 MB (9.4 MB gzip); 87.1 MB of `.glb` |
| 1.6 | Licences | All installed models CC BY 4.0, `golf1` CC0 1.0, checked through the API; one `credits/<id>.json` per car; `CREDITS.md` rebuilt (54 models with the pilot five) |
| 1.7 | Panels | All installed cars made with the fixed panel cut (ed18cf0) and the triangle cap (3fea0aa) |
| 1.8 | Test | `carglb.test.mjs`: passed, 108 files, exit code 0 (now accepts CC0 credits) |

## 2.0 Vehicles

| # | Car id | Model title | Author | Licence | Result | Notes |
|---|---|---|---|---|---|---|
| 2.1 | `saloon` | Toyota Camry 2018 | DR1KING100K | CC BY 4.0 | installed (hand rules) | Camry 2018; tyres/trim colours, lamp covers dropped |
| 2.2 | `hatch` | 2021 Volkswagen Golf GTI | IlkoBag | CC BY 4.0 | installed (hand rules) | 3rd candidate (1st: Golf VII Variant, an estate; 2nd: game-ripped atlas, no separate wheels/lamps); Mk8 GTI where the game says Golf 2020 |
| 2.3 | `suv` | 2019 Jeep Grand Cherokee TrackHawk | supercarmodels | CC BY 4.0 | installed (hand rules) | auto marked the red paint at the back as tail lamps; fixed |
| 2.4 | `pickup` | 2018 Ford F-150 Lariat Super Crew | David_Holiday | CC BY 4.0 | installed (hand rules) | narrowed 5 % (towing mirrors over 1.2 x body); tail lenses dark behind covers |
| 2.5 | `van` |  |  |  | cand1 rejected; cand2 rejected; not installed | 2020 Transit (tonielpro520): low roof, 11 % lower than the catalogue's van; "Ford Transit 2020 Bus" (zapkolenko07): parts from other cars mixed in, stray pieces (bounds 4.2 m tall) |
| 2.6 | `super` | 2011 Lamborghini Aventador LB★WORKS Limited | ddiaz-design | CC BY 4.0 | installed (hand rules) | LB-Works widebody kit of the Aventador (rear wing, wide arches); textures see-through, kept |
| 2.7 | `police` |  |  |  | cand1 rejected; cand3 rejected; not installed | 2020 Explorer Police Interceptor (an SUV) where the game has the sedan Police Interceptor; 18 % too tall; Crown Victoria Police Interceptor (David_Holiday): scaled to the game's police car (the shorter Taurus-based Interceptor) its wheelbase is 4.4 % short and it is 8 % low; no light bar found (Needs Discussion) |
| 2.8 | `taxi` | Toyota Camry 2018 | DR1KING100K | CC BY 4.0 | installed (hand rules) | same Camry model and rules as saloon |
| 2.9 | `civic` | 2023 Honda civic type r | DRIVER-FIRE | CC BY 4.0 | installed | Civic Sedan Touring 2022 (niev): exported lying on its tail (long axis up); carglb_slim cannot turn it (cand1 is the older Type R, cand3 not downloaded); 2023 Type R (11th gen hatch) where the game has the 2022 sedan (Needs Discussion); file has no colours: set by rules |
| 2.10 | `corolla` | Toyota Corolla Hybrid 2023 | niev | CC BY 4.0 | installed (hand rules) | nose along x; tyres split from a shared black material |
| 2.11 | `accord` | 2021 Honda Accord Model | Bobby.2024 | CC BY 4.0 | installed | 2024 Accord by NazhDesign: untextured, two materials, unnamed parts (no way to tell paint/lamps/wheels); Accord 2.0T Sport 2020 (DR1KING100K): tyres 15.5 % over the real size (modelled large); colourless materials; 2021 Accord (10th gen) where the game has the 2023 car; tyres split from a shared rubber material |
| 2.12 | `elantra` | Hyundai Elantra N Line 2021 | niev | CC BY 4.0 | installed (hand rules) | file has only plain grey materials: colours set by rules |
| 2.13 | `malibu` | 2021 Chevrolet Malibu 2LZ Premier | twr422 | CC BY 4.0 | installed (hand rules) | nose -z; narrowed 3 % (painted mirror caps just over the width check) |
| 2.14 | `a4` |  |  |  | cand1 rejected; cand3 rejected; not installed | Audi A4 2017 (davidthe19th): exported lying on its tail (long axis up); carglb_slim cannot turn it; Audi A4 B9 (marcymac, BeamNG port): variant parts on top of each other, bounds 2.5 m tall, over the triangle budget |
| 2.15 | `a6` | Audi A6 2019 | niev | CC BY 4.0 | installed (hand rules) | file has only plain grey materials: colours set by rules |
| 2.16 | `bmw5` |  |  |  | cand1 rejected; cand2 rejected; not installed | 530i Touring (estate) where the game has the saloon; 9 % too low; 5-Series G30 LCI (Car2022): stray parts far from the car (4.6 m wide bounds), materials unnamed |
| 2.17 | `sclass` |  |  |  | cand1 rejected; cand3 rejected; not installed | 2022 Mercedes EQS 580: a different car from the S-Class; S 580 Maybach W223 (Car2022): the long Maybach; scaled to the S 580's length its wheelbase is 3.2 % long (over the 3 % check) |
| 2.18 | `lexusls` | Lexus LS 500 F Sport | zh.200.c | CC BY 4.0 | installed (hand rules) | file has no colours at all: colours set by rules; tyres cut from a shared material |
| 2.19 | `phantom` |  |  |  | cand1 rejected; cand3 rejected; not installed | Rolls-Royce Phantom VIII (szymonpasterczyk): exported lying on its tail; carglb_slim cannot turn it; Phantom (szymonpasterczyk, BeamNG port): variant parts on top of each other, wheels not found |
| 2.20 | `m3` | 2021 BMW M3 Competition (G80) | supercarmodels | CC BY 4.0 | installed (hand rules) | nose -z; auto had left the paint unmarked (one merged material); some interior trim takes the paint colour |
| 2.21 | `giulia` | 2016 Alfa Romeo Giulia Quadrifoglio | tangwang920 | CC BY 4.0 | installed (hand rules) | auto had missed the paint (game-ripped materials): rules by part names |
| 2.22 | `models` | 2023 Tesla Model S Plaid | twr422 | CC BY 4.0 | installed | materials unnamed (material_0..22) and without colours; wheels not found automatically; auto had taken the red paint at the back as tail lamps |
| 2.23 | `model3` | Tesla 2018 Model 3 | uchiha.321abc | CC BY 4.0 | installed (automatic) | checked in the picture: paint, lamps, wheels right |
| 2.24 | `charger` | 2012 Dodge Charger R/T Sedan 4D | tangwang920 | CC BY 4.0 | installed (hand rules) | 2012 Charger R/T where the game has a newer one (rough match); auto had taken the front paint as head lamps |
| 2.25 | `crownvic` | Ford Crown Victoria 2011 | DR1KING100K | CC BY 4.0 | installed | Crown Victoria 2005 (niev): exported lying on its tail; carglb_slim cannot turn it; checked in the picture |
| 2.26 | `prius` |  |  |  | cand1 rejected; cand2 rejected; not installed | 2026 Prius (tonielpro520): only one wheel in the file (front left); Prius 2020 (ItsDiyor): game-ripped atlas (5 materials), wheels baked into the body |
| 2.27 | `yaris` | Toyota GR Yaris (2020–2024) – Detailed 3D Model | DaringStoat5066 | CC BY 4.0 | installed | 2018 Yaris 1.5 VX (the saloon): 12 % lower than the game's Yaris hatch; wheels not found; the 3-door GR Yaris where the game has the 2018 Yaris hatch (Needs Discussion); game-ripped materials |
| 2.28 | `fiesta` |  |  |  | cand1 rejected; cand2 rejected; not installed | Fiesta 2018 (teenlin3): one material, 1.5 M triangles (a scan): no parts to tell apart, 13 % too tall; Fiesta Mk6 (szymonpasterczyk, BeamNG port): variant parts, wheels not found, bounds 2.1 m tall |
| 2.29 | `typer` | 2018 Honda Civic Type R | Bobby.2024 | CC BY 4.0 | installed | Civic Type R 2020 (DR1KING100K): 94 colourless materials, wheelbase 3.5 % short, no tail lamps found; 2017-18 Type R FK8 (Forza-style materials); auto had missed the paint |
| 2.30 | `mini` | 2022 Mini Cooper S | tonielpro520 | CC BY 4.0 | installed (hand rules) | file has no colours: set by rules; roof aerial dropped (it made the car 11 % too tall) |
| 2.31 | `fiat500` | Fiat 500 Abarth | attix84work | CC BY 4.0 | installed | Fiat 500 2010 (niev): exported lying on its tail; the Abarth; its rims came out of the slimming as plain dark discs (spokes lost) (Needs Discussion) |
| 2.32 | `smart` |  |  |  | cand1 rejected; cand2 rejected; not installed | Smart Fortwo Mk2 (szymonpasterczyk): parts scattered / out of place, sizes wrong; 2010 fortwo BRABUS (tonielpro520): game rip without colours, no tyres (wheel blur discs), parts of other cars mixed in |
| 2.33 | `beetle` | 1968-volkswagen-beetle | tangwang920 | CC BY 4.0 | installed | "The Beetle 1969 Edition" is the modern Beetle (2012-19) styled as a classic; 24 % wider than the 1967 car; game-ripped materials; paint and lamps by name |
| 2.34 | `golf1` | Volkswagen Golf Mk1 GTI 1.6 (1976) | Nozich | CC0 1.0 | cand2 installed (hand rules) | cand1 (Golf Mk2 BeamNG port) rejected; nose along x |
| 2.35 | `outback` | 2022 Subaru Outback | tonielpro520 | CC BY 4.0 | installed | Outback Mk5 (BeamNG port): variant parts on top of each other, wheels not found; auto had missed the paint (green model colour kept) |
| 2.36 | `supra` | 2020 Toyota GR Supra | tangwang920 | CC BY 4.0 | installed | "Supra GR 2019 drag": drag-race build, rear wheels moved; wheelbase 8 % short; carries a widebody kit (wing, wide arches, splitter) (Needs Discussion) |
| 2.37 | `z370` | 2012 Nissan 370Z (Z34) | tangwang920 | CC BY 4.0 | installed (automatic) | checked in the picture |
| 2.38 | `gr86` | 2022 Toyota GR86 | homicivan53 | CC BY 4.0 | installed (hand rules) | auto had taken the red paint at the back as tail lamps |
| 2.39 | `gtr` | Nissan Gtr 2014 | TegnoGenial | CC BY 4.0 | installed (hand rules) | tyres and wheels named oddly in the file; set by rules |
| 2.40 | `skyline` | 1999 - Nissan Skyline GT-R BNR34 NISMO GT500 | free-vehicle-archive | CC BY 4.0 | installed (hand rules) | the NISMO GT500 race car (big wing, wide arches, race cabin) where the game has the street GT-R (Needs Discussion) |
| 2.41 | `wrx` | 2018 Subaru WRX STI | tangwang920 | CC BY 4.0 | installed | WRX STI VA (szymonpasterczyk, BeamNG port): variant parts on top of each other, wheels missing, 5 m tall bounds; game-ripped materials; paint and lamps by name |
| 2.42 | `evo` |  |  |  | cand1 rejected; not installed | Lancer Evo X (supercarmodels): low-detail game rip, materials named by atlas, no head lamps to be found |
| 2.43 | `rx7` | 1993 Mazda RX-7 | homicivan53 | CC BY 4.0 | installed (hand rules) | game-ripped materials: lamps and paint by part names |
| 2.44 | `ae86` | 1985-toyota-sprinter-trueno-ae86 | tangwang920 | CC BY 4.0 | installed (hand rules) | auto had the nose backwards and missed the paint |
| 2.45 | `s2000` | 1999 Honda S2000 AP1 | mc010699 | CC BY 4.0 | installed (automatic, then hand rules) | auto had taken the red paint at the back as tail lamps; roof up (soft top) |
| 2.46 | `mx5` | 2014 Mazda MX-5 (ND) | Res1n | CC BY 4.0 | installed | 2016 MX-5 (adrianaflak09): 12-14 % taller than the real car once scaled to its length (parts above the roof line could not be told apart); nose along x; roof up |
| 2.47 | `p911` | 2015 porsche 911 carrera s rigged  mid-poly | ShaheerHashmi | CC BY 4.0 | installed (hand rules) | 991 Carrera S; auto had taken a cabin rubber part as tyres |
| 2.48 | `cayman` | 2017 Porsche 718 Cayman (982) | tangwang920 | CC BY 4.0 | installed (hand rules) | auto had taken the whole front as head lamps; lamps placed by rules |
| 2.49 | `amggt` | 2016 Mercedes-Benz AMG GT | KINGSLEY_king | CC BY 4.0 | installed (hand rules) | no named head lamps: set by rules; red wheels and wing as modelled |
| 2.50 | `contgt` | 2022 Bentley Continental GT Speed | tangwang920 | CC BY 4.0 | installed | Continental GT Mk2 (szymonpasterczyk, BeamNG port): no paint material, 20 % too tall, parts on top of each other; 2022 Continental GT Speed (Forza-style materials) |
| 2.51 | `viper` | 2014 Dodge SRT Viper GTS | tangwang920 | CC BY 4.0 | installed (hand rules) | auto had taken the red paint at the back as tail lamps |
| 2.52 | `elise` |  |  |  | cand1 rejected; cand2 rejected; not installed | Lotus Elise 2008 (J6unh): stray parts far from the car (bounds 4.2 m wide); wheels not found; "3d Lotus Elise" (DestinyGamer): one material, no parts to tell apart, 3.1 m wide bounds |
| 2.53 | `etype` |  |  |  | cand1 rejected; not installed | 1961 E-Type (jbaker661): the open roadster, 9 % lower than the game's coupe; wheels not found |
| 2.54 | `db5` | 1964 Aston Martin DB5 Vantage | tangwang920 | CC BY 4.0 | installed (hand rules) | auto had missed the paint (dark green model colour kept) |
| 2.55 | `sl300` |  |  |  | cand1 rejected; cand3 rejected; not installed | 300 SL "Restomod" (niev): a modern lowered rebuild, 9.5 % lower than the 1955 car; no lamps; 300 SL (Car2022): tyres 20 % over the real size; parts named in Czech without lamps |
| 2.56 | `mustang65` | 1967 Ford Mustang Fastback - 4096px² | mark-peters | CC BY 4.0 | installed | 1967 Mustang Fastback (gopikrishnanp3007): 12 % taller than the real car once scaled to its length; one textured material: keeps its own black paint (traffic and the player's colour do not apply) (Needs Discussion); lamps placed by hand |
| 2.57 | `camaro69` |  |  |  | cand1 rejected; cand3 rejected; not installed | 1970 Camaro "Pro Touring" (everhard): a modern restomod on big wheels (tyre radius 22 % over); no tyre or lamp parts named; 1968 Camaro GameReady (kanesk06): wheelbase 4.7 % long for its length (proportions off) |
| 2.58 | `charger69` |  |  |  | cand1 rejected; not installed | 1970 "Baja" Charger (David_Holiday): an off-road build, one material (an STL), 31 % too tall |
| 2.59 | `gto` |  |  |  | cand1 rejected; cand2 rejected; not installed | Pontiac GTO 1967 (niev): exported lying on its tail; 1969 GTO (JVictoire): exported lying flat (0.1 m tall); carglb_slim cannot turn it |
| 2.60 | `impala67` |  |  |  | cand1 rejected; cand2 rejected; not installed | Impala Sport Sedan 1967 (YuiAline): Blender primitive names only (Cube, Torus...), tyres 22 % too big, no head lamps found; Impala 1967 (JeanWallace10): 70 unnamed materials, wheelbase 4.3 % short, tyres 39 % too big |
| 2.61 | `belair` |  |  |  | cand1 rejected; cand2 rejected; not installed | Bel Air Nomad 1957 (a station wagon) in one material; the game has the Bel Air hardtop; Bel Air 1957 "Paisley candy apple" (miguelangelo2k): 18 % too tall and tyres 39 % too big for the car's length; materials unnamed (wire_...) |
| 2.62 | `eldorado` |  |  |  | cand1 rejected; not installed | 1953 Eldorado where the game has the 1959 car; every material marked see-through |
| 2.63 | `corvette63` |  |  |  | cand1 rejected; not installed | "Corvette 427 carmageddon tuning": a modified game car without colours; the only candidate |
| 2.64 | `cobra` | 1966 shelby ac cobra 427 | amogusstrikesback2 | CC BY 4.0 | installed (automatic) | checked in the picture |
| 2.65 | `transam` |  |  |  | cand1 rejected; not installed | Trans Am 1970 "Tuning Edition" (niev): modified car, materials only numbered and colourless, wheels not found |
| 2.66 | `huracan` | Lamborghini Huracan LP-6104 2014 | MdMahib | CC BY 4.0 | installed (hand rules) | game-ripped materials; head lamps placed by rules |
| 2.67 | `countach` | Lamborghini Countach LP400 | chrisaelus | CC BY 4.0 | installed (hand rules) | auto had taken the rims as tyres (wheelbase 7 % long); headlamps modelled popped up |
| 2.68 | `diablo` |  |  |  | cand1 rejected; cand3 rejected; not installed | Diablo VT 1993 (niev): exported lying on its tail; Diablo SV 1998 (Samantha_Smith): 64 % too wide for its length and lamps on one side only (mirrored parts not in the file) |
| 2.69 | `f40` | 1987 Ferrari F40 | ddiaz-design | CC BY 4.0 | installed (hand rules) | auto had missed the paint (red model colour kept) and taken the front as head lamps |
| 2.70 | `f488` | 2016 Ferrari 488 GTB | tangwang920 | CC BY 4.0 | installed (hand rules) | no named head lamps; wheels limited to the corners |
| 2.71 | `mclaren` | 2017 McLaren 720S | ddiaz-design | CC BY 4.0 | installed | 720S GT3X: the race car (wing, splitter, race cabin); wheelbase 4.6 % long; 2017 720S; auto had taken the paint at the back as tail lamps |

## 3.0 Open questions

| # | Item |
|---|---|
| 3.1 | Several files lie on their tail or flat (Civic sedan, A4, Phantom, Crown Victoria 2005, Fiat 500 2010, GTO 1967 and 1969, Diablo VT). `carglb_slim.mjs` turns a car about the vertical axis only; an `up` setting would let these be used **(Needs Discussion)** |
| 3.2 | Different version from the catalogue: `super` (LB-Works widebody), `skyline` (GT500 race car), `supra` (widebody kit), `civic` (Type R hatch for the sedan), `yaris` (GR Yaris for the hatch), `hatch` (Mk8 GTI), `accord` (2021 for 2023), `charger` (2012 for a newer car) **(Needs Discussion)** |
| 3.3 | `mustang65` keeps its own black paint (one textured material): traffic and the player's colour do not change it **(Needs Discussion)** |
| 3.4 | `fiat500`: its rims came out of the slimming as plain dark discs **(Needs Discussion)** |
| 3.5 | `police`: the only near match is a Crown Victoria Police Interceptor; scaled to the game's (Taurus-based) police car its wheelbase is 4.4 % short and it has no light bar found, so it is not used **(Needs Discussion)** |
| 3.6 | `golf1`: CC0 model installed after `carglb.test` was changed to accept CC0 credits |
| 3.7 | BeamNG ports (szymonpasterczyk) and game rips with unnamed or colourless materials were rejected rather than hand-sorted part by part |

## 4.0 Light pack size

The Light copies of all 54 model cars (the pilot five and this batch) come to 28,092,052 bytes against the 23,000,000-byte
cap: 5.09 MB over. Options (nothing dropped yet) **(Needs Discussion)**:

| # | Option | Saves | Light total | Notes |
|---|---|---|---|---|
| 4.1 | Drop the mid copy (`lod1`) from the Light files only | 5.39 MB | 22.70 MB | Light traffic would switch from the model to the generated far body sooner; needs the Light build to skip `lod1` |
| 4.2 | Leave 10 cars out of Light (or for `taxi`, load `saloon`'s identical file): `taxi`, `fiat500`, `mustang65`, `skyline`, `supra`, `yaris`, `typer`, `accord`, `charger`, `crownvic` | 5.23 MB | 22.86 MB | The cars with open questions in 3.2 to 3.4 first; they keep their generated bodies in Light |
| 4.3 | Lower the Light triangle cap from 9,750 to about 7,800 | about 5.5 MB (20 %) | about 22.5 MB | All cars stay; a little coarser in Light; one re-slim of every Light copy |
