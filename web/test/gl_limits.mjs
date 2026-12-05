// Every shader the game compiles, held to the limits of Direct3D 11 (what Chromium draws through on Windows).
//
// Round 21: the tests' software renderer lets a shader read 32 textures in its pixel stage; a Windows PC allows 16.
// The ground, the roads and the buildings' walls had grown past 16, failed to link on every Windows PC and were not
// drawn there, while every test here passed. This test counts, on any machine, what each linked program really uses
// and fails if one is over the Windows limits (src/render/gllimits.js D3D11), or if the game reports a refused shader.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/gl_limits.mjs
//   NH_HTML=web/dist/SBS-SandboxSimulator-HD.html NH_ASSETS=web/dist/hd/assets node web/test/gl_limits.mjs
// Env: NH_QUALITY (default high; the game is started at it from the first load, so the textures of that level are
// read: the normal maps, the HD arrays), NH_SHOT (a picture of the last view is written there), NH_BRIEF=1 (one place),
// NH_PAD (default 3, 0 off).
//
// Varyings (what the vertex stage hands the pixel stage) cannot be counted from a linked program, and Windows allows
// 30 rows of them, one or two of which gl_FragCoord and gl_PointCoord take, where this renderer allows 31. So the test
// measures instead: every shader the page compiles is given NH_PAD more varyings, each a whole row and each read (a
// test that is never true), and must still link here. Linking with 3 more within 31 means 28 or fewer of its own: room
// on Windows with both built-ins. The picture is not changed by it.
// The page is served over http (the HD edition's files beside it); the game is played at three places, by day, in
// rain and at night, so that the materials of each are compiled. Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { D3D11 } from '../src/render/gllimits.js';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const assets = path.resolve(process.env.NH_ASSETS || path.join(path.dirname(html), 'hd', 'assets'));
const quality = process.env.NH_QUALITY || 'high';
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }

const server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    let f = u === '/' ? html : path.join(assets, u.replace(/^\/(hd\/)?assets\//, '').replace(/^\//, ''));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        const g = path.join(path.dirname(assets), u.replace(/^\//, ''));
        // (round 22: and the files beside the page itself, the neural voices' folder)
        const h = path.join(path.dirname(html), u.replace(/^\//, ''));
        if (fs.existsSync(g) && fs.statSync(g).isFile()) f = g; else if (fs.existsSync(h) && fs.statSync(h).isFile()) f = h; else { res.writeHead(404); res.end(); return; }
    }
    res.writeHead(200, { 'content-type': path.extname(f) === '.html' ? 'text/html' : 'application/octet-stream', 'access-control-allow-origin': '*' });
    fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
// (round 21) NH_CITY=<id>: the same checks with the game started in that city (?city=<id>); default Miami
const url = `http://127.0.0.1:${server.address().port}/` + (process.env.NH_CITY && process.env.NH_CITY !== 'miami' ? `?city=${process.env.NH_CITY}` : '');

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--max-old-space-size=4096'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultNavigationTimeout(600000);      // (round 23: the Full edition in a city can take longer than 30 s to load again on a busy machine)
const problems = [];
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text().slice(0, 300)}`); });
const pad = process.env.NH_PAD === undefined ? 3 : Math.max(0, Number(process.env.NH_PAD) | 0);
if (pad) {
    await page.addInitScript((n) => {
        const P = WebGL2RenderingContext.prototype, source = P.shaderSource, create = P.createShader, kinds = new WeakMap();
        P.createShader = function (type) { const sh = create.call(this, type); if (sh) kinds.set(sh, type); return sh; };
        P.shaderSource = function (shader, src) {
            try {
                const vs = kinds.get(shader) === this.VERTEX_SHADER, es3 = /#version\s+300\s+es/.test(src);
                let m = null;
                for (const x of src.matchAll(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/g)) m = x;
                if (m) {
                    let decl = '', body = '';
                    for (let i = 0; i < n; i++) {
                        decl += `${es3 ? (vs ? 'out' : 'in') : 'varying'} highp vec4 nhPad${i};\n`;
                        body += vs ? ` nhPad${i} = vec4(1.0);` : ` if (nhPad${i}.x < 0.0) discard;`;
                    }
                    src = src.slice(0, m.index) + decl + m[0] + body + src.slice(m.index + m[0].length);
                    window.__padded = (window.__padded || 0) + 1;
                }
            } catch (e) { /* the shader as it was */ }
            return source.call(this, shader, src);
        };
    }, pad);
}
let code = 0;
try {
    await page.goto(url);
    await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 500 });
    // (the first start lets the automatic settings choose; then the quality asked for is saved and the page loaded
    // again, so that the textures are read at that quality's level, as on a PC with a graphics chip)
    await page.evaluate((q) => {
        const s = window.__NH.settings;
        Object.assign(s, { quality: q, shadows: true, resScale: 0.6, autoRes: false, weather: 'clear' });
        s.manual = { quality: true, shadows: true, resScale: true, drawDistance: true, autoRes: true };
        localStorage.setItem('sbs.settings.v1', JSON.stringify(s));
    }, quality);
    await page.reload({ timeout: 1800000 });      // (round 23: the Full file takes more than the default 30 s to read again on a slow machine)
    await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.click('#btn-play', { force: true, timeout: 400000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const wait = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000 }); };
    await wait(120);
    // by day where the game begins; in rain; at night; then the country and the Miami quarter
    const steps = process.env.NH_BRIEF ? [] : [
        () => { const g = window.__NH; g.settings.weather = 'rain'; g.ui.changed('weather'); },
        () => { const g = window.__NH; if (g.setHour) g.setHour(23); else if (g.clock) g.clock.hour = 23; else g.hour = 23; },
        () => { const g = window.__NH; g.settings.weather = 'clear'; g.ui.changed('weather'); const x = -4200, z = -4600; if (g.mode === 'drive') g.exitVehicle(); g.player.place(x, g.world.groundAt(x, z, 1e9), z, 0); },
        () => { const g = window.__NH; const x = -2400, z = 8200; if (g.world.onLand(x, z)) g.player.place(x, g.world.groundAt(x, z, 1e9), z, 0); },
        // (round 23) a city's airport (its ground, fence, airliners, landmark) and its creeks' water, so their materials are compiled too
        () => { const g = window.__NH, A = g.airport; if (!A) return; const k = A.L.kerb; g.player.place(k.x, g.world.groundAt(k.x, k.z, 1e9), k.z, 0); A.nextEvent = 0; },
        () => { const g = window.__NH, W = g.creeks; if (!W || !W.pieces.length) return; const p = W.pieces[0]; g.player.place(p.x + 15, g.world.groundAt(p.x + 15, p.z, 1e9), p.z, 0); },
    ];
    for (const st of steps) { await page.evaluate(st); await wait(90); }
    const info = await page.evaluate(() => {
        const g = window.__NH, r = g.renderer, gl = r.getContext();
        const SAM = new Set([0x8B5E, 0x8B60, 0x8B5F, 0x8B62, 0x8DC1, 0x8DC4, 0x8DC5, 0x8DCA, 0x8DCB, 0x8DCC, 0x8DCF, 0x8DD2, 0x8DD3, 0x8DD4, 0x8DD7]);
        const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        const progs = [];
        for (const p of r.info.programs) {
            const P = p.program; if (!P) continue;
            let vs = '', fs = '';
            for (const s of gl.getAttachedShaders(P) || []) { const src = strip(gl.getShaderSource(s) || ''); if (gl.getShaderParameter(s, gl.SHADER_TYPE) === gl.VERTEX_SHADER) vs = src; else fs = src; }
            const used = (src, name) => new RegExp('\\b' + name + '\\b').test(src);
            let f = 0, v = 0, fu = 0, vu = 0; const names = [];
            const slots = (t) => (t === gl.FLOAT_MAT4 ? 4 : t === gl.FLOAT_MAT3 ? 3 : t === gl.FLOAT_MAT2 ? 2 : 1);
            const n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS);
            for (let i = 0; i < n; i++) {
                const u = gl.getActiveUniform(P, i);
                if (!u) continue;
                const base = u.name.replace(/\[.*$/, '').split('.')[0];
                const inV = used(vs, base), inF = used(fs, base) || !inV;
                if (!SAM.has(u.type)) { if (inF) fu += u.size * slots(u.type); if (inV) vu += u.size * slots(u.type); continue; }
                if (inF) f += u.size;
                if (inV) v += u.size;
                names.push(base + (u.size > 1 ? `x${u.size}` : '') + (inV && !inF ? '(v)' : ''));
            }
            progs.push({ name: p.name || '', f, v, fu, vu, link: !!gl.getProgramParameter(P, gl.LINK_STATUS), names: names.join(' ') });
        }
        return {
            ed: window.__NH_EDITION, q: g.settings.quality, progs, failed: (window.__NH_GL && window.__NH_GL.failed) || [],
            here: { fragment: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), vertex: gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS), combined: gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS), varyings: gl.getParameter(gl.MAX_VARYING_VECTORS) },
            padded: window.__padded || 0,
            nor: !!(window.__NH_PBR && window.__NH_PBR.surf && window.__NH_PBR.surf.nor), hd: !!(window.__NH_PBR && window.__NH_PBR.hd), nd: !!(window.__NH_PBR && window.__NH_PBR.nd),
        };
    });
    if (process.env.NH_SHOT) await page.screenshot({ path: process.env.NH_SHOT, timeout: 180000 });
    const over = info.progs.filter((p) => p.f > D3D11.fragment || p.v > D3D11.vertex || p.f + p.v > D3D11.combined || p.fu > D3D11.fragmentUniforms || p.vu > D3D11.vertexUniforms || !p.link);
    const most = (k) => info.progs.reduce((m, p) => Math.max(m, p[k]), 0);
    const top = info.progs.slice().sort((a, b) => b.f - a.f);
    console.log(`[gl_limits] ${path.basename(html)}: edition ${info.ed}, quality ${info.q}, normal maps ${info.nor ? 'on' : 'off'}, HD arrays ${info.hd ? 'on' : 'off'}, shared noise/detail array ${info.nd ? 'on' : 'off'}`);
    console.log(`[gl_limits] this machine allows ${info.here.fragment} textures a pixel shader; Windows (Direct3D 11) allows ${D3D11.fragment}`);
    console.log(`[gl_limits] ${info.progs.length} shaders; the most textures read by one: ${top[0] ? top[0].f : 0}`);
    console.log(`[gl_limits] uniform vectors: pixel stage ${most('fu')} at most (Windows: ${D3D11.fragmentUniforms}), vertex stage ${most('vu')} (${D3D11.vertexUniforms})`);
    console.log(pad ? `[gl_limits] varyings: ${info.padded} shader sources were given ${pad} more rows each; ${info.progs.filter((p) => !p.link).length} of ${info.progs.length} programs did not link (this machine allows ${info.here.varyings} rows, Windows ${D3D11.varyings})` : '[gl_limits] varyings not measured (NH_PAD=0)');
    for (const p of top.slice(0, 6)) console.log(`    ${String(p.f).padStart(2)}  ${(p.name || '(unnamed)').padEnd(18)} ${p.names.slice(0, 190)}`);
    if (quality !== 'low' && quality !== 'verylow' && !info.nor) { console.log('[gl_limits] the normal maps were not read: the game did not start at the quality asked for'); code = 1; }
    for (const p of over) console.log(`[gl_limits] OVER THE WINDOWS LIMIT: ${p.name || '(unnamed)'} reads ${p.f} textures in the pixel stage, ${p.v} in the vertex stage, ${p.fu} + ${p.vu} uniform vectors${p.link ? '' : `, and did not link${pad ? ` with ${pad} more varyings (it uses more than ${info.here.varyings - pad} rows of its own)` : ''}`}: ${p.names}`);
    if (over.length) code = 1;
    if (info.failed.length) { console.log(`[gl_limits] the game reports ${info.failed.length} refused shader(s): ${info.failed.slice(0, 3).join(' || ')}`); code = 1; }
} catch (e) { console.log(`[gl_limits] ${String(e.message).split('\n')[0]}`); code = 1; }
await browser.close();
server.close();
if (problems.length) { console.log(`[gl_limits] problems: ${[...new Set(problems)].slice(0, 4).join(' | ')}`); code = 1; }
console.log(code ? '[gl_limits] FAILED' : '[gl_limits] passed');
process.exit(code);
