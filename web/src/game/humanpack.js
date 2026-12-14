// The people pack: a human base mesh with shape targets, a skeleton with skin weights,
// low-polygon stand-ins, clothes, eyes, teeth, brows, lashes and skin textures (all CC0,
// from the MakeHuman project; see web/tools/people_assets.mjs). web/build.mjs embeds it
// as an index and base64 blocks of its own; a lite build has none and peoplePack() is
// null there (figures are then drawn as jointed blocks, as before).
//
// This file only reads the pack and does the arithmetic on it: shaping the base mesh by
// weighted targets, hanging a fitted mesh (clothes, a proxy, an eye) on the shaped base,
// normals. What is drawn with it is in humans.js.

import { replaceShoes, addOutfits } from './peoplemodels.js';

let PACK = null;
export function peoplePack() { return PACK; }

function decode(text) {
    if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(text);
    const bin = atob(text), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}
const TYPES = { f32: Float32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, u32: Uint32Array };

// Reads the embedded pack (once). Resolves to the pack, or null when the build has none.
export async function loadPeoplePack(progress = () => {}) {
    if (PACK) return PACK;
    const el = typeof document !== 'undefined' && document.getElementById('nh-people');
    // (round 24: Light and Mini with the Content pack: the same files, checked, from the pack: assets/lookpack.js)
    const packed = !el && typeof window !== 'undefined' && window.__NH_PACK_PEOPLE instanceof Map ? window.__NH_PACK_PEOPLE : null;
    if (!el && !packed) return null;
    if (packed) window.__NH_PACK_PEOPLE = null;
    const index = packed ? { files: [...packed.keys()].map((name) => ({ name })) } : JSON.parse(el.textContent);
    const bytes = (name) => {
        if (packed) { const d = packed.get(name); if (!d) throw new Error(`people pack: ${name} is missing`); packed.delete(name); return d; }
        const f = index.files.find((x) => x.name === name);
        if (!f) throw new Error(`people pack: ${name} is missing`);
        const b = document.getElementById(f.id);
        const data = decode(b.textContent);
        b.remove();
        return data;
    };
    const meta = JSON.parse(new TextDecoder().decode(bytes('people.json')));
    const bin = bytes('people.bin').buffer;
    const view = (r) => new TYPES[r.t](bin, r.o, r.n);
    const uvF = (r) => { const q = view(r), o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) o[i] = q[i] / 65535; return o; };
    const P = { meta, nBase: meta.nBase, nBody: meta.nBody, unit: meta.unit, base: view(meta.base), joints: meta.joints, bones: meta.bones };
    P.body = { map: view(meta.body.map), uv: uvF(meta.body.uv), idx: view(meta.body.idx) };
    P.wI = view(meta.weights.i); P.wW = view(meta.weights.w);
    P.targets = new Map(); P.expr = new Map();
    for (const [n, t] of Object.entries(meta.targets)) P.targets.set(n, { i: view(t.i), d: view(t.d), s: t.s });
    for (const [n, t] of Object.entries(meta.expr)) P.expr.set(n, { i: view(t.i), d: view(t.d), s: t.s });
    P.fitted = {};
    for (const [n, f] of Object.entries(meta.fitted)) {
        P.fitted[n] = { name: n, kind: f.kind, nv: f.nv, refs: view(f.refs), w: view(f.w), off: view(f.off), scale: f.scale, map: view(f.map), uv: uvF(f.uv), idx: view(f.idx), idx1: f.idx1 ? view(f.idx1) : null, del: f.del, tex: f.tex || null };
    }
    // textures: decoded now, handed to whoever builds the GPU textures, then dropped
    P.images = new Map();
    const names = index.files.map((f) => f.name).filter((n) => n.endsWith('.webp'));
    let done = 0;
    await Promise.all(names.map(async (n) => {
        const bmp = await createImageBitmap(new Blob([bytes(n)], { type: 'image/webp' }), { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
        P.images.set(n, bmp);
        progress(++done / names.length);
    }));
    // round 5: the shoes made in Blender (web/models/people/shoes.glb), if the build has them
    if (index.files.some((f) => f.name === 'shoes.glb')) {
        try { P.r5Shoes = await replaceShoes(P, bytes('shoes.glb')); } catch (e) { console.warn('people: shoes.glb not used:', e.message); }
    }
    // round 10: eleven more outfits made in Blender (web/models/people/outfits_r10.glb), added under their own names
    P.r10Outfits = [];
    if (index.files.some((f) => f.name === 'outfits_r10.glb')) {
        try { P.r10Outfits = await addOutfits(P, bytes('outfits_r10.glb')); } catch (e) { console.warn('people: outfits_r10.glb not used:', e.message); }
    }
    PACK = P;
    if (packed) window.__NH_PACK_PEOPLE_READ = true;      // (round 24: for the tests)
    return P;
}

// ------------------------------------------------------------------ shaping
// out = base + sum of weight * target. `list` is [[name, weight], ...]; unknown names are skipped.
export function morph(P, list, out) {
    out.set(P.base);
    for (const [name, w] of list) {
        if (!w) continue;
        const t = P.targets.get(name);
        if (!t) continue;
        const k = w * t.s, ti = t.i, td = t.d;
        for (let j = 0, n = ti.length; j < n; j++) {
            const v = ti[j] * 3, d = j * 3;
            out[v] += td[d] * k; out[v + 1] += td[d + 1] * k; out[v + 2] += td[d + 2] * k;
        }
    }
    return out;
}

const tri3 = (v) => (v < 0.5 ? [1 - v * 2, v * 2, 0] : [0, 2 - v * 2, v * 2 - 1]);
// The weighted macro targets for sex (0 female .. 1 male), age (0 young adult .. 1 old),
// muscle and weight (0 .. 1, 0.5 average), race [caucasian, asian, african] and cup (0 .. 1).
export function macroTargets(s) {
    const out = [];
    const sex = [['female', 1 - s.sex], ['male', s.sex]], age = [['young', 1 - s.age], ['old', s.age]];
    const mu = tri3(s.muscle), we = tri3(s.weight), MU = ['minmuscle', 'averagemuscle', 'maxmuscle'], WE = ['minweight', 'averageweight', 'maxweight'];
    const race = s.race || [1, 0, 0], RN = ['caucasian', 'asian', 'african'];
    for (const [sn, sw] of sex) for (const [an, aw] of age) {
        if (sw * aw <= 0) continue;
        for (let m = 0; m < 3; m++) for (let w = 0; w < 3; w++) if (mu[m] * we[w] > 0) {
            out.push([`universal-${sn}-${an}-${MU[m]}-${WE[w]}`, sw * aw * mu[m] * we[w]]);
            if (sn === 'female' && s.cup !== undefined) {
                const c = (s.cup - 0.5) * 2;
                out.push([`female-${an}-${MU[m]}-${WE[w]}-${c < 0 ? 'mincup' : 'maxcup'}-averagefirmness`, sw * aw * mu[m] * we[w] * Math.abs(c)]);
            }
        }
        for (let r = 0; r < 3; r++) if (race[r] > 0) out.push([`${RN[r]}-${sn}-${an}`, sw * aw * race[r]]);
    }
    // (round 29) a child: the pack's child and baby shapes (each one difference from the young adult, both sexes) over the adult made above
    if (s.kid) { if (s.kid.child) out.push(['kid-child', s.kid.child]); if (s.kid.baby) out.push(['kid-baby', s.kid.baby]); }
    return out;
}
// A detail slider: name without its ending, value -1 .. 1 ('nose-hump' 0.6 -> nose-hump-incr 0.6).
// Sided targets (l-, r-) are applied to both sides.
export function detailTargets(P, sliders, out = []) {
    for (const [name, v] of Object.entries(sliders)) {
        if (!v) continue;
        const a = Math.abs(v);
        for (const end of v > 0 ? ['incr', 'up', 'out', 'forward', 'convex', 'round', 'uncompress', 'triangle'] : ['decr', 'down', 'in', 'backward', 'concave', 'square', 'compress', 'pointed']) {
            let hit = false;
            for (const pre of ['', 'l-', 'r-']) if (P.targets.has(`${pre}${name}-${end}`)) { out.push([`${pre}${name}-${end}`, a]); hit = true; }
            if (hit) break;
        }
        if (v > 0 && P.targets.has(name)) out.push([name, a]);      // one-way targets (head-oval, chin-triangle)
        if (P.targets.has(`${name}-l`)) out.push([`${name}-${v > 0 ? 'l' : 'r'}`, a]);      // asymmetries lean one way or the other
    }
    return out;
}

// The mean of a joint's eight marker vertices.
export function jointOf(P, V, name, out) {
    const s = P.joints[name];
    let x = 0, y = 0, z = 0;
    for (let i = s; i < s + 8; i++) { x += V[i * 3]; y += V[i * 3 + 1]; z += V[i * 3 + 2]; }
    out[0] = x / 8; out[1] = y / 8; out[2] = z / 8;
    return out;
}

// Where the vertices of a fitted mesh are on a shaped base mesh V (same units as V).
export function fit(f, V, out) {
    const n = f.nv, r = f.refs, w = f.w, o = f.off;
    const sc = [0, 0, 0];
    for (let k = 0; k < 3; k++) { const s = f.scale[k]; sc[k] = Math.abs(V[s[0] * 3 + k] - V[s[1] * 3 + k]) / s[2]; }
    for (let i = 0; i < n; i++) {
        const a = r[i * 3] * 3, b = r[i * 3 + 1] * 3, c = r[i * 3 + 2] * 3, wa = w[i * 3], wb = w[i * 3 + 1], wc = w[i * 3 + 2];
        out[i * 3] = wa * V[a] + wb * V[b] + wc * V[c] + o[i * 3] * sc[0];
        out[i * 3 + 1] = wa * V[a + 1] + wb * V[b + 1] + wc * V[c + 1] + o[i * 3 + 1] * sc[1];
        out[i * 3 + 2] = wa * V[a + 2] + wb * V[b + 2] + wc * V[c + 2] + o[i * 3 + 2] * sc[2];
    }
    return out;
}

// Smooth normals of a mesh whose render vertices (map[i] -> point) share points across
// texture seams: accumulated per point, so a seam does not show.
export function normalsOf(pts, map, idx, acc, out) {
    acc.fill(0, 0, pts.length);
    for (let t = 0; t < idx.length; t += 3) {
        const a = map[idx[t]] * 3, b = map[idx[t + 1]] * 3, c = map[idx[t + 2]] * 3;
        const ux = pts[b] - pts[a], uy = pts[b + 1] - pts[a + 1], uz = pts[b + 2] - pts[a + 2];
        const vx = pts[c] - pts[a], vy = pts[c + 1] - pts[a + 1], vz = pts[c + 2] - pts[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        acc[a] += nx; acc[a + 1] += ny; acc[a + 2] += nz; acc[b] += nx; acc[b + 1] += ny; acc[b + 2] += nz; acc[c] += nx; acc[c + 1] += ny; acc[c + 2] += nz;
    }
    for (let i = 0; i < map.length; i++) {
        const p = map[i] * 3, x = acc[p], y = acc[p + 1], z = acc[p + 2], l = Math.hypot(x, y, z) || 1;
        out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
    }
    return out;
}
