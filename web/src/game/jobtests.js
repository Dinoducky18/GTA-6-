// The jobs and encounters played through in the page by script (web/test/activitymap.mjs
// --play 1 calls activities_map.js's selfTest, which hands these kinds on to here): each
// goes through its real steps (into the service vehicle at its base, E, the call, the
// hook or the stretcher or the water, the delivery, the pay), with the player and the
// vehicles put where a player would drive them. Returns { ok, note }.

import * as THREE from 'three';
import { boxBox } from './collide.js';

const _f = new THREE.Vector3();
const fwd = (v) => { _f.set(0, 0, 1).applyQuaternion(v.group.quaternion); const l = Math.hypot(_f.x, _f.z) || 1; return { x: _f.x / l, z: _f.z / l }; };
const boxOf = (v) => { const f = fwd(v), p = v.group.position; return { x: p.x, z: p.z, fx: f.x, fz: f.z, hl: v.hl, hw: v.hw }; };

export async function jobSelfTest(J, kind, T) {
    const g = J.game, act = J.act, map = J.map, world = J.world, E = J.encounters, JOBS = J.JOBS;
    const until = (fn, ms = 20000) => new Promise((res) => { const t0 = performance.now(); const tick = () => { let ok = false; try { ok = !!fn(); } catch (e) { ok = false; } if (ok) res(true); else if (performance.now() - t0 > ms) res(false); else setTimeout(tick, 15); }; tick(); });
    // (parked cars where the vehicle is put are taken away first: with crash damage in the game, standing inside one is a crash, and an engine fire that burns the driver)
    const put = (v, x, z, yaw = 0) => { if (g.parked && g.parked.clearAround) g.parked.clearAround(x, z, 7); v.place(x, world.groundAt(x, z), z, yaw); v.vel.set(0, 0, 0); };
    const walkTo = async (x, z) => { await T.toFoot(); g.player.place(x, world.groundAt(x, z, 1e9), z, 0); map.nearT = 0; await T.frames(3); };
    const money = () => g.money;
    const hint = () => g.ui.hintText || '';
    // (between one and the next: nothing running, no stars left from the last one, full health)
    const rest = async () => {
        if (act.current) act.endActivity();
        E.gapUntil = 0;
        if (g.crimes && g.crimes.clearWanted) g.crimes.clearWanted('test');
        g.police.wanted = 0; g.police.bustTimer = 0;
        if (g.weapons && g.weapons.L) g.weapons.L.health = 100;
        await T.frames(2);
    };
    await rest();
    // into the job's vehicle at the base nearest where the test began
    const board = async (job, wantSite = true) => {
        let sl = null, bd = 1e12;
        for (const s of J.slots) { if (s.job !== job || (wantSite && !s.site)) continue; const d = (s.x - T.O.x) ** 2 + (s.z - T.O.z) ** 2; if (d < bd) { bd = d; sl = s; } }
        if (!sl) return { sl: null };
        const at = sl.at || sl;
        await T.goto(at.x, at.z, false);
        J.timer = 0;
        await until(() => { J.timer = Math.min(J.timer, 0.05); return sl.vehicle && g.vehicles.includes(sl.vehicle); }, 45000);
        return { sl, v: sl.vehicle };
    };
    const shift = async (job, wantSite = true) => {
        const b = await board(job, wantSite);
        if (!b.sl) return { skip: 'none on the map' };
        if (!b.v) return { err: `the ${JOBS[job].name} did not appear at its base` };
        let refused = '';
        if (b.sl.site && job !== 'taxi') {
            // at the marker in the wrong car: told to take the service vehicle
            await T.press();
            refused = act.current ? 'the own car was let in' : 'own car refused';
            if (act.current) await rest();
        }
        await T.toFoot();
        g.enterVehicle(b.v, true);
        b.v.awake = true;
        await T.frames(4);
        const shown = hint();
        await T.press();
        const c = act.current;
        if (!c || c.job !== job) return { err: `did not start in the ${JOBS[job].name} (hint "${shown}", ${refused})` };
        return { c, v: b.v, shown, refused, sl: b.sl };
    };
    const lvl = (job) => { const r = J.rec(job); return `levels ${r.n}, best level ${r.lv}, by county ${r.c.join('/')}`; };

    if (kind === 'tow') {
        const S = await shift('tow'); if (S.skip) return { ok: true, note: S.skip }; if (S.err) return { ok: false, note: S.err };
        const { c, v } = S, run = c.run, H = J.hitch, m0 = money();
        put(v, run.spot.x + 60, run.spot.z, 0);
        if (!await until(() => run.bd)) return { ok: false, note: 'no broken-down car at the call' };
        const bd = run.bd, f = fwd(bd);
        // backed up to its nose: the truck's tail a metre from the car's front
        put(v, bd.group.position.x + f.x * (bd.hl + v.hl + 1.1), bd.group.position.z + f.z * (bd.hl + v.hl + 1.1), Math.atan2(f.x, f.z));
        await T.frames(8);
        const offered = hint();
        await T.press();
        if (H.car !== bd) return { ok: false, note: `not hooked (hint "${offered}")` };
        await until(() => H.t >= 1, 6000);
        // round a bend: the truck is taken along an arc; the hook must stay under the axle, the car clear of the truck, and turn smoothly
        let yaw = Math.atan2(f.x, f.z), x = v.group.position.x, z = v.group.position.z, clip = 0, jerk = 0, last = null;
        for (let k = 0; k < 150; k++) {
            yaw += k < 75 ? 0.02 : -0.03; x += Math.sin(yaw) * 0.45; z += Math.cos(yaw) * 0.45;
            put(v, x, z, yaw);
            H.update(0.016);
            if (boxBox(boxOf(v), boxOf(bd))) clip++;
            const cy = Math.atan2(fwd(bd).x, fwd(bd).z);
            if (last !== null) jerk = Math.max(jerk, Math.abs(Math.atan2(Math.sin(cy - last), Math.cos(cy - last))));
            last = cy;
        }
        const lifted = bd.group.position.y - world.groundAt(bd.group.position.x, bd.group.position.z);
        const gap = H.maxGapErr, ang = H.angle;
        bd.damage += 0.1;          // (a knock on the way)
        put(v, c.target.x, c.target.z, 0);
        await T.frames(8);
        await T.press();
        const done = c.done, paid = money() - m0;
        await T.frames(3);
        const down = bd.mass > 0 && !bd.towed;
        await rest();
        const ok = done === 1 && paid > 0 && clip === 0 && gap < 0.12 && jerk < 0.12 && lifted > 0.15 && down && S.refused === 'own car refused';
        return { ok, note: `${S.refused}; "${S.shown}"; hooked with "${offered}"; round a bend: hook off the axle by ${gap.toFixed(3)} m at most, ${clip} frames touching the truck, sharpest turn in a frame ${jerk.toFixed(3)} rad, angle ${ang.toFixed(2)}, body ${lifted.toFixed(2)} m up; delivered +$${paid} (with damage); set down ${down}; ${lvl('tow')}` };
    }
    if (kind === 'ambulance') {
        const S = await shift('ambulance'); if (S.skip) return { ok: true, note: S.skip }; if (S.err) return { ok: false, note: S.err };
        const { c, v } = S, run = c.run, m0 = money();
        const p = run.p, lying = p.mode === 'down';
        put(v, p.x + 5, p.z + 3, 0);
        if (!await until(() => run.stage === 'load', 8000)) return { ok: false, note: `the patient was not loaded (stage ${run.stage})` };
        const stretcher = J.stretcher.visible && !!run.actor;
        if (!await until(() => run.stage === 'ride', 12000)) return { ok: false, note: 'the loading never ended' };
        await T.frames(10);
        const h0 = run.health;
        v.damage += 0.25;          // (a crash on the way)
        await T.frames(4);
        const h1 = run.health;
        put(v, c.target.x, c.target.z, 0);
        await until(() => c.done >= 1, 6000);
        const done = c.done, paid = money() - m0;
        await rest();
        return { ok: done === 1 && paid > 0 && lying && stretcher && h1 < h0 - 10, note: `${S.refused}; patient lying ${lying}, carried on the stretcher ${stretcher}; a crash took the patient from ${h0.toFixed(0)} to ${h1.toFixed(0)}%; delivered to ${c.label} +$${paid}; ${lvl('ambulance')}` };
    }
    if (kind === 'fire') {
        const out = [];
        let all = true;
        const S = await shift('fire'); if (S.skip) return { ok: true, note: S.skip }; if (S.err) return { ok: false, note: S.err };
        const { c, v } = S, F = g.crimes.fire;
        g.input.keys.add('Space');          // (the handbrake held, as anyone would on a hill)
        // three calls: whatever each is (a car, a building front, a field in turn where there is one)
        for (let round = 0; round < 3 && act.current === c; round++) {
            const run = c.run, A = run.at, m0 = money(), type = A.type;
            const nodes = () => F.nodes.filter((n) => n.by === 'job' && Math.abs(n.x - A.x) < 70 && Math.abs(n.z - A.z) < 70);
            // the engine twenty-odd metres off, on the open side
            // (in the road where the call is: beside a building's front, twenty metres along from a car or a field)
            let ex = run.spot.x, ez = run.spot.z;
            if (type !== 'building') { ex = run.spot.x + Math.sin(run.spot.yaw) * 20; ez = run.spot.z + Math.cos(run.spot.yaw) * 20; }
            put(v, ex, ez, Math.atan2(A.x - ex, A.z - ez));
            if (!await until(() => run.lit && nodes().length > 0, 8000)) { all = false; out.push(`${type}: no flames`); break; }
            const n0 = nodes().length;
            // left alone it spreads
            c.limit += 60;
            const spread = await until(() => nodes().length > n0, 25000);
            const n1 = nodes().length;
            // the cannon: the fire button held, the camera turned on each burning spot
            const parts0 = g.weapons.fx.count.part;
            g.input.buttons |= 1; g.input.fireBlocked = false;
            const t0 = performance.now();
            let level = c.done, aimed = 0, turn = 0, missed = 0;
            while (c.done === level && act.current === c && performance.now() - t0 < 120000) {
                const list = nodes();
                if (!list.length) { await T.frames(2); continue; }
                const n = list[turn % list.length], vp = v.group.position;
                // (the pitch that lands the water nearest the spot: found by trying)
                let best = 0, bd = 1e9;
                for (let pch = -0.9; pch <= 0.5; pch += 0.07) {
                    g.debugCam = { x: vp.x, y: vp.y + 3, z: vp.z, yaw: Math.atan2(n.x - vp.x, n.z - vp.z), pitch: pch };
                    await T.frames(1);
                    if (J.jet.has) { const e = Math.hypot(J.jet.hit.x - n.x, J.jet.hit.z - n.z); if (e < bd) { bd = e; best = pch; } }
                }
                g.debugCam = { x: vp.x, y: vp.y + 3, z: vp.z, yaw: Math.atan2(n.x - vp.x, n.z - vp.z), pitch: best };
                aimed++;
                await until(() => !F.nodes.includes(n) || c.done !== level, 3500);
                if (F.nodes.includes(n) && c.done === level) {
                    // not reached from here: the next spot, and after a few the engine moves along the road (as a player would)
                    turn++; missed++;
                    if (missed % 3 === 0) { const far = type === 'building' ? 8 : 14, k = ((missed / 3) % 2 ? 1 : -1) * (far + 6 * Math.floor(missed / 6)), x = run.spot.x + Math.sin(run.spot.yaw) * k, z = run.spot.z + Math.cos(run.spot.yaw) * k; put(v, x, z, Math.atan2(A.x - x, A.z - z)); }
                }
            }
            g.input.buttons &= ~1; g.debugCam = null;
            const water = g.weapons.fx.count.part - parts0;
            const ok = c.done === level + 1 && spread && water > 50 && money() > m0;
            if (!ok) all = false;
            out.push(`${type}: ${n0} spots, ${n1} after being left${spread ? '' : ' (did not spread)'}, out with ${water} drops of water in ${aimed} aims, +$${money() - m0}`);
            await T.frames(3);
        }
        g.input.keys.delete('Space');
        await rest();
        return { ok: all, note: `${S.refused}; ${out.join('; ')}; ${lvl('fire')}` };
    }
    if (kind === 'taxi') {
        const S = await shift('taxi', false); if (S.skip) return { ok: true, note: S.skip }; if (S.err) return { ok: false, note: S.err };
        const { c, v } = S, run = c.run, m0 = money(), sq = g.people.seq;
        const p = run.fare;
        if (!p) { await rest(); return { ok: false, note: 'no fare waiting' }; }
        put(v, run.spot.x, run.spot.z, run.spot.yaw);
        if (!await until(() => run.stage === 'board', 6000)) return { ok: false, note: 'the fare did not come to the car' };
        const walked = !!sq.passenger;
        if (!await until(() => run.stage === 'ride', 25000)) return { ok: false, note: 'the fare never sat down' };
        const seated = !!sq.passenger, lines = J.lines || 0, to = c.target;
        await T.frames(20);
        put(v, to.x, to.z, to.yaw || 0);
        await until(() => c.done >= 1, 6000);
        const done = c.done, paid = money() - m0;
        await T.frames(4);
        const out = sq.passenger === null || sq.passenger === undefined;
        await rest();
        return { ok: done === 1 && paid > 0 && walked && seated && lines > 0 && out, note: `"${S.shown}"; the fare walked to the door ${walked}, sat in the seat ${seated}, named the place ${lines > 0}, got out ${out}; +$${paid}; ${lvl('taxi')}` };
    }
    if (kind === 'rubbish' || kind === 'bus') {
        const S = await shift(kind); if (S.skip) return { ok: true, note: S.skip }; if (S.err) return { ok: false, note: S.err };
        const { c, v } = S, run = c.run, m0 = money(), n = run.stops.length;
        let got = 0, boarded = 0;
        for (let k = 0; k < n && act.current === c && c.done === 0; k++) {
            const s = run.stops[k];
            put(v, s.x + 40, s.z, 0);
            await T.frames(6);
            if (kind === 'bus') boarded += (s.wait || []).length;
            put(v, s.x, s.z, 0);
            if (await until(() => run.idx > k || c.done > 0, 15000)) got++;
        }
        const sacks = kind === 'rubbish' ? J.sacks.count : 0;
        if (kind === 'rubbish' && c.done === 0) { put(v, c.target.x, c.target.z, 0); await until(() => c.done >= 1, 6000); }
        const done = c.done, paid = money() - m0;
        await rest();
        return { ok: done === 1 && paid > 0 && got === n && (kind === 'rubbish' ? sacks === 0 : boarded > 0), note: `${S.refused}; "${S.shown}"; ${got} of ${n} stops${kind === 'bus' ? `, ${boarded} people waiting at them got on` : ', every sack loaded, tipped at the depot'}; +$${paid}; ${lvl(kind)}` };
    }
    if (kind === 'police') {
        const S = await shift('police', false); if (S.skip) return { ok: true, note: S.skip }; if (S.err) return { ok: false, note: S.err };
        const { c, v } = S, run = c.run, m0 = money();
        if (!await until(() => run.stage === 'chase', 15000)) { await rest(); return { ok: false, note: 'no offender turned up' }; }
        const q = run.pur.car, p0 = { x: q.group.position.x, z: q.group.position.z };
        await until(() => q.speed > 6, 8000);
        const fled = q.speed;
        // its tyres shot out (what a bullet does to a tyre), the patrol car kept behind it
        q.burstTyre(2); q.burstTyre(3);
        const t0 = performance.now();
        while (c.done === 0 && act.current === c && performance.now() - t0 < 30000) { const f = fwd(q); put(v, q.group.position.x - f.x * 14, q.group.position.z - f.z * 14, Math.atan2(f.x, f.z)); await T.frames(20); }
        const done = c.done, paid = money() - m0, went = Math.hypot(q.group.position.x - p0.x, q.group.position.z - p0.z);
        await rest();
        return { ok: done === 1 && paid > 0 && fled > 6, note: `"${S.shown}"; the offender fled at ${(fled * 3.6).toFixed(0)} km/h and got ${went.toFixed(0)} m before two burst tyres stopped it (${run.pur.how}); +$${paid}; ${lvl('police')}` };
    }

    // ------------------------------------------------------------------ encounters
    const site = (k, pick = null) => { let best = null, bd = 1e12; for (const s of map.sites) { if (s.kind !== k || (pick && !pick(s))) continue; const d = (s.x - T.O.x) ** 2 + (s.z - T.O.z) ** 2; if (d < bd) { bd = d; best = s; } } return best; };
    if (kind === 'chase' || kind === 'drunk') {
        const s = site(kind); if (!s) return { ok: true, note: 'none on the map' };
        await T.goto(s.x, s.z, false);
        await T.frames(20);
        E.gapUntil = 0;
        if (!E.start(s)) return { ok: false, note: 'did not start' };
        const c = act.current, m0 = money(), q = c.pur.car, v = g.vehicle;
        const units = c.patrols ? c.patrols.units.length : 0;
        await until(() => q.speed > (kind === 'drunk' ? 3 : 7), 9000);
        const fled = q.speed;
        let how = '';
        if (kind === 'chase') {
            // rammed: knocks from behind until it gives out (the crash damage a ram does)
            const t0 = performance.now();
            while (act.current === c && performance.now() - t0 < 40000) {
                const f = fwd(q), qp = q.group.position;
                put(v, qp.x - f.x * (q.hl + v.hl + 0.4), qp.z - f.z * (q.hl + v.hl + 0.4), Math.atan2(f.x, f.z));
                v.vel.set(f.x * (q.speed + 9), 0, f.z * (q.speed + 9));
                await T.frames(12);
            }
            how = c.pur.how;
        } else {
            // boxed in: the player's car held across its nose
            const t0 = performance.now();
            while (act.current === c && performance.now() - t0 < 40000) {
                const f = fwd(q), qp = q.group.position;
                put(v, qp.x + f.x * (q.hl + v.hw + 0.7), qp.z + f.z * (q.hl + v.hw + 0.7), Math.atan2(f.x, f.z) + Math.PI / 2);
                await T.frames(2);
            }
            how = c.pur.how;
        }
        const ok = !act.current && money() > m0;
        await rest();
        return { ok: ok && fled > 2 && (kind === 'drunk' || units > 0), note: `${s.name}: a real car at ${(fled * 3.6).toFixed(0)} km/h${kind === 'chase' ? `, ${units} patrol car(s) after it` : ', weaving'}; stopped (${how}); +$${money() - m0}` };
    }
    if (kind === 'robbery') {
        const s = site(kind); if (!s) return { ok: true, note: 'none on the map' };
        await walkTo(s.x + 2, s.z + 2);
        E.gapUntil = 0;
        if (!E.start(s)) return { ok: false, note: 'did not start' };
        const c = act.current, m0 = money(), r = c.robber, k = c.keeper;
        await T.frames(30);
        const ran = r.mode === 'flee', stars0 = g.police.wanted;
        g.peds.shoved(r, 1, 0);          // (a blow: he goes down)
        await until(() => c.state === 'ground', 5000);
        const dropped = c.state === 'ground' && J.sacks.count > 0;
        await walkTo(c.bag.x, c.bag.z);
        await until(() => c.state === 'bag', 4000);
        const cash = c.cash, held = c.state === 'bag';
        await walkTo(k.x + 1.2, k.z);
        await until(() => !act.current, 5000);
        const back = money() - m0, lawful = g.police.wanted === stars0;
        // and the other way: the bag kept
        let kept = 'not tried';
        for (const s2 of [site(kind, (o) => o !== s), s]) {
            if (!s2 || kept !== 'not tried') continue;
            await rest();
            await walkTo(s2.x + 2, s2.z + 2);
            await T.frames(20);
            if (E.start(s2)) {
                const c2 = act.current, m1 = money();
                await T.frames(10);
                g.peds.shoved(c2.robber, 1, 0);
                await until(() => c2.state === 'ground', 5000);
                await walkTo(c2.bag.x, c2.bag.z);
                await until(() => c2.state === 'bag', 4000);
                await walkTo(c2.site.x + 150, c2.site.z);
                await until(() => !act.current, 5000);
                kept = `kept $${money() - m1} of $${c2.cash}, wanted level ${g.police.wanted}, on the record ${g.crimes.record ? 'yes' : '?'}`;
                if (g.crimes.clearWanted) g.crimes.clearWanted('test'); g.police.wanted = 0;
            }
        }
        await rest();
        return { ok: ran && dropped && held && back > 0 && back < cash && lawful, note: `${s.name}: the robber ran ${ran}, knocked down he dropped the bag ${dropped}, picked up $${cash}, given back for +$${back}, no stars for it ${lawful}; the other way: ${kept}` };
    }
    if (kind === 'lift') {
        const s = site(kind); if (!s) return { ok: true, note: 'none on the map' };
        await T.goto(s.x + 30, s.z, false);
        E.gapUntil = 0;
        if (!E.start(s)) return { ok: false, note: 'did not start' };
        const c = act.current, m0 = money(), v = g.vehicle, sq = g.people.seq, l0 = J.lines || 0;
        put(v, c.p.x + 3, c.p.z, 0);
        if (!await until(() => c.stage === 'ride', 30000)) return { ok: false, note: `not aboard (stage ${c.stage})` };
        const seated = !!sq.passenger;
        c.talkT = 0; await T.frames(5); c.talkT = 0; await T.frames(5);
        const said = (J.lines || 0) - l0;
        put(v, c.drop.x, c.drop.z, c.drop.yaw || 0);
        await until(() => !act.current, 6000);
        const ok = !act.current && money() > m0;
        await rest();
        return { ok: ok && seated && said >= 3, note: `${s.name}: got in ${seated}, said ${said} lines on the way, driven ${Math.round(c.rideDist)} m, +$${money() - m0}` };
    }
    if (kind === 'breakdown') {
        const s = site(kind); if (!s) return { ok: true, note: 'none on the map' };
        await T.goto(s.x + 40, s.z, false);
        E.gapUntil = 0;
        for (const o of g.vehicles.slice()) if (o !== g.vehicle && Math.hypot(o.group.position.x - s.x, o.group.position.z - s.z) < 9) g.removeVehicle(o);
        if (!E.start(s)) return { ok: false, note: 'did not start' };
        const c = act.current, m0 = money(), v = g.vehicle, bd = c.bd;
        const f = fwd(bd), bp = bd.group.position;
        put(v, bp.x - f.x * (bd.hl + v.hl + 0.5), bp.z - f.z * (bd.hl + v.hl + 0.5), Math.atan2(f.x, f.z));
        if (!await until(() => c.stage === 'push', 5000)) return { ok: false, note: 'the driver did not ask' };
        const d0 = Math.hypot(bp.x - c.goal.x, bp.z - c.goal.z);
        // pushed: the player's car driven into its tail (throttle held, as a player would)
        const t0 = performance.now();
        while (act.current === c && performance.now() - t0 < 60000) {
            const ff = fwd(v), sp = v.vel.x * ff.x + v.vel.z * ff.z;
            if (sp < 5) { v.vel.x += ff.x * 0.5; v.vel.z += ff.z * 0.5; }
            await T.frames(1);
        }
        const ok = !act.current && money() > m0;
        await rest();
        const why = ok ? '' : ` (wanted ${g.police.wanted}, health ${g.weapons.health}, in ${g.vehicle && g.vehicle.kind})`;
        return { ok, note: `${s.name}: pushed ${d0.toFixed(0)} m to the lay-by by the player's car, +$${money() - m0}${why}` };
    }
    if (kind === 'fight') {
        const s = site(kind); if (!s) return { ok: true, note: 'none on the map' };
        await walkTo(s.x + 1.8, s.z + 1.2);
        E.gapUntil = 0;
        if (!E.start(s)) return { ok: false, note: 'did not start' };
        const c = act.current, m0 = money();
        await T.frames(20);
        const offered = hint();
        await T.press();
        let how = 'they stopped';
        if (act.current === c && c.state === 'turned') {
            how = 'one turned on the player and was knocked down';
            const h0 = g.weapons.health;
            await until(() => g.weapons.health < h0, 8000);
            how += g.weapons.health < h0 ? ' (after landing a blow)' : '';
            g.peds.shoved(c.a, 1, 0);
            await until(() => !act.current, 4000);
        }
        const ok = !act.current && money() > m0;
        await rest();
        return { ok, note: `${s.name}: "${offered}": ${how}, +$${money() - m0}` };
    }
    if (kind === 'lostdog' || kind === 'loose') {
        const s = site(kind); if (!s) return { ok: true, note: 'none on the map' };
        await walkTo(s.x + 3, s.z + 2);
        await T.frames(30);
        E.gapUntil = 0;
        if (!E.start(s)) return { ok: !g.animals, note: g.animals ? 'did not start' : 'no animals in this build' };
        const c = act.current, m0 = money(), a = kind === 'lostdog' ? c.dog : c.a;
        await walkTo(a.x + 2, a.z + 1);
        await T.frames(5);
        const offered = hint();
        await T.press();
        if (c.state !== 'lead') { await rest(); return { ok: false, note: `it did not follow (hint "${offered}")` }; }
        const to = kind === 'lostdog' ? c.owner : c.field, d0 = Math.hypot(a.x - to.x, a.z - to.z);
        // walked: the player goes ahead of the dog towards its owner, or keeps behind the animal
        const t0 = performance.now();
        let px = g.player.pos.x, pz = g.player.pos.z;
        while (act.current === c && performance.now() - t0 < 150000) {
            if (kind === 'lostdog') {
                const dx = to.x - px, dz = to.z - pz, d = Math.hypot(dx, dz) || 1;
                if (Math.hypot(a.x - px, a.z - pz) < 7 && d > 2) { const st = Math.min(4, d - 1.5); px += dx / d * st; pz += dz / d * st; g.player.place(px, world.groundAt(px, pz, 1e9), pz, 0); }
            } else {
                const dx = a.x - to.x, dz = a.z - to.z, d = Math.hypot(dx, dz) || 1;
                px = a.x + dx / d * 6; pz = a.z + dz / d * 6; g.player.place(px, world.groundAt(px, pz, 1e9), pz, 0);
            }
            await T.frames(15);
        }
        const ok = !act.current && money() > m0, alive = !!a.sp && !a.dead;
        await rest();
        return { ok: ok && alive, note: `${s.name}: "${offered}"; ${kind === 'lostdog' ? `${c.name} followed the player ${d0.toFixed(0)} m to its owner` : `the ${c.animal} went ${d0.toFixed(0)} m back to its field`}, unharmed ${alive}, +$${money() - m0}` };
    }
    if (kind === 'bounty') {
        const notes = [];
        let all = true;
        for (let way = 0; way < 3; way++) {
            const s = site('bounty', (o) => o.id % 3 === way); if (!s) { notes.push(`way ${way}: none`); continue; }
            await walkTo(s.x, s.z);
            await T.frames(4);
            await T.press();
            const c = act.current;
            if (!c || c.kind !== 'bounty') { all = false; notes.push(`${s.name}: did not start (hint "${hint()}")`); await rest(); continue; }
            const m0 = money(), p = c.p, stars0 = g.police.wanted;
            let note = c.way;
            await walkTo(p.x + 16, p.z + 6);
            await until(() => c.seen, 4000);
            if (c.way === 'runs') { await T.frames(20); note += p.mode === 'flee' ? ': he ran' : ': HE DID NOT RUN'; if (p.mode !== 'flee') all = false; }
            else if (c.way === 'fights') {
                const h0 = g.weapons.health, n = J.hostiles.list.length;
                await until(() => g.weapons.health < h0, 12000);
                note += `: ${n} came at the player${g.weapons.health < h0 ? ' and hurt him' : ''}`;
                if (n < 2 || g.weapons.health >= h0) all = false;
            } else if (c.pur) {
                const q = c.pur.car;
                let top = 0;
                await until(() => { if (q.speed > top) top = q.speed; return top > 6; }, 25000);
                note += `: he drove off at ${(top * 3.6).toFixed(0)} km/h`;
                if (top < 4) all = false;
                q.burstTyre(0); q.burstTyre(1); q.burstTyre(2);
                const t0 = performance.now();
                while (c.pur && act.current === c && performance.now() - t0 < 30000) { g.player.place(q.group.position.x + 8, world.groundAt(q.group.position.x + 8, q.group.position.z, 1e9), q.group.position.z, 0); await T.frames(15); }
                note += c.pur ? ', THE CAR DID NOT STOP' : ', tyres shot, he got out and ran';
                if (c.pur) all = false;
            } else note += ': no car (he ran)';
            if (act.current === c && c.p) { g.peds.shot(c.p, 500, 1, 0, true); await T.frames(5); }
            const ok = !act.current && money() > m0 && g.police.wanted === stars0 && J.hostiles.list.length === 0;
            if (!ok) all = false;
            notes.push(`${s.name.replace('Bounty: ', '')} ${note}; ${ok ? `collected +$${money() - m0}, no stars for it` : `NOT COLLECTED (stars ${g.police.wanted})`}`);
            g.weapons.L.health = 100;
            await rest();
        }
        return { ok: all, note: notes.join(' | ') };
    }
    if (kind === 'rampage') {
        const notes = [];
        let all = true;
        for (let way = 0; way < 4; way++) {
            const s = site('rampage', (o) => o.id % 4 === way); if (!s) { notes.push(`way ${way}: none`); continue; }
            await walkTo(s.x, s.z);
            await T.frames(4);
            await T.press();
            const c = act.current;
            if (!c || c.kind !== 'rampage') { all = false; notes.push(`${s.name}: did not start (hint "${hint()}")`); await rest(); continue; }
            const m0 = money();
            await until(() => c.gang.length >= 3, 8000);
            // a bystander brought down does not count
            let by = null;
            for (const p of g.peds.list) if (!p.fair && !p.mission && p.mode !== 'dead') { by = p; break; }
            if (by) { g.peds.shot(by, 500, 1, 0, true); await T.frames(4); }
            const n0 = c.n;
            // the gang come at the player
            const h0 = g.weapons.health;
            let came = false;
            const first = c.gang[0].p, d0 = Math.hypot(first.x - g.player.pos.x, first.z - g.player.pos.z);
            await T.frames(60);
            came = Math.hypot(first.x - g.player.pos.x, first.z - g.player.pos.z) < d0 - 1 || g.weapons.health < h0;
            if (c.way === 'car') { const v = g.ownCar; if (v) { put(v, g.player.pos.x + 3, g.player.pos.z, 0); g.enterVehicle(v, true); await T.frames(3); } }
            const t0 = performance.now();
            while (act.current === c && performance.now() - t0 < 40000) {
                for (const m of c.gang) { if (m.counted || !g.peds.list.includes(m.p)) continue; if (c.way === 'guns' || c.way === 'explosives') g.peds.shot(m.p, 500, 1, 0, true); else g.peds.shoved(m.p, 1, 0); }
                g.weapons.L.health = 100;
                await T.frames(8);
            }
            const ok = !act.current && money() > m0 && n0 === 0 && came;
            if (!ok) all = false;
            notes.push(`${s.name} (${c.way}): a bystander down counted ${n0}, the gang came at the player ${came}, ${c.n} of ${c.want} of the gang down, +$${money() - m0}`);
            if (g.mode === 'drive') await T.toFoot();
            g.weapons.L.health = 100; g.police.wanted = 0; if (g.crimes.clearWanted) g.crimes.clearWanted('test');
            await rest();
        }
        return { ok: all, note: notes.join(' | ') };
    }
    return { ok: false, note: 'no test for this kind' };
}
