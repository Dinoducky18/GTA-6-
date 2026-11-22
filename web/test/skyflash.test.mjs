// Is the sky flashing? The same question as web/test/skyflash.mjs, asked in node without a
// browser: the real map plan, the real weather (simulation and what is drawn from it), the
// real sky and the frame's numbers (post.js fill: the exposure lift, the look), stepped at a
// fixed 1/24 s for minutes of play at several hours, weathers and quality levels, every
// frame's sky colours, fog, sun and ambient light, reflection-probe strength and exposure
// recorded, and any frame-to-frame jump reported (web/test/lib/skyjumps.mjs says what a
// jump is). Fast (no drawing), so it runs long stretches; what only the graphics card
// knows (the adapted exposure, the picture itself) is web/test/skyflash.mjs --draw.
//
//   node --import ./web/test/lib/three-node.mjs web/test/skyflash.test.mjs
//   ... skyflash.test.mjs low --secs=600 --scenes=dynamic     one level, ten minutes of Dynamic weather
//   NH_SRC=some/other/src ...                                  the same test against other sources (before / after)
//
// Levels: verylow (simple sky, frozen probe, no exposure pass), low (frozen probe, exposure
// pass), high (the probe refreshed in play). Scenes: dawn, day, dusk, night, change (a
// shower comes and goes), storm (a held thunderstorm), dynamic (the weather left to itself
// for the run, from 06:00), settings (the level steps down in play: draw distance, probe,
// exposure pass). Exit code 0 when nothing jumps.

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { analyse } from './lib/skyjumps.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(process.env.NH_SRC || path.join(here, '..', 'src'));
const args = process.argv.slice(2);
const arg = (name, d = '') => { const a = args.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : d; };
const levels = args.filter((a) => ['verylow', 'low', 'high'].includes(a));
const LEVELS = levels.length ? levels : ['verylow', 'low', 'high'];
const SECS = +arg('secs', '60');
const FPS = 24;
const SCENES = arg('scenes') ? arg('scenes').split(',') : ['dawn', 'day', 'dusk', 'night', 'change', 'storm', 'dynamic', 'settings'];
const JSON_OUT = arg('json');
const log = (...a) => console.log('[skyflash]', ...a);
const imp = (p) => import(pathToFileURL(path.join(SRC, p)).href);

const THREE = await import('three');
const { Plan } = await imp('world/plan.js');
const { populate } = await imp('world/lots.js');
const { DynamicWeather } = await imp('world/weather/weather.js');
const { Sky } = await imp('world/sky.js');
const { Post } = await imp('world/pbr/post.js');

const SCENE = {
    dawn: { hour: 5.6, weather: 'clear' },
    day: { hour: 12, weather: 'partly' },
    dusk: { hour: 18.6, weather: 'auto' },
    night: { hour: 23, weather: 'clear' },
    change: { hour: 15, weather: 'auto', script: 'change' },
    storm: { hour: 14, weather: 'storm' },
    dynamic: { hour: 6, weather: 'auto' },
    settings: { hour: 19.2, weather: 'auto', script: 'settings' },
};
const LEVEL = {
    verylow: { drawDistance: 450, envFrozen: true, simpleSky: true, exposure: false },
    low: { drawDistance: 700, envFrozen: true, simpleSky: false, exposure: true },
    high: { drawDistance: 1150, envFrozen: false, simpleSky: false, exposure: true },
};

const t0 = performance.now();
const plan = new Plan(1); plan.build();
const content = populate(plan, 1, { treeDensity: 0.55 });
log(`map built in ${((performance.now() - t0) / 1000).toFixed(1)} s, from ${path.relative(process.cwd(), SRC) || '.'}`);

// A renderer that draws nothing: the sky table is filled in JavaScript, the probe's passes are counted.
const renderer = { extensions: { has: () => false }, render() { this.draws = (this.draws || 0) + 1; }, getRenderTarget: () => null, setRenderTarget() {}, autoClear: true };
const problems = [];
const all = {};

function runScene(level, name) {
    const L = LEVEL[level], sc = SCENE[name];
    const scene = new THREE.Scene();
    const quality = { name: level === 'verylow' ? 'low' : level, level, drawDistance: L.drawDistance, shadows: false, shadowSize: 1024, shadowRange: 70, fx: { envSize: level === 'high' ? 64 : 64 } };
    const cam = new THREE.Vector3(0, 6, 600);
    const world = { plan, content, scene, quality, seed: 1, time: 0, lakeLevel: 0 };
    world.rain = { uniforms: { uWind: { value: new THREE.Vector2() } }, bolt: { geometry: { dispose() {} }, visible: false }, boltT: 0 };
    world.water = { uniforms: { uAmp: { value: 1 }, uWaterY: { value: 0 } } };
    world.groundAt = () => 0;
    const weather = new DynamicWeather(world);
    world.weather = weather;
    const sky = new Sky(scene, quality);
    world.sky = sky;
    sky.envFrozen = L.envFrozen;
    sky.uniforms.uSimple.value = L.simpleSky ? 1 : 0; sky.simpleTarget = L.simpleSky ? 1 : 0;
    // the frame's numbers as post.js fills them (the exposure lift at night, the look)
    const game = { world, settings: { effects: 'full', motionFx: false, lensDrops: false }, state: 'playing', mode: 'foot', vehicle: null, camera: { position: cam }, player: { pos: cam } };
    const post = Object.create(Post.prototype);
    post.frame = { dt: 1 / FPS, time: 0, night: 0, look: { day: 1, sunset: 0, night: 0, overcast: 0 }, speed: 0, wet: 0, rain: 0, planeY: 0, bloom: 0.4, threshold: 4, knee: 2, exposure: 1, vignette: 0.16, aberration: 0, drops: 0, grain: 0, ao: 0.8 };
    post.game = game; post.fx = { motionFx: false, drops: false }; post.pipeline = { on: { exposure: L.exposure } };
    let hour = sc.hour;
    weather.setting = sc.weather; weather.season = 'summer';
    weather.set(sc.weather === 'auto' ? 'clear' : sc.weather, true);
    if (sc.weather === 'auto') weather.set('auto', false);
    const dt = 1 / FPS, frames = Math.round(SECS * FPS), rows = [];
    const lum = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    const ld = new THREE.Vector3(0, 1, 0);
    const step = (record) => {
        world.time += dt;
        hour = (hour + dt * 24 / (12 * 60)) % 24;           // the default day of 12 minutes
        weather.update(dt, cam, hour);
        sky.setHour(hour);
        sky.update(dt, world.time, weather, cam, quality);
        weather.after(dt, world.time, cam, world);
        sky.updateEnvironment(renderer, scene, dt, false, weather.id);
        const f = post.fill(dt);
        const u = sky.uniforms, Ld = sky.lightDir || sky.sunDir;
        // (how far the light's direction turned this frame, weighed by how bright it is)
        const dirStep = Math.acos(Math.max(-1, Math.min(1, Ld.dot(ld)))) * 57.3 * Math.min(1, sky.sun.intensity * 4);
        ld.copy(Ld);
        if (!record) return;
        rows.push({
            t: world.time, hour, flash: u.uFlash.value, kind: weather.mode,
            zen: lum(u.uZenith.value), hor: lum(u.uHorizon.value), sunC: lum(u.uSunColor.value), cLit: lum(u.uCloudLit.value), cDark: lum(u.uCloudDark.value),
            oc: u.uOvercast.value, cloud: u.uCloud.value, night: u.uNight.value,
            fogR: sky.fog.color.r, fogG: sky.fog.color.g, fogB: sky.fog.color.b, fogD: sky.fog.density * 1000,
            sunI: sky.sun.intensity, sunR: sky.sun.color.r, sunG: sky.sun.color.g, sunB: sky.sun.color.b, dirStep,
            hemiI: sky.hemi.intensity, hemiL: lum(sky.hemi.color), hemiG: lum(sky.hemi.groundColor),
            env: scene.environmentIntensity ?? 1, exp: f.exposure, simple: u.uSimple.value,
        });
    };
    // (as the game does at its start: the probe drawn whole, a few frames to settle)
    sky.update(0.016, 0, weather, cam, quality); sky.updateEnvironment(renderer, scene, 0, true);
    for (let i = 0; i < 6; i++) step(false);
    for (let i = 0; i < frames; i++) {
        if (sc.script === 'change') {
            if (i === Math.round(frames * 0.15)) weather.sim.hold('rain', false, 1);
            if (i === Math.round(frames * 0.6)) weather.sim.hold(null, false);
        } else if (sc.script === 'settings' && i === Math.round(frames * 0.5)) {
            // the tuner steps a level down: a shorter draw distance, the probe frozen, the exposure pass off
            quality.drawDistance = Math.round(quality.drawDistance * 0.65);
            sky.envFrozen = true;
            post.pipeline.on.exposure = false;
            sky.simpleTarget = 1;
        }
        step(true);
    }
    return rows;
}

for (const level of LEVELS) {
    all[level] = {};
    for (const name of SCENES) {
        if (!SCENE[name]) continue;
        const t = performance.now();
        const rows = runScene(level, name);
        all[level][name] = rows;
        const a = analyse(rows);
        const kinds = []; for (const r of rows) if (kinds[kinds.length - 1] !== r.kind) kinds.push(r.kind);
        log(`${level} ${name}: ${rows.length} frames in ${((performance.now() - t) / 1000).toFixed(1)} s, ${rows[0].hour.toFixed(2)} h to ${rows[rows.length - 1].hour.toFixed(2)} h, weather ${kinds.slice(0, 8).join(' > ')}${kinds.length > 8 ? ' ...' : ''}; lightning ${a.strikes} (${a.perMinute.toFixed(1)} a minute, ${a.close} within 2 s of the last); largest one-frame change: ${a.worst.map((x) => `${x.k} ${x.d.toFixed(3)}`).join(', ')}`);
        const steps = a.jumps.filter((j) => j.k !== 'flash');
        for (const j of steps.slice(0, 8)) log(`   JUMP frame ${j.i} (${j.hour.toFixed(2)} h): ${j.k} ${j.a.toFixed(4)} -> ${j.b.toFixed(4)} (${j.why})`);
        if (steps.length > 8) log(`   ... ${steps.length - 8} more`);
        for (const j of a.jumps) problems.push(`${level} ${name}: frame ${j.i}: ${j.k} ${j.a.toFixed(4)} -> ${j.b.toFixed(4)} (${j.why})`);
    }
}
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(all));
if (problems.length) { for (const p of problems.slice(0, 40)) console.error('[skyflash] FAIL:', p); if (problems.length > 40) console.error(`[skyflash] ... ${problems.length - 40} more`); }
log(problems.length ? `${problems.length} problem(s)` : 'no jumps: the sky, the fog, the light and the exposure change smoothly');
process.exit(problems.length ? 1 : 0);
