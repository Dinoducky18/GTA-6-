// (round 19) A local reflection probe round the camera, at High and Ultra.
//
// The sky probe (envprobe.js) gives every shiny surface the sky; what it cannot give is the street: the facades
// across the road in a car's flank, the shop fronts in a window, the lamps in a wet pavement where the road
// mirror does not reach. This probe is the scene itself, drawn into a small cube (64 or 128 pixels a face, 16-bit
// float, mip levels for rough surfaces) from a point in the street near the camera, out to 120 m.
//
//   rarely    a new cube when the camera has moved 60 m from the probe's point, or every 20 s (lights change)
//   spread    one face every third frame (every fourth at High), drawn into a second cube; when all six are done the
//             two swap and the box moves with them: a surface never sees a half-drawn probe
//   box       the lookup is box-projected: the reflected ray is followed to the side of a box round the probe's
//             point (90 x 90 m, from the ground to 35 m up: about a street canyon) and the cube is read in the
//             direction of that point, so the street lines up with where it really is, not as if infinitely far
//   fallback  where the cube saw nothing (beyond 150 m, the sky) its alpha is 0 and the sky probe shows; outside the
//             box it fades out
//
// The lighting chunk reads it (render/pbr.glsl.js, nhProbe*): one cube read per shiny pixel while it is on (a
// branch on a uniform), nothing compiled when it is switched. The player's own car and the player are not drawn
// into it (a car must not reflect itself).

import * as THREE from 'three';
import { PBR_UNIFORMS } from './pbr.glsl.js';


export class LocalProbe {
    constructor(size = 64) {
        this.size = size;
        this.cubes = [null, null];      // front (read), back (drawn)
        this.front = 0;
        this.face = 6;                  // the next face of the cycle (6: none running)
        this.center = new THREE.Vector3(1e9, 0, 0);
        this.next = new THREE.Vector3();
        // (three.js's own cube camera: its six cameras in the layout its cube textures are read with)
        this.rig = new THREE.CubeCamera(0.5, 120, null);
        this.cams = this.rig.children;
        this.lastCycle = -1e9;
        this.every = 1;                 // a face every n-th frame
        this.frame = 0;
        this.active = false;
        this.hide = null;               // () => objects not to draw into the probe (the player's car)
        this._hidden = [];
        this.onCamera = null;           // the pipeline's per-camera instance culling
        this.cycles = 0;
        this.ground = 0;
        this._t = new THREE.Vector3();
    }

    allocate(size) {
        this.release();
        this.size = size || this.size;
        for (let i = 0; i < 2; i++) {
            const rt = new THREE.WebGLCubeRenderTarget(this.size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
            rt.texture.name = `local probe ${i}`;
            this.cubes[i] = rt;
        }
        this.face = 6; this.center.set(1e9, 0, 0);
        PBR_UNIFORMS.nhProbeK.value.set(0, Math.log2(this.size), 0, 0);
    }
    release() {
        for (const c of this.cubes) if (c) c.dispose();
        this.cubes = [null, null];
        PBR_UNIFORMS.nhProbeK.value.x = 0;
        PBR_UNIFORMS.nhProbeMap.value = null;
    }
    get ready() { return !!this.cubes[0]; }
    get targets() {
        if (!this.cubes[0]) return [];
        const s = this.size, bytes = s * s * 6 * 8 * 4 / 3;
        return this.cubes.map((c, i) => ({ describe: () => ({ name: `local probe ${i}`, width: s, height: s, bytes }), dispose: () => {} }));
    }

    // Shown or not this frame (the pipeline: the level has it, the player's settings keep it)
    setActive(on) {
        this.active = on && this.ready && this.cycles > 0;
        PBR_UNIFORMS.nhProbeK.value.x = this.active ? 1 : 0;
    }

    // Is a face to be drawn this frame? Starts a new cycle when the camera has moved away or the probe is old.
    due(camera) {
        if (!this.ready) return false;
        this.frame++;
        if (this.face >= 6) {
            const now = performance.now();
            const p = camera.position;
            const far = (p.x - this.center.x) ** 2 + (p.z - this.center.z) ** 2 > 60 * 60;
            if (!far && now - this.lastCycle < 20000) return false;
            this.lastCycle = now;
            // the probe's point: a little ahead of the camera, at eye height over the street
            camera.getWorldDirection(this._t);
            this.next.set(p.x + this._t.x * 8, Math.max(p.y, this.ground + 2.5), p.z + this._t.z * 8);
            this.face = 0;
        }
        return this.frame % this.every === 0;
    }

    // One face of the back cube.
    render(renderer, scene) {
        if (this.face >= 6) return;
        const back = this.cubes[1 - this.front];
        if (this.rig.coordinateSystem !== renderer.coordinateSystem) { this.rig.coordinateSystem = renderer.coordinateSystem; this.rig.updateCoordinateSystem(); }
        this.rig.position.copy(this.next);
        this.rig.updateMatrixWorld(true);
        const cam = this.cams[this.face];
        const hid = this._hidden; hid.length = 0;
        if (this.hide) for (const o of this.hide()) if (o && o.visible) { o.visible = false; hid.push(o); }
        // (the wet-road mirror is the main camera's: not read from the probe's)
        const pk = PBR_UNIFORMS.nhPlanarK.value, pky = pk.y; pk.y = 0;
        const prevT = renderer.getRenderTarget(), prevF = renderer.getActiveCubeFace();
        const cc = renderer.getClearColor(this._cc || (this._cc = new THREE.Color())), ca = renderer.getClearAlpha();
        try {
            if (this.onCamera) this.onCamera(cam);
            renderer.setRenderTarget(back, this.face);
            renderer.setClearColor(0x000000, 0);
            renderer.clear(true, true, false);
            renderer.render(scene, cam);
        } finally {
            renderer.setRenderTarget(prevT, prevF);
            renderer.setClearColor(cc, ca);
            pk.y = pky;
            for (const o of hid) o.visible = true;
        }
        this.face++;
        if (this.face >= 6) {
            // the cycle is done: the new cube and its box are what the surfaces read from now on
            this.front = 1 - this.front;
            this.center.copy(this.next);
            const U = PBR_UNIFORMS;
            U.nhProbeMap.value = this.cubes[this.front].texture;
            U.nhProbeC.value.set(this.center.x, this.center.y, this.center.z, 0);
            U.nhProbeMin.value.set(this.center.x - 45, this.ground - 0.5, this.center.z - 45);
            U.nhProbeMax.value.set(this.center.x + 45, this.ground + 35, this.center.z + 45);
            this.cycles++;
        }
    }

    // Behind the loading screen: draws one face, so every program the probe's drawing needs is built.
    warm(renderer, scene) {
        if (!this.ready) return;
        const f = this.face; this.face = 0;
        this.next.set(0, 3, 0);
        this.render(renderer, scene);
        this.face = f < 6 ? f : 6;
    }
}
