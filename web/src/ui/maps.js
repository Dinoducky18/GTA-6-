// The two maps: the minimap of the HUD and the big map of the pause menu.
//
// Both draw the island from one picture made at start-up (buildMap) and, on top, the
// route of game.nav and the blips the game's systems give ({ x, z, color, size, edge,
// cat, icon, label, kind }). The minimap is redrawn only when what it shows has changed. The
// big map can be zoomed (wheel, + and -), moved (drag) and clicked: a click sets a
// waypoint, a click on the waypoint clears it, a click on a place sets the waypoint
// there. Its legend is a row of switches, one per kind of place. Pointing at a place (or a
// legend entry) shows a tooltip with its name and what it is (blip.label, blip.kind).

import { POLICE_NAME, CITY_NAME, CITYMAP } from '../data/cities/index.js';
import { WORLD, ROAD_BY_ID, DISTRICTS, COUNTIES } from '../world/plan.js';

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;

// Kinds of place on the map: a name for the legend, a colour, an icon. Other modules
// add their own with ui.mapCategory(key, { name, kind, color, icon }). name: the legend's
// (plural) name; kind: what one such place is, for the pointer's tooltip.
export const CATS = {
    waypoint: { name: 'Waypoint', kind: 'your waypoint', color: '#ff4fa3', icon: 'pin' },
    objective: { name: 'Objective', kind: 'objective', color: '#ffc23a', icon: 'flag' },
    mycar: { name: 'Your car', kind: 'your car', color: '#6dffb0', icon: 'car' },
    mission: { name: 'Missions', kind: 'mission', color: '#ff3d9a', icon: 'star' },
    race: { name: 'Races', kind: 'activity: race', color: '#ff8a3c', icon: 'flag' },
    taxi: { name: 'Taxi ranks', kind: 'activity: taxi job', color: '#ffc23a', icon: 'taxi' },
    garage: { name: 'Garages', kind: 'garage: repairs and upgrades', color: '#5ee9e2', icon: 'wrench' },
    gunshop: { name: 'Gun shops', kind: 'gun shop', color: '#b98cff', icon: 'target' },
    dealer: { name: 'Dealers and rentals', kind: 'vehicle dealer', color: '#ff7ab8', icon: 'wheel' },
    shop: { name: 'Shops', kind: 'shop', color: '#7fd0ff', icon: 'bag' },
    property: { name: 'Your property', kind: 'your property', color: '#6dffb0', icon: 'house' },
    card: { name: 'Postcards nearby', kind: 'collectible', color: '#ffe066', icon: 'card' },
    police: { name: POLICE_NAME, kind: 'police', color: '#4d8dff', icon: 'shield' },
    other: { name: 'Other', kind: 'place', color: '#ffffff', icon: 'dot' },
};

// Groups of kinds, for the legend's first row of switches (round 14): one switch hides or
// shows every kind in the group, on the big map and on the minimap. A kind not named here
// is an activity (most of the kinds other modules add are), 'store_*' kinds are shops.
export const GROUPS = [
    { key: 'shops', name: 'Shops', kind: 'stores, gun shops, body shops, garages, barbers, clothes and tattoos', color: '#7fd0ff' },
    { key: 'banks', name: 'Banks and heists', kind: 'banks, heists and robbery targets', color: '#ffd700' },
    { key: 'homes', name: 'Safehouses and property', kind: 'your home, your property, homes and businesses for sale', color: '#6dffb0' },
    { key: 'activities', name: 'Activities and missions', kind: 'missions, races, jobs and things to do', color: '#ff3d9a' },
    { key: 'crew', name: 'Crew call points', kind: 'where to call your crew in, and your other characters', color: '#ff9f43' },
    { key: 'services', name: 'Hospitals and police', kind: 'hospitals, police stations and police units', color: '#4d8dff' },
    { key: 'other', name: 'Other', kind: 'everything else', color: '#ffffff' },
];
const GROUP_OF = {
    shop: 'shops', gunshop: 'shops', bodyshop: 'shops', styleshop: 'shops', barber: 'shops', tattoo: 'shops', garage: 'shops', dealer: 'shops',
    bank: 'banks', heist: 'banks', crime: 'banks',
    crewheist: 'crew', cast: 'crew',
    property: 'homes', homesale: 'homes', bizsale: 'homes', mybiz: 'homes',
    hospital: 'services', station: 'services', police: 'services',
    waypoint: 'route', objective: 'route', mycar: 'route',              // (never hidden by a group switch)
    other: 'other', witness: 'other',
};
// (round 30) colour-blind-safe markers (Settings, Accessibility): every marker colour goes to the nearest of the
// Okabe-Ito colours, which stay apart for every common kind of colour blindness. Worked out once per colour.
const CB_CACHE = new Map();
export function cbColor(c) {
    if (typeof c !== 'string') return c;
    let o = CB_CACHE.get(c);
    if (o) return o;
    const m = /^#([0-9a-f]{6})$/i.exec(c.trim());
    if (!m) { CB_CACHE.set(c, c); return c; }
    const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx - mn < 40) o = '#ffffff';
    else {
        // the hue picks the colour (lightness alone would not tell a pink from a gold)
        let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4;
        h = (h * 60 + 360) % 360;
        o = h < 18 ? '#d55e00' : h < 40 ? '#e69f00' : h < 70 ? '#f0e442' : h < 165 ? '#009e73' : h < 205 ? '#56b4e9' : h < 255 ? '#0072b2' : '#cc79a7';
    }
    CB_CACHE.set(c, o);
    return o;
}
export const CB_ROUTE = { waypoint: '#cc79a7', objective: '#f0e442' };

export function groupOf(cat) {
    const g = GROUP_OF[cat];
    if (g) return g;
    return cat && cat.startsWith('store_') ? 'shops' : 'activities';
}

// Icons: drawn in a box from -1 to 1, filled with the current fill style.
export const ICONS = {
    dot(c) { c.beginPath(); c.arc(0, 0, 0.5, 0, TAU); c.fill(); },
    pin(c) { c.beginPath(); c.arc(0, -0.25, 0.62, Math.PI * 0.85, Math.PI * 2.15); c.lineTo(0, 0.95); c.closePath(); c.fill('evenodd'); },
    flag(c) { c.fillRect(-0.7, -0.85, 0.22, 1.7); c.beginPath(); c.moveTo(-0.48, -0.8); c.lineTo(0.8, -0.8); c.lineTo(0.5, -0.3); c.lineTo(0.8, 0.2); c.lineTo(-0.48, 0.2); c.closePath(); c.fill(); },
    star(c) { c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.4 : 0.92, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); },
    car(c) { c.beginPath(); rr(c, -0.52, -0.92, 1.04, 1.84, 0.3); c.rect(-0.32, -0.42, 0.64, 0.3); c.rect(-0.32, 0.34, 0.64, 0.2); c.fill('evenodd'); },
    taxi(c) { c.beginPath(); rr(c, -0.85, -0.2, 1.7, 0.7, 0.2); c.fill(); c.beginPath(); c.moveTo(-0.5, -0.2); c.lineTo(-0.3, -0.7); c.lineTo(0.3, -0.7); c.lineTo(0.5, -0.2); c.closePath(); c.fill(); c.beginPath(); c.arc(-0.45, 0.55, 0.24, 0, TAU); c.arc(0.45, 0.55, 0.24, 0, TAU); c.fill(); },
    wrench(c) { c.save(); c.rotate(-Math.PI / 4); c.fillRect(-0.16, -0.35, 0.32, 1.25); c.beginPath(); c.arc(0, -0.5, 0.48, Math.PI * 1.75, Math.PI * 1.25); c.lineTo(0, -0.42); c.closePath(); c.fill(); c.restore(); },
    target(c) { c.beginPath(); c.arc(0, 0, 0.85, 0, TAU); c.arc(0, 0, 0.58, 0, TAU, true); c.fill(); c.beginPath(); c.arc(0, 0, 0.28, 0, TAU); c.fill(); },
    wheel(c) { c.beginPath(); c.arc(0, 0, 0.88, 0, TAU); c.arc(0, 0, 0.6, 0, TAU, true); c.fill(); c.fillRect(-0.7, -0.1, 1.4, 0.2); c.fillRect(-0.1, -0.7, 0.2, 1.4); },
    bag(c) { c.beginPath(); rr(c, -0.7, -0.35, 1.4, 1.25, 0.15); c.fill(); c.beginPath(); c.arc(0, -0.35, 0.4, Math.PI, TAU); c.lineWidth = 0.16; c.strokeStyle = c.fillStyle; c.stroke(); },
    house(c) { c.beginPath(); c.moveTo(0, -0.9); c.lineTo(0.95, -0.05); c.lineTo(0.65, -0.05); c.lineTo(0.65, 0.85); c.lineTo(-0.65, 0.85); c.lineTo(-0.65, -0.05); c.lineTo(-0.95, -0.05); c.closePath(); c.fill(); },
    card(c) { c.beginPath(); rr(c, -0.85, -0.6, 1.7, 1.2, 0.12); c.fill(); },
    shield(c) { c.beginPath(); c.moveTo(0, -0.9); c.lineTo(0.8, -0.6); c.lineTo(0.8, 0.1); c.quadraticCurveTo(0.7, 0.7, 0, 0.95); c.quadraticCurveTo(-0.7, 0.7, -0.8, 0.1); c.lineTo(-0.8, -0.6); c.closePath(); c.fill(); },
    cross(c) { c.fillRect(-0.28, -0.85, 0.56, 1.7); c.fillRect(-0.85, -0.28, 1.7, 0.56); },
    plane(c) { c.beginPath(); c.moveTo(0, -0.95); c.lineTo(0.18, -0.2); c.lineTo(0.95, 0.25); c.lineTo(0.95, 0.45); c.lineTo(0.18, 0.25); c.lineTo(0.12, 0.7); c.lineTo(0.4, 0.9); c.lineTo(-0.4, 0.9); c.lineTo(-0.12, 0.7); c.lineTo(-0.18, 0.25); c.lineTo(-0.95, 0.45); c.lineTo(-0.95, 0.25); c.lineTo(-0.18, -0.2); c.closePath(); c.fill(); },
    boat(c) { c.beginPath(); c.moveTo(-0.9, 0.2); c.lineTo(0.9, 0.2); c.lineTo(0.55, 0.8); c.lineTo(-0.55, 0.8); c.closePath(); c.fill(); c.beginPath(); c.moveTo(0.05, -0.9); c.lineTo(0.05, 0.05); c.lineTo(0.75, 0.05); c.closePath(); c.fill(); c.fillRect(-0.12, -0.9, 0.14, 1.1); },
    bike(c) { c.beginPath(); c.arc(-0.55, 0.35, 0.36, 0, TAU); c.arc(-0.55, 0.35, 0.18, 0, TAU, true); c.fill(); c.beginPath(); c.arc(0.55, 0.35, 0.36, 0, TAU); c.arc(0.55, 0.35, 0.18, 0, TAU, true); c.fill(); c.beginPath(); c.moveTo(-0.55, 0.3); c.lineTo(-0.1, -0.4); c.lineTo(0.35, -0.4); c.lineTo(0.6, 0.3); c.lineTo(0.42, 0.3); c.lineTo(0.2, -0.2); c.lineTo(-0.05, -0.2); c.lineTo(-0.4, 0.35); c.closePath(); c.fill(); },
};

export class Maps {
    constructor(settings) {
        this.settings = settings;
        this.mini = $('minimap').getContext('2d');
        this.big = $('bigmap').getContext('2d');
        this.mapCanvas = null;
        this.miniKey = '';
        this.view = { cx: 0, cz: 0, k: 1 };          // the big map: world point in the middle, zoom (1: the whole island)
        this.cursor = null;                           // the gamepad's pointer on the big map, in canvas pixels
        this.off = new Set();                         // kinds switched off in the legend
        this.offGroups = new Set();                   // groups of kinds switched off (GROUPS)
        this.groupCache = new Map();                  // kind -> group (worked out once per kind)
        this.state = null;                            // what the big map was last asked to draw
        this.onPick = null;                           // (x, z, blip or null, onWaypoint) when the map is clicked
        this.rim = null;                              // (round 22) a city's land and water beyond the picture's four sides (buildMap)
        this.bindBigMap();
        // (round 22: the map screen's credit line names the city being played; Miami's is left as written)
        if (CITYMAP) for (const el of document.querySelectorAll('.maphelp')) if (/Miami map data/.test(el.textContent)) el.innerHTML = el.innerHTML.replace('Miami map data', `${CITY_NAME} map data`);
    }

    // ------------------------------------------------------------------ the picture of the island
    // The whole land drawn once: sea, the three counties with the dashed lines between
    // them, districts, roads (highways stand out, farm tracks are faint), the runway.
    buildMap(plan, content) {
        const W = 2048, H = Math.round(W * (WORLD.z1 - WORLD.z0) / (WORLD.x1 - WORLD.x0));
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(W, H);
        const sx = (WORLD.x1 - WORLD.x0) / W, sz = (WORLD.z1 - WORLD.z0) / H;
        const dcol = DISTRICTS.map((d) => hexToRgb(d.color));
        const county = new Int8Array(W * H).fill(-1);
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
            const x = WORLD.x0 + (i + 0.5) * sx, z = WORLD.z0 + (j + 0.5) * sz;
            const h = plan.heightRaw(x, z);
            const k = (j * W + i) * 4;
            if (h < 0.2) {
                // the sea: teal in the shallows, night blue far out
                const deep = Math.min(1, -h / 25);
                img.data[k] = 22 - 10 * deep; img.data[k + 1] = 126 - 82 * deep; img.data[k + 2] = 150 - 62 * deep;
            } else {
                const d = plan.district(x, z);
                const col = dcol[d] || [120, 140, 90];
                const shade = 0.85 + Math.min(0.35, h / 400);
                img.data[k] = col[0] * shade * 0.62 + 46; img.data[k + 1] = col[1] * shade * 0.62 + 40; img.data[k + 2] = col[2] * shade * 0.62 + 52;
                if (dcol[d]) county[j * W + i] = DISTRICTS[d].county;
            }
            img.data[k + 3] = 255;
        }
        // (round 22: a city's map goes on beyond the world's rectangle as the world itself does: what lies at the
        // picture's edge carries on outwards, so an inland edge is land in the ground's own colour there and an
        // edge in water (a river, a bay) stays water. Kept here, once: the picture's outermost row and column on
        // each side, before the lines and the roads are drawn on it, and its four corner colours. Miami has none:
        // the sea is all round it)
        this.rim = null;
        if (CITYMAP) {
            const strip = (w, h, dx, dy, qx, qy, qw, qh) => {
                const s = document.createElement('canvas'); s.width = w; s.height = h;
                const g = s.getContext('2d');
                // (two pixels thick, both the same: stretched, it has no soft edge)
                g.putImageData(img, dx, dy, qx, qy, qw, qh);
                g.putImageData(img, dx + (w === 2 ? 1 : 0), dy + (h === 2 ? 1 : 0), qx, qy, qw, qh);
                return s;
            };
            const at = (i, j) => { const k = (j * W + i) * 4; return `rgb(${img.data[k]},${img.data[k + 1]},${img.data[k + 2]})`; };
            this.rim = {
                n: strip(W, 2, 0, 0, 0, 0, W, 1), s: strip(W, 2, 0, -(H - 1), 0, H - 1, W, 1),
                w: strip(2, H, 0, 0, 0, 0, 1, H), e: strip(2, H, -(W - 1), 0, W - 1, 0, 1, H),
                nw: at(0, 0), ne: at(W - 1, 0), sw: at(0, H - 1), se: at(W - 1, H - 1),
            };
        }
        // the county lines: dashes where one county meets another
        for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
            const c0 = county[j * W + i];
            if (c0 < 0) continue;
            const c1 = county[j * W + i + 1], c2 = county[(j + 1) * W + i];
            if ((c1 >= 0 && c1 !== c0) || (c2 >= 0 && c2 !== c0)) {
                if (((i + j) >> 3) & 1) continue;
                for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = ((j + a) * W + i + b) * 4; img.data[k] = 11; img.data[k + 1] = 10; img.data[k + 2] = 42; }
            }
        }
        ctx.putImageData(img, 0, 0);
        const P = (x, z) => [(x - WORLD.x0) / sx, (z - WORLD.z0) / sz];
        // roads: farm tracks first, highways last (classes: avenue 0, street 1, lane 2, rural 3, highway 4, dirt 5, residential 6)
        ctx.lineCap = 'round';
        const order = [5, 6, 2, 3, 1, 0, 4];
        const style = ['#ffe2a6', '#f3ece6', '#f3ece6', '#f3ece6', '#ffb347', '#c9ae82', '#f3ece6'];
        for (const cl of order) {
            const cls = ROAD_BY_ID[cl];
            if (!cls) continue;
            ctx.strokeStyle = style[cl];
            ctx.lineWidth = cl === 4 ? 4.2 : cl === 5 ? 1.0 : Math.max(1.2, cls.width / sx * 0.8);
            ctx.beginPath();
            for (const e of plan.edges) {
                if (e.cls !== cl || e.fw || e.span || e.tube) continue;      // (round 22: a city's freeways, decks and tunnels are drawn after the streets, below)
                const A = plan.nodes[e.a], B = plan.nodes[e.b];
                const [x0, y0] = P(A.x, A.z), [x1, y1] = P(B.x, B.z);
                ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
            }
            ctx.stroke();
        }
        // (round 22, a city) the roads on other levels, so that a deck and the street under it read as two roads: tunnels
        // first, as a broken line; then the freeways on the ground and in cuttings; then everything that is carried, each
        // with a dark edge, so that a deck is seen to pass over what lies under it
        if (CITYMAP) {
            const line = (pick, color, width, dash) => {
                ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
                ctx.beginPath();
                for (const e of plan.edges) { if (!pick(e)) continue; const A = plan.nodes[e.a], B = plan.nodes[e.b]; const [x0, y0] = P(A.x, A.z), [x1, y1] = P(B.x, B.z); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
                ctx.stroke(); ctx.setLineDash([]);
            };
            const wOf = (e) => (e.fw ? (e.ramp ? 1.6 : 3.0) : Math.max(1.2, ROAD_BY_ID[e.cls].width / sx * 0.8));
            for (const wide of [false, true]) {
                const pk = (f) => (e) => f(e) && (e.fw && !e.ramp) === wide;
                line(pk((e) => e.tube), '#9aa3ad', wide ? 3.0 : 1.6, [5, 4]);
                line(pk((e) => e.fw && !e.tube && !e.span), '#3a2c16', wide ? 4.4 : 2.8);
                line(pk((e) => e.fw && !e.tube && !e.span), wide ? '#ffb347' : '#ffd08a', wide ? 3.0 : 1.6);
            }
            for (const wide of [false, true]) {
                const pk = (e) => e.span && (!!e.fw && !e.ramp) === wide;
                ctx.lineCap = 'butt';
                for (const e of plan.edges) { if (!pk(e)) continue; const A = plan.nodes[e.a], B = plan.nodes[e.b]; const [x0, y0] = P(A.x, A.z), [x1, y1] = P(B.x, B.z), w = wOf(e); ctx.setLineDash([]); ctx.strokeStyle = '#2a2018'; ctx.lineWidth = w + 1.6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
                ctx.lineCap = 'round';
                for (const e of plan.edges) { if (!pk(e)) continue; const A = plan.nodes[e.a], B = plan.nodes[e.b]; const [x0, y0] = P(A.x, A.z), [x1, y1] = P(B.x, B.z); ctx.strokeStyle = e.fw ? (e.ramp ? '#ffd08a' : '#ffb347') : style[e.cls]; ctx.lineWidth = wOf(e); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
            }
        }
        // US-1 over the Keys (two lanes, but the way there): drawn as the highways are
        ctx.strokeStyle = style[4]; ctx.lineWidth = 3.4;
        ctx.beginPath();
        for (const e of plan.edges) {
            if (!e.us1) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const [x0, y0] = P(A.x, A.z), [x1, y1] = P(B.x, B.z);
            ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        }
        ctx.stroke();
        if (content.landmarks.runway) {
            const r = content.landmarks.runway;
            const [x0, y0] = P(r.x0, r.z - r.w / 2), [x1, y1] = P(r.x1, r.z + r.w / 2);
            ctx.fillStyle = '#4a4660'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        }
        this.mapCanvas = c;
        this.mapScale = { sx, sz, W, H };
        this.plan = plan;
        this.view.cx = (WORLD.x0 + WORLD.x1) / 2; this.view.cz = (WORLD.z0 + WORLD.z1) / 2;
        // where each county's name goes on the big map: the middle of its land
        this.countyLabels = COUNTIES.map((cn) => {
            let n = 0, mx = 0, mz = 0;
            for (let j = 0; j < H; j += 8) for (let i = 0; i < W; i += 8) if (county[j * W + i] === cn.id) { n++; mx += i; mz += j; }
            return { name: cn.name, x: WORLD.x0 + (mx / Math.max(1, n)) * sx, z: WORLD.z0 + (mz / Math.max(1, n)) * sz };
        });
    }

    toMap(x, z) { return [(x - WORLD.x0) / this.mapScale.sx, (z - WORLD.z0) / this.mapScale.sz]; }

    // (round 22) A city's land (and water) beyond the picture: drawn round the rectangle x, y, w, h where the
    // picture is about to be drawn, out to `far` on every side, in the units of the canvas as it is set. Each
    // point outside takes the colour of the nearest point of the picture's edge. o: how far the pieces lie over
    // one another and under the picture (no hairline of the background between them). Nothing in Miami.
    paintRim(ctx, x, y, w, h, far, o = 1) {
        const r = this.rim;
        if (!r) return;
        ctx.fillStyle = r.nw; ctx.fillRect(x - far, y - far, far + o, far + o);
        ctx.fillStyle = r.ne; ctx.fillRect(x + w - o, y - far, far + o, far + o);
        ctx.fillStyle = r.sw; ctx.fillRect(x - far, y + h - o, far + o, far + o);
        ctx.fillStyle = r.se; ctx.fillRect(x + w - o, y + h - o, far + o, far + o);
        ctx.drawImage(r.n, x, y - far, w, far + o);
        ctx.drawImage(r.s, x, y + h - o, w, far + o);
        ctx.drawImage(r.w, x - far, y, far + o, h);
        ctx.drawImage(r.e, x + w - o, y, far + o, h);
    }

    // The canvases follow the size they are shown at (sharp at 4K, no more pixels than
    // needed at 720p). Called when the window changes, never while drawing.
    resize() {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cv = $('minimap');
        const css = cv.clientWidth || 220;
        const px = Math.max(160, Math.min(520, Math.round(css * dpr)));
        if (cv.width !== px) { cv.width = px; cv.height = px; this.miniKey = ''; }
    }

    // ------------------------------------------------------------------ the minimap
    // route: game.nav (its path from where the player is) or null.
    drawMinimap(px, pz, heading, blips, zoom = 1, policeCircle, nav, blipVersion = 0) {
        if (!this.mapCanvas) return;
        const ctx = this.mini, S = ctx.canvas.width, u = S / 220;
        // (round 20: toMap() written out: no two-number array made a frame)
        const mx = (px - WORLD.x0) / this.mapScale.sx, my = (pz - WORLD.z0) / this.mapScale.sz;
        // nothing moved, nothing to draw
        // (numbers compared one by one: no string is built on a frame)
        const K = this.mk || (this.mk = [0, 0, 0, 0, 0, 0, 0]);
        const k0 = Math.round(mx * 3), k1 = Math.round(my * 3), k2 = Math.round(heading * 160), k5 = nav && nav.path.length > 1 ? nav.version * 1000 + nav.index : -1, k6 = policeCircle ? Math.round(policeCircle.r) + 1 : 0;
        if (this.blipsChanged) { this.blipsChanged = false; this.miniKey = ''; }
        if (this.miniKey && K[0] === k0 && K[1] === k1 && K[2] === k2 && K[3] === zoom && K[4] === blipVersion && K[5] === k5 && K[6] === k6) return;
        // only the player's place or heading changed: thirty times a second is enough (the
        // map is drawn from a large picture; at 60 frames a second every other frame is kept)
        const now = performance.now();
        if (this.miniKey && K[3] === zoom && K[4] === blipVersion && K[5] === k5 && K[6] === k6 && now - (this.miniAt || 0) < 30) return;
        this.miniAt = now;
        K[0] = k0; K[1] = k1; K[2] = k2; K[3] = zoom; K[4] = blipVersion; K[5] = k5; K[6] = k6;
        this.miniKey = 'drawn';
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.save();
        ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, 7); ctx.clip();
        ctx.fillStyle = '#0c3b63'; ctx.fillRect(0, 0, S, S);
        const scale = 1.6 * zoom * u * this.mapScale.sx / 4;    // minimap pixels per map pixel (0.4 px a metre at zoom 1)
        ctx.translate(S / 2, S / 2);
        ctx.rotate(-heading);
        ctx.scale(scale, scale);
        // only the part of the map round the player (the whole land is a large picture)
        {
            const mc = this.mapCanvas, R = Math.ceil(S * 0.72 / scale) + 2;
            const sx = Math.max(0, Math.floor(mx - R)), sy = Math.max(0, Math.floor(my - R));
            const sw = Math.min(mc.width, Math.ceil(mx + R)) - sx, sh = Math.min(mc.height, Math.ceil(my + R)) - sy;
            // (round 22: in a city, near the world's edge only: the land beyond it, not the sea's blue)
            if (this.rim && (mx < R || my < R || mx > mc.width - R || my > mc.height - R)) this.paintRim(ctx, -mx, -my, mc.width, mc.height, R + 4096, 1);      // (far enough when the player stands out on the apron too)
            if (sw > 0 && sh > 0) ctx.drawImage(mc, sx, sy, sw, sh, sx - mx, sy - my, sw, sh);
        }
        // the route: from the player along what is left of it
        if (nav && nav.path.length > 1) {
            const pts = nav.path;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            for (let i = nav.index + 1; i < pts.length; i++) { const p = pts[i]; ctx.lineTo((p.x - WORLD.x0) / this.mapScale.sx - mx, (p.z - WORLD.z0) / this.mapScale.sz - my); }
            ctx.lineJoin = 'round'; ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(11,10,42,0.9)'; ctx.lineWidth = 7 * u / scale; ctx.stroke();
            const objR = nav.target && nav.target.objective;
            ctx.strokeStyle = this.cb ? (objR ? CB_ROUTE.objective : CB_ROUTE.waypoint) : objR ? '#ffc23a' : '#ff4fa3'; ctx.lineWidth = 4 * u / scale;
            if (this.cb && objR) { ctx.setLineDash([9 * u / scale, 6 * u / scale]); ctx.stroke(); ctx.setLineDash([]); } else ctx.stroke();
        }
        if (policeCircle) {
            const [cx, cy] = this.toMap(policeCircle.x, policeCircle.z);
            ctx.beginPath(); ctx.arc(cx - mx, cy - my, policeCircle.r / this.mapScale.sx, 0, 7);
            ctx.fillStyle = 'rgba(60,120,255,0.2)'; ctx.fill(); ctx.strokeStyle = 'rgba(110,170,255,0.85)'; ctx.lineWidth = 2 * u / scale; ctx.stroke();
        }
        const maxR = (S / 2 - 9 * u) / scale;
        const filtered = this.off.size > 0 || this.offGroups.size > 0;
        // (round 20, drive: the blips' places on the map picture are worked out when the blips change (a few times a
        // second), into a typed array, not read from every blip at every draw: the blips are objects of many shapes,
        // made by a dozen systems, and reading a fractional number from such an object makes a new object each time)
        let BX = this.bxy;
        if (!BX || this.bxyV !== blipVersion || this.bxyN !== blips.length) {
            if (!BX || BX.length < blips.length * 2) BX = this.bxy = new Float32Array(Math.max(256, blips.length * 4));
            for (let i = 0; i < blips.length; i++) { const b = blips[i]; BX[i * 2] = (b.x - WORLD.x0) / this.mapScale.sx; BX[i * 2 + 1] = (b.z - WORLD.z0) / this.mapScale.sz; }
            this.bxyV = blipVersion; this.bxyN = blips.length;
        }
        for (let i = 0; i < blips.length; i++) {
            let dx = BX[i * 2] - mx, dy = BX[i * 2 + 1] - my;
            const d = Math.sqrt(dx * dx + dy * dy);
            const b = blips[i];
            // (outside the circle and not one that is kept on its rim: most of them)
            if (d > maxR && !b.edge) continue;
            if (filtered && !this.visible(b)) continue;          // (the legend's switches count here too)
            if (d > maxR) { dx *= maxR / d; dy *= maxR / d; }
            const size = b.size || 4;
            // round 14: places of a kind with an icon are drawn a little larger, with the
            // same icon as on the big map, kept upright as the minimap turns
            const cat = b.cat ? CATS[b.cat] : null;
            const draw = !b.nav && cat && b.cat !== 'other' && b.cat !== 'police' && b.cat !== 'card' ? ICONS[b.icon || cat.icon] : null;
            const rpx = (draw && draw !== ICONS.dot ? Math.max(size, 6.8) : size) * u;     // radius in minimap pixels
            const r = rpx / scale;
            ctx.beginPath(); ctx.arc(dx, dy, r, 0, 7);
            ctx.fillStyle = this.cb ? cbColor(b.color) : b.color; ctx.fill();
            ctx.lineWidth = 1.3 * u / scale; ctx.strokeStyle = '#0b0a2a'; ctx.stroke();
            if (b.nav) { ctx.beginPath(); ctx.arc(dx, dy, r * 0.4, 0, 7); ctx.fillStyle = '#0b0a2a'; ctx.fill(); }
            else if (draw && draw !== ICONS.dot && rpx >= 4.5) {
                ctx.save(); ctx.translate(dx, dy); ctx.rotate(heading); ctx.scale(r * 0.6, r * 0.6);
                ctx.fillStyle = '#0b0a2a';
                draw(ctx);
                ctx.restore();
            }
        }
        ctx.restore();
        // the player's arrow (always points up), north on the rim
        ctx.save();
        ctx.translate(S / 2, S / 2); ctx.scale(u, u);
        ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 7.5); ctx.lineTo(0, 3.5); ctx.lineTo(-7, 7.5); ctx.closePath();
        ctx.fillStyle = '#fff6ee'; ctx.fill(); ctx.strokeStyle = '#0b0a2a'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.rotate(-heading);
        ctx.beginPath(); ctx.arc(0, -98, 9, 0, 7); ctx.fillStyle = '#0b0a2a'; ctx.fill();
        ctx.fillStyle = '#ffc23a'; ctx.font = '800 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('N', 0, -97.5);
        ctx.restore();
    }

    // ------------------------------------------------------------------ the big map
    // Called when the pause menu opens (and by its own handlers after that).
    drawBigMap(px, pz, heading, blips, nav) {
        this.state = { px, pz, heading, blips: blips || [], nav: nav && nav.path ? nav : null };
        this.sizeBig();
        this.legend();
        this.paintBig();
        this.distText();
    }
    // Round 14: the line over the full-screen map that says where the waypoint is and how
    // far by road (or that none is set). Written only when its text changes.
    distText() {
        const el = $('mapdist'), st = this.state;
        if (!el || !st) return;
        const nav = st.nav, f = (m) => (this.fmt ? this.fmt(m) : Math.round(m) + ' m');
        let t = document.body.classList.contains('pad-active') ? 'No waypoint: move the pointer with the left stick and press A to set one (LT, RT: zoom)' : 'No waypoint: click the map (or Enter with the arrows) to set one';
        if (nav && nav.target) {
            const straight = Math.hypot(nav.target.x - st.px, nav.target.z - st.pz);
            t = `${nav.target.label}: ${nav.distance > 0 ? f(nav.distance) + ' by road' : 'finding the route...'} \u00b7 ${f(straight)} straight`;
        }
        if (el.textContent !== t) el.textContent = t;
    }
    // Open the map on the player, a little closer than the whole island.
    openOn(px, pz) {
        this.view.k = 4; this.view.cx = px; this.view.cz = pz; this.cursor = null;     // (about 3.4 km across)
        this.clampView();
    }
    sizeBig() {
        const cv = $('bigmap');
        const w = cv.clientWidth, h = cv.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = Math.round(w * dpr), H = Math.round(h * dpr);
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    }
    // Pixels of the canvas per metre, and the canvas point of a world point.
    bigScale() {
        const cv = $('bigmap');
        return Math.min(cv.width / (WORLD.x1 - WORLD.x0), cv.height / (WORLD.z1 - WORLD.z0)) * this.view.k;
    }
    worldToBig(x, z) { const cv = $('bigmap'), s = this.bigScale(); return [cv.width / 2 + (x - this.view.cx) * s, cv.height / 2 + (z - this.view.cz) * s]; }
    bigToWorld(cxp, cyp) { const cv = $('bigmap'), s = this.bigScale(); return [this.view.cx + (cxp - cv.width / 2) / s, this.view.cz + (cyp - cv.height / 2) / s]; }
    clampView() {
        const v = this.view;
        v.k = Math.max(1, Math.min(24, v.k));
        const hw = (WORLD.x1 - WORLD.x0) / 2 * (1 - 1 / v.k) + 60, hh = (WORLD.z1 - WORLD.z0) / 2 * (1 - 1 / v.k) + 60;
        const mx = (WORLD.x0 + WORLD.x1) / 2, mz = (WORLD.z0 + WORLD.z1) / 2;
        v.cx = Math.max(mx - hw, Math.min(mx + hw, v.cx)); v.cz = Math.max(mz - hh, Math.min(mz + hh, v.cz));
    }
    zoomAt(factor, cxp, cyp) {
        const cv = $('bigmap');
        if (cxp === undefined) { cxp = cv.width / 2; cyp = cv.height / 2; }
        const [wx, wz] = this.bigToWorld(cxp, cyp);
        this.view.k = Math.max(1, Math.min(24, this.view.k * factor));
        const s = this.bigScale();
        this.view.cx = wx - (cxp - cv.width / 2) / s; this.view.cz = wz - (cyp - cv.height / 2) / s;
        this.clampView();
        this.paintBig();
    }
    groupKey(cat) {
        let g = this.groupCache.get(cat);
        if (g === undefined) { g = groupOf(cat); this.groupCache.set(cat, g); }
        return g;
    }
    visible(b) {
        const k = b.cat || 'other';
        if (this.off.has(k)) return false;
        return this.offGroups.size === 0 || !this.offGroups.has(this.groupKey(k));
    }
    // A switch of the legend changed: both maps are drawn again.
    filtersChanged() { this.legendKey = ''; this.miniKey = ''; this.blipsChanged = true; }

    paintBig() {
        const st = this.state;
        if (!st || !this.mapCanvas) return;
        const cv = $('bigmap'), ctx = this.big, W = cv.width, H = cv.height;
        const s = this.bigScale(), u = W / 900;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#0c2b52'; ctx.fillRect(0, 0, W, H);
        const [ox, oy] = this.worldToBig(WORLD.x0, WORLD.z0);
        ctx.imageSmoothingQuality = 'high';
        if (this.rim) this.paintRim(ctx, ox, oy, (WORLD.x1 - WORLD.x0) * s, (WORLD.z1 - WORLD.z0) * s, W + H, 1);      // (round 22: a city's land beyond its edge)
        ctx.drawImage(this.mapCanvas, ox, oy, (WORLD.x1 - WORLD.x0) * s, (WORLD.z1 - WORLD.z0) * s);
        // close up the picture is coarse (4 m a pixel): the roads are drawn again as lines
        if (this.view.k >= 2.2 && this.plan) {
            const [x0, z0] = this.bigToWorld(0, 0), [x1, z1] = this.bigToWorld(W, H);
            ctx.lineCap = 'round';
            for (let pass = 0; pass < 2; pass++) {
                ctx.beginPath();
                for (const e of this.plan.edges) {
                    if ((e.cls === 0) !== (pass === 1) || e.fw || e.tube) continue;      // (round 22: the freeways and tunnels keep the picture's own drawing)
                    const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
                    if (Math.max(A.x, B.x) < x0 || Math.min(A.x, B.x) > x1 || Math.max(A.z, B.z) < z0 || Math.min(A.z, B.z) > z1) continue;
                    ctx.moveTo((A.x - this.view.cx) * s + W / 2, (A.z - this.view.cz) * s + H / 2);
                    ctx.lineTo((B.x - this.view.cx) * s + W / 2, (B.z - this.view.cz) * s + H / 2);
                }
                ctx.strokeStyle = pass ? '#ffe2a6' : '#f3ece6';
                ctx.lineWidth = Math.max(1.5, (pass ? 13 : 7) * s);
                ctx.stroke();
            }
            // close up, the real street names of the Miami quarter along its streets (one label for a name every 250 m or so)
            if (this.view.k >= 4.5) {
                ctx.font = `600 ${Math.max(9, Math.round(10 * u))}px sans-serif`;
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                const placed = new Map();
                for (const e of this.plan.edges) {
                    if (!e.miami || !e.name || e.len < 40 || e.cls === 2) continue;
                    const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
                    const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
                    if (mx < x0 || mx > x1 || mz < z0 || mz > z1) continue;
                    const prev = placed.get(e.name);
                    if (prev && prev.some((p) => Math.abs(p[0] - mx) + Math.abs(p[1] - mz) < 250)) continue;
                    (prev || placed.set(e.name, []).get(e.name)).push([mx, mz]);
                    let ang = Math.atan2(B.z - A.z, B.x - A.x); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
                    ctx.save(); ctx.translate((mx - this.view.cx) * s + W / 2, (mz - this.view.cz) * s + H / 2); ctx.rotate(ang);
                    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,250,240,0.85)'; ctx.strokeText(e.name, 0, 0);
                    ctx.fillStyle = '#2a2a3a'; ctx.fillText(e.name, 0, 0); ctx.restore();
                }
            }
        }
        // county names (big, faint), then district names
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (this.countyLabels) {
            ctx.font = `900 ${Math.round(20 * u)}px sans-serif`;
            for (const c of this.countyLabels) {
                const [x, y] = this.worldToBig(c.x, c.z);
                if (x < -200 || y < -40 || x > W + 200 || y > H + 40) continue;
                ctx.fillStyle = 'rgba(11,10,42,0.45)'; ctx.fillText(c.name.toUpperCase(), x + 1.5 * u, y + 1.5 * u - 26 * u);
                ctx.fillStyle = 'rgba(255,246,238,0.8)'; ctx.fillText(c.name.toUpperCase(), x, y - 26 * u);
            }
        }
        ctx.font = `800 ${Math.round(12 * u)}px sans-serif`;
        for (const d of DISTRICTS) {
            const [x, y] = this.worldToBig(d.seed[0], d.seed[1]);
            if (x < -50 || y < -20 || x > W + 50 || y > H + 20) continue;
            const w = ctx.measureText(d.name.toUpperCase()).width + 14 * u;
            ctx.fillStyle = 'rgba(11,10,42,0.62)';
            ctx.beginPath(); rr(ctx, x - w / 2, y - 10 * u, w, 20 * u, 10 * u); ctx.fill();
            ctx.fillStyle = '#fff6ee'; ctx.fillText(d.name.toUpperCase(), x, y + 0.5 * u);
        }
        // the route
        const nav = st.nav;
        if (nav && nav.path.length > 1 && this.visible({ cat: nav.target && nav.target.objective ? 'objective' : 'waypoint' })) {
            ctx.beginPath();
            const [sx0, sy0] = this.worldToBig(st.px, st.pz);
            ctx.moveTo(sx0, sy0);
            for (let i = nav.index + 1; i < nav.path.length; i++) { const [x, y] = this.worldToBig(nav.path[i].x, nav.path[i].z); ctx.lineTo(x, y); }
            ctx.lineJoin = 'round'; ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(11,10,42,0.9)'; ctx.lineWidth = 7 * u; ctx.stroke();
            const objR = nav.target && nav.target.objective;
            ctx.strokeStyle = this.cb ? (objR ? CB_ROUTE.objective : CB_ROUTE.waypoint) : objR ? '#ffc23a' : '#ff4fa3'; ctx.lineWidth = 3.6 * u;
            if (this.cb && objR) { ctx.setLineDash([8 * u, 5 * u]); ctx.stroke(); ctx.setLineDash([]); } else ctx.stroke();
        }
        // places
        for (const b of st.blips) {
            if (!this.visible(b)) continue;
            const [x, y] = this.worldToBig(b.x, b.z);
            if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
            this.icon(ctx, x, y, b, u);
        }
        // the player: an arrow that points the way they face
        const [x, y] = this.worldToBig(st.px, st.pz);
        ctx.save(); ctx.translate(x, y); ctx.rotate(st.heading); ctx.scale(u, u);
        ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fillStyle = 'rgba(255,246,238,0.22)'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9, 9); ctx.lineTo(0, 4.5); ctx.lineTo(-9, 9); ctx.closePath();
        ctx.fillStyle = '#fff6ee'; ctx.fill(); ctx.strokeStyle = '#0b0a2a'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
        // the gamepad's pointer
        if (this.cursor) {
            const c = this.cursor;
            ctx.strokeStyle = '#fff6ee'; ctx.lineWidth = 2 * u;
            ctx.beginPath(); ctx.arc(c.x, c.y, 9 * u, 0, 7); ctx.moveTo(c.x - 16 * u, c.y); ctx.lineTo(c.x - 4 * u, c.y); ctx.moveTo(c.x + 4 * u, c.y); ctx.lineTo(c.x + 16 * u, c.y);
            ctx.moveTo(c.x, c.y - 16 * u); ctx.lineTo(c.x, c.y - 4 * u); ctx.moveTo(c.x, c.y + 4 * u); ctx.lineTo(c.x, c.y + 16 * u); ctx.stroke();
        }
        // scale bar
        const metres = [50, 100, 200, 500, 1000, 2000, 5000].find((m) => m * s > 60 * u) || 5000;
        ctx.fillStyle = 'rgba(11,10,42,0.6)'; ctx.beginPath(); rr(ctx, W - metres * s - 22 * u, H - 30 * u, metres * s + 14 * u, 22 * u, 6 * u); ctx.fill();
        ctx.fillStyle = '#fff6ee'; ctx.fillRect(W - metres * s - 15 * u, H - 13 * u, metres * s, 2 * u);
        ctx.font = `700 ${Math.round(10 * u)}px sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(metres >= 1000 ? `${metres / 1000} km` : `${metres} m`, W - 15 * u, H - 16 * u);
    }

    icon(ctx, x, y, b, u) {
        const cat = CATS[b.cat] || CATS.other;
        const draw = ICONS[b.icon || cat.icon] || ICONS.dot;
        const big = b.nav || b.cat === 'mycar';
        // (with hundreds of places on the map, zoomed right out they are dots, a little
        // smaller than up close, and the icons come in as the map is zoomed)
        const far = this.view.k < 1.8 && !big && b.cat !== 'objective' && b.cat !== 'waypoint' && b.cat !== 'mission';
        const r = (big ? 11 : b.cat === 'card' || b.cat === 'police' || !b.cat ? 6.5 : far ? 5 : 9) * u;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
        ctx.fillStyle = this.cb ? cbColor(b.color || cat.color) : b.color || cat.color; ctx.fill();
        ctx.lineWidth = 1.6 * u; ctx.strokeStyle = '#0b0a2a'; ctx.stroke();
        if (r < 7 * u) return;
        ctx.save(); ctx.translate(x, y); ctx.scale(r * 0.62, r * 0.62);
        ctx.fillStyle = '#0b0a2a';
        draw(ctx);
        ctx.restore();
    }

    // The legend: one switch per kind of place that is on the map now.
    legend() {
        const el = $('maplegend'), st = this.state;
        const seen = [];
        for (const b of st.blips) { const k = b.cat || 'other'; if (!seen.includes(k)) seen.push(k); }
        const order = Object.keys(CATS);
        seen.sort((a, b) => order.indexOf(a) - order.indexOf(b));
        const key = seen.join(',') + '|' + [...this.off].join(',') + '|' + [...this.offGroups].join(',');
        if (key === this.legendKey) return;
        this.legendKey = key;
        this.counts = {}; this.groupCounts = {};
        for (const b of st.blips) { const k = b.cat || 'other'; this.counts[k] = (this.counts[k] || 0) + 1; const g = this.groupKey(k); this.groupCounts[g] = (this.groupCounts[g] || 0) + 1; }
        const groups = GROUPS.filter((g) => this.groupCounts[g.key]).map((g) => `<button type="button" data-group="${g.key}" class="grp${this.offGroups.has(g.key) ? ' off' : ''}" aria-pressed="${!this.offGroups.has(g.key)}" style="--c:${this.cb ? cbColor(g.color) : g.color}"><i></i>${esc(g.name)} <small>${this.groupCounts[g.key]}</small></button>`).join('');
        el.innerHTML = `<div class="legendgroups" role="group" aria-label="Groups of places">${groups}</div>` + seen.filter((k) => !this.offGroups.has(this.groupKey(k))).map((k) => { const c = CATS[k] || CATS.other; return `<button type="button" data-cat="${k}" class="${this.off.has(k) ? 'off' : ''}" aria-pressed="${!this.off.has(k)}" style="--c:${this.cb ? cbColor(c.color) : c.color}"><i></i>${esc(c.name)}</button>`; }).join('');
    }

    // The place under a point of the canvas (within 13 pixels), or null. The waypoint wins
    // over a place it was set on.
    blipAt(cxp, cyp) {
        const st = this.state;
        if (!st) return null;
        const u = $('bigmap').width / 900;
        let best = null, bd = (13 * u) ** 2;
        for (const b of st.blips) {
            if (!this.visible(b)) continue;
            const [x, y] = this.worldToBig(b.x, b.z);
            let d = (x - cxp) ** 2 + (y - cyp) ** 2;
            if (b.cat === 'waypoint') d *= 0.25;          // on top of a place: a click clears it
            if (d < bd) { bd = d; best = b; }
        }
        return best;
    }
    pick(cxp, cyp) {
        const b = this.blipAt(cxp, cyp);
        const [wx, wz] = this.bigToWorld(cxp, cyp);
        if (this.onPick) this.onPick(b ? b.x : wx, b ? b.z : wz, b);
    }
    info(cxp, cyp) {
        const el = $('mapinfo'), st = this.state;
        if (!st) return;
        const b = this.blipAt(cxp, cyp);
        let t = '';
        if (b) t = b.label || (CATS[b.cat] || CATS.other).name;
        else if (this.plan) { const [wx, wz] = this.bigToWorld(cxp, cyp); const d = this.plan.district(wx, wz); t = DISTRICTS[d] ? DISTRICTS[d].name : ''; }
        if (st.nav && st.nav.target) t = `${t ? t + ' · ' : ''}${st.nav.target.label}: ${this.fmt ? this.fmt(st.nav.distance) : Math.round(st.nav.distance) + ' m'} by road`;
        if (el.textContent !== t) el.textContent = t;
    }

    // ------------------------------------------------------------------ the tooltip
    // One element in the body (fixed, above every screen), placed next to the pointer and
    // kept inside the window: to the left of the pointer near the right edge, above it near
    // the bottom. Written only when its text changes.
    tipEl() {
        if (!this.tip) {
            const d = document.createElement('div');
            d.id = 'maptip'; d.className = 'maptip hidden'; d.setAttribute('role', 'tooltip');
            document.body.appendChild(d);
            this.tip = d; this.tipHtml = '';
        }
        return this.tip;
    }
    // What the tooltip says about a place: its name and what it is, and what a click does.
    tipFor(b) {
        const cat = CATS[b.cat] || CATS.other;
        const name = b.label || cat.name;
        const kind = b.kind || cat.kind || '';
        const st = this.state, nav = st && st.nav;
        let hint = '';
        if (b.cat === 'waypoint') hint = nav && nav.target && !nav.target.objective && nav.distance > 0 ? `${this.fmt ? this.fmt(nav.distance) : Math.round(nav.distance) + ' m'} by road · click to clear` : 'Click to clear';
        else if (st) { const d = Math.hypot(b.x - st.px, b.z - st.pz); hint = `${this.fmt ? this.fmt(d) : Math.round(d) + ' m'} away · click to set a route`; }
        const same = kind && kind.toLowerCase() === name.toLowerCase();
        return `<b>${esc(name)}</b>${kind && !same ? `<span class="k"> — ${esc(kind)}</span>` : ''}${hint ? `<small>${esc(hint)}</small>` : ''}`;
    }
    showTip(html, clientX, clientY) {
        const el = this.tipEl();
        if (html !== this.tipHtml) { el.innerHTML = html; this.tipHtml = html; }
        el.classList.remove('hidden');
        const w = el.offsetWidth, h = el.offsetHeight, W = window.innerWidth, H = window.innerHeight, m = 8, gap = 16;
        let x = clientX + gap, y = clientY + gap;
        if (x + w > W - m) x = clientX - gap - w;
        if (y + h > H - m) y = clientY - gap - h;
        x = Math.max(m, Math.min(W - m - w, x)); y = Math.max(m, Math.min(H - m - h, y));
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
    hideTip() { if (this.tip && !this.tip.classList.contains('hidden')) this.tip.classList.add('hidden'); }
    // The tooltip for a point of the big map's canvas (the mouse or the gamepad's pointer).
    tipAt(cxp, cyp) {
        const cv = $('bigmap');
        const b = this.blipAt(cxp, cyp);
        if (!b || !cv.offsetParent) { this.hideTip(); return null; }
        const r = cv.getBoundingClientRect();
        this.showTip(this.tipFor(b), r.left + cxp * r.width / cv.width, r.top + cyp * r.height / cv.height);
        return b;
    }

    bindBigMap() {
        const cv = $('bigmap');
        const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
        let down = null;
        cv.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            const [x, y] = at(e);
            down = { x, y, cx: this.view.cx, cz: this.view.cz, moved: false };
            try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not essential */ }
            this.cursor = null;
        });
        cv.addEventListener('pointermove', (e) => {
            const [x, y] = at(e);
            if (down) {
                if (Math.hypot(x - down.x, y - down.y) > 6 * (cv.width / 900)) { down.moved = true; cv.classList.add('drag'); }
                if (down.moved) {
                    const s = this.bigScale();
                    this.view.cx = down.cx - (x - down.x) / s; this.view.cz = down.cz - (y - down.y) / s;
                    this.clampView();
                    this.paintBig();
                }
                if (down.moved) this.hideTip();
            } else { this.info(x, y); this.tipAt(x, y); }
        });
        cv.addEventListener('pointerleave', () => { if (!this.cursor) this.hideTip(); });
        cv.addEventListener('blur', () => this.hideTip());
        const up = (e) => {
            if (!down) return;
            const [x, y] = at(e);
            const moved = down.moved;
            down = null; cv.classList.remove('drag');
            if (!moved && e.type === 'pointerup') { this.pick(x, y); this.info(x, y); this.tipAt(x, y); }
        };
        cv.addEventListener('pointerup', up);
        cv.addEventListener('pointercancel', up);
        cv.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = at(e); this.zoomAt(e.deltaY < 0 ? 1.25 : 0.8, x, y); this.tipAt(x, y); }, { passive: false });
        document.querySelector('.mapzoom').addEventListener('click', (e) => {
            const b = e.target.closest('button[data-map]');
            if (!b || !this.state) return;
            if (b.dataset.map === 'in') this.zoomAt(1.4); else if (b.dataset.map === 'out') this.zoomAt(1 / 1.4);
            else { this.view.cx = this.state.px; this.view.cz = this.state.pz; this.clampView(); this.paintBig(); }
        });
        const legendTip = (e) => {
            const g = e.target.closest && e.target.closest('button[data-group]');
            if (g) {
                const G = GROUPS.find((x) => x.key === g.dataset.group) || GROUPS[GROUPS.length - 1], n = (this.groupCounts && this.groupCounts[G.key]) || 0;
                const r = g.getBoundingClientRect(), atButton = e.type === 'focusin' || (e.type === 'click' && e.detail === 0);
                this.showTip(`<b>${esc(G.name)}</b><span class="k"> \u2014 ${esc(G.kind)}</span><small>${n} on the map \u00b7 click to ${this.offGroups.has(G.key) ? 'show' : 'hide'} them all</small>`, atButton ? r.left + r.width / 2 : e.clientX, atButton ? r.bottom : e.clientY);
                return;
            }
            const b = e.target.closest && e.target.closest('button[data-cat]');
            if (!b) { this.hideTip(); return; }
            const k = b.dataset.cat, c = CATS[k] || CATS.other, n = (this.counts && this.counts[k]) || 0;
            const r = b.getBoundingClientRect(), atButton = e.type === 'focusin' || (e.type === 'click' && e.detail === 0);
            const what = c.kind && c.kind.toLowerCase() !== c.name.toLowerCase() ? `<span class="k"> \u2014 ${esc(c.kind)}</span>` : '';
            this.showTip(`<b>${esc(c.name)}</b>${what}<small>${n} on the map \u00b7 click to ${this.off.has(k) ? 'show' : 'hide'}</small>`, atButton ? r.left + r.width / 2 : e.clientX, atButton ? r.bottom : e.clientY);
        };
        $('maplegend').addEventListener('pointermove', legendTip);
        $('maplegend').addEventListener('focusin', legendTip);
        $('maplegend').addEventListener('pointerleave', () => this.hideTip());
        $('maplegend').addEventListener('focusout', () => this.hideTip());
        $('maplegend').addEventListener('click', (e) => {
            const g = e.target.closest('button[data-group]');
            if (g) {
                const k = g.dataset.group;
                if (this.offGroups.has(k)) this.offGroups.delete(k); else this.offGroups.add(k);
                this.filtersChanged();
                this.legend();
                this.paintBig();
                const again = $('maplegend').querySelector(`button[data-group="${k}"]`);
                if (again && e.detail === 0) again.focus();          // (keys and the gamepad keep their place)
                return;
            }
            const b = e.target.closest('button[data-cat]');
            if (!b) return;
            const k = b.dataset.cat;
            if (this.off.has(k)) this.off.delete(k); else this.off.add(k);
            b.classList.toggle('off', this.off.has(k)); b.setAttribute('aria-pressed', String(!this.off.has(k)));
            this.filtersChanged();
            this.paintBig();
            legendTip(e);
        });
    }

    // Keys and the gamepad on the big map (ui.js calls these while the map has the focus).
    // dx, dy: -1 to 1; a pointer appears in the middle and moves; at the edge the map moves.
    movePointer(dx, dy, dt) {
        const cv = $('bigmap');
        if (!this.cursor) this.cursor = { x: cv.width / 2, y: cv.height / 2 };
        const sp = cv.width * 0.55 * dt;
        const c = this.cursor;
        c.x += dx * sp; c.y += dy * sp;
        const m = cv.width * 0.06, s = this.bigScale();
        if (c.x < m) { this.view.cx -= (m - c.x) / s; c.x = m; } else if (c.x > cv.width - m) { this.view.cx += (c.x - cv.width + m) / s; c.x = cv.width - m; }
        if (c.y < m) { this.view.cz -= (m - c.y) / s; c.y = m; } else if (c.y > cv.height - m) { this.view.cz += (c.y - cv.height + m) / s; c.y = cv.height - m; }
        this.clampView();
        this.paintBig();
        this.info(c.x, c.y);
        this.tipAt(c.x, c.y);
    }
    pickAtPointer() {
        const cv = $('bigmap');
        const c = this.cursor || { x: cv.width / 2, y: cv.height / 2 };
        this.pick(c.x, c.y); this.info(c.x, c.y);
        if (this.cursor) this.tipAt(c.x, c.y);
    }
}

// A rectangle with round corners added to the current path (Safari 15 has no roundRect).
export function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r); c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath();
}

function esc(t) { return String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]); }

function hexToRgb(h) {
    const v = parseInt(h.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
