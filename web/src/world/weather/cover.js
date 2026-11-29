// What the weather leaves lying on the world: snow on the ground and on roofs, burnt
// ground where a fire has been, and windows that stay dark where the power is out.
//
// It is added to the world's own materials rather than drawn on top of them: every
// standard material in the scene gets a few lines put into its shader that read two
// small maps laid over the whole map (snow depth from the weather's ground grid, burn
// from the fire grid) and whiten or blacken the surfaces that face upwards. A material's
// own shader changes run first, these after them, whatever the material is: nothing here
// knows about roads, roofs or lawns. One uniform switches all of it off when there is
// neither snow nor burn nor an outage, so a clear day pays one comparison a pixel.

import * as THREE from 'three';

const DECL = /* glsl */`
    uniform sampler2D uWxMap; uniform sampler2D uWxBurn; uniform vec4 uWxWorld; uniform vec4 uWxOut[8]; uniform float uWxOn;
    varying vec3 vWxP;
    float wxH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float wxN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wxH(i), wxH(i + vec2(1.0, 0.0)), f.x), mix(wxH(i + vec2(0.0, 1.0)), wxH(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
const MAIN = /* glsl */`
    if (uWxOn > 0.0) {
        vec2 wxUv = (vWxP.xz - uWxWorld.xy) / uWxWorld.zw;
        vec3 wxNw = inverseTransformDirection(normal, viewMatrix);
        float wxUp = smoothstep(0.35, 0.75, wxNw.y);
        vec2 wxBS = texture2D(uWxBurn, wxUv).rg;
        float wxB = wxBS.r;
        if (wxBS.g > 0.004 && wxUp > 0.0) {
            float mn = wxN(vWxP.xz * 0.23) * 0.6 + wxN(vWxP.xz * 1.7) * 0.4;
            float mk = smoothstep(0.1, 0.5, wxBS.g * (0.5 + mn)) * wxUp;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.12, 0.085) * (0.6 + 0.7 * mn), mk * 0.8);
            roughnessFactor = mix(roughnessFactor, 0.6, mk);
        }
        if (wxB > 0.004 && wxUp > 0.0) {
            float bn = wxN(vWxP.xz * 0.31);
            float bk = smoothstep(0.12, 0.55, wxB * (0.55 + 0.9 * bn)) * wxUp;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.02, 0.018) + 0.05 * bn * vec3(0.5, 0.45, 0.4), bk * 0.93);
            roughnessFactor = mix(roughnessFactor, 1.0, bk);
        }
        float wxS = texture2D(uWxMap, wxUv).r;
        if (wxS > 0.004 && wxUp > 0.0) {
            float sn = wxN(vWxP.xz * 0.9) * 0.55 + wxN(vWxP.xz * 0.13) * 0.45;
            float sk = smoothstep(sn * 0.6, sn * 0.6 + 0.28, wxS * 1.6) * wxUp;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.88, 0.94), sk);
            roughnessFactor = mix(roughnessFactor, 0.8, sk);
            metalnessFactor *= 1.0 - sk;
        }
        // (power cuts: eight areas; about one block in seven has a generator and stays lit: a hurricane's districts)
        float wxGen = step(0.86, wxH(floor(vWxP.xz / 31.0) + 0.37));
        for (int i = 0; i < 8; i++) {
            vec4 o = uWxOut[i];
            if (o.w > 0.0) totalEmissiveRadiance *= 1.0 - (1.0 - wxGen) * o.w * smoothstep(o.z, o.z * 0.85, distance(vWxP.xz, o.xy));
        }
    }
`;

export class Cover {
    // bounds: the map; sim: the weather simulation (its ground grid gives the snow map)
    constructor(bounds, sim) {
        this.sim = sim;
        this.bounds = bounds;
        const mk = (w, h) => {
            const t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat);
            t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false;
            t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
            return t;
        };
        this.map = mk(sim.gw, sim.gh);
        // the burn map: its own, finer grid (the fire spreads on it: game/disasters/wildfire.js)
        // (cells of about 18 m; on a map of 120 km2 that is the most the map affords: 640 across)
        const aspect = (bounds.z1 - bounds.z0) / (bounds.x1 - bounds.x0);
        this.bw = Math.max(256, Math.min(640, Math.round((bounds.x1 - bounds.x0) / 18))); this.bh = Math.max(16, Math.round(this.bw * aspect));
        this.burnCell = (bounds.x1 - bounds.x0) / this.bw;
        // (two bytes a cell: how burnt, and how scoured or muddy: a tornado's track, what a flood leaves)
        this.burn = new THREE.DataTexture(new Uint8Array(this.bw * this.bh * 2), this.bw, this.bh, THREE.RGFormat);
        this.burn.magFilter = this.burn.minFilter = THREE.LinearFilter; this.burn.generateMipmaps = false; this.burn.flipY = false; this.burn.unpackAlignment = 1;
        this.burn.wrapS = this.burn.wrapT = THREE.ClampToEdgeWrapping; this.burn.needsUpdate = true;
        this.outages = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector4(0, 0, 1, 0));      // (eight areas without power at once: disasters.js stepOutages)
        // (the snow map covers cell centres; the half-cell at the rim is clamped)
        this.uniforms = {
            uWxMap: { value: this.map }, uWxBurn: { value: this.burn }, uWxOut: { value: this.outages }, uWxOn: { value: 0 },
            uWxWorld: { value: new THREE.Vector4(bounds.x0, bounds.z0, bounds.x1 - bounds.x0, bounds.z1 - bounds.z0) },
        };
        this.version = -1; this.timer = 0; this.maxSnow = 0; this.burnt = 0; this.patched = 0;
    }

    // Put the cover into every standard material under `root` (once each).
    install(root) {
        const seen = new Set();
        root.traverse((o) => {
            const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
            for (const m of mats) {
                if (!m.isMeshStandardMaterial || seen.has(m) || m.userData.wxCover) continue;
                seen.add(m);
                this.patch(m);
            }
        });
        return this.patched;
    }
    patch(m) {
        const prev = m.onBeforeCompile, U = this.uniforms;
        // the key the material had: its own, or (three's default) the text of its shader hook
        const own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
        const key0 = own ? m.customProgramCacheKey.bind(m) : () => prev.toString();
        m.userData.wxCover = true;
        m.customProgramCacheKey = () => key0() + '|wx';
        m.onBeforeCompile = (sh, r) => {
            prev.call(m, sh, r);
            Object.assign(sh.uniforms, U);
            sh.vertexShader = sh.vertexShader
                .replace('#include <common>', '#include <common>\nvarying vec3 vWxP;')
                .replace('#include <project_vertex>', `#include <project_vertex>
                    {
                        vec4 wxp = vec4(transformed, 1.0);
                        #ifdef USE_INSTANCING
                            wxp = instanceMatrix * wxp;
                        #endif
                        vWxP = (modelMatrix * wxp).xyz;
                    }`);
            // (a surface lit by the game's own lighting, render/pbr.glsl.js, has that in place of three's
            // include: the cover goes in front of its first line, which reads the same three values.
            // Without this the photographic roads, pavements and ground never took snow, ash or mud)
            const at = m.userData.pbr && !sh.fragmentShader.includes('#include <lights_physical_fragment>') ? 'PhysicalMaterial material;' : '#include <lights_physical_fragment>';
            sh.fragmentShader = sh.fragmentShader
                .replace('#include <common>', '#include <common>\n' + DECL)
                .replace(at, MAIN + '\n' + at);
        };
        m.needsUpdate = true;
        this.patched++;
    }

    // An area without power for a while: its windows and signs go dark. Returns the slot.
    setOutage(i, x, z, r, k) { this.outages[i].set(x, z, r, k); }

    update(dt) {
        const sim = this.sim;
        this.timer -= dt;
        if (this.timer <= 0 && sim.groundVersion !== this.version) {
            this.timer = 0.5;
            this.version = sim.groundVersion;
            const d = this.map.image.data, n = sim.gw * sim.gh, sd = sim.snowD;
            let mx = 0;
            for (let k = 0; k < n; k++) {
                const s = sd[k];
                if (s > mx) mx = s;
                d[k * 4] = s >= 25 ? 255 : s * 10.2;        // 25 cm and more: full
                d[k * 4 + 1] = sim.wet[k] * 255;
                d[k * 4 + 2] = sim.ice[k] * 255;
            }
            this.maxSnow = mx;
            this.map.needsUpdate = true;
        }
        let out = 0;
        for (const o of this.outages) out = Math.max(out, o.w);
        this.uniforms.uWxOn.value = this.maxSnow > 0.05 || this.burnt > 0 || out > 0 ? 1 : 0;
    }
}
