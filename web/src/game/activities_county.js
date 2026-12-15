// Things to do in all three counties (the first six races, the taxi ranks, the ten ramps
// and the forty postcards are in activities.js). Everything is placed by rule from the
// map: the kind of district, the class of the roads, the water, the places of
// world/districts/; nothing names a coordinate.
//
//   races      street races in the city's newer districts, circuits (back to the start)
//              in the suburbs, rallies on the dirt tracks and an off-road run across the
//              fields in the country, a cross-county run on the highways; a boat race out
//              of the Palm Isles canals, a jet-ski slalom off Coral Beach, a drag race on
//              the airstrip (ids 6 and up in the saved best times)
//   delivery   depots at the seaport, the airport's cargo sheds, a mall, the truck stop
//              and the sawmill: take a load to a kerb 1.5 to 5 km away, in another county
//              as often as not, before the time runs out
//   range      the driving range at the golf club (on foot): five balls, stop the swing
//              meter at the top
//   volleyball beach volleyball on Coral Beach (on foot): keep the rally going
//   postcards  three in every district beyond the old island (ids 40 and up), and ten
//              more stunt ramps on long straight roads of the counties (activities.js
//              makes their meshes with the first ten)
//
// The races use activities.js's own race code (gates, times, medals, best times); the
// rest are activities of their own kind with update(dt) and blips(out), which
// activities.js calls while one is running.

import * as THREE from 'three';
import { DISTRICTS, ROAD, ROAD_BY_ID } from '../world/plan.js';
import { Rng } from '../core/rng.js';
import { MINI } from '../core/edition.js';
import { usd, rate, money } from './prices.js';


const K = {
    boatrace: { cat: 'race', icon: 'boat', color: '#2ad8c8', name: 'Boat race', kind: 'activity: race on the water (a boat or a jet ski)' },
    drag: { cat: 'race', icon: 'flag', color: '#ff5a3c', name: 'Drag race', kind: 'activity: drag race down the airstrip' },
    delivery: { cat: 'taxi', icon: 'car', color: '#c8ff6a', name: 'Delivery depot', kind: 'activity: delivery jobs across the counties' },
    range: { cat: 'other', icon: 'flag', color: '#9aff9a', name: 'Driving range', kind: 'activity: golf driving range (on foot)' },
    volleyball: { cat: 'other', icon: 'dot', color: '#ffe066', name: 'Beach volleyball', kind: 'activity: beach volleyball (on foot)' },
};
const COL = { boatrace: 0x2ad8c8, drag: 0xff5a3c, delivery: 0xc8ff6a, range: 0x9aff9a, volleyball: 0xffe066 };
export const CARD0 = 40;

export class CountyActivities {
    constructor(act) {
        this.act = act;
        this.game = act.game;
        this.world = act.world;
        this.plan = act.plan;
        this.net = act.net;
        this.rng = new Rng(9091);
        this.cards = [];
        this.races = [];
        // (the Mini edition: none of the other counties' races, depots, minigames or postcards; the race-route
        // helpers below are still used by the map's own races, activities_map.js)
        if (MINI) return;
        const tryDo = (name, fn) => { try { fn(); } catch (e) { console.warn(`county activities: ${name}`, e); } };
        tryDo('races', () => this.makeRaces());
        tryDo('water races', () => this.makeWaterRaces());
        tryDo('drag', () => this.makeDrag());
        tryDo('delivery', () => this.makeDepots());
        tryDo('minigames', () => this.makeMinigames());
        tryDo('postcards', () => this.makePostcards());
    }

    // ------------------------------------------------------------------ races on roads
    // A start at the kerb of a road of the wanted class in a district of the wanted kind,
    // nearest the district's middle.
    startIn(ds, classes, look = 400) {
        const P = this.plan;
        let best = null, bd = 1e9;
        for (let k = 0; k < 60; k++) {
            const a = k * 2.399, r = 30 + k * (look / 60);
            const nr = P.nearestRoad(ds.seed[0] + Math.cos(a) * r, ds.seed[1] + Math.sin(a) * r, 200);
            if (!nr || !classes.includes(nr.edge.cls) || nr.edge.district !== ds.id) continue;
            const d = Math.hypot(nr.x - ds.seed[0], nr.z - ds.seed[1]);
            if (d < bd) { bd = d; best = nr; }
        }
        if (!best) return null;
        const s = this.act.kerbSpot(best.x, best.z);
        return s && s.edge === best.edge ? s : s;
    }
    // A walk along the network from node `cur`: preferring the edges whose class `score`
    // likes, never back along itself, until `len` metres (thinned to gates every ~130 m).
    walk(sp, len, score, back = false) {
        const net = this.net, rng = this.rng;
        let cur = sp.edge.b, prev = sp.edge.a, acc = 0;
        // (the first gate at the end of the start road: straight ahead at the start)
        const pts = [{ x: net.nodes[cur].x, z: net.nodes[cur].z, id: cur }], used = new Set([cur]);
        for (let k = 0; k < 400 && acc < len; k++) {
            const n = net.nodes[cur];
            const opts = n.edges.map((ei) => net.edges[ei]).filter((e) => { const o = e.a === cur ? e.b : e.a; return o !== prev && !used.has(o); });
            if (!opts.length) {
                // a dead end (the beach, a cul-de-sac): on along the network to a junction
                // 300 to 700 m away instead
                const here = net.nodes[cur], far = net.nodes.filter((m) => { const d = Math.hypot(m.x - here.x, m.z - here.z); return d > 300 && d < 700 && !used.has(m.id); });
                let path = null;
                for (let q = 0; q < 6 && far.length && !path; q++) { const m = far.splice(Math.floor(rng.next() * far.length), 1)[0]; const p = net.route(cur, m.id, 2500); if (p && p.length > 2) path = p; }
                if (!path) break;
                for (const id of path.slice(1)) { acc += Math.hypot(net.nodes[id].x - net.nodes[cur].x, net.nodes[id].z - net.nodes[cur].z); prev = cur; cur = id; used.add(id); pts.push({ x: net.nodes[id].x, z: net.nodes[id].z, id }); }
                continue;
            }
            let tot = 0; const w = opts.map((e) => { const v = Math.max(0.01, score(e)); tot += v; return v; });
            let pick = rng.next() * tot, e = opts[0];
            for (let q = 0; q < opts.length; q++) { pick -= w[q]; if (pick <= 0) { e = opts[q]; break; } }
            const nx = e.a === cur ? e.b : e.a;
            acc += e.len; prev = cur; cur = nx; used.add(cur);
            pts.push({ x: net.nodes[cur].x, z: net.nodes[cur].z, id: cur });
        }
        // a circuit: the way back to the start along the network
        if (back) {
            const path = net.route(cur, sp.edge.a, 3000);
            if (path) for (const id of path.slice(1)) pts.push({ x: net.nodes[id].x, z: net.nodes[id].z, id });
        }
        return this.thin(pts, sp);
    }
    thin(pts, sp, step = 130) {
        const out = [];
        let acc = 0;
        for (let k = 0; k < pts.length; k++) {
            if (k > 0) acc += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
            if (k === 0 && Math.hypot(pts[0].x - sp.x, pts[0].z - sp.z) > 10) { out.push(this.gate(pts[0])); acc = 0; continue; }
            if (k === pts.length - 1 || acc > step) { out.push(this.gate(pts[k])); acc = 0; }
        }
        return out;
    }
    gate(p) { return { x: p.x, z: p.z, y: this.world.groundAt(p.x, p.z) }; }
    addRace(id, name, start, checkpoints, speed, extra = {}) {
        if (!start || !checkpoints || checkpoints.length < 3) return null;
        let len = Math.hypot(checkpoints[0].x - start.x, checkpoints[0].z - start.z);
        for (let k = 1; k < checkpoints.length; k++) len += Math.hypot(checkpoints[k].x - checkpoints[k - 1].x, checkpoints[k].z - checkpoints[k - 1].z);
        const race = { id, name, start, checkpoints, length: len, par: Math.round(len / speed), ...extra };
        const type = extra.type || 'race';
        race.marker = this.act.addMarker(type, start.x, start.z, 4, { race, color: COL[type], kindInfo: K[type] || null, name, onWater: !!extra.water, onStart: extra.onStart ? () => extra.onStart(race) : null, hintDrive: extra.hint || null });
        // (kept apart from activities.js's six: the smoke test counts those)
        this.races.push(race);
        return race;
    }

    makeRaces() {
        const byKind = (k, c) => DISTRICTS.filter((d) => d.kind === k && (c === undefined || d.county === c));
        const C = ROAD;
        const city = [C.AVENUE.id, C.STREET.id], sub = [C.STREET.id, C.RESID.id, C.AVENUE.id], dirt = [C.DIRT.id, C.RURAL.id];
        const street = (e) => (e.cls === C.AVENUE.id ? 3 : e.cls === C.STREET.id ? 2 : e.cls === C.HIGHWAY.id ? 0.3 : 0.6);
        const suburban = (e) => (e.cls === C.STREET.id ? 3 : e.cls === C.RESID.id ? 1.5 : e.cls === C.HIGHWAY.id ? 0.1 : 1);
        const rally = (e) => (e.cls === C.DIRT.id ? 5 : e.cls === C.RURAL.id ? 1.2 : 0.05);
        let id = 6;
        const mk = (name, ds, classes, score, len, back, speed) => {
            if (!ds) { id++; return; }
            const sp = this.startIn(ds, classes, score === rally ? 1200 : 400);
            const rid = id++;
            if (!sp) return;
            this.addRace(rid, name, sp, this.walk(sp, len, score, back), speed, { rally: score === rally });
        };
        // street races in the city beyond the old island
        mk('Ocean Drive Sprint', DISTRICTS[30], city, street, 1600, false, 21);
        mk('Bayfront Night Run', DISTRICTS[32], city, street, 1800, false, 21);
        mk('Midtown Rush', DISTRICTS[8], city, street, 1700, false, 21);
        mk('Seaport Cargo Dash', DISTRICTS[33], city, street, 1500, false, 20);
        // circuits in the suburbs
        const subs = byKind('suburb', 1);
        mk(`${subs[0].name} Circuit`, subs[0], sub, suburban, 1400, true, 19);
        mk(`${subs[4] ? subs[4].name : subs[1].name} Loop`, subs[4] || subs[1], sub, suburban, 1500, true, 19);
        mk(`${subs[1].name} Ring`, subs[1], sub, suburban, 1300, true, 19);
        // rallies on the dirt tracks
        mk('Blackpine Rally', byKind('forest', 2)[0], dirt, rally, 2600, false, 17);
        mk('Millbrook Mud Run', byKind('woods', 2)[0], dirt, rally, 2200, false, 16);
        // off-road: across the fields, gate to gate over open ground
        {
            const ds = byKind('farm', 2)[0], rid = id++;
            const sp = ds && this.startIn(ds, dirt);
            if (sp) {
                const lots = this.world.lotsNear(sp.x, sp.z, 1100, (l) => l.landUse === 'field' || l.landUse === 'pasture', 400);
                const b = this.net.nodes[sp.edge.b], pts = [this.gate(b)]; let cur = sp;
                for (let k = 0; k < 9 && lots.length; k++) {
                    let bi = -1, bd = 1e9;
                    lots.forEach((l, i) => { const d = Math.hypot(l.x - cur.x, l.z - cur.z); if (d > 170 && d < 320 && d < bd && !pts.some((p) => Math.hypot(p.x - l.x, p.z - l.z) < 200)) { bd = d; bi = i; } });
                    if (bi < 0) break;
                    const l = lots.splice(bi, 1)[0]; pts.push(this.gate(l)); cur = l;
                }
                this.addRace(rid, 'Amber Fields Off-Road', sp, pts, 14, { rally: true });
            }
        }
        // the cross-county run: from Meridian to Cedar Fork's main street by the highways
        {
            const rid = id++;
            const from = DISTRICTS[25], to = byKind('town', 2)[0];
            const sp = this.startIn(from, [C.AVENUE.id, C.HIGHWAY.id, C.STREET.id], 600);
            if (sp && to) {
                const net = this.net, goal = net.nearestNode(to.seed[0], to.seed[1]);
                let cur = sp.edge.b; const pts = [{ x: net.nodes[cur].x, z: net.nodes[cur].z, id: cur }];
                for (let leg = 0; leg < 12 && cur !== goal; leg++) {
                    const a = net.nodes[cur], b = net.nodes[goal], d = Math.hypot(b.x - a.x, b.z - a.z);
                    const t = Math.min(1, 1100 / d), wp = net.nearestNode(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
                    const path = net.route(cur, wp, 2500);
                    if (!path || path.length < 2) break;
                    for (const n of path.slice(1)) pts.push({ x: net.nodes[n].x, z: net.nodes[n].z, id: n });
                    cur = wp;
                }
                this.addRace(rid, 'Cross-County Run', sp, this.thin(pts, sp, 260), 26);
            }
        }
        this.nextId = id;
    }

    // ------------------------------------------------------------------ races on water
    // Water starts: the boat is put down at the start facing the first gate.
    startOnWater(race, types = ['boat']) {
        const g = this.game, v = g.vehicle, a = this.act;
        if (!v || !types.includes(v.type)) { g.ui.message('This race needs a boat or a jet ski', 2.5); return; }
        const s = race.start, c0 = race.checkpoints[0];
        v.place(s.x, 0.3, s.z, Math.atan2(c0.x - s.x, c0.z - s.z));
        a.current = { kind: 'race', race, idx: 0, time: -3, started: false, best: g.progress.races[race.id] };
        g.ui.big('3', 0.9);
        a.setMarkersVisible(false);
        if (g.audio) g.audio.beep(0);
    }
    wet(x, z, d = -2) { return this.plan.heightAt(x, z) < d && this.plan.heightAt(x + 8, z) < d && this.plan.heightAt(x - 8, z) < d && this.plan.heightAt(x, z + 8) < d && this.plan.heightAt(x, z - 8) < d; }
    seaward(x, z, out = 1) { for (let k = 0; k < 120; k++) { if (this.wet(x, z, -3)) return { x, z }; z += 6 * out; } return null; }
    makeWaterRaces() {
        const P = this.plan, rid0 = this.nextId || 20;
        const W = (p) => ({ x: p.x, z: p.z, y: 0.6 });
        // the boat race: out of the canal nearest the sea, along the coast to the east and back
        const canal = (P.canals || []).filter((c) => DISTRICTS[P.district((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2)].kind === 'marina')
            .sort((a, b) => P.inland((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2) - P.inland((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2))[0];
        if (canal) {
            const sx = (canal.x0 + canal.x1) / 2, sz = Math.min(canal.z0, canal.z1) + 10;
            const pts = [];
            for (let z = sz; z < sz + 400; z += 60) if (this.wet(sx, z, -1.5)) pts.push(W({ x: sx, z }));
            const sea = this.seaward(sx, sz + 60);
            if (sea) {
                const z0 = sea.z + 120;
                for (let x = sx + 250; x < sx + 1700; x += 250) { const p = this.seaward(x, P.inland(x, z0) > 0 ? z0 - 300 : z0 - 150); if (p) pts.push(W({ x, z: p.z + 120 })); }
                for (let x = sx + 1500; x > sx + 100; x -= 350) { const p = this.seaward(x, z0); if (p) pts.push(W({ x, z: p.z + 320 })); }
                pts.push(W({ x: sx, z: sea.z + 60 }));
            }
            const ok = pts.filter((p) => P.heightAt(p.x, p.z) < -1.2);
            if (ok.length >= 4) this.addRace(rid0, 'Palm Isles Boat Race', { x: sx, z: sz - 6, y: 0.5 }, ok, 15, { type: 'boatrace', water: true, onStart: (r) => this.startOnWater(r), hint: 'E: Palm Isles Boat Race (bring a boat)' });
        }
        // the jet-ski slalom: an ellipse of gates off Coral Beach
        const cb = DISTRICTS[30], beach = this.seaward(cb.seed[0], cb.seed[1]);
        if (beach) {
            const cx = beach.x, cz = beach.z + 200, pts = [];
            for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; const p = { x: cx + Math.cos(a) * 320 + (k % 2 ? 40 : -40) * Math.sin(a), z: cz + Math.sin(a) * 110 }; if (P.heightAt(p.x, p.z) < -2) pts.push(W(p)); }
            pts.push(W({ x: cx + 320, z: cz }));
            if (pts.length >= 6) this.addRace(rid0 + 1, 'Coral Beach Jet-Ski Slalom', { x: cx + 300, z: cz - 40, y: 0.5 }, pts, 13, { type: 'boatrace', water: true, onStart: (r) => this.startOnWater(r), hint: 'E: jet-ski slalom (bring a jet ski or a boat)' });
        }
        this.nextId = rid0 + 2;
    }
    // the drag race: four hundred metres down the airstrip, from a standing start
    makeDrag() {
        const s = (this.world.content.spots.strips || [])[0];
        if (!s) return;
        const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
        const len = Math.min(400, L - 20);
        const start = { x: s.x0 + ux * 10, z: s.z0 + uz * 10 };
        start.y = this.world.groundAt(start.x, start.z);
        const cps = [0.33, 0.66, 1].map((t) => this.gate({ x: start.x + ux * len * t, z: start.z + uz * len * t }));
        const id = this.nextId || 22;
        this.addRace(id, 'Airstrip Drag', start, cps, 15, { type: 'drag', hint: 'E: drag race (400 m)', onStart: (r) => {
            const g = this.game, v = g.vehicle, a = this.act;
            if (!v || (v.type !== 'car' && v.type !== 'bike')) { g.ui.message('Drag races need a car or a motorbike', 2.5); return; }
            v.place(start.x, this.world.groundAt(start.x, start.z), start.z, Math.atan2(ux, uz));
            a.current = { kind: 'race', race: r, idx: 0, time: -3, started: false, best: g.progress.races[r.id] };
            g.ui.big('3', 0.9); a.setMarkersVisible(false); if (g.audio) g.audio.beep(0);
        } });
        this.nextId = id + 1;
    }

    // ------------------------------------------------------------------ deliveries
    makeDepots() {
        const by = (k) => DISTRICTS.filter((d) => d.kind === k);
        const depots = [[by('port')[0], 'Seaport freight'], [by('airport')[0], 'Air cargo'], [by('village')[0], 'Brightwater wholesale'], [by('town')[0], 'Cedar Fork feed store'], [by('woods')[0], 'Millbrook lumber'], [DISTRICTS[10], 'Foundry Row parts']];
        for (const [ds, name] of depots) {
            if (!ds) continue;
            const sp = this.startIn(ds, [ROAD.AVENUE.id, ROAD.STREET.id, ROAD.RURAL.id, ROAD.RESID.id], 500);
            if (!sp) continue;
            this.act.addMarker('delivery', sp.x, sp.z, 4.5, { name, color: COL.delivery, kindInfo: K.delivery, hintDrive: `E: ${name}: deliveries`, onStart: () => this.startDelivery(name) });
        }
    }
    startDelivery(name) {
        const g = this.game, v = g.vehicle;
        if (!v || v.type !== 'car') { g.ui.message('Deliveries need a car, a van or a truck', 2.5); return; }
        const P = g.playerPos(), net = this.net;
        let drop = null, dist = 0;
        for (let k = 0; k < 40 && !drop; k++) {
            const n = net.nodes[Math.floor(this.rng.next() * net.nodes.length)];
            const d = Math.hypot(n.x - P.x, n.z - P.z);
            if (d < 1500 || d > 5000) continue;
            const s = this.act.kerbSpot(n.x + 20, n.z + 20);
            if (s && this.world.onLand(s.x, s.z)) { drop = s; dist = d; }
        }
        if (!drop) { g.ui.message('No jobs right now', 2); return; }
        const where = this.world.districtName(drop.x, drop.z), county = this.world.countyName(drop.x, drop.z);
        const self = this;
        const c = {
            kind: 'delivery', time: 0, limit: Math.round(40 + dist / 17), drop, dist, car: v, where,
            update(dt) { self.updateDelivery(this, dt); },
            blips(out) { out.push({ x: drop.x, z: drop.z, color: '#c8ff6a', size: 6, edge: true, cat: 'objective', label: `Delivery: ${where}`, kind: 'delivery: drop the load here' }); },
        };
        this.act.current = c;
        this.act.setMarkersVisible(false);
        g.ui.big('DELIVERY', 1.8);
        g.ui.message(`${name}: a load for ${where}${county ? ', ' + county : ''}, ${(dist / 1000).toFixed(1)} km. ${c.limit} s.`, 4);
    }
    updateDelivery(c, dt) {
        const g = this.game, v = g.vehicle, a = this.act;
        if (!v || v !== c.car) { a.endActivity('Delivery abandoned'); return; }
        c.time += dt;
        const p = v.group.position, d = Math.hypot(p.x - c.drop.x, p.z - c.drop.z), left = c.limit - c.time;
        a.gpsTarget = c.drop; a.gpsLabel = `Delivery: ${c.where}`;
        if (d < 8 && v.speed < 2.5) {
            const pay = Math.round(rate('job', 80 + c.dist * 0.09 + Math.max(0, left) * 2)),   // (round 31: 2026 dollars, prices.js: courier pay)
                dmg = v.damage ? Math.round(Math.min(0.6, v.damage) * pay) : 0;
            g.money += pay - dmg;
            if (g.audio) g.audio.cash();
            g.autosaveSoon('delivery');
            a.endActivity(`Delivered to ${c.where}: +$${pay - dmg}${dmg ? ` ($${dmg} off for damage)` : ''}${left < 0 ? ' (late)' : ''}`);
            return;
        }
        g.ui.mission(`DELIVERY &middot; ${c.where}<br><span style="font-size:26px">${(d / 1000).toFixed(2)} km</span><br><span style="font-size:14px">${left > 0 ? `${Math.ceil(left)} s left` : 'late: less pay'} &middot; E to give up</span>`);
        if (g.input.consume('start')) a.endActivity('Delivery abandoned');
    }

    // ------------------------------------------------------------------ on foot
    makeMinigames() {
        const places = this.world.content.places || [];
        const club = places.find((p) => p.name === 'clubhouse');
        if (club) { const s = this.act.kerbSpot(club.x, club.z); if (s) this.footMarker('range', s, 'Brightwater Greens driving range', `E: driving range (${money(usd('retail', 20))}, five balls)`, () => this.startRange()); }
        const cb = DISTRICTS[30];
        // on the sand above the water line
        for (let z = cb.seed[1]; z < cb.seed[1] + 600; z += 4) {
            const h = this.plan.heightAt(cb.seed[0] + 60, z);
            if (h < 2.2 && h > 0.8) { this.footMarker('volleyball', { x: cb.seed[0] + 60, z }, 'Coral Beach volleyball', 'E: beach volleyball', () => this.startVolley()); break; }
        }
    }
    footMarker(type, s, name, hint, use) {
        const m = this.act.addMarker(type, s.x, s.z, 3, { name, color: COL[type], kindInfo: K[type], hint, hintDrive: 'Get out to play', use: () => { if (!this.act.current) use(); } });
        return m;
    }
    // a swing meter that runs up and down; E stops it. Five balls, the distance is the score
    meter(title, balls, onHit, onEnd) {
        const g = this.game, a = this.act, self = this;
        const c = {
            kind: 'minigame', t: 0, n: 0, total: 0, last: '',
            update(dt) {
                this.t += dt;
                const m = 0.5 - 0.5 * Math.cos(this.t * 3.1);
                const bar = '|'.repeat(Math.round(m * 20)).padEnd(20, '.');
                g.ui.mission(`${title}<br><span style="font-family:monospace;font-size:20px">[${bar}]</span><br><span style="font-size:14px">${this.last} &middot; ${this.n}/${balls} &middot; E: now &middot; X: stop</span>`);
                if (g.input.consume('start')) { this.last = onHit(m, this); this.n++; this.t = self.rng.float(0, 2); if (this.n >= balls) { a.endActivity(onEnd(this)); } }
            },
            blips() {},
        };
        a.current = c;
        a.setMarkersVisible(false);
    }
    startRange() {
        const g = this.game;
        const fee = usd('retail', 20);   // (round 31: 2026 dollars, prices.js: the bucket retail, the prize a reward)
        if (g.money < fee) { g.ui.message(`A bucket of balls is ${money(fee)}`, 2); return; }
        g.money -= fee;
        this.meter('DRIVING RANGE', 5, (m, c) => { const d = Math.round(60 + 220 * Math.pow(m, 2.2) * (0.92 + 0.08 * this.rng.next())); c.total += d; return `${d} m`; },
            (c) => { const pay = Math.round(rate('reward', Math.max(0, c.total - 600) * 0.6)); g.money += pay; if (pay && g.audio) g.audio.cash(); return `Five balls, ${c.total} m in all${pay ? `: +$${pay}` : ''}`; });
    }
    startVolley() {
        const g = this.game;
        this.meter('BEACH VOLLEYBALL', 12, (m, c) => { if (m > 0.72) { c.total++; return 'good dig'; } c.n = 99; return 'missed'; },
            (c) => { const pay = c.total * usd('reward', 15); /* (round 31: 2026 dollars, prices.js) */ g.money += pay; if (pay && g.audio) g.audio.cash(); return `A rally of ${c.total}${pay ? `: +$${pay}` : ''}`; });
    }

    // ------------------------------------------------------------------ postcards
    // Three in every district beyond the old island, on the pavement of its roads.
    makePostcards() {
        const act = this.act, rng = new Rng(4048);
        const geo = act.cards.length ? act.cards[0].mesh.geometry : new THREE.PlaneGeometry(1.2, 0.8);
        const mat = act.cardMat;
        let id = CARD0;
        for (const ds of DISTRICTS) {
            if (ds.id < 8) continue;
            const spots = [];
            for (let tries = 0; spots.length < 3 && tries < 160; tries++) {
                const x = ds.seed[0] + rng.float(-500, 500) * ds.w, z = ds.seed[1] + rng.float(-500, 500) * ds.w;
                if (this.plan.district(x, z) !== ds.id) continue;
                const k = act.kerbSpot(x, z);
                if (!k || spots.some((s) => Math.hypot(s.x - k.x, s.z - k.z) < 180)) continue;
                const cls = ROAD_BY_ID[k.edge.cls], A = this.plan.nodes[k.edge.a], B = this.plan.nodes[k.edge.b];
                const dx = (B.x - A.x) / k.edge.len, dz = (B.z - A.z) / k.edge.len, off = cls.width / 2 + Math.max(1.2, cls.walk * 0.5);
                spots.push({ x: A.x + (B.x - A.x) * k.t - dz * off, z: A.z + (B.z - A.z) * k.t + dx * off });
            }
            for (const s of spots) {
                const y = this.world.groundAt(s.x, s.z, 200) + 1.3, m = new THREE.Mesh(geo, mat);
                m.position.set(s.x, y, s.z);
                act.group.add(m);
                this.cards.push({ id: id++, x: s.x, y, z: s.z, mesh: m, district: ds.id });
            }
            id = CARD0 + (ds.id - 7) * 3;
        }
    }
    updateCards() {
        const g = this.game, P = g.playerPos(), t = g.realTime, got = g.progress.postcards;
        for (const c of this.cards) {
            const have = got.includes(c.id);
            c.mesh.visible = !have;
            if (have) continue;
            if (Math.abs(P.x - c.x) > 60 || Math.abs(P.z - c.z) > 60) continue;
            c.mesh.rotation.y = t * 1.8 + c.id;
            c.mesh.position.y = c.y + Math.sin(t * 2 + c.id) * 0.15;
            if (Math.abs(P.x - c.x) < 3.2 && Math.abs(P.z - c.z) < 3.2 && Math.abs(P.y - c.y) < 4) {
                got.push(c.id);
                g.money += usd('reward', 100);   // (round 31: 2026 dollars, prices.js)
                const inD = this.cards.filter((k) => k.district === c.district), n = inD.filter((k) => got.includes(k.id)).length;
                const all = this.cards.filter((k) => got.includes(k.id)).length;
                g.ui.big('POSTCARD', 1.8);
                g.ui.message(`${DISTRICTS[c.district].name}: ${n}/${inD.length}  (${all}/${this.cards.length} in the counties)  +${money(usd('reward', 100))}${n === inD.length ? `  District complete! +${money(usd('reward', 300))}` : ''}`, 3.5);
                if (n === inD.length) g.money += usd('reward', 300);
                if (g.audio) g.audio.cash();
                g.autosaveSoon('postcard');
            }
        }
    }

    update(dt) { this.updateCards(dt); }
    blips(out) {
        const P = this.game.playerPos(), got = this.game.progress.postcards;
        for (const c of this.cards) if (Math.abs(c.x - P.x) < 300 && Math.abs(c.z - P.z) < 300 && !got.includes(c.id)) out.push({ x: c.x, z: c.z, color: '#ffe066', size: 2.5, cat: 'card', label: 'Postcard', kind: 'collectible: walk over it to collect' });
    }
}
