// The going-out places as rooms (web/src/game/venues.js): walks into a bar, a night
// club, a gym, a bowling alley, an arcade and a cinema, and plays every game in them to
// its end with the real keyboard and mouse: darts, pool, dancing, the bench press, the
// treadmill, the punch bag, ten frames of bowling, both arcade cabinets, a film. Also:
// a drink (the sway, and the police when driving after it), the club's fee at night, a
// wanted player turned away, opening hours, the save's `venues` key and a save without
// it. Prints what each room costs (draw calls, the venues' script time, shader programs).
//
//   node web/build.mjs --lite && node web/test/venues.mjs [--kinds bar,club,...] [--quality low]
//   NH_SHOTS=dir   pictures of every room and game (960 x 540)
//
// Software rendering is slow, so the games that go by the clock are played with the
// game's time slowed (game.timeScale); the keys and the mouse are real events.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const shotsDir = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : '';
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });
const kinds = arg('kinds', 'bar,club,gym,bowling,arcade,cinema').split(',');
const quality = arg('quality', '');
const log = (...a) => console.log('[venues]', ...a);
const problems = [], results = [], costs = [];
const check = (name, ok, note = '') => { results.push({ name, ok: !!ok, note }); log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };
const deadline = setTimeout(() => { console.error('[venues] timed out'); process.exit(3); }, 55 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    // (a quality chosen for the run: as the player would in Settings, before the game starts)
    if (quality) await page.addInitScript(([q]) => {
        try {
            localStorage.removeItem('sbs.save.v1');
            localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: q, resScale: 0.6, shadows: q === 'high', drawDistance: q === 'verylow' ? 450 : q === 'low' ? 700 : 1100, autoRes: false, weather: 'auto', disasters: 'off', traffic: 0.4, people: 0.4, effects: 'full', tuned: 1, softBody: false,
                manual: { quality: true, resScale: true, shadows: true, drawDistance: true, autoRes: true, traffic: true, people: true, effects: true } }));
        } catch (e) { /* the defaults */ }
    }, [quality]);
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}\n${e.stack || ''}`));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    const frames = () => ev(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 400000 }); };
    // (headless Chromium: mouse moves while the pointer is captured come in pairs that cancel out, which a real mouse
    // does not do; the pointer is let go first, the way the game itself does it, so that it is not taken for Esc)
    const mv = async (x, y) => { await ev(() => { if (document.pointerLockElement) { window.__NH.input.releasing = true; document.exitPointerLock(); } }); await page.mouse.move(x, y); };
    const until = (fn, a, ms = 240000) => page.waitForFunction(fn, a, { timeout: ms }).then(() => true).catch(() => false);
    // (the scene is drawn only for the pictures and the measurements: the game's own code then runs at full speed)
    const pic = async (name) => { if (!shotsDir) return; const was = await ev(() => { const g = window.__NH, w = !!g.noDraw; g.noDraw = false; return w; }); await waitFrames(3); await page.screenshot({ path: path.join(shotsDir, `${name}.png`) }); await ev((w) => { window.__NH.noDraw = w; }, was); };
    const draw = (on) => ev((v) => { window.__NH.noDraw = !v; }, on);
    await ev(() => {
        const g = window.__NH;
        g.input.wantLock = false; g.settings.autosave = 0;
        if (document.pointerLockElement) { g.input.releasing = true; document.exitPointerLock(); }
        g.money = 5000;
        // helpers for the test, in the page
        window.__T = {
            origin: { x: g.playerPos().x, z: g.playerPos().z },
            foot() { if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } },
            seqDone() { if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); },
            sites(kind) { const O = this.origin; return g.venues.sites.filter((s) => s.kind === kind).sort((a, b) => ((a.x - O.x) ** 2 + (a.z - O.z) ** 2) - ((b.x - O.x) ** 2 + (b.z - O.z) ** 2)); },
            room(id) { return g.venues.rooms.get(id); },
            // stand in front of a thing of the room, looking at it
            face(it, dist = 1.0) {
                const fx = Math.sin(it.rot), fz = Math.cos(it.rot);
                g.player.place(it.x + fx * dist, it.y, it.z + fz * dist, it.rot + Math.PI); g.rig.yaw = it.rot + Math.PI; g.rig.pitch = 0;
            },
            use(id, what, n) { const R = this.room(id); return R.F.items.filter((it) => it.use === what)[n || 0] || null; },
            bowlProto: g.venues.lib.Bowling.prototype, films: g.venues.lib.FILMS,
        };
    });
    await mv(480, 270);
    await ev(() => { window.__T.foot(); });
    await waitFrames(40);
    await ev(() => { window.__T.seqDone(); });
    const programs0 = await ev(() => window.__NH.renderer.info.programs.length);
    const info0 = await ev(() => window.__NH.venues.info());
    check('the venues are in the game', info0.sites > 0, `${info0.sites} places of these kinds on the map; quality ${await ev(() => window.__NH.quality.level || window.__NH.quality.name)}, ${await ev(() => window.__NH.renderer.domElement.width)} x ${await ev(() => window.__NH.renderer.domElement.height)} drawn`);

    // ------------------------------------------------------------------ into a venue of a kind
    // The nearest place of the kind that gets a building (the buildings round it arrive as
    // the player comes near): the player is put at its marker, then walked or put inside.
    const goTo = async (kind, hour, walk) => {
        await draw(false);
        const n = await ev((k) => window.__T.sites(k).length, kind);
        for (let i = 0; i < Math.min(n, 8); i++) {
            await ev(([k, j, h]) => { const g = window.__NH, s = window.__T.sites(k)[j]; g.hour = h; g.interiors.perf.steps = {}; if (g.police) g.police.wanted = 0; g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); g.venues.timer = 0; }, [kind, i, hour]);
            const got = await until(([k, j]) => { const s = window.__T.sites(k)[j]; return !!s.venue; }, [kind, i], 45000);
            if (!got) { log(`${kind} ${i + 1}: no building that suits within reach, trying the next`); continue; }
            const s = await ev(([k, j]) => { const g = window.__NH, s = window.__T.sites(k)[j], d = s.venue.door, inf = g.interiors.info(s.venue.id); g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, Math.atan2(-d.nx, -d.nz)); g.rig.yaw = Math.atan2(-d.nx, -d.nz); g.rig.pitch = 0; g.venues.timer = 0; return { id: s.id, bid: s.venue.id, name: s.name, x: s.x, z: s.z, door: { x: d.x, z: d.z, nx: d.nx, nz: d.nz }, w: inf.w, d: inf.d, storeys: inf.storeys, cls: inf.cls }; }, [kind, i]);
            const open = await until((id) => { const g = window.__NH, o = g.interiors.open.get(id); return !!(o && o.floors.has(0) && !o.job && g.venues.rooms.has(id)); }, s.bid, 120000);
            if (!open) { log(`${kind} ${i + 1}: ${s.name} did not open`); continue; }
            const hint = await ev(() => window.__NH.ui.hintText || document.getElementById('hint').textContent);
            // (the frame from the pavement outside the door, HUD off, to set the room's against)
            await ev(() => { window.__NH.noDraw = false; window.__NH.ui.showHud(false); }); await waitFrames(8);
            s.outside = await ev(() => window.__NH.renderer.info.render.calls);
            await ev(() => { window.__NH.noDraw = true; window.__NH.ui.showHud(true); });
            if (walk) {
                // through the door on foot: W held, looking at the door
                await page.keyboard.down('KeyW');
                const inside = await until(() => window.__NH.venues.info().inRoom, null, 90000);
                await page.keyboard.up('KeyW');
                check(`${kind}: walked in through the door`, inside, s.name);
                if (!inside) await ev((q) => { const g = window.__NH; g.player.place(q.door.x - q.door.nx * 2.2, g.world.groundAt(q.door.x, q.door.z, q.y) + 0.02, q.door.z - q.door.nz * 2.2, 0); }, { door: s.door, y: 0 });
            } else {
                await ev((q) => { const g = window.__NH, o = g.interiors.open.get(q.bid), y = o.B.storeys[0].floor; g.player.place(q.door.x - q.door.nx * 2.2, y + 0.02, q.door.z - q.door.nz * 2.2, Math.atan2(-q.door.nx, -q.door.nz)); }, s);
            }
            const inRoom = await until((id) => { const g = window.__NH, v = g.venues; return v.info().inRoom && v.room && v.room.o.id === id; }, s.bid, 60000);
            await waitFrames(6);
            check(`${kind}: a room at ${s.name}`, inRoom, `${s.w.toFixed(0)} x ${s.d.toFixed(0)} m, ${s.storeys} storey(s), ${s.cls}; at the door: "${hint}"`);
            if (inRoom) return s;
        }
        check(`${kind}: a building for it`, false, 'none of the nearest places got one');
        return null;
    };
    // a picture of the room from inside the door, and what the frame costs there
    const roomShot = async (kind, s) => {
        await draw(true);
        await ev((q) => { const g = window.__NH, o = g.interiors.open.get(q.bid), y = o.B.storeys[0].floor; g.debugCam = { x: q.door.x - q.door.nx * 0.9 + q.door.nz * 0.5, y: y + 2.05, z: q.door.z - q.door.nz * 0.9 - q.door.nx * 0.5, yaw: Math.atan2(-q.door.nx, -q.door.nz), pitch: -0.22 }; g.ui.showHud(false); }, s);
        await waitFrames(8);
        await pic(`room_${kind}`);
        const c = await ev((k) => {
            const g = window.__NH, v = g.venues, R = v.room;
            const mine = Object.values(v.kit).filter((q) => q.mesh.visible).length + Object.values(v.scr).filter((q) => q.mesh.visible).length;
            const people = R ? R.F.actors.length : 0, items = R ? R.F.items.length : 0;
            // (furniture is one draw call a kind in use: how many kinds are drawn now, and how many of them are the venues' new ones)
            const NEW = ['dartboard', 'oche', 'pooltable', 'treadmill', 'weightbench', 'benchfree', 'punchbag', 'dumbbells', 'gymmat', 'lane', 'approach', 'pinsetter', 'pinset', 'ballreturn', 'scoreboard', 'arcadecab', 'arcadescreen', 'cinemaseat', 'cinemascreen', 'poster', 'popcorn', 'velvetrope'];
            let kindsDrawn = 0, kindsNew = 0;
            for (const [t, p] of g.interiors.props.pools) if (p.mesh.visible && p.n > 0) { kindsDrawn++; if (NEW.includes(t)) kindsNew++; }
            const st = g.interiors.perf.steps, step = (n) => (st[n] ? `${st[n].max.toFixed(1)} ms (${st[n].n})` : 'none');
            return { kind: k, outside: 0, kindsDrawn, kindsNew, steps: `plan ${step('plan')}, furnish ${step('furnish')}, storey ${step('storey')}, shell ${step('shell')}`, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, mine, people, items, ms: v.cost.ms, programs: g.renderer.info.programs.length };
        }, kind);
        c.outside = s.outside || 0;
        costs.push(c);
        await ev(() => { const g = window.__NH; g.debugCam = null; g.ui.showHud(true); });
        await draw(false);
        return c;
    };
    const startGame = async (bid, what, n, name, dist = 1.0) => {
        const ok = await ev(([id, w, k, d]) => { const it = window.__T.use(id, w, k); if (!it) return false; window.__T.face(it, d); return true; }, [bid, what, n || 0, dist]);
        if (!ok) { check(`${name}: the thing is in the room`, false, `no "${what}"`); return false; }
        await waitFrames(4);
        const label = await ev(() => { const g = window.__NH, b = g.interiors.interact.best; return b ? b.label : ''; });
        await page.keyboard.press('KeyE');
        // (darts, pool and bowling first ask: on your own, or against somebody)
        if (['darts', 'pool', 'bowl'].includes(what)) { if (await until(() => !!document.querySelector('#ipanelbody button[data-do="go"]') && !document.getElementById('ipanel').classList.contains('hidden'), null, 20000)) await page.click('#ipanelbody button[data-do="go"][data-v="0"]'); }
        const on = await until((nm) => { const c = window.__NH.venues.cur; return !!c && (c.name === nm || nm === '*'); }, name, 30000);
        check(`${name}: E starts it`, on, `prompt "${label}"`);
        return on;
    };
    const gameCosts = [];
    const over = async (ms = 300000) => { const ok = await until(() => !window.__NH.venues.cur && window.__NH.state === 'playing', null, ms); const c = await ev(() => window.__NH.venues.cost.last); if (c) gameCosts.push(c); return ok; };
    const msg = () => ev(() => document.getElementById('msg').textContent);
    const scale = (k) => ev((v) => { window.__NH.timeScale = v; }, k);
    const money = () => ev(() => window.__NH.money);
    // the notes of a game in time with a beat, played with the keys as each comes due
    const playRhythm = async (name, keyOf, skip = 0) => {
        await scale(0.12);
        let pressed = 0;
        const t0 = Date.now();
        while (Date.now() - t0 < 900000) {
            const st = await ev(() => { const c = window.__NH.venues.cur; if (!c || !c.nt) return null; const now = c.now(); let best = null; for (let i = c.done; i < c.next; i++) if (c.ns[i] === 1) { const d = c.nt[i] - now; if (!best || Math.abs(d) < Math.abs(best.d)) best = { i, d, k: c.nk[i] }; } return { best, hits: c.hits, n: c.cfg.n }; });
            if (!st) break;
            if (st.best && st.best.d < 0.035 && st.best.d > -0.12 && st.best.i % 7 !== skip - 1) { await page.keyboard.press(keyOf(st.best.k)); pressed++; }
            await waitFrames(1);
        }
        await scale(1);
        return pressed;
    };

    for (const kind of kinds) {
        const t0 = Date.now();
        // ============================================================== the bar
        if (kind === 'bar') {
            const s = await goTo('bar', 20, true);
            if (!s) continue;
            await roomShot('bar', s);
            // a drink: the room sways for a minute
            await ev((id) => { const it = window.__T.use(id, 'vdrink'); window.__T.face(it, 1.0); }, s.bid);
            await waitFrames(4);
            await page.keyboard.press('KeyE');
            const panel = await until(() => window.__NH.state === 'modal' && !document.getElementById('ipanel').classList.contains('hidden'), null, 20000);
            if (panel) { await page.click('#ipanelbody button[data-do="drink"][data-v="0"]'); await waitFrames(2); await page.keyboard.press('Escape'); await until(() => window.__NH.state === 'playing', null, 20000); }
            const dr = await ev(() => window.__NH.venues.drunk);
            check('bar: a beer goes to the head', panel && dr > 50, `the panel ${panel ? 'opened' : 'did not open'}; the sway lasts ${dr.toFixed(0)} s more`);
            await waitFrames(3);
            const roll = await ev(() => { const g = window.__NH; return Math.abs(g.camera.rotation.z); });
            await pic('bar_after_a_drink');
            check('bar: the camera sways after a drink', dr > 0, `camera roll now ${roll.toFixed(3)} rad`);
            // darts: 301 down, three darts a turn
            const m0 = await money();
            await mv(480, 270);
            if (await startGame(s.bid, 'darts', 1, 'darts', 0.3)) {
                await scale(0.03);
                await pic('game_darts');
                let throws = 0;
                while (throws < 60) {
                    const st = await ev(() => { const c = window.__NH.venues.cur; return c && c.name === 'darts' ? { state: c.state, rem: c.rem, ax: c.ax, ay: c.ay, sx: c.swayX, sy: c.swayY, turn: c.turn } : null; });
                    if (!st) break;
                    if (st.state !== 'aim') { await scale(1); await waitFrames(2); await scale(0.03); continue; }
                    // what to throw at: trebles of twenty, then whatever leaves nothing
                    const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
                    let n = 20, r = 0.1835;
                    if (st.rem < 60) { if (st.rem <= 20) { n = st.rem; r = 0.21; } else if (st.rem % 3 === 0) { n = st.rem / 3; } else { n = 20; r = 0.21; } }
                    const a = ORDER.indexOf(n) * Math.PI / 10, tx = Math.sin(a) * r - st.sx, ty = Math.cos(a) * r - st.sy;
                    const dx = (tx - st.ax) / 0.0011, dy = -(ty - st.ay) / 0.0011;
                    if (Math.abs(dx) + Math.abs(dy) > 3) {
                        const p = await ev(() => ({ x: window.__NH.input.mouseX, y: window.__NH.input.mouseY }));
                        await mv(Math.max(5, Math.min(955, p.x + dx)), Math.max(5, Math.min(535, p.y + dy)));
                        await waitFrames(2);
                        continue;
                    }
                    await page.mouse.down(); await waitFrames(1); await page.mouse.up(); throws++;
                    if (throws === 2) await pic('game_darts_board');
                    await waitFrames(1);
                }
                await scale(1);
                const done = await over();
                const rec = await ev((id) => window.__NH.progress.acts[id], s.id);
                check('darts: played to the end with the mouse', done && rec && rec.n > 0, `${throws} darts thrown; "${await msg()}"; saved ${JSON.stringify(rec)}; money ${m0} -> ${await money()}`);
            }
            // pool: aim, power, pot the six
            if (await startGame(s.bid, 'pool', 0, 'pool', 1.6)) {
                await waitFrames(2);
                await pic('game_pool');
                let shots = 0;
                while (shots < 40) {
                    const st = await ev(() => { const c = window.__NH.venues.cur; if (!c || c.name !== 'pool') return null; const b = c.b; let bi = -1, bd = 1e9; for (let i = 1; i < 7; i++) if (b.on[i]) { const d = (b.x[i] - b.x[0]) ** 2 + (b.z[i] - b.z[0]) ** 2; if (d < bd) { bd = d; bi = i; } } return { state: c.state, th: c.th, want: bi < 0 ? 0 : Math.atan2(b.x[bi] - b.x[0], b.z[bi] - b.z[0]), shots: c.shots, potted: c.potted }; });
                    if (!st) break;
                    if (st.state !== 'aim') { await waitFrames(3); continue; }
                    let d = st.want - st.th; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
                    if (Math.abs(d) > 1.2) { const key = d < 0 ? 'KeyD' : 'KeyA'; await page.keyboard.down(key); await waitFrames(1); await page.keyboard.up(key); continue; }
                    if (Math.abs(d) > 0.012) {
                        const p = await ev(() => ({ x: window.__NH.input.mouseX, y: window.__NH.input.mouseY }));
                        const nx = p.x - d / 0.004;
                        if (nx < 60 || nx > 900) await mv(480, 270); else await mv(nx, 270);
                        await waitFrames(2);
                        continue;
                    }
                    await page.mouse.down(); await until(() => { const c = window.__NH.venues.cur; return !c || c.pw > 0.7; }, null, 20000); await page.mouse.up(); shots++;
                    if (shots === 1) { await waitFrames(3); await pic('game_pool_break'); }
                    await waitFrames(2);
                }
                const done = await over();
                const rec = await ev((id) => window.__NH.progress.acts[id], s.id);
                check('pool: played to the end (aim with A, D; power with the mouse button)', done, `${shots} shots by the test; "${await msg()}"; saved ${JSON.stringify(rec)}`);
            }
            // the building is left behind while a game is on (its room is given back): the game ends, play goes on
            if (await startGame(s.bid, 'darts', 1, 'darts', 0.3)) {
                await ev(() => { const g = window.__NH, p = g.player.pos; g.player.place(p.x + 700, g.world.groundAt(p.x + 700, p.z, 1e9), p.z, 0); });
                const ended = await until(() => !window.__NH.venues.cur, null, 120000);
                const st = await ev(() => ({ state: window.__NH.state, stopped: !!window.__NH.stopped, fatal: !document.getElementById('fatal').classList.contains('hidden') }));
                check('a game whose room is given back ends quietly', ended && st.state === 'playing' && !st.stopped && !st.fatal, JSON.stringify(st));
            }
            // driving after a drink: the police notice
            const dui = await ev(() => { const g = window.__NH; g.venues.drunk = 60; g.venues.drunkK = 1; g.venues.duiT = 0; if (g.police) g.police.wanted = 0; const c = g.ownCar; if (!c) return false; g.enterVehicle(c, true); return true; });
            if (dui) {
                await draw(false);
                await waitFrames(4);
                await page.keyboard.down('KeyW');
                const seen = await until(() => window.__NH.police.wanted > 0, null, 120000);
                await page.keyboard.up('KeyW');
                check('bar: driving after a drink draws the police', seen, `wanted level ${await ev(() => window.__NH.police.wanted)}`);
                await ev(() => { const g = window.__NH; g.police.wanted = 0; g.venues.drunk = 0; g.vehicle.vel.set(0, 0, 0); window.__T.foot(); });
                await waitFrames(40); await ev(() => window.__T.seqDone());
            }
        }
        // ============================================================== the night club
        if (kind === 'club') {
            // closed in the morning, a fee at night, nobody wanted comes in
            const s0 = await ev(() => { const g = window.__NH, v = g.venues, s = window.__T.sites('club')[0]; if (!s) return null; g.hour = 9; const closed = v.why(s); g.hour = 22; const fee = v.why(s); g.police.wanted = 2; const wanted = v.why(s); g.police.wanted = 0; g.hour = 17; const free = v.why(s); return { closed, fee, wanted, free }; });
            if (s0) check('club: the door by the hour', /closed/.test(s0.closed) && /\$15/.test(s0.fee) && /police/.test(s0.wanted) && s0.free === '', `09:00 "${s0.closed}"; 22:00 "${s0.fee}"; wanted "${s0.wanted}"; 17:00 "${s0.free}"`);
            await draw(false);
            // at night: stand at the marker, the door is locked until the fee is paid with E
            let s = null;
            {
                const n = await ev(() => window.__T.sites('club').length);
                for (let i = 0; i < Math.min(n, 8) && !s; i++) {
                    await ev((j) => { const g = window.__NH, q = window.__T.sites('club')[j]; g.hour = 22; g.police.wanted = 0; g.player.place(q.x, g.world.groundAt(q.x, q.z, 1e9), q.z, 0); g.venues.timer = 0; }, i);
                    if (!(await until((j) => !!window.__T.sites('club')[j].venue, i, 45000))) continue;
                    s = await ev((j) => { const g = window.__NH, q = window.__T.sites('club')[j], d = q.venue.door; g.player.place(q.x, g.world.groundAt(q.x, q.z, 1e9), q.z, Math.atan2(-d.nx, -d.nz)); g.rig.yaw = Math.atan2(-d.nx, -d.nz); return { id: q.id, bid: q.venue.id, name: q.name, door: { x: d.x, z: d.z, nx: d.nx, nz: d.nz } }; }, i);
                    if (!(await until((id) => { const g = window.__NH, o = g.interiors.open.get(id); return !!(o && o.floors.has(0) && !o.job && g.venues.rooms.has(id)); }, s.bid, 120000))) s = null;
                }
            }
            if (!s) { check('club: a building for it', false, 'none of the nearest clubs got one'); continue; }
            await waitFrames(8);
            const locked = await ev((id) => { const g = window.__NH, o = g.interiors.open.get(id); return { locked: o.B.doors.every((d) => d.lock === true), hint: document.getElementById('hint').textContent, doorman: !!g.venues.rooms.get(id).doorman, music: g.venues.music.level, muffle: g.venues.music.muffle }; }, s.bid);
            await pic('club_door_at_night');
            check('club: at night the door is shut until the fee is paid', locked.locked && /\$15/.test(locked.hint), `hint "${locked.hint}"; a doorman outside: ${locked.doorman}`);
            check('club: its tune is heard muffled outside', locked.music > 0 && locked.muffle === 1, `level ${locked.music.toFixed(2)}, muffled ${locked.muffle}`);
            // a wanted player is refused
            const ref = await ev(() => { const g = window.__NH; g.police.wanted = 1; g.venues.fastT = 0; return true; });
            await waitFrames(6);
            const refHint = await ev(() => document.getElementById('hint').textContent);
            await ev(() => { const g = window.__NH; g.police.wanted = 0; if (g.police.reset) { /* (kept) */ } g.venues.fastT = 0; });
            check('club: the doorman refuses a wanted player', ref && /police/.test(refHint), `hint "${refHint}"`);
            await waitFrames(6);
            const m0 = await money();
            await page.keyboard.press('KeyE');
            await waitFrames(8);
            const paid = await ev((id) => { const g = window.__NH, o = g.interiors.open.get(id); return { open: o.B.doors.every((d) => d.lock !== true), money: g.money }; }, s.bid);
            check('club: E pays the $15 and the door opens', paid.open && m0 - paid.money === 15, `money ${m0} -> ${paid.money}`);
            await page.keyboard.down('KeyW');
            const inside = await until(() => window.__NH.venues.info().inRoom, null, 90000);
            await page.keyboard.up('KeyW');
            check('club: walked in through the door', inside, s.name);
            if (!inside) await ev((q) => { const g = window.__NH, o = g.interiors.open.get(q.bid); g.player.place(q.door.x - q.door.nx * 2.2, o.B.storeys[0].floor + 0.02, q.door.z - q.door.nz * 2.2, 0); }, s);
            await waitFrames(10);
            await roomShot('club', s);
            const mus = await ev(() => { const g = window.__NH, v = g.venues; return { level: v.music.level, muffle: v.music.muffle, lights: v.kit.glow.mesh.count, vis: v.kit.glow.mesh.visible }; });
            check('club: loud inside, the lights are one instanced mesh', mus.level === 1 && mus.muffle === 0 && mus.lights === 48 && mus.vis, `level ${mus.level}, muffled ${mus.muffle}, ${mus.lights} lights in one draw call`);
            // the beat is the tune's own clock while it sounds (the test then plays by the game's time, which it slows)
            const bt = await ev(async () => { const v = window.__NH.venues, A = window.__NH.audio; const live = !!(A && A.ok && A.ctx && A.ctx.state === 'running' && A.radio.cur && A.nextBeat > 0); const b0 = v.beat(), t0 = performance.now(); await new Promise((r) => setTimeout(r, 1500)); const b1 = v.beat(), dt = (performance.now() - t0) / 1000; v.ownClock = true; return { live, rate: (b1 - b0) / dt, bps: v.bps() }; });
            check('club: the beat clock follows the tune', !bt.live || Math.abs(bt.rate - bt.bps) < 0.25, bt.live ? `${bt.rate.toFixed(2)} beats a second by the radio's clock (the tune: ${bt.bps.toFixed(2)})` : 'no sound in this browser: the game\'s own clock at the tune\'s tempo');
            const m1 = await money(), h0 = await ev(() => window.__NH.hour);
            if (await startGame(s.bid, 'dance', 0, 'dance', 0.5)) {
                await waitFrames(3);
                const pr = playRhythm('dance', (k) => ['KeyA', 'KeyW', 'KeyS', 'KeyD'][k], 3);
                await waitFrames(40); await pic('game_dance');
                const pressed = await pr;
                const done = await over();
                const rec = await ev((id) => window.__NH.progress.acts[id], s.id);
                check('dancing: played to the end in time with the beat', done && rec && rec.b > 0 && (await money()) > m1, `${pressed} keys; "${await msg()}"; best tips ${rec && rec.b}; the hour ${h0.toFixed(1)} -> ${(await ev(() => window.__NH.hour)).toFixed(1)}`);
            }
        }
        // ============================================================== the gym
        if (kind === 'gym') {
            const closed = await ev(() => { const g = window.__NH, v = g.venues, s = window.__T.sites('gym')[0]; if (!s) return ''; g.hour = 3; const w = v.why(s); g.hour = 12; return w; });
            check('gym: closed at night', /closed/.test(closed), `03:00 "${closed}"`);
            const s = await goTo('gym', 12, false);
            if (!s) continue;
            await roomShot('gym', s);
            const str0 = await ev(() => window.__NH.venues.strength());
            for (const [what, keys] of [['weights', () => 'Space'], ['treadmill', (k) => ['KeyA', 'KeyD'][k]], ['punchbag', (k) => ['KeyA', 'KeyW', 'KeyD'][k]]]) {
                if (!(await startGame(s.bid, what, 0, what, what === 'punchbag' ? 1.0 : 1.3))) continue;
                await waitFrames(3);
                const pr = playRhythm(what, keys, 0);
                await waitFrames(30); await pic(`game_${what}`);
                const pressed = await pr;
                const done = await over();
                const rec = await ev((id) => window.__NH.progress.acts[id], s.id);
                check(`${what}: played to the end`, done && rec && rec.n > 0, `${pressed} keys; "${await msg()}"; saved ${JSON.stringify(rec)}`);
            }
            const st = await ev(() => { const v = window.__NH.venues; return { str: v.strength(), left: v.gainLeft(), day: JSON.stringify(v.data.day) }; });
            check('gym: strength goes up a little, capped a game day', st.str === Math.min(10, str0 + 2) && st.left === 0, `strength ${str0} -> ${st.str} after three clean sets (two points a day at most); today ${st.day}`);
        }
        // ============================================================== the bowling alley
        if (kind === 'bowling') {
            const s = await goTo('bowling', 15, false);
            if (!s) continue;
            await roomShot('bowling', s);
            const m0 = await money();
            if (await startGame(s.bid, 'bowl', 0, 'bowling', 0.2)) {
                await waitFrames(3);
                await pic('game_bowling');
                let rolls = 0, shot = false;
                while (rolls < 24) {
                    const st = await ev(() => { const c = window.__NH.venues.cur; return c && c.name === 'bowling' ? { state: c.state, frame: c.frame, ball: c.ball } : null; });
                    if (!st) break;
                    if (st.state !== 'aim') { if (st.state === 'roll' && !shot && rolls === 1) { shot = true; await until(() => { const c = window.__NH.venues.cur; return !c || c.b.s > 5.5; }, null, 30000); await pic('game_bowling_pins'); } await waitFrames(2); continue; }
                    // a step to one side on some balls, a little spin on the way
                    if (rolls % 3 === 1) { await page.keyboard.down('KeyD'); await waitFrames(2); await page.keyboard.up('KeyD'); }
                    await page.keyboard.down('Space'); await until(() => { const c = window.__NH.venues.cur; return !c || c.pw > 0.55; }, null, 20000); await page.keyboard.up('Space'); rolls++;
                    if (rolls % 4 === 0) { await page.keyboard.down('KeyA'); await waitFrames(3); await page.keyboard.up('KeyA'); }
                    await waitFrames(2);
                }
                const done = await over(600000);
                const rec = await ev((id) => window.__NH.progress.acts[id], s.id);
                check('bowling: ten frames played to the end', done && rec && rec.b >= 0 && rolls >= 11, `${rolls} balls; "${await msg()}"; best ${rec && rec.b}; money ${m0} -> ${await money()}`);
            }
            // the scoring by the rules: a perfect game, all spares, an open game
            const sc = await ev(() => { const mk = (rolls) => { const o = Object.create(window.__T.bowlProto); o.rolls = rolls; return o.total(); }; return [mk([10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]), mk(new Array(21).fill(5)), mk([9, 0, 9, 0, 9, 0, 9, 0, 9, 0, 9, 0, 9, 0, 9, 0, 9, 0, 9, 0]), mk([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1])]; });
            if (sc) check('bowling: the score by the rules', sc[0] === 300 && sc[1] === 150 && sc[2] === 90 && sc[3] === 167, `twelve strikes ${sc[0]}, all 5-spares ${sc[1]}, nine and a miss ${sc[2]}, a mixed game ${sc[3]}`);
        }
        // ============================================================== the arcade
        if (kind === 'arcade') {
            const s = await goTo('arcade', 15, false);
            if (!s) continue;
            await roomShot('arcade', s);
            for (const n of [0, 1]) {
                const upl0 = await ev((k) => { const sc = window.__NH.venues.scr[k ? 'cabB' : 'cabA']; return sc.tex.version; }, n);
                await waitFrames(10);
                const upl1 = await ev((k) => { const sc = window.__NH.venues.scr[k ? 'cabB' : 'cabA']; return sc.tex.version; }, n);
                if (!(await startGame(s.bid, 'arcade', n, 'arcade', 1.0))) continue;
                const title = n === 0 ? 'Dockside Dash' : 'Star Courier';
                // a little steering and firing, then let it run out
                await page.keyboard.down('Space');
                for (let k = 0; k < 6; k++) { await page.keyboard.down(k % 2 ? 'KeyA' : 'KeyD'); await waitFrames(3); await page.keyboard.up(k % 2 ? 'KeyA' : 'KeyD'); }
                await pic(`game_arcade_${n + 1}`);
                const done = await over(600000);
                await page.keyboard.up('Space');
                const r = await ev(([id, k]) => { const g = window.__NH, v = g.venues; return { hi: v.hi(k), rec: g.progress.acts[id] }; }, [s.id, n]);
                check(`arcade: "${title}" played until the game was over`, done && r.hi.length > 0, `"${await msg()}"; high scores ${JSON.stringify(r.hi)}; the canvas is drawn on only while played (${upl1 - upl0} uploads in ten frames before)`);
            }
        }
        // ============================================================== the cinema
        if (kind === 'cinema') {
            const s = await goTo('cinema', 18, false);
            if (!s) continue;
            await roomShot('cinema', s);
            for (const [film, stay] of [[0, true], [2, false]]) {
                const m0 = await money(), h0 = await ev(() => window.__NH.hour);
                await ev((id) => { const it = window.__T.use(id, 'ticket'); window.__T.face(it, 1.1); }, s.bid);
                await waitFrames(4);
                await page.keyboard.press('KeyE');
                const panel = await until(() => window.__NH.state === 'modal' && !document.getElementById('ipanel').classList.contains('hidden'), null, 20000);
                if (panel) await page.click(`#ipanelbody button[data-do="film"][data-v="${film}"]`);
                await until(() => window.__NH.state === 'playing', null, 20000);
                const tk = await ev(() => { const t = window.__NH.venues.ticket; return t ? t.film : -1; });
                check(`cinema: a ticket bought at the counter (film ${film + 1})`, panel && tk === film && m0 - (await money()) === 12, `money ${m0} -> ${await money()}`);
                // a seat in the hall
                const seat = await ev((id) => { const g = window.__NH, R = g.venues.rooms.get(id), seats = R.F.items.filter((it) => it.use === 'cinemaseat'); if (!seats.length) return null; const it = seats[Math.floor(seats.length / 2)]; window.__T.face(it, 0.7); return { n: seats.length }; }, s.bid);
                if (!seat) { check('cinema: seats in the hall', false, 'none'); break; }
                await waitFrames(4);
                if (film === 0) await roomShot('cinema_hall', { ...s, door: await ev((id) => { const g = window.__NH, R = g.venues.rooms.get(id), sc = R.screen, o = R.o; const fx = Math.sin(sc.rot), fz = Math.cos(sc.rot); const hall = R.F.plan.rooms[1]; const depth = Math.abs(fx) > 0.5 ? hall.x1 - hall.x0 : hall.z1 - hall.z0; void o; return { x: sc.x + fx * (depth - 0.6), z: sc.z + fz * (depth - 0.6), nx: fx, nz: fz }; }, s.bid) });
                await ev((id) => { const g = window.__NH, R = g.venues.rooms.get(id), seats = R.F.items.filter((it) => it.use === 'cinemaseat'); window.__T.face(seats[Math.floor(seats.length / 2)], 0.7); }, s.bid);
                await waitFrames(4);
                await page.keyboard.press('KeyE');
                const showing = await until(() => !!window.__NH.venues.film, null, 30000);
                check(`cinema: sitting down starts the film (${seat.n} seats)`, showing, await ev(() => (window.__NH.venues.film ? window.__NH.venues.film.f.title : 'no film')));
                if (!showing) continue;
                if (stay) {
                    for (const [t, nm] of [[6, 'a'], [20, 'b'], [33, 'c']]) { await until((tt) => !window.__NH.venues.film || window.__NH.venues.film.t >= tt, t, 200000); await pic(`film_${film + 1}_${nm}`); }
                    await scale(4);
                    const ended = await until(() => !window.__NH.venues.film, null, 400000);
                    await scale(1);
                    const h1 = await ev(() => window.__NH.hour), dh = (h1 - h0 + 24) % 24;
                    check('cinema: the film runs to its end and two hours pass', ended && dh > 1.9 && dh < 2.6, `"${await msg()}"; ${h0.toFixed(2)} h -> ${h1.toFixed(2)} h`);
                    // pictures of the other two films, drawn straight on the screen's canvas
                    if (shotsDir) for (const k of [1, 2]) { const url = await ev((kk) => { const v = window.__NH.venues, c = document.createElement('canvas'); c.width = 384 * 3; c.height = 192; const x = c.getContext('2d'); const F = window.__T.films; [8, 22, 34].forEach((t, i) => { F[kk].draw(v.scr.film.ctx, t, 384, 192); x.drawImage(v.scr.film.canvas, i * 384, 0); }); return c.toDataURL('image/png'); }, k); if (url) fs.writeFileSync(path.join(shotsDir, `film_${k + 1}_strip.png`), Buffer.from(url.split(',')[1], 'base64')); }
                    await page.keyboard.press('KeyE'); await waitFrames(4);
                } else {
                    await waitFrames(10);
                    await pic('film_3_seated');
                    await page.keyboard.press('KeyE');          // get up: the film stops
                    const left = await until(() => !window.__NH.venues.film && !window.__NH.player.sitting, null, 30000);
                    check('cinema: getting up leaves the film at any time', left, `"${await msg()}"`);
                }
            }
        }
        log(`${kind}: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }

    // ------------------------------------------------------------------ opponents, friends, owning a place, cards
    // (--life 0 leaves it out) The windows are clicked for real; the games' own turns are made by script here,
    // since they are played with real input above.
    if (arg('life', '1') === '1') {
        const sb = await goTo('bar', 20, false);
        if (sb) {
            // a match of darts for $20 against the bar's regular
            await ev((id) => { const it = window.__T.use(id, 'darts', 1); window.__T.face(it, 0.3); }, sb.bid);
            await waitFrames(4);
            const m0 = await money();
            await page.keyboard.press('KeyE');
            const win = await until(() => window.__NH.state === 'modal' && !document.getElementById('ipanel').classList.contains('hidden'), null, 20000);
            if (win) await page.click('#ipanelbody button[data-do="go"][data-v="1"]');
            const on = await until(() => { const c = window.__NH.venues.cur; return !!c && c.name === 'darts' && !!c.m; }, null, 20000);
            const rv = on ? await ev(() => window.__NH.venues.cur.m.name) : '';
            check('a game can be played against a regular for a stake', win && on && m0 - (await money()) === 25, `the window ${win ? 'opened' : 'did not open'}; against ${rv}; money ${m0} -> ${await money()}`);
            if (on) {
                await ev(async () => { const g = window.__NH, V = g.venues, O = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]; const fr = () => new Promise((r) => { const f0 = g.stats.frames, t = () => (g.stats.frames > f0 + 1 ? r() : setTimeout(t, 5)); t(); }); for (let k = 0; k < 600 && V.cur; k++) { const c = V.cur; if (c.state === 'aim') { const n = c.rem >= 60 ? 20 : c.rem <= 20 ? c.rem : 20, r = c.rem >= 60 ? 0.1835 : 0.21, a = O.indexOf(n) * Math.PI / 10; c.ax = Math.sin(a) * r - c.swayX; c.ay = Math.cos(a) * r - c.swayY; g.input.edges.add('start'); } await fr(); } });
                const done = await over();
                const text = await msg();
                check('the match is settled when the game ends', done && /beat |wins|gets there first/.test(text), `"${text}"; money now ${await money()}`);
            }
            // karaoke at the bar's speaker
            const kk = await ev((id) => { const it = window.__T.use(id, 'karaoke'); if (!it) return false; window.__T.face(it, 0.9); return true; }, sb.bid);
            if (kk) {
                await waitFrames(4);
                await page.keyboard.press('KeyE');
                const sing = await until(() => { const c = window.__NH.venues.cur; return !!c && c.name === 'karaoke'; }, null, 20000);
                await waitFrames(20); await pic('game_karaoke');
                if (sing) await ev(async () => { const g = window.__NH, V = g.venues; const fr = () => new Promise((r) => { const f0 = g.stats.frames, t = () => (g.stats.frames > f0 ? r() : setTimeout(t, 5)); t(); }); for (let k = 0; k < 40000 && V.cur && V.cur.nt; k++) { const c = V.cur, now = c.now(); for (let i = c.done; i < c.next; i++) if (c.ns[i] === 1 && Math.abs(c.nt[i] - now) < 0.11) c.press(c.nk[i], now); await fr(); } });
                const done = await over();
                const rec = await ev((id) => window.__NH.progress.acts[id], sb.id);
                check('karaoke: sung to the end for tips', sing && done && rec && rec.k > 0, `"${await msg()}"; saved ${JSON.stringify(rec)}`);
            } else check('karaoke: a speaker to sing at in the bar', false, 'none in this room');
            // buying the place at its counter: free after that, takings to collect
            await ev((id) => { const it = window.__T.use(id, 'vdrink'); window.__T.face(it, 1.0); window.__NH.money = 60000; }, sb.bid);
            await waitFrames(4);
            await page.keyboard.press('KeyE');
            await until(() => window.__NH.state === 'modal' && !document.getElementById('ipanel').classList.contains('hidden'), null, 20000);
            await page.click('#ipanelbody button[data-do="office"]');
            await until(() => !!document.querySelector('#ipanelbody button[data-do="buy"]'), null, 20000);
            await page.click('#ipanelbody button[data-do="buy"]');
            await waitFrames(2);
            const own = await ev((id) => { const g = window.__NH, V = g.venues, s = V.sites.find((q) => q.id === id); const o = { owns: V.life.owns(s), money: g.money, free: V.life.free(s), t0: V.life.takings(s) }; g.playTime += g.settings.dayMinutes * 60; o.t1 = V.life.takings(s); o.inc = V.life.income(s); return o; }, sb.id);
            await page.click('#ipanelbody button[data-do="collect"]');
            await waitFrames(2);
            const m1 = await money();
            await page.keyboard.press('Escape'); await until(() => window.__NH.state === 'playing', null, 20000);
            check('a place can be bought at its counter, is free after that, and its takings are collected', own.owns && own.free && own.money === 15000 && own.t0 === 0 && own.t1 === own.inc && m1 === 15000 + own.inc, `money 60000 -> ${own.money}; takings after a game day ${own.t1} (${own.inc} a day); after collecting ${m1}`);
            // an outing with a friend: asked through the phone's app, met in the room
            const fr = await ev((id) => { const g = window.__NH, V = g.venues, L = V.life, s = V.sites.find((q) => q.id === id); L.ensureApp(); const f = { id: 'nico', short: 'Nico', likes: ['bar', 'bowling'] }; L.plan({ id: 'nico' }, s); L.update(); const O = L.outing; const here = !!(O && O.here), actor = !!(O && O.actor); L.did('darts'); const lvl = L.level('nico'); L.round(); const lvl2 = L.level('nico'); void f; return { app: L.appDone || !g.phone, here, actor, lvl, lvl2 }; }, sb.id);
            await pic('friend_at_the_bar');
            const gone = await ev(() => { const L = window.__NH.venues.life; L.end(true); return !L.outing; });
            check('a friend asked out is met in the room, and friendship grows with what is done', fr.here && fr.lvl > 0 && fr.lvl2 > fr.lvl && gone, `the phone's Friends app ${fr.app ? 'is there' : 'is missing'}; the friend ${fr.actor ? 'stands in the room' : 'has no figure'}; friendship ${fr.lvl} then ${fr.lvl2} after a round`);
        }
        const sc = await goTo('club', 17, false);
        if (sc) {
            const has = await ev((id) => { const it = window.__T.use(id, 'blackjack'); if (!it) return false; window.__T.face(it, 0.9); window.__NH.money = 1000; return true; }, sc.bid);
            if (has) {
                await waitFrames(4);
                await page.keyboard.press('KeyE');
                const win = await until(() => window.__NH.state === 'modal' && !!document.querySelector('#ipanelbody button[data-do="bet"]'), null, 20000);
                let hands = 0;
                for (let k = 0; k < 3 && win; k++) {
                    await page.click('#ipanelbody button[data-do="bet"][data-v="10"]'); await waitFrames(1);
                    for (let j = 0; j < 8; j++) { const st = await ev(() => (document.querySelector('#ipanelbody button[data-do="stand"]') ? 'play' : 'bet')); if (st === 'bet') break; await page.click('#ipanelbody button[data-do="stand"]'); await waitFrames(1); }
                    hands++;
                }
                await pic('blackjack');
                const m1 = await money();
                await page.keyboard.press('Escape'); await until(() => window.__NH.state === 'playing', null, 20000);
                check('blackjack: three hands played at the club\'s card table', win && hands === 3 && m1 >= 970 && m1 <= 1045 && m1 % 5 === 0, `money 1000 -> ${m1}`);
            } else check('blackjack: a card table in the club', false, 'none in this room');
        }
        const lv = await ev(() => { const V = window.__NH.venues, a = JSON.stringify(V.serialize().life); V.load({ life: { fr: { nico: 'x', nobody: 5 }, own: { zzz: { t: 1 } }, gift: 3 } }); const bad = JSON.stringify(V.serialize().life); V.load({ life: JSON.parse(a) }); return { a, bad, back: JSON.stringify(V.serialize().life) }; });
        check('saving: friends and owned places go out and come back; nonsense is ignored', lv.a === lv.back && lv.bad === '{"fr":{},"own":{},"gift":{}}' && /"own":\{"\d+/.test(lv.a), `saved ${lv.a}`);
    }

    // ------------------------------------------------------------------ how many places get a building
    // (--survey 1: the player is put at every place of these kinds in turn, the scene not drawn)
    if (arg('survey', '0') === '1') {
        await draw(false);
        const all = await ev(() => window.__NH.venues.sites.map((s) => ({ id: s.id, kind: s.kind, county: s.county })));
        const got = {}, tot = {};
        for (let i = 0; i < all.length; i++) {
            await ev((j) => { const g = window.__NH, s = g.venues.sites[j]; g.hour = 15; g.police.wanted = 0; g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); g.venues.timer = 0; }, i);
            const ok = await until((j) => !!window.__NH.venues.sites[j].venue, i, 30000);
            const k = `${all[i].kind}, county ${all[i].county + 1}`;
            tot[k] = (tot[k] || 0) + 1; if (ok) got[k] = (got[k] || 0) + 1;
        }
        const n = Object.values(got).reduce((a, b) => a + b, 0);
        log(`survey: ${n} of ${all.length} places got a building: ${Object.keys(tot).sort().map((k) => `${k}: ${got[k] || 0}/${tot[k]}`).join('; ')}`);
        check('survey: most places of these kinds get a building', n >= all.length * 0.6, `${n} of ${all.length}`);
    }

    // ------------------------------------------------------------------ saving
    const sv = await ev(() => {
        const g = window.__NH, v = g.venues;
        v.data.hi.dash = v.data.hi.dash || [120];
        const a = JSON.parse(JSON.stringify(v.serialize()));
        v.load(undefined); const empty = JSON.stringify(v.serialize());
        v.load({ str: 'x', day: [1], hi: { dash: 'no' }, drunk: 'a' }); const bad = JSON.stringify(v.serialize());
        v.load(a); const back = JSON.stringify(v.serialize());
        return { a: JSON.stringify(a), empty, bad, back };
    });
    check('saving: the `venues` key goes out and comes back; a save without it loads', sv.a === sv.back && /"str":\{\}/.test(sv.empty) && /"hi":\{\}/.test(sv.bad), `saved ${sv.a}; without the key ${sv.empty}; nonsense ${sv.bad}`);
    const programs1 = await ev(() => window.__NH.renderer.info.programs.length);
    check('no shader program was compiled in the rooms or the games', programs1 === programs0, `${programs0} at the start of play, ${programs1} at the end`);
    log('what each room costs (the frame seen from inside the door, HUD off):');
    for (const c of costs) log(`  ${c.kind}: ${c.calls} draw calls${c.outside ? ` (${c.outside} from the pavement outside its door)` : ''}, ${Math.round(c.tris / 1000)}k triangles, ${c.mine} of them the venues' own meshes and ${c.kindsNew} new kinds of furniture (of ${c.kindsDrawn} kinds drawn), ${c.items} things, ${c.people} people, venues update ${c.ms.toFixed(3)} ms a frame, ${c.programs} programs; longest steps of building it: ${c.steps}`);
    log('what each game\'s own frame takes (script, ms; mostly with the scene not drawn):');
    for (const c of gameCosts) log(`  ${c.name}: ${c.ms.toFixed(3)} ms a frame on average, ${c.max.toFixed(2)} ms the longest, over ${c.frames} frames`);
    const worst = await ev(() => window.__NH.venues.cost);
    log(`  the venues' longest single update or game frame: ${worst.max.toFixed(2)} ms (giving a place its building, once a place: ${worst.assign.toFixed(2)} ms; the four-a-second pass, with the canvases drawn when a room is come to: ${worst.tick.toFixed(2)} ms)`);
} catch (e) {
    problems.push(`the test stopped: ${e && e.stack || e}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
const failed = results.filter((r) => !r.ok);
for (const p of problems) log('PROBLEM', p);
log(`${results.length - failed.length} of ${results.length} checks passed${problems.length ? `, ${problems.length} problem(s)` : ''}`);
if (failed.length || problems.length) code = 1;
process.exit(code);
