// Makes the app icon from launcher/logo.svg: assets/icon.ico (16 to 256 px, PNG inside) and
// launcher/icon.png (256 px). Needs Playwright with Chromium (only to draw the SVG); the
// results are committed, so building the app does not need this.
//   node desktop/tools/make-icon.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const svg = fs.readFileSync(path.join(DIR, 'launcher', 'logo.svg'), 'utf8');
const SIZES = [16, 24, 32, 48, 64, 128, 256];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
const pngs = [];
for (const s of SIZES) {
    await page.setViewportSize({ width: s, height: s });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('width="256" height="256"', `width="${s}" height="${s}"`)}</body></html>`);
    pngs.push(await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } }));
}
await browser.close();

// ICO: a 6-byte header, a 16-byte entry per image, then the PNG files themselves.
const head = Buffer.alloc(6 + 16 * SIZES.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(SIZES.length, 4);
let off = head.length;
SIZES.forEach((s, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(s >= 256 ? 0 : s, e); head.writeUInt8(s >= 256 ? 0 : s, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(pngs[i].length, e + 8); head.writeUInt32LE(off, e + 12);
    off += pngs[i].length;
});
fs.writeFileSync(path.join(DIR, 'assets', 'icon.ico'), Buffer.concat([head, ...pngs]));
fs.writeFileSync(path.join(DIR, 'launcher', 'icon.png'), pngs[pngs.length - 1]);
fs.writeFileSync(path.join(DIR, 'assets', 'icon.png'), pngs[pngs.length - 1]);
console.log('wrote assets/icon.ico, assets/icon.png and launcher/icon.png');
