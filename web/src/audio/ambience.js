// The world around the player: rain (a hiss, a patter and single drops), thunder, the
// city (layered noise beds that drift, far-off cars, horns and sirens now and then, never
// one constant hum), the sea, wind in the trees, crickets, police sirens, and traffic
// going by. Sirens, cars going by (engine, tyres and now and then a radio), horns, the
// surf and far-off events are emitters of the spatial pool (spatial.js): placed with
// HRTF or equal-power panning, attenuated, darkened by the air and by buildings in the
// way, Doppler-shifted. What is everywhere (rain, the city's roar, trees, crickets) is a
// bed on the "outside" bus. It also decides which outdoor reverb fits (this.space).

import { MINI } from '../core/edition.js';
import { makeDroplets, makeCrickets, makeEngineLoop, makeCicadas, makeFrogs, makeBirdCalls, engineOf } from './dsp.js';
import { placeProfile } from './places.js';
import { PROFILES } from '../vehicles/carprofiles.js';

// how much city there is to hear in each district, and how much countryside
const URBAN = [1.0, 0.7, 0.6, 0.7, 0.3, 0.65, 0.25, 0.08];
const NATURE = [0, 0, 0.1, 0.05, 0.6, 0.05, 0.3, 1.0];
// (round 11: every engine class has its loop now, so the traffic going by is as varied as the cars)
const PASS_ENGINES = { i4: [2100, 0.25], v6: [1900, 0.25], v8: [1700, 0.25], diesel4: [1800, 0.3], v12: [2600, 0.2],
    i3: [2200, 0.25], i4sport: [2600, 0.3], i6: [2200, 0.25], v8truck: [1500, 0.3], boxer6: [2600, 0.25], v10: [2600, 0.25], dieselhd: [1300, 0.4], electric: [3500, 0.3], bike4: [4500, 0.3] };
// a far car is heard as a whole stream, not one by one: the traffic beyond the nearest few
const FAR_TRAFFIC = 300;
// the bars and clubs whose music is heard in the street (one in some 70-metre squares)
const BAR_CELL = 70, BARS = 2;
const BAR_KIND = { ref: 7, roll: 1, max: 140, pri: 0.8 };
const BOAT_KIND = { ref: 25, roll: 1, max: 600, pri: 0.9 };
// the smoothed place layers (places.js)
const LAYERS = ['urban', 'nature', 'insects', 'frogs', 'birds', 'water', 'boats', 'gulls', 'wind', 'music', 'chatter', 'industry'];
const PASS_KIND = { saloon: 'i4', taxi: 'i4', hatch: 'i4', suv: 'v6', pickup: 'v8', muscle: 'v8', police: 'v8', van: 'diesel4', super: 'v12' };
const SOUND_SPEED = 343;
const SIREN_LOW = 650, SIREN_HIGH = 1540;
const SIRENS = 3;                                     // police sirens heard at once
const CAR_VOICES = { verylow: 3, low: 3, medium: 4, high: 6, ultra: 8, mini: 2 };      // (round 30: verylow and the Mini edition's own)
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

        // ---- (round 11) the places: insects, frogs, birds, lapping water, the wind of open
        // ground, the hum of docks and works, the stream of far traffic; the bars' music and
        // boats offshore are emitters (placed). this.mix holds each layer, moving slowly.
        this.mix = {}; for (const k of LAYERS) this.mix[k] = 0;
        this.prof = {}; this.place = 'suburb'; this.district = -1;
        this.insects = ctx.createGain(); this.insects.gain.value = 0; this.insects.connect(A.sfx);
        this.frogs = ctx.createGain(); this.frogs.gain.value = 0; this.frogs.connect(A.sfx);
        this.birds = ctx.createGain(); this.birds.gain.value = 0; this.birds.connect(A.sfx);
        A.later(() => { A.loop(A.buffer(makeCicadas(ctx.sampleRate, 5.7, 41))).connect(this.insects); });
        A.later(() => { A.loop(A.buffer(makeFrogs(ctx.sampleRate, 6.9, 43))).connect(this.frogs); });
        A.later(() => { A.loop(A.buffer(makeBirdCalls(ctx.sampleRate, 7.3, 1.6, 47))).connect(this.birds); });
        this.lap = A.noiseChannel('bandpass', 420, 0.9, 0, A.pinkBuf);
        const lapM = ctx.createGain(); lapM.gain.value = 0.6;
        this.lap.g.disconnect(); this.lap.g.connect(lapM).connect(A.sfx);
        A.lfo(lapM.gain, 0.37, 0.35); A.lfo(lapM.gain, 0.61, 0.2); A.drift(this.lap.f.detune, 500, 0.05);
        this.openWind = A.noiseChannel('bandpass', 520, 0.45, 0, A.pinkBuf);
        const ow = ctx.createGain(); ow.gain.value = 0.8;
        this.openWind.g.disconnect(); this.openWind.g.connect(ow).connect(A.sfx);
        A.drift(ow.gain, 1.4, 0.025); A.drift(this.openWind.f.detune, 600, 0.02);
        this.hum = A.noiseChannel('lowpass', 85, 0.9, 0, A.brownBuf);
        this.humHi = A.noiseChannel('bandpass', 2400, 3, 0, A.pinkBuf);
        A.drift(this.humHi.f.detune, 300, 0.03);
        this.clankT = 3;
        this.farTraffic = A.noiseChannel('lowpass', 420, 0.6, 0, A.brownBuf);
        const ft = ctx.createGain(); ft.gain.value = 1;
        this.farTraffic.g.disconnect(); this.farTraffic.g.connect(ft).connect(A.sfx);
        A.drift(ft.gain, 0.8, 0.04);
        this.farCount = 0;
        // (layers that stay silent for a few seconds are taken out of the graph, so the audio
        // thread does not compute them: frogs in the city, the docks' hum on the beach. They come
        // back the moment the place asks for them: Sleeper)
        const bed = A.sfx;
        this.sleepers = [[this.insects, bed], [this.frogs, bed], [this.birds, bed], [this.lap.g, lapM], [this.openWind.g, ow], [this.hum.g, bed], [this.humHi.g, bed], [this.farTraffic.g, ft]].map(([g, d]) => new Sleeper(A, g, d));
        // the bars: each an emitter playing one of the radio's loops, heard through the wall (its low end)
        this.bars = [];
        for (let i = 0; i < BARS; i++) {
            const em = S.emitter(BAR_KIND);
            const wall = ctx.createBiquadFilter(); wall.type = 'lowpass'; wall.frequency.value = 380; wall.Q.value = 0.7;
            const g = ctx.createGain(); g.gain.value = 0;
            wall.connect(g).connect(em.input);
            this.bars.push({ em, wall, g, src: null, cell: null, x: 0, z: 0, st: -1 });
        }
        this.barT = 0;
        // a boat going by offshore: an emitter that moves along the water with an outboard's loop
        this.boat = { em: S.emitter(BOAT_KIND, { doppler: true }), g: ctx.createGain(), src: null, t: 0, dur: 0, x0: 0, z0: 0, dx: 0, dz: 0 };
        this.boat.g.gain.value = 0; this.boat.g.connect(this.boat.em.input);
        this.boatT = 8;
        // the siren's echo off the buildings (one for all of them): a delay of a street's width
        // and back, darker, as loud as the street is closed in
        if (ctx.createDelay) {
            this.echoIn = ctx.createGain(); this.echoIn.gain.value = 1;
            this.echo = ctx.createDelay(1); this.echo.delayTime.value = 0.18;
            this.echoLp = ctx.createBiquadFilter(); this.echoLp.type = 'lowpass'; this.echoLp.frequency.value = 2200;
            this.echoG = ctx.createGain(); this.echoG.gain.value = 0;
            this.echoIn.connect(this.echo).connect(this.echoLp).connect(this.echoG).connect(A.outside);
        }

        // ---- the sirens of the patrol cars that are after the player: each its own emitter,
        // with the Doppler shift on its pitch
        this.sirens = [];
        for (let i = 0; i < SIRENS; i++) {
            const em = S.emitter('siren', { doppler: true });
            const sr = this.makeSiren(em.input);
            em.bend(sr.osc.detune);
            sr.em = em; sr.car = null;
            // (its share of the echo: set by distance every frame)
            if (this.echoIn) { sr.echoSend = ctx.createGain(); sr.echoSend.gain.value = 0; sr.out.connect(sr.echoSend).connect(this.echoIn); }
            this.sirens.push(sr);
        }
        this.siren = this.sirens[0];
        this.sirenLfo = this.siren.lfo;

        // ---- traffic going by: emitters, each an engine loop, tyre noise and maybe a radio
        this.loops = {};
        A.later(() => { this.loops.boat = A.buffer([makeEngineLoop(ctx.sampleRate, 1.3, 'outboard', 3200, 0.6, 9)]); });
        for (const name of Object.keys(PASS_ENGINES)) {
            A.later(() => { this.loops[name] = A.buffer([makeEngineLoop(ctx.sampleRate, 1.6, name, PASS_ENGINES[name][0], PASS_ENGINES[name][1], 5)]); });
        }
        this.voices = [];
        for (let i = 0; i < (MINI ? CAR_VOICES.mini : CAR_VOICES.ultra); i++) {      // (round 30: the Mini edition builds only the two it uses)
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
        A.set(this.insects.gain, 0); A.set(this.frogs.gain, 0); A.set(this.birds.gain, 0); A.set(this.lap.g.gain, 0);
        A.set(this.openWind.g.gain, 0); A.set(this.hum.g.gain, 0); A.set(this.humHi.g.gain, 0); A.set(this.farTraffic.g.gain, 0);
        for (const b of this.bars) b.em.off();
        this.boat.em.off();
        for (const sr of this.sirens) { A.set(sr.gain, 0); sr.em.off(); }
        for (const vo of this.voices) vo.em.off();
    }

    update(dt, game, v) {
        const A = this.A, world = game.world, w = world.weather;
        const P = game.playerPos(), cam = game.camera, L = cam.position;
        const roofed = v && (v.type === 'car' || v.type === 'plane' || v.type === 'heli') ? 1 : 0;

        // ---- what kind of place this is, looked up now and then
        this.slowT -= dt;
        if (this.slowT <= 0) {
            this.slowT = 0.4;
            const plan = world.plan, d = plan.district(P.x, P.z);
            const h = game.hour === undefined ? 12 : game.hour;
            // (round 11) the place's profile: the old island's first eight districts keep their own
            // city and country levels; every other district is heard by its kind (places.js)
            const pr = placeProfile(d, h, this.prof);
            this.district = d; this.place = pr.kind;
            this.urban = URBAN[d] === undefined ? pr.urban / Math.max(0.45, 1 - 0.55 * pr.night) : URBAN[d];
            this.nature = NATURE[d] === undefined ? pr.nature : NATURE[d];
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
            // which outdoor reverb: a roof overhead (a parking deck, a tunnel, a bridge), tall walls
            // close by, houses, or open land (world.audioSpace: a piece of the game that knows better)
            const roof = world.audioSpace ? null : this.roofKind(world, L, cam);
            this.space = world.audioSpace || roof || (this.enclosure > 0.5 ? 'canyon' : (this.enclosure > 0.18 || this.urban > 0.35) ? 'suburb' : 'open');
        }
        this.places(dt, game, P, L, w);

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
        if (this.coast > 0) this.surfEm.set(P.x + this.seaX * 55, 0.5, P.z + this.seaZ * 55, 2.4 * (A.talkDuck || 1));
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
            if (c.y0 > L.y + 1.5 && c.y0 < L.y + 14 && Math.abs(L.x - c.x) < (c.hx || c.r || 0) && Math.abs(L.z - c.z) < (c.hz || c.r || 0)) return c;
        }
        return null;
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
        // (the echo: a street's width there and back, louder between tall buildings and under a roof)
        if (this.echoG) {
            const sp = this.space, encl = sp === 'tunnel' || sp === 'underpass' || sp === 'garage' ? 0.9 : this.enclosure;
            A.set(this.echoG.gain, Math.round(0.45 * encl * 100) / 100, 0.5);
            A.set(this.echo.delayTime, sp === 'tunnel' ? 0.09 : encl > 0.5 ? 0.16 : 0.24, 0.5);
        }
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
            if (!c) { A.set(sr.gain, 0, 0.25); sr.em.off(); if (sr.echoSend) A.set(sr.echoSend.gain, 0, 0.1); continue; }
            const p = c.group.position, d = Math.hypot(p.x - L.x, p.z - L.z);
            // close by they switch to the yelp
            A.set(sr.lfo, d < 45 ? 3.3 : 0.24, 0.4);
            A.set(sr.gain, 0.2, 0.12);
            sr.em.set(p.x, (p.y || 0) + 1.4, p.z, 1, c.vel ? c.vel.x : 0, 0, c.vel ? c.vel.z : 0);
            // (round 11) its echo off the facades: as loud as it reaches us, and as the street is closed in
            if (sr.echoSend) A.set(sr.echoSend.gain, Math.round(Math.min(1, 14 / Math.max(14, d)) * 1000) / 1000, 0.1);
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
            let far = 0;
            for (let k = 0; k < agents.length; k++) {
                const a = agents[k], d2 = (a.x - L.x) * (a.x - L.x) + (a.z - L.z) * (a.z - L.z);
                if (d2 < 95 * 95) cand.push({ a, d2 });
                else if (d2 < FAR_TRAFFIC * FAR_TRAFFIC) far += 95 / Math.sqrt(d2);       // (a far car counts for less)
            }
            if (game.police) for (const u of game.police.units) {
                const c = u.car;
                if (!c || c.siren || c === game.vehicle || !c.group) continue;
                const p = c.group.position, d2 = (p.x - L.x) ** 2 + (p.z - L.z) ** 2;
                if (d2 < 95 * 95 && Math.abs(c.speed || 0) > 1) cand.push({ a: c, d2 });
            }
            cand.sort((x, y) => x.d2 - y.d2);
            // (the cars that do not get a voice of their own join the stream of far traffic)
            for (let k = n; k < cand.length; k++) far += 0.8;
            this.farCount = far;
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
            if (vo.src) A.set(vo.src.playbackRate, Math.round((0.75 + sp / 30) * (vo.rate || 1) * (A.pitchK || 1) * 200) / 200, 0.06);
            A.set(vo.eg.gain, Math.round((0.07 + 0.43 * Math.min(1, sp / 10)) * 100) / 100, 0.2);         // (an idling car is quieter)
            A.set(vo.tg.gain, Math.round(Math.pow(Math.min(1.6, sp / 15), 1.5) * 0.9 * 100) / 100, 0.1);
            vo.em.set(x, y + 0.6, z, 1.6, vx, 0, vz);
            if (a.nhRadio !== vo.radioOn) this.tune(vo, a);          // switched on or off
        }
    }
    take(vo, a, game) {
        const A = this.A;
        const name = this.engineName(a), buf = this.loops[name] || this.loops[PASS_KIND[a.kind] || 'i4'];
        if (!buf) return;
        // (the loop was made at one speed: a motor that turns faster plays it faster)
        vo.rate = name === 'bike4' ? 1.1 : 1;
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

    // (round 11) The engine of a car going by: its model's (dsp.js engineOf, with the model's
    // profile from the showroom list), so a V12 sounds like one and a bus like a bus.
    engineName(a) {
        if (a.nhEngine) return a.nhEngine;
        let e = 'i4';
        try { e = engineOf(a.group ? a : { type: a.type || 'car', kind: a.kind, profile: PROFILES[a.kind], spec: PROFILES[a.kind] && PROFILES[a.kind].phys }); } catch (err) { e = PASS_KIND[a.kind] || 'i4'; }
        if (!PASS_ENGINES[e]) e = { v8police: 'v8', v8flat: 'v10', boxer4: 'i4', outboard: 'v6', flat4: 'i4', airboat: 'v6', heli: 'v6' }[e] || PASS_KIND[a.kind] || 'i4';
        a.nhEngine = e;
        return e;
    }

    // What kind of roof is over the listener: a 'tunnel' (roofed for twenty metres ahead and
    // behind), a 'garage' (a low, wide concrete deck: a parking garage), an 'underpass' (a bridge
    // deck), or null for the open sky.
    roofKind(world, L, cam) {
        const c = this.overhead(world, L);
        if (!c) return null;
        if (c === true) return 'underpass';
        const low = c.y0 - L.y < 4.6, wide = (c.hx || c.r || 0) > 12 && (c.hz || c.r || 0) > 12;
        if (low && wide) return 'garage';
        const m = cam && cam.matrixWorld ? cam.matrixWorld.elements : null;
        const fx = m ? -m[8] : 0, fz = m ? -m[10] : 1, fl = Math.hypot(fx, fz) || 1;
        let n = 0;
        for (const k of [-20, -10, 10, 20]) if (this.overhead(world, { x: L.x + fx / fl * k, y: L.y, z: L.z + fz / fl * k })) n++;
        return n >= 3 ? 'tunnel' : 'underpass';
    }

    // Every frame: the place's layers, moving towards its profile over a few seconds.
    places(dt, game, P, L, w) {
        const A = this.A, pr = this.prof, mix = this.mix, ctx = A.ctx;
        if (!pr.kind) return;
        const k = 1 - Math.exp(-dt / 2.5), rain = w.rain || 0, wind = w.wind || 0;
        for (const key of LAYERS) mix[key] += ((pr[key] || 0) - mix[key]) * k;
        const bm = this.bedMix, wet = 1 - 0.7 * rain;
        A.set(this.insects.gain, Math.round(mix.insects * 0.09 * wet * bm * 1000) / 1000, 1.2);
        // (frogs sing louder after rain)
        A.set(this.frogs.gain, Math.round(mix.frogs * 0.13 * (1 + 0.6 * (w.wet || 0)) * bm * 1000) / 1000, 1.2);
        A.set(this.birds.gain, Math.round(mix.birds * 0.11 * wet * bm * 1000) / 1000, 1.2);
        A.set(this.lap.g.gain, Math.round(Math.max(mix.water, this.coast * 0.4) * 0.08 * bm * 1000) / 1000, 1.2);
        A.set(this.openWind.g.gain, Math.round(mix.wind * (0.035 + 0.06 * wind) * bm * 1000) / 1000, 1.2);
        A.set(this.hum.g.gain, Math.round(mix.industry * 0.12 * bm * 1000) / 1000, 1.2);
        A.set(this.humHi.g.gain, Math.round(mix.industry * 0.012 * bm * 1000) / 1000, 1.2);
        // the stream of far traffic follows how many cars there really are out there
        const ft = Math.min(1, Math.sqrt(this.farCount / 25));
        A.set(this.farTraffic.g.gain, Math.round(ft * 0.12 * Math.max(0.3, this.urban) * bm * 1000) / 1000, 1.5);
        // a clank from the works now and then
        if (mix.industry > 0.2) {
            this.clankT -= dt * mix.industry;
            if (this.clankT <= 0) {
                this.clankT = 2 + 6 * A.rnd();
                const a = A.rnd() * 6.283, r = 30 + 60 * A.rnd();
                A.at(L.x + Math.cos(a) * r, L.y + 2, L.z + Math.sin(a) * r).impact(4 + 8 * A.rnd(), false, 'prop');
            }
        }
        for (const z of this.sleepers) z.update(dt);
        this.barMusic(dt, game, L, mix.music);
        this.boats(dt, L, mix.boats);
    }

    // The bars and clubs of a lively street: some squares of the map have one (always the same
    // ones, so the music stays where it is as you walk past), and the nearest few play.
    barMusic(dt, game, L, level) {
        const A = this.A, R = A.radio;
        this.barT -= dt;
        if (this.barT <= 0) {
            this.barT = 1;
            const loops = R && R.loops;
            const want = [];
            if (level > 0.05 && loops && loops.length) {
                const cx = Math.floor(L.x / BAR_CELL), cz = Math.floor(L.z / BAR_CELL);
                for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
                    const h = hash(cx + i, cz + j);
                    if ((h & 1023) / 1024 > 0.25 + 0.45 * level) continue;      // (busier places have more bars)
                    const x = (cx + i + 0.2 + 0.6 * ((h >>> 10) & 255) / 255) * BAR_CELL, z = (cz + j + 0.2 + 0.6 * ((h >>> 18) & 255) / 255) * BAR_CELL;
                    want.push({ key: `${cx + i},${cz + j}`, x, z, st: (h >>> 26) % loops.length, d: Math.hypot(x - L.x, z - L.z) });
                }
                want.sort((a, b) => a.d - b.d);
                want.length = Math.min(want.length, BARS);
            }
            for (const b of this.bars) if (b.cell && !want.some((w2) => w2.key === b.cell)) { b.cell = null; b.em.off(); }
            for (const w2 of want) {
                if (this.bars.some((b) => b.cell === w2.key)) continue;
                const b = this.bars.find((x) => !x.cell);
                if (!b) break;
                if (b.st !== w2.st || !b.src) {
                    if (b.src) { try { b.src.stop(); } catch (e) { /* stopped */ } b.src.disconnect(); }
                    b.src = A.loop(loops[w2.st]); b.src.connect(b.wall); b.st = w2.st;
                }
                b.cell = w2.key; b.x = w2.x; b.z = w2.z;
            }
        }
        for (const b of this.bars) {
            if (!b.cell) continue;
            // (close to the door the whole band, further off only the bass through the walls)
            const d = Math.hypot(b.x - L.x, b.z - L.z);
            A.set(b.wall.frequency, d < 14 ? 2600 : d < 30 ? 900 : 380, 0.4);
            // (music from the bars goes down under dialogue, like the radio)
            A.set(b.g.gain, Math.round(Math.min(1, level * 1.4) * 0.3 * (A.talkDuck === 1 || !A.talkDuck ? 1 : 0.4) * 100) / 100, A.talkDuck < 1 ? 0.15 : 0.8);
            b.em.set(b.x, (L.y || 0) + 1.5, b.z, 1);
        }
    }

    // Now and then a boat goes by offshore, on the sea's side, its outboard rising and falling
    // with the Doppler shift.
    boats(dt, L, level) {
        const A = this.A, b = this.boat, buf = this.loops.boat;
        if (b.dur > 0) {
            b.t += dt;
            const u = b.t / b.dur;
            if (u >= 1) { b.dur = 0; b.em.off(); A.set(b.g.gain, 0, 0.3); return; }
            const x = b.x0 + b.dx * b.t, z = b.z0 + b.dz * b.t;
            A.set(b.g.gain, Math.round(Math.sin(Math.PI * u) * 0.6 * 100) / 100, 0.3);
            b.em.set(x, 0.6, z, 1, b.dx, 0, b.dz);
            return;
        }
        if (level < 0.05 || !buf || this.coast <= 0) return;
        this.boatT -= dt * level;
        if (this.boatT > 0) return;
        this.boatT = 14 + 22 * A.rnd();
        // out on the water, crossing in front of the listener's sea side
        const off = 70 + 90 * A.rnd(), sx = this.seaX, sz = this.seaZ, tx = -sz, tz = sx, dir = A.rnd() < 0.5 ? 1 : -1, speed = 9 + 9 * A.rnd();
        b.dur = 260 / speed; b.t = 0;
        b.x0 = L.x + sx * off - tx * 130 * dir; b.z0 = L.z + sz * off - tz * 130 * dir;
        b.dx = tx * speed * dir; b.dz = tz * speed * dir;
        if (!b.src) { b.src = A.loop(buf); b.src.connect(b.g); b.em.bend(b.src.detune); }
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
// A layer that sleeps: out of the graph while its level has been nothing for four seconds,
// back in as soon as its level rises (it is at nothing then, so the change cannot click). Not
// when rendering to a file, where the whole timeline is laid down before a sample is made.
export class Sleeper {
    constructor(A, g, dest) {
        this.A = A; this.g = g; this.idle = 0; this.on = true;
        this.dest = dest;
    }
    update(dt) {
        const A = this.A, g = this.g, want = g.gain.nhValue || 0;
        if (A.offline) return;
        if (want > 0) {
            this.idle = 0;
            if (!this.on) { this.on = true; g.connect(this.dest); }
        } else if (this.on && (this.idle += dt) > 4 && this.dest) { this.on = false; try { g.disconnect(this.dest); } catch (e) { /* gone */ } }
    }
}
function hash(x, z) { let h = (x * 374761393 + z * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; }
