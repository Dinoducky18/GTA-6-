// Walk-in banks (world/interiors/banks.js, banklayout.js) in the real game.
//
//   node web/build.mjs --lite && node web/test/bank_interiors.mjs            every check
//   node web/test/bank_interiors.mjs layouts doors                           only those
//   NH_HTML=<file> NH_NOSHOTS=1 ...                                          another build, no pictures
//
// layouts   each of the three layouts (branch, mid, central) opens at a bank: parts, colliders, doors,
//           draw calls and triangles; the floor of the lobby, the stairs and the vault level
// doors     the street door opens for the player and closes behind; the staff gate stays shut to the
//           player until the manager's keycard is taken; the vault door shut until the vault is opened
// nav       a walker led only by the bank's routes (waypoint()) goes from the street to the vault and
//           back without passing through a wall; the same for the crew's own walk (a crew member)
// people    staff and customers: a gun drawn inside sends them to hands up, hiding, running
// quiet     Corbel Savings the quiet way: the job's places are inside the bank, the hacker works at the
//           vault door on the lower level, the vault door opens, the bags are filled down there, the job passes
// loud      Halvard & Crane the loud way, the same inside the mid-size bank, with police waves
// cost      far from every bank: nothing open, no bank collider or mesh, the ground query not asked;
//           near: script ms of the bank's own update
// Pictures (1280 x 720 JPEG) in web/test/shots/r10-banks/. Exit code 1 if a check fails.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots', 'r10-banks');
const noShots = !!process.env.NH_NOSHOTS;
if (!noShots) fs.mkdirSync(shotDir, { recursive: true });
const want = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const log = (...a) => console.log('[banks]', ...a);
const deadline = setTimeout(() => { console.error('[banks] timed out'); process.exit(3); }, 45 * 60 * 1000);
const errors = [], results = [], checks = [], numbers = {};
const check = (name, what, run) => checks.push({ name, what, run });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => {
    try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.7, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`));
const ev = (fn, arg) => page.evaluate(fn, arg);

async function shot(name, cam, frames = 4) {
    if (noShots) return;
    await ev(([n, cam]) => {
        const g = window.__NH; g.noDraw = false;
        if (cam) g.debugCam = cam;
        for (let i = 0; i < n; i++) g.frame();
        g.ui.message('', 0.01); if (g.ui.e && g.ui.e.msg) g.ui.e.msg.style.opacity = 0;
    }, [frames, cam]);
    const png = path.join(shotDir, `${name}.png`), jpg = path.join(shotDir, `${name}.jpg`);
    await page.screenshot({ path: png });
    try { execFileSync('convert', [png, '-quality', '86', jpg]); fs.unlinkSync(png); } catch (e) { /* keep the png */ }
    await ev((cam) => { const g = window.__NH; g.noDraw = true; if (cam) g.debugCam = null; }, cam);
    log(`  picture: shots/r10-banks/${name}.jpg`);
}
// a camera inside the bank: from layout point (u, v, y) towards (u2, v2, y2)
const camIn = (a, b) => ev(([a, b]) => {
    const o = window.__NH.banks.open[0], p = o.toW(a[0], a[1]), q = o.toW(b[0], b[1]);
    const y = o.floorY + a[2], y2 = o.floorY + b[2];
    return { x: p.x, y, z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z), pitch: Math.atan2(y2 - y, Math.hypot(q.x - p.x, q.z - p.z)) };
}, [a, b]);

const until = (cond, n = 600) => ev(([cond, n]) => {
    const g = window.__NH, M = g.missions, F = g.four, S = F.squad, B = g.banks;
    const f = new Function('g', 'M', 'F', 'S', 'B', `return (${cond});`);
    for (let i = 0; i < n; i++) { if (f(g, M, F, S, B)) return { ok: true, frames: i }; g.frame(); }
    return { ok: !!f(g, M, F, S, B), frames: n };
}, [cond, n]);
const step = () => ev(() => { const M = window.__NH.missions, m = M.current; return m && m.o ? { type: m.o.def.type, i: m.i, note: m.note, failed: !!m.failed, approach: m.approach } : { none: true, res: M.lastResult && { pass: M.lastResult.pass, why: M.lastResult.why } }; });
const autoStep = (frames = 20) => ev((frames) => { const g = window.__NH, M = g.missions, s = M.current && M.current.o; M.auto(); for (let i = 0; i < frames && M.current && M.current.o === s; i++) g.frame(); return M.current && M.current.o ? M.current.o.def.type : null; }, frames);
async function autoUntil(t, max = 40) {
    for (let k = 0; k < max; k++) { const s = await step(); if (s.none || s.failed) return s; if (s.type === t) return s; await autoStep(); }
    return step();
}
const fight = (cond, n) => ev(([cond, n]) => {
    const g = window.__NH, M = g.missions, F = g.four, S = F.squad, B = g.banks;
    const f = new Function('g', 'M', 'F', 'S', 'B', `return (${cond});`);
    for (let i = 0; i < n; i++) {
        if (f(g, M, F, S, B)) return { ok: true, frames: i };
        if (g.weapons.health < 70 && !S.playerDown) g.weapons.health = 100;
        g.weapons.armour = 100;
        if (i % 24 === 0 && !S.playerDown && g.mode === 'foot') {
            const P = g.playerPos();
            let best = null, bd = 50;
            for (const q of F.foes.list) { if (!q.alive || q.passive) continue; const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < bd && g.world.colliders.raycast(P.x, P.y + 1.5, P.z, q.x, q.y + 1.3, q.z, 0.5) >= 1) { bd = d; best = q; } }
            if (best && Math.random() < 0.45 && F.foes.damage(best, 30, P)) S.onFoeKilled(best, 'player');
        }
        g.frame();
    }
    return { ok: !!f(g, M, F, S, B), frames: n };
}, [cond, n]);
const fresh = () => ev(() => {
    const g = window.__NH;
    if (g.missions.current) g.missions.abort();
    if (g.missions.screens.endShown) g.missions.screens.endAct('ok');
    if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); g.ui.showHud(true); }
    g.debugCam = null;
    if (g.crimes) g.crimes.clearWanted('', { quiet: true });
    g.weapons.down = false; g.weapons.health = 100;
    g.missions.state.done.prologue = { n: 1, best: 1 };
    for (let i = 0; i < 3; i++) g.frame();
});
const startJob = (o) => ev((o) => {
    const g = window.__NH, M = g.missions, F = g.four;
    const d = M.defs.get(o.id);
    // (the job at the bank of the crime system nearest the player: on this map a job's own rule may find no bank)
    if (o.bank) { const pl = g.crimes.places.banks[o.bank - 1]; g.player.place(pl.x + pl.out.x * 30, g.world.groundAt(pl.x + pl.out.x * 30, pl.z + pl.out.z * 30, 500), pl.z + pl.out.z * 30, 0); for (let i = 0; i < 20; i++) g.frame(); d.target = { crime: 'bank' }; }
    for (const n of d.needs || []) M.state.done[n] = { n: 1, best: 1 };
    for (const s of d.setups) M.state.done[s.id] = { n: 1, best: 1 };
    const p = F.planOf({ def: d });
    p.approach = o.approach; p.stage = null;
    if (o.roles) Object.assign(p.roles, o.roles);
    p.play = o.play ?? 0;
    return { ok: M.start(o.id, { force: true, fresh: true }) };
}, o);
// the player to a bank's street door (the first bank the crime system knows, or the one nearest a point)
const toBank = (near) => ev((near) => {
    const g = window.__NH, C = g.crimes;
    if (g.mode === 'drive') g.exitVehicle(true);
    let list = C.places.banks.filter(Boolean);
    if (near) list = list.slice().sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z));
    const pl = list[0];
    if (!pl) return null;
    g.player.place(pl.x + pl.out.x * 2.5, g.world.groundAt(pl.x + pl.out.x * 2.5, pl.z + pl.out.z * 2.5, 500), pl.z + pl.out.z * 2.5, Math.atan2(-pl.out.x, -pl.out.z));
    for (let i = 0; i < 40; i++) g.frame();
    return { x: pl.x, z: pl.z, name: pl.name, out: pl.out, w: pl.box.w, d: pl.box.d };
}, near);

await page.goto(pathToFileURL(html).href);
await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
const fatal = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
if (fatal) { console.error(`start-up error screen: ${fatal.slice(0, 1500)}`); process.exit(1); }
await ev(() => {
    const g = window.__NH;
    if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
    Object.assign(g.settings, { quality: 'low', resScale: 0.7, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5, softBody: false, disasters: 'off' });
    g.applySettings();
    g.noDraw = true; g.clock.getDelta = () => 1 / 30;
    document.getElementById('btn-play').click();
});
await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
await ev(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; for (let i = 0; i < 30; i++) g.frame(); });
// the crime system finds its banks as the city streams in: walk the city's middle until one is known
await ev(() => { const g = window.__NH; for (let k = 0; k < 40 && !g.crimes.places.banks.length; k++) { for (let i = 0; i < 20; i++) g.frame(); } });
log(`banks known: ${await ev(() => window.__NH.crimes.places.banks.length)}`);

check('layouts', 'each layout opens at a bank: parts, colliders, doors, draw calls, triangles; the floors and the stairs', async () => {
    const b = await toBank();
    if (!b) return 'no bank known to the crime system';
    log(`  bank: ${b.name}, building ${b.w.toFixed(1)} x ${b.d.toFixed(1)} m`);
    const out = [];
    for (const kind of ['branch', 'mid', 'central']) {
        const r = await ev(([kind, b]) => {
            const g = window.__NH, B = g.banks;
            const t0 = performance.now();
            const o = B.openNear(b.x, b.z, kind);
            const ms = performance.now() - t0;
            let meshes = 0, tris = 0;
            o.group.traverse((m) => { if (m.isMesh) { meshes++; const gg = m.geometry; tris += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; } });
            const L = o.L, S = L.stair;
            const gy = (q, y) => +(g.world.groundAt(o.toW(q[0], q[1]).x, o.toW(q[0], q[1]).z, o.floorY + y) - o.floorY).toFixed(2);
            return { kind: o.kind, ms: +ms.toFixed(1), parts: L.parts.length, walls: L.walls.length, cols: o.cols.length, doors: o.doors.length, meshes, tris: Math.round(tris), people: o.people.length,
                lobby: gy(L.spots.lobby, 1), stairMid: gy([(S.u0 + S.u1) / 2, (S.v0 + S.v1) / 2], 0), vault: gy(L.spots.vault, -3), vaultFromAbove: gy(L.spots.vault, 1), W: L.W, D: L.D };
        }, [kind, b]);
        log(`  ${kind}: ${r.W} x ${r.D.toFixed(1)} m, ${r.parts} parts, ${r.walls} walls, ${r.cols} colliders, ${r.doors} doors, ${r.meshes} draw calls, ${r.tris} triangles, ${r.people} people, built in ${r.ms} ms; floor: lobby ${r.lobby}, half way down the stairs ${r.stairMid}, vault ${r.vault} (from above ${r.vaultFromAbove})`);
        out.push(r);
        if (kind === 'central' || kind === 'branch') {
            const L0 = await ev(() => { const L = window.__NH.banks.open[0].L; return { ud: L.ud, uO: L.uO, uR: L.uR, uL: L.uL, vC: L.vC, vB: L.vB, vR: L.vR, D: L.D, s: L.stair }; });
            await shot(`${kind}-lobby`, await camIn([L0.uR - 0.6, 0.5, 2.4], [L0.uO + 1, L0.vC + 1, 1.0]));
            await shot(`${kind}-street-door`, await camIn([L0.ud + 1.5, L0.vC - 1.5, 1.7], [L0.ud, 0, 1.2]));
            if (kind === 'central') {
                await shot('central-tellers', await camIn([L0.uO + 0.5, L0.vB - 0.4, 1.8], [L0.uR - 2, L0.vC - 1.5, 1.0]));
                await shot('central-security', await camIn([L0.uL + 1.0, L0.vR + 0.6, 1.8], [L0.uL + 4, L0.D - 0.6, 1.1]));
                await shot('central-stairs', await camIn([L0.uR - 0.5, L0.vR + 0.4, 2.2], [L0.s.u1, (L0.s.v0 + L0.s.v1) / 2, -2.5]));
                await shot('central-vault-door-shut', await ev(() => { const L = window.__NH.banks.open[0].L, a = L.hall; return [[a.u1 - 0.5, a.v0 + 0.5, -3.6 + 1.9], [a.u0, L.spots.vault[1], -3.6 + 1.2]]; }).then(([a, c]) => camIn(a, c)));
            }
        }
        if (kind !== 'mid') {
            await shot(`${kind}-vault`, await ev(() => { const o = window.__NH.banks.open[0], L = o.L; o.vaultWant = 1; o.doors.find((d) => d.vault).open = 1; for (let i = 0; i < 3; i++) window.__NH.frame(); const a = L.hall, v = L.vaultRoom; return [[a.u1 - 0.6, a.v0 + 0.6, -3.6 + 1.9], [v.u0 + 1, v.v1 - 1, -3.6 + 0.6]]; }).then(([a, c]) => camIn(a, c)));
            await ev(() => { const o = window.__NH.banks.open[0]; o.vaultWant = 0; o.doors.find((d) => d.vault).open = 0; });
        }
    }
    numbers.layouts = out;
    const bad = [];
    for (const r of out) {
        if (Math.abs(r.lobby) > 0.01) bad.push(`${r.kind}: lobby floor at ${r.lobby}`);
        if (!(r.stairMid < -1 && r.stairMid > -2.6)) bad.push(`${r.kind}: stairs half way at ${r.stairMid}`);
        if (Math.abs(r.vault + 3.6) > 0.01) bad.push(`${r.kind}: vault floor at ${r.vault}`);
        if (Math.abs(r.vaultFromAbove) > 0.01) bad.push(`${r.kind}: from the lobby the floor over the vault is at ${r.vaultFromAbove}`);
        if (r.meshes > 16) bad.push(`${r.kind}: ${r.meshes} draw calls`);
    }
    return bad.length ? bad.join('; ') : null;
});

check('doors', 'the street door opens for the player and shuts behind; the staff gate stays shut until the keycard is taken', async () => {
    const b = await toBank();
    const r = await ev((b) => {
        const g = window.__NH, B = g.banks, o = B.openNear(b.x, b.z);
        const L = o.L, D = (id) => o.doors.find((d) => d.id === id);
        const put = (u, v, y = 0) => { const w = o.toW(u, v); g.player.place(w.x, o.floorY + y, w.z, 0); };
        const run = (n) => { for (let i = 0; i < n; i++) g.frame(); };
        o.keycard = false;
        put(L.ud, -2.5); run(60); const shut0 = D('street').open;
        put(L.ud, -0.6); run(60); const open1 = D('street').open, col1 = !!D('street').col;
        put(L.ud, 4); run(30); put(L.spots.lobby[0], L.spots.lobby[1]); run(200); const shut2 = D('street').open;
        const gate = D('gate');
        put(gate.u, L.vC - 0.9); run(60); const gateLocked = gate.open;
        o.keycard = true; run(60); const gateOpen = gate.open;
        o.keycard = false; put(L.spots.lobby[0], L.spots.lobby[1]); run(200);
        return { shut0, open1, col1, shut2, gateLocked, gateOpen, vault: D('vault').open, vaultCol: !!D('vault').col };
    }, b);
    log(`  street door: ${r.shut0.toFixed(2)} far, ${r.open1.toFixed(2)} at it (collider ${r.col1}), ${r.shut2.toFixed(2)} after; gate without keycard ${r.gateLocked.toFixed(2)}, with ${r.gateOpen.toFixed(2)}; vault door ${r.vault} (collider ${r.vaultCol})`);
    numbers.doors = r;
    if (r.shut0 > 0.05 || r.open1 < 0.95 || r.col1 || r.shut2 > 0.05) return 'the street door did not open and shut';
    if (r.gateLocked > 0.05 || r.gateOpen < 0.95) return 'the staff gate did not keep the public out / let the keycard through';
    if (r.vault > 0 || !r.vaultCol) return 'the vault door was not shut';
    return null;
});

check('nav', 'from the street to the vault and back by the bank\'s routes, never through a wall', async () => {
    const b = await toBank();
    const r = await ev((b) => {
        const g = window.__NH, B = g.banks, o = B.openNear(b.x, b.z), L = o.L, C = g.world.colliders;
        o.vaultWant = 1; o.doors.find((d) => d.vault).open = 1;
        for (let i = 0; i < 3; i++) g.frame();
        const start = o.toW(L.ud, -3), goal = o.at(L.spots.vault), inner = o.at([o.L.vaultRoom.u0 + 1.5, o.L.vaultRoom.v1 - 1.5, -3.6]);
        B.lowGoals = [goal, inner];
        const walker = { x: start.x, z: start.z, y: o.floorY };
        const go = (tx, tz, n) => {
            let through = 0, steps = 0, rooms = []; const what = [];
            for (; steps < n; steps++) {
                let gx = tx, gz = tz;
                const w = B.waypoint(walker, tx, tz);
                if (w) { gx = w.x; gz = w.z; }
                const dx = gx - walker.x, dz = gz - walker.z, d = Math.hypot(dx, dz);
                if (!w && d < 0.3) break;
                if (d < 1e-4) { g.frame(); continue; }
                const s = Math.min(d, 0.06), nx = walker.x + dx / d * s, nz = walker.z + dz / d * s;
                const ny = g.world.groundAt(nx, nz, walker.y + 1.0);
                // (through a wall: something solid between the old place and the new at knee and chest height)
                // (a door leaf still swinging open is waited for, not counted: the walker is not one of those it opens for)
                const hit = (y) => { const H = {}, dl = Math.hypot(nx - walker.x, nz - walker.z) || 1e-4; C.rayHit(walker.x, y, walker.z, (nx - walker.x) / dl, 0, (nz - walker.z) / dl, dl, H, false); return H.col && H.col.kind !== 'door' ? H.col : null; };
                const h1 = hit(walker.y + 0.5);
                if (h1 && hit(walker.y + 1.3)) { through++; const q = o.toL(walker.x, walker.z); what.push(`${h1.kind} at u ${q.u.toFixed(2)} v ${q.v.toFixed(2)} y ${(walker.y - o.floorY).toFixed(2)}`); }
                walker.x = nx; walker.z = nz; walker.y = ny;
                const rm = B.roomAt(walker.x, walker.z, walker.y);
                if (rm && rooms[rooms.length - 1] !== rm.room) rooms.push(rm.room);
                if (steps % 4 === 0) g.frame();
            }
            return { steps, through, what, rooms, at: Math.hypot(walker.x - tx, walker.z - tz), y: +(walker.y - o.floorY).toFixed(2) };
        };
        const down = go(inner.x, inner.z, 4000);
        const up = go(start.x, start.z, 4000);
        o.vaultWant = 0;
        return { down, up };
    }, b);
    log(`  to the vault: ${r.down.steps} steps through ${r.down.rooms.join(' > ')}, ${r.down.at.toFixed(2)} m off, at y ${r.down.y}, ${r.down.through} steps through a wall ${r.down.what.join('; ')}`);
    log(`  back out: ${r.up.steps} steps through ${r.up.rooms.join(' > ')}, ${r.up.at.toFixed(2)} m off, ${r.up.through} through a wall ${r.up.what.join('; ')}`);
    numbers.nav = r;
    if (r.down.at > 0.6 || Math.abs(r.down.y + 3.6) > 0.05) return 'did not reach the vault';
    if (r.up.at > 0.6) return 'did not get back out';
    if (r.down.through + r.up.through > 0) return 'went through a wall';
    return null;
});

check('people', 'staff and customers: a gun drawn inside, and they put their hands up, hide or run', async () => {
    const b = await toBank();
    const r = await ev((b) => {
        const g = window.__NH, B = g.banks;
        for (const x of B.list) if (x.open) B.closeBank(x);
        const o = B.openNear(b.x, b.z, 'mid');
        const L = o.L, w = o.toW(L.spots.lobby[0], L.spots.lobby[1]);
        g.player.place(w.x, o.floorY, w.z, 0);
        for (let i = 0; i < 30; i++) g.frame();
        const before = o.people.map((p) => p.state);
        o.alarm = 1;           // (the same as a gun drawn: banks.crowd)
        for (let i = 0; i < 40; i++) g.frame();
        const mid = {}; for (const p of o.people) mid[p.state] = (mid[p.state] || 0) + 1;
        for (let i = 0; i < 400; i++) g.frame();
        const after = {}; for (const p of o.people) after[p.state] = (after[p.state] || 0) + 1;
        o.alarm = 0;
        return { n: o.people.length, idle: before.filter((s) => s === 'idle').length, mid, after, fled: B.stats.fled || 0 };
    }, b);
    log(`  ${r.n} people (${r.idle} going about their business); just after: ${JSON.stringify(r.mid)}; 7 s on: ${JSON.stringify(r.after)}; ran out ${r.fled}`);
    if (!noShots) await shot('people-hands-up', await camIn([4, 0.6, 2.4], [0, 6, 0.8]));
    numbers.people = r;
    const reacted = (r.mid.hands || 0) + (r.mid.run || 0) + (r.mid.hide || 0) + (r.mid.cower || 0);
    if (r.n < 6) return `only ${r.n} people`;
    if (reacted < r.n) return `${r.n - reacted} did not react`;
    if (!((r.mid.hands || 0) && ((r.mid.run || 0) + (r.after.gone || 0)) && (r.mid.hide || r.after.cower))) return 'not every kind of reaction was seen';
    return null;
});

async function job(id, approach, kindWant, play, bank) {
    await fresh();
    const st = await startJob({ id, approach, play, bank, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    if (!st.ok) return 'did not start';
    await autoUntil('crewup'); await until('F.getaway.car', 300);
    await autoUntil('stack');
    const s = await autoUntil('breach');
    if (s.type !== 'breach') return `no breach: ${JSON.stringify(s)}`;
    const site = await ev(() => { const F = window.__NH.four, M = window.__NH.missions, st = F.siteOf(M.current); const o = st.bank; return o ? { kind: o.kind, L: st.L, V: st.V, floorY: o.floorY, lroom: window.__NH.banks.roomAt(st.L.x, st.L.z, st.L.y).room, vroom: window.__NH.banks.roomAt(st.V.x, st.V.z, st.V.y).room } : null; });
    if (!site) return 'the job did not move into the bank';
    log(`  the job is inside the ${site.kind} bank: the room to hold in the ${site.lroom}, the vault work in the ${site.vroom}`);
    if (site.kind !== kindWant) return `the ${site.kind} layout, ${kindWant} expected`;
    if (!noShots) await shot(`${id}-${approach}-breach`, await camIn([3.5, 0.5, 2.6], [0, 5, 0.8]), 2);
    if (process.env.NH_TRACE) for (let k = 0; k < 8; k++) { await fight('false', 120); log('   trace', JSON.stringify(await ev(() => { const g = window.__NH, F = g.four, B = g.banks, o = F.siteOf(g.missions.current).bank; const f = (m) => { const q = o.toL(m.x, m.z), r = B.roomAt(m.x, m.z, m.y); return `${r && r.room} u${q.u.toFixed(1)} v${q.v.toFixed(1)}`; }; return [g.missions.current.o.def.type, ...F.squad.mates.filter((m) => !m.car).map((m) => `${m.role}:${m.task && m.task.kind}/${m.action} ${f(m)} tgt ${m.target ? 1 : 0} st${(m.stuckT || 0).toFixed(1)}`), ...F.foes.list.map((x) => `foe ${x.kind} ${x.alive ? 'alive' : 'down'} ${f(x)} ${x.mode || ''}`), 'player ' + f(g.playerPos())]; }))); }
    const br = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'breach'", 1800);
    if (!br.ok) return `the room was not taken: ${JSON.stringify(await step())} ${JSON.stringify(await ev(() => { const g = window.__NH, F = g.four, B = g.banks, o = F.siteOf(g.missions.current).bank; const f = (m) => { const q = o.toL(m.x, m.z), r = B.roomAt(m.x, m.z, m.y); return `${r && r.room} u${q.u.toFixed(1)} v${q.v.toFixed(1)}`; }; return [...F.squad.mates.filter((m) => !m.car).map((m) => `${m.role}:${m.task && m.task.kind}/${m.task && m.task.phase}/${m.action} ${f(m)} hp${Math.round(m.hp)}${m.down ? ' DOWN' : ''} tgt ${m.target ? 1 : 0} sees ${m.sees ? 1 : 0} st${(m.stuckT || 0).toFixed(1)}`), ...F.foes.list.filter((x) => x.alive).map((x) => `foe ${x.kind} ${f(x)} ${x.mode || ''}`), 'player ' + f(g.playerPos())]; }))}`;
    // the player waits in the lobby; the hacker goes down to the vault
    await ev(() => { const g = window.__NH, F = g.four, st = F.siteOf(g.missions.current); g.player.place(st.L.x, st.L.y, st.L.z, 0); });
    if (process.env.NH_TRACE) for (let k = 0; k < 12; k++) { await fight('false', 100); log('   trace', JSON.stringify(await ev(() => { const g = window.__NH, F = g.four, B = g.banks, o = F.siteOf(g.missions.current).bank; return [g.missions.current.o.def.type, ...F.squad.mates.filter((m) => !m.car).map((m) => { const q = o.toL(m.x, m.z), r = B.roomAt(m.x, m.z, m.y); const gl = m.goal ? o.toL(m.goal.x, m.goal.z) : null; return `${m.role}:${m.task && m.task.kind}/${m.action} ${r && r.room} u${q.u.toFixed(1)} v${q.v.toFixed(1)} y${(m.y - o.floorY).toFixed(1)} goal ${gl ? gl.u.toFixed(1) + ',' + gl.v.toFixed(1) : '-'} st${(m.stuckT || 0).toFixed(1)}`; })]; }))); }
    const hk = await fight("S.mates.some((m) => m.task && m.task.kind === 'hack' && Math.hypot(m.x - m.task.x, m.z - m.task.z) < 1.5 && m.y < F.siteOf(M.current).bank.floorY - 3)", 2400);
    const hpos = await ev(() => { const F = window.__NH.four, S = F.squad, m = S.mates.find((q) => q.task && q.task.kind === 'hack') || S.holder('hacker'); const o = F.siteOf(window.__NH.missions.current).bank; return m && m.x !== undefined ? { room: window.__NH.banks.roomAt(m.x, m.z, m.y)?.room, y: +(m.y - o.floorY).toFixed(2), stuck: +(m.stuckT || 0).toFixed(1), tp: S.stats.teleports } : null; });
    log(`  the hacker at the vault door in ${hk.frames} frames: ${JSON.stringify(hpos)}`);
    if (!hk.ok) return `the hacker did not get to the vault door: ${JSON.stringify(hpos)}`;
    if (!noShots) await shot(`${id}-${approach}-vault`, await ev(() => { const o = window.__NH.banks.open.find((q) => q.job), L = o.L, a = L.hall; return [[a.u1 - 0.5, a.v0 + 0.5, -3.6 + 2.0], [L.spots.vault[0] - 1, L.spots.vault[1], -3.6 + 1.0]]; }).then(([a, c]) => camIn(a, c)), 2);
    const v = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'vault4'", 5000);
    const vd = await ev(() => { const o = window.__NH.banks.open.find((q) => q.job); return o ? +o.vaultOpen.toFixed(2) : -1; });
    log(`  vault opened in ${v.frames} frames; the round door ${vd}`);
    if (!v.ok) return `the vault was not opened: ${JSON.stringify(await step())}`;
    await fight('false', 200);
    if (!noShots) await shot(`${id}-${approach}-vault-open`, await ev(() => { const o = window.__NH.banks.open.find((q) => q.job), L = o.L, a = L.hall; return [[a.u1 - 0.5, a.v0 + 0.5, -3.6 + 2.0], [L.vaultRoom.u0 + 1, L.vaultRoom.v1 - 1.5, -3.6 + 0.8]]; }).then(([a, c]) => camIn(a, c)), 2);
    // (round 12b) the player playing the inside lead fills the bags as a player would (E at the vault), as
    // crew4.mjs "loud" does: the job waits for the player's part while the player stays near the vault
    if (play === 1) await autoStep(30);
    const b = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'bags4'", 3000);
    const bags = await ev(() => ({ bags: window.__NH.missions.current && window.__NH.missions.current.bags, total: window.__NH.missions.current && window.__NH.missions.current.bagsTotal }));
    log(`  bags: ${bags.bags} of ${bags.total} in ${b.frames} frames`);
    if (!b.ok) return `the bags were not taken: ${JSON.stringify(await ev(() => (() => { const g = window.__NH, F = g.four, o = F.siteOf(g.missions.current).bank; return F.squad.mates.map((m) => { const q = o.toL(m.x, m.z), r = g.banks.roomAt(m.x, m.z, m.y); const a = m.task && m.task.at ? o.toL(m.task.at.x, m.task.at.z) : null; return { n: m.name, t: m.task && m.task.kind, room: r && r.room, u: +q.u.toFixed(1), v: +q.v.toFixed(1), y: +(m.y - o.floorY).toFixed(1), at: a && [+a.u.toFixed(1), +a.v.toFixed(1)], st: m.stuckT, car: !!m.car }; }); })()))}`;
    if (approach === 'loud') { const h = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'hold4'", 4500); log(`  doors held: ${h.ok} in ${h.frames} frames`); }
    const rg = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'regroup'", 2400);
    log(`  regroup: ${rg.ok} in ${rg.frames} frames`);
    if (!rg.ok) await autoStep(20);
    for (let k = 0; k < 12; k++) { const t = await step(); if (t.none) break; await autoStep(30); }
    const res = await ev(() => { const g = window.__NH, M = g.missions, F = g.four; if (M.screens.endShown) M.screens.endAct('ok'); return { pass: M.lastResult && M.lastResult.pass, why: M.lastResult && M.lastResult.why, take: F.lastSplit && F.lastSplit.take, tp: F.squad.stats.teleports }; });
    log(`  ${res.pass ? 'passed' : 'FAILED'}: take ${res.take}, stuck-teleports ${res.tp} ${res.why || ''}`);
    numbers[`${id}_${approach}`] = { site, hacker: hk.frames, vault: v.frames, bags, res };
    if (!res.pass) return `the job did not pass: ${res.why}`;
    return null;
}
check('quiet', 'Corbel Savings the quiet way inside the branch bank', () => job('f4_branch', 'quiet', 'branch', 0));
check('loud', 'Halvard & Crane the loud way inside the mid-size bank', () => job('f4_vault', 'loud', 'mid', 1, 1));

check('cost', 'far from every bank: nothing open, nothing drawn, no collider, the ground query not asked; near: the update\'s script ms', async () => {
    await fresh();
    const near = await ev(() => {
        const g = window.__NH, B = g.banks, pl = g.crimes.places.banks[0];
        g.player.place(pl.x + pl.out.x * 3, g.world.groundAt(pl.x + pl.out.x * 3, pl.z + pl.out.z * 3, 500), pl.z + pl.out.z * 3, 0);
        for (let i = 0; i < 30; i++) g.frame();
        const t = [];
        for (let i = 0; i < 120; i++) { const t0 = performance.now(); B.update(1 / 60); t.push(performance.now() - t0); g.frame(); }
        t.sort((a, b) => a - b);
        return { open: B.open.length, median: +t[60].toFixed(3), p95: +t[114].toFixed(3) };
    });
    const far = await ev(() => {
        const g = window.__NH, B = g.banks, W = g.world;
        let fx = 0, fz = 0, best = 0;
        for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, x = Math.sin(a) * 700, z = Math.cos(a) * 700; let dmin = 1e9; for (const p of g.crimes.places.banks) dmin = Math.min(dmin, Math.hypot(p.x - x, p.z - z)); if (dmin > best) { best = dmin; fx = x; fz = z; } }
        g.player.place(fx, W.groundAt(fx, fz, 500), fz, 0);
        for (let i = 0; i < 60; i++) g.frame();
        let asked = 0; const ga = B.groundAt.bind(B); B.groundAt = (...a) => { asked++; return ga(...a); };
        const t = [];
        for (let i = 0; i < 120; i++) { const t0 = performance.now(); B.update(1 / 60); t.push(performance.now() - t0); g.frame(); }
        B.groundAt = ga;
        t.sort((a, b) => a - b);
        let meshes = 0; g.scene.traverse((m) => { if (m.name && m.name.startsWith('bank:')) meshes++; });
        const cols = W.colliders.list.filter((c) => c.bank && c.alive).length;
        return { dist: Math.round(best), open: B.open.length, on: B.on, asked, meshes, cols, median: +t[60].toFixed(4), max: +t[119].toFixed(4) };
    });
    log(`  near: ${near.open} open, update median ${near.median} ms, 95th percentile ${near.p95} ms`);
    log(`  far (${far.dist} m from the nearest bank): ${far.open} open, ${far.meshes} bank meshes in the scene, ${far.cols} bank colliders, ground query asked ${far.asked} times, update median ${far.median} ms (worst ${far.max})`);
    numbers.cost = { near, far };
    if (far.open || far.on || far.meshes || far.cols || far.asked) return 'something of a bank is left far away';
    if (near.p95 > 2) return `the open bank costs ${near.p95} ms at the 95th percentile`;
    return null;
});

for (const c of checks) {
    if (want.length && !want.includes(c.name)) continue;
    log(`${c.name}: ${c.what}`);
    let r;
    try { r = await c.run(); } catch (e) { r = `threw: ${e.message.split('\n').slice(0, 3).join(' ')}`; }
    results.push({ name: c.name, ok: !r, why: r });
    log(`  ${r ? 'FAIL ' + r : 'ok'}`);
}
fs.mkdirSync(path.resolve(here, 'shots', 'r10-banks'), { recursive: true });
fs.writeFileSync(path.resolve(here, 'shots', 'r10-banks', 'numbers.json'), JSON.stringify({ results, numbers, errors: errors.slice(0, 20) }, null, 1));
if (errors.length) log(`page errors: ${errors.length}\n  ${errors.slice(0, 6).join('\n  ')}`);
const failed = results.filter((r) => !r.ok);
log(`${results.length - failed.length} of ${results.length} checks passed${errors.length ? `, ${errors.length} page errors` : ''}`);
clearTimeout(deadline);
await browser.close();
process.exit(failed.length || errors.length ? 1 : 0);
