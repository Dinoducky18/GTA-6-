// The neural voices' worker file as it is put beside the page: the text front end (src/audio/neuralvoice/front.js,
// a module of the game, with its `export` words taken out) followed by the worker itself (nv-worker.js). One file,
// no imports: a worker started from a plain file cannot load the game's modules.
// Used by web/tools/voices/fetch_voices.mjs and by web/build.mjs (which writes it again at every build, so that the
// worker always matches the game's code).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NV_DIR = path.join(path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url)))), 'src', 'audio', 'neuralvoice');
export function nvWorkerSource() {
    const front = fs.readFileSync(path.join(NV_DIR, 'front.js'), 'utf8');
    if (/^\s*import\s/m.test(front)) throw new Error('neuralvoice/front.js must not import anything: it is written into the worker file');
    const worker = fs.readFileSync(path.join(NV_DIR, 'nv-worker.js'), 'utf8');
    return `'use strict';\n// ---- src/audio/neuralvoice/front.js ----\n${front.replace(/^export\s+/gm, '')}\n// ---- src/audio/neuralvoice/nv-worker.js ----\n${worker}`;
}
// web/build.mjs: bring the voices folder (web/assets/voices/, if it was fetched) to where an edition's page finds it,
// with the worker written fresh. Returns { count, bytes } (0 when there is no folder).
export function nvCopyVoices(from, to) {
    if (!fs.existsSync(path.join(from, 'nv.json'))) return { count: 0, bytes: 0 };
    fs.mkdirSync(to, { recursive: true });
    let count = 0, bytes = 0;
    for (const n of fs.readdirSync(from)) {
        const a = path.join(from, n), b = path.join(to, n);
        if (!fs.statSync(a).isFile()) continue;
        fs.rmSync(b, { force: true });
        if (n === 'nv-worker.js') fs.writeFileSync(b, nvWorkerSource());
        else { try { fs.linkSync(a, b); } catch (e) { fs.copyFileSync(a, b); } }
        count++; bytes += fs.statSync(b).size;
    }
    return { count, bytes };
}
