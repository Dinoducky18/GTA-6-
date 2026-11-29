// SBS round 12b: the owner's bank decisions that the older bank tests do not cover.
//
//   node web/build.mjs --lite && node web/test/bank_hostages.mjs           every check
//   node web/test/bank_hostages.mjs facade shoot                           only those
//   NH_HTML=<file> NH_NOSHOTS=1 ...                                        another build, no pictures
//
// facade   the bank's building: the city's painted box leaves the city's mesh while the bank is open and
//          the same box is drawn with a real opening at the street door (the lobby seen from the street);
//          the bank's draw calls are as before (the keycard is no longer a mesh of its own); closed, the
//          city's box is back and nothing of the bank is left in the scene
// shoot    a customer shot by the player (no job on): the bullet's path meets them, they fall (a ragdoll),
//          get up and cower again; shot again they die; the crew's loyalty and the heat are asked once
// shove    a customer shoved by the player (unarmed): knocked down
// job      a hostage of a crew job (the loud way) shot: down, the crew's loyalty 5 lower each, heat +20
// (a fall is a ragdoll where the build has human models and the figure is near the camera, as for
// everyone in the game; otherwise the canned fall)
// Pictures (1280 x 720 JPEG) in web/test/shots/r12-bank2/. Exit code 1 if a check fails.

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
const shotDir = path.resolve(here, 'shots', 'r12-bank2');
const noShots = !!process.env.NH_NOSHOTS;
if (!noShots) fs.mkdirSync(shotDir, { recursive: true });
const want = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const log = (...a) => console.log('[hostages]', ...a);
const deadline = setTimeout(() => { console.error('[hostages] timed out'); process.exit(3); }, 45 * 60 * 1000);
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
    log(`  picture: shots/r12-bank2/${name}.jpg`);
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

// the counters: crewSkills.hostageHurt and the police session's heat (stubbed when the build has none)
// (with the real heat in the build, the shot itself is also a crime the police heat counts: only the hostage entries are checked)
await ev(() => {
    const g = window.__NH;
    window.__hh = { hurt: 0, heat: [] };
    if (!g.heat) g.heat = { add: (pos, n, why) => { window.__hh.heat.push({ n, why }); } };
    else { const a = g.heat.add.bind(g.heat); g.heat.add = (pos, n, why) => { window.__hh.heat.push({ n, why }); return a(pos, n, why); }; }
    const h = g.crewSkills.hostageHurt.bind(g.crewSkills);
    g.crewSkills.hostageHurt = (pos) => { window.__hh.hurt++; return h(pos); };
});
const toBankLobby = (kind) => ev((kind) => {
    const g = window.__NH, B = g.banks, C = g.crimes;
    if (g.mode === 'drive') g.exitVehicle(true);
    const pl = C.places.banks.filter(Boolean)[0];
    g.player.place(pl.x + pl.out.x * 6, g.world.groundAt(pl.x + pl.out.x * 6, pl.z + pl.out.z * 6, 500), pl.z + pl.out.z * 6, Math.atan2(-pl.out.x, -pl.out.z));
    for (let i = 0; i < 20; i++) g.frame();
    for (const x of B.list) if (x.open) B.closeBank(x);
    const o = B.openNear(pl.x, pl.z, kind);
    for (let i = 0; i < 20; i++) g.frame();
    return { name: o.b.name, kind: o.kind };
}, kind);

check('facade', 'the bank building drawn with a real opening at the street door; the draw calls as before; closed, the city box back', async () => {
    await toBankLobby('mid');
    const r = await ev(() => {
        const g = window.__NH, B = g.banks, I = g.interiors, o = B.open[0];
        const F = o.facade;
        if (!F) return { none: true };
        let bankMeshes = 0, inGroup = 0;
        o.group.traverse((m) => { if (m.isMesh) inGroup++; });
        bankMeshes = inGroup;
        g.scene.traverse((m) => { if (m.isMesh && m.name === 'bank:facade') bankMeshes++; });
        const hidden = I.isHidden(F.b);
        // the hole: the facade's own triangles, sampled across the doorway from the street (a ray through the
        // middle of the door must miss them, one a metre to the side must meet them)
        const mesh = F.mesh, geo = mesh.geometry, e = mesh.instanceMatrix.array;
        const pos = geo.attributes.position.array, idx = geo.index.array;
        const tw = (i) => { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; };
        const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        const tri = (O, D, A, B2, C2) => {
            const e1 = sub(B2, A), e2 = sub(C2, A), pv = cr(D, e2), det = dot(e1, pv);
            if (Math.abs(det) < 1e-9) return false;
            const tv = sub(O, A), u = dot(tv, pv) / det; if (u < 0 || u > 1) return false;
            const qv = cr(tv, e1), v = dot(D, qv) / det; if (v < 0 || u + v > 1) return false;
            const t = dot(e2, qv) / det;
            return t > 0 && t < 1.2;          // (the street face only: not the building's far wall)
        };
        const hit = (u, y) => {
            const w = o.toW(u, -0.6), O = [w.x, o.floorY + y, w.z], D = [o.n.x, 0, o.n.z];
            for (let i = 0; i < idx.length; i += 3) if (tri(O, D, tw(idx[i]), tw(idx[i + 1]), tw(idx[i + 2]))) return true;
            return false;
        };
        const L = o.L;
        const door = hit(L.ud, 1.2), doorTop = hit(L.ud, 2.5), side = hit(L.ud + 2, 1.2), side2 = hit(L.ud - 2, 1.2);
        // draw calls: with the bank's facade, and with the city's box instead (the old way)
        g.noDraw = false; g.debugCam = null;
        g.frame(); g.frame();
        const calls = g.renderer.info.render.calls;
        g.noDraw = true;
        return { bankMeshes, inGroup, hidden, door, doorTop, side, side2, calls, facades: B.stats.facades };
    });
    if (r.none) return 'no facade made for the bank';
    log(`  the bank's draw calls ${r.bankMeshes} (${r.inGroup} in the bank's group, was ${r.inGroup + 1} with the keycard's own mesh; + the facade); the city box hidden ${r.hidden}; ray through the doorway meets the wall: ${r.door}; above the door: ${r.doorTop}; 2 m to each side: ${r.side}/${r.side2}; draw calls this frame ${r.calls}`);
    // pictures: from the street, the door shut and open
    const cam = await ev(() => { const o = window.__NH.banks.open[0], L = o.L, p = o.toW(L.ud + 1.2, -5.5), q = o.toW(L.ud, 3); return { x: p.x, y: o.floorY + 1.7, z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z), pitch: -0.05 }; });
    await ev(() => { const g = window.__NH, o = g.banks.open[0]; const d = o.doors.find((x) => x.id === 'street'); d.want = 0; d.nearT = 0; g.player.place(o.toW(o.L.ud + 6, -8).x, o.floorY, o.toW(o.L.ud + 6, -8).z, 0); for (let i = 0; i < 40; i++) g.frame(); });
    await shot('facade-door-shut', cam);
    await ev(() => { const g = window.__NH, o = g.banks.open[0]; const d = o.doors.find((x) => x.id === 'street'); for (let i = 0; i < 40; i++) { d.want = 1; d.nearT = 2.5; g.frame(); } });
    await shot('facade-door-open', cam);
    numbers.facade = r;
    // closed: the city's box back, nothing of the bank left
    const c = await ev(() => {
        const g = window.__NH, B = g.banks, I = g.interiors, o = B.open[0], b = o.facade.b;
        B.closeBank(o.b);
        let left = 0; g.scene.traverse((m) => { if (m.name && m.name.startsWith('bank:')) left++; });
        return { hidden: I.isHidden(b), left };
    });
    log(`  closed: the city box hidden ${c.hidden}, bank meshes left ${c.left}`);
    const bad = [];
    if (!r.hidden) bad.push('the city box was not taken out');
    if (r.door) bad.push('the doorway is still a wall');
    if (!r.doorTop || !r.side || !r.side2) bad.push('the facade has a hole where it should not');
    if (r.inGroup + 1 !== r.bankMeshes) bad.push(`${r.bankMeshes} bank meshes in the scene, ${r.inGroup + 1} expected`);
    if (c.hidden || c.left) bad.push('the bank left something behind when closed');
    return bad.length ? bad.join('; ') : null;
});

check('shoot', 'a customer shot by the player: falls, gets up and cowers; shot again, dies; loyalty and heat asked once', async () => {
    await toBankLobby('mid');
    const r = await ev(() => {
        const g = window.__NH, B = g.banks, W = g.weapons, o = B.open[0], L = o.L;
        const w = o.toW(L.spots.lobby[0], L.spots.lobby[1]);
        g.player.place(w.x, o.floorY, w.z, 0);
        for (let i = 0; i < 20; i++) g.frame();
        const P = g.player.pos;
        const list = o.people.filter((p) => p.role === 'customer' && p.state !== 'gone');
        // the nearest customer in plain sight of the player's chest
        let p = null, bd = 1e9;
        for (const q of list) { const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < bd && d > 1.2 && g.world.colliders.raycast(P.x, P.y + 1.4, P.z, q.x, q.y + 1.2, q.z, 0.5) >= 1) { bd = d; p = q; } }
        if (!p) return { none: list.length };
        const h0 = window.__hh.hurt, n0 = window.__hh.heat.length;
        const fire = (dmg) => {
            const ox = P.x, oy = P.y + 1.4, oz = P.z;
            let dx = p.x - ox, dy = p.y + (p.state === 'cower' ? 0.7 : 1.2) - oy, dz = p.z - oz;
            const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
            const H = W.cast(ox, oy, oz, dx, dy, dz, 60, {});
            const kind = H.kind, me = H.ref === p;
            if (kind === 'hostage') W.impact(H, dx, dy, dz, dmg, true);
            return { kind, me };
        };
        const a = fire(35);
        const s1 = { state: p.state, rag: !!(p.actor && p.actor.rag), hp: p.hp, canRag: !!(g.people.pool && g.people.pool.humans) };
        const scared = o.people.filter((q) => q !== p && q.state !== 'idle').length;
        for (let i = 0; i < 30; i++) g.frame();
        const lying = !!(p.actor && p.actor.rag);
        for (let i = 0; i < 120; i++) g.frame();
        const s2 = { state: p.state, rag: !!(p.actor && p.actor.rag) };
        const b = fire(200);
        const s3 = { state: p.state, dead: !!p.dead };
        for (let i = 0; i < 150; i++) g.frame();
        const s4 = { state: p.state, rag: !!(p.actor && p.actor.rag) };
        window.__deadP = p;
        return { d: +bd.toFixed(1), a, s1, scared, lying, s2, b, s3, s4, hurt: window.__hh.hurt - h0, heat: window.__hh.heat.slice(n0).filter((e) => e.why === 'hostage'), stats: { hurt: B.stats.hostagesHurt, killed: B.stats.hostagesKilled } };
    });
    if (r.none !== undefined) return `no customer in sight (${r.none} customers)`;
    log(`  customer ${r.d} m away: the shot met ${r.a.kind}${r.a.me ? ' (that customer)' : ''}; then ${JSON.stringify(r.s1)}, ${r.scared} others reacted; lying 1 s on: ${r.lying}; 5 s on: ${JSON.stringify(r.s2)}`);
    log(`  shot again: met ${r.b.kind}, ${JSON.stringify(r.s3)}; 5 s on: ${JSON.stringify(r.s4)}; hostageHurt asked ${r.hurt} time(s), heat ${JSON.stringify(r.heat)}`);
    await shot('customer-shot', await ev(() => { const g = window.__NH, p = window.__deadP, P = g.player.pos; const dx = p.x - P.x, dz = p.z - P.z, l = Math.hypot(dx, dz) || 1; const x = p.x - dx / l * 3.2, z = p.z - dz / l * 3.2; return { x, y: p.y + 1.9, z, yaw: Math.atan2(p.x - x, p.z - z), pitch: -0.42 }; }));
    numbers.shoot = r;
    const bad = [];
    if (r.a.kind !== 'hostage') bad.push(`the bullet met ${r.a.kind}, not the customer`);
    if (r.s1.state !== 'hurt') bad.push(`hit: state ${r.s1.state}`);
    // (a ragdoll needs the human models of the full build; the lite build has the canned fall instead)
    if (r.s1.canRag && (!r.s1.rag || !r.lying)) bad.push('no fall (ragdoll)');
    if (r.s2.state !== 'cower' || r.s2.rag) bad.push(`did not get up and cower: ${JSON.stringify(r.s2)}`);
    if (!r.s3.dead || r.s4.state !== 'dead') bad.push('the second shot did not kill');
    if (r.hurt !== 1) bad.push(`hostageHurt asked ${r.hurt} times (once expected)`);
    if (r.heat.length !== 1 || r.heat[0].n !== 20 || r.heat[0].why !== 'hostage') bad.push(`heat: ${JSON.stringify(r.heat)}`);
    if (r.scared < 3) bad.push('the others did not react');
    return bad.length ? bad.join('; ') : null;
});

check('shove', 'a customer shoved by the unarmed player: knocked down, then cowers', async () => {
    const r = await ev(() => {
        const g = window.__NH, B = g.banks, W = g.weapons, o = B.open[0];
        if (!o) return { none: 'no bank open' };
        const p = o.people.find((q) => q.role !== 'guard' && q.state !== 'gone' && !q.dead && q !== window.__deadP);
        if (!p) return { none: 'nobody left' };
        // the player a metre from them, facing them
        const yaw = Math.atan2(1, 0);
        g.player.place(p.x - Math.sin(yaw) * 0.9, p.y, p.z - Math.cos(yaw) * 0.9, yaw);
        g.rig.yaw = yaw;
        for (let i = 0; i < 6; i++) g.frame();
        const lod = p.actor.fig.lod;
        const gd = W.gunDef; W.gunDef = null; W.punchT = 0;
        const h0 = window.__hh.hurt;
        W.punch();
        W.gunDef = gd;
        const s1 = { state: p.state, rag: !!(p.actor && p.actor.rag), canRag: !!(g.people.pool && g.people.pool.humans) && lod <= 1, lod };
        for (let i = 0; i < 140; i++) g.frame();
        return { s1, s2: { state: p.state, rag: !!(p.actor && p.actor.rag) }, hurt: window.__hh.hurt - h0 };
    });
    if (r.none) return r.none;
    log(`  shoved: ${JSON.stringify(r.s1)}; 4.7 s on: ${JSON.stringify(r.s2)}; hostageHurt asked ${r.hurt}`);
    numbers.shove = r;
    if (r.s1.state !== 'hurt' || (r.s1.canRag && !r.s1.rag)) return `not knocked down: ${JSON.stringify(r.s1)}`;
    if (r.s2.state !== 'cower') return `did not get up to cower: ${JSON.stringify(r.s2)}`;
    if (r.hurt !== 1) return `hostageHurt asked ${r.hurt} times`;
    return null;
});

check('job', 'a hostage of a crew job shot: down; the crew 5 loyalty lower each; heat +20', async () => {
    const st = await ev(() => {
        const g = window.__NH, M = g.missions, F = g.four;
        if (M.current) M.abort();
        if (M.screens.endShown) M.screens.endAct('ok');
        if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); g.ui.showHud(true); }
        if (g.crimes) g.crimes.clearWanted('', { quiet: true });
        g.weapons.down = false; g.weapons.health = 100;
        M.state.done.prologue = { n: 1, best: 1 };
        const d = M.defs.get('f4_vault');
        const pl = g.crimes.places.banks[0];
        g.player.place(pl.x + pl.out.x * 30, g.world.groundAt(pl.x + pl.out.x * 30, pl.z + pl.out.z * 30, 500), pl.z + pl.out.z * 30, 0); for (let i = 0; i < 20; i++) g.frame(); d.target = { crime: 'bank' };
        for (const n of d.needs || []) M.state.done[n] = { n: 1, best: 1 };
        for (const s of d.setups) M.state.done[s.id] = { n: 1, best: 1 };
        const p = F.planOf({ def: d });
        p.approach = 'loud'; p.stage = null; Object.assign(p.roles, { inside: 1, hacker: 3, gunman: 2, driver: 0 }); p.play = 1;
        return M.start('f4_vault', { force: true, fresh: true });
    });
    if (!st) return 'did not start';
    for (let k = 0; k < 40; k++) {
        const t = await ev(() => { const g = window.__NH, M = g.missions, s = M.current && M.current.o; if (!s) return null; if (s.def.type === 'breach') return 'breach'; M.auto(); for (let i = 0; i < 20 && M.current && M.current.o === s; i++) g.frame(); return s.def.type; });
        if (t === 'breach' || t === null) break;
    }
    const r = await ev(() => {
        const g = window.__NH, F = g.four, W = g.weapons, S = F.squad, K = g.crewSkills;
        for (let i = 0; i < 10; i++) g.frame();
        const h = F.crowd.list.find((x) => x.state === 'down');
        if (!h) return { none: F.crowd.list.length, step: g.missions.current && g.missions.current.o && g.missions.current.o.def.type };
        const loy0 = S.mates.map((m) => K.rec(K.keyOf(m)).loyalty);
        const h0 = window.__hh.hurt, n0 = window.__hh.heat.length;
        // a shot from a metre and a half above and beside them, straight at the chest
        const ox = h.x + 1.5, oy = h.y + 1.6, oz = h.z + 0.5;
        let dx = h.x - ox, dy = h.y + 0.6 - oy, dz = h.z - oz; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        const lod = h.actor.fig.lod;
        const H = W.cast(ox, oy, oz, dx, dy, dz, 10, {});
        const kind = H.kind;
        if (kind === 'hostage') W.impact(H, dx, dy, dz, 30, true);
        const s1 = { state: h.state, rag: !!(h.actor && h.actor.rag), canRag: !!(g.people.pool && g.people.pool.humans) && lod <= 1, lod };
        for (let i = 0; i < 130; i++) g.frame();
        const loy1 = S.mates.map((m) => K.rec(K.keyOf(m)).loyalty);
        return { kind, s1, s2: { state: h.state }, loy0, loy1, hurt: window.__hh.hurt - h0, heat: window.__hh.heat.slice(n0).filter((e) => e.why === 'hostage'), n: F.crowd.list.length };
    });
    if (r.none !== undefined) return `no hostage held down (${r.none} in the crowd, step ${r.step})`;
    log(`  ${r.n} hostages; the shot met ${r.kind}; then ${JSON.stringify(r.s1)}, 4.3 s on ${JSON.stringify(r.s2)}; loyalty ${JSON.stringify(r.loy0)} -> ${JSON.stringify(r.loy1)}; hostageHurt ${r.hurt}, heat ${JSON.stringify(r.heat)}`);
    await ev(() => { const g = window.__NH; if (g.missions.current) g.missions.abort(); });
    numbers.job = r;
    const bad = [];
    if (r.kind !== 'hostage') bad.push(`the shot met ${r.kind}`);
    if (r.s1.state !== 'hurt' || (r.s1.canRag && !r.s1.rag)) bad.push(`not down: ${JSON.stringify(r.s1)}`);
    if (r.s2.state !== 'down') bad.push(`did not go back to cowering: ${JSON.stringify(r.s2)}`);
    if (r.hurt !== 1) bad.push(`hostageHurt asked ${r.hurt} times`);
    if (r.loy0.some((v, i) => Math.abs(v - 5 - r.loy1[i]) > 0.01 && v > 0)) bad.push('loyalty did not fall by 5 for each');
    if (r.heat.length !== 1 || r.heat[0].n !== 20) bad.push(`heat ${JSON.stringify(r.heat)}`);
    return bad.length ? bad.join('; ') : null;
});

for (const c of checks) {
    if (want.length && !want.includes(c.name)) continue;
    log(`${c.name}: ${c.what}`);
    let r;
    try { r = await c.run(); } catch (e) { r = `threw: ${e.message.split('\n').slice(0, 3).join(' ')}`; }
    results.push({ name: c.name, ok: !r, why: r });
    log(`  ${r ? 'FAIL ' + r : 'ok'}`);
}
fs.mkdirSync(shotDir, { recursive: true });
fs.writeFileSync(path.join(shotDir, 'numbers.json'), JSON.stringify({ results, numbers, errors: errors.slice(0, 20) }, null, 1));
if (errors.length) log(`page errors: ${errors.length}\n  ${errors.slice(0, 6).join('\n  ')}`);
const failed = results.filter((r) => !r.ok);
log(`${results.length - failed.length} of ${results.length} checks passed${errors.length ? `, ${errors.length} page errors` : ''}`);
clearTimeout(deadline);
await browser.close();
process.exit(failed.length || errors.length ? 1 : 0);
