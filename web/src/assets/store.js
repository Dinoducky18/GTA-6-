// The assets embedded in the page by web/build.mjs: an index (JSON) and one inert
// <script type="application/octet-stream"> block of base64 per file. Nothing here touches
// the network: a block is decoded to a Blob the first time something asks for it, and
// its text is dropped from the page as soon as that is done. A lite build has no index
// and every question here answers "no".

let index;      // undefined: not looked yet; null: a lite build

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

// The bytes of one embedded file (Uint8Array). The block leaves the page.
export function assetBytes(name) {
    const ix = assetIndex();
    const f = ix && ix.byName.get(name);
    if (!f) throw new Error(`asset ${name} is not in this build`);
    if (f.data) return f.data;
    const el = document.getElementById(f.id);
    if (!el) throw new Error(`asset ${name}: its block has already been released`);
    const data = decode(el.textContent);
    el.remove();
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
        const el = document.getElementById(f.id);
        if (el) el.remove();
    }
}
