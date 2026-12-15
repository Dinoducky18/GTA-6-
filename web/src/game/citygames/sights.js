// A city's collectables (round 22): "sights". Miami has its postcards; each new city has a set of its own,
// about forty picture cards standing at places worth seeing, found by rule on whatever map the city has:
//   landmark   one at each landmark of the city (data/cities/<id>.js `landmarks`), at the kerb beside it
//   roof       the roofs of the tallest buildings of the map, one a district (up by the stairs or by helicopter)
//   bridge     the middle of each of the longest bridges, on the deck
//   view       the highest streets of the city (where it has hills)
//   pier       the water's edge at the boat moorings
//   flight     the flight points
//   district   the heart of a district, for what it is known for
// taken in that order until the set is full (SET cards). Walk (or land) on a card to collect it: $150 each, and
// $10,000 for the full set. The phone's City Guide has the album: each card with a picture (the view when it
// was collected, kept small in a key of its own beside the saved games; a drawing until then, and whenever
// that picture cannot be stored) and a line about the place. The map screen counts them; the ones nearby are
// on the maps. Which cards are collected is saved with the city's game (game.progress.sights).
// Every frame: the cards within 60 m turn and are checked (a short list, remade four times a second);
// nothing is allocated.

import * as THREE from 'three';
import { CITY } from '../../core/city.js';
import { CITY_DEF, CITY_NAME } from '../../data/cities/index.js';
import { DISTRICTS, ROAD_BY_ID } from '../../world/plan.js';
import { SIGHT_LINES } from './sightlines.js';
import { circleVs } from '../../world/collision.js';
import { row, line, head, el } from '../phone/kit.js';
import { usd } from '../prices.js';

export const SET = 40, EACH = usd('reward', 150), FULL = usd('reward', 10000);      // (round 31: 2026 dollars, prices.js)
const PIC_KEY = `sbs.album.v1.${CITY}`;
const KIND_NAME = { landmark: 'Landmark', roof: 'Rooftop', bridge: 'Bridge', view: 'Viewpoint', pier: 'Waterfront', flight: 'Flight point', district: 'District' };
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const HIT = { nx: 0, nz: 0, depth: 0 };

// ---- the card's face and the album's drawings (canvas, brand colours)
function cardTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 170;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 170);
    g.addColorStop(0, '#051A53'); g.addColorStop(0.62, '#00ABEB'); g.addColorStop(0.63, '#FFC837'); g.addColorStop(1, '#e0a010');
    x.fillStyle = g; x.fillRect(0, 0, 256, 170);
    x.fillStyle = '#ffffff'; x.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 14 : 32; x[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * r, 62 + Math.sin(a) * r); }
    x.closePath(); x.fill();
    x.lineWidth = 8; x.strokeStyle = '#ffffff'; x.strokeRect(4, 4, 248, 162);
    x.font = '900 24px sans-serif'; x.fillStyle = '#051A53'; x.textAlign = 'center';
    x.fillText(CITY_NAME.toUpperCase(), 128, 148);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
const drawn = new Map();
// a small drawing for a kind of sight (the album, until the card's own picture is there)
export function drawing(kind, seed = 1) {
    const key = `${kind}:${seed % 5}`;
    if (drawn.has(key)) return drawn.get(key);
    const c = document.createElement('canvas'); c.width = 200; c.height = 112;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 112);
    g.addColorStop(0, '#051A53'); g.addColorStop(0.7, '#00ABEB'); g.addColorStop(1, '#FFC837');
    x.fillStyle = g; x.fillRect(0, 0, 200, 112);
    x.fillStyle = '#041238';
    const r = (i) => ((seed * 9301 + i * 49297) % 233280) / 233280;
    if (kind === 'bridge') { x.fillRect(0, 78, 200, 5); x.fillRect(52, 30, 8, 82); x.fillRect(140, 30, 8, 82); x.strokeStyle = '#041238'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 60); x.quadraticCurveTo(28, 62, 56, 32); x.quadraticCurveTo(100, 100, 144, 32); x.quadraticCurveTo(172, 62, 200, 60); x.stroke(); x.fillStyle = '#0a3a80'; x.fillRect(0, 96, 200, 16); }
    else if (kind === 'pier') { x.fillStyle = '#0a3a80'; x.fillRect(0, 70, 200, 42); x.fillStyle = '#041238'; x.fillRect(0, 62, 130, 6); for (let i = 0; i < 6; i++) x.fillRect(10 + i * 22, 62, 4, 30); x.fillRect(150, 52, 30, 10); x.fillRect(162, 40, 3, 12); }
    else if (kind === 'view') { x.beginPath(); x.moveTo(0, 112); x.lineTo(0, 70); x.quadraticCurveTo(50, 30, 100, 62); x.quadraticCurveTo(150, 86, 200, 44); x.lineTo(200, 112); x.fill(); for (let i = 0; i < 12; i++) x.fillRect(20 + i * 14, 96 - r(i) * 18, 9, 18); }
    else if (kind === 'roof') { for (let i = 0; i < 9; i++) { const h = 20 + r(i) * 40; x.fillRect(i * 23, 112 - h, 19, h); } x.fillStyle = '#0a2a70'; x.fillRect(40, 64, 120, 48); x.fillStyle = '#041238'; x.fillRect(40, 60, 120, 5); x.fillRect(70, 44, 16, 16); x.fillRect(120, 36, 3, 24); }
    else if (kind === 'flight') { x.fillRect(0, 84, 200, 28); x.strokeStyle = '#FFC837'; x.lineWidth = 3; x.beginPath(); x.ellipse(100, 96, 44, 10, 0, 0, 7); x.stroke(); x.fillStyle = '#FFC837'; x.font = '900 16px sans-serif'; x.textAlign = 'center'; x.fillText('H', 100, 102); x.fillStyle = '#041238'; x.fillRect(70, 36, 60, 5); x.fillRect(86, 41, 28, 16); x.fillRect(112, 46, 36, 4); }
    else if (kind === 'district') { for (let i = 0; i < 8; i++) { const h = 26 + r(i) * 34; x.fillRect(i * 26, 100 - h, 22, h); x.fillStyle = '#FFC837'; for (let k = 0; k < 3; k++) if (r(i * 7 + k) > 0.4) x.fillRect(i * 26 + 4 + k * 6, 100 - h + 8, 3, 4); x.fillStyle = '#041238'; } x.fillRect(0, 100, 200, 12); }
    else { const h = 60 + r(1) * 26; x.fillRect(84, 104 - h, 32, h); x.fillRect(92, 104 - h - 12, 16, 12); x.fillRect(99, 104 - h - 30, 2, 18); for (let i = 0; i < 8; i++) { const hh = 14 + r(i + 3) * 26; x.fillRect(i * 26, 104 - hh, 22, hh); } x.fillRect(0, 104, 200, 8); }
    x.lineWidth = 6; x.strokeStyle = '#ffffff'; x.strokeRect(3, 3, 194, 106);
    const url = c.toDataURL('image/png');
    drawn.set(key, url);
    return url;
}

export class Sights {
    constructor(game, CG) {
        this.game = game; this.CG = CG;
        this.world = game.world; this.plan = game.world.plan;
        this.cards = []; this.nearList = []; this.t = 0; this.blipList = [];
        this.pics = null;
        this.group = new THREE.Group(); this.group.name = 'city:sights';
        game.scene.add(this.group);
        try { this.find(); } catch (e) { console.warn('sights: find', e && (e.stack || e.message)); }
        this.makeMeshes();
        // counted on the map screen (the pause screen's chips), after the game has drawn its own
        const draw = game.drawPauseMap;
        if (typeof draw === 'function') game.drawPauseMap = (...a) => { const r = draw.apply(game, a); this.chip(); return r; };
        if (game.ui && game.ui.mapCategory) game.ui.mapCategory('sight', { name: 'Sights nearby', kind: 'collectible of this city', color: '#ffc837', icon: 'card' });
        const onStart = game.onStart;
        game.onStart = (cont) => { if (onStart) onStart(cont); this.refresh(); };
        this.refresh();
    }
    // ------------------------------------------------------------------ progress (saved with the city's game)
    get got() { const p = this.game.progress; if (!Array.isArray(p.sights)) p.sights = []; return p.sights; }
    has(id) { return this.got.includes(id); }
    count() { let n = 0; const g = this.got; for (const c of this.cards) if (g.includes(c.id)) n++; return n; }
    total() { return this.cards.length; }

    // ------------------------------------------------------------------ finding the places, by rule
    // a spot on the pavement beside the street nearest (x, z), not in the water and not in a building
    pavement(x, z, reach = 500) {
        const plan = this.plan, nr = plan.nearestRoad(x, z, reach);
        if (!nr || !nr.edge) return null;
        const e = nr.edge;
        if (e.bridge) return null;
        const cls = ROAD_BY_ID[e.cls], A = plan.nodes[e.a], B = plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, t = Math.min(0.8, Math.max(0.2, nr.t));
        const off = cls.width / 2 + Math.max(1.3, (cls.walk || 2) * 0.5);
        const mx = A.x + (B.x - A.x) * t, mz = A.z + (B.z - A.z) * t;
        // the side nearer the place asked for first
        const side = (x - mx) * -dz + (z - mz) * dx >= 0 ? 1 : -1;
        for (const s of [side, -side]) {
            const px = mx - dz * off * s, pz = mz + dx * off * s;
            if (this.dry(px, pz) && !this.inBuilding(px, pz, 0.6)) return { x: px, z: pz };
        }
        return null;
    }
    dry(x, z) { const p = this.plan; return p.heightAt(x, z) > 0.3 && p.heightAt(x + 2, z) > 0.2 && p.heightAt(x - 2, z) > 0.2 && p.heightAt(x, z + 2) > 0.2 && p.heightAt(x, z - 2) > 0.2 && this.inWorld(x, z); }
    inWorld(x, z) { try { return this.world.onLand(x, z) !== false; } catch (e) { return true; } }
    // is (x, z) inside a building of the map's data (with a margin)? -1 no, else its index
    buildingAt(x, z, margin = 0) {
        const M = this.plan.miami, B = M && M.data && M.data.bld;
        if (!B) return -1;
        if (!this.bgrid) {
            // (a grid of the buildings, made once: 64 m cells)
            const G = this.bgrid = new Map();
            for (let i = 0; i < B.n; i++) {
                const cx = M.x0 + B.x[i], cz = M.z0 + B.z[i], r = Math.hypot(B.w[i], B.d[i]) / 2;
                for (let gz = Math.floor((cz - r) / 64); gz <= Math.floor((cz + r) / 64); gz++) for (let gx = Math.floor((cx - r) / 64); gx <= Math.floor((cx + r) / 64); gx++) {
                    const k = gz * 65536 + gx; let l = G.get(k); if (!l) G.set(k, l = []); l.push(i);
                }
            }
        }
        const l = this.bgrid.get(Math.floor(z / 64) * 65536 + Math.floor(x / 64));
        if (!l) return -1;
        for (const i of l) {
            const dx = x - (M.x0 + B.x[i]), dz = z - (M.z0 + B.z[i]), c = Math.cos(B.rot[i]), s = Math.sin(B.rot[i]);
            const lx = dx * c - dz * s, lz = dx * s + dz * c;
            if (Math.abs(lx) < B.w[i] / 2 + margin && Math.abs(lz) < B.d[i] / 2 + margin) return i;
            // (the turn's sense is not relied on: the other way round too)
            const mx = dx * c + dz * s, mz = -dx * s + dz * c;
            if (Math.abs(mx) < B.w[i] / 2 + margin && Math.abs(mz) < B.d[i] / 2 + margin) return i;
        }
        return -1;
    }
    inBuilding(x, z, margin = 0) { return this.buildingAt(x, z, margin) >= 0; }
    // Is a card at (x, z, y) inside something solid that has been built round the player (a landmark's own
    // model, a wall, a tree trunk)? The world's colliders are only there near the player, so this is asked when
    // the player comes near (settle), not when the places are found.
    blocked(x, z, y) {
        const cols = this.world.colliders ? this.world.colliders.query(x, z, 1.5) : null;
        if (!cols) return false;
        for (let i = 0; i < cols.length; i++) {
            const c = cols[i];
            if (Number.isFinite(c.y1) && y - 1.1 > c.y1) continue;      // (the card is above it)
            if (Number.isFinite(c.y0) && y + 0.4 < c.y0) continue;
            if (circleVs(c, x, z, 0.75, HIT)) return true;
        }
        return false;
    }
    // A ground card that turns out to stand in something solid is moved to the nearest free spot: on dry
    // land, outside the map's buildings, with a street within reach. Returns true if it is free now.
    settle(c) {
        if (c.kind === 'roof' || c.kind === 'bridge' || !this.blocked(c.x, c.z, c.y)) return true;
        const w = this.world, plan = this.plan;
        for (let r = 4; r <= 48; r += 4) for (let a = 0; a < 8; a++) {
            const x = c.x + Math.cos(a * 0.7854 + r) * r, z = c.z + Math.sin(a * 0.7854 + r) * r;
            if (!this.dry(x, z) || this.inBuilding(x, z, 0.6)) continue;
            const nr = plan.nearestRoad(x, z, 30);
            if (!nr || nr.edge.bridge) continue;
            const y = w.groundAt(x, z) + 1.3;
            if (this.blocked(x, z, y)) continue;
            c.x = x; c.z = z; c.y = y; c.mesh.position.set(x, y, z); c.blip.x = x; c.blip.z = z; c.moved = true;
            return true;
        }
        return false;
    }
    find() {
        const w = this.world, plan = this.plan, C = w.content, out = this.cards;
        const far = (x, z, d) => !out.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < d * d);
        const add = (kind, key, x, z, name, text, extra = {}) => {
            if (out.length >= SET || !Number.isFinite(x) || !Number.isFinite(z) || !far(x, z, extra.gap || 60)) return false;
            out.push({ id: `${kind}:${key}`, kind, x, z, y: 0, name, text, got: false, mesh: null, ...extra });
            return true;
        };
        const lines = SIGHT_LINES[CITY] || {};
        // 1. the landmarks
        const L = C.cityLandmarks || {};
        for (const h of CITY_DEF.landmarks || []) {
            const lm = L[h.id]; if (!lm) continue;
            const x = lm.x ?? (lm.x0 + lm.x1) / 2, z = lm.z ?? (lm.z0 + lm.z1) / 2;
            const p = this.pavement(x, z, 900);
            if (p) add('landmark', h.id, p.x, p.z, h.name.replace(/\s*\(.*\)$/, ''), lines[h.id] || '', { gap: 40 });
        }
        // 1b. (round 23) the city's own sights that are not landmark hooks (the world's content `citySights`, laid by the
        // city's builders: a pier's end, a big wheel, a canopy): { key, x, z, name, text } each, where it stands
        // (foot: reached on foot, on a pedestrian street or a pier, not from the kerb: the tests hold it to that)
        for (const q of C.citySights || []) add('landmark', q.key, q.x, q.z, q.name, q.text || '', { gap: 30, foot: true });
        // 2. roofs: the tallest building of each district that has tall ones
        const M = plan.miami, B = M && M.data && M.data.bld;
        if (B) {
            const best = new Map();
            for (let i = 0; i < B.n; i++) {
                if (B.h[i] < 45 || B.w[i] < 16 || B.d[i] < 16) continue;
                const x = M.x0 + B.x[i], z = M.z0 + B.z[i], d = plan.district(x, z);
                if (d < 0 || !DISTRICTS[d] || DISTRICTS[d].off) continue;
                const b = best.get(d);
                if (!b || B.h[i] > B.h[b.i]) best.set(d, { i, x, z });
            }
            const roofs = [...best.entries()].sort((a, b) => B.h[b[1].i] - B.h[a[1].i]).slice(0, 6);
            for (const [d, b] of roofs) {
                // (not where a landmark's own model stands in the building's place)
                if (Object.values(L).some((lm) => Math.hypot((lm.x ?? 0) - b.x, (lm.z ?? 0) - b.z) < 90)) continue;
                const h = Math.round(B.h[b.i]);
                add('roof', `d${d}`, b.x, b.z, `A roof in ${DISTRICTS[d].name}`, `${h} metres above ${DISTRICTS[d].name}. Up by the stairs, or down onto it from a helicopter.`, { roof: B.h[b.i], gap: 120 });
            }
        }
        // 3. bridges: the middle of the longest ones
        // (round 23: a river bridge's own street, not a freeway's deck or a tunnel, which round 22 added to the same list)
        const br = (plan.bridgeEdges || []).filter((e) => e.bridge && !e.fw && !e.tube).sort((a, b) => b.len - a.len);
        let nb = 0;
        for (const e of br) {
            if (nb >= 3) break;
            if (e.fw || e.span) continue;      // (round 23: a freeway's deck, or a street carried over one, is no place to stand: Houston's longest bridges are those)
            const A = plan.nodes[e.a], Bn = plan.nodes[e.b], x = (A.x + Bn.x) / 2, z = (A.z + Bn.z) / 2;
            if (!far(x, z, 500)) continue;
            const cls = ROAD_BY_ID[e.cls], dx = (Bn.x - A.x) / e.len, dz = (Bn.z - A.z) / e.len, off = Math.max(1.5, cls.width / 2 - 1.2);
            if (add('bridge', `e${nb}`, x - dz * off, z + dx * off, e.name ? String(e.name) : 'A bridge', 'The middle of the span: the water under you, and the city on both banks.', { edge: e, gap: 300 })) nb++;
        }
        // 4. viewpoints: the highest streets, where the city has hills
        const hs = [];
        for (let i = 0; i < plan.nodes.length; i += 3) { const n = plan.nodes[i]; if (n) hs.push(plan.heightAt(n.x, n.z)); }
        hs.sort((a, b) => a - b);
        const med = hs[Math.floor(hs.length / 2)] || 0, top = hs[Math.floor(hs.length * 0.995)] || 0;
        if (top - med > 25) {
            const cand = [];
            for (const n of plan.nodes) { if (!n) continue; const h = plan.heightAt(n.x, n.z); if (h >= med + (top - med) * 0.7) cand.push({ x: n.x, z: n.z, h }); }
            cand.sort((a, b) => b.h - a.h);
            let nv = 0;
            for (const c of cand) {
                if (nv >= 5) break;
                if (!far(c.x, c.z, 450)) continue;
                const p = this.pavement(c.x, c.z, 80); if (!p) continue;
                if (add('view', `v${nv}`, p.x, p.z, `${w.districtName(p.x, p.z) || CITY_NAME} heights`, `About ${Math.round(c.h - med)} metres above the middle of the city: one of its highest streets.`, { gap: 300 })) nv++;
            }
        }
        // 5. the water's edge at the moorings
        const waters = CITY_DEF.waters || [];
        ((C.spots && C.spots.boats) || []).slice(0, 4).forEach((b, i) => {
            const p = this.pavement(b.x, b.z, 500); if (!p) return;
            add('pier', `b${i}`, p.x, p.z, `${w.districtName(p.x, p.z) || CITY_NAME} waterfront`, `The water's edge${waters[0] ? ` on ${waters[0].name.replace(/^the /, 'the ')}` : ''}: boats are moored a few steps away.`, { gap: 200 });
        });
        // 6. the flight points
        ((this.game.cities && this.game.cities.points) || []).slice(0, 3).forEach((f, i) => {
            const p = this.pavement(f.x, f.z, 200); if (!p) return;
            add('flight', `f${i}`, p.x, p.z, f.name.replace(/\s*\(.*\)$/, ''), 'Where the flights to the other cities leave from.', { gap: 80 });
        });
        // 7. the districts, each for what it is known for, until the set is full (the city's own first, then the belt's)
        const ds = DISTRICTS.filter((d) => !d.off && d.seed && d.landmark);
        ds.sort((a, b) => (a.miami ? 0 : 1) - (b.miami ? 0 : 1));
        for (const d of ds) {
            if (out.length >= SET) break;
            const p = this.pavement(d.seed[0], d.seed[1], 700); if (!p) continue;
            add('district', `d${d.id}`, p.x, p.z, d.name, `${d.name}: ${d.landmark}.`, { gap: 150 });
        }
        // heights (a roof card stands on its roof, a bridge card on its deck)
        for (const c of out) {
            if (c.kind === 'roof') c.y = plan.heightAt(c.x, c.z) + c.roof + 1.3;
            else if (c.kind === 'bridge') c.y = plan.edgeHeight(c.edge, 0.5) + 1.3;
            else c.y = w.groundAt(c.x, c.z) + 1.3;
        }
    }
    makeMeshes() {
        const tex = cardTexture();
        this.mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.6, side: THREE.DoubleSide, roughness: 0.5 });
        const geo = new THREE.PlaneGeometry(1.3, 0.86);
        for (const c of this.cards) { const m = new THREE.Mesh(geo, this.mat); m.position.set(c.x, c.y, c.z); m.visible = false; this.group.add(m); c.mesh = m; c.blip = { x: c.x, z: c.z, color: '#ffc837', size: 3, cat: 'sight', label: `Sight: ${c.name}`, kind: `collectible (${KIND_NAME[c.kind].toLowerCase()}): walk onto it` }; }
    }
    refresh() { const g = this.got; for (const c of this.cards) { c.got = g.includes(c.id); if (c.mesh) c.mesh.visible = false; } this.t = 0; this.chipKey = ''; }

    // ------------------------------------------------------------------ every frame
    update(dt) {
        const g = this.game;
        if (g.state !== 'playing') return;
        const P = g.playerPos();
        this.t -= dt;
        if (this.t <= 0) {
            this.t = 0.25;
            const near = this.nearList; near.length = 0;
            for (let i = 0; i < this.cards.length; i++) {
                const c = this.cards[i];
                const dx = c.x - P.x, dz = c.z - P.z, d2 = dx * dx + dz * dz;
                // (a roof card's height is the real roof's once its building is there)
                if (c.kind === 'roof' && !c.fixed && d2 < 200 * 200) { const top = this.world.groundAt(c.x, c.z, c.y + 40); if (top > c.y - 30 && Math.abs(top + 1.3 - c.y) < 25) { c.y = top + 1.3; c.mesh.position.y = c.y; c.fixed = true; } }
                // (what stands there is known once it is built round the player: looked at twice, coming near)
                if (!c.got && (c.seen || 0) < 2 && d2 < (c.seen ? 14 * 14 : 55 * 55)) { c.seen = (c.seen || 0) + 1; this.settle(c); }
                const show = !c.got && d2 < 350 * 350;
                if (c.mesh.visible !== show) c.mesh.visible = show;
                if (show && d2 < 60 * 60) near.push(c);
            }
        }
        const t = g.realTime, near = this.nearList;
        for (let i = 0; i < near.length; i++) {
            const c = near[i];
            if (c.got) continue;
            c.mesh.rotation.y = t * 1.8 + i;
            c.mesh.position.y = c.y + Math.sin(t * 2 + i) * 0.15;
            if (Math.abs(P.x - c.x) < 3.2 && Math.abs(P.z - c.z) < 3.2 && Math.abs(P.y - c.y) < 4.5) this.collect(c);
        }
    }
    collect(c) {
        const g = this.game;
        if (c.got) return false;
        c.got = true; c.mesh.visible = false;
        if (!this.got.includes(c.id)) this.got.push(c.id);
        g.money += EACH;
        const n = this.count(), total = this.total();
        this.snap(c);
        g.ui.big('SIGHT', 1.8);
        g.ui.message(`${c.name}: ${n}/${total} sights of ${CITY_NAME}  +${money(EACH)}`, 4);
        if (g.audio && g.audio.cash) g.audio.cash();
        if (n === total && !g.progress.sightsFull) {
            g.progress.sightsFull = true;
            g.money += FULL;
            g.ui.big('ALBUM COMPLETE', 3.5);
            g.ui.toast(`Every sight of ${CITY_NAME} is in the album: +${money(FULL)}`, { kind: 'good', key: 'sights', secs: 8 });
            if (g.audio && g.audio.fanfare) g.audio.fanfare();
        }
        g.autosaveSoon('sight');
        return true;
    }
    blips(out) {
        const P = this.game.playerPos();
        for (let i = 0; i < this.cards.length; i++) { const c = this.cards[i]; if (!c.got && Math.abs(c.x - P.x) < 400 && Math.abs(c.z - P.z) < 400) out.push(c.blip); }
    }
    legend() { return `<span style="color:#ffc837">&#9670;</span> sights ${this.count()}/${this.total()} &nbsp; `; }
    // the count among the map screen's chips
    chip() {
        if (typeof document === 'undefined') return;
        const box = document.getElementById('pausestats'); if (!box) return;
        let s = document.getElementById('sightschip');
        if (!s || s.parentNode !== box) { s = document.createElement('span'); s.id = 'sightschip'; s.className = 'chip'; const first = box.querySelector('.chip:nth-child(2)'); if (first && first.nextSibling) box.insertBefore(s, first.nextSibling); else box.appendChild(s); }
        s.innerHTML = `Sights <b>${this.count()}/${this.total()}</b>`;
    }

    // ------------------------------------------------------------------ the album's pictures
    loadPics() { if (this.pics) return this.pics; try { const s = window.localStorage.getItem(PIC_KEY); this.pics = s ? JSON.parse(s) : {}; } catch (e) { this.pics = {}; } if (!this.pics || typeof this.pics !== 'object') this.pics = {}; return this.pics; }
    // the view when the card was collected, as a small JPEG; kept beside the saved games, not in them
    snap(c) {
        const g = this.game;
        if (g.noDraw || typeof document === 'undefined') return false;
        try {
            const cv = g.canvas || g.renderer.domElement;
            if (g.post && !g.post.failed) g.post.render(g.scene, g.camera, g.world.sky.night); else g.renderer.render(g.scene, g.camera);
            const s = this.scratch || (this.scratch = document.createElement('canvas'));
            s.width = 200; s.height = 112;
            s.getContext('2d').drawImage(cv, 0, 0, 200, 112);
            const url = s.toDataURL('image/jpeg', 0.5);
            if (url.length > 30000) return false;
            const pics = this.loadPics(); pics[c.id] = url;
            window.localStorage.setItem(PIC_KEY, JSON.stringify(pics));
            return true;
        } catch (e) { if (this.pics) delete this.pics[c.id]; return false; }
    }
    picture(c) { const p = this.loadPics()[c.id]; return c.got && typeof p === 'string' && p.startsWith('data:image/') ? p : drawing(c.kind, c.x | 0); }
    // the album, in the phone's City Guide
    screen(s) {
        const g = this.game, P = g.playerPos(), n = this.count(), total = this.total();
        head(s, `Album: ${n} of ${total} sights${g.progress.sightsFull ? ' (complete)' : ''}`);
        line(s, `Walk onto a card to collect it: ${money(EACH)} each, ${money(FULL)} for the full set. The ones nearby are on the map.`, 'ph-note');
        const list = this.cards.slice().sort((a, b) => (a.got === b.got ? 0 : a.got ? -1 : 1));
        for (const c of list) {
            const d = Math.hypot(c.x - P.x, c.z - P.z);
            const rr = row(s, { title: c.got ? c.name : `${KIND_NAME[c.kind]}: not found yet`, sub: c.got ? c.text : (d < 400 ? 'Close by: it is on the map.' : 'Somewhere worth seeing.'), right: c.got ? '' : (d < 400 ? `${Math.round(d)} m` : '') });
            rr.dataset.sight = c.id; rr.dataset.got = c.got ? '1' : '0';
            const img = el('img', 'ph-sightpic', null, null);
            img.src = this.picture(c); img.alt = c.got ? c.name : ''; img.width = 64; img.height = 36;
            img.style.cssText = `width:64px;height:36px;object-fit:cover;border-radius:4px;margin-right:0.5rem;flex:none;${c.got ? '' : 'filter:grayscale(1) brightness(0.55);'}`;
            rr.insertBefore(img, rr.firstChild);
        }
    }
}
