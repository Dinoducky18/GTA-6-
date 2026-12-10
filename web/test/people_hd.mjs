// People HD (round 25): the nearest people really wear the 2048 px skins, everyone further off the smaller sets, and
// the pool's memory stays the same however many people there are. The close-up pictures before and after.
//
//   node web/build.mjs --hd && NH_HTML=web/dist/SBS-SandboxSimulator-HD.html node web/test/people_hd.mjs [part ...]
//   node web/build.mjs      && NH_HTML=web/dist/SBS-SandboxSimulator.html    node web/test/people_hd.mjs [part ...]
//
// Parts (all when none is named):
//   pool    six people in a row at 1.5 to 9 m, Ultra then High: the HD edition gives the nearest four (Ultra) or two
//           (High) different skins a layer of the pool at 2048 px, once each has been streamed; the rest keep the
//           pack's skins. The Full edition has the 1024 px shared layers and no pool. The face of a pooled person
//           differs on the screen from the same face drawn with the pool switched off
//   crowd   sixty people 2 to 60 m away: the pool's layers and its memory are what they were with six; nobody past
//           the nearest level has a layer; every upload stayed under 8 ms of this thread
//   levels  Medium and Low: no pool (and nothing at Low)
//   shots   web/test/shots/r25people/: faces close up, a crowd, a two-person "cutscene" framing; with NH_BASE=<the build
//           of the round before> the same views from it beside them (before | after)
// Env: NH_HTML, NH_BASE, NH_OUT (picture folder), NH_VIEWS (only these views of shots). Exit code 1 on a failure. One browser at a time.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-HD.html'));
const base = process.env.NH_BASE ? path.resolve(process.env.NH_BASE) : null;
const outDir = path.resolve(process.env.NH_OUT || path.join(here, 'shots', 'r25people'));
const ALL = ['pool', 'crowd', 'levels', 'shots'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => !parts.length || parts.includes(p);
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[people_hd] ${s}`);

// the page and the files beside it (hd/assets/peoplehd/ for the HD edition), over http as the app serves them
function serve(file) {
    const dir = path.dirname(file);
    const server = http.createServer((req, res) => {
        const u = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
        const cands = u === '' ? [file] : [path.join(dir, 'hd', u), path.join(dir, u)];
        const f = cands.find((c) => c.startsWith(dir) && fs.existsSync(c) && fs.statSync(c).isFile());
        if (!f) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.webp') ? 'image/webp' : 'application/octet-stream' });
        fs.createReadStream(f).pipe(res);
    });
    return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(file, quality = 'ultra') {
    const { server, url } = await serve(file);
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => { problems.push(`page error: ${e.message}`); console.log(`  page error: ${e.message}`); });
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/i.test(m.text())) { console.log(`  console error: ${m.text().slice(0, 300)}`); if (/shader|WebGL|program|people/i.test(m.text())) problems.push(`console error: ${m.text().slice(0, 160)}`); } });
    await page.goto(url + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
    const frames = async (n = 2) => { await page.evaluate((k) => { window.__NH_STUDIO.need = k + 1; }, n); const f0 = await page.evaluate(() => window.__NH_STUDIO.frames); await page.waitForFunction((f) => window.__NH_STUDIO.frames >= f, f0 + n, { timeout: 300000 }); };
    await page.evaluate((q) => {
        const s = window.__NH_STUDIO;
        s.setQuality(q);
        window.__f = {
            // people standing still in a row going away from the camera, each a different roster entry (so different skins)
            row(ids, d0 = 1.5, gap = 1.5, side = 0.9) {
                s.clear(); s.paused = false;
                return ids.map((id, i) => s.person((i % 2 ? side : -side) * Math.min(1, i * 0.4), -(d0 + i * gap), 0, 'stand', {}, null, { id }));
            },
            hd() { const h = s.pool.humans; if (!h || !h.hd) return { none: true, info: [1, 1, 1, 1], slots: [], width: 0, depth: 0, gpuBytes: 0, maxUpMs: 0 }; return { ...h.hd.stats, info: h.hd.info.toArray(), slots: h.hd.slot.map((x) => ({ skin: x.skin, ready: x.ready })), width: h.hd.tex ? h.hd.tex.image.width : 0, depth: h.hd.tex ? h.hd.tex.image.depth : 0 }; },
            who() { return s.people.map((p) => ({ id: p.fig.entry && p.fig.entry.id, skin: p.fig.h.skinLayer, lod: p.fig.lod, layer: p.fig.hdLayer || 0, d: +p.fig._d.toFixed(2) })); },
            look(p, d = 0.8) { const v = new s.THREE.Vector3(); p.fig.headPos(v); s.view(v.x, v.y + 0.03, v.z + d, v.x, v.y + 0.035, v.z, 20); },
        };
        s.view(0, 1.6, 2.2, 0, 1.4, -6, 50);
    }, quality);
    return { page, frames, server };
}
// until the pool has streamed what it wants (or n tries)
async function settle(page, frames, n = 60) {
    let st = null;
    for (let i = 0; i < n; i++) {
        await frames(3);
        st = await page.evaluate(() => window.__f.hd());
        const want = st.slots.length, ready = st.slots.filter((x) => x.ready).length;
        if (st.info[0] > 0 && st.info[2] > 0 && ready >= Math.min(want, 4) && !st.loading) break;
    }
    return st;
}
const IDS = ['mara', 'dez', 'lena', 'tomas', 'office_03', 'street_20'];

try {
    const isHD = /-HD\.html$/.test(html);
    if (run('pool')) {
        log(`pool (${isHD ? 'HD' : 'Full'} edition)`);
        const { page, frames, server } = await open(html, 'ultra');
        await page.evaluate((ids) => { window.__p = window.__f.row(ids); }, IDS);
        let st = await settle(page, frames);
        let who = await page.evaluate(() => window.__f.who());
        log(`  Ultra: texture ${st.width} px x ${st.depth} layers, ${(st.gpuBytes / 1048576).toFixed(1)} MB; slots ${JSON.stringify(st.slots)}; loads ${st.loads}, last ${st.lastMs} ms, largest upload piece ${st.maxUpMs.toFixed(1)} ms`);
        log(`  people: ${JSON.stringify(who)}`);
        if (isHD) {
            check(st.width === 2048 && st.depth === 6, `Ultra: one 2048 px array of 6 layers (2 shared + 4 pool) (${st.width} x ${st.depth})`);
            const near = who.filter((w) => w.lod === 0).sort((a, b) => a.d - b.d);
            const skins = [...new Set(near.map((w) => w.skin))].slice(0, 4);
            const got = near.filter((w) => skins.includes(w.skin) && w.layer >= 2);
            check(got.length >= Math.min(4, near.length) - 0 && skins.every((sk) => near.some((w) => w.skin === sk && w.layer >= 2)), `the nearest ${skins.length} different skins wear a 2048 px layer of the pool (${got.length} people at the nearest level with one)`);
            check(who.every((w) => w.lod === 0 || w.layer === 0), 'nobody past the nearest level has a layer');
            check(st.info[0] === 1 && st.info[1] === 1 && st.info[2] === 1, 'the shared skin detail (2048 px) and the fabrics are there');
            // the picture: the nearest face with the pool, and with the pool switched off for a frame
            await page.evaluate(() => window.__f.look(window.__p[0]));
            await frames(4);
            const a = await page.screenshot({ clip: { x: 440, y: 80, width: 400, height: 520 } });
            await page.evaluate(() => { const h = window.__NH_STUDIO.pool.humans; window.__keep = h.hd.slotFor; h.hd.slotFor = () => 0; });
            await frames(4);
            const b = await page.screenshot({ clip: { x: 440, y: 80, width: 400, height: 520 } });
            await page.evaluate(() => { window.__NH_STUDIO.pool.humans.hd.slotFor = window.__keep; });
            let diff = 0; const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) diff++;
            check(diff > n * 0.05, `the 2048 px skin is what is drawn: the face changes on the screen when the pool is switched off (${(diff / n * 100).toFixed(0)} % of the picture's bytes differ)`);
            // High: two slots
            await page.evaluate(() => window.__NH_STUDIO.setQuality('high'));
            st = await settle(page, frames);
            who = await page.evaluate(() => window.__f.who());
            log(`  High: texture ${st.width} px x ${st.depth} layers, ${(st.gpuBytes / 1048576).toFixed(1)} MB; slots ${JSON.stringify(st.slots)}`);
            check(st.width === 2048 && st.depth === 4 && who.filter((w) => w.layer >= 2).length >= 1 && new Set(who.filter((w) => w.layer >= 2).map((w) => w.skin)).size <= 2, 'High: 2 pool layers, at most two skins at 2048 px');
        } else {
            check(st.width === 1024 && st.depth === 2 && st.info[0] === 1 && st.info[2] === 1 && st.info[1] === 0, `Full: the shared detail and fabrics at 1024 px, no pool (${st.width} x ${st.depth})`);
            check(who.every((w) => w.layer === 0), 'Full: nobody has a 2048 px layer');
        }
        await page.close(); server.close();
    }
    if (run('crowd')) {
        log('crowd');
        const { page, frames, server } = await open(html, 'ultra');
        await page.evaluate((ids) => { window.__p = window.__f.row(ids); }, IDS);
        const st6 = await settle(page, frames);
        const roster = await page.evaluate(() => window.__NH_STUDIO.pool.humans.shapes.map((s) => s.entry.id).filter((id) => !/^(mara|dez|lena|tomas)$/.test(id)));
        const ids = IDS.concat(roster.slice(0, 54));
        await page.evaluate((list) => { window.__p = list.map((id, i) => window.__NH_STUDIO.person(((i % 9) - 4) * 1.6, -(2 + Math.floor(i / 9) * 9.5), 0, 'stand', {}, null, { id })); }, ids);
        const st60 = await settle(page, frames, 40);
        const who = await page.evaluate(() => window.__f.who());
        log(`  6 people: ${st6.depth} layers, ${(st6.gpuBytes / 1048576).toFixed(1)} MB; 60 people: ${st60.depth} layers, ${(st60.gpuBytes / 1048576).toFixed(1)} MB; with a layer ${who.filter((w) => w.layer >= 2).length}; levels ${[0, 1, 2].map((l) => who.filter((w) => w.lod === l).length).join(' / ')}`);
        check(st60.gpuBytes === st6.gpuBytes && st60.depth === st6.depth, 'sixty people: the pool and its memory are the same as with six');
        check(who.every((w) => w.lod === 0 || w.layer === 0), 'nobody past the nearest level has a layer');
        check(st60.maxUpMs < 8, `every piece of an upload took under 8 ms of this thread (largest ${st60.maxUpMs.toFixed(1)} ms)`);
        await page.close(); server.close();
    }
    if (run('levels')) {
        log('levels');
        const { page, frames, server } = await open(html, 'medium');
        await page.evaluate((ids) => { window.__p = window.__f.row(ids); }, IDS);
        await frames(20);
        const m = await page.evaluate(() => window.__f.hd());
        await page.evaluate(() => window.__NH_STUDIO.setQuality('low'));
        await frames(10);
        const l = await page.evaluate(() => window.__f.hd());
        log(`  Medium: ${m.width} px x ${m.depth}; Low: ${l.on ? `${l.width} x ${l.depth}` : 'off'}`);
        check(m.slots.length === 0 && (m.width === 1024 || m.width === 0), 'Medium: no pool (1024 px shared layers at most)');
        check(!l.on, 'Low: People HD off');
        await page.close(); server.close();
    }
    if (run('shots')) {
        log('shots');
        fs.mkdirSync(outDir, { recursive: true });
        const views = {
            // [clip, how]
            face_mara: async (pg) => { await pg.evaluate(() => { window.__p = window.__f.row(['mara']); }); return () => pg.evaluate(() => window.__f.look(window.__p[0], 0.75)); },
            face_dez: async (pg) => { await pg.evaluate(() => { window.__p = window.__f.row(['dez']); }); return () => pg.evaluate(() => window.__f.look(window.__p[0], 0.75)); },
            face_street: async (pg) => { await pg.evaluate(() => { window.__p = window.__f.row(['office_03']); }); return () => pg.evaluate(() => window.__f.look(window.__p[0], 0.75)); },
            cutscene: async (pg) => {
                await pg.evaluate(() => { const s = window.__NH_STUDIO; s.clear(); window.__p = [s.person(-0.45, 0, 0.5, 'stand', {}, null, { id: 'lena' }), s.person(0.45, -0.1, -2.6, 'stand', {}, null, { id: 'tomas' })]; });
                return () => pg.evaluate(() => { const s = window.__NH_STUDIO, v = new s.THREE.Vector3(); window.__p[1].fig.headPos(v); s.view(v.x - 1.2, v.y + 0.02, v.z + 1.9, v.x - 0.2, v.y - 0.08, v.z, 30); });
            },
            crowd: async (pg) => {
                await pg.evaluate((ids) => { const s = window.__NH_STUDIO; s.clear(); const r = s.pool.humans.shapes.map((x) => x.entry.id).filter((id) => !/^(mara|dez|lena|tomas)$/.test(id)); window.__p = ids.concat(r.slice(0, 18)).map((id, i) => s.person(((i % 6) - 2.5) * 1.3 + (Math.floor(i / 6) % 2) * 0.6, -(1.6 + Math.floor(i / 6) * 2.2), (i % 3 - 1) * 0.4, 'stand', {}, null, { id })); }, IDS);
                return () => pg.evaluate(() => window.__NH_STUDIO.view(0, 1.62, 1.2, 0, 1.45, -6, 45));
            },
        };
        if (process.env.NH_VIEWS) for (const k of Object.keys(views)) if (!process.env.NH_VIEWS.split(',').includes(k)) delete views[k];      // (NH_VIEWS=face_mara,crowd: only those)
        const take = async (file) => {
            const pics = {};
            const { page, frames, server } = await open(file, 'ultra');
            for (const [name, setup] of Object.entries(views)) {
                const aim = await setup(page);
                await aim(); await settle(page, frames, 30); await aim(); await frames(6);
                pics[name] = await page.screenshot({ type: 'png' });
            }
            await page.close(); server.close();
            return pics;
        };
        const after = await take(html);
        for (const name of Object.keys(views)) fs.writeFileSync(path.join(outDir, `${name}_after.png`), after[name]);
        const before = base ? await take(base) : null;
        for (const name of Object.keys(views)) {
            if (before) {
                const pg = await browser.newPage({ viewport: { width: 2 * 1280 + 18, height: 720 + 40 } });
                await pg.setContent(`<body style="margin:6px;background:#14161a;font:15px sans-serif;color:#e8e8e8;display:grid;grid-template-columns:1280px 1280px;gap:6px"><div><img src="data:image/png;base64,${before[name].toString('base64')}" style="display:block"><div>before (main)</div></div><div><img src="data:image/png;base64,${after[name].toString('base64')}" style="display:block"><div>after (this round)</div></div></body>`);
                await pg.screenshot({ path: path.join(outDir, `${name}_before_after.jpg`), type: 'jpeg', quality: 88, fullPage: true });
                await pg.close();
            }
            fs.writeFileSync(path.join(outDir, `${name}_after.png`), after[name]);
            if (before) fs.writeFileSync(path.join(outDir, `${name}_before.png`), before[name]);
            log(`  ${name}`);
        }
    }
} catch (e) { problems.push(`the test stopped: ${e.message}`); console.log(e); } finally { await browser.close(); }
console.log(problems.length ? `\nFAILED (${problems.length}):\n  ${problems.join('\n  ')}` : '\nall People HD checks passed');
process.exit(problems.length ? 1 : 0);
