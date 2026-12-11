// The frame, as a list of passes over the project's own render targets.
//
//   shadows      three cascades from the sun or moon            (csm.js; drawn inside the first scene pass)
//   reflection   the scene mirrored in the road plane, small    (wetroad.js; only while the road is wet)
//   scene        everything into a half-float (HDR) target with a depth texture
//   refraction   inside the scene pass, when the sea is about to be drawn: a copy of the scene so far
//   half         the scene at half size (bloom's source, the sea's refraction next frame)
//   ssao         ambient occlusion from depth at half size, two blur passes   (ssao.js)
//   bloom        threshold, Kawase mip chain down and up        (bloom.js)
//   exposure     a 32 x 18 luminance map and a 1 x 1 exposure that follows it   (grade.js)
//   composite    occlusion, bloom, exposure, ACES, grade, vignette, aberration, drops, grain
//   taa          temporal upscaling: the small picture rebuilt at the canvas's size from several jittered frames (taa.js)
//   fxaa         edge smoothing and the upscale to the canvas (with temporal upscaling: a light sharpen only)
// (round 19, the look)
//   ssr          screen-space reflections at half size from the depth and the materials' mirror mask (ssr.js)
//   volumetric   light shafts and sunlit haze at a quarter size, through the near shadow cascade (shafts.js)
//   probes       the local reflection probe round the camera, one face now and then (localprobe.js; drawn by the game)
//   and in the composite: the colour look's 3D table (colorlut.js), contact shadows (from ssao.js), heat haze and the
//   cutscenes' depth of field
//
// Every pass can be switched off (set(name, false)) and reports what it costs
// (report()). Nothing is compiled or allocated when a pass is switched: the shaders are
// all built in warmUp() behind the loading screen, effects are switched by numbers, and
// the targets are allocated in configure() at the canvas size and then used in part
// (setScale(): dynamic resolution moves a viewport, not memory). Only a resize of the
// canvas or a change of quality in the settings allocates.

import * as THREE from 'three';
import { FullScreen, Target } from './fsq.js';
import { MINI } from '../core/edition.js';
import { Ssao } from './ssao.js';
import { Bloom } from './bloom.js';
import { Grade } from './grade.js';
import { FRAME } from './frame.js';
import { GpuTimer } from './gputime.js';
import { Taa } from './taa.js';
import { Ssr } from './ssr.js';
import { Shafts } from './shafts.js';
import { ColorLut } from './colorlut.js';
import { Motion } from './motion.js';

const HALF_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform vec4 uA; uniform vec2 uTexel;
void main() {
    // the four source pixels under this one (one bilinear tap would do at an even size)
    vec2 e = uTexel * 0.5;
    vec3 c = texture(tSrc, min((vUv + vec2(-e.x, -e.y)) * uA.xy, uA.zw)).rgb + texture(tSrc, min((vUv + vec2(e.x, -e.y)) * uA.xy, uA.zw)).rgb
           + texture(tSrc, min((vUv + vec2(-e.x, e.y)) * uA.xy, uA.zw)).rgb + texture(tSrc, min((vUv + vec2(e.x, e.y)) * uA.xy, uA.zw)).rgb;
    c *= 0.25;
    // (a pixel that is not a number would spread over the whole bloom chain: a black or white frame)
    if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
    o = vec4(min(c, vec3(256.0)), 1.0);
}`;

// The passes of a quality level when nothing else is given (settings.js: PASSES holds
// one such set per level and the player's choices go over it).
export const PASS_PRESETS = {
    high: { msaa: 0, fxaa: true, upscale: true, ssao: 8, bloom: 5, exposure: true, cascades: 3, shadowFar: 170, shadowSize: [2048, 2048, 1024], farEvery: 2, reflections: 'planar', reflScale: 0.34, reflEvery: 1, envSize: 256, motionFx: true, drops: true, refraction: true },
};

const NAMES = ['shadows', 'reflection', 'probes', 'scene', 'refraction', 'half', 'ssao', 'motion', 'ssr', 'volumetric', 'bloom', 'exposure', 'composite', 'taa', 'fxaa'];

export class Pipeline {
    constructor(renderer) {
        this.renderer = renderer;
        this.fs = new FullScreen(renderer);
        const wd = new Uint8Array([255, 255, 255, 255]);
        this.white = new THREE.DataTexture(wd, 1, 1);
        this.white.needsUpdate = true;
        this.ssao = new Ssao(this.fs);
        this.bloom = new Bloom(this.fs);
        this.grade = new Grade(this.fs, this.white);
        this.taa = new Taa(this.fs);
        this.ssr = new Ssr(this.fs);            // (round 19)
        this.shafts = new Shafts(this.fs);      // (round 19)
        this.lut = new ColorLut();              // (round 19)
        this.motion = new Motion();             // (round 20) motion vectors for the upscaler (motion.js)
        this.reactT = null; this._reacted = -1; this._reactMark = null;      // (round 20) the scene before the late transparent things
        this.reactEarly = [];               // (round 20) additive glows that are no effect (the neon): drawn before the marker while it works
        this.grade.lut = this.lut;
        this._sunV = new THREE.Vector3();
        this.mHalf = this.fs.material('half', HALF_FRAG, { tSrc: { value: null }, uA: { value: null }, uTexel: { value: new THREE.Vector2() } });
        this.scene = null; this.half = null; this.copy = null;
        FRAME.copyScene = () => this.copyScene();
        this.W = 0; this.H = 0; this.scale = 1; this.w = 0; this.h = 0;
        this.fx = { ...PASS_PRESETS.high };
        this.built = null;                  // what the targets were allocated for
        this.on = { shadows: true, reflection: true, probes: true, scene: true, refraction: true, half: true, ssao: true, motion: true, reactive: true, ssr: true, volumetric: true, bloom: true, exposure: true, composite: true, taa: true, fxaa: true };
        this.probe = null;                  // (round 19) localprobe.js, set by the game
        this.pass = {};
        for (const n of NAMES) this.pass[n] = { name: n, ms: 0, last: 0, calls: 0, triangles: 0, ran: false, gpuMs: -1 };
        this.csm = null;                    // csm.js, set by the game
        this.planar = null;                 // wetroad.js
        this.culler = null;                 // instcull.js: instances culled per pass
        this.onScene = null;                // called just before the scene pass (uniforms that follow the frame)
        this.size = new THREE.Vector2();
        this.frames = 0;
        this.allocations = 0;               // how often targets were (re)allocated: a test watches it
        this.ok = !!(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
        this.gpu = null;                    // timer queries per pass, when asked for and available (tests)
        this.gpuT = null;                   // the whole frame's graphics time (gputime.js), where the browser has the timer query
        try { const t = new GpuTimer(renderer.getContext()); if (t.ok) this.gpuT = t; } catch (e) { /* none: nothing is shown */ }
        renderer.info.autoReset = false;
        this._shadowWrap();
    }

    // Counts what the shadow maps cost separately from the scene pass they are drawn in.
    _shadowWrap() {
        const sm = this.renderer.shadowMap, info = this.renderer.info, pass = this.pass.shadows, self = this;
        const orig = sm.render;
        sm.render = function (lights, scene, camera) {
            const c0 = info.render.calls, t0 = info.render.triangles, n0 = performance.now();
            if (self.csm && self.csm.enabled) self.csm.draw(orig, sm, lights, scene, camera); else orig.call(sm, lights, scene, camera);
            const dc = info.render.calls - c0;
            if (dc > 0) { pass.calls += dc; pass.triangles += info.render.triangles - t0; pass.last += performance.now() - n0; pass.ran = true; }
        };
    }

    // The passes of a quality level (see PASS_PRESETS). Allocates if what is needed changed.
    configure(fx) {
        this.fx = { ...this.fx, ...fx };
        const f = this.fx;
        this.ssao.samples = f.ssao || 8;
        this.ssao.div = f.ssaoDiv || 2;      // (round 16: a third of the size at High, read back with the depth-aware upsample)
        this.ssao.near = f.contact | 0;      // (round 9) contact occlusion near the camera
        this.on.ssao = f.ssao > 0; this.on.bloom = f.bloom > 0; this.on.exposure = !!f.exposure; this.on.fxaa = !!(f.fxaa || f.upscale || f.potato); this.grade.plain = !f.fxaa; this.grade.potato = !!f.potato;
        this.on.reflection = f.reflections === 'planar';
        this.on.half = this.on.bloom;
        this.on.refraction = !!f.refraction;
        // temporal upscaling (taa.js): f.taa is the share of the canvas the scene is drawn at, 0 off
        this.on.taa = f.taa > 0; this.taa.share = f.taa || 0;
        if (this.on.taa) this.on.fxaa = true;
        // (round 19) the new passes and the resolve's mode
        this.taa.hq = !!f.taaHQ;
        this.motion.sway.enabled = !!f.swayMv;      // (round 22) motion vectors of leaves, grass and water: High and up (core/settings.js)
        this.on.ssr = f.ssr > 0; this.ssr.steps = Math.max(4, Math.min(32, f.ssr | 0 || 16)); this.ssr.wetOnly = !!f.ssrWet;
        this.on.volumetric = f.shafts > 0; this.shafts.steps = Math.max(4, Math.min(24, f.shafts | 0 || 12));
        this.on.probes = !!f.probes;
        this.ssao.sunSamples = f.sunContact | 0;
        if (this.on.ssr || this.on.volumetric) this.on.half = this.on.half || this.on.ssr;
        this.allocate();
    }

    // Switch one pass in play. Switching off frees nothing and builds nothing; switching
    // on something this quality level never allocated takes effect at the next configure().
    set(name, on) {
        if (!(name in this.on)) return false;
        this.on[name] = !!on;
        return true;
    }

    setSize() {
        this.renderer.getDrawingBufferSize(this.size);
        const W = Math.max(8, Math.floor(this.size.x)), H = Math.max(8, Math.floor(this.size.y));
        if (W !== this.W || H !== this.H) { this.W = W; this.H = H; this.allocate(true); }
    }

    // Dynamic resolution: the share of the allocated size that is drawn (0.25 .. 1).
    setScale(s) { this.scale = Math.max(0.25, Math.min(1, s)); }

    allocate(force = false) {
        if (!this.ok || !this.W) return;
        const f = this.fx;
        const want = { W: this.W, H: this.H, msaa: f.msaa | 0, ssao: f.ssao > 0, bloom: f.bloom | 0, half: f.bloom > 0 || f.ssr > 0, copy: !!f.refraction, fxaa: !!(f.fxaa || f.upscale || f.taa > 0), exposure: !!f.exposure, taa: f.taa > 0, ssr: f.ssr > 0, shafts: f.shafts > 0 };
        const b = this.built;
        // more than is needed may stay allocated (a pass switched off in play costs nothing); less may not
        const enough = b && b.W === want.W && b.H === want.H && b.msaa === want.msaa && (b.ssao || !want.ssao) && b.bloom >= want.bloom && (b.half || !want.half) && (b.copy || !want.copy) && (b.fxaa || !want.fxaa) && (b.exposure || !want.exposure) && (b.taa || !want.taa) && (b.ssr || !want.ssr) && (b.shafts || !want.shafts);
        if (enough && !force) return;
        if (b && !force) { want.ssao = want.ssao || b.ssao; want.bloom = Math.max(want.bloom, b.bloom); want.half = want.half || b.half; want.copy = want.copy || b.copy; want.fxaa = want.fxaa || b.fxaa; want.exposure = want.exposure || b.exposure; want.taa = want.taa || b.taa; want.ssr = want.ssr || b.ssr; want.shafts = want.shafts || b.shafts; }
        if (this.scene) this.scene.dispose();
        if (this.half) { this.half.dispose(); this.half = null; }
        if (this.copy) { this.copy.dispose(); this.copy = null; FRAME.uniforms.nhSceneCopy.value = null; }
        const { W, H } = want;
        this.scene = new Target('scene (HDR)', W, H, { depth: true, samples: want.msaa });
        if (want.half) this.half = new Target('scene half', Math.ceil(W / 2), Math.ceil(H / 2));
        if (want.copy) {
            // what the sea sees through its surface: the scene as it is when the sea's turn comes
            this.copy = new Target('scene copy (under water)', W, H, { filter: THREE.LinearFilter });
            this.renderer.initRenderTarget(this.copy.rt);
            this.renderer.initRenderTarget(this.scene.rt);
            FRAME.uniforms.nhSceneCopy.value = this.copy.texture;
        }
        if (want.ssao) this.ssao.allocate(W, H); else this.ssao.release();
        if (want.bloom) this.bloom.allocate(W, H, want.bloom); else this.bloom.release();
        this.grade.allocate(W, H, want.fxaa, want.exposure);
        if (want.taa) this.taa.allocate(W, H); else this.taa.release();
        // (round 20) the motion vectors (with a depth buffer of their own) and the copy for the reactive mask, at the scene's size
        if (this.motion.target) { this.motion.target.dispose(); this.motion.target = null; }
        if (this.reactT) { this.reactT.dispose(); this.reactT = null; }
        if (want.taa) {
            this.motion.target = new Target('motion vectors', W, H, { depthBuffer: true, filter: THREE.NearestFilter });
            this.reactT = new Target('reactive base', W, H, { filter: THREE.NearestFilter });
            this.renderer.initRenderTarget(this.reactT.rt);
        }
        if (want.ssr) this.ssr.allocate(W, H); else this.ssr.release();
        if (want.shafts) this.shafts.allocate(W, H); else this.shafts.release();
        this.built = want;
        this.allocations++;
    }

    targets() {
        const t = [];
        if (this.scene) t.push(this.scene);
        if (this.half) t.push(this.half);
        if (this.copy) t.push(this.copy);
        t.push(...this.ssao.targets, ...this.bloom.targets, ...this.grade.targets, ...this.taa.targets, ...this.ssr.targets, ...this.shafts.targets);
        if (this.motion.target) t.push(this.motion.target);
        if (this.reactT) t.push(this.reactT);
        if (this.probe) t.push(...this.probe.targets);
        if (this.planar) t.push(...this.planar.targets);
        return t;
    }

    _begin(name) {
        const p = this.pass[name], info = this.renderer.info.render;
        this._c0 = info.calls; this._t0 = info.triangles; this._n0 = performance.now();
        if (this.gpu) this.gpu.begin(name);
        return p;
    }
    _end(p, shadows) {
        const info = this.renderer.info.render;
        if (this.gpu) this.gpu.end();
        const s = shadows ? this.pass.shadows : null;
        p.calls = info.calls - this._c0 - (s ? s.calls - this._sc0 : 0);
        p.triangles = info.triangles - this._t0 - (s ? s.triangles - this._st0 : 0);
        p.last = performance.now() - this._n0 - (s ? s.last - this._sl0 : 0);
        p.ran = true;
    }

    // Copies the scene target into the copy the sea refracts (a framebuffer blit, also the
    // resolve when the scene is multisampled). Called by the sea's onBeforeRender, in the
    // middle of the scene pass, after everything opaque; once a frame.
    copyScene() {
        const r = this.renderer;
        if (!this.copy || !this.on.refraction || this._copied === this.frames || r.getRenderTarget() !== this.scene.rt) return;
        const gl = r.getContext(), src = r.properties.get(this.scene.rt), dst = r.properties.get(this.copy.rt);
        const from = src.__webglMultisampledFramebuffer || src.__webglFramebuffer, to = dst.__webglFramebuffer;
        if (!from || !to) return;
        const p = this._begin2();
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
        gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, from);
        this._copied = this.frames;
        FRAME.uniforms.nhSceneSt.value.set(1 / this.W, 1 / this.H, (this.w - 0.5) / this.W, (this.h - 0.5) / this.H);
        FRAME.uniforms.nhRefract.value = 1;
        p.last = performance.now() - p.t0; p.ran = true; p.calls = 1;
    }
    _begin2() { const p = this.pass.refraction; p.t0 = performance.now(); return p; }

    // (round 20) The scene as it is after the opaque things, the sea, the near decals and the windows' glass (render order
    // up to 3), before the late transparent ones (over 3.5: particles, smoke, fire, sparks, flashes, flying glass): the
    // upscaler's reactive mask is the difference (taa.js). Called by a marker in the scene's transparent list (_marker); once a frame.
    copyReact() {
        const r = this.renderer;
        if (!this.reactT || this._reacted === this.frames || r.getRenderTarget() !== this.scene.rt) return;
        const gl = r.getContext(), src = r.properties.get(this.scene.rt), dst = r.properties.get(this.reactT.rt);
        const from = src.__webglMultisampledFramebuffer || src.__webglFramebuffer, to = dst.__webglFramebuffer;
        if (!from || !to) return;
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
        gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, from);
        this._reacted = this.frames;
    }
    _marker(scene) {
        if (this._reactMark || !scene) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, colorWrite: false }));
        m.name = 'reactive mask marker'; m.renderOrder = 3.5; m.frustumCulled = false; m.raycast = () => {};
        m.userData.noCull = true; m.userData.motion = 'none';
        m.onBeforeRender = () => this.copyReact();
        scene.add(m);
        this._reactMark = m;
    }

    // f: what the frame looks like (see post.js, which fills it from the game):
    //   dt, time, night, look { day, sunset, night, overcast }, speed (0..1), wet, rain,
    //   bloom, threshold, exposure, vignette, aberration, drops, grain, ao
    render(scene, camera, f) {
        const r = this.renderer, on = this.on, P = this.pass;
        r.info.reset();
        const gt = this.gpuT && !this.gpu && this.gpuT.enabled ? this.gpuT : null;
        if (gt) gt.begin();
        for (const n of NAMES) { const p = P[n]; p.ran = false; p.calls = 0; p.triangles = 0; p.last = 0; }
        this.setSize();
        const w = Math.max(8, Math.round(this.W * this.scale)), h = Math.max(8, Math.round(this.H * this.scale));
        this.w = w; this.h = h;
        const S = this.scene;
        S.use(w, h);
        if (this.copy) this.copy.use(w, h);
        FRAME.uniforms.nhRefract.value = 0;
        if (this.csm) this.csm.update(camera, on.shadows && !this.noShadows);
        if (this.onScene) this.onScene(f);
        const sm = r.shadowMap, sh = P.shadows;
        // ---- the mirror pass for wet roads (it also draws this frame's shadow maps)
        let shadowsDone = false;
        if (this.planar) {
            const want = on.reflection && f.wet > 0.03;
            if (want && this.planar.due()) {
                const p = this._begin('reflection');
                this._sc0 = 0; this._st0 = 0; this._sl0 = 0;
                if (this.culler) this.planar.onCamera = this._mirrorCull || (this._mirrorCull = (cam) => this.culler.beginMirror(cam));
                this.planar.render(r, scene, camera, f);
                if (this.culler) this.culler.end();
                this._end(p, true);
                shadowsDone = sm.enabled;
            }
            this.planar.setActive(want);
        }
        // ---- (round 19) the local reflection probe: one face of its cube now and then (localprobe.js)
        if (this.probe && on.probes && this.probe.due(camera)) {
            const p = this._begin('probes');
            this._sc0 = sh.calls; this._st0 = sh.triangles; this._sl0 = sh.last;
            const auto = sm.autoUpdate; sm.autoUpdate = false;
            if (this.culler) this.probe.onCamera = this._probeCull || (this._probeCull = (cam) => this.culler.beginMirror(cam));
            this.probe.render(r, scene);
            if (this.culler) this.culler.end();
            sm.autoUpdate = auto;
            this._end(p, true);
        }
        if (this.probe) this.probe.setActive(on.probes);
        // ---- the scene (temporal upscaling: from a camera moved by a fraction of a pixel, taken out after the occlusion pass)
        const taa = on.taa && this.taa.ready && this.fx.taa > 0 && !!this.grade.ldr;
        if (taa) this.taa.jitter(camera, w, h); else this.taa.reset = true;
        // (round 20) the reactive mask's marker in the scene, working only with the upscaler
        this._marker(scene);
        if (this._reactMark) this._reactMark.visible = taa && !!this.reactT;
        if (this.reactT) this.reactT.use(w, h);
        this.ssao.spin = taa;
        {
            const p = this._begin('scene');
            this._sc0 = sh.calls; this._st0 = sh.triangles; this._sl0 = sh.last;
            const auto = sm.autoUpdate;
            if (shadowsDone) sm.autoUpdate = false;
            r.setRenderTarget(S.rt);
            if (this.culler) this.culler.beginView(camera);
            // (round 20) the neon's glow kept out of the reactive mask: drawn just before the marker (additive light: the order
            // among the transparent things does not change it), back to its own order after the pass
            const early = taa && this.reactT && this.reactEarly.length ? this.reactEarly : null;
            if (early) for (const o of early) { o.userData._ro = o.renderOrder; o.renderOrder = 3.4; }
            r.render(scene, camera);
            if (early) for (const o of early) o.renderOrder = o.userData._ro;
            if (this.culler) this.culler.end();
            sm.autoUpdate = auto;
            this._end(p, true);
        }
        let ao = null, glow = null, refl = null, air = null;
        if (f.sunDir) this.ssao.sunView.copy(f.sunDir).transformDirection(camera.matrixWorldInverse);
        if (on.ssao && this.ssao.a) { const p = this._begin('ssao'); const keep = this.ssao.sunSamples; if (!(f.contact > 0)) this.ssao.sunSamples = 0; ao = this.ssao.render(S, camera, w, h); this.ssao.sunSamples = keep; this._end(p); }
        if (taa) this.taa.unjitter(camera);
        // (round 20) the motion vectors of what moves by itself, with the unjittered projection (motion.js)
        this.taa.mot = null; this.taa.scn = null; this.taa.opq = null;
        if (taa && this.motion.target && this.on.motion !== false) {
            const p = this._begin('motion');
            this.motion.target.use(w, h);
            this.motion.culler = this.culler;
            if (this.motion.render(r, camera, S.depth, this.taa.prevVP)) this.taa.mot = this.motion.target.texture;
            this._end(p);
        }
        if (taa && this.reactT && this._reacted === this.frames && this.on.reactive !== false) { this.taa.scn = S.texture; this.taa.opq = this.reactT.texture; }
        if (on.half && this.half) {
            const p = this._begin('half');
            this.half.use(Math.ceil(w / 2), Math.ceil(h / 2));
            const u = this.mHalf.uniforms;
            u.tSrc.value = S.texture; u.uA.value = S.st; u.uTexel.value.set(1 / w, 1 / h);
            this.fs.draw(this.mHalf, this.half);
            this._end(p);
        }
        // ---- (round 19) screen-space reflections (half size), light shafts (quarter size)
        if (on.ssr && this.ssr.ready && this.half && on.half && this.fx.ssr > 0 && (!this.fx.ssrWet || f.wet > 0.05)) {
            const p = this._begin('ssr'); refl = this.ssr.render(S, this.half, camera, w, h); this._end(p);
        }
        if (on.volumetric && this.shafts.ready && this.fx.shafts > 0 && f.shaft && (f.shaft.k > 0.001 || (f.vol && f.vol.on > 0))) {
            const p = this._begin('volumetric');
            air = this.shafts.render(S, camera, w, h, f, this.csm && this.csm.enabled && this.csm.active > 0 && !this.noShadows ? this.csm.sun : null);
            this._end(p);
        }
        if (on.bloom && this.half && this.bloom.levels.length && f.bloom > 0) {
            const p = this._begin('bloom');
            this.bloom.threshold = f.threshold; this.bloom.knee = f.knee;
            glow = this.bloom.render(this.half, w, h);
            this._end(p);
        }
        this.grade.exposureOn = on.exposure;
        if (on.exposure && this.grade.meter) { const p = this._begin('exposure'); this.grade.expose(S, f.dt, f.night, f.flash || 0); this._end(p); } else this.grade.expose(S, 0, 0);
        {
            const p = this._begin('composite');
            this.grade.setLook(f.look, f.dt, f.wet || 0);
            const ldr = this.grade.ldr;
            if (ldr) ldr.use(w, h);
            this.grade.fxaaOn = on.fxaa && !!ldr;
            this.grade.taaOn = taa;
            // (drawn smaller than the canvas: a stronger contrast-adaptive sharpen stands in for the 5-tap Catmull-Rom upscale, 5 taps fewer at every canvas pixel)
            // (round 19: Settings, Sharpness scales it, f.sharpK 0..2, 1 the level's own)
            const sk = f.sharpK ?? 1;
            // (round 20: the strength follows the scale smoothly from 100 % down to 90 %, so dynamic resolution's small steps do not switch it)
            const upK = Math.min(1, Math.max(0, (1 - this.scale) / 0.1));
            this.grade.sharpen = (f.sharpen ?? 0.30) * (0.25 + 0.75 * upK) * sk;
            this.grade.setExtras(refl, air, f);
            this.grade.composite(S, ao, glow, camera, f);
            this._end(p);
            if (this.grade.fxaaOn && !taa) { P.fxaa.ran = true; P.fxaa.calls = 1; P.fxaa.triangles = 1; p.calls -= 1; p.triangles -= 1; }
        }
        if (taa) {
            let p = this._begin('taa');
            const hist = this.taa.resolve(this.grade.ldr, S.depth, camera);
            this._end(p);
            p = this._begin('fxaa');
            // a light sharpen: more where more was rebuilt (round 19: the Sharpness slider scales it; the HQ resolve a little more)
            this.grade.present(hist, Math.min(1.2, ((f.sharpen ?? 0.22) + 0.3 * (1 - Math.min(1, this.fx.taa)) + (this.taa.hq ? 0.08 : 0)) * (f.sharpK ?? 1)));
            this._end(p);
        }
        r.setRenderTarget(null);
        for (const n of NAMES) { const p = P[n]; p.ms = p.ran ? p.ms * 0.9 + p.last * 0.1 : p.ms * 0.9; }
        if (this.gpu) this.gpu.frame(P);
        if (gt) gt.end();
        if (r.gpuMem) r.gpuMem.endFrame();
        this.frames++;
    }

    // Builds every shader of the pipeline and of the scene before play: one frame with
    // every pass on, every object of the scene shown, into the real targets.
    warmUp(scene, camera, f) {
        if (!this.ok) return 0;
        const r = this.renderer;
        const before = r.info.programs ? r.info.programs.length : 0;
        const saveOn = { ...this.on }, hidden = [];
        for (const n of NAMES) this.on[n] = true;
        // (lights stay as they are: their number is part of every program)
        scene.traverse((o) => { if (o.visible === false && !o.isLight && !o.userData.noWarm) { hidden.push(o); o.visible = true; } });
        const culled = [];
        scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
        // a dummy draw of every instanced kind that has nothing to draw yet (the fields of
        // chunks not streamed in, the cars of models not seen, the people's levels): with no
        // instance, three.js uploads its textures but the driver (ANGLE on Direct3D builds
        // its shaders per vertex layout at the first real draw) does nothing, and the first
        // instance in play is then a stall of up to seconds (the owner's HD 620: 5.7 s)
        const empty = [];
        scene.traverse((o) => {
            if (o.isInstancedMesh && o.count === 0) { empty.push([o, 'count', 0]); o.count = 1; }
            else if (o.geometry && o.geometry.isInstancedBufferGeometry && !(o.geometry.instanceCount > 0)) { empty.push([o.geometry, 'instanceCount', o.geometry.instanceCount]); o.geometry.instanceCount = 1; }
        });
        const wet = f.wet, bloom = f.bloom, drops = f.drops, contact = f.contact, dof = f.dof, heat = f.heat;
        f.wet = 1; f.bloom = Math.max(0.05, f.bloom); f.drops = 0.5;
        // (round 19: every branch of the composite once)
        f.contact = 0.5; f.dof = { on: true, focus: 10, range: 3, blur: 0.01 }; f.heat = { k: 0.5, horizon: 0.5 };
        const lutWas = this.lut.look; this.lut.set('film');
        if (this.culler) this.culler.warm();
        this._marker(scene);
        try {
            if (this.planar) this.planar.frame = 0;
            this.render(scene, camera, f);
            // (round 28: not in the Mini edition, which holds these passes off whatever the level (core/settings.js
            // MINI_FORCED_MODERN): their nine programs were a second of its first start on a weak machine)
            if (!MINI) {
                // temporal upscaling's resolve, also when this level does not use it (switched on in play: no compile)
                if (this.grade.ldr) this.taa.warm(this.grade.ldr, this.scene.depth, camera);
                // (round 20) the motion vectors' three programs
                this.motion.culler = this.culler;
                this.motion.warm(r, camera, this.scene.depth, this.taa.prevVP, scene);
                // (round 19) the reflections and the shafts, also where this level has no target for them
                if (this.half) this.ssr.warm(this.scene, this.half, camera);
                if (f.shaft) this.shafts.warm(this.scene, camera, f, this.csm ? this.csm.sun : null);
            }
            if (this.probe) this.probe.warm(r, scene);
            // the passes that write to the canvas when FXAA is off
            this.on.fxaa = false;
            this.grade.composite(this.scene, null, null, camera, f);
        } finally {
            f.wet = wet; f.bloom = bloom; f.drops = drops; f.contact = contact; f.dof = dof; f.heat = heat;
            this.lut.set(lutWas);
            for (const o of hidden) o.visible = false;
            for (const o of culled) o.frustumCulled = true;
            for (const [o, k, v] of empty) o[k] = v;
            Object.assign(this.on, saveOn);
            if (this.gpuT) this.gpuT.reset();
            this.grade.snap = true; this.grade.lookSnap = true;
            this.taa.reset = true;
            if (this.culler) this.culler.warming = false;
        }
        return (r.info.programs ? r.info.programs.length : 0) - before;
    }

    // The passes with what they cost and the targets with their sizes.
    report() {
        const passes = NAMES.map((n) => {
            const p = this.pass[n];
            return { name: n, on: !!this.on[n], ran: p.ran, cpuMs: +p.ms.toFixed(3), gpuMs: p.gpuMs, calls: p.calls, triangles: p.triangles };
        });
        const targets = this.targets().map((t) => t.describe());
        const shadow = this.csm ? this.csm.describe() : [];
        const bytes = targets.reduce((a, t) => a + t.bytes, 0) + shadow.reduce((a, t) => a + t.bytes, 0);
        return { width: this.W, height: this.H, scale: this.scale, usedWidth: this.w, usedHeight: this.h, passes, targets: [...targets, ...shadow], targetBytes: bytes, allocations: this.allocations, programs: this.renderer.info.programs ? this.renderer.info.programs.length : 0 };
    }

    // GPU time per pass through timer queries (off by default: tests switch it on).
    enableGpuTiming() {
        const gl = this.renderer.getContext();
        const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        if (!ext) return false;
        const pending = [];
        let cur = null;
        this.gpu = {
            begin: (name) => { if (pending.length > 64) return; cur = { name, q: gl.createQuery() }; gl.beginQuery(ext.TIME_ELAPSED_EXT, cur.q); },
            end: () => { if (!cur) return; gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push(cur); cur = null; },
            frame: (P) => {
                while (pending.length && gl.getQueryParameter(pending[0].q, gl.QUERY_RESULT_AVAILABLE)) {
                    const e = pending.shift();
                    if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(e.q, gl.QUERY_RESULT) / 1e6; const p = P[e.name]; p.gpuMs = p.gpuMs < 0 ? ms : p.gpuMs * 0.9 + ms * 0.1; }
                    gl.deleteQuery(e.q);
                }
            },
        };
        return true;
    }

    dispose() {
        if (this.scene) this.scene.dispose();
        if (this.half) this.half.dispose();
        if (this.copy) this.copy.dispose();
        this.ssao.release(); this.bloom.release(); this.grade.release(); this.taa.release(); this.ssr.release(); this.shafts.release(); this.lut.dispose();
        if (this.probe) this.probe.release();
        this.fs.dispose();
        if (this.gpuT) this.gpuT.dispose();
        this.white.dispose();
        this.built = null;
    }
}
