// The sound of whatever the player is driving: the engine (firing pulses, engine.js),
// turbo and supercharger, jet engines, tyres on the road (rolling noise by speed and
// surface, squeal by slip, gravel and grass), a scrape along a wall, wind, the horn, the
// indicator relay, a boat's wash. Everything is a few long-lived nodes whose parameters
// are moved every frame; nothing is created per frame.

import { EngineSynth } from './engine.js';
import { ENGINES, engineOf, makeGravel } from './dsp.js';

// a horn's reed: plenty of upper harmonics, which is where its bite is
const HORN_PARTIALS = [0, 1, 0.92, 0.78, 0.82, 0.62, 0.5, 0.42, 0.3, 0.22, 0.15, 0.1, 0.07];
const HORNS = { car: [420, 516], bike: [520, 655], boat: [300, 372], truck: [338, 418] };

// the engine against the rest: guns, explosions and crashes are louder than an engine at full revs
const ENGINE_LEVEL = 0.7;
// (round 30) the crackle under the tyres on each ground: how loud, and how bright
// and the rush of a slide on it (the slide channel: the water pushed aside on a wet road, stones and dust
// thrown on dirt, a soft heavy whoosh of sand; grass has its own channel); slideHz: where its band sits
const SURF_SOUND = {
    road: { crackle: 0, crackleHz: 4600, slide: 0.5, slideHz: 1600 },
    dirt: { crackle: 0.34, crackleHz: 4600, slide: 0.42, slideHz: 1100 },
    grass: { crackle: 0.08, crackleHz: 2600, slide: 0, slideHz: 600 },
    sand: { crackle: 0.22, crackleHz: 1800, slide: 0.5, slideHz: 520 },
};
const onGroundNow = (v) => Math.min(1, (v.groundedCount === undefined ? 4 : v.groundedCount) / 3);

export class VehicleSound {
    constructor(A) {
        this.A = A;
        const ctx = A.ctx;
        this.last = null;
        this.cfg = { ...ENGINES.i4 };
        this.ignWant = 0; this.ignSet = 0;
        this.engineMix = 1;              // the sound test turns the engine down to hear the rest
        this.spool = 0; this.prevLoad = 0; this.blowT = 0;
        this.surfT = 0; this.offroad = 0; this.sand = 0;
        this.skidOn = false; this.scrape = 0;
        this.airT = 0; this.prevVy = 0; this.bumpT = 0; this.rollWet = 0;
        this.indT = 0; this.indOff = 0; this.indOn = false; this.blink = 0; this.hornOn = false;

        // ---- engine
        this.engine = new EngineSynth(ctx, this.cfg, 7);
        this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 7000; this.tone.Q.value = 0.5;
        this.out = ctx.createGain(); this.out.gain.value = 0;
        // (round 11) the perspective: from outside the exhaust's low end carries; from the seat
        // the intake and the valve gear come forward and the highs are kept out by the cabin
        this.exhaust = ctx.createBiquadFilter(); this.exhaust.type = 'lowshelf'; this.exhaust.frequency.value = 180; this.exhaust.gain.value = 0;
        this.cabinMid = ctx.createBiquadFilter(); this.cabinMid.type = 'peaking'; this.cabinMid.frequency.value = 1400; this.cabinMid.Q.value = 0.8; this.cabinMid.gain.value = 0;
        this.engine.out.connect(this.exhaust).connect(this.cabinMid).connect(this.tone).connect(this.out).connect(A.sfx);
        this.popT = 0; this.liftT = 0; this.view = 'outside';

        // ---- turbo (a whistle and a hiss that lag behind the throttle), supercharger
        this.turbo = ctx.createOscillator(); this.turbo.frequency.value = 3000;
        this.turboG = ctx.createGain(); this.turboG.gain.value = 0;
        this.turbo.connect(this.turboG).connect(A.sfx); this.turbo.start();
        A.lfo(this.turbo.detune, 6.3, 9);
        this.turboHiss = A.noiseChannel('bandpass', 6500, 1.2, 0);
        this.blower = ctx.createOscillator(); this.blower.type = 'sawtooth'; this.blower.frequency.value = 400;
        this.blowerF = ctx.createBiquadFilter(); this.blowerF.type = 'bandpass'; this.blowerF.frequency.value = 1200; this.blowerF.Q.value = 2.5;
        this.blowerG = ctx.createGain(); this.blowerG.gain.value = 0;
        this.blower.connect(this.blowerF).connect(this.blowerG).connect(A.sfx); this.blower.start();

        // ---- jet: a roar, a hiss, two turbine whistles, and the afterburner's crackle
        this.jetRoar = A.noiseChannel('lowpass', 500, 0.6, 0, A.brownBuf);
        this.jetHiss = A.noiseChannel('bandpass', 3200, 0.5, 0, A.pinkBuf);
        this.jetWhine = ctx.createGain(); this.jetWhine.gain.value = 0; this.jetWhine.connect(A.sfx);
        this.jetOsc = [1, 1.317].map((k) => { const o = ctx.createOscillator(); o.frequency.value = 2000 * k; o.connect(this.jetWhine); o.start(); A.lfo(o.detune, 4.1 * k, 7); return o; });
        this.burner = A.noiseChannel('lowpass', 220, 0.8, 0, A.brownBuf);
        this.burnerAM = ctx.createGain(); this.burnerAM.gain.value = 0;
        A.loop(A.brownBuf, 0.35).connect(this.burnerAM).connect(this.burner.g.gain);

        // ---- tyres and road
        this.roll = A.noiseChannel('bandpass', 700, 0.6, 0, A.pinkBuf);
        A.drift(this.roll.f.detune, 500, 0.02);
        this.rumble = A.noiseChannel('lowpass', 110, 0.7, 0, A.brownBuf);
        this.spray = A.noiseChannel('highpass', 3200, 0.5, 0);
        this.gravelF = ctx.createBiquadFilter(); this.gravelF.type = 'lowpass'; this.gravelF.frequency.value = 9000;
        this.gravelG = ctx.createGain(); this.gravelG.gain.value = 0;
        this.gravelF.connect(this.gravelG).connect(A.sfx);
        this.gravelSrc = null;
        A.later(() => { this.gravelSrc = A.loop(A.buffer([makeGravel(ctx.sampleRate, 3.3, 240, 4)])); this.gravelSrc.connect(this.gravelF); });
        // squeal: narrow bands of noise that follow the slip, never quite steady
        this.squealG = ctx.createGain(); this.squealG.gain.value = 0; this.squealG.connect(A.sfx);
        const sq = A.loop(A.noiseBuf);
        this.squeal = [[1, 22, 1], [2.07, 16, 0.35], [3.2, 10, 0.12]].map(([k, q, g]) => {
            // two filters in a row: the band is narrow and what is outside it falls away fast
            const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1000 * k; f.Q.value = q;
            const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1000 * k; f2.Q.value = q * 0.4;
            const gg = ctx.createGain(); gg.gain.value = g * 7;
            sq.connect(f2).connect(f).connect(gg).connect(this.squealG);
            for (const x of [f, f2]) { A.lfo(x.detune, 5.3, 28); A.lfo(x.detune, 8.7, 17); }
            A.drift(f.detune, 260, 0.05);
            f.wide = f2;
            return f;
        });
        // scrape: metal dragged along a wall
        this.scrapeG = ctx.createGain(); this.scrapeG.gain.value = 0; this.scrapeG.connect(A.sfx);
        const sc = A.loop(A.noiseBuf);
        this.scrapeF = [];
        for (const [fq, q, g] of [[1250, 5, 1], [2900, 6, 0.7], [5200, 4, 0.4]]) {
            const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = q; f.nhBase = fq; this.scrapeF.push(f);
            const gg = ctx.createGain(); gg.gain.value = g;
            sc.connect(f).connect(gg).connect(this.scrapeG);
            A.drift(f.detune, 900, 0.3);
        }
        // and it judders
        this.scrapeRough = ctx.createGain(); this.scrapeRough.gain.value = 0.8;
        this.scrapeG.disconnect(); this.scrapeG.connect(this.scrapeRough).connect(A.sfx);
        A.drift(this.scrapeRough.gain, 1.6, 0.45);

        // ---- (round 30) more of what the tyres say about the ground:
        //   grass  a soft brushing swish and the thud of clods (no crackle of stones)
        //   wet    a slide on a wet road does not sing, it hisses and squelches as the water is pushed aside
        //   scrub  a tyre pushed wide at the edge of grip (before it squeals): a low, broad rasp
        this.grass = A.noiseChannel('lowpass', 900, 0.6, 0, A.pinkBuf);
        // (the clumps: its level wanders, on a node of its own after the channel's gain, so that at 0 it is silent)
        const clumps = ctx.createGain(); clumps.gain.value = 1;
        this.grass.g.disconnect(); this.grass.g.connect(clumps).connect(A.sfx);
        A.drift(clumps.gain, 0.5, 0.5);
        this.wetSlide = A.noiseChannel('bandpass', 2300, 0.55, 0, A.pinkBuf);
        A.drift(this.wetSlide.f.detune, 400, 0.4);
        this.scrub = A.noiseChannel('bandpass', 1100, 0.9, 0, A.pinkBuf);
        A.drift(this.scrub.f.detune, 300, 0.2);
        this.surface = 'road'; this.limT = 0; this.limits = 0;

        // ---- wind: a band of noise that climbs with speed, with gusts
        this.wind = A.noiseChannel('bandpass', 400, 0.5, 0, A.pinkBuf);
        this.gust = ctx.createGain(); this.gust.gain.value = 1;
        this.wind.g.disconnect(); this.wind.g.connect(this.gust).connect(A.sfx);
        A.drift(this.gust.gain, 1.1, 0.03);
        this.buffet = A.noiseChannel('lowpass', 70, 0.7, 0, A.brownBuf);

        // ---- a boat's wash
        this.water = A.noiseChannel('bandpass', 650, 0.45, 0, A.pinkBuf);
        const lap = ctx.createGain(); lap.gain.value = 0.8;
        this.water.g.disconnect(); this.water.g.connect(lap).connect(A.sfx);
        A.drift(lap.gain, 1.2, 0.06);
        this.slap = A.noiseChannel('lowpass', 260, 0.6, 0, A.brownBuf);

        // ---- horn: two reeds a third apart through the horn's own resonance
        this.hornGain = ctx.createGain(); this.hornGain.gain.value = 0;
        const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 2300; body.Q.value = 0.9; body.gain.value = 9;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
        const wave = ctx.createPeriodicWave(new Float32Array(HORN_PARTIALS.length), new Float32Array(HORN_PARTIALS));
        this.reeds = HORNS.car.map((f, i) => {
            const o = ctx.createOscillator(); o.setPeriodicWave(wave); o.frequency.value = f;
            const g = ctx.createGain(); g.gain.value = i ? 0.8 : 1;
            o.connect(g).connect(hp); o.start();
            A.lfo(o.detune, 5.1 + i * 1.7, 4);
            return o;
        });
        hp.connect(body).connect(this.hornGain).connect(A.sfx);
    }

    // (round 11) Pops and crackle from the exhaust after a lift: a few sharp cracks over half a
    // second, each a short burst of bright noise and a low knock, getting further apart.
    crackle(k) {
        const A = this.A;
        if (!(k > 0.05)) return;
        let t = A.now() + 0.04;
        const n = 2 + Math.floor(A.rnd() * 4);
        for (let i = 0; i < n; i++) {
            const g = k * (0.5 + 0.5 * A.rnd()) * (1 - i * 0.12);
            A.burst(0.6 * g, 1400 + 2200 * A.rnd(), 0.02 + 0.02 * A.rnd(), 'bandpass', 0.9, A.veh, t);
            A.burst(0.35 * g, 4500, 0.012, 'highpass', 0.7, A.veh, t);
            A.shots.ping(t, 60 + 40 * A.rnd(), 0.3 * g, 0.05, A.veh, 0.6);
            t += 0.05 + 0.11 * A.rnd() * (1 + i * 0.4);
        }
        this.pops = (this.pops || 0) + n;
    }

    // Everything down (the game is paused or on the title screen).
    quiet(keepWind) {
        const A = this.A;
        A.set(this.out.gain, 0); A.set(this.turboG.gain, 0); A.set(this.turboHiss.g.gain, 0); A.set(this.blowerG.gain, 0);
        A.set(this.jetRoar.g.gain, 0); A.set(this.jetHiss.g.gain, 0); A.set(this.jetWhine.gain, 0); A.set(this.burner.g.gain, 0); A.set(this.burnerAM.gain, 0);
        A.set(this.roll.g.gain, 0); A.set(this.rumble.g.gain, 0); A.set(this.spray.g.gain, 0); A.set(this.gravelG.gain, 0);
        A.set(this.squealG.gain, 0); A.set(this.scrapeG.gain, 0); A.set(this.buffet.g.gain, 0);
        A.set(this.grass.g.gain, 0); A.set(this.wetSlide.g.gain, 0); A.set(this.scrub.g.gain, 0);
        if (!keepWind) A.set(this.wind.g.gain, 0);
        A.set(this.water.g.gain, 0); A.set(this.slap.g.gain, 0); A.set(this.hornGain.gain, 0);
    }

    ignition(want) {
        this.ignWant = want;
        const p = this.engine.params;
        if (!p || this.ignSet === want) return;
        const t = this.A.now();
        p.ignition.cancelScheduledValues(t);
        p.ignition.setValueAtTime(0, t);
        if (want) p.ignition.setValueAtTime(want, t + 0.04);
        this.ignSet = want;
    }

    update(dt, game, v) {
        const A = this.A, e = this.engine.params;
        // ---- getting in, getting out
        if (v !== this.last) {
            const was = this.last;
            this.last = v;
            this.ignSet = -1;
            if (v) {
                const jet = v.type === 'plane' && v.T && v.T.kind === 'jet';
                if (!jet) {
                    const base = ENGINES[engineOf(v)];
                    this.cfg = { ...base, idle: (v.spec && v.spec.idle) || base.idle, redline: (v.spec && v.spec.redline) || base.redline };
                    // (round 30: an engine of the garage's designer: its own number of cylinders or rotors, and a louder exhaust)
                    if (v.engineCyl > 0 && v.engineCyl !== base.cyl && !base.ev) { const n = Math.min(32, v.engineCyl); this.cfg.cyl = n; this.cfg.fire = Array.from({ length: n }, (_, i) => i / n); if (base.bank) this.cfg.bank = Array.from({ length: n }, (_, i) => i % 2); }
                    if (v.spec && v.spec.loud > 1) { this.cfg.gain = base.gain * Math.min(1.6, 0.75 + 0.25 * v.spec.loud); this.cfg.pops = base.pops * (v.spec.crackle ? 2.5 : 1.4); if (base.lp) this.cfg.lp = [base.lp[0] * 1.2, base.lp[1] * 1.25]; }
                    this.engine.setType(this.cfg);
                }
                this.ignWant = jet ? 0 : Math.abs(v.speed || 0) > 2 ? 2 : 1;
                const hk = v.hornTones || (v.type === 'bike' ? HORNS.bike : v.type === 'boat' ? HORNS.boat : v.kind === 'pickup' || v.kind === 'van' || v.kind === 'suv' ? HORNS.truck : HORNS.car);       // (a body shop's horn: v.hornTones)
                for (let i = 0; i < 2; i++) A.set(this.reeds[i].frequency, hk[i], 0.01);
                if (v.type === 'car') A.shots.door(A.now(), true);
            } else {
                this.ignWant = 0;
                if (was && was.type === 'car') A.shots.door(A.now(), false);
            }
            this.spool = 0; this.indOn = false; this.indT = 0; this.gear = undefined;
        }
        if (this.ignSet !== this.ignWant) this.ignition(this.ignWant);
        if (!v) {
            this.quiet(true);
            // on foot: only the weather's wind
            A.set(this.wind.g.gain, (0.012 + 0.03 * game.world.weather.wind) * (A.spaces.indoor ? 0.1 : 1), 0.5);
            A.set(this.wind.f.frequency, 380, 0.5);
            return;
        }
        const type = v.type, speed = Math.abs(v.speed || 0);
        const jet = type === 'plane' && v.T && v.T.kind === 'jet';
        const bonnet = game.rig && game.rig.mode === 1;
        const rpm = v.rpm || 1000, red = this.cfg.redline;
        let load = v.load !== undefined ? v.load : v.controls.throttle;
        if (type === 'plane') load = v.throttle;
        if (type === 'car' && v.shiftTimer > 0.05) load *= 0.2;       // the throttle is lifted for a gear change
        const rn = Math.min(1, rpm / red);
        // (round 30) the rev limiter: flat out against the red line the ignition is cut and let back
        // in a dozen times a second, the stutter every driver knows (not on an electric motor or a jet)
        if (!this.cfg.ev && !jet && type !== 'heli' && rn > 0.975 && load > 0.8) {
            this.limT += dt;
            const ph = (this.limT * 13) % 1;
            if (ph < 0.38) load *= 0.08;
            if (this.limT > 0.05 && ph < (this.limPh || 0)) this.limits++;
            this.limPh = ph;
        } else this.limT = 0;
        // ---- engine
        if (e && !jet) {
            // (round 11: in slow motion the engine drops in pitch with the game's clock: audio.setTimeScale)
            A.set(e.rpm, Math.round(rpm * (A.pitchK || 1)), 0.025);
            A.set(e.load, Math.round(load * 100) / 100, 0.03);
        }
        // (round 11) inside or outside: from the seat of a car with a roof the cabin keeps the
        // highs out and the intake roar and valve gear come forward; outside, behind it, the
        // exhaust's low end. A bike, a boat or an open car is "inside" with nothing in between.
        const shutIn = bonnet && type === 'car' && !(v.spec && v.spec.open) && !v.convertible;
        this.view = bonnet ? (shutIn ? 'cabin' : 'seat') : 'outside';
        A.set(this.out.gain, jet ? 0 : (bonnet ? 1.15 : 1.0) * ENGINE_LEVEL * this.engineMix, 0.08);
        A.set(this.tone.frequency, shutIn ? 4800 : bonnet ? 12000 : 7000, 0.2);
        A.set(this.exhaust.gain, 0, 0.3);
        A.set(this.cabinMid.gain, shutIn ? 3.5 : bonnet ? 1.5 : 0, 0.3);
        // ---- turbo and supercharger (a factory turbo where the engine has one: cfg.turbo)
        const turbo = Math.max(v.turboWhine || 0, this.cfg.turbo || 0), blower = v.superWhine || 0;
        const want = load * Math.max(0, Math.min(1, (rn - 0.2) / 0.45));
        this.spool += (want - this.spool) * (1 - Math.exp(-dt / (want > this.spool ? 0.45 : 0.18)));
        if (turbo) {
            A.set(this.turbo.frequency, Math.round(2600 + 8200 * this.spool), 0.05);
            A.set(this.turboG.gain, Math.min(0.03, 0.011 * turbo) * this.spool * this.spool * this.engineMix, 0.05);
            A.set(this.turboHiss.g.gain, Math.min(0.06, 0.02 * turbo) * this.spool * this.engineMix, 0.05);
            this.blowT -= dt;
            if (this.prevLoad > 0.6 && load < 0.25 && this.spool > 0.4 && this.blowT <= 0) { this.blowT = 0.8; A.shots.blowoff(this.spool * Math.min(1, turbo / 2) * this.engineMix); }
        } else { A.set(this.turboG.gain, 0); A.set(this.turboHiss.g.gain, 0); }
        if (blower) {
            const f = rpm * 0.085;
            A.set(this.blower.frequency, Math.round(f), 0.04);
            A.set(this.blowerF.frequency, Math.round(Math.min(6000, f * 3)), 0.04);
            A.set(this.blowerG.gain, Math.min(0.05, 0.02 * blower) * (0.25 + 0.75 * load) * this.engineMix, 0.05);
        } else A.set(this.blowerG.gain, 0);
        // ---- (round 11) lift off at high revs: a sporty exhaust pops and crackles for a moment
        this.popT -= dt;
        if (type !== 'plane' && (this.cfg.pops || 0) >= 6 && this.prevLoad > 0.7 && load < 0.15 && rn > 0.55 && this.popT <= 0) {
            this.popT = 1.2;
            this.crackle(Math.min(1, this.cfg.pops / 14) * rn * this.engineMix * (bonnet ? 0.7 : 1));
        }
        this.prevLoad = load;
        // ---- a gear change: the clunk, and on a tuned car a crack from the exhaust
        if (type === 'car' && v.gear !== undefined) {
            if (this.gear !== undefined && v.gear !== this.gear && this.gear > 0 && v.gear > 0 && speed > 2) {
                const up = v.gear > this.gear, tuned = (turbo || blower) ? 1 : 0;
                A.shots.shift(up, up && tuned && this.shiftLoad > 0.6 ? 0.5 + 0.25 * Math.min(2, turbo + blower) : 0);
            }
            this.gear = v.gear;
            this.shiftLoad = Math.max(load, (this.shiftLoad || 0) * Math.exp(-dt / 0.3));
        }
        // ---- jet
        if (jet) {
            const th = v.throttle, ab = th > 0.9 ? 1 : 0;
            A.set(this.jetRoar.g.gain, (0.28 + 0.62 * th) * this.engineMix, 0.2);
            A.set(this.jetRoar.f.frequency, Math.round(260 + 700 * th), 0.2);
            A.set(this.jetHiss.g.gain, (0.06 + 0.38 * th) * this.engineMix, 0.2);
            A.set(this.jetHiss.f.frequency, Math.round(2200 + 2600 * th), 0.2);
            A.set(this.jetWhine.gain, (0.012 + 0.012 * th) * this.engineMix, 0.2);
            for (let i = 0; i < 2; i++) A.set(this.jetOsc[i].frequency, Math.round((1500 + 2400 * th) * (i ? 1.317 : 1)), 0.4);
            A.set(this.burner.g.gain, ab * 0.45 * this.engineMix, 0.15);
            A.set(this.burnerAM.gain, ab * 0.5 * this.engineMix, 0.15);
        } else {
            A.set(this.jetRoar.g.gain, 0); A.set(this.jetHiss.g.gain, 0); A.set(this.jetWhine.gain, 0); A.set(this.burner.g.gain, 0); A.set(this.burnerAM.gain, 0);
        }
        // ---- what the wheels are on (looked up a few times a second)
        const wheels = type === 'car' || type === 'bike' || (type === 'plane' && v.onGround);
        this.surfT -= dt;
        if (this.surfT <= 0 && wheels) {
            this.surfT = 0.2;
            // (round 30) the car's own physics knows what its tyres are on (vehicles/realperf.js surfaceAt:
            // road, dirt, grass, sand); anything else is looked up from the road network as before
            let sf = typeof v.surface === 'string' && SURF_SOUND[v.surface] ? v.surface : null;
            if (!sf) {
                const p = v.group.position, plan = game.world.plan;
                const nr = plan.nearestRoad ? plan.nearestRoad(p.x, p.z, 16) : null;
                const h = plan.heightAt ? plan.heightAt(p.x, p.z) : 10;
                sf = type === 'plane' || (nr && nr.dist < 12) ? 'road' : h < 2.2 ? 'sand' : 'dirt';
            }
            this.surface = sf;
            this.offroad = sf === 'road' ? 0 : 1;
            this.sand = sf === 'sand' ? 1 : 0;
        }
        const onGround = !wheels ? 0 : type === 'car' ? Math.min(1, (v.groundedCount === undefined ? 4 : v.groundedCount) / 3) : type === 'plane' ? 1 : (v.airTime > 0.1 ? 0 : 1);
        const wet = game.world.weather.wet || 0;
        // ---- the suspension: a thump when a jolt goes through the wheels, a heavier one on landing
        if (wheels && v.vel && type === 'car') {
            const vy = v.vel.y || 0, dvy = vy - this.prevVy;
            this.bumpT -= dt;
            if (onGroundNow(v) < 0.4) this.airT += dt;
            else {
                if (this.airT > 0.15 && speed > 1) A.shots.thump(Math.min(1, this.airT * 0.9 + speed / 70));
                else if (dvy > 1.6 && speed > 3 && this.bumpT <= 0) { this.bumpT = 0.25; A.shots.thump(Math.min(0.7, dvy / 7)); }
                this.airT = 0;
            }
            this.prevVy = vy;
        }
        const sk = Math.pow(Math.min(1, speed / 40), 1.5) * onGround;
        const hard = 1 - this.offroad;
        A.set(this.roll.g.gain, sk * (0.3 * hard * (1 + 0.35 * wet) + 0.12 * this.offroad), 0.1);
        // (a wet road: the tyres hiss, brighter and a little louder, and the spray behind them)
        A.set(this.roll.f.frequency, Math.round(520 + speed * 14 + 320 * wet * hard), 0.1);
        A.set(this.rumble.g.gain, Math.pow(Math.min(1, speed / 35), 1.3) * onGround * (0.15 + 0.25 * this.offroad), 0.1);
        A.set(this.spray.g.gain, wet * sk * hard * 0.16, 0.2);
        // (off the road: sand is a soft hiss, loose stones and dirt the full crackle; round 30: grass only a
        // little of it, under its own brushing swish)
        const SF = SURF_SOUND[this.surface] || SURF_SOUND.road, grassy = this.surface === 'grass' ? 1 : 0;
        A.set(this.gravelG.gain, this.offroad * onGround * Math.min(1, speed / 9) * SF.crackle, 0.08);
        A.set(this.gravelF.frequency, SF.crackleHz, 0.1);
        A.set(this.grass.g.gain, Math.round(grassy * onGround * Math.min(1, speed / 12) * 0.3 * 1000) / 1000, 0.1);
        A.set(this.grass.f.frequency, Math.round(500 + speed * 18), 0.15);
        if (this.gravelSrc) A.set(this.gravelSrc.playbackRate, Math.round((0.55 + speed / 28) * 50) / 50, 0.1);
        // ---- squeal: only rubber on a hard dry-ish road sings
        const skid = v.skidAmount || 0;
        const sing = skid > 0.15 && speed > 3 && onGround > 0 ? Math.min(1, (skid - 0.1) * 1.6) * hard * (1 - 0.65 * wet) : 0;
        if (sing > 0 && !this.skidOn) {
            // onset: the pitch starts high and drops into place
            const t = A.now();
            for (const f of this.squeal) for (const x of [f, f.wide]) { x.detune.cancelScheduledValues(t); x.detune.setValueAtTime(260, t); x.detune.setTargetAtTime(0, t, 0.09); }
        }
        this.skidOn = sing > 0;
        A.set(this.squealG.gain, sing * 0.55, sing > 0 ? 0.035 : 0.11);
        const sf = 880 + 380 * skid + Math.min(260, speed * 6);
        for (let i = 0; i < 3; i++) {
            const f = Math.round(sf * (i === 0 ? 1 : i === 1 ? 2.07 : 3.2));
            A.set(this.squeal[i].frequency, f, 0.07); A.set(this.squeal[i].wide.frequency, f, 0.07);
        }
        // off the road a slide throws gravel instead (round 30: on grass it tears the turf: a deeper, louder swish)
        if (this.offroad && skid > 0.2 && speed > 3) {
            if (grassy) A.set(this.grass.g.gain, Math.round(Math.min(0.7, 0.35 + skid * 0.45) * 1000) / 1000, 0.05);
            else A.set(this.gravelG.gain, Math.min(0.6, 0.4 + skid * 0.3) * (SF.crackle / 0.34), 0.05);
        }
        // (round 30) the rush of a slide: on a wet road the squeal (above) is mostly gone and the hiss of water
        // pushed aside takes its place; off the road stones, dust or sand are thrown
        const slideK = skid > 0.12 && speed > 3 && onGround > 0 ? Math.min(1, (skid - 0.08) * 1.8) : 0;
        const wslide = slideK * (hard ? wet : 1) * SF.slide;
        A.set(this.wetSlide.g.gain, Math.round(wslide * 1000) / 1000, wslide > 0 ? 0.04 : 0.12);
        A.set(this.wetSlide.f.frequency, Math.round(SF.slideHz * (1 + 0.8 * skid) + speed * 10), 0.08);
        // (round 30) scrub: at the edge of grip, before the squeal, on a hard road; it fades as the squeal takes over
        const edge = skid > 0.03 && speed > 4 && onGround > 0 ? Math.min(1, (skid - 0.03) / 0.12) * (1 - Math.min(1, Math.max(0, (skid - 0.2) / 0.2))) * hard : 0;
        A.set(this.scrub.g.gain, Math.round(edge * Math.min(1, speed / 20) * 0.3 * 1000) / 1000, 0.06);
        // ---- scrape
        const scr = v.scraping || 0;
        if (v.scraping !== undefined) v.scraping = 0;
        this.scrape = Math.max(this.scrape * Math.exp(-dt / 0.12), Math.min(1, scr / 6));
        A.set(this.scrapeG.gain, this.scrape * 0.6, 0.04);      // (round 30: 0.4 was barely over the tyres)
        // (the faster it slides, the higher it screams: the bands follow the sliding speed)
        for (const f of this.scrapeF) A.set(f.frequency, Math.round(f.nhBase * (0.65 + 0.7 * this.scrape) / 10) * 10, 0.05);
        // ---- wind
        const wk = Math.min(1, speed / (type === 'plane' ? 110 : 60));
        // (a shut cabin keeps most of the wind out, and what gets in is the low part; an open
        // window lets it all in, and at speed it throbs below; a bike, a boat or an open car has all of it)
        const st = A.spaces.state, inCab = type === 'car' && st.inCar, wm = inCab ? 0.25 + 2.6 * st.open : 1, cab = inCab ? 1 - st.open : 0;
        A.set(this.wind.g.gain, wk * wk * (type === 'plane' ? 0.7 : 0.5) * wm + 0.01, 0.15);
        A.set(this.wind.f.frequency, Math.round((300 + speed * (type === 'plane' ? 6 : 13)) * (1 - 0.35 * cab)), 0.15);
        A.set(this.buffet.g.gain, wk * wk * wk * 0.35 * (inCab ? 0.3 + 1.7 * st.open : 1), 0.2);
        // ---- water
        const boat = type === 'boat';
        A.set(this.water.g.gain, boat ? 0.05 + Math.min(0.3, speed / 45) : 0, 0.2);
        A.set(this.water.f.frequency, Math.round(500 + speed * 25), 0.2);
        A.set(this.slap.g.gain, boat ? 0.08 + Math.min(0.2, speed / 60) : 0, 0.2);
        // ---- horn
        if (v.horn && !this.hornOn) {
            // the reeds speak a little flat and settle
            const t = A.now();
            for (const o of this.reeds) { o.detune.cancelScheduledValues(t); o.detune.setValueAtTime(-55, t); o.detune.setTargetAtTime(0, t, 0.035); }
        }
        this.hornOn = !!v.horn;
        A.set(this.hornGain.gain, v.horn ? 0.12 : 0, v.horn ? 0.012 : 0.03);
        if (v.horn && game.peds && Math.random() < 0.1) game.peds.scare(v.group.position, 10);
        // ---- the indicator: on by itself when the wheel is held over at town speed
        if (type === 'car') {
            const steer = Math.abs(v.controls.steer || 0);
            const turning = steer > 0.45 && speed > 1.5 && speed < 16 && !(v.skidAmount > 0.3);
            if (turning) { this.indT += dt; this.indOff = 0; } else { this.indT = 0; this.indOff += dt; }
            if (!this.indOn && this.indT > 0.6) { this.indOn = true; this.blink = 0.3; }
            if (this.indOn && this.indOff > 0.9) this.indOn = false;
            if (this.indOn) {
                const p0 = (this.blink * 1.6) % 1;
                this.blink += dt;
                const p1 = (this.blink * 1.6) % 1;
                if (p0 < 0.5 && p1 >= 0.5) A.shots.indicator(true);
                else if (p1 < p0) A.shots.indicator(false);
            }
            v.indicator = this.indOn ? 1 : 0;
            v.blinkT = this.blink;
        }
    }
}
