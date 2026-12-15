// The settings of the car models made into game bodies by carglb_slim.mjs (round 29).
// Every model here is CC-BY 4.0 (Sketchfab); its credit is in web/assets/cars/CREDITS.md
// and in the game's credits screen (src/ui/credits.js reads CAR_CREDITS below).
//
//   nose:  which way the source's nose points (+z, -z, +x, -x), y up
//   xScale: the width put right where the model is wider or narrower than the real car
//   graft: what of the generated car the game keeps inside the model where the model has none or a poor one:
//          'cabin' (seats, dashboard, the moving wheel and needles, the clutter), 'engine' (the bay under the bonnet)
//   rules: the first that fits a triangle says what it is (carglb_slim.mjs classify()):
//          m: material name, n: node path, where([x, y, z] in metres, nose +z, left +x),
//          as: 'drop' | 'paint' | 'glass' | 'tyre' | 'wheel' | 'body' | a lamp code (K below),
//          col: [r, g, b] (linear) in place of the model's colour, keepWheel: false (never turns)
//   Not matched: see-through -> glass, invisible -> dropped, the rest -> body as modelled.

// the game's lamp codes (src/vehicles/carkit.js LAMPK)
const K = { HEAD: 1, TAIL: 2, SIREN_R: 3, SIREN_B: 4, IND: 6, REV: 8, IND_L: 9, IND_R: 10, DRL: 12, BRAKE: 14, SIDE: 15 };
const LENS_W = [0.75, 0.76, 0.78], LENS_R = [0.32, 0.012, 0.01], LENS_A = [0.8, 0.28, 0.02];
const front = (z) => ([, , zz]) => zz > z, rear = (z) => ([, , zz]) => zz < z;

export const CARS = {
    muscle: {
        title: '2019 Chevrolet Camaro ZL1', author: 'ddiaz-design', uid: '9b5681a56be3415282ac985153f04ad8',
        url: 'https://sketchfab.com/3d-models/2019-chevrolet-camaro-zl1-9b5681a56be3415282ac985153f04ad8', licence: 'CC BY 4.0',
        graft: ['engine'], nose: '+z', rules: [
            { m: /tyres/, as: 'tyre' },
            { n: /Ext_Wheel|wheel_lib/, as: 'wheel' },
            { m: /carpaint/, as: 'paint' },
            { n: /headlights_glassclear|LightsMain_Submesh_3585/, as: 'drop' },
            { m: /tungsten__lights/, as: K.HEAD, col: LENS_W },
            { m: /lightcold/, where: ([, y]) => y > 0.55, as: K.HEAD, col: LENS_W },
            { m: /lightcold/, as: K.DRL, col: LENS_W },
            { n: /taillights_glass/, as: K.TAIL, col: LENS_R },
            { m: /chromeorange__hexagon/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /chromeorange__hexagon/, as: K.IND_R, col: LENS_A },
        ],
    },
    mustang: {
        title: 'Mustang_GT 2018', author: 'Jesterz86', uid: 'dd4365565b6b4e0ea6c06a1ca4113e3e',
        url: 'https://sketchfab.com/3d-models/mustang-gt-2018-dd4365565b6b4e0ea6c06a1ca4113e3e', licence: 'CC BY 4.0',
        // the model is 9-10 % wider than the real car (2.27 m over the mirrors, the real one 2.08 m; its track
        // 1.78 m, the real one about 1.62 m): narrowed to the real width
        graft: ['engine'], nose: '-z', xScale: 0.9, rules: [
            { m: /^material_15$/, as: 'tyre' },
            { m: /^Weels$/, as: 'wheel' },
            { n: /Caliper/, as: 'body', keepWheel: false, col: [0.45, 0.06, 0.01] },
            { m: /^CarPaint2$/, as: 'paint' },
            { m: /Mustang-logo/, as: 'drop' },
            { m: /^WindowGlass$/, n: /(^|\/)Light\b/, as: 'drop' },
            { m: /^WindowGlass$/, as: 'glass' },
            { m: /^material$/, as: K.HEAD, col: LENS_W },
            { m: /^Material\.006$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^Material\.006$/, as: K.IND_R, col: LENS_A },
            { m: /^Material\.003$/, as: K.TAIL, col: LENS_R },
        ],
    },
    challenger: {
        title: '( FREE ) Dodge Challenger SRT', author: 'Lambo_SC04', uid: '38a1fd572beb433fa2d26d8c1070c8fa',
        url: 'https://sketchfab.com/3d-models/free-dodge-challenger-srt-38a1fd572beb433fa2d26d8c1070c8fa', licence: 'CC BY 4.0',
        graft: ['cabin', 'engine'], nose: '+z', rules: [
            { m: /^Tire$/, as: 'tyre' },
            { m: /^RIMS_BLACK$/, as: 'wheel' },
            { m: /^Carosserie$/, as: 'paint' },
            { m: /^Glace$/, as: 'drop' },
            { m: /^Material\.003$/, as: K.HEAD, col: LENS_W },
            { m: /^Light_RED$/, as: K.DRL, col: LENS_W },
            { m: /^Material\.(004|006|015)$/, as: K.TAIL, col: LENS_R },
            { m: /^Material\.001$/, n: /Vitres/, as: 'glass' },
        ],
    },
    corvette: {
        title: '2020 Chevrolet Corvette C8 Stingray', author: 'ddiaz-design', uid: 'f59b9f961c9b48c9b0f8cb59c6a345aa',
        url: 'https://sketchfab.com/3d-models/2020-chevrolet-corvette-c8-stingray-f59b9f961c9b48c9b0f8cb59c6a345aa', licence: 'CC BY 4.0',
        nose: '+z', rules: [
            { m: /TireBlur/, as: 'tyre' },
            { m: /Rim100A|BrakeDisc/, as: 'wheel' },
            { m: /Calliper|caliper/, as: 'body', keepWheel: false },
            { m: /PaintTNR/, as: 'paint' },
            { m: /^light_glass$/, as: 'drop' },
            { m: /LightA_Material/, where: front(1.2), as: K.HEAD },
            { m: /LightA_Material/, where: rear(-1.5), as: K.TAIL },
            { m: /^red_glass$/, as: K.TAIL, col: LENS_R },
            { m: /^orange_glass$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^orange_glass$/, as: K.IND_R, col: LENS_A },
            { m: /^int_|Interior|Grille1A|Badge/, as: 'body' },
        ],
    },
    policecharger: {
        title: 'Dodge Charger Police Interceptor', author: 'David_Holiday', uid: '97566fccb6734c27a9cb8b655314d470',
        url: 'https://sketchfab.com/3d-models/dodge-charger-police-interceptor-97566fccb6734c27a9cb8b655314d470', licence: 'CC BY 4.0',
        graft: ['engine'], nose: '+z', rules: [
            { m: /^material_2_0$/, where: ([x, y]) => y < 0.76 && Math.abs(x) > 0.55, as: 'tyre' },
            { m: /^material_(17_7|18_5|19_6|14_1)_|^material_(24|26|32)_/, as: 'drop' },
            { m: /^material_22_|^material_16_8$/, as: K.SIREN_R, col: [0.6, 0.02, 0.02] },
            { m: /^material_(25|13)_/, as: K.SIREN_B, col: [0.03, 0.1, 0.6] },
            { m: /^material_5_/, as: 'glass' },
            { m: /^material_(10_0|12_4_0)$/, as: K.TAIL, col: LENS_R },
            { m: /^material_(3_2_0|3_8_0|4_0)$/, as: K.HEAD, col: LENS_W },
        ],
    },
    // ---- round 29, batch half 2 (sketchfab_pipeline.mjs --half 2: the cars the automatic pass could not do)
    crv: {
        title: '2022 Honda CR-V', author: 'tonielpro520', uid: 'cf55df17d2154cbbb157c2e1b062ac23',
        url: 'https://sketchfab.com/3d-models/2022-honda-cr-v-cf55df17d2154cbbb157c2e1b062ac23', licence: 'CC BY 4.0',
        // (the automatic pass took a wheel's colour for the paint)
        nose: '+x', rules: [
            { m: /^tyre1$/, as: 'tyre' },
            { m: /^(rims_4|steel3|steel4|Color_A07)$/, as: 'wheel' },
            { m: /^body_color2$/, as: 'paint' },
            { m: /^(glass_lamp_1|glass_lamp2)$/, as: 'drop' },
            { m: /^light1$/, where: front(1.4), as: K.HEAD, col: LENS_W },
            { m: /^light1$/, where: rear(-1.6), as: K.REV, col: LENS_W },
            { m: /^(light_red_1|glass_lamp_rear1|chrome_red_1)$/, as: K.TAIL, col: LENS_R },
            { m: /^glass_window5$/, as: 'glass' },
        ],
    },
    rangerover: {
        title: 'Land Rover Range Rover Sport - 2023', author: 'unntech', uid: '640826210d2a4be9ae6e638fec1e84fa',
        url: 'https://sketchfab.com/3d-models/land-rover-range-rover-sport-2023-640826210d2a4be9ae6e638fec1e84fa', licence: 'CC BY 4.0',
        // (the automatic pass missed the paint and the lamps)
        nose: '+z', minPiece: 0, rules: [
            { m: /_Tires$/, as: 'tyre' },
            { m: /_(Callipers|Rotors|Rotors2|RotorsScrew|object_29)$/, as: 'wheel' },
            { m: /_Firenze_Red$/, as: 'paint' },
            { m: /_TailightsGlass$/, as: 'drop' },
            { m: /_DRLs$/, as: K.HEAD, col: LENS_W },
            { m: /_(RedMain|DarkRed|Reflectors)$/, as: K.TAIL, col: LENS_R },
            { m: /_Windows$/, as: 'glass' },
            { m: /^material$/, as: 'body', col: [0.78, 0.78, 0.75] },
        ],
    },
    modely: {
        title: 'Tesla Model Y 2021', author: '763468712', uid: 'c0a86cac582d4b33aba0fb1b1912d970',
        url: 'https://sketchfab.com/3d-models/tesla-model-y-2021-c0a86cac582d4b33aba0fb1b1912d970', licence: 'CC BY 4.0',
        // (a red car: the automatic pass took the red rear panels for tail lamps)
        nose: '+z', rules: [
            { m: /^tires$/, as: 'tyre' },
            { m: /^(wheels|calipers|calipers2|brakedsk)$/, as: 'wheel' },
            { m: /^body$/, as: 'paint' },
            { m: /^glass_front_lights$/, where: front(1.5), as: K.HEAD, col: LENS_W },
            { m: /^(chrome_rear_lights|chrome_rear_2)$/, as: K.TAIL, col: LENS_R },
            { m: /^glass_lights$/, where: front(1.5), as: K.HEAD, col: LENS_W },
            { m: /^glass_lights$/, as: 'drop' },
            { m: /^glass_body$/, as: 'glass' },
        ],
    },
    huayra: {
        title: '2014-pagani-huayra', author: 'LoyalGuan3659', uid: 'defb262967be4dec86eb1155c7172ea4',
        url: 'https://sketchfab.com/3d-models/2014-pagani-huayra-defb262967be4dec86eb1155c7172ea4', licence: 'CC BY 4.0',
        // (the lamps are one textured material front and back: split by place)
        nose: '+z', rules: [
            { m: /Wheel1D|Calliper|Caliper_Color/, as: 'wheel' },
            { m: /Paint_Material1$/, as: 'paint' },
            { m: /^Light_glass$/, as: 'drop' },
            { m: /LightA_Material1$/, where: front(1.5), as: K.HEAD, col: LENS_W },
            { m: /LightA_Material1$/, where: rear(-1.7), as: K.TAIL, col: LENS_R },
            { m: /^red_glass$/, as: K.TAIL, col: LENS_R },
            { m: /Window_Material1$/, as: 'glass' },
        ],
    },
    r8: {
        title: '2020 Audi R8 V10 Coupe', author: 'tonielpro520', uid: '98b8747ea76f4fc2b75c421001aef20f',
        url: 'https://sketchfab.com/3d-models/2020-audi-r8-v10-coupe-98b8747ea76f4fc2b75c421001aef20f', licence: 'CC BY 4.0',
        // (the first candidate, a photo scan in two pictures, could not be split into parts: the second one is used)
        nose: '+z', rules: [
            { m: /^ext_tire$/, as: 'tyre' },
            { m: /^(ext_disc|ext_cal|ext_calogo|ext_rimcap|ext_rim_label)$/, as: 'wheel' },
            { m: /^body$/, as: 'paint' },
            { m: /^(ext_glass_tl|ext_glass_orng)$/, as: 'drop' },
            { m: /^ext_bump_led$/, where: front(1.2), as: K.HEAD, col: LENS_W },
            { m: /^ext_bump_square_orng$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^ext_bump_square_orng$/, as: K.IND_R, col: LENS_A },
            { m: /^(ext_bump_square_red|ext_red)$/, where: rear(-1.2), as: K.TAIL, col: LENS_R },
        ],
    },
    gclass: {
        title: '2013_mercedes-benz_g-class_g_550', author: 'tangwang920', uid: '78e54e9dbc7c46dc98ccb01c2c58ad97',
        url: 'https://sketchfab.com/3d-models/2013-mercedes-benz-g-class-g-550-78e54e9dbc7c46dc98ccb01c2c58ad97', licence: 'CC BY 4.0',
        // (the tail lamps' red is a see-through cover over a white lamp)
        nose: '+z', rules: [
            { m: /Meshtire$/, as: 'tyre' },
            { m: /MeshDisk$|^standardSurface1$|Meshrim$/, as: 'wheel' },
            { m: /^carpaint$/, as: 'paint' },
            { m: /Meshbadges$/, as: 'drop' },
            { m: /^(Light|Light_R)$/, where: front(1.6), as: K.HEAD, col: LENS_W },
            { m: /^(Light|Light_R|red_glass)$/, where: rear(-1.8), as: K.TAIL, col: LENS_R },
            { m: /^glass$|MeshGlass_surr$/, as: 'glass' },
        ],
    },
    pacifica: {
        title: '2021 Chrysler Pacifica Limited AWD [FREE]', author: 'SanjithKid45', uid: '4dc5b59e55c94f44a5e4a4e45292125d',
        url: 'https://sketchfab.com/3d-models/2021-chrysler-pacifica-limited-awd-free-4dc5b59e55c94f44a5e4a4e45292125d', licence: 'CC BY 4.0',
        // (the automatic pass took the chrome for the paint)
        nose: '+z', rules: [
            { m: /_Tires$/, as: 'tyre' },
            { m: /_(Rims1|Rims2|BrakeRotors1|BrakeRotors2|Calipers)$/, as: 'wheel' },
            { m: /_Granite_Crystal_Metal/, as: 'paint' },
            { m: /_(BrakeLightsGlass|HeadLightsGlass)$/, as: 'drop' },
            { m: /_BrakeLightsBase$/, as: 'body' },
            { m: /_DRLs$/, where: front(0.6), as: K.HEAD, col: LENS_W },
            { m: /_(Reflectors|DarkRed1|Redmain)$|^material$/, as: K.TAIL, col: LENS_R },
            { m: /_OrangeSide$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /_OrangeSide$/, as: K.IND_R, col: LENS_A },
            { m: /_Windows$/, as: 'glass' },
            { m: /_WindowsTrims$/, as: 'body' },
        ],
    },
    explorer: {
        title: '2020 Ford Explorer XLT', author: 'blarg1', uid: 'ba986f9f9c44426ca7d5e91831b2c98d',
        url: 'https://sketchfab.com/3d-models/2020-ford-explorer-xlt-ba986f9f9c44426ca7d5e91831b2c98d', licence: 'CC BY 4.0',
        // (the paint is the Base_ panels; the lamps are their see-through lenses)
        nose: '+z', rules: [
            { m: /^Rubber$/, as: 'tyre' },
            { m: /^(material|Steel_Wheel|Brake)$/, as: 'wheel' },
            { m: /^Base_(Hood|FrontDoor|RearDoor|RearFender|Trunk|Bumper|Roof)$/, as: 'paint' },
            { m: /^(Glass_Bumper|Glass)$/, as: 'drop' },
            { m: /^Headlight(_2)?$/, as: K.HEAD, col: LENS_W },
            { m: /^Backlight2?$/, as: K.TAIL, col: LENS_R },
        ],
    },
    altima: {
        title: 'Nissan Altima 2019', author: 'niev', uid: '47b0627190a44d04b39b75eb2b8175cd',
        url: 'https://sketchfab.com/3d-models/nissan-altima-2019-47b0627190a44d04b39b75eb2b8175cd', licence: 'CC BY 4.0',
        // (the lamps sit behind see-through covers, which are dropped; its pictures carry no colour here, so the colours are given)
        nose: '+z', rules: [
            { m: /^tire_mat4$/, as: 'tyre', col: [0.025, 0.025, 0.025] },
            { m: /^(brakes1|silver_d)$/, as: 'wheel', col: [0.45, 0.46, 0.47] },
            { m: /^body$/, as: 'paint' },
            { m: /^(o_glass|r_glass)$/, as: 'drop' },
            { m: /^lights$/, as: K.HEAD, col: LENS_W },
            { m: /^orange$/, where: front(1.5), as: K.HEAD, col: LENS_W },
            { m: /^(material_13|d_red|orange)$/, where: rear(-1.6), as: K.TAIL, col: LENS_R },
            { m: /^d_glass$/, as: 'glass' },
            { m: /^(black_m|black|material|interior)$/, as: 'body', col: [0.03, 0.03, 0.035] },
            { m: /^silver$/, as: 'body', col: [0.45, 0.46, 0.47] },
        ],
    },
    tahoe: {
        title: '2021 Unmarked Chevrolet Tahoe Z71 Premier Unit', author: '3001105', uid: '298b079768eb47948421a40a3311868b',
        url: 'https://sketchfab.com/3d-models/2021-unmarked-chevrolet-tahoe-z71-premier-unit-298b079768eb47948421a40a3311868b', licence: 'CC BY 4.0',
        // (the automatic pass turned it back to front; the lens covers are dropped)
        nose: '+z', rules: [
            { m: /_tyres/, as: 'tyre' },
            { m: /^(Rims2|Calipers|BrakeRotors1)$/, as: 'wheel' },
            { m: /^Dark_Ash_Metallic$/, as: 'paint' },
            { m: /_glasscl|^LightsGlass$|^BrakeLightsRedGLass$/, as: 'drop' },
            { m: /^Lights1$/, as: K.HEAD, col: LENS_W },
            { m: /^(Red1|Reflectors)$/, as: K.TAIL, col: LENS_R },
            { m: /^OrangeLights$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^OrangeLights$/, as: K.IND_R, col: LENS_A },
            { m: /^Windows$/, as: 'glass' },
        ],
    },
    hilux: {
        title: 'Toyota Hilux SRX 2019', author: 'David_Holiday', uid: '62355d6e59954b18b2670719bf09f9bf',
        url: 'https://sketchfab.com/3d-models/toyota-hilux-srx-2019-62355d6e59954b18b2670719bf09f9bf', licence: 'CC BY 4.0',
        // (materials without names: found by place and colour)
        nose: '+z', rules: [
            { m: /^PNEU_1$/, as: 'tyre' },
            { m: /^material_[23]$/, as: 'wheel' },
            { m: /^auto_7$/, as: 'paint' },
            { m: /^auto_(17|19|33)$/, as: 'drop' },
            { m: /^auto_10$/, as: K.HEAD, col: LENS_W },
            { m: /^auto_(31|28)$/, as: K.TAIL, col: LENS_R },
            { m: /^auto_27$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^auto_27$/, as: K.IND_R, col: LENS_A },
            { m: /^auto_24$/, as: K.REV, col: LENS_W },
        ],
    },
    defender: {
        title: '2021 Land Rover Defender 110', author: 'David_Holiday', uid: '26f042fcf1594890a529bfb41f0fae0d',
        url: 'https://sketchfab.com/3d-models/2021-land-rover-defender-110-26f042fcf1594890a529bfb41f0fae0d', licence: 'CC BY 4.0',
        // (the spare wheel on the tailgate stays on the body)
        nose: '+z', rules: [
            { m: /tire_mat1$|rims_bump$|brakes1$|chrome_wheel_logo$/, where: ([, y, z]) => z < -2.05, as: 'body', keepWheel: false },
            { m: /tire_mat1$/, as: 'tyre' },
            { m: /rims_bump$|brakes1$|chrome_wheel_logo$/, as: 'wheel' },
            { m: /110_2020body_1$/, as: 'paint' },
            { m: /glass_bump$/, where: front(1.6), as: K.HEAD, col: LENS_W },
            { m: /(r_glass|red|r_glass_bump|red_bump)$/, where: rear(-1.8), as: K.TAIL, col: LENS_R },
            { m: /glass_bump$/, as: 'drop' },
            { m: /110_2020(d_glass|glass)$/, as: 'glass' },
        ],
    },
    escalade: {
        title: '2021 Cadillac Escalade', author: 'David_Holiday', uid: '8330bdf5cbaf4e25a9031990ca8621de',
        url: 'https://sketchfab.com/3d-models/2021-cadillac-escalade-8330bdf5cbaf4e25a9031990ca8621de', licence: 'CC BY 4.0',
        // (the window rubbers are not tyres; the spare wheel under the floor stays on the body)
        nose: '+z', rules: [
            { m: /^(Tires|spare_rim)$/, where: rear(-1.85), as: 'body', keepWheel: false },
            { m: /^Tires$/, as: 'tyre' },
            { m: /^(Chrome_Dark|Chrome_Bright_004|WHL_Dark_Android1_001|galvano_chrome|Paint_Black_Gloss_003|Metal_Steel_Cast\.001|Metal_Rotor_Txt\.001)$/, as: 'wheel' },
            { m: /^Radiant_Silver_Metallic$/, as: 'paint' },
            { m: /^(Headlight_Glass|Brakelight_Glass|Glass_Amber\.001)$/, as: 'drop' },
            { m: /^(lights\.001|front_lamps_etched\.001)$/, as: K.HEAD, col: LENS_W },
            { m: /^(Tailights_Long|0021_DarkRed|Brakelight_Reflector)$/, as: K.TAIL, col: LENS_R },
            { m: /^Material\.002$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^Material\.002$/, as: K.IND_R, col: LENS_A },
            { m: /^Rubber_Black\.001$/, as: 'body' },
            { m: /^Windows_Glass_1$/, as: 'glass' },
        ],
    },
    nsx: {
        title: '2020 Acura NSX', author: 'homicivan53', uid: '02e1ec1bbf0b4c3ab0b770a155ae8105',
        url: 'https://sketchfab.com/3d-models/2020-acura-nsx-02e1ec1bbf0b4c3ab0b770a155ae8105', licence: 'CC BY 4.0',
        // (one lamp material front and back: split by place)
        nose: '+z', rules: [
            { m: /Wheel1B|CallipersC/, as: 'wheel' },
            { m: /^NSXPaint_Material1$/, as: 'paint' },
            { m: /^NSXLightEmissive_Material1$/, as: 'drop' },
            { m: /^NSXLight_Material1$/, where: front(1.4), as: K.HEAD, col: LENS_W },
            { m: /^NSXLight_Material1$/, where: rear(-1.6), as: K.TAIL, col: LENS_R },
            { m: /^phong1$/, as: K.TAIL, col: LENS_R },
            { m: /^NSXWindow_Material1$/, as: 'glass' },
        ],
    },
    p918: {
        title: 'Porsche 918 Spyder 2015 | www.vecarz.com', author: 'heynic', uid: '9fb9a088d0704a06ba69a8a6de100f10',
        url: 'https://sketchfab.com/3d-models/porsche-918-spyder-2015-wwwvecarzcom-9fb9a088d0704a06ba69a8a6de100f10', licence: 'CC BY 4.0',
        // (the cabin's rubber is not a tyre; the lamps sit behind patterned lenses)
        nose: '+z', rules: [
            { m: /^Tyre__Dirt_Version$/, as: 'tyre' },
            { m: /^(Caliper|Rim_Screw|material_42|Disc)$/, as: 'wheel' },
            { m: /^Rubber$/, as: 'body' },
            { m: /^Body_Paint_-_GT_Silver_Metalic$/, as: 'paint' },
            { m: /^Window_Glass_Red$/, as: 'drop' },
            { m: /^Glass_Bumped(_2)?$/, where: front(1.3), as: K.HEAD, col: LENS_W },
            { m: /^(Glass_Bumped(_2)?|Tail_Light_Base)$/, where: rear(-1.6), as: K.TAIL, col: LENS_R },
            { m: /^Window_Glass/, as: 'glass' },
        ],
    },
    mclarenf1: {
        title: '1993 McLaren F1', author: 'ddiaz-design', uid: '5ec2311027b74a82ad630905ec9e305a',
        url: 'https://sketchfab.com/3d-models/1993-mclaren-f1-5ec2311027b74a82ad630905ec9e305a', licence: 'CC BY 4.0',
        // (the seals' rubber is not a tyre; one lamp material front and back, split by place)
        nose: '+z', rules: [
            { m: /Wheel1A/, as: 'tyre' },
            { m: /^(RIM_MAT|RIM_IN|CALIPES_BREAKS)$/, as: 'wheel' },
            { m: /^GOMA$/, as: 'body' },
            { m: /^MAIN_PAINT_COLOR$/, as: 'paint' },
            { m: /^(LIGHT_GLASS|GLASS_ORANGE|GLASS_TEXTURE)$/, as: 'drop' },
            { m: /^LIGHTS$/, where: front(1.3), as: K.HEAD, col: LENS_W },
            { m: /^(LIGHTS|RED_GLASS)$/, where: rear(-1.8), as: K.TAIL, col: LENS_R },
            { m: /^(GLASS|BLACK_GLASS)$/, as: 'glass' },
        ],
    },
    policetahoe: {
        title: '2021 Chevrolet Tahoe RST-Police', author: 'David_Holiday', uid: 'c18bbb58fafa41f18b168f3a2d980850',
        url: 'https://sketchfab.com/3d-models/2021-chevrolet-tahoe-rst-police-c18bbb58fafa41f18b168f3a2d980850', licence: 'CC BY 4.0',
        // (the hidden police lamps in the grille and windows: red on the left, blue on the right)
        nose: '+z', rules: [
            { m: /_vehicle_generic_tyr/, as: 'tyre' },
            { m: /_wheel1b_diff$/, as: 'wheel' },
            { m: /_ambulance_lights_ne/, where: ([x]) => x > 0, as: K.SIREN_R, col: [0.6, 0.02, 0.02] },
            { m: /_ambulance_lights_ne/, as: K.SIREN_B, col: [0.03, 0.1, 0.6] },
            { m: /_hallogenheadlight(_2)?$/, as: K.HEAD, col: LENS_W },
            { m: /_(taillight_taho_r3|dar_tailight|brakelits_m)$/, as: K.TAIL, col: LENS_R },
            { m: /_side_lits$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /_side_lits$/, as: K.IND_R, col: LENS_A },
            { m: /_glass_light$/, as: 'drop' },
            { m: /_vehicle_generic_gla/, as: 'glass' },
        ],
    },
    silverado: {
        title: '2019 Chevrolet Silverado Trail Boss Z71', author: 'ddiaz-design', uid: '652324cc8a974d3a9869ce2b0f3beaaa',
        url: 'https://sketchfab.com/3d-models/2019-chevrolet-silverado-trail-boss-z71-652324cc8a974d3a9869ce2b0f3beaaa', licence: 'CC BY 4.0',
        // (the cabin's rubber is not a tyre; a little narrowed to keep the mirrors within the real width)
        nose: '+z', xScale: 0.97, rules: [
            { m: /^Tires$/, as: 'tyre' },
            { m: /^(discbrake|Brushed_Metal)$/, as: 'wheel' },
            { m: /^Rubber$/, as: 'body' },
            { m: /^Carpaint$/, as: 'paint' },
            { m: /^(Glass_Clear|Glass_02)$/, as: 'drop' },
            { m: /^Lights$/, where: front(2.2), as: K.HEAD, col: LENS_W },
            { m: /^(Lights|Square_Pattern)$/, where: rear(-2.4), as: K.TAIL, col: LENS_R },
            { m: /^Glass_Tinted$/, as: 'glass' },
        ],
    },
    bronco: {
        title: '2022 Ford Bronco', author: 'tonielpro520', uid: '9eda0b20a8454f7b936ac2a393d82e8f',
        url: 'https://sketchfab.com/3d-models/2022-ford-bronco-9eda0b20a8454f7b936ac2a393d82e8f', licence: 'CC BY 4.0',
        // (Portuguese material names; the spare wheel on the tailgate stays on the body)
        nose: '+z', rules: [
            { m: /^Carro_(Pneu|Freio_Disco|Freio)$/, where: rear(-2.0), as: 'body', keepWheel: false },
            { m: /^Carro_Pneu$/, as: 'tyre' },
            { m: /^Carro_(Freio_Disco|Freio)$/, as: 'wheel' },
            { m: /^Carro_Pintura$/, as: 'paint' },
            { m: /^Carro_(Vidros_Vermelhos|Vidro_Laranja_1)$/, as: 'drop' },
            { m: /^Carro_(Refletor_Farol|Metal_Farol|Refletor_Farol_1)$/, where: front(1.9), as: K.HEAD, col: LENS_W },
            { m: /^Carro_(Metal_Vermelho|Metal_Vermelho_1|Refletor_Lanterna|Refletor_Farol_1)$/, where: rear(-1.8), as: K.TAIL, col: LENS_R },
            { m: /^Carro_Vidros(_1|_3)?$/, as: 'glass' },
        ],
    },
    niva: {
        title: 'Lada Niva', author: 'niev', uid: 'c80916bef758437f8b67aeaad1ad88eb',
        url: 'https://sketchfab.com/3d-models/lada-niva-c80916bef758437f8b67aeaad1ad88eb', licence: 'CC BY 4.0',
        // (the window rubbers are not tyres; the lamps are their lenses)
        nose: '-x', rules: [
            { m: /^vray_TYRE55$/, as: 'tyre' },
            { m: /^vray_rubber$/, as: 'body' },
            { m: /^(vray_alumin_bolt|vray_Material__676|vray_vray_metall)$/, as: 'wheel' },
            { m: /^vray_Carpaint_olive$/, as: 'paint' },
            { m: /^vray_lens_glass$/, as: K.HEAD, col: LENS_W },
            { m: /^vray_CarGlass_RedBrake$/, as: K.TAIL, col: LENS_R },
            { m: /^(vray_CarGlass_OrangeBlinker|vray_Material__634)$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^(vray_CarGlass_OrangeBlinker|vray_Material__634)$/, as: K.IND_R, col: LENS_A },
        ],
    },
    jimny: {
        title: '2018 Suzuki Jimny 4All', author: 'tonielpro520', uid: '50b435c5d7a84abf8d7754cb92c96c4c',
        url: 'https://sketchfab.com/3d-models/2018-suzuki-jimny-4all-50b435c5d7a84abf8d7754cb92c96c4c', licence: 'CC BY 4.0',
        // (the 4All kit's roof load is dropped; the spare wheel on the back door stays on the body)
        nose: '+z', rules: [
            { m: /^(Color_000|Carro_Interno|M_0128_White|0128_White_1|Color_008_1|Metal_Corrogated_Shiny_10|Translucent_Glass_Gray_2)$/, as: 'drop' },
            { m: /^Carro_Pneu$|^material_44$/, where: ([, y, z]) => z < -1.6 || y > 1.0, as: 'body', keepWheel: false },
            { m: /^Carro_Pneu$/, as: 'tyre' },
            { m: /^(material_44|brakedisk)$/, as: 'wheel' },
            { m: /^carpaint$/, as: 'paint' },
            { m: /^(Carro_Vidros|clearglass|orangeglass)$/, as: 'drop' },
            { m: /^(Carro_Metal_Farol|MyFrontMaterial1)$/, as: K.HEAD, col: LENS_W },
            { m: /^redglass$/, as: K.TAIL, col: LENS_R },
        ],
    },
    m2: {
        title: '2019 BMW M2 Competition', author: 'adrianaflak09', uid: '5107e598e6244992809298e4c1ca5f4f',
        url: 'https://sketchfab.com/3d-models/2019-bmw-m2-competition-5107e598e6244992809298e4c1ca5f4f', licence: 'CC BY 4.0',
        // (the lamp buckets are one textured material front and back: split by place)
        nose: '-z', rules: [
            { m: /^Shared_Tire_Race02_N$/, as: 'tyre' },
            { m: /^(M2_Rim|M2_Rim_1)$|RimBadge_D$/, as: 'wheel' },
            { m: /^M2_Comp_Paint$/, as: 'paint' },
            { m: /^Gloss_Black$/, as: 'body' },
            { m: /LBucket_SetB_D$/, where: front(1.4), as: K.HEAD, col: LENS_W },
            { m: /LBucket_SetB_D$|^Red_Glass$/, where: rear(-1.5), as: K.TAIL, col: LENS_R },
            { m: /^Glass_Parts$/, where: ([, , z]) => z > 1.7 || z < -1.7, as: 'drop' },
            { m: /^Glass_Parts$/, as: 'glass' },
        ],
    },
    forester: {
        title: 'Subaru Forester 2019', author: 'niev', uid: '31c7af107f8f49b1b1308bd29276965e',
        url: 'https://sketchfab.com/3d-models/subaru-forester-2019-31c7af107f8f49b1b1308bd29276965e', licence: 'CC BY 4.0',
        // (the same layout as the Altima: lamp covers dropped, no colours in its pictures here, so the colours are given)
        nose: '+z', rules: [
            { m: /^tire_mat4$/, as: 'tyre', col: [0.025, 0.025, 0.025] },
            { m: /^(brakes1|silver_d)$/, as: 'wheel', col: [0.45, 0.46, 0.47] },
            { m: /^body$/, as: 'paint' },
            { m: /^(r_glass|o_glass)$/, as: 'drop' },
            { m: /^glass$/, where: front(1.6), as: K.HEAD, col: LENS_W },
            { m: /^glass$/, as: 'drop' },
            { m: /^(material_10|d_red)$/, as: K.TAIL, col: LENS_R },
            { m: /^orange$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^orange$/, as: K.IND_R, col: LENS_A },
            { m: /^(d_glass|vd_glass)$/, as: 'glass' },
            { m: /^(black_m|black|material|interior)$/, as: 'body', col: [0.03, 0.03, 0.035] },
            { m: /^(silver|chrome)$/, as: 'body', col: [0.45, 0.46, 0.47] },
            { m: /^blue$/, as: 'body', col: [0.05, 0.08, 0.2] },
        ],
    },
    tucson: {
        title: 'Hyundai Tucson 2021 3D model', author: 'zapkolenko07', uid: '5291c15c2177413fb72b92843fa97edb',
        url: 'https://sketchfab.com/3d-models/hyundai-tucson-2021-3d-model-5291c15c2177413fb72b92843fa97edb', licence: 'CC BY 4.0',
        // (lamp covers dropped; no colours in its pictures here, so the colours are given)
        nose: '+z', rules: [
            { m: /^tire_mat2$/, as: 'tyre', col: [0.025, 0.025, 0.025] },
            { m: /^(brakes1|silver_d)$/, as: 'wheel', col: [0.45, 0.46, 0.47] },
            { m: /^body$/, as: 'paint' },
            { m: /^(r_glass_bump|o_glass|r_glass|glass_bump|glass)$/, as: 'drop' },
            { m: /^lights$/, as: K.HEAD, col: LENS_W },
            { m: /^(r_lights|red_bump)$/, as: K.TAIL, col: LENS_R },
            { m: /^d_glass$/, as: 'glass' },
            { m: /^(black_matt|black_shiny|black|interior)$/, as: 'body', col: [0.03, 0.03, 0.035] },
            { m: /^(silver|chrome)$/, as: 'body', col: [0.45, 0.46, 0.47] },
            { m: /^plate$/, as: 'body', col: [0.78, 0.78, 0.75] },
        ],
    },
    rogue: {
        title: '2022 Nissan Rogue', author: 'tonielpro520', uid: '48fa53c7743745949b9cb518b7b67579',
        url: 'https://sketchfab.com/3d-models/2022-nissan-rogue-48fa53c7743745949b9cb518b7b67579', licence: 'CC BY 4.0',
        // (its pictures carry no colour here: the colours are given by name; lens covers dropped)
        nose: '+z', rules: [
            { m: /_Tires$/, as: 'tyre', col: [0.025, 0.025, 0.025] },
            { m: /_(Rims1|Rims2|BrakeRotors|BrakeRotors1|Calipers)$/, as: 'wheel', col: [0.42, 0.43, 0.44] },
            { m: /_Pearl_White_Tricoat$/, as: 'paint' },
            { m: /_(HeadLightsGlass|BrakeLightsGlass|ThirdBrakeLights)$/, as: 'drop' },
            { m: /_DRLs$/, as: K.HEAD, col: LENS_W },
            { m: /_(Red1|DarkRed|BrakeLightsMain)$/, as: K.TAIL, col: LENS_R },
            { m: /_Orange_Catastrophic$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /_Orange_Catastrophic$/, as: K.IND_R, col: LENS_A },
            { m: /_Windows$/, as: 'glass' },
            { m: /_(ChromeTrims|SilverSkid|Badges|Exhausts|Mirrors)$/, as: 'body', col: [0.5, 0.51, 0.52] },
            { m: /_Default_Material$/, as: 'body', col: [0.6, 0.6, 0.6] },
            { m: /^M_2022_Nissan_Rogue_/, as: 'body', col: [0.03, 0.03, 0.035] },
        ],
    },
    chevelle: {
        title: '1968 Chevrolet Chevelle SS', author: 'robinmikart', uid: '7558ed69102a4d59be0ab1db25fc5dd3',
        url: 'https://sketchfab.com/3d-models/1968-chevrolet-chevelle-ss-7558ed69102a4d59be0ab1db25fc5dd3', licence: 'CC BY 4.0',
        // (second candidate; stray lamp bulbs lying under the car dropped)
        nose: '+z', rules: [
            { m: /^tyre_texture_bake$/, as: 'tyre' },
            { m: /^PAINT$/, as: 'paint' },
            { m: /^bulb$/, where: front(2.2), as: K.HEAD, col: LENS_W },
            { m: /^bulb$/, as: 'drop' },
            { m: /^headlight$/, as: 'drop' },
            { m: /^taillight$/, where: rear(-2.0), as: K.TAIL, col: LENS_R },
            { m: /^glass$/, as: 'glass' },
        ],
    },
    taxicv: {
        title: 'ford crown victoria lx 2011', author: 'I95XP', uid: '80aa9500eccd4023956d9d5cce72cbf5',
        url: 'https://sketchfab.com/3d-models/ford-crown-victoria-lx-2011-80aa9500eccd4023956d9d5cce72cbf5', licence: 'CC BY 4.0',
        // (second candidate; the window rubbers are not tyres)
        nose: '+z', rules: [
            { m: /^wire_008061138$/, as: 'tyre' },
            { m: /^(wheel_16GMQ|disc_brake|crownvic_honeycombgrille_badge)$/, as: 'wheel' },
            { m: /^crownvic_rubbertrim$/, as: 'body' },
            { m: /^crownvic$/, as: 'paint' },
            { m: /^crownvic_taillightglass$/, as: 'drop' },
            { m: /^(crownvic_lights_on|crownvic_lights_on_yellow)$/, where: front(2.0), as: K.HEAD, col: LENS_W },
            { m: /^(crownvic_lights_on|crownvic_taillightglass_on_intense)$/, where: rear(-1.5), as: K.TAIL, col: LENS_R },
            { m: /^crownvic_markerlight$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^crownvic_markerlight$/, as: K.IND_R, col: LENS_A },
            { m: /^(crownvic_glass|crownvic_glass_int)$/, as: 'glass' },
        ],
    },
    yukon: {
        title: 'GMC Yukon', author: 'brayaj691', uid: '9a1c79b582aa493c80cc09e17275b4c6',
        url: 'https://sketchfab.com/3d-models/gmc-yukon-9a1c79b582aa493c80cc09e17275b4c6', licence: 'CC BY 4.0',
        // (second candidate; numbered material names, found by place and colour)
        nose: '+z', rules: [
            { m: /^1[01]_Tire(Sidewall|Tread)BMP_2$/, as: 'tyre' },
            { m: /^(36_black1717171|20_br|21_rgba171717ff|35_black_dark|37_rgbab60000ff)$/, as: 'wheel' },
            { m: /^0_vehicle_generic_smallspecmap_pintura$/, as: 'paint' },
            { m: /^(33_glass_red_tail_DARK|24_glass_light|5_sabreturbo_lights_glass)$/, as: 'drop' },
            { m: /^3_emis$/, where: front(2.0), as: K.HEAD, col: LENS_W },
            { m: /^(3_emis|1_taillight|32_rgbab60000ff|27_rgba930000ff)$/, where: rear(-2.1), as: K.TAIL, col: LENS_R },
            { m: /^12_amber_gls$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^12_amber_gls$/, as: K.IND_R, col: LENS_A },
            { m: /^22_white_gls$/, as: K.REV, col: LENS_W },
        ],
    },
    equinox: {
        title: '2018 Chevrolet Equinox Premier', author: 'tangwang920', uid: 'f71a75f282fb4f77a2f8c0b615326c40',
        url: 'https://sketchfab.com/3d-models/2018-chevrolet-equinox-premier-f71a75f282fb4f77a2f8c0b615326c40', licence: 'CC BY 4.0',
        // (second candidate; the cabin rubber is not a tyre; lens covers dropped)
        nose: '+z', rules: [
            { m: /^tire$/, as: 'tyre' },
            { m: /^(breaks|alum|ALLUM)$/, as: 'wheel' },
            { m: /^(rubber|Chrome|Gold)$/, as: 'body' },
            { m: /^CarPaint$/, as: 'paint' },
            { m: /^(Light_Glass|red_glass)$/, as: 'drop' },
            { m: /^glass_L$/, where: front(1.7), as: K.HEAD, col: LENS_W },
            { m: /^(glass_L|CHd_SP|chrd|chrome_D)$/, where: rear(-1.8), as: K.TAIL, col: LENS_R },
            { m: /^orange_chrome$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^orange_chrome$/, as: K.IND_R, col: LENS_A },
            { m: /^(wwindows|glass_D)$/, as: 'glass' },
        ],
    },
    tundra: {
        title: 'Toyota Tundra Crew Max TRD Pro 2022', author: 'niev', uid: '029f99d3710b493e8337f91614e93622',
        url: 'https://sketchfab.com/3d-models/toyota-tundra-crew-max-trd-pro-2022-029f99d3710b493e8337f91614e93622', licence: 'CC BY 4.0',
        // (second candidate; narrowed 3 % to keep the mirrors within the real width)
        nose: '+z', xScale: 0.97, rules: [
            { m: /^tire$/, as: 'tyre' },
            { m: /^(rim_second|brakedisk)$/, as: 'wheel' },
            { m: /^carpaint$/, as: 'paint' },
            { m: /^(ligjhtglass_second|orangeglass)$/, as: 'drop' },
            { m: /^lightglass$/, as: K.HEAD, col: LENS_W },
            { m: /^redglass$/, as: K.TAIL, col: LENS_R },
            { m: /^(clearglass|windowglass|darkglass)$/, as: 'glass' },
        ],
    },
    escape: {
        title: 'Ford Escape 2021', author: 'niev', uid: '1addfac92b764e2eba9477b1ea7e0eb3',
        url: 'https://sketchfab.com/3d-models/ford-escape-2021-1addfac92b764e2eba9477b1ea7e0eb3', licence: 'CC BY 4.0',
        // (second candidate; numbered materials, found by place and colour; some colours given)
        nose: '+z', rules: [
            { m: /_Material_21$/, as: 'tyre', col: [0.025, 0.025, 0.025] },
            { m: /_Material_(04|09|10|14)$/, as: 'wheel' },
            { m: /_Material_01$/, as: 'paint' },
            { m: /_Material_02$/, as: 'body', col: [0.035, 0.035, 0.04] },
            { m: /_Material_15$/, as: 'drop' },
            { m: /_Material_(06|08)$/, where: front(1.5), as: K.HEAD, col: LENS_W },
            { m: /_Material_(06|08|17)$/, where: rear(-1.7), as: K.TAIL, col: LENS_R },
            { m: /_Material_(07|12)$/, as: 'glass' },
        ],
    },
    cx5: {
        title: '2017 Mazda CX-5', author: 'Res1n', uid: 'a57b6861ac164e10847861c5b9a30ca3',
        url: 'https://sketchfab.com/3d-models/2017-mazda-cx-5-a57b6861ac164e10847861c5b9a30ca3', licence: 'CC BY 4.0',
        // (second candidate; the head lamps are the front of the clear lens material)
        nose: '+x', rules: [
            { m: /^tire$/, as: 'tyre' },
            { m: /^(rim_second|brakedisk|material_27)$/, as: 'wheel' },
            { m: /^carpaint$/, as: 'paint' },
            { m: /^clearglass$/, where: ([, y, z]) => z > 1.8 && y < 1.15, as: K.HEAD, col: LENS_W },
            { m: /^redglass$/, as: K.TAIL, col: LENS_R },
            { m: /^orangeglass$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^orangeglass$/, as: K.IND_R, col: LENS_A },
            { m: /^(clearglass|windowglass|darkglass)$/, as: 'glass' },
        ],
    },
    sentra: {
        title: '2017 Nissan Sentra', author: '5spokehubcap', uid: 'cb0d1783b52941c28d193a3e71f8402a',
        url: 'https://sketchfab.com/3d-models/2017-nissan-sentra-cb0d1783b52941c28d193a3e71f8402a', licence: 'CC BY 4.0',
        // (second candidate; the automatic pass took a white cabin trim for the paint)
        nose: '+z', rules: [
            { m: /^tire_01a\.014$/, as: 'tyre' },
            { m: /^(disc_brake\.015|steelwheel_16a\.004)$/, as: 'wheel' },
            { m: /^sentrab17_body$/, as: 'paint' },
            { m: /^sentrab17_lights$/, where: front(1.6), as: K.HEAD, col: LENS_W },
            { m: /^(sentrab17_lights|sentrab17_glass_taillights)$/, where: rear(-1.6), as: K.TAIL, col: LENS_R },
            { m: /^sentrab17_glass_lights$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^sentrab17_glass_lights$/, as: K.IND_R, col: LENS_A },
            { m: /^sentrab17_glass$/, as: 'glass' },
        ],
    },
};
