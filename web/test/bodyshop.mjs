// The body shops (not part of the smoke test; the lite build is enough):
//   node web/test/bodyshop.mjs [folder for pictures]
// Drives the player's car into a body shop, buys paint, a finish, a wrap, a spoiler, a
// front bumper and a plate text, checks that the car shows them and the money is taken,
// saves, reloads the page (no start-up script touches the storage) and continues, checks
// the car came back dressed, then buys gun finishes at the gun bench and checks the gun in
// hand wears them. No shader program may be compiled by any of it. Exit code 0: all held.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML || path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const out = process.argv[2] || null;
if (out) fs.mkdirSync(out, { recursive: true });
const W = Number(process.env.NH_W) || 1280, H = Number(process.env.NH_H) || 720;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [], fails = [];
page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.log('[console]', m.text().slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) { errors.push('network: ' + u); console.log('[network]', u); } });
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const frames = () => page.evaluate(() => window.__NH.stats.frames);
const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { polling: 200, timeout: 400000 }); };
const shot = async (name) => { if (!out) return; await page.screenshot({ path: path.join(out, name + '.png'), timeout: 300000 }); console.log('shot', name); };
const programs = () => page.evaluate(() => window.__NH.renderer.info.programs.length);
const light = () => page.evaluate(() => { const g = window.__NH, s = g.settings; Object.assign(s, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, traffic: 0.3, people: 0.3 }); g.applySettings(); });

async function start(cont) {
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 600000 });
    await light();
    await page.click(cont ? '#btn-continue' : '#btn-play', { force: true, timeout: 120000, noWaitAfter: true });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 600000 });
    await page.evaluate(() => { const g = window.__NH; g.input.wantLock = false; g.input.clearButtons(); g.hour = 13; });
    await waitFrames(4);
}

try {
    await page.goto(pathToFileURL(html).href);
    await start(false);
    const shopInfo = await page.evaluate(() => { const b = window.__NH.bodyshop; return { n: b.shops.length, names: b.shops.map((s) => s.name), blips: window.__NH.blips().filter((x) => x.cat === 'bodyshop').map((x) => x.kind) }; });
    check(shopInfo.n >= 3, `body shops placed by rule: ${shopInfo.n} (${shopInfo.names.join(', ')})`);
    check(shopInfo.blips.length === shopInfo.n && shopInfo.blips[0].includes('body shop'), 'on the maps with a kind for the tooltip');
    const p0 = await programs();
    // drive in: the car is put in the first shop's ring, E opens it
    await page.evaluate(() => {
        const g = window.__NH, s = g.bodyshop.shops[0], car = g.vehicle;
        g.money = 60000;
        car.place(s.x, g.world.groundAt(s.x, s.z), s.z, s.yaw);
    });
    await waitFrames(3);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__NH.state === 'bodyshop', null, { polling: 300, timeout: 120000 }).catch(() => {});
    check(await page.evaluate(() => window.__NH.state === 'bodyshop'), 'E in the ring opens the body shop');
    await waitFrames(3);
    await shot('bodyshop_paint');
    const money0 = await page.evaluate(() => window.__NH.money);
    // (a click by the element itself: software rendering makes the frames too slow for the pointer's checks)
    const click = async (sel) => { await page.$eval(sel, (el) => { el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); el.click(); }); await waitFrames(1); };
    // paint, finish
    await click('#bsbody button[data-k="paint"][data-v="1989592"]');          // 0x1e5bd8
    await click('#bsbody button[data-k="finish"][data-v="pearl"]');
    // a wrap
    await click('#bstabs button[data-v="wrap"]');
    await click('#bsbody button[data-k="livery"][data-v="flames"]');
    await shot('bodyshop_wrap');
    // a spoiler and a front bumper
    await click('#bstabs button[data-v="kit"]');
    const kitOpts = await page.evaluate(() => Array.from(document.querySelectorAll('#bsbody button[data-k^="kit."]')).map((b) => b.dataset.k + '=' + b.dataset.v));
    const spoiler = ['wing', 'lip', 'ducktail', 'bigwing'].find((v) => kitOpts.includes('kit.spoiler=' + v));
    const bumper = ['splitter', 'lip', 'bull'].find((v) => kitOpts.includes('kit.front=' + v));
    await click(`#bsbody button[data-k="kit.spoiler"][data-v="${spoiler}"]`);
    await click(`#bsbody button[data-k="kit.front"][data-v="${bumper}"]`);
    // a plate
    await click('#bstabs button[data-v="inside"]');
    await page.$eval('#bsplate', (el) => { el.value = 'sbs-2026'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await waitFrames(1);
    const cart = await page.evaluate(() => ({ total: window.__NH.bodyshop.total(), n: window.__NH.bodyshop.cart().length }));
    check(cart.n >= 6 && cart.total > 0, `the cart: ${cart.n} changes, $${cart.total}`);
    // before / after
    await click('#bsfoot button[data-bs="before"]');
    const before = await page.evaluate(() => window.__NH.bodyshop.car.material.userData.uLook.value.y);
    await click('#bsfoot button[data-bs="before"]');
    const after = await page.evaluate(() => window.__NH.bodyshop.car.material.userData.uLook.value.y);
    check(before === 0 && after > 0, 'before / after flips the car between the two');
    // a hot car: the new colour takes two stars off
    await page.evaluate(() => { window.__NH.police.wanted = 2; });
    await click('#bsfoot button[data-bs="buy"]');
    await page.waitForFunction(() => { const c = window.__NH.ownCar; return c && c.kitMeshes && c.kitMeshes.length >= 2; }, null, { polling: 300, timeout: 180000 }).catch(() => {});
    await waitFrames(4);
    const got = await page.evaluate(() => {
        const g = window.__NH, car = g.ownCar, u = car.material.userData;
        return {
            money: g.money, wanted: g.police.wanted, paint: u.uPaint.value.getHex(), finish: u.finish, livery: u.uLook.value.y, plate: car.plate, look: g.carConfig.look,
            kit: (car.kitMeshes || []).map((m) => m.userData.kit.panel + ':' + (m.parent && m.parent.name)), kitTris: (car.kitMeshes || []).reduce((a, m) => a + m.geometry.attributes.position.count / 3, 0),
        };
    });
    check(Math.abs(money0 - got.money - cart.total) < 0.5, `money taken: $${money0 - got.money} (cart $${cart.total})`);
    check(got.paint === 0x1e5bd8 && got.finish === 'pearl', 'paint and finish on the car');
    check(got.wanted === 0, `a respray of a hot car took two stars off (2 -> ${got.wanted})`);
    check(got.livery > 0 && got.look.livery === 'flames', 'the wrap on the car');
    check(got.look.kit.spoiler === spoiler && got.look.kit.front === bumper && got.kit.length >= 2, `kit parts hung on the car: ${got.kit.join(', ')} (${got.kitTris} triangles)`);
    check(got.look.plate === 'SBS2026' && got.plate >= 122, `plate text ${got.look.plate} on plate ${got.plate}`);
    await shot('bodyshop_bought');
    // views of the car from the shop's camera
    await page.evaluate(() => { const b = window.__NH.bodyshop; b.yawGoal = Math.PI - 0.6; b.idle = 0; });
    await waitFrames(12);
    await shot('bodyshop_rear');
    const p1 = await programs();
    check(p1 === p0, `no shader compiled by the shop and the purchases (programs ${p0} -> ${p1})`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 120000 }).catch(() => {});
    check(await page.evaluate(() => window.__NH.state === 'playing'), 'Esc leaves the shop');
    // save, reload and continue
    const saved = await page.evaluate(() => { const g = window.__NH; g.save('auto', true); return g.saveOk; });
    check(saved, 'saved');
    await page.reload();
    await start(true);
    await page.waitForFunction(() => { const c = window.__NH.ownCar; return c && c.kitMeshes && c.kitMeshes.length >= 2; }, null, { polling: 300, timeout: 180000 }).catch(() => {});
    const back = await page.evaluate(() => { const g = window.__NH, car = g.ownCar, u = car.material.userData; return { paint: u.uPaint.value.getHex(), livery: u.uLook.value.y, kit: (car.kitMeshes || []).length, plate: car.plate, look: g.carConfig && g.carConfig.look }; });
    check(back.paint === 0x1e5bd8 && back.livery > 0 && back.kit >= 2 && back.plate >= 122 && back.look && back.look.plate === 'SBS2026', `the car came back dressed after the reload (kit pieces ${back.kit}, plate ${back.plate})`);
    // the gun bench: walk in
    const p2 = await programs();
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => window.__NH.mode === 'foot' && !(window.__NH.people.seq && window.__NH.people.seq.active), null, { polling: 300, timeout: 120000 });
    await page.evaluate(() => { const g = window.__NH, s = g.bodyshop.shops[0]; g.money = 20000; g.player.place(s.x + 1, g.world.groundAt(s.x + 1, s.z), s.z, 0); });
    await waitFrames(3);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__NH.state === 'bodyshop', null, { polling: 300, timeout: 120000 }).catch(() => {});
    check(await page.evaluate(() => window.__NH.state === 'bodyshop' && window.__NH.bodyshop.mode === 'guns'), 'on foot, E opens the gun bench');
    const gm0 = await page.evaluate(() => window.__NH.money);
    await click('#bsbody button[data-do="fin"][data-k="slide"][data-v="gold"]');
    await click('#bsbody button[data-do="fin"][data-k="furn"][data-v="woodland"]');
    await click('#bsbody button[data-do="fin"][data-k="sight"][data-v="green"]');
    await waitFrames(3);
    await shot('gunbench');
    const fin = await page.evaluate(() => {
        const g = window.__NH, L = g.loadouts[g.who], it = L.inv[L.current];
        const geo = g.weapons.gun.geometry, am = geo.attributes.aMat.array;
        let pat = 0; for (let i = 3; i < am.length; i += 4) if (Math.round(am[i]) % 32 === 23) pat++;
        return { fin: it.att.fin, money: g.money, carMat: !!g.weapons.gun.material.userData.uLook, pat };
    });
    check(fin.fin && fin.fin.slide === 'gold' && fin.fin.furn === 'woodland' && fin.fin.sight === 'green', 'gun finishes kept with the gun');
    check(gm0 - fin.money > 0, `paid $${gm0 - fin.money} for the finishes`);
    check(fin.carMat && fin.pat > 0, `the gun in hand wears them (${fin.pat} patterned vertices)`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 120000 }).catch(() => {});
    // the player holding it
    await page.evaluate(() => { const g = window.__NH, p = g.player, yaw = p.yaw; const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw); const x = p.pos.x + fx * 1.6 + lx * -1.0, z = p.pos.z + fz * 1.6 + lz * -1.0, y = p.pos.y + 1.5; g.debugCam = { x, y, z, yaw: Math.atan2(p.pos.x - x, p.pos.z - z), pitch: Math.atan2(p.pos.y + 1.2 - y, Math.hypot(p.pos.x - x, p.pos.z - z)) }; });
    await page.mouse.move(W / 2, H / 2);
    await page.mouse.down({ button: 'right' });
    await waitFrames(8);
    await shot('gun_in_hand');
    await page.mouse.up({ button: 'right' });
    await page.evaluate(() => { window.__NH.debugCam = null; });
    const p3 = await programs();
    check(p3 === p2, `no shader compiled by the gun bench (programs ${p2} -> ${p3})`);
    check(errors.length === 0, `no console or page errors, no network (${errors.length})`);
} catch (e) {
    console.log('FAIL', e && e.stack || e);
    fails.push(String(e));
}
await browser.close();
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
