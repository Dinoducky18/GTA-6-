// The picture after the scene is drawn, by quality:
//   low      nothing: the scene goes straight to the screen, as before
//   medium   bloom round bright lights, a gentle colour grade and vignette
//   high     the same and ambient occlusion from the depth buffer (corners, gaps
//            between things and the ground under cars darken)
//   ultra    as high with more samples
// The scene is drawn into a floating-point target (multisampled where the canvas would
// have been), so lights can be brighter than white until the ACES tone mapping at the
// very end. Works with every build: it needs no assets.

import * as THREE from 'three';

const LEVEL = { low: 0, medium: 1, high: 2, ultra: 3 };

const VERT = /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const SSAO_FRAG = /* glsl */`
    precision highp float;
    uniform highp sampler2D tDepth; uniform mat4 uProj; uniform mat4 uProjInv; uniform vec2 uTexel; uniform float uRadius;
    varying vec2 vUv;
    vec3 viewPos(vec2 uv) {
        float d = texture2D(tDepth, uv).x;
        vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        return v.xyz / v.w;
    }
    void main() {
        float d = texture2D(tDepth, vUv).x;
        if (d >= 0.99995) { gl_FragColor = vec4(1.0); return; }
        vec3 p = viewPos(vUv);
        float dist = -p.z;
        if (dist > 110.0) { gl_FragColor = vec4(1.0); return; }
        vec3 px1 = viewPos(vUv + vec2(uTexel.x, 0.0)), px0 = viewPos(vUv - vec2(uTexel.x, 0.0));
        vec3 py1 = viewPos(vUv + vec2(0.0, uTexel.y)), py0 = viewPos(vUv - vec2(0.0, uTexel.y));
        vec3 dx = abs(px1.z - p.z) < abs(p.z - px0.z) ? px1 - p : p - px0;
        vec3 dy = abs(py1.z - p.z) < abs(p.z - py0.z) ? py1 - p : p - py0;
        vec3 n = normalize(cross(dx, dy));
        vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
        vec3 b = cross(n, t);
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float r = uRadius * clamp(dist / 10.0, 0.6, 2.5);
        float occ = 0.0;
        for (int i = 0; i < SAMPLES; i++) {
            float fi = float(i);
            float a = (fi + noise) * 2.399963;
            float rr = sqrt((fi + 0.5) / float(SAMPLES));
            vec3 sp = p + (t * cos(a) * rr + b * sin(a) * rr + n * (0.12 + 0.75 * (1.0 - rr))) * r;
            vec4 c = uProj * vec4(sp, 1.0);
            vec2 suv = c.xy / c.w * 0.5 + 0.5;
            float sz = viewPos(suv).z;
            float range = smoothstep(0.0, 1.0, r / max(abs(p.z - sz), 1e-3));
            occ += step(sp.z + 0.02 + dist * 0.002, sz) * range;
        }
        float ao = 1.0 - occ / float(SAMPLES);
        ao = mix(1.0, ao, smoothstep(110.0, 60.0, dist));
        gl_FragColor = vec4(ao, ao, ao, 1.0);
    }`;

const BRIGHT_FRAG = /* glsl */`
    precision highp float;
    uniform sampler2D tColor; uniform float uThreshold; uniform vec2 uTexel;
    varying vec2 vUv;
    void main() {
        // four taps: the average of a 4 x 4 block of the scene
        vec3 c = texture2D(tColor, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tColor, vUv + uTexel * vec2(1.0, -1.0)).rgb
               + texture2D(tColor, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tColor, vUv + uTexel * vec2(1.0, 1.0)).rgb;
        c *= 0.25;
        float l = max(c.r, max(c.g, c.b));
        c *= smoothstep(uThreshold, uThreshold * 2.2, l);
        gl_FragColor = vec4(min(c, vec3(24.0)), 1.0);
    }`;

const DOWN_FRAG = /* glsl */`
    precision highp float;
    uniform sampler2D tColor; uniform vec2 uTexel;
    varying vec2 vUv;
    void main() {
        vec3 c = texture2D(tColor, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tColor, vUv + uTexel * vec2(1.0, -1.0)).rgb
               + texture2D(tColor, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tColor, vUv + uTexel * vec2(1.0, 1.0)).rgb;
        gl_FragColor = vec4(c * 0.25, 1.0);
    }`;

const UP_FRAG = /* glsl */`
    precision highp float;
    uniform sampler2D tColor; uniform sampler2D tAdd; uniform vec2 uTexel;
    varying vec2 vUv;
    void main() {
        // a tent over the smaller level, added to this one
        vec3 c = texture2D(tColor, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tColor, vUv + uTexel * vec2(1.0, -1.0)).rgb
               + texture2D(tColor, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tColor, vUv + uTexel * vec2(1.0, 1.0)).rgb;
        gl_FragColor = vec4(c * 0.25 + texture2D(tAdd, vUv).rgb, 1.0);
    }`;

const FINAL_FRAG = /* glsl */`
    uniform sampler2D tColor; uniform sampler2D tBloom; uniform sampler2D tAO;
    uniform vec2 uAOTexel; uniform float uBloom; uniform float uAO; uniform float uNight;
    varying vec2 vUv;
    void main() {
        vec3 c = texture2D(tColor, vUv).rgb;
        #ifdef USE_AO
            float ao = texture2D(tAO, vUv + uAOTexel * vec2(-1.0, -1.0)).r + texture2D(tAO, vUv + uAOTexel * vec2(1.0, -1.0)).r
                     + texture2D(tAO, vUv + uAOTexel * vec2(-1.0, 1.0)).r + texture2D(tAO, vUv + uAOTexel * vec2(1.0, 1.0)).r;
            ao *= 0.25;
            // occlusion takes ambient light away, not the sun: less of it on bright pixels
            float l0 = max(c.r, max(c.g, c.b));
            c *= mix(1.0, ao, uAO * (1.0 - 0.5 * smoothstep(0.6, 2.0, l0)));
        #endif
        c += texture2D(tBloom, vUv).rgb * uBloom;
        // grade: a little more contrast and colour, cooler shadows by night
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 1.1);
        c = mix(c, c * c * (3.0 - 2.0 * min(c, vec3(1.0))), 0.06 * step(l, 1.0));
        c *= mix(vec3(1.0), vec3(0.94, 0.98, 1.08), uNight * 0.6 * (1.0 - smoothstep(0.0, 0.5, l)));
        vec2 q = vUv - 0.5;
        c *= 1.0 - 0.16 * smoothstep(0.3, 0.95, dot(q, q) * 2.0);
        gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // a little noise against banding in skies
        gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
    }`;

export class Post {
    constructor(renderer, quality) {
        this.renderer = renderer;
        this.quality = quality;
        this.size = new THREE.Vector2();
        this.w = 0; this.h = 0; this.builtLevel = -1;
        this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
        this.quad.frustumCulled = false;
        this.scene = new THREE.Scene();
        this.scene.add(this.quad);
        const mat = (frag, uniforms, defines) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
        this.mBright = mat(BRIGHT_FRAG, { tColor: { value: null }, uThreshold: { value: 1.2 }, uTexel: { value: new THREE.Vector2() } });
        this.mDown = mat(DOWN_FRAG, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() } });
        this.mUp = mat(UP_FRAG, { tColor: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() } });
        this.mSsao = null;
        this.mFinal = null;
        // lights brighter than white need a floating-point target; without one, no post
        this.failed = !(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
        renderer.info.autoReset = false;
    }

    // The size of the picture changed and nothing else (automatic resolution, a window
    // resize): the targets get the new size and the two materials stay, so no shader is
    // compiled again. Returns false if the set of targets itself has to change.
    resizeTargets(w, h) {
        if (!this.rtScene || !this.mFinal) return false;
        let levels = 0;
        for (let i = 0, ww = w >> 1, hh = h >> 1; i < 5 && (i === 0 || (ww > 8 && hh > 8)); i++, ww >>= 1, hh >>= 1) levels++;
        if (levels !== this.bloom.length || levels === 0) return false;
        this.rtScene.setSize(w, h);
        for (let i = 0, ww = w >> 1, hh = h >> 1; i < levels; i++, ww >>= 1, hh >>= 1) { this.bloom[i].down.setSize(Math.max(2, ww), Math.max(2, hh)); this.bloom[i].up.setSize(Math.max(2, ww), Math.max(2, hh)); }
        if (this.rtAO) { this.rtAO.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); this.mSsao.uniforms.uTexel.value.set(2 / w, 2 / h); }
        this.mFinal.uniforms.uAOTexel.value.set(1 / w, 1 / h);
        this.w = w; this.h = h;
        return true;
    }

    // The target the scene is drawn into, built if need be: shaders are compiled for it
    // behind the loading screen (a program for a float target is not the one for the
    // screen), see Game.init().
    warmTarget() {
        const level = this.failed ? 0 : (LEVEL[this.quality.name] ?? 2);
        if (level === 0) return null;
        this.renderer.getDrawingBufferSize(this.size);
        const w = Math.max(4, Math.floor(this.size.x)), h = Math.max(4, Math.floor(this.size.y));
        if (w !== this.w || h !== this.h || level !== this.builtLevel) { if (level !== this.builtLevel || !this.resizeTargets(w, h)) this.build(level, w, h); }
        return this.rtScene;
    }

    build(level, w, h) {
        this.dispose();
        const samples = this.quality.antialias ? 4 : 0;
        const depth = new THREE.DepthTexture(w, h);
        depth.type = THREE.UnsignedIntType;
        this.rtScene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: depth, depthBuffer: true, stencilBuffer: false });
        this.rtScene.texture.minFilter = this.rtScene.texture.magFilter = THREE.LinearFilter;
        const small = (ww, hh, type = THREE.HalfFloatType) => {
            const rt = new THREE.WebGLRenderTarget(Math.max(2, ww), Math.max(2, hh), { type, depthBuffer: false, stencilBuffer: false });
            rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
            return rt;
        };
        this.bloom = [];
        // (always one level, however small the picture: render() reads the first and the last)
        for (let i = 0, ww = w >> 1, hh = h >> 1; i < 5 && (i === 0 || (ww > 8 && hh > 8)); i++, ww >>= 1, hh >>= 1) this.bloom.push({ down: small(ww, hh), up: small(ww, hh) });
        const ao = level >= 2;
        this.rtAO = ao ? small(w >> 1, h >> 1, THREE.UnsignedByteType) : null;
        if (ao) {
            this.mSsao = new THREE.ShaderMaterial({
                vertexShader: VERT, fragmentShader: SSAO_FRAG, depthTest: false, depthWrite: false, toneMapped: false,
                defines: { SAMPLES: level >= 3 ? 12 : 8 },
                uniforms: { tDepth: { value: depth }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2(2 / w, 2 / h) }, uRadius: { value: 0.75 } },
            });
        }
        this.mFinal = new THREE.ShaderMaterial({
            vertexShader: VERT, fragmentShader: FINAL_FRAG, depthTest: false, depthWrite: false, defines: ao ? { USE_AO: '' } : {},
            uniforms: { tColor: { value: this.rtScene.texture }, tBloom: { value: null }, tAO: { value: ao ? this.rtAO.texture : null }, uAOTexel: { value: new THREE.Vector2(1 / w, 1 / h) }, uBloom: { value: 0.3 }, uAO: { value: 0.6 }, uNight: { value: 0 } },
        });
        this.w = w; this.h = h; this.builtLevel = level;
    }

    dispose() {
        if (this.rtScene) { this.rtScene.depthTexture.dispose(); this.rtScene.dispose(); this.rtScene = null; }
        if (this.bloom) for (const b of this.bloom) { b.down.dispose(); b.up.dispose(); }
        this.bloom = null;
        if (this.rtAO) { this.rtAO.dispose(); this.rtAO = null; }
        if (this.mSsao) { this.mSsao.dispose(); this.mSsao = null; }
        if (this.mFinal) { this.mFinal.dispose(); this.mFinal = null; }
    }

    pass(material, target) {
        this.quad.material = material;
        this.renderer.setRenderTarget(target);
        this.renderer.render(this.scene, this.camera);
    }

    // night: 0 by day, 1 at night (bloom reaches further down then)
    render(scene, camera, night = 0) {
        const r = this.renderer;
        r.info.reset();
        const level = this.failed ? 0 : (LEVEL[this.quality.name] ?? 2);
        if (level === 0) {
            // (quality dropped to Low in play: the targets of the level before are not kept)
            if (this.rtScene) { this.dispose(); this.w = this.h = 0; this.builtLevel = -1; }
            r.setRenderTarget(null); r.render(scene, camera); return;
        }
        r.getDrawingBufferSize(this.size);
        const w = Math.max(4, Math.floor(this.size.x)), h = Math.max(4, Math.floor(this.size.y));
        if (w !== this.w || h !== this.h || level !== this.builtLevel) { if (level !== this.builtLevel || !this.resizeTargets(w, h)) this.build(level, w, h); }
        r.setRenderTarget(this.rtScene);
        r.render(scene, camera);
        if (this.rtAO) {
            const u = this.mSsao.uniforms;
            u.uProj.value.copy(camera.projectionMatrix); u.uProjInv.value.copy(camera.projectionMatrixInverse);
            this.pass(this.mSsao, this.rtAO);
        }
        // bloom: bright parts, down a chain of halves, back up adding each level
        const B = this.bloom;
        this.mBright.uniforms.tColor.value = this.rtScene.texture;
        this.mBright.uniforms.uThreshold.value = 4.0 - 2.0 * night;
        this.mBright.uniforms.uTexel.value.set(1 / w, 1 / h);
        this.pass(this.mBright, B[0].down);
        for (let i = 1; i < B.length; i++) {
            this.mDown.uniforms.tColor.value = B[i - 1].down.texture;
            this.mDown.uniforms.uTexel.value.set(1 / B[i - 1].down.width, 1 / B[i - 1].down.height);
            this.pass(this.mDown, B[i].down);
        }
        let prev = B[B.length - 1].down;
        for (let i = B.length - 2; i >= 0; i--) {
            this.mUp.uniforms.tColor.value = prev.texture;
            this.mUp.uniforms.tAdd.value = B[i].down.texture;
            this.mUp.uniforms.uTexel.value.set(1 / prev.width, 1 / prev.height);
            this.pass(this.mUp, B[i].up);
            prev = B[i].up;
        }
        const f = this.mFinal.uniforms;
        f.tBloom.value = prev.texture;
        f.uBloom.value = 0.05 + 0.02 * night;
        f.uNight.value = night;
        this.pass(this.mFinal, null);
    }
}
