// A scripted play-through of a city (round 22): everything a city offers is started and finished once.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=newyork node web/test/city_play.mjs [--only missions,acts,life,shops,law,rides,map] [--ids a,b]
//
// A new game is started in the city, then, by script (the game's own steps, with the player and the car put where a
// player would go):
//   missions   every side job, every set-up and every heist of the city's one act is started and played to its end by the
//              missions' own stand-in player (missions.auto). For each step that has a place: the place is inside the
//              world, on dry land (or on water where the step is one for a boat), not on a roof or inside a building, and
//              the GPS finds a route to it. Every line the mission shows is read for the names of Miami.
//   acts       one of each kind of activity, race and service job on the map (activities_map.js selfTest: the marker,
//              the objective, the result)
//   life       one of each kind of the street's own pastimes (sidelife.js selfTest)
//   shops      a gun shop (a gun bought), a tuning garage (a repair and an upgrade bought), a body shop (opened at its
//              door), a home and a business bought with the money for them (property.js), a store's counter
//   law        a knock-out and waking at the hospital; three stars, the chase, the arrest; each ends on a pavement on dry
//              land, outside every building
//   map        the map screen draws land beyond an inland edge and water beyond a water edge, its credit line names the
//              city, the minimap is drawn, the GPS finds a route across the map and to a hospital
//   rides      the helicopter at a flight point and a boat at a boat spot: got into, flown up and along, sailed, got out of;
//              the Flights app lists the other cities
// Exit code 1 when anything does not finish, a place is wrong, a line names Miami, or the page reports an error.
import path from 'node:path';
import fs from 'node:fs';
import { CITY, openCity, play, shotDir } from './lib/city.mjs';
import { GUNS } from '../src/data/guns.js';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const only = arg('only', '').split(',').filter(Boolean), ids = arg('ids', '').split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(k);
const log = (m) => console.log(`[city_play] ${CITY} ${m}`);
let code = 0, o = null;
const fails = [];
const fail = (m) => { fails.push(m); console.log(`[city_play] ${CITY} FAIL ${m}`); code = 1; };
// names that belong to Miami and its land: none may be shown in another city
const MIAMI_WORDS = ['Miami', 'Brickell', 'Biscayne', 'Wynwood', 'Little Havana', 'South Beach', 'Ocean Drive', 'Coconut Grove', 'Coral Gables', 'Key Biscayne', 'Everglades', 'Florida', 'Meridian', 'Brightwater', 'Cedar Fork',
    'MacArthur', 'Overtown', 'Allapattah', 'Little Haiti', 'PortMiami', 'Mara ', 'Dez ', 'Lena ', 'Tomas ', 'Vance', 'Okafor', 'Castell', 'the Keys', 'Florida Keys', 'Islamorada', 'Calle Verde', 'Lumen Yards', 'Northgate', 'Maple Glen', 'Northshore', 'Big Cypress', 'sawgrass', 'Harborside', 'Glades', 'Sunset Heights', 'Old Quarter', 'Rustbelt', 'Harlow'];

const deadline = setTimeout(() => { console.error(`[city_play] ${CITY} timed out`); process.exit(3); }, 39 * 60 * 1000);
try {
    o = await openCity(CITY);
    const page = o.page;
    await play(page);
    const ev = (fn, a) => page.evaluate(fn, a);
    // helpers in the page
    await ev((WORDS) => {
        const g = window.__NH, w = g.world, plan = w.plan;
        const T = window.__T = {};
        const env = window.__NH_sweepEnv(), B = env.bounds;
        T.frames = (n) => new Promise((r) => { const f0 = g.stats.frames, t0 = performance.now(); const t = () => (g.stats.frames >= f0 + n || performance.now() - t0 > 20000 ? r() : setTimeout(t, 10)); t(); });
        // what is wrong with a place a player is sent to (null: nothing)
        T.place = (x, z, y, o = {}) => {
            if (!Number.isFinite(x) || !Number.isFinite(z)) return 'no place';
            if (x < B.x0 + 20 || x > B.x1 - 20 || z < B.z0 + 20 || z > B.z1 - 20) return `outside the map (${Math.round(x)}, ${Math.round(z)})`;
            const h = plan.heightAt(x, z);
            if (!o.water && h < 0.2) return `in the water (${Math.round(x)}, ${Math.round(z)}; ${h.toFixed(1)} m)`;
            if (o.water && h > 0.5) return `a place for a boat on land (${Math.round(x)}, ${Math.round(z)})`;
            if (!o.water && !o.indoor && !(o.high && Number.isFinite(y) && y > h + 4) && plan.tidy && plan.tidy.inMapBuilding(x, z, h, 1.2)) return `inside a building (${Math.round(x)}, ${Math.round(z)})`;
            if (!o.water && !o.high && Number.isFinite(y) && y > w.groundAt(x, z, 1e9) + 6 && y > h + 6) return `${(y - h).toFixed(0)} m above the ground (${Math.round(x)}, ${Math.round(z)})`;
            return null;
        };
        T.where = (x, z) => `${w.districtName(x, z)} (${Math.round(x)}, ${Math.round(z)})`;
        T.words = (s) => WORDS.filter((k) => String(s).includes(k));
        T.rest = () => {
            const M = g.missions;
            if (M.current) M.abort();
            if (M.screens.endShown) M.screens.endAct('ok');
            if (g.activities.current) g.activities.endActivity();
            if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); g.ui.showHud(true); }
            g.debugCam = null;
            if (g.crimes) g.crimes.clearWanted('', { quiet: true });
            g.police.wanted = 0; g.police.bustTimer = 0;
            g.weapons.down = false; g.weapons.health = 100;
            M.autoMistake = null; M.autoCaught = false; M.autoLost = undefined; M.autoSnap = false;
        };
        // everything the game writes on the screen or sends to the phone while a thing is played
        T.said = [];
        const um = g.ui.message.bind(g.ui); g.ui.message = (t, ...r) => { if (t) T.said.push(String(t)); return um(t, ...r); };
        const ub = g.ui.big.bind(g.ui); g.ui.big = (t, ...r) => { if (t) T.said.push(String(t)); return ub(t, ...r); };
        T.phoneN = g.phone.messages.length;
        T.takeSaid = () => { const out = T.said.splice(0); for (const m of g.phone.messages.slice(0, Math.max(0, g.phone.messages.length - T.phoneN))) out.push(`${m.from}: ${m.text}`); T.phoneN = g.phone.messages.length; return out; };
        T.home = { x: g.playerPos().x, z: g.playerPos().z };
        // back to the street where the game began, in the player's own car
        T.back = async () => { T.rest(); const nr = plan.nearestRoad(T.home.x, T.home.z, 600), s = g.laneSpot(nr.edge, nr.t); if (g.mode !== 'drive' && g.ownCar) g.enterVehicle(g.ownCar, true); if (g.vehicle) { g.vehicle.place(s.x, w.groundAt(s.x, s.z), s.z, s.yaw); g.vehicle.vel.set(0, 0, 0); } await T.frames(3); };
    }, MIAMI_WORDS);
    if (process.env.NH_ROUNDS) await ev((n) => { window.__ROUNDS = n; window.__WALL = n * 400; }, +process.env.NH_ROUNDS);
    const start = await ev(() => { const g = window.__NH, P = g.playerPos(); return { where: window.__T.where(P.x, P.z), cast: g.roster.chars.map((c) => c.name), money: g.money }; });
    log(`a new game in ${start.where}; the four: ${start.cast.join(', ')}`);

    // ------------------------------------------------------------------ missions
    if (want('missions')) {
        const list = await ev(() => window.__NH.missions.list().map((d) => ({ id: d.id, kind: d.kind || 'mission', name: d.name })));
        const todo = ids.length ? list.filter((d) => ids.includes(d.id)) : list;
        const left = await ev(() => window.__NH.missions.cityLeftOut || []);
        if (left.length) log(`not offered in this city (they need a place it does not have): ${left.join(', ')}`);
        log(`missions: ${list.length} (${['side', 'setup', 'heist'].map((k) => `${list.filter((d) => d.kind === k).length} ${k}`).join(', ')})`);
        let done = 0; const t0 = Date.now();
        for (const d of todo) {
            const r = await ev(async (id) => {
                const g = window.__NH, M = g.missions, T = window.__T, def = M.defs.get(id);
                await T.back(); T.takeSaid();
                g.money = Math.max(g.money, 250000);
                M.state.done.prologue = { n: 1, best: 1 };
                if (def.kind === 'heist') for (const s of def.setups || []) M.state.done[s.id] = { n: 1, best: 1 };
                const inf = M.info(id) || {}, texts = [def.name, inf.name || '', inf.blurb || '', inf.giver || ''], places = [], steps = [];
                if (!M.start(id, { force: true, fresh: true })) return { err: `did not start${M.locked(def) ? ` (locked: ${M.locked(def)})` : ''}` };
                g.noDraw = true;
                let last = null, rounds = 0;
                const t0 = performance.now();
                for (; rounds < (window.__ROUNDS || 420) && M.current && !M.current.failed && performance.now() - t0 < (window.__WALL || 90000); rounds++) {
                    const m = M.current, s = m.o;
                    if (s && last !== s) {
                        last = s;
                        const t = s.def.type, p = s.p || s.from || null;
                        steps.push(t);
                        if (s.def.text) texts.push(s.def.text);
                        if (m.note) texts.push(String(m.note));
                        if (p && Number.isFinite(p.x)) {
                            const water = /boat|sail|swim|dive|sea|water|dock/.test(t) || !!s.def.water || !!s.def.boat || s.def.what === 'boat' || !!(s.def.at && s.def.at.water) || g.world.plan.heightAt(p.x, p.z) < 0.2 && !!(g.vehicle && g.vehicle.type === 'boat');
                            const bad = T.place(p.x, p.z, p.y, { water, indoor: /inside|vault|room|floor|interior|rob|safe|crack|bags|loot|hack|guard|sneak|photo/.test(t) || !!s.def.inside || Number.isFinite(p.floor), high: /roof|heli|fly|air|jump|para/.test(t) });
                            let route = 0; try { route = g.nav.routeTo(p.x, p.z); } catch (e) { route = NaN; }
                            places.push({ t, bad: bad || (!water && !Number.isFinite(route) ? `no route to it (${Math.round(p.x)}, ${Math.round(p.z)})` : null), where: T.where(p.x, p.z) });
                        }
                    }
                    M.auto();
                    for (let k = 0; k < 12; k++) { g.frame(); if (!M.current) break; }
                    // (the stand-in player's own limits, the same in Miami: 'walk away' is sent to a kerb that can be too near, and a
                    // building to go into may still be coming in round a player who was put there a moment ago)
                    if (M.current && M.current.o === s && s) {
                        s.__n = (s.__n || 0) + 1;
                        if (s.def.type === 'escape' && s.__n > 12 && s.__n % 6 === 0) { const P = g.playerPos(), far = (s.def.dist || 300) + 120; for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nr = g.world.plan.nearestRoad(P.x + ax * far, P.z + az * far, 300); if (nr && g.world.plan.heightAt(nr.x, nr.z) > 0.5) { if (g.mode === 'drive') g.vehicle.place(nr.x, g.world.groundAt(nr.x, nr.z), nr.z, 0); else g.player.place(nr.x, g.world.groundAt(nr.x, nr.z, 1e9), nr.z, 0); break; } } }
                        if (s.def.type === 'enter' && s.__n % 6 === 0) { g.noDraw = false; for (let k = 0; k < 20; k++) g.frame(); g.noDraw = true; }
                    }
                }
                const c = M.current, s = c && c.o;
                const res = M.lastResult;
                if (M.screens.endShown) M.screens.endAct('ok');
                g.noDraw = false;
                const out = { done: !c, failed: !!(c && c.failed), stuck: s ? `${s.def.type} (step ${c.i}): ${s.def.text || ''}${c.note ? ` [${c.note}]` : ''}` : null, rounds, steps: steps.length, places, texts: texts.concat(T.takeSaid()), res: res ? { ok: res.ok !== false, pay: res.pay || res.money || 0 } : null };
                if (c) M.abort();
                T.rest();
                return out;
            }, d.id).catch((e) => ({ err: String(e.message || e).split('\n')[0] }));
            if (r.err) { fail(`${d.kind} "${d.name}" (${d.id}): ${r.err}`); continue; }
            const badPlaces = r.places.filter((p) => p.bad);
            const words = [...new Set(r.texts.flatMap((t) => MIAMI_WORDS.filter((k) => String(t).includes(k)).map((k) => { const i = String(t).indexOf(k); return `"${k.trim()}" in "...${String(t).slice(Math.max(0, i - 60), i + 40)}"`; })))];
            if (!r.done) fail(`${d.kind} "${d.name}" (${d.id}) did not finish: ${r.failed ? 'failed' : 'stopped'} at ${r.stuck}`);
            for (const p of badPlaces) fail(`${d.kind} "${d.name}" (${d.id}), step ${p.t}: ${p.bad}, ${p.where}`);
            for (const w of words.slice(0, 3)) fail(`${d.kind} "${d.name}" (${d.id}) names Miami: ${w}`);
            if (r.done && !badPlaces.length && !words.length) done++;
            if (arg('verbose', '')) log(`  ${d.kind} ${d.id}: ${r.done ? 'finished' : 'NOT finished'}, ${r.steps} steps, ${r.places.length} places (${[...new Set(r.places.map((p) => p.where.replace(/ \(.*/, '')))].slice(0, 4).join(', ')})`);
        }
        log(`missions: ${done} of ${todo.length} played to the end with every place right, in ${Math.round((Date.now() - t0) / 1000)} s`);
    }

    // ------------------------------------------------------------------ activities, races, service jobs
    if (want('acts')) {
        await ev(() => window.__T.back());
        const kinds = await ev(() => window.__NH.activities.map.testKinds());
        let ok = 0; const none = [];
        for (const k of kinds) {
            const r = await ev(async (k) => {
                const g = window.__NH, T = window.__T;
                T.rest(); T.takeSaid(); g.money = Math.max(g.money, 5000);
                const sites = k === 'package' ? g.activities.map.packages : k === 'card' ? g.activities.map.cards : g.activities.map.sites.filter((s) => s.kind === k);
                const bad = sites.map((s) => T.place(s.x, s.z, s.y, { high: k === 'package' && Number.isFinite(s.y), water: /boat|fish|surf|sail|jetski/.test(k) && g.world.plan.heightAt(s.x, s.z) < 0.2 })).filter(Boolean);
                let res; try { res = await Promise.race([g.activities.map.selfTest(k), new Promise((r) => setTimeout(() => r({ ok: false, note: 'took more than three minutes' }), 180000))]); } catch (e) { res = { ok: false, note: String(e.message || e) }; }
                const P = g.playerPos();
                return { ...res, n: sites.length, bad: [...new Set(bad)].slice(0, 3), badN: bad.length, said: T.takeSaid(), after: T.place(P.x, P.z, undefined, { water: g.mode === 'drive' && g.vehicle && g.vehicle.type === 'boat' }) };
            }, k).catch((e) => ({ ok: false, note: String(e.message || e).split('\n')[0], n: 0, bad: [], said: [] }));
            const words = [...new Set((r.said || []).concat([r.note || '']).flatMap((t) => MIAMI_WORDS.filter((w) => String(t).includes(w)).map((w) => { const i = String(t).indexOf(w); return `"${w.trim()}" in "...${String(t).slice(Math.max(0, i - 60), i + 40)}"`; })))];
            if (/^none/.test(r.note || '') || (!r.n && r.ok)) none.push(k);
            if (!r.ok) fail(`activity ${k}: ${r.note}`);
            if (r.badN) fail(`activity ${k}: ${r.badN} of its ${r.n} places are wrong, e.g. ${r.bad.join('; ')}`);
            for (const w of words.slice(0, 2)) fail(`activity ${k} names Miami: ${w}`);
            if (r.ok && !r.badN && !words.length) ok++;
            if (arg('verbose', '')) log(`  ${k}: ${r.ok ? 'ok' : 'NOT ok'} (${r.n} on the map) ${String(r.note || '').slice(0, 140)}`);
            await ev(() => window.__T.back());
        }
        log(`activities, races and service jobs: ${ok} of ${kinds.length} kinds played${none.length ? `; not in this city: ${none.join(', ')}` : ''}`);
    }

    // ------------------------------------------------------------------ the street's pastimes
    if (want('life')) {
        const kinds = await ev(() => (window.__NH.sidelife ? window.__NH.sidelife.kinds() : []));
        let ok = 0; const none = [];
        for (const k of kinds) {
            const r = await ev(async (k) => {
                const g = window.__NH, T = window.__T;
                T.rest(); T.takeSaid(); g.money = Math.max(g.money, 5000);
                let res; try { res = await Promise.race([g.sidelife.selfTest(k, T.frames), new Promise((r) => setTimeout(() => r({ ok: false, note: 'took more than three minutes' }), 180000))]); } catch (e) { res = { ok: false, note: String(e.message || e) }; }
                return { ...res, said: T.takeSaid() };
            }, k).catch((e) => ({ ok: false, note: String(e.message || e).split('\n')[0], said: [] }));
            const words = [...new Set((r.said || []).concat([r.note || '']).flatMap((t) => MIAMI_WORDS.filter((w) => String(t).includes(w)).map((w) => { const i = String(t).indexOf(w); return `"${w.trim()}" in "...${String(t).slice(Math.max(0, i - 60), i + 40)}"`; })))];
            if (/none on the map/.test(r.note || '')) { none.push(k); ok++; }
            else if (!r.ok) fail(`pastime ${k}: ${r.note}`);
            else ok++;
            for (const w of words.slice(0, 2)) fail(`pastime ${k} names Miami: ${w}`);
            if (arg('verbose', '')) log(`  ${k}: ${r.ok ? 'ok' : 'NOT ok'} ${String(r.note || '').slice(0, 140)}`);
            await ev(() => window.__T.back());
        }
        log(`pastimes: ${ok} of ${kinds.length} kinds${none.length ? `; not in this city: ${none.join(', ')}` : ''}`);
    }

    // ------------------------------------------------------------------ shops and property
    if (want('shops')) {
        await ev(() => window.__T.back());
        const r = await ev(async (GUN_IDS) => {
            const g = window.__NH, T = window.__T, w = g.world, out = [];
            const P = g.playerPos();
            const nearest = (list) => { let b = null, bd = 1e18; for (const s of list || []) { const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd) { bd = d; b = s; } } return b; };
            const closeAll = () => { for (const k of ['gunshop', 'garage', 'bodyshop', 'stores']) { try { if (g[k] && g[k].close) g[k].close(); } catch (e) { /* not open */ } } T.rest(); };
            g.money = 2000000;
            // a gun shop: every one on dry land at a street; a gun bought at the nearest
            try {
                const all = g.gunshop.markers, bad = all.map((m) => T.place(m.x, m.z)).filter(Boolean);
                const m = nearest(all), m0 = g.money;
                g.gunshop.open(m);
                const L = g.gunshop.L, id = GUN_IDS.find((x) => !L.has(x));
                if (id) g.gunshop.act({ do: 'buy', v: id });
                const ok = !!id && L.has(id) && g.money < m0;
                closeAll();
                out.push({ what: 'gun shop', ok: ok && !bad.length, note: `${all.length} gun shops${bad.length ? `, ${bad.length} wrongly placed: ${bad[0]}` : ''}; at "${m.name || 'the nearest'}" in ${T.where(m.x, m.z)} ${ok ? `a ${id} was bought for $${m0 - g.money}` : `nothing could be bought (${id})`}` });
            } catch (e) { out.push({ what: 'gun shop', ok: false, note: String(e.message || e) }); closeAll(); }
            // a tuning garage: a repair and an upgrade
            try {
                const all = g.activities.markers.filter((x) => x.type === 'garage'), bad = all.map((m) => T.place(m.x, m.z)).filter(Boolean);
                const m = nearest(all), m0 = g.money;
                if (g.mode !== 'drive') g.enterVehicle(g.ownCar, true);
                g.vehicle.place(m.x, w.groundAt(m.x, m.z), m.z, 0); g.vehicle.vel.set(0, 0, 0); await T.frames(3);
                g.garage.open(m);
                g.garage.buy('repair', 1); g.garage.buy('up_engine', 1);
                const ok = g.money < m0;
                closeAll();
                out.push({ what: 'tuning garage', ok: ok && !bad.length, note: `${all.length} garages${bad.length ? `, ${bad.length} wrongly placed: ${bad[0]}` : ''}; at "${(m.data && m.data.name) || m.name || 'the nearest'}" in ${T.where(m.x, m.z)} ${ok ? `a repair and an engine upgrade for $${m0 - g.money}` : 'nothing could be bought'}` });
            } catch (e) { out.push({ what: 'tuning garage', ok: false, note: String(e.message || e) }); closeAll(); }
            // a body shop
            try {
                const all = g.bodyshop.shops || [], bad = all.map((m) => T.place(m.x, m.z)).filter(Boolean);
                const m = nearest(all);
                if (!m) out.push({ what: 'body shop', ok: false, note: 'none' });
                else {
                    if (g.mode !== 'drive') g.enterVehicle(g.ownCar, true);
                    g.vehicle.place(m.x, w.groundAt(m.x, m.z), m.z, m.yaw || 0); g.vehicle.vel.set(0, 0, 0); await T.frames(3);
                    const m0 = g.money;
                    g.bodyshop.open(m); await T.frames(3);
                    const opened = g.state !== 'playing' || !!g.modal || !!g.bodyshop.shop || !!g.bodyshop.cur;
                    closeAll(); await T.frames(2);
                    out.push({ what: 'body shop', ok: opened && !bad.length, note: `${all.length} body shops${bad.length ? `, ${bad.length} wrongly placed: ${bad[0]}` : ''}; "${m.name || 'the nearest'}" in ${T.where(m.x, m.z)} ${opened ? 'opens' : 'did not open'} (money ${m0 === g.money ? 'kept' : 'spent'})` });
                }
            } catch (e) { out.push({ what: 'body shop', ok: false, note: String(e.message || e) }); closeAll(); }
            // property: every site on dry land; the cheapest home and the cheapest business bought
            try {
                const L = g.property.list(), bad = L.map((s) => T.place(s.x, s.z, undefined, { indoor: true })).filter(Boolean);
                const homes = L.filter((s) => s.kind === 'home' && !s.owned).sort((a, b) => a.price - b.price), biz = L.filter((s) => s.kind !== 'home' && !s.owned).sort((a, b) => a.price - b.price);
                const notes = [];
                let ok = !bad.length && L.length > 0;
                for (const s of [homes[0], biz[0]]) { if (!s) continue; g.money = Math.max(g.money, s.price + 1000); const e = g.property.buy(s.id); const own = !!g.property.own[s.id]; if (!own) ok = false; notes.push(`${s.name} (${s.kind}) in ${T.where(s.x, s.z)} for $${s.price}: ${own ? 'bought' : `refused (${e})`}`); }
                out.push({ what: 'property', ok, note: `${L.length} places to buy (${homes.length} homes, ${biz.length} businesses)${bad.length ? `, ${bad.length} wrongly placed: ${bad[0]}` : ''}; ${notes.join('; ')}`, names: L.map((s) => s.name) });
            } catch (e) { out.push({ what: 'property', ok: false, note: String(e.message || e) }); }
            // hospitals, police stations, taxi ranks, the stores and banks: where they are
            for (const [what, list] of [['hospitals', w.content.spots.hospitals], ['police stations', w.content.spots.police], ['taxi ranks', w.content.spots.taxi], ['banks', g.crimes.places.banks], ['stores to rob', g.crimes.places.stores], ['homes of the four', g.crimes.places.homes], ['fences', g.crimes.places.fences], ['chop shops', g.crimes.places.chops]]) {
                const all = (list || []).filter(Boolean), bad = all.map((m) => T.place(m.x, m.z, undefined, { indoor: /banks|stores|homes|fences|chop/.test(what) })).filter(Boolean);
                out.push({ what, ok: all.length > 0 && !bad.length, note: `${all.length}${bad.length ? `, ${bad.length} wrongly placed: ${bad[0]}` : ''}`, names: all.map((s) => s.name).filter(Boolean) });
            }
            return out;
        }, GUNS.filter((x) => x.$ > 0).map((x) => x.id)).catch((e) => [{ what: 'shops', ok: false, note: String(e.message || e).split('\n')[0] }]);
        for (const s of r) {
            if (!s.ok) fail(`${s.what}: ${s.note}`); else log(`${s.what}: ${s.note}`);
            const words = [...new Set((s.names || []).concat([s.note]).flatMap((t) => MIAMI_WORDS.filter((w) => String(t).includes(w)).map((w) => { const i = String(t).indexOf(w); return `"${w.trim()}" in "...${String(t).slice(Math.max(0, i - 60), i + 40)}"`; })))];
            for (const w of words.slice(0, 3)) fail(`${s.what} names Miami: ${w}`);
        }
    }

    // ------------------------------------------------------------------ hospital, chase, arrest
    if (want('law')) {
        await ev(() => window.__T.back());
        const r = await ev(async () => {
            const g = window.__NH, T = window.__T, out = [];
            // knocked out: wake at the hospital
            try {
                T.rest(); T.takeSaid();
                const m0 = g.money = 5000;
                g.weapons.knockOut();
                const t0 = performance.now();
                while (g.weapons.down && performance.now() - t0 < 30000) await T.frames(5);
                await T.frames(10);
                const P = g.playerPos(), bad = T.place(P.x, P.z, P.y), h = (g.world.content.spots.hospitals || []).reduce((b, s) => Math.min(b, Math.hypot(s.x - P.x, s.z - P.z)), 1e9);
                const said = T.takeSaid();
                out.push({ what: 'hospital visit', ok: !g.weapons.down && !bad && h < 12 && g.money < m0, note: `knocked out, woke ${h.toFixed(0)} m from a hospital in ${T.where(P.x, P.z)}${bad ? `: ${bad}` : ''}; the bill $${m0 - g.money}; "${said.filter((s) => !/DOWN/.test(s))[0] || ''}"`, said });
            } catch (e) { out.push({ what: 'hospital visit', ok: false, note: String(e.message || e) }); }
            // three stars: police come; then the arrest
            try {
                T.rest(); await T.back(); T.takeSaid();
                g.money = 5000;
                g.crimes.setWanted ? g.crimes.setWanted(3, 'test') : (g.police.wanted = 3);
                if (g.police.wanted < 3) g.police.wanted = 3;
                const t0 = performance.now(); let units = 0;
                while (performance.now() - t0 < 60000 && units < 1) { await T.frames(20); units = g.police.units.length; if (g.police.wanted < 3) g.police.wanted = 3; }
                const P0 = g.playerPos();
                const near = g.police.units.map((u) => Math.round(Math.hypot(u.car.group.position.x - P0.x, u.car.group.position.z - P0.z))).sort((a, b) => a - b);
                const badUnits = g.police.units.map((u) => T.place(u.car.group.position.x, u.car.group.position.z)).filter(Boolean);
                const m0 = g.money;
                g.police.bust(g);
                await T.frames(20);
                const P = g.playerPos(), bad = T.place(P.x, P.z, P.y, { indoor: true });
                const said = T.takeSaid();
                out.push({ what: 'police chase and arrest', ok: units > 0 && !badUnits.length && g.police.wanted === 0 && g.money < m0 && !bad, note: `three stars: ${units} police cars came (the nearest ${near[0]} m away)${badUnits.length ? `, ${badUnits.length} of them wrongly placed: ${badUnits[0]}` : ''}; arrested in ${T.where(P.x, P.z)}${bad ? `: ${bad}` : ''}, fined $${m0 - g.money}, the stars gone: ${g.police.wanted === 0}`, said });
                T.rest();
            } catch (e) { out.push({ what: 'police chase and arrest', ok: false, note: String(e.message || e) }); }
            return out;
        }).catch((e) => [{ what: 'law', ok: false, note: String(e.message || e).split('\n')[0] }]);
        for (const s of r) {
            if (!s.ok) fail(`${s.what}: ${s.note}`); else log(`${s.what}: ${s.note}`);
            const words = [...new Set((s.said || []).flatMap((t) => MIAMI_WORDS.filter((w) => String(t).includes(w)).map((w) => { const i = String(t).indexOf(w); return `"${w.trim()}" in "...${String(t).slice(Math.max(0, i - 60), i + 40)}"`; })))];
            for (const w of words.slice(0, 3)) fail(`${s.what} names Miami: ${w}`);
        }
    }

    // ------------------------------------------------------------------ helicopter, boat, flights
    if (want('rides')) {
        await ev(() => window.__T.back());
        const r = await ev(async () => {
            const g = window.__NH, T = window.__T, w = g.world, out = [];
            const slots = ((g.airsea && g.airsea.slots) || []).concat((g.fleet && g.fleet.slots) || []).filter((s) => !s.failed && !s.hidden && !s.pending && Math.abs(s.x) < 1e6);      // (a slot still looking for its roof or its water has no place yet)
            const P = g.playerPos();
            const pick = (pred) => { let b = null, bd = 1e18; for (const s of slots) { if (!pred(s)) continue; const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd) { bd = d; b = s; } } return b; };
            const board = async (sl) => {
                if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); await T.frames(5); }
                g.player.place(sl.x + 3, w.groundAt(sl.x + 3, sl.z, 1e9), sl.z, 0); await T.frames(20);
                const t0 = performance.now();
                while (!(sl.vehicle && g.vehicles.includes(sl.vehicle)) && performance.now() - t0 < 30000) { if (g.fleet) g.fleet.timer = 0; if (!sl.vehicle && g.fleet) g.fleet.spawn(sl); await T.frames(3); }
                if (!sl.vehicle) return null;
                g.enterVehicle(sl.vehicle, true); await T.frames(5);
                return g.vehicle === sl.vehicle ? sl.vehicle : null;
            };
            const kindOf = (s) => `${s.kind || ''} ${(s.row && s.row.id) || ''} ${s.name || ''} ${s.type || ''}`.toLowerCase();
            // a helicopter
            try {
                const all = slots.filter((s) => /heli/.test(kindOf(s))), bad = all.map((s) => T.place(s.x, s.z, s.y, { high: true })).filter(Boolean);
                const sl = pick((s) => /heli/.test(kindOf(s)));
                if (!sl) out.push({ what: 'helicopter ride', ok: false, note: 'no helicopter in this city' });
                else {
                    const v = await board(sl);
                    if (!v) out.push({ what: 'helicopter ride', ok: false, note: `the helicopter at ${T.where(sl.x, sl.z)} could not be boarded` });
                    else {
                        const y0 = v.pos ? v.pos.y : v.group.position.y, x0 = v.group.position.x, z0 = v.group.position.z;
                        g.input.keys.add ? g.input.keys.add('KeyW') : (g.input.keys.KeyW = true);
                        g.input.keys.add ? g.input.keys.add('Space') : (g.input.keys.Space = true);
                        const t0 = performance.now(); let top = y0;
                        while (performance.now() - t0 < 25000) { await T.frames(10); top = Math.max(top, v.pos ? v.pos.y : v.group.position.y); if (top > y0 + 25) break; }
                        g.input.keys.delete ? (g.input.keys.delete('KeyW'), g.input.keys.delete('Space')) : (g.input.keys.KeyW = g.input.keys.Space = false);
                        const moved = Math.hypot(v.group.position.x - x0, v.group.position.z - z0);
                        // set down where it took off, and out
                        v.place(sl.x, w.groundAt(sl.x, sl.z, 1e9), sl.z, 0); v.vel.set(0, 0, 0); await T.frames(10);
                        g.exitVehicle(true); await T.frames(10);
                        const Q = g.playerPos(), badOut = T.place(Q.x, Q.z, Q.y, { high: true });
                        out.push({ what: 'helicopter ride', ok: top > y0 + 8 && !bad.length && !badOut && g.mode !== 'drive', note: `${all.length} helicopters${bad.length ? `, ${bad.length} wrongly placed: ${bad[0]}` : ''}; the one at ${T.where(sl.x, sl.z)} boarded, climbed ${(top - y0).toFixed(0)} m and went ${moved.toFixed(0)} m, set down and left${badOut ? `: ${badOut}` : ''}` });
                    }
                }
            } catch (e) { out.push({ what: 'helicopter ride', ok: false, note: String(e.message || e) }); }
            // a boat
            try {
                T.rest();
                const isBoat = (s) => /boat|jetski|jet ski|yacht|skiff|dinghy/.test(kindOf(s));
                const all = slots.filter(isBoat), bad = all.map((s) => T.place(s.x, s.z, undefined, { water: true })).filter(Boolean);
                const sl = pick(isBoat);
                if (!sl) out.push({ what: 'boat ride', ok: all.length === 0, note: 'no boat in this city: it has no open water to sail on (no boat is put on a pond)' });
                else {
                    const v = await board(sl);
                    if (!v) out.push({ what: 'boat ride', ok: false, note: `the boat at ${T.where(sl.x, sl.z)} could not be boarded` });
                    else {
                        const x0 = v.group.position.x, z0 = v.group.position.z;
                        g.input.keys.add ? g.input.keys.add('KeyW') : (g.input.keys.KeyW = true);
                        const t0 = performance.now(); let far = 0;
                        while (performance.now() - t0 < 20000 && far < 25) { await T.frames(10); far = Math.hypot(v.group.position.x - x0, v.group.position.z - z0); }
                        g.input.keys.delete ? g.input.keys.delete('KeyW') : (g.input.keys.KeyW = false);
                        const afloat = w.plan.heightAt(v.group.position.x, v.group.position.z) < 0.3 && Math.abs((v.pos ? v.pos.y : v.group.position.y) - (w.waterLevelAt ? w.waterLevelAt(v.group.position.x, v.group.position.z) : 0)) < 2.5;
                        g.exitVehicle(true); await T.frames(10);
                        out.push({ what: 'boat ride', ok: far > 8 && afloat && !bad.length, note: `${all.length} boats${bad.length ? `, ${bad.length} wrongly placed: ${bad[0]}` : ''}; the ${sl.name || sl.kind || 'boat'} at ${T.where(sl.x, sl.z)} boarded and sailed ${far.toFixed(0)} m, ${afloat ? 'afloat' : `NOT afloat (bed ${w.plan.heightAt(v.group.position.x, v.group.position.z).toFixed(1)} m, boat at ${(v.pos ? v.pos.y : v.group.position.y).toFixed(1)} m, water ${w.waterLevelAt ? w.waterLevelAt(v.group.position.x, v.group.position.z).toFixed(1) : '?'} m)`}` });
                    }
                }
            } catch (e) { out.push({ what: 'boat ride', ok: false, note: String(e.message || e) }); }
            // flights (fast travel between cities): the points and the app
            try {
                T.rest(); await T.back();
                const pts = (g.cities && g.cities.points) || [], bad = pts.map((p) => T.place(p.x, p.z)).filter(Boolean);
                const others = g.cities.others ? g.cities.others() : [];
                const app = g.phone.apps.some((a) => a.id === 'flights');
                out.push({ what: 'flights', ok: pts.length > 0 && !bad.length && app && others.filter((c) => c.ready !== false).length >= 4, note: `${pts.length} flight points (${pts.slice(0, 4).map((p) => p.name).join(', ')})${bad.length ? `, ${bad.length} wrongly placed: ${bad[0]}` : ''}; the Flights app ${app ? 'is on the phone' : 'is MISSING'} and offers ${others.map((c) => c.name || c.id).join(', ')}` });
            } catch (e) { out.push({ what: 'flights', ok: false, note: String(e.message || e) }); }
            return out;
        }).catch((e) => [{ what: 'rides', ok: false, note: String(e.message || e).split('\n')[0] }]);
        for (const s of r) { if (!s.ok) fail(`${s.what}: ${s.note}`); else log(`${s.what}: ${s.note}`); }
    }
    // ------------------------------------------------------------------ the map screen, the minimap, the GPS
    if (want('map')) {
        await ev(() => window.__T.back());
        await ev(() => { const g = window.__NH; g.pause(); });
        await page.waitForTimeout(1500);
        await ev(() => { const g = window.__NH, m = g.ui.maps; m.view.k = 1; g.drawPauseMap(true); });
        await page.waitForTimeout(800);
        const qa = path.join(path.dirname(shotDir()), '..', 'r22', 'qa', CITY); fs.mkdirSync(qa, { recursive: true });
        await page.screenshot({ path: path.join(qa, 'map_screen.jpg'), type: 'jpeg', quality: 80 }).catch(() => {});
        const r = await ev(() => {
            const g = window.__NH, m = g.ui.maps, plan = g.world.plan, B = window.__NH_sweepEnv().bounds;
            const px = (cv, x, y) => [...cv.getContext('2d').getImageData(Math.max(0, Math.min(cv.width - 1, Math.round(x))), Math.max(0, Math.min(cv.height - 1, Math.round(y))), 1, 1).data].slice(0, 3);
            const blue = (c) => c[2] > c[0] + 25 && c[2] > c[1] + 8;
            // each side of the world: is its edge land or water (most of 200 samples), and what colour the map carries on with beyond it
            const sides = {};
            for (const [k, at] of [['north', (t) => [B.x0 + (B.x1 - B.x0) * t, B.z0 + 30]], ['south', (t) => [B.x0 + (B.x1 - B.x0) * t, B.z1 - 30]], ['west', (t) => [B.x0 + 30, B.z0 + (B.z1 - B.z0) * t]], ['east', (t) => [B.x1 - 30, B.z0 + (B.z1 - B.z0) * t]]]) {
                let land = 0; for (let i = 0; i < 200; i++) { const [x, z] = at((i + 0.5) / 200); if (plan.heightAt(x, z) > 0.2) land++; }
                const strip = m.rim ? m.rim[k[0]] : null;
                let bl = 0, n = 0; if (strip) { const L = Math.max(strip.width, strip.height); for (let i = 0; i < 100; i++) { const c = strip.width > strip.height ? px(strip, (i + 0.5) / 100 * L, 0) : px(strip, 0, (i + 0.5) / 100 * L); n++; if (blue(c)) bl++; } }
                sides[k] = { land: land / 200, blueBeyond: n ? bl / n : null };
            }
            const mini = document.getElementById('minimap'), big = document.getElementById('bigmap');
            const mc = mini ? px(mini, mini.width / 2, mini.height / 2) : null;
            let lit = 0; if (mini) { const d = mini.getContext('2d').getImageData(0, 0, mini.width, mini.height).data; for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 40) lit++; }
            // the GPS: a route from here to the far corner of the real map and to the nearest hospital
            const P = g.playerPos(), far = plan.nearestRoad(P.x > 0 ? B.x0 + 2500 : B.x1 - 2500, P.z > 0 ? B.z0 + 2500 : B.z1 - 2500, 1500), h = (g.world.content.spots.hospitals || [])[0];
            const d1 = far ? g.nav.routeTo(far.x, far.z) : NaN, d2 = h ? g.nav.routeTo(h.x, h.z) : NaN;
            const foot = [...document.querySelectorAll('.maphelp')].map((e) => e.textContent).join(' ');
            return { sides, rim: !!m.rim, mini: mc, miniLit: lit, big: big ? [big.width, big.height] : null, gpsFar: d1, gpsHospital: d2, crow: far ? Math.hypot(far.x - P.x, far.z - P.z) : 0, footer: (foot.match(/[A-Z][A-Za-z ]+ map data[^.]*\./) || [''])[0] };
        }).catch((e) => ({ err: String(e.message || e).split('\n')[0] }));
        await ev(() => { const g = window.__NH; if (g.resume) g.resume(); });
        if (r.err) fail(`the map screen: ${r.err}`);
        else {
            const bad = Object.entries(r.sides).filter(([, v]) => v.blueBeyond !== null && ((v.land > 0.9 && v.blueBeyond > 0.1) || (v.land < 0.1 && v.blueBeyond < 0.9)));
            log(`the map screen: beyond the edge ${Object.entries(r.sides).map(([k, v]) => `${k} ${(v.land * 100).toFixed(0)} % land at the edge, ${v.blueBeyond === null ? 'no rim' : `${(v.blueBeyond * 100).toFixed(0)} % drawn as water beyond`}`).join('; ')}; credit line "${r.footer}"`);
            if (!r.rim) fail('the map screen has no land beyond the world\'s edge');
            for (const [k, v] of bad) fail(`the map screen, ${k}: ${(v.land * 100).toFixed(0)} % of the edge is land but ${(v.blueBeyond * 100).toFixed(0)} % of what is drawn beyond it is water`);
            if (/Miami/.test(r.footer)) fail(`the map screen's credit line names Miami: "${r.footer}"`);
            if (!(r.miniLit > 20)) fail('the minimap is blank');
            if (!(Number.isFinite(r.gpsFar) && r.gpsFar > r.crow * 0.9 && r.gpsFar < r.crow * 4)) fail(`the GPS: the route to the far side of the map is ${Math.round(r.gpsFar)} m for ${Math.round(r.crow)} m as the crow flies`);
            else log(`the minimap is drawn; the GPS routes ${Math.round(r.gpsFar)} m to the far side of the map (${Math.round(r.crow)} m as the crow flies) and ${Math.round(r.gpsHospital)} m to a hospital`);
            if (!Number.isFinite(r.gpsHospital)) fail('the GPS finds no route to a hospital');
        }
    }
    await page.screenshot({ path: path.join(shotDir(), 'play_end.jpg'), type: 'jpeg', quality: 70 }).catch(() => {});
} catch (e) { console.log(`[city_play] ${CITY} ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[city_play] ${CITY} page errors (${o.errors.length}): ${[...new Set(o.errors)].slice(0, 8).join(' | ').slice(0, 1500)}`); code = 1; } await o.browser.close(); }
clearTimeout(deadline);
if (arg('json', '')) fs.writeFileSync(arg('json', ''), JSON.stringify({ city: CITY, fails }, null, 1));
console.log(code ? `[city_play] ${CITY} FAILED (${fails.length})` : `[city_play] ${CITY} passed`);
process.exit(code);
