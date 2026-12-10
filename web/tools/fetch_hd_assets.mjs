// SBS - Sandbox Simulator: downloads and converts the HD edition's asset pack (desktop app only).
//
//   node web/tools/fetch_hd_assets.mjs              everything that is missing (textures, then models)
//   node web/tools/fetch_hd_assets.mjs --jobs 3     encoders run side by side (default: CPUs - 1, at most 4)
//   node web/tools/fetch_hd_assets.mjs --only asphalt_track,red_brick    just these texture sets
//   node web/tools/fetch_hd_assets.mjs --no-models | --no-textures
//   node web/tools/fetch_hd_assets.mjs --check      verify the downloads against the manifest only
//
// What it makes (web/assets/ is not committed except the manifests):
//   web/assets/hd/tex/<id>_{col,nor,ar}.ktx2   every texture set of assets.config.mjs again, from Poly Haven's
//                                              2k / 4k originals (ambientCG's 2K zips), KTX2 UASTC + Zstandard,
//                                              every mip level (sizes: HD_SETS in assets_hd.config.mjs)
//   web/assets/hd/models/<id>.glb              the HD models (assets_hd.config.mjs), converted by
//                                              fetch_assets.mjs --profile hdmodels (three levels of detail)
//   web/assets/hd/index.json                   what web/build.mjs --hd copies next to the game and lists in it
//   web/assets/MANIFEST-HD.json                every asset: page, author(s), licence, downloads and outputs
//                                              with SHA-256 (committed)
//
// Sources: Poly Haven (api.polyhaven.com, dl.polyhaven.org) and ambientCG (ambientcg.com), CC0 1.0.
// Plain downloads with a generic user agent. Needs node 18+, python3 with Pillow.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TEXTURES } from './assets.config.mjs';
import { HD_SETS, HD_NOR_USES, HD_MODELS } from './assets_hd.config.mjs';
import { encoder as ktx2Encoder, pixels as ktx2Pixels, encodeKtx2 } from './ktx2enc.mjs';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(TOOLS);
const ASSETS = path.join(WEB, 'assets');
const SRC = path.join(ASSETS, 'src');
const OUT = path.join(ASSETS, 'hd'), TEX = path.join(OUT, 'tex'), MOD = path.join(OUT, 'models'), ENT = path.join(OUT, 'entries'), PNG = path.join(OUT, 'png');
const MANIFEST = path.join(ASSETS, 'MANIFEST-HD.json');
const UA = 'asset-fetch/1.0';
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const ONLY = opt('only') ? new Set(opt('only').split(',')) : null;
const SHARD = opt('shard'), OF = +opt('of') || 1;
const rel = (p) => path.relative(WEB, p).split(path.sep).join('/');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const md5 = (b) => crypto.createHash('md5').update(b).digest('hex');
for (const d of [TEX, MOD, ENT, PNG, path.join(SRC, 'ph'), path.join(SRC, 'acg')]) fs.mkdirSync(d, { recursive: true });

const known = new Map();
for (const f of [MANIFEST, path.join(ASSETS, 'MANIFEST.json')]) {
    if (!fs.existsSync(f)) continue;
    for (const a of JSON.parse(fs.readFileSync(f, 'utf8')).assets || []) for (const x of a.files || []) known.set(x.url, x.sha256);
}

async function getJson(url) {
    for (let k = 0; ; k++) {
        try { const r = await fetch(url, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(`${r.status}`); return await r.json(); } catch (e) {
            if (k >= 3) throw new Error(`${url}: ${e.message}`);
            await new Promise((s) => setTimeout(s, 1500 * (k + 1)));
        }
    }
}
async function download(url, file, wantMd5 = null) {
    let buf = null;
    if (fs.existsSync(file) && fs.statSync(file).size > 0) buf = fs.readFileSync(file);
    else if (flag('check')) throw new Error(`missing ${rel(file)} (run without --check)`);
    else {
        for (let k = 0; ; k++) {
            try { const r = await fetch(url, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(`${r.status}`); buf = Buffer.from(await r.arrayBuffer()); break; } catch (e) {
                if (k >= 3) throw new Error(`${url}: ${e.message}`);
                await new Promise((s) => setTimeout(s, 2000 * (k + 1)));
            }
        }
        fs.writeFileSync(file, buf);
    }
    const h = sha256(buf);
    if (wantMd5 && md5(buf) !== wantMd5) { fs.rmSync(file); throw new Error(`${url}: MD5 differs from the one Poly Haven lists (removed; run again)`); }
    const was = known.get(url);
    if (was && was !== h && !flag('update')) throw new Error(`${url}: SHA-256 ${h} differs from the manifest (${was}); delete ${rel(file)} and run again, or pass --update`);
    return { url, sha256: h, bytes: buf.length };
}
function python(jobs) {
    const jf = path.join(OUT, `jobs_${process.pid}.json`);
    fs.writeFileSync(jf, JSON.stringify(jobs));
    const r = spawnSync('python3', ['-I', path.join(TOOLS, 'convert_images.py'), jf], { encoding: 'utf8', maxBuffer: 1 << 26 });
    fs.rmSync(jf, { force: true });
    if (r.status !== 0) throw new Error(`convert_images.py failed: ${r.stderr || r.error}`);
    const out = JSON.parse(r.stdout);
    out.forEach((o) => { if (o.error) throw new Error(o.error); });
    return out;
}
const outInfo = (file) => { const b = fs.readFileSync(file); return { file: rel(file), bytes: b.length, sha256: sha256(b) }; };

let phTex = null;
// The sizes of one set: [colour, normal map, occlusion + roughness] (0: none)
export function hdSizes(t) {
    const [c, n, a] = HD_SETS[t.cls] || HD_SETS.std;
    return [c, n || (HD_NOR_USES.includes(t.use) ? 2048 : 0), a];
}

// ------------------------------------------------------------------ one texture set
async function textureSet(t) {
    const [cres, nres, ares] = hdSizes(t);
    const outs = { col: path.join(TEX, `${t.id}_col.ktx2`), nor: nres ? path.join(TEX, `${t.id}_nor.ktx2`) : null, ar: path.join(TEX, `${t.id}_ar.ktx2`) };
    const cfg = JSON.stringify([cres, nres, ares, !!t.gray, 'uastc-fast', 1]);
    const entFile = path.join(ENT, `texture_${t.id}.json`);
    if (!flag('force') && fs.existsSync(entFile)) {
        const old = JSON.parse(fs.readFileSync(entFile, 'utf8'));
        if (old.cfg === cfg && Object.values(outs).filter(Boolean).every((f) => fs.existsSync(f))) return old;
    }
    const entry = { id: t.id, type: 'texture', use: t.use, licence: 'CC0 1.0', files: [], hd: true };
    const job = { op: 'set', png: true, out: path.join(PNG, t.id), res: cres, nres: nres || 1024, ares, gray: !!t.gray, q: 90, qn: 90, qa: 90 };
    const need = Math.max(cres, nres, ares);
    if (t.src === 'ph') {
        phTex = phTex || await getJson('https://api.polyhaven.com/assets?t=textures');
        const info = phTex[t.id];
        if (!info) throw new Error(`Poly Haven has no texture ${t.id}`);
        entry.name = info.name; entry.source = 'Poly Haven'; entry.page = `https://polyhaven.com/a/${t.id}`;
        entry.authors = Object.keys(info.authors || {});
        const files = await getJson(`https://api.polyhaven.com/files/${t.id}`);
        // each map at the smallest original at least as large as wanted (4k for a 4096 px colour)
        const pick = async (map, size) => {
            const tiers = size > 2048 ? ['4k', '2k'] : size > 1024 ? ['2k', '4k', '1k'] : ['1k', '2k'];
            for (const r of tiers) {
                const f = files[map] && files[map][r] && files[map][r].jpg;
                if (!f) continue;
                const file = path.join(SRC, 'ph', path.basename(f.url));
                entry.files.push(await download(f.url, file, f.md5));
                return file;
            }
            return null;
        };
        job.col = await pick('Diffuse', cres);
        job.nor = await pick('nor_gl', nres || 1024);
        job.arm = await pick('arm', ares);
        if (!job.arm) { job.ao = await pick('AO', ares); job.rough = await pick('Rough', ares); }
        if (!job.col || !job.nor) throw new Error(`${t.id}: colour or normal map missing upstream`);
    } else {
        const tag = need > 2048 ? '4K' : '2K';
        const url = `https://ambientcg.com/get?file=${t.id}_${tag}-JPG.zip`;
        const zip = path.join(SRC, 'acg', `${t.id}_${tag}-JPG.zip`);
        entry.files.push(await download(url, zip));
        const dir = path.join(SRC, 'acg', `${t.id}_${tag}`);
        const [{ files }] = python([{ op: 'unzip', zip, dir }]);
        const find = (tg) => { const f = files.find((n) => n.replace(/\.(jpg|png)$/i, '').endsWith(`_${tg}`)); return f ? path.join(dir, f) : null; };
        entry.name = t.id; entry.source = 'ambientCG'; entry.page = `https://ambientcg.com/a/${t.id}`; entry.authors = ['ambientCG (Lennart Demes)'];
        job.col = find('Color'); job.nor = find('NormalGL'); job.rough = find('Roughness'); job.ao = find('AmbientOcclusion');
        if (!job.col || !job.nor) throw new Error(`${t.id}: colour or normal map missing in the zip`);
    }
    const [r] = python([job]);
    const m = await ktx2Encoder();
    const t0 = Date.now();
    fs.writeFileSync(outs.col, encodeKtx2(m, ktx2Pixels(`${job.out}_col.png`, 'rgb', cres), { srgb: true, mode: 'uastc', fast: true }));
    if (outs.nor) fs.writeFileSync(outs.nor, encodeKtx2(m, ktx2Pixels(`${job.out}_nor.png`, 'xy', nres), { srgb: false, mode: 'uastc', fast: true }));
    fs.writeFileSync(outs.ar, encodeKtx2(m, ktx2Pixels(`${job.out}_ar.png`, 'xy', ares), { srgb: false, mode: 'uastc', fast: true }));
    if (!flag('keep-png')) for (const k of ['col', 'nor', 'ar']) fs.rmSync(`${job.out}_${k}.png`, { force: true });
    Object.assign(entry, { cls: t.cls, col: cres, nor: nres, ar: ares, tile: t.tile, gray: !!t.gray, cfg, meta: { avg: r.avg, rough: r.rough }, encodeSeconds: Math.round((Date.now() - t0) / 1000), outputs: Object.values(outs).filter(Boolean).map(outInfo) });
    fs.writeFileSync(entFile, JSON.stringify(entry));
    return entry;
}

async function shardMain() {
    const list = TEXTURES.filter((t) => !ONLY || ONLY.has(t.id));
    const k = +SHARD;
    for (let i = 0; i < list.length; i++) {
        if (i % OF !== k) continue;
        try {
            const e = await textureSet(list[i]);
            console.log(`[hd ${k}] texture ${list[i].id.padEnd(28)} ${(e.outputs.reduce((s, o) => s + o.bytes, 0) / 1048576).toFixed(1).padStart(5)} MB`);
        } catch (e) { console.error(`[hd ${k}] texture ${list[i].id} FAILED: ${e.message}`); process.exitCode = 1; }
    }
}

async function main() {
    const t0 = Date.now();
    if (!flag('no-textures')) {
        const jobs = Math.max(1, Math.min(4, +opt('jobs') || os.cpus().length - 1));
        const extra = [...(ONLY ? ['--only', [...ONLY].join(',')] : []), ...(flag('force') ? ['--force'] : []), ...(flag('keep-png') ? ['--keep-png'] : []), ...(flag('check') ? ['--check'] : []), ...(flag('update') ? ['--update'] : [])];
        const codes = await Promise.all(Array.from({ length: jobs }, (_, k) => new Promise((ok) => {
            const c = spawn(process.execPath, [fileURLToPath(import.meta.url), '--shard', String(k), '--of', String(jobs), ...extra], { stdio: 'inherit' });
            c.on('exit', (code) => ok(code));
        })));
        if (codes.some((c) => c !== 0)) console.warn('some texture sets failed (see above); the others are kept');
    }
    // the models, by the full build's own converter (web/assets/hdmodels/)
    if (!flag('no-models')) {
        const r = spawnSync(process.execPath, [path.join(TOOLS, 'fetch_assets.mjs'), '--profile', 'hdmodels', ...(flag('check') ? ['--check'] : [])], { stdio: 'inherit' });
        if (r.status !== 0) console.warn('fetch_assets.mjs --profile hdmodels failed (see above)');
    }
    // the index and the manifest
    const textures = TEXTURES.map((t) => { const f = path.join(ENT, `texture_${t.id}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }).filter(Boolean);
    const mm = path.join(ASSETS, 'hdmodels', 'MANIFEST.json');
    const models = fs.existsSync(mm) ? JSON.parse(fs.readFileSync(mm, 'utf8')).assets.filter((a) => a.type === 'model') : [];
    for (const m of models) {
        // the converted file goes into the HD folder
        for (const o of m.outputs) {
            const from = path.join(WEB, o.file), to = path.join(MOD, path.basename(o.file));
            if (fs.existsSync(from)) fs.copyFileSync(from, to);
            o.file = rel(to);
        }
        delete m.bytesInPage;
    }
    const index = {
        edition: 'hd',
        textures: textures.map((a) => ({ use: a.use, id: a.id, cls: a.cls, col: a.col, nor: a.nor, ar: a.ar, avg: a.meta.avg, rough: a.meta.rough })),
        models: models.map((a) => ({ id: a.id, of: a.of, share: a.share, objects: a.objects })),
        files: [...textures, ...models].flatMap((a) => a.outputs.map((o) => ({ name: path.basename(o.file), file: o.file, bytes: o.bytes }))),
    };
    fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
    const assets = [...textures, ...models];
    const total = assets.reduce((s, a) => s + a.outputs.reduce((t, o) => t + o.bytes, 0), 0);
    if (!flag('check')) fs.writeFileSync(MANIFEST, JSON.stringify({
        profile: 'hd',
        note: 'Every asset of the HD edition of SBS - Sandbox Simulator (the desktop app only). All are CC0 1.0 (public domain) from Poly Haven and ambientCG. "files" are the downloads with their SHA-256; "outputs" are the converted files that ship next to the game (not inside it) and stream in while it runs. Texture sets are KTX2 UASTC with Zstandard; models are .glb with three levels of detail and WebP textures; "of" names the full-build models each one is a variant of. Written by web/tools/fetch_hd_assets.mjs.',
        licence: 'CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/)',
        totalOutputBytes: total,
        assets: assets.map((a) => { const { cfg, ...rest } = a; return rest; }),
    }, null, 1) + '\n');
    console.log(`HD pack: ${textures.length} texture sets, ${models.length} models, ${(total / 1048576).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    const missingT = TEXTURES.filter((t) => !textures.find((x) => x.id === t.id)).map((t) => t.id);
    const missingM = HD_MODELS.filter((m) => !models.find((x) => x.id === m.id)).map((m) => m.id);
    if (missingT.length || missingM.length) console.log(`not yet fetched: ${[...missingT, ...missingM].join(', ')}`);
}

(SHARD !== null ? shardMain() : main()).catch((e) => { console.error('fetch_hd_assets failed:', e.message); process.exit(1); });
