// The picture after the scene is drawn. This file is the game's side of the renderer in
// web/src/render/: it keeps the entry point the game has always called,
//     game.post = new Post(renderer, quality);  game.post.render(scene, camera, night)
// and behind it runs the frame pipeline (render/pipeline.js: cascaded shadows, the HDR
// scene target, ambient occlusion, bloom, exposure, ACES and the grade, FXAA), tells it
// each frame what the game is doing (the hour, the weather, the speed), and applies the
// quality presets (settings.js: QUALITY[..].fx). Where the browser cannot draw into
// floating-point targets the scene goes straight to the canvas, as it always could.

import { Pipeline, PASS_PRESETS } from '../../render/pipeline.js';
import { Csm } from '../../render/csm.js';
import { PlanarReflection } from '../../render/wetroad.js';
import { InstanceCuller } from '../../render/instcull.js';
import { PBR_UNIFORMS } from '../../render/pbr.glsl.js';
import { NightLights } from '../../render/nightlights.js';

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Post {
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
        this.frame = {
            dt: 0.016, time: 0, night: 0, look: { day: 1, sunset: 0, night: 0, overcast: 0 }, speed: 0, wet: 0, rain: 0, planeY: 0,
            bloom: 0.4, threshold: 4, knee: 2, exposure: 1, vignette: 0.16, aberration: 0, drops: 0, grain: 0, ao: 0.8,
        };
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

    fxOf(q) { return { ...PASS_PRESETS.high, ...(q.fx || {}) }; }

    // Once the world and the game exist: shadows, the wet-road mirror, what the mirror leaves out.
    attach(game) {
        this.game = game;
        const world = game.world, fx = this.fx;
        // the street lamps nearest the camera as real lights (before any shader is compiled:
        // their number is in every program)
        game.nightLights = new NightLights(game);
        if (this.failed) { this.applyWorld(); return; }
        this.csm = new Csm(game.scene, world.sky.sun, this.renderer);
        this.csm.configure(fx);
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
        this.pipeline.culler = this.culler;
        this.csm.culler = this.culler;
        if (city.buildings) city.buildings.userData.shadowFar = true;     // the far cascade draws these only (render/csm.js)
        for (const o of [city.groundMesh, world.rain && world.rain.mesh, world.rain && world.rain.splash, world.water && world.water.mesh, world.water && world.water.lake, world.rain && world.rain.bolt]) this.planar.exclude(o);
        if (world.rain) world.rain.groundAt = (x, z, y) => world.groundAt(x, z, y);
        this.pipeline.onScene = () => this.allocatePlanar();
        this.allocatePlanar();
        this.applyWorld();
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
        const far = g.world.city && g.world.city.far;
        if (far && far.sky) far.sky.visible = !fx.farLite;
        if (g.nightLights) g.nightLights.setQuality(fx);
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
        const n = this.pipeline.warmUp(scene, camera, this.frame);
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
        f.look.day = sstep(5, 20, e);
        f.look.sunset = sstep(-7, 0, e) * (1 - sstep(4, 18, e)) * (1 - w.overcast * 0.7);
        f.look.night = night;
        f.look.overcast = w.overcast;
        f.wet = w.wet; f.rain = w.rain; f.flash = w.flash || 0;
        // speed: felt from about 90 km/h, all of it at 250
        const v = g.vehicle, reduced = s.effects === 'reduced';
        const sp = g.state === 'playing' && g.mode === 'drive' && v ? Math.abs(v.speed || 0) : 0;
        const target = this.fx.motionFx && s.motionFx !== false && !reduced ? sstep(25, 70, sp) : 0;
        f.speed += (target - f.speed) * Math.min(1, dt * 3);
        f.vignette = 0.15 + 0.13 * f.speed;
        f.aberration = 0.0065 * f.speed;
        f.drops = this.fx.drops && s.lensDrops !== false && !reduced && g.state === 'playing' ? sstep(0.55, 0.95, w.rain) * 0.9 : 0;
        f.grain = s.grain ? 0.035 : 0;
        // bloom: lamps and windows glow more at night, the sun's glare by day
        f.threshold = 4.0 - 2.6 * night;
        f.knee = f.threshold * 0.5;
        f.bloom = 0.32 + 0.3 * night + 0.12 * sky.dusk * (1 - night);
        f.ao = 0.8;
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

    dispose() { this.pipeline.dispose(); if (this.planar) this.planar.release(); }
}
