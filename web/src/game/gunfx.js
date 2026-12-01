// What a shot leaves behind: tracers, muzzle flashes, sparks with streaks, chips and
// splinters, puffs of dust, a glow on the surface, rings on water, bullet holes that
// differ by surface, blood, cracked glass on cars. Every kind comes from a fixed pool
// (one instanced mesh, one draw call each, drawn only while something of it is alive);
// when a pool is full the oldest entry is reused. Nothing is allocated while the game
// runs. `density` (1, or 0.5 with the settings' reduced effects) scales how many
// particles an impact throws.

import { MINI } from '../core/edition.js';
import * as THREE from 'three';

const TRACERS = 32, FLASHES = 16, PARTS = 256, SPARKS = 96, PUFFS = 48, GLOWS = 20, HOLES = 96, BLOOD = 56, CARMARKS = 20;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1), _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// Bullet holes by surface: the decal shader draws a different mark for each.
export const HOLE = { concrete: 1, metal: 2, brick: 3, wood: 4, glass: 5, earth: 6, asphalt: 7 };

export class GunFx {
    constructor(scene) {
        this.scene = scene;
        this.hold = false;     // (tests and screenshots: effects do not age)
        this.density = 1;
        this.count = { spark: 0, part: 0, puff: 0, glow: 0, hole: 0, ring: 0 };     // how many of each were ever made (the tests read it)
        const basic = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, ...o });
        const inst = (geo, mat, n) => {
            const m = new THREE.InstancedMesh(geo, mat, n);
            m.frustumCulled = false; m.count = n; m.castShadow = false; m.visible = false;
            m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            for (let i = 0; i < n; i++) m.setMatrixAt(i, ZERO);
            scene.add(m);
            return m;
        };
        // tracers: a thin bar from the muzzle to the hit, gone in a few frames
        this.tracers = inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), basic({ color: 0xffe9a8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), TRACERS);
        this.tr = { life: new Float32Array(TRACERS), max: new Float32Array(TRACERS), w: new Float32Array(TRACERS), len: new Float32Array(TRACERS), pos: new Float32Array(TRACERS * 3), q: new Float32Array(TRACERS * 4), next: 0 };
        // muzzle flashes (and the flash of a bullet on metal): three crossed blades
        const blade = new THREE.PlaneGeometry(0.34, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
        const star = new THREE.PlaneGeometry(0.16, 0.95).translate(0, 0, 0.1);
        const flashGeo = mergePlain([blade, blade.clone().rotateZ(Math.PI / 2), star, star.clone().rotateZ(Math.PI / 3), star.clone().rotateZ(-Math.PI / 3), new THREE.CircleGeometry(0.2, 8).translate(0, 0, 0.1)]);
        this.flashes = inst(flashGeo, basic({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), FLASHES);
        this.fl = { life: new Float32Array(FLASHES), next: 0 };
        // particles: chips, splinters, shards, clods, leaves, drops (solid, coloured)
        this.parts = inst(new THREE.OctahedronGeometry(1, 0), basic({}), PARTS);
        this.parts.setColorAt(0, _c.set(0xffffff));
        this.parts.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.pt = { p: new Float32Array(PARTS * 3), v: new Float32Array(PARTS * 3), life: new Float32Array(PARTS), max: new Float32Array(PARTS), size: new Float32Array(PARTS), grav: new Float32Array(PARTS), long: new Float32Array(PARTS), drag: new Float32Array(PARTS), next: 0, live: 0 };
        // sparks: bright streaks along their own flight, additive
        this.sparks = inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5), basic({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), SPARKS);
        this.sparks.setColorAt(0, _c.set(0xffffff));
        this.sparks.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.sp = { p: new Float32Array(SPARKS * 3), v: new Float32Array(SPARKS * 3), life: new Float32Array(SPARKS), max: new Float32Array(SPARKS), w: new Float32Array(SPARKS), next: 0, live: 0 };
        // puffs: soft discs that face the camera, grow and fade (dust, cloth, spray)
        {
            const g = new THREE.PlaneGeometry(1, 1);
            this.pfCol = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
            this.pfCol.setUsage(THREE.DynamicDrawUsage);
            g.setAttribute('aCol', this.pfCol);
            const mat = new THREE.ShaderMaterial({
                vertexShader: `attribute vec4 aCol; varying vec2 vUv; varying vec4 vCol;
                    void main() { vUv = uv; vCol = aCol; vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                        float s = length(instanceMatrix[0].xyz); c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
                fragmentShader: `varying vec2 vUv; varying vec4 vCol;
                    void main() { float r = length(vUv * 2.0 - 1.0); float a = (1.0 - smoothstep(0.25, 1.0, r)) * vCol.a; if (a < 0.004) discard; gl_FragColor = vec4(vCol.rgb, a); }`,
                transparent: true, depthWrite: false,
            });
            this.puffs = inst(g, mat, PUFFS);
            this.puffs.renderOrder = 3;
            this.pf = { p: new Float32Array(PUFFS * 3), life: new Float32Array(PUFFS), max: new Float32Array(PUFFS), s0: new Float32Array(PUFFS), s1: new Float32Array(PUFFS), rise: new Float32Array(PUFFS), a: new Float32Array(PUFFS), next: 0, live: 0 };
        }
        // glows: light thrown on the surface round a spark or a muzzle flash, and the
        // rings a bullet leaves on water; flat on the surface, additive
        {
            const g = new THREE.PlaneGeometry(1, 1);
            this.glCol = new THREE.InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4);
            this.glCol.setUsage(THREE.DynamicDrawUsage);
            g.setAttribute('aCol', this.glCol);
            const mat = new THREE.ShaderMaterial({
                vertexShader: `attribute vec4 aCol; varying vec2 vUv; varying vec4 vCol;
                    void main() { vUv = uv; vCol = aCol; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
                fragmentShader: `varying vec2 vUv; varying vec4 vCol;
                    void main() { float r = length(vUv * 2.0 - 1.0); float k = abs(vCol.a);
                        float a = vCol.a < 0.0 ? smoothstep(0.62, 0.8, r) * (1.0 - smoothstep(0.84, 1.0, r)) : (1.0 - smoothstep(0.0, 1.0, r)) * (1.0 - smoothstep(0.0, 1.0, r));
                        gl_FragColor = vec4(vCol.rgb * a * k, 1.0); }`,
                transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
                polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
            });
            this.glows = inst(g, mat, GLOWS);
            this.glows.renderOrder = 3;
            this.gl = { p: new Float32Array(GLOWS * 3), q: new Float32Array(GLOWS * 4), life: new Float32Array(GLOWS), max: new Float32Array(GLOWS), s0: new Float32Array(GLOWS), s1: new Float32Array(GLOWS), a: new Float32Array(GLOWS), next: 0, live: 0 };
        }
        // decals: bullet holes [0, HOLES) and blood [HOLES, HOLES + BLOOD), drawn by
        // multiplying what is under them, so they take the light of the surface
        const N = HOLES + BLOOD;
        const dgeo = new THREE.PlaneGeometry(1, 1);
        this.dTint = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
        this.dSeed = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
        this.dTint.setUsage(THREE.DynamicDrawUsage);
        dgeo.setAttribute('aTint', this.dTint); dgeo.setAttribute('aSeed', this.dSeed);
        const dmat = new THREE.ShaderMaterial({
            vertexShader: `attribute vec4 aTint; attribute vec2 aSeed; varying vec2 vUv; varying vec4 vTint; varying vec2 vSeed; varying float vDist;
                void main() { vUv = uv; vTint = aTint; vSeed = aSeed; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
            // vSeed.x: a random number; vSeed.y: 0 blood, 1 concrete (a crater with a
            // chipped edge), 2 metal (a clean hole in a scorched ring), 3 brick (a wide
            // ragged crater), 4 wood (a hole torn along the grain), 5 glass (a hole and
            // cracks), 6 earth (a soft dent), 7 asphalt (a small pit)
            fragmentShader: `varying vec2 vUv; varying vec4 vTint; varying vec2 vSeed; varying float vDist;
                void main() {
                    vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x); float s = vSeed.x; float k = vSeed.y; float m;
                    float jag = 0.2 * sin(a * 3.0 + s * 6.0) + 0.12 * sin(a * 7.0 + s * 17.0) + 0.06 * sin(a * 13.0 + s * 31.0);
                    if (k < 0.5) { float e = 0.62 + jag; m = 1.0 - smoothstep(e * 0.82, e, r); }
                    else if (k < 1.5) { float e = 0.56 + jag * 0.9; m = (1.0 - smoothstep(0.16, 0.24, r)) + 0.42 * (1.0 - smoothstep(e * 0.7, e, r)) * step(0.2, r); }
                    else if (k < 2.5) { m = (1.0 - smoothstep(0.13, 0.17, r)) + 0.5 * (1.0 - smoothstep(0.17, 0.75, r)) * (0.75 + jag); }
                    else if (k < 3.5) { float e = 0.72 + jag * 1.2; m = (1.0 - smoothstep(0.14, 0.26, r)) + 0.5 * (1.0 - smoothstep(e * 0.6, e, r)); }
                    else if (k < 4.5) { vec2 q = vec2(p.x * 2.6, p.y * 0.8); float rq = length(q); float spl = abs(sin(p.x * 22.0 + s * 9.0)); m = (1.0 - smoothstep(0.2, 0.34, rq)) + 0.55 * (1.0 - smoothstep(0.3, 0.9, rq)) * spl; }
                    else if (k < 5.5) { float ray = pow(abs(sin(a * 5.5 + s * 11.0)), 24.0) + pow(abs(sin(a * 3.5 + s * 4.0)), 30.0); m = (1.0 - smoothstep(0.1, 0.15, r)) + 0.7 * ray * (1.0 - smoothstep(0.3, 0.95, r)) + 0.5 * (1.0 - smoothstep(0.02, 0.05, abs(r - 0.4 - jag * 0.2))); }
                    else if (k < 6.5) { m = 0.75 * (1.0 - smoothstep(0.15, 0.9 + jag, r)); }
                    else { float e = 0.5 + jag; m = (1.0 - smoothstep(0.12, 0.2, r)) + 0.3 * (1.0 - smoothstep(e * 0.5, e, r)); }
                    m = clamp(m, 0.0, 1.0) * vTint.a * (1.0 - smoothstep(80.0, 120.0, vDist));
                    gl_FragColor = vec4(mix(vec3(1.0), vTint.rgb, m), 1.0);
                }`,
            transparent: true, depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        });
        this.decals = inst(dgeo, dmat, N);
        this.decals.renderOrder = 2;
        this.dc = { age: new Float32Array(N), life: new Float32Array(N), pos: new Float32Array(N * 3), q: new Float32Array(N * 4), size: new Float32Array(N), grow: new Float32Array(N), on: new Uint8Array(N), nextHole: 0, nextBlood: 0, live: 0 };
        // marks that ride on a car: cracked glass and holes in the body
        const mk = (draw) => {
            const c = document.createElement('canvas'); c.width = 64; c.height = 64;
            draw(c.getContext('2d'));
            const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
            return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
        };
        this.crackMat = mk((ctx) => {
            ctx.strokeStyle = 'rgba(235,245,255,0.95)'; ctx.lineCap = 'round';
            for (let i = 0; i < 11; i++) {
                const a = i * 0.571 + (i % 3) * 0.21, r = 14 + ((i * 37) % 17);
                ctx.lineWidth = i % 2 ? 1.2 : 2;
                ctx.beginPath(); ctx.moveTo(32, 32); ctx.lineTo(32 + Math.cos(a + 0.15) * r * 0.55, 32 + Math.sin(a + 0.15) * r * 0.55); ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); ctx.stroke();
            }
            ctx.beginPath(); ctx.arc(32, 32, 9, 0, 7); ctx.lineWidth = 1; ctx.stroke();
            ctx.fillStyle = 'rgba(10,12,16,0.95)'; ctx.beginPath(); ctx.arc(32, 32, 3.5, 0, 7); ctx.fill();
        });
        this.holeMat = mk((ctx) => {
            // a hole in painted steel: black, a ring of bare metal, scorched paint round it
            const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 24);
            g.addColorStop(0, 'rgba(5,5,6,1)'); g.addColorStop(0.28, 'rgba(8,8,10,0.95)'); g.addColorStop(0.4, 'rgba(205,210,215,0.9)'); g.addColorStop(0.52, 'rgba(60,54,50,0.6)'); g.addColorStop(0.8, 'rgba(30,26,24,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
        });
        const mgeo = new THREE.PlaneGeometry(1, 1);
        this.carMarks = [];
        for (let i = 0; i < CARMARKS; i++) { const m = new THREE.Mesh(mgeo, this.holeMat); m.visible = false; this.carMarks.push(m); }
        this.nextCar = 0;
    }

    // ------------------------------------------------------------------ spawn
    tracer(ax, ay, az, bx, by, bz, width = 0.035, life = 0.07) {
        const T = this.tr, i = T.next;
        T.next = (i + 1) % TRACERS;
        _d.set(bx - ax, by - ay, bz - az);
        const len = _d.length();
        if (len < 0.5) return;
        _q.setFromUnitVectors(_z, _d.divideScalar(len));
        T.pos[i * 3] = ax; T.pos[i * 3 + 1] = ay; T.pos[i * 3 + 2] = az;
        T.q[i * 4] = _q.x; T.q[i * 4 + 1] = _q.y; T.q[i * 4 + 2] = _q.z; T.q[i * 4 + 3] = _q.w;
        T.len[i] = len; T.w[i] = width; T.life[i] = life; T.max[i] = life;
        this.tracers.visible = true;
        this.writeTracer(i);
    }
    writeTracer(i) {
        const T = this.tr, k = Math.max(0, T.life[i] / T.max[i]);
        if (k <= 0) { this.tracers.setMatrixAt(i, ZERO); this.tracers.instanceMatrix.needsUpdate = true; return; }
        _m.compose(_p.set(T.pos[i * 3], T.pos[i * 3 + 1], T.pos[i * 3 + 2]), _q.set(T.q[i * 4], T.q[i * 4 + 1], T.q[i * 4 + 2], T.q[i * 4 + 3]), _s.set(T.w[i] * k, T.w[i] * k, T.len[i]));
        this.tracers.setMatrixAt(i, _m);
        this.tracers.instanceMatrix.needsUpdate = true;
    }

    // (round 18) The flash of a blast: the same crossed blades, but as long as they are wide. A blast used
    // flash() pointing up at sizes of 3 to 6: a blade 1-2 m wide and 5-10 m tall, additive beige, which slow
    // motion held on screen: the owner's huge beige beam reaching for the sky.
    blastFlash(x, y, z, size = 3, life = 0.1) {
        this.flash(x, y, z, 0, 1, 0, size, life);
        const F = this.fl, i = (F.next + FLASHES - 1) % FLASHES;
        _m.compose(_p.set(x, y, z), _q.setFromUnitVectors(_z, _d.set(0, 1, 0)), _s.set(size * (0.9 + Math.random() * 0.3), size * (0.9 + Math.random() * 0.3), size * 0.36));
        _m.multiply(_mRoll(Math.random() * Math.PI));
        this.flashes.setMatrixAt(i, _m);
    }

    flash(x, y, z, dx, dy, dz, size = 0.35, life = 0.05) {
        const F = this.fl, i = F.next;
        F.next = (i + 1) % FLASHES;
        F.life[i] = life;
        _q.setFromUnitVectors(_z, _d.set(dx, dy, dz));
        _m.compose(_p.set(x, y, z), _q, _s.set(size * (0.8 + Math.random() * 0.5), size * (0.8 + Math.random() * 0.5), size * (1 + Math.random() * 0.6)));
        // a random roll, so two flashes never look the same
        _m.multiply(_mRoll(Math.random() * Math.PI));
        this.flashes.setMatrixAt(i, _m);
        this.flashes.instanceMatrix.needsUpdate = true;
        this.flashes.visible = true;
    }

    // count particles thrown from (x, y, z) round the direction n. long: how much
    // longer than wide (splinters, shards); drag: how fast they lose speed (leaves).
    burst(x, y, z, nx, ny, nz, count, color, speed = 4, size = 0.03, grav = 9.8, life = 0.45, spread = 0.9, long = 1, drag = 0) {
        const P = this.pt;
        _c.set(color);
        count = Math.max(1, Math.round(count * this.density));
        this.count.part += count;
        for (let k = 0; k < count; k++) {
            const i = P.next;
            P.next = (i + 1) % PARTS;
            const sp = speed * (0.35 + Math.random() * 0.9);
            P.p[i * 3] = x; P.p[i * 3 + 1] = y; P.p[i * 3 + 2] = z;
            P.v[i * 3] = (nx + (Math.random() - 0.5) * 2 * spread) * sp;
            P.v[i * 3 + 1] = (ny + (Math.random() - 0.5) * 2 * spread) * sp + speed * 0.25;
            P.v[i * 3 + 2] = (nz + (Math.random() - 0.5) * 2 * spread) * sp;
            P.life[i] = P.max[i] = life * (0.6 + Math.random() * 0.8);
            P.size[i] = size * (0.6 + Math.random() * 0.8);
            P.grav[i] = grav; P.long[i] = long; P.drag[i] = drag;
            this.parts.setColorAt(i, _c);
        }
        this.parts.instanceColor.needsUpdate = true;
        this.parts.visible = true;
        P.live = PARTS;
    }

    // Sparks: bright streaks thrown off a surface, fading from white through yellow.
    spark(x, y, z, nx, ny, nz, count, speed = 9, life = 0.28, color = 0xfff0b0) {
        const S = this.sp;
        _c.set(color);
        count = Math.max(1, Math.round(count * this.density));
        this.count.spark += count;
        for (let k = 0; k < count; k++) {
            const i = S.next;
            S.next = (i + 1) % SPARKS;
            const v = speed * (0.4 + Math.random() * 0.9);
            S.p[i * 3] = x; S.p[i * 3 + 1] = y; S.p[i * 3 + 2] = z;
            S.v[i * 3] = (nx + (Math.random() - 0.5) * 1.7) * v;
            S.v[i * 3 + 1] = (ny + (Math.random() - 0.5) * 1.7) * v + 1.2;
            S.v[i * 3 + 2] = (nz + (Math.random() - 0.5) * 1.7) * v;
            S.life[i] = S.max[i] = life * (0.5 + Math.random());
            S.w[i] = 0.012 + Math.random() * 0.012;
            this.sparks.setColorAt(i, _c);
        }
        this.sparks.instanceColor.needsUpdate = true;
        this.sparks.visible = true;
        S.live = SPARKS;
    }

    // A puff: a soft disc that grows from size to size * grow, drifts up and fades.
    puff(x, y, z, color, size = 0.25, life = 0.6, alpha = 0.5, grow = 3, rise = 0.5) {
        const F = this.pf, i = F.next;
        F.next = (i + 1) % PUFFS;
        this.count.puff++;
        F.p[i * 3] = x; F.p[i * 3 + 1] = y; F.p[i * 3 + 2] = z;
        F.life[i] = F.max[i] = life; F.s0[i] = size; F.s1[i] = size * grow; F.rise[i] = rise; F.a[i] = alpha;
        _c.set(color);
        this.pfCol.setXYZW(i, _c.r, _c.g, _c.b, alpha);
        this.pfCol.needsUpdate = true;
        this.puffs.visible = true;
        F.live = PUFFS;
    }

    // Light on the surface round (x, y, z) with normal n: a soft additive disc, gone in
    // a few frames. ring = true: a ring that spreads instead (water).
    glow(x, y, z, nx, ny, nz, color, size = 1.5, life = 0.07, strength = 0.6, ring = false, grow = 1) {
        const G = this.gl, i = G.next;
        G.next = (i + 1) % GLOWS;
        if (ring) this.count.ring++; else this.count.glow++;
        _q.setFromUnitVectors(_z, _d.set(nx, ny, nz));
        G.p[i * 3] = x + nx * 0.03; G.p[i * 3 + 1] = y + ny * 0.03; G.p[i * 3 + 2] = z + nz * 0.03;
        G.q[i * 4] = _q.x; G.q[i * 4 + 1] = _q.y; G.q[i * 4 + 2] = _q.z; G.q[i * 4 + 3] = _q.w;
        G.life[i] = G.max[i] = life; G.s0[i] = size; G.s1[i] = size * grow; G.a[i] = ring ? -strength : strength;
        _c.set(color);
        this.glCol.setXYZW(i, _c.r, _c.g, _c.b, G.a[i]);
        this.glCol.needsUpdate = true;
        this.glows.visible = true;
        G.live = GLOWS;
    }

    decal(i, x, y, z, nx, ny, nz, size, life, seed, r, g, b, grow = 0, kind = 0) {
        const D = this.dc;
        _q.setFromUnitVectors(_z, _d.set(nx, ny, nz));
        // (just off the surface)
        const lift = ny > 0.8 ? 0.02 : 0.012;
        D.pos[i * 3] = x + nx * lift; D.pos[i * 3 + 1] = y + ny * lift; D.pos[i * 3 + 2] = z + nz * lift;
        D.q[i * 4] = _q.x; D.q[i * 4 + 1] = _q.y; D.q[i * 4 + 2] = _q.z; D.q[i * 4 + 3] = _q.w;
        D.size[i] = size; D.grow[i] = grow; D.age[i] = 0; D.life[i] = life; D.on[i] = 1;
        this.dTint.setXYZW(i, r, g, b, 1);
        this.dSeed.setXY(i, seed, kind);
        this.dTint.needsUpdate = true; this.dSeed.needsUpdate = true;
        this.writeDecal(i, size);
        this.decals.visible = true;
        D.live = 1;
    }
    writeDecal(i, size) {
        const D = this.dc;
        _m.compose(_p.set(D.pos[i * 3], D.pos[i * 3 + 1], D.pos[i * 3 + 2]), _q.set(D.q[i * 4], D.q[i * 4 + 1], D.q[i * 4 + 2], D.q[i * 4 + 3]), _s.set(size, size, 1));
        this.decals.setMatrixAt(i, _m);
        this.decals.instanceMatrix.needsUpdate = true;
    }
    // A bullet hole on something that stays where it is. kind: one of HOLE (the mark
    // differs by surface); the tint is what the surface is darkened to.
    hole(x, y, z, nx, ny, nz, size = 0.16, kind = HOLE.concrete, r = 0.1, g = 0.1, b = 0.11) {
        if (MINI) return;       // (round 15: no bullet holes, blood or marks on cars in the Mini edition)
        const D = this.dc, i = D.nextHole;
        D.nextHole = (i + 1) % HOLES;
        this.count.hole++;
        this.lastHole = kind;
        this.decal(i, x, y, z, nx, ny, nz, size, 60, Math.random() * 10, r, g, b, 0, kind);
        // (turned at random, so that two holes side by side are not twins)
        const j = i * 4;
        _q.set(D.q[j], D.q[j + 1], D.q[j + 2], D.q[j + 3]).multiply(_qRoll(Math.random() * 6.283));
        D.q[j] = _q.x; D.q[j + 1] = _q.y; D.q[j + 2] = _q.z; D.q[j + 3] = _q.w;
        this.writeDecal(i, size);
    }
    // Blood on the ground or a wall; grow > 0 makes a pool that spreads to that size.
    blood(x, y, z, nx, ny, nz, size = 0.5, grow = 0) {
        if (MINI) return;       // (round 15: no bullet holes, blood or marks on cars in the Mini edition)
        const D = this.dc, i = HOLES + D.nextBlood;
        D.nextBlood = (D.nextBlood + 1) % BLOOD;
        this.decal(i, x, y, z, nx, ny, nz, size, 70, Math.random() * 10, 0.42, 0.03, 0.04, grow, 0);
    }

    // A mark that moves with a vehicle: local point and normal in the vehicle's frame.
    carMark(vehicle, lx, ly, lz, nx, ny, nz, glass) {
        if (MINI) return;       // (round 15: no bullet holes, blood or marks on cars in the Mini edition)
        const m = this.carMarks[this.nextCar];
        this.nextCar = (this.nextCar + 1) % CARMARKS;
        m.removeFromParent();
        m.material = glass ? this.crackMat : this.holeMat;
        m.position.set(lx + nx * 0.02, ly + ny * 0.02, lz + nz * 0.02);
        m.quaternion.setFromUnitVectors(_z, _d.set(nx, ny, nz));
        m.rotateZ(Math.random() * 6.28);
        m.scale.setScalar(glass ? 0.34 + Math.random() * 0.14 : 0.13);
        m.visible = true;
        vehicle.group.add(m);
    }

    // ------------------------------------------------------------------ frame
    update(dt) {
        if (this.hold) dt = 0;
        const T = this.tr;
        if (this.tracers.visible) {
            let live = 0;
            for (let i = 0; i < TRACERS; i++) if (T.life[i] > 0) { T.life[i] -= dt; this.writeTracer(i); if (T.life[i] > 0) live++; }
            this.tracers.visible = live > 0;
        }
        const F = this.fl;
        if (this.flashes.visible) {
            let live = 0;
            for (let i = 0; i < FLASHES; i++) if (F.life[i] > 0) { F.life[i] -= dt; if (F.life[i] <= 0) { this.flashes.setMatrixAt(i, ZERO); this.flashes.instanceMatrix.needsUpdate = true; } else live++; }
            this.flashes.visible = live > 0;
        }
        const P = this.pt;
        if (P.live) {
            let live = 0;
            const arr = this.parts.instanceMatrix.array;
            for (let i = 0; i < PARTS; i++) {
                const o = i * 16;
                if (P.life[i] <= 0) continue;
                P.life[i] -= dt;
                if (P.life[i] <= 0) { arr[o] = 0; arr[o + 5] = 0; arr[o + 10] = 0; continue; }
                live++;
                const j = i * 3;
                P.v[j + 1] -= P.grav[i] * dt;
                if (P.drag[i] > 0) { const k = Math.max(0, 1 - P.drag[i] * dt); P.v[j] *= k; P.v[j + 1] *= k; P.v[j + 2] *= k; }
                P.p[j] += P.v[j] * dt; P.p[j + 1] += P.v[j + 1] * dt; P.p[j + 2] += P.v[j + 2] * dt;
                const s = P.size[i] * Math.min(1, P.life[i] / P.max[i] * 2);
                arr[o] = s; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
                arr[o + 4] = 0; arr[o + 5] = s * P.long[i]; arr[o + 6] = 0; arr[o + 7] = 0;
                arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = s; arr[o + 11] = 0;
                arr[o + 12] = P.p[j]; arr[o + 13] = P.p[j + 1]; arr[o + 14] = P.p[j + 2]; arr[o + 15] = 1;
            }
            P.live = live;
            this.parts.visible = live > 0;
            this.parts.instanceMatrix.needsUpdate = true;
        }
        const S = this.sp;
        if (S.live) {
            let live = 0;
            for (let i = 0; i < SPARKS; i++) {
                if (S.life[i] <= 0) continue;
                S.life[i] -= dt;
                if (S.life[i] <= 0) { this.sparks.setMatrixAt(i, ZERO); continue; }
                live++;
                const j = i * 3;
                S.v[j + 1] -= 9.8 * dt;
                S.p[j] += S.v[j] * dt; S.p[j + 1] += S.v[j + 1] * dt; S.p[j + 2] += S.v[j + 2] * dt;
                // a streak as long as the last fortieth of a second of flight
                const sp = Math.hypot(S.v[j], S.v[j + 1], S.v[j + 2]) || 1;
                const k = S.life[i] / S.max[i];
                _q.setFromUnitVectors(_z, _d.set(S.v[j] / sp, S.v[j + 1] / sp, S.v[j + 2] / sp));
                _m.compose(_p.set(S.p[j], S.p[j + 1], S.p[j + 2]), _q, _s.set(S.w[i] * (0.4 + k), S.w[i] * (0.4 + k), Math.max(0.03, sp * 0.028 * (0.3 + k))));
                this.sparks.setMatrixAt(i, _m);
            }
            S.live = live;
            this.sparks.visible = live > 0;
            this.sparks.instanceMatrix.needsUpdate = true;
        }
        const U = this.pf;
        if (U.live) {
            let live = 0;
            const arr = this.puffs.instanceMatrix.array;
            for (let i = 0; i < PUFFS; i++) {
                if (U.life[i] <= 0) continue;
                U.life[i] -= dt;
                const o = i * 16;
                if (U.life[i] <= 0) { arr[o] = 0; arr[o + 5] = 0; arr[o + 10] = 0; continue; }
                live++;
                const k = 1 - U.life[i] / U.max[i], j = i * 3;
                U.p[j + 1] += U.rise[i] * dt;
                const s = U.s0[i] + (U.s1[i] - U.s0[i]) * (1 - (1 - k) * (1 - k));
                arr[o] = s; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0; arr[o + 4] = 0; arr[o + 5] = s; arr[o + 6] = 0; arr[o + 7] = 0; arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = s; arr[o + 11] = 0;
                arr[o + 12] = U.p[j]; arr[o + 13] = U.p[j + 1]; arr[o + 14] = U.p[j + 2]; arr[o + 15] = 1;
                this.pfCol.array[i * 4 + 3] = U.a[i] * (1 - k) * Math.min(1, k * 12);
            }
            U.live = live;
            this.puffs.visible = live > 0;
            this.puffs.instanceMatrix.needsUpdate = true; this.pfCol.needsUpdate = true;
        }
        const G = this.gl;
        if (G.live) {
            let live = 0;
            for (let i = 0; i < GLOWS; i++) {
                if (G.life[i] <= 0) continue;
                G.life[i] -= dt;
                if (G.life[i] <= 0) { this.glows.setMatrixAt(i, ZERO); continue; }
                live++;
                const k = 1 - G.life[i] / G.max[i];
                const s = G.s0[i] + (G.s1[i] - G.s0[i]) * k;
                _m.compose(_p.set(G.p[i * 3], G.p[i * 3 + 1], G.p[i * 3 + 2]), _q.set(G.q[i * 4], G.q[i * 4 + 1], G.q[i * 4 + 2], G.q[i * 4 + 3]), _s.set(s, s, 1));
                this.glows.setMatrixAt(i, _m);
                this.glCol.array[i * 4 + 3] = G.a[i] * (1 - k);
            }
            G.live = live;
            this.glows.visible = live > 0;
            this.glows.instanceMatrix.needsUpdate = true; this.glCol.needsUpdate = true;
        }
        const D = this.dc;
        if (D.live) {
            let live = 0, touched = false;
            for (let i = 0; i < HOLES + BLOOD; i++) {
                if (!D.on[i]) continue;
                live++;
                D.age[i] += dt;
                const age = D.age[i], life = D.life[i];
                if (D.grow[i] > 0 && age < 5) this.writeDecal(i, D.size[i] + (D.grow[i] - D.size[i]) * Math.min(1, age / 4));
                if (age > life) { D.on[i] = 0; this.decals.setMatrixAt(i, ZERO); this.decals.instanceMatrix.needsUpdate = true; }
                else if (age > life - 12) { this.dTint.setW(i, (life - age) / 12); touched = true; }
            }
            if (touched) this.dTint.needsUpdate = true;
            D.live = live;
            this.decals.visible = live > 0;
        }
    }

    // A new game: nothing left over from the last one.
    clear() {
        const D = this.dc;
        for (let i = 0; i < HOLES + BLOOD; i++) { D.on[i] = 0; this.decals.setMatrixAt(i, ZERO); }
        this.decals.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < PARTS; i++) { this.pt.life[i] = 0; this.parts.setMatrixAt(i, ZERO); }
        this.parts.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < SPARKS; i++) { this.sp.life[i] = 0; this.sparks.setMatrixAt(i, ZERO); }
        this.sparks.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < PUFFS; i++) { this.pf.life[i] = 0; this.puffs.setMatrixAt(i, ZERO); }
        this.puffs.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < GLOWS; i++) { this.gl.life[i] = 0; this.glows.setMatrixAt(i, ZERO); }
        this.glows.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < TRACERS; i++) { this.tr.life[i] = 0; this.tracers.setMatrixAt(i, ZERO); }
        this.tracers.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < FLASHES; i++) { this.fl.life[i] = 0; this.flashes.setMatrixAt(i, ZERO); }
        this.flashes.instanceMatrix.needsUpdate = true;
        for (const m of this.carMarks) { m.removeFromParent(); m.visible = false; }
        this.tracers.visible = this.flashes.visible = this.parts.visible = this.decals.visible = this.sparks.visible = this.puffs.visible = this.glows.visible = false;
        this.pt.live = 0; this.dc.live = 0; this.sp.live = 0; this.pf.live = 0; this.gl.live = 0;
    }
}

const _roll = new THREE.Matrix4();
function _mRoll(a) { return _roll.makeRotationZ(a); }
const _qr = new THREE.Quaternion();
function _qRoll(a) { return _qr.set(0, 0, Math.sin(a / 2), Math.cos(a / 2)); }

// Plain geometries joined (positions and uvs only).
function mergePlain(list) {
    let n = 0;
    const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
    for (const g of flat) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of flat) { pos.set(g.attributes.position.array, o * 3); uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
}
