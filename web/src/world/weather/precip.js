// What falls or blows past that is not rain: snow flakes, hailstones, dust and litter.
// Like the rain (world/rain.js) each kind is one instanced mesh of small quads that live
// in a box round the camera and are moved entirely in the vertex shader. The box is
// carried along by an offset the processor integrates from the wind, so the flakes never
// jump when the wind changes.

import * as THREE from 'three';

// How many of each by picture quality (the effects setting halves them: see apply()).
export const PRECIP_COUNT = {
    snow: { low: 1800, medium: 3500, high: 6000, ultra: 9000 },
    hail: { low: 500, medium: 900, high: 1500, ultra: 2200 },
    dust: { low: 220, medium: 420, high: 700, ultra: 1000 },
    litter: { low: 40, medium: 80, high: 140, ultra: 200 },
};

const VERT = /* glsl */`
    attribute vec4 aSeed;
    uniform vec3 uCam; uniform vec3 uOff; uniform vec3 uBox; uniform vec3 uVel; uniform float uSize; uniform float uStretch; uniform float uFlutter; uniform float uTime; uniform float uSpin;
    varying vec2 vUv; varying float vFade; varying float vSeed;
    void main() {
        vec3 p = aSeed.xyz * uBox + uOff * (0.7 + 0.6 * aSeed.w);
        p.x += sin(uTime * (0.7 + aSeed.w) + aSeed.x * 40.0) * uFlutter;
        p.z += cos(uTime * (0.6 + aSeed.y) + aSeed.z * 40.0) * uFlutter;
        p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
        vec3 toCam = normalize(cameraPosition - p);
        vec3 ay = uStretch > 0.0 ? normalize(uVel + vec3(0.0, -0.001, 0.0)) : vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 ax = normalize(cross(ay, toCam));
        if (uSpin > 0.0) {
            // litter tumbles: the quad turns about the view axis
            float a = uTime * (2.0 + 5.0 * aSeed.w) * uSpin + aSeed.x * 60.0, c = cos(a), s = sin(a);
            vec3 bx = ax * c + ay * s; ay = ay * c - ax * s; ax = bx;
        }
        float size = uSize * (0.6 + 0.8 * aSeed.w);
        vec3 wp = p + ax * position.x * size + ay * position.y * size * (1.0 + uStretch);
        vUv = position.xy;
        vSeed = aSeed.w;
        // fade out at the edge of the box, so that nothing pops
        vec3 e = abs(p - uCam) / (uBox * 0.5);
        vFade = 1.0 - smoothstep(0.8, 1.0, max(e.x, max(e.y, e.z)));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
    }`;
const FRAG = /* glsl */`
    uniform vec3 uColor; uniform vec3 uColor2; uniform float uAlpha; uniform float uSoft;
    varying vec2 vUv; varying float vFade; varying float vSeed;
    void main() {
        float r = length(vUv) * 2.0;
        float a = (uSoft < 0.0 ? 1.0 : smoothstep(1.0, uSoft, r)) * uAlpha * vFade;
        if (a < 0.004) discard;
        gl_FragColor = vec4(mix(uColor, uColor2, vSeed), a);
    }`;

export class Flakes {
    // o: { cap, box: [x, y, z], size, stretch, flutter, soft (edge softness 0..1, -1 a hard square), spin }
    constructor(scene, o) {
        const geo = new THREE.InstancedBufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
        const seeds = new Float32Array(o.cap * 4);
        for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
        geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
        geo.instanceCount = 0;
        this.cap = o.cap;
        this.count = o.cap;
        this.uniforms = {
            uCam: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...o.box) }, uVel: { value: new THREE.Vector3(0, -1, 0) },
            uSize: { value: o.size }, uStretch: { value: o.stretch || 0 }, uFlutter: { value: o.flutter || 0 }, uTime: { value: 0 }, uSpin: { value: o.spin || 0 },
            uColor: { value: new THREE.Color(1, 1, 1) }, uColor2: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 0 }, uSoft: { value: o.soft ?? 0.3 },
        };
        this.mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
        this.mesh = new THREE.Mesh(geo, this.mat);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 8;
        this.mesh.visible = false;
        scene.add(this.mesh);
        this.geo = geo;
        this.vel = new THREE.Vector3();
    }
    // amount 0..1 of the flakes shown, moving at vel (m/s)
    update(dt, time, camPos, amount, vx, vy, vz, alpha) {
        const u = this.uniforms;
        const n = amount > 0.02 ? Math.floor(this.count * Math.min(1, amount)) : 0;
        this.geo.instanceCount = n;
        this.mesh.visible = n > 0;
        this.vel.set(vx, vy, vz);
        u.uOff.value.addScaledVector(this.vel, dt);
        // (keep the offset small: large numbers lose precision in the shader)
        const b = u.uBox.value, o = u.uOff.value;
        if (Math.abs(o.x) > 4096) o.x %= b.x * 8; if (Math.abs(o.y) > 4096) o.y %= b.y * 8; if (Math.abs(o.z) > 4096) o.z %= b.z * 8;
        u.uVel.value.copy(this.vel);
        u.uCam.value.copy(camPos);
        u.uTime.value = time;
        u.uAlpha.value = alpha;
    }
}

export class Precip {
    constructor(scene, quality) {
        this.snow = new Flakes(scene, { cap: PRECIP_COUNT.snow.ultra, box: [34, 22, 34], size: 0.055, flutter: 0.35, soft: 0.2 });
        this.hail = new Flakes(scene, { cap: PRECIP_COUNT.hail.ultra, box: [30, 24, 30], size: 0.05, stretch: 5, soft: 0.5 });
        this.dust = new Flakes(scene, { cap: PRECIP_COUNT.dust.ultra, box: [70, 16, 70], size: 9, soft: 0.0 });
        this.litter = new Flakes(scene, { cap: PRECIP_COUNT.litter.ultra, box: [46, 7, 46], size: 0.16, soft: -1, spin: 1, flutter: 0.5 });
        this.litter.uniforms.uColor.value.setRGB(0.42, 0.3, 0.12); this.litter.uniforms.uColor2.value.setRGB(0.75, 0.72, 0.64);
        this.dust.mesh.renderOrder = 7;
        this.apply(quality.name, 1);
    }
    // Counts for a picture quality; k is 0.5 with reduced effects.
    apply(name, k = 1) {
        for (const kind of ['snow', 'hail', 'dust', 'litter']) this[kind].count = Math.round((PRECIP_COUNT[kind][name] || PRECIP_COUNT[kind].high) * k);
    }
    // w: the weather object (snow, hail, dust 0..1, windX, windZ, windSpeed); light: 0..1 how bright the day is
    update(dt, time, camPos, w, light, groundY) {
        const wx = w.windX * w.windSpeed, wz = w.windZ * w.windSpeed;
        const lum = 0.25 + 0.75 * light;
        // snow: slow, wandering; in a gale it flies level
        const s = this.snow;
        s.uniforms.uColor.value.setRGB(0.95, 0.97, 1.0).multiplyScalar(lum); s.uniforms.uColor2.value.copy(s.uniforms.uColor.value);
        s.uniforms.uSize.value = 0.05 + 0.03 * w.snow;
        s.uniforms.uStretch.value = w.windSpeed > 14 ? Math.min(3, (w.windSpeed - 14) * 0.25) : 0;
        s.update(dt, time, camPos, w.snow * 1.25, wx * 0.85, -(1.3 + 1.2 * w.snow), wz * 0.85, 0.9);
        // hail: straight down and fast
        const h = this.hail;
        h.uniforms.uColor.value.setRGB(0.92, 0.95, 1.0).multiplyScalar(lum); h.uniforms.uColor2.value.copy(h.uniforms.uColor.value);
        h.update(dt, time, camPos, w.hail * 1.2, wx * 0.5, -19, wz * 0.5, 0.95);
        // dust: big soft clouds going by at the speed of the wind, low over the ground
        const d = this.dust;
        d.uniforms.uColor.value.setRGB(0.66, 0.53, 0.36).multiplyScalar(lum); d.uniforms.uColor2.value.setRGB(0.74, 0.62, 0.45).multiplyScalar(lum);
        _c.copy(camPos); _c.y = Math.max(groundY + 5, camPos.y - 2);
        d.update(dt, time, _c, w.dust, wx, 0.2, wz, 0.085 + 0.06 * w.dust);
        // litter and leaves, lifted by a strong wind
        const lit = Math.max(0, Math.min(1, (w.windSpeed - 9) / 12));
        const l = this.litter;
        _c.y = groundY + 3.2;
        _c.x = camPos.x; _c.z = camPos.z;
        l.update(dt, time, _c, lit, wx * 0.7, -0.4, wz * 0.7, 0.9 * lum);
    }
}
const _c = new THREE.Vector3();
