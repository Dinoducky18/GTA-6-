// Round 16 (graphics load): soft dark patches on the ground under cars and people ("blob shadows").
//
// At Low and Very low (and always in the Mini edition) no shadow map is drawn for the world: the
// buildings' shade is baked (world/bakelight.js) and the sun's shadow maps are off. Without
// anything under them, cars and people look as if they float. This draws one soft oval under
// each car (its length and width, turned with it) and a small round one under each person,
// within BLOB_R metres of the camera: one instanced mesh of flat squares, one draw call, no
// lighting, nothing compiled after the start (compiled with everything else at the warm-up).
//
// On only where there are no real-time shadows (game.quality.plain and shadows off).
//
//   const blobs = new Blobs(game);  game.systems.push(blobs);   // update(dt) every frame

import * as THREE from 'three';
import { SPECS } from '../vehicles/carmodels.js';
import { PROFILES } from '../vehicles/carprofiles.js';

const MAX = 160;
const BLOB_R = 70;          // metres from the camera

function blobTexture() {
    const n = 32, data = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1;
        const r = Math.sqrt(x * x + y * y);
        const a = Math.max(0, Math.min(1, (1 - r) / 0.55));
        const o = (j * n + i) * 4;
        data[o] = data[o + 1] = data[o + 2] = Math.round(255 * a * a * (3 - 2 * a));
        data[o + 3] = 255;
    }
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
}

export class Blobs {
    constructor(game) {
        this.game = game;
        this.perfName = 'blobs';
        const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        this.mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, alphaMap: blobTexture(), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
        this.mat.name = 'blob shadows';
        this.mesh = new THREE.InstancedMesh(geo, this.mat, MAX);
        this.mesh.name = 'blob shadows';
        this.mesh.frustumCulled = false;
        this.mesh.castShadow = false; this.mesh.receiveShadow = false;
        this.mesh.count = 0;
        this.mesh.renderOrder = -1;         // (before the other see-through things: under smoke, glass and markers)
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        game.scene.add(this.mesh);
        this.n = 0;
        this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3();
        this._f = new THREE.Vector3(); this._up = new THREE.Vector3(0, 1, 0);
        this.on = false;
    }

    // a flat oval: centre, ground height, yaw (forward = sin, cos), length and width in metres
    put(x, y, z, yaw, len, wid) {
        if (this.n >= MAX) return;
        this._q.setFromAxisAngle(this._up, yaw);
        this._m.compose(this._p.set(x, y + 0.04, z), this._q, this._s.set(wid, 1, len));
        this.mesh.setMatrixAt(this.n++, this._m);
    }

    update() {
        const g = this.game, q = g.quality || {};
        const want = !!q.plain && !q.shadows && g.state !== 'title';
        if (!want) { if (this.on) { this.on = false; this.mesh.visible = false; } return; }
        if (!this.on) { this.on = true; this.mesh.visible = true; }
        const cam = g.camera.position, R2 = BLOB_R * BLOB_R, world = g.world;
        const near = (x, z) => (x - cam.x) ** 2 + (z - cam.z) ** 2 < R2;
        this.n = 0;
        // cars with their own physics (the player's, the police's, the ones knocked about)
        for (const v of g.vehicles || []) {
            const p = v.group ? v.group.position : v.pos;
            if (!p || !near(p.x, p.z) || (v.group && !v.group.visible)) continue;
            const S = v.spec || SPECS[v.kind];
            if (!S || !S.L) continue;
            this._f.set(0, 0, 1).applyQuaternion(v.group.quaternion);
            this.put(p.x, world.groundAt(p.x, p.z, p.y + 1), p.z, Math.atan2(this._f.x, this._f.z), S.L * 1.08, S.W * 1.25);
        }
        // the traffic
        const ag = g.traffic && g.traffic.agents;
        if (ag) for (const a of ag) {
            if (!near(a.x, a.z)) continue;        // (a car that became a physics car left the list: it is drawn above)
            const S = SPECS[a.kind] || PROFILES[a.kind];
            if (!S) continue;
            this.put(a.x, a.y, a.z, a.yaw, S.L * 1.08, S.W * 1.25);
        }
        // the parked cars round the camera
        const pk = g.parked && g.parked.buckets;
        if (pk) for (const b of pk.values()) {
            if (!b.length || !near(b[0].x, b[0].z)) continue;
            for (const c of b) {
                if (c.taken) continue;
                const S = PROFILES[c.kind] || SPECS[c.kind];
                if (S) this.put(c.x, c.y, c.z, c.rot || 0, S.L * 1.08, S.W * 1.25);
            }
        }
        // people on foot, the police on foot, the player
        const peds = g.peds && g.peds.list;
        if (peds) for (const p of peds) if (near(p.x, p.z) && !p.down) this.put(p.x, p.y, p.z, 0, 0.95, 0.95);
        // (round 29: the children, smaller patches: game/kids.js)
        const kids = g.kids && g.kids.list;
        if (kids) for (const k of kids) if (near(k.x, k.z)) this.put(k.x, k.y, k.z, 0, 0.62, 0.62);
        const off = g.officers && g.officers.list;
        if (off) for (const p of off) if (near(p.x, p.z) && !p.down) this.put(p.x, p.y, p.z, 0, 0.95, 0.95);
        const pl = g.player;
        if (pl && pl.pos && !g.vehicle) this.put(pl.pos.x, world.groundAt(pl.pos.x, pl.pos.z, pl.pos.y + 0.5), pl.pos.z, 0, 0.95, 0.95);
        this.mesh.count = this.n;
        if (this.n) this.mesh.instanceMatrix.needsUpdate = true;
        // softer by night (no sun: only the sky's light is kept from under them)
        const night = world.sky ? world.sky.night || 0 : 0;
        this.mat.opacity = 0.5 - 0.22 * night;
    }
}
