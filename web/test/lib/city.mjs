// Shared by the city tests (round 21): open the game in a given city and get to the title screen or into play.
//   NH_HTML=<built file>  NH_CITY=<id> (default newyork)
// The city is asked for in the address (?city=<id>), as the game's own reload after a flight does.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
export const CITY = process.env.NH_CITY || 'newyork';
export const HTML = path.resolve(process.env.NH_HTML || path.join(here, '..', '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
export const shotDir = (city = CITY) => { const d = path.join(here, '..', 'shots', 'r21', city); fs.mkdirSync(d, { recursive: true }); return d; };
export const urlOf = (city) => pathToFileURL(HTML).href + (city && city !== 'miami' ? `?city=${city}` : '');

export async function openCity(city = CITY, opts = {}) {
    if (!fs.existsSync(HTML)) { console.error(`${HTML} is missing: node web/build.mjs --lite`); process.exit(2); }
    const playwright = require('playwright');
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(opts.launchArgs || [])] });
    const ctx = await browser.newContext({ viewport: { width: opts.width || 1280, height: opts.height || 720 } });
    const page = await ctx.newPage();
    page.setDefaultNavigationTimeout(600000);      // (round 23: the Full edition's 126 MB page can take longer than 30 s to load on a busy machine)
    const errors = [], warnings = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
    // (what a system said it could not do: not a failure, but a list for whoever polishes the city)
    page.on('console', (m) => { if (m.type() === 'warning' && warnings.length < 200) warnings.push(m.text().slice(0, 240)); });
    const t0 = Date.now();
    await page.goto(urlOf(city));
    await waitTitle(page, opts.timeout || 600000);
    return { browser, ctx, page, errors, warnings, bootMs: Date.now() - t0 };
}
export async function waitTitle(page, timeout = 600000) {
    await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText.slice(0, 600)));
    if (fatal) throw new Error('start-up error screen: ' + fatal);
}
// start a new game (or continue) and wait until the player can move
export async function play(page, cont = false) {
    await page.evaluate((c) => window.__NH.startGame(c), cont);
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(1500);
}
export const info = (page) => page.evaluate(() => {
    const g = window.__NH, P = g.playerPos(), w = g.world;
    return { city: (g.cities && g.cities.here && g.cities.here.id) || 'miami', state: g.state, x: Math.round(P.x), z: Math.round(P.z), y: +P.y.toFixed(1), ground: +w.groundAt(P.x, P.z).toFixed(1),
        district: w.districtName(P.x, P.z), cars: g.traffic && g.traffic.agents ? g.traffic.agents.length : -1, peds: g.peds && g.peds.list ? g.peds.list.length : -1, vehicles: g.vehicles.length };
});
