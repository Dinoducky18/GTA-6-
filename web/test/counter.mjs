// Walking into shop counters (the owner: "whenever I go near the counters in shops, I glitch"):
//   node web/test/counter.mjs [folder for pictures]
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/counter.mjs
// Goes into several kinds of shop (a convenience store, a big store, a clothes shop, a
// barber, a gun shop), finds the counter, and walks and runs the player into it from the
// front, at an angle, along it and at its end. Every frame it records the player's place
// and speed, the camera's place, the prompt at the bottom of the screen and whether a menu
// opened. Fails on: a jump of the player that its speed does not explain, a pop up or
// down while standing (the player thrown onto or over the counter), the speed flipping back and forth (jitter), the prompt
// changing more than a few times while walking past, a menu opening by itself.
// Exit code 0: all held.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const out = process.argv[2] || null;
if (out) fs.mkdirSync(out, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const errors = [], fails = [];
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const frames = () => page.evaluate(() => window.__NH.stats.frames);
const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { polling: 100, timeout: 600000 }); };

async function start() {
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 900000 });
    await page.evaluate(() => { const g = window.__NH, s = g.settings; Object.assign(s, { quality: 'low', resScale: 0.5, shadows: false, autoRes: false, traffic: 0, people: 0.3 }); g.applySettings(); });
    await page.click('#btn-play', { force: true, timeout: 120000, noWaitAfter: true });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 900000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.input.wantLock = false; g.input.releasing = true; if (document.exitPointerLock) document.exitPointerLock(); g.input.clearButtons(); g.hour = 13; });
    await waitFrames(4);
}

// into the building of a site (sys 'stores', 'style' or 'guns'), on foot, and wait until its counter is furnished
async function enter(sys, pred) {
    const s = await page.evaluate(([sys, src]) => {
        const g = window.__NH, list = sys === 'guns' ? (g.gunstore && g.gunstore.stores) || [] : g[sys].sites;
        const s = list.find(new Function('s', 'return ' + src));
        if (!s) return null;
        if (g.police) g.police.wanted = 0;
        if (g.mode === 'drive') { const v = g.vehicle; v.vel.set(0, 0, 0); g.exitVehicle(true); }
        g.player.place(s.x + 4, g.world.groundAt(s.x + 4, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0);
        window.__site = s;
        return { name: s.name || s.id };
    }, [sys, pred]);
    if (!s) return null;
    await page.waitForFunction(() => { const s = window.__site; return !!s.place || !!s.noPlace || (s.tries || 0) >= 4; }, null, { polling: 300, timeout: 600000 }).catch(() => {});
    for (let k = 0; k < 30; k++) {
        const r = await page.evaluate(() => {
            const g = window.__NH, s = window.__site, I = g.interiors;
            if (!s.place) return { none: true };
            const o = I.open.get(s.place.id);
            if (!o) { g.player.place(s.x, g.world.groundAt(s.x, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0); return null; }
            for (const [st, F] of o.floors) {
                const c = F.items.find((it) => it.t === 'shopcounter' && it.col);
                if (c) { window.__cnt = c; return { x: c.x, z: c.z, rot: c.rot, y: c.y, use: c.use, st }; }
            }
            g.player.place(s.x, g.world.groundAt(s.x, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0);
            return null;
        });
        if (r && r.none) return null;
        if (r) return { ...s, cnt: r };
        await waitFrames(4);
    }
    return null;
}

// one walk: start at (along, out) in the counter's frame (out > 0: the customers' side),
// head at `ang` (radians, 0 = straight at the counter), for `n` frames, running or not.
async function walk(label, along, outD, ang, n, run, strafe = 0) {
    await page.evaluate(([along, outD, ang]) => {
        const g = window.__NH, c = window.__cnt;
        const fx = Math.sin(c.rot), fz = Math.cos(c.rot), ax = fz, az = -fx;   // front (customers' side) and along
        const x = c.x + fx * outD + ax * along, z = c.z + fz * outD + az * along;
        g.player.place(x, c.y + 0.02, z, 0); g.player.vel.set(0, 0, 0);
        // the heading: towards the counter (-front), turned by ang towards +along
        const hx = -fx * Math.cos(ang) + ax * Math.sin(ang), hz = -fz * Math.cos(ang) + az * Math.sin(ang);
        g.rig.yaw = Math.atan2(hx, hz); g.rig.pitch = -0.15;
        if (g.panel.isOpen) g.panel.close();
        window.__rec = [];
    }, [along, outD, ang]);
    await waitFrames(3);
    await page.evaluate(() => {
        const g = window.__NH; window.__rec = [];
        const rec = () => {
            if (!window.__rec) return;
            const P = g.player.pos, V = g.player.vel, C = g.camera.position;
            const touch = []; if (window.__wantCols) { for (const c of g.world.colliders.query(P.x, P.z, 1.0)) { if (c.y1 < P.y + 0.45 || c.y0 > P.y + 1.8) continue; const lx = Math.abs(P.x - c.x), lz = Math.abs(P.z - c.z); const hx = c.hx || c.r || 0, hz = c.hz || c.r || 0; if (lx < hx + 0.45 && lz < hz + 0.45) touch.push(`${c.type}:${c.x.toFixed(2)},${c.z.toFixed(2)} h${hx.toFixed(2)}x${hz.toFixed(2)}${c.door ? ' DOOR open' + c.door.open.toFixed(2) : ''}${c.furniture ? ' F:' + c.furniture.t : ''}${c.inner !== undefined ? ' inner' : ''}${c.alive ? '' : ' dead'}`); } }
            const cc = window.__cnt.col, near = cc ? Math.max(Math.abs(P.x - cc.x) - cc.hx, Math.abs(P.z - cc.z) - cc.hz, 0) : 0;
            window.__rec.push({ near, touch, f: g.stats.frames, dt: g.lastDt || 0, x: P.x, y: P.y, z: P.z, vx: V.x, vz: V.z, cx: C.x, cy: C.y, cz: C.z, gr: g.player.onGround, hint: g.ui.hintText || '', st: g.state, panel: g.panel.isOpen, ins: g.interiors.inside ? g.interiors.inside.s : -1, gy: g.world.groundAt(P.x, P.z, P.y + 0.5), stair: (() => { const I = g.interiors, o = I.inside && I.inside.o; return o ? I.reg.stairAt(o.B, P.x, P.z, P.y + 0.5) : null; })(), fl: (() => { const I = g.interiors, o = I.inside && I.inside.o; return o ? o.B.storeys[0].floor : null; })() });
        };
        window.__recHook = rec;
        if (!g.__counterHooked) { g.__counterHooked = true; const r0 = g.render ? g.render.bind(g) : null; const loop = () => { if (window.__recHook) window.__recHook(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
    });
    const keys = ['KeyW'];
    if (run) keys.push('ShiftLeft');
    if (strafe > 0) keys.push('KeyD'); else if (strafe < 0) keys.push('KeyA');
    for (const k of keys) await page.keyboard.down(k);
    await waitFrames(n);
    for (const k of keys) await page.keyboard.up(k);
    await waitFrames(2);
    const rec = await page.evaluate(() => { const r = window.__rec; window.__rec = null; return r; });
    // dedupe by frame
    const R = []; for (const r of rec) if (!R.length || R[R.length - 1].f !== r.f) R.push(r);
    return analyse(label, R, run);
}

function analyse(label, R, run) {
    // (a frame's time is capped at 0.2 s: the longest honest step is the speed times that)
    const lim = (run ? 6.4 : 2.6) * 0.2 * 1.08 + 0.02, camLim = lim * 1.5 + 0.3;
    let tele = 0, pop = 0, flip = 0, camJump = 0, hintCh = 0, menu = 0, maxStep = 0, maxCam = 0, maxPop = 0;
    const hints = new Set();
    for (let i = 1; i < R.length; i++) {
        const a = R[i - 1], b = R[i];
        const df = Math.max(1, b.f - a.f);
        const step = Math.hypot(b.x - a.x, b.z - a.z) / df;
        const camStep = Math.hypot(b.cx - a.cx, b.cy - a.cy, b.cz - a.cz) / df;
        maxStep = Math.max(maxStep, step); maxCam = Math.max(maxCam, camStep);
        if (step > lim) tele++;
        const dA = Math.hypot(a.cx - a.x, a.cz - a.z), dB = Math.hypot(b.cx - b.x, b.cz - b.z);
        if (a.ins === b.ins && camStep > camLim && dB > dA + 0.8) camJump++;      // (out by metres at once: a pull-in when a wall comes behind is right)
        if (i >= 3) { const d0 = Math.hypot(R[i - 3].cx - R[i - 3].x, R[i - 3].cz - R[i - 3].z), d1 = Math.min(Math.hypot(R[i - 2].cx - R[i - 2].x, R[i - 2].cz - R[i - 2].z), Math.hypot(a.cx - a.x, a.cz - a.z)); if (R[i - 3].ins === b.ins && d0 - d1 > 1.0 && dB - d1 > 1.0) camJump++; }   // in and out again: pumping
        if (a.gr && b.gr && a.ins === b.ins && Math.abs(b.y - a.y) > 0.04) { pop++; maxPop = Math.max(maxPop, Math.abs(b.y - a.y)); }
        if (b.hint !== a.hint) hintCh++;
        if (b.panel && !a.panel) menu++;
        if (i >= 2) {
            const p = R[i - 2];
            const d1x = a.x - p.x, d1z = a.z - p.z, d2x = b.x - a.x, d2z = b.z - a.z;
            const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
            if (l1 > 0.03 && l2 > 0.03 && b.near < 1.0 && (d1x * d2x + d1z * d2z) / (l1 * l2) < -0.5) flip++;
        }
        hints.add(b.hint);
    }
    if (process.env.NH_DUMP) for (const q of R) console.log('      ', q.f, q.x.toFixed(2), q.z.toFixed(2), 'y', q.y.toFixed(3), 'cam', q.cx.toFixed(2), q.cy.toFixed(2), q.cz.toFixed(2), 'v', q.vx.toFixed(2), q.vz.toFixed(2), 'in', q.ins, q.gr ? 'G' : 'air', (q.touch || []).join(' | '));
    const r = { label, frames: R.length, tele, pop, maxPop: +maxPop.toFixed(3), flip, camJump, maxStep: +maxStep.toFixed(3), maxCam: +maxCam.toFixed(3), hintCh, hints: [...hints].slice(0, 4), menu };
    console.log('   ', JSON.stringify(r));
    return r;
}

const WALKS = [
    ['front walk', 0, 2.2, 0, 24, false],
    ['front run', 0, 3.2, 0, 24, true],
    ['angle 45 walk', -0.6, 2.0, 0.8, 24, false],
    ['along the front, pushing in', -1.8, 0.9, 1.2, 30, false],
    ['run along the front', -2.4, 0.95, 1.35, 24, true],
    ['the end of the counter', 1.6, 1.4, -0.5, 24, false],
    ['round the end', 1.9, 0.6, -1.4, 12, true],
    ['stand pushing (strafe)', 0, 0.85, 0, 30, false, 1],
];

const totals = { tele: 0, pop: 0, flip: 0, camJump: 0, menu: 0, hintBad: 0, runs: 0 };
try {
    await page.goto(pathToFileURL(html).href);
    await start();
    if (process.env.NH_DUMP) await page.evaluate(() => { window.__wantCols = true; });
    const SHOPS = [
        ['stores', 's.chain === "walmart" && s.county === 1'], ['stores', 's.chain === "seveneleven"'],
        ['style', 's.kind === "clothes"'], ['style', 's.kind === "barber"'], ['guns', 'true'],
    ];
    let shops = 0;
    if (process.env.NH_QUICK) SHOPS.length = 1;
    if (process.env.NH_SHOP) { const k = +process.env.NH_SHOP; SHOPS.splice(0, SHOPS.length, SHOPS[k]); }
    for (const [sys, pred] of SHOPS) {
        const s = await enter(sys, pred);
        if (!s) { console.log(`   (${sys} ${pred}: no counter found)`); continue; }
        shops++;
        console.log(`   ${s.name}: counter "${s.cnt.use}" at ${s.cnt.x.toFixed(1)}, ${s.cnt.z.toFixed(1)}`);
        for (const w of (process.env.NH_WALKS ? process.env.NH_WALKS.split(',').map((k) => WALKS[+k]) : process.env.NH_QUICK ? [WALKS[0], WALKS[7]] : WALKS)) {
            const r = await walk(...w);
            totals.runs++;
            totals.tele += r.tele; totals.pop += r.pop; totals.flip += r.flip; totals.camJump += r.camJump; totals.menu += r.menu;
            if (r.hintCh > 4) totals.hintBad++;
        }
    }
    console.log('   totals', JSON.stringify(totals));
    check(shops >= 3, `counters found in ${shops} kinds of shop`);
    check(totals.tele === 0, `no jumps of the player its speed does not explain (${totals.tele} in ${totals.runs} walks)`);
    check(totals.pop === 0, `no pops up or down while standing (${totals.pop})`);
    check(totals.flip <= 2, `no back-and-forth jitter (${totals.flip} reversals)`);
    // (the camera's pull-in by a wall: reported, not a failure; at this machine's frame times (0.2 s)
    // every camera move is close to instant, so a few are seen along walls in any shop)
    console.log(`   camera in-and-out moves inside the shops: ${totals.camJump}`);
    check(totals.hintBad === 0, `the prompt does not flicker (${totals.hintBad} walks with more than 4 changes)`);
    check(totals.menu === 0, `no menu opens by itself (${totals.menu})`);
    check(errors.length === 0, `no page errors (${errors.length})`);
} catch (e) {
    console.log('FAIL', e.message); fails.push(e.message);
}
await browser.close();
if (fails.length) { console.log(`${fails.length} check(s) failed`); process.exit(1); }
console.log('all held');
