// Round 30 (multiplayer, owner's addition): AI players. Offline, no cost: a session code the player types loads AI
// players that look and behave like people playing the game. They drive, race, do stunts, cruise, run pretend jobs,
// walk about, use the horn, emotes and the preset quick messages, join and leave over time, and react to the players
// near them (follow, race, wave, give rides). They are players of the session like any other (net/session.js addBot):
// the host's game runs them and their news goes out with the host's, so a session can mix people and AI players, and
// every game shows them exactly as it shows people, with a small "AI" mark.
//
// The codes: AI-<city>-<players>-<seed>, for example AI-MIA-6-K7Q2. The same code always gives the same city, time of
// day, weather and line-up (nicknames, personalities, skill, cars, who joins and leaves when), so a code can be shared.
// What each AI player then does also depends on what the people do, as it would.
//
// Personalities: racer, cruiser, chaos (stunts), roleplayer (pretend jobs), explorer, helper (gives rides). Skill 0..1.
// Human-like imperfection: hesitating at junctions, drifting in the lane, missing a turn, stopping for no reason, going
// "away from keyboard" for a while.
//
// Cost: each AI player is moved 10 (Mini) or 15 times a second along the road map (no physics: a few multiplications),
// and drawn as a friend is (game/multiplayer.js). The Mini edition takes at most MINI_MAX of them.

import { SPECS } from '../vehicles/carmodels.js';
import { ROAD_BY_ID } from '../world/plan.js';
import { CITY_IDS } from '../core/city.js';
import { QUICK, EMOTES, COLOURS, r2, r3 } from '../net/protocol.js';

export const MINI_MAX = 3;
export const PERSONALITIES = ['racer', 'cruiser', 'chaos', 'roleplayer', 'explorer', 'helper'];
const CITY_TAGS = { miami: 'MIA', newyork: 'NYC', atlanta: 'ATL', losangeles: 'LAX', lasvegas: 'LAS', houston: 'HOU' };
const TAG_CITY = Object.fromEntries(Object.entries(CITY_TAGS).map(([k, v]) => [v, k]));
const SEED_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const WEATHERS = ['clear', 'clear', 'partly', 'partly', 'hazy', 'overcast', 'drizzle', 'rain', 'clear', 'mist'];
// nicknames: two parts, made up (nothing of a real person)
const NA = ['Turbo', 'Neon', 'Night', 'Lucky', 'Rapid', 'Sunny', 'Pixel', 'Rusty', 'Cosmic', 'Salty', 'Quiet', 'Fuzzy', 'Mighty', 'Shadow', 'Blue', 'Wild', 'Chill', 'Retro', 'Hyper', 'Coral'];
const NB = ['Fox', 'Otter', 'Gecko', 'Comet', 'Wheels', 'Rider', 'Hawk', 'Panda', 'Drift', 'Biscuit', 'Moose', 'Rocket', 'Taco', 'Wombat', 'Pilot', 'Kayak', 'Mango', 'Badger', 'Nova', 'Pickle'];
// cars each personality likes (only those this edition has are used)
const CARS = {
    racer: ['super', 'sports', 'muscle', 'coupe'], cruiser: ['saloon', 'muscle', 'suv', 'coupe'], chaos: ['muscle', 'pickup', 'sports', 'hatch'],
    roleplayer: ['van', 'taxi', 'pickup', 'saloon'], explorer: ['suv', 'pickup', 'hatch', 'saloon'], helper: ['saloon', 'suv', 'van', 'hatch'],
};
const PAINTS = [0xc8102e, 0x1e5bd8, 0xf2f2f2, 0x111111, 0xffc837, 0x2e9e4f, 0xff7a1a, 0x7a3ad8, 0x00abeb, 0x8a8f98];
// speeds in m/s by personality (before skill)
const SPEED = { racer: 24, cruiser: 12, chaos: 20, roleplayer: 10, explorer: 13, helper: 12 };

// ---------------------------------------------------------------- the codes
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rngOf(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// A code as the player typed it: { city, n, seed, code } or { error }
export function parseAiCode(text) {
    const t = String(text || '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
    const m = /^AI-([A-Z]{3})-([1-7])-([A-Z2-9]{4,8})$/.exec(t);
    if (!m) return { error: 'That is not an AI session code. It looks like AI-MIA-6-K7Q2 (city, number of AI players, then four or more letters and digits).' };
    const city = TAG_CITY[m[1]];
    if (!city) return { error: `"${m[1]}" is not a city of the game: MIA, NYC, ATL, LAX, LAS or HOU.` };
    return { city, n: Number(m[2]), seed: m[3], code: `AI-${m[1]}-${m[2]}-${m[3]}` };
}
export function makeAiCode(city, n, rnd = Math.random) {
    let s = '';
    for (let i = 0; i < 4; i++) s += SEED_ABC[Math.floor(rnd() * SEED_ABC.length)];
    return `AI-${CITY_TAGS[CITY_IDS.includes(city) ? city : 'miami']}-${Math.max(1, Math.min(7, n | 0))}-${s}`;
}

// What a code gives, before anything moves: the time, the weather, and the line-up (the first n players, and the ones
// who come in later when someone leaves). Pure: the same code always gives the same plan.
export function planOf(spec, kinds) {
    const rnd = rngOf(hashStr(spec.code));
    const pick = (a) => a[Math.floor(rnd() * a.length) % a.length];
    const hour = Math.round((7 + rnd() * 15) * 4) / 4;
    const wx = pick(WEATHERS);
    const used = new Set(), roster = [];
    for (let i = 0; i < spec.n + 4; i++) {
        let nick;
        do nick = pick(NA) + pick(NB); while (used.has(nick));
        used.add(nick);
        const pers = i < PERSONALITIES.length && spec.n >= 4 ? PERSONALITIES[(i + Math.floor(rnd() * 6)) % 6] : pick(PERSONALITIES);
        const likes = CARS[pers].filter((k) => kinds.includes(k));
        const kind = likes.length ? pick(likes) : kinds[Math.floor(rnd() * kinds.length) % kinds.length];
        roster.push({
            nick, pers, skill: Math.round((0.35 + rnd() * 0.65) * 100) / 100, kind, paint: pick(PAINTS), col: COLOURS[(i + 1) % COLOURS.length],
            joinAt: i < spec.n ? 1 + i * 2.5 + rnd() * 2 : 0,            // seconds after the start (the first ones)
            stay: 150 + rnd() * 450,                                     // how long they play before leaving
            gap: 8 + rnd() * 30,                                         // how long until someone takes their place
            seed: Math.floor(rnd() * 4294967296),
        });
    }
    return { hour, wx, roster };
}

const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// ---------------------------------------------------------------- the crew
export class AiCrew {
    // mp: game/multiplayer.js; spec: parseAiCode(); max: how many may play at once (Mini: MINI_MAX)
    constructor(mp, spec, max) {
        this.mp = mp; this.game = mp.game; this.spec = spec;
        this.kinds = Object.keys(SPECS);
        this.plan = planOf(spec, this.kinds);
        this.max = Math.min(spec.n, max);
        this.t = 0;
        this.bots = [];              // the AI players in the session now
        this.next = 0;               // the roster's next one to come in
        this.queue = [];             // { at, i } joins waiting
        for (let i = 0; i < this.max; i++) this.queue.push({ at: this.plan.roster[i].joinAt, i });
        this.next = this.max;
        this.out = [];
    }

    // One tick (dt seconds): who joins and leaves, and where everyone goes. Returns their 's' arrays.
    step(dt) {
        const S = this.mp.session;
        if (!S || S.role !== 'host') return null;
        // (by the clock, not by the ticks: on a slow machine the ticks come late, and the AI players keep real time)
        const pn = performance.now();
        dt = this.last ? Math.min(0.5, Math.max(0, (pn - this.last) / 1000)) : dt;
        this.last = pn;
        this.t += dt;
        for (let k = this.queue.length - 1; k >= 0; k--) {
            const q = this.queue[k];
            if (this.t >= q.at && S.players.size < 8) { this.queue.splice(k, 1); this.join(q.i); }
        }
        const out = this.out; out.length = 0;
        const now = Math.round(performance.now());
        for (const b of this.bots.slice()) {
            if (this.t > b.leaveAt && b.mode !== 'giving') { this.leave(b); continue; }
            this.think(b, dt);
            out.push(this.stateOf(b, now));
        }
        return out;
    }

    join(i) {
        const r = this.plan.roster[i], S = this.mp.session;
        const p = S.addBot(r.nick, r.col);
        if (!p) return;
        const b = { id: p.id, i, ...r, rnd: rngOf(r.seed), mode: 'drive', x: 0, y: 0, z: 0, yaw: 0, speed: 0, vy: 0, steer: 0,
            edge: null, dir: 1, s: 0, lane: 0, want: 0, wait: 0, afk: 0, weave: 0, stunt: 0, spin: 0, hop: 0, horn: 0, lights: false, brake: false,
            walkTo: null, footT: 0, carAt: null, target: null, chatT: 6 + Math.random() * 10, waveT: 0, raceT: 0, jobT: 0, leaveAt: this.t + r.stay };
        this.place(b);
        this.bots.push(b);
        S.botEvent({ t: 'car', id: b.id, car: { type: 'car', kind: b.kind, paint: b.paint } });
    }
    leave(b) {
        const S = this.mp.session;
        this.bots.splice(this.bots.indexOf(b), 1);
        S.removeBot(b.id);
        if (this.next < this.plan.roster.length) this.queue.push({ at: this.t + b.gap, i: this.next++ });
    }

    // Somewhere on a road 60 to 220 m from the people
    place(b) {
        const plan = this.game.world.plan, P = this.people()[0] || { x: 0, z: 0 };
        for (let k = 0; k < 12; k++) {
            const a = b.rnd() * Math.PI * 2, d = 60 + b.rnd() * 160;
            const nr = plan.nearestRoad(P.x + Math.sin(a) * d, P.z + Math.cos(a) * d, 300);
            if (!nr || !nr.edge) continue;
            const e = nr.edge;
            if (!plan.nodes[e.a].edges.length || !plan.nodes[e.b].edges.length) continue;
            b.edge = e; b.dir = b.rnd() < 0.5 ? 1 : -1; b.s = (b.dir > 0 ? nr.t : 1 - nr.t) * e.len;
            this.onEdge(b);
            return;
        }
        b.x = P.x + 40; b.z = P.z; b.y = this.game.world.groundAt(b.x, b.z, 50);
    }

    // The people of the session, where they are: [{ id, x, z, foot, riding }]
    people() {
        const g = this.game, mp = this.mp, list = this._pp || (this._pp = []);
        list.length = 0;
        const me = g.mode === 'drive' && g.vehicle ? g.vehicle.group.position : g.player.pos;
        list.push({ id: 0, x: me.x, z: me.z, foot: g.mode === 'foot' && !mp.ride, riding: mp.ride ? mp.ride.id : -1 });
        for (const R of mp.remotes.values()) if (!R.ai && R.has) list.push({ id: R.id, x: R.s.x, z: R.s.z, foot: R.s.mode === 0, riding: R.s.mode === 2 ? R.s.driver : -1 });
        return list;
    }

    // ---------------------------------------------------------------- moving along the roads
    onEdge(b) {
        const plan = this.game.world.plan, e = b.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
        const u = Math.max(0, Math.min(1, b.s / e.len)), t = b.dir > 0 ? u : 1 - u;
        let dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        if (b.dir < 0) { dx = -dx; dz = -dz; }
        const cls = ROAD_BY_ID[e.cls] || { lanes: 1, laneW: 3.2 };
        const off = (cls.lanes === 2 ? cls.laneW * 1.5 : cls.laneW * 0.5) + b.lane;
        b.x = A.x + (B.x - A.x) * t - dz * off; b.z = A.z + (B.z - A.z) * t + dx * off;
        b.y = plan.edgeHeight(e, t);
        const yaw = Math.atan2(dx, dz);
        b.steer = Math.max(-0.5, Math.min(0.5, wrap(yaw - b.yaw) * 3));
        b.yaw = yaw;
    }
    // At the end of an edge: the next one. toward: a point to head for (follow, give a ride), or null to wander.
    nextEdge(b, toward) {
        const plan = this.game.world.plan, e = b.edge, node = plan.nodes[b.dir > 0 ? e.b : e.a];
        let opts = node.edges.filter((ei) => ei !== e.id);
        if (!opts.length) opts = node.edges;
        let pick = opts[Math.floor(b.rnd() * opts.length) % opts.length];
        // (a mistake now and then: the turn it meant to take is missed)
        const miss = b.rnd() < (1 - b.skill) * 0.25;
        if (toward && !miss) {
            let best = Infinity;
            for (const ei of opts) { const f = plan.edges[ei], o = plan.nodes[f.a === node.id ? f.b : f.a]; const d = Math.hypot(o.x - toward.x, o.z - toward.z); if (d < best) { best = d; pick = ei; } }
        }
        const f = plan.edges[pick];
        b.edge = f; b.dir = f.a === node.id ? 1 : -1; b.s = 0;
        // hesitating at a junction (less, the better the player)
        if (node.edges.length > 2 && b.rnd() < (1 - b.skill) * 0.35) b.wait = 0.6 + b.rnd() * 1.8;
    }

    // ---------------------------------------------------------------- what an AI player does next
    think(b, dt) {
        const people = this.people();
        let near = null, nd = Infinity;
        for (const p of people) { const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < nd) { nd = d; near = p; } }
        const riders = people.filter((p) => p.riding === b.id);
        b.horn = Math.max(0, b.horn - dt); b.chatT -= dt; b.waveT -= dt; b.raceT -= dt;
        // away from the keyboard: nothing at all for a while
        if (b.afk > 0) { b.afk -= dt; b.speed = 0; return; }
        if (b.mode === 'drive' && !riders.length && b.rnd() < dt * (1 - b.skill) * 0.004) { b.afk = 8 + b.rnd() * 20; b.brake = true; return; }
        // reacting to the people near
        if (near && nd < 35) {
            if (b.waveT <= 0 && b.mode === 'foot') { b.waveT = 45; this.emote(b, 0); }
            if (b.chatT <= 0) {
                b.chatT = 25 + b.rnd() * 30;
                const say = { racer: 3, cruiser: 0, chaos: 2, roleplayer: 6, explorer: 4, helper: 4 }[b.pers];
                this.say(b, nd < 12 && b.pers === 'helper' && near.foot ? 4 : say);
                if (b.pers === 'racer') b.raceT = 20;
            }
        }
        if (b.mode === 'foot') return this.walk(b, dt, near, nd);
        // ---- driving
        let target = null, want = SPEED[b.pers] * (0.75 + 0.35 * b.skill);
        if (riders.length) { b.mode = 'giving'; want = 12; }
        else if (b.mode === 'giving') b.mode = 'drive';
        if (b.pers === 'helper' && near && near.foot && !riders.length && nd < 90) {
            // a ride on offer: drive up and wait beside them
            target = near;
            if (nd < 9) {
                want = 0; b.brake = true;
                // (a toot as it pulls up, once per stop: "need a ride?")
                if (!b.tooted) { b.tooted = true; b.horn = 0.5; this.event(b, 'horn', 1); }
                if (b.chatT > 20 && b.waveT <= 0) { b.waveT = 30; this.say(b, 4); }
            } else if (nd > 20) b.tooted = false;
        } else if ((b.pers === 'cruiser' && near && nd < 160 && nd > 25) || (b.raceT > 0 && near)) target = near;
        if (b.raceT > 0) want = SPEED.racer * 1.1;
        // a pretend job (roleplayer), or a look round on foot (explorer): park and get out
        b.jobT -= dt;
        if (!riders.length && b.mode === 'drive' && b.jobT <= 0 && (b.pers === 'roleplayer' || b.pers === 'explorer') && b.rnd() < dt * 0.02) { this.getOut(b); return; }
        if (b.wait > 0) { b.wait -= dt; want = 0; }
        // drifting in the lane, worse for the less skilled (chaos weaves on purpose)
        b.weave += dt * (0.6 + b.rnd() * 0.4);
        b.lane = Math.sin(b.weave) * (1 - b.skill) * (b.pers === 'chaos' ? 1.6 : 0.6);
        const acc = want > b.speed ? 4 + 3 * b.skill : 7;
        b.speed += Math.max(-acc * dt, Math.min(acc * dt, want - b.speed));
        if (b.speed < 0.05 && want === 0) b.speed = 0;
        b.brake = want < b.speed - 0.5;
        b.s += b.speed * dt;
        let guard = 0;
        while (b.s > b.edge.len && guard++ < 4) { const over = b.s - b.edge.len; this.nextEdge(b, target); b.s = over; }
        this.onEdge(b);
        // stunts (chaos): a hop and a spin, now and then
        if (b.pers === 'chaos' && b.stunt <= 0 && b.speed > 12 && b.rnd() < dt * 0.05) { b.stunt = 1.2; b.hop = 0; b.horn = 1; this.event(b, 'horn', 1); }
        if (b.stunt > 0) { b.stunt -= dt; const k = 1 - b.stunt / 1.2; b.hop = Math.sin(Math.PI * Math.min(1, k)) * 2.2; b.spin = k * Math.PI * 2; } else { b.hop = 0; b.spin = 0; }
        // the horn: racers and chaos more
        if (b.horn <= 0 && near && nd < 60 && b.rnd() < dt * ({ racer: 0.12, chaos: 0.2 }[b.pers] || 0.05)) { b.horn = 0.6; this.event(b, 'horn', 1); }
        b.lights = this.game.world.sky ? this.game.world.sky.dusk > 0.55 : false;
    }

    getOut(b) {
        b.mode = 'foot'; b.speed = 0; b.footT = 10 + b.rnd() * 25;
        b.carAt = { x: b.x, y: b.y, z: b.z, yaw: b.yaw, edge: b.edge, dir: b.dir, s: b.s };
        const side = 2.2;
        b.x += Math.cos(b.yaw) * side; b.z -= Math.sin(b.yaw) * side;
        b.y = this.game.world.groundAt(b.x, b.z, b.y + 2);
        b.walkTo = null;
        if (b.pers === 'roleplayer') this.say(b, 6);
    }
    walk(b, dt, near, nd) {
        const w = this.game.world;
        b.footT -= dt;
        if (b.footT <= 0) {
            // back to the car, and on
            const c = b.carAt;
            const d = Math.hypot(c.x - b.x, c.z - b.z);
            if (d < 2.5) { b.mode = 'drive'; b.edge = c.edge; b.dir = c.dir; b.s = c.s; b.jobT = 30 + b.rnd() * 60; this.onEdge(b); return; }
            b.walkTo = { x: c.x, z: c.z };
        } else if (!b.walkTo || Math.hypot(b.walkTo.x - b.x, b.walkTo.z - b.z) < 1) {
            if (b.rnd() < 0.3) { b.speed = 0; b.walkTo = null; if (b.rnd() < 0.15) this.emote(b, 1); return; }
            const a = b.rnd() * Math.PI * 2, d = 4 + b.rnd() * 10;
            const c = b.carAt;
            b.walkTo = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d };
        }
        if (!b.walkTo) return;
        const dx = b.walkTo.x - b.x, dz = b.walkTo.z - b.z, l = Math.hypot(dx, dz) || 1;
        b.speed = b.footT <= 0 ? 2.6 : 1.5;
        const st = Math.min(l, b.speed * dt);
        b.x += dx / l * st; b.z += dz / l * st;
        b.yaw = Math.atan2(dx, dz);
        b.y = w.groundAt(b.x, b.z, b.y + 1.5);
        void near; void nd;
    }

    say(b, n) { this.event(b, 'msg', n % QUICK.length); }
    emote(b, n) { this.event(b, 'emote', n % EMOTES.length); }
    event(b, k, n) { const S = this.mp.session; if (S) S.botEvent({ t: 'ev', id: b.id, k, n }); }

    // The state of an AI player, in the shape a person's game sends (net/protocol.js)
    stateOf(b, t) {
        if (b.mode === 'foot') return ['s', b.id, t, 0, r2(b.x), r2(b.y), r2(b.z), r3(b.yaw), r2(b.speed), 0, 1];
        const cg = ((SPECS[b.kind] && SPECS[b.kind].cgH) || 0.55) + 0.05;
        const yaw = b.yaw + b.spin, h = yaw / 2;
        const flags = (b.lights ? 1 : 0) | (b.brake ? 2 : 0) | (b.horn > 0 ? 4 : 0);
        return ['s', b.id, t, 1, r2(b.x), r2(b.y + cg + b.hop), r2(b.z), 0, r3(Math.sin(h)), 0, r3(Math.cos(h)), r2(b.speed), r3(b.steer), flags, 0];
    }

    // The crew is done: everyone leaves
    stop() { for (const b of this.bots.slice()) { this.bots.splice(this.bots.indexOf(b), 1); this.mp.session && this.mp.session.removeBot(b.id); } this.queue.length = 0; }
}
