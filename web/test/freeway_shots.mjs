// Pictures of a city's freeways (round 22), found by rule so every city gets the same set:
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=atlanta node web/test/freeway_shots.mjs [--only name] [--wait ms]
// into web/test/shots/r22/freeways/<city>_<view>.jpg: the busiest interchange from the air and from one of its
// decks, the longest run of deck from the side, on it and from the street under it, the deepest cutting with a
// street's bridge over it, a tunnel's mouth and the inside of the tube, and the map screen.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CITY, openCity, play } from './lib/city.mjs';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const ONLY = arg('only', ''), WAIT = +arg('wait', 14000);
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots', 'r22', 'freeways');
fs.mkdirSync(dir, { recursive: true });
let code = 0, o = null;
try {
    o = await openCity(CITY, { width: 1600, height: 900 });
    const page = o.page;
    await play(page);
    const views = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, V = [];
        const look = (name, x, y, z, tx, ty, tz, label) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz, label });
        const mid = (e) => { const A = plan.nodes[e.a], B = plan.nodes[e.b]; return { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2, y: plan.edgeHeight(e, 0.5), dx: (B.x - A.x) / e.len, dz: (B.z - A.z) / e.len }; };
        const fw = plan.edges.filter((e) => e.fw);
        // the busiest interchange: the 400 m square with the most carried ramp
        const cells = new Map();
        for (const e of fw) { if (!e.span) continue; const m = mid(e), k = Math.floor(m.x / 400) + ',' + Math.floor(m.z / 400); const c = cells.get(k) || cells.set(k, { n: 0, x: 0, z: 0, top: 0 }).get(k); c.n += e.len; c.x += m.x * e.len; c.z += m.z * e.len; c.top = Math.max(c.top, m.y - plan.heightAt(m.x, m.z)); }
        let ic = null; for (const c of cells.values()) if (!ic || c.n * (1 + c.top / 10) > ic.n * (1 + ic.top / 10)) ic = c;
        if (ic) { const x = ic.x / ic.n, z = ic.z / ic.n, y = w.groundAt(x, z); look('interchange_air', x - 150, y + 130, z + 190, x, y, z); look('interchange_low', x + 170, y + 38, z + 120, x, y + 8, z); }
        // the longest run of deck on a carriageway: its highest piece
        let hi = null; for (const e of fw) { if (!e.span || e.ramp) continue; const m = mid(e), c = m.y - plan.heightAt(m.x, m.z); if (!hi || c > hi.c) hi = { e, m, c }; }
        if (hi) { const m = hi.m; look('deck_side', m.x - m.dz * 90 - m.dx * 60, m.y + 6, m.z + m.dx * 90 - m.dz * 60, m.x, m.y - 2, m.z); look('deck_on', m.x - m.dx * 30 - m.dz * 5.4, m.y + 2.2, m.z - m.dz * 30 + m.dx * 5.4, m.x + m.dx * 200, m.y + 3, m.z + m.dz * 200); look('deck_under', m.x - m.dz * 30 + m.dx * 20, plan.heightAt(m.x - m.dz * 30, m.z + m.dx * 30) + 1.8, m.z + m.dx * 30 + m.dz * 20, m.x, m.y, m.z); }
        // the deepest cutting
        let lo = null; for (const e of fw) { if (!e.cut || e.tube || e.ramp) continue; const A = plan.nodes[e.a], B = plan.nodes[e.b], d = -((A.lift || 0) + (B.lift || 0)) / 2; if (!lo || d > lo.d) lo = { e, m: mid(e), d }; }
        if (lo) { const m = lo.m; look('cutting_air', m.x - m.dx * 150 - m.dz * 40, m.y + 75, m.z - m.dz * 150 + m.dx * 40, m.x + m.dx * 60, m.y, m.z + m.dz * 60); look('cutting_in', m.x - m.dx * 40 - m.dz * 5.4, m.y + 2.2, m.z - m.dz * 40 + m.dx * 5.4, m.x + m.dx * 200, m.y + 4, m.z + m.dz * 200); }
        // a tunnel: its longest; the mouth from outside, and the inside
        const tubes = plan.edges.filter((e) => e.tube); const by = new Map();
        for (const e of tubes) { const k = e.name || '?'; (by.get(k) || by.set(k, []).get(k)).push(e); }
        let tb = null; for (const [k, l] of by) { const len = l.reduce((a, e) => a + e.len, 0); if (!tb || len > tb.len) tb = { k, l, len }; }
        if (tb) {
            const mouth = tb.l.find((e) => [e.a, e.b].some((v) => plan.nodes[v].edges.some((id) => !plan.edges[id].tube))) || tb.l[0];
            const N = [mouth.a, mouth.b].map((v) => plan.nodes[v]).find((n) => n.edges.some((id) => !plan.edges[id].tube)) || plan.nodes[mouth.a], O = plan.nodes[mouth.a === N.id ? mouth.b : mouth.a];
            const dx = (N.x - O.x) / mouth.len, dz = (N.z - O.z) / mouth.len;
            look('tunnel_mouth', N.x + dx * 45 - dz * 6, N.y + 5, N.z + dz * 45 + dx * 6, N.x - dx * 20, N.y + 2, N.z - dz * 20, tb.k);
            const e = tb.l[Math.floor(tb.l.length / 2)], m = mid(e);
            look('tunnel_in', m.x - m.dx * 20, m.y + 1.6, m.z - m.dz * 20, m.x + m.dx * 60, m.y + 1.8, m.z + m.dz * 60, tb.k);
        }
        return V;
    });
    console.log(`[freeway_shots] ${CITY}: ${views.length} views`);
    for (const v of views) {
        if (ONLY && !v.name.startsWith(ONLY)) continue;
        await page.evaluate((v) => { const g = window.__NH; g.hour = 13; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch }; if (g.world.focus) g.world.focus(v.px, v.pz); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, v);
        await page.waitForTimeout(WAIT);
        await page.screenshot({ path: path.join(dir, `${CITY}_${v.name}.jpg`), type: 'jpeg', quality: 80 });
        console.log(`[freeway_shots] ${v.name}${v.label ? ` (${v.label})` : ''}`);
    }
} catch (e) { console.log(`[freeway_shots] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[freeway_shots] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[freeway_shots] FAILED' : '[freeway_shots] done');
process.exit(code);
