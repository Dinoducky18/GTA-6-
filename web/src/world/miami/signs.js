// The names of the Miami quarter's real places on their buildings, and its street names on
// green blades at the junctions with lights: lettering only, no logos.
//
// There are thousands of names on the map and only those near the camera are drawn, so
// they share one atlas texture of slots that are written when a chunk with a name comes
// into full detail (a slot of 256 x 32 pixels each, a few a frame, copied into the atlas on
// the graphics card on its own: the whole texture is never sent again) and given back when
// no chunk in full detail needs it. One instanced field draws them all (one draw call).

import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';
// (round 21) the colour of a street-name sign: Miami's green, or the city's own (data/cities/<id>.js colors.sign)
const SIGN_GREEN = (CITYMAP && CITY_DEF.colors && CITY_DEF.colors.sign) || '#0b6b3a';
import * as THREE from 'three';
import { signAspect } from './consts.js';
import { logoFor, logosOn } from '../../data/logos.js';

const COLS = 8, ROWS = 32, CW = 256, CHH = 32;
const FONT = '"Helvetica Neue", Arial, sans-serif';
const PANELS = [['#0d3b66', '#ffffff'], ['#c1121f', '#ffffff'], ['#1d1d1d', '#ffc837'], ['#ffffff', '#1d3b6e'], ['#2a9d8f', '#ffffff'], ['#6a0572', '#ffffff'], ['#f4a261', '#1d1d1d'], ['#073b4c', '#06d6a0'], ['#e9edf2', '#c1121f'], ['#1f6f4a', '#ffffff']];
const hashS = (s) => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

export class SignAtlas {
    constructor() {
        this.canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
        this.slots = new Map();         // key -> { slot, refs, aspect }
        this.free = [];
        for (let i = COLS * ROWS - 1; i >= 0; i--) this.free.push(i);
        this.idle = new Set();          // keys with no refs, still drawn (taken back when a slot is wanted)
        this.pending = [];              // slots to write into the atlas
        if (!this.canvas) return;
        this.canvas.width = COLS * CW; this.canvas.height = ROWS * CHH;
        this.ctx = this.canvas.getContext('2d');
        this.cell = document.createElement('canvas'); this.cell.width = CW; this.cell.height = CHH;
        this.cctx = this.cell.getContext('2d');
        this.cellTex = new THREE.CanvasTexture(this.cell);
        this.cellTex.colorSpace = THREE.SRGBColorSpace;
        this.cellTex.flipY = true;
        const tex = this.tex = new THREE.CanvasTexture(this.canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        this.uploaded = false;
    }
    key(text, look) { return look + '|' + text; }
    // A slot for a name (refs counted), or -1 when the atlas is full.
    ref(text, look) {
        const k = this.key(text, look);
        let s = this.slots.get(k);
        if (s) { if (s.refs++ === 0) this.idle.delete(k); return s.slot; }
        let slot = this.free.pop();
        if (slot === undefined) {
            // take back the slot of a name nobody shows now
            const old = this.idle.values().next().value;
            if (old === undefined) return -1;
            this.idle.delete(old); slot = this.slots.get(old).slot; this.slots.delete(old);
        }
        s = { slot, refs: 1, aspect: signAspect(text, look) };
        this.slots.set(k, s);
        this.pending.push({ slot, text, look, aspect: s.aspect });
        return slot;
    }
    unref(text, look) {
        const k = this.key(text, look), s = this.slots.get(k);
        if (s && --s.refs <= 0) { s.refs = 0; this.idle.add(k); }
    }
    // the slot's part of the atlas for an instance: u0, v0, du, dv (only as wide as the sign's aspect)
    uv(slot, aspect, a, o) {
        const fw = Math.min(1, aspect * CHH / CW);
        a[o] = (slot % COLS) / COLS; a[o + 1] = 1 - (Math.floor(slot / COLS) + 1) / ROWS; a[o + 2] = fw / COLS; a[o + 3] = 1 / ROWS;
    }
    draw(ctx, x0, y0, text, look, aspect) {
        const w = Math.min(CW, Math.round(aspect * CHH)), h = CHH;
        ctx.clearRect(x0, y0, CW, CHH);
        const [bg, fg] = PANELS[hashS(text) % PANELS.length];
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        let fs = h * (look === 1 ? 0.78 : 0.62);
        ctx.font = `${look === 2 ? 700 : 900} ${fs}px ${FONT}`;
        let tw = ctx.measureText(text).width;
        const maxW = w - (look === 1 ? 4 : 10);
        if (tw > maxW) { fs *= maxW / tw; ctx.font = `${look === 2 ? 700 : 900} ${fs}px ${FONT}`; tw = ctx.measureText(text).width; }
        if (look === 2) {
            ctx.fillStyle = SIGN_GREEN; ctx.fillRect(x0 + 1, y0 + 2, w - 2, h - 4);
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + 2.5, y0 + 3.5, w - 5, h - 7);
            ctx.fillStyle = '#ffffff'; ctx.fillText(text, x0 + w / 2, y0 + h / 2 + 1);
        } else if (look === 1) {
            // a hotel's name in letters along the facade
            ctx.lineWidth = 3; ctx.strokeStyle = '#1a1a1a';
            ctx.strokeText(text, x0 + w / 2, y0 + h / 2 + 1);
            ctx.fillStyle = ['#ffffff', '#ffe9a8', '#bff3ff', '#ffc2dd'][hashS(text) % 4];
            ctx.fillText(text, x0 + w / 2, y0 + h / 2 + 1);
        } else {
            ctx.fillStyle = bg; ctx.fillRect(x0 + 1, y0 + 1, w - 2, h - 2);
            // a chain's mark (data/logos.js, drawn in code there; none is drawn here) at the left of
            // the panel and the name beside it, while the "Brand logos" setting is on; else lettering
            const L = logosOn() ? logoFor(text) : null;
            if (L) {
                try {
                    const s = h - 8, room = w - s - 10, tw = ctx.measureText(text).width;
                    ctx.fillStyle = '#ffffff'; ctx.fillRect(x0 + 3, y0 + 3, s + 2, s + 2);
                    L.draw(ctx, x0 + 4, y0 + 4, s);
                    ctx.save(); ctx.translate(x0 + s + 8 + room / 2, y0 + h / 2 + 1); if (tw > room) ctx.scale(room / tw, 1);
                    ctx.fillStyle = fg; ctx.fillText(text, 0, 0); ctx.restore();
                    return;
                } catch (e) { /* lettering */ }
            }
            ctx.fillStyle = fg; ctx.fillText(text, x0 + w / 2, y0 + h / 2 + 1);
        }
    }
    // Write up to `max` waiting slots into the atlas (on the graphics card a slot at a time).
    flush(renderer, max = 6) {
        if (!this.pending.length || !this.canvas) return;
        const canCopy = renderer && renderer.copyTextureToTexture && this.uploaded && renderer.properties.get(this.tex).__webglTexture;
        let n = 0;
        while (this.pending.length && n < max) {
            const p = this.pending.shift(); n++;
            const x0 = (p.slot % COLS) * CW, y0 = Math.floor(p.slot / COLS) * CHH;
            this.draw(this.ctx, x0, y0, p.text, p.look, p.aspect);
            if (canCopy) {
                this.draw(this.cctx, 0, 0, p.text, p.look, p.aspect);
                // (the atlas is flipped on upload: slot rows count from the top of the canvas)
                renderer.copyTextureToTexture(this.cellTex, this.tex, null, new THREE.Vector2(x0, this.canvas.height - y0 - CHH));
            }
        }
        if (!canCopy) { this.tex.needsUpdate = true; this.uploaded = true; }
    }
}

export function miamiSignMaterial(atlas) {
    const mat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.5, metalness: 0.0, alphaTest: 0.5, side: THREE.DoubleSide });
    mat.userData.uNight = { value: 0 };
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = mat.userData.uNight;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aUvRect;')
            .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aUvRect.xy + uv * aUvRect.zw;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uNight;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uNight * 1.4;');
    };
    return mat;
}
