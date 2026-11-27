// Street props and nature, looked at: pictures of seven places (a city street, a suburban
// street, a village street, farmland, a forest edge, a beach, the park) from 5 m, 30 m and
// 100 m, by day and by night, at a quality level; and for each view the draw calls,
// triangles and shader programs, and how many street props and trees are drawn.
//
//   node web/test/streetlook.mjs [--html web/dist/SBS-SandboxSimulator.html] [--quality low]
//        [--places city,suburb,village,farm,forest,beach,park] [--dist 5,30,100] [--hours day,night]
//        [--w 640 --h 360] [--tag before] [--out web/test/shots/streetlook_<tag>_<level>.json]
//
// Pictures: web/test/shots/street_<tag>_<level>_<place>_<dist>_<hour>.jpg (the shots folder is
// not committed). The 5 m view stands next to the nearest thing that matters at that place
// (a traffic light, a street lamp, a tree) and looks at it; 30 m and 100 m step back and up.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
const level = arg('quality', 'low');
const tag = arg('tag', 'now');
const PLACES = arg('places', 'city,suburb,village,farm,forest,beach,park,airfield').split(',');
const DISTS = arg('dist', '5,30,100').split(',').map(Number);
const HOURS = { day: 13, night: 23 };
const hours = arg('hours', 'day,night').split(',');
const W = Number(arg('w', 640)), H = Number(arg('h', 360));
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });
// seed point and what the near view looks at: tlight, lamp (a street lamp), small (a park
// lamp), tree:<type> (TREE in world/lots.js: 0 broad, 1 pine, 2 palm, 3 cypress, 4 cactus), any tree
const WHERE = {
    city: { at: [2, 625], look: 'tlight' },
    suburb: { at: 'suburb', look: 'lamp' },
    village: { at: 'town', look: 'lamp' },
    farm: { at: 'farm', look: 'tree' },
    forest: { at: 'forest', look: 'tree:1' },
    beach: { at: 'beach', look: 'tree:2' },
    park: { at: [-198, 370], look: 'small' },
    airfield: { at: [700, -500], look: 'prop:15' },
    fence: { at: 'suburb', look: 'fence' },
    farmfence: { at: 'rural', look: 'fence' },
};

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const kill = setTimeout(() => { console.error('[streetlook] timed out'); process.exit(3); }, Number(arg('minutes', 90)) * 60000);
let fails = 0;
const report = { html: path.basename(html), level, views: {} };
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
    await page.addInitScript((s) => {
        try {
            s.device = { v: 1, raw: 'test', ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* the game copes */ }
    }, { quality: level, shadows: !/low/.test(level), autoRes: false, weather: 'clear', traffic: 0.3, people: 0.3, softBody: false, fpsCap: 0, manual: { quality: true, autoRes: true, shadows: true } });
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 1000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; g.settings.dayMinutes = 100000; const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; });
    const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 200 }); };
    const settle = async () => { await waitFrames(4); await page.waitForFunction(() => { const s = window.__NH.world.city.stream; return !s || s.cursor >= s.want.length; }, null, { timeout: 600000, polling: 500 }).catch(() => {}); await waitFrames(6); };
    await waitFrames(3);
    report.programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    for (const place of PLACES) {
        const W0 = WHERE[place];
        // go there and let the land stream in, then find what to look at
        W0.xz = await page.evaluate((at) => { if (typeof at !== 'string') return at; const v = window.__NH.world.plan.viewSpots[at]; return [v.x, v.z]; }, W0.at);
        await page.evaluate(([x, z]) => { const g = window.__NH; g.debugCam = { x, y: g.world.groundAt(x, z) + 30, z, yaw: 0, pitch: -0.3 }; }, W0.xz);
        await settle();
        const target = await page.evaluate(([x, z, look]) => {
            const g = window.__NH, city = g.world.city;
            let best = null, bd = 1e18;
            const consider = (it, h) => { const d = (it.x - x) ** 2 + (it.z - z) ** 2; if (d < bd) { bd = d; best = { x: it.x, z: it.z, y: it.y ?? g.world.groundAt(it.x, it.z), h, yaw: it.yaw ?? it.rot ?? 0 }; } };
            for (const ch of city.live.values()) {
                if (look === 'tlight') for (const t of ch.tlights || []) consider(t, 4);
                else if (look === 'lamp' || look === 'small') for (const p of ch.props || []) { if (p.type === 0 && !!p.small === (look === 'small')) consider(p, look === 'small' ? 3 : 5); }
                else if (look === 'fence') { for (const p of ch.plain || []) if ((p.w < 0.2 || p.d < 0.2) && Math.max(p.w, p.d) > 3 && p.h > 0.9 && p.h < 2.3) consider(p, 1.5); }
                else if (look.startsWith('prop:')) { for (const p of ch.props || []) if (p.type === Number(look.slice(5))) consider(p, 6.5); }
                else for (const t of ch.trees || []) if (look === 'tree' || t.type === Number(look.split(':')[1])) consider(t, 5 * (t.s || 1));
            }
            if (!best) { const y = g.world.groundAt(x, z); best = { x, z, y, h: 2, yaw: 0 }; }
            // the side the camera stands on: towards the nearest road, so the view looks along the street
            const nr = g.world.plan.nearestRoad(best.x, best.z, 200);
            if (nr && nr.edge) { const e = nr.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b]; best.along = Math.atan2(B.x - A.x, B.z - A.z); } else best.along = 0.6;
            return best;
        }, [...W0.xz, W0.look]);
        for (const dist of DISTS) {
            await page.evaluate(([t, d]) => {
                const g = window.__NH;
                const a = t.along + 0.55;           // from along the street, a little to the side
                const cx = t.x - Math.sin(a) * d, cz = t.z - Math.cos(a) * d;
                const cy = Math.max(g.world.groundAt(cx, cz) + (d <= 5 ? 1.7 : d <= 30 ? 7 : 28), t.y + (d <= 5 ? 1.2 : 0));
                const ty = t.y + t.h * 0.55;
                g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(t.x - cx, t.z - cz), pitch: Math.atan2(ty - cy, Math.hypot(t.x - cx, t.z - cz)) };
            }, [target, dist]);
            await settle();
            for (const h of hours) {
                await page.evaluate((hr) => { window.__NH.hour = hr; }, HOURS[h]);
                await waitFrames(4);
                const s = await page.evaluate(() => {
                    const g = window.__NH, city = g.world.city, info = g.renderer.info;
                    const out = { calls: info.render.calls, tris: info.render.triangles, programs: info.programs.length, props: 0, trees: 0, tex: info.memory.textures, geos: info.memory.geometries };
                    try { const r = g.gpuMem && g.gpuMem.report(); if (r) { out.gpuMB = +(r.total / 1048576).toFixed(1); const t = Object.entries(r.categories || {}).filter(([k]) => /texture/i.test(k)).reduce((a, [, v]) => a + v.bytes, 0); out.texMB = +(t / 1048576).toFixed(1); } } catch (e) { /* no ledger */ }
                    for (const f of city.propFields.values()) if (f.mesh.visible) out.props += f.mesh.count;
                    if (city.F.tlights.mesh.visible) out.props += city.F.tlights.mesh.count;
                    for (const lf of (city.pbrFields || new Map()).values()) for (const m of new Set(lf.meshes)) if (m.visible) out.props += m.count;
                    for (const tf of Object.values(city.treeFields)) { for (const f of tf) if (f.mesh.visible) out.trees += f.mesh.count; if (tf.ring && tf.ring.mesh.visible) out.trees += tf.ring.mesh.count; }
                    // the street props' and trees' own share: instances x triangles per kind (the frame's whole count includes shadows and everything else)
                    const names = new Map();
                    const PN = ['lamp', 'bench', 'bin', 'hydrant', 'busstop', 'mailbox', 'umbrella', 'lifeguard', 'bollard', 'cone', 'barrier', 'tlight', 'billboard', 'phone', 'turbine', 'windsock', 'rlight'];
                    for (const [k, f] of city.propFields) names.set(f.mesh, (k & 1 ? 'parklamp' : PN[k >> 1] || 'prop' + (k >> 1)));
                    names.set(city.F.tlights.mesh, 'tlight');
                    const TN = ['broad', 'pine', 'palm', 'cypress', 'cactus'];
                    for (const [t, tf] of Object.entries(city.treeFields)) { tf.forEach((f, i) => names.set(f.mesh, `tree ${TN[t]} ${i ? 'leaves' : 'trunk'}`)); if (tf.ring) names.set(tf.ring.mesh, `tree ${TN[t]} far`); }
                    for (const [id, lf] of (city.pbrFields || new Map())) lf.meshes.forEach((m, l) => { if (!names.has(m)) names.set(m, `model ${id} lod${l}`); });
                    const tri = (m) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
                    const kinds = {};
                    for (const [m, n] of names) if (m.visible && m.count > 0) { const k = kinds[n] || (kinds[n] = [0, 0]); k[0] += m.count; k[1] += m.count * tri(m); }
                    out.kinds = kinds;
                    out.propTris = Object.entries(kinds).filter(([n]) => !n.startsWith('tree')).reduce((a, [, v]) => a + v[1], 0);
                    out.treeTris = Object.entries(kinds).filter(([n]) => n.startsWith('tree')).reduce((a, [, v]) => a + v[1], 0);
                    return out;
                });
                const key = `${place}_${dist}_${h}`;
                report.views[key] = s;
                console.log(`[streetlook] ${level} ${key}: ${s.calls} draws, ${(s.tris / 1000).toFixed(0)}k tris, ${s.programs} programs, GPU ${s.gpuMB} MB (textures ${s.texMB} MB); props drawn ${s.props} (${(s.propTris / 1000).toFixed(0)}k tris), tree instances ${s.trees} (${(s.treeTris / 1000).toFixed(0)}k tris)`);
                if (process.argv.includes('--kinds')) console.log('    ' + Object.entries(s.kinds).sort((a, b) => b[1][1] - a[1][1]).slice(0, 14).map(([n, v]) => `${n} ${v[0]}x=${(v[1] / 1000).toFixed(1)}k`).join(', '));
                await page.screenshot({ path: path.join(outDir, `street_${tag}_${level}_${key}.jpg`), type: 'jpeg', quality: 85, timeout: 900000 });
            }
        }
    }
    report.programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    console.log(`[streetlook] programs at the start of play ${report.programs0}, at the end ${report.programs1}`);
    if (errors.length) { console.log(`[streetlook] page errors: ${errors.slice(0, 4).join(' | ')}`); fails++; }
} catch (e) {
    console.error('[streetlook] failed:', e.message.split('\n').slice(0, 3).join(' '));
    fails++;
} finally {
    clearTimeout(kill);
    await browser.close();
}
fs.writeFileSync(arg('out', path.join(outDir, `streetlook_${tag}_${level}.json`)), JSON.stringify(report, null, 1));
process.exit(fails ? 1 : 0);
