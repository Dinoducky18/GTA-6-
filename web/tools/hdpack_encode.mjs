// SBS - Sandbox Simulator: the pictures of the rebuilt HD texture pack (round 26).
//
//   node web/tools/fetch_hd_assets.mjs --no-models       first: the HD sources (Poly Haven, ambientCG; CC0 1.0)
//   node web/tools/hdpack_encode.mjs [--jobs 4] [--only id,id] [--force]
//
// What it makes (web/assets/ is not committed except the manifests):
//   web/assets/hd/pack/tex/<id>_col.webp    the colour, 2048 px (the roofs, only ever seen from afar: 1024 px)
//   web/assets/hd/pack/tex/<id>_nor.webp    the normal map's x and y side by side (2048 px each), one grey picture
//   web/assets/hd/pack/tex/<id>_ar.webp     occlusion and roughness side by side (1024 px each), one grey picture
//   web/assets/hd/pack/index.json           every set: its use, class, sizes, and each picture's WebP quality and PSNR
//   web/assets/MANIFEST-HDPACK.json         every set's source page, authors, licence, downloads and outputs with SHA-256
//                                           (committed)
//
// Why WebP (web/tools/hdpack_webp.py; REPORT-sbs-r26-hdpack.md 5.1): the surfaces are photographs, and on them the GPU
// formats the game can read straight from a file (UASTC, XUASTC, XUBC7) keep 46 dB at 4.7 MB a 2048 px colour map, or
// fall to 33-39 dB to save a quarter. WebP keeps 42-43 dB at 1.7-2.0 MB. The game turns a picture into BC7 / BC5 on the
// player's computer, in a worker, as the set streams in (assets/hdpackimg.js: about half a second a map), with the same
// Basis Universal encoder it already has for the AI enhancer: nothing new is added to the game.
// Each picture takes the lowest WebP quality that reaches its target fidelity (TARGET below): calm surfaces take few
// bytes and busy ones more, for the same look.
//
// Sources: the same as the HD edition's (assets.config.mjs TEXTURES, MANIFEST-HD.json): Poly Haven 2k originals for every
// map (fetched here when fetch_hd_assets.mjs took only 1k ones), ambientCG 2K zips. All CC0 1.0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TEXTURES } from './assets.config.mjs';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(TOOLS);
const ASSETS = path.join(WEB, 'assets'), SRC = path.join(ASSETS, 'src');
const ENT = path.join(ASSETS, 'hd', 'entries');
export const PACK_SRC = path.join(ASSETS, 'hd', 'pack');
const OUT = path.join(PACK_SRC, 'tex');
const MANIFEST = path.join(ASSETS, 'MANIFEST-HDPACK.json');
const UA = 'asset-fetch/1.0';
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const flag = (n) => args.includes(`--${n}`);
const rel = (p) => path.relative(WEB, p).split(path.sep).join('/');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

// The fidelity each picture must reach (PSNR in dB against the source at the stored size), and the WebP quality range.
// (colour 46 dB on its brightness: about what the old pack's UASTC files keep after the GPU's own BC7 step; the normal
// maps 44.5 dB; occlusion and roughness 45 dB. At these the 72 sets the HD build leaves out take about 330 MB, under the
// 395 MB a pack may have. REPORT-sbs-r26-hdpack.md 5.1 has the measurements behind these numbers)
export const TARGET = { col: 46.0, nor: 44.5, ar: 45.0 };
const QMIN = 80, QMAX = 97;
// Surfaces only ever seen from far away (the roofs: from the street they are out of sight, from the air far below):
// colour stored at 1024 px (the game enlarges it for its 2048 px slot) and no normal map of their own.
export const FAR_USES = new Set(['rooftile', 'slate', 'roofOld', 'roofing', 'roofSpanish', 'roofMetal', 'roofSlate2']);
export const sizesOf = (t) => (FAR_USES.has(t.use) ? { col: 1024, nor: 0, ar: 1024 } : { col: 2048, nor: 2048, ar: 1024 });

async function download(url, file, md5 = null) {
    if (fs.existsSync(file) && fs.statSync(file).size > 0) { const b = fs.readFileSync(file); return { url, sha256: sha256(b), bytes: b.length }; }
    let buf = null;
    for (let k = 0; ; k++) {
        try { const r = await fetch(url, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(`${r.status}`); buf = Buffer.from(await r.arrayBuffer()); break; } catch (e) {
            if (k >= 3) throw new Error(`${url}: ${e.message}`);
            await new Promise((s) => setTimeout(s, 2000 * (k + 1)));
        }
    }
    if (md5 && crypto.createHash('md5').update(buf).digest('hex') !== md5) throw new Error(`${url}: MD5 differs from the one Poly Haven lists`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buf);
    return { url, sha256: sha256(buf), bytes: buf.length };
}
const phFiles = new Map();
async function phList(id) {
    if (!phFiles.has(id)) {
        let j = null;
        for (let k = 0; !j; k++) { try { const r = await fetch(`https://api.polyhaven.com/files/${id}`, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(`${r.status}`); j = await r.json(); } catch (e) { if (k >= 3) throw e; await new Promise((s) => setTimeout(s, 1500)); } }
        phFiles.set(id, j);
    }
    return phFiles.get(id);
}

// The source files of one set, at least as large as wanted (downloaded when missing). Returns { job, files }.
async function sources(t, sz) {
    const ent = path.join(ENT, `texture_${t.id}.json`);
    const meta = fs.existsSync(ent) ? JSON.parse(fs.readFileSync(ent, 'utf8')) : null;
    const files = [];
    const job = {};
    if (t.src === 'ph') {
        const list = await phList(t.id);
        const pick = async (map, size) => {
            const tiers = size > 1024 ? ['2k', '4k'] : ['1k', '2k'];
            for (const r of tiers) {
                const f = list[map] && list[map][r] && list[map][r].jpg;
                if (!f) continue;
                const file = path.join(SRC, 'ph', path.basename(f.url));
                files.push(await download(f.url, file, f.md5));
                return file;
            }
            return null;
        };
        job.col = await pick('Diffuse', sz.col);
        job.nor = await pick('nor_gl', Math.max(sz.nor, 1024));
        job.arm = await pick('arm', sz.ar);
        if (!job.arm) { job.ao = await pick('AO', sz.ar); job.rough = await pick('Rough', sz.ar); }
    } else {
        const dir = path.join(SRC, 'acg', `${t.id}_2K`);
        if (!fs.existsSync(dir)) throw new Error(`${t.id}: ${rel(dir)} is missing (run node web/tools/fetch_hd_assets.mjs first)`);
        const names = fs.readdirSync(dir);
        const find = (tg) => { const f = names.find((n) => n.replace(/\.(jpg|png)$/i, '').endsWith(`_${tg}`)); return f ? path.join(dir, f) : null; };
        job.col = find('Color'); job.nor = find('NormalGL'); job.rough = find('Roughness'); job.ao = find('AmbientOcclusion');
        const zip = path.join(SRC, 'acg', `${t.id}_2K-JPG.zip`);
        if (fs.existsSync(zip)) { const b = fs.readFileSync(zip); files.push({ url: `https://ambientcg.com/get?file=${t.id}_2K-JPG.zip`, sha256: sha256(b), bytes: b.length }); }
    }
    if (!job.col || !job.nor) throw new Error(`${t.id}: colour or normal map missing upstream`);
    return { job, files, meta };
}

function python(jobs) {
    return new Promise((ok, fail) => {
        const jf = path.join(os.tmpdir(), `sbs-hdpack-jobs-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
        fs.writeFileSync(jf, JSON.stringify(jobs));
        const c = spawn('python3', ['-I', path.join(TOOLS, 'hdpack_webp.py'), jf], { stdio: ['ignore', 'pipe', 'inherit'] });
        let out = '';
        c.stdout.on('data', (d) => { out += d; });
        c.on('exit', (code) => { fs.rmSync(jf, { force: true }); if (code !== 0) fail(new Error(`hdpack_webp.py failed (${code})`)); else ok(JSON.parse(out)); });
    });
}

async function main() {
    fs.mkdirSync(OUT, { recursive: true });
    const only = opt('only') ? new Set(opt('only').split(',')) : null;
    const jobsN = Math.max(1, Math.min(8, +opt('jobs') || Math.max(1, os.cpus().length)));
    const ixFile = path.join(PACK_SRC, 'index.json');
    const old = fs.existsSync(ixFile) ? JSON.parse(fs.readFileSync(ixFile, 'utf8')) : { sets: [] };
    const done = new Map(old.sets.map((s) => [s.id, s]));
    const cfgOf = (t) => JSON.stringify([sizesOf(t), TARGET, QMIN, QMAX, !!t.gray]);
    const todo = TEXTURES.filter((t) => (!only || only.has(t.id)) && (flag('force') || !done.has(t.id) || done.get(t.id).cfg !== cfgOf(t) || !['col', 'nor', 'ar'].every((k) => !sizesOf(t)[k] || fs.existsSync(path.join(OUT, `${t.id}_${k}.webp`)))));
    console.log(`HD pack pictures: ${todo.length} of ${TEXTURES.length} sets to make, ${jobsN} at a time`);
    const t0 = Date.now();
    let next = 0;
    const work = async () => {
        while (next < todo.length) {
            const t = todo[next++], sz = sizesOf(t);
            try {
                const { job, files, meta } = await sources(t, sz);
                const [r] = await python([{ id: t.id, ...job, gray: !!t.gray, out: path.join(OUT, t.id), cres: sz.col, nres: sz.nor, ares: sz.ar, target: TARGET, qmin: QMIN, qmax: QMAX }]);
                if (r.error) throw new Error(r.error);
                const outputs = Object.keys(r.maps).map((k) => { const f = path.join(OUT, `${t.id}_${k}.webp`), b = fs.readFileSync(f); return { file: rel(f), bytes: b.length, sha256: sha256(b) }; });
                done.set(t.id, { id: t.id, use: t.use, cls: t.cls, tile: t.tile, gray: !!t.gray, col: sz.col, nor: sz.nor, ar: sz.ar, enc: 'webp', maps: r.maps, avg: r.avg, rough: r.rough, cfg: cfgOf(t),
                    source: meta ? meta.source : (t.src === 'ph' ? 'Poly Haven' : 'ambientCG'), page: meta ? meta.page : (t.src === 'ph' ? `https://polyhaven.com/a/${t.id}` : `https://ambientcg.com/a/${t.id}`), authors: meta ? meta.authors : [], name: meta ? meta.name : t.id, files, outputs });
                const mb = outputs.reduce((a, o) => a + o.bytes, 0) / 1e6;
                console.log(`  ${t.id.padEnd(28)} ${mb.toFixed(2).padStart(5)} MB  ${Object.entries(r.maps).map(([k, m]) => `${k} q${m.q} ${m.psnr} dB ${(m.bytes / 1e6).toFixed(2)} MB`).join(', ')}`);
            } catch (e) { console.error(`  ${t.id} FAILED: ${e.message}`); process.exitCode = 1; }
        }
    };
    await Promise.all(Array.from({ length: jobsN }, work));
    const sets = TEXTURES.map((t) => done.get(t.id)).filter(Boolean);
    fs.writeFileSync(ixFile, JSON.stringify({ format: 'sbs-hdpack-src', version: 1, target: TARGET, sets }, null, 1));
    const total = sets.reduce((a, s) => a + s.outputs.reduce((b, o) => b + o.bytes, 0), 0);
    fs.writeFileSync(MANIFEST, JSON.stringify({
        profile: 'hdpack',
        note: 'The pictures of the HD texture pack (round 26): every texture set of the HD edition again as WebP (colour; the normal map and the occlusion + roughness as grey pictures with their two channels side by side), each at the lowest WebP quality that reaches its target PSNR. All CC0 1.0 (public domain) from Poly Haven and ambientCG. "files" are the downloads with their SHA-256; "outputs" the pictures that go into the pack. Written by web/tools/hdpack_encode.mjs.',
        licence: 'CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/)',
        target: TARGET, totalOutputBytes: total,
        assets: sets.map(({ cfg, ...rest }) => rest),
    }, null, 1) + '\n');
    console.log(`HD pack pictures: ${sets.length} sets, ${(total / 1e6).toFixed(1)} MB in ${Math.round((Date.now() - t0) / 1000)} s`);
    const missing = TEXTURES.filter((t) => !done.has(t.id)).map((t) => t.id);
    if (missing.length) console.log(`missing: ${missing.join(', ')}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error('hdpack_encode failed:', e.message); process.exit(1); });
