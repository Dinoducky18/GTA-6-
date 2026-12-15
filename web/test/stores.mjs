// The real stores (game/stores.js, data/chains.js) and the brand clothes shops
// (data/clothing_brands.js):
//   node web/test/stores.mjs [folder for pictures]
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/stores.mjs     (the full build)
// Counts the stores placed by rule (every chain at least once, each with a name on the
// maps and in the phone's Maps list); at a Walmart's door E sells nothing (round 30: buying is
// done inside, web/test/r30shopping.mjs walks it); the till buys food (into the bag) and a
// phone (the phone's look changes); Target's till a cap (to the wardrobe) and the clothing
// aisle; at a Nike store's door E sells nothing, its shoe wall sells trainers (owned and worn);
// the store's room is the chain's; the robbery shops have real names;
// the clothes carry brand names and luxury is expensive; no shader program is compiled.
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
const W = Number(process.env.NH_W) || 960, H = Number(process.env.NH_H) || 540;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [], fails = [];
page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.log('[console]', m.text().slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const frames = () => page.evaluate(() => window.__NH.stats.frames);
const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { polling: 200, timeout: 600000 }); };
const shot = async (name) => { if (!out) return; await waitFrames(3); await page.screenshot({ path: path.join(out, name + '.png'), timeout: 300000 }); console.log('shot', name); };
const programs = () => page.evaluate(() => window.__NH.renderer.info.programs.length);
const click = async (sel) => { const ok = await page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel); if (!ok) console.log('   (no element', sel + ')'); await waitFrames(1); return ok; };
const closePanel = async () => { await page.evaluate(() => { const g = window.__NH; if (g.panel.isOpen) g.panel.close(); }); await waitFrames(2); };

async function start() {
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 900000 });
    await page.evaluate(() => { const g = window.__NH, s = g.settings; Object.assign(s, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, traffic: 0.3, people: 0.3 }); g.applySettings(); });
    await page.click('#btn-play', { force: true, timeout: 120000, noWaitAfter: true });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 900000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.input.wantLock = false; g.input.releasing = true; if (document.exitPointerLock) document.exitPointerLock(); g.input.clearButtons(); g.hour = 13; });
    await waitFrames(4);
}
// on foot in the ring of a site (sys: 'stores' or 'style'), after it has taken its building
const goTo = async (sys, pred) => {
    const s = await page.evaluate(([sys, src]) => {
        const g = window.__NH, s = g[sys].sites.find(new Function('s', 'return ' + src));
        if (!s) return null;
        if (g.mode === 'drive') { const v = g.vehicle; v.vel.set(0, 0, 0); g.exitVehicle(true); }
        g.player.place(s.x + 4, g.world.groundAt(s.x + 4, s.z, 500) + 0.05, s.z, 0);
        g.player.vel.set(0, 0, 0);
        if (g.police) g.police.wanted = 0;
        window.__site = s;
        return { id: s.id, name: s.name, chain: s.chain, store: s.store, county: s.county, district: s.district };
    }, [sys, pred]);
    if (!s) return null;
    await page.waitForFunction(() => window.__NH.mode === 'foot', null, { polling: 200, timeout: 120000 }).catch(() => {});
    await page.waitForFunction(() => { const s = window.__site; return !!s.place || !!s.noPlace || (s.tries || 0) >= 4; }, null, { polling: 300, timeout: 600000 }).catch(() => {});
    for (let k = 0; k < 3; k++) {
        s.inBuilding = await page.evaluate(() => { const g = window.__NH, s = window.__site; g.player.place(s.x, g.world.groundAt(s.x, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0); return !!s.place; });
        await waitFrames(3);
        if (await page.evaluate(() => { const g = window.__NH, s = window.__site, P = g.player.pos; return Math.hypot(P.x - s.x, P.z - s.z) < 1.2; })) break;
    }
    return s;
};
// a look at the front of the store from the pavement across (the camera, no HUD)
const front = async (name) => {
    if (!out) return;
    await page.evaluate(() => {
        const g = window.__NH, s = window.__site, p = s.place, d = p && p.door;
        const nx = d ? d.nx : Math.sin(s.yaw || 0), nz = d ? d.nz : Math.cos(s.yaw || 0), bx = d ? d.x : s.x, bz = d ? d.z : s.z;
        const cx = bx + nx * 14, cz = bz + nz * 14;
        g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + 2.2, z: cz, yaw: Math.atan2(-nx, -nz), pitch: 0.06 };
        const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
    });
    await waitFrames(8);
    await shot(name);
    await page.evaluate(() => { const g = window.__NH; g.debugCam = null; const hud = document.getElementById('hud'); if (hud) hud.style.visibility = ''; });
    await waitFrames(2);
};
const pressE = async (modal) => {
    await page.keyboard.press('KeyE');
    await page.waitForFunction((m) => window.__NH.state === 'modal' && (m === 'style' ? window.__NH.modal === window.__NH.style : window.__NH.panel.isOpen), modal, { polling: 200, timeout: 60000 }).catch(() => {});
    await waitFrames(2);
};
const state = () => page.evaluate(() => { const g = window.__NH, L = g.loadouts[g.who]; return { money: g.money, health: L.health, title: document.getElementById('ipaneltitle').textContent, open: g.panel.isOpen, phone: g.progress.phoneModel || null, model: (document.getElementById('ph-body') || {}).dataset ? document.getElementById('ph-body').dataset.model : '', owned: [...g.style.cur.owned] }; });

try {
    await page.goto(pathToFileURL(html).href);
    await start();
    // ---------------------------------------------------------------- what was placed
    const info = await page.evaluate(() => {
        const g = window.__NH, S = g.stores, c = S.counts();
        const blips = g.blips().filter((b) => /^store_/.test(b.cat));
        const robbery = (g.crimes && g.crimes.places && g.crimes.places.stores || []).map((p) => p.name);
        const clothes = g.style.sites.filter((s) => s.kind === 'clothes').map((s) => s.brand);
        return { c, blips: blips.length, named: blips.every((b) => b.label && b.kind && /[A-Za-z]/.test(b.label)), cats: [...new Set(blips.map((b) => b.cat))], land: S.sites.every((s) => g.world.onLand(s.x, s.z)), robbery, clothes, districts: [...new Set(S.sites.map((s) => s.district))].length, phoneMap: typeof g.phone === 'object' };
    });
    console.log('   stores:', JSON.stringify(info.c.by));
    const want = ['walmart', 'target', 'publix', 'bestbuy', 'apple', 'homedepot', 'autozone', 'cvs', 'walgreens', 'seveneleven', 'wawa', 'mcdonalds', 'chickfila', 'tacobell', 'starbucks'];
    check(want.every((k) => info.c.by[k] >= 1) && info.land, `every chain has a store on the map (${info.c.n} stores of ${info.c.chains} chains in ${info.districts} districts), all on land`);
    check(info.blips === info.c.n && info.named && info.cats.length >= 3, `on the maps: ${info.blips} stores in ${info.cats.length} kinds for the legend, each with its real name`);
    check(info.robbery.length >= 3 && info.robbery.every((n) => /7-Eleven|Wawa|CVS|Walgreens/.test(n)), `the shops to rob carry real names (${[...new Set(info.robbery)].join(', ')})`);
    const brands = ['Target', 'Foot Locker', 'Nike', 'Supreme', 'Gucci', 'Louis Vuitton', 'Carhartt'];
    check(brands.every((b) => info.clothes.includes(b)), `the clothes shops are brand stores (${[...new Set(info.clothes)].join(', ')})`);
    const brandInfo = await page.evaluate(() => {
        const g = window.__NH, st = g.style;
        // luxury is dear, a plain tee is not
        const it = (id) => ({ price: st.priceOf(id) });
        return { af1: it('trainers_white'), gucci: it('tailor_midnight'), j4: it('jordan4_red'), cheap: it('tee_white') };
    });
    check(brandInfo.af1.price === 150 && brandInfo.gucci.price >= 3000 && brandInfo.j4.price >= 200 && brandInfo.cheap.price < 20, `brand prices: Air Force 1 $${brandInfo.af1.price}, Jordan 4 $${brandInfo.j4.price}, a Gucci jacket $${brandInfo.gucci.price}, a plain tee $${brandInfo.cheap.price}`);
    const p0 = await programs();

    // ---------------------------------------------------------------- Walmart: nothing at the door; the till sells food (into the bag) and a phone
    // (round 30, shopping: the door ring sells nothing; what is taken from the shelves is paid for at the till, game/shop/shopping.js;
    // the whole walk through a shop is web/test/r30shopping.mjs. Here the till's own path: stores.buy(chain, item, { till: true }).)
    const wm = await goTo('stores', 's.chain === "walmart" && s.county === 1') || await goTo('stores', 's.chain === "walmart"');
    console.log(`   at ${wm.name} (${wm.inBuilding ? 'in its building' : 'at the door marker'})`);
    await front('stores_walmart_front');
    await page.evaluate(() => { const g = window.__NH; g.money = 5000; g.loadouts[g.who].health = 40; g.progress.bag = {}; });
    await page.keyboard.press('KeyE');
    await waitFrames(4);
    const w0 = await state();
    check(!w0.open && w0.money === 5000, `E at the door of ${wm.name} sells nothing (no menu; walk in)`);
    if (w0.open) await closePanel();
    const refused = await page.evaluate(() => window.__NH.stores.buy('walmart', 'chicken'));
    check(!refused, 'the old buy() without the till refuses');
    const w1 = await page.evaluate(() => { const g = window.__NH, r = g.stores.buy('walmart', 'chicken', { till: true }); return { r, money: g.money, health: g.loadouts[g.who].health, bag: g.shopping.bag.list().map((e) => e.id) }; });
    check(w1.r && w1.money === 5000 - 10 && w1.bag.includes('chicken') && w1.health < 45, `a rotisserie chicken at the till: $${5000 - w1.money}, into the bag (${w1.bag.join(', ')}), eaten later (health still ${Math.round(w1.health)})`);
    await page.evaluate(() => window.__NH.stores.buy('walmart', 'galaxy', { till: true }));
    const w2 = await state();
    check(w2.phone === 'galaxy' && w2.model === 'galaxy' && w2.money === w1.money - 799, `a Samsung Galaxy at the till: the phone's look is the new phone (${w2.model}), $${w1.money - w2.money}`);
    // the counter in the store's room is the store's till (its chain on the building's record)
    const counter = await page.evaluate(() => {
        const g = window.__NH, s = window.__site, I = g.interiors;
        if (!s.place) return { skip: 'no building' };
        const o = I.open.get(s.place.id);
        if (!o) return { skip: 'building not open' };
        return { chain: g.stores.chainOf(o) && g.stores.chainOf(o).id, rec: I.reg.rec(s.place.id).chain, handler: typeof I.handlers.buy.label };
    });
    if (counter.skip) console.log(`   (the counter: ${counter.skip})`);
    else check(counter.chain === 'walmart' && counter.rec === 'walmart' && counter.handler === 'function', `the store's room is Walmart's (its till the shopping one); the building's record says chain "${counter.rec}"`);

    // ---------------------------------------------------------------- Target: a cap to the wardrobe, the clothing aisle
    const tg = await goTo('stores', 's.chain === "target"');
    console.log(`   at ${tg.name} (${tg.inBuilding ? 'in its building' : 'at the door marker'})`);
    await front('stores_target_front');
    const t0 = await state();
    await page.evaluate(() => window.__NH.stores.buy('target', 'cap', { till: true }));
    const t1 = await state();
    check(t1.owned.includes('cap_black') && t1.money === t0.money - 16, `a cap from Target's till hangs in the wardrobe ($${t0.money - t1.money})`);
    await page.evaluate(() => window.__NH.stores.buy('target', 'clothes', { till: true }));
    await waitFrames(3);
    const aisle = await page.evaluate(() => ({ modal: window.__NH.modal === window.__NH.style, title: document.getElementById('sttitle').textContent, items: [...document.querySelectorAll('#stbody button[data-do="item"]')].length }));
    check(aisle.modal && /Target/.test(aisle.title) && aisle.items >= 3, `the clothing aisle opens the clothes screen ("${aisle.title}", ${aisle.items} things on the first shelf)`);
    await shot('stores_target_aisle');
    await click('#stfoot button[data-st="leave"]');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 200, timeout: 60000 }).catch(() => {});

    // ---------------------------------------------------------------- Nike: nothing at the door; the rails inside: trainers, owned and worn
    const nk = await goTo('style', 's.kind === "clothes" && s.store === "nike"');
    console.log(`   at ${nk.name} (${nk.inBuilding ? 'in its building' : 'at the door marker'})`);
    await front('stores_nike_front');
    await page.keyboard.press('KeyE');
    await waitFrames(4);
    const atDoor = await page.evaluate(() => window.__NH.state);
    check(atDoor === 'playing', `E at the door of ${nk.name} sells nothing (the rails are inside)`);
    // (the shoe wall inside: what its rail's handler opens, game/style.js hookInteriors)
    await page.evaluate(() => { const g = window.__NH; g.style.open(window.__site, 'shoes'); });
    await waitFrames(3);
    const n0 = await page.evaluate(() => ({ title: document.getElementById('sttitle').textContent, money: window.__NH.money }));
    await click('#sttabs button[data-v="shoes"]');
    const shelf = await page.evaluate(() => [...document.querySelectorAll('#stbody button[data-do="item"]')].map((b) => b.textContent.trim()));
    check(/^Nike/.test(n0.title) && shelf.length >= 2 && shelf.every((t) => /^(Nike|Jordan)/.test(t)), `${n0.title}: the shoe wall is all Nike and Jordan (${shelf.slice(0, 4).map((t) => t.replace(/\s*\$.*$/, '')).join('; ')})`);
    await click('#stbody button[data-do="item"][data-v="jordan4_red"]');
    await shot('stores_nike_try');
    await click('#stfoot button[data-st="buy"]');
    const n1 = await page.evaluate(() => { const g = window.__NH; return { money: g.money, worn: g.style.cur.worn.shoes, owned: g.style.cur.owned.has('jordan4_red') }; });
    check(n1.owned && n1.worn === 'jordan4_red' && n0.money - n1.money === 275, `Jordan 4 Retro bought at Nike: owned and on ($${n0.money - n1.money})`);
    await click('#stfoot button[data-st="leave"]');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 200, timeout: 60000 }).catch(() => {});

    // ---------------------------------------------------------------- the brand marks (data/logos.js): a shirt on the shelf, a Shell station
    await page.evaluate(() => { window.__SEEDS = { 11: [-4005, -4420], 12: [-5150, -2300], 13: [-2100, -5300], 14: [-4900, -6300], 17: [3915, -5320], 26: [-5500, -4400], 27: [-1400, -8800] }; });
    const logos = await page.evaluate(() => ({ on: window.__NH.settings.logos !== false }));
    if (logos.on && out) {
        await goTo('style', 's.kind === "clothes" && s.store === "nike"');
        await page.evaluate(() => window.__NH.style.open(window.__site));
        await waitFrames(3);
        await click('#sttabs button[data-v="tops"]');
        await click('#stbody button[data-do="item"][data-v="tee_sky"]');
        const marks = await page.evaluate(() => document.querySelectorAll('#stbody button[data-do="item"] img').length);
        check(marks >= 1, `the brand's mark beside each Nike shirt on the shelf (${marks})`);
        await shot('stores_nike_shirt');
        await click('#stfoot button[data-st="leave"]');
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 200, timeout: 60000 }).catch(() => {});
        // a petrol station with a Shell sign: the player in the suburbs in turn, the signs of the chunks round him searched
        let shell = null;
        for (const d of [12, 13, 26, 14, 27, 11, 17]) {
            const p = await page.evaluate((d) => { const g = window.__NH, l = g.world.lotsNear(...window.__SEEDS[d], 900, (x) => x.zone === 'suburb' || x.zone === 'centre', 1)[0]; if (!l) return null; g.player.place(l.x, g.world.groundAt(l.x, l.z, 500) + 0.05, l.z, 0); g.player.vel.set(0, 0, 0); return { x: l.x, z: l.z }; }, d);
            if (!p) continue;
            await waitFrames(40);
            shell = await page.evaluate((p) => window.__NH.stores.signsNear(p.x, p.z, 2500).find((s) => s.name === 'SHELL') || null, p);
            if (shell) { await page.evaluate((sg) => { const g = window.__NH; g.player.place(sg.x, g.world.groundAt(sg.x, sg.z, 500) + 0.05, sg.z + 20, 0); }, shell); await waitFrames(20); break; }
        }
        if (shell) {
            await page.evaluate((sg) => { const g = window.__NH, fx = Math.sin(sg.rot), fz = Math.cos(sg.rot), cx = sg.x - fx * 13, cz = sg.z - fz * 13; g.debugCam = { x: cx, y: Math.max(g.world.groundAt(cx, cz) + 2.5, sg.y - 2), z: cz, yaw: Math.atan2(fx, fz), pitch: 0.12 }; const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, shell);
            await waitFrames(10);
            await shot('stores_shell_station');
            await page.evaluate(() => { const g = window.__NH; g.debugCam = null; const hud = document.getElementById('hud'); if (hud) hud.style.visibility = ''; });
        } else console.log('   (no Shell station among the petrol lots tried)');
    }

    // ---------------------------------------------------------------- the names: the map, the street, the phone
    const names = await page.evaluate(() => {
        const g = window.__NH, P = g.playerPos();
        return { district: g.world.districtName(P.x, P.z), county: g.world.countyName(P.x, P.z), street: g.nav.streetAt(P.x, P.z), hud: (document.getElementById('district') || {}).textContent || '' };
    });
    console.log(`   where: ${names.hud} (${names.county})`);
    check(!/Port Meridian|Meridian County|Old Quarter|Downtown Core|Brightwater|Cedar Fork/.test(JSON.stringify(names)), 'the HUD, the district, the county and the street have Miami names');
    const p1 = await programs();
    check(p1 === p0, `no shader program compiled by the stores (${p0} -> ${p1})`);
    check(errors.length === 0, `no page errors (${errors.length})`);
} catch (e) {
    console.log('FAIL', e.message.split('\n')[0]);
    fails.push(e.message);
}
await browser.close();
console.log(fails.length ? `${fails.length} failed` : 'all checks passed');
process.exit(fails.length ? 1 : 0);
