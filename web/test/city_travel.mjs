// Flying between cities (round 21): Miami to the city and back, each city's saved game intact.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=newyork node web/test/city_travel.mjs
// A game is started in Miami and marked (its money set to a number of its own) and saved; the flight
// (game.cities.fly, what the phone's Flights app and the airports call) saves, reloads the page in the
// city and starts a game there, which is marked too; the flight back must find Miami's game as it was
// left (money, place), and a second flight out the city's. The saved games' keys are listed.
import { CITY, openCity, play, info } from './lib/city.mjs';

let code = 0, o = null;
const fail = (m) => { console.log(`[city_travel] FAIL ${m}`); code = 1; };
const arrive = async (page) => {
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'playing', null, { timeout: 600000 });
    await page.waitForTimeout(1500);
};
const fly = async (page, id) => {
    const t0 = Date.now();
    await Promise.all([page.waitForNavigation({ timeout: 600000 }), page.evaluate((c) => window.__NH.cities.fly(c, { quiet: true }), id)]);
    await arrive(page);
    return Date.now() - t0;
};
const mark = (page, money) => page.evaluate((m) => { const g = window.__NH; g.money = m; g.save('auto', true); return g.saveOk; }, money);
const keys = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /^sbs\.(save|city)/.test(k)).sort());
try {
    o = await openCity('miami');
    const page = o.page;
    await play(page);
    const m0 = await info(page);
    if (m0.city !== 'miami') fail(`the first page is ${m0.city}`);
    if (!(await mark(page, 777))) fail('Miami could not be saved');
    const flights = await page.evaluate(() => ({ on: window.__NH.cities.on, app: !!window.__NH.phone.apps.find((a) => a.id === 'flights'), points: window.__NH.cities.points.length }));
    console.log(`[city_travel] Miami: ${JSON.stringify(m0)}; flights ${JSON.stringify(flights)}`);
    if (!flights.on || !flights.app) fail('no Flights app in Miami');

    let ms = await fly(page, CITY);
    const c0 = await info(page);
    console.log(`[city_travel] flight to ${CITY}: ${(ms / 1000).toFixed(1)} s; ${JSON.stringify(c0)}`);
    if (c0.city !== CITY) fail(`arrived in ${c0.city}`);
    if (Math.abs(c0.y - c0.ground) > 3) fail('not on the ground after the flight');
    await mark(page, 1234);

    ms = await fly(page, 'miami');
    const m1 = await info(page), money1 = await page.evaluate(() => window.__NH.money);
    console.log(`[city_travel] flight back: ${(ms / 1000).toFixed(1)} s; ${JSON.stringify(m1)}, money ${money1}`);
    if (m1.city !== 'miami') fail(`arrived in ${m1.city}`);
    if (money1 !== 777) fail(`Miami's game has $${money1}, not $777`);
    if (Math.hypot(m1.x - m0.x, m1.z - m0.z) > 30) fail(`Miami's game is ${Math.round(Math.hypot(m1.x - m0.x, m1.z - m0.z))} m from where it was left`);

    ms = await fly(page, CITY);
    const c1 = await info(page), money2 = await page.evaluate(() => window.__NH.money);
    console.log(`[city_travel] second flight to ${CITY}: ${(ms / 1000).toFixed(1)} s; ${JSON.stringify(c1)}, money ${money2}`);
    if (money2 !== 1234) fail(`${CITY}'s game has $${money2}, not $1234`);
    if (Math.hypot(c1.x - c0.x, c1.z - c0.z) > 30) fail(`${CITY}'s game is not where it was left`);
    const k = await keys(page);
    console.log(`[city_travel] stored: ${k.join(', ')}`);
    if (!k.includes('sbs.save.v1') || !k.includes(`sbs.save.v1.${CITY}`)) fail('the two saved games are not under their own keys');
} catch (e) { console.log(`[city_travel] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[city_travel] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[city_travel] FAILED' : '[city_travel] passed');
process.exit(code);
