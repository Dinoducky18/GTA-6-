// (round 23) A city's airport field: where it stands in the game's world, and the few questions the shared world
// code asks of it. Plain JS, no three.js (node.js runs it for the tests). docs/ADDING-A-CITY.md section 3.6.
//
// A city with an airport says so in its module (data/cities/<id>.js):
//   airport: { data: '<id>', name, sign, at: { lat, lon }, district: '<belt part name>', level?: <metres> }
// `data` names a file of web/src/data/cities/airports/ (written by web/tools/city/airport.mjs from the map's own
// runways, taxiways, aprons, terminals ...: metres from the airport's reference point). `at` is where that
// reference point stands in the game: the real place when the airport lies inside the area, else a place in the
// belt (the airport "brought near", at 1:1 and with its real orientation, as Atlanta's counties are).
//
// What the shared code asks (each a few lines in its own file, and nothing at all when the city has no airport):
//   inField(x, z, m)         the point is inside the airport's fence (or within m metres of it): world/plan.js lays
//                            no lattice street there, world/districts/index.js builds no lot there
//   fieldLevel(x, z, h, raw) the ground's height h with the field made level (world/miami/region.js applyCity)
//   FIELDS                   the fields of this map (none, or one): world/cities/airport/ builds and runs them
import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';
import { toGame } from '../miami/consts.js';
import ATLANTA_AIRPORT from '../../data/cities/airports/atlanta.js';
import LOSANGELES_AIRPORT from '../../data/cities/airports/losangeles.js';

// the airports' data files by name (a new city adds its own import and entry here)
export const AIRPORT_DATA = { atlanta: ATLANTA_AIRPORT, losangeles: LOSANGELES_AIRPORT };

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SLOPE = 160;          // metres over which the level field slopes back to the natural ground outside its fence
const CELL = 16;            // the signed-distance raster's cell (metres)
const PAD = SLOPE + 60;     // how far round the fence the raster reaches

export class Field {
    constructor(def, D) {
        this.def = def; this.D = D;
        const [ox, oz] = toGame(def.at.lat, def.at.lon);
        this.ox = ox; this.oz = oz;
        this.name = def.name || D.name || 'Airport';
        this.fence = D.fence.map(([x, z]) => [ox + x, oz + z]);
        this.x0 = ox + D.box.x0; this.x1 = ox + D.box.x1; this.z0 = oz + D.box.z0; this.z1 = oz + D.box.z1;
        this.level = Number.isFinite(def.level) ? def.level : null;
        // the map's parking decks beside the fence belong to the airport too (no street or lot of the belt there): boxes
        // [x, z, w, d, yaw] in the game
        this.decks = [];
        for (const g of D.garages || []) for (const b of g.b) this.decks.push([ox + b[0], oz + b[1], b[2], b[3], b[4]]);
        this.sdfBuild();
    }
    // signed distance to the fence (positive inside), on a raster over the fence's box and PAD round it
    sdfBuild() {
        const F = this.fence, n = F.length;
        const gx0 = this.gx0 = this.x0 - PAD, gz0 = this.gz0 = this.z0 - PAD;
        const W = this.gW = Math.ceil((this.x1 - this.x0 + 2 * PAD) / CELL) + 1, H = this.gH = Math.ceil((this.z1 - this.z0 + 2 * PAD) / CELL) + 1;
        const sd = this.sd = new Float32Array(W * H);
        for (let j = 0; j < H; j++) {
            const z = gz0 + j * CELL;
            for (let i = 0; i < W; i++) {
                const x = gx0 + i * CELL;
                let best = 1e18, inside = false;
                for (let a = 0, b = n - 1; a < n; b = a++) {
                    const ax = F[a][0], az = F[a][1], bx = F[b][0], bz = F[b][1];
                    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
                    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
                    let t = l2 > 0 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
                    const qx = ax + dx * t - x, qz = az + dz * t - z, d2 = qx * qx + qz * qz;
                    if (d2 < best) best = d2;
                }
                const d = Math.min(Math.sqrt(best), PAD + CELL);
                sd[j * W + i] = inside ? d : -d;
            }
        }
    }
    // signed distance to the fence at a point (bilinear; far outside: -PAD and less)
    dist(x, z) {
        const fx = (x - this.gx0) / CELL, fz = (z - this.gz0) / CELL;
        if (fx < 0 || fz < 0 || fx >= this.gW - 1 || fz >= this.gH - 1) return -PAD - CELL;
        const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, W = this.gW, a = this.sd, k = j * W + i;
        return (a[k] * (1 - tx) + a[k + 1] * tx) * (1 - tz) + (a[k + W] * (1 - tx) + a[k + W + 1] * tx) * tz;
    }
    // the field's level: the mean natural height round its fence (worked out once, from the first raw height asked)
    levelFrom(raw) {
        if (this.level !== null) return this.level;
        let s = 0, k = 0;
        const F = this.fence;
        for (let a = 0; a < F.length; a++) { const b = F[(a + 1) % F.length]; for (let t = 0; t < 1; t += 0.25) { s += raw(F[a][0] + (b[0] - F[a][0]) * t, F[a][1] + (b[1] - F[a][1]) * t); k++; } }
        this.level = Math.round((k ? s / k : 0) * 10) / 10;
        return this.level;
    }
    // within m metres of a parking deck of the airport
    inDeck(x, z, m = 0) {
        for (const b of this.decks) {
            const c = Math.cos(b[4]), s = Math.sin(b[4]), dx = x - b[0], dz = z - b[1], u = dx * c - dz * s, v = dx * s + dz * c;
            if (Math.abs(u) < b[2] / 2 + m && Math.abs(v) < b[3] / 2 + m) return true;
        }
        return false;
    }
    // a point of the data (metres from the reference point) in the game
    gx(x) { return this.ox + x; }
    gz(z) { return this.oz + z; }
}

export const FIELDS = [];
if (CITYMAP && CITY_DEF.airport) {
    const def = CITY_DEF.airport, D = AIRPORT_DATA[def.data || CITY_DEF.id];
    if (D && def.at) FIELDS.push(new Field(def, D));
}

// inside the fence of an airport of this map, or within m metres of it
export function inField(x, z, m = 0) {
    for (let i = 0; i < FIELDS.length; i++) { const F = FIELDS[i]; if (F.decks.length && F.inDeck(x, z, m + 6)) return F; if (x < F.x0 - m - 1 || x > F.x1 + m + 1 || z < F.z0 - m - 1 || z > F.z1 + m + 1) continue; if (F.dist(x, z) > -m) return F; }
    return null;
}
// the ground's height with the fields made level: inside the fence the field's level, sloping back to h over SLOPE m
export function fieldLevel(x, z, h, raw) {
    for (let i = 0; i < FIELDS.length; i++) {
        const F = FIELDS[i];
        if (x < F.x0 - SLOPE || x > F.x1 + SLOPE || z < F.z0 - SLOPE || z > F.z1 + SLOPE) continue;
        const d = F.dist(x, z); if (d <= -SLOPE) continue;
        const lv = F.levelFrom(raw);
        h += (lv - h) * sstep(-SLOPE, 0, d);
    }
    return h;
}
// the box round every field and its slope (for the dressing's keep-clear list)
export const FIELD_BOXES = FIELDS.map((F) => ({ x0: F.x0 - 40, x1: F.x1 + 40, z0: F.z0 - 40, z1: F.z1 + 40 }));
