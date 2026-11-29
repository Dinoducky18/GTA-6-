// Brand logos on worn clothes (round 12): the mark on the left of the chest, a wordmark
// across the back, the mark on the front of a cap or a beanie, on the outer side of each
// shoe and a small tab at the back pocket of jeans. For the four who can be played they
// come from what they bought (game/style.js writes look.style.logos); townsfolk get a
// share of the same brands by their job, the same every time a figure is made.
//
//   installClothLogos(game)        once, after installStyle; game.clothLogos
//   game.clothLogos.update(camera) every frame, just before the picture is drawn
//   game.clothLogos.stats          { n, figures, draws, atlasBytes } (the test reads it)
//   logoSpecOf(look)               the decals a look wears: [{ slot, brand, inv }]
//   ATLAS                          where each brand's mark and wordmark sit in the atlas
//
// How it is drawn. Every brand is drawn once, in code, into one 1024 x 1024 atlas (the
// marks of data/logos.js, and simple original marks of our own for the brands it has
// none for): a square cell for the mark, a long cell for the wordmark. Every logo in view
// is one instance of one quad (a single draw call for all of them), placed each frame
// on the figure's joint frames (chest, pelvis, head, feet), which both kinds of figure
// share (the blocks of the lite build and the skinned people of the full build), so a
// logo turns, bends and runs with the body. The atlas has mipmaps: sharp up close, a few
// texels far off, and each logo fades out by distance (chest and back by 22 m, a cap by
// 16 m, shoes by 10 m) and is not drawn at all beyond. On dark cloth the dark parts of a
// mark are drawn light (the shader), so a black mark on a black shirt still shows.
// The "Brand logos" setting (settings.logos) switches them off.
//
// No artwork is copied: every mark is a few canvas shapes or letters.

import * as THREE from 'three';
import { Figure } from './figure.js';
import { logoFor } from '../data/logos.js';
import { rosterEntry } from './humanroster.js';

const TAU = Math.PI * 2;
const norm = (n) => String(n || '').toLowerCase().replace(/^the /, '').replace(/[^a-z0-9]/g, '');
const lum = (c) => (typeof c !== 'number' ? 0.5 : (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15) / 255);

// ------------------------------------------------------------------ the brands
// [name, colour of the wordmark, the font's style]
const BRAND_LIST = [
    ['Nike', '#111111'], ['Jordan', '#c8102e'], ['Adidas', '#111111'], ['Puma', '#111111'], ['New Balance', '#cf0a2c'], ['Converse', '#111111'], ['Vans', '#c8102e'],
    ['The North Face', '#111111'], ['Supreme', '#e3001b'], ['Champion', '#1d3f9a'], ['Ralph Lauren', '#0b1f3a'], ['Gucci', '#8a6d2f'], ['Louis Vuitton', '#6b4a2b'],
    ["Levi's", '#c41230'], ['Carhartt', '#c4881c'], ['Tommy Hilfiger', '#0b1f3a'], ['Under Armour', '#111111'], ['Stussy', '#111111'], ['Lululemon', '#d22030'],
    ['Moncler', '#1d3f9a'], ['Balenciaga', '#111111'], ['Canada Goose', '#b0121a'], ['Off-White', '#111111'], ['Chrome Hearts', '#111111'], ['Essentials', '#5a5248'],
    ['Gallery Dept', '#111111'],
];
// Marks of our own for the brands data/logos.js has none for: plain shapes and letters.
const circle = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const letters = (c, t, x, y, size, col, font = 'Arial Black, Arial, Helvetica, sans-serif', weight = '900', italic = false) => {
    c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${font}`;
    const w = c.measureText(t).width;
    if (w > 0.94) c.font = `${italic ? 'italic ' : ''}${weight} ${size * 0.94 / w}px ${font}`;
    c.fillText(t, x, y);
};
const OWN = {
    levis: (c) => { c.fillStyle = '#c41230'; c.fillRect(0.12, 0.3, 0.76, 0.4); letters(c, "LEVI'S", 0.5, 0.51, 0.22, '#ffffff'); },
    carhartt: (c) => { c.fillStyle = '#c4881c'; c.fillRect(0.06, 0.06, 0.88, 0.88); c.strokeStyle = '#1a1a1a'; c.lineWidth = 0.14; c.beginPath(); c.arc(0.5, 0.5, 0.26, 0.28 * Math.PI, 1.72 * Math.PI); c.stroke(); },
    tommyhilfiger: (c) => { c.fillStyle = '#0b1f3a'; c.fillRect(0.1, 0.3, 0.27, 0.4); c.fillStyle = '#ffffff'; c.fillRect(0.37, 0.3, 0.27, 0.4); c.fillStyle = '#c8102e'; c.fillRect(0.64, 0.3, 0.27, 0.4); c.strokeStyle = '#0b1f3a'; c.lineWidth = 0.025; c.strokeRect(0.1, 0.3, 0.81, 0.4); },
    underarmour: (c) => { letters(c, 'UA', 0.5, 0.52, 0.66, '#111111', 'Arial Black, Arial, sans-serif', '900', true); },
    stussy: (c) => { letters(c, 'S', 0.5, 0.54, 0.9, '#111111', '"Brush Script MT", "Segoe Script", cursive', 'bold', true); },
    lululemon: (c) => { c.strokeStyle = '#d22030'; c.lineWidth = 0.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(0.18, 0.78); c.bezierCurveTo(0.2, 0.2, 0.5, 0.18, 0.5, 0.5); c.bezierCurveTo(0.5, 0.18, 0.8, 0.2, 0.82, 0.78); c.stroke(); },
    moncler: (c) => { circle(c, 0.5, 0.5, 0.42, '#1d3f9a'); c.fillStyle = '#ffffff'; c.fillRect(0.12, 0.44, 0.76, 0.12); c.fillStyle = '#c8102e'; c.fillRect(0.12, 0.5, 0.76, 0.06); letters(c, 'M', 0.5, 0.3, 0.3, '#ffffff'); },
    balenciaga: (c) => { letters(c, 'B', 0.5, 0.53, 0.86, '#111111', 'Helvetica, Arial, sans-serif', 'bold'); },
    canadagoose: (c) => { circle(c, 0.5, 0.5, 0.44, '#ffffff'); c.strokeStyle = '#b0121a'; c.lineWidth = 0.06; c.beginPath(); c.arc(0.5, 0.5, 0.4, 0, TAU); c.stroke(); circle(c, 0.5, 0.5, 0.26, '#0b1f3a'); letters(c, 'CG', 0.5, 0.52, 0.26, '#ffffff'); },
    offwhite: (c) => { c.save(); c.beginPath(); c.rect(0.1, 0.1, 0.8, 0.8); c.clip(); c.fillStyle = '#111111'; for (let i = -4; i < 6; i += 2) { c.beginPath(); c.moveTo(i * 0.12, 0.1); c.lineTo(i * 0.12 + 0.12, 0.1); c.lineTo(i * 0.12 + 0.92, 0.9); c.lineTo(i * 0.12 + 0.8, 0.9); c.closePath(); c.fill(); } c.restore(); },
    chromehearts: (c) => { c.fillStyle = '#111111'; c.beginPath(); for (let k = 0; k < 4; k++) { c.save(); c.translate(0.5, 0.5); c.rotate(k * Math.PI / 2); c.moveTo(-0.07, -0.06); c.lineTo(-0.07, -0.3); c.lineTo(-0.14, -0.42); c.lineTo(0.14, -0.42); c.lineTo(0.07, -0.3); c.lineTo(0.07, -0.06); c.restore(); } c.fill(); c.fillRect(0.43, 0.43, 0.14, 0.14); },
    essentials: (c) => { c.fillStyle = '#5a5248'; c.fillRect(0.06, 0.38, 0.88, 0.24); letters(c, 'ESSENTIALS', 0.5, 0.505, 0.15, '#efe9df', 'Helvetica, Arial, sans-serif', 'bold'); },
    gallerydept: (c) => { letters(c, 'GD', 0.5, 0.52, 0.7, '#111111', 'Georgia, "Times New Roman", serif', 'bold', true); c.fillStyle = '#e34b2a'; circle(c, 0.24, 0.22, 0.06, '#e34b2a'); circle(c, 0.8, 0.76, 0.05, '#2a7be3'); },
};

// ------------------------------------------------------------------ the atlas
// Marks: 8 x 4 cells of 128 px in the top half; wordmarks: 4 x 8 cells of 256 x 64 in the bottom half.
const SIZE = 1024, MARK = 128, WM_W = 256, WM_H = 64;
export const ATLAS = new Map();         // norm(brand) -> { name, mark: [u, v, w, h], word: [u, v, w, h] }
let atlasTex = null;
function buildAtlas() {
    if (atlasTex) return atlasTex;
    const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
    const c = cv.getContext('2d');
    BRAND_LIST.forEach(([name, col], i) => {
        const k = norm(name), mx = (i % 8) * MARK, my = Math.floor(i / 8) * MARK, wx = (i % 4) * WM_W, wy = SIZE / 2 + Math.floor(i / 4) * WM_H;
        // the mark (data/logos.js first, ours otherwise), with a little margin so mipmaps do not bleed
        c.save(); c.translate(mx + 6, my + 6); c.scale(MARK - 12, MARK - 12);
        const L = logoFor(name);
        if (L) L.draw(c, 0, 0, 1); else if (OWN[k]) OWN[k](c); else letters(c, name[0], 0.5, 0.52, 0.8, col);
        c.restore();
        // the wordmark: the name in capitals
        c.save(); c.translate(wx + 8, wy + 4); c.scale(WM_W - 16, WM_H - 8);
        c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
        const word = name.toUpperCase(), lux = /gucci|louis|balenc|ralph|moncler/.test(k);
        c.setTransform(1, 0, 0, 1, 0, 0);
        const fs = WM_H * 0.62, font = lux ? `bold ${fs}px Georgia, "Times New Roman", serif` : `900 ${fs}px "Arial Black", Arial, Helvetica, sans-serif`;
        c.font = font;
        const w = c.measureText(word).width, sx = Math.min(1, (WM_W - 16) / w);
        c.translate(wx + WM_W / 2, wy + WM_H / 2 + 2); c.scale(sx, 1);
        c.fillText(word, 0, 0);
        c.restore();
        ATLAS.set(k, { name, mark: [mx / SIZE, 1 - (my + MARK) / SIZE, MARK / SIZE, MARK / SIZE], word: [wx / SIZE, 1 - (wy + WM_H) / SIZE, WM_W / SIZE, WM_H / SIZE] });
    });
    const t = atlasTex = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.flipY = true;
    t.userData.canvas = cv;
    return t;
}
export function atlasCanvas() { buildAtlas(); return atlasTex.userData.canvas; }
export const brandKnown = (b) => { buildAtlasKeys(); return KEYS.has(norm(b)); };
const KEYS = new Set();
function buildAtlasKeys() { if (!KEYS.size) for (const [n] of BRAND_LIST) KEYS.add(norm(n)); }

// ------------------------------------------------------------------ who wears what
// Townsfolk by job: [chance of a branded top, of branded shoes, of a branded cap, the brands]
const STREET = ['Nike', 'Adidas', 'Champion', 'Puma', 'The North Face', 'Supreme', 'Stussy', 'Jordan', 'Vans', 'Converse', 'New Balance', 'Under Armour', 'Essentials'];
const JOB = {
    street: [0.5, 0.6, 0.6, STREET], student: [0.55, 0.65, 0.5, STREET], nightlife: [0.45, 0.4, 0.2, ['Gucci', 'Balenciaga', 'Off-White', 'Supreme', 'Louis Vuitton', 'Stussy', 'Gallery Dept']],
    tourist: [0.4, 0.5, 0.5, ['Nike', 'Adidas', 'Tommy Hilfiger', 'Ralph Lauren', 'The North Face', 'Champion', 'Puma']],
    jogger: [0.6, 0.85, 0.4, ['Nike', 'Adidas', 'Under Armour', 'Lululemon', 'New Balance', 'Puma']], beach: [0.35, 0.3, 0.4, ['Vans', 'Stussy', 'Nike', 'Champion']],
    shop: [0.25, 0.4, 0.1, ['Tommy Hilfiger', 'Ralph Lauren', 'Champion', 'Nike']], office: [0.12, 0.15, 0, ['Ralph Lauren', 'Tommy Hilfiger']],
    builder: [0.45, 0.2, 0.45, ['Carhartt']], mechanic: [0.4, 0.2, 0.4, ['Carhartt', "Levi's"]], farmer: [0.35, 0, 0.5, ['Carhartt']], biker: [0.3, 0.2, 0.2, ["Levi's", 'Carhartt']],
    pensioner: [0.12, 0.3, 0.15, ['Ralph Lauren', 'New Balance', 'Champion']],
};
// How a mark is drawn on cloth of a colour: 0 in its own colours; 1 light (on dark cloth, or
// cloth of the mark's own colour: the shader draws it as light greys from its brightness,
// so a red box with white letters on a red shirt becomes a white box with dark letters);
// 2 dark (a light mark on light cloth).
const BRAND_COL = new Map(BRAND_LIST.map(([n, c]) => [norm(n), parseInt(c.slice(1), 16)]));
const cdist = (a, b) => Math.hypot(((a >> 16) & 255) - ((b >> 16) & 255), ((a >> 8) & 255) - ((b >> 8) & 255), (a & 255) - (b & 255)) / 441;
export function inkMode(brand, cloth) {
    if (typeof cloth !== 'number') return 0;
    const bc = BRAND_COL.get(norm(brand)) ?? 0x111111, lc = lum(cloth), lb = lum(bc);
    if (lc < 0.32 && lb < 0.4) return 1;
    if (cdist(bc, cloth) < 0.28) return lc < 0.55 ? 1 : 2;
    if (lc > 0.8 && lb > 0.75) return 2;
    return 0;
}
const SHOE_BRANDS = new Set(['Nike', 'Jordan', 'Adidas', 'Puma', 'New Balance', 'Converse', 'Vans', 'Under Armour']);
const BACK_BRANDS = new Set(['Supreme', 'Champion', 'The North Face', 'Carhartt', 'Stussy', 'Essentials', 'Gallery Dept', 'Off-White', 'Balenciaga', 'Nike', 'Adidas', 'Puma', 'Under Armour', 'Jordan']);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rnd = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// What one item of the shops puts on the body (style.js calls it per worn item).
export function itemLogos(it, out, opts = {}) {
    if (!it || !it.brand || !brandKnown(it.brand)) return out;
    const b = it.brand;
    if (it.slot === 'top') {
        const m = inkMode(b, it.color ?? 0xf0f0ee);
        out.push({ slot: 'chest', brand: b, inv: m });
        if (BACK_BRANDS.has(b) && (it.cut === 'tee' || it.cut === 'long' || it.cut === 'jacket' || it.cut === 'hoodie') && !opts.bag) out.push({ slot: 'back', brand: b, inv: m });
    } else if (it.slot === 'hat' && (it.kind === 'cap' || it.kind === 'beanie')) {
        out.push({ slot: it.kind, brand: b, inv: inkMode(b, it.c && it.c[0]) });
    } else if (it.slot === 'shoes') {
        out.push({ slot: 'shoes', brand: b, inv: inkMode(b, it.color ?? 0xe8e8e8) });
    } else if (it.slot === 'legs' && b === "Levi's") {
        out.push({ slot: 'hip', brand: b, inv: 0 });
    }
    return out;
}

// The decals of a look: a playable character's from look.style.logos; a townsperson's by job.
const NPC_CACHE = new WeakMap();
export function logoSpecOf(look, seed = 0) {
    if (!look) return null;
    if (look.style && typeof look.style === 'object') return look.style.logos || null;
    const id = look.id || look.roster;
    const e = id ? rosterEntry(id) : null;
    if (e && e.playable) return null;
    const job = e ? e.job : look.role === 'officer' ? 'police' : 'street';
    const J = JOB[job];
    if (!J) return null;
    const r = rnd(hash(`${id || ''}|${seed}`));
    const pick = (list) => list[Math.floor(r() * list.length) % list.length];
    const out = [];
    if (r() < J[0]) { const b = pick(J[3]), m = inkMode(b, look.shirt); out.push({ slot: 'chest', brand: b, inv: m }); if (BACK_BRANDS.has(b) && r() < 0.5) out.push({ slot: 'back', brand: b, inv: m }); }
    if (r() < J[1]) { const sb = J[3].filter((b) => SHOE_BRANDS.has(b)); const b = pick(sb.length ? sb : ['Nike', 'Adidas', 'Converse', 'Vans', 'New Balance']); out.push({ slot: 'shoes', brand: b, inv: inkMode(b, look.shoes) }); }
    // (a cap only on someone who wears one: hairStyle 3 or 4, or a roster hat)
    const capped = look.hairStyle === 4 || look.hairStyle === 3 || (e && (e.hat === 'peaked' || e.hat === 'cap'));
    if (capped && J[2] && r() < J[2]) { const b = pick(J[3]); out.push({ slot: 'cap', brand: b, inv: inkMode(b, look.hat) }); }
    return out.length ? out : null;
}

// ------------------------------------------------------------------ where each slot sits
// [frame, x, y, z (of the figure's height h; z is added to the half depth of the trunk
// for chest and back), turn about y, width, height (of h), mark or word, fade-out distance]
const SLOT = {
    chest: { fr: 'chest', x: 0.075, y: 0.34, z: 1, yaw: 0, w: 0.085, h: 0.085, cell: 'mark', far: 22 },
    back: { fr: 'chest', x: 0, y: 0.25, z: -1, yaw: Math.PI, w: 0.23, h: 0.0575, cell: 'word', far: 22 },
    cap: { fr: 'head', x: 0, y: 0.238, z: 0.118, yaw: 0, w: 0.062, h: 0.062, cell: 'mark', far: 16, pitch: -0.32 },
    beanie: { fr: 'head', x: 0, y: 0.17, z: 0.122, yaw: 0, w: 0.05, h: 0.05, cell: 'mark', far: 16, pitch: -0.1 },
    hip: { fr: 'pelvis', x: -0.07, y: 0.02, z: -1, yaw: Math.PI, w: 0.035, h: 0.035, cell: 'mark', far: 8 },
    shoes: { fr: 'ft', x: 0.0505, y: -0.022, z: 0.06, yaw: Math.PI / 2, w: 0.05, h: 0.05, cell: 'mark', far: 10 },
};

// ------------------------------------------------------------------ the decals
const MAX = 384;
const _p = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();

export class ClothLogos {
    constructor(game) {
        this.game = game;
        this.list = []; this.closed = false;
        this.stats = { n: 0, figures: 0, draws: 0, atlasBytes: Math.round(SIZE * SIZE * 4 * 4 / 3) };
        const tex = buildAtlas();
        const geo = new THREE.PlaneGeometry(1, 1);
        geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
        geo.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage));
        const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, alphaTest: 0.04, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
        mat.onBeforeCompile = (sh) => {
            sh.vertexShader = sh.vertexShader
                .replace('#include <common>', '#include <common>\nattribute vec4 aRect; attribute vec2 aFx; varying vec2 vLogoFx;')
                .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = aRect.xy + uv * aRect.zw;\n#endif\n vLogoFx = aFx;');
            sh.fragmentShader = sh.fragmentShader
                .replace('#include <common>', '#include <common>\nvarying vec2 vLogoFx;')
                .replace('#include <map_fragment>', '#include <map_fragment>\n{ float ll = sqrt(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))); if (vLogoFx.y > 1.5) diffuseColor.rgb = vec3(0.004 + 0.05 * ll); else if (vLogoFx.y > 0.5) diffuseColor.rgb = vec3(mix(0.8, 0.012, ll)); }\n diffuseColor.a *= vLogoFx.x;');
        };
        mat.customProgramCacheKey = () => 'clothlogos1';
        this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
        this.mesh.name = 'cloth logos';
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true;
        this.mesh.count = 0; this.mesh.renderOrder = 2;
        this.frame = 0;
        game.scene.add(this.mesh);
    }
    on() { const s = this.game.settings; return !s || s.logos !== false; }
    // a figure was handed to the renderer (Figure.draw)
    saw(fig) { if (this.closed) { this.list.length = 0; this.closed = false; } this.list.push(fig); }

    // Every frame, after the figures are posed and before the picture is drawn.
    update(cam) {
        const list = this.list;
        this.closed = true;
        this.frame++;
        const mesh = this.mesh, st = this.stats;
        let n = 0, figs = 0;
        if (this.on() && cam) {
            const cp = cam.position, rect = mesh.geometry.attributes.aRect.array, fx = mesh.geometry.attributes.aFx.array, im = mesh.instanceMatrix.array;
            const seen = new Set();
            for (const f of list) {
                if (seen.has(f) || !f.visible || f.ghost) continue;
                seen.add(f);
                const spec = f._logoSpec;
                if (!spec || !spec.length) continue;
                const pp = f.f.pelvis.p, d = Math.hypot(pp.x - cp.x, pp.y - cp.y, pp.z - cp.z);
                if (d > 22) continue;
                figs++;
                const L = f.look || {}, h = L.height || 1, half = 0.1 * h * (L.build || 1) * (L.belly || 1) + (f.pool.humans ? 0.03 * h : 0.004);
                for (const it of spec) {
                    const S = SLOT[it.slot], A = ATLAS.get(norm(it.brand));
                    if (!S || !A || d > S.far) continue;
                    const fade = Math.min(1, (S.far - d) / (S.far * 0.3));
                    for (let side = 0; side < (it.slot === 'shoes' ? 2 : 1); side++) {
                        if (n >= MAX) break;
                        const sg = side ? -1 : 1;
                        const fr = S.fr === 'ft' ? (side ? f.f.ftR : f.f.ftL) : f.f[S.fr];
                        let z = S.z * h;
                        if (S.fr === 'chest' || S.fr === 'pelvis') z = S.z * (S.fr === 'pelvis' ? half * 0.95 : half);
                        _o.set(S.x * h * sg, S.y * h, z).applyQuaternion(fr.q);
                        _p.copy(fr.p).add(_o);
                        _e.set(S.pitch || 0, S.fr === 'ft' ? S.yaw * sg : S.yaw, 0, 'YXZ');
                        _q.copy(fr.q).multiply(_qr.setFromEuler(_e));
                        _s.set(S.w * h * (S.cell === 'word' ? 1 : 1), S.h * h, 1);
                        _m.compose(_p, _q, _s);
                        _m.toArray(im, n * 16);
                        const r = S.cell === 'word' ? A.word : A.mark;
                        rect[n * 4] = r[0]; rect[n * 4 + 1] = r[1]; rect[n * 4 + 2] = r[2]; rect[n * 4 + 3] = r[3];
                        fx[n * 2] = fade; fx[n * 2 + 1] = it.inv || 0;
                        n++;
                    }
                }
            }
            if (n) {
                mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true;
                const ar = mesh.geometry.attributes.aRect, af = mesh.geometry.attributes.aFx;
                ar.clearUpdateRanges(); ar.addUpdateRange(0, n * 4); ar.needsUpdate = true;
                af.clearUpdateRanges(); af.addUpdateRange(0, n * 2); af.needsUpdate = true;
            }
        }
        mesh.count = n;
        // (the first frames draw one invisible instance so the program is made while loading)
        if (!n && this.frame < 4) { _m.makeScale(0, 0, 0); _m.toArray(mesh.instanceMatrix.array, 0); mesh.geometry.attributes.aFx.array[0] = 0; mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.aFx.needsUpdate = true; mesh.count = 1; }
        mesh.visible = mesh.count > 0;
        st.n = n; st.figures = figs; st.draws = n ? 1 : 0;
    }
}

// Once: the figures report themselves, and their looks say what they wear.
let hooked = false;
export function installClothLogos(game) {
    const L = game.clothLogos = new ClothLogos(game);
    if (!hooked) {
        hooked = true;
        const draw = Figure.prototype.draw, setLook = Figure.prototype.setLook;
        Figure.prototype.setLook = function (look) {
            const r = setLook.call(this, look);
            this._logoSpec = undefined;      // (worked out again at the next draw)
            return r;
        };
        Figure.prototype.draw = function () {
            const r = draw.call(this);
            const C = game.clothLogos;
            if (this._logoSpec === undefined) {
                if (this._logoSeed === undefined) this._logoSeed = Math.floor(Math.random() * 1e9);
                try { this._logoSpec = logoSpecOf(this.look, this._logoSeed); } catch (e) { this._logoSpec = null; }
            }
            if (C && this.visible && this._logoSpec) C.saw(this);
            return r;
        };
    }
    return L;
}
