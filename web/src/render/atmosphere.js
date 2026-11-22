// The sky's colour from the air itself: sunlight scattered once by molecules (Rayleigh:
// blue overhead, red when the path is long) and by haze (Mie: the white glow round the
// sun and along the horizon), with ozone taking some orange out at twilight, in a
// round atmosphere, so the upper air is still lit after the sun has set.
//
// The model is integrated in two places from the same numbers:
//   on the graphics card   into a small table (64 x 32: angle from the sun's bearing
//                          across, height above the horizon up), redrawn only when the
//                          sun has moved a little; the sky dome, the reflection probe
//                          and the sea look the colour up there (one texture read)
//   in JavaScript          for the handful of colours the rest of the game needs: the
//                          sun's own colour after its path through the air (the light on
//                          the city), the zenith and the horizon (fog, ambient light,
//                          the unlit side of clouds)
// so the light, the fog and the sky always agree, at every minute of the day. The moon
// lights the same air very faintly, and a floor of night glow keeps the night sky from
// being black.

import * as THREE from 'three';

// kilometres; scattering per kilometre for red, green, blue
const RE = 6360, RA = 6420, HR = 8, HM = 1.2;
const BR = [5.802e-3, 13.558e-3, 33.1e-3];
const BM = 3.996e-3, BME = 4.44e-3, G = 0.8;
const BO = [0.65e-3, 1.881e-3, 0.085e-3];
const CAM_H = 0.05;
// What sunlight is worth in the game's units (chosen so that a clear noon sky is about as
// bright as the painted one was), and a small push towards a deeper blue.
const SUN_E = 13.5, TINT = [0.86, 0.97, 1.16];
const VIEW_STEPS = 16, LIGHT_STEPS = 6;

const LUT_W = 64, LUT_H = 32;

const MODEL_GLSL = /* glsl */`
const float RE = ${RE.toFixed(1)}, RA = ${RA.toFixed(1)}, HR = ${HR.toFixed(1)}, HM = ${HM.toFixed(1)};
const vec3 BR = vec3(${BR.join(', ')});
const float BM = ${BM}, BME = ${BME}, GM = ${G.toFixed(2)};
const vec3 BO = vec3(${BO.join(', ')});
vec3 dens(float h) { return vec3(exp(-h / HR), exp(-h / HM), max(0.0, 1.0 - abs(h - 25.0) / 15.0)); }
// distance along the ray to the sphere of radius R round the planet's centre (-1: missed)
float hitOut(vec3 ro, vec3 rd, float R) {
    float b = dot(ro, rd), c = dot(ro, ro) - R * R, d = b * b - c;
    return d < 0.0 ? -1.0 : -b + sqrt(d);
}
bool hitsGround(vec3 ro, vec3 rd) {
    float b = dot(ro, rd), c = dot(ro, ro) - RE * RE, d = b * b - c;
    return d > 0.0 && -b - sqrt(d) > 0.0;
}
// light of one sun scattered once towards the eye, for a sun of irradiance 1
vec3 scatter(vec3 rd, vec3 sun) {
    vec3 ro = vec3(0.0, RE + ${CAM_H}, 0.0);
    float tmax = hitOut(ro, rd, RA);
    vec3 sumR = vec3(0.0), sumM = vec3(0.0), sumA = vec3(0.0), od = vec3(0.0);
    float tp = 0.0;
    for (int i = 0; i < ${VIEW_STEPS}; i++) {
        // short steps near the eye, where the air is thick
        float a = (float(i) + 1.0) / ${VIEW_STEPS}.0, tn = tmax * a * a, dt = tn - tp, t = 0.5 * (tn + tp);
        tp = tn;
        vec3 p = ro + rd * t;
        vec3 d = dens(length(p) - RE) * dt;
        od += d;
        sumA += exp(-(BR * od.x + BME * od.y)) * d.x;
        if (hitsGround(p, sun)) continue;        // in the planet's shadow
        float ts = hitOut(p, sun, RA) / ${LIGHT_STEPS}.0;
        vec3 ods = vec3(0.0);
        for (int j = 0; j < ${LIGHT_STEPS}; j++) ods += dens(length(p + sun * (float(j) + 0.5) * ts) - RE) * ts;
        vec3 tr = exp(-(BR * (od.x + ods.x) + BME * (od.y + ods.y) + BO * (od.z + ods.z)));
        sumR += tr * d.x; sumM += tr * d.y;
    }
    float mu = dot(rd, sun);
    float pr = 0.0596831 * (1.0 + mu * mu);
    float g2 = GM * GM;
    float pm = 0.1193662 * ((1.0 - g2) * (1.0 + mu * mu)) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * GM * mu, 1.5));
    // light that was scattered more than once: the whole sky lights the air a little, from
    // every side, and goes on doing so for a while after sunset (a fitted term, not integrated)
    float ms = smoothstep(-0.33, 0.12, sun.y);
    return pr * BR * sumR + pm * BM * sumM + 0.0796 * 0.25 * ms * ms * BR * sumA * vec3(0.45, 0.78, 1.0);
}`;

const LUT_FRAG = /* glsl */`
${MODEL_GLSL}
uniform vec2 uSun;          // the sun's height (sine), what its light is worth
uniform vec2 uMoon;         // the same for the moon
uniform vec3 uNightZenith; uniform vec3 uNightHorizon; uniform vec3 uTint;
void main() {
    float e = vUv.y * vUv.y * 1.5707963, phi = vUv.x * 3.14159265;
    vec3 rd = vec3(cos(e) * cos(phi), sin(e), cos(e) * sin(phi));
    float ch = sqrt(max(0.0, 1.0 - uSun.x * uSun.x));
    vec3 c = scatter(rd, vec3(ch, uSun.x, 0.0)) * uSun.y;
    // the moon: the same air, its bearing does not matter for so faint a light
    if (uMoon.y > 0.0) {
        float cm = sqrt(max(0.0, 1.0 - uMoon.x * uMoon.x));
        c += scatter(rd, vec3(0.0, uMoon.x, cm)) * uMoon.y;
    }
    c *= uTint;
    c += mix(uNightHorizon, uNightZenith, pow(max(rd.y, 0.0), 0.45));
    o = vec4(c, 1.0);
}`;

// The lookup every sky shader uses (needs uSunDir and uSkyLut).
export const SKY_LUT_GLSL = /* glsl */`
uniform sampler2D uSkyLut;
vec3 nhSky(vec3 dir) {
    float v = sqrt(asin(clamp(dir.y, 0.0, 1.0)) / 1.5707963);
    vec2 a = dir.xz / max(length(dir.xz), 1e-4), s = uSunDir.xz / max(length(uSunDir.xz), 1e-4);
    float u = acos(clamp(dot(a, s), -1.0, 1.0)) / 3.14159265;
    return texture2D(uSkyLut, vec2(u * ${((LUT_W - 1) / LUT_W).toFixed(6)} + ${(0.5 / LUT_W).toFixed(6)}, v * ${((LUT_H - 1) / LUT_H).toFixed(6)} + ${(0.5 / LUT_H).toFixed(6)})).rgb;
}`;

// ---- the same model in JavaScript (a few rays per update)
const dens = (h, out) => { out[0] = Math.exp(-h / HR); out[1] = Math.exp(-h / HM); out[2] = Math.max(0, 1 - Math.abs(h - 25) / 15); return out; };
const hitOut = (ox, oy, oz, dx, dy, dz, R) => { const b = ox * dx + oy * dy + oz * dz, c = ox * ox + oy * oy + oz * oz - R * R, d = b * b - c; return d < 0 ? -1 : -b + Math.sqrt(d); };
const hitsGround = (ox, oy, oz, dx, dy, dz) => { const b = ox * dx + oy * dy + oz * dz, c = ox * ox + oy * oy + oz * oz - RE * RE, d = b * b - c; return d > 0 && -b - Math.sqrt(d) > 0; };
const _d = [0, 0, 0], _ds = [0, 0, 0];

// Light of a sun of irradiance 1 scattered once towards the eye: out[3].
export function scatter(rx, ry, rz, sx, sy, sz, out) {
    const oy = RE + CAM_H;
    const tmax = hitOut(0, oy, 0, rx, ry, rz, RA);
    let sR0 = 0, sR1 = 0, sR2 = 0, sM0 = 0, sM1 = 0, sM2 = 0, sA0 = 0, sA1 = 0, sA2 = 0, o0 = 0, o1 = 0, o2 = 0, tp = 0;
    for (let i = 0; i < VIEW_STEPS; i++) {
        const a = (i + 1) / VIEW_STEPS, tn = tmax * a * a, dt = tn - tp, t = 0.5 * (tn + tp);
        tp = tn;
        const px = rx * t, py = oy + ry * t, pz = rz * t;
        dens(Math.hypot(px, py, pz) - RE, _d);
        o0 += _d[0] * dt; o1 += _d[1] * dt; o2 += _d[2] * dt;
        sA0 += Math.exp(-(BR[0] * o0 + BME * o1)) * _d[0] * dt; sA1 += Math.exp(-(BR[1] * o0 + BME * o1)) * _d[0] * dt; sA2 += Math.exp(-(BR[2] * o0 + BME * o1)) * _d[0] * dt;
        if (hitsGround(px, py, pz, sx, sy, sz)) continue;
        const ts = hitOut(px, py, pz, sx, sy, sz, RA) / LIGHT_STEPS;
        let l0 = 0, l1 = 0, l2 = 0;
        for (let j = 0; j < LIGHT_STEPS; j++) {
            const k = (j + 0.5) * ts;
            dens(Math.hypot(px + sx * k, py + sy * k, pz + sz * k) - RE, _ds);
            l0 += _ds[0] * ts; l1 += _ds[1] * ts; l2 += _ds[2] * ts;
        }
        const t0 = Math.exp(-(BR[0] * (o0 + l0) + BME * (o1 + l1) + BO[0] * (o2 + l2)));
        const t1 = Math.exp(-(BR[1] * (o0 + l0) + BME * (o1 + l1) + BO[1] * (o2 + l2)));
        const t2 = Math.exp(-(BR[2] * (o0 + l0) + BME * (o1 + l1) + BO[2] * (o2 + l2)));
        sR0 += t0 * _d[0] * dt; sR1 += t1 * _d[0] * dt; sR2 += t2 * _d[0] * dt;
        sM0 += t0 * _d[1] * dt; sM1 += t1 * _d[1] * dt; sM2 += t2 * _d[1] * dt;
    }
    const mu = rx * sx + ry * sy + rz * sz;
    const pr = 0.0596831 * (1 + mu * mu), g2 = G * G;
    const pm = 0.1193662 * ((1 - g2) * (1 + mu * mu)) / ((2 + g2) * Math.pow(1 + g2 - 2 * G * mu, 1.5));
    let ms = Math.min(1, Math.max(0, (sy + 0.33) / 0.45)); ms = ms * ms * (3 - 2 * ms); ms = 0.0796 * 0.25 * ms * ms;
    out[0] = pr * BR[0] * sR0 + pm * BM * sM0 + ms * BR[0] * sA0 * 0.45;
    out[1] = pr * BR[1] * sR1 + pm * BM * sM1 + ms * BR[1] * sA1 * 0.78;
    out[2] = pr * BR[2] * sR2 + pm * BM * sM2 + ms * BR[2] * sA2;
    return out;
}

// How much of a sun's light at height `sinE` reaches the ground: out[3].
export function transmittance(sinE, out) {
    const sy = Math.max(sinE, -0.02), sx = Math.sqrt(Math.max(0, 1 - sy * sy));
    const oy = RE + CAM_H, N = 24;
    const ts = hitOut(0, oy, 0, sx, sy, 0, RA) / N;
    let l0 = 0, l1 = 0, l2 = 0;
    for (let j = 0; j < N; j++) {
        const k = (j + 0.5) * ts;
        dens(Math.hypot(sx * k, oy + sy * k) - RE, _ds);
        l0 += _ds[0] * ts; l1 += _ds[1] * ts; l2 += _ds[2] * ts;
    }
    for (let c = 0; c < 3; c++) out[c] = Math.exp(-(BR[c] * l0 + BME * l1 + BO[c] * l2));
    return out;
}

const NIGHT_ZENITH = [0.0016, 0.0032, 0.0105], NIGHT_HORIZON = [0.0052, 0.0085, 0.021];
const MOON_E = 0.022;

export class Atmosphere {
    constructor() {
        this.target = null;
        this.texture = null;
        this.material = null;
        this.lastSun = 9; this.lastMoon = 9; this.lastMoonE = -1;
        this.sunY = 1; this.moonY = -1; this.moonE = 0;
        this.updates = 0;
        this.sun = new THREE.Color(1, 1, 1);        // the sun's light after the air, brightest channel 1
        this.sunDim = 1;                            // and how much of it is left (0..1)
        this.zenith = new THREE.Color();
        this.horizon = new THREE.Color();
        this._a = [0, 0, 0];
    }

    // The colours the game's lights and fog use (cheap: three rays in JavaScript).
    // sunY, moonY: the sine of each height above the horizon; moonLight: 0..1.
    colours(sunY, moonY, moonLight) {
        const a = this._a;
        this.sunY = sunY; this.moonY = moonY;
        transmittance(sunY, a);
        const m = Math.max(a[0], a[1], a[2], 1e-6);
        this.sun.setRGB(a[0] / m, a[1] / m, a[2] / m);
        this.sunDim = m;
        const ch = Math.sqrt(Math.max(0, 1 - sunY * sunY));
        const moonE = this.moonE = MOON_E * moonLight;
        const sky = (ry, rxz, out) => {
            scatter(0, ry, rxz, ch, sunY, 0, a);
            out.setRGB(a[0] * SUN_E * TINT[0], a[1] * SUN_E * TINT[1], a[2] * SUN_E * TINT[2]);
            if (moonE > 0) { scatter(0, ry, rxz, 0, moonY, Math.sqrt(Math.max(0, 1 - moonY * moonY)), a); out.r += a[0] * moonE * TINT[0]; out.g += a[1] * moonE * TINT[1]; out.b += a[2] * moonE * TINT[2]; }
            const k = Math.pow(Math.max(ry, 0), 0.45);
            out.r += NIGHT_HORIZON[0] + (NIGHT_ZENITH[0] - NIGHT_HORIZON[0]) * k; out.g += NIGHT_HORIZON[1] + (NIGHT_ZENITH[1] - NIGHT_HORIZON[1]) * k; out.b += NIGHT_HORIZON[2] + (NIGHT_ZENITH[2] - NIGHT_HORIZON[2]) * k;
        };
        sky(1, 0, this.zenith);
        sky(Math.sin(0.07), Math.cos(0.07), this.horizon);      // 4 degrees up, a quarter turn from the sun
    }

    // The table on the graphics card (made on first use). With no float targets it is
    // filled in JavaScript, 8 bits, stored as sRGB.
    init(renderer) {
        this.renderer = renderer;
        this.float = !!(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
        if (this.float) {
            this.target = new THREE.WebGLRenderTarget(LUT_W, LUT_H, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
            this.target.texture.name = 'nh.sky table';
            this.texture = this.target.texture;
            this.material = new THREE.RawShaderMaterial({
                name: 'nh.sky table', glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false,
                vertexShader: 'precision highp float;\nin vec3 position;\nout vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
                fragmentShader: `precision highp float;\nin vec2 vUv;\nout vec4 o;\n${LUT_FRAG}`,
                uniforms: {
                    uSun: { value: new THREE.Vector2(1, SUN_E) }, uMoon: { value: new THREE.Vector2(0, 0) },
                    uNightZenith: { value: new THREE.Vector3(...NIGHT_ZENITH) }, uNightHorizon: { value: new THREE.Vector3(...NIGHT_HORIZON) }, uTint: { value: new THREE.Vector3(...TINT) },
                },
            });
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
            this.mesh = new THREE.Mesh(g, this.material);
            this.mesh.frustumCulled = false;
            this.scene = new THREE.Scene();
            this.scene.add(this.mesh);
            this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        } else {
            this.data = new Uint8Array(LUT_W * LUT_H * 4);
            this.texture = new THREE.DataTexture(this.data, LUT_W, LUT_H, THREE.RGBAFormat);
            this.texture.colorSpace = THREE.SRGBColorSpace;
            this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        }
    }

    // Redraws the table when the light has moved enough to see (after colours()).
    // Returns true when it did: the reflection probe then follows.
    draw(renderer, force = false) {
        if (!this.texture) this.init(renderer);
        const sunY = this.sunY, moonY = this.moonY, moonE = this.moonE;
        if (!force && Math.abs(sunY - this.lastSun) < 0.0015 && Math.abs(moonY - this.lastMoon) < 0.01 && Math.abs(moonE - this.lastMoonE) < 0.0005) return false;
        this.lastSun = sunY; this.lastMoon = moonY; this.lastMoonE = moonE;
        this.updates++;
        if (this.float) {
            const u = this.material.uniforms, r = renderer;
            u.uSun.value.set(sunY, SUN_E); u.uMoon.value.set(moonY, moonE);
            const prev = r.getRenderTarget();
            r.setRenderTarget(this.target);
            r.render(this.scene, this.camera);
            r.setRenderTarget(prev);
        } else this.fillCpu(sunY, moonY, moonE);
        return true;
    }

    // The table without a float target: 8 bits, stored as sRGB (dim at night, good enough
    // for the lightest devices).
    fillCpu(sunY, moonY, moonE) {
        const a = this._a, ch = Math.sqrt(Math.max(0, 1 - sunY * sunY)), cm = Math.sqrt(Math.max(0, 1 - moonY * moonY));
        const enc = (v) => Math.max(0, Math.min(255, Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055))));
        for (let y = 0; y < LUT_H; y++) for (let x = 0; x < LUT_W; x++) {
            const v = (y + 0.5) / LUT_H, e = v * v * Math.PI / 2, phi = (x + 0.5) / LUT_W * Math.PI;
            const rx = Math.cos(e) * Math.cos(phi), ry = Math.sin(e), rz = Math.cos(e) * Math.sin(phi);
            scatter(rx, ry, rz, ch, sunY, 0, a);
            let r = a[0] * SUN_E, g = a[1] * SUN_E, b = a[2] * SUN_E;
            if (moonE > 0) { scatter(rx, ry, rz, 0, moonY, cm, a); r += a[0] * moonE; g += a[1] * moonE; b += a[2] * moonE; }
            const k = Math.pow(Math.max(ry, 0), 0.45), i = (y * LUT_W + x) * 4;
            this.data[i] = enc(r * TINT[0] + NIGHT_HORIZON[0] + (NIGHT_ZENITH[0] - NIGHT_HORIZON[0]) * k);
            this.data[i + 1] = enc(g * TINT[1] + NIGHT_HORIZON[1] + (NIGHT_ZENITH[1] - NIGHT_HORIZON[1]) * k);
            this.data[i + 2] = enc(b * TINT[2] + NIGHT_HORIZON[2] + (NIGHT_ZENITH[2] - NIGHT_HORIZON[2]) * k);
            this.data[i + 3] = 255;
        }
        this.texture.needsUpdate = true;
    }

    dispose() {
        if (this.target) this.target.dispose(); else this.texture.dispose();
        if (this.material) { this.material.dispose(); this.mesh.geometry.dispose(); }
    }
}
