// Round 26: design sheets for the cars people see most, so that someone who knows cars
// recognises each one at a glance. carprofiles.js gives every model its maker's sizes and
// a body style; a sheet here replaces whatever of that does not match the real car:
//
//   dim, tyre        the exact [length, width, height, wheelbase, front overhang, track] and [tyre radius, width]
//   side view        absolute heights and places in metres from the nose (noseH, cowl, cowlH, roofEnd, deckH,
//                    tailH...; carshape.js), the rakes of the glass (ws, rw), the waist line (beltF, beltR, kick)
//   face, tail       the lamp and grille layout of that model (carface.js: [type, a0, a1, v0, v1, opts])
//   anything else    of the generator's options (haunch, fenderPeak, vents, rim...)
//
// Each sheet was drawn from the published dimensions and the car's well-known design
// features; the notes say what makes that car itself. Shapes are this game's own
// (grown by code); no other game's or maker's models or drawings are used.

const PL = (v = 0.3, w = 0.25) => ['plate', 0, w, v - 0.08, v + 0.08, { c: 1 }];

export const DESIGN = {
    // Chevrolet Camaro SS (2019): low, wide, a chopped glasshouse over a high waist, long flat
    // bonnet with the SS vent, upright blunt nose: slim lamps in a thin band at the top, a big
    // black lower grille crossed by a body-coloured bar with the bow-tie; fat rear haunches; two
    // pairs of wide rectangular tail lamps in a black panel.
    muscle: {
        noseH: 0.83, lean: 0.1, tipH: 0.5, faceK: 0.75, noseR: 0.04, bonnetBow: 0.012,
        cowl: 1.84, cowlH: 0.985, ws: 23.5, roofEnd: 3.22, roofDrop: 0.035, rw: 17, deckH: 1.03, tailH: 1.0, tailLean: 0.09, tailK: 0.75,
        beltF: 0.995, beltR: 1.07, kick: 0.025, cPillar: 0.58, tumble: 32, shoulder: 0.085, haunch: 0.06, haunchF: 0.35, flare: 0.012,
        hdrR: 0.25, roofR: 0.35, stripes: false, lip: true, vents: [[0.5, 0, 0.42, 0.26]], bonnetBulge: 0.02, cornerR: 0.14, bowF: 0.06,
        face: [['gloss', 0, 0.985, 0.78, 0.97, { c: 1 }], ['grille', 0, 0.56, 0.8, 0.93, { c: 1, pat: 'mesh' }],
            ['head', 0.56, 0.97, 0.79, 0.94, { up: 0.025, taper: 0.55, tin: 0.9, eyes: 2 }],
            ['grille', 0, 0.74, 0.1, 0.68, { c: 1, pat: 'hex', hexg: 0.08, tp: 1.04 }], ['body', 0, 0.62, 0.4, 0.48, { c: 1 }], ['badge', 0, 0.075, 0.37, 0.51, { c: 1, round: 0.3 }],
            ['intake', 0.78, 0.98, 0.1, 0.6, { tin: 0.7 }], ['drl', 0.8, 0.84, 0.18, 0.56, { bezel: false }], PL(0.24, 0.22)],
        tail: [['gloss', 0, 0.985, 0.6, 0.97, { c: 1 }], ['tail', 0.44, 0.69, 0.66, 0.9, { d: 3, bezel: 'black' }], ['tail', 0.72, 0.97, 0.66, 0.9, { d: 3, bezel: 'black' }],
            ['rev', 0.48, 0.65, 0.7, 0.75, { bezel: false }], PL(0.38, 0.24), ['black', 0, 0.82, 0.0, 0.2, { c: 1 }]],
    },
    // Ford Mustang GT (2018): a fastback, roof falling in one line from the screen to a short tail;
    // forward-leaning shark nose with a big trapezoid grille; slim swept lamps with three LED bars
    // under each; bonnet with a power dome and two vents; three upright tail bars a side in a black panel.
    mustang: {
        side: [1.86, 1.0, 2.62, 2.92, 1.33, 4.22, 1.03, 1.0],
        noseH: 0.8, lean: 0.06, tipH: 0.68, faceK: 0.9, noseR: 0.03, tailLean: 0.06, tailK: 0.8, bonnetBulge: 0.035,
        beltF: 1.0, beltR: 1.06, kick: 0.03, cPillar: 0.62, tumble: 30, shoulder: 0.08, haunch: 0.05, haunchF: 0.3, hdrR: 0.4, roofR: 0.5,
        tail: 'tri', vents: [[0.48, 0.28, 0.16, 0.3], [0.48, -0.28, 0.16, 0.3]],
        face: [['grille', 0, 0.62, 0.26, 0.97, { c: 1, pat: 'hex', tp: 1.12, round: 0.12, frame: 'gloss', fw: 0.01 }], ['badge', 0, 0.09, 0.56, 0.7, { c: 1, round: 0.6 }],
            ['head', 0.6, 0.98, 0.8, 0.97, { up: 0.03, taper: 0.45, tin: 0.9, eyes: 2 }], ['drl', 0.6, 0.78, 0.68, 0.78, { n: 3, gap: 0.45, sx: 0.03, bezel: false }],
            ['intake', 0.68, 0.97, 0.08, 0.34, { tin: 0.6 }], ['black', 0, 0.62, 0.02, 0.2, { c: 1 }], PL(0.38)],
    },
    // Dodge Challenger R/T (2019): long straight-edged body; four round lamps set deep in a grille
    // right across; the bonnet's raised centre with a scoop; a crisp waist that kicks up over the
    // rear wheel; one ring of light right across the tail round a dark centre.
    challenger: {
        side: [2.05, 1.06, 2.76, 3.45, 1.42, 4.35, 1.08, 1.05],
        noseH: 0.9, lean: 0.05, tipH: 0.78, faceK: 0.85, noseR: 0.03, tailLean: 0.05, tailK: 0.85, tumble: 24, shoulder: 0.05,
        beltF: 1.06, beltR: 1.07, kick: 0.04, cPillar: 0.66, haunch: 0.03, hdrR: 0.25, roofR: 0.3, crease: true, cornerR: 0.1, bowF: 0.04, bowR: 0.03, stripes: false, lip: false,
        face: [['gloss', 0, 0.985, 0.56, 0.97, { c: 1 }], ['grille', 0, 0.97, 0.6, 0.94, { c: 1, pat: 'mesh' }], ['head', 0.76, 0.95, 0.63, 0.92, { r: 1, d: 3, bezel: 'chrome', fw: 0.012 }], ['main', 0.52, 0.71, 0.63, 0.92, { r: 1, d: 3, bezel: 'chrome', fw: 0.012 }],
            ['badge', 0, 0.12, 0.72, 0.82, { c: 1 }], ['grille', 0, 0.72, 0.06, 0.38, { c: 1, pat: 'mesh', round: 0.2 }], ['ind', 0.8, 0.96, 0.12, 0.3, {}], PL(0.24)],
        tail: [['tail', 0, 0.985, 0.62, 0.97, { c: 1, d: 3, bezel: 'black' }], ['gloss', 0, 0.9, 0.7, 0.9, { c: 1, top: 1 }], ['script', 0, 0.22, 0.76, 0.84, { c: 1, text: 'make', top: 1 }], ['rev', 0.5, 0.62, 0.72, 0.8, { bezel: false }],
            PL(0.36), ['black', 0, 0.82, 0.0, 0.2, { c: 1 }]],
    },
    // Dodge Charger R/T (2019): a long four-door with a fastback-like roof and a high tail; a wide
    // low grille in a black surround with slim lamps at its ends; the "racetrack" of light right
    // round the tail.
    charger: {
        side: [1.86, 1.02, 2.6, 3.5, 1.43, 4.48, 1.07, 1.04],
        noseH: 0.84, lean: 0.08, tipH: 0.62, faceK: 0.8, noseR: 0.04, tailLean: 0.06, tailK: 0.8, tumble: 24, shoulder: 0.06,
        beltF: 1.02, beltR: 1.07, kick: 0.02, cPillar: 0.6, haunch: 0.035, hdrR: 0.3, roofR: 0.45, cornerR: 0.12, bowF: 0.05,
        face: [['gloss', 0, 0.985, 0.6, 0.96, { c: 1 }], ['grille', 0, 0.66, 0.62, 0.93, { c: 1, pat: 'mesh', frame: 'gloss' }], ['head', 0.64, 0.98, 0.7, 0.94, { taper: 0.75, eyes: 2 }], ['drl', 0.66, 0.97, 0.66, 0.7, { bezel: false }],
            ['badge', 0, 0.08, 0.74, 0.82, { c: 1 }], ['grille', 0, 0.74, 0.06, 0.42, { c: 1, pat: 'mesh', tp: 0.9 }], ['fog', 0.78, 0.94, 0.14, 0.3, { round: 0.5 }], PL(0.24)],
        tail: [['tail', 0, 0.985, 0.66, 0.96, { c: 1, d: 3, bezel: 'black' }], ['gloss', 0, 0.92, 0.72, 0.9, { c: 1, top: 1 }], ['rev', 0.54, 0.66, 0.74, 0.86, { bezel: false }], PL(0.38), ['black', 0, 0.82, 0.0, 0.2, { c: 1 }]],
    },
    // Chevrolet Corvette Stingray (2020): mid-engine; cab well forward, a long low engine deck
    // falling to a tall square tail; sharp lamps swept up into the wings; big intakes in the
    // doors' trailing edge; angular twin tail lamps; four tailpipes in two pairs.
    corvette: {
        side: [1.45, 0.86, 2.28, 2.78, 1.2, 4.05, 1.0, 0.99],
        noseH: 0.66, lean: 0.34, tipH: 0.36, faceK: 0.55, tailLean: 0.06, tailK: 0.85, tumble: 30, haunch: 0.06, intakeH: 0.34, intakeLen: 0.55, wing: false, lip: true,
        face: [['head', 0.5, 0.97, 0.78, 1.0, { up: 0.08, taper: 0.35, tin: 0.9, eyes: 2 }], ['drl', 0.5, 0.92, 0.72, 0.76, { up: 0.07, bezel: false }],
            ['intake', 0, 0.42, 0.06, 0.5, { c: 1, pat: 'mesh', tp: 0.85 }], ['intake', 0.5, 0.96, 0.06, 0.6, { tin: 0.55, pat: 'mesh' }], ['badge', 0, 0.06, 0.82, 0.92, { c: 1 }], PL(0.3, 0.22)],
        tail: [['gloss', 0, 0.985, 0.66, 0.96, { c: 1 }], ['tail', 0.42, 0.66, 0.74, 0.92, { sx: -0.05, tin: 0.7, d: 3, bezel: false }], ['tail', 0.7, 0.98, 0.72, 0.94, { sx: -0.06, tin: 0.6, d: 3, bezel: false }],
            ['grille', 0.5, 0.97, 0.22, 0.6, { pat: 'hex' }], PL(0.46, 0.22), ['black', 0, 0.85, 0, 0.24, { c: 1 }]],
    },
    // Porsche 911 Carrera S (992): the flyline, one curve from the screen to the tail; upright oval
    // lamps on raised wings with a low bonnet between; wide rear haunches; a light bar right across
    // the tail with the louvred engine grille above it.
    p911: {
        side: [1.42, 0.88, 2.16, 2.58, 1.26, 3.95, 0.96, 0.9],
        noseH: 0.62, haunch: 0.085, fenderPeak: 0.13,
        face: [['head', 0.6, 0.92, 0.84, 1.34, { round: 0.95, d: 3, eyes: 1, eyeR: 0.3, bezel: false }], ['intake', 0.4, 0.95, 0.06, 0.44, { tin: 0.8, round: 0.3 }], ['intake', 0, 0.32, 0.06, 0.32, { c: 1 }],
            ['drl', 0.56, 0.92, 0.5, 0.54, { bezel: false }], ['badge', 0, 0.06, 0.86, 0.96, { c: 1 }], PL(0.56, 0.24)],
    },
    // Toyota Camry (2018): low wide stance, a slim upper grille between narrow swept lamps over a very
    // big lower grille of horizontal bars; a fast rear screen; slim lamps that wrap the tail.
    saloon: {
        side: [1.74, 0.99, 2.48, 3.22, 1.41, 4.22, 1.04, 1.02],
        noseH: 0.78, lean: 0.12, tipH: 0.56, faceK: 0.75, tumble: 24, beltF: 0.99, beltR: 1.04, kick: 0.015, cPillar: 0.46, hdrR: 0.3, roofR: 0.45,
        tail: [['tail', 0.42, 0.99, 0.74, 0.95, { up: 0.02, tin: 0.45, d: 3 }], ['rind', 0.8, 0.97, 0.76, 0.81, { up: 0.02, bezel: false }], ['chrome', 0, 0.4, 0.86, 0.89, { c: 1 }], ['badge', 0, 0.06, 0.76, 0.86, { c: 1, round: 1 }], PL(0.5, 0.26), ['black', 0, 0.66, 0.0, 0.12, { c: 1 }]],
    },
    taxi: { like: 'saloon' },
    // Honda Civic (2022): long low bonnet, the screen pushed back, a long fastback-like rear roof;
    // a black band right across the nose with the slim lamps at its ends; hexagon mesh grilles; slim
    // horizontal tail lamps running onto the boot lid.
    civic: {
        side: [1.72, 0.96, 2.64, 3.12, 1.385, 4.22, 1.02, 1.0],
        noseH: 0.74, lean: 0.14, tipH: 0.52, faceK: 0.8, tumble: 22, beltF: 0.96, beltR: 0.995, cPillar: 0.5, hdrR: 0.3, roofR: 0.55, crease: true,
        face: [['gloss', 0, 0.985, 0.64, 0.97, { c: 1 }], ['grille', 0, 0.58, 0.66, 0.93, { c: 1, pat: 'hex' }], ['head', 0.58, 0.98, 0.78, 0.96, { up: 0.02, taper: 0.6, eyes: 2 }], ['drl', 0.6, 0.97, 0.74, 0.77, { up: 0.02, bezel: false }],
            ['badge', 0, 0.05, 0.8, 0.9, { c: 1 }], ['grille', 0, 0.6, 0.08, 0.42, { c: 1, pat: 'hex', tp: 0.9 }], ['intake', 0.68, 0.95, 0.1, 0.42, { tin: 0.55 }], PL(0.26)],
        tail: [['tail', 0.34, 0.99, 0.8, 0.94, { up: 0.025, tin: 0.6, d: 3 }], ['rind', 0.6, 0.95, 0.75, 0.78, { up: 0.02, bezel: false }], ['badge', 0, 0.05, 0.8, 0.9, { c: 1 }], PL(0.5, 0.25), ['black', 0, 0.8, 0.0, 0.14, { c: 1 }]],
    },
    // Volkswagen Golf (2020, Mk8): a two-box hatch; slim lamps joined by a light strip across the
    // nose over a narrow slot; the thick C-pillar leaning forward; horizontal lamps across the hatch.
    hatch: {
        side: [1.38, 0.98, 2.15, 3.62, 1.41, 4.0, 1.0, 0.97],
        noseH: 0.76, lean: 0.12, tipH: 0.54, faceK: 0.78, cPillar: 0.8, kick: 0.03, beltF: 0.98, beltR: 1.04, hdrR: 0.3, roofR: 0.3,
        tail: [['tail', 0.3, 0.99, 0.74, 0.96, { tin: 0.55, d: 3, on: 'boot' }], ['rind', 0.7, 0.96, 0.76, 0.8, { bezel: false }], ['badge', 0, 0.08, 0.7, 0.86, { c: 1, round: 1 }], ['script', 0, 0.16, 0.6, 0.66, { c: 1 }], PL(0.38, 0.27), ['black', 0, 0.75, 0.0, 0.16, { c: 1 }], ['brake', 0, 0.22, 1.9, 1.94, { c: 1, bezel: false }]],
    },
    // Tesla Model 3 (2020): no grille, a smooth low nose, the screen far forward over a short bonnet, one
    // glass roof running to a short boot; narrow lamps with a swept outer end; lamps on the tail's corners.
    model3: {
        side: [1.4, 0.9, 2.42, 3.05, 1.42, 4.26, 1.05, 1.03],
        noseH: 0.7, lean: 0.2, tipH: 0.46, faceK: 0.55, tumble: 26, beltF: 0.92, beltR: 1.0, kick: 0.02, cPillar: 0.5, hdrR: 0.5, roofR: 0.7,
        face: [['head', 0.5, 0.97, 0.8, 0.97, { up: 0.05, taper: 0.38, tin: 0.8, eyes: 2 }], ['drl', 0.54, 0.92, 0.77, 0.79, { up: 0.05, bezel: false }], ['badge', 0, 0.05, 0.8, 0.9, { c: 1 }], ['intake', 0, 0.62, 0.05, 0.2, { c: 1 }], ['fog', 0.78, 0.94, 0.22, 0.3, { bezel: false }], PL(0.42)],
        tail: [['tail', 0.44, 0.99, 0.78, 0.96, { up: 0.015, tin: 0.6, d: 3 }], ['tail', 0.3, 0.44, 0.84, 0.94, { d: 3, on: 'boot' }], ['rev', 0.5, 0.64, 0.8, 0.84, { bezel: false }], ['script', 0, 0.2, 0.66, 0.72, { c: 1, text: 'make' }], PL(0.5, 0.25), ['black', 0, 0.75, 0.0, 0.14, { c: 1 }]],
    },
    // Tesla Model Y (2021): the Model 3's face and roof made taller and turned into a hatch.
    modely: {
        side: [1.42, 0.97, 2.46, 3.3, 1.6, 4.45, 1.1, 1.07],
        noseH: 0.8, lean: 0.2, tipH: 0.52, faceK: 0.55, cPillar: 0.45, hdrR: 0.5, roofR: 0.7, rails: false,
        face: [['head', 0.5, 0.97, 0.8, 0.97, { up: 0.05, taper: 0.38, tin: 0.8, eyes: 2 }], ['drl', 0.54, 0.92, 0.77, 0.79, { up: 0.05, bezel: false }], ['badge', 0, 0.05, 0.8, 0.9, { c: 1 }], ['intake', 0, 0.62, 0.05, 0.2, { c: 1 }], ['fog', 0.78, 0.94, 0.22, 0.3, { bezel: false }], PL(0.42)],
        tail: [['tail', 0.44, 0.99, 0.82, 0.98, { up: 0.015, tin: 0.6, d: 3 }], ['tail', 0.3, 0.44, 0.86, 0.95, { d: 3, on: 'boot' }], ['script', 0, 0.2, 0.7, 0.76, { c: 1, text: 'make' }], PL(0.52, 0.25), ['black', 0, 0.9, 0.0, 0.26, { c: 1 }]],
    },
    // Ford Police Interceptor (2013, the Taurus-based car): high waist, small windows, tall blunt nose with a
    // big trapezoid grille of three bars; push bar; steel wheels.
    police: {
        side: [1.94, 1.08, 2.76, 3.55, 1.51, 4.48, 1.13, 1.1],
        noseH: 0.94, lean: 0.12, tipH: 0.66, faceK: 0.8, tumble: 22, beltF: 1.08, beltR: 1.13, cPillar: 0.5, hdrR: 0.3, roofR: 0.4, bullbar: true,
        face: [['grille', 0, 0.56, 0.3, 0.95, { c: 1, pat: 'bars', tp: 1.14, frame: 'chrome', fw: 0.012 }], ['chrome', 0, 0.52, 0.56, 0.6, { c: 1 }], ['chrome', 0, 0.54, 0.75, 0.79, { c: 1 }], ['badge', 0, 0.09, 0.64, 0.74, { c: 1, round: 1 }],
            ['head', 0.58, 0.98, 0.72, 0.95, { up: 0.03, taper: 0.55, eyes: 2 }], ['intake', 0.66, 0.96, 0.1, 0.36, { tin: 0.6 }], ['black', 0, 0.6, 0.04, 0.22, { c: 1 }], PL(0.18)],
    },
    // Jeep Grand Cherokee (2022): a long upright SUV; very slim lamps in line with a low wide seven-slot
    // grille; black pillars under a "floating" roof; slim tail lamps across the corners.
    suv: {
        side: [1.6, 1.15, 2.6, 4.46, 1.76, 4.88, 1.2, 1.17],
        noseH: 1.06, lean: 0.08, tipH: 0.7, faceK: 0.8, tumble: 14, beltF: 1.15, beltR: 1.2, cPillar: 0.3, pillarPaint: false,
        tail: [['tail', 0.52, 0.99, 0.84, 0.94, { tin: 0.8, d: 3 }], ['tail', 0.3, 0.52, 0.86, 0.92, { d: 3, on: 'boot' }], ['rev', 0.6, 0.76, 0.8, 0.83, { bezel: false }], ['badge', 0, 0.08, 0.74, 0.84, { c: 1 }], PL(0.6, 0.24), ['black', 0, 0.9, 0.0, 0.26, { c: 1 }], ['chrome', 0, 0.5, 0.02, 0.06, { c: 1 }]],
    },
    policecharger: { like: 'charger' },
    // Ford F-150 (2021): a tall flat bonnet, a big grille of two broad bars, lamps framed by a C of light
    // on their outer side, a chrome bumper; tall stacked tail lamps.
    pickup: {
        cowl: 1.78, cowlH: 1.36, ws: 37, roofEnd: 3.56, noseH: 1.24, lean: 0.05, tipH: 0.82, faceK: 0.85, tumble: 12, beltF: 1.38, beltR: 1.4, hdrR: 0.1, roofR: 0.08, bowF: 0.04, cornerR: 0.1,
        face: [['grille', 0, 0.64, 0.4, 0.98, { c: 1, pat: 'bars', frame: 'chrome', fw: 0.025 }], ['chrome', 0, 0.62, 0.62, 0.68, { c: 1 }], ['chrome', 0, 0.62, 0.8, 0.86, { c: 1 }], ['badge', 0, 0.1, 0.69, 0.79, { c: 1, round: 1 }],
            ['head', 0.65, 0.99, 0.6, 0.97, { eyes: 2, eyeR: 0.2 }], ['drl', 0.66, 0.99, 0.93, 0.965, { bezel: false }], ['drl', 0.95, 0.99, 0.6, 0.96, { bezel: false }], ['drl', 0.66, 0.99, 0.6, 0.635, { bezel: false }],
            ['fog', 0.72, 0.9, 0.12, 0.24, {}], PL(0.22, 0.2)],
    },
    // Chevrolet Silverado (2019): a towering grille crossed right across by a broad chrome bar with the
    // bow-tie, which runs out into slim lamps above; the main lamps sit low in the bumper's corners.
    silverado: {
        cowl: 1.8, cowlH: 1.32, ws: 36, noseH: 1.22, lean: 0.05, tipH: 0.8, faceK: 0.85, tumble: 12, hdrR: 0.1, roofR: 0.08, bowF: 0.04, cornerR: 0.1,
        face: [['grille', 0, 0.66, 0.34, 0.98, { c: 1, pat: 'mesh', frame: 'chrome', fw: 0.02 }], ['chrome', 0, 0.99, 0.66, 0.76, { c: 1 }], ['badge', 0, 0.11, 0.645, 0.775, { c: 1 }],
            ['drl', 0.66, 0.99, 0.82, 0.96, { taper: 0.6, bezel: 'black', d: 2 }], ['head', 0.7, 0.99, 0.42, 0.62, { eyes: 2 }], ['fog', 0.74, 0.92, 0.12, 0.22, {}], PL(0.2, 0.2)],
    },
    // Chevrolet Tahoe (2021): a tall slab-sided box; slim lamps high beside a big grille with a chrome
    // bar, a light pipe running down each corner of the nose; tall lamps up the rear corners.
    tahoe: {
        cowl: 1.72, cowlH: 1.3, ws: 38, noseH: 1.2, lean: 0.05, tipH: 0.78, faceK: 0.85, tumble: 12, beltF: 1.3, beltR: 1.33, cPillar: 0.22, pillarPaint: false,
        face: [['grille', 0, 0.64, 0.3, 0.97, { c: 1, pat: 'mesh', frame: 'chrome', fw: 0.02 }], ['chrome', 0, 0.62, 0.7, 0.76, { c: 1 }], ['badge', 0, 0.1, 0.66, 0.8, { c: 1 }],
            ['head', 0.65, 0.98, 0.8, 0.96, { taper: 0.8, eyes: 2 }], ['drl', 0.92, 0.985, 0.3, 0.8, { bezel: false }], ['black', 0, 0.9, 0.02, 0.22, { c: 1 }], PL(0.2, 0.2)],
    },
    policetahoe: { like: 'tahoe' },
    // Toyota Prius (2023): a low sleek wedge, a screen raked almost flat into one long falling roof;
    // the "hammerhead" nose with thin lamps and a slim strip over them; one bar of light across the tail.
    prius: {
        side: [1.26, 0.88, 2.46, 2.78, 1.41, 4.4, 1.06, 1.03],
        noseH: 0.68, lean: 0.22, tipH: 0.42, faceK: 0.55, tumble: 26, beltF: 0.9, beltR: 1.0, kick: 0.03, cPillar: 0.62, hdrR: 0.5, roofR: 0.7,
        face: [['head', 0.55, 0.97, 0.82, 0.95, { up: 0.04, taper: 0.5, eyes: 2 }], ['drl', 0.5, 0.98, 0.955, 0.985, { up: 0.04, bezel: false }], ['badge', 0, 0.05, 0.8, 0.9, { c: 1 }], ['intake', 0, 0.74, 0.05, 0.34, { c: 1, tp: 1.06, pat: 'mesh' }], PL(0.5)],
        tail: [['tail', 0, 0.985, 0.84, 0.9, { c: 1, d: 3 }], ['tail', 0.7, 0.99, 0.78, 0.92, { d: 3, tin: 0.6 }], ['script', 0, 0.18, 0.68, 0.74, { c: 1 }], PL(0.46, 0.25), ['black', 0, 0.84, 0.0, 0.2, { c: 1 }]],
    },
    // Toyota RAV4 (2019): squared, rugged; slim angular lamps high up, a slot between them, a big
    // eight-sided lower grille; black cladding round squared-off arches.
    rav4: {
        side: [1.5, 1.08, 2.42, 4.15, 1.66, 4.5, 1.12, 1.1],
        noseH: 1.0, lean: 0.07, tipH: 0.66, faceK: 0.85, tumble: 15, beltF: 1.1, beltR: 1.16, kick: 0.02, cPillar: 0.3, hardEdge: true, cornerR: 0.12,
        face: [['head', 0.5, 0.98, 0.8, 0.96, { up: 0.025, taper: 0.6, eyes: 2 }], ['grille', 0, 0.5, 0.82, 0.93, { c: 1, pat: 'bars' }], ['badge', 0, 0.06, 0.82, 0.93, { c: 1, round: 1 }],
            ['grille', 0, 0.66, 0.12, 0.7, { c: 1, pat: 'hex', hexg: 0.22 }], ['black', 0, 0.985, 0.0, 0.14, { c: 1 }], ['fog', 0.76, 0.92, 0.2, 0.32, { bezel: false }], PL(0.38, 0.22)],
        tail: [['tail', 0.6, 0.99, 0.78, 1.0, { tin: 0.75, d: 3 }], ['tail', 0.44, 0.6, 0.84, 0.94, { d: 3, on: 'boot' }], ['badge', 0, 0.06, 0.74, 0.84, { c: 1, round: 1 }], PL(0.58, 0.24), ['black', 0, 0.92, 0.0, 0.3, { c: 1 }]],
    },
    // Toyota Corolla (2020): narrow swept lamps, a thin slot of grille, a wide lower grille broader
    // at the bottom, intakes in the corners.
    corolla: {
        side: [1.7, 0.98, 2.47, 3.15, 1.41, 4.1, 1.04, 1.02], noseH: 0.76, lean: 0.13, tipH: 0.52, faceK: 0.75, cPillar: 0.44,
        face: [['head', 0.48, 0.98, 0.8, 0.96, { up: 0.04, taper: 0.4, eyes: 2 }], ['drl', 0.52, 0.94, 0.76, 0.785, { up: 0.04, bezel: false }], ['grille', 0, 0.46, 0.84, 0.93, { c: 1 }], ['badge', 0, 0.06, 0.82, 0.94, { c: 1, round: 1 }],
            ['grille', 0, 0.74, 0.06, 0.6, { c: 1, pat: 'mesh', tp: 0.78 }], ['intake', 0.78, 0.96, 0.12, 0.5, { tin: 0.5 }], PL(0.3)],
    },
    // Honda Accord (2023): long and low with a fastback-like rear; a broad upright grille of fine mesh
    // in a gloss frame, slim lamps along its top corners; one bar of light across the tail.
    accord: {
        side: [1.78, 0.98, 2.62, 3.25, 1.42, 4.42, 1.04, 1.02], noseH: 0.78, lean: 0.11, tipH: 0.58, faceK: 0.8, cPillar: 0.5, tumble: 22,
        face: [['grille', 0, 0.62, 0.3, 0.96, { c: 1, pat: 'mesh', tp: 1.06, round: 0.12, frame: 'gloss', fw: 0.012 }], ['badge', 0, 0.06, 0.74, 0.84, { c: 1 }], ['head', 0.62, 0.99, 0.8, 0.96, { taper: 0.6, eyes: 2 }],
            ['drl', 0.62, 0.98, 0.77, 0.795, { bezel: false }], ['intake', 0.7, 0.95, 0.1, 0.34, { tin: 0.6 }], PL(0.24)],
    },
    // Ford Explorer (2020) and its police version: a broad trapezoid grille with chrome bars, lamps
    // pulled back along the wings, a floating roof over black pillars.
    explorer: {
        side: [1.62, 1.12, 2.55, 4.6, 1.75, 4.95, 1.18, 1.15], noseH: 1.04, lean: 0.07, tipH: 0.68, faceK: 0.85, tumble: 14, beltF: 1.12, beltR: 1.2, kick: 0.02, cPillar: 0.32, pillarPaint: false,
        face: [['grille', 0, 0.6, 0.36, 0.96, { c: 1, pat: 'bars', tp: 1.12, frame: 'chrome', fw: 0.015 }], ['chrome', 0, 0.57, 0.62, 0.66, { c: 1 }], ['badge', 0, 0.09, 0.68, 0.78, { c: 1, round: 1 }],
            ['head', 0.6, 0.99, 0.76, 0.95, { up: 0.025, taper: 0.55, eyes: 2 }], ['drl', 0.62, 0.98, 0.73, 0.755, { up: 0.02, bezel: false }], ['black', 0, 0.9, 0.02, 0.28, { c: 1 }], ['fog', 0.74, 0.92, 0.12, 0.24, {}], PL(0.18, 0.21)],
        tail: [['tail', 0.5, 0.99, 0.86, 0.96, { tin: 0.8, d: 3 }], ['tail', 0.3, 0.5, 0.88, 0.94, { d: 3, on: 'boot' }], ['chrome', 0, 0.3, 0.88, 0.92, { c: 1 }], PL(0.62, 0.24), ['black', 0, 0.9, 0.0, 0.26, { c: 1 }]],
    },
    policesuv: { like: 'explorer', bullbar: true },
    // Subaru Outback (2020): a raised estate; the six-sided grille crossed by the chrome wing bar, lamps
    // with a C of light; heavy black cladding; long roof with rails.
    outback: {
        side: [1.6, 1.1, 2.45, 4.35, 1.62, 4.7, 1.12, 1.1], noseH: 0.94, lean: 0.1, tipH: 0.62, faceK: 0.8, cPillar: 0.3,
        face: [['grille', 0, 0.5, 0.42, 0.95, { c: 1, pat: 'mesh', hexg: 0.26, frame: 'chrome', fw: 0.014 }], ['chrome', 0, 0.62, 0.66, 0.71, { c: 1 }], ['badge', 0, 0.1, 0.63, 0.74, { c: 1, round: 1 }],
            ['head', 0.52, 0.98, 0.74, 0.95, { up: 0.03, taper: 0.7, eyes: 2 }], ['drl', 0.94, 0.98, 0.74, 0.95, { bezel: false }], ['black', 0, 0.985, 0.0, 0.34, { c: 1 }], ['fog', 0.74, 0.92, 0.12, 0.24, {}], PL(0.22, 0.21)],
    },
    // Ford F-250 Super Duty (2020): a towering box of a nose, a grille of three heavy bars, big lamps
    // framed by a C of light.
    f250: {
        cowl: 1.82, cowlH: 1.44, ws: 40, noseH: 1.32, lean: 0.04, tipH: 0.86, faceK: 0.85, tumble: 10, hdrR: 0.1, roofR: 0.08, bowF: 0.03, cornerR: 0.08,
        face: [['grille', 0, 0.64, 0.36, 0.98, { c: 1, pat: 'bars', frame: 'chrome', fw: 0.035 }], ['chrome', 0, 0.62, 0.56, 0.62, { c: 1 }], ['chrome', 0, 0.62, 0.72, 0.78, { c: 1 }], ['chrome', 0, 0.62, 0.86, 0.92, { c: 1 }], ['badge', 0, 0.1, 0.62, 0.72, { c: 1, round: 1 }],
            ['head', 0.66, 0.99, 0.56, 0.97, { eyes: 2, eyeR: 0.2 }], ['drl', 0.66, 0.99, 0.935, 0.965, { bezel: false }], ['drl', 0.95, 0.99, 0.56, 0.96, { bezel: false }], ['drl', 0.66, 0.99, 0.56, 0.59, { bezel: false }], ['fog', 0.72, 0.9, 0.12, 0.22, {}], PL(0.2, 0.2)],
    },
    // Nissan GT-R (2017): the V-shaped grille wider at the top, boomerang lamps, vents in the corners;
    // a chunky roof with a sharp kink to the C-pillar; four round tail lamps; a body-coloured wing.
    gtr: {
        side: [1.76, 1.0, 2.5, 3.1, 1.33, 4.25, 1.06, 1.03], noseH: 0.8, lean: 0.1, tipH: 0.56, faceK: 0.8, cPillar: 0.55, haunch: 0.04, wing: 'low',
        face: [['grille', 0, 0.5, 0.2, 0.9, { c: 1, pat: 'mesh', tp: 1.25, frame: 'chrome', fw: 0.014 }], ['badge', 0, 0.07, 0.74, 0.84, { c: 1, round: 1 }], ['head', 0.55, 0.98, 0.74, 0.96, { up: 0.05, taper: 0.5, eyes: 3 }],
            ['intake', 0.6, 0.96, 0.08, 0.5, { tin: 0.55, pat: 'mesh' }], ['drl', 0.62, 0.9, 0.56, 0.6, { bezel: false }], PL(0.12, 0.2)],
    },
    // Lamborghini Aventador (2012): the low wedge, no tall wing (the spoiler sits in the tail).
    super: { wing: false, lip: true },
    // Ford Crown Victoria (2008) and its yellow cab: a long body-on-frame saloon, upright formal roof,
    // chrome egg-crate grille between square lamps, a long flat boot.
    crownvic: { side: [2.05, 1.0, 2.72, 3.76, 1.41, 4.36, 1.05, 1.02], noseH: 0.84, lean: 0.06, tipH: 0.6, faceK: 0.85, cPillar: 0.4, beltF: 1.0, beltR: 1.03 },
    taxicv: { like: 'crownvic' },
    // Tesla Model S (2021): a long smooth liftback, the screen far forward, no grille, slim lamps.
    models: {
        side: [1.55, 0.92, 2.5, 3.28, 1.42, 4.45, 1.04, 1.02], noseH: 0.7, lean: 0.22, tipH: 0.46, faceK: 0.55, tumble: 25, cPillar: 0.5, hdrR: 0.5, roofR: 0.7, boot: 'hatch',
        face: [['head', 0.5, 0.97, 0.8, 0.97, { up: 0.05, taper: 0.38, tin: 0.8, eyes: 2 }], ['drl', 0.54, 0.92, 0.77, 0.79, { up: 0.05, bezel: false }], ['badge', 0, 0.05, 0.8, 0.9, { c: 1 }], ['intake', 0, 0.62, 0.05, 0.2, { c: 1 }], PL(0.42)],
    },
    // BMW 530i (2021): long bonnet, the kink in the rear side window, twin kidneys, lamps touching them.
    bmw5: { side: [1.86, 1.0, 2.62, 3.45, 1.45, 4.36, 1.06, 1.04], noseH: 0.8, lean: 0.1, tipH: 0.6, faceK: 0.8, cPillar: 0.42, kick: 0.04 },
    // Mercedes-Benz E 350 (2021): a soft flowing saloon, the star in a wide grille, a short boot.
    eclass: { side: [1.82, 0.99, 2.6, 3.36, 1.44, 4.3, 1.05, 1.03], noseH: 0.78, lean: 0.12, tipH: 0.58, faceK: 0.8, cPillar: 0.44, hdrR: 0.4, roofR: 0.6 },
    // BMW M3 (2021): the tall upright kidneys, a muscular low saloon with flared arches.
    m3: { side: [1.8, 0.98, 2.56, 3.3, 1.4, 4.26, 1.05, 1.03], noseH: 0.78, lean: 0.1, tipH: 0.56, faceK: 0.8, cPillar: 0.42, kick: 0.035, flare: 0.03 },
    // Nissan Altima (2020): the chrome V round a wide grille, boomerang lamps, a black C-pillar under a floating roof.
    altima: {
        side: [1.76, 0.98, 2.55, 3.26, 1.41, 4.3, 1.03, 1.01], noseH: 0.76, lean: 0.12, tipH: 0.56, faceK: 0.8, cPillar: 0.46, pillarPaint: false,
        face: [['grille', 0, 0.5, 0.24, 0.94, { c: 1, pat: 'mesh', tp: 1.24, frame: 'chrome', fw: 0.02 }], ['badge', 0, 0.07, 0.8, 0.9, { c: 1, round: 1 }], ['head', 0.5, 0.98, 0.76, 0.96, { up: 0.05, taper: 0.45, eyes: 2 }],
            ['drl', 0.54, 0.95, 0.72, 0.745, { up: 0.05, bezel: false }], ['intake', 0.66, 0.95, 0.1, 0.4, { tin: 0.5 }], PL(0.18)],
    },
    // Honda CR-V (2023): an upright box, a big near-rectangular grille of mesh with slim lamps at its top corners.
    crv: {
        side: [1.56, 1.08, 2.46, 4.22, 1.65, 4.56, 1.12, 1.1], noseH: 1.0, lean: 0.07, tipH: 0.68, faceK: 0.85, tumble: 15, cPillar: 0.3, hardEdge: true,
        face: [['grille', 0, 0.56, 0.4, 0.95, { c: 1, pat: 'mesh', frame: 'gloss', fw: 0.012, round: 0.08 }], ['badge', 0, 0.06, 0.74, 0.84, { c: 1 }], ['head', 0.56, 0.99, 0.8, 0.95, { taper: 0.7, eyes: 2 }],
            ['black', 0, 0.985, 0.0, 0.3, { c: 1 }], ['fog', 0.74, 0.92, 0.16, 0.26, {}], PL(0.2, 0.21)],
    },
    // Ford Transit (2020): a short sloping bonnet under a tall raked screen; a big trapezoid grille of
    // three bars, lamps that sweep up the wings towards the screen; black bumpers.
    van: {
        face: [['grille', 0, 0.6, 0.44, 0.92, { c: 1, pat: 'bars', tp: 0.86, frame: 'black', fw: 0.02 }], ['chrome', 0, 0.56, 0.58, 0.62, { c: 1 }], ['chrome', 0, 0.58, 0.74, 0.78, { c: 1 }], ['badge', 0, 0.1, 0.64, 0.74, { c: 1, round: 1 }],
            ['head', 0.6, 0.99, 0.7, 1.04, { up: 0.12, taper: 0.65, eyes: 2 }], ['black', 0, 0.985, 0.02, 0.4, { c: 1 }], ['grille', 0, 0.5, 0.1, 0.32, { c: 1, pat: 'mesh' }], ['fog', 0.72, 0.9, 0.18, 0.28, {}], PL(0.42, 0.22)],
    },
    // Ram 1500 (2019): a tall nose with the maker's name across a wide split grille, square lamps
    // with a frame of light; a tailgate with the name in big letters.
    ram: {
        cowl: 1.8, cowlH: 1.36, ws: 37, noseH: 1.24, lean: 0.06, tipH: 0.82, faceK: 0.85, tumble: 12, hdrR: 0.1, roofR: 0.08, bowF: 0.05, cornerR: 0.12,
        face: [['grille', 0, 0.62, 0.42, 0.98, { c: 1, pat: 'mesh', frame: 'chrome', fw: 0.03, hexg: 0.08 }], ['chrome', 0, 0.6, 0.64, 0.8, { c: 1 }], ['script', 0, 0.22, 0.66, 0.78, { c: 1, text: 'make' }],
            ['head', 0.64, 0.99, 0.62, 0.96, { taper: 0.85, eyes: 2 }], ['drl', 0.66, 0.98, 0.93, 0.955, { bezel: false }], ['drl', 0.66, 0.7, 0.64, 0.95, { bezel: false }], ['fog', 0.7, 0.9, 0.14, 0.26, {}], PL(0.2, 0.2)],
        tail: [['tail', 0.86, 0.995, 0.5, 0.98, { d: 3 }], ['rev', 0.88, 0.98, 0.7, 0.78, { bezel: false }], ['script', 0, 0.4, 0.6, 0.78, { c: 1, text: 'make' }], PL(0.22, 0.2)],
    },
    // Toyota Tacoma (2018): a mid-size pickup with a big six-sided grille in black, lamps swept up at
    // their outer ends, a bulging bonnet and wide black-clad arches.
    tacoma: { cowl: 1.72, cowlH: 1.24, ws: 35, noseH: 1.12, lean: 0.08, tipH: 0.74, faceK: 0.8, bonnetBulge: 0.03 },
    // ---- faces only (round 26): models that wore the generic six-sided grille, now in their makers' looks
    // Hyundai Elantra (2021): one wide faceted grille right across with the lamps in its top corners.
    elantra: { face: [['grille', 0, 0.97, 0.3, 0.95, { c: 1, pat: 'hex', tp: 1.08 }], ['head', 0.6, 0.98, 0.82, 0.95, { up: 0.03, tin: 0.7, eyes: 2 }], ['drl', 0.58, 0.97, 0.8, 0.815, { up: 0.03, bezel: false }], ['badge', 0, 0.06, 0.82, 0.92, { c: 1, round: 1 }], PL(0.2)] },
    // Toyota Yaris (2020): a slim upper slot between narrow lamps over a wide lower grille.
    yaris: { face: [['head', 0.5, 0.98, 0.78, 0.96, { up: 0.04, taper: 0.45, eyes: 2 }], ['grille', 0, 0.48, 0.82, 0.93, { c: 1 }], ['badge', 0, 0.06, 0.82, 0.94, { c: 1, round: 1 }], ['grille', 0, 0.7, 0.06, 0.58, { c: 1, pat: 'mesh', tp: 0.8 }], ['fog', 0.76, 0.94, 0.14, 0.34, { bezel: false }], PL(0.3)] },
    // Ford Fiesta (2018): Ford's trapezoid grille of mesh, lamps swept back up the wings.
    fiesta: { face: [['grille', 0, 0.56, 0.18, 0.86, { c: 1, pat: 'mesh', tp: 1.14, round: 0.2, frame: 'chrome', fw: 0.008 }], ['badge', 0, 0.08, 0.7, 0.8, { c: 1, round: 1 }], ['head', 0.52, 0.98, 0.74, 0.97, { up: 0.07, taper: 0.5, eyes: 2 }], ['fog', 0.7, 0.92, 0.14, 0.32, { round: 0.5 }], PL(0.44)] },
    // Smart Fortwo (2016): a honeycomb panel across the short nose, big lamps at its corners.
    smart: { face: [['grille', 0, 0.62, 0.48, 0.8, { c: 1, pat: 'hex', round: 0.2 }], ['badge', 0, 0.08, 0.58, 0.7, { c: 1, round: 1 }], ['head', 0.6, 0.98, 0.56, 0.95, { round: 0.45, eyes: 2 }], ['black', 0, 0.985, 0.04, 0.3, { c: 1 }], PL(0.18, 0.22)] },
    // Nissan Skyline GT-R R34 (1999): angular lamps, a slim grille, a deep square intake in the bumper.
    skyline: { face: [['head', 0.52, 0.98, 0.7, 0.95, { taper: 0.72, eyes: 2 }], ['grille', 0, 0.5, 0.72, 0.9, { c: 1, pat: 'mesh' }], ['badge', 0, 0.06, 0.74, 0.86, { c: 1, round: 1 }], ['intake', 0, 0.72, 0.06, 0.5, { c: 1, pat: 'mesh', round: 0.1 }], ['ind', 0.8, 0.96, 0.2, 0.34, {}], PL(0.3, 0.22)] },
    // Subaru WRX STI (2018): the six-sided grille with its wing bar, swept lamps, the bonnet scoop.
    wrx: { face: [['grille', 0, 0.5, 0.42, 0.95, { c: 1, pat: 'mesh', hexg: 0.26, frame: 'gloss', fw: 0.014 }], ['chrome', 0, 0.6, 0.66, 0.71, { c: 1, col: 0x1a1a1c }], ['badge', 0, 0.1, 0.63, 0.74, { c: 1, round: 1 }],
        ['head', 0.5, 0.98, 0.72, 0.96, { up: 0.05, taper: 0.55, eyes: 2 }], ['intake', 0.62, 0.96, 0.08, 0.42, { tin: 0.6, pat: 'mesh' }], ['grille', 0, 0.56, 0.06, 0.34, { c: 1, pat: 'mesh' }], PL(0.24, 0.21)] },
    // Toyota Hilux (2017): a big chrome-barred trapezoid grille wider at the top, slim swept lamps.
    hilux: { face: [['grille', 0, 0.62, 0.3, 0.95, { c: 1, pat: 'bars', tp: 1.18, frame: 'chrome', fw: 0.02 }], ['badge', 0, 0.1, 0.62, 0.76, { c: 1, round: 1 }], ['head', 0.6, 0.99, 0.74, 0.95, { up: 0.04, taper: 0.6, eyes: 2 }], ['black', 0, 0.9, 0.02, 0.24, { c: 1 }], ['fog', 0.72, 0.9, 0.12, 0.22, {}], PL(0.18, 0.2)] },
    // Ford Ranger (2019): the Ford truck grille of two broad bars, lamps framed by light.
    ranger: { face: [['grille', 0, 0.62, 0.38, 0.97, { c: 1, pat: 'bars', frame: 'chrome', fw: 0.02 }], ['chrome', 0, 0.6, 0.6, 0.66, { c: 1 }], ['chrome', 0, 0.6, 0.78, 0.84, { c: 1 }], ['badge', 0, 0.1, 0.67, 0.77, { c: 1, round: 1 }],
        ['head', 0.63, 0.99, 0.62, 0.96, { up: 0.02, eyes: 2 }], ['drl', 0.64, 0.99, 0.62, 0.65, { up: 0.02, bezel: false }], ['black', 0, 0.9, 0.02, 0.26, { c: 1 }], ['fog', 0.72, 0.9, 0.12, 0.22, {}], PL(0.18, 0.2)] },
    // Honda Fit (2019) and Odyssey (2019): Honda's chrome wing across the nose over a slim grille.
    fit: { face: [['chrome', 0, 0.52, 0.84, 0.9, { c: 1 }], ['badge', 0, 0.06, 0.8, 0.92, { c: 1 }], ['grille', 0, 0.44, 0.72, 0.84, { c: 1, pat: 'mesh' }], ['head', 0.5, 0.98, 0.76, 0.96, { up: 0.05, taper: 0.5, eyes: 2 }],
        ['grille', 0, 0.66, 0.08, 0.48, { c: 1, pat: 'mesh', tp: 0.84 }], ['fog', 0.74, 0.92, 0.14, 0.3, { bezel: false }], PL(0.3)] },
    odyssey: { face: [['chrome', 0, 0.56, 0.84, 0.9, { c: 1 }], ['badge', 0, 0.06, 0.8, 0.92, { c: 1 }], ['grille', 0, 0.48, 0.68, 0.84, { c: 1, pat: 'bars' }], ['head', 0.54, 0.98, 0.76, 0.96, { up: 0.04, taper: 0.55, eyes: 2 }],
        ['grille', 0, 0.7, 0.08, 0.48, { c: 1, pat: 'mesh', tp: 0.88 }], ['fog', 0.76, 0.92, 0.14, 0.28, {}], PL(0.3)] },
    // ---- faces only, second set: models that wore the style's default face
    // Chevrolet Malibu (2019): Chevrolet's two-tier nose, a slim upper grille with a chrome bar and bow-tie into the lamps, a big lower grille.
    malibu: { face: [['grille', 0, 0.56, 0.8, 0.94, { c: 1, pat: 'mesh' }], ['chrome', 0, 0.6, 0.85, 0.89, { c: 1 }], ['badge', 0, 0.08, 0.82, 0.92, { c: 1 }], ['head', 0.56, 0.98, 0.78, 0.95, { up: 0.03, taper: 0.55, eyes: 2 }],
        ['grille', 0, 0.68, 0.1, 0.62, { c: 1, pat: 'mesh', tp: 0.9 }], ['fog', 0.76, 0.94, 0.16, 0.36, { round: 0.5, bezel: false }], PL(0.3)] },
    // Nissan 370Z (2015): boomerang lamps front and back, a big open mouth.
    z370: { face: [['head', 0.55, 0.98, 0.72, 1.0, { up: 0.1, taper: 0.4, round: 0.3, eyes: 2 }], ['intake', 0, 0.62, 0.06, 0.55, { c: 1, pat: 'mesh', tp: 0.85, round: 0.2 }], ['badge', 0, 0.06, 0.7, 0.8, { c: 1, round: 1 }], PL(0.3, 0.22)],
        tail: [['tail', 0.5, 0.99, 0.68, 0.98, { up: 0.06, taper: 0.45, round: 0.25, d: 3 }], ['badge', 0, 0.06, 0.62, 0.72, { c: 1, round: 1 }], PL(0.4, 0.24), ['black', 0, 0.8, 0.0, 0.2, { c: 1 }]] },
    // Toyota GR86 (2022): a wide low trapezoid mouth, slim swept lamps.
    gr86: { face: [['intake', 0, 0.64, 0.06, 0.58, { c: 1, pat: 'mesh', hexg: 0.1, tp: 0.88 }], ['head', 0.52, 0.98, 0.78, 0.98, { up: 0.06, taper: 0.45, eyes: 2 }], ['intake', 0.72, 0.96, 0.08, 0.4, { tin: 0.6 }], PL(0.3, 0.22)] },
    // Honda S2000 (2004): slim tear-drop lamps, a small oval mouth, oval tail lamps.
    s2000: { face: [['head', 0.5, 0.98, 0.76, 0.98, { up: 0.07, taper: 0.5, round: 0.4, eyes: 2 }], ['intake', 0, 0.5, 0.1, 0.42, { c: 1, pat: 'mesh', round: 0.45 }], ['badge', 0, 0.06, 0.66, 0.76, { c: 1 }], PL(0.26, 0.22)],
        tail: [['tail', 0.55, 0.98, 0.7, 0.92, { round: 0.45, d: 1 }], ['rev', 0.4, 0.52, 0.74, 0.84, { round: 0.5 }], PL(0.42, 0.24), ['black', 0, 0.8, 0.0, 0.18, { c: 1 }]] },
    // Mazda MX-5 (2019): narrow fierce lamps over a wide low smiling grille.
    mx5: { face: [['head', 0.55, 0.98, 0.8, 0.98, { up: 0.05, taper: 0.4, eyes: 2 }], ['grille', 0, 0.56, 0.06, 0.6, { c: 1, pat: 'mesh', round: 0.3, tp: 1.1 }], ['badge', 0, 0.07, 0.66, 0.76, { c: 1, round: 1 }], PL(0.3, 0.22)] },
    // Dodge Viper GTS (2015): long snake-eye lamps, a rounded mouth low in the long nose, bonnet vents.
    viper: { vents: true, face: [['head', 0.6, 0.98, 0.66, 0.98, { up: 0.1, taper: 0.5, eyes: 2 }], ['grille', 0, 0.4, 0.2, 0.7, { c: 1, pat: 'mesh', round: 0.45 }], ['intake', 0.5, 0.92, 0.06, 0.36, { tin: 0.6 }], PL(0.12, 0.2)] },
    // Lamborghini Huracan (2015): very slim six-sided lamps, hexagon intakes.
    huracan: { face: [['head', 0.5, 0.95, 0.78, 0.98, { up: 0.08, taper: 0.3, eyes: 2 }], ['intake', 0, 0.36, 0.04, 0.4, { c: 1, pat: 'hex' }], ['intake', 0.44, 0.95, 0.06, 0.6, { tin: 0.5, pat: 'hex' }], PL(0.5, 0.2)],
        tail: [['tail', 0.44, 0.97, 0.8, 0.92, { up: 0.02, tin: 0.5, d: 3 }], ['grille', 0, 0.985, 0.32, 0.72, { c: 1, pat: 'hex' }], ['black', 0, 0.9, 0.0, 0.3, { c: 1 }], PL(0.5, 0.22)] },
    // Mercedes-Benz Sprinter (2019) and its ambulance: a three-slat grille with the star, big swept lamps.
    sprinter: { face: [['grille', 0, 0.56, 0.5, 0.92, { c: 1, pat: 'slats', tp: 0.9, frame: 'chrome', fw: 0.02 }], ['badge', 0, 0.1, 0.62, 0.8, { c: 1, round: 1 }], ['head', 0.58, 0.99, 0.68, 1.0, { up: 0.1, taper: 0.7, eyes: 2 }],
        ['black', 0, 0.985, 0.02, 0.42, { c: 1 }], ['grille', 0, 0.5, 0.12, 0.34, { c: 1, pat: 'mesh' }], ['fog', 0.72, 0.9, 0.18, 0.28, {}], PL(0.44, 0.22)] },
    ambovan: { like: 'sprinter' },
};

// fold a sheet into a catalogue entry (carprofiles.js): sizes replace the arrays, the rest the options.
// side: [cowl x, cowl height, x where the windscreen meets the roof, roof's end x, its height, x where the
// rear window meets the deck (or the tail), deck height, tail height] in metres from the nose: the side
// view as read off a drawing, turned into the generator's places and rakes.
const deg = (r) => r * 180 / Math.PI;
export function applyDesign(e) {
    const d = DESIGN[e.id];
    if (!d) return e;
    const { dim, tyre, side, like, ...rest } = d;
    const base = like ? DESIGN[like] : null;
    const o = { ...e.o, ...(base ? (({ dim: _a, tyre: _b, side: _c, like: _d, ...r }) => r)(base) : {}), ...rest };
    const D = dim || (base && base.dim) || e.dim, sv = side || (base && base.side);
    if (sv) {
        const H = D[2], [cx, cy, hx, rx, ry, dx, dy, ty] = sv;
        Object.assign(o, { cowl: cx, cowlH: cy, ws: deg(Math.atan2(H - cy, hx - cx)), roofEnd: rx, roofDrop: H - ry, rw: deg(Math.atan2(ry - dy, Math.max(0.02, dx - rx))), deckH: dy, tailH: ty }, rest.side2 || {});
        for (const k of ['ws', 'rw', 'cowl', 'cowlH', 'roofEnd', 'roofDrop', 'deckH', 'tailH']) if (rest[k] !== undefined) o[k] = rest[k];
    }
    return { ...e, dim: D, tyre: tyre || (base && base.tyre) || e.tyre, o, designed: true };
}
