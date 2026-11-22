// A tornado: a funnel from the cloud to the ground that wanders along a track, with a
// cloud of debris round its foot. The air within five radii turns round it and is
// drawn in; inside the core it goes up. Cars caught in it are carried round, lifted and
// thrown; street furniture is torn loose; trees go down; people are knocked flat; the
// player on foot is pulled in and hurt. The funnel is one open cylinder bent and
// widened in its vertex shader, the debris is in the shared particle pool.

import * as THREE from 'three';

const R = 22;                 // radius of the core at the ground, metres
const _v = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DEBRIS = { life: 2.6, size0: 1.2, size1: 3.5, r: 0.2, g: 0.17, b: 0.14, alpha: 0.5, drag: 0.3, rise: 4 };
const DUST = { life: 3.5, size0: 5, size1: 15, r: 0.36, g: 0.31, b: 0.26, alpha: 0.3, drag: 0.4, rise: 2.5 };
const BITS = { life: 3, size0: 0.35, size1: 0.35, r: 0.12, g: 0.1, b: 0.09, alpha: 0.9, grav: 7 };

export class Tornado {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        const w = game.world.weather;
        // it comes down some way off, upwind, and passes close by
        const dist = o.dist ?? 230, a = o.from ?? Math.atan2(-w.windX, -w.windZ) + (Math.random() - 0.5) * 0.8;
        this.x = o.x + Math.sin(a) * dist; this.z = o.z + Math.cos(a) * dist;
        const tx = o.x + (Math.random() - 0.5) * (o.miss ?? 50), tz = o.z + (Math.random() - 0.5) * (o.miss ?? 50);
        this.dir = Math.atan2(tx - this.x, tz - this.z);
        this.speed = o.speed ?? 10 + Math.random() * 4;
        this.life = o.life ?? 70;
        this.warn = 14;
        this.k = 0;                   // 0 forming .. 1 full strength
        this.tick = 0; this.hitT = 0; this.sayT = 0;
        this.track = [];              // where it has been
        this.sirenOn = true;
        this.spin = 0;
        this.site = null;
        // (the funnel was built with the game: nothing is compiled when a tornado comes)
        this.mesh = mgr.assets.funnel; this.uniforms = this.mesh.material.uniforms;
    }

    announce() {
        const g = this.game, P = g.playerPos();
        const b = bearing(this.x - P.x, this.z - P.z);
        this.mgr.wx.forecast.warn(`TORNADO WARNING: a funnel cloud ${b} of you. Get away from its path, at right angles to it.`, 10);
        this.mgr.wx.forecast.say(`Tornado warning. A funnel has been seen ${b} of your position, moving ${bearing(Math.sin(this.dir), Math.cos(this.dir))}.`, 9);
        // the storm it hangs from
        const sim = g.world.weather.sim;
        const s = sim.spawn('storm', { x: this.x, z: this.z });
        s.peak = 1; s.r = Math.max(s.r, 1400); s.born = sim.t - s.life * 0.2;
        s.vx = Math.sin(this.dir) * this.speed * 30; s.vz = Math.cos(this.dir) * this.speed * 30;      // metres a game hour
        this.storm = s;
        if (g.audio) g.audio.alert();
    }
    line() { return this.phase === 'aftermath' ? 'Tornado damage: roads closed' : 'TORNADO WARNING'; }
    begin() { this.mesh.visible = true; }

    step(h, game) {
        const mgr = this.mgr, world = game.world;
        this.k = Math.min(1, this.t / 6, Math.max(0, (this.life - this.t) / 6));
        // the track: mostly straight, wandering a little
        this.dir += Math.sin(this.t * 0.37) * 0.12 * h + (Math.random() - 0.5) * 0.25 * h;
        this.x += Math.sin(this.dir) * this.speed * h; this.z += Math.cos(this.dir) * this.speed * h;
        const x = this.x, z = this.z, k = this.k;
        if (k < 0.3) return this.t < this.life;
        const P = game.playerPos();
        this.hitT -= h;
        if (this.hitT <= 0) {
            this.hitT = 0.4;
            // parked cars and traffic in its way wake up as wreckage-to-be
            if ((this.wakeT = (this.wakeT || 0) - 0.4) <= 0 && mgr.wake(x, z, 1.5 * R, 1, this).length) this.wakeT = mgr.rate > 4 ? 0 : 0.8;
            mgr.breakProps(x, z, 1.8 * R, 450, 3, (dx, dz, out) => { const d = Math.hypot(dx, dz) || 1; out.set(-dz / d * 16 - dx / d * 4, 6, dx / d * 16 - dz / d * 4); }, this);
            mgr.treesNear(x, z, 1.35 * R, (e) => { if (Math.random() < 0.75) mgr.fell(e, 200 + Math.random() * 120, false, this); });
            mgr.people(x, z, 1.9 * R, true, Math.cos(this.dir) * 6, -Math.sin(this.dir) * 6, this);
            mgr.people(x, z, 7 * R, false);
            mgr.damageBuildings(x, world.groundAt(x, z) + 8, z, 1.6 * R, 3e6 * k, 'wind', this);
            this.track.push({ x, z, d: Math.hypot(x - P.x, z - P.z) });
            mgr.fire.scour(x, z, 1.25 * R, 0.85);
        }
        return this.t < this.life;
    }

    // The wind round it, on everything that moves. In the frame's own time (the vehicles'
    // physics runs in it), whatever speed the disaster itself is run at.
    forces(dt, game) {
        const mgr = this.mgr, x = this.x, z = this.z, k = this.k;
        // everything with physics: carried round, drawn in, lifted in the core
        mgr.vehiclesNear(x, z, 5 * R, (v, dx, dz) => {
            const d = Math.hypot(dx, dz) || 0.1, nx = dx / d, nz = dz / d, s = sstep(5 * R, 1.2 * R, d) * k;
            const vt = 34 * s, vr = -13 * s, f = Math.min(1, 1.7 * s * dt);
            v.vel.x += ((-nz * vt + nx * vr) - v.vel.x) * f; v.vel.z += ((nx * vt + nz * vr) - v.vel.z) * f;
            if (d < 1.7 * R) { v.vel.y = Math.min(17, v.vel.y + 30 * s * dt); if (v.angVel) v.angVel.set(v.angVel.x + (Math.random() - 0.5) * 5 * dt, v.angVel.y + 2.5 * dt, v.angVel.z + (Math.random() - 0.5) * 5 * dt); v.awake = true; if (v.npcBrake) v.controls.handbrake = 0; }
        });
        // what it has hold of is battered: a blow to each car in the core about once a second
        // (one car a frame: a dented body is work)
        mgr.vehiclesNear(x, z, 1.6 * R, (v, dx, dz) => {
            if ((v.torHit && this.spin - v.torHit < 1.5) || v.torHits >= 2) return;      // (two blows a car: the first is the costly one)
            if (!mgr.hitCar(v, 7 + Math.random() * 7, -dz, dx, this, Math.random())) return;
            v.torHit = this.spin; v.torHits = (v.torHits || 0) + 1;
            if (v === game.vehicle) mgr.hurtPlayer(14, this);
        });
        // the player on foot
        if (game.mode === 'foot') {
            const pl = game.player, dx = pl.pos.x - x, dz = pl.pos.z - z, d = Math.hypot(dx, dz) || 0.1;
            if (d < 4.5 * R) {
                const s = sstep(4.5 * R, R, d) * k, nx = dx / d, nz = dz / d;
                pl.pos.x += (-nz * 9 - nx * 7) * s * dt; pl.pos.z += (nx * 9 - nz * 7) * s * dt;
                if (d < 1.5 * R && !(this.plHit > this.spin - 1.6)) { this.plHit = this.spin; pl.knock = 2.4; pl.vel.set(-nz * 9, 8, nx * 9); pl.onGround = false; mgr.hurtPlayer(28, this); }
            }
        }
    }

    frame(dt, game, st) {
        const world = game.world, u = this.uniforms, cam = game.camera.position;
        const gy = world.groundAt(this.x, this.z);
        u.uBase.value.set(this.x, gy - 2, this.z);
        this.spin += dt;
        u.uTime.value = this.spin;
        u.uK.value = this.phase === 'active' ? this.k : 0;
        u.uLight.value = (1 - world.sky.night * 0.85) * (1 - 0.4 * world.weather.overcast);
        this.mesh.visible = this.phase === 'active' && this.k > 0.01;
        if (this.phase === 'active' && this.k >= 0.3) this.forces(dt, game);
        const d = Math.hypot(this.x - cam.x, this.z - cam.z);
        if (this.phase !== 'active') { if (this.phase === 'warning') st.tornado = { d: 900, pan: game.wx.panOf(this.x, this.z) }; return; }
        st.tornado = { d, pan: game.wx.panOf(this.x, this.z), x: this.x, z: this.z };
        st.debrisExtra = Math.max(st.debrisExtra, sstep(250, 60, d));
        if (d < 5 * R && game.rig) game.rig.addShake(dt * 2.5 * sstep(5 * R, R, d));
        // the debris cloud round its foot (fewer bits when it is far away)
        const fx = this.mgr.fx;
        this.emit = (this.emit || 0) + fx.cap * 0.3 * dt * this.k * (d < 500 ? 1 : 0.4);      // (the pool's worth of bits every three seconds)
        const n = Math.floor(this.emit);
        this.emit -= n;
        for (let i = 0; i < n; i++) {
            const a = Math.random() * 6.283, r = R * (0.3 + Math.random() * 2.2), c = Math.cos(a), s = Math.sin(a);
            const px = this.x + c * r, pz = this.z + s * r, vt = 26 * R / Math.max(R * 0.7, r);
            const kind = i % 4 === 0 ? DUST : i % 4 === 3 ? BITS : DEBRIS;
            fx.spawn(px, gy + Math.random() * (kind === DUST ? 10 : 34), pz, -s * vt - c * 5, kind === BITS ? 6 + Math.random() * 10 : 4 + Math.random() * 7, c * vt - s * 5, kind);
        }
        this.sayT -= dt;
        if (this.sayT <= 0 && d < 400) { this.sayT = 6; this.mgr.wx.forecast.warn(`TORNADO ${Math.round(d / 10) * 10} m ${bearing(this.x - cam.x, this.z - cam.z)} of you`, 5); }
    }
    // (for weather.at: how much a creature at a place should fear it)
    dangerAt(x, z) { if (this.phase !== 'active') return 0; const d = Math.hypot(x - this.x, z - this.z); return d < 8 * R ? 1 : d < 30 * R ? 0.5 : 0; }
    blip(out) { if (this.phase !== 'done') out.push({ x: this.x, z: this.z, color: '#ff2a2a', size: 6, edge: true }); }

    // It lifts; the services close the roads where it came nearest.
    settle() {
        this.mesh.visible = false;
        this.sirenOn = false;
        if (this.storm) this.storm.life = Math.min(this.storm.life, this.game.world.weather.sim.t - this.storm.born + 1.5);
        let best = null;
        for (const p of this.track) if (!best || p.d < best.d) best = p;
        if (best && (this.harm.cars || this.harm.props || this.harm.trees)) {
            this.site = this.mgr.response.open(best.x, best.z, 60, 70, { max: 6 });
            this.mgr.wx.forecast.say('The tornado has lifted. Roads round the damage are closed while crews clear up.', 8);
        }
    }
    after(h) { return this.t < (this.site ? 70 : 8); }
    end() {
        this.mesh.visible = false;
        if (this.site) this.mgr.response.close(this.site);
    }
}

// The funnel: made once when the game starts, hidden until a tornado needs it.
export function buildFunnel(scene) {
        const geo = new THREE.CylinderGeometry(1, 1, 1, 28, 30, true);
        const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
            uBase: { value: new THREE.Vector3() }, uTime: { value: 0 }, uK: { value: 0 }, uLight: { value: 1 }, uR: { value: R }, uH: { value: 310 },
        }]);
        const mat = new THREE.ShaderMaterial({
            uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
            vertexShader: /* glsl */`
                uniform vec3 uBase; uniform float uTime; uniform float uK; uniform float uR; uniform float uH;
                varying float vU; varying float vA; varying vec3 vN; varying vec3 vV;
                #include <fog_pars_vertex>
                void main() {
                    float u = position.y + 0.5;
                    // narrow at the ground, opening into the cloud; shorter while it forms
                    float top = 1.0 - uK;
                    float uu = mix(u, max(u, top * 0.92), 1.0);
                    float rad = uR * (0.42 + 4.6 * pow(uu, 1.8)) * (0.35 + 0.65 * uK);
                    vec2 ring = normalize(position.xz);
                    vec3 p = vec3(ring.x * rad, uu * uH, ring.y * rad);
                    // the rope bends
                    float bend = uu * (1.0 - uu) * 4.0;
                    p.x += sin(uu * 5.0 + uTime * 0.7) * 16.0 * bend + sin(uu * 13.0 - uTime * 1.9) * 2.5 * bend;
                    p.z += cos(uu * 4.0 + uTime * 0.55) * 16.0 * bend;
                    vU = uu; vA = atan(position.z, position.x);
                    vec4 wp = vec4(uBase + p, 1.0);
                    vN = normalize(vec3(ring.x, -0.35, ring.y));
                    vV = normalize(cameraPosition - wp.xyz);
                    vec4 mvPosition = viewMatrix * wp;
                    gl_Position = projectionMatrix * mvPosition;
                    #include <fog_vertex>
                }`,
            fragmentShader: /* glsl */`
                uniform float uTime; uniform float uK; uniform float uLight;
                varying float vU; varying float vA; varying vec3 vN; varying vec3 vV;
                #include <fog_pars_fragment>
                float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
                float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
                void main() {
                    // bands of cloud winding round and upwards
                    float a = vA + uTime * (3.2 - 2.0 * vU);
                    float n = vn(vec2(cos(a) * 2.6 + 7.0, vU * 16.0 - uTime * 1.1 + sin(a) * 2.6)) * 0.6 + vn(vec2(sin(a) * 6.0, vU * 40.0 - uTime * 2.4 + cos(a) * 6.0)) * 0.4;
                    float facing = abs(dot(normalize(vN), normalize(vV)));
                    float alpha = (0.72 + 0.28 * n) * smoothstep(0.02, 0.5, facing) * smoothstep(1.0, 0.8, vU) * (0.5 + 0.5 * smoothstep(0.0, 0.25, uK));
                    alpha *= gl_FrontFacing ? 0.95 : 0.6;
                    if (alpha < 0.01) discard;
                    vec3 col = mix(vec3(0.06, 0.057, 0.055), vec3(0.36, 0.35, 0.345), n * (0.35 + 0.65 * vU)) * (0.15 + 0.85 * uLight);
                    gl_FragColor = vec4(col, alpha);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                    #include <fog_fragment>
                }`,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
        scene.add(mesh);
        return mesh;
}


const NAMES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
// The compass direction of a vector (north is -z, east +x).
export function bearing(dx, dz) {
    const a = Math.atan2(dx, -dz);
    return NAMES[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}
void _v;
