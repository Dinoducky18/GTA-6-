// The Content pack's things to find and see (round 31): per city or region, from activities/<city>.json in the pack
// (checked by ./validate.js checkActivities):
//   collect   a set of things hidden round the map (lost postcards, cowboy boots, gull feathers ...): walk or drive
//             into each; all of a set found pays its tier
//   sight     the places worth seeing (each a landmark or a kind of place): get there, and it is ticked off with a
//             photograph on the phone; all of them pays its tier
// Every point is a rule of missions/where.js (resolved once on this map and kept in the save), never a coordinate.
// One instanced mesh for all the markers (no new shader: a plain material like the missions' rings), a check four
// times a second with no allocation, blips on the map for sights and for the set the player has started.
//
//   game.contentActivities.sets()     [{ id, kind, name, found, total, done }]
//   game.contentActivities.points     [{ set, i, x, z, y, got }] (resolved ones)
import * as THREE from 'three';
import { tierPay, tierRep } from './pay.js';
import { hash } from '../missions/where.js';
import { WORLD, DISTRICTS } from '../../world/plan.js';
import { row, line, head } from '../phone/kit.js';

const MAX = 400;
const STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/></svg>';
const COLORS = { collect: 0xffc837, sight: 0x00abeb };

export class ContentActivities {
    constructor(game, data) {
        this.game = game;
        this.data = data;
        this.perfName = 'contentacts';
        this.list = data.activities;
        this.points = [];
        this.todo = [];
        for (const a of this.list) {
            (a.points || []).forEach((rule, i) => this.todo.push({ a, i, rule, tries: 0 }));
            if (a.spread) this.todo.push({ a, spread: true, tries: 0 });
            a.total = (a.points || []).length + (a.spread ? Math.min(60, a.spread.count || 0) : 0);
        }
        this.t = 0; this.rt = 0;
        const geo = new THREE.OctahedronGeometry(0.55, 0);
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.92 });
        this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
        this.mesh.name = 'content:collectables';
        this.mesh.count = 0; this.mesh.frustumCulled = false;
        game.scene.add(this.mesh);
        this._m = new THREE.Matrix4(); this._c = new THREE.Color();
        this.marks = [];
        this.hookPhone();
        // (a new game or a loaded one: what has been found is that game's)
        const onStart = game.onStart;
        game.onStart = (cont) => { if (onStart) onStart(cont); this.reload(); };
    }
    reload() { for (const p of this.points) p.got = this.gotList(p.a).includes(p.i); this.redraw(); }
    get st() { const p = this.game.progress; if (!p.cp || typeof p.cp !== 'object') p.cp = {}; if (!p.cp.got || typeof p.cp.got !== 'object') p.cp.got = {}; if (!p.cp.spots || typeof p.cp.spots !== 'object') p.cp.spots = {}; if (!p.cp.paid || typeof p.cp.paid !== 'object') p.cp.paid = {}; return p.cp; }
    gotList(a) { const g = this.st.got; if (!Array.isArray(g[a.id])) g[a.id] = []; return g[a.id]; }

    // a few of the points are found each call (their buildings may still be coming: tried again later)
    resolve(n = 6) {
        const M = this.game.missions; if (!M || !M.where) return;
        const S = this.st.spots;
        for (let k = 0; k < n && this.todo.length; k++) {
            const t = this.todo.shift();
            if (t.spread) { if (!this.spreadOut(t.a)) { if (++t.tries < 8) this.todo.push(t); } continue; }
            const key = `${t.a.id}:${t.i}`;
            let p = S[key] && Number.isFinite(S[key].x) ? S[key] : null;
            if (!p) { try { p = M.where.resolve(t.rule, { points: {} }, `cp:${key}`); } catch (e) { p = null; } if (p) S[key] = { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 }; }
            if (!p) { if (++t.tries < 8) this.todo.push(t); continue; }
            // (two points of a set closer than 25 m: the second is moved along by rule, so each is its own find)
            const w = this.game.world;
            this.points.push({ a: t.a, i: t.i, x: p.x, z: p.z, y: w.groundAt(p.x, p.z, 300) + 1.1, got: this.gotList(t.a).includes(t.i) });
        }
        this.redraw();
    }
    // A set spread over the whole map by rule (a.spread: { count, kinds?: district kinds, gap?: metres between two }):
    // places on land at a kerb, picked by a seeded hash of the set's id (the same on every machine and every game),
    // at least `gap` apart and not at the start. Kept in the save like the others.
    spreadOut(a) {
        const g = this.game, w = g.world, plan = w.plan, M = g.missions, S = this.st.spots;
        const sp = a.spread, n = Math.min(60, sp.count || 0), off = (a.points || []).length, gap = sp.gap || 260;
        if (S[`${a.id}:${off}`]) { for (let i = 0; i < n; i++) { const p = S[`${a.id}:${off + i}`]; if (p) this.points.push({ a, i: off + i, x: p.x, z: p.z, y: w.groundAt(p.x, p.z, 300) + 1.1, got: this.gotList(a).includes(off + i) }); } return true; }
        if (!M || !M.where || !plan) return false;
        const R = plan.miami && plan.miami.w ? { x0: plan.miami.x0, z0: plan.miami.z0, w: plan.miami.w, h: plan.miami.h } : { x0: WORLD.x0 + 400, z0: WORLD.z0 + 400, w: WORLD.x1 - WORLD.x0 - 800, h: WORLD.z1 - WORLD.z0 - 800 };
        const kinds = sp.kinds ? new Set(sp.kinds) : null, start = g.playerPos(), got = [];
        for (let k = 0; got.length < n && k < n * 40; k++) {
            const x = R.x0 + hash(`${a.id}:${k}:x`) * R.w, z = R.z0 + hash(`${a.id}:${k}:z`) * R.h;
            if (plan.heightAt(x, z) < 0.5) continue;
            const dId = plan.district(x, z), ds = dId === 255 ? null : DISTRICTS[dId];
            if (!ds || (kinds && !kinds.has(ds.kind))) continue;
            const p = M.where.kerb(x, z, 'kerb', 120);
            if (!p || plan.heightAt(p.x, p.z) < 0.3) continue;
            if ((p.x - start.x) ** 2 + (p.z - start.z) ** 2 < 220 * 220) continue;
            if (got.some((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < gap * gap)) continue;
            got.push(p);
        }
        if (got.length < Math.min(n, 3)) return false;
        a.total = off + got.length;
        got.forEach((p, i) => { S[`${a.id}:${off + i}`] = { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 }; this.points.push({ a, i: off + i, x: p.x, z: p.z, y: w.groundAt(p.x, p.z, 300) + 1.1, got: this.gotList(a).includes(off + i) }); });
        return true;
    }
    redraw() {
        const m = this._m, c = this._c, mesh = this.mesh;
        let n = 0;
        this.marks.length = 0;
        for (const p of this.points) {
            if (p.got || n >= MAX) continue;
            m.makeTranslation(p.x, p.y, p.z); mesh.setMatrixAt(n, m);
            c.setHex(COLORS[p.a.kind] || 0xffffff); mesh.setColorAt(n, c);
            n++;
            if (p.a.kind === 'sight' || this.gotList(p.a).length) this.marks.push({ x: p.x, z: p.z, color: p.a.kind === 'sight' ? '#00abeb' : '#ffc837', size: 3, cat: 'other', label: p.a.name, kind: p.a.kind === 'sight' ? 'a sight to see' : 'a collectable' });
        }
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    blips(out) { for (let k = 0; k < this.marks.length; k++) out.push(this.marks[k]); }

    update(dt) {
        const g = this.game;
        this.rt -= dt;
        if (this.todo.length && this.rt <= 0) { this.rt = 2; this.resolve(); }
        this.mesh.rotation.y = 0;
        this.t -= dt; if (this.t > 0) return; this.t = 0.25;
        if (g.state !== 'playing') return;
        const P = g.playerPos(), r2 = g.mode === 'drive' ? 25 : 6.25;
        for (let k = 0; k < this.points.length; k++) {
            const p = this.points[k];
            if (p.got) continue;
            const dx = p.x - P.x, dz = p.z - P.z;
            if (dx * dx + dz * dz > (p.a.kind === 'sight' ? 144 : r2) || Math.abs(P.y - p.y) > 8) continue;
            this.take(p);
        }
    }
    take(p) {
        const g = this.game, a = p.a, got = this.gotList(a);
        p.got = true;
        if (!got.includes(p.i)) got.push(p.i);
        const total = a.total;
        if (g.audio && g.audio.beep) g.audio.beep(2);
        const what = a.kind === 'sight' ? `${a.name}: ${a.pointNames && a.pointNames[p.i] ? a.pointNames[p.i] : 'seen'}, a photo on your phone` : `${a.name}: ${got.length} of ${total}`;
        if (g.ui && g.ui.toast) g.ui.toast(what, { kind: 'mission', key: 'cpact', secs: 3 });
        if (got.length >= total && !this.st.paid[a.id]) {
            this.st.paid[a.id] = 1;
            const pay = a.reward ? tierPay(a.reward.tier) : 0;
            g.money += pay;
            if (g.missions && g.missions.state) g.missions.state.rep += a.reward ? tierRep(a.reward.tier) : 0;
            if (g.ui && g.ui.big) g.ui.big(`${a.name.toUpperCase()}: ALL FOUND`, 3);
            if (g.ui && g.ui.toast) g.ui.toast(`${a.name}: complete. $${pay.toLocaleString('en-US')}`, { kind: 'money', key: 'cpactdone', secs: 4 });
        }
        this.redraw();
        if (g.autosaveSoon) g.autosaveSoon('collect');
    }
    sets() { return this.list.map((a) => ({ id: a.id, kind: a.kind, name: a.name, found: this.gotList(a).length, total: a.total, done: this.gotList(a).length >= a.total })); }

    hookPhone() {
        const ph = this.game.phone;
        if (!ph || !ph.addApp) return;
        ph.addApp({ id: 'contentfind', name: 'Explore', icon: STAR, open: (s) => {
            head(s, 'Explore');
            line(s, 'Things to find and places to see here.', 'ph-text');
            for (const a of this.list) {
                const got = this.gotList(a).length, total = a.total;
                row(s, { title: a.name, sub: a.blurb || '', right: `${got}/${total}`, icon: a.kind === 'sight' ? 'S' : 'C', pick: () => this.nearest(a) });
            }
            return null;
        } });
    }
    // the route to the nearest one of a set still to find (a sight: always; a collectable: only once one is found)
    nearest(a) {
        const g = this.game, P = g.playerPos();
        let best = null, bd = 1e18;
        for (const p of this.points) if (p.a === a && !p.got) { const d = (p.x - P.x) ** 2 + (p.z - P.z) ** 2; if (d < bd) { bd = d; best = p; } }
        if (!best) return false;
        if (a.kind !== 'sight' && !this.gotList(a).length) { if (g.ui && g.ui.toast) g.ui.toast(`${a.name}: find the first one yourself`, { kind: 'nav', key: 'nav', secs: 3 }); return false; }
        g.nav.setWaypoint(best.x, best.z, a.name, { quiet: true });
        return true;
    }
}
