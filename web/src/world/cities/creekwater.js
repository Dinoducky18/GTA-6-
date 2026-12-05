// (round 23) A city's creeks, the water (browser: three.js). Each creek's water is a ribbon at its own level, a little
// wider than its channel's floor so its edges sink under the banks, laid in pieces of about 600 m that are drawn only
// near the camera. Not over a road (creeks.js creekCrossings: the road keeps its ground), not under a building, not where
// the map has the creek in a culvert, not on a river (the game's own water fills a river's bed). One material for all:
// a dark green-brown, smooth and see-through, with the sea's ripple map sliding downstream (two textures at most: the
// ripples and the sky's reflection; the 16-texture limit is far off). Nothing is allocated per frame.
import * as THREE from 'three';
import { CREEK_LINES, CREEKS_ON, CREEK_CONST, creekCrossings, riverAt } from './creeks.js';
import { ROAD_BY_ID, ANY_ROAD } from '../plan.js';
import { addVehicleSpawns } from '../../game/airsea/spawns.js';

const PIECE = 600, NEAR = 2600;

export class CreekWater {
    constructor(game) {
        this.game = game;
        const w = game.world;
        this.crossings = creekCrossings(w.plan, ROAD_BY_ID, ANY_ROAD);
        const ripples = w.water && w.water.normals ? w.water.normals.clone() : null;
        if (ripples) { ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping; ripples.repeat.set(0.12, 0.12); ripples.needsUpdate = true; }
        this.ripples = ripples;
        this.mat = new THREE.MeshStandardMaterial({ color: 0x2c4a3c, roughness: 0.06, metalness: 0.15, normalMap: ripples || null, normalScale: new THREE.Vector2(0.35, 0.35) });
        this.group = new THREE.Group(); this.group.name = 'creeks';
        this.pieces = [];
        this.stats = { pieces: 0, metres: 0, lines: 0 };
        for (const L of CREEK_LINES) if (!L.river) this.addLine(L);
        game.scene.add(this.group);
        this.t = 0; this.tick = 0;
    }
    // the ribbon of one line, in pieces: a sample has water when it is not blocked, not on a road, not in a culvert, not in a river
    addLine(L) {
        const S = L.s, half = L.w / 2 + CREEK_CONST.BANK * 0.3;
        // (and only where the ground as it was finally laid holds it: its floor under the water, a bank over it on each side)
        const H = (x, z) => this.game.world.plan.heightAt(x, z);
        const wet = S.map((s, k) => {
            if (s.b || s.r || s.u || riverAt(s.x, s.z) >= 0) return false;
            const a = S[Math.max(0, k - 1)], b = S[Math.min(S.length - 1, k + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, o = half + 3;
            return H(s.x, s.z) < s.y - 0.3 && H(s.x - dz / l * o, s.z + dx / l * o) > s.y + 0.05 && H(s.x + dz / l * o, s.z - dx / l * o) > s.y + 0.05;
        });
        let pos = [], uv = [], idx = [], n = 0, along = 0, len = 0, cx = 0, cz = 0, cnt = 0;
        const flush = () => {
            if (idx.length) {
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
                g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
                g.setIndex(idx); g.computeVertexNormals();
                const m = new THREE.Mesh(g, this.mat); m.name = `creek:${L.name}`; m.renderOrder = 2;
                this.group.add(m);
                this.pieces.push({ m, x: cx / cnt, z: cz / cnt });
                this.stats.pieces++; this.stats.metres += len;
            }
            pos = []; uv = []; idx = []; n = 0; len = 0; cx = 0; cz = 0; cnt = 0;
        };
        let prev = -1;
        for (let k = 0; k < S.length; k++) {
            if (!wet[k]) { if (prev >= 0) flush(); prev = -1; continue; }
            const s = S[k], a = S[Math.max(0, k - 1)], b = S[Math.min(S.length - 1, k + 1)];
            const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
            if (prev >= 0) { const d = Math.hypot(s.x - S[prev].x, s.z - S[prev].z); along += d; len += d; }
            pos.push(s.x + nx * half, s.y, s.z + nz * half, s.x - nx * half, s.y, s.z - nz * half);
            uv.push(-half, along, half, along);
            if (prev >= 0) { const i = n - 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }      // (facing up)
            n += 2; cx += s.x; cz += s.z; cnt++;
            prev = k;
            if (len > PIECE) { flush(); pos.push(s.x + nx * half, s.y, s.z + nz * half, s.x - nx * half, s.y, s.z - nz * half); uv.push(-half, along, half, along); n = 2; cx = s.x; cz = s.z; cnt = 1; }
        }
        flush();
        this.stats.lines++;
    }
    update(dt) {
        this.t += dt;
        if (this.ripples) this.ripples.offset.y = -this.t * 0.06;
        this.tick -= dt; if (this.tick > 0) return; this.tick = 0.5;
        const c = this.game.camera; if (!c) return;
        const cx = c.position.x, cz = c.position.z;
        for (let i = 0; i < this.pieces.length; i++) { const p = this.pieces[i]; p.m.visible = (p.x - cx) ** 2 + (p.z - cz) ** 2 < NEAR * NEAR; }
    }
}
export function installCreeks(game) {
    if (!CREEKS_ON || !CREEK_LINES.length) return null;
    const cw = game.creeks = new CreekWater(game);
    // a speedboat on each river, at the middle of the stretch nearest the city (the river is deep enough: creeks.js)
    const rows = [];
    for (const L of CREEK_LINES) {
        if (!L.river) continue;
        let best = null, bd = 1e18; for (const s of L.s) { const d = s.x * s.x + s.z * s.z; if (d < bd) { bd = d; best = s; } }
        if (best) rows.push({ id: `river-boat-${rows.length}`, kind: 'boat', type: 1, x: best.x, z: best.z, yaw: 0, find: 'water', r: 160, label: `Speedboat (${L.name})` });
    }
    if (rows.length) addVehicleSpawns(cw.boatRows = rows);
    cw.perfName = 'creeks';
    game.systems.push(cw);
    return cw;
}
