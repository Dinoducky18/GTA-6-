// Wet roads: what rain does to a surface, and the mirror image the water shows.
//
//   NH_WET_GLSL          (in pbr.glsl.js, option { wet: true }) nhWetSurface(): rain darkens a porous surface, smooths it, lays a
//                        film of water over it (the lighting chunk's coat layer with
//                        water's reflectance) and fills the low spots with standing
//                        water that is mirror-smooth; nhRainRipples(): the rings drops
//                        make on that water. Any material that adopted the lighting
//                        chunk with { coat: true, weather: true } can call them.
//   PlanarReflection     the scene drawn once more from under the road, mirrored in the
//                        road plane, into a small half-float target with mip levels
//                        (a rough wet surface reads a blurrier level). Lights, cars,
//                        buildings and the sky are all in it because it is the scene.
//                        The road material reads it where there is water (the chunk's
//                        { planar } option). Drawn only while the road is wet; at lower
//                        quality every other frame and smaller; on Low not at all (the
//                        water then reflects the environment map only).
//
// The mirror camera is the game's camera reflected in the plane, with its near plane
// tilted to lie in the road (an oblique projection), so nothing under the road is
// drawn and no shader needs a clip plane (which would be a second set of programs).

import * as THREE from 'three';
import { Target } from './fsq.js';
import { PBR_UNIFORMS } from './pbr.glsl.js';

const _n = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _view = new THREE.Vector3(), _look = new THREE.Vector3(), _t = new THREE.Vector3();
const _rot = new THREE.Matrix4(), _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4();

export class PlanarReflection {
    constructor() {
        this.target = null;
        this.camera = new THREE.PerspectiveCamera();
        this.camera.matrixAutoUpdate = true;
        this.scale = 0.34; this.every = 1; this.frame = 0;
        this.hidden = [];            // objects not drawn in the mirror (the road itself, rain, the sea)
        this._was = [];
        this.planeY = 0;
        this.active = 0;             // fades in and out so the mirror does not pop
        this.maxDistance = 420;
        this.rendered = 0;
        this.levels = 5;
        this.onCamera = null;
    }

    exclude(obj) { if (obj && !this.hidden.includes(obj)) this.hidden.push(obj); }

    configure({ reflScale, reflEvery }) {
        if (reflScale) this.scale = reflScale;
        if (reflEvery) this.every = reflEvery;
    }

    // W, H: the scene's allocated size.
    allocate(W, H) {
        const w = Math.max(64, Math.round(W * this.scale)), h = Math.max(36, Math.round(H * this.scale));
        if (this.target && this.target.width === w && this.target.height === h) return false;
        this.release();
        this.target = new Target('road mirror', w, h, { depthBuffer: true, mips: true });
        PBR_UNIFORMS.nhPlanarMap.value = this.target.texture;
        this.levels = Math.max(2, Math.floor(Math.log2(h)) - 3);
        return true;
    }
    release() { if (this.target) { this.target.dispose(); this.target = null; PBR_UNIFORMS.nhPlanarMap.value = null; } }
    get targets() { return this.target ? [this.target] : []; }

    due() { return !!this.target && (this.frame++ % this.every) === 0; }

    // Shows or hides the mirror image in the materials (a quick fade, per frame).
    setActive(on) {
        this.active = Math.max(0, Math.min(1, this.active + (on && this.rendered > 0 ? 0.08 : -0.08)));
        if (!on) this.rendered = 0;
        PBR_UNIFORMS.nhPlanarK.value.set(this.planeY, this.active, this.levels, 0);
    }

    // f.planeY: the height of the road under the camera.
    render(renderer, scene, camera, f) {
        const y = f.planeY || 0;
        if (camera.position.y <= y + 0.05) return;         // under the road: no mirror
        // while the mirror is on, the plane follows the ground slowly (a jump would show)
        this.planeY = this.rendered > 0 ? this.planeY + (y - this.planeY) * 0.2 : y;
        const py = this.planeY, v = this.camera;
        _p.set(0, py, 0);
        _view.copy(_p).sub(camera.position).reflect(_n).negate().add(_p);
        _rot.extractRotation(camera.matrixWorld);
        _look.set(0, 0, -1).applyMatrix4(_rot).add(camera.position);
        _t.copy(_p).sub(_look).reflect(_n).negate().add(_p);
        v.position.copy(_view);
        v.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n);
        v.lookAt(_t);
        v.near = camera.near; v.far = Math.min(camera.far, this.maxDistance);
        v.fov = camera.fov; v.aspect = camera.aspect; v.zoom = camera.zoom;
        v.updateProjectionMatrix();
        v.updateMatrixWorld();
        // world position -> texture coordinate of the mirror image
        const m = PBR_UNIFORMS.nhPlanarMatrix.value;
        m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
        // the near plane into the road plane (Lengyel's oblique frustum)
        _plane.setFromNormalAndCoplanarPoint(_n, _p).applyMatrix4(v.matrixWorldInverse);
        _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
        const pm = v.projectionMatrix, e = pm.elements;
        _q.x = (Math.sign(_clip.x) + e[8]) / e[0];
        _q.y = (Math.sign(_clip.y) + e[9]) / e[5];
        _q.z = -1;
        _q.w = (1 + e[10]) / e[14];
        _clip.multiplyScalar(2 / _clip.dot(_q));
        e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z + 1 - 0.003; e[14] = _clip.w;
        const was = this._was;
        was.length = 0;
        for (const o of this.hidden) { was.push(o.visible); o.visible = false; }
        const k = PBR_UNIFORMS.nhPlanarK.value.y;
        PBR_UNIFORMS.nhPlanarK.value.y = 0;                // no mirror in the mirror
        renderer.setRenderTarget(this.target.rt);
        if (this.onCamera) this.onCamera(v);       // (render/instcull.js: the instances this camera sees)
        renderer.render(scene, v);
        PBR_UNIFORMS.nhPlanarK.value.y = k;
        for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = was[i];
        this.rendered++;
    }
}
