// The kinds of objective of the grand heists (round 23f), added to missions/steps.js STEPS in the same shape (start,
// update -> 'done' | 'fail:<why>', end, auto for the tests). The grand system (game.grand, index.js) holds the hall,
// the crowd, the teams and the air team; these steps tell it what each moment needs.
//
//   gather   the hall goes up by the target; all twenty-four turn up (this city's three others are there; the twenty
//            from the other cities drive in from the airport in five cars and walk to their teams); the teams are shown
//   ghack    the tech team's lead at the control box: the hack (the missions' own arrows); the cameras and lasers go off
//   gprize   the inside team's lead at the case: hold E while the camera goes round: the prize is lifted; the alarm
//   ghold    the muscle's lead holds the doors for a while (stay by them) while the other teams load up
//   gsplit   the wheels team's lead into the getaway car; the other teams leave in their own cars in all directions and
//            the air team lifts off: the police split up too
//   gfinale  everyone meets at the rendezvous: the whole crew there, a cheer, the take shared out between twenty-four

import { STEPS } from '../missions/steps.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const teleport = (M, p, inCar) => {
    const g = M.game;
    if (inCar && g.mode === 'drive' && g.vehicle) { const k = M.where.kerb(p.x, p.z, 'lane', 120) || p; g.vehicle.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw || 0); g.vehicle.vel.set(0, 0, 0); return; }
    if (g.mode === 'drive') M.out();
    g.player.place(p.x, g.world.groundAt(p.x, p.z, 300), p.z, 0);
};

export const GRAND_STEPS = {
    // ------------------------------------------------------------------ everyone turns up
    gather: {
        start(M, m, o) {
            const G = M.grand;
            G.setUp(m);
            o.arrivals = G.arrive(m);
            o.lines = G.lines(m, 'start').slice();
            o.sayT = 1.2;
            o.p = m.points.hallDoor || m.points.target;
            M.route(o.p, 'The hall', 12);
            M.game.ui.big(m.def.name.toUpperCase(), 3);
            M.game.ui.toast('The whole crew is coming: all twenty-four', { kind: 'mission', key: 'crew', secs: 3 });
        },
        update(M, m, o, dt) {
            const G = M.grand, g = M.game;
            let left = 0;
            for (const a of o.arrivals) {
                if (a.done) continue;
                left++;
                if (!a.car) { if (o.t > 6) G.land(m, a); continue; }
                if (!g.vehicles.includes(a.car)) { G.land(m, a); continue; }
                const c = a.car.group.position, v = Math.abs(a.car.forwardSpeed ? a.car.forwardSpeed() : 0);
                if ((dist(c, a.to) < 16 && v < 2.5) || (a.car.ai && a.car.ai.arrived && dist(c, a.to) < 30) || o.t > 12) G.land(m, a);
            }
            o.sayT -= dt;
            if (o.sayT <= 0 && o.lines.length && left < o.arrivals.length) { const [who, text] = o.lines.shift(); G.sayAs(m, who, text); o.sayT = 2.2; }
            M.panelExtra(G.card(m));
            const here = G.hereCount(m);
            M.note(left ? `Arriving: ${here} of 24 here` : 'All twenty-four are here');
            if (!left && !o.lines.length && o.sayT < 0.4) { o.end = (o.end || 0) + dt; if (o.end > 1.2) return 'done'; }
        },
        end(M) { M.panelExtra(''); },
        auto(M, m, o) { for (const a of o.arrivals) if (!a.done) M.grand.land(m, a); M.grand.crowd.settle(); o.lines.length = 0; o.sayT = 0; o.end = 9; },
    },

    // ------------------------------------------------------------------ the tech team's hack
    ghack: {
        start(M, m, o) { M.grand.stage(m, 'hack'); STEPS.hack.start(M, m, o); },
        update(M, m, o, dt) {
            const r = STEPS.hack.update(M, m, o, dt);
            if (r === 'done') { const hall = M.grand.hallOf(m); if (hall) hall.lasersOff(); M.game.ui.toast('Cameras looped, lasers off: the inside team can go in', { kind: 'good', key: 'grand', secs: 3 }); M.grand.sayAs(m, 'tech', 'We are in their system. They are watching yesterday.'); }
            return r;
        },
        end(M, m, o) { STEPS.hack.end(M, m, o); },
        auto(M, m, o) { STEPS.hack.auto(M, m, o); },
    },

    // ------------------------------------------------------------------ the big moment
    gprize: {
        start(M, m, o) {
            const G = M.grand, hall = G.hallOf(m);
            G.stage(m, 'inside');
            if (hall) hall.lasersOff();
            o.p = m.points.hallCase || m.points.target;
            o.ring = M.ring(o.p);
            M.route(o.p, o.def.label || 'The prize', 2);
            o.doing = false; o.done = false; o.cine = false;
        },
        update(M, m, o, dt) {
            const g = M.game, G = M.grand, P = g.playerPos();
            if (o.done) {
                o.after = (o.after || 0) + dt;
                if (o.cine) M.cinemaCam(m.points.hallPrize || o.p, m.t);
                if (o.after > 2.2 || M.skip()) return 'done';
                return;
            }
            if (o.doing && o.cine) M.cinemaCam(m.points.hallPrize || o.p, m.t);
            if (g.mode !== 'foot' || dist(P, o.p) > 2.6) { M.note(`Into the hall, to ${G.def(m).object}`); return; }
            if (!o.doing) M.prompt(`E: lift ${G.def(m).object}`, () => {
                const C = g.crimes;
                o.doing = true;
                if (!M.autoCam) { M.cinema(true, m.points.hallPrize || o.p); o.cine = true; }
                const fin = () => { o.doing = false; o.done = true; G.prizeTaken(m); };
                if (C) C.timed(G.def(m).prize === 'press' || G.def(m).prize === 'gold' ? 'Loading the dollies' : 'Lifting it out of the case', o.def.secs || 8, { still: true, freeze: true, done: fin, cancel: () => { o.doing = false; if (o.cine) { M.cinema(false); o.cine = false; } } });
                else fin();
            });
        },
        end(M, m, o) { if (o.ring) M.ring(null, o.ring); if (o.cine) M.cinema(false); },
        auto(M, m, o) {
            const g = M.game;
            if (o.done) { o.after = 99; return; }
            if (dist(g.playerPos(), o.p) > 2 || g.mode !== 'foot') { teleport(M, o.p); return; }
            if (!o.doing) M.press();
        },
    },

    // ------------------------------------------------------------------ the muscle hold the doors
    ghold: {
        start(M, m, o) {
            const g = M.game, G = M.grand;
            G.stage(m, 'hold');
            o.p = m.points.hallDoor || m.points.target;
            M.route(o.p, 'The doors', 8);
            if (g.crimes) g.crimes.setWanted(Math.max(3, g.police ? g.police.wanted : 0), `${G.def(m).object} was taken`, { desc: false });
            G.sayAs(m, 'muscle', 'Doors are ours. Everybody load up, nice and quick.');
        },
        update(M, m, o) {
            const g = M.game, P = g.playerPos(), left = (o.def.secs || 25) - o.t;
            M.timer(left);
            if (dist(P, o.p) > 45) return 'fail:You left the doors: the others were caught loading up';
            M.note(dist(P, o.p) > 12 ? 'Back to the doors' : 'Hold the doors: the police are coming, the others are loading');
            if (left <= 0) return 'done';
        },
        auto(M, m, o) { teleport(M, o.p); o.t = 1e6; },
    },

    // ------------------------------------------------------------------ everyone splits up
    gsplit: {
        start(M, m, o) {
            const g = M.game, G = M.grand, def = G.def(m);
            const k = M.where.kerb((m.points.carPt || m.points.target).x, (m.points.carPt || m.points.target).z, 'kerb', 80) || m.points.carPt || m.points.target;
            o.p = { x: k.x, z: k.z };
            M.cars.spawn({ kind: def.car || 'super', paint: 0x14161c, mode: 'park' }, k.x, k.z, k.yaw || 0, (car) => { o.car = car; car.mission = 'grand'; });
            M.route(o.p, 'Getaway car', 6);
            G.stage(m, 'split');
        },
        update(M, m, o) {
            const g = M.game, G = M.grand;
            if (o.car && !g.vehicles.includes(o.car)) return 'fail:The getaway car is gone';
            if (!o.car || g.vehicle !== o.car) { M.note('Into the getaway car'); return; }
            m.car = o.car;
            const C = g.crimes;
            if (C) {
                C.setWanted(Math.max(4, g.police ? g.police.wanted : 0), `${G.def(m).object} was stolen`, { desc: true });
                if (C.response) { try { C.response.setRoadBlocks('on'); C.response.setHelicopter('on'); } catch (e) { /* older crime code */ } }
            }
            G.scatter(m);
            G.queue(m, G.lines(m, 'split'));
            return 'done';
        },
        auto(M, m, o) {
            const g = M.game;
            if (!o.car) return;
            const c = o.car.group.position;
            if (g.mode === 'drive') M.out();
            g.player.place(c.x + 3, g.world.groundAt(c.x + 3, c.z), c.z, 0);
            g.enterVehicle(o.car, true);
        },
    },

    // ------------------------------------------------------------------ the rendezvous
    gfinale: {
        start(M, m, o) {
            o.p = M.place(o.def.at, m, o);
            if (o.p) M.route(o.p, o.def.label || 'The rendezvous', o.def.r || 14);
            o.ready = false; o.scene = 0;
        },
        update(M, m, o, dt) {
            const g = M.game, G = M.grand, P = g.playerPos();
            if (!o.p) { o.p = M.place(o.def.at, m, o); if (o.p) M.route(o.p, o.def.label || 'The rendezvous', 14); return; }
            const d = dist(P, o.p);
            if (!o.ready && d < 160) { o.ready = true; G.stage(m, 'finale', o.p); }
            if (o.scene > 0) {
                o.scene += dt;
                M.cinemaCam(o.p, m.t);
                if (o.scene > 1 && o.lines.length && (o.sayT -= dt) <= 0) { const [who, text] = o.lines.shift(); G.sayAs(m, who, text); o.sayT = 2.4; }
                if ((o.scene > 7 && !o.lines.length) || o.scene > 16 || (o.scene > 1.5 && M.skip())) return 'done';
                return;
            }
            if (d > (o.def.r || 14)) return;
            if (g.police && g.police.wanted > 0) { M.note('Not with the police on your tail'); return; }
            if (g.mode === 'drive' && g.vehicle && g.vehicle.speed > 4) { M.note('Stop'); return; }
            o.scene = 0.01; o.lines = G.lines(m, 'end').slice(); o.sayT = 0.5;
            if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); }
            M.cinema(true, o.p);
            G.cheer(m);
            g.ui.big('ALL TWENTY-FOUR', 3);
        },
        end(M) { M.cinema(false); },
        auto(M, m, o) {
            if (!o.p) return;
            if (o.scene > 0) { o.scene = 99; o.lines.length = 0; return; }
            if (M.game.crimes) M.game.crimes.clearWanted('', { quiet: true });
            teleport(M, o.p, true);
            if (M.game.vehicle) M.game.vehicle.vel.set(0, 0, 0);
        },
    },
};
