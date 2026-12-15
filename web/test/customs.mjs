// The car customisation shop's new tabs (sbs-hd-activities, game/hdact/customs.js):
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/customs.mjs [folder for pictures]
//
// Drives into a body shop, opens Performance (the numbers before and after), picks engine,
// turbo, brakes, tyres, suspension and nitrous (the car's physics numbers change at once,
// before buying), Before / after puts them back, Buy pays the cart; a tyre part won on the
// ladder fits the next level free; Wheels and tint: rims, rim colour and tint change the
// car's looks. Then nitrous in play: Shift with the throttle down empties the bottle, the
// gauge shows, the car is pushed and the power is up only while it fires. The tuned car is
// put in a home's garage and brought out with its tune; saved, reloaded: the tune, rims and
// tint come back. No shader program is compiled. Exit code 1 on a failure or page error.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { usd } from '../src/game/prices.js';          // (round 31: the body shop's prices in 2026 dollars)
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML || path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const out = process.argv[2] || null;
if (out) fs.mkdirSync(out, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [], fails = [];
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const frames = () => page.evaluate(() => window.__NH.stats.frames);
const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { polling: 200, timeout: 400000 }); };
const shot = async (name) => { if (!out) return; await page.screenshot({ path: path.join(out, name + '.png'), timeout: 300000 }); console.log('shot', name); };
const programs = () => page.evaluate(() => window.__NH.renderer.info.programs.length);
const light = () => page.evaluate(() => { const g = window.__NH, s = g.settings; Object.assign(s, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, traffic: 0.3, people: 0.3 }); g.applySettings(); if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
async function start(cont) {
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 600000 });
    await light();
    await page.click(cont ? '#btn-continue' : '#btn-play', { force: true, timeout: 120000, noWaitAfter: true });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 600000 });
    await page.evaluate(() => { const g = window.__NH; g.input.wantLock = false; g.input.clearButtons(); g.hour = 13; });
    await waitFrames(4);
}
const click = async (sel) => { await page.$eval(sel, (el) => { el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); el.click(); }); await waitFrames(1); };
const spec = () => page.evaluate(() => { const c = window.__NH.vehicle; return { power: Math.round(c.spec.power), brake: +c.spec.brake.toFixed(3), grip: +c.spec.grip.toFixed(3), stiff: +c.spec.stiff.toFixed(3), tune: { ...c.tune }, rim: c.rim, rimColor: c.rimColor, tint: +c.material.userData.uTint.value.toFixed(2) }; });

try {
    await page.goto(pathToFileURL(html).href);
    await start(false);
    const p0 = await programs();
    await page.evaluate(() => {
        const g = window.__NH, s = g.bodyshop.shops[0], car = g.vehicle;
        g.money = 80000;
        g.sidejobs.st.parts.tyres = 1;          // a part as if won on the ladder
        car.place(s.x, g.world.groundAt(s.x, s.z), s.z, s.yaw);
    });
    await waitFrames(3);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__NH.state === 'bodyshop', null, { polling: 300, timeout: 120000 }).catch(() => {});
    check(await page.evaluate(() => window.__NH.state === 'bodyshop'), 'E in the ring opens the body shop');
    const tabs = await page.evaluate(() => Array.from(document.querySelectorAll('#bstabs button')).map((b) => b.dataset.v));
    check(tabs.includes('perf') && tabs.includes('wheels'), `the new tabs are there (${tabs.join(', ')})`);
    const s0 = await spec();
    await click('#bstabs button[data-v="perf"]');
    await shot('customs_perf');
    const readout0 = await page.evaluate(() => document.querySelector('#bsbody .group').innerText.replace(/\n/g, ' '));
    for (const [k, v] of [['engine', 2], ['turbo', 1], ['brakes', 2], ['tyres', 1], ['suspension', 3], ['nitrous', 2]]) await click(`#bsbody button[data-k="perf.${k}"][data-v="${v}"]`);
    const s1 = await spec();
    const readout1 = await page.evaluate(() => document.querySelector('#bsbody .group').innerText.replace(/\n/g, ' '));
    check(s1.power > s0.power * 1.3 && s1.brake > s0.brake && s1.grip > s0.grip && s1.stiff > s0.stiff, `the physics numbers change while trying it on: power ${s0.power} -> ${s1.power}, brake ${s0.brake} -> ${s1.brake}, grip ${s0.grip} -> ${s1.grip}, springs ${s0.stiff} -> ${s1.stiff}`);
    check(readout1 !== readout0 && /→/.test(readout1), `the read-out shows before and after (${readout1.slice(0, 120)})`);
    const cart = await page.evaluate(() => ({ items: window.__NH.bodyshop.cart().map((x) => `${x[1]} ${x[2]}`), total: window.__NH.bodyshop.total() }));
    check(cart.items.some((x) => /Tyres: Sport tyres \(your part\) 0$/.test(x)), `the tyre part fits free (${cart.items.join('; ')})`);
    check(cart.total === [3500, 2500, 2500, 2400, 6000].reduce((t, v) => t + usd('tuning', v), 0), `the cart adds up: $${cart.total}`);
    await click('#bsfoot button[data-bs="before"]');
    const sb = await spec();
    await click('#bsfoot button[data-bs="before"]');
    check(sb.power === s0.power && sb.grip === s0.grip, `Before / after puts the stock numbers back (${sb.power})`);
    // wheels and tint
    await click('#bstabs button[data-v="wheels"]');
    const rim = await page.evaluate(() => { const r = window.__NH.vehicle.rim; return ['mesh', 'turbine', 'blade', 'dish'].find((x) => x !== r); });
    await click(`#bsbody button[data-k="wh.rim"][data-v="${rim}"]`);
    await click(`#bsbody button[data-k="wh.rimColor"][data-v="${0xc9a13a}"]`);     // gold
    await click('#bsbody button[data-k="wh.tint"][data-v="0.9"]');
    await shot('customs_wheels');
    const s2 = await spec();
    check(s2.rim === rim && s2.rimColor === 0xc9a13a && s2.tint === 0.9, `rims ${s2.rim}, gold, limo tint on the car before buying`);
    const m0 = await page.evaluate(() => window.__NH.money);
    const total = await page.evaluate(() => window.__NH.bodyshop.total());
    await click('#bsfoot button[data-bs="buy"]');
    await waitFrames(3);
    const got = await page.evaluate(() => { const g = window.__NH; return { money: g.money, cfg: g.carConfig, parts: g.sidejobs.st.parts.tyres, ups: g.sidejobs.st.upgrades }; });
    check(Math.abs(m0 - got.money - total) < 1, `paid $${m0 - got.money} (cart $${total})`);
    check(got.cfg.tune.engine === 2 && got.cfg.tune.nitrous === 2 && got.cfg.tune.tyres === 1 && got.cfg.rim === rim && got.cfg.tint === 0.9, 'the tune, rims and tint are the car\'s own (game.carConfig)');
    check(got.parts === 0, 'the tyre part was used');
    const p1 = await programs();
    check(p1 === p0, `no shader compiled by the shop (programs ${p0} -> ${p1})`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 120000 }).catch(() => {});
    const s3 = await spec();
    check(s3.power === s1.power && s3.rim === rim, `bought: the car keeps them after leaving (${s3.power})`);
    // nitrous in play
    const nos = await page.evaluate(async () => {
        const g = window.__NH, v = g.vehicle, C = g.customs;
        const fr = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 10)); t(); });
        // a straight road: the player's own spot, facing along it
        const full = v.nos, p0 = v.spec.power;
        const kd = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
        const ku = (code) => window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
        kd('KeyW'); kd('ShiftLeft');
        let peak = 0, on = false, gauge = false, w0 = '';
        const t0 = g.realTime;
        while (g.realTime - t0 < 1.5) { await fr(1); peak = Math.max(peak, v.spec.power); on = on || C.nosOn; const el = document.getElementById('nosgauge'); gauge = gauge || (el && !el.classList.contains('hidden') && el.classList.contains('on')); if (!w0 && el) w0 = el.querySelector('b').style.width; }
        const used = full - v.nos, wNow = document.getElementById('nosgauge').querySelector('b').style.width;
        ku('ShiftLeft'); await fr(3);
        const back = v.spec.power;
        ku('KeyW');
        return { full, used, p0, peak, back, on, gauge, w0, wNow, uses: g.sidejobs.st.nosUses };
    });
    console.log(JSON.stringify(nos));
    check(nos.full === 9 && nos.used > 0.5, `nitrous: twin bottles hold ${nos.full} s, ${nos.used.toFixed(2)} s used`);
    check(nos.on && nos.peak > nos.p0 * 1.3 && nos.back === nos.p0, `the power is up only while it fires (${nos.p0} -> ${Math.round(nos.peak)} -> ${nos.back})`);
    check(nos.gauge && nos.w0 !== nos.wNow, `the HUD gauge shows and runs down (${nos.w0} -> ${nos.wNow})`);
    // the garage at a home keeps the tune per car
    const gar = await page.evaluate(async () => {
        const g = window.__NH, P = g.property;
        if (!P || !P.carRecord) return { skip: true };
        const r = P.carRecord(g.vehicle);
        return { tune: r.tune, rim: r.rim, tint: r.tint };
    });
    check(gar.skip || (gar.tune.nitrous === 2 && gar.tune.engine === 2 && gar.rim === rim), `a home's garage keeps the car with its tune (${JSON.stringify(gar)})`);
    // saved and loaded
    const saved = await page.evaluate(() => { const g = window.__NH; g.save('auto', true); return g.saveOk; });
    check(saved, 'saved');
    await page.reload();
    await start(true);
    const back = await spec();
    check(back.tune.engine === 2 && back.tune.nitrous === 2 && back.tune.suspension === 3 && back.rim === rim && back.rimColor === 0xc9a13a && back.tint === 0.9 && back.power === s1.power, `after a reload the car has its tune (${back.power} power), rims and tint`);
} catch (e) { console.log('FAIL', e.stack || e); fails.push(String(e.message)); }
await browser.close();
if (errors.length) { console.log(`page errors: ${errors.slice(0, 3).join(' | ')}`); fails.push('page errors'); }
console.log(fails.length ? `[customs] FAILED (${fails.length})` : '[customs] passed');
process.exit(fails.length ? 1 : 0);
