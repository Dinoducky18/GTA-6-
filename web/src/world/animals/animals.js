// Living animals that belong where they are. They are placed by rule (the land use of
// each lot, the buildings, trees and fences of a chunk, the water and the shore) when a
// chunk of the land comes into full detail round the player, and go again when it
// leaves (world.city.listeners). Nothing is placed by coordinates.
//
//   Cedar Fork: cows, horses, sheep in the pastures; pigs and goats in pens, chickens and
//     a farm dog in the farmyards; deer (most at dusk and dawn), rabbits, foxes, coyotes,
//     wild boar and, in deep forest away from roads, a few black bears; hawks circling,
//     owls and bats at night; ducks and jumping fish on the lake.
//   Brightwater: dogs in gardens and dogs on leads with the people who walk them, cats on
//     fences, squirrels under and up the trees, songbirds.
//   Meridian: pigeons on squares and in parks (they scatter), gulls on the beach and the
//     harbour, rats in the alleys at night, stray cats; pelicans and dolphins offshore.
//
// Behaviour: grazing and wandering in herds, flocks that take off together, fleeing from
// the player, from cars and from gunfire, predators stalking smaller animals, dogs that
// bark and chase a running player, deer that cross roads (traffic brakes for them),
// day and night routines, shelter from rain. Animals can be hit by cars and shot; the
// Blood setting is followed; shooting a pet or a farm animal where people can see it is
// a crime (crimes.report('animal')); hunting deer and boar in the wild is allowed and
// paid at the hunting cabins (game/hunting.js).
//
// Cost: three draw calls per level of detail (bodies.js), far animals simulated less
// often (every 1, 2, 4 or 8 frames by distance), spawned a few a frame, objects pooled.
//
// For other code (game.animals):
//   animals.list                       every animal alive: { sp, x, y, z, yaw, state, group, dead, ... }
//   animals.spawn(key, x, z, opts)     one animal of a species (SPECIES in species.js) at a spot; returns it
//   animals.noise(x, z, r, kind)       something loud: animals within r react
//   animals.near(x, z, r, fn)          each living animal within r
//   animals.stats                      { alive, drawn, tris, simMs, groups } of the last frame

import * as THREE from 'three';
import { SPECIES, strideOf } from './species.js';
import { AnimalDraw } from './bodies.js';
import { AnimalVoice } from '../../audio/animal_audio.js';
import { DISTRICTS, ROAD_BY_ID } from '../plan.js';
import { hash3, wrapAngle, clamp } from '../../core/rng.js';
import { circleVs } from '../collision.js';
import { CRIME } from '../../crime/law.js';
import { Florida } from './florida.js';
const byD2 = (a, b) => (a.d2 < b.d2 ? -1 : a.d2 > b.d2 ? 1 : 0);

// the offence (crime/law.js's table): one star, a small fine
if (!CRIME.animal) CRIME.animal = { name: 'Harming an animal', stars: 1, fine: 250 };

const TAU = Math.PI * 2;
const hit = { nx: 0, nz: 0, depth: 0 };
const _m = new THREE.Matrix4(), _fr = new THREE.Frustum(), _sph = new THREE.Sphere(), _v = new THREE.Vector3();
const STYLE = { WOOD: 19, RANCH: 20, HOUSE_BRICK: 21, BARN: 22 };
const MAX = { low: 320, medium: 450, high: 600, ultra: 800 };
const rgb = (hex, k = 1) => [Math.pow(((hex >> 16) & 255) / 255, 2.2) * k, Math.pow(((hex >> 8) & 255) / 255, 2.2) * k, Math.pow((hex & 255) / 255, 2.2) * k];

// a small seeded random stream (each herd draws its own, so it comes out the same each time)
function rngOf(seed) {
    let a = seed >>> 0 || 1;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Animals {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.plan = game.world.plan;
        this.draw = new AnimalDraw(game.scene);
        this.list = [];
        this.groups = [];
        this.pool = [];
        this.cands = new Map();         // chunk key -> candidates (herds and flocks that may live there)
        this.chunkQ = [];               // chunks waiting to be looked at
        this.spawnQ = [];               // members waiting to be made: { cand, i }
        this.events = [];               // loud things: { x, z, r, t, kind }
        this.frame = 0;
        this.time = 0;
        this.candIdx = 0;
        this.candT = 0;
        this.roadT = 0;
        this.walkT = 0;
        this.soundT = 0;
        this.roadList = [];
        this.preds = [];
        this.walked = 0;
        this.stats = { alive: 0, drawn: 0, tris: 0, simMs: 0, groups: 0 };
        this.perfName = 'animals';
        this.setQuality(game.quality.name);
        // leads: one line set for every dog walked
        this.leadCap = 32;
        const lg = new THREE.BufferGeometry();
        this.leadPos = new Float32Array(this.leadCap * 6 * 3);
        lg.setAttribute('position', new THREE.BufferAttribute(this.leadPos, 3).setUsage(THREE.DynamicDrawUsage));
        lg.setDrawRange(0, 0);
        lg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
        this.leads = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a1c14 }));
        this.leads.frustumCulled = false;
        this.leads.name = 'animal leads';
        game.scene.add(this.leads);
        // the first frames draw one instance of each mesh out of sight (shaders compiled at load)
        this.draw.warm(game.camera.position.x, game.camera.position.y, game.camera.position.z);
        this.warmLeft = true;
        this.warmFrames = 3;            // (and again for a few frames after the settings change: shadows may have come on)
        // chunks of the land in full detail: their animals come and go with them
        // the Everglades' animals and the iguanas (florida.js: placement, thinking, steps)
        this.florida = new Florida(this);
        const city = this.world.city;
        city.listeners.push({ add: (ch) => this.onChunk(ch), remove: (ch) => this.offChunk(ch) });
        for (const ch of city.live.values()) this.onChunk(ch);
    }

    setQuality(name) { this.max = MAX[name] || 420; }

    // ------------------------------------------------------------------ placement by rule
    onChunk(ch) {
        if (!ch || ch.key === 'static' || this.cands.has(ch.key)) return;
        this.cands.set(ch.key, null);
        this.chunkQ.push(ch);
    }
    offChunk(ch) {
        const list = this.cands.get(ch.key);
        this.cands.delete(ch.key);
        const qi = this.chunkQ.indexOf(ch);
        if (qi >= 0) this.chunkQ.splice(qi, 1);
        if (this.planning && this.planning.ch === ch) this.planning = null;
        if (!list) return;
        for (const c of list) if (c.group) this.dropGroup(c.group);
    }

    // What may live on a chunk: candidates from its lots (the land use and the kind of
    // district), its buildings (barns: farmyards; houses: gardens), its trees and fences,
    // and points of water and shore. Each candidate has its own random numbers (from its
    // lot and kind), so the same land always holds the same herds.
    planChunk(ch) { const out = []; for (let k = 0; k < 3; k++) this.planStep(ch, k, out); return out; }
    planStep(ch, stage, out) {
        const W = this.world;
        const add = (key, sp, n, home, role, extra = {}) => out.push({ key, sp: SPECIES[sp], n: Math.max(1, n | 0), home, role, chunk: ch.key, group: null, thr: hash3(key, 7, 3, 99), ...extra });
        if (stage === 0) this.planLots(ch, add);
        else if (stage === 1) this.planBuildings(ch, add);
        else { this.planWater(ch, add); this.florida.plan_(ch, add); }
    }
    planLots(ch, add) {
        const W = this.world;
        const inside = (x, z) => x >= ch.x0 && x < ch.x0 + ch.size && z >= ch.z0 && z < ch.z0 + ch.size;
        const lots = W.lotsNear(ch.cx, ch.cz, ch.size * 0.75, (l) => inside(l.x, l.z), 40);
        // the trees of the chunk on a coarse grid (a forest chunk has thousands)
        const G = 25, grid = new Map();
        for (const t of ch.trees || []) { const k = Math.floor(t.x / G) * 65536 + Math.floor(t.z / G); let l = grid.get(k); if (!l) { l = []; grid.set(k, l); } l.push(t); }
        const treeNear = (x, z, r) => {
            let best = null, bd = r * r;
            const n = Math.ceil(r / G), ix = Math.floor(x / G), iz = Math.floor(z / G);
            for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
                const l = grid.get((ix + a) * 65536 + iz + b);
                if (l) for (const t of l) { const d = (t.x - x) ** 2 + (t.z - z) ** 2; if (d < bd) { bd = d; best = t; } }
            }
            return best;
        };
        for (const lot of lots) {
            const h = (k) => hash3(lot.lot, k, 11, 4242);
            const id = lot.lot * 32;
            const rect = { x: lot.x, z: lot.z, r: Math.min(lot.w, lot.d) * 0.5, hx: lot.w / 2 - 2.2, hz: lot.d / 2 - 2.2 };
            const area = lot.w * lot.d;
            const kind = lot.kind, use = lot.landUse, county = lot.county;
            const circ = (r) => ({ x: lot.x, z: lot.z, r });
            if (use === 'pasture') {
                const r = h(1);
                if (r < 0.32) add(id + 1, 'cow', 3 + area / 900 * h(2), rect, 'field');
                else if (r < 0.46) add(id + 1, 'sheep', 4 + area / 500 * h(2), rect, 'field');
                else if (r < 0.56) add(id + 1, 'horse', 2 + 3 * h(2), rect, 'field');
                if (h(3) < 0.08) add(id + 2, 'rabbit', 1 + 2 * h(4), circ(lot.w * 0.45), 'wild');
                if (h(5) < 0.02) add(id + 3, 'hawk', 1, circ(70), 'sky');
            } else if (use === 'field') {
                if (h(1) < 0.12 && county === 2) add(id + 1, 'deer', 2 + 4 * h(2), circ(140), 'wild', { dusk: true });
                if (h(3) < 0.1) add(id + 2, 'rabbit', 1 + 2 * h(4), circ(lot.w * 0.45), 'wild');
                if (h(5) < 0.02) add(id + 3, 'hawk', 1, circ(80), 'sky');
                if (h(6) < 0.05 && county === 2) add(id + 4, 'fox', 1, circ(110), 'wild');
                if (h(7) < 0.04) add(id + 5, 'songbird', 3 + 4 * h(8), circ(30), 'flock');
            } else if (use === 'forest') {
                const deep = !lot.roads.north && !lot.roads.south && !lot.roads.east && !lot.roads.west;
                const wild = county === 2 || kind === 'ridge' || kind === 'woods' || kind === 'forest';
                if (wild && h(1) < 0.05) add(id + 1, 'deer', 2 + 4 * h(2), circ(130), 'wild');
                if (h(3) < 0.06) add(id + 2, 'rabbit', 1 + 2 * h(4), circ(25), 'wild');
                if (wild && h(5) < 0.02) add(id + 3, 'fox', 1, circ(110), 'wild');
                if (wild && county === 2 && h(6) < 0.012) add(id + 4, 'coyote', 1 + (h(7) < 0.5 ? 1 : 0), circ(150), 'wild');
                if (wild && county === 2 && h(8) < 0.025) add(id + 5, 'boar', 2 + 4 * h(9), circ(90), 'wild');
                if (deep && kind === 'forest' && h(10) < 0.006) add(id + 6, 'bear', 1, circ(150), 'wild');
                const t = treeNear(lot.x, lot.z, 40);
                if (t && h(11) < 0.05) add(id + 7, 'songbird', 2 + 4 * h(12), { x: t.x, z: t.z, r: 18 }, 'flock');
                if (t && h(13) < 0.06) add(id + 8, 'squirrel', 1 + (h(14) < 0.4 ? 1 : 0), { x: t.x, z: t.z, r: 7, tree: t }, 'tree');
                if (t && h(15) < 0.025) add(id + 9, 'owl', 1, { x: t.x, z: t.z, r: 60, tree: t }, 'tree');
                if (h(16) < 0.02) add(id + 10, 'bat', 3 + 4 * h(17), circ(25), 'sky');
                if (wild && h(18) < 0.01) add(id + 11, 'hawk', 1, circ(80), 'sky');
            } else if (use === 'garden' || (lot.zone === 'suburb' && use !== 'paved')) {
                const t = treeNear(lot.x, lot.z, 30);
                if (h(1) < 0.07 && t) add(id + 1, 'songbird', 2 + 3 * h(2), { x: t.x, z: t.z, r: 14 }, 'flock');
                if (h(3) < 0.07 && t) add(id + 2, 'squirrel', 1, { x: t.x, z: t.z, r: 6, tree: t }, 'tree');
                if (lot.place === 'park') {
                    if (h(4) < 0.35) add(id + 3, 'pigeon', 5 + 8 * h(5), circ(14), 'flock');
                    if (h(6) < 0.4 && t) add(id + 4, 'squirrel', 2, { x: t.x, z: t.z, r: 8, tree: t }, 'tree');
                }
                if (county === 2 && h(7) < 0.05) add(id + 5, 'rabbit', 1, circ(15), 'wild');
                if (county < 2 && kind !== 'golf' && h(8) < 0.012) add(id + 6, 'fox', 1, circ(70), 'wild', { urban: true });
            } else if (use === 'park') {
                const t = treeNear(lot.x, lot.z, 40);
                if (h(1) < 0.4) add(id + 1, 'pigeon', 6 + 10 * h(2), circ(14), 'flock');
                if (t && h(3) < 0.55) add(id + 2, 'squirrel', 1 + 2 * h(4), { x: t.x, z: t.z, r: 9, tree: t }, 'tree');
                if (t && h(5) < 0.35) add(id + 3, 'songbird', 3 + 4 * h(6), { x: t.x, z: t.z, r: 18 }, 'flock');
            } else if (use === 'paved') {
                if (h(1) < (lot.zone === 'centre' || lot.zone === 'old town' ? 0.06 : 0.03)) add(id + 1, 'pigeon', 5 + 9 * h(2), circ(Math.min(14, rect.r)), 'flock');
            } else if (use === 'golf') {
                if (h(1) < 0.08) add(id + 1, 'rabbit', 1 + h(2) * 2, circ(30), 'wild');
                if (h(3) < 0.1) add(id + 2, 'duck', 3 + 3 * h(4), circ(25), 'grass');
            } else if (use === 'scrub' || use === 'open' || use === 'quarry') {
                if (county === 2 && h(1) < 0.08) add(id + 1, 'rabbit', 1 + 2 * h(2), circ(25), 'wild');
                if (county === 2 && h(3) < 0.03) add(id + 2, 'coyote', 1, circ(140), 'wild');
            }
            // the city at night: rats in the alleys of the old town, the docks and the factories
            if (county === 0 && (lot.zone === 'old town' || lot.zone === 'industrial' || lot.zone === 'centre') && use !== 'park' && h(20) < 0.05) add(id + 20, 'rat', 1 + 3 * h(21), circ(Math.min(16, rect.r)), 'alley');
            // stray cats in the old town and the docks
            if (county === 0 && (lot.zone === 'old town' || lot.zone === 'industrial') && h(22) < 0.05) add(id + 21, 'cat', 1, circ(14), 'stray');
            if (county === 0 && lot.zone === 'old town' && h(23) < 0.03) add(id + 22, 'dog', 1, circ(35), 'stray');
        }
    }
    planBuildings(ch, add) {
        // farmyards: a barn is a farmstead
        for (const b of ch.boxes || []) {
            if (b.style !== STYLE.BARN) continue;
            const k = (b.id % 1000000) * 16 + 7, h = (j) => hash3(b.id | 0, j, 5, 777);
            const yard = { x: b.x, z: b.z, r: 14 };
            const pen = { x: b.x + (h(1) < 0.5 ? 1 : -1) * (b.w / 2 + 5), z: b.z + (h(2) - 0.5) * b.d * 0.6, r: 4.5 };
            add(k + 1, 'chicken', 5 + 7 * h(3), { x: b.x + (b.w / 2 + 6) * (h(4) < 0.5 ? -1 : 1), z: b.z + b.d * 0.3, r: 8 }, 'yard');
            if (h(5) < 0.75) add(k + 2, 'farmdog', 1, { x: b.x, z: b.z, r: 26 }, 'farm');
            if (h(6) < 0.6) add(k + 3, 'pig', 3 + 3 * h(7), pen, 'pen');
            else if (h(6) < 0.85) add(k + 3, 'goat', 2 + 3 * h(7), pen, 'pen');
            if (h(8) < 0.35) add(k + 4, 'cat', 1, yard, 'yard');
            if (h(9) < 0.3) add(k + 5, 'horse', 1 + 2 * h(10), { x: pen.x, z: pen.z + 9, r: 6 }, 'pen');
        }
        // gardens: a house with its garden behind it (away from the road)
        let fences = null;
        for (const b of ch.boxes || []) {
            if (b.style !== STYLE.RANCH && b.style !== STYLE.HOUSE_BRICK && b.style !== STYLE.WOOD) continue;
            const h = (j) => hash3(b.id | 0, j, 9, 313);
            if (h(1) > 0.07 && h(2) > 0.05) continue;
            const ds = DISTRICTS[this.plan.district(b.x, b.z)];
            if (!ds) continue;
            const d = { county: ds.county };
            if (ds.kind !== 'suburb' && ds.kind !== 'village' && ds.kind !== 'villas' && ds.kind !== 'town' && ds.kind !== 'farm' && ds.kind !== 'woods') continue;
            if (h(1) > (d.county === 1 ? 0.07 : 0.04) && h(2) > 0.05) continue;
            const nr = this.plan.nearestRoad(b.x, b.z, 60);
            let bx = 0, bz = 1;
            if (nr) { const l = Math.hypot(b.x - nr.x, b.z - nr.z) || 1; bx = (b.x - nr.x) / l; bz = (b.z - nr.z) / l; }
            const back = { x: b.x + bx * (Math.max(b.w, b.d) / 2 + 5), z: b.z + bz * (Math.max(b.w, b.d) / 2 + 5), r: 4 };
            if (h(1) <= (d.county === 1 ? 0.07 : 0.04)) add((b.id % 1000000) * 16 + 3, 'dog', 1, back, 'garden');
            else {
                // a cat: on a fence near the house if there is one, else on the porch
                let perch = null, bd = 30 * 30;
                if (!fences) fences = (ch.plain || []).filter((p) => (p.w < 0.2 || p.d < 0.2) && p.h > 0.9 && p.h < 2.3);
                for (const f of fences) { const dd = (f.x - b.x) ** 2 + (f.z - b.z) ** 2; if (dd < bd) { bd = dd; perch = f; } }
                const nb = nr ? { x: b.x - bx * (Math.max(b.w, b.d) / 2 + 1.2), z: b.z - bz * (Math.max(b.w, b.d) / 2 + 1.2) } : { x: b.x, z: b.z + 6 };
                const home = perch ? { x: perch.x, z: perch.z, r: 8, perchY: perch.y + perch.h, along: perch.w > perch.d ? Math.PI / 2 : 0, len: Math.max(perch.w, perch.d) } : { x: nb.x, z: nb.z, r: 8, perchY: null };
                add((b.id % 1000000) * 16 + 4, 'cat', 1, home, 'perch');
            }
        }
    }
    planWater(ch, add) {
        const W = this.world;
        // water and the shore: ducks and fish on fresh water, gulls on the shore, pelicans
        // and dolphins offshore (the plan's height and distance from the coast on a grid of
        // 36 points; the shore is a narrow band)
        let shore = 0, sea = 0, fresh = 0, deep = null;
        const plan = this.plan;
        for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
            const x = ch.x0 + (i + 0.5) * ch.size / 6, z = ch.z0 + (j + 0.5) * ch.size / 6;
            const hgt = plan.heightAt(x, z), inl = plan.inland(x, z), wl = W.waterLevelAt(x, z);
            const water = hgt < wl + 0.2;
            const k = ch.key * 64 + j * 6 + i, h = (q) => hash3(k, q, 13, 515);
            // fresh water: a lake above the sea (the city's), or the water of the farm county (Harlow Lake, the river)
            const lake = water && (wl > 0.5 || plan.county(x, z) === 2);
            if (lake && fresh < 3) {
                fresh++;
                if (h(1) < 0.35) add(k * 8 + 1, 'duck', 3 + 5 * h(2), { x, z, r: 30 }, 'water');
                if (h(3) < 0.35) add(k * 8 + 2, 'fish', 2 + 3 * h(4), { x, z, r: 25 }, 'water');
            } else if (!water && Math.abs(inl) < 28 && hgt > wl + 0.3 && shore < 2 && plan.county(x, z) < 2 && h(5) < 0.45) {
                shore++; add(k * 8 + 3, 'gull', 5 + 8 * h(6), { x, z, r: 16 }, 'flock');
            } else if (water && !lake && inl < -30 && inl > -300) {
                if (sea < 1) { sea++; if (h(7) < 0.4) add(k * 8 + 4, 'gull', 3 + 5 * h(8), { x, z, r: 30 }, 'sea'); }
                if (!deep || inl < deep.inl) deep = { x, z, inl, k };
            }
        }
        // offshore, at the deepest point of the chunk: pelicans over the sea of the city, dolphins
        if (deep) {
            const h = (q) => hash3(deep.k, q, 13, 515);
            if (deep.inl < -60 && plan.county(deep.x, deep.z) === 0 && h(9) < 0.3) add(deep.k * 8 + 5, 'pelican', 3 + 3 * h(10), { x: deep.x, z: deep.z, r: 160 }, 'sea');
            if (deep.inl < -90 && h(11) < 0.25) add(deep.k * 8 + 6, 'dolphin', 2 + 3 * h(12), { x: deep.x, z: deep.z, r: 200 }, 'sea');
        }
    }

    // Is a candidate's species about now (the hour, the rain)? Each candidate has its own
    // threshold, so at dusk all the deer of a forest are out and at noon fewer.
    wanted(c) {
        const g = this.game, rain = this.rain || 0;
        let a = c.sp.active(g.hour, rain);
        // a storm, a gale, hail, a disaster (world.weather.at's danger): the small and the tame take shelter
        if (this.danger > 0.3 && c.sp.behave !== 'duck' && c.sp.plan !== 'fish' && (c.sp.plan === 'bird' || c.sp.pet || c.sp.mass < 10)) a *= 1 - this.danger;
        if (c.dusk) a *= Math.abs(g.hour - 6.5) < 2 || Math.abs(g.hour - 19) < 2.2 ? 1 : 0.2;
        // in the rain dogs and cats in gardens go in
        if ((c.role === 'garden' || c.role === 'perch') && rain > 0.4) a *= 0.2;
        return a > c.thr;
    }

    // ------------------------------------------------------------------ making and dropping
    take() {
        let a = this.pool.pop();
        if (!a) {
            // (round 22: a new animal has every field it may ever get from the start, in one order. They used to be added
            // as each kind of animal first needed them, so the list held objects of a dozen layouts, and every number
            // read from one in the per-frame loops (the place, the distance, the speed) was a new object for the collector.
            // The values a field is given later are not changed; the ones here only reserve the places, and the numbers
            // are fractions so that each place is kept as a number from the start: the lines below set the real ones.)
            a = { x: 0.5, y: 0.5, z: 0.5, yaw: 0.5, pitch: 0.5, roll: 0.5, scale: 0.5, crouch: 0.5, phase: 0.5, amp: 0.5, gait: 0.5, head: 0.5, a0: 0.5, a1: 0.5, a2: 0.5, a3: 0.5,
                speed: 0.5, vy: 0.5, vx: 0.5, vz: 0.5, state: 'idle', t: 0.5, tx: 0.5, tz: 0.5, ty: 0.5, dead: false, deadT: 0.5, group: null, owner: null, acc: 0.5, d2: 0.5, onRoad: false, roadT: 0.5,
                soundT: 0.5, bark: 0.5, perch: null, prey: null, hurt: 0.5, target: null, ox: 0.5, oy: 0.5, oz: 0.5, flying: false, fold: 0.5, wag: 0.5, lastSeen: 0.5, charge: 0.5, swipeT: 0.5, tree: null,
                sp: null, ca: null, cb: null, pat: 0.5, hp: 0.5, legLen: 0.5, len: 0.5, rad: 0.5, cy: 0.5, big: false,
                ang: undefined, bite: undefined, climb: undefined, glideT: undefined, gliding: undefined, goal: undefined, lastOwner: undefined, role: undefined, side: undefined,
                splashed: undefined, surf: undefined, trot: undefined, trunkA: undefined, unseen: undefined };
        }
        a.x = 0; a.y = 0; a.z = 0; a.yaw = 0; a.pitch = 0; a.roll = 0; a.scale = 1; a.crouch = 0;
        a.phase = Math.random() * TAU; a.amp = 0; a.gait = 0; a.head = 0; a.a0 = 0; a.a1 = 0; a.a2 = 0; a.a3 = 0;
        a.speed = 0; a.vy = 0; a.vx = 0; a.vz = 0; a.state = 'idle'; a.t = 0; a.tx = 0; a.tz = 0; a.ty = 0;
        a.dead = false; a.deadT = 0; a.group = null; a.owner = null; a.acc = 0; a.d2 = 0; a.onRoad = false; a.roadT = Math.random();
        a.soundT = 2 + Math.random() * 10; a.bark = 0; a.perch = null; a.prey = null; a.hurt = 0; a.target = null;
        a.ox = 0; a.oy = 0; a.oz = 0; a.flying = false; a.fold = 1; a.wag = 0; a.lastSeen = 0; a.charge = 0; a.swipeT = 0; a.tree = null;
        return a;
    }

    // An animal of species sp (a SPECIES entry), coloured from its coats by r().
    make(sp, x, z, r, group) {
        const a = this.take();
        a.sp = sp;
        a.x = x; a.z = z;
        a.y = this.world.groundAt(x, z);
        a.yaw = r() * TAU;
        a.scale = sp.scale[0] + (sp.scale[1] - sp.scale[0]) * r();
        const coat = sp.coats[Math.floor(r() * sp.coats.length) % sp.coats.length];
        const shade = 0.9 + 0.2 * r();
        a.ca = rgb(coat[0], shade); a.cb = rgb(coat[1], 0.94 + 0.12 * r());
        a.pat = (coat[2] || 0) + 0.39 * r();
        a.hp = sp.hp;
        a.group = group;
        a.legLen = sp.plan === 'quad' ? sp.shape[0][3] * a.scale : 0.05;
        a.len = sp.shape[0][0] * a.scale;
        a.rad = (sp.plan === 'quad' ? Math.max(sp.shape[0][1], sp.shape[0][2]) * 0.5 : sp.plan === 'bird' ? Math.max(sp.shape[0][0] * 0.5, sp.shape[2][0] * 0.25) : sp.shape[0][1] * 0.5) * a.scale;
        a.cy = sp.plan === 'quad' ? (sp.shape[0][3] + sp.shape[0][1] * 0.42) * a.scale : sp.plan === 'bird' ? (sp.shape[0][3] + sp.shape[0][1] * 0.5) * a.scale : 0;
        a.big = a.len > 0.9;
        a.tx = x; a.tz = z;
        this.list.push(a);
        if (group) { group.members.push(a); group.everSpawned = true; }
        return a;
    }

    remove(a) {
        const i = this.list.indexOf(a);
        if (i >= 0) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); }
        const g = a.group;
        if (g) { const j = g.members.indexOf(a); if (j >= 0) g.members.splice(j, 1); }
        if (a.owner) { this.walked--; a.owner.dog = null; a.owner = null; }
        a.sp = null; a.group = null; a.prey = null; a.target = null;
        this.pool.push(a);
    }

    newGroup(c, sp, home, role) {
        const g = { cand: c, sp, home, role, members: [], mode: 'ground', t: 2 + Math.random() * 6, cx: home.x, cz: home.z, cy: 0, tx: home.x, tz: home.z, ty: 0, scared: 0, threat: null, d2: 0, next: 0, acc: 0, retire: false, ang: Math.random() * TAU, alt: 0, lastCall: 0 };
        this.groups.push(g);
        return g;
    }
    dropGroup(g) {
        for (const a of g.members.slice()) this.remove(a);
        const i = this.groups.indexOf(g);
        if (i >= 0) this.groups.splice(i, 1);
        if (g.cand) { g.cand.group = null; if (!g.everSpawned) g.cand.never = true; }
        for (let k = this.spawnQ.length - 1; k >= 0; k--) if (this.spawnQ[k].g === g) this.spawnQ.splice(k, 1);
    }

    // A candidate comes to life: its group now, its members a few a frame.
    materialize(c) {
        const g = this.newGroup(c, c.sp, c.home, c.role);
        c.group = g;
        const r = rngOf(c.key * 7 + 13);
        g.r = r;
        for (let i = 0; i < c.n; i++) this.spawnQ.push({ g, i });
        return g;
    }

    spawnMember(q) {
        const g = q.g, c = g.cand, sp = g.sp, home = g.home, r = g.r || Math.random;
        let x, z;
        if (home.hx !== undefined) { x = home.x + (r() * 2 - 1) * home.hx; z = home.z + (r() * 2 - 1) * home.hz; }
        else { const ang = r() * TAU, rr = Math.sqrt(r()) * home.r * (sp.plan === 'fish' || g.role === 'sea' ? 0.6 : 0.5); x = home.x + Math.cos(ang) * rr; z = home.z + Math.sin(ang) * rr; }
        // land animals on land, water birds and fish on the water
        const wl = this.world.waterLevelAt(x, z), gy = this.world.groundAt(x, z);
        const water = gy < wl - 0.15;
        const onWater = (sp.plan === 'fish' && !sp.landFish) || g.role === 'water' || g.role === 'sea';
        if (onWater !== water && !(sp.plan === 'bird' && g.role === 'sea') && !sp.landFish && g.role !== 'shallows' && g.role !== 'perch') { if (q.tries === undefined) q.tries = 0; if (++q.tries < 5) { this.spawnQ.push(q); return; } return; }
        const a = this.make(sp, x, z, r, g);
        a.role = g.role;
        this.initRole(a, g, r);
        void c;
    }

    initRole(a, g, r) {
        const sp = a.sp, home = g.home;
        a.state = 'idle'; a.t = r() * 4;
        if (sp.plan === 'bird') {
            a.fold = 1;
            a.ox = (r() - 0.5) * 6; a.oz = (r() - 0.5) * 6; a.oy = (r() - 0.5) * 3;
            if (g.role === 'sky' || sp.behave === 'raptor' || sp.behave === 'bat' || sp.behave === 'pelican' || g.role === 'sea') {
                a.flying = true; a.fold = 0;
                a.y = this.world.groundAt(a.x, a.z) + (sp.behave === 'raptor' ? 45 + r() * 30 : sp.behave === 'bat' ? 5 + r() * 6 : sp.behave === 'pelican' ? 3 + r() * 3 : 14 + r() * 12);
                if (sp.behave === 'pelican' || g.role === 'sea') { a.y = Math.max(a.y, 3 + r() * 6); a.ox = -Math.abs(a.ox) * 1.5 + r(); }
                a.speed = sp.fly * 0.8; g.mode = 'fly';
            }
            if (sp.behave === 'owl' && home.tree) { const t = home.tree; a.x = t.x + 0.6; a.z = t.z; a.y = t.y + 6 * (t.s || 1); a.perch = { x: a.x, y: a.y, z: a.z }; a.state = 'perch'; }
            if (sp.behave === 'duck') { a.y = this.world.waterLevelAt(a.x, a.z); if (g.role === 'grass') a.y = this.world.groundAt(a.x, a.z); a.state = 'swim'; }
        } else if (sp.plan === 'fish') {
            a.y = this.world.waterLevelAt(a.x, a.z) - (sp.behave === 'dolphin' ? 0.6 : 0.5); a.state = 'swim'; a.speed = sp.behave === 'dolphin' ? 4 : 0.6;
            a.ox = (r() - 0.5) * 8; a.oz = (r() - 0.5) * 8;
        } else {
            if (sp.behave === 'cat' && home.perchY !== null && home.perchY !== undefined && r() < 0.8) {
                const s = (r() - 0.5) * Math.max(0, (home.len || 2) - 0.6);
                a.x = home.x + Math.sin(home.along) * s; a.z = home.z + Math.cos(home.along) * s;
                a.y = home.perchY; a.perch = { x: a.x, y: a.y, z: a.z }; a.yaw = home.along + (r() < 0.5 ? 0 : Math.PI);
                a.state = 'sit'; a.a2 = 1;
            }
            if (sp.behave === 'squirrel' && home.tree && r() < 0.4) { a.tree = home.tree; a.state = 'up'; a.t = 4 + r() * 10; this.onTrunk(a, 1.8 + r() * 2.5); }
            if (sp.bear) a.state = 'walk';
            if (sp.behave === 'herd' && (this.game.hour > 21 || this.game.hour < 5.5) && sp.key !== 'horse' && r() < 0.7) { a.state = 'lie'; a.crouch = 1; }
            if (sp.key === 'deer' && sp.active(this.game.hour, 0) < 0.6 && r() < 0.6) { a.state = 'rest'; a.crouch = 1; }
        }
        this.florida.init(a, g, r);
    }

    // ------------------------------------------------------------------ for other code and tests
    spawn(key, x, z, o = {}) {
        const sp = SPECIES[key];
        if (!sp) return null;
        const home = o.home || { x, z, r: o.r || 20 };
        const g = this.newGroup(null, sp, home, o.role || (sp.plan === 'bird' ? 'flock' : sp.behave === 'herd' ? 'field' : sp.behave === 'dog' ? 'stray' : 'wild'));
        const n = o.n || 1, out = [];
        const r = Math.random;
        for (let i = 0; i < n; i++) {
            const ang = r() * TAU, rr = i ? Math.sqrt(r()) * Math.min(4, home.r * 0.3) : 0;
            const a = this.make(sp, x + Math.cos(ang) * rr, z + Math.sin(ang) * rr, r, g);
            a.role = g.role;
            this.initRole(a, g, r);
            if (o.yaw !== undefined) a.yaw = o.yaw;
            if (o.state) a.state = o.state;
            out.push(a);
        }
        return n === 1 ? out[0] : out;
    }

    noise(x, z, r, kind = 'shot') {
        this.events.push({ x, z, r, t: this.time, kind });
        if (this.events.length > 16) this.events.shift();
    }

    near(x, z, r, fn) {
        const r2 = r * r;
        for (const a of this.list) if (!a.dead && (a.x - x) ** 2 + (a.z - z) ** 2 < r2) fn(a);
    }

    // ------------------------------------------------------------------ the frame
    update(dt, game) {
        const t0 = performance.now();
        this.frame++;
        this.time += dt;
        if (dt <= 0) return;
        const cam = game.camera.position, P = game.playerPos();
        this.P = P;
        this.night = game.hour > 20.5 || game.hour < 5.3;
        // the weather: rain (and snow and hail) at the camera; where the weather can say more
        // (world.weather.at: the weather of any place, with how dangerous it is), at the player
        const wx = this.world.weather;
        this.rain = wx ? wx.rain || 0 : 0;
        this.wxT = (this.wxT || 0) - dt;
        if (wx && wx.at && this.wxT <= 0) { this.wxT = 1; this.wx = wx.at(P.x, P.z, this.wx || {}); }
        if (this.wx) { this.rain = Math.max(this.rain, (this.wx.rain || 0) + (this.wx.snow || 0) * 0.7 + (this.wx.hail || 0)); this.danger = this.wx.danger || 0; } else this.danger = 0;
        // the player as a threat: on foot (running is worse), or the car and its speed
        const foot = game.mode === 'foot';
        this.pRun = foot && game.player.speed > 4;
        this.pFoot = foot;
        this.pCar = !foot && game.vehicle ? game.vehicle : null;
        const parts = this.parts || (this.parts = {});
        let tp = performance.now();
        const lap = (k) => { const t = performance.now(); parts[k] = Math.max(t - tp, (parts[k] || 0) * 0.995); tp = t; };
        // look at new chunks (one a frame, the nearest first)
        if (!this.planning && this.chunkQ.length) {
            let bi = 0, bd = 1e18;
            for (let i = 0; i < this.chunkQ.length; i++) { const c = this.chunkQ[i]; const d = (c.cx - P.x) ** 2 + (c.cz - P.z) ** 2; if (d < bd) { bd = d; bi = i; } }
            const ch = this.chunkQ.splice(bi, 1)[0];
            if (this.cands.has(ch.key)) this.planning = { ch, stage: 0, out: [] };
        }
        const pl = this.planning;
        if (pl) {
            const t = performance.now();
            this.planStep(pl.ch, pl.stage++, pl.out);
            this.stats.planMs = performance.now() - t;
            if (pl.stage > 2) {
                this.planning = null;
                const list = pl.out;
                this.cands.set(pl.ch.key, list);
                // what lives there and is about now comes at once (the nearest first)
                list.sort((a, b) => ((a.home.x - P.x) ** 2 + (a.home.z - P.z) ** 2) - ((b.home.x - P.x) ** 2 + (b.home.z - P.z) ** 2));
                // (round 20, drive: a few of them a frame, within a millisecond, not the whole chunk's animals in the
                // frame its plan was done: that frame was 11 to 30 ms on a drive into the country)
                const q = this.reviewQ || (this.reviewQ = []);
                for (const c of list) { c._ck = pl.ch.key; q.push(c); }
            }
        }
        if (this.reviewQ && this.reviewQ.length) {
            const t = performance.now();
            let n = 0;
            while (this.reviewQ.length && n < 6 && (n < 1 || performance.now() - t < 1)) { const c = this.reviewQ.shift(); if (this.cands.get(c._ck)) this.review(c, P); n++; }      // (not of a chunk that has gone meanwhile)
        }
        lap('plan');
        // bring candidates to life, or let them go, as the hour and the weather say (a few a frame)
        this.candT -= dt;
        if (this.candT <= 0) {
            this.candT = 0.25;
            this.reviewCands(P);
        }
        lap('review');
        // make the members waiting (a few a frame)
        for (let k = 0; k < 8 && this.spawnQ.length; k++) {
            if (this.list.length >= this.max) break;
            this.spawnMember(this.spawnQ.shift());
        }
        if (this.warmLeft) { this.warmLeft = false; }
        // dogs on leads with the people who walk them
        this.walkT -= dt;
        if (this.walkT <= 0) { this.walkT = 0.5; this.findWalkers(game); }
        // the animals near roads (traffic brakes for them)
        this.roadT -= dt;
        if (this.roadT <= 0) { this.roadT = 0.25; this.updateRoadList(P); }
        // old events go
        while (this.events.length && this.time - this.events[0].t > 1.5) this.events.shift();
        lap('spawn');
        // groups: each thinks at a rate that falls with distance
        const f = this.frame;
        for (let i = this.groups.length - 1; i >= 0; i--) {
            const g = this.groups[i];
            if (!g.members.length && !this.spawnQ.some((q) => q.g === g)) { this.dropGroup(g); continue; }
            const m0 = g.members[0];
            const gx = m0 ? m0.x : g.cx, gz = m0 ? m0.z : g.cz;
            g.d2 = (gx - cam.x) ** 2 + (gz - cam.z) ** 2;
            let every = g.d2 < 70 * 70 ? 1 : g.d2 < 140 * 140 ? 2 : g.d2 < 260 * 260 ? 4 : 8;      // (round 20: the far steps a little nearer)
            // (round 20) a group nobody can see (out of the picture, and not right by the camera) thinks a quarter as often:
            // it goes on living, a little more coarsely, until the camera turns its way
            if (every < 4 && g.d2 > 20 * 20 && m0 && !this.inView(gx, m0.y + 1, gz, 14)) every = 4;
            g.acc += dt;
            if ((f + i) % every !== 0) continue;
            const gdt = Math.min(0.5, g.acc);
            g.acc = 0;
            this.thinkGroup(g, gdt, game);
            for (const a of g.members) this.step(a, gdt, game);
        }
        lap('groups');
        this.carHits(game);
        lap('cars');
        this.render(game);
        lap('render');
        this.sounds(game, dt);
        this.drawLeads();
        const st = this.stats;
        st.alive = this.list.length; st.groups = this.groups.length; st.simMs = performance.now() - t0;
        st.maxMs = Math.max(st.simMs, (st.maxMs || 0) * 0.995);
    }

    reviewCands(P) {
        // every candidate of every chunk, a slice at a time, the nearest first
        if (!this._candList || this.candIdx >= this._candList.length) {
            this._candList = [];
            for (const l of this.cands.values()) if (l) for (const c of l) this._candList.push(c);
            for (const c of this._candList) c.d2 = (c.home.x - P.x) ** 2 + (c.home.z - P.z) ** 2;
            this._candList.sort(byD2);      // (round 23: an answer of -1, 0 or 1, not a fraction: no number object for each comparison)
            this.candIdx = 0;
        }
        const end = Math.min(this._candList.length, this.candIdx + 60);
        for (; this.candIdx < end; this.candIdx++) this.review(this._candList[this.candIdx], P);
    }
    review(c, P) {
        if (!this.cands.has(c.chunk) || c.never) return;
        const want = this.wanted(c);
        if (want && !c.group) {
            const d2 = (c.home.x - P.x) ** 2 + (c.home.z - P.z) ** 2;
            if (this.list.length + this.spawnQ.length + c.n > this.max) {
                // full: a near herd takes the place of the farthest one
                if (d2 > 200 * 200 || !this.makeRoom(c.n, d2)) return;
            }
            // not in front of the player's eyes
            if (d2 < 70 * 70 && this.inView(c.home.x, 1, c.home.z, 10)) return;
            this.materialize(c);
        } else if (!want && c.group && !c.group.retire) c.group.retire = true;
        else if (want && c.group && c.group.retire) c.group.retire = false;
    }
    makeRoom(n, d2) {
        let freed = 0;
        for (let k = 0; k < 6 && this.list.length + this.spawnQ.length + n - freed > this.max; k++) {
            let far = null, fd = Math.max(d2 * 2.2, 260 * 260);
            for (const g of this.groups) if (g.cand && g.d2 > fd) { fd = g.d2; far = g; }
            if (!far) return false;
            freed += far.members.length;
            const c = far.cand;
            this.dropGroup(far);
            if (c) c.never = false;
        }
        return true;
    }

    inView(x, y, z, r) { return _fr.intersectsSphere(_sph.set(_v.set(x, y, z), r)); }

    // ------------------------------------------------------------------ threats
    // What a group runs from, if anything: { x, z, k } (k: how bad), or null.
    threatTo(g, x, z) {
        const sp = g.sp, P = this.P;
        let best = null, bk = 0;
        const dP2 = (P.x - x) ** 2 + (P.z - z) ** 2;
        const fl = sp.flee || 0;
        if (this.pFoot && fl > 0) {
            const r = fl * (this.pRun ? 1.6 : 1) * (this.night ? 0.7 : 1);
            if (dP2 < r * r) { bk = 1 - Math.sqrt(dP2) / r + 0.3; best = { x: P.x, z: P.z, k: bk }; }
        }
        // cars: a moving car near (the player's, and traffic going by fast)
        const car = this.pCar;
        if (car && car.speed > 3 && fl > 0) {
            const r = Math.min(40, 8 + car.speed * 1.4);
            if (dP2 < r * r) { const k = 1 - Math.sqrt(dP2) / r + 0.5; if (k > bk) { bk = k; best = { x: P.x, z: P.z, k }; } }
        }
        // loud things: gunshots, crashes, explosions
        for (const e of this.events) {
            const R = e.r * (sp.wild ? 1.3 : sp.urban || sp.small || sp.coast ? 0.6 : 0.5);
            const d2 = (e.x - x) ** 2 + (e.z - z) ** 2;
            if (d2 < R * R) { const k = 1.2 - Math.sqrt(d2) / R * 0.5; if (k > bk) { bk = k; best = { x: e.x, z: e.z, k, shot: true }; } }
        }
        return best;
    }

    // ------------------------------------------------------------------ group thinking
    thinkGroup(g, dt, game) {
        const sp = g.sp;
        g.t -= dt;
        g.scared = Math.max(0, g.scared - dt);
        // a group that is no longer wanted (night, rain, the hour) goes when nobody sees it
        if (g.retire && g.members.length) {
            const m = g.members[0];
            const far = g.d2 > 180 * 180;
            if (far || !this.inView(m.x, m.y + 1, m.z, 4)) { g.unseen = (g.unseen || 0) + dt; if (g.unseen > (far ? 0 : 3)) { this.dropGroup(g); return; } } else g.unseen = 0;
        }
        if (!g.members.length) return;
        const m0 = g.members[0];
        // the group's own threat (one look for all of them)
        g.threat = this.threatTo(g, m0.x, m0.z);
        if (this.florida.think(g, dt, game)) return;
        if (sp.behave === 'flock') this.flock(g, dt, game);
        else if (sp.behave === 'duck') this.ducks(g, dt);
        else if (sp.behave === 'herd' || (sp.behave === 'wild' && !sp.predator && !sp.bear)) {
            // the herd's middle wanders slowly; the members graze round it
            if (g.t <= 0) {
                g.t = 8 + Math.random() * 16;
                const h = g.home;
                if (h.hx !== undefined) { g.tx = h.x + (Math.random() * 2 - 1) * h.hx * 0.7; g.tz = h.z + (Math.random() * 2 - 1) * h.hz * 0.7; }
                else {
                    let ok = false;
                    for (let k = 0; k < 4 && !ok; k++) {
                        const ang = Math.random() * TAU, r = Math.sqrt(Math.random()) * h.r;
                        g.tx = h.x + Math.cos(ang) * r; g.tz = h.z + Math.sin(ang) * r;
                        // deer and boar cross the road now and then: aim for the far side of one near
                        if (sp.wild && Math.random() < 0.3) {
                            const nr = this.plan.nearestRoad(m0.x, m0.z, 50);
                            if (nr) { g.tx = nr.x * 2 - m0.x + (Math.random() - 0.5) * 10; g.tz = nr.z * 2 - m0.z + (Math.random() - 0.5) * 10; }
                        }
                        ok = this.world.groundAt(g.tx, g.tz) > this.world.waterLevelAt(g.tx, g.tz) + 0.3;
                    }
                    if (!ok) { g.tx = m0.x; g.tz = m0.z; }
                }
            }
            if (g.threat && g.threat.k > 0.4) g.scared = sp.wild ? 6 + Math.random() * 6 : 3 + Math.random() * 2;
            const n = g.members.length;
            let sx = 0, sz = 0;
            for (const a of g.members) { sx += a.x; sz += a.z; }
            g.cx = sx / n; g.cz = sz / n;
        }
    }

    // pigeons, gulls, songbirds: on the ground pecking, off together when startled, round
    // and round, down again somewhere in their place
    flock(g, dt, game) {
        const sp = g.sp, h = g.home;
        const th = g.threat;
        const sea = g.role === 'sea';
        if (sea && g.mode === 'ground') g.mode = 'fly';
        if (g.mode === 'ground') {
            // cars going by close, the player walking through, a shot: off they go
            if (th && (th.k > 0.55 || th.shot)) this.burst(g, th, game);
            else if (g.t <= 0) {
                g.t = 6 + Math.random() * 20;
                if (Math.random() < (sp.key === 'gull' ? 0.45 : sp.small ? 0.35 : 0.12) && this.rain < 0.4) this.burst(g, null, game);
            }
        } else if (g.mode === 'burst') {
            if (g.t <= 0) { g.mode = 'fly'; g.t = (sea ? 30 : sp.key === 'gull' ? 14 : 6) + Math.random() * 10; g.ang = Math.atan2(g.members[0].z - h.z, g.members[0].x - h.x); }
        } else if (g.mode === 'fly') {
            const R = sea ? h.r * 0.6 : sp.small ? 10 : sp.key === 'gull' ? 30 : 22;
            g.ang += dt * sp.fly * 0.8 / R;
            g.cx = h.x + Math.cos(g.ang) * R; g.cz = h.z + Math.sin(g.ang) * R;
            g.cy = this.world.groundAt(g.cx, g.cz) + (sea ? 6 : sp.small ? 6 : sp.key === 'gull' ? 16 : 12) + 3 * Math.sin(g.ang * 2);
            if (sea) g.cy = Math.max(g.cy, 6 + 2 * Math.sin(g.ang * 3));
            if (g.t <= 0 && !sea) {
                g.mode = 'land';
                let ok = false;
                for (let k = 0; k < 6 && !ok; k++) {
                    const ang = Math.random() * TAU, r = Math.sqrt(Math.random()) * h.r * 0.6;
                    g.tx = h.x + Math.cos(ang) * r; g.tz = h.z + Math.sin(ang) * r;
                    ok = this.world.groundAt(g.tx, g.tz) > this.world.waterLevelAt(g.tx, g.tz) + 0.2;
                }
                if (!ok) { g.tx = h.x; g.tz = h.z; }
                g.t = 12;
            } else if (sea && g.t <= 0) g.t = 30;
        } else if (g.mode === 'land') {
            let down = 0;
            for (const a of g.members) if (!a.flying) down++;
            if (down >= g.members.length || g.t <= 0) { g.mode = 'ground'; g.t = 10 + Math.random() * 25; for (const a of g.members) { a.flying = false; a.state = 'idle'; } }
            if (th && th.k > 0.6) this.burst(g, th, game);
        }
    }
    burst(g, th, game) {
        g.mode = 'burst'; g.t = 1.3;
        const P = this.P;
        for (const a of g.members) {
            if (a.dead) continue;
            let dx = a.x - (th ? th.x : a.x - Math.sin(a.yaw)), dz = a.z - (th ? th.z : a.z - Math.cos(a.yaw));
            const l = Math.hypot(dx, dz) || 1;
            dx /= l; dz /= l;
            const ang = (Math.random() - 0.5) * 1.6;
            const c = Math.cos(ang), s = Math.sin(ang);
            const sp = a.sp.fly * (0.5 + Math.random() * 0.3);
            a.vx = (dx * c - dz * s) * sp; a.vz = (dx * s + dz * c) * sp; a.vy = 3.5 + Math.random() * 2.5;
            a.flying = true; a.state = 'burst'; a.t = 0.3 + Math.random() * 0.4;
        }
        // pigeons clap their wings as they go
        if (g.sp.key === 'pigeon' || g.sp.key === 'gull' || g.sp.key === 'songbird') this.call(g.members[0], g.sp.key === 'pigeon' ? 'wings' : g.sp.key === 'gull' ? 'gull' : 'wings', 1);
        void P; void game;
    }
    ducks(g, dt) {
        const th = g.threat, h = g.home;
        if (g.mode === 'ground' && th && (th.shot || th.k > 0.7)) {
            g.mode = 'fly'; g.t = 5 + Math.random() * 3;
            // somewhere else on the water
            for (let k = 0; k < 8; k++) {
                const ang = Math.random() * TAU, r = 40 + Math.random() * 80;
                const x = h.x + Math.cos(ang) * r, z = h.z + Math.sin(ang) * r;
                if (this.world.groundAt(x, z) < this.world.waterLevelAt(x, z) - 0.3 || g.role === 'grass') { g.tx = x; g.tz = z; break; }
            }
            for (const a of g.members) { a.flying = true; a.state = 'fly'; a.vy = 4; this.call(a, 'quack', 0.8); }
        } else if (g.mode === 'fly') {
            if (g.t <= 0) { g.mode = 'land'; g.t = 8; }
        } else if (g.mode === 'land') {
            let down = 0;
            for (const a of g.members) if (!a.flying) down++;
            if (down >= g.members.length || g.t <= 0) { g.mode = 'ground'; g.home = { x: g.tx, z: g.tz, r: h.r }; for (const a of g.members) { a.flying = false; a.state = 'swim'; } }
        }
    }

    // ------------------------------------------------------------------ one animal
    step(a, dt, game) {
        if (!a.sp) return;
        const sp = a.sp;
        a.bark = Math.max(0, a.bark - dt);
        a.soundT -= dt;
        if (a.dead) { this.stepDead(a, dt, game); return; }
        switch (sp.behave) {
            case 'herd': this.herd(a, dt); break;
            case 'wild': if (sp.bear) this.bear(a, dt, game); else if (sp.predator) this.predator(a, dt); else this.wild(a, dt); break;
            case 'dog': this.dog(a, dt, game); break;
            case 'cat': this.cat(a, dt); break;
            case 'squirrel': this.squirrel(a, dt); break;
            case 'rat': this.rat(a, dt); break;
            case 'chicken': this.chicken(a, dt); break;
            case 'flock': this.flyer(a, dt); break;
            case 'duck': this.duck(a, dt); break;
            case 'raptor': this.raptor(a, dt); break;
            case 'owl': this.owl(a, dt); break;
            case 'bat': this.bat(a, dt); break;
            case 'pelican': this.pelican(a, dt); break;
            case 'fish': this.fish(a, dt); break;
            case 'dolphin': this.dolphin(a, dt); break;
            default: this.florida.step(a, dt, game);
        }
        if (sp.plan === 'quad') this.gaitAnim(a, dt);
        // calls now and then, when someone is near enough to hear
        if (sp.sound && sp.every && a.soundT <= 0) {
            a.soundT = sp.every * (0.5 + Math.random());
            if (a.group && a.group.d2 < 90 * 90 && (a.group.lastCall || 0) < this.time - 2) { a.group.lastCall = this.time; this.call(a, sp.sound, 0.7); }
        }
    }

    // turn towards (tx, tz) and go at speed spd; returns the distance left
    steer(a, tx, tz, spd, dt, turn = 3) {
        const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
        if (d < 0.08) { a.speed = Math.max(0, a.speed - dt * 6); return d; }
        const want = Math.atan2(dx, dz);
        a.yaw += clamp(wrapAngle(want - a.yaw), -turn * dt, turn * dt);
        const target = Math.min(spd, d * 2.5);
        a.speed += clamp(target - a.speed, -8 * dt, (spd > 4 ? 7 : 3) * dt);
        this.advance(a, dt);
        return d;
    }
    advance(a, dt) {
        if (a.speed <= 0) return;
        const nx = a.x + Math.sin(a.yaw) * a.speed * dt, nz = a.z + Math.cos(a.yaw) * a.speed * dt;
        // not into the water (land animals)
        if (a.sp.plan === 'quad' && !a.sp.aquatic && this.world.groundAt(nx, nz) < this.world.waterLevelAt(nx, nz) + (this.plan.swampAt && this.plan.swampAt(nx, nz) > 0.5 ? -0.25 : 0.15)) { a.speed = 0; a.yaw += Math.PI * 0.5; return; }
        a.x = nx; a.z = nz;
        const g = a.group;
        if (g && g.home.hx !== undefined) {
            const h = g.home;
            a.x = clamp(a.x, h.x - h.hx, h.x + h.hx); a.z = clamp(a.z, h.z - h.hz, h.z + h.hz);
        }
        // walls, fences and kerbs of buildings round the player (dogs stay in their gardens)
        if (g && g.d2 < 60 * 60 && a.sp.plan === 'quad') {
            const cols = this.world.colliders.query(a.x, a.z, a.rad + 0.6);
            for (const c of cols) {
                if (c.y1 < a.y + 0.2 || c.y0 > a.y + a.cy) continue;
                if (circleVs(c, a.x, a.z, Math.min(0.6, a.rad + 0.1), hit)) { a.x += hit.nx * hit.depth; a.z += hit.nz * hit.depth; }
            }
        }
        if (!a.perch) this.ground(a);
    }
    ground(a) {
        a.y = this.world.groundAt(a.x, a.z, a.y + 1.5);
        if (a.big && a.group && a.group.d2 < 90 * 90) {
            const l = a.len * 0.45, fx = Math.sin(a.yaw) * l, fz = Math.cos(a.yaw) * l;
            const hf = this.world.groundAt(a.x + fx, a.z + fz, a.y + 1.5), hb = this.world.groundAt(a.x - fx, a.z - fz, a.y + 1.5);
            a.pitch = -Math.atan2(hf - hb, l * 2) * 0.9;
        } else a.pitch = 0;
    }

    // legs: the gait from the speed, the stride from the leg's length, the phase from the
    // distance walked (feet that do not slide)
    gaitAnim(a, dt) {
        const sp = a.sp, v = a.speed;
        let gait = 0, amp;
        if (sp.runGait === 3) { gait = v > 0.05 ? 3 : 0; amp = clamp(v / Math.max(0.3, sp.run * 0.35), 0, 1); }
        else {
            if (v > sp.walk * 3.4 && sp.runGait === 2) gait = 2;
            else if (v > sp.walk * 1.7) gait = 1;
            amp = gait === 0 ? clamp(v / sp.walk, 0, 1) : 1;
        }
        if (gait !== a.gait && a.amp > 0.2) a.amp = Math.max(0.2, a.amp - dt * 3);
        a.gait = gait;
        a.amp += clamp(amp - a.amp, -dt * 4, dt * 4);
        const stride = strideOf(a.legLen, gait, a.amp);
        a.phase = (a.phase + v / stride * TAU * dt) % (TAU * 1000);
        // tail and head
        a.wag = Math.max(0, a.wag - dt * 0.3);
        a.a0 = a.wag > 0 ? Math.sin(this.time * 13 + a.phase * 0.1) * 0.6 * Math.min(1, a.wag) : Math.sin(this.time * 1.3 + a.x) * 0.12;
        a.a3 = a.bark > 0 ? Math.max(0, Math.sin(a.bark * 25)) : 0;
    }
    // where the player is, as a yaw for the head (clamped to what a neck can do)
    lookAt(a, x, z, k = 1) { a.a1 = clamp(wrapAngle(Math.atan2(x - a.x, z - a.z) - a.yaw), -1.1, 1.1) * k; }

    awayFrom(a, th, dist) {
        let dx = a.x - th.x, dz = a.z - th.z;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        // a little to one side, as a frightened animal does
        const s = a.side || (a.side = Math.random() < 0.5 ? -1 : 1);
        a.tx = a.x + (dx - dz * 0.3 * s) * dist; a.tz = a.z + (dz + dx * 0.3 * s) * dist;
    }

    // farm animals: graze round the herd's middle; lie down at night and in heavy rain; run
    // to the far side of the field when frightened (the fence holds them)
    herd(a, dt) {
        const g = a.group, sp = a.sp;
        a.t -= dt;
        a.a2 = 0;
        if (g.scared > 0 && g.threat) {
            if (a.state !== 'flee') { a.state = 'flee'; this.awayFrom(a, g.threat, 25); a.crouch = 0; }
            this.steer(a, a.tx, a.tz, sp.run * (0.6 + 0.4 * g.threat.k), dt, 4);
            a.head = 0.6; a.a1 = 0;
            return;
        }
        if (a.state === 'flee') { a.state = 'idle'; a.t = 1 + Math.random() * 2; }
        const night = this.night || this.rain > 0.7;
        if (a.state === 'lie') {
            a.crouch = Math.min(1, a.crouch + dt);
            a.speed = 0; a.head = 0;
            if (a.t <= 0) { a.t = 20 + Math.random() * 40; if (!night && Math.random() < 0.6) { a.state = 'idle'; } }
            return;
        }
        if (a.crouch > 0) { a.crouch = Math.max(0, a.crouch - dt * 1.2); a.speed = 0; return; }
        // someone close and on foot: look at them
        const P = this.P, d2 = (P.x - a.x) ** 2 + (P.z - a.z) ** 2;
        if (this.pFoot && d2 < 15 * 15 && a.state !== 'walk') { this.lookAt(a, P.x, P.z); a.head = Math.max(a.head - dt, 0.2); } else a.a1 *= 0.95;
        if (a.state === 'walk') {
            const d = this.steer(a, a.tx, a.tz, sp.walk * (a.trot ? 2.4 : 1), dt, 2);
            a.head = a.trot ? 0.3 : 0;
            if (d < 0.6 || a.t <= 0) { a.state = 'graze'; a.t = 4 + Math.random() * 12; }
            return;
        }
        a.speed = Math.max(0, a.speed - dt * 3);
        a.head += ((a.state === 'graze' ? -1 : 0) - a.head) * Math.min(1, dt * 2);
        if (a.t <= 0) {
            const r = Math.random();
            if (night && sp.key !== 'horse' && r < 0.5) { a.state = 'lie'; a.t = 30 + Math.random() * 60; return; }
            if (r < 0.55) {
                a.state = 'walk'; a.t = 12;
                const spread = 3 + g.members.length * 0.7;
                a.tx = g.tx + (Math.random() - 0.5) * spread * 2; a.tz = g.tz + (Math.random() - 0.5) * spread * 2;
                a.trot = sp.key === 'horse' && Math.random() < 0.15;
            } else { a.state = r < 0.85 ? 'graze' : 'idle'; a.t = 3 + Math.random() * 10; }
        }
    }

    // deer, boar, rabbits: browse and wander as a group, rest (deer by day), look up at a
    // noise, then bolt; come back slowly
    wild(a, dt) {
        const g = a.group, sp = a.sp;
        a.t -= dt;
        a.a2 = 0;
        const th = g.threat;
        if (g.scared > 0 && th) {
            if (a.state !== 'flee') {
                // a moment's look first, unless it was close or a shot
                if (a.state !== 'alert' && !th.shot && th.k < 0.7 && sp.key === 'deer') { a.state = 'alert'; a.t = 0.6 + Math.random() * 0.8; a.crouch = 0; }
                if (a.state === 'alert' && a.t > 0) { a.speed = Math.max(0, a.speed - dt * 6); a.head = 1; this.lookAt(a, th.x, th.z); return; }
                a.state = 'flee'; this.awayFrom(a, th, sp.key === 'rabbit' ? 18 : 70); a.crouch = 0; a.a1 = 0;
                if (sp.key === 'deer' && Math.random() < 0.3) this.call(a, 'snort', 0.6);
            }
            // a rabbit zigzags
            if (sp.key === 'rabbit' && Math.random() < dt * 2) { a.tx += (Math.random() - 0.5) * 8; a.tz += (Math.random() - 0.5) * 8; }
            const d = this.steer(a, a.tx, a.tz, sp.run * (a.hurt > 0 ? 0.55 : 1), dt, 5);
            a.head = 0.4;
            if (d < 2) this.awayFrom(a, th, 40);
            return;
        }
        if (a.state === 'flee') { a.state = sp.key === 'rabbit' ? 'freeze' : 'walk'; a.t = 2 + Math.random() * 3; a.tx = g.tx; a.tz = g.tz; }
        if (a.state === 'freeze') { a.speed = 0; a.head = 0.6; if (a.t <= 0) { a.state = 'idle'; } return; }
        if (a.state === 'rest') {
            a.crouch = Math.min(1, a.crouch + dt); a.speed = 0; a.head = 0;
            if (a.t <= 0) { a.t = 20 + Math.random() * 40; if (sp.active(this.game.hour, this.rain) > 0.6 || Math.random() < 0.3) a.state = 'idle'; }
            return;
        }
        if (a.crouch > 0) { a.crouch = Math.max(0, a.crouch - dt * 1.4); a.speed = 0; return; }
        if (a.state === 'walk') {
            const d = this.steer(a, a.tx, a.tz, sp.walk * (sp.key === 'rabbit' ? 1.6 : 1), dt, 2.2);
            a.head = 0;
            if (d < 1 || a.t <= 0) { a.state = 'graze'; a.t = 3 + Math.random() * 9; }
            return;
        }
        a.speed = Math.max(0, a.speed - dt * 3);
        a.head += ((a.state === 'graze' ? -1 : 0.2) - a.head) * Math.min(1, dt * 2);
        a.a1 *= 0.95;
        if (a.t <= 0) {
            const r = Math.random();
            if (sp.key === 'deer' && sp.active(this.game.hour, this.rain) < 0.5 && r < 0.25) { a.state = 'rest'; a.t = 30 + Math.random() * 60; return; }
            if (r < 0.5) {
                a.state = 'walk'; a.t = 15;
                const spread = sp.key === 'rabbit' ? 5 : 4 + g.members.length;
                a.tx = g.tx + (Math.random() - 0.5) * spread * 2; a.tz = g.tz + (Math.random() - 0.5) * spread * 2;
                if (sp.key === 'rabbit') { a.tx = a.x + (Math.random() - 0.5) * 6; a.tz = a.z + (Math.random() - 0.5) * 6; }
            } else { a.state = r < 0.85 ? 'graze' : 'idle'; a.t = 2 + Math.random() * 8; }
        }
    }

    // foxes and coyotes: wander their range; stalk a rabbit, a chicken or a squirrel that
    // is near (low and slow), then a dash; a catch carries it off out of sight
    predator(a, dt) {
        const g = a.group, sp = a.sp;
        a.t -= dt;
        a.a2 = 0;
        const th = g.threat;
        if (th && th.k > 0.35) {
            if (a.state !== 'flee') { a.state = 'flee'; this.awayFrom(a, th, 60); a.prey = null; a.crouch = 0; }
            this.steer(a, a.tx, a.tz, sp.run, dt, 4);
            a.head = 0.3;
            return;
        }
        if (a.state === 'flee') { a.state = 'idle'; a.t = 2; }
        if (a.state === 'stalk' || a.state === 'chase') {
            const p = a.prey;
            if (!p || !p.sp || p.dead) { a.state = 'idle'; a.prey = null; a.crouch = 0; a.t = 3; return; }
            const d = Math.hypot(p.x - a.x, p.z - a.z);
            if (a.state === 'stalk') {
                a.crouch = Math.min(0.45, a.crouch + dt);
                a.head = 0.1;
                this.steer(a, p.x, p.z, sp.walk * 0.45, dt, 2);
                if (d < 7 || a.t <= 0) { a.state = 'chase'; a.t = 5; a.crouch = 0; }
            } else {
                this.steer(a, p.x, p.z, sp.run, dt, 6);
                // the prey runs
                if (p.group && p.group.scared < 1) { p.group.scared = 4; p.group.threat = { x: a.x, z: a.z, k: 1 }; }
                if (d < 0.8) { this.dropCaught(p); a.prey = null; a.state = 'walk'; a.t = 20; this.awayFrom(a, { x: this.P.x, z: this.P.z }, 80); }
                else if (a.t <= 0) { a.state = 'idle'; a.prey = null; a.t = 6; }
            }
            return;
        }
        if (a.state === 'walk') {
            const d = this.steer(a, a.tx, a.tz, sp.walk, dt, 2);
            a.head = Math.sin(this.time * 0.7 + a.x) * 0.3 - 0.2;
            if (d < 1.5 || a.t <= 0) { a.state = 'idle'; a.t = 2 + Math.random() * 5; }
            return;
        }
        a.speed = Math.max(0, a.speed - dt * 3);
        a.head *= 0.95;
        if (a.t <= 0) {
            // anything small to hunt?
            let best = null, bd = 28 * 28;
            for (const b of this.list) {
                if (b.dead || b === a || !b.sp || (b.sp.key !== 'rabbit' && b.sp.key !== 'chicken' && b.sp.key !== 'squirrel' && b.sp.key !== 'rat') || b.state === 'up') continue;
                const d2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2;
                if (d2 < bd) { bd = d2; best = b; }
            }
            if (best && Math.random() < 0.7) { a.prey = best; a.state = 'stalk'; a.t = 14; return; }
            a.state = 'walk'; a.t = 25;
            const h = g.home, ang = Math.random() * TAU, r = Math.sqrt(Math.random()) * h.r;
            a.tx = h.x + Math.cos(ang) * r; a.tz = h.z + Math.sin(ang) * r;
        }
    }
    // a predator's catch: gone into the brush (nothing to see)
    dropCaught(p) {
        const g = p.group;
        this.remove(p);
        if (g && !g.members.length) this.dropGroup(g);
    }

    // black bears: amble through deep forest; too close on foot, or hurt, and one charges,
    // swipes once or twice and then makes off
    bear(a, dt, game) {
        const g = a.group, sp = a.sp, P = this.P;
        a.t -= dt; a.swipeT -= dt;
        a.a2 = 0;
        const d = Math.hypot(P.x - a.x, P.z - a.z);
        if (a.state !== 'charge' && a.state !== 'flee' && this.pFoot && (d < 7 || (a.hurt > 0 && d < 40))) { a.state = 'charge'; a.t = 5; this.call(a, 'growl', 1); }
        if (this.pCar && this.pCar.speed > 4 && d < 20 && a.state !== 'charge') { a.state = 'flee'; this.awayFrom(a, P, 60); a.t = 8; }
        if (a.state === 'charge') {
            this.steer(a, P.x, P.z, sp.run * 0.8, dt, 4);
            a.head = 0.2;
            if (d < 1.9 && a.swipeT <= 0 && game.weapons && !game.weapons.down) {
                a.swipeT = 1.6; a.bark = 0.4;
                game.weapons.damagePlayer(14, a.x, a.z);
                if (game.rig) game.rig.addShake(0.3);
            }
            if (a.t <= 0 || !this.pFoot) { a.state = 'flee'; this.awayFrom(a, P, 70); a.t = 10; a.hurt = 0; }
            return;
        }
        if (a.state === 'flee') { this.steer(a, a.tx, a.tz, sp.run * 0.7, dt, 3); if (a.t <= 0) a.state = 'idle'; return; }
        if (a.state === 'walk') {
            const dd = this.steer(a, a.tx, a.tz, sp.walk, dt, 1.5);
            a.head = -0.3 + 0.3 * Math.sin(this.time * 0.5);
            if (dd < 2 || a.t <= 0) { a.state = 'idle'; a.t = 4 + Math.random() * 10; }
            return;
        }
        a.speed = Math.max(0, a.speed - dt * 2);
        a.head += (-0.8 - a.head) * Math.min(1, dt);
        if (a.t <= 0) {
            a.state = 'walk'; a.t = 40;
            const h = g.home, ang = Math.random() * TAU, r = Math.sqrt(Math.random()) * h.r;
            a.tx = h.x + Math.cos(ang) * r; a.tz = h.z + Math.sin(ang) * r;
        }
    }

    // dogs: in a garden (bark at the fence), on a farm (chase a running stranger off),
    // strays, and dogs on leads
    dog(a, dt, game) {
        const g = a.group, sp = a.sp, P = this.P;
        a.t -= dt;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        if (a.role === 'walked') { this.walkedDog(a, dt, dP); return; }
        const h = g.home;
        const fromHome = Math.hypot(P.x - h.x, P.z - h.z);
        // gunfire: off and away (and back later)
        if (g.threat && g.threat.shot && a.state !== 'flee') { a.state = 'flee'; this.awayFrom(a, g.threat, 30); a.t = 6; }
        if (a.state === 'flee') { this.steer(a, a.tx, a.tz, sp.run, dt, 5); a.a2 = 0; if (a.t <= 0) a.state = 'idle'; return; }
        const stranger = this.pFoot && dP < (a.role === 'garden' ? 14 : 22);
        if (stranger && a.state !== 'chase') {
            if (a.role === 'garden') {
                // to the side of the garden nearest the stranger, barking
                const l = Math.max(1, fromHome);
                const tx = h.x + (P.x - h.x) / l * Math.min(h.r, l), tz = h.z + (P.z - h.z) / l * Math.min(h.r, l);
                this.steer(a, tx, tz, sp.run * 0.6, dt, 5);
                this.barkAt(a, P);
                a.a2 = 0; a.crouch = 0;
                return;
            }
            if (this.pRun || dP < 9) { a.state = 'chase'; a.t = 10; a.crouch = 0; a.a2 = 0; }
        }
        if (a.state === 'chase') {
            if (dP > 2.4) this.steer(a, P.x, P.z, sp.run * (this.pRun ? 0.95 : 0.6), dt, 6);
            else { a.speed = Math.max(0, a.speed - dt * 8); a.yaw += clamp(wrapAngle(Math.atan2(P.x - a.x, P.z - a.z) - a.yaw), -dt * 6, dt * 6); }
            this.barkAt(a, P);
            if (a.t <= 0 || fromHome > (a.role === 'farm' ? 40 : 50) || !this.pFoot) { a.state = 'walk'; a.tx = h.x; a.tz = h.z; a.t = 15; }
            return;
        }
        if (a.state === 'walk') {
            const d = this.steer(a, a.tx, a.tz, sp.walk * 1.4, dt, 3);
            a.head = -0.2; a.a2 = 0;
            if (d < 0.8 || a.t <= 0) { a.state = Math.random() < 0.5 ? 'sit' : 'idle'; a.t = 4 + Math.random() * 12; }
            return;
        }
        a.speed = Math.max(0, a.speed - dt * 4);
        a.a2 += ((a.state === 'sit' ? 1 : 0) - a.a2) * Math.min(1, dt * 3);
        a.crouch += ((a.state === 'lie' ? 1 : 0) - a.crouch) * Math.min(1, dt * 2);
        a.head += ((a.state === 'sniff' ? -0.8 : 0.1) - a.head) * Math.min(1, dt * 3);
        if (this.pFoot && dP < 10) { this.lookAt(a, P.x, P.z); a.wag = 1; } else a.a1 *= 0.95;
        if (a.t <= 0) {
            const r = Math.random();
            if (r < 0.45) {
                a.state = 'walk'; a.t = 12;
                const ang = Math.random() * TAU, rr = Math.sqrt(Math.random()) * h.r;
                a.tx = h.x + Math.cos(ang) * rr; a.tz = h.z + Math.sin(ang) * rr;
            } else { a.state = r < 0.65 ? 'sniff' : r < 0.85 ? 'sit' : 'lie'; a.t = 3 + Math.random() * 10; }
        }
    }
    barkAt(a, P) {
        this.lookAt(a, P.x, P.z, 0.5);
        a.head = 0.5;
        if (a.bark <= 0 && Math.random() < 0.08) { a.bark = 0.35; this.call(a, 'bark', 1); }
    }
    walkedDog(a, dt, dP) {
        const o = a.owner, sp = a.sp;
        if (!o || o.gone || o.mode === 'dead') {
            // the person is gone: so is the dog, once nobody sees it
            a.role = 'stray'; a.group.role = 'stray'; a.group.home = { x: a.x, z: a.z, r: 25 }; a.group.retire = true;
            if (o) { o.dog = null; this.walked--; } a.owner = null;
            return;
        }
        const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), rx = -fz, rz = fx;
        const tx = o.x + rx * 0.75 - fx * 0.7, tz = o.z + rz * 0.75 - fz * 0.7;
        const d = Math.hypot(tx - a.x, tz - a.z);
        const fleeing = o.mode === 'flee';
        const oSpeed = o.cur || 0;
        if (a.state === 'sniff') {
            a.speed = Math.max(0, a.speed - dt * 6); a.head = -0.9; a.a2 = 0;
            if (a.t <= 0 || d > 1.7) a.state = 'follow';
        } else if (oSpeed < 0.2 && d < 1.2) {
            a.speed = Math.max(0, a.speed - dt * 5);
            a.a2 = Math.min(1, a.a2 + dt * 2);
            a.yaw += clamp(wrapAngle(o.yaw - a.yaw), -dt * 2, dt * 2);
        } else {
            a.a2 = Math.max(0, a.a2 - dt * 4);
            if (a.a2 < 0.2) this.steer(a, tx, tz, Math.min(sp.run, Math.max(sp.walk * 0.6, oSpeed * 1.1 + d * 1.6) * (fleeing ? 1.5 : 1)), dt, 6);
            a.head = Math.sin(this.time * 0.9 + a.phase * 0.05) * 0.2 - 0.15;
            if (!fleeing && oSpeed > 0.3 && Math.random() < dt * 0.15 && d < 1.2) { a.state = 'sniff'; a.t = 0.8 + Math.random() * 1.2; }
        }
        // the lead holds it
        const hx = o.x + rx * 0.3, hz = o.z + rz * 0.3;
        const ld = Math.hypot(a.x - hx, a.z - hz);
        if (ld > 2.4) { a.x = hx + (a.x - hx) / ld * 2.4; a.z = hz + (a.z - hz) / ld * 2.4; this.ground(a); }
        a.wag = 0.6;
        if (this.pRun && dP < 7) this.barkAt(a, this.P);
    }

    // cats: sit on a fence or a porch, wash, wander a little, flee from someone close
    cat(a, dt) {
        const g = a.group, sp = a.sp, P = this.P;
        a.t -= dt;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        if ((this.pFoot && dP < (this.pRun ? 8 : 4)) || (g.threat && g.threat.shot) || (this.pCar && dP < 6)) {
            if (a.state !== 'flee') { a.state = 'flee'; a.perch = null; a.a2 = 0; this.awayFrom(a, P, 16); a.t = 4; }
        }
        if (a.state === 'flee') {
            // off the fence first
            const gy = this.world.groundAt(a.x, a.z);
            if (a.y > gy + 0.05) a.y = Math.max(gy, a.y - dt * 6);
            this.steer(a, a.tx, a.tz, sp.run, dt, 6);
            if (a.t <= 0) { a.state = 'walk'; a.t = 20; a.tx = g.home.x; a.tz = g.home.z; }
            return;
        }
        if (a.state === 'sit' || a.state === 'groom') {
            a.speed = 0; a.a2 = Math.min(1, a.a2 + dt * 2);
            a.head = a.state === 'groom' ? -0.6 + 0.2 * Math.sin(this.time * 6) : 0.2;
            if (dP < 15) this.lookAt(a, P.x, P.z); else a.a1 *= 0.97;
            if (a.t <= 0) { a.state = a.state === 'sit' && Math.random() < 0.4 ? 'groom' : 'sit'; a.t = 5 + Math.random() * 15; if (!a.perch && Math.random() < 0.3) { a.state = 'walk'; a.t = 12; const h = g.home, ang = Math.random() * TAU; a.tx = h.x + Math.cos(ang) * h.r * 0.6; a.tz = h.z + Math.sin(ang) * h.r * 0.6; } }
            return;
        }
        a.a2 = Math.max(0, a.a2 - dt * 3);
        const d = this.steer(a, a.tx, a.tz, sp.walk, dt, 3);
        a.head = 0;
        if (d < 0.5 || a.t <= 0) {
            a.state = 'sit'; a.t = 10 + Math.random() * 20;
            const h = g.home;
            // back up on the fence
            if (h.perchY !== null && h.perchY !== undefined && Math.hypot(a.x - h.x, a.z - h.z) < 3) { a.y = h.perchY; a.perch = { x: a.x, y: a.y, z: a.z }; a.yaw = h.along; }
        }
    }

    // squirrels: forage round the foot of their tree, up the trunk when anything comes near
    onTrunk(a, h) {
        const t = a.tree;
        const ang = a.trunkA === undefined ? (a.trunkA = Math.random() * TAU) : a.trunkA;
        const r = 0.22 * (t.s || 1);
        a.x = t.x + Math.cos(ang) * r; a.z = t.z + Math.sin(ang) * r;
        a.yaw = Math.atan2(t.x - a.x, t.z - a.z);
        a.y = (t.y || this.world.groundAt(t.x, t.z)) + h;
        a.pitch = -1.45;
        a.perch = { x: a.x, y: a.y, z: a.z };
    }
    squirrel(a, dt) {
        const g = a.group, sp = a.sp, P = this.P;
        a.t -= dt;
        a.a2 = 0;
        const t = a.tree || g.home.tree;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        const danger = (this.pFoot && dP < (this.pRun ? 10 : 6)) || (g.threat && g.threat.k > 0.5);
        if (a.state === 'up') {
            a.speed = 0; a.amp = 0;
            if (a.t <= 0 && !danger) { a.state = 'down'; a.climb = a.y - (t.y || 0); }
            return;
        }
        if (a.state === 'climb' || a.state === 'down') {
            a.tree = t;
            const base = t.y !== undefined ? t.y : this.world.groundAt(t.x, t.z);
            const h0 = a.y - base;
            const goal = a.state === 'climb' ? (a.goal || 3.5) : 0;
            const nh = h0 + Math.sign(goal - h0) * dt * 2.2;
            this.onTrunk(a, Math.abs(goal - h0) < dt * 2.2 ? goal : nh);
            a.speed = 2.2; a.gait = 3; a.amp = 1; a.phase += dt * 18;
            if (Math.abs(goal - h0) < dt * 2.3) {
                if (a.state === 'climb') { a.state = 'up'; a.t = 5 + Math.random() * 12; }
                else { a.state = 'idle'; a.pitch = 0; a.perch = null; a.yaw += Math.PI; a.t = 2; a.x += Math.sin(a.yaw) * 0.4; a.z += Math.cos(a.yaw) * 0.4; this.ground(a); }
            }
            return;
        }
        if (danger && t) {
            // to the tree
            a.tree = t;
            const d = this.steer(a, t.x, t.z, sp.run, dt, 8);
            if (d < 0.6) { a.state = 'climb'; a.goal = 2.5 + Math.random() * 2.5; a.trunkA = Math.atan2(a.z - t.z, a.x - t.x); }
            return;
        }
        if (a.state === 'walk') {
            const d = this.steer(a, a.tx, a.tz, sp.walk * 1.5, dt, 5);
            if (d < 0.3 || a.t <= 0) { a.state = 'forage'; a.t = 1 + Math.random() * 4; }
            return;
        }
        a.speed = Math.max(0, a.speed - dt * 6);
        a.head = a.state === 'forage' ? -0.8 : 0.4;
        if (a.t <= 0) {
            if (t && Math.random() < 0.15) { a.state = 'climb'; a.tree = t; a.goal = 2 + Math.random() * 3; this.steer(a, t.x, t.z, sp.walk, dt); a.trunkA = Math.random() * TAU; return; }
            a.state = 'walk'; a.t = 5;
            const h = g.home, ang = Math.random() * TAU, rr = 1 + Math.random() * h.r;
            a.tx = h.x + Math.cos(ang) * rr; a.tz = h.z + Math.sin(ang) * rr;
        }
    }

    // rats: along the walls in the dark, a dash, a stop, gone from anyone near
    rat(a, dt) {
        const g = a.group, sp = a.sp, P = this.P;
        a.t -= dt;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        if ((dP < sp.flee && (this.pFoot || this.pCar)) || (g.threat && g.threat.k > 0.5)) {
            if (a.state !== 'flee') { a.state = 'flee'; this.awayFrom(a, P, 14); a.t = 3; }
        }
        if (a.state === 'flee' || a.state === 'walk') {
            const d = this.steer(a, a.tx, a.tz, a.state === 'flee' ? sp.run : sp.run * 0.6, dt, 7);
            if (d < 0.3 || a.t <= 0) { a.state = 'idle'; a.t = 0.5 + Math.random() * 2.5; }
            return;
        }
        a.speed = Math.max(0, a.speed - dt * 8);
        a.head = -0.5 + 0.4 * Math.sin(this.time * 7 + a.x);
        if (a.t <= 0) {
            a.state = 'walk'; a.t = 4;
            const h = g.home, ang = Math.random() * TAU, rr = Math.random() * h.r;
            a.tx = h.x + Math.cos(ang) * rr; a.tz = h.z + Math.sin(ang) * rr;
        }
    }

    // chickens: peck and scratch round the yard, a flapping run from anyone close
    chicken(a, dt) {
        const g = a.group, sp = a.sp, P = this.P;
        a.t -= dt;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        let scared = (this.pFoot && dP < (this.pRun ? 7 : 3.5)) || (g.threat && g.threat.shot) || (this.pCar && dP < 8);
        if (!scared) for (const b of this.preds) if (b.sp && !b.dead && Math.abs(b.x - a.x) < 8 && Math.abs(b.z - a.z) < 8) { scared = true; break; }
        if (scared && a.state !== 'flee') { a.state = 'flee'; this.awayFrom(a, g.threat && g.threat.shot ? g.threat : P, 8); a.t = 2.5; if (Math.random() < 0.4) this.call(a, 'cluck', 1); }
        if (a.state === 'flee') {
            this.birdSteer(a, a.tx, a.tz, sp.run, dt);
            a.fold = 0.35; a.amp = 1.1; a.phase += dt * sp.flap * TAU; a.head = 0.2;
            if (a.t <= 0) { a.state = 'idle'; a.t = 1; }
            this.ground(a);
            return;
        }
        a.fold = 1;
        if (a.state === 'walk') {
            const d = this.birdSteer(a, a.tx, a.tz, sp.walk, dt);
            a.amp = 0.8; a.phase += dt * 9; a.head = 0;
            this.ground(a);
            if (d < 0.3 || a.t <= 0) { a.state = 'peck'; a.t = 1 + Math.random() * 4; }
            return;
        }
        a.amp = 0;
        a.head = a.state === 'peck' ? -Math.abs(Math.sin(this.time * 7 + a.x * 3)) : 0.1;
        if (a.t <= 0) {
            a.state = Math.random() < 0.55 ? 'walk' : 'peck'; a.t = a.state === 'walk' ? 4 : 1 + Math.random() * 3;
            const h = g.home, ang = Math.random() * TAU, rr = Math.random() * h.r;
            a.tx = h.x + Math.cos(ang) * rr; a.tz = h.z + Math.sin(ang) * rr;
        }
    }
    birdSteer(a, tx, tz, spd, dt) {
        const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
        if (d < 0.05) { a.speed = 0; return d; }
        a.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - a.yaw), -dt * 6, dt * 6);
        a.speed = Math.min(spd, d * 3);
        a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt;
        return d;
    }

    // a bird of a flock (pigeons, gulls, songbirds)
    flyer(a, dt) {
        const g = a.group, sp = a.sp;
        a.t -= dt;
        if (g.mode === 'ground' && !a.flying) {
            a.fold = 1; a.a2 = 0; a.a3 = 0; a.pitch = 0; a.roll = 0;
            if (a.state === 'walk') {
                const d = this.birdSteer(a, a.tx, a.tz, sp.walk, dt);
                a.amp = 0.9; a.phase += dt * (sp.small ? 16 : 10); a.head = 0.1;
                this.ground(a);
                if (d < 0.15 || a.t <= 0) { a.state = 'peck'; a.t = 0.6 + Math.random() * 2.5; }
            } else {
                a.amp = 0;
                a.head = a.state === 'peck' ? -Math.abs(Math.sin(this.time * (sp.small ? 9 : 5) + a.ox * 7)) : 0.1;
                a.a1 = a.state === 'look' ? Math.sin(this.time * 2 + a.oz) * 0.8 : a.a1 * 0.9;
                if (a.t <= 0) {
                    a.state = Math.random() < 0.5 ? 'walk' : Math.random() < 0.6 ? 'peck' : 'look'; a.t = a.state === 'walk' ? 3 : 1 + Math.random() * 3;
                    const ang = Math.random() * TAU, rr = Math.random() * Math.min(g.home.r, 8);
                    a.tx = g.cx + a.ox * 0.6 + Math.cos(ang) * rr; a.tz = g.cz + a.oz * 0.6 + Math.sin(ang) * rr;
                    if (g.tx !== undefined && g.mode === 'ground' && Math.hypot(a.x - g.home.x, a.z - g.home.z) > g.home.r) { a.tx = g.home.x; a.tz = g.home.z; }
                }
            }
            return;
        }
        // in the air
        a.fold = Math.max(0, a.fold - dt * 5);
        a.a2 = Math.min(1, a.a2 + dt * 4);
        if (g.mode === 'burst' || a.state === 'burst') {
            a.vy -= 3 * dt;
            a.x += a.vx * dt; a.z += a.vz * dt; a.y += a.vy * dt;
            a.yaw = Math.atan2(a.vx, a.vz);
            a.amp = 1.25; a.phase += dt * sp.flap * 1.4 * TAU; a.a3 = 0; a.pitch = -0.4;
            if (g.mode !== 'burst') a.state = 'fly';
            return;
        }
        if (g.mode === 'fly') {
            const tx = g.cx + a.ox, tz = g.cz + a.oz, ty = g.cy + a.oy;
            this.flyTo(a, tx, ty, tz, sp.fly, dt);
            return;
        }
        if (g.mode === 'land') {
            const tx = g.tx + a.ox * 0.6, tz = g.tz + a.oz * 0.6;
            const gy = this.world.groundAt(tx, tz);
            const d = Math.hypot(tx - a.x, tz - a.z);
            const ty = gy + Math.min(10, d * 0.4);
            this.flyTo(a, tx, ty, tz, Math.max(2.5, Math.min(sp.fly, d * 0.8)), dt);
            if (d < 0.8 && a.y - gy < 0.6) { a.flying = false; a.y = gy; a.state = 'peck'; a.t = 1 + Math.random() * 2; a.pitch = 0; a.roll = 0; a.speed = 0; }
        }
    }
    // fly towards a point: flap to climb, glide when level and going well
    flyTo(a, tx, ty, tz, spd, dt) {
        const dx = tx - a.x, dz = tz - a.z, dy = ty - a.y, d = Math.hypot(dx, dz);
        const want = Math.atan2(dx, dz);
        const turn = clamp(wrapAngle(want - a.yaw), -dt * 2.5, dt * 2.5);
        a.yaw += turn;
        a.roll += (clamp(-turn / Math.max(dt, 1e-3) * 0.25, -0.6, 0.6) - a.roll) * Math.min(1, dt * 3);
        a.speed += (Math.min(spd, d * 1.5 + 1.5) - a.speed) * Math.min(1, dt * 1.5);
        a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt;
        const vy = clamp(dy * 1.2, -4, 3.5);
        a.y += vy * dt;
        a.pitch = clamp(-vy * 0.08, -0.4, 0.4);
        const glide = a.sp.key === 'gull' || a.sp.key === 'hawk' || a.sp.key === 'pelican' ? 0.75 : a.sp.small ? 0.1 : 0.35;
        // glide in long spells, flap in short ones
        a.glideT = (a.glideT || 0) - dt;
        if (a.glideT <= 0) { a.gliding = vy < 1 && Math.random() < glide; a.glideT = a.gliding ? 1.5 + Math.random() * 3 : 0.6 + Math.random() * 1.5; }
        if (a.gliding) { a.amp += (0.04 - a.amp) * Math.min(1, dt * 4); a.a3 = 0.12; a.phase += dt * 2; }
        else { a.amp += (0.85 - a.amp) * Math.min(1, dt * 4); a.a3 = 0.05; a.phase += dt * a.sp.flap * TAU; }
        a.head = 0;
        a.flying = true;
    }

    duck(a, dt) {
        const g = a.group, sp = a.sp;
        a.t -= dt;
        if (g.mode === 'fly' || g.mode === 'land' || a.flying) {
            a.fold = Math.max(0, a.fold - dt * 5); a.a2 = 1;
            const wl = g.role === 'grass' ? this.world.groundAt(g.tx, g.tz) : this.world.waterLevelAt(g.tx, g.tz);
            if (g.mode === 'fly') this.flyTo(a, g.tx + a.ox, wl + 7, g.tz + a.oz, sp.fly, dt);
            else {
                const d = Math.hypot(g.tx + a.ox - a.x, g.tz + a.oz - a.z);
                this.flyTo(a, g.tx + a.ox, wl + Math.min(7, d * 0.3), g.tz + a.oz, Math.max(3, Math.min(sp.fly, d)), dt);
                if (d < 1 && a.y - wl < 0.5) { a.flying = false; a.y = wl; a.pitch = 0; a.roll = 0; a.fold = 1; a.a2 = 1; }
            }
            return;
        }
        a.fold = 1; a.a2 = 1; a.amp = 0;
        // paddle about; dabble now and then (tail up, head under)
        if (a.state === 'dabble') { a.head = -1; a.pitch = 0.9; a.speed = 0; if (a.t <= 0) { a.state = 'swim'; a.pitch = 0; a.t = 3; } return; }
        a.pitch = 0;
        const d = this.birdSteer(a, a.tx, a.tz, 0.5, dt);
        a.y = g.role === 'grass' ? this.world.groundAt(a.x, a.z) : this.world.waterLevelAt(a.x, a.z) + Math.sin(this.time * 2 + a.ox) * 0.02;
        a.head = 0.1;
        if (d < 0.3 || a.t <= 0) {
            if (Math.random() < 0.25 && g.role !== 'grass') { a.state = 'dabble'; a.t = 1.5 + Math.random() * 2; return; }
            a.t = 4 + Math.random() * 6;
            for (let k = 0; k < 4; k++) {
                const ang = Math.random() * TAU, rr = Math.random() * g.home.r * 0.6;
                const x = g.home.x + Math.cos(ang) * rr, z = g.home.z + Math.sin(ang) * rr;
                if (g.role === 'grass' || this.world.groundAt(x, z) < this.world.waterLevelAt(x, z) - 0.2) { a.tx = x; a.tz = z; break; }
            }
        }
    }

    // a hawk circling high over its fields, banking
    raptor(a, dt) {
        const g = a.group, h = g.home;
        a.ang = (a.ang === undefined ? Math.random() * TAU : a.ang) + dt * 10 / (h.r * 0.8);
        const R = h.r * (0.8 + 0.2 * Math.sin(this.time * 0.05 + a.ox));
        const tx = h.x + Math.cos(a.ang) * R, tz = h.z + Math.sin(a.ang) * R;
        const ty = this.world.groundAt(h.x, h.z) + 50 + 15 * Math.sin(this.time * 0.07 + a.oz);
        this.flyTo(a, tx, ty, tz, a.sp.fly, dt);
        a.fold = 0; a.a2 = 1;
    }
    // an owl on a branch at night; now and then a silent glide to another tree
    owl(a, dt) {
        const g = a.group, h = g.home;
        a.t -= dt;
        a.a2 = 1;
        if (a.state === 'perch') {
            a.fold = 1; a.amp = 0; a.speed = 0; a.pitch = 0; a.roll = 0;
            a.a1 = Math.sin(this.time * 0.4 + a.ox) * 1.2;
            if (a.perch) { a.x = a.perch.x; a.y = a.perch.y; a.z = a.perch.z; }
            if (a.t <= 0) {
                a.t = 15 + Math.random() * 30;
                const ang = Math.random() * TAU, rr = 15 + Math.random() * 40;
                a.tx = h.x + Math.cos(ang) * rr; a.tz = h.z + Math.sin(ang) * rr;
                a.ty = this.world.groundAt(a.tx, a.tz) + 6 + Math.random() * 3;
                a.state = 'fly'; a.perch = null;
            }
            return;
        }
        a.fold = Math.max(0, a.fold - dt * 4);
        const d = Math.hypot(a.tx - a.x, a.tz - a.z);
        this.flyTo(a, a.tx, a.ty + Math.min(4, d * 0.2), a.tz, a.sp.fly, dt);
        a.gliding = true; a.amp = 0.3; a.phase += dt * 3;
        if (d < 1) { a.state = 'perch'; a.perch = { x: a.x, y: a.ty, z: a.z }; a.t = 20 + Math.random() * 30; }
    }
    // bats: quick and erratic round their place at night
    bat(a, dt) {
        const h = a.group.home;
        a.t -= dt;
        if (a.t <= 0) {
            a.t = 0.4 + Math.random() * 0.8;
            const ang = Math.random() * TAU, rr = Math.random() * h.r;
            a.tx = h.x + Math.cos(ang) * rr; a.tz = h.z + Math.sin(ang) * rr;
            a.ty = this.world.groundAt(a.tx, a.tz) + 3 + Math.random() * 8;
        }
        const dx = a.tx - a.x, dz = a.tz - a.z, dy = a.ty - a.y, d = Math.hypot(dx, dz) || 1;
        a.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - a.yaw), -dt * 7, dt * 7);
        a.speed = 6;
        a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt; a.y += clamp(dy, -3, 3) * dt;
        a.fold = 0; a.amp = 1.1; a.phase += dt * a.sp.flap * TAU; a.a2 = 1; a.a3 = 0; a.roll = Math.sin(this.time * 9 + a.ox) * 0.4;
        void d;
    }
    // pelicans: a line low over the sea, a few flaps and a long glide
    pelican(a, dt) {
        const g = a.group, h = g.home;
        if (a === g.members[0]) g.ang += dt * a.sp.fly * 0.7 / h.r;
        const lead = g.members[0];
        let tx, tz, ty;
        if (a === lead) { tx = h.x + Math.cos(g.ang) * h.r; tz = h.z + Math.sin(g.ang) * h.r; ty = 3 + Math.sin(this.time * 0.3) * 1.2; }
        else {
            const k = g.members.indexOf(a);
            const bx = -Math.sin(lead.yaw), bz = -Math.cos(lead.yaw);
            tx = lead.x + bx * k * 3 + Math.cos(lead.yaw) * k * 1.5; tz = lead.z + bz * k * 3 - Math.sin(lead.yaw) * k * 1.5; ty = lead.y + 0.2 * k;
        }
        this.flyTo(a, tx, ty, tz, a.sp.fly, dt);
        a.fold = 0; a.a2 = 1;
    }
    // fish in the lake; now and then one jumps clear
    fish(a, dt) {
        const g = a.group, h = g.home;
        const wl = this.world.waterLevelAt(a.x, a.z);
        a.t -= dt;
        if (a.state === 'jump') {
            a.vy -= 9.8 * dt;
            a.x += Math.sin(a.yaw) * 2 * dt; a.z += Math.cos(a.yaw) * 2 * dt; a.y += a.vy * dt;
            a.pitch = -Math.atan2(a.vy, 2);
            a.phase += dt * 20; a.amp = 0.6;
            if (a.y < wl - 0.4 && a.vy < 0) { a.state = 'swim'; a.t = 5 + Math.random() * 20; this.call(a, 'splash', 0.5); }
            return;
        }
        a.pitch = 0;
        a.y = wl - 0.45;
        const d = this.birdSteer(a, a.tx, a.tz, 0.8, dt);
        a.phase += dt * 6; a.amp = 0.5;
        if (d < 0.5 || a.t <= 0) {
            if (Math.random() < 0.25 && g.d2 < 150 * 150) { a.state = 'jump'; a.vy = 3.2 + Math.random() * 1.5; a.y = wl - 0.2; this.call(a, 'splash', 0.4); return; }
            a.t = 3 + Math.random() * 6;
            for (let k = 0; k < 4; k++) {
                const ang = Math.random() * TAU, rr = Math.random() * h.r;
                const x = h.x + Math.cos(ang) * rr, z = h.z + Math.sin(ang) * rr;
                if (this.world.groundAt(x, z) < wl - 0.8) { a.tx = x; a.tz = z; break; }
            }
        }
    }
    // dolphins: a pod that travels and rolls through the surface
    dolphin(a, dt) {
        const g = a.group, h = g.home;
        if (a === g.members[0]) g.ang += dt * 4 / h.r;
        const lead = g.members[0];
        const tx = (a === lead ? h.x + Math.cos(g.ang) * h.r * 0.7 : lead.x) + a.ox, tz = (a === lead ? h.z + Math.sin(g.ang) * h.r * 0.7 : lead.z) + a.oz;
        this.birdSteer(a, tx, tz, a === lead ? 4 : 4.6, dt);
        a.roll = 0;
        a.surf = (a.surf || Math.random() * 10) + dt * 1.6;
        const s = Math.sin(a.surf);
        a.y = this.world.waterLevelAt(a.x, a.z) - 0.55 + Math.max(-0.4, s) * 0.75;
        a.pitch = -Math.cos(a.surf) * 0.45;
        a.phase += dt * 5; a.amp = 0.35;
        if (s > 0.98 && a.splashed !== Math.floor(a.surf / TAU)) { a.splashed = Math.floor(a.surf / TAU); if (g.d2 < 120 * 120) this.call(a, 'splash', 0.3); }
    }

    stepDead(a, dt, game) {
        a.deadT += dt;
        const sp = a.sp;
        a.speed = 0; a.amp = 0;
        if (sp.plan === 'quad') {
            a.roll += ((a.side || 1) * 1.45 - a.roll) * Math.min(1, dt * 6);
            a.crouch = 0.35; a.head = -0.2; a.a2 = 0; a.a0 = 0; a.a3 = 0;
        } else if (sp.plan === 'bird') {
            const gy = sp.behave === 'duck' && this.world.groundAt(a.x, a.z) < this.world.waterLevelAt(a.x, a.z) ? this.world.waterLevelAt(a.x, a.z) : this.world.groundAt(a.x, a.z);
            if (a.y > gy + 0.02) { a.vy -= 9.8 * dt; a.y = Math.max(gy, a.y + a.vy * dt); a.x += a.vx * dt * 0.3; a.z += a.vz * dt * 0.3; }
            a.fold = 0.6; a.roll += (1.4 - a.roll) * Math.min(1, dt * 4); a.a2 = 1; a.amp = 0;
        } else { a.y = this.world.waterLevelAt(a.x, a.z) - 0.05; a.roll += (Math.PI - a.roll) * Math.min(1, dt * 2); }
        // gone when nobody is looking (and never left lying long)
        const seen = a.group && a.group.d2 < 90 * 90 && this.inView(a.x, a.y + 0.5, a.z, 1.5);
        a.unseen = seen ? 0 : (a.unseen || 0) + dt;
        if (a.deadT > 60 || (a.deadT > 10 && a.unseen > 4)) {
            const g = a.group;
            this.remove(a);
            if (g && !g.members.length) this.dropGroup(g);
        }
        void game;
    }

    // ------------------------------------------------------------------ harm
    // A bullet: blood if the settings allow it, a death or a wound and flight.
    shot(a, H, dx, dy, dz, dmg, mine) {
        const g = this.game, fx = g.weapons && g.weapons.fx, sp = a.sp;
        if (a.dead) return;
        a.hp -= dmg * (H.head ? 3 : 1);
        if (g.weapons && g.weapons.sound) g.weapons.sound.hit('body', 0.7);
        if (fx) {
            const small = a.len < 0.5;
            if (g.settings.blood !== false) {
                fx.burst(H.x, H.y, H.z, dx * 0.6, 0.2, dz * 0.6, small ? 4 : 7, 0x8a0c0c, 2.6, 0.026, 9.8, 0.4, 0.5);
                if (!small && !a.flying) fx.blood(a.x + dx * 0.6, g.weapons.surfaceY(a.x + dx * 0.6, a.z + dz * 0.6, a.y + 0.4), a.z + dz * 0.6, 0, 1, 0, 0.18 + a.len * 0.12);
            } else fx.burst(H.x, H.y, H.z, -dx, 0.3, -dz, 4, sp.plan === 'bird' ? 0xe8e4dc : 0xb8a890, 1.8, 0.03, 6, 0.35);
            if (sp.plan === 'bird') fx.burst(H.x, H.y, H.z, 0, 0.6, 0, 8, a.cb ? ((a.cb[0] * 255) << 16 | (a.cb[1] * 255) << 8 | (a.cb[2] * 255)) : 0x888888, 1.4, 0.04, 1.2, 1.2, 1.0);
        }
        const P = g.player.pos;
        if (a.hp <= 0) this.kill(a, mine ? 'gun' : null, P, H.head);
        else {
            a.hurt = 10;
            if (a.group) { a.group.scared = 10; a.group.threat = { x: P.x, z: P.z, k: 1.2, shot: true }; }
            if (mine) this.crime(a, 'wounded', P);
        }
        if (g.weapons && mine) g.weapons.noteMark(a.dead ? (H.head ? 'head' : 'kill') : 'hit');
    }

    kill(a, how, pos, head = false) {
        if (a.dead) return;
        a.dead = true; a.deadT = 0; a.state = 'dead'; a.hurt = 0;
        a.side = Math.random() < 0.5 ? -1 : 1;
        a.vx = Math.sin(a.yaw) * a.speed; a.vz = Math.cos(a.yaw) * a.speed; a.vy = 0;
        a.perch = null; a.flying = false;
        if (a.owner) { a.owner.dog = null; this.walked--; const o = a.owner; a.owner = null; if (this.game.peds) this.game.peds.flee(o, pos.x, pos.z, 6); }
        if (a.group) { a.group.scared = 12; a.group.threat = { x: pos.x, z: pos.z, k: 1.2, shot: true }; }
        if (!how) return;
        this.crime(a, how === 'car' ? 'ran over' : 'shot', pos);
        // hunting: deer and boar in the wild, for the cabin
        if (a.sp.game && this.game.hunting && how === 'gun') this.game.hunting.bagged(a, head);
    }

    // Harming a pet or a farm animal is a crime where people can see it (the owner of a dog
    // on a lead always sees it). In the wild, nothing.
    crime(a, what, pos) {
        const sp = a.sp, C = this.game.crimes;
        if (!C || !(sp.pet || sp.farm)) return;
        if (a.role === 'stray' && !sp.farm && what !== 'shot') return;
        const owner = a.owner || a.lastOwner || null;
        C.report('animal', pos, { detail: `${what} a ${sp.name}`, key: 'animal', gap: 20, victim: owner, victimTells: !!owner, range: 40 });
    }

    // physics cars against the animals near the player
    carHits(game) {
        const vs = game.vehicles;
        if (!vs.length) return;
        const P = this.P;
        for (const v of vs) {
            if (!(v.speed > 2.2) || (v.type !== 'car' && v.type !== 'bike')) continue;
            const p = v.group.position;
            if ((p.x - P.x) ** 2 + (p.z - P.z) ** 2 > 120 * 120) continue;
            const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), hl = v.hl || 2.2, hw = v.hw || 0.95;
            for (const a of this.list) {
                if (a.dead || a.flying || a.perch || a.sp.plan === 'fish' || (a.sp.behave === 'duck' && a.state === 'swim' && a.group.role !== 'grass')) continue;
                const dx = a.x - p.x, dz = a.z - p.z;
                if (dx * dx + dz * dz > (hl + 3) ** 2) continue;
                const along = dx * fx + dz * fz, lat = -dx * fz + dz * fx;
                const r = Math.min(0.9, a.rad + 0.1);
                if (Math.abs(along) > hl + r || Math.abs(lat) > hw + r || Math.abs(a.y - p.y) > 2.2) continue;
                const mine = v === game.vehicle;
                const sp = a.sp;
                const pushX = fx * v.speed, pushZ = fz * v.speed;
                if (v.speed > (a.len < 0.6 ? 3 : 6)) {
                    a.speed = v.speed * 0.5; a.yaw = Math.atan2(pushX, pushZ);
                    a.x += fx * (hl + r - along) * 0.6; a.z += fz * (hl + r - along) * 0.6;
                    this.kill(a, mine ? 'car' : null, p);
                    if (game.settings.blood !== false && game.weapons && game.weapons.fx && a.len > 0.4) game.weapons.fx.burst(a.x, a.y + a.cy, a.z, fx, 0.4, fz, 6, 0x8a0c0c, 3, 0.03, 9.8, 0.45, 0.6);
                } else {
                    // knocked aside, and away
                    a.x += (lat > 0 ? 1 : -1) * -fz * 0.8; a.z += (lat > 0 ? 1 : -1) * fx * 0.8;
                    a.hurt = 5;
                    if (a.group) { a.group.scared = 6; a.group.threat = { x: p.x, z: p.z, k: 1.2 }; }
                    if (mine) this.crime(a, 'ran into', p);
                }
                // what the car feels: a thud, and a big animal costs it speed
                if (mine && game.audio) game.audio.thud();
                if (mine && game.rig) game.rig.addShake(Math.min(0.5, sp.mass / 800));
                const k = Math.min(0.55, sp.mass / (sp.mass + 1400));
                if (k > 0.02) v.vel.multiplyScalar(1 - k);
            }
        }
    }

    // ------------------------------------------------------------------ traffic
    updateRoadList(P) {
        const L = this.roadList;
        L.length = 0;
        this.preds.length = 0;
        for (const a of this.list) {
            if (a.sp.predator && !a.dead) this.preds.push(a);
            if (a.dead || a.flying || a.perch || a.sp.plan === 'fish' || (a.sp.plan === 'bird' && a.sp.behave !== 'chicken' && !(a.sp.behave === 'duck' && a.group && a.group.role === 'grass'))) continue;
            if ((a.x - P.x) ** 2 + (a.z - P.z) ** 2 > 220 * 220) continue;
            a.roadT -= 0.25;
            if (a.roadT <= 0) {
                a.roadT = a.speed > 1 ? 0.5 : 1.5;
                const nr = this.plan.nearestRoad(a.x, a.z, 14);
                a.onRoad = !!nr && nr.dist < ROAD_BY_ID[nr.edge.cls].width / 2 + 1.5;
            }
            if (a.onRoad) L.push(a);
        }
    }
    // Called by the traffic's look ahead (ai/traffic.js, wrapped in installAnimals): an
    // animal in the lane ahead is something to stop for.
    probeTraffic(ag, res) {
        const L = this.roadList;
        if (!L.length) return;
        const fx = Math.sin(ag.yaw), fz = Math.cos(ag.yaw);
        const range = 10 + ag.v * 2.6;
        for (const a of L) {
            if (a.dead && a.deadT > 3) continue;
            const dx = a.x - ag.x, dz = a.z - ag.z;
            const ahead = dx * fx + dz * fz;
            if (ahead < 0.5 || ahead > range) continue;
            const lat = Math.abs(-dx * fz + dz * fx);
            if (lat > 1.5 + a.rad) continue;
            const gap = ahead - ag.len / 2 - a.rad - 0.6;
            if (gap < res.gap) { res.gap = gap; res.v = 0; res.what = a; ag.animalBrake = this.time; }
        }
    }

    // ------------------------------------------------------------------ dogs on leads
    findWalkers(game) {
        const peds = game.peds;
        if (!peds || this.walked >= 14) return;
        for (const p of peds.list) {
            if (p.dogChecked) continue;
            p.dogChecked = true;
            if (p.mode !== 'walk' && p.mode !== 'idle') continue;
            const d = this.plan.district(p.x, p.z), ds = DISTRICTS[d];
            if (!ds) continue;
            const kind = ds.kind;
            const k = kind === 'suburb' || kind === 'village' ? 0.3 : kind === 'villas' || kind === 'town' ? 0.2 : kind === 'old' || kind === 'blocks' || kind === 'midtown' || kind === 'downtown' || kind === 'beach' ? 0.07 : 0.04;
            if (Math.random() > k) continue;
            const a = this.spawn('dog', p.x - Math.sin(p.yaw) * 1.2, p.z - Math.cos(p.yaw) * 1.2, { role: 'walked' });
            if (!a) continue;
            a.owner = p; a.lastOwner = p; p.dog = a;
            a.role = 'walked'; a.group.role = 'walked';
            a.yaw = p.yaw; a.state = 'follow';
            this.walked++;
            if (this.walked >= 14) return;
        }
    }
    drawLeads() {
        const pos = this.leadPos;
        let n = 0;
        for (const a of this.list) {
            const o = a.owner;
            if (!o || a.dead || n >= this.leadCap) continue;
            const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw);
            const h = (o.look && o.look.height) || 1;
            const hx = o.x - fz * 0.3 + fx * 0.15, hy = o.y + 0.9 * h, hz = o.z + fx * 0.3 + fz * 0.15;
            // the collar: at the front of the neck
            const sc = a.scale, sh = a.sp.shape;
            const cfx = Math.sin(a.yaw), cfz = Math.cos(a.yaw);
            const cz = sh[0][0] * 0.42 * sc, cyy = a.y + (sh[0][3] + sh[0][1] * 0.65) * sc * (1 - a.a2 * 0.15) + a.a2 * sh[0][0] * 0.2 * sc;
            const cx = a.x + cfx * cz, czz = a.z + cfz * cz;
            // a lead that sags when slack
            const span = Math.hypot(cx - hx, czz - hz, cyy - hy);
            const sag = Math.max(0, 2.3 - span) * 0.3;
            let px = hx, py = hy, pz = hz;
            for (let s = 1; s <= 3; s++) {
                const t = s / 3;
                const x = hx + (cx - hx) * t, z = hz + (czz - hz) * t, y = hy + (cyy - hy) * t - Math.sin(t * Math.PI) * sag;
                const o6 = (n * 6 + (s - 1) * 2) * 3;
                pos[o6] = px; pos[o6 + 1] = py; pos[o6 + 2] = pz; pos[o6 + 3] = x; pos[o6 + 4] = y; pos[o6 + 5] = z;
                px = x; py = y; pz = z;
            }
            n++;
        }
        const geo = this.leads.geometry;
        geo.setDrawRange(0, n * 6);
        if (n) { const at = geo.attributes.position; at.clearUpdateRanges(); at.addUpdateRange(0, n * 18); at.needsUpdate = true; }
        this.leads.visible = n > 0;
    }

    // ------------------------------------------------------------------ drawing
    render(game) {
        const cam = game.camera;
        cam.updateMatrixWorld();
        _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert());
        _fr.setFromProjectionMatrix(_m);
        const D = this.draw, C = cam.position;
        D.begin();
        let drawn = 0;
        for (const a of this.list) {
            const sp = a.sp;
            const d2 = (a.x - C.x) ** 2 + (a.y - C.y) ** 2 + (a.z - C.z) ** 2;
            a.d2 = d2;
            // how far each kind is drawn: big animals far, small ones only near
            const size = sp.plan === 'bird' ? Math.max(a.len, sp.shape[2][0] * a.scale * 0.6) : a.len;
            const far = size > 1.2 ? 420 : size > 0.6 ? 260 : size > 0.35 ? 150 : 70;
            if (d2 > far * far) continue;
            if (!this.inView(a.x, a.y + a.cy, a.z, a.len * 0.6 + a.rad + 0.5)) continue;
            const near = (size > 1.2 ? 70 : size > 0.6 ? 45 : 28);
            const lod = d2 < near * near ? 0 : 1;
            if (!D.push(a, lod) && lod === 0) D.push(a, 1);
            drawn++;
        }
        if (this.warmFrames > 0) { this.warmFrames--; D.pushWarm(C.x, C.y, C.z); }
        D.end();
        this.stats.drawn = drawn; this.stats.tris = D.tris;
    }

    // ------------------------------------------------------------------ sound
    call(a, kind, vol = 1) {
        const g = this.game, A = g.audio;
        if (!A || !A.ok || A.muted || !a) return;
        if (!this.voice) this.voice = new AnimalVoice(A);
        const cam = g.camera.position;
        const dx = a.x - cam.x, dz = a.z - cam.z, d = Math.hypot(dx, dz);
        const range = kind === 'howl' || kind === 'gull' || kind === 'moo' || kind === 'neigh' ? 140 : kind === 'bark' || kind === 'screech' || kind === 'growl' ? 90 : 55;
        if (d > range) return;
        if (this.time - this.soundT < 0.12) return;
        this.soundT = this.time;
        const k = (1 - d / range) ** 2 * vol;
        const yaw = Math.atan2(dx, dz) - Math.atan2(-g.camera.matrixWorld.elements[8], -g.camera.matrixWorld.elements[10]);
        this.voice.call(kind, k, clamp(Math.sin(yaw), -0.9, 0.9), a.scale || 1);
    }
    sounds(game, dt) {
        // songbirds: a chorus by day where they are; owls at night
        this.chorusT = (this.chorusT || 0) - dt;
        if (this.chorusT > 0) return;
        this.chorusT = 0.8 + Math.random() * 1.5;
        let best = null, bd = 50 * 50;
        for (const g of this.groups) if (g.sp.key === 'songbird' && g.d2 < bd && g.members.length) { bd = g.d2; best = g.members[0]; }
        if (best && Math.random() < 0.7) this.call(best, 'song', 0.8);
    }
}

// The animals in the game, with their small hooks into the rest of it: bullets meet them
// (weapons.cast and impact), gunfire and crashes startle them (weapons.noise,
// game.onCrash, crimes.loud), traffic brakes for them (traffic.probe), the people who
// walk dogs are told when they leave (peds.remove), and harming a pet or a farm animal is
// an offence of law.js (added here: 'animal').
export function installAnimals(game, extra = {}) {
    const A = new Animals(game);
    game.animals = A;
    if (extra.voice) A.voice = extra.voice;
    game.systems.push(A);
    const W = game.weapons;
    if (W) {
        const cast = W.cast.bind(W);
        W.cast = (ox, oy, oz, dx, dy, dz, range, H, skip = null) => {
            cast(ox, oy, oz, dx, dy, dz, range, H, skip);
            const best = H.kind ? H.t : range;
            let ba = null, bt = best, head = false;
            for (const a of A.list) {
                if (a.dead && a.deadT > 0.5) continue;
                const cx = a.x - ox, cz = a.z - oz;
                const along = cx * dx + cz * dz;
                if (along < -2 || along > bt + 2) continue;
                // the body as three spheres along it, and the head
                const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), r = a.rad * 1.15 + 0.03;
                const cy = a.y + a.cy;
                const L = a.len * 0.32;
                for (let s = -1; s <= 2; s++) {
                    const isHead = s === 2;
                    if (isHead && a.sp.plan !== 'quad') continue;
                    const off = isHead ? a.len * 0.5 + a.sp.shape[1][0] * a.scale * 0.6 : s * L;
                    const sx = a.x + fx * off, sz = a.z + fz * off, sy = isHead ? cy + a.sp.shape[1][0] * a.scale * 0.5 : cy;
                    const rr = isHead ? Math.max(0.05, a.sp.shape[1][3] * a.scale * 0.6) : r;
                    const qx = sx - ox, qy = sy - oy, qz = sz - oz;
                    const tc = qx * dx + qy * dy + qz * dz;
                    if (tc < 0) continue;
                    const d2 = qx * qx + qy * qy + qz * qz - tc * tc;
                    if (d2 > rr * rr) continue;
                    const t = tc - Math.sqrt(rr * rr - d2);
                    if (t > 0 && t < bt) { bt = t; ba = a; head = isHead; }
                }
            }
            if (ba) {
                H.kind = 'animal'; H.ref = ba; H.head = head; H.t = bt;
                H.x = ox + dx * bt; H.y = oy + dy * bt; H.z = oz + dz * bt;
                H.nx = -dx; H.ny = -dy; H.nz = -dz;
            }
            return H;
        };
        const impact = W.impact.bind(W);
        W.impact = (H, dx, dy, dz, dmg, mine) => {
            if (H.kind === 'animal') { A.shot(H.ref, H, dx, dy, dz, dmg, mine); return true; }
            return impact(H, dx, dy, dz, dmg, mine);
        };
        const noise = W.noise.bind(W);
        W.noise = (st) => {
            const pos = game.player.pos;
            if (!W.safe) A.noise(pos.x, pos.z, clamp((st.noise || 60) * 2, 30, 260), 'shot');
            // hunting in the wild: the shots are nobody's business (game/hunting.js)
            if (game.hunting && game.hunting.legalHere(pos)) { if (game.peds) game.peds.scare(pos, Math.min(60, (st.noise || 60) * 0.45)); return; }
            noise(st);
        };
    }
    const onCrash = game.onCrash.bind(game);
    game.onCrash = (car, impact, px, py, pz) => { if (impact > 6) A.noise(car.group.position.x, car.group.position.z, 25 + impact, 'crash'); return onCrash(car, impact, px, py, pz); };
    if (game.crimes && game.crimes.loud) {
        const loud = game.crimes.loud.bind(game.crimes);
        game.crimes.loud = (pos, range, what, mine) => { A.noise(pos.x, pos.z, Math.max(80, range), 'bang'); return loud(pos, range, what, mine); };
    }
    if (game.traffic) {
        const tr = game.traffic, probe = tr.probe.bind(tr);
        tr.probe = (a, g) => { const r = probe(a, g); A.probeTraffic(a, r); return r; };
    }
    if (game.peds) {
        const peds = game.peds, rm = peds.remove.bind(peds);
        peds.remove = (i) => { const p = peds.list[i]; if (p) p.gone = true; return rm(i); };
    }
    const q = game.applySettings ? game.applySettings.bind(game) : null;
    if (q) game.applySettings = () => { q(); A.setQuality(game.quality.name); A.warmFrames = 3; };
    return A;
}
