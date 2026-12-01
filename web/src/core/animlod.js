// ROUND 16: ANIMATION LEVEL OF DETAIL BY DISTANCE (every edition).
//
// Things further from the camera update their animation less often. Their POSITION is still
// brought up to date every frame (cars between physics steps, people walking); only the
// animation (the body's pose, the walk cycle, a car's wheels, suspension, loose panels,
// steering wheel and driver) waits for its turn:
//
//   distance, share of the reach     animation updates
//   0 - 30 %                         every frame
//   30 - 50 %                        30 a second
//   50 - 80 %                        24 a second
//   80 - 100 %                       15 a second
//
// The reach is the current draw distance, or the distance that kind of thing is kept at when
// that is shorter (people are kept to 175 m, traffic to 400 m: see REACH below). Anything
// within NEAR metres of the camera, the player and the car the player is in always update.
//
// When an object's turn comes, its animation is advanced by all the time since its last
// update (the caller adds up the frames' dt: step() returns it), so speeds stay right. Each
// object's turns are offset from the others' (a golden-ratio spread when it is first seen),
// so the work is spread evenly over the frames, not bunched.
//
// Use (one object `st` per animated thing; any object, the fields lodDue / lodLag are kept on it):
//   const adt = animLod.step(st, x, z, dt, REACH.people);
//   if (adt < 0) { ...keep last frame's pose, only move it... } else { ...animate by adt... }
//
// Nothing is allocated per frame.

export const TIER_EDGES = [0.3, 0.5, 0.8];       // shares of the reach where the tiers change
export const TIER_RATES = [0, 30, 24, 15];       // updates a second in each tier (0: every frame)
export const NEAR = 12;                          // metres: closer than this always every frame
// how far each kind of thing is kept round the player (the reach is the draw distance when it is shorter)
export const REACH = { people: 175, cars: 400 };
const GOLD = 0.6180339887;

export class AnimLod {
    constructor() {
        this.on = true;
        this.now = 0;             // seconds of real time, the clock the turns are kept by
        this.half = 1 / 120;      // half of this frame's real time: a turn due within it is taken now
        this.cx = 0; this.cz = 0;
        this.draw = 1000;         // the current draw distance (m)
        this.seq = 0;
        this.frame = 0;
        // updates and skips this frame, by tier (for the tests and the perf report)
        this.upd = new Int32Array(4); this.skip = new Int32Array(4);
        this.tot = new Float64Array(8);     // the same, added up since the start: upd 0..3, skip 4..7
        this.keep = null;         // the car the player is in: always every frame
        this.REACH = REACH;       // (the tests shorten a reach to see every tier)
    }

    // Once a frame, before anything animates: the frame's real time, the camera, the draw distance.
    begin(realDt, cam, drawDistance, keep = null) {
        this.keep = keep;
        const d = realDt > 0 ? Math.min(0.25, realDt) : 0;
        this.now += d;
        this.half = d * 0.5;
        this.cx = cam.x; this.cz = cam.z;
        if (drawDistance > 0) this.draw = drawDistance;
        for (let i = 0; i < 4; i++) { this.tot[i] += this.upd[i]; this.tot[i + 4] += this.skip[i]; this.upd[i] = 0; this.skip[i] = 0; }
        this.frame++;
    }

    // The tier at this squared distance from the camera for a thing of this reach (0 .. 3).
    tierAt(d2, reach) {
        if (d2 < NEAR * NEAR) return 0;
        const r = reach < this.draw ? reach : this.draw, k = d2 / (r * r);
        const e = TIER_EDGES;
        return k < e[0] * e[0] ? 0 : k < e[1] * e[1] ? 1 : k < e[2] * e[2] ? 2 : 3;
    }

    // One object's turn: the time to animate it by now (all of it since its last update), or -1 to
    // leave its animation as it is this frame. always: the player, the player's car, a falling body.
    step(st, x, z, dt, reach, always = false) {
        const lag = (st.lodLag || 0) + dt;
        let tier = 0;
        if (this.on && !always && st !== this.keep) { const dx = x - this.cx, dz = z - this.cz; tier = this.tierAt(dx * dx + dz * dz, reach); }
        if (tier === 0) { st.lodLag = 0; st.lodDue = this.now; this.upd[0]++; return lag; }
        const I = 1 / TIER_RATES[tier];
        let due = st.lodDue;
        // first seen, or not animated for a long while: animated now (there is no pose to keep yet), the next turn offset
        // from the others' so that the turns are spread over the frames
        if (due === undefined || due < this.now - 2 * I) {
            st.lodDue = this.now + (0.05 + 0.95 * ((this.seq++ * GOLD) % 1)) * I; st.lodLag = 0;
            this.upd[tier]++;
            return lag;
        }
        // (a turn further off than the tier's interval: it came in from a slower tier; no longer wait for it)
        if (due > this.now + I) due = this.now + I;
        if (this.now + this.half >= due) {
            due += I;
            if (due < this.now) due = this.now;      // (frames slower than the tier's rate: every frame)
            st.lodDue = due; st.lodLag = 0;
            this.upd[tier]++;
            return lag;
        }
        st.lodDue = due; st.lodLag = lag;
        this.skip[tier]++;
        return -1;
    }
}

// The one schedule of the page (game.js calls begin() once a frame).
export const animLod = new AnimLod();
