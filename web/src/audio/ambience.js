// The world around the player: rain (a hiss, a patter and single drops), thunder, the
// city (layered noise beds that drift, far-off cars, horns and sirens now and then, never
// one constant hum), the sea, wind in the trees, crickets, police sirens, and traffic
// going by. Sirens, cars going by (engine, tyres and now and then a radio), horns, the
// surf and far-off events are emitters of the spatial pool (spatial.js): placed with
// HRTF or equal-power panning, attenuated, darkened by the air and by buildings in the
// way, Doppler-shifted. What is everywhere (rain, the city's roar, trees, crickets) is a
// bed on the "outside" bus. It also decides which outdoor reverb fits (this.space).

import { makeDroplets, makeCrickets, makeEngineLoop } from './dsp.js';

// how much city there is to hear in each district, and how much countryside
const URBAN = [1.0, 0.7, 0.6, 0.7, 0.3, 0.65, 0.25, 0.08];
const NATURE = [0, 0, 0.1, 0.05, 0.6, 0.05, 0.3, 1.0];
const PASS_ENGINES = { i4: [2100, 0.25], v6: [1900, 0.25], v8: [1700, 0.25], diesel4: [1800, 0.3], v12: [2600, 0.2] };
const PASS_KIND = { saloon: 'i4', taxi: 'i4', hatch: 'i4', suv: 'v6', pickup: 'v8', muscle: 'v8', police: 'v8', van: 'diesel4', super: 'v12' };
const SOUND_SPEED = 343;
const SIREN_LOW = 650, SIREN_HIGH = 1540;
const SIRENS = 3;                                     // police sirens heard at once
const CAR_VOICES = { low: 3, medium: 4, high: 6, ultra: 8 };
const RADIO_ON = 0.35;                                // the share of cars with a radio playing

export class Ambience {
    constructor(A) {
        this.A = A;
        const ctx = A.ctx;
        this.slowT = 0; this.urban = 0.5; this.nature = 0; this.night = 0; this.enclosure = 0.3; this.coast = 0;
        this.whooshT = 5; this.hornT = 14; this.sirenT = 60; this.assignT = 0;
        this.space = 'suburb'; this.seaX = 0; this.seaZ = 0;
        this.bedMix = 1;          // the sound test turns the beds (city, trees, crickets) down to hear one thing alone
        const S = A.space;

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
        // ---- the sea: surf that swells and falls back, from the water's side (an emitter
        // out where the waves break) with a little of it all round
        this.surf = A.noiseChannel('bandpass', 1000, 0.35, 0, A.pinkBuf);
        const swell = ctx.createGain(); swell.gain.value = 0.55;
        this.surfEm = S.emitter('nature');
        this.surfWide = ctx.createGain(); this.surfWide.gain.value = 0;
        this.surf.g.disconnect(); this.surf.g.connect(swell);
        swell.connect(this.surfEm.input); swell.connect(this.surfWide).connect(A.sfx);
        A.lfo(swell.gain, 0.13, 0.35); A.drift(swell.gain, 0.5, 0.02); A.lfo(this.surf.f.detune, 0.13, 500);
        // the wash of each wave up the sand: a hiss that follows the swell a moment later
        this.wash2 = A.noiseChannel('highpass', 2600, 0.5, 0, A.noiseBuf, this.surfEm.input);
        A.lfo(this.wash2.g.gain, 0.13, 0.012);
        // ---- wind in the trees
        this.trees = A.noiseChannel('bandpass', 2400, 0.45, 0, A.pinkBuf);
        const sway = ctx.createGain(); sway.gain.value = 0.7;
        this.trees.g.disconnect(); this.trees.g.connect(sway).connect(A.sfx);
        A.drift(sway.gain, 1.6, 0.02);
        // ---- crickets
        this.crickets = ctx.createGain(); this.crickets.gain.value = 0; this.crickets.connect(A.sfx);
        A.later(() => { A.loop(A.buffer(makeCrickets(ctx.sampleRate, 6.3, 31))).connect(this.crickets); });

        // ---- the sirens of the patrol cars that are after the player: each its own emitter,
        // with the Doppler shift on its pitch
        this.sirens = [];
        for (let i = 0; i < SIRENS; i++) {
            const em = S.emitter('siren', { doppler: true });
            const sr = this.makeSiren(em.input);
            em.bend(sr.osc.detune);
            sr.em = em; sr.car = null;
            this.sirens.push(sr);
        }
        this.siren = this.sirens[0];
        this.sirenLfo = this.siren.lfo;

        // ---- traffic going by: emitters, each an engine loop, tyre noise and maybe a radio
        this.loops = {};
        for (const name of Object.keys(PASS_ENGINES)) {
            A.later(() => { this.loops[name] = A.buffer([makeEngineLoop(ctx.sampleRate, 1.6, name, PASS_ENGINES[name][0], PASS_ENGINES[name][1], 5)]); });
        }
        this.voices = [];
        for (let i = 0; i < CAR_VOICES.ultra; i++) {
            const em = S.emitter('car', { doppler: true });
            const eg = ctx.createGain(); eg.gain.value = 0;
            const tyre = A.loop(A.pinkBuf);
            const tf = ctx.createBiquadFilter(); tf.type = 'bandpass'; tf.frequency.value = 900; tf.Q.value = 0.5;
            const tg = ctx.createGain(); tg.gain.value = 0;
            const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000; lp.Q.value = 0.5;
            tyre.connect(tf).connect(tg).connect(lp);
            eg.connect(lp).connect(em.input);
            em.bend(tyre.detune);
            // its radio, heard through its glass: mostly the low end
            const rg = ctx.createGain(); rg.gain.value = 0;
            const rb = ctx.createBiquadFilter(); rb.type = 'lowpass'; rb.frequency.value = 1600; rb.Q.value = 0.6;
            rb.connect(rg).connect(em.input);
            this.voices.push({ agent: null, src: null, name: '', eg, tyre, tg, lp, em, free: 0, radio: null, radioSt: -1, rb, rg });
        }
    }

    // A siren: a square wave through the horn's band, its pitch swept by an oscillator
    // in the audio graph (so the sweep is smooth whatever the frame rate). The wail
    // rises and falls every four seconds; the yelp does it three times a second.
    // (dest: an emitter's input, or a one-shot voice; the place, the distance and the air
    // are the spatial pool's business)
    makeSiren(dest, at = 0) {
        const A = this.A, ctx = A.ctx;
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = Math.sqrt(SIREN_LOW * SIREN_HIGH);
        const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 0.24;
        const depth = ctx.createGain(); depth.gain.value = 600 * Math.log2(SIREN_HIGH / SIREN_LOW);     // cents either side of the middle
        lfo.connect(depth).connect(o.detune);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.6;
        const horn = ctx.createBiquadFilter(); horn.type = 'peaking'; horn.frequency.value = 1500; horn.Q.value = 0.8; horn.gain.value = 8;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 450;
        const g = ctx.createGain(); g.gain.value = 0;
        o.connect(lp).connect(horn).connect(hp).connect(g).connect(dest);
        o.start(at); lfo.start(at);
        return { osc: o, lfo: lfo.frequency, gain: g.gain, node: g, lfoNode: lfo, out: g };
    }

    quiet() {
        const A = this.A;
        A.set(this.rainBed.g.gain, 0); A.set(this.patter.g.gain, 0); A.set(this.drops.gain, 0); A.set(this.roof.gain, 0);
        A.set(this.roar.g.gain, 0); A.set(this.wash.g.gain, 0); A.set(this.surf.g.gain, 0); A.set(this.trees.g.gain, 0);
        A.set(this.crickets.gain, 0); A.set(this.surfWide.gain, 0); this.surfEm.off();
        for (const sr of this.sirens) { A.set(sr.gain, 0); sr.em.off(); }
        for (const vo of this.voices) vo.em.off();
    }

    update(dt, game, v) {
        const A = this.A, world = game.world, w = world.weather;
        const P = game.playerPos(), cam = game.camera, L = cam.position;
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
            // the sea or the lake within eighty metres, and on which side
            if (plan.heightAt) {
                let n = 0, sx = 0, sz = 0;
                for (let k = 0; k < 8; k++) { const a = k * 0.785, c = Math.cos(a), s = Math.sin(a); if (plan.heightAt(P.x + c * 80, P.z + s * 80) < 0.2) { n++; sx += c; sz += s; } }
                this.coast = Math.min(1, n / 3);
                const l = Math.hypot(sx, sz);
                if (n) { this.seaX = l > 0.1 ? sx / l : 0; this.seaZ = l > 0.1 ? sz / l : 0; }
            }
            // which outdoor reverb: a roof overhead (a bridge, a tunnel), tall walls close by, houses, or open land
            this.space = this.overhead(world, L) ? 'underpass' : this.enclosure > 0.5 ? 'canyon' : (this.enclosure > 0.18 || this.urban > 0.35) ? 'suburb' : 'open';
        }

        // ---- rain
        const r = w.rain || 0;
        A.set(this.rainBed.g.gain, r * (roofed ? 0.2 : 0.3), 0.5);
        A.set(this.patter.g.gain, r * 0.14, 0.5);
        A.set(this.drops.gain, r * (roofed ? 0.25 : 0.5), 0.5);
        A.set(this.roof.gain, r * roofed * 0.6, 0.5);

        // ---- the city, the sea, the trees, the crickets
        const day = 1 - 0.55 * this.night;
        const busy = game.traffic ? 0.6 + 0.4 * Math.min(1, game.traffic.agents.length / 30) : 1;
        A.set(this.roar.g.gain, this.urban * day * busy * 0.2 * this.bedMix, 1.5);
        A.set(this.wash.g.gain, this.urban * day * busy * 0.06 * this.bedMix, 1.5);
        A.set(this.surf.g.gain, this.coast * 0.09, 1.5);
        A.set(this.surfWide.gain, 0.45, 1);
        // the waves break out on the water's side, some sixty metres off
        if (this.coast > 0) this.surfEm.set(P.x + this.seaX * 55, 0.5, P.z + this.seaZ * 55, 2.4);
        else this.surfEm.off();
        A.set(this.trees.g.gain, this.nature * (0.25 + (w.wind || 0)) * 0.05 * this.bedMix, 1.5);
        A.set(this.crickets.gain, this.nature * this.night * (1 - r) * 0.035 * this.bedMix, 2);
        this.farEvents(dt);

        // ---- the sirens: the nearest few patrol cars with theirs on
        this.updateSirens(game, L);

        // ---- traffic going by
        this.passBy(dt, game, L, P);
        // honks from traffic, from where the car is
        if (game.traffic && game.traffic.honks.length) {
            const honks = game.traffic.honks;
            for (let i = 0; i < honks.length; i++) {
                const h = honks[i];
                if (Math.hypot(h.x - L.x, h.z - L.z) < 200) A.at(h.x, (h.y === undefined ? P.y : h.y) + 0.8, h.z).toot(1);
            }
            honks.length = 0;
        }
    }

    // Is there a roof over the listener (a bridge deck, a tunnel)?
    overhead(world, L) {
        if (world.audioOverhead !== undefined) return world.audioOverhead;
        const cols = world.colliders;
        if (!cols || !cols.query) return false;
        const list = cols.query(L.x, L.z, 2);
        for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (c.y0 > L.y + 1.5 && c.y0 < L.y + 14 && Math.abs(L.x - c.x) < (c.hx || c.r || 0) && Math.abs(L.z - c.z) < (c.hz || c.r || 0)) return true;
        }
        return false;
    }

    updateSirens(game, L) {
        const A = this.A, list = _cops; list.length = 0;
        if (game.police) {
            const units = game.police.units;
            for (let i = 0; i < units.length; i++) {
                const c = units[i].car;
                if (!c || !c.siren) continue;
                const p = c.group.position, d = Math.hypot(p.x - L.x, p.z - L.z);
                if (d < 420) list.push({ c, d });
            }
        }
        list.sort((a, b) => a.d - b.d);
        // a siren keeps its car while it can (no jumps from one car to another)
        for (const sr of this.sirens) if (sr.car && !list.some((e) => e.c === sr.car && list.indexOf(e) < SIRENS)) sr.car = null;
        for (let j = 0; j < Math.min(SIRENS, list.length); j++) {
            const c = list[j].c;
            if (this.sirens.some((sr) => sr.car === c)) continue;
            const sr = this.sirens.find((x) => !x.car);
            if (sr) sr.car = c;
        }
        for (const sr of this.sirens) {
            const c = sr.car;
            if (!c) { A.set(sr.gain, 0, 0.25); sr.em.off(); continue; }
            const p = c.group.position, d = Math.hypot(p.x - L.x, p.z - L.z);
            // close by they switch to the yelp
            A.set(sr.lfo, d < 45 ? 3.3 : 0.24, 0.4);
            A.set(sr.gain, 0.2, 0.12);
            sr.em.set(p.x, (p.y || 0) + 1.4, p.z, 1, c.vel ? c.vel.x : 0, 0, c.vel ? c.vel.z : 0);
        }
    }

    // Cars near the listener: the traffic, and the police cars that are not wailing. The
    // nearest few (by quality) get an emitter each; a car keeps its emitter while it is
    // among them.
    passBy(dt, game, L, P) {
        const A = this.A, agents = game.traffic ? game.traffic.agents : null;
        const n = CAR_VOICES[A.space.tier] || 6;
        this.assignT -= dt;
        const assign = this.assignT <= 0 && agents;
        if (assign) {
            this.assignT = 0.3;
            const cand = _cand; cand.length = 0;
            for (let k = 0; k < agents.length; k++) {
                const a = agents[k], d2 = (a.x - L.x) * (a.x - L.x) + (a.z - L.z) * (a.z - L.z);
                if (d2 < 95 * 95) cand.push({ a, d2 });
            }
            if (game.police) for (const u of game.police.units) {
                const c = u.car;
                if (!c || c.siren || c === game.vehicle || !c.group) continue;
                const p = c.group.position, d2 = (p.x - L.x) ** 2 + (p.z - L.z) ** 2;
                if (d2 < 95 * 95 && Math.abs(c.speed || 0) > 1) cand.push({ a: c, d2 });
            }
            cand.sort((x, y) => x.d2 - y.d2);
            if (cand.length > n) cand.length = n;
            for (let i = 0; i < this.voices.length; i++) {
                const vo = this.voices[i];
                if (vo.agent && (i >= n || !cand.some((c) => c.a === vo.agent))) this.letGo(vo);
            }
            for (const c of cand) {
                if (this.voices.some((vo) => vo.agent === c.a)) continue;
                const vo = this.voices.find((x, i) => i < n && !x.agent && x.free > 0.4);
                if (!vo) break;
                this.take(vo, c.a, game);
            }
        }
        for (let i = 0; i < this.voices.length; i++) {
            const vo = this.voices[i], a = vo.agent;
            if (!a) { vo.free += dt; continue; }
            // a traffic agent (x, z, v, yaw) or a car of the game (group, vel, speed)
            let x, y, z, vx, vz, sp;
            if (a.group) { const p = a.group.position; x = p.x; y = p.y; z = p.z; vx = a.vel ? a.vel.x : 0; vz = a.vel ? a.vel.z : 0; sp = Math.abs(a.speed || 0); }
            else { x = a.x; z = a.z; y = a.y === undefined ? P.y : a.y; sp = a.v; vx = Math.sin(a.yaw) * a.v; vz = Math.cos(a.yaw) * a.v; }
            if (vo.src) A.set(vo.src.playbackRate, Math.round((0.75 + sp / 30) * 200) / 200, 0.06);
            A.set(vo.eg.gain, Math.round((0.07 + 0.43 * Math.min(1, sp / 10)) * 100) / 100, 0.2);         // (an idling car is quieter)
            A.set(vo.tg.gain, Math.round(Math.pow(Math.min(1.6, sp / 15), 1.5) * 0.9 * 100) / 100, 0.1);
            vo.em.set(x, y + 0.6, z, 1.6, vx, 0, vz);
            if (a.nhRadio !== vo.radioOn) this.tune(vo, a);          // switched on or off
        }
    }
    take(vo, a, game) {
        const A = this.A;
        const name = PASS_KIND[a.kind] || 'i4', buf = this.loops[name];
        if (!buf) return;
        if (vo.name !== name || !vo.src) {
            // another kind of engine: a new source (the voice is silent just now)
            if (vo.src) { try { vo.src.stop(); } catch (e) { /* already stopped */ } vo.src.disconnect(); }
            vo.src = A.loop(buf);
            vo.src.connect(vo.eg);
            vo.em.bend(vo.src.detune);
            vo.name = name;
        }
        vo.agent = a;
        // its radio: some cars have one on (always the same station for the same car)
        if (a.nhRadio === undefined) a.nhRadio = A.rnd() < RADIO_ON ? Math.floor(A.rnd() * A.radio.loopCount()) : -1;
        this.tune(vo, a);
    }
    // The car's radio (a.nhRadio: its station, -1 off), faint through its glass.
    tune(vo, a) {
        const A = this.A;
        const loop = a.nhRadio >= 0 && A.radio.loops ? A.radio.loops[a.nhRadio] : null;
        if (loop && vo.radioSt !== a.nhRadio) {
            if (vo.radio) { try { vo.radio.stop(); } catch (e) { /* stopped */ } vo.radio.disconnect(); }
            vo.radio = A.loop(loop);
            vo.radio.connect(vo.rb);
            vo.em.bend(vo.radio.detune);
            vo.radioSt = a.nhRadio;
        }
        vo.radioOn = a.nhRadio;
        A.set(vo.rg.gain, loop ? 0.06 : 0, 0.3);
    }
    letGo(vo) {
        vo.agent = null; vo.free = 0;
        vo.em.off();
        this.A.set(vo.rg.gain, 0, 0.1);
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

    // A siren some streets away: a voice of the spatial pool far off in that direction
    // (pan: -1 left .. 1 right), so that the buildings between darken it.
    farSiren(t, dur, pan) {
        const A = this.A, S = A.space, L = S.L;
        const d = 260 + 200 * A.rnd(), side = Math.asin(Math.max(-1, Math.min(1, pan)));
        const fx = S.F.x * Math.cos(side) + S.R.x * Math.sin(side), fz = S.F.z * Math.cos(side) + S.R.z * Math.sin(side);
        const dest = S.shot(L.x + fx * d, L.y, L.z + fz * d, 'siren', 0.4);
        if (!dest) return;
        const s = this.makeSiren(dest, t);
        s.gain.setValueAtTime(0, t);
        s.gain.linearRampToValueAtTime(0.25, t + 2);
        s.gain.setValueAtTime(0.25, t + dur - 2.5);
        s.gain.linearRampToValueAtTime(0, t + dur);
        s.osc.stop(t + dur + 0.1); s.lfoNode.stop(t + dur + 0.1);
        A.track(s.osc, s.out, dest, t + dur + 0.1);
    }

    // Lightning dist metres away: the sound arrives late; near, it starts with a crack;
    // then a rumble that rolls and darkens.
    thunder(dist) {
        const A = this.A, ctx = A.ctx;
        const t0 = A.now() + Math.min(22, dist / SOUND_SPEED) + 0.02;      // (sound takes three seconds a kilometre: up to 20 s for the farthest strike that is heard)
        const near = Math.max(0, Math.min(1, 1 - dist / 2600));
        if (near > 0.3) {
            const n = 2 + Math.floor(A.rnd() * 3);
            for (let k = 0; k < n; k++) A.burst(0.45 * near * (1 - k * 0.18), 1500 + 2600 * A.rnd(), 0.08 + 0.1 * A.rnd(), 'bandpass', 0.5, A.outside, t0 + k * (0.025 + 0.06 * A.rnd()));
            A.burst(0.9 * near, 140, 0.55, 'lowpass', 0.7, A.outside, t0 + 0.01);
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
        src.connect(f).connect(g).connect(A.outside);
        src.start(t0, A.rnd() * 2); src.stop(t0 + dur + 0.1);
        A.track(src, g, null, t0 + dur + 0.1);
    }
}
const _cops = [];
const _cand = [];
