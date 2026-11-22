// One pool of soft round particles for everything the weather and the disasters throw
// into the air: spray behind wheels, smoke, flames, embers, dust, the debris a tornado
// carries, splashes. One draw call, a fixed number of slots (the oldest is overwritten),
// no allocation while it runs. Flames and embers add their light; smoke and spray cover
// what is behind them: both in the same mesh, by drawing with premultiplied alpha.

import * as THREE from 'three';

export const PARTICLE_CAP = { low: 700, medium: 1400, high: 2400, ultra: 3600 };
const STRIDE = 18;   // x y z vx vy vz life max size0 size1 r g b alpha add grav drag rise

export class Particles {
    constructor(scene, cap) {
        this.capMax = cap;
        this.cap = cap;
        this.data = new Float32Array(cap * STRIDE);
        this.next = 0;
        this.alive = 0;
        const geo = new THREE.InstancedBufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
        this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);     // xyz, size
        this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);     // rgb, alpha (negative: adds light)
        this.aPos.setUsage(THREE.DynamicDrawUsage); this.aCol.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aPos', this.aPos); geo.setAttribute('aCol', this.aCol);
        geo.instanceCount = 0;
        this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLight: { value: 1 } }]);
        this.mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms, transparent: true, depthWrite: false, fog: true, premultipliedAlpha: true,
            vertexShader: /* glsl */`
                attribute vec4 aPos; attribute vec4 aCol;
                varying vec2 vUv; varying vec4 vCol;
                #include <fog_pars_vertex>
                void main() {
                    vUv = position.xy * 2.0; vCol = aCol;
                    vec4 mvPosition = viewMatrix * vec4(aPos.xyz, 1.0);
                    mvPosition.xy += position.xy * aPos.w;
                    gl_Position = projectionMatrix * mvPosition;
                    #include <fog_vertex>
                }`,
            fragmentShader: /* glsl */`
                uniform float uLight;
                varying vec2 vUv; varying vec4 vCol;
                #include <fog_pars_fragment>
                void main() {
                    float d = length(vUv);
                    float a = smoothstep(1.0, 0.2, d) * abs(vCol.a);
                    if (a < 0.004) discard;
                    bool add = vCol.a < 0.0;
                    vec3 col = vCol.rgb * (add ? 1.0 : uLight);
                    #ifdef USE_FOG
                        #ifdef FOG_EXP2
                            float ff = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
                        #else
                            float ff = smoothstep(fogNear, fogFar, vFogDepth);
                        #endif
                        // (a flame in fog is dimmer, not grey; smoke and dust take some of the fog's colour)
                        col = add ? col * (1.0 - 0.8 * ff) : mix(col, fogColor, ff * 0.55);
                    #endif
                    gl_FragColor = vec4(col, a);
                    gl_FragColor.rgb *= a;
                    if (add) gl_FragColor.a = 0.0;
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
        });
        this.mesh = new THREE.Mesh(geo, this.mat);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 6;
        scene.add(this.mesh);
        this.geo = geo;
    }
    setCap(n) { this.cap = Math.max(50, Math.min(this.capMax, n)); if (this.next >= this.cap) this.next = 0; }

    // o: { life, size0, size1, r, g, b, alpha, add (1: adds light), grav (m/s2 down), drag (1/s), rise (m/s2 up, for hot smoke) }
    spawn(x, y, z, vx, vy, vz, o) {
        const i = this.next * STRIDE, d = this.data;
        this.next = (this.next + 1) % this.cap;
        d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = vx; d[i + 4] = vy; d[i + 5] = vz;
        d[i + 6] = o.life; d[i + 7] = o.life; d[i + 8] = o.size0; d[i + 9] = o.size1 ?? o.size0;
        d[i + 10] = o.r; d[i + 11] = o.g; d[i + 12] = o.b; d[i + 13] = o.alpha; d[i + 14] = o.add || 0; d[i + 15] = o.grav || 0; d[i + 16] = o.drag || 0; d[i + 17] = o.rise || 0;
    }

    // wx, wz: the wind (m/s); light: 0..1 how bright the day is (smoke and spray are lit by it)
    update(dt, wx, wz, light, groundAt) {
        const d = this.data, P = this.aPos.array, C = this.aCol.array;
        let n = 0;
        for (let k = 0; k < this.cap; k++) {
            const i = k * STRIDE;
            if (d[i + 6] <= 0) continue;
            d[i + 6] -= dt;
            if (d[i + 6] <= 0) continue;
            const drag = d[i + 16];
            if (drag > 0) {
                // towards the speed of the air
                const f = Math.min(1, drag * dt);
                d[i + 3] += (wx - d[i + 3]) * f; d[i + 5] += (wz - d[i + 5]) * f; d[i + 4] -= d[i + 4] * f * 0.5;
            }
            d[i + 4] += (d[i + 17] - d[i + 15]) * dt;
            d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt;
            if (d[i + 15] > 3 && groundAt && d[i + 4] < 0) {
                // heavy bits bounce once and lie down
                const gy = groundAt(d[i], d[i + 2]);
                if (d[i + 1] < gy + 0.05) { d[i + 1] = gy + 0.05; d[i + 4] *= -0.3; d[i + 3] *= 0.6; d[i + 5] *= 0.6; }
            }
            const u = 1 - d[i + 6] / d[i + 7];        // 0 new .. 1 gone
            const o = n * 4;
            P[o] = d[i]; P[o + 1] = d[i + 1]; P[o + 2] = d[i + 2]; P[o + 3] = d[i + 8] + (d[i + 9] - d[i + 8]) * u;
            const a = d[i + 13] * Math.min(1, u * 8) * (1 - u * u);
            C[o] = d[i + 10]; C[o + 1] = d[i + 11]; C[o + 2] = d[i + 12]; C[o + 3] = d[i + 14] > 0.5 ? -a : a;
            n++;
        }
        this.alive = n;
        this.geo.instanceCount = n;
        this.mesh.visible = n > 0;
        if (n > 0) {
            // (only the part in use is sent)
            this.aPos.clearUpdateRanges(); this.aPos.addUpdateRange(0, n * 4); this.aPos.needsUpdate = true;
            this.aCol.clearUpdateRanges(); this.aCol.addUpdateRange(0, n * 4); this.aCol.needsUpdate = true;
        }
        this.uniforms.uLight.value = light;
    }
}
