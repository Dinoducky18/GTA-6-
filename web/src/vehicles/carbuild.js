// Round 30 (garage): a car's garage build, everything fitted in the drive-in tuning garage
// (game/workshop.js), and what it does to the car's real driving numbers.
//
//   build = { engine (a design of enginedesign.js, or null for the factory engine), trans, ratios, final,
//             diff, drive, springs, dampers, ride, camber, toe, arbF, arbR, brakes, abs, compound, width,
//             profile, rimMat, rimSize, weight [...], splitter, wing, diffuser, canards, exhaust, cooling,
//             nosShot, limiter, tc }
//
//   buildSpec(kind, base, build, look) -> { spec, info }   the numbers car.js and the soft-body solver read
//                                                         (power, torque and its curve, mass, grip, drag,
//                                                         downforce, gears, brakes ...), and where they came from
//   performance(spec, ctx)            -> results         top speed, 0-60 mph, 0-100 km/h, quarter mile, 60-0,
//                                                         cornering grip, mpg city and highway (a straight-line
//                                                         model of the same sums car.js does; the node test holds
//                                                         it to the real physics)
//   makeTuner(ctx, goal, opts)        -> tuner           the auto-tuner: step() tries one setting at a time
//
// Every part changes physics, not only looks: mass, power, grip, drag, downforce, gearing, brakes.
// Nothing here draws or touches the page.

import { computeEngine, stockDesign, engineMass, cleanDesign, FUELS } from './enginedesign.js';
import { usd } from '../game/prices.js';

const G = 9.81, MPH60 = 26.8224, QM = 402.336, FT = 0.3048;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ the parts
// Each option: [id, name, price, effects]. The garage's screens list them in this order.
export const PARTS = {
    trans: { name: 'Gearbox', opts: [
        ['stock', 'Factory gearbox', 0, {}],
        ['m6', '6-speed manual', 2800, { n: 6, shift: 0.3, eta: 0.005 }],
        ['dct7', '7-speed dual-clutch', 6500, { n: 7, shift: 0.08, eta: 0.01 }],
        ['a8', '8-speed automatic', 4200, { n: 8, shift: 0.2, eta: 0 }],
        ['a10', '10-speed automatic', 5200, { n: 10, shift: 0.16, eta: -0.005 }],
        ['seq6', '6-speed sequential (race)', 14000, { n: 6, shift: 0.05, eta: 0.015, kg: -12 }],
        ['cvt', 'CVT (stepless)', 2500, { n: 12, shift: 0.0, eta: -0.04 }],
    ] },
    diff: { name: 'Differential', opts: [
        ['stock', 'Factory', 0, {}], ['open', 'Open', 0, { lsd: 1 }], ['lsd', 'Clutch limited-slip', 1600, { lsd: 2.2 }],
        ['torsen', 'Torsen (helical)', 1900, { lsd: 3 }], ['ediff', 'Electronic diff', 3500, { lsd: 2.8 }], ['locked', 'Welded / locked (drift)', 300, { lsd: 6 }],
    ] },
    drive: { name: 'Driven wheels', opts: [['stock', 'Factory', 0, {}], ['F', 'Front-wheel drive', 4000, {}], ['R', 'Rear-wheel drive', 5000, {}], ['A', 'All-wheel drive', 9000, {}]] },
    springs: { name: 'Springs', opts: [['soft', 'Soft (comfort)', 600, { stiff: 0.8 }], ['stock', 'Factory', 0, { stiff: 1 }], ['sport', 'Sport springs', 900, { stiff: 1.25 }], ['coil', 'Coilovers', 1900, { stiff: 1.5 }], ['race', 'Race springs', 2600, { stiff: 1.85 }]] },
    brakes: { name: 'Brakes', opts: [
        ['stock', 'Factory', 0, { k: 1 }], ['pads', 'Sport pads and fluid', 450, { k: 1.08 }], ['bbk', 'Big brake kit (6-piston)', 2400, { k: 1.22, kg: 6 }],
        ['ceramic', 'Carbon-ceramic', 6500, { k: 1.32, kg: -14 }], ['race', 'Race brakes and cooling', 9000, { k: 1.42, kg: -8 }],
    ] },
    compound: { name: 'Tyre compound', opts: [
        ['stock', 'Factory tyres', 0, { grip: 1, crr: 1, slip: 1 }], ['eco', 'Eco (low rolling resistance)', 500, { grip: 0.92, crr: 0.72, slip: 1.05 }],
        ['touring', 'Touring', 600, { grip: 0.97, crr: 0.92, slip: 1.03 }], ['sport', 'Sport', 900, { grip: 1.06, crr: 1.05, slip: 0.95 }],
        ['semi', 'Semi-slick', 1600, { grip: 1.14, crr: 1.15, slip: 0.88 }], ['slick', 'Racing slick', 2600, { grip: 1.25, crr: 1.2, slip: 0.82, wet: 0.6 }],
        ['drift', 'Drift (hard, slides easily)', 700, { grip: 0.9, crr: 1.0, slip: 1.3 }], ['offroad', 'All-terrain', 1100, { grip: 0.94, crr: 1.25, slip: 1.15, off: 1.35 }],
    ] },
    rimMat: { name: 'Wheel material', opts: [['stock', 'Factory', 0, { kg: 0 }], ['steel', 'Steel', 200, { kg: 14 }], ['alloy', 'Cast alloy', 900, { kg: 0 }], ['forged', 'Forged', 3200, { kg: -10 }], ['carbon', 'Carbon fibre', 8000, { kg: -18 }]] },
    exhaust: { name: 'Exhaust', opts: [
        ['stock', 'Factory', 0, { p: 1, loud: 1 }], ['sport', 'Sport cat-back', 1200, { p: 1.02, loud: 1.3, kg: -4 }], ['side', 'Side pipes', 1800, { p: 1.03, loud: 1.6, kg: -6 }],
        ['straight', 'Straight pipe (no silencer)', 600, { p: 1.05, loud: 2.0, kg: -10, crackle: 1 }], ['titanium', 'Titanium race exhaust', 5500, { p: 1.045, loud: 1.7, kg: -14, crackle: 1 }],
    ] },
    cooling: { name: 'Cooling', opts: [['stock', 'Factory radiator', 0, { rel: 0 }], ['uprated', 'Uprated radiator and oil cooler', 1400, { rel: 5, kg: 4 }], ['race', 'Race radiator, oil and intercooler', 3800, { rel: 10, kg: 9 }]] },
    wing: { name: 'Rear wing', opts: [['none', 'None', 0, { df: 0, cd: 0 }], ['duck', 'Duck-tail', 900, { df: 0.03, cd: 0.004, kg: 3 }], ['low', 'Low wing', 1500, { df: 0.07, cd: 0.012, kg: 5 }], ['mid', 'Swan-neck wing', 2800, { df: 0.14, cd: 0.03, kg: 7 }], ['gt', 'GT wing (big)', 4500, { df: 0.26, cd: 0.06, kg: 9 }]] },
};
// (round 31: 2026 dollars, prices.js) every part's price, the engine builds, the tuning team and the set-up work: the
// old figures x 'tuning', each converted once (the tables below, and enginePrice / buildPrice / tuneCost)
for (const P of Object.values(PARTS)) for (const o of P.opts) o[2] = usd('tuning', o[2]);
// weight reduction: id, name, price, kg
export const WEIGHT = [['spare', 'Spare wheel and tools out', 0, 22], ['carpet', 'Carpets and sound deadening out', 200, 28], ['seats', 'Lightweight bucket seats', 2200, 34], ['rear', 'Rear seats out', 150, 30], ['carbon', 'Carbon bonnet, boot and doors', 7500, 45], ['glass', 'Polycarbonate windows', 2800, 18], ['strip', 'Full strip (no air-con, radio, trim)', 900, 60]];
export const AERO = [['splitter', 'Front splitter', 1200, 0.04, 0.005, 4], ['diffuser', 'Rear diffuser', 1600, 0.05, 0, 5], ['canards', 'Canards (dive planes)', 600, 0.025, 0.008, 1]];
for (const o of WEIGHT) o[2] = usd('tuning', o[2]);
for (const o of AERO) o[2] = usd('tuning', o[2]);
export const TUNE_GOALS = { balanced: 'Balanced', accel: 'Acceleration', top: 'Top speed', economy: 'Economy', drift: 'Drift' };
const OPT = (cat, id) => { const o = PARTS[cat].opts.find((x) => x[0] === id); return o ? o[3] : PARTS[cat].opts[0][3]; };

export function blankBuild() {
    return {
        v: 1, engine: null, trans: 'stock', ratios: null, final: 0, diff: 'stock', drive: 'stock', springs: 'stock', dampers: 0.42, ride: 0, camber: 0, toe: 0, arbF: 1, arbR: 1,
        brakes: 'stock', abs: true, compound: 'stock', width: 0, profile: 0, rimMat: 'stock', rimSize: 0, weight: [], splitter: false, wing: 'none', diffuser: false, canards: false,
        exhaust: 'stock', cooling: 'stock', nosShot: 0, limiter: true, tc: true,
    };
}
// a build from a save or a share (anything missing or out of range made sane)
export function cleanBuild(x) {
    if (!x || typeof x !== 'object') return null;
    const b = blankBuild();
    const pick = (k, cat) => { if (PARTS[cat].opts.some((o) => o[0] === x[k])) b[k] = x[k]; };
    pick('trans', 'trans'); pick('diff', 'diff'); pick('drive', 'drive'); pick('springs', 'springs'); pick('brakes', 'brakes'); pick('compound', 'compound'); pick('rimMat', 'rimMat'); pick('exhaust', 'exhaust'); pick('cooling', 'cooling'); pick('wing', 'wing');
    const num = (k, lo, hi) => { const v = Number(x[k]); if (Number.isFinite(v)) b[k] = clamp(v, lo, hi); };
    num('dampers', 0.2, 0.8); num('ride', -8, 15); num('camber', -5, 0); num('toe', -0.5, 0.5); num('arbF', 0.2, 2); num('arbR', 0.2, 2); num('width', -2, 3); num('profile', -2, 2); num('rimSize', -1, 3); num('final', 0, 8); num('nosShot', 0, 500);
    b.abs = x.abs !== false; b.limiter = x.limiter !== false; b.tc = x.tc !== false;
    b.splitter = !!x.splitter; b.diffuser = !!x.diffuser; b.canards = !!x.canards;
    if (Array.isArray(x.weight)) b.weight = x.weight.filter((w) => WEIGHT.some((o) => o[0] === w));
    if (Array.isArray(x.ratios) && x.ratios.length >= 1 && x.ratios.length <= 12 && x.ratios.every((r) => Number.isFinite(r) && r > 0.3 && r < 8)) b.ratios = x.ratios.map((r) => r2(r));
    b.engine = x.engine ? cleanDesign(x.engine) : null;
    return b;
}
export const isStock = (b) => !b || JSON.stringify({ ...b, v: 1 }) === JSON.stringify(blankBuild());

// where the engine sits (the share of its weight on the front axle)
function enginePos(S) {
    const L = S.layout || (S.drive === 'F' ? 'FF' : 'FR');
    return L === 'MR' || L === 'MA' ? 0.3 : L === 'RR' ? -0.05 : L === 'E' ? 0.5 : 0.92;
}
// the gears of a gearbox of n speeds spread like the car's own (first to top)
export function spreadGears(base, n) {
    const g = base.gears && base.gears.length ? base.gears : [3.3, 2.0, 1.42, 1.07, 0.84, 0.68];
    if (n <= 1) return [1];
    const a = g[0], b = g[g.length - 1], out = [];
    for (let i = 0; i < n; i++) {
        // closer ratios at the top, as real gearboxes have (a slightly progressive spread)
        const t = i / (n - 1), tt = Math.pow(t, 0.9);
        out.push(r2(a * Math.pow(b / a, tt)));
    }
    return out;
}
// a torque table: torque at x = rpm/redline from 0 to 1.05 in 22 steps, as a share of the peak (car.js S.tqTab)
export const TQN = 22;
export function torqueTable(res) {
    const tab = new Array(TQN), c = res.curve, red = res.redline, pk = res.peakTorque || 1;
    for (let i = 0; i < TQN; i++) {
        const rpm = i / (TQN - 1) * 1.05 * red;
        let v;
        if (rpm <= c[0].rpm) v = c[0].tq * (res.curveType === 'e' ? 1 : Math.max(0.55, rpm / c[0].rpm));
        else if (rpm >= c[c.length - 1].rpm) v = c[c.length - 1].tq * (rpm > red ? 0.6 : 1);
        else { let j = 1; while (c[j].rpm < rpm) j++; const a = c[j - 1], b = c[j], t = (rpm - a.rpm) / (b.rpm - a.rpm); v = a.tq + (b.tq - a.tq) * t; }
        tab[i] = r2(Math.max(0.05, v / pk));
    }
    return tab;
}
export function tabAt(tab, x) {
    const f = clamp(x / 1.05, 0, 1) * (tab.length - 1), i = Math.floor(f), t = f - i;
    return i >= tab.length - 1 ? tab[tab.length - 1] : tab[i] + (tab[i + 1] - tab[i]) * t;
}

const stockCache = new Map();
export function stockEngine(kind, base) {
    let s = stockCache.get(kind);
    if (!s) { const d = stockDesign(base); s = { design: d, res: computeEngine(d) }; stockCache.set(kind, s); }
    return s;
}

// buildSpec: the base spec (SPECS[kind]: the car as it left the factory) and a build -> the numbers to drive with.
export function buildSpec(kind, base, build, look) {
    const b = build || blankBuild();
    const S = { ...base };
    const info = { mass: [], notes: [], price: 0 };
    let dm = 0;
    const addKg = (kg, what) => { if (kg) { dm += kg; info.mass.push([what, Math.round(kg)]); } };
    // ---- engine
    let res = null;
    const stock = stockEngine(kind, base);
    if (b.engine && !b.engine.stock) {
        res = computeEngine(b.engine);
        S.power = res.peakPower; S.torque = res.peakTorque; S.redline = res.redline; S.idle = Math.max(res.curveType === 'e' ? 0 : 600, res.idle) || base.idle;
        S.curve = res.curveType; S.tqTab = torqueTable(res);
        S.tqKey = (b.engine.name || '') + '|' + Math.round(res.peakPower) + '|' + res.redline;
        addKg(res.mass - stock.res.mass, `Engine swap (${res.mass} kg against the factory ${stock.res.mass} kg)`);
        if (b.limiter !== false) { /* the factory governor was set for the factory engine */ }
        S.vmax = 0;
        // the engine bay: about a fifth of the car's length ahead of the cabin (or behind it)
        const bay = (base.L || 4.5) * (enginePos(base) > 0.5 ? 0.2 : 0.24);
        if (res.dims.L > bay * 1.05) { S.drag = (S.drag || 0.8) * 1.05; info.notes.push(`The engine is ${res.dims.L} m long and the bay ${r2(bay)} m: the bonnet is cut and it sticks out (5 % more drag).`); }
        if (res.curveType === 'e') { S.gears = [1]; }
        info.engine = res;
    } else {
        info.engine = stock.res;
        if (b.limiter === false) S.vmax = 0;
    }
    S.sound = (res || stock.res).sound;
    // ---- exhaust
    const ex = OPT('exhaust', b.exhaust);
    if (ex.p && ex.p !== 1) { S.power *= ex.p; S.torque *= ex.p; }
    addKg(ex.kg || 0, 'Exhaust');
    S.loud = ex.loud || 1; S.crackle = ex.crackle || 0;
    // ---- gearbox and final drive
    const tr = OPT('trans', b.trans);
    if (S.curve !== 'e') {
        if (b.trans !== 'stock' && tr.n) S.gears = spreadGears(base, tr.n);
        if (tr.shift !== undefined && b.trans !== 'stock') S.shift = tr.shift;
        if (b.ratios && b.ratios.length === S.gears.length) S.gears = b.ratios.slice();
    }
    addKg(tr.kg || 0, 'Gearbox');
    // ---- driven wheels and differential
    if (b.drive !== 'stock' && b.drive !== base.drive) {
        if (b.drive === 'A') addKg(70, 'All-wheel-drive conversion'); else if (base.drive === 'A') addKg(-55, 'Front or rear axle drive only');
        S.drive = b.drive;
    }
    S.eta = clamp((base.eta || 0.87) + (tr.eta || 0) + (b.drive === 'A' && base.drive !== 'A' ? -0.04 : base.drive === 'A' && b.drive !== 'stock' && b.drive !== 'A' ? 0.04 : 0), 0.7, 0.95);
    if (S.curve === 'e') S.eta = 0.92;
    const df = OPT('diff', b.diff);
    if (df.lsd) S.lsd = df.lsd;
    // ---- suspension
    const sp = OPT('springs', b.springs);
    S.stiffK = sp.stiff || 1;
    S.damp = clamp(b.dampers || 0.42, 0.2, 0.8);
    S.cgH = (base.cgH || 0.5) + (b.ride || 0) / 100 * 0.85;
    S.bottom = Math.max(0.08, (base.bottom || 0.3) + (b.ride || 0) / 100);
    S.rideCm = b.ride || 0;
    S.drag = (S.drag || 0.8) * (1 + 0.006 * (b.ride || 0));
    const cam = Math.abs(b.camber || 0);
    let gripK = 1 + 0.012 * Math.min(cam, 2.5) - 0.03 * Math.max(0, cam - 2.5);
    S.arbK = [clamp(b.arbF ?? 1, 0.2, 2), clamp(b.arbR ?? 1, 0.2, 2)];
    S.slipPeak = (base.slipPeak || 0.12) * (1 - 0.12 * (b.toe || 0));
    // ---- tyres and wheels
    const ty = OPT('compound', b.compound);
    gripK *= (ty.grip || 1) * (1 + 0.02 * (b.width || 0)) * (1 + 0.01 * (b.rimSize || 0)) * (1 + 0.012 * (-(b.profile || 0)));
    S.crr = (base.crr || 0.012) * (ty.crr || 1) * (1 + 0.03 * (b.width || 0));
    S.slipPeak *= (ty.slip || 1) * (1 + 0.05 * (b.profile || 0));
    S.drag *= 1 + 0.006 * (b.width || 0);
    S.wetK = ty.wet || 1; S.offK = ty.off || 1;
    addKg(OPT('rimMat', b.rimMat).kg || 0, 'Wheels');
    addKg(6 * (b.rimSize || 0), 'Wheel size');
    // ---- brakes
    const br = OPT('brakes', b.brakes);
    S.brake = (base.brake || 1) * (br.k || 1);
    addKg(br.kg || 0, 'Brakes');
    S.abs = b.abs === false ? false : base.abs !== undefined ? base.abs || b.brakes !== 'stock' : true;
    if (b.tc === false) S.tc = false;
    // ---- weight reduction
    for (const w of b.weight || []) { const o = WEIGHT.find((x) => x[0] === w); if (o) addKg(-o[3] * Math.sqrt((base.mass || 1500) / 1500), o[1]); }
    // ---- aero
    let down = base.downforce ?? 0, cdx = 0;
    const wg = OPT('wing', b.wing);
    down += wg.df || 0; cdx += wg.cd || 0; addKg(wg.kg || 0, 'Wing');
    for (const [id, name, , dfx, cd, kg] of AERO) if (b[id]) { down += dfx; cdx += cd; addKg(kg, name); }
    // the body shop's kit (look.kit) is aero too: splitters, diffusers, spoilers, arches
    const kit = (look && look.kit) || {};
    const K = { lip: [0.015, 0.002, 2], splitter: [0.04, 0.006, 4], bull: [0, 0.03, 18], skirts: [0.01, -0.003, 3], aero: [0.02, -0.004, 4], diffuser: [0.03, 0, 3], race: [0.05, 0.002, 5],
        ducktail: [0.03, 0.003, 3], wing: [0.08, 0.014, 6], bigwing: [0.2, 0.045, 9], vented: [0.01, 0, -2], scoop: [0, 0.006, 2], carbon: [0, 0, -9], flares: [0, 0.025, 6], rack: [0, 0.05, 8], quad: [0, 0, 3], side: [0, 0, 2], twin: [0, 0, 1], single: [0, 0, 0] };
    for (const slot of ['front', 'skirts', 'rear', 'spoiler', 'bonnet', 'flares', 'roof', 'exhaust']) {
        const v = kit[slot];
        if (!v || v === 'none') continue;
        const e = slot === 'spoiler' && v === 'lip' ? [0.01, 0.001, 1] : slot === 'roof' && v === 'scoop' ? [0, 0.008, 3] : K[v];
        if (!e) continue;
        down += e[0]; cdx += e[1]; addKg(e[2], `Body kit: ${slot}`);
        if (v === 'flares') gripK *= 1.015;      // wider arches let wider tyres in
    }
    S.downforce = down;
    S.drag = S.drag * (1 + cdx / 0.33);
    // ---- cooling, nitrous
    const co = OPT('cooling', b.cooling);
    addKg(co.kg || 0, 'Cooling');
    S.nosShot = b.nosShot || (b.engine && b.engine.nitrous) || 0;
    // ---- the sums
    S.grip = (base.grip || 1) * gripK;
    S.mass = Math.max(400, (base.mass || 1500) + dm);
    // the engine's weight moves the balance between the axles
    const eDm = info.engine && res ? res.mass - stock.res.mass : 0;
    S.front = clamp(((base.front ?? 0.5) * (base.mass || 1500) + eDm * enginePos(base) + (dm - eDm) * 0.5) / S.mass, 0.3, 0.7);
    S.cgH += eDm / S.mass * 0.1;
    // final drive: as chosen, or (an engine swap, a gearbox swap) set so the car tops out near peak power
    if (b.final > 0) S.final = b.final;
    else if ((res || b.trans !== 'stock' || b.ratios) && S.gears.length) S.final = autoFinal(S, res || stock.res);
    info.reliability = clamp((res || stock.res).reliability + (co.rel || 0) - (S.nosShot > 150 ? (S.nosShot - 150) / 25 : 0), 5, 100);
    info.dm = Math.round(dm);
    return { spec: S, info };
}

// the final drive that puts top speed at peak power in the top gear (or one below it for 7+ speeds)
export function autoFinal(S, res) {
    const pk = res ? res.peakPowerRpm : S.redline * 0.85;
    const eta = S.eta || 0.87;
    // the speed drag and rolling resistance allow at this power
    let lo = 5, hi = 200;
    for (let i = 0; i < 50; i++) { const v = (lo + hi) / 2; if ((S.drag * v * v + (S.crr || 0.012) * S.mass * G) * v < S.power * eta) lo = v; else hi = v; }
    const v = lo * 1.02;
    if (S.curve === 'e') return clamp(r2(S.redline * Math.PI / 30 * S.wr / (v * 1.05)), 1.5, 20);
    const n = S.gears.length, gi = n <= 6 ? n - 1 : n >= 9 ? n - 3 : n - 2;
    const rpm = Math.min(S.redline * 0.97, pk * 1.03);
    return clamp(r2(rpm * Math.PI / 30 * S.wr / (v * S.gears[gi])), 1.6, 7);
}

// ------------------------------------------------------------------ performance: the same sums as car.js, in a straight line
function torqueAt(S, rpm) {
    const x = rpm / S.redline;
    if (S.tqTab) return S.torque * tabAt(S.tqTab, x) * (rpm > S.redline ? 0 : 1);
    const c = S.curve;
    const curve = c === 'e' ? 1
        : c === 't' ? (x < 0.18 ? 0.6 : x < 0.32 ? 0.6 + 0.4 * (x - 0.18) / 0.14 : x < 0.75 ? 1 : 1 - (x - 0.75) * 0.9)
        : c === 'd' ? (x < 0.3 ? 0.7 + 0.3 * x / 0.3 : x < 0.6 ? 1 : 1 - (x - 0.6) * 0.9)
        : x < 0.6 ? 0.72 + 0.28 * (x / 0.6) : x < 0.8 ? 1 : 1 - (x - 0.8) * 0.8;
    return S.torque * curve * (rpm > S.redline ? 0 : 1);
}
function powerK(S, rpm) {
    if (S.curve === 'e' || S.tqTab) return 1;
    const x = rpm / S.redline, xp = clamp(S.power / S.torque * 30 / Math.PI / S.redline * 1.12, 0.6, 0.95), dx = x - xp;
    return clamp(1 - (dx < 0 ? 1.6 : 2.5) * dx * dx, 0.55, 1);
}
// the push at the wheels in a gear at a speed (no wheelspin), newtons
function wheelForce(S, gi, v, mass) {
    const ratio = S.gears[gi], eta = S.eta || 0.88;
    const wheelRpm = Math.abs(v) / S.wr * 60 / (2 * Math.PI);
    let rpm = wheelRpm * ratio * S.final;
    const launch = S.curve === 'e' ? 0 : gi === 0 ? Math.min(S.redline * (S.curve === 'd' ? 0.36 : 0.42), 3600) : 0;
    rpm = Math.max((S.idle || 800) + 1200 * (wheelRpm < 50 ? 1 : 0), launch, rpm);
    if (rpm > S.redline * 1.02) return { f: 0, rpm };
    let f = torqueAt(S, Math.min(rpm, S.redline)) * ratio * S.final * eta / S.wr;
    const pwr = S.power * powerK(S, rpm) * eta;
    if (Math.abs(v) > 1) f = Math.min(f, pwr / Math.abs(v));
    const g = ratio * S.final, Ie = S.curve === 'e' ? 0.06 : 0.03 + S.torque / 2000, Iw = 4 * 1.1 * (S.wr / 0.33) ** 3;
    f *= mass / (mass + (Ie * g * g + Iw) / (S.wr * S.wr));
    return { f, rpm };
}

// performance(spec, ctx): ctx { design (the engine's design, for fuel use), wb (wheelbase m) }
export function performance(S, ctx = {}) {
    const m = S.mass, wb = ctx.wb || (S.L ? S.L * ((S.axles ? S.axles[1] - S.axles[0] : 0.6)) : 2.7);
    const mu = 1.05 * (S.grip || 1);
    const crr = S.crr || 0.012, drag = S.drag || 0.8, down = S.downforce ?? 0.3;
    const front = S.front ?? 0.5, h = S.cgH || 0.5;
    const nG = S.gears.length;
    // ---- acceleration: full throttle from rest, shifting as car.js does (at 93 % of the red line)
    const dt = 1 / 120;
    let v = 0, d = 0, t = 0, gi = 0, shiftT = 0, t0 = 0, a = 0;
    const out = { z60: 0, z100: 0, qm: 0, qmSpeed: 0, z200: 0 };
    while (t < 60) {
        const r = wheelForce(S, gi, v, m);
        if (shiftT <= 0 && gi < nG - 1 && r.rpm > S.redline * 0.93) { gi++; shiftT = S.shift ?? 0.22; }
        let f = r.f * (shiftT > 0.05 ? 0.15 : 1);
        shiftT = Math.max(0, shiftT - dt);
        // traction: the driven wheels' load, with the weight moving back as the car pulls away
        const dn = down * v * v, W = m * G;
        const tr = h / wb * m * a;
        const Nd = S.drive === 'A' ? W + dn : S.drive === 'F' ? W * front - tr + dn * 0.45 : W * (1 - front) + tr + dn * 0.55;
        const lsdK = S.drive === 'A' ? 1 : S.lsd > 1 ? 1 : 0.9;
        const muD = mu * 0.97 * lsdK;
        const lim = Math.max(0, Nd) * muD * (S.tc === false ? 0.9 : 1);
        if (f > lim) f = lim;
        if (S.vmax && v > S.vmax - 1) f *= clamp(S.vmax - v, 0, 1);
        const res = drag * v * v + crr * (W + dn) * (v > 0.1 ? 1 : 0);
        a = (f - res) / m;
        v = Math.max(0, v + a * dt); d += v * dt; t += dt;
        if (!t0 && d >= FT) t0 = t;
        if (!out.z60 && v >= MPH60) out.z60 = r2(t - t0);
        if (!out.z100 && v >= 100 / 3.6) out.z100 = r2(t - t0);
        if (!out.z200 && v >= 200 / 3.6) out.z200 = r2(t - t0);
        if (!out.qm && d >= QM) { out.qm = r2(t - t0); out.qmSpeed = Math.round(v * 3.6); }
        if (out.qm && (out.z200 || t > 40)) break;
    }
    // ---- top speed: the fastest speed at which some gear still pushes harder than drag and rolling resistance
    let top = 0;
    for (let vv = 5; vv < 160; vv += 0.25) {
        let best = 0;
        for (let g = 0; g < nG; g++) { const r = wheelForce(S, g, vv, m); if (r.rpm <= S.redline * 1.02 && r.f > best) best = r.f; }
        const res = drag * vv * vv + crr * (m * G + down * vv * vv);
        if (best >= res) top = vv; else if (top) break;
    }
    if (S.vmax) top = Math.min(top, S.vmax);
    out.top = Math.round(top * 3.6); out.topMph = Math.round(top * 2.237);
    // ---- braking from 60 mph: the tyres' grip (anti-lock brakes hold them at the limit) or the brakes
    const absK = S.abs === false ? 0.84 : 1;
    const decel = Math.min(mu / 1.04 * absK, (S.brake || 1) * 1.05 * 0.9) * G + (drag * MPH60 * MPH60 * 0.5) / m;
    out.b60 = Math.round(MPH60 * MPH60 / (2 * decel) / FT);
    out.b100 = Math.round((100 / 3.6) ** 2 / (2 * decel));
    // ---- cornering grip at 100 km/h, in g
    const v100 = 100 / 3.6;
    out.latG = r2(mu * 0.93 * (1 + down * v100 * v100 / (m * G)));
    // ---- fuel
    Object.assign(out, fuelUse(S, ctx.design || null, ctx));
    out.hp = Math.round(S.power / 745.7); out.nm = Math.round(S.torque); out.kg = Math.round(m);
    out.pw = Math.round(S.power / 745.7 / (m / 1000));       // hp per tonne
    return out;
}

// mpg (US gallons) in town and on the highway: the work at the wheels, the engine's own friction and
// pumping, and its efficiency (enginedesign.js: brake specific fuel consumption)
export function fuelUse(S, design, ctx = {}) {
    const m = S.mass, drag = S.drag || 0.8, crr = S.crr || 0.012, eta = S.eta || 0.87;
    if (S.curve === 'e') {
        const kwhKm = (v, regen) => ((drag * v * v + crr * m * G) * 1000 / 0.88 + (regen ? 0 : 0)) / 3.6e6;
        const hw = kwhKm(29.2) * 1.08 + 0.012;
        const city = kwhKm(9.5) + (m * (50 / 3.6) ** 2 * 0.5 * 2 * (1 - 0.65)) / 0.88 / 3.6e6 + 0.02;
        const mpge = (kwh) => Math.round(33.7 / (kwh * 1.609));
        return { mpgCity: mpge(city), mpgHwy: mpge(hw), mpg: mpge(city * 0.55 + hw * 0.45), lp100: 0, kwh100: r1(hw * 100), electric: true };
    }
    const d = design || stockDesign(S);
    const F = FUELS[d.fuel] || FUELS.petrol;
    const vd = (d.layout === 'rotary' ? 2 : 1) * d.disp / 1000;
    const N = (rpm) => rpm / 1000;
    const fmep = (rpm) => (0.38 + 0.075 * N(rpm) + 0.011 * N(rpm) ** 2) * 1e5 * (d.layout === 'rotary' ? 1.18 : 1) * (d.fuel === 'diesel' ? 1.25 : 1) * (1 + 0.004 * Math.max(0, d.cyl - 8));
    let etaI = (d.fuel === 'diesel' ? 0.44 : d.layout === 'rotary' ? 0.3 : 0.37) * F.etaK;
    // boost needs a lower compression ratio and a richer mixture under load: a highly boosted engine is thirstier
    if ((d.turbos || d.blowers) && d.fuel !== 'diesel') etaI -= 0.012 * Math.min(3, d.boost || 0);
    if (d.cam > 0.6) etaI -= 0.03 * (d.cam - 0.6);      // racing cams idle and cruise poorly
    if (d.tuned) etaI *= 1 + 0.012 * d.tuned;
    const top = S.gears.length - 1;
    // the engine speed at a road speed in the tallest gear that keeps it above 1200 rpm
    const rpmAt = (v) => { for (let g = top; g >= 0; g--) { const rpm = v / S.wr * 60 / (2 * Math.PI) * S.gears[g] * S.final; if (rpm >= (d.fuel === 'diesel' ? 1100 : 1250) || g === 0) return Math.max(rpm, S.idle || 800); } return 2000; };
    const blowW = (rpm) => (d.blowers | 0) * 1400 * rpm / 3000;
    // fuel power (W) to make wheel power Pw at rpm: friction, pumping at part throttle, the blowers
    const fuelW = (Pw, rpm) => {
        const Pe = Pw / eta + 1500;       // (and the alternator, pumps)
        const Pf = fmep(rpm) * vd * rpm / 120;
        const full = Math.max(1, (S.power || 1e5));
        const load = clamp(Pe / full, 0, 1);
        const Pp = d.fuel === 'diesel' ? 0.05e5 * vd * rpm / 120 : 0.55e5 * (1 - load) * vd * rpm / 120;
        return (Pe + Pf + Pp + blowW(rpm)) / etaI;
    };
    const lper100 = (fuelJperM) => fuelJperM / F.lhv / F.dens * 100000;      // J per metre -> litres per 100 km
    // highway: steady 105 km/h, with a few speed changes
    const vh = 29.2;
    const hwJ = fuelW((drag * vh * vh + crr * m * G) * vh, rpmAt(vh)) / vh * 1.1;
    // town: 2 stops a km to 50 km/h, the rest at about 40 km/h, 15 s at idle per stop
    const vc = 11.1, idleRpm = S.idle || 800;
    const ke = 0.5 * m * (50 / 3.6) ** 2;
    const regen = d.hybrid ? 0.6 : 0;
    const cityJ = fuelW((drag * vc * vc + crr * m * G) * vc, rpmAt(vc)) / vc + 2 * ke * (1 - regen) / (eta * etaI * 0.85) / 1000 + (d.hybrid ? 0 : 2 * 15 * fuelW(0, idleRpm) / 1000);
    const lH = lper100(hwJ), lC = lper100(cityJ);
    const mpg = (l) => Math.round(235.21 / l);
    return { mpgCity: mpg(lC), mpgHwy: mpg(lH), mpg: mpg(lC * 0.55 + lH * 0.45), lp100: r1(lC * 0.55 + lH * 0.45), lp100City: r1(lC), lp100Hwy: r1(lH) };
}

// The engine sound's voice (audio/dsp.js ENGINES) for a designed engine.
export function voiceFor(sound, d) {
    if (!sound) return null;
    const t = sound.type;
    if (t === 'diesel') return (sound.cyl || 4) >= 6 ? 'dieselhd' : 'diesel4';
    if (t === 'inline4') return sound.turbos ? 'i4sport' : 'i4';
    if (t === 'v8') return d && d.cam > 0.7 ? 'v8flat' : 'v8';
    return { rotary: 'rotary', flat4: 'boxer4', flat6: 'boxer6', inline3: 'i3', inline5: 'i4sport', inline6: 'i6', v6: 'v6', v10: 'v10', v12: 'v12', w16: 'v12', radial: 'radial', single: 'i3', electric: 'electric' }[t] || 'v8';
}

// ------------------------------------------------------------------ the auto-tuner
// ctx: { kind, base, build, look }. Tries settings one at a time (step()), keeps the best for the goal.
// opts.team: 0 alone (the player's laptop and the car's ECU), 1-3 mechanics (more tries, a dyno calibration
// at the end that gains a little efficiency and reliability).
export function evaluate(ctx, build) {
    const { spec, info } = buildSpec(ctx.kind, ctx.base, build, ctx.look);
    const perf = performance(spec, { design: build.engine || stockEngine(ctx.kind, ctx.base).design, wb: ctx.wb });
    perf.reliability = Math.round(info.reliability);
    perf.lag = info.engine.lag || 0;
    return { spec, info, perf };
}
export function tuneScore(goal, p, p0) { return score(goal, p, p0); }
function score(goal, p, p0) {
    const relPen = p.reliability < 40 ? (40 - p.reliability) * 4 : 0;
    switch (goal) {
        case 'top': return p.top - relPen - (p.z100 > p0.z100 * 1.6 ? 20 : 0);
        case 'accel': return -(p.z100 * 10 + p.qm * 4) - relPen;
        case 'economy': return p.mpg * 4 - (p.z100 > p0.z100 * 1.35 ? (p.z100 - p0.z100 * 1.35) * 15 : 0) - relPen;
        case 'drift': return -(p.z100 * 4) - p.lag * 25 + Math.min(p.top, 260) * 0.05 - relPen + p.nm * 0.01;
        default: return -p.z100 / p0.z100 * 40 + p.top / p0.top * 20 + p.mpg / p0.mpg * 20 + p.reliability / 100 * 30 - relPen;
    }
}
export function makeTuner(ctx, goal = 'balanced', opts = {}) {
    const team = clamp(opts.team | 0, 0, 3);
    const b0 = JSON.parse(JSON.stringify(ctx.build || blankBuild()));
    if (!b0.engine) b0.engine = { ...stockEngine(ctx.kind, ctx.base).design, stock: false, name: stockEngine(ctx.kind, ctx.base).design.name.replace(' (factory)', ' (tuned)') };
    const first = evaluate(ctx, ctx.build || blankBuild());
    const p0 = first.perf;
    const st = { goal, team, i: 0, n: team ? 70 + team * 40 : 60, best: b0, bestEval: evaluate(ctx, b0), log: [], done: false, before: p0 };
    st.bestScore = score(goal, st.bestEval.perf, p0);
    const e = b0.engine, forced = (e.turbos || e.blowers) && e.layout !== 'electric';
    // the knobs: [path, low, high, first step]
    const knobs = [];
    if (e.layout !== 'electric') {
        if (forced) knobs.push(['engine.boost', 0.2, Math.min(4.5, (e.boost || 1) * 1.8 + 0.4), 0.25]);
        knobs.push(['engine.timing', -1, 1, 0.3], ['engine.lambda', e.fuel === 'diesel' ? 1.2 : 0.78, e.fuel === 'diesel' ? 1.6 : 1.0, 0.05], ['engine.cam', 0, 1, 0.2]);
        const safe = computeEngine({ ...e, redline: 0 }).safeRedline;
        knobs.push(['engine.redline', Math.round(safe * 0.85), Math.round(safe * (team ? 1.08 : 1.04)), Math.round(safe * 0.04)]);
    }
    knobs.push(['final', 1.6, 7, 0.3], ['spread', 0.85, 1.2, 0.06]);
    const startFinal = st.bestEval.spec.final;
    const get = (b, k) => k === 'final' ? (b.final || startFinal) : k === 'spread' ? (b._spread || 1) : k.split('.').reduce((o, p) => o[p], b) ?? (k === 'engine.redline' ? computeEngine(b.engine).redline : 0);
    const set = (b, k, v) => {
        if (k === 'final') b.final = r2(v);
        else if (k === 'spread') { b._spread = r2(v); const S = st.bestEval.spec, n = S.gears.length; if (n > 1) { const g0 = buildSpec(ctx.kind, ctx.base, { ...b, ratios: null }, ctx.look).spec.gears; const a = g0[0], z = g0[n - 1], mid = Math.sqrt(a * z); b.ratios = g0.map((g) => r2(mid * Math.pow(g / mid, v))); } }
        else { const [o, p] = k.split('.'); b[o][p] = k === 'engine.redline' ? Math.round(v / 100) * 100 : r2(v); }
    };
    let ki = 0;
    const steps = knobs.map((k) => k[3]);
    st.step = () => {
        if (st.done) return st;
        const k = knobs[ki % knobs.length], kIdx = ki % knobs.length;
        ki++;
        const cur = get(st.best, k[0]);
        const tries = [];
        for (const sgn of [1, -1]) {
            const b = JSON.parse(JSON.stringify(st.best));
            set(b, k[0], clamp(cur + sgn * steps[kIdx], k[1], k[2]));
            tries.push(b);
        }
        // a team also tries a random jump now and then (out of a local best)
        if (team && st.i % 5 === 4) { const b = JSON.parse(JSON.stringify(st.best)); const kk = knobs[Math.floor(Math.random() * knobs.length)]; set(b, kk[0], kk[1] + Math.random() * (kk[2] - kk[1])); tries.push(b); }
        let improved = false;
        for (const b of tries) {
            st.i++;
            const ev = evaluate(ctx, b), sc = score(goal, ev.perf, p0);
            st.current = ev.perf; st.currentBuild = b;
            if (sc > st.bestScore + 1e-6) { st.best = b; st.bestEval = ev; st.bestScore = sc; improved = true; st.log.push(`${k[0].replace('engine.', '')}: ${r2(get(b, k[0]))}`); }
        }
        if (!improved) steps[kIdx] *= 0.6;
        if (st.i >= st.n || steps.every((s, j) => s < knobs[j][3] * 0.05)) finish();
        return st;
    };
    function finish() {
        if (team) {
            // the mechanics' dyno calibration: fuel and spark maps cell by cell
            const b = JSON.parse(JSON.stringify(st.best)); b.engine.tuned = team;
            st.best = b; st.bestEval = evaluate(ctx, b); st.bestScore = score(goal, st.bestEval.perf, p0);
        }
        delete st.best._spread;
        st.best.engine.name = (st.best.engine.name || '').replace(/ \((tuned|factory)\)$/, '') + ' (tuned)';
        st.done = true; st.after = st.bestEval.perf;
    }
    st.finish = () => { if (!st.done) finish(); return st; };
    st.run = () => { while (!st.done) st.step(); return st; };
    return st;
}

// What a tuning session costs: alone it is free but slow; each mechanic costs money and is quicker.
export function tuneCost(team) { return team ? usd('tuning', 1500 + 900 * team) : 0; }
export function tuneHours(team) { return team ? Math.max(1, 4 - team) : 6; }
// What an engine build costs (parts and labour), from the design.
export function enginePrice(d) {
    if (!d || d.stock) return 0;
    const r = computeEngine(d);
    let p = 4000 + r.kw * 18 + (d.cyl || 0) * 350 + (d.turbos | 0) * 2600 + (d.blowers | 0) * 3800 + (d.layout === 'rotary' ? d.cyl * 1500 : 0);
    if (d.layout === 'electric') p = 9000 + r.kw * 30 + (d.battery || 80) * 160;
    if (d.fuel === 'methanol' || d.fuel === 'race') p += 1500;
    if (d.hybrid) p += 6000;
    if (d.nitrous) p += 1800 + d.nitrous * 6;
    return usd('tuning', Math.round(p / 100) * 100);
}
export function buildPrice(b, base) {
    if (!b) return 0;
    let p = enginePrice(b.engine);
    for (const cat of Object.keys(PARTS)) { if (b[cat] === undefined) continue; const o = PARTS[cat].opts.find((x) => x[0] === b[cat]); if (o) p += o[2]; }
    for (const w of b.weight || []) { const o = WEIGHT.find((x) => x[0] === w); if (o) p += o[2]; }
    for (const [id, , pr] of AERO) if (b[id]) p += pr;
    // the set-up work (old figures, converted together)
    let w = 0;
    if (b.ratios) w += 1200;
    if (b.final) w += 600;
    if (b.ride) w += 300;
    if (b.camber || b.toe) w += 250;
    if (b.arbF !== 1 || b.arbR !== 1) w += 700;
    if (b.width) w += 300 * Math.abs(b.width);
    if (b.rimSize > 0) w += 400 * b.rimSize;
    if (b.nosShot) w += 800 + b.nosShot * 5;
    void base;
    return p + usd('tuning', w);
}

