// Round 31 (sbs-r31-optimize): more watchdogs, one job each, run by the scheduler (core/watch.js) beside those of
// game/watchdog.js. Each: what it looks for, the gentle fix where one is safe, one plain log line (watchdog.note: the log,
// the performance report's notes, a short message only when the player should know). The ones whose fault has no safe
// automatic fix only log, so that a report from a player says what went wrong.
//
//   id          its one job                                         the fix
//   physics     a vehicle or the player with a position, speed or     speeds zeroed; a position that is not a number:
//               turn that is not a number or impossibly large         back on the nearest road; the turn made whole again
//   tunnel      the player's car gone through a wall (its middle      lifted out to the nearest free spot
//               inside a building) for TUNNEL_S
//   ai          people and traffic cars with a position that is not   that one taken away (another comes)
//               a number, or that jumped 150 m (people) / 300 m (cars) between two looks
//   input       keys held while the game's window has lost the focus  let go (as a real key-up would)
//               or is hidden (a key-up the browser never sent)
//   audio       the sound stopped by the browser (suspended) while     started again
//               the game plays, visible, with sound on
//   memory      memory and the drawing's geometries and textures       log only (which grows, how fast)
//               growing every sample for two minutes
//   spikes      three or more long frames in ten seconds               log only: how many, the most common cause
//   gl          the graphics context lost, or a shader that failed      log only (main.js restores a lost context)
//   save        a save just written that does not read back            written again once; log
//   focus       a menu on screen with nothing focused, used from the  its first button focused
//               keyboard or a pad (keys and the pad did nothing)
//   ground      the ground under the player not built after 2 s        built now (world/stream.js ensureGround)
//   camera      the view not a number, or 400 m from the player        put back behind the player
//   slowmo      a slow-motion moment on for 15 s (they last 2 to 3)    ended
//
// web/test/watchdogs.test.mjs makes each fault on purpose (node, fake game) and checks it is caught and fixed.


// SPEED_CAR / SPEED_AIR sit well above the fastest real vehicle (Chiron 420 km/h = 117 m/s; MiG-31 vmax 450 m/s), so only
// a speed no vehicle can reach is calmed down, never a jet at full throttle or a hypercar on a straight.
export const DOG = { SPEED_CAR: 160, SPEED_AIR: 700, SPIN: 40, SPEED_FOOT: 60, TUNNEL_S: 0.5, JUMP_PED: 150, JUMP_CAR: 300, MEM_SAMPLES: 12, MEM_GROW_MB: 120, SPIKES: 3, SPIKE_WINDOW: 10, GROUND_S: 2, FOCUS_S: 2, AUDIO_S: 3 };

const finite3 = (v) => !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
const len3 = (v) => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);

export function makeDogs(W, env = {}) {
    const g = W.game;
    const { embedDepth } = W.constructor.lib;      // (game/watchdog.js: handed over, not imported, so the two files make no import cycle)
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    const loadGame = env.loadGame || null;
    const dogs = [];

    // ---- physics: numbers that are not numbers, speeds and turns no car can have
    dogs.push({ id: 'physics', job: 'physics sanity (not-a-number, exploding speeds)', every: 0.25, run() {
        const vs = g.vehicles || [];
        for (let i = 0; i < vs.length; i++) {
            const v = vs[i];
            if (!v.pos || !v.vel) continue;
            const air = v.type === 'plane' || v.type === 'heli';
            let what = '';
            if (!finite3(v.pos)) what = 'position';
            else if (!finite3(v.vel) || len3(v.vel) > (air ? DOG.SPEED_AIR : DOG.SPEED_CAR)) what = 'speed';
            else if (v.angVel && (!finite3(v.angVel) || len3(v.angVel) > DOG.SPIN)) what = 'spin';
            else if (v.quat && !(Math.abs(v.quat.x * v.quat.x + v.quat.y * v.quat.y + v.quat.z * v.quat.z + v.quat.w * v.quat.w - 1) < 0.05)) what = 'turn';
            if (!what) continue;
            v.vel.set(0, 0, 0); if (v.angVel) v.angVel.set(0, 0, 0);
            if (what === 'turn' || (v.quat && !Number.isFinite(v.quat.w))) { if (Number.isFinite(v.quat.x + v.quat.y + v.quat.z + v.quat.w) && (v.quat.x || v.quat.y || v.quat.z || v.quat.w)) v.quat.normalize(); else v.quat.set(0, 0, 0, 1); }
            if (what === 'position') {
                const s = W.roadSpot(W.goodX || 0, W.goodZ || 0);
                if (s && v.place) v.place(s.x, s.y, s.z, Number.isFinite(s.yaw) ? s.yaw : 0);
            }
            this.faults++;
            W.note('physics', `Physics: a ${v.name || v.type || 'vehicle'} had a ${what} out of bounds; ${what === 'position' ? 'put back on the road' : 'calmed down'}`, v.pos.x || 0, v.pos.z || 0, v === g.vehicle);
        }
        const p = g.player;
        if (p && p.vel && (!finite3(p.vel) || len3(p.vel) > DOG.SPEED_FOOT)) { p.vel.set(0, 0, 0); this.faults++; W.note('physics', 'Physics: your speed on foot was out of bounds; calmed down', p.pos.x || 0, p.pos.z || 0, false); }
    } });

    // ---- tunnel: the player's car through a wall (its middle inside a building)
    const tun = { t: 0 };
    dogs.push({ id: 'tunnel', job: 'the player\'s car gone through a wall', every: 0.25, run(step) {
        const v = g.vehicle;
        if (!v || v.type !== 'car' || g.mode !== 'drive' || !v.pos) { tun.t = 0; return; }
        const what = { c: null }, hw = v.hw || 0.9;
        const d = embedDepth(g.world.colliders, v.pos.x, v.pos.y - 0.4, v.pos.z, 0.3, what, 0.2, 1.2);
        const wall = d > 0.25 && what.c && (what.c.bld !== undefined || what.c.inner || what.c.barrier);
        if (!wall) { tun.t = 0; return; }
        if ((tun.t += step) < DOG.TUNNEL_S) return;
        tun.t = 0; this.faults++;
        W.rightCar(v, 'tunnel', true, Math.max(1.2, hw + 0.4));
    } });

    // ---- ai: people and traffic cars with impossible positions
    const last = new WeakMap();
    dogs.push({ id: 'ai', job: 'people and traffic with impossible positions or jumps', every: 0.5, run(step) {
        const peds = g.peds && g.peds.list;
        if (peds) for (let i = peds.length - 1; i >= 0; i--) {
            const p = peds[i], prev = last.get(p);
            const bad = !Number.isFinite(p.x) || !Number.isFinite(p.z) || (prev && Math.hypot(p.x - prev.x, p.z - prev.z) > DOG.JUMP_PED);      // (a jump of 150 m between two looks: no person runs that, a flung one included)
            if (bad) { if (g.peds.remove) g.peds.remove(i); else peds.splice(i, 1); this.faults++; W.note('ai', 'People: someone with an impossible position was taken away', 0, 0, false); continue; }
            if (prev) { prev.x = p.x; prev.z = p.z; } else last.set(p, { x: p.x, z: p.z });
        }
        const A = g.traffic && g.traffic.agents;
        if (A) for (let i = 0; i < A.length; i++) {
            const a = A[i], prev = last.get(a);
            const jump = prev ? Math.hypot(a.x - prev.x, a.z - prev.z) : 0;
            if (!Number.isFinite(a.x) || !Number.isFinite(a.z) || !Number.isFinite(a.v) || jump > DOG.JUMP_CAR) {
                if (!a.leave) { a.leave = true; this.faults++; W.note('ai', 'Traffic: a car with an impossible position or speed was taken away', 0, 0, false); }
                continue;
            }
            if (prev) { prev.x = a.x; prev.z = a.z; } else last.set(a, { x: a.x, z: a.z });
        }
    } });

    // ---- input: keys held after the window lost the focus (the key-up never came)
    dogs.push({ id: 'input', job: 'keys held with no key down (focus lost)', every: 0.5, when: 'any', run() {
        const I = g.input;
        if (!I || !I.keys || !I.keys.size || !doc) return;
        const away = (doc.hasFocus && !doc.hasFocus()) || doc.hidden || doc.visibilityState === 'hidden';
        if (!away) return;
        const n = I.keys.size;
        I.keys.clear(); if (I.physDown && I.physDown.clear) I.physDown.clear(); I.buttons = 0; I.mouseDown = false;
        this.faults++;
        W.note('input', `Input: ${n} key${n > 1 ? 's' : ''} let go (the window had lost the focus while ${n > 1 ? 'they were' : 'it was'} held)`, 0, 0, false);
    } });

    // ---- audio: the browser stopped the sound while the game plays
    const au = { t: 0 };
    dogs.push({ id: 'audio', job: 'sound stopped by the browser while playing', every: 1, run(step) {
        const A = g.audio, ctx = A && A.ctx;
        const off = g.settings && (g.settings.soundOff || g.settings.volume === 0);
        if (!ctx || off || (doc && doc.hidden) || !A.everRan) { au.t = 0; if (ctx && ctx.state === 'running') A.everRan = true; return; }
        if (ctx.state === 'running') { au.t = 0; return; }
        if ((au.t += step) < DOG.AUDIO_S) return;
        au.t = 0; this.faults++;
        try { if (A.resume) A.resume(); else ctx.resume(); } catch (e) { /* (the browser may still say no) */ }
        W.note('audio', `Sound: the browser had ${ctx.state === 'interrupted' ? 'interrupted' : 'stopped'} it; started again`, 0, 0, false);
    } });

    // ---- memory: growing every sample for two minutes (log only)
    const mem = { s: [], told: -1e9 };
    dogs.push({ id: 'memory', job: 'memory and GPU objects growing without end', every: 10, when: 'any', run() {
        const perf = env.performance || (typeof performance !== 'undefined' ? performance : null);
        const heap = perf && perf.memory ? perf.memory.usedJSHeapSize / 1048576 : 0;
        const info = g.renderer && g.renderer.info && g.renderer.info.memory;
        mem.s.push({ heap, geo: info ? info.geometries : 0, tex: info ? info.textures : 0 });
        if (mem.s.length > DOG.MEM_SAMPLES) mem.s.shift();
        if (mem.s.length < DOG.MEM_SAMPLES || W.t - mem.told < 300) return;
        let up = true;
        for (let i = 1; i < mem.s.length; i++) if (!(mem.s[i].geo > mem.s[i - 1].geo || mem.s[i].tex > mem.s[i - 1].tex || mem.s[i].heap > mem.s[i - 1].heap + 2)) { up = false; break; }
        const a = mem.s[0], b = mem.s[mem.s.length - 1];
        if (!up || (b.heap - a.heap < DOG.MEM_GROW_MB && b.geo - a.geo < 400 && b.tex - a.tex < 100)) return;
        mem.told = W.t; this.faults++;
        W.note('memory', `Memory: growing for 2 minutes (script memory ${Math.round(a.heap)} to ${Math.round(b.heap)} MB, geometries ${a.geo} to ${b.geo}, textures ${a.tex} to ${b.tex})`, 0, 0, false);
    } });

    // ---- spikes: long frames coming often (log only: what they were)
    const sp = { seen: 0, times: [], told: -1e9 };
    dogs.push({ id: 'spikes', job: 'repeated long frames, and their cause', every: 2, run() {
        const P = g.perf, H = P && P.hitches;
        if (!H) return;
        for (const h of H) if (h.frame > sp.seen) { sp.times.push({ t: W.t, cause: g.hitchCause ? g.hitchCause(h.interval) : (h.parts && h.parts[0] ? h.parts[0][0] : '?') }); sp.seen = h.frame; }
        while (sp.times.length && sp.times[0].t < W.t - DOG.SPIKE_WINDOW) sp.times.shift();
        if (sp.times.length < DOG.SPIKES || W.t - sp.told < 30) return;
        const n = {}; let top = '', best = 0;
        for (const e of sp.times) { n[e.cause] = (n[e.cause] || 0) + 1; if (n[e.cause] > best) { best = n[e.cause]; top = e.cause; } }
        sp.told = W.t; this.faults++;
        W.note('spikes', `Frames: ${sp.times.length} long frames in ${DOG.SPIKE_WINDOW} s, mostly ${top}`, 0, 0, false);
    } });

    // ---- gl: the graphics context lost, shader errors (log only). Never gl.getError(): it makes the driver finish all its
    // queued work first (a stall of milliseconds); three.js hands shader errors to renderer.debug.onShaderError instead.
    const gls = { lost: false, shader: 0, told: 0 };
    const dbg = g.renderer && g.renderer.debug;
    if (dbg && !dbg.onShaderError) dbg.onShaderError = (gl, prog, vs, fs) => { gls.shader++; try { console.error('shader error', gl && prog ? gl.getProgramInfoLog(prog) : ''); } catch (e) { /* (logged by count) */ } };
    dogs.push({ id: 'gl', job: 'graphics context lost or shader errors', every: 5, when: 'any', run() {
        const gl = g.renderer && g.renderer.getContext ? g.renderer.getContext() : null;
        const lost = !!(gl && gl.isContextLost && gl.isContextLost());
        if (lost && !gls.lost) { this.faults++; W.note('gl', 'Graphics: the context was lost (the game restores it)', 0, 0, false); }
        gls.lost = lost;
        if (gls.shader > gls.told) { this.faults++; W.note('gl', `Graphics: ${gls.shader - gls.told} shader error${gls.shader - gls.told > 1 ? 's' : ''} (a material may draw wrong; see the browser's console)`, 0, 0, false); gls.told = gls.shader; }
    } });

    // ---- save: a save just written reads back whole
    const sv = { pending: null, tries: 0 };
    if (typeof g.save === 'function' && !g.save._watched) {
        const orig = g.save.bind(g);
        g.save = (slot = 'auto', quiet = false) => { const r = orig(slot, quiet); if (r) sv.pending = { slot, money: Math.round(g.money || 0), quiet }; return r; };
        g.save._watched = true;
    }
    dogs.push({ id: 'save', job: 'a save that does not read back', every: 1, when: 'any', run() {
        const P = sv.pending;
        if (!P || !loadGame) return;
        sv.pending = null;
        let ok = false;
        try { const back = loadGame(P.slot); ok = !!back && Math.round(back.money || 0) === P.money; } catch (e) { ok = false; }
        if (ok) { sv.tries = 0; return; }
        this.faults++;
        if (sv.tries++ < 1) { g.save(P.slot, true); W.note('save', `Save: the save in ${P.slot} did not read back; written again`); }
        else W.note('save', `Save: the save in ${P.slot} still does not read back (the browser's storage may be full)`);
    } });

    // ---- focus: a menu on screen with nothing focused, from the keyboard or a pad
    const fo = { t: 0 };
    dogs.push({ id: 'focus', job: 'a menu with nothing focused', every: 0.5, when: 'any', run(step) {
        const ui = g.ui;
        if (!doc || !ui || !ui.current || ui.current === 'loading' || g.state === 'playing' || !g.input || g.input.lastDevice === 'mouse') { fo.t = 0; return; }
        const root = doc.getElementById(ui.current);
        const a = doc.activeElement;
        if (!root || (a && a !== doc.body && root.contains(a))) { fo.t = 0; return; }
        if ((fo.t += step) < DOG.FOCUS_S) return;
        fo.t = 0;
        const b = root.querySelector('button:not([disabled]):not(.hidden)');
        if (!b || !b.focus) return;
        b.focus(); this.faults++;
        W.note('focus', 'Menu: nothing was focused; the first button is now (keys and the pad work again)', 0, 0, false);
    } });

    // ---- ground: the ground under the player not built
    const gr = { t: 0 };
    dogs.push({ id: 'ground', job: 'no ground built under the player', every: 0.5, run(step) {
        const st = g.world && g.world.city && g.world.city.stream;
        if (!st || !st.chunk || !st.S) return;
        const P = g.playerPos ? g.playerPos() : g.player.pos;
        const r = st.chunk(Math.floor(P.x / st.S), Math.floor(P.z / st.S));
        const missing = r.land && r.state < 4 && !(r.ch && r.ch.groundDone);
        if (!missing) { gr.t = 0; return; }
        if ((gr.t += step) < DOG.GROUND_S) return;
        gr.t = 0; this.faults++;
        st.ensureGround(P.x, P.z);
        W.note('ground', 'World: the ground under you was missing; built now', P.x, P.z, false);
    } });

    // ---- camera: the view at a position that is not a number, or far from the player, in play
    const cam = { t: 0 };
    dogs.push({ id: 'camera', job: 'the camera lost (not a number, or far from the player)', every: 0.5, run(step) {
        const c = g.camera, R = g.rig;
        if (!c || !R || g.debugCam || g.state !== 'playing') { cam.t = 0; return; }
        const P = g.playerPos ? g.playerPos() : g.player.pos;
        const bad = !finite3(c.position) || !Number.isFinite(R.yaw) || !Number.isFinite(R.pitch) || Math.hypot(c.position.x - P.x, c.position.z - P.z) > 400;
        if (!bad) { cam.t = 0; return; }
        if ((cam.t += step) < 1) return;
        cam.t = 0; this.faults++;
        if (!Number.isFinite(R.yaw)) R.yaw = g.player && Number.isFinite(g.player.yaw) ? g.player.yaw : 0;
        if (!Number.isFinite(R.pitch)) R.pitch = -0.15;
        c.position.set(P.x, P.y + 3, P.z - 6);
        W.note('camera', 'Camera: it had lost the player; put back behind you', P.x, P.z, false);
    } });

    // ---- slow motion that does not end
    const sm = { t: 0 };
    dogs.push({ id: 'slowmo', job: 'slow motion that does not end', every: 1, run() {
        const S = g.slowmo;
        if (!S || !S.on) { sm.t = 0; return; }
        if ((sm.t += 1) < 15) return;
        sm.t = 0; this.faults++;
        if (S.end) S.end();
        W.note('slowmo', 'Time: a slow-motion moment had not ended; back to normal speed', 0, 0, false);
    } });

    for (const d of dogs) d.faults = 0;
    return dogs;
}
