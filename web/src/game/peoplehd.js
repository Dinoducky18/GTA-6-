// People HD (round 25): the close-up texture sets of the people, made by web/tools/people_hd.py from the people pack's
// own CC0 sources, and a small pool that streams the largest of them to the people nearest the camera.
//
// One array texture (one sampler in the people's shaders, so no shader reads more textures than before plus one):
//   layer 0   the skin's fine detail, shared by every skin: tilt (pores, the criss-cross grooves of skin, lip lines,
//             the crease of the eyelid, knuckles, rings of the neck), roughness, cavity
//   layer 1   sixteen fabrics in a 4 x 4 grid (weaves, knits, leather, felt ...): tilt, shading between threads, sheen
//   layer 2.. the pool: a skin's colour at 2048 px for the nearest people (High: 2 at once, Ultra: 4); everyone else,
//             and everyone at Medium and Low, keeps the 1024 / 512 px skins of the people pack
//
// By edition (window.__NH_EDITION, and what the page carries):
//   HD and the desktop app   2048 px layers from files beside the page (<script id="nh-peoplehd">), streamed
//   Full                     1024 px layers in the people pack itself (phd_detail_1024, phd_fabric_1024): no pool
//   Light with the Content   the same 1024 px layers, from the pack (assets/lookpack.js hands them to humanpack.js)
//   pack's people
//   Mini                     realistic people are off by default (Settings); with them on, as Light
//   none of the files        nothing changes: the shaders keep the procedural detail of round 22 (uHDInfo.x = 0)
//
// A skin's 2048 px colour goes to the card a band of rows at a time (no more than UP_BYTES or UP_MS a frame); when the
// whole picture is there the card makes the smaller mip levels itself, and only then is the slot used. (The browser's
// own resizing of a picture multiplies its colour by its alpha first: where a skin's alpha, the thickness of the flesh,
// is low, the colour of every smaller level would be lost; the card's mip levels are made from the stored values.)
// One load at a time; a slot that nobody near used this frame is the one replaced. Nothing is allocated per frame.
import * as THREE from 'three';

export const HD_POOL = { verylow: 0, low: 0, medium: 0, high: 2, ultra: 4 };
const UP_BYTES = 2 << 20, UP_MS = 3;

function readList() {
    try { const el = typeof document !== 'undefined' && document.getElementById('nh-peoplehd'); return el ? JSON.parse(el.textContent) : null; } catch (e) { return null; }
}

export class PeopleHD {
    // pack: the people pack (its images may hold the 1024 px layers); quality: the game's level
    constructor(pack, quality) {
        this.pack = pack;
        this.list = readList();
        // the shared layers as images decoded by humanpack.js (Full, Light with the Content pack)
        const img = pack && pack.images;
        this.small = img && img.get('phd_detail_1024.webp') ? { detail: img.get('phd_detail_1024.webp'), fabric: img.get('phd_fabric_1024.webp') || null } : null;
        this.stats = { on: false, size: 0, layers: 0, slots: 0, ready: 0, loads: 0, fails: 0, bytes: 0, gpuBytes: 0, lastMs: 0, maxUpMs: 0, used: 0, source: this.list ? 'files' : this.small ? 'pack' : 'none', reason: '' };
        this.info = new THREE.Vector4(0, 0, 0, 0);      // x: the shared layers are there; y: they are the large size (texture pores replace the drawn ones); z: fabrics there
        this.tex = null; this.R = null;
        this.setQuality(quality);
        this.frame = 0;
        this.jobs = [];      // uploads waiting: { layer, levels: [ImageBitmap], up, done }
        this.loading = null;
    }
    // what the level asks for (the texture is made again on the next frame if that changes it)
    setQuality(q) {
        const big = !!this.list && (q === 'high' || q === 'ultra');
        const has = big || !!this.small || (!!this.list && q !== 'low' && q !== 'verylow');
        const size = !has || q === 'low' || q === 'verylow' ? 0 : big ? (this.list.size || 2048) : 1024;
        const slots = big && this.list.skins && this.list.skins.length ? (HD_POOL[q] || 0) : 0;      // (a build without the 2048 px skins: no pool)
        if (this.want && this.want.size === size && this.want.slots === slots) return;
        this.want = { size, slots, q };
        this.dirty = true;
    }
    // a 1 x 1 stand-in until the real texture is made (the shaders always have something bound)
    placeholder() {
        if (this.ph) return this.ph;
        const t = new THREE.DataArrayTexture(new Uint8Array([128, 128, 140, 255, 128, 128, 140, 255]), 1, 1, 2);
        t.needsUpdate = true;
        return (this.ph = t);
    }
    texture() { return this.tex || this.placeholder(); }

    // -------------------------------------------------------------- the texture
    build(renderer) {
        this.dirty = false;
        this.dispose();
        const { size, slots } = this.want;
        this.slot = [];
        this.info.set(0, 0, 0, 0);
        Object.assign(this.stats, { on: false, size, slots, layers: 0, ready: 0, gpuBytes: 0 });
        if (!size) { this.stats.reason = this.stats.source === 'none' ? 'no People HD files in this build' : 'off at this quality'; this.onChange && this.onChange(); return; }
        const layers = 2 + slots;
        // (three.js allocates every level of every layer with texStorage3D and uploads layer 0 from this; the rest is
        // filled here, layer by layer and level by level)
        const t = new THREE.DataArrayTexture(new Uint8Array(size * size * 4), size, size, layers);
        t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace;
        t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.flipY = false;
        t.addLayerUpdate(0); t.needsUpdate = true;
        try { renderer.initTexture(t); } catch (e) { this.stats.reason = `the card refused the texture: ${e.message}`; return; }
        t.image.data = new Uint8Array(4);      // (nothing kept in memory: never uploaded again by three.js)
        t.clearLayerUpdates();
        this.tex = t; this.R = renderer;
        let lv = 0; for (let w = size; w >= 1; w >>= 1) lv++;
        this.levels = lv;
        this.stats.gpuBytes = Math.round(size * size * 4 * layers * 4 / 3);
        this.stats.layers = layers; this.stats.on = true; this.stats.reason = '';
        for (let i = 0; i < slots; i++) this.slot.push({ layer: 2 + i, skin: -1, ready: false, used: -1 });
        // the shared layers
        const src = size > 1024 && this.list ? { detail: this.list.detail[String(size)], fabric: this.list.fabric[String(size)] } : this.list && !this.small ? { detail: this.list.detail['1024'], fabric: this.list.fabric['1024'] } : null;
        const put = (layer, what) => {
            const p = src ? this.fetchBitmap(src[what]) : Promise.resolve(this.small && this.small[what]);
            p.then((bmp) => { if (!bmp || this.tex !== t) return; return this.mips(bmp, size, !src).then((levels) => { if (this.tex === t) this.jobs.push({ layer, levels, up: null, done: () => { if (what === 'detail') { this.info.x = 1; this.info.y = size > 1024 ? 1 : 0; } else this.info.z = 1; this.onChange && this.onChange(); } }); }); })
                .catch((e) => { this.stats.fails++; this.stats.reason = `${what}: ${e.message}`; });
        };
        put(0, 'detail'); put(1, 'fabric');
        this.onChange && this.onChange();
    }
    dispose() {
        if (this.tex) { this.tex.dispose(); this.tex = null; }
        for (const j of this.jobs) for (const b of j.levels) b.close && b.close();
        this.jobs.length = 0;
        this.loading = null;
    }
    fetchBitmap(name) {
        const url = (this.list.base || 'assets/peoplehd/') + encodeURIComponent(name);
        return fetch(url).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.blob(); }).then((b) => { this.stats.bytes += b.size; return createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); });
    }
    // the picture at the layer's size (as a list of levels: only the largest; the card makes the rest, see upload())
    async mips(bmp, size, keep) {
        let first = bmp;
        if (bmp.width !== size || bmp.height !== size) first = await createImageBitmap(bmp, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        if (first !== bmp && !keep && bmp.close) bmp.close();
        return [first];
    }

    // -------------------------------------------------------------- every frame
    // Called once a frame before the people are written (humans.end): makes the texture if the level changed, and
    // sends the next piece of a waiting upload.
    begin(renderer) {
        this.frame++;
        this.stats.used = 0;
        if (!renderer) return;
        if (this.dirty) this.build(renderer);
        if (this.jobs.length) this.upload();
    }
    // The pool's layer for someone at the nearest level with this skin, or 0 (the 1024 px skins). Called nearest
    // first, so the first `slots` different skins near the camera are the ones that get a slot.
    slotFor(skin) {
        const S = this.slot;
        if (!S || !S.length || !this.list) return 0;
        for (let i = 0; i < S.length; i++) {
            const s = S[i];
            if (s.skin === skin) { s.used = this.frame; if (s.ready) { this.stats.used++; return s.layer; } return 0; }
        }
        // not in the pool: load it into a slot nobody used this frame (the one longest unused)
        if (this.loading) return 0;
        let pick = null;
        for (let i = 0; i < S.length; i++) { const s = S[i]; if (s.used < this.frame - 1 && (!pick || s.used < pick.used)) pick = s; }
        if (!pick) return 0;
        this.load(pick, skin);
        return 0;
    }
    load(slot, skin) {
        const name = this.list.skins && this.list.skins[skin];
        if (!name) return;
        slot.skin = skin; slot.ready = false; slot.used = this.frame;
        const t = this.tex, t0 = performance.now();
        this.loading = slot;
        this.fetchBitmap(name).then((bmp) => this.mips(bmp, this.want.size, false)).then((levels) => {
            if (this.tex !== t || slot.skin !== skin) { for (const b of levels) b.close && b.close(); this.loading = null; return; }
            this.jobs.push({ layer: slot.layer, levels, up: null, done: () => { slot.ready = true; this.loading = null; this.stats.loads++; this.stats.ready = this.slot.filter((s) => s.ready).length; this.stats.lastMs = Math.round(performance.now() - t0); } });
        }).catch((e) => { this.stats.fails++; this.stats.reason = `${name}: ${e.message}`; slot.skin = -1; this.loading = null; });
    }
    // the next piece of the first waiting upload: smallest level first, the large ones in bands of rows
    upload() {
        const R = this.R, gl = R.getContext(), props = R.properties.get(this.tex);
        if (!props.__webglTexture) return;
        const job = this.jobs[0], t0 = performance.now();
        R.state.bindTexture(gl.TEXTURE_2D_ARRAY, props.__webglTexture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        const up = job.up || (job.up = { i: 0, y: 0 });
        let bytes = 0;
        while (up.i >= 0) {
            const b = job.levels[up.i], w = b.width, h = b.height, whole = w * h * 4 <= UP_BYTES;
            if (whole) { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, up.i, 0, 0, job.layer, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); bytes += w * h * 4; up.i--; }
            else {
                // a band of rows (the browser cuts it from the bitmap: WebGL 2's unpack rows and skip)
                const rows = Math.max(1, Math.min(h - up.y, Math.floor((UP_BYTES - bytes) / (w * 4))));
                gl.pixelStorei(gl.UNPACK_ROW_LENGTH, w); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, up.y);
                gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, up.i, 0, up.y, job.layer, w, rows, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
                gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
                bytes += w * rows * 4; up.y += rows;
                if (up.y >= h) { up.i--; up.y = 0; }
            }
            if (up.i >= 0 && (bytes >= UP_BYTES || performance.now() - t0 > UP_MS)) break;
        }
        const ms = performance.now() - t0;
        if (ms > this.stats.maxUpMs) this.stats.maxUpMs = ms;
        if (up.i < 0) {
            // the smaller levels, made by the card from what is stored (every layer's: those not changed come out the same)
            const t1 = performance.now();
            gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
            this.stats.mipMs = Math.max(this.stats.mipMs || 0, performance.now() - t1);
            this.jobs.shift(); for (const b of job.levels) b.close && b.close(); job.done();
        }
    }
}
