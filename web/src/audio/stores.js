// (round 30, sound) The inside of a shop, a petrol station's kiosk, a mall or a restaurant:
//   the hum of the drinks fridges (the compressor's mains hum and its fan, cycling slowly on and off),
//   the faint buzz of the strip lights overhead,
//   in a restaurant the kitchen's extractor fan and now and then a plate or a glass,
//   and the door chime (a two-note electronic "ding-dong") on the way in and on the way out.
// A room of a building is reported by the interiors (game.audio.setSpace({ kind, volume, soft, use, id }));
// what the room is used for (world/interiors/floorplan.js usageOf) picks the profile below.
// Nothing is built until the first shop is entered (about twenty nodes), and the beds fall silent
// outside, so a game that never goes into a shop pays nothing for this.

// use -> profile: fridge (0..1), lights (0..1), kitchen (0..1), chime (true: a door chime)
const PROFILES = {
    shop: { fridge: 1, lights: 1, kitchen: 0, chime: true },
    petrol: { fridge: 1, lights: 1, kitchen: 0, chime: true },
    mall: { fridge: 0.3, lights: 1, kitchen: 0, chime: false },
    restaurant: { fridge: 0.4, lights: 0.4, kitchen: 1, chime: true },
    bank: { fridge: 0, lights: 0.8, kitchen: 0, chime: false },
    clinic: { fridge: 0.2, lights: 1, kitchen: 0, chime: true },
    bar: { fridge: 0.6, lights: 0.2, kitchen: 0.3, chime: false },
};
export function storeProfile(use) { return use ? PROFILES[use] || null : null; }

export class StoreSound {
    constructor(A) {
        this.A = A;
        this.built = false;
        this.cur = null;          // the profile of the room the listener is in
        this.curId = null;        // the building (a chime only when the building changes)
        this.chimes = 0;
        this.clinkT = 2;
    }

    build() {
        const A = this.A, ctx = A.ctx;
        this.built = true;
        const bus = this.bus = ctx.createGain(); bus.gain.value = 1;
        bus.connect(A.ambVol);                    // the ambience fader (and from there the room's reverb)
        // ---- the fridges: mains hum (60 Hz and its harmonics, the 120 Hz strongest), a fan's soft
        // broadband whirr, and the compressor that comes and goes over half a minute
        this.fridge = ctx.createGain(); this.fridge.gain.value = 0; this.fridge.connect(bus);
        const humW = ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 0.5, 1, 0.35, 0.25, 0.08, 0.05]));
        const hum = ctx.createOscillator(); hum.setPeriodicWave(humW); hum.frequency.value = 60;
        const humG = ctx.createGain(); humG.gain.value = 0.14;
        hum.connect(humG).connect(this.fridge); hum.start();
        A.lfo(hum.detune, 0.07, 3);
        this.cycle = A.drift(humG.gain, 0.08, 0.006);              // the compressor cycling (slow brown noise on its level)
        const fan = A.noiseChannel('lowpass', 520, 0.7, 0.1, A.pinkBuf, this.fridge);
        A.drift(fan.f.detune, 200, 0.05);
        // ---- the strip lights: a thin buzz at twice the mains, high up where the ballast whines
        this.lights = ctx.createGain(); this.lights.gain.value = 0; this.lights.connect(bus);
        const buzz = ctx.createOscillator(); buzz.type = 'sawtooth'; buzz.frequency.value = 120;
        const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 2400; bf.Q.value = 1.5;
        const bg = ctx.createGain(); bg.gain.value = 0.012;
        buzz.connect(bf).connect(bg).connect(this.lights); buzz.start();
        // ---- the kitchen: an extractor fan (a broad roar with a tone in it)
        this.kitchen = ctx.createGain(); this.kitchen.gain.value = 0; this.kitchen.connect(bus);
        A.noiseChannel('bandpass', 380, 0.5, 0.4, A.pinkBuf, this.kitchen);
        const blade = ctx.createOscillator(); blade.frequency.value = 147;
        const blg = ctx.createGain(); blg.gain.value = 0.02;
        blade.connect(blg).connect(this.kitchen); blade.start();
    }

    // From audio.setSpace: the room the listener is in now (null: outdoors).
    set(space) {
        const prof = space && space.kind === 'indoor' ? storeProfile(space.use) : null;
        const id = space && space.kind === 'indoor' ? space.id ?? null : null;
        if (prof && !this.built) this.build();
        const was = this.cur, wasId = this.curId;
        this.cur = prof; this.curId = id;
        // the chime: in through a shop's door, or out of it (the building changed and one side has a chime)
        if (id !== wasId && ((prof && prof.chime) || (was && was.chime))) this.chime(prof && prof.chime ? 1 : 0.7);
    }

    // The door chime: two bell-like notes a major third apart, the second lower ("ding-dong"),
    // each with the inharmonic partials of a small struck bar, at the door's place in the room.
    chime(k = 1) {
        const A = this.A;
        if (!A.ok) return;
        const t = A.now() + 0.02;
        const out = A.sfx;
        for (const [i, f] of [[0, 1319], [1, 1047]]) {
            const at = t + i * 0.42;
            A.shots.ping(at, f, 0.06 * k, 0.9, out);
            A.shots.ping(at, f * 2.76, 0.02 * k, 0.35, out);
            A.shots.ping(at, f * 5.4, 0.008 * k, 0.15, out);
        }
        this.chimes++;
    }

    // paused, on the title screen: the beds down (the room is still known, they come back on update)
    quiet() {
        if (!this.built) return;
        const A = this.A;
        A.set(this.fridge.gain, 0); A.set(this.lights.gain, 0); A.set(this.kitchen.gain, 0);
    }

    update(dt) {
        if (!this.built) return;
        const A = this.A, p = this.cur;
        const fl = p ? p.fridge : 0, li = p ? p.lights : 0, ki = p ? p.kitchen : 0;
        A.set(this.fridge.gain, fl * 0.5, p ? 0.4 : 0.15);
        A.set(this.lights.gain, li * 0.5, p ? 0.4 : 0.15);
        A.set(this.kitchen.gain, ki * 0.45, p ? 0.6 : 0.15);
        // a plate set down, a glass, cutlery: now and then in a restaurant or a bar
        if (ki > 0) {
            this.clinkT -= dt;
            if (this.clinkT <= 0) {
                this.clinkT = 1.2 + 3.5 * A.rnd();
                const t = A.now() + 0.01, n = 1 + Math.floor(3 * A.rnd());
                for (let j = 0; j < n; j++) A.shots.ping(t + 0.06 * j, 2200 + 3400 * A.rnd(), 0.018 * ki, 0.12 + 0.2 * A.rnd(), A.sfx, 0.998);
            }
        }
    }
}
