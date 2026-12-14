// The settings of the car models made into game bodies by carglb_slim.mjs (round 29).
// Every model here is CC-BY 4.0 (Sketchfab); its credit is in web/assets/cars/CREDITS.md
// and in the game's credits screen (src/ui/credits.js reads CAR_CREDITS below).
//
//   nose:  which way the source's nose points (+z, -z, +x, -x), y up
//   xScale: the width put right where the model is wider or narrower than the real car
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
        nose: '+z', rules: [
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
        nose: '-z', xScale: 0.9, rules: [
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
        nose: '+z', rules: [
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
        nose: '+z', rules: [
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
};

// the taxi is the same Camry model as the saloon (the game paints it)
CARS.taxi = { ...CARS.saloon };
