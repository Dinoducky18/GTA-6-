// Body shops: drive in (any car, your own or one you took) for paint, wraps, stripes,
// body kits, lights, neon, ride height, wheel size, interior trim, a horn and custom
// number plates, all shown on the car while you browse, with a price for each change; Buy
// pays for the lot if the money covers it, Reset puts the car back as it came in, and
// "Before / after" flips between the two. A new colour on a car the police are after
// loses two stars (the "hot car" respray). Walk in for the gun bench: the gunsmith's
// finishes (gunfinish.js) for every gun you own.
//
// The shops are placed by rule (commercial zones from the buildings round them, on an
// avenue or a street, away from the other places), never at fixed spots. They are on both
// maps (category "bodyshop") and a click on one sets a route there (game.nav).
//
// What is bought is the car's `look` (game.carConfig.look, saved with the game; old saves
// have none: the factory look). game.spawnCar dresses an owned car with it (dress()).

import * as THREE from 'three';
import { ROAD, ROAD_BY_ID, DISTRICTS } from '../world/plan.js';
import { makeTextTexture } from '../world/textures.js';
import { FINISHES, setFinish, decalTexture } from '../vehicles/carmaterial.js';
import { setLook, lookDims, LIVERIES } from '../vehicles/carlook.js';
import { KIT_SLOTS, KIT_NONE, kitFits, kitPrice, kitKey, hasKit, cachedKit, keepKit, dressKit } from '../vehicles/bodykit.js';
import { bindLattice } from '../vehicles/cage.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { buildWheel } from '../vehicles/wheels.js';
import { gunOf, gunName } from './weapondata.js';
import { CLASSES } from '../data/guns.js';
import { gunMaterial } from './gunmesh.js';
import { gunMatFor, finishPage, finishBuy, finWith, isFactory } from './gunfinish.js';
import { PLATE } from '../data/miami.js';
import { usd } from './prices.js';

const $ = (id) => document.getElementById(id);
const cash = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

const COLOR = '#ff6ad5', COLOR3 = 0xff6ad5;
const KIND = 'body shop: paint, body kits, wraps, gun finishes';
const NAMES = ['Neon Coat Body Shop', 'Sunset Spray and Kit', 'Tidewater Paint and Body', 'Chrome Coast Customs', 'Harbor Wraps', 'Meridian Coachworks', 'Lowtide Kustoms', 'Bayline Paint Works'];
export const PALETTE = [0xc8102e, 0x8b0a1a, 0xff4f2b, 0xff8a1a, 0xffc837, 0xf2e14c, 0x9bd11e, 0x1f7a3a, 0x0d4d2e, 0x14b8a6, 0x00abeb, 0x1e5bd8,
    0x0f2a6b, 0x6a1b9a, 0xb5179e, 0xff4fa3, 0xf4f4f4, 0xd9d4c7, 0x9aa3ad, 0x5a6068, 0x2b2d31, 0x111111, 0x8b5a2b, 0xb08d57];
export const LOOK0 = {
    twoTone: 'none', paint2: 0xf4f4f4, pearl: null, stripes: 'none', stripeCol: 0xf4f4f4, livery: 'none', livA: 0xffc837, livB: 0x111111, livNum: 7,
    kit: { ...KIT_NONE }, grille: 'factory', grilleCol: 0x111111, mirrors: null, headTint: 'clear', tailTint: 'factory', neon: null, ride: 0, wheel: 0,
    trim: null, horn: 'factory', plate: '',
};
// (round 31: 2026 dollars, prices.js) the finishes and every change below: the old figures x 'tuning'
const $map = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, usd('tuning', v)]));
const FIN_PRICE = $map({ gloss: 0, metallic: 300, pearl: 600, matte: 500, satin: 550, chrome: 2500, carbon: 3000, candy: 1400, metalflake: 1800 });      // (round 19: candy and metal-flake finishes)
const RIDE = { '-2': -0.045, '-1': -0.022, 0: 0, 1: 0.03, 2: 0.06 };
const RIDE_NAME = { '-2': 'Slammed (4.5 cm lower)', '-1': 'Lowered (2 cm)', 0: 'Factory', 1: 'Lifted (3 cm)', 2: 'Lifted (6 cm)' };
const RIM_K = { '-1': 0.92, 0: 1, 1: 1.1 };
export const HORNS = { factory: ['Factory', null], deep: ['Deep twin', [262, 330]], high: ['High beep', [560, 700]], bright: ['Bright fifth', [440, 660]], train: ['Low and loud', [196, 247]] };
const TWO_NAMES = { none: 'One colour', roof: 'Roof', bonnet: 'Bonnet', lower: 'Lower body' };
const STRIPE_NAMES = { none: 'None', racing: 'Twin racing stripes', centre: 'Centre stripe', pin: 'Pinstripe', both: 'Racing and pinstripe' };
const GRILLE_NAMES = { factory: 'Factory', colour: 'Painted', mesh: 'Mesh', black: 'Blacked out' };
const HEAD_NAMES = { clear: 'Clear', yellow: 'Yellow', blue: 'Ice blue', smoked: 'Smoked' };
const TAIL_NAMES = { factory: 'Factory', dark: 'Tinted', smoked: 'Smoked' };
// what each change costs (kits and liveries by their own prices)
const PRICE = $map({ paint: 400, pearl: 300, twoTone: 600, paint2: 250, stripes: 450, stripeCol: 120, livA: 150, livB: 150, livNum: 80, grille: 250, grilleCol: 100, mirrors: 180, headTint: 250, tailTint: 250, neon: 900, ride: 500, wheel: 700, trim: 500, horn: 300, plate: 350 });
const LABEL = { paint: 'Paint colour', finish: 'Finish', pearl: 'Pearl shimmer', twoTone: 'Two-tone', paint2: 'Second colour', stripes: 'Stripes', stripeCol: 'Stripe colour', livery: 'Wrap', livA: 'Wrap colour 1', livB: 'Wrap colour 2', livNum: 'Race number', grille: 'Grille', grilleCol: 'Grille colour', mirrors: 'Mirrors', headTint: 'Head lamp tint', tailTint: 'Tail lamp tint', neon: 'Neon underglow', ride: 'Ride height', wheel: 'Wheel size', trim: 'Interior trim', horn: 'Horn', plate: 'Number plate' };
const TABS = [['paint', 'Paint'], ['wrap', 'Wraps and stripes'], ['kit', 'Body kit'], ['extras', 'Lights and extras'], ['inside', 'Interior and plate'], ['guns', 'Gun bench']];
// where the camera looks for each kind of change (yaw from the nose, height)
const FOCUS = { front: [0.65, 1.3], rear: [Math.PI - 0.65, 1.3], side: [Math.PI / 2, 1.1], top: [0.9, 2.6], inside: [1.25, 1.7] };
const FOCUS_OF = { 'kit.front': 'front', grille: 'front', grilleCol: 'front', headTint: 'front', 'kit.bonnet': 'top', 'kit.roof': 'top', twoTone: 'top', stripes: 'top', 'kit.rear': 'rear', 'kit.spoiler': 'rear', 'kit.exhaust': 'rear', tailTint: 'rear', plate: 'rear', 'kit.skirts': 'side', 'kit.flares': 'side', livery: 'side', livNum: 'side', mirrors: 'front', wheel: 'side', ride: 'side', neon: 'side', trim: 'inside' };

export function cleanLook(l) {
    if (!l || typeof l !== 'object') return null;
    const out = { ...LOOK0, kit: { ...KIT_NONE } };
    for (const k of Object.keys(LOOK0)) if (k !== 'kit' && l[k] !== undefined && (typeof l[k] === typeof LOOK0[k] || LOOK0[k] === null || l[k] === null)) out[k] = l[k];
    if (l.kit && typeof l.kit === 'object') for (const s of KIT_SLOTS) if (s.opts.some((o) => o[0] === l.kit[s.key])) out.kit[s.key] = l.kit[s.key];
    out.plate = String(out.plate || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    out.ride = Math.max(-2, Math.min(2, Math.round(Number(out.ride) || 0)));
    out.wheel = Math.max(-1, Math.min(1, Math.round(Number(out.wheel) || 0)));
    out.livNum = Math.max(0, Math.min(99, Math.round(Number(out.livNum) || 0)));
    return out;
}

function hsv(h, s, v) {
    const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return (Math.round(f(5) * 255) << 16) | (Math.round(f(3) * 255) << 8) | Math.round(f(1) * 255);
}
function toHsv(c) {
    const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [Math.round(((h * 60) + 360) % 360), mx ? d / mx : 0, mx];
}

// ------------------------------------------------------------------ custom number plates
// Six plates of the shared decal texture that no generated car uses (the free strip under
// the tyre lettering: row 15, columns 2 to 7) carry the texts bought in a body shop.
const PLATE_SLOT0 = 15 * 8 + 2, PLATE_SLOTS = 6;
const plateSlots = [];      // text per slot
let plateCanvas = null, plateTex = null;
function drawPlate(g, x, y, text) {
    g.fillStyle = '#f4f4ef'; g.fillRect(x, y, 256, 64);
    g.strokeStyle = '#1a1a1a'; g.lineWidth = 3; g.strokeRect(x + 3.5, y + 3.5, 249, 57);
    g.fillStyle = PLATE.text; g.font = 'bold 11px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(PLATE.top, x + 128, y + 12);
    g.font = 'bold 40px Arial, Helvetica, sans-serif';
    g.fillText(text, x + 128, y + 38, 232);
    g.font = 'bold 8px Arial, Helvetica, sans-serif'; g.fillText(PLATE.foot, x + 128, y + 55);
}
export function plateIndex(text, renderer) {
    let i = plateSlots.indexOf(text);
    if (i >= 0) return PLATE_SLOT0 + i;
    i = plateSlots.length < PLATE_SLOTS ? plateSlots.length : (plateSlots.rot = ((plateSlots.rot || 0) + 1) % PLATE_SLOTS);
    plateSlots[i] = text;
    const tex = decalTexture();
    if (!tex) return PLATE_SLOT0 + i;
    const x = (2 + i) * 256, y = 15 * 64;
    // the atlas's own canvas (for any later upload of the whole texture) ...
    drawPlate(tex.image.getContext('2d'), x, y, text);
    // ... and just this plate into the texture on the card, so nothing large is uploaded
    if (!plateCanvas) { plateCanvas = document.createElement('canvas'); plateCanvas.width = 256; plateCanvas.height = 64; plateTex = new THREE.CanvasTexture(plateCanvas); }
    drawPlate(plateCanvas.getContext('2d'), 0, 0, text);
    try { if (renderer && renderer.copyTextureToTexture) renderer.copyTextureToTexture(plateTex, tex, null, new THREE.Vector2(x, tex.image.height - y - 64)); else tex.needsUpdate = true; } catch (e) { tex.needsUpdate = true; }
    return PLATE_SLOT0 + i;
}

// ------------------------------------------------------------------ dressing a car
function setMirrors(car, colour) {
    for (const name of ['mirrorL', 'mirrorR']) {
        const p = car.parts && car.parts[name];
        if (!p) continue;
        const g = p.mesh.geometry, src = p.def.geometry;
        const am = g.attributes.aMat.array, cl = g.attributes.color.array, sam = src.attributes.aMat.array, scl = src.attributes.color.array;
        const c = colour === null || colour === undefined ? null : new THREE.Color(colour);
        const n = Math.min(am.length / 4, sam.length / 4);
        for (let i = 0; i < n; i++) {
            if (sam[i * 4] < 0.5) continue;
            if (c) { am[i * 4] = 0; am[i * 4 + 1] = 0.3; am[i * 4 + 2] = 0.3; cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b; } else { am[i * 4] = sam[i * 4]; am[i * 4 + 1] = sam[i * 4 + 1]; am[i * 4 + 2] = sam[i * 4 + 2]; cl[i * 3] = scl[i * 3]; cl[i * 3 + 1] = scl[i * 3 + 1]; cl[i * 3 + 2] = scl[i * 3 + 2]; }
        }
        g.attributes.aMat.needsUpdate = true; g.attributes.color.needsUpdate = true;
    }
}
function setWheelSize(car, step) {
    const k = RIM_K[step] || 1;
    if ((car.rimK || 1) === k) return;
    car.rimK = k;
    car.wheelMeshes.forEach((wm, i) => { const w = car.model.wheels[i], mesh = wm.spin.children[0]; if (w && mesh) mesh.geometry = buildWheel(w.r, w.w, car.rim, car.rimColor, 0, !!(car.burst && car.burst[i]), k); });
    for (const wm of car.extraWheelMeshes || []) { const mesh = wm.spin.children[0]; if (mesh) mesh.geometry = buildWheel(wm.def.r, wm.def.w, car.rim, car.rimColor, 0, false, k); }
}

// Dress a car with a look (null: the factory's): paint extras and the wrap (uniforms of its
// material), the kit (grown in the car-body worker, then hung on its panels), mirrors, ride
// height, wheel size, neon, horn and plate. env: { renderer, glowMat, night(), shop() }.
let kitsPending = 0;
export function dressLook(car, look, env = {}) {
    if (!car || car.type !== 'car' || !car.material) return;
    const L = cleanLook(look);
    car.look = L;
    car.lookEnv = env;
    if (!car.lookDims) car.lookDims = lookDims(car.model);
    setLook(car.material, L, car.lookDims);
    if (car.plateOrig === undefined) car.plateOrig = car.plate;
    car.plate = L && L.plate ? plateIndex(L.plate, env.renderer) : car.plateOrig;
    const kit = L && L.kit;
    if (hasKit(kit)) {
        const key = car.kind + '|' + kitKey(kit);
        if (car.kitWant !== key) {
            car.kitWant = key;
            const have = cachedKit(car.kind, kit);
            if (have) dressKit(car, have, bindLattice);
            else {
                kitsPending++;
                prebuild.wantKit(car.kind, { ...kit }, Object.keys(car.parts || {}), (geos) => {
                    kitsPending--;
                    keepKit(car.kind, kit, geos);
                    if (car.kitWant === key) dressKit(car, geos, bindLattice);
                });
            }
        }
    } else if (car.kitWant) { car.kitWant = ''; dressKit(car, {}, bindLattice); }
    setMirrors(car, L ? L.mirrors : null);
    if (car.body) car.body.position.y = -car.cg + (L ? RIDE[L.ride] || 0 : 0);
    setWheelSize(car, L ? L.wheel : 0);
    setNeon(car, L ? L.neon : null);
    car.hornTones = L && HORNS[L.horn] ? HORNS[L.horn][1] : null;
    // a repair puts the panels back as they left the factory: the mirrors' and wheels' looks come back with it
    car.afterRepair = () => { setMirrors(car, car.look ? car.look.mirrors : null); car.rimK = 1; setWheelSize(car, car.look ? car.look.wheel : 0); };
    if (!car.lookHooked) {
        car.lookHooked = true;
        const setRims = car.setRims.bind(car);
        car.setRims = (r, c) => { setRims(r, c); car.rimK = 1; setWheelSize(car, car.look ? car.look.wheel : 0); };
    }
}
export function kitsWaiting() { return kitsPending; }

function setNeon(car, colour) {
    if (colour === null || colour === undefined) { if (car.neonMesh) car.neonMesh.visible = false; car.neonOn = false; return; }
    const env = car.lookEnv || {};
    if (!car.neonMesh && env.glowMat) {
        // a soft light on the road under the car: the shot glows' material (no new shader)
        const geo = new THREE.PlaneGeometry(1, 1);
        geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
        const m = new THREE.InstancedMesh(geo, env.glowMat, 1);
        const S = car.spec;
        _m.compose(_v.set(0, -car.cg + 0.03, 0), _q.setFromAxisAngle(_r.set(1, 0, 0), -Math.PI / 2), new THREE.Vector3(S.W * 1.7, S.L * 1.15, 1));
        m.setMatrixAt(0, _m);
        m.frustumCulled = false; m.renderOrder = 3;
        car.group.add(m);
        car.neonMesh = m;
    }
    if (!car.neonMesh) return;
    car.neonOn = true;
    const c = new THREE.Color(colour);
    car.neonMesh.userData.rgb = [c.r, c.g, c.b];
    neonLevel(car, env.night ? env.night() : 1);
}
export function neonLevel(car, night) {
    const m = car.neonMesh;
    if (!m) return;
    const env = car.lookEnv || {};
    const k = car.neonOn ? Math.max(env.shop && env.shop() ? 0.75 : 0, night) * 1.5 : 0;
    m.visible = k > 0.02;
    if (!m.visible) return;
    const a = m.geometry.attributes.aCol, rgb = m.userData.rgb || [1, 0, 1];
    if (a.array[3] !== k || a.array[0] !== rgb[0] || a.array[1] !== rgb[1] || a.array[2] !== rgb[2]) { a.array[0] = rgb[0]; a.array[1] = rgb[1]; a.array[2] = rgb[2]; a.array[3] = k; a.needsUpdate = true; }
}

export class BodyShop {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.perfName = 'bodyshop';
        this.shops = [];
        this.tab = 'paint';
        // (sbs-hd-activities) more tabs from other pieces: { tab, name, page(shop), capture(car, base), cart(base, draft) -> [[key, label, price]],
        // owns(key), get(key, st), put(key, raw, draft), apply(car, st), buy(car, draft, cfg), focus(key) -> 'front' | 'rear' | 'side' | 'top' }
        this.ext = [];
        this.t = 0;
        this.yaw = 0.7; this.yawGoal = null; this.idle = 0; this.drag = null;
        game.ui.mapCategory('bodyshop', { name: 'Body shops', kind: KIND, color: COLOR, icon: 'spray', draw: (c) => {
            // a spray can
            c.beginPath(); c.rect(-0.42, -0.35, 0.84, 1.25); c.fill();
            c.fillRect(-0.18, -0.62, 0.36, 0.27); c.fillRect(-0.05, -0.88, 0.5, 0.18);
            c.beginPath(); c.arc(0.72, -0.8, 0.09, 0, 6.3); c.arc(0.86, -0.55, 0.07, 0, 6.3); c.arc(0.88, -1.0, 0.06, 0, 6.3); c.fill();
        } });
        this.place();
        this.buildScreen();
        // the gun on the bench
        this.gunMesh = new THREE.Mesh(new THREE.BufferGeometry(), gunMaterial());
        this.gunMesh.frustumCulled = false; this.gunMesh.visible = false;
        this.disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), new THREE.MeshBasicMaterial({ color: 0x12357f, transparent: true, opacity: 0.85, toneMapped: false, fog: false }));
        this.disc.visible = false;
        game.scene.add(this.gunMesh); game.scene.add(this.disc);
        game.systems.push(this);
    }

    // ------------------------------------------------------------------ where the shops are
    place() {
        const g = this.game, W = this.world, plan = W.plan, content = W.content;
        // how commercial a kind of district is (the zone classes of world/pbr/zones.js:
        // centre first, then the old town's high streets, then the towns' main streets)
        const KIND_SCORE = { downtown: 2, midtown: 2, beach: 1.8, old: 1.6, blocks: 1.5, town: 1.1, village: 0.8, docks: 0.6, industry: 0.6, foundry: 0.5 };
        const scoreAt = (x, z) => {
            const d = plan.district ? plan.district(x, z) : -1, ds = DISTRICTS[d];
            return ds ? KIND_SCORE[ds.kind] || 0 : 0;
        };
        const others = [...(g.activities ? g.activities.markers : [])];
        for (const list of Object.values(content.spots || {})) if (Array.isArray(list)) for (const s of list) if (s && Number.isFinite(s.x)) others.push(s);
        const cands = [], mcands = [];
        for (const e of plan.edges) {
            if (e.cls !== ROAD.AVENUE.id && e.cls !== ROAD.STREET.id) continue;
            // (the Miami quarter's streets apart: the shops of the map stay where they were, the quarter's two come after them)
            if (e.miami) { if (e.len >= 40) { const A = plan.nodes[e.a], B = plan.nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, sc = scoreAt(mx, mz); if (sc) { const h = Math.sin(mx * 12.9898 + mz * 78.233) * 43758.5453; mcands.push({ e, A, B, score: sc + (h - Math.floor(h)) * 0.8 }); } } continue; }
            if (e.len < 40) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
            const score = scoreAt(mx, mz);
            if (!score) continue;
            const h = Math.sin(mx * 12.9898 + mz * 78.233) * 43758.5453;
            cands.push({ e, A, B, score: score + (h - Math.floor(h)) * 0.8 });
        }
        cands.sort((a, b) => b.score - a.score);
        const want = Math.max(5, Math.min(8, Math.round(cands.length / 400)));
        for (const minGap of [520, 380, 260]) {
            for (const c of cands) {
                if (this.shops.length >= want) break;
                const { e, A, B } = c, cls = ROAD_BY_ID[e.cls];
                const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, off = cls.width / 2 - 1.6;
                const x = (A.x + B.x) / 2 - dz * off, z = (A.z + B.z) / 2 + dx * off;
                if (this.shops.some((s) => Math.hypot(s.x - x, s.z - z) < minGap)) continue;
                if (others.some((o) => Math.hypot(o.x - x, o.z - z) < 70)) continue;
                const y = plan.edgeHeight ? plan.edgeHeight(e, 0.5) : W.groundAt(x, z);
                if (!(y > 0.5)) continue;
                this.shops.push({ x, z, y, yaw: Math.atan2(dx, dz), r: 4.5, edge: e.id, name: NAMES[this.shops.length % NAMES.length] });
            }
            if (this.shops.length >= want) break;
        }
        if (mcands.length) {
            mcands.sort((a, b) => b.score - a.score);
            const n0 = this.shops.length;
            for (const c of mcands) {
                if (this.shops.length >= n0 + 2) break;
                const { e, A, B } = c, cls = ROAD_BY_ID[e.cls];
                const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, off = cls.width / 2 - 1.6;
                const x = (A.x + B.x) / 2 - dz * off, z = (A.z + B.z) / 2 + dx * off;
                if (this.shops.some((s) => Math.hypot(s.x - x, s.z - z) < 1500)) continue;
                if (others.some((o) => Math.hypot(o.x - x, o.z - z) < 70)) continue;
                const y = plan.edgeHeight ? plan.edgeHeight(e, 0.5) : W.groundAt(x, z);
                if (!(y > 0.5)) continue;
                this.shops.push({ x, z, y, yaw: Math.atan2(dx, dz), r: 4.5, edge: e.id, name: NAMES[this.shops.length % NAMES.length] });
            }
        }
        // in the world: a ring and a column of light, and a sign at the kerb
        const act = g.activities;
        const signTex = makeTextTexture('BODY SHOP', { w: 512, h: 128, bg: '#2a0b3d', color: '#ff6ad5', size: 74 });
        const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
        const postMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.6, metalness: 0.5 });
        const ringMat = new THREE.MeshBasicMaterial({ color: COLOR3, toneMapped: false, transparent: true, opacity: 0.9 });
        for (const s of this.shops) {
            s.y = W.groundAt(s.x, s.z) + 0.1;
            if (act && act.ringGeo) {
                s.ring = new THREE.Mesh(act.ringGeo, ringMat); s.ring.scale.setScalar(s.r); s.ring.position.set(s.x, s.y + 0.15, s.z);
                s.beam = new THREE.Mesh(act.beamGeo, act.beamMaterial(COLOR3)); s.beam.scale.set(s.r * 0.55, 1, s.r * 0.55); s.beam.position.set(s.x, s.y, s.z);
                g.scene.add(s.ring); g.scene.add(s.beam);
            }
            const grp = new THREE.Group();
            const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 0.08), [postMat, postMat, postMat, postMat, signMat, signMat]);
            sign.position.y = 3.3;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8), postMat);
            post.position.y = 1.6;
            grp.add(sign); grp.add(post);
            const ox = -Math.cos(s.yaw), oz = Math.sin(s.yaw), ax = Math.sin(s.yaw), az = Math.cos(s.yaw);
            // (round 12: the post on the ground where it stands, not at the shop's height 6 m off)
            { const px = s.x + ox * 3.2 + ax * 5.5, pz = s.z + oz * 3.2 + az * 5.5; grp.position.set(px, W.groundAt(px, pz, s.y + 2) - 0.1, pz); }
            grp.name = 'bodyshop: sign';
            grp.rotation.y = s.yaw;
            g.scene.add(grp);
            if (g.parked) g.parked.clearAround(s.x, s.z, s.r + 3);
        }
    }

    blips(out) {
        for (const s of this.shops) out.push({ x: s.x, z: s.z, color: COLOR, size: 4.5, cat: 'bodyshop', icon: 'spray', label: s.name, kind: KIND });
    }

    // ------------------------------------------------------------------ every frame of play
    update(dt) {
        const g = this.game;
        // neon underglow on owned cars: lit as the evening comes
        const night = g.world.sky ? g.world.sky.dusk : 0;
        for (const car of [g.ownCar, g.vehicle]) if (car && car.neonMesh) this.neonLevel(car, night);
        if (g.state !== 'playing' || (g.activities && g.activities.current)) return;
        const P = g.playerPos();
        for (const s of this.shops) {
            if (Math.hypot(P.x - s.x, P.z - s.z) > s.r + 1 || Math.abs(P.y - s.y) > 6) continue;
            if (g.mode === 'drive' && g.vehicle && g.vehicle.type === 'car') {
                // (round 30) a car is customised only inside: the garage's door (game/workshop.js) opens as it comes near
                if (!s.workshop) { g.ui.hint(`E: ${s.name} (paint, body kits, wraps, gun bench)`); if (g.input.consume('start')) this.open(s, 'car'); }
            } else if (g.mode === 'foot') {
                g.ui.hint(`E: ${s.name} gun bench (bring a car for paint and body kits)`);
                if (g.input.consume('start')) this.open(s, 'guns');
            } else g.ui.hint(`${s.name}: cars only`);
            break;
        }
    }

    // ------------------------------------------------------------------ dressing a car with a look
    dress(car, look) {
        const g = this.game;
        dressLook(car, look, { renderer: g.renderer, glowMat: g.weapons && g.weapons.fx && g.weapons.fx.glows ? g.weapons.fx.glows.material : null, night: () => (g.world.sky ? g.world.sky.dusk : 0), shop: () => g.state === 'bodyshop' });
        if (car === g.vehicle && g.audio && g.audio.vehicle && g.audio.vehicle.reeds && car.hornTones) g.audio.vehicle.reeds.forEach((o, i) => { o.frequency.value = car.hornTones[i]; });
    }
    get pending() { return kitsPending; }
    // state: { paint, finish, look }
    applyState(car, st) {
        setFinish(car.material, st.finish || 'metallic', st.paint);
        this.dress(car, st.look);
        for (const x of this.ext) if (x.apply) { try { x.apply(car, st, this); } catch (e) { console.warn('bodyshop ext', e); } }
    }
    tabs() { const g = TABS.filter((t) => t[0] !== 'guns'); for (const x of this.ext) g.push([x.tab, x.name]); g.push(TABS.find((t) => t[0] === 'guns')); return g; }
    extOf(k) { for (const x of this.ext) if (x.owns && x.owns(k)) return x; return null; }
    neonLevel(car, night) { neonLevel(car, night); }

    // ------------------------------------------------------------------ the screen
    buildScreen() {
        const ui = this.game.ui;
        const el = document.createElement('div');
        el.id = 'bodyshop';
        el.className = 'screen panel hidden';
        el.innerHTML = `<div class="panelbox shopbox bshopbox">
            <div class="shophead"><h2 id="bstitle">Body shop</h2><div id="bsmoney"></div></div>
            <div class="shoptabs" id="bstabs"></div>
            <div id="bsbody" class="shop bshop"></div>
            <div id="bscart" class="bscart"></div>
            <div class="menu row" id="bsfoot"><button data-bs="leave">Leave</button><button data-bs="before">Before / after</button><button data-bs="reset">Reset</button><button data-bs="buy" class="primary">Buy</button></div>
        </div>`;
        const anchor = $('gunshop') || $('garage');
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(el, anchor.nextSibling); else document.body.appendChild(el);
        if (!ui.screens.includes('bodyshop')) ui.screens.push('bodyshop');
        this.el = el; this.body = $('bsbody'); this.tabsEl = $('bstabs');
        el.addEventListener('click', (e) => {
            const f = e.target.closest('[data-bs]');
            if (f) { this.foot(f.dataset.bs); return; }
            const b = e.target.closest('[data-do]');
            if (b && el.contains(b)) this.act(b.dataset, b);
        });
        this.body.addEventListener('mouseover', (e) => this.hover(e.target.closest('[data-do]')));
        this.body.addEventListener('mouseleave', () => this.hover(null));
        // typing a plate is not driving: the keys stay in the box (Enter or Esc leaves it)
        el.addEventListener('keydown', (e) => {
            if (e.target.id !== 'bsplate') return;
            if (e.code === 'Enter' || e.code === 'Escape') { e.target.blur(); e.preventDefault(); }
            e.stopPropagation();
        });
        el.addEventListener('input', (e) => this.onInput(e.target));
        el.addEventListener('change', (e) => this.onInput(e.target, true));
        // drag on the picture turns the car
        el.addEventListener('pointerdown', (e) => { if (e.target.closest('.panelbox')) return; this.drag = { x: e.clientX, yaw: this.yaw }; });
        window.addEventListener('pointermove', (e) => { if (this.drag) { this.yaw = this.drag.yaw - (e.clientX - this.drag.x) * 0.008; this.yawGoal = null; this.idle = 0; } });
        window.addEventListener('pointerup', () => { this.drag = null; });
    }

    get L() { return this.game.loadouts[this.game.who]; }

    open(shop, mode) {
        const g = this.game;
        if (g.state !== 'playing') return;
        this.shop = shop; this.mode = mode;
        g.state = 'bodyshop';
        g.input.releaseLock(); g.input.clearButtons();
        g.ui.showHud(false);
        $('bstitle').textContent = shop.name;
        this.sel = this.L.current || this.L.all()[1];
        this.showBefore = false;
        if (mode === 'car') {
            const car = this.car = g.vehicle;
            car.vel.set(0, 0, 0); car.angVel.set(0, 0, 0);
            // (round 30: opened from inside the drive-in garage, the car stays on its bay)
            if (shop.inBay) car.place(shop.x, shop.y, shop.z, shop.yaw);
            else car.place(shop.x, g.world.groundAt(shop.x, shop.z), shop.z, shop.yaw);
            const cfg = g.ownCar === car ? g.carConfig : null;
            const paint = car.material.userData.uPaint.value.getHex();
            this.base = { paint, finish: car.material.userData.finish || 'metallic', look: cleanLook(car.look) || cleanLook(LOOK0) };
            if (cfg && cfg.look) this.base.look = cleanLook(cfg.look);
            for (const x of this.ext) if (x.capture) x.capture(car, this.base, cfg);
            this.draft = JSON.parse(JSON.stringify(this.base));
            this.hsv = toHsv(this.draft.paint);
            this.tab = this.tab === 'guns' ? 'paint' : this.tab;
            this.yaw = 0.7; this.yawGoal = null;
        } else { this.car = null; this.tab = 'guns'; }
        this.programs0 = g.renderer.info.programs ? g.renderer.info.programs.length : 0;
        for (const s of this.shops) { if (s.ring) s.ring.visible = false; if (s.beam) s.beam.visible = false; }
        g.ui.show('bodyshop');
        this.render();
        this.tick(0);
    }

    close() {
        const g = this.game;
        if (g.state !== 'bodyshop') return;
        if (this.car && this.cart().length) { this.applyState(this.car, this.base); g.ui.message('Nothing bought: the car is as it came in', 2.5); }
        else if (this.car) this.applyState(this.car, this.base);
        g.state = 'playing';
        for (const s of this.shops) { if (s.ring) s.ring.visible = true; if (s.beam) s.beam.visible = true; }
        this.gunMesh.visible = false; this.disc.visible = false;
        g.headLights[1].intensity = 0;
        g.ui.hideAll(); g.ui.showHud(true);
        g.canvas.focus(); g.input.clearButtons();
        g.weapons.refresh();
        g.autosaveSoon('shop');
        const car = this.car;
        this.car = null;
        if (this.shop && this.shop.workshop) { const w = this.shop.workshop; this.shop = null; if (car) car.applyTune(); w.resume(); }      // (back into the garage's hall)
    }
    // Esc: out of the plate box first, then out of the shop
    back() { if (document.activeElement && document.activeElement.id === 'bsplate') { document.activeElement.blur(); return; } this.close(); }

    // what has changed against the car as it came in: [key, label, price]
    cart() {
        if (!this.car) return [];
        const b = this.base, d = this.draft, out = [];
        if (d.paint !== b.paint) out.push(['paint', LABEL.paint, PRICE.paint]);
        if (d.finish !== b.finish) out.push(['finish', `${LABEL.finish}: ${d.finish}`, FIN_PRICE[d.finish] || 0]);
        for (const k of Object.keys(LOOK0)) {
            if (k === 'kit') continue;
            if (JSON.stringify(d.look[k]) === JSON.stringify(b.look[k])) continue;
            // colours that do not show are not charged for
            if ((k === 'paint2' && d.look.twoTone === 'none') || (k === 'stripeCol' && d.look.stripes === 'none') || ((k === 'livA' || k === 'livB') && d.look.livery === 'none') || (k === 'livNum' && d.look.livery !== 'number') || (k === 'grilleCol' && (d.look.grille === 'factory' || d.look.grille === 'black')) || (k === 'pearl' && d.finish !== 'pearl')) continue;
            const price = k === 'livery' ? (d.look.livery === 'none' ? 0 : LIVERIES.find((x) => x.id === d.look.livery).price) : (d.look[k] === null || d.look[k] === 'none' || d.look[k] === 'factory' || d.look[k] === '' || d.look[k] === 0) && k !== 'paint2' ? 0 : PRICE[k];
            out.push([k, LABEL[k], price]);
        }
        for (const s of KIT_SLOTS) if (d.look.kit[s.key] !== b.look.kit[s.key]) out.push(['kit.' + s.key, `${s.name}: ${s.opts.find((o) => o[0] === d.look.kit[s.key])[1]}`, kitPrice(s.key, d.look.kit[s.key])]);
        for (const x of this.ext) if (x.cart) for (const it of x.cart(b, d, this)) out.push(it);
        return out;
    }
    total() { return this.cart().reduce((a, c) => a + c[2], 0); }

    render(keepFocus) {
        const g = this.game, car = this.car;
        const tabs = car ? this.tabs() : TABS.filter((t) => t[0] === 'guns');
        const ext = car ? this.ext.find((x) => x.tab === this.tab) : null;
        this.tabsEl.innerHTML = tabs.map(([id, n]) => `<button data-do="tab" data-v="${id}" class="${this.tab === id ? 'on' : ''}">${n}</button>`).join('');
        let h = '';
        if (this.tab === 'guns') h = this.pageGuns();
        else if (this.tab === 'paint') h = this.pagePaint();
        else if (this.tab === 'wrap') h = this.pageWrap();
        else if (this.tab === 'kit') h = this.pageKit();
        else if (this.tab === 'extras') h = this.pageExtras();
        else if (ext) h = ext.page(this);
        else h = this.pageInside();
        const top = this.body.scrollTop;
        this.body.innerHTML = h;
        this.body.scrollTop = top;
        this.renderCart();
        $('bsfoot').classList.toggle('hidden', false);
        for (const b of this.el.querySelectorAll('[data-bs="before"], [data-bs="reset"], [data-bs="buy"]')) b.classList.toggle('hidden', !car);
        if (keepFocus) {
            const sel = `[data-do="${keepFocus.do}"]${keepFocus.k ? `[data-k="${keepFocus.k}"]` : ''}[data-v="${CSS.escape(keepFocus.v || '')}"]`;
            const el = this.el.querySelector(sel);
            if (el) { try { el.focus({ preventScroll: true }); } catch (e) { /* no matter */ } }
        }
        void g;
    }
    renderCart() {
        const g = this.game;
        $('bsmoney').innerHTML = `Money: <b>${cash(g.money)}</b>`;
        const c = $('bscart');
        if (!this.car) { c.innerHTML = '<span class="note">The gun bench: finishes are bought one at a time.</span>'; return; }
        const items = this.cart(), total = this.total();
        const hot = g.police && g.police.wanted > 0;
        c.innerHTML = items.length
            ? `<span class="chip">${items.length} change${items.length > 1 ? 's' : ''} <b>${cash(total)}</b></span> <span class="note">${items.map((x) => esc(x[1])).slice(0, 6).join(', ')}${items.length > 6 ? ' ...' : ''}</span>${total > g.money ? ' <span class="note bad">more than you have</span>' : ''}${hot && items.some((x) => x[0] === 'paint') ? ' <span class="note good">new colour: two stars off</span>' : ''}${this.showBefore ? ' <span class="chip">showing: before</span>' : ''}`
            : `<span class="note">Choose to see it on the car; nothing is paid until you buy.</span>`;
        const buy = this.el.querySelector('[data-bs="buy"]');
        if (buy) { buy.textContent = items.length ? `Buy ${cash(total)}` : 'Buy'; buy.classList.toggle('cant', total > g.money || !items.length); }
    }

    // a choice button: data-do="set" data-k="<key>" data-v="<value>"; its price is what it costs over the car as it came in
    opt(k, v, label, price, extra = '') {
        const cur = this.get(k), on = String(cur) === String(v);
        const was = String(this.get(k, this.base)) === String(v);
        const p = was ? 0 : price;
        const cant = p > this.game.money && !on;
        return `<button data-do="set" data-k="${k}" data-v="${esc(v)}" class="${on ? 'on' : ''} ${cant ? 'cant' : ''}" ${extra}>${label}${p ? ` <small>${cash(p)}</small>` : ''}</button>`;
    }
    swatches(k, allowNone = null) {
        const cur = this.get(k);
        let h = '<div class="opts swatches">';
        if (allowNone) h += `<button data-do="set" data-k="${k}" data-v="null" class="${cur === null ? 'on' : ''}">${allowNone}</button>`;
        for (const c of PALETTE) h += `<button data-do="set" data-k="${k}" data-v="${c}" class="swatch ${cur === c ? 'on' : ''}" style="background:${hex(c)}" title="${hex(c)}" aria-label="colour ${hex(c)}"></button>`;
        return h + '</div>';
    }
    group(title, inner, note = '') { return `<div class="group"><h3>${title}${note ? ` <small>${note}</small>` : ''}</h3>${inner}</div>`; }
    get(k, st = this.draft) {
        const x = this.extOf(k);
        if (x) return x.get(k, st);
        if (k === 'paint' || k === 'finish') return st[k];
        if (k.startsWith('kit.')) return st.look.kit[k.slice(4)];
        return st.look[k];
    }
    put(k, raw) {
        const x = this.extOf(k);
        if (x) { x.put(k, raw, this.draft); return; }
        let v = raw;
        if (raw === 'null') v = null;
        else if (['paint', 'paint2', 'pearl', 'stripeCol', 'livA', 'livB', 'grilleCol', 'mirrors', 'neon', 'trim', 'ride', 'wheel', 'livNum'].includes(k)) v = Number(raw);
        if (k === 'paint' || k === 'finish') this.draft[k] = v;
        else if (k.startsWith('kit.')) this.draft.look.kit[k.slice(4)] = v;
        else this.draft.look[k] = v;
        if (k === 'paint') this.hsv = toHsv(v);
    }

    pagePaint() {
        const d = this.draft, g = this.game;
        let h = '';
        if (g.police && g.police.wanted > 0) h += `<div class="group hot"><h3>Hot car</h3><p>The police are after this car. A new colour, bought here, loses two of the stars.</p><div class="opts"><button data-do="respray" data-v="1">Quick respray in a new colour <small>${cash(PRICE.paint)}</small></button></div></div>`;
        const [hh, ss, vv] = this.hsv;
        h += this.group('Colour', `${this.swatches('paint')}<div class="form hsb">
            <label for="bsh">Hue</label><input id="bsh" data-hsv="0" type="range" min="0" max="359" step="1" value="${hh}"><span class="val">${hh}</span>
            <label for="bss">Saturation</label><input id="bss" data-hsv="1" type="range" min="0" max="100" step="1" value="${Math.round(ss * 100)}"><span class="val">${Math.round(ss * 100)}</span>
            <label for="bsv">Brightness</label><input id="bsv" data-hsv="2" type="range" min="4" max="100" step="1" value="${Math.round(vv * 100)}"><span class="val">${Math.round(vv * 100)}</span>
            </div><div class="note">Now: <i class="fdot" style="--c:${hex(d.paint)}"></i>${hex(d.paint)}</div>`, d.paint !== this.base.paint ? cash(PRICE.paint) : '');
        h += this.group('Finish', `<div class="opts">${Object.keys(FINISHES).map((f) => this.opt('finish', f, f[0].toUpperCase() + f.slice(1), FIN_PRICE[f] || 0)).join('')}</div>`);
        if (d.finish === 'pearl') h += this.group('Pearl shimmer', this.swatches('pearl', 'Natural'), 'the colour it turns to at an angle');
        h += this.group('Two-tone', `<div class="opts">${Object.entries(TWO_NAMES).map(([k, n]) => this.opt('twoTone', k, n, PRICE.twoTone)).join('')}</div>${d.look.twoTone !== 'none' ? this.swatches('paint2') : ''}`);
        return h;
    }
    pageWrap() {
        const d = this.draft.look;
        let h = this.group('Wraps', `<div class="opts">${this.opt('livery', 'none', 'None', 0)}${LIVERIES.map((l) => this.opt('livery', l.id, l.name, l.price)).join('')}</div>`, 'original patterns, printed in two colours');
        if (d.livery !== 'none') {
            h += this.group('Wrap colour 1', this.swatches('livA'));
            h += this.group('Wrap colour 2', this.swatches('livB'));
            if (d.livery === 'number') h += this.group('Race number', `<div class="opts">${[1, 3, 7, 8, 11, 21, 33, 44, 55, 69, 77, 99].map((n) => this.opt('livNum', n, String(n), PRICE.livNum)).join('')}</div>`);
        }
        h += this.group('Stripes', `<div class="opts">${Object.entries(STRIPE_NAMES).map(([k, n]) => this.opt('stripes', k, n, PRICE.stripes)).join('')}</div>${d.stripes !== 'none' ? this.swatches('stripeCol') : ''}`);
        return h;
    }
    pageKit() {
        const car = this.car;
        let h = this.pending > 0 ? '<p class="note">Fitting the parts...</p>' : '';
        for (const s of KIT_SLOTS) {
            const opts = s.opts.filter((o) => kitFits(car.kind, s.key, o[0]));
            if (opts.length < 2) continue;
            h += this.group(s.name, `<div class="opts">${opts.map((o) => this.opt('kit.' + s.key, o[0], o[1], o[2])).join('')}</div>`);
        }
        h += this.group('Ride height', `<div class="opts">${[-2, -1, 0, 1, 2].map((v) => this.opt('ride', v, RIDE_NAME[v], PRICE.ride)).join('')}</div>`, 'the look only');
        h += this.group('Wheel size', `<div class="opts">${[-1, 0, 1].map((v) => this.opt('wheel', v, v < 0 ? 'One size down' : v > 0 ? 'One size up' : 'Factory', PRICE.wheel)).join('')}</div>`, 'the rim, the tyre fills the rest');
        return h;
    }
    pageExtras() {
        const d = this.draft.look;
        let h = this.group('Grille', `<div class="opts">${Object.entries(GRILLE_NAMES).map(([k, n]) => this.opt('grille', k, n, PRICE.grille)).join('')}</div>${d.grille === 'colour' || d.grille === 'mesh' ? this.swatches('grilleCol') : ''}`);
        h += this.group('Mirrors', this.swatches('mirrors', 'Body colour'));
        h += this.group('Head lamps', `<div class="opts">${Object.entries(HEAD_NAMES).map(([k, n]) => this.opt('headTint', k, n, PRICE.headTint)).join('')}</div>`);
        h += this.group('Tail lamps', `<div class="opts">${Object.entries(TAIL_NAMES).map(([k, n]) => this.opt('tailTint', k, n, PRICE.tailTint)).join('')}</div>`);
        h += this.group('Neon underglow', this.swatches('neon', 'Off'), 'lights up at night');
        return h;
    }
    pageInside() {
        const d = this.draft.look;
        let h = this.group('Interior trim', this.swatches('trim', 'Factory'), 'seats and door cards');
        h += this.group('Horn', `<div class="opts">${Object.entries(HORNS).map(([k, [n]]) => this.opt('horn', k, n, PRICE.horn)).join('')}<button data-do="listen" data-v="1">Listen</button></div>`);
        h += this.group('Number plate', `<div class="form hsb"><label for="bsplate">Text</label><input id="bsplate" type="text" maxlength="8" spellcheck="false" autocomplete="off" value="${esc(d.plate)}" placeholder="factory"><span class="val">${d.plate !== this.base.look.plate ? cash(PRICE.plate) : ''}</span></div>
            <div class="opts"><button data-do="set" data-k="plate" data-v="">Factory plate</button><button data-do="randplate" data-v="1">Suggest one</button></div>`, 'up to 8 letters and digits');
        return h;
    }
    pageGuns() {
        const L = this.L;
        const owned = L.all().filter((x) => x && !gunOf(x).melee);      // (guns: not what is swung or poured)
        if (!owned.includes(this.sel)) this.sel = owned.includes(L.current) ? L.current : owned[0];
        const gun = gunOf(this.sel), it = L.inv[this.sel];
        // the classes, then the guns owned in the one chosen
        const cls = gun ? gun.cls : null;
        let h = '<div class="classes">';
        for (const c of CLASSES) { const own = L.owned(c.id).filter((x) => !gunOf(x).melee); if (own.length) h += `<button data-do="gsel" data-v="${own.includes(L.pick[c.id]) ? L.pick[c.id] : own[0]}" class="${cls === c.id ? 'on' : ''}">${c.name}</button>`; }
        h += '</div><div class="classes">';
        for (const id of owned) if (gunOf(id).cls === cls) h += `<button data-do="gsel" data-v="${id}" class="${this.sel === id ? 'on' : ''}">${gunName(gunOf(id))}</button>`;
        h += '</div>';
        if (!gun || !it) return h + '<p>You have no gun to work on.</p>';
        return h + `<div class="detail"><h3>${gunName(gun)} <small>point at a finish to see it on the gun</small></h3></div>` + finishPage(it, (what, v, label, price, on, extra) => `<button data-do="${what}" data-v="${esc(v)}" ${extra} class="${on ? 'on' : ''} ${price > this.game.money && !on ? 'cant' : ''}">${label}${price ? ` <small>${cash(price)}</small>` : ''}</button>`, it.att.laser === 'laser');
    }

    // ------------------------------------------------------------------ choosing
    show() { if (this.car) this.applyState(this.car, this.showBefore ? this.base : this.draft); }
    act(d, el) {
        const g = this.game;
        if (g.audio && g.audio.click) g.audio.click();
        if (d.do === 'tab') { this.tab = d.v; this.hoverKey = null; this.render({ do: 'tab', v: d.v }); return; }
        if (d.do === 'gsel') { this.sel = d.v; this.render({ do: 'gsel', v: d.v }); return; }
        if (d.do === 'fin') {
            if (finishBuy(this.L, this.sel, { k: d.k, v: d.v }, (p) => this.pay(p))) { if (this.sel === this.L.current) g.weapons.refresh(); g.autosaveSoon('bought'); }
            this.hoverKey = null; this.render({ do: 'fin', k: d.k, v: d.v }); this.showGunFor();
            return;
        }
        if (!this.car) return;
        if (d.do === 'set') {
            this.put(d.k, d.v);
            this.showBefore = false;
            this.focusOn(d.k);
            this.hoverKey = null;
            this.show();
            this.render({ do: 'set', k: d.k, v: d.v });
        } else if (d.do === 'respray') {
            let c = this.base.paint;
            while (c === this.base.paint) c = PALETTE[Math.floor(Math.random() * PALETTE.length)];
            this.put('paint', String(c));
            this.show();
            this.buy();
        } else if (d.do === 'listen') {
            const tones = HORNS[this.draft.look.horn][1] || [420, 516];
            const A = g.audio;
            if (A && A.ok && A.shots) { const t = A.now(); A.shots.horn(t, 0.05, 0.5, 0, tones[0], 9000); }
        } else if (d.do === 'randplate') {
            const L = 'ABCDEFGHJKLMNPRSTUVWXYZ', D = '0123456789';
            let t = '';
            for (let i = 0; i < 3; i++) t += L[Math.floor(Math.random() * L.length)];
            for (let i = 0; i < 3; i++) t += D[Math.floor(Math.random() * D.length)];
            this.put('plate', t); this.focusOn('plate'); this.show(); this.render();
        }
        void el;
    }
    onInput(t, done) {
        if (t.dataset && t.dataset.hsv !== undefined) {
            const i = Number(t.dataset.hsv);
            this.hsv[i] = i === 0 ? Number(t.value) : Number(t.value) / 100;
            const v = t.nextElementSibling; if (v) v.textContent = t.value;
            this.draft.paint = hsv(this.hsv[0], this.hsv[1], this.hsv[2]);
            this.showBefore = false;
            this.show();
            this.renderCart();
            if (done) this.render();
        } else if (t.id === 'bsplate') {
            const clean = t.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
            if (t.value !== clean) t.value = clean;
            this.draft.look.plate = clean;
            this.focusOn('plate');
            this.show();
            this.renderCart();
        }
    }
    hover(b) {
        const key = b ? `${b.dataset.do}|${b.dataset.k}|${b.dataset.v}` : '';
        if (key === this.hoverKey) return;
        this.hoverKey = key;
        if (this.tab === 'guns') { this.showGunFor(b && b.dataset.do === 'fin' ? { k: b.dataset.k, v: b.dataset.v } : null); return; }
        if (!this.car || this.showBefore) return;
        if (b && b.dataset.do === 'set') {
            const keep = JSON.stringify(this.draft);
            this.put(b.dataset.k, b.dataset.v);
            const tryOn = this.draft;
            this.draft = JSON.parse(keep);
            this.hsv = toHsv(this.draft.paint);
            this.applyState(this.car, tryOn);
            this.focusOn(b.dataset.k);
        } else this.show();
    }
    focusOn(k) {
        const x = this.extOf(k);
        const f = FOCUS[(x && x.focus ? x.focus(k) : null) || FOCUS_OF[k]];
        if (f) { this.yawGoal = f[0]; this.camH = f[1]; this.idle = 0; }
    }
    foot(what) {
        const g = this.game;
        if (g.audio && g.audio.click) g.audio.click();
        if (what === 'leave') this.close();
        else if (what === 'before') { this.showBefore = !this.showBefore; this.show(); this.renderCart(); }
        else if (what === 'reset') { this.draft = JSON.parse(JSON.stringify(this.base)); this.hsv = toHsv(this.draft.paint); this.showBefore = false; this.show(); this.render(); }
        else if (what === 'buy') this.buy();
    }
    pay(price) {
        const g = this.game;
        if (price > g.money) {
            g.ui.message(`Not enough money: that costs ${cash(price)}`, 2.5);
            if (g.audio && g.audio.beep) g.audio.beep(3);
            return false;
        }
        g.money -= price;
        if (g.audio && price > 0 && g.audio.cash) g.audio.cash();
        return true;
    }
    buy() {
        const g = this.game, car = this.car;
        const items = this.cart();
        if (!car || !items.length) return false;
        if (!this.pay(this.total())) { this.renderCart(); return false; }
        // whatever is bought makes the car your own (a stolen one too)
        if (g.ownCar !== car) {
            if (g.ownCar) g.ownCar.owned = false;
            g.ownCar = car; car.owned = true; car.npc = false;
            g.carConfig = { kind: car.kind, paint: this.draft.paint, finish: this.draft.finish, rim: car.rim, rimColor: car.rimColor, tint: car.material.userData.uTint.value, tune: { ...car.tune } };
        }
        g.carConfig.paint = this.draft.paint;
        g.carConfig.finish = this.draft.finish;
        g.carConfig.look = JSON.parse(JSON.stringify(this.draft.look));
        for (const x of this.ext) if (x.buy) x.buy(car, this.draft, g.carConfig, this);
        const hot = g.police && g.police.wanted > 0 && items.some((x) => x[0] === 'paint');
        if (hot) {
            const P = g.police;
            P.wanted = Math.max(0, P.wanted - 2);
            P.seenTimer = 0; P.chaseTime = 0;
            if (P.wanted === 0) { P.units.length = 0; P.gunCrime = false; }
            if (g.ui.setStars) g.ui.setStars(P.wanted);
            g.ui.toast(P.wanted ? `New colour: the police are looking for a different car (${P.wanted} star${P.wanted > 1 ? 's' : ''} left)` : 'New colour: the police have lost you', { kind: 'wanted', icon: 'star', secs: 4 });
        }
        this.base = JSON.parse(JSON.stringify(this.draft));
        this.showBefore = false;
        this.show();
        g.ui.toast(`Bought: ${items.map((x) => x[1]).slice(0, 3).join(', ')}${items.length > 3 ? ' ...' : ''}`, { kind: 'money', icon: 'cash', secs: 3 });
        g.autosaveSoon('bought');
        this.render();
        return true;
    }

    // ------------------------------------------------------------------ the gun on the bench
    showGunFor(tryFin) {
        const it = this.L.inv[this.sel], gun = gunOf(this.sel);
        if (!it || !gun) { this.gunMesh.visible = false; return; }
        let att = it.att;
        if (tryFin) { const f = finWith(it, tryFin); att = { ...it.att }; if (isFactory(f)) delete att.fin; else att.fin = f; }
        const s = this.game.weapons.specOf(gun, att);
        this.gunMesh.geometry = s.geo;
        this.gunMesh.material = gunMatFor(s.spec, gunMaterial());
        s.geo.computeBoundingBox();
        this.gunBox = s.geo.boundingBox;
    }

    // ------------------------------------------------------------------ the shop is open
    // (called by the game every frame while the shop is open)
    tick(dt) {
        const g = this.game, cam = g.camera;
        this.t += dt;
        if (!g.renderer.info) return;
        if (this.pending > 0) prebuild.tick(6, true);
        if (this.pendingWas > 0 && !this.pending && this.tab === 'kit') this.render();
        this.pendingWas = this.pending;
        const box = this.el.querySelector('.panelbox');
        const winW = window.innerWidth || 1280, pw = box ? box.getBoundingClientRect().width : winW * 0.55;
        const free = Math.max(0.3, Math.min(1, 1 - pw / winW - 0.02));
        if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
        const tanV = Math.tan(cam.fov * Math.PI / 360), aspect = cam.aspect || 16 / 9;
        const car = this.car;
        if (car) {
            car.syncVisual(1, 0);
            // turn slowly when left alone; towards what is being changed when something is chosen
            this.idle += dt;
            if (this.yawGoal !== null) {
                let d = this.yawGoal - this.yaw;
                d = Math.atan2(Math.sin(d), Math.cos(d));
                this.yaw += d * Math.min(1, dt * 3);
                if (Math.abs(d) < 0.01 || this.idle > 6) this.yawGoal = null;
            } else if (!this.drag && this.idle > 1.5) this.yaw += dt * 0.25;
            const c = car.group.position, S = car.spec;
            const dist = Math.max(5, (S.L * 0.68) / (free * tanV * aspect) + S.W * 0.4);
            const ch = this.camH ?? 1.3;
            const fw = car.forward(_f), cy = Math.atan2(fw.x, fw.z) + this.yaw;
            cam.up.set(0, 1, 0);
            cam.position.set(c.x + Math.sin(cy) * dist, c.y + ch, c.z + Math.cos(cy) * dist);
            cam.lookAt(c.x, c.y + 0.1, c.z);
            // the car stands in the part of the picture the panel leaves free
            cam.updateMatrixWorld();
            _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
            const shift = (1 - free) * tanV * aspect * dist;
            cam.position.addScaledVector(_r, shift);
            cam.updateMatrixWorld();
            const L1 = g.headLights[1];
            L1.position.copy(cam.position); L1.position.y += 1.5;
            L1.target.position.copy(c); L1.target.updateMatrixWorld();
            L1.intensity = 25 + 40 * (g.world.sky ? g.world.sky.dusk : 0); L1.angle = 0.7; L1.distance = 30;
        }
        // the gun on the bench, in front of the picture
        const showGun = this.tab === 'guns';
        this.gunMesh.visible = showGun; this.disc.visible = showGun;
        if (showGun) {
            if (!this.gunBox || this.gunFor !== this.sel) { this.gunFor = this.sel; this.showGunFor(); }
            cam.updateMatrixWorld();
            cam.getWorldDirection(_f);
            _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
            const d = 1.7, half = tanV * d * aspect;
            const cx = -half * (1 - free);
            const b = this.gunBox;
            const len = b ? b.max.z - b.min.z : 0.5, hgt = b ? b.max.y - b.min.y : 0.2;
            const k = Math.min(1.9, (half * 2 * free * 0.8) / len, 0.5 / hgt);
            this.gunMesh.scale.setScalar(k);
            const yaw = Math.atan2(_r.x, _r.z) + Math.sin(this.t * 0.7) * 0.45;
            this.gunMesh.rotation.set(0, yaw, 0);
            const mz = b ? (b.max.z + b.min.z) / 2 : 0, my = b ? (b.max.y + b.min.y) / 2 : 0;
            this.gunMesh.position.copy(cam.position).addScaledVector(_f, d).addScaledVector(_r, cx);
            this.gunMesh.position.x -= Math.sin(yaw) * mz * k; this.gunMesh.position.z -= Math.cos(yaw) * mz * k; this.gunMesh.position.y -= my * k;
            this.disc.position.copy(cam.position).addScaledVector(_f, d + 0.5).addScaledVector(_r, cx * 1.28);
            this.disc.quaternion.copy(cam.quaternion);
            this.disc.scale.setScalar(Math.min(1.5, half * free * 1.2 / 0.62));
            if (!car) {
                const L1 = g.headLights[1];
                L1.position.copy(cam.position).addScaledVector(_r, cx - 0.4); L1.position.y += 0.5;
                L1.target.position.copy(this.gunMesh.position); L1.target.updateMatrixWorld();
                L1.intensity = 30 + 20 * (g.world.sky ? g.world.sky.dusk : 0); L1.angle = 0.6; L1.distance = 12;
            }
        }
        if (this.money !== g.money) { this.money = g.money; this.renderCart(); }
    }
}

void ROAD_BY_ID;
// (for the studio's pictures: web/test/bodylook.mjs)
if (typeof window !== 'undefined') window.__NH_LOOK = { dressLook, setFinish, LOOK0, PALETTE, KIT_SLOTS, kitFits, LIVERIES, kitsWaiting, neonLevel };
