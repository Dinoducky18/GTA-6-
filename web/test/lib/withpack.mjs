// Runs any of the browser tests with a Look pack installed (round 24), without changing the test:
//
//   NH_LOOKPACK=web/dist/SBS-Look-Pack.sbslook NH_HTML=web/dist/SBS-SandboxSimulator-Mini.html \
//       node --import ./web/test/lib/withpack.mjs web/test/boot.mjs
//
// Every browser context the test opens gets the pack in its IndexedDB first: a small page from disk (the same file://
// origin as the game) takes the pack through a file input and stores it as the game's Settings row does. The game then
// checks every file again at its start, as always. At the end it prints how many game starts had the pack in use.
// Without NH_LOOKPACK it does nothing.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const pack = process.env.NH_LOOKPACK ? path.resolve(process.env.NH_LOOKPACK) : null;
if (pack) {
    if (!fs.existsSync(pack)) { console.error(`[withpack] ${pack} is missing`); process.exit(2); }
    const require = createRequire(import.meta.url);
    const pw = require('playwright');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'withpack-'));
    const seed = path.join(dir, 'seed.html');
    fs.writeFileSync(seed, `<!doctype html><meta charset="utf-8"><input type="file" id="f"><script>
document.getElementById('f').addEventListener('change', async (e) => {
  const file = e.target.files[0], buf = new Uint8Array(await file.arrayBuffer());
  const n = buf[8] | (buf[9] << 8) | (buf[10] << 16) | (buf[11] << 24);
  const h = JSON.parse(new TextDecoder().decode(buf.subarray(12, 12 + n)));
  const rec = { id: h.id, size: buf.length, sets: h.index.sets.length, files: h.index.files.length, bytes: h.index.bytes, added: Date.now(), blob: new Blob([buf]) };
  const req = indexedDB.open('sbs-look-pack', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('pack');
  req.onsuccess = () => { const t = req.result.transaction('pack', 'readwrite'); t.objectStore('pack').put(rec, 'current'); t.oncomplete = () => { document.title = 'stored'; }; };
});
</script>`);
    const stats = { starts: 0, withPack: 0, problems: [] };
    // (the page says it itself, once it has started: a test may close the browser the moment the title screen is up)
    const MARK = () => { const t = setInterval(() => { const L = window.__NH_LOOKPACK; if (window.__NH_started && L) { clearInterval(t); console.log(`[withpack-mark] ${L.on ? 'on' : 'off'} ${L.problem || ''}`); } }, 100); };
    const watch = (page) => {
        page.on('console', (m) => {
            const t = m.text();
            if (!t.startsWith('[withpack-mark]')) return;
            stats.starts++;
            if (t.startsWith('[withpack-mark] on')) stats.withPack++; else stats.problems.push(t.slice(20) || 'not in use');
        });
    };
    const orig = pw.chromium.launch.bind(pw.chromium);
    pw.chromium.launch = async (opts) => {
        const browser = await orig(opts);
        const newContext = browser.newContext.bind(browser);
        browser.newContext = async (o) => {
            const ctx = await newContext(o);
            const p = await ctx.newPage();
            await p.goto(pathToFileURL(seed).href);
            await p.setInputFiles('#f', pack);
            await p.waitForFunction(() => document.title === 'stored', null, { timeout: 120000 });
            await p.close();
            await ctx.addInitScript(MARK);
            const np = ctx.newPage.bind(ctx);
            ctx.newPage = async () => { const page = await np(); watch(page); return page; };
            return ctx;
        };
        browser.newPage = async (o) => { const ctx = await browser.newContext(o); return ctx.newPage(); };
        return browser;
    };
    process.on('exit', () => {
        console.log(`[withpack] ${stats.withPack} of ${stats.starts} game start(s) had the Look pack in use${stats.problems.length ? ` (others: ${[...new Set(stats.problems)].join('; ')})` : ''}`);
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* left in the temporary folder */ }
    });
}
