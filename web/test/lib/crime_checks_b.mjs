// The second half of the crime checks (see crime_checks.mjs, which calls this): armed
// robbery, burglary and the fence, mugging and pickpocketing, vandalism and graffiti,
// vehicle crimes, and what the police do about it all.

export async function crimeChecksB({ ev, pic, check, log }) {
    // ---------------------------------------------------------------- 3. armed robbery: a shop, then a bank
    const rob = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, out = {};
        T.calm(); C.fire.clear();
        g.hour = 13;
        const s = C.places.stores.find((x) => x.state === 'open' && !x.box.burn) || C.places.stores[1];
        window.__store = s;
        const yaw = Math.atan2(-s.out.x, -s.out.z);
        T.foot(s.x + s.out.x * 4.5, s.z + s.out.z * 4.5, yaw);
        W.equip('glock17', true);
        T.ff(0.6);
        const k = s.keeper;
        out.keeper = k ? { mode: k.mode, d: +Math.hypot(k.x - s.x, k.z - s.z).toFixed(2), hint: s.marker.hint } : null;
        if (!k) return out;
        // the gun comes up (right mouse held) and points at the keeper
        g.input.buttons = 2; g.input.state.aim = 1;
        g.rig.yaw = Math.atan2(k.x - g.player.pos.x, k.z - g.player.pos.z); g.rig.pitch = -0.02;
        T.ff(1.4);
        out.held = { state: s.state, aimed: C.aimingAt(k.x, k.y, k.z, 10), gesture: T.upper(k), bar: C.el.barLabel.textContent, barShown: !C.el.bar.classList.contains('hidden') };
        return out;
    });
    await pic('crime_robbery', { dx: 2.4, dy: 1.7, dz: 0.6, pitch: -0.1 });
    const rob2 = await ev(() => {
        const g = window.__NH, C = g.crimes, T = window.__T, s = window.__store, out = {};
        const money0 = g.money;
        T.ff(8);
        out.done = { state: s.state, pickups: C.pickups.length, cash: s.cash, closed: s.closedUntil > C.now(), robberies: C.stats.robberies };
        // the gun down, the bag picked up
        g.input.buttons = 0; g.input.state.aim = 0;
        const bag = C.pickups[0];
        if (bag) { g.player.pos.x = bag.x; g.player.pos.z = bag.z; }
        T.ff(0.3);
        out.money = g.money - money0;
        const e = T.last('robbery');
        out.entry = e && { status: e.status, detail: e.detail };
        // left standing, the keeper phones (or the silent alarm has gone already)
        g.player.pos.x += s.out.x * 14; g.player.pos.z += s.out.z * 14;
        T.ff(20);
        out.after = { status: e && e.status, wanted: g.police.wanted, note: e && e.note };
        return out;
    });
    const bank = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, out = {};
        T.calm();
        g.hour = 11;
        const s = C.places.banks[0];
        T.foot(s.x + s.out.x * 4.5, s.z + s.out.z * 4.5, Math.atan2(-s.out.x, -s.out.z));
        W.equip('glock17', true);
        T.ff(0.6);
        const k = s.keeper;
        if (!k) return { keeper: null };
        g.input.buttons = 2; g.input.state.aim = 1;
        g.rig.yaw = Math.atan2(k.x - g.player.pos.x, k.z - g.player.pos.z); g.rig.pitch = -0.02;
        T.ff(2);
        out.held = { state: s.state, dur: s.dur, bar: C.el.barLabel.textContent, alarms: C.alarms.length };
        T.ff(14);
        out.mid = { state: s.state, wanted: g.police.wanted, t: +s.t.toFixed(1) };
        // (the police are on their way; the test keeps them off the player while the lock runs down)
        g.police.spawnTimer = 9999; for (const u of g.police.units.slice()) g.removeVehicle(u.car); g.police.units.length = 0;
        T.ff(16);
        const money0 = g.money, bag = C.pickups[0];
        out.done = { state: s.state, pickups: C.pickups.length, cash: s.cash };
        if (bag) { g.player.pos.x = bag.x; g.player.pos.z = bag.z; }
        g.input.buttons = 0; g.input.state.aim = 0;
        T.ff(0.3);
        const e = T.last('bankjob');
        out.end = { money: g.money - money0, wanted: g.police.wanted, status: e && e.status };
        return out;
    });
    log(`robbery: ${JSON.stringify(rob)} ${JSON.stringify(rob2)}`);
    log(`bank: ${JSON.stringify(bank)}`);
    check(rob.keeper && rob.keeper.mode === 'idle' && rob.keeper.d < 1 && /point a gun/.test(rob.keeper.hint), `no keeper stands at the shop door to be robbed (${JSON.stringify(rob.keeper)})`);
    check(rob.held && rob.held.state === 'held' && rob.held.aimed && (rob.held.gesture === 'handsup' || rob.held.gesture === 'text') && rob.held.barShown, `a gun pointed at the keeper does not start a robbery (${JSON.stringify(rob.held)})`);
    check(rob2.done.state === 'done' && rob2.done.pickups >= 1 && rob2.money >= 300 && rob2.done.closed && rob2.entry, `the robbery does not end with a bag of money (${JSON.stringify(rob2)})`);
    check(rob2.after.status >= 2 && rob2.after.wanted >= 2, `a robbery is not reported once the robber has gone (${JSON.stringify(rob2.after)})`);
    check(bank.held && bank.held.state === 'held' && bank.held.dur === 30 && /Time lock/.test(bank.held.bar) && bank.held.alarms >= 1, `a bank has no teller, time lock and alarm (${JSON.stringify(bank)})`);
    check(bank.mid && bank.mid.state === 'held' && bank.mid.wanted >= 4 && bank.done.state === 'done' && bank.end.money >= 10000 && bank.end.status === 3, `a bank job does not bring four stars and the vault's money (${JSON.stringify(bank)})`);

    // ---------------------------------------------------------------- 4. burglary, and the fence
    const burg = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, B = C.burglary, out = {};
        T.calm();
        g.hour = 23.5;
        // a house, found by rule: a building that can be burgled, with a door on a street
        let at = null;
        for (const b of C.places.boxes) { if (B.target(b) !== 'house') continue; const d = C.places.door(b); if (d) { at = { b, d }; break; } }
        out.house = !!at;
        if (!at) return out;
        const d = at.d;
        T.foot(d.x + d.out.x * 0.9, d.z + d.out.z * 0.9, Math.atan2(-d.out.x, -d.out.z));
        W.equip(null, true);
        if (!W.L.has('lockpick')) W.L.give('lockpick', 0);
        B.scan = 0;
        const o = T.offer();
        out.offer = o.text;
        out.picks = W.L.inv.lockpick ? W.L.inv.lockpick.mag : 0;
        // pick the lock, then search (the test plays the mini-game by itself)
        if (o.o && o.o.e) o.o.e();
        out.mini = B.mini.active;
        T.ff(0.3);
        return out;
    });
    await pic('crime_lockpick', null);
    const burg2 = await ev(() => {
        const g = window.__NH, C = g.crimes, T = window.__T, B = C.burglary, out = {};
        const money0 = g.money;
        if (B.mini.cur) B.mini.cur.auto = true;
        B.autoSearch = true;
        T.ff(6);
        out.in = { count: B.count };
        T.ff(8);
        out.out = { inside: !!B.inside, swag: B.swag.length, value: B.value(), cash: g.money - money0, visible: g.player.visible, freeze: C.freeze };
        const e = T.last('burglary');
        out.entry = e && { status: e.status, detail: e.detail };
        B.autoSearch = false;
        // a shop by night, the noisy way: the door is kicked in
        T.calm();
        let shop = null;
        for (const b of C.places.boxes) { if (B.target(b) !== 'shop' || b.burgled !== undefined) continue; const d = C.places.door(b); if (d) { shop = { b, d }; break; } }
        if (shop) {
            const d = shop.d;
            T.foot(d.x + d.out.x * 0.9, d.z + d.out.z * 0.9, Math.atan2(-d.out.x, -d.out.z));
            const hears = T.ped(3, -12);
            B.scan = 0;
            const o = T.offer();
            out.shopOffer = o.text;
            if (o.o && o.o.g) o.o.g();
            T.ff(2.2);
            out.kicked = { inside: !!B.inside, heard: !!hears.witness || hears.mode === 'flee' };
            if (B.inside) B.leave();
        }
        // to the fence
        T.calm();
        const f = C.places.fences[0], m = f.marker;
        T.foot(m.x, m.z, 0);
        T.ff(0.2);
        if (B.swag.length === 0) B.swag.push(['A watch', 180]);
        C.theft.kits[g.who] = {};
        T.ff(0.6);
        out.fenceHint = m.hint;
        const m0 = g.money;
        m.use();
        out.counter = { state: g.state, rows: document.querySelectorAll('#storebody .item').length, tools: document.querySelectorAll('#storebody button[data-do="tool"]').length };
        const sell = document.querySelector('#storebody button[data-do="sell"]');
        if (sell) sell.click();
        out.sold = { got: g.money - m0, left: B.swag.length, entry: !!T.last('fencing') };
        // and a tool for cars from under the counter
        g.money += 700;
        const box = document.querySelector('#storebody button[data-do="tool"][data-v="bypass"]');
        if (box) box.click();
        out.tool = { bypass: C.theft.kit.bypass, paid: m0 + out.sold.got + 700 - g.money };
        C.screen.close();
        out.closed = g.state;
        return out;
    });
    log(`burglary: ${JSON.stringify(burg)} ${JSON.stringify(burg2)}`);
    check(burg.house && /pick the lock/.test(burg.offer) && /kick the door in/.test(burg.offer) && burg.picks > 0 && burg.mini, `no burglary is offered at the door of a house (${JSON.stringify(burg)})`);
    check(burg2.in.count >= 1 && !burg2.out.inside && (burg2.out.swag >= 1 || burg2.out.cash > 0) && burg2.out.visible && !burg2.out.freeze && burg2.entry, `a burglary does not get in, find things and get out (${JSON.stringify(burg2)})`);
    check(burg2.kicked && burg2.kicked.inside && burg2.kicked.heard && /kick the door in/.test(burg2.shopOffer || ''), `a shop cannot be broken into at night by kicking the door in, heard by people near (${JSON.stringify(burg2)})`);
    check(/fence/.test(burg2.fenceHint) && burg2.counter.state === 'modal' && burg2.counter.tools === 4 && burg2.sold.got > 0 && burg2.sold.left === 0 && burg2.sold.entry && burg2.tool.bypass === 8 && burg2.tool.paid === 600 && burg2.closed === 'playing', `the fence does not buy what was stolen and sell tools (${JSON.stringify(burg2.counter)} ${JSON.stringify(burg2.sold)} ${JSON.stringify(burg2.tool)})`);

    // ---------------------------------------------------------------- 5. mugging and pickpocketing
    const mug = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, S = C.street, out = {};
        T.calm();
        g.hour = 14;
        T.stand(T.quiet(0));
        // at gunpoint: a frightened one hands the wallet over
        W.equip('glock17', true);
        const v = T.ped(0, 3, { nature: 'coward', wallet: 120 });
        g.input.buttons = 2; g.input.state.aim = 1;
        T.ff(0.6);
        const o = T.offer();
        out.offer = o.text;
        if (o.o && o.o.g) o.o.g();
        T.ff(0.4);
        out.hands = T.upper(v);
        T.ff(2);
        const money0 = g.money, bag = C.pickups[0];
        out.wallet = { pickups: C.pickups.length, cowed: !!v.cower };
        g.input.buttons = 0; g.input.state.aim = 0;
        if (bag) { g.player.pos.x = bag.x; g.player.pos.z = bag.z; }
        T.ff(0.3);
        const e = T.last('mugging');
        out.mugged = { money: g.money - money0, entry: e ? e.status : null, detail: e && e.detail };
        // one who would rather fight
        T.calm();
        T.stand(T.quiet(1));
        W.equip('knife', true);
        T.ff(0.2);
        T.ped(0, 1.6, { nature: 'fighter' });
        const o2 = T.offer();
        out.offer2 = o2.text;
        if (o2.o && o2.o.g) o2.o.g();
        const hp0 = W.health;
        T.ff(4);
        out.fight = { fighting: S.fighters.length, hp: Math.round(W.health), hp0: Math.round(hp0) };
        // a pocket picked from behind, unnoticed; and one that is noticed
        T.calm();
        T.stand(T.quiet(0));
        W.equip(null, true);
        const yaw = g.player.yaw;
        const q = T.ped(0, 1.0, { nature: 'coward', wallet: 95, yaw });
        const o3 = T.offer();
        out.offer3 = o3.text;
        S.forcePick = true;
        const m1 = g.money;
        if (o3.o && o3.o.e) o3.o.e();
        const e3 = T.last('pickpocket');
        T.ff(0.3);
        out.picked = { money: g.money - m1, status: e3 ? e3.status : null, note: e3 && e3.note };
        q.x += 30;
        T.ped(0.3, 1.0, { nature: 'coward', wallet: 60, yaw });
        S.forcePick = false;
        const o4 = T.offer();
        if (o4.o && o4.o.e) o4.o.e();
        S.forcePick = undefined;
        const e4 = T.last('pickpocket');
        T.ff(16);
        out.caught = { detail: e4 && e4.detail, status: e4 ? e4.status : null, wanted: g.police.wanted };
        return out;
    });
    log(`mugging and pockets: ${JSON.stringify(mug)}`);
    check(/demand their wallet/.test(mug.offer) && mug.hands === 'handsup' && mug.wallet.pickups >= 1 && mug.mugged.money === 120 && mug.mugged.entry !== null, `a frightened person does not hand the wallet over at gunpoint (${JSON.stringify(mug)})`);
    check(/threaten/.test(mug.offer2) && mug.fight.fighting >= 1 && mug.fight.hp < mug.fight.hp0, `nobody fights back (${JSON.stringify(mug.fight)}, "${mug.offer2}")`);
    check(/pick their pocket/.test(mug.offer3) && mug.picked.money === 95 && mug.picked.status === 0, `a pocket is not picked unseen (${JSON.stringify(mug.picked)}, "${mug.offer3}")`);
    check(mug.caught.status >= 2 && mug.caught.wanted >= 1 && /caught/.test(mug.caught.detail || ''), `a pickpocket who is felt is not reported (${JSON.stringify(mug.caught)})`);

    // ---------------------------------------------------------------- 6. vandalism and graffiti
    const vand = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, tools = C.tools, out = {};
        T.calm();
        const at = T.stand(T.quiet(1));
        const fx = Math.sin(at.yaw), fz = Math.cos(at.yaw);
        if (!W.L.has('bat')) W.L.give('bat', 0);
        if (!W.L.has('spraycan')) W.L.give('spraycan', 0);
        W.equip('bat', true);
        T.ff(0.2);
        // a car: glass, then bodywork
        const car = g.spawnCar('saloon', at.x + fx * 2.0, at.z + fz * 2.0, at.yaw + Math.PI / 2, { paint: 0x808890 });
        car.controls.handbrake = 1; car.npc = true; car.npcBrake = true; car.wokeAt = g.realTime;
        T.ff(0.3);
        const s0 = tools.smashed;
        for (let i = 0; i < 3; i++) { W.punchT = 0; W.punch(); T.ff(0.6); }
        out.car = { smashed: tools.smashed - s0, panes: Object.values(car.paneState || {}).filter((x) => x > 0).length, damage: +car.damage.toFixed(3), entry: !!T.last('vandalism') };
        g.removeVehicle(car);
        // a parking meter
        const m = C.places.meters.find((x) => !x.broken);
        T.foot(m.x - 0.9, m.z, Math.PI / 2);
        const money0 = g.money;
        W.punchT = 0; W.punch(); T.ff(0.6);
        out.meter = { broken: m.broken, coins: g.money - money0 };
        // a shop window
        const s = C.places.stores[3], yaw = Math.atan2(-s.out.x, -s.out.z);
        T.foot(s.wall.x + s.out.x * 1.0 + s.out.z * 2.5, s.wall.z + s.out.z * 1.0 - s.out.x * 2.5, yaw);
        const w0 = s.box.windows || 0;
        // (the land there may have been dropped while the player was elsewhere: wait for it to be built again)
        for (let k = 0; k < 60 && !g.world.colliders.query(s.wall.x - s.out.x, s.wall.z - s.out.z, 2).some((c) => c.hx > 2 || c.hz > 2); k++) T.ff(0.25);
        T.foot(s.wall.x + s.out.x * 1.0 + s.out.z * 2.5, s.wall.z + s.out.z * 1.0 - s.out.x * 2.5, yaw);
        W.punchT = 0; W.punch(); T.ff(0.6);
        const e = T.last('vandalism');
        out.window = { broken: (s.box.windows || 0) - w0, detail: e && e.detail, alarms: C.alarms.length };
        // a tag on the wall (beside the window just smashed, which is a hole now: a stretch of wall the can meets)
        for (const along of [5, -5, 7, -7, 3.5, -3.5, 9]) {
            const x = s.wall.x + s.out.x * 1.0 + s.out.z * along, z = s.wall.z + s.out.z * 1.0 - s.out.x * along;
            W.solidCast = true;
            const H = W.cast(x, g.world.groundAt(x, z, 500) + 1.6, z, -s.out.x, 0, -s.out.z, 2.4, {});
            W.solidCast = false;
            if (H.kind === 'static' && !H.ref.prop && !H.ref.tree && !H.ref.parked) { T.foot(x, z, yaw); break; }
        }
        W.equip('spraycan', true);
        T.ff(0.2);
        g.rig.yaw = yaw; g.rig.pitch = 0;
        T.ff(0.1);
        const t0 = tools.tags, paint0 = W.item().mag;
        g.input.buttons = 1; g.input.state.fire = 1;
        T.ff(3.2);
        g.input.buttons = 0; g.input.state.fire = 0;
        const gr = T.last('graffiti');
        out.tag = { tags: tools.tags - t0, paint: Math.round(paint0 - W.item().mag), entry: !!gr, visible: tools.tagMeshes.filter((x) => x.visible).length };
        return out;
    });
    await pic('crime_graffiti', { dx: 2.2, dy: 1.6, dz: 2.2, pitch: -0.05 });
    log(`vandalism: ${JSON.stringify(vand)}`);
    check(vand.car.smashed >= 2 && (vand.car.panes >= 1 || vand.car.damage > 0) && vand.car.entry, `a bat does not smash up a car (${JSON.stringify(vand.car)})`);
    check(vand.meter.broken && vand.meter.coins > 0, `a parking meter is not broken open (${JSON.stringify(vand.meter)})`);
    check(vand.window.broken === 1 && /shop window/.test(vand.window.detail || ''), `a shop window does not break (${JSON.stringify(vand.window)})`);
    check(vand.tag.tags === 1 && vand.tag.paint > 5 && vand.tag.entry && vand.tag.visible >= 1, `a spray can does not tag a wall (${JSON.stringify(vand.tag)})`);

    // ---------------------------------------------------------------- 7. vehicle crimes
    // what a car is decides how it is stolen
    const info = await ev(() => {
        const V = __m['crime/cartheft.js'], out = {};
        for (const k of ['mustang65', 'beetle', 'crownvic', 'hatch', 'saloon', 'model3', 'eclass', 'super', 'van']) { const i = V.vehicleInfo(k); out[k] = `${i.year} ${i.tier} ${i.securityLevel} ${i.era}`; }
        out.tools = Object.keys(V.TOOLS);
        return out;
    });
    log(`vehicles: ${JSON.stringify(info)}`);
    check(/ old$/.test(info.mustang65) && / Classic /.test(info.mustang65) && / keyed$/.test(info.crownvic) && / modern$/.test(info.model3) && / exotic$/.test(info.super) && /Supercar/.test(info.super) && /Commercial/.test(info.van) && info.tools.length === 6, `vehicles are not sorted by year, tier and security into eras (${JSON.stringify(info)})`);
    const cars = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, TH = C.theft, out = {};
        T.calm();
        W.equip(null, true);
        TH.auto = false;
        // a parked car, taken for a keyed one of about 2005 with an alarm: the window, the panel, the cylinder
        const pick = (skip) => { let pc = null, bd = 1e9; const P = g.player.pos; for (const b of g.parked.buckets.values()) for (const c of b) { if (c.taken || c === skip || c.jobSlot || !g.people.seq.hasDoors(c.kind)) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d > 30 && d < bd) { bd = d; pc = c; } } return pc; };
        window.__pick = pick;
        const pc = pick(null);
        out.parked = !!pc;
        if (!pc) return out;
        Object.assign(TH.sec(pc), { era: 'keyed', year: 2005, securityLevel: 2, open: false, alarm: true, key: false });
        TH.kits[g.who] = {};
        TH.give('driver');
        const yaw = pc.rot;
        T.foot(pc.x + Math.cos(yaw) * 2.2, pc.z - Math.sin(yaw) * 2.2, yaw);
        out.offer = T.offer().text;
        const seq = g.people.seq;
        out.key = seq.onKey();
        out.kind = seq.kind;
        for (let i = 0; i < 80 && seq.active; i++) T.ff(0.25);
        const car = g.vehicle;
        T.ff(0.8);
        const mini = C.burglary.mini;
        out.in = { mode: g.mode, locked: car && car.locked, job: TH.job && TH.job.stage, steps: TH.job && TH.job.steps, mini: mini.cur && mini.cur.kind, title: mini.cur && mini.cur.title, alarm: C.alarms.length, panes: car ? Object.values(car.paneState).filter((x) => x === 2).length : 0, log: seq.log.slice(-2) };
        // it will not move until it has been started
        if (car) { g.input.state.throttle = 1; T.ff(0.4); out.stuck = +car.speed.toFixed(2); g.input.state.throttle = 0; }
        // the camera has come into the cockpit and the hands are at the dash
        const cam = g.camera.position, seat = car && car.group.position;
        out.view = { k: +TH.cam.k.toFixed(2), d: car ? +cam.distanceTo(seat).toFixed(2) : -1, hand: !!TH.hand, handD: TH.hand ? +TH.hand.distanceTo(cam).toFixed(2) : -1 };
        window.__stolen = car;
        return out;
    });
    await pic('crime_hotwire', null);
    const cars2 = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, TH = C.theft, out = {}, car = window.__stolen;
        if (!car) return out;
        const skill0 = TH.skill, uses0 = TH.kit.driver;
        TH.auto = true;
        if (C.burglary.mini.cur) C.burglary.mini.cur.auto = true;
        T.ff(6);
        const e = T.last('cartheft');
        out.started = { hotwired: !!car.hotwired, mini: C.burglary.mini.active, stolen: !!car.stolen, plate: car.plate, entry: e && e.detail, free: !car.setControls, skill: TH.skill > skill0, wear: uses0 - (TH.kit.driver || 0), cam: +TH.cam.k.toFixed(2) };
        // an old one: a shim at the door (no glass broken), the column cover, the wires
        T.calm();
        g.exitVehicle(true); g.player.knock = 0;
        const pc = window.__pick(null);
        Object.assign(TH.sec(pc), { era: 'old', year: 1978, securityLevel: 1, open: false, alarm: false, key: false });
        TH.give('shim');
        T.foot(pc.x + Math.cos(pc.rot) * 2.2, pc.z - Math.sin(pc.rot) * 2.2, pc.rot);
        const o = T.offer();
        out.oldOffer = o.text;
        if (o.o && o.o.e) o.o.e();
        out.door = { job: TH.job && TH.job.stage, mini: C.burglary.mini.cur && C.burglary.mini.cur.title, freeze: C.freeze };
        // (the view over the shoulder, looked at while the lock is still being worked: it
        // plays itself only after that, or a lucky shim has the door open before the look)
        const lock = C.burglary.mini.cur;
        if (lock) lock.auto = false;
        T.ff(0.6);
        out.doorView = { k: +TH.cam.k.toFixed(2), hand: !!TH.hand };
        if (lock) lock.auto = true;
        const seq = g.people.seq;
        for (let i = 0; i < 40 && (C.burglary.mini.active || !seq.active) && g.mode === 'foot'; i++) T.ff(0.25);
        for (let i = 0; i < 80 && seq.active; i++) T.ff(0.25);
        T.ff(6);
        const old = g.vehicle;
        out.old = old ? { mode: g.mode, hotwired: !!old.hotwired, panes: Object.values(old.paneState).filter((x) => x === 2).length, shim: TH.kit.shim, kind: seq.log.slice(-2) } : { mode: g.mode };
        // a modern one: the key is copied from its owner, and then it opens and starts
        T.calm();
        if (g.mode === 'drive') { g.exitVehicle(true); g.player.knock = 0; }
        const pm = window.__pick(null);
        Object.assign(TH.sec(pm), { era: 'modern', year: 2021, securityLevel: 3, open: false, alarm: true, key: false });
        T.foot(pm.x + Math.cos(pm.rot) * 2.2, pm.z - Math.sin(pm.rot) * 2.2, pm.rot);
        TH.give('cloner'); TH.owners = true;
        out.modernOffer = T.offer().text;
        const owner = TH.sec(pm).owner;
        out.owner = !!owner && owner.fobFor === pm;
        if (owner) {
            T.foot(owner.x + 1.2, owner.z, 0);
            const o2 = T.offer();
            out.cloneOffer = o2.text;
            if (o2.o && o2.o.e) o2.o.e();
            out.cloning = C.burglary.mini.cur && C.burglary.mini.cur.kind;
            T.ff(4);
            out.cloned = { key: TH.sec(pm).key, uses: TH.kit.cloner };
            T.foot(pm.x + Math.cos(pm.rot) * 2.2, pm.z - Math.sin(pm.rot) * 2.2, pm.rot);
            T.ff(0.3);
            seq.onKey();
            for (let i = 0; i < 80 && seq.active; i++) T.ff(0.25);
            T.ff(0.5);
            const m = g.vehicle;
            out.modern = m ? { hotwired: !!m.hotwired, panes: Object.values(m.paneState).filter((x) => x === 2).length, alarms: C.alarms.length } : null;
        }
        // an exotic with nothing to start it: it says what it needs
        T.calm();
        if (g.mode === 'drive') { g.exitVehicle(true); g.player.knock = 0; }
        const px = window.__pick(null);
        Object.assign(TH.sec(px), { era: 'exotic', year: 2022, securityLevel: 5, open: true, alarm: false, key: false });
        T.foot(px.x + Math.cos(px.rot) * 2.2, px.z - Math.sin(px.rot) * 2.2, px.rot);
        T.ff(0.2);
        seq.onKey();
        for (let i = 0; i < 80 && seq.active; i++) T.ff(0.25);
        T.ff(1);
        out.exotic = { need: T.offer().text, started: !!(g.vehicle && g.vehicle.hotwired) };
        // back to the first car for what follows
        if (g.mode === 'drive') { g.exitVehicle(true); g.player.knock = 0; }
        TH.auto = false;
        const cp = car.group.position;
        T.foot(cp.x + Math.cos(car.yaw) * 2.2, cp.z - Math.sin(car.yaw) * 2.2, car.yaw);
        g.enterVehicle(car, true);
        T.ff(0.2);
        // known by its plate: a patrol car that sees it gives chase
        T.calm();
        e.status = 2;
        car.theft = e;
        const p = car.group.position;
        const cop = g.spawnCar('police', p.x + Math.sin(car.yaw) * 14, p.z + Math.cos(car.yaw) * 14, car.yaw, { paint: 0x111111 });
        g.police.addUnit(cop);
        T.ff(0.5);
        out.joy = { entry: !!T.last('joyriding'), wanted: g.police.wanted };
        T.calm();
        // the chop shop
        const c = C.places.chops[0], m = c.marker;
        car.place(m.x, g.world.groundAt(m.x, m.z), m.z, 0);
        car.vel.set(0, 0, 0); car.syncVisual(1, 0);
        const oc = T.offer(), CC = C.carcrime;
        out.chop = { text: oc.text, price: CC.price(car) };
        const money0 = g.money;
        if (oc.o && oc.o.e) oc.o.e();
        out.sold = { got: g.money - money0, mode: g.mode, gone: !g.vehicles.includes(car), sold: CC.sold };
        // your own car is not for sale
        g.ownCar.place(m.x, g.world.groundAt(m.x, m.z), m.z, 0);
        g.ownCar.syncVisual(1, 0);
        g.enterVehicle(g.ownCar, true);
        out.own = T.offer().text;
        // hit and run
        T.calm();
        const v = g.vehicle, q = T.ped(0, 3);
        const lane = g.laneSpot(T.quiet(0), 0.5);
        v.place(lane.x, g.world.groundAt(lane.x, lane.z), lane.z, lane.yaw);
        v.syncVisual(1, 0);
        q.x = lane.x + Math.sin(lane.yaw) * 4; q.z = lane.z + Math.cos(lane.yaw) * 4;
        const watcher = T.ped(0, 0); watcher.x = lane.x - Math.cos(lane.yaw) * 7; watcher.z = lane.z + Math.sin(lane.yaw) * 7; watcher.yaw = Math.atan2(lane.x - watcher.x, lane.z - watcher.z);
        v.vel.set(Math.sin(lane.yaw) * 9, 0, Math.cos(lane.yaw) * 9); v.speed = 9;
        g.onPedHit(q, v);
        const e1 = T.last('pedhit');
        v.vel.set(0, 0, 0);
        T.ff(0.2);
        out.hit = e1 && { status: e1.status, hits: CC.hits.length };
        // drives on
        v.place(lane.x + Math.sin(lane.yaw) * 70, g.world.groundAt(lane.x, lane.z), lane.z + Math.cos(lane.yaw) * 70, lane.yaw);
        v.vel.set(0, 0, 0);
        v.syncVisual(1, 0);
        T.ff(0.3);
        out.run = e1 && { type: e1.type, name: e1.name, hitrun: C.stats.hitrun };
        // at speed it kills
        T.calm();
        const q2 = T.ped(0, 3);
        v.vel.set(Math.sin(lane.yaw) * 24, 0, Math.cos(lane.yaw) * 24); v.speed = 24;
        g.onPedHit(q2, v);
        const k = T.last('manslaughter');
        out.kill = { dead: q2.mode, entry: !!k };
        v.vel.set(0, 0, 0); v.speed = 0;
        // losing the police goes on the record
        T.calm();
        g.police.wanted = 2; CC.noEvade = false; T.ff(0.1); g.police.wanted = 0; T.ff(0.1);
        out.evade = { entry: !!T.last('evading'), escapes: C.stats.escapes };
        return out;
    });
    log(`cars: ${JSON.stringify(cars)} ${JSON.stringify(cars2)}`);
    check(cars.parked && /pick the door lock|Lock picks/.test(cars.offer) && cars.key && cars.kind === 'breakin' && cars.in.mode === 'drive' && cars.in.panes >= 1 && cars.in.alarm >= 1 && cars.in.log.includes('breakin:done'), `a keyed car is not broken into through its window, with its alarm (${JSON.stringify(cars)})`);
    check(cars.in.job === 'seat' && cars.in.steps.join() === 'panel,punch' && cars.in.mini === 'hold' && cars.stuck < 0.5 && cars.view.k > 0.8 && cars.view.d < 3 && cars.view.hand && cars.view.handD < 1.1, `in the seat there is no panel to pull, no cockpit view and no hands at the dash (${JSON.stringify(cars)})`);
    check(cars2.started && cars2.started.hotwired && !cars2.started.mini && cars2.started.free && cars2.started.stolen && /broke into/.test(cars2.started.entry || '') && cars2.started.skill && cars2.started.wear === 1, `the punch driver does not start a keyed car, wear, and teach the hand (${JSON.stringify(cars2.started)})`);
    check(/door shim/.test(cars2.oldOffer) && cars2.door.job === 'door' && cars2.door.mini === 'DOOR SHIM' && cars2.door.freeze && cars2.doorView.k > 0.5 && cars2.doorView.hand && cars2.old.mode === 'drive' && cars2.old.hotwired && cars2.old.panes === 0 && cars2.old.shim === 9, `an old car is not opened with a shim and started from its wires (${JSON.stringify(cars2.oldOffer)} ${JSON.stringify(cars2.door)} ${JSON.stringify(cars2.doorView)} ${JSON.stringify(cars2.old)})`);
    check(cars2.owner && /signal cloner/.test(cars2.modernOffer) && /copy their car key/.test(cars2.cloneOffer || '') && cars2.cloning === 'steady' && cars2.cloned.key && cars2.cloned.uses === 9 && cars2.modern && cars2.modern.hotwired && cars2.modern.panes === 0 && cars2.modern.alarms === 0, `a modern car is not taken with its owner's key copied (${JSON.stringify(cars2.modernOffer)} ${JSON.stringify(cars2.cloneOffer)} ${JSON.stringify(cars2.cloned)} ${JSON.stringify(cars2.modern)})`);
    check(/master programmer/.test(cars2.exotic.need) && !cars2.exotic.started, `an exotic starts without its key or the master programmer (${JSON.stringify(cars2.exotic)})`);
    check(cars2.joy && cars2.joy.entry && cars2.joy.wanted >= 1, `a stolen car that was reported is not known by its plate (${JSON.stringify(cars2.joy)})`);
    check(cars2.sold && /sell this/.test(cars2.chop.text) && cars2.sold.got === cars2.chop.price && cars2.sold.got >= 150 && cars2.sold.gone && cars2.sold.mode === 'foot' && /your own car/.test(cars2.own), `the chop shop does not buy a stolen car by model (${JSON.stringify(cars2)})`);
    check(cars2.hit && cars2.hit.status >= 1 && cars2.run && cars2.run.type === 'hitrun' && cars2.kill.dead === 'dead' && cars2.kill.entry, `knocking someone down, driving on, and killing at speed are not three different crimes (${JSON.stringify(cars2)})`);
    check(cars2.evade && cars2.evade.entry && cars2.evade.escapes >= 1, `losing the police is not on the record (${JSON.stringify(cars2.evade)})`);

    // carjacking: the driver is hauled out; a car that was seen taken is no disguise; F gets out of it again
    const jack = await ev(() => {
        const g = window.__NH, C = g.crimes, T = window.__T, out = {};
        T.calm();
        const e = T.quiet(1), lane = g.laneSpot(e, 0.5);
        g.parked.clearAround(lane.x, lane.z, 10);
        const car = g.spawnCar('civic', lane.x, lane.z, lane.yaw, { paint: 0xd8dade });
        car.hasDriver = true; car.npc = true; car.controls.handbrake = 1; car.controls.brake = 1; car.npcBrake = true; car.wokeAt = g.realTime;
        const lx = Math.cos(lane.yaw), lz = -Math.sin(lane.yaw), fx = Math.sin(lane.yaw), fz = Math.cos(lane.yaw);
        T.foot(lane.x + lx * 2.6 - fx * 1.5, lane.z + lz * 2.6 - fz * 1.5, lane.yaw);
        T.ff(0.2);
        const shaken = C.stats.shaken || 0;
        out.took = g.people.seq.onKey();
        for (let i = 0; i < 40 && g.people.seq.active; i++) T.ff(0.5);
        T.ff(0.6);
        const en = T.last('carjack');
        out.in = { mode: g.mode, mine: g.vehicle === car, entry: en && en.status, theft: !!en && car.theft === en, wanted: g.police.wanted, plate: !!C.response.desc && C.response.desc.plate === car.plate, shaken: (C.stats.shaken || 0) - shaken, log: g.people.seq.log.slice(-3) };
        // F in the seat: out again
        out.key = g.people.seq.onKey();
        for (let i = 0; i < 40 && g.people.seq.active; i++) T.ff(0.5);
        out.out = { mode: g.mode, speed: +car.speed.toFixed(1), log: g.people.seq.log.slice(-2) };
        T.calm();
        if (g.mode === 'drive') T.foot(lane.x + lx * 3, lane.z + lz * 3, lane.yaw);
        g.removeVehicle(car);
        return out;
    });
    log(`carjacking: ${JSON.stringify(jack)}`);
    check(jack.took && jack.in.mode === 'drive' && jack.in.mine && jack.in.entry >= 3 && jack.in.theft && jack.in.wanted >= 1 && jack.in.plate && jack.in.shaken === 0, `hauling a driver out is not a carjacking the police know the car of (${JSON.stringify(jack)})`);
    check(jack.out.mode === 'foot', `F does not get the player out of a car that was taken (${JSON.stringify(jack)})`);

    // ---------------------------------------------------------------- 8. the police: description, road blocks, helicopter, arrest
    const heat = await ev(() => {
        const g = window.__NH, C = g.crimes, T = window.__T, R = C.response, out = {};
        T.calm();
        T.stand(T.quiet(0));
        // described on foot; in other clothes they do not know her
        R.describe();
        g.police.wanted = 2; g.police.lastSeen.copy(g.player.pos);
        T.ff(0.4);
        out.line = R.line;
        out.fits = R.matches();
        g.roster.cur.wardrobe.push('suit');
        g.roster.wear('suit');
        out.fits2 = R.matches();
        T.ff(0.3);
        out.shaken = { wanted: g.police.wanted, shaken: C.stats.shaken, shirt: g.people.playerFig.look.shirt };
        g.roster.wear('own');
        // a patrol car far off does not know the player in another car; close up it does
        R.desc = { shirt: 1, pants: 2, car: 'saloon', name: 'x', paint: 0xffffff, plate: 'ZZZ 999' };
        g.police.wanted = 1;
        out.far = R.recognise(null, 60); out.near = R.recognise(null, 10);
        T.calm();
        // four stars at the wheel: a road block ahead, with spikes
        g.enterVehicle(g.ownCar, true);
        const v = g.vehicle, e = T.quiet(2), lane = g.laneSpot(e, 0.5);
        v.place(lane.x, g.world.groundAt(lane.x, lane.z), lane.z, lane.yaw);
        v.vel.set(Math.sin(lane.yaw) * 20, 0, Math.cos(lane.yaw) * 20); v.speed = 20;
        g.police.wanted = 4; g.police.lastSeen.copy(v.group.position);
        out.block = R.roadBlock();
        const b = R.blocks[0];
        out.blocks = b ? { n: R.blocks.length, cars: b.cars.length, strip: b.strip.visible, held: g.police.units.filter((u) => u.block && u.hold).length, dist: Math.round(Math.hypot(b.x - lane.x, b.z - lane.z)) } : null;
        if (b) {
            // up to the spikes, and over them
            v.place(b.sx - b.ex * 9 * Math.sign((lane.x - b.sx) * -b.ex + (lane.z - b.sz) * -b.ez || 1), g.world.groundAt(b.sx, b.sz), b.sz - b.ez * 9 * Math.sign((lane.x - b.sx) * -b.ex + (lane.z - b.sz) * -b.ez || 1), lane.yaw);
            v.vel.set(0, 0, 0); v.speed = 0;
        }
        return out;
    });
    await pic('crime_roadblock', { dx: -6, dy: 6, dz: -6, pitch: -0.45 });
    const heat2 = await ev(() => {
        const g = window.__NH, C = g.crimes, T = window.__T, R = C.response, out = {};
        const v = g.vehicle, b = R.blocks[0];
        if (b) {
            v.place(b.sx, g.world.groundAt(b.sx, b.sz), b.sz, Math.atan2(b.ex, b.ez));
            v.syncVisual(1, 0);
            v.vel.set(b.ex * 12, 0, b.ez * 12); v.speed = 12;
            R.update(0.05, g);
            out.spiked = v.wheels.filter((w) => w.flat).length;
        }
        g.ownCar.repair();
        v.vel.set(0, 0, 0);
        // five stars: the helicopter
        g.police.wanted = 5; g.police.spawnTimer = 0;
        T.ff(1.0);
        out.heli = R.heli ? { visible: R.heliMesh.visible, beam: R.beam.visible, alt: Math.round(R.heli.y - g.playerPos().y) } : null;
        T.ff(9);
        out.heli2 = R.heli ? { d: Math.round(Math.hypot(R.heli.x - g.playerPos().x, R.heli.z - g.playerPos().z)), sees: R.heli.sees, units: g.police.units.length } : null;
        return out;
    });
    await pic('crime_five_stars', { dx: -16, dy: 4, dz: -24, pitch: 0.3 });
    const heat3 = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, R = C.response, out = {};
        // arrest: hands up, and a patrol car that comes for her
        T.calm();
        T.ff(0.2);
        const at = T.stand(T.quiet(0));
        W.L.give('ak47', 1);
        C.burglary.swag.push(['Jewellery', 420]);
        const e = C.report('vandalism', g.player.pos, { immediate: true, detail: 'for the test' });
        g.money = 50000; g.hour = 10;
        g.police.wanted = 3; g.police.gunCrime = true; g.police.lastSeen.copy(g.player.pos);
        R.surrender();
        T.ff(0.3);
        out.up = { handsUp: R.handsUp, gun: g.police.gunCrime, clip: g.people.playerAnim.upper && g.people.playerAnim.upper.name, cur: W.current };
        const cop = g.spawnCar('police', at.x + Math.sin(at.yaw) * 7, at.z + Math.cos(at.yaw) * 7, at.yaw + Math.PI, { paint: 0x111111 });
        cop.controls.handbrake = 1;
        g.police.addUnit(cop);
        g.police.units[g.police.units.length - 1].hold = true;
        T.ff(4);
        out.arrest = { wanted: g.police.wanted, guns: W.L.count(), swag: C.burglary.swag.length, fine: 50000 - g.money, hour: +g.hour.toFixed(1), arrests: C.stats.arrests, status: e.status, convicted: C.record.filter((x) => x.status === 4).length, msg: document.getElementById('msg').textContent };
        const st = g.world.content.spots.police.map((s) => Math.hypot(s.x - g.player.pos.x, s.z - g.player.pos.z));
        out.station = Math.round(Math.min(...st));
        T.calm();
        // the record screen, from the pause menu
        g.pause();
        g.ui.handlers.record();
        out.record = { screen: g.ui.current, rows: document.querySelectorAll('#recordbody tr').length, title: document.getElementById('recordtitle').textContent, button: !!document.querySelector('#pausemenu button[data-act="record"]') };
        return out;
    });
    await pic('crime_record', null);
    const shop = await ev(() => {
        const g = window.__NH, C = g.crimes, W = g.weapons, T = window.__T, out = {};
        g.ui.pop(); g.resume();
        // the hardware shop: everything was taken at the arrest, so buy it again
        const h = C.places.hardware[0], m = h.marker;
        T.foot(m.x, m.z, 0);
        g.money = 1000;
        m.use();
        out.open = { state: g.state, screen: g.ui.current, rows: document.querySelectorAll('#storebody .item').length, title: document.getElementById('storetitle').textContent };
        for (const id of ['jerrycan', 'lighter', 'molotov', 'bat']) { const b = document.querySelector(`#storebody button[data-do="buy"][data-v="${id}"]`); if (b) b.click(); }
        out.bought = { has: ['jerrycan', 'lighter', 'molotov', 'bat'].filter((id) => W.L.has(id)).length, spent: 1000 - g.money };
        return out;
    });
    await pic('crime_hardware', null);
    const shop2 = await ev(() => {
        const g = window.__NH, C = g.crimes, T = window.__T, out = {};
        C.screen.close();
        out.closed = g.state;
        const c = C.places.clothes[0];
        T.foot(c.marker.x, c.marker.z, 0);
        c.marker.use();
        const b = document.querySelector('#storebody button[data-do="outfit"][data-v="hoodie"]');
        if (b) b.click();
        out.clothes = { wearing: g.roster.cur.outfit, shirt: g.people.playerFig.look.shirt, owned: g.roster.cur.wardrobe.includes('hoodie') };
        C.screen.close();
        g.roster.wear('own');
        return out;
    });
    log(`heat: ${JSON.stringify(heat)} ${JSON.stringify(heat2)}`);
    log(`arrest and record: ${JSON.stringify(heat3)}`);
    log(`shops: ${JSON.stringify(shop)} ${JSON.stringify(shop2)}`);
    check(/Looking for: sky-blue top/.test(heat.line) && heat.fits && !heat.fits2 && heat.shaken.wanted === 0 && heat.shaken.shaken >= 1 && heat.shaken.shirt === 0x15171c, `other clothes do not shake off a description (${JSON.stringify(heat)})`);
    check(heat.far === false && heat.near === true, `a patrol car knows the player at any distance whatever they were told (${JSON.stringify(heat)})`);
    check(heat.block && heat.blocks && heat.blocks.cars === 2 && heat.blocks.strip && heat.blocks.held === 2 && heat.blocks.dist > 80 && heat2.spiked >= 2, `no road block with spikes at four stars (${JSON.stringify(heat)} ${JSON.stringify(heat2)})`);
    check(heat2.heli && heat2.heli.visible && heat2.heli.beam && heat2.heli2 && heat2.heli2.d < 80, `no helicopter at five stars (${JSON.stringify(heat2)})`);
    check(heat3.up.handsUp && !heat3.up.gun && heat3.up.clip === 'handsup' && heat3.up.cur === null, `U does not put the hands up (${JSON.stringify(heat3.up)})`);
    check(heat3.arrest.wanted === 0 && heat3.arrest.guns === 0 && heat3.arrest.swag === 0 && heat3.arrest.fine > 250 && heat3.arrest.arrests === 1 && heat3.arrest.status === 4 && heat3.arrest.hour > 12 && heat3.station < 30, `an arrest does not fine, disarm and hold the player (${JSON.stringify(heat3.arrest)}, ${heat3.station} m from a station)`);
    check(heat3.record.screen === 'record' && heat3.record.rows >= 10 && /Mara Vance/.test(heat3.record.title) && heat3.record.button, `the criminal record screen does not list the crimes (${JSON.stringify(heat3.record)})`);
    check(shop.open.state === 'modal' && shop.open.screen === 'store' && shop.open.rows >= 8 && shop.bought.has === 4 && shop.bought.spent > 100 && shop2.closed === 'playing', `the hardware shop does not sell petrol, a lighter, petrol bombs and a bat (${JSON.stringify(shop)} ${JSON.stringify(shop2)})`);
    check(shop2.clothes.wearing === 'hoodie' && shop2.clothes.shirt === 0x6e737b && shop2.clothes.owned, `the clothes shop does not sell an outfit (${JSON.stringify(shop2.clothes)})`);
}
