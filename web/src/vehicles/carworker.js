// The worker's side of growing car bodies ahead of need (carprebuild.js is the page's
// side). This module is part of the game's one script like every other; in the page it
// does nothing. In a worker (made from the text of the modules it needs, with
// self.__NH_CAR_WORKER set) it answers each { id, lod, whole } with the packed body.

import { buildBody, wholeBody, dropBody } from './carbody.js';
import { packModel } from './carpack.js';
import { buildKit, packKit } from './bodykit.js';
import { setCarAo } from './carao.js';

export function answer(msg) {
    if (msg.kit) return packKit(buildKit(msg.id, msg.kit, msg.panels));      // a body kit (bodykit.js)
    const m = buildBody(msg.id, msg.lod);
    const whole = msg.whole && msg.lod === 0 ? wholeBody(msg.id, 0, true) : null;
    const packed = packModel(m, whole);
    dropBody(msg.id, msg.lod);       // the page keeps it from here on
    return packed;
}

if (typeof self !== 'undefined' && self.__NH_CAR_WORKER) {
    self.onmessage = (e) => {
        if (e.data && e.data.aoTable) { setCarAo(e.data.aoTable); return; }      // the baked shading (carao.js), sent once before any body
        try {
            const t0 = Date.now();
            const { data, transfer } = answer(e.data);
            self.postMessage({ ok: true, id: e.data.id, lod: e.data.lod, ms: Date.now() - t0, data }, transfer);
        } catch (err) {
            self.postMessage({ ok: false, id: e.data.id, lod: e.data.lod, error: String(err && err.stack || err) });
        }
    };
    self.postMessage({ ready: true });
}
