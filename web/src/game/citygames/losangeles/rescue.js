// Lifeguard Rescue (round 23): at a lifeguard tower on the beach of Sunset Shores, somebody in the water is in trouble.
// Run down the sand, swim out to them (an orange float in the water marks them, an arm waving), and bring them back
// to the sand in front of the tower before the time runs out.
//
// Where: the lifeguard towers of the beach (world/cities/losangeles/beach.js, LA_SITES.BEACH.towers): the marker is
// on the boardwalk opposite the second one. The swimmer is put by rule, out beyond the breakers off a tower: 45 to 65 m
// from the water's edge and up to 60 m along the beach. The medals follow the distance there and back.
import * as THREE from 'three';
import { box, part, merge, hintedMaterial } from '../../../core/geom.js';
import { LA_SITES } from '../../../world/cities/losangeles/sites.js';
import { clock } from './util.js';
import { usd } from '../../prices.js';

const PAY = { GOLD: usd('reward', 1600), SILVER: usd('reward', 1000), BRONZE: usd('reward', 600) };      // (round 31: 2026 dollars, prices.js)
const NEAR = 3.5;          // metres from the swimmer to take hold of them
const SAND = 7;            // metres from the point on the sand to finish

export function rescue(CG, game) {
    let mesh = null, k = 0;
    const B = () => LA_SITES.BEACH;
    const tower = () => { const L = B(); return L && L.towers.length ? L.towers[Math.min(1, L.towers.length - 1)] : null; };
    // (the marker is on the boardwalk opposite the tower, the lifeguards' hut a run down the sand: within reach of the streets)
    const at = () => { const t = tower(); return t ? { x: t.x + 74, z: t.z, yaw: -Math.PI / 2 } : null; };
    // the swimmer: a head and a waving arm by an orange float
    const make = () => {
        if (mesh) return mesh;
        const S = [0, 0.7, 0, 0], P = [0, 0.5, 0.2, 0.6];
        const ring = new THREE.TorusGeometry(0.42, 0.12, 6, 14); ring.rotateX(Math.PI / 2);
        const ps = [part(new THREE.SphereGeometry(0.14, 8, 6), 0xc89070, 0, 0.16, 0, 0, 0, 0, S), box(0.1, 0.62, 0.1, 0xc89070, 0.2, 0.42, 0, S, 0, 0, -0.35), part(ring, 0xff6a1a, 0.55, 0.02, 0.3, 0, 0, 0, P)];
        ring.dispose();
        mesh = new THREE.Mesh(merge(ps), hintedMaterial()); for (const g of ps) g.dispose();
        mesh.name = 'la_rescue swimmer'; mesh.frustumCulled = false; mesh.visible = false;
        game.scene.add(mesh);
        return mesh;
    };
    const def = {
        id: 'la_rescue', name: 'Lifeguard Rescue', blurb: 'swim out to a swimmer in trouble and bring them back to the sand',
        kind: 'foot', at, color: 0xff3a2a, r: 3, unit: 's',
        start(run) {
            const L = B(), t = tower();
            if (!L || !t) { game.ui.message('The lifeguards are off duty', 3); return false; }
            k++;
            const along = (((k * 0.618) % 1) - 0.5) * 120, z = Math.max(L.surf.z0, Math.min(L.surf.z1, t.z + along));
            // (not under the pier)
            const zz = z > L.pier.z0 - 12 && z < L.pier.z1 + 12 ? L.pier.z0 - 14 : z;
            const out = 45 + ((k * 0.381) % 1) * 20;
            const who = { x: L.xc0 - out, z: zz, y: 0 };
            const sand = { x: t.x + 4, z: t.z };
            const there = Math.hypot(who.x - sand.x, who.z - sand.z), D = there * 2;
            // (about 1.6 m/s in the water and 5 m/s on the sand: a quick rescue is mostly swimming)
            const marks = [Math.round(D / 2.6), Math.round(D / 2.0), Math.round(D / 1.5)];
            const s = run.s = { who, sand, held: false, marks, limit: Math.round(D / 1.05) + 10, note: '' };
            const m = make(); m.position.set(who.x, -0.1, who.z); m.visible = true;
            game.ui.message(`Swimmer in trouble ${Math.round(out)} m out! Swim out to the orange float and bring them back to the sand: gold ${clock(marks[0])}.`, 6);
            return true;
        },
        update(run) {
            const s = run.s, P = game.playerPos();
            if (game.mode !== 'foot') return 'fail:A lifeguard swims: no vehicles';
            run.timer = s.limit - run.t;
            if (run.timer <= 0) return 'fail:Too late: the coastguard boat took them';
            if (!s.held) {
                run.note = 'Swim out to the swimmer';
                CG.route(s.who, 'Swimmer in trouble');
                // (the swimmer struggles: bobbing, the float drifting a little)
                if (mesh) { mesh.position.y = -0.12 + 0.1 * Math.sin(run.t * 3.1); mesh.rotation.y = 0.4 * Math.sin(run.t * 1.3); }
                if (CG.near(s.who, NEAR)) { s.held = true; game.ui.message('Got them! Back to the sand by the tower.', 3); if (game.audio) game.audio.beep(2); }
                return undefined;
            }
            run.note = 'Bring them back to the sand';
            CG.route(s.sand, 'The lifeguard tower');
            // (held: they come along a metre behind)
            if (mesh) { const yaw = game.player ? game.player.yaw || 0 : 0; mesh.position.set(P.x - Math.sin(yaw) * 1.1, Math.max(-0.1, game.world.groundAt(P.x, P.z) - 0.1), P.z - Math.cos(yaw) * 1.1); }
            if (!CG.near(s.sand, SAND)) return undefined;
            const t = Math.round(run.t * 100) / 100, medal = CG.medal(t, s.marks, true), pay = usd('reward', 300) + (PAY[medal] || 0);
            run.result = { score: t, unit: 's', low: true, pay, medal, text: `brought back in ${clock(t)}${medal ? '' : ` (bronze is ${clock(s.marks[2])})`}` };
            return 'done';
        },
        end() { if (mesh) mesh.visible = false; },
        auto(run, CG) {
            const s = run.s;
            if (!s) return;
            if (!s.held) CG.tp({ x: s.who.x + 1, z: s.who.z, y: 0 }); else CG.tp({ x: s.sand.x, z: s.sand.z, y: 3 });
        },
    };
    return def;
}
