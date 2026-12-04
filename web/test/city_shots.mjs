// Pictures of a city (round 21), found by rule so every city gets the same set:
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=newyork node web/test/city_shots.mjs [--quality high]
// into web/test/shots/r21/<city>/: the centre from the air, the longest bridge from the side and from
// its deck, a place where the map's streets go on into the belt, the belt's rim looking out of the
// world, the first named water, the tallest building from the street, and the map screen.
// It also counts what is far outside the world (markers, vehicles): anything the Miami land's rules
// left where this city has nothing.
import path from 'node:path';
import { CITY, openCity, play, shotDir } from './lib/city.mjs';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const ONLY = arg('only', '');      // --only lm_ : only the views whose name starts so
let code = 0, o = null;
try {
    o = await openCity(CITY, { width: 1600, height: 900 });
    const page = o.page;
    if (arg('quality', '')) await page.evaluate((q) => { const g = window.__NH; g.settings.quality = q; if (g.applySettings) g.applySettings('quality'); }, arg('quality', ''));
    await play(page);
    const views = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, M = plan.miami, P0 = g.playerPos(), V = [];
        const look = (name, x, y, z, tx, ty, tz) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz });
        // the centre from the air
        look('centre_air', P0.x - 500, w.groundAt(P0.x, P0.z) + 420, P0.z + 700, P0.x, 40, P0.z);
        // the longest bridge
        const by = new Map();
        for (const e of plan.bridgeEdges || []) { const k = e.name || '?'; (by.get(k) || by.set(k, []).get(k)).push(e); }
        let best = null; for (const [k, l] of by) { const len = l.reduce((a, e) => a + e.len, 0); if (/Bridge/.test(k) && (!best || len > best.len)) best = { k, l, len }; }
        if (!best) for (const [k, l] of by) { const len = l.reduce((a, e) => a + e.len, 0); if (!best || len > best.len) best = { k, l, len }; }
        if (best) {
            const e = best.l[Math.floor(best.l.length / 2)], A = plan.nodes[e.a], B = plan.nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
            look('bridge_side', mx - dz * 260 + dx * 120, 22, mz + dx * 260 + dz * 120, mx, plan.edgeHeight(e, 0.5), mz);
            look('bridge_deck', mx - dx * 40, plan.edgeHeight(e, 0.5) + 3.2, mz - dz * 40, mx + dx * 200, plan.edgeHeight(e, 0.5) + 6, mz + dz * 200);
            V[V.length - 1].label = best.k; V[V.length - 2].label = best.k;
        }
        // where the map's streets go on into the belt
        const L = M.links && M.links[Math.floor(M.links.length / 2)];
        if (L) look('belt_join', L.from.x + (L.from.x - L.to.x) * 1.2, w.groundAt(L.from.x, L.from.z) + 60, L.from.z + (L.from.z - L.to.z) * 1.2 + 90, L.to.x, w.groundAt(L.to.x, L.to.z), L.to.z);
        // the rim: from the belt of each side with land, looking out of the world
        const W = { x0: M.x0, z0: M.z0, x1: M.x0 + M.w, z1: M.z0 + M.h };
        for (const [name, x, z, ox, oz] of [['rim_west', W.x0 - 1300, (W.z0 + W.z1) / 2, -1, 0], ['rim_north', (W.x0 + W.x1) / 2, W.z0 - 1300, 0, -1], ['rim_east', W.x1 + 1300, (W.z0 + W.z1) / 2, 1, 0], ['rim_south', (W.x0 + W.x1) / 2, W.z1 + 1300, 0, 1]]) {
            let px = x, pz = z, ok = false;
            for (let k = 0; k < 40 && !ok; k++) { const q = ox ? [x, z + (k % 2 ? 1 : -1) * k * 150] : [x + (k % 2 ? 1 : -1) * k * 150, z]; if (plan.heightAt(q[0], q[1]) > 1.5) { px = q[0]; pz = q[1]; ok = true; } }
            if (ok) look(name, px, w.groundAt(px, pz) + 45, pz, px + ox * 3000, 60, pz + oz * 3000);
        }
        // the water
        let wx = null; for (let r = 200; r < 6000 && !wx; r += 200) for (let a = 0; a < 12 && !wx; a++) { const x = P0.x + Math.cos(a * 0.524) * r, z = P0.z + Math.sin(a * 0.524) * r; if (plan.heightAt(x, z) < -3 && plan.heightAt(x + 60, z) < -3 && plan.heightAt(x - 60, z) < -3) wx = [x, z]; }
        if (wx) { look('water', wx[0], 14, wx[1], P0.x, 60, P0.z); V[V.length - 1].label = w.districtName(wx[0], wx[1]); }
        // the tallest building, from the nearest street
        const B = M.data.bld; let ti = 0; for (let i = 1; i < B.n; i++) if (B.h[i] > B.h[ti]) ti = i;
        const tx = M.x0 + B.x[ti], tz = M.z0 + B.z[ti], nr = plan.nearestRoad(tx + 180, tz + 140, 400);
        if (nr) { look('tallest', nr.x, w.groundAt(nr.x, nr.z) + 2, nr.z, tx, B.h[ti] * 0.55, tz); V[V.length - 1].label = `${Math.round(B.h[ti])} m`; }
        // each landmark of the city (content.cityLandmarks): from 260 m to its south-west, looking at its middle height
        const CL = w.content.cityLandmarks || {};
        for (const [id, L] of Object.entries(CL)) { look('lm_' + id, L.x - 190, Math.max(30, L.y + 70), L.z + 180, L.x, L.y + 90, L.z); V[V.length - 1].label = L.name; }
        // what is far outside the world
        const far = (p) => !p || !(Math.abs(p.x) < 2e4 && Math.abs(p.z) < 2e4);
        const out = { markers: g.activities && g.activities.markers ? g.activities.markers.filter((m) => far(m)).length : -1, vehicles: g.vehicles.filter((v) => far(v.pos)).length, markersAll: g.activities && g.activities.markers ? g.activities.markers.length : -1 };
        return { V, out };
    });
    console.log(`[city_shots] ${CITY}: ${views.V.length} views; far outside the world: ${JSON.stringify(views.out)}`);
    for (const v of views.V) {
        if (ONLY && !v.name.startsWith(ONLY)) continue;
        await page.evaluate((v) => { const g = window.__NH; g.hour = 13; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch }; if (g.world.focus) g.world.focus(v.px, v.pz); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, v);
        await page.waitForTimeout(v.name === 'centre_air' ? 22000 : 14000);
        await page.screenshot({ path: path.join(shotDir(), `${v.name}.jpg`), type: 'jpeg', quality: 82 });
        console.log(`[city_shots] ${v.name}${v.label ? ` (${v.label})` : ''}`);
    }
    await page.evaluate(() => { const g = window.__NH; g.debugCam = null; const hud = document.getElementById('hud'); if (hud) hud.style.visibility = ''; });
} catch (e) { console.log(`[city_shots] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[city_shots] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[city_shots] FAILED' : '[city_shots] done');
process.exit(code);
