// The kinds of objective the crew heists add to the missions' own (missions/steps.js),
// in the same shape: start, update ('done' or 'fail:<why>'), end, auto (the tests).
//
//   scout      photograph the guards, cameras and the way in (aim and E, or the phone's
//              camera app); each photo goes up on the planning board
//   buy        buy the gear at a shop (masks, drills, thermite, armour; breaching charges
//              where the game has explosives)
//   switchcar  leave the stolen car where the getaway will change cars (kept in the plan)
//   sneak      to the door past guards and cameras who look round; seen for too long and
//              the police are called (the job goes loud)
//   crew       a hired hand's moment: their line, and a mistake that is likelier the
//              poorer they are (an alarm, a wound, a late car)
//   bags       loot bags, each with a weight that slows whoever carries them
//   blow       a vault door drilled, or blown where there are charges
//   getaway    into the getaway car chosen on the board; the police come
//   swap       change into the planted car: two stars fewer
//   drop       the take to the drop (the news reports it)

import { STEPS } from '../missions/steps.js';
import { specialist } from '../missions/cast.js';
import { hash } from '../missions/where.js';
import { HAND_LINES } from './crew.js';
import { GEAR, GETAWAY_CARS } from './data.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const WHAT = { guard: 'the guard', camera: 'the camera', vault: 'the vault door', door: 'the kitchen door', case: 'the pearl case', truck: 'the armoured truck', safe: 'the safe\'s window', container: 'the container' };
const heistId = (m) => m.def.kind === 'heist' ? m.def.id : m.def.heist;
const planOf = (M, m) => { const id = heistId(m); return id ? M.crewPlan(id) : null; };
const defOf = (M, m) => M.defs.get(heistId(m));
const angle = (a) => { a %= Math.PI * 2; if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; return a; };

// put the player at a point on foot (tests)
function stand(M, p) {
    const g = M.game;
    if (g.mode === 'drive') M.out();
    g.player.place(p.x, g.world.groundAt(p.x, p.z, 300), p.z, 0);
}

// Is the view aimed at a point (the point's height h above the ground)? 1 = dead centre.
function aimAt(M, p, h = 1.5) {
    const g = M.game, cam = g.camera, f = cam.getWorldDirection(M.v3());
    const dx = p.x - cam.position.x, dy = (g.world.groundAt(p.x, p.z, 500) + h) - cam.position.y, dz = p.z - cam.position.z, l = Math.hypot(dx, dy, dz) || 1;
    return (f.x * dx + f.y * dy + f.z * dz) / l;
}

export const HEIST_STEPS = {
    // ------------------------------------------------------------------ photographs for the board
    scout: {
        start(M, m, o) {
            o.p = M.place(o.def.at, m, o);
            o.things = [];
            const g = M.game;
            if (o.p) {
                for (const [k, t] of (o.def.things || []).entries()) {
                    const x = o.p.x + t.off[0], z = o.p.z + t.off[1];
                    const th = { k, what: t.what, x, z, h: t.what === 'camera' ? 3.4 : t.what === 'guard' ? 1.5 : 1.2, shot: false };
                    if (t.what === 'guard') th.extra = M.extras.add('police_05', x, z, Math.atan2(x - o.p.x, z - o.p.z), { act: 'listen', tag: 'guard' });
                    else if (t.what === 'camera') th.prop = M.heistProps.camera(x, g.world.groundAt(x, z, 500) + 3.4, z, Math.atan2(x - o.p.x, z - o.p.z));
                    else if (t.what === 'truck') { const kb = M.where.kerb(x, z, 'kerb', 80) || { x, z, yaw: 0 }; th.x = kb.x; th.z = kb.z; M.cars.spawn({ kind: 'swat', paint: 0x2e3a34, mode: 'park' }, kb.x, kb.z, kb.yaw || 0, (car) => { th.car = car; }); }
                    else th.ring = M.ring({ x, z });
                    o.things.push(th);
                }
                M.route(o.p, o.def.label || 'The place', 40);
            }
            o.shots0 = g.phone ? g.phone.shots || 0 : 0;
            o.close = 0;
        },
        update(M, m, o, dt) {
            const g = M.game;
            if (!o.p) return;
            const P = g.playerPos();
            const left = o.things.filter((t) => !t.shot);
            if (!left.length) return 'done';
            M.note(`Photographed ${o.things.length - left.length} of ${o.things.length}: still ${left.map((t) => WHAT[t.what] || t.what).join(', ')}`);
            // too close to a guard for too long: they remember the face
            const guard = o.things.find((t) => t.what === 'guard' && dist(P, t) < 3);
            if (guard && g.mode === 'foot') { o.close += dt; if (o.close > 2.5) return 'fail:A guard took a good look at you'; M.note('Too close to the guard'); } else o.close = Math.max(0, o.close - dt);
            // the one aimed at, within reach
            let best = null, ba = 0.975;
            for (const t of left) {
                const d = dist(P, t);
                if (d > 55 || d < 2) continue;
                const a = aimAt(M, t, t.h);
                if (a > ba) { ba = a; best = t; }
            }
            // a picture taken with the phone's camera app counts for what it was aimed at
            const shots = g.phone ? g.phone.shots || 0 : 0;
            if (shots !== o.shots0) {
                o.shots0 = shots;
                if (best) { const ph = g.phone.photos && g.phone.photos[0]; this.mark(M, m, o, best, ph ? ph.small : null); return; }
            }
            if (best) M.prompt(`E: photograph ${WHAT[best.what] || best.what}`, () => { M.flash(); if (g.audio) g.audio.click(); this.mark(M, m, o, best, M.heistProps.snap()); });
            else if (left.some((t) => dist(P, t) < 55)) M.note(`Aim at ${WHAT[left[0].what] || left[0].what} and press E (or use the phone's camera)`);
        },
        mark(M, m, o, t, img) {
            t.shot = true;
            if (t.ring) { M.ring(null, t.ring); t.ring = null; }
            const p = planOf(M, m);
            if (p) {
                p.photos = (p.photos || []).filter((x) => x.k !== t.k);
                p.photos.push({ k: t.k, what: t.what, x: Math.round(t.x), z: Math.round(t.z), hour: Math.floor(M.game.hour) });
                if (img) M.heistProps.thumbs.set(`${heistId(m)}:${t.k}`, img);
            }
            M.game.ui.toast(`Photo: ${WHAT[t.what] || t.what} (on the board)`, { kind: 'mission', key: 'scout', secs: 2 });
        },
        end(M, m, o) {
            for (const t of o.things || []) {
                if (t.extra) t.extra.gone = true;
                if (t.prop) M.heistProps.free(t.prop);
                if (t.ring) M.ring(null, t.ring);
                if (t.car) M.cars.remove(t.car);
            }
        },
        auto(M, m, o) {
            if (!o.p) return;
            const t = o.things.find((x) => !x.shot);
            if (!t) return;
            const g = M.game, a = 0.6, r = 18;
            const x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r;
            stand(M, { x, z });
            const y = g.world.groundAt(x, z, 300) + 1.6, ty = g.world.groundAt(t.x, t.z, 500) + t.h;
            g.debugCam = { x, y, z, yaw: Math.atan2(t.x - x, t.z - z), pitch: Math.atan2(ty - y, r) };
            M.autoCam = true;
            this.mark(M, m, o, t, M.autoSnap ? M.heistProps.snap() : null);
        },
    },

    // ------------------------------------------------------------------ gear from a shop
    buy: {
        start(M, m, o) {
            o.p = M.place(o.def.at, m, o);
            M.route(o.p, o.def.label || 'Gear', 6);
            const g = M.game;
            o.items = (o.def.items || []).filter((k) => GEAR[k] && (!GEAR[k].needs || g[GEAR[k].needs]));
            o.cost = o.items.reduce((a, k) => a + GEAR[k].cost, 0);
            o.bought = false;
        },
        update(M, m, o) {
            const g = M.game;
            if (o.bought) return 'done';
            if (!o.p) return;
            if (g.mode !== 'foot' || dist(g.playerPos(), o.p) > 5) return;
            const list = o.items.map((k) => GEAR[k].name).join(', ');
            if (g.money < o.cost) { M.note(`${list}: $${o.cost.toLocaleString('en-US')} (you have $${Math.round(g.money).toLocaleString('en-US')})`); return; }
            M.prompt(`E: buy ${list} for $${o.cost.toLocaleString('en-US')}`, () => {
                if (g.money < o.cost) return;
                if (g.phone && g.phone.pay) g.phone.pay(o.cost, 'Heist gear'); else g.money -= o.cost;
                const p = planOf(M, m);
                if (p) p.gear = [...new Set([...(p.gear || []), ...o.items])];
                if (g.audio) g.audio.cash();
                o.bought = true;
            });
        },
        auto(M, m, o) {
            if (!o.p) return;
            const g = M.game;
            if (g.money < o.cost) g.money = o.cost + 100;
            if (g.mode !== 'foot' || dist(g.playerPos(), o.p) > 2) { stand(M, o.p); return; }
            M.press();
        },
    },

    // ------------------------------------------------------------------ leave the switch car
    switchcar: {
        start(M, m, o) { o.def.what = 'car'; o.def.leave = true; o.def.clean = true; STEPS.deliver.start(M, m, o); },
        update(M, m, o, dt) {
            const car = m.car;
            const r = STEPS.deliver.update(M, m, o, dt);
            if (r === 'done') {
                const p = planOf(M, m);
                if (p && car) { const c = car.group.position; p.planted = { x: Math.round(c.x * 10) / 10, z: Math.round(c.z * 10) / 10, yaw: +(car.yaw || 0).toFixed(3), kind: car.kind, paint: car.paintColor ?? null }; }
                M.game.ui.toast('The switch car is in place (on the board)', { kind: 'mission', key: 'scout', secs: 2.5 });
            }
            return r;
        },
        auto(M, m, o) { STEPS.deliver.auto(M, m, o); },
    },

    // ------------------------------------------------------------------ past the guards and the cameras
    sneak: {
        start(M, m, o) {
            const g = M.game, d = o.def;
            o.p = M.place(d.at, m, o);
            o.watch = [];
            o.sus = 0;
            if (!o.p) return;
            const R = g.roster, stealth = R ? R.skill('stealth') : 0.4;
            const base = hash(m.def.id + 'sneak') * Math.PI * 2;
            const n = d.guards || 2, c = d.cams || 1;
            for (let k = 0; k < n; k++) {
                const a = base + (k / n) * Math.PI * 2, r = 9 + (k % 2) * 4;
                const x = o.p.x + Math.cos(a) * r, z = o.p.z + Math.sin(a) * r;
                const w = { kind: 'guard', x, z, y: g.world.groundAt(x, z, 500), yaw0: Math.atan2(x - o.p.x, z - o.p.z), sweep: 0.9, rate: 0.35 + 0.1 * k, range: 11 * (1 - 0.35 * stealth), half: 0.55, ph: k * 1.7 };
                w.extra = M.extras.add('police_05', x, z, w.yaw0, { act: 'listen', tag: 'guard' });
                w.fan = M.heistProps.fan(w.range, w.half);
                o.watch.push(w);
            }
            for (let k = 0; k < c; k++) {
                const a = base + Math.PI / n + (k / Math.max(1, c)) * Math.PI * 2, r = 6;
                const x = o.p.x + Math.cos(a) * r, z = o.p.z + Math.sin(a) * r, y = g.world.groundAt(x, z, 500);
                const w = { kind: 'camera', x, z, y, yaw0: Math.atan2(x - o.p.x, z - o.p.z), sweep: 0.7, rate: 0.5, range: 13 * (1 - 0.3 * stealth), half: 0.4, ph: k * 2.3 };
                w.prop = M.heistProps.camera(x, y + 3.2, z, w.yaw0);
                w.fan = M.heistProps.fan(w.range, w.half);
                o.watch.push(w);
            }
            o.ring = M.ring(o.p);
            M.route(o.p, d.label || 'The door', 3);
        },
        update(M, m, o, dt) {
            const g = M.game;
            if (!o.p) return;
            if (m.approach !== 'quiet') return 'done';
            const P = g.playerPos(), t = m.t;
            let seen = 0;
            for (const w of o.watch) {
                w.yaw = w.yaw0 + Math.sin(t * w.rate + w.ph) * w.sweep;
                if (w.extra) w.extra.yaw = w.yaw;
                if (w.prop) M.heistProps.aim(w.prop, w.yaw);
                const dx = P.x - w.x, dz = P.z - w.z, d = Math.hypot(dx, dz);
                let s = 0;
                if (d < w.range && Math.abs(angle(Math.atan2(dx, dz) - w.yaw)) < w.half) s = 1 - 0.6 * d / w.range;
                if (d < 2.2 && w.kind === 'guard') s = 1;           // (bumped into)
                if (g.mode === 'drive') s *= 1.5;                    // (a car on the guards' path)
                seen = Math.max(seen, s);
                if (w.fan) M.heistProps.place(w.fan, w.x, w.y + 0.06, w.z, w.yaw, s > 0 ? 1 : Math.min(1, o.sus));
            }
            o.sus = seen > 0 ? o.sus + dt * (0.8 + seen) : Math.max(0, o.sus - dt * 0.35);
            if (o.sus >= 1.6) {
                if (g.crimes) { g.crimes.alarm(P.x, P.z, { secs: 30, call: 2, camera: true, text: 'Spotted: the alarm is ringing' }); g.crimes.setWanted(Math.max(2, g.police ? g.police.wanted : 0), 'Seen by the guards', { desc: true }); }
                const hk = specialist(planOf(M, m) && planOf(M, m).crew.gunman);
                if (hk) M.say(hk.id, (HAND_LINES[hk.id] || {}).bad || 'They saw us!', 3);
                return 'done';
            }
            M.note(o.sus > 0.05 ? `Being noticed: ${Math.round(o.sus / 1.6 * 100)} %` : 'Unseen: keep out of the guards\' and cameras\' view');
            if (dist(P, o.p) < 2.6 && g.mode === 'foot') return 'done';
        },
        end(M, m, o) {
            for (const w of o.watch || []) { if (w.extra) w.extra.gone = true; if (w.prop) M.heistProps.free(w.prop); if (w.fan) M.heistProps.free(w.fan); }
            if (o.ring) M.ring(null, o.ring);
        },
        auto(M, m, o) {
            if (!o.p) return;
            if (M.autoCaught) { o.sus = 9; return; }
            stand(M, o.p);
        },
    },

    // ------------------------------------------------------------------ a hired hand's moment
    crew: {
        start(M, m, o) {
            const p = planOf(M, m);
            o.hand = p ? specialist(p.crew[o.def.role]) : null;
            o.phase = 0;
            if (!o.hand) return;
            const forced = M.autoMistake && o.def.role in M.autoMistake ? M.autoMistake[o.def.role] : null;
            const tier = (defOf(M, m) || {}).tier || 1;
            const risk = (1 - o.hand.skill) * (0.35 + 0.04 * tier);
            o.bad = forced !== null ? !!forced : hash(`${m.def.id}:${o.def.role}:${m.stats.retries}:${Math.floor(M.game.playTime)}`) < risk;
            M.say(o.hand.id, (HAND_LINES[o.hand.id] || {}).go || 'Ready.', 3);
            M.game.nav.clear('objective');
        },
        update(M, m, o) {
            if (!o.hand) return 'done';
            if (o.phase === 0 && o.t > 2.6) {
                o.phase = 1;
                const L = HAND_LINES[o.hand.id] || {};
                M.say(o.hand.id, o.bad ? L.bad || 'That went wrong.' : L.ok || 'Done.', 3);
                if (o.bad) this.mistake(M, m, o);
            }
            if (o.t > 4.2) return 'done';
            M.note(`${o.hand.name} (${o.def.role})`);
        },
        mistake(M, m, o) {
            const g = M.game, C = g.crimes, P = g.playerPos(), cur = g.police ? g.police.wanted : 0;
            (m.mistakes || (m.mistakes = [])).push(o.def.role);
            const why = { alarm: `${o.hand.name} tripped the alarm`, hurt: `${o.hand.name} started shooting`, late: `${o.hand.name} was seen bringing the car` }[o.def.fail] || `${o.hand.name} made a mistake`;
            g.ui.message(why, 3.5);
            if (o.def.fail === 'alarm' && C) { C.alarm(P.x, P.z, { secs: 30, call: 2, camera: true }); C.setWanted(Math.max(2, cur), why, { desc: true }); }
            else if (o.def.fail === 'hurt') { if (g.weapons) g.weapons.damagePlayer(20, P.x + 3, P.z); if (C) C.setWanted(Math.min(5, Math.max(3, cur + 1)), why, { gun: true }); }
            else if (o.def.fail === 'late' && C) C.setWanted(Math.min(5, Math.max(2, cur + 1)), why, { desc: true });
        },
        auto(M, m, o) { o.t = Math.max(o.t, o.phase === 0 ? 2.7 : 4.3); },
    },

    // ------------------------------------------------------------------ loot bags with weight
    bags: {
        start(M, m, o) {
            o.p = M.place(o.def.at, m, o) || M.game.playerPos();
            const h = defOf(M, m) || {}, B = h.bags || { n: 3, kg: 15 };
            o.kg = B.kg;
            o.items = [];
            for (let k = 0; k < B.n; k++) {
                const a = (k / B.n) * Math.PI * 2, r = 1.3;
                o.items.push({ x: o.p.x + Math.cos(a) * r, z: o.p.z + Math.sin(a) * r, it: M.items.put('bag', o.p.x + Math.cos(a) * r, o.p.z + Math.sin(a) * r), taken: false });
            }
            m.bagsTotal = B.n; m.bagKg = B.kg; m.bags = m.bags || 0;
            o.doing = false;
            M.route(o.p, 'The bags', 4);
        },
        update(M, m, o) {
            const g = M.game, P = g.playerPos();
            const left = o.items.filter((b) => !b.taken);
            if (!left.length) return 'done';
            M.note(`Bags: ${m.bags} of ${m.bagsTotal} (${m.bags * o.kg} kg: heavier is slower)${m.bags ? ' · walk away to leave the rest' : ''}`);
            if (m.bags > 0 && dist(P, o.p) > 25) return 'done';
            if (g.mode !== 'foot' || o.doing) return;
            const b = left.find((x) => dist(P, x) < 2.4) || (dist(P, o.p) < 2.6 ? left[0] : null);
            if (!b) return;
            M.prompt(`E: take a bag (${o.kg} kg)`, () => {
                const C = g.crimes, fin = () => { o.doing = false; b.taken = true; M.items.take(b.it); m.bags++; if (g.audio) g.audio.cash(); };
                o.doing = true;
                if (C) C.timed('Filling a bag', 1.2, { still: true, freeze: true, done: fin, cancel: () => { o.doing = false; } }); else fin();
            });
        },
        end(M, m, o) { for (const b of o.items || []) if (!b.taken) M.items.take(b.it); },
        auto(M, m, o) {
            for (const b of o.items) if (!b.taken) { b.taken = true; M.items.take(b.it); m.bags++; }
        },
    },

    // ------------------------------------------------------------------ the vault door: drilled, or blown
    blow: {
        start(M, m, o) {
            const g = M.game, p = planOf(M, m);
            o.charges = !!(g.explosives && p && (p.gear || []).includes('explosives'));
            if (o.charges) { o.def.verb = 'set the breaching charge'; o.def.bar = 'Setting the charge'; o.def.secs = Math.max(3, (o.def.secs || 5) - 2); }
            STEPS.plant.start(M, m, o);
        },
        update(M, m, o, dt) {
            const r = STEPS.plant.update(M, m, o, dt);
            if (r === 'done') {
                const g = M.game, P = g.playerPos(), h = defOf(M, m) || {};
                const D = g.destruction;
                if (o.charges && D && D.fx && D.fx.fireball) {
                    // (a blast for the eye and the ear, a few metres off: the door, not the people)
                    const x = o.p.x + 2.5, z = o.p.z + 2.5, y = g.world.groundAt(x, z, P.y + 3) + 1;
                    try { D.fx.fireball(x, y, z, 2.5); if (g.audio && g.audio.explosion) g.audio.explosion(x, y, z, 1.2); if (g.rig) g.rig.addShake(0.8); } catch (e) { /* the effects are someone else's */ }
                }
                if (o.charges && m.approach === 'loud' && g.slowmo) g.slowmo.event('vault', { x: o.p.x, y: g.world.groundAt(o.p.x, o.p.z, P.y + 3), z: o.p.z }, {});      // SLOW-MOTION MOMENTS: the vault door blows (game/slowmo.js)
                if (g.crimes && m.approach === 'loud') g.crimes.setWanted(Math.max((h.stars || {}).loud || 4, g.police ? g.police.wanted : 0), o.charges ? 'A vault was blown' : 'A vault was drilled', { desc: true, gun: true });
            }
            return r;
        },
        end(M, m, o) { STEPS.plant.end(M, m, o); },
        auto(M, m, o) { STEPS.plant.auto(M, m, o); },
    },

    // ------------------------------------------------------------------ the getaway car
    getaway: {
        start(M, m, o) {
            const g = M.game, p = planOf(M, m), h = defOf(M, m) || {};
            const P = g.playerPos();
            o.kind = p && p.getaway ? p.getaway : (h.getaway || ['saloon'])[0];
            const k = M.where.kerb(P.x + 6, P.z + 6, 'kerb', 120) || { x: P.x + 6, z: P.z + 6, yaw: 0 };
            o.p = { x: k.x, z: k.z, yaw: k.yaw };
            M.cars.spawn({ kind: o.kind, paint: 0x23262b, mode: 'park' }, k.x, k.z, k.yaw || 0, (car) => { o.car = car; car.mission = 'getaway'; });
            M.route(o.p, 'Getaway car', 6);
        },
        update(M, m, o) {
            const g = M.game;
            if (o.car && !g.vehicles.includes(o.car)) return 'fail:The getaway car is gone';
            if (!o.car || g.vehicle !== o.car) return;
            m.car = o.car;
            const h = defOf(M, m) || {}, p = planOf(M, m) || {};
            const approach = m.approach;
            // a quiet job is done being quiet: the police on the way out do not make it "go loud"
            // (missions.js turns a quiet heist loud at two stars; the escape is not the job)
            if (m.approach === 'quiet') { m.quietOut = true; m.approach = 'escape'; }
            const path = (h.paths || []).find((x) => x.id === p.path) || (h.paths || [])[0] || { heat: 0 };
            const carHeat = (GETAWAY_CARS[o.kind] || {}).heat || 0;
            const stars = Math.max(1, Math.min(5, ((h.stars || {})[approach] || 2) + (path.heat || 0) + carHeat));
            const C = g.crimes;
            if (C) {
                C.setWanted(Math.max(stars, g.police ? g.police.wanted : 0), o.def.why || 'A robbery', { desc: true, gun: approach === 'loud' });
                if (C.response) { if (stars >= 3 || approach === 'loud') C.response.setRoadBlocks('on'); if (stars >= 4) C.response.setHelicopter('on'); }
            }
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

    // ------------------------------------------------------------------ change cars at the planted one
    swap: {
        start(M, m, o) {
            const g = M.game, p = planOf(M, m);
            const pl = p && p.planted && Number.isFinite(p.planted.x) ? p.planted : null;
            o.p = pl ? { x: pl.x, z: pl.z, yaw: pl.yaw } : M.place(o.def.at, m, o);
            if (!o.p) return;
            const k = pl ? { x: pl.x, z: pl.z, yaw: pl.yaw } : M.where.kerb(o.p.x, o.p.z, 'kerb', 200) || o.p;
            o.kind = pl && pl.kind ? pl.kind : 'saloon';
            M.cars.spawn({ kind: o.kind, paint: pl && pl.paint !== null && pl.paint !== undefined ? pl.paint : 0x7a7f86, mode: 'park' }, k.x, k.z, k.yaw || 0, (car) => { o.car = car; car.mission = 'swap'; });
            M.route(o.p, o.def.label || 'Switch car', 8);
        },
        update(M, m, o) {
            const g = M.game;
            if (!o.p) { o.p = M.place(o.def.at, m, o); return; }
            if (!o.car) return;
            if (g.vehicle !== o.car) { if (dist(g.playerPos(), o.p) < 25) M.note('Out of this car and into the switch car'); return; }
            const old = m.car;
            m.car = o.car;
            if (old && old !== o.car) { m.keepCars = m.keepCars || []; }
            const C = g.crimes, w = g.police ? g.police.wanted : 0;
            if (C && w > 0) { const n = Math.max(0, w - 2); if (n === 0) C.clearWanted('They are looking for the other car', {}); else C.setWanted(n, 'They are looking for the other car', {}); }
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

    // ------------------------------------------------------------------ the drop
    drop: {
        start(M, m, o) { o.def.what = 'any'; o.def.clean = true; STEPS.deliver.start(M, m, o); },
        update(M, m, o, dt) { const r = STEPS.deliver.update(M, m, o, dt); if (r === 'done') m.dropped = true; return r; },
        auto(M, m, o) { STEPS.deliver.auto(M, m, o); },
    },
};
