// Round 31: what the HD pack ("hd" kind, assets/packs.js) gives the look of the game, in every edition.
//
// The pack's look/index.json lists pictures made from the same CC0 originals the game's own textures come from
// (web/tools/packs/hd.mjs): the surface sets at twice the Light file's sizes (Light), photographs for the Mini edition
// (which otherwise paints its surfaces), and a sharper sky (every edition). hdLookApply() checks the index, reads each
// picture (its length and SHA-256 against the index), and lays them over the page's own asset index (store.js
// setAssetOverlay) before the surfaces are built: the set for the same use is replaced, nothing else changes. With the
// pack, the surfaces are built one texture tier higher (Light and Full: 2048 px for the most-seen sets at High), and the
// sky picture at its pack size.
// The Full (HD) edition's texture sets come through assets/hdpack.js (the same pack, hdpack/ inside it): here only its sky.
// Without the pack nothing here does anything: the game is exactly as before. No code comes from the pack, only pictures.
import { hasPack, packFile } from './packs.js';
import { assetIndex, setAssetOverlay } from './store.js';
import { MINI } from '../core/edition.js';

export const HDL = { on: false, sets: 0, bytes: 0, sky: 0, tierUp: 0, problem: '', ms: 0, models: 0, modelFor: {} };
// (round 31, the furniture) the pack's models read at the start, read into props after the surfaces (hdLookModels)
let modelList = [];
if (typeof window !== 'undefined') window.__NH_HDLOOK = HDL;
const FORMAT = 'sbs-hd-look', VERSION = 1;
const NAME_RE = /^(tex|sky)\/([A-Za-z0-9_-]{1,80}(_(col|nor|ar))?\.webp)$|^models\/([A-Za-z0-9_-]{1,80}\.glb)$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const MAX_FILE = 48 * 1048576, MAX_FILES = 400;

async function sha256Hex(bytes) {
    const su = typeof crypto !== 'undefined' && crypto.subtle;
    if (!su) return null;
    const d = new Uint8Array(await su.digest('SHA-256', bytes));
    let s = ''; for (let i = 0; i < d.length; i++) s += d[i].toString(16).padStart(2, '0');
    return s;
}
// the index's rules: returns the reason it is refused, or ''
export function checkLookIndex(ix) {
    if (!ix || ix.format !== FORMAT || ix.version !== VERSION) return 'not an SBS HD look index';
    if (!Array.isArray(ix.files) || !Array.isArray(ix.textures) || ix.files.length > MAX_FILES) return 'the index is incomplete';
    for (const f of ix.files) if (!f || !NAME_RE.test(f.path) || !Number.isInteger(f.bytes) || f.bytes < 1 || f.bytes > MAX_FILE || !SHA_RE.test(f.sha256)) return `file refused: ${String(f && f.path).slice(0, 80)}`;
    const names = new Set(ix.files.map((f) => f.path.slice(f.path.indexOf('/') + 1)));
    for (const t of ix.textures) {
        if (!t || typeof t.id !== 'string' || typeof t.use !== 'string' || !(t.res > 0) || !(t.tile > 0)) return 'a texture set is incomplete';
        for (const k of ['col', 'nor', 'ar']) if ((k === 'col' || t[k] > 0) && !names.has(`${t.id}_${k}.webp`)) return `a texture set has no ${k} picture`;
    }
    if (ix.panorama && !names.has(`${ix.panorama.id}.webp`)) return 'the sky picture is missing';
    if (ix.models !== undefined && (!Array.isArray(ix.models) || ix.models.some((m) => !m || typeof m.id !== 'string' || !Array.isArray(m.kinds) || !Array.isArray(m.objects) || !names.has(`${m.id}.glb`)))) return 'a model is incomplete';
    return '';
}

export async function hdLookApply() {
    if (typeof window === 'undefined' || !hasPack('hd')) return HDL;
    const t0 = performance.now();
    try {
        const raw = await packFile('hd', 'look/index.json');
        if (!raw) return HDL;
        const ix = JSON.parse(new TextDecoder().decode(new Uint8Array(raw)));
        // (integration) the older Look pack's index (no 'format': web/tools/packs/hd.mjs's fallback) is lookpack.js's to read
        if (ix && !ix.format && Array.isArray(ix.sets)) return HDL;
        const why = checkLookIndex(ix);
        if (why) { HDL.problem = why; console.warn(`HD pack look not used: ${why}`); return HDL; }
        // the Full edition's texture sets come from hdpack/ (assets/hdpack.js): here only its sky
        const hd = window.__NH_EDITION === 'hd';
        // (the models: the Full editions only, which draw the 3D furniture: hd, and the full build of the tests)
        const full = hd || window.__NH_EDITION === 'full';
        const want = ix.files.filter((f) => (!hd || !f.path.startsWith('tex/')) && (full || !f.path.startsWith('models/')));
        const data = new Map();
        for (const f of want) {
            const b = await packFile('hd', `look/${f.path}`);
            const u = b && new Uint8Array(b);
            if (!u || u.byteLength !== f.bytes) { HDL.problem = `${f.path} is missing or has the wrong size`; continue; }
            const h = await sha256Hex(u);
            if (h && h !== f.sha256) { HDL.problem = `${f.path} does not match its hash`; continue; }
            data.set(f.path.slice(f.path.indexOf('/') + 1), u);
        }
        const sets = hd ? [] : ix.textures.filter((t) => ['col', 'nor', 'ar'].every((k) => (k !== 'col' && !(t[k] > 0)) || data.has(`${t.id}_${k}.webp`)));
        const sky = ix.panorama && data.has(`${ix.panorama.id}.webp`) ? ix.panorama : null;
        modelList = full ? (ix.models || []).filter((m) => data.has(`${m.id}.glb`)).map((m) => ({ ...m, bytes: data.get(`${m.id}.glb`) })) : [];
        for (const m of modelList) data.delete(`${m.id}.glb`);
        if (!sets.length && !sky && !modelList.length) return HDL;
        // (over the index as it is now: the page's, with the Look pack's or the painted textures' already laid over it)
        const cur = assetIndex();
        setAssetOverlay(() => {
            const page = cur;
            const base = page ? { ...page, files: page.files.slice(), textures: page.textures.slice() } : { textures: [], atlases: [], models: [], panorama: null, detail: null, files: [] };
            const add = (name) => { const d = data.get(name); if (!d) return; const i = base.files.findIndex((f) => f.name === name); const f = { name, bytes: d.byteLength, data: d, lp: true }; if (i >= 0) base.files[i] = f; else base.files.push(f); };
            for (const t of sets) {
                const e = { id: t.id, use: t.use, cls: t.cls, res: t.res, nor: t.nor, ar: t.ar, tile: t.tile, gray: !!t.gray, avg: t.avg, rough: t.rough };
                const i = base.textures.findIndex((x) => x.use === t.use);
                if (i >= 0) base.textures[i] = e; else base.textures.push(e);
                for (const k of ['col', 'nor', 'ar']) add(`${t.id}_${k}.webp`);
            }
            if (sky) { base.panorama = sky.id; add(`${sky.id}.webp`); }
            return base;
        });
        Object.assign(HDL, { models: modelList.length });
        Object.assign(HDL, { on: true, sets: sets.length, sky: sky ? sky.width : 0, bytes: [...data.values()].reduce((n, d) => n + d.byteLength, 0) + modelList.reduce((n, m) => n + m.bytes.byteLength, 0), tierUp: sets.length && !MINI ? 1 : 0, ms: Math.round(performance.now() - t0) });
    } catch (e) { HDL.problem = `could not be read: ${e.message || e}`; console.warn('HD pack look:', e); }
    return HDL;
}

// After the surfaces and the build's own models (world/pbr/pbr.js): the pack's furniture read as props (assets/models.js, the
// same reader as the build's), and each kind it stands for named in HDL.modelFor (world/interiors/props.js draws that kind
// with it). load(m, bytes, out) is assets/models.js loadModelBytes with the texture tier; a model that cannot be read is left out.
export async function hdLookModels(models, load) {
    let n = 0;
    for (const m of modelList) {
        try {
            const out = {};
            await load({ id: m.id, objects: m.objects, lazy: true }, m.bytes, out);
            const name = out[m.id] ? m.id : Object.keys(out)[0];
            if (!name) continue;
            Object.assign(models, out);
            for (const k of m.kinds) (HDL.modelFor[k] || (HDL.modelFor[k] = [])).push(name);
            n++;
        } catch (e) { HDL.problem = `model ${m.id} could not be read: ${e.message || e}`; console.warn('HD pack look:', HDL.problem); }
        m.bytes = null;
    }
    HDL.modelsRead = n;
    modelList = [];
    return n;
}
