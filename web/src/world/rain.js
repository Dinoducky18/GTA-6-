// Rain, entirely on the graphics card: nothing is uploaded per frame, only a handful of
// numbers (time, camera, wind) change.
//   streaks    thousands of drops in a box that wraps round the camera; each is a quad
//              stretched along its own velocity as the camera sees it (the fall, the
//              wind and the camera's own motion: at speed the rain comes at you), lit
//              by the time of day, thinned out close to the lens
//   splashes   rings that open and fade on the ground where drops land, on a grid of
//              cells round the camera, each cell with its own moment
//   lightning  a bolt now and then in storms
// Drops on the lens in heavy rain are part of the final pass (render/grade.js).
// The interface is the old one: new Rain(scene, count), .count, .mesh, .bolt,
// update(dt, time, camPos, weather, light), strike(camPos).

import * as THREE from 'three';
import { MINI } from '../core/edition.js';
// (round 30, sbs-r30-graphics) Light and Full: thinner, fainter streaks (thick white streaks hid the wet street); Mini as it was
const RAIN_W = MINI ? '0.018' : '0.011', RAIN_A = MINI ? '0.34' : '0.24';

const QUAD = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0];

export class Rain {
    constructor(scene, count) {
        this.count = count;
        const cap = Math.max(count, 12000);   // room for the ultra count, so quality can change in play
        this.cap = cap;
        const geo = new THREE.InstancedBufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(QUAD, 3));
        const seeds = new Float32Array(cap * 4);
        for (let i = 0; i < cap * 4; i++) seeds[i] = Math.random();
        geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
        geo.instanceCount = 0;
        this.uniforms = {
            uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(2, 1) },
            uAmount: { value: 0 }, uColor: { value: new THREE.Color(0.7, 0.75, 0.8) }, uCamVel: { value: new THREE.Vector3() },
            uGround: { value: 0 },
        };
        this.mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: /* glsl */`
                attribute vec4 aSeed;
                uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; uniform vec3 uCamVel;
                varying float vA;
                const vec3 BOX = vec3(36.0, 26.0, 36.0);
                void main() {
                    float speed = 11.0 + aSeed.w * 4.0;
                    vec3 p = aSeed.xyz * BOX;
                    p.y -= uTime * speed;
                    p.xz += uWind * uTime * 0.6;
                    p = mod(p - uCam + BOX * 0.5, BOX) - BOX * 0.5 + uCam;
                    // the streak lies along the drop's velocity relative to the camera
                    vec3 vel = vec3(uWind.x * 0.6, -speed, uWind.y * 0.6) - uCamVel * 0.5;
                    vec3 dir = normalize(vel);
                    float len = (1.1 + aSeed.w * 0.7) * (0.75 + 0.02 * length(vel));
                    float d = length(cameraPosition - p);
                    vec3 toCam = (cameraPosition - p) / max(d, 1e-3);
                    vec3 side = normalize(cross(dir, toCam)) * ${RAIN_W} * (1.0 + d * 0.04);
                    vec3 wp = p + side * position.x * 2.0 - dir * position.y * len;
                    // bright at the head, gone at the tail; drops right at the lens fade out
                    vA = ((1.0 - position.y) * 0.9 + 0.1) * smoothstep(0.6, 2.5, d) * (0.7 + 0.6 * aSeed.z);
                    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
                }`,
            fragmentShader: /* glsl */`
                uniform vec3 uColor; uniform float uAmount;
                varying float vA;
                void main() { gl_FragColor = vec4(uColor, ${RAIN_A} * vA * uAmount); }      // (round 25: fainter, as rain shows in a photograph at a normal shutter: 0.5 before)`,
            transparent: true,
            depthWrite: false,
            fog: false,
            // the streak is turned to face the camera in the shader and its winding
            // depends on the fall direction: draw both sides
            side: THREE.DoubleSide,
        });
        this.mesh = new THREE.Mesh(geo, this.mat);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 8;
        scene.add(this.mesh);
        this.geo = geo;

        // ---- splashes: one flat quad per cell of a grid round the camera
        const scap = Math.max(1, Math.floor(cap / 5));
        this.splashCap = scap;
        const sgeo = new THREE.InstancedBufferGeometry();
        sgeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
        const sseed = new Float32Array(scap * 4);
        for (let i = 0; i < scap * 4; i++) sseed[i] = Math.random();
        sgeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sseed, 4));
        sgeo.instanceCount = 0;
        this.splashMat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: /* glsl */`
                attribute vec4 aSeed;
                uniform float uTime; uniform vec3 uCam; uniform float uGround;
                varying vec2 vP; varying float vLife; varying float vFade;
                const float AREA = 28.0;
                void main() {
                    // each splash has its own rhythm; at every new life it lands somewhere else
                    float rate = 2.2 + aSeed.w * 2.0;
                    float t = uTime * rate + aSeed.z * 17.0;
                    float n = floor(t);
                    vLife = fract(t);
                    vec2 h = fract(sin(vec2(dot(aSeed.xy + n * 0.013, vec2(127.1, 311.7)), dot(aSeed.xy + n * 0.013, vec2(269.5, 183.3)))) * 43758.5453);
                    vec2 c = h * AREA;
                    c = mod(c - uCam.xz + AREA * 0.5, AREA) - AREA * 0.5 + uCam.xz;
                    float r = 0.035 + 0.13 * vLife;
                    vec3 wp = vec3(c.x + position.x * r, uGround + 0.03, c.y + position.z * r);
                    vP = position.xz;
                    float d = length(wp.xz - uCam.xz);
                    vFade = (1.0 - smoothstep(AREA * 0.3, AREA * 0.5, d));
                    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
                }`,
            fragmentShader: /* glsl */`
                uniform vec3 uColor; uniform float uAmount;
                varying vec2 vP; varying float vLife; varying float vFade;
                void main() {
                    float r = length(vP);
                    float ring = smoothstep(0.2, 0.0, abs(r - 0.78)) + (1.0 - smoothstep(0.0, 0.3, r)) * (1.0 - vLife) * 0.8;
                    float a = ring * (1.0 - vLife) * (1.0 - vLife) * vFade * uAmount;
                    if (a < 0.01) discard;
                    gl_FragColor = vec4(uColor * 1.25, a * 0.6);
                }`,
            transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
        });
        this.splash = new THREE.Mesh(sgeo, this.splashMat);
        this.splash.frustumCulled = false;
        this.splash.renderOrder = 7;
        scene.add(this.splash);
        this.groundAt = null;        // (x, z) => height of the ground: set by whoever knows the world

        // lightning bolt
        this.bolt = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 1, fog: false, toneMapped: false }));
        this.bolt.frustumCulled = false;
        this.bolt.visible = false;
        scene.add(this.bolt);
        this.boltT = 0;
        this.lastCam = new THREE.Vector3();
    }

    strike(camPos) {
        const pts = [];
        const a = Math.random() * Math.PI * 2, d = 400 + Math.random() * 700;
        let x = camPos.x + Math.cos(a) * d, z = camPos.z + Math.sin(a) * d, y = 420;
        while (y > 5) {
            const nx = x + (Math.random() - 0.5) * 40, nz = z + (Math.random() - 0.5) * 40, ny = y - 20 - Math.random() * 30;
            pts.push(x, y, z, nx, ny, nz);
            if (Math.random() < 0.25) {
                const bx = nx + (Math.random() - 0.5) * 60, bz = nz + (Math.random() - 0.5) * 60;
                pts.push(nx, ny, nz, bx, ny - 40, bz);
            }
            x = nx; y = ny; z = nz;
        }
        this.bolt.geometry.dispose();
        this.bolt.geometry = new THREE.BufferGeometry();
        this.bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        this.bolt.visible = true;
        this.boltT = 0.25;
        return d;
    }

    update(dt, time, camPos, weather, light) {
        const amt = weather.rain;
        const on = amt > 0.02;
        const n = Math.min(this.cap, this.count);
        this.geo.instanceCount = on ? Math.floor(n * Math.min(1, amt * 1.2)) : 0;
        this.mesh.visible = on;
        this.splash.geometry.instanceCount = on ? Math.min(this.splashCap, Math.floor(n / 5 * Math.min(1, amt * 1.3))) : 0;
        this.splash.visible = on;
        const u = this.uniforms;
        u.uTime.value = time;
        u.uCam.value.copy(camPos);
        u.uAmount.value = Math.min(1, amt * 1.5);
        u.uWind.value.set(weather.wind * 6, weather.wind * 3);
        if (dt > 0) u.uCamVel.value.copy(camPos).sub(this.lastCam).divideScalar(dt).clampLength(0, 40);
        this.lastCam.copy(camPos);
        if (on && this.groundAt) u.uGround.value = this.groundAt(camPos.x, camPos.z, camPos.y + 1);
        u.uColor.value.setRGB(0.62, 0.68, 0.76).multiplyScalar(0.3 + 0.7 * light);
        if (this.boltT > 0) { this.boltT -= dt; this.bolt.material.opacity = Math.max(0, this.boltT * 4); if (this.boltT <= 0) this.bolt.visible = false; }
    }
}
