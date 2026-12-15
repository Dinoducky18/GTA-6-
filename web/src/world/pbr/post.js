// The picture after the scene is drawn. This file is the game's side of the renderer in
// web/src/render/: it keeps the entry point the game has always called,
//     game.post = new Post(renderer, quality);  game.post.render(scene, camera, night)
// and behind it runs the frame pipeline (render/pipeline.js: cascaded shadows, the HDR
// scene target, ambient occlusion, bloom, exposure, ACES and the grade, FXAA), tells it
// each frame what the game is doing (the hour, the weather, the speed), and applies the
// quality presets (settings.js: QUALITY[..].fx). Where the browser cannot draw into
// floating-point targets the scene goes straight to the canvas, as it always could.

import { cityLook } from '../../render/colorlut.js';      // (round 31: the city-and-hour grade)
import { CITY } from '../../core/city.js';
import { Pipeline, PASS_PRESETS } from '../../render/pipeline.js';
import { Csm } from '../../render/csm.js';
import { PlanarReflection } from '../../render/wetroad.js';
import { InstanceCuller } from '../../render/instcull.js';
import { PBR_UNIFORMS } from '../../render/pbr.glsl.js';
import { NightLights } from '../../render/nightlights.js';
import { QUALITY } from '../../core/settings.js';
import { MINI, POTATO } from '../../core/edition.js';      // (round 26: POTATO is the Mini edition's Classic look; the Modern look has the grade, golden hour and filtering)
import { Decals, DECAL_RING } from '../decals.js';
import { setDetailQuality, DETAIL } from './detail.js';
import { setSurfaceQuality } from './surfq.js';     // (round 19: anti-repetition and wall weathering by level)
// ---- round 19 (sbs-r19-render): the look
import { LOD_BIAS } from './inject.js';
import { ExtraLights } from '../../render/xlights.js';
import { CityNight } from '../../render/citynight.js';      // (round 22)
import { LocalProbe } from '../../render/localprobe.js';
import { Anisotropy } from '../../render/aniso.js';
import * as THREE from 'three';

const lvlOf = (q) => q.level || q.name;
// (round 20) the share of the golden-hour look by level (the grade and aerial perspective cost a few arithmetic steps)
const VOL = { high: 0.6, ultra: 1, hd: 1 };      // (round 20) the volumetric fog's share by level
const LOOK20 = { verylow: 0.5, low: 0.7, medium: 0.85, high: 1, ultra: 1, hd: 1 };
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Post {
    // the frame's numbers, as new (round 28: shared with web/test/skyflash.test.mjs, which used to copy a part of it
    // and broke when the frame grew)
    static newFrame() {
        return {
            dt: 0.016, time: 0, night: 0, look: { day: 1, sunset: 0, night: 0, overcast: 0 }, speed: 0, wet: 0, rain: 0, planeY: 0,
            bloom: 0.4, threshold: 4, knee: 2, exposure: 1, vignette: 0.16, aberration: 0, drops: 0, grain: 0, ao: 0.8,
            // (round 19) the Sharpness slider (0..2 times the level's own), the sun's direction (world, towards it), contact
            // shadows' strength, the light shafts, heat haze and the cutscenes' depth of field (render/pipeline.js, grade.js)
            sharpK: 1, sunDir: new THREE.Vector3(0, 1, 0), contact: 0,
            shaft: { k: 0, color: new THREE.Vector3(), dir: new THREE.Vector3(0, 1, 0), density: 0.004, falloff: 0.025, ground: 0, g: 0.62, reach: 90, shadows: true },
            heat: { k: 0, horizon: 0.5 }, dof: { on: false, focus: 10, range: 3, blur: 0.012 },
            // (round 20) aerial perspective and the golden-hour grade (render/grade.js)
            aerial: { k: 0, density: 0.0012, glow: 1.2, desat: 0.25, start: 80, color: new THREE.Vector3() }, gold: new THREE.Vector3(),
            // (round 20) volumetric fog in the light shafts' walk (render/shafts.js): height fog, lamps and headlights in the air
            vol: { on: 0, height: 0, level: 1.5, falloff: 0.2, sunShare: 0.6, amb: new THREE.Vector3(), n: 0, lightK: 1, ext: 1, lights: Array.from({ length: 15 }, () => new THREE.Vector4()) },
    };
    }

    constructor(renderer, quality) {
        this.renderer = renderer;
        this.quality = quality;
        this.pipeline = new Pipeline(renderer);
        // On the weakest levels three.js does not ask the driver whether each program linked
        // (getProgramParameter right after the link waits for the compile to finish: a stall
        // per program on an integrated chip). A broken shader then shows as a missing object
        // instead of a console message; the tests run the other levels with the check on.
        if (quality.level === 'verylow' || quality.level === 'low') renderer.debug.checkShaderErrors = false;
        this.failed = !this.pipeline.ok;
        this.game = null;
        this.csm = null;
        this.planar = null;
        // what the frame looks like; the pipeline reads it (see Pipeline.render)
        this.frame = Post.newFrame();
        this.aniso = new Anisotropy(renderer);
        this._v3 = new THREE.Vector3();
        this._anisoT = 0;
        this.fx = this.fxOf(quality);
        this.pipeline.configure(this.fx);
        if (renderer.gpuMem) renderer.gpuMem.quality = quality.name;
        this.warmed = 0;
        // what the shaders were built for (warmUp compiles these passes and no others)
        this.builtFx = { ...this.fx };
        this.builtShadows = !!quality.shadows;
    }

    // Would quality q need shader programs that were not built at load? (a pass that was
    // off, shadows that were off, the physical car materials of a game started on Low)
    needsPrograms(q) {
        const fx = this.fxOf(q), b = this.builtFx, B = this.game && this.game.builtQuality;
        return !!((q.shadows && !this.builtShadows) || (fx.ssao > 0 && !(b.ssao > 0)) || (fx.bloom > 0 && !(b.bloom > 0))
            || (fx.reflections === 'planar' && b.reflections !== 'planar') || (fx.refraction && !b.refraction)
            || (fx.exposure && !b.exposure) || (fx.fxaa && !b.fxaa) || (B && B.name === 'low' && q.name !== 'low'));
    }

    // The passes as the started game can draw them without new programs: what was off at
    // load stays off until a restart (the settings offer one).
    capFx(fx) {
        const b = this.builtFx;
        if (!(b.ssao > 0)) fx.ssao = 0;
        if (!(b.bloom > 0)) fx.bloom = 0;
        if (b.reflections !== 'planar') fx.reflections = 'env';
        if (!b.refraction) fx.refraction = false;
        if (!b.exposure) fx.exposure = false;
        if (!b.fxaa) fx.fxaa = false;
        return fx;
    }

    // The frame can be drawn smaller than the canvas without allocating anything.
    get dynamicResolution() { return !this.failed; }
    setScale(s) { this.pipeline.setScale(s); }

    fxOf(q) {
        const fx = { ...PASS_PRESETS.high, ...(q.fx || {}) };
        // round 9, temporal upscaling (render/taa.js): the scene at the upscaling share of the canvas (the resolution
        // slider, automatic resolution and the frame floor's resolution steps still scale it, relative to the level's
        // own default), no multisampling (the temporal resolve smooths the edges), no FXAA (a light sharpen instead)
        if (fx.taa > 0) {
            const base = (QUALITY[q.level] || QUALITY[q.name] || { resScale: 1 }).resScale || 1;
            fx.renderScale = fx.taa / base;
            fx.msaa = 0;
        }
        // (r15 polish) 'Sharp' upscaling (settings.upscaling, fx.potato without the Mini edition): at most 67 % of the canvas
        // (as Balanced), no multisampling, enlarged by the one-pass edge-adaptive upscale; never more than the level drew
        if (fx.potato && !(fx.taa > 0) && q.level !== 'verylow') {
            const base = (QUALITY[q.level] || QUALITY[q.name] || { resScale: 1 }).resScale || 1;
            fx.renderScale = Math.min(fx.renderScale || 1, 0.67 / base);
            fx.msaa = 0;
        }
        // round 9, what the saving is spent on near the camera (High and Ultra with upscaling on; the frame floor's
        // first step, 'extras', takes it all back): contact occlusion, a sharper wet-road mirror drawn every frame,
        // (applyWorld) tighter near shadows, denser grass in the nearest ring, parallax on the paving, the decals
        const lvl = q.level || q.name;
        fx.extras = fx.taa > 0 && (lvl === 'high' || lvl === 'ultra' || lvl === 'hd') && this.extrasOn();
        if (fx.extras) {
            fx.contact = lvl === 'ultra' || lvl === 'hd' ? 6 : 4;
            // (round 25: not under the laptop preset, whose mirror is drawn every second frame at its own size)
            if (fx.reflections === 'planar' && !fx.laptop) { fx.reflScale = Math.min(0.5, (fx.reflScale || 0.25) + 0.09); fx.reflEvery = 1; }
        }
        return fx;
    }
    // (round 9) the frame floor has not taken the near extras away (core/floor.js 'extras'; in the strict ladder its first step)
    extrasOn() { const k = this.game && this.game.floorK; return !k || ((k.extras ?? 1) >= 1 && (k.shadows ?? 1) >= 1 && (k.res ?? 1) >= 1); }

    // Once the world and the game exist: shadows, the wet-road mirror, what the mirror leaves out.
    attach(game) {
        this.game = game;
        const world = game.world, fx = this.fx;
        // the street lamps nearest the camera as real lights (before any shader is compiled:
        // their number is in every program)
        game.nightLights = new NightLights(game);
        // (round 19) the extra lights of the night (neon, headlights): their list is in every adopted program from the start
        this.xl = new ExtraLights(game);
        this.xl.setQuality(this.fx);
        // (round 22) a city at night: screens that light the street (through the extra lights), lit landmarks seen from far, the windows by district and hour
        try { this.cn = new CityNight(game); this.cn.setQuality(this.fx); this.xl.city = this.cn; game.cityNight = this.cn; } catch (e) { console.warn('city night:', e && e.message); this.cn = null; }
        if (this.failed) { this.applyWorld(); return; }
        this.csm = new Csm(game.scene, world.sky.sun, this.renderer);
        this.csm.configure(fx);
        this.csm.configure({ softShadow: fx.softShadow || 0 });
        this.pipeline.csm = this.csm;
        this.planar = new PlanarReflection();
        this.planar.configure(fx);
        this.pipeline.planar = this.planar;
        const city = world.city;
        // the world's instanced kinds, culled per pass: the camera's and each cascade's (render/instcull.js)
        this.culler = new InstanceCuller();
        for (const fl of city.fields || []) {
            if (fl.mesh && fl.mesh.isInstancedMesh && fl.capacity >= 8) this.culler.add(fl.mesh);
            for (const m of new Set(fl.meshes || [])) if (m.isInstancedMesh && m.instanceMatrix.count >= 8) this.culler.add(m);     // (world/pbr/lodfield.js: a mesh per level)
        }
        this.culler.scene = game.scene;
        this.culler.occlusion = city.vis || null;      // [r9 view] what the nearest buildings hide (world/visibility.js)
        // [r9 view] two instanced sets that were drawn whole in every pass (frustumCulled false): the traffic lights'
        // lamps round the camera and the far skyline's towers; culled per instance like the fields
        for (const m of [city.bulbs, city.far && city.far.sky]) if (m && m.isInstancedMesh) this.culler.add(m);
        this.culler.minPx = fx.cullPx ?? 2;
        // (round 20) the neon's additive glow (and its culled views), the lamps' halos and pools are not part of the upscaler's reactive mask (render/pipeline.js)
        const neon = city.F && city.F.neon && city.F.neon.mesh;
        const early = [city.glowMesh, city.poolMesh].filter(Boolean);      // (and the street lamps' halos and ground pools: still light, no effect)
        if (neon) { const e = this.culler.entries.find((x) => x.src === neon); early.push(neon, ...(e ? e.views : [])); }
        this.pipeline.reactEarly = early;
        this.pipeline.culler = this.culler;
        this.csm.culler = this.culler;
        if (city.buildings) city.buildings.userData.shadowFar = true;     // the far cascade draws these only (render/csm.js)
        for (const o of [city.groundMesh, world.rain && world.rain.mesh, world.rain && world.rain.splash, world.water && world.water.mesh, world.water && world.water.lake, world.rain && world.rain.bolt]) this.planar.exclude(o);
        if (world.rain) world.rain.groundAt = (x, z, y) => world.groundAt(x, z, y);
        this.pipeline.onScene = () => this.allocatePlanar();
        this.allocatePlanar();
        // (round 19) the local reflection probe (High and Ultra): the player and their car are not drawn into it
        this.probe = new LocalProbe();
        this.probe.hide = () => { const h = this._probeHide || (this._probeHide = []); h.length = 0; if (game.vehicle && game.vehicle.group) h.push(game.vehicle.group); if (game.player && game.player.mesh) h.push(game.player.mesh); if (game.player && game.player.group) h.push(game.player.group); return h; };
        this.pipeline.probe = this.probe;
        this.allocateProbe();
        this.applyWorld();
    }
    // (round 19) the probe's cubes where the level has it (64 a face at High, 128 at Ultra; a face every third frame at Ultra, every fourth at High)
    allocateProbe() {
        const p = this.probe, fx = this.fx;
        if (!p || this.failed) return;
        const lvl = this.quality.level || this.quality.name, size = lvl === 'ultra' ? 128 : 64;
        if (fx.probes && (!p.ready || p.size !== size)) { p.allocate(size); this.pipeline.allocations++; }
        p.every = lvl === 'ultra' ? 3 : 4;
    }

    // What the level changes outside the pipeline: the sky's cost, the reflection probe,
    // the far skyline, how many street lamps light the world (render/nightlights.js).
    applyWorld() {
        const g = this.game, fx = this.fx;
        if (!g || !g.world) return;
        const sky = g.world.sky;
        sky.envFrozen = !!fx.envFrozen;
        // (the first time at once; a change of level in play fades the sky over a second: world/sky.js)
        if (sky.simpleTarget === undefined) sky.uniforms.uSimple.value = fx.simpleSky ? 1 : 0;
        sky.simpleTarget = fx.simpleSky ? 1 : 0;
        // (round 20) the second cloud layer and the stronger glare: High, Ultra (and HD), never Mini
        // (round 20) the utility poles' long shadows: High and up only (a draw call per cascade)
        { const pf = g.world.city && g.world.city.propFields && g.world.city.propFields.get(17 * 2), lv = lvlOf(this.quality); if (pf) pf.mesh.castShadow = lv === 'high' || lv === 'ultra' || lv === 'hd'; }
        { const lv = lvlOf(this.quality); if (sky.uniforms.uCloudQ) sky.uniforms.uCloudQ.value = !MINI && (lv === 'high' || lv === 'ultra' || lv === 'hd') ? 1 : 0; }
        const far = g.world.city && g.world.city.far;
        if (far && far.sky) far.sky.visible = !fx.farLite;
        if (g.nightLights) g.nightLights.setQuality(fx);
        // (round 19) the look: the extra lights' budget, the colour look, the texture filtering, the probe, specular anti-aliasing
        if (this.xl) this.xl.setQuality(fx);
        if (this.cn) this.cn.setQuality(fx);
        this.applyLook();
        this.applyNear();
    }

    // (round 19) what the settings choose of the look and can change at once
    applyLook() {
        const g = this.game, fx = this.fx, s = g && g.settings ? g.settings : {};
        // (round 31: 'city' is built a few slices a frame by fill(), from the hour and the city)
        if (MINI || s.colorPreset !== 'city') this.pipeline.lut.set(MINI ? 'natural' : s.colorPreset || 'natural');
        PBR_UNIFORMS.nhLook.value.x = fx.specAA || 0;
        if (this.aniso.set(POTATO ? 0 : fx.aniso || 0) && g && g.scene) this.aniso.apply(g.scene);
        this.allocateProbe();
    }

    // ---- round 9: the near detail and the extras (world/decals.js, world/pbr/detail.js), by level and frame floor
    applyNear() {
        const g = this.game, fx = this.fx, lvl = this.quality.level || this.quality.name, on = this.extrasOn();
        if (!g || !g.world) return;
        // (the frame floor tries a lower upscaling level before it takes anything from the world: core/floor.js)
        if (g.tuner && g.tuner.floor) { g.tuner.floor.upscaled = fx.taa > 0; g.tuner.floor.extrasLive = !!fx.extras || (DECAL_RING[lvl] || 0) > 0 || (g.tuner.floor.taken || []).includes('extras'); }
        if (!this.decals && g.world.city && g.world.plan && !this.failed) this.decals = new Decals(g.world.city, g.world.plan, g.scene);
        // the decals: Medium and up; the floor's first step takes them (with the extras)
        if (this.decals) {
            this.decals.setRing(on ? DECAL_RING[lvl] || 0 : 0);
            if (this.planar) this.planar.exclude(this.decals.mesh);
        }
        // detail normals by level (the floor's 'walls' step, plainer walls, takes them too); parallax only with the extras on
        // (the uniforms ease towards these in render(): nothing changes at once)
        const k = DETAIL.uniforms.uDetK.value, k0 = k.clone();
        setDetailQuality(lvl, (g.floorK ? g.floorK.walls ?? 1 : 1) >= 1);
        setSurfaceQuality(lvl, (g.floorK ? g.floorK.walls ?? 1 : 1) >= 1);
        if (!on) k.w = 0;
        this.detailTarget = k.clone();
        if (this._detailSet) k.copy(k0); else this._detailSet = true;
        // (tighter near shadows by the first cascade's split was tried and left out: it changed which cascade covers a
        // wall and so lit it differently; the easing stays in csm.js for a later try: REPORT-sbs-r9-detail.md, Needs Discussion)
        // denser grass in the nearest ring (world/pbr/clutter.js)
        const grass = g.world.city && g.world.city.pbrGrass;
        if (grass && grass.ok) grass.setDense(!!fx.extras);
    }
    get detail() {
        const d = this.decals, k = DETAIL.uniforms.uDetK.value;
        return { stats: () => ({ ...(d ? d.stats() : { decals: 0, placed: 0, chunks: 0, ring: 0 }), on: !!(k.z > 0), detailRange: k.y, pom: k.w, extras: !!this.fx.extras, contact: this.fx.contact | 0 }) };
    }

    allocatePlanar() {
        const p = this.pipeline;
        if (this.planar && this.fx.reflections === 'planar' && p.W && (!this.planar.target || this._pw !== p.W || this._ph !== p.H)) {
            this._pw = p.W; this._ph = p.H;
            if (this.planar.allocate(p.W, p.H)) p.allocations++;
        }
    }

    // A change of quality in the settings or by the automatic tuner. Stepping down
    // switches passes off and builds nothing; stepping up allocates what is missing.
    // full: also what needs new programs (on the title screen, before a game: the game
    // compiles them behind it with warmShaders); in play such parts wait for a restart.
    applyQuality(quality, full = false) {
        this.quality = quality;
        this.fx = this.fxOf(quality);
        if (!full) this.capFx(this.fx);
        if (this.renderer.gpuMem) this.renderer.gpuMem.quality = quality.name;
        if (this.failed) return;
        this.pipeline.configure(this.fx);
        if (this.csm) {
            const shadows = quality.shadows && (full || this.builtShadows);
            this.csm.configure({ ...this.fx, cascades: shadows ? this.fx.cascades : 0 });
            // shadows wanted but the shaders were built without them (a start with shadows off): only before play
            if (shadows && !this.csm.enabled) { this.renderer.shadowMap.enabled = true; this.csm.setCasting(true); }
        }
        if (full) { this.builtFx = { ...this.fx }; this.builtShadows = this.builtShadows || !!quality.shadows; }
        if (this.planar) { this.planar.configure(this.fx); this._pw = 0; }
        if (this.csm) this.csm.configure({ softShadow: this.fx.softShadow || 0 });
        if (this.culler) this.culler.minPx = this.fx.cullPx ?? 2;
        this.applyWorld();
    }

    // Kept for callers of the earlier Post: the target the scene is drawn into, and a
    // change of picture size (the pipeline's targets follow the canvas by themselves and
    // automatic resolution only moves a viewport inside them: nothing to do).
    warmTarget() { if (this.failed) return null; this.pipeline.setSize(); return this.pipeline.scene ? this.pipeline.scene.rt : null; }
    resizeTargets() { return !this.failed; }

    // Before warmUp, behind the loading screen: every program the scene needs, compiled in
    // parallel where the browser can (KHR_parallel_shader_compile through
    // renderer.compileAsync), so the warm-up frame finds them linked and the loading screen
    // does not freeze on one long compile. Returns the number of new programs.
    async warmAsync(scene, camera) {
        const r = this.renderer;
        if (this.failed || !r.compileAsync) return 0;
        const before = r.info.programs ? r.info.programs.length : 0;
        const hidden = [];
        scene.traverse((o) => { if (o.visible === false && !o.isLight && !o.userData.noWarm) { hidden.push(o); o.visible = true; } });
        try {
            r.setRenderTarget(this.warmTarget());
            await Promise.race([r.compileAsync(scene, camera), new Promise((res) => setTimeout(res, 20000))]);
        } catch (e) { /* the warm-up frame compiles what is left */ } finally {
            for (const o of hidden) o.visible = false;
            r.setRenderTarget(null);
        }
        return (r.info.programs ? r.info.programs.length : 0) - before;
    }

    // Everything that can be compiled is compiled now (behind the loading screen).
    warmUp(scene, camera) {
        if (this.failed) { try { this.renderer.compile(scene, camera); } catch (e) { /* compiled lazily */ } return 0; }
        this.fill(0.016);
        this.allocatePlanar();
        // the people (one InstancedMesh of boxes, game/figure.js) exist once the game has started
        const pool = this.game && this.game.people && this.game.people.pool;
        if (this.culler && pool && pool.mesh) this.culler.add(pool.mesh);
        // (round 19: the extra lights' loop and the probe's reading are in the programs from the start; one light in use
        // during the warm-up, the probe on, so that nothing in them is first compiled in play)
        PBR_UNIFORMS.nhLook.value.y = 1;
        if (this.probe && !this.probe.ready) { this.probe.allocate(16); this._probeWarm = true; }
        const n = this.pipeline.warmUp(scene, camera, this.frame);
        if (this._probeWarm) { this.probe.release(); this._probeWarm = false; this.allocateProbe(); }
        PBR_UNIFORMS.nhLook.value.y = 0;
        this.warmed = this.renderer.info.programs ? this.renderer.info.programs.length : 0;
        return n;
    }

    // The frame's numbers from the state of the game.
    fill(dt) {
        const f = this.frame, g = this.game;
        f.dt = dt;
        if (!g) return f;
        const sky = g.world.sky, w = g.world.weather, s = g.settings;
        const e = sky.elevation ?? 40, night = sky.night;
        f.time = g.world.time;
        f.night = night;
        // (round 20) the warm look holds through the golden hour (the sun up to about 20 degrees), both ends of the day
        f.look.day = sstep(10, 28, e);
        f.look.sunset = sstep(-7, 0, e) * (1 - sstep(12, 26, e)) * (1 - w.overcast * 0.7);
        f.look.night = night;
        f.look.overcast = w.overcast;
        f.wet = w.wet; f.rain = w.rain; f.flash = w.flash || 0;
        // speed: felt from about 90 km/h, all of it at 250
        const v = g.vehicle, reduced = s.effects === 'reduced';
        const sp = g.state === 'playing' && g.mode === 'drive' && v ? Math.abs(v.speed || 0) : 0;
        const target = this.fx.motionFx && s.motionFx !== false && !reduced ? sstep(25, 70, sp) : 0;
        f.speed += (target - f.speed) * Math.min(1, dt * 3);
        // (r15 polish) motion blur (Settings, Motion blur: 'auto' is on from Medium up in Full and Light, never in Mini):
        // a shutter of half a frame, on while playing or watching a scene
        { const mb = s.motionBlur === 'on' || (s.motionBlur !== 'off' && this.fx.mblur); f.mblur = mb && !MINI && !reduced && (g.state === 'playing' || g.state === 'switch') ? 0.5 : 0; }
        f.vignette = 0.15 + 0.13 * f.speed;
        f.aberration = 0.0065 * f.speed;
        f.drops = this.fx.drops && s.lensDrops !== false && !reduced && g.state === 'playing' ? sstep(0.55, 0.95, w.rain) * 0.9 : 0;
        f.grain = s.grain ? 0.035 : 0;
        // (round 31) Lens (Settings, Picture: off by default, never in Mini): the look of a real camera lens all the time, not
        // only at speed: a soft vignette, a faint colour fringe at the edges, a little more glow round bright lights. The
        // same last pass and its numbers: no new shader, no new pass (web/test/r31look.mjs measures it)
        if (s.lensFx && !MINI) { f.vignette += 0.12; f.aberration += 0.0018; }
        // (round 31) the city-and-hour grade: the table follows the hour, four slices of it a frame when it changes
        if (!MINI && s.colorPreset === 'city' && this.pipeline && this.pipeline.lut.begin) { const L = this.pipeline.lut; L.begin(cityLook(CITY, g.hour || 12)); L.step(4); }
        if (g.slowmo && g.slowmo.w > 0) g.slowmo.grade(f);      // SLOW-MOTION MOMENTS: vignette, fringes, grain, a paler grade (game/slowmo.js)
        // bloom: lamps and windows glow more at night, the sun's glare by day
        // (round 19, bloom tuning: lights glow without washing the picture out) a higher threshold by day, so that sunlit
        // walls and the sky do not haze over; at night a little less spread but the lamps, neon and tail lights still bloom
        // (round 20) golden hour: a little lower threshold and more spread, the sun-bleached glow of the reference
        const gold = POTATO ? 0 : (sky.golden || 0) * (1 - w.overcast * 0.8);
        // (round 30, Light and Full: at night a lower threshold and more glow, so neon, lit windows and lamps bloom; ambient
        // occlusion a little stronger where it is drawn at full quality, High and up)
        f.threshold = 4.6 - (MINI ? 2.8 : 3.3) * night - 0.6 * gold;
        f.knee = f.threshold * 0.42;
        f.bloom = 0.27 + (MINI ? 0.27 : 0.4) * night + 0.12 * sky.dusk * (1 - night) + 0.03 * gold + (s.lensFx && !MINI ? 0.05 : 0);
        this.look20(f, sky, w, e, gold);
        f.ao = !MINI && this.fx.ssao >= 8 ? 1.0 : 0.8;
        // ---- (round 19) the look's numbers
        {
            const fx = this.fx;
            f.sharpK = Math.max(0, Math.min(2, (s.sharpness ?? 0.5) * 2));
            const sun = sky.sun;
            f.sunDir.copy(sun.position).sub(sun.target.position).normalize();
            const sunUp = sky.useMoon ? 0 : sstep(-2, 8, e);
            // contact shadows: by day, in sunlight (none under heavy cloud)
            f.contact = fx.sunContact > 0 && !reduced ? 0.6 * sunUp * (1 - 0.8 * w.overcast) : 0;
            // light shafts and sunlit haze: thicker near the ground, in mist and fog, in the low sun of morning and evening
            const sh = f.shaft, low = 1 - sstep(10, 45, e);
            sh.k = fx.shafts > 0 && !reduced && !MINI ? sunUp * (1 - 0.75 * w.overcast) : 0;
            sh.dir.copy(f.sunDir);
            sh.color.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity * 0.55);
            sh.density = 0.0022 + 0.0035 * low + 0.012 * (w.fog || 0) + 0.002 * w.rain;
            sh.falloff = 1 / (28 + 40 * low);
            sh.ground = g.world.groundAt(g.camera.position.x, g.camera.position.z, g.camera.position.y + 2);
            sh.g = 0.62 + 0.12 * low;
            sh.reach = 70 + 50 * low;
            this.volume(f, sky, w, e, reduced);
            // heat haze: a hot, dry, sunny midday (the sun high), far over the road
            const hot = fx.heat && !reduced && !MINI ? sstep(35, 60, e) * (1 - w.overcast) * (1 - Math.min(1, w.wet * 3)) * (1 - w.rain) : 0;
            f.heat.k = hot;
            if (hot > 0) {
                // the horizon's height on screen from the camera's pitch (vUv y, 0 at the bottom)
                const cam = g.camera, fwd = this._fwd || (this._fwd = new THREE.Vector3());
                cam.getWorldDirection(fwd);
                const pitch = Math.asin(Math.max(-1, Math.min(1, fwd.y))), half = THREE.MathUtils.degToRad(cam.fov * 0.5);
                f.heat.horizon = 0.5 - Math.tan(pitch) / Math.tan(half) * 0.5;
            }
            // depth of field in cutscenes (Medium and up): focused on the one who speaks
            const M = g.missions, cine = M && M.cine && M.cine.focus;
            f.dof.on = !!cine && (lvlOf(this.quality) !== 'low' && lvlOf(this.quality) !== 'verylow') && !MINI;
            if (f.dof.on) {
                const who = M.cine.speaker, fp = who === 'player' ? g.playerPos() : who && who.pos ? who.pos : M.cine.focus;
                const c = g.camera.position, fy = (fp.y !== undefined ? fp.y : g.world.groundAt(fp.x, fp.z, c.y + 5)) + 1.5;
                f.dof.focus = Math.sqrt((fp.x - c.x) ** 2 + (fy - c.y) ** 2 + (fp.z - c.z) ** 2);
                f.dof.range = 1.2 + f.dof.focus * 0.15;
                f.dof.blur = 0.011;
            }
        }
        // (a lift at night; more where no exposure pass adapts to the dark: Low)
        // (eased: a change of level in play that switches the exposure pass changes the lift)
        const lift = 1 + (this.pipeline.on.exposure ? 0.1 : 0.55) * night;
        f.exposure = this._lifted ? f.exposure + (lift - f.exposure) * Math.min(1, dt * 1.5) : lift;
        this._lifted = true;
        // the road plane for the mirror: the ground under the camera's focus
        const c = g.camera.position;
        const p = g.mode === 'drive' && v ? (v.pos || v.group.position) : g.player && g.player.pos ? g.player.pos : c;
        f.planeY = g.world.groundAt(p.x, p.z, c.y + 2) + 0.02;
        PBR_UNIFORMS.nhWeather.value.set(w.wet, w.rain, g.world.time % 3600, w.wind);
        return f;
    }

    // (round 20) aerial perspective and the golden-hour grade. LOOK20: the level's share of the look (Mini: none;
    // Very low, Low and Medium: the grade only, at a lighter strength, and the warm haze of the fog (world/sky.js); the
    // aerial perspective, a depth read per pixel, High and up). Everything here is numbers in the composite.
    look20(f, sky, w, e, gold) {
        const lvl = lvlOf(this.quality), L = POTATO ? 0 : LOOK20[lvl] ?? 1, s = this.game.settings;
        const day = 1 - sky.night, clear = Math.max(0, 1 - w.fog * 3 - w.rain * 2 - w.overcast);
        const a = f.aerial;
        a.k = !(lvl === 'high' || lvl === 'ultra' || lvl === 'hd') || s.effects === 'reduced' ? 0 : L * (0.42 + 0.2 * gold) * day * (0.4 + 0.6 * clear);
        // denser in a low sun, thinner at noon; begins further out at High and Ultra (their haze is lighter: world/sky.js)
        a.density = (0.00055 + 0.0005 * gold) * (1300 / Math.max(500, this.quality.drawDistance || 1300)) * (1 + 2 * w.fog);
        a.start = 60 + 40 * L;
        a.glow = 0.5 + 1.0 * gold;
        a.desat = 0.18 + 0.15 * gold;
        // the haze's colour: the fog's (the horizon's), warmed and lit by the sun on the sun's side
        const fc = sky.fog.color, sc = sky.sun.color, si = Math.min(3.5, sky.sun.intensity) * (sky.useMoon ? 0 : 1);
        // (round 25: by day the distance in photographs of the cities goes blue-grey, the sky's colour, not warm; the sun warms
        // the haze only as it gets low)
        a.color.set(fc.r, fc.g, fc.b).multiplyScalar(0.8 + 0.1 * day).addScaledVector(this._v3.set(sc.r, sc.g, sc.b), si * (0.006 + 0.055 * gold));
        // the grade: greens toward olive a little all day, more at golden hour; warm shadows and bleached highlights at golden hour
        f.gold.set(L * day * (0.14 + 0.22 * gold) * (1 - 0.6 * w.overcast), L * (0.06 * day + 0.3 * gold), L * (0.03 * day + 0.12 * gold));
    }

    // (round 20) volumetric fog: Ultra (and HD) in full, High lighter (two lights), off below and in Mini. Height fog lies
    // in low ground and over the water, thickest at night and in the early morning and in fog; the sun lights it through
    // the shadow map (the shafts), the nearest street lamps and headlights light it at night. TAA averages the walk's
    // per-frame jitter (the temporal reprojection); no new pass, target or program.
    volume(f, sky, w, e, reduced) {
        const v = f.vol, g = this.game, lvl = lvlOf(this.quality);
        const K = MINI || reduced || !(this.fx.shafts > 0) ? 0 : VOL[lvl] || 0;
        v.on = K;
        if (!K) { v.n = 0; return; }
        const night = sky.night, h = g.hour, morning = sstep(4.5, 6, h) * (1 - sstep(8, 10, h));
        v.height = K * (0.0028 + 0.03 * (w.fog || 0) + 0.004 * w.rain) * (0.3 + 0.7 * Math.max(night, morning, sky.golden ? sky.golden * 0.5 : 0));
        v.level = (g.world.waterLevel ?? 0) + 1.2;
        v.falloff = 1 / (4 + 6 * (w.fog || 0));
        v.sunShare = 0.7;
        const fc = sky.fog.color;
        v.amb.set(fc.r, fc.g, fc.b).multiplyScalar(0.35 + 0.25 * (1 - night));
        v.ext = 1;
        f.shaft.reach = Math.max(f.shaft.reach, lvl === 'high' ? 110 : 150);
        // the lights in the air: the player's headlights, then the nearest street lamps, then the traffic's headlights
        const max = lvl === 'high' ? 2 : 5, L = v.lights;
        let n = 0;
        v.lightK = K * (0.9 + 1.6 * (w.fog || 0) + 0.6 * w.rain) * sky.dusk;
        if (sky.dusk > 0.05) {
            const put = (x, y, z, R, r, gg, b, cosO, dx, dy, dz) => { const o = n * 3; L[o].set(x, y, z, R); L[o + 1].set(r, gg, b, cosO); L[o + 2].set(dx, dy, dz, 0); n++; };
            for (const hl of g.headLights || []) {
                if (n >= max || !(hl.intensity > 0)) continue;
                const t = hl.target.position, p = hl.position;
                const dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z, d = Math.hypot(dx, dy, dz) || 1;
                const I = Math.min(4, hl.intensity * 0.05);
                put(p.x, p.y, p.z, 40, hl.color.r * I, hl.color.g * I, hl.color.b * I, Math.cos(hl.angle), dx / d, dy / d, dz / d);
            }
            const NL = g.nightLights && g.nightLights.lights;
            if (NL) for (const l of NL) {
                if (n >= max || !(l.intensity > 0)) continue;
                const I = Math.min(4, l.intensity * 0.03);
                put(l.position.x, l.position.y, l.position.z, Math.min(30, l.distance || 22), l.color.r * I, l.color.g * I, l.color.b * I, -2, 0, -1, 0);
            }
            const X = this.xl;
            if (X && X.n) for (let i = 0; i < X.n && n < max; i++) {
                const q = X.list, o = i * 13;
                if (q[o + 7] < -1.5) continue;           // (neon: its colour on the walls is enough)
                const I = 0.06 * q[o + 12];
                put(q[o], q[o + 1], q[o + 2], Math.min(34, q[o + 3]), q[o + 4] * I, q[o + 5] * I, q[o + 6] * I, q[o + 7], q[o + 8], q[o + 9], q[o + 10]);
            }
        }
        v.n = n;
    }

    // night: 0 by day, 1 at night (kept for callers; the frame is filled from the game)
    render(scene, camera, night = 0) {
        const r = this.renderer;
        if (this.failed) { if (this.game && this.game.nightLights) this.game.nightLights.update(this.game.rawDt || 0.016, this.game.world.sky.dusk); r.info.reset(); r.setRenderTarget(null); r.render(scene, camera); return; }
        const f = this.fill(this.game ? this.game.rawDt || this.game.frameDt || 0.016 : 0.016);
        if (!this.game) f.night = f.look.night = night;
        // the moon casts the cascades on High and Ultra only (PASSES moonShadows); elsewhere at
        // night nothing is drawn into them (no program changes: render/csm.js)
        this.pipeline.noShadows = !!(this.game && this.game.world.sky.useMoon && !this.fx.moonShadows);
        if (this.game && this.game.nightLights) this.game.nightLights.update(f.dt, this.game.world.sky.dusk);
        // (round 20) the people's renderer leaves out of the camera's pass whom the camera cannot see (render/instcull.js camTest)
        if (!this._huCull && this.culler && this.game) { const pool = this.game.people && this.game.people.pool, hu = pool && pool.humans; if (hu && hu.camApply) { this._huCull = true; hu.camCull = this.culler.camTest(); this.culler.camOnly.push({ apply: (on) => hu.camApply(on) }); if (this.pipeline.motion) this.pipeline.motion.humans = hu; } }
        // (round 19) the extra lights, the mip bias while upscaling, the texture filtering over what streamed in
        if (this.cn && this.game) this.cn.update(f.dt, camera, this.game.world.sky.dusk, this.game.world.sky.hour);
        if (this.xl && this.game) this.xl.update(camera, f.dt, this.game.world.sky.dusk);
        {
            const p = this.pipeline, sc = p.scale;
            LOD_BIAS.value = this.fx.taa > 0 && p.on.taa ? Math.max(-1.2, Math.log2(Math.min(1, sc))) * 0.8 : this.fx.potato && sc < 0.99 ? Math.max(-0.8, Math.log2(sc)) * 0.5 : 0;
            if (this.probe && this.game) this.probe.ground = f.shaft.ground;
            this._anisoT -= f.dt;
            if (this._anisoT <= 0 && this.aniso.level > 0 && this.game) { this._anisoT = 5; this.aniso.apply(this.game.scene); }
        }
        if (this.decals) this.decals.update(camera.position, f.wet, f.dt);       // (round 9: the near decals follow the camera)
        if (this.detailTarget) {
            // (round 9) the near detail's strength and ranges ease to what the level and the floor ask (about a second)
            const k = DETAIL.uniforms.uDetK.value, T = this.detailTarget, e = Math.min(1, f.dt * 2);
            k.x += (T.x - k.x) * e; k.y += (T.y - k.y) * e; k.z += (T.z - k.z) * e; k.w += (T.w - k.w) * e;
            if (Math.abs(k.z - T.z) < 0.002 && Math.abs(k.w - T.w) < 0.05) k.copy(T);
        }
        // Very low: of the activity markers' columns of light (a draw call each) only the
        // nearest few are drawn
        const hid = this.fx.beams > 0 ? this.limitBeams(camera, this.fx.beams) : null;
        if (this.fx.trimCars) this.trimCars(hid || (this._hid || (this._hid = [])));
        this.pipeline.render(scene, camera, f);
        const back = hid || this._hid;
        if (back && back.length) { for (const b of back) b.visible = true; back.length = 0; }
    }

    // Very low: what of a physical car cannot be seen from outside is not drawn: the
    // cockpit's moving pieces (steering wheel, needles, column cover: a draw call each) and
    // the brake calipers behind the wheels; from the driver's seat the player's own stay.
    trimCars(hid) {
        const g = this.game;
        if (!g || !g.vehicles) return;
        const inside = g.rig && g.rig.mode === 1 && g.mode === 'drive' ? g.vehicle : null;
        for (const v of g.vehicles) {
            if (v === inside || !v.group || !v.group.visible) continue;
            if (v.cockpit) for (const k in v.cockpit) { const m = v.cockpit[k]; if (m && m.visible) { m.visible = false; hid.push(m); } }
            if (v.wheelMeshes) for (const w of v.wheelMeshes) { const c = w && w.pivot && w.pivot.userData.cal; if (c && c.visible) { c.visible = false; hid.push(c); } }
        }
    }

    limitBeams(camera, keep) {
        const A = this.game && this.game.activities;
        if (!A || !A.markers) return null;
        const c = camera.position, near = this._near || (this._near = []), hid = this._hid || (this._hid = []);
        near.length = 0;
        for (const m of A.markers) if (m.beam && m.beam.visible) near.push(m);
        if (near.length <= keep) return null;
        near.sort((a, b) => ((a.x - c.x) ** 2 + (a.z - c.z) ** 2) - ((b.x - c.x) ** 2 + (b.z - c.z) ** 2));
        for (let i = keep; i < near.length; i++) { near[i].beam.visible = false; hid.push(near[i].beam); }
        return hid;
    }

    report() { return this.failed ? { passes: [], targets: [], targetBytes: 0, programs: this.renderer.info.programs.length } : this.pipeline.report(); }

    dispose() { this.pipeline.dispose(); if (this.planar) this.planar.release(); if (this.probe) this.probe.release(); }
}
