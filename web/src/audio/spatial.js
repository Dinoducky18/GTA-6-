// Sounds with a place in the world. Every sound that happens somewhere (another car's
// engine and tyres, a horn, a siren, a gunshot, glass, an explosion, a footstep, a bird,
// a scream) goes through one of a fixed pool of voices:
//
//   input -> gate -> air (lowpass) -> level -> panner -> the "outside" bus
//
// - Panning: a PannerNode; 'HRTF' for the few that matter most (by quality tier),
//   'equalpower' for the rest. The panner only places the sound; its own distance
//   model is switched off (rolloff 0) and the level is worked out here, so that every
//   tier attenuates alike and the voice budget can rank voices by what will be heard.
// - Distance: an inverse law from a reference distance (each kind of sound has its own),
//   fading to nothing at its maximum.
// - Air: high frequencies fall off with distance (the lowpass closes as it goes).
// - Doppler: a continuous emitter can bend its sources (a ConstantSource summed into
//   their detune) by the speed at which it and the listener close or part.
// - Buildings: a ray from the listener to the sound against the static colliders. A
//   building in the way lowers the level and closes the lowpass a lot ("occluded"); if
//   the sound can still get over the top it is only "obstructed" (half as much).
// - Budget: the pool never grows. A new one-shot takes a free voice or the voice of
//   the least audible sound, or is dropped when everything playing matters more;
//   continuous emitters are ranked every frame and the best get voices. A handful of
//   one-shots a frame at most start a new voice (more at the same place share one).
//   Nothing here creates nodes per event: the sounds' own short-lived sources are
//   disconnected when they end (GameAudio.track).
//
// Coordinates are the game's world metres. The listener is the camera; positions are
// turned into the camera's frame here and handed to the panner relative to it, so the
// AudioListener itself never moves (the same in every browser).

import { MINI } from '../core/edition.js';

const SOUND_SPEED = 343;
export const TIERS = {
    // (round 18: fewer HRTF panners, which cost the audio thread most of all, and a ceiling on the
    // short-lived sources playing at once (sources): past it only loud sounds start, past 1.5 times
    // it only blasts. The ceiling falls further while the audio thread is falling behind: GameAudio.strain)
    low: { voices: 12, hrtf: 0, sources: 64 },
    medium: { voices: 20, hrtf: 2, sources: 90 },
    high: { voices: 28, hrtf: 4, sources: 120 },
    ultra: { voices: 32, hrtf: 6, sources: 150 },
    // (round 30) 'verylow' had no entry and fell back to High; the Mini edition (which forces 'verylow', or
    // 'medium' with its Modern look) now always has its own small budget, whatever its quality says: ten
    // voices, none with HRTF, and fewer short sounds at once. Only its ten voices are ever built.
    verylow: { voices: 12, hrtf: 0, sources: 56 },
    mini: { voices: 10, hrtf: 0, sources: 40 },
};
// (round 30) the tier the quality setting gives (the Mini edition: always its own)
export const tierFor = (q) => (MINI ? 'mini' : TIERS[q] ? q : 'high');
const NEW_PER_FRAME = 6;          // one-shots that may claim a new voice in one frame (8 if loud)
const STARTS_PER_FRAME = 10;      // one-shots started in one frame at all, shared voices included (14 if loud)
const OCC_EVERY = 0.2;            // seconds between building tests for one voice

// what a sound of each kind carries: reference distance, rolloff, the distance at which it
// is gone, and how much it matters when voices are short
export const KINDS = {
    gun: { ref: 12, roll: 1, max: 600, pri: 3 },
    blast: { ref: 30, roll: 1, max: 1200, pri: 4 },
    impact: { ref: 6, roll: 1, max: 220, pri: 2 },
    glass: { ref: 4, roll: 1.1, max: 120, pri: 2 },
    siren: { ref: 14, roll: 1, max: 420, pri: 3 },
    horn: { ref: 8, roll: 1, max: 260, pri: 2 },
    car: { ref: 5, roll: 1, max: 130, pri: 1.5 },
    radio: { ref: 2, roll: 1.2, max: 40, pri: 0.5 },
    voice: { ref: 3, roll: 1, max: 90, pri: 1.5 },
    step: { ref: 1.5, roll: 1.2, max: 35, pri: 0.6 },
    animal: { ref: 3, roll: 1, max: 90, pri: 0.7 },
    nature: { ref: 20, roll: 0.8, max: 300, pri: 1 },
    heli: { ref: 30, roll: 1, max: 600, pri: 2.5 },
    fire: { ref: 8, roll: 1, max: 200, pri: 1.5 },
    small: { ref: 2.5, roll: 1, max: 60, pri: 1 },
};

export function distGain(d, k) {
    const g = d <= k.ref ? 1 : k.ref / (k.ref + k.roll * (d - k.ref));
    const fade = d < k.max * 0.75 ? 1 : Math.max(0, (k.max - d) / (k.max * 0.25));
    return g * fade;
}
// the cutoff of the air between: about 11 kHz at 100 m, 4 kHz at 400 m
export function airCutoff(d) { return Math.min(20000, 20000 * 70 / (70 + Math.max(0, d - 10))); }

class Voice {
    constructor(S, i) {
        const ctx = S.A.ctx;
        this.i = i;
        this.input = ctx.createGain();
        this.input.nhVoice = this;
        this.gate = ctx.createGain(); this.gate.gain.value = 0;
        this.air = ctx.createBiquadFilter(); this.air.type = 'lowpass'; this.air.frequency.value = 20000; this.air.Q.value = 0.5;
        this.level = ctx.createGain(); this.level.gain.value = 0;
        this.pan = makePanner(ctx);
        this.input.connect(this.gate).connect(this.air).connect(this.level).connect(this.pan).connect(S.out);
        this.owner = null;        // an Emitter, or 'shot'
        this.tails = [];          // the short-lived nodes of one-shots playing through it
        this.until = 0;           // a one-shot's end
        this.releaseAt = 0;       // an emitter's voice, fading before it is free
        this.score = 0;
        this.hrtf = false;
        this.x = 0; this.y = 0; this.z = 0; this.k = KINDS.impact;
        this.occ = 0; this.occT = 0; this.started = 0;
        this.delay = 0;           // a one-shot's travel time: distance / 343 m/s
    }
}

function makePanner(ctx) {
    if (ctx.createPanner) {
        const p = ctx.createPanner();
        p.panningModel = 'equalpower'; p.distanceModel = 'linear';
        p.refDistance = 1; p.maxDistance = 10000; p.rolloffFactor = 0;
        p.nhPanner = true;
        return p;
    }
    return ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
}

// A sound that lasts and moves: an engine going by, a siren, the surf, a fire. Its owner
// connects its sources to `input` once and moves it every frame with set().
export class Emitter {
    constructor(S, kind, opts = {}) {
        const ctx = S.A.ctx;
        this.S = S;
        this.k = typeof kind === 'string' ? KINDS[kind] : kind;
        if (opts.ref) this.k = { ...this.k, ref: opts.ref };
        if (opts.max) this.k = { ...this.k, max: opts.max };
        this.input = ctx.createGain();
        this.x = 0; this.y = 0; this.z = 0; this.vx = 0; this.vy = 0; this.vz = 0;
        this.gain = 0;            // the owner's level for it
        this.on = false;
        this.voice = null;
        this.score = 0; this.occ = 0; this.occT = Math.random() * OCC_EVERY; this.cents = 0;
        this.dop = null;
        if (opts.doppler && ctx.createConstantSource) {
            this.dop = ctx.createConstantSource(); this.dop.offset.value = 0; this.dop.start();
        }
        S.emitters.push(this);
    }
    // where it is (and how fast it moves, for the Doppler shift), and how loud
    set(x, y, z, gain = 1, vx = 0, vy = 0, vz = 0) {
        this.x = x; this.y = y; this.z = z; this.gain = gain; this.vx = vx; this.vy = vy; this.vz = vz;
        this.on = gain > 0;
    }
    off() { this.on = false; this.gain = 0; }
    // let the Doppler shift move a pitch (an oscillator's or a buffer source's detune)
    bend(param) { if (this.dop && param) this.dop.connect(param); }
    dispose() {
        this.off();
        if (this.voice) this.S.release(this.voice, true);
        const i = this.S.emitters.indexOf(this);
        if (i >= 0) this.S.emitters.splice(i, 1);
        if (this.dop) { try { this.dop.stop(); } catch (e) { /* stopped */ } this.dop.disconnect(); }
        this.input.disconnect();
    }
}

export class Spatial {
    constructor(A, tier = 'high') {
        this.A = A;
        const ctx = A.ctx;
        this.out = ctx.createGain();
        this.out.connect(A.outside);
        this.tier = tierFor(tier);
        this.voices = [];
        for (let i = 0; i < (MINI ? TIERS.mini.voices : TIERS.ultra.voices); i++) this.voices.push(new Voice(this, i));
        this.emitters = [];
        this.L = { x: 0, y: 2, z: 0 };
        this.R = { x: 1, y: 0, z: 0 }; this.U = { x: 0, y: 1, z: 0 }; this.F = { x: 0, y: 0, z: -1 };
        this.LV = { x: 0, y: 0, z: 0 };
        this.world = null;
        this.newThisFrame = 0; this.startsThisFrame = 0;
        this.hrtfT = 0;
        this.stats = { shots: 0, dropped: 0, stolen: 0, shared: 0, maxBusy: 0, busy: 0, hrtf: 0, emitters: 0 };
        this.dying = [];          // node, destination, when: faded out, to be disconnected
    }

    get size() { return TIERS[this.tier].voices; }
    // (round 18) short-lived sources allowed at once: the tier's, less while the audio thread is strained
    sourceCap() { const s = this.A.strain || 0; return Math.round(TIERS[this.tier].sources * (s >= 2 ? 0.5 : s >= 1 ? 0.75 : 1)); }
    setTier(t) {
        if (MINI || !TIERS[t] || t === this.tier) return;
        this.tier = t;
        // voices beyond the new size are let go
        for (let i = this.size; i < this.voices.length; i++) if (this.voices[i].owner) this.release(this.voices[i], true);
    }
    emitter(kind, opts) { return new Emitter(this, kind, opts); }

    // ---------------------------------------------------------------- the listener
    // cam: a camera with position and matrixWorld (three.js), world: for the building
    // tests, lv: the listener's velocity (for the Doppler shift).
    listen(cam, world, lv) {
        const m = cam.matrixWorld.elements, p = cam.position;
        this.L.x = p.x; this.L.y = p.y; this.L.z = p.z;
        this.R.x = m[0]; this.R.y = m[1]; this.R.z = m[2];
        this.U.x = m[4]; this.U.y = m[5]; this.U.z = m[6];
        this.F.x = -m[8]; this.F.y = -m[9]; this.F.z = -m[10];
        this.world = world;
        if (lv) { this.LV.x = lv.x || 0; this.LV.y = lv.y || 0; this.LV.z = lv.z || 0; }
    }

    // Is a building between the listener and (x, y, z)? 0 clear, 0.5 over the top, 1 shut in.
    occlusion(x, y, z) {
        const cols = this.world && this.world.colliders, L = this.L;
        if (!cols || !cols.raycast) return 0;
        const d = Math.hypot(x - L.x, z - L.z);
        if (d < 3) return 0;
        // (a little short of both ends: the listener and the sound may stand against a wall)
        const ax = L.x + (x - L.x) * 1.5 / d, az = L.z + (z - L.z) * 1.5 / d;
        const bx = x - (x - L.x) * 1.5 / d, bz = z - (z - L.z) * 1.5 / d;
        if (cols.raycast(ax, L.y, az, bx, y + 0.5, bz, 4) > 0.999) return 0;
        // can it go over the top?
        return cols.raycast(ax, L.y + 9, az, bx, y + 9, bz, 4) > 0.999 ? 0.5 : 1;
    }

    // where a point is relative to the listener: [right, up, back], and the distance
    rel(x, y, z, out) {
        const L = this.L, dx = x - L.x, dy = y - L.y, dz = z - L.z;
        out[0] = dx * this.R.x + dy * this.R.y + dz * this.R.z;
        out[1] = dx * this.U.x + dy * this.U.y + dz * this.U.z;
        out[2] = -(dx * this.F.x + dy * this.F.y + dz * this.F.z);
        return Math.hypot(dx, dy, dz);
    }

    place(v, x, y, z, d, gain, now, jump) {
        const A = this.A, r = _rel;
        this.rel(x, y, z, r);
        const p = v.pan;
        if (p.nhPanner) {
            if (p.positionX) {
                if (jump) { p.positionX.cancelScheduledValues(now); p.positionY.cancelScheduledValues(now); p.positionZ.cancelScheduledValues(now); p.positionX.setValueAtTime(r[0], now); p.positionY.setValueAtTime(r[1], now); p.positionZ.setValueAtTime(r[2], now); }
                else { const tc = Math.max(0.03, A.tcMin || 0); p.positionX.setTargetAtTime(r[0], now, tc); p.positionY.setTargetAtTime(r[1], now, tc); p.positionZ.setTargetAtTime(r[2], now, tc); }
            } else p.setPosition(r[0], r[1], r[2]);
        } else if (p.pan) p.pan.setTargetAtTime(Math.max(-1, Math.min(1, r[0] / Math.max(1, d))), now, Math.max(0.03, A.tcMin || 0));
        const occ = v.occ;
        const lvl = gain * (1 - 0.72 * occ);
        v.g = lvl;            // (how loud it arrives: a faint sound is made with less detail)
        const fc = Math.max(250, airCutoff(d) * (1 - 0.93 * occ));
        if (jump) {
            v.level.gain.cancelScheduledValues(now); v.level.gain.setValueAtTime(lvl, now);
            v.air.frequency.cancelScheduledValues(now); v.air.frequency.setValueAtTime(fc, now);
            v.level.gain.nhValue = lvl; v.air.frequency.nhValue = fc;
        } else {
            A.set(v.level.gain, Math.round(lvl * 2000) / 2000, 0.05);
            A.set(v.air.frequency, Math.round(fc / 10) * 10, 0.08);
        }
    }

    // ---------------------------------------------------------------- one-shots
    // A voice for a sound that happens once at (x, y, z). Returns the node to connect the
    // sound to, or null when it would not be heard (too far, or everything playing matters
    // more). level: how loud the sound is at its source, for the ranking.
    shot(x, y, z, kind = 'impact', level = 1) {
        const A = this.A, k = typeof kind === 'string' ? (KINDS[kind] || KINDS.impact) : kind;
        const now = A.now();
        const d = Math.hypot(x - this.L.x, y - this.L.y, z - this.L.z);
        const g = distGain(d, k);
        const score = level * g * k.pri;
        this.stats.shots++;
        if (g <= 0.0015) { this.stats.dropped++; return null; }
        // (a burst of many sounds in one frame: the loud ones first, the rest are not missed)
        const loud = score >= 0.3;
        // (round 18) the ceiling on short-lived sources playing at once
        const cap = this.sourceCap(), playing = A.placedPlaying ?? A.playing;
        if (playing >= cap && (!loud || (playing >= cap * 1.5 && k !== KINDS.blast))) { this.stats.dropped++; this.stats.capped = (this.stats.capped || 0) + 1; return null; }
        if (this.startsThisFrame >= (loud ? STARTS_PER_FRAME + 4 : STARTS_PER_FRAME)) { this.stats.dropped++; return null; }
        // the same place, still sounding: share its voice (a helicopter's beat, a fire, a burst of shots)
        const n = this.size;
        for (let i = 0; i < n; i++) {
            const v = this.voices[i];
            if (v.owner === 'shot' && v.until > now && Math.abs(v.x - x) < 2.5 && Math.abs(v.z - z) < 2.5 && Math.abs(v.y - y) < 3) {
                v.score = Math.max(v.score * 0.9, score);
                this.stats.shared++; this.startsThisFrame++;
                return v.input;
            }
        }
        if (this.newThisFrame >= (loud ? NEW_PER_FRAME + 2 : NEW_PER_FRAME)) { this.stats.dropped++; return null; }
        let v = null, worst = null;
        for (let i = 0; i < n; i++) {
            const c = this.voices[i];
            if (!c.owner && c.releaseAt <= now) { v = c; break; }
            if (c.owner && (!worst || c.score < worst.score)) worst = c;
        }
        if (!v) {
            if (!worst || worst.score >= score) { this.stats.dropped++; return null; }
            this.release(worst, false);
            this.stats.stolen++;
            v = worst;
        }
        this.newThisFrame++; this.startsThisFrame++;
        // (sound takes time: three seconds a kilometre, up to 3 s for the farthest that is heard)
        v.delay = Math.min(3, d / SOUND_SPEED);
        v.owner = 'shot'; v.k = k; v.score = score; v.until = now + 0.3 + v.delay; v.started = now;
        v.x = x; v.y = y; v.z = z;
        v.occ = this.occlusion(x, y, z); v.occT = OCC_EVERY;
        this.place(v, x, y, z, d, g, now, true);
        v.gate.gain.cancelScheduledValues(now); v.gate.gain.setValueAtTime(1, now);
        return v.input;
    }

    // A short-lived node of a one-shot that ends at `end` (GameAudio.track calls this).
    hold(v, tail, end) {
        v.tails.push(tail);
        if (end > v.until) v.until = end;
    }
    drop(v, tail) {
        const i = v.tails.indexOf(tail);
        if (i >= 0) { v.tails[i] = v.tails[v.tails.length - 1]; v.tails.pop(); }
    }

    // Take a node out of the graph. Not while rendering to a file: there the whole timeline
    // is scheduled before a sample is made, and a connection changed now would act from the
    // start; the gates' automation does the job instead.
    cut(node, dest) {
        if (this.A.offline) return;
        try { if (dest) node.disconnect(dest); else node.disconnect(); } catch (e) { /* not connected */ }
    }

    // A node faded out over a few milliseconds and taken out of the graph a moment later
    // (cutting a sound off in the middle of a sample is a click).
    fadeCut(node, dest, now) {
        if (this.A.offline) return;
        const g = node.gain;
        if (g) { g.cancelScheduledValues(now); g.setTargetAtTime(0, now, 0.004); }
        this.dying.push(node, dest || null, now + 0.04);
    }
    // Let a voice go. Hard: at once (it is taken by something that matters more); the
    // sounds that were playing through it fade out in a few milliseconds instead of being
    // cut off.
    release(v, soft) {
        const now = this.A.now();
        if (soft) for (const t of v.tails) this.cut(t);
        else for (const t of v.tails) this.fadeCut(t, null, now);
        v.tails.length = 0;
        if (v.owner && v.owner !== 'shot') {
            const em = v.owner;
            em.voice = null;
            if (soft) {
                v.gate.gain.setTargetAtTime(0, now, 0.02);
                v.releaseAt = now + 0.12;
                v.pendingInput = em.input;
            } else { this.fadeCut(em.input, v.input, now); em.faded = true; }
        } else if (soft) {
            v.gate.gain.setTargetAtTime(0, now, 0.01);
            v.releaseAt = now + 0.06;
        }
        v.owner = null; v.score = 0; v.until = 0;
    }

    // ---------------------------------------------------------------- every frame
    update(dt) {
        const A = this.A, now = A.now(), n = this.size, L = this.L;
        this.newThisFrame = 0; this.startsThisFrame = 0;
        // nodes faded out by a hard release: out of the graph now
        const dy = this.dying;
        if (dy.length) {
            let k = 0;
            for (let i = 0; i < dy.length; i += 3) {
                if (dy[i + 2] <= now) {
                    const node = dy[i], dest = dy[i + 1];
                    this.cut(node, dest);
                    // (an emitter's input is its own: back to full for its next voice, unless it has one already)
                    if (dest && node.gain) { const em = this.emitters.find((e) => e.input === node); if (em && !em.voice) { em.faded = false; node.gain.cancelScheduledValues(now); node.gain.setValueAtTime(1, now); } }
                } else { dy[k++] = dy[i]; dy[k++] = dy[i + 1]; dy[k++] = dy[i + 2]; }
            }
            dy.length = k;
        }
        // one-shots that have ended, emitters' voices that have faded
        for (let i = 0; i < n; i++) {
            const v = this.voices[i];
            if (v.owner === 'shot' && v.until < now) this.release(v, true);
            if (!v.owner && v.pendingInput && v.releaseAt <= now) { this.cut(v.pendingInput, v.input); v.pendingInput = null; }
        }
        // rank the emitters
        const list = _list; list.length = 0;
        for (const em of this.emitters) {
            if (!em.on) { if (em.voice) this.release(em.voice, true); continue; }
            const d = Math.hypot(em.x - L.x, em.y - L.y, em.z - L.z);
            em.d = d;
            const g = distGain(d, em.k) * em.gain;
            em.g = g;
            em.score = g * em.k.pri * (1 - 0.5 * em.occ);
            if (g <= 0.001) { if (em.voice) this.release(em.voice, true); continue; }
            list.push(em);
        }
        list.sort((a, b) => b.score - a.score);
        this.stats.emitters = list.length;
        for (const em of list) {
            if (em.voice) { em.voice.score = em.score; continue; }
            let v = null, worst = null;
            for (let i = 0; i < n; i++) {
                const c = this.voices[i];
                if (!c.owner && c.releaseAt <= now) { v = c; break; }
                if (c.owner && (!worst || c.score < worst.score)) worst = c;
            }
            if (!v) {
                // take a voice only from something clearly quieter (no flapping between two)
                if (!worst || worst.score * 1.5 >= em.score) continue;
                this.release(worst, worst.owner !== 'shot');
                if (worst.releaseAt > now) continue;     // fading: next frame
                v = worst;
            }
            if (v.pendingInput) { this.cut(v.pendingInput, v.input); v.pendingInput = null; }
            v.owner = em; em.voice = v; v.score = em.score; v.k = em.k; v.delay = 0;
            em.input.connect(v.input);
            if (em.faded) { em.faded = false; em.input.gain.cancelScheduledValues(now); em.input.gain.setTargetAtTime(1, now, 0.02); }
            v.occ = em.occ = this.occlusion(em.x, em.y, em.z); v.occT = OCC_EVERY * Math.random();
            this.place(v, em.x, em.y, em.z, em.d, distGain(em.d, em.k) * em.gain, now, true);
            v.gate.gain.cancelScheduledValues(now); v.gate.gain.setValueAtTime(0, now); v.gate.gain.setTargetAtTime(1, now, 0.03);
        }
        // move the voices
        let busy = 0;
        for (let i = 0; i < n; i++) {
            const v = this.voices[i];
            if (!v.owner) continue;
            busy++;
            v.occT -= dt;
            const em = v.owner === 'shot' ? null : v.owner;
            const x = em ? em.x : v.x, y = em ? em.y : v.y, z = em ? em.z : v.z;
            if (v.occT <= 0) {
                v.occT = OCC_EVERY;
                const o = this.occlusion(x, y, z);
                v.occ += (o - v.occ) * 0.6;
                if (em) em.occ = v.occ;
            }
            if (em) {
                this.place(v, x, y, z, em.d, distGain(em.d, em.k) * em.gain, now, false);
                if (em.dop) {
                    const dx = x - L.x, dy = y - L.y, dz = z - L.z, d = Math.max(1, em.d);
                    // closing speed along the line between them (positive: parting)
                    const vr = ((em.vx - this.LV.x) * dx + (em.vy - this.LV.y) * dy + (em.vz - this.LV.z) * dz) / d;
                    const ratio = SOUND_SPEED / (SOUND_SPEED + Math.max(-80, Math.min(80, vr)));
                    const cents = Math.round(1200 * Math.log2(ratio));
                    if (cents !== em.cents) { em.cents = cents; em.dop.offset.setTargetAtTime(cents, now, Math.max(0.05, A.tcMin || 0)); }
                }
            } else if (v.occT === OCC_EVERY) {
                // a one-shot keeps its place, but the listener moves
                const d = Math.hypot(x - L.x, y - L.y, z - L.z);
                this.place(v, x, y, z, d, distGain(d, v.k), now, false);
            }
        }
        this.stats.busy = busy;
        if (busy > this.stats.maxBusy) this.stats.maxBusy = busy;
        // the best few get the head-related panning
        this.hrtfT -= dt;
        if (this.hrtfT <= 0) {
            this.hrtfT = 0.25;
            const want = (this.A.strain || 0) >= 1 ? 0 : TIERS[this.tier].hrtf;      // (round 18: none while the audio thread is strained)
            const ranked = _ranked; ranked.length = 0;
            for (let i = 0; i < n; i++) if (this.voices[i].owner && this.voices[i].pan.nhPanner) ranked.push(this.voices[i]);
            ranked.sort((a, b) => b.score - a.score);
            let on = 0;
            for (let j = 0; j < ranked.length; j++) {
                const v = ranked[j];
                // (keep it if it is nearly in: a model that flips back and forth is heard)
                const should = j < want || (v.hrtf && j < want + 2);
                if (should !== v.hrtf) { v.hrtf = should; v.pan.panningModel = should ? 'HRTF' : 'equalpower'; }
                if (v.hrtf) on++;
            }
            this.stats.hrtf = on;
        }
    }

    // How many voices are busy, and of what.
    census() {
        let shots = 0, emitters = 0, hrtf = 0;
        for (let i = 0; i < this.size; i++) { const v = this.voices[i]; if (v.owner === 'shot') shots++; else if (v.owner) emitters++; if (v.owner && v.hrtf) hrtf++; }
        return { size: this.size, shots, emitters, hrtf, registered: this.emitters.length };
    }
}
const _rel = [0, 0, 0];
const _list = [];
const _ranked = [];
