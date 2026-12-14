// Round 30 (garage): the engine designer and the garage build, checked for physical sense.
//
//   node --import ./web/test/lib/three-node.mjs web/test/enginebuilder.test.mjs
//
// 1. prompts: a set of typed requests (the 10-rotor, 2-supercharger, 4-turbo example among them) are read
//    into designs, and each design's numbers must be sane (power, torque, mass, fuel use, reliability within
//    bounds; what was asked is what was built).
// 2. a stock 6.2 litre V8 lands near the real one (a Chevrolet LT2: 495 hp, 637 Nm).
// 3. more power means fewer miles per gallon (the same car, the same engine, more boost).
// 4. top speed follows drag and gearing: the quick performance model (carbuild.js) against the game's own
//    rigid car physics (car.js) driven on a flat road, stock and with designed engines.
// 5. the auto-tuner improves what it was asked for, and a team does at least as well as the tuner alone.
// 6. share codes come back as the same design; bad codes are refused.
// 7. the preloaded requests read messy prompts; the online designer is off unless set up, and falls back quietly.
// Exit code 1 if anything fails. Plain node, no browser.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(path.resolve(here, '..', 'src', f)).href;
{
    const noop = () => undefined;
    const ctx = new Proxy({}, { get: (t, k) => k === 'getImageData' || k === 'createImageData' ? (x, y, w = 64, h = 64) => ({ data: new Uint8ClampedArray(4 * (w || 64) * (h || 64)), width: w, height: h })
        : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : (typeof k === 'string' ? (t[k] ?? noop) : undefined), set: (t, k, v) => { t[k] = v; return true; } });
    globalThis.document = globalThis.document || { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => ctx, toDataURL: () => '' }) };
    globalThis.window = globalThis.window || globalThis;
}
const ED = await import(src('vehicles/enginedesign.js'));
const CB = await import(src('vehicles/carbuild.js'));
const { Car } = await import(src('vehicles/car.js'));
const { SPECS } = await import(src('vehicles/carmodels.js'));

let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) fails++; };

// ------------------------------------------------------------------ 1. prompts
console.log('\n1. Prompts');
const PROMPTS = [
    ['10-rotor engine with 2 superchargers and 4 turbos', (d, r) => d.layout === 'rotary' && d.cyl === 10 && d.blowers === 2 && d.turbos === 4 && r.hp > 900],
    ['twin-turbo 6.2 V8', (d, r) => d.layout === 'V' && d.cyl === 8 && Math.abs(d.disp - 6.2) < 0.01 && d.turbos === 2 && r.hp > 600],
    ['inline-6 diesel 600 hp', (d, r) => d.layout === 'inline' && d.cyl === 6 && d.fuel === 'diesel' && Math.abs(r.hp - 600) < 60],
    ['electric quad motor', (d, r) => d.layout === 'electric' && d.motors === 4 && r.hp > 700],
    ['V16 with nitrous', (d, r) => d.cyl === 16 && d.nitrous > 0 && r.nosHp > r.hp],
    ['6.2 V8', (d) => d.layout === 'V' && d.cyl === 8 && d.turbos === 0 && d.blowers === 0],
    ['flat 6 boxer 3.8 litre twin turbo', (d) => d.layout === 'flat' && d.cyl === 6 && d.turbos === 2 && Math.abs(d.disp - 3.8) < 0.01],
    ['W16 quad turbo 1500 hp', (d, r) => d.layout === 'W' && d.cyl === 16 && d.turbos === 4 && Math.abs(r.hp - 1500) < 150],
    ['2.0 turbo inline 4', (d) => d.cyl === 4 && d.turbos === 1 && Math.abs(d.disp - 2) < 0.01],
    ['3 rotor on methanol', (d) => d.layout === 'rotary' && d.cyl === 3 && d.fuel === 'methanol'],
    ['radial 9 cylinder', (d) => d.layout === 'radial' && d.cyl === 9],
    ['supercharged 5.0 V8 with a twin-screw blower at 0.8 bar', (d) => d.blowers === 1 && d.blowerType === 'screw' && Math.abs(d.boost - 0.8) < 0.01],
    ['V12 E85 redline 9000', (d) => d.cyl === 12 && d.fuel === 'e85' && d.redline === 9000],
    ['hybrid V6 turbo', (d) => d.hybrid && d.cyl === 6 && d.turbos === 1],
    ['economical little engine', (d, r) => r.hp < 200],
    ['make it fast', (d, r) => r.hp > 150],
    ['50 rotor 20 turbos 9 superchargers', (d) => d.cyl === ED.LIMITS.rotors && d.turbos === ED.LIMITS.turbos && d.blowers === ED.LIMITS.blowers],
    ['', (d, r) => r.hp > 50],
];
for (const [p, ok] of PROMPTS) {
    const { design, notes } = ED.parsePrompt(p, { spec: SPECS.muscle });
    const r = ED.computeEngine(design);
    const sane = r.hp > 30 && r.hp < 9000 && r.nm > 40 && r.mass > 40 && r.mass < 2500 && r.reliability >= 5 && r.reliability <= 100 && r.redline > 2000 && r.curve.every((c) => Number.isFinite(c.tq) && c.tq >= 0)
        // (fuel use as energy: a gram of methanol carries less than half the energy of a gram of petrol)
        && (design.layout === 'electric' || (r.bsfcMin * ED.FUELS[design.fuel].lhv / 43.4e6 > 170 && r.bsfcMin * ED.FUELS[design.fuel].lhv / 43.4e6 < 450));
    check(sane && ok(design, r), `"${p}" -> ${r.name}: ${r.hp} hp at ${r.peakPowerRpm} rpm, ${r.nm} Nm, ${r.mass} kg, reliability ${r.reliability}${notes.length ? ` (${notes.length} note${notes.length > 1 ? 's' : ''})` : ''}`);
}

// ------------------------------------------------------------------ 2. a stock 6.2 V8
console.log('\n2. A stock 6.2 litre V8 (real: Chevrolet LT2, 495 hp at 6450 rpm, 637 Nm at 5150 rpm, about 210 kg)');
{
    const r = ED.computeEngine(ED.parsePrompt('6.2 V8').design);
    check(Math.abs(r.hp - 495) / 495 < 0.1, `power ${r.hp} hp (within 10 %)`);
    check(Math.abs(r.nm - 637) / 637 < 0.1, `torque ${r.nm} Nm (within 10 %)`);
    check(Math.abs(r.mass - 210) / 210 < 0.2, `mass ${r.mass} kg (within 20 %)`);
    check(r.bsfcMin > 210 && r.bsfcMin < 280, `best fuel use ${r.bsfcMin} g/kWh (a good petrol engine: 220-260)`);
}

// ------------------------------------------------------------------ 3. mpg falls with power
console.log('\n3. More power, fewer miles per gallon (twin-turbo 6.2 V8 in the Corvette, boost raised)');
{
    const kind = 'corvette', base = SPECS[kind];
    let last = null, okAll = true, first = null;
    for (const boost of [0.3, 0.7, 1.1, 1.5]) {
        const d = ED.parsePrompt('twin-turbo 6.2 V8').design; d.boost = boost;
        // (the same gearing for each, so that only the engine changes)
        const { spec } = CB.buildSpec(kind, base, { ...CB.blankBuild(), engine: d, final: 2.8 });
        const p = CB.performance(spec, { design: d });
        console.log(`      boost ${boost} bar: ${p.hp} hp, ${p.mpgCity} mpg town, ${p.mpgHwy} mpg highway`);
        if (last && !(p.hp > last.hp && p.mpg <= last.mpg)) okAll = false;
        last = p; first = first || p;
    }
    check(okAll && last.mpg < first.mpg, 'each step up in power gives no better mpg, and the most powerful is the thirstiest');
    // and across engines: a small engine is more frugal than a big one in the same car
    const small = CB.performance(CB.buildSpec(kind, base, { ...CB.blankBuild(), engine: ED.parsePrompt('1.6 inline 4').design }).spec, { design: ED.parsePrompt('1.6 inline 4').design });
    const big = CB.performance(CB.buildSpec(kind, base, { ...CB.blankBuild(), engine: ED.parsePrompt('8.0 V16').design }).spec, { design: ED.parsePrompt('8.0 V16').design });
    check(small.mpg > big.mpg, `a 1.6 inline-4 (${small.mpg} mpg) beats an 8.0 V16 (${big.mpg} mpg)`);
    const stock = CB.performance(CB.buildSpec(kind, base, null).spec, {});
    check(stock.mpgCity >= 10 && stock.mpgCity <= 24 && stock.mpgHwy >= 20 && stock.mpgHwy <= 36, `the stock Corvette: ${stock.mpgCity} town / ${stock.mpgHwy} highway (EPA: 15 / 27)`);
    const civ = CB.performance(CB.buildSpec('civic', SPECS.civic, null).spec, {});
    check(civ.mpg > stock.mpg && civ.mpgHwy >= 28, `a stock Civic: ${civ.mpgCity} / ${civ.mpgHwy} (EPA: 31 / 38)`);
}

// ------------------------------------------------------------------ 4. top speed and acceleration against the real physics
console.log('\n4. The quick performance model against the game\'s car physics (flat dry road, full throttle)');
const MPH60 = 26.8224, FT = 0.3048;
const flatWorld = { groundAt: () => 0, normalAt: (x, z, n) => n.set(0, 1, 0), waterLevelAt: () => -100, colliders: { query: () => [] }, plan: { heightAt: () => 10 }, weather: null };
function drive(kind, build) {
    const c = new Car(flatWorld, kind, { plain: true, wear: false, build });
    c.place(0, 0, 0, 0);
    const dt = 1 / 120;
    for (let i = 0; i < 240; i++) c.step(dt);
    c.controls.throttle = 1;
    let t = 0, d = 0, best = 0, flat = 0, t0 = 0, z60 = 0, z100 = 0;
    while (t < 150) {
        c.step(dt); t += dt;
        const v = c.forwardSpeed(); d += v * dt;
        if (!t0 && d >= FT) t0 = t;
        if (!z60 && v >= MPH60) z60 = t - t0;
        if (!z100 && v >= 100 / 3.6) z100 = t - t0;
        if (v > best + 0.01) { best = v; flat = 0; } else if ((flat += dt) > 6) break;
    }
    return { top: best * 3.6, z60, z100, spec: c.spec };
}
const CASES = [
    ['corvette', null, 'stock'], ['civic', null, 'stock'], ['m3', null, 'stock'], ['muscle', null, 'stock'],
    ['corvette', { engine: ED.parsePrompt('twin-turbo 6.2 V8').design, limiter: false }, 'twin-turbo 6.2 V8'],
    ['civic', { engine: ED.parsePrompt('3 rotor turbo').design }, '3-rotor turbo'],
    ['muscle', { engine: ED.parsePrompt('10-rotor engine with 2 superchargers and 4 turbos').design, trans: 'dct7' }, '10-rotor 2-SC 4-turbo, 7-speed DCT'],
    ['muscle', { engine: ED.parsePrompt('inline-6 diesel 600 hp').design }, 'inline-6 diesel 600 hp'],
    ['m3', { compound: 'slick', wing: 'gt', splitter: true, weight: ['spare', 'carpet', 'seats'] }, 'slicks, GT wing, lighter'],
];
for (const [kind, extra, label] of CASES) {
    const build = extra ? { ...CB.blankBuild(), ...extra } : null;
    const real = drive(kind, build);
    const quick = CB.performance(real.spec, { design: build && build.engine });
    const dTop = (quick.top - real.top) / real.top, d100 = (quick.z100 - real.z100) / real.z100;
    check(Math.abs(dTop) < 0.06 && Math.abs(d100) < 0.25, `${kind.padEnd(9)} ${label.padEnd(36)} top ${quick.top} / physics ${Math.round(real.top)} km/h; 0-100 ${quick.z100} / physics ${real.z100.toFixed(2)} s`);
}
{
    // gearing: a taller final drive on a drag-limited car moves top speed the way the sums say
    const base = SPECS.corvette, d = ED.parsePrompt('twin-turbo 6.2 V8').design;
    const s1 = CB.buildSpec('corvette', base, { ...CB.blankBuild(), engine: d }).spec;
    const p1 = CB.performance(s1, { design: d });
    const s2 = CB.buildSpec('corvette', base, { ...CB.blankBuild(), engine: d, final: s1.final * 1.6 }).spec;
    const p2 = CB.performance(s2, { design: d });
    check(p2.top < p1.top && p2.z100 <= p1.z100 + 0.3, `a 60 % shorter final drive: top ${p1.top} -> ${p2.top} km/h (rev-limited), 0-100 ${p1.z100} -> ${p2.z100} s`);
    // drag: a GT wing costs top speed
    const s3 = CB.buildSpec('corvette', base, { ...CB.blankBuild(), engine: d, wing: 'gt' }).spec;
    const p3 = CB.performance(s3, { design: d });
    check(p3.top < p1.top && p3.latG > p1.latG, `a GT wing: top ${p1.top} -> ${p3.top} km/h, cornering ${p1.latG} -> ${p3.latG} g`);
}

// ------------------------------------------------------------------ 5. the tuner
console.log('\n5. The auto-tuner');
{
    const kind = 'muscle', base = SPECS[kind];
    const d = ED.parsePrompt('10-rotor engine with 2 superchargers and 4 turbos').design;
    const ctx = { kind, base, build: { ...CB.blankBuild(), engine: d } };
    for (const goal of ['accel', 'top', 'economy']) {
        const alone = CB.makeTuner(ctx, goal, { team: 0 }).run();
        const team = CB.makeTuner(ctx, goal, { team: 3 }).run();
        const b = alone.before, a = alone.after, t = team.after;
        // (the score is what the tuner works to: the goal, with a penalty for an engine that would break)
        const sb = CB.tuneScore(goal, b, b), sa = CB.tuneScore(goal, a, b), st = CB.tuneScore(goal, t, b);
        check(sa >= sb && st >= sa - Math.abs(sa) * 0.02 && a.reliability >= Math.min(40, b.reliability), `${goal.padEnd(8)} before 0-100 ${b.z100} s, top ${b.top} km/h, ${b.mpg} mpg, reliability ${b.reliability} | alone (${alone.i} tries) ${a.z100} s, ${a.top} km/h, ${a.mpg} mpg, rel ${a.reliability} | team of 3 (${team.i} tries) ${t.z100} s, ${t.top} km/h, ${t.mpg} mpg, rel ${t.reliability}`);
    }
}

// ------------------------------------------------------------------ 6. share codes
console.log('\n6. Share codes');
{
    const d = ED.parsePrompt('10-rotor engine with 2 superchargers and 4 turbos').design;
    const code = ED.encodeDesign(d), back = ED.decodeDesign(code);
    const r0 = ED.computeEngine(d), r1 = ED.computeEngine(back);
    check(code.length < 80 && back && r0.hp === r1.hp && r0.nm === r1.nm, `${code} (${code.length} characters) comes back as the same engine (${r1.hp} hp)`);
    check(ED.decodeDesign(code.slice(0, -1) + (code.endsWith('a') ? 'b' : 'a')) === null && ED.decodeDesign('hello') === null, 'a mistyped code is refused');
    const b = CB.cleanBuild({ engine: d, trans: 'dct7', weight: ['spare', 'nonsense'], ride: 99, compound: '<script>' });
    check(b && b.ride === 15 && b.weight.length === 1 && b.compound === 'stock' && b.trans === 'dct7', 'a build from a save is cleaned (out-of-range numbers clamped, unknown parts dropped)');
}

// ------------------------------------------------------------------ 7. the preloaded requests and the online designer
console.log('\n7. Preloaded requests (the core library every edition carries) and the online designer');
{
    const LIB = await import(src('vehicles/enginelib.js'));
    const { ENGINE_LIBRARY_CORE } = await import(src('data/enginelib_core.js'));
    const L = LIB.makeLibrary(ENGINE_LIBRARY_CORE);
    const cases = [
        ['10 roter engin with 2 superchargrs and 4 turbs', (d) => d.layout === 'rotary' && d.cyl === 10 && d.turbos === 4 && d.blowers === 2],
        ['TWIN TURBO 6.2 V8 PLS', (d) => d.cyl === 8 && d.turbos === 2 && Math.abs(d.disp - 6.2) < 0.01],
        ['make it go brrr', (d) => ED.computeEngine(d).hp > 300],
        ['something cheap to run', (d) => ED.computeEngine(d).hp < 250],
        ['gimme a straight 6 oil burner with snails 600 ponies', (d) => d.layout === 'inline' && d.cyl === 6 && d.fuel === 'diesel' && d.turbos >= 1],
    ];
    for (const [p, ok] of cases) { const t = performance.now(); const r = LIB.understand(p, L); const ms = performance.now() - t; check(ok(r.design), `"${p}" -> ${ED.computeEngine(r.design).name} (${ms.toFixed(1)} ms${r.fromLibrary ? `, like "${r.fromLibrary.canon}"` : ''})`); }
    const OD = await import(src('vehicles/onlinedesigner.js'));
    let calls = 0;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => { calls++; return { ok: true, text: async () => JSON.stringify({ schema: 1, design: { layout: 'rotary', cyl: 4, disp: 2.6, fuel: 'e85', turbos: 2, turboSize: 'medium', boost: 1.2, intercooler: true }, explanation: 'A four-rotor on E85.', notes: [] }) }; };
    const off = await OD.askOnline('4 rotor e85', {}, {});
    check(off === null && calls === 0, 'online designer off by default: no network call at all');
    const on = await OD.askOnline('4 rotor e85', {}, { engineDesignerOnline: true, engineDesignerEndpoint: 'https://example.invalid/design' });
    check(on && on.design.layout === 'rotary' && on.design.cyl === 4 && calls === 1, 'set up: its design is taken (and the game works out the numbers itself)');
    globalThis.fetch = async () => ({ ok: true, text: async () => '{"schema":1,"design":"not a design"}' });
    check(await OD.askOnline('x', {}, { engineDesignerOnline: true, engineDesignerEndpoint: 'https://example.invalid/design' }) === null, 'an answer that is not a clean design is ignored (the offline one stands)');
    globalThis.fetch = (u, o) => new Promise((res, rej) => { o.signal.addEventListener('abort', () => rej(new Error('aborted'))); });
    const t0 = performance.now();
    const slow = await OD.askOnline('x', {}, { engineDesignerOnline: true, engineDesignerEndpoint: 'https://example.invalid/design', engineDesignerTimeoutMs: 1000 });
    check(slow === null && performance.now() - t0 < 1500, 'a server that does not answer in time is given up quietly');
    globalThis.fetch = realFetch;
}

console.log(fails ? `\n${fails} check(s) FAILED` : '\nall checks passed');
process.exit(fails ? 1 : 0);
