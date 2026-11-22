// Sky and light: the sun and moon on their paths over latitude 34 north, a sky that
// turns from noon blue through sunset to a starry night, clouds that drift and thicken
// with the weather, fog, and the scene's lights and reflections that follow all of it.

import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/rng.js';

export const SKY_UNIFORMS = () => ({
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uCloudLit: { value: new THREE.Color() },
    uCloudDark: { value: new THREE.Color() },
    uCloud: { value: 0.3 },
    uOvercast: { value: 0 },
    uNight: { value: 0 },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uWind: { value: new THREE.Vector2(1, 0.3) },
    uStars: { value: 1 },
});

// GLSL shared by the sky dome and the water's reflections.
export const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uMoonDir;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunColor;
uniform vec3 uCloudLit; uniform vec3 uCloudDark;
uniform float uCloud; uniform float uOvercast; uniform float uNight; uniform float uTime; uniform float uFlash;
uniform vec2 uWind; uniform float uStars;

float sh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sh3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y);
}
float cfbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
    return s;
}
vec3 skyBase(vec3 dir) {
    float y = dir.y;
    float h = max(y, 0.0);
    vec3 col = mix(uHorizon, uZenith, pow(h, 0.42));
    col = mix(col, uHorizon * 0.75, smoothstep(0.0, -0.25, y));
    float sd = max(dot(dir, uSunDir), 0.0);
    float clearSky = 1.0 - uOvercast * 0.85;
    col += uSunColor * (pow(sd, 6.0) * 0.18 + pow(sd, 48.0) * 0.45) * clearSky;
    // warm band along the horizon when the sun is low
    float low = smoothstep(0.35, 0.0, abs(uSunDir.y));
    col += uSunColor * 0.35 * low * pow(1.0 - h, 6.0) * (0.35 + 0.65 * pow(sd, 2.0)) * clearSky;
    return col;
}
vec4 clouds(vec3 dir) {
    if (dir.y <= 0.01) return vec4(0.0);
    vec2 p = dir.xz / (dir.y + 0.12) * 1.6 + uWind * uTime * 0.006;
    float n = cfbm(p);
    float cov = mix(0.25, 1.15, uCloud);
    float d = smoothstep(1.0 - cov * 0.62, 1.0 - cov * 0.62 + 0.32, n);
    d = clamp(d + uOvercast * 0.75, 0.0, 1.0);
    float sd = max(dot(dir, uSunDir), 0.0);
    float shade = cfbm(p * 1.7 + 4.0);
    vec3 col = mix(uCloudDark, uCloudLit, clamp(0.35 + 0.65 * shade - d * 0.35, 0.0, 1.0));
    col += uSunColor * pow(sd, 10.0) * 0.6 * (1.0 - d) * (1.0 - uOvercast);
    float fade = smoothstep(0.01, 0.18, dir.y);
    return vec4(col, d * fade);
}
vec3 skyColor(vec3 dir, bool withDisk) {
    vec3 col = skyBase(dir);
    if (withDisk) {
        // stars
        if (uNight > 0.01 && dir.y > 0.0) {
            vec3 q = dir * 260.0;
            vec3 cell = floor(q);
            float hs = sh3(cell);
            if (hs > 0.9965) {
                vec3 c = cell + 0.5 + (vec3(sh3(cell + 1.3), sh3(cell + 2.7), sh3(cell + 5.1)) - 0.5) * 0.6;
                float d = length(q - c);
                float tw = 0.65 + 0.35 * sin(uTime * (2.0 + hs * 40.0) + hs * 100.0);
                col += vec3(0.9, 0.95, 1.0) * smoothstep(0.32, 0.0, d) * uNight * uStars * tw * (hs - 0.9965) * 900.0 * smoothstep(0.0, 0.25, dir.y);
            }
        }
        // sun disk
        float sd = dot(dir, uSunDir);
        col += uSunColor * smoothstep(0.99985, 0.99993, sd) * 40.0 * (1.0 - uOvercast);
        // moon disk with a soft halo
        float md = dot(dir, uMoonDir);
        float disk = smoothstep(0.99955, 0.99965, md);
        float phase = 0.55 + 0.45 * smoothstep(-0.3, 0.6, dot(cross(dir, uMoonDir), vec3(0.0, 1.0, 0.0)) * 300.0 + 0.2);
        col += vec3(0.9, 0.92, 1.0) * disk * 2.4 * phase * uNight * (1.0 - uOvercast);
        col += vec3(0.25, 0.3, 0.4) * pow(max(md, 0.0), 400.0) * uNight * 0.6;
    }
    vec4 cl = clouds(dir);
    col = mix(col, cl.rgb, cl.a);
    col += vec3(0.75, 0.8, 1.0) * uFlash * (0.4 + cl.a);
    return col;
}
`;

export class Sky {
    constructor(scene, quality) {
        this.uniforms = SKY_UNIFORMS();
        this.hour = 15.5;
        this.mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: /* glsl */`
                varying vec3 vDir;
                void main() {
                    vDir = normalize(position);
                    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    gl_Position = p.xyww;
                }`,
            fragmentShader: /* glsl */`
                ${SKY_GLSL}
                varying vec3 vDir;
                void main() {
                    vec3 col = skyColor(normalize(vDir), true);
                    gl_FragColor = vec4(col, 1.0);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
            side: THREE.BackSide,
            depthWrite: false,
            depthTest: true,
            fog: false,
        });
        this.dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), this.mat);
        this.dome.frustumCulled = false;
        this.dome.renderOrder = -10;
        scene.add(this.dome);

        // A copy of the sky for the reflection probe.
        this.envScene = new THREE.Scene();
        this.envMat = this.mat.clone();
        this.envMat.uniforms = this.uniforms;
        this.envMat.vertexShader = /* glsl */`
            varying vec3 vDir;
            void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
        // (uPano: a photographed sky panorama, when the build has one; its clouds shape the
        // reflections, the colour stays the hour's)
        this.uniforms.uPano = { value: null };
        this.uniforms.uPanoK = { value: 0 };
        this.envMat.fragmentShader = /* glsl */`
            ${SKY_GLSL}
            uniform sampler2D uPano; uniform float uPanoK;
            varying vec3 vDir;
            void main() {
                vec3 d = normalize(vDir);
                vec3 col = skyColor(d, false);
                if (uPanoK > 0.0) {
                    vec3 pc = texture2D(uPano, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265)).rgb;
                    float pl = dot(pc, vec3(0.3, 0.59, 0.11));
                    col *= mix(1.0, 0.45 + 1.9 * pl * pl, uPanoK * smoothstep(-0.02, 0.1, d.y));
                }
                // the ground below the horizon: dark, a little of the sky in it
                col = mix(col, uHorizon * 0.22 + vec3(0.02), smoothstep(0.0, -0.08, d.y));
                gl_FragColor = vec4(col, 1.0);
            }`;
        const envDome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.envMat);
        this.envScene.add(envDome);

        this.sun = new THREE.DirectionalLight(0xffffff, 3);
        this.sun.castShadow = quality.shadows;
        this.sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
        this.sun.shadow.bias = -0.0004;
        this.sun.shadow.normalBias = 0.6;
        this.shadowRange = quality.shadowRange;
        const cam = this.sun.shadow.camera;
        cam.left = -this.shadowRange; cam.right = this.shadowRange; cam.top = this.shadowRange; cam.bottom = -this.shadowRange;
        cam.near = 1; cam.far = 1200;
        scene.add(this.sun);
        scene.add(this.sun.target);
        this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x50483a, 1.0);
        scene.add(this.hemi);
        this.fog = new THREE.FogExp2(0xa8c0d8, 0.0006);
        scene.fog = this.fog;

        this.sunDir = new THREE.Vector3();
        this.moonDir = new THREE.Vector3();
        this.night = 0;        // 0 day .. 1 full night
        this.dusk = 0;         // lamps on
        this.envTimer = 0;
        this.envHour = -99;
        this.envWeather = -1;
        this.pmrem = null;
        this.envRT = null;
        this._tmp = new THREE.Vector3();
        this._c1 = new THREE.Color(); this._c2 = new THREE.Color();
    }

    setHour(h) { this.hour = ((h % 24) + 24) % 24; }

    computeSun() {
        const lat = 34 * Math.PI / 180, dec = 12 * Math.PI / 180;
        const H = (this.hour - 12) * 15 * Math.PI / 180;
        const sinE = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
        const elev = Math.asin(sinE);
        const cosAz = (Math.sin(dec) - Math.sin(elev) * Math.sin(lat)) / (Math.cos(elev) * Math.cos(lat));
        let az = Math.acos(clamp(cosAz, -1, 1));   // from north
        if (H > 0) az = Math.PI * 2 - az;
        // north = -z, east = +x
        const ce = Math.cos(elev);
        this.sunDir.set(Math.sin(az) * ce, Math.sin(elev), -Math.cos(az) * ce).normalize();
        // the moon: roughly opposite, a little offset
        const mh = (this.hour + 12.6) % 24;
        const Hm = (mh - 12) * 15 * Math.PI / 180;
        const sinM = Math.sin(lat) * Math.sin(-dec * 0.5) + Math.cos(lat) * Math.cos(-dec * 0.5) * Math.cos(Hm);
        const em = Math.asin(sinM);
        let azm = Math.acos(clamp((Math.sin(-dec * 0.5) - sinM * Math.sin(lat)) / (Math.cos(em) * Math.cos(lat)), -1, 1));
        if (Hm > 0) azm = Math.PI * 2 - azm;
        this.moonDir.set(Math.sin(azm) * Math.cos(em), sinM, -Math.cos(azm) * Math.cos(em)).normalize();
        return elev;
    }

    // weather: { cloud, overcast, fog, flash, rain }
    update(dt, timeSec, weather, camPos, quality) {
        const elev = this.computeSun();
        const e = elev * 180 / Math.PI;
        const u = this.uniforms;
        u.uSunDir.value.copy(this.sunDir);
        u.uMoonDir.value.copy(this.moonDir);
        u.uTime.value = timeSec;
        u.uCloud.value = weather.cloud;
        u.uOvercast.value = weather.overcast;
        u.uFlash.value = weather.flash;
        this.night = smoothstep(2, -10, e);
        this.dusk = smoothstep(4, -3, e);
        u.uNight.value = this.night;

        // Colours keyed on the sun's elevation.
        const keys = [
            [-18, 0x030a26, 0x111c40, 0x000000],
            [-8, 0x06102e, 0x1c2850, 0x201020],
            [-3, 0x0d1d44, 0x4a3a58, 0x803818],
            [1, 0x23417e, 0xd88a5c, 0xff7a28],
            [6, 0x2f5ca8, 0xe8b48c, 0xffa860],
            [15, 0x2c66c8, 0xb8d0ea, 0xffe0b8],
            [40, 0x1f5fd0, 0xa8c8ec, 0xfff4e0],
            [90, 0x1a58cc, 0x9cc0e8, 0xffffff],
        ];
        let k = 0;
        while (k < keys.length - 2 && e > keys[k + 1][0]) k++;
        const t = clamp((e - keys[k][0]) / (keys[k + 1][0] - keys[k][0]), 0, 1);
        const mix = (a, b, out) => out.setHex(a).lerp(this._c2.setHex(b), t);
        mix(keys[k][1], keys[k + 1][1], u.uZenith.value);
        mix(keys[k][2], keys[k + 1][2], u.uHorizon.value);
        mix(keys[k][3], keys[k + 1][3], u.uSunColor.value);
        // Overcast: towards grey of the right brightness.
        const oc = weather.overcast;
        if (oc > 0) {
            const lum = (c) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
            const zl = lum(u.uZenith.value), hl = lum(u.uHorizon.value);
            u.uZenith.value.lerp(this._c1.setRGB(zl * 1.15, zl * 1.18, zl * 1.25), oc * 0.9);
            u.uHorizon.value.lerp(this._c1.setRGB(hl * 0.95, hl * 0.98, hl * 1.02), oc * 0.85);
        }
        // Clouds lit by the sun colour by day, dark blue-grey at night.
        const day = 1 - this.night;
        u.uCloudLit.value.setRGB(1, 1, 1).multiplyScalar(0.25 + 0.95 * day).lerp(u.uSunColor.value, smoothstep(12, 0, e) * day * 0.7);
        u.uCloudLit.value.multiplyScalar(1 - oc * 0.45);
        u.uCloudDark.value.copy(u.uHorizon.value).multiplyScalar(0.55 + 0.1 * day).lerp(this._c1.setRGB(0.32, 0.34, 0.38), oc * 0.6 * day);
        if (this.night > 0.5) u.uCloudLit.value.lerp(this._c1.setRGB(0.09, 0.1, 0.14), this.night);

        // Lights.
        const sunUp = smoothstep(-4, 4, e);
        const sunI = sunUp * (0.6 + 2.9 * smoothstep(0, 30, e)) * (1 - oc * 0.82);
        const moonI = (1 - sunUp) * 0.22 * (1 - oc * 0.8) * smoothstep(-0.05, 0.2, this.moonDir.y);
        const useSun = sunI >= moonI;
        this.lightDir = useSun ? this.sunDir : this.moonDir;
        this.sun.intensity = Math.max(sunI, moonI) + weather.flash * 3;
        if (useSun) this.sun.color.copy(u.uSunColor.value).lerp(this._c1.setRGB(1, 1, 1), 0.25);
        else this.sun.color.setRGB(0.62, 0.72, 1.0);
        const skyLum = 0.2 + 1.0 * day;
        this.hemi.color.copy(u.uZenith.value).lerp(this._c1.setRGB(1, 1, 1), 0.45).multiplyScalar(1);
        this.hemi.groundColor.setRGB(0.32, 0.29, 0.25).multiplyScalar(0.3 + 0.7 * day);
        this.hemi.intensity = (0.12 + 0.5 * day) * (1 + oc * 0.6) * skyLum + 0.1 + weather.flash * 2.5;
        // Shadow box follows the camera, snapped to its texels so edges do not crawl.
        const r = this.shadowRange;
        const ld = this.lightDir;
        const tx = camPos.x, tz = camPos.z;
        const snap = (2 * r) / this.sun.shadow.mapSize.x;
        const sx = Math.round(tx / snap) * snap, sz = Math.round(tz / snap) * snap;
        this.sun.target.position.set(sx, camPos.y * 0.0 + 4, sz);
        this.sun.position.set(sx + ld.x * 600, 4 + Math.max(ld.y, 0.08) * 600, sz + ld.z * 600);
        this.sun.target.updateMatrixWorld();
        // Fog: thin on clear days, thick in fog and rain; tinted by the horizon.
        const dd = quality.drawDistance;
        // (the haze is tied to the draw distance: at that distance it hides nearly everything,
        // so the edge of what is drawn is never seen; the far ring shows through it, pale)
        const base = 1.7 / dd;
        this.fog.density = base * (1 + weather.fog * 9 + weather.rain * 1.6 + oc * 0.8) * (0.85 + 0.3 * this.night);
        this.fog.color.copy(u.uHorizon.value).lerp(u.uZenith.value, 0.15);
        if (weather.fog > 0) this.fog.color.lerp(this._c1.setRGB(0.6, 0.63, 0.66).multiplyScalar(0.15 + 0.85 * day), weather.fog * 0.8);
        this.dome.position.copy(camPos);
        this.dome.scale.setScalar(quality.drawDistance * 0.0009 + 0.1);
        this.elevation = e;
    }

    // Re-render the reflection probe when the light has changed enough.
    updateEnvironment(renderer, scene, dt, force = false, weatherId = 0) {
        this.envTimer -= dt;
        // (a refresh renders six faces and blurs them, and allocates its targets anew: a
        // long frame on a laptop, so it is done rarely; the light of the scene itself
        // follows the hour every frame, only reflections and ambient light step)
        const changed = Math.abs(this.hour - this.envHour) > 1.0 && this.envTimer <= 0;
        if (!force && !changed && weatherId === this.envWeather) return;
        if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(renderer);
        const old = this.envRT;
        this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 500);
        scene.environment = this.envRT.texture;
        if (old) old.dispose();
        this.envHour = this.hour;
        this.envWeather = weatherId;
        this.envTimer = 20;
        scene.environmentIntensity = 0.14 + 0.66 * (1 - this.night);
    }
}

// --------------------------------------------------------------------- weather
export const WEATHERS = ['clear', 'cloudy', 'rain', 'storm', 'fog'];
const TARGETS = {
    clear: { cloud: 0.22, overcast: 0, rain: 0, fog: 0, wind: 0.3 },
    cloudy: { cloud: 0.75, overcast: 0.35, rain: 0, fog: 0.02, wind: 0.5 },
    rain: { cloud: 0.95, overcast: 0.85, rain: 0.7, fog: 0.12, wind: 0.7 },
    storm: { cloud: 1.0, overcast: 1.0, rain: 1.0, fog: 0.18, wind: 1.0 },
    fog: { cloud: 0.5, overcast: 0.6, rain: 0, fog: 0.85, wind: 0.1 },
};

export class Weather {
    constructor(rngSeed = 7) {
        this.mode = 'clear';
        this.setting = 'auto';
        this.cloud = 0.22; this.overcast = 0; this.rain = 0; this.fog = 0; this.wind = 0.3;
        this.wet = 0;
        this.flash = 0;
        this.nextChange = 240;
        this.lightningTimer = 4;
        this.onLightning = null;
        this.seed = rngSeed;
        this.id = 0;
    }
    set(mode, instant = false) {
        this.mode = mode;
        this.id++;
        if (instant) {
            const t = TARGETS[mode];
            this.cloud = t.cloud; this.overcast = t.overcast; this.rain = t.rain; this.fog = t.fog; this.wind = t.wind;
            this.wet = t.rain > 0 ? 1 : 0;
        }
    }
    update(dt) {
        if (this.setting === 'auto') {
            this.nextChange -= dt;
            if (this.nextChange <= 0) {
                const r = Math.random();
                const next = r < 0.4 ? 'clear' : r < 0.65 ? 'cloudy' : r < 0.82 ? 'rain' : r < 0.92 ? 'storm' : 'fog';
                this.set(next);
                this.nextChange = 150 + Math.random() * 240;
            }
        } else if (this.mode !== this.setting) this.set(this.setting);
        const t = TARGETS[this.mode];
        const k = 1 - Math.exp(-dt / 12);
        this.cloud = lerp(this.cloud, t.cloud, k);
        this.overcast = lerp(this.overcast, t.overcast, k);
        this.rain = lerp(this.rain, t.rain, 1 - Math.exp(-dt / 8));
        this.fog = lerp(this.fog, t.fog, k);
        this.wind = lerp(this.wind, t.wind, k);
        if (this.rain > 0.1) this.wet = Math.min(1, this.wet + dt * this.rain / 20);
        else this.wet = Math.max(0, this.wet - dt / 90);
        // lightning in storms
        this.flash = Math.max(0, this.flash - dt * 4);
        if (this.mode === 'storm' && this.rain > 0.6) {
            this.lightningTimer -= dt;
            if (this.lightningTimer <= 0) {
                this.flash = 1.0;
                this.lightningTimer = 3 + Math.random() * 9;
                if (this.onLightning) this.onLightning();
            }
        }
    }
}
