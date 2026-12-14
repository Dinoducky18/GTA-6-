// Round 30 (multiplayer, Phase 2/3): room codes through a signalling server. Starts server/signal.mjs on this machine
// (the same messages as the Cloudflare Worker, server/cloudflare/), gives two games its address as a build with
// --signal-url would, and checks: the host gets a room code, the joiner types it and is connected (WebRTC), a wrong
// room code is refused with a clear message, and the only web requests are to that server.
//
//   NH_HTML=<file> timeout 1200 node web/test/r30room.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const PORT = 18000 + Math.floor(Math.random() * 2000);
let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[r30room] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const server = spawn(process.execPath, [path.join(here, '..', '..', 'server', 'signal.mjs'), '--port', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));
const BASE = `http://127.0.0.1:${PORT}`;
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browsers = [];
async function open(name) {
    const b = await playwright.chromium.launch({ args: ARGS }); browsers.push(b);
    const page = await b.newPage({ viewport: { width: 960, height: 540 } });
    const P = { page, name, errors: [], requests: [] };
    page.on('pageerror', (e) => P.errors.push(e.message));
    page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob|about):/.test(u)) P.requests.push(u); });
    await page.addInitScript(SEED, seedFor('low', { resScale: 0.5, traffic: 0.3, people: 0.3 }));
    await page.addInitScript((u) => { window.__NH_SIGNAL = u; }, BASE);
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate(() => { window.__NH.pause(); document.querySelector('#pausemenu [data-act="mp"]').click(); });
    return P;
}
try {
    const [A, B] = await Promise.all([open('host'), open('joiner')]);
    check(A.requests.length === 0 && B.requests.length === 0, 'no request before Host or Join, even with a server configured');
    await A.page.click('#mp button:has-text("Host a session")');
    await A.page.waitForFunction(() => !!window.__NH.mp.roomCode, null, { timeout: 20000 });
    const room = await A.page.evaluate(() => window.__NH.mp.roomCode);
    check(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(room), 'host: a room code', room);
    await B.page.click('#mp button:has-text("Join a session")');
    await B.page.fill('#mproom', 'ZZZ-ZZZ');
    await B.page.click('#mp button:has-text("Join room")');
    await B.page.waitForFunction(() => /no session/.test(window.__NH.mp.statusText || ''), null, { timeout: 20000 }).catch(() => {});
    check(/no session/.test(await B.page.evaluate(() => window.__NH.mp.statusText)), 'a wrong room code is refused', await B.page.evaluate(() => window.__NH.mp.statusText));
    await B.page.click('#mp button:has-text("Join a session")');
    await B.page.fill('#mproom', room.toLowerCase().replace('-', ''));
    await B.page.click('#mp button:has-text("Join room")');
    const ok = await B.page.waitForFunction(() => window.__NH.mp.session && window.__NH.mp.session.me > 0, null, { timeout: 60000 }).then(() => true, () => false);
    check(ok, 'joiner: in the host\'s session by the room code alone');
    await B.page.waitForTimeout(800);
    await B.page.screenshot({ path: path.join(here, 'shots', 'r30multiplayer', '14-joined-by-room-code.png') });
    check(ok && await A.page.evaluate(() => window.__NH.mp.session.count === 2), 'host: two players');
    for (const P of [A, B]) check(P.requests.every((u) => u.startsWith(BASE)), `${P.name}: web requests only to the room server`, `${P.requests.length}: ${[...new Set(P.requests.map((u) => new URL(u).pathname))].join(' ')}`);
    for (const P of [A, B]) if (P.errors.length) { console.log(`[r30room] ${P.name} page errors: ${P.errors.slice(0, 2).join(' | ')}`); fails++; }
} catch (e) { console.log(`[r30room] FAIL ${String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')}`); fails++; }
for (const b of browsers) await b.close();
server.kill();
console.log(fails ? `[r30room] FAILED (${fails})` : '[r30room] passed');
process.exit(fails ? 1 : 0);
