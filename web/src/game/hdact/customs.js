// sbs-hd-activities: the car customisation shop grows.
//
// Two more tabs at every body shop (bodyshop.js `ext`), in the same screen, with the same
// try-on, cart, Before / after and Buy as the rest, and the same turntable camera:
//
//   Performance       engine, turbo, brakes, tyres, suspension (the car's own tune: they
//                     change the vehicle physics' numbers through Car.applyTune, exactly as
//                     the tuning garage does) and nitrous (a bottle of boost, below). The
//                     numbers before and after are shown (power, top speed, 0-100 km/h,
//                     braking, grip). A part won on the street-racing ladder fits the next
//                     level of its line for nothing.
//   Wheels and tint   the rim design, its colour, window tint
//
// What is bought is the car's tune, rim, rimColor and tint in game.carConfig (and so in the
// save, the property garages and the tuning garage's list of cars, per car).
//
// Nitrous: with a bottle fitted, hold Shift (gamepad: L3) with the throttle down: for as
// long as the bottle lasts, the engine makes 45 % more power and the car is pushed on by
// 3.5 m/s2 more. The bottle fills again slowly while it is not used (fully at a body shop).
// The HUD shows a gauge under the speedometer. Nothing is made in a frame: the gauge's width
// is written only when it changes by a percent.

import * as THREE from 'three';
import { SPECS } from '../../vehicles/carmodels.js';
import { RIMS } from '../../vehicles/carmodels.js';
import { RIM_NAMES } from '../../vehicles/wheels.js';
import { usd } from '../prices.js';

// (round 31: 2026 dollars, prices.js) the body shop's parts, rims and tint: the garage factor (tuning)
const T = (v) => usd('tuning', v);

const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const _f = new THREE.Vector3();

// The performance lines: car.tune keys, the level names and what each level costs.
export const PERF = [
    { key: 'engine', name: 'Engine', levels: ['Stock', 'Stage 1: tune and exhaust', 'Stage 2: cams and intake', 'Stage 3: forged internals'], prices: [0, 1500, 3500, 7000].map(T) },
    { key: 'turbo', name: 'Turbo', levels: ['None', 'Small single turbo', 'Twin turbos', 'Big single turbo'], prices: [0, 2500, 5000, 9000].map(T) },
    { key: 'brakes', name: 'Brakes', levels: ['Stock', 'Big brake kit', 'Carbon-ceramic'], prices: [0, 1200, 2500].map(T) },
    { key: 'tyres', name: 'Tyres', levels: ['Stock', 'Sport tyres', 'Semi-slicks'], prices: [0, 800, 1600].map(T) },
    { key: 'suspension', name: 'Suspension', levels: ['Stock', 'Sport springs', 'Coilovers', 'Race suspension'], prices: [0, 1000, 1800, 2400].map(T) },
    { key: 'nitrous', name: 'Nitrous', levels: ['None', 'Small bottle (6 s of boost)', 'Twin bottles (9 s)', 'Race kit (12 s)'], prices: [0, 3000, 6000, 10000].map(T) },
];
const PERF_BY = Object.fromEntries(PERF.map((p) => [p.key, p]));
export const NOS = { secs: [0, 6, 9, 12], power: 1.45, push: 3.5, refill: 1 / 8 };
export const RIM_PRICE = Object.fromEntries(Object.entries({ five: 400, five2: 1100, six: 500, seven: 600, ten: 800, multi: 950, mesh: 900, turbine: 1000, blade: 1200, dish: 700, tele: 650, minilite: 450, wire: 850, aero: 500, steel: 300, steelie: 150, cap: 100, truck: 350 }).map(([k, v]) => [k, T(v)]));
export const RIM_COLORS = [[0xc8ccd0, 'Silver'], [0x1a1a1a, 'Black'], [0xc9a13a, 'Gold'], [0xf2f2f2, 'White'], [0x4a4e54, 'Gunmetal'], [0xc8102e, 'Red'], [0x00abeb, 'Sky blue'], [0xffc837, 'Yellow']];
export const RIM_COLOR_PRICE = T(150);
export const TINTS = [[0.05, 'None', 0], [0.35, 'Light', T(100)], [0.65, 'Dark', T(200)], [0.9, 'Limo', T(300)]];

// What a model makes with a tune (the sums of Car.applyTune and the tuning garage's read-out).
export function perfNumbers(kind, tune) {
    const S = SPECS[kind];
    if (!S) return null;
    const t = tune || {};
    const power = S.power * (1 + 0.12 * (t.engine || 0) + 0.15 * (t.turbo || 0) + 0.13 * (t.super || 0));
    const mass = S.mass * (1 + 0.06 * (t.armour || 0));
    const grip = S.grip * (1 + 0.06 * (t.tyres || 0));
    const brake = S.brake * (1 + 0.12 * (t.brakes || 0));
    const top = Math.cbrt(power / (S.drag || 0.8)) * 3.6;
    const accel = Math.min(power / Math.max(1, mass) / 12, grip * 9.81 * 1.05 * 0.9);
    return { hp: Math.round(power / 745.7), top: Math.round(top), t100: +(27.8 / Math.max(2, accel * 0.82)).toFixed(1), grip: Math.round(grip * 100) / 100, brake: Math.round(brake), stiff: +(1 + 0.15 * (t.suspension || 0)).toFixed(2) };
}

export class Customs {
    constructor(hub) {
        this.hub = hub; this.game = hub.game;
        this.tab = { tab: 'perf', name: 'Performance', page: (s) => this.pagePerf(s), capture: (car, base) => this.capture(car, base), cart: (b, d) => this.cartPerf(b, d), owns: (k) => k.startsWith('perf.'), get: (k, st) => (st.perf ? st.perf[k.slice(5)] : 0) || 0, put: (k, raw, d) => { d.perf[k.slice(5)] = Number(raw) || 0; }, apply: (car, st) => this.applyPerf(car, st), buy: (car, d, cfg) => this.buyPerf(car, d, cfg), focus: () => 'front' };
        this.tab2 = { tab: 'wheels', name: 'Wheels and tint', page: (s) => this.pageWheels(s), capture: () => {}, cart: (b, d) => this.cartWheels(b, d), owns: (k) => k.startsWith('wh.'), get: (k, st) => (st.wh ? st.wh[k.slice(3)] : null), put: (k, raw, d) => { const f = k.slice(3); d.wh[f] = f === 'rim' ? String(raw) : Number(raw); }, apply: (car, st) => this.applyWheels(car, st), buy: (car, d, cfg) => this.buyWheels(car, d, cfg), focus: () => 'side' };
        const B = this.game.bodyshop;
        if (B && B.ext) { B.ext.push(this.tab, this.tab2); this.wrapShop(B); }
        this.nosT = 0; this.nosOn = false; this.gaugeK = -1; this.gaugeShown = false; this.boostCar = null;
        this.buildGauge();
    }

    // ------------------------------------------------------------------ the shop's tabs
    capture(car, base) {
        base.perf = {};
        for (const p of PERF) base.perf[p.key] = (car.tune && car.tune[p.key]) || 0;
        base.wh = { rim: car.rim || 'five', rimColor: car.rimColor ?? 0xc8ccd0, tint: Math.round((car.material.userData.uTint ? car.material.userData.uTint.value : 0.3) * 100) / 100 };
    }
    price(key, from, to) {
        const p = PERF_BY[key];
        if (!(to > from)) return 0;
        // (a part won on the ladder fits the next level for nothing)
        if (to === from + 1 && (this.hub.st.parts[key] || 0) > 0) return 0;
        return p.prices[to];
    }
    cartPerf(b, d) {
        const out = [];
        if (!b.perf || !d.perf) return out;
        for (const p of PERF) {
            const a = b.perf[p.key] || 0, z = d.perf[p.key] || 0;
            if (a === z) continue;
            const free = z === a + 1 && (this.hub.st.parts[p.key] || 0) > 0;
            out.push([`perf.${p.key}`, `${p.name}: ${p.levels[z]}${z < a ? ' (taken out)' : free ? ' (your part)' : ''}`, this.price(p.key, a, z)]);
        }
        return out;
    }
    cartWheels(b, d) {
        const out = [];
        if (!b.wh || !d.wh) return out;
        if (d.wh.rim !== b.wh.rim) out.push(['wh.rim', `Rims: ${RIM_NAMES[d.wh.rim] || d.wh.rim}`, RIM_PRICE[d.wh.rim] || T(500)]);
        if (d.wh.rimColor !== b.wh.rimColor) out.push(['wh.rimColor', 'Rim colour', RIM_COLOR_PRICE]);
        if (Math.abs(d.wh.tint - b.wh.tint) > 0.001) { const t = TINTS.find((x) => Math.abs(x[0] - d.wh.tint) < 0.01); out.push(['wh.tint', `Window tint: ${t ? t[1].toLowerCase() : 'custom'}`, t ? t[2] : T(100)]); }
        return out;
    }
    applyPerf(car, st) {
        if (!st.perf || !car.tune) return;
        let ch = false;
        for (const p of PERF) { const v = st.perf[p.key] || 0; if ((car.tune[p.key] || 0) !== v) { car.tune[p.key] = v; ch = true; } }
        if (!ch) return;
        // (the driver's skill sits on top of grip and brakes, roster.js skillBase: kept on top of the new numbers)
        const sb = car.skillBase, kg = sb && sb.grip ? car.spec.grip / sb.grip : 1, kb = sb && sb.brake ? car.spec.brake / sb.brake : 1;
        car.applyTune();
        if (sb) { sb.grip = car.spec.grip; sb.brake = car.spec.brake; car.spec.grip *= kg; car.spec.brake *= kb; }
    }
    applyWheels(car, st) {
        if (!st.wh) return;
        if (st.wh.rim !== car.rim || st.wh.rimColor !== car.rimColor) car.setRims(st.wh.rim, st.wh.rimColor);
        if (car.material.userData.uTint) car.material.userData.uTint.value = st.wh.tint;
    }
    buyPerf(car, d, cfg) {
        const b = this.game.bodyshop.base, parts = this.hub.st.parts;
        for (const p of PERF) {
            const a = (b.perf && b.perf[p.key]) || 0, z = d.perf[p.key] || 0;
            if (z === a + 1 && (parts[p.key] || 0) > 0) { parts[p.key]--; this.hub.st.partsFitted++; }
            if (z > a) this.hub.st.upgrades++;
        }
        this.applyPerf(car, d);
        cfg.tune = { ...(cfg.tune || {}), ...car.tune };
        if ((car.tune.nitrous || 0) > 0) { car.nos = NOS.secs[car.tune.nitrous]; this.hub.st.nitrousFitted = 1; }
    }
    buyWheels(car, d, cfg) {
        this.applyWheels(car, d);
        cfg.rim = car.rim; cfg.rimColor = car.rimColor; cfg.tint = d.wh.tint;
    }
    // (the shop's screen opens with a full bottle)
    wrapShop(B) {
        const open = B.open.bind(B), self = this;
        B.open = (shop, mode) => { const r = open(shop, mode); const car = B.car; if (car && car.tune && car.tune.nitrous) car.nos = NOS.secs[car.tune.nitrous]; void self; return r; };
    }
    pagePerf(shop) {
        const car = shop.car, d = shop.draft, b = shop.base, parts = this.hub.st.parts;
        const now = perfNumbers(car.kind, { ...car.tune, ...b.perf }), then = perfNumbers(car.kind, { ...car.tune, ...d.perf });
        let h = '';
        if (now && then) {
            const cell = (name, a, z, unit, better) => `<span class="chip">${name} <b>${a}${unit}</b>${a !== z ? ` &rarr; <b class="${(better ? z > a : z < a) ? 'good' : 'bad'}">${z}${unit}</b>` : ''}</span>`;
            h += `<div class="group"><h3>${esc(car.name)} <small>now &rarr; with this order</small></h3><div class="opts">${cell('Power', now.hp, then.hp, ' hp', true)}${cell('Top speed', now.top, then.top, ' km/h', true)}${cell('0-100 km/h', now.t100, then.t100, ' s', false)}${cell('Grip', now.grip, then.grip, '', true)}${cell('Brakes', now.brake, then.brake, '', true)}${cell('Springs', now.stiff, then.stiff, 'x', true)}</div></div>`;
        }
        const have = PERF.filter((p) => (parts[p.key] || 0) > 0).map((p) => `${p.name} x${parts[p.key]}`);
        if (have.length) h += `<p class="note good">Parts from the street races, fitted free: ${esc(have.join(', '))}</p>`;
        for (const p of PERF) {
            const a = (b.perf && b.perf[p.key]) || 0;
            let opts = '';
            p.levels.forEach((lv, i) => { opts += shop.opt(`perf.${p.key}`, i, esc(lv), this.price(p.key, a, i)); });
            h += shop.group(p.name, `<div class="opts">${opts}</div>`, p.key === 'nitrous' ? 'hold Shift (pad: L3) with the throttle down' : '');
        }
        return h;
    }
    pageWheels(shop) {
        let rims = '';
        for (const r of RIMS) rims += shop.opt('wh.rim', r, esc(RIM_NAMES[r] || r), RIM_PRICE[r] || 500);
        let cols = '<div class="opts swatches">';
        const cur = shop.draft.wh ? shop.draft.wh.rimColor : null;
        for (const [c, n] of RIM_COLORS) cols += `<button data-do="set" data-k="wh.rimColor" data-v="${c}" class="swatch ${cur === c ? 'on' : ''}" style="background:${hex(c)}" title="${n}" aria-label="rim colour ${n}"></button>`;
        cols += '</div>';
        let tint = '';
        for (const [v, n, p] of TINTS) tint += shop.opt('wh.tint', v, n, p);
        return shop.group('Rims', `<div class="opts">${rims}</div>`) + shop.group('Rim colour', cols) + shop.group('Window tint', `<div class="opts">${tint}</div>`);
    }

    // ------------------------------------------------------------------ nitrous in play
    buildGauge() {
        if (typeof document === 'undefined') return;
        const host = document.getElementById('vehicle');
        if (!host) return;
        const el = document.createElement('div');
        el.id = 'nosgauge'; el.className = 'nosgauge hidden';
        el.innerHTML = '<span>N<sub>2</sub>O</span><i><b></b></i>';
        host.appendChild(el);
        this.gauge = el; this.gaugeBar = el.querySelector('b');
    }
    showGauge(on) { if (this.gauge && on !== this.gaugeShown) { this.gaugeShown = on; this.gauge.classList.toggle('hidden', !on); } }
    update(dt) {
        const g = this.game, v = g.vehicle;
        const lv = g.mode === 'drive' && v && v.type === 'car' && v.tune ? v.tune.nitrous | 0 : 0;
        if (!lv || g.state !== 'playing') { this.stop(); this.showGauge(false); return; }
        const max = NOS.secs[lv];
        if (!(v.nos >= 0)) v.nos = max;
        const inp = g.input, st = inp.state;
        const want = (st.run > 0.5 || (inp.padRaw && inp.padRaw.buttons[10] > 0.5)) && st.throttle > 0.1 && v.nos > 0.05 && !(g.phone && g.phone.isOpen);
        if (want) {
            if (!this.nosOn) this.begin(v);
            v.nos = Math.max(0, v.nos - dt);
            this.hub.st.nosSecs += dt;
            // the push: along the car's nose, on the ground only
            if (v.groundedCount > 1) { v.forward(_f); v.vel.addScaledVector(_f, NOS.push * dt); }
        } else {
            this.stop();
            v.nos = Math.min(max, v.nos + dt * NOS.refill);
        }
        this.showGauge(true);
        const k = Math.round((v.nos / max) * 100);
        if (k !== this.gaugeK) { this.gaugeK = k; this.gaugeBar.style.width = `${k}%`; this.gauge.classList.toggle('on', this.nosOn); }
        else if (this.gauge.classList.contains('on') !== this.nosOn) this.gauge.classList.toggle('on', this.nosOn);
    }
    begin(v) {
        this.nosOn = true; this.boostCar = v;
        this.p0 = v.spec.power; this.q0 = v.spec.torque;
        const k = v.nosK > 1 ? v.nosK : NOS.power;      // (round 30: the garage's nitrous jets set the shot)
        v.spec.power = this.p0 * k; v.spec.torque = this.q0 * k;
        this.hub.st.nosUses++;
    }
    stop() {
        if (!this.nosOn) return;
        const v = this.boostCar;
        this.nosOn = false; this.boostCar = null;
        if (v && v.spec) { v.spec.power = this.p0; v.spec.torque = this.q0; }
    }
}

export const CUSTOMS_CSS = `
#nosgauge { display: flex; align-items: center; gap: 0.4rem; font: 700 0.75rem/1 system-ui, sans-serif; color: #ffc837; margin-top: 0.2rem; }
#nosgauge.hidden { display: none; }
#nosgauge i { display: block; width: 7rem; height: 0.5rem; border-radius: 0.25rem; background: rgba(5, 26, 83, 0.75); overflow: hidden; border: 1px solid rgba(0, 171, 235, 0.6); }
#nosgauge b { display: block; height: 100%; width: 100%; background: linear-gradient(90deg, #00abeb, #7fe3ff); }
#nosgauge.on b { background: linear-gradient(90deg, #ffc837, #fff1b8); }
#nosgauge.on span { color: #fff1b8; }
`;
