// Round 30, shopping (game/shop/): buying with your hands.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/r30shopping.mjs [folder for pictures]
// Walks a whole purchase in a 7-Eleven (or the nearest convenience store that has its room):
//   1. outside: E at the door ring sells nothing, the old menu and the old buy() refuse, money unchanged
//   2. the door: walked up to, the right hand on the handle, pushed open (the door swings), the player inside
//   3. a basket from the stack by the door, if the shop has one
//   4. a shelf: looked at, the hand reaches the shelf and takes the thing (into the hand or the basket)
//   5. the fridge: its glass door opened, a drink taken, the door shut again
//   6. the till: everything onto the counter, scanned (one beep each), paid, the receipt, the bag; money and bag agree
//   7. out of the door: no alarm (it was paid for)
//   8. eating: H, the thing opened, eaten bite by bite (player.consume records with calories), the empty thing binned or dropped
//   9. shoplifting: back in, a thing taken, out of the door: the alarm, a wanted level, "Shoplifting" on the record
//  10. a vending machine, if there is one: coins, the button, the drop, a bend down; into the bag
// Pictures (with a folder): r30shopping_door_*, _shelf_*, _fridge_*, _till_*, _eat_*, _theft. Exit code 0: all held.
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
const W = Number(process.env.NH_W) || 960, H = Number(process.env.NH_H) || 540;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [], fails = [];
page.on('console', (m) => { if (/\[shop\]/.test(m.text())) console.log(m.text()); if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.log('[console]', m.text().slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const frames = () => page.evaluate(() => window.__NH.stats.frames);
const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { polling: 100, timeout: 600000 }); };
const shot = async (name) => { if (!out) return; await page.screenshot({ path: path.join(out, 'r30shopping_' + name + '.png'), timeout: 300000 }); console.log('   shot', name); };
const snap = () => page.evaluate(() => window.__NH.shopping.snapshot());
const until = async (src, secs = 120) => page.waitForFunction(new Function('return (function(){ const g = window.__NH, S = g.shopping; return ' + src + '; })()'), null, { polling: 100, timeout: secs * 1000 }).then(() => true, () => false);
// pictures along an action: one when each of the named steps begins
const shotsAlong = async (prefix, steps, secs = 60) => {
    for (const [i, name] of steps) {
        const ok = await until(`!S.act || S.act.i >= ${i}`, secs);
        if (!ok) break;
        await shot(`${prefix}_${name}`);
    }
};

async function start() {
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 900000 });
    await page.evaluate(() => { const g = window.__NH, s = g.settings; Object.assign(s, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, traffic: 0.2, people: 0.3 }); g.applySettings(); });
    await page.click('#btn-play', { force: true, timeout: 120000, noWaitAfter: true });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 900000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.input.wantLock = false; g.input.releasing = true; if (document.exitPointerLock) document.exitPointerLock(); g.input.clearButtons(); g.hour = 13; });
    await waitFrames(4);
}
const place = (x, z, yaw) => page.evaluate(([x, z, yaw]) => { const g = window.__NH; g.player.place(x, g.world.groundAt(x, z, g.player.pos.y + 3) + 0.05, z, yaw); g.player.vel.set(0, 0, 0); g.rig.yaw = yaw; g.rig.pitch = -0.12; }, [x, z, yaw]);

try {
    await page.goto(pathToFileURL(html).href);
    await start();
    // ---------------------------------------------------------------- a convenience store with its room
    let site = null;
    for (const pred of ['s.chain === "seveneleven"', 's.chain === "wawa"', 's.chain === "cvs"', 's.chain === "walgreens"', 's.chain === "shell"']) {
        const ids = await page.evaluate((src) => window.__NH.stores.sites.filter(new Function('s', 'return ' + src)).map((s) => s.id), pred);
        for (const id of ids.slice(0, 4)) {
            await page.evaluate((id) => {
                const g = window.__NH, s = g.stores.siteById(id);
                if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
                g.player.place(s.x + 3, g.world.groundAt(s.x + 3, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0);
                if (g.police) g.police.wanted = 0;
                window.__site = s;
            }, id);
            await until('!!window.__site.place || !!window.__site.noPlace || (window.__site.tries || 0) >= 6', 240);
            const ok = await page.evaluate(() => !!window.__site.place);
            if (!ok) continue;
            // the building opened and furnished
            await page.evaluate(() => { const g = window.__NH, s = window.__site, d = s.place.door; g.player.place(d.x + d.nx * 2.6, g.world.groundAt(d.x + d.nx * 2.6, d.z + d.nz * 2.6, 500) + 0.05, d.z + d.nz * 2.6, Math.atan2(-d.nx, -d.nz)); });
            const open = await until('(() => { const o = g.interiors.open.get(window.__site.place.id); return !!(o && o.near && o.floors.get(0)); })()', 240);
            if (open) { site = await page.evaluate(() => ({ id: window.__site.id, name: window.__site.name, chain: window.__site.chain, b: window.__site.place.id })); break; }
        }
        if (site) break;
    }
    check(!!site, `a convenience store with its room (${site ? `${site.name}, building ${site.b}` : 'none found'})`);
    if (!site) throw new Error('no store');
    console.log(`   at ${site.name}`);
    await page.evaluate(() => { const g = window.__NH; g.money = 500; g.loadouts[g.who].health = 50; g.progress.bag = {}; window.__eaten = []; g.player.consumeHooks.push((r) => window.__eaten.push(r)); });

    // ---------------------------------------------------------------- 1. nothing is sold outside
    const outside = await page.evaluate(() => {
        const g = window.__NH, s = window.__site, m0 = g.money;
        // on the store's ring at the door, E
        g.player.place(s.x, g.world.groundAt(s.x, s.z, 500) + 0.05, s.z, 0);
        return { m0 };
    });
    await waitFrames(3);
    await page.keyboard.press('KeyE');
    await waitFrames(4);
    const out1 = await page.evaluate((m0) => {
        const g = window.__NH, s = window.__site;
        const buy = g.stores.buy(s.chain, 'water');
        const menu = g.stores.open(s);
        const ins = g.interiors.inside;
        return { panel: g.panel.isOpen, state: g.state, money: g.money, buy, menu, inside: !!ins, bag: g.shopping.bag.count, m0 };
    }, outside.m0);
    if (out1.panel) await page.evaluate(() => window.__NH.panel.close());
    check(!out1.panel && out1.state === 'playing' && out1.money === out1.m0 && !out1.buy && !out1.menu && out1.bag === 0, `outside the shop nothing can be bought: E at the door, the old menu and the old buy() all refuse (panel ${out1.panel}, buy ${out1.buy}, menu ${out1.menu}, money $${out1.m0} -> $${out1.money})`);
    // the phone: no shop app sells anything at once (Uber Eats is a delivery with a courier and a wait)
    const phoneShops = await page.evaluate(() => { const g = window.__NH, r = g.phone && g.phone.rides; return { eats: !!(r && 'order' in r) }; });
    console.log(`   (the phone's food app is a delivery: ${JSON.stringify(phoneShops)})`);

    // ---------------------------------------------------------------- 2. the door
    await page.evaluate(() => { const g = window.__NH, d = window.__site.place.door; const x = d.x + d.nx * 2.4, z = d.z + d.nz * 2.4; g.player.place(x, g.world.groundAt(x, z, 500) + 0.05, z, Math.atan2(-d.nx, -d.nz)); g.rig.yaw = Math.atan2(-d.nx, -d.nz); g.rig.pitch = -0.1; });
    await waitFrames(3);
    const d0 = await page.evaluate(() => { const g = window.__NH, o = g.interiors.open.get(window.__site.place.id), d = o.B.doors[0]; return { open: d.open, kind: d.kind || 'swing' }; });
    await page.keyboard.down('KeyW');
    const doorAct = await until('S.act && S.act.name === "door"', 60);
    await shotsAlong('door', [[1, '1_reach'], [2, '2_push']], 30);
    const d1 = await page.evaluate(() => { const g = window.__NH, o = g.interiors.open.get(window.__site.place.id), d = o.B.doors[0]; return { open: d.open, ik: g.shopping.ikR.w }; });
    const inside = await until('g.interiors.inside && g.interiors.inside.o.id === window.__site.place.id', 60);
    await shot('door_3_through');
    await page.keyboard.up('KeyW');
    const sd = await snap();
    check(d0.kind === 'slide' || (doorAct && sd.stats.doors >= 1), `the door: a hand on the handle and a push (${d0.kind} door, ${sd.stats.doors} door action${sd.stats.doors === 1 ? '' : 's'})`);
    check(inside, `through the door and inside the shop (the door opened to ${d1.open.toFixed(2)})`);
    if (!inside) throw new Error('not inside');

    // ---------------------------------------------------------------- 3..5 the basket, a shelf, the fridge
    const props = await page.evaluate(() => {
        const g = window.__NH, o = g.interiors.open.get(window.__site.place.id), F = o.floors.get(0), P = g.player.pos;
        const by = (u) => F.uses.filter((it) => it.use === u).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)).map((it) => F.uses.indexOf(it));
        return { browse: by('browse'), drinks: by('drinks'), baskets: by('baskets'), till: [...by('buy'), ...by('fuelshop')], vending: by('vending'), keeper: F.actors.some((a) => a.spot && a.spot.role === 'keeper') };
    });
    console.log('   in the room:', JSON.stringify({ shelves: props.browse.length, fridges: props.drinks.length, baskets: props.baskets.length, tills: props.till.length, vending: props.vending.length, keeper: props.keeper }));
    check(props.browse.length > 0 && props.drinks.length > 0 && props.till.length > 0, 'the shop has shelves to take from, a fridge and a till');
    // stand in front of the n-th thing of a use (looked up again each time: the room may have been furnished again), facing it, then E
    // (as Interact would: the handler of its use)
    const use = async (u, n = 0) => { await until('!S.act && !S.choice && !S.browsing', 30); return useNow(u, n); };
    const useNow = (u, n = 0) => page.evaluate(([u, n]) => {
        const g = window.__NH, o = g.interiors.open.get(window.__site.place.id), F = o.floors.get(0);
        const all = F.uses.filter((it) => it.use === u || (u === 'till' && (it.use === 'buy' || it.use === 'fuelshop')));
        const it = all[Math.min(n, all.length - 1)];
        if (!it) return null;
        const fx = Math.sin(it.rot || 0), fz = Math.cos(it.rot || 0);
        const x = it.x + fx * 1.0, z = it.z + fz * 1.0;
        g.player.place(x, it.y + 0.02, z, Math.atan2(-fx, -fz)); g.rig.yaw = Math.atan2(-fx, -fz);
        g.interiors.handlers[it.use].use(it, o);
        return { t: it.t, use: it.use };
    }, [u, n]);
    if (props.baskets.length) {
        await use('baskets');
        await until('!S.act', 30);
        const b = await snap();
        check(b.basket, 'a basket from the stack by the door, in the left hand');
    }
    // a shelf
    const sh = await use('browse');
    await until('S.browsing && !S.act', 30);
    await shot('shelf_1_look');
    await page.keyboard.press('KeyD');
    await waitFrames(2);
    await page.keyboard.press('KeyE');
    await until('S.act && S.act.name === "take"', 20);
    await until('!S.act || S.act.i >= 1', 20); await shot('shelf_2_reach');
    await until('!S.act', 30);
    await shot('shelf_3_taken');
    const s1 = await snap();
    check(s1.cart.length === 1, `from the ${sh.t}: one thing taken (${s1.cart.join(', ')}), ${s1.basket ? 'into the basket' : 'in the hand'}`);
    await page.keyboard.press('KeyX');
    await until('!S.browsing && !S.act', 20);
    // the fridge
    const fr = await use('drinks');
    await until('S.act && S.act.name === "browse"', 20);
    await until('!S.act || S.act.i >= 1', 20); await shot('fridge_1_handle');
    await until('!S.act || S.act.i >= 2', 20); await shot('fridge_2_open');
    await until('S.browsing && !S.act', 30);
    const door = await page.evaluate(() => { const b = window.__NH.shopping.browsing; return b && b.door ? +(b.door.userData.a || 0).toFixed(2) : null; });
    await page.keyboard.press('KeyE');
    await until('S.act && S.act.name === "take"', 20);
    await until('!S.act || S.act.i >= 1', 20); await shot('fridge_3_reach');
    await until('!S.act', 30);
    const s2 = await snap();
    check(s2.cart.length === 2 && (door === null || door > 1.2), `from the ${fr.t}: the glass door swung open (${door} rad) and a drink taken (${s2.cart.join(', ')})`);
    await page.keyboard.press('KeyX');
    await until('!S.browsing && !S.act', 20);
    const shut = await snap();
    check(!shut.browsing, 'the fridge door shut again');

    // ---------------------------------------------------------------- 6. the till
    const m0 = await page.evaluate(() => window.__NH.money);
    const total = await page.evaluate(() => window.__NH.shopping.cartTotal());
    await use('till');
    await until('S.choice && !S.act', 30);
    const ch = await page.evaluate(() => { const c = window.__NH.shopping.choice; return c ? c.items.map((i) => i.label) : []; });
    check(/^Pay/.test(ch[0] || ''), `at the till: "${ch[0]}" first (then ${ch.length - 1} things the keeper makes or does)`);
    await shot('till_1_counter');
    await page.keyboard.press('KeyE');
    await until('S.act && S.act.name === "checkout"', 20);
    const nSteps = await page.evaluate(() => window.__NH.shopping.act.steps.length);
    await until('!S.act || (S.cart.length === 0 && S.stats.scanned >= 1) || S.stats.scanned >= 1', 90); await shot('till_2_scan');
    await until('!S.act || !!S.hold.R', 90); await shot('till_3_pay');
    await until('!S.act || S.paidOk', 90);
    await until('!S.act || S.act.i >= S.act.steps.length - 1', 90); await shot('till_4_bag');
    await until('!S.act', 120);
    const s3 = await snap();
    const m1 = await page.evaluate(() => window.__NH.money);
    check(s3.stats.scanned >= 2 && m0 - m1 === total && s3.bag.length >= 1 && s3.cart.length === 0, `paid at the till: ${s3.stats.scanned} scanned (one beep each), $${m0 - m1} of $${total} paid, in the bag: ${s3.bag.join(', ')} (${nSteps} steps: queue, counter, scan, pay, receipt, bag)`);

    // ---------------------------------------------------------------- 7. out of the door (paid: no alarm)
    const wanted0 = await page.evaluate(() => window.__NH.police.wanted);
    await page.evaluate(() => { const g = window.__NH, d = window.__site.place.door; const x = d.x - d.nx * 2.0, z = d.z - d.nz * 2.0; g.player.place(x, g.player.pos.y, z, Math.atan2(d.nx, d.nz)); g.rig.yaw = Math.atan2(d.nx, d.nz); });
    await page.keyboard.down('KeyW');
    const left = await until('!g.interiors.inside || g.interiors.inside.o.id !== window.__site.place.id', 60);
    await waitFrames(20);
    await page.keyboard.up('KeyW');
    const s4 = await page.evaluate(() => ({ wanted: window.__NH.police.wanted, theft: window.__NH.shopping.lastTheft || null, doors: window.__NH.shopping.stats.doors }));
    check(left && !s4.theft && s4.wanted === wanted0, `out of the door with the paid things: no alarm, no wanted level (doors opened by hand: ${s4.doors})`);

    // ---------------------------------------------------------------- 8. eating
    await page.evaluate(() => { const g = window.__NH, d = window.__site.place.door; const x = d.x + d.nx * 4, z = d.z + d.nz * 4; g.player.place(x, g.world.groundAt(x, z, 500) + 0.05, z, Math.atan2(d.nx, d.nz)); g.rig.yaw = Math.atan2(-d.nx, -d.nz) + 0.6; g.loadouts[g.who].health = 50; });
    await waitFrames(6);
    const bagN = (await snap()).bag.length;
    await page.keyboard.press('KeyH');
    await waitFrames(3);
    if (await page.evaluate(() => !!window.__NH.shopping.choice)) { await shot('eat_0_bag'); await page.keyboard.press('KeyE'); }
    await until('S.act && S.act.name === "eat"', 20);
    await until('!S.act || S.act.i >= 1', 20); await shot('eat_1_out');
    await until('!S.act || S.act.i >= 2', 20); await shot('eat_2_open');
    await until('!S.act || S.mouth > 0.1', 20); await shot('eat_3_bite');
    await until('!S.act', 90);
    await shot('eat_4_done');
    const s5 = await page.evaluate(() => ({ eaten: window.__eaten.slice(), health: window.__NH.loadouts[window.__NH.who].health, bag: window.__NH.shopping.bag.count, st: window.__NH.shopping.stats, litter: window.__NH.shopping.litter.length }));
    const kcal = s5.eaten.reduce((a, r) => a + r.calories, 0), frac = s5.eaten.reduce((a, r) => a + r.fraction, 0);
    check(s5.eaten.length >= 1 && Math.abs(frac - 1) < 0.02 && s5.bag === bagN - 1, `eaten bite by bite: ${s5.eaten.length} bites of ${s5.eaten[0] && s5.eaten[0].name} (${s5.eaten[0] && s5.eaten[0].type}), ${kcal} kcal through player.consume, health 50 -> ${Math.round(s5.health)}`);
    check(s5.st.binned + s5.st.littered >= 1, `the empty thing: ${s5.st.binned ? 'into a bin' : `dropped on the ground (litter left: ${s5.litter})`}`);

    // ---------------------------------------------------------------- 9. shoplifting
    await page.evaluate(() => { const g = window.__NH, d = window.__site.place.door; const x = d.x - d.nx * 1.6, z = d.z - d.nz * 1.6; g.player.place(x, g.interiors.open.get(window.__site.place.id).B.parts[0].g + 0.05, z, 0); });
    await until('g.interiors.inside && g.interiors.inside.o.id === window.__site.place.id', 30);
    await use('browse', 1);
    await until('S.browsing && !S.act', 30);
    await page.keyboard.press('KeyE');
    await until('S.act && S.act.name === "take"', 20);
    await until('!S.act', 30);
    await page.keyboard.press('KeyX');
    await until('!S.browsing && !S.act', 20);
    const before = await page.evaluate(() => ({ money: window.__NH.money, cart: window.__NH.shopping.cart.length }));
    await page.evaluate(() => { const g = window.__NH, d = window.__site.place.door; const x = d.x - d.nx * 1.4, z = d.z - d.nz * 1.4; g.player.place(x, g.player.pos.y, z, Math.atan2(d.nx, d.nz)); g.rig.yaw = Math.atan2(d.nx, d.nz); });
    await page.keyboard.down('KeyW');
    const stole = await until('!!S.lastTheft', 60);
    await page.keyboard.up('KeyW');
    await waitFrames(4);
    await shot('theft');
    const s6 = await page.evaluate(() => { const g = window.__NH, C = g.crimes, rec = C && C.records ? C.records.flat().map((e) => e.type || e[0] || '') : []; return { theft: g.shopping.lastTheft, wanted: g.police.wanted, money: g.money, rec: rec.includes('shoplifting') || JSON.stringify(C && C.records || []).includes('shoplifting') }; });
    check(before.cart >= 1 && stole && s6.wanted >= 1 && s6.money === before.money, `walking out without paying (carried ${before.cart}, alarm ${stole}, money before $${before.money}): the alarm, "${s6.theft && s6.theft.items} thing(s)" taken, wanted level ${s6.wanted}, money unchanged ($${s6.money})${s6.rec ? ', Shoplifting on the record' : ''}`);
    await page.evaluate(() => { const g = window.__NH; g.police.wanted = 0; if (g.police.clear) g.police.clear(); });

    // ---------------------------------------------------------------- 10. a vending machine (if this shop has one)
    if (props.vending.length) {
        await page.evaluate(() => { const g = window.__NH, d = window.__site.place.door; const x = d.x - d.nx * 1.6, z = d.z - d.nz * 1.6; g.player.place(x, g.interiors.open.get(window.__site.place.id).B.parts[0].g + 0.05, z, 0); });
        await until('g.interiors.inside && g.interiors.inside.o.id === window.__site.place.id', 30);
        const b0 = (await snap()).bag.length, mv0 = await page.evaluate(() => window.__NH.money);
        await use('vending');
        await until('S.browsing && !S.act', 30);
        await page.keyboard.press('KeyE');
        await until('S.act && S.act.name === "vend"', 20);
        await until('!S.act || S.act.i >= 3', 30); await shot('vend_1_drop');
        await until('!S.act || S.act.i >= 4', 30); await shot('vend_2_bend');
        await until('!S.act', 30);
        await page.keyboard.press('KeyX');
        const sv = await snap(), mv1 = await page.evaluate(() => window.__NH.money);
        check(sv.bag.length === b0 + 1 && mv1 < mv0, `the vending machine: coins in ($${mv0 - mv1}), the thing dropped, picked up from the tray, into the bag`);
    } else console.log('   (no vending machine in this shop)');

    // ---------------------------------------------------------------- 11. a restaurant: order at the counter, pay, wait, take the food
    let rest = null;
    for (const chain of ['mcdonalds', 'tacobell', 'chickfila', 'starbucks']) {
        const ids = await page.evaluate((c) => window.__NH.stores.sites.filter((s) => s.chain === c).map((s) => s.id), chain);
        for (const id of ids.slice(0, 3)) {
            await page.evaluate((id) => { const g = window.__NH, s = g.stores.siteById(id); g.player.place(s.x + 3, g.world.groundAt(s.x + 3, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0); window.__site = s; }, id);
            await until('!!window.__site.place || !!window.__site.noPlace || (window.__site.tries || 0) >= 6', 240);
            if (!(await page.evaluate(() => !!window.__site.place))) continue;
            await page.evaluate(() => { const g = window.__NH, d = window.__site.place.door; const x = d.x - d.nx * 1.8, z = d.z - d.nz * 1.8; g.player.place(x, g.world.groundAt(d.x + d.nx * 2, d.z + d.nz * 2, 500) + 0.05, z, 0); });
            const ok = await until('(() => { const o = g.interiors.open.get(window.__site.place.id); return !!(o && o.near && o.floors.get(0) && o.floors.get(0).uses.some((it) => it.use === "food")); })()', 240);
            if (ok) { rest = await page.evaluate(() => window.__site.name); break; }
        }
        if (rest) break;
    }
    if (rest) {
        await page.evaluate(() => { const g = window.__NH; g.money = 300; });
        const b0 = (await snap()).bag.length, mr0 = 300;
        await use('food');
        await until('S.choice && !S.act', 30);
        await shot('rest_1_order');
        await page.keyboard.press('KeyE');
        await until('S.cart.length >= 1', 10);
        await page.keyboard.press('KeyE');
        await until('S.act && S.act.name === "checkout"', 20);
        await until('!S.act || S.paidOk', 90);
        await until('!S.act || S.act.i >= S.act.steps.length - 3', 90); await shot('rest_2_wait');
        await until('!S.act || S.act.i >= S.act.steps.length - 1', 90); await shot('rest_3_tray');
        await until('!S.act', 120);
        const sr = await snap(), mr1 = await page.evaluate(() => window.__NH.money);
        check(sr.bag.length === b0 + 1 && mr1 < mr0, `${rest}: ordered at the counter, paid $${mr0 - mr1}, waited, the food taken from the counter (in the bag: ${sr.bag.slice(-1)})`);
    } else console.log('   (no restaurant with its room found)');

    // ---------------------------------------------------------------- what it costs a frame (core/perf.js parts)
    const cost = async (what) => {
        await page.evaluate(() => window.__NH.perf.reset());
        await waitFrames(90);
        const r = await page.evaluate(() => { const s = window.__NH.perf.summary(), f = (n) => s.parts.find((p) => p.name === n) || { avg: 0, max: 0 }; return { shop: f('shopping'), frames: s.frames, p50: s.p50 }; });
        console.log(`   cost ${what}: shopping ${r.shop.avg.toFixed(3)} ms a frame on average (worst ${r.shop.max.toFixed(2)} ms) over ${r.frames} frames; frame p50 ${r.p50.toFixed(1)} ms`);
        return r;
    };
    await page.evaluate(() => { const g = window.__NH; g.player.place(g.player.pos.x + 60, g.world.groundAt(g.player.pos.x + 60, g.player.pos.z, 500) + 0.05, g.player.pos.z, 0); });
    const idleCost = await cost('away from shops');
    check(idleCost.shop.avg < 0.05, `away from shops the shopping system costs next to nothing (${idleCost.shop.avg.toFixed(3)} ms a frame)`);

    // ---------------------------------------------------------------- the frame, and no errors
    const perf = await page.evaluate(() => ({ programs: window.__NH.renderer.info.programs.length }));
    console.log(`   shader programs: ${perf.programs}`);
    check(errors.length === 0, `no page errors (${errors.length})`);
} catch (e) {
    console.log('FAIL', e.message);
    fails.push(e.message);
}
await browser.close();
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall held');
process.exit(fails.length ? 1 : 0);
