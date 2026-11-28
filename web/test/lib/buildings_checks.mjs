// The checks for buildings that can be entered and destroyed, the car dealers and the
// walk-in gun store. Used by web/test/buildings.mjs (on its own, quick) and by
// web/test/smoke.mjs (with everything else). The game must be running, on foot or in
// the car, with nothing saved that matters: the checks move the player about.
//
//   await buildingChecks(page, { waitFrames, shot, log, check })

import { installHelpers } from './play.mjs';

const W = { timeout: 45000 };

export async function buildingChecks(page, h) {
    const { waitFrames, log, check } = h;
    const ev = (fn, a) => page.evaluate(fn, a);
    // h.parts: only these (walk, doors, portal, memory, dealer, gun, window, car, collapse, misc); h.fast: frames
    // are not drawn (game.noDraw) except for a picture and where the renderer's own numbers are checked
    const want = (name) => !h.parts || h.parts.includes(name);
    const draw = async (on) => { if (h.fast) { await ev((on) => { window.__NH.noDraw = !on; }, on); if (on) await waitFrames(2); } };
    const shot = async (name) => { if (!h.shot) return; await draw(true); await h.shot(name); await draw(false); };
    await installHelpers(page);
    if (h.fast) await ev(() => { window.__NH.noDraw = true; });
    await ev(() => {
        const g = window.__NH;
        if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); }
        g.input.wantLock = false; g.input.clearButtons();
        g.hour = 13; g.world.weather.setting = 'clear'; g.world.weather.set('clear', true);
        g.police.wanted = 0; g.money = 90000; g.loadouts[0].health = 100;
        g.rig.mode = 0;
        g.interiors.perf.max = 0; g.interiors.perf.step = 0; g.destruction.perf.max = 0;
    });
    // the map's buildings are taken in a few at a time: wait until they all are, and the places are found (on a map
    // built as the player goes, a dealer whose building is not there yet is a spot chosen from the lots: places.lotDealers)
    await page.waitForFunction(() => { const g = window.__NH; return g.interiors.reg.ready && g.places.of('dealer').length >= 1 && new Set([...g.places.of('dealer').map((p) => p.dealer), ...(g.places.lotDealers || []).map((d) => d.kind)]).size >= 3 && g.places.of('gunstore').length >= 1; }, null, W).catch(() => {});
    const places = await ev(() => { const g = window.__NH; return { n: g.interiors.reg.byId.size, dealers: [...new Set([...g.places.of('dealer').map((p) => p.dealer), ...(g.places.lotDealers || []).map((d) => d.kind)])], built: g.places.of('dealer').length, guns: g.places.of('gunstore').length, blips: g.blips().filter((b) => b.cat === 'dealer' && /car dealer/.test(b.kind || '') && b.label).length, legend: g.blips().some((b) => b.cat === 'gunshop'), home: g.progress.home, pumps: g.explosives.pumps.length }; });
    log(`buildings: ${places.n} known, dealers ${places.dealers.join(', ')}, gun stores ${places.guns}, fuel pumps ${places.pumps}`);
    check(places.n > 100, `the buildings were not taken in (${places.n})`);
    check(places.dealers.includes('economy') && places.dealers.includes('premium') && places.dealers.includes('trucks'), `there are not three kinds of car dealer (${places.dealers})`);
    check(places.blips >= 3 && places.legend, `the dealers and gun stores are not on the map (${JSON.stringify(places)})`);

    if (want('walk')) {
    // ---------------------------------------------------------------- walking in
    // a building near the player: walk up to its door and through it
    const b1 = await ev(() => {
        const g = window.__NH;
        const inf = T.find((i) => !i.special && i.storeys >= 3 && i.storeys <= 12 && i.w > 12 && i.d > 12 && i.doors[0].kind !== 'roller' && Math.abs(i.ground - g.world.plan.heightAt(i.doors[0].x + i.doors[0].nx * 3, i.doors[0].z + i.doors[0].nz * 3)) < 0.3, 500);
        if (!inf) return null;
        const d = inf.doors[0];
        T.foot(d.x + d.nx * 3.2, d.z + d.nz * 3.2, Math.atan2(-d.nx, -d.nz));
        return { id: inf.id, cls: inf.cls, use: inf.use, storeys: inf.storeys };
    });
    check(!!b1, 'no building to walk into was found near the start');
    if (b1) {
        await page.waitForFunction((id) => { const o = window.__NH.interiors.open.get(id); return o && o.shown && !o.job; }, b1.id, W).catch(() => {});
        // (some front doors are locked: this one is opened for the walk; locks have their own check below)
        await ev((id) => { const d = window.__NH.interiors.doorsOf(id)[0]; if (d && d.locked) d.set({ locked: false }); }, b1.id);
        const opened = await ev((id) => { const g = window.__NH, I = g.interiors, o = I.open.get(id); return o ? { shown: o.shown, floors: [...o.floors.keys()], items: o.floors.get(0) ? o.floors.get(0).items.length : 0, hidden: I.isHidden(o.B.parts[0].b) ? 1 : 0, solid: o.B.parts[0].col ? o.B.parts[0].col.alive : null, cols: o.cols.length, longestUpdateMs: +I.perf.max.toFixed(2), longestStep: `${I.perf.step.toFixed(2)} ms (${I.perf.stepName})` } : null; }, b1.id);
        log(`walking up to building ${b1.id} (${b1.cls}, ground floor: ${b1.use}, ${b1.storeys} storeys): ${JSON.stringify(opened)}`);
        check(opened && opened.shown && opened.items > 3 && opened.hidden === 1 && opened.solid === false && opened.cols > 4, `a building did not open when the player came near (${JSON.stringify(opened)})`);
        await shot('b_door');
        await page.keyboard.down('KeyW');
        await page.waitForFunction((id) => { const g = window.__NH, I = g.interiors, d = I.info(id).doors[0]; return I.inside && I.inside.o.id === id && (g.player.pos.x - d.x) * -d.nx + (g.player.pos.z - d.z) * -d.nz > 1.5; }, b1.id, W).catch(() => {});
        await page.keyboard.up('KeyW');
        const inside = await ev((id) => { const g = window.__NH, I = g.interiors; const d = I.info(id).doors[0], o = I.open.get(id); return { inside: !!(I.inside && I.inside.o.id === id), s: I.inside && I.inside.s, depth: +((g.player.pos.x - d.x) * -d.nx + (g.player.pos.z - d.z) * -d.nz).toFixed(2), doorOpened: o.B.doors[0].open > 0 || o.B.doors[0].want > 0, y: +(g.player.pos.y - I.info(id).ground).toFixed(2), cur: I.current() && I.current().use, stats: T.stats() }; }, b1.id);
        log(`walked in: ${JSON.stringify(inside)}`);
        check(inside.inside && inside.s === 0 && inside.depth > 1.5 && Math.abs(inside.y) < 0.2, `the player did not walk through the door into the building (${JSON.stringify(inside)})`);
        await shot('b_inside');

        // ------------------------------------------------------------ up the stairs
        const st = await ev((id) => {
            const g = window.__NH, I = g.interiors, o = I.open.get(id), B = o.B, c = B.core;
            if (!c) return null;
            // at the foot of the first flight (lane 0, its low end), facing along it
            const L = c.lanes[0];
            const x = c.alongX ? c.x0 - 0.7 : (L.x0 + L.x1) / 2, z = c.alongX ? (L.z0 + L.z1) / 2 : c.z0 - 0.7;
            g.player.place(x, B.storeys[0].floor + 0.02, z, c.alongX ? Math.PI / 2 : 0);
            g.rig.yaw = c.alongX ? Math.PI / 2 : 0;
            return { run: c.run, f1: B.storeys[1].floor, lift: c.lift, roof: B.roofStair };
        }, b1.id);
        check(!!st, 'the building has no stairs');
        if (st) {
            await waitFrames(1);
            await page.keyboard.down('KeyW');
            await page.waitForFunction((f1) => window.__NH.player.pos.y > f1 - 0.05 && window.__NH.player.onGround, st.f1, W).catch(() => {});
            await page.keyboard.up('KeyW');
            await page.waitForFunction((id) => { const o = window.__NH.interiors.open.get(id); return o && !o.job && o.floors.has(1); }, b1.id, W).catch(() => {});
            const up = await ev((id) => { const g = window.__NH, I = g.interiors, o = I.open.get(id); return { y: +g.player.pos.y.toFixed(2), s: I.inside && I.inside.s, onGround: g.player.onGround, floors: [...o.floors.keys()].sort(), use: I.current() && I.current().use }; }, b1.id);
            log(`up the stairs: floor 1 is at ${st.f1.toFixed(2)}, the player at ${JSON.stringify(up)}`);
            check(Math.abs(up.y - st.f1) < 0.25 && up.s === 1 && up.floors.includes(1), `the stairs did not take the player to the first floor (${JSON.stringify(up)}, floor at ${st.f1})`);
            await shot('b_upstairs');
            // the lift, where there is one: to the top floor
            if (st.lift) {
                const lift = await ev((id) => { const g = window.__NH, I = g.interiors, o = I.open.get(id); const top = o.B.storeys.length - 1; I.toStorey(o, top); I.flush(o); return { top, f: o.B.storeys[top].floor }; }, b1.id);
                await waitFrames(2);
                const at = await ev((id) => { const g = window.__NH, I = g.interiors, o = I.open.get(id); return { s: I.inside && I.inside.s, y: +g.player.pos.y.toFixed(2), floors: [...o.floors.keys()].sort((a, b) => a - b), stats: T.stats() }; }, b1.id);
                log(`lift to floor ${lift.top}: ${JSON.stringify(at)}`);
                check(at.s === lift.top && Math.abs(at.y - lift.f) < 0.3 && at.floors.includes(lift.top), `the lift did not take the player to the top floor (${JSON.stringify(at)})`);
            }
        }
        // things to do: a light switch, a seat, a fridge
        const acts = await ev((id) => {
            const g = window.__NH, I = g.interiors, o = I.open.get(id), s = I.inside ? I.inside.s : 0, F = o.floors.get(s), H = I.handlers;
            const out = { uses: F ? F.uses.map((u) => u.use) : [] };
            if (!F) return out;
            const sw = F.uses.find((u) => u.use === 'switch'), seat = F.uses.find((u) => u.use === 'sit'), fr = F.uses.find((u) => u.use === 'fridge');
            if (sw) { const a = I.lampOf(o, s); H.switch.use(sw, o); I.lamps(); out.lamp = [a, I.lampOf(o, s)]; H.switch.use(sw, o); }
            if (seat) { H.sit.use(seat, o); out.sitting = !!g.player.sitting; }
            if (fr) { H.fridge.use(fr, o); out.fridge = fr.t; }
            return out;
        }, b1.id);
        await waitFrames(2);
        const sat = await ev(() => { const g = window.__NH, sp = g.interiors.interact.seat; return { sitting: !!g.player.sitting, at: sp ? +Math.hypot(g.player.pos.x - sp.x, g.player.pos.z - sp.z).toFixed(2) : -1, hint: document.getElementById('hint').textContent }; });
        log(`things to do on this floor: ${[...new Set(acts.uses)].join(', ')}; lamp ${JSON.stringify(acts.lamp)}, sitting ${JSON.stringify(sat)}, fridge ${acts.fridge}`);
        check(!acts.lamp || acts.lamp[0] !== acts.lamp[1], 'the light switch does not switch the lights');
        check(acts.sitting === undefined || (sat.sitting && sat.at < 0.1), `sitting down does not seat the player (${JSON.stringify(sat)})`);
        check(acts.fridge === undefined || acts.fridge === 'fridgeopen', 'the fridge does not open');
        await shot('b_sitting');
        await ev(() => window.__NH.interiors.interact.stand());
    }

    }
    if (want('doors')) {
    // ---------------------------------------------------------------- doors, shop windows, what is drawn
    const doors = await ev(() => {
        const g = window.__NH, I = g.interiors, P = g.player.pos;
        const out = {};
        // a shop a little way off, opened for the purpose
        const inf = T.find((i) => !i.special && i.doors[0].kind === 'shopdoor' && !g.destruction.states.has(i.id) && I.reg.dist(i.id, P.x, P.z) > 20, 900);
        if (!inf) return null;
        const o = I.ensure(inf.id, true); I.flush(o);
        const d0 = inf.doors[0], bd = o.B.doors[0];
        g.player.place(d0.x + d0.nx * 1.0, inf.ground, d0.z + d0.nz * 1.0, Math.atan2(-d0.nx, -d0.nz));
        g.rig.yaw = Math.atan2(-d0.nx, -d0.nz);
        const list = I.doorsOf(inf.id), d = list[0];
        out.n = list.length; out.inner = list.filter((x) => x.interior).length;
        d.set({ locked: true, open: 0 });
        out.locked = d.locked; out.col = bd.col.alive;
        I.doors(0.1, g, g.player.pos);
        out.staysShut = bd.want === 0;
        // picking it: the pick is stopped over the bright part three times
        I.handlers.lock.use(bd, o);
        out.panel = g.state;
        const pk = I.interact.picking;
        for (let k = 0; k < 3 && g.state === 'modal'; k++) { for (let i = 0; i < 4000 && Math.abs(pk.pos - pk.zone) > 0.04; i++) g.modal.cfg.update(0.004); pk.tryPin(); }
        out.picked = { state: g.state, locked: d.locked, open: d.open, pins: pk.pins };
        if (g.state === 'modal') g.panel.close();
        // locked again and kicked in, then broken
        d.set({ locked: true, open: 0 });
        out.kick = d.kick(true); out.afterKick = { locked: d.locked, want: bd.want };
        d.set({ broken: true });
        out.broken = d.broken;
        // a kick at the shop window beside the door: the glass goes and the way is open
        const cell = o.B.lay.parts[0].faces[bd.f].rows[0].cells[bd.cell];
        const pane = cell.ops.filter((q) => q.kind === 'shopwin').sort((a, b) => (b.a1 - b.a0) - (a.a1 - a.a0))[0];
        if (pane) {
            const off = (pane.a0 + pane.a1) / 2 - (bd.a0 + bd.a1) / 2;
            g.player.place(d0.x + bd.tx * off + d0.nx * 0.75, inf.ground, d0.z + bd.tz * off + d0.nz * 0.75, Math.atan2(-d0.nx, -d0.nz));
            out.kickGlass = I.kick(g.player.pos.x, g.player.pos.y, g.player.pos.z, Math.atan2(-d0.nx, -d0.nz));
            out.paneW = +(pane.a1 - pane.a0).toFixed(2);
        }
        out.state = g.destruction.stateOf(inf.id);
        out.id = inf.id; out.nx = d0.nx; out.nz = d0.nz; out.dx = d0.x; out.dz = d0.z;
        g.police.wanted = 0;
        return out;
    });
    check(!!doors, 'no shop to try the doors of was found');
    if (doors) {
        await page.waitForFunction((id) => { const o = window.__NH.interiors.open.get(id); return o && !o.job; }, doors.id, W).catch(() => {});
        // through the broken window on foot
        await page.keyboard.down('KeyW');
        await page.waitForFunction((f) => { const g = window.__NH, p = g.player.pos; return (p.x - f.dx) * -f.nx + (p.z - f.dz) * -f.nz > 1.2; }, doors, W).catch(() => {});
        await page.keyboard.up('KeyW');
        const walked = await ev((f) => { const g = window.__NH, p = g.player.pos; return { depth: +((p.x - f.dx) * -f.nx + (p.z - f.dz) * -f.nz).toFixed(2), inside: !!g.interiors.inside }; }, doors);
        log(`doors: ${JSON.stringify(doors)}; through the smashed window on foot: ${JSON.stringify(walked)}`);
        check(doors.locked && doors.col && doors.staysShut, `a locked door does not stay shut (${JSON.stringify(doors)})`);
        check(doors.panel === 'modal' && doors.picked.state === 'playing' && !doors.picked.locked && doors.picked.open > 0, `picking a lock does not open the door (${JSON.stringify(doors.picked)})`);
        check(doors.kick && !doors.afterKick.locked && doors.afterKick.want === 1 && doors.broken, `kicking and breaking a door do not work through doorsOf() (${JSON.stringify(doors)})`);
        check(doors.kickGlass === 'glass' && doors.state.panesBroken >= 1 && walked.depth > 1.2 && walked.inside, `a smashed shop window is not a way into the shop (${JSON.stringify(walked)}, ${doors.kickGlass})`);
        await shot('b_shopwindow');
    }
    }
    if (want('portal')) {
    // only the rooms that can be seen are drawn: a large office floor, with and without
    const portal = await ev(() => {
        const g = window.__NH, I = g.interiors;
        const inf = T.find((i) => !i.special && i.cls === 'offices' && i.storeys >= 6 && i.w * i.d > 500, 2500);
        if (!inf) return null;
        const o = I.ensure(inf.id, true); I.flush(o);
        I.toStorey(o, 3); I.flush(o);
        const F = o.floors.get(3);
        // in the middle of the biggest room
        const r = F.plan.rooms.slice().sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))[0];
        g.player.place((r.x0 + r.x1) / 2, o.B.storeys[3].floor + 0.02, (r.z0 + r.z1) / 2, 0);
        g.rig.yaw = 0; g.rig.pitch = -0.1;
        return { id: inf.id, rooms: F.plan.rooms.length, items: F.items.length, w: inf.w, d: inf.d };
    });
    if (portal) {
        await draw(true);
        await waitFrames(4);
        const on = await ev((id) => { const g = window.__NH, I = g.interiors, F = I.open.get(id).floors.get(3); return { draws: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, props: I.props.count, rooms: Array.from(F.vis).reduce((a, b) => a + b, 0) }; }, portal.id);
        if (h.shot) await h.shot('b_office');
        await ev(() => { window.__NH.interiors.portals = false; });
        await waitFrames(4);
        const off = await ev((id) => { const g = window.__NH, I = g.interiors, F = I.open.get(id).floors.get(3); const out = { draws: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, props: I.props.count, rooms: Array.from(F.vis).reduce((a, b) => a + b, 0) }; I.portals = true; return out; }, portal.id);
        log(`an office floor of ${portal.w.toFixed(0)} x ${portal.d.toFixed(0)} m with ${portal.rooms} rooms and ${portal.items} things: seen through doorways ${JSON.stringify(on)}; everything drawn ${JSON.stringify(off)}`);
        await draw(false);
        check(on.rooms >= 1 && on.rooms < off.rooms && on.props < off.props && on.draws <= off.draws, `rooms that cannot be seen are still drawn (${JSON.stringify(on)} against ${JSON.stringify(off)})`);
    }
    }
    if (want('memory')) {
    // ten buildings visited and left: nothing of them stays in memory
    const mem0 = await ev(() => {
        const g = window.__NH, I = g.interiors, P = g.player.pos;
        g.police.wanted = 0;
        return I.reg.near(P.x, P.z, 260, []).filter((id) => !I.reg.special.has(id) && !g.destruction.states.has(id)).slice(0, 10);
    });
    // (before and after, the player is held high in the air: every building closes by itself, but for one that was
    // damaged earlier in the test: that one stays drawn as it now is while it is in sight)
    const away = async () => {
        for (let k = 0; k < 40; k++) { if (await ev(() => { const g = window.__NH; g.player.pos.y = 900; g.player.vel.set(0, 0, 0); return g.interiors.list.every((o) => !o.near && o.D); })) break; await waitFrames(2); }
        await ev(() => { const g = window.__NH; g.player.pos.y = 900; g.player.vel.set(0, 0, 0); g.interiors.trim(); });
        await waitFrames(2);
        return ev(() => { const g = window.__NH, m = g.renderer.info.memory; let mine = 0; g.scene.traverse((o) => { if (o.geometry && /^(interior|destruction|places|dealer)/.test(o.name || '')) mine++; }); return { geometries: m.geometries, mine, textures: m.textures, colliders: g.world.colliders.list.filter((c) => !c.removed && (c.inner !== undefined || c.bld !== undefined || c.furniture)).length, actors: g.interiors.actors, open: g.interiors.list.filter((o) => o.near || !o.D).length, made: g.interiors.mem.made + g.interiors.props.made, freed: g.interiors.mem.freed + g.interiors.props.freed }; });
    };
    await draw(true);
    const visit = async () => {
        let most = 0;
        for (const id of mem0) {
            await ev((id) => { T.atDoor(id, 2.5); }, id);
            await page.waitForFunction((id) => { const o = window.__NH.interiors.open.get(id); return o && o.shown && !o.job; }, id, W).catch(() => {});
            await waitFrames(2);
            most = Math.max(most, await ev(() => window.__NH.renderer.info.memory.geometries));
        }
        return most;
    };
    // (a first round so that what the rest of the game keeps of a street it has seen, the bodies of the cars
    // parked there for one, is there already: the round that is measured is the second)
    const memFresh = await away();
    await visit();
    const memBefore = await away();
    const peak = await visit();
    const memAfter = await away();
    log(`ten buildings walked up to and left: renderer.info.memory at first ${JSON.stringify(memFresh)}; before the measured round ${JSON.stringify(memBefore)}, most geometries while buildings were open ${peak}, after ${JSON.stringify(memAfter)}`);
    // (what the buildings made they gave back: every geometry (made = freed, and the meshes of the buildings in the
    // scene are back at their number), collider and figure. The renderer's own count is printed but not checked: it
    // also holds what the rest of the game keeps of the streets it has seen (bodies of cars that drove past, the
    // world's near detail: measured, the growth between the rounds is all unnamed world meshes, none of the buildings').
    // Colliders likewise: only those the buildings made are counted (the map built as the player goes adds its own))
    check(mem0.length === 10 && peak > memBefore.geometries && memAfter.made > memBefore.made && memAfter.made - memAfter.freed === memBefore.made - memBefore.freed && memAfter.mine === memBefore.mine && memAfter.textures === memBefore.textures && memAfter.colliders === memBefore.colliders && memAfter.actors === 0 && memAfter.open === 0, `something of a visited building stays in memory (${JSON.stringify(memBefore)} -> ${JSON.stringify(memAfter)}, peak ${peak})`);
    await ev(() => { const g = window.__NH; const c = g.ownCar.group.position; T.foot(c.x + 3, c.z, 0); });
    await draw(false);
    }
    if (want('dealer')) {
    // ---------------------------------------------------------------- the car dealer
    const dl = await ev(() => {
        const g = window.__NH, I = g.interiors, p = g.places.of('dealer')[0];
        const o = I.ensure(p.id, true); I.flush(o);
        const d = p.door;
        g.player.place(d.x - d.nx * 2.5, I.info(p.id).ground + 0.02, d.z - d.nz * 2.5, Math.atan2(-d.nx, -d.nz));
        return { id: p.id, name: p.name };
    });
    await waitFrames(3);
    const show = await ev(() => {
        const g = window.__NH, I = g.interiors;
        const shown = [...g.dealers.shown.values()];
        if (!shown.length) return { shown: 0 };
        const d = shown.find((x) => !x.bike) || shown[0], it = d.item;
        // beside the car
        const side = d.hw * d.fit + 0.9;
        g.player.place(it.x + Math.sin(it.rot + Math.PI / 2) * side, it.y + 0.02, it.z + Math.cos(it.rot + Math.PI / 2) * side, it.rot - Math.PI / 2);
        g.rig.yaw = it.rot - Math.PI / 2;
        return { shown: shown.length, name: d.name, price: d.price, kind: d.kind, inside: !!I.inside, stats: T.stats() };
    });
    await waitFrames(3);
    const carHint = await ev(() => (document.getElementById('crimehint') || {}).textContent || document.getElementById('hint').textContent);
    await shot('b_dealer');
    await page.keyboard.press('KeyE');
    await waitFrames(3);
    const panel = await ev(() => ({ state: window.__NH.state, title: document.getElementById('ipaneltitle').textContent, swatches: document.querySelectorAll('#ipanelbody .swatch').length, text: document.getElementById('ipanelbody').innerText }));
    log(`dealer ${dl.name}: ${show.shown} vehicles on the floor (${JSON.stringify(show.stats)}); at the ${show.name}: hint "${carHint}", panel ${panel.state} "${panel.title}", ${panel.swatches} colours`);
    check(show.shown >= 3, `the showroom has no cars on its floor (${JSON.stringify(show)})`);
    check(carHint.includes(show.name || '?') && panel.state === 'modal' && panel.title === show.name && panel.swatches >= 8 && /hp/.test(panel.text) && /Test drive/.test(panel.text), `walking up to a car does not show its numbers (${carHint}; ${JSON.stringify(panel)})`);
    await shot('b_dealer_car');
    // what each kind of dealer sells, by the catalogue's tier and style; the car's maker, year, tier and security on its page
    const range = await ev(() => { const g = window.__NH; const out = {}; for (const d of g.dealers.list) out[d.kind] = [...new Set(d.stock.map((c) => (d.kind === 'trucks' ? c[2] : c[3])))].sort().join(' '); return out; });
    log(`what the dealers sell: ${JSON.stringify(range)}`);
    check(/^(Classic )?Economy$/.test(range.economy || '') && /^(Classic )?Luxury Supercar$/.test(range.premium || '') && !/(saloon|hatch|coupe|super)/.test(range.trucks || 'saloon') && /year|\d{4}/.test(panel.text) && /tier/.test(panel.text) && /security/.test(panel.text), `the dealers do not sell by tier, or a car's page lacks its year, tier and security (${JSON.stringify(range)}; ${panel.text})`);
    // a seat behind the wheel, once the full body is on the floor (it comes from the worker that grows bodies)
    await page.waitForFunction(() => { const g = window.__NH, d = [...g.dealers.shown.values()].find((x) => x.name === document.getElementById('ipaneltitle').textContent); if (d && d.lod === 0) g.panel.render(); return !d || d.lod === 0; }, null, { timeout: 150000 }).catch(() => {});
    const seat = await ev(() => {
        const g = window.__NH, d = [...g.dealers.shown.values()].find((x) => x.name === document.getElementById('ipaneltitle').textContent);
        const b = document.querySelector('#ipanelbody button[data-do="seat"]');
        if (!b) return { button: false, lod: d && d.lod, fit: d && d.fit };
        b.click(); g.modal.cfg.update(0.016);
        const P = d.points.eye, e = d.group.localToWorld(new d.group.position.constructor(P.x, P.y, P.z));
        return { button: true, off: +g.camera.position.distanceTo(e).toFixed(3), y: +(g.camera.position.y - d.group.position.y).toFixed(2) };
    });
    log(`behind the wheel: ${JSON.stringify(seat)}`);
    check(seat.button && seat.off < 0.01 && seat.y > 0.7 && seat.y < 1.6, `the seat behind the wheel does not put the view at the driver's eye (${JSON.stringify(seat)})`);
    await shot('b_dealer_seat');
    await ev(() => { const b = document.querySelector('#ipanelbody button[data-do="seat"]'); if (b) b.click(); });
    const bought = await ev(() => {
        const g = window.__NH;
        const m0 = g.money, old = g.carConfig.kind;
        document.querySelector('#ipanelbody .swatch:nth-child(7)').click();
        const paint = [...g.dealers.shown.values()].find((d) => d.name === document.getElementById('ipaneltitle').textContent).paint;
        document.querySelector('#ipanelbody button[data-do="buy"]').click();
        return { spent: m0 - g.money, state: g.state, own: g.ownCar.kind, paint, carPaint: g.carConfig.paint, kept: (g.progress.cars || []).map((c) => c.kind), old, owned: g.dealers.owned().length, near: +Math.hypot(g.ownCar.group.position.x - g.player.pos.x, g.ownCar.group.position.z - g.player.pos.z).toFixed(1) };
    });
    log(`bought: ${JSON.stringify(bought)}`);
    check(bought.spent === show.price && bought.own === show.kind && bought.state === 'playing' && bought.kept.includes(bought.old) && bought.carPaint === bought.paint && bought.owned === 2 && bought.near < 120, `buying a car at the dealer did not make it the player's (${JSON.stringify(bought)}, price ${show.price})`);
    // (the saved game has the car, and the one kept at the garage)
    const saved = await ev(() => { const g = window.__NH; g.save(); const s = JSON.parse(localStorage.getItem('sbs.save.v1') || 'null'); return s && s.car ? { car: s.car.kind, kept: ((s.progress || {}).cars || []).length } : null; });
    check(saved && saved.car === show.kind && saved.kept === 1, `the car that was bought is not in the saved game (${JSON.stringify(saved)})`);
    const sold = await ev(() => { const g = window.__NH; const m0 = g.money, i = g.dealers.owned().findIndex((c) => !c.active); const ok = g.dealers.sell(i); return { ok, got: g.money - m0, left: g.dealers.owned().length }; });
    check(sold.ok && sold.got > 0 && sold.left === 1, `a car could not be sold back (${JSON.stringify(sold)})`);

    }
    if (want('gun')) {
    // ---------------------------------------------------------------- the gun store
    const gs = await ev(() => {
        const g = window.__NH, I = g.interiors, p = g.places.of('gunstore')[0];
        g.police.wanted = 0;
        const o = I.ensure(p.id, true); I.flush(o);
        const F = o.floors.get(0);
        const it = F.uses.find((u) => u.use === 'gunrack') || F.uses.find((u) => u.use === 'guncounter');
        const fx = Math.sin(it.rot), fz = Math.cos(it.rot);
        g.player.place(it.x + fx * 1.2, it.y + 0.02, it.z + fz * 1.2, it.rot + Math.PI);
        g.rig.yaw = it.rot + Math.PI;
        const m = g.gunshop.markers.find((x) => x.store);
        return { name: p.name, uses: [...new Set(F.uses.map((u) => u.use))], keeper: F.people.some((q) => q.role === 'keeper'), tills: F.tills.length, cls: it.cls, markerAtDoor: m ? Math.hypot(m.x - m.store.x, m.z - m.store.z) < 0.5 : false, blip: m ? g.blips().some((b) => Math.abs(b.x - m.x) < 0.1 && Math.abs(b.z - m.z) < 0.1) : false };
    });
    await waitFrames(3);
    const gunHint = await ev(() => (document.getElementById('crimehint') || {}).textContent || document.getElementById('hint').textContent);
    await shot('b_gunstore');
    await page.keyboard.press('KeyE');
    await waitFrames(3);
    const inShop = await ev(() => { const g = window.__NH; return { state: g.state, cards: document.querySelectorAll('#shopbody .card').length, title: document.getElementById('shoptitle').textContent, cls: g.gunshop.cls, walkIn: !!g.gunshop.walkIn, hall: g.range.group.visible }; });
    log(`gun store ${gs.name}: inside ${gs.uses.join(', ')}; hint "${gunHint}"; ${JSON.stringify(inShop)}`);
    check(['gunrack', 'guncase', 'guncounter', 'gunsmith', 'range', 'ammo'].every((u) => gs.uses.includes(u)) && gs.keeper && gs.tills >= 1, `the gun store is not fitted out as one (${JSON.stringify(gs)})`);
    check(gs.markerAtDoor && gs.blip, 'the gun store is not on the map at its door');
    check(/rack|counter/.test(gunHint) && inShop.state === 'gunshop' && inShop.cards >= 4 && inShop.walkIn && !inShop.hall && (!gs.cls || inShop.cls === gs.cls), `a rack in the gun store does not open its guns (${gunHint}; ${JSON.stringify(inShop)})`);
    await shot('b_gunstore_rack');
    const gren = await ev(() => {
        const g = window.__NH;
        g.gunshop.act({ do: 'tab', v: 'ammo' });
        const b = document.querySelector('#shopbody button[data-do="grenade"]');
        // (hand grenades are the character's own ammunition now, game/ordnance.js; the old counter is moved into it)
        const count = () => (g.progress.grenades || 0) + ((g.loadouts[g.who].ammo || {}).frag || 0);
        const m0 = g.money, n0 = count();
        if (b) b.click();
        const out = { button: !!b, grenades: count() - n0, spent: m0 - g.money };
        g.gunshop.close();
        return { ...out, state: g.state, visible: g.player.visible };
    });
    check(gren.button && gren.grenades === 1 && gren.spent === 150 && gren.state === 'playing' && gren.visible, `grenades are not sold at the gun store (${JSON.stringify(gren)})`);

    }
    if (want('window')) {
    // ---------------------------------------------------------------- a window shot out
    const win = await ev(() => {
        const g = window.__NH, I = g.interiors, P = g.player.pos;
        // a building with windows a little way off (so it is not open): one of its first-floor windows, on a side with room in front of it
        const inf = T.find((i) => !i.special && i.storeys >= 2 && i.storeys <= 10 && i.w > 9 && i.cls !== 'warehouse' && i.cls !== 'hangar' && I.reg.dist(i.id, P.x, P.z) > 45 && !I.open.has(i.id) && !g.destruction.states.has(i.id), 700);
        if (!inf) return null;
        const o = I.ensure(inf.id, false); I.flush(o);         // (for its layout: where a window is)
        const B = o.B, b = B.parts[0].b, lay = B.lay.parts[0];
        const N = [[0, -1], [1, 0], [0, 1], [-1, 0]], Tn = [[1, 0], [0, 1], [-1, 0], [0, -1]];
        let found = null;
        for (let f = 0; f < 4 && !found; f++) {
            const half = f % 2 ? b.w / 2 : b.d / 2, Wf = f % 2 ? b.d : b.w;
            const row = lay.faces[f].rows[Math.min(1, lay.st.length - 1)];
            for (const c of row.cells) {
                const op = c.ops.find((q) => q.kind === 'win' || q.kind === 'shopwin');
                if (!op) continue;
                const a = (op.a0 + op.a1) / 2;
                const wx = b.x + N[f][0] * half + Tn[f][0] * (a - Wf / 2), wz = b.z + N[f][1] * half + Tn[f][1] * (a - Wf / 2);
                const px = wx + N[f][0] * 12, pz = wz + N[f][1] * 12;
                if (I.reg.at(px, pz, 1.5) >= 0 || g.world.plan.heightAt(px, pz) < 0.5) continue;
                found = { wx, wz, wy: B.parts[0].g + (op.y0 + op.y1) / 2, px, pz, yaw: Math.atan2(-N[f][0], -N[f][1]) };
                break;
            }
        }
        I.close(o);
        if (!found) return null;
        T.foot(found.px, found.pz, found.yaw);
        g.weapons.equip(g.loadouts[0].all().find((x) => x) || g.loadouts[0].current, true);
        return { id: inf.id, ...found };
    });
    check(!!win, 'no building with a window to shoot at was found');
    if (win) {
        await waitFrames(2);
        // through the sights at the pane, then the trigger
        await ev((w) => { const g = window.__NH, P = g.player.pos; const dx = w.wx - P.x, dz = w.wz - P.z, dy = w.wy - (P.y + 1.62); g.rig.yaw = Math.atan2(dx, dz); g.rig.pitch = Math.atan2(dy, Math.hypot(dx, dz)); g.rig.mode = 1; g.input.buttons = 2; }, win);
        await waitFrames(3);
        await ev(() => { window.__NH.input.buttons = 3; });
        await page.waitForFunction((id) => window.__NH.destruction.stateOf(id).panesBroken > 0 || window.__NH.weapons.shots > 60, win.id, W).catch(() => {});
        await ev(() => { const g = window.__NH; g.input.buttons = 0; g.rig.mode = 0; });
        await page.waitForFunction((id) => { const o = window.__NH.interiors.open.get(id); return o && !o.job && o.shown; }, win.id, W).catch(() => {});
        await waitFrames(2);
        const shotOut = await ev((id) => { const g = window.__NH, I = g.interiors, o = I.open.get(id); return { state: g.destruction.stateOf(id), open: !!o, far: o ? !o.near : null, structs: o ? o.struct.size : 0 }; }, win.id);
        log(`window: ${JSON.stringify(shotOut)}`);
        check(shotOut.state.panesBroken >= 1 && shotOut.state.byPlayer && shotOut.open && shotOut.structs >= 1, `shooting at a window does not break it (${JSON.stringify(shotOut)})`);
        await shot('b_window');
        await ev(() => { window.__NH.police.wanted = 0; });
    }

    }
    if (want('car')) {
    // ---------------------------------------------------------------- a car through a shop front
    const front = await ev(() => {
        const g = window.__NH, I = g.interiors;
        // a shop whose first door looks onto open ground: the car comes at the glass beside the door
        const inf = T.find((i) => !i.special && i.doors[0].kind === 'shopdoor' && i.storeys >= 2 && I.reg.at(i.doors[0].x + i.doors[0].nx * 16, i.doors[0].z + i.doors[0].nz * 16, 2) < 0 && Math.abs(g.world.plan.heightAt(i.doors[0].x + i.doors[0].nx * 14, i.doors[0].z + i.doors[0].nz * 14) - i.ground) < 0.5 && !g.destruction.states.has(i.id), 900);
        if (!inf) return null;
        const d = inf.doors[0];
        const o = I.ensure(inf.id, true); I.flush(o);
        // 2.6 m to the side of the door: plate glass
        const tx = -d.nz, tz = d.nx;
        const hitX = d.x + tx * 2.6, hitZ = d.z + tz * 2.6;
        const car = g.ownCar;
        if (g.mode !== 'drive') g.enterVehicle(car, true);
        const yaw = Math.atan2(-d.nx, -d.nz);
        if (g.parked) g.parked.clearAround(hitX + d.nx * 8, hitZ + d.nz * 8, 9);
        car.place(hitX + d.nx * 11, g.world.groundAt(hitX + d.nx * 11, hitZ + d.nz * 11) + 0.1, hitZ + d.nz * 11, yaw);
        car.vel.set(-d.nx * 16, 0, -d.nz * 16);
        car.awake = true;
        return { id: inf.id, use: inf.use, nx: d.nx, nz: d.nz, dx: d.x, dz: d.z };
    });
    check(!!front, 'no shop front to drive through was found');
    if (front) {
        await page.keyboard.down('KeyW');
        await page.waitForFunction((f) => { const g = window.__NH, p = g.vehicle.group.position; return (p.x - f.dx) * -f.nx + (p.z - f.dz) * -f.nz > 2.5 || g.vehicle.speed < 0.5; }, front, W).catch(() => {});
        await page.keyboard.up('KeyW');
        await waitFrames(3);
        const through = await ev((f) => { const g = window.__NH, p = g.vehicle.group.position, I = g.interiors; return { depth: +((p.x - f.dx) * -f.nx + (p.z - f.dz) * -f.nz).toFixed(2), state: g.destruction.stateOf(f.id), inside: I.reg.at(p.x, p.z) === f.id, lumps: g.destruction.fx.items.filter((c) => c && !c.dead).length, damage: +g.vehicle.damage.toFixed(2) }; }, front);
        log(`car through the shop front of ${front.id} (${front.use}): ${JSON.stringify(through)}`);
        check(through.depth > 0.3 && through.inside && through.state.sectionsGone >= 1 && through.lumps > 3, `a car does not go through a shop front (${JSON.stringify(through)})`);
        await ev((f) => { const g = window.__NH, p = g.vehicle.group.position; g.debugCam = { x: f.dx + f.nx * 13 - f.nz * 5, y: p.y + 3.5, z: f.dz + f.nz * 13 + f.nx * 5, yaw: Math.atan2(-f.nx + f.nz * 0.35, -f.nz - f.nx * 0.35), pitch: -0.15 }; }, front);
        await waitFrames(2);
        await shot('b_shopfront');
        await ev(() => { const g = window.__NH; g.debugCam = null; g.vehicle.vel.set(0, 0, 0); g.vehicle.speed = 0; g.exitVehicle(); g.police.wanted = 0; });
    }

    }
    if (want('collapse')) {
    // ---------------------------------------------------------------- a collapse
    const col = await ev(() => {
        const g = window.__NH, I = g.interiors, P = g.playerPos();
        const inf = T.find((i) => !i.special && i.storeys >= 3 && i.storeys <= 6 && i.w < 22 && i.d < 22 && !g.destruction.states.has(i.id) && I.reg.dist(i.id, P.x, P.z) > 30, 900);
        if (!inf) return null;
        const d = inf.doors[0];
        T.foot(d.x + d.nx * 24, d.z + d.nz * 24, Math.atan2(-d.nx, -d.nz));
        g.debugCam = { x: d.x + d.nx * 30 - d.nz * 8, y: inf.ground + 9, z: d.z + d.nz * 30 + d.nx * 8, yaw: Math.atan2(-d.nx + d.nz * 0.25, -d.nz - d.nx * 0.25), pitch: 0.02 };
        return { id: inf.id, x: inf.x, z: inf.z, w: inf.w, d: inf.d, ground: inf.ground, storeys: inf.storeys, cls: inf.cls };
    });
    check(!!col, 'no building to bring down was found');
    if (col) {
        await waitFrames(3);
        await shot('b_before_collapse');
        await ev(() => { const g = window.__NH; g.interiors.perf.max = 0; g.interiors.perf.step = 0; g.destruction.perf.max = 0; });
        // charges round the ground floor until it gives way (each one is the game's own blast)
        let blasts = 0, st = null, half = false;
        for (let k = 0; k < 40; k++) {
            st = await ev(({ c, k }) => {
                const g = window.__NH;
                const a = k * 1.7, r = 0.5;
                g.destruction.blast(c.x + Math.cos(a) * c.w * r, c.ground + 1.5, c.z + Math.sin(a) * c.d * r, 900, 7, { byPlayer: true, noFire: true });
                return g.destruction.stateOf(c.id);
            }, { c: col, k });
            blasts++;
            await waitFrames(1);
            if (!half && st.sectionsGone >= 4) { half = true; await waitFrames(2); await shot('b_half_collapsed'); }
            if (st.ruin) break;
        }
        const during = await ev(() => ({ ...T.stats(), flying: window.__NH.destruction.fx.flying }));
        await waitFrames(2);
        await shot('b_collapse');
        await page.waitForFunction(() => window.__NH.destruction.fx.flying === 0, null, W).catch(() => {});
        await page.waitForFunction((id) => { const o = window.__NH.interiors.open.get(id); return o && !o.job; }, col.id, W).catch(() => {});
        await waitFrames(2);
        const after = await ev((c) => {
            const g = window.__NH, I = g.interiors, o = I.open.get(c.id);
            const B = I.reg.get(c.id);
            return { state: g.destruction.stateOf(c.id), open: !!o, shells: o ? o.shells.filter((m) => m).length : -1, rubble: !!(o && o.extras), mound: +(g.world.groundAt(c.x, c.z, 1e9) - c.ground).toFixed(2), solid: B.parts[0].col ? B.parts[0].col.alive : null, lumps: g.destruction.fx.items.filter((x) => x && !x.dead).length, cap: g.destruction.fx.cap.chunks, longestUpdateMs: { interiors: +I.perf.max.toFixed(2), step: `${I.perf.step.toFixed(2)} (${I.perf.stepName})`, destruction: +g.destruction.perf.max.toFixed(2) }, saved: g.destruction.serialize().some((r) => r[0] === c.id), stats: T.stats() };
        }, col);
        log(`collapse of ${col.id} (${col.cls}, ${col.storeys} storeys) after ${blasts} blasts: during ${JSON.stringify(during)}; after ${JSON.stringify(after)}`);
        check(after.state.ruin && after.state.health === 0 && after.state.standing === 0 && after.state.byPlayer, `the building did not end as a ruin (${JSON.stringify(after.state)})`);
        check(after.open && after.shells === 0 && after.rubble && after.mound > 0.5 && after.solid === false, `a ruin is not drawn and walked on as rubble (${JSON.stringify(after)})`);
        check(after.lumps > 10 && after.lumps <= after.cap && after.saved, `the debris or the saved state of the ruin is wrong (${JSON.stringify(after)})`);
        await shot('b_ruin');
        // it is still a ruin when the player has gone away and come back, and in a saved game
        const back = await ev((c) => {
            const g = window.__NH, I = g.interiors;
            const o = I.open.get(c.id); if (o) I.close(o);
            const hidden = (I.isHidden(I.reg.get(c.id).parts[0].b) ? 1 : 0);
            const list = g.destruction.serialize();
            g.destruction.restore(list);
            const st = g.destruction.stateOf(c.id);
            g.debugCam = null;
            return { hidden, st, n: list.length, hiddenAfter: (I.isHidden(I.reg.get(c.id).parts[0].b) ? 1 : 0) };
        }, col);
        check(back.hidden === 1 && back.st.ruin && back.hiddenAfter === 1, `a ruin does not stay a ruin from afar or in a saved game (${JSON.stringify(back)})`);
    }

    }
    if (want('misc')) {
    // ---------------------------------------------------------------- fire, tills and safes, the interface
    const misc = await ev(() => {
        const g = window.__NH, I = g.interiors, D = g.destruction;
        const out = {};
        // a shop: its till and its safe
        const inf = T.find((i) => !i.special && i.use === 'shop' && !D.states.has(i.id), 1500);
        if (inf) {
            const o = I.ensure(inf.id, true); I.flush(o);
            const F = o.floors.get(0);
            const till = F.tills[0], safe = F.safes.find((s) => !s.loose);
            out.till = till ? { cash: till.cash } : null;
            if (till) { out.till.took = till.take(); out.till.left = till.cash; out.till.open = till.item.t; }
            if (safe) { out.safe = { locked: safe.locked, empty: safe.empty, cash: safe.cash }; out.safe.took = safe.take(); out.safe.t = safe.item.t; out.safe.after = { locked: safe.locked, empty: safe.empty, again: safe.take() }; }
            out.near = { tills: I.tillsNear(inf.x, inf.z, 60).length, safes: I.safesNear(inf.x, inf.z, 60).length };
            // fire on the ground floor, seen from the street at night
            out.lit = D.ignite(inf.x, inf.ground + 1, inf.z);
            out.fireId = inf.id;
            const d = inf.doors[0];
            g.hour = 22.5;
            T.foot(d.x + d.nx * 16, d.z + d.nz * 16, Math.atan2(-d.nx, -d.nz));
            // (the picture from a fixed point across the street, whatever stands round the player)
            out.cam = { x: d.x + d.nx * 14, y: inf.ground + 2.5, z: d.z + d.nz * 14, yaw: Math.atan2(-d.nx, -d.nz), pitch: 0.12 };
        }
        // the interface answers for a building nobody has touched, and for nonsense
        out.whole = D.stateOf(I.reg.byId.keys().next().value);
        out.none = D.damageAt(0, -500, 0, 5, 100, 'blast');
        out.quake = typeof D.damageAt(g.player.pos.x, g.player.pos.y, g.player.pos.z, 40, 30, 'quake').buildings;
        return out;
    });
    await waitFrames(8);
    const fire = await ev((m) => { const g = window.__NH; return m.fireId === undefined ? null : { state: g.destruction.stateOf(m.fireId), flames: g.destruction.fx.flames.items.length, light: +g.destruction.fx.light.intensity.toFixed(1) }; }, misc);
    log(`till ${JSON.stringify(misc.till)}, safe ${JSON.stringify(misc.safe)}, fire ${JSON.stringify(fire)}`);
    check(misc.till && misc.till.cash > 0 && misc.till.took === misc.till.cash && misc.till.left === 0 && misc.till.open === 'tillopen', `a till cannot be emptied through interior.tills (${JSON.stringify(misc.till)})`);
    // (take() on a locked safe opens it: whoever calls it, the crime system's timed action, has done the cracking)
    check(!misc.safe || (misc.safe.locked && !misc.safe.empty && misc.safe.took === misc.safe.cash && misc.safe.cash > 0 && misc.safe.t === 'safeopen' && !misc.safe.after.locked && misc.safe.after.empty && misc.safe.after.again === 0), `a safe does not give up its money once and open (${JSON.stringify(misc.safe)})`);
    check(misc.lit && fire && fire.state.burning + fire.state.burnt > 0 && fire.flames > 0, `ignite() does not set a building on fire (${JSON.stringify(fire)})`);
    check(misc.whole.health === 1 && !misc.whole.ruin && misc.none.buildings === 0 && misc.quake === 'number', `the destruction interface gives wrong answers (${JSON.stringify(misc.whole)}, ${JSON.stringify(misc.none)})`);
    if (misc.cam) { await ev((c) => { window.__NH.debugCam = c; }, misc.cam); await waitFrames(30); }
    await shot('b_fire_night');
    }
    // every indexed mesh made here uses only vertices it has
    const geo = await ev(() => { const bad = []; window.__NH.scene.traverse((o) => { const gm = o.geometry; if (!gm || !gm.index || !gm.attributes.position || !/^(interior|destruction|explosives|places)/.test(o.name || '')) return; let mx = 0; const a = gm.index.array; for (let i = 0; i < a.length; i++) if (a[i] > mx) mx = a[i]; if (mx >= gm.attributes.position.count) bad.push(o.name); }); return bad; });
    check(geo.length === 0, `out-of-range index in ${geo.join(', ')}`);
    await ev(() => { const g = window.__NH; g.hour = 13; g.destruction.reset(); g.police.wanted = 0; g.loadouts[0].health = 100; g.debugCam = null; g.rig.mode = 0; g.noDraw = false; });
    await waitFrames(2);
}
