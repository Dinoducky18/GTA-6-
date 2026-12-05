// Round 22 (graphics): a city at night (render/citynight.js).
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=newyork node web/test/r22night.mjs [--shots 1] [--quality high]
// Checks, in the city at High: the city's table gave glows and screens; at night the glows are drawn (one mesh) and,
// near a screen, the extra lights hold it and its colour changes with time; the share of lit windows differs between
// the evening and the small hours and between tall and low buildings; from day to night and with the screens in
// reach no shader program is compiled. With everything of this round's night switched off (the "before" state) the
// picture differs from the "after" one near a screen and towards a lit landmark. At Medium (run with --quality
// medium): nothing of it is on (no glows drawn, no screen in the lights' list). In Miami: nothing runs and the
// windows keep their old rule. --shots 1: before and after pictures into web/test/shots/r22/gfx/night_<city>_*.jpg.
// Exit code 1 on a failure.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CITY } from './lib/city.mjs';
import { openAt } from './lib/r22.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const SHOTS = !!arg('shots', ''), QUALITY = arg('quality', 'high'), out = path.join(here, 'shots', 'r22', 'gfx');
fs.mkdirSync(out, { recursive: true });
let fails = 0, o = null;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`[r22night] FAIL ${msg}`); } };
const log = (s) => console.log(`[r22night] ${s}`);
try {
    o = await openAt(CITY, { quality: QUALITY, width: 1600, height: 900, resScale: SHOTS ? 0.8 : 0.6, doy: arg('doy', '200') });
    const page = o.page;
    const settle = (ms) => page.waitForTimeout(ms);
    const info0 = await page.evaluate(() => {
        const g = window.__NH, cn = g.cityNight, w = g.world.weather;
        w.setting = 'clear'; w.set('clear', true); g.hour = 13;
        const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
        return { has: !!cn, n: cn ? cn.n : -1, e: cn ? cn.emitters.length : -1, level: cn && cn.level, q: g.settings.quality, programs: g.renderer.info.programs.length, table: !!(cn && cn.table) };
    });
    log(`${CITY} at ${info0.q}: ${info0.n} glows, ${info0.e} screen lights, ${info0.programs} shader programs`);
    check(info0.has, 'game.cityNight is missing');
    await settle(4000);
    const programsDay = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    // the views: beside the first screen (the street it lights), and towards the first glow from 900 m
    const views = await page.evaluate(() => {
        const g = window.__NH, w = g.world, cn = g.cityNight, P = g.playerPos(), V = {};
        const gy = (x, z) => w.groundAt(x, z);
        const e = cn && cn.emitters[0];
        if (e) { const nr = w.plan.nearestRoad(e.x, e.z, 120); let ax = 0, az = 1, rx = e.x, rz = e.z; if (nr) { const A = w.plan.nodes[nr.edge.a], B = w.plan.nodes[nr.edge.b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1; ax = (B.x - A.x) / l; az = (B.z - A.z) / l; rx = nr.x; rz = nr.z; } V.screen = { x: rx - ax * 34 + az * 2.5, y: gy(rx - ax * 34, rz - az * 34) + 1.9, z: rz - az * 34 - ax * 2.5, tx: rx + ax * 30, ty: gy(rx, rz) + 9, tz: rz + az * 30 }; }
        else V.screen = { x: P.x, y: gy(P.x, P.z) + 2.2, z: P.z, tx: P.x + 30, ty: gy(P.x, P.z) + 8, tz: P.z + 30 };
        if (cn && cn.n) { const a = cn.aPos.array; const gx = a[0], gyy = a[1], gz = a[2]; V.far = { x: gx - 520, y: Math.max(gy(gx - 520, gz + 640) + 60, 90), z: gz + 640, tx: gx, ty: gyy * 0.8, tz: gz }; }
        return V;
    });
    const aim = async (v, hour) => {
        await page.evaluate(([v, hour]) => { const g = window.__NH; g.hour = hour; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: Math.atan2(v.tx - v.x, v.tz - v.z), pitch: Math.atan2(v.ty - v.y, Math.hypot(v.tx - v.x, v.tz - v.z)) }; if (g.world.focus) g.world.focus(v.tx, v.tz); }, [v, hour]);
        await settle(SHOTS ? 14000 : 7000);
        await page.evaluate((hour) => { window.__NH.hour = hour; }, hour);
        await settle(1500);
    };
    const state = async () => { const st = await state1(); for (let i = 0; i < 10; i++) { await page.waitForTimeout(120); const c = await page.evaluate(() => window.__NH.renderer.info.render.calls); if (c < st.calls) st.calls = c; } return st; };
    const state1 = () => page.evaluate(() => {
        const g = window.__NH, cn = g.cityNight, xl = g.post && g.post.xl, P = g.renderer.info.programs.length;
        const U = xl && xl.n ? Array.from({ length: xl.n }, (_, i) => xl.src[i]) : [];
        // the colour the first screen in the list has now, as the shaders get it
        let col = null; const i = U.findIndex((s) => s >= 0);
        if (i >= 0) { const c = [0, 0, 0]; cn.colorOf(cn.emitters[U[i]], g.world.time, c, 0); col = c.map((v) => +v.toFixed(3)); }
        const litK = cn ? null : null;
        return { on: cn && cn.on, visible: cn && cn.mesh.visible, xl: xl ? xl.n : -1, screens: U.filter((s) => s >= 0).length, col, programs: P, night: +g.world.sky.dusk.toFixed(2), lit: +g.world.city.facadeMat.userData.uLit.value.toFixed(3), calls: g.renderer.info.render.calls };
    });
    const litK = () => page.evaluate(() => { const g = window.__NH, m = g.world.city.facadeMat, pr = g.renderer.properties.get(m), u = pr && pr.uniforms && pr.uniforms.uLitK; return u ? Array.from(u.value.toArray()).map((v) => +v.toFixed(3)) : null; });
    const grab = async (name) => { const f = path.join(out, `night_${CITY}_${name}.jpg`); const buf = await page.screenshot({ path: SHOTS ? f : undefined, type: 'jpeg', quality: 84 }); return buf; };
    // how different two pictures are: the mean absolute difference of their decoded pixels (0..255)
    const diff = async (a, b) => page.evaluate(async ([a, b]) => {
        const load = (b64) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = 'data:image/jpeg;base64,' + b64; });
        const A = await load(a), B = await load(b), c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(A, 0, 0, 320, 180); const da = x.getImageData(0, 0, 320, 180).data; x.drawImage(B, 0, 0, 320, 180); const db = x.getImageData(0, 0, 320, 180).data;
        let s = 0; for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
        return s / (da.length / 4) / 3;
    }, [a.toString('base64'), b.toString('base64')]);

    const expectOn = CITY !== 'miami' && (QUALITY === 'high' || QUALITY === 'ultra');
    if (CITY !== 'miami') check(info0.table && info0.n > 0 && info0.e > 0, `${CITY} has no night table, no glows or no screens (${JSON.stringify(info0)})`);
    check(!!info0.level === (QUALITY === 'high' || QUALITY === 'ultra'), `the city night should be ${QUALITY === 'high' || QUALITY === 'ultra' ? 'on' : 'off'} at ${QUALITY} (${JSON.stringify(info0)})`);

    // ---- the street by a screen: before (this round's night off) and after
    for (const [name, v] of Object.entries(views)) {
        await page.evaluate(() => { window.__NH.cityNight.disabled = true; });
        await aim(v, 22);
        const before = await grab(`${name}_before`), sb = await state();
        await page.evaluate(() => { window.__NH.cityNight.disabled = false; });
        await settle(SHOTS ? 6000 : 3500);
        const after = await grab(`${name}_after`), sa = await state();
        await settle(2500);
        const sa2 = await state();
        const d = await diff(before, after);
        log(`${name}: before ${JSON.stringify(sb)}; after ${JSON.stringify(sa)}; pictures differ by ${d.toFixed(2)}`);
        check(!sb.visible && sb.screens === 0, `${name}: with the city night off its glows or screens are still on (${JSON.stringify(sb)})`);
        if (expectOn) {
            check(sa.on && sa.visible, `${name}: the glows are not drawn at night (${JSON.stringify(sa)})`);
            check(d > 0.25, `${name}: the picture is the same with and without the city's night lights (difference ${d.toFixed(2)})`);
            if (name === 'screen') {
                check(sa.screens > 0, `screen: no screen among the extra lights beside one (${JSON.stringify(sa)})`);
                check(sa.col && sa2.col && sa.col.some((c, i) => Math.abs(c - sa2.col[i]) > 0.004), `screen: its light does not change with time (${JSON.stringify(sa.col)} then ${JSON.stringify(sa2.col)})`);
            }
            // (the fewest draw calls of several frames each way: the reflection probe and the shadow cascades are drawn on some frames only,
            // and the traffic in view changes between the two pictures; the glows themselves are one call)
            check(sa.calls <= sb.calls + 12, `${name}: ${sa.calls - sb.calls} more draw calls with the city night on`);
        } else {
            check(!sa.on && !sa.visible && sa.screens === 0, `${name}: the city night is on where it should not be (${JSON.stringify(sa)})`);
        }
        check(sa.programs === programsDay && sb.programs === programsDay, `${name}: shader programs went from ${programsDay} to ${sa.programs} at night`);
    }
    // ---- the windows by the hour
    const k22 = await litK(), s22 = await state();
    await page.evaluate(() => { const g = window.__NH; g.hour = 3.5; g.cityNight.lit.v = -1; });
    await settle(2500);
    const k3 = await litK(), s3 = await state();
    log(`windows: at 22:00 share ${s22.lit} x [low, tall, nightlife] ${JSON.stringify(k22)}; at 03:30 share ${s3.lit} x ${JSON.stringify(k3)}`);
    if (CITY === 'miami') check(k22 && k22[0] === 0.55 && k22[1] === 1.25 && k22[2] === 0 && k3[0] === 0.55, `miami: the windows' rule changed (${JSON.stringify(k22)}, ${JSON.stringify(k3)})`);
    else check(k22 && k3 && s3.lit < s22.lit && k22[1] > k22[0] && (k3[0] !== k22[0] || k3[1] !== k22[1]) && k22[2] > 0, `${CITY}: the lit windows do not follow the hour and the height (${s22.lit} ${JSON.stringify(k22)}; ${s3.lit} ${JSON.stringify(k3)})`);
    if (SHOTS && views.far) { await aim(views.far, 19.2); await grab('far_dusk'); await aim(views.far, 3.5); await grab('far_smallhours'); }
} catch (e) { fails++; log(String(e.stack || e.message).split('\n').slice(0, 4).join(' ')); }
if (o) { if (o.errors.length) { fails++; log(`page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); } await o.browser.close(); }
console.log(fails ? `[r22night] FAILED (${fails})` : '[r22night] passed');
process.exit(fails ? 1 : 0);
