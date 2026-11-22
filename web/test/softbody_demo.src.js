// The page script of the soft-body demo (web/test/softbody_demo.html, built by
// web/test/build_softbody_demo.mjs). THREE and the three physics files are above this
// in the same <script>. It shows one vehicle's nodes and beams as lines, a plain box
// skinned to the cage, wheels and panels, a wall, a post, a ramp and a parked car.
//
// Keys: W/S or up/down throttle and brake (hold S at a standstill for reverse), A/D or
// left/right steer, Space handbrake, R reset, 1-9 body type, C crash into the wall at
// 60 km/h, X at 90 km/h, T tyre burst, B beams on/off, V body on/off, P pause,
// [ and ] body softness, O orbit camera.

(function () {
    'use strict';
    const V = SOFTVEHICLE;
    const TYPES = Object.keys(V.TYPES);
    const hud = document.getElementById('hud');
    const canvas = document.getElementById('view');
    let renderer = null;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    } catch (e) {
        hud.textContent = 'This page needs WebGL: ' + e.message;
        return;
    }
    renderer.setPixelRatio(1);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x10141c);
    scene.fog = new THREE.Fog(0x10141c, 60, 160);
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 400);
    scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x30343c, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(-8, 14, -6);
    scene.add(sun);

    // ---------------------------------------------------------------- the world
    const WALL_Z = 40, POST = { x: 9, z: 30, r: 0.12 }, RAMP = { x: -9, z0: 14, z1: 22, h: 1.1, w: 4 };
    const env = {
        height(x, z) {
            if (Math.abs(x - RAMP.x) < RAMP.w / 2 && z > RAMP.z0 && z < RAMP.z1) return (z - RAMP.z0) / (RAMP.z1 - RAMP.z0) * RAMP.h;
            return 0;
        },
        statics(x, z, r, out, max) {
            let n = 0;
            const put = (a) => { if (n < max) { for (let i = 0; i < 10; i++) out[n * 10 + i] = a[i] || 0; n++; } };
            put([SOFT.S_BOX, 0, WALL_Z + 1.5, 7, 1.5, 1, 0, -1, 4]);
            put([SOFT.S_CYL, POST.x, POST.z, POST.r, 0, 1, 0, 0, 6]);
            return n;
        },
    };
    {
        const grid = new THREE.GridHelper(240, 120, 0x39506a, 0x1f2a38);
        scene.add(grid);
        const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshLambertMaterial({ color: 0x161b24 }));
        ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01;
        scene.add(ground);
        const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 3), new THREE.MeshLambertMaterial({ color: 0x8a8f99 }));
        wall.position.set(0, 2, WALL_Z + 1.5);
        scene.add(wall);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(POST.r, POST.r, 6, 12), new THREE.MeshLambertMaterial({ color: 0xd0d4da }));
        post.position.set(POST.x, 3, POST.z);
        scene.add(post);
        const rg = new THREE.BufferGeometry();
        const x0 = RAMP.x - RAMP.w / 2, x1 = RAMP.x + RAMP.w / 2;
        rg.setAttribute('position', new THREE.Float32BufferAttribute([x0, 0, RAMP.z0, x1, 0, RAMP.z0, x1, RAMP.h, RAMP.z1, x0, 0, RAMP.z0, x1, RAMP.h, RAMP.z1, x0, RAMP.h, RAMP.z1], 3));
        rg.computeVertexNormals();
        scene.add(new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ color: 0x6f7682, side: THREE.DoubleSide })));
    }

    // ---------------------------------------------------------------- one vehicle's picture
    class View {
        constructor(vehicle, color) {
            this.v = vehicle;
            const b = vehicle.body, m = vehicle.meta, p = vehicle.params;
            this.group = new THREE.Group();
            scene.add(this.group);
            // beams as lines, in world coordinates
            this.linePos = new Float32Array(b.nb * 6);
            this.lineCol = new Float32Array(b.nb * 6);
            const lg = new THREE.BufferGeometry();
            lg.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
            lg.setAttribute('color', new THREE.BufferAttribute(this.lineCol, 3));
            this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 }));
            this.lines.frustumCulled = false;
            scene.add(this.lines);
            // a plain box over the body, bound to the cage (what a real car mesh would do with its vertices)
            const NZ = m.dims[2], z0 = m.stZ[0], z1 = m.stZ[NZ - 1];
            const pts = [], idx = [];
            const nx = 6, ny = 5, nz = 22;
            // a tube of rings following the roof line, closed at both ends
            const ring = [];
            for (let k = 0; k <= nz; k++) {
                const z = z0 + (z1 - z0) * k / nz;
                let s = 0;
                while (s < NZ - 2 && z > m.stZ[s + 1]) s++;
                const f = (z - m.stZ[s]) / (m.stZ[s + 1] - m.stZ[s]);
                const top = m.stTop[s] * (1 - f) + m.stTop[s + 1] * f, bot = m.stBot[s] * (1 - f) + m.stBot[s + 1] * f;
                const hw = m.halfW(1, s) * (1 - f) + m.halfW(1, s + 1) * f, hwTop = m.halfW(3, s) * (1 - f) + m.halfW(3, s + 1) * f;
                const row = [];
                for (let i = 0; i <= nx; i++) row.push([(i / nx - 0.5) * 2 * hw, bot]);
                for (let j = 1; j <= ny; j++) { const u = j / ny; row.push([hw * (1 - u * u * (1 - hwTop / hw)), bot + (top - bot) * u]); }
                for (let i = nx - 1; i >= 0; i--) row.push([(i / nx - 0.5) * 2 * hwTop, top]);
                for (let j = ny - 1; j >= 1; j--) { const u = j / ny; row.push([-hw * (1 - u * u * (1 - hwTop / hw)), bot + (top - bot) * u]); }
                ring.push(row.length);
                for (const q of row) pts.push(q[0], q[1], z);
            }
            const R = ring[0];
            for (let k = 0; k < nz; k++) for (let i = 0; i < R; i++) {
                const a = k * R + i, c = k * R + (i + 1) % R, d = (k + 1) * R + i, e = (k + 1) * R + (i + 1) % R;
                idx.push(a, c, d, c, e, d);
            }
            for (const k of [0, nz]) {
                const centre = pts.length / 3;
                let cy = 0;
                for (let i = 0; i < R; i++) cy += pts[(k * R + i) * 3 + 1];
                pts.push(0, cy / R, pts[k * R * 3 + 2]);
                for (let i = 0; i < R; i++) { const a = k * R + i, c = k * R + (i + 1) % R; if (k === 0) idx.push(centre, c, a); else idx.push(centre, a, c); }
            }
            this.rest = Float32Array.from(pts);
            this.skin = new Float32Array(pts.length);
            this.bind = V.bindPoints(m, this.rest);
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(this.skin, 3));
            g.setIndex(idx);
            this.bodyGeo = g;
            this.bodyMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.45, transparent: true, opacity: 0.82, side: THREE.DoubleSide, flatShading: true }));
            this.group.add(this.bodyMesh);
            // wheels
            this.wheels = [];
            for (let i = 0; i < vehicle.nw; i++) {
                const wg = new THREE.CylinderGeometry(p.wr, p.wr, p.tw, 20, 1);
                wg.rotateZ(Math.PI / 2);
                const wm = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9, wireframe: false }));
                const spoke = new THREE.Mesh(new THREE.BoxGeometry(p.tw * 1.04, p.wr * 1.5, 0.05), new THREE.MeshBasicMaterial({ color: 0xc8ccd0 }));
                wm.add(spoke);
                const pivot = new THREE.Group();
                pivot.add(wm);
                this.group.add(pivot);
                this.wheels.push({ pivot, wm });
            }
            // panels: doors, bonnet, boot as quads between their four corner nodes; bumpers as a bar
            this.parts = m.parts.map((part) => {
                const quad = part.nodes.length >= 4;
                const pg = new THREE.BufferGeometry();
                const arr = new Float32Array(quad ? 12 : 9);
                pg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
                pg.setIndex(quad ? [0, 1, 3, 0, 3, 2] : [0, 1, 2]);
                const mesh = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: quad ? 0xf4c430 : 0x9aa3ad, side: THREE.DoubleSide, metalness: 0.2, roughness: 0.6, flatShading: true }));
                mesh.frustumCulled = false;
                scene.add(mesh);
                return { part, arr, mesh, pg, n: quad ? 4 : 3 };
            });
        }

        update(showBeams, showBody) {
            const v = this.v, b = v.body, pos = b.pos, lp = this.linePos, lc = this.lineCol;
            this.lines.visible = showBeams;
            if (showBeams) {
                b.updateStrain();
                for (let i = 0, o = 0; i < b.nb; i++, o += 6) {
                    const a = b.bA[i], c = b.bB[i];
                    // broken beams are not drawn, nor props and straps that are slack
                    if (b.bBroken[i] || (b.bType[i] >= 2 && b.bStrain[i] === 0)) { lp[o] = lp[o + 1] = lp[o + 2] = lp[o + 3] = lp[o + 4] = lp[o + 5] = 0; continue; }
                    lp[o] = pos[a]; lp[o + 1] = pos[a + 1]; lp[o + 2] = pos[a + 2]; lp[o + 3] = pos[c]; lp[o + 4] = pos[c + 1]; lp[o + 5] = pos[c + 2];
                    // colour: green at rest, towards red with strain, blue-white where the metal has been bent for good
                    const bent = Math.min(1, Math.abs(b.bL[i] / b.bL0[i] - 1) * 6);
                    const st = Math.min(1, Math.abs(b.bStrain[i]) * 40);
                    const g = b.bGroup[i];
                    const sus = b.groups[g] === 'suspension' || b.groups[g] === 'springs' || b.groups[g] === 'steering';
                    let r = 0.15 + 0.85 * st, gr = 0.75 - 0.5 * st, bl = sus ? 0.9 : 0.25;
                    if (b.bYield[i] > 0 && bent > 0.02) { r = 0.6 + 0.4 * bent; gr = 0.5 - 0.3 * bent; bl = 1; }
                    lc[o] = lc[o + 3] = r; lc[o + 1] = lc[o + 4] = gr; lc[o + 2] = lc[o + 5] = bl;
                }
                this.lines.geometry.attributes.position.needsUpdate = true;
                this.lines.geometry.attributes.color.needsUpdate = true;
            }
            // the body: frame from the cabin, vertices moved by the cage's displacement
            this.group.position.set(v.framePos[0], v.framePos[1], v.framePos[2]);
            this.group.quaternion.set(v.frameQuat[0], v.frameQuat[1], v.frameQuat[2], v.frameQuat[3]);
            this.bodyMesh.visible = showBody;
            if (showBody) {
                V.skinPoints(this.bind, v.cageLocal, v.cageRest, this.rest, this.skin);
                this.bodyGeo.attributes.position.needsUpdate = true;
                this.bodyGeo.computeVertexNormals();
            }
            const ws = v.wheelState;
            for (let i = 0; i < v.nw; i++) {
                const o = i * V.WS, w = this.wheels[i];
                w.pivot.position.set(ws[o], ws[o + 1], ws[o + 2]);
                // the axle (pointing left) gives steer and camber
                const ax = new THREE.Vector3(ws[o + 3], ws[o + 4], ws[o + 5]);
                w.pivot.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), ax);
                w.wm.rotation.x = ws[o + 7];
                w.wm.scale.setScalar(ws[o + 13] === 2 ? 0.72 : 1);
            }
            for (const q of this.parts) {
                for (let i = 0; i < q.n; i++) { const n = q.part.nodes[i] * 3; q.arr[i * 3] = pos[n]; q.arr[i * 3 + 1] = pos[n + 1]; q.arr[i * 3 + 2] = pos[n + 2]; }
                q.pg.attributes.position.needsUpdate = true;
                q.pg.computeVertexNormals();
            }
        }

        dispose() {
            scene.remove(this.group); scene.remove(this.lines);
            for (const q of this.parts) scene.remove(q.mesh);
        }
    }

    // ---------------------------------------------------------------- state
    let world = null, car = null, parked = null, views = [];
    let typeIndex = 0, softness = 1, showBeams = true, showBody = true, paused = false, orbit = false, orbitAngle = 0.9;
    let fixedCam = false;
    const keys = {};
    const stats = { us: 0, fps: 0, frames: 0 };

    function reset(type, soft) {
        if (type !== undefined) typeIndex = Math.max(0, TYPES.indexOf(type));
        if (soft !== undefined) softness = soft;
        for (const v of views) v.dispose();
        views = [];
        world = new SOFT.SoftWorld({ substeps: 16, env });
        car = new V.SoftVehicle(world, V.vehicleParams(TYPES[typeIndex], { softness }));
        car.place(0, 0, 0, 0);
        parked = new V.SoftVehicle(world, V.vehicleParams('hatch', { softness }));
        parked.place(-9, 0, 34, 0.4);
        parked.controls.handbrake = 1;
        views.push(new View(car, 0xc8202a), new View(parked, 0x2a6fc8));
        world.acc = 0;
    }

    // Send the car at the wall (or wherever `x` puts it) at kmh.
    function launch(kmh, x) {
        const m = car.meta;
        car.setPose(x || 0, car.template.originY, WALL_Z - m.stZ[m.dims[2] - 1] - 3, 0, 0, 0, 1, 0, 0, kmh / 3.6, 0, 0, 0);
    }

    function controls() {
        const c = car.controls;
        c.throttle = keys.KeyW || keys.ArrowUp ? 1 : 0;
        c.brake = keys.KeyS || keys.ArrowDown ? 1 : 0;
        c.steer = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
        c.handbrake = keys.Space ? 1 : 0;
    }

    function advance(seconds) {
        const n = Math.round(seconds * 120);
        const t0 = performance.now();
        for (let i = 0; i < n; i++) world.tick();
        if (n) stats.us = (performance.now() - t0) * 1000 / (n * 16 * world.bodies.length);
    }

    function render() {
        for (const v of views) v.update(showBeams, showBody);
        const p = car.framePos, R = car.R;
        if (fixedCam) {
            // set by the screenshot script: stay put
        } else if (orbit) {
            orbitAngle += 0.004;
            camera.position.set(p[0] + Math.sin(orbitAngle) * 7.5, p[1] + 3.0, p[2] + Math.cos(orbitAngle) * 7.5);
        } else {
            // behind and to one side, looking over the car
            const fx = R[6], fz = R[8], l = Math.hypot(fx, fz) || 1;
            const tx = p[0] - fx / l * 7.5 + fz / l * 2.6, tz = p[2] - fz / l * 7.5 - fx / l * 2.6;
            camera.position.x += (tx - camera.position.x) * 0.12; camera.position.z += (tz - camera.position.z) * 0.12;
            camera.position.y += (p[1] + 3.1 - camera.position.y) * 0.12;
        }
        camera.lookAt(p[0], p[1] + 0.8, p[2]);
        renderer.render(scene, camera);
        stats.frames++;
        const rep = car.damageReport();
        const parts = Object.entries(rep.parts).filter((e) => e[1] !== 'attached').map((e) => e[0] + ' ' + e[1]).join(', ') || 'all attached';
        hud.textContent =
            `${TYPES[typeIndex]}  softness ${softness}   ${car.body.n} nodes, ${car.body.nb} beams (${rep.broken} broken)\n` +
            `${(car.forwardSpeed * 3.6).toFixed(0)} km/h   ${car.rpm.toFixed(0)} rpm   gear ${car.gearLabel()}   skid ${car.skid.toFixed(2)}\n` +
            `damage ${rep.damage.toFixed(2)}   bent metal ${(rep.energy / 1000).toFixed(1)} kJ   front ${(rep.deform.front * 100).toFixed(0)} cm  cabin ${(rep.deform.cabin * 100).toFixed(0)} cm  rear ${(rep.deform.rear * 100).toFixed(0)} cm\n` +
            `parts: ${parts}\n` +
            `solver ${stats.us.toFixed(0)} us per sub-step per body at 1920 Hz   ${stats.fps.toFixed(0)} fps   ${workerNote}\n` +
            'W/S A/D drive  Space handbrake  R reset  1-9 type  C crash 60  X crash 90  T burst tyre  B beams  V body  [ ] softness  O orbit  P pause';
    }

    function resize() {
        const w = window.innerWidth, h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }

    // ---------------------------------------------------------------- the worker, tried once at start
    let workerNote = 'worker: starting';
    function tryWorker() {
        let host;
        try { host = new SoftbodyHost({ quality: 'low', env, onError: (m) => { workerNote = 'worker failed: ' + m; } }); } catch (e) { workerNote = 'worker: ' + e.message; return; }
        if (host.mode !== 'worker') { workerNote = 'worker: not available here, the solver runs on the main thread'; window.__SBworker = { ok: false, mode: host.mode }; return; }
        const h = host.promote({ params: V.vehicleParams('sedan'), pos: [30, 0, 0], yaw: 0, vel: [0, 0, 10] });
        host.setControls(h, { throttle: 1 });
        let n = 0;
        const iv = setInterval(() => {
            host.update(1 / 60);
            if (++n < 45) return;
            clearInterval(iv);
            host.idle().then(() => {
                const s = host.sample(h);
                const ok = h.ready && s.pos[2] > 5;
                workerNote = ok ? `worker: ok (Blob URL, ${host.shared ? 'SharedArrayBuffer' : 'transferred arrays'}), test car moved ${s.pos[2].toFixed(1)} m, ${host.stats.usPerSubstep.toFixed(0)} us per sub-step` : 'worker: started but did not step';
                window.__SBworker = { ok, mode: host.mode, shared: host.shared, z: s.pos[2], us: host.stats.usPerSubstep };
                host.dispose();
            });
        }, 16);
    }

    // ---------------------------------------------------------------- loop and keys
    window.addEventListener('keydown', (e) => {
        keys[e.code] = true;
        if (e.code === 'KeyR') reset();
        else if (e.code === 'KeyC') launch(60);
        else if (e.code === 'KeyX') launch(90);
        else if (e.code === 'KeyT') car.burstTyre(0);
        else if (e.code === 'KeyB') showBeams = !showBeams;
        else if (e.code === 'KeyV') showBody = !showBody;
        else if (e.code === 'KeyP') paused = !paused;
        else if (e.code === 'KeyO') orbit = !orbit;
        else if (e.code === 'BracketLeft') reset(undefined, Math.max(0.5, softness / 1.25));
        else if (e.code === 'BracketRight') reset(undefined, Math.min(3, softness * 1.25));
        else if (/^Digit[1-9]$/.test(e.code)) { const i = Number(e.code.slice(5)) - 1; if (i < TYPES.length) reset(TYPES[i]); }
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    window.addEventListener('resize', resize);

    let last = performance.now(), fpsT = last, fpsN = 0, auto = true;
    function frame(now) {
        requestAnimationFrame(frame);
        if (!auto) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!paused) {
            controls();
            const t0 = performance.now();
            const before = world.time;
            world.advance(dt, 6);
            const subs = Math.round((world.time - before) / world.h);
            if (subs) stats.us = stats.us * 0.9 + 0.1 * (performance.now() - t0) * 1000 / (subs * world.bodies.length);
        }
        render();
        if (++fpsN >= 20) { stats.fps = fpsN * 1000 / (now - fpsT); fpsT = now; fpsN = 0; }
    }

    resize();
    reset('sedan', 1);
    camera.position.set(3, 3, -8);
    tryWorker();
    requestAnimationFrame(frame);

    // for the screenshot script: drive the page by hand
    window.__SB = {
        reset, launch, advance, render, types: TYPES,
        manual(on) { auto = !on; },
        set(o) { if (o.beams !== undefined) showBeams = o.beams; if (o.body !== undefined) showBody = o.body; if (o.orbit !== undefined) orbit = o.orbit; if (o.angle !== undefined) orbitAngle = o.angle; },
        camera(x, y, z) { fixedCam = true; camera.position.set(car.framePos[0] + x, car.framePos[1] + y, car.framePos[2] + z); },
        follow() { fixedCam = false; },
        report() { const r = car.damageReport(); return { damage: r.damage, broken: r.broken, energy: r.energy, deform: r.deform, parts: r.parts, speed: car.speed, nodes: car.body.n, beams: car.body.nb }; },
        car: () => car, steer(s, t) { car.controls.steer = s; car.controls.throttle = t; },
    };
})();
