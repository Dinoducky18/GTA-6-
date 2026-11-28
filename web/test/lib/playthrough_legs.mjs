// The legs of the play-through (web/test/playthrough.mjs): each one opens the built game
// in a fresh browser and plays a part of the route with the keyboard and the mouse. A leg
// reads what the game shows (ctx.read) to know where it is and to check what happened; it
// never sets anything.

const HUD_PARTS = ['#fpsmeter', '#compass', '#topright', '#mission', '#msg', '#bigmsg', '#subs', '#hint', '#crimehint', '#crimebar', '#mapcorner', '#vehicle', '#weapon'];
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const SENS = 0.0024;      // radians of view per pixel of mouse at sensitivity 1 (core/input.js)

// ---------------------------------------------------------------- shared moves
// Turn the view by an angle (radians; positive turns left, as the game's yaw grows).
export async function turn(ctx, dyaw, dpitch = 0, wait = 1) {
    if (ctx.sens === undefined) ctx.sens = await ctx.read(() => window.__NH.input.sensitivity * (window.__NH.input.invertY ? -1 : 1));
    const sens = ctx.sens;
    let dx = -dyaw / SENS / Math.abs(sens), dy = -dpitch / SENS / sens;
    // (in pieces: a mouse does not jump a thousand pixels in one event)
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 240));
    for (let i = 0; i < n; i++) await ctx.moveBy(dx / n, dy / n, 3);
    if (wait) await ctx.wait(wait);
}

// The view brought back level (after a click that gave the pointer back to the game: the
// test browser answers the capture with a jump of the pointer that tilts the view; see playthrough.mjs).
export async function level(ctx) { const p = (await ctx.where()).pitch; if (Math.abs(p + 0.12) > 0.05) await turn(ctx, 0, -0.12 - p); }

// Face a point on the map (on foot): the mouse turns the view until it looks that way.
export async function face(ctx, x, z, tol = 0.06) {
    for (let i = 0; i < 6; i++) {
        const d = await ctx.read(({ x, z }) => { const g = window.__NH, p = g.player.pos; return { want: Math.atan2(x - p.x, z - p.z), yaw: g.rig.yaw }; }, { x, z });
        const e = wrap(d.want - d.yaw);
        if (Math.abs(e) < tol) return true;
        await turn(ctx, e);
    }
    return false;
}

// A test the page can run with a reading: an expression (a string) or a function without arguments.
const expr = (t) => (t ? (typeof t === 'function' ? `(${t.toString()})()` : String(t)) : null);

// Walk (or run) to a point: W held, the view kept on the point with the mouse. Returns
// how far from it the player stopped. Not getting nearer (a wall, a lamp post, a parked
// car in the way), the player steps sideways round it, one way and then the other.
export async function walkTo(ctx, x, z, { run = false, tol = 1.2, frames = 400, stopAt = null } = {}) {
    let last = null, stuck = 0, side = 1, best = 1e9, since = 0, detours = 0;
    const arg = { x, z, stop: expr(stopAt) };
    const rd = (a) => { const g = window.__NH, p = g.player.pos; return { d: Math.hypot(a.x - p.x, a.z - p.z), want: Math.atan2(a.x - p.x, a.z - p.z), yaw: g.rig.yaw, x: p.x, z: p.z, mode: g.mode, state: g.state, stop: a.stop ? !!(0, eval)(a.stop) : false }; };
    await face(ctx, x, z, 0.15);
    await ctx.down('KeyW');
    if (run) await ctx.down('ShiftLeft');
    let d = 1e9;
    try {
        let s = await ctx.read(rd, arg);
        for (let i = 0; i < frames; i++) {
            d = s.d;
            if (s.state !== 'playing' || s.mode !== 'foot') break;
            if (d < tol || s.stop) break;
            if (i > 0 && i % 25 === 0) ctx.log(`  (walking: ${d.toFixed(1)} m to go after ${i} frames, ${detours} detours)`);
            if (d < best - 0.4) { best = d; since = 0; } else since++;
            if (last && Math.hypot(s.x - last.x, s.z - last.z) < 0.05) stuck++; else stuck = 0;
            last = s;
            if (stuck >= 3 || since >= 9) {
                // round what is in the way: sideways (and a hop), further each time it fails
                if (++detours > 8) break;
                const k = side > 0 ? 'KeyD' : 'KeyA';
                await ctx.up('KeyW'); await ctx.down(k); await ctx.wait(1); await ctx.tap('Space', 1); await ctx.wait(2 + detours * 2); await ctx.up(k); await ctx.down('KeyW');
                side = -side; stuck = 0; since = 0; best = 1e9;
                s = await ctx.read(rd, arg);
                continue;
            }
            const e = wrap(s.want - s.yaw);
            const turned = Math.abs(e) > 0.08 ? turn(ctx, e, 0, 0) : null;      // (sent with the frame's wait, not before it)
            s = await ctx.waitRead(1, rd, arg);
            if (turned) await turned;
        }
    } finally {
        if (run) await ctx.up('ShiftLeft');
        await ctx.up('KeyW');
    }
    await ctx.wait(1);
    return d;
}

// The message of the first seconds has gone (its text stays; it fades).
export const openingGone = (ctx) => ctx.until(() => { const m = document.getElementById('msg'); return !m.textContent.trim() || +getComputedStyle(m).opacity < 0.05; }, null, 120000);

// Get out of the vehicle (F) and wait until the player stands on the street.
export async function getOut(ctx) {
    if (await ctx.read(() => window.__NH.mode === 'drive')) {
        await ctx.tap('KeyF');
        await ctx.until(() => { const g = window.__NH; return g.mode === 'foot' && !(g.people && g.people.seq && g.people.seq.active); }, null, 240000);
        await ctx.wait(2);
    }
    return ctx.read(() => window.__NH.mode);
}

// Get into the nearest vehicle (F): the walk to the door, the door, the seat.
export async function getIn(ctx) {
    await ctx.tap('KeyF');
    const ok = await ctx.until(() => { const g = window.__NH; return g.mode === 'drive' && !(g.people && g.people.seq && g.people.seq.active); }, null, 300000);
    await ctx.wait(2);
    return ok;
}

// Keys held down by a driving rule. The changes of one step are sent together and waited
// for with the frame that follows (each call into a page whose frames take seconds
// costs a frame of its own otherwise).
function keyHolder(ctx) {
    const held = new Set();
    let pending = [];
    return {
        set(code, on) { if (on && !held.has(code)) { held.add(code); pending.push(ctx.down(code)); } else if (!on && held.has(code)) { held.delete(code); pending.push(ctx.up(code)); } },
        async sent() { const p = pending; pending = []; await Promise.all(p); },
        async release() { const p = pending; pending = []; for (const c of [...held]) { held.delete(c); p.push(ctx.up(c)); } await Promise.all(p); },
    };
}
// The pedals and the wheel for a heading error e (radians, positive: the way is to the
// left), a speed wanted and the car's own: forwards; turning round where the way is
// behind (forwards on full lock, then backwards on the other lock); backing off when stuck.
function steerCar(K, st, e, s, want) {
    if (st.back > 0) { st.back--; K.set('KeyW', false); K.set('KeyS', true); K.set('KeyA', e < 0); K.set('KeyD', e > 0); return; }
    if (Math.abs(e) > 1.3 && s.sp < 7) {
        // the way is behind: a turn in the road
        st.kt = ((st.kt || 0) + 1) % 12;
        const fwd = st.kt < 6;
        K.set('KeyW', fwd && s.fwd < 4); K.set('KeyS', !fwd && s.fwd > -3);
        K.set('KeyA', fwd ? e > 0 : e < 0); K.set('KeyD', fwd ? e < 0 : e > 0);
        return;
    }
    st.kt = 0;
    K.set('KeyS', s.fwd > want + 2.5);
    K.set('KeyW', s.fwd < want);
    K.set('KeyA', e > 0.05); K.set('KeyD', e < -0.05);
    if (s.sp < 0.4) st.stuck = (st.stuck || 0) + 1; else st.stuck = 0;
    if (st.stuck > 8) { st.back = 7; st.stuck = 0; }
}

// Drive towards a point along the road the car is on: W, A and D, S to slow down. A plain
// steering rule that a person follows too: look where the point is, steer towards it.
export async function driveTo(ctx, x, z, { tol = 8, frames = 600, top = 13, stop = true } = {}) {
    const K = keyHolder(ctx), st = {};
    let d = 1e9;
    const rd = (a) => {
        const g = window.__NH, v = g.vehicle; if (!v || g.mode !== 'drive' || g.state !== 'playing') return null;
        const p = v.group.position, q = v.group.quaternion;
        // the car's forward direction on the ground
        const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
        const fwd = v.forwardSpeed ? v.forwardSpeed() : v.vel.x * fx + v.vel.z * fz;
        return { d: Math.hypot(a.x - p.x, a.z - p.z), e: Math.atan2(a.x - p.x, a.z - p.z) - Math.atan2(fx, fz), fwd, sp: v.vel.length() };
    };
    try {
        let s = await ctx.read(rd, { x, z });
        for (let i = 0; i < frames; i++) {
            if (!s) break;
            d = s.d;
            if (d < tol) break;
            const e = wrap(s.e);
            steerCar(K, st, e, s, Math.abs(e) > 0.5 ? 5 : Math.min(top, Math.max(4, d * 0.6)));
            const sent = K.sent();
            s = await ctx.waitRead(1, rd, { x, z });
            await sent;
        }
    } finally { await K.release(); }
    if (stop) { await ctx.holdUntil('Space', () => { const v = window.__NH.vehicle; return !v || v.vel.length() < 0.5; }, null, 60000); }
    return d;
}

// ---------------------------------------------------------------- the legs
export const LEGS = [];
const leg = (name, what, run, extra = {}) => LEGS.push({ name, what, run, ...extra });

// ---- the title screen and its menus, Play, the first picture of the game
leg('title', 'the title screen, Settings and Controls from it, the keyboard in the menus, Play', async (ctx) => {
    const { page } = ctx;
    await ctx.wait(3);
    await ctx.shot('title');
    const t = await ctx.read(() => ({ state: window.__NH.state, cur: window.__NH.ui.current, buttons: Array.from(document.querySelectorAll('#titlemenu button')).filter((b) => b.offsetParent !== null).map((b) => b.textContent.trim()), note: document.getElementById('titlenote').textContent, focus: document.activeElement && document.activeElement.textContent }));
    ctx.log(`  title: ${JSON.stringify(t)}`);
    ctx.check(t.state === 'title' && t.buttons.includes('Play') && t.buttons.includes('Settings') && t.buttons.includes('Controls'), `the title screen does not show Play, Settings and Controls (${JSON.stringify(t.buttons)})`);
    ctx.check(!t.buttons.includes('Continue'), 'Continue is offered on a first start, with nothing saved');
    let lay = await ctx.layout(['#titlemenu button', '#titlenote', '#title .foot', '#title .logo', '#title .sub']);
    ctx.check(!lay.off.length && !lay.over.length && !lay.clipped.length, `the title screen's parts run off the window or over each other (${JSON.stringify(lay)})`);

    // the keyboard in the menu: down to Settings, Enter opens it
    await page.keyboard.press('ArrowDown');
    await ctx.wait(1);
    const f1 = await ctx.read(() => document.activeElement && document.activeElement.textContent.trim());
    ctx.check(f1 === 'Settings', `Arrow down on the title screen goes from Play to "${f1}", not to Settings`);
    await page.keyboard.press('Enter');
    await ctx.wait(2);
    ctx.check(await ctx.read(() => window.__NH.ui.current === 'settings'), 'Enter on Settings does not open the settings');
    const tabs = await ctx.read(() => Array.from(document.querySelectorAll('#settingstabs button')).map((b) => b.textContent));
    ctx.log(`  settings tabs: ${tabs.join(', ')}`);
    for (const tab of tabs) {
        await page.click(`#settingstabs button[data-tab="${tab}"]`);
        await ctx.wait(2);
        await ctx.shot(`settings-${tab.toLowerCase().replace(/\W+/g, '-')}`);
        const o = await ctx.read(() => {
            const box = document.querySelector('#settings .panelbox'), f = document.getElementById('settingsform'), r = box.getBoundingClientRect();
            const rows = Array.from(f.children).filter((el) => !el.classList.contains('hidden'));
            const wide = rows.filter((el) => { const q = el.getBoundingClientRect(); return q.right > r.right + 1 || q.left < r.left - 1; }).map((el) => (el.textContent || '').slice(0, 40));
            const cut = rows.filter((el) => el.tagName === 'SELECT' && el.scrollWidth > el.clientWidth + 2).map((el) => el.options[el.selectedIndex].textContent.slice(0, 50));
            return { box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], rows: rows.length, wide, cut, scroll: f.scrollHeight > f.clientHeight + 2 || box.scrollHeight > box.clientHeight + 2 };
        });
        ctx.check(o.rows > 0 && !o.wide.length && o.box[0] >= 0 && o.box[2] <= ctx.W && o.box[1] >= 0 && o.box[3] <= ctx.H, `Settings, ${tab}: rows run out of the panel or the panel out of the window (${JSON.stringify(o)})`);
    }
    await page.keyboard.press('Escape');
    await ctx.wait(2);
    ctx.check(await ctx.read(() => window.__NH.ui.current === 'title'), 'Esc in the settings does not go back to the title screen');

    await page.click('#titlemenu button[data-act="controls"]');
    await ctx.wait(2);
    await ctx.shot('controls');
    const c = await ctx.read(() => { const b = document.querySelector('#controls .panelbox'), r = b.getBoundingClientRect(), back = document.querySelector('#controls button[data-act="back"]').getBoundingClientRect(); return { box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], back: [Math.round(back.left), Math.round(back.top), Math.round(back.right), Math.round(back.bottom)], scrolls: b.scrollHeight > b.clientHeight + 2 }; });
    ctx.check(c.box[1] >= 0 && c.box[3] <= ctx.H && c.back[3] <= ctx.H && c.back[1] >= 0, `the Controls panel or its Back button is outside the window (${JSON.stringify(c)})`);
    await page.click('#controls button[data-act="back"]');
    await ctx.wait(1);
    ctx.check(await ctx.read(() => window.__NH.ui.current === 'title'), 'Back in Controls does not go back to the title screen');

    await ctx.toPlay();
    await ctx.wait(4);
    await ctx.shot('first-picture');
    const h = await ctx.hud(), w = await ctx.where();
    ctx.log(`  playing: ${JSON.stringify(h)} ${JSON.stringify(w)}`);
    ctx.check(h.state === 'playing' && /\$/.test(h.money) && h.district.length > 2 && /\d\d:\d\d/.test(h.clock), `the first picture of the game lacks money, the district or the clock (${JSON.stringify(h)})`);
    ctx.check(ctx.lock ? await ctx.locked() : !(await ctx.locked()), `the mouse is ${ctx.lock ? 'not ' : ''}captured after Play`);
    lay = await ctx.layout(HUD_PARTS);
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other at the start (${JSON.stringify(lay)})`);
    // the message of the first seconds goes away
    const gone = await ctx.until(() => !document.getElementById('msg').textContent.trim() || getComputedStyle(document.getElementById('msg')).opacity < 0.05, null, 180000);
    ctx.check(gone, 'the opening message never goes away');
    await ctx.shot('after-opening-message');
});

// ---- on foot: out of the car, look round, walk where the view points, run, jump, the camera, a punch
leg('foot', 'get out, look round with the mouse, walk where the view points, run, jump, the eyes camera, punch', async (ctx) => {
    await ctx.toPlay();
    await openingGone(ctx);
    const mode = await getOut(ctx);
    ctx.check(mode === 'foot', `F does not get the player out of the car (mode ${mode})`);
    await ctx.shot('out-of-the-car');
    let h = await ctx.hud();
    ctx.log(`  on foot: ${JSON.stringify(h)}`);
    ctx.check(!(await ctx.visible('#vehicle')), 'the speedometer is still shown on foot');
    let lay = await ctx.layout(HUD_PARTS);
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other on foot (${JSON.stringify(lay)})`);

    // look round: a quarter turn left, a quarter turn right, up and down
    const y0 = (await ctx.where()).yaw;
    await turn(ctx, Math.PI / 2);
    await ctx.wait(2);
    const y1 = (await ctx.where()).yaw;
    ctx.check(Math.abs(wrap(y1 - y0) - Math.PI / 2) < 0.15, `moving the mouse a quarter turn left turned the view by ${wrap(y1 - y0).toFixed(2)} rad, not 1.57`);
    await ctx.shot('looked-left');
    await turn(ctx, 0, 0.5);
    await ctx.wait(1);
    const p1 = (await ctx.where()).pitch;
    await turn(ctx, 0, -0.9);
    await ctx.wait(1);
    const p2 = (await ctx.where()).pitch;
    ctx.check(p1 > p2 + 0.5, `moving the mouse up and down does not tilt the view (pitch ${p1} then ${p2})`);
    await ctx.shot('looked-down');
    await turn(ctx, 0, 0.3);

    // walk: W goes where the view points, after every turn of the mouse
    const walkCheck = async (label) => {
        const a = await ctx.where();
        await ctx.hold('KeyW', 8);
        await ctx.wait(1);
        const b = await ctx.where();
        const dist = Math.hypot(b.x - a.x, b.z - a.z), dir = Math.atan2(b.x - a.x, b.z - a.z);
        ctx.log(`  walk ${label}: ${dist.toFixed(1)} m towards ${dir.toFixed(2)}, the view at ${b.yaw.toFixed(2)}`);
        ctx.check(dist > 1.2, `W ${label}: the player walked ${dist.toFixed(2)} m in eight frames`);
        ctx.check(dist < 0.3 || Math.abs(wrap(dir - b.yaw)) < 0.45, `W ${label}: the player walked towards ${dir.toFixed(2)} rad while the view points to ${b.yaw.toFixed(2)} (walking does not follow the mouse)`);
        return b;
    };
    await walkCheck('after the first turn');
    await ctx.shot('walked');
    await turn(ctx, -Math.PI / 2);
    await walkCheck('after turning back');
    await turn(ctx, Math.PI);
    await walkCheck('after turning round');
    await ctx.shot('walked-back');
    // sideways and backwards
    const s0 = await ctx.where();
    await ctx.hold('KeyD', 5);
    const s1 = await ctx.where();
    const sd = Math.atan2(s1.x - s0.x, s1.z - s0.z);
    ctx.check(Math.hypot(s1.x - s0.x, s1.z - s0.z) > 0.6 && Math.abs(wrap(sd - (s1.yaw - Math.PI / 2))) < 0.5, `D does not walk to the right of the view (went ${Math.hypot(s1.x - s0.x, s1.z - s0.z).toFixed(1)} m towards ${sd.toFixed(2)}, view ${s1.yaw.toFixed(2)})`);
    await ctx.hold('KeyS', 5);
    const s2 = await ctx.where();
    ctx.check(Math.hypot(s2.x - s1.x, s2.z - s1.z) > 0.6 && Math.abs(wrap(Math.atan2(s2.x - s1.x, s2.z - s1.z) - (s2.yaw + Math.PI))) < 0.5, 'S does not walk backwards');

    // run
    await ctx.down('ShiftLeft'); await ctx.down('KeyW');
    await ctx.wait(6);
    const sp = await ctx.read(() => window.__NH.player.speed);
    await ctx.shot('running');
    await ctx.up('KeyW'); await ctx.up('ShiftLeft');
    ctx.check(sp > 5, `Shift and W: running at ${sp.toFixed(1)} m/s, not over 5`);

    // jump
    await ctx.wait(3);
    const j0 = await ctx.where();
    await ctx.down('Space');
    await ctx.wait(1);
    const up = await ctx.read(() => ({ y: window.__NH.player.pos.y, ground: window.__NH.player.onGround, vy: window.__NH.player.vel.y }));
    await ctx.shot('jump');
    await ctx.up('Space');
    ctx.check(!up.ground || up.y > j0.y + 0.15, `Space does not make the player jump (${JSON.stringify(up)})`);
    const landed = await ctx.until(() => window.__NH.player.onGround, null, 60000);
    ctx.check(landed, 'the player never lands after a jump');

    // the camera: through the eyes and back
    await ctx.tap('KeyC');
    ctx.check(await ctx.read(() => window.__NH.rig.mode === 1), 'C does not switch to the eyes camera on foot');
    await ctx.wait(2);
    await ctx.shot('eyes-camera');
    await ctx.tap('KeyC');
    ctx.check(await ctx.read(() => window.__NH.rig.mode === 0), 'C a second time does not go back to the shoulder camera');

    // a punch (unarmed: left mouse)
    await ctx.read(() => 0);
    const armed = await ctx.read(() => window.__NH.weapons.L.current);
    ctx.log(`  in hand at the start: ${armed}`);
    if (armed) { await ctx.tap('Digit1'); ctx.check(await ctx.read(() => !window.__NH.weapons.L.current), '1 does not put the gun away (unarmed)'); }
    // (the punch lasts two frames: watched for from before the button goes down)
    const punched = ctx.until(() => window.__NH.weapons.punchT > 0, null, 20000);
    await ctx.page.mouse.down();
    const pt = await punched;
    await ctx.shot('punch');
    await ctx.page.mouse.up();
    ctx.check(pt, 'left mouse, unarmed: no punch');
    await ctx.wait(2);
    await ctx.shot('foot-end');
    h = await ctx.hud();
    ctx.log(`  at the end: ${JSON.stringify(h)}`);
});

// ---- the car: drive, steer, brake, reverse, handbrake, horn, radio, lights, cameras, a crash, out
leg('car', 'drive, steer, brake, reverse, handbrake, horn, radio, lights, the cameras, crash into a wall, R, get out', async (ctx) => {
    await ctx.toPlay();
    await openingGone(ctx);
    const car = () => ctx.read(() => {
        const g = window.__NH, v = g.vehicle, p = v.group.position, q = v.group.quaternion;
        const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
        return { x: p.x, z: p.z, y: p.y, head: Math.atan2(fx, fz), fwd: v.vel.x * fx + v.vel.z * fz, sp: v.vel.length(), damage: v.damage, lights: !!v.lightsOn, horn: !!v.horn, cam: g.rig.mode, radio: (document.getElementById('radio').textContent || '').trim(), kmh: v.speed };
    });
    const c0 = await car();
    ctx.log(`  the car at the start: ${JSON.stringify(c0)}`);
    // accelerate
    await ctx.hold('KeyW', 12);
    const c1 = await car();
    await ctx.shot('driving');
    ctx.check(c1.fwd > 4 && Math.hypot(c1.x - c0.x, c1.z - c0.z) > 3, `W: the car does not pull away (${c1.fwd.toFixed(1)} m/s after twelve frames, moved ${Math.hypot(c1.x - c0.x, c1.z - c0.z).toFixed(1)} m)`);
    let lay = await ctx.layout(HUD_PARTS);
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other while driving (${JSON.stringify(lay)})`);
    // brake to a stop
    const stopped = await ctx.holdUntil('KeyS', () => { const v = window.__NH.vehicle, q = v.group.quaternion; const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); return v.vel.x * fx + v.vel.z * fz < 0.5; }, null, 120000);
    ctx.check(stopped, 'S does not brake the car to a stop');
    // steer left, then right, then straight again, at a slow pace down the street
    await ctx.hold('KeyW', 3);
    const s0 = await car();
    await ctx.down('KeyW'); await ctx.down('KeyA'); await ctx.wait(2); await ctx.up('KeyA'); await ctx.up('KeyW');
    await ctx.wait(1);
    const c2 = await car();
    await ctx.shot('steering-left');
    await ctx.down('KeyD'); await ctx.wait(4); await ctx.up('KeyD');
    await ctx.wait(1);
    const c3 = await car();
    await ctx.shot('steering-right');
    await ctx.down('KeyA'); await ctx.wait(2); await ctx.up('KeyA');
    ctx.log(`  steering: heading ${s0.head.toFixed(2)}, after A ${c2.head.toFixed(2)}, after D ${c3.head.toFixed(2)}`);
    ctx.check(wrap(c2.head - s0.head) > 0.05, `A does not steer left (heading ${s0.head.toFixed(2)} to ${c2.head.toFixed(2)})`);
    ctx.check(wrap(c3.head - c2.head) < -0.05, `D does not steer right (heading ${c2.head.toFixed(2)} to ${c3.head.toFixed(2)})`);
    await ctx.holdUntil('KeyS', () => { const v = window.__NH.vehicle, q = v.group.quaternion; const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); return v.vel.x * fx + v.vel.z * fz < 0.5; }, null, 120000);
    // handbrake
    await ctx.hold('KeyW', 7);
    const h0 = await car();
    await ctx.hold('Space', 3);
    const h1 = await car();
    await ctx.shot('handbrake');
    ctx.check(h1.sp < h0.sp - 2 || h1.sp < 1, `Space: the handbrake does not slow the car (${h0.sp.toFixed(1)} to ${h1.sp.toFixed(1)} m/s)`);
    await ctx.holdUntil('Space', () => window.__NH.vehicle.vel.length() < 0.4, null, 60000);
    // reverse
    await ctx.hold('KeyS', 10);
    const r1 = await car();
    await ctx.shot('reversing');
    ctx.check(r1.fwd < -0.8, `S held at a standstill does not reverse (${r1.fwd.toFixed(1)} m/s after ten frames)`);
    await ctx.holdUntil('KeyW', () => { const v = window.__NH.vehicle, q = v.group.quaternion; const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); return v.vel.x * fx + v.vel.z * fz > -0.3; }, null, 60000);

    // horn, lights, radio
    await ctx.down('KeyH'); await ctx.wait(2);
    const hn = await car();
    await ctx.up('KeyH'); await ctx.wait(2);
    ctx.check(hn.horn && !(await car()).horn, 'H does not sound the horn while it is held');
    const l0 = (await car()).lights;
    await ctx.tap('KeyL');
    const l1 = (await car()).lights;
    ctx.check(l0 !== l1, 'L does not switch the lights');
    await ctx.shot('lights');
    await ctx.tap('KeyL');
    const st0 = (await car()).radio;
    const seen = [st0];
    for (let i = 0; i < 4; i++) { await ctx.tap('Period'); await ctx.wait(1); seen.push((await car()).radio); }
    await ctx.shot('radio');
    ctx.log(`  radio: ${seen.join(' > ')}`);
    ctx.check(new Set(seen).size >= 3, `the . key does not step through the radio stations (${seen.join(' > ')})`);
    await ctx.tap('Comma'); await ctx.wait(1);
    const back = (await car()).radio;
    ctx.check(back === seen[seen.length - 2], `the , key does not go back a station (${seen[seen.length - 1]} > ${back})`);

    // the cameras
    await ctx.tap('KeyC'); await ctx.wait(2);
    ctx.check((await car()).cam === 1, 'C does not switch to the bonnet camera');
    await ctx.shot('bonnet-camera');
    await ctx.tap('KeyC'); await ctx.wait(2);
    await ctx.down('KeyB'); await ctx.wait(3);
    await ctx.shot('look-back');
    const lb = await ctx.read(() => window.__NH.rig.lookBack);
    await ctx.up('KeyB'); await ctx.wait(2);
    ctx.check(lb, 'B does not look back');
    // the mouse orbits the chase camera
    await turn(ctx, 0.8);
    await ctx.wait(1);
    const orb = await ctx.read(() => window.__NH.rig.orbitYaw);
    await ctx.shot('camera-orbit');
    ctx.check(Math.abs(orb) > 0.4, `the mouse does not swing the chase camera round the car (orbit ${orb.toFixed(2)})`);

    // a crash: into the nearest wall at speed
    const wall = await ctx.read(() => {
        const g = window.__NH, v = g.vehicle, p = v.group.position;
        // where a ray from the car first meets something solid, tried all round
        let best = null;
        for (let i = 0; i < 16; i++) {
            const a = i * Math.PI / 8, tx = p.x + Math.sin(a) * 60, tz = p.z + Math.cos(a) * 60;
            const hit = g.world.colliders.raycast(p.x, p.y + 0.6, p.z, tx, p.y + 0.6, tz, 0.5);
            if (hit < 1 && hit * 60 > 12 && (!best || hit < best.hit)) best = { hit, x: p.x + Math.sin(a) * 60 * hit, z: p.z + Math.cos(a) * 60 * hit, a };
        }
        return best;
    });
    ctx.log(`  a wall: ${JSON.stringify(wall)}`);
    if (ctx.check(!!wall, 'no wall within 60 m of the car to crash into')) {
        const d0 = (await car()).damage;
        // straight at it, flat out, past the point: the wall stops the car
        const tx = wall.x + Math.sin(wall.a) * 6, tz = wall.z + Math.cos(wall.a) * 6;
        await driveTo(ctx, tx, tz, { tol: 2, frames: 60, top: 30, stop: false });
        await ctx.wait(2);
        const c = await car();
        await ctx.shot('crashed');
        ctx.log(`  after the crash: ${JSON.stringify(c)}`);
        ctx.check(c.damage > d0 + 0.02, `driving into a wall leaves no damage on the car (${d0} to ${c.damage})`);
    }
    // R: back on the road
    const b0 = await car();
    await ctx.tap('KeyR'); await ctx.wait(3);
    const b1 = await car();
    await ctx.shot('back-on-the-road');
    ctx.check(Math.hypot(b1.x - b0.x, b1.z - b0.z) > 1 || Math.abs(wrap(b1.head - b0.head)) > 0.1, 'R does not put the car back on the road');
    // out
    const mode = await getOut(ctx);
    await ctx.shot('got-out');
    ctx.check(mode === 'foot', 'F does not get the player out of the car after the drive');
    // and in again
    const inAgain = await getIn(ctx);
    await ctx.shot('got-in-again');
    ctx.check(inAgain, 'F beside the car does not get the player back in');
});

// The classes of the weapon wheel, in the order of its sectors (data/guns.js CLASSES).
const WHEEL = ['hands', 'pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'battle', 'lmg', 'sniper', 'melee', 'tool', 'launcher', 'explosive'];      // (the sectors of the wheel, in order: data/guns.js CLASSES)
const wheelState = (ctx) => ctx.read(() => { const g = window.__NH, w = g.weapons.wheel, L = g.weapons.L; return { open: w.open, shown: !document.getElementById('wheel').classList.contains('hidden'), hot: w.hot, cls: Object.keys(w.sel)[w.hot], stage: w.stage, sel: { ...w.sel }, current: L.current, slow: +w.k.toFixed(2), help: document.getElementById('wheelhelp').textContent, taken: w.taken }; });
// Point the mouse at a sector of the wheel (from the middle, as a hand does).
async function pointAt(ctx, cls) {
    const i = WHEEL.indexOf(cls), a = i * Math.PI * 2 / WHEEL.length;
    // (the wheel's pointer starts on the class in hand, not in the middle: the mouse is
    // pushed towards the class wanted until the pointer is there, as a hand does)
    if (await ctx.locked()) { for (let k = 0; k < 3; k++) { await ctx.moveBy(Math.sin(a) * 250, -Math.cos(a) * 250, 4); await ctx.wait(1); } }
    else { const r = await ctx.read(() => { const q = document.getElementById('wheelcv').getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, k: q.width / 640 }; }); await ctx.moveTo(r.x, r.y, 2); await ctx.wait(1); await ctx.moveTo(r.x + Math.sin(a) * 205 * r.k, r.y - Math.cos(a) * 205 * r.k, 4); }
    await ctx.wait(2);
}

// Walk through the nearest door of a building and stand inside it.
export async function walkIn(ctx, id) {
    const door = await ctx.read((id) => { const g = window.__NH, inf = g.interiors.info(id), p = g.player.pos; if (!inf) return null; let b = null; for (const d of inf.doors) { const q = Math.hypot(d.x - p.x, d.z - p.z); if (!b || q < b.q) b = { ...d, q }; } return b; }, id);
    if (!door) return false;
    // (out in front of the door first, so that the last steps are straight at it)
    await walkTo(ctx, door.x + door.nx * 9, door.z + door.nz * 9, { run: true, tol: 2.0, frames: 160 });
    await walkTo(ctx, door.x + door.nx * 3, door.z + door.nz * 3, { tol: 1.0, frames: 60 });
    await walkTo(ctx, door.x - door.nx * 2.2, door.z - door.nz * 2.2, { tol: 0.9, frames: 60 });
    await ctx.wait(2);
    return ctx.read((id) => { const c = window.__NH.interiors.current(); return !!c && c.id === id; }, id);
}
// Walk up to a thing in the room the player is in (a counter, a rack) and face it.
export async function walkToUse(ctx, id, uses) {
    const it = await ctx.read(({ id, uses }) => {
        const g = window.__NH, o = g.interiors.open.get(id), F = o && o.floors.get(0), p = g.player.pos;
        if (!F) return null;
        let b = null;
        // (the nearest of them: every one of the shop's things opens its screen)
        for (const x of F.uses) if (uses.includes(x.use)) { const q = Math.hypot(x.x - p.x, x.z - p.z); if (!b || q < b.q) b = { use: x.use, x: x.x, z: x.z, rot: x.rot, q }; }
        return b ? { ...b, all: [...new Set(F.uses.map((x) => x.use))] } : { all: [...new Set(F.uses.map((x) => x.use))] };
    }, { id, uses });
    if (!it || it.x === undefined) return it;
    await walkTo(ctx, it.x + Math.sin(it.rot) * 1.25, it.z + Math.cos(it.rot) * 1.25, { tol: 0.6, frames: 120 });
    await face(ctx, it.x, it.z, 0.1);
    await ctx.wait(2);
    return it;
}
const prompt = (ctx) => ctx.read(() => `${(document.getElementById('crimehint') || {}).textContent || ''} | ${document.getElementById('hint').textContent || ''}`);

// ---- the weapon wheel, aiming, firing, reloading, the gun shop, a grenade
// (a new game starts with the whole arsenal, the owner's choice: every class has several guns)
leg('guns', 'the weapon wheel (scroll, point, click, scroll to the model, let go or click), number keys, aim, fire, reload, into Harbor Arms on foot, buy, a grenade', async (ctx) => {
    const { page } = ctx;
    await ctx.toPlay();
    await getOut(ctx);
    const kit = await ctx.read(() => { const L = window.__NH.weapons.L; return { n: L.all().length, pistols: L.owned('pistol'), smgs: L.owned('smg'), current: L.current, money: window.__NH.money }; });
    ctx.log(`  the kit: ${JSON.stringify(kit)}`);
    ctx.check(kit.pistols.includes('glock17') && kit.smgs.length >= 3, `a new game does not start with the arsenal (${JSON.stringify(kit)})`);

    let h = null;
    if (!ctx.skips('wheel')) {
        // --- step one with the mouse wheel: Tab held, a notch on, a notch back, let go
        await ctx.down('Tab');
        await ctx.wait(3);
        let w = await wheelState(ctx);
        await ctx.shot('wheel-open');
        ctx.log(`  wheel: ${JSON.stringify({ ...w, sel: undefined })}`);
        ctx.check(w.open && w.shown && w.slow > 0.5, `Tab held does not open the weapon wheel (${JSON.stringify({ open: w.open, shown: w.shown, slow: w.slow })})`);
        ctx.check(w.cls === 'pistol' && w.stage === 0, `the wheel does not open on the class of the gun in hand (${w.cls}, step ${w.stage})`);
        const wr = await ctx.read(() => { const r = document.getElementById('wheelcv').getBoundingClientRect(), h = document.getElementById('wheelhelp').getBoundingClientRect(); return { wheel: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], help: [Math.round(h.left), Math.round(h.top), Math.round(h.right), Math.round(h.bottom)] }; });
        if (ctx.W >= 900) ctx.check(wr.wheel[1] >= 0 && wr.wheel[3] <= ctx.H && wr.help[3] <= ctx.H && wr.help[0] >= 0 && wr.help[2] <= ctx.W, `the weapon wheel or its help line is outside the window (${JSON.stringify(wr)})`);
        await ctx.scroll(100);
        await ctx.wait(1);
        w = await wheelState(ctx);
        await ctx.shot('wheel-one-notch-on');
        ctx.check(w.cls === 'revolver', `one notch of the mouse wheel does not move the highlight from the pistols to the revolvers (${w.cls})`);
        await page.waitForTimeout(300);
        await ctx.scroll(-100);
        await ctx.wait(1);
        w = await wheelState(ctx);
        ctx.check(w.cls === 'pistol', `one notch back does not return the highlight to the pistols (${w.cls})`);
        await ctx.up('Tab');
        await ctx.wait(3);
        w = await wheelState(ctx);
        h = await ctx.hud();
        await ctx.shot('pistol-in-hand');
        ctx.log(`  let go: in hand ${w.current}, HUD "${h.weapon}" ${h.ammo}`);
        ctx.check(!w.open && !w.shown, 'letting go of Tab does not close the weapon wheel');
        ctx.check(w.current === 'glock17', `letting go of Tab on the pistols does not leave the pistol in hand (in hand: ${w.current})`);
        ctx.check(/glock/i.test(h.weapon) && /\d/.test(h.ammo), `the pistol in hand is not on the HUD with its ammunition ("${h.weapon}" "${h.ammo}")`);
        let lay = await ctx.layout(HUD_PARTS);
        ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other with a gun in hand (${JSON.stringify(lay)})`);

        // --- step one with the mouse: point at Unarmed, let go
        await ctx.down('Tab');
        await ctx.wait(3);
        await pointAt(ctx, 'hands');
        w = await wheelState(ctx);
        await ctx.shot('wheel-pointing-unarmed');
        ctx.check(w.cls === 'hands', `pointing the mouse up does not highlight Unarmed (${w.cls})`);
        await ctx.up('Tab');
        await ctx.wait(3);
        w = await wheelState(ctx);
        ctx.check(w.current === null, `letting go of Tab on Unarmed does not put the gun away (in hand: ${w.current})`);

        // --- both steps: point at the submachine guns, click, scroll to another model, let go
        await ctx.down('Tab');
        await ctx.wait(3);
        await pointAt(ctx, 'smg');
        w = await wheelState(ctx);
        ctx.check(w.cls === 'smg' && w.stage === 0, `pointing the mouse at the submachine guns does not highlight them (${w.cls}, step ${w.stage})`);
        const first = w.sel.smg;
        await ctx.click('left', 2);
        w = await wheelState(ctx);
        await ctx.shot('wheel-step-two');
        ctx.log(`  step two: ${JSON.stringify({ ...w, sel: w.sel.smg })}`);
        ctx.check(w.stage === 1 && w.open && /model/i.test(w.help), `a click on a class does not go on to choosing the model (step ${w.stage}, help "${w.help}")`);
        ctx.check(w.current === null, `the click that chooses the class already takes a gun (${w.current})`);
        await ctx.scroll(100);
        await ctx.wait(1);
        w = await wheelState(ctx);
        await ctx.shot('wheel-step-two-scrolled');
        const second = w.sel.smg;
        ctx.check(second !== first && w.cls === 'smg', `scrolling in the second step does not go to the next model (${first} to ${second}, class ${w.cls})`);
        // (moving the mouse now must not leave the class that was chosen)
        await pointAt(ctx, 'shotgun');
        w = await wheelState(ctx);
        ctx.check(w.cls === 'smg' && w.sel.smg === second, `moving the mouse in the second step leaves the chosen class (${w.cls})`);
        await ctx.up('Tab');
        await ctx.wait(3);
        w = await wheelState(ctx);
        h = await ctx.hud();
        await ctx.shot('smg-in-hand');
        ctx.log(`  let go: in hand ${w.current}, HUD "${h.weapon}" ${h.ammo}`);
        ctx.check(w.current === second && !w.open, `letting go of Tab in the second step does not take the model chosen (${second}; in hand ${w.current})`);
        ctx.check(h.weapon.length > 2 && /\d/.test(h.ammo), `the gun taken from the wheel is not on the HUD ("${h.weapon}" "${h.ammo}")`);

        // --- both steps with clicks: click the class, scroll, click takes it (the wheel stays open), right click goes back
        await ctx.down('Tab');
        await ctx.wait(3);
        await ctx.click('left', 2);
        await page.waitForTimeout(300);
        await ctx.scroll(100);
        await ctx.wait(1);
        w = await wheelState(ctx);
        const third = w.sel.smg;
        await ctx.click('left', 2);
        w = await wheelState(ctx);
        await ctx.shot('wheel-clicked-model');
        ctx.check(third !== second && w.current === third && w.open, `a click in the second step does not take the model while the wheel stays open (${third}; in hand ${w.current}, open ${w.open})`);
        await ctx.click('right', 2);
        w = await wheelState(ctx);
        ctx.check(w.stage === 0, `the right mouse button in the second step does not go back to the classes (step ${w.stage})`);
        await ctx.up('Tab');
        await ctx.wait(3);
        w = await wheelState(ctx);
        ctx.check(w.current === third && !w.open, `after a click and letting go the gun clicked is not in hand (${third}; in hand ${w.current})`);

        // --- the number keys, the mouse wheel and V outside the weapon wheel
        await ctx.tap('Digit1'); await ctx.wait(1);
        ctx.check((await wheelState(ctx)).current === null, '1 does not put the gun away');
        await ctx.tap('Digit2'); await ctx.wait(2);
        const p1 = (await wheelState(ctx)).current;
        ctx.check(kit.pistols.includes(p1), `2 does not take a pistol (${p1})`);
        await ctx.tap('Digit2'); await ctx.wait(2);
        const p2 = (await wheelState(ctx)).current;
        ctx.check(kit.pistols.includes(p2) && p2 !== p1, `2 a second time does not take the next pistol (${p1} then ${p2})`);
        await page.waitForTimeout(300);
        await ctx.scroll(100); await ctx.wait(2);
        const p3 = (await wheelState(ctx)).current;
        ctx.check(p3 !== p2 && p3 !== null, `the mouse wheel in play does not go to the next gun (${p2} then ${p3})`);
        await page.waitForTimeout(300);
        await ctx.scroll(-100); await ctx.wait(2);
        ctx.check((await wheelState(ctx)).current === p2, 'the mouse wheel the other way does not go back a gun');
        // a gun with more than one fire mode: V
        await ctx.tap('Digit4'); await ctx.wait(3);
        const md0 = await ctx.read(() => { const W = window.__NH.weapons, it = W.item(); return { id: W.L.current, mode: it ? it.mode : -1, modes: W.gunDef ? W.gunDef.modes.length : 0 }; });
        await ctx.tap('KeyV'); await ctx.wait(1);
        const md1 = await ctx.read(() => { const W = window.__NH.weapons, it = W.item(); return { mode: it ? it.mode : -1 }; });
        h = await ctx.hud();
        ctx.log(`  V: ${JSON.stringify(md0)} to ${JSON.stringify(md1)} "${h.msg}"`);
        if (md0.modes > 1) ctx.check(md1.mode !== md0.mode, `V does not change the fire mode of the ${md0.id} (${md0.mode} to ${md1.mode})`);
    }

    // --- into Harbor Arms on foot (the gun put away, and before a shot is fired: the shop is shut to a wanted man)
    await ctx.tap('Digit1'); await ctx.wait(2);
    const shop = await ctx.read(() => { const g = window.__NH, p = g.player.pos; const list = g.places.of('gunstore').map((s) => ({ id: s.id, name: s.name, x: s.x, z: s.z, d: Math.hypot(s.x - p.x, s.z - p.z) })).sort((a, b) => a.d - b.d); return list[0] || null; });
    ctx.log(`  the nearest gun shop: ${JSON.stringify(shop)}`);
    if (!ctx.check(!!shop && shop.d < 150, 'no gun shop is known near the start')) return;
    const inside = await walkIn(ctx, shop.id);
    await ctx.shot('in-the-gun-shop');
    ctx.check(inside, `walking through the door of ${shop.name} does not put the player inside it`);
    const it = await walkToUse(ctx, shop.id, ['guncounter', 'ammo', 'gunrack', 'guncase', 'gunsmith', 'armour', 'range']);
    ctx.log(`  in the shop: ${JSON.stringify(it)}`);
    const pr = await prompt(ctx);
    await ctx.shot('at-the-counter');
    ctx.log(`  the prompt: ${pr}`);
    ctx.check(/E:/.test(pr), `standing at the ${it && it.use} of the gun shop shows no prompt ("${pr}")`);
    await ctx.tap('KeyE');
    await ctx.until(() => window.__NH.state === 'gunshop', null, 30000);
    await ctx.wait(3);
    await ctx.shot('gun-shop-screen');
    const st = await ctx.read(() => ({ state: window.__NH.state, title: document.getElementById('shoptitle').textContent, tabs: document.querySelectorAll('#shoptabs button').length, money: document.getElementById('shopmoney').textContent, lock: !!document.pointerLockElement }));
    ctx.log(`  the shop: ${JSON.stringify(st)}`);
    if (ctx.check(st.state === 'gunshop' && st.tabs >= 4, `E at the counter does not open the shop (${JSON.stringify(st)})`)) {
        ctx.check(!st.lock, 'the mouse is still captured while the shop screen is open (its buttons cannot be clicked)');
        const box = await ctx.read(() => { const r = document.querySelector('#gunshop .panelbox').getBoundingClientRect(), b = document.querySelector('#gunshop button[data-act="leaveshop"]').getBoundingClientRect(); return { box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], leave: [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)] }; });
        if (ctx.W >= 900) ctx.check(box.box[0] >= 0 && box.box[2] <= ctx.W && box.leave[3] <= ctx.H && box.leave[1] >= 0, `the shop's window or its Leave button is outside the picture (${JSON.stringify(box)})`);
        // every tab opens
        for (const tab of ['guns', 'smith', 'fin', 'range', 'ammo']) {
            await page.click(`#shoptabs button[data-do="tab"][data-v="${tab}"]`);
            await ctx.wait(2);
            await ctx.shot(`gun-shop-${tab}`);
            const n = await ctx.read(() => document.getElementById('shopbody').innerText.trim().length);
            ctx.check(n > 20, `the gun shop's "${tab}" page is empty`);
        }
        // a box of ammunition and a grenade
        const b0 = await ctx.read(() => { const g = window.__NH; return { money: g.money, grenades: g.progress.grenades || 0, ammo: JSON.stringify(g.weapons.L.ammo) }; });
        await page.locator('#shopbody button[data-do="ammo"]').first().click();
        await ctx.wait(2);
        const b1 = await ctx.read(() => { const g = window.__NH; return { money: g.money, grenades: g.progress.grenades || 0, ammo: JSON.stringify(g.weapons.L.ammo), shown: document.getElementById('shopmoney').textContent }; });
        ctx.check(b1.money < b0.money && b1.ammo !== b0.ammo && b1.shown.replace(/\D/g, '') === String(b1.money), `buying a box of ammunition does not add rounds and take money (${JSON.stringify(b0)} to ${JSON.stringify(b1)})`);
        await page.click('#shopbody button[data-do="grenade"][data-v="1"]');
        await ctx.wait(2);
        await ctx.shot('bought-ammunition-and-a-grenade');
        const b2 = await ctx.read(() => { const g = window.__NH; return { money: g.money, grenades: g.progress.grenades || 0, shown: document.getElementById('shopmoney').textContent }; });
        ctx.log(`  bought: ${JSON.stringify(b0)} > ${JSON.stringify(b1)} > ${JSON.stringify(b2)}`);
        ctx.check(b2.grenades === b0.grenades + 1 && b2.money < b1.money && b2.shown.replace(/\D/g, '') === String(b2.money), `buying a grenade does not give one and take its price (${JSON.stringify(b1)} to ${JSON.stringify(b2)})`);
        await ctx.clickBack('#gunshop button[data-act="leaveshop"]');
        await ctx.until(() => window.__NH.state === 'playing', null, 30000);
        await ctx.wait(3);
    }
    await ctx.shot('left-the-shop-screen');
    ctx.check(ctx.lock ? await ctx.locked() : true, 'the mouse is not captured again after leaving the shop screen (the pointer stays on screen and the view stops turning at the window\'s edge)');
    await level(ctx);
    const yb = (await ctx.where()).yaw;
    await turn(ctx, 0.5);
    ctx.check(Math.abs(wrap((await ctx.where()).yaw - yb) - 0.5) < 0.15, 'after the shop screen the mouse no longer turns the view');

    // --- out of the shop
    const out = await ctx.read((id) => { const g = window.__NH, inf = g.interiors.info(id), p = g.player.pos; let b = null; for (const d of inf.doors) { const q = Math.hypot(d.x - p.x, d.z - p.z); if (!b || q < b.q) b = { ...d, q }; } return b; }, shop.id);
    await walkTo(ctx, out.x - out.nx * 1.5, out.z - out.nz * 1.5, { tol: 0.8, frames: 150 });
    await walkTo(ctx, out.x + out.nx * 6, out.z + out.nz * 6, { tol: 1.2, frames: 120 });
    await ctx.shot('outside-the-shop');
    ctx.check(await ctx.read(() => !window.__NH.interiors.current()), 'the player cannot walk out of the gun shop again');
    // --- aim, fire, reload (a revolver: one shot for each pull of the trigger, however long it is held)
    await ctx.tap('Digit3'); await ctx.wait(4);
    await page.mouse.down({ button: 'right' });
    await ctx.wait(5);
    const aim = await ctx.read(() => ({ aim: window.__NH.weapons.aim, raise: window.__NH.weapons.raise, fov: window.__NH.camera.fov }));
    await ctx.shot('aiming');
    ctx.check(aim.aim > 0.9, `right mouse held does not bring the gun up to aim (${JSON.stringify(aim)})`);
    const fired = () => ctx.read(() => ({ mag: window.__NH.weapons.item().mag, shots: window.__NH.weapons.shots, id: window.__NH.weapons.L.current }));
    const f0 = await fired();
    await page.mouse.down({ button: 'left' });
    await ctx.wait(1);
    await ctx.shot('firing');
    await page.mouse.up({ button: 'left' });
    await ctx.wait(3);
    await page.mouse.down({ button: 'left' }); await ctx.wait(1); await page.mouse.up({ button: 'left' }); await ctx.wait(3);
    const f1 = await fired();
    const mag1 = f1.mag;
    await page.mouse.up({ button: 'right' });
    ctx.log(`  fired: ${JSON.stringify(f0)} to ${JSON.stringify(f1)}`);
    ctx.check(f1.shots === f0.shots + 2 && f1.mag === f0.mag - 2, `two pulls of the trigger did not fire two rounds from the revolver (${JSON.stringify(f0)} to ${JSON.stringify(f1)})`);
    await ctx.wait(3);
    const reloading = ctx.until(() => window.__NH.weapons.reloadT > 0, null, 20000);
    await ctx.tap('KeyR');
    const rl = await reloading;
    await ctx.shot('reloading');
    const full = await ctx.until((m) => window.__NH.weapons.item().mag > m && window.__NH.weapons.reloadT <= 0, mag1, 120000);
    ctx.check(rl && full, `R does not reload the revolver (reload seen: ${rl}, cylinder filled: ${full})`);
    h = await ctx.hud();
    ctx.log(`  after the shots: ${JSON.stringify({ wanted: h.wanted, stars: h.stars, weapon: h.weapon, ammo: h.ammo })}`);
    await ctx.tap('Digit1');
    await ctx.wait(2);

    // --- a grenade down the street
    const g0 = await ctx.read(() => ({ n: window.__NH.progress.grenades || 0, zoom: window.__NH.mapZoom }));
    await ctx.tap('KeyN');
    await ctx.wait(2);
    await ctx.shot('grenade-thrown');
    const g1 = await ctx.read(() => ({ n: window.__NH.progress.grenades || 0, zoom: window.__NH.mapZoom }));
    ctx.check(g1.n === g0.n - 1, `N does not throw the grenade (grenades ${g0.n} to ${g1.n})`);
    ctx.check(g1.zoom === g0.zoom, `N on foot throws a grenade and changes the minimap's zoom as well (${g0.zoom} to ${g1.zoom})`);
    await ctx.wait(20);
    await ctx.shot('after-the-grenade');
    h = await ctx.hud();
    ctx.log(`  after the grenade: ${JSON.stringify({ wanted: h.wanted, msg: h.msg, big: h.big })} ${JSON.stringify(await ctx.where())}`);
});

// Follow the route the game has set (the pink or gold line): steer for a point a little
// way ahead on it, as a driver looks down the road. Stops when the game says "arrived"
// (the route is cleared) or after so many frames.
export async function followRoute(ctx, { frames = 900, top = 12, done = null } = {}) {
    const K = keyHolder(ctx), st = {};
    let left = 1e9, arrived = false;
    const arg = { done: expr(done) };
    const rd = (a) => {
        const g = window.__NH, v = g.vehicle, n = g.nav;
        if (!v || g.mode !== 'drive' || g.state !== 'playing') return { stop: true };
        if (a.done && (0, eval)(a.done)) return { done: true, left: n.distance };
        if (!n.target) return { arrived: true };
        const p = v.group.position, q = v.group.quaternion, pts = n.path;
        const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
        // a point about 14 m further along the route (the destination itself at the end)
        let tx = n.target.x, tz = n.target.z;
        for (let k = Math.max(0, n.index); k < pts.length; k++) {
            const c = pts[k], d = Math.hypot(c.x - p.x, c.z - p.z);
            if (k > n.index && d >= 14) { tx = c.x; tz = c.z; break; }
        }
        // the bend ahead: how much the route turns within the next 40 m
        let bend = 0;
        { let run = 0; for (let k = Math.max(1, n.index + 1); k < pts.length - 1 && run < 40; k++) { const c0 = pts[k - 1], c1 = pts[k], c2 = pts[k + 1]; let t = Math.atan2(c2.x - c1.x, c2.z - c1.z) - Math.atan2(c1.x - c0.x, c1.z - c0.z); while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; bend = Math.max(bend, Math.abs(t)); run += Math.hypot(c1.x - c0.x, c1.z - c0.z); } }
        return { e: Math.atan2(tx - p.x, tz - p.z) - Math.atan2(fx, fz), fwd: v.vel.x * fx + v.vel.z * fz, sp: v.vel.length(), left: n.distance, bend };
    };
    try {
        let s = await ctx.read(rd, arg);
        for (let i = 0; i < frames; i++) {
            if (s.stop) break;
            if (s.arrived) { arrived = true; break; }
            left = s.left;
            if (s.done) break;
            if (i > 0 && i % 50 === 0) ctx.log(`  (driving: ${Math.round(left)} m of the route to go after ${i} frames, ${s.sp.toFixed(1)} m/s)`);
            const e = wrap(s.e);
            steerCar(K, st, e, s, Math.abs(e) > 0.6 ? 4 : s.bend > 0.5 && s.left > 20 ? Math.min(top, 7) : Math.min(top, Math.max(4, s.left * 0.5)));
            const sent = K.sent();
            s = await ctx.waitRead(1, rd, arg);
            await sent;
        }
    } finally { await K.release(); }
    return { arrived, left };
}

// The big map's canvas point of a place in the world, as a point of the window.
const mapPoint = (ctx, x, z) => ctx.read(({ x, z }) => { const g = window.__NH, cv = document.getElementById('bigmap'), r = cv.getBoundingClientRect(), [cx, cy] = g.ui.maps.worldToBig(x, z); const px = r.left + cx * r.width / cv.width, py = r.top + cy * r.height / cv.height; return { x: px, y: py, in: cx > 8 && cy > 8 && cx < cv.width - 8 && cy < cv.height - 8 && px > 2 && py > 2 && px < innerWidth - 2 && py < innerHeight - 2, rect: [r.left, r.top, r.right, r.bottom] }; }, { x, z });

// ---- the pause menu: the map, every row of the settings, saving, the slots, the title and back
leg('pause', 'Esc, the big map (zoom, drag, tooltip, waypoint, legend), follow the route, every Settings row, Save, slots, Load, Export, title, Continue', async (ctx) => {
    const { page } = ctx;
    await ctx.toPlay();
    await openingGone(ctx);
    const p0 = await ctx.where();
    // --- Esc pauses
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(4);
    await ctx.shot('paused');
    let st = await ctx.read(() => ({ state: window.__NH.state, cur: window.__NH.ui.current, lock: !!document.pointerLockElement, buttons: Array.from(document.querySelectorAll('#pausemenu button')).filter((b) => b.offsetParent !== null).map((b) => b.textContent.trim()), chips: document.getElementById('pausestats').innerText.replace(/\s+/g, ' '), legend: Array.from(document.querySelectorAll('#maplegend button')).map((b) => b.textContent.trim()) }));
    ctx.log(`  paused: ${JSON.stringify(st)}`);
    ctx.check(st.state === 'paused' && st.cur === 'pause' && !st.lock, `Esc does not open the pause menu with the mouse let go (${JSON.stringify({ state: st.state, cur: st.cur, lock: st.lock })})`);
    ctx.check(['Resume', 'Save game', 'Save slots', 'Settings', 'Controls', 'Back to title'].every((b) => st.buttons.includes(b)), `the pause menu lacks a button (${st.buttons.join(', ')})`);
    let lay = await ctx.layout(['#pausemenu button', '#bigmap', '#maplegend', '.maphelp', '.pausehead', '#pausenote']);
    ctx.check(!lay.off.length && !lay.over.length, `the pause menu's parts run off the window or over each other (${JSON.stringify(lay)})`);

    // --- the map: zoom with the wheel, drag, the buttons
    const view = () => ctx.read(() => { const v = window.__NH.ui.maps.view; return { k: v.k, cx: v.cx, cz: v.cz }; });
    const cv = await ctx.read(() => { const r = document.getElementById('bigmap').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; });
    const v0 = await view();
    await ctx.moveTo(cv.x, cv.y);
    await page.mouse.wheel(0, -100); await ctx.wait(1);
    await page.mouse.wheel(0, -100); await ctx.wait(1);
    const v1 = await view();
    await ctx.shot('map-zoomed-in');
    ctx.check(v1.k > v0.k * 1.4, `the mouse wheel does not zoom the map in (${v0.k} to ${v1.k})`);
    await page.mouse.wheel(0, 100); await ctx.wait(1);
    const v2 = await view();
    ctx.check(v2.k < v1.k, `the mouse wheel does not zoom the map out (${v1.k} to ${v2.k})`);
    await page.mouse.down(); await ctx.moveTo(cv.x + 90, cv.y + 50, 6); await page.mouse.up(); await ctx.wait(1);
    const v3 = await view();
    await ctx.shot('map-dragged');
    ctx.check(Math.abs(v3.cx - v2.cx) > 20 && Math.abs(v3.cz - v2.cz) > 10, `dragging does not move the map (${JSON.stringify(v2)} to ${JSON.stringify(v3)})`);
    ctx.check(await ctx.read(() => !window.__NH.nav.waypoint), 'dragging the map set a waypoint');
    await page.click('.mapzoom button[data-map="me"]'); await ctx.wait(1);
    const v4 = await view();
    ctx.check(Math.hypot(v4.cx - p0.x, v4.cz - p0.z) < 30, `the centre-on-me button does not bring the map back to the player (${JSON.stringify(v4)})`);
    await page.click('.mapzoom button[data-map="in"]'); await ctx.wait(1);
    await page.click('.mapzoom button[data-map="out"]'); await ctx.wait(1);

    // --- hover a place: the tooltip; click it: a route; click the waypoint: cleared
    const place = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); let b = null; for (const x of g.blips()) { if (x.cat !== 'race' || !x.label) continue; const d = Math.hypot(x.x - p.x, x.z - p.z); if (d > 60 && (!b || d < b.d)) b = { x: x.x, z: x.z, label: x.label, kind: x.kind, d }; } return b; });
    ctx.log(`  a place on the map: ${JSON.stringify(place)}`);
    let pt = await mapPoint(ctx, place.x, place.z);
    if (!pt.in) { await page.click('.mapzoom button[data-map="out"]'); await ctx.wait(1); pt = await mapPoint(ctx, place.x, place.z); }
    await ctx.moveTo(pt.x - 30, pt.y - 30, 2); await ctx.moveTo(pt.x, pt.y, 4); await ctx.wait(2);
    const tip = await ctx.read(() => { const t = document.getElementById('maptip'); return { shown: !!t && !t.classList.contains('hidden'), text: t ? t.innerText.replace(/\s+/g, ' ') : '', info: document.getElementById('mapinfo').textContent, box: t ? (() => { const r = t.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; })() : null }; });
    await ctx.shot('map-tooltip');
    ctx.log(`  tooltip: ${JSON.stringify(tip)}`);
    ctx.check(tip.shown && tip.text.includes(place.label) && /click to set a route/.test(tip.text), `pointing at "${place.label}" on the map shows no tooltip with its name and what a click does (${JSON.stringify(tip)})`);
    ctx.check(!tip.box || (tip.box[0] >= 0 && tip.box[1] >= 0 && tip.box[2] <= ctx.W && tip.box[3] <= ctx.H), `the map's tooltip is partly outside the window (${JSON.stringify(tip.box)})`);
    await page.mouse.down(); await page.mouse.up(); await ctx.wait(3);
    let nav = await ctx.read(() => { const n = window.__NH.nav; return { wp: n.waypoint ? { x: n.waypoint.x, z: n.waypoint.z, label: n.waypoint.label } : null, dist: n.distance, pts: n.path.length, info: document.getElementById('mapinfo').textContent }; });
    await ctx.shot('map-route-to-place');
    ctx.log(`  route: ${JSON.stringify(nav)}`);
    ctx.check(nav.wp && nav.wp.label === place.label && Math.hypot(nav.wp.x - place.x, nav.wp.z - place.z) < 1 && nav.pts > 1 && nav.dist > 30, `a click on "${place.label}" does not set a route to it (${JSON.stringify(nav)})`);
    ctx.check(/by road/.test(nav.info), `the line under the map does not say how far the waypoint is by road ("${nav.info}")`);
    await page.mouse.down(); await page.mouse.up(); await ctx.wait(2);
    ctx.check(await ctx.read(() => !window.__NH.nav.waypoint), 'a click on the waypoint does not clear it');
    // a waypoint on open road: 250 m up the street the car stands in
    const spot = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); let best = null; for (let a = 0; a < 16; a++) { const x = p.x + Math.sin(a * Math.PI / 8) * 260, z = p.z + Math.cos(a * Math.PI / 8) * 260; const r = g.world.plan.nearestRoad(x, z, 80); if (r && (!best || r.dist < best.dist)) best = { x: r.x, z: r.z, dist: r.dist }; } return best; });
    pt = await mapPoint(ctx, spot.x, spot.z);
    await ctx.moveTo(pt.x, pt.y, 4); await ctx.wait(1);
    await page.mouse.down(); await page.mouse.up(); await ctx.wait(3);
    nav = await ctx.read(() => { const n = window.__NH.nav; return { wp: n.waypoint ? { x: n.waypoint.x, z: n.waypoint.z, label: n.waypoint.label } : null, dist: n.distance, pts: n.path.length }; });
    await ctx.shot('map-waypoint-on-a-road');
    ctx.log(`  waypoint: ${JSON.stringify(nav)} (clicked for ${JSON.stringify(spot)})`);
    ctx.check(nav.wp && Math.hypot(nav.wp.x - spot.x, nav.wp.z - spot.z) < 40 && nav.pts > 1, `a click on the map does not set a waypoint where it was clicked (${JSON.stringify(nav)})`);

    // --- the legend: every kind switched off and on again
    const cats = await ctx.read(() => Array.from(document.querySelectorAll('#maplegend button')).map((b) => b.dataset.cat));
    let bad = [];
    for (const c of cats) {
        await page.click(`#maplegend button[data-cat="${c}"]`); await ctx.wait(1);
        const off = await ctx.read((c) => window.__NH.ui.maps.off.has(c) && document.querySelector(`#maplegend button[data-cat="${c}"]`).classList.contains('off'), c);
        if (c === cats[0]) await ctx.shot('map-legend-one-off');
        await page.click(`#maplegend button[data-cat="${c}"]`); await ctx.wait(1);
        const on = await ctx.read((c) => !window.__NH.ui.maps.off.has(c) && !document.querySelector(`#maplegend button[data-cat="${c}"]`).classList.contains('off'), c);
        if (!off || !on) bad.push(c);
    }
    ctx.log(`  legend: ${cats.length} kinds (${cats.join(', ')})`);
    ctx.check(cats.length >= 8 && !bad.length, `legend switches that do not hide and show their kind: ${bad.join(', ')} (of ${cats.length})`);
    const lt = await ctx.read(() => { const t = document.getElementById('maptip'); return t && !t.classList.contains('hidden') ? t.innerText.replace(/\s+/g, ' ') : ''; });
    ctx.check(/on the map/.test(lt), `pointing at a legend entry shows no tooltip with its count ("${lt}")`);

    // --- Resume: the route on the HUD; follow it
    await page.click('#pausemenu button[data-act="resume"]');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    await ctx.wait(3);
    let h = await ctx.hud();
    await ctx.shot('route-on-the-hud');
    ctx.log(`  resumed: nav "${h.nav}" ${JSON.stringify(await ctx.where())}`);
    ctx.check(ctx.lock ? await ctx.locked() : true, 'the mouse is not captured again after Resume');
    ctx.check(h.nav.length > 3, `no directions on the HUD with a waypoint set ("${h.nav}")`);
    lay = await ctx.layout(HUD_PARTS.concat(['#navline']));
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other with a route set (${JSON.stringify(lay)})`);
    const r = await followRoute(ctx, { frames: 500 });
    await ctx.shot('route-followed');
    h = await ctx.hud();
    ctx.log(`  followed: ${JSON.stringify(r)} toasts "${h.toasts}" msg "${h.msg}" ${JSON.stringify(await ctx.where())}`);
    ctx.check(r.arrived, `following the route for 500 frames did not arrive (${Math.round(r.left)} m left)`);
    await ctx.holdUntil('Space', () => { const v = window.__NH.vehicle; return !v || v.vel.length() < 0.5; }, null, 60000);
    // a second waypoint, cleared with X while playing
    await ctx.tap('KeyM');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(3);
    pt = await mapPoint(ctx, p0.x, p0.z);
    await ctx.moveTo(pt.x, pt.y, 4); await page.mouse.down(); await page.mouse.up(); await ctx.wait(2);
    await page.keyboard.press('KeyM');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    await ctx.wait(2);
    ctx.check(await ctx.read(() => !!window.__NH.nav.waypoint), 'M, a click on the map, M: no waypoint');
    await ctx.tap('KeyX'); await ctx.wait(1);
    ctx.check(await ctx.read(() => !window.__NH.nav.waypoint), 'X while playing does not clear the waypoint');

    // --- Settings from the pause menu: every row changed and changed back
    await page.keyboard.press('KeyP');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(2);
    await page.click('#pausemenu button[data-act="settings"]');
    await ctx.wait(2);
    const settings0 = await ctx.read(() => { const s = { ...window.__NH.settings }; delete s.manual; delete s.device; return JSON.stringify(s); });
    const tabs = await ctx.read(() => Array.from(document.querySelectorAll('#settingstabs button')).map((b) => b.textContent));
    let rows = 0;
    for (const tab of tabs) {
        await page.click(`#settingstabs button[data-tab="${tab}"]`);
        await ctx.wait(1);
        const n = await ctx.read(() => Array.from(document.querySelectorAll('#settingsform select, #settingsform input[type=range], #settingsform button.toggle')).filter((el) => el.offsetParent !== null).length);
        for (let i = 0; i < n; i++) {
            const info = await ctx.read((i) => {
                const el = Array.from(document.querySelectorAll('#settingsform select, #settingsform input[type=range], #settingsform button.toggle')).filter((e) => e.offsetParent !== null)[i];
                if (!el) return null;
                let lab = el.previousElementSibling; if (el.parentElement.id !== 'settingsform') lab = el.parentElement.previousElementSibling;
                el.scrollIntoView({ block: 'center' });
                return { tag: el.tagName, type: el.type, label: lab ? lab.textContent : '?', value: el.tagName === 'BUTTON' ? el.getAttribute('aria-pressed') : el.value, options: el.tagName === 'SELECT' ? Array.from(el.options).map((o) => o.value) : null, min: el.min, max: el.max, step: el.step };
            }, i);
            if (!info) continue;
            rows++;
            const el = page.locator('#settingsform select:visible, #settingsform input[type=range]:visible, #settingsform button.toggle:visible').nth(i);
            const val = () => ctx.read((i) => { const e = Array.from(document.querySelectorAll('#settingsform select, #settingsform input[type=range], #settingsform button.toggle')).filter((x) => x.offsetParent !== null)[i]; return e ? (e.tagName === 'BUTTON' ? e.getAttribute('aria-pressed') : e.value) : null; }, i);
            let changed = null, restored = null;
            if (info.tag === 'SELECT') {
                const other = info.options.find((o) => o !== info.value);
                await el.selectOption(other); await ctx.wait(2);
                changed = await val();
                // (the form is built again when the quality changes: the same row, by its place)
                await page.locator('#settingsform select:visible, #settingsform input[type=range]:visible, #settingsform button.toggle:visible').nth(i).selectOption(info.value); await ctx.wait(2);
                restored = await val();
            } else if (info.tag === 'INPUT') {
                await el.focus();
                const upKey = Number(info.value) < Number(info.max) ? 'ArrowRight' : 'ArrowLeft', downKey = upKey === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
                await page.keyboard.press(upKey); await ctx.wait(2);
                changed = await val();
                await page.keyboard.press(downKey); await ctx.wait(2);
                restored = await val();
            } else {
                await el.click(); await ctx.wait(2);
                changed = await val();
                await el.click(); await ctx.wait(2);
                restored = await val();
            }
            const ok = changed !== null && changed !== info.value && (info.tag === 'INPUT' ? Math.abs(Number(restored) - Number(info.value)) < 1e-6 : restored === info.value);
            if (!ok) ctx.check(false, `Settings, ${tab}, "${info.label}": changed from ${info.value} to ${changed} and back to ${restored}`);
            if (ctx.problems.length) { ctx.log(`  (an error after changing "${info.label}")`); }
        }
        await ctx.shot(`settings-after-${tab.toLowerCase().replace(/\W+/g, '-')}`);
    }
    const settings1 = await ctx.read(() => { const s = { ...window.__NH.settings }; delete s.manual; delete s.device; return JSON.stringify(s); });
    ctx.log(`  settings rows changed and changed back: ${rows}`);
    ctx.check(rows >= 30, `only ${rows} settings rows were found to change`);
    ctx.check(settings0 === settings1, `after changing every row and changing it back the settings differ:\n      before ${settings0}\n      after  ${settings1}`);
    ctx.check(await ctx.read(() => !window.__NH.ui.restartNeeded && (document.getElementById('restartrow') || { classList: { contains: () => true } }).classList.contains('hidden')), 'after changing the picture quality and changing it back the settings still ask for a restart');
    await page.click('#settings button[data-act="back"]');
    await ctx.wait(2);
    ctx.check(await ctx.read(() => window.__NH.ui.current === 'pause'), 'Back in the settings does not return to the pause menu');
    await ctx.shot('pause-after-settings');

    // --- the other screens of the pause menu
    await page.click('#pausemenu button[data-act="controls"]'); await ctx.wait(2);
    await ctx.shot('pause-controls');
    await page.keyboard.press('Escape'); await ctx.wait(2);
    ctx.check(await ctx.read(() => window.__NH.ui.current === 'pause' && window.__NH.state === 'paused'), 'Esc in Controls (from the pause menu) does not go back to the pause menu');
    await page.click('#pausemenu button[data-act="record"]'); await ctx.wait(2);
    await ctx.shot('pause-record');
    const rec = await ctx.read(() => ({ cur: window.__NH.ui.current, shown: !document.getElementById('record').classList.contains('hidden'), text: document.getElementById('recordbody').innerText.slice(0, 200) }));
    ctx.log(`  record: ${JSON.stringify(rec)}`);
    ctx.check(rec.shown && rec.text.length > 10, `Criminal record shows nothing (${JSON.stringify(rec)})`);
    await page.click('#record button[data-act="back"]'); await ctx.wait(2);
    ctx.check(await ctx.read(() => window.__NH.ui.current === 'pause' && document.getElementById('record').classList.contains('hidden')), 'Back in the criminal record does not return to the pause menu');
    await page.click('#pausemenu button[data-act="perf"]'); await ctx.wait(2);
    await ctx.shot('pause-performance-report');
    const perf = await ctx.read(() => { const t = document.getElementById('perfreport'); return { shown: !t.classList.contains('hidden'), text: t.value.slice(0, 80) }; });
    ctx.check(perf.shown && /Performance report/.test(perf.text), `Performance report shows nothing (${JSON.stringify(perf)})`);

    // --- Save game, the slots, Export, Load
    const before = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); return { x: p.x, z: p.z, money: g.money, who: g.who }; });
    await page.click('#pausemenu button[data-act="save"]'); await ctx.wait(2);
    const note = await ctx.text('#pausenote');
    await ctx.shot('saved');
    ctx.check(/saved/i.test(note) && !/not saved/i.test(note), `Save game does not say the game was saved ("${note}")`);
    await page.click('#pausemenu button[data-act="saves"]'); await ctx.wait(2);
    await ctx.shot('save-slots');
    let slots = await ctx.read(() => Array.from(document.querySelectorAll('#saveslist .item')).map((it) => ({ slot: it.dataset.slot, text: it.querySelector('.what').innerText.replace(/\s+/g, ' '), acts: Array.from(it.querySelectorAll('button')).map((b) => b.textContent) })));
    ctx.log(`  slots: ${JSON.stringify(slots)}`);
    ctx.check(slots.length === 4 && slots[0].acts.includes('Load') && slots[1].acts.includes('Save here'), `the save slots screen does not show the autosave and three slots (${JSON.stringify(slots)})`);
    lay = await ctx.layout(['#saveslist .item', '#saves .sticky button']);
    ctx.check(!lay.off.length, `the save slots run off the window (${JSON.stringify(lay.off)})`);
    await page.click('#saveslist .item[data-slot="slot1"] button[data-do="save"]'); await ctx.wait(2);
    slots = await ctx.read(() => Array.from(document.querySelectorAll('#saveslist .item')).map((it) => ({ slot: it.dataset.slot, text: it.querySelector('.what').innerText.replace(/\s+/g, ' '), acts: Array.from(it.querySelectorAll('button')).map((b) => b.textContent) })));
    const said = await ctx.text('#savesnote');
    await ctx.shot('saved-in-slot-1');
    ctx.check(/Saved in/.test(said) && slots[1].acts.includes('Load') && slots[1].acts.includes('Export') && /\$/.test(slots[1].text), `Save here on slot 1 does not fill it ("${said}", ${JSON.stringify(slots[1])})`);
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), page.click('#saveslist .item[data-slot="slot1"] button[data-do="export"]')]);
    await ctx.wait(1);
    let exported = null;
    if (download) { const file = `${ctx.dir}/export-${download.suggestedFilename()}`; await download.saveAs(file); try { exported = JSON.parse((await import('node:fs')).readFileSync(file, 'utf8')); } catch (e) { exported = null; } }
    ctx.log(`  export: ${download ? download.suggestedFilename() : 'no download'}; ${exported ? Object.keys(exported).slice(0, 12).join(', ') : 'not JSON'}; note "${await ctx.text('#savesnote')}"`);
    ctx.check(!!download && /^SBS-save-slot1-.*\.json$/.test(download.suggestedFilename()) && !!exported, 'Export does not hand the browser a save file that can be read back');
    // drive a little way, then load the slot: back where it was saved
    await page.click('#saves button[data-act="back"]'); await ctx.wait(1);
    await page.click('#pausemenu button[data-act="resume"]');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    await ctx.hold('KeyW', 14);
    await ctx.holdUntil('Space', () => window.__NH.vehicle.vel.length() < 0.5, null, 60000);
    const moved = await ctx.where();
    ctx.log(`  moved on to ${JSON.stringify(moved)}`);
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(2);
    await page.click('#pausemenu button[data-act="saves"]'); await ctx.wait(2);
    await page.click('#saveslist .item[data-slot="slot1"] button[data-do="load"]');
    await ctx.until(() => window.__NH.state === 'playing', null, 120000);
    await ctx.wait(4);
    const loaded = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); return { x: p.x, z: p.z, money: g.money, who: g.who, mode: g.mode, state: g.state }; });
    await ctx.shot('loaded-slot-1');
    ctx.log(`  loaded: ${JSON.stringify(loaded)} (saved at ${JSON.stringify(before)})`);
    ctx.check(loaded.state === 'playing' && Math.hypot(loaded.x - before.x, loaded.z - before.z) < 6 && loaded.money === before.money, `Load does not put the player back where the slot was saved (${JSON.stringify(loaded)} against ${JSON.stringify(before)})`);

    // --- back to the title, Continue
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(2);
    await page.click('#pausemenu button[data-act="title"]');
    await ctx.until(() => window.__NH.state === 'title', null, 60000);
    await ctx.wait(4);
    await ctx.shot('title-with-continue');
    const t = await ctx.read(() => ({ buttons: Array.from(document.querySelectorAll('#titlemenu button')).filter((b) => b.offsetParent !== null).map((b) => b.textContent.trim()), focus: document.activeElement ? document.activeElement.textContent.trim() : '' }));
    ctx.log(`  title: ${JSON.stringify(t)}`);
    ctx.check(t.buttons[0] === 'Continue' && t.buttons.includes('Load game'), `back on the title screen Continue and Load game are not offered (${t.buttons.join(', ')})`);
    lay = await ctx.layout(['#titlemenu button', '#titlenote', '#title .foot', '#title .logo', '#title .sub']);
    ctx.check(!lay.off.length && !lay.over.length, `the title screen with five buttons runs off the window or over itself (${JSON.stringify(lay)})`);
    await page.click('#btn-continue');
    await ctx.until(() => window.__NH.state === 'playing', null, 120000);
    await ctx.wait(4);
    const cont = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); return { x: p.x, z: p.z, money: g.money, mode: g.mode }; });
    await ctx.shot('continued');
    ctx.log(`  continued: ${JSON.stringify(cont)}`);
    ctx.check(Math.hypot(cont.x - before.x, cont.z - before.z) < 8 && cont.money === before.money, `Continue does not carry on where the game was left (${JSON.stringify(cont)})`);
    // closing the page and opening the file again: Continue is there
    await page.reload();
    await page.waitForFunction(() => window.__NH_started, null, { timeout: 600000 });
    await ctx.wait(3);
    const t2 = await ctx.read(() => Array.from(document.querySelectorAll('#titlemenu button')).filter((b) => b.offsetParent !== null).map((b) => b.textContent.trim()));
    await ctx.shot('title-after-reopening');
    ctx.check(t2[0] === 'Continue', `after closing and opening the file again Continue is not offered (${t2.join(', ')})`);
    await page.click('#btn-continue');
    await ctx.until(() => window.__NH.state === 'playing', null, 120000);
    await ctx.wait(4);
    const cont2 = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); return { x: p.x, z: p.z, money: g.money, mode: g.mode }; });
    await ctx.shot('continued-after-reopening');
    ctx.check(Math.hypot(cont2.x - before.x, cont2.z - before.z) < 8 && cont2.money === before.money, `Continue after opening the file again does not carry on where the game was left (${JSON.stringify(cont2)})`);
});

// Pull the trigger so many times (left mouse), a frame or two apart.
async function shoot(ctx, n = 1) { for (let i = 0; i < n; i++) { await ctx.page.mouse.down({ button: 'left' }); await ctx.wait(1); await ctx.page.mouse.up({ button: 'left' }); await ctx.wait(2); } }
const law = (ctx) => ctx.read(() => {
    const g = window.__NH, pol = g.police, P = g.playerPos();
    let near = 1e9; for (const u of pol.units) near = Math.min(near, u.car.group.position.distanceTo(P));
    return { wanted: pol.wanted, seen: !!pol.seen, units: pol.units.length, nearest: Math.round(near), officers: g.officers && g.officers.list ? g.officers.list.length : 0, stars: document.querySelectorAll('#stars .on').length, line: document.getElementById('wantedline').textContent, health: Math.round(g.weapons.health), down: !!g.weapons.down, money: g.money, hands: !!(g.crimes && g.crimes.response.handsUp), arrests: g.crimes ? g.crimes.response.arrests : 0, state: g.state };
});
// Take the pistol and fire into the air until the police are after the player.
async function getWanted(ctx) {
    await ctx.tap('Digit2');
    await ctx.wait(2);
    await turn(ctx, 0, 0.7);
    for (let i = 0; i < 4; i++) { await shoot(ctx, 2); if ((await law(ctx)).wanted > 0) break; }
    await turn(ctx, 0, -0.6);
    return law(ctx);
}

// ---- wanted: shots in the street, stars, into the car and away until they give up
leg('wanted', 'fire shots in the street, the stars, drive away along a route until the police give up (or bust the player)', async (ctx) => {
    const { page } = ctx;
    await ctx.toPlay();
    await getOut(ctx);
    const m0 = await ctx.read(() => window.__NH.money);
    let L = await getWanted(ctx);
    await ctx.shot('wanted');
    ctx.log(`  after the shots: ${JSON.stringify(L)}`);
    ctx.check(L.wanted >= 1, `shots fired in the middle of town bring no wanted level (${JSON.stringify(L)})`);
    const h = await ctx.hud();
    ctx.check(h.stars >= 1, `the wanted level is not shown as stars on the HUD (${JSON.stringify(h)})`);
    let lay = await ctx.layout(HUD_PARTS);
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other with a wanted level (${JSON.stringify(lay)})`);
    await ctx.tap('Digit1');
    // into the car, a waypoint far up the road, and away
    const inCar = await getIn(ctx);
    ctx.check(inCar, 'F does not get the player back into the car with the police on the way');
    await ctx.tap('KeyM');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(3);
    await ctx.shot('map-while-wanted');
    const spot = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); let best = null; for (let a = 0; a < 16; a++) { const x = p.x + Math.sin(a * Math.PI / 8) * 700, z = p.z + Math.cos(a * Math.PI / 8) * 700; const r = g.world.plan.nearestRoad(x, z, 120); if (r && g.world.onLand(r.x, r.z) && (!best || r.dist < best.dist)) best = { x: r.x, z: r.z, dist: r.dist }; } return best; });
    let pt = await mapPoint(ctx, spot.x, spot.z);
    for (let i = 0; i < 3 && !pt.in; i++) { await page.click('.mapzoom button[data-map="out"]'); await ctx.wait(1); pt = await mapPoint(ctx, spot.x, spot.z); }
    await ctx.moveTo(pt.x, pt.y, 4); await page.mouse.down(); await page.mouse.up(); await ctx.wait(2);
    await page.keyboard.press('KeyM');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    let out = null;
    for (let i = 0; i < 6 && !out; i++) {
        const r = await followRoute(ctx, { frames: 150, top: 16, done: () => window.__NH.police.wanted === 0 });
        L = await law(ctx);
        ctx.log(`  driving away: ${JSON.stringify(r)} ${JSON.stringify(L)} ${(await ctx.hud()).msg}`);
        if (i === 1) await ctx.shot('chase');
        if (L.wanted === 0) out = L.money < m0 ? 'busted' : 'escaped';
        else if (r.arrived) break;
    }
    // at the end of the road: sit still out of sight until they give up
    if (!out) { const ok = await ctx.until(() => window.__NH.police.wanted === 0, null, 240000); L = await law(ctx); out = ok ? (L.money < m0 ? 'busted' : 'escaped') : null; }
    await ctx.shot('after-the-chase');
    const hud = await ctx.hud();
    ctx.log(`  the end of the chase: ${out}; ${JSON.stringify(L)}; "${hud.msg}" "${hud.big}"`);
    ctx.check(!!out, `the wanted level never went away, driving ${Math.round(700)} m off and waiting (${JSON.stringify(L)})`);
    if (out) ctx.note(`the chase ended: ${out}`);
    ctx.check((await ctx.hud()).stars === L.wanted, `the stars on the HUD (${(await ctx.hud()).stars}) are not the wanted level (${L.wanted})`);
});

// ---- dying: shoot at the police until they shoot the player down; wake at the hospital
leg('death', 'shoot at the police until the player goes down, DOWN, wake outside the hospital', async (ctx) => {
    await ctx.toPlay();
    await getOut(ctx);
    const m0 = await ctx.read(() => window.__NH.money);
    let L = await getWanted(ctx);
    ctx.log(`  wanted: ${JSON.stringify(L)}`);
    // a machine gun (key 8): the trigger held on whatever of the police is nearest, until they shoot back and the player goes down
    await ctx.tap('Digit8'); await ctx.wait(4);
    ctx.log(`  in hand: ${await ctx.read(() => window.__NH.weapons.L.current)}`);
    await ctx.page.mouse.down({ button: 'right' });
    let down = false, firing = false;
    const rd = () => {
        const g = window.__NH, P = g.player.pos; let b = null;
        const add = (x, y, z, kind) => { const d = Math.hypot(x - P.x, z - P.z); if (d < 70 && (!b || d < b.d)) b = { x, y, z, d, kind }; };
        if (g.officers && g.officers.list) for (const o of g.officers.list) if (!(o.down > 0) && o.x !== undefined) add(o.x, (o.y || P.y) + 1.2, o.z, 'officer');
        for (const u of g.police.units) { const p = u.car.group.position; add(p.x, p.y + 0.6, p.z, 'car'); }
        const it = g.weapons.item();
        return { ...(b || {}), yaw: g.rig.yaw, pitch: g.rig.pitch, py: P.y + 1.6, px: P.x, pz: P.z, mag: it ? it.mag : 0, down: g.weapons.down, hp: Math.round(g.weapons.health), wanted: g.police.wanted, units: g.police.units.length, officers: g.officers && g.officers.list ? g.officers.list.length : 0, state: g.state };
    };
    let t = await ctx.read(rd);
    for (let i = 0; i < 150 && !down; i++) {
        if (t.down) { down = true; break; }
        if (t.x !== undefined) {
            const e = wrap(Math.atan2(t.x - t.px, t.z - t.pz) - t.yaw), ep = Math.atan2(t.y - t.py, t.d) - t.pitch;
            if (Math.abs(e) > 0.03 || Math.abs(ep) > 0.03) await turn(ctx, e, ep, 0);
            if (!firing) { await ctx.page.mouse.down({ button: 'left' }); firing = true; }
        } else {
            if (firing) { await ctx.page.mouse.up({ button: 'left' }); firing = false; }
            // nobody after the player any more: shots in the air bring them back
            if (t.wanted === 0) { await turn(ctx, 0, 0.6 - t.pitch, 0); await ctx.page.mouse.down({ button: 'left' }); await ctx.wait(2); await ctx.page.mouse.up({ button: 'left' }); await turn(ctx, 0, -0.6, 0); }
        }
        if (i === 30 || i === 90) { await ctx.shot(`gunfight-${i}`); ctx.log(`  gunfight: ${JSON.stringify({ wanted: t.wanted, units: t.units, officers: t.officers, hp: t.hp, target: t.kind, d: t.d && Math.round(t.d), mag: t.mag })}`); }
        t = await ctx.waitRead(2, rd);
    }
    if (firing) await ctx.page.mouse.up({ button: 'left' });
    ctx.log(`  the last reading: ${JSON.stringify({ wanted: t.wanted, units: t.units, officers: t.officers, hp: t.hp, down: t.down })}`);
    await ctx.page.mouse.up({ button: 'right' });
    await ctx.wait(1);
    await ctx.shot('down');
    let hud = await ctx.hud();
    ctx.log(`  down: ${down}; "${hud.big}" ${JSON.stringify(await law(ctx))}`);
    if (!ctx.check(down, `the police never shot the player down in 300 frames of shooting at them (${JSON.stringify(await law(ctx))})`)) return;
    ctx.check(/DOWN/.test(hud.big), `going down does not say so ("${hud.big}")`);
    const woke = await ctx.until(() => !window.__NH.weapons.down && window.__NH.weapons.health > 50, null, 240000);
    await ctx.wait(6);
    await ctx.shot('woke-at-the-hospital');
    hud = await ctx.hud();
    const after = await ctx.read(() => { const g = window.__NH, P = g.player.pos; let d = 1e9, name = ''; for (const h of g.world.content.spots.hospitals) { const q = Math.hypot(h.x - P.x, h.z - P.z); if (q < d) { d = q; name = h.name; } } return { hospital: name, d: Math.round(d), health: g.weapons.health, money: g.money, wanted: g.police.wanted, mode: g.mode, state: g.state, fade: +getComputedStyle(document.getElementById('fade')).opacity, visible: g.player.visible, knock: g.player.knock }; });
    ctx.log(`  woke: ${woke}; ${JSON.stringify(after)}; "${hud.msg}" ${JSON.stringify(await ctx.where())}`);
    ctx.check(woke && after.d < 40 && after.health > 90 && after.wanted === 0 && after.state === 'playing', `after going down the player does not wake at a hospital, well and not wanted (${JSON.stringify(after)})`);
    ctx.check(after.money < m0 && after.money >= m0 * 0.85, `the hospital does not take about a tenth of the money (${m0} to ${after.money})`);
    ctx.check(after.fade < 0.1, `the picture stays black after waking at the hospital (fade ${after.fade})`);
    // and the player can walk again
    const a = await ctx.where();
    await ctx.wait(10);
    await ctx.hold('KeyW', 8);
    const b = await ctx.where();
    await ctx.shot('walking-from-the-hospital');
    ctx.check(Math.hypot(b.x - a.x, b.z - a.z) > 1, `the player cannot walk after waking at the hospital (moved ${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)} m)`);
});

// ---- arrest: shots, wait for the police, U, hands up, the arrest, out at the station
leg('arrest', 'shots in the street, wait for the police, U puts the hands up, the arrest, out in front of the station', async (ctx) => {
    await ctx.toPlay();
    await getOut(ctx);
    const kit0 = await ctx.read(() => ({ guns: window.__NH.weapons.L.all().filter(Boolean), money: window.__NH.money, hour: window.__NH.hour }));
    let L = await getWanted(ctx);
    ctx.log(`  wanted: ${JSON.stringify(L)}`);
    // U with nobody after the player says so; with the police after him the hands go up
    const near = await ctx.until(() => { const g = window.__NH, P = g.player.pos; for (const u of g.police.units) if (u.car.group.position.distanceTo(P) < 45) return true; return g.police.wanted === 0; }, null, 300000);
    L = await law(ctx);
    ctx.log(`  the police ${near ? 'are here' : 'did not come'}: ${JSON.stringify(L)}`);
    await ctx.shot('police-arrive');
    if (L.wanted === 0) { L = await getWanted(ctx); }
    await ctx.tap('KeyU');
    await ctx.wait(2);
    L = await law(ctx);
    let hud = await ctx.hud();
    await ctx.shot('hands-up');
    ctx.log(`  U: ${JSON.stringify(L)} "${hud.msg}"`);
    ctx.check(L.hands && /hands up/i.test(hud.msg), `U with the police after the player does not put the hands up (${JSON.stringify(L)}, "${hud.msg}")`);
    const arrested = await ctx.until(() => window.__NH.crimes.response.arrests > 0 || window.__NH.weapons.down, null, 400000);
    await ctx.wait(8);
    L = await law(ctx);
    hud = await ctx.hud();
    await ctx.shot('arrested');
    const after = await ctx.read(() => { const g = window.__NH, P = g.player.pos; let d = 1e9, name = ''; for (const h of g.world.content.spots.police) { const q = Math.hypot(h.x - P.x, h.z - P.z); if (q < d) { d = q; name = h.name; } } return { station: name, d: Math.round(d), guns: g.weapons.L.all().filter(Boolean), money: g.money, hour: g.hour, fade: +getComputedStyle(document.getElementById('fade')).opacity, state: g.state }; });
    ctx.log(`  arrested: ${arrested}; ${JSON.stringify(L)}; ${JSON.stringify(after)}; "${hud.msg}" "${hud.big}"`);
    if (!ctx.check(arrested && L.arrests > 0 && !L.down, `with the hands up the police never make the arrest (${JSON.stringify(L)})`)) return;
    ctx.check(after.d < 40 && after.guns.length === 0 && L.wanted === 0 && after.state === 'playing', `after the arrest the player is not in front of a police station, unarmed and free (${JSON.stringify(after)})`);
    ctx.check(after.fade < 0.1, `the picture stays dark after the arrest (fade ${after.fade})`);
    ctx.check(/offence|fined/i.test(hud.msg), `nothing says what the arrest cost ("${hud.msg}")`);
    const a = await ctx.where();
    await ctx.wait(6);
    await ctx.hold('KeyW', 8);
    const b = await ctx.where();
    await ctx.shot('walking-from-the-station');
    ctx.check(Math.hypot(b.x - a.x, b.z - a.z) > 1, 'the player cannot walk after the arrest');
});

// ---- the character wheel: hold Z, point, let go; the flight; the other character
leg('switch', 'hold Z, point the mouse at another character, let go: the flight and the new character; and back', async (ctx) => {
    await ctx.toPlay();
    await openingGone(ctx);
    const who0 = await ctx.read(() => { const g = window.__NH; return { who: g.who, name: g.roster.chars[g.who].name, money: g.money, x: g.playerPos().x, z: g.playerPos().z }; });
    const sw = async (target, label) => {
        await ctx.down('KeyZ');
        await ctx.wait(3);
        const a = target * Math.PI / 2;
        await ctx.moveBy(Math.sin(a) * 130, -Math.cos(a) * 130, 4);
        await ctx.wait(2);
        const w = await ctx.read(() => { const g = window.__NH, w = g.roster.wheel; const r = document.getElementById('charwheelcv').getBoundingClientRect(); return { open: w.open, shown: !document.getElementById('charwheel').classList.contains('hidden'), hot: w.hot, slow: +w.k.toFixed(2), why: w.hot >= 0 ? g.roster.refusal(w.hot) : null, box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] }; });
        await ctx.shot(`character-wheel-${label}`);
        ctx.log(`  wheel: ${JSON.stringify(w)}`);
        ctx.check(w.open && w.shown && w.hot === target, `Z held and the mouse moved does not point the character wheel at character ${target} (${JSON.stringify(w)})`);
        ctx.check(w.box[1] >= 0 && w.box[3] <= ctx.H, `the character wheel is taller than the window (${JSON.stringify(w.box)})`);
        await ctx.up('KeyZ');
        const flying = await ctx.until((t) => window.__NH.state === 'switch' || window.__NH.who === t, target, 120000);
        await ctx.until(() => { const g = window.__NH, f = g.roster.wheel.fly; return g.state !== 'switch' || !f || f.t > 0.4; }, null, 120000);
        await ctx.shot(`flight-${label}`);
        const done = await ctx.until(() => window.__NH.state === 'playing', null, 300000);
        await ctx.wait(6);
        const s = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); return { who: g.who, name: g.roster.chars[g.who].name, money: g.money, x: p.x, z: p.z, mode: g.mode, state: g.state, visible: g.player.visible, hud: !document.getElementById('hud').classList.contains('hidden'), current: g.weapons.L.current }; });
        await ctx.shot(`became-${label}`);
        ctx.log(`  switched: ${JSON.stringify(s)} (${flying ? 'flew' : 'no flight'})`);
        ctx.check(flying && done && s.who === target && s.state === 'playing' && s.hud, `letting go of Z on character ${target} does not switch to them (${JSON.stringify(s)})`);
        return s;
    };
    const s1 = await sw(1, 'second');
    ctx.check(Math.hypot(s1.x - who0.x, s1.z - who0.z) > 30 && s1.money !== who0.money, `the second character is not somewhere else with their own money (${JSON.stringify(s1)} against ${JSON.stringify(who0)})`);
    // the new character can walk (or drive)
    if (s1.mode === 'drive') await getOut(ctx);
    const a = await ctx.where();
    await ctx.hold('KeyW', 8);
    const b = await ctx.where();
    ctx.check(Math.hypot(b.x - a.x, b.z - a.z) > 1, 'the character switched to cannot walk');
    await ctx.shot('second-character-walks');
    const s0 = await sw(0, 'first-again');
    ctx.check(Math.hypot(s0.x - who0.x, s0.z - who0.z) < 25 && s0.money === who0.money, `switching back does not find the first character where she was left, with her money (${JSON.stringify(s0)} against ${JSON.stringify(who0)})`);
});

// From play: Esc, Settings, a tab, a row's choice by its label, Back, Resume.
async function setSetting(ctx, tab, label, value) {
    const { page } = ctx;
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(2);
    await page.click('#pausemenu button[data-act="settings"]');
    await ctx.wait(1);
    await page.click(`#settingstabs button[data-tab="${tab}"]`);
    await ctx.wait(1);
    const i = await ctx.read((label) => { const els = Array.from(document.querySelectorAll('#settingsform select')).filter((e) => e.offsetParent !== null); return els.findIndex((e) => e.previousElementSibling && e.previousElementSibling.textContent === label); }, label);
    if (i < 0) throw new Error(`no settings row "${label}" on the ${tab} tab`);
    await page.locator('#settingsform select:visible').nth(i).selectOption(value);
    await ctx.wait(2);
    await page.click('#settings button[data-act="back"]');
    await ctx.wait(1);
    await page.click('#pausemenu button[data-act="resume"]');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    await ctx.wait(2);
}
const skyState = (ctx) => ctx.read(() => { const g = window.__NH, w = g.world.weather, s = g.world.sky; return { hour: +g.hour.toFixed(2), night: +(s.night || 0).toFixed(2), dusk: +(s.dusk || 0).toFixed(2), mode: w.mode, label: w.label, rain: +w.rain.toFixed(2), fog: +w.fog.toFixed(2), wind: +w.windSpeed.toFixed(1), wet: +w.wet.toFixed(2), overcast: +w.overcast.toFixed(2), clock: document.getElementById('clock').textContent, next: (document.getElementById('wxnext') || {}).textContent || '', lights: g.vehicle ? !!g.vehicle.lightsOn : null }; });

// ---- the sky: the clock and the forecast line, the frame counter, every hour of the day, night, every kind of weather
leg('sky', 'the clock, the forecast line and the frame counter; Y through every hour to night and back to day; each weather held from the Settings: rain, storm, fog, wind; snow that lies on the street in winter', async (ctx) => {
    const { page } = ctx;
    await ctx.toPlay();
    await openingGone(ctx);
    let s = await skyState(ctx);
    ctx.log(`  the sky at the start: ${JSON.stringify(s)}`);
    await ctx.shot('day');
    ctx.check(/^\d\d:\d\d /.test(s.clock) && s.clock.includes(s.label.split('  ')[0]), `the clock line does not show the time and the weather ("${s.clock}", weather "${s.label}")`);
    ctx.check(s.next.trim().length > 3, `no forecast line under the clock ("${s.next}")`);
    let lay = await ctx.layout(['#district', '#clock', '#wxnext', '#vitals', '#minimapwrap', '#fpsmeter', '#compass']);
    ctx.check(!lay.off.length && !lay.over.length, `the clock, the forecast line and the frame counter run off the window or over something (${JSON.stringify(lay)})`);
    // the frame counter
    const fps = await ctx.read(() => { const e = document.getElementById('fpsmeter'), r = e.getBoundingClientRect(); return { shown: !e.classList.contains('hidden') && r.width > 0, text: e.textContent, box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] }; });
    ctx.log(`  frame counter: ${JSON.stringify(fps)}`);
    ctx.check(fps.shown && /\d+ FPS · 1% low \d+/.test(fps.text), `the frame counter is not shown in the corner with frames a second and the slowest 1 % ("${fps.text}")`);
    await ctx.tap('F1'); await ctx.wait(12);
    const dbg = await ctx.read(() => { const e = document.getElementById('fps'), r = e.getBoundingClientRect(), m = document.getElementById('fpsmeter').getBoundingClientRect(); return { shown: !e.classList.contains('hidden'), text: e.textContent.slice(0, 80), box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], meter: [Math.round(m.left), Math.round(m.top), Math.round(m.right), Math.round(m.bottom)] }; });
    await ctx.shot('f1-numbers');
    ctx.log(`  F1: ${JSON.stringify(dbg)}`);
    ctx.check(dbg.shown && /fps/.test(dbg.text), `F1 does not show the frame numbers (${JSON.stringify(dbg)})`);
    ctx.check(!(dbg.box[0] < dbg.meter[2] && dbg.box[2] > dbg.meter[0] && dbg.box[1] < dbg.meter[3] && dbg.box[3] > dbg.meter[1]), `the F1 numbers are drawn over the frame counter (${JSON.stringify(dbg)})`);
    await ctx.tap('F1'); await ctx.wait(1);
    ctx.check(await ctx.read(() => document.getElementById('fps').classList.contains('hidden')), 'F1 a second time does not hide the frame numbers');

    // every hour of the day: Y is an hour later
    const h0 = s.hour;
    let dark = null;
    for (let i = 0; i < 24; i++) {
        await ctx.tap('KeyY');
        await ctx.wait(3);
        s = await skyState(ctx);
        await ctx.shot(`hour-${String(Math.floor(s.hour)).padStart(2, '0')}`);
        if (s.night > 0.9 && !dark) dark = s;
    }
    ctx.log(`  the darkest hour seen: ${JSON.stringify(dark)}`);
    ctx.check(Math.abs(s.hour - h0) < 0.6 || Math.abs(s.hour - h0) > 23.4, `twenty-four presses of Y do not bring the clock round to where it was (${h0} to ${s.hour})`);
    ctx.check(!!dark, 'no hour of the day is night');
    if (dark) ctx.check(dark.lights === true, `the car's lights do not come on by themselves at night (${JSON.stringify(dark)})`);
    await ctx.tap('KeyT'); await ctx.wait(2);
    const back = await skyState(ctx);
    ctx.check(Math.abs(((back.hour - s.hour + 36) % 24) - 12 + 1) < 0.2, `T does not go an hour earlier (${s.hour} to ${back.hour})`);
    await ctx.tap('KeyY');

    // each weather, held from the settings
    const kinds = [['rain', 'rain'], ['storm', 'rain'], ['fog', 'fog'], ['windy', 'wind'], ['drizzle', 'rain'], ['snow', null], ['hail', null], ['dust', null], ['overcast', null], ['mist', 'fog']];
    for (const [k, want] of kinds) {
        await setSetting(ctx, 'Weather', 'Weather', k);
        await ctx.until((k) => window.__NH.world.weather.mode === k, k, 60000);
        await ctx.wait(k === 'rain' || k === 'storm' || k === 'windy' ? 16 : 10);
        s = await skyState(ctx);
        await ctx.shot(`weather-${k}`);
        ctx.log(`  ${k}: ${JSON.stringify(s)}`);
        ctx.check(s.mode === k, `the weather set to ${k} in the settings is ${s.mode}`);
        if (want === 'rain') ctx.check(s.rain > 0.15, `${k}: no rain is falling (${s.rain})`);
        if (want === 'fog') ctx.check(s.fog > 0.2, `${k}: no fog (${s.fog})`);
        if (want === 'wind') ctx.check(s.wind > 6, `${k}: no wind (${s.wind} m/s)`);
        ctx.check(s.clock.includes(s.label.split('  ')[0]), `${k}: the clock line does not name the weather ("${s.clock}")`);
        lay = await ctx.layout(['#district', '#clock', '#wxnext', '#vitals', '#minimapwrap', '#wxradio', '#wxalert', '#msg', '#topright']);
        ctx.check(!lay.off.length && !lay.over.length, `${k}: the weather's lines on the HUD run off the window or over something (${JSON.stringify(lay)})`);
    }
    // snow that lies: winter, snow held, the day at its shortest (an hour of the game in ten seconds), and the street goes white
    // (how bright the lower half of the picture is, from the picture itself)
    const brightness = async () => {
        const b64 = (await page.screenshot({ timeout: 180000 })).toString('base64');
        return ctx.read(async (b64) => {
            const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
            const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
            const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext('2d');
            x.drawImage(bmp, 0, 0);
            const h0 = Math.floor(bmp.height / 2), d = x.getImageData(0, h0, bmp.width, bmp.height - h0).data;
            let s = 0;
            for (let i = 0; i < d.length; i += 16) s += d[i] + d[i + 1] + d[i + 2];
            return s / (d.length / 16) / 3;
        }, b64);
    };
    await setSetting(ctx, 'Weather', 'Weather', 'clear');
    for (let i = 0; i < 24 && Math.abs((await skyState(ctx)).hour - 13) > 0.8; i++) await ctx.tap('KeyY');
    await ctx.wait(6);
    const bare = await brightness();
    await ctx.shot('street-before-the-snow');
    await setSetting(ctx, 'Weather', 'Season', 'winter');
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(2);
    await page.click('#pausemenu button[data-act="settings"]');
    await ctx.wait(1);
    await page.click('#settingstabs button[data-tab="Game"]');
    await ctx.wait(1);
    const day0 = await ctx.read(() => window.__NH.settings.dayMinutes);
    const dayRow = async (key) => {
        const i = await ctx.read(() => { const els = Array.from(document.querySelectorAll('#settingsform input[type=range]')).filter((e) => e.offsetParent !== null); return els.findIndex((e) => e.parentElement.previousElementSibling && e.parentElement.previousElementSibling.textContent === 'Length of a day'); });
        if (i < 0) return false;
        await page.locator('#settingsform input[type=range]:visible').nth(i).focus();
        await page.keyboard.press(key);
        await ctx.wait(2);
        return true;
    };
    const short = await dayRow('Home');
    await page.click('#settings button[data-act="back"]');
    await ctx.wait(1);
    await page.click('#pausemenu button[data-act="resume"]');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    ctx.check(short && (await ctx.read(() => window.__NH.settings.dayMinutes)) < day0, 'the "Length of a day" slider does not go to its shortest with the Home key');
    await setSetting(ctx, 'Weather', 'Weather', 'snow');
    let lying = null;
    for (let i = 0; i < 40; i++) {
        lying = await ctx.waitRead(10, () => { const w = window.__NH.world.weather; return { depth: +w.snowDepth.toFixed(1), temp: Math.round(w.temp), mode: w.mode }; });
        if (lying.depth > 12) break;
    }
    await ctx.wait(4);
    const white = await brightness();
    await ctx.shot('street-under-snow');
    ctx.log(`  snow: ${JSON.stringify(lying)}; the lower half of the picture ${bare.toFixed(0)} before, ${white.toFixed(0)} under it`);
    if (ctx.check(lying && lying.depth > 5, `in winter with snow held and the day at its shortest, no snow lies after ${40 * 10} frames (${JSON.stringify(lying)})`))
        ctx.check(white > bare + 15, `${lying.depth} cm of snow on the ground and the street is no whiter in the picture (${bare.toFixed(0)} before, ${white.toFixed(0)} under snow)`);
    // (back as it was: the day's length, the season)
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(2);
    await page.click('#pausemenu button[data-act="settings"]');
    await ctx.wait(1);
    await page.click('#settingstabs button[data-tab="Game"]');
    await ctx.wait(1);
    await dayRow('End');
    await page.click('#settings button[data-act="back"]');
    await ctx.wait(1);
    await page.click('#pausemenu button[data-act="resume"]');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    await setSetting(ctx, 'Weather', 'Season', 'auto');
    // rain at night, with the lights on, driving
    await setSetting(ctx, 'Weather', 'Weather', 'rain');
    for (let i = 0; i < 24 && !((await skyState(ctx)).night > 0.9); i++) { await ctx.tap('KeyY'); await ctx.wait(1); }
    await ctx.hold('KeyW', 10);
    await ctx.shot('rain-at-night-driving');
    await ctx.holdUntil('Space', () => window.__NH.vehicle.vel.length() < 0.5, null, 60000);
    // the pause menu's forecast
    await setSetting(ctx, 'Weather', 'Weather', 'auto');
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(3);
    await ctx.shot('pause-forecast');
    const fc = await ctx.read(() => { const c = document.getElementById('wxforecast'), n = document.getElementById('wxnote'); const r = c ? c.getBoundingClientRect() : null; return { canvas: !!c && r.width > 50, box: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] : null, note: n ? n.textContent : '' }; });
    ctx.log(`  forecast in the pause menu: ${JSON.stringify(fc)}`);
    ctx.check(fc.canvas && fc.box[3] <= ctx.H && fc.box[2] <= ctx.W, `the pause menu's forecast is missing or outside the window (${JSON.stringify(fc)})`);
    lay = await ctx.layout(['#pausemenu button', '#wxforecast', '#wxnote', '#pausenote']);
    ctx.check(!lay.off.length && !lay.over.length, `the forecast in the pause menu runs over the buttons or off the window (${JSON.stringify(lay)})`);
});

// A waypoint set as a player sets it: M, the map zoomed until the place is on it, a click
// on the place, M again. Returns the metres by road the game then shows.
export async function routeTo(ctx, x, z) {
    const { page } = ctx;
    await ctx.tap('KeyM');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(3);
    let pt = await mapPoint(ctx, x, z);
    for (let i = 0; i < 6 && !pt.in; i++) { await page.click('.mapzoom button[data-map="out"]'); await ctx.wait(1); pt = await mapPoint(ctx, x, z); }
    // (a waypoint already there is cleared by the first click: click once more then)
    await ctx.moveTo(pt.x, pt.y, 4); await page.mouse.down(); await page.mouse.up(); await ctx.wait(2);
    let wp = await ctx.read(() => { const n = window.__NH.nav; return n.waypoint ? { x: n.waypoint.x, z: n.waypoint.z, d: n.distance, label: n.waypoint.label } : null; });
    if (!wp) { await page.mouse.down(); await page.mouse.up(); await ctx.wait(2); wp = await ctx.read(() => { const n = window.__NH.nav; return n.waypoint ? { x: n.waypoint.x, z: n.waypoint.z, d: n.distance, label: n.waypoint.label } : null; }); }
    if (!wp) ctx.check(false, `a click on the big map at ${Math.round(pt.x)}, ${Math.round(pt.y)} of a ${ctx.W} x ${ctx.H} window set no waypoint (the map is at ${JSON.stringify(pt.rect.map(Math.round))})`);
    await page.keyboard.press('KeyM');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    await ctx.wait(2);
    return wp;
}
// Drive to a place: a waypoint on the map, the route followed, the last metres straight at it.
export async function driveNear(ctx, x, z, { frames = 900, top = 17, tol = 10 } = {}) {
    const wp = await routeTo(ctx, x, z);
    ctx.log(`  route to ${Math.round(x)}, ${Math.round(z)}: ${wp ? `${Math.round(wp.d)} m by road${wp.label ? ` ("${wp.label}")` : ''}` : 'no waypoint'}`);
    const r = await followRoute(ctx, { frames, top, done: `(() => { const p = window.__NH.playerPos(); return Math.hypot(p.x - (${x}), p.z - (${z})) < ${tol}; })()` });
    if (await ctx.read(() => !!window.__NH.nav.waypoint)) { await ctx.tap('KeyX'); }
    const d = await ctx.read(({ x, z }) => { const p = window.__NH.playerPos(); return Math.hypot(p.x - x, p.z - z); }, { x, z });
    await ctx.holdUntil('Space', () => { const v = window.__NH.vehicle; return !v || v.vel.length() < 0.5; }, null, 60000);
    return { ...r, d };
}

// ---- things to do: a postcard, a hidden package, a stunt jump, a race from its marker to its finish
leg('activities', 'a postcard picked up on foot, a stunt jump off the nearest ramp, a race started with E at its marker and driven to the finish', async (ctx) => {
    await ctx.toPlay();
    await openingGone(ctx);
    // --- the taxi rank: E starts a shift (a fare to pick up, a route to it), E ends it
    const rank = await ctx.read(() => { const g = window.__NH, P = g.playerPos(); let b = null; for (const m of g.activities.markers) { if (m.type !== 'taxi' || m.hidden || m.fare) continue; const d = Math.hypot(m.x - P.x, m.z - P.z); if (!b || d < b.d) b = { name: m.name, x: m.x, z: m.z, d }; } return b; });
    ctx.log(`  the nearest taxi rank: ${JSON.stringify(rank)}`);
    let r = await driveNear(ctx, rank.x, rank.z, { tol: 4, frames: 700 });
    if (r.d > 4.5) await driveTo(ctx, rank.x, rank.z, { tol: 3, frames: 150, top: 6 });
    await ctx.wait(2);
    let hud = await ctx.hud();
    await ctx.shot('at-the-taxi-rank');
    ctx.check(/^E: start a taxi shift/.test(hud.hint), `in the taxi rank's marker there is no "E: start a taxi shift" prompt ("${hud.hint}")`);
    await ctx.tap('KeyE'); await ctx.wait(3);
    let taxi = await ctx.read(() => { const g = window.__NH, c = g.activities.current, n = g.nav; return { kind: c ? c.kind : null, stage: c ? c.stage : null, target: n.target ? { label: n.target.label, d: Math.round(n.distance) } : null }; });
    hud = await ctx.hud();
    await ctx.shot('taxi-shift');
    ctx.log(`  E: ${JSON.stringify(taxi)} "${hud.big}" "${hud.msg}" mission "${hud.mission}"`);
    ctx.check(taxi.kind === 'taxi' && taxi.target && /E ends the shift/.test(hud.msg), `E at the taxi rank does not start a shift with a passenger to pick up and a route (${JSON.stringify(taxi)}, "${hud.msg}")`);
    await ctx.wait(6);
    await ctx.tap('KeyE'); await ctx.wait(3);
    taxi = await ctx.read(() => { const g = window.__NH; return { kind: g.activities.current ? g.activities.current.kind : null, target: !!g.nav.target }; });
    hud = await ctx.hud();
    ctx.log(`  E again: ${JSON.stringify(taxi)} "${hud.msg}"`);
    ctx.check(taxi.kind === null && !taxi.target && /Shift over/.test(hud.msg), `E during a taxi shift does not end it (${JSON.stringify(taxi)}, "${hud.msg}")`);

    const m0 = await ctx.read(() => window.__NH.money);
    // --- the nearest postcard
    const card = await ctx.read(() => { const g = window.__NH, A = g.activities, P = g.playerPos(); const all = A.cards.concat(A.county ? A.county.cards : [], A.map && A.map.cardList ? A.map.cardList : []); let b = null; for (const c of all) { if (g.progress.postcards.includes(c.id)) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (!b || d < b.d) b = { id: c.id, x: c.x, z: c.z, d }; } return b; });
    ctx.log(`  the nearest postcard: ${JSON.stringify(card)}`);
    r = await driveNear(ctx, card.x, card.z, { tol: 14 });
    await ctx.shot('near-the-postcard');
    ctx.log(`  drove to it: ${JSON.stringify(r)}`);
    let got = await ctx.read((id) => window.__NH.progress.postcards.includes(id), card.id);
    if (!got) {
        await getOut(ctx);
        await walkTo(ctx, card.x, card.z, { run: true, tol: 1.5, frames: 200, stopAt: `window.__NH.progress.postcards.includes(${card.id})` });
        got = await ctx.read((id) => window.__NH.progress.postcards.includes(id), card.id);
    }
    await ctx.wait(1);
    await ctx.shot('postcard');
    hud = await ctx.hud();
    const m1 = await ctx.read(() => window.__NH.money);
    ctx.log(`  postcard: ${got}; "${hud.big}" "${hud.msg}" money ${m0} to ${m1}`);
    ctx.check(got && m1 >= m0 + 100, `walking over the postcard does not collect it (${got}, money ${m0} to ${m1})`);
    ctx.check(/POSTCARD/.test(hud.big) || /\+\$100/.test(hud.msg), `collecting a postcard says nothing ("${hud.big}" "${hud.msg}")`);
    if ((await ctx.where()).mode === 'foot') {
        // back to the car
        const car = await ctx.read(() => { const p = window.__NH.ownCar.group.position; return { x: p.x, z: p.z }; });
        await walkTo(ctx, car.x, car.z, { run: true, tol: 3.2, frames: 200 });
        ctx.check(await getIn(ctx), 'F at the car after the postcard does not get the player in');
    }

    // --- the nearest stunt ramp: lined up from behind, flat out over it
    const ramp = await ctx.read(() => { const g = window.__NH, P = g.playerPos(); let b = null; for (const q of g.activities.ramps) { const d = Math.hypot(q.x - P.x, q.z - P.z); if (!b || d < b.d) b = { id: q.id, x: q.x, z: q.z, fx: q.fx, fz: q.fz, d }; } return b; });
    ctx.log(`  the nearest ramp: ${JSON.stringify(ramp)}`);
    r = await driveNear(ctx, ramp.x - ramp.fx * 75, ramp.z - ramp.fz * 75, { tol: 12 });
    ctx.log(`  behind the ramp: ${JSON.stringify(r)}`);
    await driveTo(ctx, ramp.x - ramp.fx * 55, ramp.z - ramp.fz * 55, { tol: 5, frames: 200, top: 8, stop: true });
    await ctx.shot('lined-up-for-the-ramp');
    const st0 = await ctx.read(() => ({ stunts: window.__NH.progress.stunts.length, money: window.__NH.money }));
    await driveTo(ctx, ramp.x + ramp.fx * 4, ramp.z + ramp.fz * 4, { tol: 3.5, frames: 120, top: 45, stop: false });
    await ctx.shot('on-the-ramp');
    // in the air: hands off, then the landing
    await ctx.until(() => { const v = window.__NH.vehicle; return v && v.groundedCount >= 2 && v.airTime < 0.1; }, null, 60000);
    await ctx.wait(2);
    await ctx.shot('after-the-jump');
    hud = await ctx.hud();
    const st1 = await ctx.read(() => ({ stunts: window.__NH.progress.stunts.length, money: window.__NH.money }));
    ctx.log(`  the jump: ${JSON.stringify(st0)} to ${JSON.stringify(st1)}; "${hud.big}" "${hud.msg}"`);
    ctx.check(st1.stunts === st0.stunts + 1 && st1.money > st0.money && /STUNT JUMP/.test(hud.big), `driving flat out over a stunt ramp is not counted as a stunt jump (${JSON.stringify(st0)} to ${JSON.stringify(st1)}; "${hud.big}")`);
    await ctx.holdUntil('Space', () => { const v = window.__NH.vehicle; return !v || v.vel.length() < 0.5; }, null, 60000);
    await ctx.tap('KeyR'); await ctx.wait(3);

    // --- a race: the nearest of the short ones, from its marker (E) to the finish
    const race = await ctx.read(() => { const g = window.__NH, P = g.playerPos(); let b = null; for (const q of g.activities.races) { const d = Math.hypot(q.start.x - P.x, q.start.z - P.z); const cost = d + q.length; if (!b || cost < b.cost) b = { id: q.id, name: q.name, x: q.start.x, z: q.start.z, d, length: q.length, cps: q.checkpoints.length, par: q.par, cost }; } return b; });
    ctx.log(`  the race: ${JSON.stringify(race)}`);
    r = await driveNear(ctx, race.x, race.z, { tol: 4, frames: 1200 });
    if (r.d > 4.5) await driveTo(ctx, race.x, race.z, { tol: 3, frames: 150, top: 6 });
    await ctx.wait(2);
    hud = await ctx.hud();
    await ctx.shot('at-the-race-marker');
    ctx.log(`  at the marker: hint "${hud.hint}" ${JSON.stringify(await ctx.where())}`);
    ctx.check(/^E: race/.test(hud.hint), `standing in the race's marker shows no "E: race" prompt ("${hud.hint}")`);
    await ctx.tap('KeyE');
    await ctx.wait(2);
    let cur = await ctx.read(() => { const c = window.__NH.activities.current; return c ? { kind: c.kind, idx: c.idx, time: c.time } : null; });
    hud = await ctx.hud();
    await ctx.shot('race-countdown');
    ctx.log(`  E: ${JSON.stringify(cur)} "${hud.big}" mission "${hud.mission}"`);
    if (!ctx.check(cur && cur.kind === 'race', `E in the race's marker does not start the race (${JSON.stringify(cur)})`)) return;
    await ctx.until(() => { const c = window.__NH.activities.current; return !c || c.time > 0; }, null, 120000);
    const mr = await ctx.read(() => window.__NH.money);
    let fin = false;
    for (let i = 0; i < 12 && !fin; i++) {
        await followRoute(ctx, { frames: 200, top: 17, done: '!window.__NH.activities.current' });
        cur = await ctx.read(() => { const c = window.__NH.activities.current; return c ? { idx: c.idx, time: +c.time.toFixed(1), n: c.race.checkpoints.length } : null; });
        hud = await ctx.hud();
        ctx.log(`  racing: ${JSON.stringify(cur)} nav "${hud.nav}"`);
        if (i === 0) { await ctx.shot('racing'); const lay = await ctx.layout(HUD_PARTS.concat(['#navline'])); ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other in a race (${JSON.stringify(lay)})`); }
        fin = !cur;
    }
    await ctx.wait(1);
    await ctx.shot('race-finished');
    hud = await ctx.hud();
    const mr1 = await ctx.read(() => window.__NH.money);
    ctx.log(`  the finish: ${fin}; "${hud.big}" "${hud.msg}" money ${mr} to ${mr1}`);
    ctx.check(fin && mr1 > mr && /GOLD|SILVER|BRONZE|FINISHED/.test(hud.big), `the race does not end at its last checkpoint with a result and prize money (${fin}; "${hud.big}"; money ${mr} to ${mr1})`);
    await ctx.holdUntil('Space', () => { const v = window.__NH.vehicle; return !v || v.vel.length() < 0.5; }, null, 60000);
    ctx.check(await ctx.read(() => !window.__NH.nav.target), 'the race\'s route stays on the map after the finish');
});

// ---- a mission from its marker to its end screen
leg('mission', 'the first story mission: drive to its star, E, the opening scene, drive to the lock-up, the closing scene, the end screen', async (ctx) => {
    const { page } = ctx;
    await ctx.toPlay();
    await openingGone(ctx);
    const ms = await ctx.read(() => { const g = window.__NH, P = g.playerPos(); return g.missions.markers.filter((m) => m.shown).map((m) => ({ id: m.def.id, name: m.def.name, x: m.x, z: m.z, d: Math.hypot(m.x - P.x, m.z - P.z) })).sort((a, b) => a.d - b.d); });
    ctx.log(`  missions on offer: ${ms.map((m) => `${m.name} ${Math.round(m.d)} m`).join(', ')}`);
    const m = ms.find((x) => x.id === 'prologue') || ms[0];
    if (!ctx.check(!!m, 'no mission is on offer in a new game')) return;
    // the list of missions (O)
    await ctx.tap('KeyO');
    await ctx.wait(3);
    await ctx.shot('mission-list');
    const list = await ctx.read(() => { const b = document.getElementById('mlistbody'); return { shown: !!b && b.offsetParent !== null, text: b ? b.innerText.replace(/\s+/g, ' ').slice(0, 300) : '', state: window.__NH.state }; });
    ctx.log(`  O: ${JSON.stringify(list)}`);
    ctx.check(list.shown && list.text.includes(m.name), `O does not open the mission list with "${m.name}" in it (${JSON.stringify(list)})`);
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    await ctx.wait(2);
    const m0 = await ctx.read(() => window.__NH.money);
    let r = await driveNear(ctx, m.x, m.z, { tol: 3, frames: 1500 });
    if (r.d > 3) await driveTo(ctx, m.x, m.z, { tol: 2.2, frames: 200, top: 6 });
    await ctx.wait(2);
    let hud = await ctx.hud();
    await ctx.shot('at-the-mission-star');
    ctx.log(`  at the star: hint "${hud.hint}" crime "${hud.crime}" ${JSON.stringify(await ctx.where())}`);
    ctx.check(`${hud.hint} ${hud.crime}`.includes(`E: ${m.name}`), `standing in the mission's marker shows no "E:" prompt with its name ("${hud.hint}" "${hud.crime}")`);
    // E with the car still under power, as a player arrives: the scene holds the car
    const c0 = await ctx.where();
    await ctx.down('KeyW');
    await ctx.tap('KeyE');
    await ctx.wait(5);
    await ctx.up('KeyW');
    const c1 = await ctx.where();
    let st = await ctx.read(() => { const M = window.__NH.missions; return { current: M.current ? M.current.def.id : null, step: M.current ? M.current.i : -1, scene: !!(M.scene || (M.current && M.current.scene)), subs: document.getElementById('subs').textContent, mission: document.getElementById('mission').innerText }; });
    await ctx.shot('mission-opening-scene');
    ctx.log(`  E: ${JSON.stringify(st)}`);
    if (!ctx.check(st.current === m.id, `E in the mission's marker does not start it (${JSON.stringify(st)})`)) return;
    ctx.check(st.subs.trim().length > 3, `the opening scene has no subtitles ("${st.subs}")`);
    ctx.log(`  the car in the scene, W held: ${Math.hypot(c1.x - c0.x, c1.z - c0.z).toFixed(1)} m in six frames, ${c1.speed} m/s`);
    ctx.check(Math.hypot(c1.x - c0.x, c1.z - c0.z) < 4 && c1.speed < 3, `during the mission's opening scene the car is still driven by the keys: it went ${Math.hypot(c1.x - c0.x, c1.z - c0.z).toFixed(1)} m and does ${c1.speed} m/s with W held, while the camera is on the speakers`);
    // Space skips a line: on to the first objective
    for (let i = 0; i < 30; i++) { if (await ctx.read(() => !!window.__NH.nav.target)) break; await ctx.tap('Space'); await ctx.wait(2); if (i === 2) await ctx.shot('mission-scene-line'); }
    st = await ctx.read(() => { const g = window.__NH, n = g.nav; return { target: n.target ? { label: n.target.label, objective: !!n.target.objective, d: Math.round(n.distance) } : null, mission: document.getElementById('mission').innerText.replace(/\s+/g, ' '), mode: g.mode }; });
    await ctx.shot('mission-objective');
    ctx.log(`  the objective: ${JSON.stringify(st)}`);
    ctx.check(st.target && st.target.objective && st.mission.length > 5, `after the scene no objective is shown with a route to it (${JSON.stringify(st)})`);
    let lay = await ctx.layout(HUD_PARTS.concat(['#navline']));
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other in a mission (${JSON.stringify(lay)})`);
    if ((await ctx.where()).mode === 'foot') ctx.check(await getIn(ctx), 'the car cannot be got into after the mission\'s scene');
    let done = false;
    for (let i = 0; i < 8 && !done; i++) {
        r = await followRoute(ctx, { frames: 200, top: 13, done: '!window.__NH.nav.target || !window.__NH.missions.current || window.__NH.state !== "playing"' });
        done = await ctx.read(() => !window.__NH.nav.target || !window.__NH.missions.current || window.__NH.state !== 'playing');
        ctx.log(`  driving to the objective: ${JSON.stringify(r)}`);
    }
    await ctx.holdUntil('Space', () => { const v = window.__NH.vehicle; return !v || v.vel.length() < 0.5; }, null, 30000);
    await ctx.shot('mission-at-the-objective');
    // the closing scene, line by line, to the end screen
    let end = false;
    for (let i = 0; i < 40 && !end; i++) { end = await ctx.read(() => { const b = document.querySelector('button[data-do="endok"], button[data-do="endretry"]'); return !!b && b.offsetParent !== null; }); if (!end) { await ctx.tap('Space'); await ctx.wait(2); } }
    await ctx.wait(2);
    await ctx.shot('mission-end-screen');
    const es = await ctx.read(() => { const t = document.getElementById('metitle'), b = document.getElementById('mebody'); return { title: t ? t.textContent : '', body: b ? b.innerText.replace(/\s+/g, ' ').slice(0, 300) : '', state: window.__NH.state, lock: !!document.pointerLockElement }; });
    ctx.log(`  the end screen: ${JSON.stringify(es)}`);
    if (!ctx.check(end && /passed/.test(es.title), `the mission does not end with its "passed" screen (${JSON.stringify(es)})`)) return;
    await ctx.clickBack('button[data-do="endok"]');
    await ctx.until(() => window.__NH.state === 'playing', null, 60000);
    await ctx.wait(4);
    await ctx.shot('after-the-mission');
    const after = await ctx.read(() => { const g = window.__NH, M = g.missions; return { done: M.isDone('prologue'), money: g.money, current: !!M.current, target: !!g.nav.target, offered: M.markers.filter((m) => m.shown).map((m) => m.def.name) }; });
    ctx.log(`  after: ${JSON.stringify(after)} (money was ${m0})`);
    ctx.check(after.done && after.money >= m0 + 500 && !after.current, `after the end screen the mission is not done and paid (${JSON.stringify(after)})`);
    ctx.check(after.offered.length >= 1 && !after.offered.includes(m.name), `the next missions are not on offer after the first (${after.offered.join(', ')})`);
});

// Where the vehicle the player is in appears on the screen (0, 0 is the middle; 1 the edge).
const onScreen = (ctx) => ctx.read(() => {
    const g = window.__NH, v = g.vehicle; if (!v) return null;
    const p = v.group.position.clone().project(g.camera);
    let shown = v.group.visible; for (let o = v.group.parent; o && shown; o = o.parent) shown = o.visible;
    let meshes = 0; v.group.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && o.material && o.material.visible !== false && (o.count === undefined || o.count > 0)) meshes++; });
    return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), behind: p.z > 1, shown, meshes, dist: +g.camera.position.distanceTo(v.group.position).toFixed(1) };
});

// ---- a boat: to the docks, swim out, F, drive it on the water, get out
leg('boat', 'drive to the docks, walk and swim to the boat, F, sail it (throttle, steering), the camera, get out', async (ctx) => {
    await ctx.toPlay();
    await openingGone(ctx);
    const boat = await ctx.read(() => { const g = window.__NH, P = g.playerPos(); let b = null; for (const s of g.fleet.slots) { if (s.kind !== 'boat') continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (!b || d < b.d) b = { name: s.name, x: s.x, z: s.z, d }; } return b; });
    ctx.log(`  the nearest boat: ${JSON.stringify(boat)}`);
    const r = await driveNear(ctx, boat.x, boat.z, { tol: 25, frames: 1400 });
    ctx.log(`  at the docks: ${JSON.stringify(r)}`);
    await ctx.shot('at-the-docks');
    await getOut(ctx);
    // to the boat, over the quay and through the water
    const d = await walkTo(ctx, boat.x, boat.z, { run: true, tol: 3.2, frames: 400, stopAt: `(() => { const g = window.__NH, p = g.player.pos; for (const v of g.vehicles) if (v.type === 'boat' && v.group.position.distanceTo(p) - (v.hw || 1) < 3.8) return true; return false; })()` });
    const sw = await ctx.read(() => ({ swimming: !!window.__NH.player.swimming, y: window.__NH.player.pos.y }));
    await ctx.shot('by-the-boat');
    ctx.log(`  by the boat: ${d.toFixed(1)} m from its place, ${JSON.stringify(sw)}; hint "${(await ctx.hud()).hint}"`);
    const inBoat = await getIn(ctx);
    const v = await ctx.read(() => { const v = window.__NH.vehicle; return v ? { type: v.type, name: v.name } : null; });
    await ctx.wait(3);
    await ctx.shot('in-the-boat');
    ctx.log(`  F: ${inBoat} ${JSON.stringify(v)}`);
    if (!ctx.check(inBoat && v && v.type === 'boat', `F beside the boat does not put the player in it (${JSON.stringify(v)})`)) return;
    let s = await onScreen(ctx);
    ctx.check(s.shown && s.meshes > 0 && Math.abs(s.x) < 0.25 && !s.behind, `the boat is not in the middle of the picture (${JSON.stringify(s)})`);
    let lay = await ctx.layout(HUD_PARTS);
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other in a boat (${JSON.stringify(lay)})`);
    const b0 = await ctx.where();
    await ctx.hold('KeyW', 14);
    const b1 = await ctx.where();
    await ctx.shot('boat-under-way');
    ctx.check(Math.hypot(b1.x - b0.x, b1.z - b0.z) > 8, `W does not move the boat (${Math.hypot(b1.x - b0.x, b1.z - b0.z).toFixed(1)} m in fourteen frames)`);
    const y0 = await ctx.read(() => window.__NH.vehicle.yaw);
    await ctx.hold(['KeyW', 'KeyA'], 8);
    const y1 = await ctx.read(() => window.__NH.vehicle.yaw);
    await ctx.hold(['KeyW', 'KeyD'], 12);
    const y2 = await ctx.read(() => window.__NH.vehicle.yaw);
    await ctx.shot('boat-turning');
    ctx.check(Math.abs(wrap(y1 - y0)) > 0.1 && Math.sign(wrap(y2 - y1)) === -Math.sign(wrap(y1 - y0)), `A and D do not steer the boat left and right (heading ${y0.toFixed(2)}, ${y1.toFixed(2)}, ${y2.toFixed(2)})`);
    s = await onScreen(ctx);
    ctx.check(s.shown && Math.abs(s.x) < 0.35, `the boat leaves the middle of the picture while turning (${JSON.stringify(s)})`);
    await ctx.tap('KeyC'); await ctx.wait(2); await ctx.shot('boat-seat-camera'); await ctx.tap('KeyC');
    await ctx.wait(4);
    const mode = await getOut(ctx);
    await ctx.wait(3);
    await ctx.shot('out-of-the-boat');
    ctx.check(mode === 'foot', 'F does not get the player out of the boat');
    ctx.log(`  out: ${JSON.stringify(await ctx.where())} swimming ${await ctx.read(() => !!window.__NH.player.swimming)}`);
});

// ---- an aircraft from the airfield: take off, fly, land
leg('plane', 'drive to the airfield, into the light aircraft, taxi to the runway, S brakes, take off, a low hop, land and stop; round, off again, climb, level flight, a bank', async (ctx) => {
    await ctx.toPlay();
    await openingGone(ctx);
    const pl = await ctx.read(() => { const g = window.__NH, P = g.playerPos(), rw = g.world.content.landmarks.runway; let b = null; for (const s of g.fleet.slots) { if (s.kind !== 'plane' || !/Cessna/.test(s.name)) continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (!b || d < b.d) b = { name: s.name, x: s.x, z: s.z, yaw: s.yaw, d }; } return { plane: b, runway: rw || null }; });
    ctx.log(`  the nearest light aircraft: ${JSON.stringify(pl)}`);
    const { plane, runway } = pl;
    let r = await driveNear(ctx, plane.x, plane.z, { tol: 14, frames: 2200 });
    ctx.log(`  at the airfield: ${JSON.stringify(r)}`);
    if (r.d > 14) r = { d: await driveTo(ctx, plane.x - 9, plane.z + 9, { tol: 6, frames: 300, top: 10 }) };
    await ctx.shot('at-the-airfield');
    await getOut(ctx);
    await walkTo(ctx, plane.x, plane.z, { run: true, tol: 3.5, frames: 200, stopAt: `(() => { const g = window.__NH, p = g.player.pos; for (const v of g.vehicles) if (v.type === 'plane' && v.group.position.distanceTo(p) - (v.hw || 1) < 3.8) return true; return false; })()` });
    await ctx.shot('by-the-aircraft');
    const inPlane = await getIn(ctx);
    let v = await ctx.read(() => { const v = window.__NH.vehicle; return v ? { type: v.type, name: v.name } : null; });
    await ctx.wait(3);
    await ctx.shot('in-the-aircraft');
    ctx.log(`  F: ${inPlane} ${JSON.stringify(v)}`);
    if (!ctx.check(inPlane && v && v.type === 'plane', `F beside the aircraft does not put the player in it (${JSON.stringify(v)})`)) return;
    let scr = await onScreen(ctx);
    ctx.log(`  on screen: ${JSON.stringify(scr)}`);
    ctx.check(scr.shown && scr.meshes > 0 && !scr.behind && Math.abs(scr.x) < 0.2 && Math.abs(scr.y) < 0.6, `on the ground the aircraft is not drawn in the middle of the picture (${JSON.stringify(scr)})`);
    let lay = await ctx.layout(HUD_PARTS);
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other in an aircraft (${JSON.stringify(lay)})`);
    // the weapon wheel stays shut in an aircraft (Q is the rudder)
    await ctx.down('KeyQ'); await ctx.wait(2);
    ctx.check(await ctx.read(() => !window.__NH.weapons.wheel.open), 'Q in an aircraft opens the weapon wheel (Q is the rudder there)');
    await ctx.up('KeyQ');

    // (a frame's wait and the reading after it are one call into the page: step() keeps the reading for the next fly())
    let cached = null;
    const fly = async () => { if (cached) { const c = cached; cached = null; return c; } return ctx.read(FLY); };
    const FLY = () => {
        const g = window.__NH, v = g.vehicle; if (!v || v.type !== 'plane') return null;
        const q = v.quat, p = v.pos;
        const fx = 2 * (q.x * q.z + q.w * q.y), fy = 2 * (q.y * q.z - q.w * q.x), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
        const rx = 1 - 2 * (q.y * q.y + q.z * q.z), ry = 2 * (q.x * q.y + q.w * q.z);
        void rx;
        return { x: p.x, y: p.y, z: p.z, alt: p.y - g.world.groundAt(p.x, p.z, p.y + 2), yaw: Math.atan2(fx, fz), pitch: Math.asin(Math.max(-1, Math.min(1, fy))), roll: Math.asin(Math.max(-1, Math.min(1, ry))), v: v.vel.length(), vy: v.vel.y, thr: v.throttle, ground: v.onGround, crashed: v.crashed > 0, stall: !!v.stalling };
    };
    const K = keyHolder(ctx);
    const set = (code, on) => K.set(code, on);
    const release = async () => { cached = null; await K.release(); };
    // one frame of flying: hold a heading on the ground, or a climb rate and level wings in the air
    let rollSign = 0;       // which way D rolls, as the test's own reading of the roll angle sees it (found by trying)
    const step = async (f, { heading = null, vy = null, thr = null, brake = false }) => {
        if (thr !== null) { await set('KeyW', !brake && f.thr < thr - 0.04); await set('KeyS', brake || (!f.ground && f.thr > thr + 0.04)); }
        if (f.ground) {
            const e = heading === null ? 0 : wrap(heading - f.yaw);
            await set('KeyA', e > 0.03); await set('KeyD', e < -0.03);
            await set('ArrowDown', vy !== null && vy > 0 && f.v > 26); await set('ArrowUp', false);
        } else {
            const want = Math.max(-0.22, Math.min(0.3, 0.05 + ((vy ?? 0) - f.vy) * 0.035));
            await set('ArrowDown', f.pitch < want - 0.025); await set('ArrowUp', f.pitch > want + 0.025);
            // wings level
            const e = -f.roll;
            if (rollSign) { await set('KeyD', e * rollSign > 0.04); await set('KeyA', e * rollSign < -0.04); }
        }
        const sent = K.sent();
        cached = await ctx.waitRead(1, FLY);
        await sent;
    };

    // --- taxi to the runway: a touch of throttle, steer for the centre line, line up
    const along = Math.abs(runway.x1 - runway.x0) > 1 ? Math.PI / 2 : 0;       // the runway runs east
    let f = await fly();
    ctx.log(`  in the seat: ${JSON.stringify(f)}`);
    await ctx.hold('KeyW', 2);
    for (let i = 0; i < 160; i++) {
        f = await fly();
        if (!f || f.crashed) break;
        const off = runway.z - f.z;                         // metres to the centre line
        if (Math.abs(off) < 4 && Math.abs(wrap(along - f.yaw)) < 0.08) break;
        const heading = along - Math.max(-0.7, Math.min(0.7, off * 0.035));
        await step(f, { heading });
    }
    await release();
    f = await fly();
    await ctx.shot('lined-up-on-the-runway');
    ctx.log(`  lined up: ${JSON.stringify(f)}`);
    ctx.check(f && !f.crashed && Math.abs(runway.z - f.z) < 12, `the aircraft cannot be taxied onto the runway (${JSON.stringify(f)})`);
    // S on the ground brakes
    const t0 = f;
    await ctx.hold('KeyS', 10);
    f = await fly();
    ctx.log(`  S on the ground: ${t0.v.toFixed(1)} to ${f.v.toFixed(1)} m/s, throttle ${t0.thr.toFixed(2)} to ${f.thr.toFixed(2)}`);
    ctx.check(f.v < Math.max(1, t0.v * 0.5), `S on the ground does not slow the aircraft (${t0.v.toFixed(1)} to ${f.v.toFixed(1)} m/s, throttle ${f.thr.toFixed(2)})`);

    // --- the first flight: off the runway, a little way up, level for a moment, down again on the same runway
    // From standing to so many metres up along a heading; false if it never leaves the ground.
    const takeOff = async (heading, alt, shotName) => {
        let maxAlt = 0;
        for (let i = 0; i < 240; i++) {
            f = await fly();
            if (!f || f.crashed) return false;
            maxAlt = Math.max(maxAlt, f.alt);
            if (!f.ground && f.alt > alt) return true;
            await step(f, { heading: f.ground ? heading : null, vy: 4, thr: 1 });
            if (i === 30 && shotName) await ctx.shot(shotName);
        }
        ctx.log(`  (highest in 240 frames: ${maxAlt.toFixed(1)} m)`);
        return false;
    };
    let off = await takeOff(along, 9, 'take-off-roll');
    f = await fly();
    await ctx.shot('airborne');
    scr = await onScreen(ctx);
    ctx.log(`  airborne: ${off} ${JSON.stringify(f)} on screen ${JSON.stringify(scr)}`);
    if (!ctx.check(off && f && !f.crashed, `the aircraft does not take off from the runway with W held and the nose pulled up (${JSON.stringify(f)})`)) { await release(); return; }
    ctx.check(scr.shown && scr.meshes > 0 && !scr.behind && Math.abs(scr.x) < 0.25 && Math.abs(scr.y) < 0.7, `in the air the aircraft is not drawn in the middle of the picture (${JSON.stringify(scr)})`);
    // which way D rolls
    { const a = await fly(); await release(); await ctx.hold('KeyD', 2); const b = await fly(); rollSign = Math.sign(b.roll - a.roll) || 1; ctx.log(`  D rolls: the reading goes from ${a.roll.toFixed(2)} to ${b.roll.toFixed(2)}`); ctx.check(Math.abs(b.roll - a.roll) > 0.03, `D does not roll the aircraft in the air (${a.roll.toFixed(2)} to ${b.roll.toFixed(2)})`); }
    for (let i = 0; i < 8; i++) { f = await fly(); if (!f || f.crashed || f.ground) break; await step(f, { vy: 0, thr: 0.7 }); }
    await ctx.shot('flying-low');
    // down: throttle back, a gentle sink, wings level
    let landed = false, crashed = false;
    for (let i = 0; i < 200; i++) {
        f = await fly();
        if (!f) break;
        if (f.crashed) { crashed = true; break; }
        if (f.ground) { landed = true; break; }
        await step(f, { vy: f.alt > 5 ? -3 : -1.2, thr: 0 });
        if (i === 8) await ctx.shot('coming-down');
    }
    await release();
    await ctx.shot(crashed ? 'crash-landing' : 'touch-down');
    ctx.log(`  the landing: landed ${landed}, crashed ${crashed}, ${JSON.stringify(f)}`);
    ctx.check(landed && !crashed, `a gentle descent with the throttle back does not end in a landing (landed ${landed}, crashed ${crashed}, ${JSON.stringify(f)})`);
    if (!landed) return;
    const stopped = await ctx.holdUntil('KeyS', () => { const v = window.__NH.vehicle; return !v || v.vel.length() < 1; }, null, 120000);
    f = await fly();
    await ctx.shot('stopped-on-the-ground');
    ctx.log(`  the brakes: ${stopped} ${JSON.stringify(f)}`);
    ctx.check(stopped, `S after landing does not stop the aircraft (${JSON.stringify(f)})`);

    // --- the second flight: round on the runway, off the other way, up, level flight, a roll each way
    const back = wrap(along + Math.PI);
    for (let i = 0; i < 200; i++) {
        f = await fly();
        if (!f || f.crashed) break;
        if (Math.abs(wrap(back - f.yaw)) < 0.06 && Math.abs(runway.z - f.z) < 12) break;
        const offc = runway.z - f.z;
        // (heading back along the runway, steering for its centre line: on this heading a turn to the left takes the aircraft the other way across it)
        const heading = Math.abs(wrap(back - f.yaw)) > 0.7 ? back : back + Math.max(-0.4, Math.min(0.4, offc * 0.03)) * (Math.sin(back) > 0 ? -1 : 1);
        await step(f, { heading, thr: 0.2, brake: f.v > 5 });
    }
    await release();
    f = await fly();
    await ctx.shot('turned-round-on-the-runway');
    ctx.log(`  turned round: ${JSON.stringify(f)}`);
    off = await takeOff(back, 45, null);
    f = await fly();
    ctx.log(`  second take-off: ${off} ${JSON.stringify(f)}`);
    if (!ctx.check(off && f && !f.crashed, `the aircraft does not take off a second time (${JSON.stringify(f)})`)) { await release(); return; }
    let worst = { x: 0, y: 0 }, unseen = 0, low = 1e9;
    for (let i = 0; i < 50; i++) {
        f = await fly();
        if (!f || f.crashed || f.ground) break;
        low = Math.min(low, f.alt);
        await step(f, { vy: f.alt < 70 ? 3 : 0, thr: 0.9 });
        if (i % 5 === 0) { scr = await onScreen(ctx); if (scr) { worst = { x: Math.max(worst.x, Math.abs(scr.x)), y: Math.max(worst.y, Math.abs(scr.y)) }; if (!scr.shown || !scr.meshes || scr.behind) unseen++; } }
        if (i === 15) await ctx.shot('flying');
        if (i === 40) await ctx.shot('flying-level');
    }
    f = await fly();
    ctx.log(`  level flight: ${JSON.stringify(f)}; furthest from the middle of the picture ${JSON.stringify(worst)}; not drawn ${unseen} times`);
    ctx.check(f && !f.crashed && !f.ground && f.alt > 15, `the aircraft does not stay in the air in level flight (${JSON.stringify(f)})`);
    ctx.check(unseen === 0 && worst.x < 0.3 && worst.y < 0.75, `while flying the aircraft leaves the middle of the picture or is not drawn (${JSON.stringify(worst)}, not drawn ${unseen} times)`);
    lay = await ctx.layout(HUD_PARTS);
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other in flight (${JSON.stringify(lay)})`);
    const hud = await ctx.hud();
    ctx.log(`  HUD in flight: ${JSON.stringify({ vname: hud.vname, hint: hud.hint, msg: hud.msg })}`);
    // a bank to the left and back: the picture follows
    await release();
    const r0 = await fly();
    await ctx.hold('KeyA', 3);
    const r1 = await fly();
    await ctx.shot('banked');
    scr = await onScreen(ctx);
    ctx.check(r0 && r1 && Math.sign(r1.roll - r0.roll) === -rollSign && Math.abs(r1.roll - r0.roll) > 0.05, `A does not roll the aircraft the other way (${r0 && r0.roll.toFixed(2)} to ${r1 && r1.roll.toFixed(2)})`);
    ctx.check(scr && scr.shown && Math.abs(scr.x) < 0.35 && Math.abs(scr.y) < 0.8, `in a bank the aircraft leaves the picture (${JSON.stringify(scr)})`);
    for (let i = 0; i < 12; i++) { f = await fly(); if (!f || f.crashed || f.ground) break; await step(f, { vy: 0, thr: 0.9 }); }
    await release();
    // F in the air: the game says to land first
    await ctx.tap('KeyF');
    const said = (await ctx.hud()).msg;
    ctx.check(await ctx.read(() => window.__NH.mode === 'drive') && /land/i.test(said), `F in the air does not keep the player in the aircraft and say to land first ("${said}")`);
    await ctx.shot('still-flying');
});

// ---- a gamepad (the browser's list of pads hands the game a standard one: see playthrough.mjs)
// Buttons of the standard mapping: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start,
// 10 and 11 the sticks pressed, 12 to 15 the d-pad up, down, left, right. Axes: 0, 1 left stick, 2, 3 right.
leg('gamepad', 'with a gamepad: the menus (d-pad, A, B), Play, drive (RT, LT, stick), radio, out (Y), walk and look, the weapon wheel (LB), Start, the map (Back)', async (ctx) => {
    await ctx.wait(3);
    // the title menu: down to Settings, A opens it, B goes back
    await ctx.padTap(13);
    const f1 = await ctx.read(() => document.activeElement && document.activeElement.textContent.trim());
    ctx.check(f1 === 'Settings', `the d-pad's down on the title screen goes to "${f1}", not Settings`);
    await ctx.padTap(0);
    ctx.check(await ctx.read(() => window.__NH.ui.current === 'settings'), 'A on Settings does not open the settings');
    await ctx.shot('pad-settings');
    await ctx.padTap(5);       // RB: the next tab
    const tab = await ctx.read(() => window.__NH.ui.tab);
    ctx.check(tab !== 'Picture', `RB in the settings does not switch tabs (still ${tab})`);
    await ctx.padTap(1);
    ctx.check(await ctx.read(() => window.__NH.ui.current === 'title'), 'B in the settings does not go back to the title screen');
    await ctx.padTap(12);
    const f2 = await ctx.read(() => document.activeElement && document.activeElement.textContent.trim());
    ctx.check(f2 === 'Play', `the d-pad's up does not go back to Play (${f2})`);
    await ctx.padTap(0);
    const playing = await ctx.until(() => window.__NH.state === 'playing', null, 300000);
    ctx.check(playing, 'A on Play does not start the game');
    if (!playing) return;
    await ctx.wait(4);
    await openingGone(ctx);
    const hud0 = await ctx.hud();
    ctx.log(`  playing with a pad: ${JSON.stringify(await ctx.where())} device ${await ctx.read(() => window.__NH.input.lastDevice)}`);
    // drive: RT, the left stick, LT
    const car = () => ctx.read(() => { const g = window.__NH, v = g.vehicle, q = v.group.quaternion; const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); return { head: Math.atan2(fx, fz), fwd: v.vel.x * fx + v.vel.z * fz, radio: (document.getElementById('radio').textContent || '').trim(), lights: !!v.lightsOn }; });
    await ctx.padButton(7, 1); await ctx.wait(8);
    const c1 = await car();
    await ctx.shot('pad-driving');
    ctx.check(c1.fwd > 3, `RT does not accelerate the car (${c1.fwd.toFixed(1)} m/s)`);
    await ctx.padButton(7, 0.4); await ctx.padAxis(0, -0.8); await ctx.wait(2); await ctx.padAxis(0, 0); await ctx.wait(1);
    const c2 = await car();
    ctx.check(wrap(c2.head - c1.head) > 0.04, `the left stick to the left does not steer left (${c1.head.toFixed(2)} to ${c2.head.toFixed(2)})`);
    await ctx.padAxis(0, 0.8); await ctx.wait(3); await ctx.padAxis(0, 0); await ctx.padButton(7, 0);
    const c3 = await car();
    ctx.check(wrap(c3.head - c2.head) < -0.04, `the left stick to the right does not steer right (${c2.head.toFixed(2)} to ${c3.head.toFixed(2)})`);
    await ctx.padButton(6, 1);
    const stopped = await ctx.until(() => { const v = window.__NH.vehicle, q = v.group.quaternion; const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); return v.vel.x * fx + v.vel.z * fz < 0.5; }, null, 120000);
    await ctx.padButton(6, 0);
    ctx.check(stopped, 'LT does not brake the car to a stop');
    await ctx.padTap(15);
    const c4 = await car();
    ctx.check(c4.radio !== c3.radio, `the d-pad's right does not change the radio station (${c3.radio})`);
    await ctx.padTap(12);
    ctx.check((await car()).lights !== c4.lights, 'the d-pad\'s up does not switch the lights');
    // the right stick swings the camera
    await ctx.padAxis(2, 1); await ctx.wait(4); await ctx.padAxis(2, 0);
    ctx.check(Math.abs(await ctx.read(() => window.__NH.rig.orbitYaw)) > 0.2, 'the right stick does not swing the camera round the car');
    // hold the handbrake until the car stands, then out: Y
    await ctx.padButton(0, 1); await ctx.until(() => window.__NH.vehicle.vel.length() < 0.4, null, 60000); await ctx.padButton(0, 0);
    await ctx.padTap(3);
    const out = await ctx.until(() => { const g = window.__NH; return g.mode === 'foot' && !(g.people && g.people.seq && g.people.seq.active); }, null, 240000);
    await ctx.wait(2);
    await ctx.shot('pad-on-foot');
    ctx.check(out, 'Y does not get the player out of the car');
    // walk with the left stick, look with the right
    const a = await ctx.where();
    await ctx.padAxis(1, -0.7); await ctx.wait(8); await ctx.padAxis(1, 0); await ctx.wait(1);
    const b = await ctx.where();
    ctx.check(Math.hypot(b.x - a.x, b.z - a.z) > 1.2 && Math.abs(wrap(Math.atan2(b.x - a.x, b.z - a.z) - b.yaw)) < 0.5, `the left stick forward does not walk where the view points (${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)} m)`);
    await ctx.padAxis(2, 1); await ctx.wait(5); await ctx.padAxis(2, 0); await ctx.wait(1);
    const c = await ctx.where();
    ctx.check(Math.abs(wrap(c.yaw - b.yaw)) > 0.3, `the right stick does not turn the view on foot (${b.yaw} to ${c.yaw})`);
    await ctx.padButton(0, 1); await ctx.wait(1);
    const jumped = await ctx.read(() => !window.__NH.player.onGround || window.__NH.player.vel.y > 0);
    await ctx.padButton(0, 0);
    ctx.check(jumped, 'A does not jump on foot');
    await ctx.until(() => window.__NH.player.onGround, null, 60000);
    // the weapon wheel: LB held, the right stick points at the pistols, let go
    await ctx.padButton(4, 1); await ctx.wait(3);
    const ang = 1 * Math.PI * 2 / WHEEL.length;
    await ctx.padAxis(2, Math.sin(ang)); await ctx.padAxis(3, -Math.cos(ang)); await ctx.wait(3);
    let w = await wheelState(ctx);
    await ctx.shot('pad-weapon-wheel');
    ctx.check(w.open && w.cls === 'pistol', `LB and the right stick do not point the weapon wheel at the pistols (${JSON.stringify(w)})`);
    await ctx.padButton(4, 0); await ctx.padAxis(2, 0); await ctx.padAxis(3, 0); await ctx.wait(3);
    w = await wheelState(ctx);
    ctx.check(!w.open && w.current === 'glock17', `letting go of LB does not take the pistol (${JSON.stringify(w)})`);
    // LT aims, RT fires, d-pad down reloads
    await ctx.padButton(6, 1); await ctx.wait(5);
    const mag0 = await ctx.read(() => window.__NH.weapons.item().mag);
    await ctx.padButton(7, 1); await ctx.wait(1); await ctx.padButton(7, 0); await ctx.wait(2);
    const mag1 = await ctx.read(() => window.__NH.weapons.item().mag);
    await ctx.shot('pad-aiming');
    await ctx.padButton(6, 0);
    ctx.check(mag1 < mag0, `LT and RT do not aim and fire (magazine ${mag0} to ${mag1})`);
    await ctx.padTap(13);
    const rl = await ctx.read(() => window.__NH.weapons.reloadT > 0 || window.__NH.weapons.item().mag === mag0);
    ctx.check(rl, 'the d-pad\'s down does not reload on foot');
    // Start pauses; in the menu the d-pad moves and B goes back to the game
    await ctx.wait(8);
    await ctx.padTap(9);
    ctx.check(await ctx.read(() => window.__NH.state === 'paused'), 'Start does not pause the game');
    await ctx.shot('pad-paused');
    await ctx.padTap(13);
    const pf = await ctx.read(() => document.activeElement && document.activeElement.textContent.trim());
    ctx.check(pf === 'Save game', `the d-pad's down in the pause menu goes to "${pf}", not Save game`);
    await ctx.padTap(1);
    ctx.check(await ctx.read(() => window.__NH.state === 'playing'), 'B in the pause menu does not go back to the game');
    // Back: a tap is the map
    await ctx.wait(3);
    await ctx.padTap(8, 1);
    await ctx.wait(2);
    const map = await ctx.read(() => window.__NH.state === 'paused' && window.__NH.ui.current === 'pause');
    await ctx.shot('pad-map');
    ctx.check(map, 'a tap of Back does not open the map');
    await ctx.padTap(9);
    ctx.check(await ctx.read(() => window.__NH.state === 'playing'), 'Start in the pause menu does not go back to the game');
    void hud0;
}, { pad: true, optional: true });

// ---- other shops: the hardware shop on foot (E at its door), the garage by car (E in its marker)
leg('shops', 'walk to the hardware shop, E, buy a lighter and a spray can, leave, take the tool in hand; drive to the garage, E, a respray, leave', async (ctx) => {
    const { page } = ctx;
    await ctx.toPlay();
    await getOut(ctx);
    const m0 = await ctx.read(() => window.__NH.money);
    const hw = await ctx.read(() => { const g = window.__NH, P = g.player.pos; let b = null; for (const m of g.activities.markers) { if (m.type !== 'hardware' || m.hidden) continue; const d = Math.hypot(m.x - P.x, m.z - P.z); if (!b || d < b.d) b = { name: m.name, x: m.x, z: m.z, d, hint: m.hint }; } return b; });
    ctx.log(`  the nearest hardware shop: ${JSON.stringify(hw)}`);
    const d = await walkTo(ctx, hw.x, hw.z, { run: true, tol: 1.2, frames: 300 });
    await ctx.wait(2);
    let hud = await ctx.hud();
    await ctx.shot('at-the-hardware-shop');
    ctx.log(`  at its door (${d.toFixed(1)} m): hint "${hud.hint}" crime "${hud.crime}"`);
    ctx.check(hud.hint.includes(hw.name) && /^E:/.test(hud.hint), `standing at the hardware shop's door shows no "E:" prompt with its name ("${hud.hint}")`);
    const view0 = await ctx.where();
    await ctx.tap('KeyE');
    await ctx.until(() => window.__NH.state === 'modal', null, 20000);
    await ctx.wait(2);
    await ctx.shot('hardware-shop-screen');
    let st = await ctx.read(() => ({ state: window.__NH.state, title: document.getElementById('storetitle').textContent, rows: document.querySelectorAll('#storebody .item').length, lock: !!document.pointerLockElement, money: document.getElementById('storemoney').textContent }));
    ctx.log(`  the shop: ${JSON.stringify(st)}`);
    if (ctx.check(st.state === 'modal' && st.rows >= 5 && st.title === hw.name, `E at the hardware shop does not open it (${JSON.stringify(st)})`)) {
        ctx.check(!st.lock, 'the mouse is still captured while the hardware shop\'s screen is open');
        const lay = await ctx.layout(['#store .panelbox', '#store button[data-act="leavestore"]']);
        ctx.check(!lay.off.length, `the hardware shop's window runs off the picture (${JSON.stringify(lay.off)})`);
        for (const id of ['lighter', 'spraycan']) { await page.click(`#storebody button[data-do="buy"][data-v="${id}"]`); await ctx.wait(2); }
        await ctx.shot('bought-lighter-and-spray-can');
        const got = await ctx.read(() => { const g = window.__NH, L = g.weapons.L; return { has: ['lighter', 'spraycan'].map((x) => L.has(x)), money: g.money, shown: document.getElementById('storemoney').textContent }; });
        ctx.check(got.has.every(Boolean) && got.money === m0 - 20 && got.shown.includes(String(got.money)), `buying a lighter and a spray can does not give them for $20 (${JSON.stringify(got)}, money was ${m0})`);
        // (leaving a shop saves the game: the "Saving" mark comes up in the corner where the frame counter is)
        const marked = ctx.until(() => { const m = document.getElementById('savemark'); return !m.classList.contains('hidden') && m.offsetParent !== null; }, null, 60000);
        // out with Esc, the pointer moved away from the buttons just before: the view stays where it was
        await page.mouse.move(0, 0);
        await page.keyboard.press('Escape');
        await ctx.until(() => window.__NH.state === 'playing', null, 20000);
        if (await marked) {
            const over = await ctx.layoutOf(['#fpsmeter', '#savemark', '#compass']);
            await ctx.shot('saving-mark');
            ctx.check(!over.over.length && !over.off.length, `the "Saving" mark is drawn over the frame counter (${JSON.stringify(over.over)})`);
        } else ctx.note('no "Saving" mark was seen after leaving the shop');
        await ctx.wait(3);
        const view1 = await ctx.where();
        ctx.check(Math.abs(wrap(view1.yaw - view0.yaw)) < 0.12 && Math.abs(view1.pitch - view0.pitch) < 0.12, `leaving the shop's screen turned the view by the pointer's last movement over it (yaw ${view0.yaw} to ${view1.yaw}, pitch ${view0.pitch} to ${view1.pitch})`);
        ctx.check(ctx.lock ? await ctx.locked() : true, 'the mouse is not captured again after leaving the hardware shop with Esc');
        await ctx.shot('left-the-hardware-shop-with-esc');
        // in again, and out with a click on Leave
        await ctx.tap('KeyE');
        await ctx.until(() => window.__NH.state === 'modal', null, 20000);
        await ctx.wait(2);
        ctx.check(await ctx.read(() => window.__NH.state === 'modal' && !document.pointerLockElement), 'E at the hardware shop a second time does not open it with the pointer free');
        await ctx.clickBack('#store button[data-act="leavestore"]');
        await ctx.until(() => window.__NH.state === 'playing', null, 20000);
        await ctx.wait(3);
    }
    ctx.check(ctx.lock ? await ctx.locked() : true, 'the mouse is not captured again after leaving the hardware shop (the pointer stays on screen and the view stops turning at the window\'s edge)');
    await level(ctx);
    await ctx.shot('left-the-hardware-shop');
    // the tools are on key - (and the view still turns)
    await ctx.tap('Minus'); await ctx.wait(2);
    const tool = await ctx.read(() => window.__NH.weapons.L.current);
    hud = await ctx.hud();
    await ctx.shot('tool-in-hand');
    ctx.check(tool === 'lighter' || tool === 'spraycan', `the - key does not take a tool in hand after buying one (in hand: ${tool})`);
    ctx.check(hud.weapon.length > 2, `the tool in hand is not named on the HUD ("${hud.weapon}")`);
    const y0 = (await ctx.where()).yaw;
    await turn(ctx, 0.6);
    ctx.check(Math.abs(wrap((await ctx.where()).yaw - y0) - 0.6) < 0.15, 'after leaving the shop the mouse no longer turns the view');
    await ctx.tap('Digit1');

    // --- the garage, by car
    const car = await ctx.read(() => { const p = window.__NH.ownCar.group.position; return { x: p.x, z: p.z }; });
    await walkTo(ctx, car.x, car.z, { run: true, tol: 3.2, frames: 300 });
    if (!ctx.check(await getIn(ctx), 'F at the car does not get the player in')) return;
    const gar = await ctx.read(() => { const g = window.__NH, P = g.playerPos(); let b = null; for (const m of g.activities.markers) { if (m.type !== 'garage' || m.hidden) continue; const d = Math.hypot(m.x - P.x, m.z - P.z); if (!b || d < b.d) b = { name: m.name, x: m.x, z: m.z, d }; } return b; });
    ctx.log(`  the nearest garage: ${JSON.stringify(gar)}`);
    const r = await driveNear(ctx, gar.x, gar.z, { tol: 4, frames: 900 });
    if (r.d > 4.5) await driveTo(ctx, gar.x, gar.z, { tol: 3, frames: 150, top: 6 });
    await ctx.wait(2);
    hud = await ctx.hud();
    await ctx.shot('at-the-garage');
    ctx.log(`  at the garage: hint "${hud.hint}"`);
    ctx.check(/^E:/.test(hud.hint) && hud.hint.includes(gar.name), `in the garage's marker there is no "E:" prompt with its name ("${hud.hint}")`);
    const m1 = await ctx.read(() => window.__NH.money);
    await ctx.tap('KeyE');
    await ctx.until(() => window.__NH.state === 'garage', null, 20000);
    await ctx.wait(3);
    await ctx.shot('garage-screen');
    st = await ctx.read(() => ({ state: window.__NH.state, title: document.getElementById('garagetitle').textContent, buttons: document.querySelectorAll('#garagebody button').length, lock: !!document.pointerLockElement, paint: window.__NH.carConfig.paint }));
    ctx.log(`  the garage: ${JSON.stringify(st)}`);
    if (ctx.check(st.state === 'garage' && st.buttons > 10, `E at the garage does not open it (${JSON.stringify(st)})`)) {
        const lay = await ctx.layout(['#garage .panelbox', '#garage button[data-act="leave"]']);
        ctx.check(!lay.off.length, `the garage's window runs off the picture (${JSON.stringify(lay.off)})`);
        // a respray in a colour the car does not have
        const k = await ctx.read((cur) => Array.from(document.querySelectorAll('#garagebody button[data-buy="paint"]')).findIndex((b) => Number(b.dataset.val) !== cur), st.paint);
        await page.locator('#garagebody button[data-buy="paint"]').nth(k).click();
        await ctx.wait(4);
        await ctx.shot('garage-resprayed');
        const after = await ctx.read(() => ({ paint: window.__NH.carConfig.paint, money: window.__NH.money }));
        ctx.check(after.paint !== st.paint && after.money === m1 - 200, `a respray at the garage does not change the colour for $200 (${JSON.stringify(after)}, was ${st.paint}, $${m1})`);
        await ctx.clickBack('#garage button[data-act="leave"]');
        await ctx.until(() => window.__NH.state === 'playing', null, 20000);
        await ctx.wait(3);
    }
    await ctx.shot('left-the-garage');
    ctx.check(ctx.lock ? await ctx.locked() : true, 'the mouse is not captured again after leaving the garage');
    const c0 = await ctx.where();
    await ctx.hold('KeyW', 8);
    const c1 = await ctx.where();
    ctx.check(Math.hypot(c1.x - c0.x, c1.z - c0.z) > 2, 'the car cannot be driven away from the garage');
    await ctx.holdUntil('Space', () => window.__NH.vehicle.vel.length() < 0.5, null, 60000);
});

// ---- music and voices: the menu theme, the radio and its DJ, what people and the police say, subtitles, the volumes
leg('voices', 'the menu theme on the title screen, the radio in the car, shots: people shout and the police call out with subtitles, the chase music rises; Voices and Music volume at zero', async (ctx) => {
    const { page } = ctx;
    await ctx.wait(3);
    // (sound starts with the first click, as browsers require)
    await page.mouse.click(5, ctx.H - 5);
    await ctx.wait(6);
    const snd = () => ctx.read(() => {
        const g = window.__NH, A = g.audio, S = A.speech, M = A.score;
        return { ctx: A.ctx ? A.ctx.state : 'none', muted: !!A.muted, cue: M ? M.cue : null, intensity: M ? +M.intensity.toFixed(2) : 0, scoreVol: M && M.vol ? +M.vol.gain.value.toFixed(3) : 0, station: A.station, radio: A.radioText || '', speech: S ? { ...S.stats, queue: S.q.length, talking: S.talking ? { text: S.talking.text, kind: S.talking.kind, vol: +S.talking.vol.toFixed(2), spoken: !!S.talking.spoken, murmur: !!S.talking.murmur } : null, voices: S.voices.length } : null, subs: (document.getElementById('subs').innerText || '').trim(), subsShown: +getComputedStyle(document.getElementById('subs')).opacity > 0.05 };
    });
    let s = await snd();
    ctx.log(`  on the title screen: ${JSON.stringify(s)}`);
    ctx.check(s.ctx === 'running' && s.cue === 'menu' && s.scoreVol > 0.01, `the menu theme does not play on the title screen after a click (${JSON.stringify({ ctx: s.ctx, cue: s.cue, vol: s.scoreVol })})`);
    await ctx.toPlay();
    await ctx.wait(6);
    s = await snd();
    ctx.log(`  in the car: ${JSON.stringify(s)}`);
    ctx.check(s.ctx === 'running' && !s.muted, `the sound is not running in play (${JSON.stringify({ ctx: s.ctx, muted: s.muted })})`);
    ctx.check(s.cue !== 'menu' || s.scoreVol < 0.02, `the menu theme goes on playing in the game (${JSON.stringify({ cue: s.cue, vol: s.scoreVol })})`);
    // the lines said while the game is played, read every few frames
    const heard = [];
    const listen = async (frames, tag) => {
        for (let i = 0; i < frames; i++) {
            const q = await snd();
            const t = q.speech && q.speech.talking;
            if (t && (!heard.length || heard[heard.length - 1].text !== t.text)) heard.push({ ...t, sub: q.subsShown ? q.subs : '', tag });
            await ctx.wait(2);
        }
        return snd();
    };
    // a new station: its DJ or its jingle
    await ctx.tap('Period');
    s = await listen(10, 'radio');
    await ctx.shot('radio-tuned');
    ctx.log(`  after tuning: station ${s.station}, "${s.radio}", said so far ${JSON.stringify(heard.map((h) => `${h.kind}: ${h.text}`))}`);
    await getOut(ctx);
    // shots in the street: people shout, the police come and call out
    let L = await getWanted(ctx);
    s = await listen(30, 'shots');
    await ctx.shot('people-and-police-speak');
    L = await law(ctx);
    ctx.log(`  after the shots: ${JSON.stringify(L)}`);
    ctx.log(`  the sound: ${JSON.stringify(s)}`);
    ctx.log(`  lines heard: ${JSON.stringify(heard)}`);
    ctx.check(s.speech.said >= 1, `nobody says anything when shots are fired in the street (${JSON.stringify(s.speech)})`);
    ctx.check(s.speech.overlaps === 0, `spoken lines started over one another ${s.speech.overlaps} time(s)`);
    ctx.check(s.intensity > 0.15 && s.cue === 'play', `the chase music does not rise with the wanted level (${JSON.stringify({ cue: s.cue, intensity: s.intensity, wanted: L.wanted })})`);
    const cop = heard.find((h) => h.kind === 'police');
    if (cop) ctx.check(cop.sub.includes(cop.text.slice(0, 12)), `a police line has no subtitle ("${cop.text}" with "${cop.sub}" on screen)`);
    else ctx.note('no police line was said in thirty frames after the shots (the police were not near enough yet)');
    const loud = heard.filter((h) => h.tag === 'shots');
    ctx.check(!loud.length || loud.some((h) => h.vol > 0), `every line is said at volume zero with the Voices volume at ${await ctx.read(() => window.__NH.settings.voices)} (${JSON.stringify(loud)})`);
    const lay = await ctx.layout(['#subs', '#msg', '#hint', '#crimehint', '#weapon', '#mapcorner', '#wxradio']);
    ctx.check(!lay.off.length && !lay.over.length, `the subtitles run off the window or over another part of the HUD (${JSON.stringify(lay)})`);

    // --- Voices volume and Music volume at zero (the sliders, with the keyboard)
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(2);
    await page.click('#pausemenu button[data-act="settings"]');
    await ctx.wait(1);
    await page.click('#settingstabs button[data-tab="Sound"]');
    await ctx.wait(1);
    for (const label of ['Music volume', 'Voices volume']) {
        const i = await ctx.read((label) => { const els = Array.from(document.querySelectorAll('#settingsform input[type=range]')).filter((e) => e.offsetParent !== null); return els.findIndex((e) => e.parentElement.previousElementSibling && e.parentElement.previousElementSibling.textContent === label); }, label);
        const el = page.locator('#settingsform input[type=range]:visible').nth(i);
        await el.focus();
        await page.keyboard.press('Home');
        await ctx.wait(2);
    }
    await ctx.shot('volumes-at-zero');
    const set = await ctx.read(() => ({ music: window.__NH.settings.music, voices: window.__NH.settings.voices }));
    ctx.check(set.music === 0 && set.voices === 0, `the Music and Voices sliders do not go to zero with the Home key (${JSON.stringify(set)})`);
    await page.click('#settings button[data-act="back"]');
    await ctx.wait(1);
    await page.click('#pausemenu button[data-act="resume"]');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    const n0 = heard.length;
    if ((await law(ctx)).wanted === 0) await getWanted(ctx); else { await ctx.tap('Digit2'); await turn(ctx, 0, 0.6); await shoot(ctx, 3); await turn(ctx, 0, -0.6); }
    s = await listen(24, 'quiet');
    const quiet = heard.slice(n0);
    ctx.log(`  with the volumes at zero: ${JSON.stringify(s)}; lines ${JSON.stringify(quiet)}`);
    ctx.check(quiet.every((h) => h.vol === 0), `with the Voices volume at zero lines are still said aloud (${JSON.stringify(quiet)})`);
    ctx.check(s.scoreVol < 0.005, `with the Music volume at zero the chase music still plays (${s.scoreVol})`);
    const cop2 = quiet.find((h) => h.kind === 'police');
    if (cop2) ctx.check(cop2.sub.includes(cop2.text.slice(0, 12)), `with the Voices volume at zero a police line loses its subtitle ("${cop2.text}", "${cop2.sub}")`);
    ctx.check(s.speech.overlaps === 0, `spoken lines started over one another ${s.speech.overlaps} time(s)`);
});

// ---- a higher picture quality in play: the "Restart now" button saves, reloads and carries on
leg('restart', 'in play: Settings, a higher picture quality, "Restart now to apply all of it": the page reloads and the game carries on where it was; then back to the first quality', async (ctx) => {
    const { page } = ctx;
    await ctx.toPlay();
    await openingGone(ctx);
    await ctx.hold('KeyW', 10);
    await ctx.holdUntil('Space', () => window.__NH.vehicle.vel.length() < 0.5, null, 60000);
    const before = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); return { x: p.x, z: p.z, money: g.money, quality: g.settings.quality, hour: g.hour }; });
    const want = before.quality === 'verylow' ? 'medium' : before.quality === 'medium' ? 'high' : 'medium';
    const setQuality = async (q) => {
        await page.keyboard.press('Escape');
        await ctx.until(() => window.__NH.state === 'paused', null, 30000);
        await ctx.wait(2);
        await page.click('#pausemenu button[data-act="settings"]');
        await ctx.wait(1);
        await page.click('#settingstabs button[data-tab="Picture"]');
        await ctx.wait(1);
        await page.locator('#settingsform select:visible').first().selectOption(q);
        await ctx.wait(3);
    };
    await setQuality(want);
    await ctx.shot('quality-changed-in-play');
    const row = await ctx.read(() => { const r = document.getElementById('restartrow'); const b = r ? r.querySelector('button') : null; const q = b ? b.getBoundingClientRect() : null; return { shown: !!r && !r.classList.contains('hidden') && r.offsetParent !== null, text: r ? r.innerText.replace(/\s+/g, ' ') : '', button: q ? [Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom)] : null, quality: window.__NH.settings.quality }; });
    ctx.log(`  after choosing ${want}: ${JSON.stringify(row)}`);
    ctx.check(row.quality === want, `choosing ${want} in the settings does not set it (${row.quality})`);
    if (!ctx.check(row.shown && /Restart now/.test(row.text), `a higher quality chosen in play does not offer "Restart now" (${JSON.stringify(row)})`)) return;
    await Promise.all([page.waitForNavigation({ timeout: 120000 }).catch(() => null), page.click('#restartrow button')]);
    await page.waitForFunction(() => window.__NH_started, null, { timeout: 600000 });
    const resumed = await ctx.until(() => window.__NH.state === 'playing', null, 300000);
    await ctx.wait(6);
    await ctx.shot('after-the-restart');
    const after = await ctx.read(() => { const g = window.__NH, p = g.playerPos(); return { state: g.state, x: p.x, z: p.z, money: g.money, quality: g.settings.quality, built: g.builtQuality ? g.builtQuality.name : '', mode: g.mode, restart: !!g.ui.restartNeeded }; });
    ctx.log(`  after the restart: ${JSON.stringify(after)} (before: ${JSON.stringify(before)})`);
    ctx.check(resumed && after.state === 'playing', `"Restart now" does not come back into the game by itself (${JSON.stringify(after)})`);
    ctx.check(after.quality === want && Math.hypot(after.x - before.x, after.z - before.z) < 8 && after.money === before.money, `after the restart the game is not where it was at the new quality (${JSON.stringify(after)})`);
    ctx.check(!after.restart, 'after the restart the settings still ask for a restart');
    // the mouse: the page was reloaded by a click, so the game may or may not have the pointer; a click takes it
    await ctx.hold('KeyW', 8);
    const moved = await ctx.where();
    ctx.check(Math.hypot(moved.x - after.x, moved.z - after.z) > 2, 'after the restart the car does not drive');
    await ctx.holdUntil('Space', () => window.__NH.vehicle.vel.length() < 0.5, null, 60000);
    const lay = await ctx.layout(HUD_PARTS);
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other at ${want} (${JSON.stringify(lay)})`);
    // and down again: applies at once, no restart asked
    await setQuality(before.quality);
    const down = await ctx.read(() => ({ quality: window.__NH.settings.quality, restart: !!window.__NH.ui.restartNeeded }));
    await ctx.shot('quality-back-down');
    ctx.check(down.quality === before.quality, `going back to ${before.quality} does not set it (${JSON.stringify(down)})`);
    await page.click('#settings button[data-act="back"]');
    await ctx.wait(1);
    await page.click('#pausemenu button[data-act="resume"]');
    await ctx.until(() => window.__NH.state === 'playing', null, 30000);
    await ctx.wait(4);
    await ctx.shot('playing-at-the-first-quality-again');
});

// ---- a quick look round, for the pictures: the fewest frames that show the most (the full build at each quality and size)
leg('look', 'pictures to look at: title, the car, on foot from behind and from the front, people in the street, the weapon wheel, aiming, the eyes camera, driving, the bonnet, night, rain at night, the pause map, the settings', async (ctx) => {
    const { page } = ctx;
    await ctx.wait(2);
    await ctx.shot('title');
    let lay = await ctx.layout(['#titlemenu button', '#titlenote', '#title .foot', '#title .logo', '#title .sub']);
    ctx.check(!lay.off.length && !lay.over.length && !lay.clipped.length, `the title screen's parts run off the window or over each other (${JSON.stringify(lay)})`);
    await ctx.toPlay();
    await ctx.wait(3);
    await ctx.shot('in-the-car');
    // (the street furniture's models: how many copies of the hydrant stand within 40 m, and how many are drawn)
    const hyd = await ctx.read(() => { const g = window.__NH, c = g.world.city, lf = c.pbrFields && c.pbrFields.get('fire_hydrant'); if (!lf) return null; const P = g.playerPos(); const near = []; for (const d of lf.chunks.values()) for (const it of d.items) { const dd = Math.hypot(it.x - P.x, it.z - P.z); if (dd < 40) near.push([+it.x.toFixed(1), +it.z.toFixed(1), it._hid ? 'hidden' : 'shown']); } return { near, drawn: lf.count.slice(), meshes: new Set(lf.meshes).size, centres: lf.meshes.map((m) => { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; return [+((b.min.x + b.max.x) / 2).toFixed(2), +((b.min.z + b.max.z) / 2).toFixed(2), +(b.max.x - b.min.x).toFixed(2), +(b.max.z - b.min.z).toFixed(2)]; }) }; });
    if (hyd) ctx.log(`  hydrant models within 40 m: ${JSON.stringify(hyd)}`);
    const q = await ctx.read(() => ({ quality: window.__NH.settings.quality, res: window.__NH.resScale, canvas: [window.__NH.renderer.domElement.width, window.__NH.renderer.domElement.height], hud: getComputedStyle(document.getElementById('hud')).getPropertyValue('--hud') }));
    ctx.log(`  playing at ${JSON.stringify(q)}`);
    lay = await ctx.layout(HUD_PARTS.concat(['#savemark']));
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other in the car (${JSON.stringify(lay)})`);
    await openingGone(ctx);
    await getOut(ctx);
    await ctx.shot('on-foot-from-behind');
    lay = await ctx.layout(HUD_PARTS.concat(['#savemark']));
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other on foot (${JSON.stringify(lay)})`);
    // the figure from the front: the view swung round to face it
    await turn(ctx, Math.PI * 0.85, 0.1);
    await ctx.wait(2);
    await ctx.shot('on-foot-from-the-front');
    const fig = await ctx.read(() => { const g = window.__NH, p = g.player.pos.clone(); p.y += 1; p.project(g.camera); return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), visible: g.player.visible }; });
    ctx.log(`  the player's figure on screen: ${JSON.stringify(fig)}`);
    ctx.check(fig.visible && Math.abs(fig.x) < 0.5 && Math.abs(fig.y) < 0.8, `on foot the player's figure is not in the picture (${JSON.stringify(fig)})`);
    await turn(ctx, -Math.PI * 0.85, -0.1);
    // somebody in the street, looked at
    const ped = await ctx.read(() => { const g = window.__NH, P = g.player.pos; let b = null; for (const p of g.peds.list) { if (p.mode === 'dead') continue; const d = Math.hypot(p.x - P.x, p.z - P.z); if (d > 4 && d < 45 && (!b || d < b.d)) b = { x: p.x, z: p.z, d }; } return b; });
    if (ped) { await face(ctx, ped.x, ped.z, 0.1); await ctx.wait(1); await ctx.shot('somebody-in-the-street'); ctx.log(`  somebody ${ped.d.toFixed(0)} m away`); } else ctx.note('nobody within 45 m to look at');
    // the weapon wheel, aiming, a shot
    await ctx.down('Tab'); await ctx.wait(3);
    await ctx.shot('weapon-wheel');
    const wr = await ctx.read(() => { const r = document.getElementById('wheelcv').getBoundingClientRect(), h = document.getElementById('wheelhelp').getBoundingClientRect(); return { wheel: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], help: [Math.round(h.left), Math.round(h.top), Math.round(h.right), Math.round(h.bottom)] }; });
    if (ctx.W >= 900) ctx.check(wr.wheel[1] >= 0 && wr.wheel[3] <= ctx.H && wr.help[3] <= ctx.H && wr.help[0] >= 0 && wr.help[2] <= ctx.W, `the weapon wheel or its help line is outside the window (${JSON.stringify(wr)})`);
    await ctx.up('Tab'); await ctx.wait(2);
    await turn(ctx, 0, 0.35);
    await page.mouse.down({ button: 'right' }); await ctx.wait(4);
    await ctx.shot('aiming');
    await page.mouse.down({ button: 'left' }); await ctx.wait(1); await page.mouse.up({ button: 'left' });
    await ctx.shot('a-shot');
    await page.mouse.up({ button: 'right' }); await ctx.wait(2);
    lay = await ctx.layout(HUD_PARTS.concat(['#savemark']));
    ctx.check(!lay.off.length && !lay.over.length, `HUD parts run off the window or over each other after a shot (${JSON.stringify(lay)})`);
    await turn(ctx, 0, -0.35);
    await ctx.tap('KeyC'); await ctx.wait(2);
    await ctx.shot('eyes-camera');
    await ctx.tap('KeyC'); await ctx.tap('Digit1');
    // back in the car: driving, the bonnet
    await getIn(ctx);
    await ctx.hold('KeyW', 7);
    await ctx.shot('driving');
    await ctx.tap('KeyC'); await ctx.wait(1);
    await ctx.shot('bonnet-camera');
    await ctx.tap('KeyC');
    await ctx.holdUntil('Space', () => window.__NH.vehicle.vel.length() < 0.5, null, 60000);
    // night (Y is an hour later), then rain
    for (let i = 0; i < 24 && !((await ctx.read(() => window.__NH.world.sky.night)) > 0.9); i++) { await ctx.tap('KeyY'); }
    await ctx.wait(3);
    await ctx.shot('night');
    await setSetting(ctx, 'Weather', 'Weather', 'rain');
    await ctx.wait(12);
    await ctx.shot('rain-at-night');
    // the pause menu and its map, the settings
    await page.keyboard.press('Escape');
    await ctx.until(() => window.__NH.state === 'paused', null, 30000);
    await ctx.wait(3);
    await ctx.shot('pause-menu');
    lay = await ctx.layout(['#pausemenu button', '#bigmap', '#maplegend', '.maphelp', '.pausehead', '#pausenote', '#wxforecast', '#wxnote']);
    ctx.check(!lay.off.length && !lay.over.length, `the pause menu's parts run off the window or over each other (${JSON.stringify(lay)})`);
    await page.click('#pausemenu button[data-act="settings"]'); await ctx.wait(2);
    await ctx.shot('settings-in-play');
    const box = await ctx.read(() => { const r = document.querySelector('#settings .panelbox').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; });
    ctx.check(box[0] >= 0 && box[1] >= 0 && box[2] <= ctx.W && box[3] <= ctx.H, `the settings panel is larger than the window (${JSON.stringify(box)})`);
    await page.click('#settings button[data-act="back"]'); await ctx.wait(1);
    await page.click('#pausemenu button[data-act="controls"]'); await ctx.wait(2);
    await ctx.shot('controls-in-play');
    await page.click('#controls button[data-act="back"]'); await ctx.wait(1);
});
