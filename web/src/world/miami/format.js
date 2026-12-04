// Read the Miami map data (the binary layout written by web/tools/miami/convert.mjs).
// Positions are metres from the area's north-west corner (x east, z south).

const Q = 4;
export function parseMiami(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let p = 0;
    const u8r = () => dv.getUint8(p++);
    const u16 = () => { const v = dv.getUint16(p, true); p += 2; return v; };
    const i16 = () => { const v = dv.getInt16(p, true); p += 2; return v; };
    const u32 = () => { const v = dv.getUint32(p, true); p += 4; return v; };
    const f64 = () => { const v = dv.getFloat64(p, true); p += 8; return v; };
    const vu = () => { let v = 0, m = 1, b; do { b = u8r(); v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
    if (u32() !== 0x4d425353) throw new Error('not Miami map data');
    const version = u32();
    const out = { version, lon0: f64(), lat0: f64(), kx: f64(), kz: f64(), w: f64(), h: f64(), strs: [] };
    const nsec = u32();
    const dec = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
    const rle = (n) => { const a = new Uint8Array(n); let k = 0; while (k < n) { const v = u8r(), c = vu(); a.fill(v, k, k + c); k += c; } return a; };
    for (let s = 0; s < nsec; s++) {
        const tag = String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]); p += 4;
        const len = u32(), end = p + len;
        if (tag === 'STRS') {
            const n = u32();
            for (let i = 0; i < n; i++) { const l = u16(); out.strs.push(dec ? dec.decode(u8.subarray(p, p + l)) : String.fromCharCode(...u8.subarray(p, p + l))); p += l; }
        } else if (tag === 'LAND') {
            const W = u16(), H = u16(), cell = u8r();
            out.land = { W, H, cell, a: rle(W * H) };
        } else if (tag === 'DIST') {
            const n = u8r(), names = [];
            for (let i = 0; i < n; i++) names.push(out.strs[u16()]);
            out.dist = { names, a: rle(out.land.W * out.land.H) };
        } else if (tag === 'RNOD') {
            const n = u32();
            const x = new Float32Array(n), z = new Float32Array(n), f = new Uint8Array(n);
            for (let i = 0; i < n; i++) { x[i] = u16() / Q; z[i] = u16() / Q; f[i] = u8r(); }
            out.nodes = { n, x, z, f };
        } else if (tag === 'REDG') {
            const n = u32();
            // fl: bits 0-1 one way (1 a to b, 2 b to a), 2 bridge, 3 causeway, 4 east-west (the road leaves a to the east; else to the south), 5 (a city's data) a tunnel, 6 (round 22) a freeway's carriageway or ramp, 7 (round 22) carried: a deck, or a road over a cutting
            const a = new Int32Array(n), b = new Int32Array(n), cls = new Uint8Array(n), lanes = new Uint8Array(n), fl = new Uint8Array(n), name = new Uint16Array(n);
            for (let i = 0; i < n; i++) { a[i] = vu(); b[i] = vu(); cls[i] = u8r(); lanes[i] = u8r(); fl[i] = u8r(); name[i] = u16(); }
            out.edges = { n, a, b, cls, lanes, fl, name };
        } else if (tag === 'BLDG') {
            const n = u32();
            const x = new Float32Array(n), z = new Float32Array(n), w = new Float32Array(n), d = new Float32Array(n), rot = new Float32Array(n), h = new Float32Array(n);
            const kind = new Uint8Array(n), lv = new Uint8Array(n), name = new Uint16Array(n);
            for (let i = 0; i < n; i++) { x[i] = u16() / Q; z[i] = u16() / Q; w[i] = u16() / 10; d[i] = u16() / 10; rot[i] = i16() / 10000; h[i] = u16() / 10; kind[i] = u8r(); lv[i] = u8r(); name[i] = u16(); }
            out.bld = { n, x, z, w, d, rot, h, kind, lv, name };
        } else if (tag === 'POIS') {
            const n = u32(), list = [];
            for (let i = 0; i < n; i++) { const x = u16() / Q, z = u16() / Q, name = out.strs[u16()], kind = out.strs[u16()], chain = out.strs[u16()], b = u32(); list.push({ x, z, name, kind, chain, box: b === 0xffffffff ? -1 : b }); }
            out.pois = list;
        } else if (tag === 'HGHT') {
            // (a city's data, optional) the real ground heights above the sea: a raster of `cell` metres, in decimetres
            const W = u16(), H = u16(), cell = u16(), a = new Int16Array(W * H);
            let v = 0; for (let i = 0; i < W * H; i++) { const d = vu(); v += (d & 1) ? -((d + 1) >> 1) : (d >> 1); a[i] = v; }
            out.hght = { W, H, cell, a };
        } else if (tag === 'RLFT') {
            // (round 22, a city's data) the lift of road points: metres above (a deck) or below (a cutting, a tunnel) the ground
            const n = u32(), lift = new Float32Array(out.nodes.n);
            let k = 0; for (let i = 0; i < n; i++) { k += vu(); lift[k] = i16() / 10; }
            out.lift = lift;
        } else if (tag === 'FEAT') {
            const n = u32(), list = [];
            for (let i = 0; i < n; i++) { const t = u8r(); list.push({ t, x: u16() / Q, z: u16() / Q }); }
            out.feats = list;
        }
        p = end;
    }
    return out;
}
