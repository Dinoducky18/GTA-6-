// Street lamps that light the world, without hundreds of lights.
//
// Every lamp of the map already has a glow sprite and a pool of light on the ground
// (world/city.js, additive decals out to a few hundred metres). What they do not do is
// light anything: a wall beside a lamp, a car parked under it, a person walking past.
// For that the few lamps nearest the camera are real lights: a fixed set of COUNT
// three.js PointLights, each with a sphere of influence (distance, decay 2), moved every
// few frames to the nearest lamps. Every lit material of the game (the shared lighting
// chunk render/pbr.glsl.js, the facades, roads, props, cars, people) receives them through
// three.js's own point-light loop, so no material needed a change.
//
// The number of point lights is part of every shader program, so it never changes:
// COUNT lights exist from the start (before game.warmShaders) at every level, and the
// level only sets how many of them are lit (PASSES lampLights); the others have
// intensity 0. A lamp that is about to leave the set fades out first (its weight falls
// as it nears the distance of the first lamp outside the set), so nothing pops.
//
// One more light is the police: the light bar of the nearest car with its siren on
// throws red and blue on what is round it. The player's headlights are two spot lights
// of their own (game.js); traffic and parked cars use decals (ai/traffic.js).
//
// Baked light (round 12): every lamp of the map, not only these four, also lights the wall
// nearest it, as a pool worked out once per chunk (world/bakelight.js); update() feeds
// that bake the sun and the night every frame.
//
// Colour by district: the old city, the docks, the industry and the country keep the
// warm orange of sodium lamps; the new districts (towers, the beach, the civic centre,
// the airport, Midtown and Downtown) have white LED lamps; the suburbs a mix.

import * as THREE from 'three';
import { DISTRICTS } from '../world/plan.js';
import { updateBake } from '../world/bakelight.js';

import { MINI } from '../core/edition.js';
const LAMP_I = MINI ? 42 : 60;
export const COUNT = 4;              // street-lamp lights, at every level (see above)
// (round 25: the LED lamps of American cities are mostly 3000 to 4000 K, a warm white in photographs, not the blue-white of
// 6500 K they had here: about 4500 K now; sodium and the mixed districts' older lamps as before)
const SODIUM = [1.0, 0.6, 0.28], LED = [1.0, 0.78, 0.58], MIXED = [1.0, 0.84, 0.62];
const LED_KINDS = new Set(['towers', 'deco', 'civic', 'airport', 'midtown', 'downtown', 'marina']);
const MIX_KINDS = new Set(['suburb', 'village', 'golf', 'beach', 'villas']);
const SCAN = 140;                    // metres round the camera searched for lamps
const _v = new THREE.Vector3();

// The colour of a lamp at x, z (linear RGB), kept on the lamp once worked out.
export function lampColour(plan, l) {
    if (l._col) return l._col;
    let kind = '';
    try { const d = plan.district(l.x, l.z); kind = DISTRICTS[d] ? DISTRICTS[d].kind : ''; } catch (e) { kind = ''; }
    // (a mixed district: lamp by lamp, as streets were re-lamped one at a time)
    const h = Math.abs(Math.sin(l.x * 12.9898 + l.z * 78.233) * 43758.5453) % 1;
    l._col = LED_KINDS.has(kind) ? LED : MIX_KINDS.has(kind) ? (h < 0.5 ? LED : MIXED) : SODIUM;
    return l._col;
}

export class NightLights {
    constructor(game) {
        this.game = game;
        this.lights = [];
        for (let i = 0; i < COUNT + 1; i++) {
            const l = new THREE.PointLight(0xffffff, 0, i < COUNT ? 26 : 22, 2);
            l.name = i < COUNT ? `nh.lamp${i}` : 'nh.siren';
            l.castShadow = false;
            game.scene.add(l);
            this.lights.push(l);
        }
        this.lit = COUNT;
        this.found = [];             // { l, d } the lamps nearest the camera
        this.t = 0;
        this.at = new THREE.Vector3(1e9, 0, 0);
        this.stats = { lamps: 0, siren: false };
    }

    setQuality(fx) { this.lit = Math.max(0, Math.min(COUNT, fx.lampLights ?? COUNT)); }

    // The nearest lamps, refreshed when the camera has moved a few metres or every 0.3 s.
    scan(cam) {
        const city = this.game.world.city, plan = this.game.world.plan, F = this.found;
        F.length = 0;
        for (const ch of city.sil.values()) {
            const L = ch.lights;
            if (!L || !L.length || (ch.cx - cam.x) ** 2 + (ch.cz - cam.z) ** 2 > (SCAN + ch.rad) ** 2) continue;
            for (let i = 0; i < L.length; i++) {
                const l = L[i];
                if (l.kind !== 'lamp' && l.kind !== 'flood' && l.kind !== 'canopy') continue;
                const d = Math.hypot(l.x - cam.x, (l.y - cam.y) * 0.5, l.z - cam.z);
                if (d > SCAN) continue;
                F.push({ l, d });
                lampColour(plan, l);
            }
        }
        F.sort((a, b) => a.d - b.d);
        if (F.length > COUNT + 1) F.length = COUNT + 1;
    }

    update(dt, night) {
        const g = this.game, cam = g.camera.position;
        this.t -= dt;
        // (round 12) the baked building light follows the sun and the night: three shared uniforms (world/bakelight.js)
        updateBake(g.world && g.world.sky ? g.world.sky.sun : null, night);
        const on = night > 0.02 && this.lit > 0;
        if (on && (this.t <= 0 || cam.distanceToSquared(this.at) > 9)) { this.t = 0.3; this.at.copy(cam); this.scan(cam); }
        const F = this.found, n = Math.min(this.lit, F.length);
        // the first lamp outside the set: the ones inside fade as they near its distance
        const edge = F.length > n ? F[n].d : SCAN;
        let lamps = 0;
        for (let i = 0; i < COUNT; i++) {
            const L = this.lights[i];
            if (!on || i >= n) { L.intensity = 0; L.visible = true; continue; }
            const { l, d } = F[i];
            const w = Math.max(0, Math.min(1, (edge - d) / Math.max(6, edge * 0.25)));
            const big = l.kind === 'flood' ? 3.2 : l.kind === 'canopy' ? 1.4 : l.small ? 0.35 : 1;
            L.position.set(l.x, l.y - (l.small ? 0.2 : 0.5), l.z);
            L.distance = l.kind === 'flood' ? 60 : l.small ? 12 : 26;
            const c = l._col || SODIUM;
            L.color.setRGB(c[0], c[1], c[2]);
            L.intensity = LAMP_I * big * night * w;      // (round 30: 60 in Light and Full, the lamps light the street round them more)
            if (w > 0) lamps++;
        }
        this.stats.lamps = lamps;
        // the police light bar: the nearest car with its siren on, within 70 m
        const S = this.lights[COUNT];
        let best = null, bd = 4900;
        if (on || night > 0.02) {
            for (const v of g.vehicles) {
                if (!v.siren) continue;
                const p = v.pos || v.group.position, d2 = p.distanceToSquared(cam);
                if (d2 < bd) { bd = d2; best = p; }
            }
            const T = g.traffic;
            if (!best && T && T.agents) for (const a of T.agents) {
                if (a.kind !== 'police' || !a.siren) continue;
                const d2 = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2;
                if (d2 < bd) { bd = d2; best = _v.set(a.x, a.y, a.z); }
            }
        }
        this.stats.siren = !!best;
        if (best) {
            const ph = (g.realTime * 3.2) % 1, red = ph < 0.5;
            const flash = Math.pow(Math.abs(Math.sin(g.realTime * Math.PI * 6.4)), 0.5);
            S.position.set(best.x, best.y + 2.2, best.z);
            S.color.setRGB(red ? 1 : 0.1, 0.08, red ? 0.06 : 1);
            S.intensity = (10 + 30 * Math.max(night, 0.15)) * flash;
        } else S.intensity = 0;
    }
}
