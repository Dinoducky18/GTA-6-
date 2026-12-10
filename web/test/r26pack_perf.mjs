// Round 26: smoothness with the old and the new HD texture pack. The HD edition is served over http with its files
// beside it (as web/test/hdpack.mjs serves it) and a pack unpacked as assets/hdpack/ by the desktop app's own installer
// (desktop/hdpack.js); then web/test/firstdrive.mjs or web/test/drive_stutter.mjs runs against it (NH_URL), one browser at
// a time. Their JSON (avg, 1 % low and 0.1 % low of the frames) goes to web/test/r26pack/<test>_<pack>_<quality>.json, and
// the HD streamer's own counters (sets in, encodes, the longest upload step, held uploads, slot memory) are read once
// the run is over and written beside it.
//
//   node web/build.mjs --hd --hd-ai --hd-real 140 --hd-pack-file                       the new pack (and the HD build)
//   node web/build.mjs --hd --hd-ai --hd-real 140 --hd-pack-file web/dist/old.sbshdpack --hd-pack-legacy   the old one
//   timeout 3600 node web/test/r26pack_perf.mjs --test drive_stutter --pack web/dist/SBS-HD-Texture-Pack.sbshdpack --name new --quality high [--secs 40]
//   (--pack none: the HD edition without a pack; --test boot: web/test/boot.mjs against the served page)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const core = require('../../desktop/hdpack.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const test = arg('test', 'drive_stutter'), packFile = arg('pack', 'none'), name = arg('name', path.basename(packFile).replace(/\.sbshdpack$/, '')), quality = arg('quality', 'high');
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-HD.html'));
const assets = path.resolve(process.env.NH_ASSETS || path.join(here, '..', 'dist', 'hd', 'assets'));
const OUT = path.join(here, 'r26pack');
fs.mkdirSync(OUT, { recursive: true });
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-r26perf-'));
const packDir = path.join(T, 'hdpack');
if (packFile !== 'none') {
    const r = await core.installPack(path.resolve(packFile), packDir);
    if (!r.ok) { console.error(`[r26perf] the pack was refused: ${r.error}`); process.exit(2); }
    console.log(`[r26perf] pack ${name}: version ${r.version}, ${r.sets} sets, ${(r.bytes / 1e6).toFixed(1)} MB`);
}
const TYPES = { '.ktx2': 'image/ktx2', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.html': 'text/html', '.json': 'application/json' };
const served = { bytes: 0, pack: 0 };
const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = null;
    if (u === '/' || u === '/index.html') file = html;
    else if (u.startsWith('/assets/hdpack/')) { if (packFile !== 'none') { file = path.normalize(path.join(packDir, u.slice(15))); if (!file.startsWith(packDir + path.sep)) file = null; } else if (u === '/assets/hdpack/index.json') file = path.join(assets, 'hdpack', 'index.json'); }
    else if (u.startsWith('/assets/')) { file = path.normalize(path.join(assets, u.slice(8))); if (!file.startsWith(assets + path.sep)) file = null; }
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    const st = fs.statSync(file);
    served.bytes += st.size; if (u.startsWith('/assets/hdpack/')) served.pack += st.size;
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
const out = `${test}_${name}_${quality}.json`;
const argv = test === 'boot' ? [path.join(here, 'boot.mjs')] : test === 'firstdrive' ? [path.join(here, 'firstdrive.mjs'), arg('secs', '40'), '--quality', quality] : [path.join(here, 'drive_stutter.mjs'), '--quality', quality, '--secs', arg('secs', '40'), '--out', path.join('r26pack', out)];
const t0 = Date.now();
const code = await new Promise((ok) => { const c = spawn(process.execPath, argv, { stdio: 'inherit', env: { ...process.env, NH_URL: url, NH_HTML: html } }); c.on('exit', ok); });
server.close();
// firstdrive writes web/test/firstdrive.json: keep a copy under this run's name
if (test === 'firstdrive' && fs.existsSync(path.join(here, 'firstdrive.json'))) fs.copyFileSync(path.join(here, 'firstdrive.json'), path.join(OUT, out));
const meta = { test, pack: name, quality, code, minutes: +((Date.now() - t0) / 60000).toFixed(1), servedMB: +(served.bytes / 1e6).toFixed(1), packMB: +(served.pack / 1e6).toFixed(1) };
fs.writeFileSync(path.join(OUT, out.replace(/\.json$/, '.meta.json')), JSON.stringify(meta, null, 1));
console.log(`[r26perf] ${JSON.stringify(meta)}`);
fs.rmSync(T, { recursive: true, force: true });
process.exit(code || 0);
