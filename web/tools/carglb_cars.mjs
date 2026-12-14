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
    // ---------------------------------------------------------------- round 29 batch, half 1
    saloon: {
        title: 'Toyota Camry 2018', author: 'DR1KING100K', uid: '7d0eef6770dc42759b8b232a02879158',
        url: 'https://sketchfab.com/3d-models/toyota-camry-2018-7d0eef6770dc42759b8b232a02879158', licence: 'CC BY 4.0',
        nose: '+z', rules: [
            { m: /^Tyre$/, as: 'tyre', col: [0.03, 0.03, 0.03] },
            { m: /^(hubcaps|GreyWheel)$/, as: 'wheel', col: [0.55, 0.56, 0.58] },
            { m: /^Carpaint$/, as: 'paint' },
            { m: /^Glass_LIGHT$|^Material_mokb/, as: 'drop' },
            { m: /^headlight1$/, as: K.HEAD, col: LENS_W },
            { m: /^Material_1099$/, where: front(1.5), as: K.HEAD, col: LENS_W },
            { m: /^RedGlass$/, where: rear(-1.5), as: K.TAIL, col: LENS_R },
            { m: /^taillight\d$/, as: K.TAIL, col: LENS_R },
            { m: /^(Glass|Glass_INT)$/, as: 'glass' },
            { m: /^(Grey|Plastic)$/, as: 'body', col: [0.05, 0.05, 0.05] },
            { m: /^(Grey_INT|Leahter)$/, as: 'body', col: [0.12, 0.11, 0.1] },
        ],
    },
    hatch: {
        title: '2021 Volkswagen Golf GTI', author: 'IlkoBag', uid: 'd53f715f565e478287f6112d997d3ac8',
        url: 'https://sketchfab.com/3d-models/2021-volkswagen-golf-gti-d53f715f565e478287f6112d997d3ac8', licence: 'CC BY 4.0',
        nose: '-z', rules: [
            { m: /id10560011Mtl$/, as: 'tyre' },
            { m: /id105600[024]1Mtl$/, as: 'wheel' },
            { m: /id1500011Mtl$/, as: 'paint' },
            { m: /id1500191Mtl$/, as: K.TAIL, col: LENS_R },
            { m: /id1500161Mtl$/, where: ([x, , z]) => z > 0 && x > 0, as: K.IND_L, col: LENS_A },
            { m: /id1500161Mtl$/, where: ([, , z]) => z > 0, as: K.IND_R, col: LENS_A },
            { m: /id1500211Mtl$/, where: front(1.7), as: K.HEAD, col: LENS_W },
            { m: /id15000(21|81)Mtl$|id1500201Mtl$/, as: 'glass' },
            { m: /id15001[05]1Mtl$|id15000[57]1Mtl$|id1500131Mtl$/, as: 'body' },
        ],
    },
    pickup: {
        title: '2018 Ford F-150 Lariat Super Crew', author: 'David_Holiday', uid: '014ebfab735341248431da3d6447bbb5',
        url: 'https://sketchfab.com/3d-models/2018-ford-f-150-lariat-super-crew-014ebfab735341248431da3d6447bbb5', licence: 'CC BY 4.0',
        // the model is about 4 % wider than the real truck (towing mirrors): narrowed
        nose: '+z', xScale: 0.95, rules: [
            { m: /^Tyres$/, as: 'tyre' },
            { m: /^Chrome$/, where: ([x, y, z]) => y < 0.85 && Math.abs(x) > 0.7 && (Math.abs(z + 1.72) < 0.5 || Math.abs(z - 1.94) < 0.5), as: 'wheel' },
            { m: /^Magnetic_Metallic$/, as: 'paint' },
            { m: /whiteglass/, as: 'drop' },
            { m: /^Color_M01$/, where: front(2), as: K.HEAD, col: LENS_W },
            { m: /^Color_M01$/, where: rear(-2), as: K.REV, col: LENS_W },
            { m: /^Color_A0[67]$/, as: K.TAIL, col: LENS_R },
            { m: /^Color_C05$/, where: ([x, , z]) => z > 0 && x > 0, as: K.IND_L, col: LENS_A },
            { m: /^Color_C05$/, where: ([, , z]) => z > 0, as: K.IND_R, col: LENS_A },
            { m: /vehicle_ge/, as: 'glass' },
        ],
    },
    super: {
        title: '2011 Lamborghini Aventador LB★WORKS Limited', author: 'ddiaz-design', uid: '94a4c0fcd6e2456dbe6d4f10b872b828',
        url: 'https://sketchfab.com/3d-models/2011-lamborghini-aventador-lbworks-limited-94a4c0fcd6e2456dbe6d4f10b872b828', licence: 'CC BY 4.0',
        nose: '+z', rules: [
            { n: /3DWheel/, as: 'wheel' },
            { n: /Calliper/, as: 'body', keepWheel: false },
            { n: /Kit3_Paint_Geo/, as: 'paint' },
            { m: /^RED_GLASS$/, as: K.TAIL, col: LENS_R },
            { m: /^ORANGE_GLAS$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^ORANGE_GLAS$/, as: K.IND_R, col: LENS_A },
            { n: /Kit3_Light_Geo/, where: front(1.6), as: K.HEAD, col: LENS_W },
            { n: /Kit3_Light_Geo/, where: rear(-1.6), as: K.TAIL, col: LENS_R },
            { n: /Kit3_Window_Geo/, as: 'glass' },
            { n: /Kit3_WindowInside|Badge|ManufacturerPlate|SeatBelt/, as: 'drop' },
            // (the colours' pictures are see-through everywhere: m: keeps them)
            { m: /./, as: 'body' },
        ],
    },
    suv: {
        title: '2019 Jeep Grand Cherokee TrackHawk', author: 'supercarmodels', uid: 'a26dc75d23bd473fb384bb7d2b0d619f',
        url: 'https://sketchfab.com/3d-models/2019-jeep-grand-cherokee-trackhawk-a26dc75d23bd473fb384bb7d2b0d619f', licence: 'CC BY 4.0',
        nose: '+z', rules: [
            { m: /^Pneus$/, as: 'tyre' },
            { m: /^(Jante_alu|Jante_noir|Disk)$/, as: 'wheel' },
            { m: /^Frein$/, as: 'body', keepWheel: false },
            { m: /^Body$/, as: 'paint' },
            { m: /^(Phare_vitre|Phare_optique|Feux_blanc)$/, as: 'drop' },
            { m: /^(Phare|Phare_LED)$/, as: K.HEAD, col: LENS_W },
            { m: /^(Feux_rouge|Feux_stop|Feux_red_reflect)$/, as: K.TAIL, col: LENS_R },
            { m: /^Clignotant$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^Clignotant$/, as: K.IND_R, col: LENS_A },
            { m: /^Feux_r_tro$/, as: 'body' },
            { m: /^(Grille|Grille_2|Grille_3)$/, as: 'body' },
        ],
    },
    corolla: {
        title: 'Toyota Corolla Hybrid 2023', author: 'niev', uid: '9a435c41ed0b46b1aff9735f65105479',
        url: 'https://sketchfab.com/3d-models/toyota-corolla-hybrid-2023-9a435c41ed0b46b1aff9735f65105479', licence: 'CC BY 4.0',
        nose: '-x', rules: [
            { m: /^Rubber_Rough222$/, as: 'tyre' },
            { m: /^black$/, where: ([x, y, z]) => Math.abs(x) > 0.55 && Math.min(Math.hypot(y - 0.33, z + 1.3), Math.hypot(y - 0.33, z - 1.39)) < 0.33, as: 'tyre' },
            { m: /^(grey|Iron_Clean_Distorted)$/, as: 'wheel' },
            { m: /^body$/, as: 'paint' },
            { m: /^lightt$/, as: K.HEAD, col: LENS_W },
            { m: /^(Red_Light|GlassRed1)$/, as: K.TAIL, col: LENS_R },
            { m: /^material$/, where: rear(-1.7), as: K.TAIL, col: LENS_R },
            { m: /^wire_204204204$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^wire_204204204$/, as: K.IND_R, col: LENS_A },
            { m: /^(glasss|Glass_black)$/, as: 'glass' },
        ],
    },
    elantra: {
        title: 'Hyundai Elantra N Line 2021', author: 'niev', uid: 'bb68d162754a495ebdca88b82a42bef3',
        url: 'https://sketchfab.com/3d-models/hyundai-elantra-n-line-2021-bb68d162754a495ebdca88b82a42bef3', licence: 'CC BY 4.0',
        // (the file's materials are all plain grey: the colours are given here)
        nose: '+z', rules: [
            { m: /^tire_mat2$/, as: 'tyre', col: [0.03, 0.03, 0.03] },
            { m: /^(silver|silver_d)$/, as: 'wheel', col: [0.5, 0.52, 0.55] },
            { m: /^brakes1$/, as: 'wheel', col: [0.15, 0.15, 0.15] },
            { m: /^body$/, as: 'paint' },
            { m: /^(o_glass|r_glass)$/, as: 'drop' },
            { m: /^lights$/, as: K.HEAD, col: LENS_W },
            { m: /^r_lights$/, as: K.TAIL, col: LENS_R },
            { m: /^material$/, where: rear(-1.6), as: K.TAIL, col: LENS_R },
            { m: /^material$/, as: 'body', col: [0.3, 0.02, 0.02] },
            { m: /^orange$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^orange$/, as: K.IND_R, col: LENS_A },
            { m: /^(d_glass|vd_glass|glass)$/, as: 'glass' },
            { m: /^chrome$/, as: 'body', col: [0.7, 0.7, 0.72] },
            { m: /^(black_matt|black|interior)$/, as: 'body', col: [0.03, 0.03, 0.03] },
            { m: /^black_shiny$/, as: 'body', col: [0.015, 0.015, 0.015] },
            { m: /^plate$/, as: 'body', col: [0.8, 0.8, 0.8] },
        ],
    },
    malibu: {
        title: '2021 Chevrolet Malibu 2LZ Premier', author: 'twr422', uid: 'c1e8e127ce114b14a166e93100642424',
        url: 'https://sketchfab.com/3d-models/2021-chevrolet-malibu-2lz-premier-c1e8e127ce114b14a166e93100642424', licence: 'CC BY 4.0',
        // (the painted mirror caps stand out to 2.23 m, just over the check: narrowed 3 %)
        nose: '-z', xScale: 0.97, rules: [
            { m: /^template_tyres$/, as: 'tyre' },
            { m: /^(template_woodshiny\.003_9|template_aluminiumbrushed\.005)$/, as: 'wheel' },
            { m: /^template_carpaint\.002$/, as: 'paint' },
            { m: /^(template_lightwarm|template_glassclear__linepattern|template_glassclear\.002|template_glassclear__squarepattern(\.001)?|template_glassclear(\.003)?)$/, where: ([, , z]) => Math.abs(z) > 1.7, as: 'drop' },
            { m: /^template_lightcold$/, as: K.HEAD, col: LENS_W },
            { m: /^template_chrome__linepattern\.005$/, as: K.HEAD, col: LENS_W },
            { m: /^(template_lightred|template_chromered.*)$/, as: K.TAIL, col: LENS_R },
            { m: /^template_chrome__squarepattern$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^template_chrome__squarepattern$/, as: K.IND_R, col: LENS_A },
            { m: /^template_glasstinted/, as: 'glass' },
        ],
    },
    lexusls: {
        title: 'Lexus LS 500 F Sport', author: 'zh.200.c', uid: 'bc240e796ced4190bedf123f77a140e9',
        url: 'https://sketchfab.com/3d-models/lexus-ls-500-f-sport-bc240e796ced4190bedf123f77a140e9', licence: 'CC BY 4.0',
        // (the file has no colours at all: every part is given one here)
        nose: '+z', rules: [
            { m: /^tires$/, where: ([x, y, z]) => Math.abs(x) > 0.5 && Math.min(Math.hypot(y - 0.35, z + 1.41), Math.hypot(y - 0.35, z - 1.63)) < 0.4, as: 'tyre', col: [0.03, 0.03, 0.03] },
            { m: /^(Steel\.001|iron_brushed\.001)$/, as: 'wheel', col: [0.55, 0.56, 0.58] },
            { m: /^brakes$/, as: 'wheel', col: [0.12, 0.12, 0.12] },
            { m: /^Body$/, as: 'paint' },
            { m: /^(Text\.004__0|frontlight_glass|glass_rearlight|RedGlass)$/, as: 'drop' },
            { m: /^frontlight$/, as: K.HEAD, col: LENS_W },
            { m: /^Material\.035$/, as: K.DRL, col: LENS_W },
            { m: /^frontorangelight$/, where: ([x]) => x > 0, as: K.IND_L, col: LENS_A },
            { m: /^frontorangelight$/, as: K.IND_R, col: LENS_A },
            { m: /^(rearlight|rearlight2|rearlight_off|Material\.033)$/, as: K.TAIL, col: LENS_R },
            { m: /^glass\.001$/, as: 'glass' },
            { m: /^(Stainless_Steel\.001|frame|sign_metal|lexus_sign|rear_sign|rear_sign2|mirror)$/, as: 'body', col: [0.6, 0.6, 0.62] },
            { m: /./, as: 'body', col: [0.035, 0.035, 0.035] },
        ],
    },
    m3: {
        title: '2021 BMW M3 Competition (G80)', author: 'supercarmodels', uid: 'a9027a26b7ee4da4b564d939b6c27559',
        url: 'https://sketchfab.com/3d-models/2021-bmw-m3-competition-g80-a9027a26b7ee4da4b564d939b6c27559', licence: 'CC BY 4.0',
        nose: '-z', rules: [
            { m: /^Steeringwheelcarbon11Mtl_24$/, as: 'tyre' },
            { m: /^(Wheelcolor1Mtl|Calliperpaintrl1Mtl|Lugs1Mtl|Union2Mtl|Stem1Mtl_0)$/, as: 'wheel' },
            { m: /^(Merged_materials|Hoodpainttextured1Mtl)$/, as: 'paint' },
            { m: /^(Headlightglass1Mtl|Drl21Mtl_0|Taillightglass21Mtl|Hoodcleartextured1Mtl(_0)?)$/, as: 'drop' },
            { m: /^Drl21Mtl$/, as: K.HEAD, col: LENS_W },
            { m: /^Steeringwheelcarbon11Mtl_1[01]$/, as: K.TAIL, col: LENS_R },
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
};

// the taxi is the same Camry model as the saloon (the game paints it)
CARS.taxi = { ...CARS.saloon };
