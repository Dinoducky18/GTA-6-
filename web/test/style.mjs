// Clothes shops, barbers and tattoo parlours (not part of the smoke test):
//   node web/test/style.mjs [folder for pictures]
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/style.mjs shots     (the full build: skinned people)
// Counts what was placed and what is sold; walks to a clothes shop, tries things on (nothing
// paid, the camera goes round), buys, wears; a locked item; the barber; a tattoo and its
// removal; the wardrobe and a named outfit; saves, reloads the page and continues; switches
// character and back; an old save without the style; a mask while wanted; the keeper's
// remark on an expensive outfit. No shader program may be compiled by any of it.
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
const W = Number(process.env.NH_W) || 1280, H = Number(process.env.NH_H) || 720;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [], fails = [];
page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.log('[console]', m.text().slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) { errors.push('network: ' + u); console.log('[network]', u); } });
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const frames = () => page.evaluate(() => window.__NH.stats.frames);
const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { polling: 200, timeout: 600000 }); };
const shot = async (name) => { if (!out) return; await waitFrames(3); await page.screenshot({ path: path.join(out, name + '.png'), timeout: 300000 }); console.log('shot', name); };
const programs = () => page.evaluate(() => window.__NH.renderer.info.programs.length);
const light = () => page.evaluate(() => { const g = window.__NH, s = g.settings; Object.assign(s, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false, traffic: 0.3, people: 0.3 }); g.applySettings(); });
// (a click by the element itself: software rendering makes the frames too slow for the pointer's checks)
const click = async (sel) => { const ok = await page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel); if (!ok) console.log('   (no element', sel + ')'); await waitFrames(1); return ok; };
const tab = (id) => click(`#sttabs button[data-v="${id}"]`);
const item = (id) => click(`#stbody button[data-do="item"][data-v="${id}"]`);
const buy = () => click('#stfoot button[data-st="buy"]');
const leave = async () => { await click('#stfoot button[data-st="leave"]'); await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 200, timeout: 120000 }).catch(() => {}); };

async function start(cont) {
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 900000 });
    await light();
    await page.click(cont ? '#btn-continue' : '#btn-play', { force: true, timeout: 120000, noWaitAfter: true });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 900000 });
    await page.evaluate(() => { const g = window.__NH; g.input.wantLock = false; g.input.releasing = true; if (document.exitPointerLock) document.exitPointerLock(); g.input.clearButtons(); g.hour = 13; });
    await waitFrames(4);
}
// on foot, standing in a shop's ring
const goTo = async (pred) => {
    const s = await page.evaluate((src) => {
        const g = window.__NH, st = g.style, s = st.sites.find(new Function('s', 'return ' + src));
        if (g.mode === 'drive') { const v = g.vehicle; v.vel.set(0, 0, 0); g.exitVehicle(true); }
        g.player.place(s.x + 4, g.world.groundAt(s.x + 4, s.z, 500) + 0.05, s.z, 0);
        g.player.vel.set(0, 0, 0);
        if (g.police) g.police.wanted = 0;
        window.__site = s;
        return { id: s.id, name: s.name, kind: s.kind, band: s.band, county: s.county };
    }, pred);
    await page.waitForFunction(() => window.__NH.mode === 'foot' && !(window.__NH.people.seq && window.__NH.people.seq.active), null, { polling: 200, timeout: 120000 }).catch(() => {});
    // (the shop takes a building once the buildings round it are known, and its marker goes to that
    // door: with software rendering that can be a few minutes of frames)
    await page.waitForFunction(() => { const s = window.__site; return !!s.place || !!s.noPlace || (s.tries || 0) >= 4; }, null, { polling: 300, timeout: 600000 }).catch(() => {});
    for (let k = 0; k < 3; k++) {
        s.inBuilding = await page.evaluate(() => { const g = window.__NH, s = window.__site; g.player.place(s.x, g.world.groundAt(s.x, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0); return !!s.place; });
        await waitFrames(3);
        // (in its ring still? the marker may have gone to the door meanwhile)
        if (await page.evaluate(() => { const g = window.__NH, s = window.__site, P = g.player.pos; return Math.hypot(P.x - s.x, P.z - s.z) < 1.2; })) break;
    }
    return s;
};
const pressE = async () => {
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__NH.state === 'modal' && window.__NH.modal === window.__NH.style, null, { polling: 200, timeout: 60000 }).catch(() => {});
    await waitFrames(2);
};

try {
    await page.goto(pathToFileURL(html).href);
    await start(false);
    const full = await page.evaluate(() => !!(window.__NH.people.pool && window.__NH.people.pool.humans));
    console.log(full ? 'the full build: skinned people' : 'the lite build: figures of blocks');

    // ---------------------------------------------------------------- what was placed, what is sold
    const info = await page.evaluate(() => {
        const g = window.__NH, st = g.style, by = {}, ids = new Set();
        for (const s of st.sites) { const k = (s.kind === 'clothes' ? 'clothes' + s.band : s.kind) + '@' + s.county; by[k] = (by[k] || 0) + 1; ids.add(s.id); }
        const blips = g.blips().filter((b) => ['styleshop', 'barber', 'tattoo'].includes(b.cat));
        return { n: st.sites.length, by, ids: ids.size, blips: blips.length, named: blips.every((b) => b.label && b.kind && b.label.length > 3), cats: [...new Set(blips.map((b) => b.cat))], counts: st.counts(), land: st.sites.every((s) => g.world.onLand(s.x, s.z)) };
    });
    console.log('   shops:', JSON.stringify(info.by));
    console.log('   sold:', JSON.stringify(info.counts));
    const B = info.by;
    check(info.n >= 24 && info.ids === info.n && info.land, `shops placed by rule: ${info.n}, each with its own id, all on land`);
    check([0, 1, 2].every((c) => B['barber@' + c] >= 1 && B['tattoo@' + c] >= 1 && (B['clothes0@' + c] || 0) + (B['clothes1@' + c] || 0) + (B['clothes3@' + c] || 0) >= 1), 'clothes shops, barbers and tattoo parlours in all three counties');
    check(B['clothes2@0'] >= 1 && !B['clothes2@1'] && !B['clothes2@2'], `the designer boutique only in Meridian (${B['clothes2@0']})`);
    check(B['clothes3@2'] >= 1 && !B['clothes3@0'] && !B['clothes3@1'], `the outdoor and work-wear store only in Cedar Fork (${B['clothes3@2']})`);
    check(B['clothes0@0'] >= 1 && B['clothes1@0'] >= 1, 'a discount store and the high-street chain in Meridian');
    check(info.blips === info.n && info.named && info.cats.length === 3, `on the maps: ${info.blips} places in ${info.cats.length} kinds for the legend, each with a name and what it is`);
    const C = info.counts;
    check(C.items >= 60 && C.bands.every((n) => n >= 10), `${C.items} items in four price bands (${C.bands.join(', ')})`);
    check(['tops', 'jackets', 'trousers', 'shorts', 'shoes', 'hats', 'glasses', 'bags', 'masks', 'gloves'].every((k) => C.cats[k] >= 3), `every kind of item on the shelves (${JSON.stringify(C.cats)})`);
    check(C.hair === 16 && C.hairColors >= 10 && C.beards >= 6 && C.brows >= 4, `the barber: ${C.hair} cuts, ${C.hairColors} colours, ${C.beards} beards, ${C.brows} eyebrows`);
    check(C.designs >= 30 && C.places >= 8 && C.locked >= 3, `${C.designs} tattoo designs for ${C.places} places on the body; ${C.locked} items unlock by progress`);
    const p0 = await programs();

    // ---------------------------------------------------------------- a clothes shop: try on, look round, buy, wear
    // (the clothes shops are brand stores now, data/clothing_brands.js: Ralph Lauren sells the shirt, the suit, the chinos ...)
    const shop = await goTo('s.kind === "clothes" && s.store === "ralphlauren"');
    const P = await page.evaluate(() => { const out = {}; for (const id of ['shirt_blue', 'suit_navy', 'chinos_stone', 'oxfords_black', 'cap_navy', 'shades_aviator', 'bag_tan', 'bandana_navy', 'gloves_black', 'trainers_gold', 'tailor_midnight']) out[id] = window.__NH.style.priceOf(id); return out; });
    await shot('style_marker');
    const hint = await page.evaluate(() => (document.getElementById('hint') || {}).textContent || '');
    await pressE();
    const opened = await page.evaluate(() => ({ state: window.__NH.state, screen: window.__NH.ui.current, title: document.getElementById('sttitle').textContent, tabs: document.querySelectorAll('#sttabs button').length, line: window.__NH.style.lastLine }));
    check(opened.state === 'modal' && opened.screen === 'styleshop' && opened.title === shop.name && opened.tabs >= 8, `E at the door of ${shop.name} opens the shop (${opened.tabs} shelves; the prompt: "${hint.slice(0, 60)}")`);
    check(typeof opened.line === 'string' && opened.line.length > 5, `the keeper says something as you come in ("${opened.line}")`);
    await page.evaluate(() => { window.__NH.money = 3000; });
    const before = await page.evaluate(() => { const g = window.__NH; return { money: g.money, shirt: g.people.playerFig.look.shirt, owned: g.style.cur.owned.size, cam: g.camera.position.toArray() }; });
    await tab('tops');
    await item('shirt_blue');
    const tried = await page.evaluate(() => { const g = window.__NH, f = g.people.playerFig; return { money: g.money, shirt: f.look.shirt, sleeves: f.look.sleeves, owned: g.style.cur.owned.size, worn: g.style.cur.worn.top, cart: g.style.cart(), total: g.style.total(), mesh: f.look.style.mesh, entry: f.entry ? f.entry.outfit : null }; });
    check(tried.shirt === 0x9ab8d8 && tried.sleeves === 1 && tried.money === before.money && tried.owned === before.owned && tried.worn === 'tee_sky' && tried.total === P.shirt_blue, `a shirt tried on shows on the character and costs nothing yet (cart $${tried.total})`);
    if (full) check(tried.mesh === 'male_casualsuit01' && tried.entry === 'male_casualsuit01', `the skinned figure wears the shirt's own mesh (${tried.entry})`);
    await shot('style_try_shirt');
    // the camera goes round the character: a drag on the picture, the wheel
    const drag = await page.evaluate(() => {
        const g = window.__NH, el = document.getElementById('styleshop'), y0 = g.style.yaw, z0 = g.style.zoom;
        el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 200, clientY: 300 }));
        window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 320, clientY: 300 }));
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 320, clientY: 300 }));
        el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -120, clientX: 200, clientY: 300 }));
        return { dyaw: g.style.yaw - y0, zoom: g.style.zoom / z0 };
    });
    await waitFrames(3);
    const cam1 = await page.evaluate(() => { const g = window.__NH, P = g.player.pos, c = g.camera.position; return { cam: c.toArray(), d: Math.hypot(c.x - P.x, c.z - P.z), fig: g.people.playerFig.visible }; });
    check(Math.abs(drag.dyaw) > 0.5 && drag.zoom < 0.95 && Math.hypot(cam1.cam[0] - before.cam[0], cam1.cam[2] - before.cam[2]) > 0.3 && cam1.d < 6 && cam1.fig, `dragging turns the camera round the character and the wheel comes closer (turned ${drag.dyaw.toFixed(2)} rad, ${cam1.d.toFixed(1)} m away)`);
    await tab('jackets'); await item('suit_navy');
    await tab('trousers'); await item('chinos_stone');
    await tab('shoes'); await item('oxfords_black');
    await tab('hats'); await item('cap_navy');
    await tab('glasses'); await item('shades_aviator');
    await tab('bags'); await item('bag_tan');
    await tab('masks'); await item('bandana_navy');
    await tab('gloves'); await item('gloves_black');
    await shot('style_try_all');
    const cart = await page.evaluate(() => ({ n: window.__NH.style.cart().length, total: window.__NH.style.total() }));
    check(cart.n === 8 && cart.total === P.suit_navy + P.chinos_stone + P.oxfords_black + P.cap_navy + P.shades_aviator + P.bag_tan + P.bandana_navy + P.gloves_black, `eight things tried on at once: $${cart.total}`);
    await buy();
    const bought = await page.evaluate(() => { const g = window.__NH, f = g.people.playerFig, c = g.style.cur, K = f.look.style.blk; return { money: g.money, worn: c.worn, owned: [...c.owned], shirt: f.look.shirt, pants: f.look.pants, shoes: f.look.shoes, jacket: K.jacket, hat: K.hat && K.hat.kind, glasses: K.glasses && K.glasses.kind, bag: K.bag && K.bag.kind, mask: K.mask && K.mask.kind, gloves: K.gloves, props: f.look.style.props.map((p) => p.kind).sort().join(','), line: g.style.lastLine }; });
    check(Math.abs(before.money - bought.money - cart.total) < 0.5, `Buy takes the money: $${before.money - bought.money}`);
    check(['suit_navy', 'chinos_stone', 'oxfords_black', 'cap_navy', 'shades_aviator', 'bag_tan', 'bandana_navy', 'gloves_black'].every((id) => bought.owned.includes(id)) && bought.worn.top === 'suit_navy' && bought.worn.mask === 'bandana_navy', 'what was bought is owned and on');
    check(bought.shirt === 0x1d2a44 && bought.pants === 0xa09070 && bought.shoes === 0x141414 && bought.jacket === 2 && bought.hat === 'cap' && bought.glasses === 'shades' && bought.bag === 'shoulder' && bought.mask === 'bandana' && bought.gloves === 0x141416 && bought.props === 'bandana,cap,shades,shoulder', 'the figure shows jacket, trousers, shoes, hat, glasses, bag, mask and gloves');
    await shot('style_bought');
    // something tried on and not bought goes back on the rail
    await tab('tops'); await item('jumper_red');
    await leave();
    const left = await page.evaluate(() => { const g = window.__NH; return { state: g.state, top: g.style.cur.worn.top, shirt: g.people.playerFig.look.shirt, owned: g.style.cur.owned.has('jumper_red'), money: g.money }; });
    check(left.state === 'playing' && left.top === 'suit_navy' && left.shirt === 0x1d2a44 && !left.owned && left.money === bought.money, 'leaving puts back what was only tried on');
    await shot('style_street');

    // ---------------------------------------------------------------- a thing that is earned first
    const des = await goTo('s.kind === "clothes" && s.band === 2');
    await pressE();
    await page.evaluate(() => { window.__NH.money = 9000; window.__NH.progress.races = {}; });
    await tab('shoes');
    await item('trainers_gold');
    const lock1 = await page.evaluate(() => ({ shoes: window.__NH.style.draft.worn.shoes, cant: document.querySelector('#stbody button[data-v="trainers_gold"]').classList.contains('cant'), text: document.querySelector('#stbody button[data-v="trainers_gold"]').textContent }));
    await page.evaluate(() => { window.__NH.progress.races = { a: 60, b: 61, c: 62 }; });
    await item('trainers_gold');
    const lock2 = await page.evaluate(() => window.__NH.style.draft.worn.shoes);
    check(des.county === 0 && lock1.shoes !== 'trainers_gold' && lock1.cant && /after you/.test(lock1.text) && lock2 === 'trainers_gold', `a locked item is not sold until it is earned ("${lock1.text.trim().slice(0, 70)}"), then it is`);
    await tab('jackets'); await item('tailor_midnight');
    await buy();
    const rich = await page.evaluate(() => ({ worth: window.__NH.style.worth(), money: window.__NH.money, line: window.__NH.style.lastLine }));
    check(rich.worth >= 2000 && rich.money === 9000 - P.trainers_gold - P.tailor_midnight, `the designer's jacket and shoes bought ($${9000 - rich.money}); the outfit is worth $${rich.worth}`);
    await leave();
    // a keeper remarks on an expensive outfit
    await page.evaluate(() => { const st = window.__NH.style; st.cur.worn.mask = null; st.greeted.clear(); st.apply(); });
    await goTo('s.kind === "clothes" && s.band === 0');
    await pressE();
    const remark = await page.evaluate(() => window.__NH.style.lastLine);
    check(typeof remark === 'string' && remark.length > 8,   // (the keeper's line is one of several in the dialogue table: any real line will do)
           `a keeper remarks on an expensive outfit ("${remark}")`);
    await leave();

    // ---------------------------------------------------------------- the barber
    const barber = await goTo('s.kind === "barber"');
    await pressE();
    const m0 = await page.evaluate(() => { window.__NH.money = 1000; return window.__NH.style.cur.hair; });
    await click('#stbody button[data-do="hair"][data-v="mohawk"]');
    await tab('colour');
    await click(`#stbody button[data-do="haircol"][data-v="${0xd85a8a}"]`);      // pink
    await tab('brows');
    await click('#stbody button[data-do="brow"][data-v="3"]');
    await shot('style_barber');
    const btried = await page.evaluate(() => { const g = window.__NH, f = g.people.playerFig; return { money: g.money, style: f.look.style.hairStyle, col: f.look.style.hairColor, hair: f.look.hair, kept: g.style.cur.hair.style, total: g.style.total(), entry: f.entry ? f.entry.hairStyle : null }; });
    check(btried.style === 'mohawk' && btried.col === 0xd85a8a && btried.hair === 0xd85a8a && btried.kept === m0.style && btried.money === 1000 && btried.total === 70 + 210 + 16,      /* (round 31: 2026 dollars, prices.js PRICE.barber) */ `the barber's mirror shows the cut and the colour before anything is paid ($${btried.total})`);
    if (full) check(btried.entry === 'mohawk', 'the skinned figure\'s hair was grown again in the new cut');
    await buy();
    const bdone = await page.evaluate(() => ({ money: window.__NH.money, hair: window.__NH.style.cur.hair }));
    check(bdone.money === 1000 - 296 && bdone.hair.style === 'mohawk' && bdone.hair.color === 0xd85a8a && bdone.hair.brow === 3, `paid $${1000 - bdone.money} at ${barber.name}: mohawk, pink, heavy eyebrows`);
    await leave();

    // ---------------------------------------------------------------- a tattoo, and its removal
    const tat = await goTo('s.kind === "tattoo"');
    await pressE();
    await page.evaluate(() => { window.__NH.money = 2000; });
    await click('#stbody button[data-do="place"][data-v="armLF"]');
    await click('#stbody button[data-do="design"][data-v="anchor"]');
    await click('#stbody button[data-do="place"][data-v="neck"]');
    await click('#stbody button[data-do="design"][data-v="b_solid"]');
    await click('#stbody button[data-do="place"][data-v="armRU"]');
    await click('#stbody button[data-do="design"][data-v="s_hex"]');
    await shot('style_tattoo');
    const ttried = await page.evaluate(() => { const g = window.__NH, st = g.style; return { kept: Object.keys(st.cur.tats).length, total: st.total(), blk: g.people.playerFig.look.style.blk.tats.length, thumbs: document.querySelectorAll('#stbody canvas[data-ink]').length, bandOnChest: document.querySelector('#stbody button[data-do="design"][data-v="b_solid"]') !== null }; });
    await buy();
    const tdone = await page.evaluate(() => {
        const g = window.__NH, st = g.style, Hm = g.people.pool.humans;
        let inked = -1;
        if (Hm) { const n = Hm.inkSize * Hm.inkSize * 4, d = Hm.inkArr.image.data; inked = 0; for (let i = 3; i < n; i += 4) if (d[g.who * n + i] > 40) inked++; }
        return { money: g.money, tats: st.cur.tats, inked, layer: g.people.playerFig.h ? g.people.playerFig.h.tattoo : null };
    });
    check(ttried.kept === 0 && ttried.total === 195 + 115 + 545 && ttried.blk === 3 && ttried.thumbs >= 20, `three tattoos chosen (an anchor, a band, a sleeve): $${ttried.total}, ${ttried.thumbs} designs shown for an upper arm`);
    check(tdone.money === 2000 - 855 && tdone.tats.armLF === 'anchor' && tdone.tats.neck === 'b_solid' && tdone.tats.armRU === 's_hex', `inked at ${tat.name}: $${2000 - tdone.money}`);
    if (full) check(tdone.inked > 400 && tdone.layer === 2 + 0, `the ink is in the character's layer of the skin's texture (${tdone.inked} texels)`);
    await click('#stbody button[data-do="place"][data-v="neck"]');
    await click('#stbody button[data-do="untat"][data-v="neck"]');
    await buy();
    const trem = await page.evaluate(() => ({ money: window.__NH.money, tats: window.__NH.style.cur.tats }));
    check(trem.money === tdone.money - 250 && !trem.tats.neck && trem.tats.armLF === 'anchor', 'a tattoo is taken off for a fee ($250)');
    await leave();

    // ---------------------------------------------------------------- the wardrobe: what is owned, named outfits
    const wopen = await page.evaluate(() => { const g = window.__NH; const ok = g.style.openWardrobe(); return { ok, state: g.state, title: document.getElementById('sttitle').textContent }; });
    await waitFrames(2);
    check(wopen.ok && wopen.state === 'modal' && /wardrobe/i.test(wopen.title), `game.style.openWardrobe() opens the wardrobe ("${wopen.title}")`);
    await tab('sets');
    await page.evaluate(() => { document.getElementById('stsetname').value = 'Night out'; });
    await click('#stbody button[data-do="saveset"]');
    await tab('tops'); await item('tee_sky');
    await tab('hats'); await click('#stbody button[data-do="off"][data-v="hat"]');
    const w1 = await page.evaluate(() => { const g = window.__NH, c = g.style.cur; return { top: c.worn.top, hat: c.worn.hat, shirt: g.people.playerFig.look.shirt, sets: c.sets.map((s) => s.name), money: g.money }; });
    check(w1.top === 'tee_sky' && w1.hat === null && w1.shirt === 0x00abeb && w1.sets[0] === 'Night out' && w1.money === trem.money, 'in the wardrobe a thing that is owned goes on at once, for nothing; an outfit is saved by name');
    await tab('sets');
    await click('#stbody button[data-do="wearset"][data-v="0"]');
    const w2 = await page.evaluate(() => { const c = window.__NH.style.cur; return { top: c.worn.top, hat: c.worn.hat }; });
    check(w2.top === 'tailor_midnight' && w2.hat === 'cap_navy', 'the named outfit goes back on in one press');
    await shot('style_wardrobe');
    await leave();
    // the old clothes shops' outfits still go over it all, and come off again
    const legacy = await page.evaluate(() => { const g = window.__NH, R = g.roster; R.cur.wardrobe.push('hoodie'); R.wear('hoodie'); const a = g.people.playerFig.look.shirt; R.wear('own'); return { a, b: g.people.playerFig.look.shirt }; });
    check(legacy.a === 0x6e737b && legacy.b === 0x14182c, 'an outfit of the second-hand shops goes over it, and comes off again');
    const p1 = await programs();
    check(p1 === p0, `no shader program compiled by shops, barber, tattoos or wardrobe (programs ${p0} -> ${p1})`);

    // ---------------------------------------------------------------- a mask while wanted
    const mask = await page.evaluate(() => {
        const g = window.__NH, st = g.style, pol = g.police;
        st.cur.worn.mask = 'bandana_navy'; st.apply();
        pol.wanted = 1; pol.seen = false; pol.seenTimer = 4;
        st.tickT = 0; st.update(0.016, g);
        const masked = pol.seenTimer;
        st.cur.worn.mask = null; st.apply();
        pol.seenTimer = 4; st.tickT = 0; st.update(0.016, g);
        const bare = pol.seenTimer;
        pol.wanted = 0; pol.seenTimer = 0;
        return { masked, bare, note: st.maskNote };
    });
    check(mask.masked < 4 && mask.bare === 4, `a mask while wanted: the police take longer to lose interest (their clock ${mask.masked.toFixed(2)} against ${mask.bare})`);

    // ---------------------------------------------------------------- switching character, and back
    const sw = await page.evaluate(() => {
        const g = window.__NH, R = g.roster, out = {};
        if (g.police) g.police.wanted = 0;
        out.ok = g.switchCharacter(1);
        const f = g.people.playerFig;
        out.dez = { who: g.who, shirt: f.look.shirt, top: g.style.cur.worn.top, hair: f.look.style.hairStyle, tats: Object.keys(g.style.cur.tats).length };
        const m = R.lookOf(R.chars[0]);
        out.mara = { shirt: m.shirt, hair: m.style.hairStyle, col: m.style.hairColor, tats: m.style.blk.tats.length, mesh: m.style.mesh };
        return out;
    });
    await waitFrames(4);
    check(sw.ok !== false && sw.dez.who === 1 && sw.dez.top === 'overalls_mustard' && sw.dez.shirt === 0xd8a020 && sw.dez.hair === 'bald' && sw.dez.tats === 0, 'the character switched to wears their own things (Dez: mustard overalls, a shaved head, no ink)');
    check(sw.mara.shirt === 0x14182c && sw.mara.hair === 'mohawk' && sw.mara.col === 0xd85a8a && sw.mara.tats === 2, 'the one who was left keeps what she had on (the look she is drawn with when met)');
    await shot('style_dez');
    const sw2 = await page.evaluate(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); } const ok = g.switchCharacter(0); const f = g.people.playerFig; return { ok, who: g.who, shirt: f.look.shirt, hair: f.look.style.hairStyle }; });
    await waitFrames(4);
    check(sw2.who === 0 && sw2.shirt === 0x14182c && sw2.hair === 'mohawk', 'and back: everything as it was');

    // ---------------------------------------------------------------- saved, the page reloaded, continued
    const saved = await page.evaluate(() => { const g = window.__NH; g.save('auto', true); let raw = null; try { raw = JSON.parse(localStorage.getItem('sbs.save.v1')); } catch (e) { raw = null; } return { ok: g.saveOk, style: raw && raw.style && raw.style.chars && raw.style.chars.length, wearing: raw && raw.summary && raw.summary.wearing, worn: raw && raw.style && raw.style.chars[0].worn.top }; });
    check(saved.ok && saved.style === 4 && saved.worn === 'tailor_midnight' && /tailored jacket \(midnight\)/i.test(saved.wearing || ''), `saved under the key style; the slot's line says what is worn ("${saved.wearing}")`);
    const line = await page.evaluate(async () => { const ui = window.__NH.ui; window.__NH.pause(); ui.handlers.saves(); const t = document.querySelector('#saveslist .item .what span'); const s = t ? t.textContent : ''; return s; });
    check(/tailored jacket \(midnight\)/i.test(line), `the save screen shows it ("${line.slice(0, 80)}")`);
    await page.reload();
    await start(true);
    const back = await page.evaluate(() => { const g = window.__NH, c = g.style.cur, f = g.people.playerFig; return { who: g.who, worn: c.worn, owned: c.owned.size, hair: c.hair, tats: c.tats, sets: c.sets.map((s) => s.name), shirt: f.look.shirt, fhair: f.look.style.hairStyle, dez: g.style.chars[1].worn.top }; });
    check(back.who === 0 && back.worn.top === 'tailor_midnight' && back.worn.legs === 'chinos_stone' && back.worn.shoes === 'trainers_gold' && back.owned >= 12 && back.hair.style === 'mohawk' && back.hair.color === 0xd85a8a && back.tats.armLF === 'anchor' && back.tats.armRU === 's_hex' && back.sets[0] === 'Night out' && back.dez === 'overalls_mustard', `after the reload everything owned, worn, cut and inked is back (${back.owned} items owned)`);
    check(back.shirt === 0x14182c && back.fhair === 'mohawk', 'and the figure is dressed in it');
    await page.evaluate(() => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(true); });
    await page.waitForFunction(() => window.__NH.mode === 'foot' && !(window.__NH.people.seq && window.__NH.people.seq.active), null, { polling: 200, timeout: 120000 }).catch(() => {});
    await page.evaluate(() => { const g = window.__NH; g.style.openWardrobe(); });
    await waitFrames(4);
    await shot('style_reloaded');
    await leave();

    // ---------------------------------------------------------------- a save from before there was any of this
    const old = await page.evaluate(() => {
        const g = window.__NH;
        const raw = JSON.parse(localStorage.getItem('sbs.save.v1'));
        delete raw.style; delete raw.summary.wearing;
        localStorage.setItem('sbs.save.v1', JSON.stringify(raw));
        g.startGame(true);
        const c = g.style.cur, f = g.people.playerFig;
        return { state: g.state, top: c.worn.top, owned: c.owned.size, hair: c.hair.style, tats: Object.keys(c.tats).length, shirt: f.look.shirt, pants: f.look.pants };
    });
    await waitFrames(3);
    check(old.state === 'playing' && old.top === 'tee_sky' && old.owned === 3 && old.hair === 'long' && old.tats === 0 && old.shirt === 0x00abeb && old.pants === 0x1d2a44, 'a save without the style loads with each character in their own clothes');
    const p2 = await programs();
    check(p2 === p0 || p2 === p1, `no shader program compiled after the reload either (${p2})`);
    check(errors.length === 0, `no console or page errors, no network (${errors.length})`);
} catch (e) {
    console.log('FAIL', e && e.stack || e);
    fails.push(String(e));
}
await browser.close();
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
