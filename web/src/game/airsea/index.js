// sbs-hd-vehicles: helicopters, small planes and boats in play (Full and Light; nothing in Mini).
//
//   game.airsea                 this piece
//     .fx                       spray, wakes, rotor wash, smoke and fire (fx.js)
//     .slots                    the waiting places made from the data table (spawns.js) and put in the fleet
//     .shoreSpot(x, z, r)       the nearest dry place to step onto from a boat (a pier, a quay, a beach), or null
//     .findRoof / findOpen      where a helicopter can stand (used by the table and the getaway)
//     .stats                    counts for the tests (wakes, sprays, washes, stalls, docks, crashes)
//   game.heliGetaway            the final heist's helicopter getaway (getaway.js; story/steps_c1.js calls start())
//   game.settings.heliHover     the helicopter's hover assist (on unless switched off in Settings, Game)
//
// What it does each frame: picks up new rows of the spawn table, finds the roof, the open ground or
// the water each waiting place asked for once the player is near enough for that part of the map to
// be built, and puts the vehicle there (the roof is made walkable: a platform); draws the rotor wash
// under a low helicopter, the wake and the spray of a moving boat, smoke from a hurt aircraft and
// the wreck's fire; throws the player clear of a helicopter that hit the ground broken and puts the
// wreck back on its pad later; holds a boat that was stopped beside a pier there (docked: F steps
// ashore); sounds the stall warning of a plane.

import { Heli, HELI_TYPES } from '../../vehicles/heli.js';
import { Boat, BOAT_TYPES } from '../../vehicles/boat.js';
import { Plane, PLANE_TYPES } from '../../vehicles/plane.js';
import { Fleet } from '../fleet.js';
import { COL_BOX } from '../../world/collision.js';
import { VEHICLE_SPAWNS, spawnsVersion, addVehicleSpawns } from './spawns.js';
import { AirSeaFx } from './fx.js';
import { HeliGetaway } from './getaway.js';

const _shore = { x: 0, z: 0, y: 0, d: 0 };
const RESOLVE_NEAR = 700;      // metres: a waiting place is looked for when the player is this near

export function installAirSea(game) {
    const W = game.world;
    if (game.settings.heliHover === undefined) game.settings.heliHover = true;
    const AS = game.airsea = {
        perfName: 'air and sea', game, _fx: null, slots: [], ver: -1, roofs: [], seen: new Set(),
        stats: { wakes: 0, sprays: 0, washes: 0, stalls: 0, docks: 0, crashes: 0, wrecksBack: 0, roofs: 0 },
        timer: 0, stallT: 0, dockHint: '', addSpawns: addVehicleSpawns, table: VEHICLE_SPAWNS,
    };
    // (the effects' pools are made the first time something needs them: nothing for a player who never takes a boat or an aircraft)
    Object.defineProperty(AS, 'fx', { get() { return this._fx || (this._fx = new AirSeaFx(game.scene)); } });
    AS.shoreSpot = (x, z, r = 14) => shoreSpot(W, x, z, r);
    AS.findRoof = (x, z, r, minH = 12, maxH = 160, minSize = 9) => findRoof(W, x, z, r, minH, maxH, minSize);
    AS.findOpen = (x, z, r, clear = 9) => findOpen(W, x, z, r, clear);
    AS.makeWalkable = (roof) => makeWalkable(AS, W, roof);
    AS.hookHeli = (v) => hookHeli(game, AS, v);
    game.systems.push(AS);
    AS.update = (dt, g) => update(dt, g, AS);
    game.heliGetaway = new HeliGetaway(game, AS);
    if (game.ui && game.ui.addSettings) game.ui.addSettings(({ section, row, select }) => {
        section('Flying');
        row('Helicopter hover assist', select('heliHover', [true, false], ['On (holds height and levels itself)', 'Off (the lever and the stick stay where you put them)']),
            'On: W and S climb and sink, and with the keys let go the helicopter levels out and hovers. Off: W and S move the collective lever and it stays there, the cyclic tilts at a rate and nothing levels by itself.');
    });
    addSlots(game, AS);
    return AS;
}

// ------------------------------------------------------------------ the waiting places
function addSlots(game, AS) {
    const F = game.fleet;
    if (!F) return;
    AS.ver = spawnsVersion();
    for (const row of VEHICLE_SPAWNS) {
        const key = row.id || `${row.kind}:${row.x}:${row.z}`;
        if (AS.seen.has(key)) continue;
        AS.seen.add(key);
        const T = row.kind === 'heli' ? HELI_TYPES : row.kind === 'plane' ? PLANE_TYPES : BOAT_TYPES;
        const type = Math.max(0, Math.min(T.length - 1, row.type | 0));
        const W = game.world;
        const make = row.kind === 'heli' ? () => AS.hookHeli(new Heli(W, type)) : row.kind === 'plane' ? () => new Plane(W, type) : () => new Boat(W, type);
        const sl = { kind: row.kind, name: T[type].name, x: row.x, z: row.z, yaw: row.yaw || 0, make, label: row.label, row, pending: !!row.find, tries: 0, airsea: true };
        F.slots.push(sl);
        AS.slots.push(sl);
    }
}

function resolveSlot(game, AS, sl) {
    const r = sl.row, W = game.world;
    sl.tries++;
    let p = null;
    if (r.find === 'roof') {
        p = findRoof(W, r.x, r.z, r.r || 200, r.minH || 12, r.maxH || 160, r.minSize || 9);
        if (p) { makeWalkable(AS, W, p); AS.stats.roofs++; }
    } else if (r.find === 'open') p = findOpen(W, r.x, r.z, r.r || 60, 9);
    else if (r.find === 'water') p = game.fleet.findWater(r.x, r.z);
    if (!p) { if (sl.tries > 6) { sl.pending = false; sl.failed = true; sl.hidden = true; } return false; }
    sl.x = p.x; sl.z = p.z; if (Number.isFinite(p.y)) sl.y = p.y;
    sl.pending = false;
    return true;
}

function hookHeli(game, AS, v) {
    v.onImpact = (h, s) => { if (h === game.vehicle && game.audio) game.audio.impact(Math.min(24, s * 2), true); if (h === game.vehicle) game.rig.addShake(Math.min(1, s / 14)); };
    v.onWreck = (h) => {
        AS.stats.crashes++;
        const p = h.pos;
        for (let i = 0; i < 26; i++) AS.fx.fire(p.x + (Math.random() - 0.5) * 3, p.y + Math.random(), p.z + (Math.random() - 0.5) * 3, 1.4 + Math.random());
        for (let i = 0; i < 14; i++) AS.fx.smoke(p.x, p.y + 1, p.z, 0.9, 2);
        if (game.audio && game.audio.explosion) game.audio.explosion(p.x, p.y, p.z, 1);
        if (game.weapons && game.weapons.fx && game.weapons.fx.flash) game.weapons.fx.flash(p.x, p.y + 1, p.z, 0, 1, 0, 5, 0.1);
        if (h === game.vehicle) { h.ejectSoon = 0.35; game.rig.addShake(1.5); }
        else if (game.destruction && game.destruction.blast) game.destruction.blast(p.x, p.y, p.z, 500, 8, { byPlayer: false, noFire: true });
    };
    return v;
}

// ------------------------------------------------------------------ every frame
function update(dt, game, AS) {
    const W = game.world, P = game.playerPos(), cam = game.camera.position;
    // the table and the waiting places, every second
    AS.timer -= dt;
    if (AS.timer <= 0) {
        AS.timer = 1;
        if (spawnsVersion() !== AS.ver) addSlots(game, AS);
        for (const sl of AS.slots) {
            if (!sl.pending) continue;
            if (Math.hypot(P.x - sl.row.x, P.z - sl.row.z) > RESOLVE_NEAR) continue;
            if (resolveSlot(game, AS, sl) && !sl.vehicle) game.fleet.spawn(sl);
        }
        // a roof made walkable is let go again when nobody is near it
        for (let i = AS.roofs.length - 1; i >= 0; i--) {
            const r = AS.roofs[i];
            if (Math.hypot(P.x - r.x, P.z - r.z) < 900 || r.keep) continue;
            const k = W.platforms.indexOf(r.plat);
            if (k >= 0) W.platforms.splice(k, 1);
            AS.roofs.splice(i, 1);
        }
    }
    const mine = game.mode === 'drive' ? game.vehicle : null;
    for (const v of game.vehicles) {
        const vp = v.group.position;
        const dc = (vp.x - cam.x) ** 2 + (vp.z - cam.z) ** 2;
        if (v.type === 'heli') heliFrame(dt, game, AS, v, v === mine, dc);
        else if (v.type === 'boat') {
            if (v.bumped) { if (v === mine) { if (game.audio) game.audio.impact(Math.min(24, v.bumped * 1.5), true); game.rig.addShake(Math.min(1, v.bumped / 15)); } AS.stats.bumps = (AS.stats.bumps || 0) + 1; v.bumped = 0; }
            if (dc < 320 * 320) boatFx(dt, game, AS, v);
        }
    }
    // the player's boat at a pier: docked
    dockFrame(dt, game, AS, mine);
    // a plane near the stall: the horn and a word
    if (mine && mine.type === 'plane') {
        AS.stallT -= dt;
        if ((mine.stalling || mine.stallWarn) && AS.stallT <= 0) {
            AS.stallT = 1.1; AS.stats.stalls++;
            if (game.audio && game.audio.alert) game.audio.alert();
            game.ui.message(mine.stalling ? 'STALL: nose down and full power' : 'Stall warning: too slow, nose down', 1.2);
        }
    }
    if (game.heliGetaway) game.heliGetaway.update(dt);
    if (AS._fx) AS._fx.update(dt);
}

function heliFrame(dt, game, AS, v, mine, dc) {
    const W = game.world, p = v.pos;
    if (mine) v.assist = game.settings.heliHover !== false;
    // the roof it stands on can be walked on
    if (mine && v.onGround && v.surface === 'roof' && !v.roofDone) {
        const r = findRoof(W, p.x, p.z, 4, 3, 400, 4);
        if (r) makeWalkable(AS, W, r);
        v.roofDone = true;
    } else if (!v.onGround) v.roofDone = false;
    if (mine && v.hardT > 1.9) game.ui.message('Hard landing', 1.5);
    if (v.ejectSoon > 0 && (v.ejectSoon -= dt) <= 0 && game.vehicle === v) {
        game.exitVehicle(true);
        if (game.weapons && game.weapons.damagePlayer) game.weapons.damagePlayer(45);
        game.ui.message('The helicopter is wrecked. Another will be on its pad later.', 4);
    }
    if (dc > 400 * 400) return;
    // the rotor wash: dust thrown out from under a low, turning rotor; spray on the water
    if (v.rpm01 > 0.4 && !v.wreck && v.alt < 16) {
        const k = v.rpm01 * (1 - v.alt / 16);
        v.washAcc = (v.washAcc || 0) + dt * 40 * k;
        const water = W.waterLevelAt(p.x, p.z) > v.groundY - 0.05;
        while (v.washAcc > 1) {
            v.washAcc -= 1;
            const a = Math.random() * Math.PI * 2, rr = v.T.rotor * (0.5 + Math.random() * 0.6), ca = Math.cos(a), sa = Math.sin(a);
            const sp = 6 + 8 * k;
            if (water) AS.fx.spray(p.x + ca * rr, v.groundY + 0.1, p.z + sa * rr, ca * sp, 1.5 + Math.random() * 2, sa * sp, 0.7);
            else AS.fx.dust(p.x + ca * rr, v.groundY + 0.3, p.z + sa * rr, ca * sp, 0.6 + Math.random(), sa * sp, 1.2 + k);
            AS.stats.washes++;
        }
    }
    // hurt: smoke from the engine; broken: black smoke and flames
    const hurt = 1 - Math.max(0, v.hp) / v.T.hp;
    if (hurt > 0.5 || v.crashed > 0) {
        v.smokeAcc = (v.smokeAcc || 0) + dt * (v.crashed > 0 ? 14 : 3 + 8 * hurt);
        while (v.smokeAcc > 1) {
            v.smokeAcc -= 1;
            AS.fx.smoke(p.x, p.y + 1.2, p.z, v.crashed > 0 ? 1 : hurt, v.crashed > 0 ? 1.8 : 1.1);
            if (v.crashed > 0 && Math.random() < 0.6) AS.fx.fire(p.x + (Math.random() - 0.5) * 2, p.y + 0.6, p.z + (Math.random() - 0.5) * 2, 1);
        }
    }
    // the wreck: back on its pad after a while, when nobody is close
    if (v.wreck) {
        v.wreckT = (v.wreckT || 0) + dt;
        const P = game.playerPos();
        if (v.wreckT > 25 && game.vehicle !== v && Math.hypot(P.x - (v.home ? v.home.x : p.x), P.z - (v.home ? v.home.z : p.z)) > 60 && Math.hypot(P.x - p.x, P.z - p.z) > 60) {
            v.reset(); AS.stats.wrecksBack++;
        }
    }
}

function boatFx(dt, game, AS, v) {
    const p = v.pos, sp = v.speed;
    if (sp < 2.5) return;
    const fx = AS.fx;
    const W = game.world;
    const fxx = Math.sin(v.yaw), fzz = Math.cos(v.yaw);
    const wl = W.waterLevelAt(p.x, p.z) + 0.05;
    // the wake: a strip of foam at the stern every few metres
    v.wakeD = (v.wakeD || 0) + sp * dt;
    if (v.wakeD > 1.6) {
        v.wakeD = 0;
        fx.wake(p.x - fxx * v.hl * 0.9, wl, p.z - fzz * v.hl * 0.9, v.yaw, v.hw * 2.2, 2.4, 3 + Math.min(4, sp * 0.2));
        AS.stats.wakes++;
    }
    // the spray: off both sides of the bow when it is fast, more over the waves; a rooster tail off a jet ski
    const k = Math.min(1, sp / 18) * (0.4 + (v.spray || 0));
    v.sprayAcc = (v.sprayAcc || 0) + dt * 50 * k;
    const jet = v.T && v.T.kind === 'jetski';
    while (v.sprayAcc > 1) {
        v.sprayAcc -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        if (jet && Math.random() < 0.5) fx.spray(p.x - fxx * v.hl, wl + 0.2, p.z - fzz * v.hl, -fxx * sp * 0.3 + (Math.random() - 0.5), 3 + sp * 0.25, -fzz * sp * 0.3 + (Math.random() - 0.5), 0.45);
        else {
            const bx = p.x + fxx * v.hl * 0.35 + fzz * side * v.hw, bz = p.z + fzz * v.hl * 0.35 - fxx * side * v.hw;
            fx.spray(bx, wl + 0.1, bz, fzz * side * (2 + sp * 0.2) - fxx * 1.5, 1.6 + sp * 0.12 + Math.random() * 1.5, -fxx * side * (2 + sp * 0.2) - fzz * 1.5, 0.4 + k * 0.4);
        }
        AS.stats.sprays++;
    }
}

function dockFrame(dt, game, AS, mine) {
    // a docked boat that nobody drives stays at its pier
    for (const v of game.vehicles) if (v.type === 'boat' && v.dockAt && v.driver !== 'player') { v.pos.x = v.dockAt.x; v.pos.z = v.dockAt.z; v.vel.set(0, 0, 0); v.yawRate = 0; }
    if (!mine || mine.type !== 'boat') { if (AS.dockHint) { AS.dockHint = ''; } return; }
    const v = mine;
    if (v.dockAt && (v.controls.throttle > 0.1 || v.controls.brake > 0.1)) { v.dockAt = null; game.ui.message('Cast off', 1.2); }
    if (v.speed < 2.2 && !v.dockAt) {
        const s = shoreSpot(game.world, v.pos.x, v.pos.z, 9);
        if (s && v.controls.throttle < 0.05) {
            v.dockAt = { x: v.pos.x, z: v.pos.z };
            AS.stats.docks++;
            game.ui.message('Docked: F to step ashore, W to cast off', 2.5);
        }
    }
    if (v.dockAt) { v.vel.multiplyScalar(Math.exp(-3 * dt)); }
}

// ------------------------------------------------------------------ places
// The nearest dry place within r m of (x, z): land a little above the water, a pier or a quay (a platform).
function shoreSpot(W, x, z, r) {
    let best = null, bd = 1e9;
    for (let rr = 2; rr <= r; rr += 1.5) {
        for (let a = 0; a < 16; a++) {
            const px = x + Math.cos(a * 0.3927) * rr, pz = z + Math.sin(a * 0.3927) * rr;
            const g = W.groundAt(px, pz, 8);
            if (g < W.waterLevelAt(px, pz) + 0.25) continue;
            // not inside something
            const cols = W.colliders.query(px, pz, 0.5);
            let blocked = false;
            for (let i = 0; i < cols.length && !blocked; i++) {
                const c = cols[i];
                if (c.y1 < g + 0.8 || c.y0 > g + 1.8) continue;
                if (c.type === COL_BOX ? Math.abs(px - c.x) < c.hx + 0.4 && Math.abs(pz - c.z) < c.hz + 0.4 : (px - c.x) ** 2 + (pz - c.z) ** 2 < (c.r + 0.4) ** 2) blocked = true;
            }
            if (blocked && g < W.plan.heightAt(px, pz) + 0.5) continue;      // (on a pier's deck the railings' colliders do not count)
            const d = rr;
            if (d < bd) { bd = d; best = _shore; _shore.x = px; _shore.z = pz; _shore.y = g; _shore.d = d; }
        }
        if (best) return best;
    }
    return best;
}

// The flat top of a building near (x, z): a box collider minH..maxH m above the street, minSize m across, nothing taller on it.
function findRoof(W, x, z, r, minH, maxH, minSize) {
    const cols = W.colliders.query(x, z, r).slice();
    let best = null, bd = 1e9;
    for (const c of cols) {
        if (c.type !== COL_BOX || c.breakable || c.hx * 2 < minSize || c.hz * 2 < minSize) continue;
        const street = W.plan.heightAt(c.x, c.z), h = c.y1 - street;
        if (h < minH || h > maxH) continue;
        const d = Math.hypot(c.x - x, c.z - z);
        if (d > r + Math.max(c.hx, c.hz) || d >= bd) continue;
        // nothing standing higher on the middle of it (a tower on a podium, a crane)
        const over = W.colliders.query(c.x, c.z, 7);
        let clear = true;
        for (const o of over) {
            if (o === c || o.y1 <= c.y1 + 0.4 || o.y0 > c.y1 + 12) continue;
            const ox = Math.max(0, Math.abs(c.x - o.x) - (o.hx || o.r || 0)), oz = Math.max(0, Math.abs(c.z - o.z) - (o.hz || o.r || 0));
            if (ox < 7 && oz < 7) { clear = false; break; }
        }
        if (!clear) continue;
        bd = d; best = { x: c.x, z: c.z, y: c.y1, col: c };
    }
    return best;
}

// Open, level, dry ground near (x, z) with nothing within `clear` m.
function findOpen(W, x, z, r, clear) {
    const plan = W.plan;
    for (let rr = 0; rr <= r; rr += 6) {
        const n = rr === 0 ? 1 : Math.max(8, Math.round(rr / 4));
        for (let a = 0; a < n; a++) {
            const px = x + Math.cos(a / n * Math.PI * 2) * rr, pz = z + Math.sin(a / n * Math.PI * 2) * rr;
            const h = plan.heightAt(px, pz);
            if (h < W.waterLevelAt(px, pz) + 0.5) continue;
            if (Math.abs(plan.heightAt(px + 5, pz) - h) > 0.6 || Math.abs(plan.heightAt(px - 5, pz) - h) > 0.6 || Math.abs(plan.heightAt(px, pz + 5) - h) > 0.6 || Math.abs(plan.heightAt(px, pz - 5) - h) > 0.6) continue;
            const cols = W.colliders.query(px, pz, clear);
            let ok = true;
            for (const c of cols) {
                if (c.y1 < h + 0.4) continue;
                const dx = Math.max(0, Math.abs(px - c.x) - (c.type === COL_BOX ? c.hx : c.r || Math.hypot(c.hx || 0, c.hz || 0)));
                const dz = Math.max(0, Math.abs(pz - c.z) - (c.type === COL_BOX ? c.hz : c.r || Math.hypot(c.hx || 0, c.hz || 0)));
                if (dx * dx + dz * dz < clear * clear) { ok = false; break; }
            }
            if (ok) return { x: px, z: pz, y: W.groundAt(px, pz) };
        }
    }
    return null;
}

// A roof the player can walk on: a platform at its height (world.groundAt counts it), kept while the player is near.
function makeWalkable(AS, W, roof) {
    const c = roof.col;
    if (!c) return null;
    let r = AS.roofs.find((o) => o.col === c);
    if (r) return r;
    const plat = { x0: c.x - c.hx, x1: c.x + c.hx, z0: c.z - c.hz, z1: c.z + c.hz, y0: c.y1, y1: c.y1, roof: true };
    W.platforms.push(plat);
    r = { col: c, plat, x: c.x, z: c.z, y: c.y1 };
    AS.roofs.push(r);
    return r;
}

void Fleet;
