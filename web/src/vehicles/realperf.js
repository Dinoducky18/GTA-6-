// Round 28: how each car really performs, and the driving numbers that follow from it.
//
// REAL holds the published figures of the catalogue's cars (carprofiles.js), one line each:
//
//   id: [0-60 mph s, quarter mile s, top speed km/h, 60-0 mph braking feet, Cd, frontal area m2,
//        share of the weight on the front axle, layout, engine]
//
//   layout   FF front engine, front drive    FR front engine, rear drive    FA front engine, all wheels
//            MR mid engine, rear drive       MA mid engine, all wheels      RR rear engine, rear drive
//            E  electric (motors at both axles or one: the catalogue's F/R/A says which)
//   engine   n naturally aspirated, t turbo or supercharged, d diesel, e electric
//
// The figures are makers' claims and magazine road tests; the cars in SOURCE below were checked against
// published sources, the rest are as remembered. A car with no line gets estimates from its
// body style, year, power and mass.
//
// physFor(profile) turns a car's size, mass, power and these figures into what both drive
// models read (vehicles/car.js, physics/softbody_vehicle.js):
//
//   drag       aerodynamic drag, newtons per (m/s)^2 = 0.5 x air density x Cd x frontal area
//   crr        rolling resistance coefficient of the tyres
//   downforce  newtons per (m/s)^2 (road cars ~0; winged cars a little)
//   front      share of the static weight on the front axle
//   grip       the tyres' peak friction as a multiple of 1.05 (the models' base), from the 60-0 distance
//   brake      brake force as a multiple of the car's weight (more than the tyres can use: ABS is the limit)
//   final      final drive, chosen so the car reaches its top speed near peak power in its top (or overdrive-less) gear
//   vmax       top speed limit, m/s (a governor where the maker fits one; otherwise drag and gearing decide)
//   abs, tc, esc   anti-lock brakes, traction control, stability control (by year)
//   lsd        differential torque bias ratio: 1 open, 2-3 limited slip, 6 locked-ish (AWD centre/off-road)
//   slipPeak   tyre slip angle (radians) at peak side force: 0.09 track tyres ... 0.16 truck tyres
//   curve      torque curve shape: 'n' 't' 'd' 'e'
//   real       the published figures, for the tests and the report

const RHO = 1.2;     // air density, kg/m3

export const REAL = {
    saloon: [7.9, 16.2, 214, 129, 0.28, 2.2, 0.59, 'FF', 'n'],
    taxi: [7.9, 16.2, 214, 129, 0.28, 2.2, 0.59, 'FF', 'n'],
    hatch: [5.7, 14.2, 250, 111, 0.275, 2.2, 0.61, 'FF', 't'],
    suv: [7.4, 15.6, 193, 125, 0.357, 2.9, 0.52, 'FA', 'n'],
    pickup: [5.3, 13.9, 172, 130, 0.46, 3.6, 0.57, 'FR', 't'],
    van: [11.5, 18.2, 150, 140, 0.37, 4.2, 0.55, 'FR', 'd'],
    muscle: [3.9, 12.2, 266, 105, 0.35, 2.1, 0.53, 'FR', 'n'],
    super: [3.0, 10.9, 350, 100, 0.33, 1.9, 0.43, 'MA', 'n'],
    police: [5.75, 14.3, 241, 130, 0.33, 2.4, 0.58, 'FA', 't'],
    civic: [7.2, 15.6, 200, 128, 0.27, 2.1, 0.61, 'FF', 't'],
    corolla: [8.0, 16.3, 190, 131, 0.27, 2.1, 0.61, 'FF', 'n'],
    accord: [7.3, 15.7, 200, 118, 0.27, 2.2, 0.6, 'FF', 't'],
    elantra: [8.1, 16.3, 190, 122, 0.27, 2.1, 0.61, 'FF', 'n'],
    malibu: [7.8, 16.1, 200, 125, 0.29, 2.2, 0.61, 'FF', 't'],
    altima: [7.4, 15.8, 200, 122, 0.26, 2.2, 0.61, 'FF', 'n'],
    a4: [6.3, 14.9, 210, 113, 0.27, 2.2, 0.57, 'FA', 't'],
    a6: [5.7, 14.3, 250, 110, 0.26, 2.3, 0.56, 'FA', 't'],
    bmw5: [5.9, 14.3, 250, 109, 0.26, 2.3, 0.52, 'FR', 't'],
    eclass: [6.1, 14.2, 209, 110, 0.23, 2.3, 0.53, 'FR', 't'],
    sclass: [4.4, 12.9, 250, 108, 0.24, 2.5, 0.52, 'FA', 't'],
    lexusls: [4.6, 13.2, 220, 113, 0.28, 2.4, 0.54, 'FR', 't'],
    phantom: [5.1, 13.6, 250, 125, 0.32, 2.9, 0.51, 'FR', 't'],
    m3: [3.5, 11.6, 290, 100, 0.3, 2.2, 0.52, 'FR', 't'],
    giulia: [3.8, 11.9, 307, 101, 0.32, 2.2, 0.5, 'FR', 't'],
    models: [3.5, 11.9, 250, 110, 0.208, 2.34, 0.48, 'E', 'e'],
    model3: [5.0, 13.5, 225, 115, 0.23, 2.22, 0.48, 'E', 'e'],
    charger: [4.9, 13.5, 233, 102, 0.335, 2.4, 0.54, 'FR', 'n'],
    policecharger: [5.3, 13.8, 225, 120, 0.35, 2.4, 0.55, 'FR', 'n'],
    crownvic: [7.9, 16.2, 200, 130, 0.33, 2.5, 0.54, 'FR', 'n'],
    taxicv: [7.9, 16.2, 200, 130, 0.33, 2.5, 0.54, 'FR', 'n'],
    prius: [10.0, 17.3, 180, 125, 0.24, 2.2, 0.6, 'FF', 'n'],
    yaris: [9.6, 17.4, 175, 125, 0.3, 2.0, 0.62, 'FF', 'n'],
    fiesta: [9.9, 17.4, 183, 125, 0.3, 2.0, 0.63, 'FF', 't'],
    fit: [8.2, 16.4, 185, 127, 0.32, 2.1, 0.62, 'FF', 'n'],
    typer: [5.0, 13.6, 272, 102, 0.33, 2.2, 0.62, 'FF', 't'],
    mini: [6.1, 14.7, 235, 116, 0.31, 2.0, 0.63, 'FF', 't'],
    fiat500: [12.9, 19.0, 160, 135, 0.33, 1.9, 0.64, 'FF', 'n'],
    smart: [14.0, 19.5, 151, 140, 0.35, 1.95, 0.45, 'RR', 't'],
    beetle: [17.4, 20.4, 125, 165, 0.48, 1.8, 0.42, 'RR', 'n'],
    golf1: [8.3, 16.4, 185, 135, 0.4, 1.8, 0.62, 'FF', 'n'],
    volvo240: [10.5, 18.0, 175, 140, 0.45, 2.1, 0.54, 'FR', 'n'],
    outback: [8.7, 16.6, 200, 125, 0.33, 2.6, 0.58, 'FA', 'n'],
    v90: [6.5, 15.0, 240, 120, 0.29, 2.4, 0.57, 'FA', 't'],
    mustang: [4.3, 12.6, 249, 106, 0.37, 2.2, 0.54, 'FR', 'n'],
    challenger: [5.1, 13.7, 233, 104, 0.365, 2.4, 0.57, 'FR', 'n'],
    supra: [3.8, 12.3, 249, 101, 0.29, 2.0, 0.5, 'FR', 't'],
    z370: [4.9, 13.4, 250, 108, 0.3, 2.0, 0.55, 'FR', 'n'],
    gr86: [5.4, 14.0, 226, 104, 0.28, 1.9, 0.53, 'FR', 'n'],
    gtr: [2.9, 11.2, 315, 102, 0.26, 2.1, 0.54, 'FA', 't'],
    skyline: [4.9, 13.0, 250, 115, 0.34, 1.9, 0.57, 'FA', 't'],
    wrx: [5.3, 13.8, 255, 108, 0.35, 2.1, 0.6, 'FA', 't'],
    evo: [4.9, 13.5, 250, 108, 0.34, 2.1, 0.61, 'FA', 't'],
    rx7: [5.0, 13.6, 250, 114, 0.29, 1.8, 0.5, 'FR', 't'],
    ae86: [8.5, 16.5, 190, 140, 0.35, 1.8, 0.54, 'FR', 'n'],
    s2000: [5.5, 14.0, 240, 110, 0.33, 1.8, 0.5, 'FR', 'n'],
    mx5: [5.7, 14.5, 220, 112, 0.34, 1.75, 0.52, 'FR', 'n'],
    m2: [4.0, 12.4, 280, 102, 0.35, 2.1, 0.52, 'FR', 't'],
    z4: [4.1, 12.4, 250, 103, 0.3, 1.9, 0.51, 'FR', 't'],
    p911: [2.9, 11.2, 308, 97, 0.29, 2.05, 0.38, 'RR', 't'],
    cayman: [4.4, 12.9, 275, 102, 0.31, 1.9, 0.45, 'MR', 't'],
    corvette: [2.8, 11.2, 296, 97, 0.35, 2.1, 0.4, 'MR', 'n'],
    amggt: [3.7, 11.9, 304, 100, 0.36, 2.0, 0.47, 'FR', 't'],
    contgt: [3.6, 11.9, 333, 108, 0.29, 2.35, 0.57, 'FA', 't'],
    viper: [3.4, 11.3, 330, 99, 0.37, 2.0, 0.5, 'FR', 'n'],
    elise: [4.2, 12.8, 234, 105, 0.41, 1.7, 0.39, 'MR', 't'],
    f812: [2.8, 10.4, 340, 99, 0.33, 2.0, 0.47, 'FR', 'n'],
    etype: [7.6, 15.1, 246, 150, 0.44, 1.6, 0.5, 'FR', 'n'],
    db5: [8.1, 15.3, 233, 150, 0.36, 1.8, 0.52, 'FR', 'n'],
    sl300: [8.8, 16.2, 235, 160, 0.38, 1.7, 0.52, 'FR', 'n'],
    mustang65: [7.5, 15.6, 190, 160, 0.45, 2.0, 0.56, 'FR', 'n'],
    camaro69: [6.9, 15.0, 200, 160, 0.45, 2.0, 0.57, 'FR', 'n'],
    charger69: [6.5, 14.8, 220, 160, 0.46, 2.2, 0.57, 'FR', 'n'],
    gto: [6.6, 14.8, 200, 165, 0.46, 2.1, 0.57, 'FR', 'n'],
    chevelle: [6.0, 13.7, 210, 160, 0.45, 2.1, 0.57, 'FR', 'n'],
    impala67: [8.5, 16.4, 190, 175, 0.47, 2.3, 0.56, 'FR', 'n'],
    belair: [9.9, 17.5, 180, 180, 0.48, 2.3, 0.55, 'FR', 'n'],
    eldorado: [10.0, 18.0, 190, 190, 0.5, 2.4, 0.55, 'FR', 'n'],
    tbird: [9.5, 17.0, 180, 170, 0.47, 2.0, 0.55, 'FR', 'n'],
    corvette63: [5.9, 14.3, 225, 155, 0.44, 1.7, 0.49, 'FR', 'n'],
    cobra: [4.2, 12.2, 262, 120, 0.53, 1.6, 0.48, 'FR', 'n'],
    transam: [8.3, 16.4, 185, 150, 0.44, 2.0, 0.57, 'FR', 'n'],
    delorean: [10.5, 17.9, 175, 150, 0.35, 1.8, 0.35, 'RR', 'n'],
    c2cv: [28.0, 24.5, 115, 180, 0.51, 1.75, 0.57, 'FF', 'n'],
    ds: [14.5, 19.5, 175, 150, 0.36, 2.0, 0.66, 'FF', 'n'],
    mini65: [27.1, 23.5, 116, 160, 0.48, 1.5, 0.64, 'FF', 'n'],
    huracan: [2.5, 10.4, 325, 98, 0.39, 1.9, 0.42, 'MA', 'n'],
    countach: [5.6, 14.0, 290, 140, 0.42, 1.8, 0.42, 'MR', 'n'],
    diablo: [4.5, 12.6, 325, 120, 0.31, 1.9, 0.41, 'MR', 'n'],
    f40: [3.8, 11.8, 324, 115, 0.34, 1.85, 0.42, 'MR', 't'],
    f488: [2.7, 10.6, 330, 98, 0.33, 1.95, 0.41, 'MR', 't'],
    mclaren: [2.7, 10.1, 341, 92, 0.35, 1.9, 0.42, 'MR', 't'],
    mclarenf1: [3.2, 11.0, 386, 120, 0.32, 1.8, 0.42, 'MR', 'n'],
    chiron: [2.4, 9.4, 420, 100, 0.36, 2.07, 0.43, 'MA', 't'],
    r8: [3.2, 11.1, 324, 100, 0.36, 1.95, 0.42, 'MA', 'n'],
    nsx: [3.0, 11.2, 307, 100, 0.32, 2.0, 0.42, 'MA', 't'],
    fordgt: [3.0, 10.8, 348, 95, 0.33, 1.9, 0.42, 'MR', 't'],
    huayra: [3.0, 10.8, 370, 105, 0.31, 1.9, 0.44, 'MR', 't'],
    p918: [2.2, 9.8, 345, 95, 0.37, 1.9, 0.43, 'MA', 'n'],
    rav4: [8.0, 16.3, 190, 126, 0.33, 2.7, 0.58, 'FA', 'n'],
    crv: [8.1, 16.3, 200, 125, 0.33, 2.7, 0.59, 'FA', 't'],
    xc90: [7.3, 15.6, 220, 120, 0.33, 2.8, 0.54, 'FA', 't'],
    modely: [4.8, 13.3, 217, 125, 0.23, 2.6, 0.47, 'E', 'e'],
    explorer: [6.2, 14.9, 190, 125, 0.36, 2.9, 0.53, 'FA', 't'],
    policesuv: [5.5, 14.1, 220, 128, 0.36, 2.9, 0.53, 'FA', 't'],
    escalade: [5.9, 14.5, 180, 130, 0.38, 3.3, 0.52, 'FA', 'n'],
    tahoe: [7.5, 15.8, 180, 135, 0.4, 3.4, 0.52, 'FA', 'n'],
    rangerover: [4.4, 13.0, 250, 120, 0.3, 3.0, 0.51, 'FA', 't'],
    gclass: [5.6, 14.3, 210, 130, 0.54, 3.4, 0.52, 'FA', 't'],
    wrangler: [7.5, 15.9, 160, 128, 0.45, 3.1, 0.55, 'FA', 'n'],
    defender: [5.7, 14.4, 191, 125, 0.38, 3.2, 0.52, 'FA', 't'],
    landcruiser: [6.7, 15.2, 190, 132, 0.35, 3.3, 0.53, 'FA', 'n'],
    fj: [7.9, 16.0, 175, 140, 0.43, 3.0, 0.55, 'FA', 'n'],
    bronco: [6.6, 15.1, 160, 145, 0.5, 3.1, 0.54, 'FA', 't'],
    hummer: [18.0, 21.0, 134, 160, 0.57, 3.9, 0.56, 'FA', 'd'],
    jimny: [12.0, 18.6, 145, 150, 0.47, 2.4, 0.52, 'FA', 'n'],
    series3: [25.0, 23.0, 110, 180, 0.6, 2.6, 0.55, 'FA', 'n'],
    niva: [19.0, 21.4, 137, 160, 0.53, 2.3, 0.55, 'FA', 'n'],
    pacifica: [7.3, 15.6, 200, 137, 0.3, 2.9, 0.55, 'FF', 'n'],
    odyssey: [6.7, 15.2, 200, 135, 0.32, 3.0, 0.55, 'FF', 'n'],
    silverado: [6.1, 14.7, 180, 133, 0.45, 3.6, 0.57, 'FA', 'n'],
    ram: [6.1, 14.7, 180, 122, 0.41, 3.6, 0.58, 'FA', 'n'],
    tacoma: [7.6, 15.9, 180, 124, 0.45, 3.1, 0.56, 'FA', 'n'],
    hilux: [10.0, 17.3, 175, 140, 0.43, 3.0, 0.57, 'FA', 'd'],
    ranger: [6.8, 15.2, 180, 132, 0.45, 3.0, 0.56, 'FA', 't'],
    cybertruck: [4.1, 12.8, 180, 130, 0.34, 3.6, 0.49, 'E', 'e'],
    f250: [6.1, 14.6, 160, 153, 0.5, 3.9, 0.6, 'FA', 'd'],
    c10: [10.0, 17.5, 160, 165, 0.5, 3.2, 0.56, 'FR', 'n'],
    sprinter: [12.5, 18.8, 160, 140, 0.36, 4.3, 0.52, 'FR', 'd'],
    t6: [11.8, 18.4, 182, 140, 0.35, 3.8, 0.58, 'FF', 'd'],
    econoline: [12.0, 18.6, 150, 160, 0.45, 4.2, 0.55, 'FR', 'n'],
    vwbus: [30.0, 25.0, 105, 180, 0.44, 2.9, 0.42, 'RR', 'n'],
    limo: [12.0, 18.5, 175, 155, 0.37, 2.6, 0.55, 'FR', 'n'],
};

// (round 28, second pass) Where each line's figures were checked against published sources (instrumented magazine tests
// via the 0-60specs.com archive, Edmunds and makers' data; Car and Driver's 70-0 mph braking converted to 60-0 by the
// square of the speeds, x 0.735). A car not listed keeps the remembered figures.
export const SOURCE = {
    eldorado: 'Round 30: 0-60 from published estimates for the 1959 Cadillacs (about 9.0-9.3 s quoted by enthusiast sites, "a shade over 10 s" by Ate Up With Motor); no instrumented test found; the other figures remembered',
    saloon: 'C&D test (0-60specs.com); C&D 70-0 175 ft; weight: Automobile via forum',
    taxi: 'as saloon',
    hatch: 'C&D Autobahn DSG test; VW newsroom (Cd, 250 km/h); C&D 70-0 151 ft',
    suv: 'C&D Summit Reserve test; auto-data.net (Cd)',
    pickup: 'C&D Tremor / MT Lariat FX4 tests (0-60specs.com)',
    muscle: 'C&D test (0-60specs.com)',
    super: 'C&D test (0-60specs.com); Lamborghini technical data',
    police: 'Michigan State Police 2013 evaluation (preliminary)',
    civic: 'C&D Touring test; 70-0 174 ft',
    corolla: 'C&D XSE CVT test; C&D 70-0 174-183 ft',
    accord: 'C&D EX test',
    elantra: 'C&D Limited test',
    malibu: 'C&D RS test',
    altima: 'C&D 2020 SR AWD test; Nissan press kit (Cd)',
    models: 'C&D 2021 Long Range Plus test; auto-data.net (Cd)',
    model3: 'MT 2019 SR+ test; ev-database.org',
    m3: 'C&D / MT tests; Motor1 (290 km/h with M Driver pack)',
    bmw5: 'BMW USA press release (claimed)',
    eclass: 'Mercedes-Benz USA (claimed, 130 mph limited); Wikipedia W213 (Cd)',
    crownvic: 'C&D 2004 LX test',
    taxicv: 'as crownvic',
    charger: 'C&D 2019 R/T test; Edmunds braking; auto-data.net (Cd)',
    mustang: 'C&D manual PP test; Edmunds braking; Parkers (top speed)',
    challenger: 'C&D 2015 R/T test; Edmunds 2018 braking; UltimateSpecs (Cd)',
    rav4: 'C&D / MT tests; Edmunds braking',
    crv: 'C&D 2023 EX-L AWD test',
    explorer: 'C&D 2020 XLT AWD test',
    tahoe: 'C&D 2021 Z71 test',
    wrangler: 'C&D 2018 Unlimited Rubicon test; Edmunds braking',
    silverado: 'C&D 2019 RST test; Edmunds braking',
    ram: 'C&D / MT 2019 Laramie tests',
    tacoma: 'MT 2018 TRD Off-Road test; Edmunds braking',
    f250: 'C&D 2020 Lariat Tremor test; Edmunds braking',
    sprinter: 'C&D 2019 3500XD test (V6 diesel 4x4: heavier than the game car)',
    fit: 'C&D 2018 Sport test; Edmunds braking',
    mini: 'C&D 2014 F56 test; Edmunds 2019 braking',
    yaris: 'C&D 2019 US sedan test',
    fiesta: 'auto-data.net (EU Mk8 1.0 100 hp)',
    gtr: 'MT 2017 test; Motor1; Edmunds braking',
    corvette: 'C&D / MT tests; Chevrolet (Z51 top speed); MT braking',
    p911: 'C&D / MT tests; Porsche; Edmunds braking',
    huracan: 'C&D test; Wikipedia (Cd); Auto123 (weight)',
    f488: 'MT test; Ferrari (top speed)',
    supra: 'C&D test; Toyota (50:50)',
    wrx: 'C&D test; Edmunds braking',
    mx5: 'C&D / MT tests; MT braking',
    odyssey: 'MT 2019 Elite test; C&D 2018 70-0 184 ft; Wards (weight)',
    pacifica: 'MT 2018 Limited test; C&D 2017 70-0 187 ft; Chrysler (Cd)',
    beetle: 'C&D 1967 1500 test; Wikipedia (Cd)',
    etype: 'Autocar May 1965 road test',
    db5: 'Autocar Sept 1964 road test',
    mini65: 'The Motor 1959 (848 cc) road test',
    vwbus: 'Wikipedia (Cd)',
};

// (round 30) The real gearbox, where the class's generic one is far from it. Every car of before 1990 otherwise gets
// a generic four-speed (2.52 / 1.88 / 1.46 / 1.0 or 3.2 / 1.9 / 1.3 / 1.0) geared for its top speed, and a modern car
// its class's six-speed: a Beetle had a first gear twice as low as that and an engine that stops pulling at about
// 4,500 rpm (it was given 6,800); the stretched Town Car a four-speed automatic, not a six-speed with a short axle.
// Ratios from the makers' published specifications; the axle ratios marked (Needs Discussion) were options.
export const GEARBOX = {
    beetle: { gears: [3.80, 2.06, 1.26, 0.89], final: 4.125, redline: 5000, src: 'VW Type 1 1500 (1967) four-speed: 3.80 / 2.06 / 1.26 / 0.89, final drive 4.125; 53 hp SAE at 4,200 rpm' },
    c10: { gears: [2.52, 1.52, 1.0], final: 3.07, redline: 4800, src: 'Turbo Hydra-Matic 350 three-speed: 2.52 / 1.52 / 1.00; 3.07 axle (one of several offered; Needs Discussion); 350 V8 net peak at 4,000 rpm' },
    limo: { gears: [2.84, 1.55, 1.0, 0.70], final: 3.27, src: 'Ford 4R70W four-speed automatic: 2.84 / 1.55 / 1.00 / 0.70; 3.27 axle of the limousine package (Needs Discussion)' },
};

// What a body style is like when the table has no line for a car.
const STYLE = {
    saloon: { cd: 0.3, aK: 0.82, front: 0.57, b60: 125, slip: 0.12 },
    hatch: { cd: 0.32, aK: 0.82, front: 0.61, b60: 125, slip: 0.12 },
    coupe: { cd: 0.33, aK: 0.82, front: 0.53, b60: 112, slip: 0.11 },
    super: { cd: 0.33, aK: 0.8, front: 0.43, b60: 102, slip: 0.095 },
    suv: { cd: 0.37, aK: 0.82, front: 0.54, b60: 132, slip: 0.13 },
    pickup: { cd: 0.5, aK: 0.84, front: 0.57, b60: 140, slip: 0.14 },
    van: { cd: 0.4, aK: 0.85, front: 0.55, b60: 150, slip: 0.14 },
    truck: { cd: 0.65, aK: 0.9, front: 0.45, b60: 190, slip: 0.16 },
    bus: { cd: 0.6, aK: 0.9, front: 0.38, b60: 190, slip: 0.16 },
};

const MPH60 = 26.8224;
const FT = 0.3048;

// The published 60-0 distance as the deceleration it means, in g.
export function decelG(feet) { return MPH60 * MPH60 / (2 * feet * FT) / 9.81; }

// The speed (m/s) at which the power at the wheels equals drag plus rolling resistance.
export function dragLimited(powerW, eta, dragK, crr, massKg) {
    let lo = 1, hi = 200;
    for (let i = 0; i < 60; i++) {
        const v = (lo + hi) / 2;
        if ((dragK * v * v + crr * massKg * 9.81) * v < powerW * eta) lo = v; else hi = v;
    }
    return lo;
}

// Driveline efficiency by layout (wheel power / engine power).
export function drivelineEta(drive, layout) {
    if (layout === 'E') return 0.92;
    return drive === 'A' ? 0.83 : drive === 'F' ? 0.89 : 0.87;
}

// P: the profile record carprofiles.js is building (L, W, H, wr, style, year, phys { mass, power, torque, drive, ... },
// and the class defaults the car inherits are in `base`: gears, redline). Returns what to merge into P.phys.
export function physFor(id, P, base) {
    const ph = P.phys, r = REAL[id];
    const st = STYLE[P.style] || STYLE.saloon;
    const year = P.year || 2015, mass = ph.mass;
    // makers quoted gross power (engine on a stand, no accessories) until 1972: about a fifth more than what
    // the engine gives in the car; the catalogue holds the quoted figure, the drive models get the net one
    const power = ph.power * (year < 1972 ? 0.88 : 1);
    const heavy = mass > 3500;
    const layout = r ? r[7] : (P.style === 'super' || P.engine === 'rear' ? (ph.drive === 'A' ? 'MA' : 'MR') : ph.drive === 'F' ? 'FF' : ph.drive === 'A' ? 'FA' : 'FR');
    const ev = layout === 'E' || !!P.ev;
    const eng = r ? r[8] : ev ? 'e' : ph.torque / (power / 1000) > 2.9 || heavy ? 'd' : ph.torque / (power / 1000) > 1.95 ? 't' : 'n';
    // drag: Cd x A from the table, or the style's Cd and a share of width x height
    const cd = r ? r[4] : st.cd * (year < 1975 ? 1.25 : year < 1995 ? 1.1 : 1);
    const area = r ? r[5] : st.aK * P.W * Math.min(P.H, heavy ? 3.2 : P.H);
    let drag = 0.5 * RHO * cd * area;
    // (cross-ply tyres and older gearboxes before the mid-eighties: more rolling resistance, more lost on the way)
    const crr = heavy ? 0.007 : year < 1985 ? 0.015 : P.style === 'suv' || P.style === 'pickup' ? 0.013 : 0.011;
    const eta = drivelineEta(ph.drive, layout) * (year < 1985 ? 0.95 : 1);
    // top speed: the published one; a car whose power and drag could go faster is held there (a governor,
    // or gearing). Where drag alone would stop it short, the table's Cd or area is a little off: drag is
    // set so that the published top speed is just reachable.
    const vReal = r ? r[2] / 3.6 : 0;
    let vDrag = dragLimited(power, eta, drag, crr, mass);
    let vmax;
    if (vReal) {
        if (vDrag < vReal * 1.02) {
            const pWheel = power * eta;
            drag = Math.max(0.12, (pWheel / (vReal * 1.02) - crr * mass * 9.81) / (vReal * vReal * 1.0404));
            vDrag = dragLimited(power, eta, drag, crr, mass);
        }
        vmax = vReal;
    } else vmax = Math.min(vDrag, heavy ? 30 : 70);
    // grip from the braking distance: the tyre's friction in g, a little above the stop's average
    // deceleration (weight transfer and load sensitivity cost some). 1.05 is the models' base friction.
    const b60 = r ? r[3] : st.b60 + (year < 1970 ? 35 : year < 1990 ? 15 : 0) + (heavy ? 30 : 0);
    const decel = decelG(b60);
    // (round 28) without ABS a driver's best stop is held back by the brakes' fixed front-rear balance: the
    // front wheels reach their limit first, so the tyres themselves grip more than the stop suggests
    const abs = year >= (heavy ? 1998 : 1993) && !(id === 'f40' || id === 'mclarenf1' || id === 'countach' || id === 'cobra');
    const grip = heavy ? 0.8 : Math.max(0.55, Math.min(1.35, decel * 1.04 / 1.05 / (abs ? 1 : 0.84)));
    // brakes: strong enough to lock the tyres (ABS keeps them at the limit); old drum brakes barely so
    // (round 30) Drum brakes of before 1970 give the tested stop and no more (they had 15 % in hand, which the rigid
    // model's test driver used: every pre-1970 car stopped 12-16 % shorter than its road test). They could not lock
    // the tyres at full pedal before this change either (the front axle needs about 1.24 x the stop's deceleration).
    const brake = year < 1970 ? decel / 1.05 * 1.02 : 1.2 * decel / 1.05 * 1.15;
    // the class's gearbox, geared so that top speed falls near peak power in the top gear (cars with
    // seven or more ratios reach it a gear or two below: overdrives)
    let gears = (base.gears || [3.3, 2.0, 1.42, 1.07, 0.84, 0.68]).slice();
    // a car of before 1990 has three to five speeds: an automatic of the time, or a four-speed manual
    if (year < 1990 && !heavy && gears.length > 4) gears = P.style === 'coupe' || P.style === 'super' ? [2.52, 1.88, 1.46, 1.0] : [3.2, 1.9, 1.3, 1.0];
    let redline = base.redline || 6500;
    if (eng === 'd' && !heavy) redline = Math.min(redline, 4800);
    if (eng === 'e') redline = 16000;
    // an engine whose power comes high up (an S2000's, a Ferrari's) revs higher than its class
    else if (eng !== 'd') redline = Math.max(redline, Math.min(9500, Math.round(power / (ph.torque * 0.92) * 30 / Math.PI * 1.08 / 100) * 100));
    const peakRpm = Math.min(redline * 0.9, power / (ph.torque * Math.PI / 30) * 1.05);
    const vGear = Math.min(vDrag, vmax * 1.08);
    let final;
    if (eng === 'e') { gears.length = 1; gears[0] = 1; final = redline * Math.PI / 30 * P.wr / (vmax * 1.03); }
    else {
        const g = gears.length <= 4 ? gears.length - 1 : gears.length >= 9 ? gears.length - 3 : gears.length >= 7 ? gears.length - 2 : gears.length - 1;
        final = Math.max(2.2, Math.min(heavy ? 7 : 5.2, peakRpm * Math.PI / 30 * P.wr / (vGear * gears[g])));
    }
    // aids by year (and the trade: heavy trucks got ABS in the late nineties, no stability control here)
    const tc = year >= 2004;
    const esc = year >= 2010 && !heavy;
    const lsd = ph.drive === 'A' ? (P.style === 'suv' || P.style === 'pickup' || heavy ? 3.5 : 2.5)
        : layout === 'FF' ? (id === 'typer' ? 2.5 : 1) : P.style === 'coupe' || P.style === 'super' ? 2.2 : heavy ? 1.6 : 1;
    const gb = GEARBOX[id];
    if (gb) { gears = gb.gears.slice(); final = gb.final; if (gb.redline) redline = gb.redline; }
    const out = {
        power: Math.round(power), torque: Math.round(ph.torque * (year < 1972 ? 0.9 : 1)),
        shift: year < 1985 ? 0.45 : year < 2008 ? 0.3 : 0.2,
        drag: +drag.toFixed(4), crr, downforce: P.style === 'super' ? 0.12 + (year > 2010 ? 0.1 : 0) : P.style === 'coupe' ? 0.04 : 0,
        front: r ? r[6] : st.front, layout, curve: eng,
        grip: +grip.toFixed(3), brake: +brake.toFixed(3),
        gears, final: +final.toFixed(3), redline, vmax: +vmax.toFixed(2),
        abs, tc, esc, lsd,
        // how readily the body folds in a crash: a ladder-frame truck or a big old car of thick steel less, a small
        // car and a car of before the crumple-zone era more, a carbon tub less (the panels on it still fly)
        crushK: P.style === 'bus' ? 1 : heavy ? 0.85 : P.style === 'pickup' ? 0.9 : year < 1975 ? (mass > 1500 ? 0.85 : 1.2) : (layout === 'MR' || layout === 'MA') && year > 2010 ? 0.85 : mass < 1100 ? 1.2 : 1, slipPeak: st.slip * (year < 1980 ? 1.25 : 1), eta,
    };
    if (r) out.real = { z60: r[0], qm: r[1], top: r[2], b60: r[3] };
    return out;
}

// ------------------------------------------------------------------ the ground under the tyres
// What a tyre stands on, from the road network: 'road' (asphalt or concrete, the pavement too), 'dirt' (a dirt
// road, gravel), 'grass' (earth and grass off the road) or 'sand' (a beach). Looked up per 4 m square and kept
// (a few thousand squares; the network does not change while a car drives over it).
const SURF = new Map();
const DIRT_CLS = 5;
const EVERY_ROAD = () => false;      // (a freeway's carriageway is road too: plan.js ANY_ROAD)
export function surfaceAt(world, x, z) {
    const key = Math.round(x / 4) * 65536 + Math.round(z / 4);
    let s = SURF.get(key);
    if (s !== undefined) return s;
    const plan = world.plan;
    s = 'road';
    if (plan && plan.nearestRoad) {
        const nr = plan.nearestRoad(x, z, 24, EVERY_ROAD);
        const half = nr && nr.edge ? (plan.tubeHalf ? plan.tubeHalf(nr.edge) - 0.9 : 6) : 0;
        if (nr && nr.dist <= half) s = nr.edge.cls === DIRT_CLS ? 'dirt' : 'road';
        else if (world.surfaceAt && world.surfaceAt(x, z)) s = 'road';       // a car park, a forecourt, a yard
        else {
            const h = plan.heightAt ? plan.heightAt(x, z) : 10;
            s = h < 2.2 && h > -0.5 ? 'sand' : 'grass';
        }
    }
    if (SURF.size > 8000) SURF.clear();
    SURF.set(key, s);
    return s;
}
// Peak friction on each, as a share of dry asphalt's, for road tyres and for the chunkier tyres of off-road
// cars and trucks (measured values run: dry asphalt 0.9-1.1, gravel 0.6-0.7, dry grass 0.4-0.55, dry sand
// 0.3-0.5, wet asphalt 0.6-0.8); and the extra rolling resistance (soft ground gives way under a tyre).
export const SURFACE = {
    road: { grip: 1, gripOff: 1, rr: 1 },
    dirt: { grip: 0.66, gripOff: 0.78, rr: 2.5 },
    grass: { grip: 0.5, gripOff: 0.66, rr: 5 },
    sand: { grip: 0.42, gripOff: 0.6, rr: 12 },
};
