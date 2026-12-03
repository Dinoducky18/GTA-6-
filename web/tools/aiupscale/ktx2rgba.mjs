// KTX2 -> raw RGBA (for the quality measurements: what a build's compressed colour file really holds).
//   node web/tools/aiupscale/ktx2rgba.mjs <in.ktx2> <out.rgba>   (writes width, height as two u32 then the bytes)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const V = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'vendor', 'basis');
const BASIS = createRequire(import.meta.url)(path.join(V, 'basis_transcoder.js'));
const m = await BASIS({ wasmBinary: fs.readFileSync(path.join(V, 'basis_transcoder.wasm')) });
m.initializeBasis();
const f = new m.KTX2File(new Uint8Array(fs.readFileSync(process.argv[2])));
if (!f.isValid() || !f.startTranscoding()) throw new Error('bad KTX2');
const w = f.getWidth(), h = f.getHeight(), n = f.getImageTranscodedSizeInBytes(0, 0, 0, 13), out = new Uint8Array(n);
if (!f.transcodeImage(out, 0, 0, 0, 13, 0, -1, -1)) throw new Error('transcode failed');
const head = Buffer.alloc(8); head.writeUInt32LE(w, 0); head.writeUInt32LE(h, 4);
fs.writeFileSync(process.argv[3], Buffer.concat([head, Buffer.from(out)]));
console.log(path.basename(process.argv[2]), w, h, f.isUASTC() ? 'UASTC' : 'ETC1S');
