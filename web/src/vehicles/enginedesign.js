// Round 30 (garage): the engine designer. A player types what they want ("10-rotor engine with 2
// superchargers and 4 turbos", "twin-turbo 6.2 V8", "inline-6 diesel 600 hp", "electric quad motor")
// and this file turns it into an engine, works out what that engine makes from simple physics, and
// says in plain words what it costs in heat, weight, packaging, lag and reliability.
//
// It runs on the player's computer with no network: it is a small language reader (parsePrompt) and
// an engineering model (computeEngine), not an online chatbot.
//
//   parsePrompt(text, ctx)   -> { design, notes }       what was understood, with sensible defaults
//   computeEngine(design)    -> result                  power and torque over the rev range, boost,
//                                                       mass, fuel use, heat, reliability, size, sound
//   encodeDesign / decodeDesign                          a short text code to share a design
//   stockDesign(spec)                                    a car's own engine as a design (the start point)
//
// The model, in short (all per engine speed, 32 points from idle to the rev limit):
//   air flow      = swept volume x revs / 2 x intake density x volumetric efficiency (the cams set
//                   where the engine breathes best); a rotary sweeps twice per turn of its shaft
//   boost         turbos make boost once the exhaust flow spins them up (size and count set where);
//                 superchargers are driven by the crankshaft (a Roots or screw blower boosts from
//                 idle; a centrifugal one rises with the square of the revs) and cost the power that
//                 drives them; turbos plus superchargers are "compound" (twin-charged); the
//                 compressors heat the air, an intercooler takes most of it back out
//   torque        from mean effective pressure: fuel energy x efficiency, less friction
//                 (BMEP = IMEP - FMEP; torque = BMEP x displacement / 4 pi)
//   knock         the fuel's octane against what boost, heat and ignition timing demand; past the
//                 limit the ECU pulls timing and the engine loses power and wears faster
//   fuel use      brake specific fuel consumption (grams of fuel per kWh at the crankshaft)
//
// Numbers are rounded the same everywhere (the garage's screens, the car's physics and the tests read
// the same result), and nothing here touches the page: the node test runs it as it is.

export const P_ATM = 101325, T_AMB = 298, R_AIR = 287, CP = 1005, GAMMA_K = 0.2857;

// ------------------------------------------------------------------ the parts the designer knows
export const FUELS = {
    petrol: { name: 'Petrol (95 octane)', lhv: 43.4e6, afr: 14.7, octane: 95, dens: 0.745, cool: 0, etaK: 1.0, lam: [0.78, 1.05] },
    race: { name: 'Race petrol (109 octane)', lhv: 43.0e6, afr: 14.6, octane: 109, dens: 0.72, cool: 0, etaK: 1.01, lam: [0.78, 1.05] },
    e85: { name: 'E85 ethanol', lhv: 29.2e6, afr: 9.8, octane: 105, dens: 0.785, cool: 22, etaK: 1.03, lam: [0.75, 1.05] },
    methanol: { name: 'Methanol', lhv: 19.9e6, afr: 6.45, octane: 110, dens: 0.792, cool: 55, etaK: 1.05, lam: [0.7, 1.05] },
    diesel: { name: 'Diesel', lhv: 42.6e6, afr: 14.5, octane: 0, dens: 0.832, cool: 0, etaK: 1.0, lam: [1.2, 2.0] },
    electric: { name: 'Battery electric', lhv: 0, afr: 0, octane: 0, dens: 0, cool: 0, etaK: 1, lam: [1, 1] },
};
export const LAYOUTS = {
    inline: 'Inline (straight)', V: 'V', flat: 'Flat (boxer)', W: 'W', rotary: 'Rotary (Wankel)', radial: 'Radial', single: 'Single cylinder', electric: 'Electric motors',
};
// turbo sizes: most boost (bar), air each can move (kg/s), exhaust flow for full boost (litres x thousand rpm per turbo), mass (kg), lag factor
export const TURBO = {
    small: { name: 'Small', pr: 2.3, flow: 0.22, k: 4.2, kg: 11, lag: 0.25 },
    medium: { name: 'Medium', pr: 3.0, flow: 0.38, k: 7.5, kg: 16, lag: 0.45 },
    large: { name: 'Large', pr: 3.8, flow: 0.6, k: 12.5, kg: 24, lag: 0.8 },
    huge: { name: 'Huge', pr: 4.6, flow: 0.85, k: 18, kg: 32, lag: 1.25 },
};
// superchargers: most pressure ratio, efficiency, air each moves (kg/s), mass (kg), how the boost follows the revs
export const BLOWER = {
    roots: { name: 'Roots', pr: 2.0, eta: 0.55, flow: 0.45, kg: 22, pd: true },
    screw: { name: 'Twin-screw', pr: 2.6, eta: 0.7, flow: 0.55, kg: 20, pd: true },
    centrifugal: { name: 'Centrifugal', pr: 2.8, eta: 0.75, flow: 0.5, kg: 12, pd: false },
};
export const LIMITS = { cyl: 24, rotors: 12, turbos: 8, blowers: 4, motors: 6, dispMax: 30, boostMax: 4.5, redlineMax: 20000 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

// A design: everything the model needs. Units: litres, bar (gauge), rpm, kW.
export function blankDesign() {
    return {
        v: 1, name: '', layout: 'V', cyl: 8, disp: 5.0, fuel: 'petrol', cooling: 'water', valves: 4,
        turbos: 0, turboSize: 'medium', sequential: false, blowers: 0, blowerType: 'roots', intercooler: true,
        boost: 0, redline: 0, cam: 0.5, timing: 0.3, lambda: 0.88, nitrous: 0,
        motors: 0, motorKW: 0, battery: 0, hybrid: false,
        block: 'alloy', tuned: 0,
    };
}

// ------------------------------------------------------------------ reading a typed request
const NUMWORDS = { a: 1, an: 1, one: 1, single: 1, mono: 1, two: 2, twin: 2, dual: 2, double: 2, bi: 2, pair: 2, three: 3, triple: 3, tri: 3, four: 4, quad: 4, quadruple: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, eighteen: 18, twenty: 20, 'twenty-four': 24 };
const NW = Object.keys(NUMWORDS).sort((a, b) => b.length - a.length).join('|');
const NUM = `(?<![\\d.])(\\d{1,3}(?![\\d.])|${NW})`;
const numOf = (s) => { if (s == null) return NaN; const t = String(s).toLowerCase(); return NUMWORDS[t] ?? parseFloat(t); };

// parsePrompt(text, ctx): ctx { kind, spec } of the car the engine is for (so a vague request gets
// something that suits it). Returns { design, notes: [plain sentences], understood: [what was read] }.
export function parsePrompt(text, ctx = {}) {
    const raw = String(text || '').slice(0, 400);
    let s = ' ' + raw.toLowerCase().replace(/[“”"']/g, '').replace(/[,;!?()]/g, ' ').replace(/\s+/g, ' ') + ' ';
    // (hyphens between a number and a word are spaces: "10-rotor", "twin-turbo", "v-8")
    s = s.replace(/(\w)-(\w)/g, '$1 $2');
    // ("twin screw" names a kind of supercharger, not two of them; a brand of centrifugal one is a supercharger)
    s = s.replace(/\btwin screw\b/g, 'twinscrew').replace(/\b(procharger|vortech|paxton)s?\b/g, 'centrifugal supercharger');
    const d = blankDesign(), notes = [], got = [];
    const has = (re) => re.test(s);
    const find = (re) => { const m = s.match(re); return m; };
    let layout = null, count = NaN, disp = NaN;

    // ---- electric and hybrid
    const ev = has(/\b(electric|ev|battery|e motor|emotor|motors?\b(?! ?oil))/) && !has(/\bhybrid\b/);
    if (has(/\bhybrid\b/)) { d.hybrid = true; got.push('hybrid'); }
    if (ev && !has(/\b(v ?\d+|inline|rotor|rotary|wankel|diesel|cylinder|turbo|supercharg)/)) {
        layout = 'electric';
        let m = find(new RegExp(`\\b${NUM} ?(motor|motors)\\b`));
        let n = m ? numOf(m[1]) : NaN;
        if (!(n > 0)) { m = find(/\b(single|dual|twin|tri|triple|quad) ?motor/); n = m ? numOf(m[1]) : 1; if (!m && has(/\bawd|all wheel/)) n = 2; }
        d.layout = 'electric'; d.fuel = 'electric'; d.motors = clamp(Math.round(n), 1, LIMITS.motors);
        if (n > LIMITS.motors) notes.push(`${n} motors is more than fit round four wheels: built with ${LIMITS.motors}.`);
        got.push(`${d.motors} electric motor${d.motors > 1 ? 's' : ''}`);
        const kwh = find(/(\d+(?:\.\d+)?) ?kwh/);
        d.battery = kwh ? clamp(parseFloat(kwh[1]), 10, 250) : 80 + 10 * d.motors;
    }

    // ---- layout and count
    if (!layout) {
        let m;
        if ((m = find(new RegExp(`\\b${NUM} ?(rotor|rotors)\\b`)))) { layout = 'rotary'; count = numOf(m[1]); }
        else if (has(/\b(rotary|wankel|rotor)\b/)) { layout = 'rotary'; count = NaN; }
        else if ((m = find(/\b([vw]) ?(\d{1,2})\b/))) { layout = m[1] === 'w' ? 'W' : 'V'; count = +m[2]; }
        else if ((m = find(/\b([ih]) ?(\d{1,2})\b/))) { layout = m[1] === 'h' ? 'flat' : 'inline'; count = +m[2]; }
        else if ((m = find(new RegExp(`\\b${NUM} ?(cylinder|cyl|pot|banger)s?\\b`)))) { count = numOf(m[1]); }
        else if ((m = find(new RegExp(`\\b(inline|straight|flat|boxer|radial) ?(\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twelve|sixteen)\\b`)))) { layout = /flat|boxer/.test(m[1]) ? 'flat' : m[1] === 'radial' ? 'radial' : 'inline'; count = numOf(m[2]); }
        if (!layout) {
            if (has(/\b(inline|straight)\b/)) layout = 'inline';
            else if (has(/\b(flat|boxer)\b/)) layout = 'flat';
            else if (has(/\bradial\b/)) layout = 'radial';
            else if (has(/\bv ?(engine|motor)\b|\bvee\b/)) layout = 'V';
        }
        if ((m = find(/\b(single cylinder|one cylinder|thumper)\b/))) { layout = 'single'; count = 1; }
        if (!layout && count === 1) layout = 'single';
    }

    // ---- displacement (litres, cc, cubic inches)
    {
        let m;
        if ((m = find(/(\d+(?:\.\d+)?) ?(l|litre|liter|litres|liters|ltr)\b/))) disp = parseFloat(m[1]);
        else if ((m = find(/(\d{2,5}) ?(cc|cm3)\b/))) disp = parseFloat(m[1]) / 1000;
        else if ((m = find(/(\d{2,4}) ?(ci|cid|cu ?in|cubic inch(?:es)?|cubes)\b/))) disp = parseFloat(m[1]) * 0.016387;
        else if ((m = find(/\b(\d{1,2}\.\d) ?(?=(v|w|i|h|inline|flat|boxer|straight|rotary|twin|turbo|super|diesel|hemi|ecoboost)\b|[vwih]\d)/))) disp = parseFloat(m[1]);
        else if ((m = find(/\b(\d{1,2}\.\d)\b(?! ?(bar|psi|s|sec|seconds|kwh|mpg))/))) { const v = parseFloat(m[1]); if (v >= 0.6 && v <= 16) disp = v; }
        if (disp > 0) got.push(`${r1(disp)} litres`);
    }

    // ---- fuel
    if (layout !== 'electric') {
        if (has(/\b(diesel|tdi|cdi|crdi|oil burner|compression ignition)\b/)) d.fuel = 'diesel';
        else if (has(/\b(e85|ethanol|flex fuel|flexfuel)\b/)) d.fuel = 'e85';
        else if (has(/\b(methanol|alcohol|nitromethane|nitro methane|top fuel)\b/)) d.fuel = 'methanol';
        else if (has(/\b(race fuel|race gas|racing fuel|109|high octane|c16|vp)\b/)) d.fuel = 'race';
        if (d.fuel !== 'petrol') got.push(FUELS[d.fuel].name.toLowerCase());
        if (has(/\bhydrogen\b/)) notes.push('Hydrogen is not modelled: built for race petrol, the nearest the garage stocks.'), d.fuel = 'race';
    }

    // ---- induction
    let nT = 0, nS = 0;
    if (layout !== 'electric') {
        let m;
        const T = '(turbo|turbos|turbocharger|turbochargers|turbocharged|turbo charged|turbo charger|turbo chargers|snail|snails)';
        // (a number right after a layout word is its cylinders: "flat 8 turbo" is one turbo)
        const NOTLAY = '(?<!\\b(?:flat|boxer|inline|straight|radial|cylinder|[vwih]) ?)';
        if ((m = find(new RegExp(`\\b${NOTLAY}${NUM} ?(big |small |large |huge |giant |massive |tiny |little |medium |ball bearing |twin scroll |)${T}\\b`)))) nT = numOf(m[1]);
        else if (has(/\b(biturbo|bi turbo|twin turbocharged|twinturbo)\b/)) nT = 2;
        else if (has(/\b(quad turbo|quadturbo)\b/)) nT = 4;
        else if (has(new RegExp(`\\b${T}\\b`))) nT = 1;
        const B = '(supercharger|superchargers|supercharged|super charger|super chargers|super charged|blower|blowers|blown)';
        if ((m = find(new RegExp(`\\b${NOTLAY}${NUM} ?(roots |twinscrew |screw |centrifugal |big |small |)${B}\\b`)))) nS = numOf(m[1]);
        else if (has(new RegExp(`\\b${B}\\b`))) nS = 1;
        if (has(/\btwin ?charg|compound\b/)) { if (!nT) nT = 1; if (!nS) nS = 1; }
        if (has(/\b(na|n a|naturally aspirated|natural aspiration|no turbo|atmo)\b/)) { nT = 0; nS = 0; d.na = true; got.push('naturally aspirated'); }
        if (has(/\b(tiny|small|little|quick spool|fast spool) (turbo|turbos)/)) d.turboSize = 'small';
        else if (has(/\b(giant|huge|massive|enormous) (turbo|turbos)/)) d.turboSize = 'huge';
        else if (has(/\b(big|large) (turbo|turbos)/)) d.turboSize = 'large';
        if (has(/\bsequential\b/)) d.sequential = true;
        if (has(/\bcentrifugal\b|\bprocharger|\bvortech/)) d.blowerType = 'centrifugal';
        else if (has(/\b(twinscrew|screw|whipple|lysholm)\b/)) d.blowerType = 'screw';
        else if (has(/\b(roots|blower|blown)\b/)) d.blowerType = 'roots';
        if (has(/\bno intercooler|without (an )?intercooler\b/)) d.intercooler = false;
        if (nT > LIMITS.turbos) { notes.push(`${nT} turbos will not fit on any car: built with ${LIMITS.turbos}, the most the garage can plumb in.`); nT = LIMITS.turbos; }
        if (nS > LIMITS.blowers) { notes.push(`${nS} superchargers is more than one crankshaft can drive: built with ${LIMITS.blowers}.`); nS = LIMITS.blowers; }
        nT = Math.max(0, Math.round(nT || 0)); nS = Math.max(0, Math.round(nS || 0));
        d.turbos = nT; d.blowers = nS;
        if (nT) got.push(`${nT} ${TURBO[d.turboSize].name.toLowerCase()} turbo${nT > 1 ? 's' : ''}${d.sequential ? ' (sequential)' : ''}`);
        if (nS) got.push(`${nS} ${BLOWER[d.blowerType].name.toLowerCase()} supercharger${nS > 1 ? 's' : ''}`);
        const bm = find(/(\d+(?:\.\d+)?) ?(bar|psi)\b/);
        if (bm) { d.boost = bm[2] === 'psi' ? parseFloat(bm[1]) * 0.0689 : parseFloat(bm[1]); d.boostAsked = true; got.push(`${r1(d.boost)} bar boost`); }
    }

    // ---- target power and torque, rev limit
    let wantKW = NaN, wantNm = NaN;
    {
        let m;
        if ((m = find(/(\d+(?:\.\d+)?) ?(k)? ?(hp|bhp|whp|horsepower|horses|horse power|ps|cv)\b/))) wantKW = parseFloat(m[1]) * (m[2] ? 1000 : 1) * (m[3] === 'ps' || m[3] === 'cv' ? 0.7355 : 0.7457) * (m[3] === 'whp' ? 1.15 : 1);
        else if ((m = find(/(\d+(?:\.\d+)?) ?(kw|kilowatts?)\b(?! ?h)/))) wantKW = parseFloat(m[1]);
        else if ((m = find(/(\d+(?:\.\d+)?) ?(mw|megawatts?)\b/))) wantKW = parseFloat(m[1]) * 1000;
        if ((m = find(/(\d+(?:\.\d+)?) ?(nm|newton ?metres?|newton ?meters?)\b/))) wantNm = parseFloat(m[1]);
        else if ((m = find(/(\d+(?:\.\d+)?) ?(lb ?ft|ft ?lb|pound ?feet|lbft|ftlb)s?\b/))) wantNm = parseFloat(m[1]) * 1.3558;
        if ((m = find(/(redline|red line|rev limit|revs? to|revving to|rev to|limiter)( at| of)? (\d+(?:\.\d+)?) ?(k\b)?/))) d.redline = parseFloat(m[3]) * (m[4] || parseFloat(m[3]) < 50 ? 1000 : 1);
        else if ((m = find(/(\d+(?:\.\d+)?) ?(k)? ?rpm\b/))) d.redline = parseFloat(m[1]) * (m[2] || parseFloat(m[1]) < 50 ? 1000 : 1);
        if (d.redline) { if (d.redline > LIMITS.redlineMax) { notes.push(`${Math.round(d.redline)} rpm is past what any piston or rotor survives: limited to ${LIMITS.redlineMax}.`); d.redline = LIMITS.redlineMax; } got.push(`rev limit ${Math.round(d.redline)} rpm`); }
        if (wantKW > 0) { wantKW = clamp(wantKW, 20, 15000); got.push(`about ${Math.round(wantKW / 0.7457)} hp wanted`); }
        if (wantNm > 0) got.push(`about ${Math.round(wantNm)} Nm wanted`);
    }

    // ---- extras
    {
        let m;
        if ((m = find(/(\d{2,3}) ?(hp |shot |)(of )?(nitrous|nos|n2o)/)) || (m = find(/(nitrous|nos|n2o)( shot)? (of )?(\d{2,3})/))) {
            const v = parseFloat(m[1]) || parseFloat(m[4]);
            d.nitrous = clamp(v, 25, 500); got.push(`${d.nitrous} hp nitrous`);
        } else if (has(/\b(nitrous|nos|n2o|laughing gas)\b/)) { d.nitrous = 100; got.push('100 hp nitrous'); }
        if (has(/\bair cooled|aircooled\b/)) { d.cooling = 'air'; got.push('air cooled'); }
        if (has(/\b(pushrod|ohv|two valve|2 valve)\b/)) { d.valves = 2; got.push('pushrod, two valves'); }
        if (has(/\b(iron block|cast iron)\b/)) d.block = 'iron';
        if (has(/\b(billet|race block)\b/)) d.block = 'billet';
        if (has(/\b(high revving|screamer|revvy|rev happy)\b/)) d.cam = 0.85;
        else if (has(/\b(torquey|low end|grunt|towing|tow)\b/)) d.cam = 0.2;
        if (d.hybrid) { const hm = find(/(\d+) ?kw (electric )?motor/); d.motorKW = hm ? clamp(+hm[1], 10, 400) : 60; d.motors = 1; d.battery = 4; }
    }
    const want = has(/\b(economical|efficient|economy|eco|frugal|cheap to run|mpg)\b/) ? 'economy' : has(/\b(drift|drifting|sideways)\b/) ? 'drift' : has(/\b(top speed|fastest|vmax|land speed)\b/) ? 'top' : has(/\b(fast|quick|launch|drag race|dragster|acceleration|0 60|0 100)\b/) ? 'accel' : 'balanced';

    // ---- defaults for what was not said
    const said = !!layout || count > 0 || disp > 0 || nT > 0 || nS > 0 || wantKW > 0 || d.fuel !== 'petrol' || d.hybrid || d.nitrous > 0 || want !== 'balanced';
    if (layout !== 'electric') {
        const spec = ctx.spec || null;
        const fuelCylL = d.fuel === 'diesel' ? 0.6 : 0.5;
        if (!layout && !(count > 0) && !(disp > 0)) {
            // nothing about the engine itself: something that suits what was asked and the car
            if (wantKW > 0) { disp = wantKW < 120 ? 2.0 : wantKW < 220 ? 3.0 : wantKW < 400 ? 5.0 : 6.2; }
            else if (want === 'economy') disp = 1.6;
            else if (spec) disp = clamp(spec.torque / (spec.curve === 't' ? 165 : spec.curve === 'd' ? 190 : 100), 1.0, 8.4);
            else disp = 5.0;
            notes.push('No engine was named: chose one that suits the request and the car.');
            got.push('a vague request');
        }
        if (layout === 'rotary') {
            if (!(count > 0)) count = disp > 0 ? Math.max(1, Math.round(disp / 0.654)) : 2;
            if (count > LIMITS.rotors) { notes.push(`${count} rotors would need an eccentric shaft longer than the car is wide: built with ${LIMITS.rotors}.`); count = LIMITS.rotors; }
            d.cyl = Math.max(1, Math.round(count));
            d.disp = disp > 0 ? disp : 0.654 * d.cyl;
            if (d.fuel === 'diesel') { notes.push('A rotary cannot run on diesel (it cannot reach the compression): built for petrol.'); d.fuel = 'petrol'; }
        } else {
            if (!(count > 0)) count = disp > 0 ? (disp <= 1.25 ? 3 : disp <= 2.6 ? 4 : disp <= 3.9 ? 6 : disp <= 7.4 ? 8 : disp <= 8.9 ? 10 : disp <= 13 ? 12 : 16) : layout === 'flat' ? 6 : layout === 'W' ? 16 : layout === 'radial' ? 9 : 8;
            if (count > LIMITS.cyl) { notes.push(`${count} cylinders is past any car engine: built with ${LIMITS.cyl}.`); count = LIMITS.cyl; }
            d.cyl = Math.max(1, Math.round(count));
            if (!layout) layout = d.cyl === 1 ? 'single' : d.cyl <= 4 ? 'inline' : d.cyl === 5 ? 'inline' : d.cyl === 6 ? (want === 'economy' ? 'inline' : 'V') : d.cyl >= 16 ? 'W' : 'V';
            if (layout === 'W' && d.cyl < 8) layout = 'V';
            if (layout === 'flat' && d.cyl % 2) { notes.push('A flat engine needs an even number of cylinders: one added.'); d.cyl++; }
            if ((layout === 'V' || layout === 'W') && d.cyl % 2 && d.cyl > 2) { notes.push('A V engine needs an even number of cylinders: one added.'); d.cyl++; }
            if (layout === 'radial' && d.cyl % 2 === 0) { notes.push('A radial fires best with an odd number of cylinders per row: one added.'); d.cyl++; }
            d.disp = disp > 0 ? disp : fuelCylL * d.cyl;
        }
        d.layout = layout;
        got.unshift(layout === 'rotary' ? `${d.cyl}-rotor` : `${LAYOUTS[layout].toLowerCase()} ${d.cyl}`);
        // displacement per cylinder in what castings can be made
        const per = d.disp / (layout === 'rotary' ? d.cyl * 2 : d.cyl);
        if (per > 2.6) { notes.push(`${r1(d.disp)} litres over ${d.cyl} ${layout === 'rotary' ? 'rotors' : 'cylinders'} is ${r2(per)} L each, bigger than any piston: limited to 2.6 L each.`); d.disp = 2.6 * d.cyl * (layout === 'rotary' ? 2 : 1); }
        if (per < 0.06) { d.disp = 0.06 * d.cyl * (layout === 'rotary' ? 2 : 1); }
        if (d.disp > LIMITS.dispMax) { notes.push(`${r1(d.disp)} litres is a ship's engine: limited to ${LIMITS.dispMax} litres.`); d.disp = LIMITS.dispMax; }
        // a diesel is turbocharged unless asked otherwise (naturally aspirated diesels are slow and rare now)
        if (d.fuel === 'diesel' && !nT && !nS && !d.na) { d.turbos = nT = d.cyl >= 6 ? 2 : 1; d.turboSize = 'small'; notes.push(`A modern diesel is turbocharged: ${nT === 2 ? 'two turbos' : 'a turbo'} fitted (say "naturally aspirated" for none).`); }
        // what was said about induction against the target
        if (d.boost === 0) {
            if (nT || nS) d.boost = d.fuel === 'diesel' ? 1.6 : nT && nS ? 1.4 : nT ? 0.8 : 0.6;
        }
        if (wantKW > 0) {
            // reach the power asked: try the turbo sizes (and more displacement where none was named, or a
            // naturally aspirated engine must grow), each with the boost that makes the power; keep the most reliable
            const goal = wantKW * 1000;
            const est = (dd) => computeEngine(dd, { quick: true });
            let r = est(d);
            if (r.peakPower < goal * 0.97 || (r.peakPower > goal * 1.25 && (d.turbos || d.blowers) && !d.boostAsked)) {
                if (r.peakPower < goal && !nT && !nS && !d.na && goal > r.peakPower * 1.12) {
                    d.turbos = nT = d.cyl >= 6 || (layout === 'rotary' && d.cyl >= 3) ? 2 : 1;
                    notes.push(`To reach ${Math.round(goal / 745.7)} hp the engine needed boost: ${d.turbos === 2 ? 'twin turbos' : 'a turbo'} added.`);
                }
                const boosted = d.turbos || d.blowers;
                const sizes = d.turbos ? ['small', 'medium', 'large', 'huge'] : [d.turboSize];
                const grows = disp > 0 && boosted ? [1] : [1, 1.2, 1.45, 1.75, 2.1, 2.6, 3.2, 4];
                let best = null;
                for (const gk of grows) {
                    const dd = { ...d, disp: Math.min(LIMITS.dispMax, d.disp * gk, 2.6 * d.cyl * (layout === 'rotary' ? 2 : 1)) };
                    for (const sz of sizes) {
                        dd.turboSize = sz;
                        let rr;
                        if (boosted) {
                            let lo = 0, hi = d.boostAsked ? d.boost : LIMITS.boostMax;
                            for (let i = 0; i < 16; i++) { dd.boost = (lo + hi) / 2; rr = est(dd); if (rr.peakPower < goal) lo = dd.boost; else hi = dd.boost; }
                            dd.boost = r2(hi);
                        }
                        rr = est(dd);
                        const ok = rr.peakPower >= goal * 0.97;
                        const score = (ok ? 1000 : 0) + (ok ? rr.reliability - (gk - 1) * 8 + (rr.lag < 0.8 ? 5 : 0) : -Math.abs(rr.peakPower - goal) / 1000);
                        if (!best || score > best.score) best = { score, dd: { ...dd }, rr };
                    }
                    if (best && best.score >= 1000 && gk >= 1.2) break;
                }
                if (best) {
                    if (best.dd.turboSize !== d.turboSize && d.turbos) notes.push(`${TURBO[best.dd.turboSize].name} turbos chosen: the best match of spool and air flow for that power.`);
                    if (best.dd.disp > d.disp * 1.05) notes.push(`Displacement raised to ${r1(best.dd.disp)} litres for the power${boosted ? '' : ' (kept without boost, as asked)'}.`);
                    Object.assign(d, best.dd); r = best.rr;
                }
                if (r.peakPower < goal * 0.9) notes.push(`The closest this layout gets is about ${Math.round(r.peakPower / 745.7)} hp (asked: ${Math.round(goal / 745.7)}).`);
            }
        }
        if ((d.turbos || d.blowers) && d.fuel === 'petrol' && d.boost > 1.4) notes.push('Boost this high on pump petrol knocks: the ECU will pull timing unless you run race fuel, E85 or methanol.');
    } else {
        if (wantKW > 0) d.motorKW = clamp(wantKW / d.motors, 30, 700);
        else d.motorKW = d.motors === 1 ? 200 : d.motors === 2 ? 220 : d.motors <= 4 ? 330 : 300;
        d.redline = 16000;
    }
    if (want === 'economy') { d.cam = Math.min(d.cam, 0.35); d.lambda = 0.98; }
    d.goal = want;
    d.name = nameOf(d);
    if (!said) notes.push('Nothing specific was recognised: here is a balanced engine for this car. Try "twin turbo V8", "3 rotor", "inline 6 diesel 600 hp" ...');
    return { design: d, notes, understood: got, prompt: raw };
}

export function nameOf(d) {
    if (d.layout === 'electric') return `${d.motors === 1 ? 'Single' : d.motors === 2 ? 'Dual' : d.motors === 3 ? 'Tri' : d.motors === 4 ? 'Quad' : d.motors + '-'} motor electric, ${Math.round(d.motorKW * d.motors)} kW`;
    const L = d.layout === 'rotary' ? `${d.cyl}-rotor` : d.layout === 'inline' ? `inline-${d.cyl}` : d.layout === 'flat' ? `flat-${d.cyl}` : d.layout === 'single' ? 'single' : d.layout === 'radial' ? `${d.cyl}-cylinder radial` : `${d.layout}${d.cyl}`;
    const ind = [];
    if (d.turbos) ind.push(d.turbos === 1 ? 'turbo' : d.turbos === 2 ? 'twin-turbo' : d.turbos === 4 ? 'quad-turbo' : `${d.turbos}-turbo`);
    if (d.blowers) ind.push(d.blowers === 1 ? 'supercharged' : `${d.blowers}-supercharger`);
    const fuel = d.fuel === 'petrol' ? '' : ' ' + (d.fuel === 'e85' ? 'E85' : d.fuel === 'race' ? 'race-fuel' : d.fuel);
    return `${r1(d.disp)} L ${ind.join(' ')}${ind.length ? ' ' : ''}${L}${fuel}${d.hybrid ? ' hybrid' : ''}`.replace(/\s+/g, ' ').trim();
}

// ------------------------------------------------------------------ the engineering model
// Geometry from displacement: an over-square petrol engine (bore 1.12 x stroke), an under-square diesel.
export function geometry(d) {
    if (d.layout === 'electric') return { bore: 0, stroke: 0, per: 0 };
    if (d.layout === 'rotary') { const per = d.disp / d.cyl; return { per, bore: 0, stroke: 0, rotorW: 0.08 * Math.cbrt(per / 0.654), rotorR: 0.105 * Math.cbrt(per / 0.654) }; }
    const per = d.disp / d.cyl / 1000;      // m3
    const k = d.fuel === 'diesel' ? 0.9 : 1.12;
    const stroke = Math.cbrt(per / (Math.PI / 4 * k * k));
    return { per: per * 1000, bore: stroke * k, stroke };
}
// The rev limit an engine of this size can safely use (mean piston speed: 21 m/s petrol, 14 diesel).
export function safeRedline(d) {
    if (d.layout === 'electric') return 16000;
    if (d.layout === 'rotary') return Math.round(9000 * Math.pow(0.654 / (d.disp / d.cyl), 0.35) / 100) * 100;
    const g = geometry(d);
    const cps = d.fuel === 'diesel' ? 14 : d.valves === 2 ? 19.5 : 20;
    return Math.round(clamp(cps * 60 / (2 * g.stroke), 2000, 16000) / 100) * 100;
}
export function redlineOf(d) { return d.redline > 0 ? d.redline : safeRedline(d); }
export function idleOf(d) { return d.layout === 'electric' ? 0 : d.fuel === 'diesel' ? 700 : d.layout === 'rotary' ? 900 : d.cyl >= 10 ? 800 : 750 + (d.cam > 0.7 ? 300 : 0); }
// the engine's swept air per crankshaft turn x 2 (a rotary breathes once per shaft turn per chamber volume)
const vdEff = (d) => (d.layout === 'rotary' ? 2 : 1) * d.disp / 1000;

// computeEngine(design, opts) -> result. opts.quick: fewer rpm points (the target search).
export function computeEngine(d0, opts = {}) {
    const d = { ...blankDesign(), ...d0 };
    if (d.layout === 'electric') return computeElectric(d, opts);
    const F = FUELS[d.fuel] || FUELS.petrol;
    const red = redlineOf(d), idle = idleOf(d);
    const safe = safeRedline(d);
    const N = opts.quick ? 14 : 32;
    const vd = vdEff(d);
    const g = geometry(d);
    const boost = clamp(d.boost || 0, 0, LIMITS.boostMax);
    const nT = d.turbos | 0, nS = d.blowers | 0;
    const TS = TURBO[d.turboSize] || TURBO.medium, BS = BLOWER[d.blowerType] || BLOWER.roots;
    const forced = nT + nS > 0 && boost > 0;
    const prTarget = 1 + boost / 1.01325;
    // what the compressors can make at most
    const prMaxT = nT ? TS.pr : 1, prMaxS = nS ? BS.pr : 1;
    const prCap = nT && nS ? prMaxT * prMaxS : Math.max(prMaxT, prMaxS);
    const prGoal = Math.min(prTarget, prCap);
    // volumetric efficiency: cams (0 low-end, 1 high-revving) move where the engine breathes best
    const veMax = (d.layout === 'rotary' ? 0.93 : d.layout === 'radial' ? 0.85 : d.valves === 2 ? 0.92 : 0.98) * (1 + 0.05 * (d.cam - 0.5)) * (d.fuel === 'diesel' ? 0.95 : 1);
    const xp = 0.5 + 0.32 * d.cam, kw = 1.15 + 0.9 * d.cam;
    const VE = (x) => veMax * Math.max(0.42, 1 - kw * (x - xp) * (x - xp));
    // indicated efficiency: fuel, compression (lower with boost), layout
    const lam = clamp(d.lambda || (d.fuel === 'diesel' ? 1.35 : 0.88), F.lam[0], F.lam[1]);
    let etaI = d.fuel === 'diesel' ? 0.47 : d.layout === 'rotary' ? 0.335 : 0.405;
    if (forced && d.fuel !== 'diesel') etaI -= 0.012 + 0.006 * Math.min(boost, 3);      // the compression is lowered for boost
    if (d.layout === 'radial') etaI -= 0.02;
    if (d.cooling === 'air') etaI -= 0.008;
    etaI *= F.etaK;
    if (d.tuned) etaI *= 1 + 0.012 * d.tuned;      // a dyno calibration by the mechanics (the team's tune)
    const fLam = d.fuel === 'diesel' ? 1 : 1.035 - 1.6 * (lam - 0.88) * (lam - 0.88);
    const burnt = Math.min(1, 1 / lam);
    const T1 = T_AMB;
    const icEff = d.intercooler ? 0.78 : 0;
    const out = [];
    let peakP = 0, peakPr = 0, peakT = 0, peakTr = 0, minBsfc = 1e9, knockWorst = 99, egtWorst = 0, spool = 0, heatKW = 0, airPeak = 0, scLossPeak = 0;
    const fiFull = TS.k * (d.sequential ? 0.6 : 1);
    for (let i = 0; i < N; i++) {
        const rpm = idle + (red - idle) * i / (N - 1);
        const x = rpm / red, w = rpm * Math.PI / 30;
        // ---- boost
        let prT = 1, prS = 1;
        if (forced && nT) {
            const fi = (vd * 1000) * (rpm / 1000) / nT;       // exhaust flow per turbo, litres x 1000 rpm
            const sp = smooth((fi - 0.42 * fiFull) / (0.58 * fiFull));
            prT = 1 + (Math.min(prGoal, prMaxT) - 1) * sp;
            if (!spool && sp > 0.9) spool = rpm;
        }
        if (forced && nS) {
            const want = Math.min(prMaxS, nT ? prGoal / Math.max(1, prT) : prGoal);
            prS = BS.pd ? 1 + (want - 1) * Math.min(1, 0.62 + 0.5 * x) : 1 + (want - 1) * Math.min(1, x * x * 1.15);
            if (nT && prT >= prGoal * 0.99) prS = 1;       // the blower is bypassed once the turbos make the boost alone
        }
        let pr = Math.min(prGoal, prT * prS);
        // ---- air: density after the compressors and the intercooler; flow capped by the compressors
        const etaC = nT && !nS ? 0.74 : nS && !nT ? BS.eta : 0.72;
        let T2 = pr > 1.001 ? T1 * (1 + (Math.pow(pr, GAMMA_K) - 1) / etaC) : T1;
        let Tin = T2 - icEff * (T2 - T1) - F.cool * (pr > 1.001 ? 1 : 0.6) + (d.cooling === 'air' ? 6 : 0);
        let rho = P_ATM * pr * (pr > 1.001 ? 0.97 : 0.985) / (R_AIR * Tin);
        let mAir = vd * rpm / 120 * rho * VE(x);
        if (forced) {
            const cap = nT * TS.flow * (prT > 1.05 ? 1 : 0.0) + nS * BS.flow * (prS > 1.01 ? 1 : 0);
            if (cap > 0 && mAir > cap && pr > 1.02) {
                // past what the compressors can move: the boost falls back (they choke)
                const k = cap / mAir;
                pr = Math.max(1, pr * k + (1 - k) * 0.6);
                T2 = T1 * (1 + (Math.pow(pr, GAMMA_K) - 1) / etaC); Tin = T2 - icEff * (T2 - T1) - F.cool;
                rho = P_ATM * pr * 0.97 / (R_AIR * Tin);
                mAir = Math.min(cap * 1.04, vd * rpm / 120 * rho * VE(x));
            }
        }
        const bar = (pr - 1) * 1.01325;
        // ---- knock and timing
        let t = d.timing;
        let margin = 99;
        if (d.fuel !== 'diesel') {
            const need = 84 + 8.2 * bar + 0.1 * (Tin - 300) + 6.5 * t - 16 * Math.max(0, 0.96 - lam) + (g.bore > 0.1 ? 3 : 0) + (d.layout === 'rotary' ? 2 : 0) + 2 * (x > 0.85 ? 1 : 0);
            margin = F.octane - need;
            if (margin < 0) t += margin / 6.5;      // the knock sensors pull timing
        }
        const fT = 1 - 0.05 * (t - 0.3) * (t - 0.3);
        // ---- mean effective pressures
        const imep = etaI * fT * F.lhv * rho * VE(x) * burnt / (F.afr * (d.fuel === 'diesel' ? lam : 1)) * fLam * (mAir < vd * rpm / 120 * rho * VE(x) * 0.999 ? mAir / (vd * rpm / 120 * rho * VE(x)) : 1);
        const N1 = rpm / 1000;
        let fmep = (0.38 + 0.075 * N1 + 0.011 * N1 * N1) * 1e5 * (d.layout === 'rotary' ? 1.18 : 1) * (d.fuel === 'diesel' ? 1.25 : 1) * (d.valves === 2 ? 0.93 : 1) * (1 + 0.004 * Math.max(0, d.cyl - 8));
        fmep += (nT ? 0.12 * bar : 0) * 1e5;       // exhaust back pressure from the turbines
        let tq = (imep - fmep) * vd / (4 * Math.PI);
        // the superchargers' drive
        let scLoss = 0;
        if (nS) {
            const prs = Math.max(1, prS);
            scLoss = mAir * CP * T1 * (Math.pow(prs, GAMMA_K) - 1) / BS.eta + nS * 900 * x;      // W (and the belt and bearings)
            tq -= scLoss / Math.max(w, 1);
        }
        // the rev limit past what the engine was built for: valves float and power falls off
        if (rpm > safe * 1.04) tq *= Math.max(0.6, 1 - (rpm / safe - 1.04) * 1.2);
        tq = Math.max(0, tq);
        const Pe = tq * w;      // the engine's own power (what the fuel makes)
        if (d.hybrid && d.motorKW) tq += Math.min(d.motorKW * 1000 / Math.max(w, 1), d.motorKW * 1000 / (2500 * Math.PI / 30));
        const P = tq * w;
        const fuel = mAir / (F.afr * lam);      // kg/s
        const bsfc = Pe > 1000 ? fuel / (Pe / 1000) * 3.6e6 : 0;      // g/kWh
        const egt = 1050 + 160 * clamp(lam - 0.86, -0.3, 0.4) * (d.fuel === 'diesel' ? 0.3 : 1) - 55 * (t - 0.3) + 35 * bar + 90 * x;
        if (P > peakP) { peakP = P; peakPr = rpm; airPeak = mAir; scLossPeak = scLoss; }
        if (tq > peakT) { peakT = tq; peakTr = rpm; }
        if (bsfc > 0 && bsfc < minBsfc) minBsfc = bsfc;
        if (margin < knockWorst) knockWorst = margin;
        if (egt > egtWorst) egtWorst = egt;
        heatKW = Math.max(heatKW, fuel * F.lhv * 0.3 / 1000);
        out.push({ rpm: Math.round(rpm), tq: r1(tq), kw: r1(P / 1000), hp: Math.round(P / 745.7), boost: r2(bar), ve: r2(VE(x)), bsfc: Math.round(bsfc), knock: r1(margin) });
    }
    // with nitrous: extra power from the shot (cooler, denser charge) above a third of the revs
    const nosW = (d.nitrous || 0) * 745.7;
    const mass = engineMass(d, heatKW);
    const dims = engineDims(d);
    const rel = reliability(d, { peakP, red, safe, knockWorst, egtWorst, heatKW, g, boost: Math.min(boost, (prCap - 1) * 1.01325) });
    const lag = nT && forced ? r2(TS.lag * (0.6 + 0.4 * Math.min(boost, 3)) * (d.sequential ? 0.6 : 1) * Math.max(0.6, Math.sqrt(vd * 1000 / nT / 2.5) ** -0.5)) : 0;
    const res = {
        design: d, name: d.name || nameOf(d), curve: out, redline: Math.round(red), idle, safeRedline: safe,
        peakPower: peakP, peakPowerRpm: Math.round(peakPr), peakTorque: peakT, peakTorqueRpm: Math.round(peakTr),
        hp: Math.round(peakP / 745.7), kw: Math.round(peakP / 1000), nm: Math.round(peakT), nosHp: Math.round((peakP + nosW) / 745.7),
        boostMax: r2(Math.max(...out.map((o) => o.boost))), spoolRpm: spool ? Math.round(spool) : 0, lag,
        bsfcMin: Math.round(minBsfc < 1e8 ? minBsfc : 0), knockMargin: r1(knockWorst), egt: Math.round(egtWorst), heatKW: Math.round(heatKW),
        mass: Math.round(mass), dims, reliability: rel.score, relNotes: rel.notes, kwPerL: r1(peakP / 1000 / (vd * 1000)),
        scLossKW: Math.round(scLossPeak / 1000), airKgS: r2(airPeak), fuel: d.fuel,
        sound: soundOf(d), curveType: d.fuel === 'diesel' ? 'd' : nT || nS ? 't' : 'n',
    };
    res.tradeoffs = tradeoffs(res);
    return res;
}

function computeElectric(d) {
    const n = clamp(d.motors | 0 || 1, 1, LIMITS.motors), kw = (d.motorKW || 200) * n * 1000;
    const battKWh = d.battery || 80;
    const cap = battKWh * 1000 * 10;       // a performance pack gives about ten times its capacity in kW at most
    const P = Math.min(kw, cap);
    const red = 16000, base = red * 0.34;
    const out = [];
    let peakT = 0;
    for (let i = 0; i < 32; i++) {
        const rpm = 300 + (red - 300) * i / 31, w = rpm * Math.PI / 30;
        const tq = Math.min(P / (base * Math.PI / 30), P / w);
        if (tq > peakT) peakT = tq;
        out.push({ rpm: Math.round(rpm), tq: r1(tq), kw: r1(tq * w / 1000), hp: Math.round(tq * w / 745.7), boost: 0, ve: 0, bsfc: 0, knock: 99 });
    }
    const mass = n * (25 + 0.11 * d.motorKW) + battKWh * 6.2 + 30;
    const notes = [];
    if (kw > cap) notes.push(`The ${battKWh} kWh battery can give only ${Math.round(cap / 1000)} kW: the motors are held to that.`);
    let score = 96 - Math.max(0, (P / 1000 - 600) / 30) - (n > 4 ? 6 : 0);
    if (P / 1000 / battKWh > 3.5) { score -= 10; notes.push('The battery runs hot at full power: it is protected after a few hard runs.'); }
    const res = {
        design: d, name: d.name || nameOf(d), curve: out, redline: red, idle: 0, safeRedline: red,
        peakPower: P, peakPowerRpm: Math.round(base), peakTorque: peakT, peakTorqueRpm: 300,
        hp: Math.round(P / 745.7), kw: Math.round(P / 1000), nm: Math.round(peakT), nosHp: Math.round(P / 745.7),
        boostMax: 0, spoolRpm: 0, lag: 0, bsfcMin: 0, knockMargin: 99, egt: 0, heatKW: Math.round(P / 1000 * 0.06),
        mass: Math.round(mass), dims: engineDims(d), reliability: Math.round(clamp(score, 5, 100)), relNotes: notes, kwPerL: 0,
        scLossKW: 0, airKgS: 0, fuel: 'electric', battery: battKWh, sound: soundOf(d), curveType: 'e',
    };
    res.tradeoffs = tradeoffs(res);
    return res;
}

export function engineMass(d, heatKW = 150) {
    if (d.layout === 'electric') return (d.motors || 1) * (25 + 0.11 * (d.motorKW || 200)) + (d.battery || 80) * 6.2 + 30;
    let m;
    const per = d.disp / d.cyl;
    if (d.layout === 'rotary') m = 35 + d.cyl * 24 * Math.pow(per / 0.654, 0.7);
    else {
        const base = d.layout === 'inline' || d.layout === 'single' ? 40 : d.layout === 'V' ? 55 : d.layout === 'flat' ? 52 : d.layout === 'W' ? 75 : 45;
        m = base + d.cyl * 10.5 * Math.pow(per / 0.5, 0.7) * (d.valves === 2 ? 0.88 : 1);
    }
    m *= d.block === 'iron' ? 1.3 : d.block === 'billet' ? 1.1 : 1;
    if (d.fuel === 'diesel') m *= 1.4;
    if (d.cooling === 'air') m *= 0.9;
    m += 30;       // ancillaries: alternator, starter, pumps, manifolds
    const TS = TURBO[d.turboSize] || TURBO.medium, BS = BLOWER[d.blowerType] || BLOWER.roots;
    m += (d.turbos | 0) * (TS.kg + 6) + (d.blowers | 0) * (BS.kg + 4);
    if ((d.turbos || d.blowers) && d.intercooler) m += 10 + 2 * ((d.turbos | 0) + (d.blowers | 0));
    if (d.nitrous) m += 14;
    if (d.hybrid) m += 25 + 0.12 * (d.motorKW || 60) + (d.battery || 4) * 7;
    if (d.cooling !== 'air') m += Math.max(0, heatKW - 150) * 0.03;      // a bigger radiator
    return m;
}

export function engineDims(d) {
    if (d.layout === 'electric') return { L: 0.45, W: 0.4, H: 0.35 };
    const g = geometry(d);
    if (d.layout === 'rotary') {
        const rr = g.rotorR || 0.105;
        return { L: r2(0.16 + d.cyl * (g.rotorW + 0.05)), W: r2(rr * 3.4 + 0.15), H: r2(rr * 3.2 + 0.12) };
    }
    const b = g.bore || 0.09, s = g.stroke || 0.09, pitch = b * 1.22;
    const deck = s * 1.6 + 0.12, head = 0.2;
    if (d.layout === 'inline' || d.layout === 'single') return { L: r2(pitch * d.cyl + 0.26), W: r2(0.55 + b), H: r2(deck + head + s * 0.9 + 0.1) };
    if (d.layout === 'V') return { L: r2(pitch * Math.ceil(d.cyl / 2) + 0.3), W: r2(2 * (deck + head) * Math.sin(Math.PI / 4) + 0.25), H: r2(deck * 0.75 + head + s + 0.12) };
    if (d.layout === 'W') return { L: r2(pitch * Math.ceil(d.cyl / 4) * 1.15 + 0.3), W: r2(2 * (deck + head) * 0.85 + 0.3), H: r2(deck * 0.75 + head + s + 0.15) };
    if (d.layout === 'flat') return { L: r2(pitch * Math.ceil(d.cyl / 2) + 0.3), W: r2(2 * (deck + head) + 0.1), H: r2(b * 2 + 0.25) };
    if (d.layout === 'radial') { const R = deck + head + 0.1; return { L: r2(0.35 + 0.25 * Math.ceil(d.cyl / 9)), W: r2(2 * R), H: r2(2 * R) }; }
    return { L: 0.7, W: 0.6, H: 0.6 };
}

function reliability(d, k) {
    let s = 100;
    const notes = [];
    const vd = vdEff(d) * 1000;
    const spec = k.peakP / 1000 / vd;      // kW per litre swept
    const norm = d.fuel === 'diesel' ? 70 : d.fuel === 'methanol' ? 130 : d.fuel === 'e85' ? 115 : 100;
    if (spec > norm) { const p = (spec - norm) / 3.2; s -= p; if (p > 8) notes.push(`${Math.round(spec)} kW a litre is a lot to ask of the pistons and bearings.`); }
    const red = k.red;
    if (red > k.safe * 1.02) { const p = (red / k.safe - 1) * 120; s -= p; notes.push(`The rev limit (${Math.round(red)} rpm) is past the safe ${Math.round(k.safe)} rpm for this stroke: valve float, bearing wear.`); }
    if (k.boost > 1.4) s -= (k.boost - 1.4) * 9;
    if (k.knockWorst < 0) { s -= Math.min(30, -k.knockWorst * 3.5); notes.push('It knocks at full boost: the timing is pulled back and the pistons take a beating. Richer mixture, less boost, less timing or better fuel.'); }
    if (k.egtWorst > 1230) { s -= (k.egtWorst - 1230) / 7; notes.push(`Exhaust gas reaches ${Math.round(k.egtWorst - 273)} °C: turbos and valves glow. A richer mixture cools it.`); }
    const nT = d.turbos | 0, nS = d.blowers | 0;
    if (nT > 2) { s -= (nT - 2) * 2.5; notes.push(`${nT} turbos means ${nT} sets of oil and water lines to leak.`); }
    if (nS) s -= nS * 3 + (nS > 1 ? 4 : 0);
    if (nT && nS) { s -= 4; notes.push('Turbos and superchargers together (compound charging) need careful bypass valves: more to go wrong.'); }
    if (d.layout === 'rotary') { s -= 6 + Math.max(0, d.cyl - 3) * 3.2; if (d.cyl > 4) notes.push(`A ${d.cyl}-rotor eccentric shaft twists along its length: the far rotors run out of time with the near ones. Apex seals wear quickly.`); }
    else if (d.cyl > 12) { s -= (d.cyl - 12) * 1.5; }
    if (d.cooling === 'air' && k.peakP > 150000) { s -= Math.min(20, (k.peakP - 150000) / 12000); notes.push('Air cooling struggles past about 200 hp: the cylinder heads run hot.'); }
    if (k.heatKW > 450) { s -= Math.min(15, (k.heatKW - 450) / 40); notes.push(`About ${Math.round(k.heatKW)} kW of heat goes into the cooling at full power: it needs the race radiator.`); }
    if (d.nitrous > 150) s -= (d.nitrous - 150) / 25;
    if (d.tuned) s += 4 * d.tuned;
    return { score: Math.round(clamp(s, 5, 100)), notes };
}

// What the engine sounds like, for the engine sound (audio/engine.js): a kind and its numbers.
export function soundOf(d) {
    if (d.layout === 'electric') return { type: 'electric', cyl: 0, fire: 0, turbos: 0, blowers: 0 };
    let type;
    if (d.layout === 'rotary') type = 'rotary';
    else if (d.fuel === 'diesel') type = 'diesel';
    else if (d.layout === 'flat') type = d.cyl <= 4 ? 'flat4' : 'flat6';
    else if (d.layout === 'radial') type = 'radial';
    else if (d.layout === 'single') type = 'single';
    else if (d.cyl <= 3) type = 'inline3';
    else if (d.cyl === 4) type = 'inline4';
    else if (d.cyl === 5) type = 'inline5';
    else if (d.cyl === 6) type = d.layout === 'inline' ? 'inline6' : 'v6';
    else if (d.cyl === 8) type = 'v8';
    else if (d.cyl === 10) type = 'v10';
    else if (d.cyl === 12) type = 'v12';
    else type = d.cyl > 12 ? 'w16' : 'v8';
    // firing pulses a second per rpm: one a rotor per shaft turn; one a cylinder every two turns
    const fire = d.layout === 'rotary' ? d.cyl / 60 : d.cyl / 120;
    return { type, cyl: d.cyl, fire: +fire.toFixed(4), turbos: d.turbos | 0, blowers: d.blowers | 0, blower: d.blowers ? d.blowerType : null, uneven: d.layout === 'flat' && d.cyl === 4 || (d.layout === 'V' && d.cyl === 8 && d.valves === 2) };
}

// The trade-offs in plain words (heat, weight, packaging, lag, reliability).
function tradeoffs(r) {
    const d = r.design, t = [];
    if (r.lag > 0.6) t.push(`Turbo lag: about ${r.lag} s from pressing the throttle to full boost${r.spoolRpm ? `, and full boost only from ${r.spoolRpm} rpm` : ''}.`);
    else if (r.spoolRpm) t.push(`Full boost from ${r.spoolRpm} rpm.`);
    if (r.scLossKW > 20) t.push(`The supercharger${(d.blowers | 0) > 1 ? 's take' : ' takes'} ${r.scLossKW} kW off the crankshaft to drive ${(d.blowers | 0) > 1 ? 'them' : 'it'}.`);
    if (r.mass > 320) t.push(`It weighs ${r.mass} kg: the car carries that over its front (or middle) and turns in more slowly.`);
    if (r.dims.L > 1.0) t.push(`It is ${r.dims.L} m long: it will not fit under a normal bonnet; the garage cuts the bay and it sticks out.`);
    if (r.heatKW > 350) t.push(`It puts ${r.heatKW} kW of heat into the radiator at full power.`);
    if (r.reliability < 40) t.push(`Reliability ${r.reliability}/100: expect it to break if you hold it at full power for long.`);
    else if (r.reliability < 65) t.push(`Reliability ${r.reliability}/100: strong for a while, then it needs rebuilding.`);
    for (const n of r.relNotes) if (!t.includes(n)) t.push(n);
    return t;
}

// A car's own engine as a design (what it came with): from its power, torque and curve.
export function stockDesign(spec) {
    const d = blankDesign();
    if (!spec) return d;
    if (spec.curve === 'e') { d.layout = 'electric'; d.fuel = 'electric'; d.motors = spec.drive === 'A' ? 2 : 1; d.motorKW = Math.round(spec.power / 1000 / d.motors); d.battery = 75; d.redline = 16000; d.name = nameOf(d); return d; }
    if (spec.curve === 'd') d.fuel = 'diesel';
    const perL = spec.curve === 't' ? 165 : spec.curve === 'd' ? 190 : 102;
    d.disp = clamp(Math.round(spec.torque / perL * 10) / 10, 0.8, 8.4);
    d.cyl = d.disp <= 1.25 ? 3 : d.disp <= 2.6 ? 4 : d.disp <= 3.9 ? 6 : d.disp <= 7.4 ? 8 : d.disp <= 8.9 ? 10 : 12;
    d.layout = d.cyl <= 4 ? 'inline' : d.cyl === 6 && spec.drive !== 'F' ? 'inline' : 'V';
    if (spec.curve === 't' || spec.curve === 'd') { d.turbos = d.cyl >= 6 ? 2 : 1; d.turboSize = 'small'; }
    d.redline = spec.redline || 0;
    d.lambda = d.fuel === 'diesel' ? 1.35 : 0.88;
    // boost (or cams) set so it makes the car's own power
    if (d.turbos) {
        let lo = 0.2, hi = 2.2;
        for (let i = 0; i < 16; i++) { d.boost = (lo + hi) / 2; const r = computeEngine(d, { quick: true }); if (r.peakPower < spec.power) lo = d.boost; else hi = d.boost; }
        d.boost = r2(hi);
    } else {
        let lo = 0, hi = 1;
        for (let i = 0; i < 12; i++) { d.cam = (lo + hi) / 2; const r = computeEngine(d, { quick: true }); if (r.peakPower < spec.power) lo = d.cam; else hi = d.cam; }
        d.cam = r2(hi);
    }
    d.name = nameOf(d) + ' (factory)';
    d.stock = true;
    return d;
}

// ------------------------------------------------------------------ sharing
// A design as a short text: "SBS1-" and base 36 fields joined by dots, with a two-letter check.
const LAY = ['inline', 'V', 'flat', 'W', 'rotary', 'radial', 'single', 'electric'];
const FU = ['petrol', 'race', 'e85', 'methanol', 'diesel', 'electric'];
const TSZ = ['small', 'medium', 'large', 'huge'], BLT = ['roots', 'screw', 'centrifugal'];
const b36 = (n) => Math.max(0, Math.round(n)).toString(36);
function check(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1296; return h.toString(36).padStart(2, '0'); }
export function encodeDesign(d) {
    const f = [LAY.indexOf(d.layout), d.cyl, d.disp * 100, FU.indexOf(d.fuel), d.turbos | 0, TSZ.indexOf(d.turboSize), d.blowers | 0, BLT.indexOf(d.blowerType),
        (d.boost || 0) * 100, d.redline || 0, (d.cam ?? 0.5) * 100, ((d.timing ?? 0.3) + 1) * 100, (d.lambda || 0.88) * 100, d.nitrous || 0,
        d.motors || 0, d.motorKW || 0, d.battery || 0, (d.hybrid ? 1 : 0) | (d.intercooler ? 2 : 0) | (d.sequential ? 4 : 0) | (d.cooling === 'air' ? 8 : 0) | (d.valves === 2 ? 16 : 0) | (d.block === 'iron' ? 32 : d.block === 'billet' ? 64 : 0), d.tuned || 0];
    const body = f.map(b36).join('.');
    return `SBS1-${body}-${check(body)}`;
}
export function decodeDesign(code) {
    const m = String(code || '').trim().match(/^SBS1-([0-9a-z.]+)-([0-9a-z]{2})$/i);
    if (!m) return null;
    const body = m[1].toLowerCase();
    if (check(body) !== m[2].toLowerCase()) return null;
    const f = body.split('.').map((x) => parseInt(x, 36));
    if (f.length < 19 || f.some((x) => !Number.isFinite(x))) return null;
    const d = blankDesign();
    d.layout = LAY[f[0]] || 'V'; d.cyl = clamp(f[1], 1, LIMITS.cyl); d.disp = clamp(f[2] / 100, 0.05, LIMITS.dispMax); d.fuel = FU[f[3]] || 'petrol';
    d.turbos = clamp(f[4], 0, LIMITS.turbos); d.turboSize = TSZ[f[5]] || 'medium'; d.blowers = clamp(f[6], 0, LIMITS.blowers); d.blowerType = BLT[f[7]] || 'roots';
    d.boost = clamp(f[8] / 100, 0, LIMITS.boostMax); d.redline = clamp(f[9], 0, LIMITS.redlineMax); d.cam = clamp(f[10] / 100, 0, 1); d.timing = clamp(f[11] / 100 - 1, -1, 1);
    d.lambda = clamp(f[12] / 100, 0.7, 2); d.nitrous = clamp(f[13], 0, 500); d.motors = clamp(f[14], 0, LIMITS.motors); d.motorKW = clamp(f[15], 0, 800); d.battery = clamp(f[16], 0, 250);
    const fl = f[17];
    d.hybrid = !!(fl & 1); d.intercooler = !!(fl & 2); d.sequential = !!(fl & 4); d.cooling = fl & 8 ? 'air' : 'water'; d.valves = fl & 16 ? 2 : 4; d.block = fl & 32 ? 'iron' : fl & 64 ? 'billet' : 'alloy';
    d.tuned = clamp(f[18] || 0, 0, 3);
    if (d.layout === 'rotary') d.cyl = Math.min(d.cyl, LIMITS.rotors);
    d.name = nameOf(d);
    return d;
}

// Clean a design that came from a save or a pasted code (any field missing or out of range is made sane).
export function cleanDesign(x) {
    if (!x || typeof x !== 'object') return null;
    const code = (() => { try { return encodeDesign({ ...blankDesign(), ...x }); } catch (e) { return null; } })();
    const d = code ? decodeDesign(code) : null;
    if (!d) return null;
    if (typeof x.name === 'string' && x.name.trim()) d.name = x.name.replace(/[<>&"]/g, '').slice(0, 48);
    if (x.stock) d.stock = true;
    return d;
}
