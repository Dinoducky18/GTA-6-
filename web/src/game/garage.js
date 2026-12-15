// The tuning garage: paint and finish, rims (lettered with real wheel makers), window
// tint, engine, turbo and supercharger stages that change the car's numbers, brakes,
// tyres, suspension, armour, repairs, and a showroom to swap cars. A purchase only goes
// through if the money covers it.

import * as THREE from 'three';
import { PARTS, CAR_MODELS } from '../data/brands.js';
import { RIMS, SPECS, modelName } from '../vehicles/carmodels.js';
import { RIM_NAMES } from '../vehicles/wheels.js';
import { setFinish, FINISHES } from '../vehicles/carmaterial.js';
import { showroomExtras } from '../vehicles/carprofiles.js';
import { usd, carUsd, money as cash } from './prices.js';

// (round 31: 2026 dollars, prices.js) paint, finishes, rims, tint, the upgrades and repairs: the garage's old figures x 'tuning';
// the showroom's cars at their 2026 prices (carUsd)
const $t = (v) => usd('tuning', v);
const $map = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, $t(v)]));
const PAINT_PRICE = $t(200), RIMCOL_PRICE = $t(150), REPAIR_FULL = $t(1200);
const PAINTS = [0xc8102e, 0x0f3a8a, 0x111111, 0xf4f4f4, 0x9aa3ad, 0xffc837, 0x00abeb, 0x1f7a3a, 0xff6a13, 0x6a1b9a, 0x051a53, 0x8b5a2b];
const FIN_PRICE = $map({ gloss: 0, metallic: 300, pearl: 600, matte: 500, satin: 550, chrome: 2500, carbon: 3000, candy: 1400, metalflake: 1800 });      // (round 19: candy and metal-flake finishes)
const RIM_MAKER = { five: 'Enkei', five2: 'Vossen', six: 'Method', seven: 'OZ', ten: 'Enkei', multi: 'Vossen', mesh: 'BBS', turbine: 'HRE', blade: 'Volk Racing', dish: 'Work', tele: 'OZ', minilite: 'Minilite', wire: 'Dayton', aero: 'Vossen', steel: 'Enkei', steelie: 'Method', cap: 'Enkei', truck: 'Alcoa' };
const RIM_PRICE = $map({ five: 400, five2: 1100, six: 500, seven: 600, ten: 800, multi: 950, mesh: 900, turbine: 1000, blade: 1200, dish: 700, tele: 650, minilite: 450, wire: 850, aero: 500, steel: 300, steelie: 150, cap: 100, truck: 350 });
const RIM_COLORS = [[0xc8ccd0, 'silver'], [0x1a1a1a, 'black'], [0xc9a13a, 'gold'], [0xf2f2f2, 'white'], [0x4a4e54, 'gunmetal']];
const TINTS = [[0.05, 'none', 0], [0.35, 'light', 100], [0.65, 'dark', 200], [0.9, 'limo', 300]].map(([v, n, p]) => [v, n, $t(p)]);
const UPGRADES = [
    { key: 'engine', name: 'Engine', levels: ['Stock', 'Stage 1: ECU and Akrapovic exhaust', 'Stage 2: cams and intake', 'Stage 3: forged internals'], prices: [0, 1500, 3500, 7000] },
    { key: 'turbo', name: 'Turbo', levels: ['None', `${PARTS.turbo[0]} single`, `${PARTS.turbo[1]} twin`, `${PARTS.turbo[2]} big single`], prices: [0, 2500, 5000, 9000] },
    { key: 'super', name: 'Supercharger', levels: ['None', `${PARTS.supercharger[2]} centrifugal`, `${PARTS.supercharger[0]} twin-screw`], prices: [0, 4000, 8000] },
    { key: 'brakes', name: 'Brakes', levels: ['Stock', `${PARTS.brakes[1]} big brake kit`, `${PARTS.brakes[0]} carbon-ceramic`], prices: [0, 1200, 2500] },
    { key: 'tyres', name: 'Tyres', levels: ['Stock', `${PARTS.tyres[2]} sport`, `${PARTS.tyres[1]} semi-slick`], prices: [0, 800, 1600] },
    { key: 'suspension', name: 'Suspension', levels: ['Stock', `${PARTS.suspension[2]} sport`, `${PARTS.suspension[1]} coilovers`, `${PARTS.suspension[0]} racing`], prices: [0, 1000, 1800, 2400] },
    { key: 'armour', name: 'Armour', levels: ['None', 'Light (more weight)', 'Medium', 'Heavy'], prices: [0, 2000, 4000, 7000] },
];
for (const u of UPGRADES) u.prices = u.prices.map($t);
const SHOWROOM = [['saloon', 4000], ['hatch', 6000], ['van', 5000], ['suv', 9000], ['pickup', 11000], ['muscle', 18000], ['super', 60000]].map(([k, p]) => [k, carUsd(k, p)]);
// every other model in the catalogue that has a price, cheapest first (carprofiles.js gives them in 2026 dollars already)
SHOWROOM.push(...showroomExtras(SHOWROOM.map((x) => x[0])));

export class Garage {
    constructor(game) {
        this.game = game;
        this.el = document.getElementById('garagebody');
        this.title = document.getElementById('garagetitle');
        this.angle = 0;
        game.ui.on('leave', () => this.close());
        this.el.addEventListener('click', (e) => {
            const b = e.target.closest('button[data-buy]');
            if (!b) return;
            this.buy(b.dataset.buy, b.dataset.val);
        });
    }

    open(marker) {
        const g = this.game;
        const car = g.vehicle;
        if (!car || car.type !== 'car') { g.ui.message('Bring a car to the garage', 2); return; }
        this.car = car;
        this.marker = marker;
        g.state = 'garage';
        car.vel.set(0, 0, 0); car.angVel.set(0, 0, 0);
        const s = marker.spot;
        car.place(s.x, s.y, s.z, s.yaw);
        this.title.textContent = marker.name || 'Garage';
        g.ui.show('garage');
        g.ui.showHud(false);
        g.input.releaseLock();
        this.render();
    }

    close() {
        const g = this.game;
        if (g.state !== 'garage') return;
        g.state = 'playing';
        g.ui.hideAll();
        g.ui.showHud(true);
        g.canvas.focus();
        g.autosaveSoon('garage');
        // (round 30: the service desk of the drive-in garage: back into its hall, with the car that is on the bay now)
        if (this.marker && this.marker.workshop) this.marker.workshop.resume(this.car);
    }

    update(dt) {
        // turn slowly round the car
        this.angle += dt * 0.35;
        const c = this.car.group.position;
        const cam = this.game.camera;
        cam.up.set(0, 1, 0);
        const r = this.marker && this.marker.inBay ? 6.2 : 7.5;      // (inside the garage's hall: nearer, within its walls)
        cam.position.set(c.x + Math.cos(this.angle) * r, c.y + 2.2, c.z + Math.sin(this.angle) * r);
        cam.lookAt(c.x, c.y + 0.4, c.z);
        this.car.syncVisual(1, dt);
    }

    cfg() { return this.game.carConfig; }

    stats() {
        const car = this.car, S = car.spec;
        const hp = Math.round(S.power / 745.7);
        const top = Math.round(Math.cbrt(S.power / (S.drag || 0.8)) * 3.6);
        const grip = S.grip * 9.81 * 1.05;
        const accel = Math.min(S.power / Math.max(1, car.mass) / 12, grip * 0.9);
        const t100 = (27.8 / Math.max(2, accel * 0.82)).toFixed(1);
        return `<b>${car.name}</b> &nbsp; ${hp} hp &nbsp; ${Math.round(S.torque)} Nm &nbsp; ${Math.round(car.mass)} kg &nbsp; 0-100 km/h about ${t100} s &nbsp; top speed about ${top} km/h &nbsp; damage ${Math.round(Math.min(1, car.damage / 1.5) * 100)}%`;
    }

    render() {
        const g = this.game, car = this.car, cfg = this.cfg(), t = car.tune;
        const money = g.money;
        const btn = (id, val, label, price, on = false, extra = '') => {
            const cant = price > money && !on;
            return `<button data-buy="${id}" data-val="${val}" class="${on ? 'on' : ''} ${cant ? 'cant' : ''}" ${extra}>${label}${price ? ` <small>${cash(price)}</small>` : ''}</button>`;
        };
        let h = `<div class="stats">${this.stats()}<span style="margin-left:auto">Money: <b>$${Math.round(money).toLocaleString('en-US')}</b></span></div>`;
        const isMine = car === g.ownCar;
        h += `<div class="group"><h3>Paint (${cash(PAINT_PRICE)})</h3><div class="opts">`;
        for (const c of PAINTS) h += `<button data-buy="paint" data-val="${c}" class="swatch ${cfg.paint === c && isMine ? 'on' : ''}" style="background:#${c.toString(16).padStart(6, '0')}" title="paint"></button>`;
        h += '</div><h3 style="margin-top:10px">Finish</h3><div class="opts">';
        for (const f of Object.keys(FINISHES)) h += btn('finish', f, f[0].toUpperCase() + f.slice(1), FIN_PRICE[f], cfg.finish === f && isMine);
        h += '</div></div>';
        h += '<div class="group"><h3>Wheels</h3><div class="opts">';
        for (const r of RIMS) h += btn('rim', r, `${RIM_MAKER[r]} ${RIM_NAMES[r]}`, RIM_PRICE[r], car.rim === r);
        h += `</div><h3 style="margin-top:10px">Rim colour (${cash(RIMCOL_PRICE)})</h3><div class="opts">`;
        for (const [c, n] of RIM_COLORS) h += btn('rimColor', c, n, 0, car.rimColor === c);
        h += '</div><h3 style="margin-top:10px">Window tint</h3><div class="opts">';
        for (const [v, n, p] of TINTS) h += btn('tint', v, n, p, Math.abs((cfg.tint ?? 0.3) - v) < 0.01 && isMine);
        h += '</div></div>';
        for (const u of UPGRADES) {
            if (u.key === 'super' && car.kind === 'van') continue;
            h += `<div class="group"><h3>${u.name}</h3><div class="opts">`;
            u.levels.forEach((lv, i) => { h += btn('up_' + u.key, i, lv, i > (t[u.key] || 0) ? u.prices[i] : 0, (t[u.key] || 0) === i); });
            h += '</div></div>';
        }
        const repair = Math.round(Math.min(1, car.damage / 1.5) * REPAIR_FULL);
        h += `<div class="group"><h3>Repairs</h3><div class="opts">${btn('repair', 1, repair ? 'Repair the body' : 'No damage', repair)}</div></div>`;
        h += '<div class="group" style="grid-column:1 / span 2"><h3>Showroom (swap your car)</h3><div class="opts" style="max-height:132px;overflow-y:auto">';
        for (const [k, p] of SHOWROOM) h += btn('swap', k, modelName(k), car.kind === k ? 0 : p, car.kind === k);
        h += '</div></div>';
        // the player's other cars are kept at the garages (bought at the dealers: dealer.js)
        const mine = g.progress.cars || [], bikes = g.progress.bikes || [];
        if (mine.length || bikes.length) {
            h += '<div class="group" style="grid-column:1 / span 2"><h3>Your cars and motorbikes (kept here)</h3><div class="opts">';
            mine.forEach((c, i) => { h += btn('own', i, `Take the ${modelName(c.kind)}`, 0); });
            bikes.forEach((n, i) => { h += btn('ownbike', i, `${n}: bring it to the door`, 0); });
            h += '</div></div>';
        }
        this.el.innerHTML = h;
    }

    pay(price) {
        const g = this.game;
        if (price > g.money) {
            g.ui.message(`Not enough money: that costs $${price.toLocaleString('en-US')}`, 2.5);
            if (g.audio) g.audio.beep(3);
            return false;
        }
        g.money -= price;
        if (g.audio && price > 0) g.audio.cash();
        return true;
    }

    // Whatever is bought makes this car the player's own.
    adopt() {
        const g = this.game, car = this.car;
        if (g.ownCar !== car) {
            if (g.ownCar && g.ownCar !== car) g.ownCar.owned = false;
            g.ownCar = car;
            car.owned = true;
            car.npc = false;
            g.carConfig = { kind: car.kind, paint: car.material.userData.uPaint.value.getHex(), finish: 'metallic', rim: car.rim, rimColor: car.rimColor, tint: car.material.userData.uTint.value, tune: { ...car.tune } };
        }
    }

    buy(what, val) {
        const g = this.game, car = this.car;
        const cfg = g.carConfig;
        const t = car.tune;
        if (what === 'paint') {
            if (!this.pay(PAINT_PRICE)) return;
            this.adopt();
            g.carConfig.paint = Number(val);
            car.material.userData.uPaint.value.setHex(Number(val));
        } else if (what === 'finish') {
            if (!this.pay(FIN_PRICE[val])) return;
            this.adopt();
            g.carConfig.finish = val;
            setFinish(car.material, val);
        } else if (what === 'rim') {
            if (car.rim === val) return;
            if (!this.pay(RIM_PRICE[val])) return;
            this.adopt();
            car.setRims(val, car.rimColor);
            g.carConfig.rim = val;
        } else if (what === 'rimColor') {
            if (!this.pay(RIMCOL_PRICE)) return;
            this.adopt();
            car.setRims(car.rim, Number(val));
            g.carConfig.rimColor = Number(val);
        } else if (what === 'tint') {
            const tt = TINTS.find((x) => Math.abs(x[0] - Number(val)) < 0.01);
            if (!this.pay(tt[2])) return;
            this.adopt();
            car.material.userData.uTint.value = Number(val);
            g.carConfig.tint = Number(val);
        } else if (what.startsWith('up_')) {
            const key = what.slice(3), lv = Number(val);
            const u = UPGRADES.find((x) => x.key === key);
            const cur = t[key] || 0;
            if (lv === cur) return;
            const price = lv > cur ? u.prices[lv] : 0;
            if (!this.pay(price)) return;
            this.adopt();
            t[key] = lv;
            car.applyTune();
            g.carConfig.tune = { ...t };
            if (lv < cur) g.ui.message('Part removed', 1.5);
        } else if (what === 'repair') {
            const price = Math.round(Math.min(1, car.damage / 1.5) * REPAIR_FULL);
            if (!price || !this.pay(price)) return;
            car.repair();
        } else if (what === 'own') {
            // another of the player's cars: the one driven until now stays here in its place
            const list = g.progress.cars || [], next = list[Number(val)];
            if (!next) return;
            list.splice(Number(val), 1);
            if (g.carConfig && car === g.ownCar) list.push(g.carConfig);
            else if (g.carConfig && g.ownCar) { list.push(g.carConfig); g.removeVehicle(g.ownCar); }
            const s = this.marker.spot;
            const nc = g.spawnCar(next.kind, s.x, s.z, s.yaw, { ...next, owned: true, physical: g.quality.name !== 'low' });
            g.vehicle = nc; nc.driver = 'player';
            g.ownCar = nc;
            g.carConfig = next;
            g.removeVehicle(car);
            this.car = nc;
            if (this.marker.inBay) nc.place(s.x, s.y, s.z, s.yaw);
            g.ui.message(`Your ${modelName(next.kind)}`, 2);
        } else if (what === 'ownbike') {
            const name = (g.progress.bikes || [])[Number(val)];
            if (!name || !g.dealers) return;
            const s = this.marker.spot;
            if (!g.vehicles.some((v) => v.type === 'bike' && v.owned && v.name === name)) g.dealers.deliverBike(name, { x: s.x + Math.cos(s.yaw) * 2.2, z: s.z - Math.sin(s.yaw) * 2.2, yaw: s.yaw });
            g.ui.message(`Your ${name} is beside the garage`, 2);
        } else if (what === 'swap') {
            if (car.kind === val) return;
            const price = SHOWROOM.find((x) => x[0] === val)[1];
            if (!this.pay(price)) return;
            const s = this.marker.spot;
            const newCfg = { kind: val, paint: cfg ? cfg.paint : 0xc8102e, finish: cfg ? cfg.finish : 'metallic', rim: 'five', rimColor: 0xc8ccd0, tint: cfg ? cfg.tint : 0.35, tune: {} };
            const old = car;
            const nc = g.spawnCar(val, s.x, s.z, s.yaw, { ...newCfg, owned: true, physical: g.quality.name !== 'low' });
            g.vehicle = nc; nc.driver = 'player';
            if (g.ownCar && g.ownCar !== old) g.ownCar.owned = false;
            g.ownCar = nc;
            g.carConfig = newCfg;
            g.removeVehicle(old);
            this.car = nc;
            if (this.marker.inBay) nc.place(s.x, s.y, s.z, s.yaw);
            g.ui.message(`Your new ${modelName(val)}`, 2);
        }
        this.render();
        g.autosaveSoon('bought');
        void SPECS; void CAR_MODELS; void THREE;
    }
}
