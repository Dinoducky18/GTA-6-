// The world around the player: rain (a hiss, a patter and single drops), thunder, the
// city (layered noise beds that drift, far-off cars, horns and sirens now and then, never
// one constant hum), the sea, wind in the trees, crickets, police sirens, and traffic
// going by with its place in the stereo picture, its distance and its Doppler shift.

import { makeDroplets, makeCrickets, makeEngineLoop } from './dsp.js';

// how much city there is to hear in each district, and how much countryside
const URBAN = [1.0, 0.7, 0.6, 0.7, 0.3, 0.65, 0.25, 0.08];
const NATURE = [0, 0, 0.1, 0.05, 0.6, 0.05, 0.3, 1.0];
const PASS_ENGINES = { i4: [2100, 0.25], v6: [1900, 0.25], v8: [1700, 0.25], diesel4: [1800, 0.3], v12: [2600, 0.2] };
const PASS_KIND = { saloon: 'i4', taxi: 'i4', hatch: 'i4', suv: 'v6', pickup: 'v8', muscle: 'v8', police: 'v8', van: 'diesel4', super: 'v12' };
const SOUND_SPEED = 343;
const SIREN_LOW = 650, SIREN_HIGH = 1540;

export class Ambience {
    constructor(A) {
        this.A = A;
        const ctx = A.ctx;
        this.slowT = 0; this.urban = 0.5; this.nature = 0; this.night = 0; this.enclosure = 0.3; this.coast = 0;
        this.whooshT = 5; this.hornT = 14; this.sirenT = 60; this.assignT = 0;

        // ---- rain: hiss, patter, and (once computed) the single drops
        this.rainBed = A.noiseChannel('bandpass', 3200, 0.35, 0, A.pinkBuf);
        this.patter = A.noiseChannel('bandpass', 700, 0.6, 0, A.pinkBuf);
        const pm = ctx.createGain(); pm.gain.value = 1;
        this.patter.g.disconnect(); this.patter.g.connect(pm).connect(A.sfx);
        A.drift(pm.gain, 1.6, 0.4);
        this.drops = ctx.createGain(); this.drops.gain.value = 0; this.drops.connect(A.sfx);
        this.roofF = ctx.createBiquadFilter(); this.roofF.type = 'lowpass'; this.roofF.frequency.value = 1100;
        this.roof = ctx.createGain(); this.roof.gain.value = 0;
        this.roofF.connect(this.roof).connect(A.dry);
        A.later(() => { A.loop(A.buffer(makeDroplets(ctx.sampleRate, 5.3, 30, 21))).connect(this.drops); });
        A.later(() => { const s = A.loop(A.buffer(makeDroplets(ctx.sampleRate, 7.1, 16, 22)), 0.72); s.connect(this.drops); s.connect(this.roofF); });

        // ---- the city: a low roar and a higher wash, each drifting on its own
        this.roar = A.noiseChannel('bandpass', 150, 0.5, 0, A.brownBuf);
        this.wash = A.noiseChannel('bandpass', 900, 0.4, 0, A.pinkBuf);
        for (const ch of [this.roar, this.wash]) {
            const m = ctx.createGain(); m.gain.value = 1;
            ch.g.disconnect(); ch.g.connect(m).connect(A.sfx);
            A.drift(m.gain, 1.3, ch === this.roar ? 0.011 : 0.017);
            A.drift(ch.f.detune, 700, 0.008);
        }
        // ---- the sea: surf that swells and falls back
        this.surf = A.noiseChannel('bandpass', 1000, 0.35, 0, A.pinkBuf);
        const swell = ctx.createGain(); swell.gain.value = 0.55;
        this.surf.g.disconnect(); this.surf.g.connect(swell).connect(A.sfx);
        A.lfo(swell.gain, 0.13, 0.35); A.drift(swell.gain, 0.5, 0.02); A.lfo(this.surf.f.detune, 0.13, 500);
        // ---- wind in the trees
        this.trees = A.noiseChannel('bandpass', 2400, 0.45, 0, A.pinkBuf);
        const sway = ctx.createGain(); sway.gain.value = 0.7;
        this.trees.g.disconnect(); this.trees.g.connect(sway).connect(A.sfx);
        A.drift(sway.gain, 1.6, 0.02);
        // ---- crickets
        this.crickets = ctx.createGain(); this.crickets.gain.value = 0; this.crickets.connect(A.sfx);
        A.later(() => { A.loop(A.buffer(makeCrickets(ctx.sampleRate, 6.3, 31))).connect(this.crickets); });

        // ---- the siren of the nearest patrol car that is after the player
        this.siren = this.makeSiren(A.sfx);
        this.sirenLfo = this.siren.lfo;

        // ---- traffic going by: four voices, each an engine loop and tyre noise
        this.loops = {};
        for (const name of Object.keys(PASS_ENGINES)) {
            A.later(() => { this.loops[name] = A.buffer([makeEngineLoop(ctx.sampleRate, 1.6, name, PASS_ENGINES[name][0], PASS_ENGINES[name][1], 5)]); });
        }
        this.voices = [];
        for (let i = 0; i < 4; i++) {
            const eg = ctx.createGain(); eg.gain.value = 0;
            const tyre = A.loop(A.pinkBuf);
            const tf = ctx.createBiquadFilter(); tf.type = 'bandpass'; tf.frequency.value = 900; tf.Q.value = 0.5;
            const tg = ctx.createGain(); tg.gain.value = 0;
            const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000; lp.Q.value = 0.5;
            const g = ctx.createGain(); g.gain.value = 0;
            const pan = A.pan();
            tyre.connect(tf).connect(tg).connect(lp);
            eg.connect(lp).connect(g).connect(pan).connect(A.sfx);
            this.voices.push({ agent: null, src: null, name: '', eg, tyre, tg, lp, g, pan, free: 0 });
        }
    }

    // A siren: a square wave through the horn's band, its pitch swept by an oscillator
    // in the audio graph (so the sweep is smooth whatever the frame rate). The wail
    // rises and falls every four seconds; the yelp does it three times a second.
    makeSiren(dest) {
        const A = this.A, ctx = A.ctx;
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = Math.sqrt(SIREN_LOW * SIREN_HIGH);
        const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 0.24;
        const depth = ctx.createGain(); depth.gain.value = 600 * Math.log2(SIREN_HIGH / SIREN_LOW);     // cents either side of the middle
        lfo.connect(depth).connect(o.detune);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.6;
        const horn = ctx.createBiquadFilter(); horn.type = 'peaking'; horn.frequency.value = 1500; horn.Q.value = 0.8; horn.gain.value = 8;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 450;
        const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 6000;
        const g = ctx.createGain(); g.gain.value = 0;
        const pan = A.pan();
        o.connect(lp).connect(horn).connect(hp).connect(air).connect(g).connect(pan).connect(dest);
        o.start(); lfo.start();
        return { osc: o, lfo: lfo.frequency, gain: g.gain, pan: pan.pan, air: air.frequency, node: g, lfoNode: lfo, out: pan };
    }

    quiet() {
        const A = this.A;
        A.set(this.rainBed.g.gain, 0); A.set(this.patter.g.gain, 0); A.set(this.drops.gain, 0); A.set(this.roof.gain, 0);
        A.set(this.roar.g.gain, 0); A.set(this.wash.g.gain, 0); A.set(this.surf.g.gain, 0); A.set(this.trees.g.gain, 0);
        A.set(this.crickets.gain, 0); A.set(this.siren.gain, 0);
        for (const vo of this.voices) A.set(vo.g.gain, 0);
    }

    update(dt, game, v) {
        const A = this.A, world = game.world, w = world.weather;
        const P = game.playerPos(), cam = game.camera, L = cam.position, m = cam.matrixWorld.elements;
        const rx = m[0], rz = m[2];                       // the camera's right-hand direction
        const lvx = v && v.vel ? v.vel.x : 0, lvz = v && v.vel ? v.vel.z : 0;
        const roofed = v && (v.type === 'car' || v.type === 'plane') ? 1 : 0;

        // ---- what kind of place this is, looked up now and then
        this.slowT -= dt;
        if (this.slowT <= 0) {
            this.slowT = 0.4;
            const plan = world.plan, d = plan.district(P.x, P.z);
            this.urban = URBAN[d] === undefined ? 0.4 : URBAN[d];
            this.nature = NATURE[d] || 0;
            const h = game.hour;
            this.night = h < 5 || h > 22.5 ? 1 : h < 6.5 ? (6.5 - h) / 1.5 : h > 21 ? (h - 21) / 1.5 : 0;
            // tall walls close by: more reverb
            if (world.audioEnclosure !== undefined) this.enclosure = world.audioEnclosure;
            else if (world.colliders && world.colliders.query) {
                const list = world.colliders.query(P.x, P.z, 45);
                let s = 0;
                for (let i = 0; i < list.length; i++) { const c = list[i], hh = c.y1 - c.y0; if (hh > 7) s += Math.min(1, hh / 35); }
                this.enclosure = Math.min(1, s / 9);
            }
            // the sea or the lake within eighty metres
            if (plan.heightAt) {
                let n = 0;
                for (let k = 0; k < 8; k++) { const a = k * 0.785; if (plan.heightAt(P.x + Math.cos(a) * 80, P.z + Math.sin(a) * 80) < 0.2) n++; }
                this.coast = Math.min(1, n / 3);
            }
        }
        A.set(A.send.gain, 0.05 + 0.4 * this.enclosure, 0.8);

        // ---- rain
        const r = w.rain || 0;
        A.set(this.rainBed.g.gain, r * (roofed ? 0.2 : 0.3), 0.5);
        A.set(this.patter.g.gain, r * 0.14, 0.5);
        A.set(this.drops.gain, r * (roofed ? 0.25 : 0.5), 0.5);
        A.set(this.roof.gain, r * roofed * 0.6, 0.5);

        // ---- the city, the sea, the trees, the crickets
        const day = 1 - 0.55 * this.night;
        const busy = game.traffic ? 0.6 + 0.4 * Math.min(1, game.traffic.agents.length / 30) : 1;
        A.set(this.roar.g.gain, this.urban * day * busy * 0.2, 1.5);
        A.set(this.wash.g.gain, this.urban * day * busy * 0.06, 1.5);
        A.set(this.surf.g.gain, this.coast * 0.09, 1.5);
        A.set(this.trees.g.gain, this.nature * (0.25 + (w.wind || 0)) * 0.05, 1.5);
        A.set(this.crickets.gain, this.nature * this.night * (1 - r) * 0.035, 2);
        this.farEvents(dt);

        // ---- the nearest siren
        let near = 1e9, cop = null;
        if (game.police) {
            const units = game.police.units;
            for (let i = 0; i < units.length; i++) {
                const c = units[i].car;
                if (!c.siren) continue;
                const p = c.group.position, d = Math.hypot(p.x - L.x, p.z - L.z);
                if (d < near) { near = d; cop = c; }
            }
        }
        const S = this.siren;
        if (cop && near < 320) {
            const p = cop.group.position, dx = p.x - L.x, dz = p.z - L.z, d = Math.max(1, near);
            const rel = ((cop.vel ? cop.vel.x : 0) - lvx) * dx / d + ((cop.vel ? cop.vel.z : 0) - lvz) * dz / d;
            A.set(S.osc.frequency, Math.round(Math.sqrt(SIREN_LOW * SIREN_HIGH) * SOUND_SPEED / (SOUND_SPEED + Math.max(-60, Math.min(60, rel)))), 0.1);
            A.set(S.lfo, near < 45 ? 3.3 : 0.24, 0.4);
            A.set(S.gain, 0.2 / (1 + Math.pow(near / 22, 1.3)) * Math.min(1, (320 - near) / 60), 0.12);
            A.set(S.pan, Math.round(Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d)) * 0.8 * 50) / 50, 0.08);
            A.set(S.air, Math.round(900 + 9000 / (1 + near / 40)), 0.2);
        } else A.set(S.gain, 0, 0.25);

        // ---- traffic going by
        this.passBy(dt, game, L, rx, rz, lvx, lvz);
        // honks from traffic
        if (game.traffic && game.traffic.honks.length) {
            const honks = game.traffic.honks;
            for (let i = 0; i < honks.length; i++) {
                const h = honks[i], dx = h.x - L.x, dz = h.z - L.z, d = Math.hypot(dx, dz);
                if (d < 90) A.shots.toot(1 - d / 90, (dx * rx + dz * rz) / Math.max(1, d) * 0.8);
            }
            honks.length = 0;
        }
    }

    passBy(dt, game, L, rx, rz, lvx, lvz) {
        const A = this.A, agents = game.traffic ? game.traffic.agents : null;
        this.assignT -= dt;
        const assign = this.assignT <= 0 && agents;
        if (assign) this.assignT = 0.3;
        for (let i = 0; i < this.voices.length; i++) {
            const vo = this.voices[i];
            let a = vo.agent;
            if (a && assign && agents.indexOf(a) < 0) a = null;
            if (a) {
                const dx = a.x - L.x, dz = a.z - L.z, d = Math.hypot(dx, dz);
                if (d > 85) a = null;
                else {
                    const s = Math.sin(a.yaw), c = Math.cos(a.yaw), dd = Math.max(1.5, d);
                    const rel = ((s * a.v - lvx) * dx + (c * a.v - lvz) * dz) / dd;
                    const dop = SOUND_SPEED / (SOUND_SPEED + Math.max(-70, Math.min(70, rel)));
                    if (vo.src) A.set(vo.src.playbackRate, Math.round(dop * (0.75 + a.v / 30) * 200) / 200, 0.06);
                    A.set(vo.tyre.playbackRate, Math.round(dop * 100) / 100, 0.06);
                    A.set(vo.eg.gain, 0.5, 0.2);
                    A.set(vo.tg.gain, Math.round(Math.pow(Math.min(1.6, a.v / 15), 1.5) * 0.9 * 100) / 100, 0.1);
                    A.set(vo.g.gain, Math.round(2.0 / Math.pow(1 + (d / 7) * (d / 7), 0.75) * Math.min(1, (85 - d) / 20) * 500) / 500, 0.08);
                    A.set(vo.lp.frequency, Math.round(600 + 9000 / (1 + d / 18)), 0.1);
                    A.set(vo.pan.pan, Math.round(Math.max(-1, Math.min(1, (dx * rx + dz * rz) / dd)) * 0.85 * 50) / 50, 0.06);
                }
            }
            if (!a && vo.agent) { vo.agent = null; vo.free = 0; A.set(vo.g.gain, 0, 0.12); }
            if (!vo.agent) vo.free += dt;
        }
        if (!assign) return;
        for (let i = 0; i < this.voices.length; i++) {
            const vo = this.voices[i];
            if (vo.agent || vo.free < 0.5) continue;
            let best = null, bd = 60 * 60;
            for (let k = 0; k < agents.length; k++) {
                const a = agents[k], d2 = (a.x - L.x) * (a.x - L.x) + (a.z - L.z) * (a.z - L.z);
                if (d2 >= bd) continue;
                let taken = false;
                for (let j = 0; j < this.voices.length; j++) if (this.voices[j].agent === a) taken = true;
                if (!taken) { best = a; bd = d2; }
            }
            if (!best) continue;
            const name = PASS_KIND[best.kind] || 'i4', buf = this.loops[name];
            if (!buf) continue;
            if (vo.name !== name || !vo.src) {
                // another kind of engine: a new source (the voice is silent just now)
                if (vo.src) { try { vo.src.stop(); } catch (e) { /* already stopped */ } vo.src.disconnect(); }
                vo.src = A.loop(buf);
                vo.src.connect(vo.eg);
                vo.name = name;
            }
            vo.agent = best;
        }
    }

    // Far-off things that come and go: a car passing a few streets away, a horn, a siren.
    farEvents(dt) {
        const A = this.A, u = this.urban * (1 - 0.5 * this.night);
        if (u < 0.2) return;
        this.whooshT -= dt * u; this.hornT -= dt * u; this.sirenT -= dt * u;
        const t = A.now() + 0.05;
        if (this.whooshT <= 0) {
            this.whooshT = 5 + 9 * A.rnd();
            A.shots.whoosh(t, 0.035 + 0.03 * A.rnd(), 2 + 3 * A.rnd(), A.rnd() * 2 - 1);
        }
        if (this.hornT <= 0) {
            this.hornT = 18 + 34 * A.rnd();
            A.shots.horn(t, 0.012 + 0.014 * A.rnd(), 0.25 + 0.6 * A.rnd(), A.rnd() * 1.6 - 0.8, 330 + 150 * A.rnd(), 1100);
        }
        if (this.sirenT <= 0) {
            this.sirenT = 80 + 130 * A.rnd();
            this.farSiren(t, 5 + 5 * A.rnd(), A.rnd() * 1.6 - 0.8);
        }
    }

    farSiren(t, dur, pan) {
        const A = this.A, s = this.makeSiren(A.sfx);
        s.air.value = 1300;
        if (s.pan) s.pan.value = pan;
        s.gain.setValueAtTime(0, t);
        s.gain.linearRampToValueAtTime(0.012, t + 2);
        s.gain.setValueAtTime(0.012, t + dur - 2.5);
        s.gain.linearRampToValueAtTime(0, t + dur);
        s.osc.stop(t + dur + 0.1); s.lfoNode.stop(t + dur + 0.1);
        s.osc.onended = () => { s.out.disconnect(); };
    }

    // Lightning dist metres away: the sound arrives late; near, it starts with a crack;
    // then a rumble that rolls and darkens.
    thunder(dist) {
        const A = this.A, ctx = A.ctx;
        const t0 = A.now() + Math.min(7, dist / SOUND_SPEED) + 0.02;
        const near = Math.max(0, Math.min(1, 1 - dist / 2600));
        if (near > 0.3) {
            const n = 2 + Math.floor(A.rnd() * 3);
            for (let k = 0; k < n; k++) A.burst(0.45 * near * (1 - k * 0.18), 1500 + 2600 * A.rnd(), 0.08 + 0.1 * A.rnd(), 'bandpass', 0.5, A.sfx, t0 + k * (0.025 + 0.06 * A.rnd()));
            A.burst(0.9 * near, 140, 0.55, 'lowpass', 0.7, A.sfx, t0 + 0.01);
        }
        const dur = 4.5 + 3 * A.rnd() + 2 * (1 - near);
        const src = ctx.createBufferSource(); src.buffer = A.brownBuf; src.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.6;
        f.frequency.setValueAtTime(180 + 520 * near, t0);
        f.frequency.exponentialRampToValueAtTime(70, t0 + dur);
        const g = ctx.createGain();
        // the roll: a few swells of different size on a falling level
        const curve = new Float32Array(96), peak = 0.5 + 0.7 * near;
        const b1 = 0.1 + 0.15 * A.rnd(), b2 = 0.35 + 0.2 * A.rnd(), b3 = 0.62 + 0.2 * A.rnd();
        for (let i = 0; i < curve.length; i++) {
            const u = i / (curve.length - 1);
            const bump = (c, wd) => Math.exp(-((u - c) * (u - c)) / (wd * wd));
            const roll = 0.9 * bump(0.03, 0.06) + 0.8 * bump(b1, 0.09) + 0.7 * bump(b2, 0.11) + 0.5 * bump(b3, 0.12);
            curve[i] = peak * Math.min(1, u / 0.02) * (0.25 * Math.exp(-3 * u) + roll * Math.exp(-u)) * (1 - u);
        }
        g.gain.setValueAtTime(0, t0);
        g.gain.setValueCurveAtTime(curve, t0, dur);
        src.connect(f).connect(g).connect(A.sfx);
        src.start(t0, A.rnd() * 2); src.stop(t0 + dur + 0.1);
    }
}
