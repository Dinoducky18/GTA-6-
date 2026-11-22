// Checks of the interface that the smoke test and the quick check (uicheck.mjs) share:
// the name, waypoints and directions, shooting feedback, the save slots. Each takes the
// page (a game that is being played) and { log, check }; check(ok, what) records a
// failure. None of them reloads the page or touches storage in a start-up script.

// The document and the title screen say SBS - Sandbox Simulator and no screen says the old name. (On the title screen.)
export async function checkName(page, { log, check }) {
    // the name: SBS - Sandbox Simulator, and nowhere the old one
    const named = await page.evaluate(() => ({ doc: document.title, logo: document.querySelector('#title .sbs-logo').getAttribute('aria-label'), logoShown: document.querySelector('#title .sbs-logo').getBoundingClientRect().width,
        text: document.body.innerText, html: document.getElementById('app').innerHTML.replace(/<script[\s\S]*?<\/script>/g, '') }));
    log(`name: document "${named.doc}", title screen logo "${named.logo}" (${Math.round(named.logoShown)} px wide)`);
    check(named.doc === 'SBS - Sandbox Simulator' && named.logo === 'SBS - Sandbox Simulator' && named.logoShown > 200, `the title does not carry the new name (${named.doc} / ${named.logo})`);
    check(/Sandbox Simulator/.test(named.text) && !/neon\s*harbor/i.test(named.text) && !/neon\s*harbor/i.test(named.html), 'a screen still says the old name');
}

// The pause menu follows the keys and a faked gamepad; a click on the big map sets a waypoint, a route with a
// distance and a direction follows, a second click clears it; arriving clears it and calls back. (Playing.)
export async function checkWaypoints(page, { log, check }) {
    // waypoints: a click on the big map sets one, a route with a distance and a
    // direction follows; a second click clears it; arriving clears it and calls back
    const navT = await page.evaluate(async () => {
        const g = window.__NH, nav = g.nav, P = g.playerPos(), out = {};
        const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 30)); t(); });
        out.api = ['setWaypoint', 'clear', 'routeTo', 'onArrive'].every((k) => typeof nav[k] === 'function');
        let n = null;
        const cv = document.getElementById('bigmap'), m = g.ui.maps;
        const click = (x, z) => {
            m.view.k = 1; m.clampView(); m.paintBig();          // the whole island, so the place is on the canvas
            const r = cv.getBoundingClientRect(), [cx, cy] = m.worldToBig(x, z);
            const ex = r.left + cx * r.width / cv.width, ey = r.top + cy * r.height / cv.height;
            for (const t of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(t, { clientX: ex, clientY: ey, button: 0, pointerId: 1, bubbles: true }));
        };
        g.pause(); await frames(2);
        // the menu with the keyboard and a (faked) gamepad: down, down
        const act = () => (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.act || '' : '');
        out.focus = [act()];
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true }));
        out.focus.push(act());
        const btn = (v) => ({ pressed: v, value: v ? 1 : 0 });
        const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => btn(false)) };
        g.ui.padMenu(pad, 0.016);
        pad.buttons[13] = btn(true); g.ui.padMenu(pad, 0.016); pad.buttons[13] = btn(false); g.ui.padMenu(pad, 0.016);
        out.focus.push(act());
        out.icons = m.state.blips.filter((b) => b.cat && b.cat !== 'other').length; out.legend = document.querySelectorAll('#maplegend button').length;
        // every place has a name and a kind, and pointing at one shows them in a tooltip
        out.unnamed = m.state.blips.filter((b) => !b.label || !b.kind).length;
        {
            const b = m.state.blips.find((q) => q.cat === 'garage' || q.cat === 'gunshop') || m.state.blips[0];
            m.view.k = 1; m.clampView(); m.paintBig();
            const r = cv.getBoundingClientRect(), [cx, cy] = m.worldToBig(b.x, b.z);
            cv.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + cx * r.width / cv.width, clientY: r.top + cy * r.height / cv.height, pointerId: 1, bubbles: true }));
            const tip = document.getElementById('maptip'), tr = tip ? tip.getBoundingClientRect() : null;
            out.tip = tip && !tip.classList.contains('hidden') ? tip.textContent : '';
            out.tipWanted = `${b.label} \u2014 ${b.kind}`;
            out.tipInside = !!tr && tr.left >= 0 && tr.top >= 0 && tr.right <= innerWidth && tr.bottom <= innerHeight;
            cv.dispatchEvent(new PointerEvent('pointerleave', { pointerId: 1, bubbles: true }));
            out.tipGone = !tip || tip.classList.contains('hidden');
        }
        n = g.world.plan.nodes.filter((q) => { const d = Math.hypot(q.x - P.x, q.z - P.z); return d > 400 && d < 700 && Math.abs(q.x - P.x) > 150 && Math.abs(q.z - P.z) > 150 && !(m.state ? m.state.blips : []).some((b) => Math.hypot(b.x - q.x, b.z - q.z) < 450); })[0];
        if (!n) n = g.world.plan.nodes.filter((q) => { const d = Math.hypot(q.x - P.x, q.z - P.z); return d > 400 && d < 700 && Math.abs(q.x - P.x) > 150 && Math.abs(q.z - P.z) > 150; })[0];
        click(n.x, n.z);
        out.set = nav.waypoint ? Math.hypot(nav.waypoint.x - n.x, nav.waypoint.z - n.z) : -1; out.setLabel = nav.waypoint ? nav.waypoint.label : '';
        { const w = nav.waypoint || n; out.straight = Math.hypot(w.x - P.x, w.z - P.z); }   // to where the route goes (a click on a place's dot goes to the place)
        g.resume(); await frames(3);
        out.dist = nav.distance; out.pts = nav.path.length; out.turn = nav.turn.dir;
        out.shown = !document.getElementById('navline').classList.contains('hidden');
        out.text = document.getElementById('navtext').textContent; out.dtext = document.getElementById('navdist').textContent;
        out.routeTo = nav.routeTo(n.x, n.z);
        out.beam = nav.beam.visible; out.tick = !document.getElementById('cwp').classList.contains('hidden');
        g.pause(); await frames(1); click(n.x, n.z); out.cleared = !nav.waypoint; g.resume(); await frames(2);
        out.hidden = document.getElementById('navline').classList.contains('hidden');
        let arrived = null;
        const off = nav.onArrive((t) => { arrived = t.label; });
        out.ret = nav.setWaypoint(n.x, n.z, 'Test place');
        const v = g.vehicle, keep = v ? { x: v.pos.x, z: v.pos.z, yaw: v.yaw } : null;
        if (v) v.place(n.x + 3, g.world.groundAt(n.x + 3, n.z), n.z, 0); else g.player.place(n.x + 3, g.world.groundAt(n.x + 3, n.z), n.z, 0);
        for (let i = 0; i < 100 && !arrived; i++) await frames(1);          // (the car is there at its next physics step)
        out.arrived = arrived; out.gone = !nav.waypoint && nav.path.length === 0;
        off();
        if (v) { v.place(keep.x, g.world.groundAt(keep.x, keep.z), keep.z, keep.yaw); v.vel.set(0, 0, 0); }
        await frames(1);
        return out;
    });
    log(`waypoint: ${JSON.stringify(navT)}`);
    check(navT.api, 'game.nav lacks setWaypoint, clear, routeTo or onArrive');
    check(navT.focus.join() === 'resume,save,saves', `the pause menu does not follow the arrow keys and the d-pad (focus went ${navT.focus.join(' -> ')})`);
    check(navT.unnamed === 0, `${navT.unnamed} places on the big map have no name or no kind`);
    check(navT.tip.startsWith(navT.tipWanted) && navT.tipInside && navT.tipGone, `pointing at a place on the big map does not show its name and kind in a tooltip on screen (${JSON.stringify({ tip: navT.tip, want: navT.tipWanted, inside: navT.tipInside, gone: navT.tipGone })})`);
    check(navT.icons >= 10 && navT.legend >= 4, `the big map has no icons or no legend (${navT.icons} places, ${navT.legend} legend switches)`);
    check(navT.set >= 0 && (navT.set < 40 || (navT.setLabel && navT.setLabel !== 'Waypoint')), `a click on the big map did not set a waypoint there (${navT.set})`);
    check(navT.pts >= 2 && navT.dist >= navT.straight * 0.98 && navT.dist < navT.straight * 3 && navT.shown && /\d/.test(navT.dtext) && navT.text.length > 3, `no route with a distance and a direction (${JSON.stringify(navT)})`);
    check(navT.routeTo >= navT.straight * 0.98 && navT.ret >= navT.straight * 0.98 && navT.beam && navT.tick, `routeTo, the beam or the compass tick are missing (${JSON.stringify(navT)})`);
    check(navT.cleared && navT.hidden, 'a click on the waypoint did not clear it');
    check(navT.arrived === 'Test place' && navT.gone, `arriving did not clear the waypoint and call back (${JSON.stringify(navT)})`);
}

// The crosshair's gap grows when firing and closes again, it tints over a vehicle, a hit marker shows on a hit;
// metal and a wall answer differently; a shot from the right marks the right. (On foot with a gun; counts are put back.)
export async function checkShooting(page, { log, check }) {
    // shooting feedback: the crosshair opens when firing and closes again, tints over
    // a vehicle, a hit marker shows on a hit; metal and concrete answer differently; a
    // shot from one side marks that side (the counts of shots and rounds are put back)
    const feel = await page.evaluate(async () => {
        const g = window.__NH, w = g.weapons, fx = w.fx, it = w.item(), p = g.player.pos, out = {};
        const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 30)); t(); });
        const keep = { shots: w.shots, hits: w.hits, mag: it.mag, yaw: g.rig.yaw, pitch: g.rig.pitch, safe: w.safe };
        w.safe = true;
        const shoot = () => { w.cool = 0; w.reloadT = 0; it.mag = 10; w.raiseHold = 30; w.fire(); };
        const spread = { hip: w.stats.hip, aim: w.stats.aim };
        // what the camera's own line of sight meets (the bullet starts on it)
        const o = g.camera.position.clone(), dir = o.clone();
        const sight = () => { g.camera.getWorldDirection(dir); w.rayStart(o, dir); return w.cast(o.x, o.y, o.z, dir.x, dir.y, dir.z, 90, H); };
        const H = { ...w.hit };
        const eye = () => ({ x: p.x, y: p.y + 1.5, z: p.z });
        const look = async (yaw, pitch) => { g.rig.yaw = yaw; g.rig.pitch = pitch; await frames(3); };
        const find = (ok, k0 = 0) => { const e = eye(); for (let k = k0; k < 120; k++) { const yaw = k * Math.PI / 60; for (const pitch of [0.02, 0.1, -0.06, -0.14, -0.22, -0.3]) { const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch); w.cast(e.x, e.y, e.z, dx, dy, dz, 90, H); if (ok(H)) return { yaw, pitch, k }; } } return null; };
        // the crosshair: at rest, straight after three shots, and after a while
        w.raiseHold = 30; w.bloom = 0; await frames(3);
        w.drawCross(); out.gapRest = w.gap;
        for (let i = 0; i < 3; i++) shoot();
        w.drawCross(); out.gapFired = w.gap;
        for (let i = 0; i < 200 && w.bloom > 0.05; i++) await frames(1);        // (it closes in half a second of the game's time)
        w.drawCross(); out.gapAfter = w.gap;
        // (the shots that follow are aimed: no spread, so that they land where the test looks)
        w.stats.hip = 0; w.stats.aim = 0;
        // a car put in front of the player: steel
        const yaw0 = g.rig.yaw;
        const car = g.spawnCar('hatch', p.x + Math.sin(yaw0) * 7, p.z + Math.cos(yaw0) * 7, yaw0 + Math.PI / 2, {});
        await frames(2);
        const body = find((h) => h.kind === 'vehicle' && h.ref === car && h.y > car.group.position.y - 0.25 && h.y < car.group.position.y + 0.2);
        out.foundCar = !!body;
        if (body) {
            await look(body.yaw, body.pitch);
            for (let i = 0; i < 60 && w.over !== 2; i++) await frames(1);          // (asked ten times a second)
            out.over = w.over;
            const c0 = { ...fx.count }; w.hitMark = 0; w.bloom = 0;
            shoot();
            out.metal = { surf: w.lastSurf, kind: w.hit.kind, mark: w.hitMark > 0, markKind: w.hitKind, sparks: fx.count.spark - c0.spark, glows: fx.count.glow - c0.glow, puffs: fx.count.puff - c0.puff };
            w.drawCross();
            const cv = document.getElementById('crosshair'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
            let diag = 0; const W = cv.width, at = (fx2, fy) => d[(Math.round(fy * W) * W + Math.round(fx2 * W)) * 4 + 3];
            for (const [a, b] of [[0.44, 0.44], [0.56, 0.44], [0.44, 0.56], [0.56, 0.56]]) if (at(a, b) > 60) diag++;
            out.markDrawn = diag;
        }
        g.removeVehicle(car);
        // a wall: concrete or brick
        const isWall = (h) => h.kind === 'static' && h.ref && !h.ref.prop && !h.ref.tree && !h.ref.parked && h.t > 4 && h.t < w.stats.range - 5 && ['concrete', 'brick'].includes(w.surf.ofStatic(h));     // (within the gun's reach: the player may start anywhere)
        let wall = null;
        for (let k0 = 0, n = 0; n < 14 && !wall; n++) {
            const c = find(isWall, k0);
            if (!c) break;
            await look(c.yaw, c.pitch);
            if (isWall(sight())) wall = c; else k0 = c.k + 1;
        }
        out.foundWall = !!wall;
        if (wall) {
            w.bloom = 0;
            const c0 = { ...fx.count }; w.hitMark = 0; const holeMetal = fx.lastHole;
            shoot();
            out.wall = { surf: w.lastSurf, kind: w.hit.kind, mark: w.hitMark > 0, sparks: fx.count.spark - c0.spark, glows: fx.count.glow - c0.glow, puffs: fx.count.puff - c0.puff, parts: fx.count.part - c0.part, holes: fx.count.hole - c0.hole, hole: fx.lastHole, holeMetal };
        }
        // hit from the right-hand side: the arc on that side shows
        const right = g.heading + Math.PI / 2;
        w.damagePlayer(0.5, p.x + Math.sin(right) * 20, p.z - Math.cos(right) * 20);
        const arc = Array.from(document.querySelectorAll('#dmgdir i')).find((el) => el.style.opacity === '1');
        out.arc = arc ? arc.style.transform : '';
        w.health = 100; w.lastHurt = -99; w.vitKey = '';
        w.stats.hip = spread.hip; w.stats.aim = spread.aim;
        w.shots = keep.shots; w.hits = keep.hits; it.mag = keep.mag; w.safe = keep.safe; w.hitMark = 0; w.bloom = 0; w.raiseHold = 0;
        g.rig.yaw = keep.yaw; g.rig.pitch = keep.pitch;
        await frames(2);
        return out;
    });
    log(`shooting feedback: ${JSON.stringify(feel)}`);
    check(feel.gapFired > feel.gapRest + 3 && feel.gapAfter < feel.gapFired - 2, `the crosshair's gap does not grow when firing and close again (${feel.gapRest} -> ${feel.gapFired} -> ${feel.gapAfter})`);
    check(feel.foundCar && feel.metal && feel.metal.surf === 'metal' && feel.metal.mark && feel.metal.markKind === 'hit' && feel.markDrawn >= 3, `no hit marker on a hit (${JSON.stringify(feel.metal)}, ${feel.markDrawn} strokes drawn)`);
    check(feel.over === 2, `the crosshair does not know it is over a vehicle (${feel.over})`);
    check(feel.foundWall && feel.wall && ['concrete', 'brick'].includes(feel.wall.surf) && !feel.wall.mark, `a wall is not concrete or brick, or it showed a hit marker (${JSON.stringify(feel.wall)})`);
    if (feel.metal && feel.wall) check(feel.metal.sparks >= 5 && feel.metal.glows >= 1 && feel.wall.sparks <= 3 && feel.wall.glows === 0 && feel.wall.puffs >= 1 && feel.wall.parts >= 2 && feel.wall.holes === 1 && feel.wall.hole !== 2,
        `impacts on metal and on concrete do not differ (${JSON.stringify(feel.metal)} / ${JSON.stringify(feel.wall)})`);
    check(/rotate\(1\.[45]/.test(feel.arc), `a shot from the right does not mark the right-hand side ("${feel.arc}")`);
}

// Save, export, delete (asked first), import and load a slot; a failing store is said in the menu and in play;
// an autosave waits for a safe moment; Autosave: Off saves nothing by itself. (Playing; ends playing, from slot 1.)
export async function checkSaves(page, { log, check }) {
    // save slots: save, export, delete (asked first), import, load; a failing store is
    // said; an autosave waits for a safe moment; Autosave: Off saves nothing by itself
    const sv = await page.evaluate(async () => {
        const g = window.__NH, out = {};
        const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 30)); t(); });
        const q = (s) => document.querySelector(s);
        const slot = (id, what) => q(`#saveslist .item[data-slot="${id}"] [data-do="${what}"]`);
        const full = function () { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
        const real = Storage.prototype.setItem;
        g.money = 4321;
        if (g.state !== 'playing') return { state: g.state };
        g.pause(); await frames(1);
        q('#pausemenu button[data-act="saves"]').click();
        out.open = !q('#saves').classList.contains('hidden'); out.rows = document.querySelectorAll('#saveslist .item').length;
        slot('slot1', 'save').click();
        out.saved = !!localStorage.getItem('sbs.save.v1.slot1');
        out.line = q('#saveslist .item[data-slot="slot1"] .what span').textContent;
        const text = g.saves.exportText('slot1');
        const ex = JSON.parse(text);
        out.exported = ex.format === 'sbs-save' && ex.save.money === 4321 && Array.isArray(ex.save.characters);
        slot('slot1', 'delete').click();
        out.asked = !!localStorage.getItem('sbs.save.v1.slot1');
        Array.from(document.querySelectorAll('#saveslist .item[data-slot="slot1"] button')).find((b) => b.textContent === 'Yes').click();
        out.deleted = !localStorage.getItem('sbs.save.v1.slot1') && !slot('slot1', 'load');
        out.badFile = g.saves.importText('this is not a save') === null && q('#savesnote').classList.contains('bad');
        out.imported = g.saves.importText(text);
        out.back = !!localStorage.getItem('sbs.save.v1.slot1');
        Storage.prototype.setItem = full;
        slot('slot2', 'save').click();
        out.failNote = q('#savesnote').textContent; out.failBad = q('#savesnote').classList.contains('bad');
        Storage.prototype.setItem = real;
        g.money = 1;
        slot('slot1', 'load').click();
        await frames(2);
        out.loaded = { state: g.state, money: g.money, saves: q('#saves').classList.contains('hidden') };
        // in play: a save that fails shows the mark and a notification
        Storage.prototype.setItem = full;
        g.save('auto');
        out.playFail = { ok: g.saveOk, mark: q('#savemark').className, toast: Array.from(document.querySelectorAll('#toasts .toast.bad')).map((t) => t.textContent).join(' | ') };
        Storage.prototype.setItem = real;
        // safe moments
        const w = g.weapons, v = g.vehicle;
        out.safe = g.safeToSave();
        w.down = true; out.dead = g.safeToSave(); w.down = false;
        g.sunk = 1; out.sinking = g.safeToSave(); g.sunk = 0;
        if (v) { const n = v.groundedCount; v.groundedCount = 0; out.air = g.safeToSave(); v.groundedCount = n; }
        const at = () => { try { return JSON.parse(localStorage.getItem('sbs.save.v1')).savedAt; } catch (e) { return 0; } };
        g.save('auto', true); const t0 = at();
        // the car is dropped from six metres: no save while it falls, one when it has landed
        if (v) { v.place(v.pos.x, v.pos.y + 6, v.pos.z, v.yaw); for (let i = 0; i < 100 && v.groundedCount !== 0; i++) await frames(1); }
        out.falling = v ? v.groundedCount === 0 : false;
        g.autosaveSoon('test');
        await frames(1);
        out.waited = !!g.wantSave && at() === t0;
        for (let i = 0; i < 300 && g.wantSave; i++) await frames(1);
        out.then = !g.wantSave && at() > t0 && !q('#savemark').classList.contains('bad');
        g.settings.autosave = 0; out.off = g.autosaveSoon('test') === false && !g.wantSave; g.settings.autosave = 1;
        return out;
    });
    log(`save slots: ${JSON.stringify(sv)}`);
    check(sv.open && sv.rows === 4 && sv.saved && /\$4,321/.test(sv.line) && /played/.test(sv.line), `a slot was not saved with its summary (${JSON.stringify(sv)})`);
    check(sv.exported && sv.asked && sv.deleted && sv.badFile && sv.imported === 'slot1' && sv.back, `export, delete or import of a slot failed (${JSON.stringify(sv)})`);
    check(sv.loaded && sv.loaded.state === 'playing' && sv.loaded.money === 4321 && sv.loaded.saves, `a slot did not load (${JSON.stringify(sv.loaded)})`);
    check(sv.failBad && /full/i.test(sv.failNote) && sv.playFail && sv.playFail.ok === false && /bad/.test(sv.playFail.mark) && /could not be saved/i.test(sv.playFail.toast), `a failing store is not said (${JSON.stringify(sv.failNote)}, ${JSON.stringify(sv.playFail)})`);
    check(sv.safe && sv.dead === false && sv.sinking === false && sv.air !== true && sv.falling && sv.waited && sv.then && sv.off, `autosave does not keep to safe moments (${JSON.stringify(sv)})`);
}

