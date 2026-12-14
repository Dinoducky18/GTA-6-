// Round 30 (multiplayer, owner's decision): room codes with no server of ours and no account. Two games in two
// headless browsers: the host presses Host and gets a room code; the joiner types it; the two games find each other on
// a WebTorrent tracker and connect straight to each other. Checks: connected; the connection type shown; the tracker
// only ever carried sealed notes (no invite code, no SDP, no room code in clear); nothing on the network before Host/Join.
//
//   NH_HTML=<file> timeout 1200 node web/test/r30tracker.mjs          a fake tracker in this process (web/test/lib/faketracker.mjs)
//   NH_LIVE=1 NH_HTML=<file> timeout 1200 node web/test/r30tracker.mjs   the real public trackers (DEFAULT_TRACKERS) and STUN
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { fakeTracker } from './lib/faketracker.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const htmlA = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const htmlB = path.resolve(process.env.NH_HTML_B || htmlA);
const LIVE = process.env.NH_LIVE === '1';
const TAG = LIVE ? 'r30live' : 'r30tracker';
let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[${TAG}] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const fake = LIVE ? null : await fakeTracker();
const more = LIVE ? {} : { mpTrackers: [fake.url], mpStun: false };
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browsers = [];
const WATCH = () => { window.__ws = []; const S = window.WebSocket; window.WebSocket = new Proxy(S, { construct(t, a) { window.__ws.push(String(a[0])); return Reflect.construct(t, a); } }); };
async function open(html, name) {
    const b = await playwright.chromium.launch({ args: ARGS }); browsers.push(b);
    const page = await b.newPage({ viewport: { width: 960, height: 540 } });
    const P = { page, name, errors: [], requests: [] };
    page.on('pageerror', (e) => P.errors.push(e.message));
    page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob|about):/.test(u)) P.requests.push(u); });
    await page.addInitScript(SEED, seedFor('low', { resScale: 0.5, traffic: 0.3, people: 0.3, ...more }));
    await page.addInitScript(WATCH);
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate(() => { window.__NH.pause(); document.querySelector('#pausemenu [data-act="mp"]').click(); });
    return P;
}
try {
    const [A, B] = await Promise.all([open(htmlA, 'host'), open(htmlB, 'joiner')]);
    for (const P of [A, B]) check((await P.page.evaluate(() => window.__ws.length)) === 0 && P.requests.length === 0, `${P.name}: nothing on the network before Host or Join`);
    await A.page.fill('#mpnick', 'Sky');
    await A.page.click('#mp button:has-text("Host a session")');
    const room = await A.page.evaluate(() => window.__NH.mp.roomCode);
    check(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(room || ''), 'host: a room code at once', room);
    await A.page.waitForTimeout(2500);
    await A.page.screenshot({ path: path.join(here, 'shots', 'r30multiplayer', LIVE ? '16-room-code-live.png' : '15-room-code.png') });
    await B.page.fill('#mpnick', 'Comet');
    await B.page.click('#mp button:has-text("Join a session")');
    await B.page.fill('#mproom', room.toLowerCase());
    const t0 = Date.now();
    await B.page.click('#mp button:has-text("Join room")');
    const ok = await B.page.waitForFunction(() => window.__NH.mp.session && window.__NH.mp.session.me > 0, null, { timeout: 90000 }).then(() => true, () => false);
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    if (!ok) console.log(`[${TAG}] joiner status: ${await B.page.evaluate(() => window.__NH.mp.statusText)}`);
    check(ok, 'joiner: in the host\'s session by the room code alone', `${secs} s`);
    if (ok) {
        await B.page.waitForFunction(() => !!window.__NH.mp.connKind, null, { timeout: 10000 }).catch(() => {});
        const info = await B.page.evaluate(() => ({ kind: window.__NH.mp.connKind, via: window.__NH.mp.via, status: window.__NH.mp.statusText }));
        check(!!info.kind, 'the connection type is shown', info.status);
        const hs = await A.page.evaluate(() => { const r = window.__NH.mp.room && window.__NH.mp.room.swarm; return r ? { ok: [...r.ok], failed: [...r.failed] } : null; });
        if (hs) console.log(`[${TAG}] trackers reached by the host: ${hs.ok.join(', ') || 'none'}; not reached: ${hs.failed.join(', ') || 'none'}; the answer came through ${info.via}`);
        await B.page.waitForTimeout(800);
        await B.page.screenshot({ path: path.join(here, 'shots', 'r30multiplayer', LIVE ? '17-joined-live.png' : '16-joined-by-room-code.png') });
    }
    if (fake) {
        const leaked = fake.log.filter((e) => typeof e.sdp !== 'string' || /SBS\d|v=0|candidate|ice-ufrag/.test(e.sdp) || e.sdp.includes(room) || e.sdp.includes(room.replace('-', '')));
        check(fake.log.length >= 2 && leaked.length === 0, 'the tracker carried only sealed notes', `${fake.log.length} notes, ${leaked.length} readable`);
    }
    for (const P of [A, B]) {
        const ws = await P.page.evaluate(() => window.__ws);
        const allowed = LIVE ? (u) => u.startsWith('wss://tracker.') : (u) => u === fake.url;
        check(ws.every(allowed) && P.requests.length === 0, `${P.name}: only the meeting services were contacted`, [...new Set(ws)].join(' '));
        if (P.errors.length) { console.log(`[${TAG}] ${P.name} page errors: ${P.errors.slice(0, 2).join(' | ')}`); fails++; }
    }
} catch (e) { console.log(`[${TAG}] FAIL ${String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')}`); fails++; }
for (const b of browsers) await b.close();
if (fake) fake.close();
console.log(fails ? `[${TAG}] FAILED (${fails})` : `[${TAG}] passed`);
process.exit(fails ? 1 : 0);
