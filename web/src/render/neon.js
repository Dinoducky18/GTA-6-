// Neon and shop signs at night.
//
// The world builder tags nightlife buildings (flag bit 4) and lists where their sign goes
// (chunk.nightlife: { x, y, z, rot, w, h, id, kind }, world/districts/local.js). Here
// those places get neon signs, and so do some shop fronts of the busy districts (a bar, a
// pharmacy, a pizzeria, a laundrette): one instanced field of quads for the whole map,
// one draw call, no lights of their own.
//
//   - The lettering and the shapes are tubes drawn once at load into a sign atlas
//     (a canvas: the tube itself at full value, its halo at a third), original names
//     only. Each instance picks a cell and a colour (cyan, magenta, amber, green, red,
//     violet, white); some flicker (a tube that stutters now and then, or a word that
//     switches on letter by letter), the rest burn steadily.
//   - At night the tubes are far above the bloom's threshold, so they bloom where the
//     level has bloom; by day they are dull coloured glass.
//   - Under each sign a coloured light spill on the pavement (the lamp-pool decals of
//     world/city.js, coloured: chunk.lights gains a 'neon' entry per sign) and, on wet
//     roads, the wet surface's mirror picks the sign up as it picks up everything else.

import * as THREE from 'three';
import { SHOP_H } from '../world/styles.js';
import { DISTRICTS } from '../world/plan.js';

const COLS = 4, ROWS = 8;            // 32 cells of 256 x 128
export const NEON_COLOURS = [
    [0.1, 0.95, 1.0],    // cyan
    [1.0, 0.12, 0.75],   // magenta
    [1.0, 0.62, 0.1],    // amber
    [0.2, 1.0, 0.35],    // green
    [1.0, 0.1, 0.08],    // red
    [0.62, 0.25, 1.0],   // violet
    [1.0, 0.92, 0.82],   // warm white
];
// cell -> what it says (kind for picking, the text, a shape drawn beside it)
const CELLS = [
    ['club', 'NOVA', 'star'], ['club', 'PULSE', 'wave'], ['club', 'VELVET', ''], ['club', 'AFTERGLOW', ''],
    ['club', 'ECHO', 'wave'], ['club', 'LUNA', 'moon'], ['bar', 'BAR', 'glass'], ['bar', 'COCKTAILS', 'glass'],
    ['bar', 'THE ANCHOR', ''], ['bar', 'LIVE MUSIC', 'note'], ['bar', 'TAVERN', ''], ['hotel', 'HOTEL', ''],
    ['hotel', 'CORAL', 'palm'], ['hotel', 'SEABREEZE', ''], ['hotel', 'AZUL', 'star'], ['hotel', 'PALMS', 'palm'],
    ['diner', 'DINER', ''], ['diner', 'EAT', 'arrow'], ['diner', 'OPEN 24H', ''], ['diner', 'BURGERS', ''],
    ['motel', 'MOTEL', 'arrow'], ['motel', 'VACANCY', ''], ['motel', 'STARLITE', 'star'], ['pharmacy', 'PHARMACY', 'cross'],
    ['pharmacy', '+', 'cross'], ['shop', 'OPEN', ''], ['shop', 'PIZZA', ''], ['shop', 'TATTOO', 'heart'],
    ['shop', 'LAVANDERIA', ''], ['shop', 'CAFECITO', ''], ['shop', 'NAILS', 'heart'], ['shop', 'ARCADE', 'star'],
];
const BY_KIND = {};
CELLS.forEach((c, i) => { (BY_KIND[c[0]] || (BY_KIND[c[0]] = [])).push(i); });
BY_KIND.neon = BY_KIND.club;
const KIND_COLOURS = { club: [1, 0, 5, 0], bar: [2, 1, 0, 4], hotel: [1, 0, 5, 1], diner: [4, 0, 2], motel: [4, 1, 2], pharmacy: [3], shop: [4, 0, 2, 1, 3] };
const BUSY = new Set(['downtown', 'old', 'midtown', 'blocks', 'beach', 'deco', 'towers', 'town', 'village']);

const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

// The atlas: drawn once, at load (a canvas; uploaded once).
export function makeNeonAtlas() {
    const W = 1024, H = 1024, cw = W / COLS, chh = H / ROWS;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const shape = (kind, x, y, s) => {
        g.beginPath();
        if (kind === 'star') { for (let i = 0; i < 11; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.42 : s; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } }
        else if (kind === 'glass') { g.moveTo(x - s, y - s * 0.8); g.lineTo(x + s, y - s * 0.8); g.lineTo(x, y + s * 0.2); g.closePath(); g.moveTo(x, y + s * 0.2); g.lineTo(x, y + s); g.moveTo(x - s * 0.5, y + s); g.lineTo(x + s * 0.5, y + s); }
        else if (kind === 'arrow') { g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x + s * 0.4, y - s * 0.6); g.lineTo(x + s, y); g.lineTo(x + s * 0.4, y + s * 0.6); }
        else if (kind === 'cross') { g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x, y - s); g.lineTo(x, y + s); }
        else if (kind === 'heart') { g.moveTo(x, y + s); g.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.6, y - s * 1.3, x, y - s * 0.4); g.bezierCurveTo(x + s * 0.6, y - s * 1.3, x + s * 1.6, y - s * 0.2, x, y + s); }
        else if (kind === 'moon') { g.arc(x, y, s, Math.PI * 0.3, Math.PI * 1.7); g.arc(x + s * 0.5, y, s * 0.75, Math.PI * 1.6, Math.PI * 0.4, true); }
        else if (kind === 'wave') { g.moveTo(x - s, y); for (let i = 1; i <= 8; i++) g.lineTo(x - s + i * s / 4, y + (i % 2 ? -s * 0.6 : s * 0.6)); }
        else if (kind === 'note') { g.moveTo(x - s * 0.3, y + s * 0.7); g.arc(x - s * 0.5, y + s * 0.7, s * 0.25, 0, Math.PI * 2); g.moveTo(x - s * 0.25, y + s * 0.7); g.lineTo(x - s * 0.25, y - s); g.lineTo(x + s * 0.5, y - s * 0.6); }
        else if (kind === 'palm') { g.moveTo(x, y + s); g.quadraticCurveTo(x + s * 0.2, y, x, y - s * 0.6); for (const a of [-2.6, -1.9, -1.2, -0.5]) { g.moveTo(x, y - s * 0.6); g.quadraticCurveTo(x + Math.cos(a) * s * 0.5, y - s * 0.6 + Math.sin(a) * s * 0.7, x + Math.cos(a + 0.3) * s, y - s * 0.6 + Math.sin(a + 0.3) * s * 0.2 + s * 0.3); } }
        g.stroke();
    };
    CELLS.forEach(([, text, sh], i) => {
        const x0 = (i % COLS) * cw, y0 = Math.floor(i / COLS) * chh;
        g.save();
        g.beginPath(); g.rect(x0 + 2, y0 + 2, cw - 4, chh - 4); g.clip();
        const hasShape = !!sh && text.length > 1;
        const tx = x0 + cw / 2 + (hasShape ? 18 : 0), ty = y0 + chh / 2 + 4;
        let size = text.length <= 2 ? 92 : Math.min(64, (cw - (hasShape ? 70 : 26)) / (text.length * 0.62));
        g.font = `bold ${Math.round(size)}px "Trebuchet MS", "Arial Rounded MT Bold", Verdana, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        // the halo: wide soft strokes at a third, then the tube at full value
        for (const [lw, a] of [[22, 0.07], [15, 0.1], [9, 0.16]]) {
            g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = lw;
            if (text.length > 1 || !sh) g.strokeText(text, tx, ty);
            if (sh) shape(sh, hasShape ? x0 + 34 : x0 + cw / 2, y0 + chh / 2, hasShape ? 22 : 40);
        }
        g.strokeStyle = '#fff'; g.lineWidth = 4.5;
        if (text.length > 1 || !sh) g.strokeText(text, tx, ty);
        if (sh) shape(sh, hasShape ? x0 + 34 : x0 + cw / 2, y0 + chh / 2, hasShape ? 22 : 40);
        // the frame some signs have: a thin tube round the edge
        if (i % 3 === 0) { g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.strokeRect(x0 + 10, y0 + 10, cw - 20, chh - 20); }
        g.restore();
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 2;
    return tex;
}

export function neonMaterial(tex) {
    return new THREE.ShaderMaterial({
        uniforms: { uTex: { value: tex }, uNight: { value: 0 }, uTime: { value: 0 } },
        vertexShader: /* glsl */`
            attribute vec4 aNeon;            // cell, colour index, flicker kind (0 steady, 1 stutter, 2 letter by letter), seed
            uniform float uTime;
            varying vec2 vUv; varying vec3 vCol; varying float vOn; varying float vFade; varying float vWipe;
            vec3 neonColour(float i) {
                return i < 0.5 ? vec3(0.1, 0.95, 1.0) : i < 1.5 ? vec3(1.0, 0.12, 0.75) : i < 2.5 ? vec3(1.0, 0.62, 0.1) : i < 3.5 ? vec3(0.2, 1.0, 0.35)
                     : i < 4.5 ? vec3(1.0, 0.1, 0.08) : i < 5.5 ? vec3(0.62, 0.25, 1.0) : vec3(1.0, 0.92, 0.82);
            }
            varying float vFilm;
            void main() {
                float cell = aNeon.x;
                vFilm = cell < -0.5 ? 1.0 : 0.0;
                vec2 c = vec2(mod(cell, ${COLS}.0), floor(cell / ${COLS}.0));
                vUv = vec2((c.x + uv.x) / ${COLS}.0, 1.0 - (c.y + 1.0 - uv.y) / ${ROWS}.0);
                vCol = neonColour(aNeon.y);
                float t = uTime + aNeon.w * 17.0;
                vOn = 1.0; vWipe = 2.0;
                if (aNeon.z > 0.5 && aNeon.z < 1.5) {
                    // a tired tube: steady, then a burst of stutter every few seconds
                    float burst = step(0.82, fract(t * 0.13));
                    vOn = 1.0 - burst * step(0.5, fract(sin(floor(t * 14.0)) * 43758.5)) * 0.85;
                } else if (aNeon.z > 1.5) {
                    // switched on letter by letter, held, then off for a moment
                    float k = fract(t * 0.12);
                    vWipe = k < 0.55 ? k / 0.4 : k < 0.92 ? 2.0 : -1.0;
                }
                if (vFilm > 0.5) {
                    // (the film: uv passed raw, packed small; the cut and the flicker of the picture)
                    vUv = uv * 1.0e-3; vWipe = floor(t / 6.0); vOn = 0.5 + 0.5 * sin(t * 1.7) * sin(t * 0.43);
                }
                vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
                vFade = smoothstep(450.0, 250.0, -mv.z);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform float uNight;
            varying vec2 vUv; varying vec3 vCol; varying float vOn; varying float vFade; varying float vWipe;
            varying float vFilm;
            void main() {
                if (vFilm > 0.5) {
                    // a drive-in's film: slow coloured shapes, a cut every few seconds
                    vec2 p = vec2(fract(vUv.x * 1.0e3), fract(vUv.y * 1.0e3));
                    float cut = floor(vFade * 0.0 + vWipe);
                    vec3 a = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + cut * 0.37 + p.x * 0.6));
                    vec3 b = 0.5 + 0.5 * cos(6.2831 * (vec3(0.1, 0.2, 0.3) + cut * 0.21 + p.y * 0.9 + vOn));
                    vec3 film = mix(a, b, smoothstep(0.3, 0.7, p.y)) * (0.6 + 0.4 * vOn);
                    gl_FragColor = vec4(film * mix(0.04, 1.4, uNight) * vFade, 1.0);
                    return;
                }
                float v = texture2D(uTex, vUv).r;
                float tube = smoothstep(0.45, 0.95, v), halo = min(v, 0.4) * 2.5;
                float lit = vOn * step(fract(vUv.x * ${COLS}.0), vWipe);
                // by night: the tube far over the bloom threshold, a white-hot core, the coloured halo;
                // by day: dull coloured glass
                vec3 night = (vCol * (tube * 6.0 + halo * 0.9) + vec3(tube * tube * 2.0)) * lit;
                vec3 day = vCol * tube * 0.18;
                vec3 col = mix(day, night, uNight) * vFade;
                if (dot(col, vec3(1.0)) < 0.003) discard;
                gl_FragColor = vec4(col, 1.0);
            }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
}

// The signs of a chunk: its nightlife places and some shop fronts of the busy districts.
// Each { x, y, z, rot, w, h, cell, col, flick, seed }; the light spill of each is added
// to the chunk's lights (kind 'neon', with its colour) for world/city.js's decals.
export function neonSigns(ch, plan) {
    if (ch.neon) return ch.neon;
    const out = [];
    const add = (x, y, z, rot, w, h, kind, seed) => {
        const cells = BY_KIND[kind] || BY_KIND.club, cols = KIND_COLOURS[kind] || KIND_COLOURS.club;
        const cell = cells[Math.floor(hash(seed, 1.7) * cells.length) % cells.length];
        const col = cols[Math.floor(hash(seed, 2.9) * cols.length) % cols.length];
        const f = hash(seed, 4.1), flick = f < 0.12 ? 1 : f < 0.2 ? 2 : 0;
        // signs keep the cell's 2 : 1 shape, as wide as the place allows
        const ww = Math.max(1.4, Math.min(w, h * 2.2, 9)), hh = ww / 2;
        out.push({ x, y: y + hh / 2, z, rot, w: ww, h: hh, cell, col, flick, seed: hash(seed, 7.3) });
        const c = NEON_COLOURS[col];
        // the spill: on the ground in front of the sign, coloured
        const ox = Math.sin(rot) * 2.5, oz = Math.cos(rot) * 2.5;
        (ch.lights || (ch.lights = [])).push({ x: x + ox, y: y + hh / 2, z: z + oz, gy: plan.heightAt(x + ox, z + oz), kind: 'neon', col: c, r: Math.min(7, 2.5 + ww * 0.6) });
    };
    for (const n of ch.nightlife || []) add(n.x, n.y, n.z, n.rot, n.w, n.h, n.kind === 'neon' ? (hash(n.id || n.x, 3.3) < 0.5 ? 'club' : 'bar') : n.kind, n.id || n.x + n.z);
    // lit swimming pools (villas, hotels, condominiums): their light on the deck round them
    for (const pl of ch.pools || []) (ch.lights || (ch.lights = [])).push({ x: pl.x, y: pl.y, z: pl.z, gy: pl.y - 0.3, kind: 'pool', r: Math.max(pl.w, pl.d) * 0.85 + 1.5 });
    // drive-in screens: the film (cell -1) and its cold light on the cars
    for (const sc of ch.screens || []) {
        out.push({ x: sc.x, y: sc.y, z: sc.z, rot: sc.rot, w: sc.w, h: sc.h, cell: -1, col: 0, flick: 0, seed: hash(sc.x, sc.z) });
        (ch.lights || (ch.lights = [])).push({ x: sc.x + Math.sin(sc.rot) * 14, y: sc.y, z: sc.z + Math.cos(sc.rot) * 14, gy: plan.heightAt(sc.x, sc.z), kind: 'neon', col: [0.45, 0.55, 0.8], r: 14 });
    }
    // shop fronts (flag 1) of the busy districts: one in four gets a sign over its door, on
    // the face towards the nearest road
    for (const b of ch.boxes || []) {
        if (!(b.flags & 1) || (b.flags & 4)) continue;
        const s = b.seed ?? hash(b.x, b.z);
        if (hash(s, 5.5) > 0.25) continue;
        let kind = '';
        try { const d = plan.district(b.x, b.z); kind = DISTRICTS[d] ? DISTRICTS[d].kind : ''; } catch (e) { kind = ''; }
        if (!BUSY.has(kind)) continue;
        const r = plan.nearestRoad(b.x, b.z, 60);
        if (!r) continue;
        const dx = r.x - b.x, dz = r.z - b.z;
        let x = b.x, z = b.z, rot, w;
        if (Math.abs(dx) / b.w > Math.abs(dz) / b.d) { x += Math.sign(dx) * (b.w / 2 + 0.2); rot = dx > 0 ? Math.PI / 2 : -Math.PI / 2; w = b.d; }
        else { z += Math.sign(dz) * (b.d / 2 + 0.2); rot = dz > 0 ? 0 : Math.PI; w = b.w; }
        const y = (b.y0 || 0) + (b.bury || 0) + SHOP_H - 0.3;
        const k = hash(s, 6.6);
        add(x, y, z, rot, Math.min(w * 0.5, 4.5), 1.6, k < 0.25 ? 'bar' : k < 0.4 ? 'pharmacy' : k < 0.55 ? 'diner' : 'shop', s * 31 + 1);
    }
    ch.neon = out;
    return out;
}

export { COLS as NEON_COLS, ROWS as NEON_ROWS };
