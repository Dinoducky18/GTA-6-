// Sound made from arithmetic: no audio files, no browser needed. Two things live here.
//
// 1. engineDSP() returns the EngineVoice class: an engine as a train of exhaust pressure
//    pulses, one per cylinder firing, at the engine's real firing frequency
//    (rpm / 60 * cylinders / 2). The whole class is inside one function so that its source
//    text can be handed to an AudioWorklet (audio/engine.js does that); the same code runs
//    on the main thread as a fallback and in node for web/test/audio.mjs.
// 2. Buffers computed once at start-up: noise colours, the reverb's impulse response,
//    rain drops, gravel.
//
// Why pulses and not oscillators: an oscillator has harmonics locked in fixed proportion,
// which is what makes it sound like a synthesizer. A real exhaust note is a row of
// separate bangs, each a little different from the last, ringing in pipes whose
// resonances stay put while the firing frequency moves through them.

export function engineDSP() {
    const TAU = 6.283185307179586;
    const MAXR = 6;

    class EngineVoice {
        constructor(sampleRate, cfg, seed) {
            this.sr = sampleRate;
            this.seed = ((seed | 0) * 2654435761 >>> 0) || 0x9e3779b9;
            this.noise = (this.seed ^ 0x5bd1e995) >>> 0;
            this.ph = 0; this.k = 0; this.nextAt = 0;
            this.rpm = 0; this.load = 0; this.heat = 0;
            this.run = 0;                 // 0 stopped .. 1 running
            this.ign = 0;
            this.startT = -1;             // seconds since the starter engaged, -1 when it is not turning
            this.cA = 0; this.cB = 0;     // the share of an impulse that falls on the next sample
            this.pA1 = 0; this.pA2 = 0; this.pB1 = 0; this.pB2 = 0; this.xm = 0;
            this.rs = new Float64Array(MAXR * 4);     // resonator states: bank, resonator, two each
            this.rc = new Float64Array(MAXR * 6);     // b0, a1, a2 for each
            this.rg = new Float64Array(MAXR);
            this.delay = new Float32Array(8192); this.dw = 0; this.dlp = 0; this.D = 400;
            this.m1 = 0; this.m2 = 0; this.dcx = 0; this.dcy = 0;
            this.wob = 0; this.wobT = 0; this.wobN = 0;
            this.fireEnv = 0; this.mechEnv = 0; this.crackle = 0; this.limT = 0;
            this.i1 = 0; this.i2 = 0; this.hp = 0;
            this.kc = new Float64Array(6); this.ks = new Float64Array(4);
            this.sph = 0; this.s1 = 0; this.s2 = 0; this.sc = new Float64Array(3);
            this.fire = new Float64Array(16); this.bank = new Uint8Array(16);
            this.cylGain = new Float64Array(16); this.cylOff = new Float64Array(16);
            this.nFire = 0; this.twoBanks = 0; this.nRes = 0;
            this.setType(cfg);
        }

        rnd() {
            let s = this.seed;
            s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
            this.seed = s >>> 0;
            return this.seed / 4294967296;
        }

        // band-pass with a peak gain of one, written into arr at o: b0, a1, a2 (b1 = 0, b2 = -b0)
        bp(arr, o, f, q) {
            const w = TAU * Math.min(f, this.sr * 0.45) / this.sr;
            const al = Math.sin(w) / (2 * q), a0 = 1 + al;
            arr[o] = al / a0; arr[o + 1] = -2 * Math.cos(w) / a0; arr[o + 2] = (1 - al) / a0;
        }

        setType(cfg) {
            const c = this.c = cfg;
            const n = this.nFire = Math.min(16, c.fire.length);
            let two = 0;
            for (let i = 0; i < n; i++) {
                this.bank[i] = c.bank ? c.bank[i] : 0;
                if (this.bank[i]) two = 1;
                // the second bank's pipe is a little longer: its bangs arrive late, which
                // is what makes a V engine's beat uneven
                this.fire[i] = c.fire[i] + (this.bank[i] ? c.bankShift / n : 0);
                // no two cylinders are alike, and each keeps its character
                this.cylGain[i] = (1 + (this.rnd() * 2 - 1) * c.cylVar) * (this.bank[i] ? c.bankGain : 1);
                this.cylOff[i] = (this.rnd() * 2 - 1) * c.cylTime / n;
            }
            this.twoBanks = two;
            this.nRes = Math.min(MAXR, c.res.length);
            for (let b = 0; b < 2; b++) for (let i = 0; i < this.nRes; i++) {
                this.bp(this.rc, (b * MAXR + i) * 3, c.res[i][0] * (b ? c.bankDetune : 1), c.res[i][1]);
            }
            for (let i = 0; i < this.nRes; i++) this.rg[i] = c.res[i][2];
            this.D = Math.max(2, Math.min(8000, Math.round(c.pipeMs * 0.001 * this.sr)));
            this.bp(this.kc, 0, 1750, 2.6); this.bp(this.kc, 3, 3300, 2.2);
            this.bp(this.sc, 0, 1300, 1.6);
        }

        // Fill out[off .. off+n) with the engine at rpmIn revolutions a minute and loadIn
        // (0 coasting .. 1 full throttle). ign 1: running, and a rise from 0 works the
        // starter first; ign 2: running, no starter (it was running already); 0: the
        // engine runs down and stops.
        process(out, off, n, rpmIn, loadIn, ign) {
            if (ign > 0.5 && this.ign <= 0.5) {
                this.run = 1; this.heat = 0;
                if (ign < 1.5) { this.startT = 0; this.rpm = 150; } else this.rpm = rpmIn;   // 2: it was running already
            }
            if (ign <= 0.5 && this.ign > 0.5) this.startT = -1;
            this.ign = ign;
            let done = 0;
            while (done < n) {
                const m = Math.min(128, n - done);
                this.block(out, off + done, m, rpmIn, loadIn, ign > 0.5);
                done += m;
            }
        }

        // An electric motor: no firing at all. What is heard is the gear train and the motor's
        // windings, a whine at orders of the shaft speed (c.orders times rpm / 60 Hz, with its
        // second and third harmonic), a faint switching hiss of the inverter, and, at a stand,
        // nothing. Everything glides: the pitch is the smoothed shaft speed, never a step.
        blockEV(out, off, n, rpmIn, loadIn, on) {
            const c = this.c, sr = this.sr, dt = 1 / sr;
            const spdT = on ? Math.max(0, rpmIn - c.idle * 1.05) : 0, loadT = loadIn < 0 ? 0 : loadIn > 1 ? 1 : loadIn;
            const kS = 1 - Math.exp(-dt / 0.03), kL = 1 - Math.exp(-dt / 0.06), kDC = 1 - Math.exp(-TAU * 12 * dt);
            let spd = this.evSpd || 0, load = this.load, ph = this.evPh || 0, ph2 = this.evPh2 || 0, hp = this.hp, noise = this.noise, dcx = this.dcx, dcy = this.dcy;
            let cph = this.cph || 0, aph = this.aph || 0;
            const gain = c.gain * (on ? 1 : this.run);
            if (!on) this.run *= Math.exp(-n * dt / 0.15);
            for (let i = 0; i < n; i++) {
                spd += (spdT - spd) * kS; load += (loadT - load) * kL;
                const f = spd / 60 * c.orders;
                ph += f * dt; ph -= Math.floor(ph);
                ph2 += (0.5 * f) * dt; ph2 -= Math.floor(ph2);
                const a = TAU * ph, a2 = TAU * ph2;
                // the whine swells with torque and stays (a little) when the motor is braking the car
                const lvl = Math.min(1, spd / 250) * (0.3 + 0.7 * load);
                let o = (Math.sin(a) + 0.45 * Math.sin(2 * a + 0.4) + 0.2 * Math.sin(3 * a + 1.1)) * lvl;
                o += 0.25 * Math.sin(a2) * lvl;                       // the motor's own order, an octave down
                noise = (noise * 1664525 + 1013904223) >>> 0;
                const w = noise / 2147483648 - 1;
                hp += 0.35 * (w - hp);
                o += (w - hp) * 0.06 * lvl * load;                    // inverter hiss
                // (round 11) the inverter's switching tone: a carrier that steps up in pitch as
                // the motor speeds up (fixed carriers at low speed, then locked to the motor), the
                // sound that tells an electric car from anything else; and below about 30 km/h the
                // soft two-note warning hum electric cars play for people on foot
                const cf = spd < 900 ? 1150 : spd < 2200 ? 1720 : f * 9;
                cph += cf * dt; cph -= Math.floor(cph);
                const ca = TAU * cph;
                o += (Math.sin(ca + 2.2 * Math.sin(a)) * 0.22) * (0.15 + 0.85 * load) * Math.min(1, spd / 120) * (c.inverter || 0);
                if (spd < 1700 && on) {
                    aph += 330 * dt; aph -= Math.floor(aph);
                    o += (Math.sin(TAU * aph) + 0.6 * Math.sin(TAU * aph * 1.5)) * 0.05 * (1 - spd / 1700) * (c.avas || 0);
                }
                const y0 = o - dcx + 0.9985 * dcy; dcx = o; dcy = y0;
                out[off + i] = y0 * gain;
            }
            this.cph = cph; this.aph = aph;
            this.evSpd = spd; this.evPh = ph; this.evPh2 = ph2; this.load = load; this.hp = hp; this.noise = noise; this.dcx = dcx; this.dcy = dcy;
            this.rpm = spd + c.idle * 1.05;
            if (!on && this.run < 0.002) { this.rpm = 0; this.evSpd = 0; }
        }

        // (round 11) A helicopter: a gas turbine, no firing. rpmIn from idle to redline is how
        // far the turbine has spooled up; the main rotor turns with it (c.rotorRpm at full),
        // each blade passing is a thump (c.blades of them a turn), harder and sharper with load
        // (the collective: the blades bite and slap); the tail rotor buzzes c.tailRatio faster;
        // over it the turbine's whine and the rush of its exhaust.
        blockRotor(out, off, n, rpmIn, loadIn, on) {
            const c = this.c, sr = this.sr, dt = 1 / sr;
            const spT = on ? Math.max(0, Math.min(1.05, (rpmIn - c.idle * 0.5) / (c.redline - c.idle * 0.5))) : 0;
            const loadT = loadIn < 0 ? 0 : loadIn > 1 ? 1 : loadIn;
            const kS = 1 - Math.exp(-dt / 0.6), kL = 1 - Math.exp(-dt / 0.15);
            let sp = this.rSp || 0, load = this.load, rp = this.rPh || 0, tp = this.tPh || 0, wp = this.wPh || 0;
            let e1 = this.rE1 || 0, e2 = this.rE2 || 0, t1 = this.rT1 || 0, cr = this.rCr || 0, hp = this.hp, noise = this.noise, dcx = this.dcx, dcy = this.dcy;
            const gain = c.gain;
            for (let i = 0; i < n; i++) {
                sp += (spT - sp) * kS; load += (loadT - load) * kL;
                const rotHz = sp * c.rotorRpm / 60;
                rp += rotHz * c.blades * dt;
                noise = (noise * 1664525 + 1013904223) >>> 0;
                const w = noise / 2147483648 - 1;
                if (rp >= 1) { rp -= 1; e1 += (0.35 + 0.9 * load) * sp * (0.9 + 0.2 * w); }
                // the blade pass: a fast attack, a decay a fraction of the pass long
                const dec = Math.exp(-dt * (25 + 70 * load) * Math.max(0.3, sp));
                e1 *= dec; e2 += (e1 - e2) * (1 - Math.exp(-dt * 900));
                tp += rotHz * c.tailRatio * 2 * dt; tp -= Math.floor(tp);
                const tail = (tp < 0.5 ? 1 : -1) * 0.08 * sp;
                t1 += (tail - t1) * 0.08;
                wp += (900 + 5400 * sp) * dt; wp -= Math.floor(wp);
                hp += 0.3 * (w - hp);
                // (the crack of air is noise darkened to a couple of kHz)
                cr += 0.25 * (e1 * w - cr);
                const whine = Math.sin(TAU * wp) * 0.012 * sp + Math.sin(TAU * wp * 1.51) * 0.005 * sp;
                // the slap: low thump plus a crack of air (noise gated by the blade pass)
                let o = e2 * 1.6 + cr * (0.3 + 1.1 * load) + t1 + whine + (w - hp) * 0.006 * sp;
                const y0 = o - dcx + 0.998 * dcy; dcx = o; dcy = y0;
                out[off + i] = y0 * gain * (on ? 1 : Math.max(0, sp / 0.3));
            }
            this.rSp = sp; this.load = load; this.rPh = rp; this.tPh = tp; this.wPh = wp; this.rE1 = e1; this.rE2 = e2; this.rT1 = t1; this.rCr = cr;
            this.hp = hp; this.noise = noise; this.dcx = dcx; this.dcy = dcy;
            this.rpm = on ? rpmIn : sp * c.redline;
            if (!on && sp < 0.01) this.run = 0;
        }

        block(out, off, n, rpmIn, loadIn, on) {
            if (this.c.rotor) {
                if (!on && this.run < 0.002 && !(this.rSp > 0.01)) { for (let i = 0; i < n; i++) out[off + i] = 0; this.rpm = 0; return; }
                this.blockRotor(out, off, n, rpmIn, loadIn, on);
                return;
            }
            if (this.c.ev) {
                if (!on && this.run < 0.002) { for (let i = 0; i < n; i++) out[off + i] = 0; this.rpm = 0; return; }
                this.blockEV(out, off, n, rpmIn, loadIn, on);
                return;
            }
            const c = this.c, sr = this.sr, dt = 1 / sr, nF = this.nFire;
            if (!on && this.run < 0.002) {
                for (let i = 0; i < n; i++) out[off + i] = 0;
                this.rpm = 0;
                return;
            }
            // ---- once a block: targets and filter settings
            let rpmT = rpmIn > 0 ? rpmIn : 0, loadT = loadIn < 0 ? 0 : loadIn > 1 ? 1 : loadIn;
            let starter = 0, starterPitch = 1, fireK = 1;
            if (this.startT >= 0) {
                const t = this.startT;
                if (t < c.crank) {
                    // the starter turns the engine over: slow, weak compression strokes
                    rpmT = 200 + 70 * (t / c.crank); loadT = 0; fireK = 0.3;
                    starter = Math.min(1, t / 0.03);
                } else {
                    // it catches: a flare of revs that settles
                    const u = t - c.crank;
                    rpmT += (c.idle * 1.9 - rpmT) * Math.exp(-u / 0.32);
                    loadT = Math.max(loadT, 0.55 * Math.exp(-u / 0.22));
                    starter = Math.exp(-u / 0.05); starterPitch = Math.exp(-u / 0.14);
                    if (u > 2) this.startT = -1;
                }
                if (this.startT >= 0) this.startT += n * dt;
            }
            if (!on) { this.run *= Math.exp(-n * dt / 0.22); rpmT = this.rpm * 0.9; loadT = 0; }
            const kR = 1 - Math.exp(-dt / (this.startT >= 0 ? 0.05 : 0.014)), kL = 1 - Math.exp(-dt / 0.03), kH = 1 - Math.exp(-dt / 1.2);
            const kW = 1 - Math.exp(-dt / 0.09), kDC = 1 - Math.exp(-TAU * 12 * dt);
            const rpm0 = this.rpm, load0 = this.load;
            const rn = Math.min(1.1, rpm0 / c.redline);
            const F = Math.max(4, rpm0 / 120 * nF);
            let idleness = 1 - (rpm0 - c.idle * 1.1) / (c.idle * 1.3);
            idleness = idleness < 0 ? 0 : idleness > 1 ? 1 : idleness;
            const fp = c.pulse[0] + (c.pulse[1] - c.pulse[0]) * (0.25 + 0.75 * load0) * (0.45 + 0.55 * rn);
            const aP = 1 - Math.exp(-TAU * fp * dt);
            const fm = c.lp[0] + (c.lp[1] - c.lp[0]) * (0.15 + 0.85 * Math.pow(load0, 0.7)) * (0.35 + 0.65 * rn);
            const aM = 1 - Math.exp(-TAU * fm * dt);
            const amp = (0.14 + 0.86 * Math.pow(load0, 0.8)) * Math.sqrt(60 / F) * fireK;
            const jit = c.jitter * (1 + 2.5 * idleness) + (load0 < 0.1 ? 0.25 * rn : 0);
            const tj = c.cylTime * 0.6 / nF;
            const lope = 1 + c.lope * idleness * 4;
            const fireDec = Math.exp(-F * dt / 0.35), mechDec = Math.exp(-dt / 0.0012), crackDec = Math.exp(-dt / 0.006);
            const fi = c.intakeHz * (0.75 + 0.5 * rn), wi = TAU * fi * dt, ali = Math.sin(wi) / 2.2, a0i = 1 + ali;
            const ib0 = ali / a0i, ia1 = -2 * Math.cos(wi) / a0i, ia2 = (1 - ali) / a0i;
            const intakeAmp = c.intake * Math.pow(load0, 1.4) * (0.3 + 0.7 * rn);
            const mechAmp = c.mech * (0.4 + 0.6 * rn);
            const knockAmp = c.knock * (1 - 0.45 * rn) * (0.6 + 0.4 * load0);
            const overrun = load0 < 0.1 && rn > 0.3 ? this.heat : 0;
            const popP = c.pops * overrun * rn / F;            // c.pops: bangs a second on the overrun
            // on the rev limiter the spark is cut in bursts
            const limiting = rn > 0.985 && load0 > 0.5;
            if (limiting) this.limT += n * dt; else this.limT = 0;
            const cut = limiting && ((this.limT * 13) % 1) < 0.5;
            const wobAmt = c.wobble * (0.25 + idleness);
            const aH = 1 - Math.exp(-TAU * 3000 * dt);
            const flow = c.flow * (0.5 + 0.5 * load0);
            const K = sr / 100, drive = c.drive, dry = c.dry, fb = c.pipeFb, D = this.D;
            const gain = c.gain * (on ? 1 : this.run);
            const nRes = this.nRes, two = this.twoBanks, rs = this.rs, rc = this.rc, rg = this.rg, delay = this.delay;
            const fire = this.fire, bank = this.bank, cylGain = this.cylGain, cylOff = this.cylOff;
            const kc = this.kc, ks = this.ks, sc = this.sc;
            let rpm = rpm0, load = load0, heat = this.heat, ph = this.ph, k = this.k, nextAt = this.nextAt;
            let cA = this.cA, cB = this.cB, pA1 = this.pA1, pA2 = this.pA2, pB1 = this.pB1, pB2 = this.pB2, xm = this.xm;
            let dw = this.dw, dlp = this.dlp, m1 = this.m1, m2 = this.m2, dcx = this.dcx, dcy = this.dcy;
            let wob = this.wob, wobT = this.wobT, wobN = this.wobN, fireEnv = this.fireEnv, mechEnv = this.mechEnv, crackle = this.crackle;
            let i1 = this.i1, i2 = this.i2, hp = this.hp, noise = this.noise, sph = this.sph, s1 = this.s1, s2 = this.s2;
            // (round 11) a propeller on the crankshaft (an airboat's fan, a light aircraft's prop):
            // every blade passing the frame is a thump of air, harder at full throttle and high revs
            const prop = c.prop || 0, pBl = c.propBlades || 2, pAmp = prop * (0.25 + 0.75 * load0) * rn * rn;
            const pDec = Math.exp(-dt * 140), pLp = 1 - Math.exp(-TAU * (500 + 900 * rn) * dt);
            let pp = this.pp || 0, pe = this.pe || 0, pl = this.pl || 0;
            for (let i = 0; i < n; i++) {
                rpm += (rpmT - rpm) * kR; load += (loadT - load) * kL; heat += (load - heat) * kH;
                if (--wobN <= 0) { wobN = ((0.08 + 0.2 * this.rnd()) * sr) | 0; wobT = this.rnd() * 2 - 1; }
                wob += (wobT - wob) * kW;
                const inc = rpm * (1 + wobAmt * wob) / (120 * sr);
                ph += inc;
                let eA = cA, eB = cB, kImp = 0;
                cA = 0; cB = 0;
                if (ph >= 1) { ph -= 1; k = 0; nextAt = cylOff[0] > 0 ? cylOff[0] : 0; }
                while (k < nF && ph >= nextAt) {
                    let frac = inc > 0 ? (ph - nextAt) / inc : 0;
                    if (frac > 1) frac = 1;
                    let a = (1 + (cylGain[k] - 1) * lope) * (1 + jit * (this.rnd() * 2 - 1)) * amp;
                    if (cut) a *= 0.12;
                    if (popP > 0 && this.rnd() < popP) { a += c.popGain * (0.5 + 1.5 * this.rnd()); crackle = 1; }
                    if (bank[k]) { eB += a * frac; cB += a * (1 - frac); } else { eA += a * frac; cA += a * (1 - frac); }
                    fireEnv = 1; mechEnv = 0.5 + this.rnd();
                    kImp = knockAmp * (0.7 + 0.6 * this.rnd());
                    k++;
                    nextAt = k < nF ? fire[k] + cylOff[k] + tj * (this.rnd() - 0.5) : 9;
                    if (nextAt > 0.9995 && k < nF) nextAt = 0.9995;
                }
                noise = (noise * 1664525 + 1013904223) >>> 0;
                const w = noise / 2147483648 - 1;
                crackle *= crackDec;
                // each bang becomes a pressure pulse, wider (duller) at light load
                pA1 += aP * (eA * K - pA1); pA2 += aP * (pA1 - pA2);
                // the rush of gas behind each pulse is noise, and so is a pop's crackle
                let x = pA2 * (1 + w * flow) + crackle * w * c.popNoise;
                let s = 0;
                for (let r = 0; r < nRes; r++) {
                    const j = r * 3, q = r * 2;
                    const y = rc[j] * x + rs[q];
                    rs[q] = rs[q + 1] - rc[j + 1] * y;
                    rs[q + 1] = -rc[j] * x - rc[j + 2] * y;
                    s += rg[r] * y;
                }
                if (two) {
                    pB1 += aP * (eB * K - pB1); pB2 += aP * (pB1 - pB2);
                    const xb = pB2 * (1 + w * flow);
                    for (let r = 0; r < nRes; r++) {
                        const j = (MAXR + r) * 3, q = (MAXR + r) * 2;
                        const y = rc[j] * xb + rs[q];
                        rs[q] = rs[q + 1] - rc[j + 1] * y;
                        rs[q + 1] = -rc[j] * xb - rc[j + 2] * y;
                        s += rg[r] * y;
                    }
                    x += xb;
                }
                xm += (x - xm) * kDC;
                s += dry * (x - xm);
                // the pipe: a short echo of itself
                const d = delay[(dw - D) & 8191];
                dlp += 0.4 * (d - dlp);
                s += fb * dlp;
                delay[dw] = s; dw = (dw + 1) & 8191;
                // hard work distorts a little
                const z = s * drive;
                s = s / (1 + (z < 0 ? -z : z));
                m1 += aM * (s - m1); m2 += aM * (m1 - m2);
                // intake roar (breathes with the firing), valve gear, diesel knock
                const yi = ib0 * w + i1;
                i1 = i2 - ia1 * yi; i2 = -ib0 * w - ia2 * yi;
                hp += aH * (w - hp);
                fireEnv *= fireDec; mechEnv *= mechDec;
                let o = m2 + yi * intakeAmp * (0.35 + 0.65 * fireEnv) + (w - hp) * mechEnv * mechAmp;
                // a pop on the overrun is a sharp crack: its crackle is not softened by the silencer
                if (crackle > 0.01) o += crackle * (w - hp) * c.popNoise * 3.2;
                if (knockAmp > 0) {
                    const kx = kImp * 9;
                    const y1 = kc[0] * kx + ks[0]; ks[0] = ks[1] - kc[1] * y1; ks[1] = -kc[0] * kx - kc[2] * y1;
                    const y2 = kc[3] * kx + ks[2]; ks[2] = ks[3] - kc[4] * y2; ks[3] = -kc[3] * kx - kc[5] * y2;
                    o += y1 + 0.6 * y2;
                }
                if (starter > 0.001) {
                    // the starter motor: a whine that sags on every compression stroke
                    const cr = ph * nF, sag = 1 - 0.13 * (0.5 - 0.5 * Math.cos(TAU * cr));
                    sph += 560 * sag * starterPitch * dt; sph -= Math.floor(sph);
                    const a = TAU * sph;
                    const v = Math.sin(a) + 0.55 * Math.sin(2 * a) + 0.4 * Math.sin(3 * a) + 0.25 * Math.sin(4 * a) + 0.18 * Math.sin(5 * a) + 0.4 * w;
                    const ys = sc[0] * v + s1; s1 = s2 - sc[1] * ys; s2 = -sc[0] * v - sc[2] * ys;
                    o += ys * 0.16 * starter * sag;
                }
                if (prop > 0) {
                    pp += rpm / 60 * pBl * dt;
                    if (pp >= 1) { pp -= 1; pe = 1; }
                    pe *= pDec;
                    pl += pLp * (pe * (0.6 + 0.8 * w) - pl);
                    o += pl * pAmp + pe * (w - hp) * pAmp * 0.35;
                }
                const y0 = o - dcx + 0.9985 * dcy;
                dcx = o; dcy = y0;
                out[off + i] = y0 * gain;
            }
            this.pp = pp; this.pe = pe; this.pl = pl;
            this.rpm = rpm; this.load = load; this.heat = heat; this.ph = ph; this.k = k; this.nextAt = nextAt;
            this.cA = cA; this.cB = cB; this.pA1 = pA1; this.pA2 = pA2; this.pB1 = pB1; this.pB2 = pB2; this.xm = xm;
            this.dw = dw; this.dlp = dlp; this.m1 = m1; this.m2 = m2; this.dcx = dcx; this.dcy = dcy;
            this.wob = wob; this.wobT = wobT; this.wobN = wobN; this.fireEnv = fireEnv; this.mechEnv = mechEnv; this.crackle = crackle;
            this.i1 = i1; this.i2 = i2; this.hp = hp; this.noise = noise; this.sph = sph; this.s1 = s1; this.s2 = s2;
        }
    }
    return EngineVoice;
}

// ---------------------------------------------------------------------------- engines
// fire: when each cylinder fires, as a share of the two-revolution cycle. bank: which
// exhaust bank it blows into (a cross-plane V8 fires L R R L R L L R, which is its burble).
// res: the exhaust's resonances [Hz, Q, gain] (they stay put while the revs move).
// pulse: how sharp a bang is, Hz, at light and at full load. lp: the silencer, Hz.
const even = (n) => Array.from({ length: n }, (_, i) => i / n);
const BASE = {
    bank: null, bankDetune: 1.06, bankShift: 0, bankGain: 1, cylVar: 0.07, cylTime: 0.012, jitter: 0.08, lope: 0.1, wobble: 0.012,
    dry: 0.7, flow: 0.8, pipeMs: 9.5, pipeFb: 0.3, drive: 0.5, intake: 1.5, intakeHz: 420, mech: 0.03, knock: 0,
    pops: 1, popGain: 0.6, popNoise: 0.5, crank: 0.55, idle: 800, redline: 6500, gain: 1,
};
export const ENGINES = {
    i4: { ...BASE, label: 'Inline four (saloon, taxi)', cyl: 4, fire: even(4), res: [[105, 2.5, 0.8], [230, 3, 0.8], [520, 3.5, 0.6], [1150, 3, 0.35], [2300, 2.5, 0.15]], pulse: [450, 2400], lp: [800, 4500], dry: 0.9, pops: 1.5, gain: 0.19 },
    i4sport: { ...BASE, label: 'Inline four turbo (hot hatch)', cyl: 4, fire: even(4), res: [[125, 3, 1.0], [290, 3.5, 0.8], [640, 4, 0.5], [1500, 3, 0.2]], pulse: [550, 3200], lp: [1000, 6000], pipeMs: 7.5, intake: 2.4, intakeHz: 520, pops: 7, drive: 0.7, flow: 1.0, gain: 0.21, turbo: 1.4 },
    diesel4: { ...BASE, label: 'Diesel four (van)', cyl: 4, fire: even(4), res: [[80, 2.5, 1.0], [180, 3, 0.8], [400, 3, 0.5], [900, 3, 0.25]], pulse: [300, 1400], lp: [650, 3000], pipeMs: 12, intake: 0.9, mech: 0.06, knock: 1.6, pops: 0, flow: 0.6, wobble: 0.016, crank: 0.75, gain: 0.2, turbo: 0.5 },
    v6: { ...BASE, label: 'V6 (SUV)', cyl: 6, fire: even(6), bank: [0, 1, 0, 1, 0, 1], bankShift: 0.08, res: [[90, 3, 1.0], [200, 3, 0.75], [430, 3.5, 0.4], [980, 3, 0.12]], pulse: [450, 2400], lp: [750, 4200], pipeMs: 11, pops: 2, gain: 0.22 },
    v8: { ...BASE, label: 'V8 cross-plane (muscle car)', cyl: 8, fire: even(8), bank: [0, 1, 1, 0, 1, 0, 0, 1], bankDetune: 1.09, bankShift: 0.24, bankGain: 0.85, res: [[72, 3.5, 1.1], [150, 3.5, 0.9], [330, 4, 0.5], [720, 3.5, 0.22]], pulse: [450, 2800], lp: [850, 5200], pipeMs: 13, pipeFb: 0.36, cylVar: 0.1, lope: 0.5, wobble: 0.02, drive: 0.9, intake: 2.1, intakeHz: 380, pops: 12, flow: 1.0, gain: 0.3 },
    v8truck: { ...BASE, label: 'V8 (pickup)', cyl: 8, fire: even(8), bank: [0, 1, 1, 0, 1, 0, 0, 1], bankDetune: 1.07, bankShift: 0.2, bankGain: 0.88, res: [[62, 3, 1.1], [128, 3, 0.8], [280, 3.5, 0.4], [600, 3, 0.15]], pulse: [350, 1900], lp: [600, 3400], pipeMs: 15, pipeFb: 0.33, lope: 0.25, wobble: 0.015, drive: 0.6, intakeHz: 340, pops: 2, gain: 0.28 },
    v8police: { ...BASE, label: 'V8 (police interceptor)', cyl: 8, fire: even(8), bank: [0, 1, 1, 0, 1, 0, 0, 1], bankDetune: 1.08, bankShift: 0.22, bankGain: 0.86, res: [[68, 3, 1.0], [142, 3.5, 0.85], [310, 4, 0.45], [680, 3.5, 0.18]], pulse: [420, 2400], lp: [750, 4400], pipeMs: 14, pipeFb: 0.34, lope: 0.3, wobble: 0.015, drive: 0.75, intake: 1.8, intakeHz: 360, pops: 4, gain: 0.28 },
    v12: { ...BASE, label: 'V12 (supercar)', cyl: 12, fire: even(12), bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], bankDetune: 1.02, bankShift: 0.02, res: [[160, 3, 0.8], [390, 4, 0.9], [880, 4.5, 0.7], [1900, 4, 0.4], [3400, 3, 0.2]], pulse: [800, 5000], lp: [1500, 9500], pipeMs: 5.5, pipeFb: 0.28, cylVar: 0.04, lope: 0, wobble: 0.006, jitter: 0.05, drive: 1.1, intake: 3.6, intakeHz: 700, pops: 16, flow: 1.1, gain: 0.27 },
    bike4: { ...BASE, label: 'Inline four (superbike)', cyl: 4, fire: even(4), res: [[210, 3, 0.8], [520, 4, 0.9], [1300, 4.5, 0.7], [2900, 4, 0.4]], pulse: [900, 6000], lp: [2000, 11000], pipeMs: 4, pipeFb: 0.25, cylVar: 0.05, lope: 0, wobble: 0.008, drive: 1.0, intake: 3.3, intakeHz: 900, mech: 0.05, pops: 14, flow: 1.1, crank: 0.4, idle: 1500, redline: 12000, gain: 0.23 },
    outboard: { ...BASE, label: 'V6 outboard (boats)', cyl: 6, fire: even(6), bank: [0, 1, 0, 1, 0, 1], bankShift: 0.1, res: [[85, 3, 1.0], [190, 3, 0.7], [420, 3, 0.3]], pulse: [300, 1500], lp: [550, 2600], pipeMs: 16, pipeFb: 0.4, jitter: 0.12, wobble: 0.03, intake: 1.2, pops: 0, flow: 1.2, idle: 1000, redline: 8000, gain: 0.25 },
    i3: { ...BASE, label: 'Inline three (small car)', cyl: 3, fire: even(3), res: [[110, 2.5, 0.8], [260, 3, 0.7], [560, 3.5, 0.5], [1200, 3, 0.3]], pulse: [450, 2200], lp: [800, 4200], lope: 0.35, wobble: 0.022, jitter: 0.1, dry: 0.9, pops: 1, gain: 0.2, idle: 900, redline: 6200 },
    boxer4: { ...BASE, label: 'Air-cooled flat four (old rear-engined car)', cyl: 4, fire: even(4), bank: [0, 1, 0, 1], bankShift: 0.15, bankDetune: 1.05, res: [[95, 2.5, 0.8], [210, 3, 0.8], [470, 3.5, 0.6], [1000, 3, 0.4]], pulse: [500, 2200], lp: [900, 4000], pipeMs: 8, lope: 0.3, wobble: 0.02, mech: 0.1, pops: 2, gain: 0.2, idle: 800, redline: 4800 },
    boxer6: { ...BASE, label: 'Flat six (rear-engined sports car)', cyl: 6, fire: even(6), bank: [0, 1, 0, 1, 0, 1], bankShift: 0.03, bankDetune: 1.03, res: [[130, 3, 0.9], [300, 3.5, 0.9], [700, 4, 0.7], [1500, 4, 0.45], [3000, 3, 0.2]], pulse: [700, 4500], lp: [1300, 8000], pipeMs: 6, cylVar: 0.05, lope: 0.05, wobble: 0.008, drive: 0.9, intake: 2.4, intakeHz: 600, mech: 0.04, pops: 6, flow: 1.0, gain: 0.24, idle: 900, redline: 7500, turbo: 0.6 },
    dieselhd: { ...BASE, label: 'Diesel six (lorry, bus, tractor)', cyl: 6, fire: even(6), res: [[55, 2.5, 1.1], [120, 3, 0.9], [260, 3, 0.6], [560, 3, 0.3]], pulse: [250, 1100], lp: [500, 2400], pipeMs: 18, pipeFb: 0.3, intake: 0.7, mech: 0.05, knock: 1.4, pops: 0, flow: 0.5, wobble: 0.02, jitter: 0.1, crank: 0.9, idle: 600, redline: 3200, gain: 0.24, turbo: 0.8 },
    electric: { ...BASE, label: 'Electric motor (whine of the gears and windings)', ev: true, orders: 12, inverter: 1, avas: 1, cyl: 0, fire: [0], res: [], pulse: [450, 2400], lp: [800, 4500], crank: 0, idle: 800, redline: 9000, gain: 0.16 },
    // (round 11) more characters: a straight six (smooth, silky, a howl at the top), a flat-plane
    // V8 (even firing, alternate banks: a scream, not a burble), a V10 (between the two), an
    // airboat (a big unsilenced aircraft six and a two-blade fan right behind the driver), a
    // helicopter (turbine and rotor, blockRotor), and an electric car with its inverter tone
    i6: { ...BASE, label: 'Straight six (German saloon, Japanese coupe)', cyl: 6, fire: even(6), res: [[115, 3, 0.9], [270, 3.5, 0.9], [610, 4, 0.6], [1350, 3.5, 0.35], [2700, 3, 0.15]], pulse: [600, 3600], lp: [1100, 7000], pipeMs: 8, cylVar: 0.04, lope: 0.03, wobble: 0.008, jitter: 0.06, drive: 0.8, intake: 2.6, intakeHz: 560, pops: 4, flow: 0.95, gain: 0.23, turbo: 0, idle: 750, redline: 7000 },
    v8flat: { ...BASE, label: 'Flat-plane V8 (mid-engined supercar)', cyl: 8, fire: even(8), bank: [0, 1, 0, 1, 0, 1, 0, 1], bankDetune: 1.03, bankShift: 0.03, res: [[145, 3, 0.9], [340, 4, 0.9], [760, 4.5, 0.7], [1700, 4, 0.4], [3200, 3, 0.18]], pulse: [750, 4800], lp: [1400, 9000], pipeMs: 6, pipeFb: 0.3, cylVar: 0.05, lope: 0.02, wobble: 0.007, jitter: 0.05, drive: 1.05, intake: 3.2, intakeHz: 640, pops: 14, flow: 1.05, gain: 0.26, idle: 1000, redline: 8500 },
    v10: { ...BASE, label: 'V10 (supercar, sports car)', cyl: 10, fire: even(10), bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1], bankDetune: 1.04, bankShift: 0.06, res: [[130, 3, 0.9], [310, 3.5, 0.9], [700, 4, 0.7], [1550, 4, 0.4], [3000, 3, 0.18]], pulse: [700, 4600], lp: [1300, 8800], pipeMs: 7, pipeFb: 0.3, cylVar: 0.06, lope: 0.08, wobble: 0.009, jitter: 0.06, drive: 1.0, intake: 3.0, intakeHz: 600, pops: 13, flow: 1.05, gain: 0.26, idle: 1000, redline: 8500 },
    airboat: { ...BASE, label: 'Airboat (aircraft flat six and a two-blade fan)', cyl: 6, fire: even(6), bank: [0, 1, 0, 1, 0, 1], bankShift: 0.05, res: [[70, 2.5, 1.2], [150, 3, 1.0], [320, 3, 0.6], [700, 3, 0.3]], pulse: [450, 2600], lp: [1000, 5200], pipeMs: 5, pipeFb: 0.2, drive: 0.9, intake: 2.4, intakeHz: 320, mech: 0.08, pops: 0, flow: 1.1, prop: 1.6, propBlades: 2, crank: 0.7, idle: 900, redline: 2800, gain: 0.24 },
    heli: { ...BASE, label: 'Helicopter (turbine and rotor)', rotor: true, cyl: 0, fire: [0], res: [], blades: 4, rotorRpm: 390, tailRatio: 5.2, pulse: [450, 2400], lp: [800, 4500], crank: 0, idle: 1000, redline: 6000, gain: 0.55 },
    // (round 30, the garage's engine designer) a rotary: one bang a rotor every turn of the shaft (cyl counts them as
    // pairs of four-stroke cylinders), a hard, buzzy "brap"; a radial: a big slow lumpy round engine without a propeller
    rotary: { ...BASE, label: 'Rotary (Wankel)', cyl: 4, fire: even(4), res: [[150, 3, 0.9], [350, 3.5, 0.95], [800, 4, 0.65], [1800, 3.5, 0.3]], pulse: [800, 4600], lp: [1300, 8000], pipeMs: 5.5, pipeFb: 0.34, cylVar: 0.03, lope: 0.14, wobble: 0.012, jitter: 0.09, drive: 1.05, intake: 2.9, intakeHz: 640, pops: 20, flow: 1.1, gain: 0.24, idle: 900, redline: 9000 },
    radial: { ...BASE, label: 'Radial (round engine)', cyl: 9, fire: even(9), res: [[70, 2.5, 1.2], [150, 3, 1.0], [330, 3, 0.6], [720, 3, 0.3]], pulse: [420, 2400], lp: [950, 5000], pipeMs: 6, pipeFb: 0.25, lope: 0.3, wobble: 0.025, jitter: 0.12, drive: 0.9, intake: 2.2, intakeHz: 300, mech: 0.08, pops: 4, flow: 1.0, crank: 0.8, idle: 700, redline: 3500, gain: 0.25 },
    flat4: { ...BASE, label: 'Flat four with propeller (light aircraft)', cyl: 4, fire: even(4), res: [[80, 3, 1.2], [165, 3.5, 0.9], [330, 3, 0.5], [700, 3, 0.2]], pulse: [400, 2000], lp: [900, 4500], pipeMs: 6, pipeFb: 0.2, intake: 2.7, intakeHz: 300, mech: 0.05, pops: 0, flow: 0.9, prop: 0.8, propBlades: 2, idle: 900, redline: 2900, gain: 0.19 },
};

// Which engine a vehicle has.
export function engineFor(type, kind) {
    if (type === 'bike') return 'bike4';
    if (type === 'boat') return 'outboard';
    if (type === 'plane') return 'flat4';
    if (type === 'heli') return 'heli';
    return { saloon: 'i4', taxi: 'i4', hatch: 'i4sport', suv: 'v6', pickup: 'v8truck', van: 'diesel4', muscle: 'v8', super: 'v12', police: 'v8police' }[kind] || 'i4';
}
export function firingHz(rpm, engine, idle) { const c = ENGINES[engine]; return c.ev ? Math.max(0, rpm - (idle || c.idle) * 1.05) / 60 * c.orders : (rpm / 120) * c.cyl; }

// What the well-known models have under the bonnet, where power and class alone would say
// something else (a small flat four, a straight six, a V10 or W12, a mid-engined V8).
const CAR_ENGINE = {
    gr86: 'boxer4', wrx: 'boxer4', evo: 'i4sport', rx7: 'i4sport', s2000: 'i4sport', elise: 'i4sport', mx5: 'i4sport',
    z370: 'v6', typer: 'i4sport', giulia: 'v6', gtr: 'v6', nsx: 'v6', fordgt: 'v6',
    // (round 11: straight sixes, flat-plane eights and tens where the real car has one)
    skyline: 'i6', supra: 'i6', sl300: 'i6', etype: 'i6', db5: 'i6', m3: 'i6', bmw5: 'i6', ae86: 'i4sport',
    corvette: 'v8', belair: 'v8', impala67: 'v8', eldorado: 'v8', limo: 'v8', mustang: 'v8', challenger: 'v8', charger69: 'v8', camaro69: 'v8', mustang65: 'v8', gto: 'v8', transam: 'v8', cobra: 'v8', corvette63: 'v8',
    f40: 'v8flat', f488: 'v8flat', mclaren: 'v8flat', p918: 'v8flat', amggt: 'v8',
    r8: 'v10', huracan: 'v10', viper: 'v10',
    countach: 'v12', diablo: 'v12', contgt: 'v12', phantom: 'v12', huayra: 'v12', mclarenf1: 'v12', chiron: 'v12',
    p911: 'boxer6', cayman: 'boxer6', beetle: 'boxer4', fiat500: 'i3',
    hummer: 'v8truck', crownvic: 'v8truck', smart: 'i3', series3: 'i4',
};

// The engine of a vehicle as the game builds it: its own profile and driving spec say what it
// is (the base kinds as before; electric cars, lorries, small three-cylinders, rear-engined
// flat fours and sixes, sixes, eights and twelves by power and class). v: a Car, Bike, Boat or Plane.
export function engineOf(v) {
    if (v.airboat) return 'airboat';                                // (round 11: the fan has its own voice)
    if (v.type === 'heli') return 'heli';
    if (v.engine && ENGINES[v.engine]) return v.engine;        // (a vehicle that says what it has: the airboat's aircraft engine)
    const base = engineFor(v.type, v.kind);
    if (v.type !== 'car') return base;
    if (CAR_ENGINE[v.kind]) return CAR_ENGINE[v.kind];
    const P = v.profile, S = v.spec || {};
    if (!P) return base;
    const kW = (S.power || 150000) / 1000, mass = S.mass || 1500, cls = P.cls || v.kind;
    if (P.ev) return 'electric';
    if (v.kind === 'police' || P.police || S.police) return 'v8police';
    if (P.tractor || mass > 3500) return 'dieselhd';
    if (cls === 'van' && kW < 220) return 'diesel4';
    if (P.engine === 'rear' && cls !== 'super') return kW < 130 ? 'boxer4' : 'boxer6';
    if (P.engine === 'rear') return kW > 400 ? 'v12' : 'boxer6';
    if (cls === 'police') return 'v8police';
    if (cls === 'super') return kW > 450 ? 'v12' : kW > 300 ? 'v8' : 'v6';
    if (cls === 'muscle' || kW >= 300) return cls === 'pickup' || cls === 'suv' || cls === 'van' ? 'v8truck' : 'v8';
    if (cls === 'pickup') return kW >= 200 ? 'v8truck' : 'v6';
    if (kW >= 185) return 'v6';
    if (kW < 55) return 'i3';
    if (cls === 'hatch' && kW >= 110) return 'i4sport';
    return 'i4';
}

// ---------------------------------------------------------------------------- buffers
export function rng32(seed) {
    let s = (seed >>> 0) || 0x1234567;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// Noise that loops without a seam: white (flat), pink (-3 dB an octave, like rain and
// traffic), brown (-6 dB an octave, like distant rumble).
export function makeNoise(sr, seconds, colour, seed) {
    const n = Math.round(sr * seconds), fade = Math.min(n >> 2, Math.round(sr * 0.08));
    const r = rng32(seed), raw = new Float32Array(n + fade);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < raw.length; i++) {
        const w = r() * 2 - 1;
        if (colour === 'pink') {
            b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
            b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
            raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
            b6 = w * 0.115926;
        } else if (colour === 'brown') {
            last = (last + 0.02 * w) / 1.02;
            raw[i] = last * 3.5;
        } else raw[i] = w;
    }
    // the tail is folded onto the head so that the loop point cannot be heard
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = raw[i];
    for (let i = 0; i < fade; i++) {
        const t = i / fade, a = Math.sin(t * Math.PI / 2), b = Math.cos(t * Math.PI / 2);
        out[i] = raw[i] * a + raw[n + i] * b;
    }
    return out;
}

// The reverb's impulse response: a few early echoes off the facades, then a tail that
// loses its treble first, as sound does between buildings. Returns [left, right].
export function makeImpulse(sr, seconds, seed, opts = {}) {
    const n = Math.round(sr * seconds), r = rng32(seed);
    const rt = opts.rt60 || seconds * 0.8, bright = opts.bright || 5000, dark = opts.dark || 900;
    const out = [new Float32Array(n), new Float32Array(n)];
    const pre = Math.round(sr * (opts.pre || 0.012));
    for (let ch = 0; ch < 2; ch++) {
        const d = out[ch];
        let lp = 0, lp2 = 0;
        for (let i = pre; i < n; i++) {
            const t = (i - pre) / sr;
            const env = Math.exp(-6.91 * t / rt) * Math.min(1, t / 0.03);
            const fc = dark + (bright - dark) * Math.exp(-t / (rt * 0.3));
            const a = 1 - Math.exp(-6.2832 * fc / sr);
            lp += a * ((r() * 2 - 1) - lp); lp2 += a * (lp - lp2);
            d[i] = lp2 * env * Math.sqrt(sr / (2 * fc));     // keep the level as the filter closes
        }
        // early reflections: discrete slaps, alternating sides
        const taps = opts.taps || 7, early = opts.early || 0.075;
        for (let k = 0; k < taps; k++) {
            const t = 0.008 + early * (k + r()) / taps, at = pre + Math.round(t * sr);
            const g = (0.9 - 0.6 * k / taps) * ((k + ch) % 2 ? 0.45 : 1) * (r() < 0.5 ? -1 : 1);
            if (at + 2 < n) { d[at] += g * 0.6; d[at + 1] += g * 0.3; d[at + 2] += g * 0.1; }
        }
    }
    // scale to unit energy so the send level means the same for every length
    let e = 0;
    for (let ch = 0; ch < 2; ch++) for (let i = 0; i < n; i++) e += out[ch][i] * out[ch][i];
    const k = 1 / Math.sqrt(e / 2 || 1);
    for (let ch = 0; ch < 2; ch++) for (let i = 0; i < n; i++) out[ch][i] *= k;
    return out;
}

// (round 15) The same impulse made once and shared: the radio and every band of it ask for the same
// reverb again and again (each station's loop for other cars' radios builds a radio of its own), and
// one impulse is 5-20 ms of work on the main thread. The arrays returned must not be changed.
const _impulses = new Map();
export function sharedImpulse(sr, seconds, seed, opts = {}) {
    const key = `${sr}|${seconds}|${seed}|${JSON.stringify(opts)}`;
    let v = _impulses.get(key);
    if (!v) { v = makeImpulse(sr, seconds, seed, opts); if (_impulses.size > 12) _impulses.clear(); _impulses.set(key, v); }
    return v;
}

// Rain drops: every drop is a tiny ringing tick at its own pitch, loudness and place.
// Events wrap round the end, so the buffer loops seamlessly. Returns [left, right].
export function makeDroplets(sr, seconds, perSecond, seed) {
    const n = Math.round(sr * seconds), r = rng32(seed);
    const out = [new Float32Array(n), new Float32Array(n)];
    const count = Math.round(seconds * perSecond);
    for (let k = 0; k < count; k++) {
        const at = Math.floor(r() * n);
        const f = 900 * Math.pow(9, r());                   // 900 Hz .. 8 kHz, evenly by octave
        const dec = (0.0012 + 0.006 * r() * r()) * sr;
        const amp = Math.pow(r(), 3) * 0.9 + 0.04;            // many quiet, few loud
        const pan = r(), gl = Math.cos(pan * Math.PI / 2), gr = Math.sin(pan * Math.PI / 2);
        const len = Math.min(n, Math.round(dec * 6)), w = 6.2832 * f / sr, ph = r() * 6.2832;
        const splat = r() < 0.3 ? 0.5 : 0.15;
        for (let i = 0; i < len; i++) {
            const e = Math.exp(-i / dec) * Math.min(1, i / 3);
            const v = (Math.sin(w * i + ph) * (1 - splat) + (r() * 2 - 1) * splat) * e * amp;
            const j = (at + i) % n;
            out[0][j] += v * gl; out[1][j] += v * gr;
        }
    }
    return out;
}

// Loose ground under a tyre: a dense crackle of small stones, each a short knock, over a
// bed of hiss. Loops seamlessly.
export function makeGravel(sr, seconds, perSecond, seed) {
    const n = Math.round(sr * seconds), r = rng32(seed), out = new Float32Array(n);
    const count = Math.round(seconds * perSecond);
    for (let k = 0; k < count; k++) {
        const at = Math.floor(r() * n);
        const f = 500 * Math.pow(8, r()), dec = (0.0008 + 0.004 * r()) * sr;
        const amp = Math.pow(r(), 2) * 0.8 + 0.05, w = 6.2832 * f / sr;
        const len = Math.min(n, Math.round(dec * 5));
        for (let i = 0; i < len; i++) out[(at + i) % n] += (Math.sin(w * i) * 0.5 + (r() * 2 - 1) * 0.5) * Math.exp(-i / dec) * amp;
    }
    return out;
}

// A steady stretch of an engine, made to loop: the sound of a car going by.
export function makeEngineLoop(sr, seconds, engine, rpm, load, seed) {
    const Voice = engineDSP();
    const cfg = ENGINES[engine];
    const v = new Voice(sr, cfg, seed);
    const n = Math.round(sr * seconds), warm = Math.round(sr * 0.5), fade = Math.round(sr * 0.1);
    const raw = new Float32Array(warm + n + fade);
    v.startT = -1; v.ign = 1; v.run = 1; v.rpm = rpm; v.load = load;
    v.process(raw, 0, raw.length, rpm, load, 1);
    v.startT = -1;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = raw[warm + i];
    for (let i = 0; i < fade; i++) {
        const t = i / fade, a = Math.sin(t * Math.PI / 2), b = Math.cos(t * Math.PI / 2);
        out[i] = raw[warm + i] * a + raw[warm + n + i] * b;
    }
    return out;
}

// Crickets for the hills at night: a few insects, each with its own pitch, pace and
// place, chirping in short trains of pulses. Loops seamlessly. Returns [left, right].
export function makeCrickets(sr, seconds, seed) {
    const n = Math.round(sr * seconds), r = rng32(seed);
    const out = [new Float32Array(n), new Float32Array(n)];
    for (let c = 0; c < 5; c++) {
        const f = 4100 + 1100 * r(), pan = r(), gl = Math.cos(pan * Math.PI / 2), gr = Math.sin(pan * Math.PI / 2);
        const period = 0.45 + 0.4 * r(), pulses = 3 + Math.floor(r() * 2), rate = 24 + 12 * r(), amp = 0.25 + 0.6 * r();
        const len = Math.round(0.62 / rate * sr), w = 6.2832 * f / sr;
        for (let t = r() * period; t < seconds - 0.2; t += period * (0.92 + 0.16 * r())) {
            for (let k = 0; k < pulses; k++) {
                const at = Math.round((t + k / rate) * sr), a = amp * (k === 0 ? 0.7 : 1);
                for (let i = 0; i < len; i++) {
                    const v = Math.sin(w * i) * (0.5 - 0.5 * Math.cos(6.2832 * i / len)) * a;
                    const j = (at + i) % n;
                    out[0][j] += v * gl; out[1][j] += v * gr;
                }
            }
        }
    }
    return out;
}

// ---------------------------------------------------------------------- round 11: places and crowds
// Each loops seamlessly (events wrap round the end) and returns [left, right]. They are made
// once at start-up, one job at a time (GameAudio.later), each a few milliseconds of work.

// a two-pole resonator's coefficients for f Hz with bandwidth bw Hz (peak gain about 1)
function reson(sr, f, bw) {
    const r = Math.exp(-Math.PI * bw / sr), c = 2 * r * Math.cos(6.2832 * f / sr);
    return [c, -r * r, (1 - r * r) * 0.5];
}

// Cicadas and grasshoppers of a hot afternoon: each insect a buzz (a fast train of clicks
// through its own resonance, 4 to 7 kHz) that swells, holds and dies over a few seconds,
// some near, most far. The whole bed shimmers.
export function makeCicadas(sr, seconds, seed) {
    const n = Math.round(sr * seconds), r = rng32(seed), out = [new Float32Array(n), new Float32Array(n)];
    for (let c = 0; c < 7; c++) {
        const f = 4200 + 2800 * r(), rate = 120 + 260 * r(), amp = (c < 2 ? 0.5 : 0.18) * (0.6 + 0.4 * r());
        const pan = r(), gl = Math.cos(pan * Math.PI / 2), gr = Math.sin(pan * Math.PI / 2);
        const [a1, a2, b0] = reson(sr, f, 350 + 500 * r());
        const swell = 1.5 + 3 * r(), start = r() * seconds, len = Math.min(n, Math.round((swell * (1.2 + r())) * sr));
        let y1 = 0, y2 = 0, ph = 0, env = 0;
        const at = Math.round(start * sr), inc = rate / sr;
        for (let i = 0; i < len; i++) {
            if ((i & 63) === 0) env = Math.pow(Math.sin(Math.PI * i / len), 0.6) * amp;
            ph += inc;
            let x = 0;
            if (ph >= 1) { ph -= 1; x = b0 * 8; }
            const y = x + a1 * y1 + a2 * y2; y2 = y1; y1 = y;
            const v = y * env;
            let j = at + i; if (j >= n) j -= n;
            out[0][j] += v * gl; out[1][j] += v * gr;
        }
    }
    return out;
}

// Frogs after dark: a chorus of croakers (a low "rrr-ibbit": pulses of a 250-650 Hz tone in
// short trains), a few bullfrogs (a deep 'jug' near 120 Hz) and tree frogs peeping at
// 2-3 kHz, each calling at its own pace from its own place.
export function makeFrogs(sr, seconds, seed) {
    const n = Math.round(sr * seconds), r = rng32(seed), out = [new Float32Array(n), new Float32Array(n)];
    const add = (at, len, fn, gl, gr) => { for (let i = 0; i < len; i++) { const v = fn(i), j = (at + i) % n; out[0][j] += v * gl; out[1][j] += v * gr; } };
    for (let k = 0; k < 9; k++) {
        const kind = k < 5 ? 'croak' : k < 7 ? 'bull' : 'peep';
        const pan = r(), gl = Math.cos(pan * Math.PI / 2), gr = Math.sin(pan * Math.PI / 2), amp = 0.12 + 0.25 * r();
        const f = kind === 'croak' ? 250 + 400 * r() : kind === 'bull' ? 105 + 40 * r() : 2100 + 900 * r();
        const period = kind === 'peep' ? 0.35 + 0.4 * r() : kind === 'bull' ? 2.5 + 2 * r() : 0.9 + 1.4 * r();
        for (let t = r() * period; t < seconds; t += period * (0.8 + 0.4 * r())) {
            const at = Math.round(t * sr), w = 6.2832 * f / sr;
            if (kind === 'croak') {
                const pulses = 2 + Math.floor(r() * 4), pl = Math.round(0.018 * sr), gap = Math.round((0.03 + 0.02 * r()) * sr);
                for (let p = 0; p < pulses; p++) add(at + p * gap, pl, (i) => Math.sin(w * i + 1.5 * Math.sin(w * 0.5 * i)) * Math.sin(Math.PI * i / pl) * amp, gl, gr);
            } else if (kind === 'bull') {
                const len = Math.round(0.35 * sr);
                add(at, len, (i) => (Math.sin(w * i) + 0.5 * Math.sin(2 * w * i) + 0.3 * Math.sin(3 * w * i)) * Math.sin(Math.PI * i / len) * (0.7 + 0.3 * Math.sin(6.2832 * 18 * i / sr)) * amp * 1.2, gl, gr);
            } else {
                const len = Math.round(0.06 * sr);
                add(at, len, (i) => Math.sin(w * i * (1 + 0.15 * i / len)) * Math.sin(Math.PI * i / len) * amp * 0.5, gl, gr);
            }
        }
    }
    return out;
}

// Birds of the swamp and the shore: whistles that glide (a gliding sine with a little
// warble), chirps in quick runs, and now and then a harsh squawk (a heron, a grackle).
export function makeBirdCalls(sr, seconds, perSecond, seed) {
    const n = Math.round(sr * seconds), r = rng32(seed), out = [new Float32Array(n), new Float32Array(n)];
    const count = Math.round(seconds * perSecond);
    for (let k = 0; k < count; k++) {
        const at = Math.floor(r() * n), kind = r(), pan = r(), gl = Math.cos(pan * Math.PI / 2), gr = Math.sin(pan * Math.PI / 2);
        const amp = 0.05 + 0.2 * Math.pow(r(), 2);
        if (kind < 0.45) {                    // a gliding whistle
            const f0 = 1800 + 2600 * r(), f1 = f0 * (0.6 + 0.9 * r()), len = Math.round((0.15 + 0.4 * r()) * sr);
            let ph = 0;
            for (let i = 0; i < len; i++) {
                const u = i / len; ph += 6.2832 * (f0 + (f1 - f0) * u) * (1 + 0.02 * Math.sin(6.2832 * 30 * i / sr)) / sr;
                const v = Math.sin(ph) * Math.sin(Math.PI * u) * amp, j = (at + i) % n; out[0][j] += v * gl; out[1][j] += v * gr;
            }
        } else if (kind < 0.85) {             // a run of chirps
            const f = 2500 + 3500 * r(), m = 3 + Math.floor(r() * 6), cl = Math.round(0.03 * sr), gap = Math.round((0.05 + 0.05 * r()) * sr);
            for (let c = 0; c < m; c++) {
                let ph = 0;
                for (let i = 0; i < cl; i++) { ph += 6.2832 * f * (1.2 - 0.4 * i / cl) / sr; const v = Math.sin(ph) * Math.sin(Math.PI * i / cl) * amp, j = (at + c * gap + i) % n; out[0][j] += v * gl; out[1][j] += v * gr; }
            }
        } else {                              // a squawk: a buzzy low call
            const f = 450 + 500 * r(), len = Math.round((0.18 + 0.2 * r()) * sr), w = 6.2832 * f / sr;
            for (let i = 0; i < len; i++) {
                const u = i / len, s = Math.sin(w * i), v = Math.sign(s) * Math.pow(Math.abs(s), 0.4) * Math.sin(Math.PI * u) * amp * 0.7 * (1 - 0.3 * u);
                const j = (at + i) % n; out[0][j] += v * gl; out[1][j] += v * gr;
            }
        }
    }
    return out;
}

// People talking, none of it words: each talker a buzz at the pitch of a voice (with a
// rising and falling contour) through two formants that change every syllable, in phrases
// with pauses between. talkers: how many at once; far: 0 near .. 1 a room's length away
// (the highs go first). This is the murmur of a crowd, a café terrace, a street.
export function makeBabble(sr, seconds, talkers, seed, far = 0.5) {
    const n = Math.round(sr * seconds), r = rng32(seed), out = [new Float32Array(n), new Float32Array(n)];
    const F1 = [300, 400, 550, 700, 800, 500], F2 = [2300, 2000, 1700, 1200, 900, 1500];
    for (let k = 0; k < talkers; k++) {
        const pan = 0.15 + 0.7 * r(), gl = Math.cos(pan * Math.PI / 2), gr = Math.sin(pan * Math.PI / 2);
        const f0base = r() < 0.5 ? 105 + 30 * r() : 190 + 50 * r(), amp = 0.25 + 0.3 * r();
        let i = Math.floor(r() * n * 0.3), ph = 0;
        let a1 = 0, a2 = 0, b0 = 0, c1 = 0, c2 = 0, d0 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0, lp = 0;
        const total = i + n;
        while (i < total) {
            const syl = 2 + Math.floor(r() * 7);                      // syllables in a phrase
            for (let s = 0; s < syl && i < total; s++) {
                const len = Math.round((0.09 + 0.14 * r()) * sr), v = Math.floor(r() * F1.length);
                [a1, a2, b0] = reson(sr, F1[v] * (0.9 + 0.2 * r()), 90);
                [c1, c2, d0] = reson(sr, F2[v] * (0.9 + 0.2 * r()), 140);
                const rise = (r() - 0.4) * 0.25, f0 = f0base * (1 + 0.1 * (r() - 0.5));
                for (let q = 0; q < len && i < total; q++, i++) {
                    const u = q / len;
                    ph += f0 * (1 + rise * u) / sr;
                    const x = ph >= 1 ? (ph -= 1, 1) : 0;
                    const y = b0 * x * 6 + a1 * y1 + a2 * y2; y2 = y1; y1 = y;
                    const z = d0 * x * 4 + c1 * z1 + c2 * z2; z2 = z1; z1 = z;
                    const e = Math.min(1, u * 8) * Math.min(1, (1 - u) * 5);
                    lp += (1 - 0.55 * far) * ((y + z * (1 - 0.6 * far)) - lp);
                    const val = lp * e * amp, j = i % n;
                    out[0][j] += val * gl; out[1][j] += val * gr;
                }
            }
            i += Math.round((0.2 + 0.9 * r()) * sr);                   // a pause between phrases
        }
    }
    // a little lower for every talker added, so that the level is the crowd's, not the sum's
    const k = 1 / Math.sqrt(Math.max(1, talkers));
    for (const d of out) for (let i = 0; i < n; i++) d[i] *= k;
    return out;
}
