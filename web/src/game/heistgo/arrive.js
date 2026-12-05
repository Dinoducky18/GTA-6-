// The crew's arrival at a heist started the new way (game/heistgo/index.js): the step `crewin`, the first step of every
// heist started by going to its place.
//
// The player is at the target. A few seconds later the crew turns up by itself, from roads nearby (found by rule round
// the target, never fixed places), in the vehicles the job needs:
//   - "The Four" (crew4/): the job's getaway car, with the AI crew aboard and the AI driver at the wheel, drives in to
//     the kerb by the door (crew4/driver.js); the crew gets out at the next step (stack) as it always did
//   - the other heists (the story's and Cyrus Bellwether's): the partner at the wheel drives in in the getaway car and
//     waits by it (missions.js placeChar, as for a switch); the hired hands come in a van and walk up to the door
// Each says a short line as they arrive. A car that has not made it in 10 seconds (a road closed, traffic) is put at the
// kerb: the job never waits long. Meanwhile E opens the one-screen "change crew" (picker.js), never needed.
// The step is a checkpoint; a retry from it brings the crew in again.

import { hash } from '../missions/where.js';
import { specialist } from '../missions/cast.js';
import { HAND_LINES } from '../heists/crew.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const EMPTY = {};

// What the people of the four say as they arrive (light: they like each other, mostly).
export const ARRIVE_LINES = [
    'Parked. Badly, but parked.',
    'Nobody followed us. I checked twice.',
    'Traffic was a nightmare. Did I miss anything?',
    'Ready when you are. Masks in the glovebox.',
    'Is this the place? It is smaller than on the map.',
    'I brought snacks. For after.',
    'Engine stays running. Do not take all day.',
    'Right on time. Let us make this boring.',
];
const HAND_ARRIVE = { driver: 'Car is out front, nose to the road.', hacker: 'Laptop is warm. Show me the door.', gunman: 'I will keep the street quiet.' };

// A road round the target, `d` metres off, at least `min` from `away`: where an arrival starts from.
export function roadFrom(M, t, d, key, min = 50, away = null) {
    const a0 = hash(key) * Math.PI * 2;
    for (let k = 0; k < 10; k++) {
        const a = a0 + k * 2.4, r = d * (1 + (k % 3) * 0.25);
        const p = M.where.kerb(t.x + Math.sin(a) * r, t.z + Math.cos(a) * r, 'lane', 90);
        if (!p) continue;
        if (dist(p, t) < min) continue;
        if (away && dist(p, away) < min) continue;
        return p;
    }
    return null;
}

// A person who walks from where they are to a point and then stands, facing the way given (the missions' Extras, with
// a walk). Cheap: one figure each, the people's own animation (its distance level of detail applies).
export function walker(M, look, x, z, yaw, o = {}) {
    const g = M.game;
    if (!g.people) return null;
    const a = g.people.actor(look || g.people.lookAt(x, z));
    const e = { a, x, z, yaw, act: o.act || 'listen', gone: false, talking: 0, tag: o.tag || 'crew', goal: null, speed: o.speed || 1.5, arrived: true };
    a.update = (dt) => {
        const fig = a.fig;
        if (e.gone) { fig.visible = false; return; }
        fig.visible = true; fig.parent = null;
        const P = g.playerPos(), d2 = (P.x - e.x) ** 2 + (P.z - e.z) ** 2;
        fig.detail = d2 < 45 * 45 ? 1 : 0;
        if (e.talking > 0) e.talking -= dt;
        let v = 0;
        if (e.goal) {
            const dx = e.goal.x - e.x, dz = e.goal.z - e.z, l = Math.hypot(dx, dz);
            if (l < 0.35) { e.goal = null; e.arrived = true; if (e.goalYaw !== undefined) e.yaw = e.goalYaw; }
            else { v = Math.min(e.speed, l * 2); e.x += dx / l * v * dt; e.z += dz / l * v * dt; e.yaw = Math.atan2(dx, dz); }
        }
        fig.pos.set(e.x, g.world.groundAt(e.x, e.z, 500), e.z);
        fig.yaw = !e.goal && (e.talking > 0 || d2 < 25) ? Math.atan2(P.x - e.x, P.z - e.z) : e.yaw;
        if (v > 0) a.anim.move(v, dt);
        else a.anim.play('stand', EMPTY, 0.3);
        a.anim.playUpperBody(v > 0 ? null : e.talking > 0 ? 'talk' : e.act);
    };
    e.walkTo = (x2, z2, yaw2) => { e.goal = { x: x2, z: z2 }; e.goalYaw = yaw2; e.arrived = false; };
    M.extras.list.push(e);
    return e;
}

export const GO_STEPS = {
    crewin: {
        start(M, m, o) {
            const g = M.game, P = g.playerPos();
            const t = m.points.target || { x: P.x, z: P.z };
            o.t0 = t;
            o.p = { x: t.x, z: t.z };
            o.drop = M.where.kerb(t.x, t.z, 'kerb', 120) || { x: t.x + 6, z: t.z + 6, yaw: 0 };
            o.arrivals = [];          // { who, kind, car, at, done, line, name }
            o.lines = [];             // [who, text, name] waiting to be said
            o.sayT = 0;
            const four = m.def.track === 'four' && M.four;
            if (four) this.four(M, m, o); else this.pair(M, m, o);
            g.nav.clear('objective');
            M.route(o.p, m.def.name, 14);
            o.pickerShown = false;
            g.ui.toast('The crew is on the way: they will be here in a few seconds', { kind: 'mission', key: 'crew', secs: 3 });
        },
        // The Four: the job's car with the three others aboard, the AI driver at the wheel.
        four(M, m, o) {
            const g = M.game, F = M.four, S = F.squad;
            const from = roadFrom(M, o.t0, 90, `${m.def.id}:in`, 50, o.drop) || roadFrom(M, o.t0, 70, `${m.def.id}:in2`, 30) || o.drop;
            if (F.getaway.car && g.vehicles.includes(F.getaway.car)) { M.cars.remove(F.getaway.car); F.getaway.release(); }
            const a = { kind: 'car', who: 'crew', car: null, done: false, from };
            o.arrivals.push(a);
            F.carAt(m, from, (car) => {
                a.car = car;
                for (const mt of S.mates) { if (mt.out) continue; mt.down = false; mt.car = car; mt.seat = S.holder('driver') === mt ? 0 : F.seatFor(car); mt.goal = null; mt.task = null; }
                F.getaway.mode = 'move'; F.getaway.aiDrives = true; F.getaway.calm = true;
                F.getaway.plan(o.drop.x, o.drop.z, 'target');
            });
        },
        // The story's and the fixer's heists: the partner in the getaway car, the hired hands in a van.
        pair(M, m, o) {
            const g = M.game, def = m.def, p = m.heist ? m.heist.plan : M.plan(def.id);
            const partner = m.roles && m.roles.wheel !== undefined && m.roles.wheel !== g.who ? m.roles.wheel : -1;
            const k1 = roadFrom(M, o.t0, 85, `${def.id}:car`, 50, o.drop);
            if (partner >= 0 && k1) {
                const a = { kind: 'car', who: partner, car: null, done: false, at: o.drop };
                o.arrivals.push(a);
                M.cars.spawn({ kind: (p && p.getaway) || 'saloon', paint: 0x23262b, mode: 'route', to: { x: o.drop.x, z: o.drop.z }, speed: 15 }, k1.x, k1.z, k1.yaw || 0, (car) => { a.car = car; car.mission = 'arrival'; });
            } else if (partner >= 0) o.arrivals.push({ kind: 'car', who: partner, car: null, done: false, at: o.drop, nocar: true });
            const hands = (def.crew || []).map((r) => ({ role: r, s: specialist(p && p.crew ? p.crew[r] : null) })).filter((h) => h.s);
            if (hands.length) {
                const d2 = M.where.kerb(o.drop.x + 12, o.drop.z + 12, 'kerb', 80) || o.drop;
                const k2 = roadFrom(M, o.t0, 95, `${def.id}:van`, 50, k1 || o.drop) || k1;
                const a = { kind: 'van', who: 'hands', hands, car: null, done: false, at: d2 };
                o.arrivals.push(a);
                if (k2) M.cars.spawn({ kind: 'van', paint: 0x3a3f46, mode: 'route', to: { x: d2.x, z: d2.z }, speed: 14 }, k2.x, k2.z, k2.yaw || 0, (car) => { a.car = car; car.mission = 'arrival'; });
                else a.nocar = true;
            }
        },
        // someone is here: out of the car, a line
        arrive(M, m, o, a) {
            const g = M.game;
            a.done = true;
            if (a.car && g.vehicles.includes(a.car) && a.car.ai) { a.car.ai.mode = 'park'; a.car.vel.set(0, 0, 0); }
            if (a.who === 'crew') {
                const F = M.four, S = F.squad, G = F.getaway;
                G.mode = 'wait'; G.calm = false;
                let n = 0;
                for (const mt of S.mates) {
                    if (mt.out) continue;
                    const nm = mt.i >= 0 && mt.i < 4 ? M.game.roster.chars[mt.i].def.short : (mt.name || 'Crew');
                    o.lines.push([mt.i >= 0 && mt.i < 4 ? mt.i : nm, ARRIVE_LINES[(hash(m.def.id + n) * ARRIVE_LINES.length | 0) % ARRIVE_LINES.length], nm]);
                    n++;
                }
                return;
            }
            if (typeof a.who === 'number') {
                const c = a.car && g.vehicles.includes(a.car) ? a.car.group.position : a.at;
                M.placeChar(a.who, { x: c.x, z: c.z });
                o.lines.push([a.who, ARRIVE_LINES[(hash(m.def.id + 'p') * ARRIVE_LINES.length | 0) % ARRIVE_LINES.length]]);
                return;
            }
            // the hired hands: out of the van, up to the door
            const c = a.car && g.vehicles.includes(a.car) ? a.car.group.position : a.at;
            const t = o.t0;
            a.walkers = [];
            a.hands.forEach((h, k) => {
                const yaw = Math.atan2(t.x - c.x, t.z - c.z);
                const w = walker(M, null, c.x + Math.cos(yaw) * 1.8 + k * 0.7, c.z - Math.sin(yaw) * 1.8 + k * 0.7, yaw, { tag: 'hand', speed: 1.7 });
                if (w) {
                    const ang = yaw + Math.PI + (k - 1) * 0.6, r = 4 + k;
                    w.walkTo(t.x + Math.sin(ang) * r, t.z + Math.cos(ang) * r, ang + Math.PI);
                    a.walkers.push(w);
                }
                o.lines.push([h.s.name, (HAND_LINES[h.s.id] || {}).go || HAND_ARRIVE[h.role] || 'Here.', h.s.name]);
            });
        },
        update(M, m, o, dt) {
            const g = M.game;
            let left = 0;
            for (const a of o.arrivals) {
                if (a.done) continue;
                left++;
                const at = a.who === 'crew' ? o.drop : a.at;
                if (a.nocar && o.t > 3) { this.arrive(M, m, o, a); continue; }
                if (!a.car) { if (o.t > 8) { a.nocar = true; } continue; }
                if (!g.vehicles.includes(a.car)) { this.arrive(M, m, o, a); continue; }
                const c = a.car.group.position, v = Math.abs(a.car.forwardSpeed ? a.car.forwardSpeed() : a.car.speed || 0);
                if ((dist(c, at) < 16 && v < 2.5) || (a.car.ai && a.car.ai.arrived && dist(c, at) < 30)) { this.arrive(M, m, o, a); continue; }
                // (taking too long: put at the kerb)
                if (o.t > 10) { this.place(M, a, at); this.arrive(M, m, o, a); }
            }
            // the lines, one after the other
            o.sayT -= dt;
            if (o.lines.length && o.sayT <= 0) {
                const [who, text, name] = o.lines.shift();
                M.say(typeof who === 'number' ? who : name || who, text, 2.6);
                o.sayT = 1.5;
            }
            const n = o.arrivals.length - left;
            M.note(left ? `The crew is on the way: ${n} of ${o.arrivals.length} here · E: change the crew (optional)` : 'The crew is here: the job starts');
            if (left) M.prompt('E: change the crew (optional)', () => g.heistGo && g.heistGo.picker.open(m.def.id, true));
            if (!left && !o.lines.length && o.sayT <= 0.3) { o.waitDone = (o.waitDone || 0) + dt; if (o.waitDone > 0.6) return 'done'; }
        },
        place(M, a, at) {
            const g = M.game, car = a.car;
            if (!car || !g.vehicles.includes(car)) return;
            const k = M.where.kerb(at.x, at.z, 'kerb', 60) || at;
            car.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw || 0);
            car.vel.set(0, 0, 0);
            if (car.ai) { car.ai.mode = 'park'; car.ai.arrived = true; }
        },
        end(M, m, o) {
            for (const a of o.arrivals || []) if (a.car && a.kind === 'van' && a.walkers) { /* the van stays where it was left */ }
            if (m.def.track === 'four' && M.four) { const G = M.four.getaway; G.calm = false; if (G.mode === 'move') G.mode = 'wait'; }
        },
        auto(M, m, o) {
            for (const a of o.arrivals) {
                if (a.done) continue;
                if (!a.car && !a.nocar) { o.t = Math.max(o.t, 8.1); continue; }
                this.place(M, a, a.who === 'crew' ? o.drop : a.at);
                this.arrive(M, m, o, a);
            }
            for (const a of o.arrivals) for (const w of a.walkers || []) if (w.goal) { w.x = w.goal.x; w.z = w.goal.z; w.goal = null; w.arrived = true; }
            o.lines.length = 0; o.sayT = 0; o.waitDone = 1;
        },
    },
};
