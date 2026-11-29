// The props of round 10 arrive after the game has started (the full build only). Reading
// every model before the first frame would lengthen the loading screen; instead the
// loading screen reads the textures and the older props, and this streams the rest in
// while the game runs, in small pieces so that no frame is long:
//   1. one model at a time is decoded (its .glb unpacked from the page, its pictures
//      decoded by the browser off the main thread), the next while the last one's
//      pictures go up,
//   2. one of its textures a frame is sent to the graphics card (renderer.initTexture),
//      so no frame uploads more than one picture,
//   3. once they are all there, the chunks already in full detail get the new props, one
//      chunk a frame (world/pbr/props.js extraChunk); chunks that come into detail later
//      get them as they are built.
// tick() is called every frame by world/pbr/hooks.js (pbrUpdate). State for the tests:
// window.__NH_PBR.stream = { total, loaded, uploads, ready, ms (longest step) }.

import { loadLazyModel, lazyModelIds } from '../../assets/models.js';
import { extraChunk } from './props.js';
import { releaseAssets } from '../../assets/store.js';

const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap'];

export function streamInit(P) {
    P.baseHave = { ...P.models };
    const ids = lazyModelIds();
    P.stream = { ids, total: ids.length, loaded: 0, uploads: 0, ready: ids.length === 0, busy: false, textures: [], ms: 0, started: 0, done: 0 };
    P.extrasReady = ids.length === 0;
}

// Everything at once (for the automated tests, which run at a few seconds a frame):
// window.__NH_PBR.streamFinish() reads every model left, sends its pictures to the card
// and gives the chunks in full detail their new props, then the per-frame path has
// nothing left to do.
export async function streamFinish(city, P) {
    const S = P.stream;
    if (!S) return;
    while (S.busy) await new Promise((r) => setTimeout(r, 20));
    while (S.ids.length) {
        const id = S.ids.shift();
        const before = new Set(Object.keys(P.models));
        try { await loadLazyModel(id, P.tier, P.models); } catch (e) { console.warn(`model ${id} could not be read: ${e.message}`); }
        for (const name of Object.keys(P.models)) if (!before.has(name)) for (const lod of P.models[name].lods) for (const mat of [].concat(lod.material)) for (const k of TEX_KEYS) if (mat && mat[k]) S.textures.push(mat[k]);
        S.loaded++;
    }
    for (const t of S.textures.splice(0)) { if (city.renderer && city.renderer.initTexture) { try { city.renderer.initTexture(t); } catch (e) { /* on first use */ } } S.uploads++; }
    if (!S.ready) { S.ready = true; S.done = performance.now(); P.extrasReady = true; releaseAssets(); }
    for (const ch of city.live.values()) if (!ch.pbrExtraDone && ch.pbrIds) extraChunk(city, P, ch);
    S.redressed = true;
}

export function streamTick(city, P) {
    const S = P.stream;
    if (S && !P.streamFinish) P.streamFinish = () => streamFinish(city, P);
    if (!S || (S.ready && S.redressed)) return;
    const t0 = performance.now();
    if (!S.started) S.started = t0;
    // (1) the next model is decoded while the last one's pictures go up (its decoding is asynchronous)
    if (S.ids.length && !S.busy) {
        const id = S.ids.shift();
        S.busy = true;
        const before = new Set(Object.keys(P.models));
        loadLazyModel(id, P.tier, P.models).then(() => {
            for (const name of Object.keys(P.models)) {
                if (before.has(name)) continue;
                for (const lod of P.models[name].lods) for (const mat of [].concat(lod.material)) for (const k of TEX_KEYS) if (mat && mat[k] && !S.textures.includes(mat[k])) S.textures.push(mat[k]);
            }
            S.loaded++; S.busy = false;
        }, (e) => { console.warn(`model ${id} could not be read: ${e.message}`); S.loaded++; S.busy = false; });
    }
    if (S.textures.length) {
        // (2) one texture a frame to the graphics card
        const t = S.textures.shift();
        if (city.renderer && city.renderer.initTexture) { try { city.renderer.initTexture(t); } catch (e) { /* uploaded on first use */ } }
        S.uploads++;
    } else if (S.ids.length || S.busy) {
        // (waiting for a model's decoding)
    } else if (!S.ready) {
        S.ready = true; S.done = performance.now();
        P.extrasReady = true;
        releaseAssets();        // (the page's text of the models is not needed again)
    } else if (S.ready) {
        // (3) the chunks already in full detail, one a frame
        let left = false;
        for (const ch of city.live.values()) {
            if (ch.pbrExtraDone || !ch.pbrIds) continue;
            if (left) break;
            extraChunk(city, P, ch);
            left = true;
        }
        if (!left) S.redressed = true;
    }
    S.ms = Math.max(S.ms, performance.now() - t0);
}
