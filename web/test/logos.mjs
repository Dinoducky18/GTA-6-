// Brand logos on worn clothes (game/clothlogos.js):
//   node web/test/logos.mjs [folder for pictures]
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/logos.mjs     (the full build)
// Dresses the played character in branded clothes (a Supreme hoodie, a Nike cap, Jordan
// trainers, Levi's jeans) and checks: the decals are there (chest, back, cap, both shoes,
// the jeans' tab), they follow the body (a decal's place moves with the chest), they fade
// and go by distance, townsfolk wear some, the "Brand logos" setting switches them off, they
// cost one draw call and one 1024 x 1024 atlas, the clothes shop's preview and the wardrobe
// show them, and no shader program is compiled after the start.
// Pictures (1280 x 720 JPEG with a folder): front, back, cap and shoes up close, the shop, the wardrobe.
// Exit code 0: all held.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const out = process.argv[2] || null;
if (out) fs.mkdirSync(out, { recursive: true });
const W = 1280, H = 720;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [], fails = [];
page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.log('[console]', m.text().slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const frames = () => page.evaluate(() => window.__NH.stats.frames);
const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { polling: 200, timeout: 600000 }); };
const shot = async (name) => { if (!out) return; await waitFrames(3); await page.screenshot({ path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 88, timeout: 300000 }); console.log('shot', name); };

await page.goto('file://' + html);
await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 900000 });
await page.evaluate(() => { const g = window.__NH, s = g.settings; Object.assign(s, { quality: 'low', resScale: 0.75, shadows: false, autoRes: false, traffic: 0.2, people: 0.6, logos: true }); g.applySettings(); });
await page.click('#btn-play', { force: true, timeout: 120000, noWaitAfter: true });
await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 900000 });
await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.input.wantLock = false; g.input.releasing = true; if (document.exitPointerLock) document.exitPointerLock(); });
await waitFrames(4);
check(await page.evaluate(() => !!window.__NH.clothLogos), 'the logo layer is installed (game.clothLogos)');

// on foot, standing still, in an open spot; dressed in branded things
await page.evaluate(() => {
    const g = window.__NH;
    if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
    if (g.police) g.police.wanted = 0;
    const S = g.style, w = S.chars[g.who].worn;
    Object.assign(w, { top: 'sup_hoodie', hat: 'cap_black', shoes: 'jordan1_high', legs: 'jeans_blue', bag: null, mask: null });
    for (const k of ['sup_hoodie', 'cap_black', 'jordan1_high', 'jeans_blue']) S.chars[g.who].owned.add(k);
    S.changed(); S.apply(g.who);
});
await waitFrames(6);
const spec = await page.evaluate(() => (window.__NH.people.playerFig._logoSpec || []).map((s) => `${s.slot}:${s.brand}:${s.inv}`));
console.log('   player wears', spec.join(', '));
check(spec.some((s) => s.startsWith('chest:Supreme')), 'the hoodie puts its mark on the chest');
check(spec.some((s) => s.startsWith('back:Supreme')), 'and its wordmark on the back');
check(spec.some((s) => s.startsWith('cap:Nike')), 'the cap shows its mark on the front');
check(spec.some((s) => s.startsWith('shoes:Jordan')), 'the trainers show their mark (both sides)');
check(spec.some((s) => s.startsWith("hip:Levi's")), "the jeans have their tab at the back pocket");

// a camera in front of (or behind, or beside) the player: cy, ty heights above the feet of the camera and of what it looks at
const camAt = (dist, behind = 0, cy = 1.45, ty = 1.25, side = 0) => page.evaluate(([dist, behind, cy, ty, side]) => {
    const g = window.__NH, f = g.people.playerFig.f, c = f.chest.p, foot = g.player.pos.y;
    // the chest frame's forward, flattened
    const q = f.chest.q, fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const l = Math.hypot(fx, fz) || 1, dx = fx / l * (behind ? -1 : 1), dz = fz / l * (behind ? -1 : 1);
    const sx = -dz * side, sz = dx * side;
    const x = c.x + dx * dist + sx, z = c.z + dz * dist + sz, y = foot + cy;
    const tx = c.x, ty2 = foot + ty, tz = c.z;
    g.debugCam = { x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty2 - y, Math.hypot(tx - x, tz - z)) };
    const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
}, [dist, behind, cy, ty, side]);
// the decals drawn within r metres of the player's chest
const mine = (r = 1.4) => page.evaluate((r) => { const g = window.__NH, C = g.clothLogos, m = C.mesh.instanceMatrix.array, p = g.people.playerFig.f.chest.p; let k = 0; for (let i = 0; i < C.stats.n; i++) if (Math.hypot(m[i * 16 + 12] - p.x, m[i * 16 + 13] - p.y, m[i * 16 + 14] - p.z) < r) k++; return k; }, r);
const st = () => page.evaluate(() => ({ ...window.__NH.clothLogos.stats }));

await camAt(2.2); await waitFrames(5);
let s1 = await st();
const mine1 = await mine();
console.log('   up close:', JSON.stringify(s1));
check(mine1 === 6, `the player's decals drawn up close (${mine1}: chest, back, cap, two shoes, tab; ${s1.n} with townsfolk)`);
check(s1.draws === 1, 'all of them in one draw call');
await shot('logos-front');
await camAt(1.9, 1, 1.4, 1.15); await waitFrames(4); await shot('logos-back');
await camAt(0.8, 0, 1.6, 1.45, 0.15); await waitFrames(4); await shot('logos-cap');
await camAt(1.3, 0, 0.55, 0.12, 0.9); await waitFrames(4); await shot('logos-shoes');

// they follow the body: a decal's place moves with the chest
const at = () => page.evaluate(() => { const m = window.__NH.clothLogos.mesh.instanceMatrix.array; return [m[12], m[13], m[14]]; });
const a0 = await at();
await page.evaluate(() => { const g = window.__NH, p = g.player.pos; g.player.place(p.x + 3, g.world.groundAt(p.x + 3, p.z, 500) + 0.05, p.z, 1.2); g.player.vel.set(0, 0, 0); });
await waitFrames(6);
const a1 = await at();
check(Math.hypot(a1[0] - a0[0], a1[2] - a0[2]) > 2, `the decals move with the body (${Math.hypot(a1[0] - a0[0], a1[2] - a0[2]).toFixed(2)} m for a 3 m step)`);

// distance: the shoes go first, then everything
await camAt(2.2); await waitFrames(4);
const near = await mine();
await camAt(9); await waitFrames(4);
const m9 = await mine();
await camAt(30); await waitFrames(4);
const m30 = await mine();
check(m9 < near && m9 >= 2, `fewer of the player's at 9 m (${m9}) than at 2.2 m (${near}): the shoes and the tab have gone, chest and back stay`);
check(m30 === 0, `nothing of the player drawn at 30 m (${m30})`);

// townsfolk wear some
await page.evaluate(() => { window.__NH.debugCam = null; });
await waitFrames(30);
const npc = await page.evaluate(() => {
    const g = window.__NH, P = g.people.playerFig, figs = [...g.people.pool.figures].filter((f) => f !== P && f.look);
    const withLogo = figs.filter((f) => f._logoSpec && f._logoSpec.length);
    return { all: figs.length, logo: withLogo.length, sample: withLogo.slice(0, 5).map((f) => f._logoSpec.map((s) => `${s.slot}:${s.brand}`).join(' ')) };
});
console.log('   townsfolk', JSON.stringify(npc));
check(npc.all === 0 || npc.logo > 0, `some townsfolk wear brands (${npc.logo} of ${npc.all})`);
check(npc.all === 0 || npc.logo < npc.all, 'but not all of them');

// the cost: draw calls with and without, the atlas
await camAt(2.2); await waitFrames(4);
const cost = await page.evaluate(async () => {
    const g = window.__NH, r = g.renderer, info = r.info;
    const measure = () => new Promise((res) => { let n = 0; const f0 = g.stats.frames; const t = setInterval(() => { if (g.stats.frames > f0 + 2) { clearInterval(t); res({ calls: info.render.calls, tex: info.memory.textures, geo: info.memory.geometries }); } }, 50); });
    const on = await measure();
    g.settings.logos = false; await measure(); const off = await measure();
    g.settings.logos = true; await measure();
    return { on, off, atlas: g.clothLogos.stats.atlasBytes };
});
console.log('   cost', JSON.stringify(cost));
console.log(`   (draw calls of the whole frame: ${cost.on.calls} with logos, ${cost.off.calls} without; the rest of the scene moves between samples)`);
check(await page.evaluate(() => { let k = 0; window.__NH.scene.traverse((o) => { if (o.name === 'cloth logos') k++; }); return k; }) === 1, 'one object (one draw call) holds every logo');
check(cost.atlas <= 6 * 1024 * 1024, `the atlas is ${(cost.atlas / 1048576).toFixed(1)} MB with its mipmaps`);
const offN = await page.evaluate(async () => { const g = window.__NH; g.settings.logos = false; await new Promise((r) => setTimeout(r, 400)); const n = g.clothLogos.stats.n; g.settings.logos = true; return n; });
check(offN === 0, 'the "Brand logos" setting off: none drawn');

// the clothes shop's preview and the wardrobe (the mirror) show them
const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
const shop = await page.evaluate(() => {
    const g = window.__NH, S = g.style, site = S.sites.find((s) => s.kind === 'clothes' && s.store === 'supreme') || S.sites.find((s) => s.kind === 'clothes');
    if (!site) return null;
    g.debugCam = null;
    S.open(site, 'tops');
    return site.name;
});
await waitFrames(20);
if (shop) {
    const sp = await page.evaluate(() => { const g = window.__NH; return { mode: g.style.mode, n: g.clothLogos.stats.n }; });
    check(sp.mode === 'clothes' && sp.n > 0, `the shop (${shop}) preview shows the logos (${sp.n})`);
    // try on a Nike tee: the chest mark changes in the preview
    await page.evaluate(() => { const g = window.__NH, S = g.style; if (S.draft) { S.draft.worn.top = 'tee_sky'; S.changed(); S.apply(g.who); } });
    await waitFrames(6);
    const tried = await page.evaluate(() => (window.__NH.people.playerFig._logoSpec || []).filter((s) => s.slot === 'chest').map((s) => s.brand).join());
    check(tried === 'Nike', `trying on a Nike tee shows the Nike mark in the preview (${tried})`);
    await shot('logos-shop');
    await page.evaluate(() => window.__NH.style.close(true));
    await waitFrames(4);
}
await page.evaluate(() => window.__NH.style.openWardrobe());
await waitFrames(20);
const wd = await page.evaluate(() => { const g = window.__NH; return { mode: g.style.mode, n: g.clothLogos.stats.n }; });
check(wd.mode === 'wardrobe' && wd.n > 0, `the wardrobe shows them (${wd.n})`);
await shot('logos-wardrobe');
await page.evaluate(() => window.__NH.style.close(true));
await waitFrames(4);
const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
check(programs1 <= programs0, `no shader program compiled for the logos after the start (${programs0} -> ${programs1})`);
check(errors.length === 0, `no errors in the console (${errors.length})`);
await browser.close();
console.log(fails.length ? `\n${fails.length} FAILED:\n  ${fails.join('\n  ')}` : '\nall held');
process.exit(fails.length ? 1 : 0);
