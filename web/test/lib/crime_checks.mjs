// Checks for the crimes and the four playable characters, used by web/test/smoke.mjs and
// by web/test/crimes.mjs (the same checks on their own, a few minutes instead of half an
// hour). One check per crime: it can be committed, and it has its consequence.
//
// Software rendering draws a frame every second or two, so nothing here waits for frames
// to pass game time: the game is stepped in the page (updatePlay without drawing), and
// frames are only waited for where a screenshot is taken.
//
//   await crimeChecks({ page, check, log, shot, waitFrames, shots: true })

import { crimeChecksB } from './crime_checks_b.mjs';
import { charChecks } from './char_checks.mjs';

export async function crimeChecks({ page, check, log, shot, waitFrames, shots = true, only = null }) {
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const pic = async (name, cam) => {
        if (!shots || (only && !only.test(name))) return;
        // (a run that draws nothing between its screenshots draws for this one)
        const undrawn = await ev(() => { const g = window.__NH, was = !!g.noDraw; g.noDraw = false; return was; });
        if (cam) await ev((c) => { const g = window.__NH, p = g.playerPos(); g.debugCam = { x: p.x + c.dx, y: p.y + c.dy, z: p.z + c.dz, yaw: Math.atan2(-c.dx + (c.ax || 0), -c.dz + (c.az || 0)), pitch: c.pitch ?? -0.25 }; }, cam);
        await waitFrames(3);
        await shot(name);
        if (cam) await ev(() => { window.__NH.debugCam = null; });
        if (undrawn) await ev(() => { window.__NH.noDraw = true; });
    };

    // ---------------------------------------------------------------- helpers in the page
    await ev(() => {
        const g = window.__NH, C = g.crimes;
        const T = window.__T = {};
        // the game, stepped without drawing
        T.ff = (secs, step = 0.05) => { for (let t = 0; t < secs - 1e-6; t += step) { g.frameDt = step; g.updatePlay(step); } };
        // (cars as rigid bodies for these checks: the soft-body solver works in a worker,
        // between frames, and a car that is placed somewhere by the test must be there at once)
        T.soft = g.settings.softBody;
        g.settings.softBody = false;
        T.ff(0.1);
        // a quiet stretch of street: the middle of the pavement of a long edge, away from every marker
        T.quiet = (k = 0) => {
            const plan = g.world.plan, P = g.playerPos();
            let best = null, bd = 1e9, n = 0;
            for (const e of plan.edges) {
                if (e.len < 40 || e.cls > 1) continue;
                const A = plan.nodes[e.a], B = plan.nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
                if (g.activities.markers.some((m) => Math.hypot(m.x - mx, m.z - mz) < 45)) continue;
                const d = Math.hypot(mx - P.x, mz - P.z);
                if (d < 60 + k * 90 || d > bd) continue;
                bd = d; best = e; n++;
            }
            return best;
        };
        // put the player on foot on the pavement of an edge, facing along it
        T.stand = (e, t = 0.5) => {
            const plan = g.world.plan, A = plan.nodes[e.a], B = plan.nodes[e.b];
            const q = g.peds.pave(e, 1, e.len * t, { x: 0, z: 0 });
            const yaw = Math.atan2(B.x - A.x, B.z - A.z);
            T.foot(q.x, q.z, yaw);
            return { x: q.x, z: q.z, yaw };
        };
        T.foot = (x, z, yaw) => {
            if (g.people.seq.active) { g.people.seq.player.finish(true); }
            if (g.mode === 'drive' && g.vehicle) { const v = g.vehicle; v.vel.set(0, 0, 0); g.exitVehicle(true); }
            g.player.knock = 0; g.player.vel.set(0, 0, 0);
            g.player.place(x, g.world.groundAt(x, z, 500), z, yaw);
            g.player.setVisible(true);
            g.rig.yaw = yaw; g.rig.pitch = -0.05; g.rig.mode = 0;
        };
        // nobody about, nobody after us
        T.calm = () => {
            const pol = g.police;
            for (const u of pol.units.slice()) g.removeVehicle(u.car);
            pol.units.length = 0; pol.wanted = 0; pol.gunCrime = false; pol.seenTimer = 0; pol.spawnTimer = 9999; pol.bustTimer = 0;
            g.officers.clear();
            for (const p of C.wits.slice()) C.silence(p, 'test');
            C.drivers.length = 0; C.alarms.length = 0;
            C.response.clearHeat();
            C.carcrime.noEvade = true; C.carcrime.lastWanted = 0;
            if (C.action) C.stopAction(false);
            C.freeze = false;
            g.settings.people = 0; g.settings.traffic = 0;
            for (let i = g.peds.list.length - 1; i >= 0; i--) g.peds.remove(i);
            g.traffic.agents.length = 0;
            g.weapons.health = 100; g.weapons.down = false;
            C.theft.owners = false;      // (no car owners wandering into the other checks)
            g.input.buttons = 0;
        };
        // someone standing dx metres to the player's right and dz metres ahead
        T.ped = (dx, dz, o = {}) => {
            const p = g.player, yaw = p.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
            const nr = g.world.plan.nearestRoad(p.pos.x, p.pos.z, 200);
            const q = g.peds.spawnAt(nr.edge, 1, nr.t * nr.edge.len, 1);
            q.x = p.pos.x + fx * dz + rx * dx; q.z = p.pos.z + fz * dz + rz * dx; q.y = g.world.groundAt(q.x, q.z, 500);
            q.mode = 'idle'; q.idle = 999; q.yaw = o.yaw !== undefined ? o.yaw : Math.atan2(p.pos.x - q.x, p.pos.z - q.z);
            // (a nature of the test's choosing: nobody takes it into their head to fight)
            q.nature = o.nature || 'coward'; q.wallet = o.wallet || 80;
            return q;
        };
        T.last = (type) => { const r = C.record; for (let i = r.length - 1; i >= 0; i--) if (r[i].type === type) return r[i]; return null; };
        // what the game offers here: the prompts of two frames, the weightiest first
        T.offer = () => {
            C.street.scanT = 0; C.burglary.scan = 0; C.carcrime.slowT = 0; C.robbery.slow = 0; C.tools.sipT = 0; C.theft.scanT = 0; g.roster.nearT = 0;
            const got = [], offer = C.offer;
            C.offer = (o) => { got.push(o); offer.call(C, o); };
            T.ff(0.1);
            C.offer = offer;
            const top = got.sort((a, b) => (b.pri || 0) - (a.pri || 0))[0] || null;
            return { text: top ? top.text : '', o: top, shown: C.el.hint.textContent };
        };
        T.upper = (p) => g.people.gestureOf(p);
    });

    // ---------------------------------------------------------------- places, chosen by rule
    const places = await ev(() => {
        const g = window.__NH, P = g.crimes.places, plan = g.world.plan;
        const all = [...P.stores, ...P.banks, ...P.hardware, ...P.clothes, ...P.fences, ...P.chops, ...P.homes.filter((h) => h)];
        let far = 0, wet = 0;
        for (const p of all) { const nr = plan.nearestRoad(p.x, p.z, 80); if (!nr) far++; if (p.y < g.world.waterLevelAt(p.x, p.z)) wet++; }
        const boxes = new Set(all.map((p) => p.box));
        return { stores: P.stores.length, banks: P.banks.length, hardware: P.hardware.length, clothes: P.clothes.length, fences: P.fences.length, chops: P.chops.length, homes: P.homes.filter((h) => h).length, meters: P.meters.length, far, wet, shared: all.length - boxes.size,
            classes: __m['data/guns.js'].CLASSES.map((c) => c.id), melee: __m['data/guns.js'].GUNS.filter((x) => x.melee).map((x) => x.id) };
    });
    log(`places by rule: ${JSON.stringify(places)}`);
    check(places.stores >= 6 && places.banks >= 1 && places.hardware >= 2 && places.clothes >= 1 && places.fences >= 1 && places.chops >= 1 && places.homes === 4 && places.meters >= 10, `the places of crime were not all found by rule (${JSON.stringify(places)})`);
    check(places.far === 0 && places.wet === 0 && places.shared === 0, `a place of crime is off the road, in the water or shares a building (${JSON.stringify(places)})`);
    check(places.classes.includes('melee') && places.classes.includes('tool') && ['bat', 'knife', 'crowbar', 'jerrycan', 'lighter', 'molotov', 'spraycan', 'lockpick'].every((id) => places.melee.includes(id)), `melee weapons and tools are missing from the catalogue (${JSON.stringify(places.melee)})`);

    // a map that grows: a second set of rules-by-building, started on half the buildings,
    // is given the other half and finds more places among them, a few hundred buildings a call
    const grow = await ev(() => {
        const g = window.__NH, content = g.world.content, all = content.boxes, plan = g.world.plan, out = {};
        const { Places } = __m['crime/places.js'];
        const half = all.slice().sort((a, b) => a.x - b.x).slice(0, all.length >> 1), rest = all.filter((b) => !half.includes(b));
        for (const b of all) b._placed = false;
        content.boxes = half;
        const Q = new Places(g);
        const count = () => Q.stores.length + Q.banks.length + Q.hardware.length + Q.clothes.length + Q.fences.length + Q.chops.length;
        out.before = { boxes: Q.boxes.length, places: count(), meters: Q.meters.length };
        content.boxes = half.concat(rest);
        const fresh = [];
        let calls = 0, most = 0;
        do { const n = Q.boxes.length, got = Q.poll(); most = Math.max(most, Q.boxes.length - n); if (got) fresh.push(...got); calls++; } while (Q.backlog && calls < 200);
        out.after = { boxes: Q.boxes.length, places: count(), meters: Q.meters.length, calls, most, fresh: fresh.length, idle: Q.poll() === null && !Q.backlog };
        out.far = fresh.filter((p) => !plan.nearestRoad(p.x, p.z, 80)).length;
        out.kinds = [...new Set(fresh.map((p) => p.kind))];
        // (as it was)
        content.boxes = all;
        for (const b of all) b._placed = true;
        return out;
    });
    log(`a map that grows: ${JSON.stringify(grow)}`);
    check(grow.after.boxes > grow.before.boxes && grow.after.calls >= 2 && grow.after.most <= 300 && grow.after.idle, `new buildings are not taken in a few hundred at a time (${JSON.stringify(grow)})`);
    check(grow.after.fresh >= 1 && grow.after.places === grow.before.places + grow.after.fresh && grow.far === 0, `no new places are found by rule when more of the map is built (${JSON.stringify(grow)})`);

    // ---------------------------------------------------------------- 1. assault and murder, witnesses, bodies
    const murder = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, out = {};
        g.hour = 13; g.world.weather.setting = 'clear'; g.world.weather.set('clear', true);
        T.calm();
        T.stand(T.quiet(0));
        for (const id of ['bat', 'knife', 'crowbar', 'jerrycan', 'lighter', 'molotov', 'spraycan', 'lockpick']) W.L.give(id, 2);
        W.equip('bat', true);
        T.ff(0.3);
        out.inHand = W.inHand && g.people.playerFig.held === W.gun;
        // a blow: the victim in front, a witness who can see it
        const victim = T.ped(0, 1.2), witness = T.ped(1.5, 11);
        const n0 = C.record.length;
        W.punch();
        out.swingSeq = W.swingSeq;
        T.ff(0.2);
        out.clip = g.people.playerAnim.upper ? g.people.playerAnim.upper.name : null;
        T.ff(0.4);
        out.victim = victim.mode; out.hp = victim.hp;
        const e = T.last('assault');
        out.assault = e ? { status: e.status, note: e.note } : null;
        out.entries = C.record.length - n0;
        out.isWitness = !!witness.witness;
        T.ff(2.5);
        out.calling = !!witness.calling; out.gesture = T.upper(witness); out.icons = C.icons.count;
        out.wantedDuring = g.police.wanted;
        window.__wit = witness; window.__vic = victim;
        return out;
    });
    await pic('crime_witness', { dx: 3.5, dy: 1.8, dz: -3.5, az: 4, pitch: -0.15 });
    const murder2 = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, out = {};
        const witness = window.__wit, victim = window.__vic, e = T.last('assault');
        // the witness is knocked down: the call is never made
        g.peds.shoved(witness, 0, 1);
        T.ff(8);
        out.stopped = { witness: !!witness.witness, status: e.status, note: e.note, wanted: g.police.wanted };
        // again, and this time the call goes through
        T.calm(); g.settings.people = 0;
        const v2 = T.ped(0, 1.2), w2 = T.ped(-1.5, 11);
        W.punchT = 0; W.punch(); T.ff(0.5);
        const e2 = T.last('assault');
        T.ff(14);
        out.told = { status: e2.status, note: e2.note, wanted: g.police.wanted, desc: !!C.response.desc, line: C.response.line, calling: !!w2.calling };
        // murder with nobody about: on the record, not reported; then someone finds the body
        T.calm();
        T.stand(T.quiet(1));
        W.equip('knife', true);
        const v3 = T.ped(0, 1.1);
        for (let i = 0; i < 5 && v3.mode !== 'dead'; i++) { W.punchT = 0; W.punch(); T.ff(0.5); v3.x = g.player.pos.x + Math.sin(g.player.yaw) * 1.1; v3.z = g.player.pos.z + Math.cos(g.player.yaw) * 1.1; }
        const m = T.last('murder');
        out.murder = m ? { dead: v3.mode, status: m.status, note: m.note, detail: m.detail, bodies: C.bodies.length, wanted: g.police.wanted, kills: C.stats.kills } : { dead: v3.mode };
        T.ff(13);
        const finder = T.ped(2, 5, { yaw: g.player.yaw + Math.PI });
        finder.mode = 'walk';
        T.ff(3);
        out.finder = { witness: !!finder.witness, body: finder.witness && finder.witness.body };
        T.ff(12);
        out.found = m ? { status: m.status, note: m.note, wanted: g.police.wanted } : null;
        return out;
    });
    log(`assault: ${JSON.stringify(murder)}`);
    log(`witness stopped / call made / murder / body: ${JSON.stringify(murder2)}`);
    check(murder.inHand && murder.swingSeq >= 1 && murder.clip === 'swing', `a bat is not carried and swung (${JSON.stringify(murder)})`);
    check(murder.assault && murder.assault.status === 1 && murder.isWitness && murder.victim !== 'idle', `hitting someone with a bat is not an assault with a witness (${JSON.stringify(murder)})`);
    check(murder.calling && murder.gesture === 'phone' && murder.icons >= 1 && murder.wantedDuring === 0, `the witness does not visibly phone before the police know (${JSON.stringify(murder)})`);
    check(!murder2.stopped.witness && murder2.stopped.status === 1 && murder2.stopped.wanted === 0, `knocking the witness down did not stop the call (${JSON.stringify(murder2.stopped)})`);
    check(murder2.told.status === 3 && murder2.told.wanted >= 1 && murder2.told.desc && /Looking for/.test(murder2.told.line), `a call that goes through does not bring the police with a description (${JSON.stringify(murder2.told)})`);
    check(murder2.murder.dead === 'dead' && murder2.murder.status === 0 && murder2.murder.wanted === 0 && murder2.murder.bodies >= 1 && murder2.murder.kills >= 1, `a murder nobody saw is not on the record unreported (${JSON.stringify(murder2.murder)})`);
    check(murder2.finder.witness && murder2.found && murder2.found.status === 2 && /body/.test(murder2.found.note) && murder2.found.wanted >= 1, `the body was not found and reported (${JSON.stringify(murder2.finder)} ${JSON.stringify(murder2.found)})`);

    // ---------------------------------------------------------------- 2. arson
    const arson = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, F = C.fire, out = {};
        T.calm();
        const e = T.quiet(0), at = T.stand(e, 0.45);
        // a car at the kerb in front, and a hook for the system that will make buildings burn
        const fx = Math.sin(at.yaw), fz = Math.cos(at.yaw);
        const car = g.spawnCar('saloon', at.x + fx * 3.6, at.z + fz * 3.6, at.yaw + Math.PI / 2, { paint: 0x2a7a4a });
        car.controls.handbrake = 1; car.npc = true; car.wokeAt = g.realTime; car.npcBrake = true;
        window.__car = car;
        const calls = { ignite: 0, damageAt: 0 };
        window.__realDestruction = g.destruction;
        // (the real system answers everything else: the buildings ask it about open interiors)
        g.destruction = Object.assign(Object.create(g.destruction || null), { ignite: () => { calls.ignite++; }, damageAt: () => { calls.damageAt++; } });
        window.__calls = calls;
        W.equip('jerrycan', true);
        T.ff(0.2);
        const st = W.stats, it = W.item();
        // pour: over the car, then a trail away from it, walking backwards
        // (round 28: from where the car really stands, 1.3 m out from its side: the car is put down on the kerb's lane
        // and can end up a metre from where it was asked for, out of the can's reach)
        { const cp = car.group.position, d = (car.hw || 0.95) + 1.3; g.player.pos.x = cp.x - fx * d; g.player.pos.z = cp.z - fz * d; }
        for (let i = 0; i < 16; i++) C.tools.use(W, st, true, i === 0, 0.12);
        out.doused = +(car.doused || 0).toFixed(2);
        out.dbg = { inVehicles: g.vehicles.includes(car), rigYaw: +g.rig.yaw.toFixed(2), atYaw: +at.yaw.toFixed(2), car: [+car.group.position.x.toFixed(1), +car.group.position.z.toFixed(1), +(car.yaw || 0).toFixed(2), car.hl, car.hw], pl: [+g.player.pos.x.toFixed(1), +g.player.pos.z.toFixed(1)], type: car.type };
        for (let i = 0; i < 14; i++) { g.player.pos.x -= fx * 0.45; g.player.pos.z -= fz * 0.45; C.tools.use(W, st, true, false, 0.12); }
        out.trail = F.petrol.length;
        out.poured = { left: it.mag, stains: F.petrol.length, doused: out.doused, clip: W.toolClip };
        // someone is watching; light the end of the trail and step back from it
        const witness = T.ped(-2, -9);
        W.equip('lighter', true);
        W.punchT = 0;
        C.tools.use(W, W.stats, true, true, 0.05);
        g.player.pos.x -= fx * 4; g.player.pos.z -= fz * 4;
        T.ff(0.5);
        out.lit = { nodes: F.nodes.length, flames: F.flames.count, visible: F.flames.visible };
        T.ff(2.5);
        out.caught = { carFire: !!car.fire, nodes: F.nodes.length, witness: !!witness.witness };
        window.__arson = { x: car.group.position.x, z: car.group.position.z };
        return out;
    });
    await pic('crime_arson', { dx: -5, dy: 2.6, dz: -6, az: 3, pitch: -0.18 });
    const arson2 = await ev(() => {
        const g = window.__NH, C = g.crimes, T = window.__T, F = C.fire, out = {}, car = window.__car;
        const p = g.player.pos, hp0 = g.weapons.health;
        // well back before it goes up
        const yaw = g.player.yaw;
        T.foot(p.x - Math.sin(yaw) * 12, p.z - Math.cos(yaw) * 12, yaw);
        T.ff(24);
        out.blown = { exploded: F.exploded, wreck: !!car.wreck, damage: car.damage, paint: car.material.userData.uPaint.value.getHex(), flat: car.wheels.filter((w) => w.flat).length };
        const a = C.record.filter((e) => e.type === 'arson').sort((p, q) => q.status - p.status)[0], x = T.last('explosion');
        out.record = { arson: a && { status: a.status, detail: a.detail }, explosion: x && x.status, wanted: g.police.wanted, hp: g.weapons.health, hp0 };
        return out;
    });
    await pic('crime_car_burning', { dx: -9, dy: 3, dz: 9, pitch: -0.12 });
    const arson3 = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, F = C.fire, out = {};
        T.calm();
        // grass: a patch of open ground that burns, found by rule
        let spot = null;
        for (const gr of g.world.content.ground) { if (gr.type !== 'grass' && gr.type !== 'park' && gr.type !== 'forest') continue; const x = (gr.x0 + gr.x1) / 2, z = (gr.z0 + gr.z1) / 2; if (F.burnable(x, z) > 0) { spot = { x, z }; break; } }
        // (the lots' own surfaces are built chunk by chunk: a grassed lot near the player, by the plan)
        if (!spot) {
            const P = g.playerPos();
            for (const l of g.world.lotsNear(P.x, P.z, 900, (l) => /^(grass|lawn|park|forest)$/.test(l.surface || ''), 60)) {
                for (const [fx, fz] of [[0, 0], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) { const x = l.x + fx * l.w, z = l.z + fz * l.d; if (F.burnable(x, z) > 0 && F.burnable(x + 4, z) > 0) { spot = { x, z }; break; } }
                if (spot) break;
            }
        }
        out.grassSpot = !!spot;
        if (spot) {
            T.foot(spot.x - 2.5, spot.z, Math.PI / 2);
            F.clear();
            // (someone a little way off, who sees it lit)
            const sees = T.ped(0, -14);
            out.grass = F.lightNear(spot.x, spot.z, 2, 'player');
            const n0 = F.nodes.length, ga = T.last('arson');
            T.ff(12);
            out.spread = { before: n0, after: F.nodes.length, burnt: F.burnt };
            out.grassSeen = { status: ga && ga.status, note: ga && ga.note, witness: !!sees.witness || (ga && ga.status >= 2) };
        }
        out.road = F.burnable(g.ownCar.group.position.x, g.ownCar.group.position.z);
        // a tree
        const tree = g.world.content.trees.find((t) => !t.burnt && !t.onFire && g.world.groundAt(t.x, t.z, 500) > 2);
        F.clear();
        F.igniteTree(tree, 'player');
        const tn = F.nodes.find((n) => n.kind === 'tree');
        tn.fuel = 1.5; T.foot(tree.x + 14, tree.z, 0); T.ff(2.5);
        out.tree = { burnt: !!tree.burnt, onFire: !!tree.onFire };
        // a building: the wall takes, and the destruction system is told
        const store = C.places.stores[0], b = store.box;
        F.clear();
        T.foot(store.x + store.out.x * 3, store.z + store.out.z * 3, Math.atan2(-store.out.x, -store.out.z));
        const wn = F.igniteWall(b, store.wall.x - store.out.x * 0.5, store.wall.z - store.out.z * 0.5, store.out.x, store.out.z, 'player');
        T.ff(9);
        out.wall = { node: !!wn, nodes: b.burn ? b.burn.nodes : 0 };
        out.hooks = { ...window.__calls };
        if (window.__realDestruction) g.destruction = window.__realDestruction; else delete g.destruction;
        // a petrol bomb
        F.clear();
        const e = T.quiet(1); T.stand(e, 0.5);
        W.equip('molotov', true);
        T.ff(0.2);
        const bombs0 = W.item().mag + (W.L.ammo.bottle || 0);
        W.punchT = 0;
        C.tools.use(W, W.stats, true, true, 0.05);
        T.ff(3.5);
        out.bomb = { thrown: C.tools.thrown || 0, nodes: F.nodes.length, left: W.item().mag + (W.L.ammo.bottle || 0), before: bombs0 };
        F.clear();
        return out;
    });
    log(`arson: ${JSON.stringify(arson)}`);
    log(`the car: ${JSON.stringify(arson2)}`);
    log(`grass, tree, wall, petrol bomb: ${JSON.stringify(arson3)}`);
    check(arson.trail >= 6 && arson.poured.left < 100 && arson.poured.doused >= 0.2 && arson.poured.clip === 'pour', `petrol is not poured on the ground and over a car (${JSON.stringify(arson)})`);
    check(arson.lit.nodes >= 1 && arson.lit.flames >= 1 && arson.caught.carFire, `the lighter does not set the petrol and the car alight (${JSON.stringify(arson)})`);
    check(arson2.blown.exploded >= 1 && arson2.blown.wreck && arson2.blown.flat === 4 && arson2.blown.paint !== 0x2a7a4a, `a burning car does not explode and burn out (${JSON.stringify(arson2.blown)})`);
    check(arson2.record.arson && (arson2.record.arson.status >= 2 || arson2.record.explosion >= 2) && arson2.record.wanted >= 2, `arson and the explosion are not reported and do not bring the police (${JSON.stringify(arson2.record)})`);
    check(arson3.grassSpot && arson3.grass === 'grass' && arson3.spread.after + arson3.spread.burnt > arson3.spread.before + 1 && arson3.road === 0, `grass does not burn and spread, or a road burns (${JSON.stringify(arson3)})`);
    check(arson3.grassSeen && arson3.grassSeen.status >= 1, `a fire that is lit in front of someone has no witness (${JSON.stringify(arson3.grassSeen)})`);
    check(arson3.tree.burnt && arson3.wall.node && arson3.wall.nodes >= 1, `a tree or a building does not burn (${JSON.stringify(arson3)})`);
    check(arson3.hooks.ignite >= 1 && arson3.hooks.damageAt >= 1, `game.destruction.ignite and damageAt are not called when they exist (${JSON.stringify(arson3.hooks)})`);
    check(arson3.bomb.thrown >= 1 && arson3.bomb.nodes >= 2 && arson3.bomb.left === arson3.bomb.before - 1, `a petrol bomb does not burn where it lands (${JSON.stringify(arson3.bomb)})`);

    await crimeChecksB({ ev, pic, check, log });
    await charChecks({ page, ev, pic, check, log, waitFrames, shots });
    await ev(() => { const g = window.__NH; g.settings.softBody = window.__T.soft; g.crimes.theft.owners = true; g.settings.people = 1; g.settings.traffic = 1; g.police.spawnTimer = 0; });
    return true;
}
