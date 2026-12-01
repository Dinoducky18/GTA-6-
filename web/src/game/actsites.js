// Where the things to do of the whole map go (activities_map.js plays them). Everything
// is chosen by rule from the plan of the land: the county and the kind of district, the
// class of road, whether the road runs straight, the water and the shore, the lots and
// the places of world/districts/ (parks, malls, schools, petrol stations...). Nothing
// names a coordinate, and the same seed gives the same places (and the same ids, which
// the saved games keep) in every game. Plain data: no meshes, so node.js can run it
// (web/test/activitymap.mjs and web/test/districts.mjs).
//
//   planSites(plan, content, { existing, cards }) -> { sites, ramps, cards, packages }
//
//   sites     [{ id, kind, x, z, name, edge, t, county, district, ... }] one marker each
//   ramps     [{ id, x, z, y, yaw, edge, district }] stunt ramps beyond the first twenty
//   cards     [{ id, x, z, district }] postcards for squares that had none (ids 300 and up)
//   packages  [{ id, x, z, hx, hz }] hidden packages, one in every square kilometre of
//             land (hx, hz: where the map's blip is, up to 70 m from the package)
//
// The map is cut into squares of a kilometre, each into four quarters. A square gets
// three things to do in Meridian, two in Brightwater and one in Cedar Fork (fewer where
// it is mostly sea), each in another quarter where the roads allow; which kind is
// chosen in turn from the county's list, skipping kinds that do not suit the spot (a
// night club needs a busy centre, a basketball court a park or a school nearby...).
// Before that, the places that need something special: the airfields (flight school,
// air races), the coast, the lakes and the river (boat races, fishing), the woods of
// Cedar Fork (hunting stands, dirt-bike trails), long straight country roads (drag
// strips, stunt ramps).

import { DISTRICTS, ROAD, ROAD_BY_ID, WORLD, AIRPORT, RUNWAY, HARLOW_LAKE, LAKE, RIVER, D, KEYS_D0 } from '../world/plan.js';
import { Rng } from '../core/rng.js';
import { MIAMI, MIAMI_D0 } from '../world/miami/consts.js';
import { HD_D0, AIRPORTS, oldView } from '../world/plan.js';

const KM = 1000, Q = 500;
export const NX = Math.ceil((WORLD.x1 - WORLD.x0) / KM), NZ = Math.ceil((WORLD.z1 - WORLD.z0) / KM);
// (the rows of squares the map had before the Florida Keys were added south of it)
const NZ_MAIN = Math.ceil((1600 - WORLD.z0) / KM);
// (and those it had with the Keys, before the Miami quarter was laid in south of them: the
// Keys' pass keeps to them, so that it draws the same random numbers as it did)
const NZ_KEYS = Math.ceil((6000 - WORLD.z0) / KM);
// (HD map: and those it had before the HD edition's new land, south of the Miami quarter: the quarter's
// pass keeps to them; the new land has a pass of its own after it)
const NZ_MIAMI = Math.ceil((14200 - WORLD.z0) / KM);
// things per square by county (scaled down for a square that is mostly sea)
const QUOTA = [3, 2, 1, 2];
const R = ROAD;
const CITY = [R.AVENUE.id, R.STREET.id], ALLROADS = [0, 1, 2, 3, 4, 5, 6];

// What each kind needs of a spot. ctx: { county, kind (district kind), zone, cls (road
// class id), near: Set of place names within 300 m, water (m to water, or Infinity) }
const NIGHT = new Set(['downtown', 'midtown', 'beach', 'old', 'deco', 'towers', 'civic', 'blocks']);
const FIT = {
    sprint: (c) => c.county === 0 && CITY.includes(c.cls),
    circuit: (c) => c.county === 1 && (c.cls === R.STREET.id || c.cls === R.RESID.id || c.cls === R.AVENUE.id),
    trial: (c) => c.cls !== R.LANE.id && c.cls !== R.DIRT.id,
    taxi: (c) => (c.county < 2 || c.kind === 'keytown') && c.cls !== R.HIGHWAY.id && c.cls !== R.DIRT.id && (c.zone === 'centre' || c.zone === 'old town' || c.kind === 'village'),
    delivery: (c) => c.cls !== R.DIRT.id && (c.zone === 'industrial' || c.kind === 'keytown' || c.kind === 'town' || c.kind === 'village' || c.near.has('mall') || c.near.has('truckstop')),
    tow: (c) => c.cls !== R.DIRT.id && c.cls !== R.LANE.id,
    ambulance: (c) => (c.county < 2 || c.kind === 'town') && c.cls !== R.HIGHWAY.id && c.cls !== R.DIRT.id,
    fire: (c) => c.cls !== R.HIGHWAY.id && c.cls !== R.DIRT.id,
    bounty: (c) => c.cls !== R.HIGHWAY.id,
    rampage: (c) => c.county < 2 && c.walk && (c.zone === 'centre' || c.zone === 'old town' || c.zone === 'suburb'),
    lift: (c) => c.cls !== R.HIGHWAY.id && c.cls !== R.DIRT.id,
    robbery: (c) => (c.county < 2 || c.kind === 'keytown') && c.walk && (c.zone === 'centre' || c.zone === 'old town' || c.near.has('mall') || c.near.has('petrol')),
    chase: (c) => c.cls === R.AVENUE.id || c.cls === R.STREET.id || c.cls === R.RURAL.id || c.cls === R.RESID.id,
    meet: (c) => c.cls !== R.DIRT.id && c.cls !== R.LANE.id && (c.zone === 'industrial' || c.near.has('mall') || c.near.has('petrol') || c.near.has('truckstop') || c.near.has('stadium') || c.near.has('drivein') || c.cls === R.AVENUE.id),
    range: (c) => c.county === 2 || c.zone === 'industrial',
    gym: (c) => c.county < 2 && c.walk && c.zone !== 'industrial',
    hoops: (c) => c.walk && (c.near.has('park') || c.near.has('school') || c.zone === 'suburb' || c.zone === 'old town'),
    golf: (c) => c.county === 1 && c.walk || c.kind === 'golf' || c.near.has('park'),
    tennis: (c) => c.walk && (c.near.has('park') || c.near.has('school') || c.kind === 'villas' || c.zone === 'suburb' || c.zone === 'residential'),
    bowling: (c) => c.county < 2 && c.walk && (c.near.has('mall') || c.zone === 'centre' || c.zone === 'suburb'),
    arcade: (c) => c.county < 2 && c.walk && (c.zone === 'centre' || c.near.has('mall') || c.kind === 'beach'),
    bar: (c) => c.walk && (c.county === 0 ? c.zone !== 'industrial' : c.county === 3 || c.kind === 'village' || c.kind === 'town' || c.near.has('diner') || c.near.has('truckstop')),
    club: (c) => (c.county === 0 && NIGHT.has(c.kind) || c.kind === 'keytown') && c.walk,
    cinema: (c) => c.county < 2 && c.walk && (c.near.has('mall') || c.zone === 'centre'),
    offroad: (c) => c.county === 2 && (c.kind === 'farm' || c.kind === 'quarry'),
    dirtbike: (c) => c.county === 2 && (c.kind === 'forest' || c.kind === 'woods' || c.cls === R.DIRT.id),
    // (the second round of jobs and street encounters, dealt after everything else: MORE)
    rubbish: (c) => c.county < 2 && c.cls !== R.HIGHWAY.id && c.cls !== R.DIRT.id && c.cls !== R.LANE.id && c.zone !== 'open' && c.zone !== 'farmland',
    bus: (c) => c.county < 2 && (c.cls === R.AVENUE.id || c.cls === R.STREET.id),
    breakdown: (c) => c.cls !== R.HIGHWAY.id && c.cls !== R.DIRT.id && c.cls !== R.LANE.id,
    drunk: (c) => c.cls === R.AVENUE.id || c.cls === R.STREET.id || c.cls === R.RURAL.id || c.cls === R.RESID.id,
    fight: (c) => c.county < 2 && c.walk && (c.zone === 'centre' || c.zone === 'old town' || c.zone === 'suburb' || c.zone === 'industrial'),
    lostdog: (c) => c.walk && (c.zone === 'suburb' || c.zone === 'residential' || c.zone === 'old town' || c.near.has('park')),
    loose: (c) => c.county === 2 && c.cls !== R.HIGHWAY.id && (c.kind === 'farm' || c.cls === R.RURAL.id || c.cls === R.DIRT.id),
};
// More jobs and street encounters, one for a square (every other square in Cedar Fork),
// dealt in turn per county after all the places above, so those keep their ids.
const MORE = [
    ['rubbish', 'fight', 'breakdown', 'drunk', 'bus', 'lostdog', 'breakdown', 'fight', 'drunk'],
    ['lostdog', 'breakdown', 'bus', 'drunk', 'fight', 'rubbish', 'lostdog', 'breakdown'],
    ['loose', 'breakdown', 'drunk', 'loose', 'lostdog'],
    ['breakdown', 'drunk', 'lostdog', 'fight'],                 // the Keys
];
// the order kinds are dealt in, per county (a kind that does not suit is skipped: the
// next spot gets it)
const DECK = [
    ['sprint', 'taxi', 'bounty', 'club', 'meet', 'gym', 'bar', 'robbery', 'trial', 'ambulance', 'arcade', 'hoops', 'rampage', 'cinema', 'fire', 'lift', 'tennis', 'chase', 'bowling', 'tow', 'range', 'delivery'],
    ['circuit', 'hoops', 'lift', 'gym', 'bounty', 'tennis', 'trial', 'meet', 'golf', 'ambulance', 'bowling', 'chase', 'fire', 'cinema', 'tow', 'bar', 'robbery', 'delivery', 'arcade', 'rampage'],
    ['trial', 'offroad', 'tow', 'lift', 'bounty', 'dirtbike', 'meet', 'fire', 'range', 'chase', 'bar', 'ambulance'],
    ['bar', 'trial', 'taxi', 'bounty', 'club', 'tow', 'ambulance', 'lift', 'meet', 'robbery', 'chase', 'fire', 'delivery'],     // the Keys
];
// kinds played on foot (their marker is on the pavement or the verge)
export const FOOT = new Set(['rampage', 'range', 'gym', 'hoops', 'golf', 'tennis', 'bowling', 'arcade', 'bar', 'club', 'cinema', 'fishing', 'hunt', 'bounty', 'robbery', 'fight', 'lostdog', 'loose']);

// Original names: a few lists, and the district's name.
const NAMES = {
    bar: ['The Rusty Anchor', 'Low Tide Tavern', 'The Salt Cellar', 'Blue Heron Bar', 'The Gull and Lantern', 'Copper Kettle', 'The Last Ferry', 'Driftwood Saloon', 'The Tin Whistle', 'Harbor Lights Bar', 'The Crooked Mast', 'Rope and Barrel'],
    club: ['Neon Lagoon', 'Pulse', 'Velvet Static', 'Afterglow', 'The Coral Room', 'Midnight Mile', 'Bassline', 'Prism', 'Moonwake', 'Club Riptide'],
    gym: ['Iron Harbor Gym', 'Pier Strength', 'Anchor Fitness', 'Tidal Boxing Club', 'Summit Gym', 'Steel Works Gym'],
    cinema: ['Starlight Cinema', 'The Palace Screens', 'Bijou Picture House', 'Marquee Six', 'Lumen Cinemas'],
    bowling: ['Strike Zone Bowl', 'Pinwheel Lanes', 'Lucky Lanes', 'Gutter Ball Alley', 'Thunder Alley'],
    arcade: ['Pixel Pier', 'Joystick Junction', 'Coin-Op Corner', 'High Score Hall', 'Byte Club Arcade'],
    tow: ['Hook & Haul Towing', 'Roadside Rescue', 'Steady Tow', 'Breakdown Bros', 'Winch Masters'],
    ambulance: ['Paramedic station', 'Rescue post', 'First response base'],
    fire: ['Fire station callouts', 'Volunteer fire post', 'Fire watch'],
    delivery: ['Parcel depot', 'Freight yard', 'Courier hub', 'Wholesale dock'],
    taxi: ['taxi rank'],
    rubbish: ['refuse depot'], bus: ['bus depot'],
    range: ['Gun club range', 'Clay pigeon field', 'Rifle range'],
    meet: ['Car meet', 'Night meet', 'Chrome and coffee meet', 'Tuner meet'],
    hoops: ['Basketball court'], tennis: ['Tennis courts'], golf: ['Pitch and putt'],
    sprint: ['Sprint', 'Dash', 'Rush', 'Blitz', 'Charge', 'Scramble'],
    circuit: ['Circuit', 'Loop', 'Ring', 'Lap'],
    trial: ['Time Trial', 'Clock Run', 'Against the Clock'],
    offroad: ['Off-Road Trail', 'Field Run', 'Mud Trail'],
    dirtbike: ['Dirt-Bike Trail', 'Enduro Trail', 'Scramble Trail'],
};
const FIRST = ['Rico', 'Vera', 'Dante', 'Nadia', 'Hollis', 'Mags', 'Boone', 'Ilya', 'Tess', 'Cyrus', 'Juno', 'Ray', 'Odette', 'Silas', 'Petra', 'Wade'];
const LAST = ['Calloway', 'Ferro', 'Lindqvist', 'Mbeki', 'Okonkwo', 'Pratt', 'Quill', 'Ravel', 'Sato', 'Thorne', 'Ueda', 'Vance-Hill', 'Whitlock', 'Yarrow', 'Zubiri', 'Marsh'];
const NICK = ['the Eel', 'Two-Tone', 'Slick', 'the Accountant', 'Gravel', 'Smoke', 'Lucky', 'the Ghost', 'Brass', 'Hammer'];

const OPEN_USE = new Set(['park', 'forest', 'field', 'pasture', 'golf', 'scrub']);

export function planSites(plan, C, opts = {}) {
    // (HD map: the old map's passes see the plan as the other editions have it; the new land's pass the plan itself)
    const realPlan = plan;
    plan = oldView(plan);
    const nodes = plan.nodes, edges = plan.edges;
    let rng = new Rng(77101);
    const sites = [], ramps = [], cards = [], packages = [];
    // everything placed, and the markers there were, by square of 200 m
    const TG = 200, tgrid = new Map(), tkey = (i, j) => (i + 100) * 1000 + j + 100;
    const taken = { push(p) { const k = tkey(Math.floor(p.x / TG), Math.floor(p.z / TG)), l = tgrid.get(k); if (l) l.push(p); else tgrid.set(k, [p]); } };
    for (const p of opts.existing || []) taken.push(p);
    const free = (x, z, r) => {
        const i0 = Math.floor((x - r) / TG), i1 = Math.floor((x + r) / TG), j0 = Math.floor((z - r) / TG), j1 = Math.floor((z + r) / TG);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const l = tgrid.get(tkey(i, j)); if (l) for (const p of l) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return false; }
        return true;
    };
    // the roads, by quarter of a square kilometre (their middles)
    const QX = NX * 2, QZ = NZ * 2;
    // (the Keys' roads apart: they are dealt with last, see the end)
    let quarters = new Array(QX * QZ);
    const keysQuarters = new Array(QX * QZ);
    const miamiQuarters = new Array(QX * QZ);      // (and the Miami quarter's: dealt with after the Keys')
    const hdQuarters = new Array(QX * QZ);         // (HD map: and the new land's, after the quarter's)
    for (const e of edges) {
        const A = nodes[e.a], B = nodes[e.b];
        const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
        const qi = Math.floor((mx - WORLD.x0) / Q), qj = Math.floor((mz - WORLD.z0) / Q);
        if (qi < 0 || qj < 0 || qi >= QX || qj >= QZ) continue;
        const Qs = e.hdLink ? null : e.hd ? hdQuarters : e.miami ? miamiQuarters : e.id >= (plan.keysEdge0 ?? 1e9) ? keysQuarters : quarters;
        if (!Qs) continue;
        (Qs[qj * QX + qi] || (Qs[qj * QX + qi] = [])).push(e);
    }
    // (the squares the map had before the Keys were added; the Keys' pass takes them all)
    let keysPass = false, NZ_PASS = NZ_MAIN;
    // (the Miami quarter's pass: its rows of squares from J0, its own streets)
    let miamiPass = false, J0 = 0;
    let hdPass = false;
    // the places of world/districts/ (parks, schools, malls...), for "is there a park near"
    const placeList = (C.places || []).map((p) => ({ name: p.name, x: p.x, z: p.z }));
    const nearPlaces = (x, z, r = 300) => { const s = new Set(); for (const p of placeList) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) s.add(p.name); return s; };
    const isLand = (x, z) => { if (plan.heightRaw(x, z) <= 0.4) return false; const d = plan.district(x, z); if (hdPass) return d !== D.SEA && d >= HD_D0; if (miamiPass) return !(d !== D.SEA && d >= HD_D0); return keysPass ? d >= KEYS_D0 && d < MIAMI_D0 && d !== D.SEA : d === D.SEA || d < KEYS_D0; };
    const wet = (x, z, d = -1.5) => plan.heightRaw(x, z) < d;
    // the nearest road of the pass: the lattice's (the old map's and the Keys') before the
    // Miami quarter's pass, the quarter's own in it
    const nearRoad = (x, z, r) => { if (hdPass) { const nr = plan.nearestLattice(x, z, r); return nr && nr.edge.hd ? nr : null; } if (!miamiPass) return plan.nearestLattice ? plan.nearestLattice(x, z, r) : plan.nearestRoad(x, z, r); const nr = plan.nearestRoad(x, z, r); return nr && nr.edge.miami ? nr : null; };
    // A spot beside an edge: at the kerb (in the parking lane, or the edge of the
    // carriageway) for what is driven to, on the pavement or the verge for what is walked to.
    const spotOn = (e, t, foot, side = 1) => {
        const A = nodes[e.a], B = nodes[e.b], cls = ROAD_BY_ID[e.cls];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const off = (foot ? cls.width / 2 + (cls.walk > 0 ? Math.max(1.2, cls.walk * 0.5) : 3.2) : cls.width / 2 - (cls.park > 0 ? 1.2 : 1.6)) * side;
        return { x: A.x + (B.x - A.x) * t - dz * off, z: A.z + (B.z - A.z) * t + dx * off, edge: e.id, t, yaw: Math.atan2(dx, dz) };
    };
    const ctxOf = (e, x, z) => {
        const d = plan.district(x, z), ds = DISTRICTS[d];
        const kind = ds ? ds.kind : 'sea';
        return { county: ds ? ds.county : -1, kind, district: ds ? ds.name : '', did: d, zone: ZONE_OF[kind] || 'open', cls: e.cls, walk: ROAD_BY_ID[e.cls].walk > 0, near: nearPlaces(x, z) };
    };
    let nextId = 0;
    const counter = {};
    const nameFor = (kind, ctx) => {
        const list = NAMES[kind];
        const n = (counter[kind] = (counter[kind] || 0) + 1);
        if (kind === 'bounty') return `Bounty: ${FIRST[(n * 7) % FIRST.length]} "${NICK[(n * 3) % NICK.length]}" ${LAST[(n * 5) % LAST.length]}`;
        if (kind === 'rampage') return `${ctx.district} Rampage`;
        if (kind === 'lift') return 'Someone needs a lift';
        if (kind === 'robbery') return 'Robbery in progress';
        if (kind === 'chase') return 'Car chase';
        if (ENC_NAME[kind]) return ENC_NAME[kind];
        if (['sprint', 'circuit', 'trial', 'offroad', 'dirtbike'].includes(kind)) return `${ctx.district} ${list[(n - 1) % list.length]}`;
        if (['hoops', 'tennis', 'golf', 'taxi', 'ambulance', 'fire', 'delivery', 'range', 'meet', 'rubbish', 'bus'].includes(kind)) return `${ctx.district} ${list[(n - 1) % list.length].toLowerCase()}`.replace(/^(.)/, (m) => m.toUpperCase());
        return list ? list[(n - 1) % list.length] : kind;
    };
    const add = (kind, s, ctx, extra = {}) => {
        const site = { id: nextId++, kind, x: s.x, z: s.z, edge: s.edge, t: s.t, yaw: s.yaw, county: ctx.county, district: ctx.district, name: extra.name || nameFor(kind, ctx), ...extra };
        sites.push(site);
        taken.push(site);
        return site;
    };
    const ctxAt = (x, z) => { const nr = nearRoad(x, z, 400); return nr ? ctxOf(nr.edge, x, z) : { county: plan.county(x, z), kind: 'sea', district: '', zone: 'open', cls: -1, walk: false, near: new Set() }; };

    // A straight run of road from edge e (dir 1: from a towards b): its length, as long as
    // each next edge keeps within a few degrees of the first and a few metres of its line.
    const straight = (e, dir, need, okCls) => {
        let cur = dir > 0 ? e.b : e.a, last = e;
        const A = nodes[dir > 0 ? e.a : e.b], B = nodes[cur];
        const ux = (B.x - A.x) / e.len, uz = (B.z - A.z) / e.len;
        let len = e.len;
        while (len < need) {
            const n = nodes[cur];
            let nx = null, ne = null;
            for (const ei of n.edges) {
                const f = edges[ei];
                if (f === last || !okCls(f.cls)) continue;
                const o = f.a === cur ? f.b : f.a, O = nodes[o];
                const dx = (O.x - n.x) / f.len, dz = (O.z - n.z) / f.len;
                const lat = Math.abs((O.x - A.x) * uz - (O.z - A.z) * ux);
                if (dx * ux + dz * uz > 0.975 && lat < 14) { nx = o; ne = f; break; }
            }
            if (!ne) break;
            len += ne.len; cur = nx; last = ne;
        }
        return { len, ux, uz, x0: A.x, z0: A.z, end: cur };
    };

    // ---------------------------------------------------------------- the airfields
    {
        const fields = [
            { name: 'Meridian International', x0: AIRPORT.x - AIRPORT.len / 2, x1: AIRPORT.x + AIRPORT.len / 2, z: AIRPORT.z },
            { name: 'Airfield', x0: RUNWAY.x0, x1: RUNWAY.x1, z: RUNWAY.z },
        ];
        const strip = (C.spots.strips || [])[0];
        if (strip) fields.push({ name: 'Cedar Fork Airstrip', x0: Math.min(strip.x0, strip.x1), x1: Math.max(strip.x0, strip.x1), z: (strip.z0 + strip.z1) / 2 });
        for (const f of fields) fieldSites(f);
    }
    function fieldSites(f) {
        {
            const ctx = ctxAt((f.x0 + f.x1) / 2, f.z);
            // the markers beside the runway's west end, where the aircraft stand
            const planes = (C.spots.planes || []).filter((p) => p.x > f.x0 - 600 && p.x < f.x1 + 600 && Math.abs(p.z - f.z) < 500);
            const at = planes[0] || { x: f.x0 + 60, z: f.z + 60 };
            const runway = { x0: f.x0, x1: f.x1, z: f.z };
            add('flight', { x: at.x + 14, z: at.z + 10, edge: -1, t: 0, yaw: 0 }, ctx, { name: `${f.name} Flight School`, runway });
            add('airrace', { x: at.x - 14, z: at.z + 10, edge: -1, t: 0, yaw: 0 }, ctx, { name: `${f.name} Air Race`, runway });
        }
    }

    // ---------------------------------------------------------------- the water
    // Shore spots: land with water 30 m off, a road within 150 m. One a square at most,
    // and 1.1 km apart: fishing. Where the water is deep and open far out: boat races.
    const waterPass = () => {
        const shore = [];
        for (let j = J0; j < NZ_PASS; j++) for (let i = 0; i < NX; i++) {
            let best = null;
            for (let b = 0; b < 8 && !best; b++) for (let a = 0; a < 8 && !best; a++) {
                const x = WORLD.x0 + i * KM + 60 + a * 125 + rng.float(-30, 30), z = WORLD.z0 + j * KM + 60 + b * 125 + rng.float(-30, 30);
                if (!isLand(x, z) || plan.heightRaw(x, z) > 12) continue;
                let wx = 0, wz = 0, n = 0;
                for (let k = 0; k < 8; k++) { const ang = k * Math.PI / 4; if (wet(x + Math.cos(ang) * 30, z + Math.sin(ang) * 30)) { wx += Math.cos(ang); wz += Math.sin(ang); n++; } }
                if (!n || n > 5) continue;
                const nr = nearRoad(x, z, 150);
                if (!nr) continue;
                best = { x, z, wx: wx / n, wz: wz / n, nr };
            }
            if (best) shore.push(best);
        }
        for (const s of shore) {
            if (!free(s.x, s.z, 1100)) continue;
            const ctx = ctxOf(s.nr.edge, s.x, s.z);
            if (ctx.county < 0) continue;
            add('fishing', { x: s.x, z: s.z, edge: s.nr.edge.id, t: s.nr.t, yaw: Math.atan2(s.wx, s.wz) }, ctx, { name: `${ctx.district} fishing spot`.replace(/^(.)/, (m) => m.toUpperCase()), water: s.x > -200 && Math.hypot(s.x - HARLOW_LAKE.x, s.z - HARLOW_LAKE.z) < HARLOW_LAKE.r + 120 ? 'lake' : riverNear(s.x, s.z) ? 'river' : Math.hypot(s.x - LAKE.x, s.z - LAKE.z) < LAKE.r + 80 ? 'lake' : 'sea' });
        }
        // boat races: a loop of gates offshore of a shore spot that faces open water
        let boats = miamiPass ? 5 : 0;      // (two in the Miami quarter)
        for (const s of shore) {
            if (boats >= 7) break;
            const l = Math.hypot(s.wx, s.wz) || 1, ux = s.wx / l, uz = s.wz / l;
            const cx = s.x + ux * 380, cz = s.z + uz * 380;
            if (!wet(cx, cz, -3)) continue;
            if (sites.some((o) => o.kind === 'boatrace' && Math.hypot(o.x - s.x, o.z - s.z) < 2600)) continue;
            const gates = [];
            for (let k = 0; k < 10; k++) {
                const ang = Math.atan2(-uz, -ux) + (k + 1) / 11 * Math.PI * 2;
                const gx = cx + Math.cos(ang) * 340 * (k % 2 ? 1 : 0.8), gz = cz + Math.sin(ang) * 340 * (k % 2 ? 0.8 : 1);
                if (wet(gx, gz, -2.5)) gates.push({ x: gx, z: gz });
            }
            if (gates.length < 7) continue;
            const start = { x: s.x + ux * 60, z: s.z + uz * 60 };
            if (!wet(start.x, start.z, -1.2)) continue;
            const ctx = ctxOf(s.nr.edge, s.x, s.z);
            add('boatrace', { x: start.x, z: start.z, edge: -1, t: 0, yaw: Math.atan2(ux, uz) }, ctx, { name: `${ctx.district || (miamiPass ? 'Biscayne Bay' : '')} Boat Race`.trim(), gates, water: true });
            boats++;
        }
        // Harlow Lake and the Cedar River
        if (!keysPass && !miamiPass) {
            const L = HARLOW_LAKE, gates = [];
            for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; const gx = L.x + Math.cos(a) * L.r * 0.62, gz = L.z + Math.sin(a) * L.r * 0.62; if (wet(gx, gz, -1.5)) gates.push({ x: gx, z: gz }); }
            const sx = L.x + L.r * 0.62, sz = L.z - 60;
            if (gates.length >= 6 && wet(sx, sz, -1)) add('boatrace', { x: sx, z: sz, edge: -1, t: 0, yaw: Math.PI }, ctxAt(L.x, L.z), { name: 'Harlow Lake Regatta', gates: gates.slice(1).concat([gates[0]]), water: true });
            const rv = [];
            for (let k = 0; k < RIVER.pts.length - 1; k++) {
                const [x0, z0] = RIVER.pts[k], [x1, z1] = RIVER.pts[k + 1], L2 = Math.hypot(x1 - x0, z1 - z0);
                for (let s = 0; s < L2; s += 220) { const x = x0 + (x1 - x0) * s / L2, z = z0 + (z1 - z0) * s / L2; if (wet(x, z, -0.8)) rv.push({ x, z }); }
            }
            // the stretch upstream of the lake: 12 gates
            const tail = rv.slice(-14);
            if (tail.length >= 8) { const st = tail[0]; add('boatrace', { x: st.x, z: st.z, edge: -1, t: 0, yaw: 0 }, ctxAt(st.x, st.z), { name: 'Cedar River Run', gates: tail.slice(1), water: true }); }
        }
    };
    waterPass();

    // ---------------------------------------------------------------- straight roads
    // Drag strips (country roads that run straight for 420 m) and stunt ramps (a ramp
    // where 180 m of road run straight, one in about every two square kilometres).
    {
        const rural = (c) => c === R.RURAL.id || c === R.HIGHWAY.id || c === R.DIRT.id;
        const anyFast = (c) => c !== R.LANE.id && c !== R.RESID.id;
        let drags = 0;
        // (the edges in a fixed scrambled order: a stride through the list)
        // (the roads the map had before the Keys: theirs are numbered after them)
        const n = plan.keysEdge0 ?? edges.length, stride = 7919 % n ? 7919 : 7907;
        for (let k = 0; k < n; k++) {
            const e = edges[(k * stride) % n];
            if (drags >= 9) break;
            if (!rural(e.cls) || plan.county(nodes[e.a].x, nodes[e.a].z) !== 2) continue;
            const run = straight(e, 1, 440, rural);
            if (run.len < 440) continue;
            const s = spotOn(e, 0.15, false);
            if (!free(s.x, s.z, 1600)) continue;
            const ctx = ctxOf(e, s.x, s.z);
            add('drag', s, ctx, { name: `${ctx.district} Drag Strip`, dir: [run.ux, run.uz], from: [run.x0, run.z0], len: 400 });
            drags++;
        }
        rampsPass(0, NZ_MAIN);
    }
    // ramps: per two-by-two square block, the first straight run found
    function rampsPass(j0, j1) {
        const anyFast = (c) => c !== R.LANE.id && c !== R.RESID.id;
        for (let j = j0; j < j1; j += 2) for (let i = 0; i < NX; i += 2) {
            const cand = [];
            for (let dj = 0; dj < 4; dj++) for (let di = 0; di < 4; di++) { const q = quarters[(j * 2 + dj) * QX + i * 2 + di]; if (q) for (const e of q) if (anyFast(e.cls)) cand.push(e); }
            cand.sort((a, b) => hashE(a.id * 3 + 1) - hashE(b.id * 3 + 1));
            for (const e of cand.slice(0, 60)) {
                const A = nodes[e.a];
                if (A.junction && e.len < 40) continue;
                const run = straight(e, 1, 200, anyFast);
                if (run.len < 200) continue;
                const cls = ROAD_BY_ID[e.cls];
                const lane = cls.lanes === 2 ? cls.laneW * 1.5 : cls.laneW * 0.5;
                const x = A.x + run.ux * e.len * 0.5 + (-run.uz) * -lane, z = A.z + run.uz * e.len * 0.5 + run.ux * -lane;
                if (!free(x, z, 350) || !isLand(x, z)) continue;
                const d = plan.district(x, z);
                ramps.push({ id: 100 + ramps.length, x, z, y: plan.heightAt(x, z), yaw: Math.atan2(run.ux, run.uz), district: d, edge: e.id });
                taken.push({ x, z });
                break;
            }
        }
    }

    // ---------------------------------------------------------------- Cedar Fork's woods
    // Hunting stands: a forest lot with a road along it, one in about every three square
    // kilometres of forest.
    {
        for (let j = 0; j < NZ_MAIN; j++) for (let i = 0; i < NX; i++) {
            if ((i + j * 2) % 3) continue;
            const cx = WORLD.x0 + i * KM + Q, cz = WORLD.z0 + j * KM + Q;
            if (plan.county(cx, cz, true) !== 2) continue;
            // woods within 150 m of a road (a few points of the square tried)
            for (let k = 0; k < 12; k++) {
                const x = cx + rng.float(-450, 450), z = cz + rng.float(-450, 450);
                const d = C.describe(x, z);
                if (d.landUse !== 'forest' || d.county !== 2 || !d.road || d.road.dist > 150 || d.road.dist < 14 || !free(x, z, 700)) continue;
                const ctx = ctxAt(x, z);
                add('hunt', { x, z, edge: -1, t: 0, yaw: 0 }, ctx, { name: `${ctx.district} hunting stand`.replace(/^(.)/, (m) => m.toUpperCase()) });
                break;
            }
        }
    }

    // ---------------------------------------------------------------- every square
    const squaresPass = () => {
    const decks = [0, 0, 0, 0];
    const quadOrder = [[0, 0], [1, 1], [1, 0], [0, 1]];
    for (let j = J0; j < NZ_PASS; j++) for (let i = 0; i < NX; i++) {
        // how much of the square is land, and whose
        const per = [0, 0, 0, 0]; let land = 0;
        for (let b = 0; b < 6; b++) for (let a = 0; a < 6; a++) {
            const x = WORLD.x0 + i * KM + 83 + a * 167, z = WORLD.z0 + j * KM + 83 + b * 167;
            if (!isLand(x, z)) continue;
            const c = plan.county(x, z); if (c < 0) continue;
            land++; per[c]++;
        }
        if (land < 5) continue;
        const county = per.indexOf(Math.max(...per));
        const want = Math.max(1, Math.round(QUOTA[county] * Math.min(1, land / 30 + 0.15)));
        let placed = 0;
        for (let pass = 0; pass < 2 && placed < want; pass++) {
            for (const [qa, qb] of quadOrder) {
                if (placed >= want) break;
                const q = quarters[(j * 2 + qb) * QX + i * 2 + qa];
                if (!q || !q.length) continue;
                const qcx = WORLD.x0 + (i * 2 + qa + 0.5) * Q, qcz = WORLD.z0 + (j * 2 + qb + 0.5) * Q;
                // the roads of the quarter, nearest its middle first (a little shuffled)
                const cand = q.map((e) => { const A = nodes[e.a], B = nodes[e.b]; return { e, d: Math.hypot((A.x + B.x) / 2 - qcx, (A.z + B.z) / 2 - qcz) + rng.float(0, 120) }; }).sort((a, b) => a.d - b.d).slice(0, 24);
                let done = false;
                for (const { e } of cand) {
                    if (e.len < 25) continue;
                    const mid = spotOn(e, 0.5, false);
                    if (!isLand(mid.x, mid.z) || !free(mid.x, mid.z, pass ? 110 : 160)) continue;
                    const ctx = ctxOf(e, mid.x, mid.z);
                    if (ctx.county < 0) continue;
                    const deck = DECK[ctx.county];
                    for (let k = 0; k < deck.length; k++) {
                        const kind = deck[(decks[ctx.county] + k) % deck.length];
                        if (!FIT[kind](ctx)) continue;
                        decks[ctx.county] = (decks[ctx.county] + k + 1) % deck.length;
                        const s = spotOn(e, 0.5, FOOT.has(kind), hashE(e.id) < 0.5 ? 1 : -1);
                        add(kind, s, ctx);
                        done = true;
                        break;
                    }
                    if (done) break;
                }
                if (done) placed++;
            }
        }
        // a square of woods without roads: a hunting stand on a forest lot (Cedar Fork)
        if (!placed && county === 2) {
            const cx = WORLD.x0 + i * KM + Q, cz = WORLD.z0 + j * KM + Q;
            for (let k = 0; k < 12; k++) {
                const x = cx + rng.float(-420, 420), z = cz + rng.float(-420, 420);
                const d = C.describe(x, z);
                if (d.landUse !== 'forest' || d.county !== 2 || !free(x, z, 300)) continue;
                const ctx = ctxAt(x, z);
                add('hunt', { x, z, edge: -1, t: 0, yaw: 0 }, ctx, { name: `${ctx.district} hunting stand`.replace(/^(.)/, (m) => m.toUpperCase()) });
                break;
            }
        }
        // ---- the square's collectibles: a hidden package (somewhere open, or by a
        // pavement), and a postcard if it had none
        {
            let spot = null;
            for (let k = 0; k < 24 && !spot; k++) {
                const x = WORLD.x0 + i * KM + rng.float(80, 920), z = WORLD.z0 + j * KM + rng.float(80, 920);
                if (!isLand(x, z)) continue;
                const d = C.describe(x, z);
                // (in the Miami quarter the land has no lots to say what it is: any land off the streets will do,
                // so that an island without streets, Fisher Island, has its package too)
                if ((OPEN_USE.has(d.landUse) || (miamiPass && d.landUse !== 'road' && d.landUse !== 'water')) && d.county >= 0 && free(x, z, 25)) spot = { x, z };
            }
            if (!spot) {
                const all = [];
                for (let qb = 0; qb < 2; qb++) for (let qa = 0; qa < 2; qa++) { const q = quarters[(j * 2 + qb) * QX + i * 2 + qa]; if (q) all.push(...q); }
                for (let k = 0; k < 12 && !spot && all.length; k++) {
                    const e = all[Math.floor(rng.next() * all.length)];
                    const s = spotOn(e, rng.float(0.25, 0.75), true, rng.sign());
                    if (isLand(s.x, s.z) && free(s.x, s.z, 25)) spot = s;
                }
            }
            if (spot) {
                const a = rng.float(0, Math.PI * 2), r = rng.float(25, 70);
                packages.push({ id: packages.length, x: spot.x, z: spot.z, hx: spot.x + Math.cos(a) * r, hz: spot.z + Math.sin(a) * r });
            }
            const hasCard = (opts.cards || []).some((c) => Math.floor((c.x - WORLD.x0) / KM) === i && Math.floor((c.z - WORLD.z0) / KM) === j) || (miamiPass && cards.some((c) => c.id === 300 + j * NX + i));
            if (!hasCard) {
                const all = [];
                for (let qb = 0; qb < 2; qb++) for (let qa = 0; qa < 2; qa++) { const q = quarters[(j * 2 + qb) * QX + i * 2 + qa]; if (q) for (const e of q) if (ROAD_BY_ID[e.cls].walk > 0 || county === 2) all.push(e); }
                for (let k = 0; k < 10 && all.length; k++) {
                    const e = all[Math.floor(rng.next() * all.length)];
                    const s = spotOn(e, rng.float(0.3, 0.7), true, rng.sign());
                    if (!isLand(s.x, s.z) || !free(s.x, s.z, 30)) continue;
                    cards.push({ id: 300 + j * NX + i, x: s.x, z: s.z, district: plan.district(s.x, s.z) });
                    break;
                }
            }
        }
    }
    };
    squaresPass();
    // ---------------------------------------------------------------- more jobs and encounters
    const morePass = () => {
        const turn = [0, 0, 0, 0];
        for (let j = J0; j < NZ_PASS; j++) for (let i = 0; i < NX; i++) {
            const cx = WORLD.x0 + i * KM + Q, cz = WORLD.z0 + j * KM + Q;
            // (the quarter of the square by its number: another one than most of the first round's)
            const order = [[1, 0], [0, 1], [1, 1], [0, 0]];
            let done = false;
            for (let o = 0; o < 4 && !done; o++) {
                const [qa, qb] = order[(o + i + j * 2) % 4];
                const q = quarters[(j * 2 + qb) * QX + i * 2 + qa];
                if (!q || !q.length) continue;
                const cand = q.slice().sort((a, b) => hashE(a.id * 7 + 3) - hashE(b.id * 7 + 3)).slice(0, 16);
                for (const e of cand) {
                    if (e.len < 30) continue;
                    const mid = spotOn(e, 0.5, false);
                    if (!isLand(mid.x, mid.z) || !free(mid.x, mid.z, 95)) continue;
                    const ctx = ctxOf(e, mid.x, mid.z);
                    if (ctx.county < 0) continue;
                    if (ctx.county === 2 && (i + j) % 2) { done = true; break; }
                    const deck = MORE[ctx.county];
                    for (let k = 0; k < deck.length; k++) {
                        const kind = deck[(turn[ctx.county] + k) % deck.length];
                        if (!FIT[kind](ctx)) continue;
                        turn[ctx.county] = (turn[ctx.county] + k + 1) % deck.length;
                        add(kind, spotOn(e, 0.5, FOOT.has(kind), hashE(e.id) < 0.5 ? 1 : -1), ctx);
                        done = true;
                        break;
                    }
                    if (done) break;
                }
            }
            void cx; void cz;
        }
    };
    morePass();
    // ---------------------------------------------------------------- the Florida Keys
    // Everything above again for the Keys alone (their land, their roads, their squares),
    // after everything else: what the map had before keeps its ids and its places.
    keysPass = true; quarters = keysQuarters; NZ_PASS = NZ_KEYS;
    waterPass();
    squaresPass();
    morePass();
    // ---------------------------------------------------------------- the Miami quarter
    // And again for the Miami quarter south of the Keys (world/miami/): its rows of squares,
    // its own streets and its own random numbers, so that nothing before it moves; its ramps
    // too (the old map's are planned once, above).
    if (plan.miami) {
        keysPass = false; miamiPass = true; quarters = miamiQuarters;
        J0 = Math.max(0, Math.floor((MIAMI.z0 - WORLD.z0) / KM)); NZ_PASS = NZ_MIAMI;
        rng = new Rng(77102);
        waterPass();
        rampsPass(J0 - (J0 % 2), NZ_MIAMI);
        squaresPass();
        morePass();
    }
    // ---------------------------------------------------------------- (HD map) the new land
    // And again for the HD edition's new land south of the quarter (world/hd/): its rows of squares, its
    // own streets, its own random numbers, after everything else.
    if (plan.hdEdge0 !== undefined && DISTRICTS.length > HD_D0) {
        miamiPass = false; hdPass = true; quarters = hdQuarters; plan = realPlan;
        J0 = NZ_MIAMI; NZ_PASS = NZ;
        rng = new Rng(77103);
        for (const A of AIRPORTS.slice(1)) fieldSites({ name: A.name, x0: A.x - A.len / 2, x1: A.x + A.len / 2, z: A.z });
        waterPass();
        rampsPass(J0 - (J0 % 2), NZ);
        squaresPass();
        morePass();
    }
    return { sites, ramps, cards, packages };
}
const ENC_NAME = { breakdown: 'Someone has broken down', drunk: 'Drunk driver', fight: 'Street fight', lostdog: 'Lost dog', loose: 'Loose farm animal' };

const ZONE_OF = { downtown: 'centre', midtown: 'centre', beach: 'centre', old: 'old town', blocks: 'old town', villas: 'residential', docks: 'industrial', industry: 'industrial',
    foundry: 'industrial', suburb: 'suburb', village: 'suburb', town: 'suburb', farm: 'farmland', airfield: 'open', ridge: 'open', forest: 'open', woods: 'open', golf: 'open', quarry: 'open',
    deco: 'centre', towers: 'centre', civic: 'centre', marina: 'residential', port: 'industrial', airport: 'open', key: 'residential', keytown: 'old town' };

function hashE(n) { let h = Math.imul(n | 0, 2654435761) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
function riverNear(x, z) {
    for (let k = 0; k < RIVER.pts.length - 1; k++) {
        const [x0, z0] = RIVER.pts[k], [x1, z1] = RIVER.pts[k + 1], ex = x1 - x0, ez = z1 - z0;
        const t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez)));
        if (Math.hypot(x0 + ex * t - x, z0 + ez * t - z) < RIVER.w + 120) return true;
    }
    return false;
}
