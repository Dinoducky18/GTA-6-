// The natural ground from photographic materials: lawn, dry grass, forest floor, sand,
// gravel, dirt, rock on the slopes, and the concrete and paving of yards and plazas.
// Three small maps of the island say how much of each lies where. They are painted
// here by rules, from what is there and not from where it is:
//   - by the zone class (industrial ground is dirt and gravel, lawns in town),
//   - by what grows nearby (forest floor under conifers, sand and dry earth among
//     palms and cactus), by height (beaches at the water line, scree high up),
//   - and by the surface type of every lot (plaza, cobble, concrete, dirt, path...).
// The colour map world/terrain.js paints stays in use as a slow tint (lush and dry
// patches, the shade under trees).

import * as THREE from 'three';
import { WORLD, DISTRICTS } from '../plan.js';
import { fbm2, smoothstep } from '../../core/rng.js';
import { pbrInject, surfUniforms, surfDefines, lay, hasR10 } from './inject.js';
import { detailUniforms, DETAIL_GLSL } from './detail.js';     // (round 9: near detail)
import { keysWeight } from '../keys/keysplan.js';
import { ZONE } from './zones.js';
import { noteTexture } from '../../assets/textures.js';
import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';
// (round 21) where a city's high ground turns to scree: data/cities/<id>.js biome.scree = [from, to] metres (default 90 to 170; ten metres lower here, as before)
const SCREE = (CITYMAP && CITY_DEF.biome && CITY_DEF.biome.scree) || [90, 170];
// (round 23) how high over the water the beach's sand reaches: data/cities/<id>.js biome.beach (default 3.6 m)
const BEACH = CITYMAP && CITY_DEF.biome && Number.isFinite(CITY_DEF.biome.beach) ? CITY_DEF.biome.beach : 3.6;

// weights per channel: A = dry grass, forest floor, sand; B = gravel, dirt, desert;
// C = concrete, plaza paving, cobbles. What is left over is lawn.
const LOT = {
    plaza: [null, null, [0, 255, 0]], cobble: [null, null, [0, 0, 255]], concrete: [null, null, [255, 0, 0]], apron: [null, null, [255, 0, 0]],
    dirt: [null, [0, 255, 0], null], desert: [null, [0, 0, 255], null], path: [null, [255, 0, 0], null],
    forest: [[0, 255, 0], null, null], sand: [[0, 0, 255], null, null], grass: [null, null, null], park: [null, null, null],
    // fields: ripe grain and cut hay are dry grass, ploughed land bare earth, green crops and
    // pasture turf; the golf course is lawn with bunkers of sand; the quarry's floor gravel
    wheat: [[235, 0, 0], null, null], hay: [[190, 0, 0], null, null], plough: [null, [0, 235, 0], null], pasture: [[70, 0, 0], null, null],
    corn: [null, null, null], soy: [null, null, null], fairway: [null, null, null], green: [null, null, null], lawn: [null, null, null],
    bunker: [[0, 0, 255], null, null], gravel: [null, [235, 20, 0], null],
};

// (round 20) Dirt shoulders: a worn band of packed earth and gravel either side of the country roads and the highways
// outside the city (between the asphalt and the grass), painted once into the ground maps: gravel and earth in map B,
// the other grounds pushed back in maps A and C. Under the road itself it is hidden by the road; what shows is the band
// a few metres wide beyond its edge. No texture of its own: the ground's own earth and gravel.
const SHOULDER_KINDS = new Set(['suburb', 'villas', 'village', 'town', 'farm', 'ridge', 'forest', 'woods', 'airfield', 'golf', 'quarry', 'key', 'industry', 'foundry']);
function shoulders(ctx, m, plan, W, H) {
    if (!plan || !plan.edges) return;
    const kx = W / (WORLD.x1 - WORLD.x0), kz = H / (WORLD.z1 - WORLD.z0);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = m === 1 ? 'rgba(110,190,0,0.85)' : 'rgba(0,0,0,0.7)';
    for (const cls of [3, 4]) {
        ctx.lineWidth = Math.max(1.2, ((cls === 4 ? 17 : 9) + 5) * kx);
        ctx.beginPath();
        for (const e of plan.edges) {
            if (e.cls !== cls || e.bridge || e.causeway) continue;
            const d = DISTRICTS[e.district];
            if (!d || !SHOULDER_KINDS.has(d.kind)) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            ctx.moveTo((A.x - WORLD.x0) * kx, (A.z - WORLD.z0) * kz); ctx.lineTo((B.x - WORLD.x0) * kx, (B.z - WORLD.z0) * kz);
        }
        ctx.stroke();
    }
    ctx.restore();
}

export function paintSplat(plan, content, zones, size = 2048) {
    const W = size, H = Math.round(W * (WORLD.z1 - WORLD.z0) / (WORLD.x1 - WORLD.x0));
    // the slow natural layout at a quarter of the size, then scaled up smoothly
    const w = W >> 2, h = H >> 2;
    // (a fourth map, round 10: red where the swamp is, green where the Keys are; the full build's ground reads it)
    const small = [0, 1, 2, 3].map(() => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
    const sctx = small.map((c) => c.getContext('2d'));
    const imgs = sctx.map((x) => x.createImageData(w, h));
    const sx = (WORLD.x1 - WORLD.x0) / w, sz = (WORLD.z1 - WORLD.z0) / h;
    for (let j = 0; j < h; j++) {
        const z = WORLD.z0 + (j + 0.5) * sz;
        for (let i = 0; i < w; i++) {
            const x = WORLD.x0 + (i + 0.5) * sx;
            const ht = plan.heightRaw(x, z);
            imgs[3].data[(j * w + i) * 4 + 3] = 255;
            if (ht < -6) { imgs[0].data[(j * w + i) * 4 + 2] = 255; imgs[0].data[(j * w + i) * 4 + 3] = 255; imgs[1].data[(j * w + i) * 4 + 3] = 255; imgs[2].data[(j * w + i) * 4 + 3] = 255; continue; }     // the sea bed is sand
            const zc = zones.classAt(x, z);
            const pine = zones.veg(x, z, 0), dryVeg = zones.veg(x, z, 1), broad = zones.veg(x, z, 2);
            const n = fbm2(x / 60, z / 60, 3, 5), n2 = fbm2(x / 23, z / 23, 2, 9);
            let dry = 0, forest = 0, sand = 0, gravel = 0, dirt = 0, desert = 0;
            // (round 18) made ground between and round the lots in town: concrete, paving and cobbles (channel C).
            // Before, whatever no lot covered in the centre, the old town and the blocks was the leftover lawn: the
            // owner's big flat green lots right next to buildings
            let conc = 0, pave = 0, cob = 0;
            if (zc === ZONE.INDUSTRIAL) { dirt = 0.55 + 0.4 * smoothstep(-0.2, 0.3, n); gravel = 1 - dirt; conc = 0.35 * smoothstep(-0.1, 0.35, n2); dirt *= 1 - conc; gravel *= 1 - conc; }
            else if (zc === ZONE.CENTRE) { conc = 0.5 + 0.3 * smoothstep(-0.2, 0.3, n2); pave = 1 - conc - 0.08; dry = 0.08 * smoothstep(0.35, 0.6, n); }
            else if (zc === ZONE.OLD) { cob = 0.35 + 0.25 * smoothstep(-0.1, 0.3, n2); conc = 0.45; dry = Math.max(0, 1 - cob - conc) * smoothstep(0.15, 0.5, n); }
            else if (zc === ZONE.RESIDENTIAL) { conc = 0.4 * smoothstep(-0.05, 0.3, n2); dry = smoothstep(0.2, 0.45, n) * 0.8 * (1 - conc); }
            else if (zc === ZONE.SUBURB) dry = smoothstep(0.3, 0.55, n) * 0.5;
            else if (zc === ZONE.FARM) dry = 0.3 + 0.4 * smoothstep(-0.1, 0.4, n);
            else dry = 0.35 + 0.5 * smoothstep(-0.1, 0.4, n);
            // what grows here says what the soil is
            const fk = Math.min(1, pine * 2.2) * (1 - smoothstep(0.3, 0.55, n2) * 0.6);
            if (fk > 0) { forest = fk; dry *= 1 - fk; dirt *= 1 - fk; gravel *= 1 - fk; }
            const dk = Math.min(1, dryVeg * 2.5);
            if (dk > 0 && zc !== ZONE.INDUSTRIAL) { desert = dk * (1 - forest) * (0.6 + 0.4 * smoothstep(-0.3, 0.2, n2)); sand = Math.max(sand, dk * (1 - forest) - desert); dry *= 1 - dk; }
            if (broad > 0.25 && zc === ZONE.OPEN) dry *= 1 - Math.min(1, broad) * 0.7;
            // beaches and the sea bed (quays stay as they are)
            if (ht < BEACH && zc !== ZONE.INDUSTRIAL) {
                const t = smoothstep(BEACH, BEACH - 1.4, ht);
                dry *= 1 - t; forest *= 1 - t; gravel *= 1 - t; dirt *= 1 - t; desert *= 1 - t; sand = Math.max(sand, t);
            }
            if (ht < 0.3) { const t = smoothstep(0.3, -1, ht); dry *= 1 - t; forest *= 1 - t; dirt *= 1 - t; desert *= 1 - t; sand = Math.max(sand, t * (1 - gravel)); }
            // the swamp (world/everglades/): dry sawgrass over the shallow water, mud on the banks
            // and under the sloughs, forest floor on the hammocks; no sand
            const sw = plan.swampAt ? plan.swampAt(x, z) : 0;
            imgs[3].data[(j * w + i) * 4] = Math.min(255, sw * 255); imgs[3].data[(j * w + i) * 4 + 1] = keysWeight(x, z) * 255;
            if (sw > 0.05) {
                const m = smoothstep(0.05, 0.5, sw), mud = smoothstep(0.02, 0.15, ht) * smoothstep(0.6, 0.35, ht), hm = smoothstep(0.5, 0.8, ht), deep = smoothstep(-0.35, -0.8, ht);
                const t = { dry: (1 - hm) * (1 - deep) * (1 - mud * 0.7) * (0.75 + 0.25 * n), forest: hm * (1 - smoothstep(1.4, 1.8, ht)), sand: 0, gravel: smoothstep(1.4, 1.8, ht) * 0.6, dirt: Math.max(mud * 0.8, deep * 0.9), desert: 0 };
                dry += (t.dry - dry) * m; forest += (t.forest - forest) * m; sand += (t.sand - sand) * m; gravel += (t.gravel - gravel) * m; dirt += (t.dirt - dirt) * m; desert += (t.desert - desert) * m;
            }
            // high ground: scree
            if (ht > SCREE[0] - 10) { const t = smoothstep(SCREE[0] - 10, SCREE[1] - 20, ht); forest *= 1 - t; dry *= 1 - t; gravel = Math.max(gravel, t); }
            const k = (j * w + i) * 4;
            imgs[0].data[k] = dry * 255; imgs[0].data[k + 1] = forest * 255; imgs[0].data[k + 2] = sand * 255; imgs[0].data[k + 3] = 255;
            imgs[1].data[k] = gravel * 255; imgs[1].data[k + 1] = dirt * 255; imgs[1].data[k + 2] = desert * 255; imgs[1].data[k + 3] = 255;
            imgs[2].data[k] = conc * 255; imgs[2].data[k + 1] = pave * 255; imgs[2].data[k + 2] = cob * 255; imgs[2].data[k + 3] = 255;
        }
    }
    // (the three full-size maps are the layers of ONE array texture: Direct3D lets a material read 16 textures and no
    // more, and the ground read 21. The pixels are copied out of each canvas as it is finished and the canvas let go)
    const out = { arr: null, region: null };
    const data = new Uint8Array(W * H * 4 * 3);
    const toPx = (x, z) => [(x - WORLD.x0) / (WORLD.x1 - WORLD.x0) * W, (z - WORLD.z0) / (WORLD.z1 - WORLD.z0) * H];
    for (let m = 0; m < 4; m++) {
        sctx[m].putImageData(imgs[m], 0, 0);
        if (m === 3) {
            // (the region map is slow, smooth data: kept at its painted quarter size, filtered by the card)
            const t = new THREE.CanvasTexture(small[3]);
            t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false;
            t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
            noteTexture(w, h, 1, false);
            out.region = t;
            continue;
        }
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(small[m], 0, 0, W, H);
        for (const gr of content.grounds()) {
            const lot = LOT[gr.type];
            if (!lot) continue;
            const col = lot[m] || [0, 0, 0];
            const [x0, y0] = toPx(gr.x0, gr.z0), [x1, y1] = toPx(gr.x1, gr.z1);
            ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
            if (gr.type === 'park' || gr.type === 'green' || gr.type === 'bunker') { ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, 0, 7); ctx.fill(); }
            else ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        }
        shoulders(ctx, m, plan, W, H);
        data.set(ctx.getImageData(0, 0, W, H).data, m * W * H * 4);
        c.width = c.height = 0;
        small[m].width = small[m].height = 0;
    }
    const arr = new THREE.DataArrayTexture(data, W, H, 3);
    arr.format = THREE.RGBAFormat; arr.type = THREE.UnsignedByteType;
    arr.flipY = false; arr.colorSpace = THREE.NoColorSpace; arr.generateMipmaps = false;
    arr.minFilter = arr.magFilter = THREE.LinearFilter; arr.wrapS = arr.wrapT = THREE.ClampToEdgeWrapping;
    arr.needsUpdate = true;
    arr.onUpdate = () => { arr.image.data = null; };      // (the bytes go once the card has them)
    noteTexture(W, H, 3, false);
    out.arr = arr;
    return out;
}

// opts.plain (round 16, owner: Mini, and Low / Very low in Light and Full): the simpler ground. The painted map, the
// three splat maps and the colour of the TWO strongest grounds there (two texture reads where the full ground makes up
// to a dozen layers of three each), no noise layers, no detail masks, no near detail and no normal maps (the land's own
// normal). opts.wet: the wetness uniform to share with the full ground.
export function pbrTerrainMaterial(P, albedo, splat, opts = {}) {
    const L = P.surf.L;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
    mat.userData.uWet = opts.wet || { value: 0 };
    if (opts.plain) return plainTerrain(P, mat, albedo, splat);
    // round 10 (the full build): more grounds mixed in by rule (R10 below)
    const r10 = hasR10(P) && splat.region ? {
        R10: true, L_SANDW: lay(P, 'sandWet', 'sand'), L_SANDC: lay(P, 'sandCoast', 'sand'), L_MUD: lay(P, 'mud', 'dirt'), L_SWMUD: lay(P, 'swampMud', 'dirt'),
        L_SWLEAF: lay(P, 'swampLeaves', 'forestLeaves'), L_GRASS2: lay(P, 'grassLeafy', 'grass'), L_FOREST2: lay(P, 'forestFloor', 'forest'), L_CORAL: lay(P, 'coralGround', 'sand'),
        L_CORALG: lay(P, 'coralGravel', 'gravel'), L_ROCKC: lay(P, 'rockCoast', 'rock'), L_ROCKD: lay(P, 'rockDark', 'rock'), L_HEX: lay(P, 'hexPaving', 'plazaStone'),
    } : {};
    return pbrInject(mat, {
        key: 'terrain', fade: false,
        defines: { ...surfDefines(P), L_GRASS: L.grass, L_FOREST: L.forest, L_SAND: L.sand, L_GRAVEL: L.gravel, L_DIRT: L.dirt, L_ROCK: L.rock, L_CONC: L.concreteFloor, L_PAVE: L.plazaStone, L_COBBLE: L.cobble, L_LEAVES: L.forestLeaves, L_DRY: L.dryGrass, L_DESERT: L.desert, ...r10 },
        uniforms: {
            ...surfUniforms(P), ...detailUniforms(), uAlbedo: { value: albedo }, uRegion: { value: splat.region },
            uSplat: { value: splat.arr },
            uWet: mat.userData.uWet,
            uWorld: { value: new THREE.Vector4(WORLD.x0, WORLD.z0, WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0) },
        },
        fragDecl: /* glsl */`
            uniform sampler2D uAlbedo; uniform highp sampler2DArray uSplat; uniform sampler2D uRegion;
            uniform float uWet; uniform vec4 uWorld;
            ${DETAIL_GLSL}
            vec3 tC; vec3 tN; float tR; float tA; float tSum;
            void tAdd(int layer, float w, vec3 tint, vec2 p, vec2 dx, vec2 dy) {
                if (w < 0.02) return;
                float t = uSI[layer].x;
                // (round 19) natural ground hex-tiled at High and Ultra (world/pbr/surfq.js); paving keeps its grid
                bool grid = layer == L_CONC || layer == L_PAVE || layer == L_COBBLE;
                #ifdef R10
                    grid = grid || layer == L_HEX;
                #endif
                Surf s = surfAR(layer, p / t, dx / t, dy / t, grid ? 0.0 : uAntiRep.x);
                tC += s.c * tint * w; tN += s.n * w; tR += s.r * w; tA += s.ao * w; tSum += w;
            }`,
        fragCode: /* glsl */`
            vec2 auv = (vPW.xz - uWorld.xy) / uWorld.zw;
            vec3 alb = texture2D(uAlbedo, auv).rgb;
            vec3 sa = texture(uSplat, vec3(auv, 0.0)).rgb, sb = texture(uSplat, vec3(auv, 1.0)).rgb, sc = texture(uSplat, vec3(auv, 2.0)).rgb;
            vec3 N = normalize(vNW);
            float slope = 1.0 - clamp(N.y, 0.0, 1.0);
            vec4 slow = texture2D(uPN, vPW.xz / 173.0);
            vec4 mid = texture2D(uPN, vPW.zx / 29.0 + 0.19);
            float wRock = smoothstep(0.3, 0.5, slope + (slow.g - 0.5) * 0.12);
            float paved = sc.r + sc.g + sc.b;
            float others = sa.r + sa.g + sa.b + sb.r + sb.g + sb.b + paved;
            float k = (1.0 - wRock) / max(1.0, others);
            float lawn = max(0.0, 1.0 - others) * (1.0 - wRock);
            vec2 p = vPW.xz, pdx = dFdx(p), pdy = dFdy(p);
            // steep rock is mapped from the side it faces
            vec2 rp = abs(N.x) > abs(N.z) ? vPW.zy : vPW.xy;
            rp = slope > 0.45 ? rp : p;
            vec2 rdx = dFdx(rp), rdy = dFdy(rp);
            tC = vec3(0.0); tN = vec3(0.0); tR = 0.0; tA = 0.0; tSum = 0.0;
            float lv = smoothstep(0.42, 0.6, mid.g * 0.6 + slow.a * 0.4);
            #ifdef R10
                // round 10: the swamp (red) and the Keys (green) from the region map; a second turf,
                // a second forest floor, mud, coastal and wet sand, coral ground and dark rock by slow fields
                vec4 rgn = texture2D(uRegion, auv);
                float swK = smoothstep(0.3, 0.7, rgn.r), kyK = smoothstep(0.2, 0.6, rgn.g);
                // (the leafy turf is a lawn with fallen leaves, browner: small patches of it, tinted towards the lawn)
                float g2 = smoothstep(0.6, 0.75, slow.g * 0.55 + mid.b * 0.45);
                tAdd(L_GRASS, lawn * (1.0 - g2), vec3(1.25, 1.3, 1.1) * (0.85 + 0.35 * mid.r), p, pdx, pdy);
                tAdd(L_GRASS2, lawn * g2, vec3(0.62, 1.1, 0.5) * (0.85 + 0.35 * mid.r), p, pdx, pdy);
                tAdd(L_DRY, sa.r * k, vec3(0.95 + 0.2 * mid.g), p, pdx, pdy);
                float f2 = smoothstep(0.45, 0.65, slow.b * 0.5 + mid.r * 0.5);
                tAdd(L_FOREST, sa.g * k * (1.0 - lv) * (1.0 - f2) * (1.0 - swK), vec3(1.0), p, pdx, pdy);
                tAdd(L_FOREST2, sa.g * k * (1.0 - lv) * f2 * (1.0 - swK), vec3(1.0), p, pdx, pdy);
                tAdd(L_LEAVES, sa.g * k * lv * (1.0 - swK), vec3(1.0), p, pdx, pdy);
                tAdd(L_SWLEAF, sa.g * k * swK, vec3(1.0), p, pdx, pdy);
                float wetS = smoothstep(1.5, 0.6, vPW.y), cs = smoothstep(0.45, 0.65, mid.g);
                float sw = sa.b * k;
                tAdd(L_SAND, sw * (1.0 - wetS) * (1.0 - cs) * (1.0 - kyK), vec3(1.08, 1.02, 0.94), p, pdx, pdy);
                tAdd(L_SANDC, sw * (1.0 - wetS) * cs * (1.0 - kyK), vec3(1.04, 1.0, 0.94), p, pdx, pdy);
                tAdd(L_CORAL, sw * (1.0 - wetS) * kyK, vec3(1.0), p, pdx, pdy);
                tAdd(L_SANDW, sw * wetS, vec3(1.0), p, pdx, pdy);
                tAdd(L_GRAVEL, sb.r * k * (1.0 - kyK), vec3(1.0), p, pdx, pdy);
                tAdd(L_CORALG, sb.r * k * kyK, vec3(1.0), p, pdx, pdy);
                float md = smoothstep(0.5, 0.7, slow.a);
                tAdd(L_DIRT, sb.g * k * (1.0 - swK) * (1.0 - md), vec3(1.0), p, pdx, pdy);
                tAdd(L_MUD, sb.g * k * (1.0 - swK) * md, vec3(1.0), p, pdx, pdy);
                tAdd(L_SWMUD, sb.g * k * swK, vec3(1.0), p, pdx, pdy);
                tAdd(L_DESERT, sb.b * k, vec3(1.05, 1.0, 0.92), p, pdx, pdy);
                float rd = smoothstep(0.45, 0.65, slow.r);
                tAdd(L_ROCK, wRock * (1.0 - kyK) * (1.0 - rd), vec3(0.95, 0.93, 0.9), rp, rdx, rdy);
                tAdd(L_ROCKD, wRock * (1.0 - kyK) * rd, vec3(1.0), rp, rdx, rdy);
                tAdd(L_ROCKC, wRock * kyK, vec3(1.0), rp, rdx, rdy);
                tAdd(L_CONC, sc.r * k, vec3(1.05), p, pdx, pdy);
                float hx = step(0.6, slow.b);
                tAdd(L_PAVE, sc.g * k * (1.0 - hx), vec3(1.05), p, pdx, pdy);
                tAdd(L_HEX, sc.g * k * hx, vec3(1.0), p, pdx, pdy);
                tAdd(L_COBBLE, sc.b * k, vec3(0.9), p, pdx, pdy);
            #else
            // lawn, greener and darker in patches; dry grass is the same turf bleached
            tAdd(L_GRASS, lawn, vec3(1.25, 1.3, 1.1) * (0.85 + 0.35 * mid.r), p, pdx, pdy);
            tAdd(L_DRY, sa.r * k, vec3(0.95 + 0.2 * mid.g), p, pdx, pdy);
            // forest floor: bare earth and needles, drifts of leaves and moss between
            tAdd(L_FOREST, sa.g * k * (1.0 - lv), vec3(1.0), p, pdx, pdy);
            tAdd(L_LEAVES, sa.g * k * lv, vec3(1.0), p, pdx, pdy);
            tAdd(L_SAND, sa.b * k, vec3(1.08, 1.02, 0.94), p, pdx, pdy);
            tAdd(L_GRAVEL, sb.r * k, vec3(1.0), p, pdx, pdy);
            tAdd(L_DIRT, sb.g * k, vec3(1.0), p, pdx, pdy);
            tAdd(L_DESERT, sb.b * k, vec3(1.05, 1.0, 0.92), p, pdx, pdy);
            tAdd(L_ROCK, wRock, vec3(0.95, 0.93, 0.9), rp, rdx, rdy);
            tAdd(L_CONC, sc.r * k, vec3(1.05), p, pdx, pdy);
            tAdd(L_PAVE, sc.g * k, vec3(1.05), p, pdx, pdy);
            tAdd(L_COBBLE, sc.b * k, vec3(0.9), p, pdx, pdy);
            #endif
            if (tSum < 0.02) tAdd(L_GRASS, 1.0, vec3(1.0), p, pdx, pdy);
            vec3 base = tC / tSum;
            // the painted map as a slow tint: lush and dry patches, shade under trees
            float al = lum(alb);
            base *= mix(1.0, clamp(al / 0.2, 0.5, 1.3), 0.5 * (1.0 - wRock));
            base = mix(base, base * alb / max(al, 0.03), 0.18 * (1.0 - min(1.0, paved)));
            base *= 0.84 + 0.3 * slow.r;
            // grime and stains on paved yards
            base *= 1.0 - min(1.0, paved) * (0.2 * smoothstep(0.5, 0.85, mid.a) + 0.1 * smoothstep(0.55, 0.9, slow.a));
            #ifdef HAS_DET
                // (round 10) cracks and smudges from the detail masks on paved yards
                vec3 dm = texture2D(uDet, p / 5.3).rgb;
                base *= 1.0 - min(1.0, paved) * (0.35 * smoothstep(0.72, 0.95, dm.b) + 0.12 * smoothstep(0.55, 1.0, dm.g));
            #endif
            base = mix(base, base * vec3(0.7, 0.85, 0.85), smoothstep(0.5, -2.0, vPW.y));
            float wetK = uWet * smoothstep(-0.5, 1.0, vPW.y);
            base *= 1.0 - 0.35 * wetK;
            diffuseColor.rgb *= base;
            pbrRough = mix(tR / tSum, tR / tSum * 0.55, uWet * (0.5 + 0.5 * min(1.0, paved)));
            // (round 20) dry earth, gravel, sand, dry grass and turf read matte and dusty in a low sun: rougher when dry
            pbrRough = mix(pbrRough, max(pbrRough, 0.95), (1.0 - min(1.0, paved)) * (1.0 - wRock * 0.6) * (1.0 - uWet * 0.8));
            pbrAO = mix(1.0, tA / tSum, 0.75);
            // (round 9) soil and pebbles, or the pores of paved yards, near the camera
            { float detCav = 1.0; tN = nhDetailN(normalize(tN), vPW.xz / 0.8, min(1.0, paved) > 0.5 ? 1.0 : 3.0, 0.8, nhDetW(vPW) * (1.0 - wRock * 0.5), vPW, detCav); pbrAO *= detCav; }
            pbrN = surfWorld(normalize(tN), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, -1.0), N, 0.9);`,
    });
}

// (round 16) The plain ground: see pbrTerrainMaterial opts.plain.
function plainTerrain(P, mat, albedo, splat) {
    const L = P.surf.L;
    mat.name = 'terrain (plain)';
    return pbrInject(mat, {
        key: 'terrain-plain', fade: false,
        defines: { ...surfDefines(P), PBR_NOR: false, HAS_DET: false, L_GRASS: L.grass, L_FOREST: L.forest, L_SAND: L.sand, L_GRAVEL: L.gravel, L_DIRT: L.dirt, L_ROCK: L.rock, L_CONC: L.concreteFloor, L_PAVE: L.plazaStone, L_COBBLE: L.cobble, L_DRY: L.dryGrass, L_DESERT: L.desert },
        uniforms: {
            ...surfUniforms(P), uAlbedo: { value: albedo },
            uSplat: { value: splat.arr },
            uWet: mat.userData.uWet,
            uWorld: { value: new THREE.Vector4(WORLD.x0, WORLD.z0, WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0) },
        },
        fragDecl: /* glsl */`
            uniform sampler2D uAlbedo; uniform highp sampler2DArray uSplat;
            uniform float uWet; uniform vec4 uWorld;
            int pL1; int pL2; float pW1; float pW2; vec3 pT1; vec3 pT2;
            // keeps the two strongest grounds
            void pTake(int layer, float w, vec3 tint) {
                if (w > pW1) { pL2 = pL1; pW2 = pW1; pT2 = pT1; pL1 = layer; pW1 = w; pT1 = tint; }
                else if (w > pW2) { pL2 = layer; pW2 = w; pT2 = tint; }
            }`,
        fragCode: /* glsl */`
            vec2 auv = (vPW.xz - uWorld.xy) / uWorld.zw;
            vec3 alb = texture2D(uAlbedo, auv).rgb;
            vec3 sa = texture(uSplat, vec3(auv, 0.0)).rgb, sb = texture(uSplat, vec3(auv, 1.0)).rgb, sc = texture(uSplat, vec3(auv, 2.0)).rgb;
            vec3 N = normalize(vNW);
            float slope = 1.0 - clamp(N.y, 0.0, 1.0);
            float wRock = smoothstep(0.3, 0.5, slope);
            float paved = sc.r + sc.g + sc.b;
            float others = sa.r + sa.g + sa.b + sb.r + sb.g + sb.b + paved;
            float k = (1.0 - wRock) / max(1.0, others);
            float lawn = max(0.0, 1.0 - others) * (1.0 - wRock);
            pL1 = L_GRASS; pL2 = L_GRASS; pW1 = 0.0; pW2 = 0.0; pT1 = vec3(1.0); pT2 = vec3(1.0);
            pTake(L_GRASS, lawn, vec3(1.25, 1.3, 1.1));
            pTake(L_DRY, sa.r * k, vec3(1.0));
            pTake(L_FOREST, sa.g * k, vec3(1.0));
            pTake(L_SAND, sa.b * k, vec3(1.08, 1.02, 0.94));
            pTake(L_GRAVEL, sb.r * k, vec3(1.0));
            pTake(L_DIRT, sb.g * k, vec3(1.0));
            pTake(L_DESERT, sb.b * k, vec3(1.05, 1.0, 0.92));
            pTake(L_ROCK, wRock, vec3(0.95, 0.93, 0.9));
            pTake(L_CONC, sc.r * k, vec3(1.05));
            pTake(L_PAVE, sc.g * k, vec3(1.05));
            pTake(L_COBBLE, sc.b * k, vec3(0.9));
            vec2 p = vPW.xz, pdx = dFdx(p), pdy = dFdy(p);
            float t1 = uSI[pL1].x, t2 = uSI[pL2].x;
            vec3 c1 = surfCol(pL1, p / t1, pdx / t1, pdy / t1) * pT1;
            float w2 = pW2 / max(pW1 + pW2, 1e-3);
            vec3 base = c1;
            if (w2 > 0.04) base = mix(c1, surfCol(pL2, p / t2, pdx / t2, pdy / t2) * pT2, w2);
            // the painted map as a slow tint, as the full ground has it
            float al = lum(alb);
            base *= mix(1.0, clamp(al / 0.2, 0.5, 1.3), 0.5 * (1.0 - wRock));
            base = mix(base, base * alb / max(al, 0.03), 0.18 * (1.0 - min(1.0, paved)));
            base = mix(base, base * vec3(0.7, 0.85, 0.85), smoothstep(0.5, -2.0, vPW.y));
            float wetK = uWet * smoothstep(-0.5, 1.0, vPW.y);
            base *= 1.0 - 0.35 * wetK;
            diffuseColor.rgb *= base;
            pbrRough = mix(mix(uSI[pL1].y, uSI[pL2].y, w2), 0.5, uWet * 0.5);
            pbrRough = mix(pbrRough, max(pbrRough, 0.95), (1.0 - min(1.0, paved)) * (1.0 - wRock * 0.6) * (1.0 - uWet * 0.8));
            pbrAO = 1.0;
            pbrN = N;`,
    });
}
