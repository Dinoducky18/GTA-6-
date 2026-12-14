# Round 29 batch, half 2: Sketchfab car bodies

Branch `sbs-r29-cars-half2` (from f497f97). Pipeline: `web/tools/sketchfab_pipeline.mjs --half 2` (70 vehicles, mclarenf1 .. sentra),
hand rules in `web/tools/carglb_cars.mjs`. Contact sheet: `docs/reports/REPORT-sbs-r29-cars-half2-contact.jpg` (front and rear three-quarter, test paint blue).

## 1.0 Summary

| # | Item | Result |
|---|---|---|
| 1.1 | Installed | **22** (1 by the automatic pass, 21 with hand-written rules) |
| 1.2 | Rejected | **25** (wrong model, wrong proportions beyond the gate, or files that cannot be split into parts) |
| 1.3 | Not attempted | **23**: from `m2` on, every download returned HTTP 401 ("credentials not provided"): the Sketchfab token stopped being added by the proxy part-way through **(Needs Discussion)** |
| 1.4 | Size added | 36.6 MB of `.glb` (full + light copies), 22 credit files |
| 1.5 | Test | `web/test/carglb.test.mjs` passed (54 files) |
| 1.6 | Licences | all CC BY 4.0, checked through the API on 2026-12-14; `CREDITS.md` not touched (to be remade after merging, `--credits`) |
| 1.7 | Visual check | every installed car drawn by a small software renderer from the files (no GPU); paint, lamps, wheels, orientation looked at by eye |

## 2.0 Vehicles

| Car id | Model title | Author | Licence | Result | Notes |
|---|---|---|---|---|---|
| altima | Nissan Altima 2019 | niev | CC BY 4.0 | installed (hand rules) || 1.26 / 0.49 MB. the lamps sit behind see-through covers, which are dropped; its pictures carry no colour here, so the colours are given |
| bronco | 2022 Ford Bronco | tonielpro520 | CC BY 4.0 | installed (hand rules) || 1.46 / 0.52 MB. Portuguese material names; the spare wheel on the tailgate stays on the body |
| crv | 2022 Honda CR-V | tonielpro520 | CC BY 4.0 | installed (hand rules) || 1.25 / 0.48 MB. the automatic pass took a wheel's colour for the paint |
| defender | 2021 Land Rover Defender 110 | David_Holiday | CC BY 4.0 | installed (hand rules) || 1.04 / 0.35 MB. white contrast roof kept; the spare wheel on the tailgate stays on the body |
| escalade | 2021 Cadillac Escalade | David_Holiday | CC BY 4.0 | installed (hand rules) || 1.14 / 0.41 MB. the window rubbers are not tyres; the spare wheel under the floor stays on the body |
| explorer | 2020 Ford Explorer XLT | blarg1 | CC BY 4.0 | installed (hand rules) || 1.37 / 0.49 MB. the paint is the Base_ panels; the lamps are their see-through lenses |
| gclass | 2013_mercedes-benz_g-class_g_550 | tangwang920 | CC BY 4.0 | installed (hand rules) || 1.08 / 0.44 MB. the tail lamps' red is a see-through cover over a white lamp |
| hilux | Toyota Hilux SRX 2019 | David_Holiday | CC BY 4.0 | installed (hand rules) || 1.01 / 0.37 MB. materials without names: found by place and colour |
| huayra | 2014-pagani-huayra | LoyalGuan3659 | CC BY 4.0 | installed (hand rules) || 1.36 / 0.53 MB. the lamps are one textured material front and back: split by place |
| jimny | 2018 Suzuki Jimny 4All | tonielpro520 | CC BY 4.0 | installed (hand rules) || 1.30 / 0.45 MB. older-generation body (sold in Brazil as "4All" in 2018); catalogue is the 2019 model (Needs Discussion); the 4All kit's roof load is dropped; the spare wheel on the back door stays on the body |
| mclarenf1 | 1993 McLaren F1 | ddiaz-design | CC BY 4.0 | installed (hand rules) || 1.39 / 0.51 MB. the seals' rubber is not a tyre; one lamp material front and back, split by place |
| modely | Tesla Model Y 2021 | 763468712 | CC BY 4.0 | installed (hand rules) || 1.21 / 0.47 MB. second candidate (first: lamps not found); red rear panels had been read as tail lamps; a red car: the automatic pass took the red rear panels for tail lamps |
| niva | Lada Niva | niev | CC BY 4.0 | installed (hand rules) || 1.13 / 0.45 MB. the window rubbers are not tyres; the lamps are their lenses |
| nsx | 2020 Acura NSX | homicivan53 | CC BY 4.0 | installed (hand rules) || 1.36 / 0.49 MB. one lamp material front and back: split by place |
| p918 | Porsche 918 Spyder 2015 / www.vecarz.com | heynic | CC BY 4.0 | installed (hand rules) || 1.28 / 0.49 MB. the cabin's rubber is not a tyre; the lamps sit behind patterned lenses |
| pacifica | 2021 Chrysler Pacifica Limited AWD [FREE] | SanjithKid45 | CC BY 4.0 | installed (hand rules) || 1.05 / 0.40 MB. the automatic pass took the chrome for the paint |
| policetahoe | 2021 Chevrolet Tahoe RST-Police | David_Holiday | CC BY 4.0 | installed (hand rules) || 1.18 / 0.41 MB. keeps its own black (no paint mask), hidden red/blue lamps in grille and windows; the hidden police lamps in the grille and windows: red on the left, blue on the right |
| r8 | 2020 Audi R8 V10 Coupe | tonielpro520 | CC BY 4.0 | installed (hand rules) || 1.25 / 0.44 MB. second candidate (first was a two-material photo scan); the first candidate, a photo scan in two pictures, could not be split into parts: the second one is used |
| rangerover | Land Rover Range Rover Sport - 2023 | unntech | CC BY 4.0 | installed (hand rules) || 1.02 / 0.38 MB. the automatic pass missed the paint and the lamps |
| series3 | Land Rover Series III | m8mazay | CC BY 4.0 | rejected | the long-wheelbase 109" five-door, squeezed to the 88" car's 3.62 m (hence 19 % too narrow); widened it fails the wheelbase (2.30 m, the 88" 2.23 m). Rejected after the re-slim |
| rav4 | 2021+Toyota+RAV4+Adventure | luisandradeandrade762 | CC BY 4.0 | installed || 1.13 / 0.44 MB. automatic pass; two-tone roof is the model's |
| silverado | 2019 Chevrolet Silverado Trail Boss Z71 | ddiaz-design | CC BY 4.0 | installed (hand rules) || 1.35 / 0.52 MB. the cabin's rubber is not a tyre; a little narrowed to keep the mirrors within the real width |
| tahoe | 2021 Unmarked Chevrolet Tahoe Z71 Premier Unit | 3001105 | CC BY 4.0 | installed (hand rules) || 1.06 / 0.40 MB. the automatic pass turned it back to front; the lens covers are dropped |
| tacoma | c0 2019 Toyota Tacoma (David_Holiday) | | CC BY 4.0 | rejected | rejected: wheelbase 3.2 % longer than the real car's (gate 3 %) |
| fj | c0 2008 Toyota FJ Cruiser Photoscan (Gizmitt) | | CC BY 4.0 | rejected | rejected: a photo scan in one material (no wheels, lamps or paint to separate) |
| landcruiser | c0 Toyota Land Cruiser 2016 76 (DR1KING100K) | | CC BY 4.0 | rejected | rejected: wrong model (a 70-series, the catalogue's is the 200-series) |
| fordgt | c0 2017 Ford Mustang GT; c1 Ford GT 66 Heritage (sohyalebret) | | CC BY 4.0 | rejected | rejected: c0 is a Mustang (wrong model); c1 is modelled with its doors open (1.69 m tall, 2.6 m wide) |
| chiron | c0/c1 Bugatti Chiron 2017 (bongadel25 / alt) | | CC BY 4.0 | rejected | rejected: wheelbase 5.5 % shorter than the real car's, 20 % too wide |
| wrangler | c0 Jeep Wrangler Rubicon MK3 (szymonpasterczyk) | | CC BY 4.0 | rejected | rejected: a game-style model in a few atlas materials, the wheels not separate |
| ranger | c0 2019 Ford Ranger (niev) | | CC BY 4.0 | rejected | rejected: the file holds a small Ford Raptor and stray Honda Civic tyres, not a usable Ranger |
| ram | c0 MY 2022 RAM 1500 TRX (3001105) | | CC BY 4.0 | rejected | rejected: the wide TRX (2.59 m over the mirrors, tyres 0.50 m, wheelbase 4 % long); the catalogue's is the standard 1500 |
| cybertruck | c0 Tesla Cybertruck 2025 (niev) | | CC BY 4.0 | rejected | rejected: parts out of place in the file (the steel body 3.5 m wide), no colours in its pictures |
| xc90 | c0 Volvo XC90 MK2 2014 (szymonpasterczyk); c1 Volvo XC90 (niev) | | CC BY 4.0 | rejected | rejected: c0 parts out of place (brakes at roof height, no tyres found); c1 wheelbase 24 % short |
| c10 | c0 Chevrolet C10 Stepside 1966 (Raphael.Baget) | | CC BY 4.0 | rejected | rejected: a diorama (cacti, wires, a 5 m base) around the truck |
| sprinter | c0 Mercedes-Benz Sprinter MK2 W906 2006-2018 (szymonpasterczyk) | | CC BY 4.0 | rejected | rejected: the older generation with the low roof (2.21 m tall, the catalogue's 2.62 m) |
| ambovan | c0 Mercedes-Benz Sprinter (savelliy07) | | CC BY 4.0 | rejected | rejected: a plain van, not an ambulance, and its materials carry no colours |
| t6 | c0 Volkswagen Transporter MK5 T5 (szymonpasterczyk) | | CC BY 4.0 | rejected | rejected: the older T5, and the file stands on its end (z up), which the tool cannot turn |
| swat | c0 Lenco BearCat G3 3d Printable (Stas_SayHallo) | | CC BY 4.0 | rejected | rejected: a model for 3D printing in one material (no colours, glass, lamps or separate wheels) |
| mf135 | c0 Massey Ferguson 135 (christophemerkle1) | | CC BY 4.0 | rejected | rejected: one material (no lamps or separate wheels), and lying on its side for the tool |
| coaster | c0 toyota coaster 2017 (Emmetv96) | | CC BY 4.0 | rejected | rejected: low detail in two materials (no lamps or separate wheels) |
| semi | c0 Kenworth_w900 / Archadess (Archadess) | | CC BY 4.0 | rejected | rejected: 3.44 m tall with its stacks (catalogue 3.0 m, gate 8 %), low detail with no lamps |
| cascadia | c0 FREIGHTLINER CASCADIA 2020 (liebherr996litronic) | | CC BY 4.0 | rejected | rejected: a low-roof cab 3.04 m tall (catalogue 3.9 m), no tyres found |
| volvofh | c0 Volvo FH - USA 3D Truck Simulator 2016 (vj32621) | | CC BY 4.0 | rejected | rejected: 4.26 m tall and 3.11 m wide (extra parts around the cab), no lamps |
| pete379 | c0 PB 379 (dugito03) | | CC BY 4.0 | rejected | rejected: wheelbase 4 % short and 2.84 m wide, no head lamps |
| fit | c0 Honda New Fit 1_5 2018 (zapkolenko07) | | CC BY 4.0 | rejected | rejected: wheels modelled too close together (wheelbase 2.26 m, the real car's 2.53 m) |
| odyssey | c0 Honda Odyssey 2011 (niev) | | CC BY 4.0 | rejected | rejected: the file holds several pieces spread over 12 m (an exploded layout), and is the 2011 car |
| limo | c0 Lincoln Town Car Limousine (niev) | | CC BY 4.0 | rejected | rejected: CAD wire colours only (no materials), and 1.19 m tall (the real car 1.5 m) |
| m2 | (first candidate) | | | not attempted | download refused (HTTP 401) |
| f812 | (first candidate) | | | not attempted | download refused (HTTP 401) |
| chevelle | (first candidate) | | | not attempted | download refused (HTTP 401) |
| taxicv | (first candidate) | | | not attempted | download refused (HTTP 401) |
| highlander | (first candidate) | | | not attempted | download refused (HTTP 401) |
| pilot | (first candidate) | | | not attempted | download refused (HTTP 401) |
| traverse | (first candidate) | | | not attempted | download refused (HTTP 401) |
| telluride | (first candidate) | | | not attempted | download refused (HTTP 401) |
| yukon | (first candidate) | | | not attempted | download refused (HTTP 401) |
| wagoneer | (first candidate) | | | not attempted | download refused (HTTP 401) |
| santafe | (first candidate) | | | not attempted | download refused (HTTP 401) |
| cherokee | (first candidate) | | | not attempted | download refused (HTTP 401) |
| forester | (first candidate) | | | not attempted | download refused (HTTP 401) |
| tucson | (first candidate) | | | not attempted | download refused (HTTP 401) |
| sportage | (first candidate) | | | not attempted | download refused (HTTP 401) |
| rogue | (first candidate) | | | not attempted | download refused (HTTP 401) |
| equinox | (first candidate) | | | not attempted | download refused (HTTP 401) |
| escape | (first candidate) | | | not attempted | download refused (HTTP 401) |
| cx5 | (first candidate) | | | not attempted | download refused (HTTP 401) |
| tundra | (first candidate) | | | not attempted | download refused (HTTP 401) |
| sierra | (first candidate) | | | not attempted | download refused (HTTP 401) |
| maverick | (first candidate) | | | not attempted | download refused (HTTP 401) |
| sentra | (first candidate) | | | not attempted | download refused (HTTP 401) |

## 3.0 Re-slim with panels (after merging sbs-r29-sketchcars afdfcbf)

| # | Item | Detail |
|---|---|---|
| 3.0.1 | Panels cut at slimming time | 14 cars: altima, bronco, crv, explorer, gclass, huayra, jimny, mclarenf1, modely, niva, nsx, p918, r8, silverado (doors, bonnet, boot, bumpers, some mirrors as `part_*` nodes; checked in the pictures, no holes) |
| 3.0.2 | Panels left to the game (no `part_*` in the file) | 8 cars: defender, escalade, hilux, pacifica, policetahoe, rangerover, rav4, tahoe. Cut at slimming time, their door skins came out with large holes (the sky showing through the doors in every view). It is not the fallback simplifier or the small-piece filter (both tried); it looks like the cut splits these models' paint shells, which then simplify badly **(Needs Discussion)**. They were slimmed without the cut (the same rules), so the game cuts their panels by the boxes when it loads them (carglb.js) |
| 3.0.3 | Re-slimmed from | the downloads already in the scratch folder; no API calls (the licence check was done on 2026-12-14 before the token stopped) |

## 4.0 Notes

| # | Item | Detail |
|---|---|---|
| 4.1 | Automatic pass | 6 of the 47 downloaded models passed the gate as they were (RAV4, CR-V, Range Rover Sport, Series III, Pacifica, and the second Model Y candidate); 4 of those still had the paint or lamps wrong in the pictures and were redone by hand. The common faults: window rubbers or a spare wheel taken for tyres, the paint picked from chrome or a wheel, the lamps not found, and a red body taken for tail lamps. |
| 4.2 | Hand rules | Written from `carglb_slim.mjs --inspect`; a rule's `where` is in metres only after the car is scaled, so dropping stray objects is done by material name, not by place. |
| 4.3 | Spare wheels | Bronco, Defender, Jimny (tailgate), Escalade (under the floor) keep their spare on the body (`keepWheel: false`). |
| 4.4 | Open items | Jimny is the older body **(Needs Discussion)**. Range Rover plates fixed (plain plate colour). |
| 4.5 | Remaining | the 23 vehicles above, and second candidates for the rejected ones (e.g. `landcruiser`, `fj`, `wrangler` have other candidates), once downloads work again |
