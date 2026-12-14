// STREET LIFE, round 30: more of the city's everyday business, added to the scenes of round 22 (streetlife.js).
//
//   vendor      a stand on the pavement: hot dogs, fruit, or newspapers in the morning (by city and hour), its
//               seller and the customers who come and go
//   foodtruck   a step van parked at the kerb with its hatch open and lit, a menu board, a queue on the pavement
//   roadworks   cones and barriers round a hole in the parking lane, a small digger, workers with shovels and a
//               flagger with a STOP / SLOW paddle; a tipper parked behind
//   site        a building site: a run of site hoarding along the back of the pavement with a gate, a mixer truck at
//               the kerb, a foreman and builders
//   delivery    a box truck at the kerb, its driver with a hand truck and a stack of boxes going in
//   garbage     the refuse truck on its round: bins at the kerb, two crew tipping them, the truck's amber beacon
//   stop        a traffic stop: a police car behind a pulled-over car, its lights going, one officer at the window,
//               another by the boot; a few who look on from the pavement (no children)
//   medic       an ambulance at the kerb, its lights going, someone lying on the pavement and two paramedics kneeling
//               by them, a stretcher; onlookers kept back (no children)
//   tow         a tow truck behind a broken-down car with its bonnet up, the driver and the owner talking
//   cafe        tables and chairs (umbrellas by day) on the pavement, people sitting with coffee, a waiter
//   market      a farmers' market or a street fair: a row of canopy stalls with their sellers and browsers, on some days
//               in some districts
//   club        the queue at a club's door at night: rope and posts, a bouncer, a glowing sign; most in Las Vegas and Miami
//   beach       on the sand beyond a beach promenade: umbrellas, towels, people sunbathing, a cool box; gulls
//   ride        cyclists and skateboarders on the pavement (the figure stands or rides; the board or the bicycle under them)
//
// Pigeons come down by the food scenes (queue, vendor, food truck, café, market), gulls by the beach; they scatter as
// the animals' own birds do (world/animals). Scene vehicles are ordinary parked cars of the parked-car system
// (ai/parked.js): drawn, lit and levelled the same way, solid, and they can be taken. The parked cars that stood in
// their place are put back when the scene goes.
//
// SAFETY: a child (when the game has them) is never a member, a watcher or a patient of a scene, and nobody is
// recruited into the police stop, the ambulance scene, the road works or the building site from among children.

const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const hsh = (n) => { const x = sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// is this townsperson a child (the children's session may mark them in more than one way)
export const isChild = (p) => !!(p && (p.child || p.kid || (p.age !== undefined && p.age < 16) || (p.look && (p.look.child || p.look.kid || (p.look.age !== undefined && p.look.age < 16)))));

export const R30_KINDS = ['vendor', 'foodtruck', 'roadworks', 'site', 'delivery', 'garbage', 'stop', 'medic', 'tow', 'cafe', 'market', 'club', 'beach', 'ride'];
// the kinds that are a danger or a work zone: no children near them
export const R30_DANGER = new Set(['roadworks', 'site', 'stop', 'medic', 'tow', 'garbage']);
// the kinds the Mini edition has: none with props (Mini makes no prop meshes at all: not one draw call more), only people
// taken from its own small crowd: joggers, a dog walker, two having an argument, someone hailing a taxi
export const MINI_KINDS = new Set(['jog', 'dog', 'argue', 'cab']);
// park: needs a parking lane (a vehicle at the kerb); far: needs open ground beyond the pavement
const RULES = {
    vendor: { h: [[6.5, 20.5]], rain: 0.3, walk: 3.4, len: 8, zones: { centre: 2.6, old: 2.2, beach: 2, ind: 0.8, res: 0.5 } },
    foodtruck: { h: [[11, 15], [17.5, 23.5]], rain: 0.35, walk: 3.4, len: 12, park: 1, zones: { centre: 2.4, beach: 2, ind: 1.6, old: 1.4, res: 0.3 } },
    roadworks: { h: [[7, 17]], rain: 0.3, walk: 3.4, len: 16, park: 1, zones: { centre: 1.4, old: 1.4, res: 1.2, ind: 1.2, sub: 0.8 } },
    site: { h: [[7, 17.5]], rain: 0.35, walk: 3.4, len: 18, park: 1, zones: { centre: 1.6, old: 1, ind: 1.4, res: 0.8 } },
    delivery: { h: [[6, 15]], rain: 0.8, walk: 3.4, len: 12, park: 1, zones: { centre: 2.2, old: 2, beach: 1, ind: 1.5, res: 0.6 } },
    garbage: { h: [[5, 11]], rain: 0.8, walk: 1.7, len: 14, park: 1, zones: { centre: 1.2, old: 1.6, res: 1.8, sub: 1.4, ind: 0.8, beach: 0.8 } },
    stop: { h: [[0, 24]], rain: 1, walk: 1.7, len: 16, park: 1, zones: { centre: 0.8, old: 0.7, res: 0.8, sub: 0.9, ind: 0.6, beach: 0.7 } },
    medic: { h: [[0, 24]], rain: 1, walk: 3.4, len: 12, park: 1, zones: { centre: 0.6, old: 0.6, res: 0.4, beach: 0.5, ind: 0.3 } },
    tow: { h: [[6, 23]], rain: 1, walk: 1.7, len: 16, park: 1, zones: { centre: 0.6, old: 0.6, res: 0.7, sub: 0.8, ind: 0.8, beach: 0.5 } },
    cafe: { h: [[7.5, 22.5]], rain: 0.12, walk: 3.4, len: 9, zones: { centre: 2.4, old: 3, beach: 2.6, res: 0.6 } },
    market: { h: [[8, 15]], rain: 0.15, walk: 3.4, len: 24, zones: { centre: 1.4, old: 2, beach: 1, res: 0.8 } },
    club: { h: [[21.5, 24], [0, 3]], rain: 0.4, walk: 3.4, len: 10, zones: { centre: 2.2, beach: 2.2, old: 1.4 } },
    beach: { h: [[8.5, 18.5]], rain: 0.05, walk: 1.7, len: 10, far: 1, zones: { beach: 4 } },
    ride: { h: [[6, 21]], rain: 0.2, walk: 3.4, len: 14, zones: { centre: 1.2, beach: 2.6, old: 1, res: 1.6, sub: 1.2, open: 1.2 } },
};
// each city's own mix (1 when not named) and its own stands
const FLAV = {
    miami: { w: { club: 2.4, beach: 2, cafe: 1.4, foodtruck: 1.2, ride: 1.4, market: 0.8 }, stand: ['fruit', 'hotdog', 'fruit', 'news'], sign: 0xff3aa8 },
    newyork: { w: { vendor: 2.2, delivery: 2, garbage: 1.6, roadworks: 1.6, site: 1.8, stop: 1.1, foodtruck: 1.6, cafe: 1.2, club: 1, ride: 1.1, beach: 0.3 }, stand: ['hotdog', 'news', 'hotdog', 'fruit'], sign: 0x3ab8ff },
    atlanta: { w: { foodtruck: 1.6, market: 1.6, cafe: 1.2, site: 1.3, club: 1.2, ride: 1 }, stand: ['hotdog', 'fruit', 'news'], sign: 0xffb03a },
    losangeles: { w: { foodtruck: 2.4, ride: 2, beach: 1.8, cafe: 1.4, market: 1.2, club: 1.2 }, stand: ['fruit', 'fruit', 'hotdog', 'news'], sign: 0xb84aff },
    lasvegas: { w: { club: 3.2, cafe: 1.1, vendor: 0.8, ride: 0.6, site: 1.3, market: 0.6, beach: 0.2 }, stand: ['hotdog', 'news', 'fruit'], sign: 0xff2a6a },
    houston: { w: { foodtruck: 2.2, site: 1.5, roadworks: 1.4, market: 1.2, tow: 1.2, club: 1, beach: 0.4 }, stand: ['hotdog', 'fruit', 'news'], sign: 0x3affb0 },
};
// props (built with the same material and tint scheme as streetlife.js)
export function r30Shapes(THREE, { box, cyl, part, merge }) {
    const MP = [0, 0.6, 0, 0], MT = [1, 0.6, 0, 0], MG = [0, 0.6, 0, 1];
    const S = {
        fruitstand() {    // a trestle table with crates of fruit (tinted), an awning on two poles
            const p = [box(2.2, 0.05, 0.9, 0x8a6a42, 0, 0.85, 0, MP)];
            for (const x of [-1, 1]) for (const z of [-0.38, 0.38]) p.push(box(0.05, 0.85, 0.05, 0x5a4a3a, x, 0.42, z, MP));
            for (let k = 0; k < 5; k++) { const x = -0.88 + k * 0.44; p.push(box(0.4, 0.16, 0.36, 0xb89a6a, x, 0.96, 0.15, MP), box(0.36, 0.07, 0.32, [0xd8302a, 0xf2a020, 0x6ab030, 0xf2d040, 0xa02a60][k], x, 1.06, 0.15, MP)); }
            p.push(box(2.0, 0.14, 0.3, 0x3a8a3a, 0, 0.95, -0.25, MP));
            for (const x of [-1.05, 1.05]) p.push(cyl(0.025, 2.1, 0xd8d8d8, x, 1.05, -0.45, MP, 5));
            p.push(box(2.4, 0.04, 1.3, 0xffffff, 0, 2.1, 0.05, MT, -0.18));
            return merge(p);
        },
        newsstand() {     // a kiosk: a box with a counter, racks of papers and a roof (tinted)
            const p = [box(1.6, 1.15, 1.1, 0xffffff, 0, 0.58, -0.15, MT), box(1.7, 0.06, 0.45, 0xd8d8d4, 0, 1.18, 0.42, MP), box(1.8, 0.1, 1.6, 0x2a2c30, 0, 2.25, 0.05, MP)];
            for (const x of [-0.82, 0.82]) p.push(box(0.06, 1.1, 0.06, 0x4a4f56, x, 1.7, 0.6, MP));
            for (let k = 0; k < 4; k++) p.push(box(0.34, 0.04, 0.26, [0xf2f2ee, 0xe8e0c8, 0xf2f2ee, 0xd8d8ff][k], -0.54 + k * 0.36, 1.23, 0.42, MP, -0.2));
            for (let k = 0; k < 3; k++) p.push(box(1.5, 0.3, 0.03, [0xd82a2a, 0x2a4ad8, 0xf2c230][k], 0, 1.4 + k * 0.28, -0.69, MP));
            return merge(p);
        },
        menu() {          // an A-frame menu board
            return merge([box(0.6, 0.85, 0.04, 0x1c1c20, 0, 0.5, 0.14, MP, 0.25), box(0.6, 0.85, 0.04, 0x1c1c20, 0, 0.5, -0.14, MP, -0.25), box(0.5, 0.6, 0.01, 0xf2f2ee, 0, 0.55, 0.17, MG, 0.25)]);
        },
        hatch() {         // the open serving hatch of a food truck: an awning and a lit counter (stuck to the truck's side)
            return merge([box(2.6, 0.04, 0.8, 0xffffff, 0, 2.5, 0.35, MT, 0.2), box(2.4, 0.9, 0.02, 0xfff2d0, 0, 1.75, 0.01, MG), box(2.4, 0.05, 0.3, 0xb8bcc2, 0, 1.3, 0.15, MP), box(0.5, 0.12, 0.3, 0xffffff, -0.8, 2.36, 0.05, MT)]);
        },
        hole() {          // a hole in the road with a rim of broken tarmac and a heap of spoil
            return merge([box(2.4, 0.02, 1.4, 0x1a1612, 0, 0.012, 0, MP), box(2.6, 0.05, 0.12, 0x3a3836, 0, 0.03, 0.75, MP), box(2.6, 0.05, 0.12, 0x3a3836, 0, 0.03, -0.75, MP), box(0.12, 0.05, 1.5, 0x3a3836, 1.3, 0.03, 0, MP), box(0.12, 0.05, 1.5, 0x3a3836, -1.3, 0.03, 0, MP),
                part(new THREE.ConeGeometry(0.9, 0.7, 7), 0x5a4a38, 2.2, 0.35, 0.2, 0, 0, 0, MP)]);
        },
        digger() {        // a mini digger: tracks, a cab, the arm and the bucket (yellow, tinted)
            const p = [box(1.0, 0.35, 1.7, 0x1c1c1e, -0.4, 0.18, 0, MP), box(1.0, 0.35, 1.7, 0x1c1c1e, 0.4, 0.18, 0, MP), box(1.2, 0.5, 1.3, 0xffffff, 0, 0.62, -0.1, MT), box(0.9, 0.95, 0.85, 0x2a3a48, 0.05, 1.35, -0.25, MP), box(1.0, 0.06, 1.0, 0xffffff, 0.05, 1.85, -0.25, MT)];
            p.push(box(0.18, 0.18, 1.5, 0xffffff, -0.3, 1.2, 0.95, MT, 0.55), box(0.16, 0.16, 1.0, 0xffffff, -0.3, 1.05, 1.85, MT, -0.9), box(0.5, 0.35, 0.35, 0x3a3a3e, -0.3, 0.5, 2.2, MP));
            return merge(p);
        },
        paddle() {        // a STOP / SLOW paddle (held)
            return merge([cyl(0.015, 1.5, 0xd8d8d8, 0, 0.55, 0, MP, 5), cyl(0.24, 0.02, 0xd82a2a, 0, 1.4, 0, MP, 8, PI / 2), box(0.3, 0.06, 0.025, 0xf2f2ee, 0, 1.4, 0.0, MP)]);
        },
        shovel() {        // held
            return merge([cyl(0.018, 1.2, 0x8a6a42, 0, 0.0, 0, MP, 5), box(0.22, 0.28, 0.02, 0x5a5f66, 0, -0.68, 0.02, MP)]);
        },
        hoarding() {      // one 2.4 m panel of site hoarding on feet (tinted print)
            return merge([box(2.4, 2.2, 0.06, 0xffffff, 0, 1.25, 0, MT), box(2.4, 0.12, 0.08, 0x1a1a1c, 0, 2.38, 0, MP), box(0.12, 0.1, 0.7, 0x3a3a3e, -1.0, 0.05, 0, MP), box(0.12, 0.1, 0.7, 0x3a3a3e, 1.0, 0.05, 0, MP), box(1.4, 0.3, 0.07, 0xf2f2ee, 0, 1.6, 0.0, MP)]);
        },
        dolly() {         // a hand truck with three boxes on it
            return merge([box(0.05, 1.25, 0.05, 0xd82a2a, -0.2, 0.65, 0, MP), box(0.05, 1.25, 0.05, 0xd82a2a, 0.2, 0.65, 0, MP), box(0.45, 0.04, 0.3, 0x4a4f56, 0, 0.04, 0.12, MP), cyl(0.1, 0.06, 0x1a1a1c, -0.24, 0.1, -0.05, MP, 8, 0, 0, PI / 2), cyl(0.1, 0.06, 0x1a1a1c, 0.24, 0.1, -0.05, MP, 8, 0, 0, PI / 2),
                box(0.42, 0.32, 0.32, 0xb8946a, 0, 0.24, 0.12, MP), box(0.42, 0.32, 0.32, 0xa8845a, 0, 0.57, 0.12, MP), box(0.36, 0.28, 0.3, 0xb8946a, 0, 0.87, 0.12, MP)]);
        },
        boxes() { return merge([box(0.5, 0.4, 0.4, 0xb8946a, 0, 0.2, 0, MP), box(0.5, 0.4, 0.4, 0xa8845a, 0.55, 0.2, 0.05, MP), box(0.45, 0.35, 0.4, 0xb8946a, 0.25, 0.58, 0, MP)]); },
        wheelie() {       // a wheelie bin (tinted lid colour)
            return merge([box(0.58, 0.95, 0.72, 0x2a3a2c, 0, 0.5, 0, MP, 0, 0, 0), box(0.62, 0.06, 0.78, 0xffffff, 0, 1.0, 0, MT), cyl(0.09, 0.05, 0x1a1a1c, -0.27, 0.09, -0.32, MP, 8, 0, 0, PI / 2), cyl(0.09, 0.05, 0x1a1a1c, 0.27, 0.09, -0.32, MP, 8, 0, 0, PI / 2)]);
        },
        bags() { return merge([part(new THREE.IcosahedronGeometry(0.3, 0), 0x1a1a1c, 0, 0.26, 0, 0, 0, 0, MP, 1, 0.85, 1), part(new THREE.IcosahedronGeometry(0.26, 0), 0x2a2a2e, 0.45, 0.22, 0.1, 0.3, 0, 0, MP, 1, 0.8, 1), part(new THREE.IcosahedronGeometry(0.24, 0), 0x1a1a1c, 0.2, 0.55, 0.05, 0, 0.5, 0, MP)]); },
        beacon() {        // a flashing light bar (on the roof of a scene vehicle; tinted, the glow switched each frame)
            return merge([box(1.2, 0.1, 0.25, 0x1a1a1c, 0, 0.05, 0, MP), box(0.55, 0.12, 0.22, 0xffffff, -0.3, 0.14, 0, MG), box(0.55, 0.12, 0.22, 0xffffff, 0.3, 0.14, 0, MG)]);
        },
        stretcher() { return merge([box(0.6, 0.12, 2.0, 0xf2f2ee, 0, 0.75, 0, MP), box(0.6, 0.04, 2.0, 0x2a2a2e, 0, 0.68, 0, MP), box(0.04, 0.6, 0.04, 0x9aa0a8, -0.25, 0.38, 0.8, MP), box(0.04, 0.6, 0.04, 0x9aa0a8, 0.25, 0.38, 0.8, MP), box(0.04, 0.6, 0.04, 0x9aa0a8, -0.25, 0.38, -0.8, MP), box(0.04, 0.6, 0.04, 0x9aa0a8, 0.25, 0.38, -0.8, MP), box(0.5, 0.18, 0.4, 0xd82a2a, 0, 0.9, 0.6, MP)]); },
        medbag() { return merge([box(0.5, 0.3, 0.28, 0xd82a2a, 0, 0.15, 0, MP), box(0.16, 0.05, 0.02, 0xf2f2ee, 0, 0.18, 0.145, MP), box(0.05, 0.16, 0.02, 0xf2f2ee, 0, 0.18, 0.145, MP)]); },
        table() {         // a café table for two and its parasol pole (the parasol is its own prop)
            return merge([cyl(0.38, 0.03, 0xe8e4dc, 0, 0.74, 0, MP, 12), cyl(0.03, 0.72, 0x3a3a3e, 0, 0.37, 0, MP, 6), cyl(0.24, 0.03, 0x3a3a3e, 0, 0.02, 0, MP, 8), cyl(0.045, 0.08, 0xf2f2ee, 0.12, 0.8, 0.05, MP, 8), cyl(0.045, 0.08, 0xf2f2ee, -0.15, 0.8, -0.06, MP, 8)]);
        },
        cafechair() {     // a bistro chair
            const p = [cyl(0.2, 0.04, 0xffffff, 0, 0.46, 0, MT, 10), box(0.36, 0.34, 0.03, 0xffffff, 0, 0.66, -0.18, MT)];
            for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) p.push(cyl(0.015, 0.46, 0x2a2a2e, x, 0.23, z, MP, 4));
            return merge(p);
        },
        parasol() { return merge([cyl(0.025, 2.1, 0xe8e4dc, 0, 1.05, 0, MP, 5), part(new THREE.ConeGeometry(1.25, 0.45, 8, 1, true), 0xffffff, 0, 2.2, 0, 0, 0, 0, MT)]); },
        stall() {         // a market stall: a 3 m canopy on four legs over a table (canopy tinted)
            const p = [box(2.8, 0.05, 1.0, 0xe8e4dc, 0, 0.8, 0.1, MP), box(2.8, 0.75, 0.02, 0xffffff, 0, 0.42, 0.6, MT)];
            for (const x of [-1.45, 1.45]) for (const z of [-0.95, 0.95]) p.push(cyl(0.025, 2.3, 0xd8d8d8, x, 1.15, z, MP, 5));
            p.push(part(new THREE.ConeGeometry(2.15, 0.5, 4, 1, true), 0xffffff, 0, 2.55, 0, 0, PI / 4, 0, MT, 1, 1, 0.68));
            for (let k = 0; k < 6; k++) p.push(box(0.36, 0.14, 0.3, [0xd8302a, 0xf2a020, 0x6ab030, 0xf2d040, 0xa06a3a, 0x8a3aa0][k], -1.1 + k * 0.44, 0.9, 0.2, MP));
            return merge(p);
        },
        rope() {          // a run of rope between two posts (1.8 m)
            return merge([cyl(0.05, 1.0, 0xd8b040, -0.9, 0.5, 0, MP, 8), cyl(0.05, 1.0, 0xd8b040, 0.9, 0.5, 0, MP, 8), cyl(0.15, 0.04, 0xd8b040, -0.9, 0.02, 0, MP, 8), cyl(0.15, 0.04, 0xd8b040, 0.9, 0.02, 0, MP, 8), cyl(0.03, 1.8, 0xb01a3a, 0, 0.82, 0, MP, 5, 0, 0, PI / 2)]);
        },
        clubsign() {      // a glowing standing sign by the door (tinted glow)
            return merge([box(0.1, 2.0, 0.1, 0x1a1a1c, 0, 1.0, 0, MP), box(1.4, 0.6, 0.12, 0x1a1a1c, 0, 2.2, 0, MP), box(1.25, 0.45, 0.02, 0xffffff, 0, 2.2, 0.07, [1, 0.6, 0, 1])]);
        },
        towel() { return merge([box(0.9, 0.015, 1.8, 0xffffff, 0, 0.01, 0, MT), box(0.9, 0.016, 0.25, 0xf2f2ee, 0, 0.012, 0.6, MP)]); },
        cooler() { return merge([box(0.6, 0.38, 0.38, 0xffffff, 0, 0.19, 0, MT), box(0.62, 0.06, 0.4, 0xf2f2ee, 0, 0.4, 0, MP)]); },
        bicycle() {       // a bicycle (origin on the ground under the saddle, +z forwards; frame tinted)
            const p = [];
            for (const z of [-0.52, 0.52]) p.push(part(new THREE.TorusGeometry(0.33, 0.025, 4, 14), 0x1a1a1c, 0, 0.35, z, 0, PI / 2, 0, MP));
            p.push(box(0.04, 0.04, 0.7, 0xffffff, 0, 0.62, 0.05, MT, -0.15), box(0.04, 0.55, 0.04, 0xffffff, 0, 0.55, -0.12, MT, 0.25), box(0.04, 0.5, 0.04, 0xffffff, 0, 0.6, 0.45, MT, -0.3), box(0.04, 0.04, 0.55, 0xffffff, 0, 0.36, -0.28, MT));
            p.push(box(0.12, 0.05, 0.24, 0x1a1a1c, 0, 0.86, -0.15, MP), box(0.5, 0.03, 0.03, 0x2a2a2e, 0, 0.96, 0.52, MP));
            return merge(p);
        },
        skateboard() { return merge([box(0.21, 0.025, 0.8, 0xffffff, 0, 0.08, 0, MT), box(0.18, 0.03, 0.05, 0x9aa0a8, 0, 0.055, 0.25, MP), box(0.18, 0.03, 0.05, 0x9aa0a8, 0, 0.055, -0.25, MP), cyl(0.03, 0.04, 0xf2f2ee, 0.09, 0.03, 0.25, MP, 6, 0, 0, PI / 2), cyl(0.03, 0.04, 0xf2f2ee, -0.09, 0.03, 0.25, MP, 6, 0, 0, PI / 2), cyl(0.03, 0.04, 0xf2f2ee, 0.09, 0.03, -0.25, MP, 6, 0, 0, PI / 2), cyl(0.03, 0.04, 0xf2f2ee, -0.09, 0.03, -0.25, MP, 6, 0, 0, PI / 2)]); },
    };
    const CAP = { fruitstand: 3, newsstand: 3, menu: 4, hatch: 2, hole: 2, digger: 2, paddle: 3, shovel: 6, hoarding: 18, dolly: 3, boxes: 4, wheelie: 10, bags: 6, beacon: 6, stretcher: 2, medbag: 2, table: 12, cafechair: 24, parasol: 12, stall: 8, rope: 8, clubsign: 2, towel: 14, cooler: 4, bicycle: 6, skateboard: 6 };
    // drawn each frame (placed from the figures or flashing), not only when the scenes change
    const HELD = { paddle: 1, shovel: 1, beacon: 1, bicycle: 1, skateboard: 1 };
    return { S, CAP, HELD };
}

// ------------------------------------------------------------------ install into StreetLife (called by streetlife.js)
export function installR30(proto, K) {
    const { RULE, SL_KINDS, FLAVOUR, CITY, cycleUps, churn } = K;
    for (const k of R30_KINDS) { RULE[k] = RULES[k]; if (!SL_KINDS.includes(k)) SL_KINDS.push(k); }
    for (const [c, f] of Object.entries(FLAV)) if (FLAVOUR[c]) Object.assign(FLAVOUR[c].w, f.w);
    const F = FLAV[CITY] || FLAV.miami;
    const B = proto.build, L = proto.life;

    // a scene vehicle: a parked car of the parked-car system at (a along, b out), facing yaw; null when there is no room
    proto.vehicle = function (sc, kind, a, b, yaw, color = 0xf2f2ee) {
        const g = this.game, P = g.parked, s = sc.site;
        if (!P || !P.buckets) return null;
        const x = s.x + s.ux * a + s.nx * b, z = s.z + s.uz * a + s.nz * b;
        const y = g.world.groundAt(x, z, s.y + 2);
        if (Math.abs(y - s.y) > 0.8) return null;
        // (the parked cars in the way are hidden while the scene is there)
        const hid = sc.hid || (sc.hid = []);
        P.near(x, z, 8, (c) => { if (!c.scene && Math.hypot(c.x - x, c.z - z) < 6.2) { c.taken = true; if (c.col) c.col.alive = false; hid.push(c); } });
        const c = { x, z, y, rot: yaw, kind, color, model: true, scene: sc, fit: null };
        const key = P.key(x, z);
        let bk = P.buckets.get(key); if (!bk) P.buckets.set(key, bk = []);
        bk.push(c);
        const pr = K.PROFILES && K.PROFILES[kind];
        if (pr) c.col = g.world.colliders.addOBB(x, z, pr.L / 2 - 0.05, pr.W / 2 - 0.05, PI / 2 - yaw, y, y + pr.H, { parked: c });
        P.dirty = true;
        (sc.cars || (sc.cars = [])).push(c);
        return c;
    };
    proto.dropCars = function (sc) {
        const g = this.game, P = g.parked;
        if (!P) return;
        const gone = [];
        for (const c of sc.cars || []) {
            const key = P.key(c.x, c.z), bk = P.buckets.get(key);
            if (bk) { const i = bk.indexOf(c); if (i >= 0) { bk[i] = bk[bk.length - 1]; bk.pop(); } if (!bk.length) P.buckets.delete(key); }
            if (c.col) gone.push(c.col);
            c.col = null;
        }
        if (gone.length) g.world.colliders.removeList(gone);
        for (const c of sc.hid || []) { c.taken = false; if (c.col) c.col.alive = true; }
        sc.cars = null; sc.hid = null;
        P.dirty = true;
    };
    // birds by a scene (pigeons by food, gulls on the beach): the animals' own flocks, which scatter as theirs do
    proto.birds = function (sc, key, a, b, n) {
        const A = this.game.animals, s = sc.site;
        if (!A || !A.spawn || (this.game.quality && this.game.quality.name === 'verylow')) return;
        const x = s.x + s.ux * a + s.nx * b, z = s.z + s.uz * a + s.nz * b;
        const f = A.spawn(key, x, z, { n, r: 6, role: 'flock' });
        const one = Array.isArray(f) ? f[0] : f;
        if (one && one.group) sc.flock = one.group;
    };
    // the parking lane's middle, measured out from the pavement's middle (negative: towards the road)
    const laneB = (s) => -(s.walk / 2 + 1.25);
    const kerbYaw = function (s) { return this.yawOf(s, s.side > 0 ? 1 : -1, 0); };      // (traffic drives on the right)
    const okPark = (s) => !!s.park;
    const R = (o) => o;

    // ------------------------------------------------------------- vendor
    B.vendor = function (sc, s) {
        const Bd = sc.band, h = this.game.hour;
        let stand = F.stand[Math.floor(s.seed * 733) % F.stand.length];
        if (stand === 'news' && h > 13) stand = 'hotdog';
        sc.stand = stand;
        const fy = this.yawOf(s, 0, -1), b = Math.min(0.6, Bd - 0.6);
        if (stand === 'hotdog') this.prop(sc, 'cart', 0, b, this.yawOf(s, -1, 0) + PI / 2, [0xd8d8d4, 0xf2c230, 0x2a6ad8][Math.floor(s.seed * 17) % 3], { lamp: 1 });
        else if (stand === 'fruit') this.prop(sc, 'fruitstand', 0, Bd - 0.5, fy, [0x2a8a5a, 0xd83a2a, 0xf2c230, 0x2a6ad8][Math.floor(s.seed * 19) % 4]);
        else this.prop(sc, 'newsstand', 0, Bd - 0.6, fy, [0x2a5a3a, 0x2a3a6a, 0x6a2a2a][Math.floor(s.seed * 23) % 3]);
        sc.main = stand === 'hotdog' ? this.member(sc, 1.25, b, this.yawOf(s, -1, 0), 'chef', this.rec('slServe', { role: 'seller' }))
            : this.member(sc, 0, Bd + 0.15 > s.walk / 2 ? Bd - 1.15 : Bd + 0.1, fy, 'shop', this.rec('slServe', { role: 'seller', ups: ['slServe', 'listen', 'talk', 'slServe'] }));
        if (!sc.main && stand !== 'hotdog') sc.main = this.member(sc, -1.4, Bd - 0.5, fy, 'shop', this.rec('listen', { role: 'seller', ups: ['slServe', 'listen', 'talk'] }));
        if (!sc.main) return false;
        const n = 1 + Math.floor(this.rnd() * 3);
        for (let k = 0; k < n; k++) this.customer(sc, (k - 1) * 0.8 + (stand === 'hotdog' ? -0.2 : 0), stand === 'hotdog' ? b - 1.1 : Bd - 1.6);
        if (stand !== 'news') this.birds(sc, 'pigeon', -3, -0.6, 4 + Math.floor(this.rnd() * 4));
        sc.next = 12 + this.rnd() * 10;
        return true;
    };
    // a customer at a stand: talks, takes something, leaves (a cup or a snack in the hand some of the time)
    proto.customer = function (sc, a, b) {
        const s = sc.site, r = this.focus(sc, this.rec(['talk', 'listen', 'text', null][Math.floor(this.rnd() * 4)], { role: 'buy', ups: ['talk', 'listen', 'give', null] }), 0, sc.band - 0.5, 1.2);
        r.until = sc.t + 15 + this.rnd() * 25;
        return this.member(sc, a, Math.max(b, -s.walk / 2 + 0.45), this.yawOf(s, -a * 0.3, 1), 'ped', r);
    };
    L.vendor = function (sc, P) {
        if (!sc.main) return true;
        for (const p of sc.members) { const r = p.scene; if (r && r.role === 'buy' && r.until && sc.t > r.until) this.release(p); }
        cycleUps.call(this, sc, 6);
        let n = 0; for (const p of sc.members) if (p.scene && p.scene.role === 'buy') n++;
        if (n < 3 && this.rnd() < 0.18) { const r = this.focus(sc, this.rec('talk', { role: 'buy', ups: ['talk', 'listen', 'give', null] }), 0, sc.band - 0.5, 1.2); r.until = sc.t + 15 + this.rnd() * 25; this.recruit(sc, -3, 3, r, 0, sc.band - 0.5); }
        if (this.nearPlayer(sc, P, 3.2)) this.say(sc, sc.main, 'sceneCart');
        return false;
    };

    // ------------------------------------------------------------- food truck
    B.foodtruck = function (sc, s) {
        if (!okPark(s)) return false;
        const yaw = kerbYaw.call(this, s), lb = laneB(s);
        const car = this.vehicle(sc, 'stepvan', 0, lb, yaw, [0xf2c230, 0xd83a2a, 0x2aa6b8, 0xe85aa0, 0x3a8a3a][Math.floor(s.seed * 29) % 5]);
        if (!car) return false;
        // the hatch on the truck's kerb side, the menu board on the pavement
        this.prop(sc, 'hatch', 0.2, lb + 1.12, this.yawOf(s, 0, 1), [0xf2c230, 0xd83a2a, 0x2a6ad8][Math.floor(s.seed * 7) % 3]);
        this.prop(sc, 'menu', 3.6, -s.walk / 2 + 0.7, this.yawOf(s, 1, 0));
        sc.qb = -s.walk / 2 + 0.7; sc.qn = 0; sc.qa0 = 0.6; sc.qdir = -1;
        const up = this.yawOf(s, 0, -1);
        const n = 2 + Math.floor(this.rnd() * 4);
        for (let k = 0; k < n; k++) { const a = 0.6 - k * 0.85; if (!this.member(sc, a, sc.qb + (k ? 0.35 : 0), k ? this.yawOf(s, 1, 0) : up, 'ped', this.rec([null, 'text', 'phoneText', 'listen'][Math.floor(this.rnd() * 4)], { role: 'queue' }))) break; sc.qn++; }
        // a few eating at the side
        for (let k = 0; k < 2; k++) this.member(sc, 3 + k * 0.9, Math.min(1.0, sc.band - 0.3), this.yawOf(s, k ? -1 : 1, 0), 'ped', this.rec('pour', { role: 'eat', ups: ['pour', 'talk', 'listen'] }));
        sc.main = sc.members[0] || null;
        this.birds(sc, 'pigeon', 5, 0.5, 4 + Math.floor(this.rnd() * 5));
        sc.next = 12 + this.rnd() * 8;
        return sc.qn >= 1;
    };
    L.foodtruck = function (sc, P) {
        const Q = sc.members.filter((p) => p.scene && p.scene.role === 'queue').sort((x, y) => y.scene.a - x.scene.a);
        if (sc.t > sc.next && Q.length) { sc.next = sc.t + 14 + this.rnd() * 10; const head = Q.shift(); this.release(head, 1); this.stats.left++; }
        for (let k = 0; k < Q.length; k++) { const p = Q[k], r = p.scene, a = 0.6 - k * 0.85; if (!r.walking && p.mode === 'idle' && a - r.a > 0.3) { r.yaw = this.yawOf(sc.site, 1, 0); this.walkTo(p, a, sc.qb); } }
        if (Q.length < 6 && this.rnd() < 0.3) { const a = 0.6 - Q.length * 0.85, r = this.rec([null, 'text', 'phoneText'][Math.floor(this.rnd() * 3)], { role: 'queue' }); const p = this.recruit(sc, a - 3.5, a + 0.2, r, 4, sc.qb); if (p) { r.yaw = this.yawOf(sc.site, 1, 0); this.walkTo(p, a, sc.qb); } }
        cycleUps.call(this, sc, 7);
        if (this.nearPlayer(sc, P, 4)) { const q = Q[0]; if (q) this.say(sc, q, 'sceneCart'); }
        return Q.length === 0 && sc.t > 30;
    };

    // ------------------------------------------------------------- road works
    B.roadworks = function (sc, s) {
        if (!okPark(s)) return false;
        const lb = laneB(s), yaw = kerbYaw.call(this, s), dir = s.side > 0 ? 1 : -1;
        this.prop(sc, 'hole', 0, lb, this.yawOf(s, 1, 0));
        this.prop(sc, 'digger', -dir * 4.2, lb, this.yawOf(s, dir, 0), 0xf2c230);
        // cones round it in the lane (a taper at the end traffic comes from), barriers at the kerb
        for (let k = -3; k <= 3; k++) this.prop(sc, 'cone', k * 1.6, lb - 1.05, 0);
        for (let k = 1; k <= 3; k++) this.prop(sc, 'cone', -dir * (4.8 + k * 1.6), lb - 1.15 + k * 0.38, 0);
        this.prop(sc, 'barrier', -2.2, -s.walk / 2 + 0.35, this.yawOf(s, 1, 0)); this.prop(sc, 'barrier', 2.2, -s.walk / 2 + 0.35, this.yawOf(s, 1, 0));
        this.vehicle(sc, 'dump', dir * 9.5, lb, yaw, 0xf2f2ee) || this.vehicle(sc, 'flatbed', dir * 9.5, lb, yaw, 0xf2f2ee);
        // workers: two by the hole (shovels), one at the digger, a flagger at the near end, on the pavement edge
        const kerb = -s.walk / 2 + 0.4;
        sc.main = this.member(sc, -0.8, kerb, this.yawOf(s, 0.3, -1), 'builder', this.rec('swing', { role: 'dig', held: 'shovel', ups: ['swing', 'swing', 'listen', 'pick'] }));
        this.member(sc, 1.2, kerb, this.yawOf(s, -0.3, -1), 'builder', this.rec('pick', { role: 'dig', held: 'shovel', ups: ['swing', 'pick', 'slClipboard'] }));
        this.member(sc, -dir * 6.4, kerb + 0.2, this.yawOf(s, -dir, -1), 'builder', this.rec('slHalt', { role: 'flag', held: 'paddle', ups: ['slHalt', 'slHalt', 'wave', 'slLookOut'] }));
        this.member(sc, 3.2, kerb + 0.9, this.yawOf(s, -1, -0.5), 'builder', this.rec('slClipboard', { role: 'boss', ups: ['slClipboard', 'talkPoint', 'phoneTalk'] }));
        sc.noise = 'works';
        return sc.members.length >= 2;
    };
    L.roadworks = function (sc) {
        cycleUps.call(this, sc, 5);
        for (const p of sc.members) { const r = p.scene; if (r && r.role === 'dig') r.held = r.up === 'swing' || r.up === 'pick' ? 'shovel' : null; if (r && r.role === 'flag') r.held = 'paddle'; }
        return sc.members.length === 0;
    };

    // ------------------------------------------------------------- building site
    B.site = function (sc, s) {
        if (!okPark(s)) return false;
        const back = s.walk / 2 - 0.25, fy = this.yawOf(s, 0, -1);
        // hoarding along the back of the pavement where it is free (a gap for the gate in the middle)
        let n = 0;
        for (let k = -3; k <= 3; k++) { if (k === 0) continue; const a = k * 2.45; if (!this.free(s, a, back - 0.3)) continue; this.prop(sc, 'hoarding', a, back, fy, [0x2a6a44, 0xf2f2ee, 0x1c2c58, 0xe8b830][Math.floor(s.seed * 13) % 4]); n++; }
        if (n < 3) return false;
        this.prop(sc, 'barrier', 0, back - 0.6, fy);
        const yaw = kerbYaw.call(this, s);
        this.vehicle(sc, 'mixer', 0, laneB(s), yaw, 0xf2f2ee);
        for (const a of [-5.5, 5.5]) this.prop(sc, 'cone', a, -s.walk / 2 + 0.4, 0);
        sc.main = this.member(sc, 0.9, back - 1.0, this.yawOf(s, -0.5, -1), 'builder', this.rec('slClipboard', { role: 'boss', ups: ['slClipboard', 'talkPoint', 'phoneTalk', 'slLookOut'] }));
        this.member(sc, -1.0, back - 0.9, this.yawOf(s, 1, -0.4), 'builder', this.rec('carryBox', { role: 'work', ups: ['carryBox', 'listen', 'talk'] }));
        this.member(sc, -2.2, -s.walk / 2 + 0.55, this.yawOf(s, 0, -1), 'builder', this.rec('slHalt', { role: 'work', ups: ['slHalt', 'wave', 'listen'] }));
        this.prop(sc, 'boxes', 2.4, back - 0.9, fy);
        sc.noise = 'works';
        return sc.members.length >= 2;
    };
    L.site = function (sc) { cycleUps.call(this, sc, 8); return sc.members.length === 0; };

    // ------------------------------------------------------------- delivery
    B.delivery = function (sc, s) {
        if (!okPark(s)) return false;
        const yaw = kerbYaw.call(this, s), dir = s.side > 0 ? 1 : -1;
        const car = this.vehicle(sc, this.rnd() < 0.5 ? 'boxtruck' : 'stepvan', 0, laneB(s), yaw, [0xf2f2ee, 0x6a4a2a, 0x2a4a9a][Math.floor(s.seed * 11) % 3]);
        if (!car) return false;
        // the driver at the back of the truck with the hand truck, boxes on the pavement
        const back = -dir * 3.6;
        this.prop(sc, 'dolly', back, -s.walk / 2 + 0.7, this.yawOf(s, 0, 1));
        this.prop(sc, 'boxes', back - dir * 1.1, -s.walk / 2 + 0.8, this.yawOf(s, 1, 0));
        sc.main = this.member(sc, back + dir * 0.4, -s.walk / 2 + 1.25, this.yawOf(s, 0, 1), 'delivery', this.rec('carryBox', { role: 'carry', ups: ['carryBox', 'carryBox', 'slClipboard', 'phoneTalk'] }));
        if (this.rnd() < 0.5) this.member(sc, back + dir * 1.6, Math.min(1.2, sc.band - 0.2), this.yawOf(s, -dir, 0), 'shop', this.rec('slClipboard', { role: 'sign', ups: ['slClipboard', 'talk', 'listen'] }));
        sc.next = 50 + this.rnd() * 40;
        return !!sc.main;
    };
    L.delivery = function (sc) {
        if (!sc.main) return true;
        cycleUps.call(this, sc, 6);
        // (the driver walks to and fro between the truck and the door)
        const p = sc.main, r = p.scene;
        if (r && !r.walking && p.mode === 'idle' && sc.t % 12 === 6) { const s = sc.site, to = r.b > 0 ? -s.walk / 2 + 0.8 : Math.min(1.3, sc.band); r.yaw = this.yawOf(s, 0, to > r.b ? 1 : -1); this.walkTo(p, r.a + (this.rnd() - 0.5) * 0.6, to); }
        return sc.t > sc.next;
    };

    // ------------------------------------------------------------- garbage round
    B.garbage = function (sc, s) {
        if (!okPark(s)) return false;
        const yaw = kerbYaw.call(this, s), dir = s.side > 0 ? 1 : -1;
        const car = this.vehicle(sc, 'garbage', 0, laneB(s), yaw);
        if (!car) return false;
        this.beacon(sc, car, 0xffa020, 3.1, -0.6);
        // bins at the kerb ahead of the truck, a pile of bags
        for (let k = 0; k < 3; k++) this.prop(sc, 'wheelie', dir * (5.5 + k * 1.3), -s.walk / 2 + 0.55, this.yawOf(s, 0, -1), [0x2a6ad8, 0x3a8a3a, 0x4a4f56][k]);
        this.prop(sc, 'bags', dir * 9.6, -s.walk / 2 + 0.6, 0);
        sc.main = this.member(sc, -dir * 4.6, -s.walk / 2 + 0.45, this.yawOf(s, -dir, 0), 'builder', this.rec('pour', { role: 'crew', ups: ['pour', 'push', 'reach', 'listen'] }), { shirt: 0xf26a1a });
        this.member(sc, dir * 4.6, -s.walk / 2 + 0.45, this.yawOf(s, dir, 0), 'builder', this.rec('push', { role: 'crew', ups: ['push', 'reach', 'pour'] }), { shirt: 0xf26a1a });
        sc.next = 40 + this.rnd() * 25;
        sc.noise = 'garbage';
        return !!sc.main;
    };
    L.garbage = function (sc) {
        cycleUps.call(this, sc, 4);
        // (bin by bin: one goes into the truck every so often)
        if (sc.t % 9 === 0) { const i = sc.props.findIndex((q) => q.k === 'wheelie' || q.k === 'bags'); if (i >= 0) { sc.props.splice(i, 1); this.propsDirty = true; } }
        return sc.t > sc.next || sc.members.length === 0;
    };
    // a flashing light bar on a scene vehicle's roof (h: the roof's height, along: forwards from the middle)
    proto.beacon = function (sc, car, hex, h, along) {
        (sc.flash || (sc.flash = [])).push({ x: car.x + sin(car.rot) * along, z: car.z + cos(car.rot) * along, y: car.y + h, yaw: car.rot + PI / 2, hex, two: hex === 0 });
    };

    // ------------------------------------------------------------- police traffic stop
    B.stop = function (sc, s) {
        if (!okPark(s)) return false;
        const yaw = kerbYaw.call(this, s), dir = s.side > 0 ? 1 : -1, lb = laneB(s);
        const car = this.vehicle(sc, ['saloon', 'hatch', 'suv', 'pickup', 'muscle'][Math.floor(s.seed * 37) % 5], dir * 3.2, lb, yaw, [0x2a2a30, 0xd8d8d4, 0x8a1a1a, 0x2a4a8a, 0x5a5f66][Math.floor(s.seed * 41) % 5]);
        const cop = this.vehicle(sc, CITY === 'newyork' || CITY === 'losangeles' ? 'police' : 'policecharger', -dir * 3.6, lb, yaw, 0xf2f2ee);
        if (!car || !cop) return false;
        this.beacon(sc, cop, 0, 1.55, -0.3);
        // one officer at the driver's side would be in traffic: they stand at the passenger window (the kerb side), the
        // other at the back of the police car; the driver looks out
        sc.main = this.member(sc, dir * 3.0, -s.walk / 2 + 0.35, this.yawOf(s, 0, -1), 'police', this.rec('talk', { role: 'cop', ups: ['talk', 'listen', 'slClipboard', 'talkPoint'] }));
        this.member(sc, -dir * 3.4, -s.walk / 2 + 0.45, this.yawOf(s, dir, -0.6), 'police', this.rec('phoneTalk', { role: 'cop', ups: ['listen', 'phoneTalk', 'idle'] }));
        if (!sc.main) return false;
        sc.slots = [[-dir * 1.5, 1.2], [dir * 7, 0.9], [-dir * 8, 1.1]];
        const n = this.rnd() < 0.6 ? 1 + Math.floor(this.rnd() * 2) : 0;
        for (let k = 0; k < n; k++) { const q = sc.slots[k]; this.watcher(sc, q[0], Math.min(q[1], sc.band - 0.1), dir * 3.2, lb, 0.4); }
        sc.next = 60 + this.rnd() * 60;
        return true;
    };
    L.stop = function (sc, P) {
        if (!sc.main) return true;
        cycleUps.call(this, sc, 7);
        churn.call(this, sc, 0, laneB(sc.site), 2, -9, 9, 0.4);
        if (this.nearPlayer(sc, P, 4)) this.say(sc, sc.main, 'sceneFilm');
        return sc.t > sc.next;
    };

    // ------------------------------------------------------------- ambulance
    B.medic = function (sc, s) {
        if (!okPark(s)) return false;
        const yaw = kerbYaw.call(this, s), dir = s.side > 0 ? 1 : -1;
        const amb = this.vehicle(sc, 'ambulance', -dir * 1.5, laneB(s), yaw);
        if (!amb) return false;
        this.beacon(sc, amb, 0, 2.95, 0.8);
        // the patient (an adult, lying on the pavement), two paramedics kneeling, a stretcher, the bag
        const b = Math.min(0.5, sc.band - 0.8);
        sc.main = this.member(sc, dir * 3.0, b, this.yawOf(s, 1, 0), 'office', this.rec(null, { role: 'patient', body: 'down' }));
        if (!sc.main) return false;
        this.member(sc, dir * 3.0, b - 0.75, this.yawOf(s, 0, 1), 'medic', this.rec('reach', { role: 'para', body: 'crouchIdle', ups: ['reach', 'listen', 'reach', 'talk'] }));
        this.member(sc, dir * 3.9, b + 0.65, this.yawOf(s, -0.5, -1), 'medic', this.rec('reach', { role: 'para', body: 'crouchIdle', ups: ['reach', 'phoneTalk', 'reach'] }));
        this.prop(sc, 'stretcher', dir * 0.6, -s.walk / 2 + 0.6, this.yawOf(s, 1, 0));
        this.prop(sc, 'medbag', dir * 2.2, b - 0.5, this.yawOf(s, 1, 0));
        sc.slots = [[dir * 7, 0.6], [dir * 7.8, -0.4], [-dir * 3.5, 1.2], [dir * 8.2, 1.0]];
        const n = 1 + Math.floor(this.rnd() * 3);
        for (let k = 0; k < n; k++) { const q = sc.slots[k]; this.watcher(sc, q[0], Math.min(q[1], sc.band), dir * 3, b, 0.35); }
        sc.next = 70 + this.rnd() * 40;
        return true;
    };
    L.medic = function (sc) {
        if (!sc.main) return true;
        cycleUps.call(this, sc, 6);
        churn.call(this, sc, 0, 0, 4, -9, 9, 0.35);
        return sc.t > sc.next;
    };

    // ------------------------------------------------------------- tow truck
    B.tow = function (sc, s) {
        if (!okPark(s)) return false;
        const yaw = kerbYaw.call(this, s), dir = s.side > 0 ? 1 : -1, lb = laneB(s);
        const car = this.vehicle(sc, ['saloon', 'hatch', 'suv'][Math.floor(s.seed * 43) % 3], dir * 4.6, lb, yaw, [0xd8d8d4, 0x2a2a30, 0x8a1a1a][Math.floor(s.seed * 47) % 3]);
        const tt = this.vehicle(sc, 'flatbed', -dir * 3.6, lb, yaw, 0xf2f2ee);
        if (!car || !tt) return false;
        this.beacon(sc, tt, 0xffa020, 2.55, 1.8);
        sc.main = this.member(sc, dir * 2.0, -s.walk / 2 + 0.45, this.yawOf(s, dir, -0.3), 'mechanic', this.rec('talkPoint', { role: 'driver', ups: ['talkPoint', 'slClipboard', 'talk', 'reach'] }));
        this.member(sc, dir * 0.9, -s.walk / 2 + 0.7, this.yawOf(s, dir, 0), 'office', this.rec('phoneTalk', { role: 'owner', ups: ['phoneTalk', 'shrug', 'listen', 'angry'] }));
        sc.next = 60 + this.rnd() * 40;
        return !!sc.main;
    };
    L.tow = function (sc) { if (!sc.main) return true; cycleUps.call(this, sc, 6); return sc.t > sc.next; };

    // ------------------------------------------------------------- café tables
    B.cafe = function (sc, s) {
        const Bd = sc.band, h = this.game.hour, day = h > 8 && h < 19.5;
        const n = Math.max(2, Math.min(5, Math.floor((s.len - 2) / 2.6)));
        const b = Math.min(1.05, Bd - 0.4);
        let seated = 0;
        for (let k = 0; k < n; k++) {
            const a = (k - (n - 1) / 2) * 2.5;
            if (!this.free(s, a, b) || !this.free(s, a - 0.6, b) || !this.free(s, a + 0.6, b)) continue;
            this.prop(sc, 'table', a, b, 0);
            if (day && MAXQ(this) >= 2) this.prop(sc, 'parasol', a, b, 0, [0xf2f2ee, 0x2a6a44, 0xd83a2a, 0x1c2c58][Math.floor(s.seed * 7 + k) % 4]);
            const tint = [0x2a2a2e, 0xb8bcc2, 0x2a6a44][Math.floor(s.seed * 5) % 3];
            for (const side of [-1, 1]) {
                const ca = a + side * 0.55;
                this.prop(sc, 'cafechair', ca, b, this.yawOf(s, -side, 0), tint);
                if (this.rnd() < (side < 0 ? 0.8 : 0.55)) {
                    const p = this.member(sc, ca + side * 0.05, b, this.yawOf(s, -side, 0), this.rnd() < 0.4 ? 'office' : 'ped', this.rec(['talk', 'listen', 'phoneText', 'pour', 'text'][Math.floor(this.rnd() * 5)], { role: 'sit', body: 'benchSit', held: null, ups: ['talk', 'listen', 'pour', 'phoneText', 'listen'] }));
                    if (p) { seated++; p.scene.cup = 1; }
                }
            }
        }
        if (!seated) return false;
        sc.main = this.member(sc, (n / 2) * 2.5 + 0.6, Math.max(-0.2, b - 1.4), this.yawOf(s, -1, 0.3), 'staff', this.rec('slServe', { role: 'waiter', ups: ['slServe', 'listen', 'slClipboard', 'talk'] })) || sc.members[0];
        this.birds(sc, 'pigeon', -(n / 2) * 2.5 - 1.5, -0.5, 3 + Math.floor(this.rnd() * 4));
        return true;
    };
    L.cafe = function (sc, P) {
        cycleUps.call(this, sc, 9);
        if (this.nearPlayer(sc, P, 3)) this.say(sc, sc.main || sc.members[0], 'scenePhoto');
        return sc.members.length === 0;
    };
    const MAXQ = (self) => { const q = self.game.quality && self.game.quality.name; return q === 'verylow' ? 0 : q === 'low' ? 1 : q === 'medium' ? 2 : 3; };

    // ------------------------------------------------------------- market / street fair
    B.market = function (sc, s) {
        // (some districts, some days: a district holds its market two days in six)
        const day = this.dayNo ? this.dayNo() : 0, d = this.game.world.plan.district(s.x, s.z) | 0;
        if (((day + d) % 6) > 1 && !s.forced) return false;
        const Bd = sc.band, fy = this.yawOf(s, 0, -1), b = Bd - 0.75;
        const n = Math.max(3, Math.min(6, Math.floor((s.len - 4) / 3.3)));
        let stalls = 0;
        for (let k = 0; k < n; k++) {
            const a = (k - (n - 1) / 2) * 3.3;
            if (!this.free(s, a - 1.2, b) || !this.free(s, a + 1.2, b)) continue;
            this.prop(sc, 'stall', a, b, fy, [0xf2f2ee, 0xd83a2a, 0x2a6a44, 0x2a6ad8, 0xf2c230, 0xe85aa0][Math.floor(s.seed * 11 + k * 3) % 6]);
            if (this.member(sc, a, Math.min(s.walk / 2 - 0.35, b + 0.85), fy, k % 3 === 0 ? 'chef' : 'shop', this.rec('slServe', { role: 'seller', ups: ['slServe', 'talk', 'listen', 'give'] }))) stalls++;
        }
        if (stalls < 2) return false;
        sc.main = sc.members[0];
        const m = 4 + Math.floor(this.rnd() * 5);
        for (let k = 0; k < m; k++) { const a = (this.rnd() - 0.5) * (n - 1) * 3.3, r = this.rec(['talk', 'listen', 'carryBags', 'text', null][Math.floor(this.rnd() * 5)], { role: 'browse', ups: ['talk', 'listen', 'give', 'slPhoto', null] }); r.until = sc.t + 30 + this.rnd() * 50; this.member(sc, a, b - 1.25 - this.rnd() * 0.4, this.yawOf(s, 0, 1), 'ped', r); }
        this.birds(sc, 'pigeon', (n / 2) * 3.3 + 2, -0.6, 5 + Math.floor(this.rnd() * 5));
        sc.big = 1;
        return true;
    };
    L.market = function (sc, P) {
        if (!sc.main) return true;
        cycleUps.call(this, sc, 7);
        for (const p of sc.members) { const r = p.scene; if (r && r.up === 'slPhoto') r.held = 'phone'; else if (r && r.held === 'phone') r.held = null; if (r && r.role === 'browse' && r.until && sc.t > r.until) this.release(p); }
        let n = 0; for (const p of sc.members) if (p.scene && p.scene.role === 'browse') n++;
        if (n < 9 && this.rnd() < 0.35) { const r = this.rec(['talk', 'listen', null][Math.floor(this.rnd() * 3)], { role: 'browse', ups: ['talk', 'listen', 'give', null] }); r.until = sc.t + 25 + this.rnd() * 40; this.recruit(sc, -10, 10, r, 0, sc.band); }
        if (this.nearPlayer(sc, P, 4)) this.say(sc, sc.main, 'sceneCart');
        return false;
    };

    // ------------------------------------------------------------- the queue at a club
    B.club = function (sc, s) {
        const Bd = sc.band, back = s.walk / 2 - 0.3, dir = s.side > 0 ? 1 : -1;
        // (the door: a wall within 4 m beyond the pavement)
        this.prop(sc, 'clubsign', 1.6, back - 0.2, this.yawOf(s, 0, -1), F.sign);
        sc.main = this.member(sc, 0.4, back - 0.5, this.yawOf(s, -dir, -1), 'security', this.rec('listen', { role: 'door', body: 'idleFold', ups: ['listen', null, 'talkPoint', 'phoneTalk'] }), { shirt: 0x141418, pants: 0x141418 });
        if (!sc.main) return false;
        for (let k = 0; k < 3; k++) this.prop(sc, 'rope', -1.3 - k * 1.85, back - 1.15, this.yawOf(s, 1, 0));
        const n = 4 + Math.floor(this.rnd() * 6);
        sc.qn = 0;
        for (let k = 0; k < n; k++) { const a = -0.8 - k * 0.72, b = back - 1.75 - (k % 2) * 0.35; if (a < -s.len / 2 + 0.8) break; if (this.member(sc, a, Math.max(b, -s.walk / 2 + 0.45), this.yawOf(s, 1, 0.2), 'nightlife', this.rec(['talk', 'listen', 'phoneText', null][Math.floor(this.rnd() * 4)], { role: 'queue', body: this.rnd() < 0.25 ? 'danceSway' : null, ups: ['talk', 'listen', 'phoneText', 'slPhoto', null] }))) sc.qn++; }
        sc.next = 15 + this.rnd() * 10;
        return sc.qn >= 2;
    };
    L.club = function (sc, P) {
        if (!sc.main) return true;
        cycleUps.call(this, sc, 6);
        for (const p of sc.members) { const r = p.scene; if (r && r.up === 'slPhoto') r.held = 'phone'; else if (r && r.held === 'phone') r.held = null; }
        // (now and then the bouncer lets the head of the queue in: they walk to the door and are gone)
        if (sc.t > sc.next) {
            sc.next = sc.t + 18 + this.rnd() * 20;
            const Q = sc.members.filter((p) => p.scene && p.scene.role === 'queue').sort((x, y) => y.scene.a - x.scene.a);
            if (Q.length) { const p = Q[0], k = this.game.peds.list.indexOf(p); if (k >= 0 && this.inView && !this.inView(p.x, p.z, 1)) { sc.members.splice(sc.members.indexOf(p), 1); p.scene = undefined; this.game.peds.remove(k); } }
        }
        if (this.nearPlayer(sc, P, 3.5)) this.say(sc, sc.main, 'sceneCart');
        return false;
    };

    // ------------------------------------------------------------- the beach
    B.beach = function (sc, s) {
        const w = this.game.world, out = s.walk / 2 + 2.5;
        // sand beyond the pavement: level, above the water, nothing standing there
        let spots = 0;
        const fy = this.yawOf(s, 0, 1);
        for (let k = 0; k < 6; k++) {
            const a = (k - 2.5) * 3.2 + (hsh(s.seed * 9 + k) - 0.5), b = out + 1.5 + hsh(s.seed * 3 + k) * 6;
            const x = s.x + s.ux * a + s.nx * b, z = s.z + s.uz * a + s.nz * b, gy = w.groundAt(x, z, s.y + 4);
            if (gy < w.waterLevelAt(x, z) + 0.4 || Math.abs(gy - s.y) > 2.5) continue;
            if (!this.freeAt(x, z, gy)) continue;
            this.propAt(sc, 'towel', x, gy, z, fy + (hsh(k) - 0.5) * 0.6, [0xe6403a, 0x2a8fe0, 0xffc837, 0x31b36b, 0xf2f2f2, 0xe85aa0][Math.floor(hsh(s.seed + k) * 6)]);
            if (k % 2 === 0) this.propAt(sc, 'parasol', x + s.nx * -0.8, gy, z + s.nz * -0.8, 0, [0xe6403a, 0x2a8fe0, 0xffc837, 0xf2f2f2][k % 4]);
            if (k === 1) this.propAt(sc, 'cooler', x + s.ux * 1.1, gy, z + s.uz * 1.1, fy, [0x2a6ad8, 0xd83a2a][Math.floor(s.seed * 2)]);
            const r = this.rec(null, { role: 'sun', body: k % 3 === 2 ? 'sit' : 'down', ups: null });
            this.memberAt(sc, x, gy, z, fy + PI, 'beach', r);
            spots++;
        }
        if (spots < 2) return false;
        sc.main = sc.members[0] || null;
        this.birds(sc, 'gull', 0, out + 6, 4 + Math.floor(this.rnd() * 5));
        return !!sc.main;
    };
    L.beach = function (sc) { return sc.members.length === 0; };

    // ------------------------------------------------------------- cyclists and skateboarders
    // (cyclists ride in the road with the traffic, at its kerb edge: beside the parked cars where there is a parking
    // lane; skateboarders keep to the pavement, either way)
    B.ride = function (sc, s) {
        const n = 1 + Math.floor(this.rnd() * 2), bike = this.wantBike ?? this.rnd() < (CITY === 'losangeles' || CITY === 'miami' ? 0.5 : 0.65);      // (wantBike: tests)
        const dir = bike ? (s.side > 0 ? 1 : -1) : this.rnd() < 0.5 ? 1 : -1;
        const w = this.game.world;
        for (let k = 0; k < n; k++) {
            const a = -dir * (s.len / 2 - 1.5) - dir * k * 4;
            const r = this.rec(null, { role: 'ride', body: bike ? 'ride' : 'idleHips', ride: bike ? 'bicycle' : 'skateboard', hex: [0xd83a2a, 0x2a6ad8, 0xf2c230, 0x2a2a2e, 0x3a8a3a][Math.floor(this.rnd() * 5)] });
            let p;
            if (bike) {
                const b = -s.walk / 2 - (s.park ? s.park + 0.75 : 0.7);
                const x = s.x + s.ux * a + s.nx * b, z = s.z + s.uz * a + s.nz * b;
                p = this.memberAt(sc, x, w.groundAt(x, z, s.y + 2), z, this.yawOf(s, dir, 0), 'ped', r);
                if (p) r.road = 1;
            } else p = this.member(sc, a, -s.walk / 2 + 0.65 + (k % 2) * 0.5, this.yawOf(s, dir, 0), 'teen', r);
            if (!p) continue;
            r.v = (bike ? 5.0 : 3.0) + this.rnd() * 0.8; r.dir = dir; r.moving = 1;
        }
        sc.main = sc.members[0] || null;
        return !!sc.main;
    };
    L.ride = function (sc) {
        // (each has reached the end of the pavement: they turn the corner and are gone)
        const s = sc.site;
        for (const p of sc.members.slice()) {
            const r = p.scene;
            if (!r || !r.done) continue;
            // (at the end of the block: gone round the corner when out of sight; a cyclist in sight waits there, a foot down,
            // as at the lights; a skater steps off and walks on)
            const seen = this.inView(p.x, p.z, 1);
            if (!seen) { sc.members.splice(sc.members.indexOf(p), 1); p.scene = undefined; const k = this.game.peds.list.indexOf(p); if (k >= 0) this.game.peds.remove(k); }
            else if (!r.road) { sc.members.splice(sc.members.indexOf(p), 1); this.release(p); }
        }
        void s;
        return sc.members.length === 0;
    };
    // each frame: riders glide along; they slow for the player and for whoever stands in the way
    proto.rideFrame = function (sc, dt) {
        const s = sc.site, P = this.game.playerPos();
        for (const p of sc.members) {
            const r = p.scene;
            if (!r || !r.ride || p.mode !== 'idle' || (r.done && !(r.cv > 0.05))) continue;
            const ax = s.ux * r.dir, az = s.uz * r.dir;
            const dpx = P.x - p.x, dpz = P.z - p.z, ahead = dpx * ax + dpz * az, side = Math.abs(dpx * az - dpz * ax);
            const want = r.done || (ahead > 0 && ahead < 5 && side < 1.2) ? 0 : r.v;
            r.cv = (r.cv ?? r.v) + (want - (r.cv ?? r.v)) * Math.min(1, dt * 2.5);
            p.x += ax * r.cv * dt; p.z += az * r.cv * dt; p.yaw = Math.atan2(ax, az);
            p.y = this.game.world.groundAt(p.x, p.z, p.y + 1) + (r.ride === 'skateboard' ? 0.1 : 0);
            const along = (p.x - s.x) * s.ux + (p.z - s.z) * s.uz;
            r.a = along; p.gx = p.x; p.gz = p.z;
            if (along * r.dir > s.len / 2 - 0.5) r.done = 1;
        }
    };

    // ------------------------------------------------------------- what the traffic slows for (ai/traffic.js reads game.streetlife.zones)
    // x, z: the middle of the zone (or p: someone moving); half: half its length along the road; v: the speed past it
    // (m/s); shift: how far over (to the left of the travel, away from the kerb) a car moves to pass it
    proto.makeZones = function () {
        const Z = this.zones || (this.zones = []);
        Z.length = 0;
        for (const sc of this.active) {
            const s = sc.site, k = sc.kind;
            if (k === 'roadworks') {
                const lb = laneB(s), dir = s.side > 0 ? 1 : -1;
                Z.push({ x: s.x + s.nx * lb, z: s.z + s.nz * lb, half: 9, v: 6, shift: 0.8 });
                // (by the flagger: slower still while the paddle shows STOP)
                for (const p of sc.members) if (p.scene && p.scene.role === 'flag') Z.push({ x: s.x + s.ux * -dir * 6.4 + s.nx * lb, z: s.z + s.uz * -dir * 6.4 + s.nz * lb, half: 3, v: sin(this.time * 0.35 + p.scene.a) > 0 ? 2.2 : 4.5, shift: 0.8 });
            } else if (k === 'stop' || k === 'medic' || k === 'tow') {
                const lb = laneB(s);
                Z.push({ x: s.x + s.nx * lb, z: s.z + s.nz * lb, half: 8, v: k === 'tow' ? 7 : 5.5, shift: 0.9 });
            } else if (k === 'garbage' || k === 'site' || k === 'delivery' || k === 'foodtruck') {
                const lb = laneB(s);
                Z.push({ x: s.x + s.nx * lb, z: s.z + s.nz * lb, half: 5, v: k === 'garbage' ? 6 : 9, shift: 0.5 });
            } else if (k === 'ride') {
                for (const p of sc.members) if (p.scene && p.scene.road) Z.push({ p, half: 1.5, v: Math.max(2, (p.scene.cv ?? p.scene.v) + 0.5), shift: 1.0, bike: 1 });
            }
        }
        return Z;
    };

    // ------------------------------------------------------------- helpers for places beyond the pavement
    proto.freeAt = function (x, z, gy) {
        const cols = this.game.world.colliders.query(x, z, 1.2);
        for (let i = 0; i < cols.length; i++) { const c = cols[i]; if (c.y1 > gy + 0.3 && c.y0 < gy + 1.9 && K.circleVs(c, x, z, 1.0, K._hit)) return false; }
        return true;
    };
    proto.propAt = function (sc, k, x, y, z, yaw, hex = 0xffffff, o) { sc.props.push(Object.assign({ k, x, y, z, yaw, hex }, o || {})); };
    proto.memberAt = function (sc, x, y, z, yaw, role, rec) {
        const s = sc.site, g = this.game, peds = g.peds;
        const p = peds.spawnAt(s.e, s.side, s.t, 1);
        if (!p) return null;
        p.x = x; p.z = z; p.y = y; p.yaw = yaw; p.mode = 'idle'; p.idle = 1e7; p.cur = 0; p.dogChecked = true; p.gx = x; p.gz = z;
        if (g.people && g.people.pool && g.people.pool.humans) { const Lk = K.pickLook(role, g.people.where(x, z), this.rnd); for (const q of Object.keys(p.look)) delete p.look[q]; Object.assign(p.look, Lk); }
        rec.a = (x - s.x) * s.ux + (z - s.z) * s.uz; rec.b = (x - s.x) * s.nx + (z - s.z) * s.nz; rec.yaw = yaw; rec.sc = sc; rec.off = 1;
        p.scene = rec; sc.members.push(p);
        return p;
    };
    void R;
}

// ------------------------------------------------------------------ small life in the street (not in Mini)
//   litter     a few sheets of paper and wrappers that blow along the pavements with the wind, tumbling, within 40 m
//   banners    pairs of street banners on the lamp posts of the busy districts, swaying in the wind, within 90 m
//   manholes   (New York, and a little in the other cities on cold or wet days) steam from manholes in the road, as the
//              city's own stacks do: the game's smoke puffs (game/carfx.js), nothing new to draw
// Cost: two instanced meshes of the street-life props (no new shader), filled each frame (at most 14 + 64 instances);
// the lamps near by are looked for every two seconds from the chunks in full detail.
export function bitsShapes(THREE, { box, merge }) {
    const MT = [1, 0.6, 0, 0], MP = [0, 0.6, 0, 0];
    return {
        litter() { return merge([box(0.21, 0.004, 0.28, 0xffffff, 0, 0, 0, MT)]); },
        banner() { return merge([box(0.03, 0.03, 0.62, 0x4a4e52, 0, 1.12, 0.31, MP), box(0.03, 0.03, 0.62, 0x4a4e52, 0, -0.02, 0.31, MP), box(0.02, 1.1, 0.56, 0xffffff, 0, 0.55, 0.34, MT), box(0.022, 0.12, 0.56, 0xf2f2ee, 0, 0.9, 0.34, MP)]); },
    };
}
export const BITS_CAP = { litter: 14, banner: 64 };
const BANNER = { miami: [0x2ab8c8, 0xff6aa0], newyork: [0x1c2c58, 0xd82a2a], atlanta: [0x2a6a44, 0xf29a6a], losangeles: [0xf2c230, 0x8a3aa0], lasvegas: [0xd8a030, 0xe85aa0], houston: [0x1c2c58, 0xe0702a] };
export class StreetBits {
    constructor(S, CITY, LAMP, ZONE) {
        this.S = S; this.game = S.game; this.CITY = CITY; this.LAMP = LAMP; this.ZONE = ZONE;
        this.lit = []; this.lamps = []; this.lampT = 0; this.steamT = 0; this.vents = []; this.t = 0;
        this.col = BANNER[CITY] || BANNER.miami;
    }
    update(dt) {
        const S = this.S, I = S.inst, g = this.game;
        if (!I || !I.litter) return;
        this.t += dt;
        const q = g.quality ? g.quality.name : 'medium';
        if (q === 'verylow') { I.litter.done(); I.banner.done(); return; }
        const cam = g.camera.position, w = g.world.weather || {}, ws = Math.max(0.5, w.windSpeed ?? 3), wx = w.windX ?? 1, wz = w.windZ ?? 0;
        // ---- litter
        const want = q === 'low' ? 6 : q === 'medium' ? 10 : 14, peds = g.peds;
        if (this.lit.length < want && peds && peds.walkEdges && peds.walkEdges.length && (w.rain || 0) < 0.5) {
            const P = g.playerPos(), e = peds.walkEdges[Math.floor(Math.random() * peds.walkEdges.length)];
            // (a pavement near: a few tries at edges whose middle is within 40 m)
            for (let k = 0; k < 12; k++) {
                const ee = k ? peds.walkEdges[Math.floor(Math.random() * peds.walkEdges.length)] : e;
                const A = g.world.plan.nodes[ee.a], B = g.world.plan.nodes[ee.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
                if ((mx - P.x) ** 2 + (mz - P.z) ** 2 > 45 * 45) continue;
                const pt = {}; peds.pave(ee, Math.random() < 0.5 ? 1 : -1, peds.inset0(ee) + Math.random() * (peds.inset1(ee) - peds.inset0(ee)), pt);
                if (S.inView(pt.x, pt.z, 1) && (pt.x - cam.x) ** 2 + (pt.z - cam.z) ** 2 < 30 * 30) continue;      // (not out of nowhere in front of the player)
                this.lit.push({ x: pt.x, z: pt.z, y: g.world.groundAt(pt.x, pt.z, 80) + 0.01, life: 12 + Math.random() * 14, rx: 0, rz: 0, ry: Math.random() * 6.3, vx: 0, vz: 0, hop: 0, hex: [0xf2f2ee, 0xe8e0c8, 0xd8d8d8, 0xd83a2a, 0x2a6ad8, 0xf2c230][Math.floor(Math.random() * 6)], ph: Math.random() * 9 });
                break;
            }
        }
        for (let i = this.lit.length - 1; i >= 0; i--) {
            const L = this.lit[i];
            L.life -= dt;
            if (L.life <= 0 || (L.x - cam.x) ** 2 + (L.z - cam.z) ** 2 > 60 * 60) { if (!S.inView(L.x, L.z, 1) || L.life < -8) { this.lit[i] = this.lit[this.lit.length - 1]; this.lit.pop(); continue; } }
            // gusts: now it skips along, now it lies still
            const gust = Math.max(0, sin(this.t * 0.9 + L.ph) * 0.6 + sin(this.t * 2.3 + L.ph * 1.7) * 0.4) * Math.min(1, ws / 6);
            L.vx += (wx * ws * 0.35 * gust - L.vx) * Math.min(1, dt * 1.5); L.vz += (wz * ws * 0.35 * gust - L.vz) * Math.min(1, dt * 1.5);
            L.x += L.vx * dt; L.z += L.vz * dt;
            const sp = Math.hypot(L.vx, L.vz);
            L.hop = Math.max(0, L.hop - dt * 1.5); if (sp > 0.8 && Math.random() < dt * 0.8) L.hop = 0.4 * Math.min(1, sp / 2);
            L.rx += sp * dt * 3.2; L.ry += sp * dt * 0.7;
            const gy = g.world.groundAt(L.x, L.z, L.y + 1);
            L.y = gy + 0.01 + L.hop * sin(L.hop * 7.8);
            I.litter.put(L.x, L.y, L.z, L.ry, L.hex, sp > 0.2 ? sin(L.rx) * 0.8 : 0, sp > 0.2 ? cos(L.rx * 0.7) * 0.5 : 0);
        }
        I.litter.done();
        // ---- banners on the lamp posts of the busy districts
        if ((this.lampT -= dt) <= 0) { this.lampT = 2; this.findLamps(cam); }
        const amp = 0.05 + Math.min(0.3, ws * 0.025);
        for (let i = 0; i < this.lamps.length; i++) {
            const p = this.lamps[i];
            if ((p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > 95 * 95) continue;
            const sw = sin(this.t * (1.3 + p.f) + p.ph) * amp + sin(this.t * 3.1 + p.ph * 2) * amp * 0.3;
            I.banner.put(p.x, p.y + 4.3, p.z, p.rot + PI / 2 + sw, p.hex, 0, sw * 0.25);
            I.banner.put(p.x, p.y + 4.3, p.z, p.rot - PI / 2 - sw * 0.8, p.hex2, 0, -sw * 0.2);
        }
        I.banner.done();
        // ---- manhole steam
        this.steam(dt, cam, w);
    }
    findLamps(cam) {
        const g = this.game, city = g.world.city, plan = g.world.plan, out = this.lamps;
        out.length = 0;
        if (!city || !city.live) return;
        for (const ch of city.live.values()) {
            const P = ch.props;
            if (!P || !P.length) continue;
            for (let i = 0; i < P.length && out.length < 32; i++) {
                const p = P[i];
                if (p.type !== this.LAMP || (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > 90 * 90) continue;
                const h = hsh(p.x * 0.37 + p.z * 0.71);
                if (h > 0.55) continue;
                const d = plan.district(p.x, p.z), ds = K_DISTRICTS && K_DISTRICTS[d], zone = ds ? this.ZONE[ds.kind] : null;
                if (zone !== 'centre' && zone !== 'old' && zone !== 'beach') continue;
                const c = this.col, k = Math.floor(hsh(d * 3.7 + 1.1) * 2);
                out.push({ x: p.x, y: p.y, z: p.z, rot: p.rot || 0, hex: c[k], hex2: c[1 - k], ph: h * 40, f: h });
            }
        }
    }
    steam(dt, cam, w) {
        const g = this.game, fx = g.carFx;
        if (!fx || !fx.puff) return;
        const cold = (w.temp ?? 20) < 12 || (w.wet || 0) > 0.4;
        const share = this.CITY === 'newyork' ? 0.32 : cold ? 0.08 : 0;
        if (!share) return;
        if ((this.steamT -= dt) > 0) return;
        this.steamT = 0.18;
        // (the vents near by, every two seconds: the middle of the avenues and streets, by a hash of the place)
        if ((this.ventT = (this.ventT || 0) - 0.18) <= 0) {
            this.ventT = 2; this.vents.length = 0;
            const peds = g.peds, plan = g.world.plan;
            if (peds && peds.walkEdges) for (const e of peds.walkEdges) {
                if (e.cls > 1 || this.vents.length >= 6) continue;
                const A = plan.nodes[e.a], B = plan.nodes[e.b];
                for (let k = 0; k < 2; k++) {
                    const t = 0.3 + k * 0.4, x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t;
                    if ((x - cam.x) ** 2 + (z - cam.z) ** 2 > 70 * 70 || hsh(x * 0.13 + z * 0.29 + e.id * 0.7) > share) continue;
                    // (in the first lane, not on the middle line)
                    const ux = (B.x - A.x) / e.len, uz = (B.z - A.z) / e.len, o = (k ? 1 : -1) * 1.8;
                    this.vents.push({ x: x - uz * o, z: z + ux * o, y: g.world.groundAt(x - uz * o, z + ux * o, 80) + 0.05 });
                }
            }
        }
        const r = Math.random;
        for (const p of this.vents) fx.puff(p.x + (r() - 0.5) * 0.5, p.y, p.z + (r() - 0.5) * 0.5, (r() - 0.5) * 0.25 + (w.windX ?? 0) * 0.3, 0.8 + r() * 0.6, (r() - 0.5) * 0.25 + (w.windZ ?? 0) * 0.3, 0, 0.5 + r() * 0.35);
    }
}
let K_DISTRICTS = null;
export function setDistricts(D) { K_DISTRICTS = D; }

// ------------------------------------------------------------------ the scenes' sounds
// Short procedural sounds of the audio system's own spatial pool (a voice for each, placed, with distance, air and the
// buildings in the way; the same place's sounds share one voice; past the pool's ceiling they are dropped), made with
// its tone, noise-burst and voice-syllable pieces: nothing new is loaded, no lasting source is kept.
//   vendor, cart queue  the seller calls out now and then          market   chatter, the odd call
//   food truck          the generator's hum                        café     a murmur, cups
//   road works          a jackhammer in bursts, a digger reversing (its beeps)
//   building site       hammering                                 bin round  the reversing beeps, the lift's whine, bins
//   club                the bass from inside, through the wall    birds     pigeons coo, gulls call
// Within 70 m of the listener, looked at twice a second. Mini: the voice budget of the pool (10) is kept: a scene
// sound only while fewer than 8 voices are busy, and one at a time.
const laneB = (s) => -(s.walk / 2 + 1.25);
const VW = { ah: [780, 1200, 2600], oh: [520, 900, 2500], ae: [700, 1700, 2600], ee: [400, 2200, 2950], coo: [320, 640, 2400] };
export class SceneSounds {
    constructor(S, mini) { this.S = S; this.game = S.game; this.mini = mini; this.t = 0; this.stats = { played: 0, skipped: 0 }; }
    update(dt) {
        const g = this.game, A = g.audio;
        if (!A || !A.ok || !A.space || !A.life || g.state !== 'playing') return;
        if ((this.t -= dt) > 0) return;
        this.t = 0.5;
        const L = A.space.L, now = A.now(), r = () => A.rnd();
        let budget = this.mini ? 1 : 4;
        if (this.mini) { const c = A.space.census ? A.space.census() : null; if (c && c.shots + c.emitters >= 8) { this.stats.skipped++; return; } }
        for (const sc of this.S.active) {
            if (budget <= 0) break;
            const s = sc.site, d2 = (s.x - L.x) ** 2 + (s.z - L.z) ** 2;
            if (d2 > 70 * 70) continue;
            const st = sc.snd || (sc.snd = { t: r() * 3, beep: 0, ham: 0 });
            st.t += 0.5;
            const y = s.y + 1.4, at = (a, b) => [s.x + s.ux * a + s.nx * b, s.z + s.uz * a + s.nz * b];
            const shot = (kind, lv, a = 0, b = 0) => { const [x, z] = at(a, b); const d = A.space.shot(x, y, z, kind, lv); if (d) { budget--; this.stats.played++; } return d; };
            const k = sc.kind;
            if ((k === 'vendor' || k === 'queue') && st.t > 7 + (sc.callGap || (sc.callGap = r() * 6))) {
                st.t = 0; sc.callGap = r() * 6;
                const p = sc.main; const d = p && A.space.shot(p.x, p.y + 1.6, p.z, 'voice', 0.8);
                if (d) { budget--; this.stats.played++; const f0 = 120 + 90 * ((p.slot || 0) * 0.618 % 1); A.life.syllable(now + 0.02, f0 * 1.45, 0.32, VW.oh, 0.32, 1.12, d, 6); A.life.syllable(now + 0.4, f0 * 1.3, 0.48, VW.ah, 0.3, 0.95, d, 6); }
            } else if (k === 'foodtruck') {
                const d = shot('small', 0.5, 0, laneB(s));
                if (d) { A.burst(0.09, 140, 0.6, 'lowpass', 1, d, now); A.tone(58, 0.045, 0.55, 'sawtooth', 0, d, now); A.tone(116, 0.02, 0.5, 'triangle', 0, d, now); }
            } else if (k === 'roadworks') {
                // a jackhammer for four seconds in eight; the digger reverses now and then
                const on = (st.t % 8) < 4;
                if (on) { const d = shot('impact', 0.7, 0, laneB(s)); if (d) for (let i = 0; i < 9; i++) { A.burst(0.22, 1700, 0.03, 'bandpass', 1.3, d, now + i * 0.055); A.burst(0.25, 150, 0.045, 'lowpass', 0.8, d, now + i * 0.055); } }
                if ((st.t % 22) > 15) { const dir = s.side > 0 ? 1 : -1, d = shot('small', 0.6, -dir * 4.2, laneB(s)); if (d) A.tone(1150, 0.07, 0.24, 'square', 0, d, now); }
            } else if (k === 'site') {
                if (r() < 0.55) { const d = shot('impact', 0.4, -1, s.walk / 2 - 0.5); if (d) for (let i = 0; i < 2; i++) { A.tone(2300 + 400 * r(), 0.05, 0.1, 'triangle', 0.85, d, now + i * 0.24); A.burst(0.12, 600, 0.05, 'bandpass', 1, d, now + i * 0.24); } }
            } else if (k === 'garbage') {
                const ph = st.t % 14;
                if (ph < 3) { const d = shot('small', 0.6, 0, laneB(s)); if (d) A.tone(1150, 0.07, 0.24, 'square', 0, d, now); }
                else if (ph < 3.6) { const d = shot('small', 0.6, 0, laneB(s)); if (d) A.tone(220, 0.05, 2.2, 'sawtooth', 1.7, d, now); }
                else if (ph > 9 && ph < 9.6) { const d = shot('impact', 0.5, 0, laneB(s)); if (d) { A.burst(0.3, 220, 0.25, 'lowpass', 1, d, now); A.burst(0.15, 900, 0.12, 'bandpass', 2, d, now + 0.2); } }
            } else if (k === 'market' || k === 'cafe') {
                const n = k === 'market' ? 2 : 1;
                for (let i = 0; i < n; i++) {
                    const a = (r() - 0.5) * (k === 'market' ? 14 : 8), d = shot('voice', 0.25, a, 0.3);
                    if (!d) continue;
                    const f0 = r() < 0.5 ? 125 + 30 * r() : 205 + 40 * r(), v = [VW.ah, VW.oh, VW.ae, VW.ee];
                    let t = now + r() * 0.2;
                    for (let q = 0; q < 2 + Math.floor(r() * 3); q++) { A.life.syllable(t, f0 * (0.95 + 0.2 * r()), 0.12 + 0.1 * r(), v[Math.floor(r() * 4)], 0.09, 0.9 + 0.25 * r(), d, 5); t += 0.16 + 0.1 * r(); }
                }
                if (k === 'cafe' && r() < 0.2) { const d = shot('small', 0.3, (r() - 0.5) * 6, 1); if (d) A.tone(3300 + 500 * r(), 0.03, 0.09, 'sine', 1, d, now); }
                if (k === 'market' && r() < 0.08 && sc.main) { const p = sc.main, d = A.space.shot(p.x, p.y + 1.6, p.z, 'voice', 0.6); if (d) { budget--; A.life.syllable(now, 170, 0.4, VW.oh, 0.28, 1.15, d, 6); A.life.syllable(now + 0.45, 150, 0.5, VW.ah, 0.26, 0.9, d, 6); } }
            } else if (k === 'club') {
                // the bass through the wall: a kick on each beat (120 a minute) and a low note under it
                const d = shot('small', 0.7, 1.6, s.walk / 2);
                if (d) { A.tone(56, 0.32, 0.2, 'sine', 0.55, d, now); A.tone(56, 0.32, 0.2, 'sine', 0.55, d, now + 0.25); A.tone(41 + 14 * (Math.floor(st.t / 2) % 2), 0.07, 0.48, 'triangle', 0, d, now); }
            }
            // the birds by the scene
            const F = sc.flock;
            if (F && F.members && F.members.length && budget > 0 && r() < 0.18) {
                const m = F.members[Math.floor(r() * F.members.length)];
                if (m && F.sp && F.sp.key === 'gull') { A.animal('gull', m.x, (m.y || s.y) + 0.3, m.z); budget--; }
                else if (m) { const d = A.space.shot(m.x, (m.y || s.y) + 0.2, m.z, 'animal', 0.35); if (d) { budget--; A.life.syllable(now, 330 + 40 * r(), 0.42, VW.coo, 0.11, 0.86, d, 14); A.life.syllable(now + 0.5, 300, 0.32, VW.coo, 0.08, 0.8, d, 14); } }
            }
        }
    }
}
