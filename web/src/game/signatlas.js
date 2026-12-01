// Round 16 (graphics load, item 7): the boards over shop doors in one texture.
//
// Every gun store, car dealer and brand store had its own 1024 x 128 texture and its own
// material (0.7 MB of graphics memory each with its smaller copies, and a texture and
// material switch for each board drawn). Now the boards share one 1024 x 1024 atlas of 32
// cells of 512 x 64 (5.3 MB in all) and ONE material. A board is written into its cell on
// the graphics card on its own (the atlas is never sent again whole once it is there).
// Past 32 boards a board gets its own texture, as before.

import * as THREE from 'three';

// (round 19: the desktop HD edition keeps every board at its full 1024 x 128 resolution: a 2048 x 2048 atlas, 21 MB)
const HD = typeof window !== 'undefined' && window.__NH_EDITION === 'hd';
const COLS = 2, ROWS = 16, CW = HD ? 1024 : 512, CH = HD ? 128 : 64;

export class SignAtlas {
    constructor(renderer) {
        this.renderer = renderer;
        this.free = [];
        for (let i = COLS * ROWS - 1; i >= 0; i--) this.free.push(i);
        this.canvas = document.createElement('canvas');
        this.canvas.width = COLS * CW; this.canvas.height = ROWS * CH;
        this.ctx = this.canvas.getContext('2d');
        this.ctx.fillStyle = '#808080'; this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        this.cell = document.createElement('canvas'); this.cell.width = CW; this.cell.height = CH;
        this.cctx = this.cell.getContext('2d');
        this.cellTex = new THREE.CanvasTexture(this.cell);
        this.cellTex.colorSpace = THREE.SRGBColorSpace;
        this.tex = new THREE.CanvasTexture(this.canvas);
        this.tex.colorSpace = THREE.SRGBColorSpace;
        this.tex.anisotropy = 2;
        this.tex.minFilter = THREE.LinearMipmapLinearFilter;
        this.mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false });
        this.mat.name = 'shop signs (atlas)';
        this.uploaded = false;
    }
    // A cell for this picture (a canvas of the board), or -1 when the atlas is full.
    add(src) {
        const slot = this.free.pop();
        if (slot === undefined) return -1;
        const x0 = (slot % COLS) * CW, y0 = Math.floor(slot / COLS) * CH;
        this.ctx.drawImage(src, x0, y0, CW, CH);
        const r = this.renderer;
        const canCopy = r && r.copyTextureToTexture && this.uploaded && r.properties.get(this.tex).__webglTexture;
        if (canCopy) {
            this.cctx.drawImage(src, 0, 0, CW, CH);
            this.cellTex.needsUpdate = true;
            // (the atlas is flipped on upload: cell rows count from the top of the canvas)
            r.copyTextureToTexture(this.cellTex, this.tex, null, new THREE.Vector2(x0, this.canvas.height - y0 - CH));
        } else { this.tex.needsUpdate = true; this.uploaded = true; }
        return slot;
    }
    remove(slot) { if (slot >= 0) this.free.push(slot); }
    // a plane's uv (0..1 over the board) mapped onto its cell
    mapUv(geo, slot) {
        const uv = geo.attributes.uv, W = this.canvas.width, H = this.canvas.height;
        const x0 = (slot % COLS) * CW, y0 = Math.floor(slot / COLS) * CH;
        for (let i = 0; i < uv.count; i++) {
            const u = uv.getX(i), v = uv.getY(i);
            uv.setXY(i, (x0 + 0.5 + u * (CW - 1)) / W, 1 - (y0 + 0.5 + (1 - v) * (CH - 1)) / H);
        }
        uv.needsUpdate = true;
    }
}
