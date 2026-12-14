// The days before a hurricane comes ashore (storms.js runs it while the storm is still a
// forecast). Hours are game hours before landfall:
//
//   advisory    from the start   the storm's name, category, the cone of its track on the
//                                map, the expected time and place of landfall; a phone alert
//   watch       24 h             people board up their windows (plywood appears on the
//                                houses and shops round the player), the shops' water and
//                                snacks sell out, the news repeats the advisory
//   warning     14 h             evacuation orders for the Keys and the low coast: the
//                                highways and the Overseas Highway jam with traffic heading
//                                out, queues of cars at the petrol stations
//   outer bands  6 h             the first squalls (rain held over the map), wind rising
//   last hour    1 h             "shelter where you are"
//
// The track: the storm comes in from the open ocean to the south-east and makes landfall
// at a random spot on that coast (round 12, storms.js coastSpot; the advisories name the
// place, so the player can drive there or away; how hard it hits falls off with distance).
// The cone widens with the hours ahead, as forecasts do.

import * as THREE from 'three';
import { capsOf } from './hurricane_fx.js';
import { CHAINS } from '../../data/chains.js';
import { DISTRICTS } from '../../world/plan.js';
import { SPECS } from '../../vehicles/carmodels.js';
import { prebuild } from '../../vehicles/carprebuild.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _y = new THREE.Vector3(0, 1, 0);
const hh = (h) => { const x = ((h % 24) + 24) % 24; return `${String(Math.floor(x)).padStart(2, '0')}:${String(Math.floor((x % 1) * 60 / 15) * 15).padStart(2, '0')}`; };
const PAINT = [0xd8d8d4, 0x22252a, 0x8a8f96, 0x6a1f22, 0x1f3a66, 0xb7b9bb, 0x3d4a3a, 0xe4ddc8];
const BOARD_COLS = [0xb88d5a, 0xc39a66, 0xa97f4e, 0xbf9461];
// what sells out in the shops before a storm
const RUSH_ITEMS = new Set(['water', 'vitamin', 'soda', 'chips', 'candy', 'bandage', 'firstaid']);
export const STAGES = [
    { id: 'advisory', h: 1e9, label: 'Hurricane advisory' },
    { id: 'watch', h: 24, label: 'Hurricane watch' },
    { id: 'warning', h: 14, label: 'Hurricane warning, evacuation ordered' },
    { id: 'bands', h: 6, label: 'Outer rain bands arriving' },
    { id: 'last', h: 1, label: 'Landfall within the hour' },
];

export class HurricanePrep {
    constructor(game, mgr, d) {
        this.game = game; this.mgr = mgr; this.d = d;
        this.caps = capsOf(game);
        this.stage = -1;
        this.boards = []; this.boardAt = null; this.boardK = 0;
        this.shelf = 1;                 // how full the shops' shelves of water and snacks are (1 full, 0 empty)
        this.jam = []; this.queues = []; this.jamT = 0; this.queueT = 0; this.jamTotal = 0; this.queueTotal = 0;
        this.newsT = 0;
        this.wrapStores();
    }
    // hours before landfall
    hoursLeft() { const d = this.d; return Math.max(0, (d.warn - d.t) / d.sph); }

    // every slice of the manager's time while the storm is a forecast
    step(h, game) {
        const H = this.hoursLeft();
        let s = 0;
        for (let i = 0; i < STAGES.length; i++) if (H <= STAGES[i].h) s = i;
        while (this.stage < s) this.enter(++this.stage, game);
        // people prepare: boards go up from the watch to the outer bands
        this.boardK = clamp((24 - H) / 16, 0, 1);
        // the shelves empty from the watch, faster after the warning
        this.shelf = clamp(1 - (24 - H) / 15, 0, 1);
        // evacuation: from the warning to two hours before landfall
        const evac = H <= 14 && H > 2;
        this.evacuating = evac;
        this.jamT -= h;
        if (this.jamT <= 0) { this.jamT = 2; if (evac) this.jamStep(game); else this.release(this.jam); }
        this.queueT -= h;
        if (this.queueT <= 0) { this.queueT = 3; if (H <= 14 && H > 3) this.queueStep(game); else this.release(this.queues); }
        // the news, now and then
        this.newsT -= h;
        if (this.newsT <= 0) { this.newsT = 45 + Math.random() * 30; if (this.stage >= 1) this.mgr.wx.forecast.say(this.news(), 9); }
    }

    // A stage begins: the alert, the bulletin, what changes.
    enter(i, game) {
        const d = this.d, f = this.mgr.wx.forecast, st = STAGES[i];
        const when = this.when();
        const texts = {
            advisory: `Tropical update: Hurricane ${d.name}, category ${d.cat}, is heading this way. Landfall expected ${when} near ${d.place}. Track the cone on the map (pause menu).`,
            watch: `HURRICANE WATCH: Hurricane ${d.name} (category ${d.cat}) may make landfall ${when}. Board up windows, stock water and fuel, check on neighbours.`,
            warning: `HURRICANE WARNING and EVACUATION ORDER: the Keys and low-lying coastal areas must leave now. ${d.name} is expected ${when}, surge up to ${d.rise.toFixed(1)} m.`,
            bands: `${d.name}'s outer rain bands are arriving. Tropical storm winds within hours. Finish preparations; stay off the roads.`,
            last: `${d.name} will make landfall within the hour. Shelter in place, away from windows. Do not drive into flood water.`,
        };
        const text = texts[st.id];
        if (i === 0) f.say(text, 12); else f.warn(text, 10, i >= 2 ? 2 : 1);
        if (i >= 1) f.say(this.news(), 10);
        // the phone's emergency alert (a buzz and a toast)
        if (game.phone && game.phone.notify) try { game.phone.notify({ from: i === 0 ? 'Weather Service' : 'Emergency Alert', text }); } catch (e) { /* the phone's business */ }
        if (i >= 2 && game.audio && game.audio.alert) game.audio.alert();
        // the sky: squalls at the outer bands, thunder in the last hour (storms.js holds the hurricane itself at landfall)
        const w = game.world.weather;
        if (st.id === 'bands') w.sim.hold('rain', this.mgr.rate > 4);
        if (st.id === 'last') w.sim.hold('storm', this.mgr.rate > 4);
        (d.alerts || (d.alerts = [])).push({ stage: st.id, text, h: this.hoursLeft() });
    }
    when() {
        const d = this.d, g = this.game, H = this.hoursLeft();
        const at = (g.hour + H) % 24, days = Math.floor((g.hour + H) / 24);
        return `${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`} at about ${hh(at)}`;
    }
    news() {
        const d = this.d, H = this.hoursLeft();
        const lines = [
            `News: Hurricane ${d.name}, category ${d.cat}, ${Math.round(H)} hours from landfall near ${d.place}. Winds of ${d.kmh} km/h at the centre.`,
            `News: lines at petrol stations and empty water shelves across the county as ${d.name} approaches.`,
            `News: shelters are open. Traffic is at a crawl on the highways out of the Keys.`,
            `News: residents board up windows ahead of ${d.name}. Power cuts are expected; have batteries and torches ready.`,
        ];
        return lines[Math.floor(Math.random() * (this.stage >= 2 ? 4 : 2))];
    }

    // ------------------------------------------------------------ boarded windows
    // Plywood on the ground floor windows of the low buildings round the player (one instanced mesh).
    frame(dt, game) {
        const kit = this.mgr.assets.hurricane;
        if (!kit) return;
        const P = game.playerPos();
        if (this.boardK > 0 && (!this.boardAt || Math.hypot(P.x - this.boardAt.x, P.z - this.boardAt.z) > 110)) this.placeBoards(game);
        const want = Math.round(this.boards.length * this.boardK);
        const m = kit.boards;
        if (want !== m.count || this.boardsDirty) {
            this.boardsDirty = false;
            for (let i = 0; i < want; i++) { const b = this.boards[i]; m.setMatrixAt(i, _m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(_y, b.yaw), _s.set(b.w, 1, 1))); m.setColorAt(i, _c.set(b.col)); }
            m.count = want; m.visible = want > 0;
            m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
    }
    placeBoards(game) {
        const P = game.playerPos(), boxes = game.world.content.boxes || [];
        this.boardAt = { x: P.x, z: P.z };
        const cand = [];
        for (let i = 0; i < boxes.length; i++) {
            const b = boxes[i];
            const dx = b.x - P.x, dz = b.z - P.z;
            if (dx * dx + dz * dz > 150 * 150) continue;
            const tall = b.h - (b.bury || 0);
            if (tall < 3 || tall > 16 || b.w < 5 || b.d < 5) continue;
            cand.push(b);
        }
        cand.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
        const out = [], cap = this.caps.boards;
        for (const b of cand) {
            if (out.length >= cap) break;
            const rot = b.rot || 0, c = Math.cos(rot), s = Math.sin(rot);
            const base = (b.y0 !== undefined ? b.y0 + (b.bury || 0) : game.world.groundAt(b.x, b.z)) + 1.65;
            // the four faces: local x is (c, -s), local z is (s, c) (three's rotation about y)
            const faces = [[0, b.d / 2, b.w], [0, -b.d / 2, b.w], [b.w / 2, 0, b.d], [-b.w / 2, 0, b.d]];
            for (const [lx, lz, len] of faces) {
                const n = Math.min(4, Math.floor(len / 4.2));
                // (not every building: some owners do not board up)
                if (((b.id || 0) * 2654435761 >>> 0) % 5 === 0) continue;
                const nx = lx ? Math.sign(lx) : 0, nz = lz ? Math.sign(lz) : 0;
                for (let k = 0; k < n && out.length < cap; k++) {
                    const u = (k - (n - 1) / 2) * (len / Math.max(1, n));
                    const px = lx + (nx ? 0.05 * nx : u), pz = lz + (nz ? 0.05 * nz : u);
                    const wx = b.x + px * c + pz * s, wz = b.z - px * s + pz * c;
                    // the board faces out: its normal is the face's (nx, nz) turned by rot
                    const fx = nx * c + nz * s, fz = -nx * s + nz * c;
                    out.push({ x: wx, y: base, z: wz, yaw: Math.atan2(fx, fz), w: 0.9 + ((k * 7 + (b.id || 0)) % 5) * 0.08, col: BOARD_COLS[(k + (b.id || 0)) % BOARD_COLS.length] });
                }
            }
        }
        this.boards = out;
        this.boardsDirty = true;        // (drawn again on the next frame)
    }
    clearBoards() { const m = this.mgr.assets.hurricane && this.mgr.assets.hurricane.boards; if (m) { m.count = 0; m.visible = false; } this.boards = []; }

    // ------------------------------------------------------------ the shops
    // The water and snacks sell out (the shops' own menu: game/stores.js; wrapped here, not changed).
    wrapStores() {
        const S = this.game.stores;
        if (!S || S._stormWrapped) return;
        S._stormWrapped = true;
        const buy = S.buyItem.bind(S), open = S.open.bind(S), mgr = this.mgr;
        const rush = () => { const d = mgr.find('hurricane'); return d && d.prep && d.phase === 'warning' ? d.prep : null; };
        S.buyItem = (C, it, opts) => {
            const p = rush();
            if (p && RUSH_ITEMS.has(it.id) && p.shelf < 0.12) { this.game.ui.message(`Sold out: everyone is stocking up for Hurricane ${p.d.name}`, 3); p.soldOut = (p.soldOut || 0) + 1; return false; }
            return buy(C, it, opts);      // (round 30: opts.till, the till's payment: game/shop/shopping.js)
        };
        S.open = (site) => {
            const ok = open(site);
            const p = rush();
            if (ok && p && p.shelf < 0.85) this.game.ui.message(p.shelf < 0.12 ? 'The water shelves are empty: the hurricane rush' : `Hurricane rush: the water shelves are ${Math.round((1 - p.shelf) * 100)} % empty`, 3.5);
            return ok;
        };
    }

    // ------------------------------------------------------------ evacuation traffic
    // Is this road an evacuation route? The highways and avenues, and in the Keys US-1 (the Overseas Highway) and its streets.
    route(e) {
        if (e.cls === 4 || e.cls === 0) return true;
        const plan = this.game.world.plan, A = plan.nodes[e.a];
        const D = DISTRICTS[plan.district(A.x, A.z)];
        return !!(D && D.keys && (e.cls === 3 || e.cls === 1));
    }
    jamStep(game) {
        const T = game.traffic;
        if (!T) return;
        // more cars on the road, all of them slow on the routes out
        T.weatherK = Math.max(T.weatherK ?? 1, 1.7);
        for (const a of T.agents) {
            if (!a.edge || !this.route(a.edge)) continue;
            if (a.evacV === undefined) a.evacV = a.vmax;
            a.vmax = Math.min(a.evacV, 2 + ((a.id * 37) % 10) * 0.35);
        }
        // the nearest evacuation route near the player: fill it nose to tail (once a stretch)
        this.jam = this.jam.filter((a) => a.tick !== -1 && T.agents.includes(a));
        if (this.jam.length >= this.caps.jam) return;
        const P = game.playerPos(), plan = game.world.plan;
        let best = null;
        for (let r = 0; r < 6 && !best; r++) {
            const a = (r / 6) * 6.283, x = P.x + Math.cos(a) * 120, z = P.z + Math.sin(a) * 120;
            const nr = plan.nearestRoad(x, z, 260);
            if (nr && this.route(nr.edge)) best = nr;
        }
        if (!best) { const nr = plan.nearestRoad(P.x, P.z, 300); if (nr && this.route(nr.edge)) best = nr; }
        if (!best || this.jamEdges && this.jamEdges.has(best.edge.id)) return;
        (this.jamEdges || (this.jamEdges = new Set())).add(best.edge.id);
        const e = best.edge, net = T.net;
        const dir = e.oneway ? (e.oneway > 0 ? 1 : -1) : (this.d.outDir || 1);
        const s0 = net.spanStart(e, dir) + 4, s1 = net.spanEnd(e, dir) - 4;
        const lanes = Math.min(2, (e.cls === 0 || e.cls === 4) ? 2 : 1);
        const kinds = ['suv', 'pickup', 'van', 'saloon', 'hatch', 'explorer', 'pacifica', 'silverado', 'rav4', 'crv', 'tacoma', 'outback'].filter((k) => SPECS[k]);
        let n = 0;
        for (let s = s0; s < s1 && this.jam.length < this.caps.jam; s += 8.5) {
            for (let lane = 0; lane < lanes && this.jam.length < this.caps.jam; lane++) {
                const kind = kinds[(n * 5 + lane) % kinds.length];
                let ag = null;
                try { const sp = {}; T.net.pointOn(e, dir, lane, s, sp); if (T.blockedAt(sp.x, sp.z, 5)) continue; ag = T.makeAgent(kind, PAINT[(n + lane) % PAINT.length], e, dir, lane, s, 1.5); } catch (err) { ag = null; }
                if (!ag) continue;
                ag.evacV = ag.vmax; ag.vmax = 1.6 + (n % 4) * 0.4; ag.evac = true; prebuild.want(kind, 2); prebuild.want(kind, 1);
                T.agents.push(ag); this.jam.push(ag); n++;
            }
        }
        this.jamTotal += n;
    }

    // ------------------------------------------------------------ queues at the petrol stations
    queueStep(game) {
        const T = game.traffic;
        if (!T) return;
        this.queues = this.queues.filter((a) => a.tick !== -1 && T.agents.includes(a));
        const P = game.playerPos();
        this.queued = this.queued || new Set();
        for (const site of this.stations(game)) {
            if (this.queued.has(site.id) || Math.hypot(site.x - P.x, site.z - P.z) > 380) continue;
            if (this.queueAt(game, site) > 0) break;
        }
    }
    // A line of cars on the road by one station; returns how many (queueWhy says why none).
    queueAt(game, site) {
        const T = game.traffic, plan = game.world.plan;
        if (!T) { this.queueWhy = 'no traffic'; return 0; }
        this.queued = this.queued || new Set();
        // (the map's plots give the middle of the lot: its road may be well over 60 m away)
        const nr = plan.nearestRoad(site.x, site.z, 160);
        if (!nr) { this.queueWhy = 'no road near the station'; return 0; }
        this.queued.add(site.id);
        const e = nr.edge, net = T.net, len = e.len || 60;
        // the line ends at the station and goes back along the kerb lane
        const dir = e.oneway ? (e.oneway > 0 ? 1 : -1) : 1;
        const s0 = net.spanStart(e, dir) + 2, s1 = net.spanEnd(e, dir) - 2;
        const sEnd = Math.max(s0, Math.min(s1, (dir > 0 ? nr.t : 1 - nr.t) * len));
        const slots = [];
        for (let s = sEnd; s >= s0; s -= 7.5) slots.push(s);
        for (let s = sEnd + 7.5; s <= s1; s += 7.5) slots.push(s);
        if (!slots.length) { this.queueWhy = `road stretch too short (${(s1 - s0).toFixed(1)} m)`; return 0; }
        let n = 0, blocked = 0;
        for (const s of slots) {
            if (n >= this.caps.queue) break;
            let ag = null;
            try { const sp = {}; net.pointOn(e, dir, 0, s, sp); if (T.blockedAt(sp.x, sp.z, 3.5)) { blocked++; continue; } ag = T.makeAgent(['saloon', 'suv', 'pickup', 'hatch', 'van'][n % 5], PAINT[n % PAINT.length], e, dir, 0, s, 0); } catch (err) { this.queueWhy = String(err && err.message); ag = null; }
            if (!ag) continue;
            ag.evacV = ag.vmax; ag.vmax = 0.01; ag.queue = true; prebuild.want(ag.kind, 2); prebuild.want(ag.kind, 1);
            T.agents.push(ag); this.queues.push(ag); n++;
        }
        if (!n && !this.queueWhy) this.queueWhy = `${slots.length} places, ${blocked} blocked`;
        this.queueTotal += n;
        return n;
    }
    // The petrol stations: the stores' fuel chains and the map's petrol station plots (world/lots.js places).
    stations(game) {
        if (this._st) return this._st;
        const out = [];
        const S = game.stores;
        if (S && S.sites) for (const s of S.sites) { const C = CHAINS[s.chain]; if (C && C.kind === 'fuel') out.push({ id: s.id, x: s.x, z: s.z, name: s.name }); }
        const P = game.world.content && game.world.content.places;
        if (P) P.forEach((p, i) => { if (p.name === 'petrol') out.push({ id: `petrol${i}`, x: p.x, z: p.z, name: 'petrol station' }); });
        this._st = out;
        return out;
    }
    // the cars drive on again
    release(list) {
        for (const a of list) if (a.evacV !== undefined) { a.vmax = a.evacV; a.evacV = undefined; }
        list.length = 0;
    }
    // Landfall: the jams and queues are over (they would sit in the flood), the rush is over.
    done(game) {
        this.release(this.jam); this.release(this.queues);
        if (game.traffic) for (const a of game.traffic.agents) if (a.evacV !== undefined) { a.vmax = a.evacV; a.evacV = undefined; }
        this.evacuating = false;
    }
}
