// The assets embedded in the page by web/build.mjs: an index (JSON) and one inert
// <script type="application/octet-stream"> block of base64 per file. Nothing here touches
// the network: a block is decoded to a Blob the first time something asks for it, and
// its text is dropped from the page as soon as that is done. A lite build has no index
// and every question here answers "no".

let index;      // undefined: not looked yet; null: a lite build
// (round 24) the Look pack (assets/lookpack.js): a function that takes the page's index (or null) and returns the one to
// use, laid over it before anything reads an asset. Its files carry their bytes (data) and lp: true. Never set without a pack.
let overlay = null;
export function setAssetOverlay(fn) { overlay = fn; index = undefined; }

export function assetIndex() {
    if (index !== undefined) return index;
    index = null;
    try {
        const el = typeof document !== 'undefined' && document.getElementById('nh-assets');
        if (el) {
            index = JSON.parse(el.textContent);
            index.byName = new Map(index.files.map((f) => [f.name, f]));
        }
    } catch (e) {
        index = null;
    }
    if (overlay) {
        try { const o = overlay(index); if (o) { index = o; index.byName = new Map(index.files.map((f) => [f.name, f])); } } catch (e) { console.warn('Look pack not used: ' + (e && e.stack || e)); }
        overlay = null;
    }
    return index;
}
export function hasAssets() { return !!assetIndex(); }
export function hasAsset(name) { const ix = assetIndex(); return !!ix && ix.byName.has(name); }

const MIME = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', glb: 'model/gltf-binary', json: 'application/json' };

function decode(text) {
    if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(text);
    const bin = atob(text);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

// HD edition (desktop app, web/build.mjs --hd): the index lists files by address (f.url, relative to the
// page: app://hd/assets/...) instead of blocks in the page. They are read with fetch() before they are
// needed (prefetchAssets), held as bytes outside the script heap until their one reader takes them
// (assetBytes hands them over and forgets them), so nothing stays in memory after loading.
export function assetUrl(name) { const ix = assetIndex(); const f = ix && ix.byName.get(name); return f && f.url ? f.url : null; }
export const fetchStats = { files: 0, bytes: 0, ms: 0 };
export async function fetchBytes(url) {
    const t0 = performance.now();
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const b = new Uint8Array(await r.arrayBuffer());
    fetchStats.files++; fetchStats.bytes += b.byteLength; fetchStats.ms += performance.now() - t0;
    return b;
}
// Reads the named files (those the index has by address and not read yet), a few at a time.
// progress(fraction of the bytes) is called as they arrive.
export async function prefetchAssets(names, progress, parallel = 6) {
    const ix = assetIndex();
    if (!ix) return;
    const list = names.map((n) => ix.byName.get(n)).filter((f) => f && f.url && !f.data);
    const total = list.reduce((s, f) => s + (f.bytes || 0), 0) || 1;
    let got = 0, next = 0;
    const one = async () => {
        while (next < list.length) {
            const f = list[next++];
            f.data = await fetchBytes(f.url);
            got += f.bytes || 0;
            if (progress) progress(got / total);
        }
    };
    await Promise.all(Array.from({ length: Math.min(parallel, list.length) }, one));
}
// The bytes of one file, from the page or (HD) read already; fetched if need be.
export async function assetBytesAsync(name) {
    const ix = assetIndex();
    const f = ix && ix.byName.get(name);
    if (f && f.url && !f.data) f.data = await fetchBytes(f.url);
    return assetBytes(name);
}
export function isStreamedBuild() { const ix = assetIndex(); return !!(ix && ix.files.length && ix.files[0].url); }

// (round 20, AI textures: a copy of each source the AI enhancer will need, taken as the start reads it; see
// assets/aiupscale/index.js. null: no copies.)
let assetTap = null;
export function setAssetTap(fn) { assetTap = fn; }

// The bytes of one embedded file (Uint8Array). The block leaves the page.
export function assetBytes(name) {
    const ix = assetIndex();
    const f = ix && ix.byName.get(name);
    if (!f) throw new Error(`asset ${name} is not in this build`);
    if (f.url) {
        // (HD: handed over once; read again from the file if it is ever asked for twice)
        if (!f.data) throw new Error(`asset ${name}: not read yet (prefetchAssets or assetBytesAsync first)`);
        const d = f.data;
        f.data = null;
        return d;
    }
    // (round 24: a Look pack file is handed over once, like a block of the page)
    if (f.lp) {
        if (!f.data) throw new Error(`asset ${name}: already read`);
        const d = f.data;
        f.data = null;
        return d;
    }
    if (f.data) return f.data;
    const el = document.getElementById(f.id);
    if (!el) throw new Error(`asset ${name}: its block has already been released`);
    const data = decode(el.textContent);
    el.remove();
    if (assetTap) assetTap(name, data);
    return data;
}
export function assetBlob(name) {
    const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
    return new Blob([assetBytes(name)], { type: MIME[ext] || 'application/octet-stream' });
}

// Drops every block that was not needed (the textures a lower tier skips), so the page
// does not keep 100 MB of text for the whole session.
// keep: names to leave in the page for now (the props read after the start).
export function releaseAssets(keep = null) {
    const ix = assetIndex();
    if (!ix) return;
    for (const f of ix.files) {
        if (keep && keep.has(f.name)) continue;
        if (f.url || f.lp) { f.data = null; continue; }
        const el = document.getElementById(f.id);
        if (el) el.remove();
    }
}
