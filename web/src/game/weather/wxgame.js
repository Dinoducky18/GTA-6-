// The weather in play: what the simulated weather (world/weather/) does to the things
// that move. One object, game.wx, made by installWeather(game) and stepped with the
// game's other systems:
//   - spray behind wheels on a wet road, powder on a snowy one
//   - wind: it pushes vehicles sideways (the taller and lighter, the more), buffets
//     aircraft, leans on the player, knocks light street furniture over in a gale
//   - deep snow that drags at cars and people
//   - traffic that slows and thins, people who shelter (wxpeople.js)
//   - headlamps that show as beams in fog, rain and snow; rain on the glass and a wiper in
//     the bonnet view; flags on roofs that fly with the wind
//   - the forecast, the weather radio and the settings rows (forecast.js), the sound
//     (audio/weather.js)
// It also owns the particle pool (particles.js) the disasters share: game.wx.fx.

import * as THREE from 'three';
import { Particles, PARTICLE_CAP } from './particles.js';
import { WxPeople } from './wxpeople.js';
import { Forecast } from './forecast.js';
import { WeatherAudio } from '../../audio/weather.js';
import { KIND_IDS, KIND_LABEL, SEASONS } from '../../world/weather/sim.js';
import { ZONE } from '../../world/pbr/zones.js';
import { installDisasters } from '../disasters/disasters.js';
import { miniOff, MINI } from '../../core/edition.js';
import { DustTrails } from '../../world/weather/dust.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SPRAY = { life: 0.8, size0: 0.25, size1: 1.7, r: 0.78, g: 0.82, b: 0.86, alpha: 0.2, drag: 1.2 };
const POWDER = { life: 1.0, size0: 0.3, size1: 2.0, r: 0.95, g: 0.97, b: 1, alpha: 0.3, drag: 1.5 };

export class WeatherGame {
    constructor(game) {
        this.game = game;
        const scene = game.scene, world = game.world;
        this.weather = world.weather;
        this.fx = new Particles(scene, PARTICLE_CAP.ultra);
        this.time = 0;
        this.gust = 1;                 // the wind just now over its mean
        this.sprayAcc = 0;
        this.propT = 0;
        this.blown = 0;                // street furniture the wind has knocked over (for the tests)
        this.audioState = { wind: 0, hail: 0, snow: 0, dust: 0, roofed: false, tornado: null, quake: 0, flood: 0, fire: null, warning: 0, siren: null, debris: 0 };
        this.people = new WxPeople(game);
        this.dust = MINI ? null : new DustTrails(game);        // (round 20: dust behind vehicles on dirt and grass, world/weather/dust.js)
        this.forecast = new Forecast(game);
        this.buildBeams(scene);
        this.buildGlass(game);
        this.buildFlags(scene, world);
        // the forecast is drawn whenever the pause map is
        const draw = game.drawPauseMap.bind(game);
        game.drawPauseMap = () => { draw(); this.forecast.draw(); };
        // the settings: a Weather section of its own (hook.weather: ui.js then leaves out its plain Weather row)
        const hook = ({ section, row, select }) => { section('Weather'); this.settingsRows(row, select); };
        hook.weather = true;
        game.ui.addSettings(hook);
        this.applySettings();
    }

    // ------------------------------------------------------------ settings
    settingsRows(row, select) {
        row('Weather', select('weather', ['auto', ...KIND_IDS], ['Dynamic (changes by itself)', ...KIND_IDS.map((k) => KIND_LABEL[k])]),
            'Dynamic: the weather develops over the hours on its own and differs from county to county (fronts and showers come and go, storms grow over the hot city in the afternoon, fog lies on the shore in the morning; the HUD, the map and the weather radio have the forecast). Anything else holds that weather everywhere.');
        row('Season', select('season', SEASONS, ['Follows the calendar', 'Spring', 'Summer', 'Autumn', 'Winter']),
            'In New York, Atlanta, Los Angeles and Las Vegas the calendar starts on today\'s real date and moves on six days every game day. New York and Atlanta get autumn colour, bare trees and snow lying in winter, and blossom in spring; Los Angeles and Las Vegas change their light and temperature; Miami stays as it is.');
        row('Disasters', select('disasters', ['off', 'rare', 'often'], ['Off', 'Rare', 'Often']),
            'Tornado, hurricane, earthquake, flood, wildfire, blizzard. Each is announced by a warning. Rare: one every few game days at most.');
        const wrap = document.createElement('div');
        wrap.className = 'wxtriggers';
        const d = this.game.disasters;
        const btn = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = label; b.addEventListener('click', fn); wrap.appendChild(b); };
        for (const k of d ? d.kinds() : []) btn(d.label(k), () => { d.trigger(k); this.game.ui.pauseNote(`${d.label(k)}: started near you`); });
        btn('End all', () => { if (d) d.endAll(); });
        row('Start a disaster (for testing)', wrap, 'It begins where you are, at once, whatever the setting above says.');
        // (round 22) the weather events a city's table switches on (game/disasters/events.js): a row of its own, so the
        // six buttons above stay six. Every kind can be started in any city to see it; "(here)" marks the city's own
        if (d && d.eventKinds) {
            const ew = document.createElement('div');
            ew.className = 'wxevents';
            ew.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.4rem';
            const own = new Set(d.cityEvents());
            const ebtn = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = label; b.addEventListener('click', fn); ew.appendChild(b); };
            for (const k of d.eventKinds()) ebtn(d.label(k) + (own.has(k) ? ' (here)' : ''), () => { const e = d.trigger(k); this.game.ui.pauseNote(e ? `${d.label(k)}: its warning is out` : `${d.label(k)}: could not start now`); });
            ebtn('Forecast one (3 h ahead)', () => { const list = d.cityEvents().length ? d.cityEvents() : d.eventKinds(); const k = list[Math.floor(Math.random() * list.length)]; const q = d.schedule(k, 3); this.game.ui.pauseNote(q ? q.text : 'One is already forecast or under way'); });
            row('City events (to see them)', ew, 'Dust storm and flash flood (Las Vegas), hot dry wind with a hill fire (Los Angeles), winter storm (New York); Atlanta has its tornado watch and Los Angeles its earthquakes among the six above. By themselves they come only in the city whose table has them, in their season, and are forecast a few game hours ahead on the radio line, beside the map and on the phone. Follows the Disasters setting.');
        }
        // the hurricane as a whole event: how often it comes by itself, and buttons to see it
        row('Hurricanes', select('hurricanes', ['off', 'rare', 'season', 'often'], ['Off', 'Rare', 'In the season (summer and autumn)', 'Often']),
            'A hurricane is forecast a game day and more ahead: alerts on the phone, the cone of its track on the map, people boarding up, empty shelves, evacuation traffic, then landfall (flooded streets, power cuts, trees down) and a clean-up. Follows the Disasters setting: off there means none.');
        const hw = document.createElement('div');
        hw.className = 'wxhurricane';           // (its own name: the weather test counts the disaster buttons; the same look as .wxtriggers)
        hw.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.4rem';
        const hbtn = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = label; b.addEventListener('click', fn); hw.appendChild(b); };
        const startH = (buildup) => { if (!d) return; d.finish(d.find('hurricane')); const h = d.trigger('hurricane', { buildup, cat: 3 }); this.game.ui.pauseNote(h ? `Hurricane ${h.name}: ${buildup ? `landfall in ${buildup} game hours` : 'landfall in 30 seconds'}` : 'Could not start a hurricane'); };
        hbtn('Full storm (30 h of build-up)', () => startH(30));
        hbtn('Short build-up (6 h)', () => startH(6));
        hbtn('Landfall now', () => startH(0));
        hbtn('Skip 6 hours', () => { const h = d && d.find('hurricane'); const n = h && h.skip ? h.skip(6) : 0; this.game.ui.pauseNote(n ? `Skipped ${n.toFixed(1)} hours: ${h.line()}` : 'No hurricane build-up to skip'); });
        row('Hurricane (to see it)', hw, 'Starts a category 3 hurricane where you are. Skip moves the clock on through the build-up.');
    }
    // Called when a setting changes, and once at the start.
    applySettings() {
        const g = this.game, s = g.settings, w = this.weather;
        const k = s.effects === 'reduced' ? 0.5 : 1;
        const name = g.quality.name;
        this.fx.setCap(Math.round((PARTICLE_CAP[name] || PARTICLE_CAP.high) * k));
        w.setQuality(name, k);
        w.season = s.season || 'auto';
        this.effectsK = k;
        if (g.disasters) g.disasters.applySettings();
    }

    // ------------------------------------------------------------ headlamp beams
    buildBeams(scene) {
        const geo = new THREE.ConeGeometry(2.4, 24, 14, 1, true);
        geo.translate(0, -12, 0);            // the tip at the origin
        geo.rotateX(-Math.PI / 2);           // opening towards +z
        this.beamMat = new THREE.ShaderMaterial({
            uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
            vertexShader: 'varying float vL; varying vec3 vN; varying vec3 vV; void main() { vL = position.z / 24.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
            fragmentShader: 'uniform float uK; varying float vL; varying vec3 vN; varying vec3 vV; void main() { float e = abs(dot(normalize(vN), normalize(vV))); float a = uK * pow(1.0 - vL, 1.6) * smoothstep(0.0, 0.08, vL) * (0.25 + 0.75 * e); gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * a, 1.0); }',
        });
        this.beams = [0, 1].map(() => { const m = new THREE.Mesh(geo, this.beamMat); m.visible = false; m.frustumCulled = false; m.renderOrder = 7; scene.add(m); return m; });
    }
    updateBeams(game, w) {
        const murk = Math.max(w.fog, w.rain * 0.45, w.snow * 0.6, w.dust * 0.8, w.smoke * 0.7);
        const on = murk > 0.12 && game.headLights && game.headLights[0].intensity > 0;
        this.beamMat.uniforms.uK.value = Math.min(0.5, murk * 0.5) * (0.35 + 0.65 * game.world.sky.dusk);
        for (let i = 0; i < 2; i++) {
            const b = this.beams[i];
            b.visible = on;
            if (!on) continue;
            const l = game.headLights[i];
            b.position.copy(l.position);
            b.lookAt(l.target.position);
        }
        this.beamsOn = on;
    }

    // ------------------------------------------------------------ rain on the glass, and the wiper (bonnet view)
    buildGlass(game) {
        this.glassMat = new THREE.ShaderMaterial({
            uniforms: { uRain: { value: 0 }, uSnow: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1.78 }, uWipe: { value: 1.3 }, uLight: { value: 1 } },
            transparent: true, depthTest: false, depthWrite: false, fog: false,
            vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: /* glsl */`
                uniform float uRain; uniform float uSnow; uniform float uTime; uniform float uAspect; uniform float uWipe; uniform float uLight;
                varying vec2 vP;
                float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
                void main() {
                    vec2 p = vec2(vP.x * uAspect, vP.y);
                    // the wiper: one blade pivoting below the middle of the screen
                    vec2 pv = p - vec2(0.0, -1.55);
                    float rad = length(pv), ang = atan(pv.x, pv.y);
                    const float A = 1.0;
                    float w = 6.2831853 / uWipe;
                    float th = A * cos(uTime * w);
                    float swept = step(0.75, rad) * step(rad, 2.75) * step(abs(ang), A);
                    // seconds since the blade last passed this point
                    float tau = acos(clamp(ang / A, -1.0, 1.0)) / w;
                    float since = min(mod(uTime - tau, uWipe), mod(uTime + tau, uWipe));
                    float fresh = mix(1.0, smoothstep(0.0, 1.1, since * (0.6 + 2.2 * uRain)), swept);
                    // drops: one to a cell, some cells empty; each wobbles and runs a little
                    float amount = max(uRain, uSnow * 0.8);
                    vec2 g = p * 9.0;
                    vec2 cell = floor(g);
                    float hsh = h1(cell);
                    vec2 c = cell + 0.5 + (vec2(h1(cell + 3.1), h1(cell + 7.7)) - 0.5) * 0.7;
                    float life = fract(hsh * 13.0 + uTime * (0.08 + 0.1 * hsh));
                    c.y -= life * 0.35 * uRain;
                    float r = (0.1 + 0.2 * h1(cell + 1.7)) * (0.6 + 0.4 * sin(life * 3.14159));
                    float d = length(g - c);
                    float drop = smoothstep(r, r * 0.55, d) * step(hsh, 0.15 + 0.75 * amount) * fresh;
                    float rim = smoothstep(r * 0.5, r, d) * drop;
                    vec3 col = mix(vec3(0.82, 0.88, 0.95), vec3(0.25, 0.3, 0.36), rim) * (0.3 + 0.7 * uLight);
                    col = mix(col, vec3(0.95), step(0.001, uSnow) * (1.0 - uRain));
                    float a = drop * (0.34 + 0.3 * rim);
                    // the blade itself
                    float blade = step(0.75, rad) * step(rad, 2.75) * smoothstep(0.02, 0.008, abs(ang - th) * rad);
                    col = mix(col, vec3(0.02), blade);
                    a = max(a, blade * 0.9);
                    if (a < 0.01) discard;
                    gl_FragColor = vec4(col, a);
                }`,
        });
        this.glass = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.glassMat);
        this.glass.frustumCulled = false; this.glass.renderOrder = 30; this.glass.visible = false;
        game.scene.add(this.glass);
    }
    updateGlass(game, w, dt) {
        const v = game.vehicle;
        const wetFall = Math.max(w.rain, w.hail * 0.6), on = !!v && game.mode === 'drive' && v.type === 'car' && game.rig.mode === 1 && !game.debugCam && (wetFall > 0.06 || w.snow > 0.1);
        this.glass.visible = on;
        this.wipers = on;
        if (!on) return;
        const u = this.glassMat.uniforms;
        u.uRain.value = wetFall; u.uSnow.value = w.snow; u.uTime.value += dt;
        u.uAspect.value = game.camera.aspect;
        u.uWipe.value = wetFall > 0.6 ? 0.9 : wetFall > 0.25 ? 1.4 : 2.6;       // the wiper speeds up with the rain
        u.uLight.value = 1 - game.world.sky.night * 0.8;
    }

    // ------------------------------------------------------------ flags
    // Flags on the roofs of some of the larger buildings of a town centre (found by the
    // zone class of the place, not by name): a pole and a cloth that streams with the wind.
    // The land comes into full detail chunk by chunk (world/stream.js): the flags of a
    // chunk are put up when it comes and taken down when it goes, 48 at most at a time;
    // the meshes are made now, empty, so that their shaders are compiled while loading.
    buildFlags(scene, world) {
        const zones = this.weather.zones, CAP = 48;
        this.flagSpots = []; this.flagCount = 0;
        const spotsOf = (boxes) => {
            const out = [];
            for (const b of boxes || []) {
                if (b.h < 18 || b.h > 120 || b.seed > 0.16 || zones.classAt(b.x, b.z) !== ZONE.CENTRE) continue;
                // (a corner of the roof, turned with the building: on a turned building the corner of its unturned box
                // can be off the roof, and the flag stood in the air beside it)
                const ox = -b.w * 0.5 + 1.2, oz = -b.d * 0.5 + 1.2, c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0);
                out.push({ x: b.x + ox * c + oz * s, y: b.y0 + b.h, z: b.z - ox * s + oz * c, tint: b.seed });
            }
            return out;
        };
        const byChunk = new Map();
        const refill = () => {
            const spots = this.flagSpots = [];
            for (const list of byChunk.values()) for (const sp of list) { if (spots.length >= CAP) break; spots.push(sp); }
            this.flagCount = spots.length;
            const cols = this.flagCol.array;
            spots.forEach((sp, i) => {
                _m.compose(_v.set(sp.x, sp.y, sp.z), _q.identity(), _s);
                this.flagPoles.setMatrixAt(i, _m); this.flags.setMatrixAt(i, _m);
                cols[i * 3] = sp.tint > 0.08 ? 1 : 0;
            });
            this.flagPoles.count = this.flags.count = spots.length;
            this.flagPoles.visible = this.flags.visible = spots.length > 0;
            this.flagPoles.instanceMatrix.needsUpdate = true; this.flags.instanceMatrix.needsUpdate = true; this.flagCol.needsUpdate = true;
        };
        const city = world.city;
        this.flagRefill = () => {
            byChunk.clear();
            if (city && city.live) for (const [k, ch] of city.live) { const l = spotsOf(ch.boxes); if (l.length) byChunk.set(k, l); }
            else { const l = spotsOf(world.content.boxes); if (l.length) byChunk.set('all', l); }
            refill();
        };
        if (city && city.listeners) city.listeners.push({
            add: (ch) => { const l = spotsOf(ch.boxes); if (l.length) { byChunk.set(ch.key, l); refill(); } },
            remove: (ch) => { if (byChunk.delete(ch.key)) refill(); },
        });
        const spots = new Array(CAP);
        const pole = new THREE.CylinderGeometry(0.07, 0.09, 7, 6); pole.translate(0, 3.5, 0);
        this.flagPoles = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: 0xcfd2d6, roughness: 0.4, metalness: 0.7 }), CAP);
        const cloth = new THREE.PlaneGeometry(2.6, 1.5, 10, 4); cloth.translate(1.3, 6.1, 0);
        this.flagU = { uWind: { value: new THREE.Vector3(1, 0, 0) }, uTime: { value: 0 }, uLight: { value: new THREE.Vector3(1, 1, 1) } };
        const mat = new THREE.ShaderMaterial({
            uniforms: this.flagU, side: THREE.DoubleSide, fog: false,
            vertexShader: /* glsl */`
                uniform vec3 uWind; uniform float uTime; attribute vec3 aCol; varying vec3 vCol; varying vec2 vUv; varying float vShade;
                void main() {
                    vec3 base = vec3(instanceMatrix[3].x, instanceMatrix[3].y, instanceMatrix[3].z);
                    float along = position.x, k = along / 2.6, sp = uWind.z;
                    float lift = clamp(sp / 9.0, 0.0, 1.0);            // a flag hangs in still air and stands out in a breeze
                    float ph = uTime * (2.0 + sp * 0.7) - along * 2.6 + base.x * 0.3;
                    float wave = sin(ph) * 0.22 * k * (0.3 + lift) + sin(ph * 2.3 + 1.0) * 0.07 * k;
                    vec3 p = vec3(0.0, position.y - (1.0 - lift) * k * k * 1.6, 0.0);
                    vec2 dir = uWind.xy, side = vec2(-dir.y, dir.x);
                    float reach = along * (0.25 + 0.75 * lift);
                    p.xz = dir * reach + side * wave;
                    p.y += sin(ph * 0.7) * 0.05 * k;
                    vCol = aCol; vUv = uv; vShade = 0.75 + 0.25 * cos(ph);
                    gl_Position = projectionMatrix * viewMatrix * vec4(base + p, 1.0);
                }`,
            fragmentShader: /* glsl */`
                uniform vec3 uLight; varying vec3 vCol; varying vec2 vUv; varying float vShade;
                void main() {
                    // three bands: the owner's navy, sky blue and yellow, or one colour with a band
                    vec3 c = vCol.x < 0.5 ? (vUv.y > 0.66 ? vec3(0.02, 0.1, 0.33) : vUv.y > 0.33 ? vec3(0.0, 0.67, 0.92) : vec3(1.0, 0.78, 0.22)) : mix(vec3(0.75, 0.08, 0.1), vec3(0.95), step(0.4, vUv.y) * step(vUv.y, 0.6));
                    gl_FragColor = vec4(c * uLight * vShade, 1.0);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
        });
        this.flags = new THREE.InstancedMesh(cloth, mat, CAP);
        this.flagCol = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
        cloth.setAttribute('aCol', this.flagCol);
        this.flags.frustumCulled = false; this.flagPoles.frustumCulled = false;
        void spots;
        scene.add(this.flagPoles); scene.add(this.flags);
        this.flagRefill();
    }

    // ------------------------------------------------------------ every frame
    update(dt, game) {
        const w = this.weather, world = game.world;
        this.time += dt;
        const t = this.time;
        // gusts: the wind is never steady
        this.gust = 1 + 0.3 * Math.sin(t * 0.63) * Math.sin(t * 0.171 + 1) + 0.16 * Math.sin(t * 2.1 + 2);
        const wind = w.windSpeed * this.gust, wx = w.windX * wind, wz = w.windZ * wind;
        this.windNow = wind;
        const P = game.playerPos();
        const wetK = Math.max(w.wet, w.puddle) * (w.snowDepth > 2 ? 0 : 1), snowK = sstep(1.5, 8, w.snowDepth);
        const deep = sstep(5, 30, w.snowDepth);
        const push = sstep(7, 15, wind);

        // ---- vehicles: wind, snow, spray
        this.sprayAcc += dt;
        const emit = this.sprayAcc > 0.033;
        const edt = this.sprayAcc;
        if (emit) this.sprayAcc = 0;
        for (const v of game.vehicles) {
            if (v.awake === false || !v.vel) continue;
            const S = v.spec || {}, m = v.mass || S.mass || 1400;
            if (push > 0) {
                if (v.type === 'plane') {
                    // the air a light aircraft flies in is moving, and it is rough
                    const light = clamp(1500 / m, 0.15, 1.5), up = (v.pos ? v.pos.y : 0) - world.groundAt(v.pos.x, v.pos.z) > 2 ? 1 : 0.35;
                    v.vel.x += wx * 0.22 * light * up * push * dt; v.vel.z += wz * 0.22 * light * up * push * dt;
                    if (v.angVel) { v.angVel.x += Math.sin(t * 3.1) * 0.02 * wind * light * up * dt; v.angVel.z += Math.sin(t * 2.3 + 1) * 0.03 * wind * light * up * dt; }
                    v.vel.y += Math.sin(t * 1.7) * 0.05 * wind * light * up * dt;
                } else if (v.quat) {
                    // side on to the wind: the force on the flank, more for a tall light vehicle
                    const rt = _v.set(1, 0, 0).applyQuaternion(v.quat);
                    // (the air's speed past the car, not over the ground: a car cannot be blown faster than the wind)
                    const wl = (wx - v.vel.x) * rt.x + (wz - v.vel.z) * rt.z;
                    const H = S.H || 1.3, L = S.L || 2;
                    const a = Math.max(-12, Math.min(12, 0.5 * (L * H) * wl * Math.abs(wl) / m * Math.pow(H / 1.45, 1.5) * push * (v.type === 'bike' ? 1.6 : 1)));
                    // (a car standing on its wheels is held by its tyres until the push is a large part
                    // of its weight: only a hurricane moves a parked van)
                    if (!(v.speed < 2 && v.groundedCount > 0 && Math.abs(a) < 4)) { v.vel.x += rt.x * a * dt; v.vel.z += rt.z * a * dt; }
                    if (wind > 30 && H > 2 && v.angVel && Math.abs(wl) > 22) {
                        // a hurricane can roll a van
                        const fw = _v2.set(0, 0, 1).applyQuaternion(v.quat);
                        v.angVel.addScaledVector(fw, -Math.sign(wl) * (Math.abs(wl) - 22) * 0.012 * dt * (H / 2));
                    }
                }
            }
            if ((v.type === 'car' || v.type === 'bike') && v.groundedCount > 0) {
                if (deep > 0) { const k = Math.max(0, 1 - deep * 1.1 * dt); v.vel.x *= k; v.vel.z *= k; }
                const sp = v.speed;
                if (emit && sp > 5 && (wetK > 0.2 || snowK > 0.2) && v.type === 'car' && v.wheels && v.pos.distanceToSquared(P) < 90 * 90) {
                    const o = snowK > 0.2 ? POWDER : SPRAY, k = snowK > 0.2 ? snowK : wetK;
                    const n = Math.min(3, Math.round(sp * k * edt * 2.2 + Math.random()));
                    for (const wh of v.wheels) {
                        if (wh.front || !wh.grounded) continue;
                        for (let i = 0; i < n; i++) {
                            _v.set(wh.x + (Math.random() - 0.5) * 0.2, -(v.cg || 0.5) + 0.15, wh.z - 0.3).applyQuaternion(v.quat).add(v.pos);
                            this.fx.spawn(_v.x, _v.y, _v.z, v.vel.x * 0.35 + (Math.random() - 0.5) * 1.5, 0.8 + Math.random() * 1.6 + sp * 0.03, v.vel.z * 0.35 + (Math.random() - 0.5) * 1.5, o);
                        }
                    }
                }
            }
        }
        // (the cheap traffic throws spray too)
        if (emit && game.traffic && (wetK > 0.2 || snowK > 0.2)) {
            const o = snowK > 0.2 ? POWDER : SPRAY, k = snowK > 0.2 ? snowK : wetK, cam = game.camera.position;
            for (const a of game.traffic.agents) {
                if (a.v < 6) continue;
                const dx = a.x - cam.x, dz = a.z - cam.z;
                if (dx * dx + dz * dz > 70 * 70 || Math.random() > a.v * k * edt * 2.5) continue;
                const s = Math.sin(a.yaw), c = Math.cos(a.yaw), side = Math.random() < 0.5 ? 0.75 : -0.75;
                this.fx.spawn(a.x - s * a.len * 0.42 + c * side, a.y + 0.2, a.z - c * a.len * 0.42 - s * side, s * a.v * 0.35, 1 + Math.random() * 1.5, c * a.v * 0.35, o);
            }
        }
        // ---- the player on foot: leaned on by the wind, slowed by deep snow
        if (game.mode === 'foot') {
            const pl = game.player;
            if (push > 0 && pl.onGround && !pl.swimming) { const k = 0.06 * push * sstep(9, 30, wind); pl.pos.x += wx * k * dt; pl.pos.z += wz * k * dt; }
            if (deep > 0 && pl.onGround) { pl.pos.x -= pl.vel.x * dt * 0.5 * deep; pl.pos.z -= pl.vel.z * dt * 0.5 * deep; }
        }
        // ---- a gale knocks light street furniture over (the game stands it up again later)
        this.propT -= dt;
        if (wind > 19 && this.propT <= 0) {
            this.propT = 0.5;
            const heavy = 14 + (wind - 19) * 4;       // what it can move, in kilograms
            const list = world.colliders.query(P.x, P.z, 55);
            let done = 0;
            for (let i = 0; i < list.length && done < 2; i++) {
                const c = list[i];
                if (!c.breakable || !c.prop || c.prop.broken || !c.phys || c.phys.mass > heavy || c.alive === false) continue;
                if (Math.random() > 0.03 + (wind - 19) * 0.012) continue;
                game.onProp(c, wind * 0.4, { vel: _v.set(wx * 0.45, 0, wz * 0.45) });
                this.blown++; done++;
                if (game.disasters) for (const d of game.disasters.active) if (d.kind === 'hurricane' || d.kind === 'blizzard') d.harm.props++;
            }
        }
        // ---- traffic: slower and less of it
        if (game.traffic) {
            const bad = Math.max(w.rain * 0.5, w.snow * 0.8, snowK * 0.8, w.ice, w.fog * 0.7, w.hail, w.dust * 0.8, sstep(15, 35, wind), w.whiteout);
            game.traffic.weatherSlow = 1 - 0.55 * Math.min(1, bad);
            game.traffic.weatherK = 1 - 0.5 * Math.min(1, Math.max(w.hail, w.snow, sstep(18, 35, wind), w.whiteout, w.dust * 0.6, w.thunder * 0.5));
        }
        // lights on in murk
        w.lightsNeeded = w.fog > 0.4 || w.rain > 0.3 || w.snow > 0.3 || w.dust > 0.3 || w.smoke > 0.4;
        this.people.update(dt, game, w);
        this.updateBeams(game, w);
        this.updateGlass(game, w, dt);
        if (this.flags) {
            this.flagU.uWind.value.set(w.windX, w.windZ, wind);
            this.flagU.uTime.value = t;
            const sky = world.sky, lum = 0.12 + Math.min(1.3, sky.sun.intensity * 0.3 + sky.hemi.intensity * 0.55);
            this.flagU.uLight.value.set(lum, lum, lum);
        }
        this.forecast.update(dt, game);
        if (game.disasters) game.disasters.update(dt, game);
        if (this.dust) this.dust.update(dt, this.fx, (this.fx.cap / PARTICLE_CAP.high) * (this.effectsK || 1));
        this.fx.update(dt, wx, wz, 0.18 + 0.82 * (1 - world.sky.night) * (1 - 0.5 * w.overcast), (x, z) => world.groundAt(x, z));
        // ---- sound
        if (game.audio && game.audio.ok) {
            if (!this.audio) { try { this.audio = new WeatherAudio(game.audio); } catch (e) { this.audio = { update() {}, failed: String(e) }; } }
            const s = this.audioState, v = game.vehicle;
            s.wind = wind; s.hail = w.hail; s.snow = w.snow; s.dust = w.dust;
            s.roofed = !!v && game.mode === 'drive' && (v.type === 'car' || v.type === 'plane' || v.type === 'heli');
            s.debris = Math.max(sstep(20, 40, wind), s.debrisExtra || 0);
            this.audio.update(dt, s);
        }
    }

    blips(out) { if (this.game.disasters) this.game.disasters.blips(out); }

    // Where something is in the stereo picture: -1 left .. 1 right of the camera.
    panOf(x, z) {
        const cam = this.game.camera, m = cam.matrixWorld.elements;
        const dx = x - cam.position.x, dz = z - cam.position.z, d = Math.hypot(dx, dz) || 1;
        return clamp((dx * m[0] + dz * m[2]) / d, -1, 1);
    }
}

export function installWeather(game) {
    if (!miniOff('disasters')) installDisasters(game);          // game.disasters (not in the Mini edition: no hurricanes, floods or quakes); (their settings rows are asked for below)
    const wx = new WeatherGame(game);
    game.wx = wx;
    // (round 22) the season of the city being played, for whoever wants it (people's clothes, the phone): world/season.js
    game.season = game.world.weather.seasonState;
    game.systems.push(wx);
    return wx;
}
