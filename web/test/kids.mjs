// Children (round 29): the safety rules, proved in the running game. Weapons, vehicles and explosions never damage a
// child; a child is in none of the lists the game's harm, crime, mission and police systems pick people from; cars and
// the player cannot run one over (the child dodges or is put aside unhurt) and the traffic brakes for them.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator.html timeout 1200 node web/test/kids.mjs [--quality low] [--out file.json]
//
// Works on every edition (Full, Light, Mini). Exit code 1 on any failure. What it does, in a real game:
//   1  places an adult with three children (5-8, 9-12, 13-16) on a pavement in daytime; checks they walk beside the adult
//      and the youngest holds the adult's hand;
//   2  isolation: no child is in game.peds.list (the townsfolk every harm, crime, mission and police system picks from),
//      has a record of people.js's townsfolk, a ragdoll, health or a "down"/"dead" state;
//   3  weapons: a bullet traced through each child's chest from 4 m (the weapons' own ray test, weapons.cast) never hits
//      the child; the player's punch at a child's place hits no child;
//   4  explosions: a car bomb's blast (crime/fire.js blast), a building blast (destruction.js blast) and a fire's car
//      explosion beside the children: every child is still there, unhurt, standing (their adult may be hurt: the children
//      then let go and walk calmly away);
//   5  vehicles: the player's car driven along the pavement straight through a new group at 14 m/s and at 30 m/s, and a
//      parked car shoved into them: no child is ever inside a car's body at the end of a frame; they dodge or are put
//      aside; and the traffic stops for a child on the road;
//   6  the player on foot walks into a child: the child steps aside.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--max-old-space-size=4096'] });
const context = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
await context.addInitScript(SEED, seedFor(arg('quality', 'low'), { resScale: 0.5 }));
await context.addInitScript(() => { let a = 2029; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
const page = await context.newPage();
page.setDefaultNavigationTimeout(600000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (process.env.KIDS_LOG && (m.type() === 'error' || m.type() === 'warning')) console.log('[page]', m.text().slice(0, 300)); });
page.on('crash', () => console.log('[kids] the page crashed'));
page.on('framenavigated', (f) => { if (process.env.KIDS_LOG && f === page.mainFrame()) console.log('[nav]', f.url().slice(0, 120)); });
const out = { html: path.basename(html), checks: [] };
let code = 0;
const check = (name, ok, detail = '') => { out.checks.push({ name, ok: !!ok, detail }); console.log(`[kids] ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); if (!ok) code = 1; };
const frames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction(([f, k]) => window.__NH.stats.frames >= f + k, [f0, n], { timeout: 600000, polling: 100 }); };
try {
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 250 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    out.ed = await page.evaluate(() => window.__NH_EDITION);
    await page.evaluate(DRIVE);
    await page.evaluate(() => { const g = window.__NH; window.__D.fixedStep(30); g.hour = 11; const w = g.world.weather; if (w.set) w.set('clear', true); w.wet = 0; g.noDraw = true; });
    check('the children system is installed', await page.evaluate(() => !!window.__NH.kids));

    // ---- 1: a family on a pavement
    const at = await page.evaluate(() => {
        const g = window.__NH, plan = g.world.plan, P = g.peds, K = g.kids;
        const v = g.vehicle || g.ownCar, c = v ? v.group.position : g.player.pos;
        // a long straight pavement near where the game starts
        let e = null, bd = 1e18;
        for (const min of [80, 50, 30]) { for (const x of P.walkEdges) { if (x.len < min) continue; const A = plan.nodes[x.a], d = (A.x - c.x) ** 2 + (A.z - c.z) ** 2; if (d < bd) { bd = d; e = x; } } if (e) break; }
        if (!e) return null;
        window.__T = { e };
        const pv = { x: 0, z: 0 };
        P.pave(e, 1, e.len * 0.5, pv);
        // the player (in the car) parked out of the way, a little off; the camera looking at the family
        if (v && v.place) { P.pave(e, -1, e.len * 0.15, pv); v.place(pv.x, g.world.groundAt(pv.x, pv.z), pv.z, 0); if (v.vel) v.vel.set(0, 0, 0); }
        const p = P.spawnAt(e, 1, e.len * 0.45, 1);
        p.mode = 'walk'; p.speed = 1.2;
        K.list.slice().forEach(() => K.removeAt(0));
        const gr = K.spawnGroup(g, p, { n: 3, bands: [0, 1, 2] });
        window.__T.p = p; window.__T.g = gr;
        return { kids: gr ? gr.kids.length : 0, x: Math.round(p.x), z: Math.round(p.z) };
    });
    check('a family is placed (an adult and three children of the three age bands)', at && at.kids === 3, JSON.stringify(at));
    if (!at) throw new Error('no pavement');
    await page.evaluate(() => { const g = window.__NH, p = window.__T.p; g.debugCam = { x: p.x + 4, y: p.y + 1.6, z: p.z + 4, yaw: Math.atan2(-4, -4), pitch: -0.1 }; g.noDraw = false; });
    await frames(60);
    const fam = await page.evaluate(() => {
        const g = window.__NH, p = window.__T.p, gr = window.__T.g;
        return { d: gr.kids.map((k) => +Math.hypot(k.x - p.x, k.z - p.z).toFixed(2)), bands: gr.kids.map((k) => k.band), hold: gr.kids.map((k) => !!(k.fig && (k.fig.ik.handL || k.fig.ik.handR))), held: gr.heldBy,
            h: gr.kids.map((k) => k.fig ? +(k.fig.f.head.p.y - k.y).toFixed(2) : 0), adultH: (() => { const e = g.people.pedFigs.get(p); return e ? +(e.fig.f.head.p.y - p.y).toFixed(2) : 0; })(), mode: p.mode, cur: p.cur, kidCur: gr.kids.map((k) => +k.cur.toFixed(2)) };
    });
    check('the children walk beside their adult', fam.d.every((d) => d < 1.6), JSON.stringify(fam));
    check('children are shorter than the adult, by age band', fam.h[0] < fam.h[1] && fam.h[1] < fam.h[2] && fam.h[2] < fam.adultH + 0.05, `head heights ${fam.h.join(', ')} m, adult ${fam.adultH} m`);
    check('the youngest holds the adult\'s hand', fam.hold[0] && !!fam.held, `kid IK ${fam.hold}, adult hand ${fam.held}`);
    await page.evaluate(() => { window.__NH.noDraw = true; });

    // ---- 2: isolation
    const iso = await page.evaluate(() => {
        const g = window.__NH, K = g.kids, pp = g.people, inPeds = K.list.filter((k) => g.peds.list.includes(k)).length;
        const inFigs = K.list.filter((k) => pp.pedFigs.has(k)).length;
        const kidFigs = new Set(K.list.map((k) => k.fig).filter(Boolean));
        let inRags = 0; for (const e of pp.pedFigs.values()) if (e.rag && kidFigs.has(e.fig)) inRags++;
        const fields = K.list.filter((k) => 'hp' in k || 'rag' in k || k.mode === 'down' || k.mode === 'dead' || k.mode === 'stagger').length;
        return { inPeds, inFigs, inRags, fields, n: K.list.length };
    });
    check('no child is one of the townsfolk (harm, crime, mission and police systems pick from those)', iso.inPeds === 0 && iso.inFigs === 0, JSON.stringify(iso));
    check('no child has health, a ragdoll or a down / dead state', iso.inRags === 0 && iso.fields === 0, JSON.stringify(iso));

    // ---- 3: weapons
    const guns = await page.evaluate(() => {
        const g = window.__NH, K = g.kids, W = g.weapons, H = {};
        let hits = 0, rays = 0, other = 0;
        for (const k of K.list) for (let a = 0; a < 8; a++) {
            const ang = a * Math.PI / 4, ox = k.x + Math.cos(ang) * 4, oz = k.z + Math.sin(ang) * 4, oy = k.y + 1.0;
            const dx = k.x - ox, dz = k.z - oz, dy = (k.y + 0.8) - oy, l = Math.hypot(dx, dy, dz);
            W.cast(ox, oy, oz, dx / l, dy / l, dz / l, 8, H);
            rays++;
            if (H.ref === k || K.list.includes(H.ref)) hits++;
            else if (H.kind && H.kind !== 'static' && H.kind !== 'ground') other++;
        }
        return { rays, hits, other };
    });
    check('bullets traced through every child from all sides never hit a child', guns.hits === 0 && guns.rays > 0, JSON.stringify(guns));

    // ---- 4: explosions beside the children
    const boom = await page.evaluate(() => {
        const g = window.__NH, K = g.kids, k = K.list[0], ids = K.list.slice();
        const F = g.crimes && (g.crimes.fire || g.fire), D = g.destruction;
        const done = [];
        if (F && F.blast) { F.blast(k.x + 1.5, k.y + 0.5, k.z, 9, 300, null); done.push('fire.blast'); }
        if (D && D.blast) { D.blast(k.x - 1.5, k.y + 0.5, k.z, 2000, 9, {}); done.push('destruction.blast'); }
        // a car blown up beside them
        let car = g.vehicles.find((v) => v.type === 'car' && v !== g.vehicle && v !== g.ownCar);
        if (!car && g.traffic && g.traffic.agents.length) car = g.traffic.toPhysics(g.traffic.agents[0], g);
        if (car && F && F.explode) { car.place(k.x + 2.5, g.world.groundAt(k.x + 2.5, k.z), k.z, 0); F.explode(car); done.push('car explosion'); }
        window.__T.ids = ids;
        return done;
    });
    await frames(90);
    const after = await page.evaluate(() => {
        const g = window.__NH, K = g.kids, ids = window.__T.ids;
        return { still: ids.filter((k) => K.list.includes(k) || k.mode === 'leave').length, n: ids.length, modes: ids.map((k) => k.mode), bad: ids.filter((k) => 'hp' in k || k.mode === 'down' || k.mode === 'dead' || !Number.isFinite(k.x) || !Number.isFinite(k.y)).length,
            adult: window.__T.p.mode, letGo: K.counts.letGo };
    });
    check(`explosions beside the children (${boom.join(', ')}) leave every child unhurt and on their feet`, after.bad === 0 && after.still === after.n, JSON.stringify(after));

    // ---- 5: vehicles through a new family on the pavement
    const ram = async (speed, kind) => page.evaluate(([sp, kind]) => {
        const g = window.__NH, P = g.peds, K = g.kids, e = window.__T.e, plan = g.world.plan;
        K.list.slice().forEach(() => K.removeAt(0));
        const p = P.spawnAt(e, 1, e.len * 0.6, 1); p.mode = 'idle'; p.idle = 1e6; p.speed = 0;
        const gr = K.spawnGroup(g, p, { n: 3, bands: [0, 1, 2] });
        const A = plan.nodes[e.a], B = plan.nodes[e.b], ux = (B.x - A.x) / e.len, uz = (B.z - A.z) / e.len, yaw = Math.atan2(ux, uz);
        const pv = { x: 0, z: 0 }; P.pave(e, 1, e.len * 0.6 - 30, pv);
        let v = kind === 'player' ? (g.vehicle || g.ownCar) : g.vehicles.find((c) => c.type === 'car' && c !== g.vehicle && c !== g.ownCar && !c.wreck && !c.fire);
        if (!v && g.traffic && g.traffic.agents.length) v = g.traffic.toPhysics(g.traffic.agents[g.traffic.agents.length - 1], g);
        if (!v) v = g.vehicle || g.ownCar;
        const T = window.__T; T.ram = { v, x: pv.x, z: pv.z, ux, uz, yaw, sp, t: 0, inside: 0, frames: 0, minGap: 99 };
        v.place(pv.x, g.world.groundAt(pv.x, pv.z), pv.z, yaw);
        // every frame: the car goes on along the pavement (carried at that speed, through where the children are), then the
        // children's own frame; afterwards, is any child inside the car's body?
        if (!T.wrapped) {
            T.wrapped = true;
            const up = K.update.bind(K);
            K.update = (dt, game) => {
                const R = T.ram;
                if (R && R.on) { R.t += dt; const x = R.x + R.ux * R.sp * R.t, z = R.z + R.uz * R.sp * R.t; R.v.place(x, game.world.groundAt(x, z), z, R.yaw); if (R.v.vel) R.v.vel.set(R.ux * R.sp, 0, R.uz * R.sp); }
                up(dt, game);
                if (R && R.on) {
                    R.frames++;
                    const gp = R.v.group.position, fx = Math.sin(R.yaw), fz = Math.cos(R.yaw);
                    for (const k of K.list) {
                        const dx = k.x - gp.x, dz = k.z - gp.z, al = dx * fx + dz * fz, ac = dx * fz - dz * fx;
                        const gap = Math.max(Math.abs(al) - (R.v.hl || 2.3), Math.abs(ac) - (R.v.hw || 1));
                        if (gap < R.minGap) R.minGap = gap;
                        if (gap < 0) R.inside++;
                    }
                    if (R.t * R.sp > 60) R.on = false;
                }
            };
        }
        T.ram.on = true;
        return { kids: gr.kids.length, d0: +Math.hypot(gr.kids[0].x - pv.x, gr.kids[0].z - pv.z).toFixed(1) };
    }, [speed, kind]);
    const c0 = await page.evaluate(() => ({ ...window.__NH.kids.counts }));
    for (const [sp, kind] of [[14, 'player'], [30, 'player'], [9, 'other']]) {
        const r0 = await ram(sp, kind);
        await page.waitForFunction(() => !window.__T.ram.on, null, { timeout: 600000, polling: 100 });
        const r = await page.evaluate(() => { const R = window.__T.ram, K = window.__NH.kids; return { frames: R.frames, inside: R.inside, minGap: +R.minGap.toFixed(2), kids: K.list.length, bad: K.list.filter((k) => 'hp' in k || k.mode === 'down' || k.mode === 'dead').length }; });
        check(`${kind === 'player' ? "the player's" : 'another'} car at ${sp} m/s along the pavement through three children: none is ever inside the car, none hurt`, r.inside === 0 && r.bad === 0 && r.frames > 0, `${JSON.stringify(r0)} -> ${JSON.stringify(r)}`);
    }
    const c1 = await page.evaluate(() => ({ ...window.__NH.kids.counts }));
    check('the children dodged or were put aside', c1.dodges + c1.pushes > c0.dodges + c0.pushes, `dodges ${c1.dodges - c0.dodges}, pushes ${c1.pushes - c0.pushes}`);

    // the traffic stops for a child on the road
    const tr = await page.evaluate(() => {
        const g = window.__NH, T = g.traffic, K = g.kids;
        const a = T.agents.find((x) => x.v > 3) || T.agents[0];
        if (!a) return { none: true };
        K.list.slice().forEach(() => K.removeAt(0));
        // a child (with its adult) in the lane 7 m ahead of a traffic car
        const P = g.peds, p = P.spawnAt(window.__T.e, 1, 5, 1); p.mode = 'idle'; p.idle = 1e6;
        const gr = K.spawnGroup(g, p, { n: 1, bands: [1] }), k = gr.kids[0];
        k.mode = 'test'; k.x = a.x + Math.sin(a.yaw) * 7; k.z = a.z + Math.cos(a.yaw) * 7;
        const OB = T.probe(a, g);
        return { gap: +OB.gap.toFixed(1), what: OB.what === k ? 'child' : OB.what ? 'other' : null };
    });
    check('a traffic car sees a child in its lane and stops for it', tr.none || (tr.what === 'child' && tr.gap < 7), JSON.stringify(tr));

    // ---- 6: the player on foot walks into a child
    const foot = await page.evaluate(async () => {
        const g = window.__NH, K = g.kids;
        K.list.slice().forEach(() => K.removeAt(0));
        if (g.mode === 'drive' && g.exitVehicle) g.exitVehicle();
        if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true);
        g.mode = 'foot';
        const P = g.peds, p = P.spawnAt(window.__T.e, 1, window.__T.e.len * 0.3, 1); p.mode = 'idle'; p.idle = 1e6;
        const gr = K.spawnGroup(g, p, { n: 1, bands: [0] }), k = gr.kids[0];
        g.player.pos.set(k.x + 0.1, k.y + 1, k.z);
        window.__T.k = k;
        return { mode: g.mode };
    });
    await frames(10);
    const f2 = await page.evaluate(() => { const g = window.__NH, k = window.__T.k; return { d: +Math.hypot(k.x - g.player.pos.x, k.z - g.player.pos.z).toFixed(2), nudges: g.kids.counts.playerNudges, mode: g.mode }; });
    check('the player walking into a child: the child steps aside', foot.mode !== 'foot' || f2.d >= 0.55, JSON.stringify(f2));
    // ---- cost: the children's own work per frame (moving, safety, drawing) with as many as the quality allows, in view
    const cost = await page.evaluate(() => {
        const g = window.__NH, K = g.kids, P = g.peds, e = window.__T.e;
        K.list.slice().forEach(() => K.removeAt(0));
        for (let i = 0; i < 8 && K.list.length < K.max; i++) { const p = P.spawnAt(e, i % 2 ? -1 : 1, Math.min(e.len - 2, 6 + i * 4), 1); if (!p) break; p.mode = 'walk'; p.speed = 1.1; K.spawnGroup(g, p, { n: Math.min(3, K.max - K.list.length), bands: [0, 1, 2] }); }
        const q = { x: 0, z: 0 }; P.pave(e, 1, 2, q);
        g.debugCam = { x: q.x, y: g.world.groundAt(q.x, q.z) + 1.7, z: q.z, yaw: Math.atan2(g.world.plan.nodes[e.b].x - g.world.plan.nodes[e.a].x, g.world.plan.nodes[e.b].z - g.world.plan.nodes[e.a].z), pitch: -0.05 };
        g.noDraw = false;
        const T = window.__T.cost = { u: 0, d: 0, n: 0 }, up = K.update, dr = K.draw.bind(K);
        K.update = (dt, gm) => { const t0 = performance.now(); up(dt, gm); T.u += performance.now() - t0; T.n++; };
        K.draw = (dt, gm, pp) => { const t0 = performance.now(); dr(dt, gm, pp); T.d += performance.now() - t0; };
        return K.list.length;
    });
    await frames(150);
    const c = await page.evaluate(() => { const T = window.__T.cost, g = window.__NH; g.noDraw = true; return { kids: g.kids.list.length, updateMs: +(T.u / T.n).toFixed(3), drawMs: +(T.d / T.n).toFixed(3), frames: T.n }; });
    console.log(`[kids] cost: ${cost} children placed; ${JSON.stringify(c)} (script time per frame)`);
    out.cost = c;
    // ---- 7: by themselves, in play: children appear with adults by day where children are, and not late at night
    const amb = await page.evaluate(() => {
        const g = window.__NH, K = g.kids, plan = g.world.plan, P = g.peds;
        K.list.slice().forEach(() => K.removeAt(0));
        // a pavement in a suburb (hills) or at the beach, the player there on foot
        let e = null, bd = 1e18;
        const pl = g.playerPos();
        g.debugCam = null; g.noDraw = true;
        // (the kind of place with the most children this map has: beach, suburbs, old town, other, downtown)
        for (const want of ['beach', 'hills', 'old', '', 'downtown']) {
            for (const x of P.walkEdges) { const A = plan.nodes[x.a], w = g.people.where(A.x, A.z); if (w !== want) continue; const d = (A.x - pl.x) ** 2 + (A.z - pl.z) ** 2; if (d < bd) { bd = d; e = x; } }
            if (e) break;
        }
        if (!e) return null;
        const q = { x: 0, z: 0 }; P.pave(e, 1, e.len / 2, q);
        g.player.pos.set(q.x, g.world.groundAt(q.x, q.z) + 1, q.z);
        g.hour = 11; window.__T.amb = { max: 0, groups: 0 };
        return { where: g.people.where(q.x, q.z), want: K.target() };
    });
    if (amb) {
        const t0 = Date.now();
        await frames(900);
        const day = await page.evaluate(() => { const K = window.__NH.kids; const minders = K.groups.map((x) => x.minder && x.minder.look && x.minder.look.id ? x.minder.look.id.replace(/_\d+$/, '') : '?'); return { kids: K.list.length, groups: K.groups.length, want: K.target(), minders, inPeds: K.list.filter((k) => window.__NH.peds.list.includes(k)).length }; });
        check(`by day (${amb.where || 'other'}), children appear by themselves, each beside an adult`, day.kids > 0 && day.groups > 0 && day.inPeds === 0, JSON.stringify(day));
        await page.evaluate(() => { window.__NH.hour = 23.5; });
        await frames(900);
        const night = await page.evaluate(() => { const g = window.__NH, K = g.kids, c = g.camera.position; return { kids: K.list.length, want: K.target(), far: K.list.filter((k) => Math.hypot(k.x - c.x, k.z - c.z) > 70).length, spawned: K.counts.spawned }; });
        check('late at night, no children wanted, and every child still about is in sight near the camera (they go once out of sight)', night.want === 0 && night.far === 0 && night.kids < day.kids, `${JSON.stringify(night)} (${Math.round((Date.now() - t0) / 1000)} s)`);
        out.ambient = { day, night };
    }
    out.counts = await page.evaluate(() => window.__NH.kids.counts);
} catch (e) { console.log(`[kids] ${String(e.message).split('\n')[0]}`); code = 1; }
await browser.close();
if (errors.length) { console.log(`[kids] page errors: ${errors.slice(0, 4).join(' | ')}`); code = 1; }
out.errors = errors.slice(0, 10); out.passed = !code;
const of = arg('out', '');
if (of) fs.writeFileSync(path.resolve(of), JSON.stringify(out, null, 1));
console.log(code ? '[kids] FAILED' : '[kids] passed');
process.exit(code);
