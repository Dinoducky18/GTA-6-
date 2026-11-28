// What the Everglades' animals do (species_florida.js says what they look like), as part of
// the animals system (animals.js calls in here from a few hooks: planning, a group's
// thinking, one animal's step, its first pose). Nothing is drawn here: the same instanced
// bodies, the same pool.
//
//   alligators   bask on the banks (lying flat), float with only the eyes and nostrils out of
//                the water, slide into it when someone comes near on foot, lunge and bite if
//                he comes closer still or swims near one, take an animal that comes to the
//                water's edge and drag it under; crocodiles do the same at the coast, more shyly
//   pythons      slither slowly over the hammocks and the banks and into the water; flee
//   waders       roseate spoonbills, flamingos, egrets, herons, ibis: flocks feeding in the
//                shallows (heads down, slow steps), all up together at a shot or someone close,
//                round and down again in other shallows
//   anhingas     perched near the water with the wings held out to dry
//   swimmers     otters along the canals; manatees slow in the canals and at the coast,
//                surfacing to breathe
//   sharks       nurse sharks near the bottom off the coast; bull sharks circling, and they
//                bite a swimmer
//   baskers      turtles on the banks, off into the water when someone comes near
//   iguanas      on low walls and at the foot of palms in the warm districts and the swamp;
//                they run when someone comes near
// Placed by rule (plan(): the swamp's water, banks, shallows, hammocks and coast, sampled on
// a grid of each chunk; iguanas by the walls and palms of the coastal districts).

import { hash3, clamp, wrapAngle } from '../../core/rng.js';
import { sloughAt } from '../everglades/swamp.js';

const TAU = Math.PI * 2;
const WADERS = new Set(['wader']);

export class Florida {
    constructor(A) {
        this.A = A;
        this.world = A.world;
        this.plan = A.plan;
        this.bites = 0;           // (for tests: bites on the player)
        this.kills = 0;           // (animals taken by a gator)
    }

    // ------------------------------------------------------------------ placement by rule
    plan_(ch, add) {
        const W = this.world, plan = this.plan;
        const sw = Math.max(plan.swampAt(ch.cx, ch.cz), plan.swampAt(ch.x0, ch.z0), plan.swampAt(ch.x0 + ch.size, ch.z0 + ch.size));
        if (sw < 0.3) { this.iguanas(ch, add); return; }
        const N = 6, step = ch.size / N;
        let n = 0;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            const x = ch.x0 + (i + 0.5) * step, z = ch.z0 + (j + 0.5) * step;
            if (plan.swampAt(x, z) < 0.5) continue;
            const k = ch.key * 64 + j * N + i, h = (q) => hash3(k, q, 29, 6161);
            const g = plan.heightAt(x, z), wl = W.waterLevelAt(x, z), d = wl - g, inl = plan.inland(x, z);
            const coast = inl < 320;
            const circ = (r) => ({ x, z, r });
            if (inl < 0) {
                // the sea off the mangrove coast
                if (d > 1 && h(1) < 0.06) add(k * 16 + 1, 'manatee', 1 + (h(2) < 0.4 ? 1 : 0), circ(60), 'water');
                if (d > 0.9 && h(3) < 0.05) add(k * 16 + 2, 'nurseshark', 1, circ(50), 'water');
                if (d > 1.2 && h(4) < 0.03) add(k * 16 + 3, 'bullshark', 1, circ(70), 'water');
                if (d < 0.9 && d > 0.15 && h(5) < 0.04) add(k * 16 + 4, 'crocodile', 1, circ(30), 'water');
                if (h(6) < 0.025) add(k * 16 + 5, 'flamingo', 8 + 10 * h(7), circ(24), 'shallows');
                continue;
            }
            if (d > 0.7) {
                // sloughs, lakes, canals
                if (h(1) < (coast ? 0.06 : 0.16)) add(k * 16 + 1, coast ? 'crocodile' : 'alligator', 1 + (h(2) < 0.3 ? 1 : 0), circ(35), 'water');
                if (h(3) < 0.18) add(k * 16 + 2, h(4) < 0.4 ? 'gar' : h(4) < 0.7 ? 'fish' : coast ? 'snook' : 'gar', 2 + 3 * h(5), circ(25), 'water');
                if (d > 1.6 && h(6) < 0.05) add(k * 16 + 3, 'manatee', 1, circ(50), 'water');
                if (h(7) < 0.05) add(k * 16 + 4, 'otter', 1 + 2 * h(8), circ(40), 'water');
                if (coast && d > 1 && h(9) < 0.03) add(k * 16 + 5, 'tarpon', 1 + 2 * h(10), circ(30), 'water');
            } else if (d > 0.02 && d <= 0.32 && sloughAt(x, z) > 0.12) {
                // the shallows: wading birds
                const r = h(1);
                if (r < 0.05) add(k * 16 + 1, 'spoonbill', 7 + 8 * h(2), circ(22), 'shallows');
                else if (r < 0.08 && (coast || inl < 1400)) add(k * 16 + 1, 'flamingo', 8 + 10 * h(2), circ(26), 'shallows');
                else if (r < 0.16) add(k * 16 + 1, 'ibis', 5 + 8 * h(2), circ(20), 'shallows');
                else if (r < 0.24) add(k * 16 + 1, 'egret', 1 + 3 * h(2), circ(18), 'shallows');
                else if (r < 0.29) add(k * 16 + 1, 'heron', 1, circ(16), 'shallows');
                if (h(3) < 0.012) add(k * 16 + 2, 'python', 1, circ(30), 'python');
            } else if (d > 0.02 && d <= 0.32) {
                // out in the sawgrass: a heron or an egret now and then
                if (h(1) < 0.04) add(k * 16 + 1, h(2) < 0.5 ? 'egret' : 'heron', 1, circ(14), 'shallows');
            } else if (d <= 0.02 && g < 0.55) {
                // banks and mud: gators basking, turtles, a python
                if (h(1) < 0.16) add(k * 16 + 1, coast ? 'crocodile' : 'alligator', 1, circ(12), 'bank');
                if (h(2) < 0.08) add(k * 16 + 2, 'turtle', 2 + 3 * h(3), circ(8), 'bank');
                if (h(4) < 0.05) add(k * 16 + 3, 'anhinga', 1, circ(30), 'perch');
                if (h(5) < 0.03) add(k * 16 + 4, 'python', 1, circ(30), 'python');
            } else if (g >= 0.55 && g < 1.6) {
                // hammocks
                if (h(1) < 0.08) add(k * 16 + 1, 'deer', 2 + 3 * h(2), circ(90), 'wild', { dusk: true });
                if (h(3) < 0.07) add(k * 16 + 2, 'hog', 2 + 4 * h(4), circ(70), 'wild');
                if (h(5) < 0.07) add(k * 16 + 3, 'raccoon', 1 + h(6), circ(40), 'wild');
                if (h(7) < 0.06) add(k * 16 + 4, 'armadillo', 1, circ(30), 'wild');
                if (h(8) < 0.02) add(k * 16 + 5, 'panther', 1, circ(160), 'wild');
                if (h(9) < 0.04) add(k * 16 + 6, 'python', 1, circ(30), 'python');
                if (h(10) < 0.05) add(k * 16 + 7, 'iguana', 1 + h(11) * 2, circ(10), 'wild');
                if (h(12) < 0.03) add(k * 16 + 8, 'anhinga', 1, circ(30), 'perch');
            }
            // the sky over the marsh: ospreys, vultures circling (a few to a chunk at most)
            if (n < 2 && h(20) < 0.012) { n++; add(k * 16 + 9, h(21) < 0.4 ? 'osprey' : 'vulture', h(21) < 0.4 ? 1 : 3 + 3 * h(22), circ(120), 'sky'); }
        }
    }
    // iguanas in the warm districts: on low walls (fences, garden walls) and at the foot of palms
    iguanas(ch, add) {
        const plan = this.plan;
        const d = plan.district(ch.cx, ch.cz);
        if (d === 255) return;
        const kind = plan.kind(ch.cx, ch.cz);
        if (!['deco', 'marina', 'beach', 'villas', 'civic', 'towers', 'airport'].includes(kind)) return;
        let n = 0;
        for (const t of ch.trees || []) {
            if (t.type !== 2 || n > 2) continue;     // (palms: TREE.PALM)
            const h = hash3(Math.round(t.x), Math.round(t.z), 3, 7171);
            if (h < 0.05) { n++; add((Math.round(t.x) * 7919 + Math.round(t.z)) | 0, 'iguana', 1, { x: t.x + 0.6, z: t.z, r: 5 }, 'wild'); }
        }
        let m = 0;
        for (const p of ch.plain || []) {
            if (m > 2 || !((p.w < 0.35 || p.d < 0.35) && p.h > 0.6 && p.h < 2.2 && Math.max(p.w, p.d) > 2)) continue;
            const h = hash3(Math.round(p.x * 3), Math.round(p.z * 3), 5, 7173);
            if (h < 0.02) { m++; add((Math.round(p.x * 13) * 31 + Math.round(p.z * 7)) | 0, 'iguana', 1, { x: p.x, z: p.z, r: 4, perchY: p.y + p.h, along: p.w > p.d ? Math.PI / 2 : 0, len: Math.max(p.w, p.d) }, 'perch'); }
        }
    }

    // ------------------------------------------------------------------ first pose
    init(a, g, r) {
        const sp = a.sp, W = this.world;
        switch (sp.behave) {
            case 'gator': {
                if (g.role === 'bank') { a.state = 'bask'; a.crouch = 1; a.y = W.groundAt(a.x, a.z); }
                else { a.state = 'float'; a.y = W.waterLevelAt(a.x, a.z) - 0.42 * a.scale; a.crouch = 0.6; }
                a.t = 5 + r() * 20; a.bite = 0; break;
            }
            case 'python': a.state = 'rest'; a.y = Math.max(W.groundAt(a.x, a.z), W.waterLevelAt(a.x, a.z)) + 0.06; a.t = 3 + r() * 10; a.speed = 0; break;
            case 'wader': a.state = 'peck'; a.y = W.groundAt(a.x, a.z); a.flying = false; a.fold = 1; break;
            case 'anhinga': {
                // a tree near the water, or a stump of its own
                const T = this.treeNear(g.home.x, g.home.z, 40);
                const p = T ? { x: T.x + 0.4, y: T.y + 1.6 * (T.s || 1), z: T.z } : { x: a.x, y: W.groundAt(a.x, a.z) + 0.6, z: a.z };
                a.perch = p; a.x = p.x; a.y = p.y; a.z = p.z; a.state = 'dry'; a.flying = false; a.fold = 0; a.t = 20 + r() * 40; break;
            }
            case 'swimmer': a.state = 'swim'; a.y = W.waterLevelAt(a.x, a.z) - (sp.plan === 'fish' ? 0.55 : 0.08); a.speed = 0.5; break;
            case 'shark': a.state = 'swim'; a.y = W.waterLevelAt(a.x, a.z) - 1; a.speed = sp.biter ? 2.2 : 0.8; break;
            case 'basker': a.state = 'bask'; a.y = W.groundAt(a.x, a.z); a.crouch = 1; a.t = 10 + r() * 20; break;
            case 'iguana': {
                const h = g.home;
                if (h.perchY !== undefined && h.perchY !== null) { const s = (r() - 0.5) * Math.max(0, (h.len || 2) - 0.5); a.x = h.x + Math.sin(h.along) * s; a.z = h.z + Math.cos(h.along) * s; a.y = h.perchY; a.perch = { x: a.x, y: a.y, z: a.z }; a.yaw = h.along; }
                a.state = 'bask'; a.crouch = 0.8; a.t = 10 + r() * 30; break;
            }
        }
    }
    treeNear(x, z, r) {
        let best = null, bd = r * r;
        for (const ch of this.world.city.live.values()) {
            if ((ch.cx - x) ** 2 + (ch.cz - z) ** 2 > (r + ch.rad) ** 2 || !ch.trees) continue;
            for (const t of ch.trees) { const d = (t.x - x) ** 2 + (t.z - z) ** 2; if (d < bd && t.type !== 2) { bd = d; best = t; } }
        }
        return best;
    }

    // ------------------------------------------------------------------ groups
    // true when it has thought for the group (the waders' flocks); the rest think as ever
    think(g, dt, game) {
        if (!WADERS.has(g.sp.behave)) return false;
        const A = this.A, h = g.home, th = g.threat, W = this.world;
        if (g.mode === 'ground') {
            if (th && (th.k > 0.5 || th.shot)) { A.burst(g, th, game); A.call(g.members[0], 'wings', 1); this.flushed = (this.flushed || 0) + 1; }
        } else if (g.mode === 'burst') {
            if (g.t <= 0) { g.mode = 'fly'; g.t = 12 + Math.random() * 10; g.ang = Math.atan2(g.members[0].z - h.z, g.members[0].x - h.x); }
        } else if (g.mode === 'fly') {
            const R = 45;
            g.ang += dt * g.sp.fly * 0.8 / R;
            g.cx = h.x + Math.cos(g.ang) * R; g.cz = h.z + Math.sin(g.ang) * R;
            g.cy = Math.max(0, W.groundAt(g.cx, g.cz)) + 14 + 4 * Math.sin(g.ang * 2);
            if (g.t <= 0) {
                // down again in other shallows near home
                g.mode = 'land';
                let ok = false;
                for (let k = 0; k < 12 && !ok; k++) {
                    const ang = Math.random() * TAU, rr = 30 + Math.random() * 110;
                    g.tx = h.x + Math.cos(ang) * rr; g.tz = h.z + Math.sin(ang) * rr;
                    const d = W.waterLevelAt(g.tx, g.tz) - this.plan.heightAt(g.tx, g.tz);
                    ok = d > 0.02 && d < 0.3;
                }
                if (!ok) { g.tx = h.x; g.tz = h.z; }
                g.t = 14;
            }
        } else if (g.mode === 'land') {
            let down = 0;
            for (const a of g.members) if (!a.flying) down++;
            if (down >= g.members.length || g.t <= 0) { g.mode = 'ground'; g.home = { x: g.tx, z: g.tz, r: h.r }; g.cx = g.tx; g.cz = g.tz; for (const a of g.members) { a.flying = false; a.state = 'peck'; } }
            if (th && th.k > 0.6) A.burst(g, th, game);
        }
        if (g.mode === 'ground') { let sx = 0, sz = 0; for (const a of g.members) { sx += a.x; sz += a.z; } g.cx = sx / g.members.length; g.cz = sz / g.members.length; }
        return true;
    }

    // ------------------------------------------------------------------ one animal
    step(a, dt, game) {
        switch (a.sp.behave) {
            case 'gator': this.gator(a, dt, game); break;
            case 'python': this.python(a, dt); break;
            case 'wader': this.wader(a, dt); break;
            case 'anhinga': this.anhinga(a, dt); break;
            case 'swimmer': this.swimmer(a, dt); break;
            case 'shark': this.shark(a, dt, game); break;
            case 'basker': this.basker(a, dt); break;
            case 'iguana': this.iguana(a, dt); break;
        }
    }
    // is the player in the water (swimming, or wading deep)?
    playerInWater(game) {
        if (game.mode !== 'foot') return false;
        const p = game.player.pos, W = this.world;
        return game.player.swimming || W.waterLevelAt(p.x, p.z) - W.groundAt(p.x, p.z, p.y + 0.5) > 0.45;
    }
    // the nearest water deep enough to hide in, within r
    waterNear(x, z, r, depth = 0.5) {
        const W = this.world;
        let best = null, bd = 1e9;
        for (let rr = 3; rr <= r; rr += 3) {
            for (let k = 0; k < 10; k++) {
                const ang = k / 10 * TAU + rr * 0.37, px = x + Math.cos(ang) * rr, pz = z + Math.sin(ang) * rr;
                if (W.waterLevelAt(px, pz) - this.plan.heightAt(px, pz) > depth && rr < bd) { bd = rr; best = { x: px, z: pz }; }
            }
            if (best) return best;
        }
        return best;
    }
    // move in a straight line (no check against the water: these can swim)
    go(a, tx, tz, spd, dt, turn = 3) {
        const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
        if (d < 0.05) { a.speed = 0; return d; }
        a.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - a.yaw), -turn * dt, turn * dt);
        a.speed += clamp(Math.min(spd, d * 2.5) - a.speed, -10 * dt, 10 * dt);
        a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt;
        return d;
    }

    // An alligator (or a crocodile).
    gator(a, dt, game) {
        const A = this.A, W = this.world, sp = a.sp, P = A.P;
        a.t -= dt; a.bite = Math.max(0, (a.bite || 0) - dt);
        const wl = W.waterLevelAt(a.x, a.z), gy = W.groundAt(a.x, a.z), wet = wl - gy > 0.25;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        const foot = A.pFoot, inWater = foot && this.playerInWater(game);
        const shy = sp.croc ? 1.4 : 1;
        a.a0 = Math.sin(A.time * (a.state === 'swim' || a.state === 'lunge' ? 5 : 0.7) + a.x) * (a.state === 'swim' ? 0.35 : a.state === 'lunge' ? 0.6 : 0.06);
        a.a2 = 0; a.a3 = a.state === 'lunge' || a.bite > 1.2 ? 1 : 0;       // (the jaw: the bark channel opens it)
        a.head = a.state === 'lunge' ? 0.4 : 0;
        // too near, or a swimmer within reach: the lunge
        if (a.state !== 'lunge' && a.state !== 'grab' && a.bite <= 0 && foot && !game.weapons.down && (dP < 3.4 / shy || (inWater && dP < 11))) {
            if (inWater && dP > 3.4) { a.state = 'stalk'; }
            else { a.state = 'lunge'; a.t = 0.55; A.call(a, 'hiss', 1); }
        }
        // the prey: an animal at the water's edge, near a gator floating or lying in wait
        if ((a.state === 'float' || a.state === 'bask') && a.t < 0 && !a.prey && Math.random() < dt * 0.5) {
            a.t = 4;
            let best = null, bd = 6 * 6;
            A.near(a.x, a.z, 6, (o) => { if (o === a || o.dead || o.flying || o.sp.behave === 'gator' || o.sp.plan === 'fish' || o.sp.mass > 120 || o.perch) return; const d = (o.x - a.x) ** 2 + (o.z - a.z) ** 2; if (d < bd) { bd = d; best = o; } });
            if (best) { a.prey = best; a.state = 'take'; }
        }
        switch (a.state) {
            case 'bask': {
                a.crouch = 1; a.speed = 0; a.amp = 0;
                a.y = gy;
                // someone walking up: into the water
                if (foot && dP < 13 * shy) {
                    const w = this.waterNear(a.x, a.z, 40, 0.5);
                    if (w) { a.state = 'slide'; a.tx = w.x; a.tz = w.z; a.t = 6; }
                }
                if (a.t <= 0) { a.t = 20 + Math.random() * 40; if (Math.random() < 0.3) { const w = this.waterNear(a.x, a.z, 30, 0.5); if (w) { a.state = 'slide'; a.tx = w.x; a.tz = w.z; a.t = 8; } } }
                break;
            }
            case 'slide': {
                a.crouch = 0.4;
                const d = this.go(a, a.tx, a.tz, 3.2, dt, 4);
                a.y = Math.max(W.groundAt(a.x, a.z), W.waterLevelAt(a.x, a.z) - 0.42 * a.scale);
                a.amp = 0.8; a.gait = 1; a.phase += dt * 9;
                if (d < 0.5 || a.t <= 0 || W.waterLevelAt(a.x, a.z) - W.groundAt(a.x, a.z) > 0.6) {
                    a.state = 'float'; a.t = 20 + Math.random() * 30;
                    A.call(a, 'splash', 0.8);
                    const E = game.everglades; if (E && E.splash) E.splash(a.x, W.waterLevelAt(a.x, a.z), a.z, 14, 1.2);
                    this.slid = (this.slid || 0) + 1;
                }
                break;
            }
            case 'float': {
                a.crouch = 0.6; a.amp = 0;
                if (!wet) { const w = this.waterNear(a.x, a.z, 30, 0.5); if (w) { a.tx = w.x; a.tz = w.z; this.go(a, a.tx, a.tz, 0.8, dt, 1); } }
                else a.speed = Math.max(0, a.speed - dt);
                a.y += (wl - 0.42 * a.scale - a.y) * Math.min(1, dt * 2);
                if (a.t <= 0) {
                    a.t = 10 + Math.random() * 30;
                    // drift elsewhere, or out onto a bank to bask by day
                    const g = a.group, h = g.home;
                    if (g.role === 'bank' && Math.random() < 0.5 && !(foot && dP < 25)) { a.tx = h.x; a.tz = h.z; a.state = 'out'; }
                    else { const ang = Math.random() * TAU, rr = Math.random() * h.r; const x = h.x + Math.cos(ang) * rr, z = h.z + Math.sin(ang) * rr; if (W.waterLevelAt(x, z) - this.plan.heightAt(x, z) > 0.5) { a.tx = x; a.tz = z; a.state = 'swim'; } }
                }
                break;
            }
            case 'swim': case 'stalk': {
                a.crouch = 0.6; a.amp = 0;
                const tx = a.state === 'stalk' ? P.x : a.tx, tz = a.state === 'stalk' ? P.z : a.tz;
                const d = this.go(a, tx, tz, a.state === 'stalk' ? 2.4 : 0.9, dt, 2);
                const wl2 = W.waterLevelAt(a.x, a.z), g2 = W.groundAt(a.x, a.z);
                a.y = Math.max(g2, wl2 - 0.42 * a.scale);
                if (a.state === 'stalk' && (!inWater || dP > 25)) { a.state = 'float'; a.t = 8; }
                else if (a.state === 'swim' && (d < 1 || wl2 - g2 < 0.3)) { a.state = 'float'; a.t = 15 + Math.random() * 20; }
                break;
            }
            case 'out': {
                const d = this.go(a, a.tx, a.tz, 0.6, dt, 1.5);
                a.y = Math.max(W.groundAt(a.x, a.z), W.waterLevelAt(a.x, a.z) - 0.42 * a.scale);
                a.crouch = 0.3; a.amp = 0.6; a.gait = 0; a.phase += dt * 3;
                if (d < 1 || W.groundAt(a.x, a.z) > W.waterLevelAt(a.x, a.z) + 0.05) { a.state = 'bask'; a.t = 30 + Math.random() * 60; }
                break;
            }
            case 'lunge': {
                // a burst at the player: fast and short, the jaws open
                a.crouch = 0.2;
                this.go(a, P.x, P.z, 9, dt, 6);
                a.y = Math.max(W.groundAt(a.x, a.z), W.waterLevelAt(a.x, a.z) - 0.3 * a.scale);
                a.amp = 1; a.gait = 1; a.phase += dt * 16;
                if (dP < 1.8 + a.len * 0.3 && a.bite <= 0) {
                    a.bite = 2.6;
                    const dmg = inWater ? 42 : 30;
                    game.weapons.damagePlayer(dmg, a.x, a.z);
                    this.bites++;
                    if (game.rig && game.rig.addShake) game.rig.addShake(0.45);
                    A.call(a, 'splash', 0.6);
                    // a swimmer is pulled towards deeper water
                    if (inWater) { const pl = game.player.pos, l = dP || 1; pl.x += (a.x - pl.x) / l * 0.8; pl.z += (a.z - pl.z) / l * 0.8; }
                }
                if (a.t <= 0) { a.state = 'back'; a.t = 3; const w = this.waterNear(a.x, a.z, 30, 0.5); if (w) { a.tx = w.x; a.tz = w.z; } else { a.tx = a.x; a.tz = a.z; } }
                break;
            }
            case 'back': {
                this.go(a, a.tx, a.tz, 3, dt, 4);
                a.y = Math.max(W.groundAt(a.x, a.z), W.waterLevelAt(a.x, a.z) - 0.42 * a.scale);
                a.amp = 0.8; a.gait = 1; a.phase += dt * 9; a.crouch = 0.4;
                if (a.t <= 0) { a.state = wet ? 'float' : 'bask'; a.t = 10; }
                break;
            }
            case 'take': {
                // at the prey: a lunge, then it is held and taken under
                const o = a.prey;
                if (!o || !o.sp) { a.prey = null; a.state = 'float'; break; }
                const d = this.go(a, o.x, o.z, 8, dt, 6);
                a.y = Math.max(W.groundAt(a.x, a.z), W.waterLevelAt(a.x, a.z) - 0.3 * a.scale);
                if (d < 1.2 + a.len * 0.3) {
                    if (!o.dead) A.kill(o, null, { x: a.x, y: a.y, z: a.z }, false);      // (taken by a gator: nobody's crime)
                    this.kills++;
                    a.state = 'grab'; a.t = 7; A.call(a, 'splash', 1);
                    const E = game.everglades; if (E && E.splash) E.splash(a.x, W.waterLevelAt(a.x, a.z), a.z, 16, 1.3);
                    const w = this.waterNear(a.x, a.z, 30, 0.6); a.tx = w ? w.x : a.x; a.tz = w ? w.z : a.z;
                } else if (d > 12 || o.flying) { a.prey = null; a.state = 'float'; a.t = 6; }
                break;
            }
            case 'grab': {
                // dragging it under: the prey goes with the jaws and down into the water
                const o = a.prey;
                this.go(a, a.tx, a.tz, 1.5, dt, 2);
                const wl2 = W.waterLevelAt(a.x, a.z);
                a.y = Math.max(W.groundAt(a.x, a.z), wl2 - 0.42 * a.scale - (7 - a.t) * 0.1);
                a.a0 = Math.sin(A.time * 14) * 0.8;
                if (o && o.sp) {
                    const f = a.len * 0.55;
                    o.x = a.x + Math.sin(a.yaw) * f; o.z = a.z + Math.cos(a.yaw) * f;
                    o.y = Math.min(o.y, wl2 - (7 - a.t) * 0.12);
                    o.deadT = Math.min(o.deadT, 1); o.roll = 1.4;
                }
                if (a.t <= 0) {
                    if (o && o.sp && o.dead) A.remove(o);
                    a.prey = null; a.state = 'float'; a.t = 30;
                }
                break;
            }
            default: a.state = wet ? 'float' : 'bask';
        }
    }

    // A python: rests, slithers about its place, into and over the water; flees slowly.
    python(a, dt) {
        const A = this.A, W = this.world, P = A.P, h = a.group.home;
        a.t -= dt;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        if (A.pFoot && dP < 5 && a.state !== 'flee') { a.state = 'flee'; a.t = 6; const l = dP || 1; a.tx = a.x + (a.x - P.x) / l * 15; a.tz = a.z + (a.z - P.z) / l * 15; }
        if (a.state === 'rest') { a.speed = 0; a.amp = 0.15; a.phase += dt; if (a.t <= 0) { a.state = 'move'; a.t = 15; const ang = Math.random() * TAU, rr = Math.random() * h.r; a.tx = h.x + Math.cos(ang) * rr; a.tz = h.z + Math.sin(ang) * rr; } }
        else {
            const d = this.go(a, a.tx, a.tz, a.state === 'flee' ? 1.3 : 0.45, dt, 1.2);
            a.amp = 0.75; a.phase += dt * (a.speed * 4 + 1);
            if (d < 0.5 || a.t <= 0) { a.state = 'rest'; a.t = 6 + Math.random() * 15; }
        }
        a.y = Math.max(W.groundAt(a.x, a.z), W.waterLevelAt(a.x, a.z) - 0.03) + 0.06 * a.scale;
        a.pitch = 0; a.roll = 0;
    }

    // A wading bird: slow steps and pecks in the shallows; flies with its flock (think()).
    wader(a, dt) {
        const A = this.A, g = a.group;
        if (g.mode !== 'ground' || a.flying) { A.flyer(a, dt); a.a2 = a.flying ? 1 : 0; return; }
        a.t -= dt;
        a.fold = 1; a.a2 = 0; a.a3 = 0; a.pitch = 0; a.roll = 0;
        if (a.state === 'walk') {
            const d = A.birdSteer(a, a.tx, a.tz, a.sp.walk, dt);
            a.amp = 0.7; a.phase += dt * 4; a.head = 0;
            A.ground(a);
            if (d < 0.15 || a.t <= 0) { a.state = 'peck'; a.t = 1 + Math.random() * 4; }
        } else {
            a.amp = 0;
            // the spoonbill sweeps its bill side to side; the others stand and strike
            a.head = a.state === 'peck' ? (a.sp.key === 'spoonbill' || a.sp.key === 'flamingo' ? -0.95 : -0.6 - 0.4 * Math.max(0, Math.sin(A.time * 1.5 + a.ox * 9))) : 0.2;
            a.a1 = a.sp.key === 'spoonbill' && a.state === 'peck' ? Math.sin(A.time * 3 + a.oz) * 0.6 : a.a1 * 0.9;
            if (a.t <= 0) {
                a.state = Math.random() < 0.45 ? 'walk' : Math.random() < 0.75 ? 'peck' : 'look'; a.t = a.state === 'walk' ? 4 : 2 + Math.random() * 4;
                const ang = Math.random() * TAU, rr = Math.random() * Math.min(g.home.r, 10);
                a.tx = g.cx + a.ox * 0.7 + Math.cos(ang) * rr; a.tz = g.cz + a.oz * 0.7 + Math.sin(ang) * rr;
            }
        }
    }

    // An anhinga on its perch, wings out to dry; off when someone comes near, back later.
    anhinga(a, dt) {
        const A = this.A, P = A.P;
        a.t -= dt;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        if (a.state === 'dry') {
            a.flying = false; a.amp = 0; a.speed = 0; a.pitch = 0; a.roll = 0; a.a2 = 1;
            a.fold = 0; a.a3 = 0.2;           // (spread: the wings open and still)
            a.phase = 1.2;
            if (a.perch) { a.x = a.perch.x; a.y = a.perch.y; a.z = a.perch.z; }
            a.a1 = Math.sin(A.time * 0.3 + a.ox) * 0.6;
            if ((A.pFoot && dP < a.sp.flee) || A.events.some((e) => (e.x - a.x) ** 2 + (e.z - a.z) ** 2 < e.r * e.r)) {
                a.state = 'away'; a.t = 12; const ang = Math.random() * TAU; a.tx = a.x + Math.cos(ang) * 80; a.tz = a.z + Math.sin(ang) * 80; a.ty = a.y + 12;
            }
            return;
        }
        A.flyTo(a, a.tx, a.ty, a.tz, a.sp.fly, dt);
        if (a.t <= 0 && a.perch) {
            const d = Math.hypot(a.perch.x - a.x, a.perch.z - a.z);
            A.flyTo(a, a.perch.x, a.perch.y + Math.min(8, d * 0.3), a.perch.z, Math.max(3, Math.min(a.sp.fly, d)), dt);
            if (d < 0.8) { a.state = 'dry'; a.t = 30; }
        }
    }

    // Otters along the canals, manatees slow in the deep water (up to breathe now and then).
    swimmer(a, dt) {
        const A = this.A, W = this.world, h = a.group.home, sp = a.sp, P = A.P;
        a.t -= dt;
        const fish = sp.plan === 'fish';
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        const flee = !fish && A.pFoot && dP < sp.flee;
        if (a.t <= 0 || flee) {
            a.t = 6 + Math.random() * 10;
            for (let k = 0; k < 8; k++) {
                const ang = flee ? Math.atan2(a.x - P.x, a.z - P.z) + (Math.random() - 0.5) : Math.random() * TAU, rr = flee ? 25 : Math.random() * h.r;
                const x = flee ? a.x + Math.sin(ang) * rr : h.x + Math.cos(ang) * rr, z = flee ? a.z + Math.cos(ang) * rr : h.z + Math.sin(ang) * rr;
                if (W.waterLevelAt(x, z) - this.plan.heightAt(x, z) > (fish ? 1.2 : 0.5)) { a.tx = x; a.tz = z; break; }
            }
        }
        this.go(a, a.tx, a.tz, fish ? 0.5 : flee ? 2.5 : 0.9, dt, fish ? 0.6 : 2.5);
        const wl = W.waterLevelAt(a.x, a.z);
        if (fish) {
            a.surf = (a.surf || Math.random() * 10) + dt * 0.25;
            a.y = wl - 0.62 + Math.max(0, Math.sin(a.surf) - 0.85) * 2.2;
            a.pitch = 0; a.phase += dt * 1.2; a.amp = 0.25;
        } else {
            a.y = Math.max(W.groundAt(a.x, a.z), wl - 0.12);
            a.amp = 0.8; a.gait = 0; a.phase += dt * 6; a.a0 = Math.sin(A.time * 4) * 0.4;
        }
    }

    // Sharks: a nurse shark idles near the bottom; a bull shark circles and bites a swimmer.
    shark(a, dt, game) {
        const A = this.A, W = this.world, h = a.group.home, P = A.P, sp = a.sp;
        const wl = W.waterLevelAt(a.x, a.z), gy = W.groundAt(a.x, a.z);
        a.t -= dt; a.bite = Math.max(0, (a.bite || 0) - dt);
        const swimmer = A.pFoot && this.playerInWater(game);
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        if (sp.biter && swimmer && dP < 12 && a.bite <= 0) {
            this.go(a, P.x, P.z, 6, dt, 4);
            if (dP < 1.8) { a.bite = 4; game.weapons.damagePlayer(40, a.x, a.z); this.bites++; if (game.rig && game.rig.addShake) game.rig.addShake(0.5); A.call(a, 'splash', 1); }
        } else {
            if (a.t <= 0) {
                a.t = 4 + Math.random() * 8;
                for (let k = 0; k < 6; k++) { const ang = Math.random() * TAU, rr = Math.random() * h.r; const x = h.x + Math.cos(ang) * rr, z = h.z + Math.sin(ang) * rr; if (W.waterLevelAt(x, z) - this.plan.heightAt(x, z) > 1) { a.tx = x; a.tz = z; break; } }
            }
            this.go(a, a.tx, a.tz, sp.biter ? 2.2 : 0.7, dt, 1.2);
        }
        a.y = sp.biter ? Math.max(gy + 0.3, wl - 0.75) : Math.max(gy + 0.25, wl - 1.6);
        a.pitch = 0; a.phase += dt * (2 + a.speed * 2); a.amp = 0.35;
    }

    // A turtle on a bank; into the water when someone comes near, out again later.
    basker(a, dt) {
        const A = this.A, W = this.world, P = A.P;
        a.t -= dt;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        if (a.state === 'bask') {
            a.crouch = 1; a.speed = 0; a.amp = 0; a.y = W.groundAt(a.x, a.z);
            if ((A.pFoot && dP < a.sp.flee) || (A.pCar && A.pCar.speed > 3 && dP < 20)) { const w = this.waterNear(a.x, a.z, 20, 0.4); if (w) { a.state = 'off'; a.tx = w.x; a.tz = w.z; a.t = 6; } }
        } else if (a.state === 'off') {
            a.crouch = 0.3;
            const d = this.go(a, a.tx, a.tz, 1.2, dt, 4);
            a.y = Math.max(W.groundAt(a.x, a.z), W.waterLevelAt(a.x, a.z) - 0.25);
            a.amp = 1; a.phase += dt * 10;
            if (d < 0.4 || a.t <= 0) { a.state = 'under'; a.t = 25 + Math.random() * 20; A.call(a, 'splash', 0.35); }
        } else {
            a.y = W.waterLevelAt(a.x, a.z) - 0.35; a.amp = 0.4; a.phase += dt * 3;
            if (a.t <= 0) { const h = a.group.home; a.tx = h.x; a.tz = h.z; const d = this.go(a, a.tx, a.tz, 0.4, dt, 2); a.y = Math.max(W.groundAt(a.x, a.z), W.waterLevelAt(a.x, a.z) - 0.25); if (d < 0.5) { a.state = 'bask'; a.t = 20; } }
        }
    }

    // An iguana on a wall or at the foot of a palm, in the sun; it runs when someone comes near.
    iguana(a, dt) {
        const A = this.A, W = this.world, P = A.P;
        a.t -= dt;
        const dP = Math.hypot(P.x - a.x, P.z - a.z);
        if (a.state === 'bask') {
            a.crouch = 0.8; a.speed = 0; a.amp = 0;
            if (a.perch) { a.x = a.perch.x; a.y = a.perch.y; a.z = a.perch.z; } else a.y = W.groundAt(a.x, a.z);
            a.a1 = Math.sin(A.time * 0.5 + a.ox) * 0.4;
            if (A.pFoot && dP < a.sp.flee) { a.state = 'run'; a.t = 3; a.perch = null; const l = dP || 1; a.tx = a.x + (a.x - P.x) / l * 12; a.tz = a.z + (a.z - P.z) / l * 12; }
        } else {
            a.crouch = 0;
            A.steer(a, a.tx, a.tz, a.sp.run, dt, 6);
            if (a.t <= 0) { a.state = 'bask'; a.t = 20 + Math.random() * 30; }
        }
    }
}
