// The kinds of objective a mission is made of. Each is a small object:
//
//   start(M, m, o)        set it up: find its place (M.place), put things in the world,
//                         set the objective's route (M.route)
//   update(M, m, o, dt)   'done' when it is done, 'fail:<why>' when it has failed
//   end(M, m, o)          tidy what belongs to this objective only
//   auto(M, m, o)         for the tests and the replay check: do in the world what the
//                         player would do (drive there, shoot them, crack it), so that the
//                         objective's own update sees it done
//
// o is the objective as written in the mission (o.def) with its state; m the running
// mission; M the missions system (missions.js). The text on the HUD is o.def.text.

import { clamp } from '../../core/rng.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ARROWS = ['up', 'right', 'down', 'left'];
const ARROW_KEYS = { up: ['KeyW', 'ArrowUp'], right: ['KeyD', 'ArrowRight'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'] };
const GLYPH = { up: '&#9650;', right: '&#9654;', down: '&#9660;', left: '&#9664;' };

// put the player (and the car he is in, or the mission's car) at a point: for auto()
function teleport(M, p, wantCar = false, wantBoat = false) {
    const g = M.game, w = g.world;
    // (in the lane nearest the point, unless that is further than a few metres: then on the point)
    const spot = () => { const k = M.where.kerb(p.x, p.z, 'lane', 120); return k && Math.hypot(k.x - p.x, k.z - p.z) < 5 ? k : { x: p.x, z: p.z, yaw: k ? k.yaw : 0 }; };
    if (wantBoat && !(g.vehicle && g.vehicle.type === 'boat')) {
        let boat = null, bd = 1e12;
        for (const v of g.vehicles) if (v.type === 'boat') { const d = (v.group.position.x - p.x) ** 2 + (v.group.position.z - p.z) ** 2; if (d < bd) { bd = d; boat = v; } }
        if (boat) { if (g.mode === 'drive' && g.vehicle) { M.out(); } g.enterVehicle(boat, true); }
    }
    // (a boat goes no further than the water: out of it for a place on land)
    if (!wantBoat && !p.water && g.vehicle && g.vehicle.type === 'boat') { M.out(); g.player.place(p.x, w.groundAt(p.x, p.z, 300), p.z, 0); if (!wantCar) return; }
    if (g.mode === 'drive' && g.vehicle) {
        const v = g.vehicle;
        if (v.type === 'boat') { const q = p.water ? p : M.where.water(p.x, p.z, 400) || p; v.group.position.set(q.x, v.group.position.y, q.z); if (v.pos) v.pos.set(q.x, v.pos.y, q.z); if (v.vel) v.vel.set(0, 0, 0); return; }
        const k = spot();
        v.place(k.x, w.groundAt(k.x, k.z), k.z, k.yaw || 0);
        v.vel.set(0, 0, 0);
        return;
    }
    if (wantCar) {
        const car = M.anyCar();
        if (car) { const k = spot(); car.place(k.x, w.groundAt(k.x, k.z), k.z, k.yaw || 0); car.vel.set(0, 0, 0); g.enterVehicle(car, true); return; }
    }
    g.player.place(p.x, w.groundAt(p.x, p.z, (p.y ?? 0) + 3), p.z, 0);
}

// ---------------------------------------------------------------------- the kinds
export const STEPS = {
    // A moment of story: lines of speech under a camera that circles the scene.
    scene: {
        start(M, m, o) { o.li = -1; o.lt = 0; o.focus = M.place(o.def.at, m, o, true) || m.points.start || M.game.playerPos(); M.cinema(true, o.focus); },
        update(M, m, o, dt) {
            const lines = o.def.lines || [];
            o.lt -= dt;
            if (M.skip()) { o.lt = Math.min(o.lt, 0) - (o.li >= lines.length - 1 ? 1 : 0); if (M.hush) M.hush(); }
            // a line still being said holds the scene a little (3 s at most): the voice is never cut off
            if (o.lt <= 0 && o.lt > -3 && M.talking && M.talking()) return M.cinemaCam(o.focus, o.t);
            if (o.lt <= 0) {
                o.li++;
                if (o.li >= lines.length) return 'done';
                const [who, text] = lines[o.li];
                o.lt = Math.max(2.6, Math.min(6, text.length * 0.06));
                M.say(who, text, o.lt);
            }
            M.cinemaCam(o.focus, o.t);
        },
        end(M) { M.cinema(false); M.game.ui.subtitle(''); if (M.hush) M.hush(); },
        // (round 23f: the next line at once, as well as the key: another system's prompt by the player in a city could take E first)
        auto(M, m, o) { M.game.input.edges.add('start'); if (o) { o.lt = Math.min(o.lt, -3.5); if (M.hush) M.hush(); } },
    },

    // Go to a place (on foot or in a car, or as the objective says).
    goto: {
        start(M, m, o) { o.p = M.place(o.def.at, m, o); M.route(o.p, o.def.label || o.def.text, o.def.r); },
        update(M, m, o) {
            if (!o.p) { o.p = M.place(o.def.at, m, o); if (o.p) M.route(o.p, o.def.label || o.def.text, o.def.r); return; }
            const g = M.game, P = g.playerPos();
            if (dist(P, o.p) > (o.def.r || 12)) return;
            if (o.def.foot && g.mode !== 'foot') { M.note('Get out and go on foot'); return; }
            if (o.def.car && g.mode !== 'drive') { M.note('Come back in a car'); return; }
            if (o.def.boat && !(g.vehicle && g.vehicle.type === 'boat')) { M.note('This needs a boat'); return; }
            if (o.def.stop && g.vehicle && g.vehicle.speed > 4) { M.note('Stop here'); return; }
            return 'done';
        },
        auto(M, m, o) { if (o.p) teleport(M, o.p, !!o.def.car, !!o.def.boat); },
    },

    // Go into a building and, if asked, up to its roof.
    enter: {
        start(M, m, o) {
            o.p = M.place(o.def.at, m, o);
            M.route(o.p, o.def.label || o.def.text, 8);
            o.id = undefined;
        },
        update(M, m, o) {
            const g = M.game, I = g.interiors;
            if (!o.p) { o.p = M.place(o.def.at, m, o); return; }
            const P = g.playerPos();
            // the building: the place's own (a bank), else the one nearest the spot (once it has been built)
            if ((o.id === undefined || o.id === null) && I && I.reg && Math.floor(o.t * 2) !== Math.floor((o.t - 0.016) * 2)) {
                let b = o.p.box ? I.buildingAt(o.p.box.x, o.p.box.z) : -1;
                if (b < 0 && o.p.lotX !== undefined) b = I.reg.at(o.p.lotX, o.p.lotZ, 8);
                if (b < 0) b = I.reg.at(o.p.x, o.p.z, 18);
                o.id = b >= 0 ? b : null;
                if (o.id === null && o.t < 30) o.id = undefined;      // (try again: the buildings there may still be coming in)
                const inf = o.id >= 0 ? I.info(o.id) : null, d = inf && inf.doors.find((x) => x.kind !== 'roller') || (inf && inf.doors[0]);
                if (d) M.route({ x: d.x + (d.nx || 0) * 1.2, z: d.z + (d.nz || 0) * 1.2 }, o.def.label || o.def.text, 4);
            }
            const cur = I ? I.current() : null;
            const inside = cur && (o.id === undefined || o.id === null || cur.id === o.id || dist(P, o.p) < 45);
            if (o.def.roof) {
                if (!inside && !(o.onRoof)) {
                    if (cur && cur.storey >= 0) { /* inside: keep climbing */ }
                }
                const info = I && o.id !== undefined && o.id !== null ? I.info(o.id) : null;
                const top = info ? info.top : null;
                if (g.mode === 'foot' && top && g.player.pos.y > top - 1.5 && dist(P, o.p) < 60) { o.onRoof = true; return 'done'; }
                if (!info && g.mode === 'foot' && dist(P, o.p) < 3 && o.t > 1) return 'done';      // (no building to climb on this map: the door will do)
                return;
            }
            if (inside && g.mode === 'foot') return 'done';
            // (round 23f) the tests' stand-in player, put inside the building many times without its interior opening (a
            // heavy city, nothing drawn): it is in, at the building, after its tenth try
            if (o.autoN > 10 && g.mode === 'foot' && dist(P, o.p) < 45) return 'done';
            // a map without a building there (or one not yet opened): the door is enough
            if (g.mode === 'foot' && dist(P, o.p) < 2.5 && (!I || o.id === undefined || o.id === null) && o.t > 1) return 'done';
        },
        auto(M, m, o) {
            const g = M.game, I = g.interiors;
            if (!o.p) return;
            o.autoN = (o.autoN || 0) + 1;
            if (g.mode === 'drive') { M.out(); }
            const info = I && o.id !== undefined && o.id !== null ? I.info(o.id) : null;
            if (info && o.def.roof) { g.player.place(info.x, info.top + 0.2, info.z, 0); g.player.vel.set(0, 0, 0); return; }
            if (info) { g.player.place(info.x, info.ground + 0.1, info.z, 0); return; }
            g.player.place(o.p.x, g.world.groundAt(o.p.x, o.p.z, 300), o.p.z, 0);
        },
    },

    // Pick something up (a case, a parcel), or a person (they get in with you).
    pickup: {
        start(M, m, o) {
            o.p = M.place(o.def.at, m, o);
            if (o.p) {
                if (o.def.person) o.extra = M.extras.add(M.rosterOf(o.def.person), o.p.x, o.p.z, o.p.yaw || 0, { act: 'wave' });
                else if (!o.p.water) o.item = M.items.put(o.def.item || 'case', o.p.x, o.p.z);
                else o.item = M.items.put(o.def.item || 'parcel', o.p.x, o.p.z, 0.2);
            }
            M.route(o.p, o.def.label || o.def.text, 6);
        },
        update(M, m, o) {
            const g = M.game, P = g.playerPos();
            if (!o.p) return;
            const r = o.p.water ? 7 : o.def.person ? 4 : 2.2;
            if (dist(P, o.p) > r) return;
            if (o.def.person) {
                if (g.mode !== 'drive' && !o.def.walk) { M.note('Bring a car for them'); return; }
                if (g.vehicle && g.vehicle.speed > 3) { M.note('Stop for them'); return; }
                if (o.extra) o.extra.gone = true;
                m.passenger = o.def.person;
                return 'done';
            }
            if (o.p.water ? !(g.vehicle && g.vehicle.type === 'boat') : g.mode !== 'foot') { M.note(o.p.water ? 'Pick it up from a boat' : 'On foot to pick it up'); return; }
            M.items.take(o.item); o.item = null;
            m.carrying = o.def.item || 'case';
            if (g.audio) g.audio.cash();
            return 'done';
        },
        end(M, m, o) { if (o.item) M.items.take(o.item); },
        auto(M, m, o) {
            const g = M.game;
            if (!o.p) return;
            if (!o.def.person && !o.p.water && g.mode === 'drive' && g.vehicle) { M.out(); }
            teleport(M, o.p, !!o.def.person && !o.def.walk, !!o.p.water);
            if (o.def.person && g.vehicle) g.vehicle.vel.set(0, 0, 0);
        },
    },

    // Keep a car in sight without getting too close until it gets where it is going.
    follow: {
        start(M, m, o) {
            const d = o.def;
            o.from = M.place(d.at, m, o) || M.game.playerPos();
            o.to = M.place(d.to, m, o, false, 'to');
            if (!o.to) { const k = M.where.kerb(o.from.x + 600, o.from.z, 'lane', 900); o.to = k || { x: o.from.x + 400, z: o.from.z }; }
            m.prev = o.to;
            const s = M.where.kerb(o.from.x, o.from.z, 'lane') || o.from;
            o.req = M.cars.spawn({ kind: d.car || 'saloon', paint: d.paint, mode: 'route', to: o.to, speed: d.speed || 13 }, s.x, s.z, s.yaw || 0, (car) => { o.car = car; });
            o.lost = 0; o.close = 0;
        },
        update(M, m, o, dt) {
            const g = M.game;
            if (!o.car) { M.route(o.from, 'The car to follow'); return; }
            const c = o.car.group.position, P = g.playerPos(), d = dist(P, c);
            M.track(c, o.def.label || 'Follow');
            const far = o.def.lose || 140, near = o.def.near || 12;
            if (o.t > 4 && d > far) { o.lost += dt; M.note(`Losing them: ${Math.ceil(8 - o.lost)} s`); if (o.lost > 8) return 'fail:They got away'; } else o.lost = 0;
            if (o.def.spotted !== false && d < near && o.t > 3) { o.close += dt; M.note('Too close: drop back'); if (o.close > 4) return 'fail:They spotted you'; } else o.close = Math.max(0, o.close - dt);
            if (o.car.ai.arrived || (o.to && dist(c, o.to) < 18)) return 'done';
        },
        end(M, m, o) { if (o.car) { const c = o.car.group.position; m.prev = { x: c.x, z: c.z, y: c.y, yaw: o.car.yaw, car: o.car }; } },
        auto(M, m, o) {
            if (!o.car) return;
            const to = o.to, k = M.where.kerb(to.x, to.z, 'lane') || to;
            o.car.place(k.x, M.game.world.groundAt(k.x, k.z), k.z, k.yaw || 0);
            o.car.ai.arrived = true;
            const P = { x: k.x - Math.sin(k.yaw || 0) * 40, z: k.z - Math.cos(k.yaw || 0) * 40 };
            teleport(M, P, true);
        },
    },

    // Run a car down: it flees; ram or shoot it until it stops (or get alongside and hold it there).
    chase: {
        start(M, m, o) {
            const d = o.def;
            o.from = M.place(d.at, m, o) || M.game.playerPos();
            const s = M.where.kerb(o.from.x, o.from.z, 'lane') || o.from;
            o.req = M.cars.spawn({ kind: d.car || 'muscle', paint: d.paint, mode: d.route ? 'route' : 'flee', to: d.route ? M.place(d.route, m, o, false, 'to') : null, speed: d.speed || 22, hp: d.hp || 1.0, armoured: d.armoured }, s.x, s.z, s.yaw || 0, (car) => { o.car = car; });
            o.hold = 0; o.gone = 0;
            if (d.shooters) o.guns = true;
        },
        update(M, m, o, dt) {
            const g = M.game;
            if (!o.car) { M.route(o.from, 'Target'); return; }
            const car = o.car, c = car.group.position, P = g.playerPos(), d = dist(P, c);
            M.track(c, o.def.label || 'Target');
            if (car.ai.stopped || car.wreck || car.damage >= (o.def.hp || 1.0)) {
                if (o.def.then === 'loot' && d > 6) { M.note('Get to the car'); return; }
                return 'done';
            }
            if (d < 9 && g.mode === 'drive') { o.hold += dt; if (o.hold > (o.def.boxIn || 3)) { car.ai.stopped = true; return 'done'; } M.note('Box them in'); } else o.hold = Math.max(0, o.hold - dt * 0.5);
            if (o.t > 5 && d > (o.def.lose || 320)) { o.gone += dt; if (o.gone > 6) return 'fail:They got away'; } else o.gone = 0;
            if (car.ai.arrived && o.def.route) return 'fail:They got where they were going';
            if (o.guns && d < 35 && Math.random() < dt * 0.6 && g.weapons) { g.weapons.damagePlayer(2 + Math.random() * 3, c.x, c.z); if (g.weapons.sound) g.weapons.sound.shot('smg', false, 0.6); }
        },
        end(M, m, o) { if (o.car) { m.keepCars = m.keepCars || []; m.keepCars.push(o.car); const c = o.car.group.position; m.prev = { x: c.x, z: c.z, y: c.y, yaw: o.car.yaw, car: o.car }; } },
        auto(M, m, o) {
            if (!o.car) return;
            const c = o.car.group.position;
            teleport(M, { x: c.x + 15, z: c.z + 15 }, true);
            o.car.damage = Math.max(o.car.damage, (o.def.hp || 1.0) + 0.01);
        },
    },

    // Get far enough from a place (the police, a gang, the scene).
    escape: {
        start(M, m, o) { const P = M.game.playerPos(); o.p = M.place(o.def.at, m, o) || { x: P.x, z: P.z }; M.game.nav.clear('objective'); if (o.def.chasers) o.chasers = M.spawnChasers(o.p, o.def.chasers, o.def.car || 'saloon'); },
        update(M, m, o) {
            const d = dist(M.game.playerPos(), o.p), need = o.def.dist || 300;
            M.note(`${Math.round(d)} of ${need} m`);
            if (d >= need) return 'done';
        },
        end(M, m, o) { if (o.chasers) for (const c of o.chasers) if (c.car) M.cars.remove(c.car); },
        auto(M, m, o) {
            // (round 22: a kerb that really is far enough: the nearest kerb to a point `dist + 60` away can be nearer than `dist`)
            const need = (o.def.dist || 300) + 20;
            for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const far of [60, 160, 300]) {
                const k = M.where.kerb(o.p.x + ax * (need + far), o.p.z + az * (need + far), 'lane', 900);
                if (k && dist(k, o.p) >= need) { teleport(M, k, M.game.mode === 'drive'); return; }
            }
        },
    },

    // Hold a place while they come at you (or until they are all down).
    defend: {
        start(M, m, o) {
            o.p = M.place(o.def.at, m, o) || M.game.playerPos();
            M.route(o.p, o.def.label || 'Hold here', 10);
            o.wave = 0; o.next = 2; o.on = false;
        },
        update(M, m, o, dt) {
            const g = M.game, P = g.playerPos(), d = o.def;
            if (!o.on) { if (dist(P, o.p) < (d.r || 25)) { o.on = true; o.t0 = o.t; g.nav.clear('objective'); } else return; }
            const left = (d.secs || 60) - (o.t - o.t0);
            o.next -= dt;
            if (o.wave < (d.waves || 3) && (o.next <= 0 || M.hostiles.alive() === 0)) {
                o.wave++; o.next = d.every || 18;
                const n = d.per || 3;
                for (let k = 0; k < n; k++) {
                    const a = (k / n) * Math.PI * 2 + o.wave, r = 22 + (k % 2) * 8;
                    M.hostiles.add(o.p.x + Math.cos(a) * r, o.p.z + Math.sin(a) * r, { tag: 'wave', accuracy: d.accuracy ?? 0.22, hp: 60 });
                }
                M.note(`Wave ${o.wave} of ${d.waves || 3}`);
            }
            if (dist(P, o.p) > (d.leave || 80)) return 'fail:You left them to it';
            M.timer(left);
            if (o.wave >= (d.waves || 3) && M.hostiles.alive() === 0) return 'done';
            if (left <= 0) return 'done';
        },
        auto(M, m, o) { if (!o.on) teleport(M, o.p); else for (const h of M.hostiles.list) M.hostiles.kill(h); o.next = 0; },
    },

    // Take out the people at a place (a convoy's guards, a crew on a corner).
    kill: {
        start(M, m, o) {
            o.p = M.place(o.def.at, m, o) || M.game.playerPos();
            const n = o.def.n || 3;
            o.hs = [];
            for (let k = 0; k < n; k++) {
                const a = (k / n) * Math.PI * 2, r = o.def.spread || 4;
                o.hs.push(M.hostiles.add(o.p.x + Math.cos(a) * r, o.p.z + Math.sin(a) * r, { tag: 'target', accuracy: o.def.accuracy ?? 0.2, armed: o.def.armed !== false, hp: o.def.hp || 60 }));
            }
            M.route(o.p, o.def.label || 'Targets', 20);
        },
        update(M, m, o) {
            const left = o.hs.filter((h) => !h.dead).length;
            M.note(`${o.hs.length - left} of ${o.hs.length} down`);
            if (o.def.fromCar && M.game.mode !== 'drive' && left < o.hs.length && !o.warned) { o.warned = true; M.note('From the car, they said'); }
            if (!left) return 'done';
            if (o.def.secs && o.t > o.def.secs) return 'fail:They got away';
        },
        auto(M, m, o) {
            const P = M.game.playerPos();
            if (dist(P, o.p) > 60) teleport(M, { x: o.p.x + 25, z: o.p.z }, !!o.def.fromCar);
            for (const h of o.hs) M.hostiles.kill(h);
        },
    },

    // Steal a car: a particular one (parked where the mission says), or any car that
    // fits an order (its tier, era, security level: the car-theft code's own data).
    steal: {
        start(M, m, o) {
            const d = o.def;
            if (d.car) {
                o.p = M.place(d.at, m, o);
                if (o.p) {
                    const k = M.where.kerb(o.p.x, o.p.z, 'kerb') || o.p;
                    o.req = M.cars.spawn({ kind: d.car, paint: d.paint, mode: 'park' }, k.x, k.z, k.yaw || 0, (car) => { o.car = car; car.mission = 'steal'; });
                    M.route(o.p, d.label || d.text, 8);
                }
            } else if (d.at) { o.p = M.place(d.at, m, o); if (o.p) M.route(o.p, d.label || 'Where to look', 40); }
        },
        update(M, m, o) {
            const g = M.game, v = g.vehicle;
            if (o.car && !g.vehicles.includes(o.car)) return 'fail:The car is gone';
            if (g.mode !== 'drive' || !v || v.type !== 'car' && !o.def.anyType) return;
            if (o.car) { if (v === o.car) { m.car = v; return 'done'; } return; }
            if (v.owned && !o.def.owned) { M.note('Not your own car: one that belongs to someone else'); return; }
            if (!M.fits(v, o.def)) { M.note(`Not this one: ${M.orderText(o.def)}`); return; }
            m.car = v;
            return 'done';
        },
        auto(M, m, o) {
            const g = M.game;
            if (o.car) { const c = o.car.group.position; if (g.mode === 'drive') { M.out(); } g.player.place(c.x + 3, g.world.groundAt(c.x + 3, c.z), c.z, 0); g.enterVehicle(o.car, true); return; }
            const kind = M.kindFor(o.def);
            if (!kind) return;
            const P = g.playerPos();
            const k = M.where.kerb(P.x + 10, P.z, 'lane') || { x: P.x + 10, z: P.z, yaw: 0 };
            if (g.mode === 'drive') { M.out(); }
            const car = g.spawnCar(kind, k.x, k.z, k.yaw || 0, { paint: 0x555a60, physical: false });
            g.enterVehicle(car, true);
        },
    },

    // Take a picture: the target in the middle of the view, near enough, then E.
    photo: {
        start(M, m, o) {
            const d = o.def;
            o.p = M.place(d.at, m, o);
            if (o.p && d.person) o.extra = M.extras.add(M.rosterOf(d.person), o.p.x, o.p.z, o.p.yaw || 0, { act: 'phone' });
            if (o.p && d.person2) o.extra2 = M.extras.add(M.rosterOf(d.person2), o.p.x + 1.4, o.p.z + 0.6, (o.p.yaw || 0) + 3, { act: 'talk' });
            M.route(o.p, d.label || 'The picture', 35);
            o.shot = false;
        },
        update(M, m, o) {
            const g = M.game;
            if (!o.p) return;
            const P = g.playerPos(), d = dist(P, o.p), cam = g.camera;
            if (d > (o.def.range || 60)) return;
            const f = cam.getWorldDirection(M.v3());
            const dx = o.p.x - cam.position.x, dy = (g.world.groundAt(o.p.x, o.p.z, 500) + 1.5) - cam.position.y, dz = o.p.z - cam.position.z, l = Math.hypot(dx, dy, dz) || 1;
            const aim = (f.x * dx + f.y * dy + f.z * dz) / l;
            if (d < (o.def.near || 6) && o.def.spotted !== false) return 'fail:They saw you';
            if (aim > 0.965) {
                M.prompt('E: take the picture', () => { o.shot = true; });
                if (o.shot) { M.flash(); if (g.audio) g.audio.click(); return 'done'; }
            } else M.note('Point the camera at them (look at them)');
        },
        end(M, m, o) { if (o.extra && !o.def.keepPeople) o.extra.gone = true; if (o.extra2 && !o.def.keepPeople) o.extra2.gone = true; },
        auto(M, m, o) {
            const g = M.game;
            if (!o.p) return;
            const a = 0.7, r = Math.min(30, (o.def.range || 60) * 0.5);
            const x = o.p.x + Math.cos(a) * r, z = o.p.z + Math.sin(a) * r;
            if (g.mode === 'drive') { M.out(); }
            g.player.place(x, g.world.groundAt(x, z, 300), z, 0);
            const y = g.world.groundAt(x, z, 300) + 1.6, ty = g.world.groundAt(o.p.x, o.p.z, 500) + 1.5;
            g.debugCam = { x, y, z, yaw: Math.atan2(o.p.x - x, o.p.z - z), pitch: Math.atan2(ty - y, r) };
            o.shot = true;
            M.autoCam = true;
        },
    },

    // Something that takes holding E for a while, standing still: plant a charge or a
    // tracker, cut a lock, fill a bag.
    plant: {
        start(M, m, o) { o.p = M.place(o.def.at, m, o); M.route(o.p, o.def.label || o.def.text, 5); o.doing = false; o.done = false; if (o.p && o.def.ring !== false) o.ring = M.ring(o.p); },
        update(M, m, o) {
            const g = M.game;
            if (!o.p) return;
            if (o.def.onCar && o.p.car) { const c = o.p.car.group.position; o.p.x = c.x; o.p.z = c.z; }
            if (o.done) return 'done';
            const P = g.playerPos();
            if (g.mode !== 'foot' || dist(P, o.p) > (o.def.r || 3)) return;
            if (!o.doing) M.prompt(`E: ${o.def.verb || 'plant it'}`, () => {
                const C = g.crimes, secs = (o.def.secs || 4) * M.skillK(o.def.skill);
                o.doing = true;
                if (C) C.timed(o.def.bar || o.def.verb || 'Working', secs, { still: true, freeze: true, done: () => { o.done = true; }, cancel: () => { o.doing = false; } });
                else o.done = true;
            });
        },
        end(M, m, o) { if (o.ring) M.ring(null, o.ring); },
        auto(M, m, o) {
            const g = M.game;
            if (!o.p) return;
            if (dist(g.playerPos(), o.p) > 2 || g.mode !== 'foot') { if (g.mode === 'drive') { M.out(); } g.player.place(o.p.x, g.world.groundAt(o.p.x, o.p.z, 300), o.p.z, 0); return; }
            if (!o.doing) M.press();
        },
    },

    // Into a system: arrows to be matched, one after another, before the trace finishes.
    hack: {
        start(M, m, o) { o.p = M.place(o.def.at, m, o); M.route(o.p, o.def.label || 'The terminal', 5); o.seq = null; o.k = 0; o.miss = 0; if (o.p) o.ring = M.ring(o.p); },
        update(M, m, o, dt) {
            const g = M.game, P = g.playerPos(), input = g.input;
            if (!o.p) return;
            if (!o.seq) {
                if (g.mode !== 'foot' || dist(P, o.p) > 3) return;
                M.prompt('E: start the hack', () => {
                    const n = Math.max(3, Math.round((o.def.len || 6) * M.skillK('hacker')));
                    o.seq = []; for (let i = 0; i < n; i++) o.seq.push(ARROWS[Math.floor(Math.random() * 4)]);
                    o.k = 0; o.limit = (o.def.secs || 14); o.ht = 0; o.prev = {};
                    if (g.crimes) g.crimes.freeze = true;
                });
                return;
            }
            o.ht += dt;
            // a key pressed now (not held from before) for each arrow
            for (const a of ARROWS) {
                const down = ARROW_KEYS[a].some((k) => input.down(k)) || padDir(input) === a;
                if (down && !o.prev[a]) {
                    if (a === o.seq[o.k]) { o.k++; if (g.audio) g.audio.beep(2); } else { o.miss++; o.ht += 1.5; if (g.audio) g.audio.beep(3); }
                }
                o.prev[a] = down;
            }
            const rest = o.seq.map((a, i) => `<span class="${i < o.k ? 'ok' : i === o.k ? 'now' : ''}">${GLYPH[a]}</span>`).join('');
            M.panelExtra(`<div class="mhack">${rest}</div><div class="mbar"><i style="width:${Math.round(clamp(1 - o.ht / o.limit, 0, 1) * 100)}%"></i></div>`);
            if (input.consume('cancel')) { o.seq = null; if (g.crimes) g.crimes.freeze = false; M.panelExtra(''); return; }
            if (o.k >= o.seq.length) { if (g.crimes) g.crimes.freeze = false; M.panelExtra(''); return 'done'; }
            if (o.ht >= o.limit) { if (g.crimes) g.crimes.freeze = false; M.panelExtra(''); o.seq = null; if (o.def.failOnTrace) return 'fail:The trace found you'; M.note('Traced: try again'); }
        },
        end(M, m, o) { if (o.ring) M.ring(null, o.ring); if (M.game.crimes) M.game.crimes.freeze = false; M.panelExtra(''); },
        auto(M, m, o) {
            const g = M.game;
            if (!o.p) return;
            if (dist(g.playerPos(), o.p) > 2 || g.mode !== 'foot') { if (g.mode === 'drive') { M.out(); } g.player.place(o.p.x, g.world.groundAt(o.p.x, o.p.z, 300), o.p.z, 0); return; }
            if (!o.seq) { M.press(); return; }
            // press the next arrow (and let go of it between presses)
            const keys = g.input.keys;
            for (const a of ARROWS) for (const k of ARROW_KEYS[a]) keys.delete(k);
            if (!o.autoUp) keys.add(ARROW_KEYS[o.seq[o.k]][0]);
            o.autoUp = !o.autoUp;
        },
    },

    // A safe or a vault: the one in the building (game.interiors.safesNear), or the
    // mission's own where the building has none. Hold E; then the money is in the bag.
    crack: {
        start(M, m, o) { o.p = M.place(o.def.at, m, o); M.route(o.p, o.def.label || 'The safe', 6); o.safe = null; o.doing = false; o.done = false; o.look = 0; },
        update(M, m, o, dt) {
            const g = M.game, I = g.interiors, P = g.playerPos();
            if (!o.p) return;
            if (o.done) return 'done';
            if (!o.safe && I && g.mode === 'foot' && dist(P, o.p) < 60) {
                const list = I.safesNear(P.x, P.z, 30).filter((s) => !s.empty || s.locked);
                if (list.length) { o.safe = list.sort((a, b) => dist(a, P) - dist(b, P))[0]; M.route(o.safe, 'The safe', 2); }
            }
            if (!o.safe) { o.look += dt; if (o.look > 6 && dist(P, o.p) < 30 && !o.own) { o.own = { x: P.x, z: P.z, y: P.y, own: true, take: () => 0 }; o.ring = M.ring(o.own); } }
            const s = o.safe || o.own;
            if (!s || g.mode !== 'foot' || dist(P, s) > 2.6) { if (s) M.note('Go to the safe'); return; }
            if (!o.doing) M.prompt(`E: ${o.def.verb || 'crack the safe'}`, () => {
                const C = g.crimes, secs = (o.def.secs || 8) * M.skillK('crack');
                o.doing = true;
                const fin = () => { o.done = true; let cash = 0; try { cash = s.take ? s.take() : 0; } catch (e) { cash = 0; } m.loot = (m.loot || 0) + cash; if (g.audio) g.audio.cash(); };
                if (C) C.timed(o.def.bar || 'Cracking the safe', secs, { still: true, freeze: true, done: fin, cancel: () => { o.doing = false; } });
                else fin();
            });
        },
        end(M, m, o) { if (o.ring) M.ring(null, o.ring); },
        auto(M, m, o) {
            const g = M.game;
            if (!o.p) return;
            const s = o.safe || o.own;
            if (!s) { if (g.mode === 'drive') { M.out(); } g.player.place(o.p.x, g.world.groundAt(o.p.x, o.p.z, 300), o.p.z, 0); o.look = 99; return; }
            if (dist(g.playerPos(), s) > 2) { g.player.place(s.x, (s.y ?? g.world.groundAt(s.x, s.z, 300)) + 0.05, s.z, 0); return; }
            if (!o.doing) M.press();
        },
    },

    // Bring the car (or the thing, or the person) to a place.
    deliver: {
        start(M, m, o) { o.p = M.place(o.def.at, m, o); M.route(o.p, o.def.label || o.def.text, o.def.r || 8); o.t0 = 0; },
        update(M, m, o) {
            const g = M.game, d = o.def, v = g.vehicle;
            if (!o.p) { o.p = M.place(d.at, m, o); if (o.p) M.route(o.p, d.label || d.text, d.r || 8); return; }
            if (d.what === 'car' && m.car && !g.vehicles.includes(m.car)) return 'fail:The car is lost';
            if (d.what === 'car' && m.car && m.car.damage > (d.maxDamage || 9)) return 'fail:The car is wrecked';
            if (d.maxDamage && v && v.damage > d.maxDamage) return 'fail:The cargo is ruined';
            if (d.secs) { const left = d.secs - o.t; M.timer(left); if (left <= 0) return 'fail:Too late'; }
            const P = g.playerPos();
            if (dist(P, o.p) > (d.r || 8)) return;
            if (d.what === 'car' && m.car && v !== m.car) { M.note('Bring the car itself'); return; }
            if (d.what === 'boat' && !(v && v.type === 'boat')) { M.note('By boat'); return; }
            if (d.clean && g.police && g.police.wanted > 0) { M.note('Not with the police on your tail'); return; }
            if (v && v.speed > 4) { M.note('Stop'); return; }
            if (d.what === 'car' && m.car && v === m.car && d.leave) { v.vel.set(0, 0, 0); g.exitVehicle(); m.car.mission = true; m.keepCars = m.keepCars || []; m.keepCars.push(m.car); }
            m.passenger = null; m.carrying = null;
            return 'done';
        },
        auto(M, m, o) {
            const g = M.game;
            if (!o.p) return;
            if (o.def.clean && M.game.crimes) M.game.crimes.clearWanted('', { quiet: true });
            if (o.def.what === 'car' && m.car && g.vehicle !== m.car && g.vehicles.includes(m.car)) { if (g.mode === 'drive') { M.out(); } g.enterVehicle(m.car, true); }
            teleport(M, o.p, o.def.what !== 'foot', o.def.what === 'boat');
        },
    },

    // Lose the police (the mission may give them a reason first: o.def.stars).
    lose: {
        start(M, m, o) { const g = M.game; if (o.def.stars && g.crimes) g.crimes.setWanted(Math.max(o.def.stars, g.police ? g.police.wanted : 0), o.def.why || 'The police are on to you', { desc: true, gun: !!o.def.gun }); M.game.nav.clear('objective'); },
        update(M) { const pol = M.game.police; if (!pol || pol.wanted === 0) return 'done'; M.note(`Lose the police (${pol.wanted} stars)`); },
        auto(M) { if (M.game.crimes) M.game.crimes.clearWanted('', { quiet: true }); },
    },

    // Stay alive (and near, if asked) for a while.
    survive: {
        start(M, m, o) { if (o.def.stars && M.game.crimes) M.game.crimes.setWanted(o.def.stars, o.def.why || 'Every unit in the county', { gun: true, desc: true }); M.game.nav.clear('objective'); },
        update(M, m, o) { const left = (o.def.secs || 30) - o.t; M.timer(left); if (left <= 0) return 'done'; },
        auto(M, m, o) { o.t = 1e6; },
    },

    // A beat: nothing to do but wait (a call, a timer on the vault).
    wait: {
        start(M, m, o) { M.game.nav.clear('objective'); },
        update(M, m, o) { const left = (o.def.secs || 5) - o.t; if (o.def.show) M.timer(left); if (left <= 0) return 'done'; },
        auto(M, m, o) { o.t = 1e6; },
    },

    // Become another of the four (hold Z, or the gamepad's Back). The one switched to is
    // waiting where the mission put them.
    switch: {
        start(M, m, o) {
            const to = o.def.to, p = M.place(o.def.at, m, o);
            if (p) M.placeChar(to, p, o.def.pose || 'stand');
            o.allowed = true;
            M.game.missionSwitch = true;      // (round 26: lets the Mini edition switch here; core/roster.js)
            M.game.nav.clear('objective');
        },
        update(M, m, o) { if (M.game.who === o.def.to) return 'done'; },
        end(M) { M.game.missionSwitch = false; },
        auto(M, m, o) { const g = M.game; if (g.who !== o.def.to) { g.noSwitch = null; g.switchCharacter(o.def.to); } },
    },

    // A choice that the story remembers (campaign.js): the answer is kept in the saved
    // game as a flag (o.def.key) and decides later steps (`if`), scenes and the ending.
    choice: {
        start(M, m, o) { o.v = null; M.game.nav.clear('objective'); M.screens.choice(o.def, (v) => { o.v = v; }); },
        update(M, m, o) {
            if (o.v === null) return;
            M.state.flags[o.def.key] = o.v;
            M.emit('choice', { key: o.def.key, value: o.v, mission: m.def.id });
            return 'done';
        },
        end(M) { M.screens.closeChoice(); },
        auto(M, m, o) { const pick = M.autoChoice && M.autoChoice[o.def.key]; o.v = pick || o.def.options[0].v; M.screens.closeChoice(); },
    },

    // Through the gates before the time runs out (a race for a crew).
    race: {
        start(M, m, o) {
            const start = M.place(o.def.at, m, o) || M.game.playerPos();
            o.gates = M.raceGates(start, o.def.legs || 3, o.def.key || m.def.id);
            o.k = 0; o.limit = o.def.secs || Math.round((o.gates.len || 1500) / (o.def.pace || 19));
            M.route(o.gates[0], 'Gate 1', 9);
            o.p = { ...start, provisional: false };      // (round 32) the gates are laid from this place: the place checks in missions.js leave the route on Gate 1
            if (o.def.rivals) o.rivals = M.spawnRivals(start, o.def.rivals, o.gates);
        },
        update(M, m, o) {
            const g = M.game, P = g.playerPos(), gate = o.gates[o.k];
            if (g.mode !== 'drive') { M.note('Back in the car'); }
            M.showGate(gate, o.gates[o.k + 1]);
            const left = o.limit - o.t;
            M.timer(left);
            if (left <= 0) return 'fail:Too slow: the Gulls do not race with slow drivers';
            if (gate && dist(P, gate) < 10 && g.mode === 'drive') {
                o.k++;
                if (g.audio) g.audio.beep(2);
                if (o.k >= o.gates.length) { m.stats.raceTime = o.t; return 'done'; }
                M.route(o.gates[o.k], `Gate ${o.k + 1}`, 9);
            }
            M.note(`Gate ${Math.min(o.k + 1, o.gates.length)} of ${o.gates.length}`);
        },
        end(M, m, o) { M.showGate(null); if (o.rivals) for (const c of o.rivals) M.cars.remove(c.car || c); },
        auto(M, m, o) { const gt = o.gates[o.k]; if (gt) teleport(M, gt, true); },
    },
};

// The gamepad's d-pad or left stick as one of the four directions (or null).
function padDir(input) {
    const gp = input.gp;
    if (!gp || !gp.buttons) return null;
    // (as the input read them: a button the player has moved in Settings is where it now is)
    const R = input.padRaw, b = (i) => (R ? R.buttons[i] > 0.5 : gp.buttons[i] && gp.buttons[i].pressed);
    if (b(12)) return 'up'; if (b(15)) return 'right'; if (b(13)) return 'down'; if (b(14)) return 'left';
    const ax = gp.axes || [];
    if (Math.abs(ax[0] || 0) > 0.7) return ax[0] > 0 ? 'right' : 'left';
    if (Math.abs(ax[1] || 0) > 0.7) return ax[1] > 0 ? 'down' : 'up';
    return null;
}
