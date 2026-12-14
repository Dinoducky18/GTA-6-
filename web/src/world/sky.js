// Sky and light: the sun and moon on their paths over latitude 34 north, a sky that
// turns from noon blue through sunset to a starry night, clouds that drift and thicken
// with the weather, fog, and the scene's lights and reflections that follow all of it.

import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/rng.js';
import { Atmosphere, SKY_LUT_GLSL } from '../render/atmosphere.js';
import { EnvProbe } from '../render/envprobe.js';
import { MINI } from '../core/edition.js';
// (round 30, sbs-r30-graphics) the night's fill light in Light and Full: the sky and the moon light the street about half as
// much as before, so the street lamps' pools, the lit windows and the headlights carry the night (the asphalt between the
// pools was nearly as bright as dusk). The Mini edition keeps its own (its renderer is tuned separately).
const NIGHT_FILL = MINI ? { base: 0.1, sky: 0.1, moon: 0.08, moonI: 0.38 } : { base: 0.04, sky: 0.05, moon: 0.06, moonI: 0.26 };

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
    uSimple: { value: 0 },          // 1: no clouds, no stars (Very low: a sky of fixed, small cost)
    uMoonPhase: { value: 0.5 },     // 0 new moon, 0.5 full, 1 new again (over the game's days)
    uSkyLut: { value: null },       // the Rayleigh / Mie sky table (render/atmosphere.js)
    uCloudQ: { value: 0 },          // (round 20) 1: the second, high cloud layer and stronger glare (High, Ultra)
});

// GLSL shared by the sky dome and the water's reflections.
export const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uMoonDir;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunColor;
uniform vec3 uCloudLit; uniform vec3 uCloudDark;
uniform float uCloud; uniform float uOvercast; uniform float uNight; uniform float uTime; uniform float uFlash;
uniform vec2 uWind; uniform float uStars; uniform float uSimple; uniform float uMoonPhase; uniform float uCloudQ;
${SKY_LUT_GLSL}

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
    // the air's own colour: sunlight scattered by molecules and haze (render/atmosphere.js)
    vec3 col = nhSky(dir);
    // under cloud it goes grey, a little lighter overhead
    float sl = dot(col, vec3(0.3, 0.59, 0.11));
    col = mix(col, sl * mix(vec3(0.95, 0.98, 1.02), vec3(1.15, 1.18, 1.25), pow(h, 0.42)), uOvercast * 0.88);
    col = mix(col, uHorizon * 0.75, smoothstep(0.0, -0.25, y));
    float sd = max(dot(dir, uSunDir), 0.0);
    float clearSky = 1.0 - uOvercast * 0.85;
    // the glare close round the sun (finer than the table can hold)
    col += uSunColor * (pow(sd, 8.0) * 0.07 + pow(sd, 64.0) * 0.3) * clearSky;
    // (round 20) a low sun: a broad warm glow over that side of the sky (golden hour)
    float gold = smoothstep(0.42, 0.1, uSunDir.y) * smoothstep(-0.04, 0.04, uSunDir.y);
    col += uSunColor * pow(sd, 4.0) * 0.045 * gold * clearSky;
    return col;
}
// (round 20) the clouds: fair-weather cumulus whose shapes are warped into billows, lit from the sun's side
// (a second read of the field a little towards the sun: where there is less cloud between a point and the sun its
// edge is bright, where there is more it is a grey underside), a silver lining round the sun, darker bases where the
// cloud is thick. uCloudQ (a uniform, nothing is compiled when it changes): 0 one layer (Low, Medium), 1 a second,
// high layer of thin streaks behind the cumulus and stronger glare through gaps (High, Ultra)
vec4 clouds(vec3 dir) {
    if (dir.y <= 0.01) return vec4(0.0);
    vec2 p = dir.xz / (dir.y + 0.12) * 1.1 + uWind * uTime * 0.006;
    // billows: the field read through a slow warp
    vec2 wp = uCloudQ > 0.5 ? p + 0.55 * vec2(vnoise(p * 0.63 + 3.1), vnoise(p * 0.63 + 7.7)) - 0.27 : p;      // (the warp: High and up)
    float n = cfbm(wp);
    float cov = mix(0.8, 1.22, uCloud);
    float d = smoothstep(1.0 - cov * 0.62, 1.0 - cov * 0.62 + 0.2, n);
    d = clamp(d + uOvercast * 0.75, 0.0, 1.0);
    float sd = max(dot(dir, uSunDir), 0.0);
    // towards the sun across the cloud layer (in the same projected plane)
    vec2 ts = uSunDir.xz / max(0.15, uSunDir.y + 0.12);
    float tl = length(ts);
    ts = tl > 1e-4 ? ts / tl * min(0.22, 0.05 + tl * 0.04) : vec2(0.0);
    float n2 = cfbm(wp + ts);
    float lit = clamp(0.5 + (n - n2) * 4.0 - d * 0.3, 0.0, 1.0);
    // thick parts darker underneath; thin edges brighter
    float thick = smoothstep(0.35, 1.0, d);
    vec3 col = mix(uCloudDark, uCloudLit, lit * (1.0 - 0.45 * thick * (1.0 - lit)));
    // the silver lining: thin edges glow round the sun, and a softer forward glow
    float edge = d * (1.0 - d) * 4.0;
    float clearK = 1.0 - uOvercast;
    col += uSunColor * (pow(sd, 10.0) * 0.6 * (1.0 - d) + pow(sd, 4.0) * edge * (0.35 + 0.5 * uCloudQ)) * clearK;
    float fade = smoothstep(0.01, 0.18, dir.y);
    float a = d * fade;
    if (uCloudQ > 0.5) {
        // a high, thin layer of streaks behind (stretched along the wind), lit warm by a low sun
        vec2 q = dir.xz / (dir.y + 0.05) * 0.55 + uWind * uTime * 0.0025;
        q = vec2(q.x * 0.45 + q.y * 0.2, q.y * 1.6 - q.x * 0.3);
        float h = vnoise(q * 1.3) * 0.6 + vnoise(q * 3.1 + 5.0) * 0.3 + vnoise(q * 7.3 + 9.0) * 0.1;
        float hd = smoothstep(0.58 - uCloud * 0.12, 0.92, h) * 0.55 * smoothstep(0.03, 0.3, dir.y) * clearK;
        vec3 hcol = mix(uCloudLit, uSunColor * 0.35 + uCloudLit * 0.8, pow(sd, 2.0));
        // the cumulus in front covers it
        col = mix(hcol, col, a / max(a + hd * (1.0 - a), 1e-4));
        a = a + hd * (1.0 - a);
    }
    return vec4(col, a);
}
vec3 skyColor(vec3 dir, bool withDisk) {
    vec3 col = skyBase(dir);
    // (a star's size in pixels: outside every branch, where derivatives are defined)
    float starPx = length(fwidth(dir * 260.0));
    if (withDisk) {
        // stars (fewer near the horizon's haze and round a bright moon)
        if (uNight > 0.01 && dir.y > 0.0 && uSimple < 0.999) {
            vec3 q = dir * 260.0;
            vec3 cell = floor(q);
            float hs = sh3(cell);
            if (hs > 0.9955) {
                vec3 c = cell + 0.5 + (vec3(sh3(cell + 1.3), sh3(cell + 2.7), sh3(cell + 5.1)) - 0.5) * 0.6;
                float d = length(q - c);
                // a slow twinkle, each star at its own pace (it was 6-7 times a second for every
                // star: a strobe); a star never smaller than a pixel, its light kept, so it does
                // not sparkle on and off as the view turns
                float hr = sh3(cell + 4.4);
                float tw = 0.72 + 0.28 * sin(uTime * (0.7 + 1.6 * hr) + hr * 40.0);
                float rad = max(0.34, 0.75 * starPx);
                tw *= (0.34 * 0.34) / (rad * rad);
                vec3 tint = mix(vec3(1.0, 0.86, 0.72), vec3(0.78, 0.86, 1.0), sh3(cell + 9.1));
                float moonGlare = 1.0 - 0.7 * pow(max(dot(dir, uMoonDir), 0.0), 6.0) * sin(uMoonPhase * 3.14159265);
                col += tint * smoothstep(rad, 0.0, d) * (1.0 - uSimple) * uNight * uStars * tw * (hs - 0.9955) * 700.0 * smoothstep(0.0, 0.25, dir.y) * moonGlare * (1.0 - uOvercast);
            }
        }
        // sun disk
        float sd = dot(dir, uSunDir);
        col += uSunColor * smoothstep(0.99985, 0.99993, sd) * 40.0 * (1.0 - uOvercast);
        // the moon: a disc with its phase (the lit side faces the sun), a soft halo round it
        float md = dot(dir, uMoonDir);
        if (md > 0.995) {
            vec3 mx = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), my = cross(mx, uMoonDir);
            vec2 p = vec2(dot(dir - uMoonDir, mx), dot(dir - uMoonDir, my)) / 0.0105;     // the disc's radius is 1 (about 1.2 degrees, drawn larger than the real moon)
            float r2 = dot(p, p);
            float disk = smoothstep(1.0, 0.86, sqrt(r2));
            // the terminator: an ellipse across the disc; ph from -1 (new) through 0 (half) to 1 (full)
            float ph = -cos(uMoonPhase * 6.2831853);
            float z = sqrt(max(0.0, 1.0 - r2));
            float side = uMoonPhase < 0.5 ? p.x : -p.x;
            float lit = smoothstep(-0.08, 0.08, side * 1.0 + z * ph);
            float maria = 0.82 + 0.18 * vnoise(p * 2.3 + 3.0);
            col += vec3(0.92, 0.94, 1.0) * disk * lit * maria * 3.2 * uNight * (1.0 - uOvercast * 0.9);
        }
        col += vec3(0.32, 0.38, 0.5) * pow(max(md, 0.0), 300.0) * uNight * 0.9 * (0.3 + 0.7 * sin(uMoonPhase * 3.14159265)) * (1.0 - uOvercast * 0.7);
    }
    // (the simple sky of Very low; between the two while a change of level fades it in or out)
    vec4 cl = uSimple >= 0.999 ? vec4(uCloudDark, uOvercast * 0.85) : mix(clouds(dir), vec4(uCloudDark, uOvercast * 0.85), uSimple);
    col = mix(col, cl.rgb, cl.a * step(0.01, dir.y));
    // (round 20) the sun's glare shines through the thinner cloud in front of it
    if (withDisk) col += uSunColor * pow(max(dot(dir, uSunDir), 0.0), 28.0) * 0.35 * cl.a * (1.0 - cl.a * 0.6) * (1.0 - uOvercast);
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
        // (round 16) drawn LAST of the opaque things, with the depth test: shaded only where nothing stands in front
        // (it was drawn first, and every pixel of the screen ran the sky's shader before being covered; render/drawsort.js)
        this.dome.renderOrder = 1000;
        scene.add(this.dome);

        // The sky as the reflection probe sees it (render/envprobe.js draws it, a step a frame).
        // (uPano: a photographed sky panorama, when the build has one; its clouds shape the
        // reflections, the colour stays the hour's. uPanoK.y > 0: the panorama is HDR, linear.)
        this.uniforms.uPano = { value: null };
        this.uniforms.uPanoK = { value: 0 };
        this.envGlsl = /* glsl */`
            ${SKY_GLSL}
            uniform sampler2D uPano; uniform float uPanoK;
            vec3 nhEnvRadiance(vec3 d) {
                vec3 col = skyColor(d, false);
                if (uPanoK > 0.0) {
                    vec3 pc = texture2D(uPano, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265)).rgb;
                    float pl = dot(pc, vec3(0.3, 0.59, 0.11));
                    col *= mix(1.0, 0.45 + 1.9 * pl * pl, uPanoK * smoothstep(-0.02, 0.1, d.y));
                }
                // the ground below the horizon: dark, a little of the sky in it
                return mix(col, uHorizon * 0.22 + vec3(0.02), smoothstep(0.0, -0.08, d.y));
            }`;
        this.atmosphere = new Atmosphere();
        this.probe = null;
        this.envSize = quality.fx && quality.fx.envSize ? quality.fx.envSize : quality.name === 'low' || quality.name === 'medium' ? 128 : 256;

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
        this.envOvercast = -1;
        this._tmp = new THREE.Vector3();
        this._c1 = new THREE.Color(); this._c2 = new THREE.Color();
    }

    // (the days are counted as the hours wrap round midnight: the moon's phase follows them)
    setHour(h) {
        const n = ((h % 24) + 24) % 24;
        if (this.hour > 18 && n < 6) this.day = (this.day || 0) + 1;
        else if (this.hour < 6 && n > 18) this.day = (this.day || 0) - 1;
        this.hour = n;
    }
    // (round 20) how fast the game's clock runs now: half pace through the golden hours of morning and evening (the
    // low warm sun is the look the game is built round; at 12 minutes a day it was over in under a minute)
    clockRate() { return 1 - 0.5 * (this.golden || 0); }
    // The moon's phase, 0 new, 0.5 full, 1 new: a cycle of eight game days (a real month
    // would hold one phase for a whole session), starting at a waxing gibbous.
    moonPhase() { return ((((this.day || 0) + 3) % 8) + 8) % 8 / 8 + this.hour / 24 / 8; }

    computeSun() {
        // (round 22: a city's sun follows its season, this.dec set by world/weather/weather.js from world/season.js; the moon keeps its path)
        const lat = 34 * Math.PI / 180, decM = 12 * Math.PI / 180, dec = this.dec ?? decM;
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
        const sinM = Math.sin(lat) * Math.sin(-decM * 0.5) + Math.cos(lat) * Math.cos(-decM * 0.5) * Math.cos(Hm);
        const em = Math.asin(sinM);
        let azm = Math.acos(clamp((Math.sin(-decM * 0.5) - sinM * Math.sin(lat)) / (Math.cos(em) * Math.cos(lat)), -1, 1));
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
        // the simple sky (Very low) fades in or out over a second when the level changes in play
        if (this.simpleTarget !== undefined) u.uSimple.value = dt > 0 ? u.uSimple.value + clamp(this.simpleTarget - u.uSimple.value, -dt, dt) : u.uSimple.value;
        this.night = smoothstep(2, -10, e);
        this.dusk = smoothstep(4, -3, e);
        u.uNight.value = this.night;

        // Colours from the air (render/atmosphere.js): the zenith and the horizon for fog,
        // ambient light and clouds, the sun's colour after its path through the atmosphere.
        const atm = this.atmosphere;
        // (the scattering is integrated in JavaScript: only when the sun, the moon or the
        // moonlight have moved enough to see, not every frame; it was most of the 'sky' part
        // of a frame on a laptop)
        const moonL = (1 - weather.overcast * 0.8) * smoothstep(-0.05, 0.2, this.moonDir.y);
        if (this._atmKey === undefined || Math.abs(this.sunDir.y - this._atmSun) > 0.0008 || Math.abs(this.moonDir.y - this._atmMoon) > 0.004 || Math.abs(moonL - this._atmMoonL) > 0.01) {
            atm.colours(this.sunDir.y, this.moonDir.y, moonL);
            this._atmKey = 1; this._atmSun = this.sunDir.y; this._atmMoon = this.moonDir.y; this._atmMoonL = moonL;
        }
        u.uZenith.value.copy(atm.zenith);
        u.uHorizon.value.copy(atm.horizon);
        u.uSunColor.value.copy(atm.sun).multiplyScalar(Math.pow(smoothstep(-9, 1, e), 1.5));
        // Overcast: towards grey of the right brightness.
        const oc = weather.overcast;
        if (oc > 0) {
            const Z = u.uZenith.value, H = u.uHorizon.value;
            const zl = Z.r * 0.3 + Z.g * 0.59 + Z.b * 0.11, hl = H.r * 0.3 + H.g * 0.59 + H.b * 0.11;
            u.uZenith.value.lerp(this._c1.setRGB(zl * 1.15, zl * 1.18, zl * 1.25), oc * 0.9);
            u.uHorizon.value.lerp(this._c1.setRGB(hl * 0.95, hl * 0.98, hl * 1.02), oc * 0.85);
        }
        // Clouds lit by the sun colour by day, dark blue-grey at night.
        const day = 1 - this.night;
        u.uCloudLit.value.setRGB(1, 1, 1).multiplyScalar(0.25 + 0.95 * day).lerp(u.uSunColor.value, smoothstep(12, 0, e) * day * 0.7);
        u.uCloudLit.value.multiplyScalar(1 - oc * 0.45);
        u.uCloudDark.value.copy(u.uHorizon.value).multiplyScalar(0.55 + 0.1 * day).lerp(this._c1.setRGB(0.32, 0.34, 0.38), oc * 0.6 * day);
        // (round 20) the grey-blue undersides of cumulus in a low sun (the horizon's orange there was a muddy brown)
        this.golden = smoothstep(0, 5, e) * (1 - smoothstep(16, 32, e));
        if (this.golden > 0) u.uCloudDark.value.lerp(this._c1.copy(u.uZenith.value).multiplyScalar(0.5).add(this._c2.setRGB(0.16, 0.15, 0.17)), 0.55 * this.golden * (1 - oc));
        // (towards the night's blue-grey from the middle of dusk on, smoothly: it was switched
        // on at half night at once, a step in the clouds' brightness every dusk and dawn)
        u.uCloudLit.value.lerp(this._c1.setRGB(0.09, 0.1, 0.14), smoothstep(0.3, 1, this.night));

        // Lights. The directional light is the sun by day and the moon by night (one light,
        // so the number of lights in every shader never changes): soft blue-silver, as
        // bright as the phase allows, from the moon's own direction, casting the shadow
        // cascades where the level allows it at night (PASSES moonShadows: High, Ultra).
        const phase = this.moonPhase();
        const full = 0.35 + 0.65 * Math.sin(phase * Math.PI);       // a new moon still leaves starlight and sky glow
        u.uMoonPhase.value = phase;
        const sunUp = smoothstep(-4, 4, e);
        // (round 20) a strong low sun at golden hour, both ends of the day (it faded with the height before)
        const sunI = sunUp * (0.6 + 2.9 * smoothstep(0, 30, e) + 1.1 * this.golden) * (1 - oc * 0.82);
        const moonUp = smoothstep(-0.05, 0.2, this.moonDir.y);
        const moonI = (1 - sunUp) * NIGHT_FILL.moonI * full * (1 - oc * 0.75) * moonUp;
        const useSun = sunI >= moonI;
        this.useMoon = !useSun;
        this.lightDir = useSun ? this.sunDir : this.moonDir;
        // (the one light hands over from the sun to the moon where both are equally weak: its
        // strength passes through nothing there, so the change of direction and colour is not
        // seen; it was a step of direction, colour and shadows every dusk and dawn)
        this.sun.intensity = Math.max(sunI, moonI) - Math.min(sunI, moonI) + (weather.flashLight ?? weather.flash) * 3;
        // (and its colour is the two mixed by their strengths: continuous through the handover)
        this.sun.color.copy(u.uSunColor.value).lerp(this._c1.setRGB(1, 1, 1), 0.25 - 0.13 * this.golden).lerp(this._c1.setRGB(0.6, 0.7, 1.0), moonI / Math.max(1e-6, sunI + moonI));
        const skyLum = 0.2 + 1.0 * day;
        this.hemi.color.copy(u.uZenith.value).lerp(this._c1.setRGB(1, 1, 1), 0.45).multiplyScalar(1);
        // at night the sky's own light: a deep blue from above (moon and city glow in the
        // haze), a warm brown from the ground the street lamps light
        if (this.night > 0) this.hemi.color.lerp(this._c1.setRGB(0.42, 0.52, 0.85), this.night * 0.85);
        this.hemi.groundColor.setRGB(0.32, 0.29, 0.25).multiplyScalar(0.3 + 0.7 * day);
        // (round 20) at golden hour the sunlit ground throws warm light back into the shadows
        if (this.golden > 0) { this.hemi.groundColor.lerp(this._c1.setRGB(0.5, 0.36, 0.22), 0.6 * this.golden * (1 - oc)); this.hemi.color.lerp(this._c1.setRGB(0.78, 0.8, 0.9), 0.3 * this.golden); }
        if (this.night > 0) this.hemi.groundColor.lerp(this._c1.setRGB(0.3, 0.22, 0.15), this.night * 0.7);
        this.hemi.intensity = (0.12 + 0.5 * day) * (1 + oc * 0.6) * skyLum + 0.1 - (0.1 - NIGHT_FILL.base) * this.night + this.night * (NIGHT_FILL.sky + NIGHT_FILL.moon * full * moonUp) + (weather.flashLight ?? weather.flash) * 2.5;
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
        // (eased: a change of draw distance in play, by the tuner or the settings, would step the haze)
        this._dd = this._dd === undefined ? quality.drawDistance : this._dd + (quality.drawDistance - this._dd) * Math.min(1, Math.max(0, dt) * 1.5);
        const dd = this._dd;
        // (the haze is tied to the draw distance: at that distance it hides nearly everything,
        // so the edge of what is drawn is never seen; the far ring shows through it, pale)
        // (High and Ultra on a clear day: a lighter haze, most of it beyond the middle distance, so that the near
        // street keeps its colour and the far one is not greyed; any weather brings the full haze back)
        const clear = Math.max(0, 1 - weather.fog * 4 - weather.rain * 3 - oc * 1.5);
        const base = (quality.name === 'ultra' || quality.name === 'high' ? 1.7 - 0.3 * clear : 1.7) / dd;
        this.fog.density = base * (1 + weather.fog * 9 + weather.rain * 1.6 + oc * 0.8) * (0.85 + 0.3 * this.night);
        this.fog.color.copy(u.uHorizon.value).lerp(u.uZenith.value, 0.15);
        // (round 20) the golden-hour haze: warm, sun-bleached, a little thinner near and longer far (the reference's long view)
        if (this.golden > 0) {
            const gk = this.golden * clear;
            this.fog.color.lerp(this._c1.copy(u.uSunColor.value).multiplyScalar(0.55).add(this._c2.setRGB(0.42, 0.4, 0.38)), 0.35 * gk);
            this.fog.density *= 1 - 0.18 * gk;
        }
        if (weather.fog > 0) this.fog.color.lerp(this._c1.setRGB(0.6, 0.63, 0.66).multiplyScalar(0.15 + 0.85 * day), weather.fog * 0.8);
        this.dome.position.copy(camPos);
        this.dome.scale.setScalar(quality.drawDistance * 0.0009 + 0.1);
        this.elevation = e;
    }

    // The sky table and the reflection probe follow the light. Never all at once: the
    // table is one tiny pass when the sun has moved, the probe refreshes one level a
    // frame (render/envprobe.js); force does a whole refresh now (start-up, tests).
    updateEnvironment(renderer, scene, dt, force = false, weatherId = 0) {
        const atm = this.atmosphere;
        if (atm.draw(renderer, force)) this.uniforms.uSkyLut.value = atm.texture;
        if (!this.probe) {
            this.probe = new EnvProbe(renderer, { size: this.envSize, radiance: this.envGlsl, uniforms: this.uniforms });
            scene.environment = this.probe.texture;
            force = true;
        }
        const p = this.probe;
        // its strength: a frozen probe (Low, Medium, Very low: PASSES envFrozen) is drawn once
        // and never again, its light follows the hour by its strength alone. Eased, so that a
        // change of level in play (the tuner stepping down) does not step the light.
        const want = this.envFrozen ? 0.06 + 0.74 * (1 - this.night) * (1 - 0.45 * this.dusk * (1 - this.night)) : 0.3 + 0.5 * (1 - this.night);
        this.envK = this.envK === undefined || force ? want : this.envK + (want - this.envK) * Math.min(1, dt * 1.5);
        scene.environmentIntensity = this.envK;
        if (this.envFrozen && !force && !p.busy) return;
        this.envTimer -= dt;
        let dh = Math.abs(this.hour - this.envHour);
        if (dh > 12) dh = 24 - dh;
        // (the probe is drawn without lightning: a flash caught in it stayed in every
        // reflection and in the ambient light until the next refresh)
        const u = this.uniforms, flash = u.uFlash.value;
        u.uFlash.value = 0;
        if (force) p.complete();
        else if (p.busy) p.step();
        else if ((dh > 0.12 && this.envTimer <= 0) || weatherId !== this.envWeather || Math.abs(u.uOvercast.value - this.envOvercast) > 0.04) p.start();
        u.uFlash.value = flash;
        if (force || p.at === 1) {
            // a cycle has begun (or was done in one go): this is the light it shows
            this.envHour = this.hour; this.envWeather = weatherId; this.envOvercast = u.uOvercast.value; this.envTimer = 1.5;
        }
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
