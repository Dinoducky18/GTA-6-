// Pictures of New York's street fabric (round 23), for looking at: stoops, fire escapes, sidewalk sheds and scaffolds,
// subway stairs, steam stacks and vents, by day and at night. No pass or fail but the page's own errors, and that each
// kind's pieces are drawn by the building kit where the spot is (the kit has them in its mesh).
//   node --max-old-space-size=8000 --import ./web/test/lib/three-node.mjs web/test/ny_fabric_spots.mjs > /tmp/spots.json
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_SPOTS=/tmp/spots.json node web/test/ny_fabric_shots.mjs [--quality high]
// Pictures: web/test/shots/r23/newyork/fabric_<kind>_<n>_<day|night>.jpg
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openCity, play } from './lib/city.mjs';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots', 'r23', 'newyork');
fs.mkdirSync(dir, { recursive: true });
const spots = JSON.parse(fs.readFileSync(process.env.NH_SPOTS, 'utf8'));
let code = 0;
const o = await openCity('newyork');
const page = o.page;
try {
    // (the quality held where it is asked for: the automatic tuner would take a software-drawn page down to Very low, where
    // the building kit is off; as web/test/city_landmarks.mjs does)
    const hold = (q) => page.evaluate((q) => { const g = window.__NH; g.settings.quality = q; g.settings.weather = 'clear'; g.settings.autoRes = false; g.settings.resScale = 1; if (g.applySettings) g.applySettings('quality'); if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.dynRes && g.dynRes.set) g.dynRes.set(1); }, q);
    await hold(arg('quality', 'high'));
    await play(page);
    await hold(arg('quality', 'high'));
    const n = {};
    for (const s of spots) {
        n[s.kind] = (n[s.kind] || 0) + 1;
        for (const when of ['day', 'night']) {
            const r = await page.evaluate(async ({ s, when }) => {
                const g = window.__NH;
                g.hour = when === 'day' ? 13 : 22; if (g.world.sky.setHour) g.world.sky.setHour(g.hour);
                g.player.place(s.x, s.y + 0.2, s.z, 0); g.mode = 'foot';
                const dx = s.look.x - s.cam.x, dy = s.look.y - s.cam.y, dz = s.look.z - s.cam.z;
                g.debugCam = { x: s.cam.x, y: s.cam.y, z: s.cam.z, yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
                g.noDraw = false;
                // (frames until the streamed chunks and the kit's pieces round the spot are in)
                for (let i = 0; i < 160; i++) { g.frame(); if (i % 20 === 19) await new Promise((r) => setTimeout(r, 0)); }
                const K = g.world.city && g.world.city.kit, kit = K ? { ...K.stats(), ny: [...K.units.values()].reduce((n, u) => n + (u.list && u.lod >= 0 ? u.list.filter((o) => o.ny).length : 0), 0), q: g.settings.quality } : null;
                return { kit };
            }, { s, when });
            await page.screenshot({ path: path.join(dir, `fabric_${s.kind}_${n[s.kind]}_${when}.jpg`), quality: 82, timeout: 300000 });
            console.log(`[ny_fabric_shots] ${s.kind} ${n[s.kind]} (${s.district}) ${when}: kit ${r.kit ? `${r.kit.on ? 'on' : 'off'} (${r.kit.q}), ${r.kit.units} buildings, ${r.kit.tris} triangles, ${r.kit.ny} New York pieces drawn` : 'not found'}`);
        }
    }
    if (o.errors.length) { console.log(`[ny_fabric_shots] page errors: ${o.errors.slice(0, 3).join(' | ')}`); code = 1; }
} catch (e) { console.log(`[ny_fabric_shots] stopped: ${e && e.message}`); code = 1; }
await o.browser.close();
console.log(code ? '[ny_fabric_shots] FAILED' : '[ny_fabric_shots] done');
process.exit(code);
