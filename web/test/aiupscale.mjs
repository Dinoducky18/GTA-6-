// AI texture enhancement, the engines (round 20, "NPU"): every path this browser offers (WebNN on the CPU / GPU /
// NPU device types, WebGL2 shaders, the bicubic fallback) runs the four fixtures (two colour maps, a normal map,
// roughness; CC0 crops at 128 px, web/test/fixtures/aiupscale) and is compared with the reference implementation
// (web/tools/aiupscale/srref.py with the same weights). Also: wrap-around (no seam), no colour shift, the KTX2
// encoding read back, and the time per tile. Writes side-by-side crops to web/test/shots/r20/npu/.
//
//   node web/test/aiupscale.mjs          (no game build needed)
//
// Exit code 1 if a path that started gives a wrong picture.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(here, '..');
const FIX = path.join(here, 'fixtures', 'aiupscale');
const SHOTS = path.join(here, 'shots', 'r20', 'npu');
fs.mkdirSync(SHOTS, { recursive: true });
const b64 = (p) => fs.readFileSync(p).toString('base64');
const wsrc = fs.readFileSync(path.join(WEB, 'src', 'assets', 'aiupscale', 'worker.js'), 'utf8').replace('export function aiWorkerMain', 'function aiWorkerMain');
const fx = JSON.parse(fs.readFileSync(path.join(FIX, 'index.json'), 'utf8'));
const data = {
    weights: b64(path.join(WEB, 'vendor', 'aiupscale', 'sr2x-tex.srw')),
    trJs: fs.readFileSync(path.join(WEB, 'vendor', 'basis', 'basis_transcoder.js'), 'utf8'), trWasm: b64(path.join(WEB, 'vendor', 'basis', 'basis_transcoder.wasm')),
    encJs: fs.readFileSync(path.join(WEB, 'vendor', 'basis', 'basis_encoder.js'), 'utf8'), encWasm: b64(path.join(WEB, 'vendor', 'basis', 'basis_encoder.wasm')),
    items: fx.items.map((it) => ({ ...it, png: b64(path.join(FIX, `${it.name}_128.png`)), exp: b64(path.join(FIX, `${it.name}_256_expected.png`)), expA: it.kind !== 'col' ? b64(path.join(FIX, `${it.name}_256_expected_a.png`)) : null })),
};
const page_ = `<!doctype html><meta charset="utf-8"><body><script>
${wsrc}
const D = ${JSON.stringify(data)};
const bin = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let worker, serial = 0; const pend = new Map();
function start() { worker = new Worker(URL.createObjectURL(new Blob(['(' + aiWorkerMain.toString() + ')();'], { type: 'text/javascript' }))); worker.onmessage = (e) => { if (e.data.type === 'progress') return; const p = pend.get(e.data.id); if (!p) return; pend.delete(e.data.id); e.data.error ? p.f(new Error(e.data.error)) : p.o(e.data.result); }; }
const post = (m, t) => new Promise((o, f) => { const id = ++serial; pend.set(id, { o, f }); worker.postMessage({ ...m, id }, t || []); });
async function pixels(b64) { const bmp = await createImageBitmap(new Blob([bin(b64)]), { colorSpaceConversion: 'none' }); const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'); c.drawImage(bmp, 0, 0); return c.getImageData(0, 0, bmp.width, bmp.height).data; }
function psnr(a, b, ch, stride = 4) { let s = 0, n = 0; for (let i = 0; i < a.length; i += stride) for (const c of ch) { const d = (a[i + c] - b[i + c]) / 255; s += d * d; n++; } return 10 * Math.log10(1 / Math.max(1e-12, s / n)); }
async function toPng(rgba, w, h) { const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0); const b = await c.convertToBlob({ type: 'image/png' }); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
window.runPath = async (p) => {
  if (worker) worker.terminate(); start();
  const init = await post({ type: 'init', weights: bin(D.weights).buffer, basis: { tr: { js: D.trJs, wasm: bin(D.trWasm).buffer }, enc: { js: D.encJs, wasm: bin(D.encWasm).buffer } }, prefer: p === 'basic' ? [] : [p], tileNN: 256, tileGL: 192, margin: 16, duty: 1 });
  const out = { path: p, init, items: [] };
  if (p !== 'basic' && init.engine === 'none') return out;
  for (const it of D.items) {
    const t0 = performance.now();
    const r = await post({ type: 'job', kind: it.kind, src: { bytes: bin(it.png).buffer, fmt: 'image' }, encode: false, method: p === 'basic' ? 'bicubic' : 'net' });
    const ms = performance.now() - t0;
    const exp = await pixels(it.exp), src = await pixels(it.png);
    const o = { name: it.name, kind: it.kind, w: r.w, how: r.how, ms: Math.round(ms), t: r.t };
    o.psnr = +psnr(r.rgba, exp, [0, 1, 2]).toFixed(2);
    if (it.expA) { const ea = await pixels(it.expA); let s = 0, n = 0; for (let i = 0; i < r.rgba.length; i += 4) { const d = (r.rgba[i + 3] - ea[i]) / 255; s += d * d; n++; } o.psnrA = +(10 * Math.log10(1 / Math.max(1e-12, s / n))).toFixed(2); }
    if (it.kind === 'col') {
      // colour shift: the mean of the result against the mean of the source
      let m = [0, 0, 0], ms_ = [0, 0, 0];
      for (let i = 0; i < r.rgba.length; i += 4) for (let c = 0; c < 3; c++) m[c] += r.rgba[i + c] / (r.rgba.length / 4);
      for (let i = 0; i < src.length; i += 4) for (let c = 0; c < 3; c++) ms_[c] += src[i + c] / (src.length / 4);
      o.shift = +Math.max(...m.map((v, c) => Math.abs(v - ms_[c]))).toFixed(3);
      // wrap-around: the source moved by 37 px x 53 px gives the result moved by 74 x 106
      const W = 128, rolled = new Uint8ClampedArray(src.length);
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) rolled[(y * W + x) * 4 + c] = src[(((y + 53) % W) * W + ((x + 37) % W)) * 4 + c];
      const c2 = new OffscreenCanvas(W, W); c2.getContext('2d').putImageData(new ImageData(rolled, W, W), 0, 0);
      const rb = new Uint8Array(await (await c2.convertToBlob({ type: 'image/png' })).arrayBuffer());
      const r2 = await post({ type: 'job', kind: 'col', src: { bytes: rb.buffer, fmt: 'image' }, encode: false, method: p === 'basic' ? 'bicubic' : 'net' });
      const back = new Uint8Array(r2.rgba.length), W2 = 256;
      for (let y = 0; y < W2; y++) for (let x = 0; x < W2; x++) for (let c = 0; c < 4; c++) back[(((y + 106) % W2) * W2 + ((x + 74) % W2)) * 4 + c] = r2.rgba[(y * W2 + x) * 4 + c];
      o.wrapPsnr = +psnr(back, r.rgba, [0, 1, 2]).toFixed(2);
      o.png = await toPng(r.rgba, r.w, r.h);
    }
    out.items.push(o);
  }
  // the KTX2 encoding, read back through the transcoder (dimensions and levels)
  const e = await post({ type: 'job', kind: 'col', src: { bytes: bin(D.items[0].png).buffer, fmt: 'image' }, encode: true, method: p === 'basic' ? 'bicubic' : 'net' });
  const head = String.fromCharCode(...new Uint8Array(e.bytes).subarray(1, 7));
  const back = await post({ type: 'job', kind: 'ar', src: { bytes: e.bytes, fmt: 'ktx2', layout: 'rgb' }, encode: false });
  out.ktx2 = { bytes: e.bytes.byteLength, magic: head, encodeMs: Math.round(e.t.encode), readBackW: back.w / 2 };
  if (p !== 'basic') out.bench = await post({ type: 'bench', n: 1 });
  return out;
};
</script></body>`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nh-ai-'));
const html = path.join(tmp, 'ai.html');
fs.writeFileSync(html, page_);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-features=WebMachineLearningNeuralNetwork', '--enable-blink-features=MachineLearningNeuralNetwork'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(html).href);
let code = 0;
const results = [];
const paths = (process.env.NH_AI_PATHS || 'webnn-npu,webnn-gpu,webnn-cpu,webgl2,basic').split(',');
for (const p of paths) {
    const t0 = Date.now();
    let r;
    try { r = await page.evaluate((p) => window.runPath(p), p); } catch (e) { console.log(`[ai] ${p}: ${e.message.split('\n')[0]}`); code = 1; continue; }
    const tried = r.init.tried.map((t) => `${t.path} ${t.ok ? 'ok' : 'no'}${t.err !== undefined ? ` (self-test error ${t.err})` : ''}${t.error ? ` (${t.error})` : ''}${t.dataType ? ` ${t.dataType}` : ''}${t.layout ? ` ${t.layout}` : ''}${t.renderer ? ` [${t.renderer}]` : ''}`).join('; ');
    console.log(`[ai] path ${p}: engine ${r.init.engine}/${r.init.device}, init ${r.init.ms} ms; ${tried || 'no network'}`);
    if (!r.items.length) { results.push({ path: p, started: false, init: r.init }); continue; }
    for (const it of r.items) {
        const okPsnr = p === 'basic' ? (it.kind === 'col' ? it.psnr > 25 : it.psnr > 45) : it.psnr > (it.kind === 'col' ? 38 : 45);
        const okShift = it.kind !== 'col' || it.shift < 1.0;
        const okWrap = it.kind !== 'col' || it.wrapPsnr > 40;
        const okA = it.psnrA === undefined || it.psnrA > 45;
        const ok = okPsnr && okShift && okWrap && okA && it.w === 256;
        if (!ok) code = 1;
        console.log(`[ai]   ${it.name.padEnd(26)} ${it.kind}: ${it.how}, ${it.w} px, PSNR vs reference ${it.psnr} dB${it.psnrA !== undefined ? ` (alpha ${it.psnrA})` : ''}${it.kind === 'col' ? `, colour shift ${it.shift}/255, wrap ${it.wrapPsnr} dB` : ''}, ${it.ms} ms ${ok ? 'OK' : 'FAIL'}`);
        if (it.png) fs.writeFileSync(path.join(SHOTS, `test_${it.name}_${p}.png`), Buffer.from(it.png, 'base64'));
        delete it.png;
    }
    const k = r.ktx2;
    const okK = k.magic === 'KTX 20' && k.readBackW === 256;
    if (!okK) code = 1;
    console.log(`[ai]   KTX2: ${k.bytes} bytes, "${k.magic}", encoded in ${k.encodeMs} ms, read back at ${k.readBackW} px ${okK ? 'OK' : 'FAIL'}`);
    if (r.bench) console.log(`[ai]   speed: ${r.bench.msPerTile} ms per ${r.bench.tin} px tile (${r.bench.tile} px useful): ${r.bench.msPerMP} ms per megapixel of input (this container: software, no NPU or graphics chip)`);
    results.push({ path: p, started: true, ...r, secs: (Date.now() - t0) / 1000 });
}
if (errors.length) { console.log(`[ai] page errors: ${errors.join(' | ')}`); code = 1; }
fs.writeFileSync(path.join(SHOTS, 'engines.json'), JSON.stringify(results, null, 1));
await browser.close();
console.log(`[ai] ${code ? 'FAILED' : 'passed'}`);
process.exit(code);
