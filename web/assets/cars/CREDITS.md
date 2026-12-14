# Car models: credits

The car bodies in this folder (and the lighter copies in `light/`, for the Light edition) are made from
3D models that their authors share on Sketchfab under the **Creative Commons Attribution 4.0** licence
(CC BY 4.0, https://creativecommons.org/licenses/by/4.0/) or CC0. CC BY lets anyone use and change them,
also in a commercial work, as long as the author is credited, a link is given and the changes are said.

| Car in the game (id) | Model | Author | Link | Licence |
|---|---|---|---|---|
| Dodge Challenger R/T 2019 (`challenger`) | ( FREE ) Dodge Challenger SRT | Lambo_SC04 | https://sketchfab.com/3d-models/free-dodge-challenger-srt-38a1fd572beb433fa2d26d8c1070c8fa | CC BY 4.0 |
| Chevrolet Corvette Stingray 2020 (`corvette`) | 2020 Chevrolet Corvette C8 Stingray | ddiaz-design | https://sketchfab.com/3d-models/2020-chevrolet-corvette-c8-stingray-f59b9f961c9b48c9b0f8cb59c6a345aa | CC BY 4.0 |
| Chevrolet Camaro SS 2019 (`muscle`) | 2019 Chevrolet Camaro ZL1 | ddiaz-design | https://sketchfab.com/3d-models/2019-chevrolet-camaro-zl1-9b5681a56be3415282ac985153f04ad8 | CC BY 4.0 |
| Ford Mustang GT 2018 (`mustang`) | Mustang_GT 2018 | Jesterz86 | https://sketchfab.com/3d-models/mustang-gt-2018-dd4365565b6b4e0ea6c06a1ca4113e3e | CC BY 4.0 |
| Dodge Charger Pursuit 2019 (`policecharger`) | Dodge Charger Police Interceptor | David_Holiday | https://sketchfab.com/3d-models/dodge-charger-police-interceptor-97566fccb6734c27a9cb8b655314d470 | CC BY 4.0 |

**Changes made** (by `web/tools/carglb_slim.mjs`, settings in `web/tools/carglb_cars.mjs`, or found automatically
by the pipeline `web/tools/sketchfab_pipeline.mjs`): turned and scaled to the real car's size; parts hidden
inside the car and small loose pieces removed; simplified to about 30,000 triangles (Light: 9,000); the materials
merged into one and the colours of the models' pictures baked into the vertices (no pictures are kept); lamp
lenses, windows and paint marked for the game's own car shader; lens-flare cards and shadow planes removed; the
wheels separated; a simpler copy added for the middle distance. The authors do not endorse the game.

The same credits are shown in the game: Guide (title screen or pause menu), last page, "Credits: car models".
Each `.glb` also carries its credit in its own data (`asset.copyright` and `extras`). The licence of each was
checked through the Sketchfab API on the date in `credits/<id>.json` (downloadable, licence "by" or "cc0").
