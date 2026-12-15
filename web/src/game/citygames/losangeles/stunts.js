// Canyon Stunt Run: five clean jumps in the hills against the clock.
//
// A jump is measured here, directly: the car is off the ground (no wheel down, and its height above the ground
// under it more than when it stood) for 0.6 s or longer, carries at least 5 m, and lands on its wheels without
// being wrecked or badly bent. So a crest of a canyon road counts as well as one of the map's steel ramps
// (game.activities.ramps). The way shown is always to the nearest ramp not yet used in this run; a ramp used
// twice scores half. Points: 5 a metre carried, 50 a second in the air, 1 for every second left on the clock.
//
// The marker stands at the kerb before the highest ramp of the hill districts (kinds 'villas' and 'civic'), so
// the first jump is straight ahead; with no ramp there, in the highest of those districts that has a street.
import { clock, wheels } from './util.js';
import { usd } from '../../prices.js';

const NEED = 5, LIMIT = 420;
const MIN_AIR = 0.6, MIN_DIST = 5;
const MARKS = [1100, 800, 500];
const PAY = { GOLD: usd('reward', 1200), SILVER: usd('reward', 600), BRONZE: usd('reward', 250) };      // (round 31: 2026 dollars, prices.js)
const HILLS = { district: ['villas', 'civic'] };

export function stunts(CG, game) {
    const world = game.world;
    const ramps = () => (game.activities && game.activities.ramps) || [];

    const at = () => {
        const names = new Set(CG.where.districts(HILLS).map((d) => d.name));
        let best = null;
        for (const r of ramps()) if (names.has(world.districtName(r.x, r.z)) && (!best || r.y > best.y)) best = r;
        if (best) {
            // 45 m before the ramp, on its own road
            const k = CG.kerb(best.x - best.fx * 45, best.z - best.fz * 45, 'kerb', 80);
            if (k) return k;
        }
        const ds = CG.where.districts(HILLS).slice().sort((a, b) => world.plan.heightAt(b.seed[0], b.seed[1]) - world.plan.heightAt(a.seed[0], a.seed[1]));
        for (const d of ds) { const k = CG.kerb(d.seed[0], d.seed[1], 'kerb', 250); if (k) return k; }
        return null;
    };
    // the ramp a car at p has just left (within 14 m), or null
    const rampAt = (p) => {
        const list = ramps();
        for (let i = 0; i < list.length; i++) { const r = list[i], dx = p.x - r.x, dz = p.z - r.z; if (dx * dx + dz * dz < 196) return r; }
        return null;
    };
    // the nearest ramp not used yet in this run
    const nearest = (s, p) => {
        const list = ramps();
        let best = null, bd = Infinity;
        for (let i = 0; i < list.length; i++) {
            const r = list[i];
            if (s.used.has(r)) continue;
            const d = (p.x - r.x) ** 2 + (p.z - r.z) ** 2;
            if (d < bd) { bd = d; best = r; }
        }
        return best;
    };
    const words = (s) => `Jumps ${s.n}/${NEED} · ${s.pts} pts${s.last ? ` · ${s.last}` : ''}`;
    // A jump has been landed: air seconds in the air, dist metres carried, off ramp (or off the hill: null).
    // (update() calls this for a jump it has measured; the test's auto() for one it stands in for)
    const landed = (run, air, dist, ramp) => {
        const s = run.s;
        const again = !!ramp && s.used.has(ramp);
        if (ramp) s.used.add(ramp);
        const pts = Math.round((dist * 5 + air * 50) * (again ? 0.5 : 1));
        s.n++; s.pts += pts; s.scan = 0;
        if (dist > s.far) s.far = dist;
        s.last = `${Math.round(dist)} m, ${air.toFixed(1)} s${again ? ' (same ramp: half)' : ''}  +${pts}`;
        s.note = words(s);
        game.ui.big(`JUMP ${s.n}/${NEED}`, 1.5);
        if (game.audio) game.audio.beep(2);
    };

    return {
        id: 'la_stunts', name: 'Canyon Stunt Run', blurb: 'five clean jumps in the hills against the clock',
        kind: 'drive', at, color: 0xff5a3c, r: 4, unit: 'pts',
        start(run) {
            const v = wheels(game);
            if (!v) { game.ui.message('A car or a motorbike for the stunt run', 3); return false; }
            const p = v.group.position;
            const s = run.s = { n: 0, pts: 0, far: 0, air: false, t: 0, sx: 0, sz: 0, dmg: 0, ramp: null, used: new Set(), next: null, scan: 0, rest: 0, note: '', last: '', tmp: { x: 0, z: 0, yaw: 0 } };
            // (how high the car sits over the ground when it stands on it)
            s.rest = Math.min(1.2, Math.max(0.2, p.y - world.groundAt(p.x, p.z, p.y + 0.5)));
            s.note = words(s);
            game.ui.message(`${NEED} clean jumps in ${clock(LIMIT)}: off the ramps or off the crests of the hill roads. Land on your wheels.`, 6);
            return true;
        },
        update(run, dt, CG) {
            const s = run.s, v = wheels(game);
            if (!v) return 'fail:You left the car';
            if (s.n >= NEED) {
                const left = Math.max(0, LIMIT - run.t), score = s.pts + Math.round(left);
                const medal = CG.medal(score, MARKS, false), pay = usd('reward', 250 + Math.round(score / 10) * 10) + (PAY[medal] || 0);
                run.result = { score, unit: 'pts', low: false, pay, medal, text: `${score} points (${NEED} jumps, the longest ${Math.round(s.far)} m, ${clock(left)} left)` };
                return 'done';
            }
            run.timer = LIMIT - run.t; run.note = s.note;
            if (run.timer <= 0) return 'fail:Out of time';
            if (v.wreck) return 'fail:The car is wrecked';
            const p = v.group.position;
            // the way to the nearest ramp not used yet (looked for once a second)
            s.scan -= dt;
            if (s.scan <= 0) { s.scan = 1; s.next = nearest(s, p); }
            if (s.next) CG.route(s.next, 'Stunt ramp');
            // the jump itself
            const up = v.groundedCount === 0 && !(v.inWater > 0) && p.y - world.groundAt(p.x, p.z, p.y + 0.5) > s.rest + 0.3;
            if (!s.air) {
                if (up) { s.air = true; s.t = 0; s.sx = p.x; s.sz = p.z; s.dmg = v.damage || 0; s.ramp = rampAt(p); }
                return undefined;
            }
            if (up || v.groundedCount < 2) { s.t += dt; return undefined; }
            s.air = false;
            const dist = Math.hypot(p.x - s.sx, p.z - s.sz);
            // (too short to count; or too far for the time: the car was put somewhere else)
            if (s.t < MIN_AIR || dist < MIN_DIST || dist > s.t * 90) return undefined;
            if ((v.damage || 0) - s.dmg > 0.3) { s.last = 'bent on landing: no jump'; s.note = words(s); return undefined; }
            landed(run, s.t, dist, s.ramp);
            return undefined;
        },
        end() { /* nothing of its own in the world */ },
        // for the tests: drive up to the next ramp, and count the jump off it through the same landed()
        auto(run, CG) {
            const s = run.s, v = game.vehicle;
            if (!s || s.n >= NEED || !v) return;
            const r = s.next || nearest(s, v.group.position);
            if (r) { s.tmp.x = r.x - r.fx * 30; s.tmp.z = r.z - r.fz * 30; s.tmp.yaw = r.yaw; CG.tp(s.tmp); v.vel.set(0, 0, 0); }
            s.air = false;
            landed(run, 1.2, 26, r);
            s.next = null;
        },
    };
}
