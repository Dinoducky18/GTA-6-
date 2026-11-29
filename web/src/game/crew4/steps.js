// The kinds of objective of "The Four" (added to missions/steps.js STEPS, same shape:
// start, update -> 'done' | 'fail:<why>', end, auto for the tests). Every step is written
// for the four roles, not for the player: a step waits on whoever has the role (the
// player, or the AI), so the job works whichever character the player plays and however
// often the player switches.
//
//   meet      the four meet at the safehouse (a scene in their own voices: voice.js MEETING)
//   brief4    the short briefing before a job, all four there
//   crewup    the AI crew joins the player; the getaway car at the kerb; all aboard
//   ride      to the target (the driver drives: the player, or the AI with the player aboard)
//   stack     out of the car, the crew stacks at the door (two each side), then the breach
//   breach    the room: hostages down, the guards dealt with (shot when loud, tied when quiet)
//   vault4    the hacker opens the vault (a timed task the others defend); police waves
//   bags4     the inside lead bags the cash, whoever is free carries; heavy bags slow
//   hold4     (loud) hold the doors against the waves, the tactical team, the roof
//   regroup   the driver brings the car (to a new pick-up if the police are close); all aboard
//   ambush    (the truck) the armoured truck stops at the lights, its guards get out
//   escape4   to the switch car (two stars fewer), lose the police, the drop

import { MEETING, BRIEF } from './voice.js';
import { GETAWAY_CARS } from '../heists/data.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// One of the four standing in a scene, in their own clothes (the missions' Extras, with
// the character's own look): turns to the player, talks with hands and face when speaking.
function stander(M, look, x, z, yaw) {
    const g = M.game;
    if (!g.people) return null;
    const a = g.people.actor(look || g.people.lookAt(x, z));
    const e = { a, x, z, yaw, act: 'listen', gone: false, talking: 0, tag: 'four' };
    a.update = (dt) => {
        const fig = a.fig;
        if (e.gone) { fig.visible = false; return; }
        fig.visible = true; fig.detail = 1; fig.parent = null;
        fig.pos.set(e.x, g.world.groundAt(e.x, e.z, 500), e.z);
        const P = g.playerPos();
        if (e.talking > 0) e.talking -= dt;
        const talk = e.talking > 0;
        fig.yaw = Math.atan2(P.x - e.x, P.z - e.z);
        a.anim.play('stand', {}, 0.3);
        a.anim.playUpperBody(talk ? 'talk' : 'listen');
        if (a.anim.playFace && talk !== e.faced) { e.faced = talk; a.anim.playFace(talk ? 'talk' : 'neutral'); }
    };
    M.extras.list.push(e);
    return e;
}

// a scene of lines [character, text], with all four standing round the speaker
const scene = {
    start(M, m, o, lines) {
        const g = M.game, F = M.four, P = g.playerPos(), R = g.roster;
        o.lines = lines; o.k = -1; o.lineT = 0;
        if (g.mode === 'drive') M.out();
        o.extras = {};
        const yaw0 = g.mode === 'foot' ? g.player.yaw : 0;
        let k = 0;
        for (let i = 0; i < 4; i++) {
            if (i === g.who) continue;
            const a = yaw0 + 0.9 + k++ * 1.5, x = P.x + Math.sin(a) * 2.3, z = P.z + Math.cos(a) * 2.3;
            const mate = F.squad.mateOf(i);
            if (mate) { mate.x = x; mate.z = z; mate.y = g.world.groundAt(x, z, P.y + 2); mate.yaw = Math.atan2(P.x - x, P.z - z); mate.goal = null; continue; }
            o.extras[i] = stander(M, R ? R.lookOf(R.chars[i]) : null, x, z, Math.atan2(P.x - x, P.z - z));
        }
        M.cinema(true, { x: P.x, z: P.z });
        F.sceneOn = true;
        // (the scene's place, with a route to it: the missions' list and tests ask every first objective for one)
        // (pointing at the job's target, the next place to go; else a little way off)
        const t = m.points.target;
        o.p = t ? { x: t.x, z: t.z } : { x: P.x + 12, z: P.z };
        M.route(o.p, t ? (F.def(m).bank || 'The job') : 'The job', 6);
    },
    update(M, m, o, dt) {
        const g = M.game;
        o.lineT += dt;
        M.cinemaCam(M.cine && M.cine.focus, m.t);
        if (o.k < 0 || ((!M.talking() && o.lineT > 1.4) || M.skip() || o.lineT > 9)) {
            o.k++;
            o.lineT = 0;
            if (o.k >= o.lines.length) return 'done';
            const [who, text] = o.lines[o.k];
            M.say(who === g.who ? 'me' : who, text, 3.4);
            const e = o.extras[who];
            if (M.cine) {
                M.cine.speaker = who === g.who ? 'player' : e || null;
                if (e) { e.talking = 3; m.giverExtra = e; } else m.giverExtra = null;
            }
        }
    },
    end(M, m, o) { for (const e of Object.values(o.extras || {})) if (e) e.gone = true; m.giverExtra = null; M.four.sceneOn = false; },
    auto(M, m, o) { o.k = o.lines.length; o.lineT = 99; },
};

export const FOUR_STEPS = {
    meet: {
        start(M, m, o) { scene.start(M, m, o, MEETING); },
        update(M, m, o, dt) { const r = scene.update(M, m, o, dt); if (r === 'done') M.game.ui.toast('The plan is on the board: who does what, quiet or loud', { kind: 'mission', key: 'four', secs: 3 }); return r; },
        end(M, m, o) { scene.end(M, m, o); },
        auto(M, m, o) { scene.auto(M, m, o); },
    },
    brief4: {
        start(M, m, o) { scene.start(M, m, o, BRIEF[o.def.brief] || o.def.lines || []); },
        update(M, m, o, dt) { return scene.update(M, m, o, dt); },
        end(M, m, o) { scene.end(M, m, o); },
        auto(M, m, o) { scene.auto(M, m, o); },
    },

    // ------------------------------------------------------------------ the crew and the car
    crewup: {
        start(M, m, o) {
            const g = M.game, F = M.four;
            F.ensureSquad(m);
            const P = g.playerPos();
            const k = M.where.kerb(P.x + 5, P.z + 5, 'kerb', 120) || { x: P.x + 5, z: P.z + 5, yaw: 0 };
            o.p = { x: k.x, z: k.z };
            F.carAt(m, k, (car) => { o.car = car; });
            M.route(o.p, 'The car', 6);
        },
        update(M, m, o) {
            const g = M.game, F = M.four, S = F.squad;
            const car = F.getaway.car;
            if (!car) return;
            S.carAt = { x: car.group.position.x, z: car.group.position.z };
            // the AI walk to the car and get in; the player gets in with F
            for (const mt of S.mates) if (!mt.car && !mt.down && !mt.out) mt.task = { kind: 'goto', x: car.group.position.x + 1.5, z: car.group.position.z };
            F.boardNear(car, 3.2);
            const inCar = g.vehicle === car;
            if (!inCar) { M.note(F.playerDrives() ? 'Get in and drive (F)' : 'Get in (F): the driver takes the wheel'); return; }
            const left = S.mates.filter((x) => !x.car && !x.out).length;
            if (left) { M.note(`Waiting for ${left} more`); return; }
            return 'done';
        },
        auto(M, m, o) { const F = M.four; if (F.getaway.car) F.allAboard(F.getaway.car); },
    },
    ride: {
        start(M, m, o) {
            const g = M.game, F = M.four;
            o.p = M.place(o.def.at, m, o) || m.points.target;
            if (!o.p) return;
            const k = M.where.kerb(o.p.x, o.p.z, 'kerb', 120) || o.p;
            o.drop = { x: k.x, z: k.z };
            M.route(o.drop, o.def.label || 'Target', 20);
            F.getaway.mode = 'move';
            if (!F.playerDrives()) { F.getaway.plan(o.drop.x, o.drop.z, 'target'); F.say('driver', 'driveGo'); }
        },
        update(M, m, o) {
            const g = M.game, F = M.four, car = F.getaway.car;
            if (!o.p) { o.p = M.place(o.def.at, m, o) || m.points.target; return; }
            if (!car) return 'fail:The car is gone';
            if (g.vehicle !== car) { M.note('Back in the car (F)'); return; }
            F.getaway.aiDrives = !F.playerDrives();
            const c = car.group.position, v = Math.abs(car.forwardSpeed ? car.forwardSpeed() : car.speed);
            if (dist(c, o.drop) < 28 && v < 3) return 'done';
            M.note(F.playerDrives() ? 'Drive to the target' : 'Your driver is taking you there (switch to the driver to drive yourself)');
        },
        auto(M, m, o) {
            const g = M.game, F = M.four, car = F.getaway.car;
            if (!car || !o.drop) return;
            const k = M.where.kerb(o.drop.x, o.drop.z, 'lane', 80) || o.drop;
            car.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw || 0); car.vel.set(0, 0, 0);
        },
    },

    // ------------------------------------------------------------------ the door
    stack: {
        start(M, m, o) {
            const g = M.game, F = M.four, S = F.squad;
            const site = F.siteOf(m);
            o.site = site;
            // everyone out but the driver; the car waits with the engine running
            F.unload(m);
            F.getaway.mode = 'wait'; F.getaway.aiDrives = false;
            // the slots: gunman and inside lead on the near side, the hacker behind
            o.slots = { gunman: site.slots[0], inside: site.slots[1], hacker: site.slots[2] };
            for (const role of ['gunman', 'inside', 'hacker']) {
                const h = S.holder(role), s = o.slots[role];
                if (h && h !== 'player') h.task = { kind: 'stack', x: s.x, z: s.z, yaw: s.yaw };
            }
            o.mine = ['gunman', 'inside', 'hacker'].find((r) => S.holder(r) === 'player');
            if (o.mine) { o.ring = M.ring(o.slots[o.mine]); M.route(o.slots[o.mine], 'Your place at the door', 2); }
            else M.route(site.D, 'The bank', 6);
            o.saidT = 0;
        },
        update(M, m, o, dt) {
            const g = M.game, F = M.four, S = F.squad, P = g.playerPos();
            const set = ['gunman', 'inside', 'hacker'].filter((r) => { const h = S.holder(r); return h && h !== 'player' && !h.out; });
            const ready = set.filter((r) => S.holder(r).stacked).length;
            if (ready === set.length && !o.said) { o.said = true; const h = S.holder(set[0]); if (h) S.say(h, 'stacked', 2); }
            if (o.mine) {
                const at = dist(P, o.slots[o.mine]) < 1.6 || dist(P, o.site.D) < 3;
                if (ready < set.length) { M.note(`The crew is stacking up: ${ready} of ${set.length} set`); return; }
                if (!at) { M.note('To your place at the door'); return; }
                M.prompt('E: breach', () => { o.go = true; });
                if (o.go) return 'done';
                return;
            }
            // the player is the driver (or elsewhere): the crew goes in by itself once set
            if (ready === set.length) { o.saidT += dt; if (o.saidT > 1.5) return 'done'; }
            M.note(`The crew is stacking up at the door: ${ready} of ${set.length} set`);
        },
        end(M, m, o) { if (o.ring) M.ring(null, o.ring); },
        auto(M, m, o) {
            const g = M.game, F = M.four, S = F.squad;
            for (const role of ['gunman', 'inside', 'hacker']) { const h = S.holder(role), s = o.slots[role]; if (h && h !== 'player') { h.x = s.x; h.z = s.z; h.y = g.world.groundAt(s.x, s.z, h.y + 2); h.stacked = true; h.goal = null; } }
            if (o.mine) { const s = o.slots[o.mine]; if (g.mode === 'drive') M.out(); g.player.place(s.x, g.world.groundAt(s.x, s.z, 300), s.z, s.yaw); }
            o.go = true; o.saidT = 9;
            M.press();
        },
    },
    breach: {
        start(M, m, o) {
            const g = M.game, F = M.four, S = F.squad, site = F.siteOf(m), h = F.def(m);
            const loud = m.approach === 'loud';
            const lead = S.holder('inside');
            if (lead) S.say(lead === 'player' ? S.anyMate() : lead, 'breach', 3);
            // the room: hostages and tellers
            const n = (h.hostages || {})[loud ? 'loud' : 'quiet'] || 0;
            if (n) F.crowd.begin({ x: site.L.x, y: site.L.y, z: site.L.z, counter: site.counter || site.V, tx: site.tx, tz: site.tz }, Math.min(8, n), Math.min(2, Math.ceil(n / 3)), { tier: h.tier });
            F.crowd.onFail = (kind) => F.alarmed(m, kind === 'alarm' ? 'A teller pressed the alarm' : 'A hostage got out');
            // crowd control takes the room; the hacker and the lead go in
            const gm = S.holder('gunman');
            // CREW AI (round 12): inside a walk-in bank the post is moved 1.2 m further from the street door,
            // so the guard does not stand in the way of the bag carriers through the doorway
            let G0 = site.G;
            if (site.bank && site.bank.at) { const Dw = site.bank.at([site.bank.L.ud, 1.0]), dx = site.G.x - Dw.x, dz = site.G.z - Dw.z, l = Math.hypot(dx, dz) || 1; G0 = { x: site.G.x + dx / l * 1.2, z: site.G.z + dz / l * 1.2 }; }
            if (gm && gm !== 'player') gm.task = { kind: 'guard', x: G0.x, z: G0.z, watchYaw: Math.atan2(site.L.x - G0.x, site.L.z - G0.z) };
            for (const r of ['inside', 'hacker']) { const x = S.holder(r); if (x && x !== 'player') x.task = { kind: 'goto', x: site.L.x + site.tx * (r === 'inside' ? 2 : -2), z: site.L.z + site.tz * (r === 'inside' ? 2 : -2) }; }
            if (gm !== 'player' && n) { if (gm) S.say(gm, 'crowd', 3); }
            // the guards
            const ng = (h.guards || {})[loud ? 'loud' : 'quiet'] || 0;
            o.guards = [];
            for (let k = 0; k < ng; k++) {
                // (in a walk-in bank the guards stand at their posts inside: site.guardAt, world/interiors/banks.js)
                const q = site.guardAt ? site.guardAt(k) : site.at((k % 2 ? 1 : -1) * (4.5 + k), 2.5 + k * 1.5), x = q.x, z = q.z;
                const f = F.foes.add('guard', x, z, { hold: !loud, yaw: Math.atan2(site.L.x - x, site.L.z - z) });
                if (f) { f.passive = !loud; o.guards.push(f); }
            }
            if (loud) { if (g.crimes) g.crimes.setWanted(Math.max(2, g.police ? g.police.wanted : 0), `${h.bank} is being robbed`, { desc: true, gun: true }); S.quiet = false; S.wentLoud = true; }
            else S.quiet = true;
            o.tied = 0;
            M.route(site.L, 'The room', 4);
        },
        update(M, m, o, dt) {
            const g = M.game, F = M.four, S = F.squad, P = g.playerPos();
            const loud = m.approach === 'loud';
            if (loud) {
                for (const f of o.guards) if (f.passive) { f.passive = false; f.hold = false; }
                // SBS round 12b (owner's decision): the crew pushes in through the street door and clears the
                // rooms as a team (also when a quiet job goes loud here); with no walk-in bank (a painted
                // building), the same drill on the forecourt in front of the door
                const site = F.siteOf(m);
                if (!o.clear) this.startClear(M, m, o, site);
                const left = o.guards.filter((f) => f.alive).length;
                if (left) { M.note(`Guards: ${left} left`); return; }
                return 'done';
            }
            // quiet: the inside lead ties up each guard (the player with E, the AI by walking up)
            const g1 = o.guards.find((f) => f.alive && !f.tied);
            if (!g1) return 'done';
            const lead = S.holder('inside');
            if (lead === 'player') {
                if (dist(P, g1) < 2.2 && g.mode === 'foot') M.prompt('E: tie up the guard', () => { o.tying = g1; });
                else M.note('Tie up the guard (walk up to him)');
                if (o.tying === g1) { o.tieT = (o.tieT || 0) + dt; M.note('Tying up the guard...'); if (o.tieT > 2.5) this.tie(F, g1, o); }
                return;
            }
            if (lead && !lead.down && !lead.out) {
                lead.task = { kind: 'goto', x: g1.x + 0.7, z: g1.z + 0.5 };
                if (dist(lead, g1) < 1.5) { o.tieT = (o.tieT || 0) + dt; lead.crouch = true; if (o.tieT > 2.5) this.tie(F, g1, o); }
            }
            M.note('The inside lead is tying up the guard');
        },
        // The AI's room clearing (crew4/squad.js, task 'clear'): they enter one after another, a second apart,
        // each to a corner of the lobby covering a different angle, then after any guard still standing
        // (wherever in the ground floor), then to their posts: the gunman by the street door watching the
        // hostages, the others in the lobby.
        startClear(M, m, o, site) {
            const g = M.game, F = M.four, S = F.squad, B = site.bank;
            const set = ['gunman', 'inside', 'hacker'].map((r) => [r, S.holder(r)]).filter(([, h]) => h && h !== 'player' && !h.out && !h.car);
            o.clear = { t: 0, n: set.length, inside: !!B };
            let angles, yaws, entryAt, postAt, side;
            // (the gunman's guard post as breach.start set it: inside a bank, moved out of the bag carriers' doorway)
            const gh = S.holder('gunman'), gp = gh && gh !== 'player' ? (gh.task && gh.task.kind === 'guard' ? { x: gh.task.x, z: gh.task.z } : site.G) : null;
            if (B) {
                const L = B.L;
                const cl = (u) => Math.max(L.uO + 0.9, Math.min(L.uR - 0.9, u));
                side = L.ud + 3 < L.uR - 0.9 ? 1 : -1;          // (the wider side of the door first)
                const deep = Math.min(L.vC - 1.6, 3.4);
                angles = [[cl(L.ud + side * 3.0), Math.min(2.2, deep)], [cl(L.ud - side * 3.0), Math.min(2.4, deep)], [cl(L.ud + side * 0.8), deep]].map((q) => B.at(q));
                const inYaw = Math.atan2(B.n.x, B.n.z);
                yaws = [inYaw - side * 0.9, inYaw + side * 0.9, inYaw];
                entryAt = B.at([L.ud, 1.4]);
                postAt = (i) => B.at([cl(L.ud + (i === 1 ? -side : side) * 2.2), Math.min(deep, 2.8)]);
            } else {
                // (the forecourt: out from the door's wall, n pointing to the street)
                side = 1;
                const d = Math.max(2.6, site.depth || 6);
                angles = [site.at(3.0, Math.min(2.4, d * 0.5)), site.at(-3.0, Math.min(2.6, d * 0.5)), site.at(0.8, Math.min(3.6, d * 0.7))];
                yaws = [site.outYaw - 0.9, site.outYaw + 0.9, site.outYaw];
                entryAt = site.at(0, 1.2);
                postAt = (i) => site.at(i === 1 ? -2.2 : 2.2, Math.min(2.8, d * 0.5));
            }
            const now = g.realTime;
            set.forEach(([role, h], i) => {
                const a = angles[i % 3], e = entryAt;
                // (the post afterwards: the gunman on guard by the door; the others covering the room)
                const pp = role === 'gunman' && gp ? gp : postAt(i);
                const post = { x: pp.x, z: pp.z };
                h.task = { kind: 'clear', role, i, phase: 'entry', go: now + i * 0.9, entry: { x: e.x, z: e.z }, angle: { x: a.x, z: a.z }, yaw: yaws[i % 3], post, guards: o.guards, x: e.x, z: e.z, t: 0 };
                h.stacked = false;
            });
            if (set.length) S.say(set[0][1], 'breach', 3);
            S.stats.clears = (S.stats.clears || 0) + 1;
        },
        end(M, m, o) {
            // the room taken: the clearing ends at the posts (the vault and bag steps give their own tasks)
            const F = M.four, S = F.squad, site = F.siteOf(m);
            if (!o.clear) return;
            for (const x of S.mates) {
                const tk = x.task;
                if (!tk || tk.kind !== 'clear') continue;
                if (tk.role === 'gunman') x.task = { kind: 'guard', x: tk.post.x, z: tk.post.z, watchYaw: Math.atan2(site.L.x - tk.post.x, site.L.z - tk.post.z) };
                else x.task = { kind: 'goto', x: tk.post.x, z: tk.post.z };
            }
        },
        tie(F, f, o) { f.tied = true; f.alive = false; f.deadT = 22; f.hold = true; o.tieT = 0; o.tying = null; o.tied++; F.foes.stats.tied = (F.foes.stats.tied || 0) + 1; },
        auto(M, m, o) {
            const F = M.four;
            for (const f of o.guards) if (f.alive) { if (m.approach === 'loud') F.foes.damage(f, 999, null); else this.tie(F, f, o); }
        },
    },

    // ------------------------------------------------------------------ the vault (or the truck's doors)
    vault4: {
        start(M, m, o) {
            const g = M.game, F = M.four, S = F.squad, h = F.def(m), site = F.siteOf(m);
            const loud = m.approach === 'loud';
            o.V = o.def.truck && m.truck ? F.truckRear(m) : site.V;
            o.dur = ((h.vaultSecs || {})[loud ? 'loud' : 'quiet'] || 40) * (1.15 - 0.55 * F.skillOf('hacker', 'hacking'));          // CREW AI (round 12): the hacking skill (was stealth): 0.3 → 0.99 of the time, 1.0 → 0.6
            o.prog = 0;
            const hk = S.holder('hacker');
            if (hk && hk !== 'player') { hk.task = { kind: 'hack', x: o.V.x, z: o.V.z, yaw: site.inYaw }; }
            o.ring = M.ring(o.V);
            M.route(o.V, o.def.truck ? 'The truck\'s doors' : 'The vault', 2);
            F.props.vault(o.V.x, o.V.z, site.inYaw, !!o.def.truck);
            // loud: the drill (or the charge) sets the alarm off and the police come in waves
            if (loud) F.startWaves(m, o.dur * 0.9, (h.waves || {}).loud || 2);
            else if (S.wentLoud) F.startWaves(m, o.dur * 0.9, (h.waves || {}).quiet || 1);
            o.said = false; o.pauseSaid = 0;
            // the other inside one guards the hacker
            const lead = S.holder('inside');
            if (lead && lead !== 'player' && !lead.out) lead.task = { kind: 'guard', x: o.V.x + site.nx * 3 + site.tx * 2, z: o.V.z + site.nz * 3 + site.tz * 2, watchYaw: site.outYaw };
        },
        update(M, m, o, dt) {
            const g = M.game, F = M.four, S = F.squad, P = g.playerPos();
            const hk = S.holder('hacker');
            let working = false;
            if (hk === 'player') {
                working = dist(P, o.V) < 1.8 && g.mode === 'foot' && !S.playerDown;
                if (!working) M.note('Stay at the panel to work the vault');
            } else if (hk) {
                working = !!hk.hacking && !hk.down && !hk.out;
                if (!o.said && working) { o.said = true; S.say(hk, 'hackStart', 2); }
                if (!working && hk.action === 'hack' && g.realTime - hk.shotAtT < 1.5 && g.realTime - o.pauseSaid > 8) { o.pauseSaid = g.realTime; S.say(hk, 'hackPause', 2); }
                if (hk.out) return 'fail:The hacker is out of the job';
            }
            if (working) o.prog += dt / o.dur;
            m.timer = Math.max(0, (1 - o.prog) * o.dur);
            M.note(`${o.def.truck ? 'Thermite on the doors' : 'The vault'}: ${Math.round(o.prog * 100)} %${working ? '' : ' (paused)'}`);
            F.waveTick(m, dt);
            if (o.prog >= 1) {
                if (hk && hk !== 'player') S.say(hk, 'hackDone', 3);
                F.props.vaultOpen();
                if (m.approach === 'loud' && g.slowmo && o.V) g.slowmo.event('vault', { x: o.V.x, y: g.world.groundAt(o.V.x, o.V.z, 500), z: o.V.z }, {});      // SLOW-MOTION MOMENTS: the vault door swings in (game/slowmo.js)
                return 'done';
            }
        },
        end(M, m, o) { if (o.ring) M.ring(null, o.ring); },
        auto(M, m, o) { o.prog = 1; },
    },
    bags4: {
        start(M, m, o) {
            const g = M.game, F = M.four, S = F.squad, h = F.def(m), site = F.siteOf(m);
            o.V = m.truck ? F.truckRear(m) : site.V;
            const B = h.bags || { n: 3, kg: 15 };
            o.left = B.n; o.kg = B.kg;
            m.bagsTotal = B.n; m.bagKg = B.kg; m.bags = m.bags || 0;
            S.bagKg = B.kg;
            o.items = [];
            for (let k = 0; k < Math.min(3, B.n); k++) o.items.push(M.items.put('bag', o.V.x + site.nx * 0.8 + (k - 1) * 0.6 * site.tx, o.V.z + site.nz * 0.8 + (k - 1) * 0.6 * site.tz, site.bank ? o.V.y : undefined));      // (a bank's vault level: the bags lie down there)
            o.mine = 0;
            // the inside lead bags; whoever else is free (not on the crowd, not the driver) helps
            for (const r of ['inside', 'hacker']) { const x = S.holder(r); if (x && x !== 'player' && !x.out) x.task = { kind: 'bag', at: { x: o.V.x + site.nx * 0.9, z: o.V.z + site.nz * 0.9 } }; }
            M.route(o.V, 'The bags', 3);
        },
        update(M, m, o, dt) {
            const g = M.game, F = M.four, S = F.squad, P = g.playerPos();
            F.waveTick(m, dt);
            // the AI fill a bag each (2.4 s at the vault), up to what they can carry
            for (const x of S.mates) {
                if (!x.task || x.task.kind !== 'bag' || x.down || x.out) continue;
                const cap = x.i === 1 ? 3 : 2;
                if (o.left <= 0 || x.bags >= cap) { x.task = null; continue; }
                if (dist(x, x.task.at) < 1.4) { x.bagT = (x.bagT || 0) + dt; x.crouch = true; if (x.bagT > 2.4) { x.bagT = 0; x.bags++; o.left--; m.bags++; this.showLeft(M, o); S.say(x, 'bag', 0); } }
            }
            // the player
            if (g.mode === 'foot' && dist(P, o.V) < 2.6 && o.left > 0 && !o.doing) {
                const cap = g.who === 1 ? 3 : 2;
                if (o.mine < cap) M.prompt(`E: fill a bag (${o.kg} kg)`, () => {
                    const C = g.crimes, fin = () => { o.doing = false; o.mine++; o.left--; m.bags++; F.playerBags = o.mine; this.showLeft(M, o); if (g.audio) g.audio.cash(); };
                    o.doing = true;
                    if (C && C.timed) C.timed('Filling a bag', 1.2, { still: true, freeze: true, done: fin, cancel: () => { o.doing = false; } }); else fin();
                });
            }
            M.note(`Bags: ${m.bags} of ${m.bagsTotal}${m.bags ? ' · leave to take what you have' : ''}`);
            if (o.left <= 0) return 'done';
            // walking away leaves the rest (the crew's own bag rule)
            const busy = S.mates.some((x) => x.task && x.task.kind === 'bag' && !x.down && !x.out);
            if (!busy && m.bags > 0 && dist(P, o.V) > 25) return 'done';
            if (!busy && S.holder('inside') !== 'player' && S.holder('hacker') !== 'player' && o.left > 0) {
                // nobody left to bag: the free ones help
                const free = S.mates.find((x) => !x.down && !x.out && !x.car && (!x.task || x.task.kind === 'follow' || x.task.kind === 'goto') && x.bags < 2 && S.holder('gunman') !== x);
                if (free) free.task = { kind: 'bag', at: { x: o.V.x + 0.8, z: o.V.z + 0.8 } };
                else return m.bags > 0 ? 'done' : undefined;
            }
        },
        showLeft(M, o) { for (let k = 0; k < o.items.length; k++) if (o.items[k] && k >= o.left) { M.items.take(o.items[k]); o.items[k] = null; } },
        end(M, m, o) { for (const it of o.items || []) if (it) M.items.take(it); },
        auto(M, m, o) {
            const F = M.four, S = F.squad;
            while (o.left > 0) { const x = S.mates.find((q) => !q.out && q.bags < 3 && S.holder('driver') !== q) || null; if (x) x.bags++; else o.mine++; o.left--; m.bags++; }
            F.playerBags = o.mine;
        },
    },
    hold4: {
        start(M, m, o) {
            const F = M.four, S = F.squad, h = F.def(m), site = F.siteOf(m);
            o.secs = 30 + 6 * h.tier;
            F.startWaves(m, o.secs * 0.75, ((h.waves || {}).loud || 2), { swat: h.tier >= 3, roof: h.tier >= 3 });
            // the crew holds near the doors
            S.order = 'hold';
            for (const x of S.mates) { if (x.task && (x.task.kind === 'bag' || x.task.kind === 'hack')) x.task = null; x.holdAt = { x: site.L.x + (x.x - site.L.x) * 0.3, z: site.L.z + (x.z - site.L.z) * 0.3 }; }
            o.t = 0;
        },
        update(M, m, o, dt) {
            const F = M.four;
            o.t += dt;
            F.waveTick(m, dt);
            const left = F.foes.alive();
            m.timer = Math.max(0, o.secs - o.t);
            M.note(`Police at the doors: ${left}`);
            if ((o.t > o.secs && left <= 1 && !F.wavesPending()) || o.t > o.secs + 60) return 'done';
        },
        end(M, m, o) { const S = M.four.squad; S.order = 'follow'; for (const x of S.mates) x.holdAt = null; },
        auto(M, m, o) { const F = M.four; F.waves = null; for (const f of F.foes.list) if (f.alive) F.foes.damage(f, 999, null); o.t = o.secs + 1; },
    },

    // ------------------------------------------------------------------ back to the car
    regroup: {
        start(M, m, o) {
            const g = M.game, F = M.four, S = F.squad, site = F.siteOf(m), G = F.getaway;
            F.crowd.end();
            // the driver brings the car to the door (a kerb near the room)
            const k = M.where.kerb(site.L.x + site.nx * 6, site.L.z + site.nz * 6, 'kerb', 60) || { x: site.L.x + site.nx * 8, z: site.L.z + site.nz * 8 };
            o.pick = { x: k.x, z: k.z };
            if (G.car && !F.playerDrives()) {
                if (dist(G.car.group.position, o.pick) > 15) { G.mode = 'pickup'; G.aiDrives = true; G.plan(o.pick.x, o.pick.z, 'pickup'); }
            }
            G.onMove = (p) => { o.pick = p; M.route(p, 'The new pick-up', 6); F.say('driver', 'carNew'); };
            S.order = 'regroup';
            M.route(o.pick, 'The car', 6);
        },
        update(M, m, o) {
            const g = M.game, F = M.four, S = F.squad, G = F.getaway, car = G.car;
            if (!car) return 'fail:The getaway car is gone';
            const c = car.group.position;
            S.carAt = { x: c.x, z: c.z };
            if (G.mode === 'wait' && !o.ready && dist(c, o.pick) < 20) { o.ready = true; F.say('driver', 'carReady'); }
            for (const x of S.mates) if (!x.car && !x.down && !x.out && !x.revive) x.task = { kind: 'goto', x: c.x + 1.6, z: c.z };
            if (G.mode === 'wait' || F.playerDrives()) F.boardNear(car, 3.2);
            const down = S.mates.filter((x) => x.down && !x.out).length;
            if (S.playerDown) { M.note('You are down: a friend is coming'); return; }
            if (g.vehicle !== car) { M.note(down ? `${down} of the crew down: help them up, then to the car` : 'To the car (F to get in)'); M.track(c, 'The car'); return; }
            const left = S.mates.filter((x) => !x.car && !x.out).length;
            if (left) { M.note(`Waiting for ${left} more${down ? ' (someone is down)' : ''}`); return; }
            return 'done';
        },
        end(M, m, o) { const F = M.four; F.squad.order = 'follow'; F.getaway.onMove = null; },
        auto(M, m, o) { const F = M.four; if (F.getaway.car) F.allAboard(F.getaway.car); },
    },

    // ------------------------------------------------------------------ the truck
    ambush: {
        start(M, m, o) {
            const g = M.game, F = M.four, S = F.squad, site = F.siteOf(m), h = F.def(m);
            F.unload(m);
            F.getaway.mode = 'wait'; F.getaway.aiDrives = false;
            const t = site.t;
            // the truck comes along the road from 220 m off
            const a = (t.yaw || 0) + Math.PI;
            const s = M.where.kerb(t.x + Math.sin(a) * 220, t.z + Math.cos(a) * 220, 'lane', 200) || { x: t.x + 200, z: t.z, yaw: 0 };
            M.cars.spawn({ kind: 'swat', paint: 0x6a7480, mode: 'route', to: { x: t.x, z: t.z }, speed: 12, armoured: true }, s.x, s.z, s.yaw || 0, (car) => { o.truck = car; m.truck = car; });
            // the crew waits in cover by the lights; the gunman on overwatch if planned
            const plan = F.planOf(m);
            const gm = S.holder('gunman');
            if (plan.overwatch && gm && gm !== 'player') {
                const ow = F.vantage(site);
                gm.task = { kind: 'overwatch', x: ow.x, z: ow.z };
                o.ow = ow;
            }
            for (const r of ['inside', 'hacker']) { const x = S.holder(r); if (x && x !== 'player') x.task = { kind: 'goto', x: site.L.x + site.tx * (r === 'inside' ? 4 : -4), z: site.L.z + site.tz * (r === 'inside' ? 4 : -4) }; }
            o.guards = []; o.stopped = false;
            M.route(site.L, 'The lights', 8);
            o.ng = (h.guards || {})[m.approach === 'loud' ? 'loud' : 'quiet'] || 2;
        },
        update(M, m, o, dt) {
            const g = M.game, F = M.four, S = F.squad, site = F.siteOf(m);
            const tr = o.truck;
            if (!tr) { M.note('The truck is on its way'); return; }
            const c = tr.group.position;
            if (!o.stopped) {
                M.track(c, 'Armoured truck');
                if (dist(c, site.t) < 14 || tr.ai.arrived) {
                    o.stopped = true; tr.ai.stopped = true;
                    o.rear = { x: c.x - Math.sin(tr.yaw) * 3.2, z: c.z - Math.cos(tr.yaw) * 3.2 };
                    m.truckRear = o.rear;
                    // the guards get out
                    for (let k = 0; k < o.ng; k++) {
                        const side = k % 2 ? 1 : -1;
                        const x = c.x + Math.cos(tr.yaw) * 2 * side - Math.sin(tr.yaw) * (k - 1), z = c.z - Math.sin(tr.yaw) * 2 * side - Math.cos(tr.yaw) * (k - 1);
                        const f = F.foes.add('guard', x, z, {});
                        if (f) { f.K = { ...f.K, acc: 0.24 }; o.guards.push(f); }
                    }
                    S.quiet = false; S.wentLoud = true;
                    F.cover.add(o.rear.x, o.rear.z, 0xff);
                    if (g.crimes) g.crimes.setWanted(Math.max(2, g.police ? g.police.wanted : 0), 'An armoured truck was stopped', { desc: true, gun: true });
                }
                return;
            }
            const left = o.guards.filter((f) => f.alive).length;
            if (left) { M.note(`Truck guards: ${left}`); return; }
            return 'done';
        },
        auto(M, m, o) {
            const g = M.game, F = M.four, site = F.siteOf(m);
            if (o.truck && !o.stopped) { o.truck.place(site.t.x, g.world.groundAt(site.t.x, site.t.z), site.t.z, site.t.yaw || 0); o.truck.vel.set(0, 0, 0); o.truck.ai.arrived = true; }
            for (const f of o.guards) if (f.alive) F.foes.damage(f, 999, null);
        },
    },

    // ------------------------------------------------------------------ the escape
    escape4: {
        start(M, m, o) {
            const g = M.game, F = M.four, S = F.squad, h = F.def(m), plan = F.planOf(m), G = F.getaway;
            o.phase = 'run';
            // a quiet job is done being quiet: the police on the way out do not make it "go loud"
            // (missions.js turns a quiet heist loud at two stars; the escape is not the job)
            if (m.approach === 'quiet') { m.quietOut = true; m.approach = 'escape'; }
            const approach = m.quietOut ? 'quiet' : m.approach;
            const path = (h.paths || []).find((x) => x.id === plan.path) || (h.paths || [])[0] || { heat: 0 };
            const carHeat = (GETAWAY_CARS[plan.getaway] || {}).heat || 0;
            o.stars = Math.max(1, Math.min(5, ((h.stars || {})[approach] || 2) + (path.heat || 0) + carHeat));
            const C = g.crimes;
            if (C && !o.def.noStars) {
                C.setWanted(Math.max(o.stars, g.police ? g.police.wanted : 0), `${h.bank} was robbed`, { desc: true, gun: approach === 'loud' });
                if (C.response) { if (o.stars >= 3) C.response.setRoadBlocks('on'); if (o.stars >= 4) C.response.setHelicopter('on'); }
            }
            const pl = plan.planted && Number.isFinite(plan.planted.x) ? plan.planted : null;
            o.swap = pl ? { x: pl.x, z: pl.z, yaw: pl.yaw, kind: pl.kind, paint: pl.paint } : (M.where.resolve(h.plant, { points: m.points }, `${h.id}:plant`) || null);
            if (o.swap && !pl) { const k = M.where.kerb(o.swap.x, o.swap.z, 'kerb', 200); if (k) Object.assign(o.swap, { x: k.x, z: k.z, yaw: k.yaw }); }
            // GETAWAY FIX (round 9): a switch point too far to reach (the place rule can resolve kilometres off,
            // in another district) is replaced by a kerb 450 to 700 m from the bank, away from the police
            { const c0 = G.car ? G.car.group.position : g.playerPos();
                if (o.swap && Math.hypot(o.swap.x - c0.x, o.swap.z - c0.z) > 1500) {
                    const p2 = F.awayFromPolice(c0, 450 + Math.random() * 250), k2 = M.where.kerb(p2.x, p2.z, 'kerb', 150) || p2;
                    o.swap = { x: k2.x, z: k2.z, yaw: k2.yaw || 0, kind: o.swap.kind, paint: o.swap.paint }; m.swapMoved = true;
                } }
            o.drop = M.where.resolve(h.drop, { points: m.points }, `${h.id}:drop`) || null;
            if (o.drop) { const k = M.where.kerb(o.drop.x, o.drop.z, 'kerb', 200); if (k) o.drop = { x: k.x, z: k.z }; }
            G.mode = 'escape'; G.aiDrives = !F.playerDrives();
            o.goal = o.swap || o.drop;
            if (o.goal) { M.route(o.goal, o.swap ? 'Switch car' : 'The drop', 10); if (G.aiDrives) G.plan(o.goal.x, o.goal.z, 'swap'); }
            o.dmg0 = G.car ? G.car.damage || 0 : 0;
            o.stars0 = g.police ? g.police.wanted : 0;
            o.t = 0;
            m.escapeStats = { stars0: o.stars0, dmg: 0, lostT: null, t: 0 };
            // GETAWAY FIX (round 9): at most three patrol cars chase the crew's car at once; the rest search (ai/police.js)
            if (g.police) g.police.pursuitCap = 3;
            F.say('driver', 'driveGo');
        },
        update(M, m, o, dt) {
            const g = M.game, F = M.four, G = F.getaway, car = G.car;
            o.t += dt;
            if (!car || !g.vehicles.includes(car)) return 'fail:The getaway car is gone';
            if (g.vehicle !== car) { M.note('Back in the car (F)'); M.track(car.group.position, 'The car'); return; }
            G.aiDrives = !F.playerDrives();
            const c = car.group.position, w = g.police ? g.police.wanted : 0;
            m.escapeStats.dmg = (car.damage || 0) - o.dmg0; m.escapeStats.t = o.t;
            // GETAWAY FIX (round 9): while the AI drives, its bumps into patrol cars do not raise the stars above the escape's own
            if (o.t < 3) o.capStars = Math.max(o.capStars || 0, w, o.stars0, o.stars || 0);      // (the level the escape started at, in its first seconds)
            else if (G.aiDrives && w > o.capStars && g.crimes) g.crimes.setWanted(o.capStars, '', { quiet: true });
            if (w === 0 && m.escapeStats.lostT === null) { m.escapeStats.lostT = o.t; F.say('driver', 'driveLost'); }
            if (o.phase === 'run') {
                if (!o.swap) { o.phase = 'lose'; this.toDrop(M, m, o); return; }
                M.note(G.aiDrives ? (o.shake ? 'Your driver is shaking them off before the switch' : 'Your driver is heading for the switch car') : 'Drive to the switch car');
                // the switch only works unseen (a patrol car that sees it describes the new car).
                // CREW AI (round 12): while a chasing patrol car can see the car, the AI driver
                // weaves towards the switch car through side streets (every corner breaks their
                // line of sight: crew4/index.js weavePoint), and heads straight for the switch car
                // once nobody has seen it for a second
                if (G.aiDrives) {
                    const pol = g.police;
                    let nd = 1e9;
                    if (pol) for (const u of pol.units) if (u.pursue !== false && !u.hold && !u.empty) nd = Math.min(nd, u.car.group.position.distanceTo(c));
                    // (a patrol car further than 24 m does not know the new car: crime/response.js recognise();
                    // so a gap of 70 m at the switch is enough. Further from the switch car than 250 m
                    // the drive there is planned round the police instead)
                    const seen = !!(pol && pol.seen && nd < 70 && dist(c, o.swap) < 250);
                    o.nearCop = nd;
                    if (seen) {
                        if (!o.shake) { o.shake = true; o.shakeT = 0; o.legT = 0; o.weaves = (o.weaves || 0) + 1; }
                        o.unseen = 0;
                    }
                    if (o.shake) {
                        o.shakeT += dt; o.legT -= dt;
                        if (!seen) o.unseen = (o.unseen || 0) + dt;
                        if (o.unseen > 1.0 || o.shakeT > 80) { o.shake = false; o.unseen = 0; G.plan(o.swap.x, o.swap.z, 'swap'); }
                        else {
                            if (o.legT <= 0 || G.driver.arrived) { o.legT = 9; const p = F.weavePoint(c, car.yaw, o.swap); G.plan(p.x, p.z, 'shake'); }
                            return;
                        }
                    }
                }
                if (dist(c, o.swap) < 18 && Math.abs(car.forwardSpeed()) < 7 && !(G.aiDrives && g.police && g.police.seen && (o.nearCop || 0) < 70)) { o.phase = 'swapping'; F.switchCars(m, o.swap, () => { o.phase = 'lose'; o.swapDone = true; this.toDrop(M, m, o); }); }
                return;
            }
            if (o.phase === 'swapping') { M.note('Into the switch car'); return; }
            // GETAWAY FIX (round 9): in the switch car and out of their sight for 18 s: they have lost you
            if (o.swapDone && w > 0 && g.police) {
                o.unseenAfter = g.police.seen ? 0 : (o.unseenAfter || 0) + dt;
                if (o.unseenAfter > 18 && g.crimes) { g.crimes.clearWanted('They lost the car', {}); m.escapeStats.autoLost = o.t; return; }
            }
            // lose the police, then the drop
            if (!o.drop) return w === 0 ? 'done' : undefined;
            const atDrop = dist(c, o.drop) < 18;
            if (w > 0) {
                M.note(`Lose the police (${w} star${w > 1 ? 's' : ''})`);
                // the AI driver heads away from where the police are (planned again every few
                // seconds by driver.js), calmly in the new car, and only then to the drop
                if (G.aiDrives) { o.loseT = (o.loseT || 0) - dt; if (o.loseT <= 0 || G.driver.arrived) { o.loseT = 12; const p = g.police && g.police.seen ? F.shakePoint(c, car.yaw) : F.awayFromPolice(c, 420); G.plan(p.x, p.z, 'lose'); o.looped = true; } }
                G.calm = !!o.swapDone;
                return;
            }
            G.calm = false;
            if (o.looped && G.aiDrives) { o.looped = false; G.plan(o.drop.x, o.drop.z, 'drop'); }
            M.note('To the drop');
            if (atDrop) { m.dropped = true; return 'done'; }
        },
        end(M) { const g = M.game; if (g.police) g.police.pursuitCap = null; },      // (GETAWAY FIX: every patrol car may chase again)
        toDrop(M, m, o) {
            const F = M.four, G = F.getaway;
            if (!o.drop) return;
            M.route(o.drop, 'The drop', 10);
            if (G.aiDrives || !F.playerDrives()) G.plan(o.drop.x, o.drop.z, 'drop');
        },
        auto(M, m, o) {
            const g = M.game, F = M.four, G = F.getaway, car = G.car;
            if (!car) return;
            if (o.phase === 'run' && o.swap) { car.place(o.swap.x, g.world.groundAt(o.swap.x, o.swap.z), o.swap.z, o.swap.yaw || 0); car.vel.set(0, 0, 0); return; }
            if (o.phase === 'lose' && o.drop) {
                if (g.crimes) g.crimes.clearWanted('', { quiet: true });
                const k = M.where.kerb(o.drop.x, o.drop.z, 'lane', 80) || o.drop;
                const cur = G.car;
                if (cur) { cur.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw || 0); cur.vel.set(0, 0, 0); }
            }
        },
    },
};
