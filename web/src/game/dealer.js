// The car dealers: three showrooms you walk round (everyday cars, premium and sports
// cars, trucks and motorbikes). The cars on the floor come from the vehicle catalogue
// (vehicles/carprofiles.js: every model with a price, by its tier and style; real makers'
// and model names as lettering only). Walk up to one: its maker, model year, tier,
// security and numbers, a choice of colour, a seat behind the wheel (the driver's eye
// from car.model.points), a test drive, and buying it. A car that is bought is the player's (saved with the game), stands at the
// kerb outside to be driven away, and can be fetched again at any tuning garage, where
// all the player's cars are kept; the desk in the showroom buys cars back.
//
// For other systems:
//   game.dealers.list                     [{ id (building), kind, name, x, z, stock: [[model, price]] }]
//   game.dealers.buy(model, paint)        pays, makes it the player's car, returns true
//   game.dealers.sell(index)              sells one of game.dealers.owned() back
//   game.dealers.owned()                  [{ cfg, active }] every car the player owns

import * as THREE from 'three';
import { SPECS, modelName, buildWheelGeometry } from '../vehicles/carmodels.js';
import { carMaterial, setFinish } from '../vehicles/carmaterial.js';
import { PROFILES } from '../vehicles/carprofiles.js';
import { wholeBody, isBuilt, hasWhole } from '../vehicles/carbody.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { metaOf } from '../vehicles/vehiclemeta.js';
import { Bike, BIKE_NAMES } from '../vehicles/bike.js';
import { btn } from './panel.js';

import { money, CAR_SELL, bikeUsd } from './prices.js';     // (round 31: 2026 prices)
const PAINTS = [0xc8102e, 0x0f3a8a, 0x111111, 0xf4f4f4, 0x9aa3ad, 0xffc837, 0x00abeb, 0x1f7a3a, 0xff6a13, 0x6a1b9a, 0x051a53, 0x8b5a2b];
const BIKE_PRICE = (n) => bikeUsd(n, 3500 + Math.round(((n.length * 977) % 9) * 1400));
const SELL = CAR_SELL;
const _v = new THREE.Vector3();

const SECURITY = ['', 'a key in the column, no immobiliser', 'a keyed ignition with a transponder', 'keyless entry, push-button start', 'keyless, an armoured column and an alarm'];

// Every model of the catalogue with a price: [id, price (2026 dollars), style, tier, the catalogue's value index]
function catalogue() {
    const out = [];
    for (const [id, p] of Object.entries(PROFILES)) if (p.price > 0 && SPECS[id]) out.push([id, p.usd, p.style, p.tier, p.price]);
    return out.sort((a, b) => a[1] - b[1]);
}
export function priceOf(kind) { return PROFILES[kind] ? PROFILES[kind].usd || 0 : 0; }     // (2026 dollars: prices.js CAR_USD)

// What a kind of dealer sells, by the catalogue's tier and style (never by name): trucks,
// vans, buses and pickups at the trucks dealer; Luxury and Supercar models, and the
// dearer classics, at the premium one; Economy models and the cheaper classics at the
// everyday one.
export function stockOf(kind) {
    const all = catalogue();
    const heavy = (s) => s === 'pickup' || s === 'truck' || s === 'bus' || s === 'van';
    if (kind === 'trucks') return all.filter((c) => heavy(c[2]));
    const dear = (c) => c[3] === 'Luxury' || c[3] === 'Supercar' || (c[3] === 'Classic' && c[4] >= 30000);
    if (kind === 'premium') return all.filter((c) => !heavy(c[2]) && dear(c));
    return all.filter((c) => !heavy(c[2]) && !dear(c));
}

// Four wheels as one geometry, so a car on the floor is a few draw calls.
const wheelCache = new Map();
function wheelsOf(kind, wheels, full) {
    const key = kind + (full ? ':0' : ':1');
    let g = wheelCache.get(key);
    if (g) return g;
    const S = SPECS[kind];
    const one = buildWheelGeometry(S.wr, S.tw, full ? 'five' : 'lod', 0xc8ccd0);
    const parts = wheels.map((w) => {
        let c = one.clone();
        if (c.index) c = c.toNonIndexed();
        if (!w.left) {
            c.scale(-1, 1, 1);
            // (a mirrored wheel is wound the other way round)
            for (const name of Object.keys(c.attributes)) { const at = c.attributes[name], n = at.itemSize, arr = at.array; for (let v = 0; v + 2 < at.count; v += 3) for (let k = 0; k < n; k++) { const t = arr[(v + 1) * n + k]; arr[(v + 1) * n + k] = arr[(v + 2) * n + k]; arr[(v + 2) * n + k] = t; } }
        }
        c.translate(w.x, w.y, w.z);
        return c;
    });
    g = new THREE.BufferGeometry();
    for (const name of Object.keys(parts[0].attributes)) {
        const a0 = parts[0].attributes[name];
        const arr = new Float32Array(parts.reduce((n, p) => n + p.attributes[name].array.length, 0));
        let o = 0;
        for (const p of parts) { arr.set(p.attributes[name].array, o); o += p.attributes[name].array.length; }
        g.setAttribute(name, new THREE.BufferAttribute(arr, a0.itemSize));
    }
    g.computeBoundingSphere();
    wheelCache.set(key, g);
    return g;
}
// The wheels of the showrooms that are closed again are given back (a few kinds stay).
function trimWheels(inUse) {
    for (const [k, g] of wheelCache) if (!inUse.has(k) && wheelCache.size > 6) { g.dispose(); wheelCache.delete(k); }
}

export class Dealers {
    constructor(game, places) {
        this.game = game;
        this.places = places;
        this.list = [];
        places.onPlace.push((p) => { if (p.kind === 'dealer') this.list.push({ id: p.id, kind: p.dealer, name: p.name, sub: p.sub, x: p.x, z: p.z, stock: stockOf(p.dealer), bikes: p.dealer === 'trucks' ? BIKE_NAMES.map((n) => [n, BIKE_PRICE(n)]) : [] }); });
        game.interiors.reg.onRemove.push((id) => { const i = this.list.findIndex((d) => d.id === id); if (i >= 0) this.list.splice(i, 1); });
        this.glassMat = new THREE.MeshStandardMaterial({ color: 0x10161c, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.55 });
        this.wheelMat = carMaterial({});
        setFinish(this.wheelMat, 'metallic', 0xffffff);
        this.shown = new Map();          // plinth item -> { group, kind, paint, bike }
        this.todo = [];                  // cars on the floor whose bodies are still to be made (or made finer)
        this.cool = 0;
        this.test = null;
        const I = game.interiors;
        I.onFurnish.push((o, s, plan, F) => this.furnish(o, s, F));
        I.onClear.push((o, s, F) => this.clear(F));
        I.handlers.car = {
            label: (it) => { const d = this.shown.get(it); return d ? `E: ${d.name}, ${money(d.price)}${this.owns(d) ? ' (yours)' : ''}` : null; },
            use: (it, o) => this.look(it, o),
        };
        I.handlers.dealer = { label: () => 'E: the sales desk (order any model, sell a car back)', use: (it, o) => this.desk(o) };
    }

    dealerOf(o) { return this.list.find((d) => d.id === o.id) || this.list[0]; }
    owns(d) { return !d.bike && this.owned().some((c) => c.cfg.kind === d.kind); }

    // ------------------------------------------------------------------ cars on the floor
    furnish(o, s, F) {
        if (s !== 0 || !o.B.special || o.B.special.kind !== 'dealer') return;
        const D = this.dealerOf(o);
        const slots = F.items.filter((it) => it.use === 'car');
        const C = this.game.world.colliders;
        // the bikes take the last places of the trucks dealer; the rest show the range from cheap to dear
        const nb = D.bikes.length ? Math.min(D.bikes.length, Math.max(1, Math.floor(slots.length / 3))) : 0;
        const nc = slots.length - nb;
        slots.forEach((it, i) => {
            let d;
            if (i < nc) {
                const k = nc <= 1 ? 0 : Math.round(i * (D.stock.length - 1) / Math.max(1, nc - 1));
                const [kind, price] = D.stock[Math.min(D.stock.length - 1, k)];
                if (!SPECS[kind]) return;
                d = { kind, price, name: modelName(kind), meta: metaOf(kind), paint: PAINTS[(i * 5 + (D.id % 12)) % PAINTS.length], hl: SPECS[kind].L / 2, hw: SPECS[kind].W / 2 };
            } else {
                const [name, price] = D.bikes[(i - nc) % D.bikes.length];
                d = { bike: name, kind: name, price, name, meta: metaOf(name), hl: 1.0, hw: 0.4, paint: 0 };
            }
            // long vehicles do not fit a plinth: they are shown smaller, as models are
            const fit = Math.min(1, 2.6 / d.hl);
            d.group = new THREE.Group();
            d.group.name = 'dealer:car';
            d.group.scale.setScalar(fit);
            d.group.position.set(it.x, it.y + 0.11, it.z);
            d.group.rotation.y = it.rot;
            this.game.scene.add(d.group);
            // nobody walks through a car
            const fx = Math.abs(Math.sin(it.rot)) > 0.5;
            d.col = C.addBox(it.x, it.z, (fx ? d.hl : d.hw) * fit, (fx ? d.hw : d.hl) * fit, it.y, it.y + 1.4, { inner: o.id });
            F.cols.push(d.col);
            d.item = it; d.fit = fit; d.lod = -1; d.o = o;
            this.shown.set(it, d);
            this.todo.push(d);
        });
    }

    // Growing a car's body takes tens of milliseconds, so nothing is grown here: a car on
    // the floor first shows the body the traffic has already grown (the far bodies of
    // every model are grown at start, the mid ones as traffic needs them), one car a
    // frame; finer bodies are asked of the worker that grows them (vehicles/carprebuild.js)
    // and swapped in as they arrive, the full one (with its cabin) for the showroom the
    // player is in.
    build(d, lod) {
        const g = d.group;
        while (g.children.length) g.remove(g.children[0]);
        if (d.bike) {
            const b = new Bike(this.game.world, d.bike);
            b.group.position.set(0, 0, 0);
            g.add(b.group);
            d.lod = 0;
        } else {
            if (!d.mat) { d.mat = carMaterial({}); setFinish(d.mat, 'metallic', d.paint); d.mat.userData.uTint.value = 0.3; }
            const whole = wholeBody(d.kind, lod);          // (only asked for when it is grown: see stock())
            g.add(new THREE.Mesh(whole.geometry, d.mat));
            if (whole.glass) g.add(new THREE.Mesh(whole.glass, this.glassMat));
            const model = whole.model;
            if (model.wheels && model.wheels.length) { d.wheels = d.kind + (lod === 0 ? ':0' : ':1'); g.add(new THREE.Mesh(wheelsOf(d.kind, model.wheels, lod === 0), this.wheelMat)); }
            d.points = model.points && model.points.eye ? model.points : null;
            d.lod = lod;
        }
        g.traverse((m) => { m.castShadow = false; });
    }
    ready(d, lod) { return lod === 0 ? hasWhole(d.kind, 0) && isBuilt(d.kind, 0) : isBuilt(d.kind, lod); }
    stock(dt) {
        this.cool -= dt;
        if (!this.todo.length || this.cool > 0) return;
        const I = this.game.interiors;
        const inside = I.inside ? I.inside.o : null;
        const done = (d) => { if (d.lod === 0) this.todo.splice(this.todo.indexOf(d), 1); this.cool = 0.05; };
        // every car on the floor at whatever detail is there already
        let d = this.todo.find((x) => x.lod < 0);
        if (d) {
            if (d.bike) { this.build(d, 0); done(d); return; }
            const lod = this.ready(d, 1) ? 1 : 2;
            if (!this.ready(d, lod)) { prebuild.want(d.kind, lod, { urgent: true }); this.cool = 0.1; return; }
            this.build(d, lod);
            if (lod === 2) prebuild.want(d.kind, 1);
            done(d);
            return;
        }
        // then the finer ones as they arrive
        for (const x of this.todo) {
            if (x.lod === 2 && this.ready(x, 1)) { this.build(x, 1); done(x); return; }
            if (x.o === inside && prebuild.want(x.kind, 0, { whole: true, urgent: true })) { this.build(x, 0); done(x); return; }
        }
    }

    clear(F) {
        for (const it of F.items) {
            const d = this.shown.get(it);
            if (!d) continue;
            this.game.scene.remove(d.group);
            if (d.mat) d.mat.dispose();
            this.shown.delete(it);
            const i = this.todo.indexOf(d);
            if (i >= 0) this.todo.splice(i, 1);
        }
        const inUse = new Set();
        for (const d of this.shown.values()) if (d.wheels) inUse.add(d.wheels);
        trimWheels(inUse);
    }

    // ------------------------------------------------------------------ one car, close up
    // The maker, model year, tier and how hard it is to steal (vehicles/vehiclemeta.js).
    about(d) {
        const m = d.meta;
        if (!m) return '';
        return `<div class="facts"><b>${m.year}</b> ${m.manufacturer} ${m.model} &nbsp; tier <b>${m.tier}</b> &nbsp; security <b>${m.securityLevel}</b> of 4 <span class="small">(${SECURITY[m.securityLevel] || ''})</span></div>`;
    }

    specs(kind) {
        const S = SPECS[kind];
        const hp = Math.round(S.power / 745.7);
        const top = Math.round(Math.cbrt(S.power / (S.drag || 0.8)) * 3.6);
        // (a rule of thumb from kilograms per kilowatt, no quicker than the tyres allow)
        const t100 = Math.max(1.2 + 0.65 * S.mass / Math.max(1, S.power / 1000), 27.8 / (S.grip * 9.81 * 0.95)).toFixed(1);
        const drive = { F: 'front-wheel drive', R: 'rear-wheel drive', A: 'all-wheel drive' }[S.drive] || S.drive;
        return `<div class="facts"><b>${hp}</b> hp &nbsp; <b>${Math.round(S.torque)}</b> Nm &nbsp; <b>${Math.round(S.mass)}</b> kg &nbsp; 0-100 km/h about <b>${t100} s</b> &nbsp; top speed about <b>${top} km/h</b><br>${drive} &nbsp; ${S.gears.length} gears &nbsp; ${S.L.toFixed(2)} m long, ${S.W.toFixed(2)} m wide, ${S.H.toFixed(2)} m high</div>`;
    }

    look(it, o) {
        const g = this.game, d = this.shown.get(it);
        if (!d) return;
        let ang = g.rig.yaw + Math.PI, inside = false;
        const eye = new THREE.Vector3(), ahead = new THREE.Vector3();
        g.player.setVisible(false);
        g.panel.open({
            title: d.name, side: true,
            render: () => {
                let h = `<div class="detail"><h3>${d.name} <small>${this.dealerOf(o).name}</small></h3>`;
                h += this.about(d);
                if (d.bike) h += '<div class="facts">A motorbike: leans into bends, wheelies, and throws you off in a hard crash.</div>';
                else h += this.specs(d.kind);
                h += `<p>Price: <b>${money(d.price)}</b>${this.owns(d) ? ' &nbsp; You own one of these.' : ''}</p>`;
                if (!d.bike) { h += '<div class="opts">'; for (const c of PAINTS) h += `<button data-do="paint" data-v="${c}" class="swatch ${d.paint === c ? 'on' : ''}" style="background:#${c.toString(16).padStart(6, '0')}" title="colour"></button>`; h += '</div><p></p>'; }
                // a seat behind the wheel once the full body (with its cabin) is on the floor
                const seat = !d.bike && d.lod === 0 && d.points && d.fit > 0.85;
                h += `<div class="opts">${seat ? btn('seat', 1, inside ? 'Walk round it' : 'Sit behind the wheel', 0, g.money, inside) : ''}${btn('test', 1, 'Test drive (two minutes)', 0, g.money)}${btn('buy', 1, `Buy the ${d.name}`, d.price, g.money)}</div></div>`;
                return h;
            },
            act: (ds) => {
                if (ds.do === 'paint') { d.paint = Number(ds.v); if (d.mat) d.mat.userData.uPaint.value.setHex(d.paint); } else if (ds.do === 'seat') inside = !inside;
                else if (ds.do === 'test') { g.panel.close(); this.testDrive(d, o); return 'closed'; } else if (ds.do === 'buy') {
                    const ok = d.bike ? this.buyBike(d.bike, d.price, o) : this.buy(d.kind, d.paint, o);
                    if (ok) { g.panel.close(); return 'closed'; }
                }
                return null;
            },
            update: (dt) => {
                const cam = g.camera;
                cam.up.set(0, 1, 0);
                if (inside && d.points && d.lod === 0) {
                    // the driver's eye (car.model.points, in the car's own frame), looking out over the bonnet
                    const P = d.points.eye;
                    d.group.updateMatrixWorld();
                    cam.position.copy(d.group.localToWorld(eye.set(P.x, P.y, P.z)));
                    cam.lookAt(d.group.localToWorld(ahead.set(P.x * 0.4, P.y - 0.35, P.z + 6)));
                    return;
                }
                // the camera walks slowly round the car
                ang += dt * 0.3;
                const r = Math.max(4.2, d.hl * d.fit + 2.6);
                cam.position.set(it.x + Math.sin(ang) * r, it.y + 1.55, it.z + Math.cos(ang) * r);
                g.interiors.fixCamera(cam, null);
                cam.lookAt(it.x, it.y + 0.75, it.z);
            },
            onClose: () => g.player.setVisible(true),
        });
    }

    // ------------------------------------------------------------------ the player's cars
    owned() {
        const g = this.game, out = [];
        if (g.carConfig) out.push({ cfg: g.carConfig, active: true });
        for (const c of g.progress.cars || []) out.push({ cfg: c, active: false });
        return out;
    }

    // Where a car is handed over: the kerb of the street nearest the dealer's door.
    kerb(o) {
        const g = this.game, B = o.B, d = B.doors[0];
        const nr = g.world.plan.nearestRoad(d.x + d.nx * 4, d.z + d.nz * 4, 200);
        if (!nr) return { x: d.x + d.nx * 6, z: d.z + d.nz * 6, yaw: 0 };
        return g.laneSpot(nr.edge, nr.t);
    }

    buy(kind, paint, o) {
        const g = this.game;
        const price = priceOf(kind);
        if (!SPECS[kind] || !g.panel.pay(price)) return false;
        // the car driven until now goes to the garage with the others
        const old = g.ownCar;
        if (g.carConfig) (g.progress.cars || (g.progress.cars = [])).push(g.carConfig);
        const cfg = { kind, paint: paint ?? 0xc8102e, finish: 'metallic', rim: 'five', rimColor: 0xc8ccd0, tint: 0.35, tune: {} };
        const s = this.kerb(o);
        if (g.parked) g.parked.clearAround(s.x, s.z, 7);
        const car = g.spawnCar(kind, s.x, s.z, s.yaw, { ...cfg, owned: true, physical: g.quality.name !== 'low' });
        if (old && old !== g.vehicle) g.removeVehicle(old); else if (old) old.owned = false;
        g.ownCar = car;
        g.carConfig = cfg;
        g.progress.bought = (g.progress.bought || 0) + 1;
        g.ui.big('SOLD', 2);
        g.ui.toast(`Your new *${modelName(kind)}* is at the kerb outside. Your other cars wait at the tuning garages.`, { kind: 'good', icon: 'check', secs: 6 });
        g.save();
        return true;
    }

    buyBike(name, price, o) {
        const g = this.game;
        if (!g.panel.pay(price)) return false;
        (g.progress.bikes || (g.progress.bikes = [])).push(name);
        this.deliverBike(name, this.kerb(o));
        g.ui.big('SOLD', 2);
        g.ui.message(`Your ${name} is at the kerb outside`, 5);
        g.save();
        return true;
    }
    deliverBike(name, s) {
        const g = this.game;
        const v = new Bike(g.world, name);
        const ox = Math.cos(s.yaw) * 1.6, oz = -Math.sin(s.yaw) * 1.6;
        v.place(s.x + ox, g.world.groundAt(s.x + ox, s.z + oz), s.z + oz, s.yaw);
        v.onCrash = (veh, impact, px, py, pz) => g.onCrash(veh, impact, px, py, pz);
        v.onProp = (col, speed, veh) => g.onProp(col, speed, veh);
        v.owned = true; v.awake = false;
        g.scene.add(v.group);
        g.vehicles.push(v);
        v.syncVisual(1, 0);
        return v;
    }

    // Sell one of the player's cars back (never the last one).
    sell(i) {
        const g = this.game, all = this.owned();
        const c = all[i];
        if (!c || all.length < 2) return false;
        const price = Math.round(priceOf(c.cfg.kind) * SELL);
        if (c.active) {
            if (g.vehicle === g.ownCar) return false;
            // the next car in the garage becomes the one in use; it is fetched at a garage
            const next = g.progress.cars.shift();
            if (g.ownCar) g.removeVehicle(g.ownCar);
            const s = g.ownCar ? { x: g.ownCar.group.position.x, z: g.ownCar.group.position.z, yaw: g.ownCar.yaw } : g.startSpot();
            g.carConfig = next;
            g.ownCar = g.spawnCar(next.kind, s.x, s.z, s.yaw, { ...next, owned: true, physical: g.quality.name !== 'low' });
        } else g.progress.cars.splice(g.progress.cars.indexOf(c.cfg), 1);
        g.money += price;
        if (g.audio) g.audio.cash();
        g.ui.toast(`Sold the ${modelName(c.cfg.kind)} for *${money(price)}*`, { kind: 'money', icon: 'cash' });
        g.save();
        return true;
    }

    // The sales desk: every model the dealer can order, and buying cars back.
    desk(o) {
        const g = this.game, D = this.dealerOf(o);
        let tab = 'order';
        g.panel.open({
            title: D.name, wide: true, side: true,
            render: () => {
                let h = `<div class="classes">${btn('tab', 'order', 'Order a model', 0, 1, tab === 'order')}${btn('tab', 'sell', 'Sell a car back', 0, 1, tab === 'sell')}</div>`;
                if (tab === 'order') {
                    h += `<p>${D.sub[0].toUpperCase() + D.sub.slice(1)}. A car ordered here stands at the kerb outside as soon as it is paid for.</p><div class="opts" style="max-height:46vh;overflow-y:auto">`;
                    for (const [k, p] of D.stock) { const m = metaOf(k); h += btn('order', k, `${modelName(k)}${m ? ` <span class="small">${m.year}</span>` : ''}`, p, g.money, this.owned().some((c) => c.cfg.kind === k)); }
                    for (const [n, p] of D.bikes) h += btn('bike', n, n, p, g.money);
                    h += '</div>';
                } else {
                    const all = this.owned();
                    h += `<p>We pay ${Math.round(SELL * 100)} % of the list price. You keep at least one car.</p><div class="rows">`;
                    all.forEach((c, i) => {
                        const can = all.length > 1 && !(c.active && g.vehicle === g.ownCar);
                        h += `<div class="row"><div><b>${modelName(c.cfg.kind)}</b> <span class="small">${c.active ? 'the car you are using' : 'in your garage'}</span></div><div class="opts">${can ? btn('sell', i, 'Sell', 0, 1) + ` <span class="have">${money(priceOf(c.cfg.kind) * SELL)}</span>` : '<span class="small">not for sale</span>'}</div></div>`;
                    });
                    h += '</div>';
                }
                return h;
            },
            act: (ds) => {
                if (ds.do === 'tab') tab = ds.v;
                else if (ds.do === 'order') { if (this.buy(ds.v, PAINTS[Math.floor(Math.random() * PAINTS.length)], o)) { g.panel.close(); return 'closed'; } } else if (ds.do === 'bike') { if (this.buyBike(ds.v, D.bikes.find((b) => b[0] === ds.v)[1], o)) { g.panel.close(); return 'closed'; } } else if (ds.do === 'sell') this.sell(Number(ds.v));
                return null;
            },
        });
    }

    // ------------------------------------------------------------------ test drives
    testDrive(d, o) {
        const g = this.game;
        if (this.test) return;
        const s = this.kerb(o);
        if (g.parked) g.parked.clearAround(s.x, s.z, 7);
        let v;
        if (d.bike) v = this.deliverBike(d.bike, s);
        else v = g.spawnCar(d.kind, s.x, s.z, s.yaw, { paint: d.paint, finish: 'metallic', physical: g.quality.name !== 'low' });
        v.rental = true; v.owned = false;
        const back = { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z, yaw: g.rig.yaw };
        this.test = { v, t: 120, back, name: d.name };
        g.enterVehicle(v, true);
        g.ui.big('TEST DRIVE', 2);
        g.ui.message(`Two minutes in the ${d.name}. F ends it and takes you back to the showroom.`, 5);
    }
    endTest(msg) {
        const g = this.game, T = this.test;
        if (!T) return;
        this.test = null;
        if (g.vehicle === T.v) { T.v.vel.set(0, 0, 0); T.v.speed = 0; g.exitVehicle(true); g.player.knock = 0; g.player.vel.set(0, 0, 0); }
        g.removeVehicle(T.v);
        g.player.place(T.back.x, T.back.y, T.back.z, T.back.yaw);
        g.rig.yaw = T.back.yaw;
        g.ui.mission(null);
        g.ui.message(msg || `Back in the showroom. The ${T.name} is yours for the asking.`, 4);
    }

    update(dt, game) {
        this.stock(dt);
        const T = this.test;
        if (!T) return;
        T.t -= dt;
        game.ui.mission(`TEST DRIVE<br><span style="font-size:14px">${T.name} &middot; ${Math.max(0, Math.ceil(T.t))} s &middot; F to end</span>`);
        if (game.vehicle !== T.v) this.endTest();
        else if (T.t <= 0) this.endTest('Time is up: back in the showroom');
        void _v;
    }

    blips() {}
}
