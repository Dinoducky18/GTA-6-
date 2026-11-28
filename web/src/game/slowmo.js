// Slow-motion moments: when something big happens near the player (a car blown up, a big
// crash at speed, a jump, the last enemy of a fight going down, a blast that catches several
// things, a long fall, a vault door blown on a loud heist, the getaway car breaking through a
// road block) the whole world slows to about a quarter of its speed for two or three seconds,
// with a camera of its own, a colour grade, a trail of motion blur, muffled and lowered sound,
// black bars and the HUD dimmed. Then everything eases back.
//
// How the world slows: game.frame() multiplies its frame time by tick()'s answer (one
// commented line in game.js), the same place as the tests' game.timeScale. Physics, ragdolls,
// debris, particles, the AI and the timers all run on that time, so they slow together. The
// input is read every frame as before; only the world's clock is slower.
//
//   game.slowmo.event(kind, pos, o)   something happened (the hooks call this): starts a moment
//                                     if the rules allow it; returns true, or the reason it did not
//   game.slowmo.tick(realDt)          once a frame, before the world: the time scale (1 when idle)
//   game.slowmo.camera(cam)           after the camera rig: the moment's camera, blended in
//   game.slowmo.afterDraw()           after the frame is drawn: the motion-blur trail
//   game.slowmo.grade(f)              the frame pipeline's numbers (world/pbr/post.js): the look
//   game.slowmo.skip()                any key ends a moment early
//   game.slowmo.on / .scale / .kind / .fired / .last
//
// Rules so it never annoys: a cool-down between moments (Rare 45 s, Normal 20 s, Often 12 s),
// never while a menu, the phone, a call, a cut-scene or a race's last gates are up, and only
// when the thing is near (45 m) and on screen. Settings: "Slow-motion moments" Off / Rare /
// Normal / Often (Rare only keeps the biggest moments). Nothing runs while no moment is on
// but a few comparisons a frame.
//
// Focus (optional, the player's own): hold the middle mouse button while aiming on foot and
// the world slows to 40 % for as long as the focus meter lasts (5 s; it fills again in 15 s).

import * as THREE from 'three';

// ---------------------------------------------------------------------- the kinds of moment
// secs: how long it lasts (real seconds); scale: the world's speed at the deepest point;
// cam: 'orbit' (round the place) or 'side' (beside a moving vehicle); r, h: the camera's distance
// and height; arc: how far it turns (radians); big: kept on the Rare setting.
export const KINDS = {
    carBlast: { secs: 2.6, scale: 0.22, cam: 'orbit', r: 10, h: 3.2, arc: 0.85, big: true, near: 45 },
    blast: { secs: 2.4, scale: 0.25, cam: 'orbit', r: 11, h: 3.8, arc: 0.8, near: 45 },
    crash: { secs: 2.0, scale: 0.25, cam: 'side', r: 7, h: 1.4, arc: 0.4, near: 0 },
    jump: { secs: 2.2, scale: 0.25, cam: 'side', r: 8, h: 0.8, arc: 0.45, near: 0 },
    lastEnemy: { secs: 1.8, scale: 0.28, cam: 'orbit', r: 5, h: 1.8, arc: 0.7, big: true, near: 45 },
    fall: { secs: 1.6, scale: 0.3, cam: 'orbit', r: 5.5, h: 2.6, arc: 0.6, near: 0 },
    vault: { secs: 2.6, scale: 0.25, cam: 'orbit', r: 7, h: 2.2, arc: 0.7, big: true, near: 45 },
    roadblock: { secs: 2.2, scale: 0.25, cam: 'side', r: 8, h: 1.6, arc: 0.45, big: true, near: 0 },
};
export const LEVELS = ['off', 'rare', 'normal', 'often'];
const COOL = { rare: 45, normal: 20, often: 12 };
const IN = 0.3, OUT = 0.45;                  // easing in and out, real seconds
// keys that move or steer: holding or pressing them does not end a moment (a jump is steered in the air)
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'ControlLeft', 'ControlRight']);
const FOCUS = { scale: 0.4, drain: 5, fill: 15 };

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
const _rp = new THREE.Vector3(), _rq = new THREE.Quaternion();

// A point inside a wall, a building or a solid thing (the colliders of the world), at camera height.
export function insideSolid(world, x, y, z, pad = 0.25) {
    const cols = world && world.colliders;
    if (!cols) return false;
    const list = cols.query(x, z, 1 + pad);
    for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!c.alive || c.y1 < y - pad || c.y0 > y + pad || c.breakable || c.parked) continue;
        if (c.y1 - c.y0 < 1.2) continue;           // a kerb, a bench, a low wall: the camera may stand over it
        if (c.type === 1) { if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true; continue; }
        if (c.type === 2) { const dx = x - c.x, dz = z - c.z; const lx = dx * c.cos + dz * c.sin, lz = -dx * c.sin + dz * c.cos; if (Math.abs(lx) < c.hx + pad && Math.abs(lz) < c.hz + pad) return true; continue; }
        if (Math.abs(x - c.x) < c.hx + pad && Math.abs(z - c.z) < c.hz + pad) return true;
    }
    return false;
}

export class SlowMo {
    constructor(game) {
        this.game = game;
        this.on = false;
        this.scale = 1;
        this.kind = null;
        this.t = 0; this.secs = 0;
        this.w = 0;                       // how far in the moment's effects are (0..1)
        this.clock = 0;                   // real seconds since the game started (the cool-down's clock)
        this.endedAt = -1e9;
        this.fired = {};                  // how many moments of each kind (the tests read it)
        this.last = null;                 // { kind, ok, why } of the last event offered
        this.skipped = 0;
        this.focus = { meter: 1, on: false, held: false };
        this.watch = { speed: 0, speedT: 0, hist: new Float32Array(8), histT: new Float32Array(8), hi: 0, air: false, fall: false, foes: 0, foeKills: 0, hostiles: 0, hostileN: 0, lastFoe: null };
        this.cam = { have: false, pos: new THREE.Vector3(), F: new THREE.Vector3(), a0: 0, sign: 1, r: 8, h: 2, target: null, fov: 62, inside: 0, blocked: 0 };
        this.stats = { frames: 0, insideFrames: 0, blockedFrames: 0 };
        if (typeof window !== 'undefined') {
            window.addEventListener('keydown', (e) => { if (this.on && !e.repeat && !MOVE_KEYS.has(e.code)) this.skip(); });
            window.addEventListener('mousedown', (e) => { if (e.button === 1) { this.focus.held = true; } });
            window.addEventListener('mouseup', (e) => { if (e.button === 1) this.focus.held = false; });
            window.addEventListener('blur', () => { this.focus.held = false; });
        }
    }
    level() { const v = this.game.settings && this.game.settings.slowmo; return LEVELS.includes(v) ? v : 'normal'; }

    // ------------------------------------------------------------------ the rules
    // Why a moment of `kind` at `pos` may not start now ('' when it may).
    refusal(kind, pos, o = {}) {
        const g = this.game, K = KINDS[kind];
        if (!K) return 'unknown';
        const lv = this.level();
        if (lv === 'off') return 'off';
        if (lv === 'rare' && !K.big && !(kind === 'blast' && (o.caught || 0) >= 4)) return 'rare';
        if (g.state !== 'playing') return 'menu';
        if (this.on) return 'busy';
        if (this.clock - this.endedAt < COOL[lv]) return 'cooldown';
        const ph = g.phone;
        if (ph && (ph.isOpen || ph.callT > 0)) return 'phone';
        if (g.roster && g.roster.wheel && g.roster.wheel.open) return 'menu';
        const M = g.missions, m = M && M.current, ty = m && m.o && m.o.def ? m.o.def.type : '';
        if (ty === 'scene' || ty === 'brief4' || ty === 'cut' || (g.four && g.four.sceneOn) || (g.ui && g.ui.cinema)) return 'scene';
        const A = g.activities, c = A && A.current;
        if (c && c.race && Array.isArray(c.race.checkpoints) && c.idx >= c.race.checkpoints.length - 2) return 'race';
        if (kind === 'blast' && (o.caught || 0) < (lv === 'often' ? 1 : 2)) return 'small';
        if (kind === 'carBlast' && !o.byPlayer && !(pos && this.dist(pos) < 25)) return 'not yours';
        if (pos && K.near && this.dist(pos) > K.near) return 'far';
        if (pos && !this.onScreen(pos)) return 'off screen';
        return '';
    }
    dist(p) { const P = this.game.playerPos(); return Math.hypot(p.x - P.x, (p.y ?? P.y) - P.y, p.z - P.z); }
    onScreen(p) {
        const cam = this.game.camera;
        _v.set(p.x, (p.y ?? 0) + 0.5, p.z).project(cam);
        return _v.z > -1 && _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
    }

    // Something happened. o: { byPlayer, caught (things in a blast), vehicle (to follow) }
    event(kind, pos, o = {}) {
        const why = this.refusal(kind, pos, o);
        this.last = { kind, ok: !why, why };
        if (why) return why;
        this.start(kind, pos, o);
        return true;
    }

    start(kind, pos, o = {}) {
        const g = this.game, K = KINDS[kind];
        this.on = true; this.kind = kind; this.t = 0; this.secs = K.secs; this.K = K;
        this.fired[kind] = (this.fired[kind] || 0) + 1;
        this.planCamera(K, pos, o);
        const P = g.playerPos(); this.lastP = { x: P.x, y: P.y, z: P.z };
        this.effects(true);
        void g;
    }
    // A key: the moment eases out now.
    skip() {
        if (!this.on) return false;
        this.skipped++;
        if (this.t < this.secs - OUT * 0.6) { const w = this.w; this.secs = this.t + OUT * 0.6; this.skipW = w; }
        return true;
    }
    end() {
        this.on = false; this.kind = null; this.scale = 1; this.w = 0; this.skipW = 0;
        this.endedAt = this.clock;
        this.cam.have = false; this.cam.target = null;
        this.effects(false);
    }

    // ------------------------------------------------------------------ every frame
    // realDt: the frame's real length (seconds, at most 0.2). Returns the world's time scale.
    tick(realDt) {
        const rdt = Math.min(0.2, Math.max(0, realDt || 0));
        this.clock += rdt;
        const g = this.game;
        let s = 1;
        if (this.on) {
            this.t += rdt;
            const left = this.secs - this.t;
            const out = this.skipW ? OUT * 0.6 : OUT;
            this.w = Math.min(smooth(this.t / IN), this.skipW ? smooth(left / out) * this.skipW : smooth(left / out));
            s = 1 - (1 - this.K.scale) * this.w;
            if (this.t >= this.secs || g.state !== 'playing') this.end();
            else this.effects(true);
            // (a menu or the phone in the middle of a moment ends it at once)
            if (this.on && g.phone && g.phone.isOpen) this.end();
            // (and so does a jump of the player across the map: a switch of character, a door into a shop, a mission's skip)
            if (this.on) {
                const P = g.playerPos(), L = this.lastP;
                if (L && Math.hypot(P.x - L.x, P.y - L.y, P.z - L.z) > 25) this.end();
                else if (L) { L.x = P.x; L.y = P.y; L.z = P.z; }
            }
        } else if (g.state === 'playing') this.look();
        // focus: the player's own, while aiming
        s = Math.min(s, this.focusTick(rdt));
        this.scale = this.on ? s : (this.focus.on ? s : 1);
        return this.scale;
    }

    focusTick(rdt) {
        const g = this.game, F = this.focus, W = g.weapons;
        const aiming = g.state === 'playing' && g.mode === 'foot' && W && W.aim > 0.5 && !W.down;
        // (an empty meter: not again until the button is let go or it has filled a quarter)
        if (F.meter <= 0.02) F.empty = true; else if (!F.held || F.meter > 0.25) F.empty = false;
        const want = aiming && F.held && !F.empty && !this.on;
        if (want) F.meter = Math.max(0, F.meter - rdt / FOCUS.drain); else F.meter = Math.min(1, F.meter + rdt / FOCUS.fill);
        if (want !== F.on) { F.on = want; this.focusHud(aiming); }
        if (aiming !== !!F.shownAim || (F.on && ((F.tick = (F.tick || 0) + 1) & 7) === 0)) { F.shownAim = aiming; this.focusHud(aiming); }
        return F.on ? FOCUS.scale : 1;
    }
    focusHud(aiming) {
        if (typeof document === 'undefined') return;
        let el = this.focusEl;
        if (!el) {
            const hud = document.getElementById('hud');
            if (!hud) return;
            el = this.focusEl = document.createElement('div');
            el.id = 'focusmeter';
            el.innerHTML = '<span>FOCUS</span><i><b></b></i><em>hold the middle mouse button</em>';
            hud.appendChild(el);
            injectStyle();
        }
        const F = this.focus;
        el.classList.toggle('hidden', !aiming);
        el.classList.toggle('on', F.on);
        el.querySelector('b').style.width = `${Math.round(F.meter * 100)}%`;
    }

    // ------------------------------------------------------------------ what is watched (no hook needed)
    // The player's car (a crash, a jump), the player on foot (a long fall), the fights (the last
    // enemy) and the road blocks: a few numbers compared a frame.
    look() {
        const g = this.game, W = this.watch, v = g.mode === 'drive' ? g.vehicle : null;
        const lv = this.level();
        if (lv === 'off') return;
        const ready = this.clock - this.endedAt >= COOL[lv];
        // the car: its speed a few frames back (a crash is a big loss of speed in a fraction of a second)
        if (v && (v.type === 'car' || v.type === 'bike')) {
            const sp = Math.abs(v.speed || 0), now = g.realTime || 0;
            W.hist[W.hi] = sp; W.histT[W.hi] = now; W.hi = (W.hi + 1) & 7;
            if (ready) {
                let top = 0;
                for (let i = 0; i < 8; i++) if (now - W.histT[i] < 0.3 && W.hist[i] > top) top = W.hist[i];
                if (top > 22 && top - sp > 14) { this.event('crash', v.group.position, { vehicle: v }); W.hist.fill(0); }
                // a jump: off the ground for half a second at speed, well above it
                const p = v.group.position;
                const air = (v.airTime || 0) > 0.45 && sp > 14 && p.y - g.world.groundAt(p.x, p.z, p.y + 1) > 1.4;
                if (air && !W.air) this.event('jump', p, { vehicle: v });
                W.air = air;
            }
        } else { W.air = false; }
        if (!ready) return;
        // a long fall on foot (about eight metres): it ends in a heap
        const P = g.player;
        if (g.mode === 'foot' && P && P.vel && !P.onGround && !P.swimming) {
            const fall = P.vel.y < -13;
            if (fall && !W.fall) this.event('fall', P.pos, {});
            W.fall = fall;
        } else W.fall = false;
        // the last of a fight: the crew jobs' police and guards (crew4/foes.js), the missions' hostiles
        const F = g.four && g.four.foes;
        if (F && F.list) {
            const n = F.alive(), k = F.stats ? F.stats.killed : 0;
            if (n === 0 && W.foes > 0 && k - W.foeKills >= 3 && !(g.four.wavesPending && g.four.wavesPending())) {
                const d = F.list.find((f) => !f.alive && f.deadT < 0.5) || F.list[F.list.length - 1];
                if (d) this.event('lastEnemy', { x: d.x, y: d.y, z: d.z }, {});
            }
            if (n > 0 && W.foes === 0) W.foeKills = k;
            W.foes = n;
        }
        const H = g.missions && g.missions.hostiles;
        if (H && H.list) {
            const n = H.alive();
            if (n === 0 && W.hostiles > 0 && H.list.length >= 3) {
                const d = H.list.find((h) => h.dead && h.p) || null;
                if (d) this.event('lastEnemy', { x: d.p.x, y: d.p.y || g.world.groundAt(d.p.x, d.p.z), z: d.p.z }, {});
            }
            W.hostiles = n;
        }
        // through a road block at speed (crime/response.js puts two patrol cars across the road)
        const R = g.crimes && g.crimes.response;
        if (v && R && R.blocks && R.blocks.length && (v.speed || 0) > 15) {
            const p = v.group.position;
            for (const b of R.blocks) {
                if (b.slowmo || Math.hypot(p.x - b.x, p.z - b.z) > 9) continue;
                b.slowmo = true;
                this.event('roadblock', p, { vehicle: v });
                break;
            }
        }
    }

    // ------------------------------------------------------------------ the camera
    // Where the camera goes: round the place (or beside the car), at a distance that keeps
    // it out of the buildings (a sight line from the action to the camera), turning the way
    // that stays clear.
    planCamera(K, pos, o) {
        const g = this.game, C = this.cam, cam = g.camera, w = g.world;
        C.target = o.vehicle || null;
        const F = C.F;
        if (C.target) F.copy(C.target.group.position); else F.set(pos.x, pos.y ?? w.groundAt(pos.x, pos.z), pos.z);
        F.y += K.cam === 'side' ? 0.8 : 1.2;
        let a0 = Math.atan2(cam.position.x - F.x, cam.position.z - F.z);
        if (K.cam === 'side' && C.target && C.target.vel) {
            const vx = C.target.vel.x, vz = C.target.vel.z, l = Math.hypot(vx, vz);
            if (l > 1) {
                // the side of the car nearer the camera, a little ahead of it
                const sx = -vz / l, sz = vx / l, side = (cam.position.x - F.x) * sx + (cam.position.z - F.z) * sz >= 0 ? 1 : -1;
                a0 = Math.atan2(sx * side + vx / l * 0.45, sz * side + vz / l * 0.45);
            }
        }
        C.r = K.r; C.h = K.h; C.a0 = a0;
        // which way to turn: the one whose points are clearer
        let best = -1, sign = 1;
        for (const sg of [1, -1]) {
            let sc = 0;
            for (let k = 0; k <= 4; k++) { const a = a0 + sg * K.arc * k / 4; this.want(a, _w); sc += this.clear(_w); }
            if (sc > best) { best = sc; sign = sg; }
        }
        C.sign = sign;
        C.fov = cam.fov;
        C.have = false;
        C.inside = 0; C.blocked = 0;
    }
    // the camera's wanted place at angle a (before the walls are taken into account)
    want(a, out) {
        const C = this.cam, F = C.F;
        return out.set(F.x + Math.sin(a) * C.r, F.y + C.h, F.z + Math.cos(a) * C.r);
    }
    // how much of the way from the action to point W is clear (1: all of it)
    clear(W) {
        const F = this.cam.F, cols = this.game.world.colliders;
        return cols ? cols.raycast(F.x, F.y, F.z, W.x, W.y, W.z, 1.5) : 1;
    }
    // W pulled in to what is clear, above the ground, never inside a wall
    fit(W) {
        const F = this.cam.F, w = this.game.world;
        const t = this.clear(W);
        if (t < 1) { const len = Math.hypot(W.x - F.x, W.z - F.z) || 1; W.lerpVectors(F, W, Math.max(0.12, t - 0.6 / len)); }
        const gy = w.groundAt(W.x, W.z, W.y + 2) + 0.5;
        if (W.y < gy) W.y = gy;
        for (let k = 0; k < 4 && insideSolid(w, W.x, W.y, W.z); k++) W.lerpVectors(F, W, 0.7);
        return !insideSolid(w, W.x, W.y, W.z);
    }

    // After the rig has placed the camera: the moment's camera, blended over it.
    camera(cam) {
        if (!this.on) return;
        const C = this.cam, K = this.K, g = this.game;
        if (C.target && C.target.group) { const p = C.target.group.position; C.F.set(p.x, p.y + 0.8, p.z); }
        const k = Math.min(1, this.t / this.secs);
        const a = C.a0 + C.sign * K.arc * smooth(k);
        this.want(a, _w);
        const ok = this.fit(_w);
        const rdt = Math.min(0.2, g.rawDt || 0.016);
        if (!C.have) { C.pos.copy(_w); C.have = true; } else C.pos.lerp(_w, 1 - Math.exp(-10 * rdt));
        if (!ok || insideSolid(g.world, C.pos.x, C.pos.y, C.pos.z)) C.pos.copy(_w);
        const wc = Math.min(1, this.w * 1.15);
        _rp.copy(cam.position); _rq.copy(cam.quaternion);
        cam.position.lerpVectors(_rp, C.pos, ok ? wc : 0);
        // (half way between the rig's camera and this one may be inside a corner: the nearer end then)
        if (insideSolid(g.world, cam.position.x, cam.position.y, cam.position.z)) cam.position.copy(wc > 0.5 && ok ? C.pos : _rp);
        _m.lookAt(C.pos, C.F, _up);
        _q.setFromRotationMatrix(_m);
        cam.quaternion.slerpQuaternions(_rq, _q, ok ? wc : 0);
        // a slight zoom
        const fov = cam.fov * (1 - 0.12 * wc);
        if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
        // (for the tests: the camera inside a solid, the action hidden from it)
        this.stats.frames++;
        if (insideSolid(g.world, cam.position.x, cam.position.y, cam.position.z)) this.stats.insideFrames++;
        if (wc > 0.9 && this.clear(cam.position) < 0.97) this.stats.blockedFrames++;
    }

    // ------------------------------------------------------------------ the look and the sound
    // The frame pipeline's numbers (world/pbr/post.js fill()): a stronger vignette, colour
    // fringes, grain, a cooler and paler grade with warm highlights.
    grade(f) {
        const w = this.w;
        if (!(w > 0.001) || !f) return;
        f.vignette += 0.3 * w;
        f.aberration += 0.0045 * w;
        f.grain = Math.max(f.grain || 0, 0.05 * w);
        if (f.look) { f.look.overcast = Math.min(1, (f.look.overcast || 0) + 0.55 * w); f.look.sunset = (f.look.sunset || 0) + 0.35 * w; }
    }

    effects(on) {
        if (typeof document === 'undefined') return;
        const g = this.game;
        if (!this.fx) {
            if (!on) return;
            injectStyle();
            const view = g.canvas || document.getElementById('view');
            const blur = document.createElement('canvas');
            blur.id = 'slowmoblur';
            const bars = document.createElement('div');
            bars.id = 'slowmobars';
            bars.innerHTML = '<i></i><i></i>';
            if (view && view.parentNode) { view.parentNode.insertBefore(blur, view.nextSibling); view.parentNode.insertBefore(bars, blur.nextSibling); }
            this.fx = { view, blur, ctx: null, bars, hud: document.getElementById('hud'), first: true, lp: null };
        }
        const X = this.fx, w = on ? this.w : 0;
        // black bars, the HUD dimmed
        X.bars.style.setProperty('--k', w.toFixed(3));
        X.bars.classList.toggle('on', on);
        // (a filter, not the opacity: the HUD's fade-in animation holds its opacity)
        if (X.hud) X.hud.style.filter = on ? `opacity(${(1 - 0.65 * w).toFixed(3)})` : '';
        document.body.classList.toggle('slowmo', on);
        // the motion-blur trail (not on Very low: the copy of the frame costs there)
        const trail = on && g.settings.motionFx !== false && !(g.quality && g.quality.name === 'verylow') && !g.noDraw;
        X.blur.style.opacity = trail ? (0.5 * w).toFixed(3) : '0';
        X.blur.style.display = trail ? 'block' : 'none';
        if (!on) X.first = true;
        this.audioFx(on);
    }
    // After the frame is drawn: the trail keeps a fading copy of the last frames.
    afterDraw() {
        const X = this.fx;
        if (!this.on || !X || X.blur.style.display === 'none' || !X.view) return;
        const vw = X.view.width, vh = X.view.height, bw = Math.max(16, vw >> 1), bh = Math.max(16, vh >> 1);
        if (X.blur.width !== bw || X.blur.height !== bh) { X.blur.width = bw; X.blur.height = bh; X.ctx = null; X.first = true; }
        if (!X.ctx) X.ctx = X.blur.getContext('2d', { alpha: false });
        if (!X.ctx) return;
        try { X.ctx.globalAlpha = X.first ? 1 : 0.45; X.ctx.drawImage(X.view, 0, 0, bw, bh); X.first = false; } catch (e) { X.blur.style.display = 'none'; }
    }

    // The sound: a low-pass on everything (the world muffled), the new sounds played lower and
    // slower, a deep thump going in and a breath of air coming out.
    audioFx(on) {
        const A = this.game.audio, ctx = A && A.ctx;
        if (!ctx || !A.master || !A.dcBlock) return;
        const X = this.fx;
        if (on && !X.lp) {
            try {
                const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 0.6;
                A.master.disconnect(A.dcBlock); A.master.connect(lp); lp.connect(A.dcBlock);
                X.lp = lp;
                patchPitch(ctx, this);
                if (A.burst) { A.burst(0.5, 120, 1.4, 'lowpass', 0.8); A.burst(0.25, 900, 0.9, 'bandpass', 0.6); }
            } catch (e) { X.lp = null; }
        }
        if (X.lp) {
            const w = on ? this.w : 0;
            X.lp.frequency.setTargetAtTime(18000 * Math.pow(650 / 18000, w), ctx.currentTime, 0.05);
            if (!on) {
                const lp = X.lp; X.lp = null;
                if (A.burst) A.burst(0.18, 2400, 0.6, 'highpass', 0.5);
                try { A.master.disconnect(lp); lp.disconnect(); A.master.connect(A.dcBlock); } catch (e) { try { A.master.connect(A.dcBlock); } catch (e2) { /* the chain is the audio's */ } }
            }
        }
        this.pitch = on ? this.w : 0;
    }
}

// New one-shot sounds started during a moment play lower (detune: on top of whatever the
// sound itself does with its speed and pitch); long sounds (music, loops) are left alone.
function patchPitch(ctx, S) {
    if (ctx._slowmoPatched) return;
    ctx._slowmoPatched = true;
    const mk = ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource = function () {
        const src = mk();
        const st = src.start.bind(src);
        src.start = function (...a) {
            try { if (S.pitch > 0.05 && src.detune && src.buffer && src.buffer.duration < 5 && !src.loop) src.detune.value -= 700 * S.pitch; } catch (e) { /* played as it is */ }
            return st(...a);
        };
        return src;
    };
}

let styled = false;
function injectStyle() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    const s = document.createElement('style');
    s.textContent = `
#slowmoblur { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; display: none; }
#slowmobars { position: absolute; inset: 0; pointer-events: none; z-index: 4; --k: 0; }
#slowmobars i { position: absolute; left: 0; right: 0; height: 9vh; background: #000; transform: scaleY(var(--k)); }
#slowmobars i:first-child { top: 0; transform-origin: top; }
#slowmobars i:last-child { bottom: 0; transform-origin: bottom; }
#focusmeter { position: absolute; left: 50%; bottom: 16%; transform: translateX(-50%); display: flex; align-items: center; gap: 0.5rem; font: 600 12px/1 system-ui, sans-serif; letter-spacing: 0.12em; color: #cfe9ff; opacity: 0.85; }
#focusmeter.hidden { display: none; }
#focusmeter i { display: block; width: 110px; height: 6px; border-radius: 3px; background: rgba(255,255,255,0.18); overflow: hidden; }
#focusmeter b { display: block; height: 100%; background: #00abeb; }
#focusmeter em { font-style: normal; font-weight: 400; letter-spacing: 0; opacity: 0.7; }
#focusmeter.on { color: #ffc837; } #focusmeter.on b { background: #ffc837; }
`;
    document.head.appendChild(s);
}

export function installSlowMo(game) {
    const S = new SlowMo(game);
    game.slowmo = S;
    return S;
}
