// The economy's balance check (round 31), in node.js: no browser.
//   node --import ./web/test/lib/three-node.mjs web/test/economy.test.mjs
// Walks the price table (game/prices.js) and the catalogues that read it, and fails on nonsense:
// a negative, free or missing price where one is due, a figure wildly off its real range, starting
// cash outside $20,000-$100,000, or an economy where the first car cannot be bought from the
// starting cash, or the cheapest car can be bought on day one with the cheapest honest income.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
const P = await import(src('game/prices.js'));
const { PROFILES } = await import(src('vehicles/carprofiles.js'));
const { GUNS, CALIBRES } = await import(src('data/guns.js'));
const { PARTS } = await import(src('game/weapondata.js'));
const { BIZ } = await import(src('game/propsites.js'));
const { MISSIONS } = await import(src('game/missions/data.js'));
const { COUNTER_LISTS } = await import(src('game/shop/goods.js'));
const { CHAINS } = await import(src('data/chains.js'));
const { CAST } = await import(src('game/roster.js'));

let fails = 0, checks = 0;
const ok = (cond, what) => { checks++; if (!cond) { fails++; console.log(`  FAIL ${what}`); } };
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const range = (v, lo, hi, what) => ok(num(v) && v >= lo && v <= hi, `${what}: ${v} not in ${lo}..${hi}`);
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
const $ = P.money;

// ---------------------------------------------------------------- 1. the CPI and the factors
console.log('1. CPI and factors');
range(P.CPI_GAME, 1.2, 1.4, 'CPI 2020 -> 2026');
range(P.inflate(100, 2024), 105, 110, '$100 of 2024 in 2026');
for (const [k, f] of Object.entries(P.F)) range(f, 1, 20, `factor ${k}`);
ok(P.usd('retail', 0) === 0 && P.tidy(-5) === 0, 'zero and negative stay zero');
let threw = false; try { P.usd('nonsense', 1); } catch (e) { threw = true; }
ok(threw, 'an unknown kind of money is an error, not a silent 1:1');

// ---------------------------------------------------------------- 2. starting cash
console.log('2. Starting cash');
for (const c of CAST) range(c.money, P.START_MIN, P.START_MAX, `${c.name} (Miami roster) starting cash`);
const cityFiles = fs.readdirSync(path.join(here, '..', 'src', 'data', 'cities')).filter((f) => f.endsWith('.js') && f !== 'index.js');
let people = CAST.length;
for (const f of cityFiles) {
    const def = (await import(src(`data/cities/${f}`))).default;
    if (!def || !Array.isArray(def.cast)) continue;
    for (const c of def.cast) {
        people++;
        ok(P.START_CASH[c.id] !== undefined, `${c.name} (${f}) has a starting cash of their own (prices.js START_CASH.${c.id})`);
        range(P.startCash('mara', c.id), P.START_MIN, P.START_MAX, `${c.name} starting cash`);
        ok(c.money === undefined, `${c.name}: no second starting cash in ${f} (prices.js is the one place)`);
    }
}
range(P.START_CASH.mp, P.START_MIN, P.START_MAX, 'multiplayer default');
range(P.START_CASH.ai, P.START_MIN, P.START_MAX, 'computer player default');
console.log(`   ${people} characters, ${$(Math.min(...Object.values(P.START_CASH)))} to ${$(Math.max(...Object.values(P.START_CASH)))}`);
// an older save: kept if above, raised if below, untouched once at 2026 prices
ok(P.migrateMoney(800, 24000, undefined) === 24000, 'an old save below the start is raised to it');
ok(P.migrateMoney(90000, 24000, undefined) === 90000, 'an old save above the start keeps its money');
ok(P.migrateMoney(800, 24000, P.ECON_YEAR) === 800, 'a 2026 save is never touched');

// ---------------------------------------------------------------- 3. cars
console.log('3. Cars');
const cars = Object.entries(PROFILES).filter(([, p]) => p.price > 0).map(([id, p]) => [id, p.usd, p]);
for (const [id, usd, p] of cars) {
    ok(P.CAR_USD[id] !== undefined, `${id} (${p.make} ${p.model}) has a 2026 price in CAR_USD`);
    range(usd, 2500, 25000000, `${id} price`);
}
for (const [id, p] of Object.entries(PROFILES)) if (!(p.price > 0)) ok(!(p.usd > 0), `${id}: not for sale stays not for sale`);
const carUsd = cars.map((c) => c[1]), cheapest = Math.min(...carUsd), med = median(carUsd);
range(med, 15000, 80000, 'median car price');
console.log(`   ${cars.length} models, cheapest ${$(cheapest)}, median ${$(med)}, dearest ${$(Math.max(...carUsd))}`);
// the starting cash buys a used car: every character can afford the cheapest, most a median one
for (const c of CAST) ok(c.money >= cheapest, `${c.name} can buy the cheapest car`);
const startMed = median(Object.values(P.START_CASH));
ok(startMed >= cheapest * 2, `the median starting cash ${$(startMed)} buys a used car with money over`);

// ---------------------------------------------------------------- 4. guns and ammunition
console.log('4. Guns and ammunition');
for (const g of GUNS) {
    if (g.id === 'minigun') { ok(g.$ === 0, 'the minigun is not for sale'); continue; }
    const lo = g.cls === 'tool' || g.cls === 'melee' || g.cls === 'explosive' ? 1 : 250;
    range(g.$, lo, 25000, `${g.id} price`);
}
const glock = GUNS.find((g) => g.id === 'glock17');
range(glock.$, 450, 800, 'Glock 17 (2026 US retail $500-$650)');
for (const [cal, c] of Object.entries(CALIBRES)) {
    if (!c.pack || c.pack > 1000) continue;
    if (P.AMMO_PER_ROUND[cal] !== undefined) range(c.price / c.pack, 0.15, 12, `${cal} per round`);
    ok(c.price > 0, `${cal} box has a price`);
}
range(CALIBRES['9mm'].price, 10, 30, '50 rounds of 9 mm');
for (const [slot, parts] of Object.entries(PARTS)) for (const [id, p] of Object.entries(parts)) ok(num(p.price) && p.price >= 0 && p.price < 10000, `${slot}.${id} part price ${p.price}`);

// ---------------------------------------------------------------- 5. food and drink
console.log('5. Food and drink');
for (const [kind, list] of Object.entries(COUNTER_LISTS)) for (const [name, price] of list) range(price, 1, 120, `${kind}: ${name}`);
let items = 0;
for (const C of Object.values(CHAINS)) for (const it of C.items || []) { items++; ok(num(it.price) && it.price >= 0 && it.price < 5000, `${C.name || '?'}: ${it.name} ${it.price}`); }
console.log(`   ${items} chain items`);
range(P.PRICE.fuel.regular, 2, 6, 'a gallon of regular');

// ---------------------------------------------------------------- 6. homes and businesses
console.log('6. Homes and businesses');
for (const [k, v] of Object.entries(P.HOME_USD)) range(v, 60000, 10000000, `home ${k}`);
for (const [k, b] of Object.entries(BIZ)) {
    range(b.price, 50000, 20000000, `business ${k} price`);
    range(b.income, 100, b.price, `business ${k} takings a day`);
    range(b.price / b.income, 5, 400, `business ${k} days to pay back`);
}
ok(P.HOME_USD['Room'] < P.HOME_USD['Penthouse'], 'a room costs less than a penthouse');
range(P.PRICE.rent.national, 1000, 4000, 'national median rent');

// ---------------------------------------------------------------- 7. income per hour of play
console.log('7. Income');
const rewards = MISSIONS.map((m) => m.reward && m.reward.money).filter((v) => v > 0);
for (const r of rewards) range(r, 1000, 250000, 'a story mission reward');
const mMed = median(rewards);
console.log(`   ${rewards.length} story missions, median ${$(mMed)}`);
// a cheap car after a few jobs: the cheapest car takes 1-6 median missions
range(cheapest / mMed, 0.2, 6, 'missions to buy the cheapest car');
// the cheapest honest income: a legal job, one call about every 4 minutes of play (tow / taxi / paramedic),
// a typical call paid the old game's ~$150-$300 x F.job. Not enough on day one for the median car;
// enough for the cheapest car within a few hours of play.
const call = P.usd('job', 220), perHour = call * 15;
console.log(`   a legal job: about ${$(call)} a call, ${$(perHour)} an hour of play`);
range(perHour, 500, 20000, 'legal job pay per hour of play');
ok(perHour * 0.5 < med, 'half an hour of the cheapest income does not buy the median car');
range(cheapest / perHour, 0.2, 10, 'hours of legal work for the cheapest car');
// nothing anywhere in the table is negative or not a number
const walk = (o, at) => { for (const [k, v] of Object.entries(o)) { if (typeof v === 'number') ok(Number.isFinite(v) && v >= 0, `${at}.${k} = ${v}`); else if (v && typeof v === 'object') walk(v, `${at}.${k}`); } };
walk(P.PRICE, 'PRICE'); walk(P.CAR_USD, 'CAR_USD'); walk(P.START_CASH, 'START_CASH'); walk(P.WAGE, 'WAGE');

console.log(`economy: ${checks - fails} of ${checks} checks passed`);
process.exit(fails ? 1 : 0);
