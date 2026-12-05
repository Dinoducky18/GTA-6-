// The controller and the keys, the rest (the core is gamepad.mjs):
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/gamepad_more.mjs [folder for pictures] [--only miami|vegas]
// With a fake standard pad (web/test/lib/pad.mjs), in Miami: the title's list of cities; a boat, a
// plane and a helicopter (throttle or collective, the stick, the pedals, and that they move); the
// sticks swapped and the look turned round; the wardrobe, a clothes shop and a heist's planning board
// with the d-pad, A and B; a lock-picking game's line of controls; light aim assist; a venue's game
// (the bench press of a gym) played with A, if a gym is near enough to be built.
// In Las Vegas (?city=lasvegas): a slot machine, roulette and blackjack played for a round or more
// with the pad alone (stake, bet, spin, deal, hit or stand, leave), then with the keyboard alone.
// A table of the checks is printed at the end. Exit code 1 on any failure or page error.
import { openPad, B, wrap } from './lib/pad.mjs';

const only = (() => { const i = process.argv.indexOf('--only'); return i > 0 ? process.argv[i + 1] : ''; })();
const T = await openPad({ name: 'gamepad_more', out: process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null });
const { page, check, note, read, until, btn, axis, tap, mtap, waitFrames, part } = T;

if (only !== 'vegas') {
await T.boot();
// ---------------------------------------------------------------- the title's list of cities
part('title: the list of cities');
await T.hook();
const hasCity = await read(() => !!document.getElementById('btn-city'));
if (hasCity) {
    await page.evaluate(() => document.getElementById('btn-play').focus());
    check(await T.padTo(B.DOWN, '#btn-city', '', 6), 'the d-pad reaches "City" on the title menu');
    await mtap(B.A);
    check(await read(() => !document.getElementById('citybox').classList.contains('hidden')) && await T.focusIs('#citybox button'), 'A opens the list of cities, the focus goes into it');
    await mtap(B.DOWN); await mtap(B.DOWN); await mtap(B.DOWN); await mtap(B.UP);
    check(await T.focusIs('#citybox button'), 'the d-pad stays inside the list');
    await mtap(B.B);
    check(await read(() => document.getElementById('citybox').classList.contains('hidden')) && await T.focusIs('#btn-city'), 'B closes it, the focus is back on "City"');
    await page.evaluate(() => document.getElementById('btn-city').click());
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Escape'); await waitFrames(2);
    check(await read(() => document.getElementById('citybox').classList.contains('hidden') && window.__NH.state === 'title'), 'with the keyboard: Esc closes it');
} else note('no list of cities in this build');
check(await T.playFromTitle(), 'A on Play starts the game');
if (await read(() => window.__NH.mode === 'drive')) { await page.evaluate(() => window.__NH.exitVehicle(true)); await until(() => window.__NH.mode === 'foot', 60000); }

// ---------------------------------------------------------------- a boat, a plane, a helicopter
part('boat, plane, helicopter');
for (const kind of ['boat', 'plane', 'heli']) {
    const got = await page.evaluate((kind) => {
        const g = window.__NH, P = g.playerPos();
        if (g.mode === 'drive') g.exitVehicle(true);
        let best = null, bd = 1e9;
        for (const sl of g.fleet.slots) { if (sl.kind !== kind) continue; const d = Math.hypot(sl.x - P.x, sl.z - P.z); if (d < bd) { bd = d; best = sl; } }
        if (!best) return null;
        if (!best.vehicle) g.fleet.spawn(best);
        const v = best.vehicle;
        if (!v) return null;
        g.player.place(v.group.position.x + 2, v.group.position.y + 1, v.group.position.z, 0);
        g.enterVehicle(v, true);
        if (kind === 'heli') v.rpm01 = 1;
        return v.type;
    }, kind);
    if (!got) { note(`no ${kind} on this map: not driven`); continue; }
    await until(() => window.__NH.mode === 'drive', 20000);
    await waitFrames(5);
    const flying = kind !== 'boat';
    const p0 = await read(() => { const v = window.__NH.vehicle; return { x: v.group.position.x, y: v.group.position.y, z: v.group.position.z }; });
    await btn(B.RT, 1); await axis(0, 0.7); await axis(1, -0.6); await btn(B.RB, 1); await waitFrames(5);
    const s1 = await read(() => { const g = window.__NH, v = g.vehicle; return { ...g.input.state, c: { ...v.controls } }; });
    await axis(0, 0); await axis(1, 0); await btn(B.RB, 0);
    if (kind === 'boat') check(s1.throttle > 0.9 && s1.steer > 0.5 && s1.c.throttle > 0.9 && s1.c.steer > 0.5, `${got}: RT is the throttle, the left stick steers (throttle ${s1.c.throttle}, steer ${s1.c.steer.toFixed(2)})`);
    else if (kind === 'plane') check(s1.c.throttle > 0.9 && s1.c.roll > 0.5 && s1.c.pitch < -0.4 && s1.c.yaw > 0.9, `${got}: RT is the throttle, the left stick rolls and pitches, RB is the rudder (${JSON.stringify({ t: s1.c.throttle, roll: +s1.c.roll.toFixed(2), pitch: +s1.c.pitch.toFixed(2), yaw: s1.c.yaw })})`);
    else check(s1.up > 0.9 && s1.heliRoll > 0.5 && s1.pitch < -0.4 && s1.heliYaw > 0.9, `${got}: RT is the collective, the left stick the cyclic, RB a pedal (${JSON.stringify({ up: s1.up, roll: +s1.heliRoll.toFixed(2), pitch: +s1.pitch.toFixed(2), yaw: s1.heliYaw })})`);
    await btn(B.LB, 1); await waitFrames(3);
    const s2 = await read(() => { const g = window.__NH; return { yaw: g.input.state.yaw, hy: g.input.state.heliYaw }; });
    await btn(B.LB, 0);
    if (flying) check((kind === 'heli' ? s2.hy : s2.yaw) < -0.9, `${got}: LB is the other pedal`);
    // and it moves: the boat makes way, the aircraft's engine answers, the helicopter leaves the ground
    const went = await until((p) => { const v = window.__NH.vehicle; if (!v) return false; const q = v.group.position; return v.type === 'heli' ? q.y > p.y + 0.6 : v.type === 'plane' ? (v.throttle > 0.3 || Math.hypot(q.x - p.x, q.z - p.z) > 3) : Math.hypot(q.x - p.x, q.z - p.z) > 3; }, 90000, p0);
    await btn(B.RT, 0);
    check(went, kind === 'boat' ? `${got}: it makes way under RT` : kind === 'heli' ? `${got}: it leaves the ground under RT` : `${got}: the engine answers RT`);
    await btn(B.LT, 1); await waitFrames(3);
    const s3 = await read(() => ({ brake: window.__NH.input.state.brake, down: window.__NH.input.state.down }));
    await btn(B.LT, 0);
    check(s3.brake > 0.9 && s3.down > 0.9, `${got}: LT is ${flying ? 'throttle down, sink' : 'brake, reverse'}`);
    await page.evaluate(() => { const g = window.__NH; if (g.vehicle) { g.vehicle.vel.set(0, 0, 0); } g.exitVehicle(true); });
    await until(() => window.__NH.mode === 'foot', 20000);
    await page.evaluate(() => { const g = window.__NH; if (g.police) g.police.wanted = 0; });
}

// ---------------------------------------------------------------- the sticks swapped, the look turned round
part('sticks');
await page.evaluate(() => { const g = window.__NH, P = g.playerPos(); const sl = g.fleet.slots.find((s) => s.kind === 'car' || !s.kind); void sl; });
await axis(2, 0.8); await waitFrames(3);
let lk = await read(() => ({ x: window.__NH.input.state.lookX, mx: window.__NH.input.state.moveX }));
check(lk.x > 0 && lk.mx === 0, 'the right stick looks');
await page.evaluate(() => { window.__NH.settings.padInvertX = true; }); await waitFrames(3);
lk = await read(() => ({ x: window.__NH.input.state.lookX }));
check(lk.x < 0, 'Invert look left and right turns it round');
await page.evaluate(() => { window.__NH.settings.padInvertX = false; });
await axis(2, 0); await axis(3, 0.8); await waitFrames(3);
const ly0 = await read(() => window.__NH.input.state.lookY);
await page.evaluate(() => { window.__NH.settings.padInvert = true; }); await waitFrames(3);
const ly1 = await read(() => window.__NH.input.state.lookY);
check(ly0 > 0 && ly1 < 0, 'Invert look up and down turns it round');
await page.evaluate(() => { window.__NH.settings.padInvert = false; window.__NH.settings.padSwap = true; });
await axis(3, 0); await axis(2, 0.8); await waitFrames(3);
lk = await read(() => ({ x: window.__NH.input.state.lookX, mx: window.__NH.input.state.moveX }));
check(lk.mx > 0.5 && lk.x === 0, 'Sticks swapped: the right stick moves');
await axis(2, 0); await axis(0, 0.8); await waitFrames(3);
lk = await read(() => ({ x: window.__NH.input.state.lookX, mx: window.__NH.input.state.moveX }));
check(lk.x > 0 && lk.mx === 0, 'and the left stick looks');
await axis(0, 0);
await page.evaluate(() => { window.__NH.settings.padSwap = false; });
await waitFrames(3);

// ---------------------------------------------------------------- the wardrobe, a clothes shop, a heist board
part('shops and boards');
await page.evaluate(() => window.__NH.style.openWardrobe());
await waitFrames(8);
const fw0 = await T.focusText();
await mtap(B.DOWN); await waitFrames(2);
const fw1 = await T.focusText();
check(await read(() => window.__NH.style.mode === 'wardrobe') && fw1 !== fw0, `the d-pad moves through the wardrobe ("${fw0.slice(0, 30)}" -> "${fw1.slice(0, 30)}")`);
await mtap(B.B); await waitFrames(4);
check(await until(() => !window.__NH.style.mode, 5000), 'B leaves the wardrobe');
const shopOk = await page.evaluate(() => { const g = window.__NH, S = g.style, P = g.playerPos(); let site = null, bd = 1e9; for (const s of S.sites) { if (s.kind !== 'clothes') continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < bd) { bd = d; site = s; } } if (!site) return false; if (g.mode === 'drive') g.exitVehicle(true); g.player.place(site.x, g.world.groundAt(site.x, site.z, 500) + 0.05, site.z, 0); g.player.vel.set(0, 0, 0); window.__shop = site; return true; });
if (shopOk) {
    await waitFrames(6); await page.evaluate(() => window.__NH.style.open(window.__shop, 'tops'));
    await waitFrames(8);
    await mtap(B.DOWN); await mtap(B.DOWN);
    const fs0 = await T.focusText();
    await mtap(B.A); await waitFrames(3);
    check(!!fs0 && await read(() => window.__NH.style.mode === 'clothes'), `a clothes shop's list is worked with the d-pad and A ("${fs0.slice(0, 30)}")`);
    await mtap(B.RB); await waitFrames(2);
    check(await read(() => window.__NH.style.mode === 'clothes'), 'RB goes to the shop\'s next tab');
    for (let k = 0; k < 3 && await read(() => !!window.__NH.style.mode); k++) await mtap(B.B);
    check(await until(() => !window.__NH.style.mode, 5000), 'B leaves the shop');
} else note('no clothes shop on this map: not tried');
await waitFrames(4);
const board = await page.evaluate(() => { const g = window.__NH, M = g.missions; if (!M || !M.defs || !M.board) return null; const d = [...(M.defs.values ? M.defs.values() : Object.values(M.defs))].find((x) => x.kind === 'heist'); if (!d) return null; try { M.board(d.id); } catch (e) { return 'error ' + e.message; } return d.id; });
if (board && !String(board).startsWith('error')) {
    await waitFrames(8);
    const b0 = await T.focusText();
    await mtap(B.DOWN); await waitFrames(2);
    const b1 = await T.focusText();
    check(b0 !== b1, `a heist's planning board (${board}) is worked with the d-pad ("${b0.slice(0, 30)}" -> "${b1.slice(0, 30)}")`);
    for (let k = 0; k < 4 && await read(() => window.__NH.state !== 'playing'); k++) await mtap(B.B);
    check(await until(() => window.__NH.state === 'playing', 8000), 'B leaves the board');
} else note(`no heist board to open here (${board})`);

// ---------------------------------------------------------------- the pause menu's screens, each opened and left with the pad
part('pause menu screens');
for (const [label, id] of [['Save slots', 'saves'], ['Controls', 'controls'], ['Criminal record', 'record'], ['Property', 'property']]) {
    await page.evaluate(() => { const g = window.__NH; if (g.state !== 'playing') { g.ui.stack.length = 0; g.resume(); } });
    await until(() => window.__NH.state === 'playing', 8000); await waitFrames(3);
    await tap(B.START);
    await until(() => window.__NH.ui.current === 'pause', 15000);
    if (!(await T.padTo(B.DOWN, '#pausemenu button', `^${label}$`, 14))) { note(`no "${label}" in the pause menu of this build`); continue; }
    await mtap(B.A);
    const open = await until(() => window.__NH.ui.current !== 'pause' && window.__NH.state !== 'playing', 8000);
    const cur = await read(() => window.__NH.ui.current);
    const f0 = await T.focusText();
    await mtap(B.DOWN); await mtap(B.DOWN);
    const f1 = await T.focusText(), sc = await read((id) => { const r = document.getElementById(id); return r ? [...r.querySelectorAll('*')].some((e) => e.scrollTop > 0) : false; }, cur);
    await mtap(B.B); await waitFrames(2);
    const back = await until(() => window.__NH.ui.current === 'pause', 8000);
    check(open && back, `"${label}": A opens it (${cur}), ${f0 !== f1 ? 'the d-pad moves in it' : sc ? 'the d-pad scrolls it' : 'nothing to move to'}, B goes back`);
}
await page.evaluate(() => { const g = window.__NH; if (g.state !== 'playing') { g.ui.stack.length = 0; g.resume(); } });
await until(() => window.__NH.state === 'playing', 8000); await waitFrames(3);
// a gun shop, if the map has one to open
const gs = await page.evaluate(() => { const g = window.__NH, A = g.activities; const all = (A && (A.markers || A.list)) || []; const m = all.find ? all.find((x) => x && x.type === 'gunshop') : null; if (!m || !g.gunshop) return 'no gun shop marker found'; try { g.gunshop.open(m); } catch (e) { return 'error ' + e.message; } return g.state; });
if (gs === 'gunshop') {
    await waitFrames(6);
    const g0 = await T.focusText();
    await mtap(B.DOWN); await mtap(B.DOWN); await mtap(B.RIGHT);
    const g1 = await T.focusText();
    await mtap(B.RB); await waitFrames(2);
    check(g0 !== g1 && await read(() => window.__NH.state === 'gunshop'), `the gun shop is worked with the d-pad and RB ("${g0.slice(0, 24)}" -> "${g1.slice(0, 24)}")`);
    for (let k = 0; k < 4 && await read(() => window.__NH.state === 'gunshop'); k++) { await mtap(B.B); await waitFrames(2); }
    check(await until(() => window.__NH.state === 'playing', 8000), 'B leaves the gun shop');
} else note(`the gun shop was not opened here (${gs})`);

// ---------------------------------------------------------------- a crime's mini-game: its line of controls
part('lock picking');
const mini = await page.evaluate(() => { const g = window.__NH, m = g.crimes && g.crimes.burglary && g.crimes.burglary.mini; if (!m || !m.lock) return null; window.__mini = m; window.__miniDone = null; m.lock({ onDone: (ok) => { window.__miniDone = ok; } }); return true; });
if (mini) {
    await waitFrames(3);
    // X on the green: the pin is put under the pick, then X pressed
    let pins = 0;
    for (let k = 0; k < 12 && await read(() => window.__mini.active && window.__mini.cur && window.__mini.cur.kind === 'lock'); k++) {
        await page.evaluate(() => { const c = window.__mini.cur; c.m = c.c; c.dir = 0; c.speed = 0; });
        await tap(B.X); await waitFrames(2);
        pins = await read(() => (window.__mini.cur ? window.__mini.cur.pin : 99));
        if (pins >= 3) break;
    }
    check(await until(() => window.__miniDone === true, 15000), 'the lock is picked with X (three pins)');
    await page.evaluate(() => { window.__miniDone = null; window.__mini.hold({ onDone: (ok) => { window.__miniDone = ok; } }); });
    await waitFrames(3);
    await T.holdUntil(B.B, () => window.__miniDone !== null, 15000);
    check(await read(() => window.__miniDone === false), 'B held gives a mini-game up');
} else note('no burglary mini-game in this build: not tried');
await waitFrames(4);

// ---------------------------------------------------------------- aim assist
part('aim assist');
await page.evaluate(() => { const W = window.__NH.weapons; W.L.give('glock17', 4); W.equip('glock17'); });
await until(() => { const W = window.__NH.weapons; return !!W.item() && W.switchT <= 0; }, 20000);
const hadPed = await page.evaluate(() => {
    const g = window.__NH;
    const p = g.peds.list.find((q) => q.mode !== 'dead' && q.mode !== 'down');
    if (!p) return false;
    window.__assistPed = p;
    // (a person a little to the right of the cross, 12 m along the camera's line, put back there before every reading of the pad)
    const put = () => {
        const cam = g.camera, d = cam.getWorldDirection(new cam.position.constructor()), c = cam.position;
        const yaw = Math.atan2(d.x, d.z) - 0.035, x = c.x + Math.sin(yaw) * 12, z = c.z + Math.cos(yaw) * 12;
        const h = (p.look && p.look.height) || 1, ty = c.y + d.y * 12;
        p.x = x; p.z = z; p.y = ty - 1.25 * h; p.mode = 'idle'; p.speed = 0; p.dead = false;
    };
    const I = g.input, poll = I.poll;
    I.poll = function () { put(); return poll.call(this); };
    window.__unassist = () => { I.poll = poll; };
    return true;
});
if (hadPed) {
    await btn(B.LT, 1);
    const found = await until(() => !!window.__NH.padUi.assistLast, 20000);
    const as = await read(() => { const a = window.__NH.padUi.assistLast; return a ? { ax: +a.ax.toFixed(3), d: +a.d.toFixed(1) } : null; });
    check(found, `aim assist finds the person near the cross while LT aims (${JSON.stringify(as)})`);
    await btn(B.LT, 0); await waitFrames(2);
    await page.evaluate(() => { const I = window.__NH.input; I.setDevice('keyboard'); I.buttons |= 2; });
    await waitFrames(3);
    check(await read(() => window.__NH.input.state.aim > 0.5 && window.__NH.padUi.assistLast === null), 'no aim assist when aiming with the mouse');
    await page.evaluate(() => { window.__NH.input.buttons &= ~2; window.__unassist(); const p = window.__assistPed; if (p) p.mode = 'walk'; });
} else note('nobody on the street to aim at: aim assist not tried');
await axis(2, 0.5); await waitFrames(2); await axis(2, 0);

// ---------------------------------------------------------------- a venue's game with the pad: the bench press of a gym
part('venue game');
const venue = await page.evaluate(async () => {
    const g = window.__NH, V = g.venues;
    if (!V || !V.sites || !V.I) return 'no venues in this build';
    const frames = (n) => new Promise((res) => { const f0 = g.stats.frames; const t = setInterval(() => { if (g.stats.frames >= f0 + n) { clearInterval(t); res(); } }, 30); });
    const wait = async (fn, n) => { for (let k = 0; k < n; k++) { if (fn()) return true; await frames(4); } return fn(); };
    const P = g.playerPos();
    const list = V.sites.filter((s) => s.kind === 'gym').sort((a, b) => ((a.x - P.x) ** 2 + (a.z - P.z) ** 2) - ((b.x - P.x) ** 2 + (b.z - P.z) ** 2));
    for (const s of list.slice(0, 3)) {
        g.hour = 15; g.money = Math.max(g.money, 500); if (g.police) g.police.wanted = 0;
        if (g.mode === 'drive') g.exitVehicle(true);
        g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); V.timer = 0;
        if (!(await wait(() => !!s.venue, 60))) continue;
        g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); V.timer = 0;
        const id = s.venue.id;
        if (!(await wait(() => { const o = V.I.open.get(id); return !!(o && o.floors.has(0) && !o.job && V.rooms.has(id)); }, 200))) continue;
        const R = V.rooms.get(id), o = R.o, d = s.venue.door, y = o.B.storeys[0].floor;
        g.player.place(d.x - d.nx * 2.2, y + 0.02, d.z - d.nz * 2.2, 0);
        await frames(10);
        const it = R.F.items.find((q) => q.use === 'weights');
        if (!it) continue;
        V.I.handlers.weights.use(it, o);
        await frames(3);
        return V.cur ? 'ok' : 'the bench press did not start';
    }
    return 'no gym could be built near the start';
});
if (venue === 'ok') {
    await axis(2, 0.5); await waitFrames(2); await axis(2, 0); await waitFrames(2);
    const vk = await read(() => document.getElementById('vhkeys').innerHTML);
    check(/x-a/.test(vk) && !/Space/.test(vk.replace(/<[^>]+>/g, '')), `the game's line of controls names the pad's buttons (${vk.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').slice(0, 70)})`);
    const lane = await read(() => document.getElementById('vhlanes').innerHTML);
    check(/x-a/.test(lane), 'and its lane shows A');
    // A as each note meets the line: the page presses the pad's A for a frame when a note is due
    await page.evaluate(() => {
        const g = window.__NH, I = g.input, poll = I.poll; let was = false;
        I.poll = function () {
            const c = g.venues.cur; let due = false;
            if (c && c.nt) { const now = c.now(); for (let i = c.done; i < c.next; i++) if (c.ns[i] === 1 && Math.abs(c.nt[i] - now) < 0.1) due = true; }
            window.__pad.buttons[0] = due && !was ? 1 : 0; was = due || (was && window.__pad.buttons[0] === 1);
            if (!due) was = false;
            return poll.call(this);
        };
        window.__unvenue = () => { I.poll = poll; window.__pad.buttons[0] = 0; };
    });
    const hit = await until(() => { const c = window.__NH.venues.cur; return !c || c.hits >= 3; }, 120000);
    const vs = await read(() => { const c = window.__NH.venues.cur; return c ? { hits: c.hits, misses: c.misses } : null; });
    check(hit && vs && vs.hits >= 3, `the bench press is played with A alone (${JSON.stringify(vs)})`);
    await page.evaluate(() => window.__unvenue());
    // B held stops the game
    check(await T.holdUntil(B.B, () => !window.__NH.venues.cur && window.__NH.state === 'playing', 20000), 'B held stops the game, back on foot');
} else note(`a venue's game was not played: ${venue}`);
}

// ---------------------------------------------------------------- Las Vegas: the casino
if (only !== 'miami') {
part('Las Vegas casino (pad)');
let vegas = true;
try { await T.boot('lasvegas'); } catch (e) { vegas = false; check(false, `Las Vegas opens (${String(e.message).slice(0, 120)})`); }
if (vegas && !(await read(() => !!window.__NH.casino || true))) vegas = false;
if (vegas) {
    await T.hook();
    check(await T.playFromTitle(), 'A on Play starts the game in Las Vegas');
    const C = await read(() => { const c = window.__NH.casino; return c ? { floors: c.floors.length, tables: c.tables.length } : null; });
    if (!C) { check(false, 'the casino is there'); } else {
        await page.evaluate(() => { const g = window.__NH; let s = 4242; g.casino.rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; g.money = 5000; g.hour = 14; if (g.mode === 'drive') g.exitVehicle(true); });
        const goTo = async (kind) => {
            await page.evaluate((kind) => { const g = window.__NH, t = g.casino.tables.find((q) => q.kind === kind); if (g.mode === 'drive') g.exitVehicle(true); g.player.pos.set(t.x, g.world.groundAt(t.x, t.z) + 1, t.z); g.player.vel.set(0, 0, 0); }, kind);
            return until((kind) => window.__NH.casino.near && window.__NH.casino.near.kind === kind && window.__NH.state === 'playing', 30000, kind);
        };
        const last = () => read(() => { const L = window.__NH.casino.last; return L && !L.note ? { game: L.game, stake: L.stake, back: L.back } : null; });
        const money = () => read(() => window.__NH.money);
        // ---- the slot machine: X sits down, the stake, Spin three times without touching the d-pad again, B leaves
        check(await goTo('slots'), 'at a slot machine the game offers it');
        await axis(2, 0.5); await waitFrames(2); await axis(2, 0); await waitFrames(2);
        const hint = await read(() => document.getElementById('hint').innerHTML);
        check(/x-x/.test(hint) && /play/.test(hint), `the prompt shows the pad's X (${hint.replace(/<[^>]+>/g, '|').slice(0, 40)})`);
        await tap(B.X);
        check(await until(() => window.__NH.panel.isOpen, 10000), 'X opens the machine');
        check(await T.focusIs('#ipanelbody button'), 'the focus is on one of its buttons');
        check(await T.padTo(B.RIGHT, '#ipanelbody [data-do="stake"]:not(.on)', '', 6) || await T.padTo(B.LEFT, '#ipanelbody [data-do="stake"]:not(.on)', '', 6), 'the d-pad reaches another stake');
        const stakeWant = await read(() => Number(document.activeElement.dataset.v));
        await mtap(B.A);
        check(await read((s) => window.__NH.casino.stake.slots === s, stakeWant) && await T.focusIs(`#ipanelbody [data-do="stake"][data-v="${stakeWant}"]`), `A sets the stake ($${stakeWant}), the focus stays on it`);
        check(await T.padTo(B.DOWN, '#ipanelbody [data-do="spin"]', '', 6), 'd-pad down goes to Spin');
        let spins = 0, bad = '';
        for (let i = 0; i < 3; i++) {
            const m = await money();
            await page.evaluate(() => { window.__NH.casino.last = null; });
            await mtap(B.A);
            const L = await last();
            if (L && L.game === 'slots') { spins++; if (Math.abs((await money()) - m - (L.back - L.stake)) > 1e-6) bad = 'the money moved by something else than the game said'; }
            if (!(await T.focusIs('#ipanelbody [data-do="spin"]'))) bad = bad || 'the focus left Spin';
        }
        check(spins === 3 && !bad, `A spins three times running, the stake taken and the win paid each time (${spins} spins${bad ? ', ' + bad : ''})`);
        await T.shot('casino-slots-pad');
        await mtap(B.B);
        check(await until(() => !window.__NH.panel.isOpen && window.__NH.state === 'playing', 10000), 'B leaves the machine');
        // ---- roulette: a bet picked on the table, the wheel spun
        check(await goTo('roulette'), 'at a roulette table the game offers it');
        await tap(B.X);
        check(await until(() => window.__NH.panel.isOpen, 10000), 'X opens the table');
        const got = await T.padTo(B.DOWN, '#ipanelbody [data-do="bet"]', '', 8) && (await T.padTo(B.RIGHT, '#ipanelbody [data-do="bet"]:not(.on)', '', 8));
        const betWant = await read(() => document.activeElement.dataset.v);
        await mtap(B.A);
        check(got && await read((b) => window.__NH.casino.rbet === b, betWant), `the d-pad and A pick a bet (${betWant})`);
        check(await T.padTo(B.DOWN, '#ipanelbody [data-do="roll"]', '', 12), 'd-pad down goes to "Spin the wheel"');
        const mR = await money();
        await page.evaluate(() => { window.__NH.casino.last = null; });
        await mtap(B.A);
        const LR = await last();
        check(LR && LR.game === 'roulette' && Math.abs((await money()) - mR - (LR.back - LR.stake)) < 1e-6, `A spins the wheel: ${LR ? (LR.back > LR.stake ? 'a win' : 'a loss') : 'nothing'}, the money moved by what the table said`);
        await mtap(B.B);
        check(await until(() => !window.__NH.panel.isOpen && window.__NH.state === 'playing', 10000), 'B leaves the table');
        // ---- blackjack: deal, hit or stand to the end of the hand
        check(await goTo('blackjack'), 'at a blackjack table the game offers it');
        await tap(B.X);
        check(await until(() => window.__NH.panel.isOpen, 10000), 'X opens the table');
        check(await T.padTo(B.DOWN, '#ipanelbody [data-do="deal"]', '', 6), 'the d-pad reaches Deal');
        const mB = await money();
        await mtap(B.A);
        check(await read(() => !!window.__NH.casino.bj), 'A deals a hand');
        let guard = 0;
        while (await read(() => window.__NH.casino.bj && window.__NH.casino.bj.state === 'play') && guard++ < 10) {
            const v = await read(() => { const c = window.__NH.casino; return c.rules.handValue(c.bj.player).v; });
            const want = v < 15 ? 'hit' : 'stand';
            if (!(await T.padTo(B.RIGHT, `#ipanelbody [data-do="${want}"]`, '', 4) || await T.padTo(B.LEFT, `#ipanelbody [data-do="${want}"]`, '', 4))) break;
            await mtap(B.A);
        }
        const LB2 = await read(() => { const c = window.__NH.casino; return { state: c.bj && c.bj.state, back: c.bj && c.bj.back, staked: c.bj && c.bj.staked }; });
        check(LB2.state === 'done' && Math.abs((await money()) - mB - (LB2.back - LB2.staked)) < 1e-6, `Hit and Stand with the d-pad and A play the hand to its end (${JSON.stringify(LB2)})`);
        check(await T.padTo(B.DOWN, '#ipanelbody [data-do="deal"]', '', 6) || await T.focusIs('#ipanelbody [data-do="deal"]'), 'and Deal is there for the next hand');
        await mtap(B.B);
        check(await until(() => !window.__NH.panel.isOpen && window.__NH.state === 'playing', 10000), 'B leaves the table');

        // ---- the same with the keyboard alone
        part('Las Vegas casino (keyboard)');
        await page.keyboard.press('KeyK'); await waitFrames(2);
        check(await goTo('slots'), 'at a slot machine');
        const hintK = await read(() => document.getElementById('hint').innerHTML);
        check(/<kbd>E<\/kbd>/.test(hintK), 'the prompt shows the key E');
        await page.keyboard.press('KeyE');
        check(await until(() => window.__NH.panel.isOpen, 10000), 'E opens the machine');
        check(await T.padTo(B.DOWN, '#ipanelbody [data-do="spin"]', '', 8, true) || await T.padTo(B.UP, '#ipanelbody [data-do="spin"]', '', 8, true), 'the arrow keys reach Spin');
        let ks = 0;
        for (let i = 0; i < 2; i++) { await page.evaluate(() => { window.__NH.casino.last = null; }); await page.keyboard.press('Enter'); await waitFrames(2); const L = await last(); if (L && L.game === 'slots' && await T.focusIs('#ipanelbody [data-do="spin"]')) ks++; }
        check(ks === 2, `Enter spins twice running (${ks})`);
        await page.keyboard.press('Escape');
        check(await until(() => !window.__NH.panel.isOpen && window.__NH.state === 'playing', 10000), 'Esc leaves the machine');
        check(await goTo('blackjack'), 'at a blackjack table');
        await page.keyboard.press('KeyE');
        await until(() => window.__NH.panel.isOpen, 10000);
        check(await T.padTo(B.DOWN, '#ipanelbody [data-do="deal"]', '', 8, true) || await T.padTo(B.UP, '#ipanelbody [data-do="deal"]', '', 8, true), 'the arrow keys reach Deal');
        await page.keyboard.press('Enter'); await waitFrames(2);
        guard = 0;
        while (await read(() => window.__NH.casino.bj && window.__NH.casino.bj.state === 'play') && guard++ < 10) {
            if (!(await T.padTo(B.RIGHT, '#ipanelbody [data-do="stand"]', '', 4, true) || await T.padTo(B.LEFT, '#ipanelbody [data-do="stand"]', '', 4, true))) break;
            await page.keyboard.press('Enter'); await waitFrames(2);
        }
        check(await read(() => window.__NH.casino.bj && window.__NH.casino.bj.state === 'done'), 'Enter deals, the arrows and Enter stand: the hand is played out');
        await page.keyboard.press('Escape');
        check(await until(() => !window.__NH.panel.isOpen && window.__NH.state === 'playing', 10000), 'Esc leaves the table');
        check(await read(() => window.__NH.money >= 0), 'the money never went below zero');
    }
}
}
void wrap; void note;
await T.done();
