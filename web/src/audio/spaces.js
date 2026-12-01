// The space the listener is in: what the reverb sounds like, and how much of the world
// outside gets through.
//
// Outdoors the place decides: between tall buildings ("canyon") early slaps off the
// facades and a long bright tail; low houses ("suburb") a short, soft one; open country
// almost nothing; under a bridge or in a tunnel ("underpass") a dense, long, boomy one.
// Indoors, game.audio.setSpace({ kind: 'indoor', volume, soft }) picks a room of that
// many cubic metres; soft (0..1) is how much the furnishings soak up (Sabine's formula
// gives the time the tail takes to die away); setSpace(null) goes back outdoors.
//
// The impulse responses are computed at start-up (outdoors) or the first time a room of
// that size is asked for (indoors, kept), and the reverb crossfades between two convolvers
// so that a change of space is never a jump.
//
// The "outside" bus carries the world (emitters, the city, rain on the ground, weather).
// Inside a car with the windows shut it is muffled, and the cabin has its own sound (a
// low boom and the fan); windows down or broken let it in. Indoors the walls muffle it.

import { makeImpulse } from './dsp.js';
import { MINI } from '../core/edition.js';

// rt60: seconds to die away by 60 dB; send: how much of the world goes into it;
// early: the spread of the first reflections, taps: how many
export const OUTDOOR = {
    open: { rt60: 0.45, send: 0.035, pre: 0.03, early: 0.12, taps: 3, bright: 3500, dark: 900, seconds: 0.9 },
    suburb: { rt60: 0.85, send: 0.08, pre: 0.018, early: 0.09, taps: 6, bright: 4500, dark: 1000, seconds: 1.3 },
    canyon: { rt60: 1.7, send: 0.3, pre: 0.012, early: 0.16, taps: 11, bright: 6000, dark: 1300, seconds: 2.2 },
    underpass: { rt60: 2.3, send: 0.42, pre: 0.006, early: 0.05, taps: 14, bright: 2800, dark: 600, seconds: 2.6 },
    // (round 11) a road tunnel: a long, dense, dark tail and a strong flutter of early echoes off
    // the walls close either side; a parking garage: low concrete decks, a shorter but bright,
    // hard tail with quick slaps
    tunnel: { rt60: 3.0, send: 0.45, pre: 0.004, early: 0.04, taps: 18, bright: 2400, dark: 450, seconds: 3.4 },
    garage: { rt60: 1.8, send: 0.42, pre: 0.003, early: 0.03, taps: 16, bright: 5200, dark: 1100, seconds: 2.2 },
};
// (round 11) how much the engine booms under a roof: a peak in the low end of the player's vehicle
const BOOM = { tunnel: 5, underpass: 3, garage: 4 };
// (a roof is followed quickly: driving into a tunnel the echo comes at once, not after a second and a half)
const ROOFED = { tunnel: 1, underpass: 1, garage: 1 };

// A room's reverb from its size and how soft it is (Sabine: rt60 = 0.161 V / (S a)).
export function roomOf(volume = 200, soft = 0.5) {
    const V = Math.max(10, Math.min(60000, volume));
    const S = 6 * Math.pow(V, 2 / 3), a = 0.06 + 0.5 * Math.max(0, Math.min(1, soft));
    const rt60 = Math.max(0.18, Math.min(3.2, 0.161 * V / (S * a)));
    const side = Math.cbrt(V);
    return {
        rt60, send: 0.18 + 0.2 * Math.min(1, rt60 / 1.5), pre: Math.min(0.04, side / 343 * 0.6), early: Math.min(0.1, side / 343 * 2.5), taps: 9,
        bright: 7000 - 3500 * soft, dark: 1400 - 600 * soft, seconds: Math.min(3.5, rt60 * 1.25 + 0.15),
    };
}

// The rooms the game has: every room indoors takes the nearest of these by how long its
// sound dies away. They are made with the outdoor spaces at start-up: a room's reverb made
// when the player came to it (its impulse response, and the convolver taking it) was 50 to
// 70 ms of work in one frame, for every new size of room, also when driving past.
export const ROOMS = [0.22, 0.4, 0.7, 1.1, 1.7, 2.6].map((rt60) => {
    const side = 3 + 5 * rt60;
    return { rt60, send: 0.18 + 0.2 * Math.min(1, rt60 / 1.5), pre: Math.min(0.04, side / 343 * 0.6), early: Math.min(0.1, side / 343 * 2.5), taps: 9, bright: Math.max(3500, 6600 - 1100 * rt60), dark: Math.max(800, 1300 - 180 * rt60), seconds: Math.min(3.5, rt60 * 1.25 + 0.15) };
});
export function roomClass(rt60) {
    let best = 0, bd = 1e9;
    for (let i = 0; i < ROOMS.length; i++) { const d = Math.abs(Math.log(ROOMS[i].rt60 / rt60)); if (d < bd) { bd = d; best = i; } }
    return best;
}

export class Spaces {
    constructor(A) {
        this.A = A;
        const ctx = A.ctx;
        this.name = 'suburb';
        this.preset = OUTDOOR.suburb;
        this.indoor = null;
        this.cache = new Map();
        this.slots = [null, null];
        this.gains = [ctx.createGain(), ctx.createGain()];
        for (const g of this.gains) { g.gain.value = 0; g.connect(A.verbOut); }
        this.cur = 0;
        this.switchT = 0;
        this.want = 'suburb';
        // the world outside: muffled in a car or a building
        this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.muffle.Q.value = 0.6;
        this.through = ctx.createGain(); this.through.gain.value = 1;
        A.outside.connect(this.muffle).connect(this.through).connect(A.sfx);
        // (round 11) the place's beds take the same way through the walls, to the ambience fader
        this.muffleA = ctx.createBiquadFilter(); this.muffleA.type = 'lowpass'; this.muffleA.frequency.value = 20000; this.muffleA.Q.value = 0.6;
        this.throughA = ctx.createGain(); this.throughA.gain.value = 1;
        A.ambient.connect(this.muffleA).connect(this.throughA).connect(A.ambVol);
        // (round 11) the boom of an engine in a tunnel or a garage: the low end of the player's vehicle rises
        this.roofBoom = ctx.createBiquadFilter(); this.roofBoom.type = 'peaking'; this.roofBoom.frequency.value = 70; this.roofBoom.Q.value = 0.9; this.roofBoom.gain.value = 0;
        // the cabin: a boom in the low end of whatever the car makes, and the fan
        this.boom = ctx.createBiquadFilter(); this.boom.type = 'peaking'; this.boom.frequency.value = 95; this.boom.Q.value = 1.1; this.boom.gain.value = 0;
        this.shade = ctx.createBiquadFilter(); this.shade.type = 'highshelf'; this.shade.frequency.value = 3500; this.shade.gain.value = 0;
        A.veh.connect(this.roofBoom).connect(this.boom).connect(this.shade).connect(A.sfx);
        this.fan = A.noiseChannel('bandpass', 700, 0.5, 0, A.pinkBuf, A.dry);
        this.inCar = 0; this.open = 1;
        this.state = { space: 'suburb', inCar: false, open: 1, indoor: false };
        this.convs = new Map(); this.rooms = [];
        this.asked = true;        // (the first space the place suggests is taken at once)
        // (the outdoor spaces' reverbs made after start-up, one a job, so no single moment is long)
        if (ctx.createConvolver && MINI) {
            // (the Mini edition: one reverb for every space, outdoors and in: each convolver costs the browser tens of MB,
            // and the twelve of them were about a third of the game tab's memory)
            A.later(() => { this.ir('suburb', OUTDOOR.suburb); this.conv('suburb', OUTDOOR.suburb); });
        } else if (ctx.createConvolver) {
            for (const k of Object.keys(OUTDOOR)) A.later(() => { this.ir(k, OUTDOOR[k]); this.conv(k, OUTDOOR[k]); });
            for (let i = 0; i < ROOMS.length; i++) A.later(() => { this.ir(`room:${i}`, ROOMS[i]); this.conv(`room:${i}`, ROOMS[i]); });
            A.later(() => this.use('suburb', true));
        }
    }

    ir(key, p) {
        let b = this.cache.get(key);
        if (!b) {
            const A = this.A;
            const ch = makeImpulse(A.ctx.sampleRate, p.seconds, 5 + this.cache.size, { rt60: p.rt60, pre: p.pre, early: p.early, taps: p.taps, bright: p.bright, dark: p.dark });
            // no DC: a room does not pass a steady push (and an offset in a sound would come out of it)
            for (const d of ch) { let s = 0; for (let i = 0; i < d.length; i++) s += d[i]; s /= d.length; for (let i = 0; i < d.length; i++) d[i] -= s; }
            b = A.buffer(ch);
            this.cache.set(key, b);
        }
        return b;
    }

    // The convolver of a space, made once and kept (setting a convolver's impulse response
    // is 20 to 60 ms of work on this thread, measured: it was done again at every change
    // of space, a hitch every few seconds when driving through the city). Rooms indoors:
    // the last few are kept.
    conv(key, p) {
        if (MINI) { key = 'suburb'; p = OUTDOOR.suburb; }      // (the Mini edition's one reverb: see the constructor)
        let c = this.convs.get(key);
        if (!c) {
            const ctx = this.A.ctx;
            c = ctx.createConvolver(); c.normalize = false;
            c.buffer = this.ir(key, p);
            c.nhKey = key;
            this.convs.set(key, c);
            this.built = (this.built || 0) + 1;
            if (key.startsWith('room:')) {
                this.rooms.push(key);
                if (this.rooms.length > ROOMS.length + 2) { const k = this.rooms.shift(); const o = this.convs.get(k); if (o && this.slots[0] !== o && this.slots[1] !== o) { try { o.disconnect(); } catch (e) { /* gone */ } this.convs.delete(k); } }
            }
        }
        return c;
    }

    // Crossfade the reverb to another space.
    use(key, now) {
        const A = this.A, ctx = A.ctx;
        if (!ctx.createConvolver) return;
        const p = this.indoor && key === this.indoorKey ? this.indoor : OUTDOOR[key];
        if (!p) return;
        const t = A.now(), next = this.slots[this.cur] ? 1 - this.cur : this.cur;
        const conv = this.conv(key, p);
        this.switches = (this.switches || 0) + 1;
        if (this.slots[next] !== conv) {
            // (the slot taken is the one faded out: its convolver hears nothing more and goes quiet)
            const old = this.slots[next];
            if (old) { try { A.send.disconnect(old); old.disconnect(this.gains[next]); } catch (e) { /* gone */ } }
            A.send.connect(conv); conv.connect(this.gains[next]);
            this.slots[next] = conv;
        }
        const fade = now ? 0.01 : 0.35;
        this.gains[next].gain.cancelScheduledValues(t); this.gains[next].gain.setTargetAtTime(1, t, fade);
        if (next !== this.cur) { this.gains[this.cur].gain.cancelScheduledValues(t); this.gains[this.cur].gain.setTargetAtTime(0, t, fade); }
        this.cur = next;
        this.name = key; this.preset = p;
        A.set(A.send.gain, p.send, now ? 0.01 : 0.6);
        this.state.space = key;
    }

    // From the game: a room, or null for outdoors.
    set(space) {
        if (space && space.kind === 'indoor') {
            const vol = Math.round(space.volume || 200), soft = Math.round((space.soft === undefined ? 0.5 : space.soft) * 10) / 10;
            const room = roomOf(vol, soft), k = roomClass(room.rt60);
            this.indoorKey = `room:${k}`;
            this.indoor = { ...ROOMS[k], send: room.send };
            this.want = this.indoorKey;
            this.state.indoor = true;
        } else {
            this.indoor = null; this.indoorKey = null;
            this.state.indoor = false;
            this.want = this.outdoorWant || 'suburb';
        }
        this.switchT = 0; this.asked = true;      // at once
    }

    // Every frame. outdoor: the space the surroundings suggest; v: the player's vehicle.
    update(dt, outdoor, v) {
        const A = this.A;
        this.outdoorWant = outdoor;
        if (!this.indoor) this.want = outdoor;
        // (outdoors the place must say the same for a second and a half before the reverb
        // follows it: at the edge between two kinds of street it flipped back and forth)
        this.switchT -= dt;
        this.wantT = this.want !== this.name ? (this.wantT || 0) + dt : 0;
        if (this.want !== this.name && this.switchT <= 0 && (this.asked || this.wantT > (ROOFED[this.want] ? 0.4 : 1.5)) && A.ctx.createConvolver && this.cache.size >= 4) {
            this.switchT = 2.5; this.asked = false;
            this.use(this.want, false);
        }
        // a car's cabin: shut, or open to the world
        const roofed = v && (v.type === 'car' || v.type === 'plane' || v.type === 'heli') && !(v.spec && v.spec.open) && !v.convertible;
        let open = 1;
        if (roofed) {
            let broken = 0;
            if (v.paneState) for (const k in v.paneState) if (v.paneState[k] >= 2) broken++;
            open = Math.min(1, (v.windowsDown ? 0.7 : 0) + broken * 0.3);
        }
        this.inCar = roofed ? 1 : 0; this.open = open;
        this.state.inCar = !!roofed; this.state.open = open;
        const shut = this.inCar * (1 - open);
        let fc = 20000, through = 1;
        if (this.indoor) { fc = 650; through = 0.3; }
        else if (roofed) { fc = 900 + 9000 * open * open; through = 0.42 + 0.53 * open; }
        A.set(this.muffle.frequency, fc, 0.12);
        A.set(this.through.gain, through, 0.12);
        A.set(this.muffleA.frequency, fc, 0.12);
        A.set(this.throughA.gain, through, 0.12);
        // (outdoors under a roof the engine booms; the reverb's send already follows the space)
        A.set(this.roofBoom.gain, this.indoor ? 0 : BOOM[this.name] || 0, 0.4);
        const car = roofed && v.type === 'car' ? shut : 0;          // (an aircraft's cockpit has its own engine sound already)
        A.set(this.boom.gain, Math.round(3 * car * 10) / 10, 0.2);
        A.set(this.shade.gain, Math.round(-2 * car * 10) / 10, 0.2);
        const speed = v ? Math.abs(v.speed || 0) : 0;
        A.set(this.fan.g.gain, roofed ? Math.round((0.004 + 0.003 * shut) * 1000) / 1000 * (speed > 0.5 || v.rpm > 0 ? 1 : 0) : 0, 0.5);
    }
}
