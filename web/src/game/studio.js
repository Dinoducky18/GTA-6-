// The studio: a bare stage (ground, sky dome, sun) for looking at vehicles and people
// without building the island. Open the game with #studio at the end of the address:
// file:///.../SBS-SandboxSimulator.html#studio. The automated test takes its line-up pictures
// here; window.__NH_STUDIO is its handle.

import { setPartOpen } from '../vehicles/carparts.js';
import * as THREE from 'three';
import { Car } from '../vehicles/car.js';
import { SPECS, modelName } from '../vehicles/carmodels.js';
import { FigurePool, P } from './figure.js';
import { bodyShapes, seatPlane, NSHAPE } from './hair.js';
import { Bike, BIKE_NAMES } from '../vehicles/bike.js';
import { Animator, ANIM_EVENTS, CLIPS, UPPER_CLIPS, CLIP_INFO, ONE_SHOT, noteInterest } from './poses.js';
import './mocappack.js';      // (round 31: window.__NH_MPACK_INSTALL, for the tests: the Content pack's motion capture on the stage)
import { ROSTER, pickLook } from './humanroster.js';
import { Ragdoll, RagdollPool } from './ragdoll.js';
import { RagBrain } from './ragbehave.js';
import * as ragMod from './ragdolls.js';
import { RIM_DESIGNS } from '../vehicles/wheels.js';
import { CarInstancer, liveryOf } from '../vehicles/carinst.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { NEAR } from '../ai/traffic.js';
import { PARKED_NEAR } from '../ai/parked.js';
import { VARIANTS } from '../vehicles/carprofiles.js';
import { vehLod, vehStats } from '../vehicles/vehglb.js';
import { carMaterial, setFinish } from '../vehicles/carmaterial.js';
import { buildBody, wholeBody } from '../vehicles/carbody.js';
import { vehicleCage } from '../vehicles/cage.js';
import { LIP_N, lipTrack, lipPose } from './lipsync.js';
import { faceVarWeights } from './humans.js';

export function runStudio(renderer, canvas) {
    document.querySelectorAll('.screen, #hud, #loading').forEach((e) => e.classList.add('hidden'));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 12), new THREE.ShaderMaterial({
        side: THREE.BackSide, uniforms: { uNight: { value: 0 } },
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vD; uniform float uNight;
            void main(){ float h = vD.y;
                vec3 c = mix(vec3(0.82, 0.86, 0.9), vec3(0.25, 0.47, 0.82), smoothstep(0.0, 0.7, h));
                c = mix(c, vec3(0.3, 0.3, 0.3), smoothstep(0.0, -0.08, h));
                c += vec3(1.0, 0.95, 0.85) * pow(max(0.0, dot(vD, normalize(vec3(0.5, 0.7, 0.4)))), 180.0) * 6.0;
                // soft boxes, as in a photo studio, so paint has something to reflect
                c += vec3(1.3) * smoothstep(0.86, 0.97, vD.y);
                c += vec3(0.7) * smoothstep(0.2, 0.3, vD.y) * smoothstep(0.56, 0.44, vD.y) * smoothstep(0.7, 0.86, abs(vD.x));
                c += vec3(0.25) * smoothstep(0.1, 0.0, abs(vD.y - 0.03));
                gl_FragColor = vec4(c * mix(1.0, 0.04, uNight), 1.0); }`,
    }));
    scene.add(sky);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a5d62, roughness: 0.85 }));
    ground.receiveShadow = true;
    scene.add(ground);
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.6);
    sun.position.set(18, 28, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.far = 90;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x444038, 0.9);
    scene.add(hemi);
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(sky.clone());
    scene.environment = pm.fromScene(envScene, 0, 0.1, 500).texture;
    const world = { groundAt: () => 0, normalAt: (x, z, n) => n.set(0, 1, 0), waterLevelAt: () => -100, colliders: { query: () => [] }, plan: { heightAt: () => 10 }, weather: { wet: 0 } };
    const st = {
        THREE, Ragdoll, RagdollPool, RagBrain, ragMod, bodyShapes, seatPlane, NSHAPE, scene, camera, renderer, world, cars: [], sun, hemi, sky, ground, updaters: [], time: 0,
        lip: { LIP_N, lipTrack, lipPose }, faceVarWeights,      // (round 22: the mouth track of a spoken line, for the test)
        clear() { for (const c of st.cars) { scene.remove(c.group); if (c.dispose) c.dispose(); } st.cars = []; for (const p of st.people) p.fig.free(); st.people = []; st.need = 4; },
        people: [],
        // a figure doing something: clip and upper are names from poses.js; phase freezes a stride
        person(x, z, yaw, clip = 'stand', arg = {}, upper = null, look = {}, wet = 0) {
            if (!st.pool) { st.pool = new FigurePool(scene, 4000, { camera, quality: st.quality || 'ultra', blocks: !!st.blocks }); ANIM_EVENTS.ground = (x, z, y) => st.groundAt(x, z, y); if (st.pool.humans && !st.pool.humans.renderer) st.pool.humans.renderer = renderer; }      // (round 25: People HD streams to the card)
            const fig = st.pool.make(look), anim = new Animator(fig);
            fig.pos.set(x, 0, z); fig.yaw = yaw; fig.wet = wet;
            const p = { fig, anim, clip, arg, upper };
            st.people.push(p);
            st.need = 4;
            return p;
        },
        add(kind, x = 0, z = 0, yaw = 0, opts = {}) {
            const car = new Car(world, kind, { paint: 0xb0121a, physical: true, ...opts });
            car.place(x, 0, z, yaw);
            car.pos.y = car.spec.cgH; car.prevPos.copy(car.pos);
            for (const w of car.wheels) { w.grounded = true; w.comp = car.restComp; }      // standing on its wheels, as on the road
            car.syncVisual(1, 0);
            scene.add(car.group);
            st.cars.push(car);
            st.need = 4;
            return car;
        },
        // rows of cars turned by `yaw`, the camera set to take them all in
        grid(kinds, yaw = 0.6, paints = [0xb0121a], cols = 4) {
            st.clear(); st.paused = true;
            const rows = Math.ceil(kinds.length / cols);
            let cell = 0;
            for (const k of kinds) { const S = SPECS[k]; cell = Math.max(cell, Math.abs(Math.sin(yaw)) * S.L + Math.abs(Math.cos(yaw)) * S.W + 1.0); }
            const depth = Math.max(...kinds.map((k) => Math.abs(Math.cos(yaw)) * SPECS[k].L + Math.abs(Math.sin(yaw)) * SPECS[k].W)) + 1.6;
            kinds.forEach((k, i) => {
                const c = i % cols, r = Math.floor(i / cols);
                const n = Math.min(cols, kinds.length - r * cols);
                st.add(k, (c - (n - 1) / 2) * cell, -r * depth, yaw, { paint: SPECS[k].taxi ? 0xf2c200 : paints[i % paints.length] });
            });
            const w = cols * cell, hf = 2 * Math.atan(Math.tan(15 * Math.PI / 180) * camera.aspect);
            const d = Math.max(w / 2 / Math.tan(hf / 2), rows * depth * 1.25) + 3;
            const zc = -(rows - 1) * depth / 2;
            st.view(0, d * (yaw > 1.2 ? 0.5 : 0.36), zc + d * 0.93, 0, 0.6, zc - 0.5, 30);
        },
        // people: the roster's ids; quality of the people ('low' .. 'ultra'); wind on hair (m/s)
        // (round 28) a look as the street picks it (role, place, a random function), for the tests' crowds
        pick(role = 'ped', where = '', rnd = Math.random) { return pickLook(role, where, rnd); },
        roster() { return ROSTER.map((e) => ({ id: e.id, job: e.job, hair: e.hairStyle, beard: e.beard, female: e.female })); },
        setQuality(q) { st.quality = q; if (st.pool) st.pool.setQuality(q); st.need = 4; },
        wind(x, z, gust = 1) { if (st.pool && st.pool.hair) { st.pool.hair.wind.set(x, 0, z); st.pool.hair.gust = gust; } },
        groundAt: () => 0,
        // a vehicle modelled in Blender (vehicles/vehglb.js: heli, lightplane, boat) with every part, at y
        addModel(name, x = 0, z = 0, yaw = 0, { paint = 0x16224a, y = 0, night = false } = {}) {
            const mat = carMaterial({}), g = new THREE.Group();
            setFinish(mat, 'gloss', paint);
            mat.userData.uState.value.set(1, 0, 1, 0); mat.userData.uNight.value = night ? 1 : 0;
            for (const part of ['body', 'rotor', 'tailrotor', 'prop']) { const l = vehLod(name, part, mat); if (l) g.add(l); }
            g.position.set(x, y, z); g.rotation.y = yaw;
            scene.add(g); st.cars.push({ group: g }); st.need = 4;
            return g.children.length;
        },
        modelStats: () => vehStats(),
        // (round 20) triangles of a model's three levels of detail and of its whole (traffic) body
        r20lods(kind) {
            const tri = (g) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);
            const lods = [];
            for (let l = 0; l <= 2; l++) { const m = buildBody(kind, l); let n = tri(m.geometry) + tri(m.glass); for (const pp of Object.values(m.parts || {})) n += tri(pp.geometry) + tri(pp.glass); lods.push(Math.round(n)); }
            return { kind, lods, whole: Math.round(tri(wholeBody(kind, 0).geometry)) };
        },
        // (round 20) every clip and the speed blends, at each animation tier (updated every 1, 2, 4, 8 frames
        // with the time carried over, as core/animlod.js does) and each of the figure's detail levels
        r20anim() {
            const out = { clips: 0, upper: 0, tiers: 4, updates: 0, bad: 0, firstBad: '', jump: 0, jumpAt: '', names: [], stopSeen: false, startSeen: false, lookYaw: 0 };
            const people = [], prev = [];
            const body = Object.keys(CLIPS).filter((n) => n !== 'gait'), upper = Object.keys(UPPER_CLIPS);
            out.clips = body.length; out.upper = upper.length;
            const gaitArg = (n) => ({ phase: 0, run: 0.5, speed: 3, amp: 0.5, dir: 0, spot: 0, limp: 0, drunk: 0, k: 0.5, u: 0.5, vy: 0, recline: 0.14 });
            for (const [ti, every] of [1, 2, 4, 8].entries()) for (let lod = 0; lod <= 2; lod++) {
                const p = this.person(ti * 3 - 5, lod * 3 - 3, 0, 'stand');
                p.every = every; p.lod = lod; p.acc = 0; p.fig.hero = lod === 0;
                people.push(p); prev.push(new Float32Array(p.fig.pose.length));
            }
            // jumps are looked for in the blend after each change (the first 0.3 s), not in the feet (a sprint flicks
            // them) and not in a one-shot strike, a shot's kick or a landing (quick on purpose: snap)
            let snap = false, blendWin = true;
            const FEET = [P.LA, P.RA, P.LTOE, P.RTOE];
            const check = (p, i, what) => {
                const a = p.fig.pose;
                for (let k = 0; k < a.length; k++) {
                    if (!Number.isFinite(a[k])) { out.bad++; if (!out.firstBad) out.firstBad = what + ' #' + k; }
                    if (p.every === 1 && p.started && !snap && blendWin && !FEET.includes(k)) { const d = Math.abs(a[k] - prev[i][k]); if (d > out.jump && k > 2) { out.jump = d; out.jumpAt = what + ' joint ' + k; } }
                }
                prev[i].set(a); p.started = true;
            };
            const dt = 1 / 60;
            const run = (secs, act, what) => {
                for (let f = 0; f < secs * 60; f++) people.forEach((p, i) => {
                    p.fig.lod = p.lod; act(p, f * dt, dt); blendWin = f < 18;
                    p.acc += dt;
                    if (f % p.every === 0) { p.anim.update(p.acc); p.acc = 0; p.fig.solve(); out.updates++; check(p, i, what); }
                });
            };
            // every whole-body clip in turn (a gait-like one with the gait's arguments), with a cross-fade from the last
            for (const n of body) {
                const info = CLIP_INFO[n] || {}, len = Math.min(3, info.len || 1.5);
                snap = !!(info.returns || n === 'land' || n === 'air');
                run(len, (p) => { p.anim.play(n, gaitArg(n), 0.25); }, n);
                snap = false;
                out.names.push(n);
            }
            // every upper-body clip over standing
            for (const n of upper) {
                const len = Math.min(2.5, ONE_SHOT[n] || (CLIP_INFO[n] && CLIP_INFO[n].len) || 1.5);
                snap = !!ONE_SHOT[n];
                run(len, (p, t) => { if (t === 0) { p.anim.play('stand', {}, 0.2); p.anim.playUpperBody(n); } }, 'upper ' + n);
                snap = false;
                out.names.push(n);
            }
            people.forEach((p) => p.anim.playUpperBody(null));
            // walk, jog, run, stop, start: the figure really moves, so the stride follows the ground covered
            const speeds = [[1.4, 1.5], [3.4, 1.5], [6, 1.5], [0, 1.2], [1.6, 1]];
            for (const [v, secs] of speeds) run(secs, (p, t, d) => {
                p.fig.pos.z += v * d; p.anim.move(v, d);
                if (p.anim.stopK > 0) out.stopSeen = true;
                if (p.anim.startK > 0) out.startSeen = true;
            }, 'move ' + v);
            // a bang to one side: the head turns towards it (people.js does the same with INTEREST)
            const q = people[0], tgt = new THREE.Vector3(q.fig.pos.x + 8, 1.5, q.fig.pos.z + 2);
            noteInterest(tgt.x, tgt.y, tgt.z, 40, 0);
            run(1.5, (p) => { p.anim.move(0, 1 / 60); if (p === q) p.anim.lookAt(tgt, 1); }, 'look');
            out.lookYaw = q.anim.hy;
            return out;
        },
        // (round 20) a model's levels of detail (triangles each) and whether its body follows the soft-body
        // cage and a dent, the rolled arch lips (the vertices added after the bake) included
        r20(kind) {
            const tri = (g) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);
            const out = { kind, lods: [], tail: 0, cageMoved: 0, tailMoved: 0, dentMoved: 0 };
            for (let l = 0; l <= 2; l++) { const m = buildBody(kind, l); let n = tri(m.geometry) + tri(m.glass); for (const pp of Object.values(m.parts || {})) n += tri(pp.geometry) + tri(pp.glass); out.lods.push(Math.round(n)); }
            out.whole = Math.round(tri(wholeBody(kind, 0).geometry));
            const car = this.add(kind, 0, 0, 0);
            let shell = null;
            car.group.traverse((o) => { if (!shell && o.isMesh && o.geometry && o.geometry.userData.tailVerts) shell = o; });
            if (!shell) car.group.traverse((o) => { if (!shell && o.isMesh && o.geometry && o.geometry.userData.skinVerts) shell = o; });
            const pos = shell.geometry.attributes.position, before = Float32Array.from(pos.array);
            out.tail = shell.geometry.userData.tailVerts || 0;
            const t0 = pos.count - out.tail;
            const moved = (from = 0) => { let n = 0; for (let i = from; i < pos.count; i++) { const dx = pos.array[i * 3] - before[i * 3], dy = pos.array[i * 3 + 1] - before[i * 3 + 1], dz = pos.array[i * 3 + 2] - before[i * 3 + 2]; if (dx * dx + dy * dy + dz * dz > 1e-8) n++; } return n; };
            const cage = vehicleCage(car), nodes = Float32Array.from(cage.rest), [nx, ny, nz] = cage.dims;
            // a crash-like squash: the nose pushed back most, every row a little, so every vertex must follow
            for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) { const k = cage.index(ix, iy, iz) * 3, f = (iz + 1) / nz; nodes[k + 2] -= 0.3 * f; nodes[k + 1] -= 0.05 * f; nodes[k] *= 1 - 0.03 * f; }
            cage.apply(nodes);
            out.cageMoved = moved(); out.tailMoved = out.tail ? moved(t0) : -1; out.verts = pos.count; out.nodes = cage.rest.length / 3;
            cage.reset();
            before.set(pos.array);
            const S = car.spec;
            car.dent({ x: S.W * 0.45, y: 0.6, z: S.L * 0.45 }, { x: -1, y: 0, z: 0 }, 8);
            out.dentMoved = moved();
            return out;
        },
        // a flight of steps and a kerb to walk over (the ground the feet are planted on)
        steps(x0 = 0, n = 5, rise = 0.17, run = 0.3, width = 4) {
            const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.9 });
            for (let i = 0; i < n; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(run * (n - i), rise, width), mat); b.position.set(x0 + run * (i + (n - i) / 2), rise * (i + 0.5), 0); b.castShadow = b.receiveShadow = true; g.add(b); }
            const k = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, width), mat); k.position.set(x0 - 1.6, 0.07, 0); k.receiveShadow = true; g.add(k);
            scene.add(g);
            st.groundAt = (x) => (x > x0 - 2.2 && x < x0 - 1.0 ? 0.14 : x >= x0 && x < x0 + run * n ? rise * (Math.floor((x - x0) / run) + 1) : x >= x0 + run * n ? rise * n : 0);
            const top = new THREE.Mesh(new THREE.BoxGeometry(6, rise * n, width), mat); top.position.set(x0 + run * n + 3, rise * n / 2, 0); top.receiveShadow = true; g.add(top);
            st.need = 4;
            return g;
        },
        // knock a person down: he becomes a falling body with this velocity (m/s); up(p) gets him up again
        knock(p, vx = 3, vy = 1.5, vz = 0, tone = 1, opts = {}) { p.fig.solve(); if (!p.rag) { p.rag = new Ragdoll(); p.rag.brain = new RagBrain(); } p.rag.start(p.fig, vx, vy, vz, tone, opts); p.falling = true; },
        up(p) { const r = p.rag; p.kept = p.fig.keepBones(p.kept); p.blend = 1; ragMod.placeForGetUp(p.fig, r.p, (x, z, y) => st.groundAt(x, z, y), r.faceUp()); p.falling = false; p.clip = 'getUp'; p.arg = { u: 0 }; p.anim.name = 'down'; p.getUp = 0; },
        // ragdolls stepped together as the game does (ragdolls.js): each, then pushed out of each other
        ragWorld(rags, dt, env, boxes) {
            for (const r of rags) { r.step(dt, env.ground, boxes, env); r.fig = r.fig || true; }
            for (let i = 0; i < rags.length; i++) for (let j = i + 1; j < rags.length; j++) { const a = rags[i], b = rags[j]; if (Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]) < 2.2) { const d = ragMod.pairOut(a, b); if (d > 0.005) { a.sticks(); a.sticks(); a.floor(); if (!b.sleeping) { b.sticks(); b.sticks(); b.floor(); } } if (d > 0.02 && b.sleeping) b.wake(); } }
        },
        // run the stage for a while without drawing (hair settles, a walk gets going)
        run(seconds, dt = 1 / 60) { for (let t = 0; t < seconds; t += dt) st.step(dt); st.need = 4; },
        // what a frame of these people costs: script time of a step (ms), draw calls and triangles of the picture
        measure(n = 30) {
            for (let i = 0; i < 5; i++) st.step(1 / 60);
            // (the least of several short runs: other work on the machine only ever adds time)
            let ms = 1e9;
            for (let k = 0; k < Math.max(1, Math.round(n / 6)); k++) { const t0 = performance.now(); for (let i = 0; i < 6; i++) st.step(1 / 60); ms = Math.min(ms, (performance.now() - t0) / 6); }
            renderer.info.reset(); renderer.render(scene, camera);
            const h = st.pool && st.pool.humans;
            return { ms: +ms.toFixed(3), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, people: st.people.length, levels: h ? [h.stats.l0, h.stats.l1, h.stats.l2] : null, hair: h ? { ...st.pool.hair.stats } : null };
        },
        // Many cars drawn the way the game draws them (instanced, by distance), for counting
        // triangles and draw calls: 'street' is thirty in two lanes as traffic, 'park' is
        // eighty in rows as parked cars. quality: low, medium, high, ultra.
        crowd(layout, n, quality) {
            st.clear(); st.paused = true;
            if (st.inst) { for (const s of st.inst.list) { scene.remove(s.mesh); if (s.glass) scene.remove(s.glass); } for (const s of st.inst.wheels.values()) scene.remove(s.mesh); if (st.inst.dispose) st.inst.dispose(); st.inst = null; }
            if (!layout) return null;
            const park = layout === 'park';
            const inst = st.inst = new CarInstancer(scene, park ? { caps: [8, 64, 220], wheelCaps: [48, 700], dynamic: false } : { caps: [8, 40, 60], wheelCaps: [64, 480] });
            const ids = [...new Set(Object.values(VARIANTS).flat())];
            const [r0, r1, max0, r2] = (park ? PARKED_NEAR : NEAR)[quality] || NEAR.high;
            const cam = park ? [-2, 2.6, 7] : [0, 1.5, 8];
            const paints = [0xb0121a, 0x1c3f8f, 0xd8dade, 0x1b1d20, 0xe0b020, 0x2c6a3c, 0x7a8590, 0xf2f2ee];
            const cars = [];
            for (let i = 0; i < n; i++) {
                const kind = ids[(i * 7) % ids.length];
                let x, z, yaw;
                if (park) { x = (i % 10 - 4.5) * 2.9; z = -Math.floor(i / 10) * 7.2; yaw = Math.floor(i / 10) % 2 ? Math.PI : 0; }
                else { x = i % 2 ? 1.9 : -1.9; z = 2 - Math.floor(i / 2) * 9.5; yaw = i % 2 ? Math.PI : 0; }
                cars.push({ kind, x, z, yaw, d2: (x - cam[0]) ** 2 + (z - cam[2]) ** 2, color: liveryOf(kind) ?? paints[i % paints.length] });
            }
            let near = 0;
            const count = [0, 0, 0, 0];
            inst.begin();
            for (const c of cars) {
                const out = inst.lodFor(c.d2, r0, r1, near < max0, r2);
                let lod = out;
                if (lod === 0) near++;
                // a level that is not built yet or is full falls to the next one, as in the game
                while (!inst.add(c.kind, lod, c.x, 0, c.z, c.yaw, c.color, 0, 0, 0, 0) && lod < (inst.levels || 3) - 1) lod++;
                count[lod]++;
            }
            inst.end(0, 0);
            st.view(cam[0], cam[1], cam[2], park ? 0 : 0, 0.6, park ? -22 : -60, 50);
            return { count, tris: inst.tris.slice(), waiting: prebuild.waiting };
        },
        // resolves when every body asked for has been grown
        ready() { return prebuild.idle(); },
        kinds() { return Object.keys(SPECS); },
        rims() { return RIM_DESIGNS.slice(); },
        bikes() { return BIKE_NAMES; },
        addBike(name, x, z, yaw) { const b = new Bike(world, name); b.place(x, 0, z, yaw); b.syncVisual(1, 0); scene.add(b.group); st.cars.push(b); st.need = 4; return b; },
        name: modelName,
        // (round 28) open a hinged part (bonnet, boot, a door) on every car on the stage, and let it swing there
        open(name, amount = 1) { for (const c of st.cars) setPartOpen(c, name, amount); for (let i = 0; i < 90; i++) st.step(1 / 30); st.need = 4; },
        view(px, py, pz, tx, ty, tz, fov = 32) {
            camera.fov = fov; camera.updateProjectionMatrix();
            camera.position.set(px, py, pz); camera.lookAt(tx, ty, tz);
            st.need = 4;
        },
        night(on) {
            sky.material.uniforms.uNight.value = on ? 1 : 0;
            sun.intensity = on ? 0.05 : 2.6; hemi.intensity = on ? 0.12 : 0.9;
            scene.environmentIntensity = on ? 0.06 : 1;
            for (const c of st.cars) c.lightsOn = on;
            st.need = 4;
        },
        tris() { renderer.info.reset(); renderer.render(scene, camera); return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls }; },
        frames: 0, need: 4,
        step(dt = 1 / 30) {
            st.time += dt;
            for (const c of st.cars) c.syncVisual(1, dt);
            if (st.pool) {
                st.pool.begin(st.time);
                for (const p of st.people) {
                    if (p.falling) { p.rag.step(Math.min(dt, 0.05), (x, z, y) => st.groundAt(x, z, y), null, { water: st.waterAt || null }); p.fig.solvePoints(p.rag.p); p.fig.draw(); continue; }
                    if (p.getUp !== undefined) { p.getUp = Math.min(1, p.getUp + dt / 1.1); p.arg = { u: p.getUp }; if (p.getUp >= 1) { p.clip = 'stand'; p.getUp = undefined; } }
                    if (p.before) p.before(p, dt);
                    if (p.walk) p.anim.move(p.walk, dt, false, 0.2, p.walkOpts); else { p.anim.play(p.clip, p.arg, p.fadeIn || 0); if (p.upper) p.anim.playUpperBody(p.upper); p.anim.upperW = p.upper ? 1 : p.anim.upperW; }
                    p.anim.update(dt); if (p.after) p.after(p); p.fig.solve();
                    if (p.blend > 0) { p.fig.blendBones(p.kept, p.blend * p.blend * (3 - 2 * p.blend)); p.blend -= dt / 0.5; }
                    p.fig.draw();
                }
                st.pool.end();
            }
            for (const u of st.updaters) u(dt, st);
        },
    };
    const resize = () => {
        renderer.setPixelRatio(1);
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
        camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', resize);
    resize();
    st.view(6, 2.2, 7, 0, 0.6, 0);
    if (!/manual/.test(window.location.hash)) st.add('muscle', 0, 0, 0.5);
    const clock = new THREE.Clock();
    const loop = () => {
        requestAnimationFrame(loop);
        const dt = Math.min(0.1, clock.getDelta());
        prebuild.tick(6);
        if (!st.paused) st.step(st.fixedDt || dt);
        else if (st.need <= 0) return;      // nothing changed: do not draw the same picture again
        else if (st.pool && !st.hold) st.step(0);
        st.need--;
        if (st.orbit) { const a = st.time * 0.4; st.view(Math.sin(a) * 8, 2.4, Math.cos(a) * 8, 0, 0.7, 0); }
        renderer.render(scene, camera);
        st.frames++;
    };
    if (!/manual/.test(window.location.hash)) st.orbit = true;
    loop();
    window.__NH_STUDIO = st;
    window.__NH_started = true;
    void canvas;
    return st;
}
