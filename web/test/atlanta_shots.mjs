// Pictures of Atlanta (round 21) into web/test/shots/r21/atlanta/: the skyline by day, at dusk and at night, each
// landmark, street scenes, each county.
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=atlanta node web/test/atlanta_shots.mjs [--only name,name]
import path from 'node:path';
import { openCity, play, shotDir } from './lib/city.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only', '') ? arg('only', '').split(',') : null;
// name, the landmark's id (or [lat, lon]), how far the camera stands off, how high above the ground, the bearing it
// stands at (degrees from the landmark: 0 north, 90 east), the height it looks at, the hour
const SHOTS = [
    ['skyline_day', [33.7625, -84.3880], 2300, 150, 95, 90, 13],
    ['skyline_dusk', [33.7625, -84.3880], 2300, 150, 95, 90, 19.6],
    ['skyline_night', [33.7625, -84.3880], 2300, 150, 95, 90, 23],
    ['skyline_midtown', [33.7800, -84.3840], 1500, 90, 80, 90, 16],
    ['plaza', 'atl_plaza', 330, 60, 200, 170, 14], ['plaza_night', 'atl_plaza', 330, 60, 200, 170, 22.5],
    ['westin', 'atl_westin', 260, 50, 150, 120, 14], ['westin_night', 'atl_westin', 260, 50, 150, 120, 22.5],
    ['capitol', 'atl_capitol', 130, 16, 270, 30, 15], ['capitol_night', 'atl_capitol', 130, 16, 270, 30, 22.5],
    ['stadium', 'atl_stadium', 340, 150, 250, 30, 14], ['stadium_night', 'atl_stadium', 330, 110, 250, 30, 22.5],
    ['fountain', 'atl_fountain', 95, 30, 180, 4, 15], ['wheel', 'atl_wheel', 110, 12, 150, 32, 16], ['wheel_night', 'atl_wheel', 110, 12, 150, 32, 22.5],
    ['fox', 'atl_fox', 85, 10, 100, 16, 15], ['fox_night', 'atl_fox', 85, 10, 100, 16, 22.5],
    ['aquarium', 'atl_aquarium', 190, 50, 150, 14, 14], ['pcm', 'atl_pcm', 210, 45, 20, 30, 15], ['pcm_night', 'atl_pcm', 210, 45, 20, 30, 22.5],
    ['piedmont_lake', 'atl_lake', 240, 60, 200, 0, 15], ['beltline', [33.7690, -84.3646], 60, 5, 190, 2, 16],
    ['connector', 'atl_connector', 160, 40, 10, 6, 15], ['marta', 'atl_marta', 95, 26, 20, 10, 15], ['marta_night', 'atl_marta', 95, 26, 20, 10, 22.5],
    ['street_peachtree', [33.7600, -84.3876], 40, 3, 5, 12, 16], ['street_inman_park', [33.7575, -84.3545], 45, 4, 60, 3, 15], ['street_west_midtown', [33.7790, -84.4110], 50, 5, 120, 6, 17],
    ['cobb_marietta_square', 'atl_marietta_at', 90, 26, 160, 4, 15], ['cobb_ballpark', 'atl_ballpark_at', 260, 70, 150, 16, 15],
    ['cherokee_woodstock', 'atl_woodstock_at', 110, 26, 170, 3, 15], ['cherokee_lake_allatoona', 'atl_allatoona', 330, 70, 180, 0, 16],
    ['gwinnett_mall', 'atl_gwinnett_at', 200, 50, 170, 8, 15], ['gwinnett_suburbs', [33.8708, -84.3525], 300, 90, 200, 0, 15],
];
let o, code = 0;
try {
    o = await openCity('atlanta', { width: 1600, height: 900 });
    const page = o.page, dir = shotDir('atlanta');
    await play(page);
    // (pictures: the chosen quality and a long view, set by hand so that the automatic settings leave them on this slow software renderer)
    await page.evaluate(([q, dd]) => { const g = window.__NH, s = g.settings; s.quality = q; s.drawDistance = dd; s.manual = { ...(s.manual || {}), quality: true, drawDistance: true, resScale: true, shadows: true }; g.applySettings(); }, [arg('quality', 'high'), +arg('draw', 2600)]);
    await page.evaluate(() => { const g = window.__NH; g.settings.dayMinutes = 100000; if (g.world.weather) { g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); } if (g.ui && g.ui.hudHide) g.ui.hudHide(true); });
    const settle = async () => { for (let k = 0; k < 240; k++) { if (await page.evaluate(() => { const s = window.__NH.world.stream; return !s || s.idle; })) return; await page.waitForTimeout(500); } };
    for (const [name, at, off, up, bearing, lookY, hour] of SHOTS) {
        if (only && !only.some((s) => name.startsWith(s))) continue;
        const ok = await page.evaluate(([at2, off2, up2, bearing2, lookY2, hour2]) => {
            const g = window.__NH, w = g.world;
            let t;
            if (typeof at2 === 'string') { t = w.content.landmarks[at2]; if (!t) return `no landmark ${at2}`; }
            else { const A = w.plan.miami, K = A.data; t = { x: A.x0 + (at2[1] - K.lon0) * K.kx, z: A.z0 + (K.lat0 - at2[0]) * K.kz }; if (!(K.kx > 0)) return 'no region scale'; }
            const b = bearing2 * Math.PI / 180, cx = t.x + Math.sin(b) * off2, cz = t.z - Math.cos(b) * off2;
            const gy = w.groundAt(t.x, t.z), cy = Math.max(w.groundAt(cx, cz) + 2, gy + up2), ty = gy + lookY2, dh = Math.hypot(t.x - cx, t.z - cz);
            g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(t.x - cx, t.z - cz), pitch: Math.atan2(ty - cy, dh) };
            g.hour = hour2;
            return '';
        }, [at, off, up, bearing, lookY, hour]);
        if (ok) { console.log(`[atlanta_shots] ${name}: ${ok}`); code = 1; continue; }
        await page.waitForTimeout(3000); await settle(); await page.waitForTimeout(5000);
        await page.screenshot({ path: path.join(dir, `${name}.jpg`), type: 'jpeg', quality: 82 });
        console.log(`[atlanta_shots] ${name}`);
    }
    // the map screen, the character wheel, and each of the four where they stand
    if (!only || only.includes('map')) {
        await page.evaluate(() => { const g = window.__NH; g.debugCam = null; g.hour = 15; g.pause(true); });
        await page.waitForTimeout(4000);
        await page.screenshot({ path: path.join(dir, 'map_screen.jpg'), type: 'jpeg', quality: 85 });
        await page.evaluate(() => window.__NH.resume());
        console.log('[atlanta_shots] map_screen');
    }
    if (!only || only.includes('cast')) {
        await page.evaluate(() => { const g = window.__NH; g.debugCam = null; g.hour = 15; });
        await page.mouse.click(800, 450); await page.keyboard.down('KeyZ'); await page.waitForTimeout(2500);
        await page.screenshot({ path: path.join(dir, 'characters_wheel.jpg'), type: 'jpeg', quality: 85 });
        await page.keyboard.up('KeyZ'); await page.waitForTimeout(1500);
        const names = await page.evaluate(() => window.__NH.roster.chars.map((c) => c.name));
        console.log(`[atlanta_shots] characters_wheel: ${names.join(', ')}`);
        for (let i = 0; i < 4; i++) {
            const k = (i + 1) % 4;      // (the one being played last)
            const ok = await page.evaluate((k2) => { const g = window.__NH; g.debugCam = null; return g.roster.request(k2); }, k);
            await page.waitForTimeout(14000); await settle();
            const who = await page.evaluate(() => {
                const g = window.__NH, P = g.playerPos(), yaw = (g.mode === 'drive' && g.vehicle ? g.vehicle.yaw : g.player.yaw) || 0;
                const d = g.mode === 'drive' ? 7 : 3.1, a = yaw + 0.5;
                const cx = P.x + Math.sin(a) * d, cz = P.z + Math.cos(a) * d, cy = P.y + (g.mode === 'drive' ? 2.2 : 1.5);
                g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(P.x - cx, P.z - cz), pitch: Math.atan2(P.y + 1.0 - cy, d) };
                return { name: g.roster.cur && g.roster.cur.name, mode: g.mode, district: g.world.districtName(P.x, P.z) };
            });
            await page.waitForTimeout(3000);
            await page.screenshot({ path: path.join(dir, `character_${k + 1}.jpg`), type: 'jpeg', quality: 85 });
            console.log(`[atlanta_shots] character_${k + 1}: ${JSON.stringify(who)} (switch ${ok})`);
        }
    }
} catch (e) { console.log(`[atlanta_shots] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) console.log(`[atlanta_shots] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); await o.browser.close(); }
process.exit(code);
