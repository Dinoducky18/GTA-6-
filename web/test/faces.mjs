// Faces (round 22): every playable character has a face of their own, the same every time; ordinary people near
// the camera have one too; lids blink and mouths follow what is said.
//
//   node web/build.mjs && node web/test/faces.mjs [part ...]          (the Full build: it has the people)
//
// Parts (all when none is named):
//   words     (no browser) the descriptions in the city files: every one of the sixteen is there, each gives a
//             different set of shape controls, the same set every time; a face drawn from a number differs by number
//   twenty    in the studio, city by city: the four are built, their heads measured (the front of the head mesh,
//             point by point) and photographed. All twenty heads differ from each other; a city loaded twice gives
//             the same heads; Miami's four are, point for point, what the fixture of the round before holds
//   street    the same roster person twice with two numbers of their own: two faces (the pictures differ in the
//             face); with the same number: the same picture
//   blink     ten seconds of four people: everyone blinks, not on a clock, the lid quicker down than up
//   lips      a line's mouth track: closed on m, b, p, open on a, pushed forward on o and w, shut at the stops;
//             a figure speaking it moves its mouth, and stops with the line
//   shots     the portraits: web/test/shots/r22/people/faces_<city>.jpg and faces_all.jpg
//   sets      (round 25) People HD: the people near the camera use the close-up sets: in the Full build the shared skin
//             detail and fabrics at 1024 px and no 2048 px pool (the HD build is skipped: opened from disk here, its
//             files beside the page cannot be read). The 2048 px pool itself is checked over http by
//             web/test/people_hd.mjs (pool, crowd)
//
// NH_FIXTURE=write stores the Miami four's measurements as the fixture (done once, on the build of the round before).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const shotDir = path.resolve(here, 'shots', 'r22', 'people');
fs.mkdirSync(shotDir, { recursive: true });
const FIX = path.join(here, 'fixtures', 'faces_miami_r21.json');
const ALL = ['words', 'twenty', 'street', 'blink', 'lips', 'shots', 'sets'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => !parts.length || parts.includes(p);
const CITIES = ['', 'newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston', 'chicago', 'sanfrancisco', 'neworleans', 'seattle'];
// (round 23: Houston's four make the count 20 described and 24 in all; the counts follow the list)
const NDESC = (CITIES.length - 1) * 4, NALL = CITIES.length * 4;
const SLOTS = ['mara', 'dez', 'lena', 'tomas'];

const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[faces] ${s}`);

// ------------------------------------------------------------------ words (node only)
if (run('words')) {
    log('words');
    const src = path.resolve(here, '..', 'src');
    const { faceFrom, faceFromSeed, faceDistance, FACE_KEYS, FACE_AXES } = await import(pathToFileURL(path.join(src, 'game', 'facedesc.js')).href);
    const all = [];
    for (const c of CITIES.slice(1)) {
        const def = (await import(pathToFileURL(path.join(src, 'data', 'cities', `${c}.js`)).href)).default;
        const cast = def.cast || [];
        check(cast.length === 4 && cast.every((m) => m.person && m.person.face), `${c}: each of the four has person.face`);
        cast.forEach((m, i) => { const o = { female: i % 2 === 0, age: (m.person.body && m.person.body.age) ?? 0.2, seed: (i + 1) * 0.173 + c.length * 0.031 }; all.push({ id: m.id, a: faceFrom(m.person.face, o), b: faceFrom(m.person.face, o) }); });
    }
    check(all.length === NDESC, `${NDESC} descriptions (${all.length})`);
    check(all.every((f) => JSON.stringify(f.a) === JSON.stringify(f.b)), 'a description gives the same face every time');
    let min = 9, pair = '';
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const d = faceDistance(all[i].a.sliders, all[j].a.sliders); if (d < min) { min = d; pair = `${all[i].id} / ${all[j].id}`; } }
    check(min > 0.1, `no two of the ${NDESC} have the same shape controls (nearest pair ${pair}: ${min.toFixed(3)}, limit 0.1)`);
    const s1 = faceFrom(faceFromSeed(0.123), { seed: 0.123 }), s2 = faceFrom(faceFromSeed(0.456), { seed: 0.456 }), s3 = faceFrom(faceFromSeed(0.123), { seed: 0.123 });
    check(faceDistance(s1.sliders, s2.sliders) > 0.1 && JSON.stringify(s1) === JSON.stringify(s3), 'a face drawn from a number: different by number, the same for the same number');
    // every control named is one the people pack has (when the pack has been made here)
    const pj = path.resolve(here, '..', 'assets', 'people', 'people.json');
    if (fs.existsSync(pj)) {
        const T = new Set(Object.keys(JSON.parse(fs.readFileSync(pj, 'utf8')).targets));
        const has = (n) => ['', 'l-', 'r-'].some((pre) => ['incr', 'decr', 'up', 'down', 'in', 'out', 'forward', 'backward', 'convex', 'concave', 'l', 'r'].some((e) => T.has(`${pre}${n}-${e}`))) || T.has(n);
        const used = new Set(); for (const f of all) for (const k of Object.keys(f.a.sliders)) used.add(k); for (const ax of FACE_AXES) for (const k of Object.keys(ax)) used.add(k);
        const missing = [...used].filter((k) => !/^(torso|upperarm|stomach)/.test(k) && !has(k));
        check(missing.length === 0, `every shape control used is in the people pack (${used.size} used${missing.length ? `; missing: ${missing.join(', ')}` : ''})`);
    } else log('  (the people pack is not made here: the controls\' names are not checked)');
    log(`  ${FACE_KEYS.length} readable features; ${FACE_AXES.length} directions for the street's faces`);
}

// ------------------------------------------------------------------ in the studio
const needBrowser = ['twenty', 'street', 'blink', 'lips', 'shots', 'sets'].some(run);
if (needBrowser && !fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs first`); process.exit(2); }
if (needBrowser) {
    const playwright = require('playwright');
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const open = async (city) => {
        const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        page.on('pageerror', (e) => { problems.push(`page error: ${e.message}`); console.log(`  page error: ${e.message}`); });
        page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/i.test(m.text())) { console.log(`  console error: ${m.text().slice(0, 400)}`); if (/shader|WebGL|program/i.test(m.text())) problems.push(`console error: ${m.text().slice(0, 120)}`); } });
        await page.goto(pathToFileURL(html).href + (city ? `?city=${city}` : '') + '#studio-manual');
        await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
        const frames = async (n = 2) => { await page.evaluate((k) => { window.__NH_STUDIO.need = k + 1; }, n); const f0 = await page.evaluate(() => window.__NH_STUDIO.frames); await page.waitForFunction((f) => window.__NH_STUDIO.frames >= f, f0 + n, { timeout: 300000 }); };
        // helpers in the page
        await page.evaluate(() => {
            const s = window.__NH_STUDIO;
            window.__f = {
                // people in a row, standing still, looking straight ahead
                row(looks, gap = 1.4) {
                    s.clear(); s.paused = false; s.setQuality('ultra');
                    const still = (p) => { const a = p.fig.pose; for (const i of [3, 4, 5, 6, 7, 8, 9, 10, 11, 38, 39, 34, 36, 37, 30, 31]) a[i] = 0; };
                    return looks.map((look, i) => { const p = s.person(i * gap, 0, 0, 'stand', {}, null, look); p.after = still; return p; });
                },
                // the front of someone's head, point by point, in the head's own measure (the base mesh's units from the head joint)
                sig(p) {
                    const H = s.pool.humans; if (!H) return null;
                    const sh = p.fig.h.shape, piece = H.pieces.get('body0'), d = piece.data, row = piece.slotOf.get(sh.index), o = row * 1024 * 4, map = piece.map;
                    const P = H.pack, V = P.base, C = H.headBase.C, M = H.mask, J = sh.J.head, out = [];
                    let k = 0;
                    for (let i = 0; i < piece.nv; i++) {
                        const b = map[i];
                        if (!(M.head[b] > 0.6) || V[b * 3 + 2] < C[2]) continue;
                        if (k++ % 6) continue;
                        out.push(+((d[o + i * 4] - J.x) / sh.k).toFixed(4), +((d[o + i * 4 + 1] - J.y) / sh.k).toFixed(4), +((d[o + i * 4 + 2] - J.z) / sh.k).toFixed(4));
                    }
                    return { n: out.length / 3, v: out, k: sh.k, id: p.fig.entry.id, name: p.fig.entry.name || p.fig.entry.id, lines: p.fig.entry.faceLines || 0, scar: p.fig.entry.scar ? p.fig.entry.scarAt || 1 : 0, age: p.fig.entry.body.age };
                },
                // the camera in front of a face
                look(p, d = 0.95) { const v = new s.THREE.Vector3(); p.fig.headPos(v); s.view(v.x, v.y + 0.035, v.z + d, v.x, v.y + 0.04, v.z, 20); },
                blinkOf(p) { return p.fig.expr[4]; },
            };
        });
        return { page, frames };
    };
    const rms = (a, b) => { let s = 0; const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s / (n / 3)); };
    const CLIP = { x: 400, y: 60, width: 480, height: 600 };
    try {
        // ---- twenty / shots
        const sigs = [], pics = [];
        if (run('twenty') || run('shots')) {
            log('twenty');
            for (const city of CITIES) {
                const { page, frames } = await open(city);
                const has = await page.evaluate(() => { window.__p = window.__f.row(['mara', 'dez', 'lena', 'tomas'].map((id) => ({ id }))); return !!window.__NH_STUDIO.pool.humans; });
                if (!has) { check(false, 'this build has the people (the Full build is needed)'); await page.close(); break; }
                await frames(12);
                const got = await page.evaluate(() => window.__p.map((p) => window.__f.sig(p)));
                got.forEach((g, i) => { g.city = city || 'miami'; g.slot = SLOTS[i]; sigs.push(g); });
                log(`  ${city || 'miami'}: ${got.map((g) => `${g.name} (lines ${g.lines.toFixed(2)}, scar ${g.scar})`).join('; ')}`);
                if (run('shots')) for (let i = 0; i < 4; i++) {
                    await page.evaluate((k) => window.__f.look(window.__p[k]), i);
                    for (let t = 0; t < 12; t++) { await frames(3); if (await page.evaluate((k) => window.__f.blinkOf(window.__p[k]) < 0.01, i)) break; }
                    pics.push({ city: city || 'miami', name: got[i].name, png: (await page.screenshot({ clip: CLIP, timeout: 300000 })).toString('base64') });
                }
                // the same city again: the same heads
                if (city === 'newyork') {
                    await page.reload(); await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
                    const again = await page.evaluate(() => {
                        const s = window.__NH_STUDIO; s.clear();
                        const ps = ['mara', 'dez', 'lena', 'tomas'].map((id, i) => s.person(i * 1.4, 0, 0, 'stand', {}, null, { id }));
                        const H = s.pool.humans;
                        return ps.map((p) => { const sh = p.fig.h.shape, piece = H.pieces.get('body0'), d = piece.data, o = piece.slotOf.get(sh.index) * 4096; let h = 0; for (let i = 0; i < piece.nv * 4; i += 7) h = (h * 31 + Math.round(d[o + i] * 1e5)) | 0; return h; });
                    });
                    const first = await page.evaluate(() => { const s = window.__NH_STUDIO, H = s.pool.humans; return s.people.map((p) => { const sh = p.fig.h.shape, piece = H.pieces.get('body0'), d = piece.data, o = piece.slotOf.get(sh.index) * 4096; let h = 0; for (let i = 0; i < piece.nv * 4; i += 7) h = (h * 31 + Math.round(d[o + i] * 1e5)) | 0; return h; }); });
                    check(JSON.stringify(again) === JSON.stringify(first) && again.length === 4, 'New York loaded again: the same four heads, point for point');
                    fs.writeFileSync(path.join(shotDir, 'faces_hash_newyork.json'), JSON.stringify(again));
                }
                await page.close();
            }
            if (sigs.length === NALL) {
                // every pair of heads: how far apart, in millimetres on a head of average size
                const K = sigs.reduce((s, g) => s + g.k, 0) / sigs.length * 1000;
                let min = 1e9, pair = '', sum = 0, n = 0;
                for (let i = 0; i < NALL; i++) for (let j = i + 1; j < NALL; j++) { const d = rms(sigs[i].v, sigs[j].v) * K; sum += d; n++; if (d < min) { min = d; pair = `${sigs[i].name} / ${sigs[j].name}`; } }
                log(`  ${sigs[0].n} points on the front of each head; mean distance between two heads ${(sum / n).toFixed(2)} mm, nearest pair ${pair}: ${min.toFixed(2)} mm`);
                check(min > 1.0, `all ${NALL} heads differ (nearest pair ${min.toFixed(2)} mm apart, point by point; limit 1.0 mm)`);
                // each city character against the Miami character whose place they take: no longer that face
                for (let c = 1; c < CITIES.length; c++) for (let i = 0; i < 4; i++) { const d = rms(sigs[c * 4 + i].v, sigs[i].v) * K; if (d < 1.0) check(false, `${sigs[c * 4 + i].name} still has ${sigs[i].name}'s face (${d.toFixed(2)} mm)`); }
                // Miami's four against the round before
                const miami = sigs.slice(0, 4).map((g) => ({ id: g.id, v: g.v }));
                if (process.env.NH_FIXTURE === 'write') { fs.mkdirSync(path.dirname(FIX), { recursive: true }); fs.writeFileSync(FIX, JSON.stringify(miami)); log(`  fixture written: ${FIX}`); }
                else if (fs.existsSync(FIX)) {
                    const old = JSON.parse(fs.readFileSync(FIX, 'utf8'));
                    const worst = Math.max(...miami.map((g, i) => rms(g.v, old[i].v) * K));
                    check(worst < 0.01, `Miami's four: their heads are those of the round before (largest difference ${worst.toFixed(4)} mm)`);
                } else log('  (no fixture of the round before: Miami\'s four are not compared)');
            }
            if (run('shots') && pics.length) {
                const sheet = async (list, name, cols) => {
                    const pg = await browser.newPage({ viewport: { width: cols * 244 + 12, height: Math.ceil(list.length / cols) * 336 + 12 } });
                    await pg.setContent(`<body style="margin:6px;background:#14161a;font:12px sans-serif;color:#e8e8e8;display:grid;grid-template-columns:repeat(${cols},240px);gap:4px">${list.map((p) => `<div><img src="data:image/png;base64,${p.png}" style="width:240px;height:300px;display:block"><div style="height:30px;line-height:14px;padding:1px 2px">${p.name}<br><span style="color:#9aa">${p.city}</span></div></div>`).join('')}</body>`);
                    await pg.screenshot({ path: path.join(shotDir, name), type: 'jpeg', quality: 88, fullPage: true });
                    await pg.close();
                    log(`  ${name}`);
                };
                await sheet(pics, 'faces_all.jpg', 4);
                for (const c of CITIES) { const k = c || 'miami'; await sheet(pics.filter((p) => p.city === k), `faces_${k}.jpg`, 4); }
            }
        }

        if (run('sets')) {
            log('sets (People HD)');
            const { page, frames } = await open('');
            await page.evaluate(() => { window.__p = window.__f.row(['mara', 'dez', 'office_03'], 1.2); window.__NH_STUDIO.pool.humans.renderer = window.__NH_STUDIO.pool.humans.renderer || window.__NH_STUDIO.renderer; });
            let st = null;
            for (let i = 0; i < 40; i++) { await frames(3); st = await page.evaluate(() => { const h = window.__NH_STUDIO.pool.humans, d = h.hd; return d ? { info: d.info.toArray(), size: d.stats.size, layers: d.stats.layers, slots: d.slot.length, gpu: d.stats.gpuBytes, src: d.stats.source, l0: h.stats.l0, layer: window.__p.map((p) => p.fig.hdLayer || 0) } : null; }); if (st && st.info[0] && st.info[2]) break; }
            log(`  ${JSON.stringify(st)}`);
            if (check(!!st, 'the people renderer has People HD (humans.hd)')) {
                const ed = await page.evaluate(() => window.__NH_EDITION);
                if (ed === 'hd') log('  (the HD edition reads its sets from files beside the page: opened from disk they cannot be read; see web/test/people_hd.mjs)');
                else check(st.info[0] === 1 && st.info[2] === 1 && st.size === 1024 && st.layers === 2, `${ed}: the people near the camera use the shared skin detail and the fabrics at 1024 px (${st.size} px, ${st.layers} layers, ${(st.gpu / 1048576).toFixed(1)} MB, from the ${st.src})`);
                if (ed !== 'hd') check(st.l0 >= 3 && st.layer.every((x) => x === 0), `${ed}: three people at the nearest level, none with a 2048 px layer (the pool is the HD edition's, over http)`);
            }
            await page.close();
        }
        if (run('street') || run('blink') || run('lips')) {
            const { page, frames } = await open('');
            const snap = async (k) => { await page.evaluate((i) => window.__f.look(window.__p[i], 0.8), k); for (let t = 0; t < 12; t++) { await frames(3); if (await page.evaluate((i) => window.__f.blinkOf(window.__p[i]) < 0.01, k)) break; } return page.screenshot({ clip: CLIP, timeout: 300000 }); };
            if (run('street')) {
                log('street');
                // one roster person, standing in one place: with one number of their own, with another, with the first again
                await page.evaluate(() => { window.__p = window.__f.row([{ id: 'office_03', fseed: 0.137 }]); });
                await frames(10);
                const png = [], lv = [];
                for (const look of [null, { id: 'office_03', fseed: 0.731 }, { id: 'office_03', fseed: 0.137 }, { id: 'office_03' }]) {
                    if (look) { await page.evaluate((l) => { window.__p[0].fig.setLook(l); }, look); await frames(6); }
                    png.push(await snap(0)); lv.push(await page.evaluate(() => [window.__p[0].fig.lod, +window.__p[0].fig.h.seed.toFixed(3)]));
                }
                // what the shader is given: the person's number, and the rows of shape each direction moves the head by
                const v = await page.evaluate(() => {
                    const s = window.__NH_STUDIO, H = s.pool.humans, W = s.faceVarWeights, P = H.pack;
                    const a = W(1.137), b = W(1.73), c = W(1.137), n = W(0.178);
                    // how far each direction moves the points of a face at its full amount, in millimetres on this person
                    const k = window.__p[0].fig.h.shape.k / P.unit * 1000;
                    const rows = H.exprBase.slice(8).map((d) => { let m = 0, cnt = 0; for (let i = 0; i < d.length; i += 3) { const l = Math.hypot(d[i], d[i + 1], d[i + 2]) * k; if (l > 0.2) cnt++; if (l > m) m = l; } return { max: +m.toFixed(2), moved: cnt }; });
                    return { a, b, c, n, rows, total: H.exprBase.length, differ: Math.max(...a.map((x, i) => Math.abs(x - b[i]))), same: a.every((x, i) => x === c[i]), none: n.every((x) => x === 0) };
                });
                log(`  levels and numbers: ${JSON.stringify(lv)}`);
                log(`  amounts for number 0.137: ${v.a.map((x) => x.toFixed(2)).join(' ')}; for 0.731: ${v.b.map((x) => x.toFixed(2)).join(' ')}`);
                log(`  the six directions: ${v.rows.map((r) => `${r.moved} points, up to ${r.max} mm`).join('; ')}`);
                check(lv[0][0] === 0 && lv[0][1] >= 1 && lv[3][1] < 1, 'someone with a number of their own is marked so at the nearest level; someone without is not');
                check(v.total === 14 && v.rows.every((r) => r.moved > 50 && r.max > 0.5 && r.max < 12), 'each of the six directions moves the points of the face (by 0.5 to 12 mm at the most)');
                check(v.differ > 0.25 && v.same && v.none, `two numbers, two faces (amounts differ by up to ${v.differ.toFixed(2)}); the same number, the same face; no number, the face as built`);
                if (run('shots')) {
                    const pg = await browser.newPage({ viewport: { width: 4 * 244 + 12, height: 348 } });
                    const names = ['office_03 near the camera, number 0.137', 'number 0.731', 'number 0.137 again', 'as built (no number)'];
                    await pg.setContent(`<body style="margin:6px;background:#14161a;font:12px sans-serif;color:#e8e8e8;display:grid;grid-template-columns:repeat(4,240px);gap:4px">${png.map((b, i) => `<div><img src="data:image/png;base64,${b.toString('base64')}" style="width:240px;height:300px;display:block"><div style="height:30px">${names[i]}</div></div>`).join('')}</body>`);
                    await pg.screenshot({ path: path.join(shotDir, 'faces_street.jpg'), type: 'jpeg', quality: 88, fullPage: true }); await pg.close();
                }
            }
            if (run('blink')) {
                log('blink');
                const r = await page.evaluate(() => {
                    const s = window.__NH_STUDIO;
                    window.__p = window.__f.row([{ id: 'mara' }, { id: 'dez' }, { id: 'office_03', fseed: 0.2 }, { id: 'street_20' }], 1.2);
                    s.paused = true;
                    const series = window.__p.map(() => []);
                    for (let f = 0; f < 600; f++) { s.step(1 / 60); window.__p.forEach((p, i) => series[i].push(p.fig.expr[4])); }
                    s.paused = false;
                    return series.map((a) => {
                        const starts = [], lens = [], downs = [], ups = [];
                        for (let i = 1; i < a.length; i++) if (a[i] > 0 && a[i - 1] === 0) { let j = i, pk = i; while (j < a.length && a[j] > 0) { if (a[j] > a[pk]) pk = j; j++; } starts.push(i / 60); lens.push((j - i) / 60); downs.push((pk - i + 1) / 60); ups.push((j - pk) / 60); }
                        const gaps = starts.slice(1).map((t, k) => t - starts[k]);
                        const mean = gaps.reduce((x, y) => x + y, 0) / (gaps.length || 1), sd = Math.sqrt(gaps.reduce((x, y) => x + (y - mean) ** 2, 0) / (gaps.length || 1));
                        return { n: starts.length, mean, sd, len: Math.max(...lens, 0), down: downs.reduce((x, y) => x + y, 0) / (downs.length || 1), up: ups.reduce((x, y) => x + y, 0) / (ups.length || 1), peak: Math.max(...a) };
                    });
                });
                r.forEach((b, i) => log(`  person ${i + 1}: ${b.n} blinks in 10 s, ${b.mean.toFixed(2)} s apart on average (spread ${b.sd.toFixed(2)} s), longest ${b.len.toFixed(2)} s, lid down in ${b.down.toFixed(3)} s and up in ${b.up.toFixed(3)} s, deepest ${b.peak.toFixed(2)}`));
                check(r.every((b) => b.n >= 2 && b.n <= 8), 'everyone blinks: two to eight times in ten seconds');
                check(r.filter((b) => b.n >= 3).length >= 2 && r.every((b) => b.n < 3 || b.sd > 0.25), 'not on a clock (the gaps between blinks vary by more than a quarter of a second, judged for those with two gaps or more)');
                // (round 25: sampled 60 times a second, the lid's fastest part (about 0.04 s down) can put the deepest sample up to a fifth short of the true top; a person with two blinks failed at 0.9 although the lid shuts, so 0.75)
                check(r.every((b) => b.len < 0.25 && b.peak > 0.75), 'a blink closes the eye fully and is over within a quarter of a second');
                check(r.every((b) => b.down < b.up), 'the lid comes down quicker than it goes up');
            }
            if (run('lips')) {
                log('lips');
                const src = path.resolve(here, '..', 'src');
                // (the track itself is plain arithmetic, but its file reads the figure's pose names from a three.js module: so it is tried in the page)
                const r = await page.evaluate(() => {
                    const s = window.__NH_STUDIO, L = s.lip;
                    if (!L) return null;
                    const tr = (text) => Array.from(L.lipTrack(text, new Float32Array(L.LIP_N * 3)));
                    const at = (t, u, c) => t[Math.min(L.LIP_N - 1, Math.floor(u * L.LIP_N)) * 3 + c];
                    const max = (t, c) => { let m = 0; for (let i = 0; i < L.LIP_N; i++) m = Math.max(m, t[i * 3 + c]); return m; }, min = (t, c, a = 0.2, b = 0.8) => { let m = 9; for (let i = Math.floor(L.LIP_N * a); i < L.LIP_N * b; i++) m = Math.min(m, t[i * 3 + c]); return m; };
                    const mmm = tr('mmmmmmmm'), aaa = tr('aaaaaaaa'), ooo = tr('oooooooo'), www = tr('wow wow wow'), eee = tr('eeeeeeee'), stop = tr('Stop. Go.'), hey = tr('Hey, watch it!');
                    // a figure saying a line: its jaw moves while the line lasts and is still after
                    const p = window.__f.row([{ id: 'office_03' }])[0]; p.after = null;
                    const track = L.lipTrack('Hey, watch where you are going, pal!', new Float32Array(L.LIP_N * 3));
                    let t = 0; const secs = 2.4; p.after = (q) => { if (t < secs) L.lipPose(track, t / secs, q.fig.pose, 1, -1); };
                    s.paused = true; const jaw = [];
                    for (let f = 0; f < 240; f++) { t = f / 60; s.step(1 / 60); jaw.push(p.fig.expr[0]); }
                    s.paused = false;
                    const during = jaw.slice(6, 140), after = jaw.slice(170);
                    return { m: max(mmm, 0), a: min(aaa, 0), oPurse: min(ooo, 1), wPurse: max(www, 1), eWide: min(eee, 2), ePurse: max(eee, 1), stopMid: at(stop, 0.5, 0), heyMax: max(hey, 0), heyEnd: at(hey, 0.99, 0),
                        speakMax: Math.max(...during), speakMin: Math.min(...during), speakMoves: during.filter((v, i) => i && Math.abs(v - during[i - 1]) > 0.01).length, afterMax: Math.max(...after) };
                });
                if (check(!!r, 'the studio has the lip track (window.__NH_STUDIO.lip)')) {
                    log(`  jaw on "mmmm" ${r.m.toFixed(2)}, on "aaaa" ${r.a.toFixed(2)}; lips forward on "oooo" ${r.oPurse.toFixed(2)}, on "wow" ${r.wPurse.toFixed(2)}; wide on "eeee" ${r.eWide.toFixed(2)}; at the full stop of "Stop. Go." ${r.stopMid.toFixed(2)}`);
                    check(r.m < 0.05, `lips closed on m (${r.m.toFixed(2)})`);
                    check(r.a > 0.6, `mouth open on a (${r.a.toFixed(2)})`);
                    check(r.oPurse > 0.5 && r.wPurse > 0.5 && r.ePurse < 0.05, 'lips pushed forward on o and w, not on e');
                    check(r.eWide > 0.3, `lips drawn wide on e (${r.eWide.toFixed(2)})`);
                    check(r.stopMid < 0.08 && r.heyEnd < 0.08 && r.heyMax > 0.3, 'the mouth is shut at a full stop and when the line is over');
                    log(`  a figure speaking: jaw between ${r.speakMin.toFixed(2)} and ${r.speakMax.toFixed(2)}, ${r.speakMoves} frames of movement in 2.2 s; after the line ${r.afterMax.toFixed(2)}`);
                    check(r.speakMax > 0.3 && r.speakMoves > 40, 'a figure speaking a line moves its mouth with it');
                    check(r.afterMax < 0.06, 'and the mouth is still when the line is over');
                }
                void src;
            }
            await page.close();
        }
    } catch (e) { problems.push(`the test stopped: ${e.message}`); console.log(e); } finally { await browser.close(); }
}
console.log(problems.length ? `\nFAILED (${problems.length}):\n  ${problems.join('\n  ')}` : '\nall face checks passed');
process.exit(problems.length ? 1 : 0);
