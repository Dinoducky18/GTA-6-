// (round 11) People as a crowd: the murmur of a street, a terrace or a club that follows how
// many people are really near the listener (game.peds), what they do when something happens
// (screams and running feet when people flee from gunfire, a crash or a blast; a gasp and a
// shout from the bystanders of a crash or an explosion), and the police radio crackling from
// a patrol car standing or rolling nearby.
//
// The murmur is two beds made at start-up (dsp.js makeBabble): a few voices close by, and a
// crowd further off. The number of people within about 35 metres (the near ones counting
// more) picks the mix; the place adds a little (places.js chatter: a busy street at night
// has talk in the bars too) and the hour is in that. Fleeing people turn the murmur down and
// the screams up. The police radio is one emitter of the spatial pool, switched on only while
// a call is on air.

import { makeBabble } from './dsp.js';
import { Sleeper } from './ambience.js';

const VOWELS = [[780, 1200, 2600], [400, 2200, 2950], [520, 900, 2500], [700, 1700, 2600], [300, 870, 2240]];
const RADIO_KIND = { ref: 2.5, roll: 1, max: 45, pri: 1 };

export class Crowd {
    constructor(A) {
        this.A = A;
        const ctx = A.ctx;
        this.near = 0; this.fleeing = 0; this.panic = 0; this.count = 0;
        this.scanT = 0; this.screamT = 0; this.radioT = 4; this.reacts = [];
        this.few = ctx.createGain(); this.few.gain.value = 0; this.few.connect(A.sfx);
        this.many = ctx.createGain(); this.many.gain.value = 0;
        // (a crowd further off: its highs are gone and it fills the room)
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.5;
        this.many.connect(lp).connect(A.sfx);
        A.later(() => { A.loop(A.buffer(makeBabble(ctx.sampleRate, 4.3, 3, 51, 0.15))).connect(this.few); });
        A.later(() => { A.loop(A.buffer(makeBabble(ctx.sampleRate, 5.1, 10, 53, 0.6))).connect(this.many); });
        // the police radio: a narrow band, a little distorted, through one emitter
        this.radio = A.space.emitter(RADIO_KIND);
        this.radioHp = ctx.createBiquadFilter(); this.radioHp.type = 'highpass'; this.radioHp.frequency.value = 420;
        this.radioLp = ctx.createBiquadFilter(); this.radioLp.type = 'lowpass'; this.radioLp.frequency.value = 2900;
        this.radioSh = ctx.createWaveShaper(); this.radioSh.curve = A.distCurve(4);
        this.radioG = ctx.createGain(); this.radioG.gain.value = 0.7;
        this.radioHp.connect(this.radioLp).connect(this.radioSh).connect(this.radioG).connect(this.radio.input);
        this.onAir = 0; this.radioCar = null;
        // (an empty street's murmur is taken out of the graph: ambience.js Sleeper)
        this.sleepers = [new Sleeper(A, this.few, A.sfx), new Sleeper(A, this.many, lp)];
        this.stats = { calls: 0, screams: 0, reacts: 0 };
    }

    quiet() {
        const A = this.A;
        A.set(this.few.gain, 0); A.set(this.many.gain, 0);
        this.radio.off(); this.onAir = 0;
    }

    // Something happened at (x, z) that bystanders react to (a crash, a blast): k 0..1. Those
    // near it gasp or shout a moment later.
    react(x, z, k = 1) { if (this.reacts.length < 8) this.reacts.push(x, z, k, this.A.now()); }

    update(dt, game, amb) {
        const A = this.A, L = A.space.L;
        const peds = game.peds && game.peds.list;
        // ---- how many people, and how many running
        this.scanT -= dt;
        if (this.scanT <= 0) {
            this.scanT = 0.25;
            let near = 0, flee = 0, count = 0;
            if (peds) for (let i = 0; i < peds.length; i++) {
                const p = peds[i], d = Math.hypot(p.x - L.x, p.z - L.z);
                if (d > 35 || p.dead || p.mode === 'dead' || p.mode === 'ragdoll') continue;
                count++;
                const wgt = d < 8 ? 1 : 1 - 0.7 * (d - 8) / 27;     // (the near ones count more)
                near += wgt;
                if (p.mode === 'flee') flee += wgt;
            }
            this.near = near; this.fleeing = flee; this.count = count;
        }
        const chatter = amb && amb.mix ? amb.mix.chatter : 0;
        const talkers = this.near + 3 * chatter;
        const pt = this.near > 0.5 ? Math.min(1, this.fleeing / Math.max(1, this.near) * 1.5) : 0;
        this.panic += (pt - this.panic) * (1 - Math.exp(-dt / (pt > this.panic ? 0.3 : 3)));
        const calm = 1 - 0.85 * this.panic, indoor = A.spaces.indoor ? 1.3 : 1;
        A.set(this.few.gain, Math.round(Math.min(1, talkers / 4) * 0.16 * calm * indoor * 1000) / 1000, 0.8);
        A.set(this.many.gain, Math.round(Math.max(0, Math.min(1, (talkers - 3) / 15)) * 0.22 * calm * indoor * 1000) / 1000, 1.2);
        for (const z of this.sleepers) z.update(dt);
        // ---- screams while people flee: from where the runners are
        this.screamT -= dt;
        if (this.panic > 0.15 && this.screamT <= 0 && peds) {
            this.screamT = 0.25 + 1.2 * A.rnd() / (0.3 + this.panic);
            const runners = _run; runners.length = 0;
            for (let i = 0; i < peds.length; i++) { const p = peds[i]; if (p.mode === 'flee' && Math.hypot(p.x - L.x, p.z - L.z) < 60) runners.push(p); }
            if (runners.length) {
                const p = runners[Math.floor(A.rnd() * runners.length)];
                A.life.voice(A.rnd() < 0.7 ? 'scream' : 'shout', p.x, (p.y || 0) + 1.6, p.z, p.slot);
                this.stats.screams++;
            }
        }
        // ---- bystanders' reactions to a crash or a blast
        const q = this.reacts, now = A.now();
        for (let i = 0; i < q.length; i += 4) {
            if (now - q[i + 3] < 0.2) continue;
            const x = q[i], z = q[i + 1], k = q[i + 2];
            q.splice(i, 4); i -= 4;
            if (!peds) continue;
            let n = 0;
            for (let j = 0; j < peds.length && n < 1 + Math.round(2 * k); j++) {
                const p = peds[j];
                if (Math.hypot(p.x - x, p.z - z) > 40 || Math.hypot(p.x - L.x, p.z - L.z) > 70) continue;
                if (A.rnd() > 0.5) continue;
                A.life.voice(A.rnd() < 0.5 * k ? 'scream' : A.rnd() < 0.5 ? 'shout' : 'hey', p.x, (p.y || 0) + 1.6, p.z, p.slot);
                n++; this.stats.reacts++;
            }
        }
        this.policeRadio(dt, game, L);
    }

    // The radio of the nearest patrol car within thirty metres: now and then a call from the
    // dispatcher, a few words of no language through a narrow, crackling band, the squelch
    // before and after.
    policeRadio(dt, game, L) {
        const A = this.A;
        let car = null, best = 30;
        const units = game.police && game.police.units;
        if (units) for (const u of units) {
            const c = u.car;
            if (!c || !c.group || c === game.vehicle) continue;
            const p = c.group.position, d = Math.hypot(p.x - L.x, p.z - L.z);
            if (d < best) { best = d; car = { x: p.x, y: p.y || 0, z: p.z }; }
        }
        const agents = game.traffic && game.traffic.agents;
        if (!car && agents) for (const a of agents) {
            if (a.kind !== 'police') continue;
            const d = Math.hypot(a.x - L.x, a.z - L.z);
            if (d < best) { best = d; car = { x: a.x, y: a.y || L.y - 1.5, z: a.z }; }
        }
        if (this.onAir > 0) {
            this.onAir -= dt;
            const c = car || this.radioCar;
            if (c) this.radio.set(c.x, c.y + 1.2, c.z, 1);
            if (this.onAir <= 0) this.radio.off();
            return;
        }
        if (!car) { this.radioT = Math.max(this.radioT, 1.5); return; }
        this.radioT -= dt;
        if (this.radioT > 0) return;
        this.radioT = 5 + 9 * A.rnd();
        this.radioCar = car;
        this.radio.set(car.x, car.y + 1.2, car.z, 1);
        this.onAir = this.call(A.now() + 0.08) + 0.3;
        this.stats.calls++;
    }

    // One call on the radio, starting at t; returns how long it lasts.
    call(t) {
        const A = this.A, dest = this.radioHp, life = A.life;
        // squelch open: a click and a hiss
        A.burst(0.25, 3000, 0.06, 'highpass', 0.7, dest, t);
        let u = t + 0.09;
        const words = 3 + Math.floor(A.rnd() * 5), f0 = A.rnd() < 0.5 ? 125 : 205;
        for (let w = 0; w < words; w++) {
            const syl = 1 + Math.floor(A.rnd() * 3);
            for (let s = 0; s < syl; s++) {
                const dur = 0.07 + 0.09 * A.rnd();
                life.syllable(u, f0 * (0.95 + 0.15 * A.rnd()), dur, VOWELS[Math.floor(A.rnd() * VOWELS.length)], 0.32, 0.95 + 0.15 * A.rnd(), dest, 3);
                u += dur * 0.85;
            }
            u += 0.05 + 0.12 * A.rnd();
        }
        // squelch tail: the hiss as the key is let go
        A.burst(0.3, 2200, 0.14, 'bandpass', 0.6, dest, u);
        return u + 0.15 - t;
    }
}
const _run = [];
